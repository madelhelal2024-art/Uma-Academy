import { applyIntegrations } from "./secrets";
import { gateway, own } from "./gateway";
import { getFile, putFile } from "./files";
import { createClient } from "@supabase/supabase-js";

import { cookies } from "next/headers";
import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { readFile, rename, writeFile } from "node:fs/promises";
import { baseline, delta, empty, type Baseline } from "./delta";
import {
  check,
  Failure,
  choice,
  mail,
  str,
  type User,
  type State,
  type Role,
  richText,
} from "./domain";
import { cleanRich } from "./richtext";
// Formatted text is cleaned with the full HTML sanitizer on the server.
richText.clean = cleanRich;
const env = process.env;
// A real database: Supabase, or the academy's own PostgreSQL (`own`).
export const hosted = own || !!env.SUPABASE_URL;
export { own };
export const local = env.ACADEMY_LOCAL === "1" && !env.VERCEL;
export const preview = !hosted && local;
const privateKey = () => {
  let key = env.ACADEMY_SESSION_SECRET;
  check(key && key.length > 40, "Server configuration required", 503);
  return key;
};
const db = (jwt: string) =>
  createClient(env.SUPABASE_URL!, env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: jwt ? { headers: { Authorization: "Bearer " + jwt } } : {},
  });

// Local saves run one at a time, so the revision check above is exact.
let saving: Promise<unknown> = Promise.resolve();
const localPath = ".test-state-" + (env.ACADEMY_RUN || "local") + ".json";
type Snapshot = { state: State; base?: Baseline };
function demo(): State {
  check(preview, "Database configuration required", 503);
  return {
    version: 0,
    rows: [],
    users: (["admin", "teacher", "student", "secretary", "head", "accountant"] as Role[]).map((role, i) => ({
      id: "00000000-0000-4000-8000-00000000000" + (i + 1),
      role,
      name: ["Platform Admin", "Demo Teacher", "Demo Learner", "Demo Secretary", "Demo Head", "Demo Accountant"][i],
      email: role + "@academy.test",
      enabled: true,
      epoch: 1,
    })),
  };
}
// The last snapshot this server instance read. Every change to the data
// raises the database's revision, so a held snapshot whose revision is still
// current is exact; asking for the revision is far smaller than the snapshot.
let held: { version: number; state: State } | undefined;
export async function load(): Promise<Snapshot> {
  const snap = await loadState();
  // Keys set on the Integrations page, for email and AI.
  applyIntegrations(snap.state);
  return snap;
}
async function loadState(): Promise<Snapshot> {
  if (hosted) {
    if (held) {
      const revision = await gateway("revision").catch(() => null);
      if (Number(revision) === held.version) {
        const state = structuredClone(held.state);
        return { state, base: baseline(state) };
      }
    }
    const data = await gateway("snapshot");
    check(data, "Database unavailable", 503);
    held = { version: Number(data.version), state: structuredClone(data) };
    return { state: data, base: baseline(data) };
  }
  check(preview, "Supabase is not configured", 503);
  if (local) {
    try {
      return { state: JSON.parse(await readFile(localPath, "utf8")) };
    } catch (e: any) {
      if (e.code !== "ENOENT") throw e;
      return { state: demo() };
    }
  }
  throw new Failure("Supabase is not configured", 503);
}
// Notifications for this user and, for administrators, recent audit entries.
// They are stored apart from the shared snapshot and loaded per request.
export async function personal(snapshot: Snapshot, u?: User | null) {
  if (!hosted || !u) return;
  const admin = u.role === "admin";
  const rows = await gateway("events", {
    recipient: u.id,
    include_audit: admin,
    limit_count: admin ? 500 : 100,
  });
  check(Array.isArray(rows), "Database unavailable", 503);
  for (const r of rows) {
    snapshot.state.rows.push(r);
    snapshot.base?.rows.set(r.id, JSON.stringify(r));
  }
}
// One page of archived history within a scope the domain module decided.
export async function history(
  scope: { courses: string[]; learners: string[] | null },
  olderThan?: unknown,
) {
  if (!hosted || !scope.courses.length) return [];
  const before =
    typeof olderThan === "string" && Number.isFinite(Date.parse(olderThan))
      ? new Date(olderThan).toISOString()
      : new Date().toISOString();
  const rows = await gateway("history", {
    courses: scope.courses,
    learners: scope.learners,
    older_than: before,
    limit_count: 200,
  });
  check(Array.isArray(rows), "Database unavailable", 503);
  return rows.map((r: any) => ({ ...r, archived: true }));
}
export async function save({ state, base }: Snapshot) {
  if (hosted) {
    // Send only what this request changed. The revision check stays global.
    const changes = delta(state, base!);
    if (empty(changes)) return;
    const data = await gateway("apply", changes);
    check(data, "Concurrent change. Reload and retry.", 409);
    state.version++;
    return;
  }
  check(preview);
  if (local) {
    // Like the database, a save fails when someone else saved first.
    const write = saving.then(async () => {
      const disk = await readFile(localPath, "utf8")
        .then((t) => JSON.parse(t).version as number)
        .catch(() => 0);
      check(
        disk === state.version,
        "Concurrent change. Reload and retry.",
        409,
      );
      state.version++;
      // Write a new file and swap it in, so a reader never sees half a file.
      const temp = localPath + "." + process.pid + ".tmp";
      await writeFile(temp, JSON.stringify(state), { mode: 0o600 });
      // Windows refuses the swap while a reader has the file open: try again.
      for (let n = 1; ; n++)
        try {
          await rename(temp, localPath);
          break;
        } catch (e: any) {
          if (n === 60 || !["EPERM", "EBUSY", "EACCES"].includes(e.code)) throw e;
          await new Promise((ok) => setTimeout(ok, 10));
        }
    });
    saving = write.catch(() => {});
    return write;
  }
  state.version++;
  throw new Failure("Supabase is not configured", 503);
}
function sign(value: string) {
  return createHmac("sha256", privateKey()).update(value).digest("base64url");
}
function same(a: string, b: string) {
  return timingSafeEqual(Buffer.from(sign(a)), Buffer.from(sign(b)));
}
const cookieName = "ala_session";
// How long a sign-in lasts. The database token inside it lasts an hour and is
// renewed with its refresh token, so people are not signed out every hour.
const sessionDays = 7;
// Tokens the database already confirmed, so most requests skip that call.
const confirmed = new Map<string, number>();
async function confirmToken(jwt: string, id: string, expires: number) {
  const now = Date.now();
  if ((confirmed.get(jwt) || 0) > now) return true;
  const { data, error } = await db(jwt).auth.getUser(jwt);
  if (error || data.user?.id !== id) return false;
  if (confirmed.size > 5000)
    for (const [k, at] of confirmed) if (at < now) confirmed.delete(k);
  confirmed.set(jwt, Math.min(expires, now + 5 * 60000));
  return true;
}
async function writeSession(t: {
  id: string;
  epoch: number;
  until: number;
  jwt: string;
  refresh?: string;
  expires?: number;
}) {
  const data = Buffer.from(JSON.stringify({ ...t, hosted })).toString(
    "base64url",
  );
  (await cookies()).set(cookieName, data + "." + sign(data), {
    httpOnly: true,
    secure: !local,
    sameSite: "lax",
    path: "/",
    expires: new Date(t.until),
  });
}
// Who is signed in. Pages pass renew = false: they cannot store a renewed
// token, and a refresh token used without storing its successor would end
// the session. Their first API request renews it instead.
export async function identify(state: State, renew = true) {
  const raw = (await cookies()).get(cookieName)?.value;
  if (!raw) return;
  const [v, mac] = raw.split(".");
  if (!mac || !same(sign(v), mac)) return;
  const t = JSON.parse(Buffer.from(v, "base64url").toString());
  const now = Date.now();
  if (t.until < now || t.hosted !== hosted) return;
  const u = state.users.find(
    (x) => x.id === t.id && x.enabled && x.epoch === t.epoch,
  );
  // With its own database the signed cookie is the session: the account, its
  // epoch (raised by a new password) and the end date were checked above.
  if (!u || !hosted || own) return u;
  // Sessions from before renewal existed carry no expiry: the token's own.
  const expires = t.expires || t.until;
  if (expires > now + 30000)
    return (await confirmToken(t.jwt, u.id, expires)) ? u : undefined;
  if (!renew) return t.refresh ? u : undefined;
  if (!t.refresh) return;
  const { data, error } = await createClient(
    env.SUPABASE_URL!,
    env.SUPABASE_PUBLISHABLE_KEY!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  ).auth.refreshSession({ refresh_token: t.refresh });
  if (error || !data.session || data.user?.id !== u.id) return;
  const next = {
    ...t,
    jwt: data.session.access_token,
    refresh: data.session.refresh_token,
    expires: data.session.expires_at! * 1000,
  };
  confirmed.set(next.jwt, Math.min(next.expires, now + 5 * 60000));
  await writeSession(next);
  return u;
}
const attempts = new Map<string, { n: number; at: number }>();
// Request limits (sign-in, sign-up, password reset, checkout, assistant).
// Each server instance counts in memory first; the hosted site then checks
// the count shared by all instances in the database, under a keyed hash so
// no email or IP address is stored. If the database cannot answer, the
// instance's own count decides.
export async function limit(key: string, count: number, windowMs = 60000) {
  let now = Date.now(),
    a = attempts.get(key);
  if (!a || now > a.at) a = { n: 0, at: now + windowMs };
  if (attempts.size > 4000)
    for (let [k, o] of attempts) if (o.at < now) attempts.delete(k);
  check(++a.n <= count, "Too many requests, try later", 429);
  attempts.set(key, a);
  if (!hosted) return;
  const hashed = createHmac("sha256", env.ACADEMY_SESSION_SECRET || "academy-rate")
    .update(key)
    .digest("hex");
  const ok = await gateway("rate", { key: hashed, cap: count, window: windowMs }).catch(() => true);
  check(ok !== false, "Too many requests, try later", 429);
}
// A new database has no accounts. The administrator named in the server's
// settings is made at their first sign-in, and never once any account exists.
export async function firstAdmin(snapshot: Snapshot, p: any) {
  const { ACADEMY_FIRST_ADMIN: email, ACADEMY_FIRST_PASSWORD: password } = env;
  if (!own || snapshot.state.users.length || !email || !password) return;
  if (typeof p.email !== "string" || typeof p.password !== "string") return;
  if (p.email.trim().toLowerCase() !== email.trim().toLowerCase() || !same(p.password, password)) return;
  await createUser(snapshot.state, { role: "admin", name: "Administrator", email, password });
  await save(snapshot);
}
export async function login(s: State, p: any) {
  const email = mail(p.email),
    pass = str(p.password, 128, true);
  await limit("user:" + email, 10);
  let u = s.users.find((x) => x.email === email && x.enabled);
  let jwt = "",
    refresh = "",
    expires = 0;
  const until = Date.now() + sessionDays * 24 * 3600000;
  if (own) {
    const valid = await gateway("verify", { id: u?.id, password: pass });
    check(u && valid === true, "Invalid credentials or inactive account", 401);
  } else if (hosted) {
    const { data, error } = await createClient(
      env.SUPABASE_URL!,
      env.SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    ).auth.signInWithPassword({ email, password: pass });
    check(
      !error && data.session && u && u.id === data.user?.id,
      "Invalid credentials or inactive account",
      401,
    );
    jwt = data.session.access_token;
    refresh = data.session.refresh_token;
    expires = data.session.expires_at! * 1000;
  } else {
    check(preview);
    let valid = false;
    if (u?.hash) {
      const [salt, key] = u.hash.split(":");
      valid = same(scryptSync(pass, salt, 64).toString("hex"), key);
    } else if (u?.email === u?.role + "@academy.test") {
      const expected = env["PREVIEW_" + u!.role.toUpperCase()];
      valid = !!expected && same(pass, expected);
    }
    check(u && valid, "Invalid credentials or inactive account", 401);
  }
  await writeSession({
    id: u.id,
    epoch: u.epoch,
    until,
    jwt,
    refresh,
    expires,
  });
  return u.role;
}
// A signed, time-limited link to set a password. It names the account and
// its epoch, so it works once: setting the password advances the epoch, which
// also ends every existing session of that account.
export function passwordToken(u: User, minutes: number) {
  const data = Buffer.from(
    JSON.stringify({
      id: u.id,
      epoch: u.epoch,
      until: Date.now() + minutes * 60000,
      purpose: "password",
    }),
  ).toString("base64url");
  return data + "." + sign("password:" + data);
}
export function readPasswordToken(s: State, token: unknown) {
  const expired = "Link expired or already used";
  check(typeof token === "string" && token.length < 800, expired, 400);
  const [data, mac] = (token as string).split(".");
  check(data && mac && same(sign("password:" + data), mac), expired, 400);
  let t: any;
  try {
    t = JSON.parse(Buffer.from(data, "base64url").toString());
  } catch {
    throw new Failure(expired, 400);
  }
  check(t.purpose === "password" && t.until > Date.now(), expired, 400);
  const u = s.users.find(
    (x) => x.id === t.id && x.enabled && x.epoch === t.epoch,
  );
  check(u, expired, 400);
  return u;
}
// Spend the link first: the new epoch is saved before Auth changes, so a
// failed save can never leave a used link working.
export async function setPassword(snapshot: Snapshot, u: User, p: unknown) {
  const password = str(p, 128, true);
  check(password.length >= 12, "At least 12 characters required", 400);
  if (!hosted) {
    check(preview);
    const salt = randomBytes(18).toString("hex");
    u.hash = salt + ":" + scryptSync(password, salt, 64).toString("hex");
  }
  u.epoch++;
  await save(snapshot);
  if (hosted) {
    const done = await gateway("password", { id: u.id, password });
    check(done === true, "Password not changed. Request a new link.", 503);
  }
}
export async function logout() {
  (await cookies()).delete(cookieName);
}
// `made` holds the sign-in accounts of a request saved more than once.
export async function createUser(s: State, p: any, made = new Map<string, string>()) {
  const role = choice(p.role, [
      "teacher",
      "student",
      "admin",
      "parent",
      "secretary",
      "accountant",
      "head",
    ]) as Role,
    name = str(p.name, 90, true),
    email = mail(p.email),
    password = str(p.password, 128, true);
  check(password.length >= 12, "At least 12 characters required", 400);
  check(
    !s.users.find((x) => x.email === email),
    "Email already registered",
    409,
  );
  let id: string, hash: string | undefined;
  if (hosted) {
    id = made.get(email) || (await gateway("create", { email, password })).id;
    made.set(email, id);
  } else {
    check(preview);
    id = crypto.randomUUID();
    let salt = randomBytes(18).toString("hex");
    hash = salt + ":" + scryptSync(password, salt, 64).toString("hex");
  }
  s.users.push({ id, name, email, role, enabled: true, hash, epoch: 1 });
}
export async function storeFile(id: string, bytes: Buffer, mime: string) {
  if (own) await putFile(id, bytes);
  else if (hosted) {
    await gateway("upload", { id, file: bytes.toString("base64"), mime });
  } else if (local) await writeFile(".test-state-" + id, bytes);
  else throw new Failure("Storage unavailable", 503);
}
// Large files go straight between the browser and storage: a one-time
// upload link, and a short-lived download link. Locally (tests) the file
// route itself takes the upload.
export async function signedUpload(id: string): Promise<string> {
  if (hosted && !own) return (await gateway("uploadUrl", { id })).url;
  if (own || local) return "/api/files/" + id;
  throw new Failure("Storage unavailable", 503);
}
export async function signedDownload(id: string, name?: string) {
  if (hosted && !own) return (await gateway("downloadUrl", { id, name })).url as string;
  return null;
}
export async function fetchFile(id: string) {
  if (own) return getFile(id);
  if (hosted) {
    return await gateway("download", { id });
  }
  if (local) return new Uint8Array(await readFile(".test-state-" + id));
  throw new Failure("Storage unavailable", 503);
}
export function errorResponse(e: unknown) {
  if (!(e instanceof Failure))
    console.error(
      "Academy request error",
      e instanceof Error ? e.name : "internal",
    );
  return Response.json(
    {
      error:
        e instanceof Failure
          ? e.message
          : "Service unavailable. Please try again.",
    },
    { status: e instanceof Failure ? e.status : 503 },
  );
}

// Durations of a request's stages, sent as a Server-Timing header so slow
// stages show in the browser's network panel. It names stages only.
export function stopwatch() {
  let last = performance.now();
  const parts: string[] = [];
  return {
    mark(name: string) {
      const now = performance.now();
      parts.push(name + ";dur=" + (now - last).toFixed(1));
      last = now;
    },
    header: () => parts.join(", "),
  };
}

// ——— Sign-in with Google (Supabase Auth's Google provider, PKCE) ———
// The start step keeps what Supabase stores for the flow (its code verifier)
// in a short-lived signed cookie; the return step puts it back to exchange
// the code. An address that already has an account signs in to it (Supabase
// links the Google identity to the same user); a new address becomes a
// learner account. Staff accounts are never created this way.
const oauthCookie = "ala_oauth";
function oauthClient(store: Map<string, string>) {
  return createClient(env.SUPABASE_URL!, env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: {
      flowType: "pkce",
      // Must be on: with it off, Supabase ignores the storage below and the
      // code verifier is lost, so the exchange always failed. The storage is
      // this request's own map, kept only in the signed cookie.
      persistSession: true,
      autoRefreshToken: false,
      detectSessionInUrl: false,
      storageKey: "ala",
      storage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => void store.set(k, v),
        removeItem: (k: string) => void store.delete(k),
      },
    },
  });
}
export async function googleStart(origin: string, next: string) {
  check(hosted && !own && env.SUPABASE_PUBLISHABLE_KEY, "Google sign-in is not available here", 503);
  const store = new Map<string, string>();
  const { data, error } = await oauthClient(store).auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: origin + "/api/auth/google",
      skipBrowserRedirect: true,
      queryParams: { prompt: "select_account" },
    },
  });
  check(!error && data?.url, "Google sign-in is not available now", 503);
  const value = Buffer.from(
    JSON.stringify({ store: [...store], next, until: Date.now() + 10 * 60000 }),
  ).toString("base64url");
  (await cookies()).set(oauthCookie, value + "." + sign("oauth:" + value), {
    httpOnly: true,
    secure: !local,
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: 600,
  });
  return data.url as string;
}
export async function googleFinish(snapshot: Snapshot, code: string) {
  const jar = await cookies();
  const raw = jar.get(oauthCookie)?.value || "";
  jar.delete({ name: oauthCookie, path: "/api/auth/google" });
  const [value, mac] = raw.split(".");
  const expired = "The Google sign-in took too long. Try again.";
  check(value && mac && same(sign("oauth:" + value), mac), expired, 400);
  const saved = JSON.parse(Buffer.from(value, "base64url").toString());
  check(saved.until > Date.now(), expired, 400);
  const store = new Map<string, string>(saved.store);
  const { data, error } = await oauthClient(store).auth.exchangeCodeForSession(code);
  check(!error && data.session && data.user, "Google sign-in failed. Try again.", 401);
  const s = snapshot.state;
  const email = (data.user.email || "").toLowerCase();
  check(email && data.user.email_confirmed_at, "Your Google account has no confirmed email.", 401);
  let u = s.users.find((x) => x.id === data.user.id);
  // An account with this address made before the Google sign-in, under
  // another Auth user, must sign in with its password and link Google there.
  check(
    u || !s.users.some((x) => x.email === email),
    "This email already has an account. Sign in with your password.",
    409,
  );
  if (!u) {
    const meta = (data.user.user_metadata || {}) as Record<string, unknown>;
    const name = String(meta.full_name || meta.name || email.split("@")[0]).slice(0, 90);
    u = { id: data.user.id, name, email, role: "student", enabled: true, epoch: 1 };
    s.users.push(u);
    await save(snapshot);
  }
  check(u.enabled, "Invalid credentials or inactive account", 401);
  await writeSession({
    id: u.id,
    epoch: u.epoch,
    until: Date.now() + sessionDays * 24 * 3600000,
    jwt: data.session.access_token,
    refresh: data.session.refresh_token,
    expires: data.session.expires_at! * 1000,
  });
  return { role: u.role, next: saved.next as string };
}
