import hashlib
import json
import os
import re
from pathlib import Path
from typing import Any

from pydantic import ValidationError

from .schemas import IngestionRecord


FEATURE_VERSION = "sha256-feature-v1"
CHUNK_WORDS = 100


class BatchConflictError(Exception):
    pass


def _canonical_hash(value: Any) -> str:
    payload = json.dumps(
        value,
        sort_keys=True,
        ensure_ascii=False,
        separators=(",", ":"),
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()


def _atomic_json(path: Path, value: dict) -> None:
    temporary = path.with_suffix(path.suffix + ".tmp")
    temporary.write_text(
        json.dumps(value, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    os.replace(temporary, path)


def _feature_vector(text: str) -> list[float]:
    digest = hashlib.sha256(
        f"{FEATURE_VERSION}:{text}".encode("utf-8")
    ).digest()

    return [
        round((byte / 127.5) - 1.0, 6)
        for byte in digest[:16]
    ]


def _chunk_text(text: str) -> list[str]:
    words = text.split()

    if not words:
        return []

    return [
        " ".join(words[index:index + CHUNK_WORDS])
        for index in range(0, len(words), CHUNK_WORDS)
    ]


def process_batch(batch_id: str, raw_records: list[dict]) -> dict:
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", batch_id):
        raise ValueError("batch_id may contain only letters, numbers, _ and -")

    if not raw_records:
        raise ValueError("At least one record is required")

    if len(raw_records) > 500:
        raise ValueError("A batch cannot exceed 500 records")

    data_dir = Path(
        os.getenv("ROUTE_SERVICE_DATA_DIR", "data/processed")
    ).resolve()

    data_dir.mkdir(parents=True, exist_ok=True)

    output_path = data_dir / f"{batch_id}.jsonl"
    manifest_path = data_dir / f"{batch_id}.manifest.json"

    request_hash = _canonical_hash(raw_records)
    resumed = manifest_path.exists()

    if resumed:
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

        if manifest.get("request_hash") != request_hash:
            raise BatchConflictError(
                "batch_id already exists with a different request payload"
            )
    else:
        manifest = {
            "batch_id": batch_id,
            "request_hash": request_hash,
            "dataset_version": "1.0.0",
            "feature_version": FEATURE_VERSION,
            "processed_ids": {},
            "duplicate_count": 0,
            "failures": [],
            "chunk_count": 0,
        }
        _atomic_json(manifest_path, manifest)

    processed_ids = manifest["processed_ids"]
    failures = list(manifest.get("failures", []))
    duplicate_count = int(manifest.get("duplicate_count", 0))
    chunk_count = int(manifest.get("chunk_count", 0))

    # Recover successful records from the durable JSONL file if necessary.
    if output_path.exists():
        with output_path.open("r", encoding="utf-8") as handle:
            for line in handle:
                if not line.strip():
                    continue
                saved = json.loads(line)
                processed_ids.setdefault(
                    saved["record_id"],
                    saved["content_hash"],
                )

    seen_in_request: dict[str, str] = {}

    for index, raw in enumerate(raw_records):
        try:
            record = IngestionRecord.model_validate(raw)
            normalized_text = " ".join(record.text.split())

            if not normalized_text:
                raise ValueError("text must not be empty")

            content_hash = _canonical_hash(normalized_text.lower())

            if record.record_id in seen_in_request:
                if seen_in_request[record.record_id] == content_hash:
                    duplicate_count += 1
                    continue

                raise ValueError(
                    "Duplicate record_id has conflicting content in this batch"
                )

            seen_in_request[record.record_id] = content_hash

            if record.record_id in processed_ids:
                if processed_ids[record.record_id] == content_hash:
                    duplicate_count += 1
                    continue

                raise ValueError(
                    "record_id already exists with different content"
                )

            chunks = _chunk_text(normalized_text)

            output_record = {
                "record_id": record.record_id,
                "source": record.source,
                "dataset_version": record.dataset_version,
                "content_hash": content_hash,
                "feature_version": FEATURE_VERSION,
                "metadata": record.metadata,
                "chunks": [
                    {
                        "chunk_index": chunk_index,
                        "text": chunk,
                        "features": _feature_vector(chunk),
                    }
                    for chunk_index, chunk in enumerate(chunks)
                ],
            }

            with output_path.open("a", encoding="utf-8") as handle:
                handle.write(
                    json.dumps(output_record, ensure_ascii=False) + "\n"
                )
                handle.flush()
                os.fsync(handle.fileno())

            processed_ids[record.record_id] = content_hash
            chunk_count += len(chunks)

            manifest["processed_ids"] = processed_ids
            manifest["chunk_count"] = chunk_count
            manifest["duplicate_count"] = duplicate_count
            manifest["failures"] = failures
            _atomic_json(manifest_path, manifest)

        except (ValidationError, ValueError, TypeError) as error:
            failures.append(
                {
                    "index": index,
                    "record_id": (
                        raw.get("record_id")
                        if isinstance(raw, dict)
                        else None
                    ),
                    "error": str(error)[:500],
                }
            )

            manifest["failures"] = failures
            manifest["processed_ids"] = processed_ids
            manifest["duplicate_count"] = duplicate_count
            manifest["chunk_count"] = chunk_count
            _atomic_json(manifest_path, manifest)

    return {
        "batch_id": batch_id,
        "dataset_version": manifest["dataset_version"],
        "received": len(raw_records),
        "processed": len(processed_ids),
        "duplicate_count": duplicate_count,
        "failed_count": len(failures),
        "chunk_count": chunk_count,
        "resumed": resumed,
        "failures": failures,
    }
