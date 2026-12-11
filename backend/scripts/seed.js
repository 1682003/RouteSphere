import { pool } from "../src/db/pool.js";
import { withTenantTransaction } from "../src/db/tenantTransaction.js";

const tenantId =
  process.env.DEFAULT_TENANT_ID ||
  "11111111-1111-4111-8111-111111111111";

const context = {
  tenantId,
  role: "admin"
};

async function seed() {
  await withTenantTransaction(context, async (client) => {
    await client.query(`
      INSERT INTO drivers
        (tenant_id, name, phone, status)
      VALUES
        ($1, 'Rahul Sharma', '9000000001', 'Available'),
        ($1, 'Amit Verma', '9000000002', 'Available'),
        ($1, 'Suresh Patel', '9000000003', 'Available')
      ON CONFLICT (tenant_id, phone) DO NOTHING
    `, [tenantId]);

    await client.query(`
      INSERT INTO vehicles
        (tenant_id, registration, vehicle_type, capacity_kg, status)
      VALUES
        ($1, 'MP09 AB 2841', 'Truck', 5000, 'Active'),
        ($1, 'MP09 CD 1920', 'Van', 1500, 'Active'),
        ($1, 'MP09 EF 7831', 'Truck', 4000, 'Maintenance')
      ON CONFLICT (tenant_id, registration) DO NOTHING
    `, [tenantId]);

    await client.query(`
      INSERT INTO shipments
        (tenant_id, shipment_number, customer_name, origin, destination, status, priority)
      VALUES
        ($1, 'RS-10482', 'Acme Industries', 'Indore', 'Bhopal', 'In Transit', 'High'),
        ($1, 'RS-10483', 'Northstar Retail', 'Mumbai', 'Indore', 'Picked Up', 'Normal'),
        ($1, 'RS-10484', 'FreshMart', 'Dewas', 'Ujjain', 'Delivered', 'Normal')
      ON CONFLICT (tenant_id, shipment_number) DO NOTHING
    `, [tenantId]);

    const shipment = await client.query(
      `SELECT id FROM shipments
       WHERE tenant_id = $1 AND shipment_number = 'RS-10482'`,
      [tenantId]
    );

    await client.query(`
      INSERT INTO routes
        (tenant_id, shipment_id, route_name, distance_km,
         estimated_duration_minutes, route_metadata)
      SELECT
        $1, $2, 'Indore to Bhopal',
        195, 240, '{"stops":["Dewas","Sehore"]}'::jsonb
      WHERE NOT EXISTS (
        SELECT 1
        FROM routes existing
        WHERE existing.tenant_id = $1
          AND existing.shipment_id = $2
          AND existing.route_name = 'Indore to Bhopal'
      )
    `, [tenantId, shipment.rows[0].id]);
  });

  console.log("Demo database records seeded.");
}

try {
  await seed();
} catch (error) {
  console.error("Database seed failed:", error.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}

