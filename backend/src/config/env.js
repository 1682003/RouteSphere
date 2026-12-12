import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().default("http://localhost:3000"),

  AI_PROVIDER: z.enum(["mock", "openai"]).default("mock"),
  AI_API_KEY: z.string().optional(),
  AI_BASE_URL: z.string().url().default("https://api.openai.com/v1"),
  AI_MODEL: z.string().default("gpt-4o-mini"),
  AI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(15000).default(8000),

  JWT_ACCESS_SECRET: z.string().min(32).optional(),
  JWT_ISSUER: z.string().default("routesphere-api"),
  JWT_AUDIENCE: z.string().default("routesphere-client"),
  JWT_ACCESS_TTL_SECONDS: z.coerce.number().int().min(60).max(900).default(600),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(30).default(7),

  AUTH_ALLOW_LEGACY_HEADERS: z.preprocess(
    (value) => {
      if (typeof value === "string") {
        if (value.toLowerCase() === "true") return true;
        if (value.toLowerCase() === "false") return false;
      }
      return value;
    },
    z.boolean().default(false)
  ),
  AUTH_ALLOW_LEGACY_API: z.preprocess(
    (value) => {
      if (typeof value === "string") {
        if (value.toLowerCase() === "true") return true;
        if (value.toLowerCase() === "false") return false;
      }
      return value;
    },
    z.boolean().default(false)
  ),

  DEFAULT_TENANT_ID: z.string().uuid().optional()
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error("Invalid backend environment configuration.");
}

if (
  parsed.data.NODE_ENV === "production" &&
  !parsed.data.JWT_ACCESS_SECRET
) {
  throw new Error("JWT_ACCESS_SECRET is required in production.");
}

if (
  parsed.data.NODE_ENV === "production" &&
  (parsed.data.AUTH_ALLOW_LEGACY_HEADERS ||
   parsed.data.AUTH_ALLOW_LEGACY_API)
) {
  throw new Error("Legacy authentication compatibility must be disabled in production.");
}

export const env = parsed.data;
