"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { tx } from "./i18n";
// Large records load when a page that uses them first opens (heavyKinds in
// lib/domain.ts). The page is shown once they are here, never half empty.
export const Heavy = createContext<{
  skipped: string[];
  fetchGroup: (group: string) => Promise<void>;
}>({ skipped: [], fetchGroup: async () => {} });
export default function Needs({ group, children }: { group: "site" | "banks"; children: ReactNode }) {
  const { skipped, fetchGroup } = useContext(Heavy);
  const missing = skipped.includes(group);
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!missing) return;
    let live = true;
    setError("");
    fetchGroup(group).catch((e: Error) => live && setError(e.message));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [missing, group, attempt]);
  if (!missing) return children;
  if (error)
    return (
      <div className="panel" role="alert">
        <p>{tx(error)}</p>
        <button type="button" className="primary" onClick={() => retry(attempt + 1)}>
          {tx("Try again")}
        </button>
      </div>
    );
  return (
    <div className="panel page-loading" role="status" aria-live="polite">
      <span className="spinner" aria-hidden="true" />
    </div>
  );
}
