import { createAdminCookie, hashStaffPassword, isSameOriginRequest, verifyAdminPassword, verifyStaffPassword } from "../../../lib/staff-auth";
import { getDb } from "../../../lib/mongodb";
import { consumeCustomerLimit, rejectCustomerLimit } from "../../../lib/customer-rate-limit";
import crypto from "crypto";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  if (!isSameOriginRequest(req)) return res.status(403).json({ ok: false, error: "Request origin rejected." });

  try {
    const db = await getDb();
    const limit = await consumeCustomerLimit(db, req, "admin-login-ip", 8, 15 * 60 * 1000);
    if (!limit.allowed) return rejectCustomerLimit(res, limit.retryAfter);

    const username = typeof req.body?.username === "string" ? req.body.username.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!username || !password) return res.status(400).json({ ok: false, error: "Enter your username and password." });

    const users = db.collection("staff_users");
    await users.createIndex({ username: 1 }, { unique: true, name: "staff_username_unique" });
    let user;
    const ownerRecord = await users.findOne({ _id: "owner" });
    const ownerUsername = ownerRecord?.username || "owner";
    if (username === ownerUsername) {
      if (ownerRecord && (!ownerRecord.active || ownerRecord.role !== "owner")) {
        return res.status(403).json({ ok: false, error: "Owner account is disabled or misconfigured." });
      }
      const validOwnerPassword = ownerRecord?.passwordHash
        ? verifyStaffPassword(password, ownerRecord)
        : verifyAdminPassword(password);
      if (!validOwnerPassword) return res.status(401).json({ ok: false, error: "Incorrect username or password." });
      user = ownerRecord || {
        _id: "owner", username: "owner", displayName: "Store Owner",
        role: "owner", permissions: [], active: true,
        createdAt: new Date(), updatedAt: new Date(),
      };
      if (!ownerRecord) {
        await users.insertOne(user);
        Object.assign(user, hashStaffPassword(password));
        await users.updateOne({ _id: "owner" }, { $set: { ...hashStaffPassword(password), updatedAt: new Date() } });
      } else if (!ownerRecord.passwordHash) {
        await users.updateOne({ _id: "owner" }, { $set: { ...hashStaffPassword(password), updatedAt: new Date() } });
      }
    } else {
      user = await users.findOne({ username, active: true });
      if (!user || user.role === "owner" || !verifyStaffPassword(password, user)) {
        return res.status(401).json({ ok: false, error: "Incorrect username or password." });
      }
    }
    res.setHeader("Set-Cookie", createAdminCookie(user._id));
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("[admin-login] Failed:", error.message);
    return res.status(503).json({ ok: false, error: "Staff login is temporarily unavailable." });
  }
}
