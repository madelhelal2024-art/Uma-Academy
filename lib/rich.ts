// Article text: blank lines split paragraphs; "- " and "1. " make lists,
// "### " a subheading, **text** bold, and [text](/path) a link inside the
// academy site. Everything else is escaped as plain text.
export function formatArticle(
  src: string,
  link: (path: string) => string,
  esc: (s: unknown) => string,
) {
  const inline = (line: string) =>
    esc(line)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(
        /\[([^\]]+)\]\((\/[a-z0-9\-\/]*)\)/gi,
        (_, text, path) => '<a href="' + link(path) + '">' + text + "</a>",
      );
  let out = "",
    list = "",
    para: string[] = [];
  const flush = () => {
    if (para.length) out += "<p>" + para.map(inline).join(" ") + "</p>";
    para = [];
  };
  const close = () => {
    if (list) out += "</" + list + ">";
    list = "";
  };
  for (const raw of String(src || "").split("\n")) {
    const line = raw.trim();
    const bullet = /^[-•*]\s+(.*)$/.exec(line),
      step = /^\d+[.)]\s+(.*)$/.exec(line);
    if (bullet || step) {
      flush();
      const kind = bullet ? "ul" : "ol";
      if (list !== kind) {
        close();
        out += "<" + kind + ">";
        list = kind;
      }
      out += "<li>" + inline((bullet || step)![1]) + "</li>";
      continue;
    }
    close();
    if (!line) flush();
    else if (line.startsWith("### ")) {
      flush();
      out += "<h3>" + inline(line.slice(4)) + "</h3>";
    } else para.push(line);
  }
  flush();
  close();
  return out;
}
