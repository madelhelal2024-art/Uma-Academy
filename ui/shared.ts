"use client";
// Small pieces the dashboard needs on every page, kept apart from the large
// page modules so those can load only when their page is opened.
import { useEffect, useState } from "react";
import type { Row } from "../lib/domain";
import { api } from "./api";

// Classes open this long before their start time.
export const EARLY = 15 * 60000;

// Rows of one kind: from the page's data for most people; administrators
// load the full list (paged kinds are not in their initial data).
export function useRows(
  kind: string,
  rows: Row[],
  admin: boolean,
  active = true,
) {
  const [loaded, keep] = useState<Row[] | null>(null);
  const [version, bump] = useState(0);
  const stamp = rows.length;
  useEffect(() => {
    if (!admin || !active) return;
    let live = true;
    api({ action: "list", kind, export: true, limit: 5000 })
      .then((d) => live && keep(d.rows))
      .catch(() => live && keep([]));
    return () => {
      live = false;
    };
  }, [admin, active, kind, stamp, version]);
  return {
    rows: admin ? loaded || [] : rows.filter((r) => r.kind === kind),
    loading: admin && loaded == null,
    reload: () => bump((v) => v + 1),
  };
}
