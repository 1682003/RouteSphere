import crypto from "node:crypto";
import pg from "pg";
import request from "supertest";

import { hashPassword } from "../../src/auth/crypto.js";

const { Pool } = pg;

const connectionString = process.env.DATABASE_ADMIN_URL;

if (!connectionString) {
  throw new Error("DATABASE_ADMIN_URL is required for integration tests.");
}

export const adminPool = new Pool({
  connectionString,
  max: 3,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 5000
});

export async function createTestTenant(app, options = {}) {
  const suffix = crypto.randomUUID();

  const tenantName = options.name || `RouteSphere Test ${suffix}`;
  const tenantSlug = options.slug || `rs-test-${suffix}`;

  const tenantResult = await adminPool.query(`
    INSERT INTO tenants (name, slug, status)
    VALUES ($1, $2, 'active')
    RETURNING id, name, slug
  `, [tenantName, tenantSlug]);

  const tenant = tenantResult.rows[0];

  const password = options.password || "RouteSphere-Test-Password-2026!";
  const users = {};

  try {
    for (const role of options.roles || ["admin"]) {
      const email = `${role}-${suffix}@example.test`;
      const passwordHash = await hashPassword(password);

      const result = await adminPool.query(`
        INSERT INTO users (
          tenant_id,
          email,
          display_name,
          role,
          password_hash,
          is_active,
          token_version
        )
        VALUES ($1, $2, $3, $4, $5, TRUE, 0)
        RETURNING id, tenant_id, email, role
      `, [
        tenant.id,
        email,
        `Test ${role}`,
        role,
        passwordHash
      ]);

      const user = result.rows[0];

      const login = await request(app)
        .post("/api/v1/auth/login")
        .send({
          tenantSlug: tenant.slug,
          email,
          password
        });

      if (login.status !== 200) {
        throw new Error(
          `Test login failed for ${role}: HTTP ${login.status} ${login.body?.error?.code || ""}`
        );
      }

      users[role] = {
        ...user,
        password,
        accessToken: login.body.data.accessToken,
        refreshToken: login.body.data.refreshToken,
        headers: {
          Authorization: `Bearer ${login.body.data.accessToken}`
        }
      };
    }

    return {
      tenant,
      users,
      password
    };
  } catch (error) {
    await adminPool.query(
      "DELETE FROM tenants WHERE id = $1",
      [tenant.id]
    ).catch(() => {});

    throw error;
  }
}

export async function deleteTestTenant(tenantId) {
  if (!tenantId) return;

  await adminPool.query(
    "DELETE FROM tenants WHERE id = $1",
    [tenantId]
  );
}
