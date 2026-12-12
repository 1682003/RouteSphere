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
let eventId;
let recordedAt;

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

  const shipment = await adminPool.query(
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
      VALUES ($1, $2, $3, $4, $5, $6, $7)
      RETURNING id
    `,
    [
      tenantA.id,
      `TRACK-${crypto.randomUUID().slice(0, 12)}`,
      "Tracking Integration Test",
      "Indore",
      "Bhopal",
      "In Transit",
      "Normal"
    ]
  );

  shipmentId = shipment.rows[0].id;
  eventId = `integration-${crypto.randomUUID()}`;
  recordedAt = new Date().toISOString();
});

after(async () => {
  await deleteTestTenant(tenantA?.id);
  await deleteTestTenant(tenantB?.id);

  await adminPool.end();
  await pool.end();
});

function eventPayload(overrides = {}) {
  return {
    event_id: eventId,
    shipment_id: shipmentId,
    latitude: 22.7196,
    longitude: 75.8577,
    recorded_at: recordedAt,
    source: "GPS",
    metadata: {
      device_id: "ROUTESPHERE-TEST-DEVICE",
      test_run: true
    },
    ...overrides
  };
}

test("01 - Tracking proxy rejects unauthenticated requests", async () => {
  const response = await request(app)
    .get(`/api/v1/tracking/shipments/${crypto.randomUUID()}/latest`);

  assert.equal(response.status, 401);
});

test("02 - Authenticated tenant can ingest a tracking event", async () => {
  const response = await request(app)
    .post("/api/v1/tracking/events")
    .set(headersA)
    .send(eventPayload());

  assert.equal(response.status, 201, JSON.stringify(response.body));
  assert.equal(response.body.status, "accepted");
  assert.equal(response.body.duplicate, false);
  assert.equal(response.body.event.shipment_id, shipmentId);
  assert.equal(response.body.event.metadata.event_id, eventId);
  assert.equal(response.body.event.latitude, 22.7196);
});

test("03 - Repeated event ID is handled idempotently", async () => {
  const response = await request(app)
    .post("/api/v1/tracking/events")
    .set(headersA)
    .send(eventPayload({
      latitude: 10,
      longitude: 10
    }));

  assert.equal(response.status, 201, JSON.stringify(response.body));
  assert.equal(response.body.duplicate, true);

  // A duplicate must return the original persisted event.
  assert.equal(response.body.event.latitude, 22.7196);
  assert.equal(response.body.event.longitude, 75.8577);
});

test("04 - Latest tracking event is available through Express", async () => {
  const response = await request(app)
    .get(`/api/v1/tracking/shipments/${shipmentId}/latest`)
    .set(headersA);

  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.equal(response.body.shipment_id, shipmentId);
  assert.equal(response.body.metadata.event_id, eventId);
});

test("05 - Paginated tracking history is available through Express", async () => {
  const response = await request(app)
    .get(`/api/v1/tracking/shipments/${shipmentId}/events`)
    .query({
      page: 1,
      page_size: 10
    })
    .set(headersA);

  assert.equal(response.status, 200, JSON.stringify(response.body));
  assert.ok(Array.isArray(response.body.items));
  assert.ok(response.body.total >= 1);

  const matchingEvent = response.body.items.find(
    (item) => item.metadata.event_id === eventId
  );

  assert.ok(matchingEvent);
});

test("06 - Another tenant cannot access the shipment tracking history", async () => {
  const response = await request(app)
    .get(`/api/v1/tracking/shipments/${shipmentId}/events`)
    .set(headersB);

  assert.equal(response.status, 404);
});

test("07 - Forged tenant header cannot override authenticated tenant", async () => {
  const response = await request(app)
    .post("/api/v1/tracking/events")
    .set(headersA)
    .set("X-Tenant-ID", tenantB.id)
    .send(eventPayload());

  assert.equal(response.status, 201, JSON.stringify(response.body));
  assert.equal(response.body.duplicate, true);
  assert.equal(response.body.event.shipment_id, shipmentId);

  const stored = await adminPool.query(
    `
      SELECT tenant_id, shipment_id, latitude, metadata
      FROM tracking_events
      WHERE tenant_id = $1
        AND metadata->>'event_id' = $2
    `,
    [tenantA.id, eventId]
  );

  assert.equal(stored.rowCount, 1);
  assert.equal(stored.rows[0].tenant_id, tenantA.id);
  assert.equal(stored.rows[0].shipment_id, shipmentId);
});

test("08 - Tracking proxy rejects invalid event payloads", async () => {
  const response = await request(app)
    .post("/api/v1/tracking/events")
    .set(headersA)
    .send(eventPayload({
      latitude: 200
    }));

  assert.equal(response.status, 422);
});

test("09 - Tracking proxy rejects invalid pagination", async () => {
  const response = await request(app)
    .get(`/api/v1/tracking/shipments/${shipmentId}/events`)
    .query({
      page: 0,
      page_size: 10
    })
    .set(headersA);

  assert.equal(response.status, 422);
});

test("10 - Tracking event is persisted under the correct tenant", async () => {
  const response = await adminPool.query(
    `
      SELECT tenant_id, shipment_id, latitude, longitude,
             metadata->>'event_id' AS event_id
      FROM tracking_events
      WHERE tenant_id = $1
        AND metadata->>'event_id' = $2
    `,
    [tenantA.id, eventId]
  );

  assert.equal(response.rowCount, 1);
  assert.equal(response.rows[0].tenant_id, tenantA.id);
  assert.equal(response.rows[0].shipment_id, shipmentId);
  assert.equal(response.rows[0].event_id, eventId);
});
