"""Four generic cars and the team bus -> assets/models/vehicles.glb and vehicles-na.webp (normal map in red and green, AO in blue).

Run with Blender's Python:  python tools/models/vehicles.py      (pip package bpy 5.1, or blender -b -P)
Then run car_lod.py: it replaces the simplified cars made here with cleaner ones and leaves out the simplified bus.
The shapes are made up here; they copy no real make and carry no badge. COLOR_0.r is the part of the car (see PART).
"""
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import *

PART = dict(paint=0, glass=1, black=2, rubber=3, metal=4, head=5, tail=6, plate=7)
SIZE = 2048


def rbox(half, r, lines, fine=True):
    """A rounded box as a closed quad grid. lines: coordinates of the grid on each axis (metres). Returns points, faces, face centres and
    face axes before rounding, so that parts can be picked by where they lie on the plain box."""
    L = [np.unique(np.round(np.concatenate([np.asarray(l, float), [-h, h, -h + r, h - r] + ([-h + r * .45, h - r * .45] if fine else [])]), 4)) for l, h in zip(lines, half)]
    L = [l[(l >= -h - 1e-6) & (l <= h + 1e-6)] for l, h in zip(L, half)]
    ids, V, F, C, A = {}, [], [], [], []

    def vid(p):
        k = tuple(np.round(p, 4))
        if k not in ids: ids[k] = len(V); V.append(p)
        return ids[k]
    for ax in range(3):
        u, v = (ax + 1) % 3, (ax + 2) % 3
        for s in (-1, 1):
            for i in range(len(L[u]) - 1):
                for j in range(len(L[v]) - 1):
                    q = []
                    for a, b in ((0, 0), (1, 0), (1, 1), (0, 1)):
                        p = [0., 0., 0.]; p[ax] = s * half[ax]; p[u] = L[u][i + a]; p[v] = L[v][j + b]; q.append(tuple(p))
                    f = [vid(p) for p in q]
                    if s < 0: f.reverse()
                    F.append(f); C.append(np.mean(q, 0)); A.append((ax, s))
    V = np.array(V); h = np.array(half); inner = np.clip(V, -h + r, h - r); d = V - inner; n = np.linalg.norm(d, axis=1, keepdims=True)
    return inner + d / np.maximum(n, 1e-9) * r, F, np.array(C), A


def obj(name, V, F, M):
    return link(name, mesh(name, V, F, M))


def slots(o, mats):
    k = np.empty(len(o.data.polygons), np.int32); o.data.polygons.foreach_get('material_index', k)   # clear() forgets them
    o.data.materials.clear()
    for m in mats: o.data.materials.append(m)
    o.data.polygons.foreach_set('material_index', k)


def cut(o, cyl, mats):
    slots(cyl, mats)
    m = o.modifiers.new('cut', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.object = cyl; m.solver = 'EXACT'; apply(o, m); bpy.data.objects.remove(cyl)


def tube(name, x, y, z, r, w, part, seg=28):
    """cylinder across the car"""
    a = np.arange(seg) * 2 * np.pi / seg; V = [(x + s * w / 2, y + r * math.cos(t), z + r * math.sin(t)) for s in (-1, 1) for t in a]
    F = [[i, (i + 1) % seg, seg + (i + 1) % seg, seg + i] for i in range(seg)] + [list(range(seg))[::-1], list(range(seg, 2 * seg))]
    return obj(name, V, F, [part] * len(F))


def wheel(name, x, y, r, w, side, seg=20, spokes=5):
    """tyre and rim turned on a lathe; the rim's segments alternate between spoke and gap"""
    prof = [(-.5, .55), (-.5, .94), (-.4, 1.), (.4, 1.), (.5, .92), (.5, .7), (.42, .66), (.34, .2), (.4, .0)]
    a = np.arange(seg) * 2 * np.pi / seg; V, F, M = [], [], []
    for px, pr in prof: V += [(x + side * px * w, y + pr * r * math.cos(t), r + pr * r * math.sin(t)) for t in a]
    k = seg // spokes
    for i in range(len(prof) - 1):
        for j in range(seg):
            f = [i * seg + j, i * seg + (j + 1) % seg, (i + 1) * seg + (j + 1) % seg, (i + 1) * seg + j]
            F.append(f if side > 0 else f[::-1]); M.append(PART['rubber'] if i < 5 else PART['metal'] if i in (5, 7) or j % k < k * .55 else PART['black'])
    o = obj(name, V, F, M)
    if spokes: # sink the gaps between the spokes
        bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table()
        g = [f for f in bm.faces if f.material_index == PART['black']]
        r0 = bmesh.ops.extrude_face_region(bm, geom=g); vs = [v for v in r0['geom'] if isinstance(v, bmesh.types.BMVert)]
        bmesh.ops.translate(bm, vec=(-side * .035, 0, 0), verts=vs); bmesh.ops.delete(bm, geom=g, context='FACES'); bm.to_mesh(o.data); bm.free()
    return o


def small(name, c, half, r, part, rot=0):
    V, F, _, _ = rbox(half, r, [[], [], []], False); V = V.copy()
    if rot: V[:, 1:] = V[:, 1:] @ np.array([[math.cos(rot), math.sin(rot)], [-math.sin(rot), math.cos(rot)]])
    return obj(name, V + np.array(c), F, [part] * len(F))


def car(name, p, mats):
    yf, yr, W, zb = p['yf'], p['yr'], p['W'], .2
    Lh = (yf - yr) / 2; ym = (yf + yr) / 2; dk = lambda y: pchip(*zip(*p['deck']), y)
    # ---- body: a rounded box, bent to the deck line, the plan and the slope of nose and tail
    H = .5; zl = lambda f: f * 2 * H - H
    X = [0, .3 * W, .5 * W, .62 * W, -.3 * W, -.5 * W, -.62 * W, .8 * W, -.8 * W]; Y = np.linspace(-Lh, Lh, 15); Z = [zl(f) for f in (.12, .3, .5, .62, .7, .84)]
    V, F, C, A = rbox((W, Lh, H), .11, [X, Y, Z]); U = V.copy()
    y = V[:, 1]; e = np.abs(y) / Lh; zz = V[:, 2] + H
    y2 = y * (1 - p.get('plan', .055) * (np.abs(V[:, 0]) / W) ** 2.6 * e ** 5)
    front = np.clip((y / Lh - .7) / .3, 0, 1); back = np.clip((-y / Lh - .7) / .3, 0, 1)
    y2 -= front * p.get('nose', .1) * np.clip(zz - .55, 0, 1) ** 1.3 * 2 + front * .05 * np.clip(.25 - zz, 0, 1) * 4
    y2 += back * p.get('tail', .06) * np.clip(zz - .5, 0, 1) * 2 + back * .05 * np.clip(.25 - zz, 0, 1) * 4
    top = dk(y2 + ym); U[:, 1] = y2 + ym; U[:, 2] = zb + zz * (top - zb)
    # sides: fullest at the wheels, pulled in at the sill and the shoulder, with a crease under the windows
    U[:, 0] = V[:, 0] * (1 - .05 * e ** 4) * (1 - .05 * np.clip((zz - .55) / .45, 0, 1) ** 2 - .035 * np.clip((.3 - zz) / .3, 0, 1) ** 1.5) + np.sign(V[:, 0]) * .012 * np.exp(-((zz - .72) / .05) ** 2) * (np.abs(V[:, 0]) > W * .8)
    U[:, 2] += .035 * (1 - (V[:, 0] / W) ** 2) * (zz > .9)
    M = []
    for c, (ax, s) in zip(C, A):
        f = (c[2] + H) / (2 * H); x = abs(c[0]) / W; m = 'paint'
        if ax == 2 and s < 0: m = 'black'
        elif f < .12: m = 'black'
        elif ax == 1 and s > 0:
            if .62 < f < .84 and x > .5: m = 'head'
            elif .3 < f < (.7 if p.get('grille', 1) else .5) and x < .62 and not (.5 < f < .62 and p.get('grille', 1) == 1): m = 'black'
        elif ax == 1 and s < 0:
            if .62 < f < .84 and x > p.get('tl', .5): m = 'tail'
            elif f < .3 and x < .8: m = 'black'
        elif ax == 0 and .62 < f < .84 and c[1] > Lh * .92: m = 'head'
        elif ax == 0 and .62 < f < .84 and c[1] < -Lh * .92: m = 'tail'
        M.append(PART[m])
    body = obj(name, U, F, M); slots(body, mats)
    r = p['r']
    for ya in p['axles']:
        for s in (-1, 1): cut(body, tube('c', s * W, ya, r, r + .055, .5, PART['black']), mats)
    # ---- cabin
    g0, g1, g2, g3, hw, rw = p['cab']   # base back, base front, roof back, roof front, half width below and above
    hh = .5; side = p['win']; ys = lambda y: (y - g0) / (g1 - g0) * 2 - 1
    gy = sorted({ys(v) for w in side for v in w} | {-.7, -.35, 0, .35, .7})
    V, F, C, A = rbox((1, 1, hh), .085, [[-.87, -.45, 0, .45, .87], gy, [-.4, .36, .42]]); U = V.copy(); t = np.clip(V[:, 2] + hh, 0, 1); b = V[:, 1]
    yb = g0 + (b + 1) / 2 * (g1 - g0); yt = g2 + (b + 1) / 2 * (g3 - g2); U[:, 1] = yb + (yt - yb) * t - np.where(b > 0, .1, -.05) * V[:, 0] ** 2 * np.abs(b) ** 3
    U[:, 0] = V[:, 0] * (hw + (rw - hw) * t ** 1.15); z0 = dk(yb) - .07; z1 = pchip(*zip(*p['roof']), yt); U[:, 2] = z0 + (z1 - z0) * t + .03 * (1 - V[:, 0] ** 2) * (t > .9)
    M = []
    for c, (ax, s) in zip(C, A):
        f = c[2] + hh; m = 'paint'; yy = g0 + (c[1] + 1) / 2 * (g1 - g0)
        if ax == 1 and abs(c[0]) < .87 and .1 < f < .92: m = 'glass' if s > 0 or p.get('rear', 1) else 'paint'
        elif ax == 0 and .1 < f < .86 and any(a < yy < b2 for a, b2 in side): m = 'glass'
        elif ax == 0 and .1 < f < .86 and side[0][0] < yy < side[-1][1]: m = 'black'
        M.append(PART[m])
    parts = [body, obj('cab', U, F, M)]
    # ---- small parts
    ym1 = side[-1][1] - .12; zm = float(dk(ym1)) + .1
    for s in (-1, 1):
        parts += [small('mir', (s * (W + .07), ym1, zm), (.1, .06, .075), .04, PART['paint']), small('mirg', (s * (W + .07), ym1 - .056, zm), (.08, .008, .055), .006, PART['glass'])]
        for yh in p['handles']: parts.append(small('h', (s * (W * .985), yh, p['zh']), (.018, .09, .014), .01, PART['paint']))
        for ya in p['axles']: parts.append(wheel('w', s * (W - .125), ya, r, .23, s))
        if p.get('rails'): parts.append(small('rail', (s * rw * .86, (g2 + g3) / 2, p['rails']), (.02, (g3 - g2) * .4, .018), .012, PART['metal']))
    parts += [small('pl', (0, yf + .012 - .0, .47), (.26, .012, .057), .006, PART['plate']), small('pl', (0, yr - .012, p.get('zp', .62)), (.26, .012, .057), .006, PART['plate'])]
    for q in parts: slots(q, mats)
    return join(parts, name)


CARS = {
    'hatch': dict(yf=1.98, yr=-1.98, W=.88, r=.315, axles=(1.22, -1.24), deck=[(-1.98, .98), (-1.5, 1.0), (.2, .95), (.85, .93), (1.5, .84), (1.98, .7)],
                  cab=(-1.93, 1.12, -1.55, .28, .8, .6), roof=[(-1.6, 1.4), (-.8, 1.48), (-.1, 1.49), (.3, 1.44)], win=[(-1.5, -.98), (-.92, -.1), (-.03, .82)], handles=(-.72, .2), zh=.84, zp=.78, tl=.6,
                  doors=[-.98, -.06, .92]),
    'sedan': dict(yf=2.28, yr=-2.28, W=.91, r=.325, axles=(1.38, -1.38), deck=[(-2.28, .93), (-1.9, 1.0), (-1.2, .98), (.3, .93), (1.05, .92), (1.8, .82), (2.28, .68)],
                  cab=(-1.72, 1.2, -.98, .3, .81, .59), roof=[(-1.0, 1.36), (-.4, 1.44), (0, 1.45), (.32, 1.41)], win=[(-1.42, -.98), (-.92, -.06), (.01, .88)], handles=(-.68, .25), zh=.83, zp=.66, tl=.5, grille=2,
                  doors=[-.98, -.02, 1.0]),
    'suv': dict(yf=2.2, yr=-2.2, W=.94, r=.365, axles=(1.34, -1.34), deck=[(-2.2, 1.12), (-1.6, 1.14), (.3, 1.1), (1.0, 1.08), (1.75, 1.0), (2.2, .86)],
                cab=(-2.14, 1.2, -1.86, .42, .86, .68), roof=[(-1.9, 1.6), (-1.0, 1.7), (0, 1.71), (.45, 1.66)], win=[(-1.86, -1.12), (-1.05, -.1), (-.02, .94)], handles=(-.78, .22), zh=.97, zp=.84, tl=.62, rails=1.74, plan=.045,
                doors=[-1.08, -.06, 1.04]),
    'van': dict(yf=2.32, yr=-2.32, W=.95, r=.34, axles=(1.5, -1.42), deck=[(-2.32, 1.12), (-1.5, 1.12), (.6, 1.1), (1.4, 1.06), (1.95, .97), (2.32, .8)],
                cab=(-2.29, 1.72, -2.2, .86, .87, .76), roof=[(-2.25, 1.86), (-1.2, 1.92), (.3, 1.91), (.9, 1.84)], win=[(.5, 1.36)], rear=1, handles=(-.75, .62), zh=.98, zp=.8, tl=.72, plan=.045, nose=.07,
                doors=[-.85, .42, 1.42]),
}


def bus(mats):
    W, Lh, zb, zt = 1.35, 6.28, .34, 3.56; H = (zt - zb) / 2
    zs = [v - zb - H for v in (.62, .8, 1.02, 1.3, 1.42, 2.95, 3.0, 3.38)]
    V, F, C, A = rbox((W, Lh, H), .13, [[0, .5, -.5, .75, -.75, 1.12, -1.12], np.linspace(-6, 6, 13), zs]); U = V.copy(); z = V[:, 2] + H + zb; e = np.clip((V[:, 1] / Lh - .9) / .1, 0, 1); b = np.clip((-V[:, 1] / Lh - .9) / .1, 0, 1)
    U[:, 1] -= e * (.19 * np.clip(z - 1.25, 0, 3) + .16 * (V[:, 0] / W) ** 2 + .1 * np.clip(.9 - z, 0, 1)); U[:, 1] += b * (.05 * np.clip(z - 1.2, 0, 3) + .08 * (V[:, 0] / W) ** 2); U[:, 2] = z
    M = []
    for c, (ax, s) in zip(C, A):
        f = c[2] + H + zb; x = abs(c[0]); m = 'paint'
        if (ax == 2 and s < 0) or f < .62: m = 'black'
        elif ax == 1 and s > 0: m = 'glass' if f > 1.42 and f < 3.38 and x < 1.3 else 'head' if 1.02 < f < 1.3 and x > .75 else 'black' if .8 < f < 1.3 and x < .5 else 'paint'
        elif ax == 1: m = 'glass' if 1.42 < f < 2.95 and x < 1.12 else 'tail' if 1.02 < f < 1.42 and x > .75 else 'black' if .8 < f < 1.02 and x < .75 else 'paint'
        M.append(PART[m])
    o = obj('bus', U, F, M); slots(o, mats)
    for ya in (4.2, -3.2, -4.6):
        for s in (-1, 1): cut(o, tube('c', s * W, ya, .52, .62, .8, PART['black'], 32), mats)
    parts = [o]
    for s in (-1, 1):
        for ya in (4.2, -3.2, -4.6): parts.append(wheel('w', s * (W - .2), ya, .52, .34, s, 24, 8))
        parts += [small('arm', (s * 1.42, 6.05, 3.02), (.1, .03, .03), .015, PART['black']), small('mir', (s * 1.6, 6.08, 2.72), (.11, .07, .3), .05, PART['black']), small('mg', (s * 1.6, 6.005, 2.72), (.09, .008, .27), .006, PART['glass'])]
        for k in (-.5, .5): parts.append(small('wip', (k, 6.1, 1.62), (.36, .012, .012), .008, PART['black'])) if s > 0 else None
    parts += [small('ac', (0, -1.6, 3.62), (.85, 1.3, .13), .09, PART['paint']), small('ac2', (0, 2.4, 3.6), (.48, .65, .1), .07, PART['paint']), small('pl', (0, 6.3, .72), (.26, .015, .057), .006, PART['plate'])]
    for q in parts: slots(q, mats)
    return join(parts, 'bus')


# ---- what the paintwork's normal map shows: gaps around doors, bonnet, boot, flaps
def grooves(p):
    """segments (axis of the surface, a0, b0, a1, b1): side view uses (y, z), top and end views (x, y) and (x, z)"""
    s = []
    if p is None:  # bus: panel joints
        s += [('x', -6, 1.0, 6, 1.0)] + [('x', y, .62, y, 1.0) for y in (-5.6, -2.2, -.9, .4, 1.7, 3.0)] + [('y', -1.2, 1.42, 1.2, 1.42), ('z', -1.2, -4, 1.2, -4), ('z', -1.2, 0, 1.2, 0), ('z', -1.2, 4, 1.2, 4)]
        return s
    d = p['doors']; zt = p['zh'] + .1; zs = .36
    for a, b in zip(d, d[1:]): s += [('x', a, zs, a, zt + .1), ('x', b, zs, b, zt + .1), ('x', a, zs, b, zs)]
    s += [('x', p['axles'][1] - .1, .8, p['axles'][1] + .08, .8), ('x', p['axles'][1] - .1, .8, p['axles'][1] - .1, .92), ('x', p['axles'][1] + .08, .8, p['axles'][1] + .08, .92)]
    w = p['W'] * .8; y0 = p['cab'][1] - .02; y1 = p['yf'] - .12
    s += [('z', -w, y0, -w * .93, y1), ('z', w, y0, w * .93, y1), ('z', -w * .93, y1, w * .93, y1)]
    s += [('y', -w * .8, .42, w * .8, .42), ('y', -w * .95, .56, -w * .95, .95), ('y', w * .95, .56, w * .95, .95)]
    return s


def bake_material(name, segs, img):
    m = bpy.data.materials.new(name); m.use_nodes = True; nt = m.node_tree; N = nt.nodes; N.clear(); K = nt.links.new

    def mt(op, a, b=0., c=None):
        n = N.new('ShaderNodeMath'); n.operation = op
        for i, v in enumerate((a, b, c)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: K(v, n.inputs[i])
        return n.outputs[0]
    geo = N.new('ShaderNodeNewGeometry'); P = N.new('ShaderNodeSeparateXYZ'); K(geo.outputs['Position'], P.inputs[0]); Q = N.new('ShaderNodeSeparateXYZ'); K(geo.outputs['Normal'], Q.inputs[0])
    dep = None
    for ax, a0, b0, a1, b1 in segs:
        a, b, n = {'x': ('Y', 'Z', 'X'), 'y': ('X', 'Z', 'Y'), 'z': ('X', 'Y', 'Z')}[ax]; L = max(math.hypot(a1 - a0, b1 - b0), 1e-6); ux, uy = (a1 - a0) / L, (b1 - b0) / L
        px, py = mt('SUBTRACT', P.outputs[a], a0), mt('SUBTRACT', P.outputs[b], b0); t = mt('ADD', mt('MULTIPLY', px, ux), mt('MULTIPLY', py, uy)); q = mt('ABSOLUTE', mt('SUBTRACT', mt('MULTIPLY', px, uy), mt('MULTIPLY', py, ux)))
        over = mt('MAXIMUM', mt('SUBTRACT', mt('ABSOLUTE', mt('SUBTRACT', t, L / 2)), L / 2), 0.); d = mt('SQRT', mt('ADD', mt('MULTIPLY', q, q), mt('MULTIPLY', over, over)))
        g = mt('MULTIPLY', mt('MAXIMUM', mt('SUBTRACT', 1., mt('DIVIDE', d, .013)), 0.), mt('GREATER_THAN', mt('ABSOLUTE', Q.outputs[n]), .62))
        dep = g if dep is None else mt('MAXIMUM', dep, g)
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 1; bp.inputs['Distance'].default_value = .012; K(mt('SUBTRACT', 1., dep), bp.inputs['Height'])
    b = N.new('ShaderNodeBsdfDiffuse'); K(bp.outputs[0], b.inputs['Normal']); o = N.new('ShaderNodeOutputMaterial'); K(b.outputs[0], o.inputs[0])
    t = N.new('ShaderNodeTexImage'); t.image = img; N.active = t; t.select = True
    return m


def main():
    s = reset(); mats = [bpy.data.materials.new(k) for k in PART]; O = {k: car(k, p, mats) for k, p in CARS.items()}; O['bus'] = bus(mats)
    for k, o in O.items(): smooth(o, 36)
    # one sheet of UVs for everything; the bus gets less room for each metre than the cars
    for k, o in O.items():
        active(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=math.radians(58), island_margin=0, area_weight=.3); bpy.ops.object.mode_set(mode='OBJECT')
    objs = list(O.values()); active(objs[0], objs[1:]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=.0022, margin_method='FRACTION', rotate=True); bpy.ops.object.mode_set(mode='OBJECT')
    inrm, iao = image('nrm', SIZE, SIZE), image('ao', SIZE, SIZE)
    # ground, so that the sills and wheels darken towards it
    g = link('ground', mesh('ground', [(-8, -9, 0), (8, -9, 0), (8, 9, 0), (-8, 9, 0)], [[0, 1, 2, 3]])); nrm = np.full((SIZE, SIZE, 3), (.5, .5, 1), np.float32); occ = np.zeros((SIZE, SIZE), np.float32)
    s.render.bake.margin = 6
    for k, o in O.items():
        for q in O.values(): q.hide_render = q is not o
        segs = grooves(CARS.get(k)); mn = bake_material('n' + k, segs, inrm); s.cycles.samples = 4; slots(o, [mn] * len(PART)); active(o)
        bpy.ops.object.bake(type='NORMAL', use_clear=True); a = pixels(inrm)[:, :, :3]; k2 = np.abs(a - (.5, .5, 1)).max(2) > .004; nrm[k2] = a[k2]; ma = bake_material('a' + k, segs[:1], iao); s.cycles.samples = 48; slots(o, [ma] * len(PART)); bpy.ops.object.bake(type='AO', use_clear=True); occ = np.maximum(occ, pixels(iao)[:, :, 0]); slots(o, mats)
    im = np.dstack([nrm[:, :, 0], nrm[:, :, 1], occ])
    save_webp(im, 'vehicles-na.webp', 86)
    G = GLB()

    def part(m, poly, loops, vidx):
        mi = np.empty(len(m.polygons), np.int32); m.polygons.foreach_get('material_index', mi); c = np.full((len(poly), 4), 255, np.uint8); c[:, 0] = mi[poly]; return c
    for k, o in O.items():
        G.add(k + '0', *corners(o, part))
        c = o.copy(); c.data = o.data.copy(); link_ = bpy.context.collection.objects.link(c); d = c.modifiers.new('d', 'DECIMATE'); d.ratio = .16 if k != 'bus' else .22; d.use_collapse_triangulate = True; apply(c, d); smooth(c, 50); G.add(k + '1', *corners(c, part)); bpy.data.objects.remove(c)
    G.save('vehicles.glb')
    if '--blend' in sys.argv: bpy.ops.wm.save_as_mainfile(filepath=sys.argv[sys.argv.index('--blend') + 1])


main()
