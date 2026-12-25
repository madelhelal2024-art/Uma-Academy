import { notify } from "./integrations.ts";
import { after } from "next/server";
import { check, Issue, session, str } from "./engine.ts";
import { bridge } from "./link.ts";
import { examples } from "./seed.ts";
import { randomUUID, createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import type { Row } from "./schema.ts";
export const local = !!process.env.GS_TEST && !process.env.VERCEL;
const store: { v: number; rows: Row[]; files: Map<string, Blob> } = ((
  globalThis as any
).__gs ??= { v: 0, rows: [], files: new Map() });
if (local && !store.rows.length) {
  const org = randomUUID();
  store.rows.push({
    id: org,
    org,
    kind: "organizations",
    name: "UMA",
    plan: "Academy",
  });
  for (const role of ["super", "admin", "teacher", "student"])
    store.rows.push({
      id: role,
      org,
      kind: "profiles",
      role,
      email: role + "@studio.test",
      name: role,
      active: true,
    });
  for (const content of examples)
    store.rows.push({
      id: randomUUID(),
      org,
      kind: "games",
      owner: "teacher",
      version: 1,
      content,
      plays: 0,
    });
}
const digest = (s: string) =>
  createHmac("sha256", process.env.GS_SESSION!).update(s).digest("base64url");
function pack(data: any) {
  let b = Buffer.from(JSON.stringify(data)).toString("base64url");
  return b + "." + digest(b);
}
function unpack(s: string) {
  const [b, m] = s.split(".");
  if (
    !m ||
    !timingSafeEqual(Buffer.from(digest(m)), Buffer.from(digest(digest(b))))
  )
    return null;
  const d = JSON.parse(Buffer.from(b, "base64url").toString());
  return d.expires > Date.now() ? d : null;
}
const limits = new Map<string, number>();
function limit(key: string, n: number) {
  const bucket = key + "|" + Math.floor(Date.now() / 60000);
  if (limits.size > 5000)
    for (const k of limits.keys())
      if (!k.endsWith("|" + Math.floor(Date.now() / 60000))) limits.delete(k);
  limits.set(bucket, (limits.get(bucket) || 0) + 1);
  check(limits.get(bucket)! <= n, "Try again in a moment", 429);
}
export async function handle(req: Request, p: any, file?: File) {
  const jar = await cookies(),
    set = (data: any) =>
      jar.set("gs_session", pack(data), {
        sameSite: "lax",
        httpOnly: true,
        secure: !local && !!process.env.VERCEL,
        path: "/",
        expires: new Date(data.expires),
      });
  const token = unpack(jar.get("gs_session")?.value || "");
  const guest = token?.guest || randomUUID(),
    ip = req.headers.get("x-real-ip") || "local";
  if (!token) set({ guest, expires: Date.now() + 86400000 });
  if (p.op === "logout") {
    jar.delete("gs_session");
    return { ok: true };
  }
  limit("ip" + ip, 1000);
  limit(guest, 180);
  if (p.op === "solo") limit(guest + "play", 25);
  if (p.op === "login" || p.op === "join") limit(ip + p.op, 35);
  if (p.op === "login")
    limit("login" + str(p.email, 128, true).toLowerCase(), 10);
  let uid = "",
    upload: any;
  if (file) {
    check(
      file.size > 0 &&
        file.size <= 2500000 &&
        /^(image\/(png|jpeg|webp)|video\/mp4|audio\/(mpeg|ogg|webm))$/.test(
          file.type,
        ),
      "Use a supported file up to 2.5 MB",
      400,
    );
    upload = {
      op: "asset",
      id: randomUUID(),
      verified: true,
      name: file.name,
      bytes: file.size,
      type: file.type,
    };
  } else check(p.op !== "asset");
  for (let i = 0; i < 7; i++) {
    const { rows, v } = local
      ? { rows: structuredClone(store.rows), v: store.v }
      : await bridge("read");
    if (p.op === "login") {
      const email = str(p.email, 128, true).toLowerCase(),
        password = str(p.password, 128, true);
      const profile = rows.find(
        (u: Row) => u.kind === "profiles" && u.email === email && u.active,
      );
      if (local)
        check(
          password === process.env.GS_TEST && profile,
          "Invalid credentials",
          401,
        );
      else {
        const { data, error } = await createClient(
          process.env.GS_URL!,
          process.env.GS_KEY!,
          { auth: { persistSession: false, autoRefreshToken: false } },
        ).auth.signInWithPassword({ email, password });
        check(
          !error && profile && data.user?.id === profile.id,
          "Invalid credentials",
          401,
        );
      }
      set({
        guest: randomUUID(),
        account: profile.id,
        epoch: profile.epoch || 0,
        expires: Date.now() + 3300000,
      });
      return { role: profile.role };
    }
    const s = session(rows, token?.account, guest);
    if (token?.account)
      check(token.epoch === (s.me?.epoch || 0), "Sign in again", 401);
    if (p.op === "embed") {
      check(
        s.me &&
          s.me.role !== "student" &&
          rows.some(
            (g: Row) =>
              g.id === p.id &&
              g.kind === "games" &&
              !g.archived &&
              g.content.visibility === "Public",
          ),
      );
      return {
        token: pack({
          game: p.id,
          lesson: str(p.lesson || "", 80),
          expires: Date.now() + 86400000,
        }),
      };
    }
    if (p.op === "verify") {
      const t = unpack(p.token);
      check(t?.game);
      return { id: t.game, lesson: t.lesson };
    }
    if (p.op === "solo" && p.embed) {
      const t = unpack(p.embed);
      check(t?.game === p.id);
      p.context = t.lesson;
    } else delete p.context;
    let data = s.run(upload || p);
    if (p.op === "account") {
      const password = str(p.password, 128, true);
      check(password.length >= 12, "Use 12 or more characters", 400);
      uid =
        uid ||
        (local
          ? randomUUID()
          : await bridge("provision", { email: data.email, password }));
      data.id = uid;
      data = { saved: true };
    }
    if (p.op === "file")
      return local ? store.files.get(p.id) : await bridge("file", { id: p.id });
    if (p.op === "sync" || p.op === "host" || p.op === "join")
      data.realtime = local
        ? null
        : { url: process.env.GS_URL, key: process.env.GS_KEY };
    if (!s.changes.size) return data;
    s.audit(p.op);
    if (upload && file && i === 0) {
      if (local) store.files.set(upload.id, file);
      else
        await bridge("upload", {
          id: upload.id,
          type: file.type,
          body: Buffer.from(await file.arrayBuffer()).toString("base64"),
        });
    }
    if (local) {
      if (store.v !== v) continue;
      store.rows = rows;
      store.v++;
      return data;
    }
    if (await bridge("commit", { expected: v, changes: [...s.changes] })) {
      if (process.env.GS_HOOK_URL)
        after(async () => {
          const results = await notify([...s.changes], process.env);
          if (results.includes(false))
            console.warn("Review learning event delivery");
        });
      return data;
    }
    await new Promise((done) => setTimeout(done, 15 + Math.random() * 100));
  }
  throw new Issue("Busy room. Retry.", 409);
}
export function problem(e: unknown) {
  if (e instanceof Issue)
    return Response.json({ error: e.message }, { status: e.status });
  if (e instanceof Error && e.message.endsWith("409"))
    return Response.json({ error: "Address unavailable" }, { status: 409 });
  console.error(
    "Studio request failed",
    e instanceof Error ? e.name : "unknown",
  );
  return Response.json(
    { error: "Unable to process this request" },
    { status: 503 },
  );
}
