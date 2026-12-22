#!/usr/bin/env python3
"""Teste de emenda. Fonte: /tmp/tex_bruto (antes da compressao): a passagem ultima->primeira linha nao pode passar da maior
passagem interna. Arquivo final: quanto a compressao acrescenta, em niveis de 255."""
import sys, os, glob, numpy as np, cv2
D = os.path.abspath(os.path.dirname(os.path.abspath(__file__)) + '/../../assets/tex')
def passo(a, e): d = np.abs(np.roll(a, -1, e) - a).mean((1 - e, 2)); return d[-1], d[:-1].max()
ruim, exc, n = [], [], 0
for f in sorted(glob.glob('/tmp/tex_bruto/*.npz')):
    t = os.path.basename(f)[:-4]; z = np.load(f)
    for k in z.files:
        a = z[k].astype(np.float32) * 255; w = cv2.imread(f'{D}/{t}{k}.webp')[..., ::-1].astype(np.float32)
        for e in (0, 1):
            b, m = passo(a, e); n += 1; bw, mw = passo(w, e); exc.append((round(float(bw - mw), 2), t + k + ' VH'[e + 1]))
            if b > m * 1.02 + .3: ruim.append((t + k + ' VH'[e + 1], round(float(b), 2), round(float(m), 2)))
exc.sort(reverse=True); print('bordas testadas', n, '| fonte com emenda:', ruim); print('compressao, excesso sobre a maior passagem interna (niveis de 255), piores:', exc[:6])
