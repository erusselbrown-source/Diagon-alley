# Blender exterior pipeline

Building exteriors are modelled in Blender (headless, `bpy` 5.x) and loaded by the
game as GLB "shells". Textures never come from Blender: every mesh is tagged with a
procedural material name and the game dresses it from `src/materials/`.

## Run it

```bash
python3 -m venv ~/.blender-venv && ~/.blender-venv/bin/pip install bpy   # once (Python 3.13)
~/.blender-venv/bin/python tools/blender/build.py ollivanders            # one building
~/.blender-venv/bin/python tools/blender/build.py --all                  # everything
```

Each building is `tools/blender/buildings/<id>.py` defining `build()`. The runner writes
`src/assets/buildings/<id>.glb` (meshopt-compressed with `gltf-transform`, a dev
dependency) and `blender/<id>.blend` — open that in desktop Blender to inspect or tweak,
then port the change back into the script (the script is the source of truth).

## Conventions (Blender side)

- Z up; facade along X, centred on x = 0; **street toward −Y**; front face of the
  ground-floor wall on the plane y = 0; the building runs back to +Y (depth). Ground
  (pavement) at z = 0. Frontage = exact X extent (`±W/2`).
- Material names (the game maps them, see `src/architecture/kit/blenderShell.ts`):
  `brick`, `plaster`, `oak`, `sandstone`, `marble`, `granite`, `slate`, `slate-tile`,
  `iron`, `brass`, `copper`, `leather`, `velvet`, `paint-<palette>`
  (`emerald`, `oxblood`, `indigo`, `ochre`, `charcoal`, `weasley`, `magenta`, `violet`,
  `teal`, `mustard`, `plum`, `cream` — `src/materials/recipes/wood.ts`), `tint:<id>:<#hex>`
  (colour multiplier on a base material), `glow:<#hex>:<intensity>` (emissive),
  `glass-shop`, `interior:<#hex>` (warm inside-out room), `lead`, `terracotta`,
  `lettering:N` (placeholder; the game puts real lettering at `fascia.N`).
  `tint:` multiplies the texture colour, so keep tints mid-to-light for visible grain.
- UVs are world-projected in metres by `finalize_and_export`; don't author UVs.
- `dakit.py` is the shared kit: `box`, `cylinder`, `lathe`, `sweep` (profile along a
  path, mitred), `tube`, `wall` (polygon with arched/round/gothic holes), `window_joinery`,
  `bow_window`, `corbel`, `timber_frame`, `jetty`, `gable_roof`, `chimney`, `dormer`,
  `deform` + `lean_fn` (crooked storeys), `PROFILE` mouldings, `empty` (anchors).
- **Anchors** (`K.empty('<kind>.<n>', loc, props)`) — where the game builds its parts:
  - `door.N` at the doorway centre on y = 0, z = 0. Props: `width`, `height`, `floor`
    (multiple of 0.16), `transom`, `openable`, `glazed`, `fanlight`, `recess`, `leaf`
    (material id). The wall hole must be `width + 0.04` wide and
    `floor + height + transom + 0.04` tall. The game builds door leaves, reveal, threshold.
  - `display.N` centre of the window display floor (glazing-bottom height), just behind
    the glass. Props: `halfWidth`, `depth` (bay projection, 0 for flat windows),
    `interiorDepth`, `height`, `theme`, `glow`. The game adds the warm room box and the
    themed diorama (`dressWindow`).
  - `fascia.N` centre of a lettering panel (props `width`, `height`, `tilt`). Index 0 is
    the shop name; fillers use index 1 for a short trade word.
  - `hang.N` wall end of a swinging-sign bracket (arm runs toward the street). Props:
    `arm`, `width`, `height`, `text`, `sub`, `ground`, `style`, `yaw`.
  - `lamp.N` a pooled warm light. Props: `color`, `intensity`, `distance`.
    Model the lantern itself; the light only lights the surroundings.
  - `smoke.N` chimney flue tops (chimney() adds these).
- Budget per building: ≲ 15k polys, ≲ 25 materials, GLB ≲ 450 KiB after compression.
  Use bevels where light catches (cornices, sills, posts) not on everything.

## Game side

- `preloadShells()` runs once in `world/alley.ts`; `buildShell(kit, id, opts)` returns
  `{ group, doors, displays, signs, animators, anchors }` in the shop's local frame
  (origin front-centre ground, +Z street).
- Fillers pick up a shell automatically when one exists named `shellId(shopName)`
  (e.g. `florean-fortescues-ice-cream-parlour`); the trade supplies lettering and themes.
- Hero modules call `buildShell` themselves (see `src/shops/ollivanders.ts`) and keep
  their animated/interactive extras in TypeScript. Keep the door `x`, `width` and
  `floor` identical to the walk-in interior's expectations.

## Preview

`/tmp`-style quick renders: open the `.blend` with Cycles CPU (Workbench/EEVEE need a
GPU) — or run the game and screenshot (see `docs/` screenshots workflow).

## Street pieces (non-shop architecture & furniture)

`tools/blender/street/<id>.py` → `src/assets/street/<id>.glb` via
`build.py --street <id>` (or `--street --all`); helpers in `street/_skit.py`
(`lathe_fn` + `flutes`, `poly_tube`, `voussoir`, `arc_moulding`, `S.lite()` for
one-segment bevels on long runs of small parts). Game side: `kit/streetAssets.ts`
(`preloadStreetAssets()` in `world/alley.ts`; `streetGeometry(id, mat, ws)` for
InstancedMesh use, `buildStreetPiece(mats, id)` for placed groups with `lamp.N`,
`fascia.N`, `hang.N`, `smoke.N` anchors).

- `entry_arch` — street-side gatehouse of the courtyard archway (shop frame, placed
  turned 180° at courtyard z = −1.51; its soffit is where the animated bricks land).
- `streetlamp` — lamp post (`iron` + `glass` meshes), instanced by `props/streetlamps.ts`;
  keeps the lantern proportions the mantle/cone expect (panes 3.34–3.90 m, mantle 3.62 m).
- `knockturn` — LANE frame (x across, y along the lane from the mouth); `sideAlleys.ts`
  bends it along the lane curve and shears y = 0 onto the main building line.
- `terrace_a…d` — townhouse shells picked by `forkTerraces.ts` (75 %, rest kit-built).
- Keep smoke to one plume per stack (`smoke.*-0`): swiftshader crashes on smoke fill-rate.
