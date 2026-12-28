"""Refresh data/games.json (results, goal minutes, new fixtures and dates) from Wikipedia.

Source: the article "<season> PFC CSKA Sofia season" on en.wikipedia and those of the UEFA competitions, read through
the official API (text CC BY-SA 4.0). A handful of requests per run, no keys. Usage:
python scripts/update_results.py [--file data/games.json] [--page saved-api-answer.json ...] [--inline index.html] [--dry-run]

Rules, so that a slip in the article never spoils good data:
- the goals of a match are used only if each side has as many as its score; a minute is never guessed;
- a known score is never emptied, and it is changed only when the new one comes with a full list of goals;
- if the page cannot be read or looks broken, the file stays as it is.
"""
import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path

US = "CSKA Sofia"
API = "https://en.wikipedia.org/w/api.php"
UA = "football-results-updater/1.0 (generic client; Python urllib)"
MONTHS = {m: i + 1 for i, m in enumerate(
    "january february march april may june july august september october november december".split())}
# article titles and short names -> the names used in data/games.json and data/teams.json
NAMES = {
    "CSKA": US, "PFC CSKA Sofia": US, "PFC Slavia Sofia": "Slavia Sofia", "PFC Botev Plovdiv": "Botev Plovdiv",
    "FC Dunav Ruse": "Dunav Ruse", "PFC Septemvri Sofia": "Septemvri Sofia", "POFC Botev Vratsa": "Botev Vratsa",
    "PFC Cherno More Varna": "Cherno More Varna", "FC Spartak Varna": "Spartak Varna",
    "FC Arda Kardzhali": "Arda Kardzhali", "FC Lokomotiv 1929 Sofia": "Lokomotiv Sofia",
    "FC Lokomotiv Sofia": "Lokomotiv Sofia", "PFC Lokomotiv Plovdiv": "Lokomotiv Plovdiv",
    "FC CSKA 1948 Sofia": "CSKA 1948", "PFC Ludogorets Razgrad": "Ludogorets Razgrad",
    "PFC Levski Sofia": "Levski Sofia", "OFC Nesebar": "Nessebar", "Derry City F.C.": "Derry City",
    "Qarabağ FK": "Qarabag", "Maccabi Tel Aviv F.C.": "Maccabi Tel Aviv", "OFI Crete F.C.": "OFI Crete",
    "AS Monaco FC": "Monaco", "FC Nordsjælland": "Nordsjaelland", "Panathinaikos F.C.": "Panathinaikos",
    "Kuopion Palloseura": "KuPS", "KAA Gent": "Gent",
}
CUP_ROUNDS = {"1R": "R1", "2R": "R16", "QF": "QF", "SF": "SF"}


def fetch(title, tries=4):
    query = urllib.parse.urlencode({
        "action": "parse", "prop": "wikitext", "format": "json", "formatversion": 2,
        "redirects": 1, "maxlag": 5, "page": title})
    for i in range(tries):
        try:
            req = urllib.request.Request(f"{API}?{query}", headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.load(r)
            if "parse" in data:
                return data
            raise ValueError(str(data.get("error", {}).get("info", "no page in the answer")))
        except (urllib.error.URLError, ValueError, TimeoutError) as e:
            err, wait = e, 5 * (i + 1)
            if isinstance(e, urllib.error.HTTPError):
                after = e.headers.get("Retry-After") or ""
                wait = min(60, int(after)) if after.isdigit() else wait
        if i < tries - 1:
            time.sleep(wait)
    raise ConnectionError(f"Wikipedia could not be read: {err}")


def boxes(text):
    """(headings, fields) of every football box, in page order."""
    heads = {}
    for m in re.finditer(r"^(=+)\s*([^=\n]+?)\s*\1\s*$|\{\{\s*(?:#invoke:\s*)?football ?box", text, re.M | re.I):
        if m[1]:
            level = len(m[1])
            heads = {k: v for k, v in heads.items() if k < level}
            heads[level] = m[2]
            continue
        depth, j = 0, m.start()
        while j < len(text):
            two = text[j:j + 2]
            if two == "{{":
                depth, j = depth + 1, j + 2
            elif two == "}}":
                depth, j = depth - 1, j + 2
                if not depth:
                    break
            else:
                j += 1
        body = text[m.start():j - 2]
        fields = {k.lower(): v.strip() for k, v in re.findall(
            r"^\s*\|\s*(\w+)\s*=(.*?)(?=^\s*\|\s*\w+\s*=|\Z)", body, re.M | re.S)}
        yield list(heads.values()), fields


def plain(s):
    s = re.sub(r"<ref[^>]*/>|<ref.*?</ref>|<!--.*?-->", "", s, flags=re.S)
    while re.search(r"\{\{[^{}]*\}\}", s):
        s = re.sub(r"\{\{[^{}]*\}\}", "", s)
    s = re.sub(r"\[\[(?:[^|\]]*\|)?([^\]]*)\]\]", r"\1", s)
    return re.sub(r"\s+", " ", s.replace("'''", "").replace("''", "")).strip()


def team(s):
    links = [a.strip() for a in re.findall(r"\[\[([^|\]]+)", re.sub(r"\{\{.*?\}\}", "", s))]
    if not links:
        links = [plain(s)]
    return " / ".join(NAMES.get(a, a) for a in links)


def when(s):
    """ISO date, or None when the page only gives a range or a month."""
    m = re.match(r"\s*\{\{\s*start date\s*\|\s*(\d{4})\s*\|\s*(\d{1,2})\s*\|\s*(\d{1,2})\s*[|}]", s, re.I)
    if m:
        y, mo, d = int(m[1]), int(m[2]), int(m[3])
    else:
        m = re.fullmatch(r"\s*(\d{1,2}) ([A-Za-z]+) (\d{4})\s*", s)
        if not m or m[2].lower() not in MONTHS:
            return None
        y, mo, d = int(m[3]), MONTHS[m[2].lower()], int(m[1])
    try:
        return date(y, mo, d).isoformat()
    except ValueError:
        return None


def score(s):
    m = re.match(r"\s*(\d+)\s*[-–—]\s*(\d+)", plain(s))
    return (int(m[1]), int(m[2])) if m else None


def goals(s, side):
    """The article lists an own goal with the side it counts for, so the side is always the one that gains."""
    out = []
    for args in re.findall(r"\{\{\s*goal\s*\|([^{}]*)\}\}", s, re.I):
        parts = [p.strip() for p in args.split("|")]
        for minute, kind in zip(parts[::2], parts[1::2] + [""]):
            m = re.fullmatch(r"(\d{1,3})(?:\s*\+\s*(\d{1,2}))?'?", minute)
            if not m:
                return None
            g = {"t": side, "m": int(m[1])}
            if m[2]:
                g["x"] = int(m[2])
            kind = kind.lower()
            if kind.startswith("p"):
                g["pen"] = True
            elif kind.startswith("o"):
                g["og"] = True
            out.append(g)
    return out


def competition(heads, rnd):
    h = " / ".join(heads).lower()
    rnd = plain(rnd)
    num = re.search(r"\d+", rnd)
    if "supercup" in h:
        return "Bulgarian Super Cup final"
    if "elite cup" in h:
        return f"Bulgarian Elite Cup {rnd}"
    if "bulgarian cup" in h:
        return f"Bulgarian Cup {CUP_ROUNDS.get(rnd, rnd)}"
    if "conference league" in h:
        if "league phase" in h and num:
            return f"Conference League MD{num[0]}"
        return "Conference League " + stage(heads)
    if "europa league" in h:
        return "Europa League " + stage(heads)
    if "parva liga" in h:
        if "regular" in h and num:
            return f"efbet League MD{num[0]}"
        return "efbet League " + (stage(heads) or "play-off")
    return None


def stage(heads):
    s = heads[-1].lower()
    for a, b in (("first qualifying", "Q1"), ("second qualifying", "Q2"), ("third qualifying", "Q3"),
                 ("knockout phase play-off", "KO play-off"), ("play-off", "play-off"), ("round of 16", "R16"),
                 ("quarter", "QF"), ("semi", "SF"), ("final", "final")):
        if a in s:
            return b
    return heads[-1]


def parse(text):
    found = []
    for heads, f in boxes(text):
        comp = competition(heads, f.get("round", ""))
        if not comp or not f.get("team1") or not f.get("team2"):
            continue
        g = {"date": when(f.get("date", "")), "comp": comp, "home": team(f["team1"]), "away": team(f["team2"])}
        if US not in (g["home"], g["away"]):
            continue
        sc = score(f.get("score", ""))
        g["score"] = f"{sc[0]}-{sc[1]}" if sc else None
        if sc:
            pens = score(f.get("penaltyscore", ""))
            if pens:
                g["note"] = f"{pens[0]}-{pens[1]} pens"
            elif re.match(r"\s*y", f.get("aet", ""), re.I):
                g["note"] = "aet"
            a, b = goals(f.get("goals1", ""), "home"), goals(f.get("goals2", ""), "away")
            if a is not None and b is not None and (len(a), len(b)) == sc:
                g["goals"] = sorted(a + b, key=lambda q: (q["m"], q.get("x", 0)))
        venue = plain(f.get("stadium", ""))
        if venue:
            g["venue"] = venue
        found.append(g)
    return found


def confirm(found, texts):
    """For European matches the minutes come from the competition's own article, which follows UEFA's reports.
    Where that one has no full list of goals, those of the season article are marked weak: they only fill a gap."""
    best = {}
    for text in texts:
        for _, f in boxes(text):
            if US in (team(f.get("team1", "")), team(f.get("team2", ""))):
                a, b = goals(f.get("goals1", ""), "home"), goals(f.get("goals2", ""), "away")
                if a is not None and b is not None and (len(a), len(b)) == score(f.get("score", "")):
                    best[when(f.get("date", ""))] = sorted(a + b, key=lambda q: (q["m"], q.get("x", 0)))
    for g in found:
        if "goals" in g and re.match("Europa|Conference", g["comp"]):
            own = best.get(g["date"])
            if own is not None and score(g["score"]) == tuple(sum(q["t"] == s for q in own) for s in ("home", "away")):
                g["goals"] = own
            else:
                g["weak"] = True


def family(comp):
    return re.sub(r"\s+(MD\d+|Q\d|R\d+|QF|SF|.*play-off|final|1/\d+)$", "", comp or "")


def find(games, g):
    """The entry of a match: same day, or else same competition and sides with the nearest date."""
    if g["date"]:
        same = [q for q in games if q.get("date") == g["date"]]
        if same:
            return same[0]
    same = [q for q in games if q["home"] == g["home"] and q["away"] == g["away"]
            and family(q.get("comp")) == family(g["comp"])]
    exact = [q for q in same if q.get("comp") == g["comp"]]
    open_ = [q for q in same if not q.get("score")]
    return (exact or open_ or [None])[0]


def merge(games, found):
    """Update games in place; returns a list of what changed."""
    log = []
    for g in found:
        q = find(games, g)
        label = f"{g['comp']} {g['home']} - {g['away']}"
        if q is None:
            if g["date"] or g["score"]:
                games.append({k: v for k, v in g.items() if (v is not None or k == "score") and k != "weak"})
                log.append(f"new: {label} {g['date']}")
            continue
        before = json.dumps(q, sort_keys=True)
        if g["date"] and not (q.get("score") and not g["score"]):
            q["date"] = g["date"]
            if str(q.get("note", "")).startswith("postponed"):
                del q["note"]
        # a tie whose opponent was still open ("A / B") gets its name; known names stay as they are
        for side in ("home", "away"):
            if " / " in q[side] and " / " not in g[side]:
                q[side] = g[side]
        if g["score"] and (not q.get("score") or q["score"] == g["score"] or "goals" in g):
            if q.get("score") != g["score"]:
                q.pop("goals", None)
            q["score"] = g["score"]
            for k in ("note", "goals"):
                if k in g and not (k == "goals" and g.get("weak") and "goals" in q):
                    q[k] = g[k]
        if g.get("venue") and not q.get("venue"):
            q["venue"] = g["venue"]
        if json.dumps(q, sort_keys=True) != before:
            log.append(f"changed: {label} {q.get('score') or q.get('date')}")
    games.sort(key=lambda q: q.get("date") or "9999")
    # matches without a date stay where the season has them: before the first later round
    for q in [x for x in games if not x.get("date")]:
        m = re.search(r"MD(\d+)", q.get("comp", ""))
        if not m:
            continue
        games.remove(q)
        at = next((i for i, x in enumerate(games) if x.get("date") and not x.get("score") and family(x["comp"]) == family(q["comp"])
                   and int((re.search(r"MD(\d+)", x["comp"]) or [0, 0])[1]) > int(m[1])), len(games))
        games.insert(at, q)
    return log


def check(games):
    """What must hold for every entry before it is written."""
    for g in games:
        assert g["home"] and g["away"] and US in (g["home"], g["away"]), g
        if "goals" in g:
            sc = score(g["score"])
            assert (sum(q["t"] == "home" for q in g["goals"]), sum(q["t"] == "away" for q in g["goals"])) == sc, g


def render(data):
    """One match per line: small, and a change shows as one line in the history."""
    head = {k: v for k, v in data.items() if k != "games"}
    lines = [f"  {json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}," for k, v in head.items()]
    order = ("date", "comp", "home", "away", "score", "note", "venue", "goals")
    rows = ["    " + json.dumps({k: g[k] for k in (*order, *(x for x in g if x not in order)) if k in g}, ensure_ascii=False)
            for g in data["games"]]
    return "{\n" + "\n".join(lines) + '\n  "games": [\n' + ",\n".join(rows) + "\n  ]\n}\n"


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--file", default="data/games.json")
    ap.add_argument("--page", nargs="+", help="read saved API answers (season article first) instead of the network")
    ap.add_argument("--inline", help="also refresh the built-in copy in this HTML file")
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args(argv)
    path = Path(a.file)
    old = path.read_text(encoding="utf-8")
    data = json.loads(old)
    season = data["season"].replace("-", "–")
    title = f"{season} PFC CSKA Sofia season"
    more = []
    try:
        if a.page:
            page, *more = [json.loads(Path(p).read_text(encoding="utf-8")) for p in a.page]
        else:
            page = fetch(title)
            for t in ("UEFA Europa League qualifying", "UEFA Conference League league phase", "UEFA Conference League knockout phase"):
                time.sleep(2)
                try:
                    more.append(fetch(f"{season} {t}", tries=2))
                except ConnectionError as e:
                    print(f"{t}: {e}")
    except ConnectionError as e:
        print(f"::warning::{e}. data/games.json stays as it is.")
        return 0
    found = parse(page["parse"]["wikitext"])
    confirm(found, [p["parse"]["wikitext"] for p in more])
    known = sum(1 for g in data["games"] if g.get("score"))
    if sum(1 for g in found if g["score"]) < known * 0.8:
        print(f"::error::Only {len(found)} matches found on the page: its layout may have changed. Nothing written.")
        return 1
    log = merge(data["games"], found)
    check(data["games"])
    if log:
        data["source"] = f"Wikipedia, “{title}” (CC BY-SA 4.0)"
        data["sourceUrl"] = "https://en.wikipedia.org/wiki/" + urllib.parse.quote(title.replace(" ", "_"))
        data["updated"] = date.today().isoformat()
    print("\n".join(log) or "No changes")
    for g in data["games"]:
        if g.get("score") and "goals" not in g:
            print(f"no goal minutes: {g['date']} {g['home']} - {g['away']} {g['score']}")
    if a.dry_run:
        return 0
    if log:
        path.write_text(render(data), encoding="utf-8", newline="\n")
    if a.inline:
        html = Path(a.inline)
        raw = html.read_bytes().decode("utf-8")
        new = re.sub(r'(<script type="application/json" id="games-fallback">\r?\n).*?(\r?\n</script>)',
                     lambda m: m[1] + json.dumps(data, ensure_ascii=False).replace("</", "<\\/") + m[2], raw, count=1, flags=re.S)
        html.write_bytes(new.encode("utf-8"))
    return 0


if __name__ == "__main__":
    sys.exit(main())
