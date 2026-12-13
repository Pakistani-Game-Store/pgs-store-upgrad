import { getDb } from "../../../../lib/mongodb";
import { requireStaffRequest } from "../../../../lib/staff-auth";
import { isSameOriginRequest } from "../../../../lib/admin-auth";
import { writeAdminAudit } from "../../../../lib/admin-audit";

function validNumber(value, minimum = 0) {
  return Number.isFinite(Number(value)) && Number(value) >= minimum;
}

export default async function handler(req, res) {
  const staff = await requireStaffRequest(req, res, req.method === "DELETE" ? "products.delete" : "products.edit");
  if (!staff) return;
  if (!["PATCH", "DELETE"].includes(req.method)) {
    res.setHeader("Allow", "PATCH, DELETE");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  if (!isSameOriginRequest(req)) {
    return res.status(403).json({ ok: false, error: "Request origin rejected." });
  }

  const id = typeof req.query.id === "string" ? req.query.id : "";
  if (!id) return res.status(400).json({ ok: false, error: "Product ID is required." });

  try {
    const db = await getDb();
    const collection = db.collection("products");

    if (req.method === "DELETE") {
      const result = await collection.deleteOne({ _id: id });
      if (!result.deletedCount) return res.status(404).json({ ok: false, error: "Product not found." });
      await writeAdminAudit(db, staff, "product", id, "delete");
      return res.status(200).json({ ok: true });
    }

    const body = req.body || {};
    const update = { updatedAt: new Date() };
    if (body.name !== undefined) {
      if (typeof body.name !== "string" || !body.name.trim()) {
        return res.status(400).json({ ok: false, error: "Product name cannot be empty." });
      }
      update.name = body.name.trim().slice(0, 120);
    }
    if (body.description !== undefined) {
      update.description = String(body.description).trim().slice(0, 2000);
    }
    if (body.category !== undefined) {
      if (typeof body.category !== "string" || !body.category.trim()) {
        return res.status(400).json({ ok: false, error: "Category cannot be empty." });
      }
      update.category = body.category.trim().slice(0, 80);
    }
    if (body.price !== undefined) {
      if (!validNumber(body.price)) return res.status(400).json({ ok: false, error: "Invalid price." });
      update.price = Number(body.price);
    }
    if (body.priceUSD !== undefined) {
      if (body.priceUSD === "" || body.priceUSD === null) {
        update.priceUSD = null;
      } else {
        if (!validNumber(body.priceUSD)) return res.status(400).json({ ok: false, error: "Invalid USD price." });
        update.priceUSD = Number(body.priceUSD);
      }
    }
    if (body.stock !== undefined) {
      if (!validNumber(body.stock)) return res.status(400).json({ ok: false, error: "Invalid stock." });
      update.stock = Math.floor(Number(body.stock));
    }
    if (body.image !== undefined) update.image = String(body.image).trim().slice(0, 2000);
    if (body.featured !== undefined) update.featured = body.featured === true;
    if (body.active !== undefined) update.active = body.active === true;

    const result = await collection.updateOne({ _id: id }, { $set: update });
    if (!result.matchedCount) return res.status(404).json({ ok: false, error: "Product not found." });
    await writeAdminAudit(db, staff, "product", id, "edit", { fields: Object.keys(update) });
    return res.status(200).json({ ok: true });
  } catch (error) {
    console.error("[admin-products] Update failed:", error.message);
    return res.status(503).json({ ok: false, error: "Product could not be updated." });
  }
}
