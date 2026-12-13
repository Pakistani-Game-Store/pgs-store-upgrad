import { getDb } from "../../../../lib/mongodb";
import { requireStaffRequest } from "../../../../lib/staff-auth";
import { isSameOriginRequest } from "../../../../lib/admin-auth";
import crypto from "crypto";
import { writeAdminAudit } from "../../../../lib/admin-audit";

function validNumber(value, minimum = 0) {
  return Number.isFinite(Number(value)) && Number(value) >= minimum;
}

export default async function handler(req, res) {
  const staff = await requireStaffRequest(req, res, req.method === "GET" ? "products.view" : "products.create");
  if (!staff) return;

  if (req.method === "GET") {
    try {
      const db = await getDb();
      const products = await db.collection("products")
        .find({})
        .sort({ createdAt: -1 })
        .limit(200)
        .toArray();
      return res.status(200).json({
        ok: true,
        products: products.map((p) => ({
          id: String(p._id),
          name: p.name || "",
          description: p.description || "",
          price: Number(p.price) || 0,
          priceUSD: p.priceUSD ?? "",
          category: p.category || "",
          image: p.image || "",
          stock: Number(p.stock) || 0,
          featured: p.featured === true,
          active: p.active !== false,
        })),
      });
    } catch (error) {
      console.error("[admin-products] Read failed:", error.message);
      return res.status(503).json({ ok: false, error: "Products could not be loaded." });
    }
  }

  if (req.method === "POST") {
    if (!isSameOriginRequest(req)) {
      return res.status(403).json({ ok: false, error: "Request origin rejected." });
    }
    const body = req.body || {};
    const name = typeof body.name === "string" ? body.name.trim() : "";
    const category = typeof body.category === "string" ? body.category.trim() : "";
    if (!name || !category || !validNumber(body.price) || !validNumber(body.stock)) {
      return res.status(400).json({ ok: false, error: "Enter a name, category, valid price and stock." });
    }

    const product = {
      _id: crypto.randomUUID(),
      name: name.slice(0, 120),
      description: typeof body.description === "string" ? body.description.trim().slice(0, 2000) : "",
      price: Number(body.price),
      category: category.slice(0, 80),
      image: typeof body.image === "string" ? body.image.trim().slice(0, 2000) : "",
      stock: Math.floor(Number(body.stock)),
      featured: body.featured === true,
      active: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    if (body.priceUSD !== "" && body.priceUSD !== null && body.priceUSD !== undefined) {
      if (!validNumber(body.priceUSD)) {
        return res.status(400).json({ ok: false, error: "Enter a valid USD price or leave it blank." });
      }
      product.priceUSD = Number(body.priceUSD);
    }

    try {
      const db = await getDb();
      await db.collection("products").insertOne(product);
      await writeAdminAudit(db, staff, "product", product._id, "create", { name: product.name });
      return res.status(201).json({ ok: true, id: product._id });
    } catch (error) {
      console.error("[admin-products] Create failed:", error.message);
      return res.status(503).json({ ok: false, error: "Product could not be saved." });
    }
  }

  res.setHeader("Allow", "GET, POST");
  return res.status(405).json({ ok: false, error: "Method not allowed." });
}
