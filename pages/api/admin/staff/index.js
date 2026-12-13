import { getDb } from "../../../../lib/mongodb";
import { requireStaffRequest, hashStaffPassword } from "../../../../lib/staff-auth";
import crypto from "crypto";
import { writeAdminAudit } from "../../../../lib/admin-audit";

const ALLOWED = ["orders.view", "orders.update", "orders.archive", "orders.delete", "orders.restore", "products.view", "products.create", "products.edit", "products.delete"];

export default async function handler(req, res) {
  const staff = await requireStaffRequest(req, res, "staff.manage");
  if (!staff || staff.role !== "owner") return staff ? res.status(403).json({ ok: false, error: "Only the owner can manage staff accounts." }) : undefined;
  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  try {
    const db = await getDb();
    const users = db.collection("staff_users");
    await users.createIndex({ username: 1 }, { unique: true, name: "staff_username_unique" });
    if (req.method === "GET") {
      const [records, categories] = await Promise.all([
        users.find({ role: { $in: ["worker", "admin"] } }).sort({ createdAt: -1 }).limit(100).toArray(),
        db.collection("staff_categories").find({}).sort({ name: 1 }).toArray(),
      ]);
      return res.status(200).json({
        ok: true,
        staff: records.map((user) => ({
          id: String(user._id), username: user.username, displayName: user.displayName,
          role: user.role === "admin" ? "admin" : "worker",
          categoryId: user.categoryId || null, active: user.active === true, createdAt: user.createdAt,
        })),
        categories: categories.map((category) => ({
          id: String(category._id), name: category.name, role: category.role,
          permissions: category.permissions || [], active: category.active !== false,
        })),
      });
    }
    const body = req.body || {};
    const username = typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
    const displayName = typeof body.displayName === "string" ? body.displayName.trim() : "";
    const password = typeof body.password === "string" ? body.password : "";
    const categoryId = typeof body.categoryId === "string" ? body.categoryId : "";
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) return res.status(400).json({ ok: false, error: "Username must be 3–30 characters using letters, numbers, dots, underscores or hyphens." });
    if (username === "owner") return res.status(400).json({ ok: false, error: "The username owner is reserved." });
    if (!displayName || displayName.length > 80) return res.status(400).json({ ok: false, error: "Enter a display name (maximum 80 characters)." });
    if (password.length < 12 || password.length > 128) return res.status(400).json({ ok: false, error: "Staff passwords must be at least 12 characters." });
    const category = await db.collection("staff_categories").findOne({ _id: categoryId, active: true });
    if (!category || !["worker", "admin"].includes(category.role)) return res.status(400).json({ ok: false, error: "Choose an active staff category." });
    const now = new Date();
    const user = {
      _id: crypto.randomUUID(), username, displayName, role: category.role, categoryId,
      active: true, ...hashStaffPassword(password), createdAt: now, updatedAt: now, createdBy: staff.id,
    };
    await users.insertOne(user);
    await writeAdminAudit(db, staff, "staff_user", user._id, "create", { username, categoryId, category: category.name, role: category.role });
    return res.status(201).json({ ok: true, staff: { id: user._id, username, displayName, categoryId, role: category.role, active: true } });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ ok: false, error: "That username is already taken." });
    console.error("[admin-staff] Request failed:", error.message);
    return res.status(503).json({ ok: false, error: "Staff records could not be updated." });
  }
}