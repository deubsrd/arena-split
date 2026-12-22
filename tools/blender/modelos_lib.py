# Arena Split - biblioteca de modelagem (perfis arredondados, chanfros, oclusão assada por vértice)
# Usada por modelos.py. Eixos no Blender: X direita, Y frente (cano / frente do carro), Z cima.
# Cada objeto sai com 2 materiais: "Tinta" (o jogo multiplica pela cor que quiser) e "Fixo" (cor do vértice).
import bpy, bmesh, math
from mathutils import Vector, Matrix, Euler
from mathutils.bvhtree import BVHTree

TINTA, FIXO, TPOL = 0, 1, 2      # TPOL = tinta sobre polímero (mesma cor da arma, outro material)
# classe de material das armas e mãos: vai no alfa da cor do vértice (classe * 16 + desgaste da aresta, 0 a 15).
# A tabela de rugosidade e metal de cada classe fica em gfx-armas.js. Objetos p_* saem com alfa 1 (sem classe).
PINT, ACO, ACOB, POLI, MAD, BOR, FURO, LENTE, LUVA, MANGA, VERDE, LATAO, MARCA = range(13)
CLS = {}
W = (1, 1, 1)
CFG = {'low': False}
MAT = []
def init():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MAT[:] = [bpy.data.materials.new('Tinta'), bpy.data.materials.new('Fixo')]
def hx(h): return ((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255)
def rad3(r): return Euler(tuple(math.radians(a) for a in r)).to_matrix().to_4x4()

def fillet(pts, r=.006, n=3, closed=True):
    """arredonda os cantos de um perfil 2D; ponto (a, b) ou (a, b, raio)"""
    if CFG['low']: n = 1
    out = []; N = len(pts)
    for i in range(N):
        p = pts[i]; rr = p[2] if len(p) > 2 else r; P = Vector(p[:2])
        if not closed and (i == 0 or i == N - 1): out.append((P.x, P.y)); continue
        A = Vector(pts[i - 1][:2]) - P; B = Vector(pts[(i + 1) % N][:2]) - P
        if rr <= 0 or A.length < 1e-6 or B.length < 1e-6: out.append((P.x, P.y)); continue
        d = min(rr, A.length * .45, B.length * .45); a = P + A.normalized() * d; b = P + B.normalized() * d
        for k in range(n + 1):
            t = k / n; q = a.lerp(P, t).lerp(P.lerp(b, t), t); out.append((q.x, q.y))
    return out
def strip(path, t, r=0, n=3):
    """faixa fina ao longo de um caminho aberto (guarda-mato, alça, gatilho)"""
    P = [Vector(p[:2]) for p in (fillet(path, r, n, closed=False) if r else path)]; L = []; R = []
    for i, p in enumerate(P):
        d = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); nrm = Vector((-d.y, d.x)) * t / 2
        L.append(tuple(p + nrm)); R.append(tuple(p - nrm))
    return L + R[::-1]
def arc(cx, cy, r, a0, a1, n=8):
    if CFG['low']: n = max(2, n // 2)
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]
def curved(y0, z0, length, width, bend, n=6, ang=0, taper=1):
    """perfil de carregador curvo: desce `length` a partir de (y0, z0), avançando `bend` para a frente"""
    if CFG['low']: n = 3
    F = []; B = []
    for i in range(n + 1):
        t = i / n; c = Vector((y0 + bend * t * t + math.tan(math.radians(ang)) * length * t, z0 - length * t))
        d = Vector((2 * bend * t + math.tan(math.radians(ang)) * length, -length)).normalized(); nr = Vector((-d.y, d.x)) * width / 2 * (1 + (taper - 1) * t)
        F.append(tuple(c - nr)); B.append(tuple(c + nr))
    return F + B[::-1]

class Model:
    def __init__(s, name): s.name = name; s.parts = []; s.extra = {}
    def _fin(s, bm, loc=(0, 0, 0), rot=(0, 0, 0), col=W, mat=FIXO, pre=None):
        M = Matrix.Translation(Vector(loc)) @ rad3(rot)
        if pre is not None: M = M @ pre
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts)
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        c = CLS.get(col, POLI) if mat == FIXO else POLI if mat == TPOL else PINT
        if callable(col): s.parts.append((bm, col, FIXO, c)); return s
        s.parts.append((bm, col if isinstance(col, tuple) else hx(col), FIXO if mat == FIXO else TINTA, c)); return s
    def _bev(s, bm, edges, off, seg):
        if CFG['low']:
            if off < .03: return
            seg = 1
        if off > 0 and edges:
            bm.edges.index_update(); ix = [k.index for k in edges]
            e = bm.faces.layers.int.new('e'); bm.edges.ensure_lookup_table(); edges = [bm.edges[k] for k in ix]      # criar a camada invalida as referências
            r = bmesh.ops.bevel(bm, geom=edges, offset=off, segments=seg, affect='EDGES', profile=.5, clamp_overlap=True)
            for f in r['faces']:
                if f.is_valid: f[e] = 1
    def box(s, size, loc, col=W, mat=FIXO, bevel=.004, seg=1, rot=(0, 0, 0), taper=None, d=0):
        if d and CFG['low']: return s
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            v.co.x *= size[0]; v.co.y *= size[1]; v.co.z *= size[2]
            if taper and v.co.z > 0: v.co.x *= taper[0]; v.co.y *= taper[1]
        s._bev(bm, bm.edges[:], min(bevel, min(size) * .45), seg); return s._fin(bm, loc, rot, col, mat)
    def cyl(s, r, length, loc, col=W, mat=FIXO, axis='y', seg=12, bevel=.003, r2=None, rot=(0, 0, 0), bseg=1, d=0):
        if d and CFG['low']: return s
        if CFG['low']: seg = max(6, seg // 2)
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=length)
        R = {'z': (0, 0, 0), 'y': (-90, 0, 0), 'x': (0, 90, 0)}[axis]
        if bevel > 0: s._bev(bm, [e for e in bm.edges if any(len(f.verts) > 4 for f in e.link_faces)], min(bevel, min(r, r2 if r2 else r) * .4, length * .4), bseg)
        return s._fin(bm, loc, rot, col, mat, pre=rad3(R))
    def prism(s, prof, width, loc=(0, 0, 0), col=W, mat=FIXO, bevel=.004, seg=2, rot=(0, 0, 0), r=None, n=3, top=False, d=0, x=0, wfn=None):
        """perfil lateral (y, z) extrudado em X; top=True: perfil visto de cima (x, y) extrudado em Z. wfn(y, z) -> fator de largura"""
        if d and CFG['low']: return s
        if r is not None: prof = fillet(prof, r, n)
        prof = [p[:2] for p in prof]; N = len(prof); bm = bmesh.new()
        A = [bm.verts.new((-width / 2, p[0], p[1])) for p in prof]; B = [bm.verts.new((width / 2, p[0], p[1])) for p in prof]
        if wfn:
            for v in A + B: v.co.x *= wfn(v.co.y, v.co.z)
        fa = bm.faces.new(A[::-1]); fb = bm.faces.new(B)
        for i in range(N): bm.faces.new((A[i], A[(i + 1) % N], B[(i + 1) % N], B[i]))
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        s._bev(bm, list(set(fa.edges[:] + fb.edges[:])), min(bevel, width * .45), seg)
        pre = Matrix(((0, 1, 0, 0), (0, 0, 1, 0), (1, 0, 0, 0), (0, 0, 0, 1))) if top else None
        return s._fin(bm, (loc[0] + x, loc[1], loc[2]), rot, col, mat, pre=pre)
    def torus(s, R, r, loc, col=W, mat=FIXO, axis='z', seg=14, rseg=6, rot=(0, 0, 0), d=0, a=360):
        if d and CFG['low']: return s
        if CFG['low']: seg = max(6, seg // 2); rseg = 4
        bm = bmesh.new(); ring = [bm.verts.new((R + r * math.cos(k * 2 * math.pi / rseg), 0, r * math.sin(k * 2 * math.pi / rseg))) for k in range(rseg)]
        for i in range(rseg): bm.edges.new((ring[i], ring[(i + 1) % rseg]))
        bmesh.ops.spin(bm, geom=bm.verts[:] + bm.edges[:], angle=math.radians(a), steps=max(3, int(seg * a / 360)), axis=(0, 0, 1), cent=(0, 0, 0))
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
        if a < 360: bmesh.ops.holes_fill(bm, edges=bm.edges[:])
        R_ = {'z': (0, 0, 0), 'y': (-90, 0, 0), 'x': (0, 90, 0)}[axis]
        return s._fin(bm, loc, rot, col, mat, pre=rad3(R_))
    def lathe(s, prof, loc, col=W, mat=FIXO, seg=20, d=0):
        """sólido de revolução em torno de Y; prof = anel fechado de (raio, y): serve para tubo oco"""
        if d and CFG['low']: return s
        if CFG['low']: seg = max(8, seg // 3)
        bm = bmesh.new(); L = [[bm.verts.new((r * math.cos(k * 2 * math.pi / seg), y, r * math.sin(k * 2 * math.pi / seg))) for k in range(seg)] for r, y in prof]
        for i in range(len(L)):
            a, b = L[i], L[(i + 1) % len(L)]
            for k in range(seg): bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
        return s._fin(bm, loc, col=col, mat=mat)
    def ball(s, r, loc, col=W, mat=FIXO, scale=(1, 1, 1), sub=2, noise=0, seed=0, flat=None, rot=(0, 0, 0)):
        """esfera/pedra: icosfera com escala, ruído e base plana opcional"""
        if CFG['low']: sub = max(1, sub - 1)
        bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=r)
        if noise:
            import random; rn = random.Random(seed); ax = [Vector((rn.uniform(-1, 1), rn.uniform(-1, 1), rn.uniform(-1, 1))).normalized() for _ in range(7)]; ph = [rn.uniform(0, 6) for _ in range(7)]
            for v in bm.verts:
                n = v.co.normalized(); k = sum(math.sin(n.dot(a) * (2.2 + i * .9) + ph[i]) / (1.5 + i * .6) for i, a in enumerate(ax)); v.co *= 1 + noise * k
        for v in bm.verts:
            v.co.x *= scale[0]; v.co.y *= scale[1]; v.co.z *= scale[2]
            if flat is not None and v.co.z < flat: v.co.z = flat
        return s._fin(bm, loc, rot, col, mat)
    def tube(s, path, r, col=W, mat=FIXO, seg=8, d=0, r2=None):
        """cano/galho ao longo de uma linha 3D"""
        if d and CFG['low']: return s
        if CFG['low']: seg = max(5, seg // 2)
        P = [Vector(p) for p in path]; bm = bmesh.new(); rings = []
        for i, p in enumerate(P):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); u = t.orthogonal().normalized(); v = t.cross(u)
            if rings:  # evita torção: projeta o eixo anterior
                u = (s._u - t * s._u.dot(t)).normalized(); v = t.cross(u)
            s._u = u; rr = r if r2 is None else r + (r2 - r) * i / (len(P) - 1)
            rings.append([bm.verts.new(p + (u * math.cos(k * 2 * math.pi / seg) + v * math.sin(k * 2 * math.pi / seg)) * rr) for k in range(seg)])
        for a, b in zip(rings, rings[1:]):
            for k in range(seg): bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
        bm.faces.new(rings[0][::-1]); bm.faces.new(rings[-1])
        return s._fin(bm, col=col, mat=mat)
    def add(s, other, loc=(0, 0, 0), rot=(0, 0, 0), scale=1):
        """copia as peças de outro Model (já construídas, ainda não finalizadas)"""
        M = Matrix.Translation(Vector(loc)) @ rad3(rot) @ Matrix.Scale(scale, 4)
        for bm, col, mat, c in other.parts:
            b2 = bm.copy(); bmesh.ops.transform(b2, matrix=M, verts=b2.verts); s.parts.append((b2, col, mat, c))
        return s
    def organic(s, caps, col, voxel=.0035, smooth=4, tris=2000):
        """forma orgânica (mão com luva): une cápsulas [(p, r), (p, r), ...], refaz a malha por voxel, alisa e reduz"""
        bm = bmesh.new()
        for chain in caps:
            for (p, r) in chain:
                bmesh.ops.create_icosphere(bm, subdivisions=2, radius=r, matrix=Matrix.Translation(Vector(p)))
            for (p, r), (q, r2) in zip(chain, chain[1:]):
                a, b = Vector(p), Vector(q); d = b - a
                if d.length < 1e-6: continue
                bmesh.ops.create_cone(bm, cap_ends=True, segments=14, radius1=r, radius2=r2, depth=d.length, matrix=Matrix.Translation((a + b) / 2) @ d.to_track_quat('Z', 'Y').to_matrix().to_4x4())
        me = bpy.data.meshes.new('tmp'); bm.to_mesh(me); bm.free(); ob = bpy.data.objects.new('tmp', me); bpy.context.scene.collection.objects.link(ob)
        m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel
        m = ob.modifiers.new('s', 'SMOOTH'); m.factor = .5; m.iterations = smooth
        dg = bpy.context.evaluated_depsgraph_get(); n = sum(len(p.vertices) - 2 for p in ob.evaluated_get(dg).data.polygons)
        m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / max(1, n)); dg = bpy.context.evaluated_depsgraph_get()
        me2 = bpy.data.meshes.new_from_object(ob.evaluated_get(dg)); out = bmesh.new(); out.from_mesh(me2); bpy.data.objects.remove(ob)
        return s._fin(out, col=col)
    def sleeve(s, path, r0, r1, col, rings=22, seg=16, amp=.17, seed=0, cuff=True):
        """manga de tecido: tubo com dobras irregulares, mais juntas perto do punho, e barra costurada"""
        P = [Vector(p) for p in path]; L = [0]
        for a, b in zip(P, P[1:]): L.append(L[-1] + (b - a).length)
        def at(t):
            d = t * L[-1]
            for i in range(len(P) - 1):
                if d <= L[i + 1] or i == len(P) - 2: return P[i].lerp(P[i + 1], (d - L[i]) / (L[i + 1] - L[i]))
        bm = bmesh.new(); R = []; u = None
        for i in range(rings + 1):
            t = i / rings; c = at(t); d = (at(min(1, t + .06)) - at(max(0, t - .06))).normalized()
            u = d.orthogonal().normalized() if u is None else (u - d * u.dot(d)).normalized(); v = d.cross(u); row = []
            for k in range(seg):
                a = k * 2 * math.pi / seg
                f = 1 - abs(math.sin(t ** .8 * 17 + 1.5 * math.sin(a + seed) + .6 * math.sin(2 * a + seed * 2.1))); g = math.sin(t * 31 + 2 * math.sin(a * 2 + seed)) * .35
                w = amp * (1.15 - .5 * t) * (f + g - .4) * min(1, t * 7 + .15)
                if cuff and i < 3: w = (.09, .1, .02)[i]
                r = (r0 + (r1 - r0) * t) * (1 + w); row.append(bm.verts.new(c + (u * math.cos(a) + v * math.sin(a)) * r))
            R.append(row)
        for a, b in zip(R, R[1:]):
            for k in range(seg): bm.faces.new((a[k], a[(k + 1) % seg], b[(k + 1) % seg], b[k]))
        bm.faces.new(R[0][::-1]); bm.faces.new(R[-1])
        return s._fin(bm, col=col)
    def build(s, ao=.25, ground=False, k_ao=.6, dirt=0):
        V = []; F = []; C = []; Mi = []; K = []; prop = 'p_' in s.name[:3]
        for bm, col, mat, cl in s.parts:
            o = len(V); V += [v.co.copy() for v in bm.verts]; el = bm.faces.layers.int.get('e'); bm.verts.index_update()
            for f in bm.faces:
                F.append(tuple(o + v.index for v in f.verts)); cc, c2 = col(f.calc_center_median(), f.normal) if callable(col) else (col, cl); C.append(cc); Mi.append(mat)
                K.append(1 if prop else (c2 * 16 + (13 if el and f[el] else 0)) / 255)
        if not V: return None
        me = bpy.data.meshes.new(s.name); me.from_pydata([tuple(v) for v in V], [], F); me.update()
        bm = bmesh.new(); bm.from_mesh(me)
        for f in bm.faces: f.smooth = True
        for e in bm.edges:
            if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(40): e.smooth = False
        nor = None
        if not prop:       # normal ponderada pela área: face plana fica plana e o brilho corre só no chanfro
            nor = []; bm.faces.ensure_lookup_table(); lim = math.cos(math.radians(52)); ar = [f.calc_area() for f in bm.faces]; fn = [f.normal.copy() for f in bm.faces]
            for f in bm.faces:
                for l in f.loops:
                    q = Vector((0, 0, 0))
                    for g in l.vert.link_faces:
                        if fn[g.index].dot(fn[f.index]) > lim: q += fn[g.index] * ar[g.index]
                    nor.append(tuple(q.normalized()) if q.length > 1e-12 else tuple(fn[f.index]))
        bm.to_mesh(me); bvh = BVHTree.FromBMesh(bm); bm.free()
        if nor: me.normals_split_custom_set(nor)
        me.materials.append(MAT[0]); me.materials.append(MAT[1])
        ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        dirs = []; ND = 6 if CFG['low'] else 10
        for i in range(ND):
            z = .25 + .75 * (i + .5) / ND; r = math.sqrt(1 - z * z); a = i * 2.39996; dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
        zmin = min(v.z for v in V); cache = {}
        for p in me.polygons:
            p.material_index = Mi[p.index]; n = p.normal; t = n.orthogonal().normalized(); b = n.cross(t); c = C[p.index]
            for li in p.loop_indices:
                vi = me.loops[li].vertex_index; co = me.vertices[vi].co; key = (vi, round(n.x, 1), round(n.y, 1), round(n.z, 1)); k = cache.get(key)
                if k is None:
                    o = co + n * .003 + (p.center - co) * .08; hit = 0
                    for dd in dirs:
                        if bvh.ray_cast(o, t * dd.x + b * dd.y + n * dd.z, ao)[0] is not None: hit += 1
                    k = 1 - k_ao * hit / len(dirs)
                    if ground: k *= .74 + .26 * min(1, (co.z - zmin) / .4)
                    cache[key] = k
                kd = 1
                ca.data[li].color = (c[0] * k, c[1] * k, c[2] * k, K[p.index])
        ob = bpy.data.objects.new(s.name, me); bpy.context.scene.collection.objects.link(ob)
        for kk, v in s.extra.items(): ob[kk] = v
        return ob

def export(path):
    for o in bpy.context.scene.collection.objects: o.select_set(True)
    bpy.context.view_layer.objects.active = bpy.context.scene.collection.objects[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_animations=False,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_active_vertex_color_when_no_material=True, export_extras=True, export_materials='EXPORT', export_normals=True)
