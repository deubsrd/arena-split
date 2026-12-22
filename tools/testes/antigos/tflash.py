import asyncio
from playwright.async_api import async_playwright
# clarão: aparece ao atirar e apaga ao soltar (anfitrião)
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        ctx = await b.new_context(viewport={'width':960,'height':540}); await ctx.add_init_script("window.AS_PEER={host:'127.0.0.1',port:9000,path:'/',secure:false,config:{iceServers:[]}};")
        pg = await ctx.new_page(); errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)[:200])); U='http://localhost:8766/online.html'
        await pg.goto(U); await pg.evaluate("localStorage.setItem('as-gfx','baixo'); localStorage.setItem('as-set', JSON.stringify({map:'porto',bots:0,diff:'facil',time:600,kills:80})); localStorage.setItem('as-mode','solo')")
        await pg.goto(U+'?criar=1&solo=1'); await pg.wait_for_timeout(3500); await pg.evaluate("document.getElementById('rstart').click()"); await pg.wait_for_function("__AS.H[0].alive && __AS.state==='play' || __AS.H[0].shots>=0", timeout=60000); await pg.wait_for_timeout(26000)
        await pg.evaluate("(()=>{const A=__AS,m=A.H[0];A.giveWeapon(m,0,'rifle',{});A.setWeapon(m,'rifle');})()"); await pg.wait_for_timeout(2500)
        F="__AS.H[0].vm.rifle.userData.flash.visible"
        await pg.evaluate("(()=>{let n=0,k=0;const l=()=>{k++;if(%s)n++;window.__n=[n,k];requestAnimationFrame(l)};l();__AS.LOCAL.f=true})()"%F); await pg.wait_for_timeout(1500); await pg.evaluate("__AS.LOCAL.f=false")
        print('atirando: quadros com clarao/total', await pg.evaluate("__n"), 'tiros', await pg.evaluate("__AS.H[0].shots")); await pg.wait_for_timeout(1200)
        a=await pg.evaluate("__n"); await pg.wait_for_timeout(2500); c=await pg.evaluate("__n"); print('parado: quadros com clarao', c[0]-a[0], 'de', c[1]-a[1], 'flashT', await pg.evaluate("__AS.H[0].flashT"))
        await pg.screenshot(path='/home/claude/shots/flash_off.jpg'); await pg.evaluate("__AS.H[0].flashT=9"); await pg.wait_for_timeout(300); await pg.screenshot(path='/home/claude/shots/flash_on.jpg'); print(errs[:3]); await b.close()
asyncio.run(main())
