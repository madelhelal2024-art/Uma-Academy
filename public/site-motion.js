// The website's four movements, matching the learner's (ui/LearnerMotion.tsx):
// an article is followed word by word, a mistake is written then corrected, a
// plan's price rolls to its new value, and a sent request draws its tick.
// Each plays once and on request only; with "reduce motion" on, the pages
// show the final state.
(() => {
  const ar = document.documentElement.lang === "ar",
    t = (en, arabic) => (ar ? arabic : en),
    calm = matchMedia("(prefers-reduced-motion: reduce)");
  const button = (label, act) => {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.onclick = act;
    return b;
  };

  // Corrections: written in the editor as <del>…</del> <ins>…</ins>.
  if (!calm.matches && "IntersectionObserver" in window) {
    const play = (p) => {
      p.classList.remove("correcting");
      void p.offsetWidth;
      p.classList.add("correcting");
    };
    const seen = new IntersectionObserver(
      (list) =>
        list.forEach((e) => {
          if (!e.isIntersecting) return;
          seen.unobserve(e.target);
          play(e.target);
        }),
      { threshold: 0.8 },
    );
    document.querySelectorAll("main .added.rich del + ins").forEach((ins) => {
      const p = ins.parentElement;
      if (p.querySelector(":scope > .correct-again")) return;
      const again = button(t("Show the correction again", "أعد عرض التصحيح"), () => play(p));
      again.className = "correct-again";
      p.append(again);
      seen.observe(p);
    });
  }

  // Reading an article along. The same rules as lib/reading.ts: whole words,
  // the text itself untouched, and never a verse between ﴿ and ﴾ or a quotation.
  const parts = [...document.querySelectorAll("main .article-intro ~ .added:is(.article, .rich)")];
  if (parts.length && typeof Highlight === "function" && CSS.highlights) {
    const words = [];
    for (const part of parts) {
      const blocks = new Map(),
        walk = document.createTreeWalker(part, NodeFilter.SHOW_TEXT);
      for (let n; (n = walk.nextNode()); ) {
        const at = n.parentElement;
        if (at.closest("del, ins, pre, code, blockquote, button")) continue;
        const block = at.closest("p, li, h2, h3, h4, td, th, div");
        blocks.set(block, [...(blocks.get(block) || []), n]);
      }
      for (const nodes of blocks.values()) {
        const all = nodes.map((n) => n.data).join(""),
          verses = [...all.matchAll(/﴿[^﴾]*﴾?/g)].map((m) => [m.index, m.index + m[0].length]);
        const place = (at, end) => {
          let i = 0;
          while (i < nodes.length - 1 && (end ? at > nodes[i].length : at >= nodes[i].length)) at -= nodes[i++].length;
          return [nodes[i], at];
        };
        for (const m of all.matchAll(/\S+/g)) {
          const w = m[0],
            from = m.index,
            to = from + w.length;
          if (!/[\p{L}\p{N}]/u.test(w) || verses.some(([a, b]) => from < b && to > a)) continue;
          const range = document.createRange();
          range.setStart(...place(from, false));
          range.setEnd(...place(to, true));
          const rest = /[.!?؟:]$/.test(w) ? 450 : /[،,؛;]$/.test(w) ? 220 : 0;
          words.push({ range, time: 260 + w.replace(/[^\p{L}\p{N}]/gu, "").length * 75 + rest });
        }
      }
    }
    if (words.length > 2) {
      let at = 0,
        timer = 0,
        on = false;
      const bar = document.createElement("div");
      bar.className = "read-bar";
      bar.setAttribute("role", "group");
      bar.setAttribute("aria-label", t("Read with me", "اقرأ معي"));
      const label = document.createElement("label"),
        speed = document.createElement("select");
      for (const [name, pace] of [[t("Slow", "بطيئة"), 1.7], [t("Normal", "عادية"), 1], [t("Fast", "سريعة"), 0.6]]) speed.add(new Option(name, pace));
      speed.value = "1";
      label.append(t("Speed", "السرعة"), speed);
      const draw = () => {
        go.textContent = on ? t("Pause", "إيقاف مؤقت") : at ? t("Go on reading", "أكمل القراءة") : t("Read with me", "اقرأ معي");
        first.hidden = !on && !at;
      };
      const stop = (restart) => {
        clearTimeout(timer);
        on = false;
        if (restart) {
          at = 0;
          CSS.highlights.delete("read-along");
        }
        draw();
      };
      const step = () => {
        const w = words[at];
        if (!w) return stop(true);
        CSS.highlights.set("read-along", new Highlight(w.range));
        const r = w.range.getBoundingClientRect();
        if (r.top < innerHeight * 0.18 || r.bottom > innerHeight * 0.72)
          scrollBy({ top: r.top - innerHeight * 0.35, behavior: calm.matches ? "auto" : "smooth" });
        timer = setTimeout(() => {
          at++;
          step();
        }, w.time * Number(speed.value));
      };
      const go = button("", () => {
        if (on) return stop(false);
        on = true;
        draw();
        step();
      });
      go.className = "btn";
      const first = button(t("From the start", "من البداية"), () => stop(true));
      first.className = "btn secondary";
      bar.append(go, first, label);
      draw();
      parts[0].prepend(bar);
    }
  }

  // Prices: each digit slides to its place, then the plain text comes back.
  const plans = document.querySelector("[data-plans]");
  if (plans && !calm.matches) {
    const price = (plan) => plan.querySelector(".price span");
    const before = new Map([...plans.children].map((p) => [p, price(p).textContent]));
    let rolling = new Map();
    // website.js writes the new price first; this listener is on the document.
    document.addEventListener("change", (e) => {
      const plan = e.target.closest?.("[data-plans] .plan");
      if (!plan) return;
      const el = price(plan),
        next = el.textContent,
        old = before.get(plan);
      before.set(plan, next);
      clearTimeout(rolling.get(plan));
      if (!old || old === next) return;
      el.classList.add("rolling");
      el.textContent = "";
      const strips = [...next].map((c, i) => {
        const cell = document.createElement("b");
        if (!/\d/.test(c)) {
          cell.textContent = c;
          el.append(cell);
          return;
        }
        cell.className = "roll-digit";
        const strip = document.createElement("b"),
          was = old[old.length - next.length + i];
        for (let n = 0; n < 10; n++) strip.append(Object.assign(document.createElement("i"), { textContent: n }));
        strip.style.transform = "translateY(-" + (/\d/.test(was) ? was : 0) * 10 + "%)";
        cell.append(strip);
        el.append(cell);
        return [strip, c];
      });
      void el.offsetWidth;
      for (const s of strips) if (s) s[0].style.transform = "translateY(-" + s[1] * 10 + "%)";
      rolling.set(
        plan,
        setTimeout(() => {
          el.classList.remove("rolling");
          el.textContent = next;
        }, 1000),
      );
    });
  }
})();
