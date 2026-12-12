FROM nginx:1.27-alpine

COPY deployment/nginx/routesphere.conf /etc/nginx/nginx.conf

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 CMD wget -q -O /dev/null http://127.0.0.1/nginx-health || exit 1