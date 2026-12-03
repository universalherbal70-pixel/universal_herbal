FROM apache/airflow:3.2.1-python3.12

COPY --chown=airflow:root requirements.txt requirements-dbt.txt /opt/airflow/pipeline-deps/
RUN pip install --no-cache-dir "apache-airflow==3.2.1" -r /opt/airflow/pipeline-deps/requirements.txt \
    && python -m venv /opt/airflow/dbt-venv \
    && /opt/airflow/dbt-venv/bin/pip install --no-cache-dir -r /opt/airflow/pipeline-deps/requirements-dbt.txt

COPY --chown=airflow:root dags/ /opt/airflow/dags/
COPY --chown=airflow:root dbt/ /opt/airflow/crm-sales-dbt/
COPY --chown=airflow:root pipeline_api.py /opt/airflow/pipeline-api/
ENV CRM_DBT_BIN=/opt/airflow/dbt-venv/bin/dbt \
    CRM_DBT_PROJECT_DIR=/opt/airflow/crm-sales-dbt
