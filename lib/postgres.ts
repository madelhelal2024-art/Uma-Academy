// The academy's own PostgreSQL server (DATABASE_URL), in place of Supabase:
// the same actions as supabase/functions/academy-server, sent straight to the
// database. Files are kept apart, on the server's disk (lib/files.ts).
import { SCHEMA } from "./postgres-schema.ts";
import { hashPassword, verifyPassword } from "./passwords.ts";
import { ARCHIVE_DAYS } from "./domain.ts";

export type Run = (sql: string, params?: unknown[]) => Promise<any[]>;
const UUID = /^[0-9a-f-]{36}$/i;

export function postgresGateway(run: Run) {
  let ready: Promise<unknown> | undefined;
  const made = async () => (await run("select to_regclass('academy_private.upkeep') is not null as made"))[0].made;
  const setup = async () => {
    if (await made()) return;
    try {
      // One message, so the database keeps all of it or none.
      await run(SCHEMA);
    } catch (e) {
      // Another start may have made the tables a moment earlier.
      if (!(await made())) throw e;
    }
  };
  const call = async (sql: string, ...params: unknown[]) => (await run("select " + sql + " as r", params))[0].r;
  const json = (v: unknown) => JSON.stringify(v);
  // Once a day the first reader moves old classes to the archive.
  const upkeep = async () => {
    const due = await run(
      "update academy_private.upkeep set archived_at=now() where archived_at < now() - interval '20 hours' returning id",
    );
    if (due.length) await call("public.academy_archive_old($1::int)", ARCHIVE_DAYS);
  };
  return async function gateway(action: string, p: any = {}): Promise<any> {
    ready ||= setup();
    try {
      await ready;
    } catch (e) {
      ready = undefined; // tried again on the next request
      throw e;
    }
    switch (action) {
      case "snapshot":
        await upkeep().catch((e) => console.error("[archive]", e?.code || e?.name));
        return call("public.academy_snapshot()");
      case "revision":
        return call("public.academy_revision()");
      case "apply":
        return call("public.academy_apply($1::jsonb)", json(p));
      case "events":
        return call("public.academy_events_for($1::uuid,$2::boolean,$3::int)", p.recipient, p.include_audit === true, p.limit_count);
      case "history":
        return call("public.academy_archive_read($1::text[],$2::text[],$3::timestamptz,$4::int)", p.courses, p.learners, p.older_than, p.limit_count);
      case "rate":
        return call("public.academy_rate_hit($1::text,$2::int,$3::int)", p.key, p.cap, p.window);
      case "boardRead":
        return call("public.academy_board_read($1::text,$2::text)", p.owner, p.student);
      case "boardWrite":
        return call("public.academy_board_write($1::text,$2::text,$3::jsonb)", p.owner, p.student, json(p.pages));
      case "create": {
        const id = crypto.randomUUID();
        await run("insert into academy_private.credentials(id,hash) values($1::uuid,$2)", [id, await hashPassword(p.password)]);
        return { id };
      }
      case "password": {
        if (!UUID.test(p.id) || typeof p.password !== "string" || p.password.length < 12) return false;
        await run(
          "insert into academy_private.credentials(id,hash) values($1::uuid,$2) on conflict(id) do update set hash=excluded.hash,updated_at=now()",
          [p.id, await hashPassword(p.password)],
        );
        return true;
      }
      // Asked for unknown accounts too, with no id: it takes as long.
      case "verify": {
        const rows = p.id ? await run("select hash from academy_private.credentials where id=$1::uuid", [p.id]) : [];
        return verifyPassword(p.password, rows[0]?.hash);
      }
    }
    throw Error("Unknown database action " + action);
  };
}

let own: ReturnType<typeof postgresGateway> | undefined;
export async function postgres(action: string, payload?: unknown) {
  if (!own) {
    const { Pool } = await import("pg");
    const pool = new Pool({
      connectionString: process.env.DATABASE_URL,
      max: Number(process.env.DATABASE_POOL) || 4,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 30000,
      statement_timeout: 20000,
    });
    // A connection the server closed while idle; the next query opens another.
    pool.on("error", (e: any) => console.error("[database]", e?.code || e?.name));
    own ||= postgresGateway(async (sql, params) => (await pool.query(sql, params)).rows);
  }
  return own(action, payload);
}
