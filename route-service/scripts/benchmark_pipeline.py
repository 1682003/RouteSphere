import json
import os
import statistics
import sys
import tempfile
import time
from pathlib import Path

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))

from app.pipeline import process_batch


def build_records(count=100):
    records = []

    for index in range(count):
        records.append(
            {
                "record_id": f"PIPE-BENCH-{index:04d}",
                "source": "benchmark",
                "dataset_version": "1.0.0",
                "metadata": {
                    "category": "shipment",
                    "benchmark_index": index,
                },
                "text": (
                    f"Shipment {index} is assigned to a delivery vehicle. "
                    f"It has delivery priority {index % 5}. "
                    f"The destination is in the Indore logistics region. "
                    f"Record number {index} is used for pipeline benchmarking."
                ),
            }
        )

    return records


def main():
    records = build_records()
    timings = []

    with tempfile.TemporaryDirectory(prefix="routesphere-pipeline-") as temp:
        os.environ["ROUTE_SERVICE_DATA_DIR"] = temp

        started = time.perf_counter()
        first_result = process_batch("pipeline-benchmark-v1", records)
        first_elapsed = (time.perf_counter() - started) * 1000

        started = time.perf_counter()
        resume_result = process_batch("pipeline-benchmark-v1", records)
        resume_elapsed = (time.perf_counter() - started) * 1000

        timings.extend([first_elapsed, resume_elapsed])

        if first_result["processed"] != len(records):
            raise RuntimeError("Not all benchmark records were processed.")

        if first_result["failed_count"] != 0:
            raise RuntimeError("Pipeline reported failed records.")

        if resume_result["duplicate_count"] < len(records):
            raise RuntimeError("Idempotent resume did not detect expected duplicates.")

        report = {
            "benchmark": "routesphere-ingestion-pipeline",
            "dataset_version": first_result["dataset_version"],
            "input_records": len(records),
            "initial_run": {
                "elapsed_ms": round(first_elapsed, 3),
                "processed": first_result["processed"],
                "failed": first_result["failed_count"],
                "chunks": first_result["chunk_count"],
            },
            "idempotent_resume": {
                "elapsed_ms": round(resume_elapsed, 3),
                "resumed": resume_result["resumed"],
                "duplicate_count": resume_result["duplicate_count"],
                "failed": resume_result["failed_count"],
            },
            "timing_summary_ms": {
                "minimum": round(min(timings), 3),
                "median": round(statistics.median(timings), 3),
                "maximum": round(max(timings), 3),
            },
            "validation": {
                "all_records_processed": True,
                "zero_initial_failures": True,
                "repeat_request_is_idempotent": True,
            },
            "limitations": [
                "Synthetic benchmark records.",
                "Local filesystem benchmark; excludes network and database latency.",
                "Deterministic SHA-256 features are not semantic embeddings.",
                "Results are environment-specific and not production guarantees.",
            ],
        }

    evidence_dir = PROJECT_ROOT / "evidence"
    evidence_dir.mkdir(parents=True, exist_ok=True)

    output_path = evidence_dir / "pipeline-benchmark.json"
    output_path.write_text(
        json.dumps(report, indent=2),
        encoding="utf-8",
    )

    print(json.dumps(report, indent=2))
    print(f"\nEvidence saved to: {output_path}")


if __name__ == "__main__":
    main()
