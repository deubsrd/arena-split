/* Arena Split — controles de toque na própria tela do jogo (modo online no celular).
   Usa o mesmo layout de botões e os mesmos ajustes salvos pelo controle (c.html). */
window.TC = (() => {
  'use strict';
  const store = (k, v) => { try { if (v === undefined) return JSON.parse(localStorage.getItem(k)); localStorage.setItem(k, JSON.stringify(v)); } catch (e) { return null; } };
  const DEF_CFG = { sens: 1.1, adsS: 0.7, acc: 0.8, gyroS: 1.2, gyro: false, inv: false, vibOn: true, adsHold: false, aa: .6, af: false, fixStick: false };
  const cfg = Object.assign({}, DEF_CFG, store('as-cfg') || {});
  const BTN = [ // id, rótulo, x, y (fração da tela), tamanho px — igual ao c.html
    ['fire', 'ATIRAR', .885, .72, 112], ['ads', 'MIRA', .885, .38, 64], ['jump', 'PULAR', .735, .88, 66],
    ['crouch', 'AGACHAR', .625, .9, 60], ['reload', 'RECAR.', .735, .6, 56], ['gren', 'GRANADA', .755, .33, 58],
    ['swap', 'TROCA', .955, .16, 50], ['fire2', 'ATIRAR', .1, .4, 84]
  ];
  const ROLE = { fire: 'f', fire2: 'f', ads: 'a', jump: 'j', crouch: 'c', reload: 'r', gren: 'g', swap: 's' };
  function defLayout() { const b = {}; BTN.forEach(([id, , x, y, s]) => b[id] = { x, y, s }); return { mirror: false, op: .85, fire2: false, b }; }
  function loadLayout() { const l = store('as-hud') || defLayout(); BTN.forEach(([id, , x, y, s]) => { if (!l.b[id]) l.b[id] = { x, y, s }; }); return l; }
  let L = loadLayout();

  const inp = { mx: 0, my: 0, sp: false, f: false, a: 0, ah: false, dx: 0, dy: 0, j: 0, r: 0, s: 0, c: 0, g: 0 };
  const touches = new Map(), R = 60;
  let on = false, adsOn = false, root = null, stick, knob, btns, zone;

  function build() {
    root = document.createElement('div'); root.id = 'tc';
    root.innerHTML = '<div id="tzone"><span>ANDAR · EMPURRE P/ CIMA = CORRER</span></div><div id="tstick"><div id="tknob"></div></div><div id="tbtns"></div>';
    document.body.appendChild(root);
    stick = root.querySelector('#tstick'); knob = root.querySelector('#tknob'); btns = root.querySelector('#tbtns'); zone = root.querySelector('#tzone');
    applyLayout();
  }
  const ex = id => { const b = L.b[id]; return L.mirror ? 1 - b.x : b.x; };
  function applyLayout() {
    if (!root) return;
    root.style.setProperty('--op', L.op);
    btns.innerHTML = BTN.filter(([id]) => id !== 'fire2' || L.fire2).map(([id, lab]) => `<div class="tcb" data-id="${id}">${lab}</div>`).join('');
    btns.querySelectorAll('.tcb').forEach(el => {
      const id = el.dataset.id, b = L.b[id];
      el.style.left = ex(id) * innerWidth + 'px'; el.style.top = b.y * innerHeight + 'px';
      el.style.width = el.style.height = b.s + 'px'; el.style.fontSize = Math.max(11, b.s * (id.startsWith('fire') ? .16 : .2)) + 'px';
    });
    zone.style.left = L.mirror ? '56%' : '0';
  }
  addEventListener('resize', applyLayout);
  // o editor de botões (c.html?edit=hud) roda em outra aba: quando salvar, atualiza aqui
  addEventListener('storage', e => {
    if (e.key === 'as-hud') { L = loadLayout(); applyLayout(); }
    if (e.key === 'as-cfg') Object.assign(cfg, store('as-cfg') || {});
  });
  addEventListener('focus', () => { L = loadLayout(); applyLayout(); });

  const inMoveZone = x => L.mirror ? x > innerWidth * .56 : x < innerWidth * .44;
  function btnAt(x, y) {
    let best = null, bd = 1e9;
    btns.querySelectorAll('.tcb').forEach(el => {
      const id = el.dataset.id, b = L.b[id], d = Math.hypot(x - ex(id) * innerWidth, y - b.y * innerHeight);
      if (d < b.s * .62 && d < bd) { bd = d; best = el; }
    });
    return best;
  }
  const fireHeld = () => { for (const t of touches.values()) if (t.role === 'f') return true; return false; };
  const skip = e => !on || (e.target && e.target.closest && e.target.closest('button,input,a,label,.ov,.screen'));
  function onStart(e) {
    if (skip(e)) return;
    e.preventDefault();
    for (const ch of e.changedTouches) {
      const x = ch.clientX, y = ch.clientY, el = btnAt(x, y);
      const t = { role: 'look', x, y, ox: x, oy: y, el: null };
      if (el) {
        t.el = el; t.role = ROLE[el.dataset.id]; el.classList.add('on');
        if (t.role === 'f') inp.f = true;
        else if (t.role === 'a') { if (cfg.adsHold) inp.ah = true; else inp.a++; }
        else inp[t.role]++;
      } else if (inMoveZone(x)) {
        t.role = 'move';
        if (cfg.fixStick) { t.ox = (L.mirror ? .84 : .16) * innerWidth; t.oy = .68 * innerHeight; }
        stick.style.display = 'block'; stick.style.left = t.ox + 'px'; stick.style.top = t.oy + 'px'; knob.style.transform = ''; stick.classList.remove('run');
      }
      touches.set(ch.identifier, t);
    }
  }
  function onMove(e) {
    if (!on || !touches.size) return;
    e.preventDefault();
    for (const ch of e.changedTouches) {
      const t = touches.get(ch.identifier); if (!t) continue;
      const x = ch.clientX, y = ch.clientY, dx = x - t.x, dy = y - t.y; t.x = x; t.y = y;
      if (t.role === 'move') {
        const vx = x - t.ox, vy = y - t.oy, l = Math.hypot(vx, vy), k = l > R ? R / l : 1;
        knob.style.transform = `translate(${vx * k}px,${vy * k}px)`;
        const run = l > R * 1.35 && vy < 0 && Math.abs(vx) < -vy * .8;
        stick.classList.toggle('run', run); inp.sp = run;
        const m = l / R, dead = .12;
        if (m < dead) inp.mx = inp.my = 0;
        else { const s = Math.min(1, (m - dead) / (1 - dead)) / l; inp.mx = vx * s; inp.my = -vy * s; }
      } else if (t.role === 'look' || t.role === 'f') {
        const sp = Math.hypot(dx, dy), accel = 1 + Math.min(2, sp / 22) * cfg.acc * .5;
        const k = 0.0042 * cfg.sens * accel * (adsOn ? cfg.adsS : 1);
        inp.dx += dx * k; inp.dy += dy * k * (cfg.inv ? -1 : 1);
      }
    }
  }
  function onEnd(e) {
    for (const ch of e.changedTouches) {
      const t = touches.get(ch.identifier); if (!t) continue;
      touches.delete(ch.identifier);
      if (t.role === 'move') { inp.mx = inp.my = 0; inp.sp = false; if (stick) stick.style.display = 'none'; }
      if (t.role === 'a' && cfg.adsHold) inp.ah = false;
      if (t.el) t.el.classList.remove('on');
    }
    inp.f = fireHeld();
  }
  document.addEventListener('touchstart', onStart, { passive: false });
  document.addEventListener('touchmove', onMove, { passive: false });
  document.addEventListener('touchend', onEnd, { passive: false });
  document.addEventListener('touchcancel', onEnd, { passive: false });

  function release() {
    touches.clear(); inp.mx = inp.my = 0; inp.sp = inp.f = inp.ah = false;
    if (stick) stick.style.display = 'none';
    if (btns) btns.querySelectorAll('.on').forEach(el => el.classList.remove('on'));
  }
  function show(v) {
    v = !!v; if (v === on) return;
    if (v && !root) build();
    on = v; if (root) root.style.display = v ? 'block' : 'none';
    if (!v) release(); else applyLayout();
  }
  function lit(id, v) { if (!root) return; const el = btns.querySelector(`[data-id="${id}"]`); if (el && el.classList.contains('lit') !== !!v) el.classList.toggle('lit', !!v); }

  /* giroscópio (opcional, ligado nos ajustes do controle) */
  let gyroOK = false;
  async function gyro() {
    if (!cfg.gyro) return;
    try { if (typeof DeviceMotionEvent !== 'undefined' && DeviceMotionEvent.requestPermission) gyroOK = (await DeviceMotionEvent.requestPermission()) === 'granted'; else gyroOK = true; } catch (e) { gyroOK = false; }
  }
  addEventListener('devicemotion', e => {
    if (!on || !cfg.gyro || !gyroOK || !e.rotationRate) return;
    const rr = e.rotationRate, dt = (e.interval || 16) > 1 ? (e.interval || 16) / 1000 : (e.interval || .016);
    const ang = (screen.orientation && screen.orientation.angle !== undefined) ? screen.orientation.angle : (window.orientation || 90);
    const s = (ang === 90) ? 1 : -1, k = cfg.gyroS * Math.PI / 180 * dt * (adsOn ? cfg.adsS : 1);
    inp.dx += -s * (rr.beta || 0) * k; inp.dy += s * (rr.gamma || 0) * k * (cfg.inv ? -1 : 1);
  });

  return {
    inp, cfg, show, lit, gyro,
    saveCfg() { store('as-cfg', cfg); },
    reload() { L = loadLayout(); Object.assign(cfg, store('as-cfg') || {}); applyLayout(); },
    get adsOn() { return adsOn; }, set adsOn(v) { adsOn = v; }
  };
})();
