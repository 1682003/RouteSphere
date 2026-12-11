import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.optimizer import optimize_route
from app.models import RouteRequest


client = TestClient(app)
HEADERS = {"X-Service-Key": "routesphere-local-development-key"}

SAMPLE_ROUTE = {
    "depot": {"latitude": 22.7196, "longitude": 75.8577},
    "vehicle_capacity": 100,
    "average_speed_kmh": 35,
    "departure_minute": 480,
    "return_to_depot": True,
    "stops": [
        {
            "stop_id": "SHIP-001",
            "location": {"latitude": 22.7250, "longitude": 75.8650},
            "demand": 20,
            "window_start": 480,
            "window_end": 700,
            "service_minutes": 5,
        },
        {
            "stop_id": "SHIP-002",
            "location": {"latitude": 22.7300, "longitude": 75.8700},
            "demand": 30,
            "window_start": 480,
            "window_end": 720,
            "service_minutes": 10,
        },
        {
            "stop_id": "SHIP-003",
            "location": {"latitude": 22.7100, "longitude": 75.8500},
            "demand": 15,
            "window_start": 480,
            "window_end": 750,
            "service_minutes": 5,
        },
    ],
}


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_readiness_endpoint():
    assert client.get("/ready").json()["status"] == "ready"


def test_route_optimization_success():
    response = client.post(
        "/api/v1/routes/optimize",
        json=SAMPLE_ROUTE,
        headers=HEADERS,
    )
    assert response.status_code == 200

    body = response.json()
    assert body["feasible"] is True
    assert len(body["route"]) == 3
    assert body["allocated_demand"] == 65
    assert body["capacity_remaining"] == 35
    assert body["total_distance_km"] > 0


def test_route_requires_service_key():
    response = client.post(
        "/api/v1/routes/optimize",
        json=SAMPLE_ROUTE,
    )
    assert response.status_code == 401


def test_vehicle_capacity_is_enforced():
    payload = dict(SAMPLE_ROUTE)
    payload["vehicle_capacity"] = 10

    response = client.post(
        "/api/v1/routes/optimize",
        json=payload,
        headers=HEADERS,
    )
    assert response.status_code == 422


def test_duplicate_stop_ids_are_rejected():
    payload = dict(SAMPLE_ROUTE)
    payload["stops"] = SAMPLE_ROUTE["stops"] + [SAMPLE_ROUTE["stops"][0]]

    response = client.post(
        "/api/v1/routes/optimize",
        json=payload,
        headers=HEADERS,
    )
    assert response.status_code == 422


def test_invalid_coordinates_are_rejected():
    payload = dict(SAMPLE_ROUTE)
    payload["depot"] = {"latitude": 120, "longitude": 0}

    response = client.post(
        "/api/v1/routes/optimize",
        json=payload,
        headers=HEADERS,
    )
    assert response.status_code == 422


def test_impossible_delivery_window_is_rejected():
    payload = dict(SAMPLE_ROUTE)
    payload["stops"] = [
        {
            "stop_id": "IMPOSSIBLE",
            "location": {"latitude": 22.7300, "longitude": 75.8700},
            "demand": 1,
            "window_start": 0,
            "window_end": 0,
            "service_minutes": 0,
        }
    ]

    response = client.post(
        "/api/v1/routes/optimize",
        json=payload,
        headers=HEADERS,
    )
    assert response.status_code == 422
    assert response.json()["detail"]["code"] == "ROUTE_INFEASIBLE"


def test_pipeline_processes_and_chunks_record():
    payload = {
        "records": [
            {
                "record_id": "DOC-1",
                "tenant_id": "TENANT-A",
                "source_type": "shipment",
                "content": "Shipment delayed due to heavy rain. Driver is waiting.",
                "source_version": "1",
            }
        ],
        "chunk_size": 100,
        "overlap": 10,
    }

    response = client.post(
        "/api/v1/pipeline/process",
        json=payload,
        headers=HEADERS,
    )

    assert response.status_code == 200
    body = response.json()
    assert body["records_processed"] == 1
    assert body["records"][0]["tenant_id"] == "TENANT-A"
    assert body["records"][0]["chunk_count"] >= 1
    assert len(body["records"][0]["chunks"][0]["feature_vector"]) == 64


def test_pipeline_skips_empty_content():
    payload = {
        "records": [
            {
                "record_id": "EMPTY",
                "tenant_id": "TENANT-A",
                "source_type": "shipment",
                "content": "   ",
            }
        ]
    }

    response = client.post(
        "/api/v1/pipeline/process",
        json=payload,
        headers=HEADERS,
    )

    assert response.status_code == 200
    assert response.json()["empty_records_skipped"] == 1


def test_pipeline_deduplicates_identical_records():
    record = {
        "record_id": "DOC-2",
        "tenant_id": "TENANT-A",
        "source_type": "shipment",
        "content": "Shipment delivered successfully.",
        "source_version": "1",
    }

    response = client.post(
        "/api/v1/pipeline/process",
        json={"records": [record, record]},
        headers=HEADERS,
    )

    assert response.status_code == 200
    assert response.json()["records_processed"] == 1
    assert response.json()["duplicates_skipped"] == 1


def test_pipeline_rejects_invalid_overlap():
    response = client.post(
        "/api/v1/pipeline/process",
        json={
            "records": [
                {
                    "record_id": "DOC-3",
                    "tenant_id": "TENANT-A",
                    "source_type": "shipment",
                    "content": "Text",
                }
            ],
            "chunk_size": 100,
            "overlap": 100,
        },
        headers=HEADERS,
    )
    assert response.status_code == 422


def test_unknown_fields_are_rejected():
    payload = dict(SAMPLE_ROUTE)
    payload["unexpected"] = "not allowed"

    response = client.post(
        "/api/v1/routes/optimize",
        json=payload,
        headers=HEADERS,
    )
    assert response.status_code == 422


def test_pipeline_requires_authentication():
    response = client.post(
        "/api/v1/pipeline/process",
        json={
            "records": [
                {
                    "record_id": "DOC-4",
                    "tenant_id": "TENANT-A",
                    "source_type": "shipment",
                    "content": "Some content",
                }
            ]
        },
    )
    assert response.status_code == 401
