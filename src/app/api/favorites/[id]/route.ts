// DELETE /api/favorites/:id
import { currentUser, forbidden, isSameOrigin, unauthorized } from "@/lib/auth.ts";
import { deleteFavorite } from "@/lib/favorites.ts";

export const runtime = "nodejs";

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isSameOrigin(req)) return forbidden();
  const user = await currentUser(req);
  if (!user) return unauthorized();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) return Response.json({ error: "Not found." }, { status: 404 });
  if (!(await deleteFavorite(user.id, id))) return Response.json({ error: "Not found." }, { status: 404 });
  return Response.json({ ok: true });
}
