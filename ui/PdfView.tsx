"use client";
// A PDF shown inside the page (PDF.js drawing each page on a canvas), so it
// never opens a new tab. Download is offered only when the course allows it;
// Print draws the pages into a print-only frame, so it needs no file link.
import { useEffect, useRef, useState } from "react";
import { Download, Loader2, Maximize2, Minus, Plus, Printer } from "lucide-react";
import { tx } from "./i18n";

type Pdf = { numPages: number; getPage: (n: number) => Promise<any>; destroy?: () => void };

let lib: Promise<any> | null = null;
export function pdfjs() {
  if (!lib) {
    const src = "/pdfjs/pdf.min.mjs";
    lib = import(/* webpackIgnore: true */ /* turbopackIgnore: true */ src).then((m) => {
      m.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
      return m;
    });
  }
  return lib;
}

// The text of a PDF's pages (from first to last, 1-based), for the question
// factory. Scanned pages have no text; some Arabic PDFs keep their letters
// in display order, which the reader should check.
export async function pdfText(file: File, first = 1, last = 30) {
  const lib = await pdfjs();
  const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
  const to = Math.min(doc.numPages, Math.max(first, last));
  const out: string[] = [];
  for (let n = Math.max(1, first); n <= to; n++) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    out.push(content.items.map((it: any) => it.str + (it.hasEOL ? "\n" : " ")).join("").replace(/[ \t]+/g, " ").trim());
  }
  return { text: out.filter(Boolean).join("\n\n"), pages: doc.numPages };
}

async function draw(page: any, width: number) {
  const base = page.getViewport({ scale: 1 });
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const vp = page.getViewport({ scale: (width / base.width) * ratio });
  const c = document.createElement("canvas");
  c.width = Math.floor(vp.width);
  c.height = Math.floor(vp.height);
  await page.render({ canvasContext: c.getContext("2d")!, viewport: vp }).promise;
  return c;
}

export function PdfView({
  src,
  title,
  download = false,
  print = false,
}: {
  src: string;
  title: string;
  download?: boolean;
  print?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const pages = useRef<HTMLDivElement>(null);
  const [doc, setDoc] = useState<Pdf | null>(null);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(1);
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    let gone = false,
      loaded: Pdf | null = null;
    setDoc(null);
    setError("");
    pdfjs()
      .then((m) => m.getDocument({ url: src, isEvalSupported: false }).promise)
      .then((d: Pdf) => {
        loaded = d;
        if (!gone) setDoc(d);
      })
      .catch(() => !gone && setError(tx("This file could not be shown.")));
    return () => {
      gone = true;
      loaded?.destroy?.();
    };
  }, [src]);

  // Draws the pages one after another at the box width (times the zoom).
  useEffect(() => {
    if (!doc || !pages.current) return;
    let stop = false;
    const host = pages.current;
    host.textContent = "";
    const width = Math.max(280, (host.clientWidth || 700) - 4) * zoom;
    (async () => {
      for (let n = 1; n <= doc.numPages && !stop; n++) {
        const c = await draw(await doc.getPage(n), width);
        if (stop) return;
        c.setAttribute("aria-label", tx("Page") + " " + n);
        c.style.width = width + "px";
        host.appendChild(c);
      }
    })().catch(() => {});
    return () => {
      stop = true;
    };
  }, [doc, zoom]);

  async function printIt() {
    if (!doc || printing) return;
    setPrinting(true);
    try {
      const imgs: string[] = [];
      for (let n = 1; n <= doc.numPages; n++)
        imgs.push((await draw(await doc.getPage(n), 1100)).toDataURL("image/jpeg", 0.92));
      const f = document.createElement("iframe");
      f.style.cssText = "position:fixed;width:0;height:0;border:0;inset:auto 0 0 auto";
      document.body.appendChild(f);
      const d = f.contentDocument!;
      d.open();
      d.write(
        "<!doctype html><title></title><style>@page{margin:8mm}body{margin:0}img{display:block;width:100%;page-break-after:always;break-after:page}img:last-child{page-break-after:auto;break-after:auto}</style>" +
          imgs.map((s) => '<img src="' + s + '">').join(""),
      );
      d.close();
      await Promise.all(
        [...d.images].map((i) => (i.complete ? null : new Promise((r) => (i.onload = r)))),
      );
      f.contentWindow!.focus();
      f.contentWindow!.print();
      setTimeout(() => f.remove(), 60000);
    } finally {
      setPrinting(false);
    }
  }

  return (
    <div className="pdf-view" ref={box} onContextMenu={download ? undefined : (e) => e.preventDefault()}>
      <header>
        <b dir="auto">{title}</b>
        <small>{doc ? doc.numPages + " " + tx("pages") : ""}</small>
        <div className="row">
          <button type="button" className="icon" title={tx("Zoom out")} aria-label={tx("Zoom out")} onClick={() => setZoom((z) => Math.max(0.6, z - 0.2))}>
            <Minus />
          </button>
          <button type="button" className="icon" title={tx("Zoom in")} aria-label={tx("Zoom in")} onClick={() => setZoom((z) => Math.min(2.4, z + 0.2))}>
            <Plus />
          </button>
          <button type="button" className="icon" title={tx("Full screen")} aria-label={tx("Full screen")} onClick={() => box.current?.requestFullscreen?.()}>
            <Maximize2 />
          </button>
          {print && (
            <button type="button" className="button" disabled={!doc || printing} onClick={printIt}>
              {printing ? <Loader2 className="spin" /> : <Printer />} {tx("Print")}
            </button>
          )}
          {download && (
            <a className="button" href={src} download>
              <Download /> {tx("Download")}
            </a>
          )}
        </div>
      </header>
      {error ? (
        <p className="notice">{error}</p>
      ) : (
        <div className="pdf-pages" ref={pages}>
          <p className="muted">
            <Loader2 className="spin" /> {tx("Loading…")}
          </p>
        </div>
      )}
    </div>
  );
}

// A lesson file: PDFs and pictures are shown in place (with Print for a
// worksheet); anything else can only be downloaded.
export function FileView({
  file,
  title,
  download,
  print,
}: {
  file: string;
  title: string;
  download: boolean;
  print?: boolean;
}) {
  const src = "/api/files/" + file;
  const [type, setType] = useState("");
  useEffect(() => {
    // Only the headers are needed: the body is dropped as soon as they arrive.
    const ac = new AbortController();
    fetch(src, { signal: ac.signal })
      .then((r) => {
        setType(r.ok ? r.headers.get("content-type") || "other" : "other");
        ac.abort();
      })
      .catch(() => !ac.signal.aborted && setType("other"));
    return () => ac.abort();
  }, [src]);
  if (!type) return null;
  if (type.includes("pdf")) return <PdfView src={src} title={title} download={download} print={print} />;
  if (type.startsWith("image/"))
    return (
      <div className="pdf-view">
        <header>
          <b dir="auto">{title}</b>
          <div className="row">
            {print && (
              <button
                type="button"
                className="button"
                onClick={() => {
                  const w = document.createElement("iframe");
                  w.style.cssText = "position:fixed;width:0;height:0;border:0";
                  document.body.appendChild(w);
                  const d = w.contentDocument!;
                  d.open();
                  d.write('<!doctype html><style>img{width:100%}</style><img src="' + src + '">');
                  d.close();
                  d.images[0].onload = () => {
                    w.contentWindow!.print();
                    setTimeout(() => w.remove(), 60000);
                  };
                }}
              >
                <Printer /> {tx("Print")}
              </button>
            )}
            {download && (
              <a className="button" href={src} download>
                <Download /> {tx("Download")}
              </a>
            )}
          </div>
        </header>
        <img className="file-image" src={src} alt={title} />
      </div>
    );
  return (
    <a className="button" href={src} download>
      <Download /> {tx("Download file")}
    </a>
  );
}
