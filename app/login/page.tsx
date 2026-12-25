"use client";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Eye, EyeOff, LockKeyhole } from "lucide-react";
import { api } from "../../ui/api";
export default function Login() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [show, setShow] = useState(false),
    [ar, setAr] = useState(false);
  // Same language as the website page the visitor came from.
  useEffect(() => {
    try {
      setAr(localStorage.getItem("ala-site-lang") === "ar");
    } catch {}
    // A Google sign-in that did not finish comes back here with its reason.
    const failed = new URLSearchParams(location.search).get("error");
    if (failed) setError(failed.slice(0, 200));
  }, []);
  // Shown once Google sign-in is set up for the site (see the README).
  const google = process.env.NEXT_PUBLIC_GOOGLE_SIGN_IN === "1";
  const t = (en: string, arabic: string) => (ar ? arabic : en);
  return (
    <main className="login" dir={ar ? "rtl" : "ltr"} lang={ar ? "ar" : "en"}>
      <section>
        <a href={ar ? "/ar" : "/"} className="back">
          <ArrowLeft size={16} /> {t("Back to home", "العودة إلى الموقع")}
        </a>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              let data = await api({
                action: "login",
                ...Object.fromEntries(new FormData(e.currentTarget)),
              });
              // A language kept only in this browser's storage goes into a
              // cookie, so the dashboard opens in it from its first frame.
              try {
                for (const [store, cookie] of [
                  ["ala-lms-lang", "ala-lang"],
                  ["ala-site-lang", "ala-site-lang"],
                ]) {
                  const v = localStorage.getItem(store);
                  if (v === "ar" || v === "en")
                    document.cookie = cookie + "=" + v + "; path=/; max-age=31536000; samesite=lax";
                }
              } catch {}
              // Return to the store cart when sign-in started there; only
              // store paths on this site are accepted.
              const next = new URLSearchParams(location.search).get("next");
              location.assign(
                next && (/^\/(ar\/)?(bookstore|library)(\/[a-z0-9-]*)*$/.test(next) || next === "/board")
                  ? next
                  : "/lms/" +
                      data.role +
                      (data.role === "student" &&
                      location.search.includes("books")
                        ? "#Books"
                        : ""),
              );
            } catch (e: any) {
              setError(e.message);
              setBusy(false);
            }
          }}
        >
          <img width="86" src="/v18/logo.png" alt="UMA Academy" />
          <h1>{t("Welcome back!", "مرحبًا بعودتك!")}</h1>
          <p>
            {t(
              "Sign in to your UMA Academy account.",
              "سجّل الدخول إلى حسابك في أكاديمية أمة.",
            )}
          </p>
          <label>
            {t("Email address", "البريد الإلكتروني")}
            <input
              name="email"
              required
              type="email"
              autoComplete="email"
              placeholder="name@example.com"
            />
          </label>
          <label>
            {t("Password", "كلمة المرور")}
            <div className="secret">
              <input
                name="password"
                type={show ? "text" : "password"}
                required
                autoComplete="current-password"
              />
              <button
                type="button"
                className="icon"
                aria-label={
                  show
                    ? t("Hide password", "إخفاء كلمة المرور")
                    : t("Show password", "إظهار كلمة المرور")
                }
                onClick={() => setShow(!show)}
              >
                {show ? <EyeOff /> : <Eye />}
              </button>
            </div>
          </label>
          <a href="/forgot" className="forgot">
            {t("Forgot password?", "نسيت كلمة المرور؟")}
          </a>
          {error && <p role="alert">{error}</p>}
          <button className="primary" disabled={busy}>
            {busy
              ? t("Signing in…", "جارٍ الدخول…")
              : t("Sign in", "تسجيل الدخول")}
            <ArrowRight />
          </button>
          {google && (
            <>
              <div className="or">
                <span>{t("or", "أو")}</span>
              </div>
              <a
                className="google-btn"
                href={
                  "/api/auth/google" +
                  (() => {
                    if (typeof location === "undefined") return "";
                    const next = new URLSearchParams(location.search).get("next");
                    return next ? "?next=" + encodeURIComponent(next) : "";
                  })()
                }
              >
                <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true">
                  <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
                  <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                  <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                  <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
                </svg>
                {t("Continue with Google", "الدخول بحساب Google")}
              </a>
            </>
          )}
          <small>
            <LockKeyhole size={15} />{" "}
            {t(
              "Your dashboard opens automatically.",
              "تفتح لوحتك تلقائيًا بعد الدخول.",
            )}
          </small>
          <p className="signup-link">
            {t("No account yet?", "ليس لديك حساب؟")}{" "}
            <a href={ar ? "/ar/signup" : "/signup"}>
              {t("Create one", "أنشئ حسابًا")}
            </a>
          </p>
        </form>
      </section>
      <aside>
        <div className="login-photo" aria-hidden="true" />
        {/* Floating cards: what the platform offers, gently moving. */}
        <div className="login-cards" aria-hidden="true">
          <div className="lc lc-1">
            <i className="lc-dot" /> {t("Live class with your teacher", "حصة مباشرة مع معلمك")}
          </div>
          <div className="lc lc-2">
            <b>📖</b>
            <span>
              {t("Interactive lessons", "دروس تفاعلية")}
              <small>{t("Listen, read and practise", "استمع واقرأ وتدرّب")}</small>
            </span>
          </div>
          <div className="lc lc-3">
            <b>🏅</b>
            <span>
              {t("Certificates", "شهادات إتمام")}
              <small>{t("For every completed course", "لكل دورة تُتمّها")}</small>
            </span>
          </div>
          <div className="lc lc-4">
            <svg viewBox="0 0 36 36" width="44" height="44">
              <circle cx="18" cy="18" r="15" fill="none" stroke="#ffffff30" strokeWidth="4" />
              <circle className="lc-ring" cx="18" cy="18" r="15" fill="none" stroke="#e4ba58" strokeWidth="4" strokeLinecap="round" />
            </svg>
            <span>
              {t("Your progress", "تقدّمك")}
              <small>{t("Lesson by lesson", "درسًا بعد درس")}</small>
            </span>
          </div>
        </div>
        <div className="login-copy">
          <span>UMA ACADEMY</span>
          <div className="login-rotate">
            <h2>{t("Learn Arabic. Read with confidence.", "تعلَّم العربية، واقرأ بثقة.")}</h2>
            <h2>{t("Learn anywhere, any time.", "تعلّم في أي مكان، وفي أي وقت.")}</h2>
            <h2>{t("The Qur'an's language, step by step.", "لغة القرآن، خطوة بخطوة.")}</h2>
          </div>
          <div className="login-dots" aria-hidden="true">
            <i />
            <i />
            <i />
          </div>
        </div>
      </aside>
    </main>
  );
}
