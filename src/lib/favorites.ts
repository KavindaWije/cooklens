// Saved recipes. A recipe to save comes from the browser, so it is checked and
// rebuilt field by field before it is stored: nothing unexpected gets in.

import { allRows, getRow, run } from "./db.ts";
import type { Per100g } from "./foods.ts";
import { recipeKey } from "./recipeKey.ts";
import type { NutritionSource, Recipe, RecipeIngredient } from "./types.ts";

export const MAX_FAVORITES = 200;
const MAX_JSON_CHARS = 60_000;
const SOURCES = new Set<NutritionSource>(["database", "usda", "ai-estimate", "none"]);

export type Favorite = { id: number; savedAt: number; recipe: Recipe };

const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const num = (v: unknown, min: number, max: number, fallback: number) => {
  const n = Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

function cleanPer100g(v: unknown): Per100g | null {
  if (!v || typeof v !== "object") return null;
  const p = v as Record<string, unknown>;
  const out = {
    kcal: num(p.kcal, 0, 900, NaN),
    protein: num(p.protein, 0, 100, NaN),
    carbs: num(p.carbs, 0, 100, NaN),
    fat: num(p.fat, 0, 100, NaN),
  };
  return Object.values(out).every(Number.isFinite) ? out : null;
}

export function cleanRecipe(raw: unknown): Recipe | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const title = str(r.title, 120);
  const steps = Array.isArray(r.steps) ? r.steps.map((s) => str(s, 600)).filter(Boolean).slice(0, 15) : [];
  const ingredients: RecipeIngredient[] = (Array.isArray(r.ingredients) ? r.ingredients : [])
    .slice(0, 30)
    .map((x): RecipeIngredient | null => {
      if (!x || typeof x !== "object") return null;
      const i = x as Record<string, unknown>;
      const name = str(i.name, 80);
      if (!name) return null;
      const per100g = cleanPer100g(i.per100g);
      const source = SOURCES.has(i.source as NutritionSource) ? (i.source as NutritionSource) : "none";
      const matchedAs = str(i.matchedAs, 80);
      return {
        name,
        amount: str(i.amount, 60),
        grams: Math.round(num(i.grams, 0, 5000, 0)),
        have: i.have !== false,
        per100g,
        source: per100g ? source : "none",
        ...(matchedAs ? { matchedAs } : {}),
      };
    })
    .filter((i): i is RecipeIngredient => i !== null);

  if (!title || steps.length === 0 || ingredients.length === 0) return null;
  const difficulty = r.difficulty === "medium" || r.difficulty === "hard" ? r.difficulty : "easy";
  return {
    id: str(r.id, 40) || "saved",
    title,
    description: str(r.description, 300),
    timeMinutes: Math.round(num(r.timeMinutes, 1, 600, 30)),
    servings: Math.round(num(r.servings, 1, 12, 2)),
    difficulty,
    tags: Array.isArray(r.tags) ? r.tags.map((t) => str(t, 30)).filter(Boolean).slice(0, 5) : [],
    ingredients,
    steps,
  };
}

type Row = { id: number; recipe_json: string; created_at: number };

export async function listFavorites(userId: number): Promise<Favorite[]> {
  const rows = await allRows<Row>(
    "SELECT id, recipe_json, created_at FROM favorites WHERE user_id = ? ORDER BY created_at DESC, id DESC",
    userId,
  );
  return rows.map((r) => {
    const recipe = JSON.parse(String(r.recipe_json)) as Recipe;
    return { id: Number(r.id), savedAt: Number(r.created_at), recipe: { ...recipe, id: `fav-${r.id}` } };
  });
}

/** Save (or update, if the same recipe is already saved). Returns the favorite id. */
export async function saveFavorite(
  userId: number,
  recipe: Recipe,
): Promise<{ id: number } | { error: string; status: number }> {
  const json = JSON.stringify(recipe);
  if (json.length > MAX_JSON_CHARS) return { error: "This recipe is too large to save.", status: 413 };
  const key = recipeKey(recipe);
  const existing = await getRow<{ id: number }>("SELECT id FROM favorites WHERE user_id = ? AND recipe_key = ?", userId, key);
  if (existing) {
    await run("UPDATE favorites SET recipe_json = ? WHERE id = ?", json, existing.id);
    return { id: Number(existing.id) };
  }
  const counted = await getRow<{ count: number }>("SELECT COUNT(*) AS count FROM favorites WHERE user_id = ?", userId);
  if (Number(counted?.count ?? 0) >= MAX_FAVORITES) {
    return { error: `You can save up to ${MAX_FAVORITES} recipes. Remove some to save more.`, status: 409 };
  }
  const res = await run(
    "INSERT INTO favorites (user_id, recipe_key, recipe_json, created_at) VALUES (?, ?, ?, ?)",
    userId,
    key,
    json,
    Date.now(),
  );
  return { id: res.lastId };
}

export async function deleteFavorite(userId: number, id: number): Promise<boolean> {
  // user_id in the WHERE clause: people can only delete their own favorites.
  return (await run("DELETE FROM favorites WHERE id = ? AND user_id = ?", id, userId)).changes > 0;
}
