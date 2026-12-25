// The website's help button: WhatsApp or the academy's AI assistant.
// Answers are shown as plain text; academy page paths become links.
(function () {
  if (document.getElementById("help-fab")) return;
  var ar = (document.documentElement.lang || "").indexOf("ar") === 0;
  // The number from the website's settings; without one, the contact page.
  var WA = (document.body && document.body.getAttribute("data-wa")) || "";
  var T = ar
    ? {
        open: "تحتاج مساعدة؟",
        close: "إغلاق",
        title: "كيف نساعدك؟",
        wa: "تحدث معنا على واتساب",
        waNote: "يرد فريق الأكاديمية مباشرة",
        ai: "اسأل المساعد الذكي",
        aiNote: "إجابات فورية عن البرامج والدورات والأسعار",
        hello:
          "أهلًا بك! أنا مساعد أكاديمية أمة. اسألني عن البرامج أو الدورات أو الأسعار أو تحديد المستوى.",
        placeholder: "اكتب سؤالك…",
        send: "إرسال",
        thinking: "يكتب…",
        back: "رجوع",
        error: "تعذر الرد الآن. جرّب مرة أخرى أو راسلنا على واتساب.",
        busy: "أسئلة كثيرة في وقت قصير. انتظر دقيقة ثم حاول مرة أخرى.",
        continueWa: "أكمل على واتساب",
        note: "المساعد الذكي قد يخطئ؛ للتفاصيل الدقيقة راسلنا على واتساب.",
        greeting: "السلام عليكم، أريد الاستفسار عن أكاديمية أمة.",
      }
    : {
        open: "Need help?",
        close: "Close",
        title: "How can we help?",
        wa: "Chat with us on WhatsApp",
        waNote: "The academy team answers you directly",
        ai: "Ask the AI assistant",
        aiNote: "Instant answers about programmes, courses and prices",
        hello:
          "Welcome! I'm the UMA Academy assistant. Ask me about programmes, courses, prices or the placement test.",
        placeholder: "Type your question…",
        send: "Send",
        thinking: "Typing…",
        back: "Back",
        error: "No answer right now. Try again, or message us on WhatsApp.",
        busy: "Many questions in a short time. Wait a minute and try again.",
        continueWa: "Continue on WhatsApp",
        note: "The AI assistant can make mistakes; for exact details, message us on WhatsApp.",
        greeting: "Hello, I'd like to ask about UMA Academy.",
      };
  var key = "ala-assistant-" + (ar ? "ar" : "en");
  var history = [];
  try {
    history = JSON.parse(sessionStorage.getItem(key) || "[]");
  } catch (e) {}
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  // Without a WhatsApp number the same buttons lead to the contact page.
  if (!WA) {
    T.wa = T.continueWa = ar ? "راسلنا" : "Contact us";
    T.waNote = ar ? "عبر صفحة التواصل" : "On the contact page";
    T.error = ar ? "تعذر الرد الآن. جرّب مرة أخرى أو راسلنا." : "No answer right now. Try again, or contact us.";
    T.note = ar ? "المساعد الذكي قد يخطئ؛ للتفاصيل الدقيقة راسلنا." : "The AI assistant can make mistakes; for exact details, contact us.";
  }
  function waLink(text) {
    if (!WA) return (ar ? "/ar" : "") + "/contact";
    return (
      "https://wa.me/" + WA + "?text=" + encodeURIComponent(text || T.greeting)
    );
  }
  // Plain text, with /academy-paths turned into links on this site.
  function rich(node, text) {
    var parts = String(text).split(/(\s\/[a-z0-9\-\/]*[a-z0-9])/i);
    parts.forEach(function (p, i) {
      if (i % 2) {
        node.appendChild(document.createTextNode(" "));
        var a = el("a", "", p.trim());
        a.href = (ar ? "/ar" : "") + p.trim();
        node.appendChild(a);
      } else node.appendChild(document.createTextNode(p));
    });
  }

  var icons = {
    chat: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3C7 3 3 6.6 3 11c0 2.4 1.2 4.5 3.1 6L5 21l4.4-2.2c.8.2 1.7.3 2.6.3 5 0 9-3.6 9-8s-4-8-9-8Z" fill="currentColor"/></svg>',
    close:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>',
    whatsapp:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.3-.4.8-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3Z"/></svg>',
    assistant:
      '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2l1.6 4.4L18 8l-4.4 1.6L12 14l-1.6-4.4L6 8l4.4-1.6L12 2Zm6.5 10 .9 2.6 2.6.9-2.6.9-.9 2.6-.9-2.6-2.6-.9 2.6-.9.9-2.6ZM6 14l1.1 2.9L10 18l-2.9 1.1L6 22l-1.1-2.9L2 18l2.9-1.1L6 14Z"/></svg>',
  };
  var fab = el("button", "help-fab");
  fab.id = "help-fab";
  fab.type = "button";
  fab.setAttribute("aria-expanded", "false");
  fab.setAttribute("aria-controls", "help-dial");
  fab.setAttribute("aria-label", T.open);
  fab.innerHTML = icons.chat;

  // Two round icons above the button: WhatsApp, and the assistant.
  var dial = el("div", "help-dial");
  dial.id = "help-dial";
  dial.hidden = true;
  function dialItem(tag, cls, icon, text) {
    var item = el(tag, "help-dial-item " + cls);
    item.setAttribute("aria-label", text);
    item.title = text;
    var tip = el("span", "help-tip", text);
    var circle = el("span", "help-circle");
    circle.innerHTML = icon;
    item.appendChild(tip);
    item.appendChild(circle);
    dial.appendChild(item);
    return item;
  }
  var wa = dialItem("a", "help-wa", icons.whatsapp, T.wa);
  wa.href = waLink();
  wa.target = "_blank";
  wa.rel = "noopener noreferrer";
  var ai = dialItem("button", "help-ai", icons.assistant, T.ai);
  ai.type = "button";

  var panel = el("section", "help-panel");
  panel.id = "help-panel";
  panel.hidden = true;
  panel.setAttribute("role", "dialog");
  panel.setAttribute("aria-label", T.ai);
  panel.dir = ar ? "rtl" : "ltr";

  var head = el("header", "help-head");
  var h = el("b", "", T.ai);
  var x = el("button", "help-x", "×");
  x.type = "button";
  x.setAttribute("aria-label", T.close);
  head.appendChild(h);
  head.appendChild(x);
  panel.appendChild(head);

  // The chat.
  var chat = el("div", "help-chat");
  var log = el("div", "help-log");
  log.setAttribute("aria-live", "polite");
  var form = el("form", "help-form");
  var input = el("input");
  input.type = "text";
  input.maxLength = 1000;
  input.placeholder = T.placeholder;
  input.setAttribute("aria-label", T.placeholder);
  input.dir = "auto";
  var send = el("button", "help-send", T.send);
  send.type = "submit";
  form.appendChild(input);
  form.appendChild(send);
  chat.appendChild(log);
  chat.appendChild(form);
  chat.appendChild(el("small", "help-note", T.note));
  panel.appendChild(chat);

  function bubble(role, text, offer) {
    var b = el("div", "help-msg " + role);
    b.dir = "auto";
    if (role === "assistant") rich(b, text);
    else b.textContent = text;
    if (offer) {
      var go = el("a", "help-continue", T.continueWa);
      go.href = waLink();
      go.target = "_blank";
      go.rel = "noopener noreferrer";
      b.appendChild(el("br"));
      b.appendChild(go);
    }
    log.appendChild(b);
    log.scrollTop = log.scrollHeight;
    return b;
  }
  var open = false;
  function setOpen(v) {
    open = v;
    fab.setAttribute("aria-expanded", String(v));
    fab.setAttribute("aria-label", v ? T.close : T.open);
    fab.innerHTML = v ? icons.close : icons.chat;
    fab.classList.toggle("open", v);
    if (!v) {
      dial.hidden = true;
      panel.hidden = true;
    }
  }
  function showChat() {
    dial.hidden = true;
    panel.hidden = false;
    if (!log.childNodes.length) {
      bubble("assistant", T.hello);
      history.forEach(function (t) {
        bubble(t.role === "visitor" ? "visitor" : "assistant", t.text, t.offer);
      });
    }
    input.focus();
  }
  fab.addEventListener("click", function () {
    if (open) return (setOpen(false), fab.focus());
    setOpen(true);
    dial.hidden = false;
    wa.focus();
  });
  wa.addEventListener("click", function () {
    setOpen(false);
  });
  x.addEventListener("click", function () {
    setOpen(false);
    fab.focus();
  });
  ai.addEventListener("click", showChat);
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && open) {
      setOpen(false);
      fab.focus();
    }
  });
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var q = input.value.trim();
    if (!q || send.disabled) return;
    input.value = "";
    bubble("visitor", q);
    history.push({ role: "visitor", text: q.slice(0, 1000) });
    var wait = bubble("assistant typing", T.thinking);
    send.disabled = true;
    fetch("/api/assistant", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        lang: ar ? "ar" : "en",
        conversation: history.slice(-12).map(function (t) {
          return { role: t.role, text: t.text };
        }),
      }),
    })
      .then(function (r) {
        return r.json().then(function (j) {
          return { ok: r.ok, status: r.status, j: j };
        });
      })
      .then(function (res) {
        wait.remove();
        if (!res.ok) {
          bubble("assistant", res.status === 429 ? T.busy : T.error, true);
          history.pop();
          return;
        }
        bubble("assistant", res.j.answer, res.j.offerWhatsapp);
        history.push({
          role: "assistant",
          text: String(res.j.answer).slice(0, 1000),
          offer: !!res.j.offerWhatsapp,
        });
        try {
          sessionStorage.setItem(key, JSON.stringify(history.slice(-12)));
        } catch (e) {}
      })
      .catch(function () {
        wait.remove();
        history.pop();
        bubble("assistant", T.error, true);
      })
      .then(function () {
        send.disabled = false;
        input.focus();
      });
  });
  document.body.appendChild(panel);
  document.body.appendChild(dial);
  document.body.appendChild(fab);
})();
