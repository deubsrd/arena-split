import asyncio
from playwright.async_api import async_playwright
PEER = "window.AS_PEER={host:'127.0.0.1',port:9000,path:'/',secure:false,config:{iceServers:[]}};"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        ctx = await b.new_context(viewport={'width':960,'height':540}); await ctx.add_init_script(PEER); await ctx.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(body=''))
        tv = await ctx.new_page(); errs=[]; tv.on('pageerror', lambda e: errs.append('TV '+str(e)))
        await tv.goto('http://localhost:8766/tv.html')
        await tv.evaluate("localStorage.setItem('as-set', JSON.stringify({map:'cidadela',bots:3,diff:'medio',time:360,kills:20,split:'auto'})); localStorage.setItem('as-mode','ffa'); localStorage.setItem('as-gfx','baixo')")
        await tv.goto("http://localhost:8766/tv.html"); await tv.wait_for_timeout(5000)
        code = await tv.evaluate("(document.body.innerText.match(/\\b(?=[A-Z0-9]*[0-9])[A-Z0-9]{5}\\b/g)||[]).join(',')")
        room = await tv.evaluate("__AS.room || ''")
        print('codes', code, 'room', room)
        cctx = await b.new_context(viewport={'width':844,'height':390}, is_mobile=True, has_touch=True); await cctx.add_init_script(PEER); await cctx.route('**/fonts.googleapis.com/**', lambda r: r.fulfill(body=''))
        c = await cctx.new_page(); c.on('pageerror', lambda e: errs.append('CEL '+str(e)))
        await c.goto('http://localhost:8766/c.html?s=' + (room or code.split(',')[0])); await c.wait_for_timeout(2500)
        await c.evaluate("document.getElementById('go') && document.getElementById('go').click()"); await c.wait_for_timeout(5000)
        print('tv H', await tv.evaluate("__AS.H.filter(p=>p.connected).length"))
        await tv.evaluate("__AS.matchStart()"); await tv.wait_for_timeout(7000)
        print('tv state', await tv.evaluate("__AS.state"))
        box = await c.evaluate("(()=>{const e=document.querySelector('[data-id=ab1]'); if(!e) return null; const r=e.getBoundingClientRect(); return [r.x+r.width/2, r.y+r.height/2, e.textContent]})()")
        print('botao ab1', box)
        if box: await c.touchscreen.tap(box[0], box[1])
        await c.wait_for_timeout(1500)
        print('tv ab jogador', await tv.evaluate("JSON.stringify(__AS.H.find(p=>p.connected).ab)"), 'btn', await c.evaluate("(document.querySelector('[data-id=ab1]')||{}).textContent"))
        await tv.screenshot(path='/home/claude/shots/tv_play.jpg', quality=70); await c.screenshot(path='/home/claude/shots/cel_play.jpg', quality=70)
        print('ERRS', errs[:6]); await b.close()
asyncio.run(main())
