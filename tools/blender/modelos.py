# Arena Split - armas, mãos, acessórios e objetos de cenário modelados (formas reais em vez de caixas)
# Roda sem interface:  python3.11 tools/blender/modelos.py assets/modelos/modelos.glb      (pip install bpy)
# Gera cada peça duas vezes: detalhada (g_*, a_*, h_*, p_*) e leve (Lg_*, La_*, ...) para celular e 3ª pessoa.
# Os pontos de encaixe (boca do cano, trilho, mãos) vão nos "extras" de cada arma e o jogo lê de lá.
import sys, os, math
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from modelos_lib import *
OUT = sys.argv[-1]
init()
# aço e metal em geral: a cor aqui é a do reflexo do metal, por isso mais clara que a de uma peça pintada
BLK, POLY, DRK, STEEL, WOOD, WOODD, MAGC, OLIVE = 0x53565b, 0x2b2c2f, 0x3d4045, 0xa9adb2, 0x7c4c29, 0x5c3820, 0x26272a, 0x4a5236
ANOD, MAGS, RUB, BRASS, GLV, GLVP, SLV = 0x26272a, 0x4d5055, 0x141416, 0xb8904a, 0x252628, 0x323130, 0x4b5141
CLS.update({BLK: ACO, DRK: ACO, MAGS: ACO, STEEL: ACOB, WOOD: MAD, WOODD: MAD, OLIVE: VERDE, 0x3d4530: VERDE, ANOD: PINT, RUB: BOR, 0x101112: BOR, 0x1c1d1f: BOR, 0x0c0c0d: BOR, BRASS: LATAO, 0xb08a3a: LATAO,
            0x0a0b0c: FURO, 0x0c0d0e: FURO, 0x08090a: FURO, 0x35608a: LENTE, 0x1b2c3d: LENTE, 0xc4c8cc: ACOB, 0xe4e7ea: ACOB, 0xb9bdc2: ACOB, 0xdde0e3: ACOB, 0xc9ccd0: ACOB, 0xd03a22: MARCA, 0xff3020: MARCA, 0xd8d8d0: MARCA,
            0x5d6a3c: VERDE, 0x56633a: VERDE, GLV: LUVA, GLVP: LUVA, SLV: MANGA})
_Model = Model
class Model(_Model):
    def __init__(s, name): super().__init__(('L' if CFG['low'] else '') + name)

# ------------------------------------------------------------------ peças comuns das armas
def grip(m, y=-.06, z=-.056, col=POLY, s=1):
    g = [(-.036, 0, .004), (.03, 0, .004), (-.008, -.106, .012), (-.062, -.1, .014), (-.058, -.04, .02), (-.046, -.008, .008)]
    m.prism([(y + a * s, z + b * s, c) for a, b, c in g], .034, col=col, bevel=.009, seg=2)
def guard(m, y0, y1, z, drop=.04, z1=None, w=.013, col=DRK):
    m.prism(strip([(y0, z), (y0 + .004, z - drop), (y1 - .012, z - drop - .002), (y1, z if z1 is None else z1)], .005, r=.01), w, col=col, bevel=.001, seg=1)
    ym = (y0 + y1) / 2 + .004
    m.prism(strip([(ym + .004, z + .004), (ym - .003, z - drop * .45), (ym + .004, z - drop * .8)], .006), .006, col=DRK, bevel=.001, seg=1, d=1)
def rail(m, y0, y1, z, col=ANOD):
    L = y1 - y0
    if CFG['low']: m.box((.021, L, .013), (0, (y0 + y1) / 2, z + .0065), col, bevel=0); return z + .013
    m.box((.021, L, .007), (0, (y0 + y1) / 2, z + .0035), col, bevel=.0015); n = max(2, int(L / .02))
    for i in range(n): m.box((.0215, L / n * .52, .007), (0, y0 + (i + .5) * L / n, z + .0095), col, bevel=.0015)
    return z + .013
def muzzle(m, y, z=0, kind='a2', r=.0088):
    if kind == 'a2':
        m.cyl(r * 1.3, .05, (0, y + .022, z), DRK, seg=10, bevel=.002)
        for a in (0, 60, 120): m.box((r * 3, .024, .004), (0, y + .028, z), 0x08090a, bevel=0, rot=(0, a, 0), d=1)
        return y + .047
    if kind == 'brake':
        m.box((r * 3.6, .06, r * 2.6), (0, y + .028, z), DRK, bevel=.004)
        for i in range(2): m.box((r * 3.8, .012, r * 1.5), (0, y + .016 + i * .024, z), 0x08090a, bevel=0, d=1)
        return y + .058
    if kind == 'cone': m.cyl(r * 1.15, .06, (0, y + .028, z), DRK, r2=r * 1.7, seg=10, bevel=0); return y + .058
    if kind == 'slant': m.cyl(r * 1.3, .032, (0, y + .014, z), DRK, seg=10, bevel=.002); return y + .03
    return y
def scope(m, y, z, L=.3, r=.017, zbase=None):
    m.cyl(r, L * .56, (0, y, z), DRK, seg=12, bevel=0)
    m.cyl(r, L * .12, (0, y + L * .32, z), DRK, r2=r * 1.55, seg=12, bevel=0); m.cyl(r * 1.55, L * .14, (0, y + L * .45, z), DRK, seg=12, bevel=.003)
    m.cyl(r * 1.3, L * .2, (0, y - L * .37, z), DRK, seg=12, bevel=.004); m.cyl(r * 1.4, L * .03, (0, y - L * .47, z), 0x101112, seg=12, bevel=.002)
    m.cyl(r * 1.35, .004, (0, y + L * .519, z), 0x35608a, seg=12, bevel=0); m.cyl(r * 1.05, .004, (0, y - L * .484, z), 0x1b2c3d, seg=12, bevel=0)
    m.cyl(.0095, .018, (0, y, z + r + .008), DRK, axis='z', seg=10, bevel=.002); m.cyl(.0095, .018, (r + .008, y, z), DRK, axis='x', seg=10, bevel=.002)
    zb = z - r - .014 if zbase is None else zbase
    for dy in (-L * .2, L * .2):
        m.box((.022, .016, z - zb), (0, y + dy, (z + zb) / 2), DRK, bevel=.003); m.torus(r + .002, .0045, (0, y + dy, z), DRK, axis='y', seg=12, rseg=5, d=1)
def bipod(m, y, z):
    m.box((.034, .03, .018), (0, y, z - .006), DRK, bevel=.004)
    for sx in (-1, 1):
        m.tube([(sx * .014, y, z - .01), (sx * .085, y + .02, z - .2)], .006, DRK, seg=6); m.box((.016, .03, .008), (sx * .087, y + .021, z - .204), 0x0c0c0d, bevel=.003, d=1)
def pad(m, y, z0, z1, w=.046, col=0x101112):
    m.prism([(y, z1), (y - .012, z1 - .006, .004), (y - .012, z0 + .006, .004), (y, z0)], w, col=col, bevel=.005, seg=1)
def stock(m, kind, y=-.122, z=0, col=W, mat=TPOL):
    T = lambda pts: [(y + p[0], z + p[1]) + tuple(p[2:]) for p in pts]
    if kind == 'm4':
        m.cyl(.0155, .21, (0, y - .1, z + .008), DRK, seg=10, bevel=.002); m.cyl(.0195, .014, (0, y - .006, z + .008), DRK, seg=10, bevel=.002)
        m.prism(T([(-.03, .03, .004), (-.215, .03, .006), (-.228, .016, .006), (-.228, -.1, .008), (-.21, -.112, .006), (-.18, -.105, .012), (-.1, -.03, .025), (-.03, -.016, .004)]), .044, col=col, mat=mat, bevel=.008, seg=2)
        pad(m, y - .228, z - .104, z + .02)
    elif kind == 'fixed':
        m.prism(T([(0, .028), (-.27, .028, .006), (-.28, .018, .006), (-.28, -.115, .008), (-.26, -.125, .006), (-.2, -.125, .01), (-.17, -.06, .02), (-.06, -.045, .02), (0, -.03)]), .044, col=col, mat=mat, bevel=.008, seg=2)
        m.box((.04, .11, .024), (0, y - .16, z + .04), POLY, bevel=.008, seg=2); pad(m, y - .28, z - .12, z + .022)
    elif kind == 'wood':
        m.prism(T([(0, .014), (-.27, -.012, .012), (-.276, -.022, .006), (-.276, -.118, .01), (-.24, -.122, .012), (0, -.04, .006)]), .04, col=WOOD, bevel=.012, seg=2); pad(m, y - .276, z - .118, z - .018, .041, 0x1c1d1f)
    elif kind == 'woodfal':
        m.prism(T([(0, .02), (-.28, .014, .012), (-.286, .002, .006), (-.286, -.108, .01), (-.25, -.114, .012), (0, -.034, .006)]), .042, col=col, mat=mat, bevel=.012, seg=2); pad(m, y - .286, z - .108, z + .006, .043, 0x1c1d1f)
    elif kind == 'woodsg':
        m.prism(T([(0, .022), (-.07, .016, .02), (-.32, -.03, .012), (-.326, -.04, .006), (-.326, -.15, .012), (-.29, -.155, .012), (-.1, -.085, .03), (-.045, -.1, .02), (-.01, -.1, .012), (.02, -.046, .01)]), .042, col=WOOD, bevel=.013, seg=2)
        pad(m, y - .326, z - .15, z - .036, .043, 0x1c1d1f)
    elif kind == 'wire':
        for sx in (-1, 1): m.cyl(.0055, .23, (sx * .019, y - .11, z), STEEL, seg=6, bevel=0)
        m.prism(T([(-.22, .034, .006), (-.238, .028, .006), (-.238, -.088, .008), (-.22, -.094, .006)]), .05, col=POLY, bevel=.006, seg=1); m.cyl(.025, .02, (0, y - .008, z), DRK, seg=12, bevel=.004)
    elif kind == 'skel':
        m.prism(T([(0, .03), (-.26, .03, .008), (-.275, .015, .008), (-.275, -.1, .01), (-.245, -.11, .008), (-.16, -.03, .02), (0, -.03)]), .044, col=col, mat=mat, bevel=.008, seg=2); pad(m, y - .275, z - .104, z + .02)
    elif kind == 'stub':
        m.prism(T([(0, .03), (-.08, .03, .01), (-.09, -.05, .012), (0, -.045)]), .04, col=POLY, bevel=.008, seg=2)
# mira de ferro (peça i_<arma>): alça e massa finas e altas; o corpo da arma fica abaixo da linha de visada za
def irons(gun, za, rear, front, w=1.):
    m = Model('i_' + gun); ry, rz, rk = rear; fy, fz, fk = front
    if CFG['low']: return   # em 3ª pessoa e no chão a mira de ferro não se vê
    if rk == 'peep':        # abertura redonda de aro fino sobre haste
        R = .0125; m.box((.022 * w, .03, .007), (0, ry, rz + .0035), DRK, bevel=.0015)
        for sx in (-1, 1): m.prism([(ry - .006, rz + .004), (ry + .008, rz + .004), (ry + .003, za - R * .62), (ry - .002, za - R * .62)], .0022, x=sx * .0098, col=DRK, bevel=.0004, seg=1)
        m.torus(R, .0013, (0, ry, za), DRK, axis='y', seg=26, rseg=6); m.cyl(.0045, .005, (.0135 * w, ry, rz + .0045), DRK, axis='x', seg=10, d=1)
    elif rk == 'notch':     # chapa com entalhe em U
        m.box((.0225 * w, .012, .004), (0, ry, rz + .002), DRK, bevel=.0012); m.box((.018 * w, .0035, max(.002, za - .0145 - rz)), (0, ry, (rz + za - .0145) / 2), DRK, bevel=.0006)
        for sx in (-1, 1): m.box((.003 * w, .0035, .0155), (sx * .0092 * w, ry, za - .0077), DRK, bevel=.0006)
    # massa: poste de 2 mm com a ponta na linha de visada
    h = za - .0007 - fz
    if fk != 'bead': m.box((.012, .02, .007), (0, fy, fz + .0035), DRK, bevel=.0012)
    if fk == 'ears':
        for sx in (-1, 1): m.prism(strip([(sx * .0052, fz + .004), (sx * .0125, fz + h * .45), (sx * .0135, za + .002)], .0016, r=.006), .008, (0, fy, 0), col=DRK, bevel=.0004, seg=1, rot=(0, 0, 90))
    if fk == 'hood': m.torus(.0165, .0013, (0, fy, za), DRK, axis='y', seg=26, rseg=6); [m.box((.0022, .008, max(.004, za - .0155 - fz)), (sx * .0045, fy, (fz + za - .0155) / 2), DRK, bevel=.0005) for sx in (-1, 1)]
    m.box((.0024, .003, h), (0, fy, fz + h / 2), DRK, bevel=.0005); m.box((.0018, .0012, .0036), (0, fy - .0019, za - .0026), 0xd8d8d0, bevel=0, d=1)
    m.build(ao=.02, k_ao=.4)
def meta(m, **k): m.extra = {a: (round(b, 4) if isinstance(b, float) else b) for a, b in k.items()}; return m.build(ao=.05, k_ao=.55)

# ------------------------------------------------------------------ armas
def ar(name, bar=.3, hg=.26, mag='stanag', stk='m4', carry=False, classic=False, muz='a2'):
    m = Model(name)
    m.prism([(-.108, -.02), (-.108, .02, .006), (-.098, .03, .004), (.118, .03, .002), (.118, -.02)], .046, col=W, mat=TINTA, bevel=.005, seg=2, r=.001)
    m.prism([(-.122, .014, .005), (-.122, -.046, .01), (-.092, -.058, .004), (-.026, -.058, .003), (-.024, -.05, .002), (.028, -.05, .002), (.032, -.094, .006), (.1, -.084, .006), (.104, -.02, .002), (-.094, -.02, .002), (-.094, .014, .004)], .042, col=W, mat=TINTA, bevel=.004, seg=2, r=.002)
    m.box((.004, .07, .022), (.022, .035, .006), 0x0a0b0c, bevel=0); m.box((.005, .076, .01), (.0235, .035, -.014), BLK, bevel=.002, d=1)
    m.box((.008, .022, .02), (.024, -.014, .008), W, TINTA, bevel=.003, d=1); m.cyl(.0072, .03, (.027, -.07, .012), BLK, bevel=.002, rot=(0, 0, -22), seg=8, d=1)
    m.cyl(.006, .006, (.0225, .05, -.038), DRK, axis='x', seg=8, d=1); m.box((.004, .014, .034), (-.022, .062, -.022), DRK, bevel=.0015, d=1)
    m.cyl(.007, .005, (-.0225, -.05, -.034), DRK, axis='x', seg=8, d=1); m.box((.004, .024, .006), (-.0245, -.04, -.034), DRK, bevel=.001, d=1)
    for py, pz in ((.094, -.034), (-.088, -.04)): m.cyl(.0036, .0435, (0, py, pz), DRK, axis='x', seg=6, bevel=0, d=1)
    m.box((.052, .016, .008), (0, -.108, .022), DRK, bevel=.002)
    grip(m); guard(m, -.028, .032, -.06, z1=-.092)
    if mag == 'stanag':
        m.prism(curved(.066, -.05, .2, .06, .03), .024, col=MAGC, bevel=.003, seg=1); m.box((.028, .066, .009), (0, .097, -.252), DRK, bevel=.003, rot=(16.7, 0, 0)); mb = (.097, -.256)
    else:
        m.prism([(.036, -.05), (.098, -.05), (.104, -.165, .005), (.04, -.172, .005)], .025, col=MAGC, bevel=.003, seg=1); mb = (.072, -.17)
    stock(m, stk)
    y0 = .132; y1 = y0 + hg; m.cyl(.029, .016, (0, .126, .004), DRK, seg=12, bevel=.002)
    if classic:
        m.cyl(.03, hg, (0, (y0 + y1) / 2, .003), W, TPOL, seg=12, r2=.025, bevel=.004)
        for i in range(7): m.torus(.0295 - i * .0007, .0028, (0, y0 + .03 + i * hg * .12, .003), DRK, axis='y', seg=12, rseg=4, d=1)
        m.prism([(y1 + .012, .0), (y1 + .05, .0), (y1 + .044, .062, .003), (y1 + .028, .062, .003)], .011, col=DRK, bevel=.002, seg=1)
        top = rail(m, -.098, .112, .03)
    else:
        m.cyl(.029, hg, (0, (y0 + y1) / 2, .003), W, TINTA, seg=8, bevel=.004, rot=(0, 22.5, 0))
        for i in range(int((hg - .03) / .052)):
            for sx in (-1, 1): m.box((.004, .032, .009), (sx * .0262, y0 + .04 + i * .052, .003), 0x0c0d0e, bevel=0, d=1)
            m.box((.009, .032, .004), (0, y0 + .04 + i * .052, -.0238), 0x0c0d0e, bevel=0, d=1)
        top = rail(m, -.098, y1 - .004, .03)
    if carry:
        m.prism([(-.1, top), (-.088, top + .04, .008), (.03, top + .04, .008), (.055, top, .004), (.036, top, .004), (.02, top + .026, .008), (-.068, top + .026, .008), (-.078, top, .004)], .02, col=W, mat=TINTA, bevel=.004, seg=1)
    b1 = y1 + bar; m.cyl(.0088, bar + .02, (0, y1 + bar / 2 - .01, 0), DRK, seg=10, bevel=0)
    if bar > .2: m.cyl(.012, .03, (0, y1 + .05, 0), DRK, seg=10, bevel=.002)
    mz = muzzle(m, b1, 0, muz)
    if carry: top += .04
    irons(name[2:], top + (.026 if carry else .036), (-.082, top, 'peep'), (y1 + .036, .06, 'ears') if classic else (y1 - .03, top, 'ears'))
    return meta(m, za=top + (.026 if carry else .036), mz=mz, bz=0., top=top, ry=.0, uy=y0 + hg * .55, uz=-.026, sx=.029, mb=list(mb), gr=[-.068, -.11], gl=[y0 + hg * .5, -.026], hands='rifle')

def ak(name, fal=False):
    m = Model(name)
    if not fal:
        m.prism([(-.12, -.034), (-.12, .006, .004), (-.105, .022, .006), (.13, .027, .004), (.14, .012, .004), (.14, -.034)], .04, col=W, mat=TINTA, bevel=.004, seg=2)
        for i in range(3): m.box((.034, .05, .003), (0, -.04 + i * .06, .0255 + i * .0005), BLK, bevel=.001, d=1)
        m.prism([(.14, -.034), (.14, .004), (.31, .004), (.31, -.026, .008), (.29, -.04, .008), (.15, -.04, .004)], .044, col=WOOD, bevel=.009, seg=2)
        m.cyl(.0175, .14, (0, .225, .03), WOOD, seg=10, bevel=.005); m.cyl(.0105, .1, (0, .34, .03), DRK, seg=8, bevel=.002)
        m.prism([(.375, .042), (.41, .042), (.42, -.01), (.385, -.01)], .022, col=DRK, bevel=.003, seg=1)
        m.cyl(.0088, .46, (0, .37, 0), DRK, seg=10, bevel=0)
        m.box((.02, .032, .034), (0, .55, .014), DRK, bevel=.004)
        mz = muzzle(m, .6, 0, 'slant'); m.box((.016, .06, .008), (0, .125, .034), DRK, bevel=.002, rot=(-3, 0, 0))
        m.prism(curved(.066, -.03, .2, .058, .085, n=9), .026, col=MAGS, bevel=.004, seg=2)
        for sx in (-1, 1):
            for dx in (-.013, .006): m.prism(curved(.066 + dx, -.055, .16, .005, .068, n=7), .0022, col=MAGS, bevel=.0008, seg=1, x=sx * .0135, d=1)
        grip(m, -.075, -.032, WOODD); guard(m, -.045, .034, -.034, z1=-.05); stock(m, 'wood', -.12)
        m.cyl(.006, .03, (.03, .05, .012), STEEL, axis='x', seg=6, d=1); m.box((.003, .1, .012), (.0215, -.02, -.014), DRK, bevel=.001, rot=(6, 0, 0), d=1)
        top = rail(m, -.06, .08, .027); irons(name[2:], top + .03, (.13, .036, 'notch'), (.55, .03, 'hood'))
        return meta(m, za=top + .03, mz=mz, bz=0., top=top, ry=.01, uy=.22, uz=-.04, sx=.023, mb=[.15, -.235], gr=[-.083, -.086], gl=[.22, -.04], hands='rifle')
    m.prism([(-.14, -.034), (-.14, .022, .006), (.16, .022, .003), (.16, -.034)], .042, col=W, mat=TINTA, bevel=.004, seg=2)
    m.prism([(.16, -.03, .006), (.16, .024, .006), (.44, .02, .008), (.44, -.024, .008)], .046, col=W, mat=TPOL, bevel=.01, seg=2)
    for i in range(4):
        for sx in (-1, 1): m.box((.004, .04, .008), (sx * .0225, .21 + i * .058, .006), 0x0c0d0e, bevel=0, d=1)
    m.cyl(.009, .3, (0, .58, 0), DRK, seg=10, bevel=0); m.box((.02, .03, .05), (0, .5, .02), DRK, bevel=.004)
    m.cyl(.0115, .085, (0, .76, 0), DRK, seg=10, bevel=.002)
    for a in (0, 60, 120): m.box((.027, .05, .004), (0, .765, 0), 0x08090a, bevel=0, rot=(0, a, 0), d=1)
    m.prism([(.03, -.034), (.092, -.034), (.1, -.165, .005), (.04, -.172, .005)], .026, col=MAGC, bevel=.003, seg=1)
    grip(m, -.085, -.032, POLY); guard(m, -.055, .03, -.034, z1=-.06); stock(m, 'woodfal', -.14)
    m.cyl(.007, .02, (-.03, .1, .008), DRK, axis='x', seg=8, d=1); m.box((.004, .07, .022), (.0215, .02, .004), 0x0a0b0c, bevel=0)
    top = rail(m, -.1, .14, .022); irons(name[2:], top + .034, (-.08, top, 'peep'), (.5, .044, 'ears'))
    return meta(m, za=top + .034, mz=.8, bz=0., top=top, ry=.0, uy=.3, uz=-.026, sx=.024, mb=[.07, -.172], gr=[-.093, -.086], gl=[.3, -.026], hands='rifle')

def smg(name):
    m = Model(name)
    m.cyl(.023, .34, (0, .03, .014), W, TINTA, seg=12, bevel=.004)
    m.prism([(-.14, .0), (-.14, -.03, .006), (-.07, -.052, .006), (.05, -.052, .004), (.1, -.03, .004), (.1, .0)], .04, col=POLY, bevel=.005, seg=2)
    grip(m, -.075, -.05, POLY); guard(m, -.045, .04, -.052, drop=.036, z1=-.06)
    m.box((.03, .05, .034), (0, .072, -.062), W, TINTA, bevel=.005); m.prism(curved(.072, -.07, .2, .036, .045), .022, col=MAGS, bevel=.003, seg=1)
    m.prism([(.1, -.046, .012), (.1, .03, .006), (.27, .026, .01), (.27, -.03, .012), (.24, -.046, .01)], .05, col=W, mat=TPOL, bevel=.012, seg=2)
    m.cyl(.0125, .2, (0, .2, .037), DRK, seg=10, bevel=.003); m.cyl(.007, .03, (-.028, .23, .037), DRK, axis='x', seg=8, d=1)
    m.cyl(.0085, .08, (0, .3, .004), DRK, seg=10, bevel=.002); m.box((.014, .02, .03), (0, .282, .032), DRK, bevel=.003)
    stock(m, 'wire', -.14, .014)
    top = rail(m, -.06, .07, .0365); irons(name[2:], top + .034, (-.095, .036, 'peep'), (.282, .046, 'hood'))
    return meta(m, za=top + .034, mz=.34, bz=.004, top=top, ry=.0, uy=.19, uz=-.046, sx=.026, mb=[.117, -.27], gr=[-.083, -.104], gl=[.19, -.046], hands='rifle')

def vetor(name):
    m = Model(name)
    m.prism([(-.12, .032, .004), (.2, .032, .004), (.21, .0, .004), (.2, -.03, .006), (.165, -.105, .01), (.07, -.105, .008), (.05, -.05, .008), (-.12, -.05, .006)], .05, col=W, mat=TINTA, bevel=.006, seg=2)
    m.prism([(.085, -.1), (.135, -.1), (.13, -.3, .005), (.08, -.3, .005)], .024, col=MAGC, bevel=.003, seg=1)
    grip(m, -.07, -.048, POLY); guard(m, -.04, .05, -.05, z1=-.06)
    stock(m, 'stub', -.12); m.cyl(.011, .05, (0, .225, .006), DRK, seg=10, bevel=.002)
    m.box((.004, .05, .018), (.025, .06, .008), 0x0a0b0c, bevel=0); m.box((.008, .03, .012), (-.027, .12, .012), DRK, bevel=.003, d=1); m.box((.022, .07, .008), (0, .17, -.036), DRK, bevel=.002, d=1)
    top = rail(m, -.1, .19, .032); irons(name[2:], top + .034, (-.08, top, 'peep'), (.17, top, 'ears'))
    return meta(m, za=top + .034, mz=.25, bz=.006, top=top, ry=.02, uy=.16, uz=-.04, sx=.026, mb=[.105, -.3], gr=[-.078, -.102], gl=[.15, -.105], hands='rifle')

def shotgun(name):
    m = Model(name)
    m.prism([(-.12, -.036, .006), (-.12, .016, .012), (-.095, .03, .012), (.12, .03, .003), (.12, -.044, .004), (-.05, -.046, .004)], .044, col=W, mat=TINTA, bevel=.005, seg=2)
    m.cyl(.0115, .58, (0, .41, .014), DRK, seg=10, bevel=.002); m.cyl(.0125, .5, (0, .37, -.02), DRK, seg=10, bevel=.002); m.cyl(.0145, .022, (0, .625, -.02), BLK, seg=10, bevel=.003)
    m.box((.032, .014, .06), (0, .58, -.003), DRK, bevel=.008, seg=2)
    m.cyl(.027, .19, (0, .3, -.02), WOOD, seg=12, bevel=.008, bseg=2)
    for i in range(7): m.torus(.0268, .003, (0, .225 + i * .025, -.02), WOODD, axis='y', seg=12, rseg=4, d=1)
    for sx in (-1, 1): m.box((.004, .12, .008), (sx * .02, .16, -.02), STEEL, bevel=.001, d=1)
    stock(m, 'woodsg', -.12); guard(m, -.062, .012, -.046, drop=.038)
    irons(name[2:], .058, (-.075, .029, 'peep'), (.67, .025, 'ears')); m.box((.004, .07, .02), (.0225, .04, .008), 0x0a0b0c, bevel=0); m.box((.02, .08, .004), (0, .05, -.045), 0x0a0b0c, bevel=0, d=1)
    return meta(m, za=.058, mz=.7, bz=.014, top=.03, ry=.0, uy=.3, uz=-.047, sx=.023, gr=[-.12, -.09], gl=[.3, -.047], hands='rifle')

def auto12(name):
    m = Model(name)
    m.prism([(-.16, -.04, .008), (-.16, .034, .008), (.5, .034, .008), (.5, -.024, .01), (.2, -.04, .006)], .058, col=W, mat=TINTA, bevel=.008, seg=2)
    for i in range(5):
        for sx in (-1, 1): m.box((.004, .045, .012), (sx * .0285, .24 + i * .055, .008), 0x0c0d0e, bevel=0, d=1)
    m.cyl(.07, .056, (0, .09, -.105), MAGC, axis='x', seg=16, bevel=.008, bseg=2); m.cyl(.03, .058, (0, .09, -.105), BLK, axis='x', seg=10, bevel=.004, d=1); m.box((.032, .06, .05), (0, .09, -.05), MAGC, bevel=.004)
    grip(m, -.07, -.038, POLY); guard(m, -.04, .05, -.04, z1=-.05)
    m.prism([(-.16, .034), (-.4, .034, .008), (-.415, .02, .008), (-.415, -.09, .01), (-.385, -.1, .008), (-.3, -.04, .02), (-.16, -.04)], .05, col=W, mat=TINTA, bevel=.008, seg=2); pad(m, -.415, -.094, .024, .052)
    m.cyl(.0135, .1, (0, .54, .006), DRK, seg=10, bevel=.003)
    top = rail(m, -.13, .46, .034); irons(name[2:], top + .034, (-.1, top, 'peep'), (.43, top, 'ears'))
    return meta(m, za=top + .034, mz=.59, bz=.006, top=top, ry=.02, uy=.36, uz=-.03, sx=.03, gr=[-.078, -.092], gl=[.36, -.03], hands='rifle')

def sniper(name):
    m = Model(name)
    m.cyl(.021, .27, (0, .025, .012), BLK, seg=12, bevel=.004)
    m.prism([(-.13, .0), (.12, .0), (.12, -.05, .006), (.04, -.058, .004), (-.03, -.05, .004), (-.13, -.04, .006)], .046, col=W, mat=TINTA, bevel=.005, seg=2)
    m.prism([(.12, .004), (.46, .004, .004), (.46, -.03, .012), (.12, -.05)], .05, col=W, mat=TINTA, bevel=.009, seg=2)
    for i in range(5):
        for sx in (-1, 1): m.box((.004, .04, .009), (sx * .0245, .19 + i * .058, -.014), 0x0c0d0e, bevel=0, d=1)
    grip(m, -.08, -.04, POLY); guard(m, -.05, .03, -.05, drop=.036, z1=-.056)
    m.prism([(.03, -.05), (.1, -.05), (.1, -.115, .006), (.035, -.12, .006)], .028, col=MAGC, bevel=.003, seg=1)
    m.prism([(-.13, .024), (-.42, .024, .006), (-.43, .014, .006), (-.43, -.12, .008), (-.41, -.13, .006), (-.36, -.13, .01), (-.335, -.055, .02), (-.2, -.04, .02), (-.13, -.04)], .044, col=W, mat=TINTA, bevel=.008, seg=2)
    m.box((.04, .11, .024), (0, -.29, .038), POLY, bevel=.008, seg=2); pad(m, -.43, -.124, .018)
    m.cyl(.013, .6, (0, .46, .012), DRK, seg=10, r2=.0105, bevel=0); mz = muzzle(m, .76, .012, 'brake', .0105)
    m.tube([(.018, -.07, .014), (.05, -.076, -.004), (.064, -.08, -.02)], .005, STEEL, seg=6, d=0); m.ball(.011, (.067, -.081, -.024), DRK, sub=1)
    rail(m, -.09, .14, .031); scope(m, .02, .078, .3, .017, zbase=.044)
    return meta(m, mz=mz, bz=.012, top=.044, ry=.02, uy=.3, uz=-.04, sx=.025, mb=[.068, -.12], gr=[-.088, -.094], gl=[.28, -.04], hands='rifle')

def pesada(name):
    m = Model(name)
    m.prism([(-.2, -.028), (-.2, .036, .006), (.32, .036, .004), (.32, -.008, .006), (.2, -.028)], .056, col=W, mat=TINTA, bevel=.006, seg=2)
    for i in range(5):
        for sx in (-1, 1): m.box((.004, .03, .014), (sx * .0275, .12 + i * .042, .012), 0x0c0d0e, bevel=0, d=1)
    m.prism([(-.2, -.028), (.16, -.028), (.16, -.06, .006), (-.02, -.065, .004), (-.2, -.05, .008)], .046, col=W, mat=TINTA, bevel=.005, seg=2)
    grip(m, -.09, -.058, POLY); guard(m, -.06, .0, -.064, drop=.036)
    m.prism([(.0, -.06), (.11, -.06), (.13, -.17, .008), (.02, -.18, .008)], .04, col=MAGC, bevel=.004, seg=1)
    m.prism([(-.2, .036), (-.42, .036, .008), (-.435, .02, .008), (-.435, -.1, .01), (-.4, -.11, .01), (-.3, -.05, .02), (-.2, -.05)], .05, col=W, mat=TINTA, bevel=.008, seg=2); pad(m, -.435, -.104, .024, .052)
    m.cyl(.017, .7, (0, .67, .008), DRK, seg=10, r2=.015, bevel=0)
    m.prism([(-.03, 0), (-.046, .05, .006), (-.022, .1, .006), (.022, .1, .006), (.046, .05, .006), (.03, 0)], .036, (0, 1.02, .008), col=DRK, bevel=.005, seg=1, top=True)
    for i in range(2): m.box((.1, .014, .02), (0, 1.045 + i * .03, .008), 0x08090a, bevel=0, d=1)
    top = rail(m, -.15, .3, .036); scope(m, .03, top + .04, .34, .02, zbase=top); bipod(m, .3, -.012)
    return meta(m, mz=1.12, bz=.008, top=top, ry=.03, uy=.25, uz=-.03, sx=.029, mb=[.075, -.18], gr=[-.098, -.112], gl=[.12, -.065], hands='rifle')

def lmg(name):
    m = Model(name)
    m.prism([(-.14, -.052, .006), (-.14, .028, .006), (-.1, .042, .008), (.2, .042, .006), (.21, .03, .004), (.21, -.052)], .054, col=W, mat=TINTA, bevel=.006, seg=2)
    m.box((.05, .2, .006), (0, .06, .045), BLK, bevel=.002, d=1)
    m.box((.1, .13, .11), (-.035, .075, -.108), OLIVE, bevel=.012, seg=2); m.box((.104, .134, .012), (-.035, .075, -.05), 0x3d4530, bevel=.004, d=1)
    for i in range(4): m.cyl(.006, .04, (.012 + i * .0115, .075, -.03 + i * .012), 0xb08a3a, seg=6, bevel=0, d=1)
    grip(m, -.075, -.05, POLY); guard(m, -.045, .01, -.052, drop=.036)
    stock(m, 'skel', -.14, col=POLY, mat=FIXO)
    m.prism([(.21, -.05), (.21, .0), (.44, .0), (.44, -.034, .01), (.4, -.05, .01)], .056, col=W, mat=TINTA, bevel=.008, seg=2)
    m.cyl(.023, .2, (0, .33, .022), BLK, seg=10, bevel=.004)
    for i in range(4): m.box((.048, .022, .008), (0, .265 + i * .044, .03), 0x0a0b0c, bevel=0, d=1)
    m.cyl(.0125, .5, (0, .46, .016), DRK, seg=10, bevel=0); m.cyl(.009, .3, (0, .36, -.012), DRK, seg=8, bevel=0, d=1)
    m.box((.012, .02, .04), (0, .6, .04), DRK, bevel=.003); mz = muzzle(m, .71, .016, 'cone', .0125)
    m.prism(strip([(.02, .16), (.062, .168), (.062, .262), (.02, .27)], .012, r=.014), .012, (0, 0, .034), col=DRK, bevel=.003, seg=1, top=True)      # alça rebatida para o lado
    bipod(m, .46, -.02); top = rail(m, -.08, .12, .042); irons(name[2:], top + .034, (-.1, .042, 'peep'), (.6, .058, 'ears'))
    return meta(m, za=top + .034, mz=mz, bz=.016, top=top, ry=.0, uy=.33, uz=-.05, sx=.029, gr=[-.083, -.104], gl=[.33, -.05], hands='rifle')

def pistol(name, s=1., big=False, ext=False, xs=(0,)):
    m = Model(name); S = lambda pts: [(p[0] * s, p[1] * s) + tuple(p[2:]) for p in pts]
    for x in xs:
        if big:
            m.prism(S([(.0, .006), (.0, .046, .004), (.118, .042, .006), (.126, .03, .004), (.126, .006)]), .03 * s, col=W, mat=TINTA, bevel=.008, seg=2, x=x)
            m.prism(S([(-.074, .006), (-.074, .04, .005), (.0, .046, .002), (.0, .006)]), .031 * s, col=W, mat=TINTA, bevel=.004, seg=2, x=x)
        else: m.prism(S([(-.072, .006), (-.072, .04, .005), (.126, .04, .006), (.132, .03, .004), (.132, .006)]), .028 * s, col=W, mat=TINTA, bevel=.004, seg=2, x=x)
        for i in range(5): m.box((.0296 * s, .004, .024 * s), (x, (-.064 + i * .008) * s, .024 * s), 0x0c0d0e, bevel=0, d=1)
        m.box((.014 * s, .034 * s, .004), (x + .005 * s, .03 * s, .0395 * s), 0x0a0b0c, bevel=0, d=1); m.cyl(.0065 * s, .012, (x, .13 * s, .024 * s), DRK, seg=8, bevel=0)
        m.prism(S([(.128, .006), (.128, -.012, .004), (.072, -.016, .004), (.066, -.022, .003), (.004, -.024, .006), (-.03, -.128, .008), (-.092, -.118, .012), (-.062, -.05, .03), (-.08, -.016, .008), (-.072, .006)]), .029 * s, col=POLY, bevel=.007, seg=2, x=x)
        m.prism(strip(S([(.066, -.02), (.068, -.052), (.036, -.066), (.0, -.06)]), .005, r=.012), .012, col=POLY, bevel=.001, seg=1, x=x)
        m.prism(strip(S([(.036, -.02), (.03, -.036), (.036, -.05)]), .006), .006, col=DRK, bevel=.001, seg=1, d=1, x=x)
        m.box((.028 * s, .054 * s, .008), (x, -.062 * s, -.127 * s), DRK, bevel=.003, rot=(-9, 0, 0)); m.box((.003, .03, .005), (x - .0147 * s, .02, -.002), DRK, bevel=.001, d=1)
        if ext: m.prism(S([(-.036, -.12), (-.088, -.112), (-.112, -.2, .004), (-.06, -.21, .004)]), .024, col=MAGC, bevel=.003, seg=1, x=x)
    two = len(xs) > 1
    if not two: irons(name[2:], .058 * s, (-.058 * s, .039 * s, 'notch'), (.116 * s, .038 * s, 'post'))
    return meta(m, za=(.058 if not two else .085) * s, mz=.136 * s, bz=.024 * s, top=.043 * s, ry=-.01, uy=.09 * s, uz=-.014 * s, sx=.016, mb=[-.062 * s, -.13 * s], gr=[-.04 * s, -.075 * s], gl=[-.03 * s, -.085 * s], hands='dual' if two else 'pistol', dx=xs[-1] if two else 0)

def revolver(name):
    m = Model(name)
    m.prism([(-.04, .028), (.062, .032, .003), (.062, .018), (-.02, .016, .004), (-.03, -.02, .006), (.0, -.03), (.062, -.03), (.062, -.04, .003), (-.02, -.044, .006), (-.06, -.01, .01), (-.058, .02, .006)], .026, col=W, mat=TINTA, bevel=.004, seg=2)
    m.cyl(.0235, .052, (0, .02, -.006), W, TINTA, seg=12, bevel=.004)
    for i in range(6): a = math.radians(i * 60 + 30); m.cyl(.008, .04, (.0225 * math.cos(a), .016, -.006 + .0225 * math.sin(a)), 0x0c0d0e, seg=6, bevel=0, d=1)
    m.cyl(.0105, .16, (0, .14, .018), W, TINTA, seg=10, bevel=.002); m.cyl(.0075, .12, (0, .125, -.004), W, TINTA, seg=8, bevel=.003)
    m.box((.008, .15, .006), (0, .138, .03), W, TINTA, bevel=.002); irons(name[2:], .054, (-.03, .03, 'notch'), (.205, .032, 'post'))
    m.prism([(-.056, .02), (-.056, .04, .003), (-.074, .036, .003), (-.064, .02)], .008, col=DRK, bevel=.002, seg=1)
    m.prism([(-.058, .004, .008), (-.03, -.026, .008), (-.022, -.04, .006), (-.03, -.125, .014), (-.085, -.13, .016), (-.088, -.06, .03)], .03, col=WOOD, bevel=.011, seg=2)
    m.prism(strip([(.03, -.04), (.03, -.07), (-.005, -.078), (-.024, -.06)], .005, r=.012), .011, col=W, mat=TINTA, bevel=.001, seg=1)
    m.prism(strip([(.01, -.04), (.004, -.054), (.01, -.066)], .006), .006, col=DRK, bevel=.001, seg=1, d=1)
    return meta(m, za=.054, mz=.22, bz=.018, top=.034, ry=.0, uy=.1, uz=-.012, sx=.013, gr=[-.058, -.08], gl=[-.05, -.09], hands='pistol')

def blade(name, big):
    m = Model(name)
    if big:
        m.prism([(.03, -.014), (.36, -.03, .03), (.47, -.012, .02), (.5, .026, .004), (.03, .022)], .0045, col=0xc4c8cc, bevel=.0018, seg=1)
        m.prism([(.034, -.012), (.44, -.024, .02), (.47, -.008), (.034, -.004)], .0052, col=0xe4e7ea, bevel=.002, seg=1, d=1)
        m.prism([(-.125, -.02, .01), (.03, -.016, .004), (.03, .024, .004), (-.11, .026, .008), (-.14, .01, .01)], .026, col=WOODD, bevel=.009, seg=2)
        for y in (-.085, -.03): m.cyl(.0045, .028, (0, y, .004), STEEL, axis='x', seg=6, bevel=0, d=1)
        return meta(m, mz=.5, bz=0., top=.03, ry=0., gr=[-.055, .002], hands='one')
    m.prism([(.025, -.016), (.15, -.018, .01), (.215, .004, .004), (.16, .018, .02), (.025, .018)], .005, col=0xb9bdc2, bevel=.002, seg=1)
    m.prism([(.03, -.014), (.15, -.016, .01), (.205, .002), (.03, -.004)], .0058, col=0xdde0e3, bevel=.002, seg=1, d=1)
    m.box((.05, .012, .05), (0, .022, .002), DRK, bevel=.004)
    m.prism([(-.115, -.018, .01), (.016, -.016, .004), (.016, .02, .004), (-.105, .022, .008), (-.125, .004, .01)], .024, col=POLY, bevel=.009, seg=2)
    for i in range(4): m.torus(.0165, .0025, (0, -.09 + i * .026, .002), DRK, axis='y', seg=8, rseg=4, d=1)
    return meta(m, mz=.215, bz=0., top=.03, ry=0., gr=[-.05, .002], hands='one')

def launcher(name):
    m = Model(name)
    m.cyl(.034, .36, (0, .21, .012), W, TINTA, seg=14, bevel=.006, bseg=2); m.torus(.034, .005, (0, .385, .012), DRK, axis='y', seg=14, rseg=5)
    m.prism([(-.1, -.03, .008), (-.1, .03, .01), (.05, .044, .006), (.05, -.03, .006)], .05, col=W, mat=TINTA, bevel=.007, seg=2)
    m.prism([(.05, -.02), (.05, -.04, .006), (.2, -.036, .01), (.2, -.014)], .044, col=WOOD, bevel=.01, seg=2)
    stock(m, 'woodsg', -.1); guard(m, -.05, .03, -.032, drop=.036)
    irons(name[2:], .082, (.0, .044, 'peep'), (.36, .046, 'ears'))
    return meta(m, za=.082, mz=.4, bz=.012, top=.046, ry=.0, uy=.13, uz=-.04, gr=[-.1, -.085], gl=[.13, -.04], hands='rifle')

def rpg(name):
    m = Model(name); z = .03
    m.cyl(.03, .95, (0, .0, z), OLIVE, seg=12, bevel=.003); m.cyl(.03, .12, (0, -.535, z), OLIVE, r2=.03, seg=12, bevel=0); m.cyl(.058, .13, (0, -.53, z), OLIVE, r2=.03, seg=12, bevel=.003)
    m.cyl(.04, .3, (0, -.16, z), WOOD, seg=12, bevel=.008, bseg=2)
    for y in (-.29, -.03): m.torus(.04, .004, (0, y, z), DRK, axis='y', seg=12, rseg=4, d=1)
    grip(m, -.0, -.0, WOODD); grip(m, .2, .0, POLY); guard(m, .23, .29, -.002, drop=.036)
    m.box((.03, .1, .05), (-.05, .08, z + .05), DRK, bevel=.008, seg=2); m.cyl(.014, .03, (-.05, .14, z + .05), 0x35608a, seg=8, bevel=.002, d=1)
    m.cyl(.021, .1, (0, .52, z), 0x5d6a3c, seg=10, bevel=0); m.cyl(.021, .09, (0, .615, z), 0x56633a, r2=.05, seg=12, bevel=0); m.cyl(.05, .07, (0, .695, z), 0x56633a, seg=12, bevel=.004); m.cyl(.05, .2, (0, .83, z), 0x56633a, r2=.008, seg=12, bevel=0)
    irons(name[2:], .112, (.0, .058, 'peep'), (.4, .058, 'ears'))
    return meta(m, za=.112, mz=.93, bz=z, top=.07, ry=.0, gr=[.192, -.054], gl=[-.008, -.054], hands='rifle')

def besta(name):
    m = Model(name)
    m.prism([(-.1, -.03), (-.1, .016, .006), (.42, .016, .004), (.42, -.014, .006), (.1, -.03)], .036, col=W, mat=TINTA, bevel=.006, seg=2)
    stock(m, 'skel', -.1); grip(m, -.06, -.03, POLY); guard(m, -.03, .03, -.032, drop=.036)
    for sx in (-1, 1):
        m.prism(strip([(sx * .02, .43), (sx * .12, .425), (sx * .24, .37), (sx * .31, .27)], .016, r=.08, n=4), .022, (0, 0, .004), col=DRK, bevel=.004, seg=1, top=True)
        m.cyl(.014, .012, (sx * .31, .27, .004), STEEL, axis='z', seg=10, bevel=.002); m.tube([(sx * .31, .27, .012), (0, .09, .022)], .0018, 0xd8d8d0, seg=4)
    m.box((.06, .04, .03), (0, .43, .0), DRK, bevel=.006); m.torus(.035, .005, (0, .46, -.005), DRK, axis='x', seg=10, rseg=4, d=1)
    m.cyl(.004, .4, (0, .29, .022), 0xc9ccd0, seg=6, bevel=0); m.cyl(.007, .03, (0, .5, .022), 0x2a2c2f, r2=.001, seg=6, bevel=0)
    top = rail(m, -.06, .08, .016); irons(name[2:], top + .032, (-.045, top, 'peep'), (.41, .015, 'ears'))
    return meta(m, za=top + .032, mz=.52, bz=.022, top=top, ry=.0, uy=.2, uz=-.024, gr=[-.068, -.084], gl=[.2, -.024], hands='rifle')

def rotativa(name):
    m = Model(name)
    m.cyl(.062, .28, (0, -.04, 0), W, TINTA, seg=14, bevel=.01, bseg=2)
    for i in range(6): a = math.radians(i * 60); m.cyl(.0105, .62, (.034 * math.cos(a), .4, .034 * math.sin(a)), DRK, seg=8, bevel=0)
    for y in (.14, .4, .68): m.cyl(.052, .022, (0, y, 0), BLK, seg=14, bevel=.004)
    m.cyl(.02, .6, (0, .4, 0), BLK, seg=8, bevel=0, d=1)
    m.box((.13, .16, .15), (-.1, -.03, -.06), OLIVE, bevel=.012, seg=2); m.box((.06, .05, .02), (-.03, -.02, .03), 0xb08a3a, bevel=.004, d=1)
    m.prism(strip([(-.1, .06), (-.09, .12), (.06, .12), (.07, .06)], .018, r=.02), .022, col=DRK, bevel=.005, seg=1)
    grip(m, -.14, -.045, POLY); m.box((.03, .08, .04), (0, -.2, -.01), DRK, bevel=.008, seg=2)
    irons(name[2:], .155, (-.07, .127, 'peep'), (.04, .127, 'ears'))
    return meta(m, za=.155, mz=.72, bz=0., top=.125, ry=.0, gr=[-.148, -.1], gl=[.2, -.057], hands='rifle')

def guns():
    ar('g_rifle'); ar('g_burst', bar=.26, hg=.24, carry=True, classic=True); ar('g_dmr', bar=.36, hg=.32, mag='straight', stk='fixed')
    ak('g_ak'); ak('g_fal', fal=True); smg('g_smg'); vetor('g_vetor'); shotgun('g_shotgun'); auto12('g_auto12'); sniper('g_sniper'); pesada('g_pesada'); lmg('g_lmg')
    pistol('g_pistol'); pistol('g_mpistol', ext=True); pistol('g_deagle', s=1.22, big=True); pistol('g_duplas', xs=(-.07, .07)); revolver('g_revolver')
    blade('g_knife', False); blade('g_facao', True); launcher('g_launcher'); rpg('g_rpg'); besta('g_besta'); rotativa('g_rotativa')

# ------------------------------------------------------------------ acessórios (origem no ponto de encaixe)
def attach():
    # janela aberta: o vidro e o ponto são desenhados pelo jogo (gfx-armas.js), no centro da janela
    def win(m, w, h, y, zc, depth, t, r=.006, z0=None):
        a, b = w / 2 + t / 2, h / 2 + t / 2
        if CFG['low']:
            if t > .002:
                for sx in (-1, 1): m.box((.003, depth, h), (sx * a, y, zc), ANOD, bevel=0)
                m.box((w + .006, depth, .003), (0, y, zc + b), ANOD, bevel=0)
            return
        m.prism(strip([(0, zc - b), (a, zc - b), (a, zc + b), (-a, zc + b), (-a, zc - b), (0, zc - b)], t, r=r, n=4), depth, (0, y, 0), col=ANOD, bevel=min(.0008, t * .3), seg=1, rot=(0, 0, 90))
    m = Model('a_reddot'); m.box((.025, .052, .009), (0, 0, .0045), ANOD, bevel=.002); m.box((.03, .046, .009), (0, 0, .0125), ANOD, bevel=.003, seg=2)
    win(m, .029, .025, .008, .034, .024, .0021); m.box((.012, .012, .005), (0, -.012, .0185), ANOD, bevel=.0015, d=1); m.cyl(.0065, .008, (.0175, -.006, .0135), DRK, axis='x', seg=12, bevel=.0015, d=1); m.cyl(.0035, .03, (-.002, .016, .005), DRK, axis='x', seg=8, d=1); m.build(ao=.03)
    m = Model('a_holo'); m.box((.03, .085, .008), (0, 0, .004), ANOD, bevel=.002); m.box((.041, .088, .014), (0, -.002, .0135), POLY, bevel=.004, seg=2)
    win(m, .038, .030, .020, .040, .012, .0022, r=.007); win(m, .0432, .0345, .022, .0405, .026, .0016, r=.009)
    for sx in (-1, 1): m.cyl(.0042, .004, (sx * .009, -.047, .014), DRK, seg=10, bevel=.001, d=1); m.box((.0025, .03, .008), (sx * .0215, -.012, .0225), ANOD, bevel=.0008, d=1)
    m.cyl(.006, .046, (0, -.028, .0055), DRK, axis='x', seg=10, bevel=.0015, d=1); m.build(ao=.03)
    m = Model('a_acog'); m.box((.022, .07, .012), (0, 0, .006), ANOD, bevel=.002); m.box((.014, .05, .006), (0, 0, .0125), ANOD, bevel=.002)
    if CFG['low']: m.cyl(.02, .13, (0, .0, .036), ANOD, seg=12, bevel=0); m.cyl(.0245, .04, (0, .066, .036), ANOD, seg=12, bevel=0)
    else: m.lathe([(.0222, -.07), (.0222, -.046), (.0204, -.036), (.0204, .028), (.0248, .046), (.0248, .086), (.0232, .086), (.0226, .05), (.0192, .03), (.0192, -.036), (.0206, -.07)], (0, 0, .036), ANOD, seg=28); m.lathe([(.0204, -.0685), (.0189, -.036), (.0189, .03), (.0223, .05), (.0229, .085), (.0231, .085), (.0225, .05), (.0191, .03), (.0191, -.036), (.0206, -.0685)], (0, 0, .036), 0x0c0d0e, seg=28)
    m.box((.004, .06, .003), (0, .012, .0572), 0xd03a22, bevel=.0008); m.cyl(.007, .007, (.0236, .0, .036), DRK, axis='x', seg=12, bevel=.0015); m.cyl(.007, .006, (0, -.026, .0592), DRK, axis='z', seg=12, bevel=.0015, d=1); m.build(ao=.03)
    m = Model('a_scope4'); scope(m, 0, .036, .22, .015, zbase=0); m.build(ao=.03)
    m = Model('a_scope6'); scope(m, 0, .042, .32, .018, zbase=0); m.build(ao=.03)
    m = Model('a_sil'); m.cyl(.02, .2, (0, .1, 0), DRK, seg=12, bevel=.004)
    for i in range(3): m.torus(.02, .0022, (0, .03 + i * .012, 0), 0x0c0d0e, axis='y', seg=12, rseg=4, d=1)
    m.build(ao=.03)
    m = Model('a_comp'); m.box((.03, .07, .028), (0, .035, 0), DRK, bevel=.005)
    for i in range(3): m.box((.032, .008, .014), (0, .018 + i * .017, .004), 0x08090a, bevel=0, d=1)
    m.build(ao=.03)
    m = Model('a_longo'); m.cyl(.0095, .2, (0, .1, 0), DRK, seg=10, bevel=.002); m.cyl(.012, .03, (0, .19, 0), DRK, seg=10, bevel=.003); m.build(ao=.03)
    m = Model('a_vert'); m.box((.024, .04, .012), (0, 0, -.006), DRK, bevel=.003); m.cyl(.0165, .09, (0, 0, -.055), POLY, axis='z', seg=10, r2=.0145, bevel=.005, bseg=2)
    for i in range(3): m.torus(.0165, .0022, (0, 0, -.04 - i * .02), DRK, seg=10, rseg=4, d=1)
    m.build(ao=.03)
    m = Model('a_angle'); m.prism([(-.06, 0), (.05, 0), (.045, -.014, .006), (-.03, -.05, .012), (-.06, -.04, .01)], .03, col=POLY, bevel=.008, seg=2); m.build(ao=.03)
    m = Model('a_bipe'); bipod(m, 0, 0); m.build(ao=.03)
    m = Model('a_laser'); m.box((.022, .06, .026), (.011, 0, 0), DRK, bevel=.005); m.cyl(.006, .004, (.011, .031, .003), 0xff3020, seg=8, bevel=0); m.cyl(.008, .01, (.011, -.02, .015), BLK, axis='z', seg=8, bevel=.002, d=1); m.build(ao=.03)
    m = Model('a_ext'); m.box((.027, .062, .075), (0, 0, -.036), MAGC, bevel=.005); m.box((.03, .066, .008), (0, 0, -.074), DRK, bevel=.003); m.build(ao=.03)
    m = Model('a_tambor'); m.cyl(.068, .054, (0, 0, -.06), MAGC, axis='x', seg=16, bevel=.008, bseg=2); m.cyl(.03, .056, (0, 0, -.06), BLK, axis='x', seg=10, bevel=.004, d=1); m.build(ao=.03)
    m = Model('a_coronha'); m.box((.05, .05, .11), (0, -.02, -.04), 0x101112, bevel=.012, seg=2); m.build(ao=.03)

# ------------------------------------------------------------------ mãos com luva (origem no punho / no ponto de apoio)
def glove(c, n):         # couro mais claro na palma e nas pontas, tecido escuro no dorso
    return (hx(GLVP), LUVA) if math.sin(c.x * 90 + 1) * .3 + n.y * .4 + n.x * .5 < -.35 else (hx(GLV), LUVA)
def strap(m, a, b, r):   # tira de velcro no punho
    a, b = Vector(a), Vector(b); d = (b - a).normalized(); c = a.lerp(b, .5); e = d.to_track_quat('Z', 'Y').to_euler()
    m.torus(r, .0045, c, POLY, seg=18, rseg=5, rot=tuple(math.degrees(k) for k in e)); m.torus(r - .001, .0032, c + d * .012, GLV, seg=18, rseg=5, rot=tuple(math.degrees(k) for k in e))
def pads(m, pts, r=.0095, out=(1, 0, 0)):
    for p, q in pts:
        p, q = Vector(p), Vector(q); d = (q - p); o = Vector(out); o = (o - d.normalized() * o.dot(d.normalized())).normalized(); M = Matrix((d.normalized().cross(o), d.normalized(), o)).transposed().to_euler()
        m.box((r * 1.7, d.length * .72, .006), (p + q) / 2 + o * (r + .0015), POLY, bevel=.0026, seg=2, rot=tuple(math.degrees(k) for k in M))
def fist(name, yb, yf, w, lean, trig):
    """mão direita fechada num punho vertical; seção do punho: y de yb a yf, meia largura w; lean = inclinação"""
    m = Model(name); caps = []; pd = []; x = w + .012
    for i in range(0 if not trig else 1, 4):
        z = .028 - i * .0232; s = lean * z; r = .0126 - .0006 * i; e = -.004 * (i == 3)
        P = [(x + .003, yb + .012 + s, z + .004), (x + .002, yf + .002 + s + e, z), (x - .010, yf + .0125 + s + e, z - .001), (-x + .012, yf + .012 + s + e, z - .002), (-x + .001, yf - .004 + s, z - .002), (-x + .004, yf - .022 + s, z - .001)]
        caps.append([(p, r * (1 if k < 4 else .93)) for k, p in enumerate(P)]); pd.append((P[0], P[1]))
    if trig:              # indicador no gatilho
        P = [(x + .003, yb + .02, .032), (x + .002, yf + .012, .036), (x - .002, yf + .038, .037), (x - .016, yf + .056, .036)]
        caps.append([(p, .0122 - .0005 * k) for k, p in enumerate(P)]); pd.append((P[0], P[1]))
    caps.append([((.012, yb - .014, .012), .0165), ((-.014, yb - .012, .034), .0145), ((-x + .001, yb + .012, .043), .0128), ((-x, yb + .042, .041), .0112)])      # polegar
    for a, b, r in (((x - .002, yb + .006, .026), (x - .004, yb + .0, -.048), .0165), ((x - .012, yb - .012, .024), (x - .012, yb - .012, -.052), .0185), ((.004, yb - .016, .014), (.006, yb - .018, -.046), .0155)): caps.append([(a, r), (b, r)])
    caps.append([((x - .012, yb - .016, -.02), .027), ((x + .012, yb - .056, -.048), .0275), ((x + .022, yb - .078, -.062), .029)])
    m.organic(caps, glove, tris=1500); pads(m, pd)
    a, b = (x + .010, yb - .052, -.045), (x + .022, yb - .078, -.062); strap(m, a, b, .0295)
    return m, (x + .017, yb - .067, -.055)
def hands():
    if CFG['low']: return      # só existe em 1ª pessoa, sempre detalhada
    m, w = fist('h_r', -.05, .017, .017, .36, True)
    m.sleeve([w, (.085, -.19, -.1), (.19, -.46, -.24)], .038, .062, SLV, seed=1); m.build(ao=.03, k_ao=.5)
    m, w = fist('h_lv', -.0165, .0165, .0165, 0, False)      # punho vertical: espelhada pelo jogo; origem no meio do punho
    m.sleeve([w, (.09, -.16, -.1), (.24, -.42, -.24)], .038, .062, SLV, seed=4); m.build(ao=.03, k_ao=.5)
    m = Model('h_l'); caps = []; pd = []; R = .041; zc = .029      # mão de apoio por baixo do guarda-mão
    for i in range(4):
        y = -.034 + i * .0238; r = .0122 if i else .0113; k = R + (.002 if i in (1, 2) else 0); P = [(k * math.sin(math.radians(a)), y + .004 * n, zc - k * math.cos(math.radians(a))) for n, a in enumerate((8, 48, 84, 112, 134))]
        caps.append([(p, r * (1 - .03 * n)) for n, p in enumerate(P)]); pd.append((P[1], P[2]))
    caps.append([((-.022, -.036, -.016), .0165), ((-.041, -.008, .006), .0142), ((-.0435, .02, .024), .0125), ((-.040, .044, .034), .0112)])
    for a, b, r in (((-.016, -.034, -.022), (-.012, .032, -.021), .0165), ((.006, -.034, -.0245), (.006, .036, -.0245), .015), ((-.024, -.03, -.018), (-.024, .012, -.014), .015)): caps.append([(a, r), (b, r)])
    caps.append([((-.012, -.034, -.024), .025), ((-.028, -.076, -.046), .0265), ((-.04, -.1, -.06), .029)])
    m.organic(caps, glove, tris=1500); pads(m, pd, out=(1, 0, -.4)); strap(m, (-.026, -.072, -.044), (-.04, -.1, -.06), .0295)
    m.sleeve([(-.034, -.088, -.053), (-.1, -.2, -.125), (-.27, -.44, -.28)], .038, .062, SLV, seed=2); m.build(ao=.03, k_ao=.5)
    m = Model('h_l2'); caps = []; pd = []      # mão de apoio na pistola: envolve a direita pela esquerda
    for i in range(4):
        z = .014 - i * .0232; s = .36 * z; P = [(-.044, -.03 + s, z + .004), (-.046, .018 + s, z), (-.024, .0535 + s, z), (.014, .056 + s, z - .001), (.041, .038 + s, z - .002), (.045, .016 + s, z - .001)]
        caps.append([(p, .0123 - .0004 * n) for n, p in enumerate(P)]); pd.append((P[0], P[1]))
    caps.append([((-.04, -.036, .02), .0155), ((-.036, .0, .038), .0138), ((-.031, .034, .041), .012), ((-.028, .056, .041), .0108)])
    for a, b, r in (((-.043, -.034, .012), (-.044, -.044, -.05), .018), ((-.034, -.046, .006), (-.036, -.056, -.044), .016)): caps.append([(a, r), (b, r)])
    caps.append([((-.042, -.044, -.022), .026), ((-.056, -.078, -.044), .0268), ((-.068, -.1, -.058), .029)])
    m.organic(caps, glove, tris=1500); pads(m, pd, out=(-1, 0, 0)); strap(m, (-.054, -.076, -.042), (-.068, -.1, -.058), .0295)
    m.sleeve([(-.062, -.09, -.051), (-.12, -.2, -.105), (-.28, -.45, -.25)], .038, .062, SLV, seed=3); m.build(ao=.03, k_ao=.5)

# ------------------------------------------------------------------ objetos de cenário (metros; base no chão, frente em +Y)
def wheel(m, x, y, r=.33, w=.22, hub=0xa9aeb4):
    sx = 1 if x > 0 else -1
    m.cyl(r, w, (x, y, r), 0x17181a, axis='x', seg=16, bevel=.045, bseg=2)
    m.cyl(r * .62, .02, (x + sx * w * .46, y, r), hub, axis='x', seg=12, bevel=0); m.cyl(r * .2, .03, (x + sx * w * .5, y, r), 0x4a4e53, axis='x', seg=8, bevel=0, d=1)
    for i in range(5): a = math.radians(i * 72); m.cyl(r * .1, .022, (x + sx * w * .47, y + r * .38 * math.cos(a), r + r * .38 * math.sin(a)), 0x2a2c2f, axis='x', seg=6, bevel=0, d=1)
def car(name, kind='sedan'):
    m = Model(name); Wd = 1.74; wy = 1.3; wr = .34
    bot = [(1.8, .3)] + arc(wy, .3, .44, 0, 180, 8) + [(.8, .3), (-.8, .3)] + arc(-wy, .3, .44, 0, 180, 8) + [(-1.8, .3)]
    if kind == 'sedan': topl = [(-2.1, .46, .08), (-2.1, .84, .14), (-1.5, .99, .12), (-1.1, 1.03, .05), (.95, 1.03, .05), (1.8, .9, .22), (2.1, .72, .14), (2.1, .42, .08)]; cab = [(-1.16, 1.02), (-.74, 1.4), (.32, 1.42), (.94, 1.02)]; roof = [(-.8, 1.385), (-.72, 1.45, .03), (.3, 1.47, .03), (.4, 1.4)]
    else: topl = [(-2.1, .46, .08), (-2.1, 1.0, .08), (-2.0, 1.05, .05), (.95, 1.05, .05), (1.8, .92, .22), (2.1, .74, .14), (2.1, .42, .08)]; cab = [(-.5, 1.04), (-.42, 1.5), (.34, 1.52), (.94, 1.04)]; roof = [(-.5, 1.48), (-.44, 1.555, .03), (.32, 1.57, .03), (.42, 1.5)]
    m.prism(fillet(topl, .05) + bot, Wd, col=W, mat=TINTA, bevel=.07, seg=2)
    tp = lambda y, z: 1 - max(0, z - 1.02) * .36
    m.prism(cab, Wd - .05, col=0x1a2733, bevel=.03, seg=1, wfn=tp); m.prism(roof, Wd - .36, col=W, mat=TINTA, bevel=.045, seg=2)
    zt = cab[1][1]; xb = (Wd - .05) / 2 - .01; xt = xb * tp(0, zt)
    for sx in (-1, 1):
        for a, b in ((cab[3], cab[2]), (cab[0], cab[1])): m.tube([(sx * xb, a[0], a[1]), (sx * xt, b[0], b[1] + .01)], .04, W, TINTA, seg=6)
        m.tube([(sx * xb, (cab[1][0] + cab[2][0]) / 2 - .05, 1.02), (sx * xt, (cab[1][0] + cab[2][0]) / 2 - .05, zt)], .03, 0x17181a, seg=5)
        for y in (-wy, wy): wheel(m, sx * (Wd / 2 - .13), y, wr, .22); m.cyl(.42, .2, (sx * (Wd / 2 - .2), y, .32), 0x0e0f10, axis='x', seg=14, bevel=0, d=1)
        m.box((.012, 1.55, .012), (sx * (Wd / 2 + .001), 0, .98), 0x0e0f10, bevel=0, d=1)
        for y in ((.38, -.42) if kind == 'sedan' else (.38,)): m.box((.012, .012, .5), (sx * (Wd / 2 + .001), y, .72), 0x0e0f10, bevel=0, d=1); m.box((.02, .1, .025), (sx * (Wd / 2 + .008), y - .14, .9), 0x1c1d1f, bevel=.006, d=1)
        m.box((.07, .15, .1), (sx * (Wd / 2 + .06), .82, 1.08), W, TINTA, bevel=.028, seg=2)
        m.box((.36, .08, .14), (sx * .58, 2.06, .76), 0xf2eed8, bevel=.03, seg=2); m.box((.34, .08, .12), (sx * .6, -2.07, .82), 0xb01818, bevel=.03, seg=2)
    m.box((Wd - .04, .14, .2), (0, 2.05, .44), 0x1a1b1d, bevel=.05, seg=2); m.box((Wd - .04, .14, .2), (0, -2.05, .44), 0x1a1b1d, bevel=.05, seg=2)
    m.box((.66, .05, .16), (0, 2.105, .72), 0x0c0d0e, bevel=.02); m.box((.4, .03, .12), (0, -2.12, .6), 0xe6e6de, bevel=.01); m.box((.4, .03, .12), (0, 2.13, .46), 0xe6e6de, bevel=.01, d=1)
    for i in range(3): m.box((.62, .012, .012), (0, 2.135, .68 + i * .04), 0x6a6e73, bevel=0, d=1)
    if kind != 'sedan':     # caçamba aberta
        m.box((Wd - .16, 1.4, .04), (0, -1.3, .86), 0x1c1d1f, bevel=0); m.box((Wd - .1, .06, .2), (0, -.56, 1.15), W, TINTA, bevel=.02)
        for sx in (-1, 1): m.box((.07, 1.5, .22), (sx * (Wd / 2 - .04), -1.3, 1.14), W, TINTA, bevel=.025)
        m.box((Wd - .02, .07, .22), (0, -2.06, 1.14), W, TINTA, bevel=.025)
    return m.build(ao=.45, ground=True)
def corrug(m, L, Wd, H, z0, y0=0, col=W, mat=TINTA):
    n = int(L / (1.0 if CFG['low'] else .47)); pr = []
    for i in range(n):
        y = -L / 2 + .08 + i * (L - .16) / n; s = (L - .16) / n; pr += [(y, 0), (y + s * .28, .04), (y + s * .72, .04)]
    pr += [(L / 2 - .08, 0), (L / 2 - .08, -.04), (-L / 2 + .08, -.04)]
    for sx in (-1, 1):
        bm_pts = [(sx * (Wd / 2 - .05 + p[1]), p[0] + y0) for p in pr]
        m.prism(bm_pts, H - .22, (0, 0, z0 + H / 2), col=col, mat=mat, bevel=0, top=True)
    m.box((Wd - .12, L - .12, H - .08), (0, y0, z0 + H / 2), col, mat, bevel=0)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box((.12, .12, H), (sx * (Wd / 2 - .06), sy * (L / 2 - .06) + y0, z0 + H / 2), col, mat, bevel=0)
        for z in (.06, H - .06): m.box((.1, L - .2, .12), (sx * (Wd / 2 - .05), y0, z0 + z), col, mat, bevel=0)
    for sy in (-1, 1):
        for z in (.06, H - .06): m.box((Wd - .2, .1, .12), (0, sy * (L / 2 - .05) + y0, z0 + z), col, mat, bevel=0)
    for sx in (-1, 1):
        for sy in (-1, 1):
            for z in (.07, H - .07): m.box((.17, .19, .14), (sx * (Wd / 2 - .075), sy * (L / 2 - .085) + y0, z0 + z), 0x2a2c2f, bevel=0, d=1)
    yd = -L / 2 + y0
    for sx in (-1, 1):
        m.box((Wd / 2 - .15, .05, H - .3), (sx * (Wd / 4 - .035), yd - .005, z0 + H / 2), col, mat, bevel=0)
        for dx in (.3, .62): m.box((.03, .03, H - .26), (sx * (Wd / 2 - .12 - dx), yd - .045, z0 + H / 2), 0x9aa0a6, bevel=0)
        m.box((.2, .03, .05), (sx * .34, yd - .065, z0 + H * .42), 0x2a2c2f, bevel=.008, d=1)
    for i in range(int(L / 2)): m.box((Wd - .16, .05, .03), (0, y0 - L / 2 + 1.1 + i * 2, z0 + H - .03), col, mat, bevel=0, d=1)
def container(name, L): m = Model(name); corrug(m, L, 2.44, 2.6, 0); return m.build(ao=.3, ground=True)
def truck(name):
    m = Model(name); cy = -5.2      # cavalo com a frente em -Y; carga em p_trailerbox
    m.prism([(cy - 1.2, .55, .06), (cy - 1.2, 1.5, .1), (cy - 1.05, 2.5, .22), (cy + .1, 2.62, .2), (cy + 1.15, 2.6, .1), (cy + 1.15, .55, .05)], 2.4, col=W, mat=TINTA, bevel=.1, seg=2, wfn=lambda y, z: 1 - max(0, z - 1.5) * .05)
    m.box((2.06, .06, .78), (0, cy - 1.135, 2.0), 0x1a2733, bevel=.03, rot=(8.5, 0, 0)); m.box((.86, .05, .1), (0, cy - 1.19, 2.52), 0x101113, bevel=.02, d=1)
    for sx in (-1, 1):
        m.box((.05, .8, .62), (sx * 1.175, cy - .35, 2.0), 0x1a2733, bevel=.02); m.box((.1, .2, .36), (sx * 1.36, cy - 1.0, 2.1), 0x1a1b1d, bevel=.04); m.tube([(sx * 1.2, cy - .95, 2.2), (sx * 1.34, cy - 1.0, 2.2)], .018, 0x1a1b1d, seg=5, d=1)
        m.cyl(.075, 2.2, (sx * 1.06, cy + 1.3, 2.0), 0xb9bec4, axis='z', seg=10, bevel=.01); m.box((.44, .09, .22), (sx * .82, cy - 1.19, .98), 0xf2eed8, bevel=.035, seg=2)
        m.cyl(.3, 1.0, (sx * 1.0, cy + 2.0, .78), 0x9ba1a7, axis='y', seg=14, bevel=.045, bseg=2); m.box((.5, .5, .05), (sx * 1.0, cy + .3, .62), 0x1a1b1d, bevel=.012)
        m.box((.012, .012, 1.1), (sx * 1.201, cy + .1, 1.4), 0x0e0f10, bevel=0, d=1); m.box((.02, .14, .03), (sx * 1.21, cy - .05, 1.5), 0x1c1d1f, bevel=.008, d=1)
    m.box((1.5, .07, .95), (0, cy - 1.185, 1.2), 0x0e0f10, bevel=.03); m.box((2.46, .26, .32), (0, cy - 1.2, .58), 0x1a1b1d, bevel=.07, seg=2)
    for i in range(6): m.box((1.42, .02, .045), (0, cy - 1.228, .82 + i * .14), 0x9aa0a6, bevel=.008, d=1)
    m.box((1.0, 12.4, .22), (0, 0, .84), 0x1c1d20, bevel=.03); m.box((2.5, 10, .16), (0, 1.2, 1.12), 0x1c1d20, bevel=.03)
    for y in (5, 3.6, -4.6, -6):
        for sx in (-1, 1): wheel(m, sx * 1.05, y, .5, .36, 0xc4c8cc)
    for sx in (-1, 1): m.box((.42, 2.7, .05), (sx * 1.05, 4.3, 1.06), 0x101113, bevel=.02); m.box((.4, .04, .5), (sx * 1.05, 5.7, .8), 0x101113, bevel=.01, d=1)
    m.box((2.3, .06, .14), (0, 6.2, .7), 0xb01818, bevel=.02, d=1)
    return m.build(ao=.6, ground=True)
def trailerbox(name): m = Model(name); corrug(m, 9.8, 2.44, 2.6, 1.2, y0=1.2); return m.build(ao=.3)
def barrel(name, col=0xc8261c, band=0xf0c020, R=.41, H=1.15):
    m = Model(name); m.cyl(R, H, (0, 0, H / 2), col, axis='z', seg=14, bevel=.03, bseg=1)
    if band: m.cyl(R + .004, H * .22, (0, 0, H * .52), band, axis='z', seg=14, bevel=0)
    for z in (H * .32, H * .7): m.torus(R, .02, (0, 0, z), col, seg=14, rseg=4, d=1)
    m.cyl(R - .03, .012, (0, 0, H - .012), tuple(c * .8 for c in hx(col)), axis='z', seg=14, bevel=0)
    m.cyl(.055, .03, (R * .5, R * .25, H), 0x2a2c2f, axis='z', seg=8, bevel=0, d=1); m.cyl(.028, .03, (-R * .55, -R * .2, H), 0x2a2c2f, axis='z', seg=6, bevel=0, d=1)
    return m.build(ao=.2, ground=True)
def crate(name):
    m = Model(name); A, Cc, G = 0xb98a4e, 0xcfa066, 0x6e4a22                              # cubo de 1 m, base em z=0
    m.box((.94, .94, .94), (0, 0, .5), A, bevel=0)
    for o in (-.16, .16):                                                                  # frestas entre as tábuas
        for sy in (-1, 1): m.box((.014, .004, .84), (o, sy * .471, .5), G, bevel=0, d=1)
        for sx in (-1, 1): m.box((.004, .014, .84), (sx * .471, o, .5), G, bevel=0, d=1)
        m.box((.014, .84, .004), (o, 0, .971), G, bevel=0, d=1)
    for sx in (-1, 1):
        for sy in (-1, 1): m.box((.09, .09, 1.0), (sx * .455, sy * .455, .5), Cc, bevel=.012)
        for z in (.045, .955): m.box((.09, .82, .09), (sx * .455, 0, z), Cc, bevel=0); m.box((.82, .09, .09), (0, sx * .455, z), Cc, bevel=0)
    for sy in (-1, 1): m.box((1.14, .03, .085), (0, sy * .478, .5), Cc, bevel=0, rot=(0, -sy * 45, 0))
    for sx in (-1, 1): m.box((.03, 1.14, .085), (sx * .478, 0, .5), Cc, bevel=0, rot=(sx * 45, 0, 0))
    return m.build(ao=.12, ground=True)
def sandbag(name):
    m = Model(name)                                                                          # 0,62 x 0,32 x 0,2
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=2); bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=1 if CFG['low'] else 2, use_grid_fill=True)
    for v in bm.verts:
        x, y, z = v.co; r = Vector((x * math.sqrt(max(0, 1 - y * y / 2 - z * z / 2 + y * y * z * z / 3)), y * math.sqrt(max(0, 1 - z * z / 2 - x * x / 2 + z * z * x * x / 3)), z * math.sqrt(max(0, 1 - x * x / 2 - y * y / 2 + x * x * y * y / 3))))
        p = v.co.lerp(r, .6); sag = 1 - .16 * (1 - abs(p.x)) * (1 if p.z > 0 else 0); v.co = Vector((p.x * .31, p.y * .16, p.z * .1 * sag + .1))
    m._fin(bm, col=0xb9a878, mat=FIXO)
    for sx in (-1, 1): m.box((.02, .2, .012), (sx * .3, 0, .1), 0x8f7f55, bevel=.004, d=1)
    return m.build(ao=.1, ground=True)
def small():
    m = Model('p_pallet'); A = 0xb08a55
    for i in range(5): m.box((1.2, .14, .022), (0, -.43 + i * .215, .129), A, bevel=.004)
    for y in (-.43, 0, .43): m.box((1.2, .1, .022), (0, y, .011), 0x9a7646, bevel=.004)
    for x in (-.54, 0, .54):
        for y in (-.43, 0, .43): m.box((.1, .12, .096), (x, y, .07), 0x8a683c, bevel=.006)
    m.build(ao=.08, ground=True)
    m = Model('p_cone'); m.box((.36, .36, .03), (0, 0, .015), 0x1a1b1d, bevel=.012); m.cyl(.13, .56, (0, 0, .31), 0xf2681c, axis='z', seg=12, r2=.03, bevel=0); m.cyl(.1, .1, (0, 0, .33), 0xf4f4ee, axis='z', seg=12, r2=.079, bevel=0); m.build(ao=.1, ground=True)
    m = Model('p_jerry'); m.box((.18, .34, .4), (0, 0, .2), OLIVE, bevel=.03, seg=2); m.box((.03, .16, .03), (0, 0, .43), OLIVE, bevel=.01); m.cyl(.03, .04, (0, .12, .42), 0x1a1b1d, axis='z', seg=8)
    for sx in (-1, 1): m.box((.006, .2, .2), (sx * .09, 0, .2), 0x40502c, bevel=.002, rot=(45, 0, 0), d=1)
    m.build(ao=.1, ground=True)
    m = Model('p_bucket'); m.cyl(.13, .3, (0, 0, .15), 0x4a78b0, axis='z', seg=12, r2=.17, bevel=0); m.torus(.17, .012, (0, 0, .3), 0x4a78b0, seg=12, rseg=4); m.cyl(.155, .01, (0, 0, .29), 0x1d2a38, axis='z', seg=12, bevel=0); m.build(ao=.1, ground=True)
    m = Model('p_box'); m.box((.56, .42, .4), (0, 0, .2), 0xb58a55, bevel=.012); m.box((.565, .07, .003), (0, 0, .401), 0xd8c9a0, bevel=0); m.box((.07, .425, .2), (0, 0, .3), 0xd8c9a0, bevel=0, d=1); m.build(ao=.1, ground=True)
    m = Model('p_tire'); m.torus(.36, .15, (0, 0, .15), 0x2b2c2e, seg=16, rseg=8)
    for i in range(16): a = math.radians(i * 22.5); m.box((.05, .02, .012), (.5 * math.cos(a), .5 * math.sin(a), .15), 0x1c1d1f, bevel=0, rot=(0, 0, i * 22.5), d=1); m.build(ao=.12, ground=True)
    m = Model('p_tank'); R = 1.0                                                                # caixa d'água azul: raio 1, altura 1
    m.cyl(R * .86, .86, (0, 0, .43), 0x2a66b8, axis='z', seg=18, r2=R, bevel=.03)
    for i in range(3): m.torus(R * (.89 + i * .04), .02, (0, 0, .22 + i * .22), 0x2a66b8, seg=18, rseg=4, d=1)
    m.cyl(R * 1.02, .06, (0, 0, .88), 0x2459a3, axis='z', seg=18, bevel=.02); m.cyl(R * .98, .1, (0, 0, .95), 0x2459a3, axis='z', seg=18, r2=R * .5, bevel=0); m.cyl(R * .16, .05, (0, 0, 1.0), 0x1d4a8a, axis='z', seg=10, bevel=.01)
    m.build(ao=.3, ground=True)
    m = Model('p_ac'); m.box((.8, .3, .55), (0, 0, .275), 0xd9d9d2, bevel=.025, seg=2); m.cyl(.2, .02, (-.12, .15, .28), 0x2a2c2f, axis='y', seg=14, bevel=0)
    for i in range(5): m.box((.36, .012, .012), (-.12, .162, .14 + i * .07), 0x9a9a94, bevel=0, d=1)
    for i in range(6): m.box((.2, .01, .02), (.26, .152, .1 + i * .07), 0x8a8a84, bevel=0, d=1)
    for sx in (-1, 1): m.box((.04, .34, .04), (sx * .3, -.02, -.02), 0x6a6e73, bevel=.006)
    m.build(ao=.12)
    m = Model('p_bollard'); m.cyl(.14, .8, (0, 0, .4), 0xd8a51c, axis='z', seg=12, bevel=.04, bseg=2); m.cyl(.145, .1, (0, 0, .62), 0x1a1b1d, axis='z', seg=12, bevel=0); m.cyl(.2, .05, (0, 0, .025), 0x4a4e53, axis='z', seg=12, bevel=.01); m.build(ao=.12, ground=True)
def nature():
    for i, (sc, sd) in enumerate((((1, .8, .62), 3), ((1.1, .7, .45), 8), ((.75, .9, .8), 15))):
        m = Model('p_rock%d' % (i + 1)); m.ball(1, (0, 0, .3 * sc[2]), 0x7d7a72, scale=sc, sub=3, noise=.13, seed=sd, flat=-.3 * sc[2]); m.build(ao=.5, ground=True, k_ao=.5)
    m = Model('p_bush')
    import random; rn = random.Random(4)
    for i in range(7): a = i * .9; r = .35 + rn.random() * .25; m.ball(.42 + rn.random() * .2, (math.cos(a) * r, math.sin(a) * r, .35 + rn.random() * .3), (0x3d6b2c, 0x4a7a33, 0x356026)[i % 3], sub=2, noise=.14, seed=i, scale=(1, 1, .8))
    m.build(ao=.4, ground=True, k_ao=.7)
    m = Model('p_trunk')                                                                        # tronco de 1 m de raio-base 1: o jogo estica
    P = [(0, 0, 0), (.02, .01, .25), (-.02, .03, .5), (.03, -.02, .75), (0, 0, 1.0)]
    m.tube(P, 1, 0x5a4632, seg=10, r2=.62)
    for k in range(5): a = k * 1.256 + .3; m.tube([(math.cos(a) * 1.9, math.sin(a) * 1.9, -.01), (math.cos(a) * 1.1, math.sin(a) * 1.1, .03), (math.cos(a) * .7, math.sin(a) * .7, .1)], .16, 0x54402d, seg=6, r2=.5, d=1)
    m.build(ao=.6, ground=True, k_ao=.5)
    m = Model('p_log'); m.tube([(0, -.5, .36), (.02, 0, .37), (0, .5, .36)], .36, 0x5a4632, seg=10, r2=.33)
    for sy in (-1, 1): m.cyl(.3, .01, (0, sy * .5, .36 if sy < 0 else .36), 0xb89a6a, seg=10, bevel=0)
    m.tube([(.2, .15, .5), (.5, .22, .78)], .07, 0x54402d, seg=5, r2=.04, d=1); m.build(ao=.3, ground=True)
def horse():
    # cavalo: tronco, pescoço, cabeça, crina, rabo e sela numa peça (pelagem = Tinta); as pernas são peças à parte (o jogo anima)
    m = Model('p_horse'); DK = 0x1d1712
    m.ball(1, (0, 0, 1.3), W, TINTA, scale=(.33, .82, .36), sub=3); m.ball(1, (0, .58, 1.33), W, TINTA, scale=(.3, .36, .38), sub=2); m.ball(1, (0, -.6, 1.36), W, TINTA, scale=(.335, .42, .4), sub=2)
    m.tube([(0, .7, 1.42), (0, .92, 1.75), (0, 1.1, 2.02)], .24, W, TINTA, seg=10, r2=.14)
    m.tube([(0, 1.06, 2.03), (0, 1.28, 1.93), (0, 1.52, 1.74)], .15, W, TINTA, seg=10, r2=.08); m.ball(.085, (0, 1.53, 1.73), 0x2a2420, scale=(1, 1, .9), sub=2)
    for sx in (-1, 1):
        m.cyl(.045, .14, (sx * .075, 1.04, 2.2), W, TINTA, axis='z', seg=6, r2=.004, bevel=0, rot=(-12, sx * 10, 0)); m.ball(.022, (sx * .1, 1.2, 2.0), 0x0c0a08, sub=1)
        m.box((.05, .05, .36), (sx * .33, .05, 1.42), 0x3a2414, bevel=.01); m.box((.08, .12, .03), (sx * .34, .05, 1.23), 0x9a9ea3, bevel=.008, d=1)
    m.prism([(.66, 1.6), (1.06, 2.14), (1.13, 2.1), (1.0, 1.84), (.78, 1.52)], .06, col=DK, bevel=.02, seg=1, r=.03)
    m.tube([(0, -.96, 1.52), (0, -1.14, 1.25), (0, -1.12, .8)], .075, DK, seg=7, r2=.035)
    m.prism([(-.3, 1.62), (-.34, 1.74, .03), (-.2, 1.7, .03), (.2, 1.7, .03), (.3, 1.78, .03), (.32, 1.64)], .5, col=0x5a3418, bevel=.05, seg=2, r=.02)
    m.box((.62, .7, .03), (0, 0, 1.635), 0x7a2a22, bevel=.012)
    m.build(ao=.3, k_ao=.5)
    m = Model('p_horseleg')                                                               # origem no quadril; desce 1 m
    m.tube([(0, 0, .06), (0, .02, -.42), (0, -.01, -.88)], .1, W, TINTA, seg=8, r2=.05); m.ball(.07, (0, .02, -.44), W, TINTA, sub=1)
    m.cyl(.068, .12, (0, -.005, -.94), 0x1d1712, axis='z', seg=8, r2=.058, bevel=0)
    m.build(ao=.15, k_ao=.4)
def props():
    car('p_car'); car('p_pickup', 'pickup'); container('p_container', 6.1); truck('p_truck'); trailerbox('p_trailerbox')
    barrel('p_barrel'); barrel('p_drum', 0x2f5f8a, 0, .29, .9); crate('p_crate'); sandbag('p_sandbag'); small(); nature(); horse()

for low in (False, True):
    CFG['low'] = low; guns(); attach(); hands(); props()
for o in list(bpy.context.scene.collection.objects):       # sobras repetidas do p_tire (nome com .001): nunca foram usadas
    if '.' in o.name: bpy.data.objects.remove(o)
tot = {}
for o in bpy.context.scene.collection.objects: tot[o.name] = len(o.data.polygons)
print('TRIS ' + ' '.join('%s=%d' % kv for kv in sorted(tot.items())))
export(OUT); print('FIM', os.path.getsize(OUT))
