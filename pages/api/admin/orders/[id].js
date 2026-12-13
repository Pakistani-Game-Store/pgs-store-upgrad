import { getDb } from "../../../../lib/mongodb";
import { requireStaffRequest } from "../../../../lib/staff-auth";
import { isSameOriginRequest } from "../../../../lib/admin-auth";
import { ObjectId } from "mongodb";
import { writeAdminAudit } from "../../../../lib/admin-audit";

const ALLOWED_STATUSES = ["Pending", "Confirmed", "Shipped", "Delivered", "Cancelled"];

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

  const id = typeof req.query.id === "string" ? req.query.id : "";
  const status = req.body && req.body.status;
  const action = req.body && req.body.action;
  if (!id || (!ALLOWED_STATUSES.includes(status) && !["archive", "trash", "restore"].includes(action))) {
    return res.status(400).json({ ok: false, error: "Invalid order action or status." });
  }

  try {
    const db = await getDb();
    const orderId = ObjectId.isValid(id) && String(new ObjectId(id)) === id ? new ObjectId(id) : id;
    const orders = db.collection("orders");
    // MongoDB TTL removes soft-deleted orders automatically 30 days after purgeAt.
    await orders.createIndex({ purgeAt: 1 }, { expireAfterSeconds: 0, name: "orders_recycle_bin_ttl" });
    let update;
    if (action === "trash") {
      const now = new Date();
      update = { $set: { deletedAt: now, purgeAt: new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000), updatedAt: now } };
    } else if (action === "archive") {
      update = { $set: { archivedAt: new Date(), updatedAt: new Date() } };
    } else if (action === "restore") {
      update = { $unset: { deletedAt: "", purgeAt: "", archivedAt: "" }, $set: { updatedAt: new Date() } };
    } else {
      update = { $set: { status, updatedAt: new Date() } };
    }
    const filter = action === "restore"
      ? { _id: orderId, $or: [{ deletedAt: { $exists: true } }, { archivedAt: { $exists: true } }] }
      : { _id: orderId, deletedAt: { $exists: false }, archivedAt: { $exists: false } };
    if ((action === "archive" || action === "trash")) filter.status = "Cancelled";
    const result = await orders.updateOne(filter, update);
    if (!result.matchedCount) {
      return res.status(404).json({ ok: false, error: "Order not found." });
    }
    await writeAdminAudit(db, staff, "order", id, action || "status_update", status ? { status } : {});
    return res.status(200).json({ ok: true, status: status || undefined, action: action || undefined });
  } catch (error) {
    console.error("[admin-orders] Update failed:", error.message);
    return res.status(503).json({ ok: false, error: "Order status could not be updated." });
  }
}
