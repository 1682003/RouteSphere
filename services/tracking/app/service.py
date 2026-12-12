from uuid import UUID

from fastapi import HTTPException
from psycopg.types.json import Jsonb

from .database import database_connection
from .schemas import TrackingEventCreate


def ingest_event(tenant_id: UUID, payload: TrackingEventCreate):
    with database_connection(tenant_id) as connection:
        shipment = connection.execute(
            """
            SELECT id
            FROM shipments
            WHERE id = %s AND tenant_id = %s
            """,
            (payload.shipment_id, tenant_id),
        ).fetchone()

        if not shipment:
            raise HTTPException(
                status_code=404,
                detail="Shipment not found for this tenant",
            )

        # Serialize concurrent requests for the same tenant/event.
        lock_key = f"{tenant_id}:{payload.event_id}"

        connection.execute(
            "SELECT pg_advisory_xact_lock(hashtextextended(%s, 0))",
            (lock_key,),
        )

        existing = connection.execute(
            """
            SELECT id, shipment_id, latitude, longitude,
                   recorded_at, received_at, source, metadata
            FROM tracking_events
            WHERE tenant_id = %s
              AND metadata->>'event_id' = %s
            LIMIT 1
            """,
            (tenant_id, payload.event_id),
        ).fetchone()

        if existing:
            return {
                "status": "accepted",
                "duplicate": True,
                "event": existing,
            }

        event_metadata = {
            **payload.metadata,
            "event_id": payload.event_id,
        }

        event = connection.execute(
            """
            INSERT INTO tracking_events (
                id,
                tenant_id,
                shipment_id,
                latitude,
                longitude,
                recorded_at,
                received_at,
                source,
                metadata
            )
            VALUES (
                gen_random_uuid(),
                %s, %s, %s, %s, %s,
                NOW(), %s, %s
            )
            RETURNING
                id, shipment_id, latitude, longitude,
                recorded_at, received_at, source, metadata
            """,
            (
                tenant_id,
                payload.shipment_id,
                payload.latitude,
                payload.longitude,
                payload.recorded_at,
                payload.source,
                Jsonb(event_metadata),
            ),
        ).fetchone()

        return {
            "status": "accepted",
            "duplicate": False,
            "event": event,
        }


def list_events(
    tenant_id: UUID,
    shipment_id: UUID,
    page: int,
    page_size: int,
):
    with database_connection(tenant_id) as connection:
        shipment = connection.execute(
            """
            SELECT id
            FROM shipments
            WHERE id = %s AND tenant_id = %s
            """,
            (shipment_id, tenant_id),
        ).fetchone()

        if not shipment:
            raise HTTPException(status_code=404, detail="Shipment not found")

        total = connection.execute(
            """
            SELECT COUNT(*) AS total
            FROM tracking_events
            WHERE tenant_id = %s AND shipment_id = %s
            """,
            (tenant_id, shipment_id),
        ).fetchone()["total"]

        offset = (page - 1) * page_size

        rows = connection.execute(
            """
            SELECT id, shipment_id, latitude, longitude,
                   recorded_at, received_at, source, metadata
            FROM tracking_events
            WHERE tenant_id = %s AND shipment_id = %s
            ORDER BY recorded_at DESC, received_at DESC
            LIMIT %s OFFSET %s
            """,
            (tenant_id, shipment_id, page_size, offset),
        ).fetchall()

        return {
            "items": rows,
            "page": page,
            "page_size": page_size,
            "total": total,
            "has_more": offset + len(rows) < total,
        }


def get_latest_event(tenant_id: UUID, shipment_id: UUID):
    with database_connection(tenant_id) as connection:
        shipment = connection.execute(
            """
            SELECT id
            FROM shipments
            WHERE id = %s AND tenant_id = %s
            """,
            (shipment_id, tenant_id),
        ).fetchone()

        if not shipment:
            raise HTTPException(status_code=404, detail="Shipment not found")

        return connection.execute(
            """
            SELECT id, shipment_id, latitude, longitude,
                   recorded_at, received_at, source, metadata
            FROM tracking_events
            WHERE tenant_id = %s AND shipment_id = %s
            ORDER BY recorded_at DESC, received_at DESC
            LIMIT 1
            """,
            (tenant_id, shipment_id),
        ).fetchone()
