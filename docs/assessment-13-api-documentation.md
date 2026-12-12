# Assessment 13 — API Documentation

## API documentation artifacts

| Artifact | Description |
|---|---|
| `docs/api/routesphere-openapi.json` | Express endpoint inventory generated from actual router source |
| `docs/api/route-service-openapi.json` | OpenAPI document captured from running Route Optimization Service |
| `docs/api/tracking-service-openapi.json` | OpenAPI document captured from running Tracking Service |
| `docs/api/endpoint-inventory.md` | Human-readable endpoint and service inventory |
| `evidence/assessment-13/` | Captured FastAPI OpenAPI evidence |

## Express API

The Express endpoint inventory is generated from the actual router files and mount prefixes in `backend/src/app.js`.

The production-disabled legacy in-memory logistics routes are excluded.

The Express OpenAPI document is an endpoint inventory, not a complete external schema contract. Request and response schemas are not invented.

## Route Optimization Service

- Local Swagger UI: http://localhost:18001/docs
- OpenAPI JSON: http://localhost:18001/openapi.json
- Health: http://localhost:18001/health
- Readiness: http://localhost:18001/ready

## Tracking Service

- Local Swagger UI: http://localhost:18010/docs
- OpenAPI JSON: http://localhost:18010/openapi.json
- Health: http://localhost:18010/health
- Readiness: http://localhost:18010/ready

## Security and tenant scope

- Authentication routes are mounted under `/api/v1/auth`.
- Tenant database routes are mounted under `/api/v1/db`.
- Database routes pass through authentication and database authorization middleware.
- Dispatch, integration, AI and tracking routes have their own middleware and service-level security controls.
- FastAPI service endpoints and authentication dependencies are represented by their captured OpenAPI documents.

## Limitations

This documentation does not claim that every Express request and response schema has been fully specified. Validate exact payloads and response structures against the route implementation before using this inventory as a third-party integration contract.

The local HTTP documentation endpoints do not prove public cloud deployment or HTTPS configuration.
