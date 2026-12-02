# Starfall Isle — Project Report

| | |
|---|---|
| **Date** | 2 December 2026 |
| **Repository** | GitHub `badri721aa/hi` (local checkout `/home/user/HI`) |
| **Branch / commit** | `claude/beautiful-gates-ehd965` at `7fbc677` ("Merge branch 'keep/anim' into claude/beautiful-gates-ehd965", 24 Nov 2026) |
| **Game code** | `components/games/starfall/` (217 source files, 68,340 lines of TypeScript, TSX and CSS) |
| **Live site** | https://starfall-isle.vercel.app (build id `mwuvhhgh`, served at `/version.json`, deployed 24 Nov 2026) |
| **Also served at** | `/games/starfall` inside the Next.js site in the same repository |
| **Local build** | `apps/starfall-web/dist`, build id `mx6j3yc0`: rebuilt on 2 Dec 2026 from the same commit `7fbc677` as the live build, so the code is identical (build ids change on every build) |

---

## How to use this report

This document is a handover. It is meant to let another engineer or AI understand Starfall Isle completely without access to the owner's earlier conversations. Sections 1–7 give the big picture: what the game is, what it contains, how to control it and how the code is organised. Section 8 holds eight detailed area write-ups (core, player, gameplay, island world, portal maps, online, UI, audio and effects), each with file-and-line references. Sections 9–15 consolidate graphics and performance, project history, unfinished and lost work, verified bugs, weaknesses, a prioritised roadmap and a glossary. If you only have ten minutes, read the Executive summary, the Known bugs table (Section 12) and the Roadmap (Section 14). Unless a path starts with `app/`, `apps/`, `tools/`, `public/` or `supabase/`, file paths are relative to `components/games/starfall/`. Statements of the form "file.ts:123" point to a line in the code at commit `7fbc677`. Where something is unknown or unmeasured, the report says so.

## Table of contents

1. Executive summary
2. Game concept and player experience
3. Feature inventory
4. Controls reference
5. Technology and architecture
6. Detailed area sections
   - 6.1 Core engine, game loop, input, save, settings and build/deploy
   - 6.2 Player character: movement, camera and animation
   - 6.3 Combat, weapons, enemies, story and cutscenes
   - 6.4 The island: terrain, zones, vegetation, sky and lighting
   - 6.5 Portal maps, arenas and bosses
   - 6.6 Online multiplayer and party modes
   - 6.7 User interface: menus, HUD, loading screen and touch controls
   - 6.8 Audio and visual effects
7. Graphics and performance
8. Project history and decisions
9. Unfinished features and lost work
10. Known bugs
11. Weaknesses
12. Recommended next steps
13. Glossary

> Numbering note: the brief for this report listed fifteen items. Items 1–2 (title, how-to-use) are the header above; the remaining thirteen are numbered 1–13 here. Cross-references in the text use these numbers (for example "Section 10" is Known bugs).

---

## 1. Executive summary

**What the game is.** Starfall Isle is a third-person 3D adventure that runs in a web browser. Its tagline is "A third-person island adventure. Find the seven fallen star shards and relight the Beacon." A cartoon boy wakes on a tropical island after the Beacon's star has shattered into seven shards. The player explores eight hand-built zones, picks up weapons, fights jelly-like "gloomlings", collects the shards (each with a short cutscene), and places them on the summit altar to relight the Beacon. Along the way, golden arches open onto six optional portal maps, each ending in a boss fight. There is also a Creative sandbox (block building and flight), and online play for up to eight players per room with eight party game modes. The game is built with three.js and React, has no audio files (all sound and music is synthesised), and is designed to run on school Chromebooks. It was made by a student who plans to show it at school.

**State today.** The game is feature-rich and, by its owner's standards, close to "professional". The story chain works from title screen to victory. All six portal maps and bosses work. Online rooms, replication and the eight modes are implemented. The code type-checks (no TypeScript errors in the game), lints clean and builds. A headless smoke test (run, jump, roll, attack, an enemy fight, night, travel to Neon and back) passed with no console errors and flat memory. However, nothing has been measured on a real GPU or a school Chromebook, the three newest online modes have never been played by two or more real people, and touch controls have never been tried on a real phone. There is no automated test suite in the repository.

**The five facts a newcomer must know first.**

1. **Work was lost on about 2 December 2026.** A container reset deleted local-only branches and notes. The biggest loss is the "maps in online play" feature (party travel, a map picker with emblem cards, a "Join" button per player, and every game mode on every map). It was committed on a local branch but never merged, and must be rebuilt from the design in Section 9. A village and props model rework (never built or viewed), all test scripts, and the local Vercel deploy folder (with its project link) were also lost.
2. **The last two passes were merged without review.** The 24 November lighting and night-sky pass and the animation pass (commits `3adff94`, `c7f6667`, `50ca7ff`, `6716288`, `82a9f5f`, `c25731e`, `7c7c265`) went live without the code review that was planned. A review run was started and stopped before it saved anything. Treat those areas (`engine/world/env/*`, `engine/player/Animator.ts`, `engine/player/anim/*`, `engine/gameplay/enemies/BodyMotion.ts`) as unreviewed.
3. **The owner's rules are hard requirements**, not preferences: no placeholders or fake UI ("every button must actually work"); school-appropriate content (no blood or gore, no realistic firearms); **nothing may flash faster than 3 Hz**; the canvas must always fill the window; it must run on weak laptops and Chromebooks; usage and cost must stay low; clean code; no AI model names in code. Verification found several breaches of the 3 Hz rule (the hero's 12 Hz hurt blink, boss warning circles whose pulse speeds up without limit, a 7.6 Hz sniper laser). These are the first things to fix.
4. **There are two deployment targets from one codebase.** The game is a React component inside a Next.js 16 site (this Next version has breaking changes; read `node_modules/next/dist/docs/` before touching Next code), and also a standalone Vite build deployed by hand to Vercel. The Vercel project link was lost, so the next deploy must re-link the project `starfall-isle`. The live build `mwuvhhgh` was made from the current commit `7fbc677`, so there is nothing undeployed.
5. **Online play is peer-to-peer over Supabase.** There is no game server. Supabase Realtime (on the same project as the rest of the site) carries presence, chat and relay traffic, and WebRTC carries 20 Hz movement. One browser tab acts as host for game-mode rounds. The verified high-severity bug is here: a short network blip on the host can leave every other player stuck in a round that never ends. There are no moderation tools (no word filter, mute or kick), which matters for a school audience.

**Size and shape.** About 68,000 lines across 217 files: engine 60,148 lines (player 8,344; gameplay 11,297; island world 11,772; portal maps and bosses 12,186; network 6,324; audio 2,813; effects 2,687; building 1,092; core 3,633), React UI 7,988 lines, and the 204-line host component. Git history: 135 commits from 7 September to 24 November 2026; game work started on 2 November 2026.

---

## 2. Game concept and player experience

### 2.1 Premise

"For a thousand years, the Beacon on Starfall Isle lit the way home…" The Beacon at the island's summit has gone dark: its star broke and fell as seven shards scattered across the island. The hero (a small boy in a striped T-shirt, shorts and sneakers, with a painted face that smiles, winces and blinks) wakes on Sunset Beach. His task, as the intro narration says: "Find them. Carry them to the summit. Light the Beacon again."

Branding is "Starfall Isle — Alhekma Arcade". The UI design system uses ink `#0B0F14`, amber `#F5B455` and warm off-white `#F3EEE6` (plus heart red `#E8664F`), with Nacelle headings and Inter body text.

### 2.2 Story arc from start to finish

1. **Boot.** A 2.4 s "Made with three.js" card, then a hand-drawn dusk-island loading screen with a real progress bar, a percentage, seven star pips and rotating tips. On the very first launch, a "Choose your device" screen picks a graphics preset.
2. **Title screen** over the live 3D island at blue hour: Continue, New Game, Creative, Play Online, Settings, Controls, Credits.
3. **Intro cutscene** (20.4 s, skippable by holding Space/Enter or A). A star streaks in, bursts above the Beacon, and seven shard streaks fly to their real positions. The hero wakes on the sand.
4. **Exploration.** The objective reads "Find the seven star shards". The island has eight zones: Sunset Beach, Meadow Village, Whispering Wood, Sky Ruins, Mirror Lake, Silver Falls, Beacon Summit and Wreck Cove. Three weapon stands give a sword (by the spawn), a hammer (by the well) and a bow (at the ruins gate). Sixteen gloomlings guard the island. Lantern checkpoints save and fully heal. Signposts explain controls for the player's own device.
5. **Shards.** Tideglass (end of the pier), Windcaller (top of the windmill), Sporelight (giant mushroom grove), Skystone (top of the Sky Ruins tower), Veilwater (behind Silver Falls), Mirror (islet in Mirror Lake) and Driftwood (shipwreck crow's nest). Each pickup plays a 3.6 s cutscene and a "Star shard recovered" banner. **Each shard also deepens the evening**: the island starts at golden dusk and becomes a moonlit night with an aurora by the last shards.
6. **Portal maps (optional).** At 3 shards the Shadow Rift arch wakes (Gloom King, reward Starblade). At 5 shards Frost Peak wakes (Frost Golem, reward Frost Hammer). Beating the Gloom King opens Volcanic Ruins (Iron Titan) and Floating Sky Isles (Vortex Weaver). Beating the Frost Golem opens Neon Metropolis (Plasma Overlord) and Glitch Grid (Void Stalker). The four later bosses drop hearts only.
7. **Finale.** At the summit altar, "Place shards" plays the 21.4 s Beacon cutscene: seven lights spiral up the tower, the Beacon ignites, dawn breaks. The victory screen shows time (with best time), sparks found, gloomlings defeated and falls. "Keep exploring" returns to free roam at dawn.

Bosses are optional: the ending needs only the seven shards. Beating all bosses does not change the ending.

### 2.3 Core loop and progression

- **Moment to moment:** traverse (run, sprint, jump, double jump, dash, roll, slide, wall-run, ride platforms and bounce pads), find a route to a shard, fight or avoid gloomlings, collect sparks along trails.
- **Progression gates:** the shard count unlocks the first two portal maps; boss defeats unlock the next four. Weapons expand from fists to sword, hammer and bow (island stands), then Starblade and Frost Hammer (boss chests). The Star Blaster and Comet Launcher exist but are only given in Creative and party modes.
- **Persistence:** shards, sparks, hearts taken, gloomlings defeated, weapons, unlocked maps, defeated bosses, checkpoint, deaths and play time are saved in the browser (`localStorage`). Best time and completion count are stored per browser profile.
- **Side modes:** Creative (everything unlocked, no damage, flight, block building, enemy spawner) and Online (rooms, chat, emotes, eight party modes).

### 2.4 Tone and audience

Bright, friendly and cartoon-like. Enemies are jelly "gloomlings" and stylised knights/mages; defeated enemies "poof" in purple light. There is no blood or gore. Weapons are stylised: fists, sword, hammer, bow, a "star blaster" that fires star bolts, and a "comet launcher". The audience is school students, shown on school machines (Chromebooks, projectors) and phones. The owner requires photosensitivity safety (nothing above 3 Hz), and cares about weak hardware and low running cost.

### 2.5 What a first session looks like

A student opens https://starfall-isle.vercel.app. The splash and loading screen take a few seconds (about 7.5 MB of assets plus about 2.4 MB of JavaScript are downloaded on first load). The device picker recommends "Chromebook / school laptop → Low". The title screen shows the island at blue hour. New Game plays the intro; the student can hold Space to skip. On Sunset Beach a sign explains the controls for their device and the sword stand is a few metres away. The compass at the top points to the nearest shard; the pier shard (Tideglass) is close. A first shard typically comes within a few minutes; the whole story (seven shards) is a session of perhaps an hour for a new player (not measured). Pressing Esc opens the pause menu with a map showing every shard's exact position and hint, a Travel list for portal maps, Online, Settings and Controls.

---

## 3. Feature inventory

Status legend: **working** = implemented and exercised at least by the headless smoke test or code review; **partial** = works but known gaps; **untested** = implemented but never exercised in the way that matters (two real clients, a real phone, real hardware); **unreachable** = code exists but players cannot reach it in normal play.

| Feature | What it does | Status | Main files |
|---|---|---|---|
| Boot splash | "Made with three.js" card, 2.4 s, skippable | working | `ui/Splash.tsx` |
| Loading screen | CSS/SVG dusk island, real weighted progress from 21 load steps, percentage, 7 shard pips, 14 rotating tips (6 s each), error state with Try again | working (asset loads have no timeout/retry) | `ui/LoadingScreen.tsx`, `engine/Game.ts:241-303` |
| Device picker | First-launch Chromebook/Laptop/Gaming PC/Phone choice, GPU/UA recommendation | working | `ui/DevicePicker.tsx`, `engine/settings.ts:83-129` |
| Title screen | Continue, New Game (erase confirm), Creative, Play Online, Settings, Controls, Credits, Arcade link (Next site only), best time | working (clipped on short screens, bug B09) | `ui/TitleScreen.tsx` |
| Pause menu | Resume, Map, Travel, Online, Settings, Controls, Creative spawner/enemies toggle, Restart from checkpoint, Quit (confirm), run stats | working (clipped on short screens) | `ui/PauseMenu.tsx` |
| Island map | 384² heightfield image, exact shard markers with hints, lanterns, Beacon, arches, player arrow, legend | working | `ui/MapPanel.tsx`, `engine/Game.ts:536-599` |
| Travel menu | Fast travel to the island and unlocked portal maps; blocked in fights, rounds, cutscenes | working (single-player only) | `ui/TravelPanel.tsx`, `engine/Game.ts:602-646` |
| Settings | Quality preset, auto resolution, render scale, FOV, show FPS, device setup; 4 volume sliders; sensitivity, invert Y; camera shake, subtitles; restore defaults | working | `ui/SettingsPanel.tsx`, `engine/settings.ts` |
| Controls reference | Keyboard/gamepad/touch tabs | partial (omits O, arrows, Enter) | `ui/ControlsPanel.tsx` |
| HUD | Hearts, dash meter, objective, compass with distance, boss bar, shard/spark counters, zone card, prompt, hotbar, build bar, crosshair, FPS | working | `ui/Hud.tsx`, `ui/Compass.tsx` |
| Damage numbers | Pooled floating numbers from 3D hit points | working | `ui/DamageNumbers.tsx` |
| Dialog box | Typewriter (45 chars/s), first press completes line | partial (gamepad and F skip the line) | `ui/DialogBox.tsx` |
| Cutscene overlay | Letterbox, subtitles, hold-to-skip ring | partial (keyboard-only skip hint) | `ui/CutsceneOverlay.tsx` |
| Victory screen | Time, new best, sparks, gloomlings, falls | working (Creative shows wrong gloomling count) | `ui/VictoryScreen.tsx`, `engine/Game.ts:960-983` |
| Runtime error banner | Shows message and Reload if a frame throws | working | `StarfallGame.tsx:193-204` |
| Maintenance overlay | "Updating — please wait" driven by Supabase table | working only if the table exists (not in repo schema) | `ui/MaintenanceOverlay.tsx`, `engine/net/service.ts` |
| Update check | Polls `/version.json` every 2 min, reloads on title | working (standalone build only) | `engine/net/service.ts`, `apps/starfall-web/vite.config.mts` |
| Touch controls | Floating stick, Jump/Dash/Attack/Use/Roll/Build, build-mode Place/Break/Turn | untested on real phones; build bar overlap bug | `ui/TouchControls.tsx`, `engine/input.ts:190-238` |
| Gamepad | Standard mapping in play and in menus | working (no online bindings) | `engine/input.ts:315-353`, `ui/nav.ts` |
| Ground movement | Walk 2.2 / run 5.6 / sprint 8.6 m/s, tight grip, ice, slopes, wading | working (keyboard cannot walk) | `engine/player/PlayerController.ts`, `player/control/tuning.ts` |
| Jump / double jump | Variable height, coyote time, buffer, somersault double jump | working | `PlayerController.ts:573-610, 1047-1074` |
| Dash | 17 m/s for 0.2 s, one air dash, invulnerable | working | `PlayerController.ts` |
| Dodge-roll | 0.56 s, invulnerable 0.08–0.38 s, low body | working (silent, no particles) | `PlayerController.ts:723-747` |
| Sprint slide | From sprint, slope-driven, long jump out | working (silent, no particles) | `PlayerController.ts:781-803` |
| Wall-run | Up to 1.2 s on static walls/cliffs, wall jump | working (silent start) | `PlayerController.ts:806-894`, `player/control/wall.ts` |
| Platforms, bounce pads, wind | Ride movers, launch, drift | working | `PlayerController.ts:1242-1270` |
| Water | Wading; drowning at 1.25 m depth (no swimming) | working (harsh) | `PlayerController.ts:1378-1416` |
| Creative flight | Double-tap jump, 9/20 m/s, ceiling 320 m | working (no flight pose) | `PlayerController.ts:528-544` |
| Health, death, respawn | 5 hearts, knockback, 1.3 s invulnerability, ragdoll death, respawn at mode/map/checkpoint | working (12 Hz blink violates 3 Hz rule) | `PlayerController.ts:274-318`, `engine/Game.ts:755-773, 941-958` |
| Ragdoll | 20-particle Verlet body, R key, hard landings, death, get-up, online replication | working | `engine/player/ragdoll/*` |
| Procedural animation | No clips; idle, gaits, springs, air, moves, weapons, gestures, foot IK, look-at | working (unreviewed) | `engine/player/Animator.ts`, `player/anim/*` |
| Face expressions | Neutral/blink/happy/hurt atlas, auto-blink | working | `engine/player/Face.ts` |
| Camera | Follow with boom collision, aim, FOV cues, landing dip, title orbit, scripted | working | `engine/player/CameraRig.ts` |
| Story flow | Intro → 7 shards → Beacon → victory | working (headless-tested) | `engine/Game.ts`, `gameplay/cutscene/*` |
| Cutscenes | Intro, shard, Beacon, boss intro; hold-to-skip | working | `engine/gameplay/Cutscenes.ts`, `gameplay/cutscene/*` |
| Weapons | Fists, sword, hammer, bow, Starblade, Frost Hammer, Star Blaster, Comet Launcher; hotbar 1–8 | working; star weapons unreachable in story | `engine/gameplay/Weapons.ts`, `gameplay/weapons/*` |
| Hit-stop / slow motion | `timeWarp` on hits, launches, boss defeat | working (no accessibility toggle) | `engine/Game.ts:828-834` |
| Gloomlings | 16 island enemies (3 big), hop AI, permanent defeats | working | `engine/gameplay/Enemies.ts` |
| Enemy Factory mobs | Rusher, Shield-Bearer, Bomber, Sniper, Healer, Turret-Spawner, Sentry Turret | working (used as map guards and in Creative) | `engine/gameplay/enemies/*` |
| Bosses | Gloom King, Frost Golem, Iron Titan, Vortex Weaver, Plasma Overlord, Void Stalker; 3 phases each | working (balance untested on hardware) | `engine/worlds/bosses/*` |
| Reward chests | Starblade and Frost Hammer | working | `engine/worlds/chest.ts` |
| Collectibles | 7 shards, spark trails, 6 hearts | working (`SPARK_SINGLES` empty) | `engine/gameplay/Collectibles.ts`, `engine/world/level.ts` |
| Checkpoints | 8 lantern posts: save, full heal, respawn | working | `engine/gameplay/Checkpoints.ts` |
| Signs | 9 device-aware sign dialogs, Beacon altar | working | `engine/gameplay/Signs.ts` |
| Island terrain | Procedural heightfield, ~59,400 m² land, peak 24.5 m | working | `engine/world/heightfield.ts` |
| Zones and props | 8 zones built from code, moving parts | working | `engine/world/zones/*` |
| Vegetation | 17 species, ~3,600 instances, chunked LOD | working | `engine/world/Vegetation.ts`, `world/veg/*` |
| Grass | Streaming tufts, wind, player push | working | `engine/world/veg/grass.ts` |
| Story time of day | Dusk to night by shard count, dawn after completion | working (unreviewed) | `engine/world/Environment.ts`, `world/env/atmosphere.ts` |
| Night sky | Sky dome, Milky Way, moon, aurora, star field 1,600–8,000, constellations, shooting stars | working (unreviewed) | `engine/world/env/sky.ts`, `starfield.ts`, `meteors.ts` |
| Lighting pass | Height fog, sun/moon glow, rim light, baked terrain shadow, local lantern lights | working (unreviewed; non-pooled point lights on Low) | `engine/world/env/air.ts`, `localLights.ts`, `heightGrid.ts` |
| Water | Sea with swells, foam, caustics; lakes | working | `engine/world/env/water.ts` |
| Post-processing | HDR bloom, grade, vignette, FXAA/MSAA, NaN scrub, black-frame fallback ladder | working (Low has none) | `engine/fx/PostFX.ts`, `fx/frameProbe.ts` |
| Portal maps | Rift, Frost, Volcanic, Sky, Neon, Glitch; fade travel, build on arrival, dispose on leave | working | `engine/worlds/*` |
| Map hazards | Lava, steam jets, launch fan, phasing tiles, long falls | working | `engine/worlds/volcanic.ts`, `neon.ts`, `glitch.ts` |
| Particles | GPU-instanced bursts, trails, streaks | working | `engine/fx/Particles.ts`, `fx/gpu.ts` |
| Ambient life | Fireflies, pollen, leaves, sea spray, falls mist, bird flocks | working (birds leak onto portal maps) | `engine/fx/Ambient.ts`, `ambientLayers.ts`, `Birds.ts` |
| Sound effects | ~50 synthesised recipes incl. 11 surface footsteps, 26 enemy cues, 15 mode cues, 9 UI sounds | working (roll/slide/wall-run silent) | `engine/audio/sfx.ts`, `sfxKit.ts` |
| Music | 6 procedural songs, 16 instruments, cross-fades | working (same music on every map) | `engine/audio/music.ts`, `songs.ts`, `instruments.ts` |
| Ambience | Sea, wind, forest, crickets, birds, gulls, waves, falls roar, portal and Beacon hums | working on island; wind only on maps; Beacon hum never stops | `engine/audio/ambience.ts` |
| Spatial audio | PannerNode, equal-power, camera listener | partial (no HRTF/occlusion) | `engine/audio/synth.ts`, `AudioEngine.ts` |
| Saves | Story and Creative slots, blocks, profile in localStorage | working (no migration, no cloud) | `engine/save.ts` |
| Quality presets | LOW/MEDIUM/HIGH/ULTRA, live switching | working | `engine/settings.ts:63-80` |
| Auto resolution | Dynamic render scale 0.55–1 | partial (assumes 60 Hz; no preset step-down) | `engine/Game.ts:1091-1117` |
| Creative mode | Separate save, all unlocked, no damage, flight, build, spawner, enemies toggle | working | `engine/Game.ts:356-411, 856-866`, `ui/SpawnerPanel.tsx` |
| Block building | 11 block types, ghost preview, 3,000 limit, instanced chunks, save, online replication | working (not disabled in rounds or boss fights) | `engine/build/*` |
| Online rooms | 4 public rooms, quick join, private 5-letter codes, up to 8 players | working (headless only; join-by-code limited to 5 chars) | `engine/net/Network.ts`, `Room.ts`, `ui/OnlinePanel.tsx` |
| Profile | Name (16 chars) and 8 shirt colours | working | `engine/net/protocol.ts`, `shirt.ts` |
| Movement replication | WebRTC 20 Hz, Supabase relay fallback, interpolation | working (no TURN server) | `engine/net/p2p.ts`, `RemotePeer.ts` |
| Remote avatars | Cloned heroes, name tags, bubbles, moves, ragdolls | working | `engine/net/RemotePlayers.ts`, `remoteMoves.ts`, `ragdollSync.ts` |
| Chat and emotes | 140-char chat, bubbles, 4 emotes | working (no filter, mute or kick) | `ui/OnlineHud.tsx`, `engine/net/labels.ts` |
| PvP | Victim-judged hits during pvp rounds | working | `engine/net/pvp.ts` |
| Tag, Knockout, Race, King of the Hill, Hide and Seek | Older island modes | working; island-only | `engine/net/modes/*` |
| Infection, Juggernaut Chaos, Gun Game | Arena party modes on island or any portal map | **untested with 2+ real clients** | `engine/net/modes/*`, `ui/ModeHud.tsx`, `ui/ModesPanel.tsx` |
| Maps in online play (party travel, map picker, Join, every mode on every map) | Travel together as a room | **lost; not in the code** | — |
| Co-op boss fights / Boss Raid | Shared bosses online | **not built** (`ScriptedBoss.snapshot()` unused) | `engine/worlds/bosses/ScriptedBoss.ts` |
| Inventory screen | — | **does not exist** | — |
| Key remapping, fullscreen, UI scale, reduce-flashing option | — | **do not exist** | — |
| Dev handle | `window.__starfall` with spawn/damage/advance | working; exposed in production | `StarfallGame.tsx:78`, `engine/Game.ts:417-450` |
| Automated tests | — | **none in repo** (harnesses lost) | — |

---

## 4. Controls reference

Source of truth: `engine/input.ts:52-76, 190-238, 275-393` (engine), `ui/TouchControls.tsx`, `ui/nav.ts` (menus), `ui/OnlineHud.tsx` and `ui/ModeHud.tsx` (online). There is **no key or button remapping**; the only control settings are look sensitivity (0.2–3×) and invert Y.

### 4.1 Keyboard and mouse (in play)

| Action | Binding | Notes |
|---|---|---|
| Move | W A S D or arrow keys | Always full tilt: keyboard players cannot walk |
| Look | Mouse with pointer lock | 0.0022 rad per pixel × sensitivity. Without lock, drag with a button held |
| Jump / double jump / wall kick | Space | Hold for higher jumps |
| Sprint | Shift (hold) | |
| Dash | Q or right mouse button | One air dash per airtime |
| Dodge-roll | V | Ground only |
| Slide | C (while sprinting) | Press again to stand |
| Attack / hold to draw bow or fire star weapons | F or left mouse button | Left click only works while pointer-locked |
| Weapon slots | 1–8 (slot = `HOTBAR` order: 1 fists, 2 sword, 3 hammer, 4 bow, 5 Starblade, 6 Frost Hammer, 7 Star Blaster, 8 Comet Launcher) | Mouse wheel cycles when 2+ weapons are owned |
| Interact (stands, signs, altar, chest) | E or Enter | In an online room, Enter opens chat instead |
| Zoom | + / −, Alt + wheel, or plain wheel when the wheel is not cycling weapons | Boom 3.2–10 m |
| Map | M | Opens pause menu on the map |
| Pause | Esc or P | |
| Skip cutscene | Hold Space or Enter ~0.7 s | A key held when the scene starts must be released first |
| Ragdoll flop | R | |
| Build mode | B | Left click place, right click/Q break, R rotate stairs, 1–0 or wheel pick block |
| Fly (Creative) | Double-tap Space | Space up, C or Shift down, Q fast |
| Chat (online) | Enter, Numpad Enter or T | Enter sends, Esc cancels |
| Player list (online) | Hold Tab | Shows Direct/Relay link and ping |
| Emote | G | Cycles wave, cheer, point, shrug (also works offline, locally) |
| Game modes (online) | O | Opens Pause › Online › Game modes |

### 4.2 Gamepad (standard mapping, first connected pad)

Dead zone 0.18. Right stick look ≈ 3.3 rad/s horizontal and 2.4 rad/s vertical with a squared response curve.

| Action | Button |
|---|---|
| Move | Left stick (analog: walk → run; full tilt held 0.45 s = sprint) |
| Look | Right stick |
| Jump / skip cutscene (hold) | A (button 0) |
| Dash (and sink while flying) | B (1) |
| Attack | X (2) |
| Interact | Y (3) |
| Build mode | LB (4) |
| Sprint / fly fast | RB or RT (5/7) |
| Roll | LT (6) |
| Slide | L3 (10) |
| Ragdoll (turn stairs in build mode) | R3 (11) |
| Switch weapon / block | D-pad left/right |
| Zoom | D-pad up/down |
| Map | View / Select (8) |
| Pause | Menu / Start (9) |
| Build mode actions | X place, B break, R3 turn |
| Fly (Creative) | Double-tap A; A up, B down, RB/RT fast |
| Chat, player list, emotes, game modes | **No bindings** (reachable only through the pause menu) |

### 4.3 Touch (phones and tablets)

Touch mode is decided once at boot: `(pointer: coarse)` or `?touch=1` in the URL.

| Action | Control |
|---|---|
| Move | Floating stick in the left 45 % of the screen (radius 56 px, 6 px dead zone); pushing past 92 % sprints (and flies fast) |
| Look | Drag on the right side (×1.6) |
| Jump | Jump button (80 px) |
| Dash | Dash button with a charge ring |
| Attack | Attack button, labelled per weapon (Spin, Slash, Slam, Shoot, Fire, Launch) |
| Interact | Use (highlighted when a prompt is up) |
| Roll / slide | Roll button (becomes Slide when sprinting on the ground) |
| Build | Build / Done; in build mode Dash/Attack/Use become Break/Place/Turn |
| Weapons | Tap a hotbar slot |
| Pause | Pause button (top-left) |
| Skip cutscene | Skip button (immediate) |
| Fly (Creative) | Double-tap Jump; Dash = down |
| Online | Room chip toggles the player list; Chat and Emote buttons beside it |
| Missing on touch | Zoom, map button, ragdoll (outside build mode), emote outside a room |

### 4.4 Menus (every screen)

| Input | Action |
|---|---|
| ↑ / ↓, Tab / Shift-Tab | Move focus between controls (wraps; Tab never leaves the active layer) |
| ← / → | Change sliders, toggles, segmented controls and tabs |
| Enter or Space | Activate |
| Esc or Backspace | Back one level |
| M (pause menu) | Toggle map |
| Mouse hover | Moves focus (one shared highlight) |
| Gamepad | D-pad or left stick → arrows (repeat after 380 ms, then every 110 ms); A → Enter; B or Menu → Esc |

---

## 5. Technology and architecture

### 5.1 Stack and versions

| Component | Version | Role |
|---|---|---|
| three.js | 0.186.1 (`@types/three` 0.186.0) | WebGL rendering, post-processing (`EffectComposer`, `UnrealBloomPass`), GLTF loading |
| TypeScript | 5.9.3 | All engine and UI code |
| React / React DOM | 19.2.8 | HUD and menus |
| Next.js | 16.3.5 | Host site (route `/games/starfall`). **This version has breaking changes; read `node_modules/next/dist/docs/` before writing Next code** (see `AGENTS.md`) |
| Vite | 8.3.5 (`@vitejs/plugin-react` 6.1.2) | Standalone build |
| Tailwind CSS | 4 | UI styling, plus `ui/ui.module.css` |
| Supabase JS | 2.116.0 | Realtime presence/broadcast relay, maintenance table |
| Web Audio API | browser | All sound and music, synthesised |
| WebRTC | browser | Peer-to-peer movement channels (public Google STUN only, no TURN) |
| Python (numpy, Pillow), Blender, glTF-Transform | tools only | `tools/starfall/gen_textures.py`, `build_hero.py`, `build_enemy_models.mjs` |

The repository is a Next.js site named `alhekma-cheating` that also contains an unrelated ModLab tutorial site, chat, a WebRTC call system, news and Supabase auth/data. Only `components/games/starfall/`, `app/games/starfall/`, `apps/starfall-web/`, `public/games/starfall/` and `tools/starfall/` belong to the game.

### 5.2 The two deployment targets

1. **Inside the Next site.** `app/games/starfall/page.tsx` (11 lines, metadata "Starfall Isle — Alhekma Arcade") renders `<StarfallGame/>`, which covers the page with a `fixed inset-0 z-[60]` layer. The arcade page `app/games/page.tsx` shows a featured banner (`ui/FeaturedBanner.tsx`). The site's Content Security Policy (`next.config.ts:28-38`) forbids `fetch()` of `blob:` URLs, so `engine/gltf.ts` decodes embedded GLB images through `<img>`; `connect-src` allows only self, Supabase https/wss, Google accounts and fonts. The Next build has no version check.
2. **Standalone static site.** `apps/starfall-web/` holds `index.html` (meta, favicon, `hero.glb` preload, Google Fonts Inter), `src/main.tsx` (React root in StrictMode), `src/link-shim.tsx` (a plain-anchor stand-in for `next/link`), `src/styles.css`, `prepare.mjs` (copies `public/games/starfall` and `public/fonts` into `apps/starfall-web/public`, git-ignored), `vite.config.mts` (aliases `next/link` and `@/`, defines `NEXT_PUBLIC_STARFALL_STANDALONE=1` and `NEXT_PUBLIC_STARFALL_BUILD`, splits three.js into its own chunk, writes `version.json`) and `vercel.json` (cache headers: `version.json` no-store; `/assets/*` one year immutable; `/games/starfall/*` one day plus seven days stale-while-revalidate). Deployed to https://starfall-isle.vercel.app.

### 5.3 Boot sequence

1. `StarfallGame.tsx` mounts, locks page scroll, dynamically imports `engine/Game.ts` (so three.js never enters the server bundle), constructs one `Game` in a try/catch (WebGL failure shows "WebGL could not start"), attaches `UiStore` and `NetStore`, sets `window.__starfall`, calls `game.load()`.
2. The `Game` constructor (`Game.ts:135-237`) creates a `WebGLRenderer` (no canvas MSAA, `powerPreference: 'high-performance'`, ACES tone mapping, sRGB output, PCF shadows), reads GPU limits into `maxCanvas` (the fix for the old PC black screen), creates the camera (FOV 62 default, near 0.1, far 900) and constructs 21 subsystems into `ctx`.
3. `Game.load()` (`Game.ts:241-303`) awaits 21 weighted `init()` steps (textures 3, terrain 3, village 3, forest 3, hero 2, controller 1, camera 0.5, shards 1, gloomlings 1, Enemy Factory 1.5, weapons 0.5, checkpoints 0.5, signs 0.5, portals 0.5, blocks 0.5, cutscenes 0.5, particles 1, ambient 0.5, post-processing 1, audio 0.5, network 0.5; these sum to 25.5, plus 1 for the shader warm-up, so 26.5 in total), emitting `ui:load` with a real fraction and yielding between steps. Then it teleports the hero to `SPAWN` (0, 118, yaw π), runs `renderer.compileAsync`, switches to `title` and starts the frame loop.
4. The loading screen stays up until the pause-map image has been generated ("Charting the island"), then fades.
5. Audio is unlocked on the first pointer or key event.

### 5.4 Game loop and phases

`GamePhase` = `loading | title | playing | paused | cutscene | dialog | victory` (`events.ts:11-18`), switched only by `Game.setPhase` (`Game.ts:877-887`). Input is enabled only in `playing` and `dialog`. Gloomlings are frozen outside `playing`.

Per-frame update order in play (`Game.ts:1120-1156`): clock → zones (moving platforms) → player → weapons → character → network → gloomlings → Enemy Factory → worlds → collectibles → checkpoints → signs → cutscenes → camera rig → build → environment → vegetation → particles → ambient → audio → spark chain timer → HUD (10 Hz) → save flush → fall safety net, then `post.render()`. Title runs a subset; paused and victory run only audio, network and build and redraw every 4th frame.

Frame timing: real dt is clamped to 0–0.1 s; game dt = min(1/20, realDt) × hit-stop scale. **Below 20 fps the whole game runs in slow motion.** Any exception inside a frame stops the loop for good and shows the runtime error banner (`Game.ts:1214-1218`).

### 5.5 The `Ctx` object and main subsystems

`Ctx` (`engine/types.ts:24-62`) is the shared context passed to every system. It holds the renderer, scene, camera, event bus, HUD store, input, collision world, textures, current `settings` and `quality` profile (replaced wholesale on change and read fresh each frame), the clock (`t` game time, stops while paused; `real` never stops) and one reference per system. Every system implements `System { init(); update(dt); dispose() }` plus its own interface. `GameApi` (`types.ts:75-115`) is what systems may call back on the game (collectShard, playerDied, showDialog, playCutscene, unlockMap, defeatBoss, shake, timeWarp, setTextEntry, …).

| `ctx` field | Class | Folder | Role |
|---|---|---|---|
| `env` | Environment | `engine/world/` | Terrain, water, sky, lights, fog, time of day |
| `zones` | Zones | `engine/world/zones/` | Eight zones of props, moving parts, Beacon |
| `vegetation` | Vegetation | `engine/world/veg/` | Trees, plants, rocks, grass |
| `character` | Character | `engine/player/` | Hero model, animator, face, ragdoll |
| `player` | PlayerController | `engine/player/` | Capsule movement, health, moves |
| `cameraRig` | CameraRig | `engine/player/` | Follow, title and scripted camera |
| `collectibles` | Collectibles | `engine/gameplay/` | Shards, sparks, hearts |
| `enemies` | Enemies | `engine/gameplay/` | Gloomlings and the hit-target registry |
| `factory` | Factory | `engine/gameplay/enemies/` | Mobs, scripted bosses, shared pools |
| `weapons` | Weapons | `engine/gameplay/` | Stands, hotbar, moves, projectiles |
| `checkpoints`, `signs` | Checkpoints, Signs | `engine/gameplay/` | Lanterns, signposts, Beacon altar |
| `worlds` | Worlds | `engine/worlds/` | Map Manager: arches, travel, portal maps, bosses |
| `build` | Building | `engine/build/` | Block building |
| `cutscenes` | Cutscenes | `engine/gameplay/` | Cutscene director |
| `fx`, `ambient`, `post` | Particles, Ambient, PostFX | `engine/fx/` | Particles, ambient life, post chain |
| `audio` | AudioEngine | `engine/audio/` | Sound, music, ambience |
| `net` | Network | `engine/net/` | Rooms, replication, pvp, modes, service watch |

### 5.6 Event bus

`engine/events.ts:69-233`: synchronous, typed, each handler wrapped in try/catch. Groups: `ui:*` (load, phase, toast, dialog, subtitle, letterbox, prompt, objective, fade, flash, shardBanner, victory, error); `player:*` (footstep, jump, land, dash, attack, hurt, died, respawn, splash, bounce, wade, flop, roll, slide, slideEnd, wallRun, wallRunEnd); gameplay (`collect:*`, `enemy:*`, checkpoint, `beacon:activate`, `cutscene:start/end`, `audio:music`); worlds and bosses (`portal:enter`, `world:travel`, `boss:roar/slam/impact/telegraph/defeat/phase`); Enemy Factory (`enemy:spawn`, `enemy:cue`, `chest:open`); building (`block:place/break`); weapons (`weapon:pickup/equip/swing/slam/draw/fire/blast`, `arrow:stick`); network (`net:status/room/chat/peer/blocks/action/maintenance`); game modes (`mode:view`, `mode:cue`). Payload vectors must be copies. Audio and particles are entirely event-driven: a new gameplay event needs matching handlers or it will be silent and invisible (as roll, slide and wall-run are today).

React reads state through `UiStore` (subscribes to `ui:*` once), the engine's `HudStore` (refreshed at 10 Hz) and `useSyncExternalStore` hooks in `ui/context.ts`. Anything that moves every frame (compass, touch stick, damage numbers, skip ring) is written directly to DOM styles from `requestAnimationFrame`.

### 5.7 Save system

All saves are in the browser's `localStorage`; nothing is stored on a server.

| Key | Content |
|---|---|
| `starfall:save:v1` | Story `SaveGame` |
| `starfall:save:creative:v1` | Creative `SaveGame` |
| `starfall:blocks:v1`, `starfall:blocks:creative:v1` | Base64 block lists (7 bytes per block) |
| `starfall:profile:v1` | Settings, best time, completions (stored but never shown), device-setup flag |
| `starfall:net:profile` | Online name and shirt colour |
| `starfall:gpu-safe:v1` | Post-processing fallback level per GPU |

`SaveGame` v1 (`save.ts:14-37`): `version, mode, shards: boolean[7], sparks[], hearts[], enemies[], checkpoint, checkpoints[], playTime, deaths, introSeen, completed, weapons[], weapon, maps[], bosses[]`. Shards, bosses, maps and checkpoints are saved immediately; other changes at most every 5 s of game time, plus on pause and quit. Any version other than 1 is discarded (no migration). Indices of `SHARDS`, `ENEMIES` and `HEARTS`, the `HOTBAR` order and `BOSS_IDS` (append-only) are part of the save contract.

### 5.8 Settings and quality presets

Defaults (`engine/settings.ts:21-35`): quality `high` until the device picker runs; auto resolution on; render scale 1; FOV 62; show FPS off; sensitivity 1; invert Y off; camera shake on; volumes master 0.8 / music 0.55 / SFX 0.8 / ambience 0.7; subtitles on.

Quality presets (`engine/settings.ts:63-80`), all read live:

| Knob | LOW | MEDIUM | HIGH | ULTRA |
|---|---|---|---|---|
| Pixel ratio cap | 1 | 1.25 | 1.5 | 2 |
| Shadows | off | on | on | on |
| Shadow map size | 1024 | 1024 | 2048 | 4096 |
| Shadow radius (m) | 30 | 36 | 44 | 56 |
| Bloom | off | on | on | on |
| MSAA | 0 | 0 (FXAA) | 4 | 4 |
| Post-processing composer | none | yes | yes | yes |
| Grass density | 0.3 | 0.6 | 1.0 | 1.4 |
| Grass radius (m) | 28 | 40 | 52 | 64 |
| Grass tuft cap | 4,860 | 16,440 | 42,200 | 84,280 |
| Foliage density | 0.55 | 0.8 | 1.0 | 1.0 |
| View distance / fog end (m) | 260 | 340 | 420 | 500 |
| Max particles | 600 | 1,200 | 2,500 | 4,000 |
| Water detail | 0 | 1 | 2 | 2 |
| Stars | 1,600 | 3,600 | 5,600 | 8,000 |
| Local lantern lights (pool) | 0 | 3 | 6 | 6 |
| Sky aurora | off | on | on | on |
| Fireflies / pollen / leaves | 60 / 90 / 36 | 120 / 180 / 70 | 200 / 300 / 120 | 280 / 420 / 170 |
| Birds per flock | 5 | 7 | 9 | 11 |
| Boss aura, mob anim rate | aura off, mobs ×1.5 slower | normal | normal | normal |

Device recommendation (`settings.ts:118-129`): touch + mobile UA (or iPad) → Phone (Low); ChromeOS → Chromebook (Low); NVIDIA/GeForce/RTX/GTX/Radeon RX/Pro/Apple M → Gaming PC (High); SwiftShader/llvmpipe/Mali/Adreno/PowerVR/Intel (U)HD → Chromebook (Low); otherwise Laptop (Medium). ULTRA is manual only. Auto resolution scales render resolution between 0.55 and 1 (below 48 fps for 2 s: −0.12; above 58 fps for 6 s: +0.08); it never changes the preset.

> Discrepancy: the owner's earlier brief gave star counts 1,500 / 3,200 / 5,000 / 6,500. The shipped code (`world/env/starfield.ts:22`) uses 1,600 / 3,600 / 5,600 / 8,000. One of them is out of date; ask the owner which is intended.

### 5.9 Asset pipeline

| Asset | Size | Source and licence | Tool |
|---|---|---|---|
| `public/games/starfall/hero.glb` | 1.03 MB; one skinned mesh, 2 primitives/materials (Hero, HeroFace), ~10.9k vertices, ~14.2k triangles, 59 joints, 2 JPEG textures, **no animation clips** | "Low Poly Boy" .blend, credited in `ui/CreditsPanel.tsx:9`; **licence not recorded in `tools/starfall/MODELS.md`** | `tools/starfall/build_hero.py` (Blender) |
| `public/games/starfall/models/*.glb` (11 files) | 2.58 MB | KayKit (legion rogue/warrior/minion/mage, anims, gear), Quaternius and Kenney, all CC0 per `MODELS.md`: iron-titan, vortex-weaver, plasma-overlord, void-stalker, sentry-turret | `tools/starfall/build_enemy_models.mjs` (glTF-Transform) |
| `public/games/starfall/textures/*.webp` (23 files) | 3.95 MB | Poly Haven CC0 scans plus generated textures (`TEXTURES.md`); the comment in `engine/textures.ts:5-8` wrongly says all are generated | `tools/starfall/gen_textures.py` |
| Sound and music | 0 bytes | Synthesised at runtime | — |
| Fonts | — | Nacelle, Inter | — |

All textures are uncompressed WebP decoded to RGBA (~60 MB GPU memory with mipmaps); there is no KTX2/Basis. A missing texture becomes a 1×1 placeholder so the game still runs. Asset URLs are fixed and unversioned.

### 5.10 How to build, preview, test and deploy

Run from the repository root (`/home/user/HI`).

```bash
npm install                      # once
npm run dev                      # Next site, then open http://localhost:3000/games/starfall
npm run lint                     # eslint (clean at 7fbc677)
npx tsc --noEmit                 # 24 errors, all outside the game (Next site)
npm run starfall:build           # node apps/starfall-web/prepare.mjs && vite build --config apps/starfall-web/vite.config.mts
npm run starfall:preview         # vite preview on http://localhost:4173
```

Build output at `7fbc677` (`apps/starfall-web/dist`): Game chunk 1,234.63 kB (404.37 kB gzip), three.js chunk 706.91 kB (179.87 kB gzip), UI/React chunk 426.34 kB (131.19 kB gzip), CSS 95.79 kB (18.80 kB gzip), plus small `save` and `level` chunks; whole `dist` ~9.9 MB including models and textures.

**Testing.** There are no automated tests in the repository. Earlier probe/snapshot harnesses and two-page multiplayer helpers lived in a scratch folder and were lost. Headless testing can use `window.__starfall.dev` (`spawn`, `list`, `find`, `damage`, `clear`, `advance(seconds, step)`) on a software renderer.

**Deploy (manual; the Vercel project link must be re-created).** Previous deploys used the Vercel CLI from a folder holding a copy of `apps/starfall-web/dist` plus `apps/starfall-web/vercel.json`. That folder and its `.vercel` link were lost. A working procedure:

```bash
npm run starfall:build
rm -rf /tmp/starfall-deploy && mkdir /tmp/starfall-deploy
cp -r apps/starfall-web/dist/. /tmp/starfall-deploy/
cp apps/starfall-web/vercel.json /tmp/starfall-deploy/
cd /tmp/starfall-deploy
vercel link --project starfall-isle      # re-link to the existing project (needs the owner's Vercel login)
vercel deploy --prod
curl https://starfall-isle.vercel.app/version.json   # confirm the new build id
```

Players on the title screen reload automatically within 2 minutes when `/version.json` changes. Mid-game they reload at the next return to the title. Maintenance mode is switched by the Supabase row `starfall_status` id 1, a table **not defined** in `supabase/migrations/001_full_schema.sql`; whether it exists in the live project was not checked.

### 5.11 Repository layout

Line counts are for `.ts`, `.tsx` and `.css` files (measured at `7fbc677`). Total: **217 files, 68,340 lines** (the brief estimated ~68,500 in 224 files; the measured figure is used here).

```
components/games/starfall/                 217 files  68,340 lines
├── StarfallGame.tsx                          1          204   React host: boot, Game lifecycle, UI layers, loading gate
├── engine/                                 178       60,148
│   ├── Game.ts, types.ts, events.ts,        10        3,633   Orchestrator, Ctx and interfaces, typed event bus,
│   │   input.ts, save.ts, settings.ts,                         input, saves, settings/presets, HUD store,
│   │   store.ts, collision.ts, textures.ts,                    collision world, texture loader,
│   │   gltf.ts                                                 CSP-safe glTF helpers
│   ├── audio/                                9        2,813   Web Audio engine, mixer, SFX, music, ambience
│   ├── build/                                3        1,092   Block building, instanced chunks, block data
│   ├── fx/                                  10        2,687   Particles, ambient life, birds, PostFX, frame probe
│   ├── gameplay/                            36       11,297
│   │   ├── (Weapons, Enemies, Collectibles,  6        2,906   Island gameplay systems
│   │   │    Checkpoints, Signs, Cutscenes)
│   │   ├── cutscene/                         6          774   Intro, shard, Beacon, boss intro scenes
│   │   ├── enemies/                         13        5,518   Enemy Factory: mobs, projectiles, beams, overlays, BodyMotion
│   │   ├── parts/                            5          901   Shared shapes, materials, billboards, signboards
│   │   └── weapons/                          6        1,198   Weapon data, models, arrows, star shots, stands, swing trails
│   ├── net/                                 19        6,324
│   │   ├── (Network, Room, p2p, protocol,   13        4,262   Rooms, WebRTC, wire formats, avatars, pvp, service watch
│   │   │    RemotePeer, RemotePlayers, …)
│   │   └── modes/                            6        2,062   Game modes: controller, referee, health, markers, arena
│   ├── player/                              23        8,344
│   │   ├── (PlayerController, Animator,      6        4,400   Movement, animation, camera, hero, look, face
│   │   │    CameraRig, Character, …)
│   │   ├── anim/                             9        1,762   Pose, rig/IK, gaits, poses, moves, weapon poses, gestures
│   │   ├── control/                          3          450   Tuning numbers, wall sensing, math
│   │   └── ragdoll/                          5        1,732   Verlet ragdoll, skeleton, posing, get-up
│   ├── world/                               36       11,772
│   │   ├── (Environment, Vegetation,         4        1,478   Island orchestration, heightfield, landmark contract
│   │   │    heightfield, level)
│   │   ├── env/                             12        3,152   Atmosphere, sky, stars, meteors, air patch, lights, terrain, water
│   │   ├── veg/                             10        2,973   Scatter, species, batching, grass, materials
│   │   └── zones/                           10        4,169   Zone builders and ZoneKit
│   └── worlds/                              32       12,186
│       ├── (Worlds, registry, defs, portal, 18        7,099   Map Manager and the six map builders + helpers
│       │    chest, rift, frost, volcanic, sky,
│       │    neon, glitch, isle, lava, sculpt, …)
│       ├── bosses/                          10        3,581   Boss base, ScriptedBoss, six bosses, hazards
│       └── neon/                             4        1,506   Neon glow, materials, weather, canvas textures
└── ui/                                      38        7,988   React HUD, menus, panels, online UI, CSS module, icons

Outside the game folder:
app/games/starfall/page.tsx                 Next route and metadata
app/games/page.tsx                          Unrelated arcade page that shows the Starfall banner
apps/starfall-web/                          Standalone Vite app (index.html, src/, prepare.mjs, vite.config.mts, vercel.json, dist/)
public/games/starfall/                      hero.glb, models/ (11 GLBs), textures/ (23 WebP)
tools/starfall/                             gen_textures.py, build_hero.py, build_enemy_models.mjs, MODELS.md, TEXTURES.md
supabase/migrations/001_full_schema.sql     Site schema (does not include starfall_status)
```

---

## 6. Detailed area sections

The eight sections below were written by separate readers who each studied one area of the code in depth. They are reproduced in full with light editing: heading levels were adjusted, and each "Suspected bugs" item now carries a **verification tag** showing the outcome of an independent, skeptical re-check. Tags read **[Verified — severity, see Bxx]** (confirmed; the Bxx id refers to the Known bugs table in Section 10, and the severity is the verifier's, which may differ from the reader's original rating) or **[Not confirmed on verification]** (the reader's claim was judged not to be a real bug; the reason is summarised in Section 10.3). Some facts (controls, quality presets) repeat material from Sections 4 and 5; they are kept so each area section reads on its own.

### 6.1 Core engine, game loop, input, save, settings and build/deploy

Paths are relative to `components/games/starfall/` unless they start with `app/`, `apps/`, `tools/` or `public/`.

#### Overview

**In plain words.** This is the game's engine room. It starts the game in the browser, shows the loading screen while the island is built, runs the frame loop about 60 times a second, reads the keyboard, mouse, gamepad and touch screen, decides which "phase" the game is in (title menu, playing, paused, cutscene, dialog, victory), saves progress in the browser, applies the graphics/audio settings, and lets the player build with blocks. It also covers how the game is packaged: as a page inside the school Next.js site (`/games/starfall`) and as a standalone static website on Vercel (https://starfall-isle.vercel.app).

**Technically.** `StarfallGame.tsx` is a React 19 client component. It dynamically imports `engine/Game.ts` (so three.js never reaches the server bundle), creates exactly one `Game` per mount, wires two UI stores to it and layers the React HUD and menus over the WebGL canvas. `Game` owns the `THREE.WebGLRenderer`, constructs 21 subsystems into a shared context object `ctx` (`types.ts:24-62`), awaits their `init()` in a fixed, weighted order that drives a real progress bar, then runs `requestAnimationFrame` and calls every system's `update(dt)` in a fixed order. Systems talk through a typed event bus (`events.ts`) or typed references on `ctx`; the React layer only listens to `ui:*` events and a small HUD store, it never polls the engine.

#### Features and mechanics

**1. Boot sequence and loading (working).**
1. `StarfallGame` mounts, locks page scroll (`StarfallGame.tsx:50-59`), imports `Game`, constructs it inside a try/catch (WebGL failure shows "WebGL could not start", `:70-75`), attaches `UiStore` and `NetStore`, sets `window.__starfall`, then calls `game.load()` (`:81`).
2. `Game` constructor (`engine/Game.ts:135-237`): creates the canvas, a `WebGLRenderer` (`antialias:false`, `powerPreference:'high-performance'`, no stencil), ACES filmic tone mapping, exposure 1.0, sRGB output, PCF shadow maps. It reads the GPU's real limits (`MAX_TEXTURE_SIZE`, `MAX_RENDERBUFFER_SIZE`, `MAX_VIEWPORT_DIMS`) into `maxCanvas` so the render resolution can never exceed what the GPU can draw (this is the fix for the earlier PC black-screen). Camera: perspective, FOV from settings (default 62), near 0.1, far 900.
3. `Game.load()` (`Game.ts:241-303`) runs 21 weighted steps (total weight 26.5 including a final shader warm-up step): textures 3, terrain 3, village 3, forest 3, hero 2, controller 1, camera 0.5, shards 1, gloomlings 1, Enemy Factory 1.5, weapons 0.5, checkpoints 0.5, signs 0.5, portals 0.5, blocks 0.5, cutscenes 0.5, particles 1, ambient 0.5, post-processing 1, audio 0.5, network 0.5. Each step gets a `ctx.progress(f, label)` callback that emits `ui:load` with a real fraction; the textures step reports per file and the Enemy Factory polls its model loader every 200 ms (capped wait). Between steps it yields with `setTimeout(0)` so the bar paints. Then it teleports the hero to `SPAWN` (0, 118, yaw π), compiles every shader with `renderer.compileAsync` (to avoid first-frame hitches), emits progress 1 / "Ready", switches to the `title` phase and starts the loop.
4. The loading screen (`ui/LoadingScreen.tsx`) is a CSS/SVG scene (no WebGL) with a progress bar that never runs backwards, a percentage, seven shards that light with progress and 14 rotating tips (every 6 s). After `title` is reached the loading screen stays up while the pause-map image is generated ("Charting the island", `StarfallGame.tsx:120-134,139`), then fades out over 720 ms. The progress is genuine, not faked.
5. A 2.4 s "Made with three.js" splash (`ui/Splash.tsx`) plays over the loading screen; any key/click skips it.
6. First launch only: the title shows "Choose your device" (`ui/DevicePicker.tsx`) before the menu (see Quality below).

**2. Game phases (working).** `GamePhase` = `loading | title | playing | paused | cutscene | dialog | victory` (`events.ts:11-18`). `setPhase` (`Game.ts:877-887`) is the single switch: input is enabled only in `playing` and `dialog` (and not while chat text entry is open), page-key capture is on except in title/loading, gloomlings are frozen outside `playing`, the black-screen watchdog re-arms on `title`/`playing`, and `ui:phase` is emitted.

| Phase | What runs each frame (`Game.ts:1158-1219`) |
|---|---|
| loading | nothing (loop not started) |
| title | zones, weapons, character, network, worlds, collectibles, camera (slow orbit), build, environment, vegetation, fx, ambient, audio; rendered every frame |
| playing / cutscene / dialog | full `simulate()` (`:1120-1156`); play time only counts in `playing` |
| paused / victory | audio, network, build only; redraws every 4th frame as a menu backdrop |

Transitions: title → playing via `newGame()` (clears the story slot, plays the `intro` cutscene), `continueGame()` or `startCreative()`; playing → paused via Esc/P/M/pad Menu/View, losing pointer lock (only if it was held > 300 ms, `:174-182`), or the tab being hidden (`:126-133`); paused → playing via `resume()` (must be called from a click so pointer lock can be re-taken); any → cutscene via `runCutscene()` (`:909-928`), which restores the previous phase unless a newer cutscene superseded it (`cutsceneRun` counter); dialog via `showDialog()` (`:796-808`); beacon cutscene → victory (`:776-794, 960-983`); anything → title via `quitToTitle()` (`:485-497`).

**3. Game rules owned by `Game` (working).** Shards (7, saved immediately, cutscene per shard, `:682-692`), sparks (chain counter resets after 1.4 s, `:694-702`), hearts (+2 HP, `:704-711`), saved gloomling defeats, weapons, map unlocks and boss defeats (saved immediately), checkpoints (full heal and save, `:742-753`), death (water: instant respawn; fall/enemy: ragdoll, then respawn after `net.modes.respawnDelay`, fade 0.45 s out / 0.6 s in, control back 0.3 s later, `:755-774, 941-958`), a safety net that kills the player below `worlds.killY` (island: sea level − 25) or on a non-finite position (`:1155`), the Beacon (needs 7 shards, `:776-794`), victory with best time (story only) and completion count.

**4. Hit-stop / slow motion (working).** `timeWarp(scale, seconds)` (`:828-834`) scales game time (not network or audio) for a real-time window; the strongest (smallest scale) request wins. Callers: weapon hits 0.05× for the hit-stop, star-shot hits 0.05× for 0.06 s, big ragdoll launches 0.4× for 0.35 s, boss defeat 0.25× for 0.6 s. Every `dt` divider in the player, animator, enemy body motion and bosses is guarded against `dt = 0`.

**5. Creative mode (working).** Own save slot. Fresh slot: intro marked seen, every weapon (sword in hand), every portal map unlocked, every boss marked beaten, all gloomlings marked defeated (= enemies off) (`:856-866`); older slots are patched with newer maps/weapons on load (`:370-373`). Build mode switches on automatically and a device-specific toast explains building and flying. Pause-menu toggle for world enemies (`setCreativeEnemies`, `:389-396`) and an enemy spawner (`spawnEnemy`: mob 6 m / boss 9 m ahead, `:402-411`). No damage and flight are implemented in the player controller.

**6. Travel menu API (working).** `getTravelInfo()` / `travelTo(id)` (`:602-646`) list the island plus six portal maps with open/defeated/requirement text and block travel during a game-mode round, a boss fight, a cutscene, a fade or while dying.

**7. Pause-menu map (working).** `getMapImage()` paints a 384×384 shaded height map once (≈440 000 `heightAt` calls, done behind the loading screen) and `getMapInfo()` returns normalised player, shard (with hints), checkpoint, Beacon and portal markers (`:536-599`).

**8. Auto resolution (partial).** `autoQuality()` (`:1091-1117`) measures FPS each second. Two slow seconds in a row (< 48 fps) lower a dynamic render scale by 0.12 (floor 0.55); six fast seconds (> 58 fps) raise it by 0.08 (max 1). Only the render resolution changes; the canvas always fills the window. It never changes the quality preset itself, and it is skipped on title and pause.

**9. Saving (working).** See Architecture → Save format. Progress is written immediately for important events and otherwise at most every 5 s of game time when dirty, plus on pause and quit (`:1148-1152, 1004-1009`).

**10. Block building (working, story and Creative).** `engine/build/*`. 11 block types (`build/blocks.ts:28-40`): Grass, Dirt, Sand, Stone, Brick, Wood planks, Glass, Roof tiles, Lamp, Bounce pad (launches at 14 m/s), Stairs (4 quarter-height steps, rotatable). 1 m grid, reach 8 m from the head, limit 3 000 blocks per player, grid limits x/z ±4000, y −64…400. A ghost preview (amber = OK, red = blocked) sits on the face under the crosshair; you cannot place a block inside your own body; you can only break your own blocks, never the island. Lamps glow; two real point lights (intensity 6, range 11 m, fade between 18 and 28 m) are handed to the nearest lamps every 0.25 s so the light count never changes (no shader recompiles). Rendering: one `InstancedMesh` per block type per 32 m chunk, capacity doubling from 16, so far chunks are frustum-culled (`build/BlockMeshes.ts`). Collision: every cube is one box collider, stairs are 4. Saving: 7 bytes per block (int16 x, y, z, uint8 code = type + 2-bit rotation), base64 in `localStorage`, written 2 s after the last change. Online: edits are batched (one message per 0.25 s, up to 200 blocks each), every new player receives the full list 1.2 s after joining, incoming messages are validated by `parseBlockMsg` (`blocks.ts:136-146`), up to 16 other builders are kept, and everyone else's blocks are dropped when you leave the room.

**11. Standalone site and update notices (working).** The Vite build writes `/version.json` with a per-build id; the game checks it every 2 minutes (`engine/net/service.ts:22-25, 58-62`) and reloads on the title screen when a newer build exists (mid-game it waits for the next return to the title). A Supabase `starfall_status` row can switch on a "maintenance" mode that ends the run (progress saved) and shows a waiting screen (`Game.ts:233-236`).

**12. Dev/test handle (working, always exposed).** `window.__starfall` is the live `Game` in every build (`StarfallGame.tsx:78`). `game.dev` (`Game.ts:417-450`): `kinds()`, `spawn(kind, {distance|x,z, instant, aggressive, seed})`, `list()`, `find(uid)`, `damage(uid, amount)`, `clear()`, and `advance(seconds, step=1/30)` which simulates up to 3 600 fixed steps without rendering (for headless tests on software renderers). Nothing in the UI calls `dev`.

#### Controls

Edge-triggered actions are true for exactly one frame; held states are polled (`input.ts:275-393`). Movement is normalised to length ≤ 1.

**Keyboard and mouse** (`input.ts:52-76`, `ControlsPanel.tsx:23-53`):

| Action | Binding |
|---|---|
| Move | W A S D or arrow keys |
| Look | Mouse with pointer lock (0.0022 rad per pixel × sensitivity 0.2–3); without lock, drag with a button held |
| Jump / double jump / wall kick | Space |
| Sprint | Shift (hold) |
| Dash | Q or right click |
| Dodge-roll | V |
| Slide (at a sprint) | C |
| Attack / hold to draw bow or fire star-tech | F or left click (left click only works while pointer-locked) |
| Weapon slots | 1–8 (keys 1–9, 0 and numpad map to slots 0–9); wheel cycles when more than one weapon is owned |
| Interact | E or Enter (Enter opens chat instead while in an online room) |
| Zoom | + / − (4 units/s) or Alt + wheel (0.6 per notch); plain wheel zooms when the wheel is not cycling |
| Map | M (opens the pause menu on the map tab) |
| Pause | Esc or P |
| Skip cutscene | hold Space or Enter ~0.7 s |
| Ragdoll | R |
| Build mode | B; in build mode left click places, right click/Q breaks, R turns stairs, 1–0 or wheel picks a block |
| Fly (Creative) | Space twice; Space rises, C or Shift sinks, Q flies fast |
| Online only (UI layer) | Enter/T chat, Tab (hold) player list, G cycles emotes |

**Gamepad** (standard mapping, first connected pad, dead zone 0.18; right stick look ≈ 3.3 rad/s horizontal, 2.4 vertical with a squared response curve; `input.ts:315-353`): A jump/skip, B dash (and sink while flying), X attack, Y interact, LB build, RB or RT sprint/fly fast, LT roll, L3 slide, R3 ragdoll (turn stairs in build mode), View map, Menu pause, D-pad ←/→ switch weapon or block, D-pad ↑/↓ zoom. In build mode X places and B breaks.

**Touch** (`input.ts:190-238`, `ui/TouchControls.tsx`): left 45% of the canvas is a floating stick (radius 56 px, 6 px dead zone, pushing past 92% sprints and flies fast); the right side drags the camera (×1.6). On-screen buttons drive `game.setVirtualButton()`: Jump (big), Dash, Attack, Use, Roll (turns into Slide when sprinting on the ground), Build/Done, Pause, Skip; in build mode Dash/Attack/Use become Break/Place/Turn. Touch is detected with `(pointer: coarse)`; `?touch=1` forces the touch UI.

There is no key remapping. The only control settings are look sensitivity and invert Y.

#### Architecture

**Context and contracts.** `Ctx` (`types.ts:24-62`) holds the renderer, scene, camera, bus, HUD store, input, collision world, textures, current `settings` and `quality` profile (replaced wholesale on change, read fresh each frame), the clock (`t` = game time, stops while paused; `real` never stops) and one reference per system. Every system implements `System { init(); update(dt); dispose() }` (`types.ts:65-69`) plus its own interface (`IEnvironment`, `IPlayerController`, `IWorlds`, `INetwork`, `IBuilding`, …). `GameApi` (`types.ts:75-115`) is what systems may call back on the Game (collectShard, playerDied, showDialog, playCutscene, unlockMap, defeatBoss, shake, timeWarp, setTextEntry…). These interfaces are the contracts other areas rely on.

**Update order** (`Game.ts:1120-1156`): clock → zones (moving platforms) → player → weapons → character → network → gloomlings → Enemy Factory → worlds → collectibles → checkpoints → signs → cutscenes → camera rig → build → environment (shadow focus first) → vegetation → particles → ambient → audio → spark chain timer → HUD (10 Hz) → save flush → fall safety net. Then `post.render(dt)` (`:1212-1213`). Moving colliders must move before the player (contract in `collision.ts:9-10`). Real-time timers (`after()`) run before input.

**Frame timing.** `realDt` is clamped to 0…0.1 s; `frameDt` = min(1/20, realDt); `dt` = `frameDt × warpScale` during a hit-stop. Any exception inside a frame logs, emits `ui:error` and cancels the loop for good (`:1214-1218`); the UI then shows "Something went wrong … Reload".

**Event bus** (`events.ts:69-199`, class at `:208-233`). Synchronous, typed, each handler wrapped in try/catch. Groups: `ui:*` (load, phase, toast, dialog, subtitle, letterbox, prompt, objective, fade, flash, shardBanner, victory, error), `player:*` (footstep, jump, land, dash, attack, hurt, died, respawn, splash, bounce, wade, flop, roll, slide, slideEnd, wallRun, wallRunEnd), world/gameplay (collect:*, enemy:*, checkpoint, beacon:activate, cutscene:start/end, audio:music), worlds/bosses (portal:enter, world:travel, boss:roar/slam/impact/telegraph/defeat/phase), Enemy Factory (enemy:spawn, enemy:cue, chest:open), building (block:place, block:break), weapons (weapon:pickup/equip/swing/slam/draw/fire/blast, arrow:stick), multiplayer (net:status, net:room, net:chat, net:peer, net:blocks, net:action, net:maintenance) and game modes (mode:view, mode:cue). Payload vectors must be copies (`v3()`).

**Stores for React.** `HudStore` (`store.ts`) is a tiny external store for `useSyncExternalStore`; `set()` shallow-merges and notifies only on change. The engine writes it at 10 Hz (`Game.ts:1053-1089`) plus on events. `ui/uiStore.ts` subscribes to the bus once at attach so no event is lost between component mounts and owns toast/objective/banner expiry (toasts 3.4 s, max 3; objective 6 s; shard banner 4.3 s).

**Input** (`input.ts`). One class, all listeners registered through a cleanup list (`:129-133`). Keyboard events are ignored when the target is a text field; page-scroll keys are swallowed during play. `buildMode` re-routes attack→place, dash→remove, ragdoll→rotate (`:376-389`). `reset()` clears everything (used on resume/dialog close/text entry). `pause` and `map` edges are reported even while input is disabled, so the pause key works in any state that listens to it.

**Collision** (`collision.ts`). Analytic terrain (`heightAt`, `normalAt`, `surfaceAt`, `waterLevelAt` from `world/heightfield.ts`) plus yaw-rotated boxes and vertical cylinders in a 16 m uniform grid (`CELL = 16`); dynamic colliders are kept in a separate list and moved with `move()` which records velocity so platforms carry the player. API: `addBox`, `addCylinder`, `move`, `remove`, `query` (returns a shared scratch array), `groundAt` (highest support ≤ feet + 0.45 m step), `pushOut` (two iterations, ignores steppable tops), `ceilingAt`, `raycast` (slab test for boxes, quadratic for cylinders, then terrain marched at 0.6 m and refined by 6 bisections). Allocation-free in hot paths.

**Textures and models.** `TextureLib` (`textures.ts`) preloads 23 WebP files in parallel; a missing file becomes a 1×1 neutral placeholder, so the game still runs. Normal/noise maps are linear, albedo sRGB, anisotropy up to 8, repeat clones share the GPU image. `gltf.ts` provides `loadBytes()` (errors returned, not thrown) and a GLTFLoader plugin that decodes embedded images through `<img>` because the Next site's CSP forbids `fetch()` of `blob:` URLs (`next.config.ts:35`).

**Save format** (`save.ts`). All in `localStorage`:

| Key | Content |
|---|---|
| `starfall:save:v1` | story `SaveGame` |
| `starfall:save:creative:v1` | Creative `SaveGame` |
| `starfall:blocks:v1`, `starfall:blocks:creative:v1` | base64 block list per slot |
| `starfall:profile:v1` | `Profile`: settings, bestTime, completions, deviceSetup |
| `starfall:net:profile` | online name and shirt colour (net area) |
| `starfall:gpu-safe:v1` | post-effects fallback level per GPU (PostFX) |

`SaveGame` v1 (`save.ts:14-37`): `version:1, mode, shards: boolean[7], sparks: number[], hearts: number[], enemies: number[], checkpoint, checkpoints[], playTime, deaths, introSeen, completed, weapons[], weapon, maps[], bosses[]`. `loadSave` rejects any other version, pads/trims shards to 7 and filters weapons, maps and bosses against known ids; other fields are trusted (`:94-114`). There is no migration code: bumping the version erases everyone's progress. `loadProfile` merges stored settings over defaults without validation (`:148-159`); a profile saved before the device screen existed counts as already set up.

**Lifecycle / dispose.** `Game.dispose()` (`:648-674`) cancels the loop, disconnects the resize observer, disposes systems in reverse order (each in try/catch), destroys input, disposes textures and every geometry/material in the scene, disposes the renderer and forces context loss, clears the bus and removes the canvas. React's cleanup (`StarfallGame.tsx:89-97`) calls it; StrictMode double-mount is handled by the `cancelled` flag.

**Build and deploy.**
- Next site: `app/games/starfall/page.tsx` (server component with metadata "Starfall Isle — Alhekma Arcade") renders `<StarfallGame/>`, which covers the site with a `fixed inset-0 z-[60]` layer. The arcade page `app/games/page.tsx` shows `StarfallFeaturedBanner` on its HTML5 tab.
- Standalone: `npm run starfall:build` = `node apps/starfall-web/prepare.mjs` (copies `public/games/starfall` and `public/fonts` into `apps/starfall-web/public`, both git-ignored) then `vite build --config apps/starfall-web/vite.config.mts`. Vite aliases `next/link` to a plain-anchor shim (`src/link-shim.tsx`, `/games…` links go to `/`) and `@/` to the repo root, defines `NEXT_PUBLIC_STARFALL_STANDALONE=1` and the build id, splits three.js into its own chunk and emits `version.json`. `vercel.json` sets `no-store` on `/version.json`, 1-year immutable caching on `/assets/*` and 1 day + 7 days stale-while-revalidate on `/games/starfall/*`. Deploys were done with the Vercel CLI from a copy of `dist/` plus `vercel.json`; the local deploy folder and its `.vercel` link were lost, so the next deploy must re-link the project "starfall-isle".
- Current local `apps/starfall-web/dist` has build id `mx6j3yc0` (built 2 Dec 2026 19:38 UTC); the live site serves `mwuvhhgh` (24 Nov 2026 15:51 UTC). Both were built from commit `7fbc677`, so their code is identical; only the build id differs (a new id is stamped on every build). Nothing is waiting to be deployed. Bundle sizes (uncompressed): Game chunk 1.23 MB, three 0.71 MB, UI/React 0.43 MB, CSS 96 KB. Runtime assets: hero.glb 1.03 MB, 11 enemy GLBs 2.58 MB, 23 textures 3.95 MB.
- No automated tests exist in the repository (the probe/snapshot harness and two-page multiplayer helpers were lost with the scratchpad).

#### Files

| Path | Lines | Purpose |
|---|---|---|
| `StarfallGame.tsx` | 204 | React host: dynamic import, one Game per mount, UI layers, loading gate, runtime-error bar, `window.__starfall` |
| `engine/Game.ts` | 1220 | Orchestrator: renderer, load steps, phases, rules, saving, travel API, auto resolution, frame loop, dev handle |
| `engine/types.ts` | 740 | `Ctx`, `System`, `GameApi` and every subsystem interface (the cross-module contract) |
| `engine/events.ts` | 238 | Phase/ID types and the typed `EventBus` with the full event map |
| `engine/input.ts` | 410 | Keyboard, mouse/pointer lock, gamepad and touch into one per-frame `InputState` |
| `engine/save.ts` | 163 | Save slots, block storage, profile; load-time sanitising |
| `engine/settings.ts` | 129 | Settings defaults, LOW/MEDIUM/HIGH/ULTRA profiles, device detection |
| `engine/store.ts` | 110 | `HudStore` and HUD state shape |
| `engine/collision.ts` | 476 | Terrain + box/cylinder collision world, grid, raycast |
| `engine/textures.ts` | 115 | Texture list and loader with placeholders |
| `engine/gltf.ts` | 32 | CSP-safe glTF helpers |
| `engine/build/blocks.ts` | 146 | Block definitions, limits, grid keys, save and network encodings, validation |
| `engine/build/Building.ts` | 577 | Build mode, aiming ghost, place/break, colliders, lamps, save, room sync |
| `engine/build/BlockMeshes.ts` | 369 | Chunked instanced rendering, block materials painted on canvases, stair geometry |
| `app/games/starfall/page.tsx` | 11 | Next route and metadata |
| `app/games/page.tsx` | 372 | Unrelated arcade page (external HTML5 links, NES emulator, Flash/Ruffle, proxy) that hosts the Starfall banner |
| `apps/starfall-web/index.html` | 23 | Standalone HTML shell (meta, favicon, hero.glb preload, Google Fonts Inter) |
| `apps/starfall-web/src/main.tsx` | 10 | Standalone React root (StrictMode) |
| `apps/starfall-web/src/link-shim.tsx` | 21 | `next/link` stand-in |
| `apps/starfall-web/src/styles.css` | 51 | Tailwind entry and fonts for standalone |
| `apps/starfall-web/prepare.mjs` | 20 | Copies game assets and fonts into the standalone public folder |
| `apps/starfall-web/vite.config.mts` | 52 | Vite config, aliases, build id, version.json |
| `apps/starfall-web/vercel.json` | 17 | Cache headers |
| `apps/starfall-web/favicon.svg` | 1 | Amber star icon |
| `tools/starfall/gen_textures.py` | 1099 | Procedural, seamless texture generator (numpy + Pillow) |
| `tools/starfall/build_hero.py` | 598 | Blender script turning the "Low Poly Boy" .blend into `hero.glb` |
| `tools/starfall/build_enemy_models.mjs` | 187 | glTF-Transform pipeline for the enemy GLBs |
| `tools/starfall/MODELS.md` | 12 | Enemy model sources and CC0 licences |
| `tools/starfall/TEXTURES.md` | 22 | Texture sources (Poly Haven CC0 scans + generated) |
| `public/games/starfall/hero.glb` | 1.03 MB | Hero model |
| `public/games/starfall/models/*.glb` | 11 files, 2.58 MB | legion-rogue/warrior/minion/mage/anims/gear (KayKit), iron-titan, vortex-weaver, plasma-overlord, void-stalker, sentry-turret |
| `public/games/starfall/textures/*.webp` | 23 files, 3.95 MB | grass, sand, dirt, rock (albedo+normal), planks, stone, bark, roof (albedo+normal), plaster, cloth, leaves, water_normal, noise, clouds, glow |

#### Graphics / performance notes

**Quality presets** (`settings.ts:63-80`) and who reads each value:

| Knob | LOW | MEDIUM | HIGH | ULTRA | Read by |
|---|---|---|---|---|---|
| pixelRatio cap | 1 | 1.25 | 1.5 | 2 | `Game.resize` |
| shadows | off | on | on | on | renderer, sun, Vegetation, mobs, bosses, hero blob |
| shadowMapSize | 1024 | 1024 | 2048 | 4096 | Environment |
| shadowRadius (m) | 30 | 36 | 44 | 56 | Environment, Vegetation |
| bloom | off | on | on | on | PostFX |
| msaa | 0 | 0 | 4 | 4 | PostFX (FXAA when 0) |
| grassDensity | 0.3 | 0.6 | 1.0 | 1.4 | grass, Vegetation |
| grassRadius (m) | 28 | 40 | 52 | 64 | grass |
| foliageDensity | 0.55 | 0.8 | 1.0 | 1.0 | Vegetation |
| viewDistance (m, fog end) | 260 | 340 | 420 | 500 | Environment, Enemies |
| particles (max) | 600 | 1200 | 2500 | 4000 | Particles, map effects, StarShots, falls mist |
| waterDetail | 0 | 1 | 2 | 2 | water shader define |

Also keyed on the level: star field 1 600 / 3 600 / 5 600 / 8 000 stars (`world/env/starfield.ts:22`), Ambient, map-specific counts, boss auras off on low, mob animation rate reduced on low. On LOW the post-processing composer is dropped entirely. Every consumer re-reads the profile live, so changing quality mid-game works without reloading.

**Device detection.** Before the device screen, `detectQuality()` (`settings.ts:83-91`) picks: mobile touch → medium with ≥ 6 GB RAM else low; desktop with ≤ 4 cores or ≤ 4 GB → medium; otherwise high. The device screen's recommendation (`settings.ts:118-129`): touch + mobile UA (or touch "Macintosh" = iPad) → Phone (low); ChromeOS → Chromebook (low); GPU name matching NVIDIA/GeForce/RTX/GTX/Radeon RX/Pro/Apple M → Gaming PC (high); SwiftShader/llvmpipe/Mali/Adreno/PowerVR/Intel (U)HD Graphics → Chromebook (low); anything else → Laptop (medium). ULTRA is only reachable by hand in Settings.

**Other settings** (`settings.ts:21-35`, UI in `ui/SettingsPanel.tsx`): auto resolution (on), render scale 0.5–1 (1), FOV 50–90 (62), show FPS (off), look sensitivity 0.2–3 (1), invert Y (off), camera shake (on), master 0.8 / music 0.55 / SFX 0.8 / ambience 0.7, subtitles (on). All are wired to real consumers; "Restore defaults" keeps the current quality.

**Costs to know.** Renderer is created without MSAA on the canvas (MSAA lives on the post target). Shadow-map on/off toggles cause shader recompiles (expected on a quality change). All 23 textures are uncompressed WebP decoded to RGBA (roughly 60 MB of GPU memory with mipmaps); no KTX2/Basis. Per-frame allocation in the loop is limited to the 10 Hz HUD snapshot (new marker array and objects) and the timer filter when timers exist. Blocks are instanced per type per 32 m chunk; each placed block costs one or four static colliders in 16 m cells, which is coarse for 1 m blocks (see bug 3).

#### Unfinished or missing

- **Automatic quality is only a resolution scaler.** The owner asked for automatic quality, LOD, culling and a pooling audit; there is no preset step-down, no LOD and no per-system budget based on frame time.
- **Loading screen redesign** was requested; the current one already has real progress, percentage and rotating tips, but asset loads (textures, hero) have no timeout and no retry.
- **No save migration path** and no cloud save; saves are per browser. No way to reset the Creative world or clear all blocks (only one-by-one breaking, up to 3 000).
- **No key remapping**, no controller remap, no separate touch sensitivity.
- `profile.completions` is stored but never shown.
- No automated tests or CI checks for the game; the earlier test harness was lost.
- Build mode has no exclusion zones (portals, checkpoints, shards, arenas) and is not disabled in game-mode rounds (bug 1).
- The "maps in online play" work (party travel, map picker, every mode on every map) and the village/props rework were lost and must be rebuilt; neither touches this area's code today except that `travelTo()`/`getTravelInfo()` are the hooks a party-travel feature would call.
- Deploy pipeline is manual (Vercel CLI from a copied folder); the `.vercel` link was lost. The live build (`mwuvhhgh`) matches the current commit, so nothing is waiting to be deployed.
- Licence of the hero source ("Low Poly Boy") is credited in `ui/CreditsPanel.tsx:9` but not recorded in `tools/starfall/MODELS.md`. `textures.ts:5-8` says all textures come from `gen_textures.py`, while `TEXTURES.md` says most are Poly Haven scans.

#### Suspected bugs

> Verification tags were added by the report editor after an independent re-check. Severity in the tag is the verified one; the reader's own rating is left in the text.

1. **[Verified — medium, see B04]** `engine/build/Building.ts:249-258` — Build mode is never disabled during online game-mode rounds or boss fights. The only gates are `phase === 'playing'` and `!worlds.travelling`; nothing checks `ctx.net.modes.active` or `ctx.worlds.fighting` (no other file calls `build.setActive`). Scenario: in Infection or Hide and Seek a player presses B and walls themselves in with 1 m blocks, which replicate and collide for everyone; in a Race they block the course; in a boss arena they pillar up out of the boss's reach. — medium — confirmed.
2. **[Verified — medium, see B11]** `engine/Game.ts:1099-1116` — Auto resolution assumes 60 Hz. On a device whose frame rate is capped at 30 fps (Chrome's Energy Saver on battery, common on school Chromebooks, or a 30/40/45 Hz display mode) FPS never exceeds 48, so `dynScale` drops to 0.55 within ~10 s and stays there: the picture becomes blurry for no performance gain. — medium — likely.
3. **[Verified — low, see B17]** `engine/collision.ts:167-178` (with `CELL = 16`, `:112`) — `remove()` of a static collider scans every list of every grid cell with `indexOf`, so removing N blocks costs O(N × all static entries). Blocks are mass-removed on `dropRemote` (leaving a room), on `syncWithSave` (title → Continue/New Game with many blocks) and on dispose. Scenario: you leave a room where 16 others each built the 3 000-block maximum (48 000 colliders) → tens of millions to billions of comparisons, a multi-second freeze; incoming block messages are not rate-limited, so a hostile peer can drive this. The coarse 16 m cell also means a dense build puts thousands of colliders into the few cells around the player, which `groundAt`/`pushOut`/`raycast` loop over many times per frame. — medium — likely.
4. **[Verified — low, see B14]** `engine/Game.ts:648-674` — `dispose()` does not call `flushSave()`, and `Building.dispose()` does not flush blocks. Unsaved sparks, hearts, defeated gloomlings, play time (up to 5 s) and block edits (up to 2 s) are lost when the page is left by client-side navigation in the Next site (browser Back) — visibilitychange does not fire there — or when the tab is closed during a cutscene or dialog (`onVisibility` only pauses, and therefore only flushes, from `playing`, `:126-129`). — low — confirmed.
5. **[Verified — low, see B15]** Only the gamepad and F-key part was confirmed; a mouse click is intercepted by the dialog box. `engine/Game.ts:1048-1050` with `ui/DialogBox.tsx:16,60-80` — DialogBox intercepts Space/Enter/E so the first press finishes the typewriter line, but a mouse click (pointer lock is still held during dialogs, so it becomes an `attack` edge) and gamepad A/X/Y go straight to `advanceDialog()`. Scenario: a player clicking to finish the text skips to the next page without having read the line. — low — confirmed.
6. **[Verified — low, see B16]** `engine/Game.ts:974-982` with `:391, 863` — In Creative the enemy switch is implemented by marking every gloomling as defeated in `save.enemies`, and victory reports `enemies: this.save.enemies.length`. Lighting the Beacon in Creative shows "Gloomlings defeated: <all of them>" although none were fought. — low — confirmed.
7. **[Not confirmed on verification — see Section 10.3]** `engine/save.ts:148-151` → `engine/Game.ts:194` — Stored settings are spread over defaults without validation. A profile with an unknown `quality` value (hand-edited storage, or a future rename of a level) makes `QUALITY[settings.quality]` undefined and the constructor/first system that reads `ctx.quality.*` throws, so the game never boots (shown as "WebGL could not start" because of the catch in `StarfallGame.tsx:72-74`). — low — possible.
8. **[Not confirmed on verification — see Section 10.3]** `engine/textures.ts:53-76` and `engine/gltf.ts:11-18` — Texture and hero downloads have no timeout. On a school network that stalls a request without failing it, `Promise.all` never resolves and the loading bar stays at "Loading textures" indefinitely (only the Enemy Factory has a cap). — low — possible.
9. **[Verified — low, see B18]** `apps/starfall-web/vercel.json:12-15` — Game assets have fixed (unhashed) names but are cached 1 day plus 7 days stale-while-revalidate. After a deploy that changes `hero.glb`, an enemy model or a texture, returning players can run new code (hashed, fresh) against old assets, e.g. face-atlas offsets in `player/Face.ts` against an old hero texture. — low — possible.
10. **[Not confirmed on verification — see Section 10.3]** `engine/input.ts:326-330` — Any stick value past the 0.18 dead zone switches `device` to `'pad'` and overrides keyboard movement. A connected gamepad with a drifting stick makes the hero creep and flips HUD prompts to gamepad glyphs while the player uses the keyboard. — low — possible.

#### Weaknesses and improvement ideas

1. **Gate build mode by context** (fixes bug 1): disable it while `net.modes.active`, while `worlds.fighting`, during travel and cutscenes; add no-build radii around portals, checkpoints, shards, the Beacon and arenas; rate-limit incoming `net:blocks` per peer.
2. **Real automatic quality.** Measure frame time against the display's own refresh rate (estimate from the median rAF interval), and step the whole preset (ULTRA→HIGH→MEDIUM→LOW) after the resolution floor is reached, with hysteresis; never lower resolution when the browser is simply capping frame rate (fixes bug 2). Add LOD for vegetation/props and per-map draw-call budgets.
3. **Collision grid for blocks.** Keep block colliders in their own hash keyed by `cellKey` (O(1) add/remove, exact 1 m lookup), or store each collider's cell keys so `remove()` only touches those lists; consider a smaller cell for statics (fixes bug 3).
4. **Save robustness.** Flush on `dispose()` and on `pagehide` regardless of phase (bug 4); validate every field of `SaveGame` and `Settings` against types and ranges (bug 7); add a version-migration table instead of discarding non-v1 saves; add "Reset Creative world" and "Clear my blocks" buttons; optionally export/import a save string.
5. **Loading resilience.** Timeouts and one retry for textures and the hero, with a clear message and a Retry button; a timeout fallback to placeholders so the game still starts (bug 8). Compress textures (KTX2/Basis) and consider 512² terrain textures on LOW to cut download and GPU memory for Chromebooks.
6. **Fail softer in the loop.** Today one exception in any system stops the game forever (`Game.ts:1214-1218`). Count errors per system and skip/disable a failing optional system (ambient, particles, a map effect) instead of stopping everything; keep the network heartbeat alive so online players do not vanish.
7. **Hide the dev handle in production.** `window.__starfall` and `game.dev` are always exposed; gate them behind a development flag or a URL parameter so online players cannot spawn or damage things from the console.
8. **Cache-busting for assets** (bug 9): put the build id in asset URLs (`hero.glb?v=<build>`) or let Vite hash them, then allow long caching.
9. **Input polish.** Key/button remapping; a stick-drift guard (bug 10); make clicks in dialogs finish the line first (bug 5); map NumpadEnter to interact like the dialog does; let left click attack without pointer lock when lock is denied.
10. **Deployment hygiene.** Add a scripted deploy (`vercel deploy --prebuilt` from `apps/starfall-web`) with `vercel.json` inside the build output, record the project link in the repo docs, and add a small smoke test (boot to title, start, travel, quit) to run before every deploy. Re-create the lost probe and two-page multiplayer helpers as committed scripts so they cannot be lost again.
11. **Documentation fixes.** Record the hero model's source and licence in `MODELS.md`; correct the comment in `textures.ts` about where textures come from.
12. **School context.** `app/games/page.tsx` (the arcade that hosts the Starfall banner) also links external games through a `/proxy` route, opens `about:blank` popups, and lists commercial NES ROM titles with an emulator loaded from a CDN (`cdn.emulatorjs.org`, unpinned `unpkg.com/@ruffle-rs/ruffle`). If the game is shown at school, link people straight to the standalone site rather than this page.

---

### 6.2 Player character: movement, camera and animation

All paths in this section are relative to `components/games/starfall/engine/` unless they start with `components/` or `public/`.

#### Overview

**In plain words.** You play a small cartoon boy (striped tee, shorts, sneakers, a painted face that smiles, winces and blinks) seen from a third-person camera behind him. He walks, runs and sprints. He can jump and double-jump (the double jump is a somersault), dash, spin-attack with his fists, dodge-roll, slide out of a sprint, and run along walls. He also wades through shallow water and can ride moving platforms and bounce pads. In Creative mode he can fly. Press R and he flops into a physics ragdoll and then gets back up by himself. A very hard landing or death also turns him into a ragdoll. There are **no** stamina, climbing, swimming or gliding systems. Deep water (more than 1.25 m above his feet) drowns him at once. There are no animation clips: every pose is built by code, frame by frame.

**Technically.** The area has three main runtime classes. The *Game* creates them in this order: `ctx.character`, then `ctx.player`, then `ctx.cameraRig` (`Game.ts:205-207`).
- `player/PlayerController.ts` is a kinematic capsule (radius 0.35 m, height 1.6 m, feet at `position`). It moves in sub-steps against the analytic collision world (`collision.ts`: island heightfield plus boxes and cylinders). It owns every move, health, damage, water and ragdoll hand-off. Each frame it fills a `MotionState` (`types.ts:188-216`) for the animator.
- `player/Character.ts` loads `/games/starfall/hero.glb`, places it on the capsule and drives it with the procedural `Animator`. It also owns the face (`Face.ts`), the blob shadow, hand grips, the look-at chooser (`LookDirector.ts`) and the ragdoll (`ragdoll/HeroRagdoll.ts`).
- `player/CameraRig.ts` is the orbit camera. It has three modes: `follow` for gameplay, `title` (a slow cinematic orbit behind the menus) and `scripted` (cutscenes drive the camera).

Frame order in `Game.simulate` (`Game.ts:1119-1138`): `player.update` → `weapons.update` → `character.setMotion(player.motion)` → `character.update` → net, enemies, worlds … → `cameraRig.update`. Game time per frame is capped at 1/20 s (`Game.ts:1171`), so below 20 fps the whole game runs in slow motion rather than taking bigger steps.

#### Features and mechanics

All numbers come from `player/control/tuning.ts` (MOVE / CAM / ROLL / SLIDE / WALLRUN) unless another file is cited.

**Ground locomotion: working.** Speeds are walk 2.2, run 5.6 and sprint 8.6 m/s (`tuning.ts:12-14`). The stick is camera-relative (`PlayerController.ts:489-523`). Below half tilt the hero walks, scaled by tilt. From 0.5 to 0.9 tilt he blends from walk to run. Holding sprint (or a gamepad stick held past 0.94 tilt for 0.45 s, `tuning.ts:18-19`) blends run into sprint. Acceleration is 40 m/s², braking 45, reversing 90, and sideways grip 60 (`steer`, `PlayerController.ts:956-1020`), so turns are tight and there is no ice-skating. On `ice` surfaces every rate is multiplied by 0.12 (the frost map). Walking uphill costs up to 30 % speed. Wading (water deeper than 0.25 m) multiplies speed by 0.6. Spinning multiplies it by 0.4. The weapon system can scale speed too (`weapons.moveScale`, for example the Juggernaut handicap). A keyboard always gives full tilt, so **keyboard players can only run or sprint, never walk**.

**Facing.** The facing turns smoothly toward the move direction: an exponential approach at 16/s, capped at 20 rad/s, and 55 % of that in the air (`face`, `PlayerController.ts:1419-1438`). An aiming weapon (`weapons.aimYaw`) overrides it. Dash, roll and wall-run face their own direction.

**Jump: working.** Take-off speed is 9.2 m/s. Gravity is 27 m/s² going up and 38 m/s² coming down. Peak height is about 1.57 m, plus a little "apex hang": gravity drops to 70 % while |vy| < 1.2 and jump is held. Releasing jump early multiplies rising speed by 0.45, so short presses give lower jumps. Coyote time is 0.12 s (you can still jump just after walking off a ledge) and jump buffering is 0.13 s (an early press is remembered). Terminal speed is 32 m/s. Integration is trapezoidal (`gravity`, `PlayerController.ts:1047-1074`), so the arc is the same at 30, 60 or 144 fps. Jumping off a moving platform keeps the platform's velocity and lift (`jump`, `:599-603`).

**Double jump: working.** It gives 8.6 m/s upward and lets you redirect toward the stick while keeping your speed (`:589-597`). If the ground is about to arrive, the press is kept for a proper ground jump instead of wasting the double (`nearLanding`, `:573-579`). It is animated as a full forward somersault (`Animator.ts` `FLIP_TIME` 0.46 s).

**Dash: working.** Q, right mouse button, pad B or the touch "Dash" button. It moves at 17 m/s for 0.2 s (about 3.4 m), with a cooldown of 0.75 s after the dash ends. You get one air dash per airtime. In the air, gravity drops to 15 %. Exit speed is 7 m/s (3.5 with no input). Cancelling a dash with a jump gives 9.4 m/s horizontally. A dash adds a +6° FOV kick. **The hero cannot be hurt during a dash** (`hurt`, `:276` checks `dashT > 0`). However, the public `invulnerable` getter (`:182-184`) does not include dashing, so enemy code checks `state === 'dash'` separately (`gameplay/enemies/Mob.ts:407`, `worlds/bosses/ScriptedBoss.ts:389`).

**Spin attack (fists): working.** F, left mouse button, pad X or the touch button. It is used only when no weapon is armed; otherwise the Weapons system owns the button (`:429`). The spin lasts 0.45 s with a 0.35 s cooldown. The first spin in each airtime gives a 3 m/s hop. Enemies take damage while `attacking` is true, within about 1.9 m (`gameplay/Enemies.ts:469`, `Mob.ts:642`). Visually, the whole body turns 360° with keyed backfist poses (`anim/poses.ts:181` SPIN).

**Dodge-roll: working.** V, pad LT or the touch "Roll" button. It works on the ground only and not in water deeper than 0.25 m. It lasts 0.56 s and eases from 8.4 to 4.6 m/s (about 3.6 m). The hero cannot be hurt from 0.08 to 0.38 s into the roll. Capsule height drops to 0.85 m, so chest-high shots pass over. A jump is accepted from 0.42 s and cuts the recovery short. Cooldown is 0.4 s (`ROLL`, `tuning.ts:213-229`; `tryRoll` and `endRoll`, `:723-747`). `ROLL.exitIdle` (3 m/s) is defined but never used.

**Sprint slide: working.** C, pad L3, or the touch Roll button when grounded at slide speed (`ui/TouchControls.tsx:67`). It needs at least 6.4 m/s (a sprint) and adds 1.2 m/s, up to 9.8. Flat-ground friction is 4.2 m/s², with an extra 9 when pulling back. Downhill pull is 24 × the slope term, and top speed is 13 m/s. Steering turns the slide at 1.25 rad/s. The slide ends below 3.2 m/s (never before 0.3 s), when airborne or in water, or when the low button is pressed again after 0.2 s. A press in the air is remembered for 0.18 s and slides on touchdown. Jumping out gives a long, low leap: 7.4 m/s up and ×1.3 horizontal speed, clamped to 12–14 m/s (`slideAlong`, `:781-803`; `jump`, `:604-610`). Body height is 0.85 m. Camera cues: +3° FOV and the view sinks 0.3 m.

**Wall-run: working (not play-tested on every map).** You catch a wall by jumping into it at a glancing angle (`tryWallRun`, `:806-830`). Conditions:
- airborne for at least 0.06 s;
- horizontal speed at least 5 m/s;
- not falling faster than 9 m/s;
- a wall within capsule radius + 0.3 m;
- a glancing approach (sine of the approach angle ≤ 0.8);
- the feet at least 0.35 m above walkable ground.

`control/wall.ts` decides what counts as a wall. It casts two horizontal "feelers" (shin 0.4 m and shoulder 1.3 m) and a third one 0.7 m further along, to make sure the wall continues. A wall is a static box, a cylinder of radius ≥ 2 m, or terrain steeper than 58° (normal.y ≤ 0.53). Moving colliders, enemies, posts and trunks are rejected (`wall.ts:68-92`).

On the wall the hero runs at 7.2–9.5 m/s on a gentle arc (start rise 2.6 m/s, wall gravity 5.2) for at most 1.2 s. Pushing the stick away for 0.16 s lets go. Jump kicks off: 6.2 m/s outward, 75 % of the run speed along the wall, and 8.4 m/s up (`wallJump`, `:874-886`). Each wall can be used once per airtime (up to 4 remembered), with a 0.25 s cooldown. Camera cues: +4° FOV and a 0.075 rad roll away from the wall (the roll only appears when camera shake is on). Footstep events fire on the wall too.

**Steep-slope sliding: working.** Ground steeper than normal.y 0.68 (about 47°) cannot be walked up. The uphill part of each step is removed (`subStep`, `:1115-1133`). Standing on such ground for 0.25 s, or walking down onto it, starts an involuntary slide (accel 16, max 11 m/s, exit only once normal.y ≥ 0.72).

**Platforms, bounce pads, wind: working.** The capsule rides the real displacement and yaw of a dynamic collider (`carry`, `:1242-1270`). A collider with `bounce > 0` launches the hero and re-arms all air moves (`land` and `bounce`, `:1173-1176`, `:673-685`). `drift(x, z)` is an external push applied to position but not velocity, used by wind, the VortexWeaver pull and volcanic throws (`:357-361`, `:477-486`). `launch(vy)` is used by stomps and fans.

**Water: working; no swimming.** A splash event fires at 0.2 m depth and wading starts at 0.25 m. The wading value fed to the animator saturates at 1.1 m. At **1.25 m depth the hero dies** (`water`, `:1378-1416`) and respawns at once with a fade (`Game.ts:765-768`), counting as a death in the save. Water also drags horizontal speed (×e^-3t) and caps the fall speed at 2.5 m/s.

**Map bounds: working.** A soft invisible circular wall sits around `ctx.worlds.bounds`: the island uses `PLAY_RADIUS` 168 m (`world/heightfield.ts:146`), and each portal map uses its own radius. Outward velocity fades over the last 4 m and position is clamped at the edge (`keepInBounds`, `:1273-1294`). Falling below `worlds.killY` (sea level − 25 on the island, map-specific elsewhere) is caught by `Game.ts:1155`, which calls `playerDied('fall')`.

**Creative flight: working.** In Creative mode only, two jump presses within 0.3 s toggle flight (`flyTap`, `:528-544`). Flight speed is 9 m/s (20 with boost: Q, RB/RT, or the touch stick at its edge). Climb is 6 m/s (12 with boost) on jump. Descend is C, Shift, pad B or the touch Dash button. Response rate is 6/s, the ceiling is y = 320, and touching the ground ends flight. Nothing hurts in Creative (`hurt`, `:275`). There is no dedicated flying pose: the animator shows the jump/fall air poses.

**Health, damage, death and respawn: working.**
- Max HP is 5. `hurt(amount, from)` (`:274-318`) cancels moves, knocks the hero back 7 m/s horizontally and 5 m/s up, turns him to face the attacker, takes control away for 0.35 s (`hurtT`) and grants 1.3 s of invulnerability with a blink. It also emits `player:hurt` and shakes the camera.
- A blow while already limp kicks the ragdoll (60 % of the knockback).
- At 0 HP: `dead = true` → `Game.playerDied('enemy')` (`Game.ts:755-773`), which ragdolls the body, disables control and calls `respawn()` after `net.modes.respawnDelay`.
- `respawn()` (`Game.ts:941-958`) fades out, picks a spawn (mode spawn → map spawn → last checkpoint), calls `resetHealth`, `teleport` (which clears `dead` and cancels the ragdoll) and `cameraRig.snapBehind`, then fades in and returns control 0.3 s later.
- `heal()` and `resetHealth()` are used by hearts and checkpoints. Online party modes run their own health (`net/modes/health.ts`) and throw the body with `knock(impulse, true)`.

**Ragdoll: working.** It is triggered three ways:
- the R key (pad R3; no touch button outside build mode): `flop`, a forward shove of 1.8 m/s plus a 2.4 m/s hop;
- a landing harder than 24 m/s (a fall of about 7.5 m): `land`, `:1182-1189`;
- death.

The body is a 20-particle Verlet simulation with fixed 120 Hz sub-steps, 10 solver passes plus 2 settle passes, joint cone limits and hinge knees and elbows, rib-cage shape matching, a waist twist limit, self-collision, terrain plus box and cylinder contact with Coulomb friction, water buoyancy and drag, and bounce pads (`ragdoll/Ragdoll.ts`). It starts from the animated pose and carries the limbs' own motion (capped at 5 m/s). The animated details the particles cannot represent fade out over 0.35 s (`ragdoll/posing.ts`). In the air, random hands and feet get a flailing kick (3.2 m/s) about every 0.11 s.

Impacts of 4 m/s or more emit `player:land`. Impacts above 10 emit `player:flop` (a cartoon "boing"), and impacts above 9 shake the camera. A launch faster than 12 m/s triggers 0.35 s of slow motion (`Character.ts:365`).

Once the body has been calm for 0.6 s while touching something (or after 3.5 s; never before 0.5 s), he gets up. Face-down plays a prone track (push up, crawl, kneel, stand). Face-up plays a supine track (sit, knees in, crouch, stand) and stands 0.5 m toward the feet (`ragdoll/getup.ts`). A "ground guard" lifts limbs that would sweep through the ground during the get-up (`HeroRagdoll.ts:335-372`). The player capsule follows a ground anchor under the pelvis while the body is limp, so the camera follows it. When the get-up starts, the capsule moves to the stand-up spot (`ragdollTick`, `:1324-1356`). A limp body floating in water deeper than 1.25 m drowns after 0.5 s. Cutscenes cancel the ragdoll instantly (`Character.ts:224`). Replicated online through `getRagdollBody` and `net/ragdollSync.ts`.

**Footsteps and feedback events: working.** Stride lengths match the animator: 0.45 m (creeping) → 0.75 (walk) → 1.25 (run) → 1.6 (sprint), shortened up to 25 % when wading. One `player:footstep` fires per stride, carrying the surface and a sprint flag (`footsteps`, `:1456-1481`). Other events: `player:jump` (with `from: 'slide' | 'wall'`), `dash`, `roll`, `slide`, `slideEnd`, `wallRun`, `wallRunEnd`, `attack`, `land`, `bounce`, `splash`, `wade` (every 0.5 s), `hurt` and `flop`. Audio and FX subscribe to these.

**Procedural animation (`Animator.ts`, 1,563 lines): working.** Each frame it builds a `Pose`: 21 joint rotation offsets in "character space" (+X = the hero's left, +Y up, +Z forward), a hips offset, finger curl, IK weight, head-stabilise weight and foot offsets (`anim/Pose.ts`). Layers are applied in this order (`update`, `:486-528`):
1. **Idle:** breathing at 0.24 Hz. Weight shifts between legs every 4.5–10 s on a spring (`weightS`, ω 3.4, ζ 0.55), with hips over the standing foot. Head micro-noise, and a random glance of 22–44° every 5.5–10.5 s of standing still (`buildIdle`, `:733-775`).
2. **Locomotion gait** (`anim/Gait.ts`): WALK, RUN and SPRINT parameter sets (step length, stance share, lift, heel kick, hip drop and bob, lean 3.5°/12°/19°, arm swing 26°/44°/58°, elbow bend, pelvis and chest yaw, foot pitch, fist curl). They are blended by speed, with the style trailing the speed at 7/s so gaits melt into each other. Cadence uses the raw speed so steps stay in sync with the controller's footstep sounds. Overlapping action: the chest, forearms and hands lag the hips and upper arms by fixed phase offsets.
3. **Weight springs** (`anim/math.ts` `Spring`, stepped at 1/120 s so it behaves the same at any frame rate). The torso leans 0.5° per m/s² of acceleration and the arms trail 0.85°/m/s² and swing through. The body banks into turns with a spring that overshoots. Braking hard out of a sprint plays a short skid (`applySkid`).
4. **Air layer** (`buildAir`): push-off → stretch (lead knee chosen from the foot that was down) → tuck over the top → fall (legs bicycling, arms dragged up in long falls) → legs reach for the ground in the last 0.24 s (a probe ahead of the fall). The double jump plays a somersault and bounce pads a starfish pose; air changes are cross-faded over 0.16 s.
5. **Squash and stretch:** a stiff spring (K 480, C 20, stepped at 1/240 s) clamped to 0.84–1.14, kicked by take-offs and landings and applied by the Character with volume kept (`applyStretch`).
6. **Moves** (`anim/moves.ts`): the roll dives and then tumbles once about the tucked ball; the slide sits back on the left hip and lies along the slope, banking into turns; on a wall-run the near arm reaches for the wall and the body leans 0.5 rad off it.
7. **Actions:** dash (superman pose), spin attack, death (drops to the knees). The hurt reaction has two beats: a snap back at 0.04–0.1 s, then a fold forward at about 0.26 s, only with feet on the ground. Landing sinks the hips up to 0.22 m on a spring (ζ 0.5) that overshoots once; harder landings recover more slowly.
8. **Weapons** (`anim/weaponPoses.ts`): a carry pose per weapon kind (sword, hammer, bow, blaster, launcher) blended 78 % over the arm swing. Keyed clips: slash1/2/3 combo, hammer slam, bow draw/release, blaster shot, comet launcher lob. The hips wind up the blow and the feet step into a stance when standing still (attack lunges). One move cross-fades into the next over 0.07 s.
9. **Gestures** (`anim/gestures.ts`): wave, cheer, lookUp, raiseShard, kneel, wakeUp, shrug and point. They are keyframed, can loop and have an outro, and are used by cutscenes. A gesture gives way at once if the player starts moving (`Character.ts:253-254`).
10. **Override:** the ragdoll and get-up pose replace everything above.
11. **Solve** (`solve`, `:1397-1493`): somersault, roll, slide and wall lean pivots. **Foot planting**: each foot is pinned in the world from touch-down to toe-off and may slip at most 0.14 m before being dragged. Standing, the feet stay put and take corrective steps (one at a time, 0.26 s each) after turning or stopping. Platforms and shoves carry the planted feet along. Feet follow ground height and normal through a probe, with ankle tilt limited. A hips-height limiter keeps legs from over-reaching, two-bone leg IK (`anim/Rig.ts` `solveLeg`) uses a knee pole biased 7° outward, and the toes stay flat during heel-up. The head is kept level and turns toward the look target: the waist takes 8 %, the chest 18 %, and the neck and head the rest. The look is limited to ±1.2 rad yaw and fades out for targets behind him.

**LookDirector: working.** About every 0.2 s it picks what the eyes look at, with a 0.7 s stickiness against lesser targets. In priority order: the drawn bow's aim line, the nearest enemy within 10 m, a boss within 45 m, another player in the same map within 7 m, then the interact-prompt subject within 6 m (`LookDirector.ts:22-31`).

**Face: working.** A 2×2 texture atlas holds four cells (neutral, blink, happy, hurt) and switches by texture offset. Auto-blinks come every 2.5–6 s (20 % are double blinks). He smiles for 1.5 s on a shard, heart, weapon, chest or boss kill, smiles for 8 s on victory, winces on landings above 17 m/s, and holds the hurt face while hurt, dead or limp (`Face.ts`, `Character.ts:181-205`).

**Camera (`CameraRig.ts`): working.**
- **Follow mode.** The pivot sits at 1.45 m (upper chest) and the aim 0.3 m above it. Distance is 6.2 m, with zoom 3.2–10 m from the wheel (or Alt+wheel and +/- once the wheel cycles weapons) or pad D-pad. Pitch ranges from −0.35 to 1.15 rad (default 0.3). Horizontal follow rate is 18/s. Vertical follow is 10/s on the ground, 4/s in the air and 12/s when falling fast. The camera holds the take-off height until the hero rises 2 m above it, and allows at most 2.4 m of vertical lag.
- **Boom collision.** A raycast pulls the camera in instantly, keeping 0.3 m margin and at least 1 m of boom, then eases back out at 3.5/s. Thin posts and trunks are looked past. When pulled in closer than 3 m, the camera rises up to 0.3 m. It stays 0.6 m above terrain and 0.35 m above water.
- **Look-ahead assist.** After 1.2 s without look input while running, the yaw drifts toward the running direction (only when running roughly away from the camera) and pitch relaxes.
- **Over-the-shoulder aim.** While aiming a bow or star weapon, or building, the pivot moves 0.6 m right and the boom shortens 45 %.
- **FOV and shake.** Sprint FOV adds up to +7°. Slide, wall and dash cues are described above. Landing dip: impacts from 9 to 24 m/s sink the view up to 0.16 m on a no-bounce spring (only with camera shake on). Noise shake runs at 14 Hz noise frequency with small rotation and offset. Hand-over glides last 0.6 s (0.96 s into title), with a cut instead of a glide when the camera would travel more than 30 m.
- **Title mode** plans a clear arc around the hero from 72 sample angles. It rejects arcs blocked by props, swings slowly across the widest clear one (preferring a three-quarter front view), and places the hero on the right third of a landscape screen.
- **Scripted mode** layers shake on top of the cutscene camera without letting it accumulate.
- **Settings used:** FOV 50–90° (default 62), look sensitivity 0.2–3×, invert Y, camera shake (`ui/SettingsPanel.tsx:119-160`). `bodyScale` raises the pivot and lengthens the boom for the 1.3× Juggernaut.

**Hero model (`public/games/starfall/hero.glb`, 1.03 MB).** One skinned mesh with two primitives and two materials (`Hero`, `HeroFace`), about 10.9k vertices and 14.2k triangles, 59 joints, two embedded JPEG textures (1024 px per `tools/starfall/build_hero.py`) and **no animation clips**. It was built from a "low poly boy" .blend by `tools/starfall/build_hero.py` (subdivision, hair shell, painted clothes, baked albedo and AO). The model is scaled to 1.62 m (`Character.ts:25`). Materials are forced to roughness 0.8, metalness 0 and envMap 0.6. If loading fails, a red capsule stands in (`makePlaceholder`).

#### Controls

| Action | Keyboard / mouse | Gamepad (standard mapping) | Touch |
|---|---|---|---|
| Move | WASD / arrows (always full speed) | Left stick (analog walk → run; full tilt 0.45 s = sprint) | Floating stick, left 45 % of screen (radius 56 px; >92 % = sprint) |
| Look | Mouse (pointer lock; drag without lock) | Right stick | Drag on the right side |
| Zoom | Wheel (Alt+wheel when wheel cycles weapons), +/- | D-pad up/down | none |
| Jump / double jump / wall kick | Space | A (0) | Jump button |
| Sprint | Shift | RB / RT (5/7) | Stick at its edge |
| Dash | Q, right mouse | B (1) | Dash |
| Attack / spin | F, left mouse | X (2) | Attack button (label per weapon) |
| Roll | V | LT (6) | Roll (becomes slide at speed) |
| Slide / stand up | C | L3 (10) | via Roll button |
| Ragdoll flop | R | R3 (11) | none outside build mode |
| Fly (Creative) | Double-tap Space; Space up, C/Shift down, Q fast | Double-tap A; A up, B down, RB/RT fast | Double-tap Jump; Dash = down |
| Interact | E, Enter | Y (3) | Use |

Source: `input.ts:52-67, 290-391`; `ui/TouchControls.tsx:49-70`.

#### Architecture

- **Contracts** live in `types.ts`: `PlayerState` (17 states, `:181-185`), `MotionState` (`:188-216`), `ICharacter` (`:222-268`), `IPlayerController` (`:271-314`) and `ICameraRig` (`:317-330`). Other systems rely on these:
  - `position`, `velocity`, `yaw`, `hp`, `state`, `grounded`, `radius` and `height` are read by enemies, projectiles, the net code and the HUD;
  - `invulnerable`, `attacking` and `stompSpeed` are read by enemy hit logic (`gameplay/Enemies.ts:463-473`);
  - `hurt`, `knock`, `launch` and `drift` are called by enemies, bosses, maps and modes;
  - `teleport`, `resetHealth` and `controlEnabled` are used by `Game` and Worlds;
  - `wallNormal` is read by the camera.
- **Lifecycle:**
  - Construction: `Character` starts downloading the GLB in its constructor (`:81`).
  - `Character.init()` parses the model, builds `Rig`, `Animator` and `HeroRagdoll`, then calls `ctx.progress(1)` for the loading bar.
  - `PlayerController.init()` only writes the motion.
  - `CameraRig.init()` places the pivot.
  - `update(dt)` runs every simulated frame. Controller and camera updates are wrapped in try/catch that logs once and sets `failed`, but they keep being called each frame.
  - `dispose()` releases geometry, materials, textures, bus listeners and the LookDirector (`Character.ts:413-430`). The controller and camera hold no GPU resources.
  - The player objects persist across map travel: Worlds moves the hero with `teleport`.
- **Controller frame** (`tick`, `:365-474`): timers → ragdoll branch → R flop → `readInput` → `carry` (platform) → dash timer → `tickMoves` (roll, slide, wall timers) → flight or (buffers → jump, dash, roll, slide, attack, wall-run → `steer` → `gravity`) → sub-steps (at most 0.25 m of travel each, up to 24; `wallStep` or `subStep`) → drift → bounds → water → facing → turn rate → slope → footsteps → `resolveState` → `writeMotion`.
- **Animator data flow:** `setMotion` copies MotionState → `update(dt, root, yaw)` → `rig.write(pose)` writes bone quaternions, the hips position and the finger bones. `Rig` caches rest orientations in character space and converts pose offsets to bone-local rotations (`Rig.ts:249-261`).
- **Shared code:** `net/RemotePlayers.ts` reuses `Animator`, `Rig`, `Face` and `createGrip` for other players' avatars; `net/ragdollSync.ts` reuses `RagdollSkeleton`, `RagdollPoser` and `Pose`. `MOVE` is imported by `net/remoteMoves.ts` and `net/modes/Modes.ts`, and `Spring`/`damp` by `gameplay/enemies/BodyMotion.ts` and `worlds/bosses/FrostGolem.ts`. **Changing tuning or the Pose format affects remote players and enemies too.**
- **World assumptions:** terrain functions (`heightAt`, `normalAt`, `waterLevelAt`) describe the island only. Portal maps sit 100–160 m up and 2,400 m away (`worlds/defs.ts:92-102`) with collider floors, so over arenas the terrain is the island's −10 m ocean floor. Movement, camera and ragdoll all work there through colliders.

#### Files

| Path (engine/…) | Lines | Purpose |
|---|---|---|
| player/PlayerController.ts | 1541 | Capsule movement, collision sub-steps, every move, health/damage/death, water, ragdoll hand-off, footstep events, MotionState |
| player/Animator.ts | 1563 | Procedural animator: layers, springs, gait, air, moves, weapons, gestures, foot planting, IK solve, look-at |
| player/CameraRig.ts | 574 | Follow / title / scripted camera, boom collision, assist, cues, FOV, shake, glides |
| player/Character.ts | 431 | Loads hero.glb, places the root, drives Animator/Face/LookDirector/ragdoll, blob shadow, grips, blink |
| player/LookDirector.ts | 177 | Chooses the head's look target (aim, enemy, boss, player, prompt) |
| player/Face.ts | 114 | Expression atlas (neutral/blink/happy/hurt), auto-blink |
| player/control/tuning.ts | 297 | All feel numbers: MOVE, CAM, ROLL, SLIDE, WALLRUN |
| player/control/wall.ts | 132 | Wall feelers for wall-running (allocation-free) |
| player/control/math.ts | 21 | wrapAngle, damp, approach |
| player/anim/math.ts | 92 | clamp/ease/envelope/noise helpers and the frame-rate-independent `Spring` |
| player/anim/Pose.ts | 292 | Pose data type, joint table, PoseSpec authoring format, PoseBuilder |
| player/anim/Rig.ts | 285 | Skeleton adapter, rest-pose cache, two-bone leg IK, bone write, finger curl |
| player/anim/Gait.ts | 160 | WALK/RUN/SPRINT gait presets, blending, wading, foot trajectory |
| player/anim/poses.ts | 301 | Static key poses (idle, jump, fall, reach, flip, star, dash, spin keys, hurt, land, dead) and `mirror` |
| player/anim/moves.ts | 103 | Roll, slide and wall-run poses, pivots and timing curves |
| player/anim/weaponPoses.ts | 183 | Weapon carry poses and keyed weapon clips |
| player/anim/gestures.ts | 291 | Eight keyframed gestures; LIE/SIT/KNEEL/CROUCH poses reused by get-up |
| player/anim/grip.ts | 55 | Hand grip frames for held props |
| player/ragdoll/HeroRagdoll.ts | 386 | Ragdoll state machine (off → limp → getup), anchor, impacts, flailing, ground guard |
| player/ragdoll/Ragdoll.ts | 818 | Verlet particle solver (links, limits, self-collision, world, friction, water) |
| player/ragdoll/skeleton.ts | 326 | 20-particle body plan, links, joint cones, segment frames |
| player/ragdoll/posing.ts | 115 | Particle frames → Pose for the skin (with fade-out of animation offsets) |
| player/ragdoll/getup.ts | 87 | Prone and supine get-up tracks |
| types.ts (player parts) | 740 total | PlayerState, MotionState, ICharacter, IPlayerController, ICameraRig |

#### Graphics / performance notes

- **Draw calls:** the hero is 2 draw calls (two primitives) plus its shadow-map passes, and the blob shadow is one more transparent quad. `frustumCulled = false` on the hero (`Character.ts:112`). The hero always casts shadows. Only the blob opacity changes with `quality.shadows` (`:311`). **No part of this area reads the LOW/MEDIUM/HIGH/ULTRA presets otherwise:** animator, ragdoll iterations (10 + 2) and camera raycasts cost the same on every preset. There is no animation LOD for remote avatars (they run the same `Animator`).
- **CPU:** the main cost is `collision.groundAt` / `raycast`. Each `groundAt` evaluates the noise-heavy `heightAt` about 7 times (height, a 4-sample normal, and the surface type, `collision.ts:269-294`), and every terrain raycast marches at least 8 `heightAt` samples (`collision.ts:404-424`). Per frame, the hero calls `groundAt` once or twice for the controller, twice for foot probes, once for the reach probe and once for the blob shadow. The camera makes 1–4 raycasts plus `heightAt`. While airborne at speed, the wall sensor adds up to 12 raycasts per frame (`wall.ts:111-131`). This is acceptable on desktops but unmeasured on Chromebooks.
- **Allocations:** most code is allocation-free (scratch vectors, typed arrays). Exceptions: `CameraRig.freeLength` and the close-lift ray call `raycast` without an `out` object, so every hit allocates (`CameraRig.ts:305, 340`). Title planning allocates once per plan.
- **Stability guards:** non-finite checks exist on the ragdoll (`Ragdoll.ts:202`), spring (`anim/math.ts:89`), knock and drift input, character position (`Character.ts:237`) and the Game kill check. `hurt(amount, from)` does not validate `from`; callers currently pass finite positions.

#### Unfinished or missing

- **No stamina, climbing/mantling, ledge grab, swimming or gliding.** Deep water is instant death, which may feel harsh for a school audience. Swimming or "float and paddle back" would fit better.
- **No walk on keyboard** (no walk-toggle key); walk speed is reachable only with analog input.
- **No flying pose** in Creative: flight reuses the jump/fall poses.
- **Touch:** no ragdoll button outside build mode, no zoom, no sprint button (sprint only at the stick's edge). Touch controls have not been tested on real phones.
- **Combat feel items the owner asked for are absent here:** hit-stop exists only as `timeWarp` on big ragdoll launches; there are no slash trails, no hit sparks tied to the spin, and no trauma-based shake (shake is a single envelope).
- **Hero gear overhaul** (part of the "full 3D model overhaul") not started; the hero is the original build_hero.py model.
- **Quality-preset awareness:** see above. There is no automatic animation or ragdoll downgrade on weak devices.
- The animation and lighting passes (24 Nov, commits `50ca7ff`, `6716288`, `82a9f5f`) were **merged without code review**. Frame rate on a real GPU or Chromebook is unmeasured. The three online party modes (which use `knock(…, true)`, Juggernaut scaling and ragdoll replication) have not been tested with two or more real clients.
- `ROLL.exitIdle` is dead configuration (`tuning.ts:226`).

#### Suspected bugs

> Verification tags were added by the report editor after an independent re-check. Severity in the tag is the verified one; the reader's own rating is left in the text.

1. **[Verified — medium, see B02]** **`player/Character.ts:286`: hit blink flashes at 12 Hz.** `model.visible = !(blink && floor(clock.real * 24) % 2 === 1)` toggles the whole hero mesh every 1/24 s (12 on/off cycles a second) for the 1.3 s after every hit. Because the mesh casts shadows, the shadow flickers too. **Scenario:** any enemy hit shows a 12 Hz strobe of the main character in the middle of the screen. This breaks the owner's rule that nothing flashes faster than 3 Hz. **Fix:** use a ≤3 Hz pulse or a non-strobing cue (rim tint or fade). Severity: medium. Confidence: confirmed.
2. **[Verified — low, see B19]** **`player/ragdoll/HeroRagdoll.ts:150-177` with `Character.ts:352-368` and `net/modes/Modes.ts:616-623`: Juggernaut ragdoll starts at 1.3× size.** `start()` reads particle positions from bone world matrices, which include `character.root.scale` (1.3 for the Juggernaut). The skeleton's rigid link lengths are 1× rest lengths, and Modes only snaps the scale back to 1 after the ragdoll has begun. **Scenario:** a Juggernaut is knocked out (`health.ts:101` `knock(…, true)`) or presses R. The first solver sub-steps shrink every bone by 23 %, and because Verlet turns position corrections into velocity, the limbs jolt or explode inward for a frame or two on every client. Severity: low. Confidence: likely (not play-tested with two clients).
3. **[Verified — low, see B20]** **`player/ragdoll/Ragdoll.ts:579-591` (`MAX_COLLIDERS` 32): ragdoll can lose the floor in dense builds.** Colliders are accepted in grid order, not nearest-first, and capped at 32. **Scenario:** in Creative, a body flops on a floor of 1 m build blocks next to block walls or stairs (each stair is several boxes, `build/Building.ts:411-420`). More than 32 boxes pass the filter, the block under the pelvis may be dropped, and the body sinks through the floor. It then gets up below it, or falls to `killY` and dies. Severity: low. Confidence: possible.
4. **[Verified — low, see B21]** **`player/Animator.ts:1056-1071`: swapping between two carried weapons pops the arms.** When the weapon kind changes between two carried kinds (for example sword → bow), `lastCarry` is replaced in the same frame while `carryW` stays near 1. The old arm drops its carry pose instantly and the other arm snaps fully into the new one. **Scenario:** pressing 1/2 or the wheel to cycle sword ↔ bow makes the arms jump with no blend. Severity: low. Confidence: confirmed (logic).
5. **[Verified — low, see B22]** **`player/Character.ts:139-145` with `:90-97`: a failed rig build shows two heroes.** `setupModel` adds the GLB scene to the model and creates grips before `new Rig()`. Rig throws if any of the 21 expected bones is missing (`anim/Rig.ts:91`), and the catch then also adds the placeholder capsule. **Scenario:** a re-exported hero.glb with a renamed bone shows a static bind-pose mesh overlapping a red capsule, with no animation, ragdoll or gestures. Severity: low. Confidence: possible (only with a changed model).
6. **[Not confirmed on verification — see Section 10.3]** **`player/CameraRig.ts:305, 340`: per-frame allocations.** `collision.raycast` is called without an `out` object, so each hit allocates a new object. This happens every frame whenever the boom touches anything or the camera is backed against a wall. **Scenario:** steady garbage-collector churn in villages and arenas on weak laptops. Severity: low. Confidence: confirmed.
7. **[Verified — low, see B23]** **`player/control/tuning.ts:226`: dead config.** `ROLL.exitIdle` is documented ("speed kept when it ends with the stick at rest") but never read. The roll always ends at `ROLL.endSpeed` 4.6 m/s and then brakes normally. Severity: low. Confidence: confirmed.

#### Weaknesses and improvement ideas

Ordered by value.

1. **Replace the 12 Hz blink** (bug 1) with a 2–3 Hz soft pulse or an emissive or rim tint. This is required by the owner's photosensitivity rule.
2. **Profile on a Chromebook before adding anything.**
   - Cache the ground query per foot.
   - Skip `surfaceAt` in `groundAt` when the caller does not need the surface. A cheaper `heightOnly` path would remove about half the `heightAt` calls.
   - Throttle `tryWallRun` sensing to every other frame or only when near colliders.
   - Pass `out` to camera raycasts.
   - Tie ragdoll iterations (10 → 6) and remote-avatar animation (skip foot IK beyond 20 m) to the quality presets.
3. **Swimming instead of instant drowning.** Float at the surface, paddle at about 2 m/s and return to shore. Deep water is everywhere around the island and around lakes, and instant death is unfriendly for younger players. The ragdoll already floats.
4. **Keyboard walk toggle** (for example Ctrl or Caps Lock), so keyboard players can use the walk speed and gait.
5. **Make the API honest:** include dash in `invulnerable` (or rename the getter) so enemy code stops special-casing `state === 'dash'`. Also validate `from` in `hurt()` (reject non-finite input as `knock` does), to protect against NaN camera and black-screen issues.
6. **Fix the Juggernaut ragdoll** by setting `root.scale` back to 1 and calling `updateMatrixWorld` before `rd.start`, or by scaling the read particle positions about the root (bug 2). Sort ragdoll colliders by distance, or raise the cap, for build mode (bug 3).
7. **Blend between carry poses on weapon swap:** keep the previous carry pose and cross-fade over about 0.15 s (bug 4).
8. **Combat feel the owner asked for:** a 40–60 ms hit-stop on spin and slash hits (`game.timeWarp` already exists), trauma-based camera shake (trauma² falloff, so repeated hits stack), and slash trails driven by the weapon clip's normalised time.
9. **A dedicated Creative flight pose** (leaning into the direction of travel, arms back), and a hover idle.
10. **Touch parity:** add a small ragdoll button, pinch-to-zoom and an optional sprint toggle. Test on a real phone.
11. **Surface the swallowed errors:** after `failed` is set, show a one-time HUD toast or a dev overlay so a broken controller is noticed rather than silently freezing the hero.
12. **Write down the contracts** that other systems rely on (MotionState fields, `Pose` format, `MOVE` used by remote prediction, player events), so a future retune of `tuning.ts` doesn't desync remote players or break enemy body motion, which shares `Spring`.

---

### 6.3 Combat, weapons, enemies, story and cutscenes

All paths below are relative to `components/games/starfall/`. "HP" means enemy hit points; the player's health is counted in **hearts** (5 maximum, `engine/player/control/tuning.ts:9`).

#### Overview

**In plain words.** Starfall Isle is a short third-person adventure. A cutscene shows the island's Beacon going dark and its star breaking into seven shards. The hero wakes on Sunset Beach. The player explores the island, picks up weapons from stands, and fights small jelly monsters called **gloomlings** by stomping on them, using a fist spin or swinging a weapon. They collect the 7 star shards, each of which plays a short cutscene. At the summit they place the shards on the Beacon altar, which plays the finale cutscene and then the victory screen. Golden stone **arches** wake as the player progresses. Each arch leads to a separate portal map with guard enemies and a boss. Two story bosses (Gloom King, Frost Golem) guard weapon chests. Four "Enemy Factory" bosses (Iron Titan, Vortex Weaver, Plasma Overlord, Void Stalker) drop hearts only. Bosses are optional: the ending needs only the 7 shards.

**Technically.** This area is split across these places:
- `engine/gameplay/`: the island's gameplay systems (`Weapons`, `Enemies` = gloomlings, `Collectibles`, `Checkpoints`, `Signs`, `Cutscenes`).
- `engine/gameplay/enemies/`: the **Enemy Factory**, a data-driven spawner for 6 mob types, a sentry turret and 4 bosses. It also holds the shared projectile, beam, hazard, HP-bar and heart-drop pools.
- `engine/gameplay/weapons/`: weapon data, models, arrows and star shots.
- `engine/gameplay/cutscene/`: the four scripted scenes.
- `engine/worlds/bosses/` and `engine/worlds/chest.ts`: boss AI and reward chests, run by the Map Manager (`engine/worlds/Worlds.ts`).
- `engine/Game.ts`: the story flow (`newGame`, `collectShard`, `tryActivateBeacon`, `victory`).

Every system follows the same lifecycle: `init()`, then `update(dt)` once per frame from `Game.simulate` (`Game.ts:1125-1144`; weapons update before enemies, and enemies before the factory), then `syncWithSave()` and `dispose()`. Systems talk to each other through a typed event bus (`engine/events.ts`), which drives audio, particles, damage numbers and the HUD.

#### Features and mechanics

##### 1. Story flow (working)
1. **Title, then New Game** (`Game.ts:338-357`). Clears the `story` save, teleports to `SPAWN`, plays the `intro` cutscene, then sets the objective to "Find the seven star shards".
2. **Intro cutscene** (`gameplay/cutscene/intro.ts`, 20.4 s, skippable). An aerial view at dusk. A star streaks in, bursts 26 m above the Beacon (a single 0.8 s screen flash at 45 % alpha), and seven shard streaks fly to the real shard positions. The hero wakes on the sand (`wakeUp` gesture), looks up at the dark lantern, and the camera glides into the follow camera. Four narrated subtitle lines ("For a thousand years, the Beacon on Starfall Isle lit the way home…", "…Find them. Carry them to the summit. Light the Beacon again.").
3. **Shards** (`Collectibles.ts`). There are 7 (`world/level.ts:83-91`): Tideglass (end of the pier), Windcaller (top of the windmill), Sporelight (giant mushroom grove), Skystone (top of the Sky Ruins tower), Veilwater (behind Silver Falls), Mirror (islet in Mirror Lake) and Driftwood (shipwreck crow's nest). Each is a spinning faceted star with a 64 m light pillar, a glow, a flare and 4 orbiting motes. Pickup radius is 1.3 m from the chest (`Collectibles.ts:30`). Pickup only works while `phase==='playing'` and the player is alive. Picking one up calls `Game.collectShard` (`Game.ts:682`): it saves at once, emits `collect:shard` and `ui:shardBanner`, then plays the **shard cutscene**.
4. **Shard cutscene** (`cutscene/shard.ts`, 3.6 s). The camera orbits from the current gameplay camera to the hero's face. The hero raises the shard and a coloured light thread flies to the Beacon lantern. The subtitle shows the shard name plus a one-line description (the 7th shard shows "The last one. The Beacon is waiting."). Afterwards the objective updates to "Find the star shards — n of 7", or "All shards found — return to the Beacon on the summit".
5. **Beacon altar** (`Signs.ts:141-166`). Within 3 m of the altar a prompt appears: "Inspect", or "Place shards" once all 7 are held. Interacting calls `Game.tryActivateBeacon` (`Game.ts:776`). With fewer than 7 shards it shows a dialog ("…Its seven sockets wait for light — n of 7 are filled."). With all 7 it plays the **Beacon cutscene**, and when that resolves (and the phase is still `cutscene`) calls `victory()`.
6. **Beacon cutscene** (`cutscene/beacon.ts`, 21.4 s). Night falls. Seven coloured lights spiral up the tower (helix radius read from the tower's colliders). At 9.7 s the Beacon ignites (`zones.igniteBeacon()`, a single 1.1 s screen flash at 90 % alpha, shake, music changes to `victory`), the hero cheers, dawn breaks and the camera pulls back over the island. Three closing lines, then a fade to black. If skipped, the scene still applies every lasting effect (ignite, dawn, hero at the altar, camera left on the final wide shot).
7. **Victory** (`Game.ts:960-983`). Stores best time and completion count in the profile, sets `save.completed`, and emits `ui:victory` with time, best time, sparks found/total, deaths and gloomlings defeated. "Continue" resumes free roaming, with the objective "The Beacon burns bright — explore at your leisure".
8. **Side content.** **Sparks**: golden gems laid along trails (`SPARK_TRAILS`); they are pulled toward the player within 2.5 m and collected at 0.9 m, and only count toward the victory stats. **Hearts** (`HEARTS`): heal 2, and are only taken when hurt. **Checkpoints**: 8 lantern posts (`level.ts:106-115`); touching one within 2.6 m saves, sets the respawn point and **fully heals** (`Game.ts:742-753`). **Signs**: 9 notice boards with 1–2 page dialogs, some worded per input device (`Signs.ts`, `level.ts:168+`).
9. **Portal maps and bosses** (`worlds/defs.ts:105-284`, `worlds/registry.ts`). Unlock rules:
   - Shadow Rift (Gloom King): 3 shards.
   - Frost Peak (Frost Golem): 5 shards.
   - Volcanic (Iron Titan) and Sky (Vortex Weaver): Gloom King beaten.
   - Neon (Plasma Overlord) and Glitch (Void Stalker): Frost Golem beaten.

   Walking into a sealed arch shows "The arch is sealed" with the exact rule. Rewards: Gloom King gives the **Starblade** chest and Frost Golem gives the **Frost Hammer** chest (`chest.ts`). The four factory bosses have `reward: null` and drop 3 hearts plus a burst (`Factory.ts:223-227`). Entering a boss arena the first time plays the 2.8 s **boss intro** cutscene (`cutscene/boss.ts`: the camera swings to the boss's face, it roars, and the name and title show as a subtitle). Later entries start at once. If the player dies, the boss resets to full health (`Worlds.ts:539-545`, `Boss.reset`). Defeats are saved (`Game.defeatBoss`).

**Status:** the story chain is wired from title to victory and was covered by the headless smoke test. It has not been play-tested on real hardware.

##### 2. Weapons (`gameplay/Weapons.ts`, `weapons/defs.ts`)
There are 8 hotbar slots (`defs.ts:8`), on keys 1–8. Slot numbers follow `HOTBAR`, not the owned list, so the Starblade is always key 5.

| Weapon | How obtained (story) | Move | Numbers (from `defs.ts`) |
|---|---|---|---|
| Fists | always | spin attack (`PlayerController.tryAttack`) and stomp | spin lasts 0.45 s + 0.35 s cooldown (`tuning.ts:76-77`); 30 dmg to gloomlings within 1.9 m (`Enemies.ts:469`) and to mobs (`Mob.ts:640-645`, 0.5 s per-mob cooldown); stomp 30 dmg (gloomling), 40 (mob), 30–35 or 15 (bosses); stomp launches the player 11–12 m/s; **the spin does nothing to bosses** |
| Sword | stand by the spawn (`level.ts:61`) | 3-slash combo, press during a slash to chain | 0.34/0.34/0.44 s; damage 34/34/48; knock 7/7/12; lift 4.5/4.5/8; a 1.35 m sphere 1.15 m ahead at chest height; move speed ×0.45; locks on to the nearest enemy within 3.6 m |
| Hammer | stand by the well (`level.ts:62`) | wind-up and overhead slam | 0.92 s, hits at 56 %; head 75 dmg (radius 1.1) **plus** a shockwave ring 36 dmg (radius 3.4); knock 17; move ×0.15; shake 0.5 |
| Bow | stand at the ruins gate (`level.ts:63`) | hold to draw, release to shoot along the camera's aim | full draw 0.7 s; speed 17→46 m/s; damage 18→62 by draw; gravity 12; 24 pooled arrows that stick for 10 s; move ×0.45 while drawing |
| Starblade | Gloom King chest | stronger sword | 55/55/80 dmg; reach 1.3; radius 1.5 |
| Frost Hammer | Frost Golem chest | hammer slam that freezes | 85 dmg; wave 40 dmg, radius 3.8; survivors freeze for 2.6 s |
| Star Blaster | **not obtainable in the story** (Creative and party modes only) | hold for a stream of straight bolts | one bolt per 0.2 s; 52 m/s; 11 dmg; radius 0.3; life 1.25 s; aim range 120 m |
| Comet Launcher | **not obtainable in the story** | one arcing comet per 0.85 s | 25 m/s, gravity 16; direct hit 40, burst 34 dmg in 3.2 m; 8-comet pool |

Shared mechanics:
- **Hit-stop**: `timeWarp(0.05, 0.06)` on any hit (`Weapons.ts:533-537`), plus a small camera shake. Camera shake honours the setting; hit-stop has no setting.
- Every enemy hit is randomised ±8–10 %.
- Swings leave a glowing particle trail (`weapons/swing.ts`).
- Blades and slams also **parry** most enemy bolts out of the air (`Factory.ts:154-160`, `Projectiles.parry`).
- Pickups: walk into a stand (1.0 m) or press interact within 2.4 m. A toast then explains how to switch weapons on the current device.
- `lend()` gives a temporary loadout for party modes; anything picked up meanwhile is saved for later.
- The weapon is stowed during cutscenes.

**Status:** working. The star weapons work but are unreachable in the story (see "Unfinished").

##### 3. Gloomlings: the island's enemies (`gameplay/Enemies.ts`)
- 16 spawn points, 3 of them big (`level.ts:129-146`). Small ones have 30 HP, big ones 60 HP at scale 1.6. 6 pooled **minions** (boss summons, never saved).
- **AI**: a hop-driven state machine. Idle, then wander (1.5 m/s) inside the patrol radius. They notice the player within 9 m (±3 m height), do an alert hop, then chase at 3.2 m/s (2.6 for big ones). They give up beyond a 14 m leash and return home at 2.2 m/s. They will not wade more than 0.3 m deep or hop down more than 1.1 m. Beyond 90 m from the player they doze (no AI).
- **Damage to the player**: 1 heart on contact, with a 1 s cooldown and a recoil pause.
- **Taking damage**: stomp and spin do 30. A weapon hit causes a 0.3 s invulnerability, stun and push-back. A killing weapon blow launches the body into a ballistic tumble that pops after 4 bounces or 2.4 s. Freeze tints the body blue.
- **Defeats are permanent** (`Game.defeatEnemy` adds the index to `save.enemies`).
- While anything chases the player the music changes to "danger", and returns to "explore" 4 s after the last chase (`Enemies.ts:780-789`). The Factory's mobs report `engaged` for this too.
- **Rendering**: one InstancedMesh for bodies (eye glow, hurt flash, anger and frost come from a per-instance `aState` attribute in a patched `MeshStandardMaterial`), one for blob shadows, one billboard batch for eyes. Only gloomlings that are drawn take instance slots.
- **Status:** working.

##### 4. Enemy Factory: mobs (`enemies/Factory.ts`, `Mob.ts`, `mobs.ts`, `defs.ts`)
`spawn(kind, pos, opts)` returns a `LiveEnemy`, with at most 40 alive mobs (`Factory.ts:45`).

**Shared `Mob` behaviour:**
- States: spawn (rises out of the ground with a dissolve, 1.35 s, untouchable), then guard or hunt, then dying (death clip 1.25 s, then a 0.85 s burn-away dissolve), then gone.
- Steering, separation from other mobs, ledge and water checks, knockback divided by mass, falling off ledges and dying in water or the void.
- A dynamic cylinder collider, so the hero can stomp on a mob's head.
- 0.2 s hit invulnerability.
- Flinch (0.32 s stagger) unless the mob is "poised" (committed to an attack).
- Heart drops (`Drops`: heal 1; a drop is 1.5× as likely when the player has 2 hearts or fewer; it magnetises within 3.2 m and lasts 14 s).
- An HP bar that shows for 4.5 s after a hit, with a white "lost chunk" trail.
- Body language from `BodyMotion`: lean into acceleration, flinch, breathing, wind-up coil, a "pop" on entrance.
- Animation level-of-detail: skeleton updates every frame within 22 m, then at 30, 15 and 8 Hz with distance, and at most 6 Hz off screen (`Mob.ts:60, 596-611`).

| Type (model) | HP / speed | Behaviour | Damage to player |
|---|---|---|---|
| Rusher (legion-rogue, 2 blades) | 90 HP; walk 2.2, run 5.4 | Approaches. Within 9 m (and further than 3.4 m) it winds up for 0.75 s while a chevron "lane" lights on the floor, then charges at 15 m/s for 0.95 s. Afterwards it is dazed for 1.5 s (2.1 s if it hit a wall) and takes ×1.5 damage. Close up it slashes (0.38 s wind-up, 1.9 m range) | 1 heart |
| Shield-Bearer (legion-warrior, shield + axe) | 170 HP; turn rate only 1.7 rad/s; mass 2.4 | Advances and braces. Frontal blows within ±1.2 rad do 10 % damage. Hammer blows, or any blow of 60+ damage, break the guard (×1.3 damage for 2.8 s). Flank hits do ×1.15. Shield bash: 0.55 s wind-up with a warning circle | 1 heart |
| Bomber (legion-minion, bomb) | 40 HP; run 6.3 | Sprints in; within 3 m it lights a 1.35 s fuse (a red circle fills) and explodes: radius 3.4, 2 hearts to the player, 120 HP to other mobs (chain reactions). Killed first, it drops its bomb (0.65 s fuse, 70 % radius, 1 heart) | 2 hearts |
| Sniper (legion-rogue, crossbow) | 70 HP; sight 26 m | Keeps 10–19 m away, checks line of sight, aims a laser that drifts onto the player for 1.28 s, then locks for 0.42 s (the dodge window) and fires a 36 m/s bolt. Reload 1.5 s. Hops back if the player gets within 5 m | 1 heart |
| Healer (legion-mage, staff, green rune circle) | 85 HP | Stands behind its allies. Tethers to any ally below 86 % HP and heals 26 HP/s for 2.2 s; with nobody hurt it **wards** an ally instead (−45 % damage taken, ×1.25 speed, 6 s, gold tint). Alone, it fires homing wisps. Blinks 6.5 m away when the player is within 4.5 m (6 s cooldown). Hitting it cuts the tether | 1 heart (wisp) |
| Turret-Spawner (legion-minion, pack + buckler) | 100 HP | Keeps 9–15 m away and throws a sentry turret every 6.5 s, at most 2 at a time. Its turrets power down 3 s after it dies | — |
| Sentry Turret (Kenney turret model) | 60 HP; does not move | The head tracks the player (3.2 rad/s). It charges for 0.6 s (glows), then fires a burst of 3 bolts 0.16 s apart at 15 m/s; rests 2.1 s; range 22 m | 1 heart per bolt |

Where they appear:
- **Map guards**: 2–3 per portal map (`worlds/defs.ts` `mobs`), spawned `aggressive:false` with short leashes (`Worlds.ts:372`).
- **Creative spawner** (`ui/SpawnerPanel.tsx`, `Game.spawnEnemy`).
- **Dev hook** `window.__starfall.dev` (`Game.ts:417-440`).

**Status:** working. The headless test covered one enemy fight. Mobs have no use on the island itself in the story.

##### 5. Bosses (`engine/worlds/bosses/*`)
`Boss.ts` is the shared base class:
- Modes: sleep, then intro, then fight, then dying (1.9 s), then dead.
- Phases at HP fractions.
- A 1.6 s **phase shield** with a roar on each phase change (no damage taken).
- **Vulnerable windows** (`stun`) during which hits do ×2 (`Boss.ts:18`).
- Stomp damage and a launch.
- The HUD boss bar (name, HP, phase, vulnerable).
- A single 0.5 s white screen flash on defeat.

`ScriptedBoss.ts` (the four factory bosses) adds:
- A glTF model with a dissolve entrance.
- A fresnel "aura" shell coloured per phase (hidden on the LOW preset).
- A rune circle under the boss.
- A deterministic attack **cycle per phase** driven by a seeded random stream (`rng.ts`). `snapshot()` exists for co-op but nothing calls it.
- Arrows deal ×0.85.

| Boss | HP / phases | Attacks (per phase) | How to hurt it |
|---|---|---|---|
| Gloom King (Shadow Rift) — a 6× gloomling | 900; 66 % / 33 % | P1: hop slams that send a shockwave ring (jump over it), 3 per series, then dazed 2.8 s. P2: + lane charges at 16 m/s (a pillar crash stuns it for daze + 1.4 s) and summons 2–3 gloomling minions every 11 s. P3: faster, double rings, dark orbs rain on marked circles | dazed windows, stomp 30; bow ×0.8 |
| Frost Golem (Frost Peak) | 1000; 60 % / 30 % | P1: plods, throws boulders onto shadow circles, stomp ring. P2: + ice-spike lines, then its fists are stuck for 1.9 s (vulnerable). P3: boulder volleys, spike fans, faster turns | front armour ×0.35; any melee from behind or an arrow in the back core ×2.5 (`FrostGolem.ts:206-215`); stomp 15 |
| Iron Titan (Volcanic) | 1400; 66 % / 33 % | Cycle P1 `hammer, rivets, quake, hammer, vent`; P2 adds furnace mortars (5); P3 iron cyclone, then a long vent. Vent times 3.2/2.8/3.4 s | hit while it vents |
| Vortex Weaver (Sky) | 1200 | Gale spirals, downdrafts (launch the player), wing gust; P2 adds the Vortex (pulls the player at 3.0 m/s) and homing feathers; P3 Tempest (counter-spirals, pull 3.9). "Perch" vulnerable for 2.9/2.6/2.3 s | hit it when perched |
| Plasma Overlord (Neon) | 1300 | Homing orbs that split into 6 sparks, nova rings, an ankle-high sweeping beam (jump it); P2 plasma rain; P3 "the Cross" (4 rotating beams). Overload slump 3/2.7/2.5 s | hit it when slumped |
| Void Stalker (Glitch) | 1150 | Blink behind the player and rake (2.4 m), needle fans, "Rend" lane lunge; P2/P3 two shadow clones (burst on one hit; striking the real one shatters the illusion and stuns it 2.2 s); P3 "Eclipse" darkness sphere (radius 10 m, 86 % opacity) around the player | exposed 1.6/1.4/1.3 s after rend or blink |

Boss shots come from the factory's single projectile pool (384 shots: orbs, bolts, needles, blades, embers, with homing, curl, split, gravity and lobs) and from `Hazards` (shockwave rings, warning circles, lobs, ice spikes, charge lanes). Everything dangerous is telegraphed. Factory bosses can also be summoned in Creative on a rising **summoning circle** platform (`enemies/arena.ts`); one at a time, because the HUD has one boss bar.

**Status:** all six are reachable through the portals. The factory bosses were only smoke-tested headless; their balance on real hardware is untested.

##### 6. Reward chests (`worlds/chest.ts`)
A chest rises in the arena after the Gloom King or Frost Golem dies. Walk into it (1.25 m) or press interact within 2.4 m: the lid opens and `weapons.grant()` gives the weapon with a "<Weapon> obtained" toast. If the reward is already owned, the chest stands open and empty. **Working.**

#### Controls
These come from `engine/input.ts`.

| Action | Keyboard/mouse | Gamepad | Touch |
|---|---|---|---|
| Attack / hold to draw, stream or launch | Left mouse or **F** (hold) | X / button 2 | attack button, labelled per weapon (`ui/TouchControls.tsx:28-29`: "Fire", "Launch") |
| Interact (stands, signs, altar, chest) | **E** or Enter | Y / button 3 | "Use" button |
| Select weapon | **1–8** (slot = `HOTBAR` index) | D-pad left/right (buttons 14/15) cycle | tap the hotbar slot |
| Cycle weapon | mouse wheel (only while 2+ weapons are owned; Alt+wheel zooms) | D-pad | — |
| Dash (dodge, invulnerable) | Right mouse | — | — |
| Skip cutscene | **hold** Space or Enter for 0.7 s (a key held when the scene starts must be released first) | hold A | hold skip |
| Aim (bow and star weapons) | the camera's centre (crosshair) | right stick | drag |

#### Architecture

**Context and contracts.** Every system receives `ctx: Ctx` (`engine/types.ts`).
- `IEnemies` (implemented by `Enemies.ts`) is the single entry point for weapon blows. `hit(WeaponHit)` tests gloomlings, then every registered **target** (`addTarget({takeHit, aimPoint, engaged?})`, `Enemies.ts:274-328`). Mobs (`Mob.ts:162`), bosses (`Boss.ts:76-86`), Void Stalker clones and the projectile parry hook (`Factory.ts:154`) all register themselves this way, so weapon code never needs to know about enemy types.
- `WeaponHit` is `{weapon, center, radius, damage, knock, lift, from, max?, freeze?}`.
- `IEnemies` also exposes `nearest()` (melee lock-on), `spawnMinion` and `clearMinions` (Gloom King), and `frozen` (set when the phase is not `playing`, `Game.ts:884`).

**Weapons, per frame** (`Weapons.update`, `Weapons.ts:277-312`): stands are updated, then arrows and star shots, then hotbar input, then the move state machine (only when `able`: playing, in control, alive, not ragdolling, dashing or hurt). The resulting `pose` is read by `player/Animator`; `moveScale` and `aimYaw` are read by the controller. The `aim` value goes to the HUD. Network: `ctx.net.strike(blow, power)` delivers PvP blows, and `weapon:*` events are replicated by `net/remoteMoves.ts`.

**Factory, per frame** (`Factory.update`, `Factory.ts:251-275`): hazards, then the alive list, then each mob's `update(dt, live)`, then each boss handle's stages (summon → enter → fight → done, or wait after the player dies), then projectiles, beams (`flush`), HP bars, blob shadows and drops. Mob models (KayKit skeleton GLBs, CC0) load during the loading screen, capped at 12 s (`PRELOAD_CAP`). Boss models load in the background 5 s after start, and a boss waits at most 6 s for its model before using the procedural stand-in (`fallback.ts`). A warm-up group 400 m below the world pre-compiles enemy shaders (`Factory.ts:307-323`). `world:travel` clears everything the factory spawned (`Factory.ts:178`).

**Map bosses.** `Worlds.makeBoss` calls `MapSpec.boss()`. That constructs `GloomKing` or `FrostGolem` directly, or `ctx.factory.mapBoss(kind)` for factory bosses. `Worlds` owns the update and dispose for map bosses. A stand-in boss is swapped for the real model while it sleeps (`Worlds.ts:204, 446-452`). On travel, `Worlds.leave` → `factory.clear('map')` → `disposeVisit`, and minions are cleared (`Worlds.ts:341`).

**Cutscenes** (`Cutscenes.ts`).
- `play(name, arg)` builds a `Scene` (camera shots plus timed cues plus `finish(skipped)`) from `cutscene/*.ts` through `SceneBuilder` (`scene.ts`).
- Cues use `ui:subtitle`, `ui:letterbox`, `ui:fade`, `ui:flash`, `fx.streak` and `fx.burst`. `character.playGesture` is called with `wakeUp`, `lookUp`, `raiseShard` and `cheer`.
- Cameras are `PathShot` and `OrbitShot` (`camera.ts`). `keepClear` pulls the camera in front of walls and keeps it above ground and water. NaN camera positions are rejected.
- Every cue and end step runs in a `try` block, so a broken cue can never leave the game stuck (`scene.ts:61-69`, `Cutscenes.ts:104-110`).
- `Game.runCutscene` (`Game.ts:909-928`) sets the `cutscene` phase, disables control, and afterwards restores the previous phase (except for `beacon`, which ends in `victory`). A run counter guards against stale promises.

**Key events.** These are emitted by this area:
- `enemy:hit` (damage numbers in `ui/DamageNumbers.tsx`, sparks, sounds), `enemy:defeat`, `enemy:alert`, `enemy:cue`, `enemy:stomp`, `enemy:spawn`.
- `boss:roar`, `boss:phase`, `boss:telegraph`, `boss:impact`, `boss:defeat`.
- `weapon:swing`, `weapon:slam`, `weapon:fire`, `weapon:blast`, `weapon:draw`, `weapon:pickup`, `weapon:equip`, `arrow:stick`.
- `collect:shard`, `collect:spark`, `collect:heart`, `chest:open`, `beacon:activate`, `checkpoint`, `cutscene:start`, `cutscene:end`.
- `ui:prompt`, `ui:toast`, `ui:objective`, `ui:dialog`, `ui:shardBanner`, `ui:victory`.

**Contracts other parts depend on:**
- The `HOTBAR` order (save format, HUD numbers, network weapon codes in `net/protocol.ts:52`).
- The `SHARDS`, `ENEMIES` and `HEARTS` indices (saved by index).
- `BOSS_IDS` order ("append only", `worlds/defs.ts:297`).
- `MOBS` and `BOSSES` in `enemies/defs.ts` are shared with the UI spawner (no three.js).

#### Files

| Path | Lines | Purpose |
|---|---|---|
| engine/gameplay/Weapons.ts | 667 | Weapon stands, hotbar, moves (combo, slam, bow, star weapons), lend/grant, hit feedback |
| engine/gameplay/weapons/defs.ts | 125 | Hotbar, names, all weapon tuning numbers |
| engine/gameplay/weapons/models.ts | 416 | Procedural weapon meshes (shared kit), muzzle points, bow string |
| engine/gameplay/weapons/Arrows.ts | 180 | Instanced arrow pool, sub-stepped ballistic flight, sticking |
| engine/gameplay/weapons/StarShots.ts | 325 | Star Blaster bolts and Comet Launcher comets (pooled, instanced) |
| engine/gameplay/weapons/stands.ts | 88 | Sword-in-stone, chopping block and bow rack stand geometry |
| engine/gameplay/weapons/swing.ts | 64 | Swing trail arcs per weapon |
| engine/gameplay/Enemies.ts | 962 | Gloomlings: hop AI, stomps, spin, tumble, minions, music mood, instanced rendering, `gloomMaterial` |
| engine/gameplay/enemies/Factory.ts | 503 | Enemy Factory: spawning, boss summon stages, shared pools, map-boss loans, shader warm-up |
| engine/gameplay/enemies/Mob.ts | 768 | Base mob: states, steering, hits, flinch, frost, ward, stomps, death, animation LOD |
| engine/gameplay/enemies/mobs.ts | 983 | Rusher, Shield-Bearer, Bomber, Sniper, Healer, Turret-Spawner, Turret |
| engine/gameplay/enemies/defs.ts | 554 | Data for every mob, boss and projectile type |
| engine/gameplay/enemies/Projectiles.ts | 516 | 384-shot instanced enemy projectile pool (homing, curl, split, lob), player hit tests, parry |
| engine/gameplay/enemies/Beams.ts | 164 | Pooled ribbon beams: laser, tether, plasma, lane |
| engine/gameplay/enemies/BodyMotion.ts | 124 | Spring-based lean, flinch, breath and wind-up for mobs and bosses (animation pass, Nov 2026) |
| engine/gameplay/enemies/models.ts | 650 | glTF loading/cloning, per-enemy dressing, clip puppet and procedural puppet |
| engine/gameplay/enemies/fallback.ts | 439 | Procedural stand-in bodies and gear |
| engine/gameplay/enemies/materials.ts | 308 | Skin patch (flash, tint, rim, dissolve), aura, sigil, atlas repaint; NaN-guarded |
| engine/gameplay/enemies/overlays.ts | 296 | HP bars, blob shadows, heart drops |
| engine/gameplay/enemies/arena.ts | 154 | Summoning-circle platform for Creative bosses |
| engine/gameplay/enemies/rng.ts | 59 | Seeded random stream (mulberry32) and seed mixer |
| engine/gameplay/Collectibles.ts | 481 | Shards, sparks, hearts (instanced plus billboards) |
| engine/gameplay/Checkpoints.ts | 381 | Lantern-post checkpoints, respawn spots, 2 shared point lights |
| engine/gameplay/Signs.ts | 180 | 9 signposts and the Beacon altar interaction |
| engine/gameplay/Cutscenes.ts | 235 | Cutscene director (cues, camera, skip, wall clearance) |
| engine/gameplay/cutscene/scene.ts | 132 | `SceneBuilder`, `runAll`, hero frame helpers |
| engine/gameplay/cutscene/camera.ts | 178 | `PathShot`, `OrbitShot`, easing, `followPose` |
| engine/gameplay/cutscene/intro.ts | 163 | Opening cutscene |
| engine/gameplay/cutscene/shard.ts | 86 | Shard pickup cutscene and shard lines and colours |
| engine/gameplay/cutscene/boss.ts | 38 | Boss intro cutscene |
| engine/gameplay/cutscene/beacon.ts | 177 | Finale cutscene |
| engine/gameplay/parts/Billboards.ts | 174 | One-draw-call additive glow/flare quads |
| engine/gameplay/parts/materials.ts | 208 | Gem and light-pillar shaders |
| engine/gameplay/parts/shapes.ts | 217 | Star, spark, heart, gloomling and lantern geometry |
| engine/gameplay/parts/signboard.ts | 204 | Canvas atlas for sign titles |
| engine/gameplay/parts/util.ts | 98 | PRNG, `supportHeight`, glow texture, plank image |
| engine/worlds/bosses/Boss.ts | 279 | Boss base (HP, phases, shield, vulnerable, stomp, HUD) |
| engine/worlds/bosses/ScriptedBoss.ts | 463 | Factory-boss base (model, aura, sigil, seeded cycles) |
| engine/worlds/bosses/GloomKing.ts | 486 | Rift boss |
| engine/worlds/bosses/FrostGolem.ts | 487 | Frost boss |
| engine/worlds/bosses/IronTitan.ts | 365 | Volcanic boss |
| engine/worlds/bosses/VortexWeaver.ts | 313 | Sky boss |
| engine/worlds/bosses/PlasmaOverlord.ts | 282 | Neon boss |
| engine/worlds/bosses/VoidStalker.ts | 441 | Glitch boss |
| engine/worlds/bosses/factoryBosses.ts | 23 | Boss kind → class map |
| engine/worlds/bosses/hazards.ts | 442 | Rings, warning circles, lobs, spikes, lanes |
| engine/worlds/chest.ts | 156 | Reward chest |

#### Graphics / performance notes
- **Instancing is used throughout.** Gloomlings use 1 draw for bodies, 1 for shadows and 1 for eyes. Each of these is a single draw: shards, pillars, sparks and hearts (plus 1 billboard batch); arrows; bolts; comets; all enemy projectiles; HP bars; mob blob shadows; heart drops. Per-frame code uses preallocated scratch vectors and typed arrays. Projectiles pack live shots at the front of the buffer and upload only that range (`Projectiles.ts:477-516`).
- **Factory mobs are not instanced.** Each one is a skinned clone with its own materials (for its own flash, tint and dissolve uniforms) and its own skeleton texture. Animation level-of-detail and off-screen throttling limit the CPU cost. Each Beam slot has its own `ShaderMaterial` (24 materials, one shader program).
- **Quality presets** in this area:
  - `quality.shadows` toggles enemy shadow casting and the blob-shadow strength.
  - `quality.level === 'low'` slows mob animation updates by 1.5× and hides boss auras (`Mob.ts:607`, `ScriptedBoss.ts:307`).
  - `quality.particles` gates remote players' bolt trails (`StarShots.ts:145-146`).
  - `quality.viewDistance` culls distant gloomlings (`Enemies.ts:802`).
- **NaN safety.** Star shots reject non-finite input (`StarShots.ts:111`), the factory rejects non-finite spawn positions (`Factory.ts:184`), and `enemies/materials.ts` documents its NaN guards. This matters because one NaN pixel blacks out the frame through bloom, which was the old PC black-screen bug.
- **Flashing (owner's 3 Hz rule).** Intentional effects mostly respect it (bomber fuse ≤2.7 Hz, boss vulnerable flicker 2.5–2.9 Hz, turret orphan 2.9 Hz, dropped-heart blink 2.9 Hz). Exceptions are listed as bugs 1–3 and 10.

#### Unfinished or missing
- **Star Blaster and Comet Launcher cannot be earned in the story.** Only Creative (`Game.ts:859`) and party modes (`net/modes/Modes.ts:573`) hand them out. No chest or stand gives them.
- **The four factory bosses give no weapon reward** (`registry.ts:62`, `reward: null`), only 3 hearts. The later portal maps have no lasting payoff, and beating all bosses does not affect the ending.
- **No co-op boss fights / "Boss Raid".** It is mentioned only in a comment (`worlds/defs.ts:339`). `ScriptedBoss.snapshot()` and the seeded random stream were built for a co-op host broadcast, but nothing calls them. Bosses and mobs are local only; online players don't see each other's enemies.
- **No NPCs or branching dialogue.** All "dialogue" is sign boards, the altar dialog and cutscene subtitles. There are no quests beyond the shard count.
- **Combat VFX the owner asked for is only partly here.** Swing trails, sparks, a short hit-stop and shake exist. There are no slash meshes, no trauma-based shake model, no directional hit reactions on gloomlings, and no surface-specific impact effects.
- Bosses ignore the fist spin attack, so a fists-only player can hurt them only by stomping.
- The weapon comment says "keys 1–6" (`Weapons.ts:9`), but there are 8 slots.
- Shard COLLECTING animation (`Collectibles.ts:301-308`) is dead in practice: the shard cutscene hides the shard on its first frame (`shard.ts:57`).
- **Untested:** frame rate with many skinned mobs on a Chromebook; the touch attack and hold controls on real phones; boss balance.

#### Suspected bugs

> Verification tags were added by the report editor after an independent re-check. Severity in the tag is the verified one; the reader's own rating is left in the text.
1. **[Verified — medium, see B03]** **engine/worlds/bosses/hazards.ts:111 (with `update` at :314-332)**: the warning-circle rim pulse is `sin(uTime * (10 + uFill*14))`, where `uTime` is the Hazards object's total age, not the age of the warning. Because the frequency term multiplies an ever-growing time while `uFill` ramps from 0 to 1, the instantaneous frequency is ≈ `10 + 14·uTime/delay` rad/s. One minute into a fight with a 1.35 s Bomber fuse that is ≈ 630 rad/s (≈100 Hz), so the rim changes randomly every frame: a frame-rate flicker on every boss telegraph, Bomber fuse and shield-bash circle, getting worse the longer the session. It breaks the 3 Hz photosensitivity rule. Fix: use the warning's own `w.t` for the pulse, with a fixed ≤2.5 Hz frequency. *Medium, confirmed.*
2. **[Verified — low, see B13]** **engine/gameplay/enemies/mobs.ts:567**: when the Sniper's laser locks, it blinks as a square wave between intensity 2.2 and 1.2 with `sin(t*48)`, which is 7.6 Hz, for the 0.42 s lock window. It is bright (additive and bloomed) and breaks the 3 Hz rule. *Medium, confirmed.*
3. **[Verified — medium, see B02]** **engine/player/Character.ts:286** (combat feedback): after every hit the hero's whole model toggles visibility at `floor(real*24) % 2`, a 12 Hz on/off blink for the 1.3 s invulnerability (`tuning.ts:119`). This is a large on-screen element flashing at 4× the owner's limit. Fix: use a ≤3 Hz blink, or a tint or transparency pulse. *Medium, confirmed.*
4. **[Not confirmed on verification — see Section 10.3]** **engine/gameplay/enemies/Factory.ts:456-469**: a Creative boss fight sets the objective to "Defeat the <Boss>". Neither `bossDefeated` nor `removeBoss` (the Spawner's Clear) ever restores it, so after the fight the HUD keeps showing a stale "Defeat the Iron Titan" until something else changes the objective. *Low, confirmed.*
5. **[Verified — low, see B24]** **engine/gameplay/Enemies.ts:280 + :533 vs weapons/defs.ts:97**: a weapon hit makes a gloomling invulnerable for 0.3 s, but the Star Blaster fires every 0.2 s. `hit()` skips invulnerable gloomlings without counting a hit, so every second bolt visibly passes through the gloomling, which halves the weapon's damage against them. (Reachable in Creative with enemies on, and in party modes on the island.) *Low, confirmed.*
6. **[Verified — low, see B25]** **engine/gameplay/enemies/Mob.ts:56, 665**: a factory mob's hit invulnerability (`HIT_INVULN` 0.2 s) equals the blaster interval. While invulnerable, `takeHit` returns `true` without damage, so the bolt is used up silently. Against a mob that is closing in (a charging Rusher, a Bomber sprinting at 6.3 m/s), consecutive bolts arrive less than 0.2 s apart and some do nothing. *Low, likely.*
7. **[Verified — low, see B26]** **engine/worlds/bosses/Boss.ts:214-222**: bosses have no per-hit invulnerability, unlike gloomlings and mobs. The hammer slam calls `enemies.hit` twice, once for the head and once for the shockwave (`Weapons.ts:517-522`), and the comet's direct hit is followed by its blast (`StarShots.ts:246, 281`). So a boss takes 75+36 = 111 per hammer slam (125 with the Frost Hammer, ×2 when vulnerable) and 40+34 per comet, while a mob takes only the first hit. This is an unintended damage boost against bosses. *Low, confirmed.*
8. **[Not confirmed on verification — see Section 10.3]** **engine/gameplay/enemies/overlays.ts:257-261**: a dropped heart is consumed (with the `collect:heart` sound and effect) even at full health. It is also magnetised toward the player regardless of HP, so the player cannot save drops for later, unlike island hearts, which are only taken when hurt (`Collectibles.ts:419`). *Low, confirmed.*
9. **[Verified — low, see B27]** **engine/gameplay/Weapons.ts:357 + Signs.ts:163**: both modules act on the same interact press. The sword stand (-2.4, 112.4) is 3.65 m from the "Sunset Beach" sign (-3, 116), and the bow stand (75.2, 15.8) is 3.67 m from the "Sky Ruins" sign (72, 14); both use a 2.4 m range. Standing between them and pressing E takes the weapon and opens the sign dialog at the same time, while the prompt shows only "Read". *Low, likely.*
10. **[Not confirmed on verification — see Section 10.3]** **Smaller flicker issues**: the comet glow pulses in size at `sin(age*30)`, 4.8 Hz (`StarShots.ts:317`); the sniper laser shader has a 15 % flicker at `sin(uTime*41)`, 6.5 Hz (`Beams.ts:42`); the checkpoint lantern flicker has a 3.8 Hz component of ±6 % (`Checkpoints.ts:262`). Each is low amplitude but technically above 3 Hz. *Low, confirmed.*
11. **[Verified — low, see B28]** **engine/gameplay/enemies/Mob.ts:559-561 → :738**: a mob that falls into the sea or the void dies through `die(false)`, which still calls `host.drop()`. Any heart drop then spawns at the drowning spot, under water or in the void, where it cannot be reached (it expires after 14 s). *Low, confirmed.*
12. **[Verified — low, see B46]** (One verification pass rated this a non-issue because clients are already fully trusted; another confirmed it as low. Listed as low.) **StarfallGame.tsx:78 + engine/Game.ts:417-440**: `window.__starfall` (including `dev.spawn`, `dev.damage` and `dev.clear`) is exposed in production builds. Anyone with devtools can spawn bosses or kill enemies; in online party modes this is an easy cheat. *Low, confirmed.*

#### Weaknesses and improvement ideas (ordered by value)
1. **Fix the flashing issues first (bugs 1–3, 10).** The school audience makes the owner's 3 Hz rule a hard requirement. Drive each pulse from its own age and clamp every blink frequency in one shared helper (for example `safePulse(t, hz ≤ 2.5)`).
2. **Give the late game a payoff.** Put the Star Blaster and Comet Launcher in the Iron Titan and Plasma Overlord chests (`registry.ts` `reward`). Add a post-game reward or Beacon variation for beating all six bosses, and show boss and spark completion on the victory screen.
3. **Unify hit invulnerability.** Move "one blow per swing per target" into `Enemies.hit`: tag each `WeaponHit` with a swing id and let each target ignore repeat ids, instead of time-based invulnerability. That fixes bugs 5–7 together and makes the damage rules the same for gloomlings, mobs and bosses.
4. **Let the fist spin damage bosses** (a small amount), or say clearly in the boss intro that fists only work by stomping.
5. **Build the co-op boss / "Boss Raid" mode on the existing pieces** (`ScriptedBoss.snapshot()`, the seeded random stream, `BOSS_IDS`). It is on the owner's list and the deterministic design already supports it. Until then, online players can't fight bosses together.
6. **Richer combat feedback** (owner's list): slash ribbon meshes, a trauma-based shake that adds up across hits, directional hit flashes, per-surface impact sounds and sparks, and stronger hit-stop on finishers (slash 3, slam, charged arrow). Add a setting to turn hit-stop off for accessibility.
7. **Story depth at low cost.** Add one or two villager NPCs, using the existing `showDialog` and gesture systems, who hand out shard hints (`ShardDef.hint` exists but is never shown in this area). Optionally make the 3/5-shard boss gates part of the narrative.
8. **Performance on Chromebooks.** Test with 10+ skinned mobs. If it is slow, cap concurrent factory mobs per preset (currently 40 everywhere), share materials where per-instance uniforms aren't needed (turrets), and reduce animation LOD distances on LOW.
9. **Smaller fixes.** Restore the objective after Creative boss fights (bug 4); only magnetise dropped hearts when hurt (bug 8); make interact prefer one target (bug 9); skip heart drops on drowning (bug 11); gate `window.__starfall` behind a dev flag (bug 12); fix the "1–6" comment.

---

### 6.4 The island: terrain, zones, vegetation, sky and lighting

#### Overview

Starfall's main world is one hand-shaped tropical island. Its playable land is roughly 320 m across (land reaches up to 161 m from the centre, the hard play radius is 168 m, and the world square is ±200 m). The island sits in an open sea with sea stacks offshore and a sky that changes as the story moves along. Everything is procedural code; there are no imported terrain or tree assets.

- **Terrain:** a deterministic height function. It uses seeded noise plus hand-placed shapes for the plateaus, ramps, bays and a summit cone.
- **Zones:** eight named zones are built on that terrain, each from code-generated props (piers, houses, a windmill, a shipwreck, a ruined tower, a waterfall, a lake shrine and the summit beacon).
- **Vegetation:** about 3,600 trees, rocks and plants are scattered on top, plus a streaming grass carpet.
- **Lighting:** the time of day is tied to story progress. With 0 shards found it is golden dusk; it gets darker with each of the 7 shards and becomes full night with a moon and aurora. Finishing the game turns it to dawn.
- **Sky:** a single shader dome draws the sky, with a real star field and shooting stars. The sky also drives the scene's reflections.

All of this lives under `engine/world/` (about 40 files, about 13,600 lines). The bloom, colour grade and GPU-safety post chain is in `engine/fx/PostFX.ts`. Unless noted, paths below are relative to `components/games/starfall/`.

#### Features and mechanics

**Terrain shape** (`engine/world/heightfield.ts`)
- `heightAt(x, z)` returns height in metres. Sea level is 0 and the highest point is 24.5 m at the Beacon Summit (offline probe: peak at about (-2.1, -68.8)).
- `baseHeight` (238–317) builds the island from layered noise:
  - a falloff radius of about 158 m, giving about 59,400 m² of land;
  - cliffs on the north coast and a gentle beach on the south;
  - a bay for Wreck Cove;
  - a long slope at Sunset Beach;
  - the hand-placed features below.
- **Mesa:** a box at (-66, -68), 40 × 28 m, top at 16 m.
- **Ruins plateau:** at (88, 6), radius 17, top at 8 m.
- **Flat village pad:** at (4, 52), radius 24, height 3.4.
- **Summit cone:** at (0, -60), radius 52, top at 22.5.
- **Ramps:** two ramps carve walkable routes, one up the mesa ((-104,-44) to (-88,-66)) and one onto the ruins ((62,19) to (84,7)).
- **Paths:** six path polylines (198–211) flatten and wear the ground into dirt trails between zones.
- **Lakes:** Mirror Lake at (62, -66), r 19, and the falls pool at (-64, -42), r 9. Their water levels are computed when the module loads (320–327) and come out at 2.2 m and 2.4 m.
- **Query functions:**
  - `normalAt`, `slopeAt` and `pathWeight`;
  - `waterLevelAt`, which returns the sea or lake surface;
  - `surfaceAt`, which returns water, rock (slope > 0.32), dirt (on paths), sand (below about 1.9 m plus noise) or grass.
  - `surfaceAt` is used outside the world folder for footstep dust (`fx/dust.ts:15`, `fx/playerFx.ts:105`), collision surface tags (`engine/collision.ts:279`), wall-run surfaces (`player/control/wall.ts:85`) and ragdoll impacts.

**Zones** (`ZONES`, heightfield.ts:159–168). Each zone has a centre, a radius and a display name, which the HUD and map use.

| Zone | Centre | r | Ground height | Main content |
|---|---|---|---|---|
| Sunset Beach | (0,124) | 32 | 1.7 (spawn) | Spawn, pier with two gaps, fishing hut with a climbable roof, bobbing rowboat, sword stand |
| Meadow Village | (4,52) | 30 | 3.35 | 4 houses with walkable roofs, well, windmill climb to 11.2 m, market, 6 lamp posts, hammer stand |
| Whispering Wood | (-84,24) | 40 | 6.75 | Giant mushroom spiral, bounce pad (launch 14), spore clusters |
| Sky Ruins | (86,8) | 30 | 9.2 | 16 m tower with a lift, a slider and a spinning disc, bow stand |
| Mirror Lake | (62,-66) | 30 | 2.2 water | Islet shrine, jetty, 11 sinking lily pads |
| Silver Falls | (-64,-56) | 32 | 11.3 | Falls from the 16.2 m mesa lip, a ledge behind the curtain, stepping stones |
| Beacon Summit | (0,-60) | 34 | 24.5 | Plaza, 7 pillars, altar, the beacon that ignites at the end |
| Wreck Cove | (98,80) | 28 | -0.8 | 17 m shipwreck, climb to the crow's nest at 12 m |

**Landmark contract** (`engine/world/level.ts`)
- Every gameplay anchor is fixed here, and the header calls them "the contract":
  - the spawn at (0, 118), facing π;
  - the pier, windmill, houses, well and grove pad;
  - the ruins tower, falls geometry, islet, wreck and beacon;
  - the three weapon stands: sword (-2.4,112.4), hammer (4.1,50.6) and bow (75.2,15.8).
- **Shards:** there are 7 (`TOTAL_SHARDS`): Tideglass, Windcaller, Sporelight, Skystone, Veilwater, Mirror and Driftwood, each with a hint.
- **Other anchors:** 8 checkpoints, 16 enemy spawns (3 of them big), 9 signs with control text per input device (keyboard/mouse, gamepad, touch), 9 spark trails and 6 heart pickups.
- **Clearings:** areas where vegetation is not allowed.
- The zone builders, the vegetation and gameplay all read from this one file.

**Zone props** (`engine/world/zones/*`)
- Each zone is a builder function. `ZoneKit` (`zones/kit.ts`) merges a zone's static boxes, cylinders and custom geometry into one mesh per material, adds a collider per solid, and registers "glow" materials as anchors for local lights.
- `zones/index.ts` runs the builders in this order: beach, village, cove, forest, ruins, falls, lake, beacon. If one throws, it is logged and skipped, so one broken zone does not kill the island.
- **Moving parts** are driven in `update` with `collision.move` and the game clock:
  - the windmill sails (0.45 rad/s);
  - the moored rowboat's bob;
  - the forest bounce pad, a squash spring with k 160 and damping 9;
  - the lily pad dips (k 60, damping 7);
  - the three ruins movers: a lift that waits 2.2 s and travels 3.0 s from 5.04 to 11.2 m, a slider that waits 1.8 s and travels 2.6 s, and a disc that spins at 0.5 rad/s;
  - the ruins rune pulse;
  - the falls mist;
  - the beacon's 3-second ignite (light, beams sweeping at 0.55 rad/s, and a sprite).
- `setSockets` is called when the shard count changes, so the beacon altar shows the collected gems.

**Vegetation** (`engine/world/Vegetation.ts`, `engine/world/veg/*`)
- There are 17 species, all built from code geometry:
  - trees: oak, linden, pine, palm;
  - plants: shrub, bush, fern, flower, tall grass, reed, heather, mushroom;
  - ground objects: two boulders, a pebble rock, a log, driftwood.
- **Placement:** a seeded scatter (seed 2024) makes a 3.4 m pass for large items and a 1.7 m pass for medium ones over a radius of 160 m. Biome rules decide what grows where:
  - forest density, highland pines and coast palms;
  - lake reeds, sand driftwood, and clumping noise for groves and flower fields.
- The per-point ground cover in `veg/site.ts` copies the terrain splat rules, so plants never grow on paths, sand or steep rock.
- An offline probe counted 3,588 instances before retirement, for example 182 pines, 158 oaks, 989 tall grass clumps and 483 ferns.
- On the first update, `settle()` removes any instance that pokes through zone props (`veg/blockers.ts`), because the scatter runs before the zones exist.
- **Collisions:** tree trunks are cylinders (r 0.25–0.5), and boulders and logs are solid. The player collides with them.
- **Rendering** (`veg/batch.ts`): the world is split into 48 m chunks, 8 × 8 over ±192 m. Each frame, the 64 chunk spheres are tested against the camera frustum and the shadow range, and each instance goes into one of three groups:
  - **near:** full detail and casting shadows, within shadow radius + 14 m of the player;
  - **mid:** full detail without shadows;
  - **far:** low-detail trees beyond 95 m.
- Lists are rebuilt only when visibility changes or the player moves more than 2 m (or the camera more than 4 m).
- **Materials** (`veg/materials.ts`): wind sway, distance fade bands, player push, leaf translucency, alpha-to-coverage with mip fixes, moss on rocks, and a near-camera dissolve between 0.8 and 2.6 m so leaves never fill the screen.
- **Grass** (`veg/grass.ts`): a streaming carpet of 8 m tiles with 20×20 sub-cells. Each tuft is 8 blades of 3 triangles (24 tris).
  - Full density is kept within 11 m, falling to 12% at range.
  - Generation is capped at 2.5 ms per frame.
  - Grass takes its colour from the terrain grass texture, so it blends in. It sways in the wind and bends away from the player.
  - Tuft caps by preset: low 4,860; medium 16,440; high 42,200; ultra 84,280.

**Time of day as story** (`engine/world/Environment.ts`, `env/atmosphere.ts`)
- `EVENING` (atmosphere.ts:428–437) is indexed by shards found: dusk, a dusk/sunset blend, sunset, twilight, a twilight/night blend, then night three times.
- `isleLook` (Environment.ts:218–229) chooses the preset:
  - a scripted look in cutscenes;
  - blue hour (`EVENING[3]`) on the title and loading screens;
  - dawn after completion;
  - at least blue hour in Creative mode;
  - otherwise `EVENING[shards]`.
- Changes blend over 14 s (2.5 s from the title screen), except when coming from the menu, which cuts.
- **The night is designed to stay readable:** the moon's light is 1.25 with hemisphere fill 1.55, exposure rises to 1.4, and the aurora appears at 0.7.
- **Sun-to-moon handover:** the light dims by up to 80% and swings direction between t 0.3 and 0.7 of the blend, so shadows never snap.
- **Other maps:** `MAP_PRESETS` provides looks for the portal maps (rift, frost, volcanic, sky, neon, glitch), each with its own fog scale.

**Sky** (`env/sky.ts`, `env/starfield.ts`, `env/meteors.ts`)
- **The dome** is one shader, drawn last (renderOrder 1000) at depth 0.99999 so early-z skips covered pixels. It draws, in one pass:
  - the base: gradient, sun halo, the belt of Venus and a baked Milky Way texture (640×160);
  - the aurora, at bearing 84 and switched off on low;
  - the moon, shaded as a sphere with radius 0.034 rad;
  - the sun disc, procedural clouds, and a horizon fog band that matches scene fog.
- **The star field** is one instanced, additive draw call. Star counts are 1,600 / 3,600 / 5,600 / 8,000 by preset.
  - Magnitudes run from 1.4 to 6.6, and stars thicken toward the Milky Way band.
  - There are 9 named bright stars and three made-up constellations: the Falling Star at azimuth 42°, elevation 30°; the Lantern at (255°, 24°); the Crown at (205°, 47°).
  - There is also a blue cluster of 9 stars.
  - Stars twinkle slowly (0.08–0.38 Hz).
- **Shooting stars** use a pool of 4.
  - One appears every 10–25 s, with a 15% chance of a quick follow-up.
  - 70% launch where the player is looking.
  - One in 7 is a slower golden "starfall".
  - They are disabled when the stars are faded out.
- **Reflections:** the sky is rendered into a 128-size PMREM environment map for all PBR reflections. It is refreshed up to 12 times per blend, at least 0.4 s apart.

**Scene lighting**
- One directional sun or moon light with a follow-shadow frustum snapped to texels, plus a hemisphere light.
- **Baked terrain shadow** (`env/heightGrid.ts`): a 320² sun-visibility map marched across the heightfield (step 0.7 + 0.055·t, reach up to 240 m, soft penumbra 0.075).
  - It is baked 24 rows per frame and cross-faded between two textures as the sun moves.
  - It darkens terrain, water and vegetation in mountain shadow beyond the real shadow-map range (`env/shaderUtil.ts`).
- **The "air" system** (`env/air.ts`) patches three.js's global fog and lighting shader chunks, which gives every standard material:
  - fog that thins with height;
  - a sun or moon glow in the fog;
  - a rim light on skinned characters, so the hero reads at night.
- **Local lights** (`env/localLights.ts`): a pool of point lights (0 on low, 3 on medium, 6 on high/ultra) attached to the nearest lantern glow anchors within 46 m. They have a gentle flicker (0.81 and 1.32 Hz) and fade in and out. They cast no shadows.

**Water** (`env/water.ts`)
- A 240 m inner sea grid with 120 segments. Three swell waves fade out from 170 m, and a flat outer ring reaches 1,300 m.
- Lake discs.
- The shader:
  - one to three scrolling normal layers by quality;
  - depth tint from a height texture;
  - foam lines at the shore (medium and up);
  - fresnel reflection of the environment map;
  - a discard where the sea is under a lake.
- The terrain shader adds a wet band and caustics within 90 m.

**Terrain rendering** (`env/terrain.ts`)
- 8×8 chunks:
  - 37 land chunks at 48 segments, 4,608 triangles each;
  - 27 seafloor chunks at 12 segments, merged into one `terrain-seafloor` mesh;
  - the edges are stitched to avoid cracks.
- Each vertex stores splat weights (sand, dirt, rock), macro brightness, cavity AO from 2 m and 6 m sample rings, and lushness.
- The fragment shader blends grass, sand and dirt planar layers with anti-tiling, triplanar rock, height-based blending, the wet band, caustics and the baked sun visibility.
- Shadows use `shadowSide = BackSide`.
- **Sea stacks** (`env/seaStacks.ts`): 11 rock pillars 200–300 m out, merged into one mesh that uses the terrain material.

**Post-processing** (`engine/fx/PostFX.ts`)
- The chain runs in half-float HDR: render, then UnrealBloom (strength 0.38, radius 0.6, threshold 1.1, knee 0.6), then a colour grade that blends from evening to night by `env.night` and adds a vignette, then OutputPass (ACES), then FXAA.
- A NaN/Inf scrub caps bloom input at 64, so one bad pixel cannot blow out the frame.
- **Black-frame safety ladder:** the game probes 8 frames, 500 ms apart. If it sees black frames, it steps down through safe levels 0–3, and remembers the level per GPU in localStorage (`starfall:gpu-safe:v1`).
- The low preset has no composer at all.

#### Controls

The world itself has no controls. It reacts to player movement and settings:
- **Moving:** moving the player streams grass tiles, re-routes vegetation and moves the shadow frustum. It also triggers the lily pad dips, the bounce pad (landing on it launches the player to about 14 m) and the grass push.
- **Riding:** the player rides the moving ruins platforms and the windmill climb.
- **Settings:** the graphics preset changes the world's rendering. The presets come from `engine/settings.ts`:
  - **low:** pixel ratio 1, no shadows, grass 0.3 / 28 m, foliage 0.55, view 260 m, water 0, no sky aurora, no local lights, no post-processing;
  - **medium:** pixel ratio 1.25, shadow map 1024 at radius 36, bloom, grass 0.6 / 40 m, foliage 0.8, view 340 m, water 1;
  - **high:** pixel ratio 1.5, shadow map 2048 at radius 44, MSAA 4, grass 1 / 52 m, foliage 1, view 420 m, water 2;
  - **ultra:** pixel ratio 2, shadow map 4096 at radius 56, grass 1.4 / 64 m, view 500 m.
- **Fog** distance follows view distance × the map's fog scale. Fog near is 0.2 × far on the island.
- **The signs** in `level.ts` show control hints for keyboard/mouse, gamepad and touch.

#### Architecture

- `Game.ts` creates the `Environment` first, then the zones, then `Vegetation`, and disposes them in reverse.
- **`Environment.init`** builds, in order:
  1. the `HeightGrid` (385² heights, yielding every 40 rows so loading stays responsive);
  2. a synchronous first sun bake;
  3. the terrain chunks;
  4. the water;
  5. the sea stacks;
  6. the sky dome;
  7. the sun and hemisphere lights;
  8. the fog;
  9. a quality sync;
  10. the atmosphere;
  11. the first PMREM refresh.
- **`Environment.update`** runs each frame: sky, follow the story preset, advance the blend, the incremental bake, quality sync, push air uniforms, then local lights.
- **Atmosphere:** `Atmosphere` is a plain data object (colours, light, fog, exposure, stars, aurora, and so on) with `lerpBetween`. Presets are constants.
- **The `air` patch** is installed globally on `THREE.ShaderChunk` and `UniformsLib.fog`. It is reference-counted, and all materials share one `Float32Array(20)` uniform, packed as 5 vec4s.
- **Single source of truth:** height and zone queries are pure functions of position. The same `heightAt` drives:
  - rendering, through a GPU grid sampled from `HeightGrid`;
  - collisions, the AI and the camera;
  - the minimap, which `Game.getMapImage` renders at extent WORLD_HALF × 0.86.
- **Vegetation:** the scatter outputs plain records. `batch.ts` owns the InstancedMesh pools and chunk masks. `grass.ts` is independent and streams around the camera.
- **Zones** know nothing about each other. They share helpers from `zones/beach.ts` (place, beams, ropes, crates, lanterns, gable roofs, hulls, rowboats) and `ZoneKit`.

#### Files

| path | lines | purpose |
|---|---|---|
| engine/world/heightfield.ts | 402 | Height function, zones, lakes, paths, surface types, play radius |
| engine/world/level.ts | 261 | Landmark contract: spawn, shards, checkpoints, enemies, signs, stands, trails, hearts |
| engine/world/Environment.ts | 428 | Owns terrain, water, sky, lights, fog, story-driven time of day, quality sync |
| engine/world/Vegetation.ts | 387 | Species table, scatter, colliders, settle, per-frame culling, grass driver |
| engine/world/env/atmosphere.ts | 646 | Atmosphere data, blend, island and map presets, EVENING ladder |
| engine/world/env/sky.ts | 317 | Sky dome shader, moon, aurora, clouds, PMREM env map |
| engine/world/env/skyShared.ts | 83 | Shared sky directions, galaxy frame, cloud and clip GLSL |
| engine/world/env/starfield.ts | 433 | Instanced star field, named stars, constellations, Milky Way bake |
| engine/world/env/meteors.ts | 185 | Shooting-star pool |
| engine/world/env/air.ts | 130 | Global fog, glow and rim shader patch |
| engine/world/env/localLights.ts | 212 | Pooled point lights for lantern anchors |
| engine/world/env/heightGrid.ts | 220 | Height grid and incremental sun-visibility baker |
| engine/world/env/terrain.ts | 506 | Chunked terrain mesh and splat shader |
| engine/world/env/water.ts | 292 | Sea and lake meshes and shader |
| engine/world/env/seaStacks.ts | 115 | Offshore rock pillars |
| engine/world/env/shaderUtil.ts | 13 | Baked sun-visibility shader injection |
| engine/world/veg/batch.ts | 277 | Instance pools, chunk routing near/mid/far, density, retire |
| engine/world/veg/scatter.ts | 341 | Seeded two-pass placement with biome rules |
| engine/world/veg/grass.ts | 543 | Streaming grass tiles |
| engine/world/veg/ground.ts | 161 | Cached height, slope and path/trail distance fields |
| engine/world/veg/site.ts | 145 | Ground cover and biome weights per point |
| engine/world/veg/blockers.ts | 60 | Gathers zone solids so plants avoid them |
| engine/world/veg/materials.ts | 261 | Wind, fade, push, translucency, dissolve shaders |
| engine/world/veg/species.ts | 785 | Geometry builders for the 17 species |
| engine/world/veg/geo.ts | 355 | Low-level geometry helpers |
| engine/world/veg/rng.ts | 45 | Seeded RNG |
| engine/world/zones/index.ts | 79 | Builds all zones, error isolation, sockets |
| engine/world/zones/kit.ts | 300 | Geometry merging, colliders, glow-light anchors |
| engine/world/zones/beach.ts | 774 | Pier, hut, boats, lanterns; shared prop helpers |
| engine/world/zones/village.ts | 539 | Houses, well, windmill, market, fences |
| engine/world/zones/cove.ts | 442 | Shipwreck and crow's-nest climb |
| engine/world/zones/forest.ts | 390 | Mushroom spiral, bounce pad, spores |
| engine/world/zones/ruins.ts | 462 | Ruined tower with lift, slider and disc |
| engine/world/zones/falls.ts | 481 | Waterfall, ledge, stepping stones, mist |
| engine/world/zones/lake.ts | 337 | Islet shrine, jetty, lily pads |
| engine/world/zones/beacon.ts | 365 | Summit plaza, altar gems, ignite sequence |
| engine/fx/PostFX.ts | 481 | Bloom, grade, FXAA, NaN scrub, GPU safety ladder |

#### Graphics and performance notes

- **Draw calls are kept low:**
  - the sky is 3 calls (dome, stars, meteors);
  - each zone is one mesh per material;
  - vegetation is one InstancedMesh per species per route (near, mid, far);
  - the seafloor is merged into one mesh.
- **Rough triangle budget:**
  - terrain about 170k triangles on land;
  - trees 675–1,061 tris each at full detail (125–434 at far LOD);
  - grass up to 84k tufts × 24 tris on ultra, which is about 2M triangles at worst. That is the biggest GPU cost on ultra.
- **Startup costs:** the scatter takes about 300 ms on the CPU at load (measured in node). The first full sun bake and the first PMREM refresh are synchronous during load.
- **Fragment cost:** every lit material pays for the patched air chunk, plus every point light in the scene (see bug 1).
- **Shadows:** PCF, with softness 0.14–0.17 and the radius clamped to 1.5–4. The near vegetation set casts shadows regardless of the frustum.
- **Frustum culling:** off on the sea (`frustumCulled = false`), and the sea is a 1,300 m ring.
- **Camera:** far plane 900 m. The renderer uses ACES tone mapping and `PCFShadowMap`. The automatic quality controller in `Game.ts` scales the resolution dynamically.

#### Unfinished or missing

- **Bigger island:** the island size is fixed. Many constants assume ±200 m (see Weaknesses), so growing the island is a coordinated change, not one constant.
- **Spark singles:** `SPARK_SINGLES` (`engine/world/level.ts:239`) is an empty array. Single spark pickups were planned but none are placed.
- **Unused helper:** `offLimits` (`engine/world/veg/site.ts:143`) exists but is never called. The play-radius and clearance check it describes is done elsewhere, or not at all.
- **Glow lights in two zones:** the forest spores and the ruins runes use glow-like materials but register no local lights, because only the string material `'glow'` is picked up (`zones/kit.ts:199`).
- **Grass and placed blocks:** grass does not react to blocks placed later in Build mode, so tufts can poke through player builds.
- **Star counts:** the shipped `STAR_COUNTS` are 1,600 / 3,600 / 5,600 / 8,000, but the owner's earlier brief gave 1,500 / 3,200 / 5,000 / 6,500. One of the two is out of date.
- **Work noted as lost or pending in past conversations, with no trace in the world code:**
  - a wider model overhaul;
  - a village and props rework;
  - letting the portal maps be used in online play;
  - further LOD and automatic-quality performance work.

#### Suspected bugs

> Verification tags were added by the report editor after an independent re-check. Severity in the tag is the verified one; the reader's own rating is left in the text.

1. **[Verified — low, see B29]** **engine/world/zones/beacon.ts:89** (also gameplay/Checkpoints.ts:156, build/Building.ts:142, engine/world/env/localLights.ts:15)
   - **Description:** point lights outside the local-light pool are always in the scene: the beacon's PointLight (intensity 420, range 90) is visible from load, and Checkpoints and Building each add two.
   - **Failure scenario:** on low, where the pool promises "no local lights", 5 point lights are still in the scene. That becomes 8 on medium and 11 on high/ultra. three.js evaluates every visible light per lit fragment even at intensity 0, so the low preset pays for 5 point lights on every material.
   - **Severity:** medium. **Confidence:** confirmed.
2. **[Not confirmed on verification — see Section 10.3]** **engine/world/Environment.ts:256–262** (with worlds/Worlds.ts:164, 340)
   - **Description:** `setAtmosphere(map, 0)` is called on every map travel. With 0 seconds, `blendTo` runs a full synchronous 320² sun bake and a PMREM refresh.
   - **Failure scenario:** every portal trip and return has a frame hitch. The terrain bake is wasted on portal maps that do not use the island terrain.
   - **Severity:** low. **Confidence:** confirmed.
3. **[Not confirmed on verification — see Section 10.3]** **engine/world/veg/batch.ts:146–153**
   - **Description:** `setDensity` hides instances by rank, and also disables their colliders.
   - **Failure scenario:** in online play, a player on low (foliage 0.55) walks straight through trees that a high-preset player sees and bumps into. Remote players appear to ghost through trunks.
   - **Severity:** low. **Confidence:** confirmed.
4. **[Not confirmed on verification — see Section 10.3]** **engine/world/env/atmosphere.ts:77–88**
   - **Description:** the doc comment says `lerpBetween` is safe when `this` is `a` or `b`. When `this === b`, the colour lerp reads `b` after it has already been overwritten.
   - **Failure scenario:** a future call like `x.lerpBetween(y, x, t)` gives wrong colours. Current callers do not do this, so the bug is latent.
   - **Severity:** low. **Confidence:** confirmed (latent).
5. **[Not confirmed on verification — see Section 10.3]** **engine/world/zones/falls.ts:461**
   - **Description:** the mist puff count (70 × clamp(particles / 2500, 0.4, 1.4)) is fixed when the zone is built.
   - **Failure scenario:** changing the particle quality in settings does nothing to the waterfall mist until the page is reloaded.
   - **Severity:** low. **Confidence:** confirmed.
6. **[Not confirmed on verification — see Section 10.3]** **engine/world/zones/beacon.ts:147**
   - **Description:** the flame flicker includes `sin(t*23)`, which is about 3.66 Hz on an emissive flame scale (±0.08 on 1.9).
   - **Failure scenario:** this is above the project's 3 Hz flashing guideline. It is a small scale wobble rather than a brightness flash, so it may be acceptable.
   - **Severity:** low. **Confidence:** possible.
7. **[Not confirmed on verification — see Section 10.3]** (Hygiene only: `SPARK_SINGLES` is used as an empty hook.) **engine/world/veg/site.ts:143, engine/world/level.ts:239, engine/world/heightfield.ts:237**
   - **Description:** dead or misleading code. `offLimits` is unused, `SPARK_SINGLES` is empty, and the comment on `baseHeight` says "exported for tools only" but the function is not exported.
   - **Failure scenario:** a future contributor or AI trusts these and builds on code paths that do nothing.
   - **Severity:** low. **Confidence:** confirmed.

#### Weaknesses and improvement ideas

**Weaknesses**
- **Island size is hard-coded in many places.** Changing it means editing all of these together:
  - `heightfield.ts`: the `baseHeight` radii (158, 122, 150, 132, 152, 88, 118, 108, 130) and `PLAY_RADIUS`;
  - the vegetation and ground grids: the `GroundCache` N = 385 (`veg/ground.ts`, must match `GRID_N`), the vegetation chunk grid (48 m × 8 = ±192 m), and the scatter's HALF 166 and radius 160;
  - the map extents: `Game.getMapImage` and `getMapInfo` (WORLD_HALF × 0.86) and the world map;
  - the water: the sea inner size 240 m and the swell fade at 170 m;
  - the shaders: the bake and terrain sun visibility, both tied to WORLD_HALF;
  - elsewhere: the sea stack radii (200–300 m) and the network limit `LIMIT_XZ = 2400 + WORLD_HALF`.
- **The `direct` colour check is fragile.** `Environment.applyAir` (Environment.ts:337) decides whether to apply output colour conversion with `renderer.getRenderTarget() === null`. That only works because PostFX leaves the composer's read buffer bound (PostFX.ts:336). A refactor of either file can silently break the fog colours.
- **The near vegetation route ignores the frustum** (batch.ts:195–198). Roughly 100 extra trees are drawn every frame, even behind the camera. This is partly on purpose, for shadows, but costly.
- **The low preset has no anti-aliasing, colour grade or vignette**, so it looks very different from medium rather than just cheaper.
- **On low, the sea stacks are never seen:** they sit beyond low's 260 m fog.
- **The sea, sky and star field are still drawn on portal maps** that do not need them.
- **The seeded `rng` helper is copied in four zone files** instead of being imported from `veg/rng.ts`.
- **Local lights are only registered for the string material `'glow'`**, so forest and ruins glows stay unlit.

**Improvements**
- Put the island size in one `WORLD` config: half size, grid resolution, chunk counts, play radius and map extent. Derive `GRID_N`, the `GroundCache` N, the vegetation chunk grid, the scatter radius, the sea size and the bake resolution from it. This is the prerequisite for the bigger island that was asked for. That island also needs:
  - new `ZONES`, `PATHS` and level anchors;
  - attention to the 64-chunk visibility mask in `batch.ts`, which would overflow;
  - attention to the memory of the 385² grids.
- Put the beacon, checkpoint and building point lights into the `localLights` pool (or add them only when needed), so low really has zero point lights.
- Skip the terrain bake when travelling to a map without island terrain, and spread the PMREM refresh over a few frames.
- Keep vegetation colliders independent of the quality density, so collisions match between players.
- Make the falls mist read the particle setting live.
- Frustum-test the near route for drawing, and keep a separate shadow-only list.
- Pass "output to screen or not" explicitly from PostFX instead of reading the render target.
- Give low a cheap FXAA and the grade pass (one full-screen pass) for a consistent look.
- Hide the sea, sky and meteors on portal maps that supply their own backdrop.
- Re-tile grass around placed blocks.
- Delete `offLimits`, fill or remove `SPARK_SINGLES`, and fix the `baseHeight` comment.
- Share one `rng` module.

---

### 6.5 Portal maps, arenas and bosses

#### Overview

Besides the main island (Starfall Isle), the game has six **portal maps**. Each one is a separate level that you reach by walking through a stone arch on the island. Every map is a linear route that leads to a circular boss arena. At the top sits one boss.

- The first two bosses (Gloom King, Frost Golem) are hand-written classes. Each guards a chest that holds a unique weapon.
- The other four (Iron Titan, Vortex Weaver, Plasma Overlord, Void Stalker) are "scripted bosses" made by the Enemy Factory. They drop hearts instead of a weapon.

All six maps live far away from the island in the same three.js scene, about 2400 m out on the X and Z axes. A map is built only when you arrive. It is built behind a fade to black and thrown away completely when you leave. Only one map exists at a time.

The **Map Manager** is the `Worlds` class in `engine/worlds/Worlds.ts`. It handles:
- the arches on the island and their unlock rules;
- the fade travel and the build/dispose of each map;
- checkpoints and the boss-arena trigger;
- the intro cutscene hook and rewards;
- an "arena mode" that lends a map to the online party modes (Infection, Juggernaut Chaos, Gun Game).

A map has two halves:
- a data half, `MapDef` in `worlds/defs.ts`: where things stand;
- a code half, `MapSpec` in `worlds/registry.ts`: the builder function, boss factory, reward and telegraph colours.

To add a map you need four things: a MapDef, a registry entry, a builder file, and an atmosphere preset in `world/env/atmosphere.ts` `MAP_DEFS`.

All paths below are relative to `components/games/starfall/engine/`.

#### Features and mechanics

**Progress and unlocks** (working)

| Map | Name | Unlocks after | Boss | Reward |
|---|---|---|---|---|
| rift | Shadow Rift | 3 star shards | Gloom King | Starblade |
| frost | Frost Peak | 5 star shards | Frost Golem | Frost Hammer |
| volcanic | Ancient Volcanic Ruins | Gloom King beaten | Iron Titan | hearts |
| sky | Floating Sky Isles | Gloom King beaten | Vortex Weaver | hearts |
| neon | Neon Metropolis | Frost Golem beaten | Plasma Overlord | hearts |
| glitch | Glitch Grid | Frost Golem beaten | Void Stalker | hearts |

- **Sealed arches.** A sealed arch shows a dark, slow shimmer, and an invisible wall (a collider tagged `portal-seal`) blocks it. Walking up to one shows a "The arch is sealed" toast with the unlock rule, at most once every 5 s.
- **Unlocking.** When a shard is collected or a boss falls, the matching arch wakes after the next cutscene. It plays a toast with a hint for finding it (`archHint` in the registry).
- **Compass.** On the island, the HUD compass points at every unlocked arch whose boss has not been beaten. On a map it points at the boss and the exit arch. (working)

**Travel** (working)
- Walking into an open arch starts a trip: control is disabled, the screen fades out over 0.45 s, the map is built, the player is teleported, then it fades in over 0.6 s.
- A 1.2 s cooldown stops you bouncing straight back.
- The player arrives at checkpoint 0, or 3.2 m in front of the exit arch. Health is reset, ragdoll is cancelled, the camera snaps behind, the atmosphere preset switches, minions are cleared, the music changes to "explore", and `world:travel` is emitted.
- If building the map throws an error, the half-built map is freed. A "The portal flickered out" toast appears and the player is sent back to the island.
- The Travel menu in the pause screen (Game.ts:581-644) can also start a trip. It refuses with "A boss fight is on..." during a fight.

**Checkpoints** (working)
- Every map except Shadow Rift has a second checkpoint: a rune stone with a sprite that lights up when you pass within 2.2 m (vertical difference under 2 m).
- Respawn order after death (Game.ts:947) is: mode spawn, then the map's current checkpoint, then the island checkpoints.
- Falling below the map's `killY` (centre.y minus 26 to 41 m) kills the player (Game.ts:1155).

**Guards** (working): each map places 3 kinds of Enemy Factory mobs (non-aggressive patrols with leashes) on every visit. In Creative mode they appear only if Creative enemies are switched on.

**Boss arena** (working)
- Entering the MapDef's arena circle (radius 14.5 to 17 m) starts the fight.
- On the first visit, the `boss` cutscene plays. The cutscene index is the position in `BOSS_IDS`, an append-only list. `bossIntro()` in Worlds.ts:261 frames the boss's head (`spec.head`), and the roar wakes it.
- On later visits the boss wakes at once.
- Dying mid-fight resets the boss (the `player:respawn` listener calls `restartFight`).
- On defeat the save records the boss, time slows (0.25 for 0.6 s), a single 0.5 s white flash plays, hearts drop or the reward chest appears, and new unlocks are announced.

**Reward chest** (working): `worlds/chest.ts`.
- Opens when you touch it, or with the interact key within 2.4 m.
- Grants the weapon, emits `chest:open`, bursts, and floats the weapon up before fading it over 3 s.
- It is shown already open if you own the weapon.

**Arena mode for online rounds** (working in code; untested with 2 or more clients)
- `Modes.ts:534-554` calls `worlds.setArena(true)` while the local player is in a round. It travels everyone to the host's chosen map (`ARENAS` in `net/modes/defs.ts:96` includes all six maps plus the island).
- `clearStage` removes the guards and marks the boss dead without saving it, and hides the chest. Portal, checkpoint and arena checks are skipped.
- Spawn slots come from `modeSpawns(map)`: 8 points per map on two rings (`ringSpawns` in defs.ts), facing the centre.
- The map code goes over the network as an index into `MAP_CODES` (protocol.ts:146, RemotePeer.ts:231).
- Knockout uses its own separate arena (`buildArena`), not these maps. The older "every mode on every map" support was lost and has not been rebuilt.

**Online co-op boss fights** (unreachable/unfinished): `ScriptedBoss.snapshot()` exists, but nothing calls it. Bosses are single-player only.

##### The six maps

1. **Shadow Rift** (`rift.ts`, 183 lines, working)
   - Layout: an entrance ledge, then a broken 3-block causeway (jumps), then a round obsidian slab (radius 22.5) with glowing violet cracks.
   - 5 stone pillars at radius 13 serve as the Gloom King's charge walls. 9 crystal clusters stand on the rim.
   - Background: a void sky sphere with twinkling stars and 12 instanced floating rocks.
   - The only hazard is falling.
2. **Frost Peak** (`frost.ts`, 231 lines, working)
   - Start: a snowy plateau with a frozen lake (ice surface), 16 snowy pines with solid trunks, and boulders.
   - The climb: 10 steps alternating rock and ice, each 1.3 m higher, up to an arena on a rock column at +14 m (radius 16), with ice patches.
   - Background: 9 distant cone peaks. Camera-anchored snowfall uses 500 to 2400 points.
3. **Ancient Volcanic Ruins** (`volcanic.ts`, 942 lines, plus `lava.ts` and `sculpt.ts`; working)
   - Gate plaza with pylons and a fallen lintel.
   - A bridge over a lava river, with a missing middle span you must jump.
   - A riverside podium where guards stand.
   - Two flights of 7 steps up to a precinct checkpoint between braziers.
   - A sunken courtyard arena (floor radius 23):
     - a colonnade of 18 columns with lintels;
     - fallen columns used as cover;
     - a lava spout culvert.
   - **Lava** is a real hazard. Colliders tagged `lava` call `burn()` on stand (volcanic.ts about line 560). It costs 1 heart and launches you up (11.5) and sideways, with a drift that follows the flow direction. It is skipped in Creative, while dashing, or while dead.
   - Background: a dome sky with volcanoes and plumes; embers drift.
4. **Floating Sky Isles** (`sky.ts`, 635 lines, plus `isle.ts`; working)
   - Islands: an arrival isle, a lone-tree isle, a falls isle, a gate isle, and a main isle (radius 25 with 4 lobes).
   - Links: 5 stepping stones and 2 sagging rope bridges with plank colliders.
   - Main isle: a wind shrine with a dais, a rune ring, a trilithon gate and a ring of 9 standing stones.
   - Scenery: 10 far isles, 3 springs with waterfalls into a cloud sea, instanced cumulus, wind-bent trees, grass, flowers and vines (from `world/veg`), drifting rocks and wind streaks.
   - The only hazard is falling, which is a large risk here (killY is 41 m below).
5. **Neon Metropolis** (`neon.ts`, 672 lines, plus `neon/` with glow, materials, weather and textures; working)
   - Setting: a rainy night city.
   - Route: arrival roof, then a catwalk bridge with 2 steam jets, then a landing, then 16 stairs, then a rooftop helipad arena (yellow ring, radius 18).
   - **Steam jets**: a 6 s beat, open for 2.2 s, scald within 0.7 m after a 0.5 s build-up, for 1 heart.
   - **Exhaust fan**: launches the player upward (18) when stood on.
   - Arena: 4 light pylons as cover; lockers, masts and cables.
   - Scenery: 6 hero towers plus 56 or 84 instanced towers, glowing signs (all at 0.45 Hz or less), a holo billboard, rain, steam, flying traffic, smog, and a wet deck with puddles, reflections and ripples.
6. **Glitch Grid** (`glitch.ts`, 344 lines, plus `glitchGeo.ts` and `glitchShaders.ts`; working)
   - Arena: a digital void with an octagon arena (3 stepped tiers, 8 lattice pylons, radius 18).
   - **Approach**: floating pads with 2 m gaps, each 0.6 m lower than the last.
   - **Phasing tiles**: 10 tiles, each 4 m square, on a 9.6 s cycle:
     - appear: 0.55 s;
     - solid: 4.4 s;
     - warning blink at 2 Hz: 1.5 s;
     - vanish: 0.35 s;
     - gone: 2.8 s.
     Their colliders are toggled every frame. They form east and west arcs from the deck to the arena, and a path north to a monolith pad.
   - Scenery: floating shards and cubes, lattice towers, a camera-following dome, a void disc and motes.

##### The bosses (all working)

**Shared boss rules** (`bosses/Boss.ts`)
- State machine: `sleep` → `intro` → `fight` → `dying` → `dead`.
- 3 phases, split at HP fractions.
- While the boss is "vulnerable" (dazed, stuck or venting), hits deal ×2.
- On a phase change: a 1.6 s shield, active hazards are cleared, a roar, and `boss:phase` is emitted.
- A ground-pound stomp on the boss deals bonus damage.
- Damage is rounded and at least 1.

**Telegraphs** come from the shared `bosses/hazards.ts` pool:

| Telegraph | Pool size | Notes |
|---|---|---|
| expanding shockwave rings | 8 | jump them: 0.75 m clear |
| filling warning circles | 40 | |
| lobbed orbs and boulders | 16 | |
| ice spikes | 30 | |
| charge lane | 1 | |

| Boss | HP / phases | What it does |
|---|---|---|
| **Gloom King** (GloomKing.ts, 486) | 900; phases at 66% / 33% | Phase 1: a series of hop-slams, each with a warning circle at the landing and a shockwave ring; then dazed (vulnerable). Phase 2: alternates slam and charge. The charge has a lane telegraph; crashing into a pillar dazes it for 1.4 s longer. It summons minions. Phase 3: slam, charge, a rain of 7 orbs, charge; a double ring. |
| **Frost Golem** (FrostGolem.ts, 487) | 1000; phases at 60% / 30% | A slow walker that stomps when you are within 5.5 m. It throws boulders, sends lines of 11 ice spikes, and fires volleys and fans. After a slam its fists stick for 1.9 s (vulnerable). Hitting the glowing core on its back, or meleeing from behind, deals ×2.5; from the front only ×0.35. On death it crumbles into sinking debris. |
| **Iron Titan** (IronTitan.ts, 365) | factory def | Hammer slam ring, rivet sprays (7/9/11), quake ring (safe centre), mortars, and a cyclone. It vents its furnace (vulnerable, ×1.25 on the furnace). Armour pieces are attached to bones. |
| **Vortex Weaver** (VortexWeaver.ts, 313) | factory def | Spiral shots, downdrafts (circles), gusts that push you outward, a vortex pull (from phase 2), feather volleys, and a tempest. Perches to rest (vulnerable for 2.3 to 2.9 s). |
| **Plasma Overlord** (PlasmaOverlord.ts, 282) | factory def | Orbs, nova (28 sparks with a 3-spark gap), sweeping beams at 0.95 m (jump them), plasma rain circles, a 4-beam cross in phase 3. Overload slump (vulnerable for 2.5 to 3 s). |
| **Void Stalker** (VoidStalker.ts, 441) | factory def | Blinks to 2.3 m behind you and rakes, fires fans of needles, lunges at 17 m/s (rend). Clones from phase 2 (they pop on one hit; hitting the real one stuns it for 2.2 s). Eclipse in phase 3: a dark sphere around the player. |

**ScriptedBoss.ts** (463 lines) is the shared base for the four factory bosses. It provides:
- the GLB model, with a procedural stand-in while the model loads;
- body motion, aura shells and a ground sigil;
- an entrance of 1.6 s;
- a seeded random timeline per phase;
- stomp damage of 35, bow ×0.85, and contact damage once per second.

Stand-ins are swapped for the real model while the boss sleeps (Worlds.ts:204, 446).

#### Controls

There are no map-specific keys.
- Walk into an arch to travel. Sealed arches block you.
- Jump over shockwave rings, beams (under 0.95 m) and gaps.
- Stand on the Neon fan to launch up.
- Touch the reward chest, or press the interact key (E, or the pad/touch equivalent) near it.
- Ground-pound onto a boss for stomp damage.
- Hit the Frost Golem from behind.
- Lure the Gloom King's charge into a pillar.
- The pause-menu Travel list offers a quick trip to any unlocked map.

#### Architecture

**Worlds lifecycle** (Worlds.ts)
- `init()` (127-154) builds the six island arches into a ZoneKit named `portals`. Each plinth sits at the lowest ground height on a 5×3 grid, so it never floats. It subscribes to:
  - `collect:shard` → `unlockEarned`;
  - `cutscene:end` → `announceUnlocks`;
  - `player:respawn` → `restartFight`;
  - `chest:open` → objective text.
- `update(dt)` (196-220):
  - animates the arches;
  - updates the current map's build, exit arch, hazards (only while playing), boss and chest;
  - advances the trip;
  - runs the portal, checkpoint and arena checks, unless travelling, disabled, or in arena mode.
- `travel(id)` (186-194) disables control and emits `portal:enter` and `ui:fade`. `stepTrip()` (293-307) times the fade, then calls `arrive()` (309-354).
- `arrive()` calls `leave()`, which:
  - clears the Factory group `map`;
  - disposes the visit (boss, chest, weapon kit, hazards, exit arch, build, kit).
  It then calls `open(id)`.
- `open()` (384-402) wraps `assemble()` (404-436) in a rollback list (`keep`), so a throw frees what was made. `assemble()`:
  - makes a ZoneKit;
  - calls the builder;
  - places the exit arch and checkpoint runes;
  - calls `kit.finalize()`;
  - makes the WeaponKit and Chest (if there is a reward), Hazards, and the boss;
  - calls `renderer.compile` to pre-warm shaders.
- `checkArena()` (524-536) starts the cutscene or the fight. `bossDefeated()` (553-567) handles the reward.

**Registry and defs**
- `MapBuild` is `{ pillars?, update(dt, t), dispose() }` (registry.ts:24-31).
- `scripted()` (registry.ts:55-67) wraps a factory boss: `ctx.factory.mapBoss(kind, hazards, arena)`. The head height comes from `BOSSES[kind]`.
- defs.ts exports: `PORTAL_MAPS` order, `BOSS_IDS`, `BOSS_NAMES`, `MAP_NAMES`, `unlockMet`, `lairOf`, `unlockText`, `modeSpawns`, and the wire codes `MAP_CODES`, `mapCode`, `mapFromCode`.

Map centres (radius in metres; killY relative to the centre):

| Map | Centre | Radius | killY |
|---|---|---|---|
| rift | (2400, 120, 0) | 60 | −28 |
| frost | (−2400, 100, 0) | 70 | −26 |
| volcanic | (0, 110, 2400) | 76 | −30 |
| sky | (0, 160, −2400) | 98 | −41 |
| neon | (2400, 140, 2400) | 80 | −30 |
| glitch | (−2400, 100, −2400) | 74 | −30 |

**Arch** (portal.ts)
- Stone pillars (solid), rune strips, 9 voussoirs and keystone gems are batched into the kit.
- The swirl membrane is a ShaderMaterial. It is FrontSide when open, so arrivals see the world through it, and DoubleSide when sealed.
- `inside(p)` tests a 0.5 m slab around the membrane. `exitSpot()` returns the point 3.2 m in front.

**Shared helpers** are listed in the Files table. `lava.ts` HeatField is a "fake light": 10 glow sources passed as shader uniforms, so no real lights are added and shaders are not recompiled. Of `stage.ts`, only `abyss()` (a big disc far below) is still used, by neon.ts:185.

**Bosses**
- `Boss.ts` (279) is the base. Bosses register with `ctx.enemies.addTarget` so player weapons hit them. `reset()` keeps a dead boss dead.
- `factoryBosses.ts` maps a kind to its class.
- The Factory (gameplay/enemies/Factory.ts:207-227):
  - `mapBoss` prefetches the model and seeds the RNG from the arena;
  - `bossModelReady`;
  - `bossDrops` spawns hearts.
  The Factory also clears its projectiles on every `world:travel` (Factory.ts:178).

**Shader conventions.** Materials are patched with `onBeforeCompile` plus `customProgramCacheKey`. Scrolling time is wrapped to avoid float precision loss (glitch `TIME_WRAP = 1680`; lava wraps at 40 m). Outputs are clamped and NaN-safe.

#### Files

| path | lines | purpose |
|---|---|---|
| engine/worlds/Worlds.ts | 615 | Map Manager: arches, travel, build/dispose, checkpoints, boss trigger, arena mode |
| engine/worlds/registry.ts | 92 | MapSpec per map: builder, boss, reward, colours, hints |
| engine/worlds/defs.ts | 359 | MapDef data, unlock rules, boss ids, mode spawns, wire codes |
| engine/worlds/portal.ts | 174 | Arch class (stone, swirl shader, seal collider) |
| engine/worlds/chest.ts | 156 | Reward chest |
| engine/worlds/geo.ts | 88 | Placement and RNG helpers, rock and slab geometry |
| engine/worlds/stage.ts | 255 | `abyss()` used; `buildStage` and `floorMaterial` are dead code |
| engine/worlds/isle.ts | 661 | Sky-isle geometry and materials, cloud sea, water, wind |
| engine/worlds/sculpt.ts | 346 | Sculpted props (lathe, columns, statue) |
| engine/worlds/lava.ts | 511 | Lava shaders, HeatField fake lights, embers |
| engine/worlds/rift.ts | 183 | Shadow Rift builder |
| engine/worlds/frost.ts | 231 | Frost Peak builder, snowfall |
| engine/worlds/volcanic.ts | 942 | Volcanic Ruins builder, lava burn |
| engine/worlds/sky.ts | 635 | Sky Isles builder |
| engine/worlds/neon.ts | 672 | Neon Metropolis builder, steam jets, fan |
| engine/worlds/neon/glow.ts | 262 | Batched neon signs and fake light bars/pools |
| engine/worlds/neon/materials.ts | 351 | Wet deck, panel and tower materials |
| engine/worlds/neon/weather.ts | 340 | Rain, steam, traffic, smog |
| engine/worlds/neon/textures.ts | 553 | Canvas textures (panels, windows, sign atlas) |
| engine/worlds/glitch.ts | 344 | Glitch Grid builder, phasing tiles |
| engine/worlds/glitchGeo.ts | 188 | Octagon and slab geometry, wire batch |
| engine/worlds/glitchShaders.ts | 647 | Grid floor, wire, shard, dome, void and mote shaders |
| engine/worlds/bosses/Boss.ts | 279 | Boss base class and state machine |
| engine/worlds/bosses/hazards.ts | 442 | Telegraph pool (rings, warns, shots, spikes, lane) |
| engine/worlds/bosses/GloomKing.ts | 486 | Rift boss |
| engine/worlds/bosses/FrostGolem.ts | 487 | Frost boss |
| engine/worlds/bosses/ScriptedBoss.ts | 463 | Base for the factory bosses |
| engine/worlds/bosses/IronTitan.ts | 365 | Volcanic boss |
| engine/worlds/bosses/VortexWeaver.ts | 313 | Sky boss |
| engine/worlds/bosses/PlasmaOverlord.ts | 282 | Neon boss |
| engine/worlds/bosses/VoidStalker.ts | 441 | Glitch boss |
| engine/worlds/bosses/factoryBosses.ts | 23 | Kind to class map |

#### Graphics / performance notes

**Build and dispose.** Maps are built on arrival and fully disposed on leave. That keeps memory flat, but each trip costs a build plus a `renderer.compile` hitch, hidden behind the fade. Static scenery is merged into one mesh per material by ZoneKit, so the draw-call count stays low.

**Instancing.** Repeated things are instanced meshes: towers, cloud puffs, plants, tiles, shards, floating rocks.

**Particles.** Weather is camera-anchored particles animated in the vertex shader, so there is no CPU work per particle. Counts scale with the quality `particles` setting:

| Effect | Count |
|---|---|
| snow | 500 to 2400 |
| rain | 420 to 1600 |
| embers | particles × 0.2 to 0.28 |
| motes | 180 to 900 |

**Quality tiers** mostly change counts only:
- sky: tower and billow counts, grass 260/640/900;
- neon: 56 or 84 towers, ripples off on low;
- glitch: pylon floor streaks off on low;
- scripted bosses: aura hidden on low.

There is no level-of-detail system and no distance culling beyond three's frustum culling.

**Fake lighting.** Real lights would force shader recompiles, so they are avoided. Lava uses HeatField (10 uniform sources plus a plane). Neon uses NeonLights (12 bars, 16 pools). Arch glow uses the kit's `glow` env lights.

**Flashing (3 Hz rule).** Most animated effects are slow: star twinkle about 0.3 Hz, neon signs 0.45 Hz or less, glitch tile warning blink 2 Hz, Gloom King eyes about 1.4 Hz. Three are close to or over the limit:
- the warning-circle pulse in hazards.ts breaks the limit (bug 1);
- the ScriptedBoss vulnerable tint (about 2.55 Hz) and aura flicker (about 2.86 Hz) sit just under it.

**Heaviest maps:** Volcanic (custom floor shader, dome) and Neon (canvas textures built on arrival, including a 1024 sign atlas). They are the most likely to stutter on Chromebooks.

#### Unfinished or missing

- **No co-op boss fights.** `ScriptedBoss.snapshot()` (about line 148) is written but never called; bosses are not synced over the network. The "Boss Raid" mode mentioned in a defs.ts comment does not exist.
- **Partial online support.** Online play reaches the portal maps only through the three arena modes. The lost "every mode on every map" work (for example a knockout arena per map) has not been rebuilt. Knockout uses its own arena. Arena-mode travel has not been tested with 2 or more real clients.
- **Dead code in `stage.ts`.** `buildStage()` and its `floorMaterial` are unused. The file header itself says to delete it once no builder imports it, and only `abyss()` is still imported.
- **Stale comments.** The defs.ts comment at 94-98 calls the four newer maps a "placeholder" shared layout, but they are now full maps.
- **Thin rewards.** Only the first two bosses give a weapon; the later four give hearts only. There is no further reward or unlock after the last boss.

#### Suspected bugs

> Verification tags were added by the report editor after an independent re-check. Severity in the tag is the verified one; the reader's own rating is left in the text.

1. **[Verified — medium, see B03]** `engine/worlds/bosses/hazards.ts:111` — **Warning-circle pulse speeds up without limit.** The shader computes `sin(uTime * (10.0 + uFill * 14.0))`.
   - `uTime` is `Hazards.time`, which keeps growing since the map was entered (line 315/330). `uFill` ramps from 0 to 1 during each warning.
   - The real pulse frequency is therefore about 10 + 14·fill + 14·time/delay rad/s.
   - Scenario: 60 s into a fight, a 1 s warning circle pulses at roughly 850 rad/s (about 135 Hz). That aliases into random frame-to-frame flicker of the rim. Even right at the start, a full warning reaches 24 rad/s (about 3.8 Hz).
   - This breaks the owner's no-flashing-over-3-Hz rule and makes telegraphs look noisy.
   - Severity high; confidence confirmed.
2. **[Not confirmed on verification — see Section 10.3]** `engine/worlds/bosses/hazards.ts:208` — **Charge-lane chevrons may flash too fast.** The chevrons scroll at `uTime * 3.0` with a hard `step()`, so each pixel toggles on and off 3 times a second.
   - Scenario: during the Gloom King's charge windup, the lane strobes at the 3 Hz limit.
   - Severity low; confidence likely.
3. **[Verified — low, see B30]** `engine/worlds/Worlds.ts:204` and `261-273` — **Boss swapped during its intro.** `bossIntro()` captures `const boss = v.boss`, and its `roar` callback wakes that object. `swapStandIn()` runs whenever the boss is still `sleep` and the factory model becomes ready, even while the intro cutscene plays.
   - Scenario: on a slow connection, the GLB arrives mid-cutscene. The stand-in is disposed and replaced. The cutscene then roars a disposed boss, and `beginFight` starts the new boss without its wake/taunt.
   - Severity low; confidence possible.
4. **[Not confirmed on verification — see Section 10.3]** `engine/worlds/Worlds.ts:404-409` — **Leak when a builder fails.** `keep(spec.build(...))` registers the build only after the builder returns.
   - Scenario: if a builder throws midway, materials, textures and colliders it made outside the kit are never disposed. The kit itself is freed.
   - This only matters on the error path.
   - Severity low; confidence confirmed.
5. **[Not confirmed on verification — see Section 10.3]** `engine/worlds/Worlds.ts:482-488` — **Exit arch bypasses the fight block.** The exit arch stays usable during a boss fight; checkPortals has no fight check. The Travel menu blocks travel with "A boss fight is on..." (Game.ts:632-644).
   - Scenario: dodging backwards into the exit arch mid-fight teleports you home and silently resets the fight. The two exit routes behave differently.
   - Severity low; confidence likely (it may be intended as an escape).
6. **[Not confirmed on verification — see Section 10.3]** `engine/worlds/frost.ts:47` — **Snow point size not clamped.** Snow divides the point size by `-mv.z` without a lower clamp (embers use 0.05).
   - Scenario: flakes passing right in front of the camera get enormous point sizes, up to the GPU maximum. They fade out, but each one still costs full-screen fill rate on weak GPUs.
   - Severity low; confidence likely.
7. **[Not confirmed on verification — see Section 10.3]** `engine/worlds/bosses/VoidStalker.ts:78-83` — **Eclipse sphere is too small.** The Eclipse darkness is a BackSide sphere of radius 10 centred on the player.
   - Scenario: if the camera is pulled out more than 10 m, or clips through scenery, the camera is outside the sphere and sees a dark ball instead of a darkened screen. Darkness is then inconsistent between players' camera settings.
   - Severity low; confidence possible.
8. **[Verified — low, see B31]** `engine/worlds/stage.ts:65` and `142`, `engine/worlds/defs.ts:94-98` — **Dead code and stale comments.** `floorMaterial`/`buildStage` are dead. The comments call finished maps placeholders and mention a non-existent "Boss Raid".
   - Scenario: a future AI or developer trusts the comments and edits or reuses the wrong code.
   - Severity low; confidence confirmed.

#### Weaknesses and improvement ideas

Ordered by value:

1. **Fix the warning pulse** (bug 1). Use a per-warning local time and a fixed frequency of 2 Hz or less, such as `sin(localT * 2π * 1.5)`, with `uFill` only changing brightness. Do the same check on the lane chevrons and the ScriptedBoss tint and aura (keep them at 2 Hz or less for safety margin).
2. **Rebuild online map support deliberately.**
   - Add co-op boss fights, using `snapshot()` with the host as the authority.
   - Bring back the per-map variants of the other party modes. Knockout could reuse each map's arena circle and `modeSpawns`.
   - Then test with 2 or more clients.
3. **Gate the stand-in swap** on `game.phase === 'playing'` and not during a cutscene. Alternatively, make `bossIntro` read `this.here.boss` lazily inside `roar`/`begin`.
4. **Make leaving mid-fight consistent.** Either seal the exit arch while fighting, or show a confirm toast. That stops accidental escapes.
5. **Register the build for rollback before it can throw.** For example, pass `keep` into builders, or have builders register through the kit's `own()`.
6. **Delete `buildStage` and the unused stage floor material, and refresh the stale comments** in defs.ts and stage.ts.
7. **Smooth out trip hitches.** Pre-build or pre-compile the next likely map's materials while the player stands near an unlocked arch. Cache canvas textures (neon) across visits instead of regenerating them.
8. **Add distance-based detail** for big backdrops and a stronger low tier for Chromebooks; clamp point-particle sizes.
9. **More rewards and replay value.** Give each later boss a cosmetic or weapon chest. Track best clear times. Add a "boss rush" after all six.
10. **Extra hazards on the quieter maps.** Rift and Sky could use crumbling platforms or wind gusts on the bridges. This should reuse the Glitch tile cycle code, which already toggles colliders cleanly.

---

### 6.6 Online multiplayer and party modes

#### Overview

**In plain words.** From the title screen or the pause menu, a player can open **Play online**, choose a name and a shirt colour, and join a room of up to 8 players. There are four fixed public rooms (Sunset Beach, Meadow, Summit, Wreck Cove), a **Quick join** button that picks the fullest public room that still has space, and **private rooms** with a 5-letter code to share with friends. In a room, everyone sees everyone else running around the island as tinted copies of the hero. Name tags float above them, and chat messages appear as speech bubbles. Moves, weapons, emotes and ragdoll falls are all shown. Story progress (shards, sparks, unlocks) stays separate for each player. Only the world and the people in it are shared. Inside a room, the **host** can start one of eight **game modes**: five older island modes (Tag, Knockout, Race, King of the Hill, Hide and Seek) and three "arena" party modes (Infection, Juggernaut Chaos, Gun Game). The arena modes can be played on the island or on any of the six portal maps.

**Technically.** This is a peer-to-peer design with no game server of its own. There are two transports:
- **Supabase Realtime** (a hosted WebSocket service) carries low-rate traffic on one channel per room, `starfall:room:<code>`. It uses *presence* (the server's list of who is connected) and *broadcast* (messages relayed to everyone on the channel). This covers chat, emotes, ragdoll-start events, block edits, WebRTC signalling, game-mode messages, and a 4 Hz movement relay for peers that have no direct link (`engine/net/Room.ts:128-139`).
- **WebRTC data channels** (direct browser-to-browser links, unordered and unreliable) carry movement at 20 Hz while active and 2 Hz while idle, as 40-byte binary packets (`engine/net/protocol.ts:5-15`, `engine/net/p2p.ts:72`). The links use public Google STUN only, with no TURN server, so peers behind strict NATs or firewalls fall back to the relay (`engine/net/config.ts:13-14`).

Game modes are **host-authoritative for the round state** and **victim-authoritative for hits**. The host (the settled player with the lowest id) runs a referee on replicated positions and broadcasts the round state. Each player decides for themselves whether an incoming pvp hit counts (`engine/net/modes/Modes.ts:1-21`, `engine/net/pvp.ts:1-9`).

#### Features and mechanics

**1. Profile (name and shirt colour)** — *working.*
- Name: up to 16 characters, sanitised to strip control, zero-width and bidi characters (`protocol.ts:535-558`).
- Default name: "Islander NN" (`protocol.ts:560-562`).
- Colours: 8 shirt colours (`config.ts:35-44`). The colour is stored in localStorage key `starfall:net:profile` (`Network.ts:55-76`).
- Name edits are debounced twice: 650 ms in the UI (`ui/OnlinePanel.tsx:256-260`) and 600 ms before re-tracking presence (`Network.ts:235-239`).
- Remote heroes get the shirt colour from a shader patch. Texels in a narrow band around the hero's shirt red are hue-shifted to the player's colour (`engine/net/shirt.ts:26-37`).

**2. Rooms** — *working (only headless smoke-tested; never tested with two real clients since the last merges).*
- **Public rooms:** four fixed codes, `sunset`, `meadow`, `summit`, `cove` (`config.ts:27-32`).
  - Live counts come from presence on a separate lobby channel `starfall:lobby`. Each player in a public room tracks `{room: code}` there (`Network.ts:686-763`).
  - The list refreshes every 12 s while the panel is open (`OnlinePanel.tsx:24,175-182`). The lobby subscription closes 30 s after the last request (`Network.ts:45,436`).
- **Quick join:** picks the public room with the most players that is not full. If the list can't be loaded, it falls back to `sunset` (`Network.ts:319-334`).
- **Private room:**
  - The code is 5 characters from `ABCDEFGHJKMNPQRSTUVWXYZ`, so I, L and O never appear (`config.ts:47-48`).
  - The code is generated with `crypto.getRandomValues`. Creation retries up to 3 times if somebody is already on that code (`Network.ts:85-91,336-345`).
  - The code is shown large with a Copy button (`OnlinePanel.tsx:364-381`).
- **Join by code:** the UI requires exactly 5 characters (`OnlinePanel.tsx:72-81`).
  - It joins with `create:false`. An empty room is refused with "No room with that code" after waiting up to 4 s for presence to fill in (`Room.ts:59,299-315`).
- **Capacity:** MAX_PLAYERS is 8 (`config.ts:16`).
  - A full room is refused before we appear in it (`Room.ts:316-319`).
  - If two players race for the last slot, the later joiner (by `joinedAt`, then id) is evicted. They get a toast: "Room is full … playing solo" (`Room.ts:370-375`, `Network.ts:519-523`).
- **Failure handling:**
  - Join timeout is 12 s (`Room.ts:52`).
  - When the socket drops, the status shows "Reconnecting…". After 20 s it shows an error, and realtime-js keeps retrying (`Room.ts:282-295`).
  - The `offline` browser event is handled (`Network.ts:158-160`).
  - `pagehide` closes the links and the socket so the others see us leave at once. `pageshow` from the back/forward cache rejoins (`Network.ts:161-180`).

**3. Movement replication** — *working.*
- **State packet:** 40 bytes (`protocol.ts:5-11,151-189`): state code, flags (grounded, ragdoll, away, active, wall-right), wading, time, position, yaw, velocity, slope, weapon in hand, map code and bow draw.
- **Send rate:**
  - 20 Hz while "active" (something changed in the last 0.3 s), 2 Hz when idle. Starting and stopping are sent at once (`Network.ts:570-644`).
  - The relay sends JSON at `min(4, 16/players)` Hz while active and 0.5 Hz idle, and only if some peer has no open direct link (`config.ts:53-63`, `Room.ts:200-207`).
- **Validation:** every incoming value is checked to be finite, then clamped.
  - XZ ±(2400+WORLD_HALF), Y −40..400, speed ±80 m/s (`protocol.ts:120-149`).
- **Smoothing** (`engine/net/RemotePeer.ts`):
  - A 24-snapshot buffer rendered 0.1 s behind (snapshot interpolation).
  - When the data runs out, it extrapolates with velocity (and 32 m/s² gravity when airborne) for up to 0.25 s on a direct link or 0.6 s on the relay.
  - Exponential smoothing at 18/s direct and 6/s relay. Jumps over 8 m snap instead of sliding (`config.ts:74-80`, `RemotePeer.ts:165-247`).
  - The clock offset is estimated from the fastest packet. Ping is measured on the data channel every 2 s (`RemotePeer.ts:118-140`, `Room.ts:240-245`).
- **Link management:**
  - "Perfect negotiation" pattern: the lower id is the impolite side. ICE candidates are batched in 300 ms windows.
  - A link gets 6 s of grace before the relay takes over. If it isn't open after 16 s it is torn down. Retries come after 4 s, 12 s and 30 s, then the relay is used for good (`p2p.ts`, `config.ts:64-70`, `Room.ts:221-249`).

**4. What else is replicated** — *working.*
- **Moves (32-byte packets, `protocol.ts:363-438`):** slash (combo 0–2), slam, bow draw and release, fist spin, dash, roll, slide, wall-run and wall-jump.
  - Each is sent once directly and once over the relay, and de-duplicated by sequence number (`Network.ts:658-682`, `protocol.ts:505-517`).
  - Receivers play the same clips and effects, skipped ahead by the measured age. Moves older than 1.2 s are dropped (`engine/net/remoteMoves.ts:27-132`).
  - Remote arrows, star bolts and comets are cosmetic only. Each shooter's own copy does the hitting (`engine/net/RemotePlayers.ts:464-482`).
- **Ragdolls:** a "went limp" event carries momentum (`Network.ts:646-652`).
  - While limp, 144-byte body frames stream at 20 Hz direct and 6 Hz relay (`engine/net/ragdollSync.ts:20-94`).
  - Receivers puppet the skeleton with the same `RagdollPoser`, shown 0.09 s (direct) or 0.26 s (relay) behind (`ragdollSync.ts:24-25,165-198`).
- **Emotes:** wave, cheer, point and shrug. The G key cycles through them. Limited to 3 at once, then 2 per second when sending, and 3 then 1 per second when receiving (`Network.ts:147,387-391`, `RemotePeer.ts:77`).
- **Chat:** up to 140 characters, sanitised. Limits are a burst of 3 then 1 per second when sending, and a burst of 4 then 0.8 per second when receiving (`config.ts:85-88`, `RemotePeer.ts:76`).
  - Messages show as a log plus a 7 s speech bubble. They are drawn on a canvas with `fillText` only, so no markup is ever interpreted (`engine/net/labels.ts`).
- **Map:** each player's current map is in the state packet. Avatars on another map are hidden, and pvp ignores them (`RemotePlayers.ts:283-286`, `pvp.ts:79,133`).
- **Block edits** from Creative/building are relayed (`Network.ts:393-397`, `Room.ts:529-551`). Building's own pacing is outside this section.
- **Avatars** (`RemotePlayers.ts`):
  - The hero GLB is loaded lazily when the first peer appears and cloned for each peer.
  - Each avatar has its own animator, face, foot planting, blob shadow and name tag.
  - Animation runs at full rate under 45 m, every 2nd frame to 90 m, then every 4th. Avatars are culled beyond 240 m (`RemotePlayers.ts:42-45,326-333`).
  - If the GLB fails to load, a coloured capsule is used instead (`RemotePlayers.ts:193-201`).

**5. Player-versus-player (pvp)** — *working, only on during pvp mode rounds.*
- **Attacker side:** detects overlaps with a capsule (0.25–1.35 m high, radius 0.4, scaled for the Juggernaut) and sends a 20-byte hit to that player. Sends are capped at a burst of 10, then 7 hits per second (`pvp.ts:18-21,72-99`).
- **Victim side:** checks that pvp is on, the game is playing, controls are enabled, the attacker is on the same map and within reach, the contact point is within 2.4 m of its body, and the per-weapon gap has passed.
  - Reach in metres: fists 3.4, sword 4.6, hammer 7.5, bow 110, blaster 80, launcher 55.
  - Minimum gap in seconds: fists 0.3, sword 0.2, hammer 0.5, bow 0.25, blaster 0.1, launcher 0.4 (`pvp.ts:23,31,128-140`).
- **Effect:** a shove. Hammers, comets and bows drawn to at least 60 % launch the body into a ragdoll, at most once per 1.2 s (`pvp.ts:27-33,146-169`).
- A mode's `judge` can rule a blow `ignore`, `steady` or `normal` before the shove (`pvp.ts:46-56`).

**6. Game modes** — status: *all reachable from Pause → Online → Game modes (or the O key, or the "Game modes" chip). Infection, Juggernaut Chaos and Gun Game have NOT been play-tested with two or more real clients.*

| Mode | Length / min players | Rules (from `engine/net/modes/defs.ts`, `rules.ts`) | Where |
|---|---|---|---|
| Tag | 150 s / 2, pvp | A random player is It. A touch passes It on (1.4 m horizontal, 1.8 m vertical), then the old It is immune for 3 s. Score = seconds as It; lowest wins. | Island only. Start ring radius 8 m at (0, 108) |
| Knockout | 180 s / 2, pvp | Hammers only, 3 lives, on a floating stone disc at (−100, 34, 100), radius 12 m (built on first use, `modes/arena.ts`). Dropping below y 28 costs a life. The KO goes to whoever was within 3.5 m in the last 6 s. Ends when at most one player is left. | Island arena |
| Race | 180 s / 1, no pvp | 10 rings, beach → summit → beach. A ring counts within 3.6 m; the path between samples is swept so fast runners can't skip a ring. The first finisher leaves the others at most 30 s. Respawn is at the last ring. | Island, start line z = 114 |
| King of the Hill | 160 s / 1, pvp | A circle of radius 3.6 m among 6 spots near the Beacon, moving every 40 s. Score = seconds alone inside. Winning needs at least 1 point. | Island summit |
| Hide and Seek | 180 s / 2, no pvp | The seeker is frozen and blindfolded for 20 s. Caught hiders become seekers. If any hider survives, all survivors share the win. | Island, start ring at (2, 46) |
| **Infection** | 150 s / 2, pvp (fists only) | 1 starts infected (2 with 6 or more players). Infected glow green. For the first 4 s ("hold") nobody can spread it. Infection spreads by touch or by a landed fist blow (a victim's "bit" claim, checked by the host). The newly infected stagger for 1.6 s. Survivors score seconds survived and share the win; if all are infected, the top spreader leads. | Any arena |
| **Juggernaut Chaos** | 180 s / 2, round health | One giant (scale 1.3, damage ×1.75, speed ×0.86, HP = 260 + 70 × hunters, so 330–750). Its armour shoves but never launches it. Hunters get sword, hammer, bow and star blaster, and can't hurt each other. The Juggernaut scores 1 per second plus 10 per knockout. The player who lands the knockout becomes the next Juggernaut, with 2 s of protection. | Any arena |
| **Gun Game** | 240 s / 2, round health | Weapon ladder: starBlaster → bow → cometLauncher → sword → hammer → starblade → frostHammer → fists. Each credited knockout moves you up a rung. A fists knockout also drops the victim a rung. A knockout on the last rung wins outright. | Any arena |

- **Round health** (Juggernaut, Gun Game; `modes/health.ts`):
  - 100 HP. Damage per blow: fists 34, sword 26, hammer 48, bow 44 (scaled 0.4–1.0 by draw), starblade 34, frostHammer 56, starBlaster 10, cometLauncher 58 (`defs.ts:134-138`).
  - At 0 HP the body is thrown (7.5 m/s horizontal, 6.5 m/s up). The player respawns after about 3 s with 2 s of protection.
  - The knockout claim is re-sent twice, 1.2 s apart, until the host acknowledges it. Falling off the map counts as a knockout, credited to the last attacker if they hit within 6 s.
- **Arenas:** isle, rift, frost, volcanic, sky, neon, glitch (`defs.ts:96`).
  - On the island each mode uses a ring of 8 spawns: meadow (2, 78) r 9, summit (0, −60) r 12, south beach (0, 106) r 11. Portal maps use their own 8 `spawns` (`defs.ts:103-120`, `worlds/defs.ts:127-290`).
  - The countdown is 5 s, or 9 s when everyone has to travel. Results show for 10 s (`defs.ts:47-50`).
  - Everyone in the room is taken through the normal portal trip (`Modes.ts:534-554`). Portals and the map's own boss and guards are switched off for the round (`Worlds.setArena`). Afterwards everyone is sent home to the island.
  - Respawns pick the arena spawn furthest from the other players (`Modes.ts:227-242`).
  - The Travel menu is blocked during a round (`engine/Game.ts:641`).
- **Locally applied effects** (`Modes.ts:438-525`):
  - Frozen during the countdown, the seeker's hold and the Infection stagger.
  - Pvp is on while live. A blow judge is installed.
  - Weapons are lent: `ctx.weapons.lend`; the saved loadout comes back afterwards.
  - The Juggernaut is resized locally and on every remote copy, and pushed out of walls.
  - Sound cues (`mode:cue`) and toasts.
- **World markers** (`modes/markers.ts`): race rings (the next one bright), the hill's wall of light, red halo and chevron (It or seeker), green aura and spores (infected; spores only when the particle budget is at least 1200), gold crown (Juggernaut), and a wireframe protection bubble.
  - All pulses are 1.4 Hz or slower, which is within the 3 Hz photosensitivity rule (`markers.ts:125,138,159,184`).
- **HUD** (`ui/ModeHud.tsx`): round bar (mode, clock, status line), health bar, Juggernaut bar, Gun Game ladder icons, scoreboard (top 3 only on phones), announcement and countdown, "Go!", blindfold, and results with a podium and per-mode note.
- **Host tools** (`ui/ModesPanel.tsx`):
  - The host gets Start per mode (disabled while a round runs or with too few players), an arena picker with 7 pills, and End round.
  - Other players get Suggest (once per 8 s), which shows the host a toast (`Modes.ts:182-206`).

**7. Service watch** (`engine/net/service.ts`) — *working if the table exists (see bug 11).*
- **Maintenance:** reads row `id = 1` of the Supabase table `starfall_status` and follows changes live (postgres_changes).
  - While maintenance is on, everyone leaves their room, a full-screen "Updating — please wait" overlay shows a live waiting count (presence on `starfall:waiting`), and keys are swallowed (`ui/MaintenanceOverlay.tsx`).
  - When it turns off, each page reloads after a random 1–4 s.
- **Version check** (standalone build only): checks `/version.json` every 2 minutes and reloads on the title screen when a new build is found (`service.ts:58-63,144-157`, `apps/starfall-web/vite.config.mts:10-31`).

#### Controls

| Input | Action | Where |
|---|---|---|
| Enter / Numpad Enter / T (in a room, while playing) | Open chat (captured before the engine, so it does not count as interact) | `ui/OnlineHud.tsx:205-210` |
| Enter / Esc in the chat box | Send / cancel | `OnlineHud.tsx:332-343` |
| Hold Tab | Player list (name, Direct/Relay, ping, signal bars) | `OnlineHud.tsx:212-216,225-227` |
| G | Play the next emote in turn (works offline too, locally) | `OnlineHud.tsx:217-220` |
| O | Open Game modes (pauses the game, opens the Online panel) | `ui/ModeHud.tsx:33-61` |
| Touch | The room chip toggles the player list. Chat and Emote buttons sit beside it; the emote menu has 4 buttons. | `OnlineHud.tsx:117-189` |
| Gamepad | **No bindings** for chat, player list, emotes or modes. Only reachable through the pause menu. | — |

#### Architecture

```
Game ─ ctx.net = Network (INetwork, engine/types.ts:682-722)
  ├─ ServiceWatch      maintenance + version (Supabase postgres_changes, /version.json)
  ├─ Room (per join)   Supabase channel starfall:room:<code>: presence + broadcast events
  │    └─ RemotePeer×n  presence info, PeerLink (WebRTC), snapshot buffer, rate buckets, RagdollBuffer
  ├─ RemotePlayers     Avatar×n (cloned hero, Animator, RemoteMoves, RagdollPuppet, tags/bubbles)
  ├─ RagdollSender     streams our limp body
  ├─ Pvp               strike / near / receive / updateSpin, judge hook
  └─ Modes             host election, Referee (rules.ts), RoundHealth, ModeMarkers, Knockout arena
UI (React): NetStore (ui/netStore.ts) mirrors net:* events → OnlinePanel / OnlineHud / ModesPanel / ModeHud
```

- **Lifecycle.**
  - `new Network(ctx)` builds RemotePlayers, Pvp, Modes and ServiceWatch (`Network.ts:182-198`).
  - `init()` runs during loading ("Tuning the radio", `Game.ts:264`). It subscribes to the player and weapon bus events and the window events, and starts ServiceWatch. This opens a Supabase socket for **every** player, including offline single-player.
  - `update(dt)` runs every frame in play, on the title screen and while paused (`Game.ts:1130,1193,1208`). It does link upkeep (`Room.update`), streams our state, advances and smooths peers, updates avatars, runs `modes.update`, and closes an idle lobby. Errors are caught and logged only once (`Network.ts:419-441`).
  - `dispose()` leaves the room and removes all channels (`Network.ts:443-459`). Avatars persist across map travel; they are only hidden.
- **Join flow:** `join → connect` (`Network.ts:263-317`).
  - `leave()` bumps an epoch, so a stale async join can tell it has been cancelled.
  - It then waits for channel removals to finish (`draining`), creates a `Room` and calls `Room.connect`.
  - The Room subscribes, waits 1.8 s for presence, checks capacity and existence, tracks our presence, then runs `reconcile` to diff presence into the peer list.
- **Events emitted:** `net:status`, `net:room`, `net:peer`, `net:chat`, `net:blocks`, `net:action` (remote move FX and sound), `net:maintenance`, `mode:view`, `mode:cue`, `ui:toast` (`engine/events.ts:187-198`).
- **Events consumed:** `weapon:swing/draw/fire`, `player:attack/dash/roll/slide/wallRun/jump/land` (`Network.ts:204-217`). RoundHealth also listens to `player:died` and `player:respawn`.
- **Contracts other systems rely on:**
  - `ctx.net.strike(blow, power)` and `ctx.net.near(p, r)` are called by Weapons, Arrows and StarShots (`gameplay/Weapons.ts:488,522`, `weapons/Arrows.ts:133`, `weapons/StarShots.ts:248,281`).
  - `ctx.net.modes.active / respawnDelay / spawnPoint()` are used by Game for death, respawn and the travel lock (`Game.ts:641,759,773,947`).
  - `ctx.net.sendBlocks` is used by Building.
  - Modes calls `ctx.weapons.lend()`, `ctx.weapons.handicap`, `ctx.worlds.travel/setArena`, `ctx.player.teleport/knock/controlEnabled`, `ctx.character.root.scale` and `ctx.cameraRig.bodyScale`.
- **Wire-compatibility rules.** State codes, weapon codes, action codes, map codes and mode-state fields are append-only (`protocol.ts:25-31,52,358-363`, `worlds/defs.ts:347-358`, `defs.ts:1-6`). Adding a weapon or map means appending to those lists.
- **Mode messages** go on the room's `mode` event (`Modes.ts:16-21`):
  - `state` (host → all, on every change plus a 1 Hz heartbeat)
  - `suggest`
  - `ko {by,w}` (victim → host)
  - `bit {by}` (victim → host)
  - `hp {v}` (Juggernaut → all, every 0.45–2.5 s)
- **Host election** (`Modes.ts:298-310`): the lowest id among players who joined at least 4 s ago (`Date.now()` compared with presence `joinedAt`). If nobody has settled yet, it is the lowest id overall. A new host calls `referee.adopt` and carries on from the last state it heard.
- **Rate limits per peer** on receive (`RemotePeer.ts:76-88`): chat 4/0.8, emotes 3/1, rags 2/0.5, blocks 24/6, ragdoll frames 30/28, actions 12/8, hits 8/6, mode messages 8/4 (burst / per second).
- **Supabase usage.**
  - The game creates its own anonymous client with the publishable key (`config.ts:10-11`, `Network.ts:535-542`). It is the **same Supabase project** as the rest of the site (`lib/supabase/client.ts:5`, `next.config.ts:3`).
  - Channels used: `starfall:room:<code>`, `starfall:lobby`, `starfall:status` (postgres_changes on `public.starfall_status`) and `starfall:waiting`.
  - The only table read is `starfall_status` (`service.ts:107`). It is **not defined** in `supabase/migrations/001_full_schema.sql`. Nothing is written to the database.

#### Files

| Path | Lines | Purpose |
|---|---|---|
| engine/net/Network.ts | 764 | INetwork: profile, join/leave, lobby counts, local state stream, move announcements, room callbacks |
| engine/net/Room.ts | 564 | One Supabase room channel: presence, capacity/eviction, broadcast handlers, WebRTC link upkeep, relay |
| engine/net/p2p.ts | 225 | PeerLink: WebRTC perfect negotiation, unreliable data channel, ICE batching |
| engine/net/protocol.ts | 663 | Binary/JSON wire formats (state, ragdoll, action, hit), validation, sanitising, token bucket, seq window |
| engine/net/config.ts | 93 | Supabase URL/key, STUN, room list, colours, rates, smoothing, limits |
| engine/net/RemotePeer.ts | 248 | Per-peer buffer, interpolation/extrapolation, clock offset, ping, rate buckets |
| engine/net/RemotePlayers.ts | 631 | Avatar rendering: cloned hero, animator, weapons, ragdoll puppet, tags, bubbles, blob shadow |
| engine/net/remoteMoves.ts | 266 | Plays remote moves (swings, slam, bow, star shots, spin, dash) and their FX/sound |
| engine/net/ragdollSync.ts | 199 | RagdollSender / RagdollBuffer / RagdollPuppet |
| engine/net/pvp.ts | 171 | Pvp hit detection (attacker) and validation and shove (victim) |
| engine/net/labels.ts | 199 | Canvas sprites for name tags and chat bubbles |
| engine/net/shirt.ts | 81 | Shader patch recolouring the hero's shirt per player |
| engine/net/service.ts | 158 | Maintenance mode (Supabase table + presence) and new-version reload |
| engine/net/modes/Modes.ts | 740 | Mode controller: election, broadcast, local effects (travel, kit, freeze, size, health), view |
| engine/net/modes/rules.ts | 525 | Referee: per-mode round logic and validation of knockout/bite claims |
| engine/net/modes/defs.ts | 311 | Mode table, constants, rings/hills, arenas and spawns, round state type, parse/pack |
| engine/net/modes/health.ts | 146 | RoundHealth (Juggernaut / Gun Game) |
| engine/net/modes/markers.ts | 289 | World markers for rounds |
| engine/net/modes/arena.ts | 51 | Knockout floating arena geometry |
| ui/netStore.ts | 392 | React store mirroring the network (status, room, players, chat log) |
| ui/OnlinePanel.tsx | 442 | Play Online panel (profile, quick join, private room, public list, code, room lobby) |
| ui/OnlineHud.tsx | 419 | Room chip, touch buttons, chat log/input, player list, keys |
| ui/OnlineShared.tsx | 166 | Status dot, link info, player rows, occupancy, copy button, big code |
| ui/ModesPanel.tsx | 131 | Game modes section with arena picker (inside the room lobby) |
| ui/ModeHud.tsx | 434 | Round HUD, scoreboard, announcement, blindfold, results, O key, modes chip |
| ui/MaintenanceOverlay.tsx | 61 | "Updating — please wait" overlay |

#### Graphics / performance notes

- **Avatars** are full skinned clones, so expect a few draw calls each: body, face, plus weapon copies, tag sprite, bubble sprite and blob. With 7 peers that adds roughly 30–40 draw calls.
  - Geometry and textures are shared. Each avatar has its own skeleton, shirt material (one shared shader program, `shirt.ts:70`), face material and two 512-pixel-wide canvas textures.
  - The animation LOD (45/90 m) and the 240 m cull help.
  - None of this changes with the LOW/MEDIUM/HIGH/ULTRA presets. Only the infection spores check `ctx.quality.particles` (`markers.ts:145`).
- **Markers** are built once on first use: pooled marks and bubbles (12 each), 10 ring meshes sharing one torus, and additive materials with `toneMapped:false`. No per-frame allocation in markers.
- **Per-frame JS cost** is mostly allocation-free in the net layer (shared scratch objects, ring buffers). The exceptions are listed in bug 9.
- **Network cost (Supabase quota).** The relay fans each message out to every other player. `needsRelay()` returns true if **any** peer lacks a direct link, and then **every** player in the room sends relay packets to everyone (`Network.ts:639-644`, `Room.ts:200-207`).
  - A full room of 8 where WebRTC fails: about 8 senders × 2 Hz × 7 receivers ≈ 112 deliveries/s, which is roughly 400k per hour.
  - That could use the free plan's monthly message quota (about 2M at the time of writing; check current Supabase limits) in a few hours of one class session.
  - With direct links working, the steady cost is low: mode heartbeat 1 Hz × 7, chat, emotes, and the 0.5 Hz idle relay only when needed.
  - Every page load also holds a Realtime socket for ServiceWatch, even single-player. That counts towards the concurrent-connection limit, which the game shares with the whole site.
- **No TURN server.** On school networks that block UDP, all play goes over the relay: about 2–4 Hz, smoothed but laggy, with 0.6 s extrapolation. Pvp modes will feel imprecise.

#### Unfinished or missing

- **Maps in online play: the owner's latest request. The work was lost and none of it is in the tree** (checked `git log --all`; there is no party, travel or MapPicker code).
- What exists today:
  - Each player's map is replicated, and avatars on other maps are hidden.
  - Arena modes move everyone to one chosen map.
  - Free roam has no "travel together".
  - The five older modes are island-only (`entrants` only takes players on the isle, `Modes.ts:316-321`). Their geometry (rings, hills, Knockout arena, start spots) is hard-coded to island coordinates (`defs.ts:69-91,154-182`).
  - The player list (`PlayerView`, `netStore.ts:16-24`) does not show which map each player is on, though `NetPeer.map` exists.
- To rebuild the lost design:
  - **Party travel message.** The host broadcasts `{k:'party', s:{base, at, call, off}}` on the `mode` event.
    - `base` is the map where most settled players are; `at` is the round map, or base.
    - Validate it in `Modes.receive`, which today only handles state/suggest/ko/bit/hp (`Modes.ts:191-214`). Give it a rate in `RemotePeer.modeMsgs`.
  - **"Travel together" call.** A local countdown; players can decline (`stay`); non-hosts can suggest a map (`ask`); late joiners get a `join` invite.
    - Use `Game.travelTo`/`worlds.travel` and respect `travelBlock` (boss fights, cutscenes).
  - **Spread arrivals.** A `spots.ts` helper fanning arrivals out over safe spawn spots. Portal maps already have 8 `spawns` each.
  - **Map picker.** SVG emblem cards (`MapPicker.tsx`, `MapEmblems.tsx`) replacing the pill picker in `ModesPanel.tsx:100-127`.
  - **Player list.** Add the map to `PlayerView` with a "Join" button.
  - **"Every mode on every map".** Remove `ModeDef.arena` and parametrise by map:
    - `knockoutArena(map)`, `hillSpots(map)`, `course(map)` (race rings), `startSpot(mode,i,n,map)`.
    - `RINGS`, `HILLS` and `ARENA` become per-map functions, and `ModeMarkers.build` must rebuild the rings per map. It currently builds `RINGS` once (`markers.ts:223-230`).
  - **Unfinished in the lost branch:** the in-game travel prompt and two-player tests.
- **Co-op boss fights / "Boss Raid" mode:** not present. Bosses are local per player, and `setArena` removes the map's boss during rounds.
- **Untested:** Infection, Juggernaut Chaos and Gun Game with two or more real clients, touch controls on phones, and behaviour on school networks (firewalled UDP, WebSocket filtering).
- **Safety and moderation for a school:** missing.
  - No word filter on names or chat.
  - No mute, block or report.
  - No host kick.
  - Public rooms are open to anyone on the internet.

#### Suspected bugs

> Verification tags were added by the report editor after an independent re-check. Severity in the tag is the verified one; the reader's own rating is left in the text.

1. **[Verified — high, see B01]** **engine/net/modes/Modes.ts:246-247, 270-277, 548-553** — Any short Realtime drop resets the round locally.
   - `update()` calls `reset()` whenever `link.online()` is false, and `Room.online` goes false on any CHANNEL_ERROR, TIMED_OUT or CLOSED (`Room.ts:282-284`).
   - *If the host's socket blips:* its state becomes idle. After it reconnects it is elected again, adopts the idle state, and never broadcasts, because there is no heartbeat in idle. Every other client is left in a "live" round at 0:00 that never ends, with pvp on, lent weapons and markers, until the host starts another round.
   - *If a non-host blips during an arena round on, say, Neon:* `travel()` sends them home to the island, their loadout is restored and their health refilled. The next heartbeat sends them back through another portal trip.
   - Severity **high**, confidence **likely**.
2. **[Verified — medium, see B05]** **Modes.ts:298-310 with Network.ts:166-172** — The round freezes when the host's tab is hidden.
   - The engine only ticks inside `requestAnimationFrame`, which browsers stop in background tabs. The referee, the clock and the heartbeats stop.
   - `elect()` ignores `away` and silence, so nobody takes over while the host is still in presence.
   - Example: the host switches tabs or minimises the window, and the round stops for everyone. Clients show the clock counting down locally to 0 with no results.
   - Severity **high**, confidence **likely**.
3. **[Verified — low, see B32]** **Modes.ts:298-310** — Host election compares the local `Date.now()` with the **peer's own clock** (`joinedAt` from presence).
   - With a clock skew of more than about 4 s, two clients can each think they are the host.
   - Example: the host's PC clock is 1 minute fast. The others see its `joinedAt` in the future and elect another host. Each side ignores the other's `state` messages (`Modes.ts:196`), so a round starts on only half the screens.
   - Severity **medium**, confidence **likely** (needs a skewed clock).
4. **[Verified — medium, see B06]** **Modes.ts:316-321, ui/ModesPanel.tsx:33, ui/OnlinePanel.tsx:383** — AFK players become contestants.
   - `entrants()` only checks `p.ready` and the map, not `p.away`. Players on the title screen, paused or on the victory screen are dealt into rounds and count towards `minPlayers`.
   - `ModesSection` is also rendered in the **title-screen** Online panel. The host can start a round from the title, which enters the host while AFK; `game.resume()` does nothing on the title.
   - Example: a paused player is made It in Tag, or the Juggernaut. `locate()` returns null for away players and `Pvp.receive` drops hits while not playing, so nobody can tag or hurt them. The round is pointless, and an AFK Juggernaut wins on reign time.
   - Severity **medium**, confidence **confirmed**.
5. **[Verified — medium, see B07]** **modes/health.ts:132-137 with rules.ts:494-502** — Fall knockouts on portal maps are almost never credited.
   - A fall is reported when the victim dies, which is at `killY`, 26–41 m below the floor (`worlds/defs.ts:112-265`).
   - The host's `plausible()` then requires attacker–victim distance ≤ reach + 5 m (8.4 m for fists, 12.5 m for a hammer).
   - Example: hammer someone off the Sky Isles in Gun Game. No credit and no rung, even though the comment promises one.
   - Severity **medium**, confidence **likely**.
6. **[Verified — medium, see B08]** **Spoofable sender identity — Room.ts:493-498, Modes.ts:194-200, protocol.ts:521-533.**
   - `from` is a self-declared field on broadcast. Peer ids are chosen by the client, and the host is simply the lowest id.
   - A modified client can send chat that shows under another student's name, forge the host's `state`, or take hosting by picking id `00000000`.
   - Severity **medium** (in a school setting), confidence **confirmed** (by design).
7. **[Verified — low, see B33]** **rules.ts:471-479, 486-491** — Gun Game can be won without fists.
   - Reaching the last rung and then landing a knockout with the *previous* rung's frostHammer (allowed as an "in-flight" grace) wins outright, because the win check only looks at `credit.score`, not the weapon.
   - Severity **low**, confidence **likely**.
8. **[Verified — low, see B34]** **modes/markers.ts:285-289 vs modes/health.ts:139-145, Modes.ts:96** — Others see spawn protection at the wrong time.
   - Other clients show the protection bubble 3–5 s after a knockout.
   - The real local protection runs from respawn, about 2.7 s after the knockout (2.15 s wait plus 0.55 s fade), to about 4.7 s.
   - So the bubble appears late and stays about 0.3 s after protection ends.
   - Severity **low**, confidence **likely**.
9. **[Not confirmed on verification — see Section 10.3]** **Modes.ts:560-572, 730-735; rules.ts:168, 249, 325-326, 359-360** — Per-frame allocations.
   - `lendKit` builds an array and `join()` string every frame (Gun Game, Juggernaut, Knockout).
   - `publish()` builds a key string every frame.
   - The host's referee runs `filter` and `every` closures every frame.
   - Small, but it adds GC pressure on Chromebooks.
   - Severity **low**, confidence **confirmed**.
10. **[Verified — low, see B35]** **RemotePlayers.ts:204-214, 432-448; gameplay/weapons/models.ts:92-94** — Bow-string geometry leaks.
    - Every avatar that ever holds a bow gets its own string geometry. It is pushed to `kit.strings` and only freed when the whole Network is disposed. `Avatar.dispose` does not release weapon copies.
    - Example: many joins and leaves in a long session slowly grow GPU buffers.
    - Severity **low**, confidence **confirmed**.
11. **[Verified — low, see B36]** **service.ts:18, 48-53, 105-112** — `starfall_status` is not in the repo's schema (`supabase/migrations/001_full_schema.sql`).
    - If it doesn't exist in the live project (or isn't in the realtime publication), maintenance mode silently never works. The postgres_changes channel may also error and be retried by realtime-js, which adds needless traffic.
    - Severity **low**, confidence **possible** (the live project was not inspected).
12. **[Verified — low, see B37]** **ui/ModeHud.tsx:66, 71** — The Hide-and-Seek blindfold is only a HUD overlay, and the whole mode layer fades out when not `playing`.
    - The seeker can press Esc during the 20 s count. The pause menu then shows the world behind it, re-rendered every 4th frame (`Game.ts:1205-1210`).
    - Severity **low**, confidence **possible** (depends on how opaque the pause backdrop is).
13. **[Verified — low, see B38]** **ui/ModesPanel.tsx:50** — Wrong duration labels.
    - `Math.round(duration/60)` shows "3 min" for the 150 s modes (Tag, Infection) and for KotH's 160 s.
    - Severity **low**, confidence **confirmed**.
14. **[Verified — low, see B39]** **ui/OnlinePanel.tsx:72-77** — Join-by-code accepts only exactly 5 characters.
    - Room codes may be 3–12 characters (`protocol.ts:568-575`), so typing a public code such as `sunset` is refused with a misleading message.
    - Severity **low**, confidence **confirmed**.
15. **[Not confirmed on verification — see Section 10.3]** **Network.ts:419-440** — `update()` logs only the first error (`failedUpdate`).
    - If an avatar or remote update throws every frame, `modes.update` (later in the same try block) never runs again and nothing more is logged.
    - Severity **low**, confidence **possible**.

#### Weaknesses and improvement ideas (ordered by value)

1. **Make rounds survive network blips and host absence** (bugs 1–3).
   - Keep the round state through short disconnects; only reset after leaving or after about 10 s offline.
   - Have the host broadcast `idle` once when it ends or loses a round.
   - Have non-hosts end a round themselves if they hear nothing for about 5 s, then re-elect.
   - Exclude `away` and silent players (`RemotePeer.silence()`) from election.
   - Elect on `joinedAt` measured locally (`peer.knownAt`) instead of the remote wall clock.
2. **Rebuild "maps in online"** as described in *Unfinished*. This is the owner's latest request.
   - Start with the player-list map column and Join button (cheap, high value).
   - Then party travel, then per-map mode geometry so all 8 modes run on all 7 maps.
3. **School safety.**
   - A word filter for names and chat.
   - Mute and kick (the host can already rule rounds; add a `kick` message that clients obey from the host).
   - An option to hide public rooms or disable chat in a "classroom" setting.
   - Per-room passwords, or only private rooms by default.
4. **Filter AFK players** (`p.away`, `phase !== 'playing'`) out of `entrants()`, and hide ModesSection or the Start buttons on the title screen (bug 4).
5. **Network reliability and cost on school networks.**
   - Add a TURN server, or accept and document relay-only play.
   - Make relay sends targeted: only peers that need the relay should consume it. Today one firewalled player makes everyone broadcast.
   - Show a "Relay — may lag" warning before pvp modes.
   - Add a usage meter or kill switch in `config.ts` to protect the free-tier quota.
   - Open the ServiceWatch socket lazily, only when the player opens Online, or poll `/version.json` instead.
6. **Gun Game balance.** Fists (34 damage) outclass the first rungs: the star blaster does 10 and the bow 17–44.
   - Since fists are always in hand and a fists knockout also promotes the attacker, players will just punch.
   - Either remove fists from the kit until the last rung, or don't promote on non-rung weapons.
   - Also check the weapon in the last-rung win condition (bug 7).
7. **Add server-side trust where it is cheap.**
   - Use Supabase Realtime authorization or signed presence so `from` can't be forged.
   - At minimum, check that a broadcast's `from` matches the presence key it came from. That would need a server component, so it is a longer-term idea.
8. **Credit fall knockouts properly** (bug 5): have the victim report the knockout at the moment of the last hit's launch, or have the host keep a short history of positions per player.
9. **Tie remote-avatar cost to quality presets**: fewer animator updates, no blob, and no tags beyond 30 m on LOW. Also tie the remote ragdoll puppet distance limit to the presets.
10. **Gamepad support** for the player list, emotes and Game modes (for example, hold Select, D-pad emotes).
11. **Clean code duplication.** `SHIRT_COLORS` and `CHAT_MAX` are defined in both `engine/net/config.ts` and `ui/netStore.ts`, and `NAME_MAX` in both `config.ts` and `ui/OnlinePanel.tsx:22`. Import them from one place.
12. **Automated tests** (all test harnesses were lost):
    - A two-page Playwright test that joins one private room, checks avatars, chat and the player list, starts each arena mode on two maps, and simulates a host disconnect and a hidden tab.
    - Unit tests for `parseRound`, `decodeState/Action/Hit` and `Referee` (pure functions, easy to cover).

---

### 6.7 User interface: menus, HUD, loading screen and touch controls

#### Overview

**In plain words.** Everything the player sees that is not the 3D world itself is plain React and HTML layered on top of the WebGL canvas. Here is the order a player meets it in:

1. A short "Made with three.js" card, which any key or click skips.
2. A loading screen: a drawn island at dusk, a progress bar with a percentage and rotating tips.
3. On the very first launch only, a "Choose your device" screen that picks a graphics preset.
4. The title menu over the live 3D island.
5. In play: a HUD (hearts, dash meter, compass, shard counter, hotbar, boss bar, prompts, toasts), a dialog box, cutscene letterbox bars with subtitles, a pause menu (map, travel, online, settings, controls), a victory card and a maintenance notice.

On phones and tablets an on-screen stick and action buttons appear. Every menu can be driven by mouse, keyboard or gamepad.

**Technically.** `StarfallGame.tsx` is the React host. It dynamically imports `engine/Game` (so three.js never reaches the server bundle), creates exactly one `Game` per mount (safe under StrictMode) and puts the UI components inside a `GameContext`. The UI never polls the engine for game state. State reaches it three ways:

- `ui:*` events on the engine's event bus. `UiStore` (`ui/uiStore.ts`) subscribes once and turns them into a React external store.
- The engine's `HudStore` (`engine/store.ts`), which the engine refreshes 10 times per second (`Game.ts:1056`).
- A few direct `useBus` subscriptions.

React reads all of these through `useSyncExternalStore` hooks in `ui/context.ts`. Anything that has to move every frame (the compass strip, the touch stick, damage numbers, the skip ring) is written straight to DOM styles from a `requestAnimationFrame` loop, with no React re-render.

The look comes from one design system:

- Colours: ink `#0B0F14`, amber `#F5B455`, off-white `#F3EEE6`, heart red `#E8664F` (`ui/theme.ts:3-6`).
- Fonts: Nacelle for headings and Inter for body text.
- One control family in `ui/controls.tsx`: `MenuList`, `Button`, `Chip`, `Slider`, `Toggle`, `Segmented`, `Tabs`, `KeyCap`.
- Motion: CSS keyframes in `ui/ui.module.css`, with a `prefers-reduced-motion` block.

The online panels (OnlinePanel, OnlineHud, OnlineShared, ModesPanel, ModeHud, netStore) belong to another section. Here is how they are reached:

- `OnlineLayer` (chat, player list) and `ModeLayer` (round HUD) are mounted by `StarfallGame.tsx:163-164`.
- `NetChip` sits in the HUD's left column (`Hud.tsx:55`).
- `OnlinePanel`, with its `ModesSection`, opens from Title › Play Online (`TitleScreen.tsx:127-133`) and from Pause › Online (`PauseMenu.tsx:88-94`).
- The **O** key opens Pause › Online directly while in a room (`ModeHud.tsx:34-61`).

#### Features and mechanics

**Screen stack (z-order, bottom to top)** — `StarfallGame.tsx:157-176`:

| Layer | z | When visible |
|---|---|---|
| Canvas | – | always |
| ScreenFx: low-HP vignette (10), damage tint (11), flash (12), fade (15) | 10–15 | events |
| CutsceneOverlay: letterbox bars, subtitles, skip control | 20 | letterbox on |
| Hud | 30 | phase `playing` or `dialog` (`inert` otherwise) |
| TouchControls | 35 | touch devices, phase `playing` |
| Announcements: toasts, shard banner | 40 | playing, cutscene or dialog |
| ModeLayer | 44 | a mode round exists |
| DialogBox | 45 | `ui:dialog` non-null |
| TitleScreen, PauseMenu, VictoryScreen | 50 | phase `title`, `paused`, `victory` |
| LoadingScreen | 80 | loading, and until the map image is generated |
| RuntimeError banner | 90 | engine error after boot |
| MaintenanceOverlay | 95 | `net:maintenance` |
| Splash | 100 | first ~3 s |

The fade (z 15) sits **below** the HUD, so the HUD and subtitles stay readable over black travel and death fades. This is intentional.

**1. Splash ("Made with three.js")** — `Splash.tsx`. Status: **working**.
- The card fades in, holds for 2.4 s, then fades out over 650 ms.
- Any click, tap or key skips it (280 ms fade). Ctrl, Meta, Alt and F-keys are let through. A skipping input is swallowed in the capture phase, so it never presses a button underneath.
- Loading continues underneath, so the splash costs no time.
- It has `aria-hidden`.

**2. Loading screen** — `LoadingScreen.tsx`, `StarfallGame.tsx:174,182-191`. Status: **working, and its progress is real**.
- The scene is pure CSS plus one SVG: a seeded star field (130 stars drawn as box-shadows on one element), 22 twinkling stars, 2 shooting stars, the island silhouette with pines, palms and a pier, lit windows, a Beacon halo that brightens with progress (`--lit = 0.25 + 0.75·p`), and 9 water glints.
- It shows the wordmark, then **7 star icons that light as progress passes each 1/7**, a 6 px bar with a moving glowing head, the current step label ("Raising the island…") and an integer percentage.
- The bar **never runs backwards**: it keeps the highest value seen (`LoadingScreen.tsx:101-106`).
- **Progress source.** `Game.load()` (`engine/Game.ts:241-303`) runs 21 named steps with weights, for a total weight of 26.5 (25.5 for the steps plus 1 for the shader warm-up).
  - Each step emits `ui:load` with `(done + weight·f)/total`.
  - The textures step reports sub-progress per texture.
  - "Warming up shaders" (`compileAsync`) is the last segment. Only after it does the engine emit `progress: 1, label: 'Ready'`.
  - After the phase turns to `title`, the loading screen stays up (bar at 100 %, label "Charting the island") until the pause-map image has been generated (`StarfallGame.tsx:120-139`), then fades out over 700 ms.
- **14 rotating tips**, one every 6 s (`LoadingScreen.tsx:15-31`).
- **Error state**: "The island could not load", a friendly explanation (special wording for WebGL), the raw message, **Try again** (reloads the page) and **Back to the Arcade** (a link to `/games`; hidden in the standalone build via `NEXT_PUBLIC_STARFALL_STANDALONE`).
- Accessibility: `role="progressbar"` with `aria-valuenow`, a status line, `aria-busy`.
- The owner's "loading screen redesign with real progress, percentage and rotating tips" is therefore **already largely met**. What is missing is per-asset detail beyond textures, and any estimate of time remaining.

**3. Device setup (first launch)** — `DevicePicker.tsx`, `TitleScreen.tsx:48,95-107`. Status: **working**.
- Shown before the title menu while `profile.deviceSetup` is false. It can be shown again from Settings › Graphics.
- Four cards:
  - Chromebook / school laptop → Low
  - Laptop or PC → Medium
  - Gaming PC → High
  - Phone or tablet → Low
- It pre-selects a recommendation from the user agent and the GPU name (`engine/settings.ts:recommendDevice`: CrOS → chromebook; NVIDIA/RTX/Radeon RX/Apple M → gaming; SwiftShader/llvmpipe/Mali/Adreno/Intel UHD → chromebook).
- **Continue** applies `quality` and stores the flag.
- When opened from Settings it adds **Back**, and Esc goes back through the back stack (`nav.ts:63-88`).

**4. Title screen** — `TitleScreen.tsx`. Status: **working**.

The left column holds the wordmark, the line "Seven stars fell on the island…", the menu, and a footer with the best time (or "A third-person island adventure"). Sub-panels open on the right. Menu items:

| Item | Action | Works |
|---|---|---|
| Arcade (chip, top-left; hidden when standalone) | `next/link` to `/games` | yes |
| Continue (only if a story save with `introSeen` exists; meta "Place · n of 7 shards") | `game.continueGame()` | yes |
| New Game | No save: `game.newGame()`. With a save: a confirm panel, **Erase and start** (danger) or **Keep my save** | yes |
| Creative ("Build & fly · no enemies") | `game.startCreative()` (own save slot, every weapon and map, flying, build mode on, a device-specific toast) | yes |
| Play Online (meta: room name and head count) | OnlinePanel. Its primary button is **Start** (continues, or begins a new journey) | yes (other section) |
| Settings | SettingsPanel | yes |
| Controls | ControlsPanel | yes |
| Credits | CreditsPanel (asset credits for the CC0 Quaternius, KayKit and Kenney models and the "Low Poly Boy" hero; fonts; Web Audio) | yes |

- The save summary is loaded lazily by importing `engine/save` and `engine/world/level` (`TitleScreen.tsx:52-70`).
- On desktop a hint row in the bottom-right shows ↑ ↓ Select and Enter Confirm.

**5. Pause menu** — `PauseMenu.tsx`. Status: **working**.
- Opened by Esc or P, by losing pointer lock (`Game.ts:174-182`), by gamepad Menu, by the touch Pause button (`Hud.tsx:171-188`), or when the tab is hidden (`Game.ts:126-133`).
- **M** while playing opens it straight onto the Map. `uiStore.ts:126-128,175` remembers an M press for 600 ms, or a held gamepad View button.
- The heading is the current zone name (in portal maps, the map name).
- Desktop shows run stats (time, shards with 7 star pips, sparks n/total, falls). Phones get a one-line summary instead.
- Esc or P closes one level at a time: a nested view first, then the panel, then the menu itself. A 350 ms guard stops the key that paused from instantly resuming (`PauseMenu.tsx:20,65-81`).

| Item | Action | Works |
|---|---|---|
| Resume | `game.resume()` (re-requests pointer lock from the click) | yes |
| Map | MapPanel | yes |
| Travel (meta "n of 7 open") | TravelPanel | yes |
| Online (meta: room code and count, or "Play with friends") | OnlinePanel, primary **Resume** | yes |
| Settings / Controls | shared panels | yes |
| Spawn enemies (Creative only) | SpawnerPanel | yes |
| World enemies On/Off (Creative only) | `game.setCreativeEnemies()`; also clears the current map's guards | yes |
| Restart from checkpoint | resume, then `respawn()` | yes |
| Quit to title | confirm panel: **Quit to title** (danger) or **Keep playing** | yes |

**6. Map panel** — `MapPanel.tsx`. Status: **working**.
- A top-down island image, 384² px, generated once on a 2D canvas from the heightfield (`Game.ts:536-573`) and cached as a data URL.
- Over it: a survey grid, N marker, lanterns (lit or unlit), the Beacon, the portal arches (violet when open, grey when sealed), and a player arrow rotated by yaw.
- Every shard is shown **at its exact position**. Uncollected ones have a pulsing ring.
- Hover, tap or keyboard focus on a shard shows a tooltip with its name and hint. The shard list on the right is keyboard-navigable.
- The portal list shows "Sealed — requirement", "The X waits beyond the arch" or "X defeated". There is a legend.
- In a portal map the player arrow is replaced by "Away from the island, in X. Its golden arch leads home."
- The data is a one-time snapshot, which is valid because the world is frozen while paused.

**7. Travel panel (Map Manager)** — `TravelPanel.tsx`. Status: **working**.
- Lists the Isle plus the 6 portal maps (rift, frost, volcanic, sky, neon, glitch), each with a coloured diamond.
- Each row ends in one of: "You are here", **Travel**, or "Sealed" with a lock and the unlock text.
- **Travel** calls `game.travelTo(id)`. That resumes the game and goes through the arch exactly as walking in would.
- When travel is blocked (a mode round, a boss fight, a cutscene, or already travelling; `Game.ts:639-646`), an amber notice explains why and the buttons are disabled (an error blip and a shake).
- No online "travel together": that work was lost.

**8. Enemy spawner (Creative)** — `SpawnerPanel.tsx`. Status: **working**.
- Six mob cards and four boss cards, built from `MOBS` and `BOSSES`.
- A click resumes the game and spawns the enemy ahead of the player: mobs at 6 m, bosses at 9 m on a summoning circle (`Game.ts:402-406`).
- **Clear spawned enemies** removes every enemy in the `sandbox` group.

**9. Settings** — `SettingsPanel.tsx`, shared by the title and pause menus. Every setting the menu exposes (defaults from `engine/settings.ts:21-35`):

| Tab | Setting | Control | Range / default | Applied by |
|---|---|---|---|---|
| Graphics | Quality | Segmented Low/Med/High/Ultra, with a hint line | default `high` | `Game.applySettings`; post-processing, shadows, grass and foliage all update live |
| Graphics | Auto resolution | Toggle | on | `Game.autoQuality`: below 48 fps for 2 s, render scale −0.12 (floor 0.55); above 58 fps for 6 s, +0.08 |
| Graphics | Render scale | Slider | 50–100 %, step 5, default 100 % | pixel ratio |
| Graphics | Field of view | Slider | 50–90°, default 62° | camera |
| Graphics | Show FPS | Toggle | off | HUD top-right |
| Graphics | Run device setup again | Button | – | opens DevicePicker inside the panel |
| Audio | Master / Music / Sound effects / Ambience | Sliders | 0–100 %, step 5; defaults 80/55/80/70 | `audio.applySettings()` |
| Controls | Look sensitivity | Slider | 0.20–3.00×, default 1 | `input.sensitivity` (mouse, touch, right stick) |
| Controls | Invert vertical look | Toggle | off | `CameraRig.ts:212` |
| Gameplay | Camera shake | Toggle | on | `CameraRig.ts:182,226,270`, `Game.ts:824` |
| Gameplay | Subtitles | Toggle | on | `CutsceneOverlay.tsx:33` |
| footer | Restore defaults | Button | resets everything except Quality | yes |

- Toggles and presets apply immediately.
- Slider changes show a live local draft and are committed through a `CommitQueue` with a 180 ms debounce. Each commit re-applies the renderer settings and is written to localStorage through `storeProfile`.
- "Changes are saved automatically."
- Status: **all wired and working**.
- Missing settings: key rebinding, UI or text scale, a reduced-motion or flash option, language, a fullscreen toggle, colour-blind options, deleting a save.

**10. Controls reference** — `ControlsPanel.tsx`. Status: **working, read-only**.
- Three tabs: Keyboard & mouse (28 rows), Gamepad (20 rows), Touch (14 rows).
- It opens on the tab for the current device.
- It omits **O** (game modes), the arrow keys for movement, and Enter as interact (see Bugs).

**11. HUD** — `Hud.tsx`. Status: **working**.

Top-left:
- The Pause button (touch only).
- **Hearts**: `maxHp` defaults to 5. A lost heart scales down and the row shakes for 360 ms. A gained heart pops. The last heart pulses at 1.1 Hz.
- In Creative, a "Creative" badge (plus "Flying") replaces the hearts.
- **Dash meter**: a bar on desktop; on touch it is a ring around the Dash button.
- The online chip.
- **Objective line**: shown for 6 s, then fades over 750 ms. Hidden during boss fights.

Top centre:
- **Compass** (`Compass.tsx`): a ±100° strip with a tick every 15°, N/NE/E… labels, and N in amber.
  - Up to 8 markers (shard, beacon, portal, boss). The nearest one is enlarged and labelled "n m".
  - Markers behind the camera are pinned to the edge with a chevron.
  - Marker positions are re-projected every frame from `cameraRig.yaw`. The marker data itself refreshes at 10 Hz.
  - The engine supplies, in order: open, unbeaten portal arches; then either the remaining shards, or the Beacon once all 7 shards are found (`Game.ts:1059-1076`, `Worlds.ts:242-256`).
- **Boss bar**: name, a red gradient fill, a pale "recent damage" bar that lags 300 ms and drains over 700 ms, ticks at 1/3 and 2/3, three phase pips. When the boss is vulnerable the fill turns amber, glows (0.83 Hz) and reads "Stunned — strike now!".

Top-right:
- 7 shard slots (filling with a spin-pop animation), a sparks counter with total, and FPS when enabled.

Centre:
- A zone title card for 4.2 s on entering a new zone.
- Floating **damage numbers** (`DamageNumbers.tsx`): a pool of 14 spans fed by `enemy:hit`, projected through the engine camera, 0.9 s life, rising 1.1 m with sideways drift. Amber when the hit kills. Bigger at ≥ 60 damage.
- Bow crosshair with a draw ring; a build-mode "+" crosshair.

Bottom:
- Interaction prompt: a key cap with the device's own key, or an amber icon on touch.
- **Weapon hotbar**, shown when 2 or more weapons are owned. Slot numbers follow the global `HOTBAR` order (1 fists … 8 comet launcher). Clicking or tapping a slot equips it.
- **Build bar** in build mode: 12 block icons as CSS 3D cubes painted with the block textures, a count against the cap, and key hints (LMB place · RMB break · R rotate · B exit).
- "Click to look around" while the pointer is not locked (desktop).

**12. Dialog box** — `DialogBox.tsx`. Status: **working**.
- An NPC/sign dialog with a 45 characters/s typewriter.
- The first press of E, Space, Enter or a left click completes the line. The next press calls `game.advanceDialog()`.
- Those inputs are intercepted in the capture phase so the engine doesn't act twice.
- Page dots and an "E Continue/Close" hint ("Tap" on touch).

**13. Cutscene overlay** — `CutsceneOverlay.tsx`. Status: **working**.
- Letterbox bars, 11.5 vh each, slide in over 650 ms.
- Subtitles with the speaker name, gated by the Subtitles setting.
- Skipping: on desktop, a ring fills while Space or Enter is held (700 ms, matching the engine's `skipHeld`). On touch, a **Skip** button skips at once.

**14. Announcements** — `Announcements.tsx`.
- Toasts in the top-right: at most 3, 3.4 s each, 6 kinds with their own icons.
- The "Star shard recovered" banner: shard name in large type, a pip row and n/7, for 4.3 s.
- Both stay visible through cutscenes and dialogs. Status: **working**.

**15. Screen effects** — `ScreenFx.tsx`.
- `ui:fade`: a black overlay with a duration supplied by the engine (portal travel, death, cutscenes).
- `ui:flash`: 0.85 opacity, then fades out. It is used once per boss death (white, 0.5 s) and in the intro and Beacon cutscenes. These are single flashes, within the 3 Hz rule.
- Damage vignette: 620 ms. It cannot repeat faster than about 0.8 Hz because of the player's 1.3 s invulnerability (`player/control/tuning.ts:119`).
- Low-HP vignette pulse: 0.6 Hz.
- The fade is reset to clear whenever the phase becomes `title`.

**16. Victory screen** — `VictoryScreen.tsx`. Status: **working**.
- "The Beacon burns again".
- Rows: time (with a "New best" badge; Creative runs never count), the previous best, star sparks n/total, gloomlings defeated, falls.
- **Keep exploring** (`game.resume()`) and **Title screen** (`game.quitToTitle()`). Esc behaves like Keep exploring.

**17. Maintenance overlay** — `MaintenanceOverlay.tsx`. Status: **working** (driven by the network service).
- "Updating — please wait" with three slow ripples (4.8 s cycle) and a live count of waiting players.
- It swallows every key and covers the screen.
- When maintenance ends it shows "Loading the new version…" and the network service reloads the page. The engine also quits to the title (`Game.ts:233-236`).

**18. Runtime error banner** — `StarfallGame.tsx:193-204`.
- If a frame throws after boot, the engine stops its loop and emits `ui:error` (`Game.ts:1214-1218`).
- A bottom banner then shows the message and a **Reload** button.

**19. FeaturedBanner** — `FeaturedBanner.tsx`. This is **not part of the game**: it is the "Starfall Isle — Play now" card on the Next site's `/games` page (`app/games/page.tsx:4,173`), with its own SVG sunset island. Status: working; Next site only.

#### Controls

**Menus (every screen)** — `nav.ts`:
- ↑/↓ and Tab/Shift-Tab move between `[data-nav]` controls, wrapping at the ends. Tab never leaves the active layer.
- ←/→ change sliders, toggles, segmented controls and tabs. On side-by-side buttons and the device cards they step like ↑/↓.
- Enter or Space activate (key repeat is ignored). Esc or Backspace go back one level. In the pause menu, M toggles the map.
- Hovering with the mouse moves focus (`hoverFocus`), so mouse and keyboard always share one highlight.
- Gamepad (polled by rAF only while a menu is open; first pad found) is translated into key events on the focused element:
  - D-pad or left stick (threshold 0.55) → arrows, repeating after 380 ms and then every 110 ms.
  - A → Enter. B → Esc. Menu (button 9) → Esc.
  - Buttons already held when the menu opens are ignored until released.

**In play** (engine `input.ts`, as presented to the player):

| Action | Keyboard / mouse | Gamepad | Touch |
|---|---|---|---|
| Move | WASD (arrows also work, not listed) | L stick | left 45 % of the screen: floating stick, max radius 56 px; sprints past 92 % |
| Look | mouse (pointer lock; drag when unlocked) | R stick | drag on the right side |
| Jump / double jump | Space | A | Jump (80 px) |
| Sprint | Shift | RB/RT | push the stick to its edge |
| Dash | Q / right click | B | Dash (with charge ring) |
| Roll · slide | V · C at a sprint | LT · L3 | Roll (slides at a sprint, `TouchControls.tsx:64-71`) |
| Attack | F / left click | X | Spin/Slash/Slam/Shoot/Fire/Launch, following the weapon |
| Weapons | 1–8, wheel | D-pad ←/→ | tap the hotbar |
| Interact | E (and Enter) | Y | Use (highlighted when a prompt is up) |
| Zoom | + / −, Alt + wheel | D-pad ↑/↓ | none |
| Map · Pause | M · Esc/P | View · Menu | Pause button (top-left) |
| Build · place · break · rotate | B · LMB · RMB · R | LB · X · B · R3 | Build/Done · Place · Break · Turn |
| Ragdoll · emote | R · G | R3 · – | – |
| Chat · players · modes | Enter/T · hold Tab · O | – | buttons on the online chip |
| Skip cutscene | hold Space/Enter for 0.7 s | hold A | Skip button |

The touch layout is chosen **once at boot**: `(pointer: coarse)` (`Game.ts:137`), or `?touch=1` in the URL (`StarfallGame.tsx:79`). Touch buttons call `game.setVirtualButton(action, down)`. They release on pointer up, pointer cancel, lost capture and unmount.

#### Architecture

- **Host** (`StarfallGame.tsx`):
  - Creates `UiStore` and `NetStore`, then dynamically imports and constructs `Game`.
  - `store.attach(game)` and `net.attach(game)`; sets `window.__starfall = game` (`:78`); `game.load()`.
  - Hides page scroll and restores it on unmount.
  - Unlocks audio on the first pointer or key event.
  - Pre-generates the map image while the loading screen is still up.
  - The cleanup detaches both stores and calls `game.dispose()`.
  - The root `div` carries `data-touch`, which the CSS uses to grow targets to 44 px.
  - Clicking the canvas while playing and unlocked re-requests pointer lock.
- **`UiStore`** (`uiStore.ts`):
  - Subscribes to `ui:phase`, `load`, `error`, `objective`, `prompt`, `dialog`, `subtitle`, `letterbox`, `toast`, `shardBanner`, `victory`, and to `pointerlockchange`.
  - Owns the timers: objective 6000 ms, toasts 3400 ms (max 3), banner 4300 ms. Exit animations get 380–750 ms of grace.
  - `updateSettings(patch)` forwards to `game.updateSettings` and mirrors the result.
  - `setPausePanel(panel)`; `PausePanel` = `'root'|'map'|'travel'|'settings'|'controls'|'online'|'spawner'|'quit'`.
  - When the phase becomes `title` it clears all transient UI.
- **Hooks** (`context.ts`):
  - `useUi`, `useNet`, `useHud`: selector-based `useSyncExternalStore`. A selector must return stable values.
  - `useBus`: event subscription for a component's lifetime.
  - `playUi`: a UI sound that never throws.
  - `usePresence`: keeps a component mounted for its exit animation.
- **Engine API the UI depends on** (a contract):
  - `game.newGame / continueGame / startCreative / pause / resume / restartFromCheckpoint / quitToTitle / travelTo / getTravelInfo / getMapInfo / getMapImage / spawnEnemy / clearSpawnedEnemies / setCreativeEnemies / creativeEnemies / hasSave / bestTime / needsDeviceSetup / recommendDevice / completeDeviceSetup / updateSettings / settings / skipCutscene / advanceDialog / setVirtualButton / requestPointerLock / phase / isTouch / hud / bus`.
  - Direct engine reach-ins: `ctx.weapons.equip`, `ctx.build.select`, `ctx.input.touchStick`, `ctx.input.device`, `ctx.cameraRig.yaw`, `ctx.camera`, `ctx.player.grounded/motion.speed`, `ctx.audio.ui`.
  - HUD fields used (`engine/store.ts:30-57`): `hp, maxHp, shards[], sparks, sparksTotal, playTime, deaths, zone, fps, dash, compass[], heading, weapons, weapon, aim, boss, build, creative, flying`.
- **Navigation** (`nav.ts`):
  - `useMenuNav({scope, enabled, onBack, onKey})` attaches window `keydown`/`keyup` listeners and gamepad polling while enabled.
  - `useBackHandler` pushes nested-view handlers onto a module-level back stack; `goBack` runs the innermost one.
  - `focusFirst` and `focusEl(quiet)` avoid a hover sound when focus is restored.
  - `keepFocus` stops clicks on empty space from dropping the selection.
- **Lifecycles**:
  - Every rAF loop (Compass, touch Stick, DamageNumbers, skip ring, gamepad poll, typewriter) is cancelled in its effect cleanup.
  - Global listeners (DialogBox, Splash, MaintenanceOverlay, OnlineLayer, ModeLayer, uiStore) are removed on cleanup.
  - Map travel does not remount the UI, so there is no per-travel UI leak.
- **Capture-phase key interceptors**, which must stay ordered:
  - Splash (swallows keys until it is done).
  - MaintenanceOverlay (swallows everything).
  - DialogBox (E, Space, Enter).
  - OnlineLayer (Enter/T, Tab, G).
  - The engine `Input` listens to window `keydown` in the bubble phase.

#### Files

| Path (relative to components/games/starfall/) | Lines | Purpose |
|---|---|---|
| StarfallGame.tsx | 204 | React host: boot, Game lifecycle, layer stack, loading gate, runtime error banner |
| ui/uiStore.ts | 237 | Turns `ui:*` events into UI state; timers; settings mirror; pause-panel state |
| ui/context.ts | 78 | GameContext and hooks (`useUi/useNet/useHud/useBus/usePresence/playUi`) |
| ui/nav.ts | 240 | Keyboard, mouse-hover and gamepad menu navigation; back stack |
| ui/controls.tsx | 522 | Shared controls: MenuList, Button, Chip, KeyCap, PanelHeader, SettingRow, Slider, Toggle, Segmented, Tabs |
| ui/Panel.tsx | 52 | Right-hand panel frame and the Esc/Back chip |
| ui/theme.ts | 33 | Colour tokens, `cx`, `formatTime`, label style, `STANDALONE` flag |
| ui/ui.module.css | 1010 | Motion, surfaces, buttons, loading scene, HUD effects, reduced-motion overrides |
| ui/icons.tsx | 486 | 48 hand-drawn inline SVG icons |
| ui/weaponIcons.ts | 9 | WeaponId → icon map |
| ui/Wordmark.tsx | 32 | STARFALL ISLE wordmark (shared by the loading and title screens) |
| ui/Splash.tsx | 74 | "Made with three.js" boot card |
| ui/LoadingScreen.tsx | 252 | Loading scene, real progress, tips, error state |
| ui/TitleScreen.tsx | 225 | Title menu, new-game confirm, first-launch device gate |
| ui/DevicePicker.tsx | 96 | Choose-your-device preset picker |
| ui/PauseMenu.tsx | 239 | Pause menu, run stats, quit confirm |
| ui/SettingsPanel.tsx | 184 | Settings (4 tabs) with debounced slider commits |
| ui/ControlsPanel.tsx | 111 | Control reference for 3 schemes |
| ui/CreditsPanel.tsx | 41 | Credits |
| ui/MapPanel.tsx | 222 | Island map, shard hints, portal list, legend |
| ui/TravelPanel.tsx | 96 | Map Manager / fast travel |
| ui/SpawnerPanel.tsx | 86 | Creative enemy spawner |
| ui/Hud.tsx | 516 | In-play HUD |
| ui/Compass.tsx | 178 | rAF-driven compass strip |
| ui/DamageNumbers.tsx | 99 | Pooled floating damage numbers |
| ui/DialogBox.tsx | 124 | Typewriter dialog box |
| ui/CutsceneOverlay.tsx | 108 | Letterbox, subtitles, skip |
| ui/Announcements.tsx | 94 | Toasts and shard banner |
| ui/ScreenFx.tsx | 61 | Fade, flash, damage and low-HP vignettes |
| ui/VictoryScreen.tsx | 91 | End card |
| ui/MaintenanceOverlay.tsx | 61 | Server-maintenance notice |
| ui/TouchControls.tsx | 208 | Touch stick drawing and action buttons |
| ui/FeaturedBanner.tsx | 139 | `/games` arcade card (Next site only) |
| ui/OnlinePanel, OnlineHud, OnlineShared, ModesPanel, ModeHud, netStore | 442/419/166/131/434/392 | Online UI (covered in the online section) |

#### Graphics / performance notes

- No backdrop blur over the canvas, except the maintenance overlay where the game is halted anyway. The HUD plates use gradients only (`ui.module.css:107-123`).
- Per-frame DOM work:
  - Compass: about 32 `transform`/`opacity` writes per frame while the HUD is visible.
  - Touch stick: 5 writes per frame.
  - Damage numbers: only while numbers are alive.
  - Skip ring: only while a key is held.
- `HudStore.set` notifies at 10 Hz because `compass` is a new array every time (`Game.ts:1061,1085`). All roughly 40 `useHud` selectors re-run at 10 Hz, but components re-render only when their slice changes. Cheap.
- The loading screen animates only opacity and transform (compositor-only), so it keeps moving while the main thread builds the island.
- The map image costs one 147k-pixel loop with 3 `heightAt` calls per pixel. It is done once, behind the loading screen.
- Quality presets are not used by the UI itself. Settings › Quality applies live through `Game.applySettings` (shadows, post-processing, grass, foliage and water all react).

#### Unfinished or missing

- **Lost "maps in online" UI** (must be rebuilt): `MapPicker.tsx` with SVG emblem cards (`MapEmblems.tsx`), per-player map plus **Join** in the player list, the "Travel together" call with countdown and decline, and the in-game travel prompt. The Travel panel is single-player only. During a mode round it is disabled, with "A game mode round is on…".
- **Requested GUI overhaul not done**: no redesign of the main menu, settings, pause, HUD, notifications or transitions beyond the current (already consistent) design. There is **no inventory screen at all**.
- **Missing settings and options**: key rebinding, fullscreen button (no `requestFullscreen` anywhere), UI or text scale, an in-game reduced-motion or reduce-flashes toggle (the CSS honours only the OS setting, and only partly), language, deleting or resetting a save, colour-blind options.
- **Touch gaps**: no on-screen zoom, map button or emote (outside a room). The touch layout cannot change after boot (2-in-1 laptops get no touch buttons unless `?touch=1`). No portrait or "rotate your device" handling. Untested on real phones.
- **No WebGL context-lost handling or message** (no `webglcontextlost` listener anywhere). A GPU reset on a Chromebook leaves a black canvas under a working menu.
- **Accessibility is partial**: good focus handling and keyboard and gamepad menus, but several low-contrast text styles and a few ARIA issues (see below).
- The loading screen already has real progress, a percentage and tips, so that request mainly needs only polish.

#### Suspected bugs

> Verification tags were added by the report editor after an independent re-check. Severity in the tag is the verified one; the reader's own rating is left in the text.

1. **[Verified — medium, see B09]** **TitleScreen.tsx:146-170, PauseMenu.tsx:121-136**: the menu column is a full-height flex column with no `overflow-y-auto`, and the root is `overflow-hidden`.
   - Failure scenario: on a landscape phone (about 390 px tall; touch rows are at least 46 px, `ui.module.css:597-599`), the title column needs about 610 px (wordmark, tagline, 7 rows, footer). The pause column needs about 560 px (8 rows plus a separator).
   - The lower rows are clipped off-screen and cannot be tapped: Settings, Controls and Credits on the title; Controls, Restart and **Quit to title** in pause. Short desktop windows (about 600 px tall) clip Credits and the footer.
   - Severity: high. Confidence: likely (from layout arithmetic; not tested on a device).
2. **[Verified — medium, see B10]** **Hud.tsx:451-465 with TouchControls.tsx:48-53**: on touch screens at least 640 px wide, the build bar is one row of 12 × 44 px slots (about 586 px), centred at bottom 14 px.
   - Failure scenario: on screens 640–937 px wide (landscape phones such as 844 px, portrait tablets of 768–834 px), it overlaps the Break button (x = W−176…W−118, bottom 28–86 px) and the edge of Jump. TouchControls (z 35) sits above the HUD (z 30), so the last block slots are hidden, and tapping them presses Break.
   - Severity: medium. Confidence: likely.
3. **[Verified — low, see B40]** **Hud.tsx:399-412 (LookHint) with nav.ts:197-200**: gamepad menu input is delivered as synthetic (untrusted) `KeyboardEvent`s, so the resulting `click()` carries no user activation, and `requestPointerLock()` from New Game, Continue or Resume is refused.
   - Failure scenario: `LookHint` checks only `pointerLocked` and touch, not the input device. A gamepad-only player therefore sees "Click to look around" pulsing at the bottom of the screen for the whole session.
   - Severity: medium. Confidence: likely.
4. **[Verified — low, see B41]** **ControlsPanel.tsx:23-53**: the keyboard reference omits **O** (open Game modes, `ModeHud.tsx:40,51-61`), arrow-key movement, and Enter as interact (`input.ts:57`).
   - Failure scenario: players cannot discover the modes shortcut.
   - Severity: low. Confidence: confirmed.
5. **[Not confirmed on verification — see Section 10.3]** **DevicePicker.tsx:21**: the "Phone or tablet" card promises "Light graphics and touch controls", but picking it only sets quality to Low (`DevicePicker.tsx:43-47`). Touch controls depend only on `(pointer: coarse)` or `?touch=1` (`Game.ts:137`, `StarfallGame.tsx:79,136`).
   - Failure scenario: on a laptop, picking it gives no touch UI.
   - Severity: low. Confidence: confirmed.
6. **[Verified — low, see B42]** **CutsceneOverlay.tsx:50-79,97-106**: the skip hint always reads "Hold Space to skip", and its ring listens only to Space and Enter.
   - Failure scenario: a gamepad player (who skips by holding A, `input.ts:338`) sees a keyboard prompt and no progress ring.
   - Severity: low. Confidence: confirmed.
7. **[Verified — low, see B15]** **DialogBox.tsx:16,73-94**: the "first press finishes the line" interception covers only Space, Enter, E and the left pointer. F (attack), mouse-free gamepad A, X and Y reach `Game.handleGlobalInput` (`Game.ts:1048-1050`), which calls `advanceDialog()` immediately.
   - Failure scenario: a gamepad player pressing A while text is still typing skips the rest of the page unread.
   - Severity: low. Confidence: confirmed.
8. **[Verified — low, see B43]** **DialogBox.tsx:100**: `aria-live="polite"` sits on the paragraph whose visible text grows character by character, 45 times per second.
   - Failure scenario: screen readers re-announce partial text repeatedly.
   - Severity: low. Confidence: likely.
9. **[Not confirmed on verification — see Section 10.3]** **controls.tsx:284-290 (Slider)**: `end()` also runs on `pointercancel` and commits `fromPointer(e.clientX)`. There is no `onLostPointerCapture`.
   - Failure scenario: if a cancel event arrives with clientX 0 (an OS gesture or notification interrupting a touch drag), the value snaps to the minimum, for example Master volume to 0 %. If capture is lost without pointer up (alt-tab mid-drag), `dragging` stays true and later hover moves keep changing the value.
   - Severity: low. Confidence: possible.
10. **[Verified — low, see B44]** **TravelPanel.tsx:19,61 with nav.ts:35-39**: `autofocus` is put on the first open map's button even when travel is blocked. `focusFirst` uses an unfiltered `querySelector('[data-autofocus]')`.
    - Failure scenario: focus lands on an `aria-disabled` button that arrow navigation then skips. Enter gives only an error shake, and the first arrow press jumps unexpectedly.
    - Severity: low. Confidence: confirmed.
11. **[Verified — low, see B45]** **SpawnerPanel.tsx:29-33**: the game resumes before the spawn is attempted.
    - Failure scenario: if `spawnEnemy` fails (for example a boss already up, as "one boss at a time" implies, or the factory is full), the menu is already closed and the only feedback is an error blip, with no message.
    - Severity: low. Confidence: confirmed.
12. **[Verified — low, see B46]** **StarfallGame.tsx:78**: `window.__starfall` (the whole `Game`, including `dev.spawn/damage/advance`, `Game.ts:417-450`) is exposed in production builds.
    - Failure scenario: anyone can open the console and manipulate the game, which matters for online modes.
    - Severity: low. Confidence: confirmed.
13. **[Verified — low, see B47]** **ui.module.css:601-627**: the `.menuItem` rules are dead CSS (never referenced). There is also a duplicated "menus" section header.
    - Severity: low. Confidence: confirmed.

#### Weaknesses and improvement ideas (ordered by value)

1. **Make the menu columns scroll and compact on short screens.** Add `overflow-y-auto` to the title and pause `<aside>`. Under `@media (max-height: 480px)`, hide the tagline and footer and shrink the wordmark and rows. Re-test landscape phones (bug 1).
2. **Touch layout pass.** On widths below about 940 px, wrap the build bar to two rows (as phones already do) or lift it above the button cluster. Add zoom and map buttons. Re-evaluate `touch` on the first touch or pointer event instead of only at boot. Test on a real phone and on a Chromebook touch screen.
3. **Device-aware hints.** Drive LookHint, the skip hint and the dialog hint from `game.ctx.input.device`, and hide "Click to look around" when the device is `pad` (bugs 3 and 6). Route gamepad dialog presses through the same "finish line first" logic (bug 7).
4. **Accessibility settings.** Add a Reduce motion / reduce flashes toggle that disables the `ui:flash` overlay, the damage vignette and the HUD shake. Extend the CSS reduced-motion block to `.damage`, `.heartsHit`, `.pop`, `.zoneCard`, `.bannerTitle`, `.bossStunned`, `.starFill` and `.presence`. Raise low-contrast text: `#F3EEE6` at 35–45 % opacity on ink is about 3–3.5:1, below the WCAG AA 4.5:1 that 11–12 px hints need. Add a UI-scale slider.
5. **Rebuild the lost online-maps UI** (map picker with emblems, player map plus Join, travel-together prompt). The existing `TravelPanel` and `ModesSection` arena pills are the natural places to extend.
6. **Fullscreen toggle and context-loss notice.** A Fullscreen button in Settings › Graphics and on the title helps school projectors and Chromebooks. A `webglcontextlost` handler should show a "Graphics were reset — Reload" banner using the existing RuntimeError component.
7. **Settings completeness.** Key rebinding (the `KEYMAP` table is already data-driven), a separate UI-sound volume, "Reset progress" with confirmation, and a "Show compass distance" choice.
8. **Controls reference generated from the engine's keymap** (`input.ts KEYMAP`) so it can never drift again (bug 4).
9. **Gate debug handles.** Expose `window.__starfall` only in development builds or with `?dev=1` (bug 12).
10. **Spawner feedback.** Spawn first while still paused, then resume. On failure keep the menu open and show the reason inline (bug 11).
11. **Compass robustness.** `MAX_MARKERS = 8` silently drops further markers (`Compass.tsx:18,57`). Today's story data stays under 8, but extra maps or shards would hide shard markers. Sort by distance before capping, or raise the cap.
12. **Small polish.**
    - The Creative quit text ("shards and sparks are saved… last lantern") and the run stats are story-centric.
    - The `LoadingScreen` tip "Press 1 to 6" predates slots 7 and 8.
    - Delete the dead `.menuItem` CSS.
    - Give `TravelPanel` focus to the Back chip when blocked.

---

### 6.8 Audio and visual effects

Paths below are relative to `components/games/starfall/`. Everything in this section lives in `engine/audio/` (sound and music) and `engine/fx/` (particles, ambient life in the air, post-processing).

#### Overview

**In plain words.** Every sound in Starfall Isle is made by code while the game runs. There are no audio files at all. Footsteps change with the ground (grass, sand, stone, wood, snow, ice, water and more). Weapons swoosh and clang, and bosses roar, each in its own voice. There is a small orchestra of synthesised instruments that plays six pieces of music (title, exploring, danger, cutscene, victory, boss). The music blends from one piece to the next as the situation changes. Around the island you hear the sea on the side where the coast is, wind that rises with height, rustling woods, crickets at night, birdsong and gulls by day, waves breaking, the roar of Silver Falls, a hum near open portals, and a crackling hum from the Beacon once it is lit.

On screen, every action makes a small burst of light or dust: puffs at your feet, sparkles when you collect things, shockwaves from the hammer, a purple "poof" when an enemy is defeated, a starburst for shards and the Beacon, and shooting-star streaks in cutscenes. Fireflies, pollen and falling leaves drift around the player, sea spray rises along the coast, mist rises at the falls, and now and then a flock of birds crosses the sky. The final image goes through a "post-processing" chain (a series of full-screen image filters run after the 3D scene is drawn). It adds a soft glow to bright things (bloom), applies a colour grade (warm at dusk, cool under the moon) and a vignette (darker corners), smooths jagged edges (anti-aliasing), and protects against the black-screen bug.

**Technically.**
- **Audio:** pure Web Audio API (the browser's built-in sound engine). Oscillators and filtered noise are built into short-lived node graphs for each sound, and a shared mixer applies reverb, compression and a limiter. Music uses a lookahead step sequencer (it schedules notes a little ahead of time so their timing stays exact). Ambience uses permanent noise "beds" (continuous background layers), steered 4 times a second. Positional sounds use `PannerNode` with the camera as the listener.
- **Visual effects:** instanced GPU particles: one draw call per pool, and particles move inside the vertex shader with no work on the CPU. Wrap-around ambient layers read baked island maps. There is an instanced bird flock, and three.js `EffectComposer` runs RenderPass → UnrealBloom → custom grade → OutputPass → FXAA, with NaN/Inf scrubbing (NaN means "not a number", Inf means infinity; one such pixel can black out the screen) and a black-frame watchdog that steps features down for each GPU.

#### Features and mechanics

##### Audio engine and mixing — working
- **Unlock:** nothing exists until the first user gesture. `StarfallGame.tsx:101-118` listens for the first `pointerdown`/`keydown`, and `Game.newGame()`/`begin()` also call `unlock()` (`Game.ts:341,841`). Before that, every call does nothing (`AudioEngine.ts:125-130`).
- **Mixer graph** (`audio/mixer.ts:1-8`). Four buses (music, sfx, ambience, ui), each with volume → duck → master, plus a reverb send: 0.32 for music, 0.14 sfx, 0.05 ambience, 0.06 ui (`mixer.ts:101-104`). The shared convolution reverb uses a generated 2.6 s stereo impulse with decay 3.4, low-passed at 5.2 kHz (`mixer.ts:96-99`). A tempo-synced music echo (a dotted eighth, feedback 0.34, filtered at 2.6 kHz) feeds back into the music bus (`mixer.ts:106-115`). Output stage: glue compressor (−14 dB, 2.5:1) → limiter (−4 dB, 20:1) → output gain 0.9 (`mixer.ts:68-82`).
- **Volume settings:** Master, Music, Sound effects and Ambience sliders (`ui/SettingsPanel.tsx:133-143`). Defaults are 0.8 / 0.55 / 0.8 / 0.7 (`settings.ts:30-33`). Each slider uses a squared taper (`mixer.ts:133-140`). The UI bus follows the SFX slider; there is no separate UI or mute control.
- **Phase ducking** (`AudioEngine.ts:28-36`) lowers the [music, ambience] levels by game phase: paused [0.3, 0.45], dialog [0.7, 0.85], cutscene [1, 0.75], victory [1, 0.55], title [1, 0.8]. Big moments also dip the score: shard pickup to 0.3 for 2.6 s, Beacon to 0.15 for 6.5 s, boss defeat to 0.2 for 3 s (`AudioEngine.ts:78-111`).
- **Tab hidden:** `Game.onVisibility` (`Game.ts:126-133`) → `setPaused(true)`. This stops the music scheduler, fades the output over 60 ms, then suspends the context. Coming back resumes the context and fades in over 0.3 s (`AudioEngine.ts:147-166`).
- **Low-health heartbeat:** a double thump every 0.95 s while `hp === 1` and `maxHp > 1` (`AudioEngine.ts:183-189`, `sfx.ts:127-132`).
- **Robustness:** `update()` is wrapped in try/catch (`AudioEngine.ts:172-198`). A failed `AudioContext` build is caught and audio simply stays off (`AudioEngine.ts:240-245`).

##### Sound effects (`audio/sfx.ts`, `audio/sfxKit.ts`) — working
Each effect is a small recipe built from five generators in `SfxKit`: `noiseHit`, `tone`, `whoosh`, `chime` (FM, a classic synthesis method that bends one tone with another), and `swellChord`. Each output "voice" is level → optional stereo pan or 3D panner → bus, plus an optional reverb send (`sfxKit.ts:35-43`). A per-key rate-limit `gate(key, gap)` guards against event storms (`sfxKit.ts:27-32`). Pitch and timing are slightly randomised.

| Group | Effects (with gate in seconds) |
|---|---|
| Player | `footstep` (0.07; 11 surface recipes: grass, sand, dirt, rock, stone, wood, metal, water, leaves, snow, ice; alternating feet panned ±0.06–0.14; 25 % scuff; cloth swish at sprint) · `jump` / double jump (0.05; chime arpeggio) · `land` (0.08; scales with impact 2–16 m/s, 50 % "one-two" feet) · `heartbeat` · `dash` (0.1; stereo sweep −0.45→+0.45) · `attack` (spin) · `hurt` (0.2) · `died` · `respawn` · `splash` big/small (0.15) · `wade` (0.18) · `bounce` (0.12) · `flop` (0.35; random "boing" or a formant "oof") |
| Collectibles | `spark` (0.03; climbs a 10-note D-major pentatonic ladder with the chain) · `heart` · `shard` (1.2 s swell + arpeggio) · `pickup` · `chest` |
| Enemies (positional) | `enemyAlert` (0.12) · `enemyStomp` · `enemyDefeat` big/small · `enemyCue` with 26 cues: windup, charge, slash, block, guardBreak, bash, fuse, explode, aim, snipe, heal, buff, blink/teleport, deploy, turretShot, volley, beamCharge, beam, quake, gust, vortex, clone, darkness, vent, spawn (`sfx.ts:732-859`). All 26 are emitted by `gameplay/enemies/*` or `worlds/bosses/*`. |
| Weapons | `swing` (blade pitch rises 10 % per combo step; hammer heavy lift; frost-hammer and starblade chimes) · `slam` · `bowDraw` · `bowFire` (stronger with charge) · `arrowStick` · `weaponHit` (by weapon kind; extra "fwip" on a kill) · `equip` (by kind) · `starFire` (blaster "pew" gate 0.07 / launcher thump gate 0.2) · `starBlast` (bolt fizz / comet boom) |
| Bosses | `roar` (shared growl, "stonier" for frostGolem and ironTitan, extra layers for ironTitan, vortexWeaver, plasmaOverlord and voidStalker) · `bossSlam` · `bossImpact` orb/boulder/spike · `telegraph` (a rising warning tone lasting the hazard's delay, 0.35–1.6 s) · `bossVictory` |
| World | `checkpoint` (lantern catching fire) · `beacon` (a 3.9 s swell, then a boom and sparkles) · `blockPlace` / `blockBreak` (use the material's footstep layer) · `portal` · `travel` · `cutscene` start/end |
| UI (9 `SfxName`s) | `ui-hover`, `ui-click`, `ui-back`, `ui-open`, `ui-toggle`, `ui-tick`, `ui-error`, `pause`, `resume` (`sfx.ts:527-570`). These are called from `ui/controls.tsx`, `PauseMenu`, `TitleScreen`, `OnlinePanel`, `ModesPanel`, `Hud`, `SpawnerPanel` and `CutsceneOverlay` via `playUi()` (`ui/context.ts:57`). |
| Party modes (15 `ModeCue`s) | count, go, tag, ko, ring, point, move, suggest, win, end, infect, last, crown, rung, final (`sfx.ts:575-656`). All are emitted by `net/modes/Modes.ts`. |

Remote players' moves are heard where they happen: swing, slam, draw, fire, spin, dash, flop (only knocks harder than 10 m/s), and PvP hit (`AudioEngine.ts:250-281`).

**Not covered:** `player:roll`, `player:slide`, `player:slideEnd`, `player:wallRun`, `player:wallRunEnd`, `boss:phase` and `enemy:spawn` have no sound and no particle effect. The remote actions roll, slide and wallRun also fall through the switch silently (see bug 6).

##### Spatial audio — working, basic
- The listener follows the camera's world matrix every frame without allocating (`AudioEngine.ts:283-300`).
- Positional sounds use `PannerNode` with `equalpower` panning (simple left/right, not HRTF, which is the more realistic head-based 3D model), `inverse` distance, a reference distance of 5–14 m depending on the effect, rolloff 1.1 and maxDistance 120 (`synth.ts:181-197`, `sfxKit.ts:38`).
- The player's own sounds are centred (footsteps alternate slightly left and right).
- There is no occlusion, Doppler or HRTF.

##### Music (`audio/music.ts`, `songs.ts`, `instruments.ts`) — working
- **Scheduler:** a 25 ms `setInterval` schedules every 16th note inside the next 120 ms at exact `AudioContext` times (`music.ts:13-14, 108-137`). After a stall longer than 50 ms, missed steps are skipped rather than burst out. A failing step stops that track instead of throwing.
- **Mood change:** a 2 s linear cross-fade on dry, wet and echo gains. A mood that comes back (explore after danger) resumes at its next 64-step phrase. `title`, `victory` and `boss` restart from the top (`music.ts:58-92`).
- **Instruments** (`instruments.ts`), all synthesised: pad (2 detuned oscillators per note through a swelling low-pass), pluck (kalimba), ocarina (with delayed vibrato and a breath "chiff"), FM bell, bass, sub, felt kick, brush, shaker, tom, tick, rim, snare, brass (detuned saws), pulse (filtered-saw ostinato, a short repeating pattern) and swell (filtered pink noise).
- **Songs** (`songs.ts`), all in D so cross-fades never clash:

| Mood | BPM | Character | Loop length |
|---|---|---|---|
| title | 72 | warm pads, slow pentatonic bell arpeggio | 8 bars ≈ 27 s (pattern alternates over 16 bars ≈ 53 s) |
| explore | 92, swing 0.28 | plucked/ocarina melody (4 sections), walking bass, brushed kit; 4 variation cycles incl. a sparse breakdown | 16 bars ≈ 42 s; full variation cycle ≈ 2 min 47 s |
| danger | 112 | D-minor ostinato, toms, rim, ticks, unresolved high bells | 4 bars ≈ 8.6 s |
| cutscene | 64 | swelling pads, sub, noise swell, random shimmer bells | 8 bars ≈ 30 s |
| victory | 104 | 2-bar brass fanfare, then a bright 8-bar loop of the theme | ≈ 18.5 s loop |
| boss | 132 | D-minor riff, war drums, brass stabs; lead enters from bar 8 | 8 bars ≈ 14.5 s |

- **Who sets moods:**
  - `Game.setMusic` (`Game.ts:810-813`) → `audio:music` bus event, which `Enemies.ts:227` also listens to.
  - `Enemies.ts:784-787` switches explore → danger and back after a calm delay.
  - `Factory.ts:458-495` and `Worlds.ts:342-555` set boss/explore.
  - Cutscenes use `scene.ts:103`; victory uses `Game.ts:973`; title uses `Game.ts:495`.
  - Every portal map uses the same `explore` / `boss` music.

##### Ambience (`audio/ambience.ts`) — working on the island; wind only on portal maps
- **Permanent beds,** built once with LFOs (slow, low-frequency wobbles), so nothing is automated per frame:
  - ocean: brown wash at 520 Hz plus pink foam at 1.5 kHz, panned toward the open sea
  - wind: band-pass whose centre gusts by ±220 Hz
  - forest rustle: 3.6–8.5 kHz
  - crickets: two gated tones at 4420 and 4710 Hz
  - Silver Falls roar: a positional panner at the falls, audible up to about 115 m (`ambience.ts:76-117`)
- **Steering** every 0.25 s (`AudioEngine.ts:302-331`, `ambience.ts:120-197`):
  - A coast estimate samples `heightAt` on 8 bearings × 3 rings (12/32/65 m) every 0.5 s.
  - Habitat weights come from the forest, summit and ruins zones. Altitude counts from 6 to 34 m.
  - Daylight is derived from fog-colour luminance.
- **One-shots:** breaking waves every 4.5–9 s when ocean > 0.25; birdsong (3 kinds: rising whistles, trill, "tee-oo"); gulls every 7–16 s by day near the shore; gusts every 6–13 s on high ground.
- **Positional hums:**
  - Open portal arch within 40 m (`AudioEngine.ts:25,329-330`, `ambience.ts:200-225`).
  - The lit Beacon: a 5 s fade-in hum and crackle (`ambience.ts:228-241`), triggered by `beacon:activate`.
- **On portal maps** (`away`), every bed except wind is zeroed and wind is fixed at 0.75 (`ambience.ts:154-161`). All six maps (rift, frost, volcanic, sky, neon, glitch) therefore sound the same.

##### Particles (`fx/Particles.ts`, `fx/gpu.ts`) — working
- **Two GPU pools,** each a single instanced draw call that is skipped while empty:
  - alpha (normal blending, for dust, smoke and water): render order 20
  - add (additive, for glows and sparks): render order 21; 24 reserved slots for streak heads
  - Capacity is allocated once for ultra (4000 particles: alpha 1600, add 2400). Quality only moves a live "ring" limit: n×0.6 + 24 for add, n×0.4 for alpha (`Particles.ts:197-209, 425-431`).
  - Count scale is `qScale = clamp(particles/2500, 0.35, 1.3)`: low 0.35 (600), medium 0.48 (1200), high 1.0 (2500), ultra 1.3 (4000) (`settings.ts:63-80`).
- **Motion on the GPU** (`gpu.ts:80-156`): position from spawn position, velocity, gravity and exponential drag; size eased from size0 to size1; alpha fades as (1−t)^1.3. Three orientations: billboard (faces the camera), stretch (along screen velocity) and flat (lies on the ground, for rings).
- **Sprite shapes:** seven analytic shapes, so no textures are needed except noise for smoke: glow, ring, star (twinkles at 17 rad/s ≈ 2.7 Hz), smoke, heart, drop, halo (`gpu.ts:168-204`).
- **Minimum pixel size:** tiny sprites are kept at least 1.4 px and fade instead of shimmering (`gpu.ts:70-78`).
- **Upload:** the CPU writes only new spawns into typed arrays and uploads the touched range once per frame (`gpu.ts:373-392`).
- **Presets:** 44 building blocks (`Particles.ts:61-119`) combined into 18 `BurstKind`s: dust, land, jump, doubleJump, dash, splash, ripple, spark, shard, heart, poof, stomp, hit, checkpoint, bounce, beacon, portal (tinted by destination map), debris.
- **Automatic triggers from bus events** (`Particles.ts:433-493`):
  - movement: land (dust tinted per surface, or a ripple on water), footstep puffs, jump, dash, splash, wade
  - collectibles: spark, heart and shard pickups
  - combat: hurt, enemy stomp/defeat/hit (tinted per weapon), hammer slam (plus an extra ice burst for the frost hammer), arrow stick, boss defeat (beacon burst + a ×4 poof + a 16× growing ring, in the boss's colour)
  - world: portal enter, block break/place, checkpoint, plus remote players' slam, dash, hit and flop
- **Trails** (`trail()`): arrow (0.3 m spacing), slash (0.055 m), spark (0.09 m) and ghost (0.24 m), at most 24 motes per call. They are used by `swing.ts`, `Arrows.ts`, `StarShots.ts`, `Collectibles.ts`, `remoteMoves.ts` and `VoidStalker.ts`.
- **Streaks** (`streak()`): up to 12 pooled shooting-star streaks along a quadratic arc, with a comet head in reserved slots, a mote ribbon, and sparkles on arrival (`Particles.ts:373-412, 607-721`). Used by the intro, shard and beacon cutscenes (`cutscene/scene.ts:107`, `intro.ts:70-79`, `shard.ts:77`).

##### Player motion effects (`fx/playerFx.ts`) — working
Only active while playing:
- **Sprint wind streaks:** 36/s at high quality, never below half, doubled during a dash.
- **Dash afterimage:** glows at 0.4, 0.9 and 1.35 m height every 0.24 m of path.
- **Skid dust:** when dropping below 0.75× run speed within 0.3 s of sprinting.
- **V-shaped foam wake:** 2.4 puffs per metre waded, above 0.8 m/s (`playerFx.ts:13-27`).

##### Ambient life (`fx/Ambient.ts`, `ambientLayers.ts`, `Birds.ts`, `worldMap.ts`) — working on the island
- **Baked map** (`worldMap.ts`): built once at load from `heightAt`. A 100×100 texture (≈4 m per texel) stores the surface height (half-float), density (R = fireflies, G = leaves, B = pollen), and coast points with inland normals.
- **Wrap-around layers** (`ambientLayers.ts:21-25`): instances tile a box around the player and are lifted onto the height map, with no CPU cost.

  | Layer | low | medium | high | ultra | Box |
  |---|---|---|---|---|---|
  | fireflies | 60 | 120 | 200 | 280 | 48 m |
  | pollen (sun glint by forward scattering) | 90 | 180 | 300 | 420 | 34 m |
  | leaves (cut from the `leaves_albedo` atlas, flutter) | 36 | 70 | 120 | 170 | 36 m |

  Fireflies pulse slowly (under 0.3 Hz).
- **Sea spray and falls mist** (`Ambient.ts:133-230`): CPU-spawned puffs in a third particle pool with `NEAR_FADE`, so puffs thin out when the camera is inside them. Pool sizes are 140/260/380/480 and emission ×0.45/0.7/1/1.25 by quality. Spray comes from coast points within 60 m, mist when within 110 m of the falls.
- **Birds** (`Birds.ts`): a loose V of 5/7/9/11 silhouettes. A flock crosses about 150 m out every 18–40 s by day; wings flap in the shader.
- **Darkness:** all layers dim or brighten with `1 − smoothstep(0.9, 2.8, sun.intensity)`. Everything hides on portal maps except birds (bug 1).

##### Post-processing (`fx/PostFX.ts`, `frameProbe.ts`) — working
- **Chain per quality:**
  - **low:** no composer at all. The scene renders straight to the canvas and the renderer applies tone mapping and sRGB (the standard screen colour encoding). There is no bloom, grade, vignette or NaN scrub.
  - **medium:** half-float (HDR, high dynamic range) RenderPass, no MSAA (hardware anti-aliasing) → bloom → grade → OutputPass → FXAA (a cheaper screen-space edge smoother). Pixel ratio 1.25.
  - **high / ultra:** the same with 4× MSAA (capped to what the GPU supports for RGBA16F and DEPTH24), with FXAA off. Pixel ratio 1.5 / 2.
- **Bloom:** strength 0.38, radius 0.6, threshold 1.1, knee 0.6 (`PostFX.ts:35`). Only HDR values above 1.1 glow: the sun, flames, lantern glass, magic, and particles with intensity 1.1–3.
- **Grade** (`PostFX.ts:42-122`): lift/gamma/gain, contrast around mid-grey 0.18, saturation and vignette. It lerps (blends gradually) between an "evening" end (warm; contrast 1.07, saturation 1.08, vignette 0.24) and a "night" end (cool lifted darks; contrast 1.0, vignette 0.28). The blend follows `ctx.env.night` and only updates when that moves by more than 0.004.
- **NaN/Inf safety:**
  - `fxSane()` tests NaN by its bit pattern, so a GPU's fast-math mode cannot optimise the test away. It replaces NaN with 0 and clamps (`PostFX.ts:66-71`).
  - It is patched into the bloom's high-pass input, capped at 64, by string-replacing a line in three's `LuminosityHighPassShader`. That line is still present in three 0.186.1 (`node_modules/three/examples/jsm/shaders/LuminosityHighPassShader.js:54`).
  - It is applied again in the grade, capped at 65504.
  - If the patch ever fails, a standalone scrub pass is inserted (`PostFX.ts:442-452, 315`).
- **Black-frame watchdog:**
  - After any change (resize, quality change, map travel `Game.ts:230`, phase change to title/playing `Game.ts:885`, context restore), up to 8 non-blocking frame reads run 0.5 s apart. Each copies two rows of the canvas into a pixel-pack buffer behind a fence (`frameProbe.ts`), so it never stalls.
  - A dark, flat frame triggers a mid-grey test frame through the chain. A black night sky alone never counts.
  - 3 black test frames in a row step down one level: 1 = FXAA instead of MSAA, 2 = no bloom, 3 = no post chain. The level is stored in `localStorage` (`starfall:gpu-safe:v1`) per GPU name.
  - Framebuffer completeness and OUT_OF_MEMORY are also checked after every resize (`PostFX.ts:372-388`).
  - Resolution is never reduced by this system. The separate dynamic-resolution feature in `Game.autoQuality` (`Game.ts:1091-1117`) is what scales `dynScale` between 0.55 and 1.

#### Controls

Effects and sound have no gameplay controls. The player-facing controls are:
- **Settings** (`ui/SettingsPanel.tsx`): Master, Music, Sound effects and Ambience volume (step 0.05); Quality (low/medium/high/ultra), which changes the particle limits, ambient counts and post chain; Auto resolution; Render scale; Camera shake on/off (it only gates `Game.shake`, `Game.ts:823-826`).
- **First click or key** anywhere unlocks audio.
- **Pause menu** ducks music and ambience and plays the `pause` and `resume` stings.
- **Switching tabs** suspends audio.

There is no "reduce flashing" or mute toggle.

#### Architecture

- **Lifecycle:** `Game` constructs `Particles` (`ctx.fx`), `Ambient` (`ctx.ambient`), `PostFX` (`ctx.post`) and `AudioEngine` (`ctx.audio`) (`Game.ts:214-217`). Their `init()` runs as loader steps: "Stirring the air", "Releasing fireflies", "Tuning the lens", "Composing music" (`Game.ts:260-263`).
- **Per-frame order:** … env → vegetation → `fx.update(dt)` → `ambient.update(dt)` → `audio.update(frameDt)` (`Game.ts:1141-1145`). Then `post.render()` (`Game.ts:1213`).
  - Effects use game time (`dt`, slowed by hit-stop); audio uses real frame time.
  - In paused/victory only `audio.update` runs and the frame is redrawn every 4th tick.
- **Dispose:** `dispose()` runs in `Game.dispose` (`Game.ts:654`). Effect objects are global, not per map, so map travel creates and frees nothing in this area.
- **Event-driven:** gameplay never calls sound directly. It emits typed bus events (`events.ts:85-200`), and `AudioEngine.init()` (`AudioEngine.ts:61-123`) and `Particles.subscribe()` (`Particles.ts:433-493`) map them. The bus catches handler exceptions (`events.ts:218-228`).
- **Public contracts** (`types.ts:591-640`):
  - `IParticles.burst(kind, pos, {dir,count,color,scale})`, `trail(kind, from, to, hexColor)` (every frame, allocation-free) and `streak(from, to, duration, color)`.
  - `Particles.one()` and `density` are used by `PlayerFx`.
  - `IPostFX.render/setSize/applyQuality/watch`.
  - `IAudio.unlock/applySettings/ui/setMusic/setPaused`.
  - Exports used outside the area: `SHAPE`, `MODE`, `ParticlePool`, `quadGeometry`, `FOG_FACTOR_GLSL`, `MIN_PIXEL_GLSL` from `gpu.ts`, and `dustAt` / `SURFACE_DUST` from `dust.ts` (also used by `StarShots.ts`).
- **Dependencies on other areas:**
  - `world/heightfield` (`heightAt`, `surfaceAt`, `waterLevelAt`, `ZONES`, `LAKES`, `WORLD_HALF` 200) and `world/level` (`FALLS`)
  - `ctx.env` (`sun`, `sunDirection`, `fogColor`, `night`), `ctx.worlds` (`current`, `nearestPortal`), `ctx.zones.beaconLantern`
  - `ctx.textures` (`noise`, `leaves_albedo`), `gameplay/weapons/defs` (`KIND`, `isStarWeapon`), `settings` (`QUALITY`, `gpuName`)
- **Dev hooks:** `AudioEngine.debug` exposes an analyser, context, mood and ambience levels, outside production only (`AudioEngine.ts:216-219`).

#### Files

| Path | Lines | Purpose |
|---|---|---|
| engine/audio/AudioEngine.ts | 332 | Public audio system: unlock, bus subscriptions, phase ducking, heartbeat, listener sync, ambience steering, remote-player sounds |
| engine/audio/mixer.ts | 141 | Static graph: 4 buses, reverb, music echo, glue compressor + limiter, volume taper, output fade |
| engine/audio/synth.ts | 198 | Noise buffers (white/pink/brown, seamless loops), reverb impulse, envelopes (`perc`, `ahr`, `glide`), node factories, panner |
| engine/audio/sfxKit.ts | 110 | Gate, voice routing, generators (`noiseHit`, `tone`, `whoosh`, `chime`, `bubble`, `swellChord`) |
| engine/audio/sfx.ts | 949 | Every sound-effect recipe (player, collectibles, enemies, 26 enemy cues, weapons, bosses, world, UI, 15 mode cues, star-tech) |
| engine/audio/music.ts | 138 | Lookahead scheduler, mood cross-fade, phrase resume, duck |
| engine/audio/songs.ts | 357 | Six procedural songs and the melody notation parser |
| engine/audio/instruments.ts | 226 | 16 synthesised instruments |
| engine/audio/ambience.ts | 362 | Beds, habitat steering, waves, birds, gulls, gusts, portal hum, Beacon hum |
| engine/fx/PostFX.ts | 481 | Composer chain, grade shader, NaN scrub, MSAA selection, per-GPU fallback ladder, watchdog |
| engine/fx/frameProbe.ts | 103 | Non-blocking canvas read (PBO + fence) for the watchdog |
| engine/fx/Particles.ts | 751 | Presets, bursts, trails, streaks, bus wiring, quality limits |
| engine/fx/gpu.ts | 404 | `ParticlePool` (instanced ring buffer, GPU motion), shared GLSL helpers |
| engine/fx/playerFx.ts | 122 | Sprint wind, dash afterimage, skid dust, wake |
| engine/fx/Ambient.ts | 231 | Owner of fireflies/pollen/leaves layers, birds, spray and mist pool |
| engine/fx/ambientLayers.ts | 309 | GPU wrap-around layer shaders and quality counts |
| engine/fx/Birds.ts | 154 | Instanced flock with shader wing-flap |
| engine/fx/worldMap.ts | 116 | Baked height/density textures and coast points |
| engine/fx/dust.ts | 16 | Dust tint per surface |

Total: 5,500 lines (audio 2,813, fx 2,687).

#### Graphics / performance notes
- **Draw calls from this area:** up to 2 (particle pools, only while something is alive or a streak is running), 1 (spray/mist pool), 3 (ambient layers, island only), 1 (birds, only during a flock). All have `frustumCulled = false`, cast no shadows, and use `depthWrite` false for transparent layers.
- **CPU per frame:** a few uniforms and the spawn writes. Allocation-free in `update`. Small exceptions per event: hex/string colour parsing in `emit()` (`THREE.Color.set(string)`) and a new `{x,y,z}` in some handlers.
- **Post chain cost:** about 16 full-screen passes on medium and up (UnrealBloom uses 5 mip levels: high-pass + 10 blurs + composite), plus grade, output and FXAA. The HDR half-float target with 4× MSAA on high/ultra is the heaviest part. Dynamic resolution (`dynScale` 0.55–1) reallocates the composer buffers on each step.
- **Audio CPU:** one stereo convolver (2.6 s) plus a compressor and limiter, permanently on. Each music step creates fresh oscillators (a 4-note pad makes 8 oscillators; title and cutscene start two pads at once). There is no audio quality setting, so Chromebooks run the same audio graph as gaming PCs.
- **Quality presets** affect particle counts, ambient counts, spray pool, bird count, MSAA and post chain. `q.bloom` is only `false` on low, where the composer does not exist, so the `bloom.enabled` switch is effectively only used by the safe-level ladder (`PostFX.ts:258`).
- **Photosensitivity:** no full-screen flashes are produced here, and the grade changes smoothly. Repeating elements:
  - star sprites twinkle at about 2.7 Hz (`gpu.ts:185`), just under the 3 Hz limit
  - pollen under 1 Hz, fireflies under 0.3 Hz, bird wings 0.83 Hz
  - the star blaster's 5 Hz hit flashes (bug 3)

#### Unfinished or missing
- **Movement-pass actions are silent and leave no effect:**
  - Roll, slide (including its end) and wall-run start/end trigger no sound or particle.
  - Slides also suppress footsteps (`PlayerController.ts:1460`), so a slide across sand is completely silent and dustless.
  - Remote roll/slide/wallRun actions are not voiced either.
- **No portal-map identity in sound:**
  - No lava rumble, frozen wind, neon hum or glitch texture.
  - No per-map music; every map plays `explore` and `boss`.
  - Island habitat weights and dust colours are used on maps (bug 2).
- **Owner's "audio overhaul" request, partly already done.** Present now: surface footsteps (11 surfaces), ambience, menu sounds, music cross-fades and basic positional audio. Missing:
  - HRTF / occlusion
  - map ambiences
  - movement sounds
  - a music stinger system for map arrival
  - an audio quality option for weak devices
- **Owner's "combat VFX" request.** Present now: slash trails (as mote trails, not ribbon meshes, `gameplay/weapons/swing.ts:45`), hit sparks, rings and stars, hit-stop (`timeWarp(0.05, 0.06)`, `Weapons.ts:40,535`) and camera shake. Missing:
  - true ribbon or mesh slash trails
  - "trauma"-style shake accumulation (handled in the camera rig, outside this area)
  - impact decals
- **No accessibility options:** no "reduce flashing / reduce effects" setting and no mute toggle. Bloom cannot be turned off independently of the Low preset.
- **No visual watchdog on low:** low has no composer, so it has no NaN scrub and no black-frame watchdog. That is acceptable today because low has no bloom.
- **Dead or unreachable code:**
  - `Ambience.beaconLit` getter: unused.
  - `PostFX.update()`: empty.
  - `SaneShader`: only used if three's bloom shader changes.
  - The "relight the Beacon hum for a finished save" branch (`AudioEngine.ts:239`, bug 5).

#### Suspected bugs

> Verification tags were added by the report editor after an independent re-check. Severity in the tag is the verified one; the reader's own rating is left in the text.

1. **[Verified — low, see B48]** **`fx/Ambient.ts:90-91` with `fx/Birds.ts:128`: birds appear on portal maps.**
   - **Description:** `Ambient.update` sets `birds.mesh.visible = isle`, then immediately calls `birds.update()`, which overwrites it with `this.mesh.visible = this.active`. Flocks keep launching on portal maps (whenever `dark < 0.5`) at absolute heights of 38–62 m, while the arenas sit at y ≈ 100–160.
   - **Failure scenario:** a player on the SKY (y 160) or NEON map sees dark gull silhouettes flying far below or through the scene.
   - **Severity:** low. **Confidence:** confirmed.

2. **[Verified — low, see B49]** **`fx/dust.ts:14-16`, `fx/playerFx.ts:105` (also `StarShots.ts:264`, `Particles.ts:453,461,485,497,604`): dust lookups use the island's terrain on portal maps.**
   - **Description:** `dustAt()` and the skid use the island's `surfaceAt(x,z)`. At portal-map coordinates (about 2400 m out) that is deep sea, so the result is `'water'`.
   - **Failure scenario:** on the frost map, jump, dash, slam and comet dust is the default beige `#b7ae88` instead of snow white, and skid dust never appears on any portal map. (Footstep and landing dust are correct because they use the collider's surface.)
   - **Severity:** low. **Confidence:** confirmed.

3. **[Not confirmed on verification — see Section 10.3]** **`fx/Particles.ts:472-475`, `gameplay/weapons/StarShots.ts:252-255`: star blaster hit flashes repeat at 5 Hz.**
   - **Description:** holding the star blaster on an enemy or wall fires a bolt every 0.2 s (`STAR_BLASTER.interval`). Each hit spawns a `hit` burst: an additive `hitFlash` glow (intensity 2.1, alpha 0.75, 0.18 s, size 0.55 → 0.94 m) that the bloom picks up, plus twinkling `hitStars`.
   - **Failure scenario:** a 5 Hz flashing light at close range, against the owner's "nothing flashes faster than 3 Hz" rule.
   - **Severity:** medium. **Confidence:** likely. (The flash is local, not full-screen, but at 2–3 m it covers a noticeable part of the view.)

4. **[Verified — medium, see B12]** **`audio/AudioEngine.ts:87-92`, `audio/ambience.ts:228-241`: the Beacon hum never stops.**
   - **Description:** the hum is ignited once and has no extinguish path. The visual Beacon is extinguished when the shard count drops below 7 (`world/zones/beacon.ts:136`, via `zones/index.ts:65-68`).
   - **Failure scenario:** finish the story, return to the title, start a New Game in the same session. The dark Beacon still hums and crackles positionally for the whole new run.
   - **Severity:** medium. **Confidence:** confirmed.

5. **[Verified — low, see B50]** **`audio/AudioEngine.ts:239`: the finished-save relight branch is dead code.**
   - **Description:** the "relight the hum for a finished save" check runs in `build()`, which happens on the first pointer/key event on the title screen, when `game.save` is still the blank `newSave()` (`Game.ts:90`). `begin()` assigns the real save only after `unlock()` (`Game.ts:841-842`).
   - **Failure scenario:** continuing a completed save never restores the Beacon hum. Cross-area: the visual Beacon is not relit for finished saves either, because `zones.igniteBeacon()` is only called from the beacon cutscene.
   - **Severity:** low. **Confidence:** confirmed.

6. **[Verified — low, see B51]** **`audio/AudioEngine.ts:253-280` (and no handlers in `AudioEngine.init`/`Particles.subscribe`): movement moves have no feedback.**
   - **Description:** `player:roll`, `player:slide`, `player:slideEnd`, `player:wallRun` and `player:wallRunEnd` (emitted at `PlayerController.ts:740,771,777,851,894`) have no SFX and no particles. Remote `roll`, `slide` and `wallRun` actions fall through the switch.
   - **Failure scenario:** rolls, slides and wall-run starts from the movement "feel" pass are silent and dustless, locally and online.
   - **Severity:** low. **Confidence:** confirmed.

7. **[Verified — low, see B52]** **`audio/sfxKit.ts:27-32` (keys used at `sfx.ts:136,153,319,346,429`): sound gates are shared between local and remote players.**
   - **Description:** the rate-limit keys (`swing` 0.06 s, `dash` 0.1, `attack` 0.1, `draw` 0.2, `flop` 0.35, `pew` 0.07…) are shared between the local hero and every remote player.
   - **Failure scenario:** in a busy party round (Juggernaut, Gun Game), a remote player's swing or shot inside the gap window silently cancels your own swing or shot sound.
   - **Severity:** low. **Confidence:** confirmed.

8. **[Not confirmed on verification — see Section 10.3]** **`audio/music.ts:95-101`: ducking can jump and does not fully duck.**
   - **Description:** `duck()` calls `cancelScheduledValues(now)` without first holding the current value. By the Web Audio spec, cancelling an in-progress `setTargetAtTime` restores the pre-automation value, so a second duck during an active one can jump to full level before dipping again. Only the dry output is ducked; the music's reverb and echo sends stay at full level.
   - **Failure scenario:** a shard pickup during the boss-defeat duck gives an audible level jump, and the "duck" still leaves a loud reverb tail.
   - **Severity:** low. **Confidence:** likely.

9. **[Not confirmed on verification — see Section 10.3]** **`fx/ambientLayers.ts:146`: undefined `smoothstep` in the leaves shader.**
   - **Description:** `smoothstep(1.0, 0.94, phase)` uses edge0 > edge1, which is undefined behaviour in GLSL.
   - **Failure scenario:** most GPUs compute the expected mirrored curve, but a strict driver could return garbage or 0, so falling leaves would vanish or flicker.
   - **Severity:** low. **Confidence:** possible.

#### Weaknesses and improvement ideas (ordered by value)

1. **Respect the 3 Hz rule everywhere:**
   - Rate-limit `hitFlash`/`sparkFlash` for each target (for example at most one flash per 0.4 s within 2 m), or drop the flash layer for star-blaster bolts.
   - Slow the star twinkle from 17 to about 10 rad/s.
   - Add a "Reduce flashing and effects" setting that lowers additive intensity and turns bloom off.
2. **Give movement and maps a voice:**
   - Add roll (cloth and thud), slide (a surface scrape loop for its duration, plus dust), wall-run (rhythmic taps already exist; add a start whoosh), and the matching particles.
   - Voice the remote equivalents too.
   - Add per-map ambience presets (volcanic rumble and crackle, frost wind and ice tinkles, neon hum, glitch bit-crush) chosen by `ctx.worlds.current`, plus a short arrival stinger.
3. **Fix the island-only lookups:** let `ctx.worlds` expose `surfaceAt` / `waterLevelAt` for the active map, and use them in `dustAt`, `PlayerFx.skid`, `Particles.waterY` and the ambience coast estimate.
4. **Beacon state in audio:** add `Ambience.extinguishBeacon()` and drive both the hum and the visual Beacon from the save state every frame (lit when `save.completed`) instead of from one-off events.
5. **Make the low preset look closer to the lighting pass:** low currently loses the grade, the vignette and the night tint, so Chromebooks see a flatter, different look. Grade and vignette could be applied cheaply on low, for example folded into tone mapping or as a single pass without bloom.
6. **Audio quality scaling for weak devices:** on low, use a shorter (about 1.2 s) or algorithmic reverb, cap pad voices to one oscillator each, and lower the ambient bed count. Optionally offer HRTF panning on high and ultra.
7. **Sound-gate keys for each source:** prefix remote keys with the player id (or skip the gate for positional remote sounds). Also cut off distant remote/enemy sounds: the inverse model never reaches zero (maxDistance 120 clamps the level at about −27 dB).
8. **Music:**
   - Duck all three music outputs, using `cancelAndHoldAtTime` (with a fallback) for click-free overlapping ducks.
   - Raise LOOKAHEAD to about 0.2 s to survive Chromebook frame hitches (missed steps are currently dropped, leaving gaps).
   - Add map-specific themes or at least key-compatible variations.
9. **Unify "darkness":** ambience uses fog luminance, `Ambient` uses sun intensity and the grade uses `env.night`. Reading `env.night` everywhere would keep crickets, fireflies, birds and the grade in agreement.
10. **Code tidiness:**
    - Misplaced doc comments: "Listener = camera" sits above `remoteAction` (`AudioEngine.ts:248-249`), and "A boss lands…" sits above `enemyCue` (`sfx.ts:730-731`).
    - Remove the unused `beaconLit` getter.
    - Cache parsed `THREE.Color`s for the per-surface dust strings to avoid string parsing on every footstep.

---
## 7. Graphics and performance

This section pulls together the rendering and performance notes scattered across Section 6.

### 7.1 Renderer setup

- One `THREE.WebGLRenderer` (`engine/Game.ts:135-237`): `antialias: false` on the canvas (MSAA lives on the post-processing target), `powerPreference: 'high-performance'`, no stencil, ACES filmic tone mapping, exposure 1.0 (the night preset raises it to 1.4), sRGB output, `PCFShadowMap`.
- GPU limits (`MAX_TEXTURE_SIZE`, `MAX_RENDERBUFFER_SIZE`, `MAX_VIEWPORT_DIMS`) cap the drawing-buffer size so resolution never exceeds what the GPU can draw. This is part of the fix for the earlier PC black-screen bug (one NaN pixel spread by bloom). **The canvas always fills the window**; only the internal render resolution changes (owner's rule: "don't make the screen smaller").
- Camera: perspective, FOV 50–90° (default 62), near 0.1 m, far 900 m.
- Shaders are pre-compiled at load with `renderer.compileAsync`; each portal map calls `renderer.compile` when built; the Enemy Factory warms enemy shaders with a hidden group 400 m below the world.
- Several systems patch three.js materials with `onBeforeCompile` plus `customProgramCacheKey`. The most important is the global "air" patch (`engine/world/env/air.ts`), which rewrites three's fog and lighting shader chunks so **every** standard material gets height fog, a sun/moon glow in the fog and a rim light on skinned characters. It is reference-counted and uses one shared `Float32Array(20)` uniform.

### 7.2 Lighting

- **Sun/moon:** one directional light with a follow-shadow frustum snapped to texels, plus a hemisphere light. The sun-to-moon handover dims and swings the light between 30 % and 70 % of a blend so shadows never snap.
- **Story-driven time of day:** the `EVENING` ladder (`world/env/atmosphere.ts:428-437`) is indexed by shards found: dusk → sunset → twilight → night (with moon light 1.25, hemisphere fill 1.55, exposure 1.4 and aurora 0.7, designed to stay readable). Completion gives dawn; the title shows blue hour; Creative is at least blue hour. Blends take 14 s. Portal maps have their own presets (`MAP_PRESETS`).
- **Baked terrain shadow:** a 320² sun-visibility map marched across the heightfield, baked 24 rows per frame and cross-faded, darkens terrain, water and plants in mountain shadow beyond the shadow-map range.
- **Local lights:** a pool of point lights (0 on Low, 3 on Medium, 6 on High/Ultra) assigned to the nearest lantern "glow" anchors within 46 m, flickering gently at 0.81 and 1.32 Hz. They cast no shadows and never change the light count (no shader recompiles). **Bug B29:** five more point lights (Beacon 1, checkpoints 2, build lamps 2) sit outside the pool and are always in the scene, so Low still pays for 5 point lights per lit fragment.
- **Fake lights on portal maps:** lava uses a "HeatField" of 10 uniform glow sources; Neon uses 12 light bars and 16 light pools as uniforms. No real lights are added.
- **Reflections:** the sky is rendered into a 128-size PMREM environment map, refreshed up to 12 times per blend.

### 7.3 Shadows

PCF shadow map, size 1024/1024/2048/4096 by preset (none on Low), follow radius 30–56 m, softness 0.14–0.17 with the radius clamped to 1.5–4. The hero always casts shadows. The near vegetation set (within shadow radius + 14 m) casts shadows and is drawn without frustum culling (about 100 extra trees drawn behind the camera). Low relies on blob shadows and the baked terrain shadow.

### 7.4 Post-processing

| Preset | Chain |
|---|---|
| Low | No composer. Direct render with renderer tone mapping. **No bloom, grade, vignette, night tint, anti-aliasing or NaN scrub** |
| Medium | Half-float HDR RenderPass → UnrealBloom (strength 0.38, radius 0.6, threshold 1.1, knee 0.6) → grade (lift/gamma/gain, contrast, saturation, vignette; blends evening → night by `env.night`) → OutputPass (ACES) → FXAA |
| High / Ultra | Same with 4× MSAA (capped to what the GPU supports), FXAA off |

Safety: NaN/Inf scrub by bit pattern on the bloom input (capped at 64) and in the grade (capped at 65504), a standalone scrub pass if the bloom shader patch ever fails, framebuffer completeness and out-of-memory checks after resize, and a non-blocking black-frame watchdog (8 probes 0.5 s apart via PBO + fence) that steps down MSAA → bloom → whole chain and remembers the level per GPU name in `localStorage` (`starfall:gpu-safe:v1`). A GPU that once stepped down stays stepped down until that key is cleared.

### 7.5 Geometry and draw calls

- **Terrain:** 8×8 chunks; 37 land chunks of 4,608 triangles (~170k triangles), 27 seafloor chunks merged into one mesh, stitched edges, a splat shader with triplanar rock, caustics, wet band and baked sun visibility.
- **Sky:** 3 draw calls (dome, instanced star field, meteors). The dome is drawn last at depth 0.99999 so early-z skips covered pixels.
- **Zones and portal maps:** `ZoneKit` merges static geometry into one mesh per material; each map is built on arrival and fully disposed on leave.
- **Vegetation:** one InstancedMesh per species per route (near/mid/far) over 48 m chunks; trees 675–1,061 triangles at full detail, 125–434 at far LOD. Rebuilds only when visibility changes or the player moves more than 2 m.
- **Grass:** up to 84,280 tufts × 24 triangles on Ultra, about 2M triangles at worst: the largest GPU cost on Ultra.
- **Gameplay:** gloomlings (3 draws), collectibles, arrows, bolts, comets, enemy projectiles (384-shot pool), HP bars, blob shadows and heart drops are all instanced. **Factory mobs are not instanced**: each is a skinned clone with its own materials; animation LOD (full within 22 m, then 30/15/8 Hz, at most 6 Hz off-screen) limits CPU cost. Up to 40 mobs on every preset.
- **Hero:** 2 draw calls plus shadow passes, not frustum-culled. Remote avatars: a few draws each (body, face, weapons, tag, bubble, blob), roughly 30–40 extra draws with 7 peers; animation at full rate under 45 m, every 2nd frame to 90 m, every 4th beyond, culled past 240 m.
- **Particles:** two instanced GPU pools (alpha and additive) with motion in the vertex shader, plus a spray/mist pool, three ambient layers and one bird flock.

### 7.6 Quality tiers

See the full table in Section 5.8. Key behaviour: presets are read live, so switching quality mid-game works without reloading (shadow on/off causes expected shader recompiles). Many systems ignore presets: the animator, ragdoll (10 + 2 solver passes at 120 Hz), camera raycasts, remote-avatar work, the audio graph (a permanent 2.6 s stereo convolver), and the Factory mob cap. **Auto resolution** only scales render resolution (0.55–1) and assumes a 60 Hz display (bug B11); it never steps the preset down, and there is no LOD system or per-system budget.

### 7.7 Bundle and asset sizes

| Item | Uncompressed | Gzip |
|---|---|---|
| Game chunk (`Game-*.js`) | 1,234.63 kB | 404.37 kB |
| three.js chunk | 706.91 kB | 179.87 kB |
| UI/React chunk | 426.34 kB | 131.19 kB |
| CSS | 95.79 kB | 18.80 kB |
| hero.glb | 1.03 MB | — |
| 11 enemy GLBs | 2.58 MB | — |
| 23 WebP textures | 3.95 MB | — (≈60 MB GPU memory decoded with mipmaps) |
| Whole standalone `dist` | ≈9.9 MB | — |

First load downloads roughly 2.4 MB of JavaScript (about 0.73 MB gzip) plus about 7.5 MB of assets. Boss models are prefetched 5 s after start; mob models load during the loading screen (capped at 12 s).

### 7.8 CPU hot spots (from code reading, not profiled)

- `collision.groundAt` evaluates the noise-heavy `heightAt` about 7 times per call (height, a 4-sample normal and the surface type); terrain raycasts march at least 8 samples. The hero calls `groundAt` several times per frame (controller, foot probes, reach probe, blob), the camera makes 1–4 raycasts, and the airborne wall sensor adds up to 12 rays.
- Startup: vegetation scatter ≈300 ms (measured in node); first sun bake and PMREM refresh are synchronous; the 384² pause-map image costs ≈440,000 `heightAt` calls behind the loading screen.
- Portal travel: each trip rebuilds the map and compiles shaders behind the fade; Volcanic and Neon (canvas textures, custom shaders) are the heaviest.
- Music is scheduled 120 ms ahead on a 25 ms timer; frame hitches longer than that drop music steps.

### 7.9 What has and has not been measured

| Measured or verified | Not measured |
|---|---|
| Type-check (no errors in the game), lint clean, Vite build succeeds | Frame rate on any real GPU (the development machine renders in software) |
| Headless smoke test: run, jump, roll, attack, enemy fight, night, travel to Neon and back; no console errors | Frame rate, memory and thermal behaviour on a school Chromebook |
| Flat memory across repeated map travel (headless) | GPU memory use on Ultra; grass cost |
| Bundle sizes (above) | Load time on a school network |
| Vegetation scatter time (≈300 ms in node) | Touch controls on a real phone or tablet |
| | Any online mode with two or more real clients since the last merges |
| | Behaviour on school networks (UDP blocked, no TURN) |
| | The 24 Nov lighting and animation passes under code review |

---

## 8. Project history and decisions

### 8.1 Timeline

The repository has 135 commits between 7 September and 24 November 2026; 67 touch `components/games/starfall`. The repository started in September as other sites (the Next "alhekma" site, ModLab, chat, calls, news). Game work began on 2 November.

| Date (2026) | Milestone | Example commits |
|---|---|---|
| 2 Nov | Engine core, island heightfield, level layout, hero model | `e530518` |
| 8 Nov | Standalone static build; module implementations; landmarks (all 8 zones), environment, vegetation; online multiplayer, ragdoll, online UI; final review pass | `742bd36`, `4a2d7b7`, `0e7ce80`, `d7f42ce` |
| 9 Nov | Weapons, first-run device setup, funnier ragdolls; first portal maps with bosses, sandbox building, Creative mode; black flicker while sprinting fixed | `404debe`, `8f2e0d4`, `3c1ecf8` |
| 12 Nov | Painted face; button overhaul, new loading screen, expressions, animation, VFX and SFX; replicated ragdolls, swings and pvp hits | `f9e484d`, `2aa5c37`, `fb5896b` |
| 14 Nov | Online game modes and the "Updating — please wait" screen; **PC black-screen fix** and boot ident (splash); **"Block A": Enemy Factory** (6 mob archetypes, 4 bosses, GLB models) | `9d13dca`, `37df725`, `23d05ec`, `79184bb` |
| 15–16 Nov | **"Block B": Map Manager**, four new arena maps (Volcanic, Sky, Neon, Glitch) and the Travel menu; UI polish pass (HUD plates, icons, panels); Enemy Factory review fixes | `0b0265c`, `00fd183`, `1b7ebfa`, `a0bdc6b`, `0ec272d`, `1b07fa3` |
| 16 Nov | Movement "feel" pass (roll, slide, wall-run, LookDirector, camera cues, replication); round engine for **Infection, Juggernaut Chaos and Gun Game**; arena picker UI and round sounds | `19afbb6`, `c1d4c1d`, `172111a`, `84308b3` |
| 23 Nov | Feel and modes branches merged; Juggernaut and map-reset fixes; star field, shooting stars, evening deepening with the story | `0714635`, `e2785b2`, `3c863f5`, `c7f6667` |
| 24 Nov | **Lighting pass** (haze with depth, lantern light pools, softer shadows, character rim; dusk/dawn/lantern tuning; readable night under trees) and **animation pass** (hero weight, enemy and boss body language, keyed spin, foot planting on carriers). Merged as `7fbc677` and deployed as build `mwuvhhgh` **without the planned code review** | `3adff94`, `c25731e`, `7c7c265`, `50ca7ff`, `6716288`, `82a9f5f`, `7fbc677` |
| ~2 Dec | **Container reset**: local-only branches and notes lost (see Section 9.2). The live build still matches the current commit | — |

The 24 Nov passes delivered (per the owner's brief): an instanced star field, Milky Way, constellations, twinkle, pooled shooting stars, moon, aurora, an evening that deepens with shards, height fog with sun/moon glow, the global fog/rim shader-chunk patch (`world/env/air.ts`), pooled local lantern/window lights (`localLights.ts`), softer shadows, character rim light, a filmic grade; and springs (`player/anim/math.ts`), foot planting, distinct walk/run/sprint, idle weight shift, jump/landing poses, attack lunges, a two-beat hit reaction, `gameplay/enemies/BodyMotion.ts` for mobs and bosses, and a landing camera dip.

### 8.2 The owner's rules and preferences

These apply to every change:

1. **Professional quality, no placeholders, no fake UI.** "Every button must actually work."
2. **School-appropriate.** No blood or gore. No realistic firearms: weapons stay stylised (fists, sword, hammer, bow, star blaster, comet launcher).
3. **Photosensitivity: nothing flashes faster than 3 Hz.** Applies to the 3D scene, particles and UI.
4. **The canvas stays full-window.** "Don't make the screen smaller." Lower resolution internally if needed, never shrink the canvas. (Origin: a PC black-screen bug caused by one NaN pixel spread by bloom.)
5. **Run well on weak laptops and Chromebooks.**
6. **Keep usage and cost low.** "Do not use a lot of my usage." Applies to Supabase quota, Vercel and development effort.
7. **Clean code.**
8. **No AI model names in code.**
9. Respect `AGENTS.md`: the Next.js version has breaking changes; read `node_modules/next/dist/docs/` before writing Next code. `next dev` re-adds that block; committing it keeps the tree clean.

The owner's most recent request was: "make it better and take maps in online and i want the lighting better better animations". Lighting and animation are done and live; maps in online was built and then lost.

### 8.3 Design decisions worth knowing

- **Everything procedural where possible:** terrain, props, vegetation, sky, sound and music are generated by code, which keeps downloads small. Only the hero, enemy models and textures are files.
- **No animation clips for the hero:** a fully procedural animator, shared with remote avatars and (via `Spring`) enemy body motion.
- **Portal maps in the same scene, ~2,400 m away**, built on arrival and disposed on leave, to keep memory flat.
- **Fake lights instead of real ones** on maps and a fixed-size light pool on the island, to avoid shader recompiles.
- **Peer-to-peer online play** with no game server, to keep cost near zero; host-authoritative rounds, victim-authoritative hits.
- **Event bus** between gameplay and audio/effects; React never polls the engine.
- **Append-only contracts** for saved indices and wire codes (`HOTBAR`, `BOSS_IDS`, `MAP_CODES`, state/action codes).

### 8.4 What was verified and how

| Check | Result |
|---|---|
| `tsc` | No errors in the game; 24 errors elsewhere in the Next site |
| `eslint` | Exit code 0 |
| `npm run starfall:build` | Succeeds (293 modules, ≈0.7 s) |
| Headless smoke test of the merged build | Run, jump, roll, attack, enemy fight, night, travel to Neon and back: no console errors; flat memory across repeated travel |
| Code reading for this report | Eight readers covered all areas; 81 suspected-bug reports were independently re-checked: 55 were confirmed and 26 were not. After merging duplicates (the hero blink, the warning-circle pulse and the dialog skip were each reported twice; the production dev handle was rejected in one report and confirmed in another) they form 52 distinct bugs, B01–B52 |
| Not done | Real-GPU or Chromebook frame rate; two-client tests of the three newest modes; real-phone touch tests; code review of the 24 Nov passes |

---

## 9. Unfinished features and lost work

### 9.1 Requested by the owner but not done

The owner asked for a "complete overhaul". Status of each item:

| Request | Status today | Notes |
|---|---|---|
| **Maps in online play** (latest request) | **Lost; must be rebuilt** | Design in 9.2(a) |
| Full 3D model overhaul: hero gear, windmill, well, wreck, ruins, beacon, bushes, rocks, village | Not started (a village/props rework was written but lost, 9.2(b)) | Props are code-built in `engine/world/zones/*`; vegetation in `world/veg/species.ts`; hero from `tools/starfall/build_hero.py` |
| Much bigger island: new regions, landmarks, secrets, map/compass updates | Not started | `PLAY_RADIUS` is 168 m (`world/heightfield.ts:146`); landmark anchors in `world/level.ts` are a contract; size is hard-coded in many files (Section 6.4 Weaknesses) |
| Full GUI/menu redesign (main menu, settings, pause, inventory, HUD, notifications, transitions, responsive) | Not done | Current UI is consistent and polished but has no inventory screen, clips on short screens, and lacks fullscreen, UI scale, key rebinding |
| Loading screen redesign with real progress, percentage and rotating tips (never fake 100 %) | **Largely already met** | Progress is real (21 weighted steps), with a percentage and 14 tips. Missing: per-asset detail beyond textures, timeouts and Retry for stalled downloads, time estimate. One tip says "Press 1 to 6" (there are 8 slots) |
| Performance: LOD, culling, pooling audit, automatic quality | Partial | Presets exist; auto resolution only (0.55 floor, 60 Hz assumption); no preset step-down, no LOD system for maps, no budgets |
| Combat VFX: slash trails, sparks, hit-stop, trauma shake | Partial | Mote-based swing trails, hit sparks, 60 ms hit-stop and a single-envelope shake exist. Missing: ribbon/mesh slash trails, trauma-based shake, directional hit reactions, per-surface impacts, impact decals, hit-stop toggle |
| 3D/spatial audio, surface footsteps, ambient audio, menu sounds, music transitions | Mostly done | Present: 11-surface footsteps, island ambience, 9 UI sounds, 2 s cross-fades, basic PannerNode audio. Missing: HRTF/occlusion, per-map ambience and music, roll/slide/wall-run sounds, arrival stingers, audio quality tier |
| Co-op boss fights / "Boss Raid" mode | Not built | `ScriptedBoss.snapshot()` and the seeded random stream (`gameplay/enemies/rng.ts`) were designed for it but are unused; mentioned only in a comment at `worlds/defs.ts:339` |
| Final quality control of every map, boss, mode and menu button | Not done | Especially: two-client tests of all modes, real-phone touch, Chromebook frame rate |

Other gaps found in the code:

- Star Blaster and Comet Launcher cannot be obtained in the story; the four later bosses give only hearts; beating all bosses does not change the ending.
- No NPCs, quests or branching dialogue; `ShardDef.hint` is shown only on the pause map.
- No swimming (instant drowning at 1.25 m), no stamina, climbing, ledge grab or gliding; keyboard players cannot walk; no Creative flight pose.
- Bosses ignore the fist spin attack (stomps only).
- No save migration, cloud save, "Reset Creative world" or "Clear my blocks".
- No key remapping, fullscreen toggle, UI scale, reduce-motion/reduce-flashing setting, mute toggle, language or colour-blind options.
- No WebGL context-loss handling.
- No school-safety tools online: no word filter, mute, block, report or kick; public rooms are open to anyone.
- No TURN server; school networks that block UDP fall back to a 2–4 Hz relay.
- No gamepad bindings for chat, player list, emotes or game modes.
- `SPARK_SINGLES` is empty; `offLimits` is unused; `stage.ts` `buildStage`/`floorMaterial` are dead; `ROLL.exitIdle` is unused; `profile.completions` is never shown.
- `starfall_status` (maintenance) is not in the repo's Supabase schema.
- Hero model licence ("Low Poly Boy") is not recorded in `tools/starfall/MODELS.md`; `engine/textures.ts:5-8` misstates texture provenance.
- No automated tests or CI.

### 9.2 Lost work (container reset, about 2 December 2026)

Nothing below is in git history (`git log --all` was checked). It must be rebuilt from these notes.

#### (a) `keep/online` — "maps in online play"

Committed on a local branch, never merged. Its in-game travel prompt and two-player tests were unfinished. Design to rebuild:

1. **Party state message.** The host broadcasts on the room's existing `mode` channel event: `{k: 'party', s: {base, at, call, off}}`.
   - `base`: the map most settled players are on.
   - `at`: the round map if a round is live, otherwise `base`.
   - `call`: an active "Travel together" call (target map plus deadline).
   - `off`: players who declined.
   - Validate it in `Modes.receive` (today it handles only `state`, `suggest`, `ko`, `bit`, `hp`; `engine/net/modes/Modes.ts:191-214`) and give it a rate limit in `RemotePeer.modeMsgs`.
2. **"Travel together" call.** The host (or the room by suggestion) calls a map; each client shows a local countdown prompt; players may decline (`stay`); non-hosts may suggest a map (`ask`, shown to the host as with the existing Suggest); late joiners get a `join` invite to the room's map. Travel goes through `Game.travelTo(id)` / `worlds.travel` and must respect `travelBlock` (boss fight, cutscene, fade, dying, round).
3. **Spread arrivals.** A `spots.ts` helper fans arrivals out over safe spawn spots so players do not stack. Portal maps already have 8 `spawns` each (`worlds/defs.ts` `ringSpawns`, `modeSpawns(map)`); the island has three 8-spot rings (meadow (2, 78) r 9, summit (0, −60) r 12, south beach (0, 106) r 11).
4. **Map picker UI.** `ui/MapPicker.tsx` with SVG emblem cards per map from `ui/MapEmblems.tsx`, replacing the arena "pill" picker in `ui/ModesPanel.tsx:100-127` and usable for party travel.
5. **Player list.** Show each player's map (already replicated as `NetPeer.map`; add it to `PlayerView`, `ui/netStore.ts:16-24`) with a **Join** button that travels to that player's map.
6. **Every mode on every map.** Remove `ModeDef.arena` and parametrise all geometry by map: `knockoutArena(map)`, `hillSpots(map)`, `course(map)` (race rings), `startSpot(mode, i, n, map)`. `RINGS`, `HILLS` and `ARENA` in `engine/net/modes/defs.ts:69-91, 154-182` become per-map functions; `ModeMarkers.build` must rebuild rings per map (it builds `RINGS` once, `markers.ts:223-230`); `entrants()` must stop filtering to the island (`Modes.ts:316-321`).
7. **In-game travel prompt** and **two-player tests** (both unfinished in the lost branch).

Hooks that exist today: `Game.getTravelInfo()` / `Game.travelTo(id)` (`Game.ts:602-646`), `worlds.travel(id)`, `worlds.setArena(on)`, map wire codes `MAP_CODES = ['isle','rift','frost','volcanic','sky','neon','glitch']` (append-only), arena travel in `Modes.ts:534-554`.

#### (b) `keep/models` — village and props model rework

Never built or viewed. It added `engine/world/zones/detail.ts` (shared detail helpers) and `engine/world/zones/props.ts` (hay bales, sacks, produce, baskets, buckets, firewood, cart wheels, flower boxes, plank doors, awnings, gable roofs, pitchforks) and reworked `engine/world/zones/village.ts`. To rebuild, keep the `world/level.ts` anchors (houses, well, windmill, hammer stand at (4.1, 50.6), lamp posts) unchanged, use `ZoneKit` so props merge into one mesh per material, register solids as colliders, and re-run vegetation `settle()` expectations (plants are removed where they poke through props).

#### (c) Test scripts and notes

The probe/snapshot harness (headless boot, scripted inputs, screenshots) and two-page multiplayer test helpers lived in the scratchpad and are gone. Rebuild them **as committed scripts** in the repository (for example `tools/starfall/test/`), using `window.__starfall.dev.advance()` for deterministic stepping and two browser pages joined to one private room.

#### (d) Vercel deploy folder

The folder used for `vercel deploy` (a copy of `apps/starfall-web/dist` plus `apps/starfall-web/vercel.json`) and its `.vercel` project link are gone. The next deploy must re-link the existing Vercel project **`starfall-isle`** (Section 5.10).

---

## 10. Known bugs

### 10.1 Confirmed bugs (ordered by severity)

All entries were confirmed by an independent re-check of the code. Severity is the verifier's. Ids B01–B52 are used throughout this report. Paths are relative to `components/games/starfall/` unless they start with `apps/`.

| Id | Severity | File:line | Problem | Failure scenario |
|---|---|---|---|---|
| B01 | **high** | `engine/net/modes/Modes.ts:246-247, 270-277, 548-553` (with `net/Room.ts:282-284`, `modes/rules.ts:97,159`) | Any short Realtime disconnect calls `reset()` locally; a reconnecting host is re-elected, adopts "idle" and never broadcasts (no heartbeat while idle) | The host's socket blips: every other client is stuck in a "live" round at 0:00 with pvp, lent weapons and markers until a new round starts. A non-host blip during an arena round sends that player to the island and back through two portal trips |
| B02 | medium | `engine/player/Character.ts:286` (driven by `PlayerController.ts:387`) | Hurt blink toggles the whole hero mesh (and its shadow) at 12 Hz for 1.3 s | Every enemy hit strobes the main character at screen centre at 4× the owner's 3 Hz limit |
| B03 | medium | `engine/worlds/bosses/hazards.ts:111` (time at `:315, 330`) | Warning-circle rim pulse is `sin(uTime*(10+uFill*14))` with an ever-growing `uTime`; frequency grows without limit and is ≈3.8 Hz even at the start | One minute into a fight every boss telegraph, Bomber fuse and shield-bash circle flickers at aliased frame rate; breaks the 3 Hz rule |
| B04 | medium | `engine/build/Building.ts:249-258` | Build mode is gated only by `phase==='playing'` and not travelling; nothing checks `net.modes.active` or `worlds.fighting` | In Infection or Hide and Seek a player walls themselves in with replicated, colliding blocks; in Race they block the course; in a boss arena they pillar out of reach |
| B05 | medium | `engine/net/modes/Modes.ts:298-310` (with `net/Network.ts:166-172`) | The host's tab hidden stops `requestAnimationFrame`, so referee, clock and heartbeat stop; `elect()` ignores `away` and silence | The host switches tabs: clients count down to 0:00 and no results arrive until the host returns or leaves presence |
| B06 | medium | `engine/net/modes/Modes.ts:316-321`, `ui/ModesPanel.tsx:33`, `ui/OnlinePanel.tsx:383` | `entrants()` ignores `p.away`; ModesSection also appears on the title-screen Online panel | Paused or title-screen players are dealt into rounds (as It, seeker or Juggernaut) but cannot be tagged or hurt; an AFK Juggernaut wins on reign time; a host can start a round from the title and be entered while AFK |
| B07 | medium | `engine/net/modes/health.ts:132-137` with `modes/rules.ts:494-502` | Fall knockouts are claimed at `killY` (26–41 m below the floor), but the host requires attacker distance ≤ reach + 5 m | Hammering someone off the Sky Isles in Gun Game gives no credit and no rung |
| B08 | medium | `engine/net/Room.ts:493-498`, `modes/Modes.ts:194-200`, `net/protocol.ts:521-533` | Sender identity is self-declared; peer ids are client-chosen; host = lowest id | A modified client can post chat under another student's name, forge round state, or always be host with id `00000000` |
| B09 | medium | `ui/TitleScreen.tsx:146-170`, `ui/PauseMenu.tsx:121-136` | Menu columns are full-height flex columns with no scrolling inside an `overflow-hidden` root | On a landscape phone (~390 px tall) Settings/Controls/Credits (title) and Controls/Restart/Quit to title (pause) are off-screen and cannot be tapped; ~600 px desktop windows clip Credits and the footer |
| B10 | medium | `ui/Hud.tsx:451-465` with `ui/TouchControls.tsx:48-53` | The 12-slot build bar (~586 px) overlaps the Break button on touch screens 640–937 px wide | On an 844 px landscape phone or a 768–834 px portrait tablet the last block slots are hidden and tapping them presses Break |
| B11 | medium | `engine/Game.ts:1091-1116` | Auto resolution treats < 48 fps as slow and recovers only > 58 fps; no refresh-rate detection | With Chrome Energy Saver (common on Chromebooks on battery) or a 30/40/45 Hz display, render scale falls to 0.55 within ~10 s and stays there: blurry, no gain |
| B12 | medium | `engine/audio/AudioEngine.ts:87-92`, `engine/audio/ambience.ts:228-241` | The Beacon hum is ignited once and never stopped | Finish the story, return to title, start a New Game: the dark Beacon still hums and crackles for the whole run |
| B13 | low | `engine/gameplay/enemies/mobs.ts:567` | Sniper's locked laser switches intensity as a 7.6 Hz square wave | A bright, bloomed beam blinks above 3 Hz for 0.42 s on every sniper shot |
| B14 | low | `engine/Game.ts:648-674` (and `:126-133`) | `dispose()` never calls `flushSave()` or `build.flush()`; tab-hide only flushes from `playing` | Browser Back in the Next site, or closing the tab during a cutscene or dialog, loses up to 5 s of progress and 2 s of block edits |
| B15 | low | `engine/Game.ts:1048-1050`, `ui/DialogBox.tsx:16, 73-94` | Gamepad A/X/Y (polled) and the F key reach `advanceDialog()` directly | A gamepad player pressing A while text is typing skips the rest of the page unread (mouse clicks are correctly intercepted) |
| B16 | low | `engine/Game.ts:974-982` (with `:391, 863`) | Creative's "enemies off" marks every gloomling defeated; victory reports `save.enemies.length` | Lighting the Beacon in Creative shows "Gloomlings defeated: 16" with none fought |
| B17 | low | `engine/collision.ts:167-178` (`CELL = 16` at `:112`) | Static collider removal scans every grid list (O(all entries)); incoming block messages are not rate-limited | Leaving a room with many large builds, or Continue with 3,000 blocks, causes a long freeze |
| B18 | low | `apps/starfall-web/vercel.json:12-15` | Unhashed game assets cached 1 day + 7 days stale-while-revalidate | After a deploy that changes `hero.glb`, a model or a texture, returning players run new code against old assets |
| B19 | low | `engine/player/ragdoll/HeroRagdoll.ts:150-177, 377-385` with `net/modes/Modes.ts:616-623` | Juggernaut ragdoll starts from 1.3×-scaled bone positions with 1× link lengths | A Juggernaut knocked out or pressing R gets a one- or two-frame limb jolt on every client |
| B20 | low | `engine/player/ragdoll/Ragdoll.ts:563-591` | Ragdoll takes colliders in grid order and caps at 32 | On dense Creative builds the block under the pelvis can be skipped; the body sinks through and may die at killY |
| B21 | low | `engine/player/Animator.ts:1056-1071` | Switching between two carried weapons replaces the carry pose in one frame | Cycling sword ↔ bow (or same-side swaps) visibly pops the arms |
| B22 | low | `engine/player/Character.ts:139-145` with `:90-97` | GLB added to the model before `new Rig()`; the catch then also adds the placeholder | A re-exported hero with a renamed bone shows a static T-pose mesh overlapping a red capsule |
| B23 | low | `engine/player/control/tuning.ts:226` | `ROLL.exitIdle` is never read | Tuning it does nothing; misleads whoever tunes the roll |
| B24 | low | `engine/gameplay/Enemies.ts:280, 533` with `weapons/defs.ts:97` | Gloomling 0.3 s invulnerability vs 0.2 s blaster interval; skipped bolts pass through | The Star Blaster does about half damage to gloomlings (Creative or party modes on the island) |
| B25 | low | `engine/gameplay/enemies/Mob.ts:56, 665` | Mob 0.2 s invulnerability equals blaster interval; bolt consumed without damage | Against a charging Rusher or sprinting Bomber some bolts do nothing |
| B26 | low | `engine/worlds/bosses/Boss.ts:214-222` (with `Weapons.ts:517-522`, `StarShots.ts:246, 281`) | Bosses have no per-hit invulnerability; hammer head + shockwave and comet hit + blast both land | Bosses take 111 (125 Frost Hammer, ×2 when vulnerable) per slam and 74 per comet: an unintended damage boost |
| B27 | low | `engine/gameplay/Weapons.ts:357` with `gameplay/Signs.ts:163` | Weapon stand and sign interact radii (2.4 m) overlap at the sword and bow stands | One E press takes the weapon and opens the sign dialog, while the prompt shows only "Read" |
| B28 | low | `engine/gameplay/enemies/Mob.ts:559-561 → 738` | Mobs that fall into water or the void still drop hearts | Hearts spawn under water or in the void and expire unreachable |
| B29 | low | `engine/world/zones/beacon.ts:89`, `gameplay/Checkpoints.ts:156-160`, `build/Building.ts:142-146` | Five point lights outside the local-light pool are always in the scene | Low (promised zero local lights) still evaluates 5 point lights per lit fragment; 8 on Medium, 11 on High/Ultra |
| B30 | low | `engine/worlds/Worlds.ts:203-204, 261-273` | The stand-in boss can be swapped for the GLB boss during the intro cutscene | On a slow download the cutscene roars a disposed boss and the real boss starts without its wake/taunt |
| B31 | low | `engine/worlds/stage.ts:65, 142`, `engine/worlds/defs.ts:94-98, 339` | Dead `buildStage`/`floorMaterial`; comments call finished maps "placeholder" and mention a non-existent "Boss Raid" | A future developer or AI trusts the comments and edits or reuses the wrong code |
| B32 | low | `engine/net/modes/Modes.ts:298-310` | Election compares local `Date.now()` with the peer's own `joinedAt` | With clock skew of several seconds, two clients briefly both act as host after a join; a round may appear on only some screens |
| B33 | low | `engine/net/modes/rules.ts:471-479, 486-491` | On the last rung the previous rung's Frost Hammer is still accepted and the win check ignores the weapon | A delayed Frost Hammer knockout wins Gun Game without fists (or a forged claim at any time) |
| B34 | low | `engine/net/modes/markers.ts:285-289` vs `modes/health.ts:139-145` | Remote spawn-protection bubble shown 3–5 s after KO; real protection is ~2.7–4.7 s | The bubble appears late and lingers ~0.3 s after protection ends |
| B35 | low | `engine/net/RemotePlayers.ts:204-214, 432-448`, `gameplay/weapons/models.ts:90-94` | Each avatar's bow-string geometry is freed only when the Network is disposed | Tiny GPU buffer leak per avatar that ever held a bow in a long session |
| B36 | low | `engine/net/service.ts:18, 48-53, 105-112` | Table `starfall_status` is not in `supabase/migrations/001_full_schema.sql` | If the live project lacks it, maintenance mode silently never works (fails open) |
| B37 | low | `ui/ModeHud.tsx:66, 71` | The Hide-and-Seek blindfold is a HUD overlay that fades when not playing | The seeker presses Esc during the 20 s count and watches hiders behind the semi-transparent pause menu |
| B38 | low | `ui/ModesPanel.tsx:50` | `Math.round(duration/60)` | Tag, Infection (150 s) and King of the Hill (160 s) show "3 min" |
| B39 | low | `ui/OnlinePanel.tsx:23, 72-77` | Join-by-code accepts exactly 5 characters; public codes are `sunset`, `meadow`, `summit` (6) and `cove` (4) | A friend cannot type the code shown in a public room ("Share this code with friends") |
| B40 | low | `ui/Hud.tsx:399-412`, `ui/nav.ts:197-200` | Gamepad menu input is synthetic, so pointer lock is refused; LookHint ignores input device | A gamepad-only player sees "Click to look around" all session |
| B41 | low | `ui/ControlsPanel.tsx:23-53` | Keyboard reference omits O (game modes), arrow-key movement and Enter-as-interact | Players cannot discover the modes shortcut |
| B42 | low | `ui/CutsceneOverlay.tsx:50-79, 97-106` | Skip hint always "Hold Space to skip"; ring tracks only Space/Enter | Gamepad players see a keyboard prompt and no progress ring |
| B43 | low | `ui/DialogBox.tsx:100` | `aria-live="polite"` on text that grows 45 characters per second | Screen readers announce fragments repeatedly |
| B44 | low | `ui/TravelPanel.tsx:19, 61` with `ui/nav.ts:35-39` | Autofocus lands on a disabled Travel button when travel is blocked | Focus sits on an `aria-disabled` button; Enter only shakes |
| B45 | low | `ui/SpawnerPanel.tsx:29-33` | `game.resume()` runs before `spawnEnemy()` | If a spawn fails (boss already up, factory full) the menu is gone and the only feedback is an error sound |
| B46 | low | `StarfallGame.tsx:78`, `engine/Game.ts:417-450` | `window.__starfall` (with `dev.spawn/damage/advance`) is exposed in production | Anyone with devtools can spawn or kill enemies; makes cheating in online modes easier (clients are already fully trusted, see B08) |
| B47 | low | `ui/ui.module.css:601-627` | Dead `.menuItem` rules and a duplicated "menus" header | None for players; code hygiene |
| B48 | low | `engine/fx/Ambient.ts:90-91` with `engine/fx/Birds.ts:128` | `birds.update()` overwrites the visibility set by Ambient | Bird flocks fly below or through the Sky and Neon maps |
| B49 | low | `engine/fx/dust.ts:14-16`, `engine/fx/playerFx.ts:105` (also `StarShots.ts:264`, `Particles.ts:453-604`) | Dust uses the island's `surfaceAt`, which is "water" at portal-map coordinates | On Frost, jump/dash/slam/comet dust is beige instead of snow white; skid dust never appears on any portal map |
| B50 | low | `engine/audio/AudioEngine.ts:239`, `gameplay/cutscene/beacon.ts:55` | The "relight hum for a finished save" check runs before the real save is loaded; the visual Beacon is only lit by the cutscene | Continuing a completed save shows a dark, silent Beacon |
| B51 | low | `engine/audio/AudioEngine.ts:253-280` (no handlers in `init()` / `Particles.subscribe`) | `player:roll/slide/slideEnd/wallRun/wallRunEnd` and remote roll/slide/wallRun have no sound or particles; slides suppress footsteps | Rolls, slides and wall-run starts are silent and dustless, locally and online |
| B52 | low | `engine/audio/sfxKit.ts:27-32` (keys at `sfx.ts:136,153,319,346,429,923`) | Sound rate-limit gates are shared between the local hero and remote players | In a busy party round a remote swing or shot silently cancels your own swing or shot sound |

### 10.2 Unverified: suspicions that need hardware or multi-client testing

Every suspected bug from the readers was re-checked in code, so none remain "unverified" in that sense. The following risks can only be settled by testing and are listed so they are not forgotten:

- Frame rate of the whole game on a school Chromebook (Intel UHD/ARM Mali class) at Low, especially with 10+ skinned Factory mobs, on Volcanic and Neon, and with the 24 Nov lighting changes.
- Whether Infection, Juggernaut Chaos and Gun Game work end to end with 2–8 real clients (arena travel, lent weapons, round health, Juggernaut scaling, ragdoll replication).
- Online behaviour on a school network that blocks UDP or filters WebSockets (relay-only play, Supabase message usage).
- Touch controls on real phones and tablets (stick, buttons, build mode, menus on short screens).
- Whether the live Supabase project contains the `starfall_status` table (B36).
- Boss balance on real hardware.
- Correctness of the unreviewed 24 Nov lighting and animation code beyond the smoke test.

### 10.3 Claims not confirmed on verification

These appeared in Section 6 as reader suspicions but were judged not to be bugs. Listed so they do not mislead:

- **Unvalidated stored settings prevent boot** (`save.ts:148-151`): accurate description, but only reachable with hand-edited storage; a hardening gap.
- **Texture/hero downloads have no timeout** (`textures.ts:53-76`): every request settles through load or error; worth a Retry button, not a bug.
- **Gamepad stick drift overrides the keyboard** (`input.ts:326-330`): standard dead zone; deliberate device switching.
- **Camera raycasts allocate per hit** (`CameraRig.ts:305, 340`): a few tiny objects per frame; micro-optimisation.
- **Creative boss objective never restored** (`Factory.ts:456-469`): objectives auto-expire after 6 s.
- **Dropped hearts consumed at full health** (`overlays.ts:257-261`): intentional.
- **Comet halo, sniper beam shimmer, lantern flicker above 3 Hz** (`StarShots.ts:317`, `Beams.ts:42`, `Checkpoints.ts:262`): low-amplitude size/alpha wobbles, not luminance flashes. Still worth a look under the owner's strict rule.
- **Star blaster hit flashes at 5 Hz** (`Particles.ts:472-475`): small, local impact sparks; judged not a photosensitivity flash. Same caveat.
- **Beacon flame flicker 3.66 Hz** (`beacon.ts:147`) and **charge-lane chevrons at 3 Hz** (`hazards.ts:208`): gentle wobble / scrolling stripes, not flashes.
- **Every map travel runs a synchronous sun bake and PMREM refresh** (`Environment.ts:256-262`): true, but hidden inside the faded portal transition.
- **Low foliage disables tree colliders** (`veg/batch.ts:146-153`): deliberate (no invisible walls where no tree is drawn).
- **`lerpBetween` unsafe when `this === b`** (`atmosphere.ts:77-88`): latent; no caller does it (the doc comment is still wrong).
- **Waterfall mist count fixed at build time** (`falls.ts:461`): negligible.
- **Dead `offLimits`, empty `SPARK_SINGLES`, stale `baseHeight` comment**: hygiene only.
- **Builder leaks on throw** (`Worlds.ts:404-409`): error path only.
- **Exit arch bypasses the boss-fight travel block** (`Worlds.ts:482-488`): most likely an intended escape route.
- **Snow point size unclamped** (`frost.ts:47`): faded and discarded near the camera.
- **Void Stalker eclipse sphere too small** (`VoidStalker.ts:78-83`): the camera boom cannot get far enough outside it to matter.
- **Per-frame allocations in the mode layer** (`Modes.ts:560-572, 730-735`): negligible.
- **Network update errors hide mode logic** (`Network.ts:419-440`): hypothetical; no throwing update was found.
- **"Phone or tablet" card does not enable touch controls** (`DevicePicker.tsx:21`): touch is auto-detected on real devices.
- **Slider commits position 0 on pointer cancel** (`controls.tsx:284-290`): speculative.
- **Music duck jumps in level** (`music.ts:95-101`): the headline claim is wrong per the Web Audio spec; reverb/echo sends being unducked is a mixing choice.
- **Reversed-edge `smoothstep` in the leaves shader** (`ambientLayers.ts:146`): works on all WebGL implementations; the same pattern is used elsewhere.

---

## 11. Weaknesses

An honest assessment, grouped by kind.

### 11.1 Code

- **One exception stops the whole game.** Any throw in any system cancels the frame loop permanently (`Game.ts:1214-1218`), including the network heartbeat. Some systems (controller, camera, network) swallow repeated errors after logging once, so a broken part can also freeze silently. There is no per-system isolation.
- **Shared contracts are fragile.** `MOVE` tuning, the `Pose` format and `Spring` are shared by the local hero, remote avatars, network prediction and enemy body motion; a retune can desync or break others. Wire codes and save indices are append-only but enforced only by comments.
- **Island size is hard-coded in many files** (`baseHeight` radii, `PLAY_RADIUS`, `GroundCache` N = 385 = `GRID_N`, vegetation chunk grid ±192 m, scatter radius, sea size, bake resolution, map extent `WORLD_HALF × 0.86`, sea stacks, `LIMIT_XZ`). A bigger island is a coordinated change.
- **Island-only helpers used on portal maps** (`surfaceAt`, `waterLevelAt` in dust, skid and ambience).
- **API inconsistencies:** `invulnerable` excludes dashing while `hurt()` ignores dash damage, so enemy code special-cases `state === 'dash'`; `hurt(amount, from)` does not validate `from` (a NaN would reach the camera: black-screen risk).
- **Fragile implicit coupling:** `Environment.applyAir` decides colour conversion from `renderer.getRenderTarget() === null`, which works only because PostFX leaves a buffer bound.
- **Duplicated constants and code:** `SHIRT_COLORS`, `CHAT_MAX`, `NAME_MAX` in engine and UI; a seeded `rng` copied into four zone files.
- **Dead code and stale comments** (B23, B31, B47, `offLimits`, `SPARK_SINGLES`, `Ambience.beaconLit`, empty `PostFX.update`, "keys 1–6" comment in `Weapons.ts:9`, "Press 1 to 6" loading tip, `textures.ts` provenance comment).
- **Debug handle in production** (B46).
- **Shallow save validation** and no migration path; saves are per browser only.

### 11.2 Design

- **Late game has little payoff.** The four later bosses drop only hearts; two weapons are unreachable in the story; beating every boss does not change the ending; there are no clear times or boss rush.
- **Deep water is instant death**, harsh for young players around an island surrounded by sea.
- **Keyboard players can never walk.**
- **Fists do nothing to bosses** except by stomping, and the boss intro does not say so.
- **Story is told only through signs and subtitles**; no NPCs; shard hints only on the pause map.
- **Gun Game balance:** fists (34 damage, always in hand) beat early rungs (star blaster 10), and a fists knockout also promotes the attacker.
- **Inconsistent damage-repeat protection** (time-based on gloomlings and mobs, none on bosses), the root of B24–B26.
- **All six portal maps sound the same** and share the island's music.

### 11.3 Performance

- Nothing has been measured on target hardware.
- Auto quality is resolution-only and assumes 60 Hz (B11).
- Many systems ignore quality presets: animator, ragdoll, camera, remote avatars, audio graph, Factory mob cap (40 everywhere).
- Collision uses a coarse 16 m grid with O(N) static removal (B17), poor for thousands of 1 m block colliders.
- Uncompressed textures (~60 MB GPU), no KTX2; about 10 MB downloaded on first visit.
- Low still pays for 5 point lights (B29), and the near vegetation route ignores the frustum.
- Below 20 fps the game runs in slow motion (dt cap 1/20 s).
- Portal maps rebuild and recompile on every trip; Volcanic and Neon are the heaviest.
- Sea, sky, stars and meteors still render on portal maps.

### 11.4 User experience and accessibility

- Menus clip on short screens (B09); the touch build bar overlaps buttons (B10); the touch layout is fixed at boot; no rotate-device handling.
- Hints are not device-aware (B40, B42; "E" prompts in places).
- No fullscreen button, no WebGL context-loss message (both matter on Chromebooks and projectors).
- No reduce-motion/reduce-flashing setting, no hit-stop toggle, no UI scale; several 11–12 px texts at 35–45 % opacity (≈3–3.5:1 contrast, below WCAG AA).
- No key rebinding; the controls reference is hand-written and has drifted (B41).
- Low looks noticeably different from Medium (no grade, vignette, night tint or anti-aliasing), so Chromebooks miss the 24 Nov look.
- Several 3 Hz violations remain (B02, B03, B13), and some effects sit just under the limit (boss vulnerable tint ~2.55 Hz, aura ~2.86 Hz, star sprite twinkle ~2.7 Hz).

### 11.5 Online and safety

- Rounds depend on one browser tab with no failover (B01, B05, B32).
- No moderation for a school audience: no word filter, mute, block, report or kick; public rooms open to anyone.
- Trust model: victims judge hits, senders judge positions, identities can be spoofed (B08).
- No TURN server; one relay-only player makes everyone broadcast relay packets, multiplying Supabase message usage (a full relay room ≈112 deliveries/s ≈ 400k/hour).
- Every page load (even single-player) opens a Supabase Realtime socket on the same project as the whole site.
- No gamepad access to online features.

### 11.6 Testing and process

- No automated tests, no CI for the game; the earlier harnesses were lost because they were never committed.
- The last two content passes were merged and deployed without review.
- Manual, undocumented deploy; the Vercel link was lost; the newest local build is not deployed.
- Asset licences partly unrecorded (hero).
- The arcade page that hosts the Starfall banner (`app/games/page.tsx`) contains a `/proxy` route, `about:blank` popups, commercial NES ROM titles and unpinned CDN scripts (`cdn.emulatorjs.org`, `unpkg.com/@ruffle-rs/ruffle`): a risk if shown at school. Link audiences straight to the standalone site.

---

## 12. Recommended next steps

A prioritised roadmap. Each item lists scope, files, risks and how to verify. Phases 0–1 should come before any new feature work.

### Phase 0 — Safety and housekeeping (small, do first)

| # | Item | Scope and files | Risks | How to verify |
|---|---|---|---|---|
| 0.1 | **Fix every flash above 3 Hz** (B02, B03, B13) | Add one shared helper (for example `safePulse(t, hz ≤ 2.5)`) and use it in `player/Character.ts:286` (replace the visibility strobe with a ≤3 Hz soft pulse or a rim/emissive tint), `worlds/bosses/hazards.ts:111` (per-warning local time, fixed ≤2 Hz, fill changes brightness only), `gameplay/enemies/mobs.ts:567`. Review the near-limit effects too: ScriptedBoss vulnerable tint and aura, star sprite twinkle (`fx/gpu.ts:185`), star-blaster hit flashes | Hurt feedback must stay readable; telegraphs must still read as "danger" | Record a 60 s boss fight and a hit sequence at 60 fps; count luminance cycles per second in the video; check nothing exceeds 3 Hz |
| 0.2 | **Re-link Vercel and script the deploy** | `vercel link --project starfall-isle`; add a `starfall:deploy` script that builds, copies `vercel.json` into `dist` and runs `vercel deploy --prebuilt` or `--prod`; document it in the repo | Linking needs the owner's Vercel account | `curl https://starfall-isle.vercel.app/version.json` shows the new build id |
| 0.3 | **Recreate tests as committed scripts** | `tools/starfall/test/`: a Playwright boot→title→New Game→travel→quit smoke test using `__starfall.dev.advance`; a two-page test that joins a private room and runs each arena mode on two maps, including a host disconnect and hidden tab | Headless WebGL is software-rendered and slow | Tests run green locally before each deploy |
| 0.4 | **Gate the dev handle** (B46) | `StarfallGame.tsx:78`: expose `window.__starfall` only in development or with `?dev=1` (tests can pass the flag) | Tests depend on it | Console check on the production build |
| 0.5 | **Record licences and fix stale docs** | Hero licence in `tools/starfall/MODELS.md`; `textures.ts:5-8`; delete `stage.ts` `buildStage`/`floorMaterial`; fix `defs.ts:94-98, 339`, `Weapons.ts:9`, loading tip "Press 1 to 6", dead CSS (B31, B47) | None | Lint, build |

### Phase 1 — Fix-first bugs

| # | Item | Scope and files | Risks | How to verify |
|---|---|---|---|---|
| 1.1 | **Make rounds robust** (B01, B05, B32, B06) | `net/modes/Modes.ts`: keep round state through short disconnects (reset only after leaving or ~10 s offline); host broadcasts `idle` once on end; non-hosts end or re-elect after ~5 s of host silence; exclude `away`/silent peers from election and `entrants()`; elect on locally measured `peer.knownAt`; hide Start buttons on the title screen (`ui/OnlinePanel.tsx:383`, `ui/ModesPanel.tsx`) | Election changes can cause split-brain; needs two-client tests | Two-page test: kill the host's socket for 3 s, hide the host tab, skew one clock |
| 1.2 | **Gate build mode** (B04, B17) | `build/Building.ts`: disable while `net.modes.active`, `worlds.fighting`, travelling or in cutscenes; no-build radii around portals, checkpoints, shards, Beacon and arenas; rate-limit incoming `net:blocks`; store block colliders in a `cellKey` hash for O(1) removal (`collision.ts`) | Players may lose blocks placed in now-forbidden spots: decide whether to keep them | Try building in each mode and in a boss arena; time leaving a room with 48k remote blocks |
| 1.3 | **Short-screen menus and touch layout** (B09, B10, B40, B42) | `ui/TitleScreen.tsx`, `ui/PauseMenu.tsx`: `overflow-y-auto` plus a `max-height: 480px` compact mode; `ui/Hud.tsx` build bar wraps below ~940 px; device-aware hints from `ctx.input.device` | Layout regressions on desktop | Chrome device emulation at 844×390, 768×1024; then a real phone |
| 1.4 | **Auto resolution aware of refresh rate** (B11) | `engine/Game.ts:1091-1116`: estimate the rAF cap from the median frame interval; never lower resolution when the browser caps frame rate; after the 0.55 floor, step the preset down with hysteresis | Oscillation between presets | Throttle to 30 fps in devtools; resolution must stay at 1 |
| 1.5 | **Beacon state from the save** (B12, B50) | Add `Ambience.extinguishBeacon()`; drive both the hum and `zones.igniteBeacon()` from `save.completed` on New Game/Continue | Cutscene timing of the ignite | Complete → title → New Game (dark, silent); Continue a completed save (lit, humming) |
| 1.6 | **Unify hit protection** (B24, B25, B26) | Tag each `WeaponHit` with a swing id in `Weapons.ts`/`StarShots.ts`; each target ignores repeat ids (`Enemies.hit`, `Mob.takeHit`, `Boss.takeHit`) instead of time-based invulnerability | Rebalances boss fights (less damage from slams/comets) | Unit-style check with `dev.spawn` + `dev.damage`; time-to-kill per weapon before/after |
| 1.7 | **Fall-knockout credit and Gun Game rules** (B07, B33) | `modes/health.ts`, `modes/rules.ts`: credit using a short host-side position history or the launch moment; check the weapon in the last-rung win; consider removing fists until the last rung | Balance changes | Two-client test on Sky Isles |
| 1.8 | **Save robustness** (B14) | Flush in `Game.dispose()` and on `pagehide` in any phase; `build.flush()` in `Building.dispose()`; validate all `SaveGame`/`Settings` fields; add a migration table | None significant | Collect a spark, press browser Back within 5 s, return: spark kept |
| 1.9 | **Remaining low bugs** | B15 (route gamepad/F through "finish line first"), B16 (Creative victory count), B19 (reset root scale before ragdoll start), B20 (sort ragdoll colliders by distance), B21 (cross-fade carry poses ~0.15 s), B22 (build the rig before adding the GLB), B27 (single interact target), B28 (no drops on drowning), B29 (fold the 5 point lights into the pool), B30 (gate the stand-in swap on phase), B34, B35, B37 (pause shows an opaque blindfold), B38, B39 (accept 3–12 character codes), B41 (generate the controls panel from `KEYMAP`), B43, B44, B45, B48, B49, B51 (roll/slide/wall-run sounds and dust), B52 (per-source gate keys) | Small, independent | Each has a one-line reproduction in Section 10.1 |
| 1.10 | **Supabase status table** (B36) | Add `starfall_status` to a migration (id 1, a maintenance flag, realtime publication) or remove the feature; check the live project | Touches the shared site database | Toggle the row; all open clients show the overlay |

### Phase 2 — The owner's pending requests

| # | Item | Scope and files | Risks | How to verify |
|---|---|---|---|---|
| 2.1 | **Rebuild maps in online play** (latest request) | Follow the design in Section 9.2(a). Order: player-list map column and Join button (`ui/netStore.ts`, `ui/OnlineHud.tsx`, `ui/OnlineShared.tsx`); party message and Travel-together call with stay/ask/join (`net/modes/Modes.ts`, `net/RemotePeer.ts`); `spots.ts` arrival spreading; `ui/MapPicker.tsx` + `ui/MapEmblems.tsx`; per-map mode geometry (`net/modes/defs.ts`, `markers.ts`, `rules.ts`) so all 8 modes run on all 7 maps; in-game travel prompt | Large; network contracts (append-only codes); needs Phase 1.1 first | Two-page tests for every mode on at least the island and two portal maps; a late joiner receives the invite |
| 2.2 | **School safety for online** | Word filter for names and chat; host kick and per-player mute; a "classroom" option (private rooms only, chat off); warn about relay lag before pvp modes | Filters can over-block; kick needs B08 mitigation to be meaningful | Manual tests with two pages |
| 2.3 | **Performance work** | Profile on a real Chromebook first. Then: quality-aware animator/ragdoll/remote avatars; cheaper `groundAt` (height-only path); per-preset Factory mob cap; frustum-cull near vegetation with a separate shadow list; hide sea/sky on portal maps; KTX2 textures and smaller terrain textures on Low; cheap grade + FXAA on Low; asset URLs versioned with the build id (B18) | Visual regressions | Frame-time captures on Low/Medium on a Chromebook, before and after |
| 2.4 | **Combat feel and VFX** | Ribbon slash meshes driven by clip time; trauma-based camera shake; directional hit flashes; per-surface impacts; stronger hit-stop on finishers; hit-stop and reduce-flashing toggles | Must stay within 3 Hz | Video check as in 0.1 |
| 2.5 | **Audio overhaul remainder** | Per-map ambience presets and arrival stingers (keyed on `ctx.worlds.current`), per-map music variations, audio quality tier for Low (shorter reverb, fewer pad voices), optional HRTF on High/Ultra, music lookahead ~0.2 s | CPU on Chromebooks | Listen on each map; CPU profile with audio on/off |
| 2.6 | **GUI and menu redesign** | Main menu, settings, pause, an inventory screen (weapons, shards, sparks, bosses), HUD, notifications, transitions, responsive layouts; add fullscreen, UI scale, key rebinding, reduce motion, reset progress; WebGL context-loss banner | Must keep "every button works"; regressions in menu navigation | Keyboard, mouse, gamepad and touch walkthrough of every screen |
| 2.7 | **Loading screen polish** | Timeouts and Retry for texture/hero loads with placeholder fallback; per-asset detail; update tips | None | Throttle network in devtools; block one texture |
| 2.8 | **Co-op boss fights / Boss Raid** | Host-authoritative bosses using `ScriptedBoss.snapshot()`, the seeded RNG and `BOSS_IDS`; replicate boss HP and phase; shared rewards | Large; depends on 1.1 and 2.1 | Two-client fight on each map |
| 2.9 | **3D model overhaul and village rework** | Rebuild `zones/detail.ts` and `zones/props.ts` (Section 9.2(b)); then windmill, well, wreck, ruins, Beacon, bushes, rocks, hero gear | Draw calls and triangle budget on Low; anchors in `world/level.ts` must not move | Visual review on Low and High; frame time unchanged |
| 2.10 | **Bigger island** | First introduce a central `WORLD` config that derives every size constant (Section 11.1), then add regions, landmarks, secrets, map and compass updates; raise the 64-chunk visibility mask | Very large; touches world, veg, fx, net limits and saved anchors | Every existing landmark, shard and sign still reachable; map image correct |
| 2.11 | **Game design gaps** | Rewards for the four later bosses (Star Blaster and Comet Launcher chests), post-game recognition, swimming instead of instant drowning, keyboard walk toggle, fist spin chip damage on bosses or an intro hint, 1–2 NPCs using `showDialog` with shard hints | Balance | Playtest with students |
| 2.12 | **Final quality control** | Every map, boss, mode and menu button on keyboard, gamepad, touch; Low on a Chromebook; two to eight clients online | — | A written checklist committed to the repo |

---

## 13. Glossary

| Term | Meaning |
|---|---|
| **Starfall Isle** | The game; also the name of the main island |
| **Beacon** | The lighthouse-like tower at Beacon Summit. Placing all seven shards on its altar plays the finale and wins the game |
| **Star shard / shard** | One of seven collectibles (Tideglass, Windcaller, Sporelight, Skystone, Veilwater, Mirror, Driftwood). `TOTAL_SHARDS = 7` |
| **Spark** | Small golden gems along trails; counted on the victory screen only |
| **Heart** | Player health unit (max 5); also a pickup that heals 2 (island) or 1 (enemy drop) |
| **Gloomling** | The island's jelly-like enemies (16, 3 big), hop-based AI; defeats are permanent |
| **Enemy Factory / Factory** | Data-driven spawner (`gameplay/enemies/Factory.ts`) for six mob types, a sentry turret and four scripted bosses, plus shared projectile/beam/hazard pools ("Block A") |
| **Mob** | A Factory enemy: Rusher, Shield-Bearer, Bomber, Sniper, Healer, Turret-Spawner (plus Sentry Turret) |
| **Boss** | Gloom King, Frost Golem (hand-written), Iron Titan, Vortex Weaver, Plasma Overlord, Void Stalker (scripted Factory bosses) |
| **ScriptedBoss** | Base class for the four Factory bosses; seeded attack cycles; has an unused `snapshot()` for co-op |
| **Portal map / map** | One of six separate levels (rift, frost, volcanic, sky, neon, glitch) reached through an arch; built on arrival, disposed on leave, ~2,400 m from the island ("Block B") |
| **Arch / portal** | Stone gateway on the island (and an exit arch on each map). Sealed arches show the unlock rule |
| **Map Manager / Worlds** | `engine/worlds/Worlds.ts`: arches, travel, map build/dispose, checkpoints, boss trigger, arena mode |
| **Arena mode** | Worlds lending a portal map to an online round (`worlds.setArena`) with guards and boss removed |
| **Travel menu** | Pause › Travel: fast travel to the island or any unlocked map |
| **Checkpoint / lantern** | 8 lantern posts on the island (save, full heal, respawn); rune stones on maps |
| **Zone** | One of eight named areas of the island (Sunset Beach, Meadow Village, Whispering Wood, Sky Ruins, Mirror Lake, Silver Falls, Beacon Summit, Wreck Cove) |
| **Landmark contract** | `engine/world/level.ts`: fixed positions of spawn, shards, checkpoints, enemies, signs, stands, trails and hearts that many systems rely on |
| **`PLAY_RADIUS` / `WORLD_HALF`** | Island play radius 168 m / world half-size 200 m |
| **`killY`** | Height below which the player dies (island: sea level − 25; maps: 26–41 m below the centre) |
| **Ctx** | The shared context object passed to every system (`engine/types.ts:24-62`) |
| **System** | Any engine module with `init()`, `update(dt)`, `dispose()` |
| **GameApi** | Methods systems may call on the Game (collectShard, playerDied, timeWarp, …) |
| **Event bus** | Typed synchronous pub/sub (`engine/events.ts`) linking gameplay to UI, audio and effects |
| **HudStore / UiStore / NetStore** | Small external stores that React reads with `useSyncExternalStore` |
| **Phase** | Game state: loading, title, playing, paused, cutscene, dialog, victory |
| **Quality tier / preset** | LOW, MEDIUM, HIGH, ULTRA graphics profiles (`engine/settings.ts:63-80`) |
| **Auto resolution / dynScale** | Dynamic render scale 0.55–1 driven by measured frame rate |
| **Safe level / GPU-safe ladder** | PostFX fallback (MSAA → bloom → whole chain) after black frames, stored per GPU |
| **Air patch** | Global three.js shader-chunk patch for height fog, sun/moon glow and rim light (`world/env/air.ts`) |
| **Local lights** | Pooled point lights attached to lantern glows (`world/env/localLights.ts`) |
| **EVENING ladder** | Atmosphere presets indexed by shards found (dusk → night) |
| **ZoneKit / kit** | Helper that merges static props into one mesh per material and registers colliders and glow anchors |
| **HeatField / NeonLights** | Fake lighting via shader uniforms on Volcanic and Neon |
| **Hit-stop / timeWarp** | Brief slow-down of game time on hits and big moments (`Game.timeWarp`) |
| **Ragdoll** | 20-particle Verlet physics body for flops, hard landings and deaths |
| **Animator / Pose / Rig** | Procedural animation system; a Pose is a set of joint offsets; Rig writes it to bones with leg IK |
| **LookDirector** | Picks where the hero's head looks |
| **BodyMotion** | Spring-based body language for mobs and bosses (animation pass) |
| **MOVE / tuning** | Movement constants in `player/control/tuning.ts`, shared with network prediction |
| **HOTBAR** | Weapon slot order (fists, sword, hammer, bow, Starblade, Frost Hammer, Star Blaster, Comet Launcher); append-only contract |
| **`BOSS_IDS`, `MAP_CODES`** | Append-only lists used by saves, cutscenes and the network |
| **Creative** | Sandbox mode: separate save, everything unlocked, no damage, flight, block building, enemy spawner |
| **Build mode / blocks** | Placing 1 m blocks (11 types, 3,000 limit) in story or Creative; replicated online |
| **Room** | An online session of up to 8 players on Supabase channel `starfall:room:<code>`; public (`sunset`, `meadow`, `summit`, `cove`) or private (5-letter code) |
| **Relay** | Supabase broadcast fallback for movement when no WebRTC link exists (2–4 Hz) |
| **Host** | The settled player with the lowest id; runs the referee for game-mode rounds |
| **Referee** | Host-side round logic (`net/modes/rules.ts`) |
| **Round health** | 100-HP health used in Juggernaut and Gun Game |
| **Party modes** | Infection, Juggernaut Chaos, Gun Game (arena modes); the older modes are Tag, Knockout, Race, King of the Hill, Hide and Seek |
| **Party travel / Travel together** | The lost "maps in online" feature (Section 9.2(a)) |
| **ServiceWatch** | Maintenance-mode and new-version watcher (`engine/net/service.ts`) |
| **Standalone build** | The Vite build in `apps/starfall-web`, deployed to Vercel |
| **Build id** | Per-build identifier in `/version.json` (live `mwuvhhgh`; every rebuild stamps a new id, so a local `dist` shows a different id even from the same code) |
| **3 Hz rule** | Owner's photosensitivity requirement: nothing may flash faster than 3 times per second |
| **Block A / Block B** | Owner's names for the Enemy Factory wave and the four arena maps + Map Manager wave |
