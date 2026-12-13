import crypto from "crypto";
import { getDb } from "../../../../lib/mongodb";
import { createCustomerCookie } from "../../../../lib/customer-auth";

const STATE_COOKIE = "pgs_google_oauth_state";

function fail(res, reason) {
  return res.redirect(302, "/account?google=" + encodeURIComponent(reason));
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  const cookies = (req.headers.cookie || "").split(";").map((part) => part.trim());
  const stateCookie = cookies.find((part) => part.startsWith(STATE_COOKIE + "="));
  const expectedState = stateCookie ? stateCookie.slice(STATE_COOKIE.length + 1) : "";
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", STATE_COOKIE + "=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" + secure);

  if (req.method !== "GET") return res.status(405).end("Method not allowed");
  if (req.query.error) return fail(res, "cancelled");
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const state = typeof req.query.state === "string" ? req.query.state : "";
  if (!code || !state || !expectedState || state.length !== expectedState.length ||
      !crypto.timingSafeEqual(Buffer.from(state), Buffer.from(expectedState))) {
    return fail(res, "invalid_state");
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const redirectUri = process.env.GOOGLE_REDIRECT_URI;
  if (!clientId || !clientSecret || !redirectUri) return fail(res, "not_configured");

  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });
    const tokens = await tokenResponse.json();
    if (!tokenResponse.ok || !tokens.access_token) {
      // Log only Google's non-secret error metadata; never log the auth code, client secret, or tokens.
      console.error("[customer-google-callback] Google token exchange rejected:", {
        status: tokenResponse.status,
        error: typeof tokens.error === "string" ? tokens.error : "unknown",
        errorDescription: typeof tokens.error_description === "string" ? tokens.error_description : "",
      });
      return fail(res, "token_failed");
    }

    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
      headers: { Authorization: "Bearer " + tokens.access_token },
    });
    const profile = await profileResponse.json();
    if (!profileResponse.ok || !profile.sub || !profile.email ||
        profile.email_verified !== true) return fail(res, "profile_failed");

    const email = String(profile.email).trim().toLowerCase().slice(0, 254);
    const name = String(profile.name || email.split("@")[0]).trim().slice(0, 100);
    const db = await getDb();
    const customers = db.collection("customers");
    await customers.createIndex({ googleId: 1 }, { unique: true, sparse: true });

    let user = await customers.findOne({ googleId: String(profile.sub) });
    if (!user) {
      user = await customers.findOne({ email });
      if (user) {
        if (user.googleId && user.googleId !== String(profile.sub)) return fail(res, "account_conflict");
        await customers.updateOne(
          { _id: user._id, $or: [{ googleId: { $exists: false } }, { googleId: String(profile.sub) }] },
          { $set: { googleId: String(profile.sub), updatedAt: new Date() } }
        );
        user = await customers.findOne({ _id: user._id });
        if (!user || user.googleId !== String(profile.sub)) return fail(res, "account_conflict");
      } else {
        user = {
          _id: crypto.randomUUID(),
          googleId: String(profile.sub),
          name,
          email,
          phone: "",
          address: "",
          createdAt: new Date(),
          updatedAt: new Date(),
        };
        await customers.insertOne(user);
      }
    }

    res.setHeader("Set-Cookie", [
      STATE_COOKIE + "=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0" + secure,
      await createCustomerCookie(user, db),
    ]);
    return res.redirect(302, "/account?google=success");
  } catch (error) {
    if (error && error.code === 11000) return fail(res, "account_conflict");
    console.error("[customer-google-callback] Failed:", error.message);
    return fail(res, "temporarily_unavailable");
  }
}
