# Assessment 14 — Deployment and Operations

## Current application services
The Docker Compose stack defines:
- backend
- route-service
- tracking
- frontend
- migrate

The stack uses health checks and restart policies on application
services. PostgreSQL is connected through the existing external
Docker network/database arrangement.

## Local deployment verification

From the repository root:

    docker compose config
    docker compose ps
    docker compose up -d --build
    docker compose ps

Health endpoints:
- Backend: http://localhost:14010/api/v1/db/health
- Route service: http://localhost:18001/health
- Tracking: http://localhost:18010/health
- Frontend: http://localhost:13310

## Reverse proxy
Nginx configuration:
- deployment/nginx/routesphere.conf

The configuration expects Nginx to be attached to the same Docker
network and able to resolve the Compose service names.

Before production use:
1. Confirm the actual internal container ports.
2. Validate the Nginx configuration with nginx -t.
3. Configure DNS and TLS certificates.
4. Configure firewall rules and restrict direct service ports.
5. Configure PostgreSQL backups and test a restore.
6. Store production secrets in a secret manager.
7. Monitor health checks, logs, disk and database capacity.

## Deployment status
This repository contains deployment configuration and operational
instructions. It does not establish that the application has been
deployed to a public cloud, has a public DNS name, or has live HTTPS.
Those require an actual target environment and deployment verification.

Do not remove the external PostgreSQL volume or network during
deployment or troubleshooting.
