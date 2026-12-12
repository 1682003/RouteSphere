-- RouteSphere Assessment 07
-- Dispatch and durable event processing engine.

CREATE TABLE IF NOT EXISTS dispatch_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,

    event_type VARCHAR(100) NOT NULL,
    aggregate_type VARCHAR(50) NOT NULL,
    aggregate_id UUID NOT NULL,

    idempotency_key VARCHAR(200) NOT NULL,
    payload JSONB NOT NULL DEFAULT '{}'::jsonb,

    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'processing', 'processed', 'failed')),

    attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
    max_attempts INTEGER NOT NULL DEFAULT 5 CHECK (max_attempts > 0),

    available_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    locked_at TIMESTAMPTZ,
    processed_at TIMESTAMPTZ,
    last_error TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (tenant_id, idempotency_key),
    UNIQUE (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS dispatch_event_receipts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    event_id UUID NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    processed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    FOREIGN KEY (tenant_id, event_id)
        REFERENCES dispatch_events(tenant_id, id)
        ON DELETE CASCADE,

    UNIQUE (tenant_id, event_id)
);

-- Prevent multiple active assignments for one shipment.
CREATE UNIQUE INDEX IF NOT EXISTS idx_active_shipment_assignment
ON assignments (tenant_id, shipment_id)
WHERE status = 'Active';

CREATE INDEX IF NOT EXISTS idx_dispatch_events_pending
ON dispatch_events (tenant_id, available_at, created_at)
WHERE status = 'pending';

CREATE INDEX IF NOT EXISTS idx_dispatch_events_status
ON dispatch_events (tenant_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_dispatch_events_aggregate
ON dispatch_events (tenant_id, aggregate_type, aggregate_id);

CREATE INDEX IF NOT EXISTS idx_dispatch_receipts_event
ON dispatch_event_receipts (tenant_id, event_id);

-- Tenant isolation.
ALTER TABLE dispatch_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch_events FORCE ROW LEVEL SECURITY;

ALTER TABLE dispatch_event_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE dispatch_event_receipts FORCE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS tenant_isolation ON dispatch_events;

CREATE POLICY tenant_isolation ON dispatch_events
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

DROP POLICY IF EXISTS tenant_isolation ON dispatch_event_receipts;

CREATE POLICY tenant_isolation ON dispatch_event_receipts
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

-- Grant only required operations to the runtime database role.
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_roles
        WHERE rolname = 'routesphere_runtime'
    ) THEN
        GRANT SELECT, INSERT, UPDATE
        ON dispatch_events
        TO routesphere_runtime;

        GRANT SELECT, INSERT
        ON dispatch_event_receipts
        TO routesphere_runtime;
    END IF;
END
$$;
