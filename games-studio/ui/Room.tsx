"use client";
import { useContext, useState, useEffect, useRef } from "react";
import { createClient } from "@supabase/supabase-js";
import QRCode from "qrcode";
import { Locale, Media, title, useT, api } from "./common";
import { useClock } from "./Play";
import { Maximize2, Copy } from "lucide-react";
export default function Room({ initial }: { initial: any }) {
  const [r, set] = useState(initial),
    [busy, wait] = useState(false),
    [error, err] = useState(""),
    [qr, image] = useState(""),
    [online, status] = useState(false),
    [copied, copy] = useState(false);
  const ar = useContext(Locale),
    t = useT(),
    seconds = useClock(r),
    ref = useRef(0),
    rt = initial.realtime;
  const url = location.origin + "/?pin=" + r.pin,
    teams = ["team", "relay"].includes(r.mode),
    names = [t("Copper", "النحاس"), t("Slate", "الأردواز")];
  const lobby = r.stage === "lobby",
    playing = r.stage === "playing",
    done = r.stage === "finished";
  useEffect(() => {
    localStorage.gsRoom = r.id;
    QRCode.toDataURL(url, { width: 190, margin: 2 }).then(image);
  }, [r.id, url]);
  useEffect(() => {
    if (done) return;
    let active = true,
      loading = false,
      repeat = false,
      connected = false;
    async function sync() {
      if (!active) return;
      if (loading) {
        repeat = true;
        return;
      }
      loading = true;
      const rev = ref.current;
      try {
        const d = await api({ op: "sync", id: r.id });
        if (active && ref.current === rev) {
          set(d);
          err("");
        }
      } catch (e: any) {
        if (active) err(e.message);
      } finally {
        loading = false;
        if (repeat) {
          repeat = false;
          sync();
        }
      }
    }
    const client =
      rt &&
      createClient(rt.url, rt.key, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
    const channel = client
      ?.channel("round-" + r.signal)
      .on(
        "postgres_changes",
        {
          schema: "public",
          table: "gs_signals",
          event: "*",
          filter: "key=eq." + r.signal,
        },
        sync,
      )
      .subscribe((state: string) => {
        if (!active) return;
        connected = state === "SUBSCRIBED";
        status(connected);
        if (connected) sync();
      });
    let n = 0;
    const loop = setInterval(
      () => {
        if (!connected || ++n % 3 === 0) sync();
      },
      rt ? 1800 : 650,
    );
    window.addEventListener("online", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      active = false;
      clearInterval(loop);
      window.removeEventListener("online", sync);
      document.removeEventListener("visibilitychange", sync);
      if (channel) {
        client.removeChannel(channel);
        client.realtime.disconnect();
      }
    };
  }, [r.id, r.signal, rt, done]);
  async function act(action: string, player?: string, value?: string) {
    if (busy) return;
    ref.current++;
    wait(true);
    err("");
    try {
      const d = await api({
        op: value ? "respond" : "control",
        id: r.id,
        round: r.round,
        run: r.signal,
        action,
        player,
        value,
      });
      ref.current++;
      set(d);
    } catch (e: any) {
      err(e.message);
    } finally {
      wait(false);
    }
  }
  const button = (op: string, label: string) => (
    <button disabled={busy} className="primary" onClick={() => act(op)}>
      {label}
    </button>
  );
  return (
    <div className="room">
      <section className="panel play">
        <div className="row between">
          <b>{title(r.mode, ar)}</b>
          <span className="chip">
            {done
              ? t("Finished", "انتهت")
              : online
                ? "● Live"
                : t("Refresh sync", "مزامنة دورية")}
          </span>
          {r.host &&
            typeof document.documentElement.requestFullscreen ===
              "function" && (
              <button
                aria-label="Fullscreen"
                onClick={() =>
                  document.fullscreenElement
                    ? document.exitFullscreen()
                    : document.documentElement.requestFullscreen?.()
                }
              >
                <Maximize2 />
              </button>
            )}
        </div>
        <h2>{r.title}</h2>
        {error && <p role="alert">{error}</p>}
        {lobby ? (
          <>
            <p>{t("Room PIN", "رمز الغرفة")}</p>
            <h1 dir="ltr" className="pin">
              {r.pin}
            </h1>
            {r.host ? (
              <>
                {qr && <img className="qr" alt="Room QR" src={qr} />}
                <div className="row">
                  <button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(url);
                        copy(true);
                      } catch {
                        err(url);
                      }
                    }}
                  >
                    <Copy />
                    {copied ? "✓" : t("Invite link", "رابط الدعوة")}
                  </button>
                  {r.roster.length > 0 &&
                    button("start", t("Start game", "ابدأ اللعب"))}
                </div>
              </>
            ) : (
              <p>{t("Waiting for the teacher…", "في انتظار المعلّم…")}</p>
            )}
          </>
        ) : done ? (
          <>
            <h1>{t("Final results", "النتائج النهائية")}</h1>
            <h2>★ {r.roster[0]?.name}</h2>
            {r.host && button("restart", t("Play again", "إعادة اللعب"))}
          </>
        ) : (
          <>
            <div className="chip">
              {r.round + 1} / {r.total} •{" "}
              {playing ? seconds + "s" : t("Paused", "إيقاف مؤقت")}
            </div>
            {playing && (
              <>
                <h2 className="prompt">{r.question.prompt}</h2>
                {r.question.media && <Media src={r.question.media} />}
                {r.mode === "battle" && !r.host && !r.answered && (
                  <form
                    className="row"
                    key={r.round}
                    onSubmit={(e) => {
                      e.preventDefault();
                      act(
                        "answer",
                        undefined,
                        String(new FormData(e.currentTarget).get("word")),
                      );
                    }}
                  >
                    <input
                      dir="auto"
                      aria-label="Word"
                      required
                      name="word"
                      maxLength={120}
                      autoComplete="off"
                    />
                    <button disabled={!seconds || busy}>
                      {t("Submit", "أرسل")}
                    </button>
                  </form>
                )}
                <div className="options">
                  {r.question.choices.map((v: string) => (
                    <button
                      key={v}
                      disabled={busy || r.host || r.answered || !seconds}
                      onClick={() => act("answer", undefined, v)}
                    >
                      {v}
                    </button>
                  ))}
                </div>
                {r.answered && (
                  <p role="status">{t("Answer recorded", "تم تسجيل إجابتك")}</p>
                )}
              </>
            )}
            {r.host && (
              <div className="row">
                {playing
                  ? seconds > 0 && button("pause", t("Pause", "إيقاف"))
                  : button("continue", t("Continue", "استئناف"))}
                {playing &&
                  button(
                    "next",
                    r.round + 1 === r.total
                      ? t("Finish", "النتائج")
                      : t("Next question", "السؤال التالي"),
                  )}
                {button("end", t("End now", "إنهاء الآن"))}
              </div>
            )}
          </>
        )}
      </section>
      <section className="panel">
        <h3>
          {t("Players", "اللاعبون")} · {r.roster.length}
        </h3>
        {teams &&
          names.map((n, j) => {
            let points = r.roster
              .filter((x: any) => x.team === j)
              .reduce((a: number, x: any) => a + x.points, 0);
            return (
              <div key={n}>
                <strong>
                  {n} · {points}
                </strong>
                {r.mode === "relay" && (
                  <progress
                    value={points}
                    max={Math.max(
                      1,
                      r.roster.reduce((a: number, x: any) => a + x.points, 0),
                    )}
                  />
                )}
              </div>
            );
          })}
        {r.roster.map((x: any, i: number) => (
          <div
            className={"line " + (r.player === x.id ? "selected" : "")}
            key={x.id}
          >
            <span>
              {i + 1}. {x.name} {teams && "· " + names[x.team]}{" "}
              {playing && x.answered ? "✓" : ""}
            </span>
            {lobby && r.host ? (
              <span>
                {teams && (
                  <button onClick={() => act("switch", x.id)}>⇆</button>
                )}
                <button
                  aria-label={"Remove " + x.name}
                  onClick={() => act("remove", x.id)}
                >
                  ×
                </button>
              </span>
            ) : (
              <b>{x.points}</b>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
