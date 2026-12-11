# RouteSphere Python Route Optimization Service

Assessment 05/15 — Version 1.0.0

## Features
- FastAPI route optimization API.
- Haversine distance estimation.
- Greedy nearest-feasible-stop algorithm.
- Vehicle capacity and delivery-window validation.
- Estimated travel time and optional depot return.
- Durable batch ingestion.
- SHA-256 hashing, normalization and chunking.
- Deterministic feature generation.
- Idempotent retries and batch conflict detection.
- Legacy API compatibility.

## Setup
Create a virtual environment and install requirements:
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

## Run
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8001

## Endpoints
- GET /health
- GET /ready
- POST /api/v1/routes/optimize
- POST /api/v1/ingestion/batches
- POST /api/v1/pipeline/process (legacy)

Protected endpoints require X-Service-Token. Legacy X-Service-Key is also supported.

## Algorithm
The optimizer uses a greedy nearest-feasible-stop heuristic. It estimates straight-line distance using Haversine and travel time using configured average speed. It checks vehicle capacity and delivery windows.

## Limitations
This is not a globally optimal routing solver. It does not use road networks, live traffic, road closures, tolls or driver-break constraints.

## Ingestion
The modern pipeline normalizes text, calculates SHA-256 hashes, creates chunks, generates deterministic 16-dimensional SHA-256-derived feature vectors, persists JSONL records and maintains batch manifests.

These feature vectors are NOT semantic embeddings. Storage is local filesystem-based, not a cloud vector database.

## Verification
Run pytest, compileall, pip check and both benchmark scripts before submission.

Benchmark timings depend on the execution environment and do not establish production performance.

## Security
Protected endpoints require authentication. Missing service configuration fails closed. Never commit real credentials or tokens.
