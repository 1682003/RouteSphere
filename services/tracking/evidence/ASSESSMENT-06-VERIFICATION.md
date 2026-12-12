# Assessment 06 — Verification Record

Date: 2026-12-12
Project: RouteSphere
Assessment: 06 — FastAPI Tracking Service

## Automated tests

Python:
- 10 passed
- 0 failed
- Standalone PostgreSQL integration test passed

Node.js backend:
- 68 passed
- 0 failed
- 0 skipped

Express tracking integration:
- 10 tests passed

## Runtime checks

- GET /health: healthy
- GET /ready: ready, database connected
- PostgreSQL event persistence: passed
- Tenant isolation: passed
- Event idempotency: passed
- Forged tenant header protection: passed

## Quality checks

- Python compileall: passed
- pip check: no broken requirements
- git diff --check: passed
- Local environment files and Python virtual environment: Git-ignored

## HTTP benchmark

Sequential local requests:

| Endpoint | Requests | Successes | Mean ms | Median ms | P95 ms | P99 ms |
|---|---:|---:|---:|---:|---:|---:|
| /health | 100 | 100 | 3.972 | 2.553 | 4.048 | 18.762 |
| /ready | 100 | 100 | 39.306 | 28.061 | 108.614 | 131.936 |

This is a local endpoint-latency benchmark, not an ingestion throughput
or production-capacity benchmark.

## Warning

Python test execution reported a non-fatal Starlette/AnyIO deprecation warning.
