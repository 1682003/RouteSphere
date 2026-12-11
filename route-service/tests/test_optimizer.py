import pytest

from app.optimizer import RouteInfeasibleError, haversine_km, optimize_route
from app.schemas import RouteRequest


def sample_request():
    return RouteRequest.model_validate(
        {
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
                    "stop_id": "STOP-01",
                    "lat": 22.7250,
                    "lon": 75.8600,
                    "demand": 20,
                    "window_start_min": 480,
                    "window_end_min": 900,
                    "service_minutes": 5,
                },
                {
                    "stop_id": "STOP-02",
                    "lat": 22.7300,
                    "lon": 75.8700,
                    "demand": 30,
                    "window_start_min": 480,
                    "window_end_min": 900,
                    "service_minutes": 10,
                },
            ],
        }
    )


def test_haversine_same_coordinate_is_zero():
    assert haversine_km(22.7, 75.8, 22.7, 75.8) == 0


def test_route_success_and_metrics():
    result = optimize_route(sample_request())

    assert result.stop_count == 2
    assert result.total_demand == 50
    assert result.total_distance_km > 0
    assert result.total_travel_minutes > 0
    assert len(result.route) == 2
    assert result.route[0].sequence == 1
    assert result.route[1].sequence == 2
    assert result.return_distance_km > 0


def test_capacity_exceeded():
    request = sample_request()
    request.vehicle.capacity = 10

    with pytest.raises(RouteInfeasibleError):
        optimize_route(request)


def test_delivery_window_infeasible():
    payload = sample_request().model_dump()
    payload["stops"][0]["window_start_min"] = 1200
    payload["stops"][0]["window_end_min"] = 1201
    payload["stops"][1]["window_start_min"] = 1200
    payload["stops"][1]["window_end_min"] = 1201

    result = RouteRequest.model_validate(payload)

    with pytest.raises(RouteInfeasibleError):
        optimize_route(result)


def test_invalid_coordinates_rejected():
    payload = sample_request().model_dump()
    payload["stops"][0]["lat"] = 100

    with pytest.raises(Exception):
        RouteRequest.model_validate(payload)


def test_duplicate_stop_ids_rejected():
    payload = sample_request().model_dump()
    payload["stops"][1]["stop_id"] = payload["stops"][0]["stop_id"]

    with pytest.raises(Exception):
        RouteRequest.model_validate(payload)


def test_return_to_depot_can_be_disabled():
    payload = sample_request().model_dump()
    payload["vehicle"]["return_to_depot"] = False

    result = optimize_route(RouteRequest.model_validate(payload))

    assert result.return_distance_km == 0
