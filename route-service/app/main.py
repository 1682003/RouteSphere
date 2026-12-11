import hashlib
import hmac
import os

from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import ValidationError

from . import models
from .config import settings
from .optimizer import RouteInfeasibleError, optimize_route
from .pipeline import BatchConflictError, process_batch
from .schemas import (
    IngestionBatchRequest,
    IngestionBatchResponse,
    RouteRequest,
)
from .legacy_pipeline import process_legacy_pipeline


app = FastAPI(
    title="RouteSphere Route Optimization Service",
    version="1.0.0",
    description="Bounded internal logistics optimization and data processing service.",
)


def require_service_token(
    x_service_token: str | None = Header(default=None, alias="X-Service-Token"),
    x_service_key: str | None = Header(default=None, alias="X-Service-Key"),
):
    if x_service_token is not None:
        expected = os.getenv("ROUTE_SERVICE_TOKEN")

        if not expected:
            raise HTTPException(
                status_code=503,
                detail="Internal service authentication is not configured",
            )

        supplied = x_service_token
    elif x_service_key is not None:
        expected = settings.service_api_key
        supplied = x_service_key
    else:
        raise HTTPException(
            status_code=401,
            detail="Internal service credentials are required",
        )

    if not expected or not hmac.compare_digest(supplied, expected):
        raise HTTPException(
            status_code=401,
            detail="Invalid internal service credentials",
        )


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request, exc):
    safe_errors = [
        {
            "field": ".".join(str(part) for part in error.get("loc", [])),
            "type": error.get("type", "validation_error"),
            "message": error.get("msg", "Invalid input"),
        }
        for error in exc.errors()
    ]

    return JSONResponse(
        status_code=422,
        content={
            "error": "validation_error",
            "message": "Request validation failed",
            "details": safe_errors,
        },
    )


@app.get("/health")
def health():
    return {
        "status": "healthy",
        "service": "routesphere-route-optimization",
        "version": "1.0.0",
    }


@app.get("/ready")
def readiness():
    return {
        "status": "ready",
        "service": "routesphere-route-optimization",
        "version": "1.0.0",
    }


@app.post(
    "/api/v1/routes/optimize",
    dependencies=[Depends(require_service_token)],
)
def optimize(payload: dict):
    try:
        if "depot" in payload:
            legacy_request = models.RouteRequest.model_validate(payload)

            modern_payload = {
                "vehicle": {
                    "vehicle_id": "LEGACY-VEHICLE",
                    "start_lat": legacy_request.depot.latitude,
                    "start_lon": legacy_request.depot.longitude,
                    "capacity": legacy_request.vehicle_capacity,
                    "speed_kmh": legacy_request.average_speed_kmh,
                    "start_time_min": legacy_request.departure_minute,
                    "return_to_depot": legacy_request.return_to_depot,
                },
                "stops": [
                    {
                        "stop_id": stop.stop_id,
                        "lat": stop.location.latitude,
                        "lon": stop.location.longitude,
                        "demand": stop.demand,
                        "window_start_min": stop.window_start,
                        "window_end_min": stop.window_end,
                        "service_minutes": stop.service_minutes,
                    }
                    for stop in legacy_request.stops
                ],
            }

            modern_request = RouteRequest.model_validate(modern_payload)
            result = optimize_route(modern_request)

            legacy_response = models.RouteResponse(
                algorithm=result.algorithm,
                algorithm_version=result.algorithm_version,
                feasible=True,
                total_distance_km=result.total_distance_km,
                total_travel_minutes=round(result.total_travel_minutes),
                total_waiting_minutes=round(result.total_waiting_minutes),
                total_service_minutes=round(result.total_service_minutes),
                finish_minute=round(
                    modern_request.vehicle.start_time_min
                    + result.total_elapsed_minutes
                ),
                vehicle_capacity=legacy_request.vehicle_capacity,
                allocated_demand=result.total_demand,
                capacity_remaining=round(
                    legacy_request.vehicle_capacity - result.total_demand,
                    2,
                ),
                route=[
                    models.PlannedStop(
                        sequence=leg.sequence,
                        stop_id=leg.stop_id,
                        arrival_minute=round(leg.arrival_minute),
                        departure_minute=round(leg.departure_minute),
                        distance_from_previous_km=leg.distance_km,
                        travel_minutes=round(leg.travel_minutes),
                        waiting_minutes=round(leg.waiting_minutes),
                    )
                    for leg in result.route
                ],
                return_distance_km=result.return_distance_km,
                limitations=result.limitations,
            )

            return legacy_response.model_dump()

        modern_request = RouteRequest.model_validate(payload)
        return optimize_route(modern_request).model_dump()

    except RouteInfeasibleError as error:
        if "depot" in payload:
            raise HTTPException(
                status_code=422,
                detail={
                    "code": "ROUTE_INFEASIBLE",
                    "message": str(error),
                    "unserved_stop_ids": error.unserved_stop_ids,
                },
            )

        raise HTTPException(
            status_code=422,
            detail={
                "error": "route_infeasible",
                "message": str(error),
                "unserved_stop_ids": error.unserved_stop_ids,
            },
        )

    except ValidationError as error:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "validation_error",
                "message": "Route request validation failed",
                "details": error.errors(include_url=False, include_context=False),
            },
        )


@app.post(
    "/api/v1/pipeline/process",
    dependencies=[Depends(require_service_token)],
)
def process_pipeline(payload: dict):
    try:
        return process_legacy_pipeline(payload)
    except ValidationError as error:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "validation_error",
                "message": "Pipeline request validation failed",
                "details": error.errors(include_url=False, include_context=False),
            },
        )


@app.post(
    "/api/v1/ingestion/batches",
    response_model=IngestionBatchResponse,
    dependencies=[Depends(require_service_token)],
)
def ingest(payload: IngestionBatchRequest):
    try:
        return process_batch(payload.batch_id, payload.records)
    except BatchConflictError as error:
        raise HTTPException(
            status_code=409,
            detail={
                "error": "batch_conflict",
                "message": str(error),
            },
        )
    except ValueError as error:
        raise HTTPException(
            status_code=422,
            detail={
                "error": "invalid_batch",
                "message": str(error),
            },
        )
