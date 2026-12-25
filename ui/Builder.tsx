"use client";
import { activeLocale, tx } from "./i18n";
import { useState, useRef, useEffect } from "react";
import {
  Monitor,
  Tablet,
  Smartphone,
  Undo2,
  Redo2,
  History,
  ArrowUp,
  ArrowDown,
  Copy,
  Trash2,
  GripVertical,
  Plus,
  ArrowLeft,
  ExternalLink,
  Search,
  PanelsTopLeft,
  Save,
  ChevronsLeftRight,
  Sparkles,
} from "lucide-react";
import ArticleWriter from "./ArticleWriter";
import PostEditor from "./PostEditor";
import dynamic from "next/dynamic";
// The visual editor loads only when a page is opened in it.
const PuckStudio = dynamic(() => import("./PuckStudio"), { ssr: false, loading: () => <p className="empty">…</p> });
import {
  builtins,
  initialPage,
  extras,
  render,
  block,
  validatePage,
  slugify,
  type Block,
  type Page,
  type Locale,
  type Style,
  siteMenu,
} from "../lib/site";
import type { Row } from "../lib/domain";
import { api } from "./api";
import { withNonce } from "./nonce";
type Props = { rows: Row[]; update: (data: any) => void; posts: boolean };
export default function Builder({ rows, update, posts }: Props) {
  const [p, set] = useState<Page | null>(null),
    [index, select] = useState(0),
    [lang, language] = useState<Locale>("en"),
    [tab, choose] = useState("Layers"),
    [query, search] = useState(""),
    [base, version] = useState(""),
    [err, msg] = useState(""),
    [busy, working] = useState(false),
    [width, resize] = useState(1280),
    [zoom, scale] = useState(1),
    [undo, past] = useState<Page[]>([]),
    [redo, future] = useState<Page[]>([]),
    [changed, dirty] = useState(false),
    [full, expand] = useState(false),
    [filter, filterBy] = useState("All"),
    [create, creating] = useState(false),
    [writer, writing] = useState(false),
    [designer, setDesigner] = useState(false),
    [visual, setVisual] = useState(true);
  const iframe = useRef<HTMLIFrameElement>(null),
    canvas = useRef<HTMLDivElement>(null);
  const docs = rows.filter((x) => x.page),
    slugs = Array.from(
      new Set([...Object.keys(builtins), ...docs.map((r) => r.slug!)]),
    );
  const latest = (k: string) => docs.find((x) => x.slug === k);
  const layout =
    p?.slug === "layout"
      ? p
      : docs.find((x) => x.slug === "layout" && x.kind === "publication")
          ?.page || initialPage("layout");
  const isLayout = p?.slug === "layout";
  useEffect(() => {
    const onmessage = (e: MessageEvent) => {
      if (
        e.source === iframe.current?.contentWindow &&
        Number.isInteger(e.data?.layer)
      ) {
        select(e.data.layer);
        choose("Content");
        expand(false);
      }
    };
    const unload = (e: BeforeUnloadEvent) => {
      if (changed) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    window.addEventListener("message", onmessage);
    window.addEventListener("beforeunload", unload);
    return () => {
      window.removeEventListener("message", onmessage);
      window.removeEventListener("beforeunload", unload);
    };
  }, [changed]);
  const pageOpen = !!p;
  useEffect(() => {
    if (!canvas.current) return;
    const el = canvas.current;
    const ro = new ResizeObserver(() =>
      scale(Math.min(1, (el.clientWidth - 20) / width)),
    );
    ro.observe(el);
    return () => ro.disconnect();
  }, [width, pageOpen, full]);
  function open(k: string, newPage?: Page) {
    let row = latest(k);
    const opened = newPage || row?.page || initialPage(k);
    set({ ...opened, menu: siteMenu(opened) });
    if (innerWidth < 760) resize(390);
    select(0);
    version(row?.id || "");
    past([]);
    future([]);
    choose("Layers");
    dirty(!!newPage);
    msg("");
    creating(false);
    expand(false);
    setDesigner(false);
  }
  function edit(state: Page) {
    if (p) past([...undo.slice(-49), p]);
    future([]);
    dirty(true);
    msg("");
    set(state);
  }
  const b = p?.blocks[index];
  function change(props: Partial<Block>) {
    if (p && b)
      edit({
        ...p,
        blocks: p.blocks.map((x, i) => (i === index ? { ...x, ...props } : x)),
      });
  }
  function style(o: Partial<Style>) {
    if (b) change({ style: { ...b.style, ...o } });
  }
  function move(i: number, j: number) {
    if (
      !p ||
      !Number.isInteger(i) ||
      i < 0 ||
      i >= p.blocks.length ||
      j < 0 ||
      j >= p.blocks.length ||
      i === j
    )
      return;
    let blocks = [...p.blocks];
    blocks.splice(j, 0, blocks.splice(i, 1)[0]);
    edit({ ...p, blocks });
    select(j);
  }
  // An article editor may pass the page with its status settings applied.
  async function save(action: string, next?: Page) {
    const page = next || p;
    if (!page || busy) return;
    try {
      working(true);
      msg("");
      validatePage(page);
      const data = await api({ action, page, base });
      if (next) set(next);
      update(data);
      version(data.rows.find((r: Row) => r.slug === page.slug)?.id || "");
      dirty(false);
      msg(
        tx(
          action === "publication"
            ? page.publishAt && Date.parse(page.publishAt) > Date.now()
              ? "Scheduled"
              : "Published to preview"
            : page.review
              ? "Sent for review"
              : "Draft saved",
        ),
      );
      if (action === "remove") {
        set(null);
        msg("");
      }
    } catch (e: any) {
      msg(tx(e.message));
    } finally {
      working(false);
    }
  }
  if (!p) {
    const pages = slugs.filter((k) => !!latest(k)?.page.post === posts);
    return (
      <div className="stack">
        <div className="banner">
          <div>
            <span>{tx("WEBSITE PLATFORM")}</span>
            <h2>{posts ? tx("Blog posts") : tx("Website Studio")}</h2>
            <p>
              {posts
                ? tx("Write, preview and publish articles.")
                : tx("Edit the approved design and publish to this preview.")}
            </p>
          </div>
          <div className="row">
            {posts && (
              <button className="primary" onClick={() => writing(!writer)}>
                <Sparkles /> {tx("Write an article with AI")}
              </button>
            )}
            <button onClick={() => creating(!create)}>
              <Plus /> {posts ? tx("New post") : tx("New page")}
            </button>
            {!posts && (
              <button onClick={() => open("layout")}>
                {tx("Header & footer")}
              </button>
            )}
          </div>
        </div>
        {posts && writer && (
          <ArticleWriter
            taken={slugs}
            close={() => writing(false)}
            open={(slug, page) => {
              writing(false);
              open(slug, page);
            }}
          />
        )}
        {create && (
          <form
            className="panel row"
            onSubmit={(e) => {
              e.preventDefault();
              try {
                const fd = new FormData(e.currentTarget),
                  slug = slugify(fd.get("slug"));
                if (slugs.includes(slug)) throw Error("Path is already used");
                let page = initialPage(slug, posts);
                page.title = String(fd.get("title"));
                if (posts) {
                  page.arTitle = page.title;
                  page.blocks = [];
                } else page.blocks[0].en[0] = page.title;
                open(slug, page);
              } catch (e: any) {
                msg(tx(e.message));
              }
            }}
          >
            <label>
              {tx("Title")}
              <input required name="title" />
            </label>
            <label>
              {tx("Page address")}
              <input name="slug" placeholder={tx("my-page")} required />
            </label>
            <button className="primary">{tx("Create")}</button>
          </form>
        )}
        {err && <p role="alert">{err}</p>}
        <div className="panel">
          <div className="row">
            <h2>
              {posts ? tx("Articles") : tx("Website pages")}{" "}
              <small>{pages.length}</small>
            </h2>
            <div className="search">
              <Search />
              <input
                placeholder={tx("Search pages")}
                value={query}
                onChange={(e) => search(e.target.value)}
              />
            </div>
            <select
              aria-label={tx("Publication filter")}
              value={filter}
              onChange={(e) => filterBy(e.target.value)}
            >
              <option value="All">{tx("All")}</option>
              <option value="Published">{tx("Published")}</option>
              <option value="Draft">{tx("Draft")}</option>
              <option value="Unpublished changes">
                {tx("Unpublished changes")}
              </option>
              <option value="Archived">{tx("Archived")}</option>
            </select>
          </div>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>{tx("Title")}</th>
                  <th>{tx("Slug")}</th>
                  <th>{tx("State")}</th>
                  <th>{tx("Updated")}</th>
                  <th>{tx("Actions")}</th>
                </tr>
              </thead>
              <tbody>
                {pages.map((k) => {
                  let r = latest(k),
                    title =
                      k === "layout"
                        ? "Header, footer & menus"
                        : r?.title || initialPage(k).title,
                    status =
                      r?.kind === "removed"
                        ? "Archived"
                        : r?.kind === "draft"
                          ? Object.hasOwn(builtins, k) ||
                            docs.some(
                              (x) => x.slug === k && x.kind === "publication",
                            )
                            ? "Unpublished changes"
                            : "Draft"
                          : "Published";
                  return (filter === "All" || filter === status) &&
                    (title + k).toLowerCase().includes(query.toLowerCase()) ? (
                    <tr key={k}>
                      <td>
                        <button className="plain" onClick={() => open(k)}>
                          {tx(title)}
                        </button>
                      </td>
                      <td>/{k}</td>
                      <td>
                        <span className={"tag " + status}>{tx(status)}</span>
                      </td>
                      <td>
                        {r
                          ? new Date(r.created).toLocaleString(activeLocale())
                          : "V18"}
                      </td>
                      <td>
                        <button onClick={() => open(k)}>{tx("Edit")}</button>
                      </td>
                    </tr>
                  ) : null;
                })}
              </tbody>
            </table>
          </div>
          {!pages.length && (
            <p>
              {tx("No posts yet. Use New post to write the first article.")}
            </p>
          )}
        </div>
      </div>
    );
  }
  const editArray = (
    k: "en" | "ar" | "images" | "links" | "alts",
    i: number,
    val: string,
  ) => {
    if (b) change({ [k]: b[k].map((x, j) => (i === j ? val : x)) });
  };
  const back = () => {
    if (!changed || confirm("Discard unsaved edits?")) {
      set(null);
      msg("");
    }
  };
  if (p.post && !designer)
    return (
      <PostEditor
        page={p}
        layout={layout}
        busy={busy}
        message={err}
        published={docs.some(
          (x) => x.slug === p.slug && x.kind === "publication",
        )}
        status={(() => {
          const row = latest(p.slug);
          if (!row) return "Draft";
          if (row.kind === "publication")
            return row.page?.publishAt && Date.parse(row.page.publishAt) > Date.now() ? "Scheduled" : "Published";
          if (row.kind === "removed") return "Archived";
          return row.page?.review ? "In review" : "Draft";
        })()}
        categories={[...new Set(docs.filter((x) => x.page?.post).flatMap((x) => [x.page.arCategory, x.page.category]).filter(Boolean) as string[])]}
        edit={edit}
        save={save}
        back={back}
        classic={() => setDesigner(true)}
      />
    );
  const title = lang === "ar" ? "arTitle" : "title",
    desc = lang === "ar" ? "arDescription" : "description";
  const history = docs.filter((x) => x.slug === p.slug);
  if (!p.post && visual)
    return (
      <PuckStudio
        key={p.slug}
        page={p}
        layout={layout}
        brand={rows.find((r) => r.kind === "sitebrand" && r.status === "Published")?.brand}
        busy={busy}
        message={err}
        save={(action, next) => save(action, next)}
        back={back}
        classic={() => setVisual(false)}
        changed={() => dirty(true)}
        saved={rows.filter((r: any) => r.kind === "savedsection").map((r: any) => ({ id: r.id, title: r.title, tree: r.tree }))}
      />
    );
  return (
    <div className="studio">
      <div className="editorTop row">
        <button onClick={back}>
          <ArrowLeft /> {tx("Pages")}
        </button>
        {!p.post && (
          <button onClick={() => setVisual(true)}>{tx("Visual editor")}</button>
        )}
        <b>{p.title}</b>
        <div className="row tight">
          {(["en", "ar"] as Locale[]).map((l) => (
            <button
              key={l}
              className={l === lang ? "selected" : ""}
              onClick={() => language(l)}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="row tight">
          {[Monitor, Tablet, Smartphone].map((Icon, i) => (
            <button
              key={i}
              title={["Desktop", "Tablet", "Mobile"][i]}
              className={width === [1280, 768, 390][i] ? "selected" : ""}
              onClick={() => resize([1280, 768, 390][i])}
            >
              <Icon />
            </button>
          ))}
        </div>
        <button
          title={tx("Undo")}
          disabled={!undo.length}
          onClick={() => {
            set(undo.at(-1)!);
            past(undo.slice(0, -1));
            future([p, ...redo]);
            dirty(true);
            select(0);
          }}
        >
          <Undo2 />
        </button>
        <button
          title={tx("Redo")}
          disabled={!redo.length}
          onClick={() => {
            set(redo[0]);
            future(redo.slice(1));
            past([...undo, p]);
            dirty(true);
            select(0);
          }}
        >
          <Redo2 />
        </button>
        <button
          title={tx("History")}
          onClick={() => {
            choose("History");
            expand(false);
          }}
        >
          <History />
        </button>
        <button title={tx("Canvas only")} onClick={() => expand(!full)}>
          <ChevronsLeftRight />
        </button>
        {!isLayout &&
          (Object.hasOwn(builtins, p.slug) ||
            history.some((x) => x.kind === "publication")) && (
            <a
              className="button"
              target="_blank"
              rel="noreferrer"
              title={tx("View published page")}
              href={
                (lang === "ar" ? "/ar" : "") +
                "/" +
                (p.slug === "home" ? "" : p.slug)
              }
            >
              <ExternalLink />
            </a>
          )}
        <button disabled={busy} onClick={() => save("draft")}>
          <Save /> {tx("Save draft")}
        </button>
        <button
          className="primary"
          disabled={busy}
          onClick={() => save("publication")}
        >
          {tx("Publish")}
        </button>
        <small role="status">
          {busy
            ? tx("Saving…")
            : err || (changed ? tx("Unsaved") : base ? tx("Saved") : "V18")}
        </small>
      </div>
      <div className={"editGrid " + (full ? "expanded" : "")}>
        {!full && (
          <div className="inspector left">
            <div className="tabs">
              {["Layers", ...(isLayout ? ["Menu"] : ["Add", "SEO"])].map(
                (t) => (
                  <button
                    key={t}
                    className={tab === t ? "selected" : ""}
                    onClick={() => choose(t)}
                  >
                    {tx(t)}
                  </button>
                ),
              )}
            </div>
            {tab === "Add" ? (
              <div className="tools">
                {Object.entries(extras).map(([type, name]) => (
                  <button
                    key={type}
                    onClick={() => {
                      let blocks = [...p.blocks];
                      blocks.splice(index + 1, 0, block(type));
                      edit({ ...p, blocks });
                      select(Math.min(index + 1, blocks.length - 1));
                      choose("Content");
                    }}
                  >
                    <Plus />
                    {tx(name)}
                  </button>
                ))}
              </div>
            ) : tab === "Menu" ? (
              <div className="tools">
                {p.menu.map((m, i) => (
                  <div className="box" key={i}>
                    {(["en", "ar", "href"] as const).map((k) => (
                      <label key={k}>
                        {k}
                        <input
                          dir="auto"
                          value={m[k]}
                          onChange={(e) =>
                            edit({
                              ...p,
                              menu: p.menu.map((x, j) =>
                                j === i ? { ...x, [k]: e.target.value } : x,
                              ),
                            })
                          }
                        />
                      </label>
                    ))}
                    <div className="row">
                      <button
                        title={tx("Move link up")}
                        disabled={!i}
                        onClick={() => {
                          let menu = p.menu.slice();
                          menu.splice(i - 1, 0, menu.splice(i, 1)[0]);
                          edit({ ...p, menu });
                        }}
                      >
                        <ArrowUp />
                      </button>
                      <button
                        title={tx("Remove link")}
                        onClick={() =>
                          edit({ ...p, menu: p.menu.filter((x, j) => i !== j) })
                        }
                      >
                        <Trash2 />
                      </button>
                    </div>
                  </div>
                ))}
                <button
                  disabled={p.menu.length >= 17}
                  onClick={() =>
                    edit({
                      ...p,
                      menu: [
                        ...p.menu,
                        { en: "New link", ar: "رابط جديد", href: "/" },
                      ],
                    })
                  }
                >
                  {tx("Add link")}
                </button>
              </div>
            ) : tab === "SEO" ? (
              <div className="tools">
                {p.post && (
                  <>
                    <label>
                      {tx("Author name")}
                      <input
                        value={p.byline || ""}
                        placeholder={tx("UMA Academy")}
                        maxLength={90}
                        dir="auto"
                        onChange={(e) => edit({ ...p, byline: e.target.value })}
                      />
                    </label>
                    <label>
                      {tx("Category")}
                      <input
                        value={
                          (lang === "ar" ? p.arCategory : p.category) || ""
                        }
                        maxLength={60}
                        dir="auto"
                        onChange={(e) =>
                          edit({
                            ...p,
                            [lang === "ar" ? "arCategory" : "category"]:
                              e.target.value,
                          })
                        }
                      />
                    </label>
                  </>
                )}
                {([title, desc, "share", "canonical"] as const).map((k, i) => (
                  <label key={k}>
                    {
                      [
                        "Search title",
                        "Description",
                        "Social image",
                        "Canonical URL",
                      ][i]
                    }
                    <textarea
                      value={p[k]}
                      dir="auto"
                      onChange={(e) => edit({ ...p, [k]: e.target.value })}
                    />
                  </label>
                ))}
                {(["noindex", "nofollow", "sitemap"] as const).map((k) => (
                  <label key={k}>
                    <input
                      type="checkbox"
                      checked={p[k]}
                      onChange={(e) => edit({ ...p, [k]: e.target.checked })}
                    />
                    {k}
                  </label>
                ))}
                <small>{tx("Preview indexing is always disabled.")}</small>
                {!builtins[p.slug] &&
                  base &&
                  latest(p.slug)?.kind !== "removed" && (
                    <button
                      onClick={() =>
                        confirm(
                          "Remove this page from the website? Its saved versions will stay in the archive.",
                        ) && save("remove")
                      }
                    >
                      {tx("Archive page")}
                    </button>
                  )}
              </div>
            ) : (
              <div className="tools">
                {p.blocks.map((x, i) => (
                  <div
                    className={"layer " + (i === index ? "picked" : "")}
                    draggable={!isLayout}
                    key={x.key}
                    onDragStart={(e) =>
                      e.dataTransfer.setData("text/plain", String(i))
                    }
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      if (!isLayout)
                        move(Number(e.dataTransfer.getData("text/plain")), i);
                    }}
                  >
                    <button
                      className="plain"
                      onClick={() => {
                        select(i);
                        choose("Content");
                        iframe.current?.contentWindow?.postMessage(
                          { focus: i },
                          "*",
                        );
                      }}
                    >
                      <GripVertical />
                      {isLayout
                        ? x.type
                        : (
                            x[lang].find(
                              (t) =>
                                !["Home", "الرئيسية"].includes(t) &&
                                !t.startsWith("›"),
                            ) || x.type
                          ).slice(0, 37)}
                    </button>
                    {!isLayout && (
                      <div className="row tight">
                        <button
                          title={tx("Move up")}
                          disabled={!i}
                          onClick={() => move(i, i - 1)}
                        >
                          <ArrowUp />
                        </button>
                        <button
                          title={tx("Move down")}
                          disabled={i === p.blocks.length - 1}
                          onClick={() => move(i, i + 1)}
                        >
                          <ArrowDown />
                        </button>
                        <button
                          title={tx("Duplicate")}
                          onClick={() => {
                            let blocks = [...p.blocks];
                            blocks.splice(i + 1, 0, {
                              ...x,
                              key: crypto.randomUUID(),
                            });
                            edit({ ...p, blocks });
                            select(i + 1);
                          }}
                        >
                          <Copy />
                        </button>
                        <button
                          title={tx("Remove")}
                          onClick={() => {
                            edit({
                              ...p,
                              blocks: p.blocks.filter((_, j) => j !== i),
                            });
                            select(0);
                          }}
                        >
                          <Trash2 />
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="canvas" ref={canvas}>
          <iframe
            ref={iframe}
            title={tx("Page preview")}
            onLoad={() =>
              iframe.current?.contentWindow?.postMessage({ focus: index }, "*")
            }
            sandbox="allow-scripts"
            srcDoc={withNonce(render(p, layout, lang, false, true))}
            style={{
              width,
              height: (canvas.current?.clientHeight || 760) / zoom - 24,
              transform: "scale(" + zoom + ")",
              marginLeft: -((width * zoom) / 2),
            }}
          />
        </div>
        {!full && (
          <div className="inspector">
            <div className="tabs">
              {["Content", "Design", "Visibility"].map((t) => (
                <button
                  key={t}
                  className={tab === t ? "selected" : ""}
                  onClick={() => choose(t)}
                >
                  {tx(t)}
                </button>
              ))}
            </div>
            <div className="tools">
              {tab === "History" ? (
                <>
                  <h3>{tx("Revision history")}</h3>
                  <small>
                    {tx(
                      "Restore opens a working copy. Save as a draft or publish to apply.",
                    )}
                  </small>
                  {history.map((r, i) => (
                    <div key={r.id} className="box">
                      <b>{tx(r.status)}</b>
                      <small>
                        {new Date(r.created).toLocaleString(activeLocale())}
                      </small>
                      <small>
                        {r.page.blocks.length} {tx("sections ·")}{" "}
                        {
                          r.page.blocks.filter(
                            (x: Block, j: number) =>
                              JSON.stringify(x) !== JSON.stringify(p.blocks[j]),
                          ).length
                        }{" "}
                        {tx("different")}
                      </small>
                      <button
                        onClick={() => {
                          edit(r.page);
                          select(0);
                          choose("Content");
                        }}
                      >
                        {tx("Restore #")}
                        {history.length - i}
                      </button>
                    </div>
                  ))}
                  {builtins[p.slug] && (
                    <button
                      onClick={() => {
                        edit(initialPage(p.slug));
                        select(0);
                      }}
                    >
                      {tx("Restore original V18")}
                    </button>
                  )}
                </>
              ) : !b ? (
                <span>{tx("Add a section to start.")}</span>
              ) : tab === "Design" ? (
                <>
                  {(["bg", "color"] as const).map((k) => (
                    <label key={k}>
                      {k === "bg" ? tx("Background") : tx("Text color")}
                      <input
                        type="color"
                        value={
                          b.style[k] || (k === "bg" ? "#ffffff" : "#354256")
                        }
                        onChange={(e) => style({ [k]: e.target.value })}
                      />
                    </label>
                  ))}
                  {(["font", "align"] as const).map((k) => (
                    <label key={k}>
                      {k}
                      <select
                        value={b.style[k] || ""}
                        onChange={(e) => style({ [k]: e.target.value })}
                      >
                        <option value="">{tx("Default")}</option>
                        {(k === "font"
                          ? [
                              "Arial",
                              "Georgia",
                              "Verdana",
                              "Tahoma",
                              "system-ui",
                            ]
                          : ["start", "center", "end", "justify"]
                        ).map((v) => (
                          <option key={v}>{v}</option>
                        ))}
                      </select>
                    </label>
                  ))}
                  {(["pad", "size", "radius"] as const).map((k, i) => (
                    <label key={k}>
                      {["Vertical spacing", "Type size", "Corner radius"][i]} ·{" "}
                      {b.style[k] ?? tx("Auto")}
                      <input
                        type="range"
                        min={k === "size" ? 10 : 0}
                        max={k === "size" ? 65 : 120}
                        value={b.style[k] ?? (k === "size" ? 16 : 0)}
                        onChange={(e) => style({ [k]: +e.target.value })}
                      />
                    </label>
                  ))}
                  <label>
                    {tx("Line height ·")} {b.style.lineHeight ?? tx("Auto")}
                    <input
                      type="range"
                      min="1"
                      max="2.5"
                      step="0.1"
                      value={b.style.lineHeight ?? 1.5}
                      onChange={(e) => style({ lineHeight: +e.target.value })}
                    />
                  </label>
                  <label>
                    {tx("Shadow")}
                    <select
                      value={b.style.shadow || ""}
                      onChange={(e) => style({ shadow: e.target.value })}
                    >
                      <option value="">{tx("Default")}</option>
                      <option value="Soft">{tx("Soft")}</option>
                      <option value="Raised">{tx("Raised")}</option>
                      <option value="None">{tx("None")}</option>
                    </select>
                  </label>
                  {(b.links.length > 0 ||
                    ["pricing-3", "placement-1", "contact-1", "book-class-1"].includes(
                      b.type,
                    )) && (
                    <>
                      <label>
                        {tx("Button background")}
                        <input
                          type="color"
                          value={b.style.buttonBg || "#125a43"}
                          onChange={(e) => style({ buttonBg: e.target.value })}
                        />
                      </label>
                      <label>
                        {tx("Button text")}
                        <input
                          type="color"
                          value={b.style.buttonColor || "#ffffff"}
                          onChange={(e) =>
                            style({ buttonColor: e.target.value })
                          }
                        />
                      </label>
                      <label>
                        {tx("Button corners ·")}{" "}
                        {b.style.buttonRadius ?? tx("Auto")}
                        <input
                          type="range"
                          min="0"
                          max="70"
                          value={b.style.buttonRadius ?? 12}
                          onChange={(e) =>
                            style({ buttonRadius: +e.target.value })
                          }
                        />
                      </label>
                    </>
                  )}
                  <button onClick={() => change({ style: {} })}>
                    {tx("Reset styling")}
                  </button>
                </>
              ) : tab === "Visibility" ? (
                <>
                  <label>
                    {tx("Audience")}
                    <select
                      value={b.style.audience || "Everyone"}
                      onChange={(e) => style({ audience: e.target.value })}
                    >
                      {["Everyone", "Visitors", "Members"].map((v) => (
                        <option key={v} value={v}>
                          {tx(v)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {["mobile", "tablet", "desktop", "en", "ar"].map((x) => (
                    <label key={x}>
                      <input
                        type="checkbox"
                        checked={b.style.hide?.includes(x) || false}
                        onChange={(e) =>
                          style({
                            hide: e.target.checked
                              ? [...(b.style.hide || []), x]
                              : b.style.hide?.filter((y) => x !== y),
                          })
                        }
                      />{" "}
                      {tx("Hide on")} {x}
                    </label>
                  ))}
                </>
              ) : (
                <>
                  <b>
                    {isLayout ? b.type : "Section " + (index + 1)} ·{" "}
                    {lang.toUpperCase()}
                  </b>
                  {b.type === "pricing-3" &&
                    p.rates.map((x, i) => (
                      <label key={i}>
                        {["Starter", "Standard", "Premium"][i]}{" "}
                        {tx("· USD / hour")}
                        <input
                          type="number"
                          value={x}
                          min="1"
                          onChange={(e) =>
                            edit({
                              ...p,
                              rates: p.rates.map((v, j) =>
                                i === j ? +e.target.value : v,
                              ),
                            })
                          }
                        />
                      </label>
                    ))}
                  {b[lang].map((value, i) => (
                    <label key={i}>
                      {b.type === "home-0"
                        ? [
                            "Home link",
                            "Breadcrumb",
                            "Eyebrow",
                            "Headline",
                            "Headline accent",
                            "Introduction",
                            "Main button",
                            "Second button",
                          ][i]
                        : b.type === "header"
                          ? ["Login label", "Placement button"][i]
                          : b.type === "text"
                            ? ["Heading", "Body"][i]
                            : "Text " + (i + 1)}
                      <textarea
                        dir={lang === "ar" ? "rtl" : "ltr"}
                        rows={value.length > 90 ? 5 : 2}
                        value={value}
                        onChange={(e) => editArray(lang, i, e.target.value)}
                      />
                    </label>
                  ))}
                  {b.links.map((v, i) => (
                    <label key={i}>
                      {b.type === "video"
                        ? tx("Video URL (MP4)")
                        : "Link " + (i + 1)}
                      <input
                        value={v}
                        onChange={(e) => editArray("links", i, e.target.value)}
                      />
                    </label>
                  ))}
                  {b.images.map((v, i) => (
                    <div className="box" key={i}>
                      <label>
                        {tx("Image")} {i + 1}
                        <input
                          value={v}
                          onChange={(e) =>
                            editArray("images", i, e.target.value)
                          }
                        />
                      </label>
                      <label>
                        {tx("Alt text")}
                        <input
                          value={b.alts[i]}
                          onChange={(e) => editArray("alts", i, e.target.value)}
                        />
                      </label>
                      <input
                        aria-label={tx("Upload image")}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={async (e) => {
                          let file = e.target.files?.[0];
                          if (!file) return;
                          let fd = new FormData();
                          fd.set("file", file);
                          try {
                            working(true);
                            let d = await api(fd);
                            update(d);
                            editArray("images", i, "/api/files/" + d.fileId);
                          } catch (e: any) {
                            msg(tx(e.message));
                          } finally {
                            working(false);
                          }
                        }}
                      />
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
