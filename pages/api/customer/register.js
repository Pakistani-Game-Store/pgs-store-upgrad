import { getDb } from "../../../lib/mongodb";
import { isSameOriginRequest } from "../../../lib/admin-auth";
import { createCustomerCookie, hashCustomerPassword } from "../../../lib/customer-auth";
import crypto from "crypto";
import { consumeCustomerLimit, rejectCustomerLimit } from "../../../lib/customer-rate-limit";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  if (!isSameOriginRequest(req)) return res.status(403).json({ ok: false, error: "Request origin rejected." });

  const body = req.body || {};
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 100) : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 254) : "";
  const phone = typeof body.phone === "string" ? body.phone.trim().slice(0, 30) : "";
  const address = typeof body.address === "string" ? body.address.trim().slice(0, 500) : "";
  const password = typeof body.password === "string" ? body.password : "";

  if (name.length < 2) return res.status(400).json({ ok: false, error: "Enter your full name." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ ok: false, error: "Enter a valid email address." });
  if (!/^[+0-9()\s-]{7,30}$/.test(phone)) return res.status(400).json({ ok: false, error: "Enter a valid phone number." });
  if (address && address.length < 8) return res.status(400).json({ ok: false, error: "Enter a complete delivery address or leave it blank." });
  if (password.length < 10 || password.length > 128) return res.status(400).json({ ok: false, error: "Password must be 10 to 128 characters." });

  try {
    const db = await getDb();
    const limit = await consumeCustomerLimit(db, req, "register", 5, 60 * 60 * 1000);
    if (!limit.allowed) return rejectCustomerLimit(res, limit.retryAfter);
    await db.collection("customers").createIndex({ email: 1 }, { unique: true });
    const existing = await db.collection("customers").findOne({ email }, { projection: { _id: 1 } });
    if (existing) return res.status(409).json({ ok: false, error: "An account with this email already exists. Please sign in." });
    const credentials = await hashCustomerPassword(password);
    const user = {
      _id: crypto.randomUUID(),
      name,
      email,
      phone,
      address,
      passwordSalt: credentials.salt,
      passwordHash: credentials.hash,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    await db.collection("customers").insertOne(user);
    res.setHeader("Set-Cookie", await createCustomerCookie(user, db));
    return res.status(201).json({ ok: true, customer: { name, email, phone, address } });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ ok: false, error: "An account with this email already exists. Please sign in." });
    console.error("[customer-register] Failed:", error.message);
    return res.status(503).json({ ok: false, error: "Account could not be created. Please try again." });
  }
}
