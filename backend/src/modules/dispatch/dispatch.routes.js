import express from "express";
import { z } from "zod";

import {
  authenticate,
  requireRoles
} from "../../auth/middleware.js";

import {
  createAssignment,
  updateShipmentStatus,
  scanDelayedShipments,
  processDispatchEvents,
  getDispatchOverview
} from "./dispatch.service.js";

const router = express.Router();

router.use(authenticate);
router.use(requireRoles("admin", "dispatcher"));

const assignmentSchema = z.object({
  shipmentId: z.string().uuid(),
  driverId: z.string().uuid(),
  vehicleId: z.string().uuid()
}).strict();

const statusSchema = z.object({
  status: z.enum([
    "Assigned",
    "Picked Up",
    "In Transit",
    "Delayed",
    "Delivered",
    "Cancelled"
  ]),
  reason: z.string().trim().max(500).optional()
}).strict();

const delayedSchema = z.object({
  olderThanMinutes: z.number().int().min(1).max(10080).default(60),
  batchSize: z.number().int().min(1).max(500).default(100)
}).strict();

const processSchema = z.object({
  batchSize: z.number().int().min(1).max(100).default(20)
}).strict();

function getContext(req) {
  return {
    tenantId: req.auth.tenantId,
    role: req.auth.role,
    userId: req.auth.userId
  };
}

function handle(handler) {
  return async (req, res, next) => {
    try {
      const result = await handler(req);

      return res.status(result.statusCode || 200).json({
        success: true,
        data: result.data
      });
    } catch (error) {
      return next(error);
    }
  };
}

function validate(schema, body) {
  const result = schema.safeParse(body);

  if (!result.success) {
    const error = new Error("Request validation failed.");
    error.status = 400;
    error.code = "VALIDATION_ERROR";
    error.details = result.error.issues;
    throw error;
  }

  return result.data;
}

router.get(
  "/health",
  handle(async () => ({
    data: {
      service: "dispatch-event-engine",
      status: "ok"
    }
  }))
);

router.get(
  "/overview",
  handle(async (req) => ({
    data: await getDispatchOverview(getContext(req))
  }))
);

router.post(
  "/assignments",
  handle(async (req) => ({
    statusCode: 201,
    data: await createAssignment(
      getContext(req),
      validate(assignmentSchema, req.body)
    )
  }))
);

router.patch(
  "/shipments/:id/status",
  handle(async (req) => ({
    data: await updateShipmentStatus(
      getContext(req),
      req.params.id,
      validate(statusSchema, req.body)
    )
  }))
);

router.post(
  "/delayed/scan",
  handle(async (req) => ({
    data: await scanDelayedShipments(
      getContext(req),
      validate(delayedSchema, req.body || {})
    )
  }))
);

router.post(
  "/events/process",
  handle(async (req) => ({
    data: await processDispatchEvents(
      getContext(req),
      validate(processSchema, req.body || {})
    )
  }))
);

export default router;
