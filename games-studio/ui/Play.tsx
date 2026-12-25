"use client";
import { useEffect, useState, useContext, useRef } from "react";
import { Locale, api, Media, beep, AudioPractice, useT, title } from "./common";
import { motion } from "framer-motion";
import { Trophy, RotateCcw } from "lucide-react";
import Track from "./Track";
export function useClock(value: any) {
  const [remaining, set] = useState(0);
  useEffect(() => {
    let diff = value.now - Date.now();
    function tick() {
      set(
        Math.max(0, Math.ceil((value.until - Date.now() - diff) / 1000)) || 0,
      );
    }
    tick();
    let timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [value.now, value.until]);
  return remaining;
}
function Grid({
  s,
  i,
  on,
  submit,
}: {
  s: any;
  i: number;
  on: (n: number) => void;
  submit: (v: string) => void;
}) {
  const t = useT(),
    [start, set] = useState<number | null>(null);
  if (s.mode === "search") {
    const { cells, size } = s.extra.grid;
    function tap(j: number) {
      if (start === null || start === j) {
        set(start === j ? null : j);
        return;
      }
      const same = Math.floor(start! / size) === Math.floor(j / size);
      if (!same && start! % size !== j % size) {
        set(j);
        return;
      }
      let a = Math.min(j, start!),
        b = Math.max(j, start!),
        v = "";
      for (; a <= b; a += same ? 1 : size) v += cells[a];
      set(null);
      submit(v);
    }
    return (
      <>
        <p>{t("Tap the first and last letters.", "اختر أول حرف وآخر حرف.")}</p>
        <div
          className="gridboard"
          dir="rtl"
          style={{ gridTemplateColumns: "repeat(" + size + ",1fr)" }}
        >
          {cells.map((v: string, n: number) => (
            <button
              key={n}
              onClick={() => tap(n)}
              className={start === n ? "active" : ""}
            >
              {v}
            </button>
          ))}
        </div>
      </>
    );
  }
  const cells = s.extra.cells.map((c: any) => ({
      ...c,
      xy: c.pos.split(",").map(Number),
    })),
    min = (k: number) => Math.min(...cells.map((c: any) => c.xy[k]));
  return (
    <div
      className="gridboard"
      dir="rtl"
      style={{
        gridTemplateColumns:
          "repeat(" +
          (Math.max(...cells.map((x: any) => x.xy[1])) - min(1) + 1) +
          ",minmax(22px,1fr))",
      }}
    >
      {cells.map(({ pos, xy, links }: any) => {
        const n = links.find((k: number) => s.results[k]),
          start = s.extra.starts.findIndex(
            ([y, x]: number[]) => x === xy[1] && y === xy[0],
          );
        let char = "";
        if (n !== undefined) {
          const [y, x, d] = s.extra.starts[n];
          char = s.results[n].answer[d ? xy[0] - y : xy[1] - x];
        }
        return (
          <button
            key={pos}
            style={{
              gridRow: xy[0] - min(0) + 1,
              gridColumn: xy[1] - min(1) + 1,
            }}
            onClick={() => {
              const j = links.find((k: number) => !s.results[k]);
              if (j !== undefined) on(j);
            }}
            className={links.includes(i) ? "selected" : ""}
          >
            {start >= 0 && <small>{start + 1}</small>}
            {char}
          </button>
        );
      })}
    </div>
  );
}
export default function Play({
  initial,
  exit,
}: {
  initial: any;
  exit: () => void;
}) {
  const t = useT(),
    ar = useContext(Locale),
    [s, set] = useState(initial),
    m = s.mode;
  const pick = ["wheel", "boxes", "match", "memory"].includes(m);
  const [idx, select] = useState(pick ? -1 : s.order[0]),
    [reveal, show] = useState(false),
    [tiles, setTiles] = useState<number[]>([]),
    [value, input] = useState(""),
    [err, error] = useState(""),
    [busy, wait] = useState(false),
    [back, flip] = useState(-1),
    [angle, rotate] = useState(0);
  const left = s.order.filter((x: number) => !s.results[x]),
    i = idx >= 0 ? idx : left[0],
    part = s.parts[i],
    n = s.parts.length,
    count = n - left.length,
    remaining = useClock(s),
    feedback = s.results[idx],
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    localStorage.gsSolo = s.id;
    if (s.done) delete localStorage.gsSolo;
    return () => clearTimeout(timer.current);
  }, [s.id, s.done]);
  useEffect(() => {
    if (s.done || !left.length) return;
    const timer = setTimeout(
      () => {
        if (!busy) answer("", left[0]);
      },
      Math.max(0, s.until - s.now) + 200,
    );
    return () => clearTimeout(timer);
  }, [s, busy]);
  async function answer(v: string, index = i) {
    if (busy || s.done || s.results[index]) return;
    wait(true);
    error("");
    try {
      const a = await api({ op: "answer", id: s.id, index, value: v });
      select(index);
      set(a);
      beep(a.results[index].ok);
    } catch (e: any) {
      error(e.message);
    } finally {
      wait(false);
    }
  }
  function next() {
    select(pick ? -1 : left[0]);
    flip(-1);
    input("");
    show(false);
    setTiles([]);
  }
  const labels = ["cards", "random"].includes(m);
  const turn = (x: number) => {
    select(x);
    input("");
    setTiles([]);
  };
  const wheel = () => {
    wait(true);
    const j = left[0],
      pos = s.order
        .slice()
        .sort((a: number, b: number) => a - b)
        .indexOf(j);
    rotate(360 * (Math.floor(angle / 360) + 4) + 360 - ((pos + 0.5) * 360) / n);
    timer.current = setTimeout(
      () => {
        turn(j);
        wait(false);
      },
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 5 : 1350,
    );
  };
  return (
    <section className="panel play">
      <div className="row between">
        <b>{title(m, ar)}</b>
        <span>
          {count} / {n}
        </span>
        <b className="chip">◷ {remaining}s</b>
        <strong>★ {s.points}</strong>
      </div>
      <progress max={n} value={count} />
      <h2>{s.title}</h2>
      {m === "race" && <Track ratio={count / n} label={s.title} />}
      {err && <p role="alert">{err}</p>}
      {s.done ? (
        <>
          <Trophy className="cup" />
          <h1>
            {s.points} {t("points", "نقطة")}
          </h1>
          <p>
            {Object.values(s.results).filter((x: any) => x.ok).length} / {n}{" "}
            {t("correct", "صحيحة")}
          </p>
          <div className="list">
            {s.parts.map((x: any, k: number) => (
              <div className="line" key={k}>
                <span>{x.prompt}</span>
                <b>
                  {s.results[k]?.ok ? "✓" : "✕"} {s.results[k]?.answer || "—"}
                </b>
              </div>
            ))}
          </div>
          <button className="primary" onClick={exit}>
            {t("Back to library", "المكتبة")}
          </button>
        </>
      ) : (
        <>
          {m === "wheel" && idx < 0 && (
            <div className="spin">
              <div
                className="disk"
                style={{
                  transform: "rotate(" + angle + "deg)",
                  background:
                    "conic-gradient(" +
                    s.parts
                      .map(
                        (_: any, k: number) =>
                          (s.results[k]
                            ? "#aaa"
                            : ["#125640", "#30756a", "#465676", "#11533e"][
                                k % 4
                              ]) +
                          " " +
                          (k * 360) / n +
                          "deg " +
                          ((k + 1) * 360) / n +
                          "deg",
                      )
                      .join(",") +
                    ")",
                }}
              >
                {s.parts.map((_: any, k: number) => (
                  <span
                    key={k}
                    style={{
                      transform:
                        "rotate(" +
                        ((k + 0.5) * 360) / n +
                        "deg) translateY(-96px)",
                    }}
                  >
                    {k + 1}
                  </span>
                ))}
              </div>
              <button disabled={busy} className="primary" onClick={wheel}>
                {t("Spin", "أدر العجلة")}
              </button>
            </div>
          )}
          {m === "boxes" && idx < 0 && (
            <div className="options">
              {s.parts.map((_: any, k: number) => (
                <button
                  className="box"
                  disabled={!!s.results[k]}
                  key={k}
                  onClick={() => turn(k)}
                >
                  {s.results[k] ? "✓" : k + 1}
                </button>
              ))}
            </div>
          )}
          {["memory", "match"].includes(m) && (
            <div className="pairs">
              {[s.order, s.extra.choices].map((items: any[], side) => (
                <div key={side}>
                  {items.map((v: any, k: number) => {
                    const used = side
                        ? Object.values(s.results).some(
                            (x: any) => x.answer === v,
                          )
                        : s.results[v],
                      selected = side ? back === k : idx === v;
                    return (
                      <button
                        key={k}
                        disabled={
                          busy || !!used || !!feedback || (!!side && idx < 0)
                        }
                        className={selected ? "selected" : ""}
                        onClick={() => {
                          if (side) {
                            flip(k);
                            answer(v);
                          } else turn(v);
                        }}
                      >
                        {used ? "✓ " : ""}
                        {m === "memory" && !selected && !used
                          ? "?"
                          : side
                            ? v
                            : s.parts[v].prompt}
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
          {idx >= 0 && (
            <motion.div
              key={i}
              initial={{ opacity: 0.5 }}
              animate={{ opacity: 1 }}
            >
              {part.media && <Media src={part.media} />}
              {labels ? (
                <button
                  className={"cardface " + (reveal ? "selected" : "")}
                  onClick={() => show(!reveal)}
                >
                  {reveal ? part.back : part.prompt}
                  <RotateCcw />
                </button>
              ) : (
                <h2 className="prompt" dir="auto">
                  {m === "cross" ? i + 1 + ". " : ""}
                  {part.prompt}
                </h2>
              )}
              {part.hint && (
                <details>
                  <summary>{t("Hint", "تلميح")}</summary>
                  {part.hint}
                </details>
              )}
              {feedback ? (
                <div className={feedback.ok ? "success" : "oops"} role="status">
                  {feedback.ok ? "✓" : "✕"} {feedback.answer} ·{" "}
                  {feedback.feedback}{" "}
                  <button onClick={next}>{t("Next", "التالي")}</button>
                </div>
              ) : (
                <fieldset disabled={busy}>
                  {["search", "cross"].includes(m) && (
                    <Grid s={s} i={i} on={turn} submit={answer} />
                  )}
                  {["write", "cross", "finish"].includes(m) && (
                    <form
                      className="row"
                      onSubmit={(e) => {
                        e.preventDefault();
                        answer(value);
                      }}
                    >
                      <input
                        required
                        dir="auto"
                        aria-label="Answer"
                        value={value}
                        onChange={(e) => input(e.target.value)}
                      />
                      <button className="primary">{t("Check", "تحقق")}</button>
                    </form>
                  )}
                  {!!part.tiles.length && (
                    <>
                      <div className="tiles">
                        <h2>
                          {tiles
                            .map((k) => part.tiles[k])
                            .join(m === "spell" ? "" : " ") || "…"}
                        </h2>
                        <button onClick={() => setTiles(tiles.slice(0, -1))}>
                          ⌫
                        </button>
                      </div>
                      <div className="row">
                        {part.tiles.map((v: string, k: number) => (
                          <button
                            className="tile"
                            disabled={tiles.includes(k)}
                            key={k}
                            onClick={() => setTiles([...tiles, k])}
                          >
                            {v}
                          </button>
                        ))}
                      </div>
                      <button
                        disabled={tiles.length !== part.tiles.length}
                        onClick={() =>
                          answer(
                            tiles
                              .map((k) => part.tiles[k])
                              .join(m === "spell" ? "" : " "),
                          )
                        }
                      >
                        {t("Check", "تحقق")}
                      </button>
                    </>
                  )}
                  {m === "drag" && (
                    <div
                      className="target"
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        e.preventDefault();
                        const text = e.dataTransfer.getData("text/plain");
                        if (part.choices.includes(text)) answer(text);
                      }}
                    >
                      {t(
                        "Drop your answer here or tap a word",
                        "اسحب الإجابة هنا أو اضغط على كلمة",
                      )}
                    </div>
                  )}
                  <div className={"options " + m}>
                    {(m === "groups" ? s.extra.choices : part.choices).map(
                      (v: string, k: number) => (
                        <button
                          key={k}
                          draggable={m === "drag"}
                          onDragStart={(e) =>
                            e.dataTransfer.setData("text/plain", v)
                          }
                          onClick={() => answer(v)}
                        >
                          {v}
                        </button>
                      ),
                    )}
                  </div>
                </fieldset>
              )}
            </motion.div>
          )}
          {["cards", "write", "listen", "random"].includes(m) && (
            <AudioPractice />
          )}
        </>
      )}
    </section>
  );
}
