# Architecture

- app/main.py: HTTP endpoints and authentication.
- app/schemas.py: Modern request and response models.
- app/optimizer.py: Route optimization.
- app/pipeline.py: Durable ingestion pipeline.
- app/models.py: Legacy request models.
- app/legacy_pipeline.py: Legacy ingestion.
- tests/: Automated tests.
- scripts/: Benchmark utilities.
- evidence/: Generated verification evidence.

Route requests are authenticated, validated, optimized and returned as structured responses.

Ingestion requests are authenticated, validated, normalized, hashed, chunked, processed and persisted with batch manifests.

Modern ingestion uses local filesystem storage. It is not a distributed database.
