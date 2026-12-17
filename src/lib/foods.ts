// Local nutrition table: values per 100 g, based on USDA FoodData Central
// (SR Legacy / Foundation). Looking foods up here is instant and needs no
// network, so the calorie numbers for common foods are both fast and stable.
//
// Row format: [canonical name, kcal, protein g, carbs g, fat g, aliases]
// Canonical names are also sent to the AI so it uses names we can match.

export type Per100g = { kcal: number; protein: number; carbs: number; fat: number };

export type Food = { name: string; per100g: Per100g; aliases: string[] };

type Row = [string, number, number, number, number, string[]?];

const ROWS: Row[] = [
  // Grains, starches (raw/dry unless the name says cooked)
  ["white rice (uncooked)", 365, 7.1, 80, 0.7, ["rice", "white rice", "basmati rice", "jasmine rice", "raw rice", "uncooked rice", "ponni rice", "sona masoori rice"]],
  ["white rice (cooked)", 130, 2.7, 28.2, 0.3, ["cooked rice", "boiled rice", "steamed rice", "leftover rice", "cooked white rice", "cooked basmati rice"]],
  ["brown rice (uncooked)", 367, 7.5, 76.2, 3.2, ["brown rice"]],
  ["brown rice (cooked)", 123, 2.7, 25.6, 1.0, ["cooked brown rice"]],
  ["pasta (dry)", 371, 13, 74.7, 1.5, ["pasta", "spaghetti", "penne", "macaroni", "fusilli", "linguine", "fettuccine", "dry pasta"]],
  ["pasta (cooked)", 158, 5.8, 30.9, 0.9, ["cooked pasta", "cooked spaghetti", "leftover pasta"]],
  ["egg noodles (dry)", 384, 14.2, 71.3, 4.4, ["egg noodles", "noodles", "hakka noodles"]],
  ["rice noodles (dry)", 364, 6, 80, 0.6, ["rice noodles", "rice vermicelli", "vermicelli"]],
  ["instant noodles (dry)", 440, 9, 60, 18, ["instant noodles", "ramen", "maggi", "cup noodles"]],
  ["white bread", 265, 9, 49, 3.2, ["bread", "sandwich bread", "toast", "bread slice", "bun", "burger bun"]],
  ["whole wheat bread", 252, 12.4, 43, 3.5, ["brown bread", "wholemeal bread", "wheat bread"]],
  ["flour tortilla", 306, 8.2, 50.4, 7.9, ["tortilla", "wrap", "tortillas"]],
  ["chapati", 297, 9.8, 46.4, 7.5, ["roti", "phulka", "chapathi", "paratha"]],
  ["rolled oats", 379, 13.2, 67.7, 6.5, ["oats", "oatmeal", "porridge oats"]],
  ["all-purpose flour", 364, 10.3, 76.3, 1.0, ["flour", "maida", "plain flour", "white flour", "wheat flour"]],
  ["whole wheat flour", 340, 13.2, 72, 2.5, ["atta", "wholemeal flour"]],
  ["rice flour", 366, 6, 80.1, 1.4, []],
  ["chickpea flour", 387, 22.4, 57.8, 6.7, ["besan", "gram flour"]],
  ["semolina", 360, 12.7, 72.8, 1.1, ["rava", "sooji", "suji"]],
  ["flattened rice", 346, 6.6, 77.3, 1.2, ["poha", "aval"]],
  ["quinoa (uncooked)", 368, 14.1, 64.2, 6.1, ["quinoa"]],
  ["couscous (dry)", 376, 12.8, 77.4, 0.6, ["couscous"]],
  ["cornstarch", 381, 0.3, 91.3, 0.1, ["corn starch", "corn flour", "cornflour"]],
  ["breadcrumbs", 395, 13.4, 71.9, 5.3, ["bread crumbs", "panko"]],
  ["potato", 77, 2, 17.5, 0.1, ["potatoes", "aloo"]],
  ["sweet potato", 86, 1.6, 20.1, 0.1, ["sweet potatoes", "yam"]],
  ["sweet corn", 86, 3.3, 19, 1.4, ["corn", "corn kernels", "maize"]],

  // Eggs, meat, fish
  ["egg", 143, 12.6, 0.7, 9.5, ["eggs", "whole egg", "boiled egg", "anda"]],
  ["egg white", 52, 10.9, 0.7, 0.2, ["egg whites"]],
  ["chicken breast", 120, 22.5, 0, 2.6, ["boneless chicken", "chicken fillet", "skinless chicken breast"]],
  ["chicken thigh", 121, 19.7, 0, 4.1, ["chicken thighs", "boneless chicken thigh"]],
  ["chicken (with skin)", 215, 18.6, 0, 15.1, ["chicken", "whole chicken", "chicken drumsticks", "chicken legs", "chicken wings"]],
  ["ground beef", 254, 17.2, 0, 20, ["minced beef", "beef mince", "hamburger meat"]],
  ["beef (lean)", 176, 20, 0, 10, ["beef", "steak", "beef steak", "sirloin"]],
  ["pork loin", 143, 21.4, 0, 5.7, ["pork", "pork chop", "pork chops"]],
  ["bacon", 417, 12.6, 1.3, 40, ["bacon strips"]],
  ["ham", 145, 21, 1.5, 5.5, ["sliced ham"]],
  ["lamb", 282, 16.6, 0, 23.4, ["lamb chops", "minced lamb"]],
  ["goat meat", 109, 20.6, 0, 2.3, ["mutton", "goat"]],
  ["salmon", 208, 20.4, 0, 13.4, ["salmon fillet"]],
  ["canned tuna (in water)", 116, 25.5, 0, 0.8, ["tuna", "canned tuna"]],
  ["white fish", 82, 17.8, 0, 0.7, ["fish", "cod", "tilapia", "fish fillet", "basa"]],
  ["shrimp", 85, 20.1, 0, 0.5, ["prawns", "prawn", "shrimps"]],

  // Vegetarian protein, legumes, nuts
  ["tofu (firm)", 144, 17.3, 2.8, 8.7, ["tofu"]],
  ["paneer", 265, 18.3, 1.2, 20.8, ["cottage cheese (paneer)", "indian cottage cheese"]],
  ["cottage cheese", 98, 11.1, 3.4, 4.3, []],
  ["red lentils (dry)", 352, 24.6, 63.4, 1.1, ["lentils", "red lentils", "masoor dal", "dal", "dhal"]],
  ["lentils (cooked)", 116, 9, 20.1, 0.4, ["cooked lentils", "cooked dal"]],
  ["toor dal (dry)", 343, 21.7, 62.8, 1.5, ["toor dal", "arhar dal", "pigeon peas"]],
  ["moong dal (dry)", 347, 23.9, 62.6, 1.2, ["moong dal", "mung beans", "green gram"]],
  ["chickpeas (dry)", 378, 20.5, 63, 6, ["chickpeas", "chana", "garbanzo beans", "kabuli chana"]],
  ["chickpeas (cooked/canned)", 164, 8.9, 27.4, 2.6, ["canned chickpeas", "cooked chickpeas", "boiled chickpeas"]],
  ["kidney beans (cooked/canned)", 127, 8.7, 22.8, 0.5, ["kidney beans", "rajma", "red beans", "canned kidney beans"]],
  ["black beans (cooked/canned)", 132, 8.9, 23.7, 0.5, ["black beans", "canned black beans"]],
  ["peanuts", 567, 25.8, 16.1, 49.2, ["groundnuts", "peanut"]],
  ["peanut butter", 588, 25, 20, 50, []],
  ["almonds", 579, 21.2, 21.6, 49.9, ["almond", "badam"]],
  ["cashews", 553, 18.2, 30.2, 43.9, ["cashew", "cashew nuts", "kaju"]],
  ["walnuts", 654, 15.2, 13.7, 65.2, ["walnut"]],

  // Dairy
  ["milk (whole)", 61, 3.2, 4.8, 3.3, ["milk", "full fat milk", "whole milk"]],
  ["milk (skim)", 34, 3.4, 5, 0.1, ["skim milk", "skimmed milk", "low fat milk"]],
  ["almond milk (unsweetened)", 15, 0.6, 0.6, 1.1, ["almond milk"]],
  ["soy milk", 54, 3.3, 6.3, 1.8, ["soya milk"]],
  ["plain yogurt", 61, 3.5, 4.7, 3.3, ["yogurt", "yoghurt", "curd", "dahi", "plain curd"]],
  ["greek yogurt (nonfat)", 59, 10.2, 3.6, 0.4, ["greek yogurt", "greek yoghurt"]],
  ["cheddar cheese", 403, 24.9, 1.3, 33.1, ["cheddar", "cheese", "cheese slice", "processed cheese"]],
  ["mozzarella", 300, 22.2, 2.2, 22.4, ["mozzarella cheese", "pizza cheese"]],
  ["parmesan", 392, 35.8, 3.2, 25.8, ["parmesan cheese", "parmigiano"]],
  ["feta", 264, 14.2, 4.1, 21.3, ["feta cheese"]],
  ["cream cheese", 342, 6, 4.1, 34, []],
  ["butter", 717, 0.9, 0.1, 81.1, ["salted butter", "unsalted butter"]],
  ["ghee", 876, 0.3, 0, 99.5, ["clarified butter"]],
  ["heavy cream", 340, 2.8, 2.7, 36, ["cream", "fresh cream", "whipping cream", "double cream"]],

  // Fats and oils
  ["vegetable oil", 884, 0, 0, 100, ["oil", "cooking oil", "sunflower oil", "canola oil", "peanut oil", "groundnut oil", "sesame oil", "mustard oil", "rice bran oil"]],
  ["olive oil", 884, 0, 0, 100, ["extra virgin olive oil"]],
  ["coconut oil", 892, 0, 0, 99.1, []],

  // Vegetables (raw)
  ["onion", 40, 1.1, 9.3, 0.1, ["onions", "red onion", "white onion", "shallot", "shallots", "pyaz"]],
  ["tomato", 18, 0.9, 3.9, 0.2, ["tomatoes", "cherry tomatoes", "tamatar"]],
  ["tomato puree", 38, 1.7, 9, 0.2, ["tomato sauce", "crushed tomatoes", "canned tomatoes", "passata"]],
  ["tomato paste", 82, 4.3, 18.9, 0.5, []],
  ["garlic", 149, 6.4, 33.1, 0.5, ["garlic cloves", "garlic clove", "lahsun"]],
  ["ginger", 80, 1.8, 17.8, 0.8, ["fresh ginger", "ginger root", "adrak"]],
  ["ginger garlic paste", 115, 4, 25, 0.7, ["ginger-garlic paste"]],
  ["carrot", 41, 0.9, 9.6, 0.2, ["carrots", "gajar"]],
  ["bell pepper", 26, 1, 6, 0.3, ["capsicum", "red bell pepper", "green bell pepper", "yellow bell pepper", "bell peppers", "pepper"]],
  ["broccoli", 34, 2.8, 6.6, 0.4, []],
  ["cauliflower", 25, 1.9, 5, 0.3, ["gobi"]],
  ["spinach", 23, 2.9, 3.6, 0.4, ["palak", "baby spinach"]],
  ["cabbage", 25, 1.3, 5.8, 0.1, ["green cabbage", "red cabbage"]],
  ["cucumber", 15, 0.7, 3.6, 0.1, ["cucumbers", "kheera"]],
  ["lettuce", 15, 1.4, 2.9, 0.2, ["salad leaves", "romaine", "iceberg lettuce"]],
  ["mushroom", 22, 3.1, 3.3, 0.3, ["mushrooms", "button mushrooms"]],
  ["zucchini", 17, 1.2, 3.1, 0.3, ["courgette"]],
  ["eggplant", 25, 1, 5.9, 0.2, ["brinjal", "aubergine", "baingan"]],
  ["green peas", 81, 5.4, 14.5, 0.4, ["peas", "frozen peas", "matar"]],
  ["green beans", 31, 1.8, 7, 0.2, ["beans", "french beans", "string beans"]],
  ["okra", 33, 1.9, 7.5, 0.2, ["bhindi", "lady finger", "ladies finger"]],
  ["celery", 16, 0.7, 3, 0.2, []],
  ["green chili", 40, 2, 9.5, 0.2, ["chili", "chilli", "green chilli", "green chilies", "jalapeno", "red chili", "fresh chili"]],
  ["coriander leaves", 23, 2.1, 3.7, 0.5, ["cilantro", "coriander", "dhania"]],
  ["mint leaves", 70, 3.8, 14.9, 0.9, ["mint", "pudina"]],
  ["curry leaves", 108, 6.1, 18.7, 1, []],
  ["spring onion", 32, 1.8, 7.3, 0.2, ["green onion", "scallion", "scallions", "spring onions"]],
  ["pumpkin", 26, 1, 6.5, 0.1, []],
  ["beetroot", 43, 1.6, 9.6, 0.2, ["beet", "beets"]],
  ["avocado", 160, 2, 8.5, 14.7, []],
  ["lemon juice", 22, 0.4, 6.9, 0.2, ["lime juice"]],
  ["lemon", 29, 1.1, 9.3, 0.3, ["lime", "lemons", "limes"]],

  // Fruit
  ["banana", 89, 1.1, 22.8, 0.3, ["bananas"]],
  ["apple", 52, 0.3, 13.8, 0.2, ["apples"]],
  ["orange", 47, 0.9, 11.8, 0.1, ["oranges"]],
  ["mango", 60, 0.8, 15, 0.4, ["mangoes"]],
  ["strawberries", 32, 0.7, 7.7, 0.3, ["strawberry"]],
  ["blueberries", 57, 0.7, 14.5, 0.3, ["blueberry"]],
  ["grapes", 69, 0.7, 18.1, 0.2, ["grape"]],
  ["pineapple", 50, 0.5, 13.1, 0.1, []],
  ["coconut (fresh)", 354, 3.3, 15.2, 33.5, ["coconut", "grated coconut", "desiccated coconut"]],
  ["coconut milk (canned)", 197, 2, 2.8, 21.3, ["coconut milk"]],
  ["raisins", 299, 3.1, 79.2, 0.5, ["kishmish"]],

  // Condiments, sweeteners, spices
  ["sugar", 387, 0, 100, 0, ["white sugar", "brown sugar", "jaggery"]],
  ["honey", 304, 0.3, 82.4, 0, []],
  ["salt", 0, 0, 0, 0, ["sea salt", "table salt"]],
  ["water", 0, 0, 0, 0, []],
  ["black pepper", 251, 10.4, 64, 3.3, ["pepper powder", "ground pepper", "black pepper powder"]],
  ["soy sauce", 53, 8.1, 4.9, 0.6, ["soya sauce"]],
  ["ketchup", 101, 1, 27.4, 0.1, ["tomato ketchup"]],
  ["mayonnaise", 680, 1, 0.6, 75, ["mayo"]],
  ["mustard", 60, 3.7, 5.8, 3.3, ["mustard sauce", "dijon mustard"]],
  ["vinegar", 18, 0, 0.9, 0, ["white vinegar", "rice vinegar", "apple cider vinegar"]],
  ["chicken broth", 6, 0.6, 0.4, 0.2, ["chicken stock", "stock", "broth", "vegetable stock", "vegetable broth", "beef stock"]],
  ["turmeric powder", 312, 9.7, 67.1, 3.3, ["turmeric", "haldi"]],
  ["cumin seeds", 375, 17.8, 44.2, 22.3, ["cumin", "jeera", "cumin powder"]],
  ["chili powder", 282, 13.5, 49.7, 14.3, ["red chili powder", "chilli powder", "chili flakes", "paprika", "kashmiri chili powder"]],
  ["garam masala", 379, 14, 50, 15, ["curry powder", "masala"]],
  ["mustard seeds", 508, 26.1, 28.1, 36.2, ["rai"]],
  ["cocoa powder", 228, 19.6, 57.9, 13.7, ["cocoa"]],
  ["dark chocolate", 598, 7.8, 45.9, 42.6, ["chocolate"]],
];

export const FOODS: Food[] = ROWS.map(([name, kcal, protein, carbs, fat, aliases]) => ({
  name,
  per100g: { kcal, protein, carbs, fat },
  aliases: aliases ?? [],
}));

/** Canonical names, given to the AI so it names ingredients in a way we can match. */
export const FOOD_NAMES: string[] = FOODS.map((f) => f.name);

function singular(word: string): string {
  if (word.length > 4 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 4 && word.endsWith("oes")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) return word.slice(0, -1);
  return word;
}

/** Lowercase, drop punctuation, singularize words: "Tomatoes (chopped)" -> "tomato chopped". */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map(singular)
    .join(" ");
}

// Every name and alias, normalized, pointing at its food.
const INDEX = new Map<string, Food>();
for (const food of FOODS) {
  for (const key of [food.name, ...food.aliases]) {
    const k = normalize(key);
    if (k && !INDEX.has(k)) INDEX.set(k, food);
  }
}
const KEYS_BY_LENGTH = [...INDEX.keys()]
  .map((k) => ({ key: k, words: k.split(" ") }))
  .sort((a, b) => b.words.length - a.words.length);

// Describing words that can be ignored when finding an ingredient's main word.
// Cooking states (cooked, dry, raw) are NOT here: they change the calories.
const DESCRIPTORS = new Set([
  "chopped", "diced", "sliced", "minced", "grated", "crushed", "peeled", "fresh", "large", "small",
  "medium", "boneless", "skinless", "finely", "roughly", "whole", "ripe", "frozen", "organic",
]);

/**
 * Find the local food for an ingredient name.
 * 1. exact match on a name or alias;
 * 2. otherwise the longest name/alias found as whole words inside the text that
 *    includes the main (last) word: "chopped red onion" -> onion, "peanut oil" -> oil,
 *    but "fish sauce" does NOT match fish (its main word is "sauce").
 */
export function matchFood(name: string): Food | null {
  const q = normalize(name);
  if (!q) return null;
  const exact = INDEX.get(q);
  if (exact) return exact;

  const qWords = q.split(" ");
  while (qWords.length > 1 && DESCRIPTORS.has(qWords[qWords.length - 1])) qWords.pop();
  const trimmed = INDEX.get(qWords.join(" "));
  if (trimmed) return trimmed;
  let best: { food: Food; len: number; end: number } | null = null;
  for (const { key, words } of KEYS_BY_LENGTH) {
    if (best && words.length < best.len) break;
    for (let i = 0; i + words.length <= qWords.length; i++) {
      let ok = true;
      for (let j = 0; j < words.length; j++) {
        if (qWords[i + j] !== words[j]) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      const end = i + words.length;
      if (end !== qWords.length) continue; // must include the main word
      best = { food: INDEX.get(key)!, len: words.length, end };
      break;
    }
  }
  return best?.food ?? null;
}
