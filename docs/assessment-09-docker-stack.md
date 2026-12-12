# Assessment 09 — Docker Logistics Stack

## Scope
Containerization of the existing RouteSphere application services.

## Containerized services
| Service | Container port | Host port | Health |
|---|---:|---:|---|
| Frontend | 3000 | 13310 | HTTP health check |
| Backend API | 4000 | 14010 | Database health endpoint |
| Route Optimization | 8001 | 18001 | /health |
| Tracking | 8010 | 18010 | /health |
| Migration | One-shot | Internal | Successful exit |

## Infrastructure
- Docker Compose orchestration at repository root.
- Dedicated Dockerfiles and build contexts for application services.
- Non-root application users in service images.
- PostgreSQL is an existing external container, attached through the
  `routesphere_network` network. It is not recreated by this stack.
- Database migrations run through a dedicated one-shot service.
- Route-service data uses a named Docker volume.
- Environment configuration is supplied through ignored local env files.
- Example environment configuration is committed without real secrets.
- Health checks and service dependencies are configured in Compose.

## Local endpoints
- Frontend: http://localhost:13310
- Backend database health: http://localhost:14010/api/v1/db/health
- Route optimization health: http://localhost:18001/health
- Tracking health: http://localhost:18010/health

## Security
- Application containers run as non-root users.
- Secrets are supplied through local environment files and are not committed.
- `.env` and `.env.docker` are ignored by Git.
- Internal service authentication uses a shared configured token.
- Production backend configuration disables legacy authentication compatibility.

## Verification
The local Docker stack was started and checked:
- Frontend returned HTTP 200.
- Backend database health reported connected.
- PostgreSQL reported pgvector enabled.
- Route optimization health returned healthy.
- Tracking health returned healthy.
- All four long-running application containers reported healthy.
- Database migration service exited successfully.

## Limitations
- PostgreSQL is external to this Compose stack and uses an existing local
  container and persistent volume.
- The frontend is not yet integrated with the backend API; this assessment
  containerizes the existing frontend and backend independently.
- External logistics providers remain mock/sandbox integrations as documented
  in Assessment 08.
- Local Docker health checks do not establish production deployment readiness.

## Run
From the repository root:

```powershell
docker compose -f compose.yaml up -d --build
docker compose -f compose.yaml ps
docker compose -f compose.yaml logs --tail 100
$ErrorActionPreference = "Stop"
Set-Location E:\RouteSphere

New-Item -ItemType Directory -Force docs, evidence\assessment-09 | Out-Null

@'
# Assessment 09 — Docker Logistics Stack

## Scope
Containerization of the existing RouteSphere application services.

## Containerized services
| Service | Container port | Host port | Health |
|---|---:|---:|---|
| Frontend | 3000 | 13310 | HTTP health check |
| Backend API | 4000 | 14010 | Database health endpoint |
| Route Optimization | 8001 | 18001 | /health |
| Tracking | 8010 | 18010 | /health |
| Migration | One-shot | Internal | Successful exit |

## Infrastructure
- Docker Compose orchestration at repository root.
- Dedicated Dockerfiles and build contexts for application services.
- Non-root application users in service images.
- PostgreSQL is an existing external container, attached through the
  `routesphere_network` network. It is not recreated by this stack.
- Database migrations run through a dedicated one-shot service.
- Route-service data uses a named Docker volume.
- Environment configuration is supplied through ignored local env files.
- Example environment configuration is committed without real secrets.
- Health checks and service dependencies are configured in Compose.

## Local endpoints
- Frontend: http://localhost:13310
- Backend database health: http://localhost:14010/api/v1/db/health
- Route optimization health: http://localhost:18001/health
- Tracking health: http://localhost:18010/health

## Security
- Application containers run as non-root users.
- Secrets are supplied through local environment files and are not committed.
- `.env` and `.env.docker` are ignored by Git.
- Internal service authentication uses a shared configured token.
- Production backend configuration disables legacy authentication compatibility.

## Verification
The local Docker stack was started and checked:
- Frontend returned HTTP 200.
- Backend database health reported connected.
- PostgreSQL reported pgvector enabled.
- Route optimization health returned healthy.
- Tracking health returned healthy.
- All four long-running application containers reported healthy.
- Database migration service exited successfully.

## Limitations
- PostgreSQL is external to this Compose stack and uses an existing local
  container and persistent volume.
- The frontend is not yet integrated with the backend API; this assessment
  containerizes the existing frontend and backend independently.
- External logistics providers remain mock/sandbox integrations as documented
  in Assessment 08.
- Local Docker health checks do not establish production deployment readiness.

## Run
From the repository root:

```powershell
docker compose -f compose.yaml up -d --build
docker compose -f compose.yaml ps
docker compose -f compose.yaml logs --tail 100
The external PostgreSQL container and its data volume are intentionally
not removed by this stack's shutdown command.
