"""MOCK ticket site for the scraper learning project. Not a real ticket shop.

Serves:
  /                 list of upcoming home games (from ../data/games.json)
  /event/<id>       seat map: every seat is an element with data-sector / data-row / data-seat / data-status

Seat statuses are made up. They are deterministic for a given event and 5-hour time
window, and more seats are sold as kickoff gets closer, so a scrape every 5 hours
sees the numbers move. Section ids, rows and seats match index.html (layout.json).

Run:  python mock-ticket-site/server.py [--port 8790]
Env:  MOCK_NOW=2026-12-16T12:00:00Z  pretend it is this time (for tests)
"""
import argparse
import datetime as dt
import hashlib
import html
import json
import os
import re
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
US = "CSKA Sofia"
WINDOW_S = 5 * 3600


def load_layout():
    with open(os.path.join(HERE, "layout.json"), encoding="utf-8") as f:
        return json.load(f)["sections"]


def now():
    v = os.environ.get("MOCK_NOW")
    if v:
        return dt.datetime.fromisoformat(v.replace("Z", "+00:00"))
    return dt.datetime.now(dt.timezone.utc)


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")


def events():
    """Upcoming home games with a known date."""
    with open(os.path.join(ROOT, "data", "games.json"), encoding="utf-8") as f:
        games = json.load(f)["games"]
    today = now().date().isoformat()
    out = []
    for g in games:
        if g.get("home") == US and g.get("date") and g["date"] >= today and g.get("score") is None:
            out.append({"id": f"{g['date']}-{slug(g['away'])}", "date": g["date"], "home": g["home"],
                        "away": g["away"], "comp": g.get("comp", "")})
    return sorted(out, key=lambda e: e["date"])


def unit(*parts):
    """Deterministic number in [0, 1) from the given parts."""
    h = hashlib.sha256("|".join(map(str, parts)).encode("utf-8")).digest()
    return int.from_bytes(h[:8], "big") / 2**64


def seat_status(ev, window, days_left, sec_id, row, seat):
    # sold share grows from ~30% two months out to ~95% on match day
    fill = 0.30 + 0.65 * max(0.0, min(1.0, 1 - days_left / 60))
    fill *= 0.75 + 0.5 * unit(ev["id"], "sector", sec_id)  # some sectors sell faster
    fill *= 1.08 - 0.16 * (row / 14)  # front rows go first
    key = f"{sec_id}|{row}|{seat}"
    if unit(ev["id"], key) < min(fill, 0.98):  # window-independent, so a sold seat stays sold
        return "reserved"
    if unit(ev["id"], window, key) < 0.03:  # short-lived holds change every window
        return "held"
    return "free"


PAGE = """<!doctype html><html lang="en"><head><meta charset="utf-8"><title>{title}</title>
<meta name="robots" content="noindex"><style>
body{{font:15px system-ui,sans-serif;margin:0;color:#222;background:#fafafa}}
.banner{{background:#333;color:#fff;padding:10px 16px;font-weight:700;letter-spacing:.03em}}
main{{padding:16px;max-width:1100px;margin:auto}} a{{color:#245}}
.sector{{border:1px solid #ccc;background:#fff;margin:10px 0;padding:8px}}
.row{{display:flex;gap:2px;margin:1px 0}} .row b{{width:2.5em;font-size:11px;color:#777}}
.seat{{width:9px;height:9px;border-radius:2px;display:inline-block}}
.seat[data-status=free]{{background:#9c9}} .seat[data-status=reserved]{{background:#bbb}} .seat[data-status=held]{{background:#ec8}}
</style></head><body><div class="banner" role="note">MOCK DATA &ndash; not a real ticket shop. Made-up seat statuses for a scraper learning project. Nothing can be bought here.</div>
<main {attrs}>{body}</main></body></html>"""


def index_page():
    evs = events()
    items = "".join(
        f'<li class="event" data-event-id="{e["id"]}"><a href="/event/{e["id"]}">'
        f'{html.escape(e["home"])} vs {html.escape(e["away"])}</a> &middot; '
        f'<time datetime="{e["date"]}">{e["date"]}</time> &middot; <span class="comp">{html.escape(e["comp"])}</span></li>'
        for e in evs)
    body = f"<h1>Mock events</h1><ul id=\"events\">{items or '<li>No upcoming home games.</li>'}</ul>"
    return PAGE.format(title="Mock ticket site", attrs='id="index"', body=body)


def event_page(ev):
    t = now()
    window = int(t.timestamp()) // WINDOW_S
    kick = dt.datetime.fromisoformat(ev["date"] + "T18:00:00+00:00")
    days_left = max(0.0, (kick - t).total_seconds() / 86400)
    parts, counts = [], {"free": 0, "reserved": 0, "held": 0}
    for sec in load_layout():
        rows = []
        for r, n in enumerate(sec["rows"], start=1):
            seats = []
            for q in range(1, n + 1):
                st = seat_status(ev, window, days_left, sec["id"], r, q)
                counts[st] += 1
                seats.append(f'<span class="seat" data-seat="{q}" data-status="{st}" title="{st}"></span>')
            rows.append(f'<div class="row" data-row="{r}"><b>{r}</b>{"".join(seats)}</div>')
        parts.append(f'<section class="sector" data-sector="{html.escape(sec["id"])}"><h3>{html.escape(sec["stand"])} &middot; {html.escape(sec["id"])}</h3>{"".join(rows)}</section>')
    attrs = (f'id="event" data-event-id="{ev["id"]}" data-date="{ev["date"]}" data-home="{html.escape(ev["home"])}" '
             f'data-away="{html.escape(ev["away"])}" data-comp="{html.escape(ev["comp"])}" '
             f'data-generated-at="{t.strftime("%Y-%m-%dT%H:%M:%SZ")}"')
    body = (f'<p><a href="/">&larr; All events</a></p><h1>{html.escape(ev["home"])} vs {html.escape(ev["away"])}</h1>'
            f'<p>{ev["date"]} &middot; {html.escape(ev["comp"])} &middot; free {counts["free"]}, held {counts["held"]}, reserved {counts["reserved"]}</p>'
            + "".join(parts))
    return PAGE.format(title=f'Mock: {ev["home"]} vs {ev["away"]}', attrs=attrs, body=body)


class H(BaseHTTPRequestHandler):
    def _send(self, code, text, ctype="text/html; charset=utf-8"):
        b = text.encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        p = unquote(self.path.split("?")[0])
        if p in ("/", "/index.html"):
            return self._send(200, index_page())
        if p == "/robots.txt":
            return self._send(200, "User-agent: *\nAllow: /\n", "text/plain")
        m = re.fullmatch(r"/event/([a-z0-9-]+)/?", p)
        if m:
            ev = next((e for e in events() if e["id"] == m.group(1)), None)
            if ev:
                return self._send(200, event_page(ev))
        self._send(404, "<h1>Not found</h1>")

    def log_message(self, fmt, *args):
        pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8790)
    ap.add_argument("--host", default="127.0.0.1")
    a = ap.parse_args()
    srv = ThreadingHTTPServer((a.host, a.port), H)
    print(f"mock ticket site on http://{a.host}:{a.port}/", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
