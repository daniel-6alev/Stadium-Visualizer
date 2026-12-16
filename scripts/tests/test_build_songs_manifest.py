import json
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import build_songs_manifest as bsm  # noqa: E402


class BuildSongsManifestTest(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self._tmp.name)

    def tearDown(self):
        self._tmp.cleanup()

    def touch(self, name):
        (self.dir / name).write_bytes(b"\0")

    def write_manifest(self, songs):
        (self.dir / "songs.json").write_text(bsm.render({"songs": songs}), encoding="utf-8", newline="\n")

    def run_main(self):
        with redirect_stdout(StringIO()) as out:
            self.assertEqual(bsm.main(["--dir", str(self.dir)]), 0)
        data = json.loads((self.dir / "songs.json").read_text(encoding="utf-8"))
        return data["songs"], out.getvalue()

    def test_empty_folder_gives_empty_list(self):
        songs, out = self.run_main()
        self.assertEqual(songs, [])
        self.assertIn("0 song(s)", out)

    def test_adds_new_audio_files_and_ignores_others(self):
        self.touch("my_crowd-song.MP3")
        self.touch("README.md")
        self.touch(".gitkeep")
        songs, out = self.run_main()
        self.assertEqual(songs, [{"id": "my-crowd-song", "title": "my crowd song", "file": "my_crowd-song.MP3"}])
        self.assertIn("added: my_crowd-song.MP3", out)

    def test_keeps_existing_entry_details(self):
        self.touch("a.m4a")
        self.write_manifest([{"id": "s9", "title": "Custom title", "file": "a.m4a", "bpm": 90, "pat": "B"}])
        songs, out = self.run_main()
        self.assertEqual(songs, [{"id": "s9", "title": "Custom title", "file": "a.m4a", "bpm": 90, "pat": "B"}])
        self.assertIn("no changes", out)

    def test_removes_entries_whose_file_is_gone(self):
        self.touch("keep.ogg")
        self.write_manifest([
            {"id": "keep", "title": "keep", "file": "keep.ogg"},
            {"id": "gone", "title": "gone", "file": "gone.ogg"},
        ])
        songs, out = self.run_main()
        self.assertEqual([s["file"] for s in songs], ["keep.ogg"])
        self.assertIn("removed: gone.ogg", out)

    def test_cyrillic_filename_gets_hash_id_and_readable_title(self):
        name = "Още_от-дете.m4a"
        self.touch(name)
        songs, _ = self.run_main()
        self.assertEqual(len(songs), 1)
        self.assertRegex(songs[0]["id"], r"^song-[0-9a-f]{8}$")
        self.assertEqual(songs[0]["title"], "Още от дете")
        self.assertEqual(songs[0]["file"], name)
        raw = (self.dir / "songs.json").read_text(encoding="utf-8")
        self.assertIn("Още от дете", raw)  # written without \u escapes

    def test_ids_are_stable_and_unique(self):
        self.touch("Song A.wav")
        self.touch("song-a.flac")
        first, _ = self.run_main()
        again, out = self.run_main()
        self.assertEqual(first, again)
        self.assertIn("no changes", out)
        ids = [s["id"] for s in first]
        self.assertEqual(len(ids), len(set(ids)))

    def test_sorted_by_title(self):
        for n in ("zeta.mp3", "Alpha.mp3", "beta.mp3"):
            self.touch(n)
        songs, _ = self.run_main()
        self.assertEqual([s["title"] for s in songs], ["Alpha", "beta", "zeta"])


if __name__ == "__main__":
    unittest.main()
