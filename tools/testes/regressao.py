#!/usr/bin/env python3
"""Regressão única: roda os testes antigos (pasta antigos/) na porta pedida, julga cada saída e grava regressao.json.
uso: regressao.py PORTA --saida PASTA [--so sweep1,sweep2,csweep,tanom,ttv,tflash,taf,tbrk,tops] [--comparar base/regressao.json]
A trava é pega e solta a cada teste. Inteira passa de 10 min: em primeiro plano, divida com --so (o json vai somando)."""
import argparse, json, os, re, signal, subprocess, sys, tempfile, time
from comum import AQUI, ARGS, travar, soltar
T = {
 'sweep1': ('sweep', ['12', 'porto:teams', 'campo:ffa', 'galpao:gg', 'selva:ctf', 'favela:dom', 'trincheira:rei', 'cidadela:sd']),
 'sweep2': ('sweep', ['12', 'porto:ref', 'campo:cmb', 'favela:inf', 'cidadela:br', 'galpao:coop', 'selva:solo']),
 'csweep': ('csweep', ['porto:teams', 'favela:ctf', 'trincheira:dom', 'cidadela:coop']),
 'tanom': ('tanom', ['30', 'porto:teams', 'favela:ffa', 'trincheira:inf']),
 'ttv': ('ttv', []), 'tflash': ('tflash', []), 'taf': ('taf', []), 'tbrk': ('tbrk', ['campo']), 'tops': ('tops', []),
}
def achou(p, s, g=1): m = re.search(p, s); return m.group(g) if m else None
def julgar(n, s, args):
    """lista de falhas; vazia = passou"""
    F = [l.strip()[:220] for l in s.splitlines() if re.match(r'\s+(ERRO|ANOM)', l)]
    if 'Traceback' in s: F.append('o teste quebrou: ' + s.strip().splitlines()[-1][:250])
    m = achou(r"ERRS (\[.*\])", s) or (achou(r"^(\[.*\])$", s.strip().splitlines()[-1]) if n == 'tflash' and s.strip() else None)
    if m and m != '[]': F.append('erros de página: ' + m[:300])
    if n == 'sweep':
        L = re.findall(r'^(\w+) +(\w+) +st=(\w+) bots=(\d+)/(\d+) moved=(\[.*?\]) K=(\d+) D=(\d+) tiros=(\d+) placar=\'(.*?)\' fim=\'(.*?)\'', s, re.M)
        if len(L) != len(args) - 1: F.append(f'só {len(L)} de {len(args) - 1} partidas chegaram ao fim')
        for md, mp, st, al, tot, mv, k, d, ti, pl, fim in L:
            v = json.loads(mv)
            if st not in ('play', 'end'): F.append(f'{mp}:{md} estado {st}')
            if v and max(v) < 1: F.append(f'{mp}:{md} nenhum robô andou {v}')
            if not fim: F.append(f'{mp}:{md} sem tela de fim')
    if n == 'csweep':
        L = re.findall(r"^(\w+) +(\w+) +conv=\['(\w+)', '?(\w+)'?, (\d+)\] placar='(.*?)' fim=\[(.*)\]", s, re.M)
        if len(L) != len(args): F.append(f'só {len(L)} de {len(args)} partidas')
        for md, mp, st, md2, q, pl, fim in L:
            if st != 'play' or md2 not in (md, 'None'): F.append(f'{mp}:{md} convidado em {st}/{md2}')
            if fim.startswith("''"): F.append(f'{mp}:{md} convidado sem tela de fim')
    if n == 'tanom':
        if s.count('shakeMax') != len(args) - 1: F.append('partida faltando')
    if n == 'ttv':
        if not re.search(r'tv H [1-9]', s): F.append('celular não conectou na TV')
        if 'tv state play' not in s: F.append('partida da TV não começou')
        if 'botao ab1 None' in s: F.append('botão de habilidade sumiu no celular')
    if n == 'tflash':
        a = re.search(r'clarao/total \[(\d+), (\d+)\] tiros (\d+)', s); p = achou(r'parado: quadros com clarao (\d+)', s)
        if not a or int(a[1]) == 0: F.append('clarão não apareceu ao atirar')
        if p is None or int(p) > 0: F.append(f'clarão preso: {p} quadros parado')
    if n == 'taf':
        if 'conv LOCAL.af True' not in s: F.append('opção não ligou no convidado')
        for r, q in ((r'convidado: ms até o 1º tiro \(fuzil\) (\d+)', 'convidado'), (r'anfitrião: ms até o 1º tiro (\d+)', 'anfitrião')):
            v = achou(r, s)
            if v is None or int(v) >= 3000: F.append(f'{q} não atirou sozinho em 3 s ({v})')
        v = achou(r'mirando para longe: novos tiros (\d+)', s)
        if v and int(v) > 0: F.append(f'atira mirando para longe: {v}')
        v = achou(r'aliado na mira \+ (\d+)', s)
        if v is None or int(v) > 0: F.append(f'atira em aliado: {v}')
    if n == 'tbrk':
        if 'state play play' not in s: F.append('estado: ' + str(achou(r'(state .*)', s)))
        if '"open":true' not in s: F.append('porta não abriu: ' + str(achou(r'(porta/vidro .*)', s)))
        if '"glassAlive":false' not in s: F.append('vidro não quebrou')
        h, c = achou(r'^host (.*)$', s.replace('\r', '')) or achou(r'\nhost (\{.*\})', s), achou(r'\nclient (\{.*\})', s)
        if h != c: F.append(f'quebráveis diferentes: anfitrião {h} convidado {c}')
    if n == 'tops':
        if 'state play play' not in s: F.append('estado: ' + str(achou(r'(state .*)', s)))
        m = re.search(r'^(\{.*\})$', s, re.M)
        if not m: F.append('sem resultado das habilidades')
        else: F += [f'{c}.{k}={v}' for c, d in json.loads(m[1]).items() for k, v in d.items() if v != 'ok']
    return F
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('porta'); ap.add_argument('--saida', required=True); ap.add_argument('--so', default=','.join(T)); ap.add_argument('--comparar'); ap.add_argument('--rejulgar', action='store_true', help='só julga de novo as saídas já gravadas, sem navegador'); a = ap.parse_args()
    os.makedirs(a.saida, exist_ok=True); arq = a.saida + '/regressao.json'; R = json.load(open(arq)) if os.path.exists(arq) else {}
    tmp = tempfile.mkdtemp(prefix='bancada-')
    if a.rejulgar:
        for k in R: R[k]['falhas'] = julgar(T[k][0], R[k]['saida'], T[k][1]); R[k]['ok'] = not R[k]['falhas']; print('PASSOU' if R[k]['ok'] else 'FALHOU', k, R[k]['falhas'])
        json.dump(R, open(arq, 'w'), indent=1, ensure_ascii=False); sys.exit(0)
    for k in a.so.split(','):
        n, args = T[k]; src = open(f'{AQUI}/antigos/{n}.py').read().replace('localhost:8766', 'localhost:' + a.porta).replace('/home/claude/shots/', a.saida + '/')
        src = src.replace("'--enable-unsafe-swiftshader'", ', '.join(map(repr, ARGS[2:])))   # sem internet: só localhost
        src = src.replace('me.hp=100; me.alive=true;', 'me.hp=100; me.alive=true; me.inv=1e6;')   # tops: robô matava o jogador no meio e parecia falha
        f = f'{tmp}/{k}.py'; open(f, 'w').write(src)
        travar(); t = time.time(); P = subprocess.Popen([sys.executable, f, *args], stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, start_new_session=True, cwd=tmp)
        try: s, _ = P.communicate(timeout=420)
        except subprocess.TimeoutExpired: os.killpg(P.pid, signal.SIGKILL); s = (P.communicate()[0] or '') + '\nTraceback: estourou 420 s'
        soltar(); F = julgar(n, s, args); R[k] = dict(ok=not F, falhas=F, segundos=round(time.time() - t), saida=s[-6000:]); json.dump(R, open(arq, 'w'), indent=1, ensure_ascii=False)
        print(f"{'PASSOU' if not F else 'FALHOU'} {k} ({R[k]['segundos']} s)", *['\n    - ' + x for x in F], flush=True)
    novas = 0
    if a.comparar:
        B = json.load(open(a.comparar))
        for k in a.so.split(','):
            if R[k]['ok'] != B.get(k, {}).get('ok'): print(f"MUDOU {k}: base {'passava' if B.get(k, {}).get('ok') else 'falhava'}, agora {'passa' if R[k]['ok'] else 'falha'}"); novas += not R[k]['ok']
    sys.exit(1 if (novas if a.comparar else any(not R[k]['ok'] for k in a.so.split(','))) else 0)
