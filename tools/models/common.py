"""Shared helpers for the model scripts: meshes from arrays, baking, and a small GLB writer.

Axes: Blender is x right, y forward, z up. The page is x left, y up, z forward, so (x, y, z) -> (-x, z, y).
"""
import json, math, os, struct
import bpy, bmesh
import numpy as np

OUT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'models'))
os.makedirs(OUT, exist_ok=True)


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = 32
    s.view_settings.view_transform = 'Standard'
    s.view_settings.look = 'None'
    s.world = bpy.data.worlds.new('w')
    s.world.light_settings.distance = 2.5   # how far ambient occlusion looks
    return s


def link(name, mesh):
    o = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(o)
    return o


def mesh(name, verts, faces, mats=None, uv=None):
    m = bpy.data.meshes.new(name)
    m.from_pydata([tuple(map(float, v)) for v in verts], [], [tuple(map(int, f)) for f in faces])
    if mats is not None:
        m.polygons.foreach_set('material_index', np.asarray(mats, dtype=np.int32))
    if uv is not None:
        l = m.uv_layers.new(name='UVMap')
        l.data.foreach_set('uv', np.asarray(uv, dtype=np.float32).ravel())
    m.update()
    return m


def active(o, others=()):
    bpy.ops.object.select_all(action='DESELECT')
    for x in others:
        x.select_set(True)
    o.select_set(True)
    bpy.context.view_layer.objects.active = o


def join(objs, name):
    active(objs[0], objs[1:])
    bpy.ops.object.join()
    objs[0].name = name
    return objs[0]


def smooth(o, deg=34):
    o.data.polygons.foreach_set('use_smooth', np.ones(len(o.data.polygons), dtype=bool))
    o.data.set_sharp_from_angle(angle=math.radians(deg))
    o.data.update()


def apply(o, mod):
    active(o)
    bpy.ops.object.modifier_apply(modifier=mod.name)


def corners(o, extra=None):
    """Triangles of an object as unwelded corner arrays, then welded where everything agrees.
    extra(mesh, tri_poly, tri_loop, tri_vert) -> uint8 array (corners, 4) stored as COLOR_0."""
    m = o.data
    m.calc_loop_triangles()
    n = len(m.loop_triangles)
    loops = np.empty(n * 3, np.int32); m.loop_triangles.foreach_get('loops', loops)
    vidx = np.empty(n * 3, np.int32); m.loop_triangles.foreach_get('vertices', vidx)
    poly = np.empty(n, np.int32); m.loop_triangles.foreach_get('polygon_index', poly)
    co = np.empty(len(m.vertices) * 3, np.float32); m.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    nr = np.empty(len(m.loops) * 3, np.float32); m.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
    uv = np.zeros((len(m.loops), 2), np.float32)
    if m.uv_layers.active:
        t = np.empty(len(m.loops) * 2, np.float32); m.uv_layers.active.data.foreach_get('uv', t); uv = t.reshape(-1, 2)
    P, N, U = co[vidx], nr[loops], uv[loops]
    C = extra(m, np.repeat(poly, 3), loops, vidx) if extra else np.full((n * 3, 4), 255, np.uint8)
    return P, N, U, C


def to_page(v):
    return np.stack([-v[:, 0], v[:, 2], v[:, 1]], 1)


class GLB:
    """Quantised positions (int16), normals (int8), uvs (uint16) and colours (uint8): KHR_mesh_quantization."""

    def __init__(self):
        self.bin = bytearray(); self.views = []; self.acc = []; self.meshes = []; self.nodes = []

    def _put(self, a, target, comp, typ, norm=False, minmax=False):
        while len(self.bin) % 4: self.bin.append(0)
        o = len(self.bin); d = a.tobytes(); self.bin += d
        v = {'buffer': 0, 'byteOffset': o, 'byteLength': len(d), 'target': target}
        if target == 34962: v['byteStride'] = a.shape[1] * a.itemsize
        self.views.append(v)
        c = {'bufferView': len(self.views) - 1, 'componentType': comp, 'count': len(a), 'type': typ}
        if norm: c['normalized'] = True
        if minmax: c['min'] = a.min(0)[:3].tolist(); c['max'] = a.max(0)[:3].tolist()
        self.acc.append(c); return len(self.acc) - 1

    def add(self, name, P, N, U, C):
        P = to_page(P); N = to_page(N); N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-9)
        s = float(np.abs(P).max())
        assert U.min() > -1e-3 and U.max() < 1.001, (name, U.min(), U.max())
        p = np.zeros((len(P), 4), np.int16); p[:, :3] = np.round(P / s * 32767)
        q = np.zeros((len(P), 4), np.int8); q[:, :3] = np.round(N * 127)
        u = np.round(np.clip(np.stack([U[:, 0], 1 - U[:, 1]], 1), 0, 1) * 65535).astype(np.uint16)
        key = np.concatenate([p[:, :3].astype(np.int32), q[:, :3].astype(np.int32), u.astype(np.int32), C.astype(np.int32)], 1)
        _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
        order = np.argsort(first); rank = np.empty_like(order); rank[order] = np.arange(len(order)); first = first[order]
        idx = rank[inv.ravel()]
        t = idx.reshape(-1, 3); t = t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
        idx = t.ravel().astype(np.uint16 if len(first) < 65535 else np.uint32)
        a = {'POSITION': self._put(p[first], 34962, 5122, 'VEC3', True, True), 'NORMAL': self._put(q[first], 34962, 5120, 'VEC3', True),
             'TEXCOORD_0': self._put(u[first], 34962, 5123, 'VEC2', True), 'COLOR_0': self._put(C[first].astype(np.uint8), 34962, 5121, 'VEC4', True)}
        i = self._put(idx.reshape(-1, 1), 34963, 5123 if idx.dtype == np.uint16 else 5125, 'SCALAR')
        self.meshes.append({'name': name, 'primitives': [{'attributes': a, 'indices': i}]})
        self.nodes.append({'name': name, 'mesh': len(self.meshes) - 1, 'scale': [s, s, s]})
        print(f'  {name}: {len(idx)//3} triangles, {len(first)} vertices')

    def save(self, file):
        for v in self.views: v.pop('_', None)
        j = {'asset': {'version': '2.0', 'generator': 'tools/models'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
             'scene': 0, 'scenes': [{'nodes': list(range(len(self.nodes)))}], 'nodes': self.nodes, 'meshes': self.meshes, 'accessors': self.acc, 'bufferViews': self.views,
             'buffers': [{'byteLength': len(self.bin) + (-len(self.bin) % 4)}]}
        b = json.dumps(j, separators=(',', ':')).encode(); b += b' ' * (-len(b) % 4); d = bytes(self.bin) + b'\0' * (-len(self.bin) % 4)
        p = os.path.join(OUT, file)
        with open(p, 'wb') as f:
            f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(b) + 8 + len(d)) + struct.pack('<II', len(b), 0x4E4F534A) + b + struct.pack('<II', len(d), 0x004E4942) + d)
        print(file, os.path.getsize(p), 'bytes')


def image(name, w, h, data=True):
    i = bpy.data.images.new(name, w, h, alpha=True, float_buffer=False)
    i.colorspace_settings.name = 'Non-Color' if data else 'sRGB'
    return i


def pixels(i):
    a = np.empty(i.size[0] * i.size[1] * 4, np.float32); i.pixels.foreach_get(a); return a.reshape(i.size[1], i.size[0], 4)


def save_webp(a, file, q=88, data=True):
    """a: (h, w, 3 or 4) floats, first row at the bottom, stored as they are."""
    h, w = a.shape[:2]
    i = image('out', w, h, data); f = np.ones((h, w, 4), np.float32); f[:, :, :a.shape[2]] = a; i.pixels.foreach_set(np.clip(f, 0, 1).ravel()); i.update()
    s = bpy.context.scene.render.image_settings; s.file_format = 'WEBP'; s.quality = q; s.color_mode = 'RGBA' if a.shape[2] == 4 else 'RGB'
    p = os.path.join(OUT, file); i.file_format = 'WEBP'; i.save(filepath=p, quality=q); print(file, os.path.getsize(p), 'bytes'); bpy.data.images.remove(i)


def pchip(xs, ys, x):
    """Monotone cubic through the points: profiles without overshoot."""
    xs = np.asarray(xs, float); ys = np.asarray(ys, float); h = np.diff(xs); d = np.diff(ys) / h; m = np.zeros_like(ys); m[0] = d[0]; m[-1] = d[-1]
    for i in range(1, len(xs) - 1):
        if d[i - 1] * d[i] > 0:
            a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i])
    x = np.asarray(x, float); i = np.clip(np.searchsorted(xs, x) - 1, 0, len(xs) - 2); t = (x - xs[i]) / h[i]; t2, t3 = t * t, t * t * t
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1]
