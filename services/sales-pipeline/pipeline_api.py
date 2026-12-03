import json
import os
from urllib.error import URLError
from urllib.request import urlopen

from confluent_kafka import KafkaException
from confluent_kafka.admin import AdminClient
from fastapi import FastAPI, Response


app = FastAPI(title="CRM Sales Pipeline")
kafka = AdminClient({"bootstrap.servers": os.environ["CRM_KAFKA_BOOTSTRAP_SERVERS"]})


@app.get("/health")
def health(response: Response):
    try:
        with urlopen("http://airflow:8080/api/v2/monitor/health", timeout=2) as result:
            components = json.load(result)
        airflow_ready = all(
            components.get(name, {}).get("status") == "healthy"
            for name in ("metadatabase", "scheduler", "dag_processor", "triggerer")
        )
    except (URLError, TimeoutError, ValueError):
        airflow_ready = False

    try:
        kafka_ready = bool(kafka.list_topics(timeout=2).brokers)
    except KafkaException:
        kafka_ready = False

    ready = airflow_ready and kafka_ready
    response.status_code = 200 if ready else 503
    return {"status": "healthy" if ready else "unhealthy", "airflow": airflow_ready, "kafka": kafka_ready}
