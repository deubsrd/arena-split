"""Arena Split v16 — os seis personagens comuns, em SDF. Proporções das juntas vêm do esqueleto que já estava no jogo."""
import numpy as np, math
from sdf import *
V = lambda *a: np.array(a, float)
def lerp(a, b, t): return a + (b - a) * t
def unit(v): return v / np.linalg.norm(v)

def cloth(pr, *names):
    for n in names: pr.part(n, cloth=1.)
def mao(pr, J, sd, part='luva', s=1., cuff=True):
    """mão com luva, semifechada em torno de uma barra de ~3,5 cm: serve para punho da arma, degrau e roldana. Devolve o encaixe."""
    sg = 1 if sd == 'Left' else -1; W = J[sd + 'Hand']; f = unit(W - J[sd + 'ForeArm']); n = V(-sg, 0, 0); n = unit(n - f * n.dot(f)); b = V(0, -1, 0); b = unit(b - f * b.dot(f) - n * b.dot(n))
    M = np.stack([f, n, b], 1); w = lambda x, y, z: W + M @ (V(x, y, z) * s); c = lambda a, b_, r1, r2=None: cone(w(*a), w(*b_), r1 * s, (r1 if r2 is None else r2) * s)
    pr.part(part, cloth=.12, noise=.0010, nf=240.)
    palm = U(.012, box(w(.05, -.002, .001), V(.040, .0135, .037) * s, .0125 * s, M), c((.0, 0, 0), (.03, 0, 0), .029, .026), c((.018, .010, .024), (.052, .014, .034), .017, .013))
    fs = []
    for i, z in enumerate((.029, .0095, -.0100, -.0285)):
        r = (.0108, .0112, .0106, .0094)[i]; k = (1., 1.04, 1.0, .86)[i]; dz = (.002, 0, -.001, -.003)[i]
        P = [(.084, -.003, z), (.084 + .036 * k, .010, z + dz), (.084 + .034 * k, .038, z + dz), (.084 + .004, .056, z + dz), (.072, .044, z + dz)]
        fs.append(U(.004, *[c(P[q], P[q + 1], r * (1 - .05 * q), r * (1 - .05 * (q + 1))) for q in range(4)]))
    th = U(.006, c((.026, .010, .032), (.056, .032, .045), .0150, .0128), c((.056, .032, .045), (.086, .052, .040), .0126, .0112), c((.086, .052, .040), (.104, .060, .026), .0112, .0098))
    e = U(.0055, palm, U(.0025, *fs), th)
    cf = I(.004, U(.004, c((-.050, 0, 0), (.012, 0, 0), .0385, .0325), O(0, tor(w(-.044, 0, 0), .0365 * s, .0045 * s, np.stack([n, b, f], 1)))), pl(-f, w(-.052, 0, 0)))
    pr.emit(part, U(.006, e, cf) if cuff else e, (w(.05, .015, 0), .115 * s))
    pr.emit('protetor', U(.004, *[box(w(.079 + (.004 if q in (1, 2) else 0), -.0165, z), V(.013, .0048, .0082) * s, .0035 * s, M) for q, z in enumerate((.029, .0095, -.010, -.0285))]), (w(.08, -.015, 0), .06 * s))
    pr.emit('protetor', I(.002, O(.0028 * s, c((-.03, 0, 0), (-.012, 0, 0), .0365, .0345)), I(0, pl(f, w(-.012, 0, 0)), pl(-f, w(-.032, 0, 0)))), (w(-.02, 0, 0), .05 * s))
    return dict(p=w(.080, .028, 0), b=b, n=n, f=f)

def cabeca(pr, hc, P):
    """cabeça com crânio, mandíbula, órbitas, pálpebras, nariz, boca e orelhas"""
    fem = P.get('fem', 0); h = lambda x, y, z: V(hc[0] + x, hc[1] + y, hc[2] + z); jaw = P.get('jaw', 1.); fat = P.get('fat', 0.); nose = P.get('nose', 1.); lip = P.get('lip', 1.); m = lambda e: U(.010, *e)
    pr.part('pele', noise=.00030, nf=520.)
    sk = U(.030, ell(h(0, .014, .048), (.074 - .002 * fem, .094, .080)), ell(h(0, -.030, -.024 + .004 * fem), (.0605 + fat - .005 * fem, .064, .086 - .005 * fem)))
    jw = m([cone(h(s * (.050 - .007 * fem) * jaw, .000, -.050 + .006 * fem), h(s * (.012 - .004 * fem), -.066 + .002 * fem, -.094 + .005 * fem), .021 + fat * .6 - .004 * fem, .020 + fat * .5 - .005 * fem) for s in (1, -1)] + [ell(h(0, -.074, -.096 + .005 * fem), (.021 * jaw - .005 * fem, .017 - .002 * fem, .017 - .002 * fem))])
    ck = m([ell(h(s * .043, -.060, -.012), (.024, .023, .020)) for s in (1, -1)]); br = U(.012, *[cone(h(s * .010, -.086, .030), h(s * .044, -.068, .028), .0125 - fem * .003, .010) for s in (1, -1)])
    hd = U(.022, sk, jw, ck); hd = U(.012, hd, br)
    hd = S(.014, hd, *[ell(h(s * .0325, -.098, .008), (.0205, .0165, .0125), rot(0, 0, -s * 14)) for s in (1, -1)])
    w = (1 - .16 * fem) * nose; ns = U(.007, cone(h(0, -.086, .020), h(0, -.1015 - .003 * nose, -.016), .0072 * w, .0088 * w), ell(h(0, -.1035 - .003 * nose, -.022), (.0112 * w, .0105, .0090)), *[ell(h(s * .0115 * w, -.0955, -.026), (.0078 * w, .0100, .0072)) for s in (1, -1)])
    ns = S(.002, ns, *[ell(h(s * .0062 * w, -.0995, -.0325), (.0032, .0050, .0028)) for s in (1, -1)]); hd = U(.009, hd, ns)
    ml = U(.007, ell(h(0, -.088, -.057), (.026, .012, .020))); lu = U(.004, *[ell(h(s * .008, -.0975, -.0515), (.0150, .0070, .0044 * lip), rot(0, s * 9, 0)) for s in (1, -1)]); ll = ell(h(0, -.0962, -.0618), (.0170, .0075, .0054 * lip))
    hd = U(.012, hd, ml); hd = U(.0045, hd, lu, ll); hd = S(.0025, hd, ell(h(0, -.107, -.0566), (.0225, .010, .0012)))
    ears = []
    for s in (1, -1):
        R = rot(0, s * 8, -s * 22); e = ell(h(s * .0765, .010, .002), (.0070, .0165 - .0015 * fem, .0285 - .003 * fem), R); e = S(.004, e, ell(h(s * .0835, .006, .006), (.0050, .0095, .0175 - .002 * fem), R)); ears.append(e)
    hd = U(.006, hd, *ears)
    # pálpebras: casca em volta do olho, aberta numa fresta
    op = P.get('open', 1.)
    for s in (1, -1):
        c = h(s * .0315, -.0775, .008); lid = S(.0012, ell(c, (.0152, .0152, .0146)), ell(c + V(0, -.012, -.0012), (.0170, .0140, (.0043 + .0007 * fem) * op), rot(0, -s * 5, 0))); hd = U(.0035, hd, lid)
    pr.emit('olho', U(0, *[sph(h(s * .0315, -.0775, .008), .0134) for s in (1, -1)]), (h(0, -.077, .008), .05))
    nk = P.get('neck', .054); j0 = P['J']['Neck']
    ng = U(.020, cone(V(0, .016, j0[2] - .03), h(0, .016, -.055), nk * 1.10, nk), *[cone(V(s * .022, -.030, j0[2] - .018), h(s * .052, .010, -.045), .012, .011) for s in (1, -1)])
    if not fem: ng = U(.010, ng, ell(h(0, -.036, -.128), (.010, .012, .012)))
    pr.let('cab', hd); pr.let('cabn', U(.028, pr.ref('cab'), ng)); pr.emit('pele', near(h(0, 0, -.03), .20, pr.ref('cabn')))
    return h

def corpo(pr, J, P):
    """tronco, braços, pernas e coturnos vestidos"""
    k = J['Hips'][2] / .98; cw, cd, ww, wd, hw = P['cw'], P['cd'], P['ww'], P['wd'], P['hw']; ar, lr = P['ar'], P['lr']; Z = lambda z: z * k
    cloth(pr, 'camisa', 'calca'); pr.part('bota', noise=.0012, nf=160., cloth=.18); pr.part('sola', noise=.001, nf=90.); pr.part('pele', noise=.00030, nf=520.)
    LS, RS = J['LeftArm'], J['RightArm']; sx = LS[0]; by = P.get('belly', 0.)
    tr = U(.055, ell(V(0, .004, Z(1.300)), (.158 * cw, .112 * cd, .190 * k)), ell(V(0, .008 - by * .5, Z(1.090)), (.144 * ww, .104 * wd, .165 * k)))
    tr = U(.045, tr, cone(LS + V(-.045, .006, -.022), RS + V(.045, .006, -.022), .056 * P.get('sh', 1.), sq=(0, 1, 0), s=.92), ell(V(0, .030, Z(1.40)), (.120 * cw, .062, .085)), *[cone(V(s * .030, .022, J['Neck'][2] + .012), V(s * (sx - .02), .010, Z(1.452)), .034, .046) for s in (1, -1)])
    if P.get('bust'): tr = U(.035, tr, *[ell(V(s * .066, -.078, Z(1.300)), (.058, .050, .056)) for s in (1, -1)])
    if by: tr = U(.06, tr, ell(V(0, -by * .62, Z(1.115)), (.175 * ww, .150 + by * .35, .150)))
    pr.let('tr', tr); pv = U(.05, ell(V(0, .010, Z(.955)), (.150 * hw, .112 * P.get('pd', 1.), .115)), *[ell(V(s * .066 * hw, .048, Z(.915)), (.074 * hw, .074, .080)) for s in (1, -1)])
    if by: pv = U(.05, pv, ell(V(0, -by * .4, Z(.985)), (.165 * hw, .145 + by * .1, .085)))
    pr.let('pv', pv)
    # camisa por cima do cós
    base = U(.02, tr, neg(neg(I(.012, O(.006, pv), plane((0, 0, -1), -Z(.965))))))
    colar = I(.004, shell(.0045, cone(V(0, .016, J['Neck'][2] - .01), V(0, .006, J['Neck'][2] + .060 + P.get('gola', 0.)), .068 * P.get('nk', 1.), .064 * P.get('nk', 1.))), plane((0, -.30, 1), J['Neck'][2] + .040 + P.get('gola', 0.)))
    pr.emit('camisa', U(.014, S(.01, base, cone(V(0, .012, J['Neck'][2] - .01), V(0, .004, J['Neck'][2] + .1), .058 * P.get('nk', 1.))), colar))
    sl = P['sleeve']; arms = []
    for sd in ('Left', 'Right'):
        S_, E_, W_ = J[sd + 'Arm'], J[sd + 'ForeArm'], J[sd + 'Hand']; u, f = unit(E_ - S_), unit(W_ - E_); sg = 1 if sd == 'Left' else -1
        full = U(.03, sph(S_ + V(-sg * .012, 0, -.016), .057 * ar), cone(S_, E_, .057 * ar, .046 * ar), cone(E_, W_, .0475 * ar, .036 * ar), cone(lerp(E_, W_, .12), lerp(E_, W_, .45), .049 * ar, .044 * ar))
        bare = U(.025, sph(S_, .052 * ar), cone(S_, E_, .046 * ar, .039 * ar), cone(lerp(S_, E_, .3) + V(0, -.012, 0), lerp(S_, E_, .7) + V(0, -.010, 0), .040 * ar, .036 * ar), cone(E_, W_, .038 * ar, .0265 * ar), cone(lerp(E_, W_, .1), lerp(E_, W_, .42), .041 * ar, .035 * ar))
        L1 = np.linalg.norm(E_ - S_); L2 = np.linalg.norm(W_ - E_); pr.let('br' + sd, full); mid = lerp(S_, W_, .5)
        if sl >= 1: e = I(.004, full, pl(f, W_ - f * .012))
        else:
            q = sl * (L1 + L2); cut, ax = (S_ + u * q, u) if q < L1 else (E_ + f * (q - L1), f); g = full
            ring = I(.003, O(.0065, full), I(0, pl(ax, cut), pl(-ax, cut - ax * .030)))          # barra dobrada da manga
            e = U(.003, I(.004, g, pl(ax, cut)), ring); pr.emit('pele', I(0, bare, pl(-ax, cut - ax * .02)), (mid, .36))
        pr.emit('camisa', e, (mid, .40)); pr.fold(E_, f + u, .085, .0105, 26., .9); pr.fold(S_ + u * .06, u, .085, .0080, 20., 1.); pr.fold(lerp(E_, W_, .75), f, .075, .0075, 30., .7); pr.fold(S_ - V(sg * .07, 0, .05), V(sg, 0, .8), .080, .0060, 16., 1.1)
        pr.seam('camisa', u, S_ + u * .012, bn=V(-sg, 0, 0), bd=-abs(S_[0]) + .035)
    boots = []
    for sd in ('Left', 'Right'):
        H, K, A, T_ = J[sd + 'UpLeg'], J[sd + 'Leg'], J[sd + 'Foot'], J[sd + 'ToeBase']; sg = 1 if sd == 'Left' else -1; s = unit(A - K); t = unit(K - H)
        leg = U(.03, cone(H + V(sg * .004, .008, -.01), K, .088 * lr, .063 * lr), cone(K, A + V(0, .0, .10), .062 * lr, .052 * lr), cone(lerp(K, A, .12) + V(0, .020, 0), lerp(K, A, .48) + V(0, .018, 0), .054 * lr, .046 * lr))
        zb = A[2] + .175 * k; blouse = tor(V(A[0], A[1] + .006, zb + .012), .046 * lr, .021 * lr, sy=1.05); pr.let('pe' + sd, leg)
        pr.emit('calca', I(.010, U(.03, leg, blouse), plane((0, 0, -1), -(zb - .012))), (lerp(H, A, .45), .58))
        pr.fold(K, t + s + V(sg * .25, .2, 0), .105, .0095, 17., 1.5); pr.fold(V(A[0], A[1], zb + .05), V(0, 0, 1), 0.075, .0070, 22., 1.1); pr.fold(H + V(-sg * .04, -.05, .0), V(-sg * .6, 0, 1), .11, .0090, 16., 1.); pr.fold(H + V(0, .09, -.06), V(0, .2, 1), .09, .0080, 17., 1.)
        pr.seam('calca', V(0, 1, 0), V(0, .006, 0), bn=V(-sg, 0, 0), bd=-abs(K[0]) - .01)
        # bolso cargo
        c = lerp(H, K, .60) + V(sg * .070 * lr, .012, 0); pr.emit('calca', U(.003, I(.010, O(.013, leg), box(c, V(.055, .066, .082), .012)), I(.006, O(.0175, leg), box(c + V(0, 0, .068), V(.055, .069, .024), .006))), (c, .13))
        # coturno: cano, pé, biqueira, sola com salto
        ft = U(.020, cone(V(A[0], A[1] + .032, .050), V(A[0] + sg * .004, A[1] - .085, .050), .040, .036), cone(V(A[0] + sg * .004, A[1] - .085, .046), V(A[0] + sg * .007, A[1] - .165, .038), .043, .033, sq=(0, 0, 1), s=.86), cone(V(A[0], A[1] + .022, .055), V(A[0], A[1] + .008, .13), .042, .046), cone(V(A[0], A[1] - .055, .072), V(A[0], A[1] - .006, .125), .030, .040))
        shaft = cone(V(A[0], A[1] + .006, .11), V(A[0], A[1] + .008, zb + .02), .0465, .052 * max(1, lr * .96)); b = I(.006, U(.02, ft, shaft), plane((0, 0, 1), zb + .012)); pr.let('bo' + sd, b)
        cc = V(A[0], A[1] - .05, .10); pr.emit('bota', I(.003, b, plane((0, 0, -1), -.022)), (cc, .22))
        tong = [cone(V(A[0] + x_ * q, y_ - .003, z_), V(A[0] - x_ * q, y1 - .003, z1), .0030) for q in (1, -1) for x_, y_, z_, y1, z1 in [(.019, A[1] - .072 + i * .0125 if i < 4 else A[1] - .0385, .098 + i * .019, A[1] - .066 + i * .0125 if i < 3 else A[1] - .0385, .108 + i * .019) for i in range(7)]]
        pr.emit('cadarco', U(0, *tong), (V(A[0], A[1] - .05, .155), .09))
        sole = I(.0025, O(.0055, U(.02, ft)), I(0, plane((0, 0, 1), .026), plane((0, 0, -1), -.002))); arch = box(V(A[0], A[1] - .030, .0), V(.09, .022, .008), .003); pr.emit('sola', S(.003, sole, arch), (V(A[0], A[1] - .06, .02), .16))
    pr.emit('calca', S(.004, pv, plane((0, 0, -1), -Z(1.0) - .0))); pr.seam('calca', V(1, 0, 0), V(0, 0, 0), bn=V(0, 1, 0), bd=.0)
    # cinto
    zc = Z(.988); pr.emit('cinto', I(.003, O(.0095, U(.05, pv, tr)), slab(zc - .022, zc + .022)), None)
    fy = frente(pr, U(.03, pv, tr), 0, zc); pr.emit('metal', box(V(0, fy - .014, zc), V(.026, .006, .020), .004), (V(0, fy, zc), .05))
    return k
_cache = {}
def frente(pr, e, x, z, sgn=-1):
    """y da superfície de e na vertical (x, z), pela frente (sgn -1) ou por trás (+1)"""
    q = Prog(); q.ops = list(pr.ops); q.reg = dict(pr.reg); q.parts = {'a': dict(id=0, cloth=0., noise=0., nf=1., molle=0., weave=0.)}; q.order = ['a']; q.ops = [o for o in q.ops]
    q.ops = [o if o[0] != EMIT else (OFF, _p0) for o in q.ops]; # neutraliza as peças: só interessa e
    ops = []
    for o in pr.ops:
        ops.append(o if o[0] != EMIT else (STORE, _pt(47)))
    q.ops = ops + e.ops + [(EMIT, _pt(0))]; q.done(); y = np.linspace(.42, 0, 420) * sgn; d, _ = q.ev(np.stack([np.full(420, x), y, np.full(420, z)], 1), 0); i = np.argmax(d < 0); return float(y[i])
from sdf import _p as _pp
_pt = lambda i: _pp(i); _p0 = _pp(0)

def colete(pr, J, P, k, pesado=0, frente_y=None):
    """colete porta-placas: placas, cummerbund, alças, fivelas e porta-carregadores"""
    pr.part('colete', cloth=.22, molle=.0016, noise=.0006, nf=200.); pr.part('bolsa', cloth=.35, noise=.0010, nf=120.); pr.part('carregador', noise=.0004, nf=300.)
    t = pr.ref('tr'); Z = lambda z: z * k; cw = P['cw']; hx = .134 * cw * (1.08 if pesado else 1); esp = .036 + .010 * pesado; e = []
    for sgn in (-1, 1):
        y0 = frente(pr, t, 0, Z(1.27), sgn); zc, hz = Z(1.278), .158 * k * (1.06 if pesado else 1); b = box(V(0, y0, zc), V(hx, .135, hz), .022)
        for s in (1, -1): b = I(.012, b, pl(V(s * .80, 0, 1), V(s * hx * .60, 0, zc + hz)))
        e.append(I(.014, O(esp, t), b))
    cb = I(.006, O(.020, t), slab(Z(1.128), Z(1.262)))
    st = U(0, *[I(.006, O(.022, t), I(.004, box(V(s * .083 * min(1.12, cw), 0, Z(1.45)), V(.027, .20, .13), .008), plane((0, 0, -1), -Z(1.36)))) for s in (1, -1)])
    pr.emit('colete', U(.004, cb, st, *e))
    fy = lambda x, z: frente(pr, U(0, O(esp, I(.014, t, plane((0, 1, 0), 0.))), O(.0, t)), x, z)
    n = 3; zc = Z(1.158)
    for i in range(n):
        x = (i - 1) * .079 * min(1.1, cw); y = fy(x, zc) - .013; R = rot(0, 0, x * 95); c = V(x, y, zc)
        pr.emit('carregador', box(c + V(0, -.003, .050), (.027, .0115, .050), .004, R @ rot(4, 0, 0)), (c + V(0, 0, .05), .075))
        pr.emit('bolsa', U(.004, box(c, (.0345, .0185, .062), .008, R), box(c + V(0, -.003, .040), (.036, .0195, .010), .005, R), box(c + R @ V(0, -.021, .012), (.010, .0035, .046), .002, R)), (c, .09))
    # bolsa de peito, rádio, granada, kit individual
    c = V(.012, fy(0, Z(1.345)) - .008, Z(1.345)); pr.emit('bolsa', U(.003, box(c, (.066, .015, .034), .008), box(c + V(0, -.004, .020), (.068, .0155, .016), .005)), (c, .10))
    c = V(-.092 * cw, fy(-.092 * cw, Z(1.31)) - .010, Z(1.315)); pr.emit('radio', U(.002, box(c, (.026, .017, .052), .006), cyl(c + V(-.012, 0, .05), c + V(-.012, .002, .072), .0065), cone(c + V(.012, 0, .05), c + V(.020, .012, .175), .0046, .0036)), (c + V(0, 0, .05), .16))
    for s, part in ((1, 'bolsa'), (-1, 'bolsa')):
        xs = lado(pr, t, s, 0.02, Z(1.17)); c = V(xs + s * .034, .012, Z(1.170)); pr.emit(part, U(.004, box(c, (.024, .046, .062), .012), box(c + V(s * .004, 0, .042), (.024, .048, .022), .008)), (c, .10))
def lado(pr, e, s, y, z):
    ops = [o if o[0] != EMIT else (STORE, _pt(47)) for o in pr.ops]; q = Prog(); q.reg = dict(pr.reg); q.parts = {'a': dict(id=0, cloth=0., noise=0., nf=1., molle=0., weave=0.)}; q.order = ['a']; q.ops = ops + e.ops + [(EMIT, _pt(0))]; q.done()
    x = np.linspace(.42, 0, 420) * s; d, _ = q.ev(np.stack([x, np.full(420, y), np.full(420, z)], 1), 0); return float(x[np.argmax(d < 0)])
def coldre(pr, J, k, lr, side='Right'):
    s = 1 if side == 'Left' else -1; H, K = J[side + 'UpLeg'], J[side + 'Leg']; c = lerp(H, K, .27) + V(s * (.092 * lr + .004), -.004, 0); leg = pr.ref('pe' + side)
    pr.part('plastico', noise=.0004, nf=300.); pr.emit('plastico', U(.004, box(c, (.0165, .036, .070), .008), box(c + V(0, -.004, -.055), (.014, .026, .035), .008), box(c + V(s * -.010, .0, .10), (.007, .026, .055), .005)), (c, .16))
    pr.emit('carregador', U(.004, box(c + V(0, .030, .066), (.0135, .0195, .046), .006, rot(-16, 0, 0)), box(c + V(0, -.002, .074), (.012, .034, .014), .004)), (c + V(0, .02, .07), .08))
    z = c[2] - .045; pr.emit('cinto', I(.002, O(.008, leg), slab(z - .015, z + .015)), (V(H[0], 0, z), .13))
def joelheira(pr, J, lr):
    for sd in ('Left', 'Right'):
        K = J[sd + 'Leg']; leg = pr.ref('pe' + sd); pr.part('plastico', noise=.0004, nf=300.)
        pr.emit('plastico', I(.006, O(.020, leg), ell(K + V(0, -.062 * lr, .002), (.052, .050, .072))), (K, .13)); pr.emit('cinto', I(.002, O(.0065, leg), U(0, slab(K[2] - .050, K[2] - .030), slab(K[2] + .034, K[2] + .054))), (K, .13))
def faixa(J, P):
    """braçadeira de equipe (malha à parte: recebe a cor do time)"""
    q = Prog(); cloth(q, 'EQUIPE'); ar = P['ar']
    for sd in ('Left', 'Right'):
        S_, E_ = J[sd + 'Arm'], J[sd + 'ForeArm']; u = unit(E_ - S_); a, b = S_ + u * .078, S_ + u * .128
        q.emit('EQUIPE', I(.003, O(.0065, cone(S_, E_, .0575 * ar, .0465 * ar)), I(0, pl(u, b), pl(-u, a))), (S_ + u * .1, .10)); q.fold(S_ + u * .06, u, .085, .0080, 20., 1.); q.fold(E_, u, .085, .0105, 26., .9)
    return q.done()

# ---------------------------------------------------------------- cabeças
def capacete(pr, h, s=1., alto=True):
    pr.part('capacete', noise=.0007, nf=260.); d = ell(h(0, .014, .044), V(.101, .121, .098) * s); cut = [pl(V(0, -.18, -1), h(0, -.10, .058)), pl(V(0, .45, -1), h(0, .10, -.022))]
    e = I(.006, d, pl(V(0, .0, -1), h(0, 0, -.030)), S(.02, plane((0, 0, 1), 99.), I(.02, pl(V(0, 1, .0), h(0, .052, 0)), pl(V(0, 0, 1), h(0, 0, .030 if alto else .004)))), pl(V(0, -.0, -1), h(0, 0, -.03)))
    e = I(.006, e, U(.03, pl(V(0, -1, 0), h(0, -.045, 0)), pl(V(0, 0, -1), h(0, 0, .050)))); pr.emit('capacete', e, (h(0, .01, .05), .15)); sh = I(.002, O(.0025, e), U(0, slab(h(0, 0, .0485)[2], h(0, 0, .0535)[2])))
    for sg in (1, -1):
        pr.emit('plastico', U(.003, box(h(sg * .0985 * s, .012, .052), (.0050, .052, .0095), .003), box(h(sg * .0965 * s, .070, .030), (.0050, .018, .014), .004)), (h(sg * .1, .02, .045), .09))
        pr.emit('cinto', I(.002, O(.0045, pr.ref('cab')), I(0, pl(V(0, 1, .62), h(0, .010, -.02)), pl(V(0, -1, -.62), h(0, -.006, -.02))), plane((0, 0, 1), h(0, 0, .035)[2]), plane((-sg, 0, 0), 0)), (h(0, 0, -.04), .14))
    pr.part('plastico', noise=.0004, nf=300.); pr.emit('plastico', U(.003, box(h(0, -.1075 * s, .083), (.0165, .0075, .020), .004), box(h(0, -.1140 * s, .088), (.010, .006, .010), .003)), (h(0, -.105, .083), .05)); pr.emit('EQUIPE_TRAS', box(h(0, .1235 * s, .062), (.020, .006, .013), .003), (h(0, .12, .06), .04))
def fones(pr, h, mic=True):
    for sg in (1, -1): pr.emit('plastico', U(.005, ell(h(sg * .090, .010, .002), (.0175, .030, .037)), ell(h(sg * .100, .010, .002), (.011, .020, .026))), (h(sg * .09, .01, 0), .06))
    if mic: pr.emit('plastico', U(.002, cone(h(.098, -.012, -.018), h(.070, -.088, -.056), .0036), cone(h(.070, -.088, -.056), h(.036, -.116, -.060), .0036), ell(h(.030, -.119, -.060), (.011, .0065, .0070))), (h(.07, -.06, -.04), .09))
def oculos(pr, h, z=.008, y=0., escuro=True, testa=False, largo=1.):
    pr.part('lente', noise=0.); pr.part('plastico', noise=.0004, nf=300.)
    if testa: # óculos balísticos com elástico
        c = h(0, y, z); e = ell(c, (.0830, .1060, .10)); b = box(h(0, y - .088, z), (.066, .05, .0205), .016); l = I(.004, e, b); pr.emit('plastico', I(.005, O(.007, e), box(h(0, y - .088, z), (.071, .05, .0245), .019)), (c, .16)); pr.emit('lente', I(.004, O(.0085, e), box(h(0, y - .088, z), (.061, .05, .0165), .013)), (c, .16)); return
    for s in (1, -1):
        c = h(s * .0335 * largo, y - .0995, z - .002); R = rot(0, 0, s * 13)
        if escuro: pr.emit('lente', I(.002, ell(c + V(0, .010, 0), (.0275 * largo, .0170, .0195), R), pl(R @ V(0, 1, 0), c + V(0, .008, 0))), (c, .04)); pr.emit('plastico', ell(c + V(0, .004, .013), (.027, .0065, .0036), R), (c, .04))
        else: pr.emit('plastico', tor(c, .0205, .0030, R @ rot(90, 0, 0), .84), (c, .04))
        pr.emit('plastico', cone(h(s * .062, y - .086, z + .006), h(s * .079, y + .004, z + .010), .0032), (h(s * .07, -.04, z), .07))
    pr.emit('plastico', cone(h(.012, y - .1035, z + .004), h(-.012, y - .1035, z + .004), .0032), (h(0, y - .1, z), .03))
def bone(pr, h, tras=False):
    pr.part('bone', cloth=.25, noise=.0006, nf=200.); s = 1 if tras else -1; d = I(.006, ell(h(0, .012, .046), (.087, .107, .096)), pl(V(0, -.10 * -s * -1, -1), h(0, s * .10, .030)))
    ab = I(.004, shell(.0028, ell(h(0, s * .100, -.045), (.112, .125, .085))), I(.01, box(h(0, s * .135, .035), (.068, .062, .05), .045), pl(V(0, -s, 0), h(0, s * .080, 0)))); pr.emit('bone', U(.006, d, ab, ell(h(0, .012, .142), (.007, .007, .005))), (h(0, s * .04, .05), .20))
def cabelo_base(pr, h, r=(.080, .100, .087), front=.052, amp=.004, nf=130., back=-.05):
    pr.part('cabelo', noise=amp, nf=nf); e = ell(h(0, .016, .048), r); face = U(.03, ell(h(0, -.085, -.01), (.068, .075, front + .012)), ell(h(0, -.03, -.07), (.075, .075, .055))); pr.emit('cabelo', I(.006, S(.012, e, face), pl(V(0, 0, -1), h(0, 0, back))), (h(0, .01, .04), .13))
def sobrancelha(pr, h, g=1., cor='sobr', fat=0.):
    pr.part(cor, noise=.0016, nf=700.); pr.emit(cor, U(.002, *[U(.002, cone(h(s * .015, -.0985, .0285), h(s * .034, -.0945, .0325), .0027 * g, .0027 * g), cone(h(s * .034, -.0945, .0325), h(s * (.050 - fat * .3), -.0815 - fat, .0275), .0027 * g, .0014)) for s in (1, -1)]), (h(0, -.09, .03), .07))

BASE = dict(fem=0, cw=1., cd=1., ww=1., wd=1., hw=1., ar=1., lr=1., sleeve=1., neck=.054, nk=1.)
def _ini(J, **kw):
    pr = Prog(); P = dict(BASE); P.update(kw); P['J'] = J; return pr, P
def _fim(pr, J, P): return dict(pr=pr.done(), eq=faixa(J, P), P=P, J=J)

def rainha(J):
    pr, P = _ini(J, fem=1, cw=.90, cd=.93, ww=.97, wd=.90, hw=1.0, ar=.84, lr=.93, sleeve=.50, neck=.046, nk=.88, bust=1, lip=1.45, nose=1.12, jaw=.90, sh=.90)
    k = corpo(pr, J, P); hc = V(0, -.005, 1.665 * k + .004); h = cabeca(pr, hc, P); G = {s[0]: mao(pr, J, s, s=.93) for s in ('Left', 'Right')}; colete(pr, J, P, k); coldre(pr, J, k, .93)
    cabelo_base(pr, h, (.079, .099, .086), amp=.006, nf=150.); b = [((0, .088, .098), .062), ((.040, .080, .118), .046), ((-.040, .080, .118), .046), ((0, .070, .146), .050), ((.030, .118, .088), .044), ((-.030, .118, .088), .044), ((0, .135, .112), .040)]
    pr.part('crespo', noise=.016, nf=95.); pr.emit('crespo', U(.018, *[sph(h(*c), r) for c, r in b]), (h(0, .09, .11), .13)); pr.emit('ouro', tor(h(0, .058, .083), .040, .0050, rot(-48, 0, 0)), (h(0, .058, .083), .06))
    oculos(pr, h, z=.072, y=.010, testa=True); pr.emit('cinto', I(.002, O(.0095, ell(h(0, .016, .048), (.079, .099, .086))), slab(h(0, 0, .060)[2], h(0, 0, .082)[2])), (h(0, 0, .07), .14))
    pr.emit('ouro', U(0, *[sph(h(s * .080, .004, -.034), .0052) for s in (1, -1)]), (h(0, 0, -.034), .10)); sobrancelha(pr, h, .85); return _fim(pr, J, P), G
def nordica(J):
    pr, P = _ini(J, fem=1, cw=.92, cd=.93, ww=.97, wd=.90, hw=.98, ar=.85, lr=.93, sleeve=1., neck=.046, nk=.88, bust=1, lip=1.05, nose=.92, jaw=.93, sh=.92)
    k = corpo(pr, J, P); hc = V(0, -.005, 1.665 * k + .004); h = cabeca(pr, hc, P); G = {s[0]: mao(pr, J, s, s=.95) for s in ('Left', 'Right')}; colete(pr, J, P, k); joelheira(pr, J, .93); coldre(pr, J, k, .93)
    cabelo_base(pr, h, (.079, .099, .086), amp=.004, nf=200., back=-.075); pts = [h(.030, .092, -.045), h(.050, .098, -.095), h(.068, .070, -.150), h(.092, .010, -.195), h(.100, -.070, -.235), h(.098, -.135, -.285), h(.094, -.160, -.345), h(.090, -.168, -.400)]
    tr = []
    for i in range(len(pts) - 1):
        for q in range(2): p = lerp(pts[i], pts[i + 1], q / 2); n = i * 2 + q; tr.append(ell(p + V(.009 if n % 2 else -.009, 0, 0), (.0185 - n * .0004, .0165 - n * .0004, .024), rot(0, 28 if n % 2 else -28, 0)))
    pr.part('tranca', noise=.003, nf=260.); pr.emit('tranca', U(.004, *tr), (lerp(pts[1], pts[5], .5), .24)); pr.emit('cinto', sph(pts[-1] + V(0, 0, -.004), .011), (pts[-1], .03)); pr.emit('tranca', cone(pts[-1], pts[-1] + V(0, 0, -.045), .011, .004), (pts[-1], .06))
    fones(pr, h); capacete(pr, h, 1.0); sobrancelha(pr, h, .8); return _fim(pr, J, P), G
def morena(J):
    pr, P = _ini(J, fem=1, cw=.92, cd=.93, ww=.97, wd=.90, hw=1.0, ar=.86, lr=.95, sleeve=.40, neck=.047, nk=.88, bust=1, lip=1.2, nose=1.0, jaw=.94, sh=.92)
    k = corpo(pr, J, P); hc = V(0, -.005, 1.665 * k + .004); h = cabeca(pr, hc, P); G = {s[0]: mao(pr, J, s, s=.94) for s in ('Left', 'Right')}; colete(pr, J, P, k); coldre(pr, J, k, .95)
    cabelo_base(pr, h, (.079, .099, .086), amp=.004, nf=200., back=-.04); pts = [(0, .102, .030), (0, .145, .012), (0, .158, -.050), (.004, .155, -.120), (.008, .150, -.190), (.004, .146, -.250)]; R = (.026, .034, .036, .034, .026, .008)
    pr.part('rabo', noise=.006, nf=150.); pr.emit('rabo', U(.012, *[cone(h(*a), h(*b), r1, r2) for a, b, r1, r2 in zip(pts, pts[1:], R, R[1:])]), (h(0, .14, -.1), .19)); pr.emit('cinto', tor(h(0, .112, .026), .024, .0055, rot(70, 0, 0)), (h(0, .112, .026), .04))
    bone(pr, h); oculos(pr, h, escuro=True); n = J['Neck'][2]; pr.part('lenco', cloth=1.6, noise=.004, nf=55.); pr.emit('lenco', U(.016, tor(V(0, .012, n + .030), .070, .023, rot(14, 0, 0), 1.05), tor(V(0, .004, n + .004), .080, .021, rot(18, 0, 0), 1.0), ell(V(0, -.088, n - .030), (.055, .022, .048))), (V(0, 0, n), .15)); pr.fold(V(0, 0, n + .01), V(.2, .3, 1), .12, .008, 30., 1.4)
    sobrancelha(pr, h, .85); return _fim(pr, J, P), G
def tanque(J):
    pr, P = _ini(J, cw=1.30, cd=1.20, ww=1.30, wd=1.16, hw=1.12, ar=1.32, lr=1.12, sleeve=.40, neck=.070, nk=1.18, jaw=1.12, nose=1.14, fat=.003, sh=1.22, pd=1.08)
    k = corpo(pr, J, P); hc = V(0, -.005, 1.665 * k + .002); h = cabeca(pr, hc, P); G = {s[0]: mao(pr, J, s, s=1.10) for s in ('Left', 'Right')}; colete(pr, J, P, k, pesado=1); coldre(pr, J, k, 1.12); joelheira(pr, J, 1.12)
    pr.part('barba', noise=.0065, nf=240.); face = pr.ref('cab'); b = I(.010, O(.0085, face), U(.02, pl(V(0, -.55, 1), h(0, -.07, -.062)), I(.01, pl(V(0, 0, 1), h(0, 0, -.034)), pl(V(0, 1, 0), h(0, -.080, 0)))), pl(V(0, 1, .25), h(0, .022, -.03)), plane((0, 0, -1), -h(0, 0, -.135)[2])); b = S(.004, b, ell(h(0, -.100, -.0565), (.024, .022, .0105))); pr.emit('barba', b, (h(0, -.04, -.07), .12))
    pr.part('raspado', noise=.0004, nf=700.); pr.emit('raspado', I(.004, O(.0016, ell(h(0, .014, .048), (.0742, .0942, .0802))), S(.02, plane((0, 0, 1), 99), ell(h(0, -.088, -.0), (.070, .080, .072))), pl(V(0, 0, -1), h(0, 0, -.030))), (h(0, .01, .04), .12))
    sobrancelha(pr, h, 1.3); return _fim(pr, J, P), G
def vareta(J):
    pr, P = _ini(J, cw=.88, cd=.86, ww=.88, wd=.84, hw=.86, ar=.84, lr=.84, sleeve=1., neck=.047, nk=.9, jaw=.90, nose=1.18, sh=.90)
    k = corpo(pr, J, P); hc = V(0, -.005, 1.665 * k + .0); h = cabeca(pr, hc, P); G = {s[0]: mao(pr, J, s, s=1.02) for s in ('Left', 'Right')}; colete(pr, J, P, k); coldre(pr, J, k, .84)
    cabelo_base(pr, h, (.078, .098, .085), amp=.003, nf=260., back=-.03); capacete(pr, h, 1.03, alto=False); oculos(pr, h, escuro=False); sobrancelha(pr, h, 1.)
    y = frente(pr, pr.ref('tr'), 0, 1.25 * k, 1) + .038; pr.part('mochila', cloth=.8, molle=.0014, noise=.001, nf=120.); c = V(0, y + .060, 1.250 * k); pr.emit('mochila', U(.008, box(c, (.128, .062, .180), .030), box(c + V(0, .052, -.055), (.088, .026, .080), .018), box(c + V(0, .010, .165), (.126, .060, .035), .024)), (c, .27)); pr.fold(c, V(0, .2, 1), .24, .006, 9., 1.)
    c2 = c + V(-.060, .030, .190); pr.emit('radio', U(.003, box(c2, (.052, .032, .060), .007), *[cyl(c2 + V(x, -.008, .055), c2 + V(x, -.008, .076), .0085) for x in (-.028, 0)]), (c2, .11)); pr.emit('plastico', U(.002, cone(c2 + V(.034, 0, .05), c2 + V(.046, .030, .560), .0052, .0040), sph(c2 + V(.034, 0, .066), .011)), (c2 + V(.04, .015, .3), .30)); return _fim(pr, J, P), G
def bigode(J):
    pr, P = _ini(J, cw=1.18, cd=1.18, ww=1.28, wd=1.30, hw=1.20, ar=1.14, lr=1.12, sleeve=.42, neck=.068, nk=1.16, jaw=1.10, nose=1.25, fat=.011, belly=.075, sh=1.06, pd=1.15)
    k = corpo(pr, J, P); hc = V(0, -.005, 1.665 * k + .006); h = cabeca(pr, hc, P); G = {s[0]: mao(pr, J, s, s=1.03) for s in ('Left', 'Right')}; colete(pr, J, P, k); coldre(pr, J, k, 1.12)
    cabelo_base(pr, h, (.079, .099, .085), amp=.004, nf=220., back=-.045); bone(pr, h, tras=True); pr.part('bigode', noise=.007, nf=300.); pr.emit('bigode', U(.006, *[U(.005, cone(h(s * .004, -.1115, -.0405), h(s * .026, -.1005, -.0465), .0092, .0072), cone(h(s * .026, -.1005, -.0465), h(s * .043, -.0855, -.0570), .0072, .0030)) for s in (1, -1)]), (h(0, -.1, -.045), .06)); sobrancelha(pr, h, 1.35, fat=.007)
    y = frente(pr, pr.ref('tr'), 0, 1.22 * k, 1) + .036; pr.part('mochila', cloth=.8, molle=0., noise=.001, nf=120.); c = V(0, y + .070, 1.215 * k); pr.emit('mochila', U(.008, box(c, (.150, .072, .185), .034), box(c + V(0, .062, -.045), (.108, .026, .090), .020), box(c + V(0, .012, .172), (.146, .066, .032), .026)), (c, .30)); pr.fold(c, V(0, .2, 1), .24, .006, 9., 1.)
    pr.emit('rolo', U(.004, cone(c + V(-.130, .02, .245), c + V(.130, .02, .245), .046), *[tor(c + V(x, .02, .245), .046, .006, rot(0, 90, 0)) for x in (-.075, .075)]), (c + V(0, .02, .245), .20)); c3 = c + V(0, .090, -.045); pr.emit('cruz', U(0, box(c3, (.013, .0025, .038), .001), box(c3, (.038, .0025, .013), .001)), (c3, .06)); return _fim(pr, J, P), G
def albuquerque(J):
    """só o corpo: a cabeça escaneada entra pronta (albuquerque.py). O pescoço sobe por dentro da borda do escaneamento, coberta pela gola"""
    pr, P = _ini(J, cw=1.02, ww=1.03, hw=.98, ar=1.0, lr=1.0, sleeve=1., nk=1.06, gola=.020, sh=1.02); k = corpo(pr, J, P); G = {s[0]: mao(pr, J, s) for s in ('Left', 'Right')}; colete(pr, J, P, k); coldre(pr, J, k, 1.); joelheira(pr, J, 1.)
    z = J['Neck'][2]; pr.emit('pele', U(.02, cone(V(.002, .010, z - .05), V(.002, .006, z + .085), .066, .0575, sq=(1, 0, 0), s=.94)), (V(0, 0, z + .02), .16)); return _fim(pr, J, P), G
TODOS = dict(rainha=rainha, nordica=nordica, morena=morena, tanque=tanque, vareta=vareta, bigode=bigode)
