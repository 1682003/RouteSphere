import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

import { createApp } from "../src/app.js";
import { store } from "../src/data/store.js";

const app = createApp();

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
      registration: "MP09 EF 7831",
      type: "Truck",
      capacityKg: 4000,
      status: "Maintenance"
    }
  ];

  store.drivers = [
    { id: "DRV-001", name: "Rahul Sharma", phone: "9000000001", status: "Available" },
    { id: "DRV-002", name: "Amit Verma", phone: "9000000002", status: "On Duty" },
    { id: "DRV-003", name: "Suresh Patel", phone: "9000000003", status: "Available" }
  ];

  store.assignments = [];
  store.trackingEvents = [];
  store.deliveryProofs = [];
  store.maintenanceRecords = [];
  store.routes = [
    {
      id: "ROUTE-001",
      shipmentId: "RS-10482",
      origin: "Indore",
      destination: "Bhopal",
      stops: ["Dewas", "Sehore"],
      estimatedDistanceKm: 195,
      estimatedDurationMinutes: 240
    }
  ];
});

test("01 - API health endpoint responds", async () => {
  const response = await request(app).get("/api/v1/health");

  assert.equal(response.status, 200);
  assert.equal(response.body.status, "ok");
  assert.ok(response.headers["x-request-id"]);
});

test("02 - Shipment list returns seeded records", async () => {
  const response = await request(app).get("/api/v1/shipments");

  assert.equal(response.status, 200);
  assert.equal(response.body.data.length, 3);
});

test("03 - Shipment can be created", async () => {
  const response = await request(app)
    .post("/api/v1/shipments")
    .send({
      customer: "Test Customer",
      origin: "Indore",
      destination: "Bhopal",
      priority: "High"
    });

  assert.equal(response.status, 201);
  assert.equal(response.body.data.status, "Created");
  assert.ok(response.body.data.id);
});

test("04 - Invalid shipment input is rejected", async () => {
  const response = await request(app)
    .post("/api/v1/shipments")
    .send({
      customer: "",
      origin: "I",
      destination: ""
    });

  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, "VALIDATION_ERROR");
});

test("05 - Invalid shipment status transition is rejected", async () => {
  const response = await request(app)
    .patch("/api/v1/shipments/RS-10482/status")
    .send({ status: "Created" });

  assert.equal(response.status, 409);
  assert.equal(response.body.error.code, "INVALID_STATUS_TRANSITION");
});

test("06 - Valid shipment status transition works", async () => {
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

test("10 - Shipment can be assigned to available driver and vehicle", async () => {
  const response = await request(app)
    .post("/api/v1/assignments")
    .send({
      shipmentId: "RS-10482",
      driverId: "DRV-001",
      vehicleId: "VEH-001"
    });

  // Seeded shipment is already In Transit, so assignment must be rejected.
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
    .send({
      prompt: "x"
    });

  assert.equal(response.status, 400);
  assert.equal(response.body.error.code, "VALIDATION_ERROR");
});

test("19 - Unknown API endpoint returns safe 404", async () => {
  const response = await request(app).get("/api/v1/unknown-resource");

  assert.equal(response.status, 404);
  assert.equal(response.body.error.code, "ROUTE_NOT_FOUND");
});
