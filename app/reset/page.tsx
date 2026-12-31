"use client";
import { useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff } from "lucide-react";
import { api } from "../../ui/api";
const arabic: Record<string, string> = {
  "Link expired or already used": "الرابط منتهي الصلاحية أو استُخدم من قبل",
  "At least 12 characters required": "يجب ألا تقل كلمة المرور عن 12 حرفًا",
  "Too many requests, try later": "طلبات كثيرة، حاول لاحقًا",
  "Password not changed. Request a new link.":
    "لم تتغير كلمة المرور. اطلب رابطًا جديدًا.",
};
const withArabic = (m: string) => (arabic[m] ? m + " · " + arabic[m] : m);
export default function Reset() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [done, setDone] = useState(false),
    [show, setShow] = useState(false);
  return (
    <main className="login">
      <section>
        <a href="/login" className="back">
          <ArrowLeft size={16} /> Back to sign in · العودة لتسجيل الدخول
        </a>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            setError("");
            if (f.get("password") !== f.get("confirm"))
              return setError(
                "The two passwords differ · كلمتا المرور غير متطابقتين",
              );
            setBusy(true);
            try {
              await api({
                action: "reset",
                token: new URLSearchParams(location.search).get("token"),
                password: f.get("password"),
              });
              setDone(true);
            } catch (e: any) {
              setError(withArabic(e.message));
            } finally {
              setBusy(false);
            }
          }}
        >
          <img src="/brand/mark-arch.webp" width={79} height={74} alt="UMA Academy" />
          <h1>Choose a new password</h1>
          <p lang="ar" dir="rtl">
            اختر كلمة مرور جديدة من 12 حرفًا على الأقل.
          </p>
          {done ? (
            <p role="status">
              Your password is set. Sign in with it now.
              <br />
              <span lang="ar" dir="rtl" style={{ display: "block" }}>
                تم حفظ كلمة المرور. سجّل الدخول بها الآن.
              </span>
              <br />
              <a className="button primary" href="/login">
                Sign in · تسجيل الدخول
              </a>
            </p>
          ) : (
            <>
              <label>
                New password · كلمة المرور الجديدة
                <div className="secret">
                  <input
                    name="password"
                    type={show ? "text" : "password"}
                    required
                    minLength={12}
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    className="icon"
                    aria-label={show ? "Hide password" : "Show password"}
                    onClick={() => setShow(!show)}
                  >
                    {show ? <EyeOff /> : <Eye />}
                  </button>
                </div>
              </label>
              <label>
                Repeat password · أعد كتابة كلمة المرور
                <input
                  name="confirm"
                  type={show ? "text" : "password"}
                  required
                  minLength={12}
                  autoComplete="new-password"
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <button className="primary" disabled={busy}>
                {busy ? "Saving…" : "Save password · حفظ كلمة المرور"}
                <ArrowRight />
              </button>
            </>
          )}
        </form>
      </section>
      <aside>
        <div>
          <span>UMA ACADEMY</span>
          <h2>Learn Arabic. Read with confidence.</h2>
          <p lang="ar" dir="rtl">
            تعلَّم العربية، واقرأ بثقة.
          </p>
        </div>
      </aside>
    </main>
  );
}
