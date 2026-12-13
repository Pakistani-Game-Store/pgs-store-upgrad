import { getDb } from "../../lib/mongodb";
import { isSameOriginRequest } from "../../lib/admin-auth";

function digits(value) {
  return typeof value === "string" ? value.replace(/[^0-9]/g, "") : "";
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  if (!isSameOriginRequest(req)) {
    return res.status(403).json({ ok: false, error: "Request origin rejected." });
  }

  const orderNumber = typeof req.body?.orderNumber === "string"
    ? req.body.orderNumber.trim().toUpperCase().slice(0, 50)
    : "";
  const phone = digits(req.body?.phone);

  if (!/^PGS-[A-Z0-9-]{8,45}$/.test(orderNumber) || phone.length < 7 || phone.length > 20) {
    return res.status(400).json({ ok: false, error: "Enter a valid order number and the phone number used at checkout." });
  }

  try {
    const db = await getDb();
    const order = await db.collection("orders").findOne(
      { orderNumber },
      { projection: { orderNumber: 1, customer: 1, status: 1, createdAt: 1, updatedAt: 1, total: 1, currency: 1, paymentMethod: 1, items: 1 } }
    );
    if (!order || digits(order.customer?.phone) !== phone) {
      return res.status(404).json({ ok: false, error: "We could not find an order matching those details." });
    }

    return res.status(200).json({
      ok: true,
      order: {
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
      },
    });
  } catch (error) {
    console.error("[order-tracking] Lookup failed:", error.message);
    return res.status(503).json({ ok: false, error: "Order tracking is temporarily unavailable. Please try again." });
  }
}
