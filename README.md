# 🍳 CookLens: AI recipes and calories from your ingredients

**Type your ingredients or snap a photo of your fridge, and get recipes in seconds, with accurate calories and macros you can adjust.**

🔗 **Live demo:** https://cooklens-six.vercel.app

![Next.js](https://img.shields.io/badge/Next.js_16-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Gemini](https://img.shields.io/badge/Google_Gemini_API-8E75B2?logo=googlegemini&logoColor=white)
![Turso](https://img.shields.io/badge/Turso_(libSQL)-4FF8D2?logo=turso&logoColor=black)
![Vercel](https://img.shields.io/badge/Vercel-000000?logo=vercel&logoColor=white)
![Tests](https://img.shields.io/badge/tests-21_passing-2ea44f)

![CookLens screenshot](docs/screenshot.png)

## ✨ Features

### 📸 AI ingredient detection from photos
- Take photos with the phone camera or a live webcam view on desktop, or upload up to **6 photos at once** from the gallery.
- Photos are resized in the browser to 1536 px, with EXIF rotation handled, before upload. Uploads stay small but detail is kept.
- **Gemini vision** reads each photo at high resolution. A strict prompt matches names to a known food list and detects even **spices, herbs and small items**.
- Results are **de-duplicated** (for example, "egg" and "eggs" become one item, and each type of meat appears once). Items the AI is unsure about are marked so the user can check them.
- Users review the detected list before cooking: remove wrong items or add missing ones.

### 🤖 Streaming AI recipe generation
- Gemini writes **3 recipes**, sent as **streamed JSON lines**, so each recipe card appears as soon as it is ready instead of after one long wait.
- Every AI response is **validated and cleaned on the server**: types, lengths and limits are checked, and broken output is dropped rather than shown.
- Each recipe has a title, description, cooking time, servings, difficulty, tags, ingredients with amounts and grams, and 4–8 clear steps.
- Recipes use what you have. At most 2 extra ingredients per recipe, shown in a **"You'll also need"** note.

### 🥗 Smart preferences
- **8 diet filters:** Any, Vegetarian, Vegan, Eggetarian, High protein, Low carb, Gluten free, Dairy free.
- **Max cooking time:** 15 min, 30 min, 1 hour or any.
- **Servings stepper** from 1 to 8 people.
- **Quick add** chips for common ingredients. Chips already added are hidden, so several items can be added in a row.

### 🔥 Accurate, editable calories and macros
- **The AI never calculates calories.** It only estimates ingredient weights. Nutrition comes from **USDA** data through a 3-level lookup:
  1. a local table of about 145 common foods (instant)
  2. the **USDA FoodData Central API** (cached)
  3. an AI estimate as a last fallback, clearly marked with **≈**
- Every ingredient shows where its numbers came from: ✓ table, U USDA, ≈ estimate, ? not counted.
- **Edit the grams** of any ingredient and calories, protein, carbs and fat **recalculate instantly in the browser**, with a calorie ring and macro bars.

### 🔐 Accounts and saved recipes
- **Email and password sign-up** with passwords hashed using **scrypt**.
- **Sign in with Google** using **OAuth 2.0 with PKCE** and `state` checks, built from scratch without an auth library. Accounts with the same verified email are linked automatically.
- **Secure sessions:** a random token in an **httpOnly cookie** lasting 30 days, with only a **hash** of the token stored in the database.
- **Save favourites** with ♥, including your own edited amounts, and view them on the `/saved` page.

### 🛡️ Security and reliability
- **Rate limiting** per visitor on photo detection, recipe generation, login and sign-up, so the AI quota can't be abused.
- **Same-origin checks** on every request that changes data, against CSRF.
- Server-side **input validation** for all API routes. Secret keys never reach the browser.
- A **privacy policy page**, needed for publishing the Google sign-in.

### ⚡ Performance and design
- **Responsive layout** for phone, tablet and desktop. On desktop, a sticky ingredient panel sits beside the results with no inner scrollbar.
- Smooth scrolling on phones. **Skeleton cards** match the real cards, cutting layout shift (**CLS**) from **0.73 to 0.02**.
- Caching for USDA lookups and repeated searches.
- Accessible controls: ARIA labels, `aria-pressed` toggles and keyboard-friendly buttons.

## 🧰 Tech stack

| Area | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, hand-written CSS |
| AI | Google Gemini API (`@google/genai`): vision for detection, streaming text for recipes |
| Nutrition data | USDA FoodData Central API plus a local nutrition table |
| Database | Turso (libSQL) in production, SQLite locally |
| Auth | Custom email/password (scrypt) and Google OAuth 2.0 with PKCE |
| Hosting | Vercel, with automatic deploys from GitHub |
| Testing | Node.js built-in test runner (21 tests: calories, parsing, auth, Google OAuth) |

## Run it locally

1. Install [Node.js](https://nodejs.org) 20 or newer.
2. Get a free Gemini API key at <https://aistudio.google.com/apikey>.
3. Get a free USDA key at <https://fdc.nal.usda.gov/api-key-signup>. This is optional but recommended: without it, rare foods use a shared key that allows only about 10 lookups per hour.
4. Copy `.env.example` to `.env.local` and fill in the keys.
5. Run:

   ```bash
   npm install
   npm run dev
   ```

6. Open <http://localhost:3000>.

`npm test` runs all 21 tests: calories, recipe parsing, auth and Google OAuth. `npm run build` followed by `npm start` runs the production version.

## Use it on your phone or tablet

1. Connect the phone to the same Wi-Fi as this computer.
2. Run `npm run dev`, then open the **Network** address it prints (for example `http://192.168.0.195:3000`) in the phone's browser.
3. **Take photo** opens the phone's camera. **Upload** picks photos from the gallery, and you can choose several at once.

If the phone can't connect, allow Node.js through Windows Firewall for private networks.

On a laptop or desktop, **Take photo** opens a live webcam view where you can take several photos in a row.

## How it works

```
photo ── resized in browser (1536px) ──> /api/detect ──> Gemini lists ingredients
                                                           │
             user checks the list (removes/adds items) <───┘
                          │
                          ▼
/api/recipes ── Gemini writes 3 recipes, one JSON line each (streamed)
                          │   each ingredient comes with a weight in grams
                          ▼
             nutrition per 100 g:  1. local table (instant, USDA values)
                                   2. USDA FoodData Central (cached)
                                   3. AI estimate, shown as ≈
                          │
                          ▼
             browser: grams × per-100g = calories; edits recalculate instantly
```

**Why the calories are accurate:** the AI never calculates calories. It only gives ingredient weights. The numbers come from USDA nutrition data, and the user can correct any weight. Every ingredient shows where its numbers came from (✓ table, U USDA, ≈ AI estimate, ? not counted).

**Why it's fast:**
- Photos are resized before upload.
- The AI is set to think less.
- Recipes appear one by one as they're written.
- Common foods are looked up in a local table.
- USDA results and repeated searches are cached.
- Edits are calculated in the browser.

## Files

| File | What it does |
|---|---|
| `src/lib/foods.ts` | Nutrition table of about 145 common foods (per 100 g) and name matching |
| `src/lib/calc.ts` | Calorie and macro maths |
| `src/lib/nutrition.ts` | Looks up nutrition: table, then USDA, then AI estimate |
| `src/lib/recipes.ts` | Recipe prompt, request checks, and parsing of the AI's output |
| `src/lib/gemini.ts` | All AI provider code. To switch to another AI, change this file. |
| `src/lib/rateLimit.ts` | Per-visitor limits per 10 minutes: 20 photos, 15 recipe searches, 10 login or sign-up attempts |
| `src/lib/image.ts` | Shrinks photos in the browser before upload |
| `src/lib/auth.ts` | Accounts, scrypt password hashing and sessions |
| `src/lib/google.ts` | Google sign-in (OAuth 2.0 with PKCE) |
| `src/lib/db.ts` | Database: local SQLite file or Turso online |
| `src/lib/favorites.ts` | Checks and stores saved recipes |
| `src/lib/recipeKey.ts` | Short recipe fingerprint used to tell if a recipe is already saved |
| `src/app/api/detect`, `src/app/api/recipes` | Photo ingredient detection and recipe generation |
| `src/app/api/auth/*` | Sign-up, login, logout, current user and Google sign-in |
| `src/app/api/favorites/*` | Save, list and remove saved recipes |
| `src/app/page.tsx`, `src/app/saved`, `src/components/*` | The website pages and components |

## Accounts and saved recipes

Users sign up with name, email and password, then tap ♥ on a recipe to save it with their own amounts. Saved recipes are on `/saved`.

- On your computer, data is stored in `data/cooklens.db` (SQLite). It's created on first use and is in `.gitignore`. The live site uses Turso instead (see below).
- Passwords are hashed with scrypt. Sessions use a random token in an httpOnly cookie that lasts 30 days, and only a hash of the token is stored.
- Requests that change data must come from the site itself. Login and sign-up are rate-limited.
- **Continue with Google** appears once `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set (see below). If a Google account's verified email matches an existing account, the two are linked, so saved recipes are kept.

### Setting up Google sign-in

1. Go to <https://console.cloud.google.com>, create a project (or pick one), and open **APIs & Services**.
2. Open the **OAuth consent screen** (also called *Google Auth Platform → Branding*). Choose **External** and fill in the app name and your email. While the app is in *Testing*, add your own Google address under **Audience → Test users**.
3. Go to **Credentials → Create credentials → OAuth client ID** and choose **Web application**. Fill in:
   - Authorized JavaScript origins: `http://localhost:3000`
   - Authorized redirect URIs: `http://localhost:3000/api/auth/google/callback`
4. Copy the Client ID and Client secret into `.env.local` as `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`, then restart `npm run dev`.

Google only accepts `localhost` or a real domain, so Google sign-in won't work when the site is opened at `http://192.168.x.x:3000` on a phone. Email login still works there. When hosting online, add `https://your-domain/api/auth/google/callback` as a redirect URI and set `APP_URL=https://your-domain`.

## Improving accuracy further

Add foods your users cook often to `ROWS` in `src/lib/foods.ts`, using values from <https://fdc.nal.usda.gov>. Foods in that table get the most reliable numbers and the fastest lookups.

## Publishing it (Vercel + Turso + Cloudflare domain)

On your computer, the app keeps accounts in `data/cooklens.db`. Vercel deletes files between requests,
so the live site stores them in **Turso**, a hosted database that understands the same SQLite format.
The code picks Turso automatically when `TURSO_DATABASE_URL` is set.

1. **Turso**: sign up at turso.tech and create a database named `cooklens`. Copy its URL (`libsql://…`)
   and create a token. The tables are created automatically the first time the site runs.
2. **GitHub**: put this folder in a GitHub repository. `.env.local` and `data/` are ignored, so
   secrets and local accounts are not uploaded.
3. **Vercel**: at vercel.com, choose *Add New → Project*, import the repository, and add these
   *Environment Variables* before deploying:
   `GEMINI_API_KEY`, `GEMINI_MODEL`, `USDA_API_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`,
   `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`, and `APP_URL` (for example `https://yourdomain.com`).
4. **Domain**: buy it with Cloudflare Registrar. In Vercel go to *Settings → Domains*, add the
   domain, then add the DNS records Vercel shows in Cloudflare's *DNS* page. Set them to
   **DNS only** (grey cloud), not proxied.
5. **Google**: in Google Cloud → *Credentials* → your OAuth client, add
   `https://yourdomain.com` to the JavaScript origins and
   `https://yourdomain.com/api/auth/google/callback` to the redirect URIs. In *OAuth consent screen*,
   add the privacy policy link `https://yourdomain.com/privacy` and click **Publish app**.
6. Put your contact email in `src/app/privacy/page.tsx` (`CONTACT_EMAIL`).

Notes: Vercel's free Hobby plan is for non-commercial use only. Gemini's free tier has small
daily limits, so turn on billing in Google AI Studio before sharing the site widely.
