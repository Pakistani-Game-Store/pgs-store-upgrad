import crypto from "crypto";
import { isSameOriginRequest } from "../../../lib/admin-auth";

const STATE_COOKIE = "pgs_google_oauth_state";

export default function handler(req, res) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).end("Method not allowed");
  }
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!clientId || !redirectUri) return res.redirect(302, "/account?google=not_configured");
  const state = crypto.randomBytes(32).toString("hex");
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", STATE_COOKIE + "=" + state + "; Path=/; HttpOnly; SameSite=Lax; Max-Age=600" + secure);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });
  return res.redirect(302, "https://accounts.google.com/o/oauth2/v2/auth?" + params.toString());
}
