import crypto from "crypto";

const COOKIE_NAME = "pgs_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 8;

function getSecret() {
  const secret = process.env.PGS_ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("PGS_ADMIN_SESSION_SECRET must contain at least 32 characters.");
  }
  return secret;
}

function sign(value) {
  return crypto.createHmac("sha256", getSecret()).update(value).digest("base64url");
}

function safeEqual(left, right) {
  const a = crypto.createHash("sha256").update(String(left)).digest();
  const b = crypto.createHash("sha256").update(String(right)).digest();
  return crypto.timingSafeEqual(a, b);
}

export function verifyAdminPassword(password) {
  const expected = process.env.PGS_ADMIN_PASSWORD;
  if (!expected || expected.length < 12) {
    throw new Error("PGS_ADMIN_PASSWORD must contain at least 12 characters.");
  }
  return safeEqual(password, expected);
}

export function createAdminCookie() {
  const payload = Buffer.from(JSON.stringify({
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  })).toString("base64url");
  const token = payload + "." + sign(payload);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return COOKIE_NAME + "=" + token +
    "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" + SESSION_TTL_SECONDS + secure;
}

export function clearAdminCookie() {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return COOKIE_NAME + "=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0" + secure;
}

export function isAdminRequest(req) {
  try {
    const cookieHeader = req.headers.cookie || "";
    const token = cookieHeader.split(";").map((part) => part.trim())
      .find((part) => part.startsWith(COOKIE_NAME + "="))
      ?.slice(COOKIE_NAME.length + 1);
    if (!token) return false;

    const parts = token.split(".");
    if (parts.length !== 2) return false;
    const [payload, signature] = parts;
    if (!safeEqual(signature, sign(payload))) return false;

    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return Number.isFinite(data.exp) && data.exp > Math.floor(Date.now() / 1000);
  } catch {
    return false;
  }
}

export function isSameOriginRequest(req) {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

export function requireAdmin(req, res) {
  if (!isAdminRequest(req)) {
    res.status(401).json({ ok: false, error: "Admin login required." });
    return false;
  }
  return true;
}
