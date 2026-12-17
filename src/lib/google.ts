// "Continue with Google" using Google's OAuth 2.0 authorization-code flow with
// PKCE (no extra library). Steps:
//   1. /api/auth/google            -> send the user to Google with a random `state`
//                                     and a PKCE challenge (both remembered in a short cookie)
//   2. Google sends them back to   -> /api/auth/google/callback?code=...&state=...
//   3. We check `state`, swap the code (plus the PKCE verifier and our secret) for an
//      ID token directly with Google, check the token's claims, then log the user in.

import { createHash, randomBytes } from "node:crypto";
import { getRow, run, toPublicUser, type PublicUser, type UserRow } from "./db.ts";

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
export const OAUTH_COOKIE = "cl_oauth";
export const OAUTH_COOKIE_MAX_AGE = 10 * 60; // the user has 10 minutes to finish on Google's page

export function googleConfig(): { clientId: string; clientSecret: string } | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

/** Where Google sends users back. Must exactly match a redirect URI set in Google Cloud Console. */
export function redirectUri(req: Request): string {
  const base = process.env.APP_URL?.replace(/\/+$/, "") || new URL(req.url).origin;
  return `${base}/api/auth/google/callback`;
}

/** Only allow redirects to pages on this site ("/saved"), never to other websites. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return "/";
  return next.slice(0, 200);
}

const b64url = (buf: Buffer) => buf.toString("base64url");

export function startGoogleLogin(req: Request, next: string) {
  const config = googleConfig()!;
  const state = b64url(randomBytes(24));
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(createHash("sha256").update(verifier).digest());
  const url = new URL(AUTH_URL);
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: redirectUri(req),
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  // state.verifier.next, kept in an httpOnly cookie until Google sends the user back.
  const cookieValue = `${state}.${verifier}.${encodeURIComponent(safeNext(next))}`;
  return { url: url.toString(), cookieValue };
}

export function readOAuthCookie(value: string | null): { state: string; verifier: string; next: string } | null {
  if (!value) return null;
  const [state, verifier, ...rest] = value.split("."); // the page path itself may contain dots
  const next = rest.join(".");
  if (!state || !verifier) return null;
  return { state, verifier, next: safeNext(decodeURIComponent(next ?? "")) };
}

export type GoogleClaims = { sub: string; email: string; email_verified: boolean; name?: string };

/**
 * Check the ID token's claims. The token comes straight from Google's token
 * endpoint over HTTPS, so (as Google's docs allow) its signature isn't re-checked;
 * who it was issued to, by whom, and when still are.
 */
export function checkIdToken(idToken: string, clientId: string, now = Date.now()): GoogleClaims | null {
  const part = idToken.split(".")[1];
  if (!part) return null;
  let c: Record<string, unknown>;
  try {
    c = JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  const issuerOk = c.iss === "https://accounts.google.com" || c.iss === "accounts.google.com";
  const audienceOk = c.aud === clientId;
  const notExpired = typeof c.exp === "number" && c.exp * 1000 > now;
  if (!issuerOk || !audienceOk || !notExpired) return null;
  if (typeof c.sub !== "string" || typeof c.email !== "string") return null;
  return {
    sub: c.sub,
    email: c.email.toLowerCase(),
    email_verified: c.email_verified === true || c.email_verified === "true",
    name: typeof c.name === "string" ? c.name : undefined,
  };
}

export async function exchangeCode(req: Request, code: string, verifier: string): Promise<GoogleClaims> {
  const config = googleConfig()!;
  const res = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: redirectUri(req),
      grant_type: "authorization_code",
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = (await res.json().catch(() => ({}))) as { id_token?: string; error?: string; error_description?: string };
  if (!res.ok || !data.id_token) {
    console.error("[google] token exchange failed:", data.error, data.error_description);
    throw new Error("token");
  }
  const claims = checkIdToken(data.id_token, config.clientId);
  if (!claims) throw new Error("claims");
  return claims;
}

/**
 * Log in with Google claims:
 * - same Google account seen before   -> that user
 * - Google-verified email of a user   -> link Google to that account
 * - otherwise                         -> new account
 */
export async function findOrCreateGoogleUser(claims: GoogleClaims): Promise<PublicUser | { error: "unverified" }> {
  const bySub = await getRow<UserRow>("SELECT * FROM users WHERE google_sub = ?", claims.sub);
  if (bySub) return toPublicUser(bySub);

  if (!claims.email_verified) return { error: "unverified" };

  const byEmail = await getRow<UserRow>("SELECT * FROM users WHERE email = ?", claims.email);
  if (byEmail) {
    await run("UPDATE users SET google_sub = ? WHERE id = ?", claims.sub, byEmail.id);
    return toPublicUser(byEmail);
  }

  const name = (claims.name?.trim() || claims.email.split("@")[0]).slice(0, 50);
  const res = await run(
    "INSERT INTO users (email, name, password_hash, created_at, google_sub) VALUES (?, ?, '', ?, ?)",
    claims.email,
    name,
    Date.now(),
    claims.sub,
  );
  return { id: res.lastId, email: claims.email, name };
}
