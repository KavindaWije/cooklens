"use client";

import { useMemo, useState } from "react";
import { divide, forGrams, roundKcal, totalFor } from "@/lib/calc.ts";
import type { NutritionSource, Recipe } from "@/lib/types.ts";
import { useAuth } from "./AuthProvider.tsx";
import { ClockIcon, FlameIcon, HeartIcon, UsersIcon } from "./icons.tsx";

const SOURCE_LABEL: Record<NutritionSource, { mark: string; title: string }> = {
  database: { mark: "✓", title: "From the CookLens nutrition table (USDA data)" },
  usda: { mark: "U", title: "Looked up in USDA FoodData Central" },
  "ai-estimate": { mark: "≈", title: "AI estimate: not found in the nutrition databases" },
  none: { mark: "?", title: "No nutrition data: not counted in the total" },
};

const DAILY_KCAL = 2000;

function KcalRing({ kcal }: { kcal: number }) {
  const pct = Math.min(1, kcal / DAILY_KCAL);
  const r = 42;
  const c = 2 * Math.PI * r;
  return (
    <div className="ring" title={`${Math.round(pct * 100)}% of a ${DAILY_KCAL.toLocaleString()} kcal day`}>
      <svg viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r={r} className="ring-track" />
        <circle
          cx="50"
          cy="50"
          r={r}
          className="ring-fill"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          transform="rotate(-90 50 50)"
        />
      </svg>
      <div className="ring-text">
        <b>{roundKcal(kcal)}</b>
        <span>kcal</span>
      </div>
    </div>
  );
}

export function RecipeCard({ recipe }: { recipe: Recipe }) {
  // The user can correct any weight; totals recalculate instantly in the browser.
  const [grams, setGrams] = useState<number[]>(() => recipe.ingredients.map((i) => i.grams));
  const [tab, setTab] = useState<"ingredients" | "steps">("ingredients");
  const edited = grams.some((g, i) => g !== recipe.ingredients[i].grams);

  const { perServing, total, unknown, hasEstimate } = useMemo(() => {
    const items = recipe.ingredients.map((ing, i) => ({ grams: grams[i], per100g: ing.per100g }));
    const { total, unknown } = totalFor(items);
    return {
      total,
      perServing: divide(total, recipe.servings),
      unknown,
      hasEstimate: recipe.ingredients.some((ing, i) => ing.source === "ai-estimate" && grams[i] > 0),
    };
  }, [grams, recipe]);

  // Share of calories from each macro, for the bars.
  const macroKcal = { protein: perServing.protein * 4, carbs: perServing.carbs * 4, fat: perServing.fat * 9 };
  const macroSum = macroKcal.protein + macroKcal.carbs + macroKcal.fat || 1;
  const missing = recipe.ingredients.filter((i) => !i.have);
  const tabId = `r-${recipe.id}`;

  // Saving keeps the user's own amounts.
  const { isSaved, save, unsave } = useAuth();
  const saved = isSaved(recipe);
  const [saving, setSaving] = useState(false);
  const withMyGrams = (): Recipe => ({
    ...recipe,
    ingredients: recipe.ingredients.map((ing, i) => ({ ...ing, grams: grams[i] })),
  });
  async function toggleSave() {
    setSaving(true);
    try {
      if (saved) await unsave(recipe);
      else await save(withMyGrams());
    } finally {
      setSaving(false);
    }
  }

  return (
    <article className="card recipe">
      <header className="recipe-head">
        <div className="recipe-title">
          <div className="title-row">
            <h3>{recipe.title}</h3>
            <button
              className={`save-btn${saved ? " saved" : ""}`}
              onClick={toggleSave}
              disabled={saving}
              aria-pressed={saved}
              aria-label={saved ? "Remove from saved recipes" : "Save recipe"}
              title={saved ? "Saved: tap to remove" : "Save recipe"}
            >
              <HeartIcon size={22} filled={saved} />
            </button>
          </div>
          {recipe.description && <p>{recipe.description}</p>}
        </div>
        <div className="meta">
          <span>
            <ClockIcon size={15} /> {recipe.timeMinutes} min
          </span>
          <span>
            <UsersIcon size={15} /> {recipe.servings}
          </span>
          <span className={`diff diff-${recipe.difficulty}`}>{recipe.difficulty}</span>
          {recipe.tags.slice(0, 3).map((t) => (
            <span key={t} className="tag">
              {t}
            </span>
          ))}
        </div>
      </header>

      <section className="nutrition" aria-label="Nutrition per serving">
        <KcalRing kcal={perServing.kcal} />
        <div className="nutri-body">
          <div className="nutri-title">
            <FlameIcon size={16} /> per serving
            <small>whole recipe ≈ {roundKcal(total.kcal)} kcal</small>
          </div>
          {(
            [
              ["protein", "Protein", perServing.protein],
              ["carbs", "Carbs", perServing.carbs],
              ["fat", "Fat", perServing.fat],
            ] as const
          ).map(([key, label, g]) => (
            <div className="macro" key={key}>
              <span className="macro-label">{label}</span>
              <span className="macro-bar">
                <span className={`macro-fill m-${key}`} style={{ width: `${(macroKcal[key] / macroSum) * 100}%` }} />
              </span>
              <b>{Math.round(g)} g</b>
            </div>
          ))}
        </div>
      </section>

      {(unknown > 0 || hasEstimate) && (
        <p className="note">
          {unknown > 0 && `${unknown} ingredient${unknown > 1 ? "s" : ""} not counted (no data). `}
          {hasEstimate && "Includes AI estimates (≈) for foods not in our database."}
        </p>
      )}
      {missing.length > 0 && (
        <p className="missing">
          <b>You&apos;ll also need:</b> {missing.map((m) => m.name).join(", ")}
        </p>
      )}

      <div className="tabs" role="tablist">
        <button
          role="tab"
          id={`${tabId}-t1`}
          aria-selected={tab === "ingredients"}
          aria-controls={`${tabId}-p1`}
          onClick={() => setTab("ingredients")}
        >
          Ingredients <span className="count">{recipe.ingredients.length}</span>
        </button>
        <button
          role="tab"
          id={`${tabId}-t2`}
          aria-selected={tab === "steps"}
          aria-controls={`${tabId}-p2`}
          onClick={() => setTab("steps")}
        >
          Steps <span className="count">{recipe.steps.length}</span>
        </button>
      </div>

      {tab === "ingredients" ? (
        <div role="tabpanel" id={`${tabId}-p1`} aria-labelledby={`${tabId}-t1`}>
          <p className="hint">Edit the grams to match yours; calories update instantly.</p>
          <ul className="ing-list">
            {recipe.ingredients.map((ing, i) => {
              const src = SOURCE_LABEL[ing.source];
              const kcal = ing.per100g ? Math.round(forGrams(ing.per100g, grams[i]).kcal) : null;
              return (
                <li key={i} className={ing.have ? "" : "not-have"}>
                  <span className={`src src-${ing.source}`} title={src.title}>
                    {src.mark}
                  </span>
                  <span className="ing-name">
                    {ing.name}
                    <small>
                      {ing.amount}
                      {ing.matchedAs && ` · as ${ing.matchedAs}`}
                      {kcal !== null && <span className="kcal-inline"> · {kcal} kcal</span>}
                    </small>
                  </span>
                  <label className="grams">
                    <input
                      type="number"
                      min={0}
                      max={5000}
                      step={5}
                      inputMode="decimal"
                      aria-label={`Grams of ${ing.name}`}
                      value={Number.isFinite(grams[i]) ? grams[i] : ""}
                      onChange={(e) => {
                        const v = e.target.value === "" ? 0 : Math.min(5000, Math.max(0, Number(e.target.value)));
                        setGrams((g) => g.map((old, j) => (j === i ? v : old)));
                      }}
                    />
                    <span>g</span>
                  </label>
                  <span className="ing-kcal">{kcal ?? "–"}</span>
                </li>
              );
            })}
          </ul>
          <div className="legend">
            <span>✓ nutrition table · U USDA · ≈ AI estimate · ? not counted</span>
            {edited && (
              <span className="legend-actions">
                {saved && (
                  <button className="link" onClick={() => save(withMyGrams())}>
                    Update saved amounts
                  </button>
                )}
                <button className="link" onClick={() => setGrams(recipe.ingredients.map((i) => i.grams))}>
                  Reset
                </button>
              </span>
            )}
          </div>
        </div>
      ) : (
        <ol className="steps" role="tabpanel" id={`${tabId}-p2`} aria-labelledby={`${tabId}-t2`}>
          {recipe.steps.map((s, i) => (
            <li key={i}>
              <span className="step-dot">{i + 1}</span>
              <p>{s}</p>
            </li>
          ))}
        </ol>
      )}
    </article>
  );
}

export function RecipeSkeleton() {
  return (
    <div className="card recipe skeleton" aria-hidden>
      <div className="bar w60" />
      <div className="bar w90" />
      <div className="sk-row">
        <div className="sk-ring" />
        <div className="sk-lines">
          <div className="bar w80" />
          <div className="bar w70" />
          <div className="bar w50" />
        </div>
      </div>
      <div className="sk-tabs">
        <div className="bar" />
        <div className="bar" />
      </div>
      {["w90", "w70", "w80", "w60x", "w90", "w70", "w80", "w50"].map((w, i) => (
        <div key={i} className={`bar sk-item ${w}`} />
      ))}
    </div>
  );
}
