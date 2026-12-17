// GET /api/auth/google?next=/saved  -> redirects to Google's sign-in page
import { isHttps } from "@/lib/auth.ts";
import { googleConfig, OAUTH_COOKIE, OAUTH_COOKIE_MAX_AGE, startGoogleLogin } from "@/lib/google.ts";
import { clientIp, rateLimit } from "@/lib/rateLimit.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!googleConfig()) return Response.redirect(new URL("/?auth_error=google_not_configured", url), 303);
  if (rateLimit(`auth:${clientIp(req)}`, 20)) return Response.redirect(new URL("/?auth_error=too_many", url), 303);

  const { url: googleUrl, cookieValue } = startGoogleLogin(req, url.searchParams.get("next") ?? "/");
  return new Response(null, {
    status: 303,
    headers: {
      Location: googleUrl,
      // SameSite=Lax: sent back to us when Google redirects the browser to the callback.
      "Set-Cookie": `${OAUTH_COOKIE}=${cookieValue}; Path=/api/auth/google; HttpOnly; SameSite=Lax; Max-Age=${OAUTH_COOKIE_MAX_AGE}${isHttps(req) ? "; Secure" : ""}`,
      "Cache-Control": "no-store",
    },
  });
}
