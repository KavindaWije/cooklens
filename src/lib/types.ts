import type { Per100g } from "./foods.ts";

/** Where an ingredient's nutrition numbers came from, most to least trusted. */
export type NutritionSource = "database" | "usda" | "ai-estimate" | "none";

export type RecipeIngredient = {
  name: string;
  /** Friendly amount for people, e.g. "2 eggs" or "1 cup (185 g)". */
  amount: string;
  /** Weight used for the calorie maths. */
  grams: number;
  /** True if the user said they have it (or it is a pantry staple). */
  have: boolean;
  per100g: Per100g | null;
  source: NutritionSource;
  /** The food it was matched to, when that differs from `name`. */
  matchedAs?: string;
};

export type Recipe = {
  id: string;
  title: string;
  description: string;
  timeMinutes: number;
  servings: number;
  difficulty: "easy" | "medium" | "hard";
  tags: string[];
  ingredients: RecipeIngredient[];
  steps: string[];
};

export type DetectedIngredient = { name: string; confidence: "high" | "medium" | "low" };

/** One line of the /api/recipes NDJSON stream. */
export type RecipeStreamEvent =
  | { type: "recipe"; recipe: Recipe }
  | { type: "error"; message: string }
  | { type: "done"; cached: boolean };
