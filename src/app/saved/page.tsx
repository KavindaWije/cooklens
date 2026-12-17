"use client";

import Link from "next/link";
import { useAuth } from "@/components/AuthProvider.tsx";
import { RecipeCard, RecipeSkeleton } from "@/components/RecipeCard.tsx";
import { Topbar } from "@/components/Topbar.tsx";
import { HeartIcon } from "@/components/icons.tsx";

export default function SavedPage() {
  const { user, ready, favorites, openAuth } = useAuth();

  return (
    <>
      <Topbar />
      <main className="page">
        <div className="page-head">
          <h1>
            <HeartIcon size={26} filled /> Saved recipes
          </h1>
          {user && favorites.length > 0 && (
            <p>
              {favorites.length} recipe{favorites.length > 1 ? "s" : ""}, with the amounts you saved. Tap ♥ to remove one.
            </p>
          )}
        </div>

        {!ready ? (
          <div className="recipe-list">
            <RecipeSkeleton />
            <RecipeSkeleton />
          </div>
        ) : !user ? (
          <div className="empty">
            <div className="empty-icon">
              <HeartIcon size={34} />
            </div>
            <h3>Log in to see your saved recipes</h3>
            <p>Create a free account to keep your favourite recipes and their calorie counts in one place.</p>
            <button className="btn btn-primary empty-btn" onClick={() => openAuth()}>
              Log in or sign up
            </button>
          </div>
        ) : favorites.length === 0 ? (
          <div className="empty">
            <div className="empty-icon">
              <HeartIcon size={34} />
            </div>
            <h3>No saved recipes yet</h3>
            <p>Tap the ♥ on any recipe to save it here.</p>
            <Link className="btn btn-primary empty-btn" href="/">
              Find recipes
            </Link>
          </div>
        ) : (
          <div className="recipe-list">
            {favorites.map((f) => (
              <RecipeCard key={f.id} recipe={f.recipe} />
            ))}
          </div>
        )}
      </main>
    </>
  );
}
