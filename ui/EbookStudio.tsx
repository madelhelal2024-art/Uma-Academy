"use client";
// The book studio: write an interactive lesson page by page (content and
// activities), see it live, and save it as the lesson's file. An existing
// file made here opens again with all its pages.
import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Copy, Plus, Trash2, X, Save, FileText, ListChecks, CheckCheck, Link2, ArrowDownUp, TextCursorInput, Table } from "lucide-react";
import { tx } from "./i18n";
import { pageNonce } from "./nonce";
import { api } from "./api";
import { ebookHtml, PAGE_TYPES, type Ebook, type EbookPage, type PageType } from "../lib/ebook";

const TYPE: Record<PageType, { label: string; icon: any }> = {
  content: { label: "Content page", icon: FileText },
  choice: { label: "Multiple choice", icon: ListChecks },
  truefalse: { label: "True or false", icon: CheckCheck },
  match: { label: "Matching", icon: Link2 },
  order: { label: "Put the words in order", icon: ArrowDownUp },
  blank: { label: "Fill in the blank", icon: TextCursorInput },
  table: { label: "Table", icon: Table },
};
const id = () => "p" + Math.random().toString(36).slice(2, 9);
const fresh = (type: PageType): EbookPage => {
  const p: EbookPage = { id: id(), type, title: "" };
  if (type === "choice") Object.assign(p, { text: "", options: ["", ""], answer: 0 });
  if (type === "truefalse") Object.assign(p, { text: "", answer: true });
  if (type === "match") Object.assign(p, { pairs: [["", ""], ["", ""]] });
  if (type === "table") Object.assign(p, { text: "", rows: [["", ""], ["", ""], ["", ""]] });
  if (type === "order" || type === "blank" || type === "content") p.text = "";
  return p;
};
// A picture as a JPEG data URL, at most 1400px wide.
const pictureData = (file: File) =>
  createImageBitmap(file).then((bmp) => {
    const k = Math.min(1, 1400 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.82);
  });
const fileData = (file: File) =>
  new Promise<string>((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(String(r.result));
    r.onerror = () => no(new Error("The file could not be read"));
    r.readAsDataURL(file);
  });
const kb = (n: number) => (n < 1024 * 1024 ? Math.round(n / 1024) + " KB" : (n / 1024 / 1024).toFixed(1) + " MB");

export default function EbookStudio({ start, onSaved, onClose }: { start: Ebook; onSaved: (fileId: string) => void; onClose: () => void }) {
  const [book, setBook] = useState<Ebook>(start);
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState("");
  const [problem, setProblem] = useState("");
  const page = book.pages[at];
  // The page's script nonce (scripts expose it as a property), so the live
  // preview's player may run under the page's Content-Security-Policy.
  const nonce = useMemo(pageNonce, []);
  const html = useMemo(() => ebookHtml(book, at, nonce), [book, at, nonce]);
  const size = new Blob([html]).size;
  const setPage = (patch: Partial<EbookPage>) =>
    setBook((b) => ({ ...b, pages: b.pages.map((p, i) => (i === at ? { ...p, ...patch } : p)) }));
  const add = (type: PageType) => {
    setBook((b) => ({ ...b, pages: [...b.pages.slice(0, at + 1), fresh(type), ...b.pages.slice(at + 1)] }));
    setAt(book.pages.length ? at + 1 : 0);
  };
  const move = (d: number) => {
    const to = at + d;
    if (to < 0 || to >= book.pages.length) return;
    setBook((b) => {
      const pages = b.pages.slice();
      [pages[at], pages[to]] = [pages[to], pages[at]];
      return { ...b, pages };
    });
    setAt(to);
  };
  const save = async () => {
    setProblem("");
    setBusy(tx("Saving…"));
    try {
      const file = new File([ebookHtml(book)], (book.title || "book").replace(/[^\w\u0600-\u06FF-]+/g, "-").slice(0, 60) + ".html", { type: "text/html" });
      let fileId: string;
      if (file.size > 3900000) {
        // Large books go straight to storage (administrators).
        const d = await api({ action: "bigUpload", name: file.name, size: file.size, level: "Books" });
        const put = await fetch(d.uploadUrl, { method: "PUT", headers: { "content-type": d.uploadType || "text/html", "x-upsert": "false" }, body: file }).catch(() => null);
        if (!put?.ok) {
          await api({ action: "discardFile", id: d.fileId }).catch(() => {});
          throw new Error("The upload did not finish. Please try again.");
        }
        fileId = d.fileId;
      } else {
        const form = new FormData();
        form.append("file", file);
        form.append("level", "Books");
        fileId = (await api(form)).fileId;
      }
      onSaved(fileId);
    } catch (e: any) {
      setProblem(tx(e.message));
    } finally {
      setBusy("");
    }
  };
  const media = (kind: "image" | "audio") => (
    <label className="es-media">
      {tx(kind === "image" ? "Picture" : "Narration (audio)")}
      <span className="row">
        <input
          type="file"
          accept={kind === "image" ? "image/jpeg,image/png,image/webp" : "audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/ogg"}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (!f) return;
            setProblem("");
            try {
              if (kind === "audio" && f.size > 1500000) throw new Error("Audio files must be under 1.5 MB");
              setPage({ [kind]: kind === "image" ? await pictureData(f) : await fileData(f) });
            } catch (x: any) {
              setProblem(tx(x.message));
            }
          }}
        />
        {page?.[kind] && (
          <button type="button" className="plain" onClick={() => setPage({ [kind]: undefined })}>
            {tx("Remove")}
          </button>
        )}
      </span>
      {kind === "image" && page?.image && <img src={page.image} alt="" className="es-thumb" />}
    </label>
  );
  return (
    <div className="es" role="dialog" aria-modal="true" aria-label={tx("Book studio")}>
      <header className="es-top">
        <b>{tx("Book studio")}</b>
        <input aria-label={tx("Book title")} placeholder={tx("Book title")} value={book.title} maxLength={160} onChange={(e) => setBook({ ...book, title: e.target.value })} />
        <select aria-label={tx("Direction")} value={book.dir} onChange={(e) => setBook({ ...book, dir: e.target.value as "rtl" | "ltr" })}>
          <option value="rtl">{tx("Arabic (right to left)")}</option>
          <option value="ltr">{tx("English (left to right)")}</option>
        </select>
        <input type="color" aria-label={tx("Colour")} value={book.color} onChange={(e) => setBook({ ...book, color: e.target.value })} />
        <small className={size > 3900000 ? "warn" : ""}>{kb(size)}</small>
        <span className="es-grow" />
        {problem && <span role="alert" className="error">{problem}</span>}
        <button type="button" className="primary" disabled={!!busy || !book.pages.length} onClick={save}>
          <Save /> {busy || tx("Save to the lesson")}
        </button>
        <button type="button" className="plain" aria-label={tx("Close")} onClick={onClose}>
          <X />
        </button>
      </header>
      <div className="es-body">
        <aside className="es-pages">
          <ol>
            {book.pages.map((p, i) => {
              const Icon = TYPE[p.type].icon;
              return (
                <li key={p.id}>
                  <button type="button" className={i === at ? "on" : ""} aria-current={i === at} onClick={() => setAt(i)}>
                    <b>{i + 1}</b> <Icon /> <span dir="auto">{p.title || tx(TYPE[p.type].label)}</span>
                  </button>
                </li>
              );
            })}
          </ol>
          <details className="es-add" open={!book.pages.length}>
            <summary>
              <Plus /> {tx("Add a page")}
            </summary>
            {PAGE_TYPES.map((t) => {
              const Icon = TYPE[t].icon;
              return (
                <button key={t} type="button" onClick={() => add(t)}>
                  <Icon /> {tx(TYPE[t].label)}
                </button>
              );
            })}
          </details>
        </aside>
        <section className="es-edit">
          {!page ? (
            <p className="empty">{tx("Add the first page from the list.")}</p>
          ) : (
            <div className="stack">
              <div className="row es-tools">
                <span className="es-kind">{tx(TYPE[page.type].label)}</span>
                <button type="button" className="plain" title={tx("Move up")} aria-label={tx("Move up")} disabled={at === 0} onClick={() => move(-1)}>
                  <ArrowUp />
                </button>
                <button type="button" className="plain" title={tx("Move down")} aria-label={tx("Move down")} disabled={at === book.pages.length - 1} onClick={() => move(1)}>
                  <ArrowDown />
                </button>
                <button
                  type="button"
                  className="plain"
                  title={tx("Duplicate")}
                  aria-label={tx("Duplicate")}
                  onClick={() => {
                    setBook((b) => ({ ...b, pages: [...b.pages.slice(0, at + 1), { ...structuredClone(page), id: id() }, ...b.pages.slice(at + 1)] }));
                    setAt(at + 1);
                  }}
                >
                  <Copy />
                </button>
                <button
                  type="button"
                  className="plain danger"
                  title={tx("Delete")}
                  aria-label={tx("Delete")}
                  onClick={() => {
                    if (!confirm(tx("Delete this page?"))) return;
                    setBook((b) => ({ ...b, pages: b.pages.filter((_, i) => i !== at) }));
                    setAt(Math.max(0, at - 1));
                  }}
                >
                  <Trash2 />
                </button>
              </div>
              <label>
                {tx("Page title")}
                <input dir="auto" value={page.title} maxLength={200} onChange={(e) => setPage({ title: e.target.value })} />
              </label>
              {page.type === "content" && (
                <label>
                  {tx("Text")}
                  <textarea dir="auto" rows={8} value={page.text || ""} maxLength={6000} onChange={(e) => setPage({ text: e.target.value })} />
                </label>
              )}
              {(page.type === "choice" || page.type === "truefalse") && (
                <label>
                  {tx(page.type === "choice" ? "Question" : "Statement")}
                  <textarea dir="auto" rows={3} value={page.text || ""} maxLength={6000} onChange={(e) => setPage({ text: e.target.value })} />
                </label>
              )}
              {page.type === "choice" && (
                <fieldset className="es-list">
                  <legend>{tx("Options (choose the right one)")}</legend>
                  {(page.options || []).map((o, i) => (
                    <div key={i} className="row">
                      <input type="radio" name="es-right" aria-label={tx("Right answer")} checked={page.answer === i} onChange={() => setPage({ answer: i })} />
                      <input dir="auto" value={o} maxLength={300} onChange={(e) => setPage({ options: page.options!.map((x, k) => (k === i ? e.target.value : x)) })} />
                      <button type="button" className="plain" aria-label={tx("Remove")} disabled={(page.options || []).length <= 2} onClick={() => setPage({ options: page.options!.filter((_, k) => k !== i), answer: Math.min(Number(page.answer) || 0, page.options!.length - 2) })}>
                        <X />
                      </button>
                    </div>
                  ))}
                  {(page.options || []).length < 8 && (
                    <button type="button" className="plain" onClick={() => setPage({ options: [...(page.options || []), ""] })}>
                      <Plus /> {tx("Add an option")}
                    </button>
                  )}
                </fieldset>
              )}
              {page.type === "truefalse" && (
                <fieldset className="es-list row">
                  <legend>{tx("The statement is")}</legend>
                  <label className="check">
                    <input type="radio" checked={page.answer === true} onChange={() => setPage({ answer: true })} /> {tx("True")}
                  </label>
                  <label className="check">
                    <input type="radio" checked={page.answer === false} onChange={() => setPage({ answer: false })} /> {tx("False")}
                  </label>
                </fieldset>
              )}
              {page.type === "match" && (
                <fieldset className="es-list">
                  <legend>{tx("Pairs (the learner matches the second to the first)")}</legend>
                  {(page.pairs || []).map(([a, b], i) => (
                    <div key={i} className="row">
                      <input dir="auto" value={a} maxLength={200} aria-label={tx("Item")} onChange={(e) => setPage({ pairs: page.pairs!.map((x, k) => (k === i ? [e.target.value, x[1]] : x)) })} />
                      <span aria-hidden="true">↔</span>
                      <input dir="auto" value={b} maxLength={200} aria-label={tx("Its match")} onChange={(e) => setPage({ pairs: page.pairs!.map((x, k) => (k === i ? [x[0], e.target.value] : x)) })} />
                      <button type="button" className="plain" aria-label={tx("Remove")} disabled={(page.pairs || []).length <= 2} onClick={() => setPage({ pairs: page.pairs!.filter((_, k) => k !== i) })}>
                        <X />
                      </button>
                    </div>
                  ))}
                  {(page.pairs || []).length < 10 && (
                    <button type="button" className="plain" onClick={() => setPage({ pairs: [...(page.pairs || []), ["", ""]] })}>
                      <Plus /> {tx("Add a pair")}
                    </button>
                  )}
                </fieldset>
              )}
              {page.type === "order" && (
                <label>
                  {tx("The sentence in the right order (the learner gets its words mixed)")}
                  <input dir="auto" value={page.text || ""} maxLength={600} onChange={(e) => setPage({ text: e.target.value })} />
                </label>
              )}
              {page.type === "blank" && (
                <label>
                  {tx("The sentence, with each missing word in [brackets]")}
                  <textarea dir="auto" rows={3} value={page.text || ""} maxLength={2000} placeholder="قُلْ أَعُوذُ بِرَبِّ [النَّاسِ]" onChange={(e) => setPage({ text: e.target.value })} />
                </label>
              )}
              {page.type === "table" && (
                <>
                  <label>
                    {tx("Text above the table (optional)")}
                    <textarea dir="auto" rows={2} value={page.text || ""} maxLength={6000} onChange={(e) => setPage({ text: e.target.value })} />
                  </label>
                  <fieldset className="es-list">
                    <legend>{tx("The table: the first row is the heading; write a cell as [answer] to make it a blank")}</legend>
                    <div className="es-table">
                      <table>
                        <tbody>
                          {(page.rows || []).map((r, ri) => (
                            <tr key={ri}>
                              {r.map((c, ci) => (
                                <td key={ci}>
                                  <input dir="auto" value={c} maxLength={200} className={ri === 0 ? "es-head" : ""} aria-label={tx(ri === 0 ? "Heading" : "Cell")} onChange={(e) => setPage({ rows: page.rows!.map((x, k) => (k === ri ? x.map((y, j) => (j === ci ? e.target.value : y)) : x)) })} />
                                </td>
                              ))}
                              <td>
                                <button type="button" className="plain" aria-label={tx("Remove the row")} disabled={(page.rows || []).length <= 2} onClick={() => setPage({ rows: page.rows!.filter((_, k) => k !== ri) })}>
                                  <X />
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="row">
                      {(page.rows || []).length < 15 && (
                        <button type="button" className="plain" onClick={() => setPage({ rows: [...page.rows!, page.rows![0].map(() => "")] })}>
                          <Plus /> {tx("Add a row")}
                        </button>
                      )}
                      {(page.rows?.[0]?.length || 0) < 6 && (
                        <button type="button" className="plain" onClick={() => setPage({ rows: page.rows!.map((x) => [...x, ""]) })}>
                          <Plus /> {tx("Add a column")}
                        </button>
                      )}
                      {(page.rows?.[0]?.length || 0) > 1 && (
                        <button type="button" className="plain" onClick={() => setPage({ rows: page.rows!.map((x) => x.slice(0, -1)) })}>
                          <X /> {tx("Remove the last column")}
                        </button>
                      )}
                    </div>
                  </fieldset>
                </>
              )}
              {media("image")}
              {media("audio")}
            </div>
          )}
        </section>
        <section className="es-preview" aria-label={tx("Preview")}>
          {/* The book runs in its own sealed frame, as in the reader. */}
          <iframe title={tx("Preview")} sandbox="allow-scripts" srcDoc={html} />
        </section>
      </div>
    </div>
  );
}
