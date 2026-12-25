"use client";
import { useContext, useState } from "react";
import { Locale, title, useT } from "./common";
import { download } from "./Builder";
import { limits, modes } from "../lib/schema";
type Props = {
  d: any;
  view: string;
  run: (p: any) => void;
  start: (x: any) => void;
};
export default function Manage({ d, view, run, start }: Props) {
  const ar = useContext(Locale),
    t = useT(),
    me = d.me,
    root = me.role === "super",
    can = me.role !== "student";
  const [org, set] = useState(me.org),
    orgs = root ? d.orgs : [d.org],
    o = orgs.find((x: any) => x.id === org),
    plans = Object.keys(limits);
  const submit = (op: string) => (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    run({
      op,
      org,
      ...Object.fromEntries(f),
      members: f.getAll("members"),
      disabled: f.getAll("disabled"),
    });
  };
  const selectOrg = root && (
    <select
      aria-label="Organization"
      value={org}
      onChange={(e) => set(e.target.value)}
    >
      {orgs.map((x: any) => (
        <option key={x.id} value={x.id}>
          {x.name}
        </option>
      ))}
    </select>
  );
  if (view === "results") {
    const points = d.results.reduce((n: number, x: any) => n + x.points, 0);
    return (
      <div className="stack">
        <div className="row between">
          <h1>{t("Results", "النتائج")}</h1>
          <button
            onClick={() =>
              download(
                "learning-events.json",
                JSON.stringify(
                  d.results.map((x: any) => ({
                    id: x.id,
                    actor: {
                      account: { homePage: location.origin, name: x.owner },
                    },
                    verb: { id: "http://adlnet.gov/expapi/verbs/completed" },
                    object: { id: location.origin + "/?game=" + x.game },
                    timestamp: new Date(x.created).toISOString(),
                    result: {
                      completion: true,
                      score: { raw: x.points, max: x.max, min: 0 },
                    },
                  })),
                  null,
                  2,
                ),
              )
            }
          >
            xAPI JSON ↓
          </button>
        </div>
        <div className="cards">
          {[
            t("Attempts", "المحاولات"),
            t("Points", "النقاط"),
            t("Perfect scores", "درجات كاملة"),
            t("Games played", "ألعاب تم لعبها"),
          ].map((l, i) => (
            <div className="panel" key={l}>
              <p>{l}</p>
              <h2>
                {
                  [
                    d.results.length,
                    points,
                    d.results.filter((x: any) => x.points === x.max).length,
                    new Set(d.results.map((x: any) => x.game)).size,
                  ][i]
                }
              </h2>
            </div>
          ))}
        </div>
        <section className="panel">
          <h3>{t("Latest attempts", "أحدث المحاولات")}</h3>
          {d.results.map((x: any) => (
            <div className="line" key={x.id}>
              <div>
                <b>{x.title}</b>
                <p>
                  {title(x.mode, ar)} · {x.name} ·{" "}
                  {new Date(x.created).toLocaleString()}
                </p>
              </div>
              <strong>
                {x.points} / {x.max} {x.points === x.max ? "★" : ""}
              </strong>
            </div>
          ))}
        </section>
      </div>
    );
  }
  if (view === "classes")
    return (
      <div className="stack">
        <h1>{t("Classroom", "الفصل الدراسي")}</h1>
        {can && (
          <form onSubmit={submit("class")} className="panel stack">
            <h3>{t("New class", "فصل جديد")}</h3>
            <input
              name="name"
              required
              placeholder={t("Class name", "اسم الفصل")}
            />
            <div className="row">
              {d.users
                .filter(
                  (x: any) =>
                    x.role === "student" && x.active && x.org === me.org,
                )
                .map((x: any) => (
                  <label key={x.id}>
                    <input type="checkbox" name="members" value={x.id} />
                    {x.name}
                  </label>
                ))}
            </div>
            <button>{t("Create class", "إنشاء الفصل")}</button>
          </form>
        )}
        {d.classes.map((cl: any) => (
          <section className="panel" key={cl.id}>
            <h2>
              {cl.name} {can && "· " + cl.members.length}
            </h2>
            {d.tasks
              .filter((x: any) => x.classroom === cl.id)
              .map((a: any) => (
                <div className="line" key={a.id}>
                  <div>
                    <b>{a.title}</b> · {title(a.mode, ar)}
                    <p>
                      {a.tries} {t("attempts", "محاولات")}
                    </p>
                  </div>
                  {a.closed ? (
                    t("Closed", "مغلق")
                  ) : can ? (
                    <button onClick={() => run({ op: "close", id: a.id })}>
                      {t("Close task", "إنهاء الواجب")}
                    </button>
                  ) : (
                    <button
                      disabled={!d.games.some((g: any) => g.id === a.game)}
                      onClick={() => start(a)}
                    >
                      {t("Play", "العب")}
                    </button>
                  )}
                </div>
              ))}
          </section>
        ))}
        {can && (
          <p>
            {t(
              "To assign an activity, open one of your games and select a class.",
              "لإضافة واجب افتح إحدى ألعابك واختر الفصل.",
            )}
          </p>
        )}
      </div>
    );
  if (view === "users")
    return (
      <div className="stack">
        <div className="row between">
          <h1>{t("People", "الحسابات")}</h1>
          {selectOrg}
        </div>
        <form className="panel fields" onSubmit={submit("account")}>
          <label>
            {t("Display name", "الاسم")}
            <input required name="name" />
          </label>
          <label>
            {t("Email", "البريد")}
            <input type="email" name="email" required />
          </label>
          <label>
            {t("Temporary password", "كلمة مرور مؤقتة")}
            <input
              minLength={12}
              name="password"
              type="password"
              autoComplete="new-password"
              required
            />
          </label>
          <label>
            {t("Role", "الدور")}
            <select name="role">
              <option>student</option>
              <option>teacher</option>
              {root && <option>admin</option>}
            </select>
          </label>
          <button className="primary">
            {t("Create account", "إنشاء حساب")}
          </button>
        </form>
        <section className="panel">
          {d.users
            .filter((x: any) => x.org === org)
            .map((x: any) => (
              <div key={x.id} className="line">
                <span>
                  <b>
                    {x.name} · {x.role}
                  </b>
                  <p>{x.email}</p>
                </span>
                {x.id !== me.id &&
                  x.role !== "super" &&
                  (root || x.role !== "admin") && (
                    <button onClick={() => run({ op: "disable", id: x.id })}>
                      {x.active ? t("Disable", "تعطيل") : t("Enable", "تفعيل")}
                    </button>
                  )}
              </div>
            ))}
        </section>
      </div>
    );
  return (
    <div className="stack" key={o.id + o.plan}>
      <div className="row between">
        <h1>{t("Organizations", "المؤسسات")}</h1>
        {selectOrg}
      </div>
      {root && (
        <form className="panel row" onSubmit={submit("organization")}>
          <input
            name="name"
            required
            placeholder={t("New organization", "مؤسسة جديدة")}
          />
          <button>{t("Create", "إنشاء")}</button>
        </form>
      )}
      <form className="panel stack" onSubmit={submit("settings")}>
        <div className="fields">
          <label>
            {t("Academy", "الأكاديمية")}
            <input required name="name" defaultValue={o.name} />
          </label>
          <label>
            {t("Accent", "لون الهوية")}
            <input type="color" name="color" defaultValue={o.color} />
          </label>
          <label>
            {t("Plan", "الخطة")}
            <select name="plan" defaultValue={o.plan} disabled={!root}>
              {plans.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        </div>
        <p>
          {limits[o.plan].join(" / ")} ·{" "}
          {t(
            "games / students / players per room / MB",
            "ألعاب / طلاب / لاعبون بالغرفة / ميجابايت",
          )}
        </p>
        {root && (
          <details>
            <summary>{t("Disable templates", "تعطيل قوالب")}</summary>
            <div className="fields">
              {Object.keys(modes).map((x) => (
                <label key={x}>
                  <input
                    type="checkbox"
                    name="disabled"
                    value={x}
                    defaultChecked={o.disabled?.includes(x)}
                  />
                  {title(x, ar)}
                </label>
              ))}
            </div>
          </details>
        )}
        <button className="primary">
          {t("Save settings", "حفظ الإعدادات")}
        </button>
      </form>
      {org === me.org && (
        <form className="panel stack" onSubmit={submit("sandbox")}>
          <h3>
            {t(
              "Billing simulator • no charge or plan change",
              "محاكاة الفواتير دون دفع أو تغيير للخطة",
            )}
          </h3>
          <div className="row">
            <select aria-label="Sandbox plan" name="plan">
              {plans.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <select name="cycle" aria-label="Billing interval">
              <option>Monthly</option>
              <option>Annual</option>
            </select>
            <button>{t("Simulate invoice", "محاكاة فاتورة")}</button>
          </div>
          {d.bills
            .filter((x: any) => x.org === org)
            .map((x: any) => (
              <div key={x.id}>
                {x.id.slice(0, 8)} · {x.plan} · {x.cycle} · {x.status}
              </div>
            ))}
        </form>
      )}
      <section className="panel">
        <h3>{t("Recent activity", "سجل التعديلات")}</h3>
        {d.logs
          .filter((x: any) => x.org === org)
          .map((x: any) => (
            <div key={x.id} className="line">
              {x.name} · {x.op}
              <small>{new Date(x.created).toLocaleString()}</small>
            </div>
          ))}
      </section>
    </div>
  );
}
