"""leitura e escrita mínima de .glb (sem dependência externa)"""
import json, struct, numpy as np
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4, MAT4=16)
class Glb:
    def __init__(s, path=None):
        s.j = dict(asset=dict(version='2.0', generator='Arena Split tools/personagens'), scene=0, scenes=[dict(nodes=[])], nodes=[], meshes=[], materials=[], accessors=[], bufferViews=[], buffers=[{}]); s.chunks = []; s.n = 0
        if path:
            b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; s.src = json.loads(b[20:20 + n]); s.bin = b[28 + n:]
    def read(s, i):
        a = s.src['accessors'][i]; v = s.src['bufferViews'][a['bufferView']]; k = NC[a['type']]; t = CT[a['componentType']]; o = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        sz = np.dtype(t).itemsize * k; st = v.get('byteStride', sz)
        if st == sz: r = np.frombuffer(s.bin, t, a['count'] * k, o).reshape(-1, k)
        else: r = np.stack([np.frombuffer(s.bin, t, k, o + q * st) for q in range(a['count'])])
        return r.copy()
    def view(s, data, target=None):
        b = data.tobytes() if hasattr(data, 'tobytes') else data; v = dict(buffer=0, byteOffset=s.n, byteLength=len(b))
        if target: v['target'] = target
        s.j['bufferViews'].append(v); s.chunks.append(b + b'\0' * (-len(b) % 4)); s.n += len(s.chunks[-1]); return len(s.j['bufferViews']) - 1
    def acc(s, a, typ, norm=False, target=34962, mm=False):
        a = np.ascontiguousarray(a); ct = {np.dtype(v): k for k, v in CT.items()}[a.dtype]; k = NC[typ]; n = a.size // k; a2 = a.reshape(n, k); st = a.dtype.itemsize * k
        if st % 4 and target == 34962: pad = np.zeros((n, st + (-st % 4)), np.uint8); pad[:, :st] = np.frombuffer(a2.tobytes(), np.uint8).reshape(n, st); vi = s.view(pad, target); s.j['bufferViews'][vi]['byteStride'] = pad.shape[1]
        else: vi = s.view(a2, target)
        d = dict(bufferView=vi, componentType=ct, count=n, type=typ)
        if norm: d['normalized'] = True
        if mm: d['min'] = [float(x) for x in a2.min(0)]; d['max'] = [float(x) for x in a2.max(0)]
        s.j['accessors'].append(d); return len(s.j['accessors']) - 1
    def save(s, path):
        s.j['buffers'] = [dict(byteLength=s.n)]; s.j = {k: v for k, v in s.j.items() if v != []}; js = json.dumps(s.j, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4); b = b''.join(s.chunks)
        with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(b)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(b), 0x004E4942) + b)
        return 28 + len(js) + len(b)
def rig(path):
    """juntas do esqueleto em repouso, nos eixos dos personagens (x, -frente, cima)"""
    g = Glb(path); sk = g.src['skins'][0]; ib = g.read(sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1).astype(float); J = {}
    for n, m in zip(sk['joints'], ib): p = np.linalg.inv(m)[:3, 3]; J[g.src['nodes'][n]['name'].split(':')[-1]] = np.array([p[0], -p[2], p[1]])
    return g, J
