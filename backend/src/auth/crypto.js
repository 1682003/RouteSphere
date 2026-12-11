import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import bcrypt from "bcryptjs";
import { env } from "../config/env.js";

const ACCESS_SECRET =
  env.JWT_ACCESS_SECRET ||
  (env.NODE_ENV === "production"
    ? null
    : "routesphere-development-only-secret-change-before-production-2026");

if (!ACCESS_SECRET || ACCESS_SECRET.length < 32) {
  throw new Error("A valid JWT signing secret is required.");
}

export const ACCESS_TOKEN_TTL = env.JWT_ACCESS_TTL_SECONDS;
export const REFRESH_TOKEN_TTL_DAYS = env.REFRESH_TOKEN_TTL_DAYS;

export async function hashPassword(password) {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(password, passwordHash) {
  if (!passwordHash) return false;
  return bcrypt.compare(password, passwordHash);
}

export function createAccessToken(user) {
  return jwt.sign(
    {
      tenantId: user.tenant_id,
      role: user.role,
      tokenVersion: user.token_version
    },
    ACCESS_SECRET,
    {
      subject: user.id,
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      expiresIn: ACCESS_TOKEN_TTL,
      algorithm: "HS256"
    }
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, ACCESS_SECRET, {
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
    algorithms: ["HS256"]
  });
}

export function createRefreshToken() {
  return crypto.randomBytes(48).toString("base64url");
}

export function hashRefreshToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function refreshExpiry() {
  return new Date(
    Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000
  );
}
