# Assessment 07 — Dispatch and Event Engine

## Overview

RouteSphere uses PostgreSQL as its durable dispatch event queue.

The implementation reuses the existing tenant-scoped shipment,
driver, vehicle, assignment and shipment status history tables.

## API

All endpoints require an authenticated admin or dispatcher.

Base path: `/api/v1/dispatch`

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/health` | Service health |
| GET | `/overview` | Assignment and event counts |
| POST | `/assignments` | Create shipment assignment |
| PATCH | `/shipments/:id/status` | Change shipment status |
| POST | `/delayed/scan` | Detect delayed shipments |
| POST | `/events/process` | Process pending events |

## Assignment safety

Assignment creation uses a PostgreSQL transaction.

The shipment, driver and vehicle are locked before assignment.

The transaction verifies:

- Shipment is in Created status.
- Driver is Available.
- Vehicle is Active.
- Shipment has no active assignment.
- Driver and vehicle have no conflicting active assignments.

The existing partial unique indexes protect active driver and vehicle
assignments. Assessment 07 adds an active shipment assignment index.

The assignment, shipment update, driver update, status history and
outbox event are committed atomically.

## Shipment state machine

Allowed transitions:

- Created -> Assigned, Cancelled
- Assigned -> Picked Up, Cancelled
- Picked Up -> In Transit, Delayed, Delivered, Cancelled
- In Transit -> Delayed, Delivered, Cancelled
- Delayed -> In Transit, Delivered, Cancelled
- Delivered -> terminal
- Cancelled -> terminal

Invalid transitions return HTTP 409.

## Durable event processing

`dispatch_events` stores events in PostgreSQL.

Each event includes:

- Tenant ID
- Event type
- Aggregate type and ID
- Idempotency key
- JSON payload
- Processing status
- Attempt count
- Maximum attempts
- Availability timestamp
- Last error
- Processing timestamps

`dispatch_event_receipts` records successfully handled event IDs.
The unique tenant/event constraint prevents duplicate receipts.

Workers claim events with `FOR UPDATE SKIP LOCKED`, allowing multiple
workers to claim different events without processing the same row
concurrently.

Retry delay uses exponential backoff, capped at 300 seconds.

Events exceeding their retry limit are marked failed.

## Delayed shipment detection

The delayed scan finds In Transit shipments whose `updated_at`
is older than the configured threshold.

Each qualifying shipment is locked, changed to Delayed, recorded
in shipment status history and added to the event outbox in the
same transaction.

Default threshold: 60 minutes.

## Tenant security

Every service operation uses `withTenantTransaction`.

The transaction sets the authenticated tenant context before
accessing tenant data.

Both new tables have forced PostgreSQL row-level security.

All dispatch endpoints require admin or dispatcher authorization.

## Limitations

The event processor currently validates and records supported
event types. External notifications, third-party webhooks and
message broker delivery are not implemented in this assessment.

The event processing endpoint is manually invoked. A scheduled
worker can invoke the same service in a later deployment stage.

The retry mechanism is durable, but external side effects must use
their own idempotency keys before being introduced.

The current producer generates a unique idempotency key for each
new event. It does not yet deduplicate repeated API producer requests
using a client-supplied idempotency key. Durable receipts protect
processing of the same event ID, not independently created duplicate
events representing the same business request.
