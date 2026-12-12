-- RouteSphere Assessment 06: tracking indexes.
-- Existing shipment-time index is retained.
-- IF NOT EXISTS makes this migration safe to rerun.

CREATE INDEX IF NOT EXISTS idx_tracking_tenant_shipment_recorded
ON tracking_events (tenant_id, shipment_id, recorded_at DESC);

CREATE INDEX IF NOT EXISTS idx_tracking_event_idempotency
ON tracking_events (tenant_id, (metadata->>'event_id'))
WHERE metadata ? 'event_id';
