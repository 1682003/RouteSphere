import os

from fastapi.testclient import TestClient

from app.main import app


client = TestClient(app)
TOKEN = "test-internal-token"


def headers():
    return {"X-Service-Token": TOKEN}


def valid_route_payload():
    return {
        "vehicle": {
            "vehicle_id": "VAN-01",
            "start_lat": 22.7196,
            "start_lon": 75.8577,
            "capacity": 100,
            "speed_kmh": 30,
            "start_time_min": 480,
            "return_to_depot": True,
        },
        "stops": [
            {
                "stop_id": "S1",
                "lat": 22.725,
                "lon": 75.86,
                "demand": 10,
                "window_start_min": 480,
                "window_end_min": 900,
                "service_minutes": 5,
            }
        ],
    }


def test_health_is_public():
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_route_requires_internal_token():
    response = client.post(
        "/api/v1/routes/optimize",
        json=valid_route_payload(),
    )

    assert response.status_code == 401


def test_route_accepts_authorized_request():
    response = client.post(
        "/api/v1/routes/optimize",
        headers=headers(),
        json=valid_route_payload(),
    )

    assert response.status_code == 200
    assert response.json()["stop_count"] == 1


def test_route_rejects_invalid_payload():
    payload = valid_route_payload()
    payload["vehicle"]["capacity"] = -1

    response = client.post(
        "/api/v1/routes/optimize",
        headers=headers(),
        json=payload,
    )

    assert response.status_code == 422


def test_route_rejects_capacity_overflow():
    payload = valid_route_payload()
    payload["vehicle"]["capacity"] = 1

    response = client.post(
        "/api/v1/routes/optimize",
        headers=headers(),
        json=payload,
    )

    assert response.status_code == 422
    assert response.json()["detail"]["error"] == "route_infeasible"


def test_ingestion_requires_internal_token():
    response = client.post(
        "/api/v1/ingestion/batches",
        json={
            "batch_id": "api-test",
            "records": [{"record_id": "A", "text": "hello"}],
        },
    )

    assert response.status_code == 401


def test_ingestion_endpoint_success():
    response = client.post(
        "/api/v1/ingestion/batches",
        headers=headers(),
        json={
            "batch_id": "api-ingestion",
            "records": [
                {
                    "record_id": "DOC-API-1",
                    "text": "Shipment and fleet tracking information",
                    "source": "api-test",
                }
            ],
        },
    )

    assert response.status_code == 200
    assert response.json()["processed"] == 1


def test_missing_service_configuration_fails_closed(monkeypatch):
    monkeypatch.delenv("ROUTE_SERVICE_TOKEN", raising=False)

    response = client.post(
        "/api/v1/routes/optimize",
        headers=headers(),
        json=valid_route_payload(),
    )

    assert response.status_code == 503
