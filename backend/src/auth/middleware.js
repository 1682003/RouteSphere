import { pool } from "../db/pool.js";
import { verifyAccessToken } from "./crypto.js";

const allowedRoles = new Set([
  "admin",
  "dispatcher",
  "driver",
  "customer",
  "warehouse"
]);

function unauthorized(res, message = "Authentication is required.") {
  return res.status(401).json({
    error: {
      code: "UNAUTHORIZED",
      message
    }
  });
}

export async function authenticate(req, res, next) {
  const authorization = req.get("authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return unauthorized(res);
  }

  const token = authorization.slice(7).trim();

  if (!token) {
    return unauthorized(res);
  }

  let client;

  try {
    const claims = verifyAccessToken(token);

    if (
      typeof claims.sub !== "string" ||
      typeof claims.tenantId !== "string" ||
      !allowedRoles.has(claims.role) ||
      !Number.isInteger(claims.tokenVersion)
    ) {
      return unauthorized(res, "Invalid access token.");
    }

    client = await pool.connect();

    await client.query("BEGIN");

    await client.query(
      "SELECT set_config('app.tenant_id', $1, true)",
      [claims.tenantId]
    );

    const result = await client.query(`
      SELECT
        id,
        tenant_id,
        email,
        display_name,
        role,
        token_version,
        is_active
      FROM users
      WHERE id = $1
        AND tenant_id = $2
      LIMIT 1
    `, [claims.sub, claims.tenantId]);

    await client.query("COMMIT");

    if (!result.rowCount) {
      return unauthorized(res, "Invalid access token.");
    }

    const user = result.rows[0];

    if (
      !user.is_active ||
      user.token_version !== claims.tokenVersion ||
      user.role !== claims.role
    ) {
      return unauthorized(res, "Access token is no longer valid.");
    }

    req.auth = {
      userId: user.id,
      tenantId: user.tenant_id,
      email: user.email,
      displayName: user.display_name,
      role: user.role
    };

    return next();
  } catch {
    if (client) {
      await client.query("ROLLBACK").catch(() => {});
    }

    return unauthorized(res, "Invalid or expired access token.");
  } finally {
    client?.release();
  }
}

export function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.auth) {
      return unauthorized(res);
    }

    if (!roles.includes(req.auth.role)) {
      return res.status(403).json({
        error: {
          code: "FORBIDDEN",
          message: "You do not have permission to perform this action."
        }
      });
    }

    return next();
  };
}

export function authorizeDatabaseRequest(req, res, next) {
  const method = req.method.toUpperCase();
  const path = req.path;
  const role = req.auth?.role;

  if (!role) {
    return unauthorized(res);
  }

  const allowedReadRoles = [
    "admin",
    "dispatcher",
    "driver",
    "customer",
    "warehouse"
  ];

  if (method === "GET") {
    if (path === "/tenant-context") {
      return next();
    }

    if (
      path === "/shipments" ||
      /^\/shipments\/[^/]+$/.test(path) ||
      /^\/shipments\/[^/]+\/(stops|tracking|delivery-proofs)$/.test(path) ||
      path === "/fleet" ||
      path === "/drivers" ||
      path.startsWith("/routes") ||
      path === "/maintenance" ||
      path === "/documents"
    ) {
      return requireRoles(...allowedReadRoles)(req, res, next);
    }

    return res.status(403).json({
      error: {
        code: "FORBIDDEN",
        message: "This resource is not available to your role."
      }
    });
  }

  if (method === "POST") {
    if (path === "/shipments") {
      return requireRoles("admin", "dispatcher")(req, res, next);
    }

    if (path === "/retrieval/search") {
      return requireRoles(...allowedReadRoles)(req, res, next);
    }

    if (path === "/documents") {
      // Admin-only documents must only be created by administrators.
      // This check runs before the database route is reached.
      const visibilityRoles = req.body?.visibilityRoles;

      const adminOnly =
        Array.isArray(visibilityRoles) &&
        visibilityRoles.length === 1 &&
        visibilityRoles[0] === "admin";

      if (adminOnly) {
        return requireRoles("admin")(req, res, next);
      }

      return requireRoles("admin", "dispatcher", "warehouse")(req, res, next);
    }

    if (/^\/documents\/[^/]+\/(chunks|ingest|reindex)$/.test(path)) {
      return requireRoles("admin", "dispatcher", "warehouse")(req, res, next);
    }

    if (
      /^\/shipments\/[^/]+\/tracking$/.test(path) ||
      /^\/shipments\/[^/]+\/delivery-proofs$/.test(path)
    ) {
      return requireRoles("admin", "dispatcher", "driver")(req, res, next);
    }
  }

  if (method === "PATCH") {
    if (/^\/shipments\/[^/]+\/status$/.test(path)) {
      return requireRoles("admin", "dispatcher")(req, res, next);
    }

    if (/^\/documents\/[^/]+\/status$/.test(path)) {
      return requireRoles("admin", "dispatcher", "warehouse")(req, res, next);
    }
  }

  return res.status(403).json({
    error: {
      code: "FORBIDDEN",
      message: "You do not have permission to perform this operation."
    }
  });
}

export function requireDevelopmentLegacyContext(req, res, next) {
  return authenticate(req, res, next);
}

