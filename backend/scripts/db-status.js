import { checkDatabase, pool } from "../src/db/pool.js";

try {
  const status = await checkDatabase();

  console.log(JSON.stringify({
    database: status.database,
    postgresVersion: status.version,
    pgvectorEnabled: status.pgvector_enabled
  }, null, 2));

  if (!status.pgvector_enabled) {
    throw new Error("pgvector extension is not enabled.");
  }

  const identity = await pool.query(`
    SELECT
      current_user AS database_user,
      r.rolsuper AS is_superuser,
      r.rolbypassrls AS bypasses_rls
    FROM pg_roles r
    WHERE r.rolname = current_user
  `);

  console.log("\nApplication database identity:");
  console.log(identity.rows[0]);

  const tables = await pool.query(`
    SELECT tablename
    FROM pg_tables
    WHERE schemaname = 'public'
    ORDER BY tablename
  `);

  console.log("\nDatabase tables:");

  for (const row of tables.rows) {
    console.log(`- ${row.tablename}`);
  }

  console.log("\nDatabase status verification passed.");
} catch (error) {
  console.error("Database status verification failed:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}