# Atlas de folhagem (galho de folhas largas, fronde de samambaia, tufo de capim, galho de folhas miúdas): modelado e fotografado de cima.
# python3.11 folhas.py SAIDA.png   -> 1024x1024 RGBA, 4 células de 512 (galho | samambaia / capim | miúdas)
import bpy, math, random, sys
from mathutils import Vector, Matrix
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.cycles.use_denoising = False
sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = 1024; sc.view_settings.view_transform = 'Standard'; sc.render.image_settings.color_mode = 'RGBA'; sc.render.filepath = sys.argv[1]
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[1].default_value = .75
s = bpy.data.lights.new('s', 'SUN'); s.energy = 1.9; s.angle = .3; so = bpy.data.objects.new('s', s); so.rotation_euler = (.6, .35, 0); sc.collection.objects.link(so)
rn = random.Random(5); MT = {}
lin = lambda h: tuple(((v / 255 + .055) / 1.055) ** 2.4 for v in (h >> 16 & 255, h >> 8 & 255, h & 255)) + (1,)
def mat(h):
    if h not in MT:
        m = bpy.data.materials.new('m'); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value = lin(h); b.inputs['Roughness'].default_value = .62; m.use_backface_culling = False; MT[h] = m
    return MT[h]
def malha(V, F, h):
    me = bpy.data.meshes.new('f'); me.from_pydata(V, [], F); me.materials.append(mat(h)); [setattr(p, 'use_smooth', True) for p in me.polygons]; o = bpy.data.objects.new('f', me); sc.collection.objects.link(o)
def folha(p, ang, L, W, h, z, dobra=.25, curva=.3):
    """folha com nervura afundada, dobra e ponta caída"""
    V = []; F = []; n = 9; M = Matrix.Translation(p) @ Matrix.Rotation(ang, 4, 'Z') @ Matrix.Rotation(rn.uniform(-.5, .5), 4, 'Y')
    for i in range(n + 1):
        t = i / n; k = math.sin(math.pi * min(1, t ** .75 * 1.0)) ** .8 * W / 2 * (1 - .25 * t)
        for a in (-1, -.55, -.06, .06, .55, 1): V.append(M @ Vector((a * k, t * L, z + abs(a) * k * dobra - curva * L * t * t * .5 + (0 if abs(a) > .1 else -.01 * L) + .012 * L * math.sin(t * 40) * abs(a))))
    for i in range(n):
        for j in range(5): a = i * 6 + j; F.append((a, a + 1, a + 7, a + 6))
    malha(V, F, h)
def talo(P, r, h):
    V = []; F = []
    for i, p in enumerate(P):
        d = (Vector(P[min(i + 1, len(P) - 1)]) - Vector(P[max(0, i - 1)])).normalized(); s_ = Vector((-d.y, d.x, 0)); rr = r * (1 - .7 * i / len(P)); V += [Vector(p) - s_ * rr, Vector(p) + Vector((0, 0, rr)), Vector(p) + s_ * rr]
        if i: a = i * 3; F += [(a - 3, a - 2, a + 1, a), (a - 2, a - 1, a + 2, a + 1)]
    malha(V, F, h)
VD = [0x3f6a26, 0x4a7a2c, 0x355c22, 0x568436, 0x2d4f1f, 0x64893a, 0x7a8f40]
def galho(cx, cy, n, L, W, cor, R_):
    for g in range(R_):
        a0 = g * 2 * math.pi / R_ + rn.uniform(-.25, .25); C = Vector((cx, cy, 0)); P = [C + Vector((math.sin(-a0) * t * .33, math.cos(a0) * t * .33, .03 * g)) + Vector((rn.uniform(-.01, .01), 0, 0)) for t in (0, .33, .66, 1)]; talo(P, .006, 0x4a3b26)
        for i in range(n):
            t = .15 + .85 * i / n; p = P[0].lerp(P[-1], t); sd = 1 if i % 2 else -1; folha(p, a0 + sd * rn.uniform(.5, 1.1), L * rn.uniform(.75, 1.1), W * rn.uniform(.8, 1.15), rn.choice(cor), rn.uniform(0, .12) + .03 * g)
        folha(P[-1], a0, L, W, rn.choice(cor), .1)
galho(-.5, .5, 10, .19, .10, VD, 10)                                    # cima esquerda: folhas largas
galho(.5, -.5, 17, .095, .04, VD[1:] + [0x8a9a48], 13)                    # baixo direita: miúdas
P = [Vector((.5 + .02 * math.sin(t * 3), .04 + .9 * t, .05 * math.sin(t * 3))) for t in [i / 20 for i in range(21)]]; talo(P, .009, 0x55662c)      # fronde (base embaixo)
for i in range(1, 40):
    t = i / 40; p = P[int(t * 20)].lerp(P[min(20, int(t * 20) + 1)], t * 20 % 1); L = .40 * math.sin(math.pi * (t * .86 + .12)) ** .8
    for sd in (-1, 1): folha(p, -sd * (1.25 - .55 * t), L * rn.uniform(.92, 1.05), .034, rn.choice(VD[:5]), rn.uniform(0, .02), .4, .25)
for i in range(74):                                                  # tufo de capim (base embaixo)
    x = -.5 + rn.gauss(0, .10); L = rn.uniform(.35, .9); inc = (x + .5) * 1.2 + rn.uniform(-.2, .2); V = []; F = []; h = rn.choice([0x5d7a30, 0x6f8a3a, 0x8a9148, 0xa39a5c, 0x4c6a2a])
    for k in range(9):
        t = k / 8; c = Vector((x + math.sin(inc) * L * t * (.5 + .7 * t), -.985 + L * t * (1 - .22 * abs(inc) * t), rn.uniform(0, .004) + i * .004)); c.x = max(-.985, min(-.015, c.x)); ww = .0075 * (1 - t) ** .6; V += [c - Vector((ww, 0, 0)), c + Vector((ww, 0, .004))]
        if k: a = k * 2; F.append((a - 2, a - 1, a + 1, a))
    malha(V, F, h)
c = bpy.data.cameras.new('c'); c.type = 'ORTHO'; c.ortho_scale = 2; cam = bpy.data.objects.new('c', c); cam.location = (0, 0, 5); sc.collection.objects.link(cam); sc.camera = cam; bpy.ops.render.render(write_still=True)
