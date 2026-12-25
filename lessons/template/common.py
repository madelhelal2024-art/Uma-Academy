# Shared shell for the Surah An-Nas interactive lessons.
# Layout: surah hero, sticky section tabs, Mushaf script, Al-Minshawi recitation
# word by word (timings from the Quran.com audio service), word tables that
# play their word, a listen button on explanations, and a visual grammar map.
# The lesson tells the platform's reader its sections (postMessage) so the
# reader's drawer can show the index; it keeps no storage of its own.
import html as _html, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
# The surah being built: its folder holds surah.json (number, names, verses,
# videos) and, after a build with internet access, timings.json. Without
# timings the lesson fetches them itself in the reader's browser.
SURAH_DIR = os.environ.get("SURAH_DIR") or os.getcwd()
META = json.load(open(os.path.join(SURAH_DIR, "surah.json"), encoding="utf-8"))
_t = os.path.join(SURAH_DIR, "timings.json")
TIMINGS = json.load(open(_t)) if os.path.exists(_t) else None
NUM = int(META["number"])
LESSON = "%02d" % int(META.get("lesson", 1))
VERSES = [tuple(v) for v in META["verses"]]
COUNT = len(VERSES)
AR_NUM = "٠١٢٣٤٥٦٧٨٩"
# Explanation videos per verse (an embeddable player URL or an .mp4 file),
# from surah.json "videos": {"1": "https://…"}. Empty: the slot says the video
# is coming.
VIDEOS = {int(k): v for k, v in (META.get("videos") or {}).items()}


def ar_num(n):
    return "".join(AR_NUM[int(d)] for d in str(n))


def e(s):
    return _html.escape(str(s), quote=True)


def ar(s):
    return '<span class="ar" dir="rtl" lang="ar">' + e(s) + "</span>"


def _is_ar(ch):
    return "\u0600" <= ch <= "\u06ff" or "\u0750" <= ch <= "\u077f" or "\ufb50" <= ch <= "\ufefc" or ch in "\u064b\u0670ﷺ"


def rich(s):
    """Plain text with Arabic runs marked automatically."""
    out, buf, is_ar = [], "", None
    for ch in s:
        a = _is_ar(ch)
        # Only spaces, the Arabic comma and slashes join Arabic words into
        # one run; brackets and stops stay with the English around them.
        if ch in " ،/" and is_ar is not None:
            buf += ch
            continue
        if is_ar is None:
            is_ar = a
        if a != is_ar:
            out.append(ar(buf.rstrip()) + (" " if buf.endswith(" ") else "") if is_ar else e(buf))
            buf, is_ar = "", a
        buf += ch
    if buf:
        out.append(ar(buf) if is_ar else e(buf))
    return "".join(out)


def norm(s):
    s = re.sub("[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]", "", s)
    return re.sub("[ٱأإآ]", "ا", s).replace("ى", "ي").strip()


def locate(word, verse=None):
    """(verse, word index) of a Qur'anic word or segment, for its recitation."""
    k = norm(word.split(" ")[0])
    if not k:
        return None
    order = ([verse] if verse else []) + [i for i in range(1, COUNT + 1) if i != verse]
    for n in order:
        for i, t in enumerate(VERSES[n - 1][0].split(" ")):
            if norm(t) == k:
                return n, i + 1
    if not verse:
        return None
    for i, t in enumerate(VERSES[verse - 1][0].split(" ")):
        t2 = norm(t)
        if t2.endswith(k) or t2.startswith(k):
            return verse, i + 1
    return None


def qword(w, verse=None, cls="qw"):
    """A Qur'anic word that recites itself when pressed."""
    at = locate(w, verse)
    if not at:
        return '<span class="' + cls + '" dir="rtl" lang="ar">' + e(w) + "</span>"
    return ('<button type="button" class="' + cls + ' say-word" data-v="' + str(at[0]) + '" data-i="' + str(at[1])
            + '" dir="rtl" lang="ar" title="Listen">' + e(w) + "</button>")


def listen(text):
    # Only the Qur'an is heard in the lessons; no machine reading of text.
    return ""


def ayah_words(n):
    return " ".join(
        '<button type="button" class="w say-word" data-v="' + str(n) + '" data-i="' + str(i + 1) + '">' + e(t) + "</button>"
        for i, t in enumerate(VERSES[n - 1][0].split(" ")))


def verse_block(n, words=True, play=True):
    tr = VERSES[n - 1][1]
    return (
        '<figure class="verse" data-verse-box="' + str(n) + '"><div class="ayah" dir="rtl" lang="ar">'
        + ayah_words(n)
        + ' <button type="button" class="end say-verse" data-v="' + str(n) + '" title="Recite the whole verse">﴿' + ar_num(n) + "﴾</button></div>"
        + '<figcaption class="trans">' + e(tr) + "</figcaption>"
        + ('<div class="audio-row"><button type="button" class="play say-verse" data-v="' + str(n) + '">▷ Recite the verse</button>'
           '<small>Tap a word to hear it · tap the verse number for the whole verse · Al-Minshawi</small></div>' if play else "")
        + "</figure>"
    )


def whole_surah():
    return ('<figure class="verse" data-verse-box="all"><div class="ayah" dir="rtl" lang="ar">' + " ".join(
        '<span data-verse-box="' + str(n + 1) + '">' + ayah_words(n + 1) + "</span>"
        + ' <button type="button" class="end say-verse" data-v="' + str(n + 1) + '">﴿' + ar_num(n + 1) + "﴾</button>"
        for n in range(COUNT)) + "</div></figure>")


def chips(items):
    """The verse's own index: jump to its parts."""
    return '<nav class="chips" aria-label="In this verse">' + "".join(
        '<a href="#' + e(i) + '">' + e(l) + "</a>" for i, l in items) + "</nav>"


def video(n):
    url = VIDEOS.get(n, "")
    if url.endswith(".mp4"):
        body = '<video controls preload="none" src="' + e(url) + '"></video>'
    elif url:
        body = '<iframe src="' + e(url) + '" allow="autoplay; fullscreen" allowfullscreen title="Verse ' + str(n) + ' video"></iframe>'
    else:
        body = '<div class="video-soon"><span>▶</span><b>Video explanation</b><small>Coming soon</small></div>'
    return '<div class="video" id="v' + str(n) + '-video">' + body + "</div>"


def table(head, rows, cls="", word_col=None, verse=None):
    h = "".join("<th>" + rich(x) + "</th>" for x in head)
    body = ""
    for r in rows:
        body += "<tr>" + "".join(
            # The table's Qur'anic words are shown, not sounded.
            "<td>" + ('<span class="qw" dir="rtl" lang="ar">' + e(c) + "</span>" if word_col is not None and j == word_col else rich(c)) + "</td>" for j, c in enumerate(r)) + "</tr>"
    return '<div class="tbl"><table class="' + cls + '"><thead><tr>' + h + "</tr></thead><tbody>" + body + "</tbody></table></div>"


KIND = {"V": ("verb", "Verb · فعل"), "N": ("noun", "Noun · اسم"), "P": ("particle", "Particle · حرف")}


def word_map(n, tiles, links):
    """Grammar at a glance: each word as a tile coloured by its class, then the
    relations between them. tiles: (word, class, Arabic role, English role)."""
    t = "".join(
        '<div class="tile ' + KIND[k][0] + '">' + qword(w, n, "qw big") + '<span class="kind">' + e(KIND[k][1]) + "</span>"
        + '<span class="role" dir="rtl" lang="ar">' + e(ra) + '</span><span class="role-en">' + e(ren) + "</span></div>"
        for w, k, ra, ren in tiles)
    l = "".join('<li><span class="rel-a" dir="rtl" lang="ar">' + e(a) + '</span><span class="arrow">' + e(sym) + '</span><span class="rel-b" dir="rtl" lang="ar">'
                + e(b) + "</span><small>" + rich(why) + "</small></li>" for a, sym, b, why in links)
    legend = '<div class="legend"><span class="verb">Verb</span><span class="noun">Noun</span><span class="particle">Particle</span></div>'
    return '<div class="wordmap"><div class="tiles" dir="rtl">' + t + "</div>" + legend + ('<ul class="relations">' + l + "</ul>" if links else "") + "</div>"


def ul(items):
    return "<ul>" + "".join("<li>" + rich(x) + "</li>" for x in items) + "</ul>"


def h2(en, a=""):
    return '<h2>' + e(en) + (' <span class="sep">|</span> ' + ar(a) if a else "") + "</h2>"


def h3(en, a="", id=""):
    return '<h3' + (' id="' + e(id) + '"' if id else "") + ">" + e(en) + (' <span class="sep">|</span> ' + ar(a) if a else "") + "</h3>"


def p(s, cls=""):
    return '<p' + (' class="' + cls + '"' if cls else "") + ">" + rich(s) + "</p>"


def card(title_en, title_ar, text, icon="✦", id="", speak=True):
    return ('<div class="card-x"' + (' id="' + e(id) + '"' if id else "") + '><div class="card-h"><span class="ic">' + icon + "</span>"
            + h3(title_en, title_ar) + (listen(text) if speak else "") + "</div>" + p(text) + "</div>")


def note(s, title="Note"):
    return '<aside class="note"><b>' + e(title) + "</b> " + rich(s) + "</aside>"


def mcq(qid, question, options, answer, layout=""):
    letters = "ABCDE"
    idx = letters.index(answer) if isinstance(answer, str) else answer
    opts = "".join('<button type="button" class="opt" data-i="' + str(i) + '"><b>' + letters[i] + ".</b> " + rich(o) + "</button>"
                   for i, o in enumerate(options))
    return ('<div class="mcq ' + layout + '" data-answer="' + str(idx) + '"><p class="q"><b>' + e(qid) + ".</b> " + rich(question) + "</p>"
            '<div class="opts">' + opts + '</div><p class="fb" aria-live="polite"></p></div>')


def quiz(title_en, title_ar, items, intro=""):
    body = "".join((h3(it[1], it[2] if len(it) > 2 else "") if isinstance(it, tuple) else it) for it in items)
    return ('<div class="quiz">' + (h2(title_en, title_ar) if title_en else "") + (p(intro) if intro else "") + body
            + '<div class="score"><b>Score:</b> <span class="got">0</span> / <span class="of">0</span> answered correctly'
            '</div></div>')


def written(qid, question, answer=None, lines=2):
    return ('<div class="written"><p class="q"><b>' + e(qid) + ".</b> " + rich(question) + "</p>"
            '<textarea rows="' + str(lines) + '" aria-label="' + e(qid) + ' answer" placeholder="Write your answer…"></textarea>'
            + ('<details class="model"><summary>Show the model answer</summary><p>' + rich(answer) + "</p></details>" if answer else "") + "</div>")


def classify(items, choices):
    rows = ""
    for qid, word, key in items:
        sel = "".join('<option value="' + e(k) + '">' + e(lbl) + "</option>" for k, lbl in choices)
        rows += ('<div class="cls-row" data-key="' + e(key) + '"><b>' + e(qid) + "</b> " + qword(word)
                 + ' <select aria-label="' + e(qid or word) + '"><option value="">—</option>' + sel + '</select><span class="mark"></span></div>')
    return '<div class="classify">' + rows + '<button type="button" class="check">Check answers</button> <span class="cls-score"></span></div>'


def fill(rows, head):
    h = "".join("<th>" + rich(x) + "</th>" for x in head)
    body = ""
    for r in rows:
        body += "<tr>" + "".join(
            ('<td><input dir="rtl" lang="ar" data-key="' + e(c[1]) + '" aria-label="answer"/><span class="mark"></span></td>' if isinstance(c, tuple)
             else "<td>" + rich(c) + "</td>") for c in r) + "</tr>"
    return ('<div class="fill"><div class="tbl"><table><thead><tr>' + h + "</tr></thead><tbody>" + body
            + '</tbody></table></div><button type="button" class="check-fill">Check</button></div>')


CSS = open(os.path.join(HERE, "lesson.css")).read()
JS = open(os.path.join(HERE, "lesson.js")).read()


def page(book_en, book_ar, subtitle, sections, foot):
    """sections: list of (tab label, html). Builds the whole lesson file."""
    tabs = "".join('<button type="button">' + e(lbl) + "</button>" for lbl, _ in sections)
    body = ""
    for i, (lbl, content) in enumerate(sections):
        pager = '<div class="pager">' + (
            '<button type="button" class="btn" data-prev>← ' + e(sections[i - 1][0]) + "</button>" if i else "<span></span>"
        ) + ('<button type="button" class="btn" data-next>' + e(sections[i + 1][0]) + " →</button>" if i < len(sections) - 1 else "<span></span>") + "</div>"
        body += "<section>" + content + pager + "</section>"
    js = JS.replace("__TIMINGS__", json.dumps(TIMINGS)).replace("__SURAH__", str(NUM))
    return (
        '<!doctype html><html lang="en"><head><meta charset="utf-8"/>'
        '<meta name="viewport" content="width=device-width,initial-scale=1"/>'
        "<title>Lesson " + LESSON + " · " + e(META["title_en"]) + " · " + e(book_en) + "</title>"
        '<link rel="preconnect" href="https://fonts.googleapis.com"/>'
        '<link href="https://fonts.googleapis.com/css2?family=Amiri+Quran&family=Amiri:wght@400;700&display=swap" rel="stylesheet"/>'
        "<style>" + CSS + "</style></head><body>"
        '<header class="hero"><div class="seal" aria-hidden="true"><span>' + e(META.get("seal_ar") or META["name_ar"]) + "</span><small>LESSON " + LESSON + "</small></div>"
        '<div class="hero-text"><div class="brand">UMA Academy · Qur\'anic Arabic · ' + e(META.get("juz_name_en", "")) + "</div>"
        "<h1>Lesson " + LESSON + " · " + e(META["title_en"]) + " " + ar(META["name_ar"]) + "</h1>"
        '<div class="facts"><span>Surah ' + str(NUM) + "</span><span>" + str(COUNT) + (" verse" if COUNT == 1 else " verses") + "</span>"
        "<span>Juzʾ " + str(META.get("juz", "")) + '</span><span class="book">' + e(book_en) + " · " + ar(book_ar) + "</span></div>"
        '<p class="sub">' + e(subtitle) + "</p></div></header>"
        '<nav class="tabs" aria-label="Lesson sections">' + tabs + "</nav><main>" + body + "</main>"
        "<footer>" + foot + "</footer><script>" + js + "</script></body></html>"
    )


REFS = [
    ("Qur'anic text and verse numbering", "https://quran.com/%d" % NUM),
    ("Sūrah introduction · Quran.com", "https://quran.com/ar/%d/info" % NUM),
    ("Tafsīr al-Saʿdī", "https://quran.ksu.edu.sa/tafseer/saadi/sura%d.htm" % NUM),
    ("Quranic Arabic Corpus, word-by-word morphology", "https://corpus.quran.com/wordbyword.jsp?chapter=%d&verse=1" % NUM),
    ("Muḥyī al-Dīn al-Darwīsh, Iʿrāb al-Qurʾān wa Bayānuh", "https://quranpedia.app/uloom/darwish/sura%d-aya1.html" % NUM),
]


def refs(items=REFS, extra=""):
    return (h2("References and editorial basis", "الْمَرَاجِعُ") + '<ul class="refs">'
            + "".join('<li>' + rich(t) + ' — <a href="' + e(u) + '" target="_blank" rel="noopener">' + e(u) + "</a></li>" for t, u in items)
            + "</ul>" + (p(extra) if extra else ""))


SURAH_BAR = ('<div class="audio-row surah-bar"><button type="button" class="play" data-surah="1">▷ Recite the whole surah</button>'
             '<small>Mohamed Siddiq Al-Minshawi · محمد صديق المنشاوي · Murattal</small></div>')

FOOT = ("© UMA Academy · Qur'anic Arabic · Lesson " + LESSON + ". The Qur'anic text is primary; English translations, examples and explanations "
        "are original educational wording. Recitation: Mohamed Siddiq Al-Minshawi (Murattal), with word timings from the Quran.com audio "
        "service; an internet connection is required.")
