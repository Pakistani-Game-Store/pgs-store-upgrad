import { getDb } from "../../../../lib/mongodb";
import { requireStaffRequest } from "../../../../lib/staff-auth";

export default async function handler(req, res) {
  const staff = await requireStaffRequest(req, res, "orders.view");
  if (!staff) return;

  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }

  try {
    const db = await getDb();
    const view = typeof req.query.view === "string" ? req.query.view : "active";
    const filter = view === "trash"
      ? { deletedAt: { $exists: true } }
      : view === "archived"
        ? { archivedAt: { $exists: true }, deletedAt: { $exists: false } }
        : { deletedAt: { $exists: false }, archivedAt: { $exists: false } };
    const orders = await db.collection("orders")
      .find(filter)
      .sort({ createdAt: -1 })
      .limit(200)
      .toArray();

    return res.status(200).json({
      ok: true,
      orders: orders.map((order) => ({
        id: String(order._id),
        orderNumber: order.orderNumber,
        customer: order.customer,
        items: order.items,
        total: order.total,
        currency: order.currency || "PKR",
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        status: order.status,
        createdAt: order.createdAt,
        deletedAt: order.deletedAt || null,
        purgeAt: order.purgeAt || null,
        archivedAt: order.archivedAt || null,
      })),
    });
  } catch (error) {
    console.error("[admin-orders] Read failed:", error.message);
    return res.status(503).json({ ok: false, error: "Orders could not be loaded." });
  }
}
