import { Router } from "express";
import { z } from "zod";
import { store, createId } from "../data/store.js";
import { validateBody } from "../middleware/validate.js";

const router = Router();

const shipmentSchema = z.object({
  customer: z.string().trim().min(2).max(100),
  origin: z.string().trim().min(2).max(100),
  destination: z.string().trim().min(2).max(100),
  priority: z.enum(["Low", "Normal", "High"]).default("Normal")
});

const statusSchema = z.object({
  status: z.enum([
    "Created",
    "Assigned",
    "Picked Up",
    "In Transit",
    "Delayed",
    "Delivered"
  ])
});

const assignmentSchema = z.object({
  shipmentId: z.string().min(3),
  driverId: z.string().min(3),
  vehicleId: z.string().min(3)
});

const trackingSchema = z.object({
  shipmentId: z.string().min(3),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  recordedAt: z.string().datetime().optional()
});

const proofSchema = z.object({
  shipmentId: z.string().min(3),
  recipientName: z.string().trim().min(2).max(100),
  proofType: z.enum(["SIGNATURE", "PHOTO", "OTP"]),
  reference: z.string().trim().min(3).max(300)
});

const maintenanceSchema = z.object({
  vehicleId: z.string().min(3),
  description: z.string().trim().min(5).max(500),
  scheduledDate: z.string().datetime(),
  status: z.enum(["Scheduled", "In Progress", "Completed"]).default("Scheduled")
});

const fleetSchema = z.object({
  registration: z.string().trim().min(4).max(30),
  type: z.enum(["Truck", "Van", "Pickup"]),
  capacityKg: z.number().positive().max(50000)
});

const driverSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z.string().regex(/^[0-9]{10,15}$/),
  status: z.enum(["Available", "On Duty", "Inactive"]).default("Available")
});

const allowedTransitions = {
  Created: ["Assigned"],
  Assigned: ["Picked Up"],
  "Picked Up": ["In Transit"],
  "In Transit": ["Delayed", "Delivered"],
  Delayed: ["In Transit", "Delivered"],
  Delivered: []
};

function fail(status, code, message) {
  const error = new Error(message);
  error.status = status;
  error.code = code;
  throw error;
}

function findShipment(id) {
  const shipment = store.shipments.find((item) => item.id === id);
  if (!shipment) fail(404, "SHIPMENT_NOT_FOUND", "Shipment was not found.");
  return shipment;
}

function findDriver(id) {
  const driver = store.drivers.find((item) => item.id === id);
  if (!driver) fail(404, "DRIVER_NOT_FOUND", "Driver was not found.");
  return driver;
}

function findVehicle(id) {
  const vehicle = store.vehicles.find((item) => item.id === id);
  if (!vehicle) fail(404, "VEHICLE_NOT_FOUND", "Vehicle was not found.");
  return vehicle;
}

// HEALTH
router.get("/health", (req, res) => {
  res.json({
    status: "ok",
    service: "routesphere-api",
    version: "1.0.0",
    requestId: req.requestId
  });
});


// DASHBOARD SUMMARY
router.get("/dashboard", (req, res) => {
  const shipments = store.shipments;
  const vehicles = store.vehicles;
  const drivers = store.drivers;

  const countByStatus = shipments.reduce((counts, shipment) => {
    counts[shipment.status] = (counts[shipment.status] || 0) + 1;
    return counts;
  }, {});

  res.json({
    data: {
      totalShipments: shipments.length,
      activeShipments: shipments.filter(
        (item) => !["Delivered", "Cancelled"].includes(item.status)
      ).length,
      deliveredShipments: shipments.filter(
        (item) => item.status === "Delivered"
      ).length,
      totalVehicles: vehicles.length,
      activeVehicles: vehicles.filter(
        (item) => item.status === "Active"
      ).length,
      totalDrivers: drivers.length,
      availableDrivers: drivers.filter(
        (item) => item.status === "Available"
      ).length,
      shipmentsByStatus: countByStatus,
      totalTrackingEvents: store.trackingEvents.length,
      pendingMaintenance: store.maintenanceRecords.filter(
        (item) => item.status !== "Completed"
      ).length
    },
    requestId: req.requestId
  });
});
// SHIPMENTS
router.get("/shipments", (req, res) => {
  const { status, q } = req.query;

  let results = [...store.shipments];

  if (status) {
    results = results.filter((item) => item.status === status);
  }

  if (q) {
    const search = String(q).toLowerCase();
    results = results.filter((item) =>
      [item.id, item.customer, item.origin, item.destination]
        .some((value) => value.toLowerCase().includes(search))
    );
  }

  res.json({
    data: results,
    pagination: {
      total: results.length,
      page: 1,
      limit: results.length
    },
    requestId: req.requestId
  });
});

router.post("/shipments", validateBody(shipmentSchema), (req, res) => {
  const shipment = {
    id: createId("RS"),
    ...req.validatedBody,
    status: "Created",
    driverId: null,
    vehicleId: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  store.shipments.push(shipment);

  res.status(201).json({
    data: shipment,
    requestId: req.requestId
  });
});

router.get("/shipments/:id", (req, res) => {
  res.json({
    data: findShipment(req.params.id),
    requestId: req.requestId
  });
});

router.patch(
  "/shipments/:id/status",
  validateBody(statusSchema),
  (req, res) => {
    const shipment = findShipment(req.params.id);
    const nextStatus = req.validatedBody.status;

    if (!allowedTransitions[shipment.status]?.includes(nextStatus)) {
      return fail(
        409,
        "INVALID_STATUS_TRANSITION",
        `Cannot transition shipment from ${shipment.status} to ${nextStatus}.`
      );
    }

    shipment.status = nextStatus;
    shipment.updatedAt = new Date().toISOString();

    res.json({
      data: shipment,
      requestId: req.requestId
    });
  }
);

// FLEET
router.get("/fleet", (req, res) => {
  res.json({
    data: store.vehicles,
    total: store.vehicles.length,
    requestId: req.requestId
  });
});

router.post("/fleet", validateBody(fleetSchema), (req, res) => {
  const registration = req.validatedBody.registration.toUpperCase();

  if (store.vehicles.some((item) => item.registration === registration)) {
    return fail(409, "DUPLICATE_VEHICLE", "Vehicle registration already exists.");
  }

  const vehicle = {
    id: createId("VEH"),
    ...req.validatedBody,
    registration,
    status: "Active"
  };

  store.vehicles.push(vehicle);

  res.status(201).json({
    data: vehicle,
    requestId: req.requestId
  });
});

// DRIVERS
router.get("/drivers", (req, res) => {
  res.json({
    data: store.drivers,
    total: store.drivers.length,
    requestId: req.requestId
  });
});

router.post("/drivers", validateBody(driverSchema), (req, res) => {
  if (store.drivers.some((item) => item.phone === req.validatedBody.phone)) {
    return fail(409, "DUPLICATE_DRIVER", "Driver phone already exists.");
  }

  const driver = {
    id: createId("DRV"),
    ...req.validatedBody
  };

  store.drivers.push(driver);

  res.status(201).json({
    data: driver,
    requestId: req.requestId
  });
});

// ASSIGNMENTS
router.get("/assignments", (req, res) => {
  res.json({
    data: store.assignments,
    total: store.assignments.length,
    requestId: req.requestId
  });
});

router.post("/assignments", validateBody(assignmentSchema), (req, res) => {
  const { shipmentId, driverId, vehicleId } = req.validatedBody;

  const shipment = findShipment(shipmentId);
  const driver = findDriver(driverId);
  const vehicle = findVehicle(vehicleId);

  if (shipment.status !== "Created") {
    return fail(409, "SHIPMENT_NOT_ASSIGNABLE", "Only Created shipments can be assigned.");
  }

  if (driver.status !== "Available") {
    return fail(409, "DRIVER_UNAVAILABLE", "Driver is not available.");
  }

  if (vehicle.status !== "Active") {
    return fail(409, "VEHICLE_UNAVAILABLE", "Vehicle is not active.");
  }

  const existing = store.assignments.find((item) =>
    item.status === "Active" &&
    (item.driverId === driverId || item.vehicleId === vehicleId)
  );

  if (existing) {
    return fail(409, "RESOURCE_ALREADY_ASSIGNED", "Driver or vehicle is already assigned.");
  }

  const assignment = {
    id: createId("ASN"),
    shipmentId,
    driverId,
    vehicleId,
    status: "Active",
    assignedAt: new Date().toISOString()
  };

  store.assignments.push(assignment);

  shipment.driverId = driverId;
  shipment.vehicleId = vehicleId;
  shipment.status = "Assigned";
  shipment.updatedAt = new Date().toISOString();

  driver.status = "On Duty";

  res.status(201).json({
    data: assignment,
    requestId: req.requestId
  });
});

// ROUTES
router.get("/routes", (req, res) => {
  res.json({
    data: store.routes,
    total: store.routes.length,
    requestId: req.requestId
  });
});

router.get("/routes/:shipmentId", (req, res) => {
  findShipment(req.params.shipmentId);

  const route = store.routes.find(
    (item) => item.shipmentId === req.params.shipmentId
  );

  if (!route) {
    return fail(404, "ROUTE_NOT_FOUND", "Route plan was not found.");
  }

  res.json({
    data: route,
    requestId: req.requestId
  });
});

// TRACKING EVENTS
router.post("/tracking-events", validateBody(trackingSchema), (req, res) => {
  const shipment = findShipment(req.validatedBody.shipmentId);

  const event = {
    id: createId("GPS"),
    ...req.validatedBody,
    recordedAt: req.validatedBody.recordedAt || new Date().toISOString(),
    receivedAt: new Date().toISOString()
  };

  store.trackingEvents.push(event);

  res.status(201).json({
    data: event,
    shipmentStatus: shipment.status,
    requestId: req.requestId
  });
});

router.get("/shipments/:id/tracking", (req, res) => {
  findShipment(req.params.id);

  const events = store.trackingEvents
    .filter((item) => item.shipmentId === req.params.id)
    .sort((a, b) => new Date(a.recordedAt) - new Date(b.recordedAt));

  res.json({
    data: events,
    total: events.length,
    requestId: req.requestId
  });
});

// DELIVERY PROOFS
router.post("/delivery-proofs", validateBody(proofSchema), (req, res) => {
  const shipment = findShipment(req.validatedBody.shipmentId);

  if (shipment.status !== "Delivered") {
    return fail(409, "SHIPMENT_NOT_DELIVERED", "Proof can only be submitted for delivered shipments.");
  }

  const proof = {
    id: createId("POD"),
    ...req.validatedBody,
    submittedAt: new Date().toISOString()
  };

  store.deliveryProofs.push(proof);

  res.status(201).json({
    data: proof,
    requestId: req.requestId
  });
});

router.get("/shipments/:id/delivery-proofs", (req, res) => {
  findShipment(req.params.id);

  const proofs = store.deliveryProofs.filter(
    (item) => item.shipmentId === req.params.id
  );

  res.json({
    data: proofs,
    total: proofs.length,
    requestId: req.requestId
  });
});

// MAINTENANCE
router.get("/maintenance", (req, res) => {
  res.json({
    data: store.maintenanceRecords,
    total: store.maintenanceRecords.length,
    requestId: req.requestId
  });
});

router.post("/maintenance", validateBody(maintenanceSchema), (req, res) => {
  const vehicle = findVehicle(req.validatedBody.vehicleId);

  const record = {
    id: createId("MNT"),
    ...req.validatedBody,
    createdAt: new Date().toISOString()
  };

  store.maintenanceRecords.push(record);

  if (record.status !== "Completed") {
    vehicle.status = "Maintenance";
  }

  res.status(201).json({
    data: record,
    requestId: req.requestId
  });
});

export default router;

