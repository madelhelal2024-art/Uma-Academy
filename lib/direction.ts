// Written content takes its direction from each paragraph's own first
// letters: an English paragraph on an Arabic page reads left to right, and
// an Arabic one on an English page right to left.
export function autoDir(html: string) {
  return html.replace(
    /<(p|li|h[1-6]|blockquote|ul|ol|dt|dd|figcaption|td|th)(\s(?![^>]*\bdir=)[^>]*)?>/gi,
    // A list ignores items with their own direction, so "auto" would always
    // put its markers on the left: it takes the side of its first letters.
    (_m, tag: string, rest = "", at: number) => {
      const first = /^[uo]l$/i.test(tag) && html.slice(at).replace(/<[^>]*>|&\w+;/g, "").match(/\p{L}/u)?.[0];
      const dir = !first ? "auto" : /[\u0590-\u08ff\ufb1d-\ufefc]/.test(first) ? "rtl" : "ltr";
      return "<" + tag + ' dir="' + dir + '"' + rest + ">";
    },
  );
}
