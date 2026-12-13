import { getDb } from "../../../../lib/mongodb";
import { requireStaffRequest, hashStaffPassword } from "../../../../lib/staff-auth";
import { writeAdminAudit } from "../../../../lib/admin-audit";

const ALLOWED = [
  "orders.view", "orders.update", "orders.archive", "orders.delete", "orders.restore",
  "products.view", "products.create", "products.edit", "products.delete",
];

export default async function handler(req, res) {
  const staff = await requireStaffRequest(req, res, "staff.manage");
  if (!staff) return;
  if (req.method !== "PATCH") {
    res.setHeader("Allow", "PATCH");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  const id = typeof req.query.id === "string" ? req.query.id : "";
  if (!id || id === "owner") return res.status(400).json({ ok: false, error: "A worker account ID is required." });
  const body = req.body || {};
  const update = { updatedAt: new Date(), updatedBy: staff.id };
  if (body.displayName !== undefined) {
    if (typeof body.displayName !== "string" || !body.displayName.trim() || body.displayName.trim().length > 80) {
      return res.status(400).json({ ok: false, error: "Enter a display name (maximum 80 characters)." });
    }
    update.displayName = body.displayName.trim();
  }
  if (body.categoryId !== undefined) {
    if (typeof body.categoryId !== "string" || !body.categoryId) return res.status(400).json({ ok: false, error: "Choose a staff category." });
    update.categoryId = body.categoryId;
  }
  if (body.active !== undefined) {
    if (typeof body.active !== "boolean") return res.status(400).json({ ok: false, error: "Invalid account status." });
    update.active = body.active;
  }
  if (body.password !== undefined) {
    if (typeof body.password !== "string" || body.password.length < 12 || body.password.length > 128) {
      return res.status(400).json({ ok: false, error: "Worker passwords must be at least 12 characters." });
    }
    Object.assign(update, hashStaffPassword(body.password));
  }
  try {
    const db = await getDb();
    if (update.categoryId) {
      const category = await db.collection("staff_categories").findOne({ _id: update.categoryId, active: true });
      if (!category) return res.status(400).json({ ok: false, error: "Choose an active staff category." });
      update.role = category.role;
    }
    const result = await db.collection("staff_users").updateOne(
      { _id: id, role: { $in: ["worker", "admin"] } },
      { $set: update },
    );
    if (!result.matchedCount) return res.status(404).json({ ok: false, error: "Staff account not found." });
    await writeAdminAudit(db, staff, "staff_user", id, "update", { changedFields: Object.keys(update) });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("[admin-staff] Update failed:", error.message);
    return res.status(503).json({ ok: false, error: "Worker account could not be updated." });
  }
}
