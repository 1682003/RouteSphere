CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS tenants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(150) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'suspended')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    display_name VARCHAR(150) NOT NULL,
    role VARCHAR(30) NOT NULL
        CHECK (role IN ('admin', 'dispatcher', 'driver', 'customer', 'warehouse')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, email),
    UNIQUE (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS drivers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(150) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    license_number VARCHAR(80),
    status VARCHAR(30) NOT NULL DEFAULT 'Available'
        CHECK (status IN ('Available', 'On Duty', 'Inactive')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, phone)
);

CREATE TABLE IF NOT EXISTS vehicles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    registration VARCHAR(40) NOT NULL,
    vehicle_type VARCHAR(40) NOT NULL,
    capacity_kg NUMERIC(12,2) NOT NULL CHECK (capacity_kg > 0),
    status VARCHAR(30) NOT NULL DEFAULT 'Active'
        CHECK (status IN ('Active', 'Maintenance', 'Inactive')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, registration)
);

CREATE TABLE IF NOT EXISTS shipments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    shipment_number VARCHAR(50) NOT NULL,
    customer_name VARCHAR(150) NOT NULL,
    origin VARCHAR(150) NOT NULL,
    destination VARCHAR(150) NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'Created'
        CHECK (status IN (
            'Created', 'Assigned', 'Picked Up',
            'In Transit', 'Delayed', 'Delivered', 'Cancelled'
        )),
    priority VARCHAR(20) NOT NULL DEFAULT 'Normal'
        CHECK (priority IN ('Low', 'Normal', 'High')),
    driver_id UUID,
    vehicle_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, id),
    UNIQUE (tenant_id, shipment_number),
    FOREIGN KEY (tenant_id, driver_id)
        REFERENCES drivers(tenant_id, id),
    FOREIGN KEY (tenant_id, vehicle_id)
        REFERENCES vehicles(tenant_id, id)
);

CREATE TABLE IF NOT EXISTS shipment_stops (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    shipment_id UUID NOT NULL,
    sequence_number INTEGER NOT NULL CHECK (sequence_number > 0),
    location_name VARCHAR(150) NOT NULL,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    stop_status VARCHAR(30) NOT NULL DEFAULT 'Pending',
    planned_arrival TIMESTAMPTZ,
    actual_arrival TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (tenant_id, shipment_id)
        REFERENCES shipments(tenant_id, id) ON DELETE CASCADE,
    UNIQUE (tenant_id, shipment_id, sequence_number),
    CHECK (latitude IS NULL OR latitude BETWEEN -90 AND 90),
    CHECK (longitude IS NULL OR longitude BETWEEN -180 AND 180)
);

CREATE TABLE IF NOT EXISTS routes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    shipment_id UUID NOT NULL,
    route_name VARCHAR(150) NOT NULL,
    distance_km NUMERIC(12,2),
    estimated_duration_minutes INTEGER,
    route_metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (tenant_id, shipment_id)
        REFERENCES shipments(tenant_id, id) ON DELETE CASCADE,
    UNIQUE (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    shipment_id UUID NOT NULL,
    driver_id UUID NOT NULL,
    vehicle_id UUID NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'Active'
        CHECK (status IN ('Active', 'Completed', 'Cancelled')),
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    completed_at TIMESTAMPTZ,
    FOREIGN KEY (tenant_id, shipment_id)
        REFERENCES shipments(tenant_id, id) ON DELETE CASCADE,
    FOREIGN KEY (tenant_id, driver_id)
        REFERENCES drivers(tenant_id, id),
    FOREIGN KEY (tenant_id, vehicle_id)
        REFERENCES vehicles(tenant_id, id),
    UNIQUE (tenant_id, id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_active_driver_assignment
ON assignments(tenant_id, driver_id)
WHERE status = 'Active';

CREATE UNIQUE INDEX IF NOT EXISTS idx_active_vehicle_assignment
ON assignments(tenant_id, vehicle_id)
WHERE status = 'Active';

CREATE TABLE IF NOT EXISTS tracking_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    shipment_id UUID NOT NULL,
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    recorded_at TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    source VARCHAR(50) NOT NULL DEFAULT 'api',
    metadata JSONB NOT NULL DEFAULT '{}',
    FOREIGN KEY (tenant_id, shipment_id)
        REFERENCES shipments(tenant_id, id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_tracking_shipment_time
ON tracking_events(tenant_id, shipment_id, recorded_at DESC);

CREATE TABLE IF NOT EXISTS delivery_proofs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    shipment_id UUID NOT NULL,
    recipient_name VARCHAR(150) NOT NULL,
    proof_type VARCHAR(30) NOT NULL
        CHECK (proof_type IN ('SIGNATURE', 'PHOTO', 'OTP')),
    storage_reference TEXT NOT NULL,
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata JSONB NOT NULL DEFAULT '{}',
    FOREIGN KEY (tenant_id, shipment_id)
        REFERENCES shipments(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS maintenance_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    vehicle_id UUID NOT NULL,
    description TEXT NOT NULL,
    scheduled_date TIMESTAMPTZ NOT NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'Scheduled'
        CHECK (status IN ('Scheduled', 'In Progress', 'Completed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (tenant_id, vehicle_id)
        REFERENCES vehicles(tenant_id, id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    title VARCHAR(250) NOT NULL,
    document_type VARCHAR(80) NOT NULL,
    source_name VARCHAR(255),
    content_hash VARCHAR(128),
    visibility_roles TEXT[] NOT NULL DEFAULT ARRAY['admin', 'dispatcher'],
    ingestion_status VARCHAR(30) NOT NULL DEFAULT 'pending'
        CHECK (ingestion_status IN ('pending', 'processing', 'indexed', 'failed')),
    metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (tenant_id, id)
);

CREATE TABLE IF NOT EXISTS document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    document_id UUID NOT NULL,
    chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
    content TEXT NOT NULL,
    embedding vector(384),
    embedding_model VARCHAR(100),
    token_count INTEGER,
    metadata JSONB NOT NULL DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    FOREIGN KEY (tenant_id, document_id)
        REFERENCES documents(tenant_id, id) ON DELETE CASCADE,
    UNIQUE (tenant_id, document_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_document_chunks_embedding
ON document_chunks USING hnsw (embedding vector_cosine_ops)
WHERE embedding IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_shipments_tenant_status
ON shipments(tenant_id, status);

CREATE INDEX IF NOT EXISTS idx_documents_tenant
ON documents(tenant_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_chunks_document
ON document_chunks(tenant_id, document_id, chunk_index);

CREATE TABLE IF NOT EXISTS shipment_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    shipment_id UUID NOT NULL,
    previous_status VARCHAR(30),
    new_status VARCHAR(30) NOT NULL,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    change_reason TEXT,
    FOREIGN KEY (tenant_id, shipment_id)
        REFERENCES shipments(tenant_id, id) ON DELETE CASCADE
);

-- Tenant context is set transaction-locally by the application.
-- RLS prevents accidental cross-tenant queries.

DO $$
DECLARE
    table_name TEXT;
BEGIN
    FOREACH table_name IN ARRAY ARRAY[
        'users',
        'drivers',
        'vehicles',
        'shipments',
        'shipment_stops',
        'routes',
        'assignments',
        'tracking_events',
        'delivery_proofs',
        'maintenance_records',
        'documents',
        'document_chunks',
        'shipment_status_history'
    ]
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
        EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);

        EXECUTE format(
            'DROP POLICY IF EXISTS tenant_isolation ON %I',
            table_name
        );

        EXECUTE format(
            'CREATE POLICY tenant_isolation ON %I
             USING (
                tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid
             )
             WITH CHECK (
                tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid
             )',
            table_name
        );
    END LOOP;
END $$;

-- Role-aware document visibility.
DROP POLICY IF EXISTS document_role_visibility ON documents;

CREATE POLICY document_role_visibility ON documents
AS RESTRICTIVE
FOR SELECT
USING (
    tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
    AND
    current_setting('app.user_role', true) = ANY(visibility_roles)
);

DROP POLICY IF EXISTS chunk_role_visibility ON document_chunks;

CREATE POLICY chunk_role_visibility ON document_chunks
AS RESTRICTIVE
FOR SELECT
USING (
    tenant_id = NULLIF(current_setting('app.tenant_id', true), '')::uuid
    AND EXISTS (
        SELECT 1
        FROM documents d
        WHERE d.id = document_chunks.document_id
          AND d.tenant_id = document_chunks.tenant_id
          AND current_setting('app.user_role', true) = ANY(d.visibility_roles)
    )
);

-- Development tenant.
INSERT INTO tenants (id, name, slug)
VALUES (
    '11111111-1111-4111-8111-111111111111',
    'RouteSphere Demo',
    'routesphere-demo'
)
ON CONFLICT (id) DO NOTHING;

-- Set development tenant context before inserting RLS-protected demo users.
SELECT set_config(
    'app.tenant_id',
    '11111111-1111-4111-8111-111111111111',
    true
);
INSERT INTO users (tenant_id, email, display_name, role)
VALUES
(
    '11111111-1111-4111-8111-111111111111',
    'admin@routesphere.local',
    'Demo Admin',
    'admin'
),
(
    '11111111-1111-4111-8111-111111111111',
    'dispatcher@routesphere.local',
    'Demo Dispatcher',
    'dispatcher'
),
(
    '11111111-1111-4111-8111-111111111111',
    'driver@routesphere.local',
    'Demo Driver',
    'driver'
)
ON CONFLICT (tenant_id, email) DO NOTHING;

