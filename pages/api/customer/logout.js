import { isSameOriginRequest } from "../../../lib/admin-auth";
import { clearCustomerCookie, revokeCustomerSession } from "../../../lib/customer-auth";
import { getDb } from "../../../lib/mongodb";

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  if (!isSameOriginRequest(req)) return res.status(403).json({ ok: false, error: "Request origin rejected." });
  try {
    const db = await getDb();
    await revokeCustomerSession(req, db);
  } catch (error) {
    console.error("[customer-logout] Revocation failed:", error.message);
    return res.status(503).json({ ok: false, error: "Could not safely end your session. Please try again." });
  }
  res.setHeader("Set-Cookie", clearCustomerCookie());
  return res.status(200).json({ ok: true });
}
