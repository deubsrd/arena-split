"""Metais, solos, vegetacao, coberturas e materiais de equipamento."""
from base import *
from materiais1 import sai

def chapa():
    """chapa trapezoidal pintada, ondas verticais de 25 cm (conteiner e galpao)"""
    M = 2.; pm = S / M; g = np.random.default_rng(31); grande, medio = ruido(3, 4, 1), ruido(14, 6, 2, .6)
    amassa = torce(ruido(4, 3, 3), medio * 8, medio * 8); u = ((XX + .5 * ruido(4, 3, 4)) / S * 8) % 1; tri = np.abs(u - .5) * 2; prof = ss(.30, .62, tri)
    prof = borra(prof.astype(F), 5); parede = 4 * prof * (1 - prof); fundo = 1 - prof
    # lascas de tinta, mais nas arestas e em pontos batidos
    campo = torce(ruido(24, 6, 5, .6), medio * 10, ruido(30, 4, 6) * 8) + .30 * parede + .25 * ruido(120, 3, 7) + .35 * np.maximum(ruido(5, 4, 8), 0)
    lasca = ss(2.75, 2.95, campo); prim = ss(2.5, 2.75, campo) * (1 - lasca)
    ris = riscos(g, 160, (12, 220), (.5, 1.5), ang=0., desv=.5, curva=.1, alfa=(.2, 1), falha=.4, seed=2)
    perda = np.clip(.9968 + ruido(90, 3, 9, fy=3) * .0020, .98, .9994); esc = borra(escorre(lasca * ss(-.2, 1.2, ruido(40, 3, 10)), perda), 1.8)
    ferr = pinta(cor(112, 68, 44)) * (1 + .13 * ruido(60, 6, 11, .7) + .06 * ruido(300, 3, 12))[..., None]
    a = pinta(cor(186, 187, 184)) * (1 + .014 * grande + .018 * medio + .006 * ruido(400, 2, 13))[..., None]
    a = mix(a, cor(214, 214, 210), .25 * ss(.4, 2.4, ruido(6, 6, 14, .6))) # tinta calcinada
    poeira = ss(-.8, 2.2, ruido(110, 4, 15, .5, fy=4) + .8 * fundo + .5 * medio); a = mix(a, cor(134, 124, 108), .30 * poeira); a = mix(a, cor(140, 88, 58), .55 * esc)
    a = mix(a, cor(150, 146, 140), .55 * ris); a = mix(a, cor(142, 120, 104), .8 * prim); a = mix(a, ferr, lasca)
    h = .036 * prof + .0010 * amassa + .00007 * ruido(220, 3, 16) - .00035 * lasca + .0003 * lasca * ruido(120, 4, 17) - .00012 * ris
    return sai(a, h, .52 + .10 * poeira + .03 * medio + .30 * lasca + .15 * esc + .08 * ris, M, m=.25 * ris * (1 - lasca), sentido='ondas verticais', ao=1.)

def metal_pintado():
    M = 2.; g = np.random.default_rng(32); grande, medio = ruido(3, 4, 1), ruido(14, 6, 2, .6)
    campo = torce(ruido(26, 6, 5, .62), medio * 9, ruido(34, 4, 6) * 7) + .28 * ruido(130, 3, 7) + .42 * np.maximum(ruido(6, 4, 8), 0)
    lasca = ss(2.45, 2.60, campo); prim = ss(2.15, 2.42, campo) * (1 - lasca); ralo = ss(1.5, 2.3, campo)
    ris = riscos(g, 420, (8, 190), (.4, 1.3), curva=.08, alfa=(.15, 1), falha=.4, seed=2); fun = riscos(g, 34, (20, 130), (1.2, 2.4), curva=.05, alfa=(.5, 1), falha=.3, seed=3)
    perda = np.clip(.9955 + ruido(100, 3, 9, fy=3) * .0025, .975, .999); esc = borra(escorre(lasca * ss(-.3, 1, ruido(40, 3, 10)), perda), 1.6)
    ferr = pinta(cor(108, 66, 43)) * (1 + .14 * ruido(70, 6, 11, .7) + .07 * ruido(300, 3, 12))[..., None]; aco = pinta(cor(138, 137, 134)) * (1 + .05 * ruido(200, 3, 13))[..., None]; nu = ss(-.2, .5, ruido(20, 4, 14)) 
    a = pinta(cor(188, 189, 186)) * (1 + .014 * grande + .016 * medio)[..., None]; suj = ss(-.5, 2.4, ruido(8, 7, 15, .64)); a = mix(a, cor(132, 122, 107), .28 * suj); a = mix(a, cor(146, 104, 76), .40 * esc)
    a = mix(a, cor(160, 152, 142), .14 * ralo); a = mix(a, cor(214, 214, 211), .45 * ris); a = mix(a, cor(146, 116, 98), .85 * prim); a = mix(a, mix(ferr, aco, nu * .55), lasca); a = mix(a, aco, .85 * fun)
    casca = ruido(170, 2, 16) # casca de laranja da tinta
    h = .0009 * grande + .00004 * casca - .00045 * lasca - .00018 * prim + .00028 * lasca * ruido(120, 4, 17) - .00016 * ris - .0005 * fun
    met = np.clip(lasca * nu * .55 + .9 * fun, 0, 1); return sai(a, h, .46 + .10 * suj + .03 * medio + .34 * lasca + .14 * prim + .16 * esc + .10 * ris - .1 * fun, M, m=met, forca=1.4)

def aco():
    M = 1.; g = np.random.default_rng(33); lam = ruido(6, 4, 1, .5, fy=520); lam2 = ruido(3, 5, 2, .6, fy=120); medio = ruido(9, 6, 3, .62)
    ris = riscos(g, 900, (10, 240), (.35, 1.0), ang=0., desv=.10, curva=.02, alfa=(.1, 1), falha=.3, seed=2); solt = riscos(g, 260, (8, 120), (.4, 1.1), curva=.12, alfa=(.2, 1), falha=.35, seed=3)
    dedo = ss(.3, 2.0, torce(ruido(7, 5, 4, .55), medio * 14, medio * 14)); oxi = ss(2.3, 3.6, ruido(16, 7, 5, .74)); amb = ss(.4, 2.2, ruido(5, 5, 6))
    a = pinta(cor(158, 157, 154)) * (1 + .030 * lam + .022 * lam2 + .020 * medio)[..., None]; a = mix(a, cor(124, 119, 112), .30 * dedo); a = mix(a, cor(140, 132, 122), .3 * amb); a = mix(a, cor(190, 189, 186), .5 * np.maximum(ris, solt)); a = mix(a, cor(112, 78, 56), .60 * oxi)
    h = .000012 * lam + .00002 * lam2 - .00005 * np.maximum(ris, solt) + .0003 * ruido(3, 3, 7) + .00003 * oxi * ruido(150, 3, 8)
    return sai(a, h, .36 + .035 * lam + .03 * medio + .14 * dedo + .10 * np.maximum(ris, solt) + .34 * oxi, M, m=1 - .7 * oxi, forca=2.2, sentido='escovado na horizontal')

def ferrugem():
    M = 2.; g = np.random.default_rng(34); medio, fino, mf = ruido(14, 6, 1, .62), ruido(300, 3, 5), ruido(110, 5, 10, .72)
    c1 = torce(ruido(22, 7, 2, .74), medio * 18, ruido(12, 5, 3) * 18); c2 = torce(ruido(34, 6, 4, .74), c1 * 9, medio * 12); esco = ruido(90, 5, 12, .62, fy=6)
    a = mix(pinta(cor(114, 75, 53)), cor(88, 62, 49), ss(-.8, 1.8, c1)); a = mix(a, cor(141, 94, 62), .75 * ss(-.2, 2.3, c2 + .4 * esco)); a = mix(a, cor(160, 114, 78), .40 * ss(.9, 2.8, ruido(70, 5, 6, .74) + .4 * esco)); a = mix(a, cor(72, 56, 48), .55 * ss(.8, 2.6, -c2 + .5 * mf))
    pel = torce(ruido(28, 5, 7, .62), medio * 12, c1 * 6); casca_ = ss(1.7, 1.85, pel); f1, _, _, i = celulas(170, seed=8); pit = (1 - ss(.35, .95, f1 / (.12 + .42 * sorteio(i, 1) ** 2))) * (sorteio(i, 2) < .45)
    a = a * (1 + .06 * fino + .07 * mf)[..., None]; a = mix(a, a * .62, pit * .8); a = mix(a, cor(78, 57, 47), .55 * ss(1.45, 1.75, pel) * (1 - casca_))
    h = .00022 * c1 + .0002 * c2 + .0007 * casca_ + .00015 * fino + .0002 * mf - .0009 * pit; return sai(a, h, .88 - .05 * ss(0, 1.5, c1) + .02 * fino, M, m=.10 * ss(.5, 2., c1))

def _pedras(g, n, pm, r0, r1, exp=3., domo=.55, z=0., esp=.3):
    R = (r0 + (r1 - r0) * g.random(n) ** exp) * pm; return monta(n, x=g.random(n) * S, y=g.random(n) * S, ang=g.random(n) * 6.28, L=R, B=R * g.uniform(.6, 1, n), z=z + g.normal(0, esp, n) * R, incL=g.normal(0, .15, n) * R, incT=g.normal(0, .15, n) * R, domo=R * domo, forma=3, irreg=g.uniform(.15, .6, n))

def terra():
    M = 3.; pm = S / M; g = np.random.default_rng(35); grande, medio, fino = ruido(3, 5, 1), ruido(12, 7, 2, .62), ruido(260, 4, 3, .7)
    # torroes: ruido de cristas + celulas; pedras de verdade carimbadas
    tor = torce(ruido(40, 5, 4, .62), medio * 8, grande * 8); base = (.0045 * medio + .0022 * tor + .0008 * fino) * pm
    P = np.concatenate([_pedras(g, 30000, pm, .0015, .006, 2.), _pedras(g, 1500, pm, .005, .017, 3.)]); q0 = P[:, 0].astype(int) % S, P[:, 1].astype(int) % S; P[:, 5] += base[q0[1], q0[0]] - .15 * P[:, 3]; z, i, u, v = carimbos(P, 3)
    pe = ss(-.4, .5, z - base); G = np.random.default_rng(1); ton, q = G.normal(0, 1, len(P)).astype(F)[i], G.random(len(P)).astype(F)[i]
    a = pinta(cor(128, 98, 72)) * (1 + .055 * medio + .045 * tor + .05 * fino + .02 * grande)[..., None]; a = mix(a, cor(102, 77, 57), .5 * ss(-.2, 2., -medio)); a = mix(a, cor(154, 126, 97), .45 * ss(.2, 2.2, ruido(7, 6, 5, .6)))
    cp = pinta(cor(136, 116, 96)) * (1 + .12 * ton)[..., None]; cp = mix(cp, cor(158, 146, 130), .7 * (q > .85).astype(F)); a = mix(a, cp, pe * .85)
    pal = riscos(g, 330, (8, 34), (.6, 1.3), curva=.25, alfa=(.5, 1), falha=0, seed=5); a = mix(a, cor(168, 144, 104), .75 * pal); h = np.maximum(z, base) / pm + .0011 * pal; vao = np.clip((borra(h, 7) - h) * 260, 0, 1); a = mix(a, a * .62, vao)
    return sai(a, h, .95 - .04 * pe, M)

def lama():
    M = 3.5; pm = S / M; g = np.random.default_rng(36); medio, fino, mf = ruido(16, 6, 2, .6), ruido(200, 4, 3, .68), ruido(60, 5, 6, .66); o = torce(ruido(11, 6, 1, .56), medio * 24, ruido(9, 5, 4) * 24); cr = torce(ruido(30, 5, 5, .55, tipo=1), o * 12, medio * 12)
    h = .0045 * o + .0035 * medio + .0022 * cr + .0006 * fino + .0014 * mf; P = _pedras(g, 2600, pm, .003, .013, 3.); xi, yi = P[:, 0].astype(int) % S, P[:, 1].astype(int) % S; P[:, 5] += h[yi, xi] * pm - .3 * P[:, 3]; z, i, u, v = carimbos(P, 3); pe = ss(-.5, .5, z - h * pm); h = np.maximum(h, z / pm)
    niv = np.percentile(h, 15); agua = ss(.0012, -.0012, h - niv); molh = ss(.013, -.001, h - niv + .0012 * mf)
    a = pinta(cor(110, 89, 69)) * (1 + .04 * medio + .05 * fino + .05 * mf)[..., None]; a = mix(a, cor(130, 118, 104), .7 * pe); a = mix(a, cor(86, 68, 53) * (1 + .05 * mf)[..., None], .72 * molh); a = mix(a, cor(80, 65, 52), .7 * agua); a = mix(a, cor(134, 112, 90), .35 * ss(.4, 2.2, o) * (1 - molh))
    h2 = np.where(h < niv, niv + (h - niv) * .04, h); return sai(a, borra(h2.astype(F), 1), .80 - .36 * molh - .33 * agua + .03 * medio, M, forca=.85)

def areia():
    M = 3.; g = np.random.default_rng(37); grande, medio = ruido(3, 4, 1), ruido(12, 6, 2, .56); fase = YY / S * 34 + (ruido(4, 4, 3, .5) * .62 + ruido(9, 4, 4, .5) * .26); w = fase % 1.; onda = np.where(w < .68, ss(0, .68, w), 1 - ss(.68, 1, w)).astype(F); amp = np.clip(.62 + .34 * ruido(5, 4, 5), .08, 1.2); onda = borra(onda, 4) * amp
    grao, g2 = ruido(620, 1, 6), ruido(300, 3, 7, .7); a = pinta(cor(194, 170, 132)) * (1 + .020 * grande + .025 * medio + .045 * grao + .025 * g2)[..., None]; a = mix(a, cor(170, 143, 106), .38 * (1 - onda)); a = mix(a, cor(208, 188, 154), .30 * ss(.4, 1, onda))
    esc = ss(2.3, 2.9, ruido(420, 1, 8)); a = mix(a, cor(110, 90, 70), .55 * esc); P = _pedras(g, 260, S / M, .002, .009, 3.); z, i, u, v = carimbos(P, 3); pe = (i >= 0).astype(F); pe = borra(pe, .8); a = mix(a, cor(160, 142, 118), .8 * pe)
    h = .0050 * onda + .0030 * medio + .004 * grande + .00022 * grao + .00015 * g2 + np.where(i >= 0, np.maximum(z, 0) / (S / M), 0) * .8; return sai(a, h, .93 - .05 * pe, M)

def grama():
    M = 2.; pm = S / M; g = np.random.default_rng(38); medio = ruido(9, 5, 1, .55); ralo = ruido(6, 6, 2, .6); n = 62000
    x, y = g.random(n) * S, g.random(n) * S; xi, yi = x.astype(int), y.astype(int); d = ralo[yi, xi]; viv = g.random(n) < np.clip(.95 - .30 * np.maximum(-d - .7, 0), .15, 1); x, y, d = x[viv], y[viv], d[viv]; n = len(x)
    ten = ruido(8, 4, 3)[y.astype(int), x.astype(int)] * 1.1; L = g.uniform(.018, .052, n) * pm * (1 + .12 * d); B = g.uniform(.0014, .0032, n) * pm
    alt = g.random(n) ** .8; P = monta(n, x=x, y=y, ang=ten + g.normal(0, 1.5, n), L=L, B=B, z=alt * 20, incL=g.uniform(-3, 9, n), incT=g.normal(0, 1.2, n), curva=g.normal(0, .28, n), domo=-.8, forma=1); 
    z, i, u, v = carimbos(P, 3, z0=-8); solo = i < 0; G = np.random.default_rng(1); ton, q = G.normal(0, 1, n).astype(F)[i], G.random(n).astype(F)[i]; seco = (G.random(n) < .16 + .10 * np.clip(-d, -1, 2)).astype(F)[i]
    a = mix(pinta(cor(88, 104, 52)), cor(112, 124, 66), q); a = a * (1 + .11 * ton + .05 * medio)[..., None]; a = mix(a, cor(164, 148, 98) * (1 + .1 * ton)[..., None], .85 * seco); a = a * (.60 + .40 * ss(0, 20, z))[..., None]; a = mix(a, a * 1.16, ss(.0, .8, u) * .6); a = mix(a, a * .84, np.exp(-(v / .22) ** 2) * .7)
    ts = pinta(cor(92, 74, 54)) * (1 + .12 * ruido(120, 4, 5, .7))[..., None]; a = np.where(solo[..., None], ts, a); h = np.where(solo, -4 + ruido(60, 4, 6), z) * .0011
    return sai(a, h, .78 + .10 * seco + .12 * solo, M, forca=.55, ao=.9)

def casca():
    M = 1.; medio = ruido(8, 6, 1, .6); wx, wy = ruido(7, 5, 2, .55) * 26 + ruido(40, 4, 9) * 5, ruido(5, 5, 3, .55) * 60; f1, f2, bo, i = celulas(17, 5, .95, 4, wx, wy); f3, f4, b2, j = celulas(46, 16, .95, 5, wx * .8, wy * .5)
    pl = ss(.0, .34, bo); p2 = ss(.0, .30, b2); fib = torce(ruido(90, 5, 6, .66, fy=7), wx * .9, wy * .4); fino = torce(ruido(170, 4, 7, .72, fy=60), wx, wy * .3); q = sorteio(i, 1); cam = torce(ruido(10, 5, 8, .6, fy=26), wx, wy * .3)
    alt = pl * (.62 + .30 * q) + .20 * p2 * pl + .05 * fib + .05 * cam; a = pinta(cor(118, 98, 78)) * (1 + .07 * fib + .06 * fino + .16 * (q - .5) + .05 * medio)[..., None]; a = mix(a, cor(148, 132, 112), .55 * ss(.75, 1.15, alt)); a = mix(a, cor(58, 44, 34), .90 * (1 - ss(.05, .62, alt))); a = mix(a, cor(92, 70, 52), .45 * (1 - p2) * pl)
    liq = ss(1.2, 2.2, torce(ruido(11, 6, 10, .62), fib * 5, medio * 8)) * pl; a = mix(a, cor(140, 146, 120), .45 * liq); return sai(a, .016 * alt + .0006 * fino, .93 - .04 * liq, M, sentido='fibra na vertical')

def folha():
    M = 1.; pm = S / M; g = np.random.default_rng(40); n = 5200; L = g.uniform(.020, .046, n) * pm; alt = g.random(n)
    P = monta(n, x=g.random(n) * S, y=g.random(n) * S, ang=g.random(n) * 6.28, L=L, B=L * g.uniform(.30, .46, n), z=alt * 46, incL=g.normal(-2, 6, n), incT=g.normal(0, 5, n), curva=g.normal(0, .16, n), domo=3.5, forma=2, irreg=g.uniform(.1, .6, n)); z, i, u, v = carimbos(P, 3, z0=-10)
    G = np.random.default_rng(1); ton, q = G.normal(0, 1, n).astype(F)[i], G.random(n).astype(F)[i]; sec = (G.random(n) < .045).astype(F)[i]; a = mix(pinta(cor(64, 88, 44)), cor(104, 122, 62), q) * (1 + .09 * ton)[..., None]; a = mix(a, cor(146, 120, 72), .8 * sec)
    LL = P[:, 3][i]; nerv = np.exp(-(v / .055) ** 2); lat = np.exp(-(((u * 7 - np.abs(v) * 1.5) % 1 - .5) / .11) ** 2) * (np.abs(v) > .05) * ss(1, .6, np.abs(v)); man = ruido(90, 4, 2, .65)
    a = a * (1 + .05 * man)[..., None]; a = mix(a, cor(142, 154, 98), .50 * nerv); a = mix(a, a * 1.20, .5 * lat); a = a * (.44 + .56 * ss(0, 44, z))[..., None]; so = i < 0; a = np.where(so[..., None], cor(38, 46, 28), a)
    furo = ss(2.2, 2.5, ruido(60, 3, 7)); a = mix(a, cor(96, 84, 50), .5 * furo); h = (np.where(so, -6, z) - 1.0 * nerv + .35 * lat) * .00085; return sai(a, h, .52 + .05 * man + .25 * sec + .3 * so, M, forca=.75, ao=1.)

def telha():
    """telha de barro capa e canal: 10 colunas por 6 fiadas"""
    M = 2.; nx, ny = 10, 6; w, hh = S / nx, S / ny; medio, fino = ruido(14, 6, 1, .6), ruido(280, 3, 2, .7); g = np.random.default_rng(42); tx = XX + ruido(8, 3, 3) * 2.2; c = np.floor(tx / w).astype(int) % nx; de = (g.random(nx * 2) - .5)
    fx = (tx / w) % 1 - .5; capa = np.abs(fx) < .29; k = np.where(capa, c, (np.floor(tx / w + .5).astype(int) % nx) + nx); ty = YY + de[k].astype(F) * hh * .22 + ruido(40, 4, 4) * 1.6 + np.where(capa, 0, hh * .5); l = np.floor(ty / hh).astype(int) % ny; fy = (ty / hh) % 1
    i = l * 2 * nx + k; q, q2 = sorteio(i, 1, 200), sorteio(i, 2, 200); r = fx / .29; hc = .052 * np.sqrt(np.clip(1 - (r * .93) ** 2, 0, 1)); fu = np.where(fx > 0, 1 - fx, -fx) ; fu = np.minimum(np.abs(fx - .5), np.abs(fx + .5)) / .5; hv = .030 * fu ** 2
    sobe = fy * .016 * (.8 + .4 * q2); h = np.where(capa, hc + .020 + sobe, hv + sobe) + .0009 * medio + .00030 * fino + (q - .5) * .003
    pal = np.stack([cor(156, 99, 74), cor(164, 108, 81), cor(146, 91, 69), cor(168, 117, 90), cor(138, 87, 68)]); a = pal[(q * 4.999).astype(int)] * (1 + .05 * medio + .05 * fino)[..., None]
    mof = ss(.3, 2.0, ruido(9, 7, 5, .66) + .7 * (~capa)); a = mix(a, cor(70, 60, 53), .50 * mof); liq = ss(1.5, 2.2, ruido(34, 5, 6, .62)); a = mix(a, cor(158, 158, 136), .50 * liq); a = mix(a, cor(196, 160, 134), .28 * ss(1, 2.5, ruido(12, 5, 7)))
    bo = ss(.955, .985, fy); a = mix(a, a * .72, bo * .7); a = mix(a, cor(54, 42, 36), .55 * ss(.035, .0, fy)); sep = np.exp(-((np.abs(fx) - .29) / .022) ** 2); a = mix(a, cor(54, 42, 36), .6 * sep); return sai(a, borra(h.astype(F), 1.2), .88 + .04 * mof - .04 * medio * .5, M, sentido='agua desce para baixo da imagem', ao=1.)

def tecido():
    """ripstop de algodao; claro e neutro para receber a cor da farda"""
    M = .4; nt = 176; dx, dy = ruido(20, 4, 1) * 1.7, ruido(20, 4, 2) * 1.7; X, Y = (XX + dx) / S * nt, (YY + dy) / S * nt; ix, iy = np.floor(X).astype(int) % nt, np.floor(Y).astype(int) % nt; fx, fy = X % 1 - .5, Y % 1 - .5; g = np.random.default_rng(43)
    sarja = (ix + iy) % 4 < 2; ex, ey = g.normal(0, 1, nt).astype(F), g.normal(0, 1, nt).astype(F); gros = ((ix % 22) < 2) & 1, ((iy % 22) < 2) & 1
    ur = np.where(gros[0] == 1, True, np.where(gros[1] == 1, False, sarja)); per = np.where(ur, fx, fy); alt = np.sqrt(np.clip(1 - (per * 1.85) ** 2, 0, 1)); fibx = ruido(700, 2, 3, fy=90); fiby = ruido(90, 2, 4, fy=700); fib = np.where(ur, fibx, fiby); ton = np.where(ur, ex[ix], ey[iy]); medio = ruido(7, 6, 5, .55)
    a = pinta(cor(184, 182, 176)) * (1 + .035 * ton + .05 * fib + .025 * medio)[..., None]; a = a * (.70 + .30 * alt)[..., None]; a = a * np.where(gros[0] | gros[1], 1.05, 1.)[..., None]; a = mix(a, cor(168, 163, 153), .20 * ss(.2, 2.4, ruido(6, 6, 6, .6))); a = mix(a, cor(200, 198, 192), .25 * ss(1.1, 2.4, ruido(12, 6, 7, .62)))
    rug = ruido(3, 3, 8, .4); h = .00042 * alt + .00004 * fib + .0007 * rug + .00022 * (gros[0] | gros[1]); return sai(a, h, .93 - .02 * alt, M, forca=.8, ao=.8)

def borracha():
    M = .5; g = np.random.default_rng(44); medio, fino, gr = ruido(8, 6, 1, .6), ruido(200, 3, 2, .7), ruido(90, 3, 3); a = pinta(cor(58, 57, 55)) * (1 + .05 * medio + .06 * fino)[..., None]; po = ss(-1.6, 2.8, ruido(9, 7, 4, .74) + .9 * fino); a = mix(a, cor(112, 106, 97), .26 * po); ris = riscos(g, 300, (10, 170), (.8, 3.), curva=.2, alfa=(.1, .9), falha=.4, seed=2); a = mix(a, cor(92, 90, 87), .40 * ris)
    return sai(a, .000045 * gr + .00004 * fino + .00008 * medio - .00012 * ris, .80 + .09 * po + .03 * medio + .04 * ris, M, forca=1.6)

def polimero():
    """plastico injetado com textura de moldagem, neutro para receber cor"""
    M = .3; g = np.random.default_rng(45); f1, f2, bo, i = celulas(150, seed=1); gr = ss(0, .5, bo) * (.6 + .4 * sorteio(i, 1)); medio = ruido(7, 6, 2, .58); a = pinta(cor(128, 127, 124)) * (1 + .018 * medio + .03 * (gr - .5))[..., None]; ris = riscos(g, 170, (8, 130), (.5, 1.4), curva=.1, alfa=(.1, .9), falha=.4, seed=2); lus = ss(.4, 2.2, torce(ruido(5, 5, 3), medio * 20, medio * 20)); a = mix(a, cor(168, 166, 162), .40 * ris); a = mix(a, cor(112, 105, 95), .25 * ss(.3, 2.4, ruido(9, 7, 4, .66)))
    return sai(a, .000050 * gr + .00012 * medio - .00005 * ris, .60 - .14 * lus + .02 * medio + .06 * ris, M, forca=1.5)

def vidro():
    """poeira fina, pingos secos e escorridos; a transparencia fica por conta do material"""
    M = 2.; g = np.random.default_rng(46); fino = ruido(200, 3, 1, .75); po = .5 + .10 * ruido(4, 5, 2, .5) + .10 * fino; f, _, _, i = celulas(110, seed=3); r = .10 + .26 * sorteio(i, 1); got = (np.exp(-((f / r - 1) / .22) ** 2) + .35 * ss(1, .8, f / r)) * (sorteio(i, 2) < .30); pano = borra(riscos(g, 260, (120, 380), (6, 16), curva=1.4, alfa=(.1, .7), falha=0, seed=2), 2.5)
    perda = np.clip(.9950 + ruido(120, 2, 5, fy=2) * .0025, .97, .9992); esc = borra(escorre((ruido(260, 1, 6) > 3.1).astype(F) * .9, perda), 1.2); s = np.clip(.34 * po + .40 * got - .16 * pano + .40 * esc, 0, 1)
    a = mix(pinta(cor(112, 121, 120)), cor(172, 168, 157), .7 * s); return sai(a, .00025 * ruido(3, 2, 7), .06 + .50 * s, M)

def neve():
    M = 3.; g = np.random.default_rng(47); grande, medio, fino = ruido(3, 4, 1), ruido(10, 6, 2, .5), ruido(330, 3, 3, .75); cr = torce(ruido(6, 6, 4, .5), medio * 24, grande * 24); crosta = ss(.9, 1.15, cr); gr = ruido(600, 1, 5)
    h = .010 * grande + .0045 * medio + .0022 * crosta + .00038 * fino + .0002 * gr; a = pinta(cor(222, 226, 231)) * (1 + .010 * medio + .014 * fino + .010 * gr)[..., None]; a = mix(a, cor(198, 207, 220), .35 * ss(.3, 2, -medio)); P = _pedras(g, 1300, S / M, .002, .011, 3.); z, i, u, v = carimbos(P, 3); h = h + np.where(i >= 0, np.maximum(z, 0) / (S / M) * .8, 0); suj = ss(2.3, 3.0, ruido(200, 2, 6)); a = mix(a, cor(150, 140, 126), .30 * suj); return sai(a, h, .72 + .06 * fino * .5 - .16 * crosta, M)
