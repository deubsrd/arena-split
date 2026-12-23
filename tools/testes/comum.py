"""Base comum da bancada do Arena Split. Só mede: não altera o jogo em disco.
Trava: cada script pega /tmp/pesado.lock sozinho; se já foi chamado com `flock /tmp/pesado.lock ...`, percebe e não trava de novo."""
import fcntl, json, os, re, sys, time
AQUI = os.path.dirname(os.path.abspath(__file__))
MAPAS = ['cidadela', 'campo', 'porto', 'galpao', 'selva', 'favela', 'trincheira']
NIVEIS = ['baixo', 'medio', 'alto', 'ultra']   # baixo = tv.html com navegador de TV; medio = celular com toque; alto/ultra = PC
ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--mute-audio',
        '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-first-run',
        '--proxy-server=direct://', '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE localhost, EXCLUDE 127.0.0.1, EXCLUDE *.local', '--disable-features=WebRtcHideLocalIpsWithMdns']   # nada sai para a internet
CHROME = '/usr/bin/google-chrome'
PEER = "window.AS_PEER={host:'127.0.0.1',port:9000,path:'/',secure:false,config:{iceServers:[]}};"
SEMENTE = "(()=>{let s=1234567;Math.random=()=>{s=(s+0x6D2B79F5)|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})();"
UA_TV = 'Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 TV Safari/537.36'
_trava = None; _desde = 0

def ja_travado():
    if os.environ.get('BANCADA_TRAVADO'): return True
    for fd in os.listdir('/proc/self/fd'):
        try:
            if os.readlink('/proc/self/fd/' + fd) == '/tmp/pesado.lock': return True
        except OSError: pass
    return False

def travar():
    global _trava, _desde
    if _trava or ja_travado(): return
    t = time.time(); f = open('/tmp/pesado.lock', 'a'); fcntl.flock(f, fcntl.LOCK_EX); _trava = f; _desde = time.time()
    if time.time() - t > 2: print(f'(esperei {time.time() - t:.0f} s pela trava)', flush=True)

def soltar():
    """solta entre etapas, mas só depois de 150 s de uso: a fila é disputada"""
    global _trava
    if _trava and time.time() - _desde > 150: _trava.close(); _trava = None

def contexto(b, nivel='alto', semente=False, tam=None, escotilha=True):
    if nivel == 'baixo': o = dict(viewport={'width': 960, 'height': 540}, user_agent=UA_TV)
    elif nivel == 'medio': o = dict(viewport={'width': 844, 'height': 390}, is_mobile=True, has_touch=True)
    else: o = dict(viewport={'width': 960, 'height': 540})
    if tam: o['viewport'] = {'width': tam[0], 'height': tam[1]}
    ctx = b.new_context(**o); ctx.add_init_script(PEER + (SEMENTE if semente else ''))
    ctx.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(body='', content_type='text/css'))
    if escotilha: ctx.route(re.compile(r'/game\.js(\?|$)'), _escotilha)
    return ctx

# game.js vive numa função fechada. Só na cópia entregue ao navegador de teste, abre __Q(código) para ler/ajustar por dentro. No disco nada muda.
def _escotilha(rota):
    r = rota.fetch(); s = r.text(); k = s.rstrip().rfind('})();')
    if k < 0: rota.fulfill(response=r); return
    rota.fulfill(body=s[:k] + '\nwindow.__Q=function(){return eval(arguments[0])};\n' + s[k:], content_type='application/javascript')

def Q(pg, codigo):
    """roda um trecho DENTRO do escopo do game.js"""
    return pg.evaluate('c=>__Q(c)', codigo)

def pagina(ctx, erros):
    pg = ctx.new_page(); pg.set_default_timeout(120000)
    pg.on('pageerror', lambda e: erros.append((str(e).split('\n')[0] + ' @ ' + ((e.stack or '').split('\n') + ['', ''])[1].strip())[:240]))
    pg.on('console', lambda m: erros.append(m.type + ': ' + m.text[:220]) if (m.type == 'error' or 'THREE' in m.text or 'GL_INVALID' in m.text) and 'peerjs' not in m.text.lower() and 'ERR_' not in m.text and 'Failed to load resource' not in m.text and 'fonts.' not in m.text else None)
    pg.on('response', lambda r: erros.append(f'HTTP {r.status} {r.url}') if r.status >= 400 and 'localhost' in r.url and 'favicon' not in r.url and '/api/turn' not in r.url else None)
    return pg

def ajustes(pg, mapa, nivel, modo='solo', bots=0):
    pg.evaluate("([g,s,m])=>{localStorage.setItem('as-gfx',g);localStorage.setItem('as-set',JSON.stringify(s));localStorage.setItem('as-mode',m)}",
                [nivel, dict(map=mapa, bots=bots, diff='facil', time=600, kills=80, split='auto'), modo])

def quadros(pg, n, limite=90):
    """espera n quadros do jogo (e não milissegundos: aqui não há placa de vídeo)"""
    f = pg.evaluate('__AS.frames'); pg.wait_for_function(f'__AS.frames>={f + n}', timeout=limite * 1000)

# trava a redução automática de resolução para as fotos terem sempre o mesmo tamanho; window.__bancada avisa o jogo
SEM_ADAPT = "window.__bancada=true; setInterval(()=>{ try{ __Q('lowN=0;fpsT=0;fpsAcc=0;fpsN=0') }catch(e){} }, 200);"

def modelos_prontos(pg):
    pg.wait_for_function("(()=>{try{return __Q('MDL.ok')}catch(e){return false}})()", timeout=90000)

def _anota(req, rede):
    if 'localhost' not in req.url or '/api/' in req.url or 'icon-' in req.url: return
    # tamanho no disco do servidor (o game.js entregue ao teste tem a escotilha a mais); gzip só no que servidor costuma comprimir
    c = req.url.split('localhost:')[1].split('/', 1)[1].split('?')[0]
    if c in rede: return
    try:
        import gzip, urllib.request
        d = urllib.request.urlopen('http://localhost:' + req.url.split('localhost:')[1].split('?')[0], timeout=20).read()
        rede[c] = [len(d), len(gzip.compress(d, 6)) if c.endswith(('.js', '.html', '.json', '.css', '.webmanifest')) else len(d)]
    except Exception as e: rede[c] = [0, 0]

def abrir_partida(b, porta, mapa, nivel, erros, semente=True, tam=None, telas=1, rede=None, robos=0):
    """abre o jogo no nível pedido e deixa a partida solo correndo, sem robôs. Devolve (ctx, pg)."""
    ctx = contexto(b, nivel, semente, tam); pg = pagina(ctx, erros); tv = nivel == 'baixo'
    if rede is not None: pg.on('requestfinished', lambda r: _anota(r, rede))
    U = f'http://localhost:{porta}/' + ('tv.html' if tv else 'online.html')
    pg.goto(f'http://localhost:{porta}/icon-192.png'); ajustes(pg, mapa, nivel, 'ffa' if tv else 'solo', robos)
    pg.goto(U if tv else U + '?criar=1&solo=1'); pg.wait_for_function("window.__AS && __AS.frames>1", timeout=90000)
    modelos_prontos(pg); pg.evaluate(SEM_ADAPT); pg.wait_for_timeout(1500)
    if tv:
        pg.evaluate("n=>__Q(`testMode=true; for(let i=0;i<${n};i++){ const p=H[i]; p.remote=true; if(i) p.connected=true; p.prof=AS.loadProfile(); p.name=p.prof.nome||('J'+i); setChar(p,p.prof.char); } matchStart();`)", telas)
    else:
        pg.wait_for_function("__AS.state==='lobby'", timeout=60000); pg.evaluate("n=>{__AS.SET.bots=n; document.getElementById('rstart').click()}", robos)
    pg.wait_for_function("__AS.state==='countdown'||__AS.state==='play'", timeout=60000)
    Q(pg, "countT=Math.min(countT,1.02)"); pg.wait_for_function("__AS.state==='play'", timeout=90000)
    if robos: congelar(pg)
    if pg.evaluate('__AS.map') != mapa: erros.append(f'mapa aberto: {pg.evaluate("__AS.map")}, pedido: {mapa}')
    return ctx, pg

def ir(pg, v, i=0):
    """[x,y,z,yaw,pitch] do jogador i, parado, sem dano e sem tremor"""
    pg.evaluate("""([i,v])=>{ const A=__AS, p=A.H[i]; p.pos.set(v[0],v[1],v[2]); p.vel.set(0,0); p.vy=0; p.shake=0; p.hp=100; p.inv=1e6; p.bob=0;
      if(i===(A.ME||0)){ A.LOCAL.yaw=v[3]; A.LOCAL.pitch=v[4]; } p.yaw=v[3]; p.pitch=v[4]; p.inp.yaw=v[3]; p.inp.pitch=v[4]; }""", [i, v])

def mirar(pg, liga=True):
    pg.evaluate("on=>{ const A=__AS,p=A.H[A.ME||0]; if(A.ROLE==='tv'){ p.adsT=on; return; } if((p.ads>.5)!==on) A.LOCAL.ctr.a++; }", liga)
    pg.wait_for_function(f"(__AS.H[__AS.ME||0].ads>.95)==={'true' if liga else 'false'}", timeout=90000)

def congelar(pg):
    """robôs parados e escondidos; robos_a_vista() os põe na frente da câmera"""
    pg.evaluate("window.__RB=__AS.AG.filter(a=>a.bot&&a.active); __RB.forEach(a=>{ a.bot=false; a.ai=null; a.inp.mx=a.inp.my=0; a.inp.f=false; a.active=false; a.body.visible=false; if(a.char) a.char.g.visible=false; a.pos.set(0,-60,0); })")

def robos_a_vista(pg, v, dists=(7, 9, 11, 14, 18), lados=(-1, 1.2, -.4, .8, 0)):
    """5 inimigos à frente do ponto v, de frente para a câmera"""
    pg.evaluate("""([v,D,L])=>{ const s=-Math.sin(v[3]),c=-Math.cos(v[3]); __RB.forEach((a,i)=>{ a.active=true; a.alive=true; a.hp=1e6; a.inv=0; a.body.visible=true; if(a.char) a.char.g.visible=true; a.vel.set(0,0); a.vy=0; a.yaw=v[3]+Math.PI; a.pitch=0;
      a.pos.set(v[0]+s*D[i]-c*L[i], v[1], v[2]+c*D[i]+s*L[i]); }); }""", [v, list(dists), list(lados)])
