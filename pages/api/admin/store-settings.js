import { getDb } from "../../../lib/mongodb";
import { requireStaffRequest, isSameOriginRequest } from "../../../lib/staff-auth";
import { getStoreSettings, publicStoreSettings } from "../../../lib/store-settings";
import { writeAdminAudit } from "../../../lib/admin-audit";
export default async function handler(req, res) {
  if (!["GET", "PATCH"].includes(req.method)) { res.setHeader("Allow", "GET, PATCH"); return res.status(405).json({ ok: false, error: "Method not allowed." }); }
  if (req.method === "PATCH" && !isSameOriginRequest(req)) return res.status(403).json({ ok: false, error: "Request origin rejected." });
  const owner = await requireStaffRequest(req, res, "store.settings");
  if (!owner) return;
  if (owner.role !== "owner") return res.status(403).json({ ok: false, error: "Only the Owner can change store controls." });
  try {
    const db = await getDb(), collection = db.collection("store_settings");
    if (req.method === "GET") return res.status(200).json({ ok: true, settings: publicStoreSettings(await getStoreSettings(db)) });
    const body = req.body || {}, update = {};
    for (const key of ["maintenanceMode", "pauseOrders", "announcementActive"]) {
      if (typeof body[key] !== "boolean") return res.status(400).json({ ok: false, error: "Invalid value for " + key + "." });
      update[key] = body[key];
    }
    const limits = { maintenanceTitle: 90, maintenanceMessage: 500, reopenNote: 120, announcement: 180 };
    for (const [key, max] of Object.entries(limits)) {
      if (typeof body[key] !== "string" || body[key].length > max) return res.status(400).json({ ok: false, error: "Invalid " + key + "." });
      update[key] = body[key].trim();
    }
    update.updatedAt = new Date(); update.updatedBy = owner.id;
    const before = await getStoreSettings(db);
    await collection.updateOne({ _id: "store" }, { $set: update }, { upsert: true });
    await writeAdminAudit(db, owner, "store_settings", "store", "update", {
      maintenanceMode: update.maintenanceMode, pauseOrders: update.pauseOrders,
      announcementActive: update.announcementActive,
      changed: Object.keys(limits).filter((key) => before[key] !== update[key]),
    });
    return res.status(200).json({ ok: true, settings: publicStoreSettings(await getStoreSettings(db)) });
  } catch (error) {
    console.error("[admin-store-settings] Failed:", error.message);
    return res.status(503).json({ ok: false, error: "Store controls could not be saved." });
  }
}
