# CookLens

Type your ingredients or take a photo of them, and get recipes with calorie and macro counts.

## Run it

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

`npm test` runs the calorie and parsing tests. `npm run build` followed by `npm start` runs the production version.

## Use it on your phone or tablet

1. Connect the phone to the same Wi-Fi as this computer.
2. Run `npm run dev`, then open the **Network** address it prints (for example `http://192.168.0.195:3000`) in the phone's browser.
3. **Take photo** opens the phone's camera. **Upload** picks photos from the gallery, and you can choose several at once.

If the phone can't connect, allow Node.js through Windows Firewall for private networks.

On a laptop or desktop, **Take photo** opens a live webcam view where you can take several photos in a row.

## How it works

```
photo ── resized in browser (~1024px) ──> /api/detect ──> Gemini lists ingredients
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
| `src/lib/rateLimit.ts` | Per-visitor limits (20 photos / 15 recipe searches per 10 minutes) |
| `src/app/api/*` | The two API routes |
| `src/app/page.tsx`, `src/components/RecipeCard.tsx` | The website |

## Accounts and saved recipes

Users sign up with name, email and password, then tap ♥ on a recipe to save it with their own amounts. Saved recipes are on `/saved`.

- Data is stored in `data/cooklens.db`, a SQLite database built into Node.js. It's created on first use and is in `.gitignore`. Back up this file to keep users' accounts.
- Passwords are hashed with scrypt. Sessions use a random token in an httpOnly cookie that lasts 30 days, and only a hash of the token is stored.
- Requests that change data must come from the site itself. Login and sign-up are rate-limited.
- **Continue with Google** appears once `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` are set (see below). If a Google account's verified email matches an existing account, the two are linked, so saved recipes are kept.
- **Before hosting online:** serverless hosts like Vercel don't keep files on disk, so move the queries in `src/lib/db.ts` and `src/lib/favorites.ts` to a hosted database (e.g. Turso or Postgres). On a normal server or VPS, the SQLite file works as-is.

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
