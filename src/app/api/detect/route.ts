// POST /api/detect  { image: "<base64 jpeg/png/webp>", mimeType: "image/jpeg" }
// -> { ingredients: [{ name, confidence }] }
// The browser resizes photos before sending, so requests stay small and fast.

import { MODEL, fastThinking, getClient, toUserError } from "@/lib/gemini.ts";
import { clientIp, rateLimit, tooMany } from "@/lib/rateLimit.ts";
import type { DetectedIngredient } from "@/lib/types.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30; // seconds Vercel lets this route run

const MAX_BASE64_CHARS = 4_000_000; // about 3 MB of image data (Vercel rejects requests over 4.5 MB)
const MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const PROMPT = `List the food ingredients you can see in this photo that someone could cook with.
- Use short, common names in singular form: "egg", "tomato", "chicken breast", "spinach".
- For packaged food with a readable label, name the food inside ("coconut milk", "basmati rice").
- If a cooked dish is shown, list its main ingredients.
- Ignore containers, utensils, drinks you cannot cook with, and anything that is not food.
- confidence: "high" if clearly visible, "medium" if likely, "low" if you are guessing.
- If there is no food, return an empty list.`;

const SCHEMA = {
  type: "object",
  properties: {
    ingredients: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          confidence: { type: "string", enum: ["high", "medium", "low"] },
        },
        required: ["name", "confidence"],
      },
    },
  },
  required: ["ingredients"],
};

export async function POST(req: Request) {
  const wait = rateLimit(`detect:${clientIp(req)}`, 20);
  if (wait) return tooMany(wait);

  let body: { image?: unknown; mimeType?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request." }, { status: 400 });
  }
  const image = typeof body.image === "string" ? body.image.replace(/^data:[^,]*,/, "") : "";
  const mimeType = typeof body.mimeType === "string" ? body.mimeType : "image/jpeg";
  if (!image) return Response.json({ error: "No image was sent." }, { status: 400 });
  if (image.length > MAX_BASE64_CHARS) return Response.json({ error: "The image is too large." }, { status: 413 });
  if (!MIME_TYPES.has(mimeType)) return Response.json({ error: "Please use a JPEG, PNG or WebP image." }, { status: 415 });

  try {
    const res = await getClient().models.generateContent({
      model: MODEL,
      contents: [{ role: "user", parts: [{ inlineData: { mimeType, data: image } }, { text: PROMPT }] }],
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: SCHEMA,
        thinkingConfig: fastThinking(),
      },
    });

    const parsed = JSON.parse(res.text ?? "{}") as { ingredients?: DetectedIngredient[] };
    const seen = new Set<string>();
    const ingredients: DetectedIngredient[] = [];
    for (const item of parsed.ingredients ?? []) {
      const name = String(item?.name ?? "").trim().toLowerCase().slice(0, 60);
      if (!name || seen.has(name)) continue;
      seen.add(name);
      const confidence = item.confidence === "low" || item.confidence === "medium" ? item.confidence : "high";
      ingredients.push({ name, confidence });
    }
    return Response.json({ ingredients: ingredients.slice(0, 40) });
  } catch (err) {
    const { status, message } = toUserError(err);
    return Response.json({ error: message }, { status });
  }
}
