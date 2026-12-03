import os
import subprocess
from datetime import timedelta
from pathlib import Path
from uuid import uuid4

import pendulum
from airflow.sdk import dag, task

from sales_snapshot import load_snapshot, publish_snapshot


@dag(
    dag_id="crm_sales_pipeline",
    schedule=os.environ.get("CRM_SALES_SCHEDULE", "0 * * * *"),
    start_date=pendulum.datetime(2025, 1, 1, tz="UTC"),
    catchup=False,
    max_active_runs=1,
    default_args={"retries": 2, "retry_delay": timedelta(minutes=5)},
)
def crm_sales_pipeline():
    @task(execution_timeout=timedelta(minutes=30))
    def extract():
        return publish_snapshot(uuid4().hex)

    @task(execution_timeout=timedelta(minutes=30))
    def load(manifest):
        load_snapshot(manifest)

    @task(execution_timeout=timedelta(minutes=30))
    def transform():
        project = Path(os.environ["CRM_DBT_PROJECT_DIR"]).resolve()
        subprocess.run(
            [os.environ.get("CRM_DBT_BIN", "dbt"), "build",
             "--project-dir", str(project), "--profiles-dir", str(project)],
            check=True,
        )

    load(extract()) >> transform()


crm_sales_pipeline()
