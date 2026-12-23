#!/usr/bin/env python3
"""Gera assets/chars/npc.glb: zumbis, moradores, bonde, refém e cão de guerra. Uma malha por tipo, com esqueleto pequeno
(quadril/tronco fixo + coxa, canela, braço, antebraço) que o jogo já balança pelos grupos legL/legR/armL/armR.
Cor por vértice (linear, com oclusão); COLOR_1 não é usado: o tom de roupa e pele é trocado no jogo pela máscara em TEXCOORD_0 (x: 0 fixo, .25 camisa, .5 calça, .75 pele)."""
import os, sys, json; AQUI = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, AQUI)
import numpy as np; from sdf import *; import corpos, assar, glbio, cores; from corpos import V, lerp, unit; from cores import H; from gerar import g3, CH
N_ = 0x9a9a96
def juntas(armz=1.38, armx=.205, braco='frente'):
    J = {'Hips': V(0, 0, .98), 'Spine': V(0, 0, 1.12), 'Spine1': V(0, 0, 1.22), 'Spine2': V(0, 0, 1.33), 'Neck': V(0, 0, 1.47), 'Head': V(0, 0, 1.55), 'HeadTop_End': V(0, 0, 1.79)}
    for s, sg in (('Left', 1), ('Right', -1)):
        J.update({s + 'Shoulder': V(sg * .04, 0, 1.40), s + 'Arm': V(sg * armx, 0, armz), s + 'ForeArm': V(sg * (armx + .125), .012, armz - .235), s + 'Hand': V(sg * (armx + .235), -.01, armz - .460), s + 'UpLeg': V(sg * .095, 0, .90), s + 'Leg': V(sg * .105, -.012, .49), s + 'Foot': V(sg * .11, .012, .085), s + 'ToeBase': V(sg * .115, -.13, .035)})
    return J
def mao_aberta(pr, J, sd, part='pele', garra=0.):
    sg = 1 if sd == 'Left' else -1; W = J[sd + 'Hand']; f = unit(W - J[sd + 'ForeArm']); n = V(-sg, 0, 0); n = unit(n - f * n.dot(f)); b = np.cross(f, n) * 1.; b = b if b[1] < 0 else -b; M = np.stack([f, n, b], 1); w = lambda x, y, z: W + M @ V(x, y, z)
    e = box(w(.045, 0, 0), V(.040, .0125, .037), .012, M)
    for z, l in ((.028, .070), (.0095, .078), (-.0095, .072), (-.027, .056)): e = U(.004, e, U(.003, cone(w(.080, 0, z), w(.080 + l * .55, .006 + garra * .02, z * 1.05), .0095, .0088), cone(w(.080 + l * .55, .006 + garra * .02, z * 1.05), w(.080 + l * (.98 - garra * .2), .016 + garra * .045, z * 1.05), .0088, .0070)))
    e = U(.006, e, cone(w(.018, .004, .032), w(.060, .012, .058), .0135, .0110), cone(w(.060, .012, .058), w(.090, .018, .062), .0108, .0085), cone(w(-.02, 0, 0), w(.02, 0, 0), .027, .026)); pr.emit(part, e, (w(.06, .01, 0), .125))
def base(J, **kw):
    pr, P = corpos._ini(J, **kw); k = corpos.corpo(pr, J, P); return pr, P, k
def tenis(pr): pass
def civil(tipo):
    J = juntas(); fem = tipo == 'f'; pr, P, k = base(J, fem=int(fem), cw=.88 if fem else 1., ww=.90 if fem else 1.04, cd=.95, hw=1. if fem else .98, ar=.80 if fem else .92, lr=.90 if fem else .96, sleeve=.38, neck=.045 if fem else .053, bust=int(fem), nk=.9, lip=1.3 if fem else 1.1, jaw=.9 if fem else 1.)
    hc = V(0, -.005, 1.675); h = corpos.cabeca(pr, hc, P); [mao_aberta(pr, J, s) for s in ('Left', 'Right')]; corpos.sobrancelha(pr, h, .85 if fem else 1.1)
    if fem: corpos.cabelo_base(pr, h, (.082, .103, .089), amp=.005, nf=170., back=-.10); pr.part('rabo', noise=.006, nf=150.); pr.emit('rabo', U(.02, cone(h(0, .075, .03), h(0, .098, -.09), .052, .046), cone(h(0, .098, -.09), h(0, .092, -.19), .046, .020)), (h(0, .09, -.07), .19))
    else: corpos.cabelo_base(pr, h, (.078, .098, .0855), amp=.004, nf=260., back=-.045)
    return pr, J, P, 'morena' if fem else 'bigode'
def bonde():
    J = juntas(); pr, P, k = base(J, cw=1.02, ww=1.02, hw=.98, ar=.98, lr=.98, sleeve=1.); hc = V(0, -.005, 1.675); h = corpos.cabeca(pr, hc, P); [corpos.mao(pr, J, s) for s in ('Left', 'Right')]; corpos.colete(pr, J, P, k); corpos.sobrancelha(pr, h, 1.2); corpos.bone(pr, h)
    pr.part('lenco', cloth=.9, noise=.003, nf=70.); f = pr.ref('cab'); pr.emit('lenco', U(.012, I(.004, O(.0065, U(.03, f, cone(V(0, .012, 1.50), h(0, .016, -.05), .060, .060))), slab(1.545, h(0, 0, -.022)[2])), tor(V(0, .008, 1.515), .066, .017, rot(10, 0, 0))), (h(0, 0, -.08), .16)); return pr, J, P, 'bigode'
def refem():
    J = juntas(); pr, P, k = base(J, cw=.98, ww=1.02, hw=.98, ar=1., lr=1.02, sleeve=1.); hc = V(0, -.005, 1.675); h = corpos.cabeca(pr, hc, P); [mao_aberta(pr, J, s) for s in ('Left', 'Right')]; corpos.cabelo_base(pr, h, (.077, .097, .0845), amp=.004, nf=260., back=-.045); corpos.sobrancelha(pr, h)
    e = ell(h(0, .014, .010), (.0835, .108, .10)); pr.part('venda', cloth=.5); pr.emit('venda', I(.003, e, slab(h(0, 0, -.006)[2], h(0, 0, .026)[2])), (h(0, 0, 0), .14)); return pr, J, P, 'bigode'
def zumbi(tipo):
    J = juntas(); mg = tipo == 1; pr, P, k = base(J, cw=.94 if mg else 1.02, cd=.86, ww=.80 if mg else 1.0, wd=.82, hw=.92, ar=.80 if mg else .94, lr=.86 if mg else .96, sleeve=.62 if mg else .36, neck=.046, nk=.95, jaw=1.02, open=1.5, nose=.8)
    hc = V(0, -.012, 1.670); h = corpos.cabeca(pr, hc, P); [mao_aberta(pr, J, s, garra=1.) for s in ('Left', 'Right')]
    # carne exposta, dentes, rasgos da roupa e cabelo ralo
    pr.part('ferida', noise=.007, nf=170.); pr.part('dente', noise=.001, nf=500.); f = pr.ref('cab'); pr.emit('ferida', U(.006, I(.004, O(.0022, f), U(.004, ell(h(.030, -.088, -.052), (.040, .040, .017)), ell(h(-.060, -.05, .035), (.028, .040, .022)))), I(.004, O(.004, cone(J['LeftArm'], J['LeftForeArm'], .046, .039)), sph(lerp(J['LeftArm'], J['LeftForeArm'], .55) + V(.03, -.03, 0), .055))), None)
    pr.emit('dente', U(.0008, *[box(h(x, -.0985 + abs(x) * .35, z), V(.0030, .0035, .0045), .0015) for x in np.linspace(-.012, .034, 7) for z in (-.050, -.0615)]), (h(.01, -.095, -.056), .035)); pr.part('sangue', cloth=1.)
    pr.part('cabelo', noise=.013, nf=120.); pr.emit('cabelo', I(.004, S(.012, ell(h(0, .018, .046), (.0785, .099, .086)), U(.03, ell(h(0, -.085, -.01), (.070, .078, .066)), ell(h(0, -.03, -.07), (.08, .08, .06)))), pl(V(0, 0, -1), h(0, 0, -.045))), (h(0, .01, .04), .13)); corpos.sobrancelha(pr, h, .7); return pr, J, P, 'bigode'
PAL = dict(pele=.75, camisa=.25, calca=.5)
def cor_npc(qual, pr, J):
    q = dict(cores.Q['bigode']); q.update(pele=N_, camisa=N_, calca=N_, bota=0x3a332c, cabelo=0x1c1512, iris=0x2c1c12, labio=0x7a5a54, colete=0x2b2f33, bolsa=0x33373b, bone=0x1d1f22, lenco=0xc75a1c, venda=0x15161a); 
    if qual.startswith('zumbi'): q.update(labio=0x5a3a38, iris=0xb8a878, bota=0x3b342e, ferida=0x4a1210, dente=0xa89a78, cabelo=0x2a241e)
    if qual == 'refem': q.update(pele=0xb07c5a, camisa=0xb8601c, calca=0xb8601c, bota=0x3a3a3a)
    cores.Q['bigode'], old = q, cores.Q['bigode']; f = cores.cor_de('bigode', pr, J); cores.Q['bigode'] = old; part = np.array(pr.order)
    def cor(X, N, M, A=None):
        C, R, Me = f(X, N, M, A)
        if qual.startswith('zumbi'):
            cl = np.isin(part[M], ['camisa', 'calca']); a = noise(X, 11., 4., 3); s = np.clip((a - .56) * 9, 0, 1) * cl * (.8 if qual[-1] == '0' else .55); C = C * (1 - s[:, None]) + H(0x3a0f0c) * s[:, None]; b = np.clip((noise(X, 16., 21., 3) - .5) * 5, 0, .75); C *= (1 - b * .55)[:, None]; pe = part[M] == 'pele'; v_ = np.clip(1 - np.abs(noise(X, 34., 2., 2) - .5) * 14, 0, 1) * pe * .45; C = C * (1 - v_[:, None]) + C * v_[:, None] * np.array([.55, .5, .7])
        return C, R, Me
    return cor
def cao():
    pr = Prog(); pr.part('pelo', noise=.0045, nf=130.); pr.part('colete', cloth=.35, molle=0., noise=.0006, nf=200.); pr.part('focinho', noise=.001, nf=300.); pr.part('olho'); q = lambda x, y, z: V(x, y, z)
    J = dict(Hips=q(0, .32, .60), Peito=q(0, -.28, .60), Cabeca=q(0, -.46, .84), Rabo=q(0, .46, .66))
    legs = {}; 
    for n, x, y in (('0', -.095, -.27), ('1', .095, -.27), ('2', -.09, .33), ('3', .09, .33)): legs[n] = (x, y); J['Perna' + n] = q(x, y, .50); J['Canela' + n] = q(x, y + (-.0 if n in '01' else .06), .28)
    b = U(.09, ell(q(0, -.20, .585), (.125, .215, .160)), ell(q(0, .06, .615), (.105, .24, .125)), ell(q(0, .32, .610), (.105, .165, .125)), cone(q(0, -.30, .66), q(0, -.45, .83), .095, .072)); L = []
    for n, (x, y) in legs.items():
        if n in '01': e = U(.035, cone(q(x, y, .56), q(x * 1.0, y + .045, .40), .066, .043), cone(q(x, y + .045, .40), q(x, y - .005, .20), .036, .026), cone(q(x, y - .005, .20), q(x, y - .012, .055), .0245, .024), ell(q(x, y - .045, .030), (.034, .055, .030)))
        else: e = U(.035, ell(q(x, y + .0, .50), (.062, .105, .125)), cone(q(x, y - .03, .42), q(x, y + .085, .27), .052, .030), cone(q(x, y + .085, .27), q(x, y + .045, .06), .0255, .024), ell(q(x, y + .008, .030), (.033, .055, .030)))
        L.append(e)
    hd = U(.03, ell(q(0, -.505, .900), (.072, .088, .070)), cone(q(0, -.555, .890), q(0, -.690, .862), .050, .032), cone(q(0, -.560, .850), q(0, -.675, .838), .034, .022)); hd = S(.004, hd, ell(q(0, -.68, .846), (.05, .075, .0035)))
    ears = [S(.004, ell(q(s * .050, -.462, .985), (.029, .014, .062), rot(-8, s * 10, 0)), ell(q(s * .052, -.476, .983), (.018, .010, .046), rot(-8, s * 10, 0))) for s in (1, -1)]; tail = U(.02, cone(q(0, .46, .655), q(0, .60, .52), .036, .038), cone(q(0, .60, .52), q(0, .68, .38), .038, .014))
    pr.let('b', b); pr.emit('pelo', U(.03, U(.045, pr.ref('b'), *L), U(.012, hd, *ears), tail)); pr.emit('focinho', ell(q(0, -.722, .872), (.017, .013, .013)), (q(0, -.72, .87), .03)); pr.emit('olho', U(0, *[sph(q(s * .036, -.572, .916), .0105) for s in (1, -1)]), (q(0, -.57, .91), .07))
    v = I(.008, O(.016, pr.ref('b')), I(0, plane((0, 1, 0), .10), plane((0, -1, 0), .335))); v = I(.008, v, plane((0, -.35, -1), -.455)); pr.emit('colete', v); pr.emit('colete', U(.004, box(q(.125, -.08, .63), (.018, .065, .045), .010), box(q(-.125, -.08, .63), (.018, .065, .045), .010), tor(q(0, -.12, .775), .042, .0085, rot(0, 90, 0), .7))); pr.part('cinto', noise=.0003, nf=300.); pr.emit('cinto', I(.002, O(.012, pr.ref('b')), slab2())); return pr.done(), J
def slab2(): return I(0, plane((0, -.60, .80), .79), plane((0, .60, -.80), -.755))
def cor_cao(X, N, M, A=None):
    n = noise(X * np.array([1, .3, 1]), 60., 3., 3); g = noise(X, 5., 8., 2); C = np.zeros((len(X), 3)); sela = np.clip((X[:, 2] - .60 + (g - .5) * .25) / .06, 0, 1) * (X[:, 1] > -.40); fc = np.clip((-.60 - X[:, 1]) / .05, 0, 1); esc = np.maximum(sela * .92, fc * .95)[:, None]; pelo = H(0x9a6c3e) * (1 - esc) + H(0x1f1814) * esc; pelo = pelo * (.55 + .95 * n[:, None])
    for i, c in enumerate((None, 0x3c432c, 0x0c0b0b, 0x120b07, 0x1c1c18)): m = M == i; C[m] = pelo[m] if c is None else H(c) * (.7 + .6 * n[m, None])
    return C * (.5 + .5 * (np.ones(len(X)) if A is None else A))[:, None], np.full(len(X), .8), np.zeros(len(X))
def suave(d, r): return (np.maximum(d - r, 0) + .012) ** -4.
def main():
    out = glbio.Glb(); out.j['materials'] = [dict(name='Npc')]; info = {}
    def malha(nome, pr, cor, v, f, W, J, pais, masc, alvo, luz=1.):
        for sfx, n in (('', alvo), ('_L', 1100)):
            wr = assar.warp(v, 1.50, 2.5) if 'Cabeca' in J and 'CoxaE' in J else None; lv, lf = assar.simp(pr, v, f, n, wr, proj=sfx == ''); nn = assar.vnorm(lv, lf); m = pr.ev(lv, 0)[1]; al = cor(lv, nn, m, ao(pr, lv, nn))[0] * (.4 + .6 * ao(pr, lv, nn))[:, None]; w = W(lv, m); o = np.argsort(-w, 1)[:, :4]; q = np.take_along_axis(w, o, 1); q = q / q.sum(1, keepdims=True); q = np.round(q * 255).astype(int); q[:, 0] += 255 - q.sum(1)
            at = dict(POSITION=out.acc(g3(lv).astype(np.float32), 'VEC3', mm=True), NORMAL=out.acc(np.round(g3(nn) * 127).astype(np.int8), 'VEC3', norm=True), COLOR_0=out.acc(np.round(np.clip(np.c_[al, np.ones(len(al))], 0, 1) * 65535).astype(np.uint16), 'VEC4', norm=True), TEXCOORD_0=out.acc(np.c_[masc(m), np.zeros(len(m))].astype(np.float32), 'VEC2'), JOINTS_0=out.acc(o.astype(np.uint8), 'VEC4'), WEIGHTS_0=out.acc(q.astype(np.uint8), 'VEC4', norm=True))
            out.j['meshes'].append(dict(name=nome + sfx, primitives=[dict(attributes=at, indices=out.acc(lf.reshape(-1).astype(np.uint16), 'SCALAR', target=34963), material=0)])); info[nome + sfx] = len(lf)
        b = list(J); ossos.append((nome, b, J, pais))
    ossos = []
    for nome, fz in (('zumbi0', lambda: zumbi(0)), ('zumbi1', lambda: zumbi(1)), ('civil_m', lambda: civil('m')), ('civil_f', lambda: civil('f')), ('bonde', bonde), ('refem', refem)):
        pr, J, P, _ = fz(); pr.done(); part = np.array(pr.order); cor = cor_npc(nome, pr, J); v, f = mesh(pr, (-.60, -.34, -.01), (.60, .34, 1.88), .0045); v, f = keep_big(v, f, .001); full = [k for k in J]; red = dict(Hips='Tronco', Spine='Tronco', Spine1='Tronco', Spine2='Tronco', Neck='Tronco', Head='Cabeca', HeadTop_End='Cabeca', LeftShoulder='Tronco', RightShoulder='Tronco', LeftArm='BracoE', LeftForeArm='AnteE', LeftHand='AnteE', RightArm='BracoD', RightForeArm='AnteD', RightHand='AnteD', LeftUpLeg='CoxaE', LeftLeg='CanelaE', LeftFoot='CanelaE', LeftToeBase='CanelaE', RightUpLeg='CoxaD', RightLeg='CanelaD', RightFoot='CanelaD', RightToeBase='CanelaD'); nb = ['Tronco', 'Cabeca', 'BracoE', 'AnteE', 'BracoD', 'AnteD', 'CoxaE', 'CanelaE', 'CoxaD', 'CanelaD']; R = np.zeros((len(full), len(nb)))
        for i, k_ in enumerate(full): R[i, nb.index(red[k_])] = 1
        def W(X, m, J=J, part=part, R=R, full=full): o, w = assar.pesos(X, part[m], J, full); D = np.zeros((len(X), len(full))); np.put_along_axis(D, o.astype(int), w / 255., 1); return D @ R
        JJ = dict(Tronco=V(0, 0, 0), Cabeca=J['Neck'], BracoE=J['LeftArm'], AnteE=J['LeftForeArm'], BracoD=J['RightArm'], AnteD=J['RightForeArm'], CoxaE=J['LeftUpLeg'], CanelaE=J['LeftLeg'], CoxaD=J['RightUpLeg'], CanelaD=J['RightLeg']); pais = dict(Cabeca='Tronco', BracoE='Tronco', AnteE='BracoE', BracoD='Tronco', AnteD='BracoD', CoxaE='Tronco', CanelaE='CoxaE', CoxaD='Tronco', CanelaD='CoxaD')
        ms = np.array([PAL.get(p, 0.) for p in pr.order]); malha(nome, pr, cor, v, f, W, JJ, pais, lambda m, ms=ms: ms[m], 5200 if nome[0] == 'z' else 6400); print(nome, info[nome], flush=True)
    pr, J = cao(); v, f = mesh(pr, (-.24, -.78, -.01), (.24, .74, 1.08), .0045); v, f = keep_big(v, f, .002); nb = ['Corpo', 'Cabeca', 'Rabo'] + [a + n for n in '0123' for a in ('Perna', 'Canela')]
    def Wc(X, m):
        D = np.zeros((len(X), len(nb))); ds = lambda a, b: assar.seg(X, a, b)[0]; D[:, 0] = suave(ds(V(0, -.25, .60), V(0, .36, .62)), .13); D[:, 1] = suave(ds(V(0, -.47, .88), V(0, -.70, .86)), .075); D[:, 2] = suave(ds(V(0, .50, .62), V(0, .68, .38)), .03)
        for i in range(4):
            p, c = J[f'Perna{i}'], J[f'Canela{i}']; s = np.clip(.5 + X[:, 0] * np.sign(p[0]) / .04, 0, 1); e = V(p[0], p[1] + (-.02 if i < 2 else .03), .03); D[:, 3 + 2 * i] = suave(ds(p - V(0, 0, .02), c), .045) * s; D[:, 4 + 2 * i] = suave(ds(c, e), .028) * s
        r = np.isin(m, [1, 4]); D[r] = 0; D[r, 0] = 1; r = np.isin(m, [2, 3]); D[r] = 0; D[r, 1] = 1; return D
    JJ = {'Corpo': V(0, 0, 0), 'Cabeca': V(0, -.40, .78), 'Rabo': V(0, .46, .66)}; [JJ.update({f'Perna{i}': J[f'Perna{i}'], f'Canela{i}': J[f'Canela{i}']}) for i in range(4)]; malha('cao', pr, cor_cao, v, f, Wc, JJ, {**{k: 'Corpo' for k in JJ if k != 'Corpo' and 'Canela' not in k}, **{f'Canela{i}': f'Perna{i}' for i in range(4)}}, lambda m: np.zeros(len(m)), 3800)
    nd = out.j['nodes']; top = []
    for i, m in enumerate(out.j['meshes']): nd.append(dict(name=m['name'], mesh=i)); top.append(i)
    out.j['scenes'][0]['nodes'] = top; out.j['asset']['extras'] = dict(v=16, ossos={n: dict(nomes=b, pos=[[round(float(x), 4) for x in g3(J[k])] for k in b], pais=[b.index(p[k]) if k in p else -1 for k in b]) for n, b, J, p in ossos}); info['glb'] = out.save(CH + 'npc.glb'); print(json.dumps(info))
if __name__ == '__main__': main()
