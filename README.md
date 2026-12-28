# Stadium Visualizer: 3D seat picker for the Balgarska Armiya stadium

Live page: https://daniel-6alev.github.io/Stadium-Visualizer/

This is an unofficial fan and learning project. It sells no tickets and takes no payment. All seat availability is **mock data**.

## What's in the repo

| Path | What it is |
|---|---|
| `index.html` | The app: 3D stadium (three.js), seat picker, game timetable, and seat-data loader |
| `js/gfx.js` | Picture quality: linear HDR colour, sky, reflections, ambient occlusion, bloom. On **Low** only the plain picture is drawn |
| `js/light.js` | Sun shadows, surface relief (normal maps drawn in code), street lamps, and the light probes that bring bounced light |
| `js/light-data.js` | The baked probes. Made by `tools/bake-light.js` (how to run it is at the top of that file); bake again after moving stands, roof, facade or paving |
| `js/weather.js` | Weather menu: volumetric clouds, rain, snow, fog, leaves, wet ground with puddles and screen-space reflections, snow cover. Everything reads one set of numbers (`WX.v`) that glides from one weather to the next |
| `js/models.js` | Loads the cars, bus, trees, bushes, grass and flowers and draws them instanced, with simpler versions further away. If they cannot be loaded, the page shows simple shapes |
| `js/fountain.js` | The fountain on the square: basin, water, jets and the club crest cut out of the page's own crest picture. Fewer drops on **Low**, still water on **Very low**, frozen in the snow |
| `js/perf.js` | Keeps weak computers smooth. **Automatic** (the default) measures the frame time and moves along a ladder of quality levels and drawing resolutions; a level chosen by hand is kept. Also joins still objects to save draw calls, and shows a message when 3D is missing or lost while the seat list keeps working |
| `js/teams.js` | The clubs of the 2026-27 season: Bulgarian names, badge initials, crests, and shirts (colours and patterns from the clubs' Wikipedia articles, CC BY-SA 4.0) |
| `js/replay.js` | Dresses both teams, and **Watch** for a played match: a simulation that keeps to the real score and the minute of every goal. No other ball goes in |
| `assets/crests/` | The clubs' crests, with their sources in `SOURCES.md`. Those in `clubs/` are the property and trademarks of the clubs, shown only to name the team; they are **not** free, and no licence for the rest of this repository covers them. To remove one, delete its file: the page then draws a round badge with the club's initials, as it does for a new opponent without a crest |
| `assets/models/` | Those models (GLB) and their textures. All of it is original work made by the scripts in `tools/models/`; run them with Blender's Python (`pip install bpy==5.1.2` from https://download.blender.org/pypi/), for example `python tools/models/vehicles.py`. After the vehicles, also run `python tools/models/car_lod.py` (plain Python): it makes the far-away versions of the cars. The bus is always drawn in full, and its livery is painted in `busLivery()` in `index.html` |
| `assets/vendor/GLTFLoader.js` | Model loader of three.js r128, unchanged (MIT licence, https://github.com/mrdoob/three.js) |
| `songs/` | Crowd song recordings and `songs.json`, the list the page loads them from (see [Songs](#songs)) |
| `scripts/build_songs_manifest.py` | Rebuilds `songs/songs.json` from the audio files in `songs/`. The **Update song list** workflow runs it on every push that touches `songs/` |
| `data/games.json` | CSKA Sofia games for the 2026-27 season: results with goal minutes, and upcoming fixtures, from Wikipedia (CC BY-SA 4.0). `scripts/update_results.py` refreshes it, every morning through `.github/workflows/results.yml`. The page also has a copy built in, so it works from `file://` |
| `mock-ticket-site/` | A small **mock** ticket site (Python standard library only) that serves seat maps as HTML |
| `mock-ticket-site/layout.json` | The seat layout of the 3D model: sections, rows and seats per row. The mock site uses the same IDs as `index.html` |
| `scraper/scrape.py` | Crawls the site's index and event pages, reads every seat's status, and writes the static API |
| `scraper/tests/` | Parser unit tests that run against saved HTML fixtures |
| `api/v1/events/` | The generated "REST API" (static JSON served by GitHub Pages) |
| `.github/workflows/scrape.yml` | Every 5 hours: start the mock site, run the tests, scrape, commit any changed `api/` files, and write a summary to the run page |

## How it fits together

```
mock-ticket-site (HTML seat maps)
        │  scraper/scrape.py  (every 5 h, GitHub Actions)
        ▼
api/v1/events/index.json                 list of events, seat counts, fetchedAt
api/v1/events/<event-id>/taken.json      {"event","fetchedAt","source","reserved":[...],"held":[...]}
        │  fetch() from the page (same origin on GitHub Pages)
        ▼
index.html  → match selector, "Seat data: mock · updated …", taken seats greyed out
```

Seat keys are `"<section>|<row>|<seat>"`, for example `"А-4|1|12"`, with Cyrillic section letters, the same keys `index.html` uses. Row 1 is nearest the pitch.

The mock site's statuses are deterministic for each event and 5-hour time window. More seats sell as kickoff gets closer, so each scrape shows a change.

If `api/v1` is missing (for example when the page is opened from a downloaded file), the page falls back to its built-in demo data. Adding `?api=http://host:port` still connects the page to a live seat server with holds (the earlier Node API). Adding `?event=<id>` preselects a match.

## Run it locally

Requires Python 3.9 or newer. Nothing needs installing.

```powershell
python mock-ticket-site/server.py --port 8790
```

In a second terminal:

```powershell
python -m unittest discover -s scraper/tests -v
```

```powershell
python scraper/scrape.py --base http://127.0.0.1:8790/
```

```powershell
python -m http.server 8000
```

Then open http://localhost:8000/. To test how availability changes nearer to kickoff, set `MOCK_NOW` before starting the mock site, for example `$env:MOCK_NOW="2027-02-19T12:00:00Z"`.

## Songs

The crowd songs in the Songs dropdown come from the `songs/` folder. The page reads `songs/songs.json` when it starts and downloads a recording only when you press Play.

To add a song to the live site:

1. On GitHub, open the `songs/` folder and choose **Add file → Upload files**. Supported: `.m4a` `.mp3` `.ogg` `.oga` `.wav` `.aac` `.flac` `.webm`.
2. Commit the upload to `main`.

The **Update song list** workflow (`.github/workflows/songs.yml`) then runs `scripts/build_songs_manifest.py`, which updates `songs/songs.json` and commits it. GitHub Pages publishes the song a minute or two later. To remove a song, delete its file from `songs/` the same way and the list updates itself.

New songs are titled from the file name, with `_` and `-` turned into spaces, and the list is sorted by title. To change a title, edit that song's entry in `songs/songs.json`. The script keeps whatever you set there:

```json
{ "id": "my-song", "title": "Song title", "file": "my-song.m4a", "bpm": 96, "pat": "A" }
```

- `id`: a unique key for the song (made from the file name; names in Cyrillic get `song-<hash>`)
- `title`: the name shown in the dropdown
- `file`: the file name inside `songs/`
- `bpm` and `pat` (optional): tempo and chant pattern (`A`, `B` or `C`) for the synthesized chant used if the recording can't be played

To update the list locally, run `python scripts/build_songs_manifest.py`. The tests are in `scripts/tests`: `python -m unittest discover -s scripts/tests -v`.

The page's **Add your own recording** button plays a file only in that browser and doesn't upload it anywhere. If `songs/songs.json` is missing or empty, only the generic chant is offered. The folder is fetched over HTTP, so songs don't load when `index.html` is opened from `file://`.

## Notification after each scrape

Each run writes a summary to its run page on GitHub: the run time, number of events, seats taken (reserved + held), whether the data changed and the commit, plus a link to the live site.

GitHub emails you about Actions runs, but by default only for failed ones. To also get an email for successful runs, go to https://github.com/settings/notifications, find **System → Actions**, and untick **Only notify for failed workflows**.

## Pointing the scraper at a real source

The base URL is configurable: pass `--base https://example.org/` or set `SCRAPER_BASE_URL`. A real site needs a matching parser: `parse_index` and `parse_event` in `scrape.py` are the only site-specific parts.

**Only do this with the site operator's written permission.** Most ticket platforms forbid automated access in their terms. tickets.cska.bg, for example, explicitly forbids bots, scrapers and crawlers without CSKA's prior written consent. It also uses bot protection, which must not be bypassed. If you get permission, ask the operator for an official feed or API, or for your scraper to be allowlisted. Keep the polite defaults: an identifying User-Agent, a delay between requests, retries with backoff, and a schedule no more often than every few hours.
