import express from "express";
import { z } from "zod";

import {
    authenticate,
    requireRoles
} from "../../auth/middleware.js";

import {
    geocodeAddress,
    sendShipmentNotification,
    createShipmentLabel,
    getIntegrationHistory
} from "./integrations.service.js";

const router = express.Router();

router.use(authenticate);
router.use(requireRoles("admin", "dispatcher"));

const geocodeSchema = z.object({
    address: z.string().trim().min(5).max(250)
}).strict();

const notificationSchema = z.object({
    shipmentId: z.string().uuid(),
    recipient: z.string().trim().email().max(254),
    subject: z.string().trim().min(3).max(150),
    message: z.string().trim().min(3).max(2000)
}).strict();

const labelSchema = z.object({
    shipmentId: z.string().uuid()
}).strict();

function context(req) {
    return {
        tenantId: req.auth.tenantId,
        userId: req.auth.userId,
        role: req.auth.role
    };
}

function idempotencyKey(req) {
    return req.get("Idempotency-Key");
}

function handle(handler, statusCode = 200) {
    return async (req, res, next) => {
        try {
            const result = await handler(req);

            return res.status(statusCode).json({
                success: true,
                data: result,
                metadata: {
                    requestId: req.requestId
                }
            });
        } catch (error) {
            return next(error);
        }
    };
}

function validate(schema) {
    return (req, res, next) => {
        const parsed = schema.safeParse(req.body);

        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "Request body contains invalid fields.",
                    details: parsed.error.issues.map((issue) => ({
                        field: issue.path.join("."),
                        message: issue.message
                    }))
                },
                requestId: req.requestId
            });
        }

        req.validatedBody = parsed.data;
        next();
    };
}

router.get("/health", (req, res) => {
    res.json({
        success: true,
        data: {
            service: "logistics-integrations",
            status: "ok",
            providers: {
                geocoding: "mock",
                notifications: "mock",
                shippingLabels: "mock"
            }
        },
        requestId: req.requestId
    });
});

router.post(
    "/geocode",
    validate(geocodeSchema),
    handle((req) => geocodeAddress(context(req), {
        address: req.validatedBody.address,
        idempotencyKey: idempotencyKey(req)
    }))
);

router.post(
    "/notifications",
    validate(notificationSchema),
    handle((req) => sendShipmentNotification(context(req), {
        ...req.validatedBody,
        idempotencyKey: idempotencyKey(req)
    }), 201)
);

router.post(
    "/shipping-labels",
    validate(labelSchema),
    handle((req) => createShipmentLabel(context(req), {
        ...req.validatedBody,
        idempotencyKey: idempotencyKey(req)
    }), 201)
);

router.get(
    "/history",
    handle((req) => {
        const rawLimit = req.query.limit || "50";
        const limit = Number(rawLimit);

        if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
            const error = new Error("Limit must be between 1 and 100.");
            error.status = 400;
            error.code = "INVALID_LIMIT";
            throw error;
        }

        return getIntegrationHistory(context(req), limit);
    })
);

export default router;