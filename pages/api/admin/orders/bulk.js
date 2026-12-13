import { getDb } from "../../../../lib/mongodb";
import { requireStaffRequest } from "../../../../lib/staff-auth";
import { isSameOriginRequest } from "../../../../lib/admin-auth";
import { ObjectId } from "mongodb";
import { writeAdminAudit } from "../../../../lib/admin-audit";

const ALLOWED_STATUSES = ["Pending", "Confirmed", "Shipped", "Delivered", "Cancelled"];
const ALLOWED_ACTIONS = ["status", "archive", "trash", "restore"];

function normalizeId(id) {
  if (typeof id !== "string" || !id.trim()) return null;
  const value = id.trim();
  return ObjectId.isValid(value) && String(new ObjectId(value)) === value ? new ObjectId(value) : value;
}

export default async function handler(req, res) {
  const requestedAction = req.body && req.body.action;
  const permission = requestedAction === "archive" ? "orders.archive" : requestedAction === "trash" ? "orders.delete" : requestedAction === "restore" ? "orders.restore" : "orders.update";
  const staff = await requireStaffRequest(req, res, permission);
  if (!staff) return;

  if (req.method !== "PATCH") {
    res.setHeader("Allow", "PATCH");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  if (!isSameOriginRequest(req)) {
    return res.status(403).json({ ok: false, error: "Request origin rejected." });
  }

  const body = req.body || {};
  const action = body.action;
  const status = body.status;
  if (!ALLOWED_ACTIONS.includes(action) || (action === "status" && !ALLOWED_STATUSES.includes(status))) {
    return res.status(400).json({ ok: false, error: "Invalid bulk order action or status." });
  }
  if (!Array.isArray(body.ids) || body.ids.length < 1 || body.ids.length > 100) {
    return res.status(400).json({ ok: false, error: "Select between 1 and 100 orders per bulk action." });
  }

  const ids = [...new Set(body.ids.map(normalizeId).filter(Boolean))];
  if (!ids.length) return res.status(400).json({ ok: false, error: "No valid order IDs were supplied." });

  try {
    const db = await getDb();
    const orders = db.collection("orders");
    await orders.createIndex({ purgeAt: 1 }, { expireAfterSeconds: 0, name: "orders_recycle_bin_ttl" });

    const activeFilter = { _id: { $in: ids }, deletedAt: { $exists: false }, archivedAt: { $exists: false } };
    let filter;
    let update;
    const now = new Date();

    if (action === "status") {
      filter = activeFilter;
      update = { $set: { status, updatedAt: now } };
    } else if (action === "archive") {
      filter = { ...activeFilter, status: "Cancelled" };
      update = { $set: { archivedAt: now, updatedAt: now } };
    } else if (action === "trash") {
      filter = { ...activeFilter, status: "Cancelled" };
      update = { $set: { deletedAt: now, purgeAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } };
    } else {
      filter = {
        _id: { $in: ids },
        $or: [{ deletedAt: { $exists: true } }, { archivedAt: { $exists: true } }],
      };
      update = { $unset: { deletedAt: "", purgeAt: "", archivedAt: "" }, $set: { updatedAt: now } };
    }

    const result = await orders.updateMany(filter, update);
    const updated = result.matchedCount || 0;
    const skipped = ids.length - updated;
    await writeAdminAudit(db, staff, "orders", ids.join(","), "bulk_" + action, { ids: ids.map(String), status: status || null, updated, skipped });
    return res.status(200).json({
      ok: true,
      updated,
      skipped,
      message: skipped
        ? updated + " orders updated; " + skipped + " were skipped because they no longer matched the action."
        : updated + " orders updated successfully.",
    });
  } catch (error) {
    console.error("[admin-orders-bulk] Update failed:", error.message);
    return res.status(503).json({ ok: false, error: "Bulk order action could not be completed." });
  }
}
