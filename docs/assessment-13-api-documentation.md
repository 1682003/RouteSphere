# Assessment 13 — API Documentation

## Backend API
The backend API is served locally on port 14010.

OpenAPI inventory:
- docs/api/routesphere-openapi.json

The inventory covers the principal authentication, shipment, fleet,
driver, tracking, document and dispatch route groups.

## FastAPI services
FastAPI provides interactive OpenAPI documentation automatically
unless its documentation routes have been disabled.

Route optimization service:
- Swagger UI: http://localhost:18001/docs
- OpenAPI JSON: http://localhost:18001/openapi.json
- Health: http://localhost:18001/health
- Readiness: http://localhost:18001/ready

Tracking service:
- Swagger UI: http://localhost:18010/docs
- OpenAPI JSON: http://localhost:18010/openapi.json
- Health: http://localhost:18010/health
- Readiness: http://localhost:18010/ready

## Important accuracy note
The Express API inventory is an initial endpoint reference. It does
not replace validation of the actual Express route mounting prefix,
request schemas, response schemas, or tenant authorization behavior.
Verify those against backend/src before publishing it as a complete
external API contract.

FastAPI interactive documentation is generated from the actual
service implementation.
