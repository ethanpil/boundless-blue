# Textured models for bake_tex.py. keep: which objects of the file; thin: (object, least half thickness in m) drops ropes;
# drop: faces to leave out, by their middle (metres, z up, before rot); also: further meshes from the same one (unit size).
import numpy as np
def wave(c, k, s): return np.sin(c[:, 0] * k + s) * np.sin(c[:, 1] * k * 1.3 + s * 2) * np.sin(c[:, 2] * k * .9 + s * 3)
def ragged(c, k=2.2, s=1.): return wave(c, k, s) * .6 + wave(c, k * 2.7, s + 4) * .4
def hole(c, at, r): return np.linalg.norm((c - at) / r, axis=1) + ragged(c) * .55 < 1
def ship(c): # 34 m, bow at -y: masts snapped, bulwarks broken, holes below the waterline and in the deck
    x, y, z = c.T; top = np.where(y < -7, 7.5, np.where(y < 5, np.where(np.abs(x) < .5, 13.5, 8), 10)) + ragged(c, 1.1) * 1.5
    return (z > top) | hole(c, (3.2, -3.5, 1.2), (3, 3.2, 1.7)) | hole(c, (-3.2, 5.5, 1.8), (3, 2.4, 1.5)) | hole(c, (0, 1.5, 4), (2.2, 2.6, 2)) | hole(c, (-3.5, -8, 4.5), (2, 2.2, 1.3))
TEX = {
    'ship': dict(file='ph/dutch_ship_large_02/dutch_ship_large_02.gltf', keep=lambda n: 'sails' not in n, thin=('rigging', .035), drop=ship, loose=lambda lo, hi: lo[2] > (6.5 if hi[1] < 5 else 9), px=2048, tris=[15000, 5200, 1700, 420], ao=.05, cage=.004,
                 also={'bow': (lambda c: c[:, 1] + ragged(c * 34, 1.6) * .05 < -.02, [8000, 2800, 900, 240]), 'stern': (lambda c: c[:, 1] + ragged(c * 34, 1.6, 2.) * .05 > .05, [8000, 2800, 900, 240])}),
    'cannon': dict(file='mint/glb/old-iron-cannon.glb', tris=[2600, 1000, 360, 110]),
    'chest': dict(file='ph/treasure_chest/treasure_chest.gltf', tris=[2600, 1000, 320, 90]),
    'cask': dict(file='ph/wine_barrel_01/wine_barrel_01.gltf', tris=[1400, 600, 240, 80]),
    'anchor': dict(file='mint/glb/ship-anchor.glb', tris=[2600, 1000, 400, 120]),
    # (baked, but not used: the deep plain has its own whale fall)
    'whalebones': dict(file='mint/glb/whale-skeleton.glb', tris=[9000, 3600, 1300, 380], px=1024, ao=.08, cage=.006),
    'clam': dict(file='mint/glb/giant-clam.glb', tris=[2600, 1000, 340, 100]),
    'tube': dict(file='mint/glb/tube-sponge.glb', tris=[2600, 1000, 340, 100]),
}
