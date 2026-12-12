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
let shipmentA;
let customerHeadersA;

const key = (prefix) => `${prefix}-${crypto.randomUUID()}`;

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
            `INT-${crypto.randomUUID().slice(0, 12)}`,
            "Integration Test Customer",
            "Indore",
            "Bhopal",
            status
        ]
    );

    return result.rows[0].id;
}

before(async () => {
    fixtureA = await createTestTenant(app, {
        roles: ["admin", "customer"]
    });

    fixtureB = await createTestTenant(app, {
        roles: ["admin"]
    });

    tenantA = fixtureA.tenant;
    tenantB = fixtureB.tenant;

    headersA = fixtureA.users.admin.headers;
    headersB = fixtureB.users.admin.headers;
    customerHeadersA = fixtureA.users.customer.headers;

    shipmentA = await insertShipment(tenantA.id);
});

after(async () => {
    await deleteTestTenant(tenantA?.id);
    await deleteTestTenant(tenantB?.id);

    await adminPool.end();
    await pool.end();
});

test("01 - Integration API requires authentication", async () => {
    const response = await request(app)
        .get("/api/v1/integrations/health");

    assert.equal(response.status, 401);
});

test("02 - Integration API rejects unauthorized roles", async () => {
    const response = await request(app)
        .post("/api/v1/integrations/geocode")
        .set(customerHeadersA)
        .set("Idempotency-Key", key("customer"))
        .send({
            address: "Indore, Madhya Pradesh"
        });

    assert.equal(response.status, 403);
});

test("03 - Geocoding returns deterministic mock coordinates", async () => {
    const address = "Indore, Madhya Pradesh, India";

    const first = await request(app)
        .post("/api/v1/integrations/geocode")
        .set(headersA)
        .set("Idempotency-Key", key("geocode"))
        .send({ address });

    assert.equal(first.status, 200);
    assert.equal(first.body.success, true);
    assert.equal(first.body.data.result.provider, "mock-geocoding");

    const coordinates = first.body.data.result;

    assert.ok(coordinates.latitude >= -90);
    assert.ok(coordinates.latitude <= 90);
    assert.ok(coordinates.longitude >= -180);
    assert.ok(coordinates.longitude <= 180);

    const second = await request(app)
        .post("/api/v1/integrations/geocode")
        .set(headersA)
        .set("Idempotency-Key", key("geocode"))
        .send({ address });

    assert.equal(second.status, 200);
    assert.deepEqual(
        {
            latitude: second.body.data.result.latitude,
            longitude: second.body.data.result.longitude
        },
        {
            latitude: coordinates.latitude,
            longitude: coordinates.longitude
        },
        "The mock geocoder must return identical coordinates for the same address."
    );
});

test("04 - Repeating a geocoding request with the same key replays the result", async () => {
    const idempotencyKey = key("geocode-replay");

    const payload = {
        address: "Bhopal, Madhya Pradesh, India"
    };

    const first = await request(app)
        .post("/api/v1/integrations/geocode")
        .set(headersA)
        .set("Idempotency-Key", idempotencyKey)
        .send(payload);

    const second = await request(app)
        .post("/api/v1/integrations/geocode")
        .set(headersA)
        .set("Idempotency-Key", idempotencyKey)
        .send(payload);

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.equal(second.body.data.replayed, true);
    assert.deepEqual(
        second.body.data.result,
        first.body.data.result
    );
    assert.equal(
        second.body.data.operationId,
        first.body.data.operationId
    );
});

test("05 - Reusing an idempotency key with different input is rejected", async () => {
    const idempotencyKey = key("geocode-conflict");

    const first = await request(app)
        .post("/api/v1/integrations/geocode")
        .set(headersA)
        .set("Idempotency-Key", idempotencyKey)
        .send({
            address: "Indore, Madhya Pradesh"
        });

    const second = await request(app)
        .post("/api/v1/integrations/geocode")
        .set(headersA)
        .set("Idempotency-Key", idempotencyKey)
        .send({
            address: "Bhopal, Madhya Pradesh"
        });

    assert.equal(first.status, 200);
    assert.equal(second.status, 409);
    assert.equal(
        second.body.error.code,
        "IDEMPOTENCY_KEY_REUSED"
    );
});

test("06 - Missing idempotency key is rejected", async () => {
    const response = await request(app)
        .post("/api/v1/integrations/geocode")
        .set(headersA)
        .send({
            address: "Indore, Madhya Pradesh"
        });

    assert.equal(response.status, 400);
    assert.equal(
        response.body.error.code,
        "INVALID_IDEMPOTENCY_KEY"
    );
});

test("07 - Malformed geocoding payload is rejected", async () => {
    const response = await request(app)
        .post("/api/v1/integrations/geocode")
        .set(headersA)
        .set("Idempotency-Key", key("invalid"))
        .send({
            address: "abc",
            unexpected: true
        });

    assert.equal(response.status, 400);
});

test("08 - Shipping label is generated for a tenant shipment", async () => {
    const response = await request(app)
        .post("/api/v1/integrations/shipping-labels")
        .set(headersA)
        .set("Idempotency-Key", key("label"))
        .send({
            shipmentId: shipmentA
        });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(
        response.body.data.result.provider,
        "mock-shipping-label"
    );
    assert.equal(
        response.body.data.result.shipmentId,
        shipmentA
    );
    assert.equal(
        response.body.data.result.format,
        "PDF_SIMULATION"
    );
    assert.equal(
        response.body.data.result.labelUrl,
        null
    );
});

test("09 - Another tenant cannot generate a label for this shipment", async () => {
    const response = await request(app)
        .post("/api/v1/integrations/shipping-labels")
        .set(headersB)
        .set("Idempotency-Key", key("cross-tenant-label"))
        .send({
            shipmentId: shipmentA
        });

    assert.equal(response.status, 404);
    assert.equal(
        response.body.error.code,
        "SHIPMENT_NOT_FOUND"
    );
});

test("10 - Notification operation is accepted as a simulation", async () => {
    const response = await request(app)
        .post("/api/v1/integrations/notifications")
        .set(headersA)
        .set("Idempotency-Key", key("notification"))
        .send({
            shipmentId: shipmentA,
            recipient: "customer@example.test",
            subject: "Shipment update",
            message: "Your shipment is being processed."
        });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(
        response.body.data.result.provider,
        "mock-notification"
    );
    assert.equal(
        response.body.data.result.deliveryStatus,
        "simulated"
    );
});

test("11 - Notification cannot reference another tenant shipment", async () => {
    const response = await request(app)
        .post("/api/v1/integrations/notifications")
        .set(headersB)
        .set("Idempotency-Key", key("cross-tenant-notification"))
        .send({
            shipmentId: shipmentA,
            recipient: "customer@example.test",
            subject: "Shipment update",
            message: "Your shipment is being processed."
        });

    assert.equal(response.status, 404);
});

test("12 - Terminal shipment cannot receive a new label", async () => {
    const terminalShipment = await insertShipment(
        tenantA.id,
        "Delivered"
    );

    const response = await request(app)
        .post("/api/v1/integrations/shipping-labels")
        .set(headersA)
        .set("Idempotency-Key", key("terminal-label"))
        .send({
            shipmentId: terminalShipment
        });

    assert.equal(response.status, 409);
    assert.equal(
        response.body.error.code,
        "SHIPMENT_NOT_ELIGIBLE"
    );
});

test("13 - Integration history is tenant-scoped", async () => {
    const response = await request(app)
        .get("/api/v1/integrations/history")
        .set(headersA);

    assert.equal(response.status, 200);
    assert.ok(Array.isArray(response.body.data));

    for (const operation of response.body.data) {
        assert.ok(operation.id);
        assert.ok(operation.operation_type);
        assert.ok(operation.status);
        assert.equal(
            Object.hasOwn(operation, "request_hash"),
            false
        );
    }
});

test("14 - Integration history rejects an invalid limit", async () => {
    const response = await request(app)
        .get("/api/v1/integrations/history?limit=1000")
        .set(headersA);

    assert.equal(response.status, 400);
    assert.equal(
        response.body.error.code,
        "INVALID_LIMIT"
    );
});

test("15 - Database enforces tenant isolation on integration operations", async () => {
    const result = await adminPool.query(
        `
        SELECT
            c.relrowsecurity,
            c.relforcerowsecurity
        FROM pg_class c
        WHERE c.relname = 'integration_operations'
        `
    );

    assert.equal(result.rows.length, 1);
    assert.equal(result.rows[0].relrowsecurity, true);
    assert.equal(result.rows[0].relforcerowsecurity, true);
});

test("16 - Integration operations are persisted with provider identity", async () => {
    const response = await request(app)
        .post("/api/v1/integrations/geocode")
        .set(headersA)
        .set("Idempotency-Key", key("persist"))
        .send({
            address: "Ujjain, Madhya Pradesh"
        });

    assert.equal(response.status, 200);

    const operation = await adminPool.query(
        `
        SELECT operation_type, status, provider_name
        FROM integration_operations
        WHERE tenant_id = $1 AND id = $2
        `,
        [
            tenantA.id,
            response.body.data.operationId
        ]
    );

    assert.equal(operation.rows.length, 1);
    assert.equal(operation.rows[0].operation_type, "geocode");
    assert.equal(operation.rows[0].status, "completed");
    assert.equal(
        operation.rows[0].provider_name,
        "mock-geocoding"
    );
});
test("17 - Application runtime database role is not a superuser", async () => {
    const result = await pool.query(`
        SELECT
            current_user AS database_user,
            r.rolsuper AS is_superuser,
            r.rolbypassrls AS bypasses_rls
        FROM pg_roles r
        WHERE r.rolname = current_user
    `);

    assert.equal(result.rows.length, 1);
    assert.equal(
        result.rows[0].is_superuser,
        false,
        `Runtime database role ${result.rows[0].database_user} must not be a superuser`
    );
    assert.equal(
        result.rows[0].bypasses_rls,
        false,
        `Runtime database role ${result.rows[0].database_user} must not bypass RLS`
    );
});
