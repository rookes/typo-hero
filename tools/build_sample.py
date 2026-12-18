# /// script
# requires-python = ">=3.11,<3.14"
# dependencies = ["stable-ts==2.19.*"]
# ///
"""Build the English sample library's media: one audio file and one subtitle file per story.

Run it with uv, which installs what it needs:

    uv run tools/build_sample.py [--only open-window] [--model base.en]

For each story in packages/library-english-samples/samples.json, it:

1. downloads the LibriVox recording and the Project Gutenberg text, once, into
   tools/.cache/samples/, and checks each against its checksum;
2. cuts the story out of the text;
3. times every word of the text against the recording with stable-ts, which uses a Whisper
   speech model to align known text (it does not guess the words);
4. groups the words into subtitle lines of at most 42 characters and 6 seconds. Each
   paragraph's breaks are chosen together, the way subtitle tools do: a break at the end of
   a sentence is best, then one at a comma or a pause, and very short lines are avoided;
5. trims the reader's spoken LibriVox introduction and closing, and saves mono MP3 audio at
   48 kbps, which plays everywhere.

The output goes to packages/library-english-samples/media/ and is committed, so the app never
runs this script. It prints a short report, then checks the timing: it cuts out a sample of
lines by their times, transcribes each with Whisper, and compares the words heard with the
line's own. A badly timed line hears other words.
"""

from __future__ import annotations

import argparse
import difflib
import hashlib
import json
import re
import subprocess
import sys
import urllib.request
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
LIBRARY = ROOT / "packages" / "library-english-samples"
CACHE = ROOT / "tools" / ".cache" / "samples"
MEDIA = LIBRARY / "media"

MAX_CHARS = 42  # the longest subtitle line
MAX_SECONDS = 6.0  # the longest time a line's words take to say
TARGET_CHARS = 36  # lines shorter than this cost a little; much shorter ones cost a lot
MIN_SECONDS = 1.0  # the shortest time a line stays up
HOLD = 0.3  # how long a line stays after its last word, when there is time
PAUSE = 0.5  # a silence this long is a good place for a break
GAP = 2.0  # a silence this long always ends a line
LEAD = 0.5  # audio kept before the story's first word
TAIL = 1.5  # audio kept after its last word
BITRATE = "48k"


@dataclass
class Word:
    text: str  # with its punctuation and no spaces
    start: float
    end: float
    paragraph: bool  # true for the first word of a paragraph


def fetch(url: str, name: str, sha256: str) -> Path:
    """A file downloaded once into the cache, checked against its checksum."""
    path = CACHE / name
    if not path.exists():
        print(f"Downloading {url}")
        CACHE.mkdir(parents=True, exist_ok=True)
        request = urllib.request.Request(url, headers={"User-Agent": "typo-hero-sample-builder"})
        with urllib.request.urlopen(request) as response:
            path.write_bytes(response.read())
    digest = hashlib.sha256(path.read_bytes()).hexdigest()
    if digest != sha256:
        sys.exit(f"{path} has checksum {digest}, expected {sha256}. Delete it and retry.")
    return path


def story_paragraphs(path: Path, start: str, end: str) -> list[str]:
    """The story's paragraphs, cut out of the Gutenberg text, each on one line."""
    text = path.read_text("utf-8").replace("\r\n", "\n")
    i = text.index(start)
    j = text.index(end, i) + len(end)
    story = text[i:j].replace("_", "")  # Gutenberg marks italics with underscores
    paragraphs = [re.sub(r"\s+", " ", p).strip() for p in re.split(r"\n\s*\n", story)]
    return [p for p in paragraphs if p]


def align(audio: Path, paragraphs: list[str], model_name: str) -> list[Word]:
    """Every word of the text with the time it is spoken, by stable-ts. Kept in the cache."""
    key = hashlib.sha256(f"{model_name}\n{audio.name}\n{paragraphs}".encode()).hexdigest()[:16]
    cached = CACHE / f"{audio.stem}.{key}.words.json"
    if cached.exists():
        return [Word(**w) for w in json.loads(cached.read_text("utf-8"))]
    words = align_now(audio, paragraphs, model_name)
    cached.write_text(json.dumps([w.__dict__ for w in words]), "utf-8")
    return words


def align_now(audio: Path, paragraphs: list[str], model_name: str) -> list[Word]:
    import stable_whisper  # installed by uv from the script header

    model = stable_whisper.load_model(model_name)
    result = model.align(str(audio), "\n\n".join(paragraphs), language="en")
    starts = set()
    count = 0
    for p in paragraphs:
        starts.add(count)
        count += len(p.split())
    words: list[Word] = []
    for segment in result.segments:
        for w in segment.words:
            for part in w.word.split():
                words.append(Word(part, w.start, w.end, len(words) in starts))
    if len(words) != count:
        print(f"  note: the text has {count} words and the alignment {len(words)}")
    return words


CLOSERS = "”’\"')"


def sentence_end(word: Word) -> bool:
    """True after . ! or ?, but not after a short abbreviation with a capital (Mr., Dr.)."""
    text = word.text.rstrip(CLOSERS)
    if not text.endswith((".", "!", "?")):
        return False
    return not (text.endswith(".") and text[:1].isupper() and len(text) <= 4)


def clause_end(word: Word) -> bool:
    return word.text.rstrip(CLOSERS).endswith((",", ";", ":", "—"))


def line_text(words: list[Word]) -> str:
    return " ".join(w.text for w in words)


def break_cost(words: list[Word], i: int) -> float:
    """The cost of ending a line after words[i - 1], before words[i]."""
    if i == len(words):
        return 0
    last = words[i - 1]
    cost = 0 if sentence_end(last) else 15 if clause_end(last) else 40
    if words[i].start - last.end >= PAUSE:
        cost -= 10
    return cost


def length_cost(text: str) -> float:
    short = max(0, TARGET_CHARS - len(text))
    return 0.05 * short * short


def split_block(words: list[Word]) -> list[list[Word]]:
    """The cheapest way to break a run of words into lines that fit."""
    n = len(words)
    best = [0.0] + [float("inf")] * n
    back = [0] * (n + 1)
    for i in range(1, n + 1):
        for j in range(i - 1, -1, -1):
            text = line_text(words[j:i])
            if i - j > 1 and (
                len(text) > MAX_CHARS or words[i - 1].end - words[j].start > MAX_SECONDS
            ):
                break
            cost = best[j] + length_cost(text) + break_cost(words, i)
            if cost < best[i]:
                best[i], back[i] = cost, j
    lines = []
    i = n
    while i > 0:
        lines.append(words[back[i] : i])
        i = back[i]
    return lines[::-1]


def group(words: list[Word]) -> list[list[Word]]:
    """Words grouped into subtitle lines, paragraph by paragraph."""
    blocks: list[list[Word]] = []
    for w in words:
        if not blocks or w.paragraph or w.start - blocks[-1][-1].end >= GAP:
            blocks.append([])
        blocks[-1].append(w)
    return [line for block in blocks for line in split_block(block)]


def cues(lines: list[list[Word]], offset: float) -> list[tuple[float, float, str]]:
    """Start, end and text of each line, timed from the trimmed audio's start."""
    out = []
    for i, line in enumerate(lines):
        start = line[0].start - offset
        next_start = lines[i + 1][0].start - offset if i + 1 < len(lines) else float("inf")
        end = min(line[-1].end - offset + HOLD, next_start)
        end = max(end, min(start + MIN_SECONDS, next_start))
        out.append((start, end, line_text(line)))
    return out


def srt_time(t: float) -> str:
    ms = round(t * 1000)
    return f"{ms // 3600000:02}:{ms // 60000 % 60:02}:{ms // 1000 % 60:02},{ms % 1000:03}"


def write_srt(path: Path, timed: list[tuple[float, float, str]]) -> None:
    blocks = [
        f"{i}\n{srt_time(start)} --> {srt_time(end)}\n{text}\n"
        for i, (start, end, text) in enumerate(timed, 1)
    ]
    path.write_text("\n".join(blocks), "utf-8", newline="\n")


def trim_audio(source: Path, target: Path, start: float, end: float, sample: dict) -> None:
    subprocess.run(
        [
            "ffmpeg", "-loglevel", "error", "-y",
            "-ss", f"{start:.3f}", "-to", f"{end:.3f}", "-i", str(source),
            "-map_metadata", "-1", "-ac", "1", "-b:a", BITRATE,
            "-metadata", f"title={sample['title']}",
            "-metadata", f"artist={sample['author']}, read by {sample['reader']}",
            "-metadata", f"comment=LibriVox recording, public domain. {sample['recording']['page']}",
            str(target),
        ],
        check=True,
    )  # fmt: skip


def words_of(text: str) -> list[str]:
    return re.findall(r"[a-z0-9']+", text.lower().replace("’", "'"))


def check_timing(audio: Path, timed: list[tuple[float, float, str]], model_name: str) -> None:
    """Transcribe a sample of lines by their times, a little padded, and report the share of
    each line's words that are heard. Whisper misses words at the edges of short clips and
    writes numbers as digits, so a line can score below 1 and still be timed well."""
    import stable_whisper  # installed by uv from the script header

    model = stable_whisper.load_model(model_name)
    picks = [timed[round(k * (len(timed) - 1) / 11)] for k in range(12)]
    scores = []
    for start, end, text in picks:
        clip = CACHE / "check.wav"
        subprocess.run(
            ["ffmpeg", "-loglevel", "error", "-y",
             "-ss", f"{max(0, start - 0.3):.3f}", "-to", f"{end + 0.3:.3f}",
             "-i", str(audio), "-ac", "1", "-ar", "16000", str(clip)],
            check=True,
        )  # fmt: skip
        heard = model.transcribe(str(clip), language="en", verbose=None).text
        said = words_of(text)
        found = difflib.SequenceMatcher(None, said, words_of(heard)).get_matching_blocks()
        score = sum(b.size for b in found) / max(1, len(said))
        scores.append(score)
        mark = "  " if score >= 0.6 else "!!"
        print(f"  {mark} {score:.2f} {start:7.2f}s  {text!r} heard {heard.strip()!r}")
    print(f"  timing check: {sum(s >= 0.6 for s in scores)} of {len(scores)} lines match")


def build(sample: dict, model_name: str, check: bool) -> None:
    print(f"{sample['title']}:")
    audio = fetch(sample["recording"]["url"], f"{sample['id']}.mp3", sample["recording"]["sha256"])
    text = fetch(sample["text"]["url"], Path(sample["text"]["url"]).name, sample["text"]["sha256"])
    paragraphs = story_paragraphs(text, sample["text"]["from"], sample["text"]["to"])
    words = align(audio, paragraphs, model_name)
    lines = group(words)
    offset = max(0.0, words[0].start - LEAD)
    end = words[-1].end + TAIL
    MEDIA.mkdir(parents=True, exist_ok=True)
    timed = cues(lines, offset)
    write_srt(MEDIA / f"{sample['id']}.srt", timed)
    trim_audio(audio, MEDIA / f"{sample['id']}.mp3", offset, end, sample)

    longest = max(len(t) for _, _, t in timed)
    slowest = max(e - s for s, e, _ in timed)
    print(f"  {len(words)} words in {len(timed)} lines, {end - offset:.0f} s of audio")
    print(f"  trimmed {offset:.1f} s from the start; longest line {longest} characters")
    print(f"  longest time on screen {slowest:.1f} s")
    if check:
        check_timing(MEDIA / f"{sample['id']}.mp3", timed, model_name)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--only", help="build just the story with this id")
    parser.add_argument("--model", default="base.en", help="the Whisper model used to align")
    parser.add_argument("--no-check", action="store_true", help="skip the timing check")
    args = parser.parse_args()
    samples = json.loads((LIBRARY / "samples.json").read_text("utf-8"))["samples"]
    for sample in samples:
        if not args.only or sample["id"] == args.only:
            build(sample, args.model, not args.no_check)


if __name__ == "__main__":
    main()
