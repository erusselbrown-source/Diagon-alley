"""
Build one or more buildings headless and export them for the game.

  /path/to/venv/bin/python tools/blender/build.py ollivanders [eeylops ...]
  /path/to/venv/bin/python tools/blender/build.py --all

Each building lives in tools/blender/buildings/<id>.py and defines `build()`.
Outputs: src/assets/buildings/<id>.glb (loaded by the game) and blender/<id>.blend
(open it in Blender to inspect or tweak; re-run this script to regenerate).
"""
import importlib
import subprocess
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
sys.path.insert(0, HERE)

import dakit  # noqa: E402

OUT_GLB = os.path.join(ROOT, 'src', 'assets', 'buildings')
OUT_BLEND = os.path.join(ROOT, 'blender')


def run(bid: str, save_blend: bool) -> None:
    t = time.time()
    mod = importlib.import_module(f'buildings.{bid}')
    dakit.reset_scene()
    mod.build()
    os.makedirs(OUT_GLB, exist_ok=True)
    os.makedirs(OUT_BLEND, exist_ok=True)
    stats = dakit.finalize_and_export(os.path.join(OUT_GLB, f'{bid}.glb'),
                                      os.path.join(OUT_BLEND, f'{bid}.blend') if save_blend else None)
    glb = os.path.join(OUT_GLB, f'{bid}.glb')
    # meshopt compression + quantisation (decoded in-game by three's MeshoptDecoder)
    subprocess.run(['npx', '--no-install', 'gltf-transform', 'meshopt', glb, glb, '--level', 'medium'], cwd=ROOT, check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    size = os.path.getsize(os.path.join(OUT_GLB, f'{bid}.glb')) / 1024
    print(f'{bid}: {stats["materials"]} materials, {stats["polys"]} polys, {size:.0f} KiB, {time.time() - t:.1f}s')


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    save_blend = '--no-blend' not in sys.argv
    if '--all' in sys.argv:
        args = sorted(f[:-3] for f in os.listdir(os.path.join(HERE, 'buildings')) if f.endswith('.py') and not f.startswith('_'))
    for bid in args:
        run(bid, save_blend)
