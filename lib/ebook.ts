// Interactive books written in the platform's book studio. A book is pages
// of content (heading, text, picture, narration) and activities (multiple
// choice, true or false, matching, putting words in order, filling blanks).
// It becomes one self-contained HTML file: the reader already opens lesson
// files in a protected frame. The book's own data travels inside the file,
// so the studio can open it again; the player builds every page from that
// data with text nodes only, so nothing an author writes runs as code.
export type PageType = "content" | "choice" | "truefalse" | "match" | "order" | "blank" | "table";
export type EbookPage = {
  id: string;
  type: PageType;
  title: string;
  text?: string; // content text; the question, statement or sentence of an activity
  image?: string; // a data: URL
  audio?: string; // a data: URL
  options?: string[]; // choice
  answer?: number | boolean; // choice: the right option; truefalse: true or false
  pairs?: [string, string][]; // match
  rows?: string[][]; // table: the first row is the heading; a cell in [brackets] is a blank to fill
};
export type Ebook = { v: 1; title: string; dir: "rtl" | "ltr"; color: string; pages: EbookPage[] };

export const PAGE_TYPES: PageType[] = ["content", "choice", "truefalse", "match", "order", "blank", "table"];
const MAX_PAGES = 80;

// Keeps a book to its known shape: unknown fields dropped, text trimmed to
// size, pictures and sounds only as data: URLs of their kind.
export function cleanBook(raw: any): Ebook {
  const str = (v: unknown, n: number) => String(v ?? "").slice(0, n);
  const data = (v: unknown, kind: "image" | "audio") =>
    typeof v === "string" && new RegExp("^data:" + kind + "/(png|jpeg|webp|gif|mpeg|mp3|wav|ogg|mp4|x-m4a|aac);base64,[A-Za-z0-9+/=]+$").test(v) ? v : undefined;
  const pages = (Array.isArray(raw?.pages) ? raw.pages : []).slice(0, MAX_PAGES).map((p: any, i: number): EbookPage => {
    const type: PageType = PAGE_TYPES.includes(p?.type) ? p.type : "content";
    const page: EbookPage = { id: str(p?.id || "p" + i, 40).replace(/[^\w-]/g, "") || "p" + i, type, title: str(p?.title, 200) };
    if (p?.text) page.text = str(p.text, 6000);
    const img = data(p?.image, "image");
    if (img) page.image = img;
    const snd = data(p?.audio, "audio");
    if (snd) page.audio = snd;
    if (type === "choice") {
      const options: string[] = (Array.isArray(p.options) ? p.options : []).slice(0, 8).map((o: unknown) => str(o, 300));
      page.options = options;
      page.answer = Math.max(0, Math.min(options.length - 1, Math.trunc(Number(p.answer) || 0)));
    }
    if (type === "truefalse") page.answer = p.answer === true || p.answer === "true";
    if (type === "match")
      page.pairs = (Array.isArray(p.pairs) ? p.pairs : [])
        .slice(0, 10)
        .map((x: any) => [str(x?.[0], 200), str(x?.[1], 200)] as [string, string])
        .filter(([a, b]: [string, string]) => a.trim() && b.trim());
    if (type === "table") {
      const rows = (Array.isArray(p.rows) ? p.rows : []).slice(0, 15).map((r: any) => (Array.isArray(r) ? r : []).slice(0, 6).map((c: unknown) => str(c, 200)));
      const width = Math.max(1, ...rows.map((r: string[]) => r.length));
      page.rows = rows.map((r: string[]) => [...r, ...Array(width - r.length).fill("")]);
    }
    return page;
  });
  return {
    v: 1,
    title: str(raw?.title, 160) || "Book",
    dir: raw?.dir === "ltr" ? "ltr" : "rtl",
    color: /^#[0-9a-f]{6}$/i.test(raw?.color || "") ? raw.color : "#104f3b",
    pages,
  };
}

// The book's data from a file the studio made (null for other files).
export function readBook(html: string): Ebook | null {
  const m = html.match(/<script type="application\/json" id="ebook-data">([\s\S]*?)<\/script>/);
  if (!m) return null;
  try {
    return cleanBook(JSON.parse(m[1]));
  } catch {
    return null;
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

// start: the page shown first (the studio's preview opens the page being edited).
// nonce: the studio page's own, for its live preview: a preview drawn in place
// keeps that page's Content-Security-Policy, which runs no script without it.
export function ebookHtml(input: Ebook, start = 0, nonce = ""): string {
  const book = cleanBook(input);
  // Safe inside a script element: no "<" can end it.
  const json = JSON.stringify(book).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  const ar = book.dir === "rtl";
  return `<!doctype html>
<html lang="${ar ? "ar" : "en"}" dir="${book.dir}" data-start="${Math.max(0, Math.trunc(start) || 0)}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="generator" content="UMA book studio">
<title>${esc(book.title)}</title>
<style>
:root{--c:${book.color};--ink:#1f2937;--muted:#6b7280;--line:#e7e3dd;--ok:#15803d;--no:#c0392b}
*{box-sizing:border-box}html,body{margin:0;height:100%}
body{font-family:"Noto Naskh Arabic","Amiri",Tahoma,Arial,sans-serif;color:var(--ink);background:#f7f4ef;display:flex;flex-direction:column}
header{display:flex;align-items:center;gap:12px;padding:12px 18px;background:#fff;border-bottom:1px solid var(--line)}
header h1{flex:1;margin:0;font-size:18px}
.bar{height:6px;background:#eee;border-radius:9px;flex:1;max-width:260px;overflow:hidden}.bar i{display:block;height:100%;background:var(--c);transition:width .3s}
main{flex:1;overflow:auto;display:grid;place-items:start center;padding:22px 14px}
.page{width:min(860px,100%);background:#fff;border-radius:18px;box-shadow:0 10px 30px #0000000f;padding:28px;animation:in .35s ease}
@keyframes in{from{opacity:0;transform:translateY(10px)}}
.page h2{margin:0 0 14px;color:var(--c);font-size:26px}
.text{font-size:21px;line-height:2;white-space:pre-wrap}
.page img{display:block;max-width:100%;max-height:52vh;margin:14px auto;border-radius:14px}
audio{width:100%;margin:10px 0}
.opts{display:grid;gap:10px;margin-top:14px}
button{font:inherit}
.opt,.chip,.tf{border:2px solid var(--line);background:#fff;border-radius:12px;padding:12px 16px;font-size:20px;cursor:pointer;text-align:start}
.opt:hover,.chip:hover,.tf:hover{border-color:var(--c)}
.ok{border-color:var(--ok)!important;background:#ecfdf3!important}.no{border-color:var(--no)!important;background:#fef2f2!important}
.tfs{display:flex;gap:12px;margin-top:14px}.tf{flex:1;text-align:center}
.pair{display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:center;margin:8px 0;font-size:19px}
.pair select{font:inherit;padding:8px;border-radius:10px;border:2px solid var(--line)}
.line{min-height:58px;border:2px dashed var(--line);border-radius:12px;padding:8px;display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.pool{display:flex;flex-wrap:wrap;gap:8px}
.blank{font:inherit;font-size:20px;width:8em;border:0;border-bottom:2px solid var(--c);text-align:center;background:#fffaf3}
.tbl{width:100%;border-collapse:collapse;margin-top:14px;font-size:19px}.tbl th,.tbl td{border:1px solid var(--line);padding:10px 12px;text-align:start}.tbl th{background:var(--c);color:#fff}.tbl tr:nth-child(even) td{background:#f6f9ef}.tbl .blank{width:100%}
.fix{display:inline-block;margin:4px 8px;color:var(--ok);font-weight:700}.locked .opt,.locked .tf,.locked .chip{cursor:default}.locked .check{display:none}
.check{margin-top:16px;background:var(--c);color:#fff;border:0;border-radius:12px;padding:10px 22px;font-size:18px;cursor:pointer}
.say{margin-top:12px;font-size:18px;font-weight:700}.say.ok{color:var(--ok);background:none!important;border:0}.say.no{color:var(--no);background:none!important;border:0}
nav{display:flex;justify-content:space-between;align-items:center;padding:12px 18px;background:#fff;border-top:1px solid var(--line)}
nav button{border:0;background:var(--c);color:#fff;border-radius:12px;padding:10px 20px;font-size:17px;cursor:pointer}nav button:disabled{opacity:.35;cursor:default}
nav span{color:var(--muted)}
.end{text-align:center}.end .big{font-size:56px;margin:8px 0}
</style>
</head>
<body>
<header><h1 id="t"></h1><div class="bar" aria-hidden="true"><i id="bar"></i></div></header>
<main><section class="page" id="page" aria-live="polite"></section></main>
<nav><button id="prev" type="button"></button><span id="count"></span><button id="next" type="button"></button></nav>
<script type="application/json" id="ebook-data">${json}</script>
<script${/^[A-Za-z0-9+/=]+$/.test(nonce) ? ' nonce="' + nonce + '"' : ""}>
(function(){
var B=JSON.parse(document.getElementById("ebook-data").textContent);
var AR=B.dir==="rtl";
var W=AR?{prev:"السابق",next:"التالي",check:"تحقّق",right:"أحسنت! إجابة صحيحة",wrong:"إجابة غير صحيحة، والإجابة الصحيحة موضّحة",yes:"صح",no:"خطأ",choose:"اختر…",end:"أحسنت!",score:"نتيجتك",of:"من",again:"ابدأ من جديد",done:"انتهى الكتاب"}:{prev:"Previous",next:"Next",check:"Check",right:"Well done! That's right",wrong:"Not quite; the right answer is shown",yes:"True",no:"False",choose:"Choose…",end:"Well done!",score:"Your score",of:"of",again:"Start again",done:"You finished the book"};
var pages=B.pages, at=Math.min(pages.length,parseInt(document.documentElement.getAttribute("data-start")||"0",10)||0), score={};
var $=function(id){return document.getElementById(id)};
var el=function(tag,cls,text){var e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
var shuffle=function(a){a=a.slice();for(var i=a.length-1;i>0;i--){var j=Math.floor(Math.random()*(i+1));var t=a[i];a[i]=a[j];a[j]=t}return a};
var norm=function(s){return String(s).replace(/[\\u064B-\\u0652\\u0670\\u0640]/g,"").replace(/[إأآٱ]/g,"ا").replace(/\\s+/g," ").trim().toLowerCase()};
var say=function(box,ok){var s=box.querySelector(".say")||box.appendChild(el("p","say"));s.className="say "+(ok?"ok":"no");s.textContent=ok?W.right:W.wrong};
$("t").textContent=B.title;document.title=B.title;$("prev").textContent=W.prev;$("next").textContent=W.next;
function media(p,box){if(p.image&&/^data:image\\//.test(p.image)){var i=el("img");i.src=p.image;i.alt="";box.appendChild(i)}if(p.audio&&/^data:audio\\//.test(p.audio)){var a=el("audio");a.controls=true;a.src=p.audio;box.appendChild(a)}}
function draw(){
  var box=$("page");box.textContent="";var total=pages.length;
  $("bar").style.width=Math.round(100*Math.min(at,total)/Math.max(1,total))+"%";
  $("count").textContent=(Math.min(at+1,total+1))+" / "+(total+1);
  $("prev").disabled=at===0;$("next").disabled=at>=total;
  if(at>=total){var n=0,c=0;for(var k in score){n++;if(score[k])c++}box.className="page end";box.appendChild(el("p","big","🎉"));box.appendChild(el("h2",null,W.end));box.appendChild(el("p","text",n?W.score+": "+c+" "+W.of+" "+n:W.done));return}
  box.className="page";var p=pages[at];if(p.title)box.appendChild(el("h2",null,p.title));
  if(p.type==="content"){media(p,box);if(p.text)box.appendChild(el("div","text",p.text));return}
  if(p.text&&p.type!=="blank"&&p.type!=="order")box.appendChild(el("div","text",p.text));media(p,box);
  var lock=function(){Array.prototype.forEach.call(box.querySelectorAll("button,input,select"),function(x){x.disabled=true});box.classList.add("locked")};
  var reveal=function(again){Array.prototype.forEach.call(box.querySelectorAll("[data-right]"),function(x){x.classList.add("ok")});Array.prototype.forEach.call(box.querySelectorAll("input.blank"),function(i){if(again){i.value=i.dataset.a;i.className="blank ok"}else if(!i.classList.contains("ok"))i.parentNode.insertBefore(el("span","fix","✓ "+i.dataset.a),i.nextSibling)});Array.prototype.forEach.call(box.querySelectorAll("select[data-a]"),function(x){if(again){x.value=x.dataset.a;x.className="ok"}else if(x.className!=="ok")x.parentNode.appendChild(el("span","fix","✓ "+x.dataset.a))});var ln=box.querySelector(".line[data-a]");if(ln&&(again||!ln.classList.contains("ok")))ln.parentNode.insertBefore(el("p","fix","✓ "+ln.dataset.a),ln.nextSibling)};
  var finish=function(ok){if(!(p.id in score))score[p.id]=ok;reveal(false);lock();say(box,ok)};
  var seen=function(){if(p.id in score){reveal(true);lock();say(box,score[p.id])}};
  if(p.type==="table"){var tb=el("table","tbl"),cells=[];(p.rows||[]).forEach(function(r,ri){var tr=el("tr");r.forEach(function(c){var m=String(c).match(/^\\[([^\\]]+)\\]$/),td=el(ri===0?"th":"td");if(m&&ri>0){var inp=el("input","blank");inp.setAttribute("aria-label",W.choose);inp.dataset.a=m[1];cells.push(inp);td.appendChild(inp)}else td.textContent=c;tr.appendChild(td)});tb.appendChild(tr)});box.appendChild(tb);if(cells.length){var b6=el("button","check",W.check);b6.type="button";b6.onclick=function(){var all=true;cells.forEach(function(i){var ok=norm(i.value)===norm(i.dataset.a);i.className="blank "+(ok?"ok":"no");if(!ok)all=false});finish(all)};box.appendChild(b6);seen()}return}
  var mark=function(ok){if(!(p.id in score))score[p.id]=ok};
  if(p.type==="choice"){var o=el("div","opts");(p.options||[]).forEach(function(t,i){var b=el("button","opt",t);b.type="button";if(i===p.answer)b.dataset.right="1";b.onclick=function(){var ok=i===p.answer;b.className="opt "+(ok?"ok":"no");finish(ok)};o.appendChild(b)});box.appendChild(o)}
  if(p.type==="truefalse"){var r2=el("div","tfs");[[true,W.yes],[false,W.no]].forEach(function(x){var b=el("button","tf",x[1]);b.type="button";if(x[0]===p.answer)b.dataset.right="1";b.onclick=function(){var ok=x[0]===p.answer;b.className="tf "+(ok?"ok":"no");finish(ok)};r2.appendChild(b)});box.appendChild(r2)}
  if(p.type==="match"){var pr=p.pairs||[],right=shuffle(pr.map(function(x){return x[1]})),sel=[];pr.forEach(function(x){var row=el("div","pair");row.appendChild(el("span",null,x[0]));var s=el("select");s.dataset.a=x[1];s.appendChild(el("option",null,W.choose)).value="";right.forEach(function(t){var op=el("option",null,t);op.value=t;s.appendChild(op)});row.appendChild(s);sel.push(s);box.appendChild(row)});var b3=el("button","check",W.check);b3.type="button";b3.onclick=function(){var all=true;sel.forEach(function(s,i){var ok=s.value===pr[i][1];s.className=ok?"ok":"no";if(!ok)all=false});finish(all)};box.appendChild(b3)}
  if(p.type==="order"){var words=String(p.text||"").split(/\\s+/).filter(Boolean),line=el("div","line"),pool=el("div","pool");line.dataset.a=words.join(" ");shuffle(words.map(function(w,i){return [w,i]})).forEach(function(x){var c=el("button","chip",x[0]);c.type="button";c.onclick=function(){(c.parentNode===pool?line:pool).appendChild(c)};pool.appendChild(c)});box.appendChild(line);box.appendChild(pool);var b4=el("button","check",W.check);b4.type="button";b4.onclick=function(){var got=Array.prototype.map.call(line.children,function(c){return c.textContent}).join(" ");var ok=norm(got)===norm(words.join(" "));line.className="line "+(ok?"ok":"no");finish(ok)};box.appendChild(b4)}
  if(p.type==="blank"){var para=el("div","text"),inputs=[];String(p.text||"").split(/(\\[[^\\]]+\\])/).forEach(function(part){var m=part.match(/^\\[([^\\]]+)\\]$/);if(m){var inp=el("input","blank");inp.setAttribute("aria-label",W.choose);inp.dataset.a=m[1];inputs.push(inp);para.appendChild(inp)}else para.appendChild(document.createTextNode(part))});box.appendChild(para);var b5=el("button","check",W.check);b5.type="button";b5.onclick=function(){var all=true;inputs.forEach(function(i){var ok=norm(i.value)===norm(i.dataset.a);i.className="blank "+(ok?"ok":"no");if(!ok)all=false});finish(all)};box.appendChild(b5)}
  seen();
}
$("prev").onclick=function(){if(at>0){at--;draw()}};$("next").onclick=function(){if(at<pages.length){at++;draw()}};
document.addEventListener("keydown",function(e){if(e.target.tagName==="INPUT"||e.target.tagName==="SELECT")return;var fwd=AR?"ArrowLeft":"ArrowRight",back=AR?"ArrowRight":"ArrowLeft";if(e.key===fwd)$("next").click();if(e.key===back)$("prev").click()});
draw();
})();
</script>
</body>
</html>`;
}
