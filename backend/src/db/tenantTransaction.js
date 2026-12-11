import { pool } from "./pool.js";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const ALLOWED_ROLES = new Set([
  "admin",
  "dispatcher",
  "driver",
  "customer",
  "warehouse"
]);

export function resolveTenantContext(req) {
  const tenantId =
    req.get("x-tenant-id") ||
    process.env.DEFAULT_TENANT_ID;

  const role =
    req.get("x-user-role") ||
    process.env.DEFAULT_USER_ROLE ||
    "admin";

  if (!tenantId || !UUID_PATTERN.test(tenantId)) {
    const error = new Error("A valid tenant context is required.");
    error.status = 400;
    error.code = "INVALID_TENANT_CONTEXT";
    throw error;
  }

  if (!ALLOWED_ROLES.has(role)) {
    const error = new Error("The supplied development role is invalid.");
    error.status = 400;
    error.code = "INVALID_ROLE_CONTEXT";
    throw error;
  }

  return { tenantId, role };
}

export async function withTenantTransaction(context, callback) {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    await client.query(
      "SELECT set_config('app.tenant_id', $1, true)",
      [context.tenantId]
    );

    await client.query(
      "SELECT set_config('app.user_role', $1, true)",
      [context.role]
    );

    const result = await callback(client);

    await client.query("COMMIT");

    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
