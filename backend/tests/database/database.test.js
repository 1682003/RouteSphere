import test, { before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import { createApp } from "../../src/app.js";
import { pool } from "../../src/db/pool.js";

const app = createApp();

const tenantA = "11111111-1111-4111-8111-111111111111";
const tenantB = "22222222-2222-4222-8222-222222222222";

const adminHeaders = {
  "x-tenant-id": tenantA,
  "x-user-role": "admin"
};

const driverHeaders = {
  "x-tenant-id": tenantA,
  "x-user-role": "driver"
};

const otherTenantHeaders = {
  "x-tenant-id": tenantB,
  "x-user-role": "admin"
};

let shipmentId;
let documentId;

before(async () => {
  await pool.query(`
    INSERT INTO tenants (id, name, slug)
    VALUES ($1, 'RouteSphere Isolation Test', 'routesphere-isolation-test')
    ON CONFLICT (id) DO NOTHING
  `, [tenantB]);

  await pool.query(`
    INSERT INTO tenants (id, name, slug)
    VALUES ($1, 'RouteSphere Demo', 'routesphere-demo')
    ON CONFLICT (id) DO NOTHING
  `, [tenantA]);
});

after(async () => {
  await pool.query(
    "DELETE FROM tenants WHERE id = $1",
    [tenantB]
  );

  await pool.end();
});

test("01 - PostgreSQL and pgvector are available", async () => {
  const response = await request(app)
    .get("/api/v1/db/health");

  assert.equal(response.status, 200);
  assert.equal(response.body.data.status, "connected");
  assert.equal(response.body.data.pgvectorEnabled, true);
});

test("02 - Database tenant context is resolved", async () => {
  const response = await request(app)
    .get("/api/v1/db/tenant-context")
    .set(adminHeaders);

  assert.equal(response.status, 200);
  assert.equal(response.body.data.tenant.id, tenantA);
});

test("03 - Shipment is persisted in PostgreSQL", async () => {
  const response = await request(app)
    .post("/api/v1/db/shipments")
    .set(adminHeaders)
    .send({
      shipmentNumber: `DB-TEST-${Date.now()}`,
      customerName: "Database Test Customer",
      origin: "Indore",
      destination: "Bhopal",
      priority: "High"
    });

  assert.equal(response.status, 201);
  assert.ok(response.body.data.id);

  shipmentId = response.body.data.id;
});

test("04 - Persisted shipment can be retrieved", async () => {
  const response = await request(app)
    .get(`/api/v1/db/shipments/${shipmentId}`)
    .set(adminHeaders);

  assert.equal(response.status, 200);
  assert.equal(response.body.data.id, shipmentId);
});

test("05 - Different tenant cannot retrieve another tenant shipment", async () => {
  const response = await request(app)
    .get(`/api/v1/db/shipments/${shipmentId}`)
    .set(otherTenantHeaders);

  assert.equal(response.status, 404);
});

test("06 - Invalid tenant context is rejected", async () => {
  const response = await request(app)
    .get("/api/v1/db/shipments")
    .set("x-tenant-id", "not-a-uuid")
    .set("x-user-role", "admin");

  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, "INVALID_TENANT_CONTEXT");
});

test("07 - PostgreSQL status transitions are persisted", async () => {
  const response = await request(app)
    .patch(`/api/v1/db/shipments/${shipmentId}/status`)
    .set(adminHeaders)
    .send({
      status: "Assigned",
      reason: "Integration test"
    });

  assert.equal(response.status, 200);
  assert.equal(response.body.data.status, "Assigned");
});

test("08 - Invalid PostgreSQL status transition is rejected", async () => {
  const response = await request(app)
    .patch(`/api/v1/db/shipments/${shipmentId}/status`)
    .set(adminHeaders)
    .send({
      status: "Created"
    });

  assert.equal(response.status, 409);
});

test("09 - Tracking event is persisted", async () => {
  const response = await request(app)
    .post(`/api/v1/db/shipments/${shipmentId}/tracking`)
    .set(adminHeaders)
    .send({
      latitude: 22.7196,
      longitude: 75.8577
    });

  assert.equal(response.status, 201);
});

test("10 - Shipment tracking history is available", async () => {
  const response = await request(app)
    .get(`/api/v1/db/shipments/${shipmentId}/tracking`)
    .set(adminHeaders);

  assert.equal(response.status, 200);
  assert.ok(response.body.total >= 1);
});

test("11 - Document can be registered", async () => {
  const response = await request(app)
    .post("/api/v1/db/documents")
    .set(adminHeaders)
    .send({
      title: "RouteSphere Dispatcher Manual",
      documentType: "operations_manual",
      sourceName: "dispatcher-manual.txt",
      visibilityRoles: ["admin", "dispatcher"]
    });

  assert.equal(response.status, 201);
  documentId = response.body.data.id;
});

test("12 - Document is not visible to driver role", async () => {
  const response = await request(app)
    .get("/api/v1/db/documents")
    .set(driverHeaders);

  assert.equal(response.status, 200);

  const visible = response.body.data.some(
    (document) => document.id === documentId
  );

  assert.equal(visible, false);
});

test("13 - Document chunk and vector can be persisted", async () => {
  const embedding = Array(384).fill(0.01);

  const response = await request(app)
    .post(`/api/v1/db/documents/${documentId}/chunks`)
    .set(adminHeaders)
    .send({
      chunkIndex: 0,
      content: "Dispatcher procedures for shipment allocation.",
      embedding,
      embeddingModel: "routesphere-test-384",
      tokenCount: 8
    });

  assert.equal(response.status, 201);
});

test("14 - Vector retrieval returns tenant-scoped results", async () => {
  const response = await request(app)
    .post("/api/v1/db/retrieval/search")
    .set(adminHeaders)
    .send({
      queryEmbedding: Array(384).fill(0.01),
      limit: 5
    });

  assert.equal(response.status, 200);
  assert.ok(response.body.total >= 1);
  assert.equal(response.body.metadata.vectorDimensions, 384);
});

test("15 - Driver cannot retrieve restricted document chunks", async () => {
  const response = await request(app)
    .post("/api/v1/db/retrieval/search")
    .set(driverHeaders)
    .send({
      queryEmbedding: Array(384).fill(0.01),
      limit: 5
    });

  assert.equal(response.status, 200);

  const restricted = response.body.data.some(
    (item) => item.document_id === documentId
  );

  assert.equal(restricted, false);
});
