CREATE TABLE IF NOT EXISTS integration_operations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    operation_type VARCHAR(40) NOT NULL CHECK (
        operation_type IN ('geocode', 'notification', 'shipping_label')
    ),
    idempotency_key VARCHAR(120) NOT NULL,
    request_hash CHAR(64) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (
        status IN ('pending', 'completed', 'failed')
    ),
    provider_name VARCHAR(60) NOT NULL,
    resource_id UUID,
    response JSONB,
    error_code VARCHAR(60),
    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, idempotency_key),
    FOREIGN KEY (tenant_id, created_by)
        REFERENCES users(tenant_id, id)
);

CREATE INDEX IF NOT EXISTS idx_integration_operations_tenant_created
ON integration_operations(tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_integration_operations_tenant_status
ON integration_operations(tenant_id, status, created_at DESC);

ALTER TABLE integration_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE integration_operations FORCE ROW LEVEL SECURITY;

CREATE POLICY tenant_isolation ON integration_operations
USING (
    tenant_id = NULLIF(
        current_setting('app.tenant_id', true),
        ''
    )::uuid
)
WITH CHECK (
    tenant_id = NULLIF(
        current_setting('app.tenant_id', true),
        ''
    )::uuid
);

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_roles WHERE rolname = 'routesphere_runtime'
    ) THEN
        GRANT SELECT, INSERT, UPDATE, DELETE
        ON integration_operations TO routesphere_runtime;
    END IF;
END $$;