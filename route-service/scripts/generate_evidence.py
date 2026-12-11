import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from app.optimizer import optimize_route
from app.schemas import RouteRequest
from app.pipeline import process_batch
from app.legacy_pipeline import process_legacy_pipeline


def save_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(value, indent=2, ensure_ascii=False),
        encoding="utf-8",
    )


def generate_route_evidence():
    payload = {
        "vehicle": {
            "vehicle_id": "VAN-DEMO-01",
            "start_lat": 22.7196,
            "start_lon": 75.8577,
            "capacity": 100,
            "speed_kmh": 35,
            "start_time_min": 480,
            "return_to_depot": True,
        },
        "stops": [
            {
                "stop_id": "SHIP-001",
                "lat": 22.7250,
                "lon": 75.8650,
                "demand": 20,
                "window_start_min": 480,
                "window_end_min": 700,
                "service_minutes": 5,
            },
            {
                "stop_id": "SHIP-002",
                "lat": 22.7300,
                "lon": 75.8700,
                "demand": 30,
                "window_start_min": 480,
                "window_end_min": 720,
                "service_minutes": 10,
            },
            {
                "stop_id": "SHIP-003",
                "lat": 22.7100,
                "lon": 75.8500,
                "demand": 15,
                "window_start_min": 480,
                "window_end_min": 750,
                "service_minutes": 5,
            },
        ],
    }

    request = RouteRequest.model_validate(payload)
    result = optimize_route(request)

    save_json(ROOT / "evidence" / "route-request.json", payload)
    save_json(
        ROOT / "evidence" / "route-response.json",
        result.model_dump(),
    )


def generate_modern_pipeline_evidence():
    records = [
        {
            "record_id": "SHIPMENT-DEMO-001",
            "text": (
                "Shipment SHIPMENT-DEMO-001 is scheduled for delivery "
                "in Indore. Delivery window is 09:00 to 12:00."
            ),
            "source": "shipment-system",
            "metadata": {
                "tenant": "TENANT-DEMO",
                "category": "shipment",
            },
            "dataset_version": "1.0.0",
        },
        {
            "record_id": "DRIVER-DEMO-001",
            "text": (
                "Driver DEMO-001 is assigned to the morning delivery shift."
            ),
            "source": "fleet-system",
            "metadata": {
                "tenant": "TENANT-DEMO",
                "category": "driver",
            },
            "dataset_version": "1.0.0",
        },
    ]

    with tempfile.TemporaryDirectory(
        prefix="routesphere-evidence-"
    ) as temp:
        os.environ["ROUTE_SERVICE_DATA_DIR"] = temp

        result = process_batch(
            "assessment05-evidence",
            records,
        )

        output_file = (
            Path(temp) / "assessment05-evidence.jsonl"
        )

        generated_records = []

        if output_file.exists():
            for line in output_file.read_text(
                encoding="utf-8"
            ).splitlines():
                if line.strip():
                    generated_records.append(json.loads(line))

        manifest_file = (
            Path(temp) / "assessment05-evidence.manifest.json"
        )

        manifest = json.loads(
            manifest_file.read_text(encoding="utf-8")
        )

        save_json(
            ROOT / "evidence" / "pipeline-request.json",
            {
                "batch_id": "assessment05-evidence",
                "records": records,
            },
        )

        save_json(
            ROOT / "evidence" / "pipeline-response.json",
            result,
        )

        save_json(
            ROOT / "evidence" / "pipeline-generated-records.json",
            generated_records,
        )

        save_json(
            ROOT / "evidence" / "pipeline-manifest.json",
            manifest,
        )


def generate_legacy_pipeline_evidence():
    sample_path = ROOT / "data" / "samples" / "pipeline_request.json"

    payload = json.loads(
        sample_path.read_text(encoding="utf-8")
    )

    result = process_legacy_pipeline(payload)

    save_json(
        ROOT / "evidence" / "legacy-pipeline-request.json",
        payload,
    )

    save_json(
        ROOT / "evidence" / "legacy-pipeline-response.json",
        result,
    )


def generate_test_evidence():
    with tempfile.TemporaryDirectory(
        prefix="routesphere-test-evidence-"
    ) as temp:
        environment = os.environ.copy()
        environment["ROUTE_SERVICE_DATA_DIR"] = temp

        result = subprocess.run(
            [
                sys.executable,
                "-m",
                "pytest",
                "-q",
            ],
            cwd=ROOT,
            env=environment,
            capture_output=True,
            text=True,
        )

    report = {
        "command": "python -m pytest -q",
        "return_code": result.returncode,
        "passed": result.returncode == 0,
        "stdout": result.stdout,
        "stderr": result.stderr,
    }

    save_json(
        ROOT / "evidence" / "test-results.json",
        report,
    )

    print(result.stdout)

    if result.stderr:
        print(result.stderr)

    if result.returncode != 0:
        raise RuntimeError("Automated test suite failed.")


def main():
    print("Generating route optimization evidence...")
    generate_route_evidence()

    print("Generating modern ingestion evidence...")
    generate_modern_pipeline_evidence()

    print("Generating legacy pipeline evidence...")
    generate_legacy_pipeline_evidence()

    print("Running automated tests and saving test evidence...")
    generate_test_evidence()

    print("\nAssessment 05 evidence generated successfully.")

    for path in sorted((ROOT / "evidence").glob("*")):
        if path.is_file():
            print(f"{path.name}: {path.stat().st_size} bytes")


if __name__ == "__main__":
    main()
