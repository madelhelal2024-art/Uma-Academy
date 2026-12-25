// The digital bookstore: prices, coupons, orders and fulfilment. Fulfilment
// is one function, used by the payment webhook, by free orders and by an
// administrator approving an order by hand, and it is safe to run twice.
import {
  check,
  str,
  record,
  enrolled,
  children,
  bundleOpen,
  currencies,
  type Row,
  type State,
  type User,
} from "./domain.ts";

export const ageGroups = [
  "3–5",
  "5–7",
  "7–9",
  "9–12",
  "Teens",
  "Adults",
  "All ages",
];
export type Line = { book: Row; amount: number };
export type Quote = {
  missing?: string[];
  lines: Line[];
  currency: string;
  subtotal: number;
  discount: number;
  total: number;
  coupon?: Row;
};
const cents = (n: number) => Math.round(n * 100) / 100;

// A book's price now, with its sale when one is running.
export function priceOf(b: Row, now = Date.now()) {
  const sale =
    b.salePrice != null &&
    (!b.saleStart || Date.parse(b.saleStart) <= now) &&
    (!b.saleEnd || Date.parse(b.saleEnd) > now);
  return cents(sale ? b.salePrice! : b.amount || 0);
}
export function owns(s: State, userId: string, bookId: string) {
  return s.rows.some(
    (r) =>
      r.kind === "order" &&
      r.student === userId &&
      r.status === "Approved" &&
      (r.ref === bookId || r.items?.includes(bookId)),
  );
}
export function findCoupon(s: State, code: unknown) {
  const c = String(code ?? "")
    .trim()
    .toUpperCase();
  if (!c) return undefined;
  return s.rows.find((r) => r.kind === "coupon" && r.code === c);
}
// How many approved orders used a coupon.
export function couponUses(s: State, id: string) {
  return s.rows.filter(
    (r) => r.kind === "order" && r.coupon === id && r.status === "Approved",
  ).length;
}
function couponFits(s: State, c: Row | undefined, currency: string) {
  check(c && c.status === "Active", "This code is not valid.", 400);
  check(
    !c.end || Date.parse(c.end) > Date.now(),
    "This code has expired.",
    400,
  );
  check(
    !c.start || Date.parse(c.start) <= Date.now(),
    "This code is not active yet.",
    400,
  );
  check(
    !c.limit || couponUses(s, c.id) < c.limit,
    "This code has been used up.",
    400,
  );
  check(
    c.mode === "Percent" || c.currency === currency,
    "This code is for another currency.",
    400,
  );
  return c;
}
// Price a cart for a buyer: published books for sale, one currency, none
// already owned, and an optional coupon.
export function quote(
  s: State,
  buyer: User | undefined,
  ids: unknown,
  code?: unknown,
): Quote {
  check(
    Array.isArray(ids) && ids.length >= 1 && ids.length <= 20,
    "Your cart is empty.",
    400,
  );
  const unique = [...new Set(ids as string[])];
  // Items taken off sale since they were added leave the cart quietly; the
  // page drops them from the browser's cart.
  const missing = unique.filter(
    (id) =>
      !/^plan-/.test(id) &&
      !s.rows.some(
        (r) =>
          (r.kind === "book" || r.kind === "course" || r.kind === "bundle") &&
          r.id === id &&
          r.status === "Published" &&
          (r.kind !== "bundle" || bundleOpen(s, r)),
      ),
  );
  check(
    missing.length < unique.length,
    "The items in your cart are no longer available.",
    409,
  );
  const lines = unique.filter((id) => !missing.includes(id)).map((id) => {
    const plan = planLine(s, id);
    if (plan) return { book: plan, amount: plan.amount! };
    // A cart holds books and paid courses; a course line enrols the buyer.
    // Bundles and learning paths enrol the buyer in each of their courses.
    const book = s.rows.find(
      (r) =>
        (r.kind === "book" || r.kind === "course" || r.kind === "bundle") &&
        r.id === id &&
        r.status === "Published",
    );
    check(
      book && (book.kind !== "bundle" || bundleOpen(s, book)),
      "An item in your cart is no longer available.",
      409,
    );
    check(
      !buyer ||
        (book.kind === "course"
          ? !enrolled(s, book.id, buyer.id)
          : book.kind === "bundle"
            ? !(book.items || []).every((c) => enrolled(s, c, buyer.id))
            : !owns(s, buyer.id, book.id)),
      book.kind === "course"
        ? "You are already enrolled in «" + book.title + "»."
        : book.kind === "bundle"
          ? "You are already enrolled in every course of «" + book.title + "»."
          : "You already own «" + book.title + "».",
      409,
    );
    return { book, amount: priceOf(book) };
  });
  // A package and one of its own books cannot be bought together, and a
  // package is pointless when the buyer already owns every book in it.
  for (const l of lines) {
    const inside = l.book.items || [];
    const twice = lines.find((x) => inside.includes(x.book.id));
    check(
      !twice,
      "«" + twice?.book.title + "» is already in «" + l.book.title + "».",
      409,
    );
    check(
      !buyer ||
        !inside.length ||
        l.book.kind === "bundle" ||
        !inside.every((id) => owns(s, buyer.id, id)),
      "You already own every book in «" + l.book.title + "».",
      409,
    );
  }
  const currency = lines[0].book.currency || "USD";
  check(
    lines.every((l) => (l.book.currency || "USD") === currency),
    "Buy books in different currencies separately.",
    400,
  );
  const subtotal = cents(lines.reduce((n, l) => n + l.amount, 0));
  let discount = 0,
    coupon: Row | undefined;
  if (String(code ?? "").trim()) {
    coupon = couponFits(s, findCoupon(s, code), currency);
    // How many times one learner (or parent) may use the code.
    check(
      !coupon.perLearner ||
        !buyer ||
        s.rows.filter(
          (r) =>
            r.kind === "order" &&
            r.coupon === coupon!.id &&
            r.student === buyer.id &&
            r.status === "Approved",
        ).length < coupon.perLearner,
      "You have already used this code.",
      400,
    );
    check(
      !coupon.min || subtotal >= coupon.min,
      "This code needs a purchase of at least " + coupon.min + " " + currency + ".",
      400,
    );
    discount = cents(
      coupon.mode === "Percent"
        ? Math.min((subtotal * (coupon.amount || 0)) / 100, coupon.cap || Infinity)
        : Math.min(subtotal, coupon.amount || 0),
    );
  }
  return {
    lines,
    currency,
    subtotal,
    discount,
    total: cents(Math.max(0, subtotal - discount)),
    coupon,
    missing,
  };
}
// Monthly live-class plans: an hourly rate (set on the pricing page) times
// the hours chosen. Same ranges as the pricing page (public/website.js).
export const PLANS = [
  { en: "Starter", ar: "البداية", min: 5, max: 8 },
  { en: "Standard", ar: "الأساسية", min: 9, max: 13 },
  { en: "Premium", ar: "المكثّفة", min: 14, max: 40 },
];
export function planRates(s: State): number[] {
  const page = s.rows.find((r) => r.kind === "publication" && r.slug === "pricing")?.page as
    | { rates?: number[] }
    | undefined;
  return Array.isArray(page?.rates) && page!.rates!.length === 3 ? page!.rates! : [12, 11, 10];
}
// A cart line for "plan-<plan>-<hours>", or undefined when it is not one.
export function planLine(s: State, id: string): Row | undefined {
  const m = /^plan-([0-2])-(\d{1,2})$/.exec(id);
  if (!m) return undefined;
  const plan = PLANS[+m[1]],
    hours = +m[2];
  check(hours >= plan.min && hours <= plan.max, "Choose the plan's hours again.", 400);
  const rate = planRates(s)[+m[1]];
  return {
    id,
    kind: "plan",
    title: plan.en + " plan · " + hours + " hours a month",
    status: "Published",
    created: "",
    updated: "",
    author: "",
    hours,
    amount: cents(rate * hours),
    currency: "USD",
    level: plan.en,
  } as Row;
}
// A pending order for what the buyer is about to pay.
export function placeOrder(s: State, buyer: User, q: Quote, referral?: string, child?: string) {
  check(
    buyer.role === "student" || buyer.role === "parent",
    "Sign in with a learner or parent account to buy.",
    403,
  );
  // A parent buys for one of their linked children.
  const learner = buyer.role === "parent" && child ? children(s, buyer.id).find((k) => k.id === child) : undefined;
  check(buyer.role !== "parent" || !child || learner, "Choose one of your children", 400);
  const order = record(
    "order",
    q.lines
      .map((l) => l.book.title)
      .join(" · ")
      .slice(0, 160),
    "Pending",
    buyer.id,
    {
      student: learner?.id || buyer.id,
      ref: q.lines[0].book.id,
      // A package brings its books with it.
      items: [
        ...new Set(
          q.lines.flatMap((l) => [l.book.id, ...(l.book.items || [])]),
        ),
      ],
      amount: q.total,
      currency: q.currency,
      discount: q.discount || undefined,
      coupon: q.coupon?.id,
      mode: "Store",
      // Each line's price, to share sales with teachers after a discount.
      lines: q.lines.map((l) => ({ id: l.book.id, amount: l.amount })),
      affiliate: referralFor(s, referral, q),
    },
  );
  s.rows.unshift(order);
  return order;
}
// Approve an order once: the books open in the buyer's library, bundled
// courses enrol the buyer, and the buyer is told. Returns false when the
// order was already approved.
export function fulfil(s: State, order: Row, via: string) {
  check(order.kind === "order", "Unknown order", 404);
  if (order.status === "Approved") return false;
  check(
    order.status === "Pending",
    "This order was closed and cannot be paid.",
    409,
  );
  const now = new Date().toISOString();
  Object.assign(order, {
    status: "Approved",
    updated: now,
    paidVia: via,
    paidAt: now,
  });
  const items = order.items?.length ? order.items : [order.ref!];
  for (const id of items) {
    // A live-class plan becomes a month's subscription with its hours; the
    // administration schedules the classes.
    const plan = /^plan-/.test(id) ? planLine(s, id) : undefined;
    if (plan) {
      const end = new Date(Date.now() + 30 * 864e5).toISOString();
      s.rows.unshift(
        record("subscription", plan.title, "Active", order.author, {
          student: order.student,
          hours: plan.hours,
          end,
          mode: "Classes",
          body: "Paid online · order " + order.id.slice(0, 8),
        }),
      );
      for (const admin of s.users.filter((u) => u.role === "admin" && u.enabled))
        s.rows.unshift(
          record("notice", "New live-class plan · " + plan.title, "Unread", order.author, {
            ref: admin.id,
            body: (s.users.find((u) => u.id === order.student)?.name || "") + " · schedule the classes",
          }),
        );
      continue;
    }
    const bought = s.rows.find(
      (r) => r.kind === "course" && r.id === id && r.status === "Published",
    );
    if (bought && !enrolled(s, bought.id, order.student))
      s.rows.unshift(
        record("enrollment", bought.title, "Active", order.author, {
          course: bought.id,
          student: order.student,
        }),
      );
    const book = s.rows.find((r) => r.kind === "book" && r.id === id);
    const course = book?.bundle
      ? s.rows.find(
          (r) =>
            r.kind === "course" &&
            r.id === book.bundle &&
            r.status === "Published",
        )
      : undefined;
    if (course && !enrolled(s, course.id, order.student))
      s.rows.unshift(
        record("enrollment", course.title, "Active", order.author, {
          course: course.id,
          student: order.student,
        }),
      );
  }
  shareSale(s, order);
  s.rows.unshift(
    record(
      "notice",
      "Your order is ready · " + order.title,
      "Unread",
      order.author,
      {
        ref: order.student,
        body: "Books are in My library; courses are in My learning.",
      },
    ),
  );
  return true;
}
// Close a pending order whose payment failed.
export function fail(order: Row) {
  if (order.status !== "Pending") return false;
  Object.assign(order, {
    status: "Rejected",
    updated: new Date().toISOString(),
  });
  return true;
}

// ——— Administrator editing ———
export function cleanBookStore(p: any, attachImage: (id: unknown) => string) {
  const previews = (Array.isArray(p.previews) ? p.previews : [])
    .slice(0, 8)
    .map(attachImage);
  return {
    titleAr: str(p.titleAr, 160),
    bookSeries: str(p.bookSeries, 120),
    part: str(p.part, 120),
    ageGroup: p.ageGroup
      ? ageGroups.includes(p.ageGroup)
        ? p.ageGroup
        : ""
      : "",
    cover: p.cover ? attachImage(p.cover) : "",
    previews,
    currency: currencies.includes(p.currency) ? p.currency : "USD",
  };
}
export function cleanCoupon(p: any) {
  const code = String(p.code ?? "")
    .trim()
    .toUpperCase();
  check(
    /^[A-Z0-9_-]{3,30}$/.test(code),
    "Use 3 to 30 letters, digits, - or _ for the code.",
    400,
  );
  const mode = p.mode === "Amount" ? "Amount" : "Percent";
  const amount = Number(p.amount);
  check(
    Number.isFinite(amount) &&
      amount > 0 &&
      (mode === "Percent" ? amount <= 100 : amount <= 100000),
    mode === "Percent"
      ? "Use a percentage from 1 to 100."
      : "Enter the discount amount.",
    400,
  );
  const limit =
    p.limit == null || p.limit === "" ? 0 : Math.round(Number(p.limit));
  check(
    Number.isFinite(limit) && limit >= 0 && limit <= 100000,
    "Check the usage limit.",
    400,
  );
  let end: string | undefined, start: string | undefined;
  if (p.end) {
    const d = new Date(String(p.end));
    check(Number.isFinite(d.valueOf()), "Check the end date.", 400);
    end = d.toISOString();
  }
  if (p.start) {
    const d = new Date(String(p.start));
    check(Number.isFinite(d.valueOf()), "Check the start date.", 400);
    start = d.toISOString();
  }
  check(!start || !end || start < end, "The coupon must start before it ends.", 400);
  // Optional limits: the most a percentage takes off, and the least a cart
  // must cost for the code to apply.
  const cap = p.cap == null || p.cap === "" ? 0 : Number(p.cap);
  const perLearner =
    p.perLearner == null || p.perLearner === "" ? 0 : Math.round(Number(p.perLearner));
  check(
    Number.isFinite(perLearner) && perLearner >= 0 && perLearner <= 1000,
    "Check the uses per learner.",
    400,
  );
  const min = p.min == null || p.min === "" ? 0 : Number(p.min);
  check(Number.isFinite(cap) && cap >= 0 && cap <= 100000, "Check the maximum discount.", 400);
  check(Number.isFinite(min) && min >= 0 && min <= 100000, "Check the minimum purchase.", 400);
  return {
    body: String(p.body ?? "").trim().slice(0, 300) || undefined,
    start,
    cap: mode === "Percent" && cap ? cap : undefined,
    perLearner: perLearner || undefined,
    min: min || undefined,
    code,
    mode,
    amount,
    currency:
      mode === "Amount"
        ? currencies.includes(p.currency)
          ? p.currency
          : "USD"
        : undefined,
    limit: limit || undefined,
    end,
    status: p.status === "Disabled" ? "Disabled" : "Active",
  };
}

// The referral code to credit on an order: an enabled link whose course, if
// it names one, is in the cart.
export function referralFor(s: State, code: unknown, q: Quote) {
  const c = String(code ?? "")
    .trim()
    .toUpperCase();
  if (!c || !q.total) return undefined;
  const link = s.rows.find(
    (r) => r.kind === "affiliate" && r.code === c && r.status === "Enabled",
  );
  if (!link) return undefined;
  const ids = q.lines.flatMap((l) => [l.book.id, ...(l.book.items || [])]);
  return !link.course || ids.includes(link.course) ? link.code : undefined;
}
// After payment: each course's main teacher earns their share of what was
// paid for it (a bundle's price is split by its courses' prices), and the
// referring affiliate earns their commission. Amounts keep the order's
// currency and are rounded to cents.
function shareSale(s: State, order: Row) {
  const lines = order.lines || [];
  const listed = lines.reduce((n, l) => n + l.amount, 0);
  const paid = order.amount || 0;
  const factor = listed ? paid / listed : 0;
  const currency = order.currency || "USD";
  const credit = (course: Row, amount: number) => {
    const share = course.share || 0;
    if (!course.teacher || !share || amount <= 0) return;
    s.rows.unshift(
      record("earning", course.title, "Available", order.author, {
        ref: order.id,
        course: course.id,
        teacher: course.teacher,
        amount: cents((amount * share) / 100),
        amountShare: share,
        currency,
        student: order.student,
      }),
    );
  };
  for (const line of lines) {
    const item = s.rows.find((r) => r.id === line.id);
    if (!item) continue;
    const value = line.amount * factor;
    if (item.kind === "course") credit(item, value);
    if (item.kind === "bundle") {
      const courses = (item.items || [])
        .map((id) => s.rows.find((r) => r.kind === "course" && r.id === id))
        .filter(Boolean) as Row[];
      const total = courses.reduce((n, c) => n + priceOf(c), 0);
      for (const c of courses)
        credit(
          c,
          total ? (value * priceOf(c)) / total : value / courses.length,
        );
    }
  }
  const link = order.affiliate
    ? s.rows.find((r) => r.kind === "affiliate" && r.code === order.affiliate)
    : undefined;
  if (link && paid > 0) {
    link.conversions = (link.conversions || 0) + 1;
    link.updated = new Date().toISOString();
    s.rows.unshift(
      record("commission", link.title, "Pending", order.author, {
        ref: order.id,
        link: link.id,
        amount: cents((paid * (link.rate || 0)) / 100),
        amountShare: link.rate,
        currency,
        student: order.student,
      }),
    );
  }
}
