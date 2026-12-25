"use client";
// Verse recitation for the lesson board (PRD Q5): a range of verses of one
// surah, each verse repeated, the whole range repeated, at a chosen speed.
// Sheikh Muhammad Siddiq al-Minshawi (Murattal), verse by verse, streamed
// from Quran Foundation's audio host; nothing is stored or re-hosted here.
import { useEffect, useRef, useState, type ReactNode } from "react";

type Sura = { n: number; ayas: number; name: string; tname: string };
type Verse = { s: number; a: number };
const pad = (n: number) => String(n).padStart(3, "0");
// Reciters with verse-by-verse files on Quran Foundation's audio host (the
// paths its API gives); each file checked to exist. Minshawi is the default.
export const RECITERS: { k: string; ar: string; en: string; path: string }[] = [
  { k: "minshawi", ar: "محمد صديق المنشاوي (مرتل)", en: "Muhammad Siddiq al-Minshawi (Murattal)", path: "https://verses.quran.com/Minshawi/Murattal/mp3/" },
  { k: "minshawi-mujawwad", ar: "محمد صديق المنشاوي (مجوّد)", en: "Muhammad Siddiq al-Minshawi (Mujawwad)", path: "https://verses.quran.com/Minshawi/Mujawwad/mp3/" },
  // Husary and Tablawi: the files Quran Foundation's API points to, on QuranicAudio's mirror.
  { k: "husary", ar: "محمود خليل الحصري", en: "Mahmoud Khalil Al-Husary", path: "https://mirrors.quranicaudio.com/everyayah/Husary_64kbps/" },
  { k: "husary-muallim", ar: "محمود خليل الحصري (المعلّم)", en: "Mahmoud Khalil Al-Husary (Teacher)", path: "https://mirrors.quranicaudio.com/everyayah/Husary_Muallim_128kbps/" },
  { k: "tablawi", ar: "محمد الطبلاوي", en: "Mohamed al-Tablawi", path: "https://mirrors.quranicaudio.com/everyayah/Mohammad_al_Tablaway_128kbps/" },
  { k: "abdulbaset", ar: "عبد الباسط عبد الصمد (مرتل)", en: "Abdul Basit Abdul Samad (Murattal)", path: "https://verses.quran.com/AbdulBaset/Murattal/mp3/" },
  { k: "abdulbaset-mujawwad", ar: "عبد الباسط عبد الصمد (مجوّد)", en: "Abdul Basit Abdul Samad (Mujawwad)", path: "https://verses.quran.com/AbdulBaset/Mujawwad/mp3/" },
  { k: "alafasy", ar: "مشاري راشد العفاسي", en: "Mishary Rashid Alafasy", path: "https://verses.quran.com/Alafasy/mp3/" },
  { k: "sudais", ar: "عبد الرحمن السديس", en: "Abdur-Rahman as-Sudais", path: "https://verses.quran.com/Sudais/mp3/" },
  { k: "shuraym", ar: "سعود الشريم", en: "Saud ash-Shuraym", path: "https://verses.quran.com/Shuraym/mp3/" },
  { k: "shatri", ar: "أبو بكر الشاطري", en: "Abu Bakr al-Shatri", path: "https://verses.quran.com/Shatri/mp3/" },
  { k: "rifai", ar: "هاني الرفاعي", en: "Hani ar-Rifai", path: "https://verses.quran.com/Rifai/mp3/" },
];
export const recitationUrl = (reciter: string, s: number, a: number) =>
  (RECITERS.find((r) => r.k === reciter) || RECITERS[0]).path + pad(s) + pad(a) + ".mp3";

const words: Record<string, [string, string]> = {
  title: ["التلاوة", "Recitation"],
  from: ["من آية", "From verse"],
  to: ["إلى آية", "To verse"],
  each: ["تكرار كل آية", "Repeat each verse"],
  rounds: ["تكرار المقطع", "Repeat the range"],
  speed: ["السرعة", "Speed"],
  play: ["تشغيل", "Play"],
  pause: ["إيقاف مؤقت", "Pause"],
  resume: ["متابعة", "Resume"],
  stop: ["إيقاف", "Stop"],
  reciter: ["القارئ", "Reciter"],
  source: ["الصوت من Quran Foundation", "Audio from Quran Foundation"],
  failed: ["تعذّر تشغيل التلاوة. تحقق من الاتصال.", "The recitation could not play. Check the connection."],
  of: ["من", "of"],
};

export function useRecite({
  lang,
  suras,
  surah,
  pageVerses,
  onVerse,
}: {
  lang: "ar" | "en";
  suras: Sura[];
  surah: number;
  pageVerses: Verse[] | null;
  // Called with "s:a" for the verse playing, or null when it stops.
  onVerse: (ref: string | null, s?: number, a?: number) => void;
}): { panel: ReactNode; bar: ReactNode; playing: string | null; playVerse: (s: number, a: number) => void } {
  const t = (k: keyof typeof words) => words[k][lang === "ar" ? 0 : 1];
  const sura = suras.find((x) => x.n === surah);
  const [from, setFrom] = useState(1);
  const [to, setTo] = useState(1);
  const [each, setEach] = useState(1);
  const [rounds, setRounds] = useState(1);
  const [rate, setRate] = useState(1);
  // The reciter last chosen on this device.
  const [reciter, setReciter] = useState("minshawi");
  useEffect(() => {
    try {
      const k = localStorage.getItem("ala-board-reciter");
      if (k && RECITERS.some((r) => r.k === k)) setReciter(k);
    } catch {}
  }, []);
  const playingReciter = useRef("minshawi");
  const [status, setStatus] = useState<"idle" | "playing" | "paused">("idle");
  const [at, setAt] = useState<{ a: number; i: number; total: number } | null>(null);
  const [error, setError] = useState("");
  const audio = useRef<HTMLAudioElement | null>(null);
  const next = useRef<HTMLAudioElement | null>(null);
  const list = useRef<number[]>([]);
  const index = useRef(0);
  const playingSurah = useRef(surah);

  // While stopped, the range follows the page: its verses of this surah.
  useEffect(() => {
    if (status !== "idle" || !sura) return;
    const here = (pageVerses || []).filter((v) => v.s === surah).map((v) => v.a);
    setFrom(here.length ? Math.min(...here) : 1);
    setTo(here.length ? Math.max(...here) : Math.min(sura.ayas, 7));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surah, pageVerses, sura?.ayas]);

  useEffect(() => {
    if (audio.current) audio.current.playbackRate = rate;
  }, [rate]);
  useEffect(
    () => () => {
      audio.current?.pause();
      audio.current = null;
    },
    [],
  );

  const playIndex = (i: number) => {
    const s = playingSurah.current;
    const a = list.current[i];
    if (a === undefined) return stop();
    index.current = i;
    const el = (audio.current ||= new Audio());
    el.onended = () => playIndex(index.current + 1);
    el.onerror = () => {
      setError(t("failed"));
      stop();
    };
    el.src = recitationUrl(playingReciter.current, s, a);
    el.playbackRate = rate;
    el.play().catch(() => {
      setError(t("failed"));
      stop();
    });
    // Fetch the next verse ahead, so the next one starts without a gap.
    const after = list.current[i + 1];
    if (after !== undefined && after !== a) {
      next.current = new Audio(recitationUrl(playingReciter.current, s, after));
      next.current.preload = "auto";
    }
    setAt({ a, i: i + 1, total: list.current.length });
    onVerse(s + ":" + a, s, a);
  };
  const start = () => {
    if (!sura) return;
    const lo = Math.max(1, Math.min(from, sura.ayas)),
      hi = Math.max(lo, Math.min(to, sura.ayas));
    const seq: number[] = [];
    for (let r = 0; r < rounds; r++)
      for (let a = lo; a <= hi; a++) for (let e = 0; e < each; e++) seq.push(a);
    list.current = seq;
    playingSurah.current = surah;
    playingReciter.current = reciter;
    setError("");
    setStatus("playing");
    playIndex(0);
  };
  // One verse, tapped on the page: with the reciter, repeats and speed chosen
  // in the panel. Tapping the verse that is playing stops it.
  const playVerse = (s: number, a: number) => {
    if (status !== "idle" && playingSurah.current === s && list.current.length === each && list.current[0] === a) return stop();
    list.current = Array.from({ length: each }, () => a);
    playingSurah.current = s;
    playingReciter.current = reciter;
    setError("");
    setStatus("playing");
    playIndex(0);
  };
  const pause = () => {
    audio.current?.pause();
    setStatus("paused");
  };
  const resume = () => {
    audio.current?.play().catch(() => setError(t("failed")));
    setStatus("playing");
  };
  function stop() {
    audio.current?.pause();
    setStatus("idle");
    setAt(null);
    onVerse(null);
  }

  const num = (v: number, set: (n: number) => void, min: number, max: number, label: string) => (
    <label>
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={v}
        disabled={status !== "idle"}
        onChange={(e) => set(Math.min(max, Math.max(min, Math.trunc(+e.target.value) || min)))}
      />
    </label>
  );
  const controls =
    status === "idle" ? (
      <button type="button" className="bd-play" onClick={start} disabled={!sura}>
        ▶ {t("play")}
      </button>
    ) : (
      <>
        {status === "playing" ? (
          <button type="button" onClick={pause} aria-label={t("pause")} title={t("pause")}>
            ⏸
          </button>
        ) : (
          <button type="button" onClick={resume} aria-label={t("resume")} title={t("resume")}>
            ▶
          </button>
        )}
        <button type="button" onClick={stop} aria-label={t("stop")} title={t("stop")}>
          ⏹
        </button>
      </>
    );

  const panel = (
    <section className="bd-recite" aria-label={t("title")}>
      <h2>{t("title")}</h2>
      <label>
        {t("reciter")}
        <select
          value={reciter}
          disabled={status !== "idle"}
          onChange={(e) => {
            setReciter(e.target.value);
            try {
              localStorage.setItem("ala-board-reciter", e.target.value);
            } catch {}
          }}
        >
          {RECITERS.map((r) => (
            <option key={r.k} value={r.k}>
              {lang === "ar" ? r.ar : r.en}
            </option>
          ))}
        </select>
      </label>
      <div className="bd-grid2">
        {num(from, setFrom, 1, sura?.ayas || 1, t("from"))}
        {num(to, setTo, 1, sura?.ayas || 1, t("to"))}
        {num(each, setEach, 1, 20, t("each"))}
        {num(rounds, setRounds, 1, 10, t("rounds"))}
      </div>
      <div className="bd-row">
        <label>
          {t("speed")}
          <select value={rate} onChange={(e) => setRate(+e.target.value)}>
            {[0.6, 0.75, 0.9, 1, 1.25, 1.5].map((r) => (
              <option key={r} value={r}>
                ×{r}
              </option>
            ))}
          </select>
        </label>
        {controls}
      </div>
      {error && (
        <p className="bd-alert" role="alert">
          {error}
        </p>
      )}
      <p className="bd-small">{t("source")}</p>
    </section>
  );
  // A small player over the page while reciting, also when presenting.
  const bar =
    status === "idle" || !at ? null : (
      <div className="bd-player" role="status" aria-live="polite">
        <span>
          {(lang === "ar" ? "سورة " + (suras.find((x) => x.n === playingSurah.current)?.name || "") : suras.find((x) => x.n === playingSurah.current)?.tname) +
            " · " +
            at.a}
          <small>
            {" "}
            ({at.i} {t("of")} {at.total})
          </small>
        </span>
        {controls}
      </div>
    );
  return { panel, bar, playVerse, playing: at && status !== "idle" ? playingSurah.current + ":" + at.a : null };
}
