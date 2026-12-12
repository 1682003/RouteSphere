# RouteSphere Tracking Service — Assessment 06

## Overview

Independent FastAPI service providing tenant-scoped shipment GPS tracking.
The Express backend authenticates users and proxies authorized requests to
the internal tracking service.

## Runtime

- Python 3.12
- FastAPI 0.115.12
- Pydantic 2
- PostgreSQL
- psycopg 3
- Uvicorn
- pytest and HTTPX

## Endpoints

| Method | Endpoint | Purpose |
|---|---|---|
| GET | /health | Process health |
| GET | /ready | Database readiness |
| POST | /api/v1/tracking/events | Ingest GPS event |
| GET | /api/v1/tracking/shipments/{shipment_id}/events | Paginated event history |
| GET | /api/v1/tracking/shipments/{shipment_id}/latest | Latest recorded event |

Protected FastAPI endpoints require X-Service-Token and X-Tenant-ID.
These are internal service credentials. Public clients must not call FastAPI
directly or supply a trusted tenant header.

## Express integration

The Express backend authenticates the user first. Its tracking router takes
the tenant ID from the authenticated request context and injects the internal
service token and tenant header when forwarding requests.

Configure these backend variables:

- TRACKING_SERVICE_URL
- TRACKING_SERVICE_API_KEY

The API key must match SERVICE_API_KEY in the tracking service environment.

## Event validation and reliability

- Latitude range: -90 to 90.
- Longitude range: -180 to 180.
- Timestamp must include timezone information.
- Request schemas reject unknown fields.
- Event ingestion uses a PostgreSQL transaction and advisory lock.
- Duplicate event IDs are checked within a tenant.
- JSON metadata is explicitly adapted using psycopg Jsonb.
- Pagination inputs are validated.
- Health and readiness are separate checks.

## Data isolation

All shipment and event queries include tenant ID.
The database also enforces the composite tenant/shipment foreign key.
Tenant context is established transaction-locally using PostgreSQL
set_config('app.tenant_id', ..., true).

The Express proxy obtains tenant identity from authenticated middleware.
Client-supplied tenant headers cannot override the authenticated tenant.

## Run locally

From services/tracking:

    .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8010

OpenAPI UI: http://127.0.0.1:8010/docs

## Tests

Python tracking service:

    .venv\Scripts\python.exe -m pytest tests -v

Backend and Express integration:

    npm test

The Python database integration test creates a synthetic event against an
existing shipment, verifies persistence, idempotency, pagination and tenant
isolation, and cleans up its test event.

The Express tracking tests exercise authenticated proxy requests, event
ingestion, duplicate handling, history, latest-event retrieval, tenant
isolation, forged tenant-header protection and invalid inputs.

## Verification results

Results observed during the implementation session:

| Verification | Result |
|---|---|
| Python tracking tests | 10 passed, 0 failed |
| Backend Node.js tests | 68 passed, 0 failed |
| Express tracking integration tests | 10 passed |
| PostgreSQL integration test | Passed |
| Tenant isolation integration | Passed |
| Forged tenant-header protection | Passed |
| Event idempotency | Passed |
| Python compilation | Passed |
| Python dependency check | Passed |
| Health endpoint | Healthy |
| Database readiness endpoint | Connected |
| Git whitespace check | Passed |

Starlette emitted one non-fatal AnyIO deprecation warning during Python tests.

## Benchmark

The local HTTP benchmark sent 100 sequential requests to each endpoint.
All 200 requests succeeded.

| Endpoint | Requests | Mean (ms) | Median (ms) | P95 (ms) | P99 (ms) |
|---|---:|---:|---:|---:|---:|
| /health | 100 | 3.972 | 2.553 | 4.048 | 18.762 |
| /ready | 100 | 39.306 | 28.061 | 108.614 | 131.936 |

Machine-readable and Markdown benchmark output:

- evidence/tracking-benchmark.json
- evidence/tracking-benchmark.md

The benchmark measures local health/readiness HTTP latency only. It does not
measure event-ingestion throughput, concurrent capacity or production load.

## Current limitations

ETA prediction and geospatial route-distance estimation are not claimed by
this service. They require reliable destination coordinates and a defined
travel-time model. A latest GPS point alone is insufficient to calculate a
defensible ETA.

Production deployment still requires TLS, managed secret storage, monitoring,
retention policies, load testing and operational review.

## Security considerations

- The service token must remain server-side.
- Do not expose tracking credentials to browser clients.
- Tenant context must be established within every tenant-scoped transaction.
- PostgreSQL row-level security must remain enabled.
- Runtime database credentials must not have superuser or RLS-bypass privileges.
- Database credentials and service tokens must not be committed.
