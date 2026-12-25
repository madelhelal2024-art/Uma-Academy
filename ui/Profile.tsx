"use client";
// A person's own profile: overview with what is left to complete, personal
// details, password, and for teachers how they want to be paid.
import { useMemo, useState } from "react";
import {
  Check,
  X,
  LogOut,
  KeyRound,
  UserRound,
  Wallet,
  Globe,
} from "lucide-react";
import { tx } from "./i18n";
import { api } from "./api";
import RichText, { RichView } from "./RichText";
import { payoutMethods, type Row } from "../lib/domain";

type Person = { id: string; name: string; role: string; email: string };
type Props = {
  rows: Row[];
  me: Person;
  busy: boolean;
  send: (p: any) => Promise<boolean>;
  go: (page: string) => void;
};
const zones = (): string[] => {
  try {
    return (Intl as any).supportedValuesOf("timeZone");
  } catch {
    return [
      "Africa/Cairo",
      "Asia/Riyadh",
      "Asia/Dubai",
      "Europe/London",
      "America/New_York",
    ];
  }
};
export function Profile({ rows, me, busy, send, go }: Props) {
  const teacher = me.role === "teacher";
  const admin = me.role === "admin";
  const profile = rows.find((r) => r.kind === "profile" && r.ref === me.id);
  const [tab, setTab] = useState("Overview");
  const tabs = [
    "Overview",
    "Edit profile",
    "Security",
    ...(teacher ? ["Payment settings"] : []),
  ];
  // What makes a profile complete, and how much each part counts.
  const parts: [string, boolean, number][] = [
    ["Basic information", !!me.name && !!profile?.country, 15],
    ["Profile picture", !!profile?.photo, 15],
    ["Professional title", !!profile?.title, 10],
    ["Short bio", (profile?.summary || "").length >= 50, 15],
    ["Phone number", !!profile?.phone, 10],
    ["City and time zone", !!profile?.city && !!profile?.zone, 10],
    ...(teacher
      ? ([
          ["Detailed bio", !!profile?.rich, 10],
          ["Payment settings", !!profile?.method && (!!(profile as any)?.payTo?.number || !!profile?.details), 15],
        ] as [string, boolean, number][])
      : []),
  ];
  const total = parts.reduce((n, [, , w]) => n + w, 0);
  const done = parts.filter(([, ok]) => ok).reduce((n, [, , w]) => n + w, 0);
  const percent = Math.round((done * 100) / total);
  const courses = rows.filter(
    (r) =>
      r.kind === "course" &&
      (teacher ? r.teacher === me.id || r.team?.includes(me.id) : true),
  );
  const stats: [string, string | number][] = teacher
    ? [
        ["Courses", courses.length],
        [
          "Students",
          new Set(
            rows
              .filter((r) => r.kind === "enrollment" && r.status === "Active")
              .map((r) => r.student),
          ).size,
        ],
        [
          "Average rating",
          (() => {
            const list = rows.filter(
              (r) => r.kind === "review" && r.status === "Approved",
            );
            return list.length
              ? (
                  list.reduce((n, r) => n + (r.rating || 0), 0) / list.length
                ).toFixed(1)
              : "—";
          })(),
        ],
      ]
    : me.role === "student"
      ? [
          [
            "Courses",
            rows.filter((r) => r.kind === "enrollment" && r.student === me.id)
              .length,
          ],
          ["Certificates", rows.filter((r) => r.kind === "certificate").length],
        ]
      : [];
  return (
    <div className="stack profile-page">
      <section className="course-hero profile-hero">
        <div className="row">
          {profile?.photo ? (
            <img
              className="profile-photo"
              src={"/api/files/" + profile.photo}
              alt=""
            />
          ) : (
            <span className="profile-photo empty">
              <UserRound />
            </span>
          )}
          <div>
            <h2>{me.name}</h2>
            <p>
              {profile?.title || tx(me.role)} · <bdi>{me.email}</bdi>
            </p>
          </div>
        </div>
        <div className="row">
          {admin && (
            <button onClick={() => go("Site settings")}>
              <Globe /> {tx("Website settings")}
            </button>
          )}
          <button onClick={() => send({ action: "logout" })}>
            <LogOut /> {tx("Sign out")}
          </button>
        </div>
      </section>
      <div className="tabs row" role="tablist">
        {tabs.map((t) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            className={tab === t ? "active" : ""}
            onClick={() => setTab(t)}
          >
            {tx(t)}
          </button>
        ))}
      </div>
      {tab === "Overview" && (
        <div className="details-grid reverse">
          <div className="stack">
            {stats.length > 0 && (
              <div className="kpi-row">
                {stats.map(([label, value]) => (
                  <div className="kpi" key={label}>
                    <small>{tx(label)}</small>
                    <b>{value}</b>
                  </div>
                ))}
              </div>
            )}
            <section className="panel stack">
              <h3>{tx("Account information")}</h3>
              <div className="pair">
                <b>{tx("Name")}</b>
                <span>{me.name}</span>
              </div>
              <div className="pair">
                <b>{tx("Email")}</b>
                <bdi>{me.email}</bdi>
              </div>
              <div className="pair">
                <b>{tx("Role")}</b>
                <span>{tx(me.role)}</span>
              </div>
              <div className="pair">
                <b>{tx("Phone number")}</b>
                <span>{profile?.phone || tx("Not specified")}</span>
              </div>
              <div className="pair">
                <b>{tx("Location")}</b>
                <span>
                  {[profile?.city, profile?.country]
                    .filter(Boolean)
                    .join("، ") || tx("Not specified")}
                </span>
              </div>
              <div className="pair">
                <b>{tx("Time zone")}</b>
                <span>
                  {profile?.zone ||
                    (typeof Intl !== "undefined"
                      ? Intl.DateTimeFormat().resolvedOptions().timeZone
                      : "")}
                </span>
              </div>
              {(profile as any)?.summaryRich ? (
                <RichView html={(profile as any).summaryRich} />
              ) : profile?.summary && (
                <p className="pre" dir="auto">
                  {profile.summary}
                </p>
              )}
            </section>
          </div>
          <section className="panel stack completion">
            <h3>{tx("Profile completion")}</h3>
            <span className="mini-bar">
              <i style={{ width: percent + "%" }} />
            </span>
            <b>{percent}%</b>
            <div className="flag-grid single">
              {[...parts]
                .sort((a, b) => Number(a[1]) - Number(b[1]))
                .map(([name, ok, weight]) => (
                  <span key={name} className={ok ? "ok" : ""}>
                    {ok ? <Check /> : <X />} {tx(name)} <small>{weight}%</small>
                  </span>
                ))}
            </div>
            {percent < 100 && (
              <button
                className="primary"
                onClick={() => setTab("Edit profile")}
              >
                {tx("Complete your profile")}
              </button>
            )}
          </section>
        </div>
      )}
      {tab === "Edit profile" && (
        <EditProfile
          profile={profile}
          me={me}
          teacher={teacher}
          filed={me.role === "student" && rows.some((r) => r.kind === "registration" && r.student === me.id)}
          busy={busy}
          send={send}
        />
      )}
      {tab === "Security" && <Security />}
      {tab === "Payment settings" && (
        <PaymentSettings profile={profile} me={me} busy={busy} send={send} />
      )}
    </div>
  );
}
// The fields saveProfile takes, from the stored profile.
const current = (p: Row | undefined, me: Person) => ({
  name: me.name,
  title: p?.title || "",
  summary: p?.summary || "",
  summaryRich: (p as any)?.summaryRich || "",
  rich: p?.rich || "",
  phone: p?.phone || "",
  country: p?.country || "",
  city: p?.city || "",
  zone: p?.zone || "",
  language: p?.language || "ar",
  photo: p?.photo || "",
  method: p?.method || "",
  details: p?.details || "",
});
function EditProfile({
  profile,
  me,
  teacher,
  filed,
  busy,
  send,
}: {
  profile?: Row;
  me: Person;
  teacher: boolean;
  // A learner with a file: the secretariat corrects name and phone.
  filed: boolean;
  busy: boolean;
  send: (p: any) => Promise<boolean>;
}) {
  const [f, set] = useState(() => current(profile, me));
  const [saved, say] = useState("");
  const [problem, fail] = useState("");
  const zoneList = useMemo(zones, []);
  const put = (x: Partial<typeof f>) => set({ ...f, ...x });
  return (
    <form
      className="panel stack edit-profile"
      onSubmit={async (e) => {
        e.preventDefault();
        say("");
        if (await send({ action: "saveProfile", ...f }))
          say(tx("Profile saved"));
      }}
    >
      {me.role !== "student" && (
        <div className="row offer-image">
          {f.photo ? (
            <img
              className="profile-photo"
              src={"/api/files/" + f.photo}
              alt=""
            />
          ) : (
            <span className="profile-photo empty">
              <UserRound />
            </span>
          )}
          <label>
            {tx("Profile picture")}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const form = new FormData();
                form.append("file", file);
                fail("");
                try {
                  put({ photo: (await api(form)).fileId });
                } catch (x: any) {
                  fail(tx(x.message));
                }
              }}
            />
            <small>{tx("PNG, JPEG or WebP, under 4 MB")}</small>
          </label>
        </div>
      )}
      <div className="columns">
        <label>
          {tx("Full name")}
          <input
            dir="auto"
            required
            readOnly={filed}
            maxLength={90}
            value={f.name}
            onChange={(e) => put({ name: e.target.value })}
          />
          {filed && <small>{tx("To correct the name or phone, send a request from Learner file.")}</small>}
        </label>
        <label>
          {tx("Professional title")}
          <input
            dir="auto"
            maxLength={120}
            value={f.title}
            onChange={(e) => put({ title: e.target.value })}
          />
        </label>
        <label>
          {tx("Phone number")}
          <input
            dir="ltr"
            type="tel"
            readOnly={filed}
            maxLength={40}
            value={f.phone}
            onChange={(e) => put({ phone: e.target.value })}
          />
        </label>
        <label>
          {tx("Country")}
          <input
            dir="auto"
            maxLength={80}
            value={f.country}
            onChange={(e) => put({ country: e.target.value })}
          />
        </label>
        <label>
          {tx("City")}
          <input
            dir="auto"
            maxLength={80}
            value={f.city}
            onChange={(e) => put({ city: e.target.value })}
          />
        </label>
        <label>
          {tx("Time zone")}
          <select
            value={f.zone}
            onChange={(e) => put({ zone: e.target.value })}
          >
            <option value="">{tx("Choose")}</option>
            {zoneList.map((z) => (
              <option key={z}>{z}</option>
            ))}
          </select>
        </label>
        <label>
          {tx("Preferred language")}
          <select
            value={f.language}
            onChange={(e) => put({ language: e.target.value })}
          >
            <option value="ar">العربية</option>
            <option value="en">English</option>
          </select>
        </label>
      </div>
      <label>
        {tx("Short bio")}
        <RichText
          value={f.summaryRich || (f.summary ? "<p>" + f.summary.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!) + "</p>" : "")}
          rows={3}
          max={1000}
          label={tx("Short bio")}
          onChange={(html, text) => put({ summaryRich: html, summary: text })}
        />
      </label>
      {teacher && (
        <div>
          <span className="field-label">{tx("Detailed bio")}</span>
          <RichText
            value={f.rich}
            rows={6}
            max={20000}
            onChange={(html) => put({ rich: html })}
          />
        </div>
      )}
      {problem && <p role="alert">{problem}</p>}
      {saved && <p className="notice good">{saved}</p>}
      <div>
        <button className="primary" disabled={busy}>
          {tx("Save profile")}
        </button>
      </div>
    </form>
  );
}
function Security() {
  const [f, set] = useState({ current: "", password: "", again: "" });
  const [state, setState] = useState<{
    ok?: string;
    error?: string;
    busy?: boolean;
  }>({});
  return (
    <form
      className="panel stack security"
      onSubmit={async (e) => {
        e.preventDefault();
        if (f.password !== f.again)
          return setState({ error: tx("The new passwords do not match") });
        setState({ busy: true });
        try {
          await api({
            action: "changePassword",
            current: f.current,
            password: f.password,
          });
          set({ current: "", password: "", again: "" });
          setState({
            ok: tx("Password changed. Other devices were signed out."),
          });
        } catch (x: any) {
          setState({ error: tx(x.message) });
        }
      }}
    >
      <h3>
        <KeyRound /> {tx("Change password")}
      </h3>
      <label>
        {tx("Current password")}
        <input
          type="password"
          required
          autoComplete="current-password"
          value={f.current}
          onChange={(e) => set({ ...f, current: e.target.value })}
        />
      </label>
      <label>
        {tx("New password")}
        <input
          type="password"
          required
          minLength={12}
          autoComplete="new-password"
          value={f.password}
          onChange={(e) => set({ ...f, password: e.target.value })}
        />
        <small>{tx("At least 12 characters")}</small>
      </label>
      <label>
        {tx("Confirm the new password")}
        <input
          type="password"
          required
          minLength={12}
          autoComplete="new-password"
          value={f.again}
          onChange={(e) => set({ ...f, again: e.target.value })}
        />
      </label>
      {state.error && <p role="alert">{state.error}</p>}
      {state.ok && <p className="notice good">{state.ok}</p>}
      <div>
        <button className="primary" disabled={state.busy}>
          {tx("Change password")}
        </button>
      </div>
      <ul className="tips">
        <li>{tx("Use a strong password you do not use elsewhere.")}</li>
        <li>
          {tx("Never share your password, even with the academy's staff.")}
        </li>
      </ul>
    </form>
  );
}
function PaymentSettings({
  profile,
  me,
  busy,
  send,
}: {
  profile?: Row;
  me: Person;
  busy: boolean;
  send: (p: any) => Promise<boolean>;
}) {
  const [f, set] = useState(() => current(profile, me));
  const [to, setTo] = useState<{ holder: string; number: string; bank: string }>(() => ({ holder: "", number: "", bank: "", ...((profile as any)?.payTo || {}) }));
  const [saved, say] = useState("");
  // What the account number is called for each method.
  const numberLabel: Record<string, string> = {
    "Bank card": "Card number",
    "Bank transfer": "Account number or IBAN",
    PayPal: "PayPal email",
    Wise: "Wise email or account",
    "Vodafone Cash": "Vodafone Cash number",
    InstaPay: "InstaPay address or phone",
    Other: "Account",
  };
  const banked = f.method === "Bank card" || f.method === "Bank transfer";
  return (
    <form
      className="panel stack payment-settings"
      onSubmit={async (e) => {
        e.preventDefault();
        say("");
        if (await send({ action: "saveProfile", ...f, payTo: to }))
          say(tx("Payment settings saved"));
      }}
    >
      <h3>
        <Wallet /> {tx("Payment settings")}
      </h3>
      <p>
        {tx(
          "How the academy pays your share of sales. Only you and the administrators see this.",
        )}
      </p>
      <label>
        {tx("Payment method")}
        <select
          required
          value={f.method}
          onChange={(e) => set({ ...f, method: e.target.value })}
        >
          <option value="">{tx("Choose")}</option>
          {payoutMethods.map((m) => (
            <option key={m} value={m}>
              {tx(m)}
            </option>
          ))}
        </select>
      </label>
      {f.method && (
        <div className="columns">
          <label>
            {tx("Account holder's name")}
            <input dir="auto" required maxLength={120} value={to.holder} onChange={(e) => setTo({ ...to, holder: e.target.value })} />
          </label>
          <label>
            {tx(numberLabel[f.method] || "Account")}
            <input dir="ltr" required maxLength={80} value={to.number} onChange={(e) => setTo({ ...to, number: e.target.value })} />
          </label>
          {banked && (
            <label>
              {tx("Bank")}
              <input dir="auto" maxLength={120} value={to.bank} onChange={(e) => setTo({ ...to, bank: e.target.value })} />
            </label>
          )}
        </div>
      )}
      <label>
        {tx("More details (optional)")}
        <textarea
          dir="auto"
          rows={2}
          maxLength={500}
          placeholder={tx("Anything the administration should know to pay you")}
          value={f.details}
          onChange={(e) => set({ ...f, details: e.target.value })}
        />
      </label>
      {saved && <p className="notice good">{saved}</p>}
      <div>
        <button className="primary" disabled={busy}>
          {tx("Save payment settings")}
        </button>
      </div>
    </form>
  );
}
