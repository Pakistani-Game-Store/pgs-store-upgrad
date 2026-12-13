import { getDb } from "../../../lib/mongodb";

function serializeProduct(product) {
  return {
    id: product._id.toString(),
    name: product.name,
    description: product.description || "",
    price: product.price,
    priceUSD: Number.isFinite(Number(product.priceUSD)) ? Number(product.priceUSD) : null,
    category: product.category,
    image: product.image || "",
    stock: Number.isFinite(Number(product.stock)) ? Number(product.stock) : 0,
    featured: product.featured === true,
  };
}

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed" });
  }

  try {
    const db = await getDb();
    const products = await db
      .collection("products")
      .find({ active: { $ne: false } })
      .sort({ featured: -1, createdAt: -1 })
      .limit(100)
      .toArray();

    return res.status(200).json({
      ok: true,
      products: products
        .filter((product) =>
          typeof product.name === "string" &&
          product.name.trim() &&
          typeof product.category === "string" &&
          Number.isFinite(Number(product.price)) &&
          Number(product.price) >= 0
        )
        .map(serializeProduct),
    });
  } catch (error) {
    console.error("[products] Failed to load products:", error.message);
    return res.status(503).json({
      ok: false,
      error: "Products are temporarily unavailable",
    });
  }
}
