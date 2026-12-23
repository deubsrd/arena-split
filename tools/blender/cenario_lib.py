# Arena Split - modelagem do cenário com textura assada (usada por cenario.py)
# Cada Item tem peças de três modos: 'base' (vai para o jogo e para a alta), 'hi' (só na alta: costura, texto, rebite)
# e 'lo' (só no jogo). A alta é assada sobre a baixa em atlas comuns (cor, normal, oclusão/rugosidade/metal).
# Eixos: X direita, Y frente, Z cima; no jogo vira (x, z, -y). Metros reais.
import bpy, bmesh, math, os, sys, json, random
from contextlib import contextmanager
from mathutils import Vector, Matrix, Euler, noise as mnoise
from mathutils.bvhtree import BVHTree
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from modelos_lib import Model, rad3, hx, fillet, arc, strip
RAIZ = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../..'))
TEX = RAIZ + '/assets/tex/'
ITENS = {}
lin = lambda c: tuple(v / 12.92 if v < .04045 else ((v + .055) / 1.055) ** 2.4 for v in hx(c))

# ---------------- materiais: tipo de textura, cor, rugosidade, metal, relevo, desgaste ----------------
MATS = {
    # nome: (textura, cor, rugosidade, metal, relevo, desgaste na quina, cor do desgaste, poeira)
    'nylon_verm': ('tecido', 0x9c2320, .82, 0, 'cordura', .10, 0xc0564e, .25), 'nylon_verde': ('tecido', 0x565c40, .88, 0, 'cordura', .12, 0x858a68, .3),
    'nylon_verde2': ('tecido', 0x474d35, .88, 0, 'cordura', .12, 0x7a7f5e, .3), 'nylon_preto': ('tecido', 0x232423, .85, 0, 'cordura', .1, 0x565550, .3),
    'fita_preta': ('tecido', 0x1d1e1e, .8, 0, 'fita', .15, 0x4d4c48, .25), 'fita_verde': ('tecido', 0x4b5138, .85, 0, 'fita', .15, 0x8b8f6c, .3),
    'fita_cinza': ('tecido', 0x8d8b84, .8, 0, 'fita', .1, 0xb5b2a8, .25), 'velcro': ('tecido', 0x3a3f2d, .98, 0, 'felpa', 0, 0, .15),
    'remendo': ('tecido', 0xd9d4c6, .85, 0, 'trama', .05, 0xa9a08c, .25), 'cruz': ('tecido', 0xa81f1c, .85, 0, 'trama', 0, 0, .15),
    'linha_clara': (None, 0xb9b19a, .8, 0, None, 0, 0, .15), 'linha_verde': (None, 0x737858, .8, 0, None, 0, 0, .15), 'linha_verm': (None, 0xc9645a, .8, 0, None, 0, 0, .1),
    'plast_preto': ('polimero', 0x1e1f20, .5, 0, 'grao', .2, 0x4a4a48, .25), 'plast_cinza': ('polimero', 0x4a4d50, .5, 0, 'grao', .2, 0x77787a, .2),
    'carreg': ('polimero', 0x26282a, .45, .0, 'grao', .5, 0x6c6e70, .2), 'mangueira': ('borracha', 0x18191a, .6, 0, None, 0, 0, .25),
    'oliva': ('metal_pintado', 0x4d5535, .55, 0, 'tinta', .8, 0x77736a, .4), 'oliva2': ('metal_pintado', 0x434a2f, .6, 0, 'tinta', .8, 0x77736a, .4),
    'estencil': (None, 0xc7a63c, .7, 0, None, 0, 0, .15), 'estencil_b': (None, 0xd8d5c8, .7, 0, None, 0, 0, .15), 'estencil_p': (None, 0x1a1a18, .7, 0, None, 0, 0, .1),
    'aco': ('aco', 0x8e8d89, .38, 1, None, .2, 0xb9b8b4, .25), 'aco_esc': ('aco', 0x44464a, .42, .9, None, .5, 0x9b9a96, .25), 'cromado': ('aco', 0xc4c4c2, .16, 1, None, 0, 0, .1),
    'aluminio': ('aco', 0xa5a6a5, .45, 1, 'fund', .2, 0xc9c9c7, .35), 'motor': ('aco', 0x6d6e6e, .55, .85, 'fund', .3, 0xa9a9a7, .5), 'galv': ('aco', 0x9a9d9e, .5, .9, 'galv', .3, 0x6e4a34, .35),
    'latao': ('aco', 0xb48a3c, .28, 1, None, 0, 0, .15), 'cobre': ('aco', 0xa5623c, .3, 1, None, 0, 0, .1), 'escap': ('aco', 0x57514b, .5, .9, None, .2, 0x8a6a4a, .3),
    'juta': ('tecido', 0x9c8f74, .97, 0, 'juta', .08, 0xb8ab90, .5), 'juta_esc': ('tecido', 0x84785f, .97, 0, 'juta', 0, 0, .4), 'barbante': (None, 0xb9ae94, .95, 0, None, 0, 0, .3),
    'borracha': ('borracha', 0x232323, .88, 0, None, 0, 0, .5), 'couro': ('borracha', 0x1f1f20, .6, 0, 'couro', .15, 0x4c4a47, .3),
    'pintura': ('metal_pintado', 0xcfcfcf, .32, 0, None, .25, 0x8d8d8a, .2), 'quadro': ('metal_pintado', 0x27292a, .42, 0, None, .5, 0x88857d, .3),
    'amarelo': ('metal_pintado', 0xd39a1a, .48, 0, 'tinta', .8, 0x5b4a38, .45), 'grafite': ('metal_pintado', 0x2f3133, .55, 0, 'tinta', .8, 0x77736c, .45), 'cinza': ('metal_pintado', 0x83868a, .55, 0, 'tinta', .7, 0x5b5148, .4),
    'lente': (None, 0xb9c2c6, .08, .5, 'lente', 0, 0, 0), 'lente_verm': (None, 0x8c1410, .15, 0, 'lente', 0, 0, .05), 'lente_amb': (None, 0xc06a12, .15, 0, 'lente', 0, 0, .05), 'vidro_esc': (None, 0x0b0d10, .08, 0, None, 0, 0, 0),
    'madeira': ('madeira', 0x9c7e55, .82, 0, 'veio', .3, 0xc4a778, .35), 'fumaca': ('metal_pintado', 0x7d8480, .5, 0, None, .5, 0x9b9a96, .2), 'sinal': ('metal_pintado', 0xa8342a, .55, 0, None, .5, 0x9b9a96, .2),
    'carbono': ('polimero', 0x1c1e20, .35, 0, 'fibra', .1, 0x4a4c4e, .1), 'casco': ('polimero', 0x33373a, .5, 0, 'grao', .3, 0x6c6e70, .15), 'garrafa': (None, 0x3d5a2a, .12, 0, None, 0, 0, .1), 'pano': ('tecido', 0xc8bb98, .95, 0, 'juta', 0, 0, .35),
    'panob': ('tecido', 0xd6d6d6, .9, 0, 'trama', 0, 0, .1), 'espuma': (None, 0x2a2b2c, .98, 0, 'grao', 0, 0, .2),
}
MATS.update({'pintura_carro': (None, 0xcfcfcf, .28, 0, None, .12, 0x8d8d8a, .3), 'interior': (None, 0x101112, .9, 0, None, 0, 0, 0), 'paralamas_p': ('polimero', 0x202122, .6, 0, 'grao', .15, 0x4a4a48, .35), 'vidro_carro': (None, 0x14191c, .06, 0, None, 0, 0, .06), 'pelo': (None, 0xcfccc6, .62, 0, 'pelo', 0, 0, .12), 'crina': (None, 0x1b1613, .6, 0, 'pelo', 0, 0, .15), 'casco_c': (None, 0x2a2420, .55, 0, None, 0, 0, .5), 'couro_m': ('borracha', 0x6b432a, .5, 0, 'couro', .3, 0xa07850, .25), 'olho': (None, 0x0a0705, .08, 0, None, 0, 0, 0)})
TINTAS = ('pintura', 'panob', 'pelo', 'pintura_carro')           # o jogo multiplica pela cor pedida

class Item(Model):
    def __init__(s, nome, atlas='A', dens=600, dist=.004, chao=True, seco=False):
        super().__init__(nome); s.atlas = atlas; s.dens = dens; s.dist = dist; s.inf = []; s.modo = 'base'; s.det = False; s.chao = chao; s.nohide = seco; ITENS[nome] = s
    def _fin(s, bm, loc=(0, 0, 0), rot=(0, 0, 0), col='aco', mat=0, pre=None):
        M = Matrix.Translation(Vector(loc)) @ rad3(rot)
        if pre is not None: M = M @ pre
        bmesh.ops.transform(bm, matrix=M, verts=bm.verts); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
        assert col in MATS, col
        s.parts.append((bm, col, mat)); s.inf.append({'modo': s.modo, 'det': s.det, 'dup': None, 'src': False}); return s
    def box(s, size, loc, col='aco', bevel=0, seg=1, rot=(0, 0, 0), taper=None): return super().box(size, loc, col, 0, bevel, seg, rot, taper)
    def cyl(s, r, length, loc, col='aco', axis='y', seg=12, bevel=0, r2=None, rot=(0, 0, 0), bseg=1): return super().cyl(r, length, loc, col, 0, axis, seg, bevel, r2, rot, bseg)
    def prism(s, prof, width, loc=(0, 0, 0), col='aco', bevel=0, seg=1, rot=(0, 0, 0), r=None, n=3, top=False, wfn=None): return super().prism(prof, width, loc, col, 0, bevel, seg, rot, r, n, top, 0, 0, wfn)
    def torus(s, R, r, loc, col='aco', axis='z', seg=14, rseg=6, rot=(0, 0, 0), a=360): return super().torus(R, r, loc, col, 0, axis, seg, rseg, rot, 0, a)
    def tube(s, path, r, col='aco', seg=8, r2=None): return super().tube(path, r, col, 0, seg, 0, r2)
    def ball(s, r, loc, col='aco', scale=(1, 1, 1), sub=2, rot=(0, 0, 0)): return super().ball(r, loc, col, 0, scale, sub, 0, 0, None, rot)
    @contextmanager
    def m(s, modo=None, det=None):
        a = (s.modo, s.det); s.modo = modo or s.modo; s.det = s.det if det is None else det
        try: yield
        finally: s.modo, s.det = a
    def dup(s, ini, Ms):
        """repete as peças desde `ini`; as cópias usam a mesma área do atlas"""
        fim = len(s.parts)
        for i in range(ini, fim): s.inf[i]['src'] = True
        for M in Ms:
            for i in range(ini, fim):
                bm, c, k = s.parts[i]; b = bm.copy(); bmesh.ops.transform(b, matrix=M, verts=b.verts); f = s.inf[i]
                s.parts.append((b, c, k)); s.inf.append({'modo': f['modo'], 'det': f['det'], 'dup': i if f['dup'] is None else f['dup'], 'src': False, 'neg': M.determinant() < 0})
        return s
    def warp(s, ini, fn):
        for i in range(ini, len(s.parts)):
            for v in s.parts[i][0].verts: v.co = Vector(fn(*v.co))
        return s
    def lathe(s, prof, loc, col, axis='z', seg=24, rot=(0, 0, 0)):
        """perfil (raio, altura) girado; pontas em raio 0 fecham"""
        bm = bmesh.new(); R = []
        for r, z in prof: R.append([bm.verts.new((0, 0, z))] if r < 1e-6 else [bm.verts.new((r * math.cos(k * 2 * math.pi / seg), r * math.sin(k * 2 * math.pi / seg), z)) for k in range(seg)])
        for a, b in zip(R, R[1:]):
            for k in range(seg):
                q = [a[k % len(a)], a[(k + 1) % len(a)], b[(k + 1) % len(b)], b[k % len(b)]]; u = []
                for v in q:
                    if v not in u: u.append(v)
                if len(u) > 2: bm.faces.new(u)
        if prof[0] == prof[-1]: bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        return s._fin(bm, loc, rot, col, pre=rad3({'z': (0, 0, 0), 'y': (-90, 0, 0), 'x': (0, 90, 0)}[axis]))
    def band(s, path, w, t, col, side=(1, 0, 0), wf=None):
        """fita (alça, tira) de largura w e espessura t ao longo do caminho; side = direção da largura"""
        P = [Vector(p) for p in path]; S = Vector(side).normalized(); bm = bmesh.new(); R = []
        for i, p in enumerate(P):
            T = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized(); N = S.cross(T).normalized(); k = w / 2 * (wf(i / (len(P) - 1)) if wf else 1)
            R.append([bm.verts.new(p + S * a * k + N * b * t / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
        for a, b in zip(R, R[1:]):
            for k in range(4): bm.faces.new((a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]))
        bm.faces.new(R[0]); bm.faces.new(R[-1]); return s._fin(bm, col=col)
    def soft(s, size, loc, col, r=.03, n=(5, 5, 5), bulge=.01, ruga=0, seed=0, rot=(0, 0, 0), alta=5, forma=None, chato=0, rfreq=9):
        """volume macio (bolsa, saco, banco): caixa de cantos redondos com barriga; a alta ganha rugas"""
        def mk(n, det):
            bm = bmesh.new(); H = Vector(size) / 2; rr = min(r, min(H) * .98); C = H - Vector((rr,) * 3); mp = {}
            def eixo(k, u):    # concentra pontos nas quinas
                h, c = H[k], C[k]; a = abs(u); q = .62 if n[k] > 3 else .7
                return math.copysign((c * a / q) if a < q else c + rr * math.tan((a - q) / (1 - q) * math.pi / 4), u)
            def pt(u):
                key = tuple(round(x, 5) for x in u)
                if key in mp: return mp[key]
                p = Vector([eixo(k, u[k]) for k in range(3)]); q = Vector([max(-C[k], min(C[k], p[k])) for k in range(3)]); d = p - q
                P = q + d.normalized() * rr if d.length > 1e-9 else p.copy()
                nn = d.normalized() if d.length > 1e-9 else Vector((0, 0, 1))
                w = [1 - min(1, abs(P[k]) / H[k]) ** 2 for k in range(3)]
                ax = max(range(3), key=lambda k: abs(u[k])); o = [k for k in range(3) if k != ax]
                b = bulge * w[o[0]] * w[o[1]]; b *= (1 - chato) if ax == 2 and u[2] < 0 else 1
                P += nn * b
                if det and ruga:
                    q2 = P * rfreq + Vector((seed * 7.3, seed * 3.1, 0)); e = 1 - min(w) if max(w) > 0 else 1
                    f = mnoise.fractal(q2, 1, 2, 3) * .5 + (1 - abs(mnoise.noise(q2 * 1.7))) ** 4 * .8 * (.35 + .65 * e)
                    P += nn * ruga * f
                if forma: P = Vector(forma(*P))
                mp[key] = bm.verts.new(P); return mp[key]
            for ax in range(3):
                a, b = [k for k in range(3) if k != ax]
                for sg in (-1, 1):
                    for i in range(n[a]):
                        for j in range(n[b]):
                            q = []
                            for di, dj in ((0, 0), (1, 0), (1, 1), (0, 1)):
                                u = [0, 0, 0]; u[ax] = sg; u[a] = -1 + 2 * (i + di) / n[a]; u[b] = -1 + 2 * (j + dj) / n[b]; q.append(pt(u))
                            bm.faces.new(q)
            return bm
        if s.modo == 'hi': return s._fin(mk(tuple(k * alta for k in n), True), loc, rot, col)
        with s.m('lo'): s._fin(mk(n, False), loc, rot, col)
        with s.m('hi'): s._fin(mk(tuple(k * alta for k in n), True), loc, rot, col)
        return s
    def costura(s, path, col='linha_clara', passo=.0065, w=.0013, fecha=False, h=.0009):
        """pontos de costura ao longo de um caminho (só na alta)"""
        P = [Vector(p) for p in path] + ([Vector(path[0])] if fecha else []); bm = bmesh.new()
        for a, b in zip(P, P[1:]):
            L = (b - a).length; n = max(1, int(L / passo)); T = (b - a).normalized(); Q = T.to_track_quat('X', 'Z').to_matrix().to_4x4()
            for i in range(n):
                c = a + T * (i + .5) * L / n; bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(c) @ Q @ Matrix.Diagonal((L / n * .62, w, h * 2, 1)))
        with s.m('hi'): s._fin(bm, col=col)
        return s
    def texto(s, txt, h, loc, rot=(0, 0, 0), col='estencil', prof=.0006, alinha='CENTER', esp=1.0):
        """texto estampado (só na alta); rot 0 = lido de cima, com o topo para +Y"""
        cu = bpy.data.curves.new('t', 'FONT'); cu.body = txt; cu.size = h; cu.extrude = prof; cu.align_x = alinha; cu.align_y = 'CENTER'; cu.space_line = .85 * esp; cu.offset = h * .012
        ob = bpy.data.objects.new('t', cu); bpy.context.scene.collection.objects.link(ob); bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get())); bm = bmesh.new(); bm.from_mesh(me)
        bpy.data.objects.remove(ob)
        with s.m('hi'): s._fin(bm, loc, rot, col)
        return s
    def loft(s, aneis, col, fecha=True):
        """superfície por anéis de mesmo número de pontos"""
        bm = bmesh.new(); V = [[bm.verts.new(p) for p in a] for a in aneis]; n = len(V[0])
        for a, b in zip(V, V[1:]):
            for k in range(n): bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
        if fecha: bm.faces.new(V[0]); bm.faces.new(V[-1][::-1])
        return s._fin(bm, col=col)
    def recorta(s, alvo, corte):
        """subtrai da peça `alvo` as peças que `corte(item temporário)` criar"""
        T_ = Item.__new__(Item); Model.__init__(T_, 't'); T_.inf = []; T_.modo = 'base'; T_.det = False; corte(T_)
        a = objeto('a', [(s.parts[alvo][0], 'aco', None)], lambda n: None)
        for b, c, _ in T_.parts:
            o = objeto('b', [(b, 'aco', None)], lambda n: None); m = a.modifiers.new('b', 'BOOLEAN'); m.object = o; m.operation = 'DIFFERENCE'; m.solver = 'EXACT'
        bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(a.evaluated_get(bpy.context.evaluated_depsgraph_get())); bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.triangulate(bm, faces=bm.faces[:]); bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges[:]); s.parts[alvo] = (bm, s.parts[alvo][1], s.parts[alvo][2])
        for o in [o for o in bpy.data.objects if o.name[0] in 'ab' and o.name.split('.')[0] in ('a', 'b')]: bpy.data.objects.remove(o)
        return s
    def organico(s, formas, col, voxel=.024, tris=2600, suav=10):
        """corpo único: une elipsoides e cones (centro, raios, rot) por voxel, alisa e dizima para o jogo"""
        T_ = Item.__new__(Item); Model.__init__(T_, 't'); T_.inf = []; T_.modo = 'base'; T_.det = False
        for f in formas:
            if f[0] == 'e': T_.ball(1, f[1], col, scale=f[2], sub=3, rot=f[3] if len(f) > 3 else (0, 0, 0))
            else:
                a, ra, b, rb = Vector(f[1]), f[2], Vector(f[3]), f[4]; k = f[5] if len(f) > 5 else 1; n = max(2, int((b - a).length / (min(ra, rb) * .35)))
                for i in range(n + 1): t = i / n; r = ra + (rb - ra) * t; T_.ball(1, a.lerp(b, t), col, scale=(r * k, r, r), sub=2)
        ob = objeto('org', [(b, c, None) for b, c, _ in T_.parts], lambda n: None); R = {}
        for modo in ('hi', 'lo'):
            o = ob.copy(); o.data = ob.data.copy(); bpy.context.scene.collection.objects.link(o)
            m = o.modifiers.new('v', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m = o.modifiers.new('s', 'SMOOTH'); m.factor = .6; m.iterations = suav
            if modo == 'hi': m = o.modifiers.new('ss', 'SUBSURF'); m.levels = 1; m.render_levels = 1
            else: m = o.modifiers.new('t', 'TRIANGULATE'); m = o.modifiers.new('d', 'DECIMATE'); q = o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); m.ratio = min(1, tris / max(1, len(q.polygons)))
            bpy.context.view_layer.update(); me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); bm = bmesh.new(); bm.from_mesh(me); bpy.data.objects.remove(o)
            with s.m(modo): s._fin(bm, col=col)
        bpy.data.objects.remove(ob); return s
    def gruda(s, ini, alvo, n, ref, folga=.0008, corta=0):
        """assenta as peças desde `ini` sobre a superfície alta da peça `alvo`: n = direção para fora, ref = altura do plano em que foram modeladas"""
        n = Vector(n).normalized(); t = BVHTree.FromBMesh(s.parts[alvo][0])
        for i in range(ini, len(s.parts)):
            bm = s.parts[i][0]
            if corta and s.inf[i]['modo'] != 'hi': bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=corta, use_grid_fill=True); bmesh.ops.triangulate(bm, faces=bm.faces[:])
            elif corta and len(bm.faces) < 400: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=corta * 2, use_grid_fill=True); bmesh.ops.triangulate(bm, faces=bm.faces[:])
            for v in bm.verts:
                d = v.co.dot(n) - ref; h = t.ray_cast(v.co + n * .15, -n)
                if h[0] is not None: v.co = h[0] + n * (d + folga)
        return s
    def ziper(s, path, side, w=.022, dente=.0035, col='fita_preta', cm='aco_esc'):
        s.band(path, w, .0016, col, side)
        P = [Vector(p) for p in path]; S = Vector(side).normalized(); bm = bmesh.new(); k = 0
        for a, b in zip(P, P[1:]):
            T = (b - a).normalized(); N = S.cross(T).normalized(); L = (b - a).length; Q = Matrix((T, S, N)).transposed().to_4x4(); n = max(1, int(L / dente))
            for i in range(n):
                k += 1; c = a + T * (i + .5) * L / n
                for sg in (1, -1): bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(c + S * (.0014 if k % 2 else -.0014)) @ Q @ Matrix.Diagonal((dente * .55, .0052, .0046, 1)))
        with s.m('hi'): s._fin(bm, col=cm)
        return s

# ---------------- malhas ----------------
def objeto(nome, partes, mats=None):
    """partes: [(bm, material, uvs ou None)] -> objeto"""
    V = []; F = []; Mi = []; UV = []; nomes = []
    for bm, c, uv in partes:
        bm.verts.index_update(); o = len(V); V += [v.co.copy() for v in bm.verts]
        if c not in nomes: nomes.append(c)
        k = nomes.index(c)
        for i, f in enumerate(bm.faces):
            F.append(tuple(o + v.index for v in f.verts)); Mi.append(k)
            if uv is not None: UV += uv[i]
    me = bpy.data.meshes.new(nome); me.from_pydata([tuple(v) for v in V], [], F); me.update()
    b2 = bmesh.new(); b2.from_mesh(me)
    for f in b2.faces: f.smooth = True
    for e in b2.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0) > math.radians(42): e.smooth = False
    b2.to_mesh(me); b2.free()
    for n in nomes: me.materials.append(mats(n) if mats else None)
    me.polygons.foreach_set('material_index', Mi)
    if UV:
        l = me.uv_layers.new(name='UVMap'); l.data.foreach_set('uv', [x for u in UV for x in u])
    ob = bpy.data.objects.new(nome, me); bpy.context.scene.collection.objects.link(ob); return ob

def tira_escondidas(it):
    """apaga da baixa as faces que ficam inteiras dentro de outra peça ou viradas para o chão"""
    L = [(i, p[0]) for i, p in enumerate(it.parts) if it.inf[i]['modo'] != 'hi']; T = []
    for i, bm in L:
        if all(len(e.link_faces) == 2 for e in bm.edges):
            c = [v.co for v in bm.verts]; T.append((i, BVHTree.FromBMesh(bm), Vector([min(v[k] for v in c) for k in range(3)]), Vector([max(v[k] for v in c) for k in range(3)])))
    def dentro(t, p):
        if any(p[k] < t[2][k] or p[k] > t[3][k] for k in range(3)): return False
        ok = 0
        for d in (Vector((.31, .17, .93)), Vector((-.71, .62, -.33)), Vector((.12, -.95, .28))):
            d = d.normalized(); o = p.copy(); n = 0
            while n < 60:
                h = t[1].ray_cast(o, d)
                if h[0] is None: break
                n += 1; o = h[0] + d * 1e-5
            ok += n % 2
        return ok >= 2
    tot = 0
    for i, bm in L:
        if it.inf[i]['src'] or it.inf[i]['dup'] is not None: continue
        dele = []
        for f in bm.faces:
            c = f.calc_center_median(); pts = [c + f.normal * 3e-4] + [v.co.lerp(c, .06) + f.normal * 3e-4 for v in f.verts]
            if it.chao and f.normal.z < -.9 and max(v.co.z for v in f.verts) < .012: dele.append(f); continue
            if any(j != i and all(dentro(t, p) for p in pts) for t in T for j in (t[0],)): dele.append(f)
        tot += len(dele); bmesh.ops.delete(bm, geom=dele, context='FACES')
    it.parts = [(b, c, m) for b, c, m in it.parts]
    return tot

# ---------------- materiais de assar ----------------
IDX = json.load(open(TEX + 'tex.json'))['tipos']; _im = {}
def imagem(f, cor):
    if f not in _im:
        _im[f] = bpy.data.images.load(TEX + f); _im[f].colorspace_settings.name = 'sRGB' if cor else 'Non-Color'
    return _im[f]
_mt = {}
def material(nome):
    """grupo: cor (com desgaste, poeira e fresta), rugosidade, metal, relevo. Saídas: 'pbr', 'cor', 'orm'"""
    if nome in _mt: return _mt[nome]
    tx, cor, ro, me, rel, desg, cdesg, poe = MATS[nome]; m = bpy.data.materials.new(nome); m.use_nodes = True; T = m.node_tree; N = T.nodes; N.clear(); K = T.links
    def nd(t, **k):
        n = N.new(t)
        for a, v in k.items():
            if a.startswith('i_'): n.inputs[int(a[2:]) if a[2:].isdigit() else a[2:]].default_value = v
            else: setattr(n, a, v)
        return n
    def mth(op, a, b=None, clamp=False):
        n = nd('ShaderNodeMath', operation=op, use_clamp=clamp)
        for i, v in enumerate((a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            else: K.new(v, n.inputs[i])
        return n.outputs[0]
    def mix(f, a, b, modo='MIX'):
        n = nd('ShaderNodeMix', data_type='RGBA', blend_type=modo)
        for i, v in ((0, f), (6, a), (7, b)):
            if isinstance(v, (int, float)): n.inputs[i].default_value = v
            elif isinstance(v, tuple): n.inputs[i].default_value = (*v, 1)
            else: K.new(v, n.inputs[i])
        return n.outputs[2]
    co = nd('ShaderNodeTexCoord').outputs['Object']
    def ruido(esc, det=3, rg=.55, vec=co): n = nd('ShaderNodeTexNoise', i_Scale=esc, i_Detail=det, i_Roughness=rg); K.new(vec, n.inputs['Vector']); return n.outputs[0]
    base = lin(cor); C = nd('ShaderNodeRGB'); C.outputs[0].default_value = (*base, 1); C = C.outputs[0]; R = ro
    if tx:
        mp = nd('ShaderNodeMapping'); K.new(co, mp.inputs[0]); e = 1 / IDX[tx]['metros'] * (1.6 if tx in ('metal_pintado', 'madeira', 'aco') else 1); mp.inputs['Scale'].default_value = (e, e, e)
        i = nd('ShaderNodeTexImage', projection='BOX', projection_blend=.25, image=imagem(tx + '_a.webp', True)); K.new(mp.outputs[0], i.inputs[0])
        L = IDX[tx]['linear']; C = mix(.75, C, mix(1, i.outputs[0], tuple(min(4, base[k] / L[k]) for k in range(3)), 'MULTIPLY'))
        i2 = nd('ShaderNodeTexImage', projection='BOX', projection_blend=.25, image=imagem(tx + '_r.webp', False)); K.new(mp.outputs[0], i2.inputs[0])
        sp = nd('ShaderNodeSeparateColor'); K.new(i2.outputs[0], sp.inputs[0]); R = mth('ADD', mth('MULTIPLY', mth('SUBTRACT', sp.outputs[1], IDX[tx]['rugosidade']), .8), ro, True)
    v = mth('ADD', mth('MULTIPLY', ruido(7), .5), .75); vc = nd('ShaderNodeCombineColor'); [K.new(v, vc.inputs[k]) for k in range(3)]; C = mix(1, C, vc.outputs[0], 'MULTIPLY')
    Me = nd('ShaderNodeValue'); Me.outputs[0].default_value = me; Me = Me.outputs[0]
    # relevo
    bev = nd('ShaderNodeBevel', samples=6); bev.inputs[0].default_value = .0016 if nome not in ('juta', 'juta_esc') else .003; nrm = bev.outputs[0]
    H = None; forca = .5; dist = .0008
    if rel in ('trama', 'fita', 'juta', 'fibra', 'felpa'):
        esc = {'trama': 700, 'fita': 210, 'juta': 230, 'fibra': 220, 'felpa': 800}[rel]
        sx = nd('ShaderNodeSeparateXYZ'); K.new(co, sx.inputs[0]); s_ = [mth('SINE', mth('MULTIPLY', sx.outputs[k], esc * 2 * math.pi / 2)) for k in range(3)]
        H = mth('MULTIPLY', mth('MULTIPLY', mth('ADD', s_[0], 0), mth('ADD', s_[1], 0)), 1.)
        H = mth('ADD', mth('ABSOLUTE', s_[0]), mth('ADD', mth('ABSOLUTE', s_[1]), mth('ABSOLUTE', s_[2]))); dist = {'juta': .0012, 'felpa': .0005, 'fita': .0004}.get(rel, .00022); forca = .6
        if rel == 'juta':
            H = mth('ADD', H, mth('MULTIPLY', ruido(90, 4), 1.6)); fio = nd('ShaderNodeCombineColor'); q = mth('ADD', mth('MULTIPLY', H, .16), .62); [K.new(q, fio.inputs[k]) for k in range(3)]; C = mix(1, C, fio.outputs[0], 'MULTIPLY')
    elif rel in ('pelo', 'cordura', 'grao', 'fund', 'tinta', 'couro', 'galv', 'veio'):
        e, dist = {'pelo': (260, .0005), 'cordura': (430, .0006), 'grao': (900, .0002), 'fund': (420, .0006), 'tinta': (60, .0006), 'couro': (260, .0007), 'galv': (45, .0002), 'veio': (30, .0008)}[rel]; H = ruido(e, 3)
        if rel == 'galv':
            vo = nd('ShaderNodeTexVoronoi', i_Scale=70); K.new(co, vo.inputs['Vector']); g = nd('ShaderNodeRGBToBW'); K.new(vo.outputs['Color'], g.inputs[0]); q = nd('ShaderNodeCombineColor'); w = mth('ADD', mth('MULTIPLY', g.outputs[0], .10), .93); [K.new(w, q.inputs[k]) for k in range(3)]; C = mix(1, C, q.outputs[0], 'MULTIPLY')
    if H is not None:
        b = nd('ShaderNodeBump'); b.inputs['Strength'].default_value = forca; b.inputs['Distance'].default_value = dist; K.new(H, b.inputs['Height']); K.new(nrm, b.inputs['Normal']); nrm = b.outputs[0]
    geo = nd('ShaderNodeNewGeometry')
    if desg:   # quina gasta: normal chanfrada x normal da face, quebrada por ruído
        dt = nd('ShaderNodeVectorMath', operation='DOT_PRODUCT'); b2 = nd('ShaderNodeBevel', samples=6); b2.inputs[0].default_value = .0022; K.new(b2.outputs[0], dt.inputs[0]); K.new(geo.outputs['Normal'], dt.inputs[1])
        q = mth('MULTIPLY', mth('SUBTRACT', .985, dt.outputs['Value']), 9, True); w = mth('MULTIPLY', q, mth('MULTIPLY', mth('SUBTRACT', ruido(38, 4, .7), .62 - desg * .25), 9, True), True)
        if rel == 'tinta': w = mth('MAXIMUM', w, mth('MULTIPLY', mth('SUBTRACT', ruido(26, 5, .72), .70), 14, True))      # lascas soltas
        C = mix(mth('MULTIPLY', w, min(1, desg + .25)), C, lin(cdesg))
    # fresta suja + poeira que assenta em cima e na base
    ao = nd('ShaderNodeAmbientOcclusion', samples=8); ao.inputs['Distance'].default_value = .03; A = ao.outputs['AO']
    if poe:
        sx = nd('ShaderNodeSeparateXYZ'); K.new(geo.outputs['Normal'], sx.inputs[0]); cim = mth('MULTIPLY', mth('ADD', mth('MULTIPLY', sx.outputs[2], .5), .35, True), .7)
        fr = mth('SUBTRACT', 1, A, True); f = mth('MULTIPLY', mth('MULTIPLY', mth('ADD', cim, fr), mth('MULTIPLY', mth('SUBTRACT', ruido(16, 5, .65), .38), 3, True)), poe, True)
        C = mix(f, C, lin(0x7a6d58)); R = mth('ADD', mth('MULTIPLY', f, .3), R, True)
        Me = mth('MULTIPLY', Me, mth('SUBTRACT', 1, f, True))
    q = nd('ShaderNodeCombineColor'); w = mth('ADD', mth('MULTIPLY', A, .55), .45); [K.new(w, q.inputs[k]) for k in range(3)]; C2 = mix(1, C, q.outputs[0], 'MULTIPLY')
    B = nd('ShaderNodeBsdfPrincipled'); K.new(C, B.inputs['Base Color']); K.new(nrm, B.inputs['Normal']); K.new(Me, B.inputs['Metallic'])
    if isinstance(R, float): B.inputs['Roughness'].default_value = R
    else: K.new(R, B.inputs['Roughness'])
    e1 = nd('ShaderNodeEmission'); K.new(C2, e1.inputs[0]); orm = nd('ShaderNodeCombineColor'); K.new(A, orm.inputs[0]); K.new(Me, orm.inputs[2])
    if isinstance(R, float): orm.inputs[1].default_value = R
    else: K.new(R, orm.inputs[1])
    e2 = nd('ShaderNodeEmission'); K.new(orm.outputs[0], e2.inputs[0]); out = nd('ShaderNodeOutputMaterial'); K.new(B.outputs[0], out.inputs[0])
    m['_s'] = 1; _mt[nome] = m; m_s[nome] = {'pbr': B, 'cor': e1, 'orm': e2, 'out': out}
    return m
m_s = {}
def saida(k):
    for n, m in _mt.items(): m.node_tree.links.new(m_s[n][k].outputs[0], m_s[n]['out'].inputs[0])

def inicia():
    ITENS.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2

def alta(it): return objeto(it.name + '_hi', [(b, c, None) for (b, c, _), f in zip(it.parts, it.inf) if f['modo'] != 'lo'], material)

def previa(nomes, pasta, amostras=20, tam=(900, 700), vistas=((35, 18), (215, 30))):
    """fotografa a alta no Cycles (sem assar) para conferir a forma"""
    sc = bpy.context.scene; w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; bg = w.node_tree.nodes['Background']; bg.inputs[0].default_value = (.55, .62, .72, 1); bg.inputs[1].default_value = .7
    s = bpy.data.lights.new('s', 'SUN'); s.energy = 3.2; s.angle = .03; s.color = (1, .93, .82); so = bpy.data.objects.new('s', s); so.rotation_euler = (math.radians(48), 0, math.radians(35)); sc.collection.objects.link(so)
    me = bpy.data.meshes.new('ch'); me.from_pydata([(-9, -9, 0), (9, -9, 0), (9, 9, 0), (-9, 9, 0)], [], [(0, 1, 2, 3)]); ch = bpy.data.objects.new('ch', me); sc.collection.objects.link(ch)
    g = bpy.data.materials.new('ch'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs[0].default_value = (.3, .29, .27, 1); me.materials.append(g)
    c = bpy.data.cameras.new('c'); cam = bpy.data.objects.new('c', c); sc.collection.objects.link(cam); sc.camera = cam; c.lens = 60
    sc.cycles.samples = amostras; sc.cycles.use_denoising = False; sc.render.resolution_x, sc.render.resolution_y = tam; sc.view_settings.view_transform = 'AgX'; sc.render.image_settings.file_format = 'JPEG'
    try: sc.cycles.use_denoising = True; sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception: sc.cycles.use_denoising = False
    for n in nomes:
        it = ITENS[n]; ob = alta(it); cs = [v.co for v in ob.data.vertices]; mn = Vector([min(v[k] for v in cs) for k in range(3)]); mx = Vector([max(v[k] for v in cs) for k in range(3)]); ce = (mn + mx) / 2; R = (mx - mn).length / 2
        ch.location.z = mn.z if it.chao else mn.z - .1
        for k, (az, el) in enumerate(vistas):
            a, e = math.radians(az), math.radians(el); d = Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e))); cam.location = ce + d * R * 4.1; cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
            sc.render.filepath = f'{pasta}/prev_{n}_{k}.jpg'; bpy.ops.render.render(write_still=True)
        print('PREV', n, 'dim', [round(x, 3) for x in mx - mn], 'tris baixa', sum(len(b.faces) for (b, _, _), f in zip(it.parts, it.inf) if f['modo'] != 'hi'), 'alta', len(ob.data.polygons)); bpy.data.objects.remove(ob)

def suave(P, k=3):
    """curva suave (Catmull-Rom) passando pelos pontos"""
    P = [Vector(p) for p in P]; Q = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]; R = []
    for i in range(1, len(Q) - 2):
        a, b, c, d = Q[i - 1:i + 3]
        for j in range(k): t = j / k; R.append(.5 * ((2 * b) + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return R + [P[-1]]
def _sel(obs):
    bpy.context.view_layer.update()
    for o in bpy.data.objects: o.select_set(False)
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active = obs[-1]

def assa(atlas, tam, pasta, amostras=10):
    """abre UV, empacota e assa todos os itens de um atlas; devolve os objetos finais"""
    import numpy as np, time
    sc = bpy.context.scene; its = [i for i in ITENS.values() if i.atlas == atlas]; U = {}
    for it in its:
        if not it.nohide: print('escondidas', it.name, tira_escondidas(it), flush=True)
        L = [(k, p) for k, (p, f) in enumerate(zip(it.parts, it.inf)) if f['modo'] != 'hi' and f['dup'] is None]; ob = objeto(it.name + '_u', [(b, c, None) for _, (b, c, _) in L]); ob.data.uv_layers.new(name='UVMap'); U[it.name] = (ob, [k for k, _ in L])
    for it in its:
        ob = U[it.name][0]; _sel([ob]); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=math.radians(60), island_margin=0, area_weight=0, correct_aspect=False, scale_to_bounds=False); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
        me = ob.data; a3 = sum(p.area for p in me.polygons); uv = np.empty(len(me.loops) * 2); me.uv_layers[0].data.foreach_get('uv', uv); q = uv.reshape(-1, 3, 2); d1 = q[:, 1] - q[:, 0]; d2 = q[:, 2] - q[:, 0]; a2 = np.abs(d1[:, 0] * d2[:, 1] - d1[:, 1] * d2[:, 0]).sum() / 2
        uv *= math.sqrt(a3 / a2) * it.dens / 1000; me.uv_layers[0].data.foreach_set('uv', uv); print('area', it.name, round(a3, 3), 'm2 ->', round(a3 * it.dens ** 2 / 1e6, 2), 'Mpx', flush=True)
    obs = [U[i.name][0] for i in its]; _sel(obs); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=3.2 / tam, shape_method='CONCAVE'); bpy.ops.object.mode_set(mode='OBJECT')
    finais = []
    for it in its:       # malha final com as cópias
        ob, ks = U[it.name]; d = ob.data.uv_layers[0].data; UVP = {}; p = 0
        for k in ks: n = len(it.parts[k][0].faces); UVP[k] = [[tuple(d[(p + f) * 3 + j].uv) for j in range(3)] for f in range(n)]; p += n
        for leve in (False, True):
            P = []
            for k, ((b, c, _), f) in enumerate(zip(it.parts, it.inf)):
                if f['modo'] == 'hi' or (leve and f['det']): continue
                P.append((b, 'Tinta' if c in TINTAS else 'Assado', UVP[k if f['dup'] is None else f['dup']]))
            o = objeto(('L' if leve else '') + it.name, P, lambda n: _slot(n)); finais.append((it, leve, o)); o.hide_render = True
    ims = {}
    for nm in ('cor', 'normal', 'orm'):
        im = bpy.data.images.new(f'{atlas}_{nm}', tam, tam, alpha=True, float_buffer=False); im.colorspace_settings.name = 'sRGB' if nm == 'cor' else 'Non-Color'; im.generated_color = (0, 0, 0, 0); ims[nm] = im
    bm_ = bpy.data.materials.new('assa'); bm_.use_nodes = True; no = bm_.node_tree.nodes.new('ShaderNodeTexImage'); bm_.node_tree.nodes.active = no
    b = sc.render.bake; b.use_selected_to_active = True; b.margin = 0; b.use_clear = False; b.target = 'IMAGE_TEXTURES'; b.normal_space = 'TANGENT'; b.use_cage = False; sc.cycles.use_denoising = False
    for o in bpy.context.scene.objects: o.hide_render = True
    for it in its:
        t = time.time(); lo = U[it.name][0]; lo.data.materials.clear(); lo.data.materials.append(bm_); lo.data.polygons.foreach_set('material_index', [0] * len(lo.data.polygons)); hi = alta(it); lo.hide_render = False
        b.cage_extrusion = it.dist; b.max_ray_distance = it.dist * 3
        for nm, sd, tp, am in (('cor', 'cor', 'EMIT', amostras), ('normal', 'pbr', 'NORMAL', amostras), ('orm', 'orm', 'EMIT', amostras)):
            saida(sd); no.image = ims[nm]; sc.cycles.samples = am; _sel([hi, lo]); bpy.ops.object.bake(type=tp)
        bpy.data.objects.remove(hi); lo.hide_render = True; print('assado', it.name, round(time.time() - t, 1), 's', flush=True)
    for nm, im in ims.items():
        im.filepath_raw = f'{pasta}/{atlas}_{nm}.png'; im.file_format = 'PNG'; im.save()
    for o, _ in U.values(): bpy.data.objects.remove(o)
    return finais
_sl = {}
def _slot(n):
    if n not in _sl: _sl[n] = bpy.data.materials.new(n)
    return _sl[n]
def exporta(finais, caminho, leveza, caminho_leve):
    """enfileira a versão leve (mesma UV, malha dizimada) e grava o glb com um material por atlas"""
    obs = []; tot = {}
    for it, leve, o in finais:
        o.hide_render = False
        for i, m in enumerate(o.data.materials): o.data.materials[i] = _slot(m.name.split('_')[0] + '_' + it.atlas)
        if leve:
            r = leveza.get(it.name, .5)
            if r < 1:
                md = o.modifiers.new('d', 'DECIMATE'); md.ratio = r; md.use_collapse_triangulate = True; _sel([o]); bpy.ops.object.modifier_apply(modifier='d'); o.data.validate()
        tot[o.name] = len(o.data.polygons); obs.append(o)
    for arq, L in ((caminho, obs), (caminho_leve, [o for o in obs if o.name[0] == 'L'])):
        _sel(L); bpy.ops.export_scene.gltf(filepath=arq, export_format='GLB', use_selection=True, export_yup=True, export_apply=True, export_animations=False, export_materials='EXPORT', export_normals=True, export_texcoords=True, export_vertex_color='NONE')
    print('TRIS', json.dumps(tot)); return tot
