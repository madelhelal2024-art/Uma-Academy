// Store pages: filters, cart (kept in this browser), checkout and order
// status. Prices and totals always come from the server.
(() => {
  const $ = (s, el = document) => el.querySelector(s),
    $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const ar = document.documentElement.lang === "ar",
    t = (en, arabic) => (ar ? arabic : en),
    base = ar ? "/ar" : "";
  const KEY = "ala-cart";
  const cart = () => {
    try {
      const v = JSON.parse(localStorage.getItem(KEY) || "[]");
      return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
    } catch {
      return [];
    }
  };
  const keep = (ids) => {
    localStorage.setItem(KEY, JSON.stringify([...new Set(ids)].slice(0, 20)));
    count();
  };
  const count = () =>
    $$("[data-cart-count]").forEach((el) => (el.textContent = cart().length));
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
  const call = async (body) => {
    const res = await fetch("/api/store", {
      method: "POST",
      headers: { "content-type": "application/json", "X-Academy": "1" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const e = new Error(
        data.error || t("Please try again.", "حاول مرة أخرى."),
      );
      e.status = res.status;
      throw e;
    }
    return data;
  };
  const money = (n, c) =>
    (Number(n) % 1 ? Number(n).toFixed(2) : Number(n)) + " " + c;
  count();

  // The full screen button says what it does now.
  document.querySelectorAll("[data-full]").forEach((b) => {
    const label = b.textContent;
    document.addEventListener("fullscreenchange", () => {
      b.textContent = document.fullscreenElement ? t("Exit full screen", "خروج من ملء الشاشة") : label;
    });
  });
  // Reader: mark a lesson complete (or not), and read it full screen.
  document.addEventListener("click", async (e) => {
    const full = e.target.closest("[data-full]");
    if (full) {
      // The whole reader goes full screen: the book with its index and the
      // switch between the books; pressed again, it leaves full screen.
      if (document.fullscreenElement) document.exitFullscreen();
      else {
        const box = $(".rx-main") || $(".reader-frame");
        if (box && box.requestFullscreen) box.requestFullscreen();
      }
      return;
    }
    const b = e.target.closest("[data-read-done]");
    if (!b) return;
    b.disabled = true;
    try {
      const res = await fetch("/api/academy", {
        method: "POST",
        headers: { "content-type": "application/json", "X-Academy": "1" },
        body: JSON.stringify({
          action: "readDone",
          id: b.dataset.readDone,
          done: !b.dataset.done,
        }),
      });
      if (!res.ok) throw new Error();
      location.reload();
    } catch {
      b.disabled = false;
      alert(t("Please try again.", "حاول مرة أخرى."));
    }
  });

  // Add to cart
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-add]");
    if (!b) return;
    keep([...cart(), b.dataset.add]);
    // "Enrol now" goes straight to checkout.
    if (b.hasAttribute("data-checkout")) {
      location.href = base + "/library/cart";
      return;
    }
    b.outerHTML =
      '<a class="btn in-cart" href="' +
      base +
      '/library/cart">' +
      t("In your cart · Checkout", "في السلة · إتمام الشراء") +
      "</a>";
  });
  for (const id of cart())
    $$('[data-add="' + CSS.escape(id) + '"]').forEach(
      (b) =>
        (b.outerHTML =
          '<a class="btn in-cart" href="' +
          base +
          '/library/cart">' +
          t("In your cart · Checkout", "في السلة · إتمام الشراء") +
          "</a>"),
    );

  // Join a free course (signed-in learners)
  const academy = async (body) => {
    const res = await fetch("/api/academy", {
      method: "POST",
      headers: { "content-type": "application/json", "X-Academy": "1" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok)
      throw new Error(data.error || t("Please try again.", "حاول مرة أخرى."));
    return data;
  };
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("[data-join]");
    if (!b) return;
    const error = $("#join-error");
    b.disabled = true;
    try {
      await academy(
        b.dataset.kind === "bundle"
          ? { action: "joinBundle", bundle: b.dataset.join }
          : { action: "joinCourse", course: b.dataset.join },
      );
      location.assign("/lms");
    } catch (x) {
      b.disabled = false;
      if (error) {
        error.hidden = false;
        error.textContent = x.message;
      }
    }
  });

  // Sign up from the website
  const signup = $("#signup-account");
  if (signup)
    signup.addEventListener("submit", async (e) => {
      e.preventDefault();
      const f = new FormData(signup),
        error = $("#signup-error"),
        button = $("button", signup);
      error.hidden = true;
      button.disabled = true;
      try {
        await academy({
          action: "signup",
          role: f.get("role"),
          name: f.get("name"),
          email: f.get("email"),
          password: f.get("password"),
          course: signup.dataset.course || "",
        });
        location.assign("/lms");
      } catch (x) {
        button.disabled = false;
        error.hidden = false;
        const known = {
          "Email already registered": "هذا البريد مسجّل بالفعل. سجّل الدخول.",
          "At least 12 characters required": "كلمة المرور 12 حرفًا على الأقل.",
          "Invalid email": "تحقق من البريد الإلكتروني.",
        };
        error.textContent = (ar && known[x.message]) || x.message;
      }
    });

  // Catalogue filters
  const catalogue = $('[data-store="catalogue"]');
  if (catalogue) {
    const apply = () => {
      const q = ($("#store-search")?.value || "").trim().toLowerCase(),
        age = $("#store-age")?.value,
        format = $("#store-format")?.value,
        level = $("#store-level")?.value,
        series = $("#store-series")?.value,
        part = $("#store-part")?.value;
      let shown = 0;
      for (const card of $$(".book-card", catalogue)) {
        const ok =
          (!q || card.dataset.text.includes(q)) &&
          (!format || !card.dataset.format || card.dataset.format === format) &&
          (!age || card.dataset.age === age) &&
          (!level || card.dataset.level === level) &&
          (!series || card.dataset.series === series) &&
          (!part || card.dataset.part === part);
        card.hidden = !ok;
        shown += ok ? 1 : 0;
      }
      const empty = $("#store-empty");
      if (empty)
        empty.hidden = shown > 0 || !$$(".book-card", catalogue).length;
    };
    $$("input,select", catalogue).forEach((el) =>
      el.addEventListener("input", apply),
    );
    // A search in the address (/library?q=…) is applied at once.
    const asked = new URLSearchParams(location.search).get("q");
    const searchBox = $("#store-search");
    if (asked && searchBox) {
      searchBox.value = asked.slice(0, 100);
      apply();
    }
    // The header's Categories menu opens the catalogue on one category.
    const category = new URLSearchParams(location.search).get("category");
    const pickCat = document.querySelector("#store-series");
    if (category && pickCat) {
      pickCat.value = category;
      apply();
    }
  }

  // Product pages: a larger view of each preview page
  const viewer = $("#page-view");
  if (viewer) {
    $$(".page-thumb").forEach((b) =>
      b.addEventListener("click", () => {
        const small = $("img", b),
          big = $("img", viewer) || viewer.appendChild(new Image());
        big.src = small.src;
        big.alt = small.alt;
        viewer.showModal();
      }),
    );
    $(".close", viewer).addEventListener("click", () => viewer.close());
    viewer.addEventListener(
      "click",
      (e) => e.target === viewer && viewer.close(),
    );
  }

  // Cart and checkout
  const cartRoot = $('[data-store="cart"]');
  if (cartRoot) {
    const form = $("#checkout"),
      lines = $("#cart-lines"),
      totals = $("#totals"),
      error = $("#checkout-error");
    let code = "";
    const show = (msg) => {
      error.hidden = !msg;
      error.innerHTML = msg;
    };
    const render = async () => {
      const ids = cart();
      show("");
      if (!ids.length) {
        form.hidden = true;
        lines.innerHTML =
          "<p>" +
          t("Your cart is empty.", "السلة فارغة.") +
          ' <a href="' +
          base +
          '/library">' +
          t("Browse the books", "تصفح الكتب") +
          '</a> · <a href="' +
          base +
          '/courses">' +
          t("Browse the courses", "تصفح الدورات") +
          "</a></p>";
        return;
      }
      try {
        const q = await call({ action: "quote", items: ids, code });
        // Items no longer on sale leave the cart.
        if (q.missing && q.missing.length)
          keep(ids.filter((x) => !q.missing.includes(x)));
        lines.innerHTML =
          '<ul class="cart-list">' +
          q.lines
            .map(
              (l) =>
                "<li><span>" +
                esc(l.title) +
                "</span><b>" +
                '<bdi dir="ltr">' +
                esc(money(l.amount, q.currency)) +
                "</bdi>" +
                '</b><button type="button" class="remove" data-remove="' +
                esc(l.id) +
                '">' +
                t("Remove", "حذف") +
                "</button></li>",
            )
            .join("") +
          "</ul>";
        totals.innerHTML =
          "<p>" +
          t("Subtotal", "المجموع") +
          ": " +
          '<bdi dir="ltr">' +
          esc(money(q.subtotal, q.currency)) +
          "</bdi>" +
          "</p>" +
          (q.discount
            ? "<p>" +
              t("Discount", "الخصم") +
              " (" +
              esc(q.code) +
              "): −" +
              '<bdi dir="ltr">' +
              esc(money(q.discount, q.currency)) +
              "</bdi>" +
              "</p>"
            : "") +
          '<p class="total">' +
          t("Total", "الإجمالي") +
          ": " +
          '<bdi dir="ltr">' +
          esc(money(q.total, q.currency)) +
          "</bdi>" +
          "</p>";
        form.hidden = false;
      } catch (e) {
        if (e.status === 409 && /no longer available/.test(e.message)) keep([]);
        if (code) {
          // A refused code: show why and price without it.
          code = "";
          $('[name="code"]', form).value = "";
          await render();
          show(esc(e.message));
          return;
        }
        form.hidden = true;
        lines.innerHTML =
          '<p role="alert">' +
          esc(e.message) +
          '</p><p><button type="button" id="clear-cart">' +
          t("Empty the cart", "تفريغ السلة") +
          "</button></p>";
      }
    };
    lines.addEventListener("click", (e) => {
      const r = e.target.closest("[data-remove]");
      if (r) {
        keep(cart().filter((x) => x !== r.dataset.remove));
        render();
      }
      if (e.target.id === "clear-cart") {
        keep([]);
        render();
      }
    });
    $("#apply-code").addEventListener("click", () => {
      code = $('[name="code"]', form).value.trim();
      render();
    });
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      const pay = $("#pay");
      pay.disabled = true;
      show("");
      try {
        const r = await call({
          action: "checkout",
          items: cart(),
          code,
          name: $('[name="name"]', form)?.value,
          email: $('[name="email"]', form)?.value,
          method: $('[name="method"]:checked', form)?.value || "card",
          child: $('[name="child"]', form)?.value || undefined,
        });
        keep([]);
        if (r.url) location.assign(r.url);
        else
          location.assign(
            base + "/library/order/" + r.order + (r.manual ? "?manual=1" : ""),
          );
      } catch (err) {
        pay.disabled = false;
        show(
          esc(err.message) +
            (err.status === 409 && /account/i.test(err.message)
              ? ' <a href="/login?next=' +
                base +
                '/library/cart">' +
                t("Sign in", "تسجيل الدخول") +
                "</a>"
              : ""),
        );
      }
    });
    render();
  }

  // Order status after payment
  const orderRoot = $('[data-store="order"]');
  if (orderRoot) {
    const status = $("#order-status"),
      open = $("#open-library");
    const manual = location.search.includes("manual=1");
    let tries = 0;
    const check = async () => {
      try {
        const r = await call({
          action: "status",
          order: orderRoot.dataset.order,
        });
        if (r.status === "Approved") {
          status.textContent = t(
            "Payment confirmed. What you bought is open in your account.",
            "تم تأكيد الدفع، وما اشتريته مفتوح الآن في حسابك.",
          );
          open.hidden = false;
          return;
        }
        if (r.status === "Rejected" || r.status === "Revoked") {
          status.textContent = t(
            "The payment was not completed. You can try again from the store.",
            "لم يكتمل الدفع. يمكنك المحاولة مرة أخرى من المتجر.",
          );
          return;
        }
        // Back from PayPal without paying, or the capture failed.
        if (/[?&](cancelled|failed)=1/.test(location.search)) {
          status.textContent = location.search.includes("failed=1")
            ? t(
                "The payment could not be completed and nothing was charged. You can try again from your cart.",
                "تعذّر إتمام الدفع ولم يُخصم أي مبلغ. يمكنك المحاولة مرة أخرى من السلة.",
              )
            : t(
                "You left the payment page before paying. Your cart is still there when you want to finish.",
                "خرجت من صفحة الدفع قبل الإتمام. سلتك محفوظة متى أردت المتابعة.",
              );
          open.hidden = false;
          open.href = "/library/cart";
          open.textContent = t("Back to the cart", "العودة إلى السلة");
          return;
        }
        status.textContent = manual
          ? t(
              "Your order is recorded. The academy will contact you to confirm the payment, then it opens in your account.",
              "تم تسجيل طلبك، وستتواصل معك الأكاديمية لتأكيد الدفع ثم يُفتح في حسابك.",
            )
          : t(
              "Waiting for the payment confirmation…",
              "في انتظار تأكيد الدفع…",
            );
        if (!manual && ++tries < 40) setTimeout(check, 3000);
      } catch (e) {
        status.textContent =
          e.status === 401
            ? t("Sign in to see this order.", "سجّل الدخول لرؤية هذا الطلب.")
            : e.message;
      }
    };
    check();
  }
})();

// Reader drawer: hidden by default, opens from the start edge or the menu
// button, closes on leaving it, Escape or ×; the pin keeps it open.
(() => {
  const rx = document.querySelector("[data-reader]");
  if (!rx) return;
  const drawer = rx.querySelector(".rx-drawer");
  const menu = rx.querySelector("[data-drawer-open]");
  const pin = rx.querySelector("[data-drawer-pin]");
  const frame = rx.querySelector(".reader-frame iframe");
  let timer = 0;
  const key = "ala-reader-pin";
  const set = (open) => {
    rx.classList.toggle("open", open);
    if (menu) menu.setAttribute("aria-expanded", String(open || rx.classList.contains("pinned")));
  };
  const pinned = (on) => {
    rx.classList.toggle("pinned", on);
    if (pin) pin.setAttribute("aria-pressed", String(on));
    try {
      localStorage.setItem(key, on ? "1" : "");
    } catch {}
  };
  try {
    if (localStorage.getItem(key) && innerWidth > 1000) pinned(true);
  } catch {}
  rx.querySelector("[data-drawer-edge]")?.addEventListener("mouseenter", () => set(true));
  drawer.addEventListener("mouseenter", () => clearTimeout(timer));
  drawer.addEventListener("mouseleave", () => {
    timer = setTimeout(() => set(false), 350);
  });
  menu?.addEventListener("click", () => {
    if (rx.classList.contains("pinned")) pinned(false);
    set(!rx.classList.contains("open"));
  });
  pin?.addEventListener("click", () => {
    pinned(!rx.classList.contains("pinned"));
    set(false);
  });
  rx.querySelector("[data-drawer-close]")?.addEventListener("click", () => {
    pinned(false);
    set(false);
  });
  addEventListener("keydown", (e) => {
    if (e.key === "Escape") set(false);
  });
  // The lesson sends its contents; the drawer lists them and moves the
  // lesson to a section. Only the lesson frame's own messages count.
  const index = rx.querySelector(".rx-index");
  addEventListener("message", (e) => {
    if (!frame || e.source !== frame.contentWindow) return;
    const d = e.data || {};
    if (d.type !== "ala-lesson" || !Array.isArray(d.sections) || !index) return;
    const ol = index.querySelector("ol");
    ol.textContent = "";
    d.sections.slice(0, 60).forEach((label, i) => {
      const li = document.createElement("li");
      if (i === d.current) li.className = "here";
      const b = document.createElement("button");
      b.type = "button";
      b.className = "rx-link";
      b.textContent = String(label).slice(0, 80);
      b.addEventListener("click", () => {
        frame.contentWindow.postMessage({ type: "ala-go", index: i }, "*");
        if (!rx.classList.contains("pinned")) set(false);
      });
      li.append(b);
      ol.append(li);
    });
    index.hidden = false;
    // The same list drops down at the side; the lesson then hides its own
    // row of sections.
    const toc = rx.querySelector("[data-toc]");
    if (toc) {
      const list = toc.querySelector(".rx-toc-list"),
        btn = toc.querySelector(".rx-toc-btn");
      list.textContent = "";
      // In Arabic, the usual section names in Arabic.
      const name = (t) => {
        t = String(t).slice(0, 80);
        if (document.documentElement.lang !== "ar") return t;
        const words = { Introduction: "مقدمة السورة", Review: "مراجعة", "Final quiz": "الاختبار النهائي", "How to use": "طريقة الاستخدام", "How to read": "طريقة القراءة", "Grammar review": "مراجعة النحو", "Answer key": "مفتاح الإجابات", "Final assessment": "التقييم النهائي", "Integrated practice": "تدريب شامل" };
        const v = t.match(/^Verse (\d+)$/);
        return v ? "الآية " + Number(v[1]).toLocaleString("ar-EG") : words[t] || t;
      };
      d.sections.slice(0, 60).forEach((label, i) => {
        const li = document.createElement("li");
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = name(label);
        if (i === d.current) b.setAttribute("aria-current", "true");
        b.addEventListener("click", () => {
          frame.contentWindow.postMessage({ type: "ala-go", index: i }, "*");
          list.hidden = true;
          btn.setAttribute("aria-expanded", "false");
        });
        li.append(b);
        list.append(li);
      });
      toc.querySelector("[data-toc-now]").textContent = name(d.sections[d.current] || "");
      if (toc.hidden) {
        toc.hidden = false;
        btn.addEventListener("click", () => {
          list.hidden = !list.hidden;
          btn.setAttribute("aria-expanded", String(!list.hidden));
          if (!list.hidden) list.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest" });
        });
        document.addEventListener("click", (ev) => {
          if (!toc.contains(ev.target)) {
            list.hidden = true;
            btn.setAttribute("aria-expanded", "false");
          }
        });
        addEventListener("keydown", (ev) => {
          if (ev.key === "Escape") {
            list.hidden = true;
            btn.setAttribute("aria-expanded", "false");
          }
        });
      }
      frame.contentWindow.postMessage({ type: "ala-host" }, "*");
    }
  });
  // In full screen, another book of the surah opens in place, so the
  // reader stays full screen (a new page would leave it).
  rx.querySelector(".rx-kinds")?.addEventListener("click", (e) => {
    const a = e.target.closest("a[data-file]");
    if (!a || !frame || !document.fullscreenElement) return;
    e.preventDefault();
    const here = rx.querySelector(".rx-kinds .here");
    if (here) {
      const link = document.createElement("a");
      link.href = location.pathname;
      link.dataset.file = frame.getAttribute("src");
      link.dataset.id = rx.dataset.lesson || "";
      link.textContent = here.textContent;
      here.replaceWith(link);
    }
    const now = document.createElement("span");
    now.className = "here";
    now.setAttribute("aria-current", "page");
    now.textContent = a.textContent;
    const file = a.dataset.file,
      id = a.dataset.id;
    a.replaceWith(now);
    if (id && rx.dataset.lesson) rx.dataset.lesson = id;
    rx.querySelectorAll("[data-read-done]").forEach((b) => (b.hidden = true));
    history.replaceState(null, "", a.getAttribute("href"));
    frame.src = file;
  });
  // The lesson may have sent its contents before this page listened: ask.
  if (frame) {
    const hello = () => frame.contentWindow?.postMessage({ type: "ala-hello" }, "*");
    frame.addEventListener("load", hello);
    hello();
  }
})();

// A lesson's exercise results (sent by the lesson inside the reader) are
// kept for the learner, their teacher and their parent.
(() => {
  const rx = document.querySelector("[data-reader][data-lesson]");
  const frame = document.querySelector(".reader-frame iframe");
  if (!rx || !frame) return;
  window.addEventListener("message", (e) => {
    const d = e.data;
    if (e.source !== frame.contentWindow || !d || d.ala !== "score") return;
    if (!(d.of > 0) || !(d.got >= 0) || d.got > d.of || typeof d.part !== "string") return;
    fetch("/api/academy", {
      method: "POST",
      headers: { "content-type": "application/json", "X-Academy": "1" },
      body: JSON.stringify({ action: "readScore", id: rx.dataset.lesson, part: d.part.slice(0, 20), got: d.got, of: d.of }),
    }).catch(() => {});
  });
})();

// Book view: the lesson's printed pages, drawn one under another with
// PDF.js (served from this site), sharp on every screen and phone.
(async () => {
  const box = document.querySelector(".book-pages[data-pdf]");
  if (!box) return;
  const ar = document.documentElement.lang === "ar";
  const fail = () => {
    if (box.dataset.remember) {
      box.innerHTML = '<p class="book-wait">' + (ar ? "تعذّر عرض الكتاب الآن، حاول مرة أخرى." : "The book could not be shown now; please try again.") + "</p>";
      return;
    }
    box.innerHTML =
      '<p class="book-wait">' +
      (ar ? "تعذّر عرض الصفحات هنا. " : "The pages could not be shown here. ") +
      '<a class="btn secondary" href="' +
      box.dataset.pdf +
      '" target="_blank" rel="noopener">' +
      (ar ? "افتح ملف PDF" : "Open the PDF") +
      "</a></p>";
  };
  try {
    // A single book's reader: the page reached is remembered on this device,
    // with zoom, night reading and "go to page"; no download offered.
    const key = box.dataset.remember ? "ala-book-page:" + box.dataset.remember : "";
    let want = 0;
    try {
      want = key ? Number(localStorage.getItem(key)) || 0 : 0;
    } catch {}
    var reader = (total) => {
      if (!key) return;
      const count = document.querySelector("[data-page-count]");
      if (count) count.textContent = (ar ? "من " : "of ") + total;
      const go = document.querySelector("[data-goto-page]");
      if (go) {
        go.max = total;
        go.addEventListener("change", () => {
          const f = box.querySelector('[data-page="' + go.value + '"]');
          if (f) f.scrollIntoView({ behavior: "smooth", block: "start" });
        });
      }
      const seen = new IntersectionObserver(
        (list) => {
          for (const e of list)
            if (e.isIntersecting) {
              try {
                localStorage.setItem(key, e.target.dataset.page);
              } catch {}
              if (go) go.value = e.target.dataset.page;
            }
        },
        { threshold: 0.5 },
      );
      new MutationObserver(() => box.querySelectorAll(".book-page:not([data-seen])").forEach((f) => (f.dataset.seen = "1"), seen.observe(f))).observe(box, { childList: true });
      box.querySelectorAll(".book-page").forEach((f) => seen.observe(f));
      let zoom = 1;
      document.querySelectorAll("[data-zoom]").forEach((b) =>
        b.addEventListener("click", () => {
          zoom = Math.max(0.6, Math.min(2, zoom + Number(b.dataset.zoom) * 0.15));
          box.style.setProperty("--book-zoom", zoom);
        }),
      );
      const night = document.querySelector("[data-night]");
      if (night)
        night.addEventListener("click", () => {
          const on = !box.classList.contains("night");
          box.classList.toggle("night", on);
          night.setAttribute("aria-pressed", on);
        });
      box.addEventListener("contextmenu", (e) => e.target.tagName === "CANVAS" && e.preventDefault());
    };
    const pdfjs = await import("/pdfjs/pdf.min.mjs");
    pdfjs.GlobalWorkerOptions.workerSrc = "/pdfjs/pdf.worker.min.mjs";
    const doc = await pdfjs.getDocument({ url: box.dataset.pdf, isEvalSupported: false }).promise;
    box.textContent = "";
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    for (let n = 1; n <= doc.numPages; n++) {
      const page = await doc.getPage(n);
      const width = Math.min(box.clientWidth || 900, 1000);
      const base = page.getViewport({ scale: 1 });
      const view = page.getViewport({ scale: (width / base.width) * ratio });
      const canvas = document.createElement("canvas");
      canvas.width = view.width;
      canvas.height = view.height;
      canvas.setAttribute("aria-label", (ar ? "صفحة " : "Page ") + n);
      const figure = document.createElement("figure");
      figure.className = "book-page";
      const cap = document.createElement("figcaption");
      cap.textContent = n + " / " + doc.numPages;
      figure.append(canvas, cap);
      figure.dataset.page = n;
      box.append(figure);
      await page.render({ canvasContext: canvas.getContext("2d"), viewport: view }).promise;
      if (n === 1) reader(doc.numPages);
      if (n === want) figure.scrollIntoView({ block: "start" });
    }
  } catch (e) {
    fail();
  }
})();
