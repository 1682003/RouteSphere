import trackingRoutes from "./modules/tracking.routes.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";

import { env } from "./config/env.js";
import { requestContext } from "./middleware/requestContext.js";
import {
  notFoundHandler,
  errorHandler
} from "./middleware/errorHandler.js";

import logisticsRoutes from "./modules/logistics.routes.js";
import dispatchRoutes from "./modules/dispatch/dispatch.routes.js";
import aiRoutes from "./modules/ai.routes.js";
import aiToolsRoutes from "./modules/integrations/ai-tools.routes.js";
import databaseRoutes from "./db/database.routes.js";
import authRoutes from "./auth/auth.routes.js";
import integrationsRoutes from "./modules/integrations/integrations.routes.js";

import {
  authenticate,
  authorizeDatabaseRequest
} from "./auth/middleware.js";

export function createApp() {
  const app = express();

  app.disable("x-powered-by");
  app.use(helmet());

  app.use(cors({
    origin: env.CORS_ORIGIN.split(",").map((value) => value.trim()),
    methods: ["GET", "POST", "PATCH", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Request-ID"
    ]
  }));

  app.use(express.json({ limit: "1mb", strict: true }));
  app.use(requestContext);

  app.use("/api/", rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: "draft-8",
    legacyHeaders: false
  }));

  app.use("/api/v1/auth/login", rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false
  }));

  app.use("/api/v1/auth", rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false
  }));

  app.use("/api/v1/ai", rateLimit({
    windowMs: 60 * 1000,
    limit: 10,
    standardHeaders: "draft-8",
    legacyHeaders: false
  }));

  app.use("/api/v1/db", rateLimit({
    windowMs: 60 * 1000,
    limit: 60,
    standardHeaders: "draft-8",
    legacyHeaders: false
  }));

  app.use("/api/v1/auth", authRoutes);

  // Public health check only. Every tenant API requires authentication
  // followed by an explicit server-side role authorization policy.
  app.use("/api/v1/db", (req, res, next) => {
    if (req.path === "/health") return next();
    return authenticate(req, res, next);
  });

  app.use("/api/v1/db", (req, res, next) => {
    if (req.path === "/health") return next();
    return authorizeDatabaseRequest(req, res, next);
  });

  app.use("/api/v1/db", databaseRoutes);

  // Authenticated tenant-scoped logistics integrations.
  app.use("/api/v1/integrations", rateLimit({
    windowMs: 60 * 1000,
    limit: 30,
    standardHeaders: "draft-8",
    legacyHeaders: false
  }));
  app.use("/api/v1/integrations", integrationsRoutes);

  // Tenant-scoped PostgreSQL dispatch and event engine.
  app.use("/api/v1/dispatch", dispatchRoutes);

  /*
   * The old in-memory logistics API has no tenant isolation.
   * It is disabled by default, even for authenticated users.
   * Explicit development-only opt-in is required.
   */
  if (
    env.NODE_ENV !== "production" &&
    env.AUTH_ALLOW_LEGACY_API
  ) {
    app.use("/api/v1", logisticsRoutes);
  } else {
    app.use("/api/v1", (req, res, next) => {
      if (
        req.path.startsWith("/auth") ||
        req.path.startsWith("/db") ||
        req.path.startsWith("/ai") ||
        req.path.startsWith("/integrations")
      ) {
        return next();
      }

      return res.status(503).json({
        error: {
          code: "LEGACY_API_DISABLED",
          message: "This legacy API is unavailable until tenant-scoped persistence is implemented."
        }
      });
    });
  }

  app.use("/api/v1/ai", authenticate, aiToolsRoutes);
  app.use("/api/v1/ai", authenticate, aiRoutes);

  app.use("/api/v1/tracking", authenticate, trackingRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
