# Arena Split - itens, moto, empilhadeira, escada e torre do cenário (assets/modelos/cenario.glb + atlas cen_*.webp)
# python3.11 cenario.py previa PASTA nome1,nome2   -> fotos no Cycles, sem assar
# python3.11 cenario.py tudo SAIDA.glb PASTA_PNG    -> assa e exporta (use cenario.sh)
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cenario_lib import *
T3 = lambda x=0, y=0, z=0: Matrix.Translation((x, y, z))
RZ = lambda a: Matrix.Rotation(math.radians(a), 4, 'Z'); RX = lambda a: Matrix.Rotation(math.radians(a), 4, 'X'); RY = lambda a: Matrix.Rotation(math.radians(a), 4, 'Y')
MX = Matrix.Scale(-1, 4, (1, 0, 0))

def aro(w, h, r, z=0, n=4):
    """retângulo de cantos redondos (x, y) fechado"""
    P = []
    for cx, cy, a0 in ((w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180), (w / 2 - r, -h / 2 + r, 270)):
        for i in range(n + 1): a = math.radians(a0 + 90 * i / n); P.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return P
def fivela(m, loc, rot=(0, 0, 0), w=.032, col='plast_preto'):
    """fecho de engate rápido deitado no plano XY, fita ao longo de Y"""
    M = Matrix.Translation(Vector(loc)) @ rad3(rot); i = len(m.parts)
    m.box((w, .03, .008), (0, .012, .004), col, bevel=.0025); m.box((w * .82, .022, .0075), (0, -.014, .0038), col, bevel=.002)
    with m.m('hi'):
        for sx in (-1, 1): m.box((w * .17, .02, .004), (sx * w * .46, -.004, .005), col, bevel=.0015)
        m.box((w * .5, .003, .002), (0, .02, .0085), 'plast_cinza')
        for k in range(4): m.box((w * .5, .0012, .0014), (0, -.02 + k * .003, .0078), 'plast_cinza')
    for k in range(i, len(m.parts)): bmesh.ops.transform(m.parts[k][0], matrix=M, verts=m.parts[k][0].verts)

# ---------------- kit de primeiros socorros: bolsa de resgate em nylon ----------------
def kit():
    m = Item('c_kit', dens=900, dist=.010); W, D, H = .38, .20, .25
    m.soft((W, D, H), (0, 0, H / 2 + .004), 'nylon_verm', r=.045, n=(7, 5, 6), bulge=.014, ruga=.003, seed=1, chato=.9); corpo = len(m.parts) - 1
    for sy in (-1, 1):                                                            # vivo (debrum) nas quinas da frente e de trás
        P = [(x, sy * (D / 2 - .012), H / 2 + .004 + z) for x, z in aro(W - .012, H - .012, .05, n=4)]; m.tube(P + P[:1], .0042, 'nylon_preto', seg=5)
    P = [(W / 2 + .012, 0, .055), (W / 2 + .017, 0, .13), (W / 2 + .009, 0, .205), (W / 2 - .025, 0, H + .011), (.09, 0, H + .0215), (0, 0, H + .0245), (-.09, 0, H + .0215), (-W / 2 + .025, 0, H + .011), (-W / 2 - .009, 0, .205), (-W / 2 - .017, 0, .13), (-W / 2 - .012, 0, .055)]
    n = [(1, 0), (1, 0), (.85, .5), (.4, .9), (.05, 1), (0, 1), (-.05, 1), (-.4, .9), (-.85, .5), (-1, 0), (-1, 0)]
    m.ziper(P, (0, 1, 0), w=.03, dente=.0045)
    for sy in (.021, -.021): m.costura([(p[0] + a * .001, sy, p[2] + b * .001) for p, (a, b) in zip(P, n)], 'linha_verm')
    for x, z in ((.10, H + .0245), (.128, H + .021)):                               # dois cursores com cordão
        m.box((.014, .011, .006), (x, 0, z), 'aco_esc', bevel=.002)
    m.tube([(.10, .004, H + .021), (.088, .02, H + .022), (.078, .034, H + .014)], .0022, 'cruz', seg=4)
    # bolso da frente (+Y)
    F = D / 2 + .012
    m.soft((.27, .055, .165), (0, F + .012, .1), 'nylon_verm', r=.024, n=(6, 3, 5), bulge=.01, ruga=.0025, seed=2); bolso = len(m.parts) - 1
    P = [(-.128, F + .02, .165), (-.118, F + .02, .1865), (.118, F + .02, .1865), (.128, F + .02, .165)]; m.ziper(P, (0, 1, 0), w=.024, dente=.004)
    m.box((.012, .006, .01), (.105, F + .03, .191), 'aco_esc', bevel=.002)
    # remendo com a cruz, costurado
    Y = F + .0475; g = len(m.parts)
    m.prism(aro(.112, .112, .014), .003, (0, Y, .098), 'remendo', rot=(90, 0, 0), top=True)
    c, e = .042, .014; cr = [(-e, -c), (e, -c), (e, -e), (c, -e), (c, e), (e, e), (e, c), (-e, c), (-e, e), (-c, e), (-c, -e), (-e, -e)]
    with m.m('hi'): m.prism(cr, .0026, (0, Y + .0018, .098), 'cruz', rot=(90, 0, 0), top=True)
    m.costura([(x * .92, Y + .002, .098 + z * .92) for x, z in aro(.112, .112, .014)], 'linha_clara', fecha=True); m.costura([(x * .9, Y + .0032, .098 + z * .9) for x, z in cr], 'linha_verm', passo=.005, w=.001, fecha=True)
    m.box((.05, .0015, .012), (-.095, Y, .15), 'fita_preta'); m.texto('SOCORRO', .0095, (-.095, Y + .001, .15), (90, 0, 180), 'estencil_b', .0004)
    m.gruda(g, bolso, (0, 1, 0), Y - .0015, .0012, corta=2)
    # fitas que abraçam a bolsa e viram alça
    for sx in (-1, 1):
        x = sx * .158
        for sy in (1, -1): m.band(suave([(x, sy * (D / 2 + .006), .012), (x, sy * (D / 2 + .0145), .07), (x, sy * (D / 2 + .0155), .165), (x, sy * (D / 2 + .004), H - .016), (x * .95, sy * .062, H + .012), (x * .8, sy * .034, H + .036), (x * .55, sy * .018, H + .06), (x * .3, sy * .013, H + .067)], 2), .03, .0032, 'fita_preta')
        for sy in (-1, 1):
            for dx in (-.0125, .0125): m.costura([(x + dx, sy * (D / 2 + .0105), .03), (x + dx, sy * (D / 2 + .0162), .07), (x + dx, sy * (D / 2 + .0172), .16)], 'linha_clara', passo=.006)
            m.costura([(x - .012, sy * (D / 2 + .0174), .15), (x + .012, sy * (D / 2 + .0174), .175), (x - .012, sy * (D / 2 + .0174), .175), (x + .012, sy * (D / 2 + .0174), .15)], 'linha_clara', fecha=True)
        fivela(m, (x, D / 2 + .0162, .085), (-90, 0, 0), w=.036)
        # alça lateral com argola
        m.band([(sx * (W / 2 + .012), 0, .12), (sx * (W / 2 + .034), 0, .145), (sx * (W / 2 + .034), 0, .185), (sx * (W / 2 + .004), 0, .212)], .025, .003, 'fita_preta', side=(0, 1, 0))
        m.torus(.016, .0026, (sx * (W / 2 + .034), 0, .115), 'aco', axis='x', seg=12, rseg=5)
    m.soft((.115, .036, .03), (0, 0, H + .067), 'nylon_preto', r=.013, n=(4, 3, 3), bulge=.002, ruga=.001, seed=5)
    m.costura([(-.05, .0185, H + .067), (.05, .0185, H + .067)], 'linha_clara'); m.costura([(-.05, -.0185, H + .067), (.05, -.0185, H + .067)], 'linha_clara')
    g = len(m.parts); m.texto('PRIMEIROS\nSOCORROS', .036, (0, -D / 2, .135), (90, 0, 0), 'estencil_b', .0004, esp=1.25); m.gruda(g, corpo, (0, -1, 0), D / 2, .0004)

# ---------------- cunhete de munição e carregadores ----------------
def cunhete():
    m = Item('c_cunhete', dens=1000); L, W, H = .30, .16, .185              # comprimento em X, fecho na ponta +X
    m.prism(aro(L, W, .016, n=3), H - .006, (0, 0, H / 2 + .001), 'oliva', top=True)
    m.prism(aro(L + .007, W + .007, .018, n=3), .012, (0, 0, .006), 'oliva', top=True)       # barra inferior
    with m.m('hi'):                                                              # nervuras estampadas nas laterais
        for sy in (-1, 1):
            P = [(x, sy * (W / 2 + .0002), .083 + z) for x, z in aro(.245, .11, .02)]; m.tube(P + P[:1], .0022, 'oliva', seg=8)
        P = [(-L / 2 - .0002, y, .083 + z) for y, z in aro(.115, .11, .02)]; m.tube(P + P[:1], .0022, 'oliva', seg=8)
    m.prism(aro(L + .014, W + .014, .02, n=3), .026, (0, 0, H + .003), 'oliva', bevel=.003, top=True)     # tampa
    m.prism(aro(.235, .105, .016, n=3), .005, (0, 0, H + .018), 'oliva', top=True)
    with m.m('hi'): m.prism(aro(L + .006, W + .006, .018), .004, (0, 0, H - .012), 'borracha', top=True)      # vedação
    # alça dobrável
    for sx in (-1, 1): m.box((.018, .034, .010), (sx * .07, 0, H + .025), 'oliva2', bevel=.002); m.cyl(.0045, .042, (sx * .07, 0, H + .029), 'aco_esc', seg=8)
    m.band([(-.07, 0, H + .03), (-.066, 0, H + .046), (-.05, 0, H + .057), (.05, 0, H + .057), (.066, 0, H + .046), (.07, 0, H + .03)], .024, .0035, 'oliva2', side=(0, 1, 0))
    # fecho em alavanca na ponta +X
    X = L / 2
    m.box((.004, .066, .075), (X + .002, 0, H - .062), 'oliva2')
    for sy in (-1, 1): m.box((.018, .006, .03), (X + .009, sy * .027, H - .078), 'oliva2', bevel=.002); m.tube([(X + .013, sy * .021, H - .072), (X + .017, sy * .021, H - .03), (X + .015, sy * .021, H + .004), (X + .009, sy * .021, H + .011)], .0026, 'aco_esc', seg=5)
    m.tube([(X + .009, -.021, H + .011), (X + .009, .021, H + .011)], .0026, 'aco_esc', seg=5); m.cyl(.0035, .062, (X + .012, 0, H - .076), 'aco_esc', seg=8)
    m.band([(X + .013, 0, H - .022), (X + .019, 0, H - .05), (X + .015, 0, H - .095), (X + .012, 0, H - .125), (X + .021, 0, H - .137)], .036, .003, 'oliva2', side=(0, 1, 0))
    m.box((.008, .05, .012), (X + .009, 0, H + .008), 'oliva2', bevel=.002)
    # dobradiça na outra ponta
    m.cyl(.005, .1, (-X - .009, 0, H - .008), 'aco_esc', seg=8)
    for sy in (-1, 0, 1): m.box((.005, .024, .04), (-X - .003, sy * .036, H - .026), 'oliva2')
    with m.m('hi'):
        for sy in (-.045, -.03, -.006, .006, .03, .045): m.ball(.0028, (-X - .006, sy, H - .038), 'aco_esc', sub=1)
        for sy in (-.024, .024):
            for z in (-.03, -.094): m.ball(.0032, (X + .004, sy, H + z), 'aco_esc', sub=1)
    for sy, r in ((-1, 0), (1, 180)):
        m.texto('200 CART', .026, (0, sy * (W / 2 + .0006), .118), (90, 0, r)); m.texto('7,62 x 51 mm', .021, (0, sy * (W / 2 + .0006), .088), (90, 0, r)); m.texto('COMUM  LOTE 26-07', .013, (0, sy * (W / 2 + .0006), .06), (90, 0, r))
    m.texto('MUNIÇÃO', .024, (0, .034, H + .0212), (0, 0, 0)); m.texto('EXPLOSIVO 1.4 S', .012, (0, -.036, H + .0212), (0, 0, 0))
    # carregador de fuzil deitado de lado, com cartuchos aparecendo
    c = Item('c_carreg', dens=1100); t = .023
    F = [(.031, .0), (-.031, .0), (-.031, -.06), (-.026, -.115), (-.015, -.172), (.045, -.183), (.035, -.12), (.031, -.06)]
    c.prism(F, t, (0, 0, 0), 'carreg', bevel=.0025); c.prism([(-.019, -.169), (-.013, -.181), (.052, -.194), (.049, -.181)], t + .006, col='carreg', bevel=.002)
    with c.m('hi'):
        for sx in (-1, 1):
            for k in range(5): c.box((.0016, .046, .004), (sx * (t / 2 + .0002), .004 + k * k * .0009, -.085 - k * .018), 'carreg', bevel=.0008, rot=(-4 - k * 3, 0, 0))
            c.tube([(sx * t / 2, -.02, -.012), (sx * t / 2, -.02, -.07), (sx * t / 2, -.014, -.12)], .0016, 'carreg', seg=6)
            for z in (-.03, -.055): c.cyl(.0032, .002, (sx * t / 2, .016, z), 'plast_preto', axis='x', seg=10)
    for sx in (-1, 1): c.box((.0022, .05, .012), (sx * (t / 2 - .0015), .001, .004), 'carreg')
    c.cyl(.0048, .044, (.0038, -.004, .0042), 'latao', seg=8); c.cyl(.0026, .017, (.0038, .0255, .0042), 'cobre', seg=6, r2=.0006)
    c.cyl(.0048, .044, (-.0038, -.004, -.0015), 'latao', seg=8)
    for k in range(len(c.parts)): bmesh.ops.transform(c.parts[k][0], matrix=T3(0, 0, t / 2 + .003) @ RY(90), verts=c.parts[k][0].verts)
    # cartucho solto deitado
    b = Item('c_cart', dens=900); b.lathe([(0, 0), (.0062, 0), (.0062, .002), (.005, .003), (.0062, .005), (.006, .04), (.0042, .045), (.0042, .052), (.0039, .053), (.0036, .062), (.002, .07), (0, .074)], (0, 0, .0062), 'latao', axis='y', seg=9)
    with b.m('hi'): b.lathe([(.0043, .0515), (.0041, .054), (.0038, .063), (.0022, .0712), (0, .075)], (0, 0, .0062), 'cobre', axis='y', seg=24)

# ---------------- colete balístico em pé ----------------
def colete():
    m = Item('c_colete', dens=720, dist=.008); V, V2 = 'nylon_verde', 'nylon_verde2'
    dobra = lambda k: (lambda x, y, z: (x, y - k * x * x * 6, z))
    def painel(y, sg, seed):       # painel com placa: ombros recortados e curva do peito
        i = len(m.parts); w, h = .295, .40
        def forma(x, yy, z):
            t = (z + h / 2) / h; k = 1 if t < .62 else 1 - (t - .62) / .38 * .36
            return (x * k, yy, z)
        m.soft((w, .042, h), (0, 0, h / 2 + .03), V, r=.018, n=(8, 2, 9), bulge=.007, ruga=.0022, seed=seed, forma=forma, rfreq=12)
        # vivo do contorno
        P = []
        for z in (.045, .15, .25, .275): P.append((.1475, z))
        P += [(.135, .32), (.112, .385), (.096, .424)]; m.alvo = i + 1; Q = P + [(-x, z) for x, z in P[::-1]]
        m.tube([(x, 0, z) for x, z in Q], .0055, V2, seg=5); return i
    a = painel(.1, 1, 3)
    # fitas MOLLE do painel da frente, acima dos bolsos
    def molle(zs, w, y):
        for z in zs:
            hw = w / 2 * (1 if z < .28 else 1 - (z - .28) / .15 * .33)
            m.band([(-hw, y - .002, z), (-hw * .5, y + .001, z), (0, y + .002, z), (hw * .5, y + .001, z), (hw, y - .002, z)], .025, .0022, 'fita_verde', side=(0, 0, 1))
            n = int(hw * 2 / .038)
            for k in range(n + 1): x = -hw + .004 + k * (2 * hw - .008) / n; m.costura([(x, y + .0045, z - .011), (x, y + .0045, z + .011)], 'linha_verde', passo=.004, w=.0018)
    molle((.262, .30), .262, .0265)
    # painel de velcro com identificação
    m.box((.15, .004, .055), (0, .026, .372), 'velcro'); m.box((.105, .003, .03), (0, .029, .374), 'remendo'); m.texto('TIPO  O +', .019, (0, .0308, .374), (90, 0, 180), 'estencil_p', .0005)
    m.costura([(x, .0285, .372 + z) for x, z in aro(.145, .05, .004)], 'linha_verde', fecha=True)
    # três porta-carregadores com carregador à mostra e elástico
    j = len(m.parts)
    m.soft((.082, .046, .148), (0, .046, .122), V, r=.012, n=(4, 3, 4), bulge=.004, ruga=.0018, seed=7)
    m.prism([(.034, .06), (.034, .222), (.058, .222), (.058, .06)], .064, col='carreg', bevel=.003); m.box((.07, .03, .012), (0, .046, .226), 'carreg', bevel=.003)
    with m.m('hi'):
        for k in range(3): m.box((.05, .0016, .005), (0, .0588, .203 - k * .009), 'carreg', bevel=.0007)
    m.band([(0, .0715, .118), (0, .074, .16), (0, .073, .2), (0, .066, .236), (0, .05, .241), (0, .03, .232), (0, .024, .2)], .022, .003, 'fita_preta'); m.box((.026, .006, .026), (0, .0745, .195), 'plast_preto', bevel=.003)
    for z in (.075, .115): m.band([(-.042, .062, z), (-.03, .071, z), (0, .0745, z), (.03, .071, z), (.042, .062, z)], .022, .002, 'fita_verde', side=(0, 0, 1)); [m.costura([(x, .0755 - abs(x) * .09, z - .01), (x, .0755 - abs(x) * .09, z + .01)], 'linha_verde', passo=.004, w=.0016) for x in (-.026, 0, .026)]
    m.costura([(-.036, .069, .188), (0, .0712, .188), (.036, .069, .188)], 'linha_verde')
    m.dup(j, [T3(-.09, -.005) @ RZ(5), T3(.09, -.005) @ RZ(-5)])
    m.warp(a, lambda x, y, z: (x, y + .085 - .9 * x * x - (z - .03) * .13, z)); 
    # painel das costas
    b = painel(-.1, -1, 4); g = len(m.parts); alvo = m.alvo
    for z in (.1, .138, .176, .214, .252): m.band([(-.13, -.0245, z), (0, -.028, z), (.13, -.0245, z)], .025, .0022, 'fita_verde', side=(0, 0, 1)); [m.costura([(x, -.0295 + abs(x) * .025, z - .011), (x, -.0295 + abs(x) * .025, z + .011)], 'linha_verde', passo=.004, w=.0018) for x in (-.12, -.08, -.04, 0, .04, .08, .12)]
    m.box((.2, .004, .06), (0, -.0265, .33), 'velcro'); m.box((.17, .003, .042), (0, -.0295, .33), 'nylon_preto'); m.texto('ARENA', .034, (0, -.0315, .33), (90, 0, 0), 'estencil_b', .0006)
    m.gruda(g, alvo, (0, -1, 0), .024, .0008, corta=2)
    m.band([(-.05, -.018, .39), (-.045, -.045, .415), (0, -.052, .422), (.045, -.045, .415), (.05, -.018, .39)], .026, .005, 'fita_preta', side=(0, 0, 1))
    m.warp(b, lambda x, y, z: (x, y - .095 + .9 * x * x + (z - .03) * .13, z))
    # alças de ombro acolchoadas com regulagem
    k = len(m.parts); yf, yb = .032, -.042
    P = [(.077, .072, .365), (.079, .05, .425), (.082, .03, .466), (.085, 0, .487), (.085, -.03, .468), (.082, -.052, .427), (.079, -.074, .37)]
    m.band(suave(P, 2), .058, .016, V, wf=lambda t: .82 + .3 * math.sin(t * math.pi))
    for dx in (-.024, .024): m.costura([(p[0] + dx * (.82 + .3 * math.sin(i / 6 * math.pi)), p[1] * 1.0, p[2] + .009) for i, p in enumerate(P)], 'linha_verde')
    m.band([(.077, .083, .345), (.079, .062, .42), (.082, .037, .47)], .028, .0025, 'fita_preta'); fivela(m, (.0785, .071, .398), (72, 0, 180), w=.036)
    m.dup(k, [MX])
    # faixa abdominal (cummerbund) com fitas e bolsos laterais
    k = len(m.parts)
    C = [(.137, .062, 0), (.168, .045, 0), (.187, .0, 0), (.168, -.05, 0), (.135, -.075, 0)]
    m.band([(x, y, .115) for x, y, _ in C], .14, .011, V, side=(0, 0, 1))
    for z in (.068, .115, .162):
        m.band([(x * 1.0 + (x - .1) * .09, y * 1.09, z) for x, y, _ in C], .025, .003, 'fita_verde', side=(0, 0, 1))
        m.costura([(.1935, y, z + e) for y in (-.018, .02) for e in (-.011, .011)][:2], 'linha_verde', passo=.004, w=.002)
    m.dup(k, [MX])
    # rádio com antena no lado esquerdo, tira-tensão e torniquete no direito
    m.soft((.05, .072, .13), (.212, -.002, .118), V, r=.012, n=(3, 4, 4), bulge=.004, ruga=.0015, seed=9); m.box((.036, .056, .075), (.212, -.002, .2), 'plast_preto', bevel=.004)
    m.cyl(.007, .02, (.206, .012, .246), 'plast_preto', axis='z', seg=8); m.tube([(.206, .012, .25), (.208, .012, .33), (.214, .013, .42)], .0042, 'mangueira', seg=6, r2=.003)
    m.cyl(.0075, .014, (.214, -.018, .244), 'plast_cinza', axis='z', seg=10); m.band([(.238, -.002, .1), (.239, -.002, .16), (.236, -.002, .215), (.226, -.002, .241), (.2, -.002, .242)], .02, .0025, 'fita_preta', side=(0, 1, 0))
    m.tube([(.2, .028, .235), (.19, .05, .29), (.15, .07, .345), (.125, .075, .372)], .003, 'mangueira', seg=5); m.box((.024, .018, .042), (.112, .073, .373), 'plast_preto', bevel=.004)
    m.soft((.045, .075, .12), (-.21, -.002, .112), V2, r=.013, n=(3, 4, 4), bulge=.005, ruga=.0018, seed=10); m.soft((.05, .08, .035), (-.212, -.002, .172), V2, r=.012, n=(3, 4, 2), bulge=.002, ruga=.001, seed=11)
    m.box((.003, .034, .034), (-.2375, -.002, .115), 'remendo'); 
    with m.m('hi'): m.box((.003, .024, .0075), (-.2385, -.002, .115), 'cruz'); m.box((.003, .0075, .024), (-.2385, -.002, .115), 'cruz')

# ---------------- saco de areia: ráfia/juta cheia, achatada pelo peso, boca dobrada e costurada ----------------
def saco():
    for nome, sd in (('c_saco', 1), ('c_saco2', 5)):
        m = Item(nome, dens=560, dist=.022); L, W, H = .57, .34, .17
        def forma(x, y, z, sd=sd):
            u = max(-1, min(1, x / (L / 2))); v = max(-1, min(1, y / (W / 2))); e = (1 - abs(u) ** 3.2 * .74) * (1 - abs(v) ** 4 * .22)          # almofada: fina na ponta costurada
            q = 1 - .10 * abs(u) ** 4 + .03 * math.sin(u * 2.6 + sd)
            fr = .010 * abs(u) ** 5 * math.sin(v * 13 + sd * 2)                                                # franzido perto da costura
            return (x + .008 * math.sin(v * 3 + sd) * abs(u), y * q, z * e + fr + .008 * math.sin(u * 2.4 + sd * 1.3) * (1 - u * u))
        m.soft((L, W, H), (0, 0, H / 2), 'juta', r=.07, n=(9, 6, 3), bulge=.006, ruga=.0055, seed=sd, forma=forma, rfreq=6, alta=8)
        N = 10
        def beira(sx, x0, larg):
            return [(sx * x0, (a / N - .5) * larg, H / 2 + .007 * math.sin((a / N * 2 - 1) * 5 + sd * 2) + .003) for a in range(N + 1)]
        P = beira(1, L / 2 + .012, W * .84); m.band(P, .062, .009, 'juta_esc', side=(1, 0, -.1))
        for off in (.006, .013):
            for dz in (.0045, -.0045): m.costura([(x + off, y, z + dz) for x, y, z in P], 'barbante', passo=.012, w=.003, h=.0016)
        P = beira(-1, L / 2 + .002, W * .82); m.band(P, .036, .009, 'juta_esc', side=(1, 0, .1))
        for dz in (.0045, -.0045): m.costura([(x - .006, y, z + dz) for x, y, z in P], 'barbante', passo=.012, w=.003, h=.0016)
        g = len(m.parts); m.texto('AREIA' if sd == 1 else '7 BIS', .055, (-.03, .0, H), (0, 0, 6), 'juta_esc', .0006); m.gruda(g, 1, (0, 0, 1), H, .0004)

# ---------------- moto trail ----------------
def roda(nome, r_pneu, dianteira):
    """pneu com cravos, aro, raios cruzados, cubo e disco; eixo em X, centro na origem"""
    m = Item(nome, atlas='B', dens=300, chao=False, dist=.003); R = .34; Rc = R - r_pneu; lw = .82 if dianteira else 1.0
    a = len(m.parts); m.torus(Rc - .004, r_pneu - .006, (0, 0, 0), 'borracha', axis='x', seg=26, rseg=8); m.warp(a, lambda x, y, z: (x * lw, y, z))
    n = 26; a = len(m.parts)
    m.box((r_pneu * .62, .034, .016), (0, 0, R - .006), 'borracha'); m.box((r_pneu * .5, .026, .016), (r_pneu * .62 * lw, .035, R - .017), 'borracha', rot=(0, 38, 0)); m.box((r_pneu * .5, .026, .016), (-r_pneu * .62 * lw, .035, R - .017), 'borracha', rot=(0, -38, 0))
    m.dup(a, [RX(360 / n * k) for k in range(1, n)])
    ra = Rc - r_pneu * .72
    m.lathe([(ra + .012, -.026), (ra + .012, -.022), (ra - .004, -.016), (ra - .008, 0), (ra - .004, .016), (ra + .012, .022), (ra + .012, .026), (ra + .004, .024), (ra - .012, 0), (ra + .004, -.024), (ra + .012, -.026)], (0, 0, 0), 'aluminio', axis='x', seg=26)
    m.lathe([(0, -.05), (.03, -.05), (.03, -.04), (.052, -.036), (.052, -.028), (.03, -.02), (.028, .02), (.052, .028), (.052, .036), (.03, .04), (.03, .05), (0, .05)], (0, 0, 0), 'aluminio', axis='x', seg=14)
    a = len(m.parts)
    for sx, s2 in ((1, 1), (-1, -1)):
        m.tube([(sx * .032, .046 * s2, .012), (sx * .004, 0 + .055 * s2, ra - .004)], .0021, 'cromado', seg=3); 
    m.dup(a, [RX(360 / 16 * k) for k in range(1, 16)])
    m.lathe([(.075, -.0022), (.118 if dianteira else .1, -.0022), (.118 if dianteira else .1, .0022), (.075, .0022), (.075, -.0022)], (.062, 0, 0), 'aco', axis='x', seg=20)
    a = len(m.parts); m.box((.004, .016, .05), (.06, 0, .055), 'grafite'); m.dup(a, [RX(72 * k) for k in range(1, 5)])
    with m.m('hi'):
        for k in range(20): a_ = math.radians(k * 18); m.cyl(.005, .0062, (.062, .096 * math.cos(a_), .096 * math.sin(a_)), 'estencil_p', axis='x', seg=8)
    if not dianteira:
        m.lathe([(.055, -.003), (.098, -.003), (.098, .003), (.055, .003), (.055, -.003)], (-.066, 0, 0), 'aco_esc', axis='x', seg=22)
    m.cyl(.011, .16, (0, 0, 0), 'aco_esc', axis='x', seg=8)

def moto():
    roda('c_rodaf', .044, True); roda('c_rodat', .056, False)
    m = Item('c_moto', atlas='B', dens=330, dist=.003, chao=False); Q = 'quadro'
    lados = lambda P: [[(sx * x, y, z) for x, y, z in P] for sx in (-1, 1)]
    # quadro tubular
    m.tube(suave([(0, .37, .93), (0, .2, .865), (0, 0, .80), (0, -.13, .72), (0, -.165, .56), (0, -.15, .40)], 2), .021, Q, seg=8); m.cyl(.03, .15, (0, .375, .925), Q, axis='z', seg=10, rot=(27, 0, 0))
    m.tube([(0, .36, .87), (0, .27, .62), (0, .245, .5)], .02, Q, seg=8)
    for P in lados([(.0, .25, .52), (.06, .235, .42), (.085, .2, .28), (.09, .08, .235), (.09, -.08, .24), (.085, -.155, .32), (.07, -.16, .44)]): m.tube(suave(P, 2), .0135, Q, seg=6)
    for P in lados([(.05, -.08, .775), (.085, -.25, .795), (.09, -.5, .825), (.07, -.74, .85)]): m.tube(P, .0115, Q, seg=6)
    for P in lados([(.05, -.165, .56), (.085, -.32, .69), (.09, -.5, .815)]): m.tube(P, .0105, Q, seg=6)
    # balança, amortecedor e mola
    for sx in (-1, 1): m.prism([(-.12, .445), (-.12, .395), (-.4, .335), (-.65, .32), (-.67, .34), (-.65, .362), (-.4, .385)], .026, (sx * .084, 0, 0), 'aluminio', bevel=.004)
    m.box((.16, .07, .045), (0, -.235, .39), 'aluminio', bevel=.006); m.cyl(.018, .2, (0, -.145, .42), 'aco_esc', axis='x', seg=10)
    m.tube([(0, -.225, .43), (0, -.17, .74)], .016, 'cromado', seg=8); m.tube([(0, -.196, .60), (0, -.17, .745)], .026, 'aco_esc', seg=8)
    H = [(.034 * math.cos(t * 2 * math.pi / 8), -.222 + .045 * t / 48 + .034 * math.sin(t * 2 * math.pi / 8), .455 + .23 * t / 48) for t in range(49)]; m.tube(H, .0058, 'sinal', seg=4)
    # motor: cárter, tampas, cilindro com aletas, cabeçote
    m.prism([(.2, .29), (.215, .4), (.15, .455), (-.02, .47), (-.13, .45), (-.16, .37), (-.12, .275), (.05, .245)], .17, (0, 0, 0), 'motor', bevel=.014, seg=2, r=.03, n=2)
    for sx, y, z, r, w in ((1, .075, .355, .082, .04), (1, -.055, .375, .055, .03), (-1, .085, .35, .07, .04), (-1, -.075, .38, .05, .03)):
        m.cyl(r, w, (sx * (.085 + w / 2 - .004), y, z), 'motor' if sx > 0 else 'aluminio', axis='x', seg=18, bevel=.01, bseg=2)
        with m.m('hi'):
            for k in range(6): a = k * 1.047 + .3; m.cyl(.0052, .006, (sx * (.085 + w - .003), y + (r - .012) * math.cos(a), z + (r - .012) * math.sin(a)), 'aco_esc', axis='x', seg=6)
    inc = -14; cb = Vector((0, .085, .455)); up = Vector((0, math.sin(math.radians(14)), math.cos(math.radians(14))))
    ate = lambda t, dy=0, x=0: tuple(cb + up * t + Vector((x, dy * up.z, -dy * up.y)))
    m.box((.115, .115, .15), ate(.075), 'motor', bevel=.01, rot=(inc, 0, 0))
    i = len(m.parts); m.prism(aro(.158, .166, .02, n=2), .0055, ate(.022), 'motor', rot=(inc, 0, 0), top=True); m.dup(i, [T3(*(up * .0165 * k)) for k in range(1, 8)])
    m.box((.125, .13, .07), ate(.185), 'motor', bevel=.01, rot=(inc, 0, 0)); i = len(m.parts); m.prism(aro(.172, .18, .02, n=2), .0055, ate(.158), 'motor', rot=(inc, 0, 0), top=True); m.dup(i, [T3(*(up * .017 * k)) for k in range(1, 4)])
    m.box((.095, .14, .04), ate(.235), 'motor', bevel=.012, seg=2, rot=(inc, 0, 0)); m.cyl(.03, .15, ate(.232, -.035), 'motor', axis='x', seg=12, bevel=.004, rot=(inc, 0, 0))
    m.cyl(.006, .035, ate(.2, .02, .078), 'remendo', axis='x', seg=8); m.tube(suave([ate(.2, .02, .09), (.115, .06, .7), (.06, 0, .76)], 3), .004, 'mangueira', seg=5)
    # carburador, filtro de ar, coletor
    m.cyl(.026, .07, (.0, -.005, .625), 'mangueira', axis='y', seg=10); m.cyl(.03, .05, (0, -.055, .625), 'aluminio', axis='y', seg=12, bevel=.004); m.box((.05, .045, .05), (0, -.055, .585), 'aluminio', bevel=.006); m.cyl(.02, .04, (0, -.055, .665), 'plast_preto', axis='z', seg=10)
    m.soft((.15, .13, .16), (0, -.235, .66) if False else (0, -.3, .68), 'plast_preto', r=.03, n=(3, 3, 3), bulge=.004)
    # escapamento: curva na frente, sobe pela direita e termina no silencioso
    m.tube(suave([(.035, .175, .635), (.045, .245, .615), (.07, .285, .54), (.105, .27, .40), (.135, .19, .315), (.148, .05, .30), (.15, -.09, .36), (.142, -.2, .48), (.135, -.29, .565)], 3), .0175, 'escap', seg=8)
    m.tube([(.135, -.29, .565), (.136, -.33, .59)], .02, 'escap', seg=8, r2=.04); m.tube([(.136, -.33, .59), (.14, -.74, .735)], .046, 'aluminio', seg=12); m.tube([(.14, -.735, .733), (.14, -.76, .742)], .046, 'grafite', seg=12, r2=.03); m.tube([(.14, -.75, .738), (.14, -.785, .75)], .014, 'estencil_p', seg=8)
    m.prism([(-.36, .575), (-.36, .655), (-.62, .75), (-.62, .665)], .008, (.186, 0, 0), 'grafite', bevel=.002, r=.012, n=2)
    with m.m('hi'):
        for t in (.12, .3, .5, .7, .88): m.cyl(.007, .003, (.191, -.36 - .26 * t, .618 + .09 * t), 'estencil_p', axis='x', seg=10)
        for t in (.03, .97): p = Vector((.136, -.33, .59)).lerp(Vector((.14, -.74, .735)), t); q = Vector((.14, -.74, .735)) - Vector((.136, -.33, .59)); m.tube([p - q * .012, p + q * .012], .0485, 'aco', seg=32)
    # corrente, coroa protegida, guia
    X = -.066; r1, r2 = .032, .098; c1, c2 = (-.075, .38), (-.62, .34)
    for sg in (1, -1): m.band([(X, c1[0], c1[1] + sg * r1), (X, c2[0] + .01, c2[1] + sg * r2 * .98)], .012, .011, 'aco_esc')
    with m.m('hi'):
        for sg in (1, -1):
            A_ = Vector((X, c1[0], c1[1] + sg * r1)); B_ = Vector((X, c2[0] + .01, c2[1] + sg * r2 * .98)); d = B_ - A_; an = math.degrees(math.atan2(d.z, -d.y)); n = 34
            for k in range(n): p = A_ + d * (k + .5) / n; m.box((.0145 if k % 2 else .0115, d.length / n * 1.25, .0085), p, 'aco' if k % 2 else 'aco_esc', bevel=.002, rot=(-an, 0, 0)); m.cyl(.0026, .0165, p + d * .5 / n, 'cromado', axis='x', seg=6)
    m.prism([(-.2, .43), (-.2, .455), (-.45, .47), (-.6, .465), (-.6, .447), (-.45, .45)], .022, (X, 0, 0), 'plast_preto', bevel=.003)
    # tanque, banco, carenagens, paralamas
    def ft(x, y, z):
        t = (y - .14) / .21; w = 1 - .30 * max(0, -t) ** 1.4 - .12 * max(0, t) ** 3; return (x * w * (1 - .16 * max(0, (z - .92) / .1)), y, z + .035 * t - .03 * max(0, -t) ** 2 - (.022 if z < .9 and abs(x) < .05 else 0))
    m.soft((.25, .40, .19), (0, .14, .925), 'pintura', r=.062, n=(6, 7, 5), bulge=.016, forma=None); k = len(m.parts); m.warp(k - 2, ft); tq = k - 1
    m.lathe([(0, .02), (.024, .018), (.03, .008), (.03, 0), (.038, -.004), (.038, -.014)], (0, .17, 1.044), 'cromado', seg=14)
    for sx in (-1, 1):       # abas do tanque
        k = len(m.parts); m.prism([(.10, .97), (.36, .97), (.405, .90), (.33, .76), (.24, .69), (.17, .80), (.05, .86)], .014, (sx * .128, 0, 0), 'pintura', bevel=.004, r=.03, n=2); m.warp(k, lambda x, y, z: (x + math.copysign(.03 * max(0, (y - .15) / .25) - .012, x), y, z))
        k = len(m.parts); m.prism([(-.06, .80), (-.42, .845), (-.52, .815), (-.36, .69), (-.2, .60), (-.12, .63)], .016, (sx * .1, 0, 0), 'pintura', bevel=.004, r=.03, n=2)
        m.texto('T-250', .05, (sx * .109, -.27, .745), (90, 0, 90 if sx > 0 else -90), 'estencil_p', .0008)
        g = len(m.parts); m.texto('TRILHA', .05, (sx * .13, .23, .895), (90, 0, 90 if sx > 0 else -90), 'estencil_p', .0006); m.gruda(g, g - 3, (sx, 0, 0), .13, .0008)
    def fb(x, y, z): t = (y + .30) / .33; return (x * (1 - .30 * max(0, t) ** 2 + .08 * max(0, -t)), y, z + .055 * max(0, t) ** 2 + .028 * max(0, -t) - .10 * x * x * 4)
    m.soft((.21, .66, .075), (0, -.32, .885), 'couro', r=.03, n=(5, 8, 3), bulge=.006, ruga=.0012, seed=3); m.warp(len(m.parts) - 2, fb)
    m.costura([(sx_, y, .9245 + (.055 * max(0, (y + .3) / .33) ** 2 + .028 * max(0, -(y + .3) / .33)) - .4 * sx_ ** 2) for sx_, y in [(-.07, -.05), (-.082, -.3), (-.085, -.6), (.085, -.6), (.082, -.3), (.07, -.05)]], 'linha_clara', passo=.009, w=.0018)
    def pt(x, y, z): t = max(0, -(y + .35) / .65); return (x * (1 - .25 * t), y, z + .05 * t - .10 * t ** 3 - 1.6 * x * x)
    m.soft((.17, .66, .014), (0, -.68, .845), 'pintura', r=.006, n=(4, 7, 1), bulge=0); m.warp(len(m.parts) - 2, pt)
    m.box((.10, .035, .05), (0, -.965, .838), 'lente_verm', bevel=.01); m.box((.11, .02, .06), (0, -.945, .838), 'plast_preto', bevel=.006); m.box((.17, .004, .12), (0, -.965, .725), 'remendo', rot=(-18, 0, 0)); m.box((.03, .012, .12), (0, -.945, .77), 'plast_preto')
    m.texto('AS 2026', .036, (0, -.9685, .724), (72, 0, 0), 'estencil_p', .0006)
    for sx in (-1, 1): m.cyl(.006, .06, (sx * .09, -.925, .84), 'plast_preto', axis='x', seg=6); m.ball(.022, (sx * .13, -.925, .84), 'lente_amb', scale=(1.2, .9, .8), sub=1)
    # bagageiro
    for P in lados([(.075, -.52, .87), (.085, -.6, .935), (.085, -.88, .945), (.06, -.92, .945), (0, -.925, .945)]): m.tube(P, .008, Q, seg=6)
    for y in (-.66, -.74, -.82): m.cyl(.006, .17, (0, y, .943), Q, axis='x', seg=6)
    # suspensão dianteira
    fy = lambda z: .74 - .51 * (z - .34)
    for sx in (-1, 1):
        x = sx * .093; m.tube([(x, fy(.60) - .0, .60), (x, fy(1.03), 1.03)], .0185, 'cromado', seg=10); m.tube([(x, fy(.33), .33), (x, fy(.62), .62)], .026, 'grafite', seg=10); m.box((.04, .06, .07), (x, .745, .345), 'grafite', bevel=.01, rot=(27, 0, 0))
        k = len(m.parts); pr = []; 
        for j in range(9): z = j / 8 * .19; pr += [(.034 - .006 * j / 8, z), (.026 - .004 * j / 8, z + .012)]
        m.lathe(pr, (x, fy(.60), .60), 'mangueira', seg=10, rot=(27, 0, 0))
        m.tube([(sx * .12, fy(.56), .56), (sx * .123, fy(.45), .45)], .014, 'grafite', seg=6)
    for z, h in ((.835, .035), (1.0, .03)): m.prism([(-.125, -.03), (.125, -.03), (.125, .028), (.05, .045), (-.05, .045), (-.125, .028)], h, (0, fy(z) - .012, z), 'grafite', bevel=.006, rot=(27, 0, 0), r=.018, n=2, top=True)
    m.cyl(.018, .02, (0, .375, 1.022), 'cromado', axis='z', seg=6, rot=(27, 0, 0))
    m.box((.05, .075, .06), (.1, .672, .325), 'grafite', bevel=.008) if False else m.box((.045, .06, .085), (.078, .655, .385), 'grafite', bevel=.01, rot=(27, 0, 0))
    m.tube(suave([(.085, .65, .43), (.115, .60, .6), (.12, .52, .82), (.1, .45, 1.0), (.2, .37, 1.1)], 3), .0045, 'mangueira', seg=5)
    def pf(x, y, z): t = (y - .74) / .33; return (x * (1 - .30 * abs(t) ** 2.4), y, z - .15 * max(0, t) ** 1.8 - .05 * max(0, -t) ** 2 - 3.2 * x * x)
    m.soft((.135, .64, .012), (0, .755, .79), 'pintura', r=.005, n=(4, 10, 1), bulge=0); m.warp(len(m.parts) - 2, pf); m.box((.07, .12, .03), (0, .60, .80), 'plast_preto', bevel=.006)
    # máscara do farol
    k = len(m.parts); m.soft((.21, .10, .23), (0, .525, .945), 'pintura', r=.045, n=(5, 3, 5), bulge=.012); m.warp(k, lambda x, y, z: (x * (1 - .25 * max(0, (z - .95) / .11)), y - .35 * (z - .9) - 1.6 * x * x, z)); 
    m.lathe([(.078, -.02), (.078, .008), (.070, .012), (.066, .006)], (0, .578, .925), 'grafite', axis='y', seg=18, rot=(12, 0, 0)); m.lathe([(.068, 0), (.055, .012), (.03, .019), (0, .021)], (0, .582, .925), 'lente', axis='y', seg=18, rot=(12, 0, 0))
    for sx in (-1, 1): m.cyl(.006, .07, (sx * .13, .48, .905), 'plast_preto', axis='x', seg=6); m.ball(.023, (sx * .178, .48, .905), 'lente_amb', scale=(1.2, .9, .8), sub=1)
    # painel, guidão, manoplas, manetes, espelhos
    m.lathe([(0, .022), (.036, .02), (.042, .008), (.042, -.02), (.03, -.03), (0, -.03)], (-.035, .45, 1.065), 'plast_preto', seg=12, rot=(-35, 0, 0)); m.lathe([(0, .0235), (.034, .0225)], (-.035, .45, 1.065), 'vidro_esc', seg=12, rot=(-35, 0, 0)) if False else None
    with m.m('hi'): m.lathe([(0, .0232), (.034, .0212), (.034, .018), (0, .018)], (-.035, .45, 1.065), 'vidro_esc', seg=24, rot=(-35, 0, 0))
    G = [(-.41, .285, 1.115), (-.26, .325, 1.13), (-.17, .365, 1.10), (-.09, .385, 1.045), (0, .387, 1.04), (.09, .385, 1.045), (.17, .365, 1.10), (.26, .325, 1.13), (.41, .285, 1.115)]
    m.tube(suave(G, 2), .0115, 'grafite', seg=8); m.cyl(.008, .3, (0, .365, 1.105), 'grafite', axis='x', seg=6); m.soft((.17, .042, .042), (0, .365, 1.107), 'couro', r=.018, n=(3, 2, 2), bulge=.002)
    for sx in (-1, 1): m.box((.03, .036, .05), (sx * .05, .385, 1.035), 'aluminio', bevel=.005)
    k = len(m.parts)
    m.tube([(.285, .318, 1.129), (.405, .286, 1.116)], .0175, 'borracha', seg=9); m.tube([(.28, .32, 1.129), (.286, .318, 1.129)], .026, 'borracha', seg=9); m.box((.04, .035, .035), (.255, .335, 1.133), 'plast_preto', bevel=.006)
    m.band(suave([(.24, .355, 1.128), (.27, .385, 1.122), (.33, .375, 1.114), (.41, .345, 1.105)], 2), .013, .007, 'aluminio', side=(0, .1, 1)); m.tube(suave([(.24, .355, 1.13), (.18, .42, 1.13), (.11, .46, 1.04), (.05, .42, .95), (.03, .30, .86)], 3), .004, 'mangueira', seg=5)
    m.tube([(.235, .335, 1.145), (.25, .33, 1.22), (.30, .315, 1.275)], .005, 'plast_preto', seg=5); m.soft((.125, .02, .075), (.345, .308, 1.29), 'plast_preto', r=.009, n=(4, 1, 3), bulge=.003)
    with m.m('hi'): m.soft((.108, .006, .06), (.345, .2975, 1.29), 'cromado', r=.002, n=(4, 1, 3))
    m.dup(k, [MX])
    # pedaleiras, pedal, protetor do cárter, descanso recolhido
    for sx in (-1, 1): m.box((.095, .036, .016), (sx * .185, -.12, .315), 'aco_esc', bevel=.003); m.cyl(.011, .07, (sx * .115, -.12, .315), Q, axis='x', seg=6)
    with m.m('hi'):
        for sx in (-1, 1):
            for j in range(6):
                for sy in (-1, 1): m.box((.006, .006, .012), (sx * (.15 + j * .015), -.12 + sy * .014, .325), 'aco')
    m.tube([(.115, -.1, .30), (.15, 0, .285), (.155, .06, .30)], .007, 'aco_esc', seg=6); m.box((.04, .03, .01), (.165, .065, .304), 'aco_esc', bevel=.002)
    m.tube([(-.12, -.055, .36), (-.15, .04, .315), (-.155, .07, .32)], .006, 'aco_esc', seg=6); m.cyl(.009, .045, (-.175, .072, .322), 'borracha', axis='x', seg=8)
    m.tube([(.115, -.075, .4), (.155, -.10, .44), (.165, -.12, .56)], .0085, 'aco_esc', seg=6); m.cyl(.01, .06, (.19, -.122, .565), 'borracha', axis='x', seg=8)
    m.band(suave([(0, .255, .44), (0, .235, .31), (0, .17, .23), (0, 0, .215), (0, -.1, .225)], 2), .17, .005, 'aluminio')
    with m.m('hi'):
        for y in (.12, .04, -.04):
            for x in (-.05, 0, .05): m.cyl(.011, .012, (x, y, .215), 'estencil_p', axis='z', seg=12)
    m.tube([(-.105, -.13, .30), (-.13, -.3, .275), (-.135, -.42, .27)], .011, Q, seg=6); m.box((.03, .05, .01), (-.135, -.43, .266), Q, bevel=.002)

def descanso():     # cavalete lateral aberto: aparece só com a moto parada (ela inclina 0,22 rad para -X)
    m = Item('c_descanso', atlas='B', dens=330, chao=False, seco=True); m.tube([(-.095, -.10, .30), (-.18, -.085, .18), (-.262, -.07, .066)], .0105, 'aco_esc', seg=8); m.cyl(.03, .008, (-.268, -.07, .06), 'aco_esc', axis='z', seg=12, rot=(0, -12.6, 0)); m.box((.03, .045, .04), (-.095, -.10, .31), 'quadro')

# ---------------- empilhadeira a gás ----------------
def empilhadeira():
    m = Item('c_empilha', atlas='B', dens=150, dist=.006, chao=False); Y, G = 'amarelo', 'grafite'
    def cp(x, y, z): t = max(0, (-y - .82) / .3); return (x * (1 - .10 * t * t), y, z)
    m.soft((1.08, .52, .92), (0, -.86, .72), Y, r=.11, n=(6, 4, 5), bulge=.01); m.warp(len(m.parts) - 2, cp); cw = len(m.parts) - 1
    m.prism([(-.65, .3), (-.65, .62), (.05, .62), (.12, .46), (.5, .46), (.62, .62), (.98, .66), (1.02, .5), (1.02, .3)], 1.02, (0, 0, 0), Y, bevel=.02, r=.03, n=2)
    m.box((.7, 1.5, .16), (0, .2, .3), G); m.prism([(-.02, .60), (.10, .47), (.46, .47), (.58, .64)], .99, (0, 0, .003), 'borracha')   # assoalho de borracha
    m.prism([(-.62, .62), (-.62, 1.06), (-.05, 1.06), (.03, 1.0), (.03, .62)], .74, (0, 0, 0), G, bevel=.03, seg=2, r=.05, n=2)       # capô do motor
    with m.m('hi'):
        for k in range(7):
            for sx in (-1, 1): m.box((.012, .3, .022), (sx * .371, -.32, .72 + k * .04), 'estencil_p', bevel=.004)
    for sx in (-1, 1): m.prism([(.38, .60), (.42, .74), (.6, .80), (.86, .80), (1.02, .72), (1.04, .60)], .24, (sx * .47, 0, 0), Y, bevel=.02, r=.04, n=2); m.box((.18, .3, .03), (sx * .5, .26, .33), G, bevel=.006)
    # banco com encosto e cinto
    m.soft((.48, .46, .13), (0, -.27, 1.125), 'couro', r=.05, n=(4, 4, 2), bulge=.015, ruga=.003, seed=2); k = len(m.parts); m.soft((.46, .13, .50), (0, -.53, 1.36), 'couro', r=.055, n=(4, 2, 4), bulge=.012, ruga=.003, seed=4); m.warp(k, lambda x, y, z: (x, y - .16 * (z - 1.1), z))
    m.band([(-.26, -.42, 1.16), (-.12, -.30, 1.205), (.1, -.27, 1.21), (.26, -.42, 1.16)], .045, .004, 'fita_preta', side=(0, 1, 0)); m.box((.05, .07, .02), (.05, -.27, 1.216), 'sinal', bevel=.005)
    # painel, coluna, volante, alavancas
    m.prism([(.58, .62), (.56, 1.05), (.62, 1.16), (.74, 1.18), (.86, .98), (.9, .62)], .9, (0, 0, 0), G, bevel=.03, seg=2, r=.04, n=2); m.box((.2, .02, .1), (-.22, .60, 1.12), 'plast_preto', bevel=.006, rot=(-28, 0, 0))
    m.tube([(0, .60, .98), (0, .34, 1.24)], .032, 'plast_preto', seg=10); m.torus(.17, .014, (0, .325, 1.26), 'plast_preto', axis='z', seg=20, rseg=6, rot=(42, 0, 0))
    for a in (90, 210, 330): d = rad3((42, 0, 0)) @ Vector((math.cos(math.radians(a)) * .165, math.sin(math.radians(a)) * .165, 0)); m.tube([(0, .33, 1.252), (d.x, .325 + d.y, 1.26 + d.z)], .011, 'plast_preto', seg=5)
    m.ball(.022, (.11, .24, 1.215), 'plast_preto', sub=1)
    for k in range(3): m.tube([(.24 + k * .06, .58, 1.1), (.25 + k * .06, .5, 1.27)], .007, 'cromado', seg=5); m.ball(.02, (.25 + k * .06, .497, 1.285), ('sinal', 'plast_preto', 'plast_preto')[k], sub=1)
    # proteção do operador: colunas e grade
    for sx in (-1, 1):
        x = sx * .47; m.tube(suave([(x, .66, 1.0), (x, .60, 1.35), (x * .98, .42, 2.0), (x * .97, .34, 2.2), (x * .96, .22, 2.28)], 2), .032, G, seg=6); m.tube(suave([(x, -.86, 1.1), (x, -.86, 1.6), (x * .98, -.82, 2.15), (x * .96, -.72, 2.28)], 2), .032, G, seg=6)
        m.tube([(x * .96, .24, 2.28), (x * .96, -.74, 2.28)], .032, G, seg=6)
    for y in (.23, -.73): m.cyl(.026, .92, (0, y, 2.28), G, axis='x', seg=6)
    i = len(m.parts); m.box((.022, .95, .045), (-.36, -.25, 2.28), G); m.dup(i, [T3(.12 * k) for k in range(1, 7)])
    m.cyl(.055, .02, (.3, -.72, 2.325), 'plast_preto', axis='z', seg=12); m.cyl(.048, .09, (.3, -.72, 2.38), 'lente_amb', axis='z', seg=12, bevel=.012, bseg=2)
    for sx in (-1, 1): m.box((.13, .07, .10), (sx * .36, .47, 2.13), 'plast_preto', bevel=.012, rot=(-10, 0, 0)); m.box((.11, .01, .08), (sx * .36, .51, 2.125), 'lente', rot=(-10, 0, 0))
    # botijão de gás deitado no contrapeso
    m.cyl(.155, .62, (0, -.88, 1.36), 'cinza', axis='x', seg=16, bevel=.06, bseg=3); m.lathe([(.09, 0), (.09, .06), (.08, .06), (.08, 0), (.09, 0)], (.305, -.88, 1.36), 'cinza', axis='x', seg=14); m.cyl(.022, .06, (.34, -.88, 1.36), 'latao', axis='x', seg=8)
    for x in (-.17, .17): m.torus(.16, .009, (x, -.88, 1.36), 'aco_esc', axis='x', seg=16, rseg=4); m.box((.05, .3, .06), (x, -.88, 1.195), G)
    m.tube(suave([(.36, -.88, 1.36), (.42, -.8, 1.3), (.40, -.66, 1.12), (.33, -.58, 1.0)], 3), .011, 'mangueira', seg=5)
    m.texto('GLP', .13, (0, -1.0355, 1.36), (90, 0, 0), 'estencil_p', .001)
    # rodas
    def rd(x, y, r, w):
        k = len(m.parts); m.lathe([(r * .55, -w / 2 + .02), (r * .62, -w / 2), (r * .93, -w / 2), (r, -w / 2 + .03), (r, w / 2 - .03), (r * .93, w / 2), (r * .62, w / 2), (r * .55, w / 2 - .02)], (0, 0, 0), 'borracha', axis='x', seg=20)
        m.lathe([(0, .02), (r * .16, .02), (r * .2, -.01), (r * .42, -.03), (r * .5, w / 2 - .035), (r * .58, w / 2 - .02)], (0, 0, 0), 'cinza', axis='x', seg=16)
        with m.m('hi'):
            for j in range(22): m.box((w * .42, .03, .02), (w * .24, 0, 0), 'borracha', rot=(0, 0, 25)); [bmesh.ops.transform(m.parts[-1][0], matrix=RX(j * 360 / 22) @ T3(0, 0, r - .004), verts=m.parts[-1][0].verts)]; m.box((w * .42, .03, .02), (-w * .24, 0, 0), 'borracha', rot=(0, 0, -25)); [bmesh.ops.transform(m.parts[-1][0], matrix=RX((j + .5) * 360 / 22) @ T3(0, 0, r - .004), verts=m.parts[-1][0].verts)]
            for j in range(6): a = j * 1.047; m.cyl(.016, .03, (0, r * .3 * math.cos(a), r * .3 * math.sin(a)), 'aco_esc', axis='x', seg=6)
        for q in range(k, len(m.parts)): bmesh.ops.transform(m.parts[q][0], matrix=T3(x, y, r), verts=m.parts[q][0].verts)
        m.dup(k, [T3(-x * 2) @ T3(x, y, r) @ RZ(180) @ T3(-x, -y, -r)] if False else [T3(-x, y, r) @ RZ(180) @ T3(-x, -y, -r)])
    rd(.47, .72, .32, .22); rd(.45, -.76, .25, .18)
    # torre (mastro): perfis externos e internos, cilindros, correntes, quadro e garfos
    U = lambda w, d, t: [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, -d / 2 + t), (-w / 2 + t, -d / 2 + t), (-w / 2 + t, d / 2 - t), (w / 2, d / 2 - t), (w / 2, d / 2), (-w / 2, d / 2)]
    i = len(m.parts); m.prism(U(.075, .13, .018), 2.5, (-.40, 1.22, 1.34), G, top=True); m.prism(U(.06, .10, .016), 2.42, (-.335, 1.235, 1.36), 'aco_esc', top=True); m.cyl(.036, 1.35, (-.27, 1.18, .82), G, axis='z', seg=10); m.cyl(.022, 1.1, (-.27, 1.18, 2.0), 'cromado', axis='z', seg=8)
    m.band([(-.21, 1.24, .45), (-.21, 1.24, 2.45)], .045, .02, 'aco_esc')
    with m.m('hi'):
        for k in range(60): m.box((.05 if k % 2 else .04, .026, .03), (-.21, 1.24, .47 + k * .033), 'aco' if k % 2 else 'aco_esc', bevel=.004)
    m.dup(i, [MX])
    for z, h in ((.2, .12), (1.3, .08), (2.52, .10)): m.box((.80, .05, h), (0, 1.15, z), G, bevel=.006)
    m.box((.62, .05, .09), (0, 1.235, 2.5), 'aco_esc', bevel=.006)
    for z in (.2, .56): m.box((.98, .045, .10), (0, 1.325, z), G, bevel=.008)
    for sx in (-1, 1): m.box((.05, .05, .5), (sx * .3, 1.30, .38), G); m.tube([(sx * .3, .92, .46), (sx * .33, 1.17, .6)], .03, 'cromado', seg=8)
    P = [(-.48, .56), (-.48, 1.22), (.48, 1.22), (.48, .56)]
    m.band([(x, 1.335, z) for x, z in P], .03, .03, G, side=(0, 1, 0)); i = len(m.parts); m.box((.022, .022, .6), (-.32, 1.335, .92), G); m.dup(i, [T3(.128 * k) for k in range(1, 6)])
    i = len(m.parts); m.prism([(1.35, .66), (1.395, .66), (1.40, .13), (1.42, .10), (2.46, .075), (2.46, .06), (1.35, .06)], .11, (-.27, 0, 0), 'aco_esc', bevel=.004); m.dup(i, [T3(.54)])
    # avisos: faixas, número, carga
    g = len(m.parts)
    with m.m('hi'):
        for k in range(-3, 4): m.box((.055, .004, .2), (k * .11, -1.12, .46), 'estencil_p', rot=(0, 35, 0))
    m.gruda(g, cw, (0, -1, 0), 1.118, .001, corta=2)
    g = len(m.parts); m.texto('07', .22, (0, -1.12, .92), (90, 0, 0), 'estencil_p', .001); m.gruda(g, cw, (0, -1, 0), 1.12, .001)
    for sx in (-1, 1): m.texto('2500 kg', .10, (sx * .5106, -.3, .52), (90, 0, 90 if sx > 0 else -90), 'estencil_p', .001)

# ---------------- cavalo selado (corpo e pernas separados: o jogo gira as pernas no quadril) ----------------
def cavalo():
    m = Item('c_cavalo', atlas='B', dens=210, dist=.03, chao=False, seco=True); E = lambda c, r, rot=(0, 0, 0): ('e', c, r, rot); par = lambda c, r, rot=(0, 0, 0): [('e', (sx * c[0], c[1], c[2]), r, (rot[0], sx * rot[1], sx * rot[2])) for sx in (-1, 1)]
    F = [E((0, .02, 1.23), (.275, .66, .31)), E((0, -.02, 1.12), (.23, .5, .24)), E((0, .56, 1.25), (.215, .27, .30)), E((0, -.56, 1.33), (.25, .33, .28)), E((0, .30, 1.47), (.09, .34, .12)), E((0, -.80, 1.38), (.13, .13, .16))]
    F += par((.125, .50, 1.18), (.125, .20, .33), (14, 0, 0)) + par((.14, -.60, 1.18), (.14, .25, .33), (-12, 0, 0)) + par((.19, -.02, 1.2), (.1, .5, .2))
    F += [('c', (0, .60, 1.36), .215, (0, .80, 1.62), .155, .62), ('c', (0, .80, 1.62), .155, (0, 1.0, 1.93), .108, .66), ('c', (0, .52, 1.50), .11, (0, .92, 1.92), .07, .55)]
    F += [E((0, 1.06, 1.99), (.082, .11, .10)), E((0, 1.13, 1.90), (.078, .135, .115), (-40, 0, 0)), ('c', (0, 1.17, 1.92), .083, (0, 1.42, 1.67), .052, .85), E((0, 1.45, 1.635), (.052, .062, .058)), ('c', (0, 1.16, 1.83), .06, (0, 1.40, 1.62), .035, .8)] + par((.045, 1.17, 1.965), (.03, .045, .03))
    m.organico(F, 'pelo', voxel=.02, tris=3000, suav=7)
    for sx in (-1, 1):
        m.prism([(-.032, 0), (.032, 0), (.03, .06), (.004, .14)], .022, (sx * .052, 1.02, 2.06), 'pelo', bevel=.006, rot=(-8, sx * 12, sx * 18)); m.ball(.019, (sx * .072, 1.165, 1.965), 'olho', sub=2); m.ball(.0085, (sx * .029, 1.492, 1.648), 'olho', scale=(.7, 1, 1.2), sub=1)
    # crina caída para a direita, topete e cauda em mechas
    rn = random.Random(4)
    for k in range(17):
        t = k / 16; p = Vector((0, .50, 1.585)).lerp(Vector((0, 1.02, 2.09)), t) + Vector((0, -.05 * math.sin(t * 3.14), .03 * math.sin(t * 3.14))); L = .17 + .08 * math.sin(t * 3) + rn.uniform(-.03, .03); m.band([p + Vector((-.012, 0, .012)), p + Vector((.05, -.01, .012)), p + Vector((.095, -.03, -L * .5)), p + Vector((.10, -.05 + rn.uniform(-.02, .02), -L))], .06, .012, 'crina', side=(0, .72, .69), wf=lambda u: 1.1 - .7 * u ** 2)
    m.band([(0, 1.06, 2.10), (.01, 1.13, 2.07), (.015, 1.19, 1.98)], .05, .012, 'crina', wf=lambda u: 1.1 - .7 * u)
    m.tube(suave([(0, -.86, 1.49), (0, -.98, 1.44), (0, -1.05, 1.22), (0, -1.04, .95), (.01, -1.0, .62)], 3), .045, 'crina', seg=8, r2=.02)
    for k in range(6): a = k * 1.05; m.tube(suave([(0, -.93, 1.46), (.03 * math.cos(a), -1.04 + .025 * math.sin(a), 1.25), (.055 * math.cos(a), -1.045 + .04 * math.sin(a), .95), (.045 * math.cos(a + .4), -1.0 + .035 * math.sin(a), .60 + .05 * math.sin(k * 3))], 2), .036, 'crina', seg=5, r2=.006)
    # manta, sela de campanha, barrigueira, estribos
    ini = len(m.parts); m.soft((.66, .66, .03), (0, -.02, 1.6), 'nylon_verde', r=.012, n=(9, 4, 1), bulge=0); m.warp(ini, lambda x, y, z: (x * (.93 - .25 * min(1, abs(x) / .33) ** 2), y, z - 1.6 * min(1, abs(x) / .33) ** 2 * .19 * 1.0 - .0 + .035 * ((y + .02) / .33) ** 2 - .045))
    ini = len(m.parts); m.soft((.36, .50, .075), (0, -.02, 1.62), 'couro_m', r=.033, n=(6, 8, 2), bulge=.005, ruga=.001, seed=2); m.warp(ini, lambda x, y, z: (x * (1 - .3 * max(0, (y + .02) / .25)), y, z + .11 * max(0, -(y + .1) / .17) ** 2 + .09 * max(0, (y - .08) / .15) ** 2 - 1.1 * x * x * 1.6))
    for sx in (-1, 1):
        k = len(m.parts); m.soft((.02, .34, .34), (sx * .275, .02, 1.42), 'couro_m', r=.009, n=(1, 4, 4), bulge=0); m.warp(k, lambda x, y, z: (x + math.copysign(.026 - 2.1 * max(0, z - 1.36) ** 2, x), y, z))
        m.band([(sx * .305, .02, 1.40), (sx * .33, .02, 1.2), (sx * .335, .02, 1.0)], .03, .006, 'couro_m', side=(0, 1, 0)); m.tube([(sx * .335, .02 + .055 * math.sin(a), .955 + .06 * math.cos(a)) for a in [i * .785 for i in range(9)]], .007, 'aco', seg=5); m.box((.05, .11, .012), (sx * .335, .02, .895), 'aco', bevel=.003)
        m.tube(suave([(sx * .062, 1.40, 1.70), (sx * .13, 1.12, 1.60), (sx * .15, .75, 1.62), (sx * .035, .24, 1.70)], 3), .007, 'couro_m', seg=5)
        m.torus(.022, .004, (sx * .062, 1.40, 1.70), 'aco', axis='x', seg=10, rseg=4); m.band([(sx * .064, 1.385, 1.71), (sx * .078, 1.24, 1.84), (sx * .087, 1.10, 1.97), (sx * .066, 1.03, 2.05)], .018, .006, 'couro_m', side=(0, .7, .7))
    m.band([(math.sin(a) * .285, .12, 1.17 - math.cos(a) * .325) for a in [math.radians(-105 + i * 15) for i in range(15)]], .09, .010, 'fita_verde', side=(0, 1, 0))
    m.band([(math.sin(a) * .066, 1.355 + .0 * math.cos(a) + .035 * math.cos(a), 1.735 + .058 * math.cos(a)) for a in [math.radians(i * 30) for i in range(13)]], .018, .006, 'couro_m', side=(0, .74, -.67))
    m.soft((.42, .15, .15), (0, -.42, 1.65), 'nylon_verde2', r=.07, n=(5, 4, 4), bulge=.005, ruga=.003, seed=6); [m.band([(x, -.42 + .078 * math.cos(a), 1.65 + .078 * math.sin(a)) for a in [i * .628 for i in range(11)]], .02, .004, 'fita_preta') for x in (-.13, .13)]
    for nome, E_ in (('c_cavaloperna', [('c', (0, 0, .10), .115, (0, .01, -.22), .078), ('c', (0, .01, -.22), .075, (0, .012, -.42), .048), ('e', (0, .014, -.46), (.05, .054, .062)), ('c', (0, .008, -.5), .038, (0, .0, -.78), .034), ('e', (0, -.006, -.825), (.045, .052, .048)), ('c', (0, 0, -.85), .036, (0, .028, -.93), .044)]),
                     ('c_cavaloperna2', [('c', (0, .02, .10), .14, (0, .0, -.18), .095), ('c', (0, 0, -.18), .09, (0, -.085, -.38), .052), ('e', (0, -.10, -.42), (.047, .062, .07)), ('c', (0, -.095, -.48), .042, (0, -.065, -.78), .035), ('e', (0, -.066, -.825), (.045, .052, .048)), ('c', (0, -.06, -.85), .036, (0, -.03, -.93), .044)])):
        p = Item(nome, atlas='B', dens=230, dist=.02, chao=False, seco=True); p.organico(E_, 'pelo', voxel=.013, tris=420, suav=5); y = .035 if nome[-1] != '2' else -.022
        p.lathe([(0, 0), (.066, 0), (.052, .075), (0, .08)], (0, y, -1.02), 'casco_c', seg=12)

# ---------------- carros: lataria em superfície curva, caixas de roda recortadas ----------------
def interp(T, y):
    """curva suave por pontos (y, valor)"""
    if y <= T[0][0]: return T[0][1]
    for (a, va), (b, vb) in zip(T, T[1:]):
        if y <= b: t = (y - a) / (b - a); return va + (vb - va) * (t * t * (3 - 2 * t) * .5 + t * .5)
    return T[-1][1]
def carro(nome, pic=False):
    m = Item(nome, atlas='C', dens=190, dist=.006, chao=False, seco=True); Wy = 1.3
    BELT = [(-2.1, .80), (-2.0, 1.0), (-1.9, 1.04), (.9, 1.04), (1.55, .985), (1.95, .86), (2.1, .70)] if pic else [(-2.1, .74), (-2.02, .90), (-1.8, .965), (-1.2, .995), (.95, 1.0), (1.5, .955), (1.92, .84), (2.1, .66)]
    LARG = [(-2.1, .78), (-2.0, .83), (-1.6, .862), (0, .872), (1.3, .866), (1.8, .835), (2.0, .79), (2.1, .70)]; BASE = [(-2.1, .40), (-1.9, .31), (-1.5, .27), (1.5, .27), (1.9, .30), (2.1, .38)]
    ys = [-2.1, -2.07, -2.0, -1.88, -1.7, -1.45, -1.15, -.8, -.4, 0, .4, .8, 1.0, 1.25, 1.5, 1.7, 1.86, 1.98, 2.06, 2.1]; An = []
    for y in ys:
        W, b, z0 = interp(LARG, y), interp(BELT, y), interp(BASE, y); h = b - z0; cr = .035 if y > .9 or y < -1.1 else .01
        S = [(.80, 0), (.955, .05), (.99, .16), (1.0, .38), (1.0, .60), (.985, .76), (.955, .885), (.90, .965), (.80, 1.0)]; P = [(W * a, z0 + h * t) for a, t in S] + [(W * .5, b + cr * .8), (0, b + cr)]
        An.append([Vector((x, y, z)) for x, z in P] + [Vector((-x, y, z)) for x, z in P[-2::-1]])
    m.loft(An, 'pintura'); casca = len(m.parts) - 1
    def corte(c):
        for y in (-Wy, Wy): c.cyl(.405, 2.4, (0, y, .33), 'aco', axis='x', seg=28)
        if pic: c.box((1.46, 1.36, .5), (0, -1.28, 1.13), 'aco')
    m.recorta(casca, corte)
    for y in (-Wy, Wy): m.cyl(.402, 1.3, (0, y, .33), 'interior', axis='x', seg=20); m.box((1.2, .8, .2), (0, y, .42), 'interior')
    if pic:
        m.box((1.45, 1.35, .02), (0, -1.28, .885), 'paralamas_p')
        with m.m('hi'): [m.box((.05, 1.34, .014), (-.63 + k * .14, -1.28, .9), 'paralamas_p') for k in range(10)]
        for sx in (-1, 1): m.box((.06, 1.42, .025), (sx * .765, -1.28, 1.052), 'paralamas_p', bevel=.008)
        m.box((1.46, .05, .025), (0, -1.985, 1.05), 'paralamas_p', bevel=.008)
    # cabine de vidro e teto
    G = ([(1.02, .765, -.53, .98), (1.15, .725, -.50, .80), (1.3, .675, -.465, .60), (1.42, .635, -.44, .44), (1.50, .59, -.40, .32), (1.535, .50, -.32, .22), (1.55, .30, -.16, .08)] if pic else [(.965, .765, -1.28, 1.02), (1.08, .735, -1.13, .83), (1.2, .695, -.98, .65), (1.31, .655, -.84, .48), (1.39, .61, -.73, .34), (1.43, .52, -.60, .22), (1.447, .30, -.38, .02)])
    def anel(z, hw, y0, y1, e=0, n=4): r = min(.13, hw * .4); return [Vector((x, y + (y0 + y1) / 2, z + e - .012 * 0)) for x, y in aro(hw * 2 + e * 2, y1 - y0 + e * 2, r, n=n)]
    m.loft([anel(*g) for g in G], 'vidro_carro'); T0 = 3 if not pic else 3
    m.loft([anel(*g, e=.012) for g in G[T0:]], 'pintura')
    def q(z, k):       # canto da cabine na altura z: (x, y de trás ou da frente)
        for a, b in zip(G, G[1:]):
            if z <= b[0]: t = (z - a[0]) / (b[0] - a[0]); return a[1] + (b[1] - a[1]) * t, a[k] + (b[k] - a[k]) * t
    zs = [G[0][0], (G[0][0] + G[3][0]) / 2, G[3][0] + .02]
    for sx in (-1, 1):
        for k, w, c in ((3, .075, 'pintura'), (2, .13 if pic else .20, 'pintura')):     # coluna da frente e de trás
            s_ = -1 if k == 3 else 1; m.band([(sx * (q(z, k)[0] - .012), q(z, k)[1] + s_ * (w / 2 + .012), z) for z in zs], w, .03, c, side=(0, 1, 0)); m.band([(sx * (q(z, k)[0] - .045), q(z, k)[1] - s_ * .006, z) for z in zs], .11, .03, c, side=(1, 0, 0))
        if not pic: m.band([(sx * (q(z, 3)[0] + .001), -.12, z) for z in zs], .085, .012, 'paralamas_p', side=(0, 1, 0))
        y0, y1 = (-.36, .72) if pic else (-1.02, .74); zc = interp(BELT, 0); m.band([(sx * .79, y0, zc + .008), (sx * .79, y1, zc + .008)], .02, .02, 'paralamas_p', side=(0, 0, 1))         # borracha da janela
        # frisos de porta, maçanetas, soleira, espelho
        g = len(m.parts)
        with m.m('hi'):
            C = [(.70, .37), (.86, .60), (.80, .98)]; portas = [[(.80, .985), (.78, .62), (.66, .37), (-.28, .37), (-.36, .62), (-.38, .985)]] if pic else [[(.80, .955), (.80, .62), (.70, .37), (-.10, .37), (-.12, .955)], [(-.12, .955), (-.10, .37), (-.78, .37), (-.92, .66), (-1.02, .955)]]
            for P in portas: m.tube([(sx * .87, y, z) for y, z in suave([(a, b, 0) for a, b in P], 1) for _ in (0,)] if False else [(sx * .87, y, z) for y, z in P], .0045, 'interior', seg=6)
            m.tube([(sx * .87, y / 10, .69) for y in range(-9 if not pic else -5, 9)], .004, 'interior', seg=6)
        for i in range(g, len(m.parts)): bmesh.ops.subdivide_edges(m.parts[i][0], edges=[e for e in m.parts[i][0].edges if e.calc_length() > .08], cuts=6)
        for i in range(g, len(m.parts)):
            t = BVHTree.FromBMesh(m.parts[casca][0])
            for v in m.parts[i][0].verts:
                h = t.ray_cast(Vector((sx * 1.5, v.co.y, v.co.z)), Vector((-sx, 0, 0)))
                if h[0] is not None: v.co.x = h[0].x + sx * (abs(v.co.x) - .87) * .4
        for y in ((-.25,) if pic else (.02, -.78)): m.box((.022, .15, .026), (sx * .872, y, .84), 'paralamas_p', bevel=.008)
        m.box((.05, 1.75, .09), (sx * .855, 0, .30), 'paralamas_p', bevel=.02); m.soft((.10, .13, .13), (sx * .94, .72, 1.05), 'pintura', r=.04, n=(3, 3, 3), bulge=.004); m.box((.09, .05, .03), (sx * .87, .73, 1.0), 'paralamas_p', bevel=.008)
        with m.m('hi'): m.box((.08, .006, .095), (sx * .94, .652, 1.05), 'cromado', bevel=.01)
        # arcos das rodas
        for y in (-Wy, Wy): m.tube([(sx * .866, y + .412 * math.cos(a), .33 + .412 * math.sin(a)) for a in [math.radians(-4 + i * 188 / 12) for i in range(13)]], .02, 'paralamas_p' if pic else 'pintura', seg=6)
        # farol e lanterna
        k = len(m.parts); m.soft((.36, .10, .15), (sx * .54, 2.04, .665), 'lente', r=.035, n=(4, 2, 3), bulge=.006); m.warp(k, lambda x, y, z: (x, y - 1.0 * max(0, abs(x) - .42) ** 1.7, z + .02 * (abs(x) - .54)))
        with m.m('hi'): m.cyl(.045, .02, (sx * .48, 2.09, .665), 'cromado', axis='y', seg=20); m.box((.05, .02, .10), (sx * .66, 2.05, .665), 'lente_amb', bevel=.01)
        k = len(m.parts); m.soft((.15 if pic else .34, .09, .26 if pic else .15), (sx * (.70 if pic else .57), -2.045, .82 if pic else .76), 'lente_verm', r=.03, n=(4, 2, 3), bulge=.005); m.warp(k, lambda x, y, z: (x, y + 1.0 * max(0, abs(x) - .45) ** 1.7 * .8, z))
        with m.m('hi'): m.box((.10, .012, .045), (sx * (.70 if pic else .52), -2.094, .74), 'remendo', bevel=.004)
        m.cyl(.045, .02, (sx * .6, 2.115, .42), 'lente', axis='y', seg=12)
    # para-choques, grade, placas, escapamento, limpador
    for sy in (1, -1): k = len(m.parts); m.soft((1.66, .15, .24), (0, sy * 2.075, .455), 'paralamas_p' if pic else 'pintura', r=.055, n=(10, 2, 3), bulge=.004); m.warp(k, lambda x, y, z, sy=sy: (x, y - sy * .20 * (abs(x) / .83) ** 3, z)); m.box((1.2, .03, .06), (0, sy * 2.148, .42), 'paralamas_p', bevel=.01)
    m.box((.66, .05, .13), (0, 2.07, .665), 'interior', bevel=.02)
    with m.m('hi'): [m.box((.64, .012, .011), (0, 2.098, .615 + k * .025), 'cromado' if k in (0, 4) else 'paralamas_p') for k in range(5)]; m.cyl(.04, .012, (0, 2.102, .665), 'cromado', axis='y', seg=24)
    for sy, t in ((1, 'ARN 2C26'), (-1, 'ARN 2C26')): m.box((.40, .012, .13), (0, sy * (2.158 if sy > 0 else 2.162), .50 if sy > 0 else .56), 'remendo'); m.texto(t, .085, (0, sy * 2.169, .492 if sy > 0 else .552), (90, 0, 180 if sy > 0 else 0), 'estencil_p', .0008)
    m.tube([(-.5, -1.9, .3), (-.5, -2.17, .29)], .026, 'escap', seg=8); m.box((1.3, 3.6, .1), (0, 0, .27), 'interior')
    for sx in (0, 1): m.tube([(-.45 + sx * .55, .99 - .04 * 0, G[0][0] + .035), (-.05 + sx * .55, .90, G[0][0] + .075)], .008, 'plast_preto', seg=4)
    if pic: m.tube([(-.62, -.62, 1.05), (-.60, -.6, 1.5), (.60, -.6, 1.5), (.62, -.62, 1.05)], .028, 'quadro', seg=8)       # santantônio
    # rodas: pneu, aro de cinco raios, disco
    r, w = .325, .20; k = len(m.parts); X = .775
    m.lathe([(.20, -.09), (.215, -.10), (.295, -.10), (r, -.075), (r, .075), (.295, .10), (.215, .10), (.20, .09)], (0, 0, 0), 'borracha', axis='x', seg=26)
    with m.m('hi'):
        for a in range(44): m.box((.075, .016, .02), (.045, 0, 0), 'borracha', rot=(0, 0, 22)); bmesh.ops.transform(m.parts[-1][0], matrix=RX(a * 360 / 44) @ T3(0, 0, r - .004), verts=m.parts[-1][0].verts); m.box((.075, .016, .02), (-.045, 0, 0), 'borracha', rot=(0, 0, -22)); bmesh.ops.transform(m.parts[-1][0], matrix=RX(a * 360 / 44) @ T3(0, 0, r - .004), verts=m.parts[-1][0].verts)
        for z in (-.028, .0, .028): m.torus(r - .001, .004, (z, 0, 0), 'interior', axis='x', seg=60, rseg=5)
    m.lathe([(.196, -.08), (.20, .07), (.212, .088), (.216, .098), (.206, .1), (.192, .085), (.185, -.08)], (0, 0, 0), 'aluminio', axis='x', seg=26); m.lathe([(0, .02), (.14, .02), (.14, .0)], (0, 0, 0), 'aco_esc', axis='x', seg=16)
    j = len(m.parts); m.prism([(.03, -.03), (.03, .03), (.19, .034), (.195, .02), (.195, -.02), (.19, -.034)], .022, (.068, 0, 0), 'aluminio', bevel=.005, wfn=lambda y, z: 1); m.dup(j, [RX(72 * a) for a in range(1, 5)]); m.lathe([(0, .092), (.032, .09), (.045, .082), (.05, .05)], (0, 0, 0), 'aluminio', axis='x', seg=14)
    with m.m('hi'):
        for a in range(5): t = math.radians(a * 72 + 36); m.cyl(.008, .02, (.075, .032 * math.cos(t), .032 * math.sin(t)), 'aco_esc', axis='x', seg=6)
    for i in range(k, len(m.parts)): bmesh.ops.transform(m.parts[i][0], matrix=T3(X, Wy, r), verts=m.parts[i][0].verts)
    inv = T3(-X, -Wy, -r); m.dup(k, [T3(X, -Wy, r) @ inv, T3(-X, Wy, r) @ RZ(180) @ inv, T3(-X, -Wy, r) @ RZ(180) @ inv])
def carros(): carro('c_carro'); carro('c_picape', True)

# ---------------- escada de marinheiro e peças de torre ----------------
def escada():
    U = lambda w, d, t: [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, -d / 2 + t), (-w / 2 + t, -d / 2 + t), (-w / 2 + t, d / 2 - t), (w / 2, d / 2 - t), (w / 2, d / 2), (-w / 2, d / 2)]
    m = Item('c_escada', dens=520, chao=False, seco=True); h = .36
    for sx in (-1, 1): k = len(m.parts); m.prism(U(.03, .062, .006), h, (0, 0, 0), 'galv', top=True); bmesh.ops.transform(m.parts[-1][0], matrix=T3(sx * .3, 0, h / 2) @ (RZ(180) if sx > 0 else Matrix.Identity(4)), verts=m.parts[-1][0].verts)
    m.cyl(.0165, .60, (0, 0, h / 2), 'galv', axis='x', seg=10)
    with m.m('hi'):
        for k in range(22): m.torus(.0166, .0011, (-.255 + k * .0243, 0, h / 2), 'galv', axis='x', seg=14, rseg=4)            # serrilhado antiderrapante, gasto
        for sx in (-1, 1): m.torus(.019, .005, (sx * .284, 0, h / 2), 'aco_esc', axis='x', seg=14, rseg=6); m.cyl(.011, .004, (sx * .316, 0, h / 2), 'aco_esc', axis='x', seg=10)
    m = Item('c_escada_pe', dens=420, seco=True)
    for sx in (-1, 1): m.prism(U(.03, .062, .006), .145, (sx * .3, 0, .0725), 'galv', top=True); m.box((.10, .13, .01), (sx * .3, 0, .005), 'galv'); [m.cyl(.011, .02, (sx * .3 + dx, .045, .016), 'aco_esc', axis='z', seg=6) for dx in (-.034, .034)]
    m = Item('c_escada_topo', dens=420, seco=True, chao=False)                         # corrimão: sobe 0,9 m e desce no piso de cima
    P = suave([(.3, 0, 0), (.3, 0, .3), (.3, 0, .74), (.3, -.06, .87), (.3, -.2, .9), (.3, -.36, .87), (.3, -.42, .74), (.3, -.42, .35), (.3, -.42, 0)], 2); k = len(m.parts); m.tube(P, .019, 'galv', seg=8); m.cyl(.011, .42, (.3, -.21, .45), 'galv', axis='y', seg=6); m.cyl(.045, .008, (.3, -.42, .004), 'galv', axis='z', seg=10); m.dup(k, [MX])
    m = Item('c_escada_sup', dens=420, seco=True, chao=False)                          # chumbador: prende a escada na parede
    k = len(m.parts); m.box((.045, .10, .006), (.3, -.045, 0), 'galv'); m.box((.045, .006, .08), (.3, -.078, 0), 'galv'); m.cyl(.009, .012, (.3, -.07, .022), 'aco_esc', axis='y', seg=6); m.dup(k, [MX])
    m = Item('c_viga', dens=260, seco=True, chao=False)                                 # perfil H de 0,30 x 0,30, 1 m
    s_, t = .15, .016; H = [(-s_, -s_), (s_, -s_), (s_, -s_ + t), (t / 2, -s_ + t), (t / 2, s_ - t), (s_, s_ - t), (s_, s_), (-s_, s_), (-s_, s_ - t), (-t / 2, s_ - t), (-t / 2, -s_ + t), (-s_, -s_ + t)]; m.prism(H, 1, (0, 0, .5), 'galv', top=True)
    m = Item('c_viga_pe', dens=300, seco=True); m.box((.46, .46, .02), (0, 0, .01), 'galv', bevel=.003)
    for sx in (-1, 1):
        for sy in (-1, 1): m.cyl(.018, .022, (sx * .19, sy * .19, .03), 'aco_esc', axis='z', seg=6); m.cyl(.010, .05, (sx * .19, sy * .19, .045), 'aco', axis='z', seg=6)
        m.prism([(-.0, .02), (.07, .02), (0, .14)], .01, (sx * .0, .15 * sx, 0), 'galv', rot=(0, 0, 0 if sx > 0 else 180))
    m = Item('c_cant', dens=300, seco=True, chao=False)                                 # cantoneira de 1 m ao longo de Z
    e, t = .06, .007; m.prism([(-e / 2, -e / 2), (e / 2, -e / 2), (e / 2, -e / 2 + t), (-e / 2 + t, -e / 2 + t), (-e / 2 + t, e / 2), (-e / 2, e / 2)], 1, (0, 0, .5), 'galv', top=True)

# ---------------- granadas, mina, foguete, drone, bandeira ----------------
def espoleta(m, z, r=.0125, alav=.075, raio=.035):
    m.cyl(r, .02, (0, 0, z + .008), 'aco_esc', axis='z', seg=10); m.cyl(r * .8, .014, (0, 0, z + .024), 'aluminio', axis='z', seg=8); m.box((.015, .024, .008), (0, .004, z + .034), 'aco_esc', bevel=.002)
    m.band(suave([(0, -.008, z + .038), (0, .012, z + .04), (0, raio * .8, z + .03), (0, raio + .006, z + .005), (0, raio + .007, z - alav * .55), (0, raio + .002, z - alav)], 2), .014, .0022, 'oliva2')
    m.torus(.0125, .0013, (.022, -.004, z + .02), 'aco', axis='y', seg=12, rseg=4, rot=(0, 20, 0)); m.cyl(.0014, .034, (.002, -.004, z + .026), 'aco', axis='x', seg=5)
def explosivos():
    m = Item('c_granada', dens=1500, seco=True); m.lathe([(0, 0), (.014, .0015), (.026, .010), (.0325, .026), (.0335, .034), (.0325, .042), (.026, .057), (.015, .066), (.0125, .068), (.0125, .072)], (0, 0, 0), 'oliva', seg=16)
    with m.m('hi'): m.torus(.0333, .0011, (0, 0, .034), 'oliva2', seg=48, rseg=6); m.torus(.027, .0007, (0, 0, .0558), 'estencil', seg=48, rseg=4)
    g = len(m.parts); m.texto('GRANADA M\nEXPL', .0085, (0, -.034, .034), (90, 0, 0), 'estencil', .0003, esp=1.2); m.gruda(g, 0, (0, -1, 0), .034, .0002); espoleta(m, .07, raio=.031, alav=.055)
    m = Item('c_fumaca', dens=1200, seco=True); m.lathe([(0, 0), (.028, 0), (.0305, .003), (.0305, .112), (.028, .116), (.0125, .118), (.0125, .122)], (0, 0, 0), 'fumaca', seg=16)
    with m.m('hi'):
        m.cyl(.0308, .012, (0, 0, .092), 'estencil', axis='z', seg=48)
        for k in range(6): a = k * 1.047; m.cyl(.004, .003, (.02 * math.cos(a), .02 * math.sin(a), .1165), 'estencil_p', axis='z', seg=10)
        for z in (.006, .110): m.torus(.0305, .0012, (0, 0, z), 'fumaca', seg=48, rseg=6)
    m.texto('FUMAÇA', .013, (0, -.0312, .05), (90, 0, 0), 'estencil_b', .0008); espoleta(m, .12, raio=.031, alav=.085)
    m = Item('c_flash', dens=1200, seco=True); m.cyl(.0165, .095, (0, 0, .055), 'grafite', axis='z', seg=12)
    for z in (.007, .103): m.cyl(.0235, .014, (0, 0, z), 'aluminio', axis='z', seg=6, bevel=.002)
    m.lathe([(.022, .014), (.022, .096)], (0, 0, 0), 'aluminio', seg=12) if False else m.cyl(.022, .083, (0, 0, .055), 'aluminio', axis='z', seg=12)
    with m.m('hi'):
        for r in range(4):
            for k in range(6): a = k * 1.047 + (r % 2) * .52; m.cyl(.0062, .0032, (.0212 * math.cos(a), .0212 * math.sin(a), .025 + r * .02), 'estencil_p', axis='x', seg=14, rot=(0, 0, math.degrees(a)))
    espoleta(m, .112, raio=.026, alav=.075)
    m = Item('c_sinal', dens=1000, seco=True); m.lathe([(0, 0), (.019, 0), (.0205, .003), (.0205, .17), (.0225, .171), (.0225, .205), (.019, .21), (0, .21)], (0, 0, 0), 'sinal', seg=14)
    with m.m('hi'): m.cyl(.0208, .02, (0, 0, .03), 'estencil_b', axis='z', seg=40); m.torus(.0225, .001, (0, 0, .174), 'aco', seg=40, rseg=5)
    m.texto('SINALIZADOR', .0125, (0, -.021, .1), (90, 90, 0), 'estencil_b', .0008); m.tube(suave([(0, 0, .21), (.008, .004, .222), (.02, .004, .214), (.026, .0, .19)], 2), .0013, 'barbante', seg=4)
    m = Item('c_molotov', dens=900, seco=True); m.lathe([(0, .004), (.028, 0), (.0335, .005), (.0345, .02), (.0345, .115), (.031, .135), (.018, .158), (.0135, .172), (.0132, .205), (.0152, .207), (.0152, .216), (.012, .218), (0, .218)], (0, 0, 0), 'garrafa', seg=14)
    m.soft((.026, .026, .05), (0, 0, .235), 'pano', r=.009, n=(3, 3, 3), bulge=.003, ruga=.004, seed=3, rfreq=30); m.soft((.02, .008, .075), (.014, .006, .2), 'pano', r=.003, n=(2, 1, 4), bulge=.002, ruga=.003, seed=4, rot=(0, 9, 20), rfreq=30)
    with m.m('hi'): m.cyl(.0349, .05, (0, 0, .07), 'remendo', axis='z', seg=48)
    m.tube([(.016 * math.cos(t * .9), .016 * math.sin(t * .9), .186 + t * .0008) for t in range(15)], .0014, 'barbante', seg=4)
    m = Item('c_gl40', dens=900, chao=False, seco=True); m.lathe([(0, -.05), (.0205, -.05), (.0205, -.046), (.019, -.045), (.0195, .0), (.0205, .001), (.0205, .008), (.019, .02), (.017, .03), (.011, .042), (.004, .048), (0, .049)], (0, 0, 0), 'aluminio', axis='y', seg=14)
    with m.m('hi'): m.lathe([(.0198, .003), (.0209, .004), (.0209, .009), (.0194, .021), (.0174, .031), (.0114, .043), (.004, .0486), (0, .0496)], (0, 0, 0), 'latao', axis='y', seg=40); m.cyl(.0199, .012, (0, -.02, 0), 'oliva', axis='y', seg=40)
    m = Item('c_foguete', dens=500, chao=False, seco=True); m.lathe([(0, -.42), (.018, -.42), (.02, -.40), (.02, -.05), (.03, -.0), (.0425, .05), (.0435, .16), (.036, .23), (.019, .33), (.011, .345), (.011, .375), (.006, .385), (0, .385)], (0, 0, 0), 'oliva', axis='y', seg=14)
    i = len(m.parts); m.prism([(-.42, .018), (-.42, .085), (-.36, .085), (-.27, .018)], .004, (0, 0, 0), 'aco_esc'); m.dup(i, [RY(90 * k) for k in range(1, 4)])
    with m.m('hi'): m.cyl(.0439, .014, (0, .075, 0), 'estencil', axis='y', seg=40); m.lathe([(.0113, .345), (.0113, .3755), (.006, .3855), (0, .3855)], (0, 0, 0), 'latao', axis='y', seg=24)
    # mina de pressão
    m = Item('c_mina', dens=900); R = .165
    m.lathe([(0, 0), (R - .006, 0), (R, .006), (R, .046), (R - .006, .054), (R - .03, .06), (R - .034, .068), (.082, .074), (.08, .070), (.076, .070), (.074, .08), (.03, .084), (0, .084)], (0, 0, 0), 'oliva', seg=28)
    i = len(m.parts); m.box((.045, .010, .012), (R - .058, 0, .0705), 'oliva', bevel=.003, rot=(0, 7, 0)); m.dup(i, [RZ(30 * k) for k in range(1, 12)])
    with m.m('hi'):
        for k in range(24): a = math.radians(k * 15 + 7); m.box((.004, .012, .036), (R * math.cos(a), R * math.sin(a), .027), 'oliva2', bevel=.0015, rot=(0, 0, k * 15 + 7))
        m.torus(.058, .0014, (0, 0, .0825), 'estencil', seg=60, rseg=5)
    m.cyl(.021, .012, (0, 0, .088), 'aco_esc', axis='z', seg=12, bevel=.002); m.box((.03, .006, .006), (0, 0, .096), 'aco_esc', bevel=.0015); m.texto('MINA AC', .015, (0, .042, .0835), (0, 0, 0), 'estencil', .0008)
    m.tube(suave([(.06, R - .004, .03), (.055, R + .02, .03), (0, R + .032, .03), (-.055, R + .02, .03), (-.06, R - .004, .03)], 2), .0045, 'fita_verde', seg=6); m.cyl(.008, .012, (-.045, -.03, .088), 'plast_preto', axis='z', seg=8)
    # caixa de granadas (bandeja de madeira com espuma)
    m = Item('c_caixagr', dens=560); w, d, h, t = .40, .28, .10, .014
    m.box((w, d, t), (0, 0, t / 2), 'madeira'); [m.box((w, t, h), (0, sy * (d / 2 - t / 2), h / 2), 'madeira', bevel=.0015) for sy in (-1, 1)]; [m.box((t, d - 2 * t, h + .012), (sx * (w / 2 - t / 2), 0, h / 2 + .006), 'madeira', bevel=.0015) for sx in (-1, 1)]
    m.box((w - 2 * t, d - 2 * t, .02), (0, 0, .045), 'espuma')
    with m.m('hi'):
        for x, y in ((-.12, .05), (0, .05), (.12, .05), (-.12, -.06), (0, -.06), (.12, -.06)): m.cyl(.042, .003, (x, y, .0548), 'estencil_p', axis='z', seg=30)
        for sx in (-1, 1):
            for sy in (-1, 1):
                for z in (.03, .075): m.cyl(.0035, .003, (sx * (w / 2 - .007), sy * d / 2, z), 'aco_esc', axis='y', seg=8)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box((.03, .0025, .022), (sx * (w / 2 - .0145), sy * (d / 2 + .001), h - .012), 'aco_esc'); m.box((.0025, .03, .022), (sx * (w / 2 + .001), sy * (d / 2 - .0145), h - .012), 'aco_esc')
        m.tube(suave([(sx * (w / 2 + .002), .05, .07), (sx * (w / 2 + .02), .04, .055), (sx * (w / 2 + .024), 0, .047), (sx * (w / 2 + .02), -.04, .055), (sx * (w / 2 + .002), -.05, .07)], 2), .005, 'barbante', seg=5)
    for sy, r in ((-1, 0), (1, 180)): m.texto('GRANADAS DE MÃO', .026, (0, sy * (d / 2 + .0005), .058), (90, 0, r), 'estencil_p', .0004); m.texto('CUIDADO - EXPLOSIVO', .013, (0, sy * (d / 2 + .0005), .032), (90, 0, r), 'estencil_p', .0004)
    # drone quadricóptero e hélice (a hélice gira no jogo)
    m = Item('c_drone', dens=520, chao=False)
    def fd(x, y, z): t = (y) / .2; return (x * (1 - .28 * t * t), y, z * (1 - .22 * max(0, t) ** 2) + .012 * (1 - t * t))
    k = len(m.parts); m.soft((.17, .38, .085), (0, 0, .0), 'casco', r=.034, n=(5, 7, 3), bulge=.008); m.warp(k, fd); m.soft((.10, .19, .05), (0, -.05, .055), 'carbono', r=.018, n=(3, 4, 2), bulge=.003)
    with m.m('hi'):
        for y in (-.12, -.09, -.06): m.box((.05, .007, .004), (0, y, .0805), 'estencil_p')
        m.box((.03, .012, .004), (0, .02, .0805), 'estencil_b')
    k = len(m.parts)
    m.tube([(.05, .07, .01), (.19, .195, .02), (.33, .33, .025)], .0145, 'carbono', seg=8, r2=.0115); m.cyl(.026, .012, (.33, .33, .022), 'casco', axis='z', seg=12); m.cyl(.022, .032, (.33, .33, .044), 'aluminio', axis='z', seg=14, bevel=.004); m.cyl(.0045, .02, (.33, .33, .068), 'cromado', axis='z', seg=6)
    m.tube([(.33, .33, .018), (.335, .335, -.05)], .007, 'casco', seg=6); m.ball(.010, (.335, .335, -.055), 'borracha', sub=1); m.dup(k, [RZ(90 * j) for j in range(1, 4)])
    m.box((.05, .05, .018), (0, .13, -.05), 'casco', bevel=.004); m.band([(.036, .13, -.055), (.042, .135, -.085), (.036, .14, -.105)], .012, .006, 'aluminio', side=(0, 1, 0)); m.ball(.036, (0, .145, -.092), 'casco', sub=2); m.cyl(.02, .03, (0, .178, -.092), 'plast_preto', axis='y', seg=14, bevel=.003); m.cyl(.015, .004, (0, .193, -.092), 'vidro_esc', axis='y', seg=14)
    m.box((.045, .20, .035), (0, -.05, -.062), 'grafite', bevel=.006); m.cyl(.008, .16, (0, .06, -.066), 'aco_esc', axis='y', seg=8); m.cyl(.0115, .05, (0, .125, -.066), 'aco_esc', axis='y', seg=8) if False else None
    for sx in (-1, 1): m.tube([(sx * .045, -.16, .035), (sx * .06, -.2, .13)], .0045, 'mangueira', seg=6)
    m = Item('c_helice', dens=400, chao=False, seco=True); m.cyl(.012, .014, (0, 0, 0), 'plast_preto', axis='z', seg=10, bevel=.003)
    k = len(m.parts); m.prism([(.0, -.008), (.045, -.017), (.11, -.014), (.165, -.005), (.165, .004), (.10, .009), (.03, .010), (0, .007)], .0022, (0, 0, .002), 'plast_preto', top=True, rot=(8, 0, 0)); m.dup(k, [RZ(180)])
    # mastro com base e cordame
    m = Item('c_mastro', dens=260, seco=True); m.lathe([(0, 0), (.20, 0), (.205, .008), (.195, .03), (.09, .045), (.045, .055), (.04, .22), (.033, .225)], (0, 0, 0), 'grafite', seg=18); m.cyl(.0235, 2.5, (0, 0, 1.32), 'aluminio', axis='z', seg=10); m.ball(.04, (0, 0, 2.6), 'latao', sub=2)
    for z in (1.86, 2.53): m.torus(.026, .006, (0, 0, z), 'aco_esc', seg=12, rseg=5); m.box((.03, .01, .01), (.035, 0, z), 'aco_esc')
    m.tube([(.03, -.012, 2.53), (.034, -.02, 1.6), (.03, -.01, .75)], .0035, 'barbante', seg=4); m.box((.05, .012, .012), (.03, 0, .74), 'aco_esc', bevel=.003)

FONTES = [kit, cunhete, colete, saco, moto, descanso, empilhadeira, cavalo, carros, escada, explosivos]
def tudo():
    for f in FONTES: f()
if __name__ == '__main__':
    A = sys.argv[1:]; inicia(); tudo()
    if A[0] == 'previa':
        print({n: sum(len(p[0].faces) for p, f in zip(i.parts, i.inf) if f['modo'] != 'hi') for n, i in ITENS.items()}, flush=True); ns = [n for n in ITENS if not len(A) > 2 or n in A[2].split(',')]; previa(ns, A[1], amostras=int(A[3]) if len(A) > 3 else 20)
    else:
        LEVE = {'c_moto': .35, 'c_carro': .4, 'c_picape': .4, 'c_rodaf': .45, 'c_rodat': .45, 'c_empilha': .4, 'c_colete': .3, 'c_kit': .35, 'c_cunhete': .5, 'c_saco': .28, 'c_saco2': .28, 'c_escada': .55, 'c_escada_pe': .4, 'c_escada_topo': .45, 'c_viga': 1, 'c_cant': 1, 'c_drone': .4, 'c_mina': .35, 'c_cavalo': .4, 'c_cavaloperna': .45, 'c_cavaloperna2': .45, 'c_caixagr': .6, 'c_carreg': .6, 'c_cart': .45}
        t = int(A[3]) if len(A) > 3 else 2048; F = sum((assa(k, t, A[2]) for k in 'ABC'), []); exporta(F, A[1], LEVE, A[1].replace('.glb', '_leve.glb'))
