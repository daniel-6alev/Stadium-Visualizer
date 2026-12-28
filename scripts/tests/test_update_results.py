import json
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import update_results as ur  # noqa: E402

BOX = """{{football box collapsible
|date       = %s
|round      = %s
|team1      = %s
|score      = %s
|team2      = %s
|goals1     =
%s
|goals2     =
%s
|stadium    = [[Some Ground|Ground]]{{refn|group=note|name=a|text}}
}}
"""


def box(day="{{Start date|2026|12|17|df=y}}", rnd="6", home="CSKA {{flagicon|BGR}}", score="4–1", away="{{flagicon|SUI}} [[FC Thun|Thun]]",
        g1="*[[A]] {{goal|29}}\n*[[B]] {{goal|54||62}}, {{yel|70}}\n*[[C]] {{goal|86}}", g2="*[[D]] {{goal|76}}"):
    return BOX % (day, rnd, home, score, away, g1, g2)


PAGE = "==Pre-season and friendlies==\n" + box() + "==Competitions==\n===UEFA Conference League===\n====League phase====\n"


class UpdateResultsTest(unittest.TestCase):
    def one(self, *a, **k):
        found = ur.parse(PAGE + box(*a, **k))
        self.assertEqual(len(found), 1)  # the friendly does not count
        return found[0]

    def test_reads_a_match(self):
        g = self.one()
        self.assertEqual((g["date"], g["comp"], g["home"], g["away"], g["score"], g["venue"]),
                         ("2026-12-17", "Conference League MD6", "CSKA Sofia", "FC Thun", "4-1", "Ground"))
        self.assertEqual([(q["t"], q["m"]) for q in g["goals"]],
                         [("home", 29), ("home", 54), ("home", 62), ("away", 76), ("home", 86)])

    def test_kinds_of_goals_and_stoppage_time(self):
        g = self.one(score="3–1", g1="*[[A]] {{goal|19||51|pen.}}\n*[[B]] {{goal|90+18|o.g.}}", g2="*[[C]] {{goal|45+2|p.}}")
        self.assertEqual(g["goals"], [{"t": "home", "m": 19}, {"t": "away", "m": 45, "x": 2, "pen": True},
                                      {"t": "home", "m": 51, "pen": True}, {"t": "home", "m": 90, "x": 18, "og": True}])

    def test_goals_that_do_not_match_the_score_are_left_out(self):
        self.assertNotIn("goals", self.one(score="5–1"))
        self.assertNotIn("goals", self.one(g2="*[[D]] {{goal|?}}"))

    def test_date_ranges_are_not_dates(self):
        self.assertIsNone(self.one(day="12–15 {{Start date|2027|2|df=y}}", score="")["date"])
        self.assertIsNone(self.one(day="{{Start date|2027|||df=y}}", score="")["date"])

    def test_never_overwrites_good_with_worse(self):
        good = {"date": "2026-12-17", "comp": "Conference League MD6", "home": "CSKA Sofia", "away": "FC Thun", "score": "4-1",
                "goals": self.one()["goals"], "venue": "Ground"}
        for worse in (self.one(score=""), self.one(score="5–1"), self.one(g2="")):
            games = [json.loads(json.dumps(good))]
            self.assertEqual(ur.merge(games, [worse]), [])
            self.assertEqual(games, [good])

    def test_correction_with_full_goals_is_taken(self):
        games = [{"date": "2026-12-17", "comp": "Conference League MD6", "home": "CSKA Sofia", "away": "FC Thun", "score": "3-1"}]
        self.assertTrue(ur.merge(games, [self.one()]))
        self.assertEqual((games[0]["score"], len(games[0]["goals"])), ("4-1", 5))

    def test_postponed_match_gets_its_date_and_open_tie_its_opponent(self):
        games = [{"date": None, "comp": "Conference League MD6", "home": "CSKA Sofia", "away": "Red Star Belgrade / FC Thun",
                  "score": None, "note": "postponed, date TBC"},
                 {"date": "2026-12-17", "comp": "x", "home": "Red Star Belgrade / FC Thun", "away": "CSKA Sofia", "score": None}]
        ur.merge(games[1:], [self.one()])
        self.assertEqual(games[1]["score"], "4-1")
        games = [{"date": None, "comp": "Conference League MD6", "home": "CSKA Sofia", "away": "FC Thun", "score": None,
                  "note": "postponed, date TBC"}]
        ur.merge(games, [self.one(score="", g1="", g2="")])
        self.assertEqual((games[0]["date"], "note" in games[0]), ("2026-12-17", False))

    def test_competition_article_decides_the_minutes_of_european_matches(self):
        found = [self.one()]
        ur.confirm(found, [box(g1="*[[A]] {{goal|30}}\n*[[B]] {{goal|54||62}}\n*[[C]] {{goal|86}}").replace("{{football box collapsible", "{{#invoke:football box|main")
                           .replace("CSKA {{", "[[PFC CSKA Sofia|CSKA]] {{")])
        self.assertEqual((found[0]["goals"][0]["m"], "weak" in found[0]), (30, False))
        games = ur.merge([], found) and [dict(found[0])]
        weak = [self.one()]
        ur.confirm(weak, [])
        self.assertEqual(ur.merge(games, weak), [])  # does not flip back when the article cannot be read
        self.assertEqual(games[0]["goals"][0]["m"], 30)

    def test_new_match_is_added_in_order(self):
        games = [{"date": "2027-01-01", "comp": "efbet League MD18", "home": "CSKA Sofia", "away": "Levski Sofia", "score": None}]
        self.assertEqual(len(ur.merge(games, [self.one()])), 1)
        self.assertEqual([g["away"] for g in games], ["FC Thun", "Levski Sofia"])

    def run_main(self, page, games):
        with tempfile.TemporaryDirectory() as t:
            t = Path(t)
            (t / "p.json").write_text(json.dumps({"parse": {"wikitext": page}}), encoding="utf-8")
            before = ur.render({"season": "2026-27", "games": games})
            (t / "g.json").write_text(before, encoding="utf-8", newline="\n")
            with redirect_stdout(StringIO()):
                code = ur.main(["--file", str(t / "g.json"), "--page", str(t / "p.json")])
            return code, before, (t / "g.json").read_text(encoding="utf-8")

    def test_broken_page_leaves_the_file_alone(self):
        code, before, after = self.run_main("nothing here", [self.one()])
        self.assertEqual((code, after), (1, before))

    def test_second_run_changes_nothing(self):
        code, before, after = self.run_main(PAGE + box(), [self.one()])
        self.assertEqual((code, after), (0, before))

    def test_real_file_is_consistent(self):
        data = json.loads((Path(__file__).resolve().parents[2] / "data" / "games.json").read_text(encoding="utf-8"))
        ur.check(data["games"])


if __name__ == "__main__":
    unittest.main()
