"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { PhotoCapture } from "@/components/PhotoCapture.tsx";
import { RecipeCard, RecipeSkeleton } from "@/components/RecipeCard.tsx";
import { Topbar } from "@/components/Topbar.tsx";
import { ChefIcon, ClockIcon, FlameIcon, MinusIcon, PlusIcon, SparkleIcon, XIcon } from "@/components/icons.tsx";
import { normalize } from "@/lib/foods.ts";
import type { DetectedIngredient, Recipe, RecipeStreamEvent } from "@/lib/types.ts";

type Chip = { name: string; uncertain?: boolean };

const DIETS = [
  ["any", "Any"],
  ["vegetarian", "Vegetarian"],
  ["vegan", "Vegan"],
  ["eggetarian", "Eggetarian"],
  ["high-protein", "High protein"],
  ["low-carb", "Low carb"],
  ["gluten-free", "Gluten free"],
  ["dairy-free", "Dairy free"],
] as const;

const TIMES = [
  [0, "Any"],
  [15, "15 min"],
  [30, "30 min"],
  [60, "1 hour"],
] as const;

const SUGGESTIONS = ["eggs", "rice", "onion", "tomato", "chicken", "potato", "paneer", "spinach"];
const RECIPE_COUNT = 3;

export default function Home() {
  const [chips, setChips] = useState<Chip[]>([]);
  const [text, setText] = useState("");
  const [diet, setDiet] = useState("any");
  const [maxTime, setMaxTime] = useState(0);
  const [servings, setServings] = useState(2);
  const [detecting, setDetecting] = useState(false);
  const [justAdded, setJustAdded] = useState<string | null>(null);

  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const resultsRef = useRef<HTMLElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  // Laptop/desktop: the left column stays in view while recipes scroll. If it is taller
  // than the window, it scrolls with the page until its bottom is visible, then stays put
  // (a negative sticky top), so nothing is ever cut off and there is no inner scrollbar.
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const update = () => {
      const top = Math.min(76, window.innerHeight - panel.offsetHeight - 16);
      panel.style.setProperty("--panel-top", `${Math.round(top)}px`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(panel);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, []);

  function addNames(names: string[], uncertain = false) {
    setChips((prev) => {
      // "egg" and "eggs" are the same ingredient.
      const have = new Set(prev.map((c) => normalize(c.name)));
      const next = [...prev];
      for (const raw of names) {
        const name = raw.trim().toLowerCase();
        if (name && name.length <= 60 && !have.has(normalize(name))) {
          have.add(normalize(name));
          next.push({ name, uncertain });
        }
      }
      return next.slice(0, 40);
    });
  }

  function addFromText() {
    addNames(text.split(/[,\n]/));
    setText("");
  }

  function onFound(items: DetectedIngredient[]) {
    if (!items.length) return;
    addNames(items.filter((f) => f.confidence !== "low").map((f) => f.name));
    addNames(items.filter((f) => f.confidence === "low").map((f) => f.name), true);
    setJustAdded(`Added ${items.length} item${items.length > 1 ? "s" : ""} from your photo. Remove anything that's wrong.`);
  }

  async function findRecipes() {
    abortRef.current?.abort();
    const abort = new AbortController();
    abortRef.current = abort;

    setError(null);
    setRecipes([]);
    setElapsed(null);
    setLoading(true);
    setSearched(true);
    const started = performance.now();

    // On phones and tablets the results are below the form: bring them into view.
    if (window.matchMedia("(max-width: 1023px)").matches) {
      requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }

    try {
      const res = await fetch("/api/recipes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ingredients: chips.map((c) => c.name), diet, maxTime, servings }),
        signal: abort.signal,
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error((data as { error?: string }).error || "Could not get recipes.");
      }

      // Read the NDJSON stream: show each recipe the moment it arrives.
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let nl: number;
        while ((nl = buffer.indexOf("\n")) !== -1) {
          const line = buffer.slice(0, nl).trim();
          buffer = buffer.slice(nl + 1);
          if (!line) continue;
          const event = JSON.parse(line) as RecipeStreamEvent;
          if (event.type === "recipe") setRecipes((r) => [...r, event.recipe]);
          else if (event.type === "error") setError(event.message);
          else if (event.type === "done") setElapsed((performance.now() - started) / 1000);
        }
      }
    } catch (e) {
      if (abort.signal.aborted) return;
      setError(e instanceof Error ? e.message : "Could not get recipes.");
    } finally {
      if (abortRef.current === abort) setLoading(false);
    }
  }

  const pending = loading ? Math.max(0, RECIPE_COUNT - recipes.length) : 0;
  const added = new Set(chips.map((c) => normalize(c.name)));
  const quickAdd = SUGGESTIONS.filter((s) => !added.has(normalize(s)));
  const canSearch = chips.length > 0 && !loading && !detecting;

  return (
    <>
      <Topbar />

      <section className="hero">
        <div className="hero-inner">
          <h1>
            What&apos;s for dinner?
            <br />
            <span>Ask your fridge.</span>
          </h1>
          <p>Snap or type what you have. Get recipes in seconds, with calories from real nutrition data.</p>
          <ul className="hero-pills">
            <li>
              <SparkleIcon size={16} /> Photo scan
            </li>
            <li>
              <FlameIcon size={16} /> USDA calories
            </li>
            <li>
              <ClockIcon size={16} /> Ready in seconds
            </li>
          </ul>
        </div>
      </section>

      <div className="layout">
        <aside className="panel" ref={panelRef}>
          <section className="card step">
            <h2>
              <span className="step-num">1</span> Your ingredients
            </h2>

            <PhotoCapture onFound={onFound} onBusyChange={setDetecting} />

            <div className="divider">
              <span>or type them</span>
            </div>

            <div className="add-row">
              <input
                type="text"
                placeholder="e.g. eggs, rice, onion"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addFromText();
                  }
                }}
                enterKeyHint="done"
                autoCapitalize="none"
                aria-label="Add ingredients"
              />
              <button className="btn btn-primary" onClick={addFromText} disabled={!text.trim()} aria-label="Add">
                <PlusIcon />
                <span className="hide-xs">Add</span>
              </button>
            </div>

            {justAdded && <p className="notice">{justAdded}</p>}

            {chips.length > 0 && (
              <>
                <div className="chips-head">
                  <span>{chips.length} ingredient{chips.length > 1 ? "s" : ""}</span>
                  <button
                    className="link"
                    onClick={() => {
                      setChips([]);
                      setJustAdded(null);
                    }}
                  >
                    Clear all
                  </button>
                </div>
                <ul className="chips">
                  {chips.map((c) => (
                    <li key={c.name} className={c.uncertain ? "uncertain" : ""}>
                      <span>
                        {c.name}
                        {c.uncertain && <em title="Not sure: please check"> ?</em>}
                      </span>
                      <button aria-label={`Remove ${c.name}`} onClick={() => setChips((p) => p.filter((x) => x.name !== c.name))}>
                        <XIcon size={14} />
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {/* Stays visible so several can be added; items already added drop out of the list. */}
            {quickAdd.length > 0 && (
              <div className="suggestions">
                <span>Quick add:</span>
                {quickAdd.map((s) => (
                  <button key={s} className="chip-suggest" onClick={() => addNames([s])}>
                    + {s}
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="card step">
            <h2>
              <span className="step-num">2</span> Preferences
            </h2>

            <div className="pref">
              <span className="pref-label">Diet</span>
              <div className="segmented scroll-x" role="group" aria-label="Diet">
                {DIETS.map(([v, l]) => (
                  <button key={v} className={diet === v ? "on" : ""} aria-pressed={diet === v} onClick={() => setDiet(v)}>
                    {l}
                  </button>
                ))}
              </div>
            </div>

            <div className="pref-row">
              <div className="pref">
                <span className="pref-label">Max time</span>
                <div className="segmented" role="group" aria-label="Maximum time">
                  {TIMES.map(([v, l]) => (
                    <button key={v} className={maxTime === v ? "on" : ""} aria-pressed={maxTime === v} onClick={() => setMaxTime(v)}>
                      {l}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pref">
                <span className="pref-label">Servings</span>
                <div className="stepper">
                  <button aria-label="Fewer servings" onClick={() => setServings((s) => Math.max(1, s - 1))} disabled={servings <= 1}>
                    <MinusIcon size={16} />
                  </button>
                  <output aria-live="polite">{servings}</output>
                  <button aria-label="More servings" onClick={() => setServings((s) => Math.min(8, s + 1))} disabled={servings >= 8}>
                    <PlusIcon size={16} />
                  </button>
                </div>
              </div>
            </div>
          </section>

          <div className="cta-bar">
            <button className="btn btn-cta" onClick={findRecipes} disabled={!canSearch}>
              {loading ? (
                <>
                  <span className="spinner light" /> Cooking up ideas…
                </>
              ) : detecting ? (
                <>
                  <span className="spinner light" /> Scanning photo…
                </>
              ) : (
                <>
                  <ChefIcon /> Find recipes
                  {chips.length > 0 && <span className="cta-count">{chips.length}</span>}
                </>
              )}
            </button>
          </div>
        </aside>

        <section className="results" ref={resultsRef} aria-live="polite">
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          {!searched && !error && (
            <div className="empty">
              <div className="empty-art" aria-hidden>
                <span>🥚</span>
                <span>🍅</span>
                <span>🧅</span>
                <span>🍚</span>
              </div>
              <h3>Your recipes will appear here</h3>
              <p>Add a few ingredients and tap Find recipes. Every recipe shows calories, protein, carbs and fat.</p>
            </div>
          )}

          {(recipes.length > 0 || pending > 0) && (
            <div className="results-head">
              <h2>{loading ? "Finding recipes…" : `${recipes.length} recipe${recipes.length === 1 ? "" : "s"} for you`}</h2>
              {elapsed !== null && recipes.length > 0 && <span className="pill-soft">Ready in {elapsed.toFixed(1)} s</span>}
            </div>
          )}

          <div className="recipe-list">
            {recipes.map((r) => (
              <RecipeCard key={r.id} recipe={r} />
            ))}
            {Array.from({ length: pending }, (_, i) => (
              <RecipeSkeleton key={`slot${recipes.length + i}`} />
            ))}
          </div>
        </section>
      </div>

      <footer className="footer">
        Calories are estimates from USDA-based nutrition data and the amounts shown. Adjust grams to match what you
        use, and always check ingredients for allergies.{" "}
        <Link href="/privacy">Privacy policy</Link>
      </footer>
    </>
  );
}
