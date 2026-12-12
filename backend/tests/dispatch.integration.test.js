import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import request from "supertest";

import { createApp } from "../src/app.js";
import { pool } from "../src/db/pool.js";

import {
  adminPool,
  createTestTenant,
  deleteTestTenant
} from "./helpers/authTestUtils.js";

const app = createApp();

let fixtureA;
let fixtureB;
let tenantA;
let tenantB;
let headersA;
let headersB;

let shipmentId;
let driverId;
let vehicleId;

let concurrentDriverId;
let concurrentVehicleId;
let concurrentShipmentOne;
let concurrentShipmentTwo;

let delayedShipmentId;

const unique = (prefix) =>
  `${prefix}-${crypto.randomUUID().slice(0, 12)}`;

async function insertShipment(tenantId, status = "Created") {
  const result = await adminPool.query(
    `
      INSERT INTO shipments (
        tenant_id,
        shipment_number,
        customer_name,
        origin,
        destination,
        status,
        priority
      )
      VALUES ($1, $2, $3, $4, $5, $6, 'Normal')
      RETURNING id
    `,
    [
      tenantId,
      unique("DSP"),
      "Dispatch Integration Test",
      "Indore",
      "Bhopal",
      status
    ]
  );

  return result.rows[0].id;
}

async function insertDriver(tenantId, name) {
  const result = await adminPool.query(
    `
      INSERT INTO drivers (
        tenant_id,
        name,
        phone,
        license_number,
        status
      )
      VALUES ($1, $2, $3, $4, 'Available')
      RETURNING id
    `,
    [
      tenantId,
      name,
      `9${crypto.randomInt(100000000, 999999999)}`,
      unique("LIC")
    ]
  );

  return result.rows[0].id;
}

async function insertVehicle(tenantId, registration) {
  const result = await adminPool.query(
    `
      INSERT INTO vehicles (
        tenant_id,
        registration,
        vehicle_type,
        capacity_kg,
        status
      )
      VALUES ($1, $2, 'Truck', 5000, 'Active')
      RETURNING id
    `,
    [
      tenantId,
      `${registration}-${crypto.randomUUID().slice(0, 6)}`
    ]
  );

  return result.rows[0].id;
}

before(async () => {
  fixtureA = await createTestTenant(app, {
    roles: ["admin"]
  });

  fixtureB = await createTestTenant(app, {
    roles: ["admin"]
  });

  tenantA = fixtureA.tenant;
  tenantB = fixtureB.tenant;

  headersA = fixtureA.users.admin.headers;
  headersB = fixtureB.users.admin.headers;

  shipmentId = await insertShipment(tenantA.id);
  driverId = await insertDriver(tenantA.id, "Dispatch Test Driver");
  vehicleId = await insertVehicle(tenantA.id, "DSP");

  concurrentDriverId = await insertDriver(
    tenantA.id,
    "Concurrent Assignment Driver"
  );

  concurrentVehicleId = await insertVehicle(
    tenantA.id,
    "CON"
  );

  concurrentShipmentOne = await insertShipment(tenantA.id);
  concurrentShipmentTwo = await insertShipment(tenantA.id);

  delayedShipmentId = await insertShipment(
    tenantA.id,
    "In Transit"
  );

  await adminPool.query(
    `
      UPDATE shipments
      SET updated_at = NOW() - INTERVAL '3 hours'
      WHERE tenant_id = $1 AND id = $2
    `,
    [tenantA.id, delayedShipmentId]
  );
});

after(async () => {
  await deleteTestTenant(tenantA?.id);
  await deleteTestTenant(tenantB?.id);

  await adminPool.end();
  await pool.end();
});

test("01 - Dispatch endpoints reject unauthenticated requests", async () => {
  const response = await request(app)
    .get("/api/v1/dispatch/overview");

  assert.equal(response.status, 401);
});

test("02 - Dispatch endpoints enforce tenant role authorization", async () => {
  const response = await request(app)
    .get("/api/v1/dispatch/overview")
    .set(headersA);

  assert.equal(response.status, 200);
  assert.equal(response.body.success, true);
  assert.ok(response.body.data);
});

test("03 - Assignment creates persistent assignment and event", async () => {
  const response = await request(app)
    .post("/api/v1/dispatch/assignments")
    .set(headersA)
    .send({
      shipmentId,
      driverId,
      vehicleId
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.success, true);
  assert.ok(response.body.data.assignment.id);
  assert.ok(response.body.data.event.id);

  const shipment = await adminPool.query(
    `SELECT status, driver_id, vehicle_id
     FROM shipments
     WHERE tenant_id = $1 AND id = $2`,
    [tenantA.id, shipmentId]
  );

  assert.equal(shipment.rows[0].status, "Assigned");
  assert.equal(shipment.rows[0].driver_id, driverId);
  assert.equal(shipment.rows[0].vehicle_id, vehicleId);

  const assignment = await adminPool.query(
    `SELECT status FROM assignments
     WHERE tenant_id = $1 AND shipment_id = $2`,
    [tenantA.id, shipmentId]
  );

  assert.equal(assignment.rows.length, 1);
  assert.equal(assignment.rows[0].status, "Active");

  const driver = await adminPool.query(
    `SELECT status FROM drivers
     WHERE tenant_id = $1 AND id = $2`,
    [tenantA.id, driverId]
  );

  assert.equal(driver.rows[0].status, "On Duty");

  const event = await adminPool.query(
    `SELECT status, event_type FROM dispatch_events
     WHERE tenant_id = $1 AND id = $2`,
    [tenantA.id, response.body.data.event.id]
  );

  assert.equal(event.rows[0].status, "pending");
  assert.equal(event.rows[0].event_type, "assignment.created");
});

test("04 - Duplicate assignment is rejected without creating another assignment", async () => {
  const response = await request(app)
    .post("/api/v1/dispatch/assignments")
    .set(headersA)
    .send({
      shipmentId,
      driverId,
      vehicleId
    });

  assert.equal(response.status, 409);

  const assignments = await adminPool.query(
    `SELECT id FROM assignments
     WHERE tenant_id = $1 AND shipment_id = $2`,
    [tenantA.id, shipmentId]
  );

  assert.equal(assignments.rows.length, 1);
});

test("05 - Invalid shipment status transition is rejected", async () => {
  const response = await request(app)
    .patch(`/api/v1/dispatch/shipments/${shipmentId}/status`)
    .set(headersA)
    .send({
      status: "Delivered"
    });

  assert.equal(response.status, 409);

  const shipment = await adminPool.query(
    `SELECT status FROM shipments
     WHERE tenant_id = $1 AND id = $2`,
    [tenantA.id, shipmentId]
  );

  assert.equal(shipment.rows[0].status, "Assigned");
});

test("06 - Valid shipment status transitions persist history and events", async () => {
  for (const status of ["Picked Up", "In Transit"]) {
    const response = await request(app)
      .patch(`/api/v1/dispatch/shipments/${shipmentId}/status`)
      .set(headersA)
      .send({
        status,
        reason: "Assessment 07 integration test"
      });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.status, status);
  }

  const history = await adminPool.query(
    `SELECT previous_status, new_status
     FROM shipment_status_history
     WHERE tenant_id = $1 AND shipment_id = $2
     ORDER BY changed_at`,
    [tenantA.id, shipmentId]
  );

  assert.ok(
    history.rows.some(
      (row) =>
        row.previous_status === "Assigned" &&
        row.new_status === "Picked Up"
    )
  );

  assert.ok(
    history.rows.some(
      (row) =>
        row.previous_status === "Picked Up" &&
        row.new_status === "In Transit"
    )
  );
});

test("07 - Another tenant cannot access or update the shipment", async () => {
  const response = await request(app)
    .patch(`/api/v1/dispatch/shipments/${shipmentId}/status`)
    .set(headersB)
    .send({
      status: "Delayed"
    });

  assert.equal(response.status, 404);

  const shipment = await adminPool.query(
    `SELECT status FROM shipments
     WHERE tenant_id = $1 AND id = $2`,
    [tenantA.id, shipmentId]
  );

  assert.equal(shipment.rows[0].status, "In Transit");
});

test("08 - Delayed shipment scan updates old In Transit shipments", async () => {
  const response = await request(app)
    .post("/api/v1/dispatch/delayed/scan")
    .set(headersA)
    .send({
      olderThanMinutes: 60,
      batchSize: 50
    });

  assert.equal(response.status, 200);
  assert.ok(response.body.data.delayed >= 1);

  const shipment = await adminPool.query(
    `SELECT status FROM shipments
     WHERE tenant_id = $1 AND id = $2`,
    [tenantA.id, delayedShipmentId]
  );

  assert.equal(shipment.rows[0].status, "Delayed");
});

test("09 - Event processor creates durable processing receipts", async () => {
  const response = await request(app)
    .post("/api/v1/dispatch/events/process")
    .set(headersA)
    .send({
      batchSize: 100
    });

  assert.equal(response.status, 200);
  assert.ok(response.body.data.claimed >= 1);
  assert.ok(response.body.data.processed >= 1);

  const receipts = await adminPool.query(
    `SELECT COUNT(*)::int AS count
     FROM dispatch_event_receipts
     WHERE tenant_id = $1`,
    [tenantA.id]
  );

  assert.ok(receipts.rows[0].count >= 1);

  const duplicates = await adminPool.query(
    `SELECT event_id, COUNT(*)::int AS count
     FROM dispatch_event_receipts
     WHERE tenant_id = $1
     GROUP BY event_id
     HAVING COUNT(*) > 1`,
    [tenantA.id]
  );

  assert.equal(duplicates.rows.length, 0);
});

test("10 - Concurrent assignment attempts cannot double-book a driver", async () => {
  const payloadOne = {
    shipmentId: concurrentShipmentOne,
    driverId: concurrentDriverId,
    vehicleId: concurrentVehicleId
  };

  const payloadTwo = {
    shipmentId: concurrentShipmentTwo,
    driverId: concurrentDriverId,
    vehicleId: concurrentVehicleId
  };

  const responses = await Promise.all([
    request(app)
      .post("/api/v1/dispatch/assignments")
      .set(headersA)
      .send(payloadOne),

    request(app)
      .post("/api/v1/dispatch/assignments")
      .set(headersA)
      .send(payloadTwo)
  ]);

  const successful = responses.filter(
    (response) => response.status === 201
  );

  const rejected = responses.filter(
    (response) => response.status === 409
  );

  assert.equal(successful.length, 1);
  assert.equal(rejected.length, 1);

  const activeAssignments = await adminPool.query(
    `SELECT COUNT(*)::int AS count
     FROM assignments
     WHERE tenant_id = $1
       AND driver_id = $2
       AND status = 'Active'`,
    [tenantA.id, concurrentDriverId]
  );

  assert.equal(activeAssignments.rows[0].count, 1);
});

test("11 - Unsupported events retry and eventually reach terminal failure", async () => {
  const eventKey = unique("unsupported");

  const inserted = await adminPool.query(
    `
      INSERT INTO dispatch_events (
        tenant_id,
        event_type,
        aggregate_type,
        aggregate_id,
        idempotency_key,
        payload,
        max_attempts,
        status,
        available_at
      )
      VALUES (
        $1,
        'unsupported.integration.event',
        'shipment',
        $2,
        $3,
        '{}'::jsonb,
        3,
        'pending',
        NOW()
      )
      RETURNING id
    `,
    [tenantA.id, shipmentId, eventKey]
  );

  const eventId = inserted.rows[0].id;

  for (let attempt = 1; attempt <= 3; attempt += 1) {
    await adminPool.query(
      `UPDATE dispatch_events
       SET available_at = NOW()
       WHERE tenant_id = $1 AND id = $2`,
      [tenantA.id, eventId]
    );

    const response = await request(app)
      .post("/api/v1/dispatch/events/process")
      .set(headersA)
      .send({
        batchSize: 100
      });

    assert.equal(response.status, 200);
  }

  const event = await adminPool.query(
    `SELECT status, attempts, last_error
     FROM dispatch_events
     WHERE tenant_id = $1 AND id = $2`,
    [tenantA.id, eventId]
  );

  assert.equal(event.rows[0].status, "failed");
  assert.equal(event.rows[0].attempts, 3);
  assert.match(event.rows[0].last_error, /Unsupported event type/);
});

test("12 - Dispatch request validation rejects malformed payloads", async () => {
  const response = await request(app)
    .post("/api/v1/dispatch/assignments")
    .set(headersA)
    .send({
      shipmentId: "not-a-uuid",
      driverId,
      vehicleId,
      unexpected: true
    });

  assert.equal(response.status, 400);
});

test("13 - Terminal shipment transition releases the assigned driver", async () => {
  const response = await request(app)
    .patch(`/api/v1/dispatch/shipments/${shipmentId}/status`)
    .set(headersA)
    .send({
      status: "Delivered",
      reason: "Integration test completion"
    });

  assert.equal(response.status, 200);

  const assignment = await adminPool.query(
    `SELECT status FROM assignments
     WHERE tenant_id = $1 AND shipment_id = $2`,
    [tenantA.id, shipmentId]
  );

  assert.equal(assignment.rows[0].status, "Completed");

  const driver = await adminPool.query(
    `SELECT status FROM drivers
     WHERE tenant_id = $1 AND id = $2`,
    [tenantA.id, driverId]
  );

  assert.equal(driver.rows[0].status, "Available");

  const shipment = await adminPool.query(
    `SELECT status FROM shipments
     WHERE tenant_id = $1 AND id = $2`,
    [tenantA.id, shipmentId]
  );

  assert.equal(shipment.rows[0].status, "Delivered");
});
