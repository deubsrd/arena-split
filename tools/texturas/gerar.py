#!/usr/bin/env python3
"""Gera assets/tex/. Uso: python3 gerar.py [tipo ...]   (sem tipo = todos)
Do mesmo mapa de altura saem a normal (inclinacao real em metros), a oclusao e parte do albedo."""
import sys, json, time, os
from base import *
import materiais1 as m1
try: import materiais2 as m2
except ImportError: m2 = None
from PIL import Image
DEST = os.path.abspath(AQUI + '/../../assets/tex'); BRUTO = '/tmp/tex_bruto'; os.makedirs(DEST, exist_ok=True); os.makedirs(BRUTO, exist_ok=True)
TIPOS = 'concreto concreto_piso asfalto reboco tijolo bloco osb madeira chapa metal_pintado aco ferrugem terra lama areia grama casca folha telha tecido borracha polimero vidro neve'.split()
# tamanho no PC, qualidade albedo, normal, orm, celular
CFG = dict(vidro=(512, 88, 'exata', 86, 80), polimero=(512, 90, 90, 86, 82), borracha=(512, 88, 88, 84, 80), tecido=(1024, 80, 74, 66, 72), neve=(1024, 86, 72, 62, 82), casca=(1024, 84, 66, 56, 72), terra=(1024, 84, 74, 62, 72), lama=(1024, 86, 78, 66, 76), grama=(1024, 76, 62, 46, 64), folha=(1024, 76, 76, 62, 68), asfalto=(1024, 74, 72, 62, 66))
# juntas fora da borda da imagem (fracao da repeticao: x, y)
DESL = dict(concreto=(.13, .11), madeira=(.05, .11), tijolo=(.031, .021), bloco=(.05, .045), chapa=(.031, 0), telha=(.02, .08), tecido=(.02, .02))
CELREL = dict(chapa=.85, telha=.6, bloco=.8, tijolo=.5, concreto=.5, reboco=.5, casca=.5, terra=.4, lama=.4, areia=.8, neve=.6, madeira=.4)
PAD = (1024, 88, 86, 78, 80)
def red(a, n): return cv2.resize(a, (n, n), interpolation=cv2.INTER_AREA)
def grava(im, nome, q):
    if q == 'exata': Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{DEST}/{nome}.webp', lossless=True, method=6); return os.path.getsize(f'{DEST}/{nome}.webp')
    Image.fromarray((np.clip(im, 0, 1) * 255 + .5).astype(np.uint8)).save(f'{DEST}/{nome}.webp', quality=q, method=6, use_sharp_yuv=True); return os.path.getsize(f'{DEST}/{nome}.webp')
def faz(tipo):
    t0 = time.time(); d = getattr(m1, tipo, None) or getattr(m2, tipo); d = d()
    if tipo in DESL: d.update({k: np.roll(d[k], (int(DESL[tipo][1] * S), int(DESL[tipo][0] * S)), (0, 1)) for k in 'ahrm'})
    n, qa, qn, qr, qm = CFG.get(tipo, PAD); lin = linear(d['a']); a = srgb(red(lin, n)); h = red(d['h'], n)
    N = normal(h, d['metros'], d['forca']); ao = oclusao(h * n / d['metros'] * d['forca'], 40); ao = np.clip(ao, 0, 1) ** d.get('ao', 1.3); ao = ao / max(np.percentile(ao, 97), .01)
    orm = np.stack([np.clip(ao, .12, 1), np.clip(red(d['r'], n), .05, 1), red(d['m'], n)], -1)
    a = np.clip(a, .085, .93); am = srgb(red(lin, 512)); am = am * (.55 + .45 * np.clip(red(ao, 512), 0, 1))[..., None] ** .6 if n >= 512 else am
    if tipo in CELREL: # sem normal no celular: sombra suave do relevo, luz de cima e da esquerda, media preservada
        L = np.array([-.55, .45, .70]); L = L / np.linalg.norm(L); f = np.clip((N * L).sum(-1) / L[2], .25, 1.6); f = red(f.astype(F), 512); am = srgb(linear(am.astype(F)) * (1 + CELREL[tipo] * (f / f.mean() - 1))[..., None])
    b = [grava(a, tipo + '_a', qa), grava(N * .5 + .5, tipo + '_n', qn), grava(orm, tipo + '_r', qr), grava(np.clip(am, .07, .93), tipo + '_a_m', min(qm + 10, 90))]
    np.savez(f'{BRUTO}/{tipo}.npz', _a=a, _n=N * .5 + .5, _r=orm, _a_m=am)
    media = lin.reshape(-1, 3).mean(0); hexa = '#%02x%02x%02x' % tuple(int(round(x * 255)) for x in srgb(media))
    ix = json.load(open(DEST + '/tex.json')) if os.path.exists(DEST + '/tex.json') else {'tipos': {}}
    ix['tipos'][tipo] = dict(metros=d['metros'], px=n, media=hexa, linear=[round(float(x), 4) for x in media], rugosidade=round(float(d['r'].mean()), 3), metal=round(float(d['m'].mean()), 3), relevo_mm=round(float(np.percentile(h, 99.5) - np.percentile(h, .5)) * 1000, 2), sentido=d.get('sentido', 'livre'))
    ix['tipos'] = {k: ix['tipos'][k] for k in TIPOS if k in ix['tipos']}; json.dump(ix, open(DEST + '/tex.json', 'w'), ensure_ascii=False, indent=1)
    print(f'{tipo:14s} {time.time()-t0:5.1f}s  a {b[0]//1024} n {b[1]//1024} r {b[2]//1024} cel {b[3]//1024} KB  media {hexa}  desvio normal {np.degrees(np.arccos(N[...,2])).mean():.1f} graus', flush=True)
if __name__ == '__main__':
    for t in sys.argv[1:] or TIPOS: faz(t)
