export const DEFAULT_STORE_SETTINGS = {
  _id: "store", maintenanceMode: false, maintenanceTitle: "We’ll be back soon",
  maintenanceMessage: "Our store is temporarily unavailable while we make improvements.",
  reopenNote: "", pauseOrders: false, announcementActive: false, announcement: "",
};
export async function getStoreSettings(db) {
  const saved = await db.collection("store_settings").findOne({ _id: "store" });
  return { ...DEFAULT_STORE_SETTINGS, ...(saved || {}) };
}
export function publicStoreSettings(settings) {
  return {
    maintenanceMode: !!settings.maintenanceMode, maintenanceTitle: settings.maintenanceTitle,
    maintenanceMessage: settings.maintenanceMessage, reopenNote: settings.reopenNote,
    pauseOrders: !!settings.pauseOrders, announcementActive: !!settings.announcementActive,
    announcement: settings.announcement,
  };
}
