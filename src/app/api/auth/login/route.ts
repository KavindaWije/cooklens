import { createSession, dummyPasswordHash, forbidden, isSameOrigin, sessionCookie, verifyPassword } from "@/lib/auth.ts";
import { getRow, toPublicUser, type UserRow } from "@/lib/db.ts";
import { clientIp, rateLimit, tooMany } from "@/lib/rateLimit.ts";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  const wait = rateLimit(`auth:${clientIp(req)}`, 10);
  if (wait) return tooMany(wait);

  const body = (await req.json().catch(() => ({}))) as { email?: unknown; password?: unknown };
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password.slice(0, 200) : "";
  if (!email || !password) return Response.json({ error: "Enter your email and password." }, { status: 400 });

  const user = await getRow<UserRow>("SELECT * FROM users WHERE email = ?", email);
  // Check a password even when the email is unknown, so both cases take the same time.
  const ok = await verifyPassword(password, user?.password_hash ? String(user.password_hash) : await dummyPasswordHash());
  if (!user || !ok) return Response.json({ error: "Email or password is incorrect." }, { status: 401 });

  const { token, maxAge } = await createSession(Number(user.id));
  return Response.json({ user: toPublicUser(user) }, { headers: { "Set-Cookie": sessionCookie(req, token, maxAge) } });
}
