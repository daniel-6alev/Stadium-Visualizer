# 3D Stadium Ticket Picker: Full Project Context

Last updated: 2026-12-16. This file lets a new session (or person) continue the project without the earlier chat.

## 1. What this is

Two separate single-file HTML pages, each an interactive 3D stadium with a seat picker:

| Page | Output file | Published artifact (private to owner) |
|---|---|---|
| Stadion "Balgarska Armiya" (CSKA Sofia, Borisova gradina) | `cska-sofia-3d-tickets.html` | https://claude.ai/artifact/UQkbymjD54nwkm62JUcXRF (slug `ddf7b8cd-69b4-4f0b-b929-60478b5a883e`) |
| Santiago Bernabeu (Real Madrid) | `bernabeu-3d-tickets.html` | https://claude.ai/artifact/Vz8MgRQyPpnYdJbgb9g9hG (slug `eab9cf9d-d858-42d0-828c-5c46aea77bd7`) |

Latest published versions: CSKA `1797424266-b7c5`, Bernabeu `1797424267-cbc1`.

The CSKA page is the focus. It is in Bulgarian (EN toggle available). The Bernabeu page is in English and shares most of the code.

Origin: the user (Bulgarian speaker, Europe/Sofia) first wanted to "print money" on YouTube with AI-animated shorts, with everything made by Claude and nothing paid. The project later moved to these stadium pages (inspired by "How to Build a Digital Twin of Any Stadium for Free").

## 2. Standing rules

- Everything is free. No paid services.
- Pages are clearly labelled "Demo / sample data / unofficial fan project". There is no real booking or payment.
- Never publish pages that imitate the real club's ticket shop or work as the real thing.
- Do not reproduce song lyrics or melodies. The user pasted lyrics once and Claude declined. Do not create or include insulting content about real people.
- Do not copy the user's fan artworks or logos (tifo photos, mascot logo). Offer original designs instead. No real players' faces and no sponsor logos from the bus photo.
- Do not download or embed photos of public figures.
- Keep Cyrillic sector names (Сектор А/Б/В/Г).
- No Levski stadium: the user wants only the CSKA stadium.
- Replies to the user are in Bulgarian, with honest limits.

## 3. Features (current state)

### Stadium and seats
- Stands, roof, facade, pitch with markings, goals, dugouts, ring fence in front of the stands (gray hard-standing ring, no grass), tunnel on the south side.
- Row and seat numbers, sector dropdown (Cyrillic), price tiers, sold-out seats, a crowd of fans in the stands.
- Seat finder ("choose the best seats for me", N tickets, "adjacent" option, max price).
- Seat view ("Гледка от моето място"): camera at the chosen seat.
- Hold, confirm and release flow, with a demo cart ("Твоята поръчка").
- Crest on the seat backs, CSKA SOFIA HOOLIGANS banner on the white wall, red-white text "ЧЕРВЕНА ЛЮБОВ", sector flags with the club symbol.

### Seat availability API
- Dependency-free Node server `seat-api-server.js` (with `Seat-API-README.txt`), delivered to the user earlier.
- Endpoints: `GET /api/v1/events/{event}/taken`, `GET .../holds`, `POST .../holds`, `POST /holds/{id}/confirm`, `DELETE` a hold.
- The page uses localStorage in demo mode. Add `?api=URL` to talk to the server.
- Limit: a published artifact cannot call outside servers (CSP), so the live API works only from a downloaded HTML file.

### Surroundings (CSKA page)
- Borisova gradina park: dense forest, four paved alleys, benches, lamp poles, parking lot, red coach bus parked in the car park (slogan "ТУК ЩЕ БЪДАТ И НАШИТЕ ДЕЦА.") and cars.
- Newest: trees now start farther from the facade (start radius `D.roof.d1+17`), so none grow into the stadium. The park paths are kept clear.
- Newest: green road sign "бул. „Драган Цанков“" and a bus-stop shelter.
- Limit: Google Maps could not be accessed. The real street layout is NOT traced. Only the address (бул. „Драган Цанков“ 3, Borisova gradina) and nearby transport (metro, bus, trams) are known. The layout is an approximation.

### Day / night
- "Нощ/Ден" button with an animated transition of about 3.4 s: sun arc, stars, floodlight spots, lamps, red glow, sky gradient.

### Match start and players
- Players walk out of the tunnel in two lanes, the referee leads, and they line up on the pitch. The HUD button cycles "Излизане на играчите", "Пропусни" and "Започни мача".
- Players run around during normal play.

### Fan choreography
- Card-mosaic scenes: wave, star, text, crest, tifo, pyro, auto (cycle). Select from the "Хореография" dropdown.
- Crest cloth and flags are hidden while crest or tifo scenes are active.
- Pyro flares with smoke. Visual check at low fps was limited.

### Flags (newest)
- GPU cloth: vertex-shader displacement (gravity droop, travelling wave, secondary harmonic, flutter, x-contraction), shared program key `flagcloth`, uniforms `FU` (time and gusting wind).
- Wind gusts: `clamp(.55+.3*sin(now*.23)+.15*sin(now*.71+1), .15, 1)`.
- Seat-view fade: in seat mode, flags that lie in the line from the seat to 5 sample points on the pitch fade to opacity 0.07 (smoothing 0.12). In a rear-row test, 5 of 70 flags faded.
- Not yet verified: how the cloth looks in motion on a real GPU (the test machine renders about 3 fps in software).

### Crowd songs (CSKA page only)
- A "Песни" section in the view options. The dropdown holds three recordings supplied by the user, in this order:
  1. "Да запеем дружно песента" (key s4)
  2. "Още от дете" (key s2)
  3. "В село Подуяне" (key s1)
  4. "Общо скандиране (без песен)", a synthesized generic chant.
- "Химн на ЦСКА" was removed at the user's request.
- Recordings are embedded as base64 m4a (loudnorm to -16 LUFS, mono, 96k AAC; about 3 MB total) and play dry (no reverb, no copies, no compressor) straight to the output. The user wanted the voice 100% clear.
- The background crowd-noise checkbox was removed. The user asked twice to remove the "knocking" and "blowing" noises.
- Starting a song switches the choreography to "auto" if it was off. The volume slider default is 0.55. Users can also upload their own audio file.
- Spotify and YouTube links cannot be played or downloaded, and were removed.
- Limit: recordings were checked for decoding and signal level, but not by listening.

## 4. Technical architecture

### Stack
- Single-file HTML, three.js r128 from cdnjs. The CSP allows only cdnjs, jsdelivr/npm, unpkg and Google Fonts.
- Page `<title>` and `<meta name="claude:search">` come from the template.

### Build pipeline (in `/home/claude/`, may be wiped, so keep the modules)
- `assemble.py` builds `tpl2.html` from the old `tpl.html` (line ranges) plus module files in `mod/`.
- `gen2.py` injects per-stadium JSON (`cska.json`, `bern.json`, plus overrides) and `__AUDIO__`, `__TITLE__`, `__SEARCH__`, then writes `/mnt/user-data/outputs/{bernabeu,cska-sofia}-3d-tickets.html`.
- Module order: head, mid1 (96-177), m_seats, rest1 (234-305), m_park, m_bus, surroundings (306-348), tail, m_fence, m_enter, hooks, m_cho, m_night, sound, m_audio, m_ui.

### Modules (`/home/claude/mod/`)
| File | Role |
|---|---|
| `m_head.html` | head, CSS, markup, HUD buttons, side panel, i18n dictionaries `I.en`/`I.bg` and `t()` |
| `m_seats.js` | seat model, `Seats` API (local or remote), `pickSet`, `rebuildCrowd`, prices |
| `m_ui.js` | state, camera, input, seat map, hold/confirm/release, `autoPick`, language switch, init |
| `m_bus.js` | env map, `makeCars`, `makeBus` |
| `m_night.js` | `applyNight(k)`, `nightStep(dt)` |
| `m_cho.js` | choreography scenes, mosaic, flares |
| `m_fence.js` | fence ring, tunnel |
| `m_enter.js` | match-start sequence, `animateAll` and `animateGame`, `flagStep` (shared cloth uniforms and seat-view fade) |
| `m_audio.js` | `AUDIO` base64 map, `AUD` engine, `SONGS`, `songBuf`, `songStart`, upload |
| `m_park.js` | CSKA only (`D.env.type==='forest'`): `PARKP` path angles, `pathOK`, `buildPark` (alleys, lamps, benches, street sign, bus stop) |
| `cloth_wave.js` | GPU cloth snippet that replaces the old CPU `wave()` |

### Per-stadium data (`gen2.py`)
- CSKA: `bus=True`, `lang='bg'`, `eventId='cska-demo-1'`, `tunnelText='ЦСКА СОФИЯ'`, audio injected.
- Bernabeu: `lang='en'`, `eventId='bernabeu-demo-1'`, `tunnelText='REAL MADRID'`, audio `{}`.

### Publishing
- `mcp__claude-artifacts__publish_files` with `slug`, `base_version` (from `get_artifact`) and `files:[{as:"index.html", path:...}]`.
- The "base style" warning is harmless.

### Test harness
- `/home/claude/test/shot.js <html path (may include ?api=)> <outprefix> [steps.js]`: Playwright headless Chromium. Serves local three.js and prints console errors.
- Steps modules export `async (page,out)=>{...}`.
- Software rendering (swiftshader, 2 CPU cores, no GPU) gives about 3 fps. Use long waits or set state directly. Open the details panel (`$('songd').open=true`) before selecting options.

### Audio source files
- `/home/claude/aud/{s4,s2,s1}.m4a` and `audio.json`. Originals: user uploads `8e071c28-New_Recording.m4a` (s4), `1cf3da7a-New_Recording_2.m4a` (s2), `ca544df2-New_Recording_3.m4a` (s1).

## 5. Verification status

Verified by rendering and screenshots:
- Seat picker and hold/confirm (local and against the Node server), cars, bus, fence, tunnel, match entrance, crest cloth, Borisova gradina forest and alleys.
- Newest build: orbit view shows the trees pulled back from the facade, flags render, and a rear-row seat view shows flags fading with no console errors beyond one failed resource load (`net::ERR_FAILED`, a font or external asset, harmless).

Not verified:
- Real-GPU flag motion, pyro visuals at normal fps, and audio by ear.
- Exact tree clearance all around the stadium (checked in one orbit view).

## 6. Known limits

- No Google Maps access, so the surroundings are approximate. The user can send a Maps or OpenStreetMap screenshot for the layout to be matched.
- Cannot play or download Spotify or YouTube audio. Cannot sing lyrics. Only the user's own recordings play.
- The live seat API cannot be reached from the published artifact page.
- The artifacts are private to the owner until the user shares them.

## 7. Open ideas / next steps

1. Rebuild the road, parking and bus-stop layout from a map screenshot the user provides.
2. Tune flag cloth (stiffness, wind) after the user watches it on a real GPU.
3. Original tifo and choreography designs (not copies of the user's fan artworks).
4. Optional: more fan sounds (only if the user supplies recordings).

## 8. Message log (user requests, condensed)

1. YouTube shorts about AI wealth, all made by Claude, free, real voice.
2. 3D ticket-picker pages like the "Digital Twin of Any Stadium" video, for Bernabeu and CSKA, separate pages.
3. Realism: stands structure like stadium.cska.bg and the aerial photos, accurate CSKA crest, players, sector flags with Cyrillic names and symbol, banner texts, road, trees, benches, realistic seats.
4. Parking, removable people from a bench, crest on seat backs, goal nets, red night glow.
5. Row and seat numbers, bus in the car park, day/night animation, fan choreography, seat-availability API.
6. Realistic choreography with the crest visible, tunnel, match-start line-up, fence instead of grass.
7. Crowd songs: three user recordings, dropdown by title, dry playback, remove noise and ambience menu entry.
8. Borisova gradina surroundings, no Levski stadium, trees not entering the stadium, infrastructure like the real park, cloth physics for the flags so rear seats see the match.
