import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const { Pool } = pg;

if (!process.env.DATABASE_ADMIN_URL) {
  throw new Error("DATABASE_ADMIN_URL is required for database migrations.");
}

const adminPool = new Pool({
  connectionString: process.env.DATABASE_ADMIN_URL,
  max: 1,
  connectionTimeoutMillis: 15000,
  idleTimeoutMillis: 10000,
  application_name: "routesphere-migrations"
});

const currentDirectory = path.dirname(fileURLToPath(import.meta.url));

const migrationsDirectory = path.join(
  currentDirectory,
  "..",
  "src",
  "db",
  "migrations"
);

async function migrate() {
  let client;
  let transactionStarted = false;

  try {
    client = await adminPool.connect();

    const identity = await client.query(`
      SELECT
        current_user AS database_user,
        current_database() AS database_name,
        r.rolsuper AS is_superuser,
        r.rolbypassrls AS bypasses_rls
      FROM pg_roles r
      WHERE r.rolname = current_user
    `);

    console.log("Migration database identity:", identity.rows[0]);

    if (!identity.rows[0]) {
      throw new Error("Unable to identify migration database role.");
    }

    if (
      identity.rows[0].database_user !== "routesphere_app" ||
      identity.rows[0].is_superuser !== true
    ) {
      throw new Error("Migration requires the designated routesphere_app administrative role.");
    }

    await client.query("SELECT pg_advisory_lock(73190211)");

    try {
      await client.query("BEGIN");
      transactionStarted = true;

      await client.query(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
          migration_name TEXT PRIMARY KEY,
          applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        )
      `);

      const files = (await fs.readdir(migrationsDirectory))
        .filter((file) => file.endsWith(".sql"))
        .sort();

      for (const file of files) {
        const existing = await client.query(
          "SELECT 1 FROM schema_migrations WHERE migration_name = $1",
          [file]
        );

        if (existing.rowCount > 0) {
          console.log(`SKIP ${file}`);
          continue;
        }

        const sql = (await fs.readFile(
          path.join(migrationsDirectory, file),
          "utf8"
        )).replace(/^\uFEFF/, "");

        console.log(`APPLY ${file}`);

        await client.query(sql);

        await client.query(
          "INSERT INTO schema_migrations (migration_name) VALUES ($1)",
          [file]
        );
      }

      await client.query("COMMIT");
      transactionStarted = false;

      console.log("Database migrations completed.");
    } finally {
      await client.query("SELECT pg_advisory_unlock(73190211)");
    }
  } catch (error) {
    if (client && transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch {
        console.error("Migration rollback failed.");
      }
    }

    console.error("Database migration failed:", error.message, error.code ? `PostgreSQL code: ${error.code}` : "", error.detail || "", error.constraint || "");
    process.exitCode = 1;
  } finally {
    if (client) {
      client.release();
    }

    await adminPool.end();
  }
}

await migrate();
