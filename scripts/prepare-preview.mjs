import { createClient } from "@supabase/supabase-js";
import { gateway } from "./bridge.mjs";
import assert from "node:assert/strict";
if (
  process.env.VERCEL_ENV !== "preview" ||
  process.env.ACADEMY_PREVIEW_SETUP !== "1"
)
  throw Error("Explicit preview setup required");
const sb = () =>
  createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
let state = await gateway("snapshot");
if (state.users.some((u) => !u.email.endsWith("@academy.test")))
  throw Error("Only empty test projects are supported");
for (const [role, name] of [
  ["admin", "Platform Admin"],
  ["teacher", "Demo Teacher"],
  ["student", "Demo Learner"],
  ["secretary", "Demo Secretary"],
  ["head", "Demo Head"],
  ["accountant", "Demo Accountant"],
]) {
  const email = role + "@academy.test",
    password = process.env["PREVIEW_" + role.toUpperCase()];
  assert(password && password.length >= 12);
  let profile = state.users.find((u) => u.email === email);
  if (!profile) {
    const { id } = await gateway("create", { email, password });
    profile = { id, email, name, role, epoch: 1, enabled: true };
    state.users.push(profile);
    assert(await gateway("commit", state));
    state = await gateway("snapshot");
  }
  const auth = sb();
  const { data, error } = await auth.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw Error("Auth validation failed · " + error.code);
  assert(data.user.id === profile.id && profile.role === role);
  const { data: rows, error: dbError } = await auth
    .from("academy_profiles")
    .select("id,role");
  if (dbError) throw Error("Profiles · " + dbError.code);
  assert(rows.some((r) => r.id === profile.id && r.role === role));
  if (role !== "admin") assert.equal(rows.length, 1);
  const denied = await auth.rpc("academy_snapshot");
  assert(denied.error);
  await auth.auth.signOut({ scope: "local" });
  console.log(
    "Verified Supabase sign-in, RLS profile and restricted RPC for " + role,
  );
}
const publicRead = await sb().from("academy_records").select("id").limit(1);
assert(publicRead.error);
console.log("Anonymous record reads denied. Preview verification complete.");
