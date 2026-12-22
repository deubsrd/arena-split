#!/usr/bin/env python3
"""Atlas de decalques com alfa (decais_a), normal (decais_n) e retangulos em decais.json; mais macro.webp (variacao larga)."""
import json, os, numpy as np, cv2, base
from base import *
from PIL import Image
D = os.path.abspath(AQUI + '/../../assets/tex'); N = 4096; q = N // 4
AT, AL, HT, IX = np.zeros((N, N, 3), F), np.zeros((N, N), F), np.zeros((N, N), F), {}
def poe(nome, cx, cy, w, h, c, al, alt, metros, uso):
    """c srgb, al 0..1, alt em metros; entrada de trabalho em S x S"""
    W, H = w * q, h * q; f = lambda x: cv2.resize(x.astype(F), (W, H), interpolation=cv2.INTER_AREA if W < S else cv2.INTER_LINEAR); y, x = np.mgrid[0:H, 0:W]; m = np.minimum(np.minimum(x, W - 1 - x), np.minimum(y, H - 1 - y)); lim = ss(24, 90, m); X, Y = cx * q, cy * q; sl = np.s_[Y:Y + H, X:X + W]
    AL[sl] = f(al) * lim; AT[sl] = np.dstack([f(c[..., k]) for k in range(3)]); HT[sl] = f(alt) * lim * (q / metros[0] * w)
    IX[nome] = dict(x=cx / 4, y=cy / 4, w=w / 4, h=h / 4, metros=metros, uso=uso)
cxy = lambda dx=0, dy=0: np.hypot(XX - S / 2 - dx, YY - S / 2 - dy) / (S / 2); g = np.random.default_rng(5); AN = np.arctan2(YY - S / 2, XX - S / 2)
def raio_ruido(seed, k=.35): return ruido(3, 6, seed, .6) * k
# rachaduras: partem do centro, com lasca na borda
def racha(seed, n, passos, w, ram=.03):
    r = np.random.default_rng(seed); seg = []
    def anda(x, y, a, t, w):
        a0 = a
        while t > 0 and 60 < x < S - 60 and 60 < y < S - 60:
            a += r.normal(0, .42) + (a0 - a) * .2; l = 22 * r.uniform(.4, 1.5); u, v = x + l * np.cos(a), y + l * np.sin(a); seg.append((x, y, u, v, w * r.uniform(.5, 1.4))); x, y, t, w = u, v, t - 1, max(.8, w * .975)
            if r.random() < ram: anda(x, y, a + r.choice([-1, 1]) * r.uniform(.5, 1.2), int(t * .6), w * .65)
    b = r.random() * 6.28
    for i in range(n): anda(S / 2, S / 2, b + i * 6.283 / n + r.normal(0, .25), int(r.integers(*passos)), w)
    P = np.zeros((len(seg), 8), F)
    for i, (x, y, u, v, ww) in enumerate(seg): P[i] = ((x + u) / 2, (y + v) / 2, np.arctan2(v - y, u - x), np.hypot(u - x, v - y) / 2 * 1.2 + 1, ww, 0, 1, 0)
    o = vazio(); C.riscos(base._p(o), S, S, base._p(P), len(P), 1); return o
for k, (nome, n, w, cx) in enumerate([('rachadura_1', 3, 5.5, 0), ('rachadura_2', 5, 5., 1)]):
    m = racha(20 + k * 3, n, (45, 75), w); viz = borra(m, 9) * ss(-.6, 1.2, ruido(30, 4, 30 + k)); las = ss(.10, .16, viz * .6 + .02 * ruido(50, 4, 31)) * .55; al = np.maximum(m * .92, las * .55); c = mix(pinta(cor(150, 143, 131)), cor(48, 44, 40), ss(.2, .8, m)); poe(nome, cx, 0, 1, 1, c, al, -.004 * m - .0012 * las, [1.2, 1.2], 'parede e piso')
# oleo: poca principal, respingos, borda mais fina
for k, cx in enumerate((2, 3)):
    r = cxy() + .085 * ruido(3, 2, 40 + k, .4) + .010 * ruido(22, 3, 44 + k); po = ss(.60, .50, r); hal = ss(.92, .50, r + .02 * ruido(60, 3, 41)); P = monta(150, x=S / 2 + g.normal(0, 330, 150), y=S / 2 + g.normal(0, 330, 150), ang=g.random(150) * 6.28, L=np.exp(g.uniform(1.4, 3.7, 150)), B=1, z=1, forma=3, irreg=.35, domo=1); P[:, 4] = P[:, 3] * g.uniform(.7, 1, 150); gz, i, _, _ = carimbos(P, 3); re = borra((i >= 0).astype(F), 1.6) * (cxy() < .85); den = po * (.80 + .035 * ruido(6, 6, 47 + k, .6)); al = np.clip(np.maximum(np.maximum(den, .30 * hal), .75 * re), 0, .92); poe(f'oleo_{k+1}', cx, 0, 1, 1, mix(pinta(cor(38, 34, 30)), cor(62, 54, 45), ss(.2, 1, 1 - po)), al, 0 * r, [1.3, 1.3], 'piso; rugosidade sugerida .25')
# buracos de bala
def bala(seed, cx, cy, mat):
    ru = ruido(9, 5, seed, .6); an = ruido(4, 4, seed + 1); r = cxy()
    if mat == 'concreto':
        rr = r + .055 * an + .035 * ru; cr = ss(.46, .40, rr); fu = ss(.13, .09, r + .012 * ru); po = ss(.80, .35, rr) * .30; rad = racha(seed, 6, (8, 22), 4.5) * ss(.95, .5, r); c = mix(pinta(cor(176, 171, 161)) * (1 + .08 * ru)[..., None], cor(40, 36, 32), fu); al = np.maximum(np.maximum(cr, po), rad * .8); c = np.where((rad > .4)[..., None] & (cr < .5)[..., None], cor(66, 61, 55), c); alt = -.010 * ss(.46, .05, rr) - .012 * fu + .0008 * ru * cr; m = [.16, .16]
    elif mat == 'metal':
        rr = r + .012 * an; fu = ss(.255, .235, rr); an_ = np.exp(-((rr - .30) / .05) ** 2); ti = ss(.62, .56, r + .05 * an + .02 * ru); c = mix(pinta(cor(126, 122, 116)) * (1 + .10 * ruido(60, 3, seed))[..., None], cor(190, 188, 184), an_ * .8); c = mix(c, cor(108, 70, 50), .55 * ss(.42, .60, r + .05 * an)); c = mix(c, cor(24, 22, 21), fu); al = np.maximum(ti, .25 * ss(.85, .5, r)); alt = .003 * an_ - .010 * ss(.30, .22, rr) - .003 * ss(.60, .30, r); m = [.08, .08]
    elif mat == 'madeira':
        d = np.hypot((XX - S / 2), (YY - S / 2) * .42) / (S / 2); fi = ruido(130, 4, seed, .6, fy=4); fu = ss(.17, .14, r + .015 * ru); la = ss(.30, .24, d + .06 * fi + .03 * an); c = mix(pinta(cor(206, 176, 132)) * (1 + .10 * fi)[..., None], cor(120, 84, 54), .5 * ss(0, 1.5, fi)); c = mix(c, cor(34, 26, 20), fu); al = la; alt = -.004 * la * (1 + .3 * fi) - .010 * fu; m = [.10, .10]
    else:
        fu = ss(.12, .10, r + .015 * ru); rad = racha(seed, 15, (22, 42), 3.2) ; an2 = np.maximum(np.exp(-((r + .05 * an - .30) / .008) ** 2), np.exp(-((r + .06 * an - .52) / .007) ** 2)) * ss(-.3, .5, ruido(7, 3, seed + 5)); mo = ss(.24, .13, r + .03 * ru); c = mix(pinta(cor(214, 222, 222)), cor(20, 22, 23), fu); al = np.clip(np.maximum(np.maximum(rad * .85, an2 * .7), np.maximum(mo * .75, fu)), 0, 1); alt = -.002 * rad - .003 * mo; m = [.22, .22]
    poe('bala_' + mat, cx, cy, 1, 1, c, al, alt, m, mat)
for k, m in enumerate(('concreto', 'metal', 'madeira', 'vidro')): bala(60 + 7 * k, k, 1, m)
# pneu: dois trechos com desenho de banda
u = (XX / S - .5) * 2; pn = np.zeros((S, S), F); yy = YY / S
banda = np.abs(u) < .62; sul = ss(.02, .05, np.abs(np.abs(u) - .22)); blo = ss(.10, .22, np.abs(((yy * 26 + np.abs(u) * 2.2) % 1) - .5) * 2); pn = banda * sul * (.35 + .65 * blo) * ss(.62, .55, np.abs(u) + .01 * ruido(40, 3, 71)); des = ss(-1.1, 1.0, ruido(12, 6, 70, .68) + .5 * ruido(70, 3, 72, fy=5)); fim = ss(0, .2, yy) * ss(1, .75, yy); poe('pneu', 0, 2, 1, 2, pinta(cor(44, 42, 40)), pn * des * fim * .72, 0 * u, [.36, .72 * 2], 'piso; comprimento em v')
# descascado grande, com tijolo por baixo
import materiais1 as m1
r = cxy() + .16 * ruido(4, 6, 80, .58) + .02 * ruido(40, 4, 81); fora, dent = ss(.66, .64, r), ss(.50, .48, r + .05 * ruido(7, 5, 82)); tj = m1.tijolo(); zoom = lambda a: cv2.resize(np.tile(a[:S // 2, :S // 2], (1, 1) + ((1,) if a.ndim == 3 else ())), (S, S), interpolation=cv2.INTER_LINEAR); c = pinta(cor(160, 149, 132)) * (1 + .05 * ruido(30, 6, 83, .65) + .05 * ruido(200, 3, 84))[..., None]; c = mix(c, zoom(tj['a']) * .92, dent); sb = np.clip(borra(1 - dent, 14) * dent * 1.4, 0, .6); c = c * (1 - sb)[..., None]; sb = np.clip(borra(1 - fora, 10) * fora, 0, .5); c = c * (1 - sb)[..., None]; poe('descascado', 1, 2, 1, 1, c, fora, -.006 * fora - .012 * dent + zoom(tj['h']) * dent, [1., 1.], 'parede de reboco')
# umidade que desce
fon = ss(.12, .02, yy) * ss(.9, .6, np.abs(u) + .12 * ruido(9, 3, 90)) * np.clip(.7 + .3 * ruido(40, 3, 91, fy=2), 0, 1); perda = np.clip(.9986 + ruido(36, 4, 92, fy=2) * .0011, .99, .9997); lp = np.log(perda).cumsum(0); esc = borra(np.exp(lp) * ss(1.0, .55, np.abs(u) + .08 * ruido(16, 4, 93, fy=2)), 3) * ss(0, .06, yy) * ss(1, .7, yy); poe('escorrido', 2, 2, 1, 1, pinta(cor(68, 60, 49)), np.clip(esc * (.72 + .12 * ruido(60, 4, 94, fy=5)), 0, .8), 0 * u, [1.4, 1.4], 'parede, abaixo de janela ou laje')
# marca de explosao
r = cxy() + .035 * ruido(8, 4, 100); ri = np.interp(AN, np.linspace(-np.pi, np.pi, 180), np.r_[(k := g.random(179)), k[0]]).astype(F); fu = np.exp(-((r + .07 * ruido(6, 6, 102, .6)) / (.42 + .14 * ri)) ** 2) * (.80 + .14 * ruido(40, 5, 101, .7)); poe('queimado', 3, 2, 1, 1, mix(pinta(cor(34, 31, 28)), cor(74, 66, 57), ss(.2, .8, r)), np.clip(fu, 0, .88) * ss(.98, .7, cxy()), 0 * r, [2.4, 2.4], 'piso e parede')
# pichacao: tracos de spray com nevoa, falhas e escorridos; formas inventadas, sem marca nem nome
def spray(tr, seed, w, tinta, nx, metros, nome, cx, cy, W=S, w2=None, preench=None):
    r = np.random.default_rng(seed); seg = []; gota = []
    for t in tr:
        p = np.array(t, float); k = np.linspace(0, len(p) - 1, 60 * (len(p) - 1)); i = np.clip(k.astype(int), 0, len(p) - 2); f = (k - i)[:, None]; P = lambda j: p[np.clip(j, 0, len(p) - 1)]; a, b, c_, d = P(i - 1), P(i), P(i + 1), P(i + 2); xy = .5 * (2 * b + (c_ - a) * f + (2 * a - 5 * b + 4 * c_ - d) * f ** 2 + (3 * b - a - 3 * c_ + d) * f ** 3); xy = xy * [S / nx, S]; xy += np.cumsum(r.normal(0, .35, xy.shape), 0)
        for j in range(len(xy) - 1): u, v = xy[j], xy[j + 1]; seg.append([(u[0] + v[0]) / 2, (u[1] + v[1]) / 2, np.arctan2(v[1] - u[1], v[0] - u[0]), np.hypot(*(v - u)) / 2 * 1.3 + 1, w * (.85 + .25 * np.sin(j * .09 + seed)), 0, 1, 0])
        for _ in range(2):
            if r.random() < .6: e = xy[r.integers(len(xy))]; L = r.uniform(40, 190); gota.append([e[0], e[1] + L / 2, np.pi / 2, L / 2, r.uniform(3, 5.5), .02, 1, 0])
    def des(l): o = vazio(); P = np.array(l, F).copy(); C.riscos(base._p(o), S, S, base._p(P), len(P), 1); return o
    m = des(seg); go = des(gota) if gota else 0 * m; nev = borra(m, w * 1.1) * .55 * (.55 + .45 * (ruido(500, 1, seed) > .2)); po = (ruido(700, 1, seed + 1) > 2.3) * borra(m, w * 2.2) * 1.4; al = np.clip(np.maximum(np.maximum(borra(m, 2.2) * (.90 + .06 * ruido(60, 4, seed + 2)), nev), np.maximum(go * .85, po)), 0, .94); al = al * (1 - .75 * ss(1.4, 2.4, ruido(26, 6, seed + 3, .68))); return al, pinta(tinta)
T1 = [[(.10, .75), (.22, .25), (.34, .72), (.46, .28), (.56, .70)], [(.62, .30), (.86, .26), (.70, .48), (.90, .60), (.64, .74)], [(1.02, .72), (1.00, .30), (1.26, .28), (1.24, .52), (1.02, .54), (1.30, .76)], [(1.62, .34), (1.40, .32), (1.38, .70), (1.64, .72), (1.64, .54), (1.52, .54)], [(.14, .86), (.8, .82), (1.5, .87), (1.84, .80)], [(1.76, .28), (1.84, .52), (1.78, .68)]]
al, c = spray(T1, 7, 21, cor(48, 46, 58), 2, None, None, 0, 0); poe('pichacao_1', 1, 3, 2, 1, c, al, 0 * al, [2.4, 1.2], 'parede e piso')
T2 = [[(.30, .66), (.18, .40), (.42, .20), (.68, .24), (.80, .48), (.66, .72), (.40, .76), (.28, .62)], [(.36, .42), (.40, .40)], [(.60, .40), (.64, .42)], [(.36, .58), (.48, .65), (.62, .56)], [(.24, .24), (.16, .10)], [(.74, .22), (.84, .10)]]
al, c = spray(T2, 9, 20, cor(150, 62, 48), 1, None, None, 0, 0); poe('pichacao_2', 3, 3, 1, 1, c, al, 0 * al, [1., 1.], 'parede e piso')
def fecha(n, im, qf, a=None):
    im = np.clip(im, 0, 1); x = im if a is None else np.dstack([im, a]); Image.fromarray((x * 255 + .5).astype(np.uint8)).save(f'{D}/{n}.webp', quality=qf, alpha_quality=88, method=6, use_sharp_yuv=True, exact=True); return os.path.getsize(f'{D}/{n}.webp') // 1024
def rd(a, n): return cv2.resize(a, (n, n), interpolation=cv2.INTER_AREA)
# a cor se espalha para fora do alfa: sem contorno escuro nas miniaturas
def tinta(n):
    lin_, w = linear(AT), AL + 1e-3; c = rd(lin_ * w[..., None], n) / rd(w, n)[..., None]; return srgb(c), np.clip(rd(AL, n), 0, 1)
c, al = tinta(1024); hh = rd(HT, 1024) / 4; nn = normal(hh, 1024.); print('decais_a', fecha('decais_a', c, 84, al), 'KB; decais_n', fecha('decais_n', nn * .5 + .5, 84), 'KB'); c, al = tinta(512); print('decais_a_m', fecha('decais_a_m', c, 84, al), 'KB')
json.dump(dict(nota='x,y,w,h em fracao da imagem, origem no canto SUPERIOR esquerdo; metros = largura e altura no mundo', itens=IX), open(D + '/decais.json', 'w'), ensure_ascii=False, indent=1)
# macro: variacao larga e neutra (media .5) para quebrar repeticao, usar em outra escala
m = ruido(4, 7, 200, .55); m2 = ruido(6, 6, 201, .6); mac = np.stack([.5 + .13 * m, .5 + .13 * m2, .5 + .13 * ruido(3, 5, 202, .5, fy=9)], -1); print('macro', fecha('macro', cv2.resize(mac, (512, 512), interpolation=cv2.INTER_AREA), 80), 'KB')
