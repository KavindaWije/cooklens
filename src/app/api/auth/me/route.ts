import { currentUser } from "@/lib/auth.ts";
import { googleConfig } from "@/lib/google.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return Response.json(
    { user: await currentUser(req), googleEnabled: googleConfig() !== null },
    { headers: { "Cache-Control": "no-store" } },
  );
}
