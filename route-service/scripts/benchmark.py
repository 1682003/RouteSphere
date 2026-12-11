import json
import platform
import statistics
import sys
import time
from pathlib import Path

# Add the route-service root to Python's import path.
PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))

from app.optimizer import optimize_route
from app.schemas import RouteRequest


def build_request():
    stops = []

    for index in range(100):
        lat = 22.70 + ((index % 10) * 0.002)
        lon = 75.80 + ((index // 10) * 0.002)

        stops.append(
            {
                "stop_id": f"BENCH-{index:03d}",
                "lat": lat,
                "lon": lon,
                "demand": 1,
                "window_start_min": 0,
                "window_end_min": 2880,
                "service_minutes": 2,
            }
        )

    payload = {
        "vehicle": {
            "vehicle_id": "BENCH-VAN",
            "start_lat": 22.70,
            "start_lon": 75.80,
            "capacity": 200,
            "speed_kmh": 35,
            "start_time_min": 480,
            "return_to_depot": True,
        },
        "stops": stops,
    }

    return RouteRequest.model_validate(payload)


def main():
    request = build_request()
    repetitions = 5
    measurements = []
    result = None

    for _ in range(repetitions):
        started = time.perf_counter()
        result = optimize_route(request)
        measurements.append((time.perf_counter() - started) * 1000)

    report = {
        "benchmark": "routesphere-route-optimization",
        "algorithm": result.algorithm,
        "algorithm_version": result.algorithm_version,
        "input_stops": len(request.stops),
        "completed_stops": result.stop_count,
        "repetitions": repetitions,
        "elapsed_ms": {
            "samples": [round(value, 3) for value in measurements],
            "minimum": round(min(measurements), 3),
            "median": round(statistics.median(measurements), 3),
            "mean": round(statistics.mean(measurements), 3),
            "maximum": round(max(measurements), 3),
        },
        "total_distance_km": result.total_distance_km,
        "total_travel_minutes": result.total_travel_minutes,
        "python_version": platform.python_version(),
        "platform": platform.platform(),
        "limitations": [
            "Local microbenchmark; not a production performance guarantee.",
            "Synthetic coordinates and delivery data.",
            "Does not measure network, database, or road-routing latency.",
        ],
    }

    evidence_dir = PROJECT_ROOT / "evidence"
    evidence_dir.mkdir(parents=True, exist_ok=True)

    output_path = evidence_dir / "route-optimization-benchmark.json"
    output_path.write_text(
        json.dumps(report, indent=2),
        encoding="utf-8",
    )

    print(json.dumps(report, indent=2))
    print(f"\nEvidence saved to: {output_path}")


if __name__ == "__main__":
    main()
