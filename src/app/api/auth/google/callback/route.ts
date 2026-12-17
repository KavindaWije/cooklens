// GET /api/auth/google/callback?code=...&state=...  (Google sends the user here)
import { timingSafeEqual } from "node:crypto";
import { createSession, isHttps, readCookie, sessionCookie } from "@/lib/auth.ts";
import { exchangeCode, findOrCreateGoogleUser, googleConfig, OAUTH_COOKIE, readOAuthCookie } from "@/lib/google.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function sameString(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const clearOAuth = `${OAUTH_COOKIE}=; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=0${isHttps(req) ? "; Secure" : ""}`;
  const fail = (reason: string) =>
    new Response(null, {
      status: 303,
      headers: { Location: `/?auth_error=${reason}`, "Set-Cookie": clearOAuth, "Cache-Control": "no-store" },
    });

  if (!googleConfig()) return fail("google_not_configured");
  if (url.searchParams.get("error")) return fail("google_cancelled"); // user pressed Cancel on Google's page

  const saved = readOAuthCookie(readCookie(req, OAUTH_COOKIE));
  const state = url.searchParams.get("state") ?? "";
  const code = url.searchParams.get("code") ?? "";
  // The state must match the one we created: proves this login was started on this browser.
  if (!saved || !code || !sameString(state, saved.state)) return fail("google_expired");

  let claims;
  try {
    claims = await exchangeCode(req, code, saved.verifier);
  } catch {
    return fail("google_failed");
  }

  const user = await findOrCreateGoogleUser(claims);
  if ("error" in user) return fail("google_unverified");

  const { token, maxAge } = await createSession(user.id);
  const headers = new Headers({ Location: saved.next, "Cache-Control": "no-store" });
  headers.append("Set-Cookie", sessionCookie(req, token, maxAge));
  headers.append("Set-Cookie", clearOAuth);
  return new Response(null, { status: 303, headers });
}
