import { test } from "node:test";
import assert from "node:assert/strict";
import type { Recipe } from "../src/lib/types.ts";

process.env.DATABASE_PATH = ":memory:"; // never touch the real database in tests

const { hashPassword, verifyPassword, validateSignup } = await import("../src/lib/auth.ts");
const { cleanRecipe, saveFavorite, listFavorites, deleteFavorite } = await import("../src/lib/favorites.ts");
const { recipeKey } = await import("../src/lib/recipeKey.ts");
const { run } = await import("../src/lib/db.ts");

test("passwords are hashed, salted and verified", async () => {
  const h1 = await hashPassword("correct horse");
  const h2 = await hashPassword("correct horse");
  assert.ok(h1.startsWith("scrypt$"));
  assert.ok(!h1.includes("correct horse"));
  assert.notEqual(h1, h2); // different salt every time
  assert.equal(await verifyPassword("correct horse", h1), true);
  assert.equal(await verifyPassword("wrong horse", h1), false);
  assert.equal(await verifyPassword("x", "garbage"), false);
});

test("sign-up input is checked", () => {
  assert.equal(typeof validateSignup({ name: "", email: "a@b.co", password: "12345678" }), "string");
  assert.equal(typeof validateSignup({ name: "A", email: "not-an-email", password: "12345678" }), "string");
  assert.equal(typeof validateSignup({ name: "A", email: "a@b.co", password: "short" }), "string");
  assert.deepEqual(validateSignup({ name: " Sam ", email: " Sam@Example.COM ", password: "12345678" }), {
    name: "Sam",
    email: "sam@example.com",
    password: "12345678",
  });
});

const recipe: Recipe = {
  id: "x",
  title: "Egg Fried Rice",
  description: "Quick.",
  timeMinutes: 20,
  servings: 2,
  difficulty: "easy",
  tags: ["quick"],
  ingredients: [
    { name: "egg", amount: "2 eggs", grams: 100, have: true, per100g: { kcal: 143, protein: 12.6, carbs: 0.7, fat: 9.5 }, source: "database" },
    { name: "white rice (uncooked)", amount: "1 cup", grams: 185, have: true, per100g: { kcal: 365, protein: 7.1, carbs: 80, fat: 0.7 }, source: "database" },
  ],
  steps: ["Cook.", "Eat."],
};

test("saved recipes from the browser are cleaned before storing", () => {
  const evil = structuredClone(recipe);
  Object.assign(evil, { isAdmin: true });
  evil.ingredients[0].per100g!.kcal = 99999; // impossible value
  Object.assign(evil.ingredients[1], { source: "<script>" });
  const clean = cleanRecipe(evil)!;
  assert.equal("isAdmin" in clean, false);
  assert.equal(clean.ingredients[0].per100g!.kcal, 900);
  assert.equal(clean.ingredients[1].source, "none");
  assert.equal(cleanRecipe({ title: "no steps", ingredients: [], steps: [] }), null);
  assert.equal(cleanRecipe("nope"), null);
});

test("recipe key ignores amounts and ingredient order", () => {
  const edited = structuredClone(recipe);
  edited.ingredients[0].grams = 150;
  edited.ingredients.reverse();
  assert.equal(recipeKey(edited), recipeKey(recipe));
  assert.notEqual(recipeKey({ ...recipe, title: "Other" }), recipeKey(recipe));
});

test("favorites: save, update, list, and only the owner can delete", async () => {
  const add = (email: string, name: string) =>
    run("INSERT INTO users (email, name, password_hash, created_at) VALUES (?, ?, 'x', 0)", email, name);
  const alice = (await add("alice@test.co", "Alice")).lastId;
  const bob = (await add("bob@test.co", "Bob")).lastId;

  const clean = cleanRecipe(recipe)!;
  const first = await saveFavorite(alice, clean);
  assert.ok("id" in first);

  // Saving the same recipe again with new amounts updates it instead of duplicating.
  const edited = structuredClone(clean);
  edited.ingredients[0].grams = 150;
  const again = await saveFavorite(alice, edited);
  assert.ok("id" in again && again.id === first.id);
  const list = await listFavorites(alice);
  assert.equal(list.length, 1);
  assert.equal(list[0].recipe.ingredients[0].grams, 150);

  assert.equal((await listFavorites(bob)).length, 0); // Bob can't see Alice's
  assert.equal(await deleteFavorite(bob, first.id), false); // ...or delete them
  assert.equal(await deleteFavorite(alice, first.id), true);
  assert.equal((await listFavorites(alice)).length, 0);
});
