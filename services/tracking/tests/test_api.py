import os

os.environ["SERVICE_API_KEY"] = "test-tracking-secret"

import pytest
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)

AUTH_HEADERS = {
    "X-Service-Token": "test-tracking-secret",
    "X-Tenant-ID": "00000000-0000-0000-0000-000000000001",
}


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_tracking_requires_authentication():
    response = client.get(
        "/api/v1/tracking/shipments/"
        "00000000-0000-0000-0000-000000000001/events"
    )
    assert response.status_code == 401


def test_invalid_service_token_rejected():
    response = client.get(
        "/api/v1/tracking/shipments/"
        "00000000-0000-0000-0000-000000000001/events",
        headers={
            "X-Service-Token": "wrong",
            "X-Tenant-ID": AUTH_HEADERS["X-Tenant-ID"],
        },
    )
    assert response.status_code == 401


def test_invalid_tenant_rejected():
    response = client.get(
        "/api/v1/tracking/shipments/"
        "00000000-0000-0000-0000-000000000001/events",
        headers={
            "X-Service-Token": "test-tracking-secret",
            "X-Tenant-ID": "not-a-uuid",
        },
    )
    assert response.status_code == 400


def test_invalid_coordinates_rejected():
    response = client.post(
        "/api/v1/tracking/events",
        headers=AUTH_HEADERS,
        json={
            "event_id": "invalid-coordinate-test",
            "shipment_id": "00000000-0000-0000-0000-000000000002",
            "latitude": 120,
            "longitude": 20,
            "recorded_at": "2026-12-11T10:00:00Z",
        },
    )
    assert response.status_code == 422


def test_extra_fields_rejected():
    response = client.post(
        "/api/v1/tracking/events",
        headers=AUTH_HEADERS,
        json={
            "event_id": "invalid-extra-field-test",
            "shipment_id": "00000000-0000-0000-0000-000000000002",
            "latitude": 20,
            "longitude": 70,
            "recorded_at": "2026-12-11T10:00:00Z",
            "unexpected": "rejected",
        },
    )
    assert response.status_code == 422


def test_invalid_shipment_id_rejected():
    response = client.get(
        "/api/v1/tracking/shipments/not-a-uuid/events",
        headers=AUTH_HEADERS,
    )
    assert response.status_code == 400


def test_invalid_pagination_rejected():
    response = client.get(
        "/api/v1/tracking/shipments/"
        "00000000-0000-0000-0000-000000000001/events?page=0",
        headers=AUTH_HEADERS,
    )
    assert response.status_code == 422


def test_readiness():
    response = client.get("/ready")
    assert response.status_code in (200, 503)
    if response.status_code == 200:
        assert response.json()["database"] == "connected"
