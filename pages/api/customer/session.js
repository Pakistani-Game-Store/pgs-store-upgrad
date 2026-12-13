import { getDb } from "../../../lib/mongodb";
import { getCustomerId } from "../../../lib/customer-auth";

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  try {
    const db = await getDb();
    const id = await getCustomerId(req, db);
    if (!id) return res.status(200).json({ ok: true, authenticated: false });
    const user = await db.collection("customers").findOne(
      { _id: id },
      { projection: { name: 1, email: 1, phone: 1, address: 1 } }
    );
    if (!user) return res.status(200).json({ ok: true, authenticated: false });
    return res.status(200).json({ ok: true, authenticated: true, customer: user });
  } catch (error) {
    console.error("[customer-session] Failed:", error.message);
    return res.status(503).json({ ok: false, error: "Account session could not be checked." });
  }
}
