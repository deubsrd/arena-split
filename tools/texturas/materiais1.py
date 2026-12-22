"""Superficies de construcao. Cada funcao devolve albedo sRGB, altura (m), rugosidade, metal e metros por repeticao."""
from base import *
def sai(a, h, r, metros, m=0., forca=1., **k): return dict(a=np.clip(a, 0, 1), h=h.astype(F), r=np.broadcast_to(np.asarray(r, F), (S, S)), m=np.broadcast_to(np.asarray(m, F), (S, S)), metros=metros, forca=forca, **k)

def concreto():
    M = 3.; pm = S / M; g = np.random.default_rng(11)
    grande, medio, fino = ruido(3, 4, 1), ruido(14, 5, 2), ruido(300, 3, 3)
    # paineis de forma 1,5 x 1,0 m com junta, desnivel e tirantes
    pw, ph = S // 2, S // 3; col, lin = (XX // pw).astype(int) % 2, np.minimum(YY // ph, 2).astype(int)
    idp = lin * 2 + col; ton = sorteio(idp, 5, 6) - .5; desn = sorteio(idp, 9, 6) - .5
    ex = np.abs((XX + ruido(30, 3, 21) * 1.2 + pw / 2) % pw - pw / 2); ey = np.abs((YY + ruido(30, 3, 22) * 1.2 + S / 6) % (S / 3) - S / 6)
    junta = np.minimum(ex, ey); reb = np.exp(-(junta / 3.2) ** 2) * ss(-.9, .5, ruido(24, 3, 23)); sombraj = np.exp(-(junta / 16) ** 2) * ss(-.6, 1, ruido(12, 4, 24))
    # veio do compensado impresso no concreto
    veio = ruido(5, 5, 31, .6, fy=70); veio = torce(veio, ruido(4, 3, 32) * 20, ruido(3, 4, 33) * 26)
    # bolhas de ar: poucas grandes, muitas pequenas, em grupos
    zona = ss(-.3, 1.6, ruido(5, 3, 41)); f1, _, _, i1 = celulas(120, seed=42); f2, _, _, i2 = celulas(46, seed=43)
    t1, t2 = sorteio(i1, 1), sorteio(i2, 2)
    b1 = (1 - ss(.6, 1.05, f1 / (.05 + .2 * t1 ** 3))) * (sorteio(i1, 3) < .10 + .42 * zona); b2 = (1 - ss(.72, 1.0, f2 / (.04 + .15 * t2 ** 2))) * (sorteio(i2, 4) < .05 + .2 * zona)
    bolha = np.maximum(b1, b2)
    tir = np.zeros((S, S), F); anel = tir.copy()
    for l in range(3):
        for c in range(2):
            for dx in (.22, .78):
                x, y = (c + dx) * pw + g.normal(0, 4), (l + .5) * S / 3 + g.normal(0, 4); d = np.hypot(XX - x, YY - y); R = .0125 * pm; tir = np.maximum(tir, 1 - ss(R - 1.5, R + 1.5, d)); anel = np.maximum(anel, np.exp(-((d - R * 1.5) / (R * .55)) ** 2))
    rac = rachas(g, 3, (35, 80), 13, (.6, 1.2)); 
    # escorrido de agua a partir das juntas e tirantes
    perda = np.clip(.9965 + ruido(60, 3, 51, fy=3) * .0016, .985, .9994); fonte = np.maximum(tir * .8, np.exp(-(ey / 5) ** 2) * ss(.9, 2.0, ruido(90, 2, 52, fy=2)) * .8)
    esc = borra(escorre(fonte, perda), 2) * ss(-1.6, .8, ruido(110, 3, 53, fy=4))
    cal = ss(1.0, 2.6, ruido(6, 6, 61, .62)) 
    v = .565 + .018 * grande + .020 * medio + .010 * fino + .05 * ton + .014 * veio
    a = pinta((1, .985, .95)) * v[..., None]
    a = mix(a, cor(120, 113, 101), .28 * ss(.2, 2.2, ruido(7, 6, 62, .6))); a = mix(a, cor(186, 184, 177), .40 * cal)
    a = mix(a, cor(92, 86, 76), .42 * esc); a = mix(a, cor(105, 100, 92), .5 * sombraj); a = mix(a, cor(170, 167, 159), .45 * reb)
    a = mix(a, cor(82, 78, 71), .75 * bolha); a = mix(a, cor(66, 62, 56), .85 * tir); a = mix(a, cor(118, 112, 102), .35 * anel); a = mix(a, cor(74, 70, 64), .75 * rac)
    h = .0010 * medio + .0009 * grande + .00016 * veio + .00012 * fino + .0016 * desn + .0016 * reb - .0045 * bolha - .014 * tir - .002 * rac
    return sai(a, h, .86 - .05 * veio * .3 + .03 * medio - .10 * cal * .5 + .06 * bolha - .08 * esc, M)

def concreto_piso():
    M = 4.; g = np.random.default_rng(12)
    grande, medio, fino = ruido(3, 5, 1), ruido(12, 6, 2, .6), ruido(380, 3, 3)
    nuv = ruido(6, 7, 4, .62); nuv = torce(nuv, ruido(5, 4, 5) * 40, ruido(5, 4, 6) * 40)
    # desempenadeira: arcos largos e quase invisiveis
    arcos = riscos(g, 900, (90, 260), (2, 7), curva=1.3, alfa=(.15, .8), falha=.25, seed=3); arcos = borra(arcos, 1.6)
    # riscos de arraste: feixes paralelos e avulsos
    pts, ang = [], []
    for _ in range(64):
        c, t = g.random(2) * S, g.random() * 6.28; k = g.integers(3, 11); pts.append(c + g.normal(0, 16, (k, 2))); ang += [t + g.normal(0, .05) for _ in range(k)]
    pts = np.concatenate(pts); P = riscos(g, len(pts), (40, 330), (.5, 1.5), ang=np.array(ang), desv=0., curva=.06, alfa=(.3, 1), falha=.35, seed=7, pts=pts)
    fina = riscos(g, 3200, (8, 130), (.35, .8), curva=.12, alfa=(.1, .8), falha=.4, seed=8)
    arr = np.maximum(P, fina * .8)
    # manchas: oleo velho, agua com borda, borracha
    ol = ss(1.15, 2.6, torce(ruido(17, 6, 14, .55), medio * 10, nuv * 10)) * .62; 
    ag = torce(ruido(8, 4, 15, .5), medio * 14, nuv * 14); borda = np.exp(-((ag - .9) / .05) ** 2) * ss(-.8, .6, ruido(9, 3, 16)) ; dentro = ss(.86, 1.0, ag)
    pneu = riscos(g, 22, (120, 420), (9, 20), curva=.6, alfa=(.3, .7), falha=0, seed=9); pneu = borra(pneu, 3) * ss(-.7, 1.0, ruido(26, 5, 17, .7)) 
    ping = np.zeros((S, S), F); f1, _, _, i1 = celulas(64, seed=18); t = sorteio(i1, 1); ping = (1 - ss(.75, 1, f1 / (.03 + .16 * t ** 4))) * (sorteio(i1, 2) < .16)
    # agregado aparente onde gastou e pequenas lascas
    gasto = ss(.5, 2.0, ruido(8, 5, 19, .6)); f, _, _, i = celulas(230, seed=20); graos = (1 - ss(.28, .5, f)) * (sorteio(i, 3) < .5); gt = sorteio(i, 5)
    lasca = ss(2.3, 2.65, ruido(34, 5, 23, .55)); rac = rachas(g, 7, (30, 90), 14, (.5, 1.0), ramo=.035)
    v = .60 + .016 * grande + .021 * nuv + .012 * medio + .010 * fino
    a = pinta((1, .985, .955)) * v[..., None]
    a = mix(a, cor(182, 180, 173), .30 * arcos); a = mix(a, cor(122, 115, 103), .22 * ss(.3, 2.2, ruido(11, 6, 31, .6)))
    a = mix(a, cor(110, 104, 94) * (0.75 + .6 * gt)[..., None], .45 * graos * gasto); a = mix(a, cor(120, 113, 101), .20 * dentro); a = mix(a, cor(108, 100, 88), .30 * borda)
    a = mix(a, cor(72, 67, 60), .52 * ol); a = mix(a, cor(66, 64, 62), .40 * pneu); a = mix(a, cor(58, 54, 49), .7 * ping)
    a = mix(a, cor(196, 193, 185), .80 * arr); a = mix(a, cor(138, 131, 119), .6 * lasca); a = mix(a, cor(74, 70, 64), .62 * rac)
    h = .0011 * grande + .00035 * nuv + .00006 * fino + .00012 * arcos - .00035 * arr - .0028 * lasca - .0022 * rac + .00022 * graos * gasto
    r = .66 + .045 * nuv + .03 * medio + .13 * gasto - .10 * arcos - .24 * ol - .08 * dentro + .14 * arr + .2 * lasca - .06 * pneu
    return sai(a, h, r, M)

def asfalto():
    M = 2.5; pm = S / M; g = np.random.default_rng(13); n = 95000
    t = g.random(n) ** 2.4; Rr = (.0016 + .0062 * t) * pm
    P = monta(n, x=g.random(n) * S, y=g.random(n) * S, ang=g.random(n) * 6.28, L=Rr, B=Rr * g.uniform(.62, 1, n), z=g.normal(0, .55, n) - .2, incL=g.normal(0, .35, n), incT=g.normal(0, .35, n), domo=Rr * .42, forma=3, irreg=g.uniform(.2, .8, n))
    z, i, u, v = carimbos(P, 3); liga = ruido(160, 4, 5) * .35 + .45 + .13 * ruido(9, 5, 6)
    pedra = ss(-.15, .35, z - liga); hp = np.maximum(z, liga)
    grande, med = ruido(3, 5, 7), ruido(16, 5, 8, .6)
    tom = np.random.default_rng(1).normal(0, 1, n).astype(F)[i]; q = np.random.default_rng(2).random(n).astype(F)[i]
    cp = pinta((.445, .44, .428)) + (.065 * tom)[..., None]; cp = mix(cp, cor(128, 112, 94), (q < .13).astype(F)); cp = mix(cp, cor(150, 147, 141), (q > .93).astype(F))
    cb = pinta((.285, .282, .276)) + (.018 * med + .012 * ruido(400, 2, 9))[..., None]
    gasto = np.clip(.62 + .16 * grande + .12 * med, .2, .92); a = mix(cb, cp, pedra * gasto)
    po = ss(-.4, 2.2, ruido(5, 6, 11, .6)); a = mix(a, cor(128, 118, 104), .24 * po * (1 - pedra * .6))
    ol = ss(1.5, 2.6, torce(ruido(11, 5, 12), med * 12, med * 9)) * .7; a = mix(a, a * .68, ol * .8)
    rac = rachas(g, 5, (30, 80), 13, (.8, 1.9), ramo=.05); rb = borra(rac, 5); a = mix(a, cor(48, 46, 43), .8 * rac); a = mix(a, cor(110, 102, 90), .5 * np.clip(rb * 2, 0, 1) * (1 - rac))
    h = hp / pm * .85 + .0016 * grande + .0005 * med - .006 * rac
    return sai(a, h, .90 - .10 * pedra + .03 * med - .26 * ol, M, forca=.9)

def reboco():
    M = 3.5; g = np.random.default_rng(14)
    grande, medio = ruido(3, 5, 1), ruido(13, 6, 2, .58); areia = ruido(260, 4, 3, .75)
    desemp = borra(riscos(g, 1300, (30, 110), (4, 12), curva=1.1, alfa=(.1, .9), falha=0, seed=4), 2)
    campo = torce(ruido(13, 6, 5, .58), medio * 16, ruido(20, 4, 6) * 12) + .25 * ruido(60, 4, 7); campo = campo - .8 * borra(campo, 90)
    desc = ss(2.02, 2.10, campo); beira = ss(1.75, 2.04, campo) * (1 - desc); funda = ss(2.9, 3.0, campo + .15 * ruido(40, 4, 8))
    rac = rachas(g, 14, (12, 45), 11, (.5, 1.0), ramo=.12, giro=.5); 
    perda = np.clip(.9975 + ruido(70, 3, 51, fy=3) * .0013, .985, .9995); esc = borra(escorre(beira * ss(.6, 1.8, ruido(80, 2, 9)), perda), 2) * ss(-1.2, 1, ruido(120, 3, 10, fy=5))
    sujo = ss(-.1, 2.4, ruido(6, 7, 11, .62)); 
    a = pinta(cor(200, 193, 178)) * (1 + .020 * grande + .024 * medio + .016 * areia + .03 * (desemp - .3))[..., None]
    a = mix(a, cor(150, 140, 122), .34 * sujo); a = mix(a, cor(118, 108, 92), .42 * esc); a = mix(a, cor(214, 209, 197), .55 * beira * ss(.6, 1, beira))
    base = pinta(cor(163, 152, 135)) * (1 + .05 * ruido(24, 6, 12, .65) + .055 * ruido(330, 3, 13))[..., None]; fundo = pinta(cor(126, 98, 78)) * (1 + .07 * ruido(40, 5, 14) + .05 * ruido(300, 3, 15))[..., None]
    a = mix(a, base, desc); a = mix(a, fundo, funda * .8); a = mix(a, cor(84, 76, 66), .75 * rac)
    sb = np.clip(borra(1 - desc, 7) * desc * 1.6, 0, 1); a = mix(a, a * .80, sb)
    h = .0016 * grande + .0009 * medio + .00028 * areia * (1 + desc) + .0005 * desemp + .0011 * beira - .0042 * desc - .004 * funda - .0018 * rac
    return sai(a, h, .87 + .02 * medio + .06 * desc - .05 * esc, M)

def _alvenaria(nx, ny, jx, jy, M, seed, torto, raio):
    """tijolos em amarracao: distancia assinada a borda (px), id, coordenadas locais"""
    w, hh = S / nx, S / ny; dx = ruido(10, 5, seed) * torto + ruido(70, 3, seed + 1) * torto * .45; dy = ruido(10, 5, seed + 2) * torto + ruido(70, 3, seed + 3) * torto * .45
    y = (YY + dy) % S; l = np.clip((y // hh).astype(int), 0, ny - 1); x = (XX + dx + (l % 2) * w / 2) % S; c = np.clip((x // w).astype(int), 0, nx - 1); i = l * nx + c
    e = (sorteio(i, seed + 9) - .5) * jx * .5; lx, ly = x - (c + .5) * w + e, y - (l + .5) * hh + (sorteio(i, seed + 8) - .5) * jy * .4
    qx, qy = np.abs(lx) - (w - jx) / 2 + raio, np.abs(ly) - (hh - jy) / 2 + raio
    return raio - (np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0)), i, lx / w, ly / hh

def tijolo():
    M = 2.; g = np.random.default_rng(15); d, i, u, v = _alvenaria(8, 24, 12, 12, M, 21, 1.5, 5)
    medio, fino, por = ruido(26, 6, 1, .62), ruido(320, 3, 2), ruido(120, 4, 3, .7); grande = ruido(3, 5, 4)
    d = d - 5 * ss(1.4, 2.4, ruido(48, 4, 5)); t = ss(-1.5, 2.5, d)
    q, q2, q3 = sorteio(i, 1), sorteio(i, 2), sorteio(i, 3)
    pal = np.stack([cor(143, 82, 64), cor(152, 92, 71), cor(130, 74, 59), cor(161, 106, 83), cor(117, 72, 60), cor(147, 89, 71)]); tc = pal[(q * 5.999).astype(int)] * (1 + .10 * (q2 - .5) + .05 * medio + .030 * fino)[..., None]
    queim = ss(.4, 2, torce(ruido(12, 5, 6), i * 37.7 % 512, i * 91.3 % 512)); tc = mix(tc, cor(92, 58, 50), .42 * queim * (q3 > .55)); tc = mix(tc, cor(186, 136, 108), .30 * ss(.7, 2.2, torce(ruido(30, 4, 7), i * 11.7 % 512, i * 51.3 % 512)))
    furo = ss(1.7, 2.3, por); tc = mix(tc, cor(82, 46, 36), .6 * furo)
    ma = pinta(cor(158, 150, 137)) * (1 + .04 * medio + .07 * ruido(260, 3, 8) + .03 * grande)[..., None]; 
    a = mix(ma, tc, t); a = mix(a, cor(182, 172, 158), .5 * ss(1.0, 2.2, ruido(18, 6, 9, .65)) * ss(8, 0, d)); a = mix(a, cor(196, 186, 172), .30 * ss(1.0, 2.8, ruido(5, 6, 10, .62)))
    a = mix(a, cor(70, 60, 52), .30 * ss(.2, 2.6, ruido(4, 6, 11, .6)))
    junta = 1 - t; h = t * (.0055 + .0022 * (q2 - .5) + .0010 * (u * (q - .5) + v * (q3 - .5)) * 2 + .0009 * ss(0, 8, d)) + .00045 * medio * t - .0012 * furo * t + junta * (.0007 * ruido(90, 4, 12) + .00035 * ruido(300, 2, 13))
    return sai(a, h, .88 + .03 * medio + .05 * junta - .06 * queim, M)

def bloco():
    M = 2.4; d, i, u, v = _alvenaria(6, 12, 9, 9, M, 41, .7, 3); g = np.random.default_rng(16)
    d = d - 4 * ss(1.7, 2.5, ruido(40, 4, 5)); t = ss(-1, 2, d); q, q2 = sorteio(i, 1), sorteio(i, 2)
    f, f2, bd, ic = celulas(300, seed=6); grao = sorteio(ic, 7); poro = ss(1.0, 1.9, ruido(170, 4, 8, .7)); medio, grande = ruido(20, 6, 9, .6), ruido(3, 5, 10)
    a = pinta(cor(150, 147, 140)) * (1 + .10 * (q - .5) + .10 * (grao - .5) + .025 * medio + .02 * grande)[..., None]; a = mix(a, cor(88, 85, 80), .6 * poro)
    ma = pinta(cor(166, 162, 153)) * (1 + .03 * medio + .04 * ruido(280, 3, 11))[..., None]; a = mix(ma, a, t)
    perda = np.clip(.997 + ruido(60, 3, 51, fy=3) * .0015, .985, .9995); esc = borra(escorre(ss(1.3, 2.3, ruido(50, 3, 12, fy=8)) * .8, perda), 2.5); a = mix(a, cor(104, 97, 85), .34 * esc); a = mix(a, cor(112, 104, 90), .3 * ss(.2, 2.4, ruido(5, 6, 13, .6))); a = mix(a, cor(192, 189, 181), .28 * ss(1.1, 2.6, ruido(6, 6, 14, .6)))
    rac = rachas(g, 2, (40, 90), 12, (.7, 1.3)); a = mix(a, cor(70, 66, 60), .75 * rac)
    h = t * (.0042 + .0016 * (q2 - .5)) - .0016 * poro * t + .0006 * (grao - .5) * t + .0004 * medio + (1 - t) * .0003 * ruido(200, 3, 15) - .002 * rac
    return sai(a, h, .92 - .03 * esc + .02 * medio, M)

def osb():
    M = 2.; pm = S / M; g = np.random.default_rng(17); n = 9000
    L = g.uniform(.035, .085, n) * pm; B = np.exp(g.normal(np.log(.0125), .40, n)) * pm
    ang = g.normal(0, .55, n); cruz = g.random(n) < .30; ang[cruz] = g.random(cruz.sum()) * 3.14
    P = monta(n, x=g.random(n) * S, y=g.random(n) * S, ang=ang, L=L, B=B, z=g.random(n) * 1.0, incL=g.normal(0, .10, n), incT=g.normal(0, .07, n), curva=g.normal(0, .035, n), domo=.05, forma=0, irreg=g.uniform(.10, .38, n))
    z, i, u, v = carimbos(P, 5, z0=-1); G = np.random.default_rng(3)
    ton, q, fase = G.normal(0, 1, n).astype(F)[i], G.random(n).astype(F)[i], (G.random(n) * 900).astype(F)[i]
    an, Bn, Ln = P[:, 2][i], P[:, 4][i], P[:, 3][i]
    # fibra de cada lasca, no sentido dela
    fib0 = ruido(10, 3, 9, .7, fy=240); lu, lv = u * Ln, v * Bn; fib = cv2.remap(fib0, (lu + fase * 2.1) % S, (lv * 1.5 + fase * 1.7) % S, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    larga = cv2.remap(ruido(6, 3, 10, .5, fy=60), (lu + fase) % S, (lv + fase * 1.3) % S, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    pal = np.stack([cor(184, 152, 111), cor(189, 158, 117), cor(178, 145, 104), cor(193, 164, 124), cor(172, 138, 98), cor(186, 155, 114)]); a = pal[(q * 5.999).astype(int)] * (1 + .020 * ton + .060 * fib + .050 * larga)[..., None]
    esc = (G.random(n) < .035)[i]; a = mix(a, cor(138, 102, 68), .5 * esc.astype(F))
    # borda da lasca: sombra curta onde a vizinha esta mais alta
    zs = borra(z, 3.); vao = np.clip((zs - z) * 3.2, 0, 1); a = mix(a, cor(112, 78, 46), .40 * ss(.08, .8, vao)); buraco = ss(.22, .08, z); a = mix(a, cor(110, 80, 52), .55 * buraco)
    a = a * (1 + .018 * ruido(3, 5, 11) + .014 * ruido(14, 5, 12))[..., None]; a = mix(a, cor(150, 120, 84), .22 * ss(.4, 2.4, ruido(5, 6, 13, .6)))
    ris = riscos(g, 60, (20, 200), (.5, 1.2), curva=.1, alfa=(.2, .9), seed=4); a = mix(a, cor(214, 188, 148), .4 * ris)
    h = np.maximum(z, .1) * .0007 + .00005 * fib + .0007 * ruido(3, 3, 14) - .0002 * ris
    return sai(a, h, .74 + .03 * fib - .05 * ton * .5 + .08 * vao, M, forca=1.15)

def _tabuas(nt, M, seed, nos, junta=4., W=S):
    """veio de madeira por tabua, ao longo de y; devolve dicionario de campos"""
    g = np.random.default_rng(seed); w = S / nt; t = np.clip((XX // w).astype(int), 0, nt - 1); lx = XX - (t + .5) * w
    off = g.random(nt)[t] * S; off2 = (g.random(nt) * S)[t]
    U = (XX + off).astype(F); Vv = (YY + off2).astype(F); am = lambda a: cv2.remap(a, U % S, Vv % S, cv2.INTER_LINEAR, borderMode=cv2.BORDER_WRAP)
    ond = am(ruido(5, 4, seed + 1, .5, fy=2)); cen = (g.normal(0, .35, nt) * w)[t]
    # nos: empurram os aneis ao redor
    r = np.abs(lx - cen + ond * w * .09); r = np.sqrt(r * r + (w * .05) ** 2); no = np.zeros((S, S), F); hal = no.copy()
    for _ in range(nos):
        k = g.integers(nt); x, y = (k + g.uniform(.25, .75)) * w, g.random() * S; R = g.uniform(.035, .085) * w + 4; dy = (YY - y + S / 2) % S - S / 2; e = np.hypot((XX - x), dy * .72) + 1.5 * ond; dentro = (t == k)
        no = np.maximum(no, np.where(dentro, ss(R * 1.15, R * .85, e), 0)); f = np.exp(-(e / (R * 2.4)) ** 2) * dentro; hal = np.maximum(hal, f); r = r + f * R * 2.2 * np.sign(lx - cen + .01) * .8 * np.sign(XX - x + .01) + np.exp(-((XX - x) / (R * 2)) ** 2 - (dy / (R * 6)) ** 2) * dentro * R * .9
    aneis = r / (w * .052) + .6 * am(ruido(9, 4, seed + 2, .5, fy=2)); s = aneis % 1.; anel = ss(0, .72, s) * (1 - ss(.86, 1., s))
    fib = am(ruido(420, 3, seed + 3, .6, fy=7)); fib2 = am(ruido(150, 4, seed + 4, .6, fy=5)); poro = ss(1.5, 2.4, am(ruido(500, 2, seed + 5, .6, fy=22)))
    ext = w / 2 - np.abs(lx) + ruido(3, 5, seed + 6, .5, fy=9) * .7; fresta = 1 - ss(junta * .5 - 1, junta * .5 + 1.5, ext)
    return dict(t=t, lx=lx, w=w, no=no, hal=hal, anel=anel, fib=fib, fib2=fib2, poro=poro, ext=ext, fresta=fresta, tom=g.normal(0, 1, nt).astype(F)[t], q=g.random(nt).astype(F)[t], g=g, am=am)

def madeira():
    M = 1.6; nt = 10; T = _tabuas(nt, M, 71, 11, 5); g = T['g']
    a = mix(cor(183, 152, 113), cor(150, 116, 80), T['anel'] * .58); a = a * (1 + .055 * T['tom'] + .045 * T['fib'] + .055 * T['fib2'])[..., None]
    a = mix(a, cor(104, 72, 46), .45 * T['poro']); a = mix(a, cor(134, 97, 65), .40 * T['hal']); an = .5 + .5 * np.sin(borra(T['no'], 5) * 26); a = mix(a, cor(88, 63, 43) * (1 + .25 * an)[..., None], .88 * T['no'])
    cinza = ss(-.6, 2.0, ruido(9, 6, 81, .6, fy=3) + .5 * (T['q'] - .5)); a = mix(a, cor(140, 129, 113) * (1 + .05 * T['fib2'])[..., None], .46 * cinza)
    fend = ss(2.05, 2.6, T['am'](ruido(70, 3, 82, .5, fy=2))); a = mix(a, cor(66, 46, 31), .8 * fend)
    a = mix(a, cor(96, 74, 52), .38 * ss(9, 0, T['ext'])); a = mix(a, cor(40, 30, 22), .92 * T['fresta'])
    pre = np.zeros((S, S), F); fer = pre.copy()
    for k in range(nt):
        for y0 in (S * .25, S * .75):
            for s in (-.27, .27):
                x, y = (k + .5 + s) * T['w'] + g.normal(0, 4), y0 + g.normal(0, 5); d = np.hypot(XX - x, YY - y); pre = np.maximum(pre, 1 - ss(4.5, 6, d)); dy = YY - y; fer = np.maximum(fer, np.exp(-(((XX - x) / 7) ** 2)) * ss(-12, 2, dy) * np.exp(-np.maximum(dy, 0) / g.uniform(20, 90)) * g.uniform(.3, 1))
    a = mix(a, cor(92, 58, 38), .42 * fer); a = mix(a, cor(92, 86, 80), .85 * pre); a = a * (1 + .02 * ruido(4, 5, 83))[..., None]
    em = T['g'].normal(0, .0007, nt).astype(F)[T['t']]
    h = .00018 * T['anel'] * (1 + cinza) + .00011 * T['fib'] + .00022 * T['fib2'] - .0016 * fend + em + .0009 * (1 - (T['lx'] / (T['w'] / 2)) ** 2) - .007 * T['fresta'] - .0008 * pre + .0004 * T['no']
    return sai(a, h, .76 + .05 * cinza + .03 * T['fib2'] - .06 * T['no'] - .2 * pre, M, m=pre * .7)
