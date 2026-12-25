// Changes between the state a request loaded and the state it is about to
// save. Rows are only ever prepended or edited in place, so new rows keep
// their array order and existing rows keep their stored position.
import type { State } from "./domain";

export type Baseline = {
  rows: Map<string, string>;
  users: Map<string, string>;
};
export type Delta = {
  version: number;
  inserts: State["rows"];
  upserts: State["rows"];
  deletes: string[];
  users: State["users"];
};

export function baseline(s: State): Baseline {
  return {
    rows: new Map(s.rows.map((r) => [r.id, JSON.stringify(r)])),
    users: new Map(s.users.map((u) => [u.id, JSON.stringify(u)])),
  };
}

export function delta(s: State, base: Baseline): Delta {
  const inserts: State["rows"] = [],
    upserts: State["rows"] = [],
    seen = new Set<string>();
  for (const r of s.rows) {
    seen.add(r.id);
    const before = base.rows.get(r.id);
    if (before === undefined) inserts.push(r);
    else if (before !== JSON.stringify(r)) upserts.push(r);
  }
  return {
    version: s.version,
    inserts,
    upserts,
    deletes: [...base.rows.keys()].filter((id) => !seen.has(id)),
    users: s.users.filter((u) => base.users.get(u.id) !== JSON.stringify(u)),
  };
}

export function empty(d: Delta) {
  return (
    !d.inserts.length &&
    !d.upserts.length &&
    !d.deletes.length &&
    !d.users.length
  );
}
