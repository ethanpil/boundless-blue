# Bakes a textured model (ship, cannon, chest, clam ...) into the game's scan format: python -I bake_tex.py <name> <models dir> <out dir>
# Unlike the corals these keep their own colour: <name>_c.png beside the slope and openness of <name>.png. Recipes: TEX in recipes_tex.py.
# 'also' names further meshes cut from the same one, which share its pictures (the two halves of the ship).
import sys, os, time, runpy
import numpy as np, bpy
name, SRC, OUT = sys.argv[1:4]; t0 = time.time()
RC = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'recipes_tex.py')); rc = RC['TEX'][name]; PX = rc.get('px', 1024)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=os.path.join(SRC, rc['file']))
C = bpy.context; S = C.scene
def only(*o):
    bpy.ops.object.select_all(action='DESELECT')
    for x in o: x.select_set(True)
    C.view_layer.objects.active = o[-1]
def tris(o):
    me = o.data; me.calc_loop_triangles(); V = np.empty(len(me.vertices) * 3); me.vertices.foreach_get('co', V); T = np.empty(len(me.loop_triangles) * 3, 'i4'); me.loop_triangles.foreach_get('vertices', T); return V.reshape(-1, 3), T.reshape(-1, 3)
def nt(o): return len(tris(o)[1])
def mod(o, k, **a):
    m = o.modifiers.new('m', k)
    for x, v in a.items(): setattr(m, x, v)
    only(o); bpy.ops.object.modifier_apply(modifier='m')
def drop(o, mask): # faces out (mask over faces)
    only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='DESELECT'); bpy.ops.object.mode_set(mode='OBJECT'); o.data.polygons.foreach_set('select', mask); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.delete(type='FACE'); bpy.ops.object.mode_set(mode='OBJECT')
def pieces(o): # what hangs together: a label for every vertex
    V, T = tris(o); P = np.arange(len(V))
    def f(i):
        while P[i] != i: P[i] = P[P[i]]; i = P[i]
        return i
    for a, b, c in T.tolist():
        x, y, z = f(a), f(b), f(c); m = min(x, y, z); P[x] = P[y] = P[z] = m
    return V, T, np.array([f(i) for i in range(len(V))])
objs = [o for o in S.objects if o.type == 'MESH' and rc.get('keep', lambda n: True)(o.name)]
for o in [o for o in S.objects if o not in objs and o.type == 'MESH']: bpy.data.objects.remove(o)
for o in objs:
    only(o); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.quads_convert_to_tris(); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')
    if 'thin' in rc and rc['thin'][0] in o.name: # ropes, nets and pennants go: only what is thick stays
        V, T, L = pieces(o)
        bad = np.zeros(len(V), bool)
        for l in np.unique(L):
            q = V[L == l]; e = np.sqrt(np.maximum(np.linalg.eigvalsh(np.cov((q - q.mean(0)).T)), 0)) if len(q) > 3 else np.zeros(3); bad[L == l] = e[0] < rc['thin'][1]
        drop(o, bad[T[:, 0]])
only(*objs)
if len(objs) > 1: bpy.ops.object.join()
HI = C.view_layer.objects.active; ctr = lambda o: (lambda V, T: V[T].mean(1))(*tris(o))
if 'drop' in rc: drop(HI, rc['drop'](ctr(HI)))
if 'loose' in rc: # pieces that hang on nothing after that
    V, T, L = pieces(HI); bad = np.zeros(len(V), bool)
    for l in np.unique(L[T[:, 0]]): q = V[L == l]; bad[L == l] = rc['loose'](q.min(0), q.max(0))
    drop(HI, bad[T[:, 0]])
only(HI)
if 'rot' in rc: HI.rotation_mode = 'XYZ'; HI.rotation_euler = [np.radians(a) for a in rc['rot']]; bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
V, T = tris(HI); lo, hi = V.min(0), V.max(0); k = 1 / (hi - lo).max(); print(name, 'size', (hi - lo).round(2), len(T), flush=True)
HI.location = [-(lo[0] + hi[0]) / 2 * k, -(lo[1] + hi[1]) / 2 * k, -lo[2] * k]; HI.scale = [k] * 3; bpy.ops.object.transform_apply(location=True, rotation=False, scale=True)
LV = rc.get('tris', [2400, 900, 320, 100]); LO = HI.copy(); LO.data = HI.data.copy(); S.collection.objects.link(LO)
mod(LO, 'DECIMATE', ratio=min(1, LV[0] / nt(LO)))
while LO.data.uv_layers: LO.data.uv_layers.remove(LO.data.uv_layers[0])
LO.data.uv_layers.new(name='u'); only(LO); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.0015, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
for p in LO.data.polygons: p.use_smooth = True
only(LO); bpy.ops.object.shade_smooth_by_angle(angle=.7) if rc.get('sharp', True) else None
# the colour is baked as light of its own
for sl in HI.material_slots:
    N = sl.material.node_tree; b = next(n for n in N.nodes if n.type == 'BSDF_PRINCIPLED'); s = b.inputs['Base Color']; e = b.inputs['Emission Color']; b.inputs['Emission Strength'].default_value = 1
    if s.links: N.links.new(s.links[0].from_socket, e)
    else: e.default_value = s.default_value
mt = bpy.data.materials.new('b'); mt.use_nodes = True; LO.data.materials.clear(); LO.data.materials.append(mt)
for p in LO.data.polygons: p.material_index = 0
node = mt.node_tree.nodes.new('ShaderNodeTexImage'); mt.node_tree.nodes.active = node
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.render.threads_mode = 'FIXED'; S.render.threads = 2; w = bpy.data.worlds.new('w'); S.world = w; w.light_settings.distance = rc.get('ao', .12)
for a in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'): setattr(LO, 'visible_' + a, False)
K = S.render.bake; K.use_selected_to_active = True; K.cage_extrusion = rc.get('cage', .012); K.max_ray_distance = rc.get('cage', .012) * 2.5; K.margin = 6
only(HI, LO); I = {}
for kind, n in (('EMIT', 1), ('NORMAL', 1), ('AO', 12)):
    im = bpy.data.images.new(kind, PX, PX, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; node.image = im; S.cycles.samples = n; bpy.ops.object.bake(type=kind)
    a = np.empty(PX * PX * 4, 'f4'); im.pixels.foreach_get(a); I[kind] = a.reshape(PX, PX, 4); print(kind, round(time.time() - t0, 1), flush=True)
from PIL import Image
c = np.clip(I['EMIT'][..., :3], 0, 1); c = np.where(c < .0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - .055)
Image.fromarray((c[::-1] * 255 + .5).astype('u1')).save(os.path.join(OUT, name + '_c.png'))
Image.fromarray((np.clip(np.dstack([I['NORMAL'][..., 0], I['NORMAL'][..., 1], I['AO'][..., 0]]), 0, 1)[::-1] * 255 + .5).astype('u1')).save(os.path.join(OUT, name + '.png'))
def write(nm, src, LV):
    R = {}
    for q, n in enumerate(LV):
        o = src.copy(); o.data = src.data.copy(); S.collection.objects.link(o)
        if n < nt(o): mod(o, 'DECIMATE', ratio=n / nt(o))
        me = o.data; me.calc_loop_triangles(); V, T = tris(o); L = np.empty(len(T) * 3, 'i4'); me.loop_triangles.foreach_get('loops', L); U = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', U); U = U.reshape(-1, 2); N = np.empty(len(me.loops) * 3); me.corner_normals.foreach_get('vector', N); N = N.reshape(-1, 3)
        A = np.column_stack([V[T.ravel()], N[L], U[L]]); _, i, inv = np.unique(np.round(A * 4000).astype('i8'), axis=0, return_index=True, return_inverse=True); A = A[i]
        z = lambda v: np.column_stack([v[:, 0], v[:, 2], -v[:, 1]]) # y up
        R[f'p{q}'], R[f'n{q}'], R[f'u{q}'], R[f's{q}'], R[f'i{q}'] = z(A[:, :3]), z(A[:, 3:6]), np.column_stack([A[:, 6], 1 - A[:, 7]]), np.ones(len(A)), inv.reshape(-1, 3); bpy.data.objects.remove(o)
    np.savez_compressed(os.path.join(OUT, nm + '.npz'), pic=name, **R); print(nm, [len(R[f'i{q}']) for q in range(len(LV))], [len(R[f'p{q}']) for q in range(len(LV))], round(time.time() - t0, 1), 's', flush=True)
write(name, LO, LV)
for nm, (f, lv) in rc.get('also', {}).items():
    o = LO.copy(); o.data = LO.data.copy(); S.collection.objects.link(o); drop(o, ~f(ctr(o))); write(nm, o, lv)
