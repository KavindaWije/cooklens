import { createSession, hashPassword, isSameOrigin, forbidden, sessionCookie, validateSignup } from "@/lib/auth.ts";
import { getRow, run, toPublicUser } from "@/lib/db.ts";
import { clientIp, rateLimit, tooMany } from "@/lib/rateLimit.ts";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  const wait = rateLimit(`auth:${clientIp(req)}`, 10);
  if (wait) return tooMany(wait);

  const input = validateSignup(await req.json().catch(() => null));
  if (typeof input === "string") return Response.json({ error: input }, { status: 400 });

  if (await getRow("SELECT 1 FROM users WHERE email = ?", input.email)) {
    return Response.json({ error: "An account with this email already exists. Try logging in." }, { status: 409 });
  }
  const passwordHash = await hashPassword(input.password);
  const res = await run(
    "INSERT INTO users (email, name, password_hash, created_at) VALUES (?, ?, ?, ?)",
    input.email,
    input.name,
    passwordHash,
    Date.now(),
  ).catch((err: unknown) => {
    // Two sign-ups with the same email at the same moment: the UNIQUE rule stops the second.
    if (String(err).includes("UNIQUE")) return null;
    throw err;
  });
  if (!res) return Response.json({ error: "An account with this email already exists. Try logging in." }, { status: 409 });
  const id = res.lastId;
  const { token, maxAge } = await createSession(id);
  return Response.json(
    { user: toPublicUser({ id, email: input.email, name: input.name }) },
    { status: 201, headers: { "Set-Cookie": sessionCookie(req, token, maxAge) } },
  );
}
