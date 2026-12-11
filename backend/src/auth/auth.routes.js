import { Router } from "express";
import { z } from "zod";
import crypto from "node:crypto";

import { pool } from "../db/pool.js";

import {
  verifyPassword,
  createAccessToken,
  createRefreshToken,
  hashRefreshToken,
  refreshExpiry
} from "./crypto.js";

import { authenticate } from "./middleware.js";

const router = Router();

const loginSchema = z.object({
  tenantSlug: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(255),
  password: z.string().min(1).max(128)
});

const refreshSchema = z.object({
  refreshToken: z.string().min(40).max(200)
});

const logoutSchema = z.object({
  refreshToken: z.string().min(40).max(200)
});

function safeError(res, status, code, message) {
  return res.status(status).json({
    error: { code, message }
  });
}

async function createSession(client, user, familyId = crypto.randomUUID()) {
  const refreshToken = createRefreshToken();

  await client.query(`
    INSERT INTO refresh_tokens (
      tenant_id,
      user_id,
      family_id,
      token_hash,
      expires_at
    )
    VALUES ($1, $2, $3, $4, $5)
  `, [
    user.tenant_id,
    user.id,
    familyId,
    hashRefreshToken(refreshToken),
    refreshExpiry()
  ]);

  return {
    accessToken: createAccessToken(user),
    refreshToken,
    tokenType: "Bearer",
    expiresIn: Number(process.env.JWT_ACCESS_TTL_SECONDS || 600)
  };
}

// LOGIN
router.post("/login", async (req, res, next) => {
  const parsed = loginSchema.safeParse(req.body);

  if (!parsed.success) {
    return safeError(res, 400, "VALIDATION_ERROR", "Invalid login request.");
  }

  const { tenantSlug, email, password } = parsed.data;

  let client;

  try {
    client = await pool.connect();

    await client.query("BEGIN");

    // Tenant table is not protected by RLS.
    const tenantResult = await client.query(`
      SELECT id, slug
      FROM tenants
      WHERE slug = $1
        AND status = 'active'
      LIMIT 1
    `, [tenantSlug]);

    if (!tenantResult.rowCount) {
      await client.query("ROLLBACK");

      return safeError(
        res,
        401,
        "INVALID_CREDENTIALS",
        "Invalid email or password."
      );
    }

    const tenant = tenantResult.rows[0];

    // Establish tenant context before querying the protected users table.
    await client.query(
      "SELECT set_config('app.tenant_id', $1, true)",
      [tenant.id]
    );

    const result = await client.query(`
      SELECT
        id,
        tenant_id,
        email,
        display_name,
        role,
        password_hash,
        token_version,
        is_active
      FROM users
      WHERE tenant_id = $1
        AND lower(email) = lower($2)
      LIMIT 1
      FOR UPDATE
    `, [tenant.id, email]);

    if (!result.rowCount) {
      await client.query("ROLLBACK");

      return safeError(
        res,
        401,
        "INVALID_CREDENTIALS",
        "Invalid email or password."
      );
    }

    const user = result.rows[0];

    const valid = await verifyPassword(password, user.password_hash);

    if (!valid || !user.is_active) {
      await client.query("ROLLBACK");

      return safeError(
        res,
        401,
        "INVALID_CREDENTIALS",
        "Invalid email or password."
      );
    }

    const session = await createSession(client, user);

    await client.query("COMMIT");

    delete user.password_hash;
    delete user.token_version;
    delete user.is_active;

    return res.json({
      data: {
        user,
        ...session
      },
      requestId: req.requestId
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => {});
    }

    return next(error);
  } finally {
    client?.release();
  }
});

// REFRESH TOKEN ROTATION
router.post("/refresh", async (req, res, next) => {
  const parsed = refreshSchema.safeParse(req.body);

  if (!parsed.success) {
    return safeError(res, 400, "VALIDATION_ERROR", "Invalid refresh request.");
  }

  const oldHash = hashRefreshToken(parsed.data.refreshToken);

  let client;

  try {
    client = await pool.connect();

    await client.query("BEGIN");

    const tokenResult = await client.query(`
      SELECT *
      FROM refresh_tokens
      WHERE token_hash = $1
      FOR UPDATE
    `, [oldHash]);

    if (!tokenResult.rowCount) {
      await client.query("ROLLBACK");

      return safeError(
        res,
        401,
        "INVALID_REFRESH_TOKEN",
        "Refresh token is invalid."
      );
    }

    const oldToken = tokenResult.rows[0];

    // Replaying an already revoked token is a security event.
    if (oldToken.revoked_at) {
      await client.query(`
        UPDATE refresh_tokens
        SET revoked_at = COALESCE(revoked_at, NOW())
        WHERE family_id = $1
      `, [oldToken.family_id]);

      await client.query("COMMIT");

      return safeError(
        res,
        401,
        "REFRESH_TOKEN_REUSE",
        "Refresh token reuse detected. The session family has been revoked."
      );
    }

    if (new Date(oldToken.expires_at).getTime() <= Date.now()) {
      await client.query(`
        UPDATE refresh_tokens
        SET revoked_at = NOW()
        WHERE id = $1
      `, [oldToken.id]);

      await client.query("COMMIT");

      return safeError(
        res,
        401,
        "REFRESH_TOKEN_EXPIRED",
        "Refresh token has expired."
      );
    }

    // Establish tenant context before querying users.
    await client.query(
      "SELECT set_config('app.tenant_id', $1, true)",
      [oldToken.tenant_id]
    );

    const userResult = await client.query(`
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
      FOR UPDATE
    `, [oldToken.user_id, oldToken.tenant_id]);

    if (!userResult.rowCount || !userResult.rows[0].is_active) {
      await client.query(`
        UPDATE refresh_tokens
        SET revoked_at = NOW()
        WHERE family_id = $1
      `, [oldToken.family_id]);

      await client.query("COMMIT");

      return safeError(
        res,
        401,
        "INVALID_REFRESH_TOKEN",
        "Refresh token is invalid."
      );
    }

    const user = userResult.rows[0];

    const newRefreshToken = createRefreshToken();

    const inserted = await client.query(`
      INSERT INTO refresh_tokens (
        tenant_id,
        user_id,
        family_id,
        token_hash,
        expires_at
      )
      VALUES ($1, $2, $3, $4, $5)
      RETURNING id
    `, [
      user.tenant_id,
      user.id,
      oldToken.family_id,
      hashRefreshToken(newRefreshToken),
      refreshExpiry()
    ]);

    await client.query(`
      UPDATE refresh_tokens
      SET revoked_at = NOW(),
          last_used_at = NOW(),
          replaced_by = $2
      WHERE id = $1
    `, [oldToken.id, inserted.rows[0].id]);

    await client.query("COMMIT");

    return res.json({
      data: {
        accessToken: createAccessToken(user),
        refreshToken: newRefreshToken,
        tokenType: "Bearer",
        expiresIn: Number(process.env.JWT_ACCESS_TTL_SECONDS || 600)
      },
      requestId: req.requestId
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => {});
    }

    return next(error);
  } finally {
    client?.release();
  }
});

// LOGOUT
router.post("/logout", authenticate, async (req, res, next) => {
  const parsed = logoutSchema.safeParse(req.body);

  if (!parsed.success) {
    return safeError(res, 400, "VALIDATION_ERROR", "Invalid logout request.");
  }

  try {
    const result = await pool.query(`
      UPDATE refresh_tokens
      SET revoked_at = COALESCE(revoked_at, NOW())
      WHERE token_hash = $1
        AND user_id = $2
        AND tenant_id = $3
      RETURNING id
    `, [
      hashRefreshToken(parsed.data.refreshToken),
      req.auth.userId,
      req.auth.tenantId
    ]);

    return res.json({
      data: {
        loggedOut: true,
        revoked: result.rowCount > 0
      },
      requestId: req.requestId
    });
  } catch (error) {
    return next(error);
  }
});

// CURRENT USER
router.get("/me", authenticate, async (req, res) => {
  return res.json({
    data: {
      userId: req.auth.userId,
      tenantId: req.auth.tenantId,
      email: req.auth.email,
      displayName: req.auth.displayName,
      role: req.auth.role
    },
    requestId: req.requestId
  });
});

export default router;
