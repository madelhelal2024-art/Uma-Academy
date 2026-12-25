"use client";
// A learner's library: a card per book they own, with where they stopped,
// opening the book in its reader (a page of its own, in a new tab).
import { useEffect, useState } from "react";
import { BookOpen, Layers, ArrowUpRight } from "lucide-react";
import type { Row } from "../lib/domain";
import { activeLocale, tx } from "./i18n";

export default function MyShelf({ books }: { books: Row[] }) {
  const ar = activeLocale().startsWith("ar");
  const [pages, setPages] = useState<Record<string, number>>({});
  useEffect(() => {
    const p: Record<string, number> = {};
    try {
      for (const b of books) {
        const n = Number(localStorage.getItem("ala-book-page:" + b.id));
        if (n) p[b.id] = n;
      }
    } catch {}
    setPages(p);
  }, [books]);
  const href = (b: Row) => (ar ? "/ar" : "") + (b.format === "series" ? "/library/" : "/library/view/") + b.id;
  if (!books.length) return null;
  // The book read last comes first.
  const sorted = [...books].sort((a, b) => Number(!!pages[b.id]) - Number(!!pages[a.id]));
  return (
    <section className="shelf">
      {sorted.map((b) => (
        <a key={b.id} className="shelf-card" href={href(b)} target="_blank" rel="noreferrer">
          <span className="shelf-cover">
            {b.cover ? <img src={"/api/files/" + b.cover} alt="" loading="lazy" /> : b.format === "series" ? <Layers /> : <BookOpen />}
          </span>
          <span className="shelf-body">
            <small>{b.bookSeries || tx(b.program || "") || tx(b.format === "series" ? "Book series" : "Book")}</small>
            <b dir="auto">{(ar && b.titleAr) || b.title}</b>
            <span className="shelf-meta">
              {pages[b.id] ? tx("Continue from page") + " " + pages[b.id] : tx(b.format === "series" ? "Interactive books" : "Not started yet")}
            </span>
            <span className="shelf-open">
              {tx(pages[b.id] ? "Continue reading" : "Start reading")} <ArrowUpRight />
            </span>
          </span>
        </a>
      ))}
    </section>
  );
}
