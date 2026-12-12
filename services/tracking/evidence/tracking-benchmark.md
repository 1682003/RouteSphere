# Tracking Service Benchmark Evidence

- Timestamp (UTC): 2026-12-12T02:56:35.998708+00:00
- Service: http://127.0.0.1:8010
- Requests per endpoint: 100
- Scope: HTTP health and readiness endpoint latency.
- This is not a tracking-event ingestion throughput benchmark.

| Endpoint | Requests | Failures | Mean (ms) | Median (ms) | P95 (ms) | P99 (ms) |
|---|---:|---:|---:|---:|---:|---:|
| health | 100 | 0 | 3.972 | 2.553 | 4.048 | 18.762 |
| readiness | 100 | 0 | 39.306 | 28.061 | 108.614 | 131.936 |

## Method

The benchmark sends sequential HTTP GET requests to `/health` and `/ready`.
Each request must return HTTP 200. Latency is measured client-side using
Python's `time.perf_counter()`. Results are environment-dependent and are
not a production capacity guarantee.
