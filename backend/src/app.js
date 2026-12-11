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
import aiRoutes from "./modules/ai.routes.js";
import databaseRoutes from "./db/database.routes.js";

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
      "X-Request-ID",
      "X-Tenant-ID",
      "X-User-Role"
    ]
  }));

  app.use(express.json({
    limit: "1mb",
    strict: true
  }));

  app.use(requestContext);

  app.use("/api/", rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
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

  app.use("/api/v1/db", databaseRoutes);
  app.use("/api/v1", logisticsRoutes);
  app.use("/api/v1/ai", aiRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
