"use client";

// Shares the logged-in user and their saved recipes with every page, and shows
// the login / sign-up dialog and small "Saved" messages.

import Link from "next/link";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { recipeKey } from "@/lib/recipeKey.ts";
import type { Recipe } from "@/lib/types.ts";
import { XIcon } from "./icons.tsx";

export type User = { id: number; email: string; name: string };
export type Favorite = { id: number; savedAt: number; recipe: Recipe };

type AuthContext = {
  user: User | null;
  ready: boolean;
  favorites: Favorite[];
  openAuth: (reason?: string) => void;
  logout: () => Promise<void>;
  isSaved: (recipe: Recipe) => boolean;
  save: (recipe: Recipe) => Promise<boolean>;
  unsave: (recipe: Recipe) => Promise<void>;
};

const Ctx = createContext<AuthContext | null>(null);

const PENDING_KEY = "cl_pending_save";

const AUTH_ERRORS: Record<string, string> = {
  google_cancelled: "Google sign-in was cancelled.",
  google_expired: "Google sign-in took too long or was interrupted. Please try again.",
  google_failed: "Google sign-in didn't work. Please try again.",
  google_unverified: "Your Google email isn't verified, so we can't use it to sign in.",
  google_not_configured: "Google sign-in isn't set up on this site yet.",
  too_many: "Too many sign-in attempts. Please wait a few minutes.",
};

/** Google only accepts localhost or a real domain, not 192.168.x.x-style addresses. */
function isPrivateAddress(host: string): boolean {
  return /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host);
}

export function useAuth(): AuthContext {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error || "Something went wrong.");
  return data as T;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  const [favorites, setFavorites] = useState<Favorite[]>([]);
  const [dialog, setDialog] = useState<{ reason?: string } | null>(null);
  const [googleEnabled, setGoogleEnabled] = useState(false);
  const [toast, setToast] = useState<{ text: string; link?: boolean } | null>(null);
  // A recipe the user tried to save while logged out: saved right after they log in.
  const pendingSave = useRef<Recipe | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const showToast = useCallback((text: string, link = false) => {
    clearTimeout(toastTimer.current);
    setToast({ text, link });
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }, []);

  const loadFavorites = useCallback(async () => {
    try {
      const data = await api<{ favorites: Favorite[] }>("/api/favorites");
      setFavorites(data.favorites);
    } catch {
      setFavorites([]);
    }
  }, []);

  useEffect(() => {
    // Coming back from Google with a problem? Show it, then tidy the address bar.
    const params = new URLSearchParams(window.location.search);
    const authError = params.get("auth_error");
    if (authError) {
      showToast(AUTH_ERRORS[authError] ?? "Sign-in didn't work. Please try again.");
      params.delete("auth_error");
      const rest = params.toString();
      window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : ""));
    }

    api<{ user: User | null; googleEnabled?: boolean }>("/api/auth/me")
      .then(async ({ user, googleEnabled }) => {
        setUser(user);
        setGoogleEnabled(!!googleEnabled);
        if (!user) return;
        await loadFavorites();
        // A recipe the user tapped ♥ on before going to Google's sign-in page.
        const pending = sessionStorage.getItem(PENDING_KEY);
        sessionStorage.removeItem(PENDING_KEY);
        if (pending) {
          await api("/api/favorites", { method: "POST", body: pending })
            .then(loadFavorites)
            .then(() => showToast("Signed in and saved your recipe", true))
            .catch(() => showToast("Signed in, but the recipe couldn't be saved."));
        }
      })
      .catch(() => setUser(null))
      .finally(() => setReady(true));
  }, [loadFavorites, showToast]);

  const signInWithGoogle = useCallback(() => {
    const pending = pendingSave.current;
    if (pending) sessionStorage.setItem(PENDING_KEY, JSON.stringify({ recipe: pending }));
    // Come back to the saved page if they were saving a recipe, otherwise to this page.
    const next = pending ? "/saved" : window.location.pathname;
    window.location.href = `/api/auth/google?next=${encodeURIComponent(next)}`;
  }, []);

  const savedKeys = useMemo(() => new Map(favorites.map((f) => [recipeKey(f.recipe), f.id])), [favorites]);
  const isSaved = useCallback((recipe: Recipe) => savedKeys.has(recipeKey(recipe)), [savedKeys]);

  const saveNow = useCallback(
    async (recipe: Recipe) => {
      await api<{ id: number }>("/api/favorites", { method: "POST", body: JSON.stringify({ recipe }) });
      await loadFavorites();
      showToast("Saved to your recipes", true);
    },
    [loadFavorites, showToast],
  );

  const save = useCallback(
    async (recipe: Recipe) => {
      if (!user) {
        pendingSave.current = recipe;
        setDialog({ reason: "Log in or create a free account to save recipes." });
        return false;
      }
      try {
        await saveNow(recipe);
        return true;
      } catch (e) {
        showToast(e instanceof Error ? e.message : "Couldn't save.");
        return false;
      }
    },
    [user, saveNow, showToast],
  );

  const unsave = useCallback(
    async (recipe: Recipe) => {
      const id = savedKeys.get(recipeKey(recipe));
      if (!id) return;
      setFavorites((list) => list.filter((f) => f.id !== id)); // update the screen straight away
      try {
        await api(`/api/favorites/${id}`, { method: "DELETE" });
        showToast("Removed from saved recipes");
      } catch (e) {
        showToast(e instanceof Error ? e.message : "Couldn't remove.");
        await loadFavorites();
      }
    },
    [savedKeys, showToast, loadFavorites],
  );

  const onLoggedIn = useCallback(
    async (u: User) => {
      setUser(u);
      setDialog(null);
      await loadFavorites();
      const pending = pendingSave.current;
      pendingSave.current = null;
      if (pending) await saveNow(pending).catch(() => showToast("Couldn't save the recipe."));
      else showToast(`Welcome, ${u.name.split(" ")[0]}!`);
    },
    [loadFavorites, saveNow, showToast],
  );

  const logout = useCallback(async () => {
    await api("/api/auth/logout", { method: "POST" }).catch(() => {});
    setUser(null);
    setFavorites([]);
    showToast("You're logged out");
  }, [showToast]);

  const value = useMemo<AuthContext>(
    () => ({
      user,
      ready,
      favorites,
      openAuth: (reason) => setDialog({ reason }),
      logout,
      isSaved,
      save,
      unsave,
    }),
    [user, ready, favorites, logout, isSaved, save, unsave],
  );

  return (
    <Ctx.Provider value={value}>
      {children}
      {dialog && (
        <AuthDialog
          reason={dialog.reason}
          googleEnabled={googleEnabled}
          onGoogle={signInWithGoogle}
          onClose={() => {
            pendingSave.current = null;
            setDialog(null);
          }}
          onLoggedIn={onLoggedIn}
        />
      )}
      {toast &&
        createPortal(
          <div className="toast" role="status">
            {toast.text}
            {toast.link && <Link href="/saved">View</Link>}
          </div>,
          document.body,
        )}
    </Ctx.Provider>
  );
}

function AuthDialog({
  reason,
  googleEnabled,
  onGoogle,
  onClose,
  onLoggedIn,
}: {
  reason?: string;
  googleEnabled: boolean;
  onGoogle: () => void;
  onClose: () => void;
  onLoggedIn: (u: User) => Promise<void>;
}) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = mode === "signup" ? { name, email, password } : { email, password };
      const { user } = await api<{ user: User }>(`/api/auth/${mode}`, { method: "POST", body: JSON.stringify(body) });
      await onLoggedIn(user);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  const signup = mode === "signup";
  const [googleNote, setGoogleNote] = useState<string | null>(null);
  const [googleBusy, setGoogleBusy] = useState(false);

  function google() {
    if (isPrivateAddress(window.location.hostname)) {
      setGoogleNote(
        "Google sign-in only works on localhost or a real web address, not on a 192.168… address. Use email and password here, or open the site at its public address.",
      );
      return;
    }
    setGoogleBusy(true);
    onGoogle();
  }

  return createPortal(
    <div className="dialog-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button className="dialog-close" onClick={onClose} aria-label="Close">
          <XIcon />
        </button>
        <h2 id="auth-title">{signup ? "Create your account" : "Welcome back"}</h2>
        <p className="dialog-sub">{reason ?? (signup ? "Save your favourite recipes and find them on any device." : "Log in to see your saved recipes.")}</p>

        {googleEnabled && (
          <>
            <button type="button" className="btn btn-google" onClick={google} disabled={googleBusy}>
              {googleBusy ? <span className="spinner dark" /> : <GoogleLogo />}
              Continue with Google
            </button>
            {googleNote && <p className="form-note">{googleNote}</p>}
            <div className="divider">
              <span>or use email</span>
            </div>
          </>
        )}

        <div className="tabs auth-tabs" role="tablist">
          <button role="tab" aria-selected={!signup} onClick={() => { setMode("login"); setError(null); }}>
            Log in
          </button>
          <button role="tab" aria-selected={signup} onClick={() => { setMode("signup"); setError(null); }}>
            Sign up
          </button>
        </div>

        <form onSubmit={submit} className="auth-form">
          {signup && (
            <label>
              Name
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={50} autoFocus />
            </label>
          )}
          <label>
            Email
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              inputMode="email"
              autoCapitalize="none"
              required
              autoFocus={!signup}
            />
          </label>
          <label>
            Password
            <span className="password-field">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={signup ? "new-password" : "current-password"}
                minLength={signup ? 8 : undefined}
                maxLength={200}
                required
              />
              <button type="button" className="link" onClick={() => setShowPassword((s) => !s)}>
                {showPassword ? "Hide" : "Show"}
              </button>
            </span>
            {signup && <small>At least 8 characters.</small>}
          </label>

          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}

          <button className="btn btn-cta" type="submit" disabled={busy}>
            {busy ? <span className="spinner light" /> : signup ? "Create account" : "Log in"}
          </button>
        </form>
        <p className="dialog-legal">
          See our{" "}
          <Link href="/privacy" onClick={onClose}>
            privacy policy
          </Link>{" "}
          for what we store.
        </p>
      </div>
    </div>,
    document.body,
  );
}

// Google's multicolour "G" mark, as Google's sign-in branding guidelines ask for.
function GoogleLogo() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
