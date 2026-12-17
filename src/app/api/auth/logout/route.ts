import { clearedCookie, deleteSession, forbidden, isSameOrigin } from "@/lib/auth.ts";

export const runtime = "nodejs";

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  await deleteSession(req);
  return Response.json({ ok: true }, { headers: { "Set-Cookie": clearedCookie(req) } });
}
