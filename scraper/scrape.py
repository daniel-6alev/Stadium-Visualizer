"""Seat-status scraper -> static "REST API" JSON for the 3D seat picker.

Crawls a ticket site's index page, then each event page, reads every seat element
(data-sector / data-row / data-seat / data-status) and writes:

  api/v1/events/index.json            list of events + fetchedAt
  api/v1/events/<id>/taken.json       {"event", "fetchedAt", "source", "reserved": [...], "held": [...]}

Keys are "sector|row|seat", the same keys index.html uses.

By default it points at the MOCK site in mock-ticket-site/. Only point it at a real
ticket site if its operator has given you written permission (most forbid scrapers).

Usage: python scraper/scrape.py [--base http://127.0.0.1:8790] [--out api/v1]
Env:   SCRAPER_BASE_URL overrides the default base URL.
Stdlib only.
"""
import argparse
import datetime as dt
import json
import os
import shutil
import sys
import time
import urllib.error
import urllib.request
from html.parser import HTMLParser
from urllib.parse import urljoin

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_BASE = os.environ.get("SCRAPER_BASE_URL", "http://127.0.0.1:8790/")
UA = "StadiumVisualizer-learning-scraper/1.0 (+https://github.com/daniel-6alev/Stadium-Visualizer)"
STATUSES = ("free", "reserved", "held")


class _IndexParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.events, self._cur, self._field = [], None, None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "li" and "data-event-id" in a:
            self._cur = {"id": a["data-event-id"], "href": None, "title": "", "date": None, "comp": ""}
            self.events.append(self._cur)
        elif self._cur is not None:
            if tag == "a" and a.get("href"):
                self._cur["href"], self._field = a["href"], "title"
            elif tag == "time":
                self._cur["date"] = a.get("datetime")
            elif tag == "span" and "comp" in (a.get("class") or "").split():
                self._field = "comp"

    def handle_endtag(self, tag):
        if tag in ("a", "span"):
            self._field = None
        if tag == "li":
            self._cur = None

    def handle_data(self, data):
        if self._cur is not None and self._field:
            self._cur[self._field] += data.strip()


class _EventParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta, self.seats = {}, []
        self._sector = self._row = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if a.get("id") == "event":
            self.meta = {k[5:]: v for k, v in a.items() if k.startswith("data-")}
        if "data-sector" in a:
            self._sector = a["data-sector"]
        if "data-row" in a:
            self._row = a["data-row"]
        if "data-seat" in a and self._sector and self._row:
            st = (a.get("data-status") or "").lower()
            if st in STATUSES:
                self.seats.append((self._sector, int(self._row), int(a["data-seat"]), st))


def parse_index(html_text):
    p = _IndexParser()
    p.feed(html_text)
    return p.events


def parse_event(html_text):
    """Return {"meta": {...}, "reserved": [...keys], "held": [...keys], "free": int}."""
    p = _EventParser()
    p.feed(html_text)
    out = {"meta": p.meta, "reserved": [], "held": [], "free": 0}
    for sec, row, seat, st in p.seats:
        if st == "free":
            out["free"] += 1
        else:
            out[st].append(f"{sec}|{row}|{seat}")
    return out


def fetch(url, retries=3, timeout=20, delay=1.0):
    last = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept": "text/html"})
            with urllib.request.urlopen(req, timeout=timeout) as r:
                body = r.read().decode("utf-8")
            time.sleep(delay)  # be polite between requests
            return body
        except urllib.error.HTTPError as e:
            if 400 <= e.code < 500 and e.code != 429:
                raise
            last = e
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            last = e
        time.sleep(2 ** attempt * 2)
    raise RuntimeError(f"giving up on {url}: {last}")


def write_json(path, data):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")


def run(base, out_dir, delay=1.0):
    base = base if base.endswith("/") else base + "/"
    fetched_at = dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    events = parse_index(fetch(base, delay=delay))
    if not events:
        raise RuntimeError("no events found on the index page")
    listing = []
    for ev in events:
        page = parse_event(fetch(urljoin(base, ev["href"]), delay=delay))
        meta = page["meta"]
        eid = meta.get("event-id") or ev["id"]
        total = page["free"] + len(page["reserved"]) + len(page["held"])
        if not total:
            raise RuntimeError(f"no seats parsed for {eid}")
        write_json(os.path.join(out_dir, "events", eid, "taken.json"), {
            "event": eid, "fetchedAt": fetched_at, "source": "mock",
            "reserved": sorted(page["reserved"]), "held": sorted(page["held"])})
        listing.append({"id": eid, "date": meta.get("date") or ev["date"], "home": meta.get("home"),
                        "away": meta.get("away"), "comp": meta.get("comp") or ev["comp"],
                        "free": page["free"], "held": len(page["held"]), "reserved": len(page["reserved"]),
                        "total": total})
        print(f"{eid}: {page['free']} free / {len(page['held'])} held / {len(page['reserved'])} reserved")
    # drop events that are no longer listed (played or removed)
    keep = {e["id"] for e in listing}
    ev_dir = os.path.join(out_dir, "events")
    for name in os.listdir(ev_dir):
        if os.path.isdir(os.path.join(ev_dir, name)) and name not in keep:
            shutil.rmtree(os.path.join(ev_dir, name))
    write_json(os.path.join(ev_dir, "index.json"),
               {"fetchedAt": fetched_at, "source": "mock", "events": listing})
    return listing


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--base", default=DEFAULT_BASE)
    ap.add_argument("--out", default=os.path.join(ROOT, "api", "v1"))
    ap.add_argument("--delay", type=float, default=1.0)
    a = ap.parse_args()
    run(a.base, a.out, a.delay)
    return 0


if __name__ == "__main__":
    sys.exit(main())
