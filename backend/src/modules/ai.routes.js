import { Router } from "express";
import { z } from "zod";
import { validateBody } from "../middleware/validate.js";
import { createAIProvider } from "../providers/provider.factory.js";
import { env } from "../config/env.js";

const router = Router();

const promptSchema = z.object({
  prompt: z.string().trim().min(3).max(2000)
});

const provider = createAIProvider();

router.get("/status", (req, res) => {
  res.json({
    data: {
      enabled: true,
      provider: provider.name,
      promptVersion: "logistics-assistant-v1",
      maxPromptCharacters: 2000,
      maxOutputTokens: 500
    },
    requestId: req.requestId
  });
});

router.post("/assistant", validateBody(promptSchema), async (req, res, next) => {
  try {
    const result = await provider.generate({
      prompt: req.validatedBody.prompt
    });

    res.json({
      data: {
        answer: result.text,
        provider: provider.name,
        model: provider.name === "mock" ? "routesphere-mock-v1" : env.AI_MODEL,
        promptVersion: "logistics-assistant-v1",
        usage: result.usage
      },
      metadata: {
        requestId: req.requestId,
        apiVersion: "v1"
      }
    });
  } catch {
    const error = new Error("AI service is temporarily unavailable.");
    error.status = 503;
    error.code = "AI_PROVIDER_UNAVAILABLE";
    next(error);
  }
});

export default router;
