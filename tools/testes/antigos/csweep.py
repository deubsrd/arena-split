import asyncio, sys
from playwright.async_api import async_playwright
J = lambda s: f"(()=>{{{s}}})()"
PEER = "window.AS_PEER={host:'127.0.0.1',port:9000,path:'/',secure:false,config:{iceServers:[]}};"
async def run(b, mp, md):
    ctxH = await b.new_context(viewport={'width':640,'height':360}); ctxC = await b.new_context(viewport={'width':640,'height':360})
    await ctxH.add_init_script(PEER); await ctxC.add_init_script(PEER)
    h = await ctxH.new_page(); c = await ctxC.new_page()
    errs=[]
    h.on('pageerror', lambda e: errs.append('HOST '+str(e).split('\n')[0]+' @ '+(str(e.stack).split('\n')[1].strip() if e.stack else '')))
    c.on('pageerror', lambda e: errs.append('CONV '+str(e).split('\n')[0]+' @ '+(str(e.stack).split('\n')[1].strip() if e.stack else '')))
    for pg in (h, c): await pg.goto('http://localhost:8766/online.html'); await pg.evaluate("localStorage.setItem('as-gfx','baixo'); localStorage.setItem('as-set', JSON.stringify({map:'%s',bots:2,diff:'medio',time:180,kills:20,split:'auto'})); localStorage.setItem('as-mode','%s')" % (mp, md))
    await h.goto('http://localhost:8766/online.html'); await c.goto('http://localhost:8766/online.html')
    await h.wait_for_timeout(2000)
    await h.evaluate("document.getElementById('criar').click()"); await h.wait_for_timeout(3000)
    code = await h.evaluate("document.getElementById('rcode').textContent")
    await c.evaluate("document.getElementById('code').value='%s'; document.getElementById('entrar').click()" % code)
    await c.wait_for_timeout(5000)
    await h.evaluate("document.getElementById('rstart').click()")
    await c.wait_for_timeout(5500)
    await c.bring_to_front(); await c.keyboard.down('KeyW'); await c.wait_for_timeout(1500); await c.keyboard.up('KeyW')
    await c.wait_for_timeout(6000)
    sc = await c.evaluate("document.getElementById('score').textContent.slice(0,50)")
    st = await c.evaluate("[__AS.state, __AS.mode, __AS.AG.filter(a=>a.active).length]")
    await h.evaluate("__AS.endMatch()"); await c.wait_for_timeout(1500)
    fim = await c.evaluate("[document.getElementById('winT').textContent, document.getElementById('ganho').textContent]")
    print(f"{md:6} {mp:10} conv={st} placar='{sc}' fim={fim}")
    for e in sorted(set(errs))[:5]: print('   ERRO', e)
    await ctxH.close(); await ctxC.close()
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        for x in sys.argv[1:]:
            mp, md = x.split(':'); await run(b, mp, md)
        await b.close()
asyncio.run(main())
