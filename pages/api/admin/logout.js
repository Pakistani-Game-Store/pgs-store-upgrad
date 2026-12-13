import { clearAdminCookie, isSameOriginRequest } from "../../../lib/staff-auth";

export default function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "Method not allowed." });
  }
  if (!isSameOriginRequest(req)) {
    return res.status(403).json({ ok: false, error: "Request origin rejected." });
  }
  res.setHeader("Set-Cookie", clearAdminCookie());
  return res.status(200).json({ ok: true });
}
