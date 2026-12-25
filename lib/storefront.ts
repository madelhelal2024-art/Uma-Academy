// Server-rendered store pages, inside the website's own header and footer.
// The cart lives in the browser; prices are always recomputed on the server.
import { esc } from "./site";
import { priceOf, ageGroups } from "./store";
import type { Row, State } from "./domain";
import { embedUrl } from "./embed";
import { volumeBooks, lessonsOf, seriesSlug, seriesVolumes } from "./reader";

type Lang = "en" | "ar";
const ageAr: Record<string, string> = {
  "3–5": "٣–٥ سنوات",
  "5–7": "٥–٧ سنوات",
  "7–9": "٧–٩ سنوات",
  "9–12": "٩–١٢ سنة",
  Teens: "اليافعون",
  Adults: "الكبار",
  "All ages": "كل الأعمار",
};
const money = (n: number, currency = "USD") =>
  '<bdi dir="ltr">' + esc(n.toFixed(n % 1 ? 2 : 0) + " " + currency) + "</bdi>";
const img = (id?: string) => (id ? "/api/files/" + encodeURIComponent(id) : "");

// Published books, grouped by series: each series' package first, then its
// books in their set order.
export function bookList(s: State) {
  return s.rows
    .filter((r) => r.kind === "book" && r.status === "Published")
    .sort(
      (a, b) =>
        (a.bookSeries || "\uffff").localeCompare(b.bookSeries || "\uffff") ||
        (a.part || "").localeCompare(b.part || "") ||
        Number(b.format === "pack") - Number(a.format === "pack") ||
        (a.position ?? 999) - (b.position ?? 999) ||
        a.title.localeCompare(b.title),
    );
}
// The books inside a package that are on sale, and what they cost apart.
function packBooks(s: State, b: Row) {
  const inside = bookList(s).filter((x) => b.items?.includes(x.id));
  const apart = inside.reduce((n, x) => n + priceOf(x), 0);
  return { inside, apart };
}
function savings(s: State, b: Row, ar: boolean) {
  if (b.format !== "pack") return "";
  const { inside, apart } = packBooks(s, b);
  const now = priceOf(b);
  return (
    '<p class="pack-note">' +
    (b.part
      ? (ar ? "كتب " : "All books of ") + esc(b.part) + " · "
      : ar
        ? "السلسلة كاملة · "
        : "The whole series · ") +
    inside.length +
    (ar ? " كتب" : " books") +
    (apart > now
      ? (ar ? " · بدلاً من " : " · instead of ") +
        money(apart, b.currency) +
        (ar ? " — وفّر " : " — save ") +
        money(Math.round((apart - now) * 100) / 100, b.currency)
      : "") +
    "</p>"
  );
}
function stack(s: State, b: Row) {
  const covers = packBooks(s, b)
    .inside.map((x) => x.cover)
    .filter(Boolean)
    .slice(0, 4);
  return covers.length
    ? '<span class="cover-stack">' +
        covers
          .map((c) => '<img loading="lazy" alt="" src="' + img(c) + '"/>')
          .join("") +
        "</span>"
    : '<span aria-hidden="true">📚</span>';
}
function priceTag(b: Row, ar: boolean) {
  if (b.mode === "Included" && !b.amount)
    return ar ? "ضمن اشتراك المكتبة" : "Included with the library plan";
  const now = priceOf(b);
  if (!now) return ar ? "مجاني" : "Free";
  return now < (b.amount || 0)
    ? money(now, b.currency) + " <s>" + money(b.amount!, b.currency) + "</s>"
    : money(now, b.currency);
}
// A series of interactive volumes (juz'), as one card in the catalogue.
function seriesCard(s: State, b: Row, ar: boolean, base: string) {
  const slug = seriesSlug(b.bookSeries!);
  const parts = seriesVolumes(s, slug);
  const ready = parts.filter((v) => v.status === "Published").length;
  const href = base + "/library/series/" + encodeURIComponent(slug);
  return (
    '<article class="book-card series-card" data-format="interactive" data-age="' +
    esc(b.ageGroup) +
    '" data-level="' +
    esc(b.level) +
    '" data-series="' +
    esc(b.bookSeries) +
    '" data-part="" data-text="' +
    esc((b.bookSeries + " " + parts.map((v) => v.part || v.title).join(" ")).toLowerCase()) +
    '"><a class="book-cover" href="' +
    href +
    '">' +
    (b.cover
      ? '<img loading="lazy" alt="" src="' + img(b.cover) + '"/>'
      : '<span aria-hidden="true">📖</span>') +
    '</a><div class="book-body"><small>' +
    (ar ? "كتب تفاعلية" : "Interactive books") +
    " · " +
    parts.length +
    (ar ? " أجزاء" : parts.length === 1 ? " part" : " parts") +
    '</small><h2><a href="' +
    href +
    '">' +
    esc(b.bookSeries) +
    "</a></h2><p>" +
    esc(parts.map((v) => v.part || v.title).join(" · ")) +
    "</p>" +
    (ready < parts.length
      ? '<p class="price">' + (ar ? "أجزاء أخرى قريبًا" : "More parts coming soon") + "</p>"
      : "") +
    '<a class="btn" href="' +
    href +
    '">' +
    (ar ? "اختر الجزء" : "Choose a part") +
    "</a></div></article>"
  );
}
// A series volume: owners start reading; others buy it or try the free
// preview lesson.
function seriesButton(
  s: State,
  b: Row,
  ar: boolean,
  base: string,
  owned: boolean,
) {
  const first = (b.shelves || [])
    .flatMap((_, n) => lessonsOf(s, b.id, n))
    .filter((l) => l.status === "Published");
  const free = first.find((l) => l.preview);
  const open = owned ? first[0] : undefined;
  return (
    (open
      ? '<a class="btn" href="' +
        base +
        "/library/read/" +
        esc(open.id) +
        '">' +
        (ar ? "ابدأ القراءة" : "Start reading") +
        "</a>"
      : owned
        ? ""
        : addButton(b, ar, false)) +
    (free && !owned
      ? ' <a class="btn secondary" href="' +
        base +
        "/library/read/" +
        esc(free.id) +
        '">' +
        (ar ? "جرّب درسًا مجانًا" : "Try a free lesson") +
        "</a>"
      : "")
  );
}
function addButton(b: Row, ar: boolean, owned: boolean) {
  // An owned book opens in the reader, on this site, in this tab.
  if (owned)
    return b.format === "pdf" || b.format === "html" || b.file || b.url
      ? '<a class="btn" href="' + (ar ? "/ar" : "") + "/library/view/" + esc(b.id) + '">' + (ar ? "اقرأ الكتاب" : "Read the book") + "</a>"
      : '<a class="btn" href="/lms">' + (ar ? "افتح في مكتبتي" : "Open in my library") + "</a>";
  if (!priceOf(b) && b.mode === "Included")
    return (
      '<a class="btn" href="/lms">' +
      (ar ? "اقرأ في المكتبة" : "Read in the library") +
      "</a>"
    );
  return (
    '<button type="button" class="btn" data-add="' +
    esc(b.id) +
    '">' +
    (ar ? "أضف إلى السلة" : "Add to cart") +
    "</button>"
  );
}

export function catalogue(s: State, lang: Lang, owned: Set<string>) {
  const ar = lang === "ar",
    base = ar ? "/ar" : "";
  const books = bookList(s);
  const levels = [...new Set(books.map((b) => b.level).filter(Boolean))];
  const series = [...new Set(books.map((b) => b.bookSeries).filter(Boolean))];
  const parts = [...new Set(books.map((b) => b.part).filter(Boolean))];
  const ages = ageGroups.filter((a) => books.some((b) => b.ageGroup === a));
  const shownSeries = new Set<string>();
  const select = (
    id: string,
    label: string,
    all: string,
    items: [string, string][],
  ) =>
    "<label>" +
    label +
    '<select id="' +
    id +
    '"><option value="">' +
    all +
    "</option>" +
    items
      .map(([v, t]) => '<option value="' + esc(v) + '">' + esc(t) + "</option>")
      .join("") +
    "</select></label>";
  return (
    '<section class="wrap store" data-store="catalogue">' +
    '<div class="store-bar"><label>' +
    (ar ? "ابحث في الكتب" : "Search books") +
    '<input type="search" id="store-search"/></label>' +
    // Two kinds of books: PDF, and interactive (HTML books and links).
    select(
      "store-format",
      ar ? "نوع الكتاب" : "Book type",
      ar ? "كل الأنواع" : "All types",
      [
        ["pdf", ar ? "كتب PDF" : "PDF books"],
        ["interactive", ar ? "كتب تفاعلية" : "Interactive books"],
      ],
    ) +
    select(
      "store-age",
      ar ? "الفئة العمرية" : "Age group",
      ar ? "كل الأعمار" : "All ages",
      ages.map((a) => [a, ar ? ageAr[a] || a : a]),
    ) +
    select(
      "store-level",
      ar ? "المستوى" : "Level",
      ar ? "كل المستويات" : "All levels",
      levels.map((l) => [l!, l!]),
    ) +
    select(
      "store-series",
      ar ? "السلسلة" : "Series",
      ar ? "كل السلاسل" : "All series",
      series.map((x) => [x!, x!]),
    ) +
    (parts.length
      ? select(
          "store-part",
          ar ? "الجزء" : "Part",
          ar ? "كل الأجزاء" : "All parts",
          parts.map((x) => [x!, x!]),
        )
      : "") +
    '<a class="cart-link" href="' +
    base +
    '/library/cart">' +
    (ar ? "السلة" : "Cart") +
    " <b data-cart-count>0</b></a></div>" +
    '<p role="status" id="store-empty" hidden>' +
    (ar ? "لا توجد كتب مطابقة." : "No books match these filters.") +
    "</p>" +
    '<div class="store-grid">' +
    books
      .filter((b) => {
        // Series volumes appear once, as their series' card.
        if (b.format !== "series" || !b.bookSeries) return true;
        if (shownSeries.has(b.bookSeries)) return false;
        shownSeries.add(b.bookSeries);
        return true;
      })
      .map((b) =>
        b.format === "series" && b.bookSeries
          ? seriesCard(s, b, ar, base)
          :
          '<article class="book-card' +
          (b.format === "pack" ? " pack" : "") +
          '" data-format="' +
          (b.format === "pdf"
            ? "pdf"
            : b.format === "pack"
              ? ""
              : "interactive") +
          '" data-age="' +
          esc(b.ageGroup) +
          '" data-level="' +
          esc(b.level) +
          '" data-series="' +
          esc(b.bookSeries) +
          '" data-part="' +
          esc(b.part) +
          '" data-text="' +
          esc(
            (
              b.title +
              " " +
              (b.body || "") +
              " " +
              (b.bookSeries || "") +
              " " +
              (b.part || "")
            ).toLowerCase(),
          ) +
          '"><a class="book-cover" href="' +
          base +
          "/library/" +
          esc(b.id) +
          '">' +
          (b.cover
            ? '<img loading="lazy" alt="" src="' + img(b.cover) + '"/>'
            : b.format === "pack"
              ? stack(s, b)
              : '<span aria-hidden="true">📖</span>') +
          '</a><div class="book-body"><small>' +
          esc(
            [
              b.bookSeries,
              b.part,
              b.ageGroup ? (ar ? ageAr[b.ageGroup] : b.ageGroup) : "",
              b.level,
            ]
              .filter(Boolean)
              .join(" · "),
          ) +
          '</small><h2><a href="' +
          base +
          "/library/" +
          esc(b.id) +
          '">' +
          esc(b.title) +
          '</a></h2><p class="price">' +
          priceTag(b, ar) +
          "</p>" +
          savings(s, b, ar) +
          (b.format === "series"
        ? seriesButton(s, b, ar, base, owned.has(b.id))
        : addButton(b, ar, owned.has(b.id))) +
          "</div></article>",
      )
      .join("") +
    "</div>" +
    (books.length
      ? ""
      : "<p>" +
        (ar ? "لا توجد كتب منشورة بعد." : "No published books yet.") +
        "</p>") +
    "</section>"
  );
}

export function product(s: State, lang: Lang, id: string, owned: Set<string>) {
  const ar = lang === "ar",
    base = ar ? "/ar" : "";
  const b = bookList(s).find((x) => x.id === id);
  if (!b) return null;
  const course = b.bundle
    ? s.rows.find(
        (r) =>
          r.kind === "course" && r.id === b.bundle && r.status === "Published",
      )
    : undefined;
  const pages = (b.previews || []).map(img);
  const facts: [string, string][] = (
    [
      [ar ? "السلسلة" : "Series", b.bookSeries || ""],
      [ar ? "الجزء" : "Part", b.part || ""],
      [
        ar ? "الفئة العمرية" : "Age group",
        b.ageGroup ? (ar ? ageAr[b.ageGroup] : b.ageGroup) : "",
      ],
      [ar ? "المستوى" : "Level", b.level || ""],
      [
        ar ? "الصيغة" : "Format",
        b.format === "series"
          ? ar
            ? "كتب تفاعلية بدروس تُقرأ داخل المنصة"
            : "Interactive books with lessons, read inside the platform"
          : b.format === "pack"
          ? ar
            ? "مجموعة كتب رقمية تُقرأ داخل المنصة"
            : "A set of digital books, read inside the platform"
          : b.file
            ? ar
              ? "كتاب رقمي يُقرأ داخل المنصة"
              : "Digital book, read inside the platform"
            : ar
              ? "كتاب تفاعلي"
              : "Interactive book",
      ],
    ] as [string, string][]
  ).filter(([, v]) => v);
  // What the page shows about the book, for search engines. A book that comes
  // only with the library plan has no price of its own, so it has no offer.
  const planOnly = b.mode === "Included" && !b.amount;
  const schema = {
    "@type": planOnly ? "Book" : ["Product", "Book"],
    name: b.title,
    ...(b.body ? { description: b.body.slice(0, 500) } : {}),
    ...(b.cover ? { image: img(b.cover) } : {}),
    bookFormat: "https://schema.org/EBook",
    publisher: { "@id": "__ORIGIN__/#organization" },
    ...(planOnly
      ? {}
      : {
          sku: b.id,
          brand: { "@type": "Brand", name: "UMA Academy" },
          offers: {
            "@type": "Offer",
            url: "__ORIGIN__" + base + "/library/" + b.id,
            price: priceOf(b).toFixed(2),
            priceCurrency: b.currency || "USD",
            availability: "https://schema.org/InStock",
            seller: { "@id": "__ORIGIN__/#organization" },
          },
        }),
  };
  return {
    title: b.title,
    description: (b.body || "").slice(0, 155),
    share: img(b.cover),
    schema,
    html:
      '<section class="wrap store product" data-store="product">' +
      '<p class="crumbs"><a href="' +
      base +
      '/library">' +
      (ar ? "المكتبة" : "Library") +
      '</a> › <span dir="auto">' +
      esc(b.title) +
      '</span> <a class="cart-link" href="' +
      base +
      '/library/cart">' +
      (ar ? "السلة" : "Cart") +
      " <b data-cart-count>0</b></a></p>" +
      '<div class="product-grid"><div class="gallery">' +
      (b.cover
        ? '<img class="main" alt="" src="' + img(b.cover) + '"/>'
        : b.format === "pack"
          ? '<div class="book-cover pack-cover">' + stack(s, b) + "</div>"
          : "") +
      (pages.length
        ? "<h3>" +
          (ar ? "صفحات من الكتاب" : "Pages from the book") +
          '</h3><div class="pages">' +
          pages
            .map(
              (u, i) =>
                '<button type="button" class="page-thumb" data-page="' +
                i +
                '"><img loading="lazy" alt="' +
                (ar ? "صفحة " : "Page ") +
                (i + 1) +
                '" src="' +
                u +
                '"/></button>',
            )
            .join("") +
          "</div>"
        : "") +
      '</div><div class="details"><h1>' +
      esc(b.title) +
      '</h1><p class="price">' +
      priceTag(b, ar) +
      "</p>" +
      (b.format === "series"
        ? seriesButton(s, b, ar, base, owned.has(b.id))
        : addButton(b, ar, owned.has(b.id))) +
      (course
        ? '<p class="bundle">' +
          (ar ? "يشمل التسجيل في دورة: " : "Includes enrolment in: ") +
          "<b>" +
          esc(course.title) +
          "</b></p>"
        : "") +
      savings(s, b, ar) +
      (embedUrl(b.video)
        ? '<div class="video-frame"><iframe loading="lazy" title="' +
          esc(b.title) +
          '" src="' +
          esc(embedUrl(b.video)) +
          '" allow="fullscreen; encrypted-media" allowfullscreen sandbox="allow-scripts allow-same-origin allow-popups allow-presentation"></iframe></div>'
        : "") +
      '<p class="pre" dir="auto">' +
      esc(b.body) +
      "</p><dl>" +
      facts
        .map(([k, v]) => "<dt>" + esc(k) + "</dt><dd>" + esc(v) + "</dd>")
        .join("") +
      '</dl><p class="note">' +
      (ar
        ? "متجر رقمي: الكتاب يظهر في مكتبتك على المنصة بعد الدفع مباشرة، ويُقرأ بحسابك."
        : "Digital store: the book appears in your platform library right after payment and is read with your account.") +
      "</p></div></div>" +
      (b.format === "series" ? volumeBooks(s, lang, b) : "") +
      related(s, b, ar, base, owned) +
      '<dialog id="page-view"><button type="button" class="close" aria-label="' +
      (ar ? "إغلاق" : "Close") +
      '">×</button></dialog>' +
      "</section>",
  };
}

// Under a package, its books; under a book, the rest of its series and the
// package that holds it.
function related(
  s: State,
  b: Row,
  ar: boolean,
  base: string,
  owned: Set<string>,
) {
  const card = (x: Row) =>
    '<a class="mini-book" href="' +
    base +
    "/library/" +
    esc(x.id) +
    '">' +
    (x.cover
      ? '<img loading="lazy" alt="" src="' + img(x.cover) + '"/>'
      : '<span aria-hidden="true">📖</span>') +
    "<b>" +
    esc(x.title) +
    "</b><small>" +
    (owned.has(x.id)
      ? ar
        ? "في مكتبتك"
        : "In your library"
      : priceTag(x, ar)) +
    "</small></a>";
  if (b.format === "pack") {
    const { inside } = packBooks(s, b);
    return inside.length
      ? '<section class="related"><h2>' +
          (ar ? "تضم هذه الباقة" : "This package includes") +
          '</h2><div class="mini-grid">' +
          inside.map(card).join("") +
          "</div></section>"
      : "";
  }
  if (!b.bookSeries) return "";
  // Siblings are the books of the same part when the series has parts.
  const all = bookList(s).filter(
    (x) => x.bookSeries === b.bookSeries && (x.part || "") === (b.part || ""),
  );
  const pack = all.find((x) => x.format === "pack" && x.items?.includes(b.id));
  const others = all.filter((x) => x.id !== b.id && x.format !== "pack");
  if (!pack && !others.length) return "";
  return (
    '<section class="related">' +
    (pack
      ? '<div class="pack-offer"><div><b>' +
        (b.part
          ? (ar ? "اشترِ كتب " : "Get all books of ") + esc(b.part)
          : ar
            ? "اشترِ السلسلة كاملة"
            : "Get the whole series") +
        "</b> " +
        esc(pack.title) +
        savings(s, pack, ar) +
        '</div><a class="btn" href="' +
        base +
        "/library/" +
        esc(pack.id) +
        '">' +
        (ar ? "عرض الباقة" : "View the package") +
        "</a></div>"
      : "") +
    (others.length
      ? "<h2>" +
        (b.part
          ? (ar ? "بقية كتب " : "More from ") + esc(b.part)
          : (ar ? "من نفس السلسلة: " : "More from ") + esc(b.bookSeries)) +
        '</h2><div class="mini-grid">' +
        others.map(card).join("") +
        "</div>"
      : "") +
    "</section>"
  );
}

export function cartPage(
  lang: Lang,
  member: boolean,
  methods: { card: boolean; paypal: boolean; stripe?: boolean } = { card: false, paypal: false },
  // A parent buys for one of their children.
  kids: { id: string; name: string }[] = [],
) {
  const ar = lang === "ar";
  return (
    '<section class="wrap store cart" data-store="cart" data-member="' +
    member +
    '">' +
    "<h1>" +
    (ar ? "السلة" : "Your cart") +
    "</h1>" +
    '<div id="cart-lines" aria-live="polite"></div>' +
    '<form id="checkout" class="checkout" data-own hidden>' +
    "<label>" +
    (ar ? "كود الخصم" : "Discount code") +
    '<span class="row"><input name="code" autocomplete="off"/><button type="button" id="apply-code">' +
    (ar ? "تطبيق" : "Apply") +
    "</button></span></label>" +
    '<div id="totals"></div>' +
    (kids.length
      ? "<label>" +
        (ar ? "الشراء لمن؟" : "Buy for") +
        '<select name="child" required>' +
        kids.map((k) => '<option value="' + esc(k.id) + '">' + esc(k.name) + "</option>").join("") +
        "</select><small>" +
        (ar ? "تصل المشتريات إلى حساب الابن الذي تختاره." : "The purchase goes to the child you choose.") +
        "</small></label>"
      : "") +
    (member
      ? ""
      : "<fieldset><legend>" +
        (ar
          ? "أنشئ حسابك لتصلك مشترياتك في منصتك"
          : "Create your account to receive your purchases in your platform") +
        "</legend><label>" +
        (ar ? "الاسم بالكامل" : "Full name") +
        '<input name="name" required maxlength="90" autocomplete="name"/></label><label>' +
        (ar ? "البريد الإلكتروني" : "Email") +
        '<input name="email" type="email" required autocomplete="email"/></label><small>' +
        (ar
          ? 'يصلك رابط لاختيار كلمة المرور. لديك حساب؟ <a href="/login?next=/library/cart">سجّل الدخول</a>.'
          : 'We email you a link to choose a password. Already have an account? <a href="/login?next=/library/cart">Sign in</a>.') +
        "</small></fieldset>") +
    // How to pay: the card page (XPay) and PayPal when each is set up; with
    // neither, the order is recorded and the academy confirms it by hand.
    (methods.card || methods.paypal || methods.stripe
      ? '<fieldset class="pay-methods"><legend>' +
        (ar ? "طريقة الدفع" : "Payment method") +
        "</legend>" +
        (methods.card
          ? '<label class="pay-method"><input type="radio" name="method" value="card" checked/><span><b>' +
            (ar ? "بطاقة بنكية أو محفظة" : "Card or wallet") +
            "</b><small>Visa · Mastercard · Meeza · " +
            (ar ? "المحافظ الإلكترونية" : "mobile wallets") +
            "</small></span></label>"
          : "") +
        (methods.stripe
          ? '<label class="pay-method"><input type="radio" name="method" value="stripe"' +
            (methods.card ? "" : " checked") +
            '/><span><b>' +
            (ar ? "بطاقة دولية (Stripe)" : "International card (Stripe)") +
            "</b><small>Visa · Mastercard · Amex · Apple Pay · Google Pay</small></span></label>"
          : "") +
        (methods.paypal
          ? '<label class="pay-method"><input type="radio" name="method" value="paypal"' +
            (methods.card || methods.stripe ? "" : " checked") +
            '/><span><b>PayPal</b><small>' +
            (ar ? "ادفع بحساب PayPal أو ببطاقتك عبر PayPal" : "Pay with your PayPal account or a card through PayPal") +
            "</small></span></label>"
          : "") +
        "</fieldset>"
      : '<p class="note">' +
        (ar
          ? "الدفع الإلكتروني قيد التفعيل: يُسجَّل طلبك الآن، ويتواصل معك فريق الأكاديمية لإتمام الدفع ثم يُفتح لك ما اشتريته."
          : "Online payment is being set up: your order is recorded now, the academy contacts you to complete the payment, then your purchase opens.") +
        "</p>") +
    '<p role="alert" id="checkout-error" hidden></p>' +
    '<button class="btn" id="pay">' +
    (methods.card || methods.paypal
      ? ar
        ? "الانتقال إلى الدفع"
        : "Continue to payment"
      : ar
        ? "تسجيل الطلب"
        : "Place the order") +
    "</button>" +
    "<small>" +
    (methods.card || methods.paypal
      ? ar
        ? "تُدخل بيانات البطاقة في صفحة الدفع الآمنة لمزوّد الدفع، ولا تمر بيانات البطاقة على موقعنا ولا نحفظها."
        : "You enter your card on the payment provider's secure page; card details never pass through or stay on our site."
      : "") +
    "</small>" +
    "</form></section>"
  );
}

export function orderPage(lang: Lang, id: string) {
  const ar = lang === "ar";
  return (
    '<section class="wrap store order" data-store="order" data-order="' +
    esc(id) +
    '">' +
    "<h1>" +
    (ar ? "حالة طلبك" : "Your order") +
    "</h1>" +
    '<p id="order-status" aria-live="polite">' +
    (ar ? "جارٍ التحقق من الدفع…" : "Checking your payment…") +
    "</p>" +
    '<p><a class="btn" href="/lms" id="open-library" hidden>' +
    (ar ? "افتح مكتبتي" : "Open my library") +
    "</a></p>" +
    "</section>"
  );
}
