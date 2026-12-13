import crypto from "crypto";
let ttlIndexReady = false;
function secret() {
  const value = process.env.PGS_ADMIN_SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("Rate-limit secret is not configured.");
  return value;
}
function ip(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded.trim()) return forwarded.split(",")[0].trim().slice(0, 100);
  return typeof req.headers["x-real-ip"] === "string" ? req.headers["x-real-ip"].slice(0, 100) : "unknown";
}
export async function consumeCustomerLimit(db, req, scope, limit, windowMs, identity = "") {
  const now = Date.now(), bucket = Math.floor(now / windowMs);
  // Email-based login limits must apply across IP addresses, not just per IP/email pair.
  const parts = scope === "login-email"
    ? [scope, identity, bucket]
    : [scope, ip(req), identity, bucket];
  const key = crypto.createHmac("sha256", secret()).update(parts.join("|")).digest("hex");
  const collection = db.collection("customer_rate_limits");
  if (!ttlIndexReady) {
    await collection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    ttlIndexReady = true;
  }
  const expiresAt = new Date((bucket + 2) * windowMs);
  try {
    await collection.updateOne({ _id: key }, { $inc: { count: 1 }, $setOnInsert: { expiresAt } }, { upsert: true });
  } catch (error) {
    if (error.code !== 11000) throw error;
    await collection.updateOne({ _id: key }, { $inc: { count: 1 } });
  }
  const row = await collection.findOne({ _id: key }, { projection: { count: 1 } });
  return { allowed: !!row && row.count <= limit, retryAfter: Math.max(1, Math.ceil(((bucket + 1) * windowMs - now) / 1000)) };
}
export function rejectCustomerLimit(res, retryAfter) {
  res.setHeader("Retry-After", String(retryAfter));
  return res.status(429).json({ ok: false, error: "Too many attempts. Please wait before trying again." });
}
