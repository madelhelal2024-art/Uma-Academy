#!/usr/bin/env python3
"""Turns a copy of the Arabic Light platform into the academy in brand.json.
Run once on fresh upstream files: names, domains and the copper palette only.
Colours keep their WCAG luminance or get darker, so text contrast holds."""
import colorsys, json, pathlib, re, subprocess, sys
root = pathlib.Path(__file__).resolve().parents[2]
B = json.loads((root / "scripts/brand/brand.json").read_text())
KEEP = {"ff3d00", "b45309", "c2410c", "f08c00", "954222", "813829"}  # warnings, errors, Google's logo
SKIP = re.compile(r"^(archive/|scripts/brand/|public/pdfjs/|board/data/|package-lock\.json|games-studio/package-lock\.json|THIRD_PARTY|public/dark-site\.css|app/dark\.css)")
TEXT = re.compile(r"\.(css|tsx?|mjs|mts|js|json|jsonc|webmanifest|html|py|svg|sql|mdc?|ya?ml|sh)$")

def lum(c):
    f = lambda v: v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2])

def at(h, s, target):
    lo, hi = 0.0, 1.0
    for _ in range(30):
        m = (lo + hi) / 2
        if lum(colorsys.hls_to_rgb(h / 360, m, s)) < target: lo = m
        else: hi = m
    return [round(x * 255) for x in colorsys.hls_to_rgb(h / 360, lo, s)]

def shift(rgb):
    if "%02x%02x%02x" % tuple(rgb) in KEEP: return rgb
    c = [x / 255 for x in rgb]
    h, _, s = colorsys.rgb_to_hls(*c); h *= 360; y = lum(c)
    if not 8 <= h < 34 or max(rgb) - min(rgb) < 5: return rgb
    if y > .7: return at(75, min(s, .45), y)            # pale tints: warm ivory
    if y < .09: return at(160, min(s, .6), y)           # dark grounds: deep green
    if s < .4: return at(110, s * .4, y)                # greys
    if y < .2: return at(161, .66, y * .42)             # main colour: UMA green
    return at(42, min(s, .72), y)                       # accents: UMA gold

def hexed(m):
    h = m[1]; full = h if len(h) == 6 else "".join(x * 2 for x in h)
    old = [int(full[i:i + 2], 16) for i in (0, 2, 4)]; new = shift(old)
    return m[0] if new == old else "#%02x%02x%02x" % tuple(new)

def rgba(m):
    old = [int(m[i]) for i in (2, 4, 6)]
    if max(old) > 255: return m[0]
    n = shift(old)
    return m[0] if n == old else f"{m[1]}{n[0]}{m[3]}{n[1]}{m[5]}{n[2]}"

NAMES = [
    (r"arabiclightacademy\.(com|org)", B["domain"]),
    (r"arabic\.light\.academy|arabiclightacademy(?!\.)", B["slug"]),
    (r"أكاديمية نور العربية|أكاديمية أرابيك لايت|أكاديمية Arabic Light( Academy)?", B["ar"]),
    (r"أرابيك لايت|نور العربية", B["ar"]),
    (r"ARABIC LIGHT ACADEMY", B["en"].upper()),
    (r"Arabic Light Academy", B["en"]), (r"Arabic Light", B["short"]), (r"ARABIC LIGHT", B["short"]),
    (r"arabic-light-academy", B["slug"]),
]
files = subprocess.check_output(["git", "ls-files", "-co", "--exclude-standard", "-z"], cwd=root).decode().split("\0")
n = 0
for f in filter(None, files):
    p = root / f
    if SKIP.match(f) or not TEXT.search(f) or not p.is_file(): continue
    t = old = p.read_bytes().decode("utf-8")
    for a, b in NAMES: t = re.sub(a, lambda _: b, t)
    if not f.endswith((".md", ".mdc", ".sql")):
        t = re.sub(r"(?<![&\w])#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b", hexed, t)
        t = re.sub(r"(rgba?\(\s*)(\d+)([ ,]+)(\d+)([ ,]+)(\d+)", rgba, t)
    if t != old: p.write_bytes(t.encode()); n += 1
print(n, "files changed")
