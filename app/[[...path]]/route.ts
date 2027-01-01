import { breadcrumb } from "../../lib/crumbs";
import { formMessages } from "../../lib/forms";
import {
  builtins,
  render,
  published,
  live,
  initialPage,
  ASSET_V,
  pageLangs,
  esc,
  programsMenu,
  announcementBar,
  promoPopup,
  brandStyle,
  settingsStyle,
  socialRow,
  themeDefault,
  maintenancePage,
  analyticsTags,
} from "../../lib/site";
import { WHATSAPP } from "../../lib/assistant";
import { secret } from "../../lib/secrets";
import { load, identify, stopwatch } from "../../lib/server";
import { xpayReady } from "../../lib/xpay";
import { seoHead, sizeImages, siteOrigin } from "../../lib/seo";
import { fillDynamic, postList, postCard, postCategory } from "../../lib/dynamic";
import { paypalReady } from "../../lib/paypal";
import { stripeReady } from "../../lib/stripe";
import { type State, type User, children, entitled, siteSettings, SOCIAL_NETWORKS } from "../../lib/domain";
import { shelfPage, readerPage, seriesPage , bookReaderPage } from "../../lib/reader";
import {
  catalogue,
  product,
  cartPage,
  orderPage,
  bookList,
} from "../../lib/storefront";
import {
  courseCatalogue,
  coursePage,
  libraryTabs,
  courseList,
} from "../../lib/courses";
export const dynamic = "force-dynamic";
export async function GET(
  req: Request,
  { params }: { params: Promise<{ path?: string[] }> },
) {
  const url = new URL(req.url);
  let parts = (await params).path || [],
    lang: "en" | "ar" = parts[0] === "ar" ? "ar" : "en";
  if (lang === "ar") parts.shift();
  let slug = parts.join("/") || "home";
  // The library holds books and recorded courses. Old store and course
  // catalogue addresses move there for good; course pages keep /courses/<id>.
  const moved = (path: string) =>
    new Response(null, {
      status: 301,
      headers: { Location: (lang === "ar" ? "/ar" : "") + path + url.search },
    });
  if (slug === "store") return moved("/library");
  if (slug === "bookstore" || slug.startsWith("bookstore/"))
    return moved("/library" + slug.slice("bookstore".length));
  if (slug === "courses") return moved("/library/courses");
  // The old site's blog addresses: /blogs and /blog/<article>.
  if (slug === "blogs") return moved("/blog");
  // The academy does not offer this program: its old address leads to the Quran page.
  if (slug === "quranic-arabic") return moved("/quran-tajweed");
  if (slug.startsWith("blog/"))
    return moved(
      "/" +
        slug
          .slice(5)
          .replace(/[^a-z0-9-]/gi, "")
          .toLowerCase(),
    );
  let libraryTab: "" | "books" | "courses" = "";
  if (slug === "library/courses") {
    slug = "courses";
    libraryTab = "courses";
  } else if (slug === "library" || slug.startsWith("library/")) {
    slug = "bookstore" + slug.slice("library".length);
    libraryTab = slug === "bookstore" ? "books" : "";
  }
  if (slug === "studio") return Response.redirect(siteOrigin(req.url) + "/lms");
  let state: State = { version: 0, rows: [], users: [] },
    member = false,
    user: User | undefined,
    offline = false;
  const clock = stopwatch();
  try {
    state = (await load()).state;
    clock.mark("load");
    user = await identify(state);
    clock.mark("identify");
    member = !!user;
  } catch {
    offline = true;
  }
  const ar = lang === "ar",
    base = ar ? "/ar" : "";
  const settings = siteSettings(state);
  // Under maintenance, visitors see a short notice; the administration
  // still sees the whole site.
  if (settings?.maintenance && user?.role !== "admin" && !["robots.txt", "sitemap.xml", "llms.txt"].includes(slug))
    return new Response(maintenancePage(settings, lang, WHATSAPP), {
      status: 503,
      headers: { "Content-Type": "text/html; charset=utf-8", "Retry-After": "3600", "Cache-Control": "no-store" },
    });
  // Crawlers: everything public; never the platform, accounts or checkout.
  // Preview and local builds are closed to all of them.
  if (slug === "robots.txt") {
    const live = process.env.ACADEMY_LIVE === "1";
    return new Response(
      live
        ? [
            "User-agent: *",
            "Allow: /",
            ...["/api/", "/lms", "/login", "/reset", "/studio"].map((x) => "Disallow: " + x),
            ...["", "/ar"].flatMap((l) => [l + "/library/cart", l + "/library/order/", l + "/signup"]).map((x) => "Disallow: " + x),
            "",
            "Sitemap: " + siteOrigin(req.url) + "/sitemap.xml",
            "",
          ].join("\n")
        : "User-agent: *\nDisallow: /\n",
      { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" } },
    );
  }
  // A short guide to the site for AI assistants and agents (llms.txt).
  if (slug === "llms.txt") {
    const origin = siteOrigin(req.url);
    const line = (path: string, title: string, about = "") =>
      "- [" + title.replace(/[\[\]]/g, "") + "](" + origin + path + ")" + (about ? ": " + about.replace(/\s+/g, " ").trim().slice(0, 160) : "");
    const core = ["about", "programs", "children", "women", "arabic", "quran-tajweed", "quran", "tajweed", "islamic", "english", "curriculum", "admissions", "academy-life", "pricing", "placement", "book-class", "contact", "blog"]
      .map((n) => [n, published(state, n)] as const)
      .filter(([, p]) => p && !p.noindex)
      .map(([n, p]) => line("/" + n, p!.title, p!.description || p!.blocks[0]?.en.find((x) => x.length > 45) || ""));
    const courses = courseList(state).map((c) => line("/courses/" + c.id, c.title, c.summary || ""));
    const posts = state.rows
      .filter((r) => r.kind === "publication" && r.page?.post && r.status === "Published" && live(r.page) && !r.page.noindex)
      .slice(0, 30)
      .map((r) => line("/" + r.slug, r.page.title || r.page.arTitle, r.page.description || ""));
    return new Response(
      [
        "# UMA Academy (أكاديمية أمة)",
        "",
        "> In-person academy teaching Arabic, the Qur'an with tajweed and Islamic studies to non-native speakers, children and adults, in in-person classes and recorded courses. The site is in English, with Arabic versions under /ar.",
        "",
        "## Core pages",
        ...core,
        ...(courses.length ? ["", "## Courses", ...courses] : []),
        ...(posts.length ? ["", "## Articles", ...posts] : []),
        "",
        "## Contact",
        "- Free placement test: " + origin + "/placement",
        "- Book an in-person class: " + origin + "/book-class",
        "- Contact page: " + origin + "/contact",
        "",
      ].join("\n"),
      { headers: { "Content-Type": "text/markdown; charset=utf-8", "Cache-Control": "public, max-age=3600" } },
    );
  }
  if (slug === "sitemap.xml") {
    const names = new Set([
      ...Object.keys(builtins),
      ...state.rows.filter((r) => r.kind === "publication").map((r) => r.slug!),
    ]);
    const urls = Array.from(names).filter(
      (n) =>
        n !== "layout" &&
        // Closed to search engines in robots.txt.
        n !== "signup" &&
        published(state, n)?.sitemap &&
        !published(state, n)?.noindex,
    );
    const origin = siteOrigin(req.url);
    const entries: { path: string; langs: ("en" | "ar")[]; date?: string }[] = [
      ...urls.map((n) => ({
        path: "/" + ({ home: "", bookstore: "library", courses: "library/courses" }[n] ?? n),
        langs: pageLangs(published(state, n)),
        date: state.rows.find((r) => r.kind === "publication" && r.slug === n)?.updated,
      })),
      ...courseList(state).map((c) => ({ path: "/courses/" + c.id, langs: ["en", "ar"] as ("en" | "ar")[], date: c.updated })),
      ...bookList(state).map((b) => ({ path: "/library/" + b.id, langs: ["en", "ar"] as ("en" | "ar")[], date: b.updated })),
    ];
    const at = (l: string, path: string) => esc(origin + (l !== "ar" ? path : path === "/" ? "/ar" : "/ar" + path));
    return new Response(
      '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">' +
        entries
          .flatMap((e) =>
            e.langs.map(
              (l) =>
                "<url><loc>" +
                at(l, e.path) +
                "</loc>" +
                (e.date ? "<lastmod>" + e.date.slice(0, 10) + "</lastmod>" : "") +
                (e.langs.length > 1
                  ? [...e.langs.map((x) => [x, x]), ["x-default", "en"]]
                      .map(([code, x]) => '<xhtml:link rel="alternate" hreflang="' + code + '" href="' + at(x, e.path) + '"/>')
                      .join("")
                  : "") +
                "</url>",
            ),
          )
          .join("") +
        "</urlset>",
      { headers: { "Content-Type": "application/xml" } },
    );
  }
  // Store pages under /bookstore/…: product, cart and order status.
  let store = "";
  let reading = false;
  let storePage: { title: string; description: string; share: string; schema?: object } | null =
    null;
  if (slug.startsWith("bookstore/")) {
    const rest = slug.slice("bookstore/".length);
    if (rest === "cart") {
      store = cartPage(
        lang,
        member,
        { card: xpayReady(), paypal: paypalReady(), stripe: stripeReady() },
        user?.role === "parent" ? children(state, user.id).map((k) => ({ id: k.id, name: k.name })) : [],
      );
      storePage = {
        title: ar ? "سلة الكتب" : "Cart",
        description: "",
        share: "",
      };
    } else if (/^[0-9a-f-]{36}\/book\/[0-7]$/i.test(rest)) {
      // One book of a series volume: its lessons.
      const [id, , n] = rest.split("/");
      const found = shelfPage(state, lang, id, Number(n), user || null);
      if (found) {
        store = found.html;
        storePage = found;
      }
    } else if (/^series\/[^/]{1,120}$/.test(rest)) {
      // A series of volumes: its parts (juz').
      const found = seriesPage(
        state,
        lang,
        decodeURIComponent(rest.slice(7)),
        user || null,
      );
      if (found) {
        store = found.html;
        storePage = found;
      }
    } else if (/^view\/[0-9a-f-]{36}$/i.test(rest)) {
      // The reader for a single book (PDF or interactive).
      const found = bookReaderPage(state, lang, rest.slice(5), user || null);
      if (found) {
        store = found.html;
        storePage = found;
      }
    } else if (/^read\/[0-9a-f-]{36}(\/book)?$/i.test(rest)) {
      // The reader for one lesson: interactive, or its printed pages.
      const found = readerPage(
        state,
        lang,
        rest.slice(5, 41),
        user || null,
        rest.endsWith("/book") ? "book" : "interactive",
      );
      if (found) {
        store = found.html;
        storePage = found;
      }
    } else if (/^order\/[0-9a-f-]{36}$/i.test(rest)) {
      store = orderPage(lang, rest.slice(6));
      storePage = {
        title: ar ? "حالة الطلب" : "Order",
        description: "",
        share: "",
      };
    } else {
      const owned = new Set(
        user
          ? bookList(state)
              .filter((b) => entitled(state, user!.id, b))
              .map((b) => b.id)
          : [],
      );
      const found = /^[0-9a-f-]{36}$/i.test(rest)
        ? product(state, lang, rest, owned)
        : null;
      if (found) {
        store = found.html;
        storePage = found;
      }
    }
    // A book or lesson being read: no offer popup over it.
    reading = /^bookstore\/(view|read)\//.test(slug);
    if (storePage) slug = "bookstore";
  }
  // Course pages under /courses/<id>, from the platform's published courses.
  let course: ReturnType<typeof coursePage> = null;
  if (slug.startsWith("courses/")) {
    course = coursePage(state, lang, slug.slice("courses/".length), user);
    if (course) slug = "courses";
  }
  let page = published(state, slug),
    layout = published(state, "layout")!;
  if (page && libraryTab)
    page = {
      ...page,
      title:
        libraryTab === "books"
          ? "Library · Books"
          : "Library · Courses",
      arTitle:
        libraryTab === "books"
          ? "المكتبة · الكتب"
          : "المكتبة · الدورات",
    };
  if (page && (storePage || course)) {
    const head = (storePage || course)!;
    page = {
      ...page,
      blocks: [],
      title: head.title,
      arTitle: head.title,
      description: head.description,
      arDescription: head.description,
      share: head.share || page.share,
      canonical: "",
    };
  }
  // No such page: the site's own page says so, with a real 404 status.
  const missing = !page || slug === "layout";
  if (!page || missing)
    page = {
      ...initialPage("home"),
      slug: "not-found",
      title: "Page not found",
      arTitle: "الصفحة غير موجودة",
      description: "",
      arDescription: "",
      noindex: true,
      sitemap: false,
      blocks: [],
    };
  // A post written in one language: the other language's address leads to it.
  if (page.post && !pageLangs(page).includes(lang))
    return new Response(null, {
      status: 301,
      headers: { Location: (ar ? "" : "/ar") + "/" + slug },
    });
  let extra = missing
    ? '<div class="wrap not-found"><h1>' +
      (ar ? "الصفحة غير موجودة" : "Page not found") +
      '</h1><p class="lead">' +
      (ar ? "ربما كان الرابط قديمًا أو مكتوبًا بشكل خاطئ." : "The link may be old or mistyped.") +
      '</p><div class="actions"><a class="btn" href="' + (ar ? "/ar" : "/") + '">' +
      (ar ? "الصفحة الرئيسية" : "Go to the home page") +
      '</a><a class="btn secondary" href="' + base + '/programs">' +
      (ar ? "البرامج" : "See the programs") +
      "</a></div></div>"
    : "";
  const versions = page.post
    ? state.rows.filter(
        (r) => r.slug === slug && r.status === "Published" && r.page?.post,
      )
    : [];
  const dates = versions.length
    ? {
        published: versions[versions.length - 1].created,
        updated: versions[0].created,
      }
    : undefined;
  if (slug === "blog") {
    // Scheduled articles wait for their time; pinned ones come first.
    const posts = postList(state, lang);
    const labels = Array.from(
      new Set(posts.map((x) => postCategory(x.page, ar)).filter(Boolean)),
    );
    if (posts.length)
      extra =
        '<section class="wrap posts"><div class="post-controls"><label>' +
        (ar ? "البحث في المقالات" : "Search articles") +
        '<input type="search" id="post-search"/></label><label>' +
        (ar ? "القسم" : "Category") +
        '<select id="category"><option value="">' +
        (ar ? "كل الأقسام" : "All categories") +
        "</option>" +
        labels.map((c) => "<option>" + esc(c) + "</option>").join("") +
        '</select></label></div><p role="status" id="no-results" hidden>' +
        (ar ? "لا توجد مقالات مطابقة" : "No matching articles") +
        '</p><div class="grid">' +
        posts.map((p) => postCard(p, lang)).join("") +
        "</div></section>";
  }
  if (slug === "bookstore")
    extra = storePage
      ? store
      : catalogue(
          state,
          lang,
          new Set(
            user
              ? bookList(state)
                  .filter((b) => entitled(state, user!.id, b))
                  .map((b) => b.id)
              : [],
          ),
        );
  if (slug === "courses")
    extra = course ? course.html : courseCatalogue(state, lang, user);
  if (libraryTab) extra = libraryTabs(lang, libraryTab) + extra;
  if (slug === "signup")
    extra = signupForm(lang, user, url.searchParams.get("course") || "");
  const notice = offline
    ? '<p class="offline">' +
      (ar
        ? "خدمة البيانات غير متاحة. المعروض هو التصميم الأساسي."
        : "Data service unavailable. Showing the original site.") +
      "</p>"
    : "";
  const origin = siteOrigin(req.url);
  // The page's address in each language it is published in.
  const tail = parts.join("/");
  const paths: Partial<Record<"en" | "ar", string>> = {};
  for (const l of pageLangs(page)) paths[l] = l !== "ar" ? "/" + tail : tail ? "/ar/" + tail : "/ar";
  const markup = fillDynamic(render(page, layout, lang, member, false, extra + notice, dates), state, lang, user || undefined);
  // The visible breadcrumb, and the same trail for search engines.
  const drawn = missing
    ? { html: markup, trail: [] }
    : breadcrumb(markup, {
        lang,
        self: paths[lang] || base + "/" + tail,
        name: (ar && page.arTitle) || page.title,
        parents: page.post
          ? [{ name: ar ? "المدونة" : "Blog", path: base + "/blog" }]
          : tail.startsWith("library/")
            ? [{ name: ar ? "المكتبة" : "Library", path: base + "/library" }]
            : [],
      });
  const seo = (p: NonNullable<typeof page>, html: string) =>
    seoHead(
      {
        origin,
        lang,
        paths,
        // The same title the page shows in its tab.
        title: (/<title>([^<]*)<\/title>/.exec(html)?.[1] || (ar && p.arTitle) || p.title)
          .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&"),
        // The same description the page shows in its meta tag.
        description: (/<meta name="description" content="([^"]*)"/.exec(html)?.[1] || "")
          .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&")
          .trim(),
        image: (ar && p.arShare) || p.share,
        type: p.post ? "article" : "website",
        canonical: p.canonical || undefined,
        indexable: !p.noindex,
        site: settings
          ? {
              phone: settings.phone,
              whatsapp: settings.whatsapp,
              email: settings.email,
              sameAs: SOCIAL_NETWORKS.map((n) => settings.social?.[n]).filter(Boolean) as string[],
              google: settings.google,
              bing: settings.bing,
              image: settings.shareImage,
            }
          : undefined,
        trail: drawn.trail,
        extra: p.post
          ? [
              {
                "@type": "BlogPosting",
                headline: (ar && p.arTitle) || p.title,
                inLanguage: lang,
                ...(((ar && p.arDescription) || p.description) ? { description: (ar && p.arDescription) || p.description } : {}),
                ...(((ar && p.arCategory) || p.category) ? { articleSection: (ar && p.arCategory) || p.category } : {}),
                ...(((ar && p.arShare) || p.share)
                  ? { image: /^https?:/.test((ar && p.arShare) || p.share) ? (ar && p.arShare) || p.share : origin + ((ar && p.arShare) || p.share) }
                  : {}),
                author: p.byline?.trim()
                  ? { "@type": "Person", name: p.byline.trim() }
                  : { "@id": origin + "/#organization" },
                publisher: { "@id": origin + "/#organization" },
                ...(dates ? { datePublished: dates.published, dateModified: dates.updated } : {}),
              },
            ]
          : course || storePage?.schema
          ? [
              JSON.parse(
                JSON.stringify(course ? course.schema : storePage!.schema)
                  .replaceAll("__ORIGIN__", origin)
                  .replace(/"image":"\/api\//, '"image":"' + origin + "/api/"),
              ),
            ]
          : [],
      },
      html,
    );
  // This request's CSP nonce (proxy.ts) goes on every script tag of the page.
  const nonce = (req.headers.get("x-nonce") || "").replace(/[^A-Za-z0-9+/=]/g, "");
  const withNonce = (html: string) =>
    nonce ? html.replace(/<script\b(?![^>]*\bnonce=)/g, '<script nonce="' + nonce + '"') : html;
  // A book or lesson opens as an app of its own: no website header, menu or
  // footer; a slim bar with the academy's mark and the way to the library.
  const appMode = (h: string) =>
    !reading
      ? h
      : h
          .replace(
            /<header\b[\s\S]*?<\/header>/,
            () =>
              '<header class="app-bar"><a class="app-mark" href="' + (ar ? "/ar" : "") + '/library"><img src="/v18/logo.png" alt="UMA Academy" height="30"/></a>' +
              '<span class="app-name">' + (ar ? "قارئ الكتب" : "Book reader") + "</span>" +
              '<nav class="app-links"><a href="' + (ar ? "/ar" : "") + '/library">' + (ar ? "المكتبة" : "Library") + "</a>" +
              (user ? '<a href="/lms/' + user.role + "#" + encodeURIComponent("My library") + '">' + (ar ? "مكتبتي" : "My library") + "</a>" : "") +
              "</nav></header>",
          )
          .replace(/<footer\b[\s\S]*?<\/footer>/, "")
          .replace(/<script src="\/assistant\.js[^>]*><\/script>/, "")
          .replace(/<body\b/, '<body data-reader-app');
  return new Response(
    appMode(withNonce(themeDefault(sizeImages(drawn.html), settings))
      // The language switch opens this same address in the other language.
      // Light / dark switch beside the language switch.
      .replace(
        '<a class="switch"',
        () =>
          '<button type="button" class="theme-toggle" data-theme-toggle aria-label="' +
          (ar ? "الوضع الليلي" : "Dark mode") +
          '" title="' +
          (ar ? "الوضع الليلي / النهاري" : "Dark / light mode") +
          '"><svg class="i-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg><svg class="i-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.5"/><path d="M12 1.5v3M12 19.5v3M4.6 4.6l2.1 2.1M17.3 17.3l2.1 2.1M1.5 12h3M19.5 12h3M4.6 19.4l2.1-2.1M17.3 6.7l2.1-2.1"/></svg></button><a class="switch"',
      )
      .replace(
        /(<a class="switch" href=")[^"]*(" id="locale">)/,
        (_, a, b) =>
          a +
          esc(lang === "ar" ? "/" + parts.join("/") : ["/ar", ...parts].join("/")) +
          b,
      )
      .replace(/<nav aria-label="Main navigation"[\s\S]*?<\/nav>/, (nav) =>
        programsMenu(nav, lang),
      )
      .replace('<p role="status"></p></div></form>', () => {
        const kind = slug === "book-class" ? "booking" : "other";
        const text = url.searchParams.has("sent")
          ? formMessages.sent[kind]
          : url.searchParams.has("error")
            ? formMessages.error
            : null;
        return '<p role="status">' + (text ? text[ar ? 1 : 0] : "") + "</p></div></form>";
      })
      .replace(/aria-label="(Main navigation|Open navigation|UMA Academy home)"/g, (all, label) =>
        !ar
          ? all
          : 'aria-label="' +
            { "Main navigation": "القائمة الرئيسية", "Open navigation": "فتح القائمة", "UMA Academy home": "أكاديمية أمة، الصفحة الرئيسية" }[label as string] +
            '"',
      )
      // The announcement bar sits right under the header.
      .replace("</header>", () => "</header>" + (reading ? "" : announcementBar(state, lang)))
      // Canonical, hreflang, sharing cards, icons and the JSON-LD graph.
      .replace("</head>", (_m: string, _at: number, whole: string) => seo(page!, whole) + brandStyle(state, lang) + settingsStyle(settings) + analyticsTags({ ga: secret("GA_ID"), pixel: secret("PIXEL_ID"), adsense: secret("ADSENSE_ID") }, nonce) + "</head>")
      // The footer's social links and the help button's WhatsApp number.
      .replace('<div class="copyright">', () => socialRow(settings, lang) + '<div class="copyright">')
      .replace(/(<a class="btn um-gold um-wa" href=")[^"]*"/g, (_all, a) =>
        a + "https://wa.me/" + esc(settings?.whatsapp || WHATSAPP) + '" target="_blank" rel="noopener"',
      )
      .replace(/<body\b/, () => '<body data-wa="' + esc(settings?.whatsapp || WHATSAPP) + '"')
      // The offer popup (?promo=1 shows it at once to an administrator).
      // (Before the page's scripts, which look for it when they run.)
      .replace("</main>", () => "</main>" + (reading ? "" : promoPopup(state, lang, slug, !!user, url.searchParams.get("promo") === "1" && user?.role === "admin")))
      .replace(
        "</body>",
        ["bookstore", "courses", "signup"].includes(slug)
          ? '<script' + (nonce ? ' nonce="' + nonce + '"' : "") + ' src="/store.js' + ASSET_V + '"></script></body>'
          : "</body>",
      )),
    {
      status: missing ? 404 : 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Server-Timing": (clock.mark("render"), clock.header()),
        "Cache-Control": "private, no-store",
      },
    },
  );
}

// The public sign-up form. Learners and parents make their own account; a
// course id in the address enrols a new learner in that free course.
function signupForm(lang: "en" | "ar", user: User | undefined, course: string) {
  const ar = lang === "ar";
  if (user)
    return (
      '<section class="wrap store signup"><p>' +
      (ar ? "أنت مسجّل الدخول بالفعل." : "You are already signed in.") +
      ' <a class="btn" href="/lms">' +
      (ar ? "افتح منصتي" : "Open my platform") +
      "</a></p></section>"
    );
  return (
    '<section class="wrap store signup"><form id="signup-account" class="checkout" data-own data-course="' +
    esc(/^[0-9a-f-]{36}$/i.test(course) ? course : "") +
    '"><fieldset class="role-pick"><legend>' +
    (ar ? "نوع الحساب" : "Account type") +
    '</legend><label><input type="radio" name="role" value="student" checked/> ' +
    (ar ? "طالب" : "Learner") +
    '</label><label><input type="radio" name="role" value="parent"/> ' +
    (ar ? "ولي أمر يتابع أبناءه" : "Parent following my children") +
    "</label></fieldset><label>" +
    (ar ? "الاسم بالكامل" : "Full name") +
    '<input name="name" required maxlength="90" autocomplete="name"/></label><label>' +
    (ar ? "البريد الإلكتروني" : "Email") +
    '<input name="email" type="email" required autocomplete="email"/></label><label>' +
    (ar
      ? "كلمة المرور (12 حرفًا على الأقل)"
      : "Password (at least 12 characters)") +
    '<input name="password" type="password" required minlength="12" autocomplete="new-password"/></label>' +
    '<p role="alert" id="signup-error" hidden></p><button class="btn">' +
    (ar ? "إنشاء الحساب" : "Create account") +
    "</button>" +
    // Sign-up with Google makes a learner account in one step.
    (process.env.NEXT_PUBLIC_GOOGLE_SIGN_IN === "1"
      ? '<a class="btn secondary google-signup" href="/api/auth/google">' +
        (ar ? "أو سجّل بحساب Google (طالب)" : "Or sign up with Google (learner)") +
        "</a>"
      : "") +
    "<small>" +
    (ar
      ? 'لديك حساب؟ <a href="/login">سجّل الدخول</a>. بإنشاء الحساب توافق على <a href="/ar/policies">السياسات والشروط</a>.'
      : 'Already have an account? <a href="/login">Sign in</a>. By creating an account you accept the <a href="/policies">policies and terms</a>.') +
    "</small></form>" +
    '<aside class="signup-steps"><h2>' +
    (ar ? "ماذا يحدث بعد التسجيل؟" : "What happens next?") +
    "</h2><ol>" +
    (ar
      ? '<li>تدخل منصتك مباشرة.</li><li>تختار دورة من <a href="/ar/library/courses">الدورات</a>، أو تطلب <a href="/ar/placement">تحديد المستوى مجانًا</a> لنقترح عليك المسار المناسب.</li><li>الحصص الحضورية تظهر في جدول حصصك، والكتب في مكتبتك.</li>'
      : '<li>You go straight to your platform.</li><li>Choose a course from <a href="/library/courses">Courses</a>, or request a <a href="/placement">free placement test</a> and we suggest the right path.</li><li>In-person classes appear in your schedule, and books in your library.</li>') +
    "</ol></aside></section>"
  );
}
