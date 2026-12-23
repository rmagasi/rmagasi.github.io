#!/usr/bin/env python3
"""Smaller copies of the post pictures, in the sizes the blog really shows.

The pictures are 2400 pixels wide, for link previews and the large view. A post shows them 756 pixels wide.
Browsers shrink fast, not carefully, and small text turns soft. These copies are shrunk carefully and slightly
sharpened, and _includes/post-picture.html offers them to the browser.

The deploy runs this before the build (needs Pillow):   python3 tools/post_picture_sizes.py
The copies are not in git. Without them the blog shows the large picture.
"""
import sys
from pathlib import Path

from PIL import Image, ImageFilter

# The same list is in _includes/post-picture.html. 230: post lists, 532: latest post on the home page,
# 756: post, the others are for screens with more than 100 % scaling
WIDTHS = (230, 460, 532, 756, 945, 1134, 1512)


def main() -> int:
    folder = Path(__file__).resolve().parent.parent / "assets/img/posts"
    out = folder / "sizes"
    out.mkdir(exist_ok=True)
    done = 0
    for src in sorted(folder.glob("og-*.*")):
        if src.suffix.lower() not in (".png", ".jpg", ".jpeg", ".webp"):
            continue
        img = Image.open(src).convert("RGBA").convert("RGB")
        if img.width < max(WIDTHS) or abs(img.width / img.height - 40 / 21) > 0.02:
            print(f"left as it is, not a 1200x630 picture in double resolution: {src.name}")
            continue
        for width in WIDTHS:
            # the frame is 40:21 with a 1px border, so the inside is a little lower. Cut that off here,
            # then one pixel of the copy is one pixel on the screen
            height = round((width + 2) * 21 / 40 - 2)
            cut = max(0.0, (img.height - img.width * height / width) / 2)
            small = img.resize((width, height), Image.Resampling.LANCZOS, box=(0, cut, img.width, img.height - cut))
            small = small.filter(ImageFilter.UnsharpMask(0.6, 60 if width <= 756 else 40, 0))
            small.save(out / f"{src.stem}-{width}.webp", lossless=True, method=4)
        done += 1
    print(f"{done} pictures, {done * len(WIDTHS)} copies, {sum(f.stat().st_size for f in out.glob('*.webp')) // 1024} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
