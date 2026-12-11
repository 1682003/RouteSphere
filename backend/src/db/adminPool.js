import pg from "pg";

const { Pool } = pg;

const connectionString = process.env.DATABASE_ADMIN_URL;

if (!connectionString) {
  throw new Error("DATABASE_ADMIN_URL is required for administrative operations.");
}

export const adminPool = new Pool({
  connectionString,
  max: 3,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 5000
});
