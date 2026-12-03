"""Draws the app icons into ../icons. Run: python3 tools/make-icons.py (needs Pillow).
Lines of a lyric sheet fading away: a full amber line, then shorter ones, then just first-letter dots."""
from pathlib import Path
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "icons"
BG = (23, 21, 26)          # stage dark
AMBER = (242, 181, 68)     # the words
FADE = (120, 104, 72)      # fading words
DIM = (74, 68, 82)         # nearly gone
TEAL = (127, 208, 198)     # a chord


def bar(d, x, y, w, h, col):
    d.rounded_rectangle([x, y, x + w, y + h], radius=h / 2, fill=col)


def draw(size: int) -> Image.Image:
    s = 1024
    img = Image.new("RGB", (s, s), BG)
    d = ImageDraw.Draw(img)
    left, h = 262, 64
    d.ellipse([left, 250, left + 70, 320], fill=TEAL)          # a chord dot over the first line
    bar(d, left, 352, 500, h, AMBER)                            # line 1: all there
    bar(d, left, 462, 340, h, AMBER)
    bar(d, left + 370, 462, 130, h, FADE)                       # line 2: fading
    bar(d, left, 572, 180, h, FADE)
    for i in range(4):                                          # line 3: first letters only
        x = left + 220 + i * 74
        d.ellipse([x, 572, x + h, 572 + h], fill=DIM)
    d.ellipse([left, 682, left + h, 682 + h], fill=FADE)        # line 4: one word left
    return img.resize((size, size), Image.LANCZOS)


OUT.mkdir(exist_ok=True)
for name, size in [("icon-192.png", 192), ("icon-512.png", 512), ("apple-touch-icon.png", 180)]:
    draw(size).save(OUT / name, optimize=True)
    print("wrote", OUT / name)
