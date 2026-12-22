#!/usr/bin/env python3
"""Compara duas pastas geradas por medir.py: tabela de números e folhas lado a lado.
uso: comparar.py PASTA_BASE PASTA_NOVA [--saida PASTA_NOVA/folhas] [--niveis ...] [--mapas ...]
     comparar.py PASTA --folha          (só folhas de uma pasta: linhas = níveis, colunas = pontos)
Não abre navegador: não precisa da trava."""
import argparse, json, os
from PIL import Image, ImageDraw
from comum import MAPAS, NIVEIS
META = {'alto': (250, 700000), 'ultra': (250, 700000), 'medio': (120, 150000), 'baixo': (120, 150000)}
W, H = 640, 360
def quadro(arq, txt):
    c = Image.new('RGB', (W, H + 22), 'black')
    if os.path.exists(arq): i = Image.open(arq); i.thumbnail((W, H)); c.paste(i, ((W - i.width) // 2, 22))
    ImageDraw.Draw(c).text((6, 3), txt, fill='white', font_size=15); return c
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('base'); ap.add_argument('nova', nargs='?'); ap.add_argument('--folha', action='store_true'); ap.add_argument('--saida'); ap.add_argument('--niveis', default=','.join(NIVEIS)); ap.add_argument('--mapas', default=','.join(MAPAS)); a = ap.parse_args()
    out = a.saida or os.path.join(a.nova or a.base, 'folhas'); os.makedirs(out, exist_ok=True)
    A = json.load(open(a.base + '/medidas.json')); B = json.load(open(a.nova + '/medidas.json')) if a.nova else {}
    if a.nova: print(f"{'mapa/nível':18} {'ponto':9} {'chamadas':>12} {'triângulos':>18} {'texturas':>9} {'preto %':>12}  meta")
    for m in a.mapas.split(','):
        lin = []
        for q in a.niveis.split(','):
            k = f'{m}/{q}'; P = A.get(k, {}).get('pontos', {}); N = B.get(k, {}).get('pontos', {})
            O = ['aberto', 'interior', 'corredor', 'combate', 'dono']; nomes = [n for n in O if n in P or n in N] + [n for n in {**P, **N} if n not in O]
            for n in nomes:
                x, y = P.get(n), N.get(n)
                if a.nova and x and y:
                    est = [t for t, v, l in (('CHAMADAS', y['chamadas'], META[q][0]), ('TRIANGULOS', y['triangulos'], META[q][1])) if v > l]
                    print(f"{k:18} {n:9} {x['chamadas']:5}->{y['chamadas']:<5} {x['triangulos']:8}->{y['triangulos']:<8} {x['texturas']:3}->{y['texturas']:<3} {x.get('luz', {}).get('pct_preto', '-'):>5}->{y.get('luz', {}).get('pct_preto', '-'):<5} {'passou: ' + ','.join(est) if est else 'ok'}")
            if a.nova: 
                for n in nomes: lin.append([quadro(f'{a.base}/{m}_{n}_{q}.jpg', f'BASE {m} {n} {q}'), quadro(f'{a.nova}/{m}_{n}_{q}.jpg', f'NOVA {m} {n} {q}')])
            elif nomes: lin.append([quadro(f'{a.base}/{m}_{n}_{q}.jpg', f"{m} {n} {q}: {P[n]['chamadas']} ch, {P[n]['triangulos']} tri") for n in nomes])
            if a.nova and k in A and k in B:
                print(f"{k:18} baixado MB (gzip) {A[k]['download']['MB_com_gzip']}->{B[k]['download']['MB_com_gzip']}", *[f'\n   ERRO NOVO {e}' for e in B[k]['erros'] if e not in A[k]['erros']])
        if not lin: continue
        n = max(map(len, lin)); s = Image.new('RGB', (W * n, (H + 22) * len(lin)))
        for j, l in enumerate(lin):
            for i, c in enumerate(l): s.paste(c, (i * W, j * (H + 22)))
        f = f'{out}/{m}.jpg'; s.save(f, quality=84); print('folha', f)
    for k in list(A) + list(B):
        if 'FALHA' in k: print('FALHOU', k, (B.get(k) or A.get(k))['falha'][:160])
