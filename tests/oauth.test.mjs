// Sign in with Google keeps Supabase's PKCE code verifier for the return
// step (it was lost when the client did not persist its session).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";

test("the OAuth client keeps the code verifier in its storage", async () => {
  const src = readFileSync(new URL("../lib/server.ts", import.meta.url), "utf8");
  const block = src.slice(src.indexOf("function oauthClient"), src.indexOf("export async function googleStart"));
  assert.match(block, /persistSession: true/);
  const store = new Map();
  const c = createClient("https://example.supabase.co", "pk_test_x", {
    auth: { flowType: "pkce", persistSession: true, autoRefreshToken: false, detectSessionInUrl: false, storageKey: "ala",
      storage: { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => void store.set(k, v), removeItem: (k) => void store.delete(k) } },
  });
  const { data } = await c.auth.signInWithOAuth({ provider: "google", options: { redirectTo: "https://x.test/cb", skipBrowserRedirect: true } });
  assert.match(data.url, /code_challenge=/);
  assert.ok([...store.keys()].some((k) => k.endsWith("code-verifier")));
});
