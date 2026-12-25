"use client";
// Shown in place of a page that failed: what to do next, never the details.
import { useEffect, useState } from "react";
import { reportError } from "./Vitals";

export default function ErrorNotice({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const [ar, setAr] = useState(false);
  useEffect(() => {
    setAr(document.documentElement.lang === "ar" || /(?:ala-lang|ala-site-lang)=ar/.test(document.cookie));
    reportError(error.message, "", error.digest);
  }, [error]);
  return (
    <main className="content" dir={ar ? "rtl" : "ltr"} lang={ar ? "ar" : "en"}>
      <section className="panel stack" role="alert" style={{ maxWidth: 560, margin: "12vh auto" }}>
        <h1>{ar ? "تعذّر فتح هذه الصفحة" : "This page could not open"}</h1>
        <p>{ar ? "بياناتك المحفوظة آمنة. حاول مرة أخرى، وإن تكرر ذلك فأخبر الإدارة." : "Your saved work is safe. Try again, and tell the administration if it happens again."}</p>
        <div className="row">
          <button type="button" className="primary" onClick={retry}>
            {ar ? "حاول مرة أخرى" : "Try again"}
          </button>
          <a className="button" href={ar ? "/ar" : "/"}>
            {ar ? "الصفحة الرئيسية" : "Home page"}
          </a>
        </div>
      </section>
    </main>
  );
}
