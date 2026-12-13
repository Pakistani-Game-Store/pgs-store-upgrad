import { getDb } from "../../../lib/mongodb";
import { requireCustomer } from "../../../lib/customer-auth";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  try {
    const db = await getDb();
    const customerId = await requireCustomer(req, res, db);
    if (!customerId) return;
    const orders = await db.collection("orders").find({ customerId })
      .sort({ createdAt: -1 }).limit(100).toArray();
    return res.status(200).json({
      ok: true,
      orders: orders.map((order) => ({
        orderNumber: order.orderNumber,
        status: order.status || "Pending",
        createdAt: order.createdAt,
        updatedAt: order.updatedAt,
        total: order.total,
        currency: order.currency || "PKR",
        paymentMethod: order.paymentMethod,
        items: (order.items || []).map((item) => ({
          name: String(item.name || "").slice(0, 120),
          quantity: Number(item.quantity) || 0,
        })),
      })),
    });
  } catch (error) {
    console.error("[customer-orders] Failed:", error.message);
    return res.status(503).json({ ok: false, error: "Your orders could not be loaded." });
  }
}
