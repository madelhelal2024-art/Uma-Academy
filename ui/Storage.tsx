"use client";
// File storage: everything uploaded to the academy, in folders by who
// uploaded it, and inside each person's folder by level. The administration
// has two menu entries, its own files and the teachers' files (one folder
// per teacher); a teacher has their own files only.
import { useEffect, useRef, useState } from "react";
import {
  Folder,
  FolderOpen,
  FileText,
  Image as ImageIcon,
  Music,
  Film,
  FileSpreadsheet,
  Presentation,
  Code2,
  Upload,
  Trash2,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  FolderInput,
  LayoutGrid,
  List,
  Search,
  Eye,
  X,
} from "lucide-react";
import { PdfView, pdfjs } from "./PdfView";
import { tx, activeLocale } from "./i18n";
import { api } from "./api";
import type { Row } from "../lib/domain";

type Person = { id: string; name: string; role: string };
// Uploads that pass through the website are limited by the hosting; the
// administration's larger files go straight to storage.
const SMALL = 4000000;
const BIG = 50000000;

const kindOf = (mode = "") =>
  mode.startsWith("image/")
    ? "Image"
    : mode.startsWith("audio/")
      ? "Audio"
      : mode.startsWith("video/")
        ? "Video"
        : mode === "application/pdf"
          ? "PDF"
          : mode === "text/html"
            ? "HTML"
            : mode.includes("spreadsheet")
              ? "Excel"
              : mode.includes("presentation")
                ? "PowerPoint"
                : mode.includes("word")
                  ? "Word"
                  : "File";
const icons: Record<string, any> = {
  Image: ImageIcon,
  Audio: Music,
  Video: Film,
  PDF: FileText,
  HTML: Code2,
  Excel: FileSpreadsheet,
  PowerPoint: Presentation,
  Word: FileText,
  File: FileText,
};
const sizeOf = (n?: number) =>
  !n
    ? "—"
    : n < 1024 * 1024
      ? Math.max(1, Math.round(n / 1024)) + " KB"
      : (n / 1024 / 1024).toFixed(1) + " MB";
const dateOf = (v: string) =>
  new Date(v).toLocaleDateString(activeLocale(), {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
const byName = (a: string, b: string) =>
  a.localeCompare(b, activeLocale(), { numeric: true });

// Folders nest with "/": "Arabic Language/Level One" is a level folder inside
// a program folder.
const clean = (p: string) =>
  p
    .split("/")
    .map((x) => x.trim())
    .filter(Boolean)
    .join("/");
const parts = (p: string) => (p ? p.split("/") : []);
// The first page of a PDF as a small picture, drawn when the card is seen.
function PdfThumb({ src }: { src: string }) {
  const box = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const c = box.current;
    if (!c) return;
    let gone = false;
    const io = new IntersectionObserver(async ([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      try {
        const lib = await pdfjs();
        const doc = await lib.getDocument({ url: src, isEvalSupported: false }).promise;
        const page = await doc.getPage(1);
        const v0 = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: 320 / v0.width });
        if (gone) return;
        c.width = vp.width;
        c.height = vp.height;
        await page.render({ canvasContext: c.getContext("2d")!, viewport: vp }).promise;
      } catch {
        if (!gone) setFailed(true);
      }
    });
    io.observe(c);
    return () => {
      gone = true;
      io.disconnect();
    };
  }, [src]);
  return failed ? <FileText /> : <canvas ref={box} aria-hidden="true" />;
}
function Thumb({ f }: { f: Row }) {
  const k = kindOf(f.mode);
  const src = "/api/files/" + f.id;
  if (k === "Image") return <img src={src} alt="" loading="lazy" />;
  if (k === "PDF") return <PdfThumb src={src} />;
  if (k === "Video") return <video src={src + "#t=1"} preload="metadata" muted playsInline aria-hidden="true" />;
  const Icon = icons[k];
  return <Icon />;
}

export function FileStorage({
  root,
  rows,
  users,
  me,
  busy,
  send,
}: {
  // "admin": the administration's files; "teachers": a folder per teacher;
  // "mine": a teacher's own files.
  root: "admin" | "teachers" | "mine";
  rows: Row[];
  users: Person[];
  me: Person;
  busy: boolean;
  send: (p?: any) => Promise<boolean>;
}) {
  const admin = me.role === "admin";
  const Sep = activeLocale().startsWith("ar") ? ChevronLeft : ChevronRight;
  const files = rows
    .filter((r) => r.kind === "file")
    .sort((a, b) => b.created.localeCompare(a.created));
  const roleOf = (id: string) => users.find((u) => u.id === id)?.role;
  const nameOf = (id: string) => users.find((u) => u.id === id)?.name || "—";
  // Inside the root: a teacher (teachers' files only), then a level.
  const [teacher, openTeacher] = useState("");
  const [level, openLevel] = useState("");
  const [folderName, setFolderName] = useState("");
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  useEffect(() => {
    try {
      if (localStorage.getItem("ala-storage-view") === "list") setLayout("list");
    } catch {}
  }, []);
  const pickLayout = (v: "grid" | "list") => {
    setLayout(v);
    try {
      localStorage.setItem("ala-storage-view", v);
    } catch {}
  };
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [preview, setPreview] = useState<Row | null>(null);
  const teachers = users
    .filter((u) => u.role === "teacher")
    .sort((a, b) => byName(a.name, b.name));
  // The files of the person whose folder is open.
  const owned =
    root === "admin"
      ? files.filter((f) => roleOf(f.author) === "admin")
      : root === "mine"
        ? files.filter((f) => f.author === me.id)
        : teacher
          ? files.filter((f) => f.author === teacher)
          : [];
  // Every folder path in use (and the folders above them).
  const paths = [
    ...new Set(
      owned.flatMap((f) => {
        const p = parts(clean(f.level || ""));
        return p.map((_, i) => p.slice(0, i + 1).join("/"));
      }),
    ),
  ].sort(byName);
  // Folders directly inside the open one.
  const depth = parts(level).length;
  const levels = paths.filter((p) => parts(p).length === depth + 1 && (!level || p.startsWith(level + "/")));
  const inside = (p: string) => owned.filter((f) => { const l = clean(f.level || ""); return l === p || l.startsWith(p + "/"); }).length;
  // Level names already used anywhere, offered when uploading.
  const known = [
    ...new Set(files.map((f) => f.level).filter(Boolean) as string[]),
  ].sort(byName);
  // Searching looks in every folder; otherwise the open folder's own files.
  const searching = !!query.trim() || !!type;
  const here = owned.filter(
    (f) =>
      (searching ? true : clean(f.level || "") === level) &&
      (!type || kindOf(f.mode) === type) &&
      (!query.trim() || (f.title + " " + (f.level || "")).toLowerCase().includes(query.trim().toLowerCase())),
  );
  const canUpload = root === "admin" || root === "mine";
  const inFolder = root !== "teachers" || !!teacher;

  async function upload(list: FileList | null) {
    if (!list?.length) return;
    const target = clean(folderName || level);
    setError("");
    try {
      for (const [i, f] of Array.from(list).entries()) {
        setProgress(
          tx("Uploading…") + (list.length > 1 ? ` ${i + 1}/${list.length}` : ""),
        );
        if (f.size > (admin ? BIG : SMALL))
          throw new Error(
            admin ? "Files must be under 50 MB" : "Files must be under 4 MB",
          );
        if (admin && f.size > SMALL) {
          // Straight to storage; the record is removed if the upload fails.
          const d = await api({
            action: "bigUpload",
            name: f.name,
            size: f.size,
            level: target,
          });
          const put = await fetch(d.uploadUrl, {
            method: "PUT",
            headers: {
              "content-type": d.uploadType || f.type,
              "x-upsert": "false",
            },
            body: f,
          }).catch(() => null);
          if (!put?.ok) {
            await api({ action: "discardFile", id: d.fileId }).catch(() => {});
            throw new Error("The upload did not finish. Please try again.");
          }
        } else {
          const form = new FormData();
          form.append("file", f);
          if (target) form.append("level", target);
          await api(form);
        }
      }
      if (target) openLevel(target);
      setFolderName("");
    } catch (e: any) {
      setError(tx(e.message));
    } finally {
      setProgress("");
      if (input.current) input.current.value = "";
      await send();
    }
  }
  const folderCard = (
    key: string,
    label: string,
    count: number,
    open: () => void,
  ) => (
    <button type="button" className="storage-folder" key={key} onClick={open}>
      <Folder />
      <b dir="auto">{label}</b>
      <small>
        {count} {tx("files")}
      </small>
    </button>
  );
  // The path at the top: root › teacher › level.
  const crumbs: [string, () => void][] = [
    [
      tx(
        root === "admin"
          ? "Administration files"
          : root === "teachers"
            ? "Teachers' files"
            : "My files",
      ),
      () => {
        openTeacher("");
        openLevel("");
      },
    ],
  ];
  if (teacher) crumbs.push([nameOf(teacher), () => openLevel("")]);
  parts(level).forEach((seg, i, all) => crumbs.push([seg, () => openLevel(all.slice(0, i + 1).join("/"))]));
  return (
    <div className="stack storage">
      <section className="panel stack storage-bar">
        <div
          className="row storage-crumbs"
          role="group"
          aria-label={tx("Folders")}
        >
          {crumbs.map(([label, go], i) => (
            <span key={i} className="row">
              {i > 0 && <Sep className="crumb-sep" />}
              <button
                type="button"
                className="plain"
                disabled={i === crumbs.length - 1}
                onClick={go}
              >
                {i === crumbs.length - 1 ? <FolderOpen /> : null}{" "}
                <span dir="auto">{label}</span>
              </button>
            </span>
          ))}
        </div>
        {canUpload && (
          <div className="row storage-upload">
            <label className="stack">
              <small>{tx("Level folder")}</small>
              <input
                list="storage-levels"
                value={folderName}
                placeholder={level || tx("e.g. Level One")}
                onChange={(e) => setFolderName(e.target.value)}
              />
              <datalist id="storage-levels">
                {known.map((l) => (
                  <option key={l} value={l} label={l} />
                ))}
              </datalist>
            </label>
            <input
              ref={input}
              type="file"
              multiple
              hidden
              aria-label={tx("Upload files")}
              accept=".pdf,.png,.jpg,.jpeg,.webp,.html,.htm,.mp3,.wav,.m4a,.mp4,.docx,.xlsx,.pptx"
              onChange={(e) => upload(e.target.files)}
            />
            <button
              type="button"
              className="primary"
              disabled={busy || !!progress}
              onClick={() => input.current?.click()}
            >
              <Upload /> {progress || tx("Upload files")}
            </button>
          </div>
        )}
      </section>
      {canUpload && (
        <small className="muted-note">
          {admin
            ? tx(
                "PDF, pictures, audio, MP4 video, HTML, Word, Excel and PowerPoint, up to 50 MB each.",
              )
            : tx(
                "PDF, pictures, audio, HTML, Word, Excel and PowerPoint, up to 4 MB each.",
              )}{" "}
          {tx(
            "Write a folder name to put the files in it; use / for a folder inside a folder, such as Arabic Language/Level One. Leave it empty for the top of the folder.",
          )}
        </small>
      )}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {root === "teachers" &&
        !teacher &&
        (teachers.length ? (
          <div className="storage-grid">
            {teachers.map((t) =>
              folderCard(
                t.id,
                t.name,
                files.filter((f) => f.author === t.id).length,
                () => {
                  openTeacher(t.id);
                  openLevel("");
                },
              ),
            )}
          </div>
        ) : (
          <p className="empty">{tx("No teachers yet")}</p>
        ))}
      {inFolder && (
        <div className="row storage-find">
          <label className="storage-search">
            <Search />
            <input type="search" aria-label={tx("Search files")} placeholder={tx("Search files")} value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <select aria-label={tx("Type")} value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">{tx("All types")}</option>
            {["Image", "PDF", "Video", "Audio", "Word", "Excel", "PowerPoint", "HTML"].map((k) => (
              <option key={k} value={k}>
                {tx(k)}
              </option>
            ))}
          </select>
          <span className="storage-views" role="group" aria-label={tx("View")}>
            <button type="button" className={layout === "grid" ? "on" : ""} aria-pressed={layout === "grid"} title={tx("Cards")} aria-label={tx("Cards")} onClick={() => pickLayout("grid")}>
              <LayoutGrid />
            </button>
            <button type="button" className={layout === "list" ? "on" : ""} aria-pressed={layout === "list"} title={tx("List")} aria-label={tx("List")} onClick={() => pickLayout("list")}>
              <List />
            </button>
          </span>
        </div>
      )}
      {inFolder && !!paths.length && (
        <nav className="storage-tree" aria-label={tx("Folders")}>
          <button type="button" className={!level ? "on" : ""} onClick={() => openLevel("")}>
            <FolderOpen /> {tx("All folders")} <small>{owned.length}</small>
          </button>
          {paths.map((p) => (
            <button
              key={p}
              type="button"
              className={level === p ? "on" : ""}
              style={{ paddingInlineStart: 10 + (parts(p).length - 1) * 16 }}
              onClick={() => {
                openLevel(p);
                setQuery("");
                setType("");
              }}
            >
              <Folder /> <span dir="auto">{parts(p).at(-1)}</span> <small>{inside(p)}</small>
            </button>
          ))}
        </nav>
      )}
      {inFolder && !searching && !!levels.length && (
        <div className="storage-grid">
          {levels.map((l) => folderCard("level:" + l, parts(l).at(-1)!, inside(l), () => openLevel(l)))}
        </div>
      )}
      {inFolder && (
        <section className="panel stack">
          {!here.length ? (
            <p className="empty">
              {searching
                ? tx("No files match")
                : level || !levels.length
                  ? tx("This folder is empty")
                  : tx("No files outside the level folders")}
            </p>
          ) : layout === "grid" ? (
            <div className="file-cards">
              {here.map((f) => {
                const k = kindOf(f.mode);
                return (
                  <article key={f.id} className="file-card">
                    <button type="button" className="file-thumb" aria-label={tx(k) + " · " + tx("Preview") + " · " + f.title} onClick={() => setPreview(f)}>
                      <Thumb f={f} />
                      <span className="file-kind">{tx(k)}</span>
                    </button>
                    <b dir="auto" title={f.title}>
                      {f.title}
                    </b>
                    <small>
                      {sizeOf(f.size)} · {dateOf(f.created)}
                      {searching && f.level ? " · " + f.level : ""}
                    </small>
                    <span className="row file-tools">
                      <button type="button" className="plain" title={tx("Preview")} aria-label={tx("Preview")} onClick={() => setPreview(f)}>
                        <Eye />
                      </button>
                      <a className="plain" href={"/api/files/" + f.id} target="_blank" rel="noreferrer" title={tx("Open")} aria-label={tx("Open") + " · " + f.title}>
                        <ArrowUpRight />
                      </a>
                      <button
                        type="button"
                        className="plain"
                        disabled={busy}
                        title={tx("Move to a level folder")}
                        aria-label={tx("Move to a level folder") + " · " + f.title}
                        onClick={() => {
                          const to = prompt(tx("Level folder (leave empty for the top of the folder)"), f.level || "");
                          if (to !== null) send({ action: "fileFolder", id: f.id, level: clean(to) });
                        }}
                      >
                        <FolderInput />
                      </button>
                      <button
                        type="button"
                        className="plain danger"
                        disabled={busy}
                        title={tx("Delete")}
                        aria-label={tx("Delete") + " · " + f.title}
                        onClick={() => confirm(tx("Delete this file?")) && send({ action: "discardFile", id: f.id })}
                      >
                        <Trash2 />
                      </button>
                    </span>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="table-scroll">
              <table className="attempts storage-table">
                <thead>
                  <tr>
                    <th>{tx("Name")}</th>
                    <th>{tx("Type")}</th>
                    <th>{tx("Size")}</th>
                    <th>{tx("Uploaded")}</th>
                    <th>{tx("Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {here.map((f) => {
                    const k = kindOf(f.mode);
                    const Icon = icons[k];
                    return (
                      <tr key={f.id}>
                        <td dir="auto">
                          <Icon /> {f.title}
                        </td>
                        <td>{tx(k)}</td>
                        <td dir="ltr">{sizeOf(f.size)}</td>
                        <td>{dateOf(f.created)}</td>
                        <td className="row">
                          <a
                            className="button"
                            href={"/api/files/" + f.id}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {tx("Open")} <ArrowUpRight />
                          </a>
                          <button
                            type="button"
                            className="plain"
                            disabled={busy}
                            aria-label={
                              tx("Move to a level folder") + " · " + f.title
                            }
                            title={tx("Move to a level folder")}
                            onClick={() => {
                              const to = prompt(
                                tx(
                                  "Level folder (leave empty for the top of the folder)",
                                ),
                                f.level || "",
                              );
                              if (to !== null)
                                send({
                                  action: "fileFolder",
                                  id: f.id,
                                  level: clean(to),
                                });
                            }}
                          >
                            <FolderInput />
                          </button>
                          <button
                            type="button"
                            className="plain danger"
                            disabled={busy}
                            aria-label={tx("Delete") + " · " + f.title}
                            onClick={() => {
                              if (confirm(tx("Delete this file?")))
                                send({ action: "discardFile", id: f.id });
                            }}
                          >
                            <Trash2 />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
      {preview && (
        <div className="file-preview" role="dialog" aria-modal="true" aria-label={preview.title} onClick={() => setPreview(null)}>
          <div className="file-preview-box" onClick={(e) => e.stopPropagation()}>
            <header>
              <b dir="auto">{preview.title}</b>
              <span className="row">
                <a className="button" href={"/api/files/" + preview.id} target="_blank" rel="noreferrer">
                  {tx("Open")} <ArrowUpRight />
                </a>
                <button type="button" className="plain" aria-label={tx("Close")} onClick={() => setPreview(null)}>
                  <X />
                </button>
              </span>
            </header>
            {(() => {
              const k = kindOf(preview.mode);
              const src = "/api/files/" + preview.id;
              if (k === "Image") return <img src={src} alt={preview.title} />;
              if (k === "PDF") return <PdfView src={src} title={preview.title} />;
              if (k === "Video") return <video src={src} controls autoPlay />;
              if (k === "Audio") return <audio src={src} controls autoPlay />;
              return <p className="empty">{tx("This file opens in a new tab.")}</p>;
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
