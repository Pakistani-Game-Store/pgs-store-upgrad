import { getDb } from "../../lib/mongodb";
import { getStoreSettings, publicStoreSettings } from "../../lib/store-settings";
export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") { res.setHeader("Allow", "GET"); return res.status(405).json({ ok: false, error: "Method not allowed." }); }
  try {
    const db = await getDb();
    return res.status(200).json({ ok: true, settings: publicStoreSettings(await getStoreSettings(db)) });
  } catch (error) {
    console.error("[store-settings-public] Failed:", error.message);
    return res.status(503).json({ ok: false, error: "Store status is temporarily unavailable." });
  }
}
