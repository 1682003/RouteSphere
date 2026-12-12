import crypto from "node:crypto";

import { withTenantTransaction } from "../../db/tenantTransaction.js";
import { createLogisticsProviders } from "../../providers/logistics-integrations.provider.js";

const providers = createLogisticsProviders();

function createError(message, status, code) {
    const error = new Error(message);
    error.status = status;
    error.code = code;
    return error;
}

function hashRequest(value) {
    return crypto
        .createHash("sha256")
        .update(JSON.stringify(value))
        .digest("hex");
}

function validateIdempotencyKey(key) {
    if (
        typeof key !== "string" ||
        key.length < 8 ||
        key.length > 120 ||
        !/^[a-zA-Z0-9._:-]+$/.test(key)
    ) {
        throw createError(
            "A valid Idempotency-Key header is required.",
            400,
            "INVALID_IDEMPOTENCY_KEY"
        );
    }

    return key;
}

async function claimOperation(context, {
    type,
    key,
    payload,
    resourceId = null
}) {
    const requestHash = hashRequest(payload);

    return withTenantTransaction(context, async (client) => {
        const inserted = await client.query(
            `
            INSERT INTO integration_operations (
                tenant_id,
                operation_type,
                idempotency_key,
                request_hash,
                provider_name,
                resource_id,
                created_by
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            ON CONFLICT (tenant_id, idempotency_key) DO NOTHING
            RETURNING id, status
            `,
            [
                context.tenantId,
                type,
                key,
                requestHash,
                providerName(type),
                resourceId,
                context.userId
            ]
        );

        if (inserted.rowCount === 1) {
            return {
                created: true,
                operationId: inserted.rows[0].id
            };
        }

        const existing = await client.query(
            `
            SELECT id, operation_type, request_hash, status,
                   response, error_code
            FROM integration_operations
            WHERE tenant_id = $1 AND idempotency_key = $2
            FOR UPDATE
            `,
            [context.tenantId, key]
        );

        const operation = existing.rows[0];

        if (!operation) {
            throw createError(
                "Unable to resolve integration operation.",
                409,
                "IDEMPOTENCY_CONFLICT"
            );
        }

        if (
            operation.operation_type !== type ||
            operation.request_hash !== requestHash
        ) {
            throw createError(
                "This idempotency key was already used for a different request.",
                409,
                "IDEMPOTENCY_KEY_REUSED"
            );
        }

        if (operation.status === "completed") {
            return {
                created: false,
                operationId: operation.id,
                response: operation.response
            };
        }

        if (operation.status === "failed") {
            throw createError(
                "This operation previously failed. Use a new idempotency key to initiate a new operation.",
                409,
                "PREVIOUS_OPERATION_FAILED"
            );
        }

        throw createError(
            "An operation with this idempotency key is already in progress.",
            409,
            "OPERATION_IN_PROGRESS"
        );
    });
}

function providerName(type) {
    const names = {
        geocode: providers.geocoding.name,
        notification: providers.notifications.name,
        shipping_label: providers.shippingLabels.name
    };

    return names[type];
}

async function completeOperation(context, operationId, response) {
    await withTenantTransaction(context, async (client) => {
        await client.query(
            `
            UPDATE integration_operations
            SET status = 'completed',
                response = $3::jsonb,
                completed_at = NOW()
            WHERE tenant_id = $1 AND id = $2 AND status = 'pending'
            `,
            [
                context.tenantId,
                operationId,
                JSON.stringify(response)
            ]
        );
    });
}

async function failOperation(context, operationId, error) {
    await withTenantTransaction(context, async (client) => {
        await client.query(
            `
            UPDATE integration_operations
            SET status = 'failed',
                error_code = $3,
                completed_at = NOW()
            WHERE tenant_id = $1 AND id = $2 AND status = 'pending'
            `,
            [
                context.tenantId,
                operationId,
                error.code || "PROVIDER_FAILURE"
            ]
        );
    });
}

async function executeOperation(context, options, providerCall) {
    const key = validateIdempotencyKey(options.key);

    const claim = await claimOperation(context, {
        ...options,
        key
    });

    if (!claim.created) {
        return {
            operationId: claim.operationId,
            replayed: true,
            result: claim.response
        };
    }

    try {
        const result = await providerCall(claim.operationId);

        await completeOperation(
            context,
            claim.operationId,
            result
        );

        return {
            operationId: claim.operationId,
            replayed: false,
            result
        };
    } catch (error) {
        await failOperation(
            context,
            claim.operationId,
            error
        ).catch(() => {});

        if (error.code === "PROVIDER_TIMEOUT") {
            throw createError(
                "The integration provider timed out.",
                504,
                "PROVIDER_TIMEOUT"
            );
        }

        throw createError(
            "The integration provider could not complete the request.",
            502,
            "PROVIDER_FAILURE"
        );
    }
}

export async function geocodeAddress(context, input) {
    return executeOperation(
        context,
        {
            type: "geocode",
            key: input.idempotencyKey,
            payload: {
                address: input.address
            }
        },
        (operationId) => providers.geocoding.geocode({
            address: input.address,
            operationId
        })
    );
}

export async function sendShipmentNotification(context, input) {
    const shipment = await withTenantTransaction(
        context,
        async (client) => {
            const result = await client.query(
                `
                SELECT id, shipment_number, status
                FROM shipments
                WHERE tenant_id = $1 AND id = $2
                `,
                [context.tenantId, input.shipmentId]
            );

            if (!result.rowCount) {
                throw createError(
                    "Shipment not found.",
                    404,
                    "SHIPMENT_NOT_FOUND"
                );
            }

            return result.rows[0];
        }
    );

    const payload = {
        shipmentId: shipment.id,
        recipient: input.recipient,
        subject: input.subject,
        message: input.message
    };

    return executeOperation(
        context,
        {
            type: "notification",
            key: input.idempotencyKey,
            payload,
            resourceId: shipment.id
        },
        (operationId) => providers.notifications.send({
            recipient: input.recipient,
            subject: input.subject,
            message: input.message,
            operationId
        })
    );
}

export async function createShipmentLabel(context, input) {
    const shipment = await withTenantTransaction(
        context,
        async (client) => {
            const result = await client.query(
                `
                SELECT id, shipment_number, origin, destination, status
                FROM shipments
                WHERE tenant_id = $1 AND id = $2
                `,
                [context.tenantId, input.shipmentId]
            );

            if (!result.rowCount) {
                throw createError(
                    "Shipment not found.",
                    404,
                    "SHIPMENT_NOT_FOUND"
                );
            }

            return result.rows[0];
        }
    );

    if (["Delivered", "Cancelled"].includes(shipment.status)) {
        throw createError(
            "A shipping label cannot be created for a terminal shipment.",
            409,
            "SHIPMENT_NOT_ELIGIBLE"
        );
    }

    const payload = {
        shipmentId: shipment.id,
        shipmentNumber: shipment.shipment_number,
        origin: shipment.origin,
        destination: shipment.destination
    };

    return executeOperation(
        context,
        {
            type: "shipping_label",
            key: input.idempotencyKey,
            payload,
            resourceId: shipment.id
        },
        (operationId) => providers.shippingLabels.createLabel({
            ...payload,
            operationId
        })
    );
}

export async function getIntegrationHistory(context, limit = 50) {
    return withTenantTransaction(context, async (client) => {
        const result = await client.query(
            `
            SELECT
                id,
                operation_type,
                status,
                provider_name,
                resource_id,
                error_code,
                created_at,
                completed_at
            FROM integration_operations
            WHERE tenant_id = $1
            ORDER BY created_at DESC
            LIMIT $2
            `,
            [context.tenantId, limit]
        );

        return result.rows;
    });
}