"use client";
// The whiteboard's small windows: stopwatch, countdown, votes, calculator,
// video and the picture search at the side of the board.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Pause, Play, RotateCcw, Search, X } from "lucide-react";
import { W, H } from "./paper";

type T = (ar: string, en: string) => string;
export function Float({ title, t, close, children, wide }: { title: string; t: T; close: () => void; children: ReactNode; wide?: boolean }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // Opens beside the windows already there, not over them.
  useLayoutEffect(() => {
    const b = box.current!,
      p = b.offsetParent as HTMLElement;
    const others = [...p.querySelectorAll<HTMLElement>(".wb-float")].filter((o) => o !== b);
    if (!others.length) return;
    for (let y = 24; y + b.offsetHeight < p.clientHeight - 90; y += 40)
      for (let x = p.clientWidth - b.offsetWidth - 24; x >= 12; x -= 40)
        if (others.every((o) => x + b.offsetWidth + 12 < o.offsetLeft || o.offsetLeft + o.offsetWidth + 12 < x || y + b.offsetHeight + 12 < o.offsetTop || o.offsetTop + o.offsetHeight + 12 < y)) return setAt({ x, y });
  }, []);
  return (
    <div ref={box} className={"wb-float" + (wide ? " wide" : "")} role="dialog" aria-label={title} style={at ? { left: at.x, top: at.y, right: "auto" } : undefined}>
      <header
        onPointerDown={(e) => {
          if ((e.target as Element).closest("button")) return;
          const el = e.currentTarget,
            b = box.current!,
            p = b.offsetParent as HTMLElement,
            from = { x: e.clientX - b.offsetLeft, y: e.clientY - b.offsetTop };
          el.setPointerCapture(e.pointerId);
          const move = (ev: PointerEvent) =>
            setAt({
              x: Math.max(60 - b.offsetWidth, Math.min(p.clientWidth - 60, ev.clientX - from.x)),
              y: Math.max(0, Math.min(p.clientHeight - 50, ev.clientY - from.y)),
            });
          const end = () => {
            el.removeEventListener("pointermove", move);
            el.removeEventListener("pointerup", end);
            el.removeEventListener("pointercancel", end);
          };
          el.addEventListener("pointermove", move);
          el.addEventListener("pointerup", end);
          el.addEventListener("pointercancel", end);
        }}
      >
        <b>{title}</b>
        <button type="button" onClick={close} aria-label={t("إغلاق", "Close")}>
          <X aria-hidden="true" />
        </button>
      </header>
      {children}
    </div>
  );
}
const clock = (ms: number, tenths = false) => {
  const s = Math.max(0, tenths ? Math.floor(ms / 1000) : Math.ceil(ms / 1000));
  const two = (n: number) => String(n).padStart(2, "0");
  return (s >= 3600 ? Math.floor(s / 3600) + ":" : "") + two(Math.floor((s % 3600) / 60)) + ":" + two(s % 60) + (tenths ? "." + Math.floor((ms % 1000) / 100) : "");
};
export function Stopwatch({ t, close }: { t: T; close: () => void }) {
  const [on, setOn] = useState(false),
    [ms, setMs] = useState(0);
  useEffect(() => {
    if (!on) return;
    const from = Date.now() - ms;
    const id = setInterval(() => setMs(Date.now() - from), 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  return (
    <Float title={t("ساعة إيقاف", "Stopwatch")} t={t} close={close}>
      <output className="wb-time">{clock(ms, true)}</output>
      <div className="wb-acts">
        <button type="button" className="go" onClick={() => setOn(!on)}>
          {on ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />} {on ? t("إيقاف", "Pause") : t("بدء", "Start")}
        </button>
        <button type="button" onClick={() => (setOn(false), setMs(0))}>
          <RotateCcw aria-hidden="true" /> {t("تصفير", "Reset")}
        </button>
      </div>
    </Float>
  );
}
const ring = () => {
  try {
    const a = new AudioContext();
    for (let i = 0; i < 3; i++) {
      const o = a.createOscillator(),
        g = a.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.25, a.currentTime + i * 0.45);
      g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + i * 0.45 + 0.4);
      o.connect(g).connect(a.destination);
      o.start(a.currentTime + i * 0.45);
      o.stop(a.currentTime + i * 0.45 + 0.4);
    }
    setTimeout(() => a.close(), 2000);
  } catch {}
};
export function Countdown({ t, close }: { t: T; close: () => void }) {
  const [full, setFull] = useState(300_000),
    [left, setLeft] = useState(300_000),
    [on, setOn] = useState(false);
  useEffect(() => {
    if (!on) return;
    const end = Date.now() + left;
    const id = setInterval(() => {
      const n = end - Date.now();
      setLeft(Math.max(0, n));
      if (n <= 0) {
        setOn(false);
        ring();
      }
    }, 200);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on]);
  const set = (ms: number) => {
    const v = Math.max(10_000, Math.min(5_400_000, ms));
    setOn(false);
    setFull(v);
    setLeft(v);
  };
  return (
    <Float title={t("عد تنازلي", "Countdown")} t={t} close={close}>
      <output className={"wb-time" + (left === 0 ? " done" : "")}>{clock(left)}</output>
      <div className="wb-chips">
        {[1, 3, 5, 10, 15].map((m) => (
          <button key={m} type="button" aria-pressed={full === m * 60_000} onClick={() => set(m * 60_000)}>
            {m} {t("د", "min")}
          </button>
        ))}
        <button type="button" onClick={() => set(full - 30_000)} aria-label={t("أقل نصف دقيقة", "Half a minute less")}>−</button>
        <button type="button" onClick={() => set(full + 30_000)} aria-label={t("أكثر نصف دقيقة", "Half a minute more")}>+</button>
      </div>
      <div className="wb-acts">
        <button type="button" className="go" disabled={!left} onClick={() => setOn(!on)}>
          {on ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />} {on ? t("إيقاف", "Pause") : t("بدء", "Start")}
        </button>
        <button type="button" onClick={() => set(full)}>
          <RotateCcw aria-hidden="true" /> {t("إعادة", "Reset")}
        </button>
      </div>
    </Float>
  );
}
// Votes are tapped on the board itself: a tap adds one, − takes it back.
export function Votes({ t, close }: { t: T; close: () => void }) {
  const [n, setN] = useState(4),
    [votes, setVotes] = useState([0, 0, 0, 0, 0, 0]);
  const top = Math.max(1, ...votes.slice(0, n)),
    all = votes.slice(0, n).reduce((a, b) => a + b, 0);
  const names = t("أبجدهو", "ABCDEF");
  const add = (i: number, by: number) => setVotes((v) => v.map((x, k) => (k === i ? Math.max(0, x + by) : x)));
  return (
    <Float title={t("التصويت", "Voting")} t={t} close={close}>
      <div className="wb-votes">
        {votes.slice(0, n).map((v, i) => (
          <div key={i}>
            <button type="button" className="vote" onClick={() => add(i, 1)} aria-label={t("صوت للاختيار ", "Vote for ") + names[i]}>
              {names[i]}
            </button>
            <span className="bar"><i style={{ width: (v / top) * 100 + "%" }} /></span>
            <b>{v}</b>
            <button type="button" onClick={() => add(i, -1)} disabled={!v} aria-label={t("إنقاص ", "Take one from ") + names[i]}>−</button>
          </div>
        ))}
      </div>
      <div className="wb-acts">
        <span>{t("المجموع", "Total")}: {all}</span>
        <button type="button" onClick={() => setN(Math.max(2, n - 1))} disabled={n <= 2} aria-label={t("اختيار أقل", "One choice less")}>−</button>
        <button type="button" onClick={() => setN(Math.min(6, n + 1))} disabled={n >= 6} aria-label={t("اختيار أكثر", "One choice more")}>+</button>
        <button type="button" onClick={() => setVotes([0, 0, 0, 0, 0, 0])}>{t("تصفير", "Reset")}</button>
      </div>
    </Float>
  );
}
export function Calculator({ t, close }: { t: T; close: () => void }) {
  const [shown, setShown] = useState("0"),
    [kept, setKept] = useState<{ n: number; op: string } | null>(null),
    [fresh, setFresh] = useState(true);
  const work = (a: number, b: number, op: string) => (op === "+" ? a + b : op === "−" ? a - b : op === "×" ? a * b : b ? a / b : NaN);
  const text = (n: number) => (Number.isFinite(n) ? String(+n.toPrecision(12)) : t("خطأ", "Error"));
  const press = (k: string) => {
    if (/^[\d.]$/.test(k)) {
      if (k === "." && !fresh && shown.includes(".")) return;
      setShown(fresh ? (k === "." ? "0." : k) : shown === "0" && k !== "." ? k : (shown + k).slice(0, 14));
      setFresh(false);
    } else if (k === "C") (setShown("0"), setKept(null), setFresh(true));
    else if (k === "⌫") setShown(fresh || shown.length < 2 ? "0" : shown.slice(0, -1));
    else if (k === "%") (setShown(text(Number(shown) / 100)), setFresh(true));
    else {
      const now = Number(shown),
        v = kept && !fresh ? work(kept.n, now, kept.op) : now;
      setShown(text(v));
      setKept(k === "=" || !Number.isFinite(v) ? null : { n: v, op: k });
      setFresh(true);
    }
  };
  return (
    <Float title={t("آلة حاسبة", "Calculator")} t={t} close={close}>
      <output className="wb-calc-out" dir="ltr">{kept ? kept.op + " " : ""}{shown}</output>
      <div className="wb-calc" dir="ltr">
        {["C", "⌫", "%", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "="].map((k) => (
          <button key={k} type="button" className={/[\d.]/.test(k) ? "" : "op"} onClick={() => press(k)}>{k}</button>
        ))}
      </div>
    </Float>
  );
}
// A video from this device plays here and is not uploaded; a YouTube link
// plays in YouTube's privacy-enhanced player.
export function Video({ t, close }: { t: T; close: () => void }) {
  const [src, setSrc] = useState(""),
    [tube, setTube] = useState(""),
    [link, setLink] = useState(""),
    [bad, setBad] = useState(false);
  useEffect(() => () => void (src && URL.revokeObjectURL(src)), [src]);
  return (
    <Float title={t("فتح فيديو", "Open video")} t={t} close={close} wide>
      {src ? (
        // The teacher's own file has no caption track.
        // oxlint-disable-next-line jsx-a11y/media-has-caption
        <video src={src} controls autoPlay />
      ) : tube ? (
        <iframe src={"https://www.youtube-nocookie.com/embed/" + tube} title={t("فيديو", "Video")} allow="fullscreen; encrypted-media" allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
      ) : (
        <div className="wb-pad">
          <label className="wb-pick">
            {t("اختر فيديو من الجهاز", "Choose a video on this device")}
            <input type="file" accept="video/*" onChange={(e) => e.target.files?.[0] && setSrc(URL.createObjectURL(e.target.files[0]))} />
          </label>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const id = /(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})/.exec(link)?.[1];
              setBad(!id);
              if (id) setTube(id);
            }}
          >
            <input dir="ltr" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://youtu.be/…" aria-label={t("رابط يوتيوب", "YouTube link")} />
            <button type="submit">{t("تشغيل", "Play")}</button>
          </form>
          {bad && <p role="alert">{t("الرابط غير صحيح.", "This is not a YouTube link.")}</p>}
        </div>
      )}
    </Float>
  );
}

type Found = { title: string; src: string; w: number; h: number };
// The search beside the board: tap a picture, or pull it onto the page.
export function Browser({ t, close, insert }: { t: T; close: () => void; insert: (blob: Blob, name: string, at?: { x: number; y: number }) => Promise<void> }) {
  const [q, setQ] = useState(""),
    [list, setList] = useState<Found[] | null>(null),
    [state, setState] = useState<"" | "busy" | "failed">(""),
    [taking, setTaking] = useState(""),
    [pull, setPull] = useState<{ src: string; x: number; y: number } | null>(null);
  const find = async () => {
    if (!q.trim()) return;
    setState("busy");
    try {
      const r = await fetch("/api/board-images?q=" + encodeURIComponent(q.trim()));
      if (!r.ok) throw new Error();
      setList((await r.json()).pictures);
      setState("");
    } catch {
      setState("failed");
    }
  };
  const take = async (f: Found, at?: { x: number; y: number }) => {
    setTaking(f.src);
    try {
      const r = await fetch("/api/board-images?src=" + encodeURIComponent(f.src));
      if (!r.ok) throw new Error();
      await insert(await r.blob(), "web.jpg", at);
    } catch {
      setState("failed");
    } finally {
      setTaking("");
    }
  };
  return (
    <aside className="wb-browser" aria-label={t("البحث عن صور", "Picture search")}>
      <header>
        <b>{t("البحث عن صور", "Picture search")}</b>
        <button type="button" onClick={close} aria-label={t("إغلاق", "Close")}><X aria-hidden="true" /></button>
      </header>
      <form onSubmit={(e) => (e.preventDefault(), find())}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("اكتب اسم الصورة: كتاب، مسجد، قطة…", "Name a picture: book, mosque, cat…")} aria-label={t("كلمة البحث", "Search words")} />
        <button type="submit" aria-label={t("بحث", "Search")}><Search aria-hidden="true" /></button>
      </form>
      <div className="wb-found">
        {state === "busy" && <p role="status">{t("جارٍ البحث…", "Searching…")}</p>}
        {state === "failed" && <p role="alert">{t("تعذّر ذلك. تحقق من الاتصال وأعد المحاولة.", "That did not work. Check the connection and try again.")}</p>}
        {!state && list?.length === 0 && <p>{t("لا صور بهذا الاسم. جرّب كلمة أخرى.", "No pictures by that name. Try another word.")}</p>}
        {list?.map((f) => (
          <button
            key={f.src}
            type="button"
            title={f.title}
            aria-label={t("أضف إلى السبورة: ", "Add to the board: ") + f.title}
            aria-busy={taking === f.src}
            onClick={(e) => e.detail === 0 && take(f)}
            onPointerDown={(e) => {
              const el = e.currentTarget,
                from = { x: e.clientX, y: e.clientY };
              let out = false;
              const move = (ev: PointerEvent) => {
                // Sideways pulls the picture; up and down scrolls the list.
                if (!out && Math.abs(ev.clientX - from.x) > 14) {
                  out = true;
                  el.setPointerCapture(ev.pointerId);
                }
                if (out) setPull({ src: f.src, x: ev.clientX, y: ev.clientY });
              };
              const end = (ev: PointerEvent) => {
                removeEventListener("pointermove", move);
                removeEventListener("pointerup", end);
                removeEventListener("pointercancel", end);
                setPull(null);
                if (ev.type === "pointercancel") return;
                const side = el.closest(".wb-browser")!.getBoundingClientRect();
                if (out && ev.clientX < side.left) take(f, { x: ev.clientX, y: ev.clientY });
                else if (!out && Math.abs(ev.clientY - from.y) < 10) take(f);
              };
              addEventListener("pointermove", move);
              addEventListener("pointerup", end);
              addEventListener("pointercancel", end);
            }}
          >
            <img src={f.src} alt="" loading="lazy" draggable={false} style={{ aspectRatio: f.w + "/" + f.h }} />
          </button>
        ))}
      </div>
      <footer>
        <small>{t("الصور من ويكيبيديا وويكيميديا كومنز.", "Pictures from Wikipedia and Wikimedia Commons.")}</small>
        <button type="button" onClick={() => window.open("https://www.google.com/search?tbm=isch&q=" + encodeURIComponent(q.trim()), "_blank", "noopener,noreferrer")}>
          Google
        </button>
        <small>{t("يفتح في نافذة جديدة: انسخ الصورة ثم الصقها على السبورة.", "Opens in a new tab: copy a picture, then paste it on the board.")}</small>
      </footer>
      {pull && <img className="wb-pull" src={pull.src} alt="" style={{ left: pull.x, top: pull.y }} />}
    </aside>
  );
}

// The ruler: lines begun beside its edge run straight along it.
export type RulerAt = { x: number; y: number; r: number };
export const RULER = { w: 620, h: 84 };
type Drag = (e: React.PointerEvent, move: (x: number, y: number) => void) => void;
export function Ruler({ at, set, drag, t }: { at: RulerAt; set: (r: RulerAt) => void; drag: Drag; t: T }) {
  let d = "";
  for (let i = 0; i <= 60; i++) d += "M" + (i * 10 + 10 - RULER.w / 2) + " " + -RULER.h / 2 + "v" + (i % 10 ? (i % 5 ? 10 : 15) : 22);
  return (
    <g className="wb-ui" transform={`translate(${at.x} ${at.y}) rotate(${at.r})`}>
      <rect
        className="wb-grab" x={-RULER.w / 2} y={-RULER.h / 2} width={RULER.w} height={RULER.h} rx={8} fill="#e8f1fbd9" stroke="#3b7dd8"
        onPointerDown={(e) => {
          let from: number[] | null = null;
          drag(e, (x, y) => {
            from ||= [x - at.x, y - at.y];
            set({ ...at, x: x - from[0], y: y - from[1] });
          });
        }}
      />
      <path d={d} stroke="#274b7a" strokeWidth={1.4} pointerEvents="none" />
      {Array.from({ length: 7 }, (_, i) => (
        <text key={i} x={i * 100 + 10 - RULER.w / 2} y={-4} fontSize={15} textAnchor="middle" fill="#274b7a" pointerEvents="none">{i * 5}</text>
      ))}
      <g className="wb-grab" role="img" aria-label={t("لفّ المسطرة", "Turn the ruler")} onPointerDown={(e) => drag(e, (x, y) => {
        let r = (Math.atan2(y - at.y, x - at.x) * 180) / Math.PI;
        const near = Math.round(r / 15) * 15;
        if (Math.abs(near - r) < 2.5) r = near;
        set({ ...at, r });
      })}>
        <circle cx={RULER.w / 2 - 34} cy={14} r={20} fill="#2f7ad1" />
        <text x={RULER.w / 2 - 34} y={21} fontSize={20} textAnchor="middle" fill="#fff">⟳</text>
      </g>
      <text x={0} y={30} fontSize={18} textAnchor="middle" fill="#274b7a" pointerEvents="none">{Math.round((360 - at.r) % 180)}°</text>
    </g>
  );
}
export type CompassAt = { x: number; y: number; radius: number };
export function Compass({ at, set, drag }: { at: CompassAt; set: (c: CompassAt) => void; drag: Drag }) {
  const px = at.x + at.radius;
  return (
    <g className="wb-ui">
      <circle cx={at.x} cy={at.y} r={at.radius} fill="none" stroke="#2f7ad1" strokeWidth={2} strokeDasharray="8 8" />
      <path d={`M${at.x} ${at.y}L${at.x + at.radius / 2} ${at.y - 150}L${px} ${at.y}`} fill="none" stroke="#5b6b7d" strokeWidth={9} strokeLinejoin="round" />
      <circle cx={at.x + at.radius / 2} cy={at.y - 150} r={13} fill="#39495c" />
      <circle className="wb-grab" cx={at.x} cy={at.y} r={18} fill="#39495c" stroke="#fff" strokeWidth={3} onPointerDown={(e) => drag(e, (x, y) => set({ ...at, x: Math.max(0, Math.min(W, x)), y: Math.max(0, Math.min(H, y)) }))} />
      <circle className="wb-grab" cx={px} cy={at.y} r={18} fill="#2f7ad1" stroke="#fff" strokeWidth={3} onPointerDown={(e) => drag(e, (x) => set({ ...at, radius: Math.max(20, Math.min(500, x - at.x)) }))} />
    </g>
  );
}
