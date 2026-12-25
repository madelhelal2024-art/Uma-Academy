"use client";
// The website's scrolling announcement bar: messages in English and Arabic,
// each with an optional link, a colour, a speed, and on/off.
import { useState } from "react";
import { ArrowDown, ArrowUp, Megaphone, Plus, Trash2 } from "lucide-react";
import type { Row } from "../lib/domain";
import { tx } from "./i18n";

type Item = { en: string; ar: string; href: string };
const tones: [string, string][] = [
  ["copper", "#11513c"],
  ["dark", "#2f3140"],
  ["gold", "#d9a441"],
  ["green", "#1f7a3d"],
];

export function SiteBar({
  rows,
  busy,
  send,
}: {
  rows: Row[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
}) {
  const row = rows.find((r) => r.kind === "sitebar");
  const [items, setItems] = useState<Item[]>(() =>
    row?.bar?.items?.length ? row.bar.items.map((x) => ({ ...x })) : [{ en: "", ar: "", href: "" }],
  );
  const [enabled, setEnabled] = useState(row ? row.status === "Published" : true);
  const [tone, setTone] = useState(row?.bar?.tone || "copper");
  const [speed, setSpeed] = useState(row?.bar?.speed || 40);
  const [saved, setSaved] = useState(false);
  const change = (i: number, k: keyof Item, v: string) => {
    setSaved(false);
    setItems((all) => all.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  };
  const move = (i: number, d: number) =>
    setItems((all) => {
      const n = [...all];
      const j = i + d;
      if (j < 0 || j >= n.length) return all;
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  const color = tones.find(([t]) => t === tone)?.[1] || "#11513c";
  const preview = items.filter((x) => x.ar || x.en);
  return (
    <div className="stack sitebar-admin">
      <div className="panel stack">
        <div className="row between">
          <h2 className="row">
            <Megaphone /> {tx("Announcement bar")}
          </h2>
          <label className="row switch-row">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => {
                setEnabled(e.target.checked);
                setSaved(false);
              }}
            />
            {tx(enabled ? "Shown on the website" : "Hidden")}
          </label>
        </div>
        <p className="muted">
          {tx(
            "Short messages that scroll under the website's header: offers, new courses, dates. Visitors can close the bar; it comes back when you change the messages.",
          )}
        </p>
        <div className="sitebar-preview" style={{ background: color }} dir="rtl" aria-hidden="true">
          <div>
            {preview.length
              ? preview.map((x, i) => <span key={i}>{x.ar || x.en}</span>)
              : tx("Write a message to see the preview")}
          </div>
        </div>
        {items.map((x, i) => (
          <div className="sitebar-item" key={i}>
            <b>{i + 1}</b>
            <label>
              {tx("Message in Arabic")}
              <input dir="rtl" maxLength={160} value={x.ar} onChange={(e) => change(i, "ar", e.target.value)} />
            </label>
            <label>
              {tx("Message in English")}
              <input dir="ltr" maxLength={160} value={x.en} onChange={(e) => change(i, "en", e.target.value)} />
            </label>
            <label>
              {tx("Link (optional)")}
              <input
                dir="ltr"
                placeholder="/library/courses"
                value={x.href}
                onChange={(e) => change(i, "href", e.target.value.trim())}
              />
            </label>
            <div className="row">
              <button type="button" className="icon" title={tx("Move up")} onClick={() => move(i, -1)} disabled={!i}>
                <ArrowUp />
              </button>
              <button
                type="button"
                className="icon"
                title={tx("Move down")}
                onClick={() => move(i, 1)}
                disabled={i === items.length - 1}
              >
                <ArrowDown />
              </button>
              <button
                type="button"
                className="icon"
                title={tx("Delete")}
                onClick={() => setItems((all) => (all.length > 1 ? all.filter((_, j) => j !== i) : [{ en: "", ar: "", href: "" }]))}
              >
                <Trash2 />
              </button>
            </div>
          </div>
        ))}
        {items.length < 12 && (
          <button type="button" onClick={() => setItems((all) => [...all, { en: "", ar: "", href: "" }])}>
            <Plus /> {tx("Add a message")}
          </button>
        )}
        <div className="columns">
          <label>
            {tx("Colour")}
            <span className="row tone-pick">
              {tones.map(([t, c]) => (
                <button
                  key={t}
                  type="button"
                  aria-label={t}
                  aria-pressed={tone === t}
                  className={"tone" + (tone === t ? " on" : "")}
                  style={{ background: c }}
                  onClick={() => setTone(t)}
                />
              ))}
            </span>
          </label>
          <label>
            {tx("Speed")} ({tx(speed <= 25 ? "Fast" : speed >= 60 ? "Slow" : "Medium")})
            <input
              type="range"
              min={15}
              max={120}
              step={5}
              value={135 - speed}
              onChange={(e) => setSpeed(135 - Number(e.target.value))}
            />
          </label>
        </div>
        <div className="row">
          <button
            type="button"
            className="primary"
            disabled={busy}
            onClick={async () => {
              const ok = await send({ action: "saveSitebar", enabled, tone, speed, items });
              setSaved(!!ok);
            }}
          >
            {tx("Save")}
          </button>
          {saved && <span className="done-note">{tx("Saved. Open the website to see it.")}</span>}
        </div>
      </div>
    </div>
  );
}
