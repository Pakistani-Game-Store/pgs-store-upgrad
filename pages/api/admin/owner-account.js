import { getDb } from "../../../lib/mongodb";
import { requireStaffRequest, hashStaffPassword, verifyStaffPassword, verifyAdminPassword, isSameOriginRequest } from "../../../lib/staff-auth";
import { writeAdminAudit } from "../../../lib/admin-audit";

export default async function handler(req, res) {
  if (req.method !== "PATCH") {
    res.setHeader("Allow", "PATCH");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  if (!isSameOriginRequest(req)) return res.status(403).json({ ok: false, error: "Request origin rejected." });
  const owner = await requireStaffRequest(req, res, "staff.manage");
  if (!owner) return;
  if (owner.role !== "owner") return res.status(403).json({ ok: false, error: "Only the Owner can change Owner account settings." });

  const body = req.body || {};
  const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  const currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
  const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
  if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
    return res.status(400).json({ ok: false, error: "Username must be 3–30 characters using letters, numbers, dots, underscores or hyphens." });
  }
  if (!currentPassword) return res.status(400).json({ ok: false, error: "Enter your current password to confirm these changes." });
  if (newPassword && (newPassword.length < 12 || newPassword.length > 128)) {
    return res.status(400).json({ ok: false, error: "New password must be at least 12 characters." });
  }

  try {
    const db = await getDb();
    const users = db.collection("staff_users");
    const record = await users.findOne({ _id: "owner", role: "owner", active: true });
    if (!record) return res.status(404).json({ ok: false, error: "Owner account was not found." });
    const currentPasswordValid = record.passwordHash
      ? verifyStaffPassword(currentPassword, record)
      : verifyAdminPassword(currentPassword);
    if (!currentPasswordValid) return res.status(401).json({ ok: false, error: "Current password is incorrect." });

    const update = { username, updatedAt: new Date() };
    if (newPassword) Object.assign(update, hashStaffPassword(newPassword));
    await users.updateOne({ _id: "owner", role: "owner" }, { $set: update });
    await writeAdminAudit(db, owner, "owner_account", "owner", "credentials_update", {
      usernameChanged: username !== record.username,
      passwordChanged: !!newPassword,
    });
    return res.status(200).json({ ok: true, username });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ ok: false, error: "That username is already in use." });
    console.error("[owner-account] Update failed:", error.message);
    return res.status(503).json({ ok: false, error: "Owner account settings could not be saved." });
  }
}
