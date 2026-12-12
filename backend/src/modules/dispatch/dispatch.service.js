import { randomUUID } from "node:crypto";

import { withTenantTransaction } from "../../db/tenantTransaction.js";

export const ALLOWED_STATUS_TRANSITIONS = Object.freeze({
  "Created": ["Assigned", "Cancelled"],
  "Assigned": ["Picked Up", "Cancelled"],
  "Picked Up": ["In Transit", "Delayed", "Delivered", "Cancelled"],
  "In Transit": ["Delayed", "Delivered", "Cancelled"],
  "Delayed": ["In Transit", "Delivered", "Cancelled"],
  "Delivered": [],
  "Cancelled": []
});

export function isAllowedShipmentTransition(previousStatus, nextStatus) {
  return (
    ALLOWED_STATUS_TRANSITIONS[previousStatus] || []
  ).includes(nextStatus);
}

export function calculateRetryDelaySeconds(attempts) {
  const safeAttempts = Math.max(1, Number(attempts) || 1);

  return Math.min(
    300,
    Math.pow(2, Math.min(safeAttempts - 1, 30))
  );
}

function dispatchError(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  return error;
}

async function enqueueEvent(
  client,
  tenantId,
  eventType,
  aggregateType,
  aggregateId,
  payload
) {
  const idempotencyKey = `${eventType}:${aggregateId}:${randomUUID()}`;

  const result = await client.query(
    `
      INSERT INTO dispatch_events (
        tenant_id,
        event_type,
        aggregate_type,
        aggregate_id,
        idempotency_key,
        payload
      )
      VALUES ($1, $2, $3, $4, $5, $6::jsonb)
      RETURNING id, event_type, status, created_at
    `,
    [
      tenantId,
      eventType,
      aggregateType,
      aggregateId,
      idempotencyKey,
      JSON.stringify(payload)
    ]
  );

  return result.rows[0];
}

export async function createAssignment(context, input) {
  return withTenantTransaction(context, async (client) => {
    const shipmentResult = await client.query(
      `
        SELECT id, shipment_number, status, driver_id, vehicle_id
        FROM shipments
        WHERE tenant_id = $1 AND id = $2
        FOR UPDATE
      `,
      [context.tenantId, input.shipmentId]
    );

    if (!shipmentResult.rowCount) {
      throw dispatchError(
        404,
        "SHIPMENT_NOT_FOUND",
        "Shipment was not found."
      );
    }

    const shipment = shipmentResult.rows[0];

    if (shipment.status !== "Created") {
      throw dispatchError(
        409,
        "SHIPMENT_NOT_ASSIGNABLE",
        `Shipment cannot be assigned from status ${shipment.status}.`
      );
    }

    const driverResult = await client.query(
      `
        SELECT id, name, status
        FROM drivers
        WHERE tenant_id = $1 AND id = $2
        FOR UPDATE
      `,
      [context.tenantId, input.driverId]
    );

    if (!driverResult.rowCount) {
      throw dispatchError(
        404,
        "DRIVER_NOT_FOUND",
        "Driver was not found."
      );
    }

    const driver = driverResult.rows[0];

    if (driver.status !== "Available") {
      throw dispatchError(
        409,
        "DRIVER_UNAVAILABLE",
        "The selected driver is not available."
      );
    }

    const vehicleResult = await client.query(
      `
        SELECT id, registration, status
        FROM vehicles
        WHERE tenant_id = $1 AND id = $2
        FOR UPDATE
      `,
      [context.tenantId, input.vehicleId]
    );

    if (!vehicleResult.rowCount) {
      throw dispatchError(
        404,
        "VEHICLE_NOT_FOUND",
        "Vehicle was not found."
      );
    }

    const vehicle = vehicleResult.rows[0];

    if (vehicle.status !== "Active") {
      throw dispatchError(
        409,
        "VEHICLE_UNAVAILABLE",
        "The selected vehicle is not active."
      );
    }

    const assignmentResult = await client.query(
      `
        INSERT INTO assignments (
          tenant_id,
          shipment_id,
          driver_id,
          vehicle_id,
          status
        )
        VALUES ($1, $2, $3, $4, 'Active')
        RETURNING *
      `,
      [
        context.tenantId,
        input.shipmentId,
        input.driverId,
        input.vehicleId
      ]
    );

    const assignment = assignmentResult.rows[0];

    await client.query(
      `
        UPDATE shipments
        SET
          driver_id = $3,
          vehicle_id = $4,
          status = 'Assigned',
          updated_at = NOW()
        WHERE tenant_id = $1 AND id = $2
      `,
      [
        context.tenantId,
        input.shipmentId,
        input.driverId,
        input.vehicleId
      ]
    );

    await client.query(
      `
        UPDATE drivers
        SET status = 'On Duty'
        WHERE tenant_id = $1 AND id = $2
      `,
      [context.tenantId, input.driverId]
    );

    await client.query(
      `
        INSERT INTO shipment_status_history (
          tenant_id,
          shipment_id,
          previous_status,
          new_status,
          change_reason
        )
        VALUES ($1, $2, $3, 'Assigned', $4)
      `,
      [
        context.tenantId,
        input.shipmentId,
        shipment.status,
        "Shipment assigned to driver and vehicle."
      ]
    );

    const event = await enqueueEvent(
      client,
      context.tenantId,
      "assignment.created",
      "shipment",
      input.shipmentId,
      {
        assignmentId: assignment.id,
        shipmentId: input.shipmentId,
        driverId: input.driverId,
        vehicleId: input.vehicleId
      }
    );

    return {
      assignment,
      event
    };
  });
}

export async function updateShipmentStatus(context, shipmentId, input) {
  return withTenantTransaction(context, async (client) => {
    const result = await client.query(
      `
        SELECT id, shipment_number, status
        FROM shipments
        WHERE tenant_id = $1 AND id = $2
        FOR UPDATE
      `,
      [context.tenantId, shipmentId]
    );

    if (!result.rowCount) {
      throw dispatchError(
        404,
        "SHIPMENT_NOT_FOUND",
        "Shipment was not found."
      );
    }

    const shipment = result.rows[0];

    if (!isAllowedShipmentTransition(shipment.status, input.status)) {
      throw dispatchError(
        409,
        "INVALID_STATUS_TRANSITION",
        `Transition from ${shipment.status} to ${input.status} is not allowed.`
      );
    }

    await client.query(
      `
        UPDATE shipments
        SET status = $3, updated_at = NOW()
        WHERE tenant_id = $1 AND id = $2
      `,
      [context.tenantId, shipmentId, input.status]
    );

    await client.query(
      `
        INSERT INTO shipment_status_history (
          tenant_id,
          shipment_id,
          previous_status,
          new_status,
          change_reason
        )
        VALUES ($1, $2, $3, $4, $5)
      `,
      [
        context.tenantId,
        shipmentId,
        shipment.status,
        input.status,
        input.reason || null
      ]
    );

    if (["Delivered", "Cancelled"].includes(input.status)) {
      const activeAssignments = await client.query(
        `
          UPDATE assignments
          SET
            status = $3,
            completed_at = NOW()
          WHERE tenant_id = $1
            AND shipment_id = $2
            AND status = 'Active'
          RETURNING driver_id
        `,
        [
          context.tenantId,
          shipmentId,
          input.status === "Delivered" ? "Completed" : "Cancelled"
        ]
      );

      for (const assignment of activeAssignments.rows) {
        await client.query(
          `
            UPDATE drivers
            SET status = 'Available'
            WHERE tenant_id = $1
              AND id = $2
              AND NOT EXISTS (
                SELECT 1
                FROM assignments
                WHERE tenant_id = $1
                  AND driver_id = $2
                  AND status = 'Active'
              )
          `,
          [context.tenantId, assignment.driver_id]
        );
      }
    }

    const event = await enqueueEvent(
      client,
      context.tenantId,
      "shipment.status_changed",
      "shipment",
      shipmentId,
      {
        shipmentId,
        previousStatus: shipment.status,
        newStatus: input.status,
        reason: input.reason || null
      }
    );

    return {
      shipmentId,
      previousStatus: shipment.status,
      status: input.status,
      event
    };
  });
}

export async function scanDelayedShipments(context, input) {
  const olderThanMinutes = input.olderThanMinutes ?? 60;
  const batchSize = input.batchSize ?? 100;

  return withTenantTransaction(context, async (client) => {
    const candidates = await client.query(
      `
        SELECT id, shipment_number, status
        FROM shipments
        WHERE tenant_id = $1
          AND status = 'In Transit'
          AND updated_at < NOW() - ($2 * INTERVAL '1 minute')
        ORDER BY updated_at ASC
        LIMIT $3
        FOR UPDATE SKIP LOCKED
      `,
      [
        context.tenantId,
        olderThanMinutes,
        batchSize
      ]
    );

    const delayed = [];

    for (const shipment of candidates.rows) {
      await client.query(
        `
          UPDATE shipments
          SET status = 'Delayed', updated_at = NOW()
          WHERE tenant_id = $1 AND id = $2
        `,
        [context.tenantId, shipment.id]
      );

      await client.query(
        `
          INSERT INTO shipment_status_history (
            tenant_id,
            shipment_id,
            previous_status,
            new_status,
            change_reason
          )
          VALUES ($1, $2, 'In Transit', 'Delayed', $3)
        `,
        [
          context.tenantId,
          shipment.id,
          `No shipment status update for at least ${olderThanMinutes} minutes.`
        ]
      );

      const event = await enqueueEvent(
        client,
        context.tenantId,
        "shipment.delayed",
        "shipment",
        shipment.id,
        {
          shipmentId: shipment.id,
          shipmentNumber: shipment.shipment_number,
          previousStatus: "In Transit",
          newStatus: "Delayed",
          olderThanMinutes
        }
      );

      delayed.push({
        shipmentId: shipment.id,
        shipmentNumber: shipment.shipment_number,
        eventId: event.id
      });
    }

    return {
      scanned: candidates.rowCount,
      delayed: delayed.length,
      shipments: delayed
    };
  });
}

export async function processDispatchEvents(context, input = {}) {
  const batchSize = input.batchSize ?? 20;

  return withTenantTransaction(context, async (client) => {
    const claimed = await client.query(
      `
        WITH selected AS (
          SELECT id
          FROM dispatch_events
          WHERE tenant_id = $1
            AND status = 'pending'
            AND available_at <= NOW()
            AND attempts < max_attempts
          ORDER BY available_at ASC, created_at ASC
          LIMIT $2
          FOR UPDATE SKIP LOCKED
        )
        UPDATE dispatch_events AS event
        SET
          status = 'processing',
          attempts = event.attempts + 1,
          locked_at = NOW(),
          updated_at = NOW()
        FROM selected
        WHERE event.id = selected.id
          AND event.tenant_id = $1
        RETURNING event.*
      `,
      [context.tenantId, batchSize]
    );

    let processed = 0;
    let retried = 0;
    let failed = 0;

    for (const event of claimed.rows) {
      try {
        const supportedTypes = new Set([
          "assignment.created",
          "shipment.status_changed",
          "shipment.delayed"
        ]);

        if (!supportedTypes.has(event.event_type)) {
          throw new Error(`Unsupported event type: ${event.event_type}`);
        }

        // A receipt is the durable idempotency boundary.
        // A duplicate event can never create a second receipt.
        await client.query(
          `
            INSERT INTO dispatch_event_receipts (
              tenant_id,
              event_id,
              event_type
            )
            VALUES ($1, $2, $3)
            ON CONFLICT (tenant_id, event_id) DO NOTHING
          `,
          [
            context.tenantId,
            event.id,
            event.event_type
          ]
        );

        await client.query(
          `
            UPDATE dispatch_events
            SET
              status = 'processed',
              processed_at = NOW(),
              locked_at = NULL,
              last_error = NULL,
              updated_at = NOW()
            WHERE tenant_id = $1 AND id = $2
          `,
          [context.tenantId, event.id]
        );

        processed += 1;
      } catch (error) {
        const terminal = event.attempts >= event.max_attempts;
        const delaySeconds = calculateRetryDelaySeconds(event.attempts);

        await client.query(
          `
            UPDATE dispatch_events
            SET
              status = $3,
              available_at = CASE
                WHEN $6
                THEN NOW() + ($4::integer * INTERVAL '1 second')
                ELSE available_at
              END,
              locked_at = NULL,
              last_error = LEFT($5, 2000),
              updated_at = NOW()
            WHERE tenant_id = $1 AND id = $2
          `,
          [
            context.tenantId,
            event.id,
            terminal ? "failed" : "pending",
            delaySeconds,
            error.message || "Unknown event processing error.",
            !terminal
          ]
        );

        if (terminal) {
          failed += 1;
        } else {
          retried += 1;
        }
      }
    }

    return {
      claimed: claimed.rowCount,
      processed,
      retried,
      failed
    };
  });
}

export async function getDispatchOverview(context) {
  return withTenantTransaction(context, async (client) => {
    const result = await client.query(
      `
        SELECT
          COUNT(*) FILTER (WHERE status = 'pending')::int AS pending,
          COUNT(*) FILTER (WHERE status = 'processing')::int AS processing,
          COUNT(*) FILTER (WHERE status = 'processed')::int AS processed,
          COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
          COUNT(*)::int AS total
        FROM dispatch_events
        WHERE tenant_id = $1
      `,
      [context.tenantId]
    );

    const assignments = await client.query(
      `
        SELECT
          COUNT(*) FILTER (WHERE status = 'Active')::int AS active,
          COUNT(*) FILTER (WHERE status = 'Completed')::int AS completed,
          COUNT(*) FILTER (WHERE status = 'Cancelled')::int AS cancelled
        FROM assignments
        WHERE tenant_id = $1
      `,
      [context.tenantId]
    );

    return {
      events: result.rows[0],
      assignments: assignments.rows[0]
    };
  });
}





