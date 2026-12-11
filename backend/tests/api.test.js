import test, { before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import { createApp } from "../src/app.js";
import { store } from "../src/data/store.js";

import {
  adminPool,
  createTestTenant,
  deleteTestTenant
} from "./helpers/authTestUtils.js";

const app = createApp();

let fixture;
let aiHeaders;

before(async () => {
  fixture = await createTestTenant(app, {
    roles: ["dispatcher"]
  });

  aiHeaders = fixture.users.dispatcher.headers;
});

after(async () => {
  await deleteTestTenant(fixture?.tenant.id);
  await adminPool.end();
});

beforeEach(() => {
  store.shipments = [
    {
      id: "RS-10482",
      customer: "Acme Industries",
      origin: "Indore",
      destination: "Bhopal",
      status: "In Transit",
      priority: "High",
      driverId: "DRV-001",
      vehicleId: "VEH-001",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: "RS-10483",
      customer: "Northstar Retail",
      origin: "Mumbai",
      destination: "Indore",
      status: "Picked Up",
      priority: "Normal",
      driverId: "DRV-002",
      vehicleId: "VEH-002",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    },
    {
      id: "RS-10484",
      customer: "FreshMart",
      origin: "Dewas",
      destination: "Ujjain",
      status: "Delivered",
      priority: "Normal",
      driverId: "DRV-003",
      vehicleId: "VEH-003",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    }
  ];

  store.vehicles = [
    {
      id: "VEH-001",
      registration: "MP09 AB 2841",
      type: "Truck",
      capacityKg: 5000,
      status: "Active"
    },
    {
      id: "VEH-002",
      registration: "MP09 CD 1920",
      type: "Van",
      capacityKg: 1500,
      status: "Active"
    },
    {
      id: "VEH-003",
      registration: "MP09 EF 3872",
      type: "Truck",
      capacityKg: 3500,
      status: "Active"
    }
  ];

  store.drivers = [
    {
      id: "DRV-001",
      name: "Rajesh Kumar",
      licenseNumber: "MP092021001",
      status: "Available"
    },
    {
      id: "DRV-002",
      name: "Amit Sharma",
      licenseNumber: "MP092021002",
      status: "Available"
    },
    {
      id: "DRV-003",
      name: "Suresh Patel",
      licenseNumber: "MP092021003",
      status: "Available"
    }
  ];

  store.trackingEvents = [];
  store.deliveryProofs = [];
  store.maintenanceRecords = [];
});

test("01 - Dashboard statistics are returned", async () => {
  const response = await request(app).get("/api/v1/dashboard");

  assert.equal(response.status, 200);
  assert.ok(response.body.data);
});

test("02 - Shipments can be listed", async () => {
  const response = await request(app).get("/api/v1/shipments");

  assert.equal(response.status, 200);
  assert.equal(response.body.pagination.total, 3);
});

test("03 - Shipment can be retrieved by ID", async () => {
  const response = await request(app)
    .get("/api/v1/shipments/RS-10482");

  assert.equal(response.status, 200);
  assert.equal(response.body.data.id, "RS-10482");
});

test("04 - Unknown shipment returns 404", async () => {
  const response = await request(app)
    .get("/api/v1/shipments/UNKNOWN");

  assert.equal(response.status, 404);
});

test("05 - Shipment can be created", async () => {
  const response = await request(app)
    .post("/api/v1/shipments")
    .send({
      customer: "Test Customer",
      origin: "Indore",
      destination: "Pune",
      priority: "High"
    });

  assert.equal(response.status, 201);
  assert.ok(response.body.data.id);
});

test("06 - Shipment status can be updated", async () => {
  const response = await request(app)
    .patch("/api/v1/shipments/RS-10482/status")
    .send({ status: "Delayed" });

  assert.equal(response.status, 200);
  assert.equal(response.body.data.status, "Delayed");
});

test("07 - Fleet vehicles can be listed", async () => {
  const response = await request(app).get("/api/v1/fleet");

  assert.equal(response.status, 200);
  assert.equal(response.body.total, 3);
});

test("08 - Duplicate vehicle registration is rejected", async () => {
  const response = await request(app)
    .post("/api/v1/fleet")
    .send({
      registration: "MP09 AB 2841",
      type: "Truck",
      capacityKg: 4000
    });

  assert.equal(response.status, 409);
  assert.equal(response.body.error.code, "DUPLICATE_VEHICLE");
});

test("09 - Drivers can be listed", async () => {
  const response = await request(app).get("/api/v1/drivers");

  assert.equal(response.status, 200);
  assert.equal(response.body.total, 3);
});

test("10 - Shipment assignment validates shipment state", async () => {
  const response = await request(app)
    .post("/api/v1/assignments")
    .send({
      shipmentId: "RS-10482",
      driverId: "DRV-001",
      vehicleId: "VEH-001"
    });

  assert.equal(response.status, 409);
  assert.equal(response.body.error.code, "SHIPMENT_NOT_ASSIGNABLE");
});

test("11 - Tracking coordinates are validated", async () => {
  const response = await request(app)
    .post("/api/v1/tracking-events")
    .send({
      shipmentId: "RS-10482",
      latitude: 200,
      longitude: 77
    });

  assert.equal(response.status, 400);
});

test("12 - Valid GPS event is accepted", async () => {
  const response = await request(app)
    .post("/api/v1/tracking-events")
    .send({
      shipmentId: "RS-10482",
      latitude: 22.7196,
      longitude: 75.8577
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.data.latitude, 22.7196);
});

test("13 - Tracking history can be retrieved", async () => {
  await request(app)
    .post("/api/v1/tracking-events")
    .send({
      shipmentId: "RS-10482",
      latitude: 22.7196,
      longitude: 75.8577
    });

  const response = await request(app)
    .get("/api/v1/shipments/RS-10482/tracking");

  assert.equal(response.status, 200);
  assert.equal(response.body.total, 1);
});

test("14 - Delivery proof requires delivered shipment", async () => {
  const response = await request(app)
    .post("/api/v1/delivery-proofs")
    .send({
      shipmentId: "RS-10482",
      recipientName: "Test Receiver",
      proofType: "SIGNATURE",
      reference: "signature-reference-001"
    });

  assert.equal(response.status, 409);
  assert.equal(response.body.error.code, "SHIPMENT_NOT_DELIVERED");
});

test("15 - Delivery proof can be submitted for delivered shipment", async () => {
  const response = await request(app)
    .post("/api/v1/delivery-proofs")
    .send({
      shipmentId: "RS-10484",
      recipientName: "Test Receiver",
      proofType: "SIGNATURE",
      reference: "signature-reference-002"
    });

  assert.equal(response.status, 201);
});

test("16 - Maintenance record can be created", async () => {
  const response = await request(app)
    .post("/api/v1/maintenance")
    .send({
      vehicleId: "VEH-001",
      description: "Scheduled engine inspection",
      scheduledDate: "2027-01-10T09:00:00.000Z",
      status: "Scheduled"
    });

  assert.equal(response.status, 201);
});

test("17 - AI assistant endpoint returns versioned response", async () => {
  const response = await request(app)
    .post("/api/v1/ai/assistant")
    .set(aiHeaders)
    .send({
      prompt: "Which shipments are delayed?"
    });

  assert.equal(response.status, 200);
  assert.ok(response.body.data.answer);
  assert.equal(response.body.data.promptVersion, "logistics-assistant-v1");
  assert.equal(response.body.metadata.apiVersion, "v1");
});

test("18 - Invalid AI prompt is rejected", async () => {
  const response = await request(app)
    .post("/api/v1/ai/assistant")
    .set(aiHeaders)
    .send({
      prompt: "x"
    });

  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, "VALIDATION_ERROR");
});

test("19 - Unknown API endpoint returns safe 404", async () => {
  const response = await request(app)
    .get("/api/v1/unknown-resource");

  assert.equal(response.status, 404);
  assert.equal(response.body.error.code, "ROUTE_NOT_FOUND");
});


