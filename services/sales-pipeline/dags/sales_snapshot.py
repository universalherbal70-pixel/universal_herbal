import json
import os
from datetime import UTC, datetime
from tempfile import TemporaryFile
from time import monotonic

import psycopg
from confluent_kafka import Consumer, Producer, TopicPartition
from google.cloud import bigquery
from psycopg.rows import dict_row


QUERIES = {
    "customers": 'select id, type, status from customers',
    "products": 'select id, sku, name, category, status from products',
    "orders": '''
        select id, number, "customerId" as customer_id, status, channel,
               subtotal, tax, shipping, discount, total,
               "createdAt" as created_at
        from orders
    ''',
    "order_items": '''
        select id, "orderId" as order_id, "productId" as product_id, sku,
               quantity, "unitPrice" as unit_price
        from order_items
    ''',
    "payments": '''
        select id, "orderId" as order_id, amount, method, status,
               "dueAt" as due_at, "paidAt" as paid_at
        from payments
    ''',
}


def kafka_config():
    config = {"bootstrap.servers": os.environ["CRM_KAFKA_BOOTSTRAP_SERVERS"]}
    config.update(json.loads(os.environ.get("CRM_KAFKA_AUTH_JSON", "{}")))
    return config


def publish_snapshot(batch_id):
    topic = os.environ["CRM_KAFKA_TOPIC"]
    producer = Producer({
        **kafka_config(), "enable.idempotence": True, "acks": "all",
        "message.timeout.ms": 120000,
    })
    first_offset = last_offset = None
    acknowledged = sent = 0
    errors = []
    extracted_at = datetime.now(UTC).isoformat()

    def delivered(error, message):
        nonlocal first_offset, last_offset, acknowledged
        if error:
            errors.append(str(error))
            return
        offset = message.offset()
        first_offset = offset if first_offset is None else min(first_offset, offset)
        last_offset = offset if last_offset is None else max(last_offset, offset)
        acknowledged += 1

    def publish(entity, payload):
        nonlocal sent
        event = {
            "batch_id": batch_id, "sequence": sent, "extracted_at": extracted_at,
            "entity": entity, "payload": payload,
        }
        value = json.dumps(event, default=timestamp_json).encode()
        while True:
            if errors:
                raise RuntimeError(f"Kafka delivery failed: {errors[0]}")
            try:
                producer.produce(topic, value=value, partition=0, on_delivery=delivered)
                break
            except BufferError:
                producer.poll(0.5)
        sent += 1
        producer.poll(0)

    with psycopg.connect(os.environ["CRM_SALES_DATABASE_URL"]) as connection:
        connection.execute("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY")
        for entity, query in QUERIES.items():
            with connection.cursor(name=f"sales_{entity}", row_factory=dict_row) as cursor:
                cursor.execute(query)
                for row in cursor:
                    publish(entity, row)
    publish("snapshot", {"record_count": sent})

    if producer.flush(125) or errors or acknowledged != sent:
        raise RuntimeError("Kafka did not acknowledge the entire CRM sales snapshot")
    return {"topic": topic, "first_offset": first_offset, "last_offset": last_offset,
            "batch_id": batch_id, "event_count": sent}


def timestamp_json(value):
    if isinstance(value, datetime):
        return (value if value.tzinfo else value.replace(tzinfo=UTC)).isoformat()
    raise TypeError(f"Unsupported CRM value: {type(value).__name__}")


def load_snapshot(manifest):
    consumer = Consumer({
        **kafka_config(), "group.id": f"crm-sales-{manifest['batch_id']}",
        "enable.auto.commit": False, "auto.offset.reset": "error",
    })
    with TemporaryFile(mode="w+b") as data:
        try:
            consumer.assign([TopicPartition(manifest["topic"], 0, manifest["first_offset"])])
            write_batch(consumer, manifest, data)
        finally:
            consumer.close()

        project = os.environ["CRM_BQ_PROJECT"]
        dataset = os.environ["CRM_BQ_RAW_DATASET"]
        client = bigquery.Client(project=project, location=os.environ["CRM_BQ_LOCATION"])
        config = bigquery.LoadJobConfig(
            source_format=bigquery.SourceFormat.NEWLINE_DELIMITED_JSON,
            write_disposition=bigquery.WriteDisposition.WRITE_TRUNCATE,
            schema=[
                bigquery.SchemaField("batch_id", "STRING", mode="REQUIRED"),
                bigquery.SchemaField("sequence", "INTEGER", mode="REQUIRED"),
                bigquery.SchemaField("extracted_at", "TIMESTAMP", mode="REQUIRED"),
                bigquery.SchemaField("entity", "STRING", mode="REQUIRED"),
                bigquery.SchemaField("payload", "JSON", mode="REQUIRED"),
            ],
        )
        data.seek(0)
        client.load_table_from_file(
            data, f"{project}.{dataset}.crm_sales_snapshot", job_config=config,
        ).result(timeout=600)


def write_batch(consumer, manifest, data):
    expected = manifest["event_count"]
    received = 0
    deadline = monotonic() + 600
    while received < expected and monotonic() < deadline:
        message = consumer.poll(1)
        if message is None:
            continue
        if message.error():
            raise RuntimeError(str(message.error()))
        if message.offset() > manifest["last_offset"]:
            break
        event = json.loads(message.value())
        if event["batch_id"] != manifest["batch_id"]:
            continue
        if event["sequence"] != received:
            raise RuntimeError("Missing, duplicate, or out-of-order CRM sales event")
        is_marker = event["entity"] == "snapshot"
        if is_marker != (received == expected - 1):
            raise RuntimeError("Unexpected CRM sales snapshot marker")
        if is_marker and event["payload"]["record_count"] != received:
            raise RuntimeError("CRM sales snapshot count does not match")
        data.write(message.value() + b"\n")
        received += 1

    if received != expected:
        raise RuntimeError(f"Incomplete CRM sales snapshot: received {received} of {expected} events")
