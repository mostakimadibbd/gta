# Harborfall v3.1 — Feel & Life Edition

**Release note · Phase 60 · the 3-day build (Phases 51–60) in one document.**

Harborfall is an original open-world game set in Port Sable — an original
city, story, cast and fleet, inspired by the open-world driving genre and
built entirely from procedural parts. v3.1 is v3.0 — Complete Edition plus
the ten phases of the 3-day build: no new districts and no new story arcs
this time — instead the build went deep on how the game **feels** to drive,
fight and live in. The start screen carries the stamp: **v3.1 — Feel &
Life Edition**. Every surface reads version 3.1.0 — the web client, the
desktop shell, the Python service.

## What the 3-day build added, in plain language

- **Driving feel (Phase 51).** Cars now lean, dive and settle on a second
  presentation spring layer over the physics: vans and muscle cars roll
  most, the sports kinds stay flattest, kerbs and quay lips dip-and-settle
  instead of snapping. Each car kind has its own tyre character — sticky
  rubber on the flagships, early breakaway on muscle and vans — folded
  into the physics' own grip input, so drift scoring (which reads raw
  steering) is untouched by construction. Speed reads faster: the FOV
  widening was retuned, a wind voice rises with speed, the camera trembles
  faintly at the top end, wall hits throw graded sparks and scrapes, and
  the engine is a real RPM model now — five gear bands per car kind, revs
  that climb and drop at the shift — where the old sound was one flat
  sawtooth tied to road speed. The bicycle is silent, as it should be.
- **Controls, completed (Phase 52).** A census of every verb on every
  input path found real breakage and fixed it: several gamepad buttons
  (enter/exit, interact, phone, weapon cycle, jump) had silently stopped
  reaching the game because pad events carried no key codes — the pad now
  dispatches your *current* key bindings, so remapping moves the pad and
  the touch buttons with it. Fire is on the right trigger, the map on
  Select, holds are true holds, the sticks have a radial deadzone, and
  camera sensitivity + invert-Y are Settings. Gyro steering gained a
  Centre button. Phones buzz on impacts (graded, toggleable). And typing
  in chat can no longer charge you a garage repair or buy you a coffee —
  six hold-to-interact trackers learned to ignore keyboard input aimed at
  a text field.
- **Fighting (Phase 53).** Fists and the bat run one melee system from a
  single damage table: a three-hit combo (jab, hook, finisher), a charged
  heavy on hold-and-release, a block that quarters melee damage for
  stamina, and a dodge with real invulnerability frames — on keyboard,
  pad and touch alike. Some pedestrians are brawlers: hit one and it
  stands and fights, with a readable wind-up you can step out of,
  interrupt, block or dodge; nearby brawlers may join (never more than
  three). Guns gained recoil that kicks the camera, spread that blooms
  under sustained automatic fire, hitmarkers and a knockdown thump.
  Police are untouched by all of it: they still close to arrest and no
  NPC has a gun — there is still no reload mechanic; weapons draw from
  per-kind ammo pools, and the docs say so.
- **Realism visuals (Phase 54).** The headline: every building in the
  city was wearing the *same* window pattern, stretched to fit — the
  window shells now tile at constant world size with a per-building
  offset, day and night, in the main city and all three streamed
  districts, so neighbouring towers show different rooms at the same
  pane size. Suburb houses and villas wear plaster instead of flat
  colour, lawns are grass, and the pines and bushes — flat cones and
  blobs before — carry a leaf texture under their seasonal tints. All of
  it is geometry and texture work with zero added per-frame cost, on
  every quality tier. Roads, wet streets, sky and character texturing
  were audited and were already real.
- **World life (Phase 55).** The city reacts through one incident
  system. Traffic bolts from gunfire (a suppressed weapon panics a
  smaller radius), brakes to rubberneck at a crash, and — at 2★ or
  more — pulls over and eases toward the kerb when a patrol closes from
  behind. Pedestrians freeze hands-up when a gun comes out near them
  and run when it's further away, hop back from near misses, and stop
  to film crashes and brawls on their phones. A low procedural crowd
  murmur rises when you stand among people — atmosphere, not voice
  acting; nobody says words. No reaction ever adds a wanted star: crime
  still flows through the one crime path, exactly as before.
- **Pursuit depth (Phase 56).** Patrol units have roles now: at 3★ a
  second unit runs ahead and holds a rolling block in your path; at 4★
  a unit alongside your rear quarter commits to a PIT nudge — a real
  shove through the ordinary collision physics, nothing scripted. On
  foot at 2★, an officer gets out of a pulled-up patrol car and chases:
  he grabs if you walk, and tackles if you sprint — a lunge at where
  you *were*, so a sidestep or a Phase 53 dodge beats it. Breaking
  line-of-sight now fans the search out on a widening spiral instead of
  one fixed ring. And the round's fairness fix: at 4★ or more the
  helicopter used to pin you forever — no star could ever drop by
  hiding and the Fixer could never take your call. Its spot now needs
  open sky: crouch in cover or step indoors and the thread breaks like
  any other line-of-sight. The full star ladder is tabulated in the
  blueprint (§4).
- **Sound design (Phase 57).** Sirens were not positional — one fixed
  wail whenever you were wanted. Now the wail follows the nearest
  unit's distance with a mild Doppler bend; traffic horns and the tram
  chime are positional too. Footsteps exist (they didn't): the tap
  changes across grass, concrete, sand and indoor floors, and quiets
  when you crouch. Rain has a loop that follows the weather and ducks
  indoors, where a shared low-pass muffles the whole city through the
  wall. Gulls cry over the harbour by day and a ship's horn rolls in
  every half-minute or so. Everything — effects, engine, wind, rain,
  music — now lands on one compressor master instead of shouting over
  each other, and the N mute silences every new voice with the rest.
- **Gameplay variety (Phase 58).** Two new reasons to play between
  missions. **Clean-cab streaks:** chain taxi fares without a knock and
  each clean tip grows +10% per banked fare, up to +50% — one rough
  ride, or a passenger left standing, ends the streak; your best streak
  is kept in your job stats. **The Postcards' second desk:** five new
  Sable Postcards drawn from the living city — a driver yielding to a
  patrol, a crowd filming an incident, a pedestrian's hands-up, a PIT
  nudge at 4★+, a fresh crash's aftermath — each checked against live
  game state at the shutter press, with the first desk's honesty: no
  image recognition, ever. The set is thirteen now; the Loft's Postcard
  Wall rehangs in two rows, and a v3.0 set of 8 reads 8/13 until the
  second desk is done.
- **The marathon (Phase 59).** The Phase 49 regression marathon re-run
  over everything the build added: the persistence census (the run
  added **no** storage key — 65 `harborfall-*` literals, exactly as
  Phase 49 counted), the stand-down census (no new system keeps
  running or paying out under bust, wasted, sleep, New Game+ or a
  menu), money exactly-once (streak tips, second-desk purses, the
  Crown escrow, business events), a frame-loop performance pass (no
  per-frame allocation, no new O(n²); the Low preset's ceilings still
  bind), and the physics confirmation — the C++ core and its TypeScript
  mirror are untouched since before the build, so the Phase 49 parity
  result stands; the g++ smoke suite re-ran 49/49. **Zero defects
  found.** The bundle's creep is documented, not hidden: +11.3 kB gzip
  over v3.0 (+1.8%) across eight feature phases, and no clean split
  remains — the data chunks are already lazy.
- **The finale (Phase 60).** Version 3.1.0 on every surface, the About
  & credits summary, this note — and the final recount below.

The blueprint ledger, recounted line by line for this release:
**107 ✅ · 8 🟡 · 0 ⬜ over 115 topics** (`docs/BLUEPRINT.md` §15). The
recount corrects the run's running tally (104 over 112): Phases 55 and
56 appended three ✅ topic bullets of their own — traffic reactions,
ped reactions, pursuit depth — while reporting the tally unchanged.
Same drift the Phase 50 recount fixed, in miniature; same rule: the
recount wins, and no line changed state in the counting.

## Honest limits

The brand is the honest print; v3.1 keeps every line from v3.0:

- **Realistic-styled, not photoreal.** People, cars and buildings are
  procedural geometry with painted/procedural textures (plus licensed
  CC0 photo maps on some surfaces — `ASSETS_LICENSES.md`). Characters
  are realistic-styled procedural figures, not scans or photographs.
  Photoreal is not achievable in an instant-play browser build.
- **Reflections are ray-traced-style** — screen-space reflections and
  planar mirrored water on High. Browsers expose no hardware ray
  tracing through WebGL; the game labels it as such in Settings.
- **The WASM binary was never rebuilt in this build environment** (no
  Emscripten here). The C++17 Harborfall Core source ships with exact
  TypeScript mirrors — verified to 4.4e-16 by the Phase 49 parity probe
  and 49/49 on the g++ smoke suite, re-run fresh in Phase 59 — and the
  loader falls back per function, so gameplay is identical with or
  without the binary. `scripts/build-physics.sh` rebuilds it wherever
  emcc exists, and its export list matches the loader's functions
  exactly.
- **The C# world tools are source-verified, not compile-verified**
  (no .NET SDK in this environment). They are developer tooling; the
  game never depends on them.
- **Multiplayer is session-based**: rooms on one self-hosted server
  instance, in-memory state, no accounts, no persistence of who was
  in a room. Names are decoration, never identity. Single-player
  needs no server at all.
- **Interiors are 14 hand-built pocket rooms**, one per enterable
  building — a scope limit, not an engine limit. The countryside is a
  farm corner network, not a rural region. Buildings don't
  structurally destruct (glass, props and the scaffold do, and persist
  for the day). The story is an authored line with real choice points
  (Ch.5, publish-vs-burn, the Meridian Pair, the Crown's
  buy-out/exposé), not a branching mission tree.
- **Wildlife is scripted**: the dolphin pod follows a route and reacts
  to boats; it is not an ecosystem simulation, and dolphins have no
  collision.
- **The eight 🟡 lines stand**: enterable buildings generally,
  countryside / playable airport, destructible buildings, faces/hair,
  arrest animations (the foot officer's tackle is a lunge plus the
  standing bust conversion — not IK cuffing), branching, business
  employees, persistent world state. Each keeps its reason in the
  blueprint.
- **Playability is the player's verdict.** Every phase was build-,
  audit- and test-verified in code; no agent play-tested the game in
  a live browser. The smoke list below is the checklist that matters.

## Consolidated smoke list

The whole 3-day build, phase by phase (from the Phase 59 marathon
report), plus the finale's own check at the end.

1. **Driving feel (51):** slalom a van vs a supercar (lean vs flat);
   brake dive / launch squat; kerb bounce at ~30 kph; muscle vs
   Tempest handbrake breakaway; a known Docks drift run banks the same
   points as v3.0; causeway top speed — FOV +10°, wind, faint tremor;
   wall taps at 25 vs 60+ kph (spark grades); engine revs climb and
   drop at shifts, bicycle silent.
2. **Controls (52):** pad-only for 10 minutes doing *every* verb (A
   enter/interact-hold, Y phone, LB weapon cycle, LT+RT fire, X jump,
   Select map, hold RB surrender); remap interact — pad A and touch E
   follow it; remap conflict warning refuses a steal; gyro Centre
   after changing your grip; phone haptics on a crash (and off via
   Settings); type "r"/"e" in MP chat parked in a garage zone — no
   repair charge, no purchase.
3. **Fighting (53):** combo a civilian (stagger → amber-hitmarker drop
   → flee); fight a brawler (read the wind-up — step out, interrupt
   it, or watch a second brawler join); block with RMB (stamina
   drains, health barely moves); dodge a swing with K/R3/touch DODGE;
   SMG bloom — tight first shots, spreading burst, tight again after a
   pause; police at 2★ still arrest, never shoot.
4. **Visuals (54):** golden-hour downtown — neighbouring towers show
   different window patterns at constant pane size; suburb pass —
   plaster houses, grass lawns, leaf-textured pines (seasonal tint
   intact); talk-distance NPC — skin/cloth/face all textured.
5. **World life (55):** block a lane (brake, honk at ~3 s, queue);
   fire a shot in a crowd (peds break, traffic bolts but still brakes
   for you; suppressed = smaller panic); 2★+ — traffic pulls over for
   a closing patrol; draw a pistol on a sidewalk (hands-up near, flee
   far; aim stretches it); near-miss a ped at speed (hop-back +
   flinch); ram a parked car (drivers brake, bystanders film); stand
   in a crowd (murmur), then start a brawl (silence + gawkers).
6. **Pursuit (56):** 3★ rolling block on a straight road — steer
   around it; 4★ PIT — a physical shove, seconds apart per unit; on
   foot at 2★ — officer deploys, grab on a walk, tackle on a sprint
   (sidestep it, dodge it, or take the +half-meter hit); break LOS at
   3–4★ — converge, then widening-spiral search; at 4★+ crouch IN
   COVER — the heli pin lapses, stars drop, the Fixer takes your call
   again (in the open it still pins); spike strip at a 4★ roadblock →
   flat tyre.
7. **Sound (57):** harbour pier — gulls by day, ship horn every
   half-minute or so, gone two streets inland; walk grass → concrete
   → sand (footsteps change; crouch quieter); step indoors in rain
   (muffle + rain ducks); 2★ siren approach (fade-in, Doppler bend,
   muffled indoors); N mutes *everything* new.
8. **Variety (58):** chain two clean cab fares (second tip carries the
   streak note; Phone → Jobs shows streak/bonus); break it with a wall
   scrape and with a nervous-fare knock; abandon a boarded passenger
   (streak 0) vs a hailing one (intact); shoot the second desk — Yield
   (2★ traffic pull-over), Gawkers + Aftermath (one hard crash, shot
   fast), Hands Up (drawn pistol), The Nudge (within 5 s of a 4★ PIT);
   Gallery reads 13, the Loft wall hangs two rows with the plaque up.
9. **Credits & stamps (60):** the start screen reads v3.1 — Feel &
   Life Edition; Phone → Settings → About & credits matches it and
   carries the 3-day build summary; the desktop shell and the Python
   service report 3.1.0.

## System notes

- **Web:** `cd client && npm ci && npm run build` → `client/dist`
  (Vercel serves it as a static site; Root Directory = `client`).
  Initial load ≈652.5 kB gzip (index 276.75 + three 178.23 +
  react-three 185.77 + CSS 11.12 + HTML 0.66); the lazy chunks are
  unchanged in class (posterData 236.14, cc0Data 959.18, Phone 20.12,
  Eastmere 3.27, Westbrook 3.00, Northreach 3.00). Placement audit
  from the repo root: `node tools/audit-placements.mjs` — prints ALL
  PLACEMENTS CLEAR.
- **Multiplayer / services server (optional):**
  `python3 -m venv /tmp/hf-venv && /tmp/hf-venv/bin/pip install -r server/requirements.txt`,
  then `cd server && /tmp/hf-venv/bin/python -m uvicorn main:app --port 8765`,
  and run the client with
  `VITE_MULTIPLAYER_SERVER_URL=ws://localhost:8765/ws`. Vercel cannot
  host the WebSocket server persistently — use Render/Railway/Fly or
  your own machine. Tests: `cd server && /tmp/hf-venv/bin/python -m pytest`
  — 48 tests, hermetic.
- **C++ core:** smoke suite builds with any g++ (C++17) — 49/49.
  The WASM build (`scripts/build-physics.sh --deploy`) needs an
  Emscripten environment; without it the TypeScript mirrors are the
  runtime, by design.
- **Desktop:** the Electron shell in `desktop/` wraps the same
  `client/dist` (appId `com.portsable.game`); local installers build
  with `npm run dist:win` / `npm run dist:mac` there. **Caveat:**
  `.github/workflows/desktop-release.yml` exists in the repo for
  automated Windows/macOS release builds, but it could not be pushed
  with the project's GitHub App permissions (Workflows scope, 403) —
  if it is absent from the repo's Actions tab, add the file once via
  the GitHub web UI and the automated .exe/.dmg releases will run.
  The web deploy does not depend on it.
- **Saves** live in `localStorage`, three slots, every key namespaced
  per slot. New Game+ keeps everything you own and restarts the story
  — the per-key decisions are enumerated in `client/src/game/ngplus.ts`.

*Port Sable thanks you for playing. 🚢*
