"use client";
// Reports how fast the platform's pages were for real users (app/api/vitals)
// and scripts that failed in the browser (app/api/client-error).
import { useEffect } from "react";
import { useReportWebVitals } from "next/web-vitals";

const send = (to: string, data: object) => navigator.sendBeacon?.(to, JSON.stringify({ ...data, page: location.pathname }));
const report = (m: { name: string; value: number; rating?: string }) => {
  if (m.rating) send("/api/vitals", { name: m.name, value: m.value, rating: m.rating });
};
// Each failure once per page, and no more than five.
const seen = new Set<string>();
export function reportError(message: string, source = "", digest = "") {
  const key = message + source + digest;
  if (seen.has(key) || seen.size >= 5) return;
  seen.add(key);
  send("/api/client-error", { message, source, digest });
}
export default function Vitals() {
  useReportWebVitals(report);
  useEffect(() => {
    const failed = (e: ErrorEvent) => reportError(e.message, e.filename + ":" + e.lineno + ":" + e.colno);
    const rejected = (e: PromiseRejectionEvent) => reportError(e.reason instanceof Error ? e.reason.name + ": " + e.reason.message : "Unhandled rejection");
    addEventListener("error", failed);
    addEventListener("unhandledrejection", rejected);
    return () => {
      removeEventListener("error", failed);
      removeEventListener("unhandledrejection", rejected);
    };
  }, []);
  return null;
}
