# Animal and scenery models

`convert.mjs` turns a CC0 model (GLB) into the small files in `models/` that the site loads. It is not needed to build
the site: its results are committed.

```bash
cd tools/models && npm install
```

```bash
node convert.mjs <folder with the GLBs> [name ...]
```

- `list.mjs` says which models there are, which file each comes from and how it is prepared. The page each file was
  downloaded from is in `docs/SOURCES.md`.
- What it does: turns and straightens the animal, scales it to the engine's unit body (nose at z = +0.5), finds the fins,
  flippers and tail (walls thinner than the body; `flip` boxes for limbs that beat about a hinge), makes six detail
  levels, and packs colour, relief and roughness into two pictures at 512 and 1024 pixels. The coarse levels carry the
  skin's colour at their vertices instead of using the pictures.
- It writes `src/creatures/modelver.js` (a hash per model, used in the addresses).
- Which animal uses which model: `src/creatures/modellist.js`. The loader: `src/creatures/models.js`.
- Options in `list.mjs` beyond the obvious: `spine` (an animal modelled sitting up is laid straight; `rigid` keeps tusks with the head),
  `pose` (flippers turned to a swimming pose), `eye` (a glass eye for species with their own colours, `[z, y, r]`), `sail` (a folding
  dorsal fin), `glow` (a light organ), `limbs` (arms and legs told apart and numbered for the walking and curling motion), `girth`.
- `<name>-hi.*` files are the finest level, loaded on the high and ultra levels only.

## Scanned corals, rocks and wreck pieces (`scans/`)

These need Python with `bpy` (Blender as a module), `numpy` and `PIL`. Their results are committed too (`models/scans/`).

```bash
python -I scans/bake.py <name> <folder with the GLBs> <output folder>
```

```bash
python -I scans/bake_tex.py <name> <folder with the models> <output folder>
```

- `bake.py`: museum corals (recipes in `recipes.py`). Cuts the scan free of its block, turns it upright, builds a colony from copies
  of a branch, wraps it in a closed skin at four levels and keeps the fine shape in one picture (slope, and how open a place is
  to the light). `fat` thickens thin sheets, which otherwise fold through themselves.
- `bake_tex.py`: textured models (recipes in `recipes_tex.py`); these keep their colour. `loose` drops parts that hang on nothing.
- `pack.py` writes `models/scans/` and `src/props/scanver.js`; `rocks.py` writes `src/props/rockscans.js`.
- Drawn by `src/props/scans.js`. Smithsonian downloads: one at a time, and stop at the first refusal.
