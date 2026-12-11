# Ingestion Pipeline

Modern endpoint: POST /api/v1/ingestion/batches

Capabilities:
- Input validation.
- Text normalization.
- SHA-256 content hashing.
- Deterministic chunking.
- Deterministic 16-dimensional feature generation.
- JSONL persistence.
- Batch manifests.
- Idempotent retries.
- Duplicate detection.
- Batch ID conflict detection.
- Recovery from incomplete manifest updates.

Generated SHA-256 feature vectors are NOT semantic embeddings.

Storage is local filesystem-based. There is no distributed worker queue or cloud vector database.

Legacy endpoint: POST /api/v1/pipeline/process. It is retained for compatibility and is not the durable modern pipeline.
