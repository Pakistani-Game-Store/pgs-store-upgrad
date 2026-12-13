import { getDb } from "../../../lib/mongodb";
import { isSameOriginRequest } from "../../../lib/admin-auth";
import { getCustomerId } from "../../../lib/customer-auth";
import crypto from "crypto";
import { ObjectId } from "mongodb";

function cleanText(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }

  if (!isSameOriginRequest(req)) {
    return res.status(403).json({ ok: false, error: "Request origin rejected." });
  }

  const body = req.body || {};
  const name = cleanText(body.name, 100);
  const phone = cleanText(body.phone, 30);
  const address = cleanText(body.address, 500);
  const paymentMethod = body.paymentMethod;
  const rawItems = Array.isArray(body.items) ? body.items : [];

  if (name.length < 2) {
    return res.status(400).json({ ok: false, error: "Enter your full name." });
  }
  if (!/^[+0-9()\s-]{7,30}$/.test(phone)) {
    return res.status(400).json({ ok: false, error: "Enter a valid phone number." });
  }
  if (address.length < 8) {
    return res.status(400).json({ ok: false, error: "Enter a complete delivery address." });
  }
  if (paymentMethod !== "COD") {
    return res.status(400).json({ ok: false, error: "Cash on Delivery is the only active payment method right now." });
  }
  if (!rawItems.length || rawItems.length > 30) {
    return res.status(400).json({ ok: false, error: "Your cart is empty or contains too many items." });
  }

  const quantities = new Map();
  for (const item of rawItems) {
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const qty = Number(item.qty);
    if (!id || !Number.isInteger(qty) || qty < 1 || qty > 99) {
      return res.status(400).json({ ok: false, error: "One or more cart items are invalid." });
    }
    quantities.set(id, (quantities.get(id) || 0) + qty);
    if (quantities.get(id) > 99) {
      return res.status(400).json({ ok: false, error: "Maximum quantity per product is 99." });
    }
  }

  try {
    const db = await getDb();
    const storeSettings = await db.collection("store_settings").findOne({ _id: "store" });
    if (storeSettings?.maintenanceMode) return res.status(503).json({ ok: false, error: "The store is temporarily under maintenance. Please try again later." });
    if (storeSettings?.pauseOrders) return res.status(503).json({ ok: false, error: "New orders are temporarily paused. Please try again later." });
    const ids = Array.from(quantities.keys());
    const databaseIds = ids.map((id) => ObjectId.isValid(id) && String(new ObjectId(id)) === id ? new ObjectId(id) : id);
    const products = await db.collection("products")
      .find({ _id: { $in: databaseIds }, active: { $ne: false } })
      .toArray();

    if (products.length !== ids.length) {
      return res.status(400).json({ ok: false, error: "A product in your cart is no longer available. Please refresh your cart." });
    }

    const productById = new Map(products.map((product) => [String(product._id), product]));
    const items = [];
    let total = 0;

    for (const [id, quantity] of quantities.entries()) {
      const product = productById.get(id);
      const price = Number(product.price);
      if (!Number.isFinite(price) || price < 0 || !product.name) {
        return res.status(400).json({ ok: false, error: "A product in your cart has invalid details. Please contact the store." });
      }
      if (Number.isFinite(Number(product.stock)) && Number(product.stock) < quantity) {
        return res.status(409).json({ ok: false, error: "Not enough stock for " + product.name + ". Please update your cart." });
      }

      const lineTotal = Math.round(price * quantity * 100) / 100;
      total += lineTotal;
      items.push({
        productId: id,
        name: String(product.name).slice(0, 120),
        category: String(product.category || "").slice(0, 80),
        image: typeof product.image === "string" ? product.image.slice(0, 2000) : "",
        unitPrice: price,
        quantity,
        lineTotal,
      });
    }

    total = Math.round(total * 100) / 100;
    const orderNumber = "PGS-" + Date.now().toString(36).toUpperCase() + "-" + crypto.randomBytes(8).toString("hex").toUpperCase();
    const customerId = await getCustomerId(req, db);
    const order = {
      ...(customerId ? { customerId } : {}),
      orderNumber,
      customer: { name, phone, address },
      items,
      total,
      currency: "PKR",
      paymentMethod: "COD",
      paymentStatus: "Pay on delivery",
      status: "Pending",
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    await db.collection("orders").insertOne(order);
    return res.status(201).json({ ok: true, orderNumber, total });
  } catch (error) {
    console.error("[orders] Create failed:", error.message);
    return res.status(503).json({ ok: false, error: "Your order could not be saved. Please try again." });
  }
}
