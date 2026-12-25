"use client";
import ErrorNotice from "../ui/ErrorNotice";

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorNotice error={error} retry={reset} />;
}
