# CRM sales pipeline

Airflow runs an hourly snapshot of the CRM PostgreSQL sales tables. Python reads customers, products, orders, order items, and payments in one read-only, repeatable-read transaction. Kafka carries the snapshot to BigQuery. dbt cleans the fields, checks keys and relationships, and builds the reporting tables.

## Set up

### Local Docker development

From the repository root, start the pipeline API, Airflow, and Kafka containers:

```sh
docker compose -f services/sales-pipeline/compose.yml up -d --wait
docker compose -f services/sales-pipeline/compose.yml ps
```

| Component | Local endpoint |
| --- | --- |
| FastAPI pipeline health | `http://localhost:8000/health` |
| Apache Kafka | `localhost:9092` from the host, `kafka:9092` inside Compose |
| Apache Airflow | `http://localhost:8085` |
| Kafka UI | `http://localhost:8086` with the optional `kafka-ui` profile |
| dbt | Runs in the Airflow worker without an HTTP port |
| BigQuery | Google Cloud API over HTTPS |

To enable Kafka UI, add `--profile kafka-ui` before `up`. Port 8000 must be available. The separate CRM chatbot also defaults to port 8000.

Sign in to Airflow as `admin`. Read its generated password locally with `docker compose -f services/sales-pipeline/compose.yml exec airflow cat /opt/airflow/simple_auth_manager_passwords.json.generated`. This Compose project is for local development and uses Airflow standalone with SQLite.

The DAG starts paused. Before enabling it, put the CRM read-only PostgreSQL URL and BigQuery settings in an untracked `services/sales-pipeline/.env.local`. Make Google Application Default Credentials available inside the Airflow container, for example through a read-only credential file mount in a local Compose override with `GOOGLE_APPLICATION_CREDENTIALS` pointing to the mounted file. Recreate the Airflow container to pick up the new environment. Compose supplies the Kafka topic and internal broker address.

The Docker image includes the DAG, dbt project, and their dependencies. Run `docker compose -f services/sales-pipeline/compose.yml up -d --build --wait` to rebuild it after code changes.

For a worker built without Docker, install the dependencies and deploy the files as follows.

1. Install the dependencies in `requirements.txt` in the Airflow 3 worker environment. Use a separate Python virtual environment for `requirements-dbt.txt` and point `CRM_DBT_BIN` to its dbt executable.
2. Deploy both files under `dags/` to the Airflow DAG folder and make the `dbt/` directory available to workers. Unpause `crm_sales_pipeline` or trigger it manually for the first load.
3. Provide a PostgreSQL connection for a read-only role with access to the columns selected in `QUERIES`. Use one Kafka topic dedicated to this pipeline with partition `0`, deletion-based retention, and retention long enough for retries. Give workers produce and read permissions on that topic.
4. Create the BigQuery raw and reporting datasets in the same location. Configure Google Application Default Credentials on workers. Grant the worker identity BigQuery Job User for the project and dataset-scoped permissions to write the raw and reporting datasets.

| Worker environment variable | Purpose |
| --- | --- |
| `CRM_SALES_DATABASE_URL` | Read-only PostgreSQL connection string |
| `CRM_KAFKA_BOOTSTRAP_SERVERS` | Kafka broker addresses |
| `CRM_KAFKA_TOPIC` | Dedicated snapshot topic |
| `CRM_KAFKA_AUTH_JSON` | Optional Kafka client options for TLS and authentication, supplied through worker secrets |
| `CRM_BQ_PROJECT` | BigQuery project ID |
| `CRM_BQ_LOCATION` | BigQuery dataset location |
| `CRM_BQ_RAW_DATASET` | Dataset for `crm_sales_snapshot` |
| `CRM_BQ_MART_DATASET` | Dataset for dbt views and reporting tables |
| `CRM_DBT_PROJECT_DIR` | Absolute worker path to `dbt/` |
| `CRM_DBT_BIN` | Path to dbt. Defaults to `dbt` on `PATH`. |
| `CRM_SALES_SCHEDULE` | Cron expression in UTC. Defaults to `0 * * * *`. |

## Reporting tables

| Table | Grain and measures |
| --- | --- |
| `fct_sales_orders` | One row per order, with customer type, order value, and current payment status and amounts |
| `sales_daily` | Order date in Asia/Kolkata and channel, with order count, cancellations, booked sales, and payment amounts attributed to those orders |
| `sales_daily_product` | Order date and product SKU, with units and gross line value before order-level discounts, tax, and shipping |

Amounts use the integer rupee values stored by the CRM. The daily rollup uses the order date. Payment amounts reflect the current payment record, so this dataset represents current CRM state. Customer names, emails, phone numbers, addresses, notes, and payment references are excluded at extraction.

## Retries and refresh behavior

Airflow passes only the Kafka batch ID, offset range, and record count between tasks. The loader checks the batch sequence and final count before replacing the BigQuery raw table in one load job. A retry replays the same Kafka range. Each successful snapshot replaces the prior snapshot and reflects source deletions. The DAG runs one snapshot at a time. dbt refreshes and tests the reporting models after the raw load succeeds.
