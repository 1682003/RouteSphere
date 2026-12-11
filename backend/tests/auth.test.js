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

const password = "RouteSphere-Test-Password-2026!";

let fixture;
let tenant;
let user;
let accessToken;
let refreshToken;
let rotatedRefreshToken;

before(async () => {
  fixture = await createTestTenant(app, {
    roles: ["dispatcher"]
  });

  tenant = fixture.tenant;
  user = fixture.users.dispatcher;
});

after(async () => {
  await deleteTestTenant(tenant?.id);

  await adminPool.end();
  await pool.end();
});

test("01 - Login rejects invalid request bodies", async () => {
  const response = await request(app)
    .post("/api/v1/auth/login")
    .send({ email: "invalid" });

  assert.equal(response.status, 400);
});

test("02 - Login rejects incorrect password", async () => {
  const response = await request(app)
    .post("/api/v1/auth/login")
    .send({
      tenantSlug: tenant.slug,
      email: user.email,
      password: "Incorrect-Password-2026!"
    });

  assert.equal(response.status, 401);
});

test("03 - Login issues access and refresh tokens", async () => {
  const response = await request(app)
    .post("/api/v1/auth/login")
    .send({
      tenantSlug: tenant.slug,
      email: user.email,
      password
    });

  assert.equal(response.status, 200);
  assert.ok(response.body.data.accessToken);
  assert.ok(response.body.data.refreshToken);
  assert.equal(response.body.data.tokenType, "Bearer");

  accessToken = response.body.data.accessToken;
  refreshToken = response.body.data.refreshToken;

  assert.equal(response.body.data.user.role, "dispatcher");
  assert.equal(response.body.data.user.email, user.email);
  assert.equal("password_hash" in response.body.data.user, false);
});

test("04 - Protected current-user endpoint returns authenticated identity", async () => {
  const response = await request(app)
    .get("/api/v1/auth/me")
    .set("Authorization", `Bearer ${accessToken}`);

  assert.equal(response.status, 200);
  assert.equal(response.body.data.userId, user.id);
  assert.equal(response.body.data.tenantId, tenant.id);
  assert.equal(response.body.data.role, "dispatcher");
});

test("05 - Current-user endpoint rejects missing token", async () => {
  const response = await request(app)
    .get("/api/v1/auth/me");

  assert.equal(response.status, 401);
});

test("06 - Refresh endpoint rotates refresh tokens", async () => {
  const response = await request(app)
    .post("/api/v1/auth/refresh")
    .send({ refreshToken });

  assert.equal(response.status, 200);
  assert.ok(response.body.data.accessToken);
  assert.ok(response.body.data.refreshToken);

  rotatedRefreshToken = response.body.data.refreshToken;

  assert.notEqual(rotatedRefreshToken, refreshToken);
});

test("07 - Reuse of an old refresh token invalidates its token family", async () => {
  const response = await request(app)
    .post("/api/v1/auth/refresh")
    .send({ refreshToken });

  assert.equal(response.status, 401);
  assert.equal(response.body.error.code, "REFRESH_TOKEN_REUSE");

  const latestAttempt = await request(app)
    .post("/api/v1/auth/refresh")
    .send({ refreshToken: rotatedRefreshToken });

  assert.equal(latestAttempt.status, 401);
});

test("08 - Logout rejects unauthenticated requests", async () => {
  const response = await request(app)
    .post("/api/v1/auth/logout")
    .send({ refreshToken: "x".repeat(48) });

  assert.equal(response.status, 401);
});

test("09 - Dispatcher cannot create an administrative-only resource", async () => {
  const response = await request(app)
    .post("/api/v1/db/documents")
    .set("Authorization", `Bearer ${accessToken}`)
    .send({
      title: "Unauthorized document",
      documentType: "test",
      visibilityRoles: ["admin"]
    });

  assert.equal(response.status, 403);
  assert.equal(response.body.error.code, "FORBIDDEN");
});

test("10 - Invalid bearer tokens are rejected", async () => {
  const response = await request(app)
    .get("/api/v1/auth/me")
    .set("Authorization", "Bearer invalid.token.value");

  assert.equal(response.status, 401);
});

test("11 - Client-supplied tenant headers cannot override authenticated tenant", async () => {
  const response = await request(app)
    .get("/api/v1/db/tenant-context")
    .set("Authorization", `Bearer ${accessToken}`)
    .set("X-Tenant-ID", crypto.randomUUID())
    .set("X-User-Role", "admin");

  assert.equal(response.status, 200);
  assert.equal(response.body.data.tenant.id, tenant.id);
  assert.equal(response.body.data.role, "dispatcher");
});

test("12 - Legacy in-memory API is disabled by default", async () => {
  if (process.env.AUTH_ALLOW_LEGACY_API === "true") {
    return;
  }

  const response = await request(app)
    .get("/api/v1/shipments")
    .set("Authorization", `Bearer ${accessToken}`);

  assert.equal(response.status, 503);
  assert.equal(response.body.error.code, "LEGACY_API_DISABLED");
});

test("13 - Access token is invalidated when user role changes", async () => {
  await adminPool.query(
    "UPDATE users SET role = 'customer' WHERE id = $1 AND tenant_id = $2",
    [user.id, tenant.id]
  );

  try {
    const response = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${accessToken}`);

    assert.equal(response.status, 401);
  } finally {
    await adminPool.query(
      "UPDATE users SET role = 'dispatcher' WHERE id = $1 AND tenant_id = $2",
      [user.id, tenant.id]
    );
  }
});

test("14 - Access token is invalidated after token version changes", async () => {
  const login = await request(app)
    .post("/api/v1/auth/login")
    .send({
      tenantSlug: tenant.slug,
      email: user.email,
      password
    });

  assert.equal(login.status, 200);

  const token = login.body.data.accessToken;

  await adminPool.query(
    "UPDATE users SET token_version = token_version + 1 WHERE id = $1 AND tenant_id = $2",
    [user.id, tenant.id]
  );

  try {
    const response = await request(app)
      .get("/api/v1/auth/me")
      .set("Authorization", `Bearer ${token}`);

    assert.equal(response.status, 401);
  } finally {
    await adminPool.query(
      "UPDATE users SET token_version = token_version - 1 WHERE id = $1 AND tenant_id = $2",
      [user.id, tenant.id]
    );
  }
});
