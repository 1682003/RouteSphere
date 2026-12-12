import express from "express";
import { z } from "zod";

import {
    executeLogisticsTool,
    getLogisticsToolDefinitions
} from "./ai-logistics-tools.js";

const router = express.Router();

const executeSchema = z.object({
    tool: z.string().min(1).max(80),
    input: z.record(z.string(), z.unknown())
}).strict();

router.get("/tools", (req, res) => {
    res.json({
        success: true,
        data: {
            mode: "controlled_tool_gateway",
            tools: getLogisticsToolDefinitions()
        },
        requestId: req.requestId
    });
});

router.post("/tools/execute", async (req, res, next) => {
    try {
        const parsed = executeSchema.safeParse(req.body);

        if (!parsed.success) {
            return res.status(400).json({
                success: false,
                error: {
                    code: "VALIDATION_ERROR",
                    message: "Tool request is invalid."
                },
                requestId: req.requestId
            });
        }

        const result = await executeLogisticsTool({
            tenantId: req.auth.tenantId,
            userId: req.auth.userId,
            role: req.auth.role
        }, parsed.data.tool, parsed.data.input);

        return res.json({
            success: true,
            data: {
                tool: parsed.data.tool,
                result
            },
            metadata: {
                requestId: req.requestId,
                execution: "read_only"
            }
        });
    } catch (error) {
        return next(error);
    }
});

export default router;