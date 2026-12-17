// A short fingerprint of a recipe (title + ingredient names), used by both the
// browser and the server to tell whether a recipe is already saved.

import type { Recipe } from "./types.ts";

export function recipeKey(recipe: Pick<Recipe, "title" | "ingredients">): string {
  const text = [
    recipe.title.trim().toLowerCase(),
    ...recipe.ingredients.map((i) => i.name.trim().toLowerCase()).sort(),
  ].join("|");
  // FNV-1a, 32-bit, twice with different seeds -> 16 hex characters.
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193 ^ text.length;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ c, 0x5bd1e995) >>> 0;
  }
  return h1.toString(16).padStart(8, "0") + h2.toString(16).padStart(8, "0");
}
