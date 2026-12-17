// Recipe prompt, request checks, and turning the AI's recipe lines into
// recipes with nutrition attached. Kept apart from the route so it can be tested.

import { FOOD_NAMES, matchFood, normalize, type Per100g } from "./foods.ts";
import { resolveNutrition } from "./nutrition.ts";
import type { Recipe, RecipeIngredient } from "./types.ts";

export const RECIPE_COUNT = 3;
const DIETS = new Set(["any", "vegetarian", "vegan", "eggetarian", "high-protein", "low-carb", "gluten-free", "dairy-free"]);

export type Options = { ingredients: string[]; diet: string; maxTime: number; servings: number };

export function parseOptions(body: unknown): Options | string {
  const b = (body ?? {}) as Record<string, unknown>;
  if (!Array.isArray(b.ingredients)) return "Add some ingredients first.";
  const ingredients = [
    ...new Set(
      b.ingredients
        .filter((x): x is string => typeof x === "string")
        .map((x) => x.trim().toLowerCase().slice(0, 60))
        .filter(Boolean),
    ),
  ];
  if (ingredients.length === 0) return "Add some ingredients first.";
  if (ingredients.length > 40) return "Please use 40 ingredients or fewer.";
  const diet = typeof b.diet === "string" && DIETS.has(b.diet) ? b.diet : "any";
  const maxTime = Number(b.maxTime);
  const servings = Number(b.servings);
  return {
    ingredients: ingredients.sort(),
    diet,
    maxTime: Number.isFinite(maxTime) && maxTime >= 10 && maxTime <= 240 ? Math.round(maxTime) : 0,
    servings: Number.isFinite(servings) && servings >= 1 && servings <= 12 ? Math.round(servings) : 2,
  };
}

export function systemPrompt(o: Options): string {
  const dietRule =
    o.diet === "any"
      ? "No diet restrictions."
      : `Every recipe MUST be ${o.diet}. Never include an ingredient that breaks this.`;
  const timeRule = o.maxTime ? `Every recipe must take at most ${o.maxTime} minutes in total.` : "Any cooking time is fine.";

  return `You are CookLens, a practical home-cooking assistant.
Suggest ${RECIPE_COUNT} different, realistic recipes the user can cook mainly from their ingredients.

Rules:
- Use the user's ingredients as much as possible. Pantry staples are always available: salt, black pepper, water, cooking oil, sugar and common dry spices.
- Any ingredient that is not in the user's list and is not a pantry staple must have "have": false. At most 2 such missing ingredients per recipe.
- ${dietRule}
- ${timeRule}
- Each recipe makes ${o.servings} serving${o.servings > 1 ? "s" : ""}; set "servings" to ${o.servings} and size the amounts for it.
- "grams" is the realistic weight of the ingredient actually used, as a number. Be careful, calories are calculated from it. Useful weights: 1 egg = 50 g, 1 medium onion = 110 g, 1 medium tomato = 120 g, 1 garlic clove = 3 g, 1 tbsp oil = 14 g, 1 tsp spice = 2 g, 1 cup cooked rice = 160 g.
- Rice, pasta, noodles, oats, lentils and dry beans: give the DRY/UNCOOKED weight and use the "(uncooked)"/"(dry)" name, unless the user listed them as cooked or leftover.
- Always list the cooking fat (oil, butter, ghee) with its real amount.
- "amount" is a friendly measure for people, e.g. "2 eggs", "1 cup (185 g)", "1 tbsp".
- For "name", use the exact name from this list when one fits; otherwise use a short common name: ${FOOD_NAMES.join("; ")}
- "est" is your best estimate of that ingredient's kcal, protein, carbs and fat per 100 g (only used if our database has no entry).
- "steps": 4 to 8 short, clear steps.

Output format, strictly: exactly ${RECIPE_COUNT} lines, one recipe per line. Each line is one complete, minified JSON object. No markdown, no code fences, no other text.
Each object: {"title":string,"description":string (one sentence),"timeMinutes":number,"servings":number,"difficulty":"easy"|"medium"|"hard","tags":string[],"ingredients":[{"name":string,"amount":string,"grams":number,"have":boolean,"est":{"kcal":number,"protein":number,"carbs":number,"fat":number}}],"steps":string[]}`;
}

type RawIngredient = { name?: unknown; amount?: unknown; grams?: unknown; have?: unknown; est?: Partial<Per100g> };
type RawRecipe = Record<string, unknown> & { ingredients?: RawIngredient[] };

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

// Always assumed to be in the kitchen (matched by the local food's name).
const PANTRY = new Set([
  "salt", "water", "black pepper", "vegetable oil", "sugar", "turmeric powder", "cumin seeds",
  "chili powder", "garam masala", "mustard seeds",
]);

/**
 * Does the user have this ingredient? Checked in code because the AI gets it wrong
 * ("rice" in the list but "white rice (cooked)" marked missing).
 * Yes if it's a pantry staple, the same local food as something listed, or contains
 * every word of a listed item ("rice" -> "white rice (cooked)", "eggs" -> "egg").
 */
export function userHas(ingredient: string, userItems: string[]): boolean {
  const food = matchFood(ingredient)?.name;
  if (food && PANTRY.has(food)) return true;
  const words = new Set(normalize(ingredient).split(" "));
  return userItems.some((item) => {
    if (food && matchFood(item)?.name === food) return true;
    const itemWords = normalize(item).split(" ").filter(Boolean);
    return itemWords.length > 0 && itemWords.every((w) => words.has(w));
  });
}

/** Validate one recipe line from the AI and attach nutrition data. Returns null if unusable. */
export async function buildRecipe(line: string, o: Options, index: number): Promise<Recipe | null> {
  const text = line.trim().replace(/^```(json)?/, "").replace(/```$/, "").trim();
  if (!text.startsWith("{")) return null;
  let raw: RawRecipe;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }

  const title = str(raw.title, 120);
  const rawIngredients = Array.isArray(raw.ingredients) ? raw.ingredients.slice(0, 30) : [];
  const steps = Array.isArray(raw.steps) ? raw.steps.map((s) => str(s, 600)).filter(Boolean).slice(0, 15) : [];
  if (!title || rawIngredients.length === 0 || steps.length === 0) return null;

  const ingredients: RecipeIngredient[] = await Promise.all(
    rawIngredients
      .filter((i) => str(i?.name, 80))
      .map(async (i): Promise<RecipeIngredient> => {
        const name = str(i.name, 80);
        const nutrition = await resolveNutrition(name, i.est);
        return {
          name,
          amount: str(i.amount, 60),
          grams: Math.round(num(i.grams, 0, 5000, 0)),
          have: userHas(name, o.ingredients),
          ...nutrition,
        };
      }),
  );

  const difficulty = raw.difficulty === "medium" || raw.difficulty === "hard" ? raw.difficulty : "easy";
  return {
    id: `${Date.now().toString(36)}-${index}`,
    title,
    description: str(raw.description, 300),
    timeMinutes: Math.round(num(raw.timeMinutes, 1, 600, 30)),
    servings: Math.round(num(raw.servings, 1, 12, o.servings)),
    difficulty,
    tags: Array.isArray(raw.tags) ? raw.tags.map((t) => str(t, 30)).filter(Boolean).slice(0, 5) : [],
    ingredients,
    steps,
  };
}
