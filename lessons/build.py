#!/usr/bin/env python3
"""Build a surah's four interactive lessons.

    python3 lessons/build.py lessons/surahs/113-al-falaq

Reads <folder>/surah.json and the four book files (student.py, workbook.py,
grammar.py, irab.py; any that exist), and writes <folder>/out/<book>.html.
With internet access it saves Al-Minshawi's word timings for the surah to
<folder>/timings.json first; without it the lessons fetch them when opened.
Then it checks each file: size under 4 MB, every multiple-choice answer key in
range, and the Qur'anic words it plays found in the verses.
"""
import json, os, re, subprocess, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
BOOKS = ["student", "workbook", "grammar", "irab"]


def fetch_timings(folder, number):
    path = os.path.join(folder, "timings.json")
    if os.path.exists(path):
        return "kept"
    url = "https://api.qurancdn.com/api/qdc/audio/reciters/9/audio_files?chapter=%d&segments=true" % number
    try:
        with urllib.request.urlopen(url, timeout=20) as r:
            f = json.load(r)["audio_files"][0]
    except Exception as e:  # offline: the lesson fetches them itself
        return "not saved (%s); the lessons will fetch them when opened" % e.__class__.__name__
    v = {}
    for t in f["verse_timings"]:
        v[int(t["verse_key"].split(":")[1])] = [
            int(t["timestamp_from"]), int(t["timestamp_to"]),
            [[int(a), int(b), int(c)] for a, b, c in t["segments"]],
        ]
    json.dump({"url": f["audio_url"], "v": v}, open(path, "w"))
    return "saved"


def check(html, meta, book):
    problems = []
    size = len(html.encode("utf-8"))
    if size > 4 * 1024 * 1024:
        problems.append("larger than 4 MB (%d bytes)" % size)
    for m in re.finditer(r'<div class="mcq[^"]*" data-answer="(\d+)">(.*?)<p class="fb"', html, re.S):
        options = m.group(2).count('class="opt"')
        if int(m.group(1)) >= options:
            q = re.sub("<[^>]+>", "", m.group(2))[:60]
            problems.append("answer key out of range: " + q)
    count = len(meta["verses"])
    for v, i in re.findall(r'data-v="(\d+)" data-i="(\d+)"', html):
        words = meta["verses"][int(v) - 1][0].split(" ") if 0 < int(v) <= count else []
        if not 0 < int(i) <= len(words):
            problems.append("word %s of verse %s does not exist" % (i, v))
    if "__TIMINGS__" in html or "__SURAH__" in html:
        problems.append("template placeholders left in the file")
    return size, sorted(set(problems))


def main():
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    folder = os.path.abspath(sys.argv[1])
    meta = json.load(open(os.path.join(folder, "surah.json"), encoding="utf-8"))
    print("Surah", meta["number"], meta["title_en"], "· lesson", meta.get("lesson"))
    print("Timings:", fetch_timings(folder, int(meta["number"])))
    os.makedirs(os.path.join(folder, "out"), exist_ok=True)
    env = dict(os.environ, SURAH_DIR=folder, PYTHONPATH=os.path.join(HERE, "template"))
    failed = False
    for book in BOOKS:
        src = os.path.join(folder, book + ".py")
        if not os.path.exists(src):
            print("  %-9s skipped (no %s.py)" % (book, book))
            continue
        out = os.path.join(folder, "out", book + ".html")
        run = subprocess.run([sys.executable, src, out], cwd=folder, env=env, capture_output=True, text=True)
        if run.returncode:
            failed = True
            print("  %-9s FAILED\n%s" % (book, run.stderr[-3000:]))
            continue
        size, problems = check(open(out, encoding="utf-8").read(), meta, book)
        failed |= bool(problems)
        print("  %-9s %6.0f KB  %s" % (book, size / 1024, "ok" if not problems else "; ".join(problems)))
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
