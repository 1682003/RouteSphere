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
let headersA;
let headersB;
let shipmentA;
let customerHeadersA;

async function insertShipment(tenantId, status) {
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
        VALUES ($1, $2, 'AI Tool Test', 'Indore', 'Bhopal', $3, 'Normal')
        RETURNING id
        `,
        [
            tenantId,
            `AIT-${crypto.randomUUID().slice(0, 12)}`,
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
    headersA = fixtureA.users.admin.headers;
    headersB = fixtureB.users.admin.headers;
    customerHeadersA = fixtureA.users.customer.headers;

    shipmentA = await insertShipment(tenantA.id, "Delayed");
});

after(async () => {
    await deleteTestTenant(tenantA?.id);
    await deleteTestTenant(fixtureB?.tenant?.id);

    await adminPool.end();
    await pool.end();
});

test("01 - AI tool registry exposes only approved tools", async () => {
    const response = await request(app)
        .get("/api/v1/ai/tools")
        .set(headersA);

    assert.equal(response.status, 200);

    const names = response.body.data.tools.map((tool) => tool.name);

    assert.deepEqual(
        names.sort(),
        ["shipment.list_delayed", "shipment.lookup"]
    );

    assert.ok(
        response.body.data.tools.every((tool) => tool.readOnly === true)
    );
});

test("02 - AI shipment lookup returns tenant shipment", async () => {
    const response = await request(app)
        .post("/api/v1/ai/tools/execute")
        .set(headersA)
        .send({
            tool: "shipment.lookup",
            input: {
                shipmentId: shipmentA
            }
        });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.result.id, shipmentA);
    assert.equal(response.body.data.result.status, "Delayed");
});

test("03 - AI shipment lookup blocks cross-tenant access", async () => {
    const response = await request(app)
        .post("/api/v1/ai/tools/execute")
        .set(headersB)
        .send({
            tool: "shipment.lookup",
            input: {
                shipmentId: shipmentA
            }
        });

    assert.equal(response.status, 404);
});

test("04 - AI delayed shipment tool returns bounded results", async () => {
    const response = await request(app)
        .post("/api/v1/ai/tools/execute")
        .set(headersA)
        .send({
            tool: "shipment.list_delayed",
            input: {
                limit: 5
            }
        });

    assert.equal(response.status, 200);
    assert.ok(response.body.data.result.count >= 1);
    assert.ok(response.body.data.result.shipments.length <= 5);
});

test("05 - AI tool role authorization is enforced", async () => {
    const response = await request(app)
        .post("/api/v1/ai/tools/execute")
        .set(customerHeadersA)
        .send({
            tool: "shipment.list_delayed",
            input: {
                limit: 5
            }
        });

    assert.equal(response.status, 403);
    assert.equal(response.body.error.code, "TOOL_FORBIDDEN");
});

test("06 - Unknown AI tools are rejected", async () => {
    const response = await request(app)
        .post("/api/v1/ai/tools/execute")
        .set(headersA)
        .send({
            tool: "system.execute_shell",
            input: {
                command: "whoami"
            }
        });

    assert.equal(response.status, 404);
    assert.equal(response.body.error.code, "UNKNOWN_TOOL");
});

test("07 - AI tool input is validated strictly", async () => {
    const response = await request(app)
        .post("/api/v1/ai/tools/execute")
        .set(headersA)
        .send({
            tool: "shipment.lookup",
            input: {
                shipmentId: "not-a-uuid",
                sql: "SELECT * FROM users"
            }
        });

    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, "TOOL_INPUT_INVALID");
});

test("08 - AI tool endpoint requires authentication", async () => {
    const response = await request(app)
        .post("/api/v1/ai/tools/execute")
        .send({
            tool: "shipment.lookup",
            input: {}
        });

    assert.equal(response.status, 401);
});