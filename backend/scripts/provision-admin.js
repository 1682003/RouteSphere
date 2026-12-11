import readline from "node:readline/promises";
import { stdin, stdout } from "node:process";
import pg from "pg";
import { hashPassword } from "../src/auth/crypto.js";

const { Pool } = pg;

if (!process.env.DATABASE_ADMIN_URL) {
  throw new Error("DATABASE_ADMIN_URL is required.");
}

const adminPool = new Pool({
  connectionString: process.env.DATABASE_ADMIN_URL,
  max: 1,
  application_name: "routesphere-admin-provisioning"
});

const rl = readline.createInterface({
  input: stdin,
  output: stdout
});

function readHiddenPassword(prompt) {
  return new Promise((resolve, reject) => {
    if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
      reject(new Error("Secure interactive terminal input is required."));
      return;
    }

    stdout.write(prompt);

    let value = "";

    const cleanup = () => {
      stdin.removeListener("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      stdout.write("\n");
    };

    const onData = (chunk) => {
      for (const character of chunk.toString()) {
        if (character === "\u0003") {
          cleanup();
          reject(new Error("Provisioning cancelled."));
          return;
        }

        if (character === "\r" || character === "\n") {
          cleanup();
          resolve(value);
          return;
        }

        if (character === "\u0008" || character === "\u007f") {
          value = value.slice(0, -1);
          continue;
        }

        if (character >= " ") {
          value += character;
        }
      }
    };

    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    stdin.on("data", onData);
  });
}

async function main() {
  const tenantSlug = (await rl.question("Tenant slug: ")).trim();
  const email = (await rl.question("Administrator email: ")).trim().toLowerCase();
  const displayName = (await rl.question("Administrator display name: ")).trim();

  rl.close();

  const password = await readHiddenPassword(
    "New password (minimum 12 characters): "
  );

  if (
    !tenantSlug ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    displayName.length < 2 ||
    password.length < 12 ||
    password.length > 128
  ) {
    throw new Error("Invalid administrator provisioning input.");
  }

  const passwordHash = await hashPassword(password);
  const client = await adminPool.connect();

  try {
    await client.query("BEGIN");

    const identity = await client.query(`
      SELECT current_user AS database_user,
             r.rolsuper AS is_superuser
      FROM pg_roles r
      WHERE r.rolname = current_user
    `);

    if (
      identity.rows[0]?.database_user !== "routesphere_app" ||
      identity.rows[0]?.is_superuser !== true
    ) {
      throw new Error("Provisioning requires the designated administrative database role.");
    }

    const tenant = await client.query(
      "SELECT id FROM tenants WHERE slug = $1 AND status = 'active' FOR UPDATE",
      [tenantSlug]
    );

    if (!tenant.rowCount) {
      throw new Error("Active tenant was not found.");
    }

    const tenantId = tenant.rows[0].id;

    const existing = await client.query(`
      SELECT id
      FROM users
      WHERE tenant_id = $1
        AND lower(email) = lower($2)
      FOR UPDATE
    `, [tenantId, email]);

    let userId;

    if (existing.rowCount) {
      userId = existing.rows[0].id;

      await client.query(`
        UPDATE users
        SET password_hash = $3,
            display_name = $4,
            role = 'admin',
            is_active = TRUE,
            token_version = token_version + 1,
            password_changed_at = NOW(),
            updated_at = NOW()
        WHERE tenant_id = $1 AND id = $2
      `, [tenantId, userId, passwordHash, displayName]);

      await client.query(`
        UPDATE refresh_tokens
        SET revoked_at = COALESCE(revoked_at, NOW())
        WHERE tenant_id = $1 AND user_id = $2
      `, [tenantId, userId]);
    } else {
      const inserted = await client.query(`
        INSERT INTO users (
          tenant_id,
          email,
          display_name,
          role,
          password_hash,
          password_changed_at
        )
        VALUES ($1, $2, $3, 'admin', $4, NOW())
        RETURNING id
      `, [tenantId, email, displayName, passwordHash]);

      userId = inserted.rows[0].id;
    }

    await client.query("COMMIT");

    console.log("Administrator provisioned successfully.");
    console.log("Tenant:", tenantSlug);
    console.log("User ID:", userId);
    console.log("Password was not displayed.");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

try {
  await main();
} catch (error) {
  console.error("Administrator provisioning failed:", error.message);
  process.exitCode = 1;
} finally {
  rl.close();
  await adminPool.end();
}