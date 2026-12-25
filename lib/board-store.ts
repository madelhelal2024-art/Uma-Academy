// Lesson board pages, kept apart from the academy state (see the migration
// 20261223120000_lesson_board.sql). The caller checks who may read or write.
import { readFile, rename, writeFile } from "node:fs/promises";
import { gateway } from "../scripts/bridge.mjs";
import { hosted, local } from "./server";
import { Failure } from "./domain";

export type Stored = Record<string, { data: unknown; t: number }>;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const SURFACE = /^[a-z][a-z0-9]{0,15}$/;
const MAX_PAGE = 300_000; // characters of one page's JSON
const MAX_PAGES = 40; // pages in one save

const localPath = ".test-board-" + (process.env.ACADEMY_RUN || "local") + ".json";
let queue: Promise<unknown> = Promise.resolve();
const readLocal = async (): Promise<Record<string, Stored>> =>
  JSON.parse(await readFile(localPath, "utf8").catch(() => "{}"));

const ids = (owner: string, student: string) => {
  if (!ID.test(owner) || !(student === "" || ID.test(student)))
    throw new Failure("Invalid board", 400);
};

export async function boardRead(owner: string, student: string): Promise<Stored> {
  ids(owner, student);
  if (hosted) return ((await gateway("boardRead", { owner, student })) || {}) as Stored;
  if (local) return (await readLocal())[owner + "/" + student] || {};
  throw new Failure("Board storage is not configured", 503);
}

/** Saves the pages given; a page set to null is removed. */
export async function boardWrite(owner: string, student: string, pages: Record<string, unknown>) {
  ids(owner, student);
  if (!pages || typeof pages !== "object" || Array.isArray(pages))
    throw new Failure("Invalid pages", 400);
  const keys = Object.keys(pages);
  if (!keys.length) return;
  if (keys.length > MAX_PAGES) throw new Failure("Too many pages at once", 413);
  for (const k of keys) {
    if (!SURFACE.test(k)) throw new Failure("Invalid page", 400);
    if (pages[k] !== null && JSON.stringify(pages[k]).length > MAX_PAGE)
      throw new Failure("This page is too large to save", 413);
  }
  if (hosted) {
    const ok = await gateway("boardWrite", { owner, student, pages });
    if (ok !== true) throw new Failure("Board storage unavailable", 503);
    return;
  }
  if (!local) throw new Failure("Board storage is not configured", 503);
  const write = queue.then(async () => {
    const all = await readLocal();
    const board = (all[owner + "/" + student] ||= {});
    const now = Date.now();
    for (const k of keys) {
      if (pages[k] === null) delete board[k];
      else board[k] = { data: pages[k], t: now };
    }
    const temp = localPath + "." + process.pid + ".tmp";
    await writeFile(temp, JSON.stringify(all), { mode: 0o600 });
    await rename(temp, localPath);
  });
  queue = write.catch(() => {});
  return write;
}
