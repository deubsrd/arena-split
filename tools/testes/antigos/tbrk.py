import asyncio, sys, json
from playwright.async_api import async_playwright
PEER = "window.AS_PEER={host:'127.0.0.1',port:9000,path:'/',secure:false,config:{iceServers:[]}};"
MAP = sys.argv[1] if len(sys.argv) > 1 else 'campo'
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        ctxH = await b.new_context(viewport={'width':800,'height':450}); ctxC = await b.new_context(viewport={'width':800,'height':450})
        for c_ in (ctxH, ctxC):
            await c_.add_init_script(PEER); await c_.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(body=''))
        h = await ctxH.new_page(); c = await ctxC.new_page(); errs=[]
        h.on('pageerror', lambda e: errs.append('H '+str(e))); c.on('pageerror', lambda e: errs.append('C '+str(e)))
        for pg in (h, c):
            await pg.goto('http://localhost:8766/online.html')
            await pg.evaluate("localStorage.setItem('as-gfx','medio'); localStorage.setItem('as-set', JSON.stringify({map:'%s',bots:4,diff:'medio',time:300,kills:80})); localStorage.setItem('as-mode','ffa')" % MAP)
        await h.goto('http://localhost:8766/online.html'); await c.goto('http://localhost:8766/online.html')
        await h.wait_for_timeout(1500); await h.evaluate("document.getElementById('criar').click()"); await h.wait_for_timeout(2500)
        code = await h.evaluate("document.getElementById('rcode').textContent")
        await c.evaluate("document.getElementById('code').value='%s'; document.getElementById('entrar').click()" % code)
        await c.wait_for_timeout(5000); await h.evaluate("document.getElementById('rstart').click(); setInterval(()=>{const m=__AS.H[0]; if(m.alive){m.inv=99;m.hp=100}},100)"); await c.wait_for_timeout(8000)
        print('state', await h.evaluate("__AS.state"), await c.evaluate("__AS.state"))
        info = "(()=>{const C=__AS.CRATES; const k={}; C.forEach(c=>{const n=c.kind||'crate'; k[n]=k[n]||[0,0,0]; k[n][0]++; if(c.alive)k[n][1]++; if(c.open)k[n][2]++;}); return JSON.stringify(k)})()"
        print('host', await h.evaluate(info)); print('client', await c.evaluate(info))
        r = await h.evaluate("""(async()=>{ const A=__AS, me=A.H[0], D=A.CRATES.find(c=>c.kind==='door'), G=A.CRATES.find(c=>c.kind==='glass'); if(!D) return 'sem porta';
           me.pos.set(D.x + (D.w>D.d?0:1.2), D.y0, D.z + (D.w>D.d?1.2:0)); me.vel.set(0,0); me.inv=99; A.LOCAL.ctr.m++; await new Promise(r=>setTimeout(r,600)); const o1=D.open, off1=D.o.off;
           A.breakCrate(G, me); return JSON.stringify({open:o1, off:off1, hint: me.hint, glassAlive:G.alive}); })()""")
        print('porta/vidro', r); await h.wait_for_timeout(1200)
        print('client', await c.evaluate(info))
        await h.screenshot(path='/home/claude/shots/brk_host.jpg', quality=70)
        await h.wait_for_timeout(15000)
        print('depois de 15s (bots)', await h.evaluate(info), 'draw', await h.evaluate("JSON.stringify([__AS.renderer.info.render.calls, __AS.renderer.info.render.triangles])"))
        print('ERRS', errs[:6]); await b.close()
asyncio.run(main())
