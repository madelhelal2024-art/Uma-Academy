"use client";
import { createContext, useContext, useState, useRef, useEffect } from "react";
import { Mic, Volume2, VolumeX } from "lucide-react";
import { modes, type Mode } from "../lib/schema";
export const Locale = createContext(false);
export function useT() {
  const ar = useContext(Locale);
  return (en: string, a: string) => (ar ? a : en);
}
export const title = (mode: string, ar: boolean) =>
  modes[mode as Mode]?.[ar ? 1 : 0] || mode;
export async function api(p: any, file?: File) {
  const form = new FormData();
  if (file) form.set("media", file);
  const res = await fetch("/api/game", {
    method: "POST",
    headers: {
      "x-studio": "1",
      ...(!file ? { "content-type": "application/json" } : {}),
    },
    body: file ? form : JSON.stringify(p),
  });
  const data = await res.json();
  if (!res.ok) throw Error(data.error || "Request failed");
  return data;
}
export function Media({ src }: { src: string }) {
  const [kind, id] = src.split(":"),
    url = "/api/media?id=" + id,
    t = useT();
  const el = useRef<HTMLMediaElement | null>(null);
  if (!id) return null;
  if (kind === "image")
    return (
      <img
        className="asset"
        src={url}
        alt={t("Question image", "صورة السؤال")}
      />
    );
  const Tag = kind === "audio" ? "audio" : "video";
  return (
    <div className="row">
      <Tag
        key={id}
        className="asset"
        ref={(node) => {
          el.current = node;
        }}
        controls
        src={url}
      />
      <select
        aria-label="Speed"
        defaultValue="1"
        onChange={(e) => {
          if (el.current) el.current.playbackRate = +e.target.value;
        }}
      >
        {[0.5, 0.75, 1, 1.25, 1.5].map((n) => (
          <option key={n} value={n}>
            {n}×
          </option>
        ))}
      </select>
    </div>
  );
}
export function AudioPractice() {
  const t = useT(),
    rec = useRef<MediaRecorder | null>(null),
    [url, setUrl] = useState(""),
    [active, set] = useState(false),
    [error, err] = useState(false);
  useEffect(
    () => () => {
      rec.current?.stream.getTracks().forEach((x) => x.stop());
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  async function record() {
    if (active) {
      rec.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const r = (rec.current = new MediaRecorder(stream));
      const parts: Blob[] = [];
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setUrl(URL.createObjectURL(new Blob(parts, { type: r.mimeType })));
        set(false);
      };
      r.start();
      set(true);
      setTimeout(() => {
        if (r.state === "recording") r.stop();
      }, 20000);
    } catch {
      err(true);
    }
  }
  return (
    <div className="row">
      <button onClick={record}>
        <Mic />
        {active
          ? t("Stop", "إيقاف")
          : t("Practise • local only", "سجّل نطقك على جهازك فقط")}
      </button>
      {url && <audio controls src={url} />}
      {error && t("Microphone unavailable", "الميكروفون غير متاح")}
    </div>
  );
}
let sound: AudioContext | undefined;
export function beep(ok: boolean) {
  if (localStorage.gsSilent === "1" || !window.AudioContext) return;
  try {
    sound ??= new AudioContext();
    const o = sound.createOscillator(),
      g = sound.createGain();
    o.frequency.value = ok ? 660 : 220;
    g.gain.value = 0.045;
    o.connect(g);
    g.connect(sound.destination);
    o.start();
    g.gain.exponentialRampToValueAtTime(0.001, sound.currentTime + 0.26);
    o.stop(sound.currentTime + 0.27);
  } catch {}
}
export function AudioSwitch() {
  const [muted, set] = useState(false),
    t = useT();
  useEffect(() => set(localStorage.gsSilent === "1"), []);
  return (
    <button
      aria-label={t("Toggle sound", "الصوت")}
      onClick={() => {
        localStorage.gsSilent = muted ? "0" : "1";
        set(!muted);
        if (muted) beep(true);
      }}
    >
      {muted ? <VolumeX /> : <Volume2 />}
    </button>
  );
}
export function Art({ n = 0, hero = false }: { n?: number; hero?: boolean }) {
  const palettes = [
    ["#e6edd1", "#9a7726", "#813829"],
    ["#d7ebe4", "#23786c", "#15494b"],
    ["#e2e4f7", "#7275b1", "#363e79"],
    ["#f6eac7", "#da9941", "#0d4131"],
  ];
  const [bg, mid, dark] = palettes[n % 4];
  return (
    <svg
      viewBox="0 0 320 152"
      className={hero ? "heroart" : "art"}
      aria-hidden="true"
      direction="ltr"
    >
      {!hero && <rect width="320" height="152" fill={bg} />}
      <circle cx="160" cy="78" r="65" fill={mid} opacity=".13" />
      {[24, 60, 256, 289].map((x, i) => (
        <path
          key={x}
          transform={
            "translate(" +
            x +
            " " +
            [98, 31, 119, 45][i] +
            ") scale(" +
            (i % 2 ? 0.75 : 1) +
            ")"
          }
          d="M0 -11 Q1 -1 10 0 Q1 1 0 11 Q-1 1 -10 0 Q-1 -1 0 -11Z"
          fill={i % 2 ? "#f1b454" : mid}
        />
      ))}
      <ellipse cx="160" cy="133" rx="87" ry="7" opacity=".12" fill={dark} />
      {hero || n % 4 === 1 ? (
        <>
          {["بَ", "تُ", "أَ"].map((l, i) => (
            <g
              key={i}
              transform={
                [
                  "translate(65 49) rotate(-14)",
                  "translate(182 30) rotate(13)",
                  "translate(120 23) rotate(-4)",
                ][i]
              }
            >
              <rect width="79" height="93" y="5" rx="14" fill={dark} />
              <rect
                width="79"
                height="93"
                rx="14"
                stroke={bg}
                strokeWidth="2"
                fill={[mid, "#f4b955", "#fff9ee"][i]}
              />
              <text
                x="39"
                y="64"
                textAnchor="middle"
                fontFamily="Arial"
                fontSize="50"
                fontWeight="700"
                fill={i === 2 ? dark : "white"}
              >
                {l}
              </text>
            </g>
          ))}
        </>
      ) : n % 4 === 0 ? (
        <g transform="translate(0 4)">
          <path
            d="M71 42L160 51 249 42 249 119Q194 108 160 126Q122 109 71 119Z"
            fill={dark}
          />
          <path
            d="M78 31Q125 19 160 43Q202 20 242 31V111Q196 99 160 119Q119 100 78 111Z"
            fill="#fffdf7"
            stroke={mid}
            strokeWidth="3"
          />
          <path d="M160 43V119" stroke={mid} strokeWidth="3" />
          {[45, 58, 71, 84].map((x) => (
            <path
              key={x}
              d={"M94 " + x + "q22 -4 48 5"}
              stroke={mid}
              strokeWidth="4"
              strokeLinecap="round"
              opacity=".52"
            />
          ))}
          <text x="197" y="85" textAnchor="middle" fontSize="48" fill={dark}>
            ب
          </text>
          <path d="M214 26V62L222 55 230 62V27Z" fill="#eab151" />
        </g>
      ) : n % 4 === 2 ? (
        <>
          <path
            d="M99 24h89q16 0 16 16v35q0 16 -16 16h-50l-31 19 4-19h-12q-16 0-16-16V40q0-16 16-16"
            fill={dark}
          />
          <text x="144" y="69" fontSize="29" textAnchor="middle" fill="white">
            أَهْلًا
          </text>
          <path
            d="M177 65h47q18 0 18 18v11q0 18-18 18l6 15-25-15h-28q-18 0-18-18V83q0-18 18-18"
            fill={mid}
            stroke="#fff"
            strokeWidth="3"
          />
          {[183, 200, 217].map((x) => (
            <circle key={x} cx={x} cy="89" r="5" fill="white" />
          ))}
        </>
      ) : (
        <>
          <path d="M94 131V80Q94 45 160 16Q226 45 226 80V131Z" fill={mid} />
          <path d="M107 131V80Q107 51 160 31Q213 51 213 80V131Z" fill={dark} />
          <text
            x="160"
            y="101"
            textAnchor="middle"
            fill="#fff6d6"
            fontSize="42"
          >
            ا و ي
          </text>
        </>
      )}
    </svg>
  );
}
