#!/bin/sh
# Packs the surah-lesson skill for Claude (claude.ai → Settings → Capabilities
# → Skills): the instructions, the template, the build and the An-Nās example.
set -e
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
mkdir -p "$tmp/surah-lesson/lessons/surahs/114-an-nas" "$tmp/surah-lesson/lessons/template"
cp .claude/skills/surah-lesson/SKILL.md "$tmp/surah-lesson/"
cp lessons/README.md lessons/build.py lessons/tools.js "$tmp/surah-lesson/lessons/"
cp lessons/template/common.py lessons/template/lesson.css lessons/template/lesson.js lessons/template/surah-img.html "$tmp/surah-lesson/lessons/template/"
cp public/fonts/amiri-quran-arabic.woff2 "$tmp/surah-lesson/lessons/template/"
sed -i 's#url("../../public/fonts/amiri-quran-arabic.woff2")#url("amiri-quran-arabic.woff2")#' "$tmp/surah-lesson/lessons/template/surah-img.html"
cp lessons/surahs/114-an-nas/surah.json lessons/surahs/114-an-nas/timings.json lessons/surahs/114-an-nas/*.py "$tmp/surah-lesson/lessons/surahs/114-an-nas/"
rm -f lessons/surah-lesson-skill.zip
(cd "$tmp" && zip -qr - surah-lesson) > lessons/surah-lesson-skill.zip
rm -rf "$tmp"
echo "lessons/surah-lesson-skill.zip"
