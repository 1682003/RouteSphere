# RouteSphere API Endpoint Inventory

Generated: 2026-12-12 11:55:11

## Express backend

Endpoints below were extracted from actual Express router source files and their mount prefixes in backend/src/app.js.

| Method | Endpoint | Group | Source |
|---|---|---|---|
| POST | `/api/v1/ai/assistant` | AI Assistant | `backend\src\modules\ai.routes.js` |
| GET | `/api/v1/ai/status` | AI Assistant | `backend\src\modules\ai.routes.js` |
| GET | `/api/v1/ai/tools` | AI Tools | `backend\src\modules\integrations\ai-tools.routes.js` |
| POST | `/api/v1/ai/tools/execute` | AI Tools | `backend\src\modules\integrations\ai-tools.routes.js` |
| POST | `/api/v1/auth/login` | Authentication | `backend\src\auth\auth.routes.js` |
| POST | `/api/v1/auth/logout` | Authentication | `backend\src\auth\auth.routes.js` |
| GET | `/api/v1/auth/me` | Authentication | `backend\src\auth\auth.routes.js` |
| POST | `/api/v1/auth/refresh` | Authentication | `backend\src\auth\auth.routes.js` |
| GET | `/api/v1/db/documents` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| POST | `/api/v1/db/documents` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| POST | `/api/v1/db/documents/:id/chunks` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| POST | `/api/v1/db/documents/:id/ingest` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| POST | `/api/v1/db/documents/:id/reindex` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| PATCH | `/api/v1/db/documents/:id/status` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| GET | `/api/v1/db/drivers` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| GET | `/api/v1/db/fleet` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| GET | `/api/v1/db/health` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| GET | `/api/v1/db/maintenance` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| POST | `/api/v1/db/retrieval/search` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| GET | `/api/v1/db/routes/:shipmentId` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| GET | `/api/v1/db/shipments` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| POST | `/api/v1/db/shipments` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| GET | `/api/v1/db/shipments/:id` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| POST | `/api/v1/db/shipments/:id/delivery-proofs` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| PATCH | `/api/v1/db/shipments/:id/status` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| GET | `/api/v1/db/shipments/:id/stops` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| GET | `/api/v1/db/shipments/:id/tracking` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| POST | `/api/v1/db/shipments/:id/tracking` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| GET | `/api/v1/db/tenant-context` | Tenant Database and Logistics | `backend\src\db\database.routes.js` |
| POST | `/api/v1/dispatch/assignments` | Dispatch | `backend\src\modules\dispatch\dispatch.routes.js` |
| POST | `/api/v1/dispatch/delayed/scan` | Dispatch | `backend\src\modules\dispatch\dispatch.routes.js` |
| POST | `/api/v1/dispatch/events/process` | Dispatch | `backend\src\modules\dispatch\dispatch.routes.js` |
| GET | `/api/v1/dispatch/health` | Dispatch | `backend\src\modules\dispatch\dispatch.routes.js` |
| GET | `/api/v1/dispatch/overview` | Dispatch | `backend\src\modules\dispatch\dispatch.routes.js` |
| PATCH | `/api/v1/dispatch/shipments/:id/status` | Dispatch | `backend\src\modules\dispatch\dispatch.routes.js` |
| POST | `/api/v1/integrations/geocode` | Integrations | `backend\src\modules\integrations\integrations.routes.js` |
| GET | `/api/v1/integrations/health` | Integrations | `backend\src\modules\integrations\integrations.routes.js` |
| GET | `/api/v1/integrations/history` | Integrations | `backend\src\modules\integrations\integrations.routes.js` |
| POST | `/api/v1/integrations/notifications` | Integrations | `backend\src\modules\integrations\integrations.routes.js` |
| POST | `/api/v1/integrations/shipping-labels` | Integrations | `backend\src\modules\integrations\integrations.routes.js` |
| POST | `/api/v1/tracking/events` | Tracking Proxy | `backend\src\modules\tracking.routes.js` |
| GET | `/api/v1/tracking/shipments/:shipmentId/events` | Tracking Proxy | `backend\src\modules\tracking.routes.js` |
| GET | `/api/v1/tracking/shipments/:shipmentId/latest` | Tracking Proxy | `backend\src\modules\tracking.routes.js` |

## FastAPI services

### Route Optimization Service

- OpenAPI: docs/api/route-service-openapi.json
- Swagger UI: http://localhost:18001/docs
- OpenAPI JSON: http://localhost:18001/openapi.json
- Health: http://localhost:18001/health
- Readiness: http://localhost:18001/ready

### Tracking Service

- OpenAPI: docs/api/tracking-service-openapi.json
- Swagger UI: http://localhost:18010/docs
- OpenAPI JSON: http://localhost:18010/openapi.json
- Health: http://localhost:18010/health
- Readiness: http://localhost:18010/ready

## Authentication and authorization notes

- Express authentication routes are mounted under /api/v1/auth.
- Tenant database routes are mounted under /api/v1/db.
- Dispatch routes are mounted under /api/v1/dispatch.
- Integrations routes are mounted under /api/v1/integrations.
- AI routes are mounted under /api/v1/ai.
- Tracking proxy routes are mounted under /api/v1/tracking.
- Tenant database routes pass through authentication and database authorization middleware.
- The legacy in-memory logistics API is disabled in production by default and is intentionally excluded.

## Contract limitations

- Express endpoint paths and HTTP methods are source-derived.
- Express request and response schemas are not claimed to be complete.
- FastAPI specifications are captured from the running services.
- Authentication, tenant scope, validation and role policies must be checked against implementation before external integration.
- Local HTTP endpoints do not demonstrate public HTTPS deployment.
