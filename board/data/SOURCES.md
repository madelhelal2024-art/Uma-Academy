# Board data sources (do not edit these files by hand)

| File | Source | Licence | SHA-256 |
|---|---|---|---|
| `tanzil-quran-uthmani.txt` | Tanzil Quran Text, Uthmani, version 1.1, downloaded 2026-12-23 from tanzil.net with pause marks, sajdah signs and rub-el-hizb signs | CC BY 3.0, verbatim copies only | `4b91f9e6e8ac645d039e4ed85b3be492e795232a31cd22d668ac58238722e26f` |
| `tanzil-quran-data.js` | Tanzil Quran Metadata 1.0 (surahs, Madani pages) | CC BY 3.0 | `9e9930c592aaa34b5c7a79ff4e99ffdc782263a266090bfe2c49e4ed4bac4ca4` |

`scripts/board-data.mjs` splits the text into the 604 pages of the Madani
mushaf without changing a character; `tests/board-quran.test.mjs` checks the
hashes above and that every verse in every page file equals its source line.
To update: download the new version from tanzil.net, replace the file, and
update the hash here and in the test after a specialist review.

Fonts: Amiri Quran and Noto Naskh Arabic, SIL Open Font License 1.1.
