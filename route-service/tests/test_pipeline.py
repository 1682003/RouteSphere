import json

import pytest

from app.pipeline import BatchConflictError, process_batch


def test_pipeline_processes_records_and_generates_chunks():
    result = process_batch(
        "batch-success",
        [
            {
                "record_id": "DOC-1",
                "text": "Shipment delivery status and route information.",
                "source": "sample",
                "metadata": {"tenant": "demo"},
            },
            {
                "record_id": "DOC-2",
                "text": "Vehicle capacity and delivery schedule.",
                "source": "sample",
            },
        ],
    )

    assert result["processed"] == 2
    assert result["failed_count"] == 0
    assert result["chunk_count"] == 2


def test_empty_text_is_reported_as_failed_record():
    result = process_batch(
        "batch-empty",
        [{"record_id": "EMPTY-1", "text": "   "}],
    )

    assert result["failed_count"] == 1
    assert result["processed"] == 0


def test_malformed_record_does_not_abort_valid_records():
    result = process_batch(
        "batch-malformed",
        [
            {"record_id": "GOOD", "text": "valid logistics text"},
            {"record_id": "BAD", "text": 123},
        ],
    )

    assert result["processed"] == 1
    assert result["failed_count"] == 1


def test_duplicate_records_are_deduplicated():
    record = {"record_id": "DUP-1", "text": "same content"}

    result = process_batch(
        "batch-duplicates",
        [record, record],
    )

    assert result["processed"] == 1
    assert result["duplicate_count"] == 1


def test_same_batch_retry_is_idempotent(tmp_path, monkeypatch):
    monkeypatch.setenv("ROUTE_SERVICE_DATA_DIR", str(tmp_path))

    records = [{"record_id": "IDEMP-1", "text": "repeatable content"}]

    first = process_batch("batch-retry", records)
    second = process_batch("batch-retry", records)

    assert first["processed"] == 1
    assert second["processed"] == 1
    assert second["resumed"] is True

    output = tmp_path / "batch-retry.jsonl"
    lines = output.read_text(encoding="utf-8").splitlines()

    assert len(lines) == 1


def test_batch_id_conflict_rejected():
    process_batch(
        "batch-conflict",
        [{"record_id": "A", "text": "original"}],
    )

    with pytest.raises(BatchConflictError):
        process_batch(
            "batch-conflict",
            [{"record_id": "A", "text": "changed"}],
        )


def test_feature_vectors_are_deterministic(tmp_path, monkeypatch):
    monkeypatch.setenv("ROUTE_SERVICE_DATA_DIR", str(tmp_path))

    process_batch(
        "batch-features",
        [{"record_id": "FEATURE-1", "text": "deterministic feature text"}],
    )

    saved = json.loads(
        (tmp_path / "batch-features.jsonl").read_text(encoding="utf-8")
    )

    features = saved["chunks"][0]["features"]

    assert len(features) == 16
    assert all(-1 <= value <= 1 for value in features)
