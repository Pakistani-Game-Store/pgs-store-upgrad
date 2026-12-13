import { getDb } from "../../../../../lib/mongodb";
import { requireStaffRequest } from "../../../../../lib/staff-auth";
import { writeAdminAudit } from "../../../../../lib/admin-audit";

const ALLOWED = ["orders.view", "orders.update", "orders.archive", "orders.delete", "orders.restore", "products.view", "products.create", "products.edit", "products.delete"];

export default async function handler(req, res) {
  const staff = await requireStaffRequest(req, res, "staff.manage");
  if (!staff) return;
  if (staff.role !== "owner") return res.status(403).json({ ok: false, error: "Only the owner can manage staff categories." });
  if (req.method !== "PATCH") {
    res.setHeader("Allow", "PATCH");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  const id = typeof req.query.id === "string" ? req.query.id : "";
  const body = req.body || {};
  const update = { updatedAt: new Date(), updatedBy: staff.id };
  if (body.name !== undefined) {
    if (typeof body.name !== "string" || !body.name.trim() || body.name.trim().length > 60) return res.status(400).json({ ok: false, error: "Category name must be 1–60 characters." });
    update.name = body.name.trim();
  }
  if (body.role !== undefined) {
    if (!["worker", "admin"].includes(body.role)) return res.status(400).json({ ok: false, error: "Category type must be Worker or Admin." });
    update.role = body.role;
  }
  if (body.permissions !== undefined) {
    if (!Array.isArray(body.permissions) || body.permissions.some((p) => !ALLOWED.includes(p))) return res.status(400).json({ ok: false, error: "Category contains invalid permissions." });
    update.permissions = [...new Set(body.permissions)];
  }
  if (body.active !== undefined) {
    if (typeof body.active !== "boolean") return res.status(400).json({ ok: false, error: "Invalid category status." });
    update.active = body.active;
  }
  try {
    const db = await getDb();
    const result = await db.collection("staff_categories").updateOne({ _id: id }, { $set: update });
    if (!result.matchedCount) return res.status(404).json({ ok: false, error: "Staff category not found." });
    if (update.role) {
      await db.collection("staff_users").updateMany({ categoryId: id }, { $set: { role: update.role, updatedAt: new Date() } });
    }
    if (update.active === false) {
      await db.collection("staff_users").updateMany({ categoryId: id, active: true }, { $set: { active: false, updatedAt: new Date() } });
    }
    if (update.active === true) {
      // Reactivation is explicit for accounts; category activation does not silently reactivate staff.
    }
    await writeAdminAudit(db, staff, "staff_category", id, "update", { changedFields: Object.keys(update) });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("[admin-staff-categories] Update failed:", error.message);
    return res.status(503).json({ ok: false, error: "Staff category could not be updated." });
  }
}