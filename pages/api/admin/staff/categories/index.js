import { getDb } from "../../../../../lib/mongodb";
import { requireStaffRequest } from "../../../../../lib/staff-auth";
import crypto from "crypto";
import { writeAdminAudit } from "../../../../../lib/admin-audit";

const ALLOWED = ["orders.view", "orders.update", "orders.archive", "orders.delete", "orders.restore", "products.view", "products.create", "products.edit", "products.delete"];

export default async function handler(req, res) {
  const staff = await requireStaffRequest(req, res, "staff.manage");
  if (!staff) return;
  if (staff.role !== "owner") return res.status(403).json({ ok: false, error: "Only the owner can manage staff categories." });
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const role = req.body?.role;
  const permissions = req.body?.permissions;
  if (!name || name.length > 60) return res.status(400).json({ ok: false, error: "Category name must be 1–60 characters." });
  if (!["worker", "admin"].includes(role)) return res.status(400).json({ ok: false, error: "Choose Worker or Admin as the category type." });
  if (!Array.isArray(permissions) || permissions.some((p) => !ALLOWED.includes(p))) return res.status(400).json({ ok: false, error: "Category contains invalid permissions." });
  try {
    const db = await getDb();
    const duplicate = await db.collection("staff_categories").findOne({ name: { $regex: "^" + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$", $options: "i" }, active: { $ne: false } });
    if (duplicate) return res.status(409).json({ ok: false, error: "An active category with that name already exists." });
    const category = { _id: crypto.randomUUID(), name, role, permissions: [...new Set(permissions)], active: true, createdAt: new Date(), updatedAt: new Date(), createdBy: staff.id };
    await db.collection("staff_categories").insertOne(category);
    await writeAdminAudit(db, staff, "staff_category", category._id, "create", { name, role, permissions: category.permissions });
    return res.status(201).json({ ok: true, category: { id: category._id, name, role, permissions: category.permissions, active: true } });
  } catch (error) {
    console.error("[admin-staff-categories] Create failed:", error.message);
    return res.status(503).json({ ok: false, error: "Staff category could not be created." });
  }
}