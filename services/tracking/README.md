# RouteSphere Assessment 06
## FastAPI Tracking Service

Version: 1.0.0

### Features
- FastAPI tracking microservice.
- Internal service-token authentication.
- Tenant-scoped shipment access.
- GPS coordinate validation.
- Timezone-aware event timestamps.
- Idempotent event ingestion using tenant and event ID.
- PostgreSQL persistence.
- Paginated event history.
- Latest shipment location endpoint.
- Health and readiness checks.

### Endpoints

GET /health

GET /ready

POST /api/v1/tracking/events

GET /api/v1/tracking/shipments/{shipment_id}/events

GET /api/v1/tracking/shipments/{shipment_id}/latest

### Required headers for protected endpoints

X-Service-Token: configured internal service token

X-Tenant-ID: authenticated tenant UUID

The tenant header must only be supplied by a trusted authenticated backend.
Do not expose the service token to browsers or public clients.

### Event example

{
  "event_id": "gps-device-001-00001",
  "shipment_id": "00000000-0000-0000-0000-000000000001",
  "latitude": 22.7196,
  "longitude": 75.8577,
  "recorded_at": "2026-12-11T10:30:00Z",
  "source": "GPS",
  "metadata": {
    "device_id": "DEMO-DEVICE-01"
  }
}

### Run

python -m uvicorn app.main:app --host 127.0.0.1 --port 8010

### Tests

python -m pytest -q
