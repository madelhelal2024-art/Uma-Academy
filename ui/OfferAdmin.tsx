"use client";
// Course bundles and learning paths: administrators group published courses
// into one offer. A bundle sells two or more courses at one price; a learning
// path orders courses from first to last. Buying or joining either enrols the
// learner in every course.
import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Layers,
  Map,
  Pencil,
  Plus,
  Route,
  X,
  Lightbulb,
  Check,
} from "lucide-react";
import { tx } from "./i18n";
import { api } from "./api";
import RichText from "./RichText";
import { PAY_CURRENCY, currencies, type Row } from "../lib/domain";
import { priceOf } from "../lib/store";

type Mode = "Bundle" | "Path";
const money = (n: number, c = "USD") =>
  (n % 1 ? n.toFixed(2) : String(n)) + " " + c;
const localDate = (v?: string) => {
  if (!v) return "";
  const d = new Date(v);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
async function upload(file: File) {
  const form = new FormData();
  form.append("file", file);
  return (await api(form)).fileId as string;
}
const levels = ["Beginner", "Intermediate", "Advanced", "All levels"];

export function OffersManager({
  mode,
  rows,
  busy,
  send,
}: {
  mode: Mode;
  rows: Row[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
}) {
  const [editing, edit] = useState<Row | null | undefined>(undefined);
  const list = rows
    .filter((r) => r.kind === "bundle" && (r.mode || "Bundle") === mode)
    .sort(
      (a, b) =>
        (a.position ?? 1e9) - (b.position ?? 1e9) ||
        a.title.localeCompare(b.title),
    );
  const courses = rows.filter((r) => r.kind === "course" && !r.archived);
  const sold = (b: Row) =>
    rows.filter(
      (r) =>
        r.kind === "order" &&
        r.status === "Approved" &&
        (r.ref === b.id || r.items?.includes(b.id)),
    ).length;
  if (editing !== undefined)
    return (
      <OfferEditor
        mode={mode}
        offer={editing}
        courses={courses}
        busy={busy}
        send={send}
        done={() => edit(undefined)}
      />
    );
  const Icon = mode === "Bundle" ? Layers : Route;
  return (
    <div className="stack course-admin offers">
      <section className="course-hero">
        <div>
          <small className="section-label">
            {tx(mode === "Bundle" ? "Bundle studio" : "Learning paths")}
          </small>
          <h2>{tx(mode === "Bundle" ? "Bundles" : "Learning paths")}</h2>
          <p>
            {tx(
              mode === "Bundle"
                ? "Sell two or more courses together at one price."
                : "Order courses into one journey, from the first to the last.",
            )}
          </p>
        </div>
        <button className="primary" onClick={() => edit(null)}>
          <Plus />{" "}
          {tx(mode === "Bundle" ? "Create a bundle" : "Create a learning path")}
        </button>
      </section>
      {!list.length ? (
        <div className="panel empty-state">
          <Icon />
          <p>
            {tx(
              mode === "Bundle" ? "No bundles yet." : "No learning paths yet.",
            )}
          </p>
        </div>
      ) : (
        <div className="quiz-grid">
          {list.map((b) => {
            const inside = (b.items || [])
              .map((id) => courses.find((c) => c.id === id))
              .filter(Boolean) as Row[];
            const value = inside.reduce((n, c) => n + priceOf(c), 0);
            const now = priceOf(b);
            return (
              <article className="quiz-card offer-card" key={b.id}>
                <button className="quiz-title" onClick={() => edit(b)}>
                  <i>
                    <Icon />
                  </i>
                  <span>
                    <b dir="auto">{b.title}</b>
                    <small>
                      <span className={"tag " + b.status}>{tx(b.status)}</span>
                      {b.level ? " · " + tx(b.level) : ""}
                    </small>
                  </span>
                </button>
                <ol className="offer-courses">
                  {inside.map((c) => (
                    <li key={c.id} dir="auto">
                      {c.title}
                    </li>
                  ))}
                </ol>
                <div className="quiz-nums">
                  <span>
                    <b>{inside.length}</b>
                    <small>{tx("Courses")}</small>
                  </span>
                  <span className="green">
                    <b>{now ? money(now, b.currency) : tx("Free")}</b>
                    <small>{tx("Price")}</small>
                  </span>
                  <span className="teal">
                    <b>
                      {sold(b)}
                      {b.maxSales ? " / " + b.maxSales : ""}
                    </b>
                    <small>{tx("Sales")}</small>
                  </span>
                </div>
                <footer>
                  {value > now
                    ? tx("Learners save") + " " + money(value - now, b.currency)
                    : tx("Courses value") + " " + money(value, b.currency)}
                  <button
                    className="plain"
                    style={{ marginInlineStart: "auto" }}
                    onClick={() => edit(b)}
                  >
                    <Pencil /> {tx("Edit")}
                  </button>
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function OfferEditor({
  mode,
  offer: b,
  courses,
  busy,
  send,
  done,
}: {
  mode: Mode;
  offer: Row | null;
  courses: Row[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
  done: () => void;
}) {
  const [f, set] = useState({
    title: b?.title || "",
    summary: b?.summary || "",
    rich: b?.rich || "",
    level: b?.level || "",
    items: b?.items || ([] as string[]),
    cover: b?.cover || "",
    banner: b?.banner || "",
    free: b ? !b.amount : false,
    amount: b?.amount ? String(b.amount) : "",
    currency: b?.currency || (b?.amount ? "USD" : PAY_CURRENCY),
    salePrice: b?.salePrice != null ? String(b.salePrice) : "",
    start: localDate(b?.start),
    end: localDate(b?.end),
    maxSales: b?.maxSales ? String(b.maxSales) : "",
    position: b?.position != null ? String(b.position) : "",
    published: b ? b.status === "Published" : false,
  });
  const [loading, load] = useState("");
  const [problem, fail] = useState("");
  const put = (patch: Partial<typeof f>) => set({ ...f, ...patch });
  const need = mode === "Bundle" ? 2 : 1;
  const chosen = f.items
    .map((id) => courses.find((c) => c.id === id))
    .filter(Boolean) as Row[];
  const value = chosen.reduce((n, c) => n + priceOf(c), 0);
  const steps = [
    ["Basic info", !!f.title.trim() && !!f.summary.trim()],
    ["Courses", f.items.length >= need],
    ["Media", !!f.cover],
    ["Pricing & publish", f.free || !!f.amount],
  ] as const;
  const progress = Math.round(
    (steps.filter(([, ok]) => ok).length / steps.length) * 100,
  );
  const move = (i: number, by: number) => {
    const next = [...f.items];
    const [x] = next.splice(i, 1);
    next.splice(i + by, 0, x);
    put({ items: next });
  };
  const image = async (key: "cover" | "banner", file?: File) => {
    if (!file) return;
    load(key);
    fail("");
    try {
      put({ [key]: await upload(file) } as any);
    } catch (e: any) {
      fail(tx(e.message));
    } finally {
      load("");
    }
  };
  return (
    <form
      className="stack course-admin offer-editor"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await send({
          action: "saveBundle",
          id: b?.id,
          mode,
          title: f.title,
          summary: f.summary,
          rich: f.rich,
          level: mode === "Path" ? f.level : "",
          items: f.items,
          cover: f.cover,
          banner: mode === "Path" ? f.banner : "",
          amount: f.free ? "" : f.amount,
          currency: f.currency,
          salePrice: f.free ? "" : f.salePrice,
          start: f.start ? new Date(f.start).toISOString() : "",
          end: f.end ? new Date(f.end).toISOString() : "",
          maxSales: f.maxSales,
          position: f.position,
          status: f.published ? "Published" : "Draft",
        });
        if (ok) done();
      }}
    >
      <div className="crumbs top row">
        <button type="button" className="plain" onClick={done}>
          <X /> {tx(mode === "Bundle" ? "Back to bundles" : "Back to paths")}
        </button>
      </div>
      <section className="course-hero">
        <div>
          <small className="section-label">
            {tx(mode === "Bundle" ? "Bundle studio" : "Learning paths")}
          </small>
          <h2>
            {b
              ? tx("Edit:") + " " + b.title
              : tx(
                  mode === "Bundle"
                    ? "Create New Bundle"
                    : "Create New Learning Path",
                )}
          </h2>
          <p>
            {tx(
              mode === "Bundle"
                ? "Bring your published courses together into one learning experience."
                : "Add a learning path to organise your courses.",
            )}
          </p>
        </div>
      </section>
      <div className="details-grid reverse">
        <div className="stack">
          <section className="panel stack">
            <h3>{tx("Basic information")}</h3>
            <label>
              {tx(mode === "Bundle" ? "Bundle name" : "Path name")}{" "}
              <em className="req">*</em>
              <input
                dir="auto"
                required
                maxLength={300}
                value={f.title}
                onChange={(e) => put({ title: e.target.value })}
              />
            </label>
            <label>
              {tx("Short description")} <em className="req">*</em>
              <textarea
                dir="auto"
                required
                rows={2}
                maxLength={500}
                value={f.summary}
                onChange={(e) => put({ summary: e.target.value })}
              />
              <small>
                {tx("Shown on the card.")} {f.summary.length}/500
              </small>
            </label>
            <div>
              <span className="field-label">{tx("Full description")}</span>
              <RichText
                value={f.rich}
                onChange={(v: string) => put({ rich: v })}
                rows={6}
              />
            </div>
            {mode === "Path" && (
              <label>
                {tx("Level")} <em className="req">*</em>
                <select
                  required
                  value={f.level}
                  onChange={(e) => put({ level: e.target.value })}
                >
                  <option value="">{tx("-- Select level --")}</option>
                  {levels.map((l) => (
                    <option key={l} value={l}>
                      {tx(l)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </section>

          <section className="panel stack">
            <h3>
              {tx(
                mode === "Bundle"
                  ? "Included courses"
                  : "Select and order courses",
              )}
            </h3>
            <div className="pick-list offer-pick">
              {courses.map((c) => (
                <label key={c.id} className="check">
                  <input
                    type="checkbox"
                    style={{ width: "auto" }}
                    checked={f.items.includes(c.id)}
                    onChange={(e) =>
                      put({
                        items: e.target.checked
                          ? [...f.items, c.id]
                          : f.items.filter((x) => x !== c.id),
                      })
                    }
                  />{" "}
                  <span dir="auto">{c.title}</span>{" "}
                  <small className={"tag " + c.status}>{tx(c.status)}</small>
                </label>
              ))}
            </div>
            <small>
              {tx(
                mode === "Bundle"
                  ? "Select at least 2 courses to create a bundle."
                  : "Select at least one course, then order them from easiest to hardest.",
              )}
            </small>
            <h4>
              {tx("Selected courses (in order)")}: {chosen.length}
            </h4>
            {!chosen.length ? (
              <p className="empty">
                {tx("Select courses from above to appear here")}
              </p>
            ) : (
              <ol className="answer-list offer-order">
                {chosen.map((c, i) => (
                  <li key={c.id} className="row between">
                    <span dir="auto">
                      <b>{i + 1}.</b> {c.title}
                      {c.status !== "Published" && (
                        <small>
                          {" "}
                          ·{" "}
                          {tx("Draft: learners join it once it is published.")}
                        </small>
                      )}
                    </span>
                    <span className="row">
                      <button
                        type="button"
                        className="plain"
                        aria-label={tx("Move up")}
                        disabled={i === 0}
                        onClick={() => move(i, -1)}
                      >
                        <ArrowUp />
                      </button>
                      <button
                        type="button"
                        className="plain"
                        aria-label={tx("Move down")}
                        disabled={i === chosen.length - 1}
                        onClick={() => move(i, 1)}
                      >
                        <ArrowDown />
                      </button>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="panel stack">
            <h3>{tx("Images & media")}</h3>
            {(mode === "Path"
              ? (["cover", "banner"] as const)
              : (["cover"] as const)
            ).map((key) => (
              <div className="row offer-image" key={key}>
                {f[key] ? (
                  <img
                    alt=""
                    src={"/api/files/" + encodeURIComponent(f[key])}
                  />
                ) : (
                  <span className="offer-image-empty">
                    <Map />
                  </span>
                )}
                <label>
                  {tx(key === "cover" ? "Thumbnail" : "Banner image")}
                  <input
                    type="file"
                    accept="image/*"
                    aria-label={tx(
                      key === "cover" ? "Thumbnail" : "Banner image",
                    )}
                    disabled={!!loading}
                    onChange={(e) => image(key, e.target.files?.[0])}
                  />
                  <small>
                    {tx("Recommended size")}:{" "}
                    {key === "banner"
                      ? "1920×600"
                      : mode === "Bundle"
                        ? "1280×720"
                        : "400×300"}
                  </small>
                </label>
                {f[key] && (
                  <button
                    type="button"
                    className="plain"
                    onClick={() => put({ [key]: "" } as any)}
                  >
                    {tx("Remove")}
                  </button>
                )}
              </div>
            ))}
            {loading && <small>{tx("Uploading…")}</small>}
          </section>

          <section className="panel stack">
            <h3>{tx("Pricing")}</h3>
            <label className="check">
              <input
                type="checkbox"
                style={{ width: "auto" }}
                checked={f.free}
                onChange={(e) => put({ free: e.target.checked })}
              />{" "}
              {tx(mode === "Bundle" ? "Free bundle" : "Free path")}
            </label>
            {!f.free && (
              <div className="columns">
                <label>
                  {tx("Original price")} <em className="req">*</em>
                  <input
                    type="number"
                    min={0.01}
                    step="0.01"
                    required
                    value={f.amount}
                    onChange={(e) => put({ amount: e.target.value })}
                  />
                </label>
                <label>
                  {tx("Price after discount")}
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={f.salePrice}
                    onChange={(e) => put({ salePrice: e.target.value })}
                  />
                  <small>{tx("Leave empty if there is no discount")}</small>
                </label>
                <label>
                  {tx("Currency")}
                  <select
                    value={f.currency}
                    onChange={(e) => put({ currency: e.target.value })}
                  >
                    {currencies.map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            {value > 0 && (
              <p className="notice teal">
                {tx("The selected courses are worth")}{" "}
                {money(value, f.currency)}.{" "}
                {tx(
                  "Price the offer below that so the saving is clear to learners.",
                )}
              </p>
            )}
            <h4>{tx("Availability")}</h4>
            <div className="columns">
              <label>
                {tx("Start date")}
                <input
                  type="datetime-local"
                  value={f.start}
                  onChange={(e) => put({ start: e.target.value })}
                />
              </label>
              <label>
                {tx("End date")}
                <input
                  type="datetime-local"
                  value={f.end}
                  onChange={(e) => put({ end: e.target.value })}
                />
              </label>
              <label>
                {tx("Max sales")}
                <input
                  type="number"
                  min={1}
                  value={f.maxSales}
                  onChange={(e) => put({ maxSales: e.target.value })}
                />
                <small>{tx("Leave empty for no limit")}</small>
              </label>
              <label>
                {tx("Display order")}
                <input
                  type="number"
                  min={0}
                  value={f.position}
                  onChange={(e) => put({ position: e.target.value })}
                />
                <small>{tx("Lowest shows first")}</small>
              </label>
            </div>
            <label className="check">
              <input
                type="checkbox"
                style={{ width: "auto" }}
                checked={f.published}
                onChange={(e) => put({ published: e.target.checked })}
              />{" "}
              {tx(mode === "Bundle" ? "Activate bundle" : "Publish path")}
              <small> · {tx("If not published, it stays as a draft.")}</small>
            </label>
          </section>
          {problem && <p role="alert">{problem}</p>}
          <div className="row">
            <button className="primary" disabled={busy || !!loading}>
              {tx(mode === "Bundle" ? "Save bundle" : "Save path")}
            </button>
            <button type="button" onClick={done}>
              {tx("Cancel")}
            </button>
          </div>
        </div>

        <aside className="stack">
          <section className="panel stack">
            <h3>{tx("Form status")}</h3>
            <span className="mini-bar">
              <i style={{ width: progress + "%" }} />
            </span>
            <small>
              {tx("Form progress")}: {progress}%
            </small>
            <div className="flag-grid single">
              {steps.map(([name, ok]) => (
                <span key={name} className={ok ? "ok" : ""}>
                  {ok ? <Check /> : <X />} {tx(name)}
                </span>
              ))}
            </div>
          </section>
          <section className="panel stack">
            <h3>
              <Lightbulb /> {tx("Tips")}
            </h3>
            <ul className="tips">
              <li>
                {tx("Choose related, sequential courses that cover one topic.")}
              </li>
              <li>
                {tx(
                  "Order courses from easiest to hardest for a logical progression.",
                )}
              </li>
              <li>
                {tx(
                  "Set a price lower than the sum of the courses to attract learners.",
                )}
              </li>
              <li>
                {tx(
                  "Write a clear description of the benefit and the expected outcome.",
                )}
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </form>
  );
}
