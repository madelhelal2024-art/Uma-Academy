"use client";
// The academy's writing editor: formatted text with Arial as the default
// font. What it produces is cleaned again on the server before it is saved.
import { useEffect, useRef, useState } from "react";
import {
  Undo2,
  Redo2,
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Palette,
  Highlighter,
  Eraser,
  AlignRight,
  AlignCenter,
  AlignLeft,
  AlignJustify,
  List,
  ListOrdered,
  IndentIncrease,
  IndentDecrease,
  Link,
  Image as ImageIcon,
  Table,
  Maximize2,
  Minimize2,
  Code,
  PilcrowRight,
  PilcrowLeft,
  SpellCheck,
} from "lucide-react";
import { api } from "./api";
import { tx } from "./i18n";

export const fonts = [
  "Arial",
  "Tahoma",
  "Times New Roman",
  "Traditional Arabic",
  "Simplified Arabic",
  "Georgia",
  "Verdana",
  "Courier New",
];
const sizes: [string, string][] = [
  ["2", "Small"],
  ["3", "Normal"],
  ["4", "Medium"],
  ["5", "Large"],
  ["6", "Extra large"],
];
const blocks: [string, string][] = [
  ["p", "Paragraph"],
  ["h2", "Heading 2"],
  ["h3", "Heading 3"],
  ["h4", "Heading 4"],
  ["blockquote", "Quote"],
];

// Plain text and counts of some HTML, read in the browser.
export function textOf(html: string) {
  if (typeof document === "undefined") return html.replace(/<[^>]*>/g, " ");
  const d = document.createElement("div");
  d.innerHTML = html
    .replace(/<\/(p|div|h[2-4]|li|tr|blockquote)>/gi, "$&\n")
    .replace(/<br\s*\/?>/gi, "\n");
  return (d.textContent || "").replace(/\n{3,}/g, "\n\n").trim();
}
export const words = (text: string) =>
  text.trim() ? text.trim().split(/\s+/).length : 0;

type Props = {
  value: string;
  onChange: (html: string, text: string) => void;
  mini?: boolean;
  max?: number;
  min?: number;
  rows?: number;
  label?: string;
  placeholder?: string;
  // The block an empty editor starts with (e.g. "h2"), in black.
  start?: string;
};

export default function RichText({
  value,
  onChange,
  mini,
  max,
  min,
  rows = 8,
  label,
  placeholder,
  start = "p",
}: Props) {
  const box = useRef<HTMLDivElement>(null);
  const last = useRef<string | null>(null);
  const picture = useRef<HTMLInputElement>(null);
  const [full, setFull] = useState(false);
  const [source, setSource] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const text = textOf(value || "");
  // Only replace the editable content when the value changed from outside.
  useEffect(() => {
    if (!box.current || value === last.current) return;
    box.current.innerHTML = value || "";
    last.current = value;
  }, [value, source]);
  function emit() {
    const html = box.current?.innerHTML || "";
    const clean = /^(<br>|<p><br><\/p>|<div><br><\/div>|\s)*$/i.test(html)
      ? ""
      : html;
    last.current = clean;
    onChange(clean, textOf(clean));
  }
  function run(cmd: string, arg?: string) {
    box.current?.focus();
    document.execCommand("styleWithCSS", false, "true");
    document.execCommand(cmd, false, arg);
    emit();
  }
  function direction(dir: "rtl" | "ltr") {
    box.current?.focus();
    const sel = getSelection();
    let node = sel?.anchorNode as HTMLElement | null;
    while (
      node &&
      node !== box.current &&
      !/^(P|DIV|H[2-4]|LI|BLOCKQUOTE)$/.test(node.nodeName)
    )
      node = node.parentElement;
    if (!node || node === box.current) {
      document.execCommand("formatBlock", false, "p");
      node = getSelection()?.anchorNode as HTMLElement | null;
      while (node && node !== box.current && node.nodeName !== "P")
        node = node.parentElement;
    }
    if (node && node !== box.current) {
      node.setAttribute("dir", dir);
      node.style.textAlign = dir === "rtl" ? "right" : "left";
    }
    emit();
  }
  function link() {
    const href = prompt(tx("Link address (https://…)"), "https://");
    if (href && /^https:\/\//i.test(href)) run("createLink", href);
    else if (href) setProblem(tx("Links must start with https://"));
  }
  function table() {
    const r = Math.min(20, Math.max(1, Number(prompt(tx("Rows"), "3")) || 0));
    const c = Math.min(8, Math.max(1, Number(prompt(tx("Columns"), "3")) || 0));
    if (!r || !c) return;
    const cell = "<td>&nbsp;</td>".repeat(c);
    run(
      "insertHTML",
      "<table><tbody>" +
        ("<tr>" + cell + "</tr>").repeat(r) +
        "</tbody></table><p><br></p>",
    );
  }
  // A mistake and its correction, which the learner sees written in turn.
  function correction() {
    const wrong = prompt(tx("The sentence with the mistake"))?.trim();
    const right = wrong && prompt(tx("The correct sentence"), wrong)?.trim();
    if (!wrong || !right) return;
    const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    run("insertHTML", "<p><del>" + esc(wrong) + "</del> <ins>" + esc(right) + "</ins></p><p><br></p>");
  }
  async function image(file: File) {
    setBusy(true);
    setProblem("");
    try {
      const form = new FormData();
      form.append("file", file);
      const { fileId } = await api(form);
      run("insertImage", "/api/files/" + fileId);
    } catch (x: any) {
      setProblem(tx(x.message));
    } finally {
      setBusy(false);
    }
  }
  function toggleSource() {
    if (source) {
      // The editable box mounts again and takes the edited source.
      last.current = null;
      setSource(false);
      onChange(code, textOf(code));
    } else {
      setCode(box.current?.innerHTML || "");
      setSource(true);
    }
  }
  const b = (title: string, Icon: any, act: () => void) => (
    <button
      type="button"
      className="icon"
      title={tx(title)}
      aria-label={tx(title)}
      onMouseDown={(e) => e.preventDefault()}
      onClick={act}
      disabled={source && title !== "Code view" && title !== "Full screen"}
    >
      <Icon />
    </button>
  );
  const over = max != null && text.length > max;
  const under = min != null && text.length < min;
  return (
    <div
      className={
        "rich" + (full ? " rich-full" : "") + (mini ? " rich-mini" : "")
      }
    >
      {label && <span className="rich-label">{label}</span>}
      <div className="rich-bar" role="toolbar">
        {!mini && (
          <>
            {b("Undo", Undo2, () => run("undo"))}
            {b("Redo", Redo2, () => run("redo"))}
            <i className="sep" />
            <select
              aria-label={tx("Paragraph format")}
              defaultValue="p"
              onChange={(e) => {
                run("formatBlock", e.target.value);
                e.target.value = "p";
              }}
            >
              {blocks.map(([v, l]) => (
                <option key={v} value={v}>
                  {tx(l)}
                </option>
              ))}
            </select>
            <select
              aria-label={tx("Font")}
              defaultValue="Arial"
              onChange={(e) => run("fontName", e.target.value)}
            >
              {fonts.map((f) => (
                <option key={f} value={f} style={{ fontFamily: f }}>
                  {f}
                </option>
              ))}
            </select>
            <select
              aria-label={tx("Font size")}
              defaultValue="3"
              onChange={(e) => run("fontSize", e.target.value)}
            >
              {sizes.map(([v, l]) => (
                <option key={v} value={v}>
                  {tx(l)}
                </option>
              ))}
            </select>
            <i className="sep" />
          </>
        )}
        {b("Bold", Bold, () => run("bold"))}
        {b("Italic", Italic, () => run("italic"))}
        {b("Underline", Underline, () => run("underline"))}
        {!mini && b("Strikethrough", Strikethrough, () => run("strikeThrough"))}
        {!mini && (
          <>
            <label className="icon colour" title={tx("Text colour")}>
              <Palette />
              <input
                type="color"
                defaultValue="#1f2d3d"
                onChange={(e) => run("foreColor", e.target.value)}
              />
            </label>
            <label className="icon colour" title={tx("Highlight")}>
              <Highlighter />
              <input
                type="color"
                defaultValue="#fff3b0"
                onChange={(e) => run("hiliteColor", e.target.value)}
              />
            </label>
            <i className="sep" />
            {b("Align right", AlignRight, () => run("justifyRight"))}
            {b("Align centre", AlignCenter, () => run("justifyCenter"))}
            {b("Align left", AlignLeft, () => run("justifyLeft"))}
            {b("Justify", AlignJustify, () => run("justifyFull"))}
            {b("Right to left", PilcrowLeft, () => direction("rtl"))}
            {b("Left to right", PilcrowRight, () => direction("ltr"))}
            <i className="sep" />
          </>
        )}
        {b("Bulleted list", List, () => run("insertUnorderedList"))}
        {b("Numbered list", ListOrdered, () => run("insertOrderedList"))}
        {!mini && b("Increase indent", IndentIncrease, () => run("indent"))}
        {!mini && b("Decrease indent", IndentDecrease, () => run("outdent"))}
        {b("Insert link", Link, link)}
        {!mini && (
          <>
            {b("Insert image", ImageIcon, () => picture.current?.click())}
            {b("Insert table", Table, table)}
            {b("Mistake and correction", SpellCheck, correction)}
          </>
        )}
        {b("Clear formatting", Eraser, () => run("removeFormat"))}
        {!mini && (
          <>
            <i className="sep" />
            {b("Code view", Code, toggleSource)}
            {b(
              full ? "Exit full screen" : "Full screen",
              full ? Minimize2 : Maximize2,
              () => setFull(!full),
            )}
          </>
        )}
        <input
          ref={picture}
          type="file"
          hidden
          accept="image/jpeg,image/png,image/webp"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) image(f);
            e.target.value = "";
          }}
        />
      </div>
      {source ? (
        <textarea
          className="rich-code"
          dir="ltr"
          value={code}
          rows={rows + 2}
          onChange={(e) => setCode(e.target.value)}
        />
      ) : (
        <div
          ref={box}
          className="rich-area"
          contentEditable
          suppressContentEditableWarning
          dir="auto"
          role="textbox"
          aria-multiline="true"
          aria-label={label || placeholder}
          data-placeholder={placeholder}
          style={{ minHeight: rows * 1.6 + "em" }}
          onFocus={() => {
            document.execCommand("defaultParagraphSeparator", false, "p");
            // An empty editor starts with a paragraph, so the first line can
            // be aligned and Enter starts the next one.
            if (box.current && !box.current.textContent?.trim() && !box.current.querySelector("img,table")) {
              box.current.innerHTML = start === "p" ? "<p><br></p>" : "<" + start + ' style="color:#000000"><br></' + start + ">";
              const r = document.createRange();
              r.setStart(box.current.firstChild!, 0);
              r.collapse(true);
              const sel = getSelection();
              sel?.removeAllRanges();
              sel?.addRange(r);
            }
          }}
          onInput={() => {
            // Text typed straight into the editor (not inside a paragraph)
            // goes into one, keeping the caret where it was.
            const sel = getSelection();
            const at = sel?.anchorNode;
            if (box.current && at && at.parentNode === box.current && at.nodeType === Node.TEXT_NODE)
              document.execCommand("formatBlock", false, "p");
            emit();
          }}
          onBlur={emit}
          onPaste={(e) => {
            // Paste as plain text so foreign styles and scripts stay out.
            e.preventDefault();
            const plain = e.clipboardData.getData("text/plain");
            document.execCommand("insertText", false, plain);
          }}
        />
      )}
      <div className="rich-foot">
        <small className={over || under ? "warn" : ""}>
          {text.length}
          {max ? " / " + max : ""} {tx("characters")} · {words(text)}{" "}
          {tx("words")}
          {min && under ? " · " + tx("minimum") + " " + min : ""}
        </small>
        {busy && <small>{tx("Uploading…")}</small>}
        {problem && <small role="alert">{problem}</small>}
      </div>
    </div>
  );
}

// Shows formatted text that the server already cleaned.
export function RichView({ html, text }: { html?: string; text?: string }) {
  if (html)
    return (
      <div
        className="rich-view"
        dir="auto"
        dangerouslySetInnerHTML={{ __html: html }}
      />
    );
  return text ? (
    <p className="pre" dir="auto">
      {text}
    </p>
  ) : null;
}
