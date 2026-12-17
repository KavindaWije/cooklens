import { test } from "node:test";
import assert from "node:assert/strict";
import { FOODS, matchFood } from "../src/lib/foods.ts";
import { divide, forGrams, roundKcal, totalFor } from "../src/lib/calc.ts";

const name = (q: string) => matchFood(q)?.name ?? null;

test("exact names and aliases match", () => {
  assert.equal(name("egg"), "egg");
  assert.equal(name("Eggs"), "egg");
  assert.equal(name("white rice (uncooked)"), "white rice (uncooked)");
  assert.equal(name("cooked rice"), "white rice (cooked)");
  assert.equal(name("capsicum"), "bell pepper");
  assert.equal(name("Tomatoes"), "tomato");
  assert.equal(name("paneer"), "paneer");
});

test("descriptive names match the right food, not a word inside them", () => {
  assert.equal(name("chopped red onion"), "onion");
  assert.equal(name("peanut oil"), "vegetable oil");
  assert.equal(name("chicken stock"), "chicken broth");
  assert.equal(name("coconut milk"), "coconut milk (canned)");
  assert.equal(name("almond milk"), "almond milk (unsweetened)");
  assert.equal(name("egg noodles"), "egg noodles (dry)");
  assert.equal(name("rice noodles"), "rice noodles (dry)");
  assert.equal(name("peanut butter"), "peanut butter");
  assert.equal(name("black pepper"), "black pepper");
  assert.equal(name("red chili powder"), "chili powder");
  assert.equal(name("eggplant"), "eggplant");
  assert.equal(name("cottage cheese"), "cottage cheese");
});

test("describing words are ignored, but the main word must match", () => {
  assert.equal(name("onion, finely chopped"), "onion");
  assert.equal(name("garlic cloves minced"), "garlic");
  assert.equal(name("chicken breast boneless skinless"), "chicken breast");
  assert.equal(name("fish sauce"), null); // not "white fish"
  assert.equal(name("rice cooked"), null); // cooking state matters: don't guess raw rice
  assert.equal(name("potato chips"), null); // not "potato"
});

test("unknown foods do not match", () => {
  assert.equal(name("dragon fruit"), null);
  assert.equal(name(""), null);
});

test("food table values are physically plausible", () => {
  for (const f of FOODS) {
    const { kcal, protein, carbs, fat } = f.per100g;
    assert.ok(kcal >= 0 && kcal <= 900, `${f.name} kcal`);
    assert.ok(protein + carbs + fat <= 101, `${f.name} macros`);
    // Energy from macros (4/4/9 kcal per g) should roughly agree with listed kcal.
    // Exception: very high-fibre spices, where USDA carbs include fibre that gives few calories.
    if (["black pepper", "chili powder", "cocoa powder"].includes(f.name)) continue;
    const fromMacros = protein * 4 + carbs * 4 + fat * 9;
    assert.ok(Math.abs(fromMacros - kcal) <= Math.max(25, kcal * 0.2), `${f.name}: ${kcal} vs ${fromMacros.toFixed(0)}`);
  }
});

test("calorie maths", () => {
  const rice = matchFood("cooked rice")!.per100g; // 130 kcal / 100 g
  const egg = matchFood("egg")!.per100g; // 143 kcal / 100 g
  assert.equal(forGrams(rice, 150).kcal, 195);
  const { total, unknown } = totalFor([
    { grams: 150, per100g: rice },
    { grams: 100, per100g: egg },
    { grams: 20, per100g: null },
  ]);
  assert.equal(Math.round(total.kcal), 338);
  assert.equal(unknown, 1);
  assert.equal(roundKcal(divide(total, 2).kcal), 170);
  assert.equal(forGrams(egg, -5).kcal, 0);
});

test("USDA results must be the same food", async () => {
  const { isSameFood } = await import("../src/lib/nutrition.ts");
  assert.equal(isSameFood("dragon fruit", "Candied fruit"), false);
  assert.equal(isSameFood("fish sauce", "Sauce, fish, ready-to-serve"), true);
  assert.equal(isSameFood("tahini", "Seeds, sesame butter, tahini, type of kernels unspecified"), true);
  assert.equal(isSameFood("fresh jackfruit", "Jackfruit, raw"), true);
  assert.equal(isSameFood("zzqx unknown food", "Oats"), false);
});
