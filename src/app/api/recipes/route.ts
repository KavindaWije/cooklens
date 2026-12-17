// POST /api/recipes  { ingredients: string[], diet?: string, maxTime?: number, servings?: number }
// Streams NDJSON: one {"type":"recipe"} line as soon as each recipe is ready,
// with nutrition data already attached, then {"type":"done"}.
//
// Speed: the AI writes one recipe per line, so the first recipe can be shown
// while the others are still being written. Same request again = cache hit.
// Accuracy: the AI only gives ingredient weights; calories come from the
// nutrition table / USDA (see lib/nutrition.ts), not from the AI.

import { MODEL, fastThinking, getClient, toUserError } from "@/lib/gemini.ts";
import { clientIp, rateLimit, tooMany } from "@/lib/rateLimit.ts";
import { RECIPE_COUNT, buildRecipe, parseOptions, systemPrompt } from "@/lib/recipes.ts";
import type { Recipe, RecipeStreamEvent } from "@/lib/types.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60; // seconds Vercel lets this route run (recipes stream for ~3-15 s)

const CACHE_MAX = 200;
const cache = new Map<string, Recipe[]>();

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const options = parseOptions(body);
  if (typeof options === "string") return Response.json({ error: options }, { status: 400 });

  const cacheKey = JSON.stringify(options);
  const cached = cache.get(cacheKey);

  // Cached answers don't use the AI, so they don't count against the limit.
  if (!cached) {
    const wait = rateLimit(`recipes:${clientIp(req)}`, 15);
    if (wait) return tooMany(wait);
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (event: RecipeStreamEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
        } catch {
          closed = true; // the visitor left; stop sending
        }
      };
      const close = () => {
        if (closed) return;
        closed = true;
        try {
          controller.close();
        } catch {}
      };

      if (cached) {
        for (const recipe of cached) send({ type: "recipe", recipe: { ...recipe, id: `${recipe.id}-c` } });
        send({ type: "done", cached: true });
        close();
        return;
      }

      const recipes: Recipe[] = [];
      let buffer = "";
      // Lines are processed in order; nutrition lookups for one recipe run in parallel.
      const handleLine = async (line: string) => {
        if (recipes.length >= RECIPE_COUNT) return;
        const recipe = await buildRecipe(line, options, recipes.length);
        if (recipe) {
          recipes.push(recipe);
          send({ type: "recipe", recipe });
        }
      };

      try {
        const response = await getClient().models.generateContentStream({
          model: MODEL,
          contents: [{ role: "user", parts: [{ text: `My ingredients: ${options.ingredients.join(", ")}` }] }],
          config: { systemInstruction: systemPrompt(options), thinkingConfig: fastThinking() },
        });
        for await (const chunk of response) {
          buffer += chunk.text ?? "";
          let newline: number;
          while ((newline = buffer.indexOf("\n")) !== -1) {
            const line = buffer.slice(0, newline);
            buffer = buffer.slice(newline + 1);
            await handleLine(line);
          }
        }
        await handleLine(buffer);

        if (recipes.length === 0) {
          send({ type: "error", message: "The AI didn't return any usable recipes. Please try again." });
        } else {
          if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value!);
          cache.set(cacheKey, recipes);
        }
        send({ type: "done", cached: false });
      } catch (err) {
        send({ type: "error", message: toUserError(err).message });
      } finally {
        close();
      }
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" },
  });
}
