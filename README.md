<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark.svg">
    <img alt="SMASH.RM — 3D WebGL2 smashroom game inspired by git.gp" src="assets/banner-light.svg" width="100%">
  </picture>
</p>

<p align="center">
  <img alt="Babylon.js WebGL2 engine" src="https://img.shields.io/badge/engine-Babylon.js%20%C2%B7%20WebGL2-d2ff47?style=flat-square&labelColor=092922">
  <img alt="Single HTML bundle with zero CDNs" src="https://img.shields.io/badge/bundle-single%20HTML%20%C2%B7%200%20CDNs-fcfcf9?style=flat-square&labelColor=092922">
  <img alt="5 rooms and 37 prop types" src="https://img.shields.io/badge/rooms-5%20rooms%20%C2%B7%2037%20props-f33919?style=flat-square&labelColor=092922">
  <a href="LICENSE"><img alt="MIT license" src="https://img.shields.io/badge/license-MIT-d2ff47?style=flat-square&labelColor=092922"></a>
</p>

<p align="center">
  <b>English</b> · <a href="README.es.md">Español</a>
</p>

<p align="center">
  Created and developed by <strong>@wincrack07</strong> · <a href="LICENSE">MIT License</a> · <a href="https://smashroom.dev/">Play</a>
</p>

<p align="center">
  <b>Your stress builds the room. Break glass desks, ultrawide monitors, bottle pyramids and CO₂ tanks in 3D — zero CDNs, one HTML file.</b>
</p>

```bash
git clone https://github.com/wincrack07/smash-rm.git
cd smash-rm && npm ci && npm run build
```

Open **`dist/index.html`** for offline solo play. To play with friends, visit [smashroom.dev](https://smashroom.dev/) or run the local server described below.

## Play online

1. Choose a room and round type. Select **Create room**, pick **Versus** or **Co-op**, enter a nickname and choose your character.
2. Share the invite link or six-character code. Up to six players can join, even mid-round. **Join with code** accepts the code or the link. Opening the link directly takes you to character selection.
3. Switch characters in the lobby before the host starts. Volt, Glitch, Blaze, Luna, Echo and Rivet all have the same abilities. Press `V` for third person.
4. The host starts the game. If they leave, another player becomes host. The room stays live while you use the menu, photo mode or map.

In **Versus**, everyone starts with 100 HP. Score KOs with melee weapons, steel balls, thrown props and explosions. Respawn after 2.1 seconds with a 1.4-second shield that drops when you attack. Free ends at 5 KOs. In 60s or 100%, the most KOs wins when time runs out or all props are destroyed. Destruction value breaks ties. **Co-op** combines your destruction scores and disables friendly fire.

![Six multiplayer characters](assets/operators.webp)

> Editorial UI, Day / Neon Night duality, Photo Mode (`F`), and overhead Map Mode (`M`) take direct inspiration from [git.gp](https://www.git.gp/) — reimagined as a tactile 3D demolition lab with chain-reaction physics and instanced shards.

---

## ✦ See it

![SMASH.RM active gameplay in Daylight mode inside the Corporate Office room](assets/screen-day.png)

<p align="center"><sub>Daylight Bay 01 — dual ultrawide monitors showing live error screens, glass partitions, skyline windows, and the aluminum <code>||| SMASH.RM |||</code> bat framed cleanly in first-person.</sub></p>

<table>
<tr>
<td width="50%"><img src="assets/screen-landing.png" alt="SMASH.RM editorial landing screen on warm paper with slanted SVG wordmark and room/mode chips"></td>
<td width="50%"><img src="assets/screen-night.png" alt="SMASH.RM Neon Night mode with cyan floor strips, glowing skyline, and forged sledgehammer"></td>
</tr>
<tr>
<td><sub><b>Editorial landing.</b> Warm paper sheet, slanted fractured-tile wordmark, stress seed input, 5 room presets, and 3 game modes.</sub></td>
<td><sub><b>Neon Night mode (<code>N</code>).</b> Reflective wet-concrete floor, cyan LED perimeter rails, window reflections, and the forged sledgehammer.</sub></td>
</tr>
<tr>
<td width="50%"><img src="assets/screen-photo.png" alt="SMASH.RM frozen Photo Mode orbiting the red-helmeted operator with curved lime stripe"></td>
<td width="50%"><img src="assets/screen-map.png" alt="SMASH.RM overhead Room Map with ceiling hidden and clean concrete bay stencil"></td>
</tr>
<tr>
<td><sub><b>Photo Mode (<code>F</code>).</b> Freezes physics and flying debris in mid-air with orbit controls, 4 instant camera presets, and one-click PNG export.</sub></td>
<td><sub><b>Room Map (<code>M</code>).</b> Hides the ceiling for an overhead inspection view with hover tooltips, intact counts, and landmark presets.</sub></td>
</tr>
</table>

---

## ✦ What it does

SMASH.RM is a self-contained browser smashroom built for crisp game feel, high frame rates, and editorial polish.

|   |   |
|---|---|
| **5 rooms** | *Boring Dev Office*, *Corporate Office*, *Glass Bar*, *Arcade Lounge*, and *Chaos Vault* — deterministically seeded by any stress label you type (`#MONDAY`, `#DEPLOY`). |
| **37 types of 3D props** | Composite meshes (never plain boxes): dual ultrawide & CRT monitors that swap to cracked screens on impact, RGB PC towers, printers that burst fluttering pages, mechanical keyboards that scatter keycaps, `LatheGeometry` bottles & vases, glass walls, arcades, guitars, water coolers, hanging lamps, and explosive CO₂ canisters. |
| **Chain-reaction physics** | Shatter a glass table or shelf to drop everything resting on it; smash red CO₂ canisters to trigger a hissing fuse and a radial blast wave that wipes the cluster. |
| **Instanced debris pools** | Persistent `InstancedMesh` pools for glass shards, wood splinters, ceramic chunks, tech bits, aerodynamic fluttering paper, additive sparks, dust puffs, and floor scorch/water decals. |
| **Day & Neon Night (`N`)** | Instant swap between daylight and dusk with cyan rails, a glowing skyline, reflective surfaces and dynamic shadows in Auto and High. |
| **Photo Mode (`F`)** | Freeze the scene mid-explosion, orbit freely around the red-helmeted operator, jump across *Action / Front / Detail / Wide* presets, and save a PNG straight from WebGL. |
| **Room Map (`M`)** | Strips the ceiling for a top-down tactical view showing every remaining intact prop, material, value, and damage state on hover. |
| **Procedural Web Audio** | Zero external MP3s — synthesized material foley for glass cascades, ceramic snaps, electrical zaps, metallic clangs, CO₂ hiss, explosions, and a combo-reactive industrial pulse. |
| **Single-file bundle** | The game includes the engine, fonts, assets and full MIT license. You can play solo offline. The GitHub button opens the repository in another tab. |

---

## ✦ How destruction flows

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#fcfcf9','primaryTextColor':'#092922','primaryBorderColor':'#092922','lineColor':'#4b615b','edgeLabelBackground':'#fcfcf9','fontFamily':'ui-sans-serif, system-ui, sans-serif','fontSize':'15px'}}}%%
flowchart TB
  subgraph setup [" "]
    direction LR
    A([1 · Seed + Room<br/>PRNG layout · 5 rooms]) --> B([2 · Equip & Aim<br/>1–4 weapons · hybrid raycast]) --> C{{3 · Charge or Throw<br/>lime ring = crit · R-click ball}}
  end
  subgraph chaos [" "]
    direction LR
    D([4 · Physics Impact<br/>cracks · support collapse · CO₂ blast]) --> E([5 · Instanced Shards<br/>glass · paper · sparks · decals]) --> F([6 · Juice & Score<br/>Web Audio foley · flashes · Fury ×2])
    E -. F / M .-> G([Photo Mode · Room Map<br/>freeze · orbit · PNG])
  end
  setup --> chaos

  classDef base fill:#fcfcf9,stroke:#092922,stroke-width:2px,color:#092922;
  classDef lead fill:#d2ff47,stroke:#092922,stroke-width:2px,color:#092922;
  classDef accent fill:#dff4ee,stroke:#092922,stroke-width:2px,color:#092922;
  class A,B,D,E,F base;
  class C lead;
  class G accent;
  style setup fill:none,stroke:none;
  style chaos fill:none,stroke:none;
```

---

## ✦ Rooms, arsenal & modes

### Rooms

| Room | Vibe & signature setpieces |
|---|---|
| **Boring Dev Office** | Workstations, monitors, a POS kiosk, skyline views and five coworkers you can name. |
| **Corporate Office** | Executive glass desk, dual ultrawide monitors (`HTTP 500` / `-98.4%`), cubicles with glass partitions, printers, water cooler, and wall KPI posters labeled with your seed. |
| **Glass Bar** | Central pyramid of glass bottles on tempered glass, three loaded industrial shelves, porcelain vases, plate stacks, wine crates, and twin CO₂ canisters. |
| **Arcade Lounge** | Three lit `SMASH GP` arcade cabinets, stacked retro CRT TVs, acoustic guitars, RGB PC towers, glass dividers, and overhead caged lamps. |
| **Chaos Vault** | High-density mashup of every hero prop framed around 3 strategic red CO₂ canisters built for massive single-hit chain reactions. |

### Arsenal

| Key | Weapon | Specialty |
|---|---|---|
| `1` | **Bat** | Wide horizontal arc with crisp knockback (`||| SMASH.RM |||`). |
| `2` | **Sledgehammer** | Heavy forged head with a `2.1m` radial shockwave and a camera kick. |
| `3` | **Crowbar** | Fast strikes with `1.8×` critical bonus against glass and electronics. |
| `4` | **Steel Ball** | Ranged launcher with a dotted parabolic arc preview while charging. |

### Modes

- **Free** — No clock; drop extra supply crates anytime with `G`.
- **60s** — One-minute demolition sprint; max out `$` destroyed and Fury ×2 streaks.
- **100%** — Timed full-room clear until every last prop hits the floor.

---

## ✦ Controls

| Action | Input |
|---|---|
| Move / Sprint | `W` `A` `S` `D` or `↑` `↓` + `Shift` |
| Swing / Charge critical | `Left Click` or `Space` (hold until ring turns lime) |
| Pick up prop / Throw steel ball | `Right Click` or `T` |
| Look and aim | Move the mouse with the reticle centered. `←` and `→` also turn the camera. |
| Switch weapon | Mouse wheel or `1` `2` `3` `4` |
| Activate Fury ×2 (at 100%) | `E` |
| Photo Mode / Room Map / Neon Night | `F` / `M` / `N` |
| Camera view (1st / 3rd / Wide) | `V` |
| Drop supply crate *(Free mode)* / Restart / Pause | `G` / `R` / `Esc` or `P` |

On desktop, the game captures the mouse when you enter a match. If your browser needs a click, the first click only activates the camera. **Esc** releases the cursor and opens the menu. **Resume** captures it again. Online rounds continue with the menu open. Choose 25% to 250% under **Settings → Mouse sensitivity**. If your browser blocks capture, drag to look or press `L` to retry.

Touch devices automatically get translucent glass action pads (`SMASH` / `THROW` / `FURY`). Settings persist in `localStorage` and include **ES / EN language switching**, audio/music toggles, reduced motion, and graphics presets (`Auto` / `High` / `Low`).

---

## ✦ Architecture & build

```text
smash-rm/
├── assets/                 # Light/dark SVG banners & verified screenshots
├── dist/index.html         # Ready-to-play single-file offline build
├── scripts/build.mjs       # esbuild IIFE bundler + base64 @fontsource inliner
├── worker/                 # WebSockets, room state and combat
├── tests/                  # Physics and game rules
└── src/
    ├── multiplayer/        # Connection, avatars, lobby and leaderboard
    ├── characters/         # Coworkers and playable characters
    ├── engine/             # Babylon.js rendering, day/night lighting and materials
    ├── props/              # 37 multi-part 3D prop archetypes & crack damage states
    ├── rooms/              # Seeded PRNG layouts for all 5 rooms + supply crate drops
    ├── physics/            # InstancedMesh debris pools & vertical/blast chain reactions
    ├── weapons/            # 4 viewmodel/3rd-person weapons, slash trail & operator rig
    ├── audio/              # Procedural Web Audio API foley & combo-reactive pulse
    ├── ui/                 # 2D HUD canvas overlay (chronometer, reticle, Fury meter)
    ├── utils/              # Deterministic PRNG & bilingual ES/EN copy
    ├── styles.css          # Editorial paper & dark-teal glass design system
    ├── template.html       # Landing, HUD, Photo Mode, Room Map & modal shells
    └── main.js             # Game loop, hybrid aiming, state & localStorage records
```

```bash
npm ci
npm run build   # outputs dist/index.html and checks that all assets are bundled
```

### Desktop performance

Babylon.js ThinEngine renders the WebGL2 scene, shadows and first-person weapon. Three.js provides model geometry, transforms and math shared by the client and server.

In **Settings → Graphics**, **Auto** starts at native resolution at 1080p. Under sustained load it adjusts object lighting and keeps at least 88% of the initial resolution on each axis. The reticle and scoreboard render independently. **High** uses softer shadows and a higher pixel budget. **Low** reduces particle counts and disables shadows for slower devices.

Open [smashroom.dev/?fps=1](https://smashroom.dev/?fps=1) to show FPS next to the object counter. The multiplayer indicator in milliseconds measures round-trip latency to the room.

### Local server and tests

Use Node.js 22. After building, run `npm run dev` and open the local URL in two tabs. Rebuild after editing the client. A Cloudflare Durable Object for each code handles physics, damage, timing and scoring. Empty rooms expire after 90 seconds.

```bash
npm test
# With the local Worker running in another terminal
npm run test:rooms -- http://127.0.0.1:8787
npx playwright install --with-deps chromium
npm run test:desktop
npm run test:browser -- http://127.0.0.1:8787
npm run test:browser -- http://127.0.0.1:8787 auto
```

After building and installing Chromium, `npm run benchmark` measures an offline office run with a hammer strike, walking, and turns. It also accepts another build and graphics preset, for example `npm run benchmark -- dist/index.html low`. The default renderer is SwiftShader. Set `SMASH_NATIVE_GL=1` to let Chromium choose the graphics device. Compare builds in the same environment.

After editing the models, run `npm run render:operators` to refresh the portraits before building. GitHub Actions runs the game rules tests, builds and deploys `main` using the Cloudflare CLI.

<p align="center"><sub>MIT License · Built with Babylon.js, Three.js, esbuild, and @fontsource · Inspired by <a href="https://www.git.gp/">git.gp</a></sub></p>
