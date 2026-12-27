import asyncio, sys, json
from playwright.async_api import async_playwright
J = lambda s: f"(()=>{{{s}}})()"
async def run(b, mp, md, secs):
    pg = await b.new_page(viewport={'width':800,'height':450})
    errs=[]; pg.on('pageerror', lambda e: errs.append(str(e).split('\n')[0]+' @ '+str(e.stack).split('\n')[1].strip() if e.stack else str(e)))
    pg.on('console', lambda m: errs.append('console: '+m.text[:160]) if m.type=='error' and 'peerjs' not in m.text.lower() and 'Failed to load resource' not in m.text and 'ERR_' not in m.text else None)
    await pg.goto('http://localhost:8766/online.html')
    await pg.evaluate("localStorage.setItem('as-set', JSON.stringify({map:'%s',bots:4,diff:'medio',time:180,kills:20,split:'auto'})); localStorage.setItem('as-mode','%s'); localStorage.setItem('as-gfx','baixo')" % (mp, md))
    await pg.goto('http://localhost:8766/online.html?criar=1'); await pg.wait_for_timeout(6000)
    ev = lambda s: pg.evaluate(J(s))
    await ev("document.getElementById('rstart').click()"); await pg.wait_for_function("__AS.state==='play'", timeout=150000)
    await pg.wait_for_timeout(5000)
    p0 = await ev("return __AS.AG.filter(a=>a.bot&&a.active).map(a=>a.pos.toArray())")
    await ev("__AS.AG[0].inv = 99")
    await pg.wait_for_timeout(secs*1000)
    st = await ev("""const B=__AS.AG.filter(a=>a.bot&&a.active); return {state:__AS.state, alive:B.filter(a=>a.alive).length, n:B.length, kills:__AS.AG.reduce((s,a)=>s+(a.kills|0),0), deaths:__AS.AG.reduce((s,a)=>s+(a.deaths|0),0), shots:B.reduce((s,a)=>s+(a.shots|0),0), score:document.getElementById('score').textContent.slice(0,60), fps: __AS.frames}""")
    p1 = await ev("return __AS.AG.filter(a=>a.bot&&a.active).map(a=>a.pos.toArray())")
    import math
    moved = [round(math.dist(a,b),1) for a,b in zip(p0,p1)]
    await ev("__AS.endMatch()"); await pg.wait_for_timeout(700)
    win = await ev("const w=document.getElementById('winT'); return w?w.textContent:''")
    print(f"{md:6} {mp:10} st={st['state']} bots={st['alive']}/{st['n']} moved={moved} K={st['kills']} D={st['deaths']} tiros={st['shots']} placar='{st['score']}' fim='{win}'")
    for e in sorted(set(errs))[:5]: print('   ERRO', e)
    await pg.close()
async def main():
    secs = int(sys.argv[1]); pairs = sys.argv[2:]
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        for x in pairs:
            mp, md = x.split(':'); await run(b, mp, md, secs)
        await b.close()
asyncio.run(main())
