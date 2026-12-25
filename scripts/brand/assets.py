#!/usr/bin/env python3
"""Logos and icons from source-logo.png; takes the old mark off the pictures.
Needs pillow, numpy, opencv-python-headless. Run once on fresh upstream files."""
import pathlib, cv2, numpy as np
from PIL import Image
root = pathlib.Path(__file__).resolve().parents[2]; P = root / "public"
src = Image.open(root / "scripts/brand/source-logo.png").convert("RGBA").crop((255, 0, 666, 606))
a = np.array(src); a[(a[..., :3].min(-1) > 250)] = 0; shield = Image.fromarray(a)
shield = shield.crop(shield.getbbox())
mark = shield.crop((0, 0, shield.width, int(shield.height * .64)))
def fit(img, w, h, pad=0, bg=(0, 0, 0, 0)):
    c = Image.new("RGBA", (w, h), bg); k = min((w - 2 * pad) / img.width, (h - 2 * pad) / img.height)
    i = img.resize((max(1, round(img.width * k)), max(1, round(img.height * k))), Image.LANCZOS)
    c.alpha_composite(i, ((w - i.width) // 2, (h - i.height) // 2)); return c
for name in ("logo-color", "logo-white"):
    for ext in ("png", "webp"):
        size = Image.open(P / f"brand/{name}.{ext}").size; fit(shield, *size).save(P / f"brand/{name}.{ext}")
fit(shield, *Image.open(P / "brand/mark-color.png").size).save(P / "brand/mark-color.png")
fit(shield, *Image.open(P / "v18/logo.png").size).save(P / "v18/logo.png")
cream = (241, 241, 235, 255)
for f, pad in (("apple-touch-icon.png", 12), ("icon-192.png", 12), ("icon-512.png", 32), ("icon-maskable-512.png", 90)):
    im = Image.open(P / f); fit(shield, *im.size, pad, cream).convert("RGB").save(P / f)
fit(shield, 256, 256, 6).save(P / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
# x, y, right, bottom of the old mark, as shares of the picture; True: draw the new logo there
D = {2: (188, 162, 212, 188, 0, 0), 3: (565, 158, 588, 182, 1, 0), 11: (1697, 130, 1720, 152, 4, 0),
     23: (1297, 501, 1320, 523, 3, 1), 44: (1692, 517, 1719, 547, 4, 1), 52: (158, 896, 186, 925, 0, 2),
     66: (647, 902, 683, 933, 1, 2), 71: (1767, 902, 1805, 937, 4, 2), 72: (243, 1295, 278, 1323, 0, 3),
     76: (952, 1265, 987, 1299, 2, 3), 77: (1312, 1286, 1345, 1316, 3, 3), 78: (1589, 1296, 1622, 1328, 4, 3),
     17: (431, 1581, 454, 1606, 1, 4)}
N = {8: (941, 99, 992, 146, 2, 0), 10: (1341, 86, 1428, 157, 3, 0), 75: (605, 1215, 672, 1272, 1, 3), 79: (178, 1596, 218, 1636, 0, 4)}
for i, v in {**D, **N}.items():
    p = P / f"v18/{i}.webp"; im = Image.open(p).convert("RGBA"); k = max(im.width / 395, im.height / 390, 1)
    x0, y0, x1, y1 = [int((q * 2000 / 1932 - 400 * v[4 + j % 2]) * k) for j, q in enumerate(v[:4])]
    x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, im.width), min(y1, im.height)
    rgb = np.array(im.convert("RGB")); m = np.zeros(rgb.shape[:2], np.uint8); m[y0:y1, x0:x1] = 255
    out = Image.fromarray(cv2.inpaint(rgb, m, 5, cv2.INPAINT_TELEA)).convert("RGBA"); out.putalpha(im.getchannel("A"))
    if i in N:
        w, h = x1 - x0, y1 - y0; out.alpha_composite(fit(shield, w, h), (x0, y0))
    out.save(p, quality=88)
