# Bakes one scanned coral or rock to a small model: python -I bake.py <name> <glb dir> <out dir>   (needs the `bpy` module, numpy, PIL)
# The scan is cut free of its museum block, turned upright, put together with copies of itself where it is one branch of a
# colony, wrapped in a closed skin of few triangles, and what that skin cannot hold goes into one picture:
# red and green the slope (tangent space), blue how open the place is to the light. The colour comes from the reef's palettes.
import sys, os, json, struct, math, time
import numpy as np, bpy
from mathutils.kdtree import KDTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from recipes import R

name, src, out = sys.argv[1:4]; rc = R[name]; t0 = time.time()
PX = rc.get('px', 1024); TRIS = rc.get('tris', [2600, 900, 360, 100]); VOX = rc.get('vox', 0.009)

def glb(f):
    b = open(f, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; J = json.loads(b[20:20 + n]); B = b[28 + n:]
    V, T, o = [], [], 0
    def acc(i):
        a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; t = {5126: 'f4', 5125: 'u4', 5123: 'u2', 5121: 'u1'}[a['componentType']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        s = v.get('byteOffset', 0) + a.get('byteOffset', 0); st = v.get('byteStride'); z = np.dtype(t).itemsize
        if st and st != k * z: return np.ndarray((a['count'], k), t, B, s, (st, z)).copy()
        return np.frombuffer(B, t, k * a['count'], s).reshape(-1, k)
    for m in J['meshes']: # (the pose a file gives its mesh is left out: the recipes turn it)
        for p in m['primitives']: v = acc(p['attributes']['POSITION']).astype('f8'); V.append(v); T.append(acc(p['indices']).reshape(-1, 3).astype('i8') + o); o += len(v)
    return np.concatenate(V), np.concatenate(T)

def rot(ax, a):
    c, s = math.cos(a), math.sin(a)
    return np.array({'x': [[1, 0, 0], [0, c, -s], [0, s, c]], 'y': [[c, 0, s], [0, 1, 0], [-s, 0, c]], 'z': [[c, -s, 0], [s, c, 0], [0, 0, 1]]}[ax], 'f8')

def mesh(V, T, nm):
    me = bpy.data.meshes.new(nm); me.from_pydata(V.tolist(), [], T.tolist()); me.update()
    o = bpy.data.objects.new(nm, me); bpy.context.scene.collection.objects.link(o); return o
def only(*O):
    bpy.ops.object.select_all(action='DESELECT')
    for o in O: o.select_set(True)
    bpy.context.view_layer.objects.active = O[-1]
def mod(o, kind, **k):
    only(o); m = o.modifiers.new('m', kind)
    for a, b in k.items(): setattr(m, a, b)
    bpy.ops.object.modifier_apply(modifier='m')

bpy.ops.wm.read_factory_settings(use_empty=True)
# the parts (y up, as in the files)
P = []
for q in rc['parts']:
    V, T = glb(os.path.join(src, f"{q['id']}_u.glb"))
    lo, hi = V.min(0), V.max(0); V = (V - (lo + hi) / 2) / (hi - lo).max() # -0.5 .. 0.5
    for ax, side, at in q.get('cut', []): # drop what lies beyond `at` (0..1 of the box) on that side
        i = 'xyz'.index(ax); a, b = V[:, i].min(), V[:, i].max(); lim = a + (b - a) * at
        W = V[:, i] > lim if side == '+' else V[:, i] < lim; o = [j for j in (0, 1, 2) if j != i] # pressed into the cut and drawn in under the coral, so the shape stays closed
        near = np.abs(V[:, i] - lim) < (b - a) * .02; m = V[near & ~W][:, o].mean(0); V[W, i] = lim; V[np.ix_(W, o)] = m + (V[np.ix_(W, o)] - m) * .15
    u, inv = np.unique(T, return_inverse=True); V = V[u]; T = inv.reshape(-1, 3)
    for ax, a in q.get('rot', []): V = V @ rot(ax, math.radians(a)).T
    lo, hi = V.min(0), V.max(0); V -= [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]; V *= np.array(q.get('scale', [1, 1, 1]), 'f8') / (hi - lo).max()
    # closed (an open shell would be wrapped inside and out), and lighter where many copies follow
    o = mesh(V, T, 'part'); only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.mesh.fill_holes(sides=0); bpy.ops.object.mode_set(mode='OBJECT')
    n = len(rc.get('place', [0])); mod(o, 'DECIMATE', ratio=min(1, 420000 / n / len(T))); me = o.data; me.calc_loop_triangles()
    V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); V = V.reshape(-1, 3); T = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('vertices', T); T = T.reshape(-1, 3).astype('i8'); bpy.data.objects.remove(o)
    P.append((V, T))
C = []
rng = np.random.default_rng(rc.get('seed', 3))
for k, x, y, z, s, lean, yaw, spin in rc.get('place', [(0, 0, 0, 0, 1, 0, 0, 0)]): # which part, where, size, leaning out by, towards, turned about itself
    V, T = P[k]; M = rot('y', math.radians(yaw)) @ rot('z', -math.radians(lean)) @ rot('y', math.radians(spin)); C.append((V @ M.T * s + [x, y, z], T))
V = np.concatenate([c[0] for c in C]); o = 0; TT = []
for c in C: TT.append(c[1] + o); o += len(c[0])
T = np.concatenate(TT)
if 'stalk' in rc: # a stem under a table: radius at the foot, at the top, height
    r0, r1, h = rc['stalk']; n = 40; m = 12; A = np.linspace(0, 2 * np.pi, n, endpoint=False)
    rr = [(r0 + (r1 - r0) * (i / m) ** 2.2) * (1 + .12 * np.sin(A * 3 + i * .4) + .06 * np.sin(A * 7 - i)) for i in range(m + 1)]
    SV = np.concatenate([np.column_stack([r * np.cos(A), np.full(n, h * i / m), -r * np.sin(A)]) for i, r in enumerate(rr)] + [[[0, 0, 0], [0, h, 0]]])
    ST = [[i * n + j, i * n + (j + 1) % n, (i + 1) * n + j] for i in range(m) for j in range(n)] + [[i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j] for i in range(m) for j in range(n)]
    c = len(SV) - 2; ST += [[c, (j + 1) % n, j] for j in range(n)] + [[c + 1, m * n + j, m * n + (j + 1) % n] for j in range(n)]
    T = np.concatenate([T, np.array(ST) + len(V)]); V = np.concatenate([V, SV])
if 'floor' in rc: # what would lie under the ground of the colony is cut away
    T = T[V[:, 1][T].max(1) > V[:, 1].min() + rc['floor'] * np.ptp(V[:, 1])]; u, inv = np.unique(T, return_inverse=True); V = V[u]; T = inv.reshape(-1, 3)
lo, hi = V.min(0), V.max(0); V -= [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2]; V /= (hi - lo).max()
HI = mesh(V, T, 'hi'); print(name, 'scan', len(T), np.round(np.ptp(V, 0), 2), round(time.time() - t0, 1), flush=True)
for p in HI.data.polygons: p.use_smooth = True
# the skin
LO = mesh(V, T, 'lo'); mod(LO, 'REMESH', mode='VOXEL', voxel_size=VOX)
if rc.get('smooth'): mod(LO, 'SMOOTH', iterations=rc['smooth'])
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.separate(type='LOOSE'); bpy.ops.object.mode_set(mode='OBJECT') # keep the big pieces only
L = [x for x in bpy.data.objects if x.name.startswith('lo')]; L.sort(key=lambda x: -len(x.data.polygons)); keep = [x for x in L if len(x.data.polygons) > 0.03 * len(L[0].data.polygons)]
for x in L:
    if x not in keep: bpy.data.objects.remove(x)
only(*keep[1:], keep[0])
if len(keep) > 1: bpy.ops.object.join()
LO = bpy.context.view_layer.objects.active
nt = lambda o: sum(len(p.vertices) - 2 for p in o.data.polygons)
# nothing is seen from below: the underside goes first
def bare(o):
    import bmesh
    b = bmesh.new(); b.from_mesh(o.data); bmesh.ops.triangulate(b, faces=b.faces)
    bmesh.ops.delete(b, geom=[f for f in b.faces if f.normal.y < -0.6 and f.calc_center_median().y < 0.05], context='FACES'); b.to_mesh(o.data); b.free()
if rc.get('fat'): mod(LO, 'DISPLACE', strength=rc['fat'], mid_level=0) # (thin sheets: their two sides cross once there are few triangles)
SKIN = LO.copy(); SKIN.data = LO.data.copy(); bpy.context.scene.collection.objects.link(SKIN); SKIN.hide_render = True
bare(LO)
mod(LO, 'DECIMATE', ratio=min(1, TRIS[0] / nt(LO)))
for p in LO.data.polygons: p.use_smooth = True
only(LO); LO.data.uv_layers.new(); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=1.2, island_margin=0.003); bpy.ops.uv.pack_islands(margin=0.003, rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
mt = bpy.data.materials.new('b'); mt.use_nodes = True; LO.data.materials.append(mt); N = mt.node_tree.nodes
S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.render.threads_mode = 'FIXED'; S.render.threads = 2
w = bpy.data.worlds.new('w'); S.world = w; w.light_settings.distance = 0.25
for k in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'): setattr(LO, 'visible_' + k, False) # (or its own skin shades the scan under it in patches)
K = S.render.bake; K.use_selected_to_active = True; K.cage_extrusion = 0.02; K.max_ray_distance = 0.05; K.margin = 6
only(HI, LO); I = {}
for kind, n in (('NORMAL', 2), ('AO', 16)):
    im = bpy.data.images.new(kind, PX, PX); im.colorspace_settings.name = 'Non-Color'; t = N.new('ShaderNodeTexImage'); t.image = im; N.active = t; S.cycles.samples = n
    bpy.ops.object.bake(type=kind); a = np.empty(PX * PX * 4, 'f4'); im.pixels.foreach_get(a); I[kind] = a.reshape(PX, PX, 4)
pic = np.dstack([I['NORMAL'][..., 0], I['NORMAL'][..., 1], I['AO'][..., 0]])[::-1] # (top row first)
from PIL import Image
Image.fromarray((np.clip(pic, 0, 1) * 255 + .5).astype('u1')).save(os.path.join(out, name + '.png'))
# the levels
lods = {}; ao = I['AO'][..., 0]
for q, n in enumerate(TRIS):
    o = LO
    if q:
        X = SKIN if q == 3 else LO; o = X.copy(); o.data = X.data.copy(); S.collection.objects.link(o)
        if q == 2: o.data.uv_layers.remove(o.data.uv_layers[0]) # (seams would keep it from getting any coarser)
        if q == 3: # only the mass of it
            mod(o, 'REMESH', mode='VOXEL', voxel_size=.05); mod(o, 'SMOOTH', iterations=2); bare(o)
        mod(o, 'DECIMATE', ratio=min(1, n / nt(o)))
    for p in o.data.polygons: p.use_smooth = True
    me = o.data; me.calc_loop_triangles(); L = len(me.loops)
    vi = np.empty(L, 'i4'); me.loops.foreach_get('vertex_index', vi); uv = np.zeros(L * 2, 'f4')
    if q < 2: me.uv_layers[0].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    pos = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('co', pos); pos = pos.reshape(-1, 3)
    nor = np.empty(len(me.vertices) * 3, 'f4'); me.vertices.foreach_get('normal', nor); nor = nor.reshape(-1, 3)
    tl = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('loops', tl)
    if q < 2: key = np.column_stack([vi, np.round(uv * 4096).astype('i8')]); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); vv, uu = vi[first], uv[first]
    else: inv = vi; vv = np.arange(len(pos)); uu = np.array([lods['u0'][kd.find(p)[1]] for p in pos.tolist()]) * [1, -1] + [0, 1] # (shade: of the nearest place of the finest level)
    x = np.clip((uu * PX).astype(int), 0, PX - 1); sh = np.mean([ao[np.clip(x[:, 1] + a, 0, PX - 1), np.clip(x[:, 0] + b, 0, PX - 1)] for a in (-5, 0, 5) for b in (-5, 0, 5)], 0)
    if q == 0:
        kd = KDTree(len(vv))
        for i, v in enumerate(pos[vv].tolist()): kd.insert(v, i)
        kd.balance()
    lods[f'p{q}'] = pos[vv]; lods[f'n{q}'] = nor[vv]; lods[f'u{q}'] = np.column_stack([uu[:, 0], 1 - uu[:, 1]]); lods[f's{q}'] = sh; lods[f'i{q}'] = inv[tl].reshape(-1, 3)
np.savez(os.path.join(out, name + '.npz'), **lods); print(name, [len(lods[f'i{q}']) for q in range(len(TRIS))], [len(lods[f'p{q}']) for q in range(len(TRIS))], round(time.time() - t0, 1), 's', flush=True)
