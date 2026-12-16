#!/usr/bin/env python3
"""Rebuild songs/songs.json from the audio files in songs/.

Entries whose file still exists keep their id, title, bpm and pat.
New audio files get an entry; entries whose file is gone are dropped.
Standard library only.

    python scripts/build_songs_manifest.py [--dir songs]
"""
import argparse
import hashlib
import json
import re
import sys
from pathlib import Path

AUDIO_EXTS = {".m4a", ".mp3", ".ogg", ".oga", ".wav", ".aac", ".flac", ".webm"}
MANIFEST = "songs.json"


def title_from_filename(name):
    stem = Path(name).stem
    return re.sub(r"\s+", " ", re.sub(r"[_-]+", " ", stem)).strip() or stem


def slug_from_filename(name):
    """Stable, ASCII-safe id. Names with non-Latin characters get a short hash."""
    stem = Path(name).stem
    slug = re.sub(r"[^a-z0-9]+", "-", stem.lower()).strip("-")
    if not slug or not stem.isascii():
        return "song-" + hashlib.sha1(name.encode("utf-8")).hexdigest()[:8]
    return slug


def load_manifest(path):
    if not path.exists():
        return []
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        print(f"warning: could not read {path}: {e}; starting a new list", file=sys.stderr)
        return []
    songs = data.get("songs") if isinstance(data, dict) else None
    return [s for s in songs or [] if isinstance(s, dict) and s.get("file")]


def build(songs_dir):
    """Return (manifest dict, list of change messages)."""
    songs_dir = Path(songs_dir)
    audio = sorted(
        p.name for p in songs_dir.iterdir() if p.is_file() and p.suffix.lower() in AUDIO_EXTS
    )
    present = set(audio)
    old = load_manifest(songs_dir / MANIFEST)

    changes, kept, seen_files = [], [], set()
    for entry in old:
        f = entry["file"]
        if f not in present:
            changes.append(f"removed: {f}")
            continue
        if f in seen_files:
            changes.append(f"removed duplicate entry: {f}")
            continue
        seen_files.add(f)
        kept.append(entry)

    ids = {e.get("id") for e in kept if e.get("id")}
    for e in kept:  # repair kept entries missing an id or title
        if not e.get("id"):
            e["id"] = _unique(slug_from_filename(e["file"]), e["file"], ids)
            ids.add(e["id"])
            changes.append(f"gave id to: {e['file']}")
        if not e.get("title"):
            e["title"] = title_from_filename(e["file"])
            changes.append(f"gave title to: {e['file']}")

    for f in audio:
        if f in seen_files:
            continue
        sid = _unique(slug_from_filename(f), f, ids)
        ids.add(sid)
        kept.append({"id": sid, "title": title_from_filename(f), "file": f})
        changes.append(f"added: {f}")

    kept.sort(key=lambda e: (str(e.get("title", "")).casefold(), e["file"]))
    return {"songs": kept}, changes


def _unique(sid, name, taken):
    if sid not in taken:
        return sid
    alt = f"{sid}-{hashlib.sha1(name.encode('utf-8')).hexdigest()[:6]}"
    n = 2
    while alt in taken:
        alt = f"{sid}-{n}"
        n += 1
    return alt


def render(manifest):
    return json.dumps(manifest, ensure_ascii=False, indent=2) + "\n"


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--dir", default=str(Path(__file__).resolve().parent.parent / "songs"))
    args = ap.parse_args(argv)
    if hasattr(sys.stdout, "reconfigure"):  # Cyrillic file names on a non-UTF-8 console
        sys.stdout.reconfigure(errors="backslashreplace")
    songs_dir = Path(args.dir)
    songs_dir.mkdir(parents=True, exist_ok=True)

    manifest, changes = build(songs_dir)
    out = songs_dir / MANIFEST
    text = render(manifest)
    old_text = out.read_text(encoding="utf-8") if out.exists() else None
    if text != old_text:
        out.write_text(text, encoding="utf-8", newline="\n")
        if not changes:
            changes.append("reformatted songs.json")
    for c in changes:
        print(c)
    print(f"{len(manifest['songs'])} song(s) listed; " + ("songs.json updated" if text != old_text else "no changes"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
