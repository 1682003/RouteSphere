import hmac

from fastapi import Header, HTTPException

from .config import settings


def require_service_auth(
    x_service_token: str | None = Header(default=None, alias="X-Service-Token"),
    x_tenant_id: str | None = Header(default=None, alias="X-Tenant-ID"),
):
    expected = settings.service_api_key

    if not expected:
        raise HTTPException(
            status_code=503,
            detail="Tracking service authentication is not configured",
        )

    if not x_service_token or not hmac.compare_digest(
        x_service_token,
        expected,
    ):
        raise HTTPException(
            status_code=401,
            detail="Invalid service credentials",
        )

    if not x_tenant_id:
        raise HTTPException(
            status_code=400,
            detail="Tenant context is required",
        )

    try:
        from uuid import UUID
        tenant_id = UUID(x_tenant_id)
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=400,
            detail="Invalid tenant identifier",
        )

    return tenant_id
