from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .config import settings
from .database import check_database
from .schemas import TrackingEventCreate
from .security import require_service_auth
from .service import ingest_event, list_events, get_latest_event


app = FastAPI(
    title="RouteSphere Tracking Service",
    version="1.0.0",
    description="Tenant-isolated GPS tracking and shipment event ingestion.",
)


@app.exception_handler(RequestValidationError)
async def validation_error_handler(request, exc):
    return JSONResponse(
        status_code=422,
        content={
            "error": "validation_error",
            "message": "Request validation failed",
            "details": [
                {
                    "field": ".".join(str(x) for x in item["loc"]),
                    "message": item["msg"],
                }
                for item in exc.errors()
            ],
        },
    )


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "routesphere-tracking",
        "version": "1.0.0",
    }


@app.get("/ready")
def readiness():
    try:
        check_database()
        return {
            "status": "ready",
            "database": "connected",
        }
    except Exception:
        raise HTTPException(
            status_code=503,
            detail="Tracking database is unavailable",
        )


@app.post("/api/v1/tracking/events", status_code=201)
def create_tracking_event(
    payload: TrackingEventCreate,
    tenant_id=Depends(require_service_auth),
):
    return ingest_event(tenant_id, payload)


@app.get("/api/v1/tracking/shipments/{shipment_id}/events")
def shipment_events(
    shipment_id: str,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=settings.max_page_size),
    tenant_id=Depends(require_service_auth),
):
    from uuid import UUID

    try:
        shipment_uuid = UUID(shipment_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid shipment ID")

    return list_events(tenant_id, shipment_uuid, page, page_size)


@app.get("/api/v1/tracking/shipments/{shipment_id}/latest")
def latest_tracking_event(
    shipment_id: str,
    tenant_id=Depends(require_service_auth),
):
    from uuid import UUID

    try:
        shipment_uuid = UUID(shipment_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid shipment ID")

    result = get_latest_event(tenant_id, shipment_uuid)

    if not result:
        raise HTTPException(status_code=404, detail="No tracking events found")

    return result
