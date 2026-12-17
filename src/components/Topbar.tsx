"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAuth } from "./AuthProvider.tsx";
import { HeartIcon, Logo, LogOutIcon } from "./icons.tsx";

export function Topbar() {
  const { user, ready, favorites, openAuth, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !menuRef.current?.contains(e.target as Node)) setMenuOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menuOpen]);

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link className="brand" href="/">
          <Logo />
          <span>
            Cook<b>Lens</b>
          </span>
        </Link>

        <nav className="topbar-nav">
          {ready && user && (
            <Link href="/saved" className="nav-saved" aria-label={`Saved recipes (${favorites.length})`}>
              <HeartIcon size={18} filled={favorites.length > 0} />
              <span className="hide-xs">Saved</span>
              {favorites.length > 0 && <span className="nav-count">{favorites.length}</span>}
            </Link>
          )}
          {ready && !user && (
            <button className="btn btn-soft btn-sm" onClick={() => openAuth()}>
              Log in
            </button>
          )}
          {ready && user && (
            <div className="menu" ref={menuRef}>
              <button
                className="avatar"
                onClick={() => setMenuOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="Account menu"
              >
                {user.name.trim().charAt(0).toUpperCase() || "?"}
              </button>
              {menuOpen && (
                <div className="menu-pop" role="menu">
                  <div className="menu-user">
                    <b>{user.name}</b>
                    <span>{user.email}</span>
                  </div>
                  <Link href="/saved" role="menuitem" onClick={() => setMenuOpen(false)}>
                    <HeartIcon size={16} /> Saved recipes
                  </Link>
                  <button
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      void logout();
                    }}
                  >
                    <LogOutIcon size={16} /> Log out
                  </button>
                </div>
              )}
            </div>
          )}
        </nav>
      </div>
    </header>
  );
}
