import crypto from "crypto";
import { promisify } from "util";
const scrypt = promisify(crypto.scrypt);
const COOKIE_NAME = "pgs_customer_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
let sessionIndexReady = false;
function getSecret() {
  const secret = process.env.PGS_ADMIN_SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("Customer session signing secret is not configured.");
  return crypto.createHmac("sha256", secret).update("pgs-customer-session-v1").digest();
}
function sign(payload) {
  return crypto.createHmac("sha256", getSecret()).update(payload).digest("base64url");
}
function safeEqual(left, right) {
  const a = Buffer.from(String(left)), b = Buffer.from(String(right));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
function readToken(req) {
  const token = (req.headers.cookie || "").split(";").map((part) => part.trim())
    .find((part) => part.startsWith(COOKIE_NAME + "="))?.slice(COOKIE_NAME.length + 1);
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2 || !safeEqual(parts[1], sign(parts[0]))) return null;
  const payload = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
  if (typeof payload.sub !== "string" || !payload.sub || typeof payload.sid !== "string" ||
      !payload.sid || !Number.isFinite(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) return null;
  return payload;
}
async function ensureSessionIndex(db) {
  if (sessionIndexReady) return;
  await db.collection("customer_sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  sessionIndexReady = true;
}
export async function hashCustomerPassword(password, salt = crypto.randomBytes(16).toString("hex")) {
  const derived = await scrypt(password, salt, 64);
  return { salt, hash: derived.toString("hex") };
}
export async function verifyCustomerPassword(password, salt, expectedHash) {
  const derived = await scrypt(password, salt, 64);
  return safeEqual(derived.toString("hex"), expectedHash);
}
export async function createCustomerCookie(user, db) {
  await ensureSessionIndex(db);
  const now = Math.floor(Date.now() / 1000), sid = crypto.randomBytes(32).toString("base64url");
  await db.collection("customer_sessions").insertOne({
    _id: sid, customerId: String(user._id), createdAt: new Date(),
    expiresAt: new Date((now + SESSION_TTL_SECONDS) * 1000),
  });
  const payload = Buffer.from(JSON.stringify({ sub: String(user._id), sid, exp: now + SESSION_TTL_SECONDS })).toString("base64url");
  const token = payload + "." + sign(payload);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return COOKIE_NAME + "=" + token + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" + SESSION_TTL_SECONDS + secure;
}
export function clearCustomerCookie() {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return COOKIE_NAME + "=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" + secure;
}
export async function getCustomerId(req, db) {
  try {
    const payload = readToken(req);
    if (!payload) return null;
    await ensureSessionIndex(db);
    const session = await db.collection("customer_sessions").findOne({
      _id: payload.sid, customerId: payload.sub, expiresAt: { $gt: new Date() },
    }, { projection: { _id: 1 } });
    return session ? payload.sub : null;
  } catch { return null; }
}
export async function revokeCustomerSession(req, db) {
  const payload = readToken(req);
  if (payload) await db.collection("customer_sessions").deleteOne({ _id: payload.sid, customerId: payload.sub });
}
export async function requireCustomer(req, res, db) {
  const id = await getCustomerId(req, db);
  if (!id) {
    res.status(401).json({ ok: false, error: "Please sign in to view your account." });
    return null;
  }
  return id;
}
