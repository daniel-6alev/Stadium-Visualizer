"""Far-away versions of the cars, made from the detailed ones -> assets/models/vehicles.glb (rewritten in place).

Blender's Decimate lets the border between two parts wander, so from a distance lamps grew over the paint and glass ran into the roof.
Here a corner only ever moves onto a neighbour, and only if paint, glass, lamps and texture seams keep their borders. The result uses
the detailed model's own corners, so it is just a second, shorter list of triangles. The bus has none: there is only one bus.

Plain Python, no packages:  python tools/models/car_lod.py      (run it after vehicles.py)
"""
import heapq, json, math, os, struct
from collections import defaultdict

FILE = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'models', 'vehicles.glb'))
CARS, GOAL = ('hatch', 'sedan', 'suv', 'van'), 1900   # triangles to aim for
MAX_ERR = .022 ** 2                                   # and how far (m) the surface may move at most


def sub(a, b): return (a[0] - b[0], a[1] - b[1], a[2] - b[2])
def cross(a, b): return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
def dot(a, b): return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def norm(a):
    l = math.sqrt(dot(a, a)) or 1e-12
    return (a[0] / l, a[1] / l, a[2] / l)


def shorten(P, tris, part):
    """P: point of every corner, tris: corner triples, part: colour of every corner. Returns fewer triples of the same corners."""
    ids = {}; pid = [ids.setdefault(p, len(ids)) for p in P]; X = [None] * len(ids)   # corners at the same place are one point
    for i, p in enumerate(P): X[pid[i]] = p
    T = {k: list(t) for k, t in enumerate(tris)}; at = defaultdict(set); Q = [[] for _ in X]

    def quad(v, n, d, w): Q[v].append((n[0], n[1], n[2], d, w))
    edges = defaultdict(list)
    for k, t in T.items():
        a, b, c = (X[pid[i]] for i in t); n = cross(sub(b, a), sub(c, a)); area = math.sqrt(dot(n, n)) / 2; n = norm(n)
        for i in t: at[pid[i]].add(k); quad(pid[i], n, -dot(n, a), 1)
        for i in range(3): edges[frozenset((pid[t[i]], pid[t[(i + 1) % 3]]))].append((k, n))
    for e, l in edges.items():   # where two parts meet, the border itself must stay in place, not only the surface
        if len(e) == 2 and len({part[T[k][0]] for k, _ in l}) > 1 or len(l) == 1:
            u, v = e; d = sub(X[v], X[u])
            for k, n in l:
                m = norm(cross(d, n))
                for q in e: quad(q, m, -dot(m, X[u]), 4)

    def cost(v, u):
        x = X[u]; return max((w * (n0 * x[0] + n1 * x[1] + n2 * x[2] + d) ** 2 for n0, n1, n2, d, w in Q[v]), default=0)

    def move(v, u):
        """the corner of u that takes over from each corner of v, or None if some border would break"""
        m = {}
        for k in at[v] & at[u]:
            t = T[k]; m[next(i for i in t if pid[i] == v)] = next(i for i in t if pid[i] == u)
        for k in at[v]:
            if next(i for i in T[k] if pid[i] == v) not in m: return None
        for k in at[v] - at[u]:   # no triangle may turn over or become a sliver
            t = T[k]; a, b, c = (X[pid[i]] for i in t); e, f, g = (X[u if pid[i] == v else pid[i]] for i in t)
            n0, n1 = cross(sub(b, a), sub(c, a)), cross(sub(f, e), sub(g, e))
            if dot(norm(n0), norm(n1)) < .55 or math.sqrt(dot(n1, n1)) < 1e-6: return None
        return m
    ver = [0] * len(X); H = []

    def push(v):
        for u in {pid[i] for k in at[v] for i in T[k]} - {v}: heapq.heappush(H, (cost(v, u) + 1e-9 * dot(sub(X[u], X[v]), sub(X[u], X[v])), v, u, ver[v], ver[u]))
    for v in range(len(X)): push(v)
    while H and len(T) > GOAL:
        c, v, u, a, b = heapq.heappop(H)
        if c > MAX_ERR: break
        if ver[v] != a or ver[u] != b or not at[v]: continue
        m = move(v, u)
        if m is None: continue
        near = {pid[i] for k in at[v] | at[u] for i in T[k]}
        for k in list(at[v]):
            if k in at[u]:
                for i in T[k]: at[pid[i]].discard(k)
                del T[k]
            else:
                T[k] = [m[i] if pid[i] == v else i for i in T[k]]; at[u].add(k)
        at[v] = set(); ver[v] += 1; ver[u] += 1; Q[u] = list({(round(q[0], 4), round(q[1], 4), round(q[2], 4), round(q[3], 4)): q for q in Q[u] + Q[v]}.values())
        near.discard(v)
        for w in near:
            if w != u: push(w)
        push(u)
    return [t for t in T.values()]


def main():
    d = open(FILE, 'rb').read(); n = struct.unpack_from('<I', d, 12)[0]; J = json.loads(d[20:20 + n]); B = d[28 + n:]; mesh = {m['name']: m['primitives'][0] for m in J['meshes']}
    scale = {o['name']: o['scale'] for o in J['nodes']}
    out = bytearray(); views, acc, meshes, nodes = [], [], [], []

    def raw(i): a = J['accessors'][i]; v = J['bufferViews'][a['bufferView']]; o = v.get('byteOffset', 0); return a, v, B[o:o + v['byteLength']]

    def put(a, v, b):
        while len(out) % 4: out.append(0)
        views.append({**v, 'byteOffset': len(out), 'byteLength': len(b)}); out.extend(b); acc.append({**a, 'bufferView': len(views) - 1}); return len(acc) - 1
    for name in (*CARS, 'bus'):
        p, s = mesh[name + '0'], scale[name + '0']; at = {k: put(*raw(i)) for k, i in p['attributes'].items()}; a, v, b = raw(p['indices']); fmt = {5123: 'H', 5125: 'I'}[a['componentType']]
        idx = struct.unpack(f'<{a["count"]}{fmt}', b); meshes.append({'name': name + '0', 'primitives': [{'attributes': at, 'indices': put(a, v, b)}]}); nodes.append({'name': name + '0', 'mesh': len(meshes) - 1, 'scale': s})
        if name == 'bus': continue
        q, qv, qb = raw(p['attributes']['POSITION']); st = qv.get('byteStride', 6); P = [tuple(c / 32767 * s[0] for c in struct.unpack_from('<3h', qb, i * st)) for i in range(q['count'])]
        _, cv, cb = raw(p['attributes']['COLOR_0']); col = [cb[i * cv.get('byteStride', 4)] for i in range(q['count'])]
        t = shorten(P, [idx[i:i + 3] for i in range(0, len(idx), 3)], col); f = [i for x in t for i in x]; print(name, len(idx) // 3, '->', len(t), 'triangles')
        meshes.append({'name': name + '1', 'primitives': [{'attributes': at, 'indices': put({**a, 'count': len(f)}, v, struct.pack(f'<{len(f)}{fmt}', *f))}]}); nodes.append({'name': name + '1', 'mesh': len(meshes) - 1, 'scale': s})
    while len(out) % 4: out.append(0)
    J.update(bufferViews=views, accessors=acc, meshes=meshes, nodes=nodes, buffers=[{'byteLength': len(out)}]); J['scenes'][0]['nodes'] = list(range(len(nodes)))
    j = json.dumps(J, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
    open(FILE, 'wb').write(struct.pack('<III', 0x46546C67, 2, 28 + len(j) + len(out)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(out), 0x004E4942) + out); print(os.path.getsize(FILE), 'bytes')


if __name__ == '__main__':
    main()
