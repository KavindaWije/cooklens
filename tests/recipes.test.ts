import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRecipe, parseOptions, systemPrompt, type Options } from "../src/lib/recipes.ts";

const opts = parseOptions({ ingredients: ["Egg", "rice", "egg", " onion "], servings: 2 }) as Options;

test("request options are cleaned", () => {
  assert.deepEqual(opts.ingredients, ["egg", "onion", "rice"]);
  assert.equal(opts.diet, "any");
  assert.equal(opts.servings, 2);
  assert.equal(typeof parseOptions({ ingredients: [] }), "string");
  assert.equal((parseOptions({ ingredients: ["x"], diet: "rm -rf" }) as Options).diet, "any");
  assert.match(systemPrompt(opts), /white rice \(uncooked\)/);
});

// A line like the AI is asked to write. All names are in the local table, so no network is used.
const line = JSON.stringify({
  title: "Egg Fried Rice",
  description: "Quick fried rice.",
  timeMinutes: 20,
  servings: 2,
  difficulty: "easy",
  tags: ["quick"],
  ingredients: [
    { name: "white rice (uncooked)", amount: "1 cup (185 g)", grams: 185, have: true, est: { kcal: 360, protein: 7, carbs: 80, fat: 1 } },
    { name: "egg", amount: "2 eggs", grams: 100, have: true },
    { name: "onion", amount: "1 medium", grams: 110, have: true },
    { name: "vegetable oil", amount: "1 tbsp", grams: 14, have: true },
    { name: "soy sauce", amount: "1 tbsp", grams: 16, have: false },
  ],
  steps: ["Cook rice.", "Fry egg.", "Mix."],
});

test("an AI recipe line becomes a recipe with nutrition attached", async () => {
  const r = await buildRecipe(line, opts, 0);
  assert.ok(r);
  assert.equal(r.title, "Egg Fried Rice");
  assert.equal(r.ingredients.length, 5);
  assert.ok(r.ingredients.every((i) => i.source === "database"));
  assert.equal(r.ingredients[4].have, false); // soy sauce: not listed
  assert.equal(r.ingredients[3].have, true); // oil: pantry
  // 185g rice 675 + 100g egg 143 + 110g onion 44 + 14g oil 123.8 + 16g soy 8.5 = 994.5 kcal
  const total = r.ingredients.reduce((s, i) => s + (i.per100g!.kcal * i.grams) / 100, 0);
  assert.equal(Math.round(total), 994);
});

test("code fences are tolerated, junk is rejected", async () => {
  assert.ok(await buildRecipe("```json" + line + "```", opts, 0));
  assert.equal(await buildRecipe("Here are your recipes:", opts, 0), null);
  assert.equal(await buildRecipe('{"title":"No steps","ingredients":[{"name":"egg","grams":50}]}', opts, 0), null);
  assert.equal(await buildRecipe('{"title": "broken', opts, 0), null);
});

test("silly numbers are clamped", async () => {
  const bad = JSON.parse(line);
  bad.ingredients[0].grams = 999999;
  bad.timeMinutes = -4;
  const r = await buildRecipe(JSON.stringify(bad), opts, 0);
  assert.equal(r!.ingredients[0].grams, 5000);
  assert.equal(r!.timeMinutes, 1);
});

test("'have' is decided in code: any form of a listed food, plus pantry staples", async () => {
  const { userHas } = await import("../src/lib/recipes.ts");
  const mine = ["rice", "eggs", "chicken", "onion"];
  assert.equal(userHas("white rice (cooked)", mine), true);
  assert.equal(userHas("white rice (uncooked)", mine), true);
  assert.equal(userHas("egg", mine), true);
  assert.equal(userHas("chicken breast", mine), true);
  assert.equal(userHas("chili powder", mine), true); // pantry spice
  assert.equal(userHas("salt", mine), true);
  assert.equal(userHas("soy sauce", mine), false);
  assert.equal(userHas("tomato", mine), false);
  assert.equal(userHas("spring onion", ["onion"]), true); // contains the listed word
  assert.equal(userHas("chicken thigh", ["chicken breast"]), false);
});
