import { z } from "zod";
import { withTenantTransaction } from "../../db/tenantTransaction.js";

const shipmentLookupSchema = z.object({
    shipmentId: z.string().uuid()
}).strict();

const delayedListSchema = z.object({
    limit: z.number().int().min(1).max(25).default(10)
}).strict();

const tools = {
    "shipment.lookup": {
        description: "Look up a shipment status and its route.",
        roles: ["admin", "dispatcher", "customer"],
        schema: shipmentLookupSchema,
        execute: async (context, input) => {
            return withTenantTransaction(context, async (client) => {
                const result = await client.query(
                    `
                    SELECT
                        id,
                        shipment_number,
                        customer_name,
                        origin,
                        destination,
                        status,
                        priority,
                        created_at,
                        updated_at
                    FROM shipments
                    WHERE tenant_id = $1 AND id = $2
                    `,
                    [context.tenantId, input.shipmentId]
                );

                if (!result.rowCount) {
                    const error = new Error("Shipment not found.");
                    error.status = 404;
                    error.code = "SHIPMENT_NOT_FOUND";
                    throw error;
                }

                return result.rows[0];
            });
        }
    },

    "shipment.list_delayed": {
        description: "List delayed shipments for the authenticated tenant.",
        roles: ["admin", "dispatcher"],
        schema: delayedListSchema,
        execute: async (context, input) => {
            return withTenantTransaction(context, async (client) => {
                const result = await client.query(
                    `
                    SELECT
                        id,
                        shipment_number,
                        origin,
                        destination,
                        status,
                        priority,
                        updated_at
                    FROM shipments
                    WHERE tenant_id = $1
                      AND status = 'Delayed'
                    ORDER BY updated_at ASC
                    LIMIT $2
                    `,
                    [context.tenantId, input.limit]
                );

                return {
                    count: result.rowCount,
                    shipments: result.rows
                };
            });
        }
    }
};

export function getLogisticsToolDefinitions() {
    return Object.entries(tools).map(([name, tool]) => ({
        name,
        description: tool.description,
        inputSchema: tool.schema.toJSONSchema(),
        readOnly: true,
        requiredRoles: tool.roles
    }));
}

export async function executeLogisticsTool(context, name, input) {
    const tool = tools[name];

    if (!tool) {
        const error = new Error("Requested tool is not available.");
        error.status = 404;
        error.code = "UNKNOWN_TOOL";
        throw error;
    }

    if (!tool.roles.includes(context.role)) {
        const error = new Error("Your role cannot execute this tool.");
        error.status = 403;
        error.code = "TOOL_FORBIDDEN";
        throw error;
    }

    const parsed = tool.schema.safeParse(input);

    if (!parsed.success) {
        const error = new Error("Tool input validation failed.");
        error.status = 400;
        error.code = "TOOL_INPUT_INVALID";
        error.details = parsed.error.issues;
        throw error;
    }

    return tool.execute(context, parsed.data);
}