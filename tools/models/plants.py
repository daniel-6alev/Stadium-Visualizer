"""Trees (linden, oak, birch, spruce), two bushes, grass tufts and flowers -> assets/models/plants.glb, leaves.webp, leaves-n.webp, bark.webp, bark-n.webp

Run with Blender's Python:  python tools/models/plants.py
Foliage is made of small cards. The picture on a card is a twig modelled leaf by leaf and rendered here with Cycles.
COLOR_0: r = light that reaches this spot inside the crown (ray traced), g = how much it moves in the wind, b = phase, a = height tint.
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *
from mathutils import Vector
from mathutils.bvhtree import BVHTree

R = np.random.default_rng(1948)
CELL = 512                     # 2 x 2 twigs on the leaf sheet
CELLS = dict(linden=(0, 0), oak=(1, 0), birch=(0, 1), spruce=(1, 1))
norm = lambda v: v / max(np.linalg.norm(v), 1e-9)


# ---------------------------------------------------------------- the twig pictures
def leaf(shape):
    """outline of one leaf: half widths along its length"""
    t = np.linspace(0, 1, 9)
    if shape == 'linden': w = .46 * np.sin(np.pi * t ** .62) * (1 - .15 * t)
    elif shape == 'birch': w = .36 * np.sin(np.pi * t ** .55) * (1 - .25 * t)
    else: w = .3 * np.sin(np.pi * t ** .9) * (1 + .38 * np.cos(t * 26))
    return t, np.maximum(w, .004)


def twig(kind):
    V, F, C = [], [], []

    def quad(a, b, c, d, col): n = len(V); V.extend([a, b, c, d]); F.append([n, n + 1, n + 2, n + 3]); C.append(col)

    def stick(p, q, w, col):
        d = norm(q - p); s = np.array([-d[1], d[0], 0]) * w; quad(p - s, p + s, q + s * .6, q - s * .6, col)

    def blade(p, a, L, tilt, col):
        t, w = leaf(kind); ca, sa = math.cos(a), math.sin(a); lift = tilt[0]; roll = tilt[1]; pts = []
        for ti, wi in zip(t, w):
            row = []
            for s in (-1, 0, 1):
                x = ti * L; y = s * wi * L; z = .14 * L * abs(s) * (wi / .4) - .35 * L * (ti - .3) ** 2 + lift * x + roll * y; row.append(np.array([p[0] + ca * x - sa * y, p[1] + sa * x + ca * y, p[2] + z]))
            pts.append(row)
        for i in range(len(t) - 1):
            for j in (0, 1): quad(pts[i][j], pts[i + 1][j], pts[i + 1][j + 1], pts[i][j + 1], col * (1.06 if j else .97))
    if kind == 'spruce':
        def branch(p, a, L, lv):
            q = p + np.array([math.cos(a), math.sin(a), 0]) * L; stick(p, q, .008 if lv else .014, np.array([.16, .11, .07])); n = int(L * 74)
            for i in range(n):
                t = (i + .3) / n; b = p + (q - p) * t
                for s in (-1, 1):
                    an = a + s * (.75 + .3 * R.random()); l = (.095 if lv else .08) * (1 - .35 * t) * (.8 + .4 * R.random()); g = .8 + .45 * R.random(); e = b + np.array([math.cos(an) * l, math.sin(an) * l, .03 * R.normal()]); stick(b, e, .0062, np.array([.10, .22, .11]) * g + (np.array([.05, .08, .0]) if t > .8 else 0))
            if lv < 1:
                for i in range(7):
                    t = .1 + i * .125
                    for s in (-1, 1): branch(p + (q - p) * t, a + s * .82, (.44 - .3 * t) * (.85 + .3 * R.random()), lv + 1)
        branch(np.array([0, -.47, 0.]), math.pi / 2, .9, 0)
    else:
        L, n = dict(linden=(.2, 58), oak=(.21, 56), birch=(.125, 104))[kind]; base = np.array(dict(linden=(.19, .34, .075), oak=(.17, .29, .07), birch=(.25, .38, .09))[kind])
        root = np.array([0, -.47, 0.]); tips = [(root, np.array([0, .32, .05]))]
        for a in np.linspace(-1.15, 1.15, 6): s = np.array([.0, -.3 + .25 * (1 - abs(a)), 0]); tips.append((s, s + np.array([math.sin(a) * .38, math.cos(a) * .42, .03])))
        for p, q in tips: stick(p, q, .006, np.array([.2, .14, .08]))
        k = 0
        while k < n:
            r = .44 * math.sqrt(R.random()); a = R.random() * 6.283; p = np.array([r * math.cos(a), r * math.sin(a) * .95 + .0, R.random() * .14 + .1 * (1 - r / .44)])
            out = math.atan2(p[1] + .25, p[0]) + R.normal() * .6; l = L * (.72 + .5 * R.random())
            tip = p[:2] + l * np.array([math.cos(out), math.sin(out)])
            if np.abs(tip).max() > .485 or np.abs(p[:2]).max() > .45: continue
            blade(p, out, l, (R.normal() * .25, R.normal() * .3), base * (.72 + .5 * R.random()) + np.array([.03, .015, 0]) * R.random()); k += 1
    return np.array(V), F, np.array(C)


def emit(name, geo_normal):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; N.clear(); e = N.new('ShaderNodeEmission'); o = N.new('ShaderNodeOutputMaterial'); nt.links.new(e.outputs[0], o.inputs[0])
    if geo_normal:
        g = N.new('ShaderNodeNewGeometry'); a = N.new('ShaderNodeVectorMath'); a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value = (.5,) * 3; a.inputs[2].default_value = (.5,) * 3; nt.links.new(g.outputs['Normal'], a.inputs[0]); nt.links.new(a.outputs[0], e.inputs[0])
    else: c = N.new('ShaderNodeVertexColor'); c.layer_name = 'Col'; nt.links.new(c.outputs[0], e.inputs[0])
    return m


def sheet(s):
    tmp = os.path.join(os.environ.get('TEMP', '/tmp'), 'twig'); s.render.film_transparent = True; s.render.resolution_x = s.render.resolution_y = CELL * 2; s.cycles.samples = 24
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = 2; co = link('c', cam); co.location = (.5, .5, 5); s.camera = co; objs = []
    for k, (i, j) in CELLS.items():
        V, F, C = twig(k); o = link(k, mesh(k, V, F)); o.location = (i, j, 0); a = o.data.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER'); c = np.ones((len(F) * 4, 4), np.float32); c[:, :3] = np.repeat(C, 4, 0); a.data.foreach_set('color', c.ravel()); o.data.polygons.foreach_set('use_smooth', np.ones(len(F), bool)); objs.append(o)
    s.view_settings.view_transform = 'Raw'; s.render.image_settings.file_format = 'PNG'; s.render.image_settings.color_mode = 'RGBA'; s.render.image_settings.color_depth = '16'; out = []
    for t, g in (('a', False), ('n', True)):
        m = emit(t, g)
        for o in objs: o.data.materials.clear(); o.data.materials.append(m)
        s.render.filepath = tmp + t + '.png'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(tmp + t + '.png'); im.colorspace_settings.name = 'Non-Color'; im.alpha_mode = 'CHANNEL_PACKED'; out.append(pixels(im)); os.remove(tmp + t + '.png')
    for o in objs: bpy.data.objects.remove(o)
    A, N = out; al = A[:, :, 3:]
    # spread the colours into the empty pixels, so that small mip levels keep green edges
    def bleed(x, w):
        x = x * w; tot = x.copy(); ww = w.copy(); h = CELL * 2; lv = [(x, w)]
        while h > 4: x = x.reshape(h // 2, 2, h // 2, 2, 3).sum((1, 3)); w = w.reshape(h // 2, 2, h // 2, 2, 1).sum((1, 3)); lv.append((x, w)); h //= 2
        r = lv[-1][0] / np.maximum(lv[-1][1], 1e-6)
        for x, w in lv[-2::-1]: r = np.repeat(np.repeat(r, 2, 0), 2, 1); k = np.clip(w, 0, 1); r = np.where(w > 0, x / np.maximum(w, 1e-6) * k + r * (1 - k), r)
        return r
    # PNG keeps straight alpha
    rgb = bleed(A[:, :, :3], al); srgb = np.where(rgb < .0031308, rgb * 12.92, 1.055 * np.maximum(rgb, 1e-6) ** (1 / 2.4) - .055)
    nm = N[:, :, :3] * 2 - 1; nm = np.where(nm[:, :, 2:] < 0, -nm, nm); nm = bleed(nm, al); nm /= np.maximum(np.linalg.norm(nm, axis=2, keepdims=True), 1e-6)
    save_webp(np.dstack([srgb, al]), 'leaves.webp', 82, False); save_webp(nm * .5 + .5, 'leaves-n.webp', 72)


def noise(w, h, fx, fy, o=4, seed=0):
    g = np.random.default_rng(seed); r = np.zeros((h, w)); k = .5
    for _ in range(o):
        a = g.random((fy, fx)); y = np.arange(h) * fy / h; x = np.arange(w) * fx / w; i, j = y.astype(int), x.astype(int); u, v = (x - j), (y - i)[:, None]; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v)
        q = lambda p, s: a[(i + p) % fy][:, (j + s) % fx]; r += k * ((q(0, 0) * (1 - u) + q(0, 1) * u) * (1 - v) + (q(1, 0) * (1 - u) + q(1, 1) * u) * v); fx *= 2; fy *= 2; k /= 2
    return r


def barks():
    """three columns: furrowed grey-brown, white birch, scaly spruce. Each wraps round the trunk and repeats upwards"""
    n = 256; A, H = [], []
    f = np.abs(noise(n, n, 12, 3, 4, 1) - .47) * 5; f = np.clip(f, 0, 1); c = np.array([.30, .24, .18]); A.append(c * (.45 + .75 * f[:, :, None]) * (.85 + .3 * noise(n, n, 6, 6, 3, 2)[:, :, None])); H.append(f)
    d = noise(n, n, 4, 26, 3, 3); m = np.clip((d - .58) * 14, 0, 1); b = np.clip((noise(n, n, 3, 3, 3, 4) - .56) * 9, 0, 1); m = np.maximum(m, b); A.append(np.array([.83, .81, .76]) * (1 - m[:, :, None] * .82) * (.9 + .15 * noise(n, n, 8, 30, 2, 5)[:, :, None])); H.append(1 - m * .6)
    f = np.clip((np.abs(noise(n, n, 9, 12, 3, 6) - .47) * 7), 0, 1); A.append(np.array([.33, .22, .16]) * (.5 + .7 * f[:, :, None])); H.append(f)
    save_webp(np.concatenate(A, 1), 'bark.webp', 72, False)
    out = []
    for h in H: gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 2.2; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 2.2; v = np.dstack([-gx, -gy, np.ones_like(h)]); out.append(v / np.linalg.norm(v, axis=2, keepdims=True) * .5 + .5)
    save_webp(np.concatenate(out, 1), 'bark-n.webp', 72)


# ---------------------------------------------------------------- plants
class Plant:
    def __init__(self): self.P, self.N, self.U, self.C = [], [], [], []

    def tri(self, p, n, u, c): self.P += p; self.N += n; self.U += u; self.C += c

    def arrays(self): return np.array(self.P, np.float32), np.array(self.N, np.float32), np.array(self.U, np.float32), np.clip(np.round(np.array(self.C) * 255), 0, 255).astype(np.uint8)


def limb(pl, pts, rad, seg, col, bend):
    """a tapering tube; col: bark column. v runs in units of 1.6 m and is wrapped by the shader (stored / 8)"""
    pts = np.array(pts); d = np.gradient(pts, axis=0); s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]); rings = []
    ref = np.array([1., 0, 0]) if abs(norm(d[0])[0]) < .8 else np.array([0, 1., 0])
    for p, t, r, l in zip(pts, d, rad, s):
        t = norm(t); a = norm(np.cross(t, ref)); b = np.cross(t, a); an = np.arange(seg + 1) * 2 * np.pi / seg; nr = np.cos(an)[:, None] * a + np.sin(an)[:, None] * b; rings.append((p + nr * r, nr, l))
    for i in range(len(rings) - 1):
        (p0, n0, l0), (p1, n1, l1) = rings[i], rings[i + 1]; w0, w1 = bend(pts[i]), bend(pts[i + 1])
        for j in range(seg):
            u0, u1 = (col + .01 + .98 * j / seg) / 3, (col + .01 + .98 * (j + 1) / seg) / 3; q = [(p0[j], n0[j], (u0, l0 / 12.8), w0), (p0[j + 1], n0[j + 1], (u1, l0 / 12.8), w0), (p1[j + 1], n1[j + 1], (u1, l1 / 12.8), w1), (p1[j], n1[j], (u0, l1 / 12.8), w1)]
            for t in ((0, 1, 2), (0, 2, 3)): pl.tri([q[k][0] for k in t], [q[k][1] for k in t], [q[k][2] for k in t], [(1, q[k][3], .5, 1) for k in t])


def card(pl, c, d, up, size, cell, nrm, ao, sway, ph, tint):
    """a twig card: grows from c along d; two halves folded a little, so that it is never seen as one flat plane"""
    d = norm(d); s = np.cross(d, up); s = norm(s) if np.linalg.norm(s) > 1e-3 else norm(np.cross(d, [1, 0, .1])); f = np.cross(s, d); i, j = CELLS[cell]; e = .012
    P = [c - d * .04 * size, c + d * .96 * size]; L = [p - s * size * .5 - f * size * .1 for p in P]; Q = [p + s * size * .5 - f * size * .1 for p in P]
    uv = lambda x, y: ((i + e + (1 - 2 * e) * x) / 2, (j + e + (1 - 2 * e) * y) / 2)
    for tri in (((L[0], (0, 0)), (P[0], (.5, 0)), (P[1], (.5, 1))), ((L[0], (0, 0)), (P[1], (.5, 1)), (L[1], (0, 1))), ((P[0], (.5, 0)), (Q[0], (1, 0)), (Q[1], (1, 1))), ((P[0], (.5, 0)), (Q[1], (1, 1)), (P[1], (.5, 1)))):
        pl.tri([v[0] for v in tri], [norm(nrm + .35 * norm(v[0] - c + 1e-6)) for v in tri], [uv(*v[1]) for v in tri], [(ao, sway * (.5 + .5 * v[1][1]), ph, tint) for v in tri])


def light(points, normals, cards, size, dim=.72):
    """how much sky each spot sees through the foliage: 40 rays, each leaf layer lets a part through"""
    V, F = [], []
    for c, d in cards:
        s = norm(np.cross(d, [0.1, .2, 1.])) * size * .36; n = len(V); V += [Vector(c - s), Vector(c + s), Vector(c + d * size * .8 + s), Vector(c + d * size * .8 - s)]; F.append((n, n + 1, n + 2, n + 3))
    T = BVHTree.FromPolygons(V, F); k = np.arange(40) + .5; z = 1 - k / 40 * 1.25; a = k * 2.3999632; D = np.stack([np.sqrt(np.maximum(1 - z * z, 0)) * np.cos(a), np.sqrt(np.maximum(1 - z * z, 0)) * np.sin(a), z], 1); out = []
    for p, n in zip(points, normals):
        tot = w = 0
        for d in D:
            g = 1.; o = Vector(p + d * .12)
            for _ in range(5):
                h = T.ray_cast(o, Vector(d))
                if h[0] is None: break
                g *= dim; o = h[0] + Vector(d) * .05
            k2 = max(d[2] + .3, .1); tot += g * k2; w += k2
        out.append(tot / w)
    return np.array(out)


def broad(G, name, kind, H, crown, n0, size, bark, trunk, lean=0., droop=0.):
    """crown: list of (x, y, z, radius) balls that the foliage fills"""
    B = np.array(crown); top = max(b[2] + b[3] for b in crown); low = min(b[2] - b[3] for b in crown); mid = np.array([0, 0, (top + low) / 2]); bend = lambda p: .22 * max(0, (p[2] - 1) / H) ** 1.5
    # skeleton: a trunk, a limb into each ball, and twigs out to its shell
    tp = [np.array([lean * (t ** 2) + .1 * math.sin(3 * t + 1) * t, .08 * math.sin(4 * t), t * (H * .72)]) for t in np.linspace(0, 1, 8)]; trk = lambda z: np.array([np.interp(z, [p[2] for p in tp], [p[k] for p in tp]) for k in range(3)])
    limbs = []
    for b in crown:
        c = b[:3]; z0 = max(H * .2, min(c[2] - b[3] * .75, H * .62)); a = trk(z0); m = (a + np.array(c)) / 2 + np.array([0, 0, -.12 * b[3]]); limbs.append([a, m, np.array(c)]);
        for _ in range(5): v = norm(R.normal(size=3) + [0, 0, .3]); limbs.append([np.array(c) - np.array([0, 0, .1]), np.array(c) + v * b[3] * .4 + [0, 0, .1], np.array(c) + v * b[3] * .82])
    # cards on the shells of the balls, not inside another ball
    cs, k = [], 0
    while len(cs) < n0 and k < 99999:
        k += 1; b = crown[R.integers(len(crown))] if R.random() < .5 else crown[int(np.argmax(R.random(len(crown)) ** (1 / B[:, 3] ** 2)))]; v = norm(R.normal(size=3)); v[2] = v[2] * .9 + .08; r = b[3] * (1 - .34 * R.random() ** 1.7); c = np.array(b[:3]) + v * r
        if any(np.linalg.norm(c - q[:3]) < q[3] * .66 for q in B): continue
        d = norm(v + R.normal(size=3) * .55 + [0, 0, -droop]); cs.append((c - d * size * .35, d))
    P0 = np.array([c + d * size * .4 for c, d in cs]); nr = np.array([norm(norm(p - mid) * .55 + .45 * norm(p - B[np.argmin(np.linalg.norm(p - B[:, :3], axis=1) - B[:, 3])][:3]) + [0, 0, .15]) for p in P0]); ao = light(P0, nr, cs, size); ao = np.clip((ao - ao.min()) / (np.percentile(ao, 92) - ao.min()), 0, 1) * .78 + .22
    for lv, (keep, grow, seg) in enumerate(((1, 1, 8), (.34, 1.62, 5), (.1, 2.75, 3))):
        T, W = Plant(), Plant(); n = max(int(n0 * keep), 20); lim = limbs if lv == 0 else [l for i, l in enumerate(limbs) if i % 6 == 0] if lv == 1 else []
        tr = tp if lv == 0 else tp[::2] + [tp[-1]] if lv == 1 else [tp[0], tp[4]]; rr = [trunk * (1.35 - .35 * min(1, p[2] / .5)) * (1 - .8 * p[2] / (H * .72)) for p in tr]; limb(W, tr, rr, seg, bark, bend)
        for i, l in enumerate(lim): r = trunk * (.42 if i % 6 == 0 or lv else .15); limb(W, l, [r, r * .7, r * .3], 5 if i % 6 == 0 and not lv else 3, bark, bend)
        # the coarser levels keep an even spread: farthest points first
        if lv:
            pick = [0]; dist = np.linalg.norm(P0 - P0[0], axis=1)
            while len(pick) < n: q = int(np.argmax(dist)); pick.append(q); dist = np.minimum(dist, np.linalg.norm(P0 - P0[q], axis=1))
        else: pick = range(len(cs))
        for q in pick:
            c, d = cs[q]; s2 = size * grow * (.85 + .3 * R.random()); c2 = P0[q] - d * s2 * .45; up = norm(nr[q] + R.normal(size=3) * .3)
            card(T, c2, d, up, s2, kind, nr[q], ao[q], .35 + .65 * min(1, max(0, P0[q][2] / H)), R.random(), .5 + .5 * (P0[q][2] - low) / (top - low))
        G.add(f'{name}{lv}L', *T.arrays()); G.add(f'{name}{lv}W', *W.arrays())


def spruce(G, H=9.):
    bend = lambda p: .16 * max(0, p[2] / H) ** 1.6; cs = []; tiers = 17
    for i in range(tiers):
        t = i / (tiers - 1); z = .9 + (H - 1.3) * t ** .92; r = 2.35 * (1 - t) ** .82 + .22; n = int(round(11 - 6 * t)); o = R.random() * 6.28
        for k in range(n):
            a = o + k * 6.283 / n + R.normal() * .12; L = r * (.86 + .28 * R.random()); d = np.array([math.cos(a), math.sin(a), -.22 - .2 * (1 - t) + .3 * t]); cs.append((np.array([0, 0, z]), norm(d), L, t))
    cs.append((np.array([0, 0, H - .75]), np.array([0, 0, 1.]), .85, 1.)); cs.append((np.array([0, 0, H - .8]), np.array([.12, 0, 1.]), .8, 1.))
    P0 = np.array([c + d * L * .62 for c, d, L, t in cs]); nr = np.array([norm([p[0], p[1], .55 * np.hypot(p[0], p[1]) + .25]) for p in P0]); ao = light(P0, nr, [(c + d * L * .2, d) for c, d, L, t in cs], 1.2, .66); ao = np.clip((ao - ao.min()) / (np.percentile(ao, 90) - ao.min()), 0, 1) * .72 + .28
    for lv in range(3):
        T, W = Plant(), Plant(); limb(W, [np.array([0, 0, z]) for z in ((0, .5, 2, 5, H - .5) if lv == 0 else (0, H - .6))], [.24, .17, .14, .08, .02] if lv == 0 else [.2, .02], (8, 5, 3)[lv], 2, bend)
        for q, (c, d, L, t) in enumerate(cs):
            tier = int(round((t) * (tiers - 1)))
            if lv == 1 and (q % 2) and t < .8: continue
            if lv == 2 and (q % (5 if t < .55 else 2)) and t < 1: continue   # the thin top needs its cards
            g = (1, 1.35, 2.)[lv]; up = np.array([0, 0, 1.]) if t < 1 else norm(np.array([R.normal(), R.normal(), 0])); w = L * (1.02 if lv == 0 else 1)
            n = T; i0 = len(T.P); card(T, c, d, up, w, 'spruce', nr[q], ao[q], .3 + .7 * t, R.random(), .45 + .55 * t)
            if lv or 1:   # wider than long: neighbours in a tier close up
                s = norm(np.cross(d, up)); m = c
                for k in range(i0, len(T.P)): x = np.dot(T.P[k] - m, s); T.P[k] = T.P[k] + s * x * (g * (1.0 + .25 * (1 - t)) - 1)
            if lv == 0 and t < .97: card(T, c + d * L * .12, norm(d + [0, 0, -.35]), up, w * .8, 'spruce', nr[q], ao[q] * .8, .3 + .6 * t, R.random(), .4 + .5 * t)
        # upright cards round the stem: seen from the side the branches are thin lines, and these fill the space between them
        for z0, n, o in ((.28, 3, 0.), (.6, 3, .5)):
            for k in range(n):
                a = (k + o) * math.pi / n; i0 = len(T.P); L = H * (1 - z0) + .15; b = np.array([0, 0, H * z0]); s = np.array([-math.sin(a), math.cos(a), 0]); card(T, b, np.array([0, 0, 1.]), np.array([math.cos(a), math.sin(a), 0]), L, 'spruce', np.array([0, 0, .6]), .62, .6, R.random(), .7)
                for q in range(i0, len(T.P)): side = np.dot(T.P[q], s); T.P[q] = T.P[q] - s * side * (.22 + .66 * (T.P[q][2] - b[2]) / L); T.N[q] = norm(s * side + [0, 0, .7])
        G.add(f'spruce{lv}L', *T.arrays()); G.add(f'spruce{lv}W', *W.arrays())


def bush(G, name, kind, w, h, n0, size):
    cs = []
    for _ in range(n0): v = norm(R.normal(size=3)); v[2] = abs(v[2]); c = v * [w, w, h] * (.62 + .3 * R.random()); d = norm(v + R.normal(size=3) * .5 + [0, 0, .35]); cs.append((c - d * size * .4, d))
    P0 = np.array([c + d * size * .4 for c, d in cs]); nr = np.array([norm(p / [w, w, h] + [0, 0, .3]) for p in P0]); ao = np.clip(light(P0, nr, cs, size) * 1.25, 0, 1) * np.clip(.45 + P0[:, 2] / h * .8, 0, 1)
    for lv, (keep, g) in enumerate(((1, 1), (.35, 1.65))):
        T = Plant()
        for q in range(0, n0, 1 if lv == 0 else 3): c, d = cs[q]; card(T, P0[q] - d * size * g * .45, d, norm(nr[q] + R.normal(size=3) * .4), size * g, kind, nr[q], ao[q], .25, R.random(), .6 + .4 * P0[q][2] / h)
        G.add(f'{name}{lv}L', *T.arrays())


def blades(G, name, n, h, spread, flower=0):
    """grass blades and flowers: plain triangles. COLOR_0.b above .5 marks petals (instance colour), below it is phase"""
    T = Plant()
    for _ in range(n):
        a, r = R.random() * 6.28, spread * math.sqrt(R.random()); p = np.array([r * math.cos(a), r * math.sin(a), 0]); an = R.random() * 6.28; w = .011 * (.8 + .5 * R.random()); s = np.array([math.cos(an), math.sin(an), 0]) * w; o = np.array([-math.sin(an), math.cos(an), 0]); L = h * (.55 + .6 * R.random()); b = (.25 + .5 * R.random()) * L
        q = [p, p + o * b * .3 + [0, 0, L * .6], p + o * b + [0, 0, L]]; nn = norm(np.array([0, 0, 1.]) + p * 2); ph = R.random() * .45; c0, c1, c2 = (.45, 0, ph, .4), (.85, .35, ph, .8), (1, 1, ph, 1)
        T.tri([q[0] - s, q[0] + s, q[1] + s * .8], [nn] * 3, [(0, 0)] * 3, [c0, c0, c1]); T.tri([q[0] - s, q[1] + s * .8, q[1] - s * .8], [nn] * 3, [(0, 0)] * 3, [c0, c1, c1]); T.tri([q[1] - s * .8, q[1] + s * .8, q[2]], [nn] * 3, [(0, 0)] * 3, [c1, c1, c2])
    for _ in range(flower):
        a, r = R.random() * 6.28, spread * .8 * math.sqrt(R.random()); z = h * (.8 + .5 * R.random()); p = np.array([r * math.cos(a), r * math.sin(a), 0]); t = p * 1.25 + [0, 0, z]; s = np.array([.005, 0, 0]); T.tri([p - s, p + s, t], [np.array([0, 0, 1.])] * 3, [(0, 0)] * 3, [(.6, 0, .2, .5), (.6, 0, .2, .5), (1, .8, .2, .8)])
        ax = norm(np.array([p[0] * 2, p[1] * 2, 1.]) + R.normal(size=3) * .2); u = norm(np.cross(ax, [1, 0, .1])); v = np.cross(ax, u); k0 = R.random(); rr = .034 * (.85 + .4 * R.random())
        for k in range(6): e = lambda k, r, l: t + (u * math.cos((k + k0) * 1.0472) + v * math.sin((k + k0) * 1.0472)) * r + ax * l; T.tri([t, e(k - .42, rr * .8, .008), e(k + .42, rr * .8, .008)], [ax] * 3, [(0, 0)] * 3, [(.75, .8, .9, 0), (1, .8, .9, 1), (1, .8, .9, 1)]); T.tri([e(k - .42, rr * .8, .008), e(k, rr * 1.25, .012), e(k + .42, rr * .8, .008)], [ax] * 3, [(0, 0)] * 3, [(1, .8, .9, 1)] * 3)
    G.add(name, *T.arrays())


def main():
    s = reset(); sheet(s); barks(); G = GLB()
    broad(G, 'linden', 'linden', 7.6, [(0, 0, 5.1, 2.0), (.95, .3, 4.0, 1.55), (-.85, .6, 4.1, 1.5), (-.1, -1.05, 3.9, 1.5), (.2, .2, 6.5, 1.25)], 330, 1.0, 0, .2)
    broad(G, 'oak', 'oak', 7.2, [(0, 0, 4.7, 1.9), (1.75, .2, 4.2, 1.45), (-1.6, .8, 4.3, 1.4), (-.5, -1.7, 4.1, 1.45), (.5, 1.65, 4.5, 1.35), (.1, -.1, 5.9, 1.45)], 360, 1.05, 0, .27, .15)
    broad(G, 'birch', 'birch', 8.6, [(0, 0, 4.1, 1.25), (.3, .2, 5.5, 1.15), (-.25, -.2, 6.8, .95), (.15, 0, 7.8, .65), (-.7, .5, 3.7, .8), (.75, -.45, 3.9, .8)], 270, .92, 1, .13, .2, .45)
    spruce(G)
    bush(G, 'bushA', 'linden', .85, 1.0, 74, .62); bush(G, 'bushB', 'birch', .7, .75, 64, .5)
    blades(G, 'grass', 15, .2, .17); blades(G, 'flower', 6, .15, .15, 4)
    G.save('plants.glb')


main()
