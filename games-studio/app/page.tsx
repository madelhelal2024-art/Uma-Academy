"use client";
import { useEffect, useState } from "react";
import {
  BookOpen,
  Gamepad2,
  Users,
  ChartColumn,
  Sun,
  Moon,
  LogOut,
  Settings,
  Plus,
  Star,
  Search,
  Play as Go,
  Copy,
  PenLine,
  Radio,
  ArrowLeft,
  Heart,
  School,
  SlidersHorizontal,
  ArrowUpRight,
  ChevronsRight,
  LibraryBig,
} from "lucide-react";
import { MotionConfig, motion } from "framer-motion";
import { Locale, AudioSwitch, api, Art, title } from "../ui/common";
import { live } from "../lib/schema";
import Manage from "../ui/Manage";
import Builder from "../ui/Builder";
import Play from "../ui/Play";
import Room from "../ui/Room";
export default function Page() {
  const [d, data] = useState<any>(),
    [ar, language] = useState(false),
    [dark, theme] = useState(false),
    [page, go] = useState("library"),
    [current, set] = useState<any>({}),
    [key, reset] = useState(0);
  const [error, say] = useState(""),
    [busy, wait] = useState(false),
    [query, search] = useState(""),
    [filter, choose] = useState("All"),
    [sort, order] = useState("Featured"),
    [facets, fields] = useState<any>({}),
    [pin, code] = useState(""),
    [mode, pick] = useState("quiz"),
    [group, select] = useState(""),
    [link, share] = useState(""),
    [lesson, tag] = useState(""),
    [embedded, embed] = useState(false);
  const t = (en: string, a: string) => (ar ? a : en),
    me = d?.me,
    staff = me && me.role !== "student",
    admin = ["super", "admin"].includes(me?.role);
  const menus: any[] = [
    ["library", t("Library", "المكتبة"), LibraryBig],
    ["join", t("Play live", "اللعب المباشر"), Radio],
    ...(me
      ? [
          ["classes", t("Classes", "الفصول"), School],
          ["results", t("Results", "النتائج"), ChartColumn],
        ]
      : []),
    ...(admin
      ? [
          ["users", t("People", "الحسابات"), Users],
          ["settings", t("Settings", "الإعدادات"), Settings],
        ]
      : []),
  ];
  function navigate(v: string, x: any = {}) {
    if (
      !["room", "play"].includes(v) &&
      !embedded &&
      !new URLSearchParams(location.search).has("embed")
    )
      history.replaceState({}, "", location.pathname);
    go(v);
    set(x);
    reset((k) => k + 1);
    say("");
    share("");
    tag("");
    select("");
    window.scrollTo(0, 0);
  }
  async function run(p: any, next?: (v: any) => void) {
    if (busy) return;
    wait(true);
    say("");
    try {
      const r = await api(p);
      if (next) next(r);
      else {
        await home();
        reset((k) => k + 1);
        say(t("Saved", "تم الحفظ"));
      }
    } catch (e: any) {
      say(e.message);
    } finally {
      wait(false);
    }
  }
  async function home() {
    const r = await api({ op: "home" });
    data(r);
    return r;
  }
  function open(g: any) {
    if (g?.taskOnly) {
      navigate("classes");
      return;
    }
    if (!g) {
      say("Game unavailable");
      return;
    }
    pick(
      g.modes.includes("quiz")
        ? "quiz"
        : g.modes.find((m: string) => !live.includes(m)) || g.modes[0],
    );
    navigate("detail", g);
  }
  async function library(id?: string) {
    try {
      const r = await home();
      if (id) open(r.games.find((g: any) => g.id === id));
      else navigate("library");
    } catch (e: any) {
      say(e.message);
    }
  }
  useEffect(() => {
    language(localStorage.gsLang === "ar");
    theme(localStorage.gsTheme === "dark");
    const params = new URLSearchParams(location.search);
    const init = async () => {
      try {
        if (params.has("embed")) embed(true);
        const r = await home();
        if (params.has("pin")) {
          code(params.get("pin")!);
          navigate("join");
        } else if (params.get("embed")) {
          const x = await api({ op: "verify", token: params.get("embed") });
          open(
            r.games.find(
              (g: any) => g.id === x.id && g.visibility === "Public",
            ),
          );
        } else if (params.has("game"))
          open(r.games.find((g: any) => g.id === params.get("game")));
        else if (params.has("room"))
          navigate("room", await api({ op: "sync", id: params.get("room") }));
        else if (params.has("solo"))
          navigate("play", await api({ op: "resume", id: params.get("solo") }));
      } catch (e: any) {
        say(e.message);
      }
    };
    init();
  }, []);
  useEffect(() => {
    document.documentElement.lang = ar ? "ar" : "en";
    document.documentElement.dir = ar ? "rtl" : "ltr";
    document.documentElement.classList.toggle("dark", dark);
  }, [ar, dark]);
  function play(x: any) {
    history.replaceState({}, "", "?solo=" + x.id);
    navigate("play", x);
  }
  function room(x: any) {
    history.replaceState({}, "", "?room=" + x.id);
    navigate("room", x);
  }
  function signOut() {
    run({ op: "logout" }, () => {
      delete localStorage.gsRoom;
      delete localStorage.gsSolo;
      location.replace("/");
    });
  }
  const list = (d?.games || [])
    .filter(
      (g: any) =>
        (filter === "All" ||
          (filter === "Mine" && g.mine) ||
          (filter === "Favorites" && g.fav) ||
          filter === g.visibility) &&
        [g.title, g.subject, g.level]
          .join(" ")
          .toLowerCase()
          .includes(query.toLowerCase()) &&
        Object.keys(facets).every(
          (k) =>
            !facets[k] ||
            (k === "modes" ? g.modes.includes(facets[k]) : g[k] === facets[k]),
        ),
    )
    .sort((a: any, b: any) =>
      sort === "Popular"
        ? b.plays - a.plays
        : sort === "Featured"
          ? Number(!!b.featured) - Number(!!a.featured)
          : 0,
    );
  const edit = (op: string) =>
    run({ op, id: current.id }, (r) =>
      navigate("builder", { ...r, id: op === "get" ? current.id : undefined }),
    );
  return (
    <Locale.Provider value={ar}>
      <MotionConfig reducedMotion="user">
        <div
          style={
            { "--accent": d?.org?.color || "#10503c" } as React.CSSProperties
          }
        >
          {!embedded && (
            <header>
              <div className="shell nav">
                <button className="brand" onClick={() => library()}>
                  <img src="/logo.png" alt="UMA" />
                  <span>GAMES STUDIO</span>
                </button>
                <nav>
                  {menus.map(([v, label, Icon]) => (
                    <button
                      key={v}
                      className={v === page ? "active" : ""}
                      onClick={() => {
                        navigate(v);
                        home().catch((e) => say(e.message));
                      }}
                    >
                      <Icon />
                      {label}
                    </button>
                  ))}
                </nav>
                <div className="row controls">
                  <AudioSwitch />
                  <button
                    aria-label="Theme"
                    onClick={() => {
                      theme(!dark);
                      localStorage.gsTheme = dark ? "light" : "dark";
                    }}
                  >
                    {dark ? <Sun /> : <Moon />}
                  </button>
                  <button
                    onClick={() => {
                      language(!ar);
                      localStorage.gsLang = ar ? "en" : "ar";
                    }}
                  >
                    {ar ? "EN" : "عربي"}
                  </button>
                  {me ? (
                    <button
                      aria-label="Sign out"
                      title={me.email}
                      onClick={signOut}
                    >
                      <LogOut />
                    </button>
                  ) : (
                    <button
                      className="primary"
                      onClick={() => navigate("login")}
                    >
                      {t("Sign in", "دخول")}
                    </button>
                  )}
                </div>
              </div>
            </header>
          )}
          <main className="shell">
            {error && (
              <div className="notice" role="alert">
                {error}
                {error === "Sign in again" && (
                  <button onClick={signOut}>
                    {t("Renew session", "تجديد الجلسة")}
                  </button>
                )}
                <button onClick={() => say("")}>×</button>
              </div>
            )}
            {!embedded && page !== "library" && (
              <button className="back" onClick={() => library()}>
                <ArrowLeft />
                {t("Library", "المكتبة")}
              </button>
            )}
            {!d && !error && <div className="loading" aria-label="Loading" />}
            {page === "login" ? (
              <form
                className="panel compact stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(
                    {
                      op: "login",
                      ...Object.fromEntries(new FormData(e.currentTarget)),
                    },
                    () => library(),
                  );
                }}
              >
                <BookOpen className="cup" />
                <h1>{t("Welcome back", "أهلًا بعودتك")}</h1>
                <label>
                  {t("Email", "البريد الإلكتروني")}
                  <input
                    type="email"
                    dir="ltr"
                    name="email"
                    autoComplete="username"
                    required
                  />
                </label>
                <label>
                  {t("Password", "كلمة المرور")}
                  <input
                    type="password"
                    name="password"
                    autoComplete="current-password"
                    required
                  />
                </label>
                <button className="primary" disabled={busy}>
                  {t("Sign in", "تسجيل الدخول")}
                </button>
              </form>
            ) : page === "join" ? (
              <div className="stack">
                <form
                  className="panel compact stack"
                  onSubmit={(e) => {
                    e.preventDefault();
                    run(
                      {
                        op: "join",
                        pin,
                        name: new FormData(e.currentTarget).get("nickname"),
                      },
                      room,
                    );
                  }}
                >
                  <Radio className="cup" />
                  <h1>{t("Join a room", "انضم لغرفة")}</h1>
                  <label>
                    {t("Room PIN", "رمز الغرفة")}
                    <input
                      name="pin"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      placeholder="000000"
                      value={pin}
                      onChange={(e) => code(e.target.value)}
                      required
                    />
                  </label>
                  <label>
                    {t("Nickname • no real names", "لقب مستعار دون اسم حقيقي")}
                    <input name="nickname" maxLength={18} required />
                  </label>
                  <button className="primary" disabled={busy}>
                    {t("Join", "انضم")}
                  </button>
                </form>
                {typeof window !== "undefined" && localStorage.gsRoom && (
                  <button
                    className="center"
                    onClick={() =>
                      run({ op: "sync", id: localStorage.gsRoom }, room)
                    }
                  >
                    {t("Reconnect to last room", "العودة للغرفة السابقة")}
                  </button>
                )}
                {staff &&
                  d.rooms.map((x: any) => (
                    <button
                      key={x.id}
                      onClick={() => run({ op: "sync", id: x.id }, room)}
                    >
                      {x.title} · {x.pin} · {x.stage}
                    </button>
                  ))}
              </div>
            ) : !d ? null : page === "library" && !embedded ? (
              <>
                <section className="hero">
                  <div className="intro">
                    <div className="eyebrow">
                      <Gamepad2 />
                      {me
                        ? me.name + "  /  " + me.role
                        : t(
                            "UMA  /  GAMES STUDIO",
                            "أكاديمية أمة  /  استوديو الألعاب",
                          )}
                    </div>
                    <h1>
                      {staff
                        ? t("One lesson.", "درس واحد.")
                        : t("Learn Arabic", "تعلّم العربية")}
                      <br />
                      <em>
                        {staff
                          ? t("Many ways to play.", "ألعاب متنوّعة.")
                          : t("through play.", "باللعب.")}
                      </em>
                    </h1>
                    <p>
                      {staff
                        ? t(
                            "Turn your questions into games and live challenges.",
                            "حوّل أسئلتك إلى ألعاب وتحديات مباشرة.",
                          )
                        : t(
                            "Practise on your own or join your class in a live challenge.",
                            "تدرّب بمفردك أو شارك زملاءك في تحدٍّ مباشر.",
                          )}
                    </p>
                    <div className="row">
                      {staff && (
                        <button
                          className="primary"
                          onClick={() => navigate("builder")}
                        >
                          <Plus />
                          {t("Create game", "لعبة جديدة")}
                        </button>
                      )}
                      <button
                        className={staff ? "" : "primary"}
                        onClick={() => navigate("join")}
                      >
                        <Radio />
                        {t("Join with PIN", "انضم برمز")}
                      </button>
                      {localStorage.gsSolo && (
                        <button
                          onClick={() =>
                            run({ op: "resume", id: localStorage.gsSolo }, play)
                          }
                        >
                          {t("Resume", "متابعة")}
                        </button>
                      )}
                    </div>
                  </div>
                  <Art hero />
                </section>
                <div className="row between section-head">
                  <h2>
                    {t("Game library", "مكتبة الألعاب")}{" "}
                    <small>{list.length}</small>
                  </h2>
                  <div className="row">
                    <label className="search">
                      <Search />
                      <input
                        placeholder={t("Search games", "بحث")}
                        value={query}
                        onChange={(e) => search(e.target.value)}
                      />
                    </label>
                    <select
                      aria-label="Sort"
                      value={sort}
                      onChange={(e) => order(e.target.value)}
                    >
                      {["Featured", "Newest", "Popular"].map((x, i) => (
                        <option key={x} value={x}>
                          {t(x, ["مميزة", "الأحدث", "الأكثر استخدامًا"][i])}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="row filters">
                  {[
                    "All",
                    "Public",
                    ...(me ? ["Favorites", "Academy"] : []),
                    ...(staff ? ["Mine", "Private"] : []),
                  ].map((x) => (
                    <button
                      key={x}
                      className={filter === x ? "active" : ""}
                      onClick={() => choose(x)}
                    >
                      {t(
                        x,
                        (
                          {
                            All: "الكل",
                            Public: "عامة",
                            Favorites: "المفضلة",
                            Academy: "الأكاديمية",
                            Mine: "ألعابي",
                            Private: "خاصة",
                          } as any
                        )[x],
                      )}
                    </button>
                  ))}
                  <details>
                    <summary>
                      <SlidersHorizontal />
                      {t("Filters", "تصفية")}
                    </summary>
                    <div className="panel fields">
                      {["subject", "level", "age", "modes"].map((k, i) => (
                        <label key={k}>
                          {t(k, ["المادة", "المستوى", "العمر", "القالب"][i])}
                          <select
                            value={facets[k] || ""}
                            onChange={(e) =>
                              fields({ ...facets, [k]: e.target.value })
                            }
                          >
                            <option value="">—</option>
                            {Array.from(
                              new Set<string>(
                                d.games.flatMap((x: any) => x[k]),
                              ),
                            ).map((v) => (
                              <option key={v} value={v}>
                                {k === "modes" ? title(v, ar) : v}
                              </option>
                            ))}
                          </select>
                        </label>
                      ))}
                    </div>
                  </details>
                </div>
                <div className="cards">
                  {list.map((g: any, i: number) => (
                    <motion.article
                      key={g.id}
                      whileHover={{ y: -4 }}
                      className="game"
                    >
                      <button className="open" onClick={() => open(g)}>
                        <Art
                          n={
                            Math.max(
                              0,
                              [
                                "Everyday Arabic",
                                "Grammar",
                                "Speaking",
                                "Tajweed",
                              ].indexOf(g.subject),
                            ) || i % 4
                          }
                        />
                        <div className="info">
                          <div className="row between">
                            <span className="chip">
                              {g.level} · {g.subject}
                            </span>
                            {g.featured && <Star className="gold" />}
                          </div>
                          <h3 dir="auto">{g.title}</h3>
                          <div className="line">
                            <small>
                              {g.count} {t("questions", "أسئلة")} ·{" "}
                              {g.modes.length} {t("modes", "قالبًا")}
                            </small>
                            <ArrowUpRight />
                          </div>
                        </div>
                      </button>
                      {me && (
                        <button
                          aria-label="Favorite"
                          className="fav"
                          onClick={() =>
                            run({ op: "favorite", id: g.id }, () => home())
                          }
                        >
                          <Heart fill={g.fav ? "currentColor" : "none"} />
                        </button>
                      )}
                    </motion.article>
                  ))}
                </div>
                {!list.length && (
                  <p className="panel">
                    {t(
                      "No matching activities. Try another filter.",
                      "لا توجد ألعاب مطابقة. غيّر التصفية.",
                    )}
                  </p>
                )}
              </>
            ) : page === "detail" ? (
              <div className="detail">
                <div className="panel stack">
                  <Art
                    n={
                      [
                        "Everyday Arabic",
                        "Grammar",
                        "Speaking",
                        "Tajweed",
                      ].indexOf(current.subject) + 1
                    }
                  />
                  <h2 dir="auto">{current.title}</h2>
                  <p>
                    {current.subject} · {current.level} · {current.count}{" "}
                    {t("questions", "أسئلة")} · {current.seconds}s
                  </p>
                  {!embedded && (
                    <>
                      <div className="row">
                        {staff && current.canEdit && (
                          <button onClick={() => edit("get")}>
                            <PenLine />
                            {t("Edit", "تعديل")}
                          </button>
                        )}
                        {staff && (
                          <button onClick={() => edit("copy")}>
                            <Copy />
                            {t("Copy", "نسخ")}
                          </button>
                        )}
                        {current.visibility === "Public" && (
                          <button
                            onClick={() =>
                              share(location.origin + "/?game=" + current.id)
                            }
                          >
                            {t("Share", "مشاركة")}
                          </button>
                        )}
                      </div>
                      {staff && current.visibility === "Public" && (
                        <details>
                          <summary>
                            {t("Embed in a book", "تضمين في كتاب")}
                          </summary>
                          <input
                            aria-label="Lesson"
                            placeholder="Lesson / page"
                            value={lesson}
                            onChange={(e) => tag(e.target.value)}
                          />
                          <button
                            onClick={() =>
                              run(
                                { op: "embed", id: current.id, lesson },
                                (x) =>
                                  share(
                                    '<iframe title="UMA" src="' +
                                      location.origin +
                                      "/?embed=" +
                                      x.token +
                                      '" width="100%" height="720"></iframe>',
                                  ),
                              )
                            }
                          >
                            {t("Create 24h embed", "إنشاء تضمين ليوم")}
                          </button>
                        </details>
                      )}
                      {link && (
                        <textarea
                          readOnly
                          value={link}
                          onFocus={(e) => e.target.select()}
                        />
                      )}
                      {me?.role === "super" && (
                        <button
                          onClick={() =>
                            run({ op: "feature", id: current.id }, () =>
                              library(),
                            )
                          }
                        >
                          {current.featured ? "Unfeature" : "Feature"}
                        </button>
                      )}
                      {current.canEdit && (
                        <details>
                          <summary>{t("Archive", "أرشفة")}</summary>
                          <button
                            onClick={() =>
                              run({ op: "archive", id: current.id }, () =>
                                library(),
                              )
                            }
                          >
                            {t("Confirm archive", "تأكيد الأرشفة")}
                          </button>
                        </details>
                      )}
                    </>
                  )}
                </div>
                <div className="panel stack">
                  <h2>{t("Choose how to play", "اختر طريقة اللعب")}</h2>
                  <div className="templates">
                    {current.modes
                      .filter(
                        (x: string) =>
                          (staff && !embedded) || !live.includes(x),
                      )
                      .map((x: string) => (
                        <button
                          key={x}
                          className={mode === x ? "selected" : ""}
                          onClick={() => pick(x)}
                        >
                          {live.includes(x) ? <Radio /> : <ChevronsRight />}
                          {title(x, ar)}
                        </button>
                      ))}
                  </div>
                  {staff &&
                    !embedded &&
                    (current.canEdit || live.includes(mode)) && (
                      <select
                        aria-label="Class"
                        value={group}
                        onChange={(e) => select(e.target.value)}
                      >
                        <option value="">
                          {t("No class restriction", "بلا تقييد بفصل")}
                        </option>
                        {d.classes
                          .filter((x: any) => x.org === me.org)
                          .map((x: any) => (
                            <option key={x.id} value={x.id}>
                              {x.name}
                            </option>
                          ))}
                      </select>
                    )}
                  <div className="row">
                    {mode && (
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() =>
                          run(
                            {
                              op: live.includes(mode) ? "host" : "solo",
                              id: current.id,
                              mode,
                              classroom: group,
                              embed: embedded
                                ? new URLSearchParams(location.search).get(
                                    "embed",
                                  )
                                : undefined,
                            },
                            live.includes(mode) ? room : play,
                          )
                        }
                      >
                        <Go />
                        {live.includes(mode)
                          ? t("Host room", "إنشاء غرفة")
                          : t("Play now", "ابدأ اللعب")}
                      </button>
                    )}
                    {group && current.canEdit && !live.includes(mode) && (
                      <button
                        onClick={() =>
                          run(
                            {
                              op: "assign",
                              id: current.id,
                              classroom: group,
                              mode,
                            },
                            async () => {
                              await home();
                              navigate("classes");
                            },
                          )
                        }
                      >
                        {t("Assign", "تعيين كواجب")}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : page === "builder" && staff ? (
              <Builder key={key} initial={current} home={d} finish={library} />
            ) : page === "play" ? (
              <Play
                key={key}
                initial={current}
                exit={() => (embedded ? location.reload() : library())}
              />
            ) : page === "room" ? (
              <Room initial={current} key={key} />
            ) : me ? (
              <Manage
                key={key}
                d={d}
                view={page}
                run={run}
                start={(x) =>
                  run(
                    { op: "solo", id: x.game, mode: x.mode, task: x.id },
                    play,
                  )
                }
              />
            ) : null}
          </main>
        </div>
      </MotionConfig>
    </Locale.Provider>
  );
}
