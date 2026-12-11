import pg from "pg";

const { Pool } = pg;

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required for PostgreSQL operations.");
}

export const pool = new Pool({
  connectionString,
  max: Number(process.env.DB_POOL_MAX || 10),
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 15000,
  application_name: "routesphere-backend"
});

pool.on("error", () => {
  console.error(JSON.stringify({
    event: "postgres_pool_error"
  }));
});

export async function checkDatabase() {
  const result = await pool.query(`
    SELECT
      current_database() AS database,
      current_setting('server_version') AS version,
      EXISTS (
        SELECT 1 FROM pg_extension WHERE extname = 'vector'
      ) AS pgvector_enabled
  `);

  return result.rows[0];
}

export async function closeDatabase() {
  await pool.end();
}
