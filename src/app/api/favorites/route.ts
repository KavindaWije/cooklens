// GET  /api/favorites            -> { favorites: [{ id, savedAt, recipe }] }
// POST /api/favorites { recipe } -> { id }
import { currentUser, forbidden, isSameOrigin, unauthorized } from "@/lib/auth.ts";
import { cleanRecipe, listFavorites, saveFavorite } from "@/lib/favorites.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const user = await currentUser(req);
  if (!user) return unauthorized();
  return Response.json({ favorites: await listFavorites(user.id) }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  if (!isSameOrigin(req)) return forbidden();
  const user = await currentUser(req);
  if (!user) return unauthorized();
  const body = (await req.json().catch(() => null)) as { recipe?: unknown } | null;
  const recipe = cleanRecipe(body?.recipe);
  if (!recipe) return Response.json({ error: "That recipe couldn't be saved." }, { status: 400 });
  const result = await saveFavorite(user.id, recipe);
  if ("error" in result) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ id: result.id }, { status: 201 });
}
