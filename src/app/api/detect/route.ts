// POST /api/detect  { image: "<base64 jpeg/png/webp>", mimeType: "image/jpeg" }
// -> { ingredients: [{ name, confidence }] }
// The browser resizes photos before sending, so requests stay small and fast.

import { MediaResolution } from "@google/genai";
import { FOOD_NAMES } from "@/lib/foods.ts";
import { VISION_MODEL, getClient, toUserError, visionThinking } from "@/lib/gemini.ts";
import { clientIp, rateLimit, tooMany } from "@/lib/rateLimit.ts";
import type { DetectedIngredient } from "@/lib/types.ts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30; // seconds Vercel lets this route run

const MAX_BASE64_CHARS = 4_000_000; // about 3 MB of image data (Vercel rejects requests over 4.5 MB)
const MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

const PROMPT = `You identify cooking ingredients in a photo for a recipe app. Accuracy matters more than length.

First look over the whole photo carefully: the foreground, the background, inside bowls, baskets, bags, jars and cans, and any readable labels. Then list every distinct food someone could cook with.

Naming:
- Short, common English name, singular, with no brackets or notes: "egg", "tomato", "red onion", "chicken thigh".
- Be as specific as the photo allows ("red onion" not "onion" if clearly red; "rolled oats" not "grain"), but never invent detail you cannot see.
- When one of these known names fits, use it exactly: ${FOOD_NAMES.join("; ")}.
- Packets, cans, jars and bags: read the label (translate it to English) and name the food inside, e.g. "tomato paste", "stock cube", "basmati rice".
- Spices and powders: judge by colour and texture (turmeric bright yellow, chili powder deep red, cumin seeds small, brown and ridged). Use medium or low confidence when two look alike.
- A cooked dish: list its main visible ingredients.

Do not list:
- Plates, bowls, utensils, packaging itself, or drinks you cannot cook with.
- Anything you cannot actually see. Don't guess ingredients that might be hidden.
- The same food twice. Different cuts or pieces of one meat are one item (e.g. "chicken").

confidence: "high" = clearly identifiable; "medium" = probably this; "low" = unsure.
Order the list from most prominent to least. If there is no food, return an empty list.`;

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

// Pieces of one meat ("chicken breast" + "chicken") count as one ingredient.
const MEATS = new Set(["chicken", "beef", "pork", "lamb", "mutton", "goat", "turkey", "duck", "fish"]);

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
      model: VISION_MODEL,
      contents: [{ role: "user", parts: [{ inlineData: { mimeType, data: image } }, { text: PROMPT }] }],
      config: {
        responseMimeType: "application/json",
        responseJsonSchema: SCHEMA,
        thinkingConfig: visionThinking(),
        // Look at the photo in more detail (small items, labels).
        mediaResolution: MediaResolution.MEDIA_RESOLUTION_HIGH,
      },
    });

    const parsed = JSON.parse(res.text ?? "{}") as { ingredients?: DetectedIngredient[] };
    const seen = new Set<string>();
    const ingredients: DetectedIngredient[] = [];
    for (const item of parsed.ingredients ?? []) {
      const name = String(item?.name ?? "").trim().toLowerCase().slice(0, 60);
      const meat = name.split(" ")[0];
      const key = MEATS.has(meat) ? `meat:${meat}` : name;
      if (!name || seen.has(key)) continue;
      seen.add(key);
      const confidence = item.confidence === "low" || item.confidence === "medium" ? item.confidence : "high";
      ingredients.push({ name, confidence });
    }
    return Response.json({ ingredients: ingredients.slice(0, 40) });
  } catch (err) {
    const { status, message } = toUserError(err);
    return Response.json({ error: message }, { status });
  }
}
