"use client";
import dynamic from "next/dynamic";

// The board draws on a canvas, so it runs in the browser only.
const Board = dynamic(() => import("../../board/ui/Board"), {
  ssr: false,
  loading: () => <p style={{ padding: 40, textAlign: "center" }}>…</p>,
});
export default function BoardClient(props: { lang: "ar" | "en"; user: string }) {
  return <Board {...props} />;
}
