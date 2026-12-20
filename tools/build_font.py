# /// script
# requires-python = ">=3.11"
# dependencies = ["fonttools==4.*", "brotli==1.*"]
# ///
"""Build the Plain theme's Chinese font: a subset of Chiron Hei HK Bold.

Run it with uv, which installs what it needs:

    uv run tools/build_font.py

Chiron Hei HK, which CantoCaptions recommends for subtitles, draws Hong Kong forms. The
whole font is 14 MB, so this keeps only the characters the game can show: every Chinese
character in the Cantonese pack's data (its words, both scripts, its standard and its
lookalikes) and in the Cantonese samples, with Chinese punctuation and full-width forms. A
typo the game plants is then drawn in the same font as the line around it. Characters of a
player's own file that are left out are drawn in the device's font.

It downloads the font once into tools/.cache/, checks it against its checksum, and writes
packages/theme-plain/fonts/chiron-hei-hk-bold.woff2 with the font's licence beside it. Run
it again after rebuilding the Cantonese data or the samples.
"""

from __future__ import annotations

import hashlib
import re
import urllib.request
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / "tools" / ".cache"
OUT = ROOT / "packages" / "theme-plain" / "fonts"

COMMIT = "ddb5fd115d7c059fefd53927f0c67f16945f30dd"
BASE = f"https://raw.githubusercontent.com/chiron-fonts/chiron-hei-hk/{COMMIT}"
FONT = (f"{BASE}/STATIC_TTF/ChironHeiHK-B.ttf", "4a89938ccc453542766b9a3cff89aba32f8f3c057999fcb25611ec3b53eab72e")
LICENSE = f"{BASE}/LICENSE.md"

# Where the characters come from.
SOURCES = [
    *sorted((ROOT / "packages" / "pack-cantonese" / "data").glob("*.json")),
    *sorted((ROOT / "packages" / "library-cantocaptions-samples" / "media").glob("*.srt")),
]

HAN = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\U00020000-\U0003ffff]")
# Chinese punctuation (U+3000 to U+303F) and full-width forms (U+FF00 to U+FFEF).
PUNCTUATION = "".join(map(chr, [*range(0x3000, 0x3040), *range(0xFF00, 0xFFF0)]))


def download(url: str, name: str, sha256: str | None = None) -> Path:
    path = CACHE / name
    if not path.exists():
        print(f"Downloading {url}")
        CACHE.mkdir(parents=True, exist_ok=True)
        with urllib.request.urlopen(url) as response:
            path.write_bytes(response.read())
    if sha256 and hashlib.sha256(path.read_bytes()).hexdigest() != sha256:
        raise SystemExit(f"{path} does not match its checksum. Delete it and try again.")
    return path


def main() -> None:
    font_path = download(FONT[0], "ChironHeiHK-B.ttf", FONT[1])
    licence = download(LICENSE, "ChironHeiHK-LICENSE.md")

    wanted: set[str] = set()
    for source in SOURCES:
        wanted.update(HAN.findall(source.read_text(encoding="utf-8")))
    have = TTFont(font_path).getBestCmap()
    missing = [c for c in wanted if ord(c) not in have]

    options = subset.Options()
    options.flavor = "woff2"
    options.layout_features = ["*"]
    options.hinting = False
    options.desubroutinize = True
    font = subset.load_font(str(font_path), options)
    subsetter = subset.Subsetter(options)
    subsetter.populate(text="".join(sorted(wanted)) + PUNCTUATION)
    subsetter.subset(font)

    OUT.mkdir(parents=True, exist_ok=True)
    out = OUT / "chiron-hei-hk-bold.woff2"
    subset.save_font(font, str(out), options)
    (OUT / "OFL.md").write_bytes(licence.read_bytes())
    print(
        f"{len(wanted) - len(missing)} characters ({len(missing)} not in the font), "
        f"{out.stat().st_size / 1e6:.1f} MB: {out.relative_to(ROOT)}"
    )


if __name__ == "__main__":
    main()
