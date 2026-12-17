// Resolves per-100 g nutrition for an ingredient name, fastest and most
// trusted source first:
//   1. local table (instant)            -> "database"
//   2. USDA FoodData Central (cached)   -> "usda"
//   3. the AI's own estimate            -> "ai-estimate" (shown to the user as such)
//   4. nothing                          -> "none" (not counted, user is told)

import { matchFood, normalize, type Per100g } from "./foods.ts";
import type { NutritionSource } from "./types.ts";

export type Resolved = { per100g: Per100g | null; source: NutritionSource; matchedAs?: string };

const USDA_TIMEOUT_MS = 2500;
const USDA_CACHE_MAX = 1000;
// Results (including "not found") are cached so each name is fetched at most once.
const usdaCache = new Map<string, Per100g | null>();

function isPlausible(p: Partial<Per100g> | null | undefined): p is Per100g {
  if (!p) return false;
  const { kcal, protein, carbs, fat } = p;
  const nums = [kcal, protein, carbs, fat];
  if (!nums.every((n) => typeof n === "number" && Number.isFinite(n) && n >= 0)) return false;
  // Nothing has more than ~900 kcal or more than 100 g of macros per 100 g.
  return kcal! <= 900 && protein! + carbs! + fat! <= 101;
}

type UsdaNutrient = { nutrientId?: number; nutrientNumber?: string; unitName?: string; value?: number };

function pick(nutrients: UsdaNutrient[], ids: number[], numbers: string[], unit?: string): number | undefined {
  const n = nutrients.find(
    (x) =>
      (ids.includes(x.nutrientId ?? -1) || numbers.includes(x.nutrientNumber ?? "")) &&
      (!unit || (x.unitName ?? "").toUpperCase() === unit),
  );
  return typeof n?.value === "number" ? n.value : undefined;
}

const FILLER = new Set(["fresh", "chopped", "sliced", "diced", "minced", "large", "small", "medium", "of", "and", "a", "the"]);

/** True if every meaningful word of `query` appears in the USDA description. */
export function isSameFood(query: string, description: string): boolean {
  const descWords = new Set(normalize(description).split(" "));
  const queryWords = normalize(query)
    .split(" ")
    .filter((w) => w && !FILLER.has(w));
  return queryWords.length > 0 && queryWords.every((w) => descWords.has(w));
}

async function fetchUsda(name: string): Promise<Per100g | null> {
  const key = normalize(name);
  if (usdaCache.has(key)) return usdaCache.get(key)!;

  const apiKey = process.env.USDA_API_KEY || "DEMO_KEY";
  const url =
    "https://api.nal.usda.gov/fdc/v1/foods/search?pageSize=5&dataType=Foundation,SR%20Legacy" +
    `&query=${encodeURIComponent(name)}&api_key=${encodeURIComponent(apiKey)}`;

  let result: Per100g | null = null;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(USDA_TIMEOUT_MS) });
    if (!res.ok) return null; // rate-limited or down: don't cache, try again next time
    const data = (await res.json()) as { foods?: { description?: string; foodNutrients?: UsdaNutrient[] }[] };
    // USDA search always returns *something* ("dragon fruit" -> "Candied fruit"), so only
    // accept a result whose name contains every word of the ingredient name.
    const food = (data.foods ?? []).find((f) => isSameFood(name, f.description ?? ""));
    const nutrients = food?.foodNutrients ?? [];
    const kcal = pick(nutrients, [1008, 2047, 2048], ["208", "957", "958"], "KCAL");
    const candidate = {
      kcal,
      protein: pick(nutrients, [1003], ["203"]) ?? 0,
      carbs: pick(nutrients, [1005], ["205"]) ?? 0,
      fat: pick(nutrients, [1004], ["204"]) ?? 0,
    };
    result = isPlausible(candidate) ? candidate : null;
  } catch {
    return null; // timeout or network error: fall through to the next source
  }

  if (usdaCache.size >= USDA_CACHE_MAX) usdaCache.delete(usdaCache.keys().next().value!);
  usdaCache.set(key, result);
  return result;
}

export async function resolveNutrition(name: string, aiEstimate?: Partial<Per100g> | null): Promise<Resolved> {
  const local = matchFood(name);
  if (local) {
    const matchedAs = normalize(local.name) === normalize(name) ? undefined : local.name;
    return { per100g: local.per100g, source: "database", matchedAs };
  }

  const usda = await fetchUsda(name);
  if (usda) return { per100g: usda, source: "usda" };

  if (isPlausible(aiEstimate)) {
    const { kcal, protein, carbs, fat } = aiEstimate;
    return { per100g: { kcal, protein, carbs, fat }, source: "ai-estimate" };
  }
  return { per100g: null, source: "none" };
}
