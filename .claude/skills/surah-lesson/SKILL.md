---
name: surah-lesson
description: Build the four interactive lessons (Student Book, Workbook, Grammar Book, I'rab Book) of one surah for the Qur'anic Arabic series of UMA Academy from its DOCX books, check them, and upload them to the platform. Use when the user sends the DOCX (or Markdown/PDF) books of a surah, asks to add a surah or lesson to Juz 'Amma or another juz', or says ضيف سورة / اعمل درس سورة / ارفع السورة.
---

# Surah lesson: from the four books to the platform

A surah lesson is four self-contained HTML files, one per book, built from the
surah's content with one shared template. The platform shows them in the reader
(Library → Qur'anic Arabic → juz' → book → surah). Lesson 01, Surah An-Nās
(`lessons/surahs/114-an-nas/`), is the reference: copy its structure, never its
content.

Paths below are relative to the folder that holds `lessons/` (the repository
root, or the root of this skill's package).

## What you need

- The surah's four books (DOCX preferred). Read every file completely before
  writing anything. Convert with `pandoc -t gfm file.docx -o file.md` or
  python-docx.
- Python 3. Node with Playwright only for `check`, `picture` and `upload`
  (optional; without them hand the user the HTML files).

## Steps

1. **Create the surah folder** `lessons/surahs/<NNN>-<slug>/`, for example
   `113-al-falaq`.
2. **Write `surah.json`** (copy An-Nās's and change every field):
   - `number`: the surah number; `lesson`: its order in the juz' (An-Nās 1,
     Al-Falaq 2, …): this is the position it takes in each book's list.
   - `juz`, `juz_name_en`, `series`, `volume_part` (for Juz ʿAmma:
     `"Qur'anic Arabic"`, `"Juz 'Amma"`).
   - `name_ar` (with ḥarakāt, e.g. `سُورَةُ الْفَلَقِ`), `seal_ar` (the short name
     on the hero and picture, e.g. `الْفَلَق`), `title_en` (`Surah Al-Falaq`),
     `title_ar` (`سورة الفلق`), `slug`.
   - `verses`: `[[Uthmani text, English translation], …]` in order. Copy the
     Qur'anic text from the books exactly (verse strips); never type it from
     memory. Words must be separated by single spaces: the recitation plays the
     n-th word of the verse.
   - `free`: true only if the user says this surah is a free preview.
   - `status`: `"Published"` (or `"Draft"` to check before showing).
   - `videos`: `{"1": "https://…"}` when the user gives explanation videos (a
     YouTube/Vimeo/muse.ai link or an .mp4 URL); otherwise `{}`.
3. **Write the four book files** `student.py`, `workbook.py`, `grammar.py`,
   `irab.py`. Start from An-Nās's files and replace the content section by
   section with the new books' content:
   - Keep the books' wording. Do not invent, summarise or "improve" content.
     If something in the source is wrong or missing (an empty heading, a wrong
     answer key, an English gloss that contradicts the Arabic), keep a list and
     report it to the user at the end instead of silently changing it; fix only
     what is clearly an error and say what you fixed.
   - Answer keys come from the books' keys. `mcq(id, question, options, "B")`
     takes the letter of the correct option; `classify` and `fill` take the
     expected answer per item.
   - Student Book verse pages: the word table (`table(..., word_col=0,
     verse=n)`), overall meaning, the grammar map (`MAPS[n]`: one tile per word
     or segment with class V/N/P, Arabic role, English role, and the relations
     between words, taken from the I'rab and Grammar books), notes,
     conjugation, rhetoric, benefit.
   - Tabs: Introduction, Verse 1…n, Review, Final quiz, References (Student
     Book); the books' own sections for the others.
4. **Build:** `python3 lessons/build.py lessons/surahs/<folder>`. Every book must
   print `ok`. It saves Al-Minshawi's word timings when online; offline, the
   lessons fetch them when opened (both work).
5. **Check** (if Playwright is available):
   `node lessons/tools.js check lessons/surahs/<folder>`: every quiz, table and
   classification must reach full marks with its own key and show no page
   errors. Open one lesson and press a word and a verse number to hear them.
6. **Picture:** `node lessons/tools.js picture lessons/surahs/<folder>` makes
   `out/surah.jpg` (the surah's name in Mushaf script) for the book's list.
7. **Book view (optional):** put sample pages of each printed book as
   `out/pages-student.pdf`, `pages-workbook.pdf`, `pages-grammar.pdf`,
   `pages-irab.pdf`. Free lessons get a few pages only when the full PDF is
   sold separately; ask the user if unsure.
8. **Upload:**
   - With access to the site and the admin password:
     `ADMIN_PASSWORD=… node lessons/tools.js upload lessons/surahs/<folder> <site> <admin email>`
     (`SHARE=<token>` for a protected preview). It replaces the surah's
     "Coming soon" entry in each book, with the picture and book pages. Never
     put the password in a file, a commit or the chat.
   - Otherwise give the user the four files in `out/` and the picture, and point
     them to the manual steps in `lessons/README.md`.
9. **Report:** what was built and uploaded (links), the check results, and the
   list of content problems found in the source books.

## Rules for any lesson HTML (also files made elsewhere)

The reader opens lessons in a sandbox: an opaque origin with no cookies and no
storage. A lesson file must therefore:

- be one self-contained `.html` file under 4 MB (images inline as data URLs or
  on full `https://` links; no relative links to other local files);
- not use `localStorage`, `sessionStorage`, `indexedDB` or cookies (they throw
  in the sandbox; wrap any use in try/catch or remove it);
- not navigate the page around it (`window.top`, `parent.location`);
- load fonts, libraries, audio and video only over `https://`.

The template follows these rules; keep them when you add anything by hand.

## Template reference (`lessons/template/common.py`)

`verse_block(n)`, `whole_surah()`, `SURAH_BAR`, `chips([(id,label)])`,
`video(n)`, `table(head, rows, word_col=None, verse=None)`, `word_map(n, tiles,
links)`, `card(title_en, title_ar, text, icon, id)`, `note(text, title)`,
`ul(items)`, `p(text)`, `h2/h3(en, ar)`, `mcq(id, q, options, "A".."D" or index,
layout)`, `quiz(title_en, title_ar, items, intro)`, `written(id, q, answer)`,
`classify([(id, word, key)], [(key, label)])`, `fill(rows, head)` with
`("?", expected)` cells, `qword(word, verse)`, `refs(items, extra)`,
`page(book_en, book_ar, subtitle, sections, FOOT)`. Arabic inside English text is
marked automatically (`rich`). Fonts: Arial for text, Amiri Quran for the
Qur'anic text.
