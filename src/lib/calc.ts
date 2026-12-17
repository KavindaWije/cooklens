// Calorie and macro maths. Pure functions, so they run instantly in the
// browser: when the user edits an amount, totals update with no server call.

import type { Per100g } from "./foods.ts";

export type Nutrients = Per100g;

export const ZERO: Nutrients = { kcal: 0, protein: 0, carbs: 0, fat: 0 };

/** Nutrients in `grams` of a food, given its values per 100 g. */
export function forGrams(per100g: Per100g, grams: number): Nutrients {
  const g = Number.isFinite(grams) && grams > 0 ? grams : 0;
  const f = g / 100;
  return {
    kcal: per100g.kcal * f,
    protein: per100g.protein * f,
    carbs: per100g.carbs * f,
    fat: per100g.fat * f,
  };
}

export function add(a: Nutrients, b: Nutrients): Nutrients {
  return {
    kcal: a.kcal + b.kcal,
    protein: a.protein + b.protein,
    carbs: a.carbs + b.carbs,
    fat: a.fat + b.fat,
  };
}

export function divide(n: Nutrients, by: number): Nutrients {
  const d = by > 0 ? by : 1;
  return { kcal: n.kcal / d, protein: n.protein / d, carbs: n.carbs / d, fat: n.fat / d };
}

export type CalcItem = { grams: number; per100g: Per100g | null };

/** Total for a list of ingredients; items with no nutrition data are counted in `unknown`. */
export function totalFor(items: CalcItem[]): { total: Nutrients; unknown: number } {
  let total = ZERO;
  let unknown = 0;
  for (const item of items) {
    if (!item.per100g) {
      if (item.grams > 0) unknown++;
      continue;
    }
    total = add(total, forGrams(item.per100g, item.grams));
  }
  return { total, unknown };
}

/** Calories are shown rounded to 5 kcal: honest about precision, easy to read. */
export function roundKcal(kcal: number): number {
  return Math.round(kcal / 5) * 5;
}

export function roundGrams(g: number): number {
  return Math.round(g);
}
