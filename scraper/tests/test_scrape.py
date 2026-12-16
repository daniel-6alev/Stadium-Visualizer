import os
import sys
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import scrape  # noqa: E402


def fixture(name):
    with open(os.path.join(HERE, "fixtures", name), encoding="utf-8") as f:
        return f.read()


class ParseIndex(unittest.TestCase):
    def test_lists_events_with_links_dates_and_competition(self):
        evs = scrape.parse_index(fixture("index.html"))
        self.assertEqual([e["id"] for e in evs], ["2026-12-17-fc-thun", "2027-02-20-lokomotiv-sofia"])
        self.assertEqual(evs[0]["href"], "/event/2026-12-17-fc-thun")
        self.assertEqual(evs[0]["date"], "2026-12-17")
        self.assertEqual(evs[0]["comp"], "Conference League MD6")

    def test_empty_page(self):
        self.assertEqual(scrape.parse_index("<html><body><ul></ul></body></html>"), [])


class ParseEvent(unittest.TestCase):
    def setUp(self):
        self.r = scrape.parse_event(fixture("event.html"))

    def test_meta(self):
        self.assertEqual(self.r["meta"]["event-id"], "2026-12-17-fc-thun")
        self.assertEqual(self.r["meta"]["away"], "FC Thun")

    def test_keys_match_index_html_format(self):
        self.assertEqual(self.r["reserved"], ["А-4|1|1", "А-4|2|2", "Г-1|14|13"])
        self.assertEqual(self.r["held"], ["А-4|1|3"])

    def test_free_count_and_unknown_status_ignored(self):
        self.assertEqual(self.r["free"], 2)


if __name__ == "__main__":
    unittest.main()
