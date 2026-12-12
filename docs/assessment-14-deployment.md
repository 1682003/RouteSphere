# Assessment 14 — Deployment and Reverse Proxy

## Deployment artifacts

- deployment/nginx/routesphere.conf
- deployment/nginx/Dockerfile
- evidence/assessment-14/deployment-validation.txt

## Docker internal service addresses

| Component | Address |
|---|---|
| Frontend | frontend:3000 |
| Express backend | backend:4000 |
| Route Optimization | route-service:8001 |
| Tracking | tracking:8010 |

## Reverse proxy routing

- /api/* forwards requests to the Express backend.
- Other browser requests forward to the Next.js frontend.
- Route Optimization and Tracking are declared as internal upstreams.

## Build

Run from the repository root:

    docker build -f deployment/nginx/Dockerfile -t routesphere-nginx:local .

## Run

    docker run -d --name routesphere-nginx --network routesphere_network -p 127.0.0.1:8080:80 routesphere-nginx:local

## Health endpoint

    Invoke-RestMethod http://127.0.0.1:8080/nginx-health

Expected response: ok

## Cleanup

    docker rm -f routesphere-nginx

Only remove the optional proxy container created for this assessment.

## Security and limitations

- Nginx server version tokens are disabled.
- Basic security response headers are configured.
- Forwarded client and protocol headers are preserved.
- Request body size is limited to 10 MB.
- The configuration listens on HTTP port 80.
- TLS certificates and HTTPS termination are not configured.
- Public cloud deployment is not claimed.
- Production deployment requires TLS, secrets management, monitoring and infrastructure validation.

## Database safety

This assessment does not recreate, delete or migrate PostgreSQL or its persistent volumes.

## Validation

See evidence/assessment-14/deployment-validation.txt.