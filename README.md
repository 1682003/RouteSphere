# RouteSphere
## Logistics, Fleet and Shipment Management Platform

RouteSphere is a multi-service logistics platform developed as Project 10 — Orion LMS.

The platform brings together logistics operations, dispatch workflows, route optimization, shipment tracking, integrations, and operational monitoring.

**Project status:** Assessment implementation and verification are ongoing. Refer to individual assessment evidence before treating an assessment as complete.

---

## 1. Core Capabilities

- Logistics management frontend
- Backend REST APIs
- Database integration and document ingestion
- Authentication and authorization
- Python route optimization
- FastAPI shipment tracking
- Dispatch and event processing
- External integrations
- Docker-based multi-service environment
- Git collaboration workflow
- CI/CD automation
- Automated testing
- API documentation and OpenAPI specifications
- Nginx reverse proxy
- Controlled service outage and recovery simulation

## 2. Technology Stack

| Component | Technology |
|---|---|
| Frontend | Next.js, React |
| Backend | Node.js, Express |
| Route optimization | Python, FastAPI |
| Tracking | Python, FastAPI |
| Containers | Docker |
| Orchestration | Docker Compose |
| Reverse proxy | Nginx |
| API documentation | OpenAPI |
| CI/CD | GitHub Actions |
| Version control | Git, GitHub |

Refer to individual package manifests for exact dependency versions.

## 3. Repository Structure

    RouteSphere/
    ├── backend/
    ├── frontend/
    ├── route-service/
    ├── services/
    │   └── tracking/
    ├── deployment/
    │   └── nginx/
    ├── docs/
    │   └── api/
    ├── evidence/
    ├── scripts/
    │   └── assessment15/
    ├── tests/
    ├── .github/
    │   └── workflows/
    └── compose.yaml

## 4. Prerequisites

- Git
- Docker Desktop or Docker Engine
- Docker Compose v2
- Node.js and npm
- Python
- PowerShell on Windows or a compatible terminal

Some services require additional infrastructure and configuration.

## 5. Configuration and Database

Before starting the application:

1. Review `compose.yaml`.
2. Review `docs/assessment-09-docker-stack.md`.
3. Identify required environment variables.
4. Configure database connectivity.
5. Configure internal service credentials.
6. Verify required external Docker networks and dependencies.

Never commit `.env` files, database passwords, API keys, service tokens, or other credentials.

Do not assume a fresh database is initialized unless migration and initialization procedures confirm it.

## 6. Docker Commands

Run commands from the repository root.

Validate Compose configuration:

    docker compose config --quiet

List configured services:

    docker compose config --services

Build and start services:

    docker compose up -d --build

Inspect running services:

    docker compose ps

View recent logs:

    docker compose logs --tail 100

Follow backend logs:

    docker compose logs -f backend

Review external dependencies before deploying on a new machine. Do not delete persistent database volumes during routine cleanup.

## 7. Local Development Endpoints

| Service | Local endpoint |
|---|---|
| Backend | http://127.0.0.1:14010 |
| Frontend | http://127.0.0.1:13310 |
| Route optimization | http://127.0.0.1:18001 |
| Tracking | http://127.0.0.1:18010 |

Tracking health endpoint:

`http://127.0.0.1:18010/health`

These are local development mappings, not public production URLs.

## 8. Testing

Assessment 12 recorded the following test execution results:

| Test suite | Recorded result |
|---|---:|
| Backend | 117 passed |
| Frontend Playwright E2E | 13 passed |
| Tracking service | 10 passed |
| Route service | 36 passed |

These are recorded execution results, not a guarantee that all tests pass in every environment or after future changes.

Relevant documentation:

- `docs/assessment-12-testing-strategy.md`
- `evidence/assessment-12/`

Run tests using the instructions and dependencies for each service.

## 9. API Documentation

API documentation and generated specifications are maintained under `docs/api/`.

Assessment 13 includes a source-derived Express API inventory and captured OpenAPI specifications for the FastAPI services.

Review API specifications and authentication requirements before integrating external clients.

## 10. Reverse Proxy and Deployment

Nginx configuration is maintained under `deployment/nginx/`.

Configured proxy routing includes:

- `/api/` routed to the Express backend
- `/` routed to the Next.js frontend

Local validation recorded:

- Nginx configuration validation
- Docker Compose configuration validation
- Nginx image build
- Nginx health endpoint response
- Frontend proxy response with HTTP 200
- Temporary container cleanup

Known limitations:

- HTTP configuration only
- TLS is not configured
- Public cloud deployment is not claimed

Documentation:

- `docs/assessment-14-deployment.md`
- `evidence/assessment-14/deployment-validation.txt`

## 11. Incident Recovery Simulation

Assessment 15 includes a controlled tracking-service outage simulation.

Script:

`scripts/assessment15/Invoke-TrackingOutageSimulation.ps1`

The simulation:

1. Checks tracking-service health.
2. Stops the tracking Compose service.
3. Verifies that the health endpoint becomes unavailable.
4. Starts the tracking service again.
5. Waits for health recovery.
6. Records timestamped execution evidence.

Documentation:

`docs/assessment-15-incident-recovery.md`

Evidence:

`evidence/assessment-15/`

This verifies a controlled local service recovery scenario. It does not establish multi-region failover, production-grade high availability, or complete disaster recovery.

## 12. Assessment Documentation and Evidence

Assessment documentation is maintained under `docs/`.

Execution evidence is maintained under `evidence/`.

The project is organized around 15 mandatory assessments. Implementation, test results, documentation, execution evidence, and Git history must be reviewed against the original requirements before declaring an assessment complete.

## 13. Git Collaboration

Inspect local branches:

    git branch

Inspect local and remote branches:

    git branch -a

Inspect recent commits:

    git log --oneline --decorate -15

Inspect working-tree changes:

    git status --short

Assessment branches should be reviewed through pull requests before merging into the main branch.

## 14. Security and Operational Notes

- Never commit secrets or credentials.
- Do not expose internal service tokens.
- Keep environment-specific configuration outside source control.
- Review authentication and tenant authorization requirements.
- Protect persistent database volumes.
- Local HTTP validation is not equivalent to production TLS.
- A local outage simulation is not equivalent to production disaster recovery.
- Verify service health and logs after deployment.

## 15. GitHub Repository

https://github.com/1682003/RouteSphere

Review assessment branches, pull requests, commit history, documentation, and execution evidence for the latest project status.