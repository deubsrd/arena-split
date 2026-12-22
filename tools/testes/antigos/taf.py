import asyncio
from playwright.async_api import async_playwright
PEER = "window.AS_PEER={host:'127.0.0.1',port:9000,path:'/',secure:false,config:{iceServers:[]}};"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        ctxH = await b.new_context(viewport={'width':640,'height':360}); ctxC = await b.new_context(viewport={'width':640,'height':360})
        for c_ in (ctxH, ctxC):
            await c_.add_init_script(PEER); await c_.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(body=''))
        h = await ctxH.new_page(); c = await ctxC.new_page(); errs=[]
        h.on('pageerror', lambda e: errs.append('H '+str(e))); c.on('pageerror', lambda e: errs.append('C '+str(e)))
        for pg in (h, c):
            await pg.goto('http://localhost:8766/online.html')
            await pg.evaluate("localStorage.setItem('as-gfx','baixo'); localStorage.setItem('as-set', JSON.stringify({map:'campo',bots:4,diff:'facil',time:300,kills:80})); localStorage.setItem('as-mode','teams')")
        await h.goto('http://localhost:8766/online.html'); await c.goto('http://localhost:8766/online.html')
        await h.wait_for_timeout(1500); await h.evaluate("document.getElementById('criar').click()"); await h.wait_for_timeout(2500)
        code = await h.evaluate("document.getElementById('rcode').textContent")
        await c.evaluate("document.getElementById('code').value='%s'; document.getElementById('entrar').click()" % code)
        await c.wait_for_timeout(5000); await h.evaluate("document.getElementById('rstart').click()"); await c.wait_for_timeout(7000)
        # liga pela tela de configurações no convidado
        await c.evaluate("openPause ? 0 : 0") if False else None
        await c.evaluate("document.getElementById('pause').classList.add('on'); document.getElementById('af').checked=true; document.getElementById('pok').click()")
        print('conv LOCAL.af', await c.evaluate("__AS.LOCAL.af"), 'salvo', await c.evaluate("JSON.parse(localStorage.getItem('as-ctl')).af"))
        SETUP = """(who)=>{ const A=__AS, me=A.H[who], foe=A.AG.find(a=>a.active&&a.team!==me.team&&!A.H.includes(a)), ally=A.AG.find(a=>a.active&&a!==me&&a.team===me.team);
          A.AG.forEach(a=>{ if(a.bot){ a.bot=false; a.ai=null; a.inp.mx=a.inp.my=0; a.inp.f=false; } a.inv=0; a.hp=100; a.alive=true; });
          me.pos.set(0,0,-38); me.vel.set(0,0); foe.pos.set(0,0,-30); foe.vel.set(0,0); if(ally&&ally!==A.H[1-who]) ally.pos.set(20,0,20); A.H[1-who].pos.set(-20,0,20); return [me.team, foe.team, foe.name]; }"""
        print('setup', await h.evaluate(SETUP, 1))
        T = """(async(who)=>{ const A=__AS; const s0=A.H[who].shots, t0=performance.now(); while(A.H[who].shots===s0 && performance.now()-t0<3000) await new Promise(r=>setTimeout(r,5)); return Math.round(performance.now()-t0); })"""
        await h.evaluate("__AS.AG.forEach(a=>{a.hp=1e6})")
        tk = asyncio.ensure_future(h.evaluate(T + '(1)')); await c.evaluate("__AS.LOCAL.yaw=Math.PI; __AS.LOCAL.pitch=0"); print('convidado: ms até o 1º tiro (fuzil)', await tk)
        await c.evaluate("__AS.LOCAL.yaw=0"); await c.wait_for_timeout(800)
        await c.evaluate("__AS.LOCAL.ctr.s++"); await c.wait_for_timeout(1500); p0 = await h.evaluate("[__AS.H[1].cur, __AS.H[1].shots]")
        await c.evaluate("__AS.LOCAL.yaw=Math.PI"); await c.wait_for_timeout(2500); p1 = await h.evaluate("__AS.H[1].shots"); print('convidado com', p0[0], '(semiautomática): tiros em 2,5 s =', p1 - p0[1], 'mira vermelha', await c.evaluate("__AS.H[__AS.ME].afOn"))
        await c.evaluate("__AS.LOCAL.yaw=0"); await c.wait_for_timeout(1500)
        s1 = await h.evaluate("__AS.H[1].shots"); await c.wait_for_timeout(1500); print('mirando para longe: novos tiros', await h.evaluate("__AS.H[1].shots") - s1)
        # anfitrião: desligado não atira; ligado atira; aliado na mira não atira
        print('setup host', await h.evaluate(SETUP, 0)); await h.evaluate("__AS.LOCAL.yaw=Math.PI; __AS.LOCAL.pitch=0; __AS.LOCAL.af=false"); await h.wait_for_timeout(1500)
        a0 = await h.evaluate("__AS.H[0].shots"); await h.evaluate("__AS.AG.forEach(a=>{a.hp=1e6})"); tk = asyncio.ensure_future(h.evaluate(T + '(0)')); await h.evaluate("__AS.LOCAL.af=true"); print('anfitrião: ms até o 1º tiro', await tk); await h.wait_for_timeout(2000); a1 = await h.evaluate("__AS.H[0].shots")
        await h.evaluate("(()=>{const A=__AS, me=A.H[0]; A.AG.forEach(a=>{ if(a.active&&a!==me&&a.team!==me.team) a.pos.set(30,0,30); }); const al=A.AG.find(a=>a.active&&a!==me&&a.team===me.team&&!A.H.includes(a)); al.pos.set(0,0,-30); al.alive=true; })()"); await h.wait_for_timeout(800)
        a2 = await h.evaluate("__AS.H[0].shots"); await h.wait_for_timeout(1500); a3 = await h.evaluate("__AS.H[0].shots")
        print('host desligado', a0, 'ligado +', a1 - a0, 'aliado na mira +', a3 - a2)
        print('ERRS', errs[:5]); await b.close()
asyncio.run(main())
