import asyncio, sys, json
from playwright.async_api import async_playwright
PEER = "window.AS_PEER={host:'127.0.0.1',port:9000,path:'/',secure:false,config:{iceServers:[]}};"
SECS = int(sys.argv[1])
MON = """window.__an={}; window.__mx=0; setInterval(()=>{ const A=__AS; if(A.state!=='play') return; const hf=(A.CFG?A.CFG.half:60)+3; const add=k=>{__an[k]=(__an[k]||0)+1};
 A.AG.forEach(a=>{ if(!a.active) return; const p=a.pos; if(!isFinite(p.x+p.y+p.z+a.yaw+a.pitch)) add('NaN '+a.name); else if(a.alive){ if(p.y<-2) add('caiu '+a.name+' '+p.x.toFixed(0)+','+p.z.toFixed(0)); if(Math.abs(p.x)>hf||Math.abs(p.z)>hf) add('fora '+a.name); if(p.y>40) add('alto '+a.name); } });
 const me=A.H[A.ME]; if(me&&me.cam&&!isFinite(me.cam.rotation.y+me.cam.position.x)) add('camNaN'); if(me) __mx=Math.max(__mx, me.shake||0); }, 250);"""
BOT = """setInterval(()=>{ const A=__AS, L=A.LOCAL; if(A.state!=='play') return; L.mx=Math.random()*2-1; L.my=Math.random()<.8?1:-1; L.sp=Math.random()<.5; L.f=Math.random()<.4; L.yaw+=(Math.random()-.5)*1.2;
  const k=['j','q','e','x','c','g','t','r','s','m','h'][Math.random()*11|0]; if(Math.random()<.6) L.ctr[k]++; }, 450);"""
async def run(b, mp, md):
    ctxH = await b.new_context(viewport={'width':560,'height':320}); ctxC = await b.new_context(viewport={'width':560,'height':320})
    for c_ in (ctxH, ctxC):
        await c_.add_init_script(PEER); await c_.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(body=''))
    h = await ctxH.new_page(); c = await ctxC.new_page(); errs=[]
    h.on('pageerror', lambda e: errs.append('H '+str(e).split('\n')[0]+' @'+((e.stack or '').split('\n')[1:2] or [''])[0].strip()[-40:])); c.on('pageerror', lambda e: errs.append('C '+str(e).split('\n')[0]+' @'+((e.stack or '').split('\n')[1:2] or [''])[0].strip()[-40:]))
    for pg in (h, c):
        await pg.goto('http://localhost:8766/online.html')
        await pg.evaluate("localStorage.setItem('as-gfx','baixo'); localStorage.setItem('as-set', JSON.stringify({map:'%s',bots:5,diff:'dificil',time:300,kills:80})); localStorage.setItem('as-mode','%s'); const P=AS.defProfile(); P.char=['rainha','nordica','morena','tanque','vareta','bigode'][Math.random()*6|0]; localStorage.setItem('as-profile', JSON.stringify(P));" % (mp, md))
    await h.goto('http://localhost:8766/online.html'); await c.goto('http://localhost:8766/online.html')
    await h.wait_for_timeout(1500); await h.evaluate("document.getElementById('criar').click()"); await h.wait_for_timeout(2500)
    code = await h.evaluate("document.getElementById('rcode').textContent")
    await c.evaluate("document.getElementById('code').value='%s'; document.getElementById('entrar').click()" % code)
    await c.wait_for_timeout(5000); await h.evaluate("document.getElementById('rstart').click()"); await c.wait_for_timeout(6000)
    for pg in (h, c): await pg.evaluate(MON); await pg.evaluate(BOT)
    await h.evaluate("setInterval(()=>{ __AS.AG.forEach(a=>{ if(a.active) a.ult=100; }); }, 4000)")
    await c.wait_for_timeout(SECS * 1000)
    ah = json.loads(await h.evaluate("JSON.stringify(__an)")); ac = json.loads(await c.evaluate("JSON.stringify(__an)"))
    st = await h.evaluate("JSON.stringify([__AS.state, __AS.AG.filter(a=>a.active).map(a=>a.kills+'/'+a.deaths+'/'+(a.abN|0)+'/'+(a.ultN|0)).join(' ')])")
    print(f"{md:6} {mp:10} {st} shakeMax H {await h.evaluate('__mx.toFixed(2)')} C {await c.evaluate('__mx.toFixed(2)')}")
    if ah: print('   ANOM host', ah)
    if ac: print('   ANOM conv', ac)
    for e in sorted(set(errs))[:6]: print('   ERRO', e)
    await ctxH.close(); await ctxC.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        for x in sys.argv[2:]:
            mp, md = x.split(':'); await run(b, mp, md)
        await b.close()
asyncio.run(main())
