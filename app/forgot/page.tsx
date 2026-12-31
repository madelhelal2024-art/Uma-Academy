"use client";
import { useState } from "react";
import { ArrowLeft, ArrowRight, MailCheck } from "lucide-react";
import { api } from "../../ui/api";
export default function Forgot() {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [sent, setSent] = useState(false);
  return (
    <main className="login">
      <section>
        <a href="/login" className="back">
          <ArrowLeft size={16} /> Back to sign in · العودة لتسجيل الدخول
        </a>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            setError("");
            try {
              await api({
                action: "forgot",
                email: new FormData(e.currentTarget).get("email"),
              });
              setSent(true);
            } catch (e: any) {
              setError(
                e.message === "Too many requests, try later"
                  ? e.message + " · طلبات كثيرة، حاول لاحقًا"
                  : e.message,
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <img src="/brand/mark-arch.webp" width={79} height={74} alt="UMA Academy" />
          <h1>Forgot your password?</h1>
          <p lang="ar" dir="rtl">
            نسيت كلمة المرور؟ اكتب بريدك وسنرسل لك رابطًا لتعيين كلمة جديدة.
          </p>
          <p>Enter your email and we will send you a link to set a new one.</p>
          {sent ? (
            <p role="status">
              <MailCheck size={16} /> If an account uses this address, a link is
              on its way. It works once, for 60 minutes.
              <br />
              <span lang="ar" dir="rtl" style={{ display: "block" }}>
                إن كان هذا البريد مسجلًا لدينا فسيصلك رابط صالح لمدة 60 دقيقة
                ولمرة واحدة.
              </span>
            </p>
          ) : (
            <>
              <label>
                Email address · البريد الإلكتروني
                <input
                  name="email"
                  required
                  type="email"
                  autoComplete="email"
                  placeholder="name@example.com"
                />
              </label>
              {error && <p role="alert">{error}</p>}
              <button className="primary" disabled={busy}>
                {busy ? "Sending…" : "Send link · إرسال الرابط"}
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
