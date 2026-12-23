# Boundless Blue

Live: https://ethanpil.github.io/boundless-blue/

An endless, procedurally generated underwater journey that runs in the browser. The camera keeps gliding forward through a world that never repeats, past coral reefs, kelp forests, cenote caves, shipwrecks, sunken cities, hydrothermal vents, polar ice and more. Sea life comes and goes along the way. It's meant to be left running for hours.

Built with [three.js](https://threejs.org/). The world is generated in code. Many animals, corals and wreck pieces are CC0 3D models and museum scans (`models/`), and rock, sand, coral, steel and wood surfaces use small CC0 texture scans (`textures/`). They are listed in [docs/SOURCES.md](docs/SOURCES.md).

## Run it

Serve the folder with any static file server and open it in a browser. For example:

```bash
python tools/serve.py 8000
```

Then open http://localhost:8000. (`tools/serve.py` disables caching so edited modules always reload; it also serves the modules in `src/` in place of the built files. Any static server runs the built version.)

## Build

The live page runs the bundles in `dist/`. After changing `src/`, `index.html` or `sw.js`:

```bash
cd tools && npm ci && npm run build
```

Commit the result. A workflow rebuilds it after a push to `main` if it was forgotten.

## Controls

The page opens on a **start screen** with a picture of every zone, search by zone or animal, moods and favourites. If you choose nothing for 20 seconds it dives to a random zone. During a dive you can follow an animal, stay in place, go back to where a jump left from, or pick the next zone. The craft steers itself. The site can be installed as an app, and visited dives work offline.

Tap or click an animal or a named object to **identify** it: a card at the tap point gives its name, a fact and its distance. Tap or click open water or bare seabed to open the **controls**: a single bar with the current zone, what comes next, and labelled buttons for pause, next zone, zones, time, weather, sound, fullscreen and More (lamps, speed, camera, tap to identify, captions, names, alerts, wake lock, quality, share link). The **zone picker** shows a picture of every zone (`thumbs/`, made by `tools/thumbs.cjs`). It hides itself when idle. For the full **instrument cockpit** (depth gauge, compass, sonar, clock, environment readouts, dive log), turn on More > Instruments or press `G`; the choice is remembered. Everything works by touch or mouse; the keyboard shortcuts remain. With More > Tap to identify off (or `D`), every tap opens the controls. New-species alerts can be switched off under More.

Drag the view with the mouse or one finger to **look around** (up to 150° either way) while the craft keeps to its route; a few seconds after you let go the view drifts back to the camera's own gaze. Double-tap or double-click to look ahead again. More → Drag to look: On / Hold / Off. Tap a name card to dismiss it at once.

Ambient sound (generated in the browser, no audio files) is off at every start; turn it on with the Sound button or `A`.

The screen is kept awake while the dive is visible (where the browser supports it; `wake=0` turns this off).

The share link reproduces the world (seed and the zone you are in) without your own settings such as quality, frame cap, wake lock or a locked time and weather.

| Key | Action |
| --- | --- |
| `M` / `Tab` | open the controls (`M` again: instruments; `Esc` closes) |
| `G` | instrument cockpit on / off |
| `H` | toggle zone captions |
| `I` | show names of creatures and objects on screen (with a fun fact for whatever the camera is watching) |
| `T` | skip ahead in time of day |
| `W` | change the weather |
| `F` | fullscreen |
| `S` | stats (fps, draw calls, triangles, biome weights) |
| `Space` | pause |
| `←` / `→` | slower / faster |
| `N` | jump to the next zone |
| `C` | take a photo |
| `L` | camera lamps: auto / on / off |
| `D` | tap to identify on / off (on by default; off: every tap opens the controls) |
| `A` | ambient sound on / off |

## URL parameters

| Param | Meaning |
| --- | --- |
| `seed=<int>` | fixed world seed (default: random each load) |
| `biome=<key>` | starting zone: `reef softcoral wall kelp seagrass mangrove sandflat pelagic cave wreck ruins vents deepplain tidepool abyss polar seamount sargassum champagne jellylake sunkenforest anemone bluehole otterkelp whaleshark biobay iceedge hadal lostcity coldcoral whalefall blackwater brinepool galapagos rockyreef ctpass sardinerun rigreef squidrun bluechase dolphinbay mobulas parrotreef butterflylagoon pups grouperpass` (default: random) |
| `time=<phase>` | starting time of day: `dawn morning day afternoon dusk night` (default: random) |
| `weather=<kind>` | lock the weather: `clear crystal overcast rain plankton surge` |
| `day=<minutes>` | length of a full day/night cycle (default 60) |
| `tour=<id>` | start a hands-off tour: `giants night colours playful lost descent` |
| `fps=<n>` | frame-rate cap (default 60, or the screen's own rate with "Fast screens" on, as on ultra; `0` = uncapped) |
| `shadows=0` | no shadows |
| `speed=<m/s>` | cruise speed (default 3.2) |
| `quality=low\|medium\|high\|ultra` | force a quality tier (default: chosen from the GPU, then adjusted at runtime) |
| `wake=0` | let the screen dim and sleep as usual |
| `surprise=<kind>` | trigger a rare encounter soon after load: `divers sub rov glider kaiju` |
| `event=<kind>` | trigger a rare wildlife event, signature moment, macro moment or reaction at the first chance: `sperm hammerheads devilrays octopus bayhunt curtain lampsoff jellyarc cathedral bubblenet sharkwall mantaloop thresher macro macro-nudi macro-mantis macro-seahorse worms sealion escort sardineball gannets brydes sailhunt flyingfish marlin tunaboil cormorants sealions squidcharge spinleap helix bubblering race mobleaps tornado somersault mobriver crunch headbutt tangswarm cloud sharkpass breath tumble starfish nosey parade rush sharkfile carpet` (each needs a fitting zone, e.g. `biome=reef&event=worms`, `biome=pelagic&event=escort`, `biome=sardinerun&event=brydes`) |
| `ruinstyle=<style>` | force a sunken-city style: `greco egypt maya khmer minoan pagoda atlantis` |
| `captions=0` | hide zone captions |
| `start=<metres>` | start further along the path |
| `worker=0` | build the world on the main thread instead of in Web Workers (for A/B tests and debugging) |
| `grade=<0-2>` | strength of the colour lift on animals in sunlit water (default 1; `0` = off) |
| `fill=<0-2>` | strength of the camera's daytime fill light (`0` = off) |
| `far=0` | no distant schools beside the route (`far=torus\|ribbon\|ball` forces a shape) |
| `bench=1` | speed test: times six zones on this device (also under More > Performance details) |
| `taa=0` | no temporal smoothing (medium and up) |
| `models=0` | the shapes made in code instead of the 3D models and scans |
| `scans=0` | the same, for corals, rocks and wreck pieces only |
| `sharpen=0` | no sharpening when the picture is rendered below screen resolution |
| `osort=0\|1\|2` | draw order of solid objects: three.js default / front to back / front to back with the seabed last (default 2) |
| `fine=0\|1` | finer shapes of rocks, coral heads and rig steel near the route: `0` off, `1` on in every tier (default: high and ultra only) |
| `zpre=1` | add a depth-only pass for the seabed (off by default: it was slower in tests) |

## How it works

- **Path first, world second.** A smooth camera path is defined first. Terrain, ceilings and props are then generated around it, so the flight tube is always clear.
- **A documentary camera.** A director picks the most interesting creature or set piece ahead, turns to watch it, slows down for highlights, varies altitude within safe headroom and pulls focus (depth of field).
- **Wildlife events.** Rare, staged moments drawn from the scientific record: sperm whales resting upright at the surface, a scalloped hammerhead school over a seamount by day, schools of Munk's devil rays, and the Octopus Garden on the deep plain; humpbacks bubble-net feeding seen from below, a wall of reef sharks, mantas looping in the lamps at night and a thresher shark's tail-whip. The camera slows and holds on them.
- **Macro moments.** Now and then the craft stops beside something small (a pair of nudibranchs, a mantis shrimp, a pygmy seahorse) and looks at it through a close-up lens.
- **The sea reacts.** Worms snap into their tubes and garden eels sink into the sand as the craft passes, a sea lion comes to look into the lens, dolphins escort the craft, and at night the wake glows.
- **Every animal is an individual.** Each has its own build and size; schools are of one age, pods have calves, and corals and rocks are regrown for every stretch of reef.
- **Sourced facts.** On-screen facts added or corrected since November 2026 are listed with the source that was read in [docs/SOURCES.md](docs/SOURCES.md). A few drafts still wait for a source in [docs/FACTS_PENDING.md](docs/FACTS_PENDING.md).
- **Surprises.** Rare encounters on persistent timers: waving scuba divers, a research submarine, an ROV, an ocean glider, and very rarely something enormous in the murk.
- **Time and weather.** A 60-minute day with golden dusk and a moonlit night dive (lamps on, bioluminescence, coral spawning on some nights), plus crystal-clear, overcast, rain, plankton-bloom and surge weather.
- **Biomes.** A seeded endless sequence of zones, each 450–1100 m long, with cross-fades of about 180 m. Each zone defines water optics, camera depth, terrain shape, props and encounter tables.
- **Water look.** Every material is patched by `applyWater`, which adds:
  - per-channel absorption, so reds die first
  - in-scattering toward the water colour
  - depth-attenuated sunlight
  - projected animated caustics with chromatic dispersion
  - a sky-visibility map, so caves and sea ice cast light correctly
  - camera-mounted lamps in the deep
- **Post.** Volumetric god rays (raymarched through the caustic field and accumulated over frames), dual-filter bloom, filmic tone mapping, temporal smoothing and contact shadows (medium and up), grading, vignette and grain.
- **Endless.**
  - **Floating origin:** the world is rebased in steps of 1024 m, so tiled patterns stay seamless.
  - **Shader time:** wraps every 4096 s.
  - **Streaming:** chunks are built over several frames and disposed behind the camera. Their terrain is computed in Web Workers; the main thread adds the props.
  - **Adaptive resolution:** render resolution adjusts to frame time.

## Layout

```
index.html          import map + overlay UI
src/main.js         renderer, camera path, biome blending, frame loop
src/biomes.js       biome catalogue, endless sequence, world shape (path/floor/ceiling)
src/zones/          newer zones as self-contained packs (one module per zone)
src/terrain.js      streamed floor/ceiling chunks + sky-visibility map
src/worker/         world-building workers: chunk heightfields and vertex data, sky map, noise texture
src/water.js        shared uniforms, applyWater(), caustics, noise texture
src/env.js          background water, surface from below, marine snow
src/post.js         light shafts, bloom, composite
src/props/          per-biome procedural props and set-pieces
src/creatures/      procedural species, swimming shaders, behaviours, encounter director
                    (packs/ species packs, plans/ body plans, scenes/ staged events, macro moments and reactions)
models/             animals, corals, rocks and wreck pieces (made by tools/models/)
thumbs/             zone pictures for the zone picker (rendered by tools/thumbs.cjs)
```
