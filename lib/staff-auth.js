import crypto from "crypto";
import { getDb } from "./mongodb";

const COOKIE_NAME = "pgs_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 8;
const ALL_STAFF_PERMISSIONS = ["orders.view", "orders.update", "orders.archive", "orders.delete", "orders.restore", "products.view", "products.create", "products.edit", "products.delete"];

function secret() {
  const value = process.env.PGS_ADMIN_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("PGS_ADMIN_SESSION_SECRET must contain at least 32 characters.");
  return value;
}
function sign(value) {
  return crypto.createHmac("sha256", secret()).update(value).digest("base64url");
}
function safeEqual(left, right) {
  const a = crypto.createHash("sha256").update(String(left)).digest();
  const b = crypto.createHash("sha256").update(String(right)).digest();
  return crypto.timingSafeEqual(a, b);
}
function passwordHash(password, salt) {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}
export function verifyAdminPassword(password) {
  const expected = process.env.PGS_ADMIN_PASSWORD;
  if (!expected || expected.length < 12) throw new Error("PGS_ADMIN_PASSWORD must contain at least 12 characters.");
  return safeEqual(password, expected);
}
export function hashStaffPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return { passwordSalt: salt, passwordHash: passwordHash(password, salt) };
}
export function verifyStaffPassword(password, user) {
  if (typeof password !== "string" || !user?.passwordSalt || !user?.passwordHash) return false;
  return safeEqual(passwordHash(password, user.passwordSalt), user.passwordHash);
}
export function createAdminCookie(userId) {
  const payload = Buffer.from(JSON.stringify({
    sub: String(userId),
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  })).toString("base64url");
  const token = payload + "." + sign(payload);
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return COOKIE_NAME + "=" + token + "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" + SESSION_TTL_SECONDS + secure;
}
export function clearAdminCookie() {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return COOKIE_NAME + "=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0" + secure;
}
function readSession(req) {
  try {
    const token = (req.headers.cookie || "").split(";").map((part) => part.trim())
      .find((part) => part.startsWith(COOKIE_NAME + "="))?.slice(COOKIE_NAME.length + 1);
    if (!token) return null;
    const parts = token.split(".");
    if (parts.length !== 2 || !safeEqual(parts[1], sign(parts[0]))) return null;
    const data = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    if (typeof data.sub !== "string" || !data.sub || !Number.isFinite(data.exp) || data.exp <= Math.floor(Date.now() / 1000)) return null;
    return data;
  } catch { return null; }
}
export function isSameOriginRequest(req) {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (!origin || !host) return false;
  try { return new URL(origin).host === host; } catch { return false; }
}
export async function getStaffUser(req, db) {
  const session = readSession(req);
  if (!session) return null;
  const user = await db.collection("staff_users").findOne({ _id: session.sub, active: true });
  if (!user) return null;
  if (user.role === "owner") {
    return { id: String(user._id), username: user.username, displayName: user.displayName, role: "owner", categoryId: null, categoryName: "Owner", permissions: ALL_STAFF_PERMISSIONS };
  }
  const category = user.categoryId
    ? await db.collection("staff_categories").findOne({ _id: user.categoryId, active: true })
    : null;
  const allowed = ["orders.view", "orders.update", "orders.archive", "orders.delete", "orders.restore", "products.view", "products.create", "products.edit", "products.delete"];
  const permissions = category && Array.isArray(category.permissions)
    ? [...new Set(category.permissions.filter((permission) => allowed.includes(permission)))]
    : [];
  return {
    id: String(user._id), username: user.username, displayName: user.displayName,
    role: category?.role === "admin" ? "admin" : "worker",
    categoryId: category ? String(category._id) : null,
    categoryName: category?.name || "Unassigned",
    permissions,
  };
}
export async function requireStaff(req, res, db, permission) {
  const user = await getStaffUser(req, db);
  if (!user) {
    res.status(401).json({ ok: false, error: "Staff login required." });
    return null;
  }
  if (user.role !== "owner" && permission && !user.permissions.includes(permission)) {
    res.status(403).json({ ok: false, error: "You do not have permission to perform this action." });
    return null;
  }
  req.staffUser = user;
  return user;
}
export function canStaff(user, permission) {
  return !!user && (user.role === "owner" || user.permissions.includes(permission));
}

export async function requireStaffRequest(req, res, permission) {
  try {
    const db = await getDb();
    return await requireStaff(req, res, db, permission);
  } catch (error) {
    console.error("[staff-auth] Session check failed:", error.message);
    res.status(503).json({ ok: false, error: "Staff session could not be verified." });
    return null;
  }
}
export async function getCurrentStaff(req) {
  const db = await getDb();
  return getStaffUser(req, db);
}

export async function requireAnyStaffRequest(req, res, permissions) {
  try {
    const db = await getDb();
    const user = await getStaffUser(req, db);
    if (!user) {
      res.status(401).json({ ok: false, error: "Staff login required." });
      return null;
    }
    if (user.role !== "owner" && !permissions.some((permission) => user.permissions.includes(permission))) {
      res.status(403).json({ ok: false, error: "You do not have permission to perform this action." });
      return null;
    }
    req.staffUser = user;
    return user;
  } catch (error) {
    console.error("[staff-auth] Session check failed:", error.message);
    res.status(503).json({ ok: false, error: "Staff session could not be verified." });
    return null;
  }
}
