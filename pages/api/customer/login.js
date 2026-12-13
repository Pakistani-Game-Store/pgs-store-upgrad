import { getDb } from "../../../lib/mongodb";
import { isSameOriginRequest } from "../../../lib/admin-auth";
import { createCustomerCookie, verifyCustomerPassword } from "../../../lib/customer-auth";
import { consumeCustomerLimit, rejectCustomerLimit } from "../../../lib/customer-rate-limit";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  if (!isSameOriginRequest(req)) return res.status(403).json({ ok: false, error: "Request origin rejected." });

  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase().slice(0, 254) : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!email || !password || password.length > 128) return res.status(400).json({ ok: false, error: "Enter your email and password." });

  try {
    const db = await getDb();
    const ipLimit = await consumeCustomerLimit(db, req, "login-ip", 20, 15 * 60 * 1000);
    if (!ipLimit.allowed) return rejectCustomerLimit(res, ipLimit.retryAfter);
    const emailLimit = await consumeCustomerLimit(db, req, "login-email", 8, 15 * 60 * 1000, email);
    if (!emailLimit.allowed) return rejectCustomerLimit(res, emailLimit.retryAfter);
    const user = await db.collection("customers").findOne({ email });
    if (!user || !user.passwordSalt || !user.passwordHash || !(await verifyCustomerPassword(password, user.passwordSalt, user.passwordHash))) {
      return res.status(401).json({ ok: false, error: "Email or password is incorrect." });
    }
    res.setHeader("Set-Cookie", await createCustomerCookie(user, db));
    return res.status(200).json({ ok: true, customer: { name: user.name, email: user.email, phone: user.phone, address: user.address || "" } });
  } catch (error) {
    console.error("[customer-login] Failed:", error.message);
    return res.status(503).json({ ok: false, error: "Sign in is temporarily unavailable." });
  }
}
