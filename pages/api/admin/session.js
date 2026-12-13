import { getCurrentStaff } from "../../../lib/staff-auth";

export default async function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  try {
    const user = await getCurrentStaff(req);
    return res.status(200).json({ ok: true, authenticated: !!user, user: user ? {
      id: user.id, username: user.username, displayName: user.displayName,
      role: user.role, permissions: user.permissions,
    } : null });
  } catch {
    return res.status(503).json({ ok: false, authenticated: false, error: "Session could not be checked." });
  }
}
