from uuid import uuid4

import psycopg
from fastapi.testclient import TestClient

from app.config import settings
from app.main import app

TEST_TOKEN = "test-tracking-secret"

# Make this test independent of test execution order.
settings.service_api_key = TEST_TOKEN

client = TestClient(app)

HEADERS_BASE = {
    "X-Service-Token": TEST_TOKEN,
}


def find_test_shipment():
    if not settings.test_database_url:
        raise RuntimeError("TRACKING_TEST_DATABASE_URL is not configured")

    with psycopg.connect(settings.test_database_url) as connection:
        return connection.execute(
            """
            SELECT id, tenant_id
            FROM shipments
            ORDER BY id
            LIMIT 1
            """
        ).fetchone()


def test_postgres_ingestion_idempotency_pagination_and_tenant_isolation():
    shipment = find_test_shipment()
    assert shipment is not None, "No shipment exists for integration testing"

    shipment_id = str(shipment[0])
    tenant_id = str(shipment[1])
    event_id = f"assessment06-{uuid4().hex}"

    headers = {
        **HEADERS_BASE,
        "X-Tenant-ID": tenant_id,
    }

    payload = {
        "event_id": event_id,
        "shipment_id": shipment_id,
        "latitude": 22.7196,
        "longitude": 75.8577,
        "recorded_at": "2026-12-11T10:00:00Z",
        "source": "assessment-test",
        "metadata": {
            "test": True,
            "assessment": "06",
        },
    }

    try:
        first = client.post(
            "/api/v1/tracking/events",
            headers=headers,
            json=payload,
        )
        assert first.status_code == 201, first.text
        assert first.json()["duplicate"] is False

        second = client.post(
            "/api/v1/tracking/events",
            headers=headers,
            json=payload,
        )
        assert second.status_code == 201, second.text
        assert second.json()["duplicate"] is True
        assert second.json()["event"]["metadata"]["event_id"] == event_id

        listing = client.get(
            f"/api/v1/tracking/shipments/{shipment_id}/events?page=1&page_size=5",
            headers=headers,
        )
        assert listing.status_code == 200, listing.text
        assert listing.json()["total"] >= 1
        assert listing.json()["page"] == 1
        assert listing.json()["page_size"] == 5

        latest = client.get(
            f"/api/v1/tracking/shipments/{shipment_id}/latest",
            headers=headers,
        )
        assert latest.status_code == 200, latest.text
        assert latest.json()["shipment_id"] == shipment_id

        wrong_tenant = client.get(
            f"/api/v1/tracking/shipments/{shipment_id}/events",
            headers={
                **HEADERS_BASE,
                "X-Tenant-ID": str(uuid4()),
            },
        )
        assert wrong_tenant.status_code == 404

    finally:
        with psycopg.connect(settings.database_url) as connection:
            connection.execute(
                "SELECT set_config('app.tenant_id', %s, true)",
                (tenant_id,),
            )
            connection.execute(
                """
                DELETE FROM tracking_events
                WHERE tenant_id = %s
                  AND metadata->>'event_id' = %s
                """,
                (tenant_id, event_id),
            )
