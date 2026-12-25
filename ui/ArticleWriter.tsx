"use client";
import { useState } from "react";
import { Sparkles, X, CircleCheck, CircleAlert } from "lucide-react";
import { ai } from "./api";
import { tx } from "./i18n";
import { initialPage, block, type Page } from "../lib/site";
import { programs } from "../lib/domain";
import type { Article } from "../lib/article";

const words = (s: string) =>
  s
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .split(/\s+/)
    .filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const targets: Record<string, number> = {
  short: 700,
  standard: 1200,
  long: 1800,
};
// Wording that asks readers to click or support the site through ads.
const clickBait =
  /(click|tap|press|visit)[^.\n]{0,25}\b(ads?|advert\w*|sponsor\w*)\b|support us|(اضغط|انقر|ادعمنا|ادعم)[^.\n]{0,25}(إعلان|الإعلانات|اعلان)/i;

export function articleChecks(a: Article, length: string) {
  const langs =
    a.language === "both" ? (["en", "ar"] as const) : ([a.language] as const);
  const all = (l: "en" | "ar") =>
    [...a.sections.flatMap((x) => x[l]), ...a.faq.flatMap((x) => x[l])].join(
      "\n",
    );
  const count = Math.min(
    ...langs.map((l) => words(a.sections.map((x) => x[l][1]).join("\n"))),
  );
  const items: [string, boolean, string][] = [
    [
      "Title under 60 characters",
      a.title.length <= 60 && a.arTitle.length <= 60,
      a.title.length + " / " + a.arTitle.length,
    ],
    [
      "Description under 155 characters",
      a.description.length <= 155 && a.arDescription.length <= 155,
      a.description.length + " / " + a.arDescription.length,
    ],
    [
      "4 to 8 sections",
      a.sections.length >= 4 && a.sections.length <= 8,
      String(a.sections.length),
    ],
    [
      "Substantial length for the chosen size",
      count >= targets[length] * 0.8,
      count + " " + tx("words"),
    ],
    ["Frequently asked questions", a.faq.length >= 3, String(a.faq.length)],
    ["Links to academy pages", langs.every((l) => /\]\(\//.test(all(l))), ""],
    [
      "No wording about clicking ads",
      !langs.some((l) => clickBait.test(all(l))),
      "",
    ],
    [
      "No facts left to confirm",
      !a.factsToConfirm.length,
      String(a.factsToConfirm.length),
    ],
    [
      "No scholar or teacher review needed",
      !a.needsReview.length,
      String(a.needsReview.length),
    ],
  ];
  return { items, words: count };
}
export function articlePage(a: Article, slug: string, byline: string): Page {
  const page = initialPage(slug, true);
  page.title = a.title;
  page.arTitle = a.arTitle;
  page.description = a.description;
  page.arDescription = a.arDescription;
  page.category = a.category;
  page.arCategory = a.arCategory;
  page.byline = byline;
  page.blocks = [
    ...a.sections.map((x) => ({
      ...block("article"),
      en: [...x.en],
      ar: [...x.ar],
    })),
    ...a.faq.map((x) => ({ ...block("faq"), en: [...x.en], ar: [...x.ar] })),
  ];
  return page;
}

export default function ArticleWriter({
  taken,
  open,
  close,
}: {
  taken: string[];
  open: (slug: string, page: Page) => void;
  close: () => void;
}) {
  const [brief, setBrief] = useState({
    topic: "",
    keyword: "",
    reader: "",
    program: programs[0],
    language: "both",
    length: "standard",
    byline: "",
  });
  const [draft, keep] = useState<Article | null>(null);
  const [working, work] = useState(false);
  const [problem, fail] = useState("");
  const put = (k: keyof typeof brief, v: string) =>
    setBrief({ ...brief, [k]: v });
  const checks = draft && articleChecks(draft, brief.length);
  const view = draft?.language === "en" ? "en" : "ar";
  return (
    <section className="panel stack article-writer">
      <div className="row between">
        <h2>
          <Sparkles /> {tx("Write an article with AI")}
        </h2>
        <button
          type="button"
          className="icon"
          title={tx("Close")}
          onClick={close}
        >
          <X />
        </button>
      </div>
      <small>
        {tx(
          "The assistant drafts a useful, original article for the academy blog. You review it in the editor, add an image, and publish. Nothing is saved until you save the post.",
        )}
      </small>
      <div className="columns">
        <label>
          {tx("Topic or reader question")}
          <input
            dir="auto"
            maxLength={300}
            value={brief.topic}
            placeholder={tx(
              "e.g. How can my child learn the Arabic letters at home?",
            )}
            onChange={(e) => put("topic", e.target.value)}
          />
        </label>
        <label>
          {tx("Main search phrase (optional)")}
          <input
            dir="auto"
            maxLength={120}
            value={brief.keyword}
            onChange={(e) => put("keyword", e.target.value)}
          />
        </label>
        <label>
          {tx("Reader")} {tx("(optional)")}
          <input
            dir="auto"
            maxLength={300}
            value={brief.reader}
            placeholder={tx("e.g. Parents of children aged 5 to 7")}
            onChange={(e) => put("reader", e.target.value)}
          />
        </label>
        <label>
          {tx("Programme it supports")}
          <select
            value={brief.program}
            onChange={(e) => put("program", e.target.value)}
          >
            {programs.map((x) => (
              <option key={x} value={x}>
                {tx(x)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {tx("Language")}
          <select
            value={brief.language}
            onChange={(e) => put("language", e.target.value)}
          >
            <option value="both">{tx("Arabic and English")}</option>
            <option value="ar">العربية</option>
            <option value="en">English</option>
          </select>
        </label>
        <label>
          {tx("Length")}
          <select
            value={brief.length}
            onChange={(e) => put("length", e.target.value)}
          >
            <option value="short">{tx("Short · 700–1,000 words")}</option>
            <option value="standard">
              {tx("Standard · 1,200–1,600 words")}
            </option>
            <option value="long">{tx("Long · 1,800–2,400 words")}</option>
          </select>
        </label>
        <label>
          {tx("Author")} {tx("(optional)")}
          <input
            dir="auto"
            maxLength={90}
            value={brief.byline}
            placeholder="UMA Academy"
            onChange={(e) => put("byline", e.target.value)}
          />
        </label>
      </div>
      <div className="row">
        <button
          type="button"
          className="primary"
          disabled={working || brief.topic.trim().length < 5}
          onClick={async () => {
            work(true);
            fail("");
            try {
              keep(await ai({ task: "article", ...brief }));
            } catch (e: any) {
              fail(tx(e.message));
            } finally {
              work(false);
            }
          }}
        >
          <Sparkles />{" "}
          {working
            ? tx("Writing… this can take two or three minutes")
            : draft
              ? tx("Write again")
              : tx("Write the article")}
        </button>
      </div>
      {problem && <p role="alert">{problem}</p>}
      {draft && checks && (
        <div className="article-draft">
          <div className="stack">
            {draft.sample && (
              <p className="notice">
                {tx(
                  "Sample article: the AI key is not set up yet, so this is placeholder content for trying the screens.",
                )}
              </p>
            )}
            <div className="serp">
              <b dir="auto">{view === "ar" ? draft.arTitle : draft.title}</b>
              <small dir="ltr">
                uma-academy.example › blog › {draft.slug}
              </small>
              <p dir="auto">
                {view === "ar" ? draft.arDescription : draft.description}
              </p>
            </div>
            <div className="box stack" dir={view === "ar" ? "rtl" : "ltr"}>
              {draft.sections.map((x, i) => (
                <details key={i} open={i === 0}>
                  <summary>{x[view][0]}</summary>
                  <p className="pre">{x[view][1]}</p>
                </details>
              ))}
              {draft.faq.length > 0 && (
                <strong>{tx("Frequently asked questions")}</strong>
              )}
              {draft.faq.map((x, i) => (
                <details key={"q" + i}>
                  <summary>{x[view][0]}</summary>
                  <p className="pre">{x[view][1]}</p>
                </details>
              ))}
            </div>
            {draft.imageIdea && (
              <p>
                <b>{tx("Share image idea")}:</b>{" "}
                <span dir="auto">{draft.imageIdea}</span>
                <br />
                <small dir="auto">
                  {tx("Alt text")}: {draft.imageAlt}
                </small>
              </p>
            )}
          </div>
          <aside className="stack readiness">
            <h3>
              <CircleCheck /> {tx("Publishing check")}
            </h3>
            <ul>
              {checks.items.map(([label, ok, note]) => (
                <li key={label} className={ok ? "ok" : ""}>
                  {ok ? <CircleCheck /> : <CircleAlert />}{" "}
                  <span>{tx(label)}</span>
                  {note && <em className="count">{note}</em>}
                </li>
              ))}
            </ul>
            {[
              ...draft.factsToConfirm.map((x) => [tx("Confirm"), x]),
              ...draft.needsReview.map((x) => [tx("Review"), x]),
            ].map(([k, v], i) => (
              <p className="notice" key={i} dir="auto">
                <b>{k}:</b> {v}
              </p>
            ))}
            <button
              type="button"
              className="primary"
              onClick={() => {
                let slug = draft.slug,
                  n = 2;
                while (taken.includes(slug)) slug = draft.slug + "-" + n++;
                open(slug, articlePage(draft, slug, brief.byline.trim()));
              }}
            >
              {tx("Open in the editor as a draft")}
            </button>
            <small>
              {tx("Add a share image and check the facts before you publish.")}
            </small>
          </aside>
        </div>
      )}
    </section>
  );
}
