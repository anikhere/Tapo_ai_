import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getEnv } from "./env";

export const SESSION_COOKIE = "cctv_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000;

function getConfiguredPassword() {
  return getEnv("DASHBOARD_PASSWORD");
}

function getSigningKey() {
  const secret = getEnv("AUTH_SECRET");
  if (secret) {
    return crypto.createHash("sha256").update(secret).digest();
  }
  const password = getConfiguredPassword();
  return crypto.createHash("sha256").update(`cctv-session:${password}`).digest();
}

export function isAuthConfigured() {
  return getConfiguredPassword().length > 0;
}

export function verifyPassword(candidate) {
  const configured = getConfiguredPassword();
  if (!configured || typeof candidate !== "string") return false;
  const a = crypto.createHash("sha256").update(candidate).digest();
  const b = crypto.createHash("sha256").update(configured).digest();
  return crypto.timingSafeEqual(a, b);
}

export function createSessionToken() {
  const exp = String(Date.now() + SESSION_TTL_MS);
  const sig = crypto
    .createHmac("sha256", getSigningKey())
    .update(exp)
    .digest("hex");
  return `${exp}.${sig}`;
}

export function verifySessionToken(token) {
  if (!isAuthConfigured() || typeof token !== "string") return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [expStr, sigHex] = parts;
  if (!/^\d+$/.test(expStr) || !/^[0-9a-f]{64}$/i.test(sigHex)) return false;

  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() > exp) return false;

  const expectedHex = crypto
    .createHmac("sha256", getSigningKey())
    .update(expStr)
    .digest("hex");

  const sigBuf = Buffer.from(sigHex, "hex");
  const expBuf = Buffer.from(expectedHex, "hex");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

export async function isAuthenticatedServer() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  return verifySessionToken(token);
}

export async function requireAuth() {
  const ok = await isAuthenticatedServer();
  if (!ok) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  return null;
}

export function sessionCookieOptions(maxAgeSeconds = 12 * 60 * 60) {
  return {
    name: SESSION_COOKIE,
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: maxAgeSeconds,
    secure: process.env.NODE_ENV === "production" && process.env.COOKIE_SECURE === "1",
  };
}
