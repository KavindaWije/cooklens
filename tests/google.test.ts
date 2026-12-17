import { test } from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_PATH = ":memory:";
process.env.GOOGLE_CLIENT_ID = "my-client.apps.googleusercontent.com";
process.env.GOOGLE_CLIENT_SECRET = "secret";

const { checkIdToken, findOrCreateGoogleUser, readOAuthCookie, safeNext, startGoogleLogin } = await import("../src/lib/google.ts");
const { run } = await import("../src/lib/db.ts");

const CLIENT = "my-client.apps.googleusercontent.com";
const NOW = 1_800_000_000_000;
const token = (claims: Record<string, unknown>) =>
  ["e30", Buffer.from(JSON.stringify(claims)).toString("base64url"), "sig"].join(".");
const good = {
  iss: "https://accounts.google.com",
  aud: CLIENT,
  exp: NOW / 1000 + 300,
  sub: "1234567890",
  email: "Sam@Gmail.com",
  email_verified: true,
  name: "Sam Cook",
};

test("ID token claims are checked", () => {
  assert.deepEqual(checkIdToken(token(good), CLIENT, NOW), {
    sub: "1234567890",
    email: "sam@gmail.com",
    email_verified: true,
    name: "Sam Cook",
  });
  assert.equal(checkIdToken(token({ ...good, aud: "someone-elses-app" }), CLIENT, NOW), null);
  assert.equal(checkIdToken(token({ ...good, iss: "https://evil.example" }), CLIENT, NOW), null);
  assert.equal(checkIdToken(token({ ...good, exp: NOW / 1000 - 1 }), CLIENT, NOW), null);
  assert.equal(checkIdToken("not-a-token", CLIENT, NOW), null);
});

test("redirects after sign-in stay on this site", () => {
  assert.equal(safeNext("/saved"), "/saved");
  assert.equal(safeNext("https://evil.example"), "/");
  assert.equal(safeNext("//evil.example"), "/");
  assert.equal(safeNext("/\\evil.example"), "/");
  assert.equal(safeNext(null), "/");
});

test("login start: state + PKCE in Google URL, remembered in the cookie", () => {
  const { url, cookieValue } = startGoogleLogin(new Request("http://localhost:3000/api/auth/google"), "/saved.v2");
  const u = new URL(url);
  assert.equal(u.origin + u.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(u.searchParams.get("redirect_uri"), "http://localhost:3000/api/auth/google/callback");
  assert.equal(u.searchParams.get("code_challenge_method"), "S256");
  const saved = readOAuthCookie(cookieValue)!;
  assert.equal(saved.state, u.searchParams.get("state"));
  assert.equal(saved.next, "/saved.v2"); // dots in the path survive
  assert.ok(!url.includes(saved.verifier)); // the PKCE secret never goes in the URL
});

test("Google accounts: create, sign in again, link by verified email, refuse unverified", async () => {
  // New Google user
  const first = await findOrCreateGoogleUser({ sub: "g-1", email: "new@gmail.com", email_verified: true, name: "New Person" });
  assert.ok(!("error" in first));
  assert.equal(first.name, "New Person");
  // Same Google account again -> same user, even if their Google email changed
  const again = await findOrCreateGoogleUser({ sub: "g-1", email: "changed@gmail.com", email_verified: true });
  assert.ok(!("error" in again) && again.id === first.id);

  // Existing email+password account gets linked, keeping its id (and saved recipes)
  const existing = (
    await run("INSERT INTO users (email, name, password_hash, created_at) VALUES (?, ?, 'scrypt$x$y', 0)", "old@gmail.com", "Old")
  ).lastId;
  const linked = await findOrCreateGoogleUser({ sub: "g-2", email: "old@gmail.com", email_verified: true });
  assert.ok(!("error" in linked) && linked.id === existing);

  // Unverified email must not take over an account
  assert.deepEqual(await findOrCreateGoogleUser({ sub: "g-3", email: "old@gmail.com", email_verified: false }), { error: "unverified" });
});
