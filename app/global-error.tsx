"use client";
// Used only when the platform's own layout fails.
import "./portal.css";
import ErrorNotice from "../ui/ErrorNotice";

export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
  return (
    <html lang="en">
      <body>
        <ErrorNotice error={error} retry={() => location.reload()} />
      </body>
    </html>
  );
}
