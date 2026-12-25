"use client";
import { useState, useContext } from "react";
import { Locale, api, Media, title, useT } from "./common";
import {
  type Question,
  type Content,
  blank,
  fresh,
  allowed,
} from "../lib/schema";
import {
  Plus,
  Trash2,
  Save,
  Upload,
  Download,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import Papa from "papaparse";
export function download(name: string, content: string) {
  const url = URL.createObjectURL(
    new Blob([content], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
export default function Builder({
  initial,
  home,
  finish,
}: {
  initial: any;
  home: any;
  finish: (id: string) => void;
}) {
  const [c, set] = useState<Content>(initial.content || blank()),
    [message, say] = useState(""),
    [busy, wait] = useState(false),
    [bank, saveBank] = useState(home.bank),
    [files, media] = useState(home.media);
  const t = useT(),
    ar = useContext(Locale),
    q = c.questions;
  function patch(x: Partial<Content>) {
    set({ ...c, ...x });
  }
  const change = (i: number, x: Partial<Question>) =>
    patch({
      questions: q.map((item, j) => (i === j ? { ...item, ...x } : item)),
    });
  const move = (i: number, k: number) => {
    const arr = q.slice();
    arr.splice(k, 0, ...arr.splice(i, 1));
    patch({ questions: arr });
  };
  async function action(op: string) {
    wait(true);
    say("");
    try {
      const r = await api({
        op,
        id: initial.id,
        version: initial.version,
        content: c,
      });
      if (op === "save") finish(r.id);
      else {
        saveBank([{ content: c }, ...bank]);
        say(t("Added to bank", "تم الحفظ بالبنك"));
      }
    } catch (e: any) {
      say(e.message);
    } finally {
      wait(false);
    }
  }
  async function upload(f?: File) {
    if (!f) return;
    wait(true);
    try {
      if (f.size > 2500000) throw Error("Max 2.5 MB");
      const { ref } = await api({}, f);
      media([{ name: f.name, ref }, ...files]);
      say(t("Select the file under a question.", "اختر الملف أسفل السؤال."));
    } catch (e: any) {
      say(e.message);
    } finally {
      wait(false);
    }
  }
  async function load(f?: File) {
    if (!f) return;
    try {
      if (f.size > 500000) throw Error("Max 500 KB");
      const json = f.name.endsWith(".json") ? JSON.parse(await f.text()) : null;
      let values = json?.questions;
      if (!values) {
        let raw: any[];
        if (f.name.endsWith(".xlsx")) {
          const read = (await import("read-excel-file")).default;
          const [keys, ...data] = await read(f);
          raw = data.map((row) =>
            Object.fromEntries(keys.map((k, i) => [String(k), row[i]])),
          );
        } else
          raw = Papa.parse(await f.text(), {
            header: true,
            skipEmptyLines: true,
          }).data;
        values = raw.map((x) => ({
          prompt: x.prompt,
          answer: x.answer,
          wrong: String(x.wrong || "")
            .split("|")
            .filter(Boolean),
          group: x.group,
          hint: x.hint,
          feedback: x.feedback,
        }));
      }
      if (
        !Array.isArray(values) ||
        !values.length ||
        values.length > 30 ||
        !values.every((x) => x?.prompt && x.answer)
      )
        throw Error();
      const questions = values.map((x) => ({
        ...fresh(),
        ...Object.fromEntries(
          ["prompt", "answer", "group", "hint", "feedback"].map((k) => [
            k,
            String(x[k] || ""),
          ]),
        ),
        wrong: Array.isArray(x.wrong) ? x.wrong.map(String) : [],
        accept: Array.isArray(x.accept) ? x.accept.map(String) : [],
        media: files.some((m: any) => m.ref === x.media) ? x.media : "",
      }));
      const base = blank();
      if (json)
        for (const k of Object.keys(base) as (keyof Content)[])
          if (k !== "questions" && typeof json[k] === typeof base[k])
            Object.assign(base, { [k]: json[k] });
      set({ ...(json ? base : c), questions, visibility: "Private" });
      say(t("Imported as private", "تم الاستيراد كمسودة خاصة"));
    } catch {
      say("Check format • prompt,answer,wrong,group,hint,feedback");
    }
  }
  const modes =
    q.length > 1 && q.every((x) => x.answer.trim() && x.prompt.trim())
      ? allowed(q)
      : [];
  return (
    <>
      <div className="row between">
        <h1>{t("Game builder", "محرر الألعاب")}</h1>
        <button
          disabled={busy}
          className="primary"
          onClick={() => action("save")}
        >
          <Save />
          {t("Save game", "حفظ اللعبة")}
        </button>
      </div>
      <div className="builder">
        <div className="stack">
          <div className="panel stack">
            <label>
              {t("Game title", "اسم اللعبة")}
              <input
                dir="auto"
                value={c.title}
                onChange={(e) => patch({ title: e.target.value })}
              />
            </label>
            <div className="fields">
              {(["subject", "level", "age"] as const).map((k, i) => (
                <label key={k}>
                  {t(k, ["المادة", "المستوى", "العمر"][i])}
                  <input
                    value={c[k]}
                    onChange={(e) => patch({ [k]: e.target.value })}
                  />
                </label>
              ))}
            </div>
            <div className="fields">
              {(["seconds", "points", "tries"] as const).map((k, i) => (
                <label key={k}>
                  {t(
                    ["Seconds per item", "Points per item", "Task attempts"][i],
                    ["ثوانٍ للسؤال", "نقاط السؤال", "محاولات الواجب"][i],
                  )}
                  <input
                    type="number"
                    min="1"
                    value={c[k]}
                    onChange={(e) => patch({ [k]: +e.target.value })}
                  />
                </label>
              ))}
            </div>
            <div className="row">
              <label>
                {t("Visibility", "الظهور")}
                <select
                  value={c.visibility}
                  onChange={(e) => patch({ visibility: e.target.value })}
                >
                  {["Private", "Academy", "Public"].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={c.strict}
                  onChange={(e) => patch({ strict: e.target.checked })}
                />
                {t("Require exact vowel marks", "اشتراط التشكيل")}
              </label>
            </div>
            {initial.versions?.length > 1 && (
              <select
                defaultValue=""
                aria-label="Restore"
                onChange={async (e) => {
                  if (!e.target.value) return;
                  try {
                    set(
                      (
                        await api({
                          op: "get",
                          id: initial.id,
                          version: +e.target.value,
                        })
                      ).content,
                    );
                  } catch (e: any) {
                    say(e.message);
                  }
                }}
              >
                <option value="">{t("Load version", "استعادة إصدار")}</option>
                {initial.versions.map((v: number) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            )}
          </div>
          {q.map((item, i) => (
            <section key={i} className="panel stack">
              <div className="row between">
                <strong>
                  {t("Question", "سؤال")} {i + 1}
                </strong>
                <div className="row">
                  <button
                    aria-label="Up"
                    disabled={!i}
                    onClick={() => move(i, i - 1)}
                  >
                    <ArrowUp />
                  </button>
                  <button
                    aria-label="Down"
                    disabled={i === q.length - 1}
                    onClick={() => move(i, i + 1)}
                  >
                    <ArrowDown />
                  </button>
                  <button
                    aria-label="Delete"
                    disabled={q.length < 3}
                    onClick={() =>
                      patch({ questions: q.filter((_, k) => k !== i) })
                    }
                  >
                    <Trash2 />
                  </button>
                </div>
              </div>
              <div className="fields">
                {(
                  ["prompt", "answer", "group", "hint", "feedback"] as const
                ).map((k, j) => (
                  <label key={k}>
                    {t(
                      ["Prompt", "Correct answer", "Group", "Hint", "Feedback"][
                        j
                      ],
                      [
                        "السؤال",
                        "الإجابة الصحيحة",
                        "التصنيف",
                        "التلميح",
                        "التعليق",
                      ][j],
                    )}
                    <input
                      dir="auto"
                      value={item[k]}
                      onChange={(e) => change(i, { [k]: e.target.value })}
                    />
                  </label>
                ))}
                {(["wrong", "accept"] as const).map((k, j) => (
                  <label key={k}>
                    {t(
                      j ? "Also accept • use |" : "Distractors • use |",
                      j ? "بدائل صحيحة بفاصل |" : "مشتتات بفاصل |",
                    )}
                    <input
                      dir="auto"
                      value={item[k].join("|")}
                      onChange={(e) =>
                        change(i, {
                          [k]: e.target.value ? e.target.value.split("|") : [],
                        })
                      }
                    />
                  </label>
                ))}
                <label>
                  {t("Media", "الوسائط")}
                  <select
                    value={item.media}
                    onChange={(e) => change(i, { media: e.target.value })}
                  >
                    <option value="">—</option>
                    {files.map((x: any) => (
                      <option key={x.ref} value={x.ref}>
                        {x.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              {item.media && <Media src={item.media} />}
            </section>
          ))}
          <button
            disabled={q.length >= 30}
            onClick={() => patch({ questions: [...q, fresh()] })}
          >
            <Plus />
            {t("Add question", "أضف سؤالًا")}
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() => action("save")}
          >
            {t("Save game", "حفظ اللعبة")}
          </button>
        </div>
        <aside className="panel stack">
          {message && <p role="status">{message}</p>}
          <h3>
            {t("Compatible templates", "القوالب المتاحة")} · {modes.length}
          </h3>
          <div className="row">
            {modes
              .filter((m) => !home.org.disabled?.includes(m))
              .map((m) => (
                <span key={m} className="chip">
                  {title(m, ar)}
                </span>
              ))}
          </div>
          <h3>{t("Question bank", "بنك الأسئلة")}</h3>
          <button disabled={busy} onClick={() => action("bank")}>
            {t("Save set to bank", "حفظ المجموعة في البنك")}
          </button>
          {bank.map((b: any, i: number) => (
            <details key={i}>
              <summary>{b.content.title}</summary>
              {b.content.questions.map((x: Question, j: number) => (
                <button
                  key={j}
                  disabled={q.length >= 30}
                  onClick={() => patch({ questions: [...q, x] })}
                >
                  + {x.prompt}
                </button>
              ))}
            </details>
          ))}
          <label className="upload">
            <Upload />
            {t("Upload media", "رفع وسائط")}
            <input
              type="file"
              accept="image/png,image/webp,image/jpeg,audio/mpeg,audio/ogg,audio/webm,video/mp4"
              onChange={(e) => upload(e.target.files?.[0])}
            />
          </label>
          <small>
            PNG · JPG · WebP · MP3 · OGG · WebM audio · MP4 · 2.5 MB
          </small>
          <label className="upload">
            <Upload />
            {t("Import", "استيراد")} CSV / XLSX / JSON
            <input
              type="file"
              accept=".csv,.xlsx,.json"
              onChange={(e) => load(e.target.files?.[0])}
            />
          </label>
          <small dir="ltr">prompt,answer,wrong,group,hint,feedback</small>
          <button
            onClick={() => download("game.json", JSON.stringify(c, null, 2))}
          >
            <Download />
            JSON
          </button>
        </aside>
      </div>
    </>
  );
}
