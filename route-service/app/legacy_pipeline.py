import hashlib
import re

from .models import PipelineRequest


def _vector(text: str) -> list[float]:
    raw = hashlib.shake_256(
        ("routesphere-feature-v1:" + text).encode("utf-8")
    ).digest(64)

    return [
        round((value / 127.5) - 1.0, 6)
        for value in raw
    ]


def _chunks(text: str, chunk_size: int, overlap: int) -> list[str]:
    text = re.sub(r"\s+", " ", text).strip()

    if not text:
        return []

    result = []
    step = chunk_size - overlap

    for start in range(0, len(text), step):
        chunk = text[start:start + chunk_size].strip()

        if chunk:
            result.append(chunk)

        if start + chunk_size >= len(text):
            break

    return result


def process_legacy_pipeline(payload: dict) -> dict:
    request = PipelineRequest.model_validate(payload)

    processed = []
    seen = set()
    duplicates_skipped = 0
    empty_records_skipped = 0

    for record in request.records:
        normalized = " ".join(record.content.split())

        if not normalized:
            empty_records_skipped += 1
            continue

        identity = hashlib.sha256(
            (
                record.tenant_id + "\0"
                + record.source_type + "\0"
                + record.source_version + "\0"
                + normalized.lower()
            ).encode("utf-8")
        ).hexdigest()

        if identity in seen:
            duplicates_skipped += 1
            continue

        seen.add(identity)

        text_chunks = _chunks(
            normalized,
            request.chunk_size,
            request.overlap,
        )

        chunks = [
            {
                "chunk_index": index,
                "text": chunk,
                "feature_vector": _vector(chunk),
            }
            for index, chunk in enumerate(text_chunks)
        ]

        processed.append(
            {
                "record_id": record.record_id,
                "tenant_id": record.tenant_id,
                "source_type": record.source_type,
                "source_version": record.source_version,
                "content_hash": identity,
                "chunk_count": len(chunks),
                "chunks": chunks,
            }
        )

    return {
        "records_received": len(request.records),
        "records_processed": len(processed),
        "duplicates_skipped": duplicates_skipped,
        "empty_records_skipped": empty_records_skipped,
        "records": processed,
    }
