"use client";
import { useState } from "react";
import dynamic from "next/dynamic";
import { FileView } from "./PdfView";
const HtmlLesson = dynamic(() => import("./CourseBuilder").then((m) => m.HtmlLesson), { ssr: false });
import {
  BookOpen,
  Plus,
  Pencil,
  ArrowRight,
  Ticket,
  ExternalLink,
  X,
  Trash2,
  BookOpenText,
} from "lucide-react";
import { activeLocale, tx } from "./i18n";
import { readBook, type Ebook } from "../lib/ebook";
import { api } from "./api";
import { PAY_CURRENCY, currencies, defaultShelves, type Row } from "../lib/domain";
import { ageGroups, couponUses, priceOf } from "../lib/store";

const money = (n: number, c = "USD") =>
  (n % 1 ? n.toFixed(2) : String(n)) + " " + c;
const localDate = (v?: string) => {
  if (!v) return "";
  const d = new Date(v);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};
const EbookStudio = dynamic(() => import("./EbookStudio"), { ssr: false });

async function upload(file: File) {
  const form = new FormData();
  form.append("file", file);
  return (await api(form)).fileId as string;
}

// The kind of a book on the shelf: PDF, interactive (HTML book or link),
// or a package of several books.
const bookType = (b: Row) =>
  b.format === "series"
    ? "Series volume"
    : b.format === "pack"
      ? "Package"
      : b.format === "pdf"
        ? "PDF"
        : "Interactive";
export function BooksAdmin({
  rows,
  busy,
  send,
  start = false,
}: {
  rows: Row[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
  // Open the form for a new book straight away.
  start?: boolean;
}) {
  const [editing, edit] = useState<Row | null | undefined>(
    start ? null : undefined,
  );
  const [type, setType] = useState("");
  // The book itself, opened here (not its store page).
  const [viewing, view] = useState<Row | null>(null);
  const all = rows.filter((r) => r.kind === "book");
  const books = all.filter((b) => !type || bookType(b) === type);
  const sold = (id: string) =>
    rows.filter(
      (r) =>
        r.kind === "order" &&
        r.status === "Approved" &&
        (r.ref === id || r.items?.includes(id)),
    ).length;
  if (editing !== undefined)
    return (
      <BookEditor
        book={editing}
        rows={rows}
        busy={busy}
        send={send}
        done={() => edit(undefined)}
      />
    );
  return (
    <div className="stack store-admin">
      {viewing && <BookPreview book={viewing} rows={rows} close={() => view(null)} />}
      <div className="panel row between">
        <div>
          <h2>
            <BookOpen /> {tx("Library · Books")}
          </h2>
          <small>
            {tx(
              "PDF and interactive books, sold in the website library and read in each learner's library.",
            )}
          </small>
        </div>
        <div className="row">
          <a
            className="button"
            href="/library"
            target="_blank"
            rel="noreferrer"
          >
            <ExternalLink /> {tx("Open the library")}
          </a>
          <button type="button" className="primary" onClick={() => edit(null)}>
            <Plus /> {tx("Add a book")}
          </button>
        </div>
      </div>
      <div className="row type-chips" role="group" aria-label={tx("Book type")}>
        {["", "PDF", "Interactive", "Package", "Series volume"].map((t) => (
          <button
            key={t}
            type="button"
            className={type === t ? "chip on" : "chip"}
            aria-pressed={type === t}
            onClick={() => setType(t)}
          >
            {tx(t || "All")} ·{" "}
            {t ? all.filter((b) => bookType(b) === t).length : all.length}
          </button>
        ))}
      </div>
      {books.length ? (
        <div className="course-grid">
          {books.map((b) => (
            <article className="course-card" key={b.id}>
              <div className="cover">
                {b.cover ? (
                  <img src={"/api/files/" + b.cover} alt="" loading="lazy" />
                ) : (
                  <BookOpen />
                )}
                <span className={"tag " + b.status}>{tx(b.status)}</span>
                <span className="tag">{tx(bookType(b))}</span>
                <span className="price">
                  {b.amount ? money(priceOf(b), b.currency) : tx("Free")}
                </span>
              </div>
              <div className="stack body">
                <small className="category">
                  {[b.bookSeries, b.part, b.ageGroup, b.level]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
                <h3 dir="auto">{b.title}</h3>
                <div className="meta">
                  <span>
                    {sold(b.id)} {tx("sold")}
                  </span>
                  <span>
                    {b.format === "series"
                      ? tx("Series volume") +
                        " · " +
                        rows.filter(
                          (r) => r.kind === "readlesson" && r.ref === b.id,
                        ).length +
                        " " +
                        tx("lessons")
                      : b.format === "pack"
                      ? tx("Series package") + " · " + (b.items?.length || 0)
                      : b.format === "html"
                        ? "HTML"
                        : b.format === "pdf"
                          ? "PDF"
                          : tx("Link")}
                  </span>
                  <span>
                    {(b.previews || []).length} {tx("preview pages")}
                  </span>
                </div>
                <div className="row actions">
                  <button type="button" onClick={() => view(b)}>
                    {tx("View")}
                  </button>
                  <a
                    className="button plain"
                    href={"/library/" + b.id}
                    target="_blank"
                    rel="noreferrer"
                    title={tx("How buyers see it")}
                  >
                    {tx("Store page")}
                  </a>
                  <button
                    type="button"
                    className="primary"
                    onClick={() => edit(b)}
                  >
                    <Pencil /> {tx("Edit")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={tx("Delete") + " · " + b.title}
                    onClick={() => {
                      if (confirm(tx("Delete this book from the library?")))
                        send({ action: "deleteBook", id: b.id });
                    }}
                  >
                    {tx("Delete")}
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="panel empty">
          <BookOpen />
          <p>{tx("No books yet. Add the first book.")}</p>
        </div>
      )}
    </div>
  );
}

function BookEditor({
  book: b,
  rows,
  busy,
  send,
  done,
}: {
  book: Row | null;
  rows: Row[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
  done: () => void;
}) {
  const [f, set] = useState({
    title: b?.title || "",
    titleAr: b?.titleAr || "",
    body: b?.body || "",
    bookSeries: b?.bookSeries || "",
    part: b?.part || "",
    ageGroup: b?.ageGroup || "",
    level: b?.level || "",
    cover: b?.cover || "",
    previews: b?.previews || ([] as string[]),
    file: b?.file || "",
    url: b?.url || "",
    amount: b?.amount ? String(b.amount) : "",
    currency: b?.currency || (b?.amount ? "USD" : PAY_CURRENCY),
    salePrice: b?.salePrice != null ? String(b.salePrice) : "",
    saleStart: localDate(b?.saleStart),
    saleEnd: localDate(b?.saleEnd),
    mode: b?.mode || "Purchase",
    status: b?.status || "Published",
    bundle: b?.bundle || "",
    position: b?.position != null ? String(b.position) : "",
    video: b?.video || "",
    pack: b?.format === "pack" ? b.items || [] : ([] as string[]),
    shelves: (b?.shelves || defaultShelves).map((x) => ({ ...x })),
  });
  const [kind, setKind] = useState(
    b?.format === "pack" ? "pack" : b?.format === "series" ? "series" : "book",
  );
  const books = rows.filter(
    (r) => r.kind === "book" && r.format !== "pack" && r.id !== b?.id,
  );
  const [loading, load] = useState("");
  const [problem, fail] = useState("");
  const put = (patch: Partial<typeof f>) => set({ ...f, ...patch });
  const courses = rows.filter((r) => r.kind === "course");
  const pick = async (
    tag: string,
    file: File | undefined,
    done: (id: string) => void,
  ) => {
    if (!file) return;
    load(tag);
    fail("");
    try {
      done(await upload(file));
    } catch (e: any) {
      fail(tx(e.message));
    } finally {
      load("");
    }
  };
  return (
    <>
    <form
      className="panel stack store-admin"
      onSubmit={async (e) => {
        e.preventDefault();
        const ok = await send({
          action: "saveBook",
          id: b?.id,
          updated: b?.updated,
          ...f,
          pack: kind === "pack" ? f.pack : undefined,
          file: kind !== "book" ? "" : f.file,
          url: kind !== "book" ? "" : f.url,
          series: kind === "series",
          shelves: kind === "series" ? f.shelves : undefined,
          salePrice: f.amount ? f.salePrice : "",
          saleStart:
            f.salePrice && f.saleStart
              ? new Date(f.saleStart).toISOString()
              : "",
          saleEnd:
            f.salePrice && f.saleEnd ? new Date(f.saleEnd).toISOString() : "",
        });
        if (ok) done();
      }}
    >
      <div className="row between">
        <h2>{b ? tx("Edit book") : tx("Add a book")}</h2>
        <button type="button" onClick={done}>
          <ArrowRight /> {tx("Back")}
        </button>
      </div>
      <div className="choice-cards">
        {[
          ["book", "A single book", "One book with its own file or link"],
          [
            "pack",
            "Series package",
            "Several books sold together at a lower price",
          ],
          [
            "series",
            "Volume with lessons",
            "A juz' with its books, each made of interactive lessons",
          ],
        ].map(([k, title, note]) => (
          <button
            type="button"
            key={k}
            className={kind === k ? "selected" : ""}
            onClick={() => setKind(k)}
          >
            <b>{tx(title)}</b>
            <small>{tx(note)}</small>
          </button>
        ))}
      </div>
      <div className="columns">
        <label>
          {tx("Title")}
          <input
            required
            maxLength={160}
            dir="auto"
            value={f.title}
            onChange={(e) => put({ title: e.target.value })}
          />
        </label>
        <label>
          {tx("Title (Arabic)")}
          <input
            maxLength={160}
            dir="rtl"
            value={f.titleAr}
            onChange={(e) => put({ titleAr: e.target.value })}
          />
        </label>
        <label>
          {tx("Series")}
          <input
            maxLength={120}
            dir="auto"
            value={f.bookSeries}
            placeholder={tx("e.g. Attakallum")}
            onChange={(e) => put({ bookSeries: e.target.value })}
          />
        </label>
        <label>
          {tx("Part (optional)")}
          <input
            maxLength={120}
            dir="auto"
            value={f.part}
            placeholder={tx("e.g. Juz' Amma")}
            onChange={(e) => put({ part: e.target.value })}
          />
        </label>
        <label>
          {tx("Order in the series")}
          <input
            type="number"
            min={0}
            max={999}
            value={f.position}
            placeholder="1"
            onChange={(e) => put({ position: e.target.value })}
          />
        </label>
        <label>
          {tx("Age group")}
          <select
            value={f.ageGroup}
            onChange={(e) => put({ ageGroup: e.target.value })}
          >
            <option value="">—</option>
            {ageGroups.map((a) => (
              <option key={a} value={a}>
                {tx(a)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx("Level")}
          <input
            maxLength={90}
            dir="auto"
            value={f.level}
            onChange={(e) => put({ level: e.target.value })}
          />
        </label>
        <label>
          {tx("Status")}
          <select
            value={f.status}
            onChange={(e) => put({ status: e.target.value })}
          >
            {(kind === "series"
              ? ["Published", "Coming soon", "Draft", "Archived"]
              : ["Published", "Draft", "Archived"]
            ).map((x) => (
              <option key={x} value={x}>
                {tx(x)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx("Bundled course (optional)")}
          <select
            value={f.bundle}
            onChange={(e) => put({ bundle: e.target.value })}
          >
            <option value="">{tx("No course")}</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
          <small>
            {tx("Buying the book also enrols the buyer in this course.")}
          </small>
        </label>
      </div>
      <label>
        {tx("Description")}
        <textarea
          rows={4}
          maxLength={8000}
          dir="auto"
          value={f.body}
          onChange={(e) => put({ body: e.target.value })}
        />
      </label>
      {kind === "pack" ? (
        <fieldset className="stack">
          <legend>{tx("Books in the package")}</legend>
          {books.length < 2 ? (
            <small>{tx("Add at least two books first.")}</small>
          ) : (
            books
              .filter(
                (x) =>
                  f.pack.includes(x.id) ||
                  ((!f.bookSeries || x.bookSeries === f.bookSeries) &&
                    (!f.part || x.part === f.part)),
              )
              .sort((x, y) => (x.position ?? 999) - (y.position ?? 999))
              .map((x) => (
                <label key={x.id} className="check">
                  <input
                    type="checkbox"
                    style={{ width: "auto" }}
                    checked={f.pack.includes(x.id)}
                    onChange={(e) =>
                      put({
                        pack: e.target.checked
                          ? [...f.pack, x.id]
                          : f.pack.filter((id) => id !== x.id),
                      })
                    }
                  />{" "}
                  <span dir="auto">{x.title}</span>{" "}
                  <small>
                    {x.amount
                      ? x.amount + " " + (x.currency || "USD")
                      : tx("Free")}
                    {x.status !== "Published" ? " · " + tx(x.status) : ""}
                  </small>
                </label>
              ))
          )}
          <small>
            {f.pack.length} {tx("books")} · {tx("Price apart")}:{" "}
            {books
              .filter((x) => f.pack.includes(x.id))
              .reduce((n, x) => n + (x.amount || 0), 0)}{" "}
            {f.currency}
            {f.bookSeries ? " · " + tx("Showing books of this series") : ""}
          </small>
        </fieldset>
      ) : kind === "series" ? (
        <fieldset className="stack">
          <legend>{tx("Books in this volume")}</legend>
          <small>
            {tx(
              "One purchase opens every lesson in these books. Add the lessons after saving the volume.",
            )}
          </small>
          {f.shelves.map((x, i) => {
            const edit = (patch: Partial<typeof x>) =>
              put({
                shelves: f.shelves.map((y, k) =>
                  k === i ? { ...y, ...patch } : y,
                ),
              });
            return (
              <div className="columns shelf-edit" key={i}>
                <label>
                  {tx("Book name (English)")}
                  <input
                    required
                    maxLength={80}
                    value={x.en}
                    onChange={(e) => edit({ en: e.target.value })}
                  />
                </label>
                <label>
                  {tx("Book name (Arabic)")}
                  <input
                    required
                    maxLength={80}
                    dir="rtl"
                    value={x.ar}
                    onChange={(e) => edit({ ar: e.target.value })}
                  />
                </label>
                <label>
                  {tx("About the book (English)")}
                  <input
                    maxLength={200}
                    value={x.about || ""}
                    onChange={(e) => edit({ about: e.target.value })}
                  />
                </label>
                <label>
                  {tx("About the book (Arabic)")}
                  <input
                    maxLength={200}
                    dir="rtl"
                    value={x.aboutAr || ""}
                    onChange={(e) => edit({ aboutAr: e.target.value })}
                  />
                </label>
              </div>
            );
          })}
          <div className="row">
            {f.shelves.length < 8 && (
              <button
                type="button"
                onClick={() =>
                  put({ shelves: [...f.shelves, { en: "", ar: "" }] })
                }
              >
                <Plus /> {tx("Add a book")}
              </button>
            )}
            {f.shelves.length > 1 && (
              <button
                type="button"
                onClick={() => put({ shelves: f.shelves.slice(0, -1) })}
              >
                <X /> {tx("Remove the last book")}
              </button>
            )}
          </div>
        </fieldset>
      ) : (
        <fieldset className="stack">
          <legend>{tx("The book")}</legend>
          <label>
            {tx("Book file (interactive HTML or PDF)")}
            <input
              type="file"
              accept=".html,.htm,text/html,application/pdf"
              onChange={(e) =>
                pick("file", e.target.files?.[0], (file) => put({ file }))
              }
            />
            <small>
              {loading === "file"
                ? tx("Uploading…")
                : f.file
                  ? tx("Uploaded file attached")
                  : tx(
                      "HTML books are read in a protected viewer inside the platform.",
                    )}
            </small>
          </label>
          <label>
            {tx("Or an interactive link")}
            <input
              type="url"
              dir="ltr"
              placeholder="https://"
              value={f.url}
              onChange={(e) => put({ url: e.target.value })}
            />
          </label>
        </fieldset>
      )}
      <label>
        {tx("Preview video (optional)")}
        <input
          type="url"
          dir="ltr"
          placeholder="https://muse.ai/v/…  ·  https://youtube.com/watch?v=…"
          value={f.video}
          onChange={(e) => put({ video: e.target.value })}
        />
        <small>
          {tx(
            "Use the link of one video (muse.ai/v/…, YouTube or Vimeo). Collection links cannot be shown.",
          )}
        </small>
      </label>
      <fieldset className="stack">
        <legend>{tx("Cover and preview pages")}</legend>
        <div className="media-pick">
          <div className="cover-preview">
            {f.cover ? (
              <img src={"/api/files/" + f.cover} alt="" />
            ) : (
              <BookOpen />
            )}
          </div>
          <label>
            {tx("Cover image")}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={(e) =>
                pick("cover", e.target.files?.[0], (cover) => put({ cover }))
              }
            />
            {loading === "cover" && <small>{tx("Uploading…")}</small>}
          </label>
        </div>
        <label>
          {tx("Preview pages (up to 8 images)")}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            multiple
            disabled={f.previews.length >= 8}
            onChange={async (e) => {
              const files = [...(e.target.files || [])].slice(
                0,
                8 - f.previews.length,
              );
              load("previews");
              fail("");
              try {
                const ids: string[] = [];
                for (const file of files) ids.push(await upload(file));
                set((v) => ({
                  ...v,
                  previews: [...v.previews, ...ids].slice(0, 8),
                }));
              } catch (x: any) {
                fail(tx(x.message));
              } finally {
                load("");
              }
            }}
          />
          <small>
            {loading === "previews"
              ? tx("Uploading…")
              : tx(
                  "Visitors see these pages before buying. The book itself stays private.",
                )}
          </small>
        </label>
        <div className="preview-strip">
          {f.previews.map((id, i) => (
            <div key={id + i}>
              <img src={"/api/files/" + id} alt="" />
              <button
                type="button"
                className="icon"
                title={tx("Remove")}
                onClick={() =>
                  put({ previews: f.previews.filter((_, k) => k !== i) })
                }
              >
                <X />
              </button>
            </div>
          ))}
        </div>
      </fieldset>
      <fieldset className="columns">
        <legend>{tx("Price")}</legend>
        <label>
          {tx("Access")}
          <select
            value={f.mode}
            onChange={(e) => put({ mode: e.target.value })}
          >
            <option value="Purchase">{tx("Sold in the store")}</option>
            <option value="Included">
              {tx("Included with the library plan")}
            </option>
          </select>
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
        <label>
          {tx("Price")} <small>{tx("(empty for free)")}</small>
          <input
            type="number"
            min={0}
            step="0.01"
            value={f.amount}
            onChange={(e) => put({ amount: e.target.value })}
          />
        </label>
        <label>
          {tx("Sale price (optional)")}
          <input
            type="number"
            min={0}
            step="0.01"
            value={f.salePrice}
            onChange={(e) => put({ salePrice: e.target.value })}
          />
        </label>
        {f.salePrice && (
          <>
            <label>
              {tx("Sale starts")}
              <input
                type="datetime-local"
                value={f.saleStart}
                onChange={(e) => put({ saleStart: e.target.value })}
              />
            </label>
            <label>
              {tx("Sale ends")}
              <input
                type="datetime-local"
                value={f.saleEnd}
                onChange={(e) => put({ saleEnd: e.target.value })}
              />
            </label>
          </>
        )}
      </fieldset>
      {problem && <p role="alert">{problem}</p>}
      <div className="row">
        <button className="primary" disabled={busy || !!loading}>
          {tx("Save")}
        </button>
        <button type="button" onClick={done}>
          {tx("Cancel")}
        </button>
      </div>
    </form>
    {b?.format === "series" && kind === "series" && (
      <VolumeLessons volume={b} rows={rows} busy={busy} send={send} />
    )}
    </>
  );
}

// The lessons of a series volume, book by book: each an interactive HTML
// file, a free preview or for owners, published or announced.
function VolumeLessons({
  volume,
  rows,
  busy,
  send,
}: {
  volume: Row;
  rows: Row[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
}) {
  const shelves = volume.shelves || [];
  const all = rows
    .filter((r) => r.kind === "readlesson" && r.ref === volume.id)
    .sort(
      (a, b) =>
        (a.unitIndex ?? 0) - (b.unitIndex ?? 0) ||
        (a.position ?? 999) - (b.position ?? 999),
    );
  const blank = {
    id: "",
    title: "",
    titleAr: "",
    body: "",
    shelf: "0",
    position: "",
    preview: false,
    status: "Published",
    file: "",
    cover: "",
    pdf: "",
  };
  const [f, set] = useState<typeof blank | null>(null);
  const [loading, load] = useState(false);
  const [problem, fail] = useState("");
  // The book studio, open with the lesson's book (or a new one).
  const [studio, setStudio] = useState<Ebook | null>(null);
  const [studioNote, setStudioNote] = useState("");
  const openStudio = async () => {
    if (!f) return;
    fail("");
    let book: Ebook | null = null;
    if (f.file) {
      const text = await fetch("/api/files/" + f.file).then((r) => (r.ok ? r.text() : "")).catch(() => "");
      book = readBook(text);
      if (!book && !confirm(tx("This lesson's file was not made in the book studio. Start a new book in its place?"))) return;
    }
    setStudio(book || { v: 1, title: f.titleAr || f.title || "", dir: "rtl", color: "#104f3b", pages: [] });
  };
  const put = (patch: Partial<typeof blank>) =>
    set((v) => ({ ...v!, ...patch }));
  return (
    <section className="panel stack store-admin volume-lessons">
      <div className="row between">
        <h3>{tx("Lessons")}</h3>
        <button
          type="button"
          className="primary"
          onClick={() => {
            fail("");
            set({ ...blank });
          }}
        >
          <Plus /> {tx("Add a lesson")}
        </button>
      </div>
      {f && (
        <form
          className="stack lesson-form"
          onSubmit={async (e) => {
            e.preventDefault();
            fail("");
            const ok = await send({
              action: "saveReadLesson",
              id: f.id || undefined,
              book: volume.id,
              shelf: Number(f.shelf),
              title: f.title,
              titleAr: f.titleAr,
              body: f.body,
              position: f.position,
              preview: f.preview,
              status: f.status,
              file: f.file,
              cover: f.cover || undefined,
              pdf: f.pdf || undefined,
            });
            if (ok) set(null);
          }}
        >
          <div className="columns">
            <label>
              {tx("Book")}
              <select
                value={f.shelf}
                onChange={(e) => put({ shelf: e.target.value })}
              >
                {shelves.map((x, i) => (
                  <option key={i} value={i}>
                    {x.ar} · {x.en}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tx("Lesson title (English)")}
              <input
                required
                maxLength={160}
                value={f.title}
                placeholder="Lesson 01 · Surah An-Nas"
                onChange={(e) => put({ title: e.target.value })}
              />
            </label>
            <label>
              {tx("Lesson title (Arabic)")}
              <input
                maxLength={160}
                dir="rtl"
                value={f.titleAr}
                placeholder="الدرس 01 · سورة الناس"
                onChange={(e) => put({ titleAr: e.target.value })}
              />
            </label>
            <label>
              {tx("Short note (optional)")}
              <input
                maxLength={300}
                dir="auto"
                value={f.body}
                placeholder="6 verses · Interactive"
                onChange={(e) => put({ body: e.target.value })}
              />
            </label>
            <label>
              {tx("Order")}
              <input
                type="number"
                min={0}
                max={999}
                value={f.position}
                placeholder="1"
                onChange={(e) => put({ position: e.target.value })}
              />
            </label>
            <label>
              {tx("Status")}
              <select
                value={f.status}
                onChange={(e) => put({ status: e.target.value })}
              >
                {["Published", "Coming soon", "Draft"].map((x) => (
                  <option key={x} value={x}>
                    {tx(x)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="check">
            <input
              type="checkbox"
              style={{ width: "auto" }}
              checked={f.preview}
              onChange={(e) => put({ preview: e.target.checked })}
            />{" "}
            {tx("Free preview: open for every visitor")}
          </label>
          <label>
            {tx("Lesson file (interactive HTML)")}
            <input
              type="file"
              accept=".html,.htm,text/html"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                load(true);
                fail("");
                try {
                  const id = await upload(file);
                  put({ file: id });
                } catch (x: any) {
                  fail(tx(x.message));
                } finally {
                  load(false);
                }
              }}
            />
            <small>
              {loading
                ? tx("Uploading…")
                : f.file
                  ? tx("Uploaded file attached")
                  : tx("Up to 4 MB. Lessons open in a protected reader.")}
            </small>
          </label>
          <div className="row es-open">
            <button type="button" onClick={openStudio}>
              <BookOpenText /> {tx(f.file ? "Edit in the book studio" : "Write in the book studio")}
            </button>
            {studioNote && <small role="status">{studioNote}</small>}
          </div>
          {studio && (
            <EbookStudio
              start={studio}
              onClose={() => setStudio(null)}
              onSaved={(id) => {
                put({ file: id });
                setStudio(null);
                setStudioNote(tx("The book is attached. Save the lesson to publish it."));
              }}
            />
          )}
          <label>
            {tx("Book pages for Book view (PDF, optional)")}
            <input
              type="file"
              accept="application/pdf,.pdf"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                load(true);
                fail("");
                try {
                  put({ pdf: await upload(file) });
                } catch (x: any) {
                  fail(tx(x.message));
                } finally {
                  load(false);
                }
              }}
            />
            <small>
              {f.pdf
                ? tx("Uploaded file attached")
                : tx("Readers switch between the interactive lesson and these pages.")}
            </small>
          </label>
          <label>
            {tx("Lesson picture (optional)")}
            <input
              type="file"
              accept="image/*"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                load(true);
                fail("");
                try {
                  put({ cover: await upload(file) });
                } catch (x: any) {
                  fail(tx(x.message));
                } finally {
                  load(false);
                }
              }}
            />
            <small>
              {f.cover
                ? tx("Uploaded file attached")
                : tx("Shown beside the lesson in the book's list.")}
            </small>
          </label>
          {problem && <p role="alert">{problem}</p>}
          <div className="row">
            <button className="primary" disabled={busy || loading}>
              {tx("Save lesson")}
            </button>
            <button type="button" onClick={() => set(null)}>
              {tx("Cancel")}
            </button>
          </div>
        </form>
      )}
      {shelves.map((x, n) => {
        const list = all.filter((l) => (l.unitIndex ?? 0) === n);
        return (
          <div className="stack" key={n}>
            <h4>
              {x.ar} · {x.en} <small>({list.length})</small>
            </h4>
            {list.length ? (
              <ol className="lesson-admin-list">
                {list.map((l) => (
                  <li key={l.id} className="row between">
                    <span>
                      <b dir="auto">{l.titleAr || l.title}</b>{" "}
                      <small>
                        {tx(l.status)}
                        {l.preview ? " · " + tx("Free preview") : ""}
                        {l.file ? "" : " · " + tx("No file yet")}
                      </small>
                    </span>
                    <span className="row">
                      {l.status !== "Coming soon" && (
                        <a
                          className="button"
                          href={"/library/read/" + l.id}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {tx("View")}
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          set({
                            id: l.id,
                            title: l.title,
                            titleAr: l.titleAr || "",
                            body: l.body || "",
                            shelf: String(l.unitIndex ?? 0),
                            position:
                              l.position != null ? String(l.position) : "",
                            preview: !!l.preview,
                            status: l.status,
                            file: l.file || "",
                            cover: l.cover || "",
                            pdf: l.pdf || "",
                          })
                        }
                      >
                        <Pencil /> {tx("Edit")}
                      </button>
                      <button
                        type="button"
                        className="plain danger"
                        aria-label={tx("Delete") + " · " + l.title}
                        disabled={busy}
                        onClick={() => {
                          if (confirm(tx("Delete this lesson?")))
                            send({ action: "deleteReadLesson", id: l.id });
                        }}
                      >
                        <Trash2 />
                      </button>
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <small>{tx("No lessons in this book yet.")}</small>
            )}
          </div>
        );
      })}
    </section>
  );
}

export function CouponsAdmin({
  rows,
  busy,
  send,
}: {
  rows: Row[];
  busy: boolean;
  send: (p: any) => Promise<boolean>;
}) {
  const [editing, edit] = useState<Row | null | undefined>();
  const coupons = rows.filter((r) => r.kind === "coupon");
  const state = { version: 0, users: [], rows };
  return (
    <div className="stack store-admin">
      <div className="panel row between">
        <h2>
          <Ticket /> {tx("Coupons")}
        </h2>
        <button type="button" className="primary" onClick={() => edit(null)}>
          <Plus /> {tx("Add a coupon")}
        </button>
      </div>
      {editing !== undefined && (
        <CouponForm
          key={editing?.id || "new"}
          editing={editing}
          busy={busy}
          send={send}
          close={() => edit(undefined)}
        />
      )}
      <div className="panel scroll">
        {coupons.length ? (
          <table>
            <thead>
              <tr>
                <th>{tx("Code")}</th>
                <th>{tx("Discount")}</th>
                <th>{tx("Used")}</th>
                <th>{tx("Ends")}</th>
                <th>{tx("Status")}</th>
                <th>{tx("Actions")}</th>
              </tr>
            </thead>
            <tbody>
              {coupons.map((c) => (
                <tr key={c.id}>
                  <td dir="ltr">
                    <b>{c.code}</b>
                  </td>
                  <td>
                    {c.mode === "Percent"
                      ? c.amount + "%"
                      : money(c.amount || 0, c.currency)}
                    {(c.cap || c.min) && (
                      <small className="muted-line">
                        {c.cap ? tx("Maximum discount") + " " + money(c.cap, c.currency || "USD") : ""}
                        {c.cap && c.min ? " · " : ""}
                        {c.min ? tx("Minimum purchase") + " " + money(c.min, c.currency || "USD") : ""}
                      </small>
                    )}
                  </td>
                  <td>
                    {couponUses(state as any, c.id)}
                    {c.limit ? " / " + c.limit : ""}
                  </td>
                  <td>{c.end ? new Date(c.end).toLocaleDateString() : "—"}</td>
                  <td>
                    <span
                      className={
                        "tag " + (c.status === "Active" ? "Active" : "")
                      }
                    >
                      {tx(c.status)}
                    </span>
                  </td>
                  <td>
                    <button type="button" onClick={() => edit(c)}>
                      <Pencil /> {tx("Edit")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <div className="empty">
            <Ticket />
            <p>{tx("No coupons yet.")}</p>
          </div>
        )}
      </div>
    </div>
  );
}

// A coupon: its code (typed or generated), what it takes off and when it
// works, with a live preview of how learners see it.
function CouponForm({
  editing,
  busy,
  send,
  close,
}: {
  editing: Row | null;
  busy: boolean;
  send: (data: any) => Promise<boolean | unknown>;
  close: () => void;
}) {
  const [f, set] = useState({
    code: editing?.code || "",
    body: editing?.body || "",
    mode: editing?.mode || "Percent",
    amount: editing?.amount != null ? String(editing.amount) : "",
    cap: editing?.cap != null ? String(editing.cap) : "",
    min: editing?.min != null ? String(editing.min) : "",
    currency: editing ? editing.currency || "USD" : PAY_CURRENCY,
    start: localDate(editing?.start),
    end: localDate(editing?.end),
    limit: editing?.limit != null ? String(editing.limit) : "",
    perLearner: editing?.perLearner != null ? String(editing.perLearner) : "1",
    status: editing?.status || "Active",
  });
  const up = (k: keyof typeof f) => (e: { target: { value: string } }) =>
    set({ ...f, [k]: k === "code" ? e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "") : e.target.value });
  const generate = () => {
    const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    set({ ...f, code: "ALA-" + Array.from(bytes, (b) => abc[b % abc.length]).join("") });
  };
  const value = Number(f.amount) || 0;
  const off = f.mode === "Percent" ? value + "%" : value + " " + f.currency;
  return (
    <div className="coupon-editor">
      <form
        className="panel stack"
        onSubmit={async (e) => {
          e.preventDefault();
          const ok = await send({
            action: "saveCoupon",
            id: editing?.id,
            ...f,
            start: f.start ? new Date(f.start).toISOString() : "",
            end: f.end ? new Date(f.end).toISOString() : "",
          });
          if (ok) close();
        }}
      >
        <h2>
          <Ticket /> {tx("Coupon details")}
        </h2>
        <div className="row coupon-code">
          <label className="grow">
            {tx("Coupon code")} *
            <input
              required
              dir="ltr"
              minLength={3}
              maxLength={30}
              value={f.code}
              onChange={up("code")}
              placeholder="SUMMER2026"
            />
          </label>
          <button type="button" className="dark" onClick={generate}>
            {tx("Generate a code")}
          </button>
        </div>
        <label>
          {tx("Description")}
          <textarea dir="auto" maxLength={300} rows={2} value={f.body} onChange={up("body")} placeholder={tx("What the coupon is for…")} />
        </label>
        <div className="columns three">
          <label>
            {tx("Discount type")} *
            <select value={f.mode} onChange={up("mode")}>
              <option value="Percent">{tx("Percentage (%)")}</option>
              <option value="Amount">{tx("Fixed amount")}</option>
            </select>
          </label>
          <label>
            {tx("Discount value")} *
            <input type="number" required min={0.01} max={f.mode === "Percent" ? 100 : 100000} step="0.01" value={f.amount} onChange={up("amount")} />
          </label>
          <label>
            {tx("Maximum discount")}
            <input type="number" min={0} step="0.01" disabled={f.mode !== "Percent"} value={f.cap} onChange={up("cap")} />
            <small>{tx("Percentage only")}</small>
          </label>
          <label>
            {tx("Minimum purchase")}
            <input type="number" min={0} step="0.01" value={f.min} onChange={up("min")} />
          </label>
          <label>
            {tx("Currency")}
            <select value={f.currency} onChange={up("currency")}>
              {currencies.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </label>
          <label>
            {tx("Total uses")}
            <input type="number" min={0} value={f.limit} onChange={up("limit")} placeholder={tx("Unlimited")} />
          </label>
          <label>
            {tx("Uses per learner")}
            <select value={f.perLearner} onChange={up("perLearner")}>
              <option value="1">{tx("Once")}</option>
              <option value="2">{tx("Twice")}</option>
              <option value="3">3</option>
              <option value="5">5</option>
              <option value="">{tx("Unlimited")}</option>
            </select>
          </label>
          <label>
            {tx("Valid from")}
            <input type="datetime-local" value={f.start} onChange={up("start")} />
          </label>
          <label>
            {tx("Valid until")}
            <input type="datetime-local" value={f.end} onChange={up("end")} />
          </label>
          <label>
            {tx("Status")}
            <select value={f.status} onChange={up("status")}>
              <option value="Active">{tx("Active")}</option>
              <option value="Disabled">{tx("Disabled")}</option>
            </select>
          </label>
        </div>
        <p className="hint">{tx("Coupons apply in the store: books, packages, recorded courses and live-class plans bought online.")}</p>
        <div className="row">
          <button className="primary" disabled={busy}>
            {tx("Save coupon")}
          </button>
          <button type="button" onClick={close}>
            {tx("Cancel")}
          </button>
        </div>
      </form>
      <aside className="panel coupon-preview">
        <h3>{tx("Coupon preview")}</h3>
        <div className={"coupon-card" + (f.status === "Disabled" ? " off" : "")}>
          <small>{tx("Discount code")}</small>
          <strong dir="ltr">{f.code || "COUPON"}</strong>
          <b dir="ltr">{off}</b>
          <small>{tx("off")}</small>
          <span>
            {f.perLearner === "1" ? tx("Once per learner") : f.perLearner ? f.perLearner + " " + tx("times per learner") : tx("No limit per learner")}
          </span>
          {(f.end || f.min) && (
            <span>
              {f.end ? tx("Until") + " " + new Date(f.end).toLocaleDateString() : ""}
              {f.end && f.min ? " · " : ""}
              {f.min ? tx("Min.") + " " + f.min + " " + f.currency : ""}
            </span>
          )}
        </div>
        <p className="hint">{tx("Learners see the coupon like this when they apply it.")}</p>
        {f.code && (
          <button type="button" onClick={() => navigator.clipboard?.writeText(f.code)}>
            {tx("Copy code")}
          </button>
        )}
      </aside>
    </div>
  );
}

// A book opened for the administration: the PDF in the reader, an
// interactive (HTML) book as learners see it, a series with its lessons.
function BookPreview({ book, rows, close }: { book: Row; rows: Row[]; close: () => void }) {
  const lessons = rows
    .filter((r) => r.kind === "readlesson" && r.ref === book.id)
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0));
  return (
    <div className="shade" onClick={close}>
      <section className={"dialog book-preview" + (book.format === "series" || lessons.length ? " wide" : "")} role="dialog" aria-label={book.title} onClick={(e) => e.stopPropagation()}>
        <header className="row between">
          <h2 dir="auto">{book.title}</h2>
          <button type="button" onClick={close} aria-label={tx("Close")}>
            ×
          </button>
        </header>
        {book.file && book.format === "pdf" ? (
          <FileView file={book.file} title={book.title} download print />
        ) : book.file && book.format === "html" ? (
          <HtmlLesson file={book.file} />
        ) : book.format === "series" || lessons.length ? (
          <SeriesPreview book={book} lessons={lessons} />
        ) : book.url ? (
          <a className="button primary" href={book.url} target="_blank" rel="noreferrer">
            {tx("Open the book's link")}
          </a>
        ) : book.items?.length ? (
          <div className="stack">
            <p>{tx("A package of these books:")}</p>
            {book.items.map((id) => {
              const x = rows.find((r) => r.id === id);
              return x ? <b key={id} dir="auto">{x.title}</b> : null;
            })}
          </div>
        ) : (
          <p className="empty">{tx("This book has no file yet. Edit it to add one.")}</p>
        )}
      </section>
    </div>
  );
}

// A series opened for the administration: its lessons by book on one side,
// numbered, with their state; the chosen lesson shown beside them exactly as
// learners read it.
function SeriesPreview({ book, lessons }: { book: Row; lessons: Row[] }) {
  const [open, setOpen] = useState(lessons.find((l) => l.status !== "Coming soon")?.id || "");
  const shelves = (book.shelves || []).length ? book.shelves! : [{ en: "Lessons", ar: "الدروس" }];
  const ar = activeLocale().startsWith("ar");
  const read = (id: string) => (ar ? "/ar" : "") + "/library/read/" + id;
  const current = lessons.find((l) => l.id === open);
  if (!lessons.length) return <p className="empty">{tx("No lessons in this book yet.")}</p>;
  return (
    <div className="series-preview">
      <nav className="series-list" aria-label={tx("Lessons")}>
        {shelves.map((sh, n) => {
          const list = lessons.filter((l) => (l.unitIndex ?? 0) === n);
          if (!list.length) return null;
          return (
            <div key={n} className="series-shelf">
              <h3>
                {ar ? sh.ar : sh.en} <small>{list.length}</small>
              </h3>
              <ol>
                {list.map((l, i) => {
                  const soon = l.status === "Coming soon";
                  return (
                    <li key={l.id}>
                      <button
                        type="button"
                        className={(l.id === open ? "on " : "") + (soon ? "soon" : "")}
                        disabled={soon}
                        aria-current={l.id === open ? "true" : undefined}
                        onClick={() => setOpen(l.id)}
                      >
                        {l.cover ? <img src={"/api/files/" + l.cover} alt="" /> : <b className="num">{String(i + 1).padStart(2, "0")}</b>}
                        <span>
                          <strong dir="auto">{(ar && l.titleAr) || l.title}</strong>
                          <small dir="auto">
                            {tx("Lesson")} {i + 1}
                            {l.body ? " · " + l.body : ""}
                          </small>
                        </span>
                        <em className={"tag " + (soon ? "" : l.status === "Draft" ? "Draft" : l.preview ? "ok" : "Published")}>
                          {tx(soon ? "Coming soon" : l.status === "Draft" ? "Draft" : l.preview ? "Free" : "Published")}
                        </em>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          );
        })}
      </nav>
      <div className="series-view">
        {current ? (
          <>
            <div className="row between">
              <b dir="auto">{(ar && current.titleAr) || current.title}</b>
              <a className="button" href={read(current.id)} target="_blank" rel="noreferrer">
                {tx("Open in a new tab")}
              </a>
            </div>
            <iframe key={current.id + ar} title={current.title} src={read(current.id)} />
          </>
        ) : (
          <p className="empty">{tx("Choose a lesson to read it here.")}</p>
        )}
      </div>
    </div>
  );
}
