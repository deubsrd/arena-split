import asyncio, sys, json
from playwright.async_api import async_playwright
PEER = "window.AS_PEER={host:'127.0.0.1',port:9000,path:'/',secure:false,config:{iceServers:[]}};"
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
            await pg.evaluate("localStorage.setItem('as-gfx','baixo'); localStorage.setItem('as-set', JSON.stringify({map:'campo',bots:4,diff:'dificil',time:300,kills:80})); localStorage.setItem('as-mode','teams')")
        await h.goto('http://localhost:8766/online.html'); await c.goto('http://localhost:8766/online.html')
        await h.wait_for_timeout(1500); await h.evaluate("document.getElementById('criar').click()"); await h.wait_for_timeout(2500)
        code = await h.evaluate("document.getElementById('rcode').textContent")
        await c.evaluate("document.getElementById('code').value='%s'; document.getElementById('entrar').click()" % code)
        await c.wait_for_timeout(5000); await h.evaluate("document.getElementById('rstart').click()"); await c.wait_for_timeout(8000)
        print('state', await h.evaluate("__AS.state"), await c.evaluate("__AS.state"))
        res = {}
        for cid in ['rainha','nordica','morena','tanque','vareta','bigode','albuquerque']:
            r = await h.evaluate("""(async(cid)=>{ const A=__AS, me=A.H[0]; A.setChar(me, cid); me.charId=cid; me.hp=100; me.alive=true; const out={};
              for (const k of ['q','e','x']) { me.ab.q=me.ab.e=0; me.ult=100; me.jamT=0; const b4=JSON.stringify([me.ab, me.ult]); try { A.opsUse(me,k); } catch(e) { out[k]='ERRO '+e.message; continue; }
                out[k]= k==='x' ? (me.ult===0?'ok':'nao') : (me.ab[k]>0?'ok':'nao'); await new Promise(r=>setTimeout(r,700)); }
              return out; })('%s')""" % cid)
            res[cid] = r
            await h.wait_for_timeout(2500)
        print(json.dumps(res))
        await h.wait_for_timeout(3000)
        print('host walls/zones', await h.evaluate("[__AS.WALLS.filter(w=>w.on).length, __AS.ZONES.filter(z=>z.on).length]"), 'client', await c.evaluate("[__AS.WALLS.filter(w=>w.on).length, __AS.ZONES.filter(z=>z.on).length]"))
        print('client me ab', await c.evaluate("JSON.stringify([__AS.H[__AS.ME].ab, __AS.H[__AS.ME].ult])"))
        # convidado usa a habilidade pelo teclado
        await c.evaluate("__AS.LOCAL.ctr.q++"); await c.wait_for_timeout(1500)
        print('client depois Q', await c.evaluate("JSON.stringify(__AS.H[__AS.ME].ab)"), 'host vê', await h.evaluate("JSON.stringify(__AS.H[1].ab)"))
        print('bots usaram', await h.evaluate("__AS.AG.filter(a=>a.bot&&a.active).map(a=>(a.abN|0)+'/'+(a.ultN|0)).join(' ')"))
        await h.screenshot(path='/home/claude/shots/ops_host.jpg', quality=70); await c.screenshot(path='/home/claude/shots/ops_client.jpg', quality=70)
        print('ERRS', errs[:6]); await b.close()
asyncio.run(main())
