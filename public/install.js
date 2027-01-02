// "Install the app" on phones: a panel from the bottom of the screen that adds
// the academy to the phone's apps. Android installs in one tap; an iPhone has
// no such button, so the panel shows the two steps. Website and platform.
(() => {
  const script = document.currentScript,
    KEY = "ala-install",
    REST = 14 * 864e5; // "Not now" is respected for two weeks.
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  const phone = matchMedia("(pointer: coarse) and (max-width: 900px)").matches;
  if (standalone || !phone || window !== window.parent || document.body?.dataset.editor === "true") return;
  const read = (store, k) => {
    try {
      return store.getItem(k);
    } catch {
      return null;
    }
  };
  const write = (store, k, v) => {
    try {
      store.setItem(k, v);
    } catch {}
  };
  const agent = navigator.userAgent;
  // Only Safari's own share menu is sure to have "Add to Home Screen";
  // browsers inside other apps do not.
  const iphone = /iPhone|iPad|iPod/.test(agent) && /Safari\//.test(agent) && !/FBAN|FBAV|Instagram|CriOS|FxiOS|EdgiOS|GSA\//.test(agent);
  let prompt = null,
    shown = false;

  // The browser's own small bar would repeat this panel.
  addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    prompt = e;
    plan();
  });
  addEventListener("appinstalled", () => {
    write(localStorage, KEY, "installed");
    document.querySelector(".uma-install")?.close();
  });

  const rested = () => {
    const last = read(localStorage, KEY);
    return last !== "installed" && !(Number(last) > Date.now() - REST);
  };
  // Someone coming from a search result reads first: the panel opens on the
  // home page, in the platform, or from the visit's second page.
  const pages = Number(read(sessionStorage, KEY + "-pages") || 0) + 1;
  write(sessionStorage, KEY + "-pages", String(pages));
  const place = /^\/(ar\/?)?$/.test(location.pathname) || /^\/lms(\/|$)/.test(location.pathname) || pages > 1;

  let timer = 0;
  function plan() {
    if (shown || timer || !place || !rested()) return;
    timer = setTimeout(function open() {
      // Never over another window, nor while someone is typing.
      const busy =
        document.hidden ||
        document.activeElement?.matches("input, textarea, select, [contenteditable=true]") ||
        document.querySelector("dialog[open], .promo-open") ||
        [...document.querySelectorAll("[aria-modal=true]")].some((x) => x.getClientRects().length);
      if (busy) timer = setTimeout(open, 3000);
      else show();
    }, 3000);
  }

  function show() {
    if (shown) return;
    shown = true;
    const ar = document.documentElement.lang === "ar",
      t = (en, arabic) => (ar ? arabic : en);
    const box = document.createElement("dialog");
    box.className = "uma-install";
    box.dir = ar ? "rtl" : "ltr";
    box.setAttribute("aria-labelledby", "uma-install-title");
    const tile = '<span class="ui-tile"></span>';
    box.innerHTML =
      '<span class="ui-grip" aria-hidden="true"></span>' +
      '<div class="ui-head"><h2 id="uma-install-title">' + t("UMA among your apps", "أكاديمية أمة بين تطبيقاتك") + "</h2>" +
      '<button type="button" class="ui-x" data-no aria-label="' + t("Close", "إغلاق") + '"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
      '<div class="ui-body"><div class="ui-apps" aria-hidden="true">' + tile + tile +
      '<span class="ui-app"><img src="/icon-192.png" alt="" width="84" height="84"><b>' + t("UMA Academy", "أكاديمية أمة") + "</b></span>" + tile + tile + "</div>" +
      (prompt
        ? "<p>" + t("Install the app and open the academy from your home screen with one tap.", "ثبّت التطبيق وافتح الأكاديمية من شاشتك الرئيسية بلمسة واحدة.") + "</p>"
        : "<p>" + t("Open the academy from your home screen with one tap:", "افتح الأكاديمية من شاشتك الرئيسية بلمسة واحدة:") + "</p><ol><li>" +
          t("Tap Share", "اضغط زر المشاركة") +
          ' <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m0 0L8 7m4-4l4 4M7 11H5v10h14V11h-2"/></svg></li><li>' +
          t("Choose “Add to Home Screen”", "اختر «إضافة إلى الشاشة الرئيسية»") + "</li></ol>") +
      '</div><div class="ui-foot">' +
      (prompt
        ? '<button type="button" class="ui-yes"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11m0 0l-4.5-4.5M12 15l4.5-4.5M5 20h14"/></svg>' + t("Install", "تثبيت") + "</button>" +
          '<button type="button" class="ui-no" data-no>' + t("Not now", "ليس الآن") + "</button>"
        : '<button type="button" class="ui-yes" data-no>' + t("Got it", "فهمت") + "</button>") +
      "</div>";
    box.addEventListener("close", () => {
      if (read(localStorage, KEY) !== "installed") write(localStorage, KEY, String(Date.now()));
      box.remove();
    });
    box.addEventListener("click", async (e) => {
      if (e.target === box || e.target.closest("[data-no]")) return box.close();
      if (!e.target.closest(".ui-yes") || !prompt) return;
      const ask = prompt;
      prompt = null;
      box.close();
      try {
        await ask.prompt();
      } catch {}
    });
    // Pulling the panel down closes it, as in phone apps.
    let from = null;
    box.addEventListener("touchstart", (e) => (from = box.scrollTop > 0 ? null : e.touches[0].clientY), { passive: true });
    box.addEventListener("touchend", (e) => {
      if (from != null && e.changedTouches[0].clientY - from > 70) box.close();
      from = null;
    }, { passive: true });

    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = "/install.css" + (script?.src.match(/\?.*$/)?.[0] || "");
    css.onload = () => {
      document.body.append(box);
      box.showModal();
    };
    document.head.append(css);
  }
  if (iphone) addEventListener("load", plan);
})();
