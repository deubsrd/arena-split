/* Arena Split v4 — tela principal (host). Three.js + PeerJS. Até 6 jogadores na TV, bots, kits e personagens 3D */
(() => {
'use strict';
const PREFIX = 'arena-split-v1-';
const CFG = { kills: 20, time: 360, hp: 100, speed: 5.6, gravity: 22, jump: 7.6, eye: 1.6, eyeC: 1.05, r: 0.42, respawn: 3, half: 42 };
const WEAP = AS.WEAP;
const MAXH = 6;                                   // jogadores humanos (celulares)
const ICE = { iceServers: [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] },
  { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }
], sdpSemantics: 'unified-plan' };
// servidor de retransmissão (TURN) próprio: liga aparelhos em redes diferentes (4G, operadoras com CGNAT)
let turnReady = null;
function loadTurn() {
  if (turnReady) return turnReady;
  const T = window.AS_TURN || {};
  // 1º: TURN da Cloudflare (perto dos jogadores) gerado pelo próprio site; 2º: Metered, se configurado
  const cf = fetch('/api/turn', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).then(d => { if (d && Array.isArray(d.iceServers) && d.iceServers.length) { ICE.iceServers = d.iceServers.concat(ICE.iceServers.filter(s => String(s.urls).includes('stun'))); ICE.cf = 1; } }).catch(() => { });
  const to = new Promise(r => setTimeout(r, 2500));
  if (!T.app || !T.key) return (turnReady = Promise.race([cf, to]));
  turnReady = Promise.race([cf, to]).then(() => ICE.cf ? null : fetch(`https://${T.app}.metered.live/api/v1/turn/credentials?apiKey=${encodeURIComponent(T.key)}`)
    .then(r => r.json()).then(list => { if (Array.isArray(list) && list.length) ICE.iceServers = list.concat(ICE.iceServers.filter(s => String(s.urls).includes('stun'))); })
    .catch(() => { }));
  return turnReady;
}
loadTurn();
const TVM = !!window.AS_TV, STUB = {};
const $ = id => document.getElementById(id) || (STUB[id] || (STUB[id] = document.createElement('div')));
const UA = navigator.userAgent;
const isTV = /SMART-TV|SmartTV|Tizen|Web0S|webOS|NetCast|BRAVIA|HbbTV|AFT|CrKey|Android TV/i.test(UA);
const LIMIT = isTV ? 4 : 6;                       // telas simultâneas suportadas pelo aparelho
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hex = c => typeof c === 'string' ? parseInt(c.slice(1), 16) : c;
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.random() * a.length | 0];
const STATICRAY = [];

/* ================= áudio sintetizado ================= */
/* ================= áudio sintetizado ================= */
let AC = null, noiseBuf = null;
function audio() {
  if (!AC) {
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      noiseBuf = AC.createBuffer(1, AC.sampleRate * 1.2, AC.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { AC = null; }
  }
  if (AC && AC.state === 'suspended') AC.resume();
}
['keydown', 'pointerdown', 'click'].forEach(ev => addEventListener(ev, audio));
function noiseShot(out, t, base, len, vol, type = 'lowpass') {
  const s = AC.createBufferSource(); s.buffer = noiseBuf;
  const f = AC.createBiquadFilter(); f.type = type;
  f.frequency.setValueAtTime(base, t); f.frequency.exponentialRampToValueAtTime(120, t + len);
  const g = AC.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(f); f.connect(g); g.connect(out); s.start(t); s.stop(t + len + 0.02);
}
// saída por ambiente: 0 direto · 1 abafado (uma parede entre quem ouve e a fonte) · 2 dentro de prédio (rebatida curta)
const BUS = {};
function sfxBus(e) {
  if (!e) return AC.destination; if (BUS[e]) return BUS[e];
  const g = AC.createGain(); BUS[e] = g;
  if (e === 1) { const f = AC.createBiquadFilter(), v = AC.createGain(); f.type = 'lowpass'; f.frequency.value = 620; f.Q.value = .4; v.gain.value = .85; g.connect(f); f.connect(v); v.connect(AC.destination); return g; }
  g.connect(AC.destination); const f = AC.createBiquadFilter(), m = AC.createGain(); f.type = 'lowpass'; f.frequency.value = 1700; m.gain.value = .3; f.connect(m); m.connect(AC.destination);
  [.031, .047].forEach((s, i) => { const d = AC.createDelay(.2), fb = AC.createGain(); d.delayTime.value = s; fb.gain.value = .52 - i * .06; g.connect(d); d.connect(fb); fb.connect(d); d.connect(f); }); return g;
}
const AMBK = /^(shot|boom|flash|zip|knife|step|crate|glass|capsula|degrau|reload|empty|jet)/; let earIn = false, earT = 0;
function sfxAmb(kind, x, y, z) {
  if (!AC || AC.state !== 'running' || !AMBK.test(kind) || !MAPID) return 0; const src = GFX.FX.coberto(x, y, z); if (ROLE === 'tv') return src ? 2 : 0;
  const n = performance.now(), me = H[ME]; if (n > earT && me) { earT = n + 250; earIn = GFX.FX.coberto(me.pos.x, me.pos.y, me.pos.z); }
  return src === earIn ? (src ? 2 : 0) : 1;
}
function sfx(kind, vol = 1, amb = 0) {
  if (!AC || AC.state !== 'running' || vol < .02) return;
  const t = AC.currentTime, out = AC.createGain(); out.gain.value = vol; out.connect(sfxBus(amb));
  if (kind === 'capsula' || kind === 'degrau') {      // latão no piso · bota no degrau de metal
    (kind === 'capsula' ? [[4100, .05, .05], [5300, .04, .03]] : [[310, .09, .16], [740, .05, .07]]).forEach(([fq, len, v], i) => { const o = AC.createOscillator(), g = AC.createGain(), a = t + i * .012; o.type = 'triangle'; o.frequency.value = fq * (.92 + Math.random() * .16); g.gain.setValueAtTime(v, a); g.gain.exponentialRampToValueAtTime(.001, a + len); o.connect(g); g.connect(out); o.start(a); o.stop(a + len + .02); });
    if (kind === 'degrau') noiseShot(out, t, 700, .07, .2); return;
  }
  if (!amb && /^shot[0-6]$/.test(kind)) noiseShot(out, t + .05, 750, .5, .07);      // cauda do tiro a céu aberto
  const SH = { knife: [6000, .12, .25], flash: [5000, .5, .7], shot0: [2600, .12, .32], shot1: [3400, .14, .3], shot2: [1500, .35, .55], shot3: [3800, .08, .24], shot4: [1200, .6, .7], shot5: [2000, .17, .45], shot6: [700, .32, .55], step: [520, .06, .16], jet: [1800, 2.2, .5], boom: [700, 1.1, 1.1], zdie: [500, .25, .2], crate: [2200, .22, .35], zip: [5000, .5, .12] };
  if (SH[kind]) {
    const [b, l, v] = SH[kind]; noiseShot(out, t, b, l, v, kind === 'zip' || kind === 'knife' ? 'bandpass' : 'lowpass');
    if (kind === 'crate' || kind === 'zip' || kind === 'knife' || kind === 'flash' || kind === 'step' || kind === 'jet') return;
    const o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(kind === 'boom' ? 90 : 150, t); o.frequency.exponentialRampToValueAtTime(30, t + (kind === 'boom' ? .6 : .1));
    g.gain.setValueAtTime(kind === 'boom' ? .8 : .35, t); g.gain.exponentialRampToValueAtTime(0.001, t + (kind === 'boom' ? .7 : .12)); o.connect(g); g.connect(out); o.start(t); o.stop(t + .8);
    return;
  }
  if (kind === 'boing') { const o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(720, t + .25); g.gain.setValueAtTime(.3, t); g.gain.exponentialRampToValueAtTime(.001, t + .35); o.connect(g); g.connect(out); o.start(t); o.stop(t + .4); return; }
  const tones = { glass: [[2600, .03], [3400, .03], [2100, .05], [3900, .06]], abil: [[520, .05], [780, .06], [1040, .1]], ult: [[392, .1], [523, .1], [659, .1], [1046, .28]], hit: [[1400, .05]], head: [[1900, .05], [2400, .06]], kill: [[660, .09], [990, .16]], pick: [[880, .07], [1320, .1]], beep: [[600, .12]], go: [[1000, .3]], empty: [[220, .04]], reload: [[300, .05], [420, .05]], hurt: [[140, .12]], wave: [[392, .18], [523, .18], [659, .3]], groan: [[95, .35]], pin: [[2200, .03], [1800, .04]], armor: [[520, .06], [780, .06], [1040, .1]], heal: [[523, .1], [659, .1], [784, .15]], mine: [[1500, .05], [1500, .05]] }[kind];
  if (!tones) return;
  let at = t;
  tones.forEach(([fq, len]) => {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = (kind === 'hurt' || kind === 'groan') ? 'sawtooth' : 'square'; o.frequency.value = fq;
    if (kind === 'groan') o.frequency.linearRampToValueAtTime(70, at + len);
    g.gain.setValueAtTime(kind === 'groan' ? .07 : .12, at); g.gain.exponentialRampToValueAtTime(0.001, at + len);
    o.connect(g); g.connect(out); o.start(at); o.stop(at + len + .01); at += len * .9;
  });
}
// volume pelo ponto de vista mais próximo
/* ================= renderer e cena ================= */
const LOWGFX = isTV || matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window; // celular/TV: sem luzes dinâmicas
// serrilhado: em alto/ultra quem suaviza é o alvo do pós (4 amostras); pedir também na tela pagava duas vezes. No baixo fica sem, que é o nível para máquina fraca
const AA0 = (() => { const q = store('as-gfx'), a = (() => { try { return JSON.parse(store('as-gfxauto')).q; } catch (_) { return ''; } })(); return !isTV && !LOWGFX && (q === 'medio' || ((!q || q === 'auto') && a === 'medio')); })();
const renderer = new THREE.WebGLRenderer({ antialias: AA0, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
renderer.setScissorTest(true);
const GFX = window.GFX, ARQ = window.ARQ;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const SKY = 0xa9b8b0;
scene.background = new THREE.Color(SKY);
scene.fog = new THREE.Fog(SKY, 38, 110);
const hemi = new THREE.HemisphereLight(0xe8efe4, 0x4b4334, 0.85); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d6, 0.75); sun.position.set(18, 30, 10); scene.add(sun);
GFX.init({ renderer, scene, hemi, sun }); const PERF = window.PERF; PERF.init({ renderer });      // recorte, sombra única e controlador: gfx-perf.js
// mãos, pernas em 1ª pessoa e encaixe da arma: ver gfx-corpo.js
CORPO.init({ scene, camada: i => vmLayer(i), get escadas() { return LADDERS; }, get tirolesas() { return ZIPS; }, metaArma: k => MDL.ok && MDL.o['g_' + k] ? MDL.o['g_' + k].meta : null, alturaDe: p => AS.charById(p.charId).h / 1.8, som: p => { if (ROLE === 'tv' || p.i === ME) sfx('degrau', .55 + Math.random() * .2, sfxAmb('degrau', p.pos.x, p.pos.y, p.pos.z)); } });          // cor linear, céu, ambiente e materiais: ver gfx-core.js
const boomLight = new THREE.PointLight(0xffa040, 0, 24); boomLight.position.set(0, -10, 0); scene.add(boomLight); boomLight.visible = !LOWGFX;

const TXS = matchMedia('(pointer: coarse)').matches ? 1 : 2;      // no computador as texturas têm o dobro da resolução
function tex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w * TXS; c.height = h * TXS;
  const g = c.getContext('2d'); g.scale(TXS, TXS); draw(g, w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.anisotropy = TXS > 1 ? 4 : 1; t.encoding = THREE.sRGBEncoding;
  return t;
}
function vivid(hex) { return '#' + new THREE.Color(hex).getHexString(); }   // sem saturação extra (v16): a cor pedida é a cor usada
function noise(g, w, h, base, amt, n = 2500) {
  base = vivid(base);
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  // manchas grandes (umidade, desbotado)
  for (let i = 0; i < 9; i++) { const x = Math.random() * w, y = Math.random() * h, r = (w + h) * (.08 + Math.random() * .2), rg = g.createRadialGradient(x, y, 0, x, y, r), a = Math.random() < .45;
    rg.addColorStop(0, a ? 'rgba(255,255,255,.07)' : 'rgba(0,0,0,.09)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, w, h); }
  // grão fino
  const px = 1 / TXS, m = Math.round(n * 1.6 * TXS);
  for (let i = 0; i < m; i++) { const v = Math.random() * amt * .9 | 0; g.fillStyle = `rgba(${Math.random() < .55 ? '0,0,0' : '255,255,255'},${v / 255})`; g.fillRect(Math.random() * w, Math.random() * h, px * (1 + (Math.random() * 2 | 0)), px * (1 + (Math.random() * 2 | 0))); }
  // riscos e escorridos leves
  g.lineWidth = px;
  for (let i = 0; i < 14; i++) { const x = Math.random() * w, y = Math.random() * h, L = 6 + Math.random() * h * .3; g.strokeStyle = `rgba(0,0,0,${.03 + Math.random() * .05})`; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - .5) * 3, y + L); g.stroke(); }
}
const TX = {
  ground: tex(256, 256, (g, w, h) => { noise(g, w, h, '#77746a', 26, 5000); g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); }, 22, 22),
  wall: tex(256, 128, (g, w, h) => { noise(g, w, h, '#8b8778', 22); g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = 3; for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = (y / 32 % 2) * 32; x < w; x += 64) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 32); g.stroke(); } } }),
  crate: tex(128, 128, (g, w, h) => { noise(g, w, h, '#8a6a3c', 30, 800); g.strokeStyle = '#4e3a1d'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12); g.lineWidth = 9; g.beginPath(); g.moveTo(8, 8); g.lineTo(w - 8, h - 8); g.stroke(); }),
  crateB: tex(128, 128, (g, w, h) => { noise(g, w, h, '#a07a42', 30, 800); g.strokeStyle = '#5e4522'; g.lineWidth = 10; g.strokeRect(5, 5, w - 10, h - 10); g.beginPath(); g.moveTo(8, h - 8); g.lineTo(w - 8, 8); g.stroke(); g.fillStyle = 'rgba(0,0,0,.5)'; g.font = 'bold 22px sans-serif'; g.fillText('FRÁGIL', 26, 72); }),
  sand: tex(128, 64, (g, w, h) => { noise(g, w, h, '#a39265', 30, 600); g.strokeStyle = 'rgba(0,0,0,.22)'; for (let y = 0; y < h; y += 16) for (let x = (y / 16 % 2) * 16; x < w; x += 32) { g.beginPath(); g.ellipse(x + 16, y + 8, 15, 7, 0, 0, Math.PI * 2); g.stroke(); } }),
  plank: tex(128, 128, (g, w, h) => { noise(g, w, h, '#7a5a32', 26, 700); g.fillStyle = 'rgba(0,0,0,.3)'; for (let x = 0; x < w; x += 21) g.fillRect(x, 0, 2, h); }),
  dirt: tex(128, 128, (g, w, h) => { noise(g, w, h, '#7b6a48', 34, 2200); }),
  plaster: tex(128, 128, (g, w, h) => { noise(g, w, h, '#c9b99a', 18, 1500); g.fillStyle = 'rgba(80,60,40,.12)'; g.fillRect(0, h - 22, w, 22); }),
  roofC: tex(128, 128, (g, w, h) => { noise(g, w, h, '#5d5a52', 22, 1500); }),
  road: tex(128, 256, (g, w, h) => { noise(g, w, h, '#3b3c3a', 18, 2500); g.fillStyle = '#d8c45a'; g.fillRect(w / 2 - 3, 0, 6, h / 2); }, 1, 14),
  barrel: tex(64, 64, (g, w, h) => { noise(g, w, h, '#a3271c', 24, 300); g.fillStyle = '#e8c33a'; g.fillRect(0, 26, w, 12); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 6, w, 3); g.fillRect(0, h - 9, w, 3); }),
  conc: tex(128, 128, (g, w, h) => { noise(g, w, h, '#86847c', 20, 2200); g.strokeStyle = 'rgba(0,0,0,.18)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); }),
  mud: tex(256, 256, (g, w, h) => { noise(g, w, h, '#5d5236', 34, 5000); for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${40 + Math.random() * 40 | 0},${70 + Math.random() * 50 | 0},30,.35)`; g.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 8, 2 + Math.random() * 4); } }, 22, 22),
  bark: tex(64, 128, (g, w, h) => { noise(g, w, h, '#4e3f2c', 30, 900); g.fillStyle = 'rgba(0,0,0,.3)'; for (let x = 0; x < w; x += 9) g.fillRect(x + Math.random() * 3, 0, 2, h); }),
  straw: tex(128, 64, (g, w, h) => { noise(g, w, h, '#a48a4c', 30, 900); g.strokeStyle = 'rgba(60,40,10,.35)'; for (let i = 0; i < 90; i++) { const x = Math.random() * w; g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 6, h); g.stroke(); } }),
  sheet: tex(128, 128, (g, w, h) => { noise(g, w, h, '#ffffff', 14, 900); g.fillStyle = 'rgba(0,0,0,.16)'; for (let x = 0; x < w; x += 16) g.fillRect(x, 0, 5, h); }),
  grunge: tex(256, 256, (g, w, h) => { g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { const x = Math.random() * w, y = Math.random() * h, r = 20 + Math.random() * 70, rg = g.createRadialGradient(x, y, 0, x, y, r); rg.addColorStop(0, Math.random() < .6 ? 'rgba(0,0,0,.10)' : 'rgba(255,255,255,.12)'); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(0, 0, w, h); } for (let i = 0; i < 1400; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .035})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2); } g.strokeStyle = 'rgba(0,0,0,.06)'; for (let i = 0; i < 40; i++) { const x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - .5) * 40, y + (Math.random() - .5) * 40); g.stroke(); } }),
  pad: tex(64, 64, (g, w, h) => { g.fillStyle = '#1b2a10'; g.fillRect(0, 0, w, h); g.fillStyle = '#9fe04a'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(32, 8 + i * 16); g.lineTo(50, 22 + i * 16); g.lineTo(14, 22 + i * 16); g.fill(); } })
};
function contTex(col) {
  return tex(256, 128, (g, w, h) => { noise(g, w, h, col, 24, 1500); for (let x = 0; x < w; x += 12) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x, 0, 4, h); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + 5, 0, 2, h); } g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(0, 0, w, 6); g.fillRect(0, h - 6, w, 6); });
}
// lam: cor ou desenho próprio · surf: superfície do contrato GFX (textura definitiva quando existir; até lá, o desenho provisório)
const lam = o => GFX.lam(o), surf = (t, o) => GFX.mat(t, o), CONTCOL = ['#9a4034', '#3f687e', '#637247', '#b07640', '#80848a'], CARCOL = [0x8a2c22, 0x2a4c6e, 0xd0c8b0, 0x3d4a2a, 0x1f2124, 0x8d9094];
const M = {
  wall: surf('bloco', { map: TX.wall, tile: [4, 2] }), crate: lam({ map: TX.crate }), crateB: lam({ map: TX.crateB }), plank: surf('madeira', { mapCor: true, map: TX.plank, color: 0x8a6a46, tile: 2 }), sand: lam({ map: TX.sand }),
  tire: surf('borracha', { color: 0x262626 }), metal: surf('metal_pintado', { color: 0x5b5f55 }), ladder: lam({ color: 0xb8923a, roughness: .55 }), barrel: lam({ map: TX.barrel }),
  roof: surf('chapa', { color: 0x5d6650, side: THREE.DoubleSide }), dirt: surf('terra', { map: TX.dirt, tile: 4 }), plaster: surf('reboco', { map: TX.plaster, tile: 3 }), roofC: surf('concreto', { mapCor: true, map: TX.roofC, color: 0x6e6b64, tile: 4 }),
  road: lam({ map: TX.road }), pad: lam({ map: TX.pad, emissive: 0x2a4010 }), glass: lam({ color: 0x223040, roughness: .08 }), cable: new THREE.LineBasicMaterial({ color: 0x202020 }),
  cont: CONTCOL.map(c => lam({ map: contTex(c) })),
  car: CARCOL.map(c => lam({ color: c, roughness: .38 }))
};
M.sand.userData.tile = [2.4, 1.2];
let ground = null;
[[M.crate, 2], [M.crateB, 2], [M.sand, 3], [M.ladder, 1], [M.barrel, 1], [M.road, 0], [M.glass, 4], ...M.cont.map(m => [m, 1]), ...M.car.map(m => [m, 1])].forEach(([m, k]) => GFX.FX.TIPO.set(m, k));      // o que a bala levanta em cada um
const GMAT = { ground: surf('concreto_piso', { mapCor: true, map: TX.ground, tile: 4, color: 0x8a867a }), concrete: surf('concreto_piso', { map: TX.conc, tile: 4 }), mud: surf('terra', { map: TX.mud, tile: 4 }) };
TX.conc.repeat.set(1, 1); TX.ground.repeat.set(1, 1); TX.mud.repeat.set(1, 1); TX.road.repeat.set(1, 1);
// chão: plano em quadros de 2 m (a luz por vértice dos níveis leves precisa deles) com a textura em metros
function buildGround(D) {
  if (ground) { scene.remove(ground); ground.geometry.dispose(); }
  const S = CFG.half * 2 + 8, gm = GMAT[D.ground || 'ground'], n = Math.round(S / 2), g = new THREE.PlaneGeometry(S, S, n, n), uv = g.attributes.uv, k = S / gm.userData.tile[0];
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k);
  ground = new THREE.Mesh(g, gm); ground.rotation.x = -Math.PI / 2; scene.add(ground);
}
const MAPG = new THREE.Group(); scene.add(MAPG);

const OBS = [], RAYOBJ = [], STATIC = [], LADDERS = [], RAMPS = [], PADS = [], ZIPS = [], CRATES = [], BARRELS = [], LAMPS = [], ROADS = [];
const BOXG = new THREE.BoxGeometry(1, 1, 1);
/* ---------- objetos modelados no mapa (carros, contêineres, caixotes, sacos de areia...) ----------
   A colisão (OBS) é sempre a mesma, com ou sem o modelo carregado, para anfitrião e convidados nunca divergirem.
   O modelo é só a parte visível; os tiros testam caixas simples (rayBox), não a malha detalhada. */
const PROPMAT = lam({ vertexColors: true, map: TX.grunge }), PROPMAT2 = lam({ vertexColors: true }), HITMAT = new THREE.MeshBasicMaterial({ visible: false }), PROPGEO = {};
PROPMAT.userData.tile = [2.2, 2.2]; PROPMAT.userData.noBump = true;
const TRIM = { lite: surf('concreto', { color: 0xc2bdb0 }), dark: surf('concreto', { color: 0x4a4741 }), wood: surf('madeira', { color: 0x6a4c30 }), conc: surf('concreto', { mapCor: true, map: TX.conc, color: 0x9a978f, tile: 3 }), pipe: lam({ color: 0x8c8a84, roughness: .45, metalness: .3 }) };
const lowProps = () => TOUCH || isTV || ROLE === 'tv' || gfxApplied === 'baixo';
function mdl(name, x, y, z, ry = 0, tint = null, sx = 1, sy = sx, sz = sx, stat = true) {
  if (!MDL.ok) return null;
  const n = lowProps() && MDL.o['L' + name] ? 'L' + name : name; if (!MDL.o[n]) return null;
  const k = n + '|' + (tint == null ? '' : tint), geo = PROPGEO[k] || (PROPGEO[k] = mdlBuild([[n, null, tint]]));
  const m = new THREE.Mesh(geo, stat ? PROPMAT : PROPMAT2); m.position.set(x, y, z); m.rotation.y = ry; m.scale.set(sx, sy, sz); m.userData.mdl = true; m.userData.noRay = true;
  if (stat) { MAPG.add(m); STATIC.push(m); }
  return m;
}
// peça do cenário novo (cenario.glb, textura assada): só visual, entra na mesma malha estática do mapa. s = escala [x, y, z] ou número
function cmdl(name, x, y, z, ry = 0, s = 1, tint = null, lv = lowProps()) {
  if (!window.CEN || !CEN.tem(name, lv)) return false;
  CEN.pecas([[name, null]], tint, lv, /carro|picape|moto|empilh/.test(name)).forEach(m => { m.position.set(x, y, z); m.rotation.y = ry; if (Array.isArray(s)) m.scale.set(s[0], s[1], s[2]); else m.scale.setScalar(s); MAPG.add(m); STATIC.push(m); });
  return true;
}
const CENOK = n => !!(window.CEN && CEN.tem(n, false));
function rayBox(x, z, w, d, h, y0 = 0) { const m = new THREE.Mesh(BOXG, RAYMAT); m.scale.set(w, h, d); m.position.set(x, y0 + h / 2, z); m.userData.rayOnly = true; STATIC.push(m); return m; }
function obsBox(x, z, w, d, h, y0 = 0, snd) { const o = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, b: y0, t: y0 + h }; if (snd) o.snd = snd; OBS.push(o); return o; }
// enfeite sem colisão e fora do teste de tiro (moldura, rodapé, cano)
function deco(x, z, w, d, h, mat, y0 = 0) { const m = box(x, z, w, d, h, mat, y0, false); m.userData.noRay = true; return m; }
const hash2 = (x, z) => { const s = Math.sin(x * 12.9898 + z * 78.233) * 43758.5453; return s - Math.floor(s); };
// muro de sacos de areia empilhados no lugar da caixa com textura
function sandStack(x, z, w, d, h, y0) {      // fiadas travadas como tijolo: o saco (0,62 m no eixo X) deita ao longo do muro e encosta no vizinho e na fiada de baixo
  const saco = CENOK('c_saco'), low = lowProps(), alongX = w >= d, L = alongX ? w : d, T = alongX ? d : w, bl = Math.max(low ? 1 : .68, L / (low ? 10 : 18)), bh = Math.max(low ? .34 : .24, h / 6);
  const rows = Math.max(1, Math.round(h / bh)), across = !low && T > .75 ? 2 : 1, rh = h / rows, tw = T / across, n = Math.max(1, Math.round(L / bl)), sl = L / n;
  for (let r = 0; r < rows; r++) {
    const odd = r % 2 && n > 1, k = odd ? n + 1 : n;                                  // fiada ímpar: meio saco em cada ponta
    for (let i = 0; i < k; i++) for (let a = 0; a < across; a++) {
      const half = odd && (i === 0 || i === k - 1), len = half ? sl / 2 : sl, u = -L / 2 + (odd ? (i === 0 ? sl / 4 : i === k - 1 ? L - sl / 4 : i * sl) : (i + .5) * sl), v = -T / 2 + (a + .5) * tw;
      const j = hash2(x + u + r * 3.1, z + v + a * 1.7), px = alongX ? x + u : x + v, pz = alongX ? z + v : z + u;
      if (saco) { cmdl(j < .5 ? 'c_saco' : 'c_saco2', px, y0 + r * rh - (r ? rh * .10 : 0), pz, (alongX ? 0 : Math.PI / 2) + (j - .5) * .10 + (hash2(pz + r, px) < .5 ? Math.PI : 0), [len / .57 * 1.05, rh / .17 * (1.20 + j * .06), tw / .34 * (1.07 + j * .08)], null, true); continue; }      // centenas de sacos: malha de 135 triângulos em todos os níveis, o relevo vem da textura
      mdl('Lp_sandbag', px, y0 + r * rh - (r ? rh * .12 : 0), pz, (alongX ? 0 : Math.PI / 2) + (j - .5) * .09, null, len / .62 * 1.16, rh / .2 * (1.24 + j * .06), tw / .32 * (1.1 + j * .08));
    }
  }
  rayBox(x, z, w, d, h, y0);
}
function box(x, z, w, d, h, mat, y0 = 0, collide = true, stat = true) {
  if (MDL.ok && stat && h > .15) {      // saco de areia, caixote e contêiner feitos de caixa viram modelo (a colisão continua a mesma caixa)
    const ci = M.cont.indexOf(mat), kind = mat === M.sand ? (TOUCH && gfxApplied === 'baixo' ? 0 : 1) : mat === M.crate || mat === M.crateB ? 2 : ci >= 0 && Math.abs(h - 2.6) < .2 && Math.min(w, d) > 2 && Math.min(w, d) < 3 ? 3 : 0;
    if (kind) {
      const o = collide ? obsBox(x, z, w, d, h, y0, kind === 3 ? 'metal' : kind === 2 ? 'wood' : undefined) : null;
      if (kind === 1) sandStack(x, z, w, d, h, y0);
      else { if (kind === 2) mdl('p_crate', x, y0, z, 0, null, w, h, d); else mdl('p_container', x, y0, z, w > d ? Math.PI / 2 : 0, CONTCOL[ci], Math.min(w, d) / 2.44, h / 2.6, Math.max(w, d) / 6.1); rayBox(x, z, w, d, h, y0); }
      const r = new THREE.Object3D(); r.userData.o = o; return r;
    }
  }
  const m = new THREE.Mesh(BOXG, mat);
  m.scale.set(w, h, d); m.position.set(x, y0 + h / 2, z); MAPG.add(m);
  let o = null;
  if (collide) { o = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, b: y0, t: y0 + h }; OBS.push(o); }
  if (stat) STATIC.push(m); else RAYOBJ.push(m);
  m.userData.o = o;
  return m;
}
function texBox(x, z, w, d, h, mat, rx, ry, y0 = 0) { if (MDL.ok && (mat === M.sand || mat === M.crate || mat === M.crateB)) return box(x, z, w, d, h, mat, y0); return box(x, z, w, d, h, mat, y0); }   // textura em metros pelo mundo (rx, ry ficaram só por compatibilidade): nenhum material novo por chamada
function tireStack(x, z, n) {
  for (let i = 0; i < n; i++) {
    if (mdl('p_tire', x + (hash2(x, i) - .5) * .08, i * .4, z + (hash2(z, i) - .5) * .08, hash2(x + i, z) * 6, null, 1.24, 1.33, 1.24)) continue;
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.2, 6, 12), M.tire);
    t.rotation.x = Math.PI / 2; t.position.set(x, 0.2 + i * 0.4, z); MAPG.add(t); STATIC.push(t);
  }
  if (MDL.ok) rayBox(x, z, 1.1, 1.1, n * .4);
  OBS.push({ x0: x - .62, x1: x + .62, z0: z - .62, z1: z + .62, b: 0, t: n * 0.4 });
}
// complemento reto dos montantes quando a altura não fecha um módulo inteiro
function rayDeco(x, z, w, d, h, y0) { cmdl('c_cant', x, y0, z, 0, [w / .06, h, d / .06]); }
function ladder(x, z, dir, top, y0 = 0) {
  const along = dir[0] === 'x' ? 'z' : 'x', sgn = dir[1] === '+' ? 1 : -1, off = .08 * sgn;
  const px = dir[0] === 'x' ? x + off : x, pz = dir[0] === 'z' ? z + off : z;
  if (CENOK('c_escada')) {     // escada de marinheiro em aço: módulos de 0,36 m com o degrau na mesma altura de antes; o tiro testa as mesmas caixas
    const ry = dir === 'z+' ? Math.PI : dir === 'z-' ? 0 : dir === 'x+' ? -Math.PI / 2 : Math.PI / 2; let y = y0 + .3, n = 0;
    cmdl('c_escada_pe', px, y0, pz, ry);
    for (; y < top; y += .36, n++) { cmdl('c_escada', px, y - .155, pz, ry); if (n % 5 === 2) cmdl('c_escada_sup', px, y + .16, pz, ry); }
    const yt = y - .155, fal = top - yt; if (fal > .01) [-.3, .3].forEach(o => rayDeco(along === 'x' ? px + o : px, along === 'z' ? pz + o : pz, .03, .03, fal, yt));
    cmdl('c_escada_topo', px, top, pz, ry);
    [-.3, .3].forEach(o => rayBox(along === 'x' ? px + o : px, along === 'z' ? pz + o : pz, .07, .07, top - y0 + .9, y0));
    for (let y = y0 + .3; y < top; y += .36) rayBox(px, pz, along === 'x' ? .6 : .05, along === 'z' ? .6 : .05, .05, y);
  } else {
  [-.3, .3].forEach(o => { const ax = along === 'x' ? px + o : px, az = along === 'z' ? pz + o : pz; box(ax, az, .07, .07, top - y0 + .9, M.ladder, y0, false); });
  for (let y = y0 + .3; y < top; y += .36) box(px, pz, along === 'x' ? .6 : .05, along === 'z' ? .6 : .05, .05, M.ladder, y, false);
  }
  const vx0 = dir[0] === 'x' ? Math.min(x, x + .75 * sgn) : x - .45, vx1 = dir[0] === 'x' ? Math.max(x, x + .75 * sgn) : x + .45;
  const vz0 = dir[0] === 'z' ? Math.min(z, z + .75 * sgn) : z - .45, vz1 = dir[0] === 'z' ? Math.max(z, z + .75 * sgn) : z + .45;
  LADDERS.push(Object.defineProperty({ x0: vx0, x1: vx1, z0: vz0, z1: vz1, top, y0 }, 'vis', { value: { x: px, z: pz, nx: dir[0] === 'x' ? sgn : 0, nz: dir[0] === 'z' ? sgn : 0 } }));   // vis: só para desenhar mãos e pés
}
const BARG = new THREE.CylinderGeometry(.42, .42, 1.15, 12);
function barrel(x, z) {
  const v = mdl('p_barrel', 0, -.575, 0, hash2(x, z) * 6, null, 1, 1, 1, false);
  const m = new THREE.Mesh(BARG, v ? HITMAT : M.barrel); m.position.set(x, .575, z); MAPG.add(m); if (v) m.add(v);
  const o = { x0: x - .4, x1: x + .4, z0: z - .4, z1: z + .4, b: 0, t: 1.15 }; OBS.push(o);
  const b = { m, o, x, z, hp: 30, alive: true, t: 0 }; m.userData = { barrel: b }; RAYOBJ.push(m); BARRELS.push(b);
}
// caixote destrutível (quebra com tiro/explosão, solta destroços e às vezes um item)
function crate(x, z, s = 1.2, y0 = 0) {
  const v = mdl('p_crate', 0, -.5, 0, (hash2(x, z) * 4 | 0) * Math.PI / 2, null, 1, 1, 1, false);
  const m = new THREE.Mesh(BOXG, v ? HITMAT : M.crateB); m.scale.setScalar(s); m.position.set(x, y0 + s / 2, z); MAPG.add(m); if (v) m.add(v);
  const o = { x0: x - s / 2, x1: x + s / 2, z0: z - s / 2, z1: z + s / 2, b: y0, t: y0 + s }; OBS.push(o);
  const c = { m, o, x, z, y0, s, hp: 55, alive: true, t: 0 }; m.userData = { crate: c }; RAYOBJ.push(m); CRATES.push(c);
}
// rampa (cunha): sobe ao longo de 'axis' de h0 (no início) até h1 (no fim)
/* quebráveis (vidro, porta, tábua): uma caixa invisível para tiro/colisão + UMA malha instanciada por tipo (1 chamada de desenho por tipo).
   Ficam na lista CRATES para aproveitar dano, explosão, snapshot e renascimento dos caixotes. */
const INVMAT = new THREE.MeshBasicMaterial({ visible: false });
const BRKMAT = { glass: lam({ color: 0x9fc4d4, emissive: 0x0c1c26, transparent: true, opacity: .3, depthWrite: false, roughness: .05 }), door: surf('madeira', { color: 0x7d5230, vertexColors: true }), wood: surf('madeira', { color: 0xa8804e, vertexColors: true }) };
const BRKHP = { glass: 1, door: 110, wood: 75 }, BRKCOL = { glass: 0xcfeeff, door: 0x9a6230, wood: 0xb98a4e };
let BRKI = {};
const _bm = new THREE.Matrix4(), _bp = new THREE.Vector3(), _bq = new THREE.Quaternion(), _bqR = new THREE.Quaternion(0, Math.SQRT1_2, 0, Math.SQRT1_2), _bs = new THREE.Vector3();
function brk(kind, x, z, w, d, h, y0 = 0) {
  const m = new THREE.Mesh(BOXG, INVMAT); m.scale.set(w, h, d); m.position.set(x, y0 + h / 2, z); MAPG.add(m);
  const o = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, b: y0, t: y0 + h, see: kind === 'glass', soft: true }; OBS.push(o);
  const c = { m, o, x, z, y0, s: h, w, d, h, hp: BRKHP[kind], alive: true, t: 0, kind, open: false, ii: 0 }; m.userData = { crate: c }; RAYOBJ.push(m); CRATES.push(c); return c;
}
function brkFinish() {
  BRKI = {};
  for (const kind of ['glass', 'door', 'wood']) {
    const L = CRATES.filter(c => c.kind === kind); if (!L.length) continue;
    const im = new THREE.InstancedMesh(kind === 'glass' ? BOXG : ARQ.brkGeo(kind), BRKMAT[kind], L.length); im.frustumCulled = false; if (kind === 'glass') im.renderOrder = 3; MAPG.add(im); BRKI[kind] = im;
    L.forEach((c, i) => { c.ii = i; brkShow(c); });
  }
}
function brkShow(c) {
  c.o.off = !c.alive || c.open; let giro = false;   // giro: folha ao longo de z
  const im = BRKI[c.kind]; if (!im) return;
  if (!c.alive) { _bs.set(0, 0, 0); _bp.set(c.x, -20, c.z); }
  else if (c.open) { // porta aberta: gira 90 graus na dobradiça
    if (c.w > c.d) { giro = true; _bs.set(c.w, c.h, c.d); _bp.set(c.x - c.w / 2 + c.d / 2, c.y0 + c.h / 2, c.z + c.w / 2); }
    else { _bs.set(c.d, c.h, c.w); _bp.set(c.x + c.d / 2, c.y0 + c.h / 2, c.z - c.d / 2 + c.w / 2); }
  } else { giro = c.d > c.w; giro ? _bs.set(c.d, c.h, c.w) : _bs.set(c.w, c.h, c.d); _bp.set(c.x, c.y0 + c.h / 2, c.z); }
  im.setMatrixAt(c.ii, _bm.compose(_bp, giro ? _bqR : _bq, _bs)); im.instanceMatrix.needsUpdate = true;
}
function crateReset(c) { c.alive = true; c.open = false; c.hp = c.kind ? BRKHP[c.kind] : 55; if (c.kind) brkShow(c); else { c.m.visible = true; c.o.off = false; } }
function doorNear(p) { let best = null, bd = 2.3; for (const c of CRATES) { if (c.kind !== 'door' || !c.alive) continue; const d = Math.hypot(c.x - p.pos.x, c.z - p.pos.z); if (d < bd && Math.abs(c.y0 - p.pos.y) < 1.6) { bd = d; best = c; } } return best; }
function doorToggle(c, p) { c.open = !c.open; brkShow(c); sfxAt('crate', c.m.position, .35, p); if (!c.open) AG.forEach(a => { if (a.active && a.alive && a.pos.x > c.o.x0 - .4 && a.pos.x < c.o.x1 + .4 && a.pos.z > c.o.z0 - .4 && a.pos.z < c.o.z1 + .4) { c.open = true; brkShow(c); } }); }
// bots: abrem porta e arrebentam tábua/vidro que estiver no caminho
function botBreak(p, dt) {
  p.bbT = (p.bbT || 0) - dt; if (p.bbT > 0) return; p.bbT = .25;
  for (const c of CRATES) { if (!c.kind || !c.alive || c.open) continue; if (Math.abs(c.x - p.pos.x) > 1.6 + c.w / 2 || Math.abs(c.z - p.pos.z) > 1.6 + c.d / 2 || Math.abs(c.y0 - p.pos.y) > 1.6) continue;
    if (c.kind === 'door') doorToggle(c, p); else { c.hp -= 30; if (c.hp <= 0) breakCrate(c, p); } }
  for (const W of WALLS) if (W.on && Math.abs(W.x - p.pos.x) < 4.2 && Math.abs(W.z - p.pos.z) < 4.2 && enemiesOrAny(p)) wallHurt(W, 45, null);
}
const enemiesOrAny = () => true;
function ramp(x0, x1, z0, z1, axis, h0, h1, mat, vis) {   // vis: { base, susp, corrimao } só para o desenho
  const g = new THREE.BoxGeometry(1, 1, 1), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const vx = P.getX(i) + .5, vy = P.getY(i), vz = P.getZ(i) + .5;
    const t = axis === 'x' ? vx : vz, top = h0 + (h1 - h0) * t;
    P.setXYZ(i, x0 + vx * (x1 - x0), vy > 0 ? top : 0, z0 + vz * (z1 - z0));
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); MAPG.add(m); STATIC.push(m); m.userData.ramp = { x0, x1, z0, z1, axis, h0, h1, ...vis };
  RAMPS.push({ x0, x1, z0, z1, axis, h0, h1 });
}
function rampH(r, x, z) { const t = r.axis === 'x' ? (clamp(x, r.x0, r.x1) - r.x0) / (r.x1 - r.x0) : (clamp(z, r.z0, r.z1) - r.z0) / (r.z1 - r.z0); return r.h0 + (r.h1 - r.h0) * t; }
// trampolim
function pad(x, z, v, dx = 0, dz = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.95, 1.05, .18, 16), M.pad); m.position.set(x, .09, z); MAPG.add(m);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1, .07, 6, 20), lam({ color: 0x9fe04a, emissive: 0x3c6a12 })); ring.rotation.x = Math.PI / 2; ring.position.set(x, .2, z); MAPG.add(ring);
  PADS.push({ x, z, v, dx, dz, m, ring, t: 0 });
}
// tirolesa de A (alto) para B (baixo)
function zipline(ax, ay, az, bx, by, bz) {
  const a = new THREE.Vector3(ax, ay, az), b = new THREE.Vector3(bx, by, bz);
  const geo = new THREE.BufferGeometry().setFromPoints([a, b]); const l = new THREE.Line(geo, M.cable); MAPG.add(l);
  box(bx, bz, .25, .25, by + .4, M.metal, 0, true); // poste final
  const tag = new THREE.Mesh(new THREE.ConeGeometry(.22, .4, 4), lam({ color: 0xffb347, emissive: 0x553000 })); tag.rotation.x = Math.PI; tag.position.set(ax, ay - .9, az); MAPG.add(tag);
  ZIPS.push({ a, b, len: a.distanceTo(b), tag });
}
// cantoneira de aço entre dois pontos (só visual)
function barra(a, b, e = 1) {
  if (!CENOK('c_cant')) return; const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length();
  CEN.pecas([['c_cant', null]], null, lowProps()).forEach(m => { m.position.copy(A); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()); m.scale.set(e, L, e); MAPG.add(m); STATIC.push(m); });
}
// barra reta entre dois pontos no material pedido (só visual)
function haste(a, b, e, mat) {
  const A = new THREE.Vector3(...a), D = new THREE.Vector3(...b).sub(A), L = D.length(), m = new THREE.Mesh(BOXG, mat);
  m.position.copy(A).addScaledVector(D, .5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), D.normalize()); m.scale.set(e, L, e); m.userData.noRay = true; MAPG.add(m); STATIC.push(m); return m;
}
function tower(x, z, top, ladDir, y0 = 0) {
  const H = top - y0;
  const aco = CENOK('c_viga'), P4 = [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]], TV = [[-1.5, 0, .12, 3], [1.5, 0, .12, 3], [0, -1.5, 3, .12], [0, 1.5, 3, .12]];
  if (aco) {      // colunas em perfil H chumbadas, travessas e contraventos em cantoneira (os contraventos são só visuais)
    const n = Math.max(1, Math.round(H)), k = H / n;
    P4.forEach(([a, b]) => { obsBox(x + a, z + b, .3, .3, H, y0); rayBox(x + a, z + b, .3, .3, H, y0); cmdl('c_viga_pe', x + a, y0, z + b); for (let i = 0; i < n; i++) cmdl('c_viga', x + a, y0 + i * k, z + b, 0, [1, k, 1]); });
    TV.forEach(([a, b, w, d]) => { rayBox(x + a, z + b, w, d, .12, y0 + H * .45); const ex = w > d, L = 3; barra([x + (ex ? -L / 2 : a), y0 + H * .45 + .06, z + (ex ? b : -L / 2)], [x + (ex ? L / 2 : a), y0 + H * .45 + .06, z + (ex ? b : L / 2)], 1.9);
      [[y0 + .25, y0 + H * .45 - .05], [y0 + H * .45 + .2, top - .4]].forEach(([ya, yb]) => { if (yb - ya < .8) return; [1, -1].forEach(s => barra([x + (ex ? -s * L / 2 : a), ya, z + (ex ? b : -s * L / 2)], [x + (ex ? s * L / 2 : a), yb, z + (ex ? b : s * L / 2)], 1)); }); });
  } else {
  P4.forEach(([a, b]) => box(x + a, z + b, .3, .3, H, M.metal, y0));
  TV.forEach(([a, b, w, d]) => box(x + a, z + b, w, d, .12, M.metal, y0 + H * .45, false));
  }
  box(x, z, 3.6, 3.6, .3, M.plank, top - .3);
  const R = 1.75, Hh = 1.05;
  const sides = { 'x+': [R, 0, .15, 3.6], 'x-': [-R, 0, .15, 3.6], 'z+': [0, R, 3.6, .15], 'z-': [0, -R, 3.6, .15] };
  Object.entries(sides).forEach(([k, [a, b, w, d]]) => {
    if (k === ladDir) {
      if (w > d) { box(x - 1.2, z + b, 1.2, d, Hh, M.plank, top); box(x + 1.2, z + b, 1.2, d, Hh, M.plank, top); }
      else { box(x + a, z - 1.2, w, 1.2, Hh, M.plank, top); box(x + a, z + 1.2, w, 1.2, Hh, M.plank, top); }
    } else box(x + a, z + b, w, d, Hh, M.plank, top);
  });
  [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]].forEach(([a, b]) => { if (aco) { cmdl('c_viga', x + a, top, z + b, 0, [.4, 2.4, .4]); rayBox(x + a, z + b, .12, .12, 2.4, top); } else box(x + a, z + b, .12, .12, 2.4, M.metal, top, false); });
  box(x, z, 4.2, 4.2, .12, M.roof, top + 2.4, false);
  const lx = ladDir === 'x+' ? x + 1.8 : ladDir === 'x-' ? x - 1.8 : x, lz = ladDir === 'z+' ? z + 1.8 : ladDir === 'z-' ? z - 1.8 : z;
  ladder(lx, lz, ladDir, top, y0);
}
// parede reta com vãos (portas/janelas)
function wallLine(x0, z0, x1, z1, h, mat, gaps = [], y0 = 0, th = .3, vis) {   // vis: { out: lado de fora (+1/-1), cor, osb } só para o desenho
  const arq = ARQ.parede(x0, z0, x1, z1, h, mat, gaps, y0, th, vis);
  const horiz = Math.abs(z1 - z0) < 1e-6, len = horiz ? x1 - x0 : z1 - z0, low = [];
  const seg = (a, b, ya, yb) => { if (b - a < .05 || yb - ya < .05) return; const c = (a + b) / 2, L = b - a; if (ya === 0) low.push([c, L]); const m = horiz ? box(x0 + c, z0, L, th, yb - ya, mat, y0 + ya) : box(x0, z0 + c, th, L, yb - ya, mat, y0 + ya); if (arq) ARQ.esconde(m); };
  let pos = 0;
  gaps.slice().sort((a, b) => a.c - b.c).forEach(g => {
    const a = g.c - g.w / 2, b = g.c + g.w / 2;
    seg(pos, a, 0, h); if (g.y0 > 0) seg(a, b, 0, g.y0); if (g.y1 < h) seg(a, b, g.y1, h); pos = b;
  });
  seg(pos, len, 0, h);
  if (arq || h < 2 || len < 1.2) return;
  // acabamento: moldura em volta dos vãos, peitoril, rodapé e capa (sem colisão e fora do teste de tiro)
  const D = (c, L, hh, yy, mt, ex) => horiz ? deco(x0 + c, z0, L, th + ex, hh, mt, y0 + yy) : deco(x0, z0 + c, th + ex, L, hh, mt, y0 + yy);
  gaps.forEach(g => {
    if (g.w < .6) return; const door = g.y0 <= 0, big = g.w > 2.6, fm = big ? TRIM.dark : door ? TRIM.wood : TRIM.lite, fw = big ? .16 : .09, hh = g.y1 - g.y0;
    D(g.c - g.w / 2 - fw / 2 + .02, fw, hh + fw, g.y0, fm, .09); D(g.c + g.w / 2 + fw / 2 - .02, fw, hh + fw, g.y0, fm, .09);
    if (g.y1 < h - .02) D(g.c, g.w + fw * 2, fw, g.y1 - .02, fm, .09);
    if (!door) D(g.c, g.w + .26, .07, g.y0 - .07, TRIM.lite, .22);
  });
  if (TOUCH || !mat.map || th < .18 || th > .6) return;
  if (y0 === 0) low.forEach(([c, L]) => D(c, L, .3, 0, TRIM.conc, .07));
  if (h <= 4.5) D(len / 2, len + .04, .08, h, TRIM.conc, .1);
}
const DOOR = len => ({ c: len / 2, w: 1.5, y0: 0, y1: 2.3 }), WIN = (len, c) => ({ c: c === undefined ? len / 2 : c, w: 1.6, y0: 1.0, y1: 2.1 });
function house(cx, cz, w, d, h, door, opt = {}) {
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
  const g = side => side === door ? [DOOR(side[0] === 'z' ? w : d)] : (opt.noWin === side ? [] : [WIN(side[0] === 'z' ? w : d)]);
  const cor = [0xcfc4ab, 0xb7a98c, 0xa9b0a6, 0xc2a58c, 0xbfc0b8][hash2(cx + 3, cz) * 5 | 0], V = o => ({ out: o, cor, int: 0xbdb8ab });
  wallLine(x0, z0, x1, z0, h, M.plaster, g('z-'), 0, .3, V(-1)); wallLine(x0, z1, x1, z1, h, M.plaster, g('z+'), 0, .3, V(1));
  wallLine(x0, z0 + .15, x0, z1 - .15, h, M.plaster, g('x-'), 0, .3, V(-1)); wallLine(x1, z0 + .15, x1, z1 - .15, h, M.plaster, g('x+'), 0, .3, V(1));
  [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].forEach(([x, z]) => ARQ.cunhal(x, z, 0, h, 'reboco', ARQ.mul(ARQ.C('reboco', cor), .8)));
  if (!opt.hole) ARQ.forro(x0 + .15, x1 - .15, z0 + .15, z1 - .15, h);
  if (!opt.plain) ['z-', 'z+', 'x-', 'x+'].forEach(side => {   // porta que abre e vidro nas janelas
    const len = side[0] === 'z' ? w : d, isDoor = side === door; if (!isDoor && opt.noWin === side) return;
    const G = isDoor ? DOOR(len) : WIN(len), th = isDoor ? .12 : .06, hh = G.y1 - G.y0;
    if (side[0] === 'z') brk(isDoor ? 'door' : 'glass', x0 + G.c, side === 'z-' ? z0 : z1, G.w, th, hh, G.y0);
    else brk(isDoor ? 'door' : 'glass', side === 'x-' ? x0 : x1, z0 + .15 + G.c, th, G.w, hh, G.y0);
  });
  if (MDL.ok && !opt.plain && !TOUCH) {
    const r = hash2(cx, cz), sides = ['z-', 'z+', 'x-', 'x+'].filter(k => k !== door), sd = sides[r * sides.length | 0], off = (sd[0] === 'z' ? w : d) * .32 * (r > .5 ? 1 : -1), ya = Math.min(h - .8, 2.25);
    if (sd === 'z-') mdl('p_ac', cx + off, ya, z0 - .17, 0); else if (sd === 'z+') mdl('p_ac', cx + off, ya, z1 + .17, Math.PI); else if (sd === 'x+') mdl('p_ac', x1 + .17, ya, cz + off, -Math.PI / 2); else mdl('p_ac', x0 - .17, ya, cz + off, Math.PI / 2);
    ARQ.cano({ O: [r > .5 ? x0 - .15 : x1 + .15, 0, r > .25 && r < .75 ? z0 + .4 : z1 - .4], U: ARQ.Z, N: r > .5 ? ARQ.neg(ARQ.X) : ARQ.X }, 0, .08, h);             // cano de descida da calha
    const ds = door[0] === 'z' ? [cx, door === 'z-' ? z0 - .32 : z1 + .32, 1.9, .5] : [door === 'x-' ? x0 - .32 : x1 + .32, cz, .5, 1.9]; deco(ds[0], ds[1], ds[2], ds[3], .06, TRIM.conc);
  }
  const hl = opt.hole;
  if (!hl) { ARQ.laje(box(cx, cz, w + .3, d + .3, .3, M.roofC, h)); if (!opt.parapet) deco(cx, cz, w + .5, d + .5, .08, TRIM.conc, h + .16); }
  else { // laje com abertura para a rampa
    const X0 = x0 - .15, X1 = x1 + .15, Z0 = z0 - .15, Z1 = z1 + .15;
    box((X0 + X1) / 2, (Z0 + hl.z0) / 2, X1 - X0, hl.z0 - Z0, .3, M.roofC, h);
    box((X0 + X1) / 2, (hl.z1 + Z1) / 2, X1 - X0, Z1 - hl.z1, .3, M.roofC, h);
    box((X0 + hl.x0) / 2, (hl.z0 + hl.z1) / 2, hl.x0 - X0, hl.z1 - hl.z0, .3, M.roofC, h);
    box((hl.x1 + X1) / 2, (hl.z0 + hl.z1) / 2, X1 - hl.x1, hl.z1 - hl.z0, .3, M.roofC, h);
  }
  if (opt.parapet) { const t = h + .3; wallLine(x0, z0, x1, z0, 1, M.plaster, [], t, .2, V(1)); wallLine(x0, z1, x1, z1, 1, M.plaster, [], t, .2, V(1)); wallLine(x0, z0, x0, z1, 1, M.plaster, opt.parapetGap === 'x-' ? [{ c: d / 2, w: 1.2, y0: 0, y1: 1 }] : [], t, .2, V(1)); wallLine(x1, z0, x1, z1, 1, M.plaster, opt.parapetGap === 'x+' ? [{ c: d / 2, w: 1.2, y0: 0, y1: 1 }] : [], t, .2, V(1)); }
}
function car(x, z, alongX, mi) {
  const L = 4.2, W = 1.8, c = mi % CARCOL.length, pick = mi % 4 === 3, bt = pick ? 1.05 : 1.03, ct = pick ? 1.57 : 1.47, cl = pick ? 1.45 : 2.1, co = pick ? -.22 : .13;
  // colisão: corpo baixo + cabine (dá para atirar por cima do capô)
  if (alongX) { obsBox(x, z, L, W, bt, 0, 'metal'); obsBox(x - co, z, cl, W - .2, ct - bt, bt, 'metal'); } else { obsBox(x, z, W, L, bt, 0, 'metal'); obsBox(x, z - co, W - .2, cl, ct - bt, bt, 'metal'); }
  if (cmdl(pick ? 'c_picape' : 'c_carro', x, 0, z, alongX ? -Math.PI / 2 : Math.PI, 1, CARCOL[c]) || mdl(pick ? 'p_pickup' : 'p_car', x, 0, z, alongX ? -Math.PI / 2 : Math.PI, CARCOL[c])) {
    if (alongX) { rayBox(x, z, L, W, bt - .3, .3); rayBox(x - co, z, cl, W - .25, ct - bt, bt); } else { rayBox(x, z, W, L, bt - .3, .3); rayBox(x, z - co, W - .25, cl, ct - bt, bt); }
    return;
  }
  const m = M.car[c];
  if (alongX) { box(x, z, L, W, bt - .3, m, .3, false); box(x - co, z, cl, W - .2, ct - bt, m, bt, false); box(x - co, z, cl + .05, W - .3, (ct - bt) * .7, M.glass, bt + .05, false); }
  else { box(x, z, W, L, bt - .3, m, .3, false); box(x, z - co, W - .2, cl, ct - bt, m, bt, false); box(x, z - co, W - .3, cl + .05, (ct - bt) * .7, M.glass, bt + .05, false); }
  [[-1.3, -.85], [1.3, -.85], [-1.3, .85], [1.3, .85]].forEach(([a, b]) => { const wh = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, .25, 10), M.tire); wh.rotation[alongX ? 'x' : 'z'] = Math.PI / 2; wh.position.set(x + (alongX ? a : b), .35, z + (alongX ? b : a)); MAPG.add(wh); STATIC.push(wh); });
}
function container(x, z, alongX, stack, ci) {
  const w = alongX ? 6.1 : 2.45, d = alongX ? 2.45 : 6.1;
  box(x, z, w, d, 2.6, M.cont[ci % M.cont.length]);
  if (stack) box(x, z, w, d, 2.6, M.cont[(ci + 1) % M.cont.length], 2.6);
}
function roadStrip(x, z, w, d) { ROADS.push([x, z, w, d]); const g = new THREE.PlaneGeometry(w, d, Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(d / 2))), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * d / 6); const m = new THREE.Mesh(g, M.road); m.rotation.x = -Math.PI / 2; m.position.set(x, .02, z); MAPG.add(m); }

/* ---------- peças dos outros mapas (materiais criados só quando o mapa usa) ---------- */
const WATERS = [];
function sheetM(col) { return surf('chapa', { map: TX.sheet, color: col, tile: 3 }); }
const MMF = {
  conc: () => surf('concreto', { map: TX.conc, tile: 4 }),
  shed: () => sheetM(0x7d8a90), shedB: () => sheetM(0x3d5a78), shedR: () => sheetM(0x8a3a2a),
  rack: () => surf('metal_pintado', { color: 0xb85a22 }), rackB: () => surf('metal_pintado', { color: 0x315a8c }),
  yellow: () => surf('metal_pintado', { color: 0xc4962a }), hull: () => surf('metal_pintado', { color: 0x6a2a24, tile: 6 }), hullD: () => surf('metal_pintado', { color: 0x2a2a2c, tile: 6 }),
  white: () => surf('metal_pintado', { color: 0xc8c6be, tile: 4 }), tank: () => surf('metal_pintado', { color: 0xb8b8b2, tile: 3 }), dark: () => surf('metal_pintado', { color: 0x3a3a38 }),
  bark: () => surf('casca', { map: TX.bark }), straw: () => lam({ map: TX.straw, side: THREE.DoubleSide }),
  mudb: () => surf('lama', { color: 0x5a4a36 }), pad: () => surf('concreto', { color: 0x74756e }), mark: () => lam({ color: 0xd8d2b8 }),
  water: () => window.NAT ? NAT.aguaMat(0x67705a, .88, .35, [.006, .03]) : lam({ color: 0x2c4442, roughness: .08 }), sea: () => window.NAT ? NAT.aguaMat(0x44687a, 1, .8, [.02, .012]) : lam({ color: 0x24404e, roughness: .16 }),
  lampOn: () => { const m = new THREE.MeshBasicMaterial({ color: 0xfff2dc }); m.color.multiplyScalar(5); return m; },   // acima de 1: estoura e brilha
  fence: () => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.strokeStyle = '#b4b8b2'; g.lineWidth = 2; for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; const m = lam({ map: t, alphaTest: .4, side: THREE.DoubleSide, roughness: .5 }); m.userData.noBump = true; return m; },
  pool: () => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,.85)'); gr.addColorStop(.45, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c); }
};
const MMC = {}; const MM = k => MMC[k] || (MMC[k] = MMF[k]());
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// objetos soltos (aqui ficam parados: só enfeite que segura bala)
const PM = { cone: lam({ color: 0xe2571c }), bucket: lam({ color: 0x8c9196 }), box: lam({ color: 0xa57b4b }), jerry: lam({ color: 0x4b5b2b }), drum: lam({ color: 0x2457a3 }) };
const PGEO = { bucket: new THREE.CylinderGeometry(.17, .14, .34, 10), drum: new THREE.CylinderGeometry(.3, .3, .9, 12), cone: new THREE.ConeGeometry(.19, .6, 10), tire: new THREE.TorusGeometry(.34, .12, 6, 12) };
const PROPMDL = { cone: ['p_cone', .6], bucket: ['p_bucket', .34], box: ['p_box', .4], jerry: ['p_jerry', .46], drum: ['p_drum', .9], pallet: ['p_pallet', .14], tire: ['p_tire', .3], sack: ['p_sandbag', .2] };
function prop(kind, x, z, y0 = 0, ry = 0, opt) {
  if (opt && (isTV || matchMedia('(pointer: coarse)').matches)) return;
  const bx = (w, h, d, mat, yy = 0) => { const m = new THREE.Mesh(BOXG, mat); m.scale.set(w, h, d); m.position.set(x, y0 + yy + h / 2, z); m.rotation.y = ry; MAPG.add(m); STATIC.push(m); return m; };
  const cy = (geo, mat, h) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y0 + h / 2, z); MAPG.add(m); STATIC.push(m); return m; };
  let t = 0; const P = PROPMDL[kind];
  if (P && mdl(P[0], x, y0, z, ry + (kind === 'sack' ? Math.PI / 2 : 0))) { t = P[1]; if (t > .3) rayBox(x, z, kind === 'drum' ? .58 : .45, kind === 'drum' ? .58 : .45, t, y0); }
  else if (kind === 'cone') { cy(PGEO.cone, PM.cone, .6); t = .6; }
  else if (kind === 'bucket') { cy(PGEO.bucket, PM.bucket, .34); t = .34; }
  else if (kind === 'box') { bx(.56, .4, .42, PM.box); t = .4; }
  else if (kind === 'jerry') { bx(.2, .46, .34, PM.jerry); t = .46; }
  else if (kind === 'drum') { cy(PGEO.drum, PM.drum, .9); t = .9; }
  else if (kind === 'pallet') { bx(1.2, .14, 1, M.plank); t = .14; }
  else if (kind === 'tire') { const m = cy(PGEO.tire, M.tire, .24); m.rotation.x = Math.PI / 2; t = .24; }
  else if (kind === 'sack') { bx(.6, .2, .36, M.sand); t = .2; }
  if (t > .3) { const r = kind === 'drum' ? .3 : .25; OBS.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, b: y0, t: y0 + t }); }
}
const lightCap = () => LOWGFX ? 0 : 4;
// mancha de luz no chão (barata: soma cor) e, se couber, uma luz de verdade
function lightPool(x, y, z, size, col, op = .5) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: MM('pool'), color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: op * .3 }));   // some luz linear: precisa de bem menos que antes
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + .03, z); MAPG.add(m);
}
function realLight(x, y, z, col, dist, k = 1.2) { if (LAMPS.length >= lightCap()) return; const L = new THREE.PointLight(col, k, dist, 2); L.userData.k = k; L.position.set(x, y, z); MAPG.add(L); LAMPS.push(L); }
// poste de luz: braço para (ax, az)
function lamp(x, z, h = 6, ax = 0, az = 1, col = 0xffd9a0, pool = 8) {
  box(x, z, .16, .16, h, MM('dark'), 0, true);
  const hx = x + ax * 1.2, hz = z + az * 1.2;
  box(x + ax * .6, z + az * .6, ax ? 1.2 : .1, az ? 1.2 : .1, .1, MM('dark'), h - .1, false);
  box(hx, hz, .55, .55, .14, MM('dark'), h - .22, false);
  const b = new THREE.Mesh(BOXG, MM('lampOn')); b.scale.set(.42, .04, .42); b.position.set(hx, h - .24, hz); MAPG.add(b);
  lightPool(hx, 0, hz, pool, col); realLight(hx, h - .6, hz, col, pool * 2.2);
}
// luminária de teto (galpão)
function ceilLight(x, z, y, col = 0xe8f0ff, pool = 9) {
  ARQ.luminaria(x, y - 1.12, z);
  lightPool(x, 0, z, pool, col, .4); realLight(x, y - .6, z, col, pool * 2, 1.4);
}
// cerca de tela: segura gente e objetos, mas tiro passa
function fence(x0, z0, x1, z1, h = 2.4) {
  const horiz = Math.abs(z1 - z0) < 1e-6, len = horiz ? Math.abs(x1 - x0) : Math.abs(z1 - z0), n = Math.max(1, Math.round(len / 3));
  for (let i = 0; i <= n; i++) { const t = i / n; ARQ.esconde(box(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, .1, .1, h, MM('dark'), 0, false)); }
  ARQ.esconde(box((x0 + x1) / 2, (z0 + z1) / 2, horiz ? len : .06, horiz ? .06 : len, .06, MM('dark'), h - .06, false));
  const g = new THREE.PlaneGeometry(len, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 1.2, uv.getY(i) * h / 1.2);
  const m = new THREE.Mesh(g, MM('fence')); m.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2); if (!horiz) m.rotation.y = Math.PI / 2; m.userData.noRay = true; MAPG.add(m); STATIC.push(m);
  ARQ.cerca(x0, z0, x1, z1, h);
  const e = .06; OBS.push({ x0: Math.min(x0, x1) - (horiz ? 0 : e), x1: Math.max(x0, x1) + (horiz ? 0 : e), z0: Math.min(z0, z1) - (horiz ? e : 0), z1: Math.max(z0, z1) + (horiz ? e : 0), b: 0, t: h, snd: 'metal' });
}
// estante de paletes: colunas, vigas e prateleiras (os objetos em cima caem com tiro)
function rack(x, z, len, alongX, mat = 'rack') {
  const d = 1.1, lv = [.12, 1.45, 2.78], H = 3.3, n = Math.max(2, Math.round(len / 2.7) + 1), k0 = STATIC.length;
  for (let i = 0; i < n; i++) { const t = -len / 2 + len * i / (n - 1); [-1, 1].forEach(s => box(alongX ? x + t : x + s * d / 2, alongX ? z + s * d / 2 : z + t, .09, .09, H, MM(mat), 0, true)); }
  lv.forEach(y => box(x, z, alongX ? len : d, alongX ? d : len, .1, M.plank, y, true));
  lv.slice(1).forEach(y => [-1, 1].forEach(s => box(alongX ? x : x + s * d / 2, alongX ? z + s * d / 2 : z, alongX ? len : .08, alongX ? .08 : len, .12, MM(mat), y - .12, false)));
  for (let i = k0; i < STATIC.length; i++) ARQ.esconde(STATIC[i]);
  ARQ.estante(x, z, len, alongX, d, lv, H, n, MM(mat)._col.getHex());
  return lv.map(y => y + .1);
}
// galpão: paredes de chapa com vãos e telhado
function shed(cx, cz, w, d, h, mat, gaps = {}, roof = true, vis) {
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, V = { nada: true };      // as caixas ficam para tiro e colisão; o desenho é de ARQ.galpao
  wallLine(x0, z0, x1, z0, h, mat, gaps['z-'] || [], 0, .25, V); wallLine(x0, z1, x1, z1, h, mat, gaps['z+'] || [], 0, .25, V);
  wallLine(x0, z0 + .13, x0, z1 - .13, h, mat, gaps['x-'] || [], 0, .25, V); wallLine(x1, z0 + .13, x1, z1 - .13, h, mat, gaps['x+'] || [], 0, .25, V);
  if (roof) ARQ.esconde(box(cx, cz, w + .6, d + .6, .2, MM('dark'), h, true));
  ARQ.galpao(cx, cz, w, d, h, mat._col.getHex(), gaps, roof, vis);
}
const BIG = (c, w, y1) => ({ c, w, y0: 0, y1 });
function truck(x, z, alongX, ci) { // cavalo + carreta com contêiner
  const L = (a, b) => alongX ? [x + a, z + b] : [x + b, z + a], c = ci % M.cont.length;
  let [cx, cz] = L(5.2, 0); const [tx, tz] = L(-1.2, 0);
  obsBox(cx, cz, 2.4, 2.4, 2.1, .5, 'metal'); obsBox(tx, tz, alongX ? 10 : 2.5, alongX ? 2.5 : 10, .4, .8, 'metal'); obsBox(tx, tz, alongX ? 9.8 : 2.45, alongX ? 2.45 : 9.8, 2.6, 1.2, 'metal');
  if (mdl('p_truck', x, 0, z, alongX ? Math.PI / 2 : 0, CARCOL[(ci + 2) % CARCOL.length])) {
    mdl('p_trailerbox', x, 0, z, alongX ? Math.PI / 2 : 0, CONTCOL[c]);
    rayBox(cx, cz, 2.4, 2.4, 2.1, .5); rayBox(tx, tz, alongX ? 10 : 2.5, alongX ? 2.5 : 10, .4, .8); rayBox(tx, tz, alongX ? 9.8 : 2.45, alongX ? 2.45 : 9.8, 2.6, 1.2);
    [-5, -3.6, 4.6, 6].forEach(a => { const [wx, wz] = L(a, 0); rayBox(wx, wz, alongX ? 1 : 2.4, alongX ? 2.4 : 1, 1, 0); });
    return;
  }
  box(cx, cz, 2.4, 2.4, 2.1, M.car[ci % M.car.length], .5, false); box(cx, cz, 2.2, 2.2, .7, M.glass, 2.0, false);
  box(tx, tz, alongX ? 10 : 2.5, alongX ? 2.5 : 10, .4, MM('dark'), .8, false); box(tx, tz, alongX ? 9.8 : 2.45, alongX ? 2.45 : 9.8, 2.6, M.cont[c], 1.2, false);
  [-5, -3.6, 4.6, 6].forEach(a => [-1, 1].forEach(b => { const [wx, wz] = L(a, b * 1.05); const wh = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .35, 12), M.tire); wh.rotation[alongX ? 'x' : 'z'] = Math.PI / 2; wh.position.set(wx, .5, wz); MAPG.add(wh); STATIC.push(wh); }));
}
function forklift(x, z, alongX) {
  const L = (a, b) => alongX ? [x + a, z + b] : [x + b, z + a];
  if (cmdl('c_empilha', x, 0, z, alongX ? -Math.PI / 2 : Math.PI)) {      // mesma colisão e mesmas caixas de tiro da versão antiga
    const B = (u, v, l, w, h, y0) => { const [a, b] = L(u, v); rayBox(a, b, alongX ? l : w, alongX ? w : l, h, y0); };
    obsBox(x, z, alongX ? 2.2 : 1.2, alongX ? 1.2 : 2.2, 1.2, .25); B(0, 0, 2.2, 1.2, 1.2, .25); const [a, b] = L(1.25, 0); obsBox(a, b, alongX ? .15 : 1, alongX ? 1 : .15, 2.6, 0); B(1.25, 0, .15, 1, 2.6, 0);
    B(-.5, 0, 1.1, 1.1, .08, 2.3); [[-.9, -.5], [-.9, .5], [-.1, -.5], [-.1, .5]].forEach(([u, v]) => B(u, v, .08, .08, 2.3, 0)); [[1.9, -.3], [1.9, .3]].forEach(([u, v]) => B(u, v, 1.2, .12, .06, .1));
    return;
  }
  box(x, z, alongX ? 2.2 : 1.2, alongX ? 1.2 : 2.2, 1.2, MM('yellow'), .25);
  let [a, b] = L(-.5, 0); box(a, b, 1.1, 1.1, .08, MM('dark'), 2.3, false);
  [[-.9, -.5], [-.9, .5], [-.1, -.5], [-.1, .5]].forEach(([u, v]) => { [a, b] = L(u, v); box(a, b, .08, .08, 2.3, MM('dark'), 0, false); });
  [a, b] = L(1.25, 0); box(a, b, alongX ? .15 : 1, alongX ? 1 : .15, 2.6, MM('dark'), 0, true);
  [[1.9, -.3], [1.9, .3]].forEach(([u, v]) => { [a, b] = L(u, v); box(a, b, alongX ? 1.2 : .12, alongX ? .12 : 1.2, .06, MM('dark'), .1, false); });
}
function tank(x, z, r, h) { // tanque de combustível
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 20), MM('tank')); m.position.set(x, h / 2, z); MAPG.add(m); STATIC.push(m);
  const c = new THREE.Mesh(new THREE.CylinderGeometry(r * .3, r, .8, 20), MM('tank')); c.position.set(x, h + .4, z); MAPG.add(c); STATIC.push(c);
  const k = r * .88; OBS.push({ x0: x - k, x1: x + k, z0: z - k, z1: z + k, b: 0, t: h, snd: 'metal' });
}
function bollard(x, z) { if (mdl('p_bollard', x, 0, z, 0, null, 1.5, .9, 1.5)) rayBox(x, z, .4, .4, .7); else { const m = new THREE.Mesh(new THREE.CylinderGeometry(.22, .28, .7, 10), MM('dark')); m.position.set(x, .35, z); MAPG.add(m); STATIC.push(m); } OBS.push({ x0: x - .25, x1: x + .25, z0: z - .25, z1: z + .25, b: 0, t: .7, snd: 'metal' }); }
function crane(x, z) { // pórtico do cais: pernas amarelas, viga alta, lança sobre a água
  [[-5, -4], [5, -4], [-5, 4], [5, 4]].forEach(([a, b]) => box(x + a, z + b, 1, 1, 16, MM('yellow'), 0, true));
  [[-1, -4], [1, -4], [-1, 4], [1, 4]].forEach(([s, b]) => box(x + s * 5, z + b, 1.2, 1.2, .3, MM('dark'), 0, false));
  box(x, z - 4, 11, 1, 1.2, MM('yellow'), 16, false); box(x, z + 4, 11, 1, 1.2, MM('yellow'), 16, false); box(x, z, 11, 9, .5, MM('yellow'), 7, false);
  box(x - 5, z - 7, 1.2, 26, 1.4, MM('yellow'), 17.2, false); box(x + 5, z - 7, 1.2, 26, 1.4, MM('yellow'), 17.2, false);
  box(x, z - 2, 3.2, 3, 2.4, MM('white'), 14.4, false); box(x, z - 2, 3, 2.8, .6, M.glass, 15.4, false);
  [[-5, -15], [5, -15]].forEach(([a, b]) => box(x + a, z + b, .3, .3, 8, MM('dark'), 10, false));
  if (TOUCH || isTV) return;       // contraventos, guarda-corpo e roldanas (só visual)
  const Y = MM('yellow'), K = MM('dark');
  [-5, 5].forEach(a => { [[0, 7], [7, 16]].forEach(([p, q]) => { haste([x + a, p + .3, z - 4], [x + a, q, z + 4], .26, Y); haste([x + a, p + .3, z + 4], [x + a, q, z - 4], .26, Y); });
    for (let k = 0; k < 13; k++) { const q = z - 20 + k * 2; haste([x + a, 18.6, q], [x + a, 20, q + 1], .12, Y); haste([x + a, 20, q + 1], [x + a, 18.6, q + 2], .12, Y); } haste([x + a, 20, z - 19], [x + a, 20, z + 5], .16, Y);
    [-.62, .62].forEach(o => { haste([x + a + o, 18.7, z - 20], [x + a + o, 18.7, z + 6], .05, K); for (let k = 0; k < 9; k++) haste([x + a + o, 17.2, z - 20 + k * 3.25], [x + a + o, 18.7, z - 20 + k * 3.25], .05, K); }); });
  [-4, 4].forEach(b => { haste([x - 4.4, 7.4, z + b], [x, 16, z + b], .24, Y); haste([x + 4.4, 7.4, z + b], [x, 16, z + b], .24, Y); });
  [[-5, -4], [5, -4], [-5, 4], [5, 4]].forEach(([a, b]) => { [-.35, .35].forEach(o => deco(x + a, z + b + o, .7, .5, .45, K, .02)); deco(x + a, z + b, 1.12, 1.12, .12, K, 1.2); deco(x + a, z + b, 1.12, 1.12, .12, K, 6.6); });
}
// árvore da mata: tronco que segura (e para tiro) + copa leve (só visual)
function jtree(x, z, s, canopy, rr) {
  const h = 8 + s * 7, r = .22 + s * .22;
  const ang = rr() * 6;
  if (MDL.ok && window.NAT) { const t = NAT.tronco(h, r * 1.05, x * 3.7 + z * 11.3 + 500, lowProps()); t.position.set(x, 0, z); MAPG.add(t); STATIC.push(t); rayBox(x, z, r * 1.6, r * 1.6, h); }
  else if (mdl('p_trunk', x, 0, z, ang, null, r * 1.15, h, r * 1.15)) rayBox(x, z, r * 1.6, r * 1.6, h);
  else { const t = new THREE.Mesh(new THREE.CylinderGeometry(r * .65, r * 1.15, h, 7), MM('bark')); t.position.set(x, h / 2, z); t.rotation.y = ang; MAPG.add(t); STATIC.push(t); }
  if (!MDL.ok && s > .6) [0, 1, 2].forEach(k => { const a = k * 2.1 + rr(), rt = new THREE.Mesh(BOXG, MM('bark')); rt.scale.set(.18, .7, 1.3); rt.position.set(x + Math.cos(a) * .7, .3, z + Math.sin(a) * .7); rt.rotation.y = -a; MAPG.add(rt); STATIC.push(rt); }); // sapopemas
  OBS.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, b: 0, t: h, snd: 'wood' });
  canopy.push([x, h, z, 2.6 + s * 3.2]);
}
function log(x, z, len, alongX) { // tronco caído (cobertura baixa)
  if (MDL.ok && window.NAT) { const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = alongX ? Math.PI / 2 : 0; NAT.tora(len, x + z * 3 + 200, lowProps()).forEach(m => { g.add(m); STATIC.push(m); }); MAPG.add(g); rayBox(x, z, alongX ? len : .7, alongX ? .7 : len, .7); }
  else if (mdl('p_log', x, 0, z, alongX ? Math.PI / 2 : 0, null, 1.05, 1.05, len)) rayBox(x, z, alongX ? len : .7, alongX ? .7 : len, .7);
  else { const m = new THREE.Mesh(new THREE.CylinderGeometry(.34, .4, len, 9), MM('bark')); m.rotation[alongX ? 'z' : 'x'] = Math.PI / 2; m.position.set(x, .36, z); MAPG.add(m); STATIC.push(m); }
  OBS.push({ x0: x - (alongX ? len / 2 : .38), x1: x + (alongX ? len / 2 : .38), z0: z - (alongX ? .38 : len / 2), z1: z + (alongX ? .38 : len / 2), b: 0, t: .74, snd: 'wood' });
}
// casa de palafita: piso alto, paredes de tábua, telhado de palha e escada
function hut(cx, cz, w, d, y, door) {
  [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]].forEach(([a, b]) => box(cx + a * (w / 2 - .12), cz + b * (d / 2 - .12), .22, .22, y, MM('bark')));
  box(cx, cz, w, d, .16, M.plank, y - .16);
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, g = side => side === door ? [DOOR(side[0] === 'z' ? w : d)] : [WIN(side[0] === 'z' ? w : d)];
  wallLine(x0, z0, x1, z0, 2.3, M.plank, g('z-'), y, .14); wallLine(x0, z1, x1, z1, 2.3, M.plank, g('z+'), y, .14);
  wallLine(x0, z0 + .07, x0, z1 - .07, 2.3, M.plank, g('x-'), y, .14); wallLine(x1, z0 + .07, x1, z1 - .07, 2.3, M.plank, g('x+'), y, .14);
  const r = new THREE.Mesh(new THREE.ConeGeometry(1, 1, 4, 1, true), MM('straw')); r.rotation.y = Math.PI / 4; r.scale.set((w + 1.4) * .7071, 2, (d + 1.4) * .7071); r.position.set(cx, y + 2.3 + 1, cz); MAPG.add(r); STATIC.push(r);
  ARQ.palhoca(cx, cz, w, d, y);
  OBS.push({ x0: x0, x1: x1, z0: z0, z1: z1, b: y + 2.3, t: y + 3.2 });
  const dx = door === 'x+' ? x1 : door === 'x-' ? x0 : cx, dz = door === 'z+' ? z1 : door === 'z-' ? z0 : cz;
  ladder(dx + (door === 'x+' ? .02 : door === 'x-' ? -.02 : 0), dz + (door === 'z+' ? .02 : door === 'z-' ? -.02 : 0), door, y);
}
function sandRing(x, z, r, gapSide, h = 1.15) { // ninho de sacos de areia
  const s = r * 2, t = .9;
  if (gapSide !== 'z-') box(x, z - r, s, t, h, M.sand); else { box(x - r * .65, z - r, s * .35, t, h, M.sand); box(x + r * .65, z - r, s * .35, t, h, M.sand); }
  if (gapSide !== 'z+') box(x, z + r, s, t, h, M.sand); else { box(x - r * .65, z + r, s * .35, t, h, M.sand); box(x + r * .65, z + r, s * .35, t, h, M.sand); }
  if (gapSide !== 'x-') box(x - r, z, t, s - t, h, M.sand); else { box(x - r, z - r * .65, t, s * .35 - t / 2, h, M.sand); box(x - r, z + r * .65, t, s * .35 - t / 2, h, M.sand); }
  if (gapSide !== 'x+') box(x + r, z, t, s - t, h, M.sand); else { box(x + r, z - r * .65, t, s * .35 - t / 2, h, M.sand); box(x + r, z + r * .65, t, s * .35 - t / 2, h, M.sand); }
}
function stream(x0, z0, x1, z1) { // igarapé raso: dá para atravessar a pé
  WATERS.push([x0, z0, x1, z1]);
  const w = x1 - x0, d = z1 - z0;
  if (window.NAT) { const cz = (z0 + z1) / 2, f = NAT.plano(w + 3.2, d, MM('mudb'), 3), a = NAT.plano(w, d, MM('water'), 3.4); f.position.set((x0 + x1) / 2, .022, cz); a.position.set((x0 + x1) / 2, .05, cz); MAPG.add(f, a); return; }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), MM('water')); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, .05, (z0 + z1) / 2); MAPG.add(m);
  [x0 - .9, x1 + .9].forEach(bx => { const b = new THREE.Mesh(new THREE.PlaneGeometry(1.8, d), MM('mudb')); b.rotation.x = -Math.PI / 2; b.position.set(bx, .02, (z0 + z1) / 2); MAPG.add(b); });
}
function bridge(x0, x1, z, y = .7, w = 2.2) { // ponte de tábuas sobre o igarapé
  box((x0 + x1) / 2, z, x1 - x0, w, .16, M.plank, y - .16);
  ramp(x0 - 2.2, x0, z - w / 2, z + w / 2, 'x', 0, y, M.plank); ramp(x1, x1 + 2.2, z - w / 2, z + w / 2, 'x', y, 0, M.plank);
  [x0, x1].forEach(px => [-1, 1].forEach(s => box(px, z + s * w / 2, .15, .15, y + 1, MM('bark'), 0, false)));
  [-1, 1].forEach(s => box((x0 + x1) / 2, z + s * w / 2, x1 - x0, .08, .08, MM('bark'), y + .9, false));
}

/* ---------- PORTO: terminal de contêineres no fim da tarde ---------- */
function buildPorto() {
  const H = CFG.half;
  [[0, H + .5, H * 2 + 2, 1], [-H - .5, 0, 1, H * 2], [H + .5, 0, 1, H * 2]].forEach(([x, z, w, d]) => box(x, z, w, d, 4.5, M.wall));
  { const s = window.NAT ? NAT.plano(600, 260, MM('sea'), 9) : new THREE.Mesh(new THREE.PlaneGeometry(600, 260), MM('sea')); s.rotation.x = -Math.PI / 2; s.position.set(0, -.4, -H - 4 - 130); MAPG.add(s); }
  box(0, -H - .4, H * 2 + 2, .6, 1.1, MM('conc')); // mureta do cais (dá para ver o mar)
  for (let x = -40; x <= 40; x += 10) bollard(x, -H + .9);
  // navio atracado (só visual, além do cais)
  box(0, -H - 9, 86, 12, 11, MM('hull'), -3, false); box(0, -H - 9, 86.4, 12.4, 1.2, MM('hullD'), -3, false); box(28, -H - 9, 14, 10, 7, MM('white'), 8, false); box(28, -H - 9, 14.2, 10.2, 1, M.glass, 12.5, false);
  [[-22, 0], [-8, 1], [6, 3]].forEach(([x, c]) => { box(x, -H - 8, 6.1, 2.45, 2.6, M.cont[c], 8); box(x + 7, -H - 10, 6.1, 2.45, 2.6, M.cont[(c + 2) % 5], 8); });
  // cais: dois pórticos, trilhos e contêineres esperando
  crane(-20, -38); crane(16, -38);
  [-42, -34].forEach(z => box(0, z, H * 2, .25, .08, MM('dark'), 0, false));
  container(-34, -38, false, true, 0); ladder(-32.775, -38, 'x+', 5.2);
  container(-2, -40, true, false, 1); container(4, -35, true, true, 3); ladder(4, -33.775, 'z+', 5.2);
  container(34, -39, false, false, 2); container(38, -39, false, true, 4); ladder(39.225, -39, 'x+', 5.2);
  // pátio de pilhas (corredores de 4 m entre os contêineres)
  const row = (z, list) => list.forEach(([x, n, c]) => { box(x, z, 6.1, 2.45, 2.6, M.cont[c % 5]); for (let k = 1; k < n; k++) box(x, z, 6.1, 2.45, 2.6, M.cont[(c + k * 2) % 5], 2.6 * k); });
  row(-24, [[-35, 2, 0], [-25, 2, 1], [-15, 2, 2], [15, 2, 3], [25, 1, 4], [35, 3, 0]]);
  row(-12, [[-30, 1, 3], [-20, 2, 4], [-10, 1, 0], [10, 1, 1], [20, 2, 2], [30, 1, 3]]);
  row(0, [[-35, 2, 1], [-25, 1, 2], [-15, 3, 3], [15, 3, 4], [25, 1, 0], [35, 2, 1]]);
  ladder(-35, -22.775, 'z+', 5.2); ladder(-15, -22.775, 'z+', 5.2); ladder(15, -22.775, 'z+', 5.2); ladder(35, -22.775, 'z+', 7.8);
  ladder(-20, -10.775, 'z+', 5.2); ladder(20, -10.775, 'z+', 5.2); ladder(-35, 1.225, 'z+', 5.2); ladder(35, 1.225, 'z+', 5.2);
  ladder(-15, 1.225, 'z+', 7.8); ladder(15, 1.225, 'z+', 7.8);
  box(-30, -24, 3.9, 1.3, .2, M.plank, 5.0); box(-20, -24, 3.9, 1.3, .2, M.plank, 5.0); // pontes entre pilhas
  zipline(35, 9.9, -24.6, 22, 2.4, -6);
  zipline(-15, 9.9, -.6, -2, 2.4, 10);
  // corredor central: empilhadeira, caminhão e paletes
  truck(0, -18, false, 2); forklift(-3, 6, true);
  [[-6, -6], [6, -4]].forEach(([x, z]) => crate(x, z));
  // lado sul: armazém fechado, cobertura aberta, escritório e estacionamento
  shed(-24, 31, 26, 14, 7, MM('shedB'), { 'z-': [BIG(6, 5, 5), BIG(20, 5, 5)], 'x+': [DOOR(14)], 'z+': [WIN(26, 13)] });
  let lv = rack(-31, 35.5, 9, true); prop('box', -33, 35.5, lv[1]); prop('box', -30, 35.5, lv[1], .4); prop('drum', -28, 35.5, lv[0], 0, 1); prop('box', -32, 35.5, lv[2], .2, 1);
  lv = rack(-17, 35.5, 9, true, 'rackB'); prop('jerry', -19, 35.5, lv[1]); prop('jerry', -18.6, 35.5, lv[1], .3, 1); prop('box', -15, 35.5, lv[0]); prop('bucket', -16, 35.5, lv[2], 0, 1);
  rack(-24, 31, 7, false); crate(-30, 27); crate(-18, 27.5); barrel(-35, 26); prop('pallet', -24, 26.5, 0, .2); prop('box', -24.2, 26.5, .14, 0, 1);
  [[10, 23], [20, 23], [30, 23], [10, 37], [20, 37], [30, 37]].forEach(([x, z]) => box(x, z, .4, .4, 6, MM('dark'), 0, true)); // cobertura sobre colunas
  box(20, 30, 24, 16, .2, M.roof, 6, true);
  truck(18, 30, true, 0); container(28, 34, false, false, 3); crate(10, 26); crate(11.4, 26, 1.2); prop('pallet', 13, 34, 0, .3); prop('drum', 30, 26); prop('drum', 30.7, 26.6, 0, 0, 1);
  house(0, 40, 8, 6, 3.2, 'z-', { parapet: true, parapetGap: 'x-' }); ladder(-4.15, 40, 'x-', 3.5);
  truck(-4, 20, true, 3); car(14, 15, true, 1); car(24, 15, true, 2);
  // oeste: tanques de combustível; leste: trilho com vagões
  tank(-40, 10, 3, 6); tank(-40, 17.5, 3, 6); box(-36.5, 13.8, .4, 9, 1, MM('dark'), 0, true);
  [41.2, 43.2].forEach(x => box(x, -2, .15, 70, .1, MM('dark'), 0, false));
  box(42.2, 4, 2.8, 13, 1, MM('dark'), 0); box(42.2, 4, 2.45, 12.2, 2.6, M.cont[1], 1); box(42.2, -12, 2.8, 13, 1, MM('dark'), 0); box(42.2, -12, 2.45, 6.1, 2.6, M.cont[4], 1);
  // luzes do cais acendendo
  [-38, -26, -8, 8, 26, 38].forEach(x => lamp(x, -43.5, 7, 0, 1, 0xffcf8a, 9));
  [[-8, 12], [8, 12], [-40, -10], [40, -24]].forEach(([x, z]) => lamp(x, z, 6, x < 0 ? 1 : -1, 0, 0xffcf8a, 8));
  // objetos soltos
  [[-12, -42], [-11, -41.2], [8, -42.6], [24, -42], [-28, -42.6]].forEach(([x, z], i) => prop('cone', x, z, 0, i));
  [[-6, -30], [10, -30], [-40, -30], [26, -6], [-26, -6]].forEach(([x, z], i) => prop(i % 2 ? 'drum' : 'pallet', x, z, 0, i * .7));
  prop('jerry', -5.6, -29.4, 0, .3, 1); prop('tire', 30, -30); prop('tire', -30, 8, 0, 0, 1); prop('bucket', 9.2, -29.2, 0, 0, 1);
  barrel(-8, -30); barrel(12, -28); barrel(-38, 26); barrel(38, 20); barrel(-26, -6.8 - 1.4); crate(-6, 14); crate(6, 14); crate(28, -6); crate(-38, -30);
}

/* ---------- GALPÃO: pátio industrial à noite ---------- */
const COOP_GALPAO = [[-4, 1], [4, 1], [-2, 1], [2, 1], [-6, 1], [6, 1], [-4, 3], [4, 3], [-7, -3], [7, -3], [-2, -4], [2, -4]];      // dentro do armazém: o telhado reprova o sorteio automático de vizinhos (freeSpot não olha altura)
function buildGalpao() {
  const H = CFG.half;
  [[0, -H - .5, H * 2 + 2, 1], [0, H + .5, H * 2 + 2, 1], [-H - .5, 0, 1, H * 2], [H + .5, 0, 1, H * 2]].forEach(([x, z, w, d]) => box(x, z, w, d, 4.2, M.wall));
  // galpão central (36 x 24 m): portões grandes a leste e oeste, portas nos outros lados
  shed(0, 0, 36, 24, 7.5, MM('shed'), { 'x-': [BIG(12, 6, 5.5)], 'x+': [BIG(12, 6, 5.5)], 'z-': [{ c: 8, w: 1.6, y0: 0, y1: 2.3 }, { c: 28, w: 1.6, y0: 0, y1: 2.3 }], 'z+': [{ c: 6, w: 1.6, y0: 0, y1: 2.3 }, WIN(36, 16), WIN(36, 24)] }, true, { feixe: true });
  // luzes do teto primeiro (ganham as luzes de verdade)
  [[-9, -5], [9, -5], [-9, 5], [9, 5], [0, 0]].forEach(([x, z]) => ceilLight(x, z, 7.4));
  [-14.5, -4.5, 4.5, 14.5].forEach(x => [-9, -1.7, 5].forEach(z => ARQ.luminaria(x, 6.28, z)));
  // estantes com coisas que caem
  const sh = (x, z, len, m, stuff) => { const lv = rack(x, z, len, true, m); stuff.forEach(([k, dx, l, o]) => prop(k, x + dx, z, lv[l], (dx * 7) % 3, o)); };
  sh(-8.5, -6.6, 11, 'rack', [['box', -4, 0], ['box', -3.4, 1, 1], ['drum', -1, 0], ['box', 2, 1], ['jerry', 3.5, 2, 1], ['box', -2, 2]]);
  sh(8.5, -6.6, 11, 'rackB', [['box', -3, 1], ['bucket', 0, 2, 1], ['jerry', 1.5, 0], ['box', 4, 1, 1], ['drum', 3.5, 0, 1]]);
  sh(-8.5, 4.4, 11, 'rackB', [['box', -2, 0], ['box', 0, 1], ['box', 0.6, 2, 1], ['jerry', 3, 1]]);
  sh(8.5, 4.4, 11, 'rack', [['drum', -3.5, 0], ['box', -1, 1], ['box', 2.5, 2], ['bucket', 4, 1, 1]]);
  forklift(0, -1.5, true); prop('pallet', -3.2, -1.2, 0, .1); prop('box', -3.2, -1.2, .14, .2);
  // mezanino ao longo da parede norte, com escada
  ARQ.esconde(box(-3.5, 10.2, 28.7, 3.3, .25, M.plank, 3.15)); [-17, -11, -5, 1, 7].forEach(x => ARQ.esconde(box(x + .5, 8.7, .2, .2, 3.15, MM('dark'), 0, true)));
  wallLine(-17.85, 8.55, 10.4, 8.55, 1, MM('dark'), [], 3.4, .1, { osb: true, out: -1 });
  ARQ.obraGalpao();                               // madeiramento do mezanino, lambris, pichações e juntas do piso
  ramp(10.4, 16.5, 8.7, 10.5, 'x', 3.4, 0, M.plank);
  crate(-15, 10.2, 1.2, 3.4); prop('box', -12, 10.4, 3.4, .3); prop('drum', -8, 10.6, 3.4, 0, 1);
  // escritório no canto sudoeste
  wallLine(-17.85, -8, -12, -8, 2.6, M.plaster, [{ c: 3.5, w: 1.2, y0: 0, y1: 2.1 }], 0, .15, { osb: true, out: 1 }); wallLine(-12, -11.85, -12, -8, 2.6, M.plaster, [WIN(3.85, 1.9)], 0, .15, { osb: true, out: 1 });
  ARQ.esconde(box(-14.9, -9.9, 5.85, 3.85, .12, M.roofC, 2.6, true)); prop('box', -16.5, -10.8, 0, .3);
  // pátio norte: contêineres e caminhão
  container(-26, 22, true, true, 0); ladder(-26, 20.775, 'z-', 5.2); container(-12, 26, true, false, 1); container(12, 21, true, false, 3);
  container(27, 25, false, true, 2); ladder(25.775, 25, 'x-', 5.2); truck(-1, 28, true, 4);
  // pátio sul: caminhões, guarita, tanques cercados
  truck(-22, -24, false, 1); truck(-14, -25, false, 2);
  house(0, -30.5, 3.4, 3, 2.6, 'z+'); box(4.2, -31, 4, .3, 1.1, MM('yellow'), 0, true);
  tank(22, -27, 2.6, 5.5); tank(29, -27, 2.6, 5.5);
  fence(17.5, -20, 33.9, -20); fence(17.5, -20, 17.5, -26); fence(17.5, -29.5, 17.5, -33.9);
  // oeste e leste: bobinas, caixotes, barris
  [[-28, -6], [-28, -3.2], [-24, 8]].forEach(([x, z]) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.4, 16), M.plank); m.rotation.x = Math.PI / 2; m.position.set(x, 1.1, z); MAPG.add(m); STATIC.push(m); OBS.push({ x0: x - 1.1, x1: x + 1.1, z0: z - .7, z1: z + .7, b: 0, t: 2.2, snd: 'wood' }); });
  container(28, -6, false, false, 4); ladder(26.775, -6, 'x-', 2.6); crate(24, 6); crate(24, 7.4 - .2, 1.1); crate(-24, -16); crate(-30, 14); crate(30, 12); crate(8, -16); crate(-8, -17);
  barrel(-20, 12); barrel(22, -14); barrel(-30, -26); barrel(10, 30); barrel(30, 32);
  // postes do pátio
  [[-22, -15, 1, 0], [22, -15, -1, 0], [-22, 16, 1, 0], [22, 16, -1, 0], [0, -20, 0, 1], [0, 20, 0, -1], [-31, 31, 1, 0], [31, -31, -1, 0]].forEach(([x, z, ax, az]) => lamp(x, z, 6, ax, az, 0xffc070, 10));
  // objetos soltos do pátio
  [[-4, -14], [4, -14.5], [-20, -18], [16, -20.8]].forEach(([x, z], i) => prop('cone', x, z, 0, i));
  prop('pallet', -30, 0); prop('box', -30, 0, .14, .3); prop('pallet', 30, 4, 0, .5); prop('jerry', 30.2, 4, .14); prop('drum', 15, -30); prop('drum', 15.7, -30.5, 0, 0, 1); prop('tire', -8, 31); prop('tire', 18, 30, 0, 0, 1);
}

/* ---------- SELVA: base na mata, igarapé e palafitas ---------- */
const SELVA_SP = [[-34, -34], [34, 34], [-34, 34], [34, -34], [-26, 2], [26, 2], [0, -32], [0, 32], [-22, -18], [18, -16], [-20, 22], [14, 18], [-36, 10], [36, -8]];
function buildSelva() {
  const H = CFG.half, rr = rng(4242), canopy = [];
  // paliçada de troncos em volta
  [[0, -H - .5, H * 2 + 2, 1], [0, H + .5, H * 2 + 2, 1], [-H - .5, 0, 1, H * 2], [H + .5, 0, 1, H * 2]].forEach(([x, z, w, d]) => box(x, z, w, d, 3.6, MM('bark')));
  // igarapé com duas pontes
  stream(-14, -H, -10, H); bridge(-14, -10, -18); bridge(-14, -10, 16);
  // clareira central: base avançada (sacos de areia, casamata, torre)
  sandRing(2, -2, 3.2, 'x-'); sandRing(14, -8, 2.4, 'z+'); sandRing(14, 6, 2.4, 'z-');
  box(2, 10, 7.8, .9, 1.4, M.sand); box(-1.6, 8.3, .9, 2.6, 1.4, M.sand); box(5.6, 8.3, .9, 2.6, 1.4, M.sand); // casamata
  [[-1, 6.9], [5, 6.9]].forEach(([x, z]) => box(x, z, .3, .3, 2.2, MM('bark'), 0, true)); box(2, 8.4, 8.4, 4, .3, MM('bark'), 2.2, true);
  tower(8, -16, 6, 'x-');
  crate(6, 2); crate(7.3, 2.2, 1); barrel(-2, -8); crate(20, -1); barrel(20, 2);
  // heliponto a nordeste com suprimentos
  box(26, -26, 12, 12, .06, MM('pad'), 0, false); box(26, -26, 1, 6, .07, MM('mark'), 0, false); box(24, -26, .9, 6, .07, MM('mark'), 0, false); box(28, -26, .9, 6, .07, MM('mark'), 0, false);
  crate(33, -18); crate(33, -19.3 - .1, 1.1); barrel(35, -21); prop('pallet', 19, -19, 0, .4); prop('drum', 19, -19, .14); prop('jerry', 18.4, -18.5, .14, 0, 1); prop('jerry', 19.6, -18.6, .14, .5, 1);
  // vila de palafitas a sudeste e casas no oeste
  hut(24, 26, 6, 5, 1.8, 'z-'); hut(33, 16, 5, 5, 1.8, 'x-'); hut(12, 33, 5, 4.5, 1.6, 'x+');
  hut(-28, -26, 6, 5, 1.8, 'x+'); hut(-30, 24, 5, 5, 1.8, 'z-');
  prop('bucket', 21, 22.6); prop('drum', 27.4, 22.6); prop('box', 24, 26, 1.8, .3, 1); prop('sack', -26, -21.6); prop('bucket', -27, -21.6, 0, 0, 1);
  box(-4, 29, 4, 2.4, .9, M.plank); prop('box', -4, 29, .9, .2); // mesa da vila
  // troncos caídos
  log(-24, -6, 6, true); log(-32, -12, 5, false); log(22, 12, 5, true); log(-4, -24, 6, true); log(30, 0, 4, false); log(-22, 34, 5, true); log(6, 22, 4, false);
  // mata: árvores fora das clareiras, das trilhas e longe dos pontos de nascimento
  const clear = [[-6, -14, 22, 12], [18, -34, 36, -18], [16, 10, 38, 38], [7, 28, 18, 38], [-34, -31, -22, -21], [-35, 19, -25, 29], [-17, -H, -7, H], [-6, 26, 2, 34], [4, -20, 12, -12]];
  const okT = (x, z) => !clear.some(([a, b, c, d]) => x > a - 1 && x < c + 1 && z > b - 1 && z < d + 1) && SELVA_SP.every(([sx, sz]) => Math.hypot(x - sx, z - sz) > 3.5) && Math.abs(x) < H - 1.5 && Math.abs(z) < H - 1.5;
  const trees = [];
  for (let k = 0, tries = 0; k < 85 && tries < 4000; tries++) {
    const x = (rr() * 2 - 1) * H, z = (rr() * 2 - 1) * H;
    if (!okT(x, z) || trees.some(t => Math.hypot(t[0] - x, t[1] - z) < 3.6)) continue;
    if (OBS.some(o => x > o.x0 - 1.4 && x < o.x1 + 1.4 && z > o.z0 - 1.4 && z < o.z1 + 1.4)) continue;
    trees.push([x, z]); jtree(x, z, rr(), canopy, rr); k++;
  }
  // copas e moitas (só visual: tiro passa pelas folhas); mesmas moitas em todos os aparelhos
  if (window.NAT && MDL.ok) {
    const M = []; for (let tries = 0; M.length < 130 && tries < 3000; tries++) {
      const x = (rr() * 2 - 1) * (H - 1), z = (rr() * 2 - 1) * (H - 1);
      if (clear.slice(0, 6).some(([a, b, c, d]) => x > a && x < c && z > b && z < d) || (x > -15 && x < -9) || SELVA_SP.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 2.5)) continue;
      if (OBS.some(o => !o.dyn && o.t > 1.6 && x > o.x0 - .5 && x < o.x1 + .5 && z > o.z0 - .5 && z < o.z1 + .5)) continue;
      M.push([x, z, .6 + rr() * 1.0]);
    }
    NAT.copas(canopy, 5).concat(NAT.moitas(M, 6)).forEach(m => MAPG.add(m));
    prop('cone', -8.2, -16.4); prop('sack', 8.5, -2.8, 0, .2); prop('sack', 8.5, -2.8, .2, -.3, 1); prop('tire', -6, 12); return;
  }
  const leafG = new THREE.IcosahedronGeometry(1, LOWGFX ? 0 : 1), leafM = lam({ color: 0xffffff });
  const cn = canopy.length * 3, cm = new THREE.InstancedMesh(leafG, leafM, cn), m4 = new THREE.Matrix4(), qn = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  let k = 0;
  canopy.forEach(([x, h, z, w]) => { for (let c = 0; c < 3; c++) { const s = c ? .7 : 1; ps.set(x + (c ? (rr() - .5) * w : 0), h + (c ? -w * .2 : w * .15), z + (c ? (rr() - .5) * w : 0)); qn.setFromAxisAngle(up, rr() * 6); sc.set(w * s, w * .55 * s, w * s); m4.compose(ps, qn, sc); cm.setMatrixAt(k, m4); col.setHSL(.25 + rr() * .08, .3 + rr() * .2, .07 + rr() * .07); cm.setColorAt(k, col); k++; } });
  cm.count = k; cm.frustumCulled = false; MAPG.add(cm);
  const bn = isTV ? 70 : 130, bm = new THREE.InstancedMesh(leafG, leafM, bn); k = 0;
  for (let tries = 0; k < bn && tries < 3000; tries++) {
    const x = (rr() * 2 - 1) * (H - 1), z = (rr() * 2 - 1) * (H - 1);
    if (clear.slice(0, 6).some(([a, b, c, d]) => x > a && x < c && z > b && z < d) || (x > -15 && x < -9) || SELVA_SP.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 2.5)) continue;
    if (OBS.some(o => !o.dyn && o.t > 1.6 && x > o.x0 - .5 && x < o.x1 + .5 && z > o.z0 - .5 && z < o.z1 + .5)) continue;
    const s = .6 + rr() * 1.1; ps.set(x, s * .35, z); qn.setFromAxisAngle(up, rr() * 6); sc.set(s * 1.3, s * .8, s * 1.2); m4.compose(ps, qn, sc); bm.setMatrixAt(k, m4); col.setHSL(.24 + rr() * .1, .28 + rr() * .2, .06 + rr() * .06); bm.setColorAt(k, col); k++;
  }
  bm.count = k; bm.frustumCulled = false; MAPG.add(bm);
  prop('cone', -8.2, -16.4); prop('sack', 8.5, -2.8, 0, .2); prop('sack', 8.5, -2.8, .2, -.3, 1); prop('tire', -6, 12);
}

/* ---------- mapa grande (84 x 84 m) em zonas ---------- */
function buildCampo() {
  const H = CFG.half;
  [[0, -H - .5, H * 2 + 2, 1], [0, H + .5, H * 2 + 2, 1], [-H - .5, 0, 1, H * 2], [H + .5, 0, 1, H * 2]].forEach(([x, z, w, d]) => texBox(x, z, w, d, 4.5, M.wall, Math.max(w, d) / 4, 1.2));
  roadStrip(0, -27, 5, 30); roadStrip(0, 27, 5, 30);

  /* CENTRO: pátio com sacos de areia */
  [[0, -6, 7, .9], [0, 6, 7, .9], [-6, 0, .9, 7], [6, 0, .9, 7]].forEach(([x, z, w, d]) => texBox(x, z, w, d, 1.15, M.sand, Math.max(w, d) / 2, 1));
  box(0, 0, 1.6, 1.6, 1.6, M.crate); box(.1, .1, 1.2, 1.2, 1.2, M.crate, 1.6);
  crate(-1.7, 1.1); crate(1.6, -1.2);
  [[-9, -3.5, 1], [-10.4, -3.5, 2], [9, 3.5, 1], [10.4, 3.5, 2], [-11, 7, 1], [11, -7, 1]].forEach(([x, z, n]) => tireStack(x, z, n));
  [[-12, -12], [12, 12], [-13, 11], [13, -11]].forEach(([x, z]) => crate(x, z));
  barrel(3.6, 3.6); barrel(-3.6, -3.6);
  [[-8, 12, 4, .6], [8, -12, 4, .6], [-14, -4, .6, 4], [14, 4, .6, 4]].forEach(([x, z, w, d]) => box(x, z, w, d, 2.2, M.wall));

  /* NORTE: pátio de containers com pontes */
  container(-26, -36, true, true, 0); container(-16, -36, true, true, 1); container(-6, -36, true, false, 2);
  container(6, -36, true, false, 3); container(16, -36, true, true, 4); container(26, -36, true, true, 0);
  box(-21, -36, 4.3, 1.3, .2, M.plank, 5.0); box(21, -36, 4.3, 1.3, .2, M.plank, 5.0); // pontes
  ladder(-26, -34.775, 'z+', 5.2); ladder(26, -34.775, 'z+', 5.2); ladder(-6, -34.775, 'z+', 2.6); ladder(6, -34.775, 'z+', 2.6);
  container(-20, -26, false, false, 2); container(0, -26, true, true, 3); container(20, -26, false, false, 1);
  ladder(0, -24.775, 'z+', 5.2); ladder(-18.775, -26, 'x+', 2.6); ladder(18.775, -26, 'x-', 2.6);
  container(-28, -17, true, false, 4); container(-10, -17, true, false, 0); container(10, -17, true, false, 2); container(28, -17, true, false, 1);
  [[-24.3, -17], [-6.3, -17], [6.3, -17], [24.3, -17]].forEach(([x, z]) => box(x, z, 1.2, 1.2, 1.2, M.crate)); // degraus
  [[-33, -29], [33, -29], [-12, -30], [12, -30], [-3, -21], [3, -31]].forEach(([x, z]) => crate(x, z));
  barrel(-11, -26); barrel(11, -26); barrel(-34, -38); barrel(34, -38);
  tower(37, -37, 5, 'x-');
  zipline(0, 7.3, -24.6, 0, 2.5, -11.5);

  /* LESTE: colina com torre alta e tirolesa */
  texBox(31, 0, 10, 12, 3, M.dirt, 4, 1.5);
  ramp(18, 26, -2, 2, 'x', 0, 3, M.dirt); ramp(29, 33, 6, 13, 'z', 3, 0, M.dirt);
  [[27, -5.4, 6, .7], [35.4, 3, .7, 6], [27, 5.4, 2, .7]].forEach(([x, z, w, d]) => texBox(x, z, w, d, 1.1, M.sand, Math.max(w, d) / 2, 1, 3));
  tower(32.5, -2, 11, 'x-', 3);
  zipline(30.35, 12.9, -2, 9.5, 2.4, -2);
  crate(28.5, 2.5, 1.2, 3); crate(22, -8); crate(22, 9); crate(38, 14); crate(38, 18);
  barrel(20, -13); barrel(20, 13); barrel(37, 9);
  [[16, -20, .6, 5], [16, 20, .6, 5]].forEach(([x, z, w, d]) => box(x, z, w, d, 2.2, M.wall));
  car(28, 22, true, 1); car(36, -14, false, 3);

  /* OESTE: pista de obstáculos */
  [[-16, 6, 1], [-19, 6, 1], [-22, 6, 2], [-25, 6, 1], [-28, 6, 2], [-31, 6, 1], [-34, 6, 2]].forEach(([x, z, n]) => tireStack(x, z, n));
  [-20, -25, -30, -35].forEach(x => box(x, 12, .4, 4, 1.1, M.wall));
  box(-20, -8, 2.2, 2.2, 1.8, M.plank); box(-34, -8, 2.2, 2.2, 1.8, M.plank); box(-27, -8, 11.8, .35, .15, M.plank, 1.65);
  box(-20, -6.3, 1.2, 1.2, 1.2, M.crate); box(-34, -6.3, 1.2, 1.2, 1.2, M.crate);
  texBox(-27, -21, 7, 4, 5, M.wall, 2, 1.4); wallLine(-30.5, -23, -23.5, -23, 1, M.wall, [], 5, .25); wallLine(-30.5, -23, -30.5, -19, 1, M.wall, [], 5, .25); wallLine(-23.5, -23, -23.5, -19, 1, M.wall, [], 5, .25);
  pad(-27, -16.3, 17, 0, -3.6);
  tower(-37, -37, 5, 'x+');
  [[-38, 18], [-36, -2], [-18, -14], [-30, 18], [-16, 18]].forEach(([x, z]) => crate(x, z));
  barrel(-38, 10); barrel(-17, -20);

  /* SUL: vila com casas, prédio e carros */
  house(-24, 27, 7, 7, 3.2, 'z-'); pad(-21, 21.2, 14.5, 0, 3);
  house(-10, 33, 7, 7, 3.2, 'x+');
  house(7, 27, 7, 7, 3.2, 'z-', { noWin: 'x+' });
  house(24, 29, 10, 10, 3.2, 'z-', { hole: { x0: 19.6, x1: 26.2, z0: 31.2, z1: 33.0 }, parapet: true, parapetGap: 'x+' });
  ramp(19.7, 26.2, 31.25, 32.95, 'x', 0, 3.2, M.plank);
  ladder(29.15, 29, 'x+', 3.5); // escada externa para o terraço
  car(-16, 19, true, 0); car(4, 19, true, 2); car(-3.6, 30, false, 3); car(14, 37, true, 1);
  [[-31, 34], [-2, 38], [16, 23], [-17, 37], [36, 37], [30, 17]].forEach(([x, z]) => crate(x, z));
  barrel(-30, 22); barrel(11, 34); barrel(34, 34);
  tireStack(-6, 22, 2); tireStack(18, 36, 1);
}
// junta geometria estática por material (bem mais leve para TV)
// materiais de cor lisa (sem textura, opacos) viram um só por acabamento: a cor passa para o vértice e some uma chamada por cor
const LISAS = {};
function lisa(m) {
  if (!m.isGfx || m.tg || m._map || m.transparent || m.vertexColors || m.alphaTest || m.emissiveMap || m.emissive.getHex() || m.polygonOffset || Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile')) return [m.uuid, m];
  const k = 'lisa' + m.side + '|' + m._rough.toFixed(1) + '|' + m._metal.toFixed(1); return [k, LISAS[k] || (LISAS[k] = lam({ vertexColors: true, side: m.side, roughness: m._rough, metalness: m._metal, name: 'lisa' }))];
}
function mergeStatic() {
  ARQ.flush();                                    // caixas lisas -> peças detalhadas; as caixas ficam só para o tiro
  const cells = new Map();
  const groups = new Map();
  const rayOnly = [];
  STATIC.forEach(m => { m.updateMatrixWorld(true); if (m.userData.rayOnly) { rayOnly.push(m); return; } const [k, mt] = lisa(m.material); if (!groups.has(k)) groups.set(k, { mat: mt, list: [] }); groups.get(k).list.push(m); });
  const cellTri = (ax, ay, az, bx, by, bz, cx, cy, cz, fk = 255) => { const key = Math.floor((ax + bx + cx) / 36) + ':' + Math.floor((az + bz + cz) / 36); let L = cells.get(key); if (!L) { cells.set(key, L = []); L.fk = []; } L.fk.push(fk); L.push(ax, ay, az, bx, by, bz, cx, cy, cz); };
  { const q = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    rayOnly.forEach(m => { const P = m.geometry.attributes.position, I = m.geometry.index; for (let i = 0; i < I.count; i += 3) { for (let k = 0; k < 3; k++) q[k].fromBufferAttribute(P, I.getX(i + k)).applyMatrix4(m.matrixWorld); cellTri(q[0].x, q[0].y, q[0].z, q[1].x, q[1].y, q[1].z, q[2].x, q[2].y, q[2].z); } }); }
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { mat, list } of groups.values()) {
    let vc = 0, ic = 0;
    list.forEach(m => { const g = m.geometry; vc += g.attributes.position.count; ic += g.index ? g.index.count : g.attributes.position.count; });
    const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), uv = new Float32Array(vc * 2), idx = vc > 65535 ? new Uint32Array(ic) : new Uint16Array(ic);
    let vo = 0, io = 0; const noRay = [], det = list.some(m => m.userData.cel) ? new Uint8Array(ic / 3) : null;
    list.forEach(m => {
      const g = m.geometry, Pp = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
      if (m.userData.noRay) noRay.push(io, io + (g.index ? g.index.count : Pp.count));
      if (m.userData.cel) det.fill(1, io / 3, (io + (g.index ? g.index.count : Pp.count)) / 3);
      nm.getNormalMatrix(m.matrixWorld);
      for (let i = 0; i < Pp.count; i++) {
        v.fromBufferAttribute(Pp, i).applyMatrix4(m.matrixWorld); pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[(vo + i) * 3] = v.x; nor[(vo + i) * 3 + 1] = v.y; nor[(vo + i) * 3 + 2] = v.z;
        if (U) { uv[(vo + i) * 2] = U.getX(i); uv[(vo + i) * 2 + 1] = U.getY(i); }
      }
      if (g.index) { for (let i = 0; i < g.index.count; i++) idx[io + i] = g.index.getX(i) + vo; io += g.index.count; }
      else { for (let i = 0; i < Pp.count; i++) idx[io + i] = vo + i; io += Pp.count; }
      vo += Pp.count; MAPG.remove(m);
    });
    const tile = mat.userData.tile;
    if (tile) for (let i = 0; i < vc; i++) { // textura projetada pelo mundo
      const nx = Math.abs(nor[i * 3]), ny = Math.abs(nor[i * 3 + 1]), nz = Math.abs(nor[i * 3 + 2]), x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      if (ny > nx && ny > nz) { uv[i * 2] = x / tile[0]; uv[i * 2 + 1] = z / tile[0]; }
      else if (nx > nz) { uv[i * 2] = z / tile[0]; uv[i * 2 + 1] = y / tile[1]; }
      else { uv[i * 2] = x / tile[0]; uv[i * 2 + 1] = y / tile[1]; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere(); geo.computeBoundingBox();
    // cor por vértice só para os modelos (tinta das peças). A antiga "luz assada" virou o atributo gocc: escurece apenas a
    // luz ambiente, nunca o sol, e só nos níveis leves; em alto/ultra a grade de oclusão e o SSAO fazem isso por pixel
    const col = mat.vertexColors ? new Float32Array(vc * 3).fill(1) : null, occ = new Uint8Array(vc).fill(255); let k0 = 0;
    list.forEach(m => {
      const Pp = m.geometry.attributes.position, N = m.geometry.attributes.normal, Cc = (m.userData.mdl || m.userData.arq) && m.geometry.attributes.color;
      if (col && !m.material.vertexColors && m.material !== mat) { const q = m.material._col; for (let i = 0; i < Pp.count; i++) { col[(k0 + i) * 3] = q.r; col[(k0 + i) * 3 + 1] = q.g; col[(k0 + i) * 3 + 2] = q.b; } }
      if (Cc) { if (col) for (let i = 0; i < Pp.count; i++) { col[(k0 + i) * 3] = Cc.getX(i); col[(k0 + i) * 3 + 1] = Cc.getY(i); col[(k0 + i) * 3 + 2] = Cc.getZ(i); } if (!m.userData.arq) { k0 += Pp.count; return; } }
      m.geometry.computeBoundingBox(); const bb = m.geometry.boundingBox, hy = Math.max(1e-3, bb.max.y - bb.min.y), sy = m.scale.y * hy;
      for (let i = 0; i < Pp.count; i++) {
        const t = (Pp.getY(i) - bb.min.y) / hy, ny = N.getY(i), wy = pos[(k0 + i) * 3 + 1];
        let a = ny > .6 ? 1 : ny < -.6 ? .55 : .66 + .34 * Math.min(1, t * Math.max(1, sy) / 1.6);
        if (wy < .35 && ny < .6) a *= .82;                      // encosta no chão
        occ[k0 + i] = a * 255;
      }
      k0 += Pp.count;
    });
    if (col) geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('gocc', new THREE.BufferAttribute(occ, 1, true));
    const vm = !mat.isGfx ? mat : mat.userData.vcm || (mat.userData.vcm = GFX.occMat(mat));
    const mm = new THREE.Mesh(geo, vm); mm.userData.parada = true; MAPG.add(mm); GFX.parada(geo);
    let nr = 0; const fk = GFX.FX.tipoDe(mat);
    for (let i = 0; i < ic; i += 3) { // triângulos em blocos de 12 m: tiro e visão testam só os blocos no caminho
      while (nr < noRay.length && i >= noRay[nr + 1]) nr += 2;
      if (nr < noRay.length && i >= noRay[nr]) continue;        // enfeite ou modelo detalhado: o tiro usa a caixa simples
      const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
      cellTri(pos[a], pos[a + 1], pos[a + 2], pos[b], pos[b + 1], pos[b + 2], pos[c], pos[c + 1], pos[c + 2], fk);
    }
    PERF.blocos(geo, det);                                    // índice por quadra: só se desenha a parte que a câmera vê
  }
  cells.forEach(L => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(L), 3)); g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, RAYMAT); m.userData.fxk = Uint8Array.from(L.fk); m.updateMatrixWorld(true); RAYOBJ.push(m); STATICRAY.push(m); RAYCHUNK.push(m);
  });
  STATIC.length = 0;
}
const RAYMAT = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), RAYCHUNK = [];
// (spawns em agents)


/* ---------- minimapa (fundo pré-desenhado) ---------- */
const MM_S = 4; let MM_W = 0;
const mmBase = document.createElement('canvas');
function drawMiniBase(D) {
  MM_W = (CFG.half * 2 + 2) * MM_S; mmBase.width = mmBase.height = MM_W;
  const g = mmBase.getContext('2d'), o = CFG.half + 1, k = MM_S;
  g.fillStyle = D.miniC || '#2b3024'; g.fillRect(0, 0, MM_W, MM_W);
  g.fillStyle = '#3a3c36'; ROADS.forEach(([x, z, w, d]) => g.fillRect((x - w / 2 + o) * k, (z - d / 2 + o) * k, w * k, d * k));
  WATERS.forEach(([x0, z0, x1, z1]) => { g.fillStyle = '#2f4a50'; g.fillRect((x0 + o) * k, (z0 + o) * k, (x1 - x0) * k, (z1 - z0) * k); });
  RAMPS.forEach(r => { g.fillStyle = '#6b5a3c'; g.fillRect((r.x0 + o) * k, (r.z0 + o) * k, (r.x1 - r.x0) * k, (r.z1 - r.z0) * k); });
  OBS.slice().sort((a, b) => a.t - b.t).forEach(b => { const hgt = b.t; g.fillStyle = hgt > 4 ? '#c9c2a8' : hgt > 2 ? '#a49d86' : hgt > 1 ? '#7d7868' : '#5f5c50'; g.fillRect((b.x0 + o) * k, (b.z0 + o) * k, Math.max(1, (b.x1 - b.x0) * k), Math.max(1, (b.z1 - b.z0) * k)); });
  PADS.forEach(p => { g.fillStyle = '#9fe04a'; g.beginPath(); g.arc((p.x + o) * k, (p.z + o) * k, 4, 0, 7); g.fill(); });
  TELE.forEach(p => { g.fillStyle = '#b48aff'; g.beginPath(); g.arc((p.x + o) * k, (p.z + o) * k, 5, 0, 7); g.fill(); });
  STATIONS.forEach(p => { g.fillStyle = '#ffd24a'; g.fillRect((p.x + o) * k - 3, (p.z + o) * k - 3, 6, 6); });
  ZIPS.forEach(z => { g.strokeStyle = '#ffb347'; g.lineWidth = 2; g.beginPath(); g.moveTo((z.a.x + o) * k, (z.a.z + o) * k); g.lineTo((z.b.x + o) * k, (z.b.z + o) * k); g.stroke(); });
}

/* ================= modelos de armas ================= */
const gunMats = {};
const gunMat = c => gunMats[c] || (gunMats[c] = lam({ color: c }));
const m2Mat = lam({ color: 0x3b3a33 }), sightMat = lam({ color: 0x111111 }), dotMat = new THREE.MeshBasicMaterial({ color: 0xff3020 });
/* ================= modelos feitos no Blender (armas, mãos, acessórios e objetos de cenário) =================
   assets/modelos/modelos.glb sai de tools/blender/modelos.py. Cada peça tem a parte "Tinta" (multiplicada pela cor
   pedida: skin da arma, pintura do carro) e a parte "Fixo". Nomes com L na frente são as versões leves. */
const MDL = { ok: false, o: {}, wait: [], remap: false };
const _mc = new THREE.Color();
function mdlGeo(m) {
  const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, n = P.count, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), am = new Uint8Array(n * 4);      // am: classe, desgaste, rugosidade, metal (gfx-armas.js)
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
    v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[i * 3] = v.x; nor[i * 3 + 1] = v.y; nor[i * 3 + 2] = v.z;
    if (C) { _mc.setRGB(C.getX(i), C.getY(i), C.getZ(i)).convertSRGBToLinear(); col[i * 3] = _mc.r; col[i * 3 + 1] = _mc.g; col[i * 3 + 2] = _mc.b; } else   // o gerador grava a cor hexadecimal direto (sRGB)
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 1;
    const k = C && C.itemSize > 3 ? Math.round(C.getW(i) * 255) : 255, c = k >> 4, q = GFX.ARMA_CLASSES[c] || [.6, 0]; am[i * 4] = c; am[i * 4 + 1] = k & 15; am[i * 4 + 2] = q[0] * 255; am[i * 4 + 3] = q[1] * 255;
  }
  return { pos, nor, col, am, idx: g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i) };
}
/* modelos.glb = completo (PC em médio, alto e ultra) · modelos_leve.glb = versões L* e armas/mãos simplificadas M* (celular, TV, nível baixo) */
const MDLF = {};
function mdlArq(leve) {
  const f = leve ? 'modelos_leve.glb' : 'modelos.glb'; return MDLF[f] || (MDLF[f] = new Promise((ok, no) => new THREE.GLTFLoader().load('assets/modelos/' + f + '?v=17', g => {
    g.scene.updateMatrixWorld(true);
    g.scene.children.forEach(n => { const o = { meta: n.userData || {}, t: null, f: null }; n.traverse(m => { if (m.isMesh) o[m.material && m.material.name === 'Tinta' ? 't' : 'f'] = mdlGeo(m); }); if (!MDL.o[n.name] || MDL.o[n.name].emp) MDL.o[n.name] = o; if (n.name[0] === 'M' && !MDL.o[n.name.slice(1)]) MDL.o[n.name.slice(1)] = Object.assign({ emp: 1 }, o); });
    ok();
  }, undefined, no)));
}
const mdlLeve = () => LOWGFX || ROLE === 'tv' || !!window.AS_TV || gfxLevel() === 'baixo';
function mdlLoad() {
  if (!THREE.GLTFLoader || window.__noMdl) return;
  const cen = new Promise(ok => window.CEN ? CEN.load(ok) : ok()); MDL.vem = true;
  mdlArq(mdlLeve()).then(() => cen).then(() => { MDL.ok = true; MDL.vem = false; MDL.wait.splice(0).forEach(f => { try { f(); } catch (e) { console.warn(e); } }); }).catch(e => { MDL.vem = false; console.warn('modelos', e); });
}
// trocou de nível: garante o arquivo que o novo nível usa e refaz as armas já montadas
function mdlNivel() { if (!MDL.ok) return; const L = lowProps(), k = L ? 'M' : ''; if (MDL.k === k) return; MDL.k = k; mdlArq(L).then(() => { if ((lowProps() ? 'M' : '') !== k) return; armasRefaz(); MDL.remap = true; if (state === 'lobby' || state === 'menu') mapaRefaz(); }).catch(() => { }); }
function armasRefaz() { GEOC.forEach(g => g.dispose()); GEOC.clear(); AG.forEach(a => { a.gun3k = null; Object.values(a.vm || {}).forEach(v => { v.userData.key = null; }); if (a.char) syncGun3(a); if (a.i === ME && a.cur && a.vm && a.vm[a.cur]) { const v = a.vm[a.cur].visible; vmFor(a, a.cur).visible = v; } }); }
// o mapa montado antes de os modelos chegarem é refeito na primeira hora segura (antes, quem entrava cedo jogava com caixas)
function mapaRefaz(id = MAPID) { if (id !== MAPID || (MDL.remap && MDL.ok)) { MDL.remap = false; loadMap(id); } }
// junta peças numa malha só. item: [nome, matriz ou null, cor da tinta ou null]
const _bm3 = new THREE.Matrix3(), _bv = new THREE.Vector3(), _bc = new THREE.Color();
function mdlBuild(items, arma) {
  let vc = 0, ic = 0; const L = [];
  items.forEach(([name, mat, tint]) => { const o = MDL.o[name]; if (!o) return; [o.t, o.f].forEach((p, k) => { if (!p) return; L.push([p, mat, k === 0 ? tint : null]); vc += p.pos.length / 3; ic += p.idx.length; }); });
  const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), col = new Float32Array(vc * 3), idx = vc > 65535 ? new Uint32Array(ic) : new Uint16Array(ic), am = arma ? new Uint8Array(vc * 4) : null; let vo = 0, io = 0;
  L.forEach(([p, mat, tint]) => {
    if (am) am.set(p.am, vo * 4);
    const n = p.pos.length / 3; let flip = false, r = 1, g = 1, b = 1;
    if (mat) { _bm3.getNormalMatrix(mat); flip = mat.determinant() < 0; }
    if (tint != null) { _bc.set(tint); r = _bc.r; g = _bc.g; b = _bc.b; }
    for (let i = 0; i < n; i++) {
      const k = i * 3, q = (vo + i) * 3;
      _bv.set(p.pos[k], p.pos[k + 1], p.pos[k + 2]); if (mat) _bv.applyMatrix4(mat); pos[q] = _bv.x; pos[q + 1] = _bv.y; pos[q + 2] = _bv.z;
      _bv.set(p.nor[k], p.nor[k + 1], p.nor[k + 2]); if (mat) _bv.applyMatrix3(_bm3).normalize(); nor[q] = _bv.x; nor[q + 1] = _bv.y; nor[q + 2] = _bv.z;
      col[q] = p.col[k] * r; col[q + 1] = p.col[k + 1] * g; col[q + 2] = p.col[k + 2] * b;
    }
    for (let i = 0; i < p.idx.length; i += 3) { idx[io + i] = p.idx[i] + vo; idx[io + i + 1] = p.idx[i + (flip ? 2 : 1)] + vo; idx[io + i + 2] = p.idx[i + (flip ? 1 : 2)] + vo; }
    vo += n; io += p.idx.length;
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (am) geo.setAttribute('amat', new THREE.BufferAttribute(am, 4));
  geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere(); geo.computeBoundingBox(); return geo;
}
// arma modelada. hi: 0 = leve (3ª pessoa, chão), 1 = detalhada com as mãos (1ª pessoa), 2 = detalhada sem mãos (vitrine)
const VMMAT = GFX.arma, GEOC = new Map(), GLASSG = {}, FLIPX = new THREE.Matrix4().makeScale(-1, 1, 1);
const GLASS = { reddot: [.029, .025, .034, .008], holo: [.038, .030, .040, .020], acog: [.0448, .0448, .036, .05] };      // vidro: largura, altura, altura do centro sobre o trilho, avanço
const _bt = (x, yb, zb) => new THREE.Matrix4().makeTranslation(x, zb, -yb);          // Blender (x, frente, cima) -> jogo
function gunMdl(kind, col, parts, hi) {
  _bc.set(col).convertLinearToSRGB(); const tint = new THREE.Color(_bc.r * .86 + .075, _bc.g * .86 + .078, _bc.b * .86 + .082).convertSRGBToLinear();   // aço escuro, mas sem virar uma mancha preta
  const pre = hi ? hi === 1 && lowProps() && MDL.o['Mg_' + kind] ? 'M' : '' : 'L', Mt = MDL.o['g_' + kind].meta, g = new THREE.Group(), W = WEAP[kind] || {}, it = [[pre + 'g_' + kind, null, tint]]; let glass = null, adsZ = 0;
  let mz = Mt.mz, aim = W.melee ? .3 : Mt.za || Mt.top + .013; const top = Mt.top, ry = Mt.ry || 0, bz = Mt.bz || 0;
  if (!W.melee) {
    const s = parts.sight || 'iron';
    if (s === 'reddot') { it.push([pre + 'a_reddot', _bt(0, ry, top)]); glass = s; }
    else if (s === 'holo') { it.push([pre + 'a_holo', _bt(0, ry, top)]); glass = s; }
    else if (s === 'acog') { it.push([pre + 'a_acog', _bt(0, ry, top)]); glass = s; adsZ = .12; }
    else if (s === 'scope4' && !W.scope) { it.push([pre + 'a_scope4', _bt(0, ry, top)]); aim = top + .036; }
    else if (s === 'scope6' && !W.scope) { it.push([pre + 'a_scope6', _bt(0, ry, top)]); aim = top + .042; }
    else if (hi && MDL.o['i_' + kind]) it.push([(MDL.o[pre + 'i_' + kind] ? pre : '') + 'i_' + kind, null]);      // mira de ferro: peça à parte, some quando há óptica
    if (glass) aim = top + GLASS[glass][2];
    const b = parts.barrel;
    if (b === 'sil') { it.push([pre + 'a_sil', _bt(0, mz, bz)]); mz += .2; } else if (b === 'comp') { it.push([pre + 'a_comp', _bt(0, mz, bz)]); mz += .07; } else if (b === 'longo') { it.push([pre + 'a_longo', _bt(0, mz, bz)]); mz += .2; }
    if (Mt.mb) { if (parts.mag === 'ext' && kind !== 'shotgun' && kind !== 'revolver') it.push([pre + 'a_ext', _bt(0, Mt.mb[0], Mt.mb[1] + .012)]); else if (parts.mag === 'tambor') it.push([pre + 'a_tambor', _bt(0, Mt.mb[0], Mt.mb[1] + .07)]); }
    if (Mt.uy != null) {
      if (parts.laser === 'laser') { it.push([pre + 'a_laser', _bt(Mt.sx || .026, Mt.uy + .07, bz)]); }
      if (parts.grip === 'bipe') it.push([pre + 'a_bipe', _bt(0, Mt.uy + .08, Mt.uz)]); else if (parts.grip === 'vert') it.push([pre + 'a_vert', _bt(0, Mt.uy, Mt.uz)]); else if (parts.grip === 'angle') it.push([pre + 'a_angle', _bt(0, Mt.uy, Mt.uz)]);
    }
  }
  if (hi === 1 && Mt.hands && Mt.gr) {
    const gr = Mt.gr, gl = Mt.gl || gr, H = Mt.hands, hp = pre && MDL.o.Mh_r ? 'M' : '', dx = Mt.dx || 0;
    if (H === 'dual') { it.push([hp + 'h_r', _bt(dx, gr[0], gr[1])]); it.push([hp + 'h_r', _bt(-dx, gr[0], gr[1]).multiply(FLIPX)]); }
    else { it.push([hp + 'h_r', _bt(0, gr[0], gr[1])]); if (H === 'rifle') it.push(kind === 'rpg' ? [hp + 'h_r', _bt(0, gl[0], gl[1]).multiply(FLIPX)] : parts.grip === 'vert' && Mt.uy != null ? [hp + 'h_lv', _bt(0, Mt.uy, Mt.uz - .058).multiply(FLIPX)] : [hp + 'h_l', _bt(0, gl[0], gl[1] - (parts.grip === 'angle' ? .03 : 0))]); else if (H === 'pistol') it.push([hp + 'h_l2', _bt(0, gl[0], gl[1])]); }
  }
  const mao = hi === 1 && it.length > 1 && /^M?h_l/.test(it[it.length - 1][0]) ? it.pop() : null;
  const key = kind + '|' + col + '|' + hi + pre + '|' + JSON.stringify(parts); let geo = GEOC.get(key);
  if (!geo) { geo = mdlBuild(it, true); if (GEOC.size < 160) GEOC.set(key, geo); }
  g.add(new THREE.Mesh(geo, VMMAT));
  if (mao) {
    let gm = GEOC.get('mao|' + key); if (!gm) { gm = mdlBuild([mao], true); if (GEOC.size < 160) GEOC.set('mao|' + key, gm); }
    const m = new THREE.Mesh(gm, VMMAT), gl = Mt.gl || Mt.gr, b = Mt.mb && kind !== 'shotgun' && kind !== 'revolver' ? Mt.mb : [gl[0] * .45 + Mt.gr[0] * .55, gl[1] - .02]; m.userData.pente = [b[1] - gl[1] - .03, gl[0] - b[0]]; g.add(m); g.userData.maoE = m;      // do guarda-mão até o carregador
  }
  if (glass && hi) { const q = GLASS[glass], m = new THREE.Mesh(GLASSG[glass] || (GLASSG[glass] = new THREE.PlaneGeometry(q[0], q[1])), GFX.vidroMira(glass)); m.position.set(0, top + q[2], -(ry + q[3])); m.raycast = () => { }; g.add(m); }
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, bz, -mz); g.add(muzzle); g.userData.muzzle = muzzle; g.userData.aimY = aim; g.userData.adsZ = adsZ; g.userData.mdl = true;
  return g;
}
function gunModel(kind, col = 0x1e1f1c, parts = {}, hi = 0) {
  if (MDL.ok && MDL.o['g_' + kind]) return gunMdl(kind, col, parts, hi);
  const g = new THREE.Group(), m = gunMat(col), m2 = m2Mat;
  const add = (w, h, d, x, y, z, mat = m) => { const b = new THREE.Mesh(BOXG, mat); b.scale.set(w, h, d); b.position.set(x, y, z); g.add(b); return b; };
  let mz = -.85, top = .09;
  if (kind === 'rifle') { add(.07, .1, .7, 0, 0, -.2); add(.06, .14, .22, 0, -.02, .25, m2); add(.05, .16, .07, 0, -.12, -.05); add(.04, .04, .3, 0, .02, -.68); add(.06, .06, .12, 0, .09, -.1); }
  else if (kind === 'smg') { add(.07, .11, .45, 0, 0, -.12); add(.05, .2, .06, 0, -.14, -.12); add(.05, .12, .06, 0, -.1, .06, m2); add(.03, .03, .2, 0, .02, -.43); mz = -.53; }
  else if (kind === 'pistol') { add(.06, .09, .3, 0, 0, -.1); add(.055, .16, .07, 0, -.1, 0, m2); mz = -.27; top = .06; }
  else if (kind === 'revolver') { add(.05, .07, .32, 0, .01, -.14); const cy = new THREE.Mesh(new THREE.CylinderGeometry(.055, .055, .1, 8), m); cy.rotation.x = Math.PI / 2; cy.position.set(0, -.01, -.02); g.add(cy); add(.05, .15, .07, 0, -.1, .06, m2); mz = -.31; top = .06; }
  else if (kind === 'knife') { add(.025, .05, .3, 0, 0, -.2, lam({ color: 0xb8bcc0 })); add(.04, .07, .14, 0, -.01, .02, m2); add(.08, .02, .03, 0, 0, -.05, m2); mz = -.36; }
  else if (kind === 'sniper') { add(.07, .09, 1.0, 0, 0, -.3); add(.07, .15, .3, 0, -.03, .3, m2); add(.035, .035, .35, 0, .01, -.95); const sc = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .34, 8), sightMat); sc.rotation.x = Math.PI / 2; sc.position.set(0, .1, -.12); g.add(sc); mz = -1.12; }
  else if (kind === 'lmg') { add(.09, .12, .8, 0, 0, -.22); add(.07, .14, .26, 0, -.02, .3, m2); add(.14, .14, .16, -.02, -.13, -.15, m2); add(.045, .045, .3, 0, .02, -.75); add(.02, .16, .02, -.05, -.12, -.6, m2); add(.02, .16, .02, .05, -.12, -.6, m2); mz = -.92; }
  else if (kind === 'ak') { const wd = gunMat(0x6b4226); add(.07, .1, .62, 0, 0, -.18); add(.06, .13, .24, 0, -.02, .26, wd); add(.06, .06, .22, 0, -.02, -.32, wd); const mg = add(.05, .18, .08, 0, -.14, -.08); mg.rotation.x = .35; add(.035, .035, .26, 0, .03, -.6); mz = -.75; }
  else if (kind === 'burst') { add(.07, .1, .68, 0, 0, -.2); add(.06, .14, .22, 0, -.02, .25, m2); add(.05, .16, .07, 0, -.12, -.05); add(.03, .07, .22, 0, .1, -.05, m2); add(.04, .04, .3, 0, .02, -.66); mz = -.82; top = .14; }
  else if (kind === 'launcher') { const tb = new THREE.Mesh(new THREE.CylinderGeometry(.065, .065, .55, 10), m); tb.rotation.x = Math.PI / 2; tb.position.set(0, .02, -.25); g.add(tb); add(.06, .14, .2, 0, -.06, .14, m2); add(.05, .14, .06, 0, -.12, -.05); add(.05, .06, .16, 0, .1, -.12, m2); mz = -.55; }
  else if (kind === 'rpg') { const tb = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, 1.1, 10), gunMat(0x4b5530)); tb.rotation.x = Math.PI / 2; tb.position.set(0, .03, -.2); g.add(tb); const wh = new THREE.Mesh(new THREE.ConeGeometry(.09, .26, 8), gunMat(0x3a3a30)); wh.rotation.x = -Math.PI / 2; wh.position.set(0, .03, -.9); g.add(wh); add(.05, .14, .06, 0, -.1, -.1, m2); add(.05, .14, .06, 0, -.1, .1, m2); add(.04, .07, .1, -.07, .1, -.25, m2); mz = -1.05; }
  else if (kind === 'mpistol') { add(.06, .09, .3, 0, 0, -.1); add(.055, .16, .07, 0, -.1, 0, m2); add(.05, .16, .06, 0, -.22, 0, m2); add(.03, .03, .08, 0, .01, -.29); mz = -.34; top = .06; }
  else if (kind === 'dmr') { add(.07, .1, .85, 0, 0, -.25); add(.06, .14, .26, 0, -.02, .3, m2); add(.05, .15, .07, 0, -.12, -.05); add(.035, .035, .3, 0, .01, -.8); mz = -.95; }
  else if (kind === 'fal') { add(.075, .11, .78, 0, 0, -.22); add(.06, .15, .26, 0, -.02, .3, m2); add(.055, .2, .09, 0, -.15, -.06, m2); add(.06, .07, .26, 0, -.01, -.42, m2); add(.035, .035, .34, 0, .02, -.76); add(.05, .05, .07, 0, .02, -.95, sightMat); mz = -1.0; }
  else if (kind === 'vetor') { add(.075, .15, .38, 0, -.02, -.1); add(.05, .22, .06, 0, -.2, -.02, m2); add(.05, .1, .05, 0, -.1, .1, m2); add(.05, .05, .18, 0, .09, -.02, m2); add(.035, .035, .12, 0, .01, -.35); mz = -.42; top = .13; }
  else if (kind === 'auto12') { add(.085, .1, .8, 0, 0, -.22); add(.07, .13, .25, 0, -.03, .3, m2); const dr = new THREE.Mesh(new THREE.CylinderGeometry(.1, .1, .08, 10), m2); dr.rotation.z = Math.PI / 2; dr.position.set(0, -.13, -.1); g.add(dr); add(.06, .06, .3, 0, -.06, -.4, m2); mz = -.66; }
  else if (kind === 'besta') { add(.06, .07, .7, 0, 0, -.15, gunMat(0x4a3423)); add(.55, .035, .05, 0, .02, -.46); add(.05, .13, .22, 0, -.04, .26, m2); add(.05, .14, .06, 0, -.11, 0, m2); add(.015, .015, .5, 0, .05, -.2, lam({ color: 0xd8d8d0 })); mz = -.52; top = .1; }
  else if (kind === 'rotativa') { add(.13, .15, .4, 0, -.02, 0, m2); for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, b = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, .6, 6), m); b.rotation.x = Math.PI / 2; b.position.set(Math.cos(a) * .045, Math.sin(a) * .045, -.48); g.add(b); } add(.12, .12, .05, 0, 0, -.2, sightMat); add(.12, .12, .04, 0, 0, -.76, sightMat); add(.06, .16, .07, 0, -.14, .12, m2); add(.16, .16, .2, -.02, -.16, -.02, m2); mz = -.8; top = .12; }
  else if (kind === 'pesada') { add(.085, .1, 1.1, 0, 0, -.3); add(.08, .17, .34, 0, -.03, .35, m2); add(.04, .04, .5, 0, .01, -1.05); add(.09, .07, .1, 0, .01, -1.32, sightMat); const sc = new THREE.Mesh(new THREE.CylinderGeometry(.058, .058, .42, 8), sightMat); sc.rotation.x = Math.PI / 2; sc.position.set(0, .11, -.14); g.add(sc); add(.02, .2, .02, -.07, -.13, -.7, m2); add(.02, .2, .02, .07, -.13, -.7, m2); mz = -1.38; }
  else if (kind === 'deagle') { add(.07, .11, .36, 0, .01, -.12); add(.06, .18, .08, 0, -.11, .02, m2); add(.035, .03, .1, 0, .0, -.34, sightMat); mz = -.32; top = .08; }
  else if (kind === 'duplas') { add(.055, .085, .28, .07, 0, -.1); add(.05, .15, .065, .07, -.1, 0, m2); add(.055, .085, .28, -.07, 0, -.1); add(.05, .15, .065, -.07, -.1, 0, m2); mz = -.26; top = .06; }
  else if (kind === 'facao') { add(.02, .075, .52, 0, .01, -.32, lam({ color: 0xc4c8cc })); add(.02, .04, .16, 0, .04, -.62, lam({ color: 0xc4c8cc })); add(.04, .07, .16, 0, -.01, .02, gunMat(0x5a3a22)); add(.07, .025, .03, 0, 0, -.06, m2); mz = -.6; }
  else { add(.08, .09, .85, 0, 0, -.25); add(.07, .12, .25, 0, -.03, .28, m2); add(.06, .06, .4, 0, -.07, -.35, m2); mz = -.7; }
  // peças visíveis
  const sight = parts.sight || 'iron';
  if (!WEAP[kind] || !WEAP[kind].melee) {
    if (sight === 'reddot' || sight === 'holo') { add(.05, .05, .08, 0, top + .02, -.08, sightMat); const d = new THREE.Mesh(new THREE.BoxGeometry(.012, .012, .01), dotMat); d.position.set(0, top + .03, -.12); g.add(d); }
    else if (sight === 'scope4' && kind !== 'sniper') { const sc = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, .26, 8), sightMat); sc.rotation.x = Math.PI / 2; sc.position.set(0, top + .03, -.1); g.add(sc); }
    if (parts.barrel === 'sil') { const s = new THREE.Mesh(new THREE.CylinderGeometry(.035, .035, .22, 8), sightMat); s.rotation.x = Math.PI / 2; s.position.set(0, .01, mz - .1); g.add(s); mz -= .22; }
    else if (parts.barrel === 'comp') { add(.06, .06, .08, 0, .01, mz - .03, sightMat); mz -= .07; }
    if (parts.mag === 'ext' && kind !== 'shotgun' && kind !== 'revolver') add(.05, .12, .07, 0, -.24, -.05, m2);
    else if (parts.mag === 'tambor') { const dr = new THREE.Mesh(new THREE.CylinderGeometry(.085, .085, .07, 10), m2); dr.rotation.z = Math.PI / 2; dr.position.set(0, -.2, -.06); g.add(dr); }
    if (sight === 'acog') { add(.05, .06, .16, 0, top + .03, -.08, sightMat); }
    else if (sight === 'scope6' && !(WEAP[kind] || {}).scope) { const sc = new THREE.Mesh(new THREE.CylinderGeometry(.046, .046, .36, 8), sightMat); sc.rotation.x = Math.PI / 2; sc.position.set(0, top + .035, -.1); g.add(sc); }
    if (parts.barrel === 'longo') { add(.03, .03, .2, 0, .01, mz - .1); mz -= .2; }
    if (parts.laser === 'laser') { add(.03, .03, .1, .045, -.01, -.36, sightMat); const d = new THREE.Mesh(new THREE.BoxGeometry(.012, .012, .01), dotMat); d.position.set(.045, -.01, -.415); g.add(d); }
    if (parts.grip === 'bipe') { add(.015, .16, .015, -.05, -.12, mz + .25, m2); add(.015, .16, .015, .05, -.12, mz + .25, m2); }
    if (parts.stock === 'pesada') add(.065, .1, .1, 0, -.05, .42, m2);
    if (parts.grip === 'vert') add(.035, .12, .04, 0, -.1, -.4, m2); else if (parts.grip === 'angle') add(.04, .06, .1, 0, -.07, -.4, m2);
  }
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .01, mz); g.add(muzzle); g.userData.muzzle = muzzle;
  return mergeModel(g);
}
// junta as peças de cor lisa de um modelo numa malha só (menos chamadas de desenho = menos travadas)
const VCMAT = lam({ vertexColors: true }), _mi = new THREE.Matrix4(), _mr = new THREE.Matrix4(), _n3 = new THREE.Matrix3(), _v3 = new THREE.Vector3();
function mergeModel(g) {
  g.updateMatrixWorld(true); _mi.copy(g.matrixWorld).invert();
  const list = []; g.traverse(o => { if (o.isMesh && o.material && (o.material.isGfx ? !o.material._map : o.material.isMeshLambertMaterial && !o.material.map) && !o.material.transparent && !o.material.vertexColors && o !== g.userData.led) list.push(o); });
  if (list.length < 2) return g;
  let vc = 0, ic = 0; list.forEach(m => { const G = m.geometry; vc += G.attributes.position.count; ic += G.index ? G.index.count : G.attributes.position.count; });
  const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), col = new Float32Array(vc * 3), idx = new Uint16Array(ic);
  let vo = 0, io = 0;
  list.forEach(m => {
    const G = m.geometry, P = G.attributes.position, N = G.attributes.normal, c = m.material._col || m.material.color, e = m.material.emissive;
    _mr.multiplyMatrices(_mi, m.matrixWorld); _n3.getNormalMatrix(_mr);
    for (let i = 0; i < P.count; i++) {
      _v3.fromBufferAttribute(P, i).applyMatrix4(_mr); pos.set([_v3.x, _v3.y, _v3.z], (vo + i) * 3);
      _v3.fromBufferAttribute(N, i).applyMatrix3(_n3).normalize(); nor.set([_v3.x, _v3.y, _v3.z], (vo + i) * 3);
      col.set([Math.min(1, c.r + e.r), Math.min(1, c.g + e.g), Math.min(1, c.b + e.b)], (vo + i) * 3);
    }
    if (G.index) for (let i = 0; i < G.index.count; i++) idx[io++] = G.index.getX(i) + vo; else for (let i = 0; i < P.count; i++) idx[io++] = vo + i;
    vo += P.count; m.parent.remove(m);
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere(); g.add(new THREE.Mesh(geo, VCMAT));
  return g;
}
const VMO = [.16, -.13, -.3], VMO0 = [.22, -.22, -.42];   // posição da arma em 1ª pessoa: modelada / de caixas
// clarão do tiro: jato irregular e translúcido, 1 ou 2 quadros, com furo em volta da mira (gfx-fx.js)
const mkFlash = s => GFX.FX.clarao(s);

/* ================= pickups ================= */
const crossTex = tex(64, 64, (g, w, h) => { g.fillStyle = '#eee'; g.fillRect(0, 0, w, h); g.fillStyle = '#d22'; g.fillRect(24, 10, 16, 44); g.fillRect(10, 24, 44, 16); });
const ammoTex = tex(64, 64, (g, w, h) => { g.fillStyle = '#4d5a2f'; g.fillRect(0, 0, w, h); g.fillStyle = '#e3c23a'; g.fillRect(0, 26, w, 12); });
const grenMat = lam({ color: 0x4e5b2c });
function grenModel(kind = 'grenade') {
  if (window.CEN && CEN.ok) { const c = CEN.explosivo(kind, lowProps()); if (c) { if (kind === 'mine') { const l = new THREE.Mesh(new THREE.SphereGeometry(.008, 6, 4), new THREE.MeshBasicMaterial({ color: 0xff2a1a })); l.position.set(-.05, .098, .033); c.add(l); c.userData.led = l; } return c; } }
  const g = new THREE.Group();
  if (kind === 'lgren') { const b = new THREE.Mesh(new THREE.CylinderGeometry(.045, .045, .14, 8), lam({ color: 0xb08a3a })); b.rotation.x = Math.PI / 2; g.add(b); return g; }
  if (kind === 'rocket') { const b = new THREE.Mesh(new THREE.CylinderGeometry(.06, .06, .5, 8), lam({ color: 0x4b5530 })); b.rotation.x = Math.PI / 2; g.add(b); const n = new THREE.Mesh(new THREE.ConeGeometry(.09, .25, 8), lam({ color: 0x3a3a30 })); n.rotation.x = -Math.PI / 2; n.position.z = -.35; g.add(n); const f = new THREE.Mesh(new THREE.SphereGeometry(.09, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffb347 })); f.position.z = .3; g.add(f); return g; }
  if (kind === 'molotov') { const b = new THREE.Mesh(new THREE.CylinderGeometry(.07, .09, .22, 8), lam({ color: 0x5a7a3a, emissive: 0x111100 })); g.add(b); const n = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, .1, 6), lam({ color: 0xd8c8a0 })); n.position.y = .15; g.add(n); return g; }
  if (kind === 'mine') { const b = new THREE.Mesh(new THREE.CylinderGeometry(.18, .2, .07, 10), lam({ color: 0x3c4228 })); g.add(b); const l = new THREE.Mesh(new THREE.BoxGeometry(.04, .03, .04), new THREE.MeshBasicMaterial({ color: 0xff2a1a })); l.position.y = .05; g.add(l); g.userData.led = l; return g; }
  if (kind === 'smoke' || kind === 'flash' || kind === 'flare') { const col = { smoke: 0x8a8f88, flash: 0x9aa0a8, flare: 0xc0392b }[kind]; const b = new THREE.Mesh(new THREE.CylinderGeometry(.065, .065, .2, 8), lam({ color: col })); g.add(b); const c = new THREE.Mesh(BOXG, M.metal); c.scale.set(.05, .05, .05); c.position.y = .12; g.add(c); return g; }
  const b = new THREE.Mesh(new THREE.SphereGeometry(.11, 8, 6), grenMat); b.scale.y = 1.25; g.add(b); const c = new THREE.Mesh(BOXG, M.metal); c.scale.set(.06, .07, .06); c.position.y = .14; g.add(c); return g;
}
function vestModel() { const g = new THREE.Group(); const a = new THREE.Mesh(BOXG, lam({ color: 0x3a4a5a, emissive: 0x0a1420 })); a.scale.set(.55, .6, .22); g.add(a); const b = new THREE.Mesh(BOXG, lam({ color: 0x6fa8ff })); b.scale.set(.3, .1, .24); b.position.y = .12; g.add(b); return g; }
const PICK = [];
const PCOL = { rpg: 0xff7a1a, ak: 0x6fe0ff, burst: 0x6fe0ff, launcher: 0xff7a1a, mpistol: 0x6fe0ff, hp: 0xff5555, ammo: 0xffd23a, gren: 0x9fd04a, armor: 0x6fa8ff, smg: 0x6fe0ff, shotgun: 0x6fe0ff, sniper: 0xd77bff, lmg: 0x6fe0ff, dmr: 0xd77bff };
function pickMesh(type) {
  if (window.CEN && CEN.ok) { const c = CEN.item(type, lowProps()); if (c) return c; }
  if (type === 'hp') return new THREE.Mesh(new THREE.BoxGeometry(.55, .4, .55), lam({ map: crossTex, emissive: 0x331111 }));
  if (type === 'ammo') return new THREE.Mesh(new THREE.BoxGeometry(.6, .35, .4), lam({ map: ammoTex, emissive: 0x222200 }));
  if (type === 'gren') { const m = new THREE.Group(); const a = grenModel('grenade'); a.position.x = -.15; const b = grenModel('smoke'); b.position.x = .15; m.add(a, b); m.scale.setScalar(1.4); return m; }
  if (type === 'armor') return vestModel();
  const m = gunModel(type, 0x2a2a2a); m.scale.setScalar(1.5); return m;
}
function addPick(type, x, z, y = 0) {
  const mesh = pickMesh(type); if (mesh.isGroup) mergeModel(mesh); MAPG.add(mesh);
  // apoiado no chão, parado: arma deitada de lado, item em pé; o giro varia com o lugar
  const arma = !!WEAP[type], ry = hash2(x + 3.1, z + 1.7) * Math.PI * 2; mesh.rotation.order = 'YXZ'; mesh.rotation.set(0, ry, arma ? Math.PI / 2 : 0); if (arma) mesh.scale.setScalar(1.25);
  mesh.position.set(0, 0, 0); mesh.updateMatrixWorld(true); const bb = new THREE.Box3().setFromObject(mesh), ring = new THREE.Object3D();      // o anel virou marca discreta (CEN.marcas); este objeto só guarda "visível"
  const k = { type, x, z, y, mesh, ring, active: true, t: 0, ry, oy: (arma || !(window.CEN && CEN.ok)) && isFinite(bb.min.y) ? .008 - bb.min.y : .004, ox: arma ? -(bb.min.x + bb.max.x) / 2 : 0, oz: arma ? -(bb.min.z + bb.max.z) / 2 : 0 };
  pickPut(k); PICK.push(k);
}
function pickPut(k) { k.mesh.position.set(k.x + k.ox, k.y + k.oy, k.z + k.oz); k.ring.position.set(k.x, k.y + .03, k.z);
}

/* ================= colisão ================= */
/* ================= colisão ================= */
function collide(e, r, h) {
  let gh = 0;
  for (let oi = 0, on = OBS.length; oi < on; oi++) {
    const o = OBS[oi];
    if (o.off) continue;
    const cx = clamp(e.pos.x, o.x0, o.x1), cz = clamp(e.pos.z, o.z0, o.z1);
    const dx = e.pos.x - cx, dz = e.pos.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= (r + .06) * (r + .06)) continue;
    if (e.pos.y >= o.t - 0.46 && e.pos.y < o.t + 0.6) { if (d2 < (r * .7) ** 2 || e.pos.y >= o.t - 0.03) gh = Math.max(gh, o.t); continue; }
    if (d2 >= r * r) continue;
    if (e.pos.y + h <= o.b || e.pos.y >= o.t) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2), push = r - d; e.pos.x += dx / d * push; e.pos.z += dz / d * push; if (e.vel) { const vn = (e.vel.x * dx + e.vel.y * dz) / d; if (vn < 0) { e.vel.x -= vn * dx / d; e.vel.y -= vn * dz / d; } } }
    else {
      pushOut(e, o.x0 - r, o.x1 + r, o.z0 - r, o.z1 + r);
    }
  }
  for (let ri = 0; ri < RAMPS.length; ri++) {
    const R = RAMPS[ri];
    const inside = e.pos.x > R.x0 - r * .5 && e.pos.x < R.x1 + r * .5 && e.pos.z > R.z0 - r * .5 && e.pos.z < R.z1 + r * .5;
    if (!inside) continue;
    const hr = rampH(R, e.pos.x, e.pos.z);
    if (e.pos.y >= hr - .55) gh = Math.max(gh, hr);
    else if (e.pos.y + h > 0) { // por baixo/lateral da rampa: empurra para fora pelo lado mais perto
      pushOut(e, R.x0 - r * .5, R.x1 + r * .5, R.z0 - r * .5, R.z1 + r * .5);
    }
  }
  const L = CFG.half - r;
  e.pos.x = clamp(e.pos.x, -L, L); e.pos.z = clamp(e.pos.z, -L, L);
  return gh;
}
// empurra para fora da caixa pelo lado mais perto
function pushOut(e, x0, x1, z0, z1) {
  const a = e.pos.x - x0, b = x1 - e.pos.x, c = e.pos.z - z0, d = z1 - e.pos.z, m = Math.min(a, b, c, d);
  if (m === a) e.pos.x -= a; else if (m === b) e.pos.x += b; else if (m === c) e.pos.z -= c; else e.pos.z += d;
}
// altura do chão sob um ponto (para granadas e destroços)
function groundAt(x, y, z) {
  let gh = 0;
  for (let i = 0; i < OBS.length; i++) { const o = OBS[i]; if (!o.off && x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && o.t <= y + .25) gh = Math.max(gh, o.t); }
  for (const R of RAMPS) if (x > R.x0 && x < R.x1 && z > R.z0 && z < R.z1) { const h = rampH(R, x, z); if (h <= y + .4) gh = Math.max(gh, h); }
  return gh;
}
function ladderAt(p) {
  for (const l of LADDERS) if (p.pos.x > l.x0 - .15 && p.pos.x < l.x1 + .15 && p.pos.z > l.z0 - .15 && p.pos.z < l.z1 + .15 && p.pos.y < l.top + .2 && p.pos.y > l.y0 - .5) return l;
  return null;
}

/* ================= efeitos ================= */
/* ================= efeitos ================= */
const tracers = [];
for (let i = 0; i < 28; i++) {
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xffe08a, transparent: true, opacity: .9 })); l.visible = false; l.frustumCulled = false; scene.add(l); tracers.push({ l, t: 0 });
}
let tri = 0;
// partículas, marcas de bala, estilhaços e cápsulas: gfx-fx.js
GFX.FX.init({ scene, hemi, sun, OBS, groundAt, get RAYCHUNK() { return RAYCHUNK; }, piso: pisoTipo, tv: isTV, leve: LOWGFX,
  meta: k => MDL.ok && MDL.o['g_' + k] ? MDL.o['g_' + k].meta : null,
  som: (k, p) => { const me = H[ME]; if (ROLE === 'tv' || !me) return; const d = me.pos.distanceTo(p); if (d < 7) sfx(k, .5 * (1 - d / 7), sfxAmb(k, p.x, p.y, p.z)); },
  luzTiro: (p, k) => { if (LOWGFX || boomLight.intensity > 1.2) return; boomLight.position.copy(p); boomLight.intensity = Math.max(boomLight.intensity, .75 * k); } });
// material do chão no ponto: rua é asfalto, o resto depende do mapa
function pisoTipo(x, z) { for (const r of ROADS) if (Math.abs(x - r[0]) < r[2] / 2 && Math.abs(z - r[1]) < r[3] / 2) return 0; return (MAPS[MAPID] || {}).ground === 'mud' ? 3 : 0; }
// o risco do tiro nasce na boca do cano que ESTE aparelho está desenhando: arma em 1ª pessoa para quem atira, arma do boneco para os outros
const _mz = new THREE.Vector3();
function muzzleFor(i, a) {
  if (i == null || ROLE === 'tv') return a; const q = AG.find(o => o.i === i); if (!q || q.drone || q.droneC) return a;
  if (i === ME && q.alive && q.cam) {
    q.cam.updateMatrixWorld(true); const v = q.vm && q.vm[q.cur];
    return v && v.visible && v.userData.muzzle ? v.userData.muzzle.getWorldPosition(_mz) : q.cam.localToWorld(_mz.set(.04, -.1, -.7));      // com luneta a arma some: sai logo abaixo do centro
  }
  return q.gun3 && q.gun3.userData.muzzle ? q.gun3.userData.muzzle.getWorldPosition(_mz) : a;
}
function tracer(a, b, who) { EV(['tr', r2(a.x), r2(a.y), r2(a.z), r2(b.x), r2(b.y), r2(b.z), who == null ? -1 : who]); a = muzzleFor(who == null || who < 0 ? null : who, a); const T = tracers[tri++ % tracers.length]; T.who = who; { const q = who == null || who < 0 ? null : AG.find(o => o.i === who); T.arma = q ? q.cur : ''; } const p = T.l.geometry.attributes.position.array; p[0] = a.x; p[1] = a.y; p[2] = a.z; p[3] = b.x; p[4] = b.y; p[5] = b.z; T.l.geometry.attributes.position.needsUpdate = true; T.l.material.color.setRGB(1, .72, .34).multiplyScalar(3 / Math.max(.3, GFX.exposure)); T.l.visible = true; T.t = .06; }
// a arma recua no mesmo quadro em que atira: depois de posicionar câmera e arma, o risco é preso de novo à boca que está na tela
function tracerFix(v) {
  for (const T of tracers) {
    if (T.t <= 0 || T.who == null || T.who < 0) continue; const q = AG.find(o => o.i === T.who); if (!q || !q.alive || q.drone || q.droneC || q.cur !== T.arma) continue; let m = null;
    if (q === v) { const w = q.vm && q.vm[q.cur]; q.cam.updateMatrixWorld(true); m = w && w.visible && w.userData.muzzle ? w.userData.muzzle.getWorldPosition(_mz) : q.cam.localToWorld(_mz.set(.04, -.1, -.7)); }
    else if (q.gun3 && q.gun3.userData.muzzle) m = q.gun3.userData.muzzle.getWorldPosition(_mz);
    if (!m) continue; const A = T.l.geometry.attributes.position; A.array[0] = m.x; A.array[1] = m.y; A.array[2] = m.z; A.needsUpdate = true;
  }
}
function spark(pt, col) { EV(['sp', r2(pt.x), r2(pt.y), r2(pt.z), col || 0]); GFX.FX.impacto(pt, col); }
function debris(pos, n, col, speed, size = [.25, .08, .45]) {
  EV(['db', r2(pos.x), r2(pos.y), r2(pos.z), n, col, speed, size]);
  GFX.FX.estilhacos(pos, n, col, speed, size);
}
function boomFx(pos, R) {
  EV(['bo', r2(pos.x), r2(pos.y), r2(pos.z), R]);
  GFX.FX.explosao(pos, R);
  boomLight.position.copy(pos).y += 1; boomLight.intensity = 3;
}
function blowBarrel(b, owner) {
  if (!b.alive) return;
  b.alive = false; b.m.visible = false; b.o.off = true; b.t = 30;
  debris(new THREE.Vector3(b.x, .6, b.z), 6, 0x8a2016, 10, [.3, .05, .3]);
  explode(new THREE.Vector3(b.x, .7, b.z), owner, 6, 120, 'BARRIL');
}
function breakCrate(c, by) {
  if (!c.alive) return;
  if (c.kind) { c.alive = false; c.open = false; c.t = c.kind === 'glass' ? 70 : 100; brkShow(c); sfxAt(c.kind === 'glass' ? 'glass' : 'crate', c.m.position, c.kind === 'glass' ? .9 : 1); debris(c.m.position, c.kind === 'glass' ? 10 : 8, BRKCOL[c.kind], 6, c.kind === 'glass' ? [.1, .1, .02] : [.3, .08, .12]); return; }
  c.alive = false; c.m.visible = false; c.o.off = true; c.t = 45;
  sfxAt('crate', c.m.position);
  debris(c.m.position, 9, 0x9a7440, 7);
  if (Math.random() < .4) { const r = Math.random(); dropPick(c.x, c.z, r < .3 ? 'ammo' : r < .55 ? 'hp' : r < .8 ? 'gren' : 'armor', c.y0); }
}

/* ================= agentes: jogadores humanos (0..5) e bots (6..) ================= */
const AG = [];                                    // todos os agentes
const H = [];                                     // humanos por vaga (0..5)
let mode = ['solo', 'ffa', 'teams', 'gg', 'ctf', 'dom', 'rei', 'inf', 'br', 'sd', 'ref', 'cmb', 'coop'].includes(store('as-mode')) ? store('as-mode') : 'ffa';
const SET = Object.assign({ map: 'campo', time: 360, kills: 20, bots: 3, diff: 'medio', split: 'auto' }, (() => { try { return JSON.parse(store('as-set')) || {}; } catch (e) { return {}; } })());
const DIFF = {
  facil:   { nome: 'FÁCIL',   react: .8,  err: .11,  turn: 2.6, aggr: .35, cover: .2, exp: .15, burst: .35 },
  medio:   { nome: 'MÉDIO',   react: .45, err: .06,  turn: 4.2, aggr: .6,  cover: .5, exp: .35, burst: .6 },
  dificil: { nome: 'DIFÍCIL', react: .22, err: .028, turn: 7,   aggr: .85, cover: .8, exp: .6,  burst: .9 }
};
const vmLayer = i => 10 + i;                       // camada do modelo em 1ª pessoa do humano i
function newAgent(i, bot) {
  const a = {
    i, bot: !!bot, name: bot ? 'BOT' : 'P' + (i + 1), team: 0, color: AS.PCOL[i % 6],
    prof: null, kitI: 0, nextKit: -1, char: null, charId: '', cam: null, vm: {}, hg: null,
    pos: new THREE.Vector3(0, -50, 0), vel: new THREE.Vector2(), vy: 0, yaw: 0, pitch: 0, rec: 0, ground: true, eyeH: CFG.eye,
    hp: 100, ar: 0, alive: false, rt: 0, inv: 0, kills: 0, deaths: 0, shots: 0, hits: 0, heads: 0, zk: 0, score: 0,
    w: {}, slots: ['rifle', 'pistol'], cur: 'rifle', st: {}, med: 1, expT: 'grenade', expN: 2, tacT: 'smoke', tacN: 2,
    cd: 0, rl: 0, swapT: 0, throwT: 0, prevF: false, flashT: 0, bob: 0, deadT: 0, kickBack: 0, shake: 0, healT: 0, blind: 0, markT: 0, markBy: -1,
    crouch: false, adsT: false, ads: 0, sprint: false, onLadder: false, slideT: 0, stun: 0, zip: null, firedT: 0, loudT: 0, snap: null, afT: 0, afOn: false,
    inp: { mx: 0, my: 0, f: false, sp: false, ah: false }, ctr: { j: 0, r: 0, s: 0, c: 0, a: 0, g: 0, h: 0, t: 0, m: 0, q: 0, e: 0, x: 0 }, seen: null, lastQ: 0, pdx: 0, pdy: 0,
    opt: { af: false, aa: .6 }, rtt: 0, conn: null, connected: false, ready: false, last: 0, active: false, view: -1,
    hurtT: 0, dmgA: 0, hitT: 0, headHit: false, noteT: 0, note: '', noteBig: false, hint: '', meleeT: 0, mines: [],
    hit: [], hb: null, hh: null, gun3: null, gun3k: '', ai: null
  };
  // caixas de acerto (invisíveis)
  const inv = new THREE.MeshBasicMaterial({ visible: false });
  a.body = new THREE.Group(); scene.add(a.body);
  a.hb = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, 1.48, 8), inv); a.hb.position.y = .74; a.hb.userData = { ag: a, head: false };
  a.hh = new THREE.Mesh(new THREE.SphereGeometry(.24, 8, 6), inv); a.hh.position.y = 1.72; a.hh.userData = { ag: a, head: true };
  a.body.add(a.hb, a.hh); RAYOBJ.push(a.hb, a.hh);
  // marcador acima da cabeça
  a.mk = new THREE.Mesh(new THREE.ConeGeometry(.16, .3, 4), new THREE.MeshBasicMaterial({ color: hex(a.color) }));
  a.mk.rotation.x = Math.PI; a.mk.position.y = 2.35; a.body.add(a.mk);
  a.body.visible = false;
  if (!bot) {
    a.cam = new THREE.PerspectiveCamera(52, 2, 0.05, 200); a.cam.rotation.order = 'YXZ';
    a.cam.layers.set(0); a.cam.layers.enable(vmLayer(i)); scene.add(a.cam);
    a.hg = grenModel(); a.hg.traverse(o => o.layers.set(vmLayer(i))); a.hg.position.set(-.25, -.3, -.45); a.hg.visible = false; a.cam.add(a.hg);
  }
  AG.push(a);
  return a;
}
for (let i = 0; i < MAXH; i++) H.push(newAgent(i, false));
const BOTS = [];
function ensureBots(n) { while (BOTS.length < n) BOTS.push(newAgent(MAXH + BOTS.length, true)); }
const living = () => AG.filter(a => a.active);
const TM = () => ['teams', 'ctf', 'dom', 'rei', 'inf', 'sd', 'ref', 'cmb'].includes(mode), OBJM = () => ['ctf', 'dom', 'rei', 'sd', 'ref', 'cmb'].includes(mode), NOKL = () => OBJM() || mode === 'inf' || mode === 'br' || mode === 'gg';
const enemies = (a, b) => a !== b && !(mode === 'coop') && !(TM() && a.team === b.team);
const sameSide = (a, b) => a === b || mode === 'coop' || (TM() && a.team === b.team);
const agColor = a => TM() ? AS.TEAMCOL[a.team] : a.color;
const agLabel = a => `<b style="color:${agColor(a)}">${!a.bot && a.prof && AS.rank ? '<small style="opacity:.75">' + AS.rank(a.prof.xp | 0).sig + '</small> ' : ''}${esc(a.name)}</b>`;

/* ---------- personagem 3D ---------- */
function setChar(a, id) {
  id = AS.charById(id).id;
  if (a.charId === id && a.char) return;
  a.charId = id;
  AS.loadChar(id).then(g => {
    if (a.charId !== id) return;
    if (a.char) a.body.remove(a.char.g);
    const C = AS.makeChar(g, { cor: agColor(a) });
    C.setLayer(0); C._l = 0;
    const k = AS.charById(id).h / 1.8;
    a.hb.scale.set(1, k, 1); a.hb.position.y = .74 * k; a.hh.position.y = 1.72 * k * (id === 'vareta' ? .98 : 1); a.mk.position.y = 2.35 * k;
    a.char = C; a.olC = undefined; a.tnC = undefined; a.cl = false; a.body.add(C.g); a.gun3k = ''; syncGun3(a); if (SHADOWS) C.g.traverse(o => { if (o.isMesh || o.isSkinnedMesh) o.castShadow = true; });
  }).catch(() => { });
}
function syncGun3(a) {
  const key = a.cur + '|' + (a.st[a.cur] ? a.st[a.cur].color : 0);
  if (a.gun3k === key || !a.char) return;
  if (a.gun3) a.char.g.remove(a.gun3);
  const parts = (a.w[a.cur] && a.w[a.cur].parts) || {};
  const g = gunModel(a.cur, a.st[a.cur] ? a.st[a.cur].color : 0x1e1f1c, parts);
  const k = AS.charById(a.charId).h / 1.8;
  g.position.set(.1, 1.24 * k, -.42); g.scale.setScalar(.95);
  const fl = mkFlash(.55); fl.position.copy(g.userData.muzzle.position); fl.visible = false; g.add(fl); g.userData.flash = fl;
  g.traverse(o => o.layers.set(a.char && a.char._l ? a.char._l : 0));
  a.char.g.add(g); a.gun3 = g; a.gun3k = key;
}

/* ---------- kits ---------- */
function kitOf(a) {
  const P = a.prof || AS.defProfile();
  const i = a.nextKit >= 0 ? a.nextKit : a.kitI;
  return P.kits[clamp(i, 0, 2)] || AS.defKit(0);
}
function vmFor(a, wid) {
  const st = a.st[wid], key = wid + '|' + (st ? st.color : 0) + '|' + JSON.stringify((a.w[wid] && a.w[wid].parts) || {});
  if (a.vm[wid] && a.vm[wid].userData.key === key) return a.vm[wid];
  if (a.vm[wid]) a.cam.remove(a.vm[wid]);
  const gm = gunModel(wid, st ? st.color : 0x1e1f1c, (a.w[wid] && a.w[wid].parts) || {}, 1); gm.scale.setScalar(.6); gm.position.set(.2, -.2, -.4);
  const f = mkFlash(.34); f.position.copy(gm.userData.muzzle.position); f.visible = false; gm.add(f); gm.userData.flash = f;
  gm.traverse(o => o.layers.set(vmLayer(a.i))); gm.traverse(o => { if (o.isMesh && !o.material.transparent) o.renderOrder = -5; });      // a arma tapa um quinto da tela: pintada antes, o que fica atrás dela nem é iluminado
  gm.visible = false; gm.userData.key = key; a.cam.add(gm); a.vm[wid] = gm;
  return gm;
}
function giveWeapon(a, slot, wid, parts) {
  const S = AS.stats(wid, parts);
  a.st[wid] = S;
  a.w[wid] = { mag: S.mag, res: S.res, parts: parts || {} };
  const i = slot === 'pri' ? 0 : 1, old = a.slots[i];
  a.slots[i] = wid;
  if (old && old !== wid && !a.slots.includes(old)) { delete a.w[old]; if (a.vm[old]) a.vm[old].visible = false; }
}
function resetLoadout(a) {
  const K = kitOf(a); if (a.nextKit >= 0) { a.kitI = a.nextKit; a.nextKit = -1; }
  a.w = {}; a.st = {}; a.slots = [null, null];
  Object.values(a.vm).forEach(v => v.visible = false);
  giveWeapon(a, 'pri', K.pri.id, K.pri); giveWeapon(a, 'sec', K.sec.id, K.sec);
  const fx = a.gfx = AS.gearFx(a.bot ? null : a.prof);
  a.expT = K.exp; a.expN = 2 + fx.exp; a.tacT = K.tac; a.tacN = 2 + fx.tac; a.med = Math.max(a.med | 0, fx.med); a.ar = Math.max(a.ar | 0, fx.armor);
  if (fx.ammo !== 1) a.slots.forEach(n => { if (n && a.w[n]) a.w[n].res = Math.round(a.w[n].res * fx.ammo); });
  setWeapon(a, a.slots[0]);
  if (mode === 'inf' && a.inf) { a.w = {}; a.st = {}; a.slots = [null, null]; giveWeapon(a, 'sec', 'knife', {}); setWeapon(a, 'knife'); a.expN = 0; a.tacN = 1; }
  if (mode === 'gg') ggLoadout(a);
}
// Corrida Armada: só a arma do nível + faca
function ggLoadout(a) {
  const wid = AS.GG[Math.min(AS.GG.length - 1, a.gg | 0)], W = WEAP[wid];
  a.w = {}; a.st = {}; a.slots = [null, null]; Object.values(a.vm).forEach(v => v.visible = false);
  if (W.slot === 'pri') { giveWeapon(a, 'pri', wid, { sight: W.scope ? undefined : 'reddot' }); giveWeapon(a, 'sec', 'knife', {}); } else giveWeapon(a, 'sec', wid, {});
  a.w[wid].res = Math.max(a.w[wid].res, a.st[wid].mag * 6); a.expN = 0; a.tacN = 1; setWeapon(a, wid);
}
function ggKill(a, v, what) {
  const melee = what === WEAP.knife.name || what === WEAP.facao.name, last = AS.GG.length - 1;
  if (melee && (a.gg | 0) < last && (v.gg | 0) > 0) { v.gg--; note(v, '🔪 VOCÊ PERDEU UM NÍVEL', true); }
  if ((a.gg | 0) >= last) { if (melee) { modeWin = { ag: a }; setTimeout(() => { if (state === 'play') endMatch(); }, 700); } return; }
  if (what !== WEAP[AS.GG[a.gg | 0]].name && !melee) return;          // abate com explosão/outra coisa não conta
  a.gg = (a.gg | 0) + 1; ggLoadout(a); sfxAt('pick', a.pos, 1, a);
  note(a, a.gg >= last ? '🏁 ÚLTIMA ARMA: FACÃO!' : `⬆ ARMA ${a.gg + 1}/${AS.GG.length}: ${WEAP[AS.GG[a.gg]].name}`, true);
  if (a.gg === last) feed(`${agLabel(a)} chegou ao <b>FACÃO</b>! Falta um abate.`);
}
function setWeapon(a, k) {
  a.cur = k; a.rl = 0; a.swapT = .35; a.healT = 0;
  if (a.cam) { Object.entries(a.vm).forEach(([n, v]) => v.visible = false); vmFor(a, k); }
  syncGun3(a);
}

/* ---------- surgir ---------- */
const SPAWNS = [], COOP_SPAWN = [];
function spawn(a, first) {
  let best = SPAWNS[0], bd = -1e9;
  if (mode === 'coop') {
    const list = first ? COOP_SPAWN : SPAWNS;
    list.forEach((s, k) => {
      let d = 99; ZOMB.forEach(z => { if (z.alive) d = Math.min(d, Math.hypot(s[0] - z.pos.x, s[1] - z.pos.z)); });
      if (first) d = -k * 3 + (AG.some(o => o !== a && o.active && o.alive && Math.hypot(o.pos.x - s[0], o.pos.z - s[1]) < 1) ? -100 : 0);
      else AG.forEach(o => { if (o !== a && o.active && o.alive) d -= Math.hypot(s[0] - o.pos.x, s[1] - o.pos.z) * .25; });
      if (d > bd) { bd = d; best = s; }
    });
  } else {
    SPAWNS.forEach(s => {
      let d = 1e9;
      AG.forEach(o => { if (o === a || !o.active || !o.alive) return; const dd = Math.hypot(s[0] - o.pos.x, s[1] - o.pos.z); if (enemies(a, o)) d = Math.min(d, dd); else d = Math.min(d, dd + 30); });
      if (TM()) d += (a.team === 0 ? -s[1] : s[1]) * (first || OBJM() ? 3 : .4);
      d += Math.random() * (first ? 4 : 10);
      if (d > bd) { bd = d; best = s; }
    });
  }
  a.pos.set(best[0], best[2] || 0, best[1]); a.vy = 0; a.vel.set(0, 0);
  a.yaw = Math.atan2(best[0], best[1]); a.pitch = 0; a.rec = 0;
  a.hp = CFG.hp; a.ar = 0; a.alive = true; a.inv = 1.5; a.deadT = 0; a.crouch = false; a.adsT = false; a.ads = 0; a.zip = null; a.slideT = 0; a.stun = 0; a.healT = 0; a.blind = 0; opsClear(a);
  a.body.visible = a.active; a.body.rotation.set(0, 0, 0);
  if (a.char) { a.char.curName = ''; a.char.play('parado', 0); }
  resetLoadout(a);
  if (mode === 'inf' && a.inf) a.hp = 150;
  if (a.ai) a.ai.tg = null;
  if (a.i === ME && ROLE === 'host') { LOCAL.yaw = a.yaw; LOCAL.pitch = 0; }
}
function separateAgents() {
  const L = AG.filter(a => a.active && a.alive);
  for (let x = 0; x < L.length; x++) for (let y = x + 1; y < L.length; y++) {
    const a = L[x], b = L[y], dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), m = CFG.r * 2;
    if (d < m && d > 1e-4 && Math.abs(a.pos.y - b.pos.y) < 1.7) { const k = (m - d) / 2 / d; a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k; }
  }
}


/* ================= explosivos e complementares ================= */
const THR = [];      // objetos arremessados
for (let i = 0; i < 16; i++) { const m = new THREE.Group(); m.visible = false; scene.add(m); THR.push({ m, kind: '', pos: new THREE.Vector3(), vel: new THREE.Vector3(), t: 0, on: false, owner: null, hit: false }); }
const THR_MODELS = {};
function thrModel(T, kind) { if (T.kind === kind && T.m.children.length) return; T.m.clear(); T.m.add(grenModel(kind)); T.kind = kind; }
const FUSE = { grenade: 2.3, molotov: 4, smoke: 1.4, flash: 1.3, flare: 1.1 };
function throwExp(a, tactical) {
  const kind = tactical ? a.tacT : a.expT;
  if (tactical ? a.tacN <= 0 : a.expN <= 0) { note(a, tactical ? 'SEM COMPLEMENTAR' : 'SEM EXPLOSIVO'); sfx('empty'); return false; }
  if (a.healT > 0) a.healT = 0;
  if (kind === 'mine') return placeMine(a);
  const g = THR.find(x => !x.on); if (!g) return false;
  if (tactical) a.tacN--; else a.expN--;
  a.throwT = .5; sfxAt('pin', a.pos); thrModel(g, kind);
  onceAnim(a, 'arremessar', .06, 1.6);
  eye(a, g.pos); tmpD.set(0, 0, -1).applyEuler(new THREE.Euler(a.pitch, a.yaw, 0, 'YXZ'));
  g.pos.addScaledVector(tmpD, .5);
  g.vel.copy(tmpD).multiplyScalar(15); g.vel.y += 4; g.vel.x += a.vel.x * .6; g.vel.z += a.vel.y * .6;
  g.t = FUSE[kind] || 2; g.on = true; g.owner = a; g.hit = false; g.m.visible = true;
  return true;
}
function updThrown(dt) {
  for (const g of THR) {
    if (!g.on) continue;
    const PJ = g.kind === 'lgren' || g.kind === 'rocket';
    g.t -= dt; g.vel.y -= (g.kind === 'rocket' ? 0 : g.kind === 'lgren' ? 11 : 20) * dt;
    let touched = false, hitA = false;
    const PJn = PJ ? Math.max(3, Math.ceil(g.vel.length() * dt / .5)) : 3; // projétil rápido: passos menores para não atravessar ninguém
    for (let s = 0; s < PJn && !hitA; s++) {
      g.pos.addScaledVector(g.vel, dt / PJn);
      if (PJ && (g.arm || 0) - dt <= 0) { for (const o of AG) { if (!o.active || !o.alive || o === g.owner) continue; if (Math.hypot(o.pos.x - g.pos.x, o.pos.y + (o.crouch ? .7 : 1) - g.pos.y, o.pos.z - g.pos.z) < 1.05) { hitA = true; break; } }
        if (!hitA) for (const z of ZOMB) { if (z.alive && Math.hypot(z.pos.x - g.pos.x, z.pos.y + 1 - g.pos.y, z.pos.z - g.pos.z) < 1.1) { hitA = true; break; } } }
      const gh = groundAt(g.pos.x, g.pos.y, g.pos.z) + .12;
      if (g.pos.y < gh) { g.pos.y = gh; if (g.vel.y < 0) g.vel.y *= -.35; g.vel.x *= .82; g.vel.z *= .82; touched = true; }
      for (const o of OBS) {
        if (o.off) continue;
        const r = .12;
        if (g.pos.x > o.x0 - r && g.pos.x < o.x1 + r && g.pos.z > o.z0 - r && g.pos.z < o.z1 + r && g.pos.y > o.b - r && g.pos.y < o.t + r) {
          const pen = [[g.pos.x - (o.x0 - r), 'x', -1], [(o.x1 + r) - g.pos.x, 'x', 1], [g.pos.z - (o.z0 - r), 'z', -1], [(o.z1 + r) - g.pos.z, 'z', 1], [g.pos.y - (o.b - r), 'y', -1], [(o.t + r) - g.pos.y, 'y', 1]].sort((a, b) => a[0] - b[0])[0];
          g.pos[pen[1]] += pen[0] * pen[2]; g.vel[pen[1]] *= -.4; touched = true;
          if (pen[1] === 'y' && pen[2] > 0) { g.vel.x *= .82; g.vel.z *= .82; }
        }
      }
      const L = CFG.half - .15; if (Math.abs(g.pos.x) > L) { g.pos.x = Math.sign(g.pos.x) * L; g.vel.x *= -.4; touched = true; } if (Math.abs(g.pos.z) > L) { g.pos.z = Math.sign(g.pos.z) * L; g.vel.z *= -.4; touched = true; }
    }
    if (PJ) { // projétil: aponta na direção do voo e explode ao tocar em algo ou alguém
      g.m.position.copy(g.pos); if (g.desT > 0) { g.m.position.addScaledVector(g.des, g.desT / .15); g.desT -= dt; } g.m.lookAt(tmpV.copy(g.m.position).sub(g.vel)); g.arm = (g.arm || 0) - dt;
      if (g.kind === 'rocket' && Math.random() < .7) spark(g.pos, 0xffaa33);
      if ((touched && g.arm <= 0) || hitA || g.t <= 0 || (touched && g.kind === 'rocket')) {
        g.on = false; g.m.visible = false;
        if (g.kind === 'rocket') explode(g.pos.clone(), g.owner, 6.5, 165, 'RPG'); else explode(g.pos.clone(), g.owner, 5, 115, 'LANÇA-GRANADAS');
      }
      continue;
    }
    g.m.position.copy(g.pos); g.m.rotation.x += dt * 8; g.m.rotation.z += dt * 5;
    const k = g.kind;
    if (k === 'molotov' && (touched || g.t <= 0)) { g.on = false; g.m.visible = false; startFire(g.pos.clone().setY(groundAt(g.pos.x, g.pos.y + .3, g.pos.z)), g.owner); continue; }
    if (g.t > 0) continue;
    g.on = false; g.m.visible = false;
    if (k === 'grenade') explode(g.pos.clone(), g.owner, 6.5, 130, 'GRANADA');
    else if (k === 'smoke') startSmoke(g.pos.clone());
    else if (k === 'flash') flashBang(g.pos.clone(), g.owner);
    else if (k === 'flare') flareAt(g.pos.clone(), g.owner);
  }
}
/* --- fogo (molotov) --- */
const FIRES = [];
for (let i = 0; i < 4; i++) {
  const g = new THREE.Group();      // labaredas: gfx-fx.js
  const light = new THREE.PointLight(0xff8a2a, 0, 9); light.visible = !LOWGFX; scene.add(light);      // fora do grupo: se a contagem de luzes mudasse, todos os materiais recompilariam na primeira labareda
  g.visible = false; scene.add(g); FIRES.push({ g, light, pos: new THREE.Vector3(), t: 0, owner: null, R: 3.2 });
}
function startFire(pos, owner) {
  const F = FIRES.find(f => f.t <= 0) || FIRES[0];
  F.pos.copy(pos); F.g.position.copy(pos); F.t = 6.5; F.owner = owner; F.g.visible = true; sfxAt('boom', pos, .5);
}
function updFires(dt, t) {
  for (const F of FIRES) {
    if (F.t <= 0) continue;
    F.t -= dt; const k = Math.min(1, F.t / 1.2);
    F.light.position.set(F.pos.x, F.pos.y + 1, F.pos.z); F.light.intensity = 1.6 * k + Math.sin(t * 20) * .3;
    if (F.t <= 0) { F.g.visible = false; F.light.intensity = 0; continue; }
    for (const a of AG) {
      if (!a.active || !a.alive) continue;
      if (Math.hypot(a.pos.x - F.pos.x, a.pos.z - F.pos.z) < F.R && Math.abs(a.pos.y - F.pos.y) < 1.2) {
        if (F.owner && F.owner !== a && sameSide(F.owner, a)) continue;
        damage(a, (a === F.owner ? 8 : 22) * dt, F.owner || a, 'MOLOTOV', F.pos, true);
      }
    }
    for (const z of ZOMB) if (z.alive && Math.hypot(z.pos.x - F.pos.x, z.pos.z - F.pos.z) < F.R) hurtZombie(z, 34 * dt, F.owner, false, null);
  }
}
/* --- fumaça --- */
const SMOKES = [];
for (let i = 0; i < 4; i++) SMOKES.push({ g: new THREE.Object3D(), pos: new THREE.Vector3(), t: 0, R: 0 });      // desenho: gfx-fx.js
function startSmoke(pos) { const S = SMOKES.find(s => s.t <= 0) || SMOKES[0]; S.pos.copy(pos).setY(groundAt(pos.x, pos.y + .3, pos.z)); S.g.position.copy(S.pos); S.t = 13; S.g.visible = true; sfxAt('zip', pos, .5); }
function updSmokes(dt, t) {
  for (const S of SMOKES) {
    if (S.t <= 0) continue;
    S.t -= dt; const age = 13 - S.t, grow = Math.min(1, age / 1.6), fade = Math.min(1, S.t / 2.5);
    S.R = 4.6 * grow * (fade > .3 ? 1 : fade / .3);
    if (S.t <= 0) S.g.visible = false;
  }
}
// a linha a→b atravessa alguma fumaça?
function smokeBlocks(a, b) {
  for (const S of SMOKES) {
    if (S.t <= 0 || S.R < 1) continue;
    const c = tmpV.set(S.pos.x, S.pos.y + 1.4, S.pos.z), ab = tmpD.subVectors(b, a), l2 = ab.lengthSq();
    const t = l2 ? clamp(((c.x - a.x) * ab.x + (c.y - a.y) * ab.y + (c.z - a.z) * ab.z) / l2, 0, 1) : 0;
    const dx = a.x + ab.x * t - c.x, dy = a.y + ab.y * t - c.y, dz = a.z + ab.z * t - c.z;
    if (dx * dx + dy * dy * .5 + dz * dz < S.R * S.R) return true;
  }
  return false;
}
/* --- granada de luz --- */
const flashLight = new THREE.PointLight(0xffffff, 0, 30); scene.add(flashLight); flashLight.visible = !LOWGFX;
function flashBang(pos, owner, noSelf) {
  flashLight.position.copy(pos).y += .5; flashLight.intensity = 6; EV(['fb', r2(pos.x), r2(pos.y + .5), r2(pos.z)]); sfxAt('boom', pos, .6); sfxAt('flash', pos, 1);
  for (const a of AG) {
    if (!a.active || !a.alive) continue;
    eye(a, eyeV); const d = eyeV.distanceTo(pos); if (d > 17) continue;
    if (losBlocked(eyeV, pos)) continue;
    tmpV.subVectors(pos, eyeV).normalize(); tmpD.set(0, 0, -1).applyEuler(new THREE.Euler(a.pitch, a.yaw, 0, 'YXZ'));
    const look = clamp((tmpV.dot(tmpD) + .3) / 1.3, 0, 1), k = look * (1 - d / 17);
    if (owner && a !== owner && sameSide(owner, a)) continue;
    if (noSelf && a === owner) continue;
    a.blind = Math.max(a.blind, 3.2 * k + .4 * (1 - d / 17)); vib(a, 200);
  }
  for (const z of ZOMB) if (z.alive && z.pos.distanceTo(pos) < 12) z.stunT = 2.5;
}
/* --- sinalizador --- */
const flareL = new THREE.PointLight(0xff3030, 0, 26); scene.add(flareL); flareL.visible = !LOWGFX;
const flareB = new THREE.Mesh(new THREE.SphereGeometry(.25, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff4a3a })); flareB.visible = false; scene.add(flareB);
let flareT = 0;
function flareAt(pos, owner) {
  flareB.position.copy(pos).y += 6; flareL.position.copy(flareB.position); flareT = 8; flareB.visible = true; sfxAt('zip', pos, .6);
  let n = 0;
  for (const a of AG) if (a.active && a.alive && owner && enemies(owner, a) && a.pos.distanceTo(pos) < 32) { a.markT = 8; a.markBy = TM() ? 'T' + owner.team : owner.i; n++; }
  if (owner) note(owner, n ? `${n} INIMIGO${n > 1 ? 'S' : ''} MARCADO${n > 1 ? 'S' : ''}` : 'NINGUÉM POR PERTO');
}
/* --- mina --- */
const MINES = [];
function placeMine(a) {
  if (!a.ground) { note(a, 'PISE NO CHÃO PARA PLANTAR'); return false; }
  a.expN--; a.throwT = .4; sfx('pin');
  let M = MINES.find(m => !m.on);
  if (!M) { const g = grenModel('mine'); scene.add(g); M = { g, pos: new THREE.Vector3(), on: false, arm: 0, owner: null }; MINES.push(M); }
  const s = Math.sin(a.yaw), c = Math.cos(a.yaw);
  M.pos.set(a.pos.x - s * .9, groundAt(a.pos.x - s * .9, a.pos.y + .3, a.pos.z - c * .9) + .03, a.pos.z - c * .9);
  M.g.position.copy(M.pos); M.g.visible = true; M.on = true; M.arm = 1.2; M.owner = a;
  // no máximo 2 minas por jogador
  const mine = MINES.filter(m => m.on && m.owner === a); if (mine.length > 2) { mine[0].on = false; mine[0].g.visible = false; }
  note(a, 'MINA PLANTADA');
  return true;
}
function updMines(dt, t) {
  for (const M of MINES) {
    if (!M.on) continue;
    M.arm -= dt; M.g.userData.led.visible = M.arm > 0 || Math.sin(t * 6) > 0;
    if (M.arm > 0) continue;
    let boom = false;
    for (const a of AG) if (a.active && a.alive && a !== M.owner && (!M.owner || enemies(M.owner, a)) && Math.hypot(a.pos.x - M.pos.x, a.pos.z - M.pos.z) < 1.6 && Math.abs(a.pos.y - M.pos.y) < 1) boom = true;
    for (const z of ZOMB) if (z.alive && Math.hypot(z.pos.x - M.pos.x, z.pos.z - M.pos.z) < 1.6) boom = true;
    if (boom) { M.on = false; M.g.visible = false; sfxAt('mine', M.pos); explode(M.pos.clone().setY(M.pos.y + .3), M.owner, 5, 140, 'MINA'); }
  }
}
// tremor de câmera: vale só para quem está perto; convidado recebe o valor deste evento (nunca acumulado)
function shakeAg(p, k) { if (k < .05 || p.bot) return; if (p.remote && p.conn) PEV(p, ['sh', +k.toFixed(2)]); else p.shake = Math.max(p.shake, k); }
function explode(pos, owner, R, dmg, what) {
  boomFx(pos, R);
  sfxAt('boom', pos); debris(pos, 8, 0x4a3f30, 9, [.18, .18, .18]);
  for (const p of AG) {
    if (!p.active) continue;
    const dx = p.pos.x - pos.x, dy = p.pos.y + 1 - pos.y, dz = p.pos.z - pos.z, d = Math.hypot(dx, dy, dz);
    shakeAg(p, Math.max(0, 1 - d / 20) * .5);
    if (d < 18) vib(p, Math.round(220 * (1 - d / 18)) + 40);
    if (!p.alive || d >= R * 1.3) continue;
    if (owner && p !== owner && sameSide(owner, p) && mode !== 'coop') continue;
    const k = 1 - d / (R * 1.3), hd = Math.hypot(dx, dz) || 1;
    p.vel.x += dx / hd * 13 * k; p.vel.y += dz / hd * 13 * k; p.vy = Math.max(p.vy, 7 * k); p.ground = false; p.stun = .35 * k + .1;
    if (d >= R) continue;
    let kd = 1 - d / R; if (mode === 'coop') kd *= .35; else if (p === owner) kd *= .6;
    damage(p, dmg * kd, owner || p, what, pos);
  }
  for (const z of ZOMB) {
    if (!z.alive) continue;
    const dx = z.pos.x - pos.x, dz = z.pos.z - pos.z, d = Math.hypot(dx, z.pos.y + 1 - pos.y, dz);
    if (d < R * 1.3) { const k = 1 - d / (R * 1.3), hd = Math.hypot(dx, dz) || 1; z.kv.x += dx / hd * 12 * k / z.scale; z.kv.y += dz / hd * 12 * k / z.scale; z.vy = Math.max(z.vy, 6 * k / z.scale); }
    if (d < R) hurtZombie(z, dmg * 1.4 * (1 - d / R), owner, false, pos);
  }
  for (const n of NPC) { if (!n.alive) continue; const d = Math.hypot(n.pos.x - pos.x, n.pos.y + 1 - pos.y, n.pos.z - pos.z); if (d < R) hurtNpc(n, dmg * (1 - d / R), owner, false, what); }
  for (const b of BARRELS) { if (!b.alive) continue; const d = Math.hypot(b.x - pos.x, .6 - pos.y, b.z - pos.z); if (d < R * .8 && d > .05) { b.hp = 0; setTimeout(() => blowBarrel(b, owner), 140); } }
  for (const c of CRATES) { if (!c.alive) continue; const d = Math.hypot(c.x - pos.x, c.y0 + c.s / 2 - pos.y, c.z - pos.z); if (d < R) breakCrate(c, owner); }
  for (const W of WALLS) if (W.on && Math.hypot(W.x - pos.x, W.z - pos.z) < R + 2) wallHurt(W, dmg * 1.5, pos);
}

/* ================= zumbis ================= */
const ZOMB = [];
const zSkin = lam({ color: 0x7a9a5e }), zDark = lam({ color: 0x2d2a24 }), zEye = new THREE.MeshBasicMaterial({ color: 0xff3a1a });
const zShirts = [0x5a4636, 0x3c4a5c, 0x6b2f2f, 0x5a5a52, 0x44502e].map(c => lam({ color: c }));
const MAXZ = isTV ? 11 : 16;
for (let i = 0; i < MAXZ; i++) {
  const g = new THREE.Group(), shirt = zShirts[i % zShirts.length];
  const add = (w, h, d, x, y, z, mat, parent = g) => { const b = new THREE.Mesh(BOXG, mat); b.scale.set(w, h, d); b.position.set(x, y, z); parent.add(b); return b; };
  const legL = new THREE.Group(), legR = new THREE.Group(), armL = new THREE.Group(), armR = new THREE.Group();
  legL.position.set(-.14, .85, 0); legR.position.set(.14, .85, 0); armL.position.set(-.36, 1.38, 0); armR.position.set(.36, 1.38, 0);
  g.add(legL, legR, armL, armR);
  add(.22, .85, .24, 0, -.42, 0, zDark, legL); add(.22, .85, .24, 0, -.42, 0, zDark, legR);
  add(.54, .62, .3, 0, 1.15, 0, shirt);
  add(.32, .32, .32, 0, 1.66, -.04, zSkin); add(.06, .05, .02, -.08, 1.7, -.21, zEye); add(.06, .05, .02, .08, 1.7, -.21, zEye);
  add(.15, .62, .15, 0, -.28, 0, zSkin, armL); add(.15, .62, .15, 0, -.28, 0, zSkin, armR);
  armL.rotation.x = armR.rotation.x = -1.45;
  const inv = new THREE.MeshBasicMaterial({ visible: false });
  const z = { g, legL, legR, armL, armR, pos: new THREE.Vector3(0, -50, 0), kv: new THREE.Vector2(), vy: 0, alive: false, dying: 0, hp: 0, speed: 2, dmg: 10, atk: 0, yaw: 0, stuck: 0, side: 1, stuckT: 0, climb: false, scale: 1, type: 'n', bob: Math.random() * 6, groanT: Math.random() * 6 };
  const hb = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, 1.48, 8), inv); hb.position.y = .74; hb.userData = { z, head: false };
  const hh = new THREE.Mesh(new THREE.SphereGeometry(.26, 8, 6), inv); hh.position.y = 1.66; hh.userData = { z, head: true };
  g.add(hb, hh); RAYOBJ.push(hb, hh);
  g.position.copy(z.pos); g.visible = false; scene.add(g);
  CORPO.vesteNpc(g, z, 'zumbi' + i % 2, { camisa: [0x5a4636, 0x3c4a5c, 0x6b2f2f, 0x5a5a52, 0x44502e][i % 5], calca: [0x2d2a24, 0x33394a, 0x3a352c][i % 3], pele: [0x8a8f74, 0x7d8a78, 0x948a74][i % 3] });
  ZOMB.push(z);
}
let wave = 0, toSpawn = 0, spawnT = 0, interT = 0;
function zAlive() { let n = 0; ZOMB.forEach(z => { if (z.alive) n++; }); return n; }
function startWave(n) {
  wave = n; toSpawn = 5 + n * 3 + Math.round(Math.max(0, AG.filter(a => a.active).length - 1) * n * 1.5); spawnT = 1;
  AG.forEach(p => { if (p.active) { note(p, 'ONDA ' + n, true); if (!p.alive) spawn(p, false); } });
  sfx('wave');
}
function freeSpot(x, z, r = .6) { for (const o of OBS) if (!o.off && !o.terrain && x > o.x0 - r && x < o.x1 + r && z > o.z0 - r && z < o.z1 + r) return false; for (const R of RAMPS) if (x > R.x0 && x < R.x1 && z > R.z0 && z < R.z1) return false; return Math.abs(x) < CFG.half - 1 && Math.abs(z) < CFG.half - 1; }
function spawnZombie() {
  const z = ZOMB.find(x => !x.alive && x.dying <= 0); if (!z) return false;
  const act = AG.filter(p => p.active && p.alive); if (!act.length) return false;
  const tg = act[Math.random() * act.length | 0];
  let px = 0, pz = 0, ok = false;
  for (let tries = 0; tries < 30 && !ok; tries++) {
    const a = Math.random() * Math.PI * 2, d = 20 + Math.random() * 16;
    px = tg.pos.x + Math.cos(a) * d; pz = tg.pos.z + Math.sin(a) * d;
    ok = freeSpot(px, pz) && act.every(p => Math.hypot(p.pos.x - px, p.pos.z - pz) > 16);
  }
  if (!ok) { const e = CFG.half - 1.5, side = Math.random() * 4 | 0, t = (Math.random() * 2 - 1) * e; px = side === 0 ? -e : side === 1 ? e : t; pz = side === 2 ? -e : side === 3 ? e : t; }
  const brute = wave % 5 === 0 && !ZOMB.some(q => q.alive && q.type === 'b');
  const runner = !brute && wave >= 3 && Math.random() < .28;
  z.type = brute ? 'b' : runner ? 'r' : 'n';
  z.hp = (55 + wave * 12) * (brute ? 5 : runner ? .7 : 1);
  z.speed = Math.min(4, 2.1 + wave * .14) * (brute ? .75 : runner ? 1.55 : 1) * (.9 + Math.random() * .2);
  z.dmg = (10 + wave) * (brute ? 2.6 : 1);
  z.scale = brute ? 1.4 : runner ? .92 : 1;
  z.pos.set(px, groundAt(px, 30, pz), pz); z.vy = 0; z.kv.set(0, 0); z.alive = true; z.dying = 0; z.atk = 0; z.stuck = 0; z.stuckT = 0; z.climb = false;
  z.g.scale.setScalar(z.scale); z.g.rotation.set(0, 0, 0); z.g.visible = true; z.g.position.copy(z.pos);
  return true;
}
function hurtZombie(z, d, by, head, at, push) {
  z.hp -= d;
  if (push && at && by) { const dx = z.pos.x - by.pos.x, dz = z.pos.z - by.pos.z, l = Math.hypot(dx, dz) || 1; z.kv.x += dx / l * push / z.scale; z.kv.y += dz / l * push / z.scale; }
  if (by && !by.bot) dmgNum(by, d, head);
  if (z.hp <= 0 && z.alive) {
    z.alive = false; z.dying = 1.6;
    if (by) { by.zk++; by.ult = Math.min(100, (by.ult || 0) + 4); by.zs = (by.zs | 0) + 1; if (by.zs === 10) { if (airStrike(by)) { note(by, '10 ZUMBIS · ATAQUE AÉREO', true); } } else if (by.zs === 20) { supplyDrop(by.pos.x, by.pos.z, by); note(by, '20 ZUMBIS · RPG CHEGANDO', true); PEV(by, ['nt', '20 ZUMBIS · RPG CHEGANDO', 1]); } by.kills++; if (head) note(by, 'TIRO NA CABEÇA'); vib(by, [20, 30, 40]); }
    sfxAt('zdie', z.pos, .7);
    if (Math.random() < .12) dropPick(z.pos.x, z.pos.z, null, z.pos.y);
  }
}
const DROPS = [];
function dropPick(x, z, type, y = 0) {
  type = type || (Math.random() < .5 ? 'hp' : Math.random() < .6 ? 'ammo' : 'gren');
  let k = DROPS.find(d => d.dead && d.type === type);
  if (k) { k.x = x; k.z = z; k.y = y; pickPut(k); k.dead = false; k.active = true; k.mesh.visible = k.ring.visible = true; }
  else { addPick(type, x, z, y); k = PICK[PICK.length - 1]; DROPS.push(k); }
  k.drop = 16;
}
function updZombies(dt) {
  for (const z of ZOMB) {
    if (z.dying > 0) {
      z.dying -= dt; z.g.rotation.x = -Math.min(1, (1.6 - z.dying) * 3) * Math.PI / 2;
      if (z.dying < .5) z.g.position.y = z.pos.y - (.5 - z.dying) * 1.5;
      if (z.dying <= 0) { z.g.visible = false; z.pos.set(0, -50, 0); z.g.position.copy(z.pos); }
      continue;
    }
    if (!z.alive) continue;
    if (z.stunT > 0) { z.stunT -= dt; continue; }
    let tg = null, bd = 1e9;
    AG.forEach(p => { if (!p.active || !p.alive) return; const d = Math.hypot(p.pos.x - z.pos.x, p.pos.z - z.pos.z); if (d < bd) { bd = d; tg = p; } });
    z.bob += dt * z.speed * 2.6;
    if (!tg) { z.legL.rotation.x = z.legR.rotation.x = 0; continue; }
    let dx = tg.pos.x - z.pos.x, dz = tg.pos.z - z.pos.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
    if (z.stuckT > 0) { z.stuckT -= dt; const a = z.side * 1.25, c = Math.cos(a), s = Math.sin(a); const nx = dx * c - dz * s, nz = dx * s + dz * c; dx = nx; dz = nz; }
    for (const o of ZOMB) { if (o === z || !o.alive) continue; const ox = z.pos.x - o.pos.x, oz = z.pos.z - o.pos.z, od = Math.hypot(ox, oz); if (od < .9 && od > .01) { dx += ox / od * .6; dz += oz / od * .6; } }
    const dl = Math.hypot(dx, dz) || 1; dx /= dl; dz /= dl;
    const reach = .95 + z.scale * .3;
    const close = bd < reach && Math.abs(tg.pos.y - z.pos.y) < 1.4;
    const sx = z.pos.x, sz = z.pos.z;
    if (!close) { z.pos.x += dx * z.speed * dt; z.pos.z += dz * z.speed * dt; }
    z.pos.x += z.kv.x * dt; z.pos.z += z.kv.y * dt; z.kv.multiplyScalar(Math.exp(-dt * 4));
    const gh = collide(z, .38 * z.scale, 1.8);
    const moved = Math.hypot(z.pos.x - sx, z.pos.z - sz);
    const blocked = !close && moved < z.speed * dt * .35;
    // escala obstáculos quando o alvo está acima (sem acampar na torre)
    z.climb = blocked && tg.pos.y > z.pos.y + .4 && bd < 7;
    if (z.climb) { z.vy = 1.7; z.pos.y += z.vy * dt; }
    else { z.vy -= CFG.gravity * dt; z.pos.y += z.vy * dt; if (z.pos.y <= gh) { z.pos.y = gh; z.vy = 0; } else if (z.vy <= 0 && z.pos.y - gh < .5) { z.pos.y = gh; z.vy = 0; } }
    if (blocked && !z.climb) { z.stuck += dt; if (z.stuck > .35) { z.stuckT = .9 + Math.random() * .6; z.side = Math.random() < .5 ? -1 : 1; z.stuck = 0; } } else z.stuck = Math.max(0, z.stuck - dt);
    const ty = Math.atan2(-(tg.pos.x - z.pos.x), -(tg.pos.z - z.pos.z));
    let dy = ty - z.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; z.yaw += dy * Math.min(1, dt * 6);
    z.atk -= dt;
    if (close && z.atk <= 0 && tg.alive) { z.atk = z.type === 'b' ? 1.4 : 1.0; damage(tg, z.dmg, null, 'ZUMBI', z.pos); const l = Math.hypot(tg.pos.x - z.pos.x, tg.pos.z - z.pos.z) || 1; tg.vel.x += (tg.pos.x - z.pos.x) / l * (z.type === 'b' ? 9 : 3); tg.vel.y += (tg.pos.z - z.pos.z) / l * (z.type === 'b' ? 9 : 3); }
    const sw = z.climb ? 0 : Math.sin(z.bob) * .5;
    z.legL.rotation.x = sw; z.legR.rotation.x = -sw;
    const at = z.atk > .7 ? Math.sin((1 - z.atk) * 12) * .6 : 0;
    z.armL.rotation.x = z.climb ? -2.6 + Math.sin(z.bob * 2) * .4 : -1.45 + sw * .2 - at; z.armR.rotation.x = z.climb ? -2.6 - Math.sin(z.bob * 2) * .4 : -1.45 - sw * .2 - at;
    z.g.position.set(z.pos.x, z.pos.y + Math.abs(Math.sin(z.bob)) * .05, z.pos.z); z.g.rotation.y = z.yaw;
    z.groanT -= dt; if (z.groanT <= 0) { z.groanT = 4 + Math.random() * 6; if (bd < 14) sfx('groan', .5); }
  }
}
function updWaves(dt) {
  if (interT > 0) { interT -= dt; if (interT <= 0) startWave(wave + 1); return; }
  spawnT -= dt;
  if (toSpawn > 0 && spawnT <= 0 && zAlive() < MAXZ) { if (spawnZombie()) toSpawn--; spawnT = Math.max(.35, 1.5 - wave * .1); }
  if (toSpawn <= 0 && zAlive() === 0 && !ZOMB.some(z => z.dying > 0)) {
    interT = 8;
    AG.forEach(p => { if (!p.active) return; note(p, `ONDA ${wave} CONCLUÍDA`, true); if (p.alive) { p.gren = Math.min(4, p.gren + 1); p.hp = Math.min(CFG.hp, p.hp + 30); } });
    sfx('pick');
  }
}

/* ================= HUD (um por tela) ================= */
function mkHUD(i) {
  const p = { i }; const h = $('vp' + i);
  h.innerHTML = `<div class="vign"></div><div class="flashw"></div><div class="scope"></div><div class="tag"><span class="tn">P1</span><small class="net"></small><small class="kd"></small></div><canvas class="mini" width="170" height="170"></canvas><div class="cross"></div><div class="hit"></div><div class="dmg"></div><div class="nums"></div><div class="note"></div><div class="hint"></div>
  <div class="heal"><b></b><span>CURANDO…</span></div>
  <div class="stat hpw"><div><div class="pose"></div><div class="arbar"><b></b></div><div class="hpbar"><b></b></div><span class="hpn">100</span></div></div>
  <div class="stat amw"><span class="inv"><i class="ic-med">✚ 1</i><i class="ic-exp">💣 2</i><i class="ic-tac">☁ 2</i></span><span class="wname">FUZIL</span><span class="ammo">30 <small>/ 120</small></span></div>
  <div class="msg"></div><div class="disc"><div class="qr"></div><div><h3>DESCONECTADO</h3><p>Leia o QR com o celular para voltar.</p></div></div>`;
  const q = s => h.querySelector(s);
  const mini = q('.mini');
  return { h, hp: q('.hpbar'), hpb: q('.hpbar b'), ar: q('.arbar'), arb: q('.arbar b'), hpn: q('.hpn'), wn: q('.wname'), am: q('.ammo'), med: q('.ic-med'), exp: q('.ic-exp'), tac: q('.ic-tac'), pose: q('.pose'), hit: q('.hit'), dmg: q('.dmg'), nums: q('.nums'), vign: q('.vign'), fw: q('.flashw'), msg: q('.msg'), note: q('.note'), hint: q('.hint'), net: q('.net'), kd: q('.kd'), tn: q('.tn'), tag: q('.tag'), disc: q('.disc'), dq: q('.disc .qr'), cross: q('.cross'), scope: q('.scope'), heal: q('.heal'), healb: q('.heal b'), mini, mg: mini.getContext('2d'), cache: {} };
}
const HUDS = [];
const hudFor = p => { const k = ROLE === 'tv' ? p.i : 0; return HUDS[k] || (HUDS[k] = mkHUD(k)); };
const EXPI = { grenade: '💣', molotov: '🔥', mine: '⊗' }, TACI = { smoke: '☁', flare: '✦', flash: '✺' };
function setTxt(Hd, k, el, v, html) { if (Hd.cache[k] === v) return; Hd.cache[k] = v; if (html) el.innerHTML = v; else el.textContent = v; }
function note(p, txt, big) { if (ROLE === 'tv' || p.i !== ME) PEV(p, ['nt', txt, big ? 1 : 0]); p.note = txt; p.noteT = big ? 2.6 : 1.6; p.noteBig = !!big; }
function feed(html) { EV(['fd', html]); const d = document.createElement('div'); d.innerHTML = html; $('feed').prepend(d); setTimeout(() => d.remove(), 4100); while ($('feed').children.length > 5) $('feed').lastChild.remove(); }
function dmgNum(p, d, head) {
  if (p.bot) return;
  if (ROLE === 'tv' ? p.net : p.i !== ME) { PEV(p, ['dn', Math.round(d), head ? 1 : 0]); return; }
  const Hd = hudFor(p); if (Hd.nums.childElementCount > 5) Hd.nums.firstChild.remove();
  const e = document.createElement('b'); e.textContent = Math.round(d); if (head) e.className = 'hd';
  e.style.left = (Math.random() * 40 - 20) + 'px'; Hd.nums.appendChild(e); setTimeout(() => e.remove(), 650);
}
function drawMini(p) {
  const Hd = hudFor(p), g = Hd.mg, S = 170, c = S / 2, sc = 2.2, o = CFG.half + 1;
  g.save(); g.clearRect(0, 0, S, S);
  g.beginPath(); g.arc(c, c, c - 2, 0, 7); g.clip();
  g.fillStyle = '#1c2018'; g.fillRect(0, 0, S, S);
  if (p.jamT > 0) { for (let k = 0; k < 70; k++) { g.fillStyle = `rgba(180,107,255,${Math.random() * .5})`; g.fillRect(Math.random() * S, Math.random() * S, 22, 2); } g.fillStyle = '#fff'; g.font = '700 15px Oswald,sans-serif'; g.textAlign = 'center'; g.fillText('SEM SINAL', c, c + 5); g.restore(); return; }
  g.translate(c, c); g.rotate(p.yaw); g.scale(sc / MM_S, sc / MM_S);
  g.drawImage(mmBase, -(p.pos.x + o) * MM_S, -(p.pos.z + o) * MM_S);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const dot = (x, z, col, r) => { const dx = (x - p.pos.x) * sc, dz = (z - p.pos.z) * sc, cs = Math.cos(p.yaw), sn = Math.sin(p.yaw); const rx = dx * cs - dz * sn, rz = dx * sn + dz * cs; g.fillStyle = col; g.beginPath(); g.arc(c + rx, c + rz, r, 0, 7); g.fill(); };
  PICK.forEach(k => { if (k.active && k.type !== 'hp' && k.type !== 'ammo') dot(k.x, k.z, '#' + (PCOL[k.type] || 0xdddddd).toString(16).padStart(6, '0'), 2.2); });
  HORSES.forEach(h => { if (!h.rider) dot(h.pos.x, h.pos.z, '#c08a4a', 3); });
  if (mode === 'coop') ZOMB.forEach(z => { if (z.alive) dot(z.pos.x, z.pos.z, z.type === 'b' ? '#ff9f1a' : '#ff3b30', z.type === 'b' ? 4.5 : 3); });
  const myMark = TM() ? 'T' + p.team : p.i;
  AG.forEach(o2 => {
    if (o2 === p || !o2.active || !o2.alive) return;
    if (!enemies(p, o2)) dot(o2.pos.x, o2.pos.z, agColor(o2), 4);
    else if ((o2.loudT > 0) || (o2.markT > 0 && o2.markBy === myMark)) dot(o2.pos.x, o2.pos.z, o2.markT > 0 ? '#ff2a7a' : '#ff3b30', 4.5);
  });
  g.fillStyle = agColor(p); g.beginPath(); g.moveTo(c, c - 8); g.lineTo(c + 6, c + 6); g.lineTo(c, c + 3); g.lineTo(c - 6, c + 6); g.closePath(); g.fill();
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(c, c, c - 2, 0, 7); g.stroke();
}
function rankOf(p) { const L = AG.filter(a => a.active).sort((a, b) => b.kills - a.kills); return L.indexOf(p) + 1; }
function drawHUD(p, dt) {
  const Hd = hudFor(p), W = p.st[p.cur] || WEAP.rifle, st = p.w[p.cur] || { mag: 0, res: 0 };
  const hp = Math.max(0, Math.round(p.hp)), ar = Math.round(p.ar);
  setTxt(Hd, 'hpn', Hd.hpn, ar > 0 ? `${hp} <small>+${ar}</small>` : String(hp), true);
  if (Hd.cache.hpw !== hp) { Hd.cache.hpw = hp; Hd.hpb.style.width = hp + '%'; Hd.hp.classList.toggle('low', hp <= 30); }
  if (Hd.cache.arw !== ar) { Hd.cache.arw = ar; Hd.arb.style.width = ar + '%'; Hd.ar.style.opacity = ar > 0 ? 1 : 0; }
  setTxt(Hd, 'wn', Hd.wn, p.rl > 0 ? 'RECARREGANDO…' : W.name);
  setTxt(Hd, 'am', Hd.am, W.melee ? '—' : `${st.mag} <small>/ ${st.res}</small>`, true);
  setTxt(Hd, 'med', Hd.med, '✚ ' + p.med); Hd.med.classList.toggle('zero', !p.med);
  setTxt(Hd, 'exp', Hd.exp, (EXPI[p.expT] || '💣') + ' ' + p.expN); Hd.exp.classList.toggle('zero', !p.expN);
  setTxt(Hd, 'tac', Hd.tac, (TACI[p.tacT] || '☁') + ' ' + p.tacN); Hd.tac.classList.toggle('zero', !p.tacN);
  setTxt(Hd, 'tn', Hd.tn, p.name);
  if (Hd.cache.col !== agColor(p)) { Hd.cache.col = agColor(p); Hd.tag.style.background = agColor(p); }
  setTxt(Hd, 'kd', Hd.kd, mode === 'coop' ? `${p.zk} abates` : TM() ? `${p.kills} abates` : `${p.kills} abates · ${rankOf(p)}º`);
  setTxt(Hd, 'pose', Hd.pose, p.zip ? 'TIROLESA' : p.onLadder ? 'ESCADA' : p.slideT > 0 ? 'DESLIZANDO' : p.sprint ? 'CORRENDO' : p.crouch ? 'AGACHADO' : '');
  setTxt(Hd, 'hint', Hd.hint, p.hint || '');
  Hd.heal.classList.toggle('on', p.healT > 0); if (p.healT > 0) Hd.healb.style.width = (100 * (1 - p.healT / 2.5)).toFixed(0) + '%';
  const net = (p.connected || (ROLE === 'client' && p.i === ME)) ? (p.rtt ? `📶 ${p.rtt} ms${p.netk ? ' · ' + p.netk : ''}` : '') : '';
  setTxt(Hd, 'net', Hd.net, net); if (Hd.cache.netc !== (p.rtt > 120)) { Hd.cache.netc = p.rtt > 120; Hd.net.classList.toggle('bad', p.rtt > 120); }
  p.hitT -= dt; p.hurtT -= dt; p.noteT -= dt;
  Hd.hit.style.opacity = p.hitT > 0 ? 1 : 0; if (p.hitT > 0) Hd.hit.style.transform = `scale(${(.7 + clamp(p.hitT / .18, 0, 1) * .45).toFixed(2)})`; Hd.hit.classList.toggle('head', !!p.headHit);
  Hd.dmg.style.opacity = p.hurtT > 0 ? Math.min(1, p.hurtT * 2) : 0; Hd.dmg.style.transform = `rotate(${p.dmgA}rad)`;
  const low = p.alive ? Math.max(0, (45 - hp) / 45) : 0;
  const vg = Math.max(low * .55, p.hurtT > 0 ? p.hurtT * .5 : 0).toFixed(2);
  if (Hd.cache.vg !== vg) { Hd.cache.vg = vg; Hd.vign.style.boxShadow = `inset 0 0 160px 40px rgba(200,0,0,${vg})`; }
  const fw = Math.min(1, p.blind).toFixed(2); if (Hd.cache.fw !== fw) { Hd.cache.fw = fw; Hd.fw.style.opacity = fw; }
  setTxt(Hd, 'note', Hd.note, p.note); Hd.note.style.opacity = p.noteT > 0 ? 1 : 0; Hd.note.classList.toggle('big', !!p.noteBig);
  const scoped = !!(W.scope && p.ads > .7 && p.alive) || !!(W.zoom <= 20 && p.ads > .7 && p.alive && !W.scope);
  Hd.scope.classList.toggle('on', scoped);
  const crossKey = JSON.stringify((p.prof && p.prof.cross) || AS.CROSS_DEF);
  if (Hd.cache.cr !== crossKey) { Hd.cache.cr = crossKey; Hd.cross.innerHTML = AS.crossSVG((p.prof && p.prof.cross) || AS.CROSS_DEF); }
  Hd.cross.style.opacity = p.alive && !scoped && !p.sprint && !p.zip ? (p.ads > .5 ? .6 : 1) : 0;
  { const mv = p.ads > .5 ? 0 : Math.min(1.4, p.vel.length() / CFG.speed) * 5 + (p.ground ? 0 : 5) - (p.crouch ? 1.5 : 0), ab = Math.round(Math.max(-1, mv + (p._mola ? p._mola.abre : 0) * (p.ads > .5 ? 3 : 7)));      // os braços abrem com movimento, pulo e tiro; a espessura não muda
    if (Hd.cache.ab !== ab) { Hd.cache.ab = ab; Hd.cross.style.setProperty('--ab', ab + 'px'); Hd.cross.style.setProperty('--ac', 1 + ab * .035); }
    const tr = `translate(-50%,-50%) scale(${p.ads > .5 ? .6 : 1})`; if (Hd.cache.tr !== tr) { Hd.cache.tr = tr; Hd.cross.style.transform = tr; } }
  Hd.cross.classList.toggle('af', !!p.afOn);
  let m = '';
  if (state === 'countdown') m = `${Math.max(1, Math.floor(countT))}<small>${pausedFrom ? 'voltando à partida' : mode === 'coop' ? 'os zumbis estão vindo' : 'prepare-se'}</small>`;
  else if (state === 'paused') m = 'PAUSADO<small>aguardando reconexão</small>';
  else if (!p.alive && state === 'play') m = mode === 'coop' ? `CAIU<small>volta em ${Math.max(1, Math.ceil(p.rt))} s ou na próxima onda</small>` : `ABATIDO<small>renascendo em ${Math.max(1, Math.ceil(p.rt))}</small>`;
  setTxt(Hd, 'msg', Hd.msg, m, true); Hd.msg.classList.toggle('on', !!m); Hd.msg.classList.toggle('dead', !p.alive && state === 'play');
  opsHUD(Hd, p);
}


/* ================= estado da partida ================= */
let state = 'menu', countT = 0, matchT = CFG.time, pausedFrom = false, teamK = [0, 0];
function saveSet() { store('as-set', JSON.stringify(SET)); }
const SETROWS = [
  { k: 'mode', nome: 'Modo', ops: () => ['ffa', 'teams', 'gg', 'ctf', 'dom', 'rei', 'sd', 'ref', 'cmb', 'inf', 'br', 'coop', 'solo'], lab: v => AS.MODES[v].nome },
  { k: 'map', nome: 'Mapa', ops: () => MAPORDER, lab: v => (MAPS[v] || MAPS.campo).name },
  { k: 'time', nome: 'Tempo', ops: () => [180, 300, 360, 480, 600, 900], lab: v => (v / 60) + ' min', hide: () => mode === 'coop' || NOKL() },
  { k: 'kills', nome: 'Limite de abates', ops: () => [10, 20, 30, 50], lab: v => v + (TM() ? ' por equipe' : ''), hide: () => mode === 'coop' },
  { k: 'bots', nome: 'Bots', ops: () => [0, 1, 2, 3, 4, 5], lab: v => v ? v + ' bot' + (v > 1 ? 's' : '') : 'nenhum' },
  { k: 'diff', nome: 'Dificuldade dos bots', ops: () => ['facil', 'medio', 'dificil'], lab: v => (DIFF[v] || DIFF.medio).nome, hide: () => !SET.bots },
  { k: 'noite', nome: 'Dia e noite', ops: () => ['on', 'off'], lab: v => v === 'off' ? 'sempre dia' : 'noite a cada 5 min' },
  { k: 'split', nome: 'Equipes', ops: () => ['auto', 'manual'], lab: v => v === 'auto' ? 'divisão automática' : 'cada um escolhe', hide: () => !TM() }
];
function getSet(k) { return k === 'mode' ? mode : SET[k]; }
function stepSet(k, dir) {
  if (ROLE !== 'host' || state !== 'lobby') return;
  const R = SETROWS.find(r => r.k === k); if (!R) return;
  const ops = R.ops(), i = ops.indexOf(getSet(k)), v = ops[(i + dir + ops.length) % ops.length];
  if (k === 'mode') setMode(v); else { SET[k] = v; saveSet(); if (k === 'map') loadMap(v); H.forEach(p => p.ready = false); sendRoster(); }
}
function renderSet() {
  const el = $('set'); if (!el) return;
  const rows = SETROWS.filter(r => !(r.hide && r.hide())), host = ROLE === 'host';
  el.innerHTML = rows.map(r => `<div class="srow" data-k="${r.k}"><span>${r.nome}</span>${host ? '<button data-d="-1">◀</button>' : ''}<b>${esc(r.lab(getSet(r.k)))}</b>${host ? '<button data-d="1">▶</button>' : ''}</div>`).join('')
    + `<p class="mdesc">${esc(AS.MODES[mode].desc)}</p>`;
}
$('set').addEventListener('click', e => { const b = e.target.closest('button'), row = e.target.closest('.srow'); if (b && row) stepSet(row.dataset.k, +b.dataset.d); });
function setMode(m) { mode = m; store('as-mode', m); H.forEach(p => p.ready = false); if (m === 'solo' && !SET.bots) { SET.bots = 3; saveSet(); } autoTeams(); sendRoster(); }
const humansOn = () => H.filter(p => p.connected || (ROLE === 'tv' && testMode && p.i === 0));
function canPlay() { const n = humansOn().length; if (n === 0) return false; if (mode === 'coop' || mode === 'solo') return true; return n + (SET.bots | 0) >= 2; }
function autoTeams() {
  if (!TM() || SET.split === 'manual') return;
  let k = 0; AG.forEach(a => { if (a.bot ? a.active : a.connected) a.team = (k++) % 2; });
}
function updLobby() { if (typeof onRoster === 'function' && ROLE === 'host') sendRoster(); }
function onConnChange(p, joined) {
  if (!joined) p.ready = false;
  if (joined && TM() && SET.split === 'auto' && state === 'lobby') autoTeams();
  if (state === 'lobby' || state === 'menu') return;
  if (joined && !p.active) {
    p.active = true; p.kills = p.deaths = p.shots = p.hits = p.heads = p.zk = 0;
    if (TM()) { const n0 = AG.filter(a => a.active && a.team === 0).length, n1 = AG.filter(a => a.active && a.team === 1).length; p.team = n0 <= n1 ? 0 : 1; }
    if (p.char) p.char.setColor(agColor(p));
    spawn(p, false); note(p, 'VOCÊ ENTROU NA PARTIDA', true);
  }
  if (!joined) { p.active = false; p.alive = false; p.body.visible = false; }
}
function resetMatch() {
  resetHorses(); AG.forEach(a => { a.mount = null; });
  H.forEach(p => { p.active = p.connected || (ROLE === 'tv' && testMode && p.i === 0); if (!p.prof) p.prof = AS.defProfile(); });
  const nb = SET.bots | 0;
  ensureBots(nb);
  BOTS.forEach((b, k) => {
    b.active = k < nb; b.body.visible = false;
    if (!b.active) { b.alive = false; return; }
    const used = AG.filter(a => a.active && a !== b).map(a => a.charId);
    const base = AS.CHARS.filter(c => !c.exclusivo), free = base.filter(c => !used.includes(c.id)); const ch = pick(free.length ? free : base);
    b.name = 'BOT ' + ch.nome.toUpperCase(); b.prof = AS.defProfile(); b.prof.char = ch.id; b.kitI = Math.random() * 3 | 0;
    b.prof.kits = b.prof.kits.map(K => Object.assign({}, K, { pri: Object.assign({}, K.pri, { id: pick(AS.PRI.filter(w => w !== 'launcher')) }), sec: Object.assign({}, K.sec, { id: pick(['pistol', 'revolver', 'pistol', 'knife']) }), exp: pick(['grenade', 'molotov', 'grenade']), tac: pick(['smoke', 'flash', 'flare']) }));
    b.color = '#d8d2c0'; setChar(b, ch.id); b.ai = newAI(b); b.seen = null;
  });
  autoTeams();
  if (TM() && SET.split === 'manual') BOTS.forEach(b => { if (!b.active) return; const n0 = AG.filter(a => a.active && a.team === 0).length, n1 = AG.filter(a => a.active && a.team === 1).length; b.team = n0 <= n1 ? 0 : 1; });
  if (mode === 'coop') AG.forEach(a => a.team = 0);
  if (NAV.map !== MAPID) { try { navBuild(); } catch (e) { NAV.cells = null; } }
  matchId++; supplyT = 75; DOGS.forEach(d => { d.on = false; d.g.visible = false; }); npcReset(); objReset(); mxReset(); AG.forEach(a => { if (a.drone) endDrone(a, ''); a.droneReady = false; a.droneC = null; a.civK = a.facK = 0; a.kills = a.deaths = a.shots = a.hits = a.heads = a.zk = 0; a.wkills = {}; a.abN = a.ultN = 0; a.gg = 0; a.streak = a.bestStreak = a.zs = 0; a.med = 1; a.markT = 0; a.won = false; if (a.char) a.char.setColor(agColor(a)); a.mk.material.color.set(agColor(a)); if (a.active) spawn(a, true); else { a.alive = false; a.body.visible = false; } });
  PICK.forEach(k => { if (k.drop !== undefined) { k.active = false; k.mesh.visible = k.ring.visible = false; k.dead = true; } else { k.active = true; k.mesh.visible = k.ring.visible = true; } });
  BARRELS.forEach(b => { b.alive = true; b.m.visible = true; b.o.off = false; b.hp = 30; });
  CRATES.forEach(crateReset);
  ZOMB.forEach(z => { z.alive = false; z.dying = 0; z.g.visible = false; z.pos.set(0, -50, 0); z.g.position.copy(z.pos); });
  THR.forEach(g => { g.on = false; g.m.visible = false; }); MINES.forEach(m => { m.on = false; m.g.visible = false; });
  FIRES.forEach(f => { f.t = 0; f.g.visible = false; }); SMOKES.forEach(s => { s.t = 0; s.g.visible = false; });
  GFX.FX.limpa();
  opsReset();
  matchT = SET.time; wave = 0; toSpawn = 0; interT = 0; teamK = [0, 0];
  LOCAL.yaw = H[ME].yaw; LOCAL.pitch = 0;
  sendRoster(); if (ROLE === 'tv') { tvLayout.key = ''; tvRender(); }
}
function matchStart() {
  if (ROLE !== 'host' && ROLE !== 'tv') return;
  if (!MDL.ok && MDL.vem && !matchStart.t) { showWarn('Carregando os modelos…'); let foi = false; const vai = () => { if (foi) return; foi = true; matchStart.t = 1; if (/^Carregando os/.test($('warn').textContent)) showWarn(''); if (state !== 'play' && state !== 'countdown') matchStart(); }; MDL.wait.push(vai); setTimeout(vai, 8000); return; }
  mapaRefaz(); resetMatch(); startCountdown();
}
function startCountdown() { state = 'countdown'; countT = 3.99; onStateChange('', state); }
function toLobby() { if (ROLE !== 'host' && ROLE !== 'tv') return; if (ROLE === 'tv') testMode = false; const prev = state; state = 'lobby'; H.forEach(p => p.ready = false); AG.forEach(a => { if (a.bot) { a.active = false; a.body.visible = false; } }); onStateChange(prev, state); sendRoster(); }
function standings() { return AG.filter(a => a.active).sort((a, b) => (mode === 'coop' ? b.zk - a.zk : b.kills - a.kills) || a.deaths - b.deaths); }
function endMatch() {
  if (state === 'end') return;
  if (!modeWin) {
    if (mode === 'inf') modeWin = { team: AG.some(a => a.active && !a.inf) ? 0 : 1 };
    else if (mode === 'ref' || mode === 'cmb') modeWin = { team: 1 };
    else if (mode === 'br') { const v = AG.filter(a => a.active && a.alive).sort((x, y) => y.kills - x.kills); modeWin = { ag: v[0] || null }; }
  }
  const prev = state; state = 'end';
  const L = standings(), top = L[0], mvp = mvpOf();
  sfx('go');
  AG.forEach(p => {
    if (p.bot || !p.active) return;
    p.won = modeWin ? (modeWin.team !== undefined ? p.team === modeWin.team : p === modeWin.ag) : mode === 'coop' ? false : TM() ? TSCORE(p.team) > TSCORE(1 - p.team) : p === top && !(L[1] && L[1].kills === top.kills);
    vib(p, p.won ? [80, 60, 80, 60, 200] : 400);
    const r = { cap: Math.floor(p.caps || 0), civ: p.civK | 0, fac: p.facK | 0, abates: mode === 'coop' ? p.zk : p.kills, mortes: p.deaths, tiros: p.shots, acertos: p.hits, cabeca: p.heads, vitoria: p.won ? 1 : 0, modo: mode, onda: wave, serie: p.bestStreak | 0, wk: p.wkills || {}, hab: p.abN | 0, ult: p.ultN | 0, mvp: p === mvp ? 1 : 0 };
    if (ROLE === 'tv') { if (p.net) PEV(p, ['fim', r]); else send(p, Object.assign({ t: 'fim' }, r)); } else if (p.i === ME) addStats(r); else PEV(p, ['fim', r]);
  });
  onStateChange(prev, state);
}
const mvpScore = a => (mode === 'coop' ? a.zk : a.kills * 3) + (a.heads | 0) + Math.floor(a.caps || 0) * 4 - a.deaths;
function mvpOf() { let best = null, bs = -1e9; AG.forEach(a => { if (!a.active) return; const v = mvpScore(a); if (v > bs) { bs = v; best = a; } }); return bs > 0 ? best : null; }
function addStats(r) { const P = AS.loadProfile(); const g = AS.applyResult(P, r); AS.saveProfile(P); if (typeof PROF !== 'undefined') PROF = P; const e = $('ganho'); if (e) e.textContent = `+ ${AS.money(g)} nesta partida · saldo ${AS.money(P.dinheiro)}` + (P.subiu ? ` · 🎖️ PROMOVIDO A ${P.subiu.toUpperCase()}` : '') + ((P.missOk || []).length ? ` · 🎯 ${P.missOk.join(' · ')}` : '') + ((P.mastUp || []).length ? ` · 🔫 MAESTRIA ${P.mastUp.join(', ')}` : '') + ((P.passeUp || []).length ? ` · 🎟️ PASSE nível ${P.passeUp[P.passeUp.length - 1].n}: ${P.passeUp.map(x => x.nome).join(', ')}` : '') + (r.mvp ? ' · ⭐ VOCÊ FOI O DESTAQUE' : ''); pushProf && pushProf(); }
let supplyT = 75;
const rewardOf = a => AS.reward({ cap: Math.floor(a.caps || 0), civ: a.civK | 0, fac: a.facK | 0, modo: mode, abates: mode === 'coop' ? a.zk : a.kills, cabeca: a.heads, vitoria: a.won ? 1 : 0, onda: wave, serie: a.bestStreak | 0 });
function endScreen() {
  const L = standings(), top = L[0];
  let title = '', col = '#fff';
  if (mode === 'coop') { title = `FIM · ONDA ${wave}`; col = 'var(--zed)'; }
  else if (modeWin && modeWin.team !== undefined) { title = mode === 'inf' ? (modeWin.team ? '☣ OS INFECTADOS VENCERAM' : '🧍 OS HUMANOS SOBREVIVERAM') : `EQUIPE ${AS.TEAMNOME[modeWin.team]} VENCEU`; col = mode === 'inf' && modeWin.team ? '#5fd04a' : AS.TEAMCOL[modeWin.team]; }
  else if (modeWin && modeWin.ag) { title = `🏆 ${modeWin.ag.name} VENCEU`; col = agColor(modeWin.ag); }
  else if (TM()) { const s0 = TSCORE(0), s1 = TSCORE(1); title = s0 === s1 ? 'EMPATE' : `EQUIPE ${AS.TEAMNOME[s0 > s1 ? 0 : 1]} VENCEU`; col = s0 === s1 ? '#fff' : AS.TEAMCOL[s0 > s1 ? 0 : 1]; }
  else if (top) { const tie = L[1] && L[1].kills === top.kills; title = tie ? 'EMPATE' : `${top.name} VENCEU`; col = tie ? '#fff' : agColor(top); }
  $('winT').textContent = title; $('winT').style.color = col;
  const mv = mvpOf(), hs = AG.filter(a => a.active).sort((a, b) => (b.heads | 0) - (a.heads | 0))[0], sq = AG.filter(a => a.active).sort((a, b) => (b.bestStreak | 0) - (a.bestStreak | 0))[0];
  const medal = (ic, t, a, v) => a && v > 0 ? `<span class="medal">${ic} <b style="color:${agColor(a)}">${esc(a.name)}</b><small>${t} · ${v}</small></span>` : '';
  const medals = ROLE === 'client' ? (mv ? medal('⭐', 'DESTAQUE', mv, mode === 'coop' ? mv.zk : mv.kills) : '') : medal('⭐', 'DESTAQUE', mv, mv ? (mode === 'coop' ? mv.zk : mv.kills) : 0) + medal('🎯', 'NA CABEÇA', hs, hs ? hs.heads | 0 : 0) + medal('🔥', 'MAIOR SEQUÊNCIA', sq, sq ? sq.bestStreak | 0 : 0);
  $('stats').innerHTML = (medals ? `<div class="medals">${medals}</div>` : '') + `<table class="rank"><tr><th></th><th>Jogador</th><th>${mode === 'coop' ? 'Zumbis' : 'Abates'}</th><th>Mortes</th>${ROLE !== 'client' ? '<th>Ganhou</th>' : ''}</tr>` + L.map((a, k) => `<tr style="--c:${agColor(a)}"${a.i === ME ? ' class="me"' : ''}><td>${k + 1}º</td><td><b>${esc(a.name)}</b></td><td>${mode === 'coop' ? a.zk : a.kills}</td><td>${a.deaths}</td>${ROLE !== 'client' ? `<td style="color:#7ee06a">${a.bot ? '—' : AS.money(rewardOf(a))}</td>` : ''}</tr>`).join('') + '</table>';
  $('endHost').style.display = ROLE === 'host' ? '' : 'none'; $('endGuest').style.display = ROLE === 'host' ? 'none' : '';
}


/* ================= tiro, dano, cura ================= */
const ray = new THREE.Raycaster(), tmpV = new THREE.Vector3(), tmpD = new THREE.Vector3(), eyeV = new THREE.Vector3(), tmpE = new THREE.Euler(0, 0, 0, 'YXZ');
function eye(p, out) { if (p.drone) return out.copy(p.drone.pos); if (ROLE === 'client' && p.droneC) return out.copy(p.droneC.pos); return out.set(p.pos.x, p.pos.y + p.eyeH, p.pos.z); }
function aimDir(p, out, sx = 0, sy = 0) { tmpE.set(Math.min(1.5, p.pitch + p.rec), p.yaw, 0); return out.set(sx, sy, -1).normalize().applyEuler(tmpE); }
function firstHit(p, origin, dir, range) {
  ray.set(origin, dir); ray.far = range;
  const hits = ray.intersectObjects(RAYOBJ, false);
  for (const x of hits) {
    const u = x.object.userData || {};
    if (u.ag) { const o = u.ag; if (o === p || !o.alive || !o.active || !enemies(p, o)) continue; }
    if (u.z && !u.z.alive) continue;
    if (u.npc && !u.npc.alive) continue;
    if (u.dog && (!u.dog.on || !enemies(p, u.dog.own))) continue;
    if (u.droneOf && (u.droneOf === p || !u.droneOf.drone || !enemies(p, u.droneOf))) continue;
    if (u.barrel && !u.barrel.alive) continue;
    if (u.crate && !u.crate.alive) continue;
    if (u.wall && !u.wall.on) continue;
    return x;
  }
  return null;
}
// linha de visão bloqueada por cenário (para bots e granada de luz)
function losBlocked(a, b) { // teste contra as caixas de colisão (rápido e sem lixo de memória)
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz); if (d < .01) return false;
  const tEnd = (d - .2) / d, ix = 1 / (dx || 1e-9), iy = 1 / (dy || 1e-9), iz = 1 / (dz || 1e-9);
  const minX = Math.min(a.x, b.x), maxX = Math.max(a.x, b.x), minZ = Math.min(a.z, b.z), maxZ = Math.max(a.z, b.z);
  for (let i = 0, n = OBS.length; i < n; i++) {
    const o = OBS[i]; if (o.off || o.see || o.x1 < minX || o.x0 > maxX || o.z1 < minZ || o.z0 > maxZ) continue;
    let t0 = (o.x0 - a.x) * ix, t1 = (o.x1 - a.x) * ix; if (t0 > t1) { const q = t0; t0 = t1; t1 = q; }
    let u0 = (o.b - a.y) * iy, u1 = (o.t - a.y) * iy; if (u0 > u1) { const q = u0; u0 = u1; u1 = q; }
    if (u0 > t0) t0 = u0; if (u1 < t1) t1 = u1; if (t0 > t1) continue;
    let w0 = (o.z0 - a.z) * iz, w1 = (o.z1 - a.z) * iz; if (w0 > w1) { const q = w0; w0 = w1; w1 = q; }
    if (w0 > t0) t0 = w0; if (w1 < t1) t1 = w1;
    if (t0 <= t1 && t1 > 0 && t0 < tEnd) return true;
  }
  return false;
}
// histórico de posições no anfitrião: o tiro de um convidado é conferido onde ele VIU o alvo
function lagRecord(now) { for (const a of AG) { if (!a.active || !a.alive) { if (a.lh) a.lh.length = 0; continue; } const L = a.lh || (a.lh = []); L.push([now, a.pos.x, a.pos.y, a.pos.z]); if (L.length > 40) L.shift(); } }
function lagRewind(p) {
  if (!(ROLE === 'host' || ROLE === 'tv') || !p.remote || !p.conn || !p.rtt) return null;
  // o convidado vê os outros no passado: metade do ping + o atraso do buffer de interpolação dele
  const back = Math.min(400, p.rtt / 2 + (p.idl || 60)), at = performance.now() - back, moved = [];
  for (const o of AG) {
    if (o === p || !o.active || !o.alive || !o.lh || o.lh.length < 2) continue;
    const L = o.lh; let j = L.length - 1; while (j > 0 && L[j][0] > at) j--;
    const A = L[j], B = L[Math.min(L.length - 1, j + 1)], u = B[0] > A[0] ? clamp((at - A[0]) / (B[0] - A[0]), 0, 1) : 0;
    const dx = A[1] + (B[1] - A[1]) * u - o.pos.x, dy = A[2] + (B[2] - A[2]) * u - o.pos.y, dz = A[3] + (B[3] - A[3]) * u - o.pos.z;
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) < .02) continue;
    o.body.position.x += dx; o.body.position.y += dy; o.body.position.z += dz; o.body.updateMatrixWorld(true); moved.push([o, dx, dy, dz]);
  }
  return moved;
}
function lagRestore(m) { if (m) for (const [o, dx, dy, dz] of m) { o.body.position.x -= dx; o.body.position.y -= dy; o.body.position.z -= dz; o.body.updateMatrixWorld(true); } }
function fire(p) {
  const W = p.drone ? DGUN : p.st[p.cur], st = p.drone ? DST : p.w[p.cur];
  if (!W || !st) return;
  if (W.melee) return melee(p, W);
  if (st.mag <= 0) { p.burstN = 0; if (st.res > 0) startReload(p); else if (!p.prevF) { sfx('empty'); note(p, 'SEM MUNIÇÃO — TROQUE DE ARMA'); } p.cd = .25; return; }
  if (W.proj) return launchProj(p, W, st);
  st.mag--; p.cd = W.rate; p.shots++; p.cloakT = 0; if (!p.drone) { p.flashT = .05; p.tiroN = (p.tiroN || 0) + 1; } p.sprint = false; p.firedT = 2; if (!W.silent) p.loudT = 2; p.healT = 0;
  sfxAt(W.snd < 0 ? 'zip' : 'shot' + W.snd, p.pos, (W.silent ? .35 : W.snd === 4 ? 1 : .85), p);
  if (!p.drone) EV(['mf', p.i]);
  eye(p, eyeV);
  const muzzle = p.drone ? eyeV.clone().add(new THREE.Vector3(0, -.15, 0)) : p.gun3 ? p.gun3.userData.muzzle.getWorldPosition(new THREE.Vector3()) : eyeV.clone();
  let hitAny = false, head = false, dmgTotal = 0, victim = null;
  const moving = p.vel.length() > 1;
  let sp = W.spread * (p.ground ? 1 : 1.8) * (p.crouch ? .7 : 1) * (moving ? 1.25 : 1);
  if (p.ads > .5) sp = W.adsSp;
  const rw = lagRewind(p);
  for (let k = 0; k < W.pel; k++) {
    aimDir(p, tmpD, (Math.random() - .5) * 2 * sp, (Math.random() - .5) * 2 * sp);
    const h = firstHit(p, eyeV, tmpD, W.range);
    const end = h ? h.point : eyeV.clone().addScaledVector(tmpD, W.range);
    if (k < 3) tracer(muzzle, end, p.i);
    if (!h) continue;
    const u = h.object.userData || {};
    let d = W.dmg * (u.head ? 2 * (u.ag && u.ag.gfx ? u.ag.gfx.head : 1) : 1); if (W.pel > 1) d *= Math.max(.35, 1 - h.distance / W.range);
    if (u.ag) {
      spark(h.point, 0xb0121a); const o = u.ag;
      if (o.inv <= 0) { dmgTotal += d; hitAny = true; head = head || u.head; victim = o; }
    } else if (u.z) {
      spark(h.point, 0x3f6b1c); hitAny = true; head = head || u.head; hurtZombie(u.z, d, p, u.head, h.point, W.push * 2);
    } else if (u.dog) {
      spark(h.point, 0xb0121a); hitAny = true; hurtDog(u.dog, d, p);
    } else if (u.droneOf) {
      spark(h.point, 0xffcc55); hitAny = true; hurtDrone(u.droneOf, d, p);
    } else if (u.npc) {
      spark(h.point, 0xb0121a); hitAny = true; head = head || u.head; hurtNpc(u.npc, d, p, u.head, W.name);
    } else if (u.barrel) {
      spark(h.point); u.barrel.hp -= d; if (u.barrel.hp <= 0) blowBarrel(u.barrel, p);
    } else if (u.wall) {
      spark(h.point, 0xbfeeff); wallHurt(u.wall, d, h.point);
    } else if (u.crate) {
      const bc_ = BRKCOL[u.crate.kind] || 0x9a7440; spark(h.point, bc_); u.crate.hp -= d; debris(h.point, 1, bc_, 3, [.12, .05, .2]); if (u.crate.hp <= 0) breakCrate(u.crate, p);
    } else {
      spark(h.point);
      // tiro que atravessa parede fina (tijolo, chapa, madeira): passa com parte do dano
      const wb = W.pen ? wallbang(p, h, tmpD, W.range - h.distance) : null;
      if (wb) {
        const u2 = wb.object.userData || {}, d2 = d * W.pen * (u2.head ? 1.4 : 1);
        spark(wb.point, u2.ag || u2.z ? 0xb0121a : undefined);
        if (u2.ag && u2.ag.inv <= 0) { dmgTotal += d2; hitAny = true; victim = u2.ag; p.wbT = 1.2; }
        else if (u2.z) { hitAny = true; hurtZombie(u2.z, d2, p, u2.head, wb.point, W.push); }
      }
    }
  }
  lagRestore(rw);
  const kick = W.kick * (.7 + Math.random() * .6) * (p.crouch ? .7 * (W.kickC || 1) : 1) * (p.ads > .5 ? .7 : 1);
  p.rec = Math.min(.2, p.rec + kick); PEV(p, ['kk', +kick.toFixed(4)]);
  if (!p.remote) p.yaw += (Math.random() - .5) * W.kick * .5;
  p.kickBack = .06;
  if (p.char && p.char.lock <= 0 && p.vel.length() < 1) onceAnim(p, 'atirar', .04, 1);
  if (hitAny) { p.hits++; if (head) p.heads++; p.hitT = .18; p.headHit = head; PEV(p, ['ht', head ? 1 : 0]); if (!p.remote && !p.bot) sfx(head ? 'head' : 'hit'); vib(p, 18); }
  else vib(p, W.snd === 4 ? 40 : 8);
  if (victim) {
    const l = Math.hypot(victim.pos.x - p.pos.x, victim.pos.z - p.pos.z) || 1; victim.vel.x += (victim.pos.x - p.pos.x) / l * W.push * W.pel * .6; victim.vel.y += (victim.pos.z - p.pos.z) / l * W.push * W.pel * .6;
    dmgNum(p, dmgTotal, head);
    damage(victim, dmgTotal, p, W.name);
  }
}
function wallbang(p, h, dir, range) {
  if (range < 1) return null;
  const P = h.point;
  for (const o of OBS) {
    if (o.off || P.x < o.x0 - .04 || P.x > o.x1 + .04 || P.z < o.z0 - .04 || P.z > o.z1 + .04 || P.y < o.b - .04 || P.y > o.t + .04) continue;
    const th = Math.min(o.x1 - o.x0, o.z1 - o.z0); if (th > .5) return null;
    const start = P.clone().addScaledVector(dir, th + .08);
    const h2 = firstHit(p, start, dir, range); if (!h2) return null;
    const u2 = h2.object.userData || {}; return (u2.ag || u2.z) ? h2 : null;
  }
  return null;
}
function launchProj(p, W, st) {
  const g = THR.find(x => !x.on); if (!g) { p.cd = .2; return; }
  st.mag--; p.cd = W.rate; p.shots++; p.flashT = .08; p.tiroN = (p.tiroN || 0) + 1; p.sprint = false; p.firedT = 2; p.loudT = 3; p.healT = 0;
  sfxAt('shot' + W.snd, p.pos, 1, p); EV(['mf', p.i]);
  thrModel(g, W.proj);   eye(p, g.pos); aimDir(p, tmpD, (Math.random() - .5) * W.spread * 2, (Math.random() - .5) * W.spread * 2);
  g.pos.addScaledVector(tmpD, .9); g.pos.y -= .12;
  g.vel.copy(tmpD).multiplyScalar(W.proj === 'rocket' ? 40 : 30);
  g.t = W.proj === 'rocket' ? 4 : 6; g.arm = .06; g.on = true; g.owner = p; g.hit = false; g.m.visible = true;
  g.des = (g.des || new THREE.Vector3()).copy(muzzleFor(p.i, g.pos)).sub(g.pos); g.desT = .15; if (g.des.lengthSq() > 4) g.desT = 0;
  const kick = W.kick * (p.crouch ? .7 : 1); p.rec = Math.min(.2, p.rec + kick); PEV(p, ['kk', +kick.toFixed(4)]); p.kickBack = .1;
  if (st.mag <= 0 && st.res > 0) setTimeout(() => { if (p.alive && p.cur === W.id) startReload(p); }, 350);
}
function melee(p, W) {
  p.cd = W.rate; p.meleeT = .3; p.healT = 0; sfxAt('knife', p.pos, .7, p);
  eye(p, eyeV); aimDir(p, tmpD);
  let best = null, bd = W.range;
  for (const o of AG) {
    if (o === p || !o.active || !o.alive || !enemies(p, o)) continue;
    tmpV.set(o.pos.x, o.pos.y + (o.crouch ? .7 : 1.1), o.pos.z).sub(eyeV); const d = tmpV.length();
    if (d < bd + .4 && tmpV.normalize().dot(tmpD) > .55) { bd = d; best = o; }
  }
  let bz = null; for (const z of ZOMB) { if (!z.alive) continue; tmpV.set(z.pos.x, z.pos.y + 1.1, z.pos.z).sub(eyeV); const d = tmpV.length(); if (d < bd + .5 && tmpV.normalize().dot(tmpD) > .5) { bd = d; bz = z; best = null; } }
  if (best) { p.hits++; p.shots++; p.hitT = .18; PEV(p, ['ht', 0]); dmgNum(p, W.dmg, false); spark(best.pos.clone().setY(best.pos.y + 1.1), 0xb0121a); damage(best, W.dmg, p, W.name); vib(p, 30); }
  else if (bz) { p.hitT = .18; PEV(p, ['ht', 0]); hurtZombie(bz, W.dmg * 1.3, p, false, bz.pos, 3); }
  else { const h = firstHit(p, eyeV, tmpD, W.range + .3), u = h && h.object.userData; if (u && u.crate) { u.crate.hp -= W.dmg * 1.5; spark(h.point, BRKCOL[u.crate.kind] || 0x9a7440); if (u.crate.hp <= 0) breakCrate(u.crate, p); } else if (u && u.wall) wallHurt(u.wall, W.dmg * 2, h.point); }
}
function damage(v, d, a, what, from, quiet) {
  if (!v.alive || v.inv > 0 || state !== 'play') return;
  if (a && a !== v && !enemies(a, v) && mode !== 'coop') return;        // sem fogo amigo
  if (v.shieldT > 0) d *= .4;
  if (v.ar > 0) { const ab = Math.min(v.ar, d * .6); v.ar -= ab; d -= ab; }
  v.hp -= d; v.hurtT = .6; v.healT = 0;
  const src = a && a !== v ? a.pos : from;
  if (src) { const dx = src.x - v.pos.x, dz = src.z - v.pos.z, s = Math.sin(v.yaw), c = Math.cos(v.yaw); v.dmgA = Math.atan2(dx * c - dz * s, -dx * s - dz * c); PEV(v, ['hu', +v.dmgA.toFixed(2)]); }
  if (!quiet) { if (!v.remote && !v.bot) sfx('hurt'); vib(v, 60); if (v.char && v.char.lock <= 0) onceAnim(v, 'dano', .05, 1.4); }
  if (v.ai) v.ai.hurtBy = a && a !== v ? a : v.ai.hurtBy;
  if (v.hp > 0) return;
  v.hp = 0; v.alive = false; v.deaths++; v.streak = 0; v.deadT = 0; v.adsT = false; v.ads = 0; v.zip = null; v.healT = 0;
  if (v.char) { v.char.curName = ''; v.char.play(Math.random() < .5 ? 'morrer_1' : 'morrer_2', .1); }
  sfxAt('kill', v.pos, 1, null); vib(v, 350);
  if (mode === 'coop') {
    v.rt = 12;
    feed(`${agLabel(v)} caiu · ${what || ''}`);
    if (!AG.some(q => q.active && q.alive)) setTimeout(() => { if (state === 'play' && !AG.some(q => q.active && q.alive)) endMatch(); }, 1500);
    return;
  }
  v.rt = CFG.respawn;
  if (NORESP()) v.rt = 1e9;
  if (mode === 'inf') { v.rt = 2.5; if (!v.inf) infect(v); }
  if (v.bomb && MX.sd) { MX.sd.bombDrop = v.pos.clone(); v.bomb = false; }
  if (a && a !== v) {
    a.kills++; opsOnKill(a, v); { const tNow = performance.now(); a.mkN = tNow - (a.mkT || 0) < 4500 ? (a.mkN | 0) + 1 : 1; a.mkT = tNow; if (a.mkN >= 2) { const nm = ['', '', 'ABATE DUPLO', 'ABATE TRIPLO', 'QUÁDRUPLO!', 'MASSACRE!'][Math.min(5, a.mkN)]; setTimeout(() => note(a, '🔥 ' + nm, true), 60); a.ult = Math.min(100, a.ult + 5 * a.mkN); if (a.mkN >= 3) feed(`${agLabel(a)} · <b>${nm}</b>`); sfxAt('ult', a.pos, .6, a); } } if (mode === 'gg') ggKill(a, v, what); { const wid = WBYNAME[what]; if (wid) (a.wkills || (a.wkills = {}))[wid] = (a.wkills[wid] | 0) + 1; } if (a.drone && !a.drone.end) { a.drone.kills++; a.drone.end = .8; } if (TM()) teamK[a.team]++; KST[what] = (KST[what] || 0) + 1;
    a.streak = (a.streak | 0) + 1; a.bestStreak = Math.max(a.bestStreak | 0, a.streak); streakReward(a, a.streak);
    vib(a, [30, 40, 60]); note(a, 'ABATE  +1');
    feed(`${agLabel(a)} ✕ ${agLabel(v)} · ${what}`);
    const lim = SET.kills;
    if (!NOKL() && (TM() ? teamK[a.team] : a.kills) >= lim) setTimeout(() => { if (state === 'play') endMatch(); }, 900);
  } else if (what === NPCW) { feed(`${agLabel(v)} foi abatido pelo bonde`); } else { v.kills = Math.max(0, v.kills - 1); feed(`${agLabel(v)} ${what === 'QUEDA' ? 'caiu de muito alto' : 'se explodiu'} · −1`); }
}
/* ---------- sequência de abates sem morrer: 3 radar · 5 ataque aéreo · 7 caixa com RPG ---------- */
let matchId = 0;
function streakReward(a, n) {
  if (!a || !a.active) return;
  const nt = (txt) => note(a, txt, true);
  if (n === 3) { radar(a); nt('3 SEGUIDOS · RADAR ATIVO'); feed(`${agLabel(a)} ativou o RADAR`); }
  else if (n === 4) { spawnDog(a); nt('4 SEGUIDOS · CÃO DE GUERRA'); }
  else if (n === 5 && !a.bot && mode !== 'coop') { a.droneReady = true; nt('5 SEGUIDOS · DRONE PRONTO: aperte 🛸 DRONE (V no PC)'); feed(`${agLabel(a)} ganhou um DRONE`); vib(a, [40, 40, 40, 40, 80]); }
  else if (n === 5 || n === 7) { if (airStrike(a)) { nt(n + ' SEGUIDOS · ATAQUE AÉREO'); feed(`${agLabel(a)} chamou um ATAQUE AÉREO`); } }
  else if (n === 9) { supplyDrop(a.pos.x, a.pos.z, a); nt('9 SEGUIDOS · RPG CHEGANDO'); feed(`${agLabel(a)} ganhou uma caixa com RPG`); }
}
function radar(a) {
  for (const o of AG) if (o.active && o.alive && enemies(a, o)) { o.markT = 15; o.markBy = TM() ? 'T' + a.team : a.i; }
  sfxAt('wave', a.pos, .6, a);
}
function airStrike(a, at) {
  let tg = at || null;
  const foes = AG.filter(o => o.active && o.alive && enemies(a, o));
  if (tg) { } else if (foes.length) tg = foes[Math.random() * foes.length | 0].pos.clone();
  else { const zs = ZOMB.filter(z => z.alive); if (zs.length) tg = zs[Math.random() * zs.length | 0].pos.clone(); }
  if (!tg) return false;
  const id = matchId, ang = Math.random() * Math.PI, dx = Math.cos(ang), dz = Math.sin(ang);
  startSmoke(new THREE.Vector3(tg.x, groundAt(tg.x, 40, tg.z) + .2, tg.z));
  AG.forEach(o => { if (o.active && o.alive && Math.hypot(o.pos.x - tg.x, o.pos.z - tg.z) < 30) { note(o, '⚠ ATAQUE AÉREO! SAIA DA FUMAÇA', true); vib(o, [60, 60, 60]); } });
  setTimeout(() => { if (state === 'play' && id === matchId) sfxAt('jet', tg, 1); }, 1800);
  for (let k = 0; k < 7; k++) setTimeout(() => {
    if (state !== 'play' || id !== matchId) return;
    const f = (k - 3) * 3.2, x = clamp(tg.x + dx * f + (Math.random() - .5) * 1.5, -CFG.half + 1, CFG.half - 1), z = clamp(tg.z + dz * f + (Math.random() - .5) * 1.5, -CFG.half + 1, CFG.half - 1);
    explode(new THREE.Vector3(x, groundAt(x, 40, z) + .3, z), a, 6, 150, 'ATAQUE AÉREO');
  }, 2900 + k * 230);
  return true;
}
// caixa de suprimentos: um RPG que fica 45 s no chão
function supplyDrop(x, z, near) {
  let X = x, Z = z;
  if (!near) for (let k = 0; k < 40; k++) { const tx = (Math.random() * 2 - 1) * CFG.half * .7, tz = (Math.random() * 2 - 1) * CFG.half * .7; if (freeSpot(tx, tz, .8)) { X = tx; Z = tz; break; } }
  else { const f = findFree(x + 1.5, z + 1.5, .6); X = f[0]; Z = f[1]; }
  const y = groundAt(X, 40, Z);
  dropPick(X, Z, 'rpg', y); const k = PICK[PICK.length - 1]; if (k && k.type === 'rpg') k.drop = 45;
  if (!near) AG.forEach(o => { if (o.active && !o.bot) { note(o, '📦 CAIXA COM RPG CAIU NO MAPA', true); } });
  sfxAt('pick', new THREE.Vector3(X, y, Z), .8);
}
function startReload(p) {
  const W = p.st[p.cur], st = p.w[p.cur];
  if (!W || W.melee || p.rl > 0 || st.mag >= W.mag || st.res <= 0) return;
  p.rl = W.reload * (p.furyT > 0 || p.buffT > 0 ? .6 : 1); p.healT = 0; sfxAt('reload', p.pos, .6, p);
  onceAnim(p, 'recarregar', .1, 2 / Math.max(.5, W.reload));
}
function startHeal(p) {
  if (p.healT > 0 || !p.alive) return;
  if (p.med <= 0) { note(p, 'SEM KIT DE SAÚDE'); sfx('empty'); return; }
  if (p.hp >= CFG.hp) { note(p, 'VIDA CHEIA'); return; }
  p.healT = 2.5 * ((p.gfx && p.gfx.heal) || 1); p.rl = 0; p.adsT = false; sfxAt('heal', p.pos, .5, p);
  if (p.char) { p.char.curName = ''; p.char.play('curar', .15); }
}
function updHeal(p, dt) {
  if (p.healT <= 0) return;
  if (p.sprint || p.inp.f || p.zip) { p.healT = 0; note(p, 'CURA CANCELADA'); return; }
  p.healT -= dt;
  if (p.healT <= 0) { p.healT = 0; p.med--; p.hp = Math.min(CFG.hp, p.hp + 60); note(p, '+60 VIDA'); sfxAt('pick', p.pos, .6, p); }
}

/* ================= mira assistida e tiro automático ================= */
function targets(p) {
  const out = [];
  AG.forEach(o => { if (o !== p && o.alive && o.active && enemies(p, o)) out.push({ x: o.pos.x, y: o.pos.y + (o.crouch ? .8 : 1.2), z: o.pos.z }); });
  if (mode === 'coop') ZOMB.forEach(z => { if (z.alive) out.push({ x: z.pos.x, y: z.pos.y + 1.2 * z.scale, z: z.pos.z }); });
  return out;
}
function angleTo(p, t) { eye(p, eyeV); tmpV.set(t.x - eyeV.x, t.y - eyeV.y, t.z - eyeV.z); const dist = tmpV.length(); tmpV.normalize(); aimDir(p, tmpD); return { a: Math.acos(clamp(tmpV.dot(tmpD), -1, 1)), dist }; }
function aimFriction(p) {
  if (p.opt.aa <= 0) return 1;
  for (const t of targets(p)) { const { a, dist } = angleTo(p, t); if (a < Math.max(.035, .8 / dist)) return 1 - .3 * p.opt.aa; }
  return 1;
}
function startSnap(p) {
  if (p.opt.aa <= 0) return;
  let best = null, ba = .14 * (.5 + p.opt.aa);
  for (const t of targets(p)) { const { a, dist } = angleTo(p, t); if (a < ba && dist < 70) { ba = a; best = t; } }
  if (best) p.snap = { t: best, k: .14 };
}
function updSnap(p, dt) {
  if (!p.snap) return;
  p.snap.k -= dt; const t = p.snap.t;
  eye(p, eyeV); const dx = t.x - eyeV.x, dy = t.y - eyeV.y, dz = t.z - eyeV.z;
  const ty = Math.atan2(-dx, -dz), tp = Math.atan2(dy, Math.hypot(dx, dz));
  let dyw = ty - p.yaw; while (dyw > Math.PI) dyw -= Math.PI * 2; while (dyw < -Math.PI) dyw += Math.PI * 2;
  const s = Math.min(1, dt * 18 * p.opt.aa); p.yaw += dyw * s; p.pitch += (tp - p.pitch) * s;
  if (p.snap.k <= 0) p.snap = null;
}
// a mira está em cima de um inimigo (ou zumbi)? arma branca só de perto; não vale aliado nem camuflado
function afHit(p) {
  eye(p, eyeV); aimDir(p, tmpD);
  const W = p.st[p.cur]; const h = firstHit(p, eyeV, tmpD, (W ? W.range : 100) * .9), u = h && h.object.userData;
  return !!(u && ((u.ag && u.ag !== p && u.ag.alive && enemies(p, u.ag) && !(u.ag.cloakT > 0)) || u.z)) && !(W && W.melee && h.distance > W.range);
}
// tiro automático (anfitrião): confere a cada ~30 ms, no ponto em que o convidado VIU o alvo, e segura o gatilho
// por um instante para não picotar. O convidado também avisa na hora que a mira dele encostou (p.afC).
function autoFire(p, dt) {
  if (!p.opt.af || p.bot || !p.alive) { p.afOn = false; p.afHold = 0; return; }
  p.afHold = (p.afHold || 0) - dt;
  p.afT -= dt;
  if (p.afT <= 0) { p.afT = .03; const mv = lagRewind(p); const hit = afHit(p); lagRestore(mv); if (hit) p.afHold = .12; }
  if (p.afC) p.afHold = Math.max(p.afHold, .1);
  p.afOn = p.afHold > 0;
}


/* ================= bots ================= */
function newAI(b) { return { tg: null, seenT: 0, react: 0, last: new THREE.Vector3(), lastT: 0, wp: null, wpT: 0, think: 0, strafe: 1, strafeT: 0, stuck: 0, prevPos: new THREE.Vector3(), jumpCd: 0, expCd: 4 + Math.random() * 6, hurtBy: null, errX: 0, errY: 0, coverT: 0, burst: 0 }; }
const aiEye = new THREE.Vector3(), aiTg = new THREE.Vector3();
function canSee(b, o) {
  eye(b, aiEye); aiTg.set(o.pos.x, o.pos.y + (o.crouch ? .9 : 1.3), o.pos.z);
  const d = aiEye.distanceTo(aiTg); if (d > 70) return false;
  if (o.cloakT > 0 && d > 7) return false;
  if (smokeBlocks(aiEye, aiTg)) return false;
  return !losBlocked(aiEye, aiTg);
}
function botWaypoint(b) {
  const A = b.ai;
  // precisa de algo do mapa?
  const W = b.st[b.cur], st = b.w[b.cur];
  let want = null;
  if (b.hp < 60 && b.med < 3) want = 'hp'; else if (st && W && !W.melee && st.res < W.mag) want = 'ammo'; else if (b.expN === 0 && Math.random() < .3) want = 'gren';
  if (want) { let best = null, bd = 40; PICK.forEach(k => { if (k.active && k.type === want) { const d = Math.hypot(k.x - b.pos.x, k.z - b.pos.z); if (d < bd) { bd = d; best = k; } } }); if (best) return new THREE.Vector3(best.x, best.y, best.z); }
  if (A.lastT > 0) return A.last.clone();
  // vai para perto de um inimigo aleatório (com erro) ou um ponto qualquer
  const E = AG.filter(o => o.active && o.alive && enemies(b, o));
  if (E.length && Math.random() < DIFF[SET.diff].aggr) { const o = pick(E); return new THREE.Vector3(o.pos.x + rnd(-8, 8), 0, o.pos.z + rnd(-8, 8)); }
  if (mode === 'coop') { const z = ZOMB.find(z => z.alive); if (z) return z.pos.clone(); const f = AG.find(o => o.active && o.alive && !o.bot); if (f) return new THREE.Vector3(f.pos.x + rnd(-4, 4), 0, f.pos.z + rnd(-4, 4)); }
  const s = pick(SPAWNS); return new THREE.Vector3(s[0] + rnd(-3, 3), 0, s[1] + rnd(-3, 3));
}
function coverPoint(b, from) {
  let best = null, bd = 1e9;
  for (const o of OBS) {
    if (o.off || o.t < 1.1 || o.t > 3.5) continue;
    const cx = (o.x0 + o.x1) / 2, cz = (o.z0 + o.z1) / 2, d = Math.hypot(cx - b.pos.x, cz - b.pos.z); if (d > 14 || d > bd) continue;
    const ex = cx - from.x, ez = cz - from.z, el = Math.hypot(ex, ez) || 1, hw = Math.max(o.x1 - o.x0, o.z1 - o.z0) / 2 + 1;
    const px = cx + ex / el * hw, pz = cz + ez / el * hw; if (!freeSpot(px, pz, .5)) continue;
    bd = d; best = new THREE.Vector3(px, 0, pz);
  }
  return best;
}
function updateBot(b, dt) {
  const A = b.ai, D = DIFF[SET.diff] || DIFF.medio;
  b.inp.mx = 0; b.inp.my = 0; b.inp.f = false; b.inp.sp = false; b.inp.ah = false;
  if (!b.alive) return;
  A.think -= dt; A.jumpCd -= dt; A.expCd -= dt; A.lastT -= dt; A.coverT -= dt; A.strafeT -= dt;
  if (b.blind > 0) { b.inp.mx = Math.sin(performance.now() / 300) ; return; }
  // percepção (algumas vezes por segundo)
  if (A.think <= 0) {
    A.think = .15 + Math.random() * .1;
    let best = null, bd = 1e9;
    AG.forEach(o => { if (!o.active || !o.alive || !enemies(b, o) || o.inv > 1) return; const d = o.pos.distanceTo(b.pos); if (d < bd && canSee(b, o)) { bd = d; best = o; } });
    if (mode === 'coop') ZOMB.forEach(z => { if (!z.alive) return; const d = z.pos.distanceTo(b.pos); if (d < bd && d < 40) { eye(b, aiEye); aiTg.set(z.pos.x, z.pos.y + 1.2 * z.scale, z.pos.z); if (!losBlocked(aiEye, aiTg)) { bd = d; best = { zomb: z, pos: z.pos, crouch: false, alive: true }; } } });
    if (!best && A.hurtBy && A.hurtBy.alive && A.hurtBy.active) { A.last.copy(A.hurtBy.pos); A.lastT = 3; A.hurtBy = null; }
    if (best && (!A.tg || A.tg !== best && (A.tg.zomb !== best.zomb || !best.zomb))) { A.react = D.react * (.7 + Math.random() * .6); A.errX = rnd(-1, 1) * D.err * 3; A.errY = rnd(-1, 1) * D.err * 2; }
    A.tg = best; if (best) { A.last.copy(best.pos); A.lastT = 4; }
  }
  const T = A.tg;
  let goal = null;
  if (T && T.alive !== false && (T.zomb ? T.zomb.alive : T.alive)) {
    A.react -= dt;
    // mirar com erro que diminui
    eye(b, aiEye); const ty = T.pos.y + (T.zomb ? 1.25 * T.zomb.scale : T.crouch ? .9 : 1.25 + (Math.random() < D.burst * .15 ? .45 : 0));
    const dx = T.pos.x - aiEye.x, dy = ty - aiEye.y, dz = T.pos.z - aiEye.z, dist = Math.hypot(dx, dz);
    A.errX *= Math.exp(-dt * 1.6); A.errY *= Math.exp(-dt * 1.6);
    const wy = Math.atan2(-dx, -dz) + A.errX, wp = Math.atan2(dy, dist) + A.errY;
    let dyw = wy - b.yaw; while (dyw > Math.PI) dyw -= Math.PI * 2; while (dyw < -Math.PI) dyw += Math.PI * 2;
    const tr = D.turn * dt; b.yaw += clamp(dyw, -tr, tr); b.pitch += clamp(wp - b.pitch, -tr, tr);
    const W = b.st[b.cur] || WEAP.rifle, st = b.w[b.cur] || { mag: 0 };
    // trocar para a secundária quando a principal acabou
    if (st.mag <= 0 && st.res <= 0 && b.slots[1] && b.cur !== b.slots[1]) b.ctr.s++;
    else if (st.mag <= 0 && b.rl <= 0) b.ctr.r++;
    const want = W.melee ? 2 : W.pel > 1 ? 6 : W.scope || W.id === 'dmr' ? 30 : 16;
    const onAim = Math.abs(dyw) < .12 + 1 / Math.max(4, dist);
    if (A.react <= 0 && onAim && dist < W.range * .95) {
      A.burst -= dt; if (W.auto) { if (A.burst > -.25) b.inp.f = true; if (A.burst < -.25 - (1 - D.burst) * .6) A.burst = .4 + D.burst * .8; } else b.inp.f = !b.prevF;
      if ((W.scope || W.id === 'dmr') && dist > 18) b.inp.ah = true;
    }
    // explosivo de vez em quando
    if (A.expCd <= 0 && b.expN > 0 && !T.zomb && dist > 7 && dist < 22 && Math.random() < D.exp) { b.pitch = Math.min(.6, b.pitch + .25); b.ctr.g++; A.expCd = 8 + Math.random() * 10; }
    else if (A.expCd <= 0) A.expCd = 3;
    // movimento: mantém distância e anda de lado
    if (A.strafeT <= 0) { A.strafe = Math.random() < .5 ? -1 : 1; A.strafeT = .6 + Math.random() * 1.4; }
    b.inp.mx = A.strafe * (.5 + D.aggr * .5);
    b.inp.my = dist > want * 1.3 ? .9 : dist < want * .6 ? -.8 : 0;
    if (b.hp < 35 && Math.random() < D.cover && A.coverT <= 0) { const c = coverPoint(b, T.pos); if (c) { A.wp = c; A.wpT = 3; A.coverT = 5; } }
    if (A.wpT > 0 && A.wp && A.coverT > 2) goal = A.wp;
    if (b.flag && OBJM()) goal = OB.fl[b.team].home; // com a bandeira: corre para casa atirando
  } else {
    A.tg = null;
    // curar fora de combate
    if (b.hp < 70 && b.med > 0 && b.healT <= 0 && A.lastT < 0) { b.ctr.h++; }
    if (b.healT > 0) return;
    const W = b.st[b.cur], st = b.w[b.cur]; if (W && !W.melee && st && st.mag < W.mag * .5 && st.res > 0 && b.rl <= 0) b.ctr.r++;
    if (b.cur !== b.slots[0] && b.w[b.slots[0]] && (b.w[b.slots[0]].mag + b.w[b.slots[0]].res) > 0) b.ctr.s++;
    A.wpT -= dt;
    if (!A.wp || A.wpT <= 0 || Math.hypot(A.wp.x - b.pos.x, A.wp.z - b.pos.z) < 1.5) { const og = (b.hp > 45 || b.flag) && objGoal(b); A.wp = og || botWaypoint(b); A.wpT = og ? 2 + Math.random() * 2 : 6 + Math.random() * 6; }
    goal = A.wp;
    b.pitch *= Math.exp(-dt * 3);
  }
  if (goal) goal = navStep(b, goal);
  if (goal) {
    const dx = goal.x - b.pos.x, dz = goal.z - b.pos.z, d = Math.hypot(dx, dz);
    if (d > .8) {
      const ty = Math.atan2(-dx, -dz);
      if (!T) { let dyw = ty - b.yaw; while (dyw > Math.PI) dyw -= Math.PI * 2; while (dyw < -Math.PI) dyw += Math.PI * 2; b.yaw += clamp(dyw, -D.turn * dt * .8, D.turn * dt * .8); }
      // direção para o objetivo no referencial do bot
      const rel = ty - b.yaw, my = Math.cos(rel), mx = -Math.sin(rel);
      b.inp.mx = mx; b.inp.my = my; b.inp.sp = !T && d > 8 && my > .7;
    }
  }
  // preso: pula ou desvia
  const moved = Math.hypot(b.pos.x - A.prevPos.x, b.pos.z - A.prevPos.z); A.prevPos.copy(b.pos);
  if ((Math.abs(b.inp.mx) + Math.abs(b.inp.my)) > .5 && moved < dt * 1.2) { A.stuck += dt; if (A.stuck > .35 && A.jumpCd <= 0) { b.ctr.j++; A.jumpCd = 1; } if (A.stuck > 1.2) { if (A.path && !A.repathN) { A.repath = true; A.repathN = 1; A.stuck = 0; } else { A.wp = botWaypoint(b); A.wpT = 4; A.strafe *= -1; A.stuck = 0; A.repathN = 0; A.path = null; } } } else A.stuck = Math.max(0, A.stuck - dt);
}


/* ================= simulação do jogador ================= */
function edge(p, c) { if (!p.seen) return false; if (p.ctr[c] !== p.seen[c]) { p.seen[c] = p.ctr[c]; return true; } return false; }
function zipNear(p) {
  for (const z of ZIPS) if (Math.hypot(p.pos.x - z.a.x, p.pos.z - z.a.z) < 1.8 && Math.abs(p.pos.y - (z.a.y - 1.9)) < 1.3) return z;
  return null;
}

/* ---------- pular janela / mureta / subir em caixote ---------- */
// dx, dz: direção (unitária). Devolve o plano do salto ou null
function colFree(x, z, r, y0, y1, skip) { // coluna livre de obstáculos entre as alturas y0 e y1
  for (let i = 0; i < OBS.length; i++) { const o = OBS[i]; if (o === skip || o.off || o.b >= y1 || o.t <= y0) continue; if (x > o.x0 - r && x < o.x1 + r && z > o.z0 - r && z < o.z1 + r) return false; }
  return Math.abs(x) < CFG.half - r && Math.abs(z) < CFG.half - r;
}
function planVault(e, dx, dz) {
  const y = e.pos.y, r = CFG.r, ix = 1 / (dx || 1e-9), iz = 1 / (dz || 1e-9);
  let best = null, bEn = 0, bEx = 0;
  for (let i = 0; i < OBS.length; i++) {
    const o = OBS[i]; if (o.off) continue;
    const h = o.t - y; if (h < .45 || h > 1.55 || o.b > y + .35) continue;
    // entrada e saída da linha de movimento na caixa (no chão, visto de cima)
    let a0 = (o.x0 - e.pos.x) * ix, a1 = (o.x1 - e.pos.x) * ix; if (a0 > a1) { const q = a0; a0 = a1; a1 = q; }
    let b0 = (o.z0 - e.pos.z) * iz, b1 = (o.z1 - e.pos.z) * iz; if (b0 > b1) { const q = b0; b0 = b1; b1 = q; }
    const en = Math.max(a0, b0), ex = Math.min(a1, b1);
    if (en > ex || ex < 0 || en > r + .75) continue;
    if (!best || o.t < best.t) { best = o; bEn = Math.max(0, en); bEx = ex; }
  }
  if (!best) return null;
  const o = best, top = o.t, thick = bEx - bEn;
  if (thick < 1.3) { // fino: passa por cima (janela, mureta, sacos de areia)
    const mx = e.pos.x + dx * (bEn + thick / 2), mz = e.pos.z + dz * (bEn + thick / 2);
    if (!colFree(mx, mz, .15, top + .05, top + .95, o)) return null; // vão da janela tem 1,1 m
    const d = bEx + r + .2, lx = e.pos.x + dx * d, lz = e.pos.z + dz * d, ly = groundAt(lx, top, lz);
    if (top - ly > 3.2) return null;
    if (!colFree(lx, lz, r * .9, ly + .25, ly + 1.15)) return null;
    return { sx: e.pos.x, sy: y, sz: e.pos.z, ex: lx, ey: ly, ez: lz, top, dur: .4 + thick * .12, dx, dz };
  }
  // largo: sobe e fica em cima (caixote, contêiner baixo)
  const d = bEn + r + .35, lx = e.pos.x + dx * d, lz = e.pos.z + dz * d;
  if (!colFree(lx, lz, r * .9, top + .05, top + 1.75)) return null;
  return { sx: e.pos.x, sy: y, sz: e.pos.z, ex: lx, ey: top, ez: lz, top, dur: .4 + (top - y) * .12, dx, dz };
}
function vaultDir(e, yaw, mx, my) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  let wx = c * mx - s * my, wz = -s * mx - c * my; const l = Math.hypot(wx, wz);
  if (l < .3) return null; // só quando está andando para algum lado
  return [wx / l, wz / l];
}
function stepVault(e, V, dt) { // devolve true enquanto o salto acontece
  V.t = (V.t || 0) + dt / V.dur; const u = Math.min(1, V.t), k = u * u * (3 - 2 * u);
  const lift = Math.max(0, V.top + .25 - Math.max(V.sy, V.ey));
  e.pos.x = V.sx + (V.ex - V.sx) * k; e.pos.z = V.sz + (V.ez - V.sz) * k;
  e.pos.y = V.sy + (V.ey - V.sy) * Math.min(1, u * 1.6) + lift * Math.sin(Math.PI * Math.min(1, u * 1.25)) * (u < .8 ? 1 : 1 - (u - .8) * 5);
  return u < 1;
}
function updatePlayer(p, dt) {
  if (!p.active) { p.pdx = p.pdy = 0; return; }
  if (!p.seen) p.seen = Object.assign({}, p.ctr);
  p.blind = Math.max(0, p.blind - dt); p.markT -= dt; p.loudT -= dt; p.meleeT -= dt;
  if (!p.alive) {
    if (p.mount) dismount(p);
    if (p.drone) endDrone(p, '');
    p.rt -= dt; p.deadT += dt; if (p.ab) { p.ab.q = Math.max(0, p.ab.q - dt); p.ab.e = Math.max(0, p.ab.e - dt); }
    if (p.deadT > 2.4) p.body.visible = false;
    p.pdx = p.pdy = 0; Object.assign(p.seen, p.ctr);
    if (p.rt <= 0 && mode !== 'coop') spawn(p, false);
    else if (p.rt <= 0 && mode === 'coop') spawn(p, false);
    return;
  }
  if (p.bot) { updateBot(p, dt); botBreak(p, dt); }
  let W = p.st[p.cur] || WEAP.rifle;
  p.inv = Math.max(0, p.inv - dt); p.firedT -= dt; p.stun -= dt;
  p.rec *= Math.exp(-dt * (p.inp.f ? 3 : 9));
  const crouchPressed = edge(p, 'c');
  if (edge(p, 'a')) { p.adsT = !p.adsT; if (p.adsT) startSnap(p); }
  if (p.inp.ah && !p.ahPrev) startSnap(p); p.ahPrev = p.inp.ah;
  const wantAds = (p.adsT || p.inp.ah) && p.rl <= 0 && !p.onLadder && !p.zip && p.healT <= 0 && !W.melee;
  p.ads += ((wantAds ? 1 : 0) - p.ads) * Math.min(1, dt / Math.max(.05, W.adsT || .25) * 2.2);
  if (edge(p, 'r')) startReload(p);
  if (edge(p, 's')) { const own = p.slots.filter(k => k && p.w[k]); if (own.length > 1) { setWeapon(p, own[(own.indexOf(p.cur) + 1) % own.length]); W = p.st[p.cur]; } }
  if (edge(p, 'g')) throwExp(p, false);
  if (edge(p, 't')) throwExp(p, true);
  if (edge(p, 'h')) startHeal(p);
  opsTick(p, dt);
  const jumpPressed = edge(p, 'j');
  // mira: celular manda deltas; jogador online manda ângulo absoluto
  if (!p.remote) {
    const sm = 1 - Math.exp(-dt * 28), ax = p.pdx * sm, ay = p.pdy * sm; p.pdx -= ax; p.pdy -= ay;
    const fr = aimFriction(p), zf = p.ads > .5 ? (W.zoom < 25 ? .35 : .75) : 1;
    p.yaw -= ax * fr * zf; p.pitch -= ay * fr * zf;
    updSnap(p, dt);
  }
  p.pitch = clamp(p.pitch, -1.45, 1.45);
  let mx = p.inp.mx, my = p.inp.my; const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  if (p.drone) { updDrone(p, dt, mx, my, jumpPressed, crouchPressed); return; }
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
  updHeal(p, dt);

  /* --- tirolesa --- */
  if (!p.zip && jumpPressed) { const z = zipNear(p); if (z) { p.zip = { z, t: 0, v: 3 }; p.crouch = false; p.healT = 0; sfxAt('zip', p.pos, .6, p); vib(p, 30); } }
  if (p.zip) {
    const Z = p.zip; Z.v = Math.min(15, Z.v + 9 * dt); Z.t += Z.v * dt / Z.z.len;
    const a = Z.z.a, b = Z.z.b, t = Math.min(1, Z.t);
    p.pos.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - 1.9, a.z + (b.z - a.z) * t);
    p.onLadder = false; p.ground = false; p.eyeH = CFG.eye;
    const dir = new THREE.Vector3().subVectors(b, a).normalize();
    if (t >= 1 || (jumpPressed && Z.t > .05)) { p.zip = null; p.vel.set(dir.x * Z.v * .7, dir.z * Z.v * .7); p.vy = 2; }
    else { collide(p, CFG.r, 1.8); p.bob = 0; }
    firing(p, W, dt); animate(p, 0, dt);
    return;
  }
  if (edge(p, 'm')) { const dr = !p.mount && doorNear(p); if (dr) doorToggle(dr, p); else if (p.mount) dismount(p); else if (!p.zip && !p.onLadder && !p.vault) { const h = horseNear(p); if (h) mount(p, h); else if (p.droneReady) { launchDrone(p); return; } } }
  if (p.mount) { ride(p, dt, mx, my, jumpPressed, W); p.hint = ''; doPickups(p); return; }
  if (p.vault) {
    if (stepVault(p, p.vault, dt)) { p.ground = false; p.vy = 0; p.eyeH += (1.15 - p.eyeH) * Math.min(1, dt * 14); p.anim = 'pular'; p.bob = 0; firing(p, W, dt); return; }
    const V = p.vault; p.vault = null; p.ground = true; p.vy = 0; p.vel.set(V.dx * CFG.speed * .8, V.dz * CFG.speed * .8);
  }
  if (jumpPressed && (p.ground || p.pos.y - groundAt(p.pos.x, p.pos.y + .1, p.pos.z) < .3) && !p.crouch) {
    const D = vaultDir(p, p.yaw, mx, my), V = D && planVault(p, D[0], D[1]);
    if (V) { p.vault = V; p.slideT = 0; p.healT = 0; sfxAt('zip', p.pos, .25, p); vib(p, 20); stepVault(p, V, dt); firing(p, W, dt); animate(p, 0, dt); return; }
  }
  const lad = ladderAt(p);
  p.onLadder = false;
  if (lad && !(p.ground && p.pos.y >= lad.top - .05)) {
    if (my > .25 || p.inp.sp || jumpPressed) { p.vy = 3.8; p.onLadder = true; }
    else if (my < -.25 && p.pos.y > lad.y0 + .02) { p.vy = -3.2; p.onLadder = true; }
    else if (p.pos.y > lad.y0 + .05) { p.vy = 0; p.onLadder = true; }
  }
  p.sprint = p.inp.sp && my > .4 && p.ads < .3 && !p.inp.f && p.rl <= 0 && !p.onLadder && p.healT <= 0;
  if (crouchPressed) {
    if (p.sprint && p.ground && p.slideT <= 0) { p.slideT = .8; const sp = CFG.speed * 1.9; p.vel.set((-s) * sp, (-c) * sp); p.crouch = true; sfxAt('zip', p.pos, .35, p); }
    else p.crouch = !p.crouch;
  }
  if (p.sprint && p.crouch && p.slideT <= 0) p.crouch = false;
  const spd = CFG.speed * (p.sprint ? 1.6 : 1) * (p.crouch ? .5 : 1) * (p.ads > .5 ? .6 : 1) * (p.onLadder ? .35 : 1) * (p.healT > 0 ? .4 : 1) * (W.slow || 1) * ((p.gfx && p.gfx.speed) || 1) * (p.flag ? .9 : 1) * (p.inf ? 1.2 : 1) * (p.esc ? .85 : 1) * (p.spK || 1);
  const wx = (c * mx - s * my) * spd, wz = (-s * mx - c * my) * spd;
  let acc = p.ground ? 42 : p.chute ? 30 : 11; if (p.slideT > 0) { p.slideT -= dt; acc = 2.5; } if (p.stun > 0) acc = 6;
  if (p.dashT > 0) { p.dashT -= dt; acc = 0; if (p.dashT <= 0) p.vel.multiplyScalar(.35); }
  const ddx = wx - p.vel.x, ddz = wz - p.vel.y, dl = Math.hypot(ddx, ddz), stp = acc * dt;
  if (dl <= stp) p.vel.set(wx, wz); else { p.vel.x += ddx / dl * stp; p.vel.y += ddz / dl * stp; }
  { const stepL = Math.hypot(p.vel.x, p.vel.y) * dt, nS = stepL > .28 ? Math.min(8, Math.ceil(stepL / .28)) : 1;
    for (let k = 1; k < nS; k++) { p.pos.x += p.vel.x * dt / nS; p.pos.z += p.vel.y * dt / nS; collide(p, CFG.r, p.crouch ? 1.2 : 1.8); }
    p.pos.x += p.vel.x * dt / nS; p.pos.z += p.vel.y * dt / nS; }
  if (p.onLadder && p.pos.y < lad.top - .05) { p.pos.x = clamp(p.pos.x, lad.x0 - .1, lad.x1 + .1); p.pos.z = clamp(p.pos.z, lad.z0 - .1, lad.z1 + .1); }
  if (!p.onLadder) {
    p.coy = p.ground ? .12 : (p.coy || 0) - dt; p.jbuf = jumpPressed ? .14 : (p.jbuf || 0) - dt; // pulo perdoa um instante depois da beirada e antes de tocar o chão
    if (p.jbuf > 0 && (p.ground || p.coy > 0) && p.vy <= .1) { p.jbuf = 0; p.coy = 0; p.vy = CFG.jump; p.ground = false; if (p.crouch && p.slideT <= 0) p.crouch = false; if (p.slideT > 0) { p.slideT = 0; p.vel.multiplyScalar(1.1); } }
    p.vy -= CFG.gravity * dt; if (p.chute) p.vy = Math.max(p.vy, -4.5);
  }
  const wasGround = p.ground;
  p.pos.y += p.vy * dt;
  const gh = collide(p, CFG.r, p.crouch ? 1.2 : 1.8);
  if (p.pos.y <= gh) { if (p.vy < -14) damage(p, (-p.vy - 14) * 6 * ((p.gfx && p.gfx.fall) || 1), null, 'QUEDA'); p.pos.y = gh; if (p.vy < 0) p.vy = 0; p.ground = true; }
  else if (wasGround && p.vy <= 0 && p.pos.y - gh < .5 && !p.onLadder) { p.pos.y = gh; p.vy = 0; p.ground = true; }
  else if (p.pos.y > gh + .05) p.ground = false;
  if (p.ground) for (const pd of PADS) if (Math.hypot(p.pos.x - pd.x, p.pos.z - pd.z) < 1.05 && p.pos.y < .3) { p.vy = pd.v; p.ground = false; p.vel.x += pd.dx; p.vel.y += pd.dz; pd.t = .3; sfxAt('boing', p.pos, 1, p); vib(p, 40); p.crouch = false; }
  p.eyeH += ((p.crouch ? CFG.eyeC : CFG.eye) - p.eyeH) * Math.min(1, dt * 12);
  p.hint = !p.bot && doorNear(p) ? (doorNear(p).open ? 'FECHAR A PORTA: V / MONTAR' : 'ABRIR A PORTA: V / MONTAR (ou atire nela)') : !p.zip && zipNear(p) ? 'PULAR = TIROLESA' : !p.bot && horseNear(p) ? (horseNear(p).kind === 'moto' ? 'SUBIR NA MOTO: V / MONTAR' : 'MONTAR NO CAVALO: V / MONTAR') : (!p.bot && p.ground && !p.crouch && (() => { const D = vaultDir(p, p.yaw, mx, my); return D && planVault(p, D[0], D[1]); })()) ? 'PULAR = PASSAR POR CIMA' : p.droneReady ? '🛸 DRONE PRONTO · aperte o botão DRONE (V no PC)' : '';
  worldUse(p, dt);
  if (mode === 'gg' && !p.hint) p.hint = `ARMA ${(p.gg | 0) + 1}/${AS.GG.length}` + ((p.gg | 0) < AS.GG.length - 1 ? ` · próxima: ${WEAP[AS.GG[(p.gg | 0) + 1]].name}` : ' · mate com o FACÃO para vencer');
  autoFire(p, dt);
  firing(p, W, dt);
  doPickups(p);
  animate(p, Math.hypot(p.vel.x, p.vel.y), dt);
}
function doPickups(p) { // itens
  for (const k of PICK) {
    if (!k.active || Math.hypot(k.x - p.pos.x, k.z - p.pos.z) > 1.1 || Math.abs(p.pos.y - k.y) > 1.3) continue;
    if (k.type === 'hp') { if (p.med >= 3) continue; p.med++; note(p, `KIT DE SAÚDE (${p.med}/3)`); }
    else if (k.type === 'ammo') { p.slots.forEach(n => { if (n && p.w[n] && p.st[n]) p.w[n].res = p.st[n].res; }); note(p, 'MUNIÇÃO CHEIA'); }
    else if (k.type === 'gren') { if (p.expN >= 3 && p.tacN >= 3) continue; p.expN = Math.min(3, p.expN + 1); p.tacN = Math.min(3, p.tacN + 1); note(p, '+1 EXPLOSIVO  +1 COMPLEMENTAR'); }
    else if (k.type === 'armor') { if (p.ar >= 100) continue; p.ar = Math.min(100, p.ar + 60); note(p, 'COLETE +60'); sfxAt('armor', p.pos, .8, p); }
    else if (mode === 'gg') continue;
    else { const had = !!p.w[k.type]; if (had) { p.w[k.type].res = p.st[k.type].res; p.w[k.type].mag = p.st[k.type].mag; } else giveWeapon(p, 'pri', k.type, {}); setWeapon(p, k.type); note(p, (had ? 'MUNIÇÃO · ' : '') + WEAP[k.type].name); }
    k.active = false; k.t = ['hp', 'ammo', 'gren'].includes(k.type) ? 15 : 22; k.mesh.visible = k.ring.visible = false; sfxAt('pick', p.pos, .7, p); vib(p, 25);
    if (k.drop !== undefined) k.dead = true;
  }
}
function firing(p, W, dt) {
  p.cd -= dt; p.swapT -= dt; p.throwT -= dt;
  if (p.rl > 0) { p.rl -= dt; if (p.rl <= 0) { const st = p.w[p.cur], need = W.mag - st.mag, take = Math.min(need, st.res); st.mag += take; st.res -= take; p.rl = 0; } }
  const trig = p.inp.f || p.afOn, afRep = p.afOn && !p.inp.f;
  if (W.burst) { // rajada de 3: um toque, três tiros
    const ok = p.rl <= 0 && p.swapT <= 0 && p.throwT <= 0 && !p.onLadder && p.healT <= 0;
    if (!ok) p.burstN = 0;
    else { if (trig && (!p.prevF || afRep) && p.cd <= 0 && !(p.burstN > 0)) p.burstN = W.burst;
      if (p.burstN > 0 && p.cd <= 0) { fire(p); p.burstN--; if (p.burstN <= 0) p.cd = W.bcd; } }
    p.prevF = trig; return;
  }
  if (trig && p.cd <= 0 && p.rl <= 0 && p.swapT <= 0 && p.throwT <= 0 && !p.onLadder && p.healT <= 0 && (W.auto || !p.prevF || afRep)) fire(p);
  p.prevF = trig;
}
// animação do personagem 3D a partir do estado
function animName(p, speed) {
  if (!p.alive) return '';
  if (p.zip) return 'tirolesa';
  if (p.healT > 0) return 'curar';
  if (p.slideT > 0) return 'deslizar';
  if (!p.ground && !p.onLadder) return 'pular';
  const moving = speed > .8;
  if (p.crouch) return moving ? 'agachar_andar' : 'agachar';
  if (moving) return p.sprint ? 'correr' : 'andar';
  return p.ads > .5 ? 'mirar' : 'parado';
}
function animate(p, speed, dt) {
  p.anim = animName(p, speed);
  p.bob += dt * (speed > .8 && p.ground ? (p.sprint ? 15 : 11) * (p.crouch ? .6 : 1) * clamp(speed / CFG.speed, .5, 1.4) : 0);
}
function syncChar(p, dt, viewer) {
  if (!p.char) return;
  if (p.anim && p.char.lock <= 0) {
    const sp = p.anim === 'andar' || p.anim === 'correr' || p.anim === 'agachar_andar' ? clamp(Math.hypot(p.vel.x, p.vel.y) / (p.anim === 'correr' ? 9 : p.anim === 'andar' ? 5.6 : 2.8), .6, 1.5) : 1;
    p.char.play(p.anim, .18, sp);
  }
  const dv = viewer ? viewer.pos.distanceTo(p.pos) : 0;
  p.char.update(dt, dv > 35);
  if (viewer) { const k = (GFX.hi() ? 1 : .4) * PERF.lod; p.char.setLod(dv < 14 * k ? 0 : dv < 32 * k * (GFX.hi() ? 1 : 1.4) ? 1 : 2); }      // TV e celular: detalhe cheio só bem de perto
  if (p.gun3) { p.gun3.rotation.x = p.pitch * .8; p.gun3.visible = p.alive && !p.zip && p.healT <= 0; if (p.gun3.userData.flash && viewer !== undefined) { const W = p.st[p.cur]; GFX.FX.acende(p.gun3.userData.flash, p, 0, false, W); if (p.gun3.visible) GFX.FX.disparo(p, p.gun3, false, W, 0); } }
  syncGun3(p); CORPO.terceira(p, dv);
}


/* ================= online: anfitrião (simula) e convidados (desenham) ================= */
let querEntrar = false;      // link de convite aberto: o mapa é montado uma vez só, quando a sala disser qual é
let ROLE = 'menu', ME = 0, room = '', peer = null, hostConn = null, snapN = 0, lastSnap = null, lastSnapT = 0;
const OPREFIX = 'arena-split-on4-';
const EVQ = [];                                   // eventos para todos
function EV(e) { if ((ROLE === 'host' || ROLE === 'tv') && AG.some(a => a.remote && a.connected)) { EVQ.push(e); if (EVQ.length > 160) EVQ.splice(0, 40); } }
function PEV(a, e) { if ((ROLE === 'host' || ROLE === 'tv') && a && a.remote && a.connected) { (a.pev || (a.pev = [])).push(e); if (a.pev.length > 60) a.pev.splice(0, 20); } }
function sfxAt(kind, pos, vol = 1, src) {
  EV(['sf', kind, +pos.x.toFixed(1), +pos.y.toFixed(1), +pos.z.toFixed(1), +vol.toFixed(2), src ? src.i : -1]);
  let d = 20; if (ROLE === 'tv') H.forEach(q => { if (q.active && !q.net) d = Math.min(d, q.pos.distanceTo(pos)); }); else { const me = H[ME]; if (me && me.active) d = me.pos.distanceTo(pos); }
  sfx(kind, vol * clamp(1.15 - d / 45, .08, 1), sfxAmb(kind, pos.x, pos.y, pos.z));
}
function onceAnim(p, name, fade = .08, speed = 1) { if (p.char) p.char.once(name, fade, speed); EV(['an', p.i, name, speed]); }
function vib(p, pattern) {
  if (p.bot) return;
  if (ROLE === 'tv') { if (p.net) PEV(p, ['vb', pattern]); else send(p, { t: 'v', p: pattern }); return; }
  if (p.i === ME) { try { if (LOCAL.vibOn && TOUCH && navigator.vibrate) navigator.vibrate(pattern); } catch (e) { } }
  else if (p.remote) PEV(p, ['vb', pattern]);
}
function randCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.random() * A.length | 0]; return s; }
// ?lag=200 na URL simula atraso de rede (metade na ida, metade na volta) para testar
const NETLAG = +(new URLSearchParams(location.search).get('lag')) || 0;
const NETJIT = +(new URLSearchParams(location.search).get('jit')) || 0;   // teste: atraso aleatório extra (ms)
function send(p, m) { const c = p.conn || p; if (!c || !c.open) return; if (NETLAG || NETJIT) { const s_ = JSON.parse(JSON.stringify(m)); setTimeout(() => { try { if (c.open) c.send(s_); } catch (_) { } }, NETLAG / 2 + Math.random() * NETJIT); return; } try { c.send(m); } catch (_) { } }
function showWarn(t) { const w = $('warn'); if (!w) return; w.textContent = t; w.style.display = t ? 'block' : 'none'; }

/* ---------- anfitrião ---------- */
let idTries = 0;
let roomOpened = false, reopenT = 0;
function hostStart() {
  mapaRefaz();
  ROLE = 'host'; ME = 0;
  const me = H[0]; me.connected = true; me.remote = true; me.prof = AS.loadProfile(); me.name = me.prof.nome; me.kitI = me.prof.kit; setChar(me, me.prof.char);
  room = room || randCode();
  if (typeof Peer === 'undefined') { showRoom(); hostRelay(); return; }
  hostPeer();
}
// abre (ou reabre) a sala sempre com o MESMO código, para o link continuar valendo
function hostPeer() {
  clearTimeout(reopenT);
  if (!loadTurn.done) { loadTurn().then(() => { loadTurn.done = 1; hostPeer(); }); return; }
  if (peer && !peer.destroyed) try { peer.destroy(); } catch (_) { }
  const pr = peer = new Peer(OPREFIX + room, Object.assign({ debug: 1, config: ICE, pingInterval: 4000 }, window.AS_PEER || {}));
  pr.on('open', () => { if (pr !== peer) return; idTries = 0; roomOpened = true; showWarn(''); showRoom(); hostRelay(); });
  setTimeout(() => { if (!roomOpened && ROLE === 'host') { roomOpened = true; showRoom(); hostRelay(); } }, 6000);
  pr.on('error', e => {
    if (pr !== peer) return;
    if (e.type === 'unavailable-id') {
      // o servidor ainda guarda o código da sessão anterior (aparelho voltou do segundo plano): tenta o mesmo código de novo
      idTries++;
      if (!roomOpened && idTries > 2) { room = randCode(); idTries = 0; }
      else showWarn(`Reabrindo a sala ${room}… (tentativa ${idTries})`);
      try { pr.destroy(); } catch (_) { }
      reopenT = setTimeout(hostPeer, roomOpened ? 3000 : 800); return;
    }
    if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { showWarn('Sem conexão com o servidor de salas — reconectando… (quem já está na sala continua jogando)'); reopenT = setTimeout(hostWake, 2500); return; }
    console.warn('peer', e.type, e);
  });
  pr.on('disconnected', () => { if (pr === peer) reopenT = setTimeout(hostWake, 1200); });
  pr.on('close', () => { if (pr === peer) reopenT = setTimeout(hostPeer, 1500); });
  hostConnHandlers(pr);
}
function hostWake() {
  if (ROLE !== 'host' || typeof Peer === 'undefined') return;
  if (!peer || peer.destroyed) return hostPeer();
  if (peer.disconnected) { try { peer.reconnect(); } catch (_) { return hostPeer(); } reopenT = setTimeout(() => { if (peer && (peer.disconnected || peer.destroyed)) hostPeer(); }, 5000); }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState !== 'visible') return;
  if (ROLE === 'host') hostWake();
  else if (ROLE === 'client' && !hostConn) { joinFails = 0; clientJoin(room); }
});
function hostConnHandlers(pr) { pr.on('connection', onIncoming); }
function onIncoming(c) {
  {
    c.on('open', () => {
      const md = c.metadata || {};
      // volta para a mesma vaga se for a mesma pessoa
      // na TV, quem entra pela internet ocupa as vagas do fim (as do começo ficam para os controles com QR)
      const pool = ROLE === 'tv' ? H.slice().reverse() : H.filter(q => q.i > 0);
      let p = pool.find(q => q.uid && q.uid === md.uid && (q.net || !q.connected)) || pool.find(q => !q.connected && !q.active) || pool.find(q => !q.connected);
      const used = H.filter(q => q.connected).length;
      if (!p || used >= MAXH) { try { c.send({ t: 'cheia' }); setTimeout(() => c.close(), 300); } catch (_) { } return; }
      if (p.conn && p.conn !== c) try { p.conn.close(); } catch (_) { }
      p.conn = c; p.connected = true; p.remote = true; p.net = ROLE === 'tv'; p.uid = md.uid || ''; p.last = performance.now(); p.seen = null; p.lastQ = 0; p.rtt = 0; p.pev = [];
      p.prof = AS.fixProfile(md.prof); p.name = p.prof.nome || ('P' + (p.i + 1)); p.kitI = p.prof.kit; setChar(p, p.prof.char);
      c.send({ t: 'hi', slot: p.i, room });
      sfx('pick'); feed(`${agLabel(p)} entrou na sala`); if (ROLE === 'tv') tvConn(p, true); else onConnChange(p, true); sendRoster();
      c.on('data', d => onData(p, c, d));
      c.on('close', () => { if (p.conn === c) { p.connected = false; p.conn = null; feed(`${agLabel(p)} saiu`); if (ROLE === 'tv') tvConn(p, false); else onConnChange(p, false); sendRoster(); } });
      c.on('error', () => { });
    });
  }
}
function onData(p, c, d) {
  if (p.conn !== c || !d) return;
  p.last = performance.now();
  if (Array.isArray(d)) { // entrada: [seq, mx, my, flags, yaw, pitch, j, r, s, c, a, g, h, t]
    const q = d[0] | 0; if (q && q <= p.lastQ) return; p.lastQ = q;
    const fl = d[3] | 0; p.idl = Math.min(350, Math.max(0, d[15] | 0));
    p.inp.mx = clamp(+d[1] || 0, -1, 1); p.inp.my = clamp(+d[2] || 0, -1, 1); p.inp.f = !!(fl & 1); p.inp.sp = !!(fl & 2); p.inp.ah = !!(fl & 4); p.opt.af = !!(fl & 8); p.afC = !!(fl & 16);
    if (p.alive && state === 'play') { p.yaw = +d[4] || 0; p.pitch = clamp(+d[5] || 0, -1.45, 1.45); }
    const C = { j: d[6] | 0, r: d[7] | 0, s: d[8] | 0, c: d[9] | 0, a: d[10] | 0, g: d[11] | 0, h: d[12] | 0, t: d[13] | 0, m: d[14] | 0, q: d[16] | 0, e: d[17] | 0, x: d[18] | 0 };
    if (!p.seen) p.seen = Object.assign({}, C);
    p.ctr = C; return;
  }
  if (d.t === 'P') { p.rtt = Math.round(performance.now() - d.ts); return; }
  if (d.t === 'prof') { p.prof = AS.fixProfile(d.prof); p.name = p.prof.nome; if (state === 'lobby' || !p.alive) p.kitI = p.prof.kit; setChar(p, p.prof.char); sendRoster(); if (ROLE === 'tv') tvRender(); return; }
  if (d.t === 'kit') { const k = clamp(d.i | 0, 0, 2); if (p.alive && state === 'play') p.nextKit = k; else { p.kitI = k; p.nextKit = -1; } return; }
  if (d.t === 'team') { if (state === 'lobby' && TM()) { p.team = d.v ? 1 : 0; SET.split = 'manual'; saveSet(); sendRoster(); } return; }
  if (d.t === 'ready') { if (state === 'lobby') { p.ready = !!d.v; sendRoster(); updLobby(); if (ROLE === 'tv') tvReadyCheck(); } return; }
  if (d.t === 'fala') { feed(`${agLabel(p)}: ${esc(String(d.txt).slice(0, 60))}`); return; }
}
function sendRoster() {
  if (ROLE !== 'host' && ROLE !== 'tv') return;
  const list = AG.filter(a => a.active || (!a.bot && a.connected)).map(a => ({ i: a.i, n: a.name, c: a.charId || (a.prof && a.prof.char) || 'rainha', tm: a.team, col: a.color, b: a.bot ? 1 : 0, r: a.ready ? 1 : 0, on: a.connected || a.bot ? 1 : 0, k: a.kills, d: a.deaths, z: a.zk }));
  H.forEach(p => { if (p.remote && p.conn) send(p, { t: 'ro', list, mode, set: SET, room }); });
  if (ROLE === 'host' && typeof onRoster === 'function') onRoster(list);
}
const ANIMS = ['', 'parado', 'andar', 'correr', 'agachar', 'agachar_andar', 'pular', 'deslizar', 'mirar', 'tirolesa', 'curar'];
const WBYNAME = Object.fromEntries(Object.entries(WEAP).map(([k, w]) => [w.name, k]));
const WIDS = Object.keys(WEAP), THK = ['grenade', 'molotov', 'smoke', 'flash', 'flare', 'lgren', 'rocket'];
let BASEPICK = 0;
const r2 = v => Math.round(v * 100) / 100;
function snapFor(p) {
  const a = AG.filter(x => x.active).map(x => [x.i,
    (x.alive ? 2 : 0) | (x.crouch ? 4 : 0) | (x.flashT > 0 ? 8 : 0) | (x.zip ? 16 : 0) | (x.healT > 0 ? 32 : 0) | (x.ads > .5 ? 64 : 0) | (x.body.visible ? 128 : 0) | (x.ground ? 256 : 0) | (x.sprint ? 512 : 0) | (x.shieldT > 0 ? 1024 : 0) | (x.cloakT > 0 ? 2048 : 0) | (x.furyT > 0 ? 4096 : 0) | (x.buffT > 0 ? 8192 : 0),
    r2(x.pos.x), r2(x.pos.y), r2(x.pos.z), +x.yaw.toFixed(3), +x.pitch.toFixed(3), ANIMS.indexOf(x.anim || ''), WIDS.indexOf(x.cur), r2(x.vel.x), r2(x.vel.y), x.markT > 0 && enemies(p, x) && x.markBy === (TM() ? 'T' + p.team : p.i) ? 1 : x.loudT > 0 ? 2 : 0]);
  const z = []; ZOMB.forEach((q, k) => { if (q.alive || q.dying > 0) z.push([k, r2(q.pos.x), r2(q.pos.y), r2(q.pos.z), +q.yaw.toFixed(2), q.type, q.alive ? 1 : 0, r2(q.dying), +q.bob.toFixed(2), q.climb ? 1 : 0, q.atk > .7 ? 1 : 0, q.scale]); });
  let pk = ''; for (let k = 0; k < BASEPICK; k++) pk += PICK[k].active ? '1' : '0';
  const dr = []; for (let k = BASEPICK; k < PICK.length; k++) if (PICK[k].active) dr.push([PICK[k].type, r2(PICK[k].x), r2(PICK[k].y), r2(PICK[k].z)]);
  const bc = BARRELS.map(b => b.alive ? 1 : 0).join('') + '|' + CRATES.map(c => c.alive ? (c.open ? 2 : 1) : 0).join('');
  const th = THR.filter(g => g.on).map(g => [THK.indexOf(g.kind), r2(g.pos.x), r2(g.pos.y), r2(g.pos.z)]);
  const fi = FIRES.filter(f => f.t > 0).map(f => [r2(f.pos.x), r2(f.pos.y), r2(f.pos.z), r2(f.t)]);
  const sm = SMOKES.filter(s => s.t > 0).map(s => [r2(s.pos.x), r2(s.pos.y), r2(s.pos.z), r2(s.t)]);
  const mi = MINES.filter(m => m.on).map(m => [r2(m.pos.x), r2(m.pos.y), r2(m.pos.z), m.arm > 0 ? 0 : 1]);
  const W = p.st[p.cur] || WEAP.rifle, w = p.w[p.cur] || { mag: 0, res: 0 };
  const me = { hp: Math.max(0, Math.round(p.hp)), ar: Math.round(p.ar), cur: p.cur, mag: w.mag, res: w.res, rl: r2(p.rl), med: p.med, et: p.expT, en: p.expN, tt: p.tacT, tn: p.tacN, he: r2(p.healT),
    al: p.alive ? 1 : 0, rt: r2(p.rt), k: p.kills, d: p.deaths, zk: p.zk, ads: r2(p.ads), sp: p.sprint ? 1 : 0, cr: p.crouch ? 1 : 0, zp: p.zip ? 1 : 0, ld: p.onLadder ? 1 : 0, sl: p.slideT > 0 ? 1 : 0,
    q: p.lastQ, dk: p.droneReady ? 1 : 0, bl: r2(p.blind), tm: p.team, kit: p.nextKit >= 0 ? p.nextKit : p.kitI, hi: p.hint || '', eh: r2(p.eyeH), inv: r2(p.inv),
    sl2: p.slots.map(s => s ? [s, (p.w[s] && p.w[s].parts) || {}] : null), won: p.won ? 1 : 0, rec: 0, tp: p.tpN | 0, ab: [Math.round((p.ab ? p.ab.q : 0) * 10) / 10, Math.round((p.ab ? p.ab.e : 0) * 10) / 10, Math.floor(p.ult || 0), p.jamT > 0 ? 1 : 0], spk: r2(p.spK || 1), ds: p.dashT > 0 ? 1 : 0 };
  const ev = EVQ.slice(), pev = p.pev || []; p.pev = [];
  const ho = HORSES.map(h => [r2(h.pos.x), r2(h.pos.y), r2(h.pos.z), +h.yaw.toFixed(2), h.rider ? h.rider.i : -1, +h.sp.toFixed(1)]);
  return { t: 'w', n: ++snapN, hT: Math.round(performance.now()), mp: MAPID, ho, nc: npcOn() ? npcSnap() : 0, st: state, mode, tm: Math.ceil(matchT), cd: r2(countT), wave, zl: toSpawn + zAlive(), it: r2(interT), tk: teamK, ts: teamS, ob: objSnap(), dn: droneSnap(), mx: mxSnap(), dg: DOGS.length ? dogSnap() : 0, op: opsSnap(), me, a, z, pk, dr, bc, th, fi, sm, mi, fl: flareT > 0 ? [r2(flareB.position.x), r2(flareB.position.y), r2(flareB.position.z)] : 0, ev, pev };
}
let snapT = 0, rosterT = 0, pingT = 0;
function hostNet(dt, now) {
  snapT -= dt; rosterT -= dt; pingT -= dt;
  if (pingT <= 0) { pingT = 1; H.forEach(p => { if (p.remote && p.conn) send(p, { t: 'p', ts: now }); }); }
  if (rosterT <= 0) { rosterT = 2; sendRoster(); }
  // queda: 6 s sem nada
  H.forEach(p => { if (p.remote && p.conn && now - p.last > 6000) { p.connected = false; try { p.conn.close(); } catch (_) { } p.conn = null; if (ROLE === 'tv') tvConn(p, false); else onConnChange(p, false); sendRoster(); } });
  if (snapT > 0) return;
  snapT = state === 'play' || state === 'countdown' ? (relayConns.size ? 1 / 12 : 1 / 20) : .25;
  H.forEach(p => { if (p.remote && p.conn && p.conn.open && (ROLE === 'tv' || p.i !== ME)) send(p, snapFor(p)); });
  EVQ.length = 0;
}

/* ---------- convidado ---------- */
let clientUID = store('as-uid'); if (!clientUID) { clientUID = Math.random().toString(36).slice(2); store('as-uid', clientUID); }
let joinFails = 0;
let joinT = 0;
function clientJoin(code) {
  ROLE = 'client'; room = code.toUpperCase();
  if (!loadTurn.done) { loadTurn().then(() => { loadTurn.done = 1; clientJoin(code); }); return; }
  clearTimeout(joinT);
  if (typeof Peer === 'undefined') { relayJoin(() => { }); return; }
  const tries = () => joinFails >= 24 ? false : true;
  const again = (ms, msg) => { joinFails++; if (!tries()) { $('joinMsg').textContent = `Sala ${room} não encontrada. Confira o código e se o anfitrião está com o jogo aberto na tela.`; return; } $('joinMsg').textContent = msg + ` (tentativa ${joinFails})`; joinT = setTimeout(() => clientJoin(room), ms); };
  if (!peer || peer.destroyed || peer.disconnected) {
    if (peer) try { peer.destroy(); } catch (_) { }
    const pr = peer = new Peer(Object.assign({ debug: 1, config: ICE, pingInterval: 4000 }, window.AS_PEER || {}));
    pr.on('open', () => { if (pr === peer) clientConnect(again); });
    pr.on('error', e => {
      if (pr !== peer) return;
      // sala não está no servidor de pareamento: tenta pela retransmissão
      try { pr.destroy(); } catch (_) { }
      relayJoin(again);
    });
    pr.on('disconnected', () => { try { if (pr === peer && !pr.destroyed) pr.reconnect(); } catch (_) { } });
  } else clientConnect(again);
  showWarn(''); if (!joinFails) $('joinMsg').textContent = 'Procurando a sala ' + room + '…';
}
function clientConnect(again) {
  const c = peer.connect(OPREFIX + room, { metadata: { v: 4, uid: clientUID, prof: AS.loadProfile() }, serialization: 'json', reliable: false });
  let ice = '';
  const msg = t => { $('joinMsg').textContent = t; };
  // acompanha a ligação direta entre os aparelhos
  const watch = setInterval(() => {
    const pc = c.peerConnection; if (!pc) return;
    if (pc.iceConnectionState !== ice) {
      ice = pc.iceConnectionState;
      if (ice === 'checking') msg(`Sala ${room} encontrada. Ligando os aparelhos…`);
      if (ice === 'failed') { clearInterval(watch); clearTimeout(to); try { c.close(); } catch (_) { } joinFails += 3;
        relayJoin(again); }
    }
  }, 300);
  const to = setTimeout(() => { clearInterval(watch); if (hostConn !== c) { try { c.close(); } catch (_) { } relayJoin(again); } }, 12000);
  c.on('open', () => { hostConn = c; clearTimeout(to); clearInterval(watch); joinFails = 0; showWarn(''); });
  c.on('data', d => NETLAG ? setTimeout(() => clientData(d), NETLAG / 2) : clientData(d));
  c.on('close', () => { clearInterval(watch); if (hostConn === c) { hostConn = null; showWarn('Conexão com o anfitrião caiu. Reconectando…'); joinFails = 0; joinT = setTimeout(() => clientJoin(room), 1500); } });
  c.on('error', () => { });
}
let ROSTER = [];
function clientData(d) {
  if (!d) return;
  lastSnapT = performance.now();
  if (d.t === 'p') { send(hostConn, { t: 'P', ts: d.ts }); return; }
  if (d.t === 'hi') { ME = d.slot; room = d.room; H[ME].connected = true; H[ME].remote = false; H[ME].prof = AS.loadProfile(); showRoom(); return; }
  if (d.t === 'cheia') { $('joinMsg').textContent = 'A sala está cheia (6 jogadores).'; return; }
  if (d.t === 'ro') { ROSTER = d.list; mode = d.mode; Object.assign(SET, d.set); mapaRefaz(SET.map); applyRoster(); onRoster(d.list); return; }
  if (d.t === 'w') { if (lastSnap && d.n <= lastSnap.n && lastSnap.n - d.n < 5000) { (d.ev || []).forEach(e => runEvent(e, false)); (d.pev || []).forEach(e => runEvent(e, true)); return; } applySnap(d); lastSnap = d; }
}
function applyRoster() {
  const seen = new Set();
  ROSTER.forEach(r => {
    if (r.i >= MAXH) ensureBots(r.i - MAXH + 1);
    const a = AG.find(x => x.i === r.i); if (!a) return; seen.add(a);
    a.name = r.n; a.team = r.tm; a.color = r.col; a.ready = !!r.r; a.kills = r.k; a.deaths = r.d; a.zk = r.z;
    if (!a.prof) a.prof = AS.defProfile();
    setChar(a, r.c); if (a.char) a.char.setColor(agColor(a)); a.mk.material.color.set(agColor(a));
  });
  AG.forEach(a => { if (!seen.has(a) && a.i !== ME) { a.active = false; a.body.visible = false; } });
}
const target = new Map();
/* ---- relógio da rede e buffer de interpolação (convidado) ----
   Cada foto do anfitrião leva a hora dele (hT). O convidado mostra os outros jogadores um pouco no passado
   (atraso = folga medida da rede) e interpola entre duas fotos: movimento liso mesmo com 4G e pacotes atrasados. */
const NCLK = { off: null, jit: 40, last: 0 };
function netClock(hT) {
  if (!hT) return;
  const now = performance.now(), d = now - hT;
  if (NCLK.off == null || d < NCLK.off) NCLK.off = d;                 // menor atraso visto = relógio alinhado
  else NCLK.off += (d - NCLK.off) * 0.0015;                           // acompanha deriva lenta
  const e = d - NCLK.off;                                             // atraso extra deste pacote
  NCLK.jit = e > NCLK.jit ? NCLK.jit + (e - NCLK.jit) * 0.25 : NCLK.jit * 0.997;
  NCLK.gap = NCLK.last ? NCLK.gap ? NCLK.gap * 0.9 + (hT - NCLK.last) * 0.1 : hT - NCLK.last : 50; NCLK.last = hT;
}
const netDelay = () => Math.max(70, Math.min(350, (NCLK.gap || 50) * 1.4 + NCLK.jit));
function interpRemote(a, nowT) {
  const B = a.nb, rt = nowT - NCLK.off - netDelay();
  let A = null, C = null;
  for (let i = B.length - 1; i >= 0; i--) { if (B[i].t <= rt) { A = B[i]; C = B[i + 1] || null; break; } }
  let x, y, z, yaw, pitch;
  if (!A) { const f = B[0]; x = f.x; y = f.y; z = f.z; yaw = f.yaw; pitch = f.pitch; }
  else if (C) {
    const u = (rt - A.t) / Math.max(1, C.t - A.t); let dy = C.yaw - A.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2;
    x = A.x + (C.x - A.x) * u; y = A.y + (C.y - A.y) * u; z = A.z + (C.z - A.z) * u; yaw = A.yaw + dy * u; pitch = A.pitch + (C.pitch - A.pitch) * u;
  } else {                                                            // passou da última foto: projeta um pouco
    const ag = a.alive ? Math.min(.12, (rt - A.t) / 1000) : 0;
    x = A.x + (A.vx || 0) * ag; y = A.y; z = A.z + (A.vz || 0) * ag; yaw = A.yaw; pitch = A.pitch;
  }
  if (a.pos.distanceToSquared(tmpV.set(x, y, z)) > 25) a.pos.set(x, y, z); // renasceu / teleporte
  else a.pos.lerp(tmpV, .6);
  let dy = yaw - a.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; a.yaw += dy * .6; a.pitch += (pitch - a.pitch) * .6;
}
function applySnap(S) {
  if (S.mp && S.mp !== MAPID) loadMap(S.mp);
  if (S.ho) { AG.forEach(a => a.mount = null); S.ho.forEach((r, k) => { const h = HORSES[k]; if (!h) return; h.tx = r[0]; h.ty = r[1]; h.tz = r[2]; h.tyaw = r[3]; h.sp = r[5]; h.rider = r[4] >= 0 ? AG[r[4]] || null : null; if (h.rider) h.rider.mount = h; }); }
  netClock(S.hT);
  const prevState = state;
  state = S.st; mode = S.mode; matchT = S.tm; countT = S.cd; wave = S.wave; teamK = S.tk; objApply(S.ob, S.ts); droneApply(S.dn); mxApply(S.mx); dogApply(S.dg); interT = S.it; zLeft = S.zl;
  if (prevState !== state) onStateChange(prevState, state);
  const me = H[ME], M = S.me;
  const seen = new Set();
  S.a.forEach(r => {
    const [i, fl, x, y, z, yaw, pitch, an, wi, vx, vz, mk] = r;
    if (i >= MAXH) ensureBots(i - MAXH + 1);
    const a = AG.find(q => q.i === i); if (!a) return; seen.add(a);
    if (!a.active) { a.active = true; a.pos.set(x, y, z); }
    const wasAlive = a.alive; a.alive = !!(fl & 2);
    a.crouch = !!(fl & 4); a.zip = fl & 16 ? {} : null; a.healT = fl & 32 ? 1 : 0; a.ads = fl & 64 ? 1 : 0; a.body.visible = !!(fl & 128); a.ground = !!(fl & 256); a.sprint = !!(fl & 512); a.shieldT = fl & 1024 ? 1 : 0; a.cloakT = fl & 2048 ? 1 : 0; a.furyT = fl & 4096 ? 1 : 0; a.buffT = fl & 8192 ? 1 : 0;
    a.vel.set(vx, vz); a.anim = ANIMS[an] || ''; a.markT = mk === 1 ? 1 : 0; a.loudT = mk === 2 ? 1 : 0;
    if (wi >= 0 && a.cur !== WIDS[wi]) { a.cur = WIDS[wi]; if (!a.st[a.cur]) a.st[a.cur] = AS.stats(a.cur, {}); }
    if (a.i === ME) { PRED.ack = M && M.q || 0; PRED.newSnap = true; if (state === 'countdown' || !a.alive || wasAlive !== a.alive) { HIST.length = 0; a.pos.set(x, y, z); if (state === 'countdown' || (a.alive && !wasAlive)) { LOCAL.yaw = a.yaw = yaw; LOCAL.pitch = a.pitch = 0; } } target.set(a, { x, y, z }); return; }
    target.set(a, { x, y, z, yaw, pitch, vx, vz, t: performance.now() });
    if (a.i !== ME && S.hT) { const B = a.nb || (a.nb = []); if (!B.length || S.hT > B[B.length - 1].t) { B.push({ t: S.hT, x, y, z, yaw, pitch, vx, vz }); if (B.length > 24) B.shift(); } }
    if (wasAlive && !a.alive && a.char) { a.char.curName = ''; a.char.play(Math.random() < .5 ? 'morrer_1' : 'morrer_2', .1); }
  });
  AG.forEach(a => { if (!seen.has(a) && a.active) { a.active = false; a.body.visible = false; } });
  // eu
  if (M) {
    me.hp = M.hp; me.ar = M.ar; me.med = M.med; me.expT = M.et; me.expN = M.en; me.tacT = M.tt; me.tacN = M.tn; me.healT = M.he; me.rl = M.rl;
    const was = me.alive; me.alive = !!M.al; me.rt = M.rt; me.kills = M.k; me.deaths = M.d; me.zk = M.zk; me.sprint = !!M.sp; me.crouch = !!M.cr; me.zip = M.zp ? {} : null; me.onLadder = !!M.ld; me.slideT = M.sl ? 1 : 0;
    me.blind = Math.max(me.blind, M.bl); me.droneReady = !!M.dk; me.team = M.tm; me.kitI = M.kit; me.hint = M.hi; me.eyeH = M.eh; me.inv = M.inv; me.won = !!M.won; me.adsServer = M.ads;
    if (M.tp !== undefined && M.tp !== me.tpN) { if (me.tpN !== undefined) me.tpSnap = true; me.tpN = M.tp; }
    if (M.ab) { (me.ab || (me.ab = {})).q = M.ab[0]; me.ab.e = M.ab[1]; me.ult = M.ab[2]; me.jamT = M.ab[3] ? 1 : 0; me.spK = M.spk || 1; me.dashing = !!M.ds; }
    (M.sl2 || []).forEach((s, k) => { if (!s) return; const [wid, parts] = s; const key = wid + JSON.stringify(parts); if (me.slotKey && me.slotKey[k] === key) return; (me.slotKey || (me.slotKey = []))[k] = key; me.st[wid] = AS.stats(wid, parts); me.w[wid] = { mag: 0, res: 0, parts }; me.slots[k] = wid; });
    if (me.cur !== M.cur || !me.vm[M.cur]) { me.cur = M.cur; if (!me.st[me.cur]) me.st[me.cur] = AS.stats(me.cur, {}); setWeapon(me, me.cur); }
    if (me.w[me.cur]) { me.w[me.cur].mag = M.mag; me.w[me.cur].res = M.res; }
  }
  npcApply(S.nc); opsApply(S.op);
  // zumbis
  const zs = new Set();
  S.z.forEach(r => { const [k, x, y, z, yaw, type, al, dy, bob, climb, atk, sc] = r; const q = ZOMB[k]; if (!q) return; zs.add(q);
    q.tx = x; q.ty = y; q.tz = z; q.yaw = yaw; q.type = type; q.alive = !!al; q.dying = dy; q.bob = bob; q.climb = !!climb; q.atkV = atk; q.scale = sc;
    if (!q.g.visible) { q.pos.set(x, y, z); q.g.visible = true; q.g.scale.setScalar(sc); q.g.rotation.set(0, 0, 0); } });
  ZOMB.forEach(q => { if (!zs.has(q) && q.g.visible) { q.g.visible = false; q.alive = false; q.dying = 0; } });
  // itens, barris, caixotes
  for (let k = 0; k < BASEPICK && k < S.pk.length; k++) { const on = S.pk[k] === '1', K = PICK[k]; if (K.active !== on) { K.active = on; K.mesh.visible = K.ring.visible = on; } }
  CLDROPS.forEach(d => d.used = false);
  S.dr.forEach(([type, x, y, z]) => { let d = CLDROPS.find(q => !q.used && q.type === type); if (!d) { addPick(type, x, z, y); d = PICK.pop(); CLDROPS.push(d); } d.used = true; d.x = x; d.z = z; d.y = y; d.active = true; d.mesh.visible = d.ring.visible = true; pickPut(d); });
  CLDROPS.forEach(d => { if (!d.used) { d.active = false; d.mesh.visible = d.ring.visible = false; } });
  const [bs, cs] = S.bc.split('|');
  BARRELS.forEach((b, k) => { const on = bs[k] === '1'; if (b.alive !== on) { b.alive = on; b.m.visible = on; b.o.off = !on; } });
  CRATES.forEach((c, k) => { const on = cs[k] !== '0', op = cs[k] === '2'; if (c.alive !== on || !!c.open !== op) { c.alive = on; c.open = op; if (c.kind) brkShow(c); else { c.m.visible = on; c.o.off = !on; } } });
  // arremessados e efeitos persistentes
  THR.forEach((g, k) => { const r = S.th[k]; if (!r) { g.on = false; g.m.visible = false; return; } thrModel(g, THK[r[0]]); g.on = true; g.m.visible = true; g.pos.set(r[1], r[2], r[3]); });
  FIRES.forEach((f, k) => { const r = S.fi[k]; if (!r) { if (f.t > 0) { f.t = 0; f.g.visible = false; f.light.intensity = 0; } return; } f.pos.set(r[0], r[1], r[2]); f.g.position.copy(f.pos); f.t = r[3]; f.g.visible = true; });
  SMOKES.forEach((s, k) => { const r = S.sm[k]; if (!r) { if (s.t > 0) { s.t = 0; s.g.visible = false; } return; } s.pos.set(r[0], r[1], r[2]); s.g.position.copy(s.pos); s.t = r[3]; s.g.visible = true; });
  while (MINES.length < S.mi.length) { const g = grenModel('mine'); scene.add(g); MINES.push({ g, pos: new THREE.Vector3(), on: false, arm: 0 }); }
  MINES.forEach((m, k) => { const r = S.mi[k]; m.on = !!r; m.g.visible = !!r; if (r) { m.pos.set(r[0], r[1], r[2]); m.g.position.copy(m.pos); m.arm = r[3] ? 0 : 1; } });
  if (S.fl) { flareB.visible = true; flareB.position.set(S.fl[0], S.fl[1], S.fl[2]); flareL.position.copy(flareB.position); flareT = 1; } else { flareB.visible = false; flareT = 0; }
  // eventos
  S.ev.forEach(e => runEvent(e, false));
  S.pev.forEach(e => runEvent(e, true));
}
const CLDROPS = [];
let zLeft = 0;
function runEvent(e, mine) {
  const me = H[ME];
  switch (e[0]) {
    case 'tr': tracer(new THREE.Vector3(e[1], e[2], e[3]), new THREE.Vector3(e[4], e[5], e[6]), e[7]); break;
    case 'sp': spark(new THREE.Vector3(e[1], e[2], e[3]), e[4]); break;
    case 'db': debris(new THREE.Vector3(e[1], e[2], e[3]), e[4], e[5], e[6], e[7]); break;
    case 'bo': boomFx(new THREE.Vector3(e[1], e[2], e[3]), e[4]); break;
    case 'sf': { if (e[6] === ME && /^shot|reload|knife|pick|heal|zip|pin|boing|armor/.test(e[1]) && e[6] >= 0) { sfx(e[1], e[5], sfxAmb(e[1], e[2], e[3], e[4])); break; } const d = me.active ? me.pos.distanceTo(tmpV.set(e[2], e[3], e[4])) : 20; sfx(e[1], e[5] * clamp(1.15 - d / 45, .08, 1), sfxAmb(e[1], e[2], e[3], e[4])); break; }
    case 'fd': feed(e[1]); break;
    case 'an': { const a = AG.find(q => q.i === e[1]); if (a && a.char && a.i !== ME) a.char.once(e[2], .08, e[3]); break; }
    case 'mf': { const a = AG.find(q => q.i === e[1]); if (a) { a.flashT = .06; a.tiroN = (a.tiroN || 0) + 1; if (a.i === ME) { me.kickBack = .06; me.flashT = .05; } } break; }
    case 'fb': flashLight.position.set(e[1], e[2], e[3]); flashLight.intensity = 6; break;
    case 'rg': ringShow(e[1], e[2], e[3], e[4], e[5], e[6]); break;
    // só meus
    case 'nt': note(me, e[1], !!e[2]); break;
    case 'ht': me.hitT = .18; me.headHit = !!e[1]; sfx(e[1] ? 'head' : 'hit'); break;
    case 'hu': me.dmgA = e[1]; me.hurtT = .6; sfx('hurt'); break;
    case 'dn': dmgNum(me, e[1], !!e[2]); break;
    case 'vb': vib(me, e[1]); break;
    case 'kk': LOCAL.rec = Math.min(.2, LOCAL.rec + e[1]); break;
    case 'fim': addStats(e[1]); break;
    case 'sh': me.shake = Math.min(.6, Math.max(me.shake, e[1])); break;
  }
}


/* ================= controles locais: teclado e mouse (PC) ou toque (celular) ================= */
const LOCAL = Object.assign({ mx: 0, my: 0, f: false, sp: false, ah: false, yaw: 0, pitch: 0, rec: 0, ctr: { j: 0, r: 0, s: 0, c: 0, a: 0, g: 0, h: 0, t: 0, m: 0, q: 0, e: 0, x: 0 },
  sens: 1, msens: 1, adsS: .7, aa: .6, af: false, inv: false, vibOn: true, adsHold: false, corporal: false, borrao: true, seq: 0 }, (() => { try { return JSON.parse(store('as-ctl')) || {}; } catch (e) { return {}; } })());
LOCAL.ctr = { j: 0, r: 0, s: 0, c: 0, a: 0, g: 0, h: 0, t: 0, m: 0, q: 0, e: 0, x: 0 }; LOCAL.f = false; LOCAL.mx = LOCAL.my = 0;
function saveCtl() { const { sens, msens, adsS, aa, af, inv, vibOn, adsHold, corporal, borrao } = LOCAL; store('as-ctl', JSON.stringify({ sens, msens, adsS, aa, af, inv, vibOn, adsHold, corporal, borrao })); }
const TOUCH = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
let looking = false;
const inGame = () => (ROLE === 'host' || ROLE === 'client' || (ROLE === 'tv' && testMode)) && (state === 'play' || state === 'countdown') && !$('pause').classList.contains('on');
function look(dx, dy) { const me = H[ME]; const z = (me && me.ads > .5 ? LOCAL.adsS * ((me.st[me.cur] || {}).zoom < 25 ? .5 : 1) : 1) * localAimFriction(); LOCAL.yaw -= dx * z; LOCAL.pitch = clamp(LOCAL.pitch - dy * z * (LOCAL.inv ? -1 : 1), -1.45, 1.45); }

/* --- teclado e mouse --- */
const KEYS = {};
const KMAP = { KeyV: 'm', Space: 'j', KeyR: 'r', KeyQ: 'q', KeyE: 'e', KeyX: 'x', Digit1: 's1', Digit2: 's2', Digit3: 's', KeyC: 'c', ControlLeft: 'c', KeyG: 'g', KeyF: 't', KeyH: 'h', Digit4: 'h', KeyZ: 'a' };
addEventListener('keydown', e => {
  if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  if (KEYS[e.code]) return; KEYS[e.code] = true;
  if (e.code === 'Escape' && inGame()) { openPause(); return; }
  if (e.code === 'Tab') { e.preventDefault(); $('board').classList.add('on'); }
  const m = KMAP[e.code];
  if (m && inGame()) {
    if (m === 's1' || m === 's2') { const me = H[ME]; const want = me.slots[m === 's1' ? 0 : 1]; if (want && want !== me.cur) LOCAL.ctr.s++; }
    else LOCAL.ctr[m]++;
    if (e.code === 'Space') e.preventDefault();
  }
});
function cmds(v) { const el = $('cmds'); if (!el || el.dataset.stub) return; el.classList.toggle('on', v); }
document.querySelectorAll('.cmdBtn').forEach(b => b.onclick = () => cmds(true));
if ($('cmdsOk')) $('cmdsOk').onclick = () => cmds(false);
if (TOUCH) document.body.classList.add('touchdev');
addEventListener('keydown', e => { if (e.code === 'F1') { e.preventDefault(); const el = $('cmds'); if (el) cmds(!el.classList.contains('on')); } else if (e.code === 'Escape' && $('cmds') && $('cmds').classList.contains('on')) { cmds(false); e.stopImmediatePropagation(); } }, true);
addEventListener('keyup', e => { KEYS[e.code] = false; if (e.code === 'Tab') $('board').classList.remove('on'); });
addEventListener('blur', () => { for (const k in KEYS) KEYS[k] = false; LOCAL.f = false; });
function keyMove() {
  if (TOUCH && !KEYS.KeyW && !KEYS.KeyA && !KEYS.KeyS && !KEYS.KeyD) return;
  LOCAL.mx = (KEYS.KeyD ? 1 : 0) - (KEYS.KeyA ? 1 : 0); LOCAL.my = (KEYS.KeyW ? 1 : 0) - (KEYS.KeyS ? 1 : 0);
  LOCAL.sp = !!KEYS.ShiftLeft;
  if (ROLE === 'tv') LOCAL.f = !!KEYS.KeyJ;
  // setas também miram (sem mouse)
  const k = .035 * LOCAL.msens; look(((KEYS.ArrowRight ? 1 : 0) - (KEYS.ArrowLeft ? 1 : 0)) * k, ((KEYS.ArrowDown ? 1 : 0) - (KEYS.ArrowUp ? 1 : 0)) * k * .8);
}
const cv = renderer.domElement;
cv.addEventListener('mousedown', e => {
  if (TOUCH || !inGame()) return;
  if (document.pointerLockElement !== cv) { try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (_) { } return; }
  if (e.button === 0) LOCAL.f = true;
  if (e.button === 2) { if (LOCAL.adsHold) LOCAL.ah = true; else LOCAL.ctr.a++; }
});
addEventListener('mouseup', e => { if (e.button === 0) LOCAL.f = false; if (e.button === 2) LOCAL.ah = false; });
addEventListener('contextmenu', e => { if (inGame()) e.preventDefault(); });
let mAvg = 8;
addEventListener('mousemove', e => {
  if (document.pointerLockElement !== cv || !inGame()) return;
  const mx = e.movementX || 0, my = e.movementY || 0, mg = Math.hypot(mx, my);
  if (mg > 160 && mg > mAvg * 12) return;                    // salto falso: ignora
  mAvg += (Math.min(mg, 200) - mAvg) * .2;
  look(mx * .0022 * LOCAL.msens, my * .0022 * LOCAL.msens);
});
document.addEventListener('visibilitychange', () => { for (const k in KEYS) KEYS[k] = false; LOCAL.f = false; LOCAL.ah = false; });
addEventListener('wheel', e => { if (inGame() && document.pointerLockElement === cv) LOCAL.ctr.s++; }, { passive: true });
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement !== cv) { LOCAL.f = false; for (const k in KEYS) if (/^Arrow/.test(k)) KEYS[k] = false; const me = H[ME]; if (me && me.active && !me.alive) return;      // morreu: o mouse foi solto para escolher o kit, não é pausa
  if (inGame() && !TOUCH) openPause(); } });

/* --- toque (celular) --- */
const TBTN = [ // id, rótulo, x, y (fração), tamanho px, papel
  ['fire', 'ATIRAR', .885, .72, 100, 'f'], ['ads', 'MIRA', .885, .4, 60, 'a'], ['jump', 'PULAR', .74, .88, 62, 'j'],
  ['crouch', 'AGACHAR', .63, .9, 56, 'c'], ['reload', 'RECAR.', .74, .62, 52, 'r'], ['exp', 'EXPLOS.', .76, .36, 54, 'g'],
  ['tac', 'COMPL.', .66, .52, 50, 't'], ['heal', 'CURAR', .6, .72, 50, 'h'], ['swap', 'TROCA', .955, .2, 48, 's'], ['mount', 'MONTAR', .955, .42, 50, 'm'], ['ab1', '①', .5, .88, 52, 'q'], ['ab2', '②', .5, .68, 52, 'e'], ['ult', '★', .83, .2, 56, 'x'], ['fire2', 'ATIRAR', .1, .4, 80, 'f']
];
let TL = (() => { try { return JSON.parse(store('as-tlay')) || null; } catch (e) { return null; } })() || { mirror: false, op: .8, fire2: false, b: {} };
TBTN.forEach(([id, , x, y, s]) => { if (!TL.b[id]) TL.b[id] = { x, y, s }; });
const touches = new Map();
function buildTouch() {
  const host = $('touch'); if (!TOUCH) { host.style.display = 'none'; return; }
  host.innerHTML = '<div id="stick"><div id="knob"></div></div>' + TBTN.filter(([id]) => id !== 'fire2' || TL.fire2).map(([id, lab]) => `<div class="tb" data-id="${id}">${lab}</div>`).join('');
  host.style.setProperty('--op', TL.op);
  host.querySelectorAll('.tb').forEach(el => { const b = TL.b[el.dataset.id]; el.style.left = (TL.mirror ? 1 - b.x : b.x) * innerWidth + 'px'; el.style.top = b.y * innerHeight + 'px'; el.style.width = el.style.height = b.s + 'px'; if (b.op !== undefined) el.style.opacity = b.op; el.classList.toggle('hid', !!b.hide); });
}
addEventListener('resize', buildTouch);
function tbAt(x, y) {
  let best = null, bd = 1e9;
  $('touch').querySelectorAll('.tb:not(.hid):not(.off)').forEach(el => { const b = TL.b[el.dataset.id], cx = (TL.mirror ? 1 - b.x : b.x) * innerWidth, cy = b.y * innerHeight, d = Math.hypot(x - cx, y - cy); if (d < b.s * .62 && d < bd) { bd = d; best = el; } });
  return best;
}
const ROLEOF = Object.fromEntries(TBTN.map(b => [b[0], b[5]]));
const inMoveZone = x => TL.mirror ? x > innerWidth * .56 : x < innerWidth * .44;
function tStart(e) {
  if (editing) return;
  if (!inGame() || (e.target.closest && e.target.closest('button,.ov,#pause'))) return;
  e.preventDefault();
  for (const ch of e.changedTouches) {
    const x = ch.clientX, y = ch.clientY, el = tbAt(x, y);
    const t = { role: 'look', x, y, ox: x, oy: y, el: null };
    if (el) {
      t.el = el; t.role = ROLEOF[el.dataset.id]; el.classList.add('on');
      if (t.role === 'f') LOCAL.f = true;
      else if (t.role === 'a') { if (LOCAL.adsHold) LOCAL.ah = true; else LOCAL.ctr.a++; }
      else LOCAL.ctr[t.role]++;
      vib(H[ME], 10);
    } else if (inMoveZone(x)) {
      t.role = 'move'; const st = $('stick'); st.style.display = 'block'; st.style.left = x + 'px'; st.style.top = y + 'px'; $('knob').style.transform = ''; st.classList.remove('run');
    }
    touches.set(ch.identifier, t);
  }
}
function tMove(e) {
  if (!touches.size) return;
  e.preventDefault();
  for (const ch of e.changedTouches) {
    const t = touches.get(ch.identifier); if (!t) continue;
    const x = ch.clientX, y = ch.clientY, dx = x - t.x, dy = y - t.y; t.x = x; t.y = y;
    if (t.role === 'move') {
      const R = 60, vx = x - t.ox, vy = y - t.oy, l = Math.hypot(vx, vy), k = l > R ? R / l : 1;
      $('knob').style.transform = `translate(${vx * k}px,${vy * k}px)`;
      const run = l > R * 1.35 && vy < 0 && Math.abs(vx) < -vy * .8; $('stick').classList.toggle('run', run); LOCAL.sp = run;
      const m = l / R, dead = .12;
      if (m < dead) LOCAL.mx = LOCAL.my = 0; else { const s = Math.min(1, (m - dead) / (1 - dead)) / l; LOCAL.mx = vx * s; LOCAL.my = -vy * s; }
    } else if (t.role === 'look' || t.role === 'f') {
      const sp = Math.hypot(dx, dy), accel = 1 + Math.min(2, sp / 22) * .4;
      look(dx * .0042 * LOCAL.sens * accel, dy * .0042 * LOCAL.sens * accel);
    }
  }
}
function tEnd(e) {
  for (const ch of e.changedTouches) {
    const t = touches.get(ch.identifier); if (!t) continue; touches.delete(ch.identifier);
    if (t.role === 'move') { LOCAL.mx = LOCAL.my = 0; LOCAL.sp = false; $('stick').style.display = 'none'; }
    if (t.role === 'a' && LOCAL.adsHold) LOCAL.ah = false;
    if (t.el) t.el.classList.remove('on');
  }
  LOCAL.f = [...touches.values()].some(t => t.role === 'f');
}
document.addEventListener('touchstart', tStart, { passive: false });
document.addEventListener('touchmove', tMove, { passive: false });
document.addEventListener('touchend', tEnd, { passive: false });
document.addEventListener('touchcancel', tEnd, { passive: false });

/* --- aplica a entrada local no meu agente (anfitrião) ou envia ao anfitrião (convidado) --- */
let sendT = 0;
function localInput(dt) {
  keyMove();
  const me = H[ME]; if (!me) return;
  LOCAL.rec *= Math.exp(-dt * (LOCAL.f ? 3 : 9));
  if (TOUCH && inGame()) localSnap(dt);
  if (!inGame()) { LOCAL.f = false; }
  if (ROLE === 'host' || (ROLE === 'tv' && testMode)) {
    me.inp.mx = LOCAL.mx; me.inp.my = LOCAL.my; me.inp.f = LOCAL.f; me.inp.sp = LOCAL.sp; me.inp.ah = LOCAL.ah;
    me.ctr = Object.assign({}, LOCAL.ctr);
    me.opt.af = !!LOCAL.af;
    if (me.alive && state === 'play') { me.yaw = LOCAL.yaw; me.pitch = LOCAL.pitch; } else { LOCAL.yaw = me.yaw; LOCAL.pitch = me.pitch; }
  } else if (ROLE === 'client' && hostConn && hostConn.open) {
    if (me.alive) { me.yaw = LOCAL.yaw; me.pitch = LOCAL.pitch; }
    sendT -= dt; if (sendT > 0) return; sendT = relayMode ? 1 / 20 : 1 / 40;
    if (LOCAL.af && me.alive && state === 'play') { LOCAL.afT = (LOCAL.afT || 0) - 1; if (LOCAL.afT <= 0) { LOCAL.afT = 1; me.afOn = afHit(me); } } else me.afOn = false;
    const fl = (LOCAL.f ? 1 : 0) | (LOCAL.sp ? 2 : 0) | (LOCAL.ah ? 4 : 0) | (LOCAL.af ? 8 : 0) | (me.afOn ? 16 : 0), C = LOCAL.ctr;
    send(hostConn, [++LOCAL.seq, +LOCAL.mx.toFixed(3), +LOCAL.my.toFixed(3), fl, +LOCAL.yaw.toFixed(4), +LOCAL.pitch.toFixed(4), C.j, C.r, C.s, C.c, C.a, C.g, C.h, C.t, C.m, NCLK.off != null ? Math.round(netDelay()) : 0, C.q, C.e, C.x]);
  }
}


/* ================= câmera local ================= */
let camT = 0;
const menuCam = new THREE.PerspectiveCamera(55, 2, .1, 200);
function syncLocalCam(p, t, dt) {
  const W = p.st[p.cur] || WEAP.rifle, cam = p.cam;
  if (ROLE === 'client') { p.ads += ((p.adsServer || 0) - p.ads) * Math.min(1, dt * 14); }
  const rec = ROLE === 'client' ? LOCAL.rec : p.rec;
  const bob = p.alive && p.ground ? Math.sin(p.bob) * (p.sprint ? .06 : .035) : 0;
  p.shake = Math.max(0, Math.min(.6, p.shake) - dt * 1.6);
  const sh = p.shake * p.shake * .6;
  // escada: peso passa de um braço para o outro; tirolesa: pêndulo lento com a trepidação do cabo. Entra e sai sem tranco
  const b0 = CORPO.balanco(p), bl = p._bal || (p._bal = { x: 0, y: 0, rolo: 0 }), kb = 1 - Math.exp(-dt * 12), zp = p.alive && p.zip ? 1 : 0;
  bl.x += (b0.x + zp * Math.sin(t * 2.4) * .05 - bl.x) * kb; bl.y += (b0.y + zp * Math.sin(t * 27) * .006 - bl.y) * kb; bl.rolo += (b0.rolo + zp * (Math.sin(t * 2.4) * .045 + Math.sin(t * 23) * .003) - bl.rolo) * kb;
  if (zp && ROLE !== 'tv') { p._zs = (p._zs || 0) - dt; if (p._zs <= 0) { p._zs = .16; sfx('zip', .16); } } else p._zs = 0;
  const roll = p.slideT > 0 ? .06 : bl.rolo;
  const DR = p.drone || (ROLE === 'client' && p.droneC);
  if (p.alive && DR) {
    cam.position.set(DR.pos.x - Math.sin(p.yaw) * .34, DR.pos.y - .1, DR.pos.z - Math.cos(p.yaw) * .34); cam.rotation.set(p.pitch, p.yaw, 0);
    Object.values(p.vm).forEach(v => v.visible = false); CORPO.some(p);
    const f = 78; if (Math.abs(cam.fov - f) > .05) { cam.fov += (f - cam.fov) * Math.min(1, dt * 10); cam.updateProjectionMatrix(); }
    return;
  }
  if (p.alive) {
    cam.position.set(p.pos.x + Math.cos(p.yaw) * bl.x, p.pos.y + p.eyeH + bob + bl.y, p.pos.z - Math.sin(p.yaw) * bl.x);
    cam.rotation.set(Math.min(1.5, p.pitch + rec) + (Math.random() - .5) * sh * .2, p.yaw + (Math.random() - .5) * sh * .2, roll + (p._mola ? p._mola.rolo * .22 : 0) + (Math.random() - .5) * sh * .1);
  } else {
    // morto: câmera em 3ª pessoa olhando o corpo
    const k = Math.min(1, p.deadT * 1.5);
    cam.position.set(p.pos.x + Math.sin(p.yaw) * 3 * k, p.pos.y + 1.6 + 1.4 * k, p.pos.z + Math.cos(p.yaw) * 3 * k);
    cam.lookAt(p.pos.x, p.pos.y + .6, p.pos.z);
  }
  const base = cam.userData.base || 70;
  const fov = base + (p.sprint || p.slideT > 0 || p.zip ? 7 : 0) + (W.zoom - base) * p.ads;
  if (Math.abs(cam.fov - fov) > .05) { cam.fov += (fov - cam.fov) * Math.min(1, dt * 14); cam.updateProjectionMatrix(); }
  // arma em 1ª pessoa
  const vm = vmFor(p, p.cur);
  Object.values(p.vm).forEach(v => { if (v !== vm) v.visible = false; });
  p.kickBack = Math.max(0, p.kickBack - dt * 3);
  const rlT = W.reload || 1;
  const sw = p.swapT > 0 ? p.swapT * .8 : 0, rl = p.rl > 0 ? Math.sin(Math.min(1, (rlT - p.rl) / rlT) * Math.PI) * .25 : 0;
  const run = p.sprint ? 1 : 0, a = p.ads, hl = p.healT > 0 ? .35 : 0, ml = p.meleeT > 0 ? Math.sin((.3 - p.meleeT) / .3 * Math.PI) : 0;
  const ay = vm.userData.aimY != null ? -vm.userData.aimY * .6 : -.15;      // com modelo: a linha de mira sobe até o centro da tela
  const vo = window.__vmo || (vm.userData.mdl ? VMO : VMO0);
  const K = GFX.FX.mola(p, dt, a, W, p.yaw, p.pitch), and = p.ground ? Math.min(1, p.vel.length() / CFG.speed) : 0, rs1 = Math.sin(M_t(t, p)) * .0022 * (1 - and) * (1 - a * .8);      // respiração parado
  vm.position.set(vo[0] * (1 - a) + Math.cos(p.bob * .5) * .012 * (1 - a) + run * .05 - ml * .15 - rl * .2 + K.sx * (1 - a * .85), vo[1] + (ay - vo[1]) * a + Math.abs(Math.sin(p.bob * .5)) * .012 * (1 - a * .8) - sw + rl * .2 - run * .06 - hl - (p.throwT > 0 ? .3 : 0) + rs1 + K.y - K.sy * .6 * (1 - a * .85) - K.r * .12 * a, vo[2] + K.z + a * (.06 + (vm.userData.adsZ || 0)) - ml * .2);
  vm.rotation.set(rl * .8 + K.r - run * .5 + K.sy * .8 * (1 - a), run * .7 + ml * .8 + rl * .9 - K.sx * 1.4 * (1 - a), rl * -1.6 + K.rolo + (Math.cos(p.bob * .5) * .018 * and - K.sx * 1.2) * (1 - a));
  if (vm.userData.maoE) GFX.FX.recarga(vm.userData.maoE, p.rl > 0 ? clamp((rlT - p.rl) / rlT, 0, 1) : 0);
  vm.visible = p.alive && !(W.scope && a > .7) && !(W.zoom <= 20 && a > .7) && !p.onLadder && !p.zip;
  CORPO.primeira(p, dt);
  p.hg.visible = p.throwT > .2; if (p.hg.visible) p.hg.position.set(-.17, (window.CEN && CEN.ok ? -.23 : -.25) + (p.throwT - .2), -.5 - (.5 - p.throwT));
  if (vm.visible || p.flashT <= 0) GFX.FX.acende(vm.userData.flash, p, a, true, W); else vm.userData.flash.visible = false;
  if (ROLE !== 'tv') { if (vm.visible) { cam.updateMatrixWorld(true); GFX.FX.disparo(p, vm, true, W, a); } else p._fxT = p.tiroN || 0; }
}
const M_t = (t, p) => t * 1.5 + p.i;
function placeBody(p, t) {
  if (gfxApplied === 'medio') { const b = blobFor(p); b.visible = p.alive && p.body.visible; if (b.visible) { const gy = groundAt(p.pos.x, p.pos.y + .3, p.pos.z); b.position.set(p.pos.x, gy + .03, p.pos.z); const k = clamp(1 - (p.pos.y - gy) * .25, .3, 1); b.scale.setScalar(k * (p.mount ? 1.8 : 1)); } } else if (p.blob) p.blob.visible = false;
  p.body.position.copy(p.pos); if (p.mount && p.alive) p.body.position.y += p.mount.saddle - (p.mount.kind === 'moto' ? .05 : .25);
  if (p.alive) p.body.rotation.y = p.yaw;
  p.mk.position.y = 2.35 * (p.char ? AS.charById(p.charId).h / 1.8 : 1) + Math.sin(t * 4) * .06;
  p.mk.visible = ROLE === 'tv' ? (TM() || mode === 'coop' || !p.bot) : TM() || mode === 'coop' ? !enemies(H[ME], p) : false;
}


/* ================= cavalos (montar: V no PC, botão MONTAR no celular) ================= */
const HORSES = [], HCOL = [0x6b4423, 0x2a2420, 0xd8d2c4, 0x8a4b2a], HSPD = { walk: 7.5, run: 13.5 }, SADDLE = 1.05;
const MSPD = { walk: 11, run: 21 }, MCOL = [0xb8261c, 0x1f4fb0, 0x1c1c1c, 0xd8a51c, 0x2e7d3a];
const hspd = (h, run) => (h.kind === 'moto' ? (run ? MSPD.run : MSPD.walk) : (run ? HSPD.run : HSPD.walk));
// moto (trilha/mototáxi): quadro, tanque, banco, farol e rodas que giram
function motoModel(ci) {
  if (window.CEN && CEN.ok) {
    const lv = lowProps(), g = new THREE.Group(), cor = [0x4b5232, 0x7a1c16, 0x232527, 0x8a7a55, 0x27405e][ci % 5], body = CEN.grupo([['c_moto', null]], cor, lv), wf = CEN.grupo([['c_rodaf', null]], null, lv), wb = CEN.grupo([['c_rodat', null]], null, lv), pe = CEN.grupo([['c_descanso', null]], null, lv);
    wf.position.set(0, .34, -.74); wb.position.set(0, .34, .62); g.add(body, wf, wb, pe); return { g, body, legs: [], wf, wb, pe };
  }
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const C = lam({ color: MCOL[ci % MCOL.length] }), D = lam({ color: 0x1b1b1b }), S = lam({ color: 0x9aa0a6 }), L = lam({ color: 0xfff2c8, emissive: 0x6a5a30 });
  const bx = (w, h, d, x, y, z, m, par = body, rx = 0) => { const b = new THREE.Mesh(BOXG, m); b.scale.set(w, h, d); b.position.set(x, y, z); b.rotation.x = rx; par.add(b); return b; };
  bx(.16, .14, 1.1, 0, .62, 0, S, body, -.08);          // quadro
  bx(.3, .2, .42, 0, .86, -.22, C);                     // tanque
  bx(.26, .1, .58, 0, .84, .28, D);                     // banco
  bx(.22, .14, .3, 0, .7, .62, C, body, .25);           // rabeta
  bx(.2, .16, .12, 0, .96, -.62, C);                    // carenagem
  bx(.12, .1, .05, 0, .97, -.69, L);                    // farol
  bx(.7, .04, .04, 0, 1.08, -.5, D);                    // guidão
  bx(.05, .5, .05, -.09, .72, -.6, S, body, -.35); bx(.05, .5, .05, .09, .72, -.6, S, body, -.35); // garfo
  bx(.08, .08, .5, .12, .42, .3, S);                    // escapamento
  mergeModel(body);
  const wheel = (z) => { const W = new THREE.Group(); W.position.set(0, .34, z); const t = new THREE.Mesh(new THREE.TorusGeometry(.27, .085, 6, 14), D); t.rotation.y = Math.PI / 2; W.add(t); const hb = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, .12, 8), S); hb.rotation.z = Math.PI / 2; W.add(hb); g.add(W); return W; };
  const wf = wheel(-.74), wb = wheel(.62);
  return { g, body, legs: [], wf, wb };
}
function horseModel(ci) {
  if (window.CEN && CEN.tem('c_cavalo', lowProps())) {
    const lv = lowProps(), g = new THREE.Group(), cor = HCOL[ci % HCOL.length], body = CEN.grupo([['c_cavalo', null]], cor, lv); g.add(body);
    const legs = [[-.13, -.52, ''], [.13, -.52, ''], [-.14, .62, '2'], [.14, .62, '2']].map(([x, z, n]) => { const L = CEN.grupo([['c_cavaloperna' + n, null]], cor, lv); L.position.set(x, 1.02, z); g.add(L); return L; });
    return { g, body, legs };
  }
  if (MDL.ok && MDL.o.p_horse) {            // cavalo modelado: corpo numa malha, pernas à parte para a animação do passo
    const g = new THREE.Group(), body = new THREE.Group(), pre = lowProps() ? 'L' : '', col = HCOL[ci % HCOL.length]; g.add(body);
    const geo = n => PROPGEO[pre + n + '|' + col] || (PROPGEO[pre + n + '|' + col] = mdlBuild([[pre + n, null, col]]));
    body.add(new THREE.Mesh(geo('p_horse'), VCMAT));
    const legs = [[-.2, -.62], [.2, -.62], [-.2, .62], [.2, .62]].map(([x, z]) => { const L = new THREE.Group(); L.position.set(x, 1.02, z); L.add(new THREE.Mesh(geo('p_horseleg'), VCMAT)); g.add(L); return L; });
    return { g, body, legs };
  }
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const C = lam({ color: HCOL[ci % HCOL.length] }), D = lam({ color: 0x1d1712 }), S = lam({ color: 0x4a2c16 }), B = lam({ color: 0xb8b2a2 });
  const bx = (w, h, d, x, y, z, m, par = body, rx = 0) => { const b = new THREE.Mesh(BOXG, m); b.scale.set(w, h, d); b.position.set(x, y, z); b.rotation.x = rx; par.add(b); return b; };
  bx(.62, .66, 1.7, 0, 1.28, 0, C); bx(.56, .5, .4, 0, 1.36, .78, C); // tronco e anca
  bx(.34, .62, .36, 0, 1.78, -.88, C, body, -.62); bx(.28, .28, .62, 0, 2.02, -1.22, C, body, .35); // pescoço e cabeça
  bx(.08, .5, .4, 0, 1.95, -.82, D, body, -.62); bx(.06, .14, .06, -.08, 2.2, -1.06, C); bx(.06, .14, .06, .08, 2.2, -1.06, C); // crina e orelhas
  bx(.1, .62, .1, 0, 1.25, 1.02, D, body, .5); // rabo
  bx(.66, .12, .62, 0, 1.64, -.05, S); bx(.08, .4, .05, -.34, 1.42, -.05, S); bx(.08, .4, .05, .34, 1.42, -.05, S); // sela e estribos
  bx(.29, .08, .2, 0, 1.9, -1.5, B, body, .35); // focinho
  mergeModel(body);
  const legs = [[-.2, -.62], [.2, -.62], [-.2, .62], [.2, .62]].map(([x, z]) => { const L = new THREE.Group(); L.position.set(x, 1.02, z); bx(.15, 1.0, .17, 0, -.5, 0, C, L); bx(.17, .12, .19, 0, -.98, 0, D, L); g.add(L); return L; });
  return { g, body, legs };
}
function findFree(x, z, r) { for (let k = 0; k < 40; k++) { const a = k * 2.4, d = k * .45, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d; if (freeSpot(X, Z, r)) return [X, Z]; } return [x, z]; }
function buildHorses(list, motos) {
  HORSES.length = 0;
  const all = (list || []).map(r => [r, 'horse']).concat((motos || []).map(r => [r, 'moto']));
  all.forEach(([[x, z, yaw], kind], i) => {
    const [X, Z] = findFree(x, z, 1.1), M = kind === 'moto' ? motoModel(i) : horseModel(i);
    MAPG.add(M.g);
    HORSES.push({ i, kind, saddle: kind === 'moto' ? .5 : SADDLE, pe: M.pe, wf: M.wf, wb: M.wb, lean: 0, pyaw: yaw || 0, hp: 160, g: M.g, body: M.body, legs: M.legs, pos: new THREE.Vector3(X, 0, Z), vel: new THREE.Vector2(), vy: 0, yaw: yaw || 0, rider: null, home: [X, Z, yaw || 0], ph: 0, sp: 0, ground: true, tx: X, ty: 0, tz: Z, tyaw: yaw || 0, idle: 0 });
  });
}
function resetHorses() { HORSES.forEach(h => { if (h.rider) { h.rider.mount = null; h.rider = null; } h.pos.set(h.home[0], 0, h.home[1]); h.yaw = h.home[2]; h.vel.set(0, 0); h.vy = 0; h.sp = 0; }); }
function horseNear(p) { let best = null, bd = 2.6; HORSES.forEach(h => { if (h.rider) return; const d = Math.hypot(h.pos.x - p.pos.x, h.pos.z - p.pos.z); if (d < bd && Math.abs(h.pos.y - p.pos.y) < 1.2) { bd = d; best = h; } }); return best; }
function mount(p, h) { p.mount = h; h.rider = p; p.crouch = false; p.slideT = 0; p.healT = 0; p.vault = null; p.pos.copy(h.pos); p.vel.copy(h.vel); p.vy = 0; vib(p, 30); }
function dismount(p) {
  const h = p.mount; if (!h) return; p.mount = null; h.rider = null;
  const sx = Math.cos(h.yaw), sz = -Math.sin(h.yaw); // lado esquerdo do cavalo
  const [X, Z] = findFree(h.pos.x - sx * 1.3, h.pos.z - sz * 1.3, CFG.r + .05);
  p.pos.set(X, h.pos.y, Z); p.vel.set(0, 0); p.vy = 0; p.eyeH = CFG.eye;
}
// movimento do cavalo (com ou sem cavaleiro). mx, my: direção pedida pela câmera do cavaleiro
const _hc = { pos: null, vel: null };
function horseMove(h, dt, wx, wz, jump) {
  const moto = h.kind === 'moto', acc = h.ground ? (Math.hypot(wx, wz) > .1 ? (moto ? 15 : 12) : (moto ? (h.rider ? 7 : 14) : 9)) : (moto ? 1.5 : 3), ddx = wx - h.vel.x, ddz = wz - h.vel.y, dl = Math.hypot(ddx, ddz), stp = acc * dt;
  if (dl <= stp) h.vel.set(wx, wz); else { h.vel.x += ddx / dl * stp; h.vel.y += ddz / dl * stp; }
  const v = Math.hypot(h.vel.x, h.vel.y);
  if (v > .6) { const want = Math.atan2(-h.vel.x, -h.vel.y); let d = want - h.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; h.yaw += d * Math.min(1, dt * 6); }
  if (jump && h.ground) { h.vy = CFG.jump * (moto ? .7 : 1.05); h.ground = false; }
  h.vy -= CFG.gravity * dt;
  h.pos.x += h.vel.x * dt; h.pos.z += h.vel.y * dt; h.pos.y += h.vy * dt;
  _hc.pos = h.pos; _hc.vel = h.vel;
  const wasG = h.ground, gh = collide(_hc, .72, 2.5);
  if (h.pos.y <= gh) { h.pos.y = gh; if (h.vy < 0) h.vy = 0; h.ground = true; }
  else if (wasG && h.vy <= 0 && h.pos.y - gh < (moto && h.sp > 12 ? .2 : .6)) { h.pos.y = gh; h.vy = 0; h.ground = true; } // moto rápida decola da beirada da rampa
  else if (h.pos.y > gh + .05) h.ground = false;
  h.sp = Math.hypot(h.vel.x, h.vel.y);
}
function updHorses(dt) { HORSES.forEach(h => { if (!h.rider) horseMove(h, dt, 0, 0, false); }); }
function ride(p, dt, mx, my, jumpPressed, W) {
  const h = p.mount, s = Math.sin(p.yaw), c = Math.cos(p.yaw), run = p.inp.sp || my > .85;
  if (h.kind === 'moto') { my = Math.max(my, -.4); mx *= .6; } // moto não anda de lado
  const spd = hspd(h, run) * (p.ads > .5 ? .55 : 1);
  horseMove(h, dt, (c * mx - s * my) * spd, (-s * mx - c * my) * spd, jumpPressed);
  p.pos.copy(h.pos); p.vel.copy(h.vel); p.vy = h.vy; p.ground = h.ground; p.onLadder = false; p.sprint = false; p.crouch = false;
  p.eyeH += (CFG.eye + h.saddle - p.eyeH) * Math.min(1, dt * 10);
  firing(p, W, dt); p.anim = 'agachar'; p.bob += dt * h.sp * (h.kind === 'moto' ? .3 : 1.2);
  if (h.kind === 'moto' && h.sp > 7) runOver(p, h, dt);
}
// atropelar com a moto
function runOver(p, h, dt) {
  for (const o of AG) {
    if (o === p || !o.active || !o.alive || o.mount || !enemies(p, o)) continue;
    if ((o.runT = (o.runT || 0) - dt) > 0) continue;
    if (Math.hypot(o.pos.x - h.pos.x, o.pos.z - h.pos.z) < 1.25 && Math.abs(o.pos.y - h.pos.y) < 1.3) {
      o.runT = .8; const l = Math.hypot(h.vel.x, h.vel.y) || 1; o.vel.x += h.vel.x / l * 9; o.vel.y += h.vel.y / l * 9; o.vy = 5; o.ground = false; o.stun = .5;
      sfxAt('hurt', o.pos, 1); damage(o, 22 + h.sp * 3.2, p, 'MOTO'); h.vel.multiplyScalar(.7);
    }
  }
  for (const z of ZOMB) { if (!z.alive) continue; if ((z.runT = (z.runT || 0) - dt) > 0) continue;
    if (Math.hypot(z.pos.x - h.pos.x, z.pos.z - h.pos.z) < 1.3) { z.runT = .8; z.kv.x += h.vel.x * .6; z.kv.y += h.vel.y * .6; z.vy = 5; hurtZombie(z, 45 + h.sp * 4, p, false, z.pos); h.vel.multiplyScalar(.8); } }
}
// aparência: pernas, balanço e posição (todos os papéis)
function updHorseVis(dt, t) {
  HORSES.forEach(h => {
    h.g.position.copy(h.pos); h.g.rotation.y = h.yaw;
    if (h.kind === 'moto') { // rodas girando e inclinação na curva
      const spin = (h.sp / .34) * dt * (h.vel.x * -Math.sin(h.yaw) + h.vel.y * -Math.cos(h.yaw) >= 0 ? -1 : 1); h.wf.rotation.x += spin; h.wb.rotation.x += spin;
      let dy = h.yaw - h.pyaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; h.pyaw = h.yaw;
      const want = clamp(-dy / Math.max(dt, .001) * h.sp * .025, -.45, .45); h.lean += (want - h.lean) * Math.min(1, dt * 6);
      h.g.rotation.z = h.lean; h.g.rotation.x = h.ground ? 0 : clamp(-h.vy * .03, -.3, .3);
      if (h.pe) h.pe.visible = !h.rider;
      if (!h.rider) h.g.rotation.z = .22; // parada no descanso
      return;
    }
    const sp = h.sp, gal = sp > 9;
    h.ph += dt * (sp > .3 ? 4 + sp * .9 : 0);
    const A = Math.min(.75, sp * .09), off = gal ? [0, .35, .5, .85] : [0, .5, .5, 0];
    h.legs.forEach((L, k) => { L.rotation.x = sp > .3 ? Math.sin((h.ph + off[k] * Math.PI * 2)) * A : L.rotation.x * .85; });
    h.body.position.y = sp > .3 ? Math.abs(Math.sin(h.ph)) * (gal ? .12 : .05) : Math.sin(t * 1.3 + h.i) * .012;
    h.body.rotation.x = gal ? Math.sin(h.ph) * .05 : 0;
    if (!h.ground) { h.legs[0].rotation.x = h.legs[1].rotation.x = -.7; h.legs[2].rotation.x = h.legs[3].rotation.x = .6; }
  });
}

/* ================= loop ================= */
let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsT = 0, pixelRatio = Math.min(devicePixelRatio || 1, TOUCH ? 1 : 1.5), prMax = pixelRatio, lowN = 0, miniT = 0, boardT = 0;
function resize() {
  renderer.setPixelRatio(pixelRatio); renderer.setSize(innerWidth, innerHeight);
  const asp = innerWidth / innerHeight;
  AG.forEach(a => { if (a.cam) { a.cam.aspect = asp; a.cam.userData.base = asp > 1.9 ? 66 : asp > 1.4 ? 72 : 78; a.cam.fov = a.cam.userData.base; a.cam.updateProjectionMatrix(); } });
  menuCam.aspect = asp; menuCam.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();
let FRAMES = 0;
/* ---------- relógio do jogo ----------
   A regra anda em passos de no máximo 50 ms. Aparelho lento dá vários passos por quadro para acompanhar o relógio de verdade; antes o
   tempo que passava de 50 ms era jogado fora, e abaixo de 20 quadros/s a partida inteira (contagem, cronômetro, robôs, tiros) andava em
   câmera lenta, para o anfitrião e para todos os convidados dele. Vale igual para a simulação e para a previsão do convidado.
   - engasgo isolado não vira salto: só se recupera até 2,5 vezes o quadro típico (mínimo 250 ms)
   - se a própria regra pesar, ela não passa de metade do quadro (senão um atraso puxaria o outro) */
const RELOGIO = { L: [], ms: 0, real: 0 };
function passos(bruto, f) {
  const L = RELOGIO.L; L.push(bruto); if (L.length > 7) L.shift(); const tip = L.slice().sort((a, b) => a - b)[L.length >> 1];
  const real = Math.max(0, bruto > 4000 ? .05 : Math.min(bruto, 2500, Math.max(250, tip * 2.5)) / 1000); let n = Math.max(1, Math.ceil(real / .05 - .01)); if (n > 1 && RELOGIO.ms > 0) n = Math.min(n, Math.max(1, Math.floor(bruto * .5 / RELOGIO.ms)));
  const h = Math.min(.05, real / n), a = performance.now(); RELOGIO.real = h * n;
  for (let i = 0; i < n; i++) { if (i) AG.forEach(p => { if (!p.active) return; const B = p.body; B.position.copy(p.pos); B.rotation.y = p.yaw; B.updateWorldMatrix(false, false); p.hb.updateMatrixWorld(true); p.hh.updateMatrixWorld(true); }); f(h); }      // o tiro testa as caixas: precisam acompanhar cada passo
  RELOGIO.ms += ((performance.now() - a) / n - RELOGIO.ms) * .1;
}
function simula(dt, t) {
  if (state === 'countdown') {
    const before = Math.floor(countT); countT -= dt; const after = Math.floor(countT);
    if (after !== before && after >= 1) sfx('beep');
    if (countT <= 1) { state = 'play'; sfx('go'); AG.forEach(p => vib(p, 120)); mxOnPlay(); if (mode === 'coop' && wave === 0) startWave(1); }
    AG.forEach(p => { p.pdx = p.pdy = 0; if (p.seen) Object.assign(p.seen, p.ctr); });
  } else if (state === 'play') {
    AG.forEach(p => updatePlayer(p, dt));
    separateAgents();
    if (mode !== 'coop' && !OWNCLOCK()) { matchT -= dt; if (matchT <= 0) { matchT = 0; endMatch(); } }
    else { updZombies(dt); updWaves(dt); AG.forEach(p => { if (p.active && !p.alive && interT > 0 && interT < 7.5) spawn(p, false); }); }
    updThrown(dt); updMines(dt, t); updHorses(dt); updNpcs(dt); updObj(dt); mxUpdate(dt); updDogs(dt);
    if (mode !== 'coop') { supplyT -= dt; if (supplyT <= 0) { supplyT = 95; supplyDrop(0, 0, null); } }
    PICK.forEach(k => { if (!k.active && !k.dead) { k.t -= dt; if (k.t <= 0) { k.active = true; k.mesh.visible = k.ring.visible = true; } } if (k.drop !== undefined && k.active) { k.drop -= dt; if (k.drop <= 0) { k.active = false; k.dead = true; k.mesh.visible = k.ring.visible = false; } } });
    const far = (x, z) => AG.every(p => !p.active || Math.hypot(p.pos.x - x, p.pos.z - z) > 1.6);
    BARRELS.forEach(b => { if (!b.alive) { b.t -= dt; if (b.t <= 0 && far(b.x, b.z)) { b.alive = true; b.m.visible = true; b.o.off = false; b.hp = 30; } } });
    CRATES.forEach(c => { if (!c.alive) { c.t -= dt; if (c.t <= 0 && far(c.x, c.z)) crateReset(c); } });
  }
  updFires(dt, t); updSmokes(dt, t);
  flareT -= dt; if (flareT <= 0) { flareB.visible = false; flareL.intensity = 0; } else { flareL.intensity = 2 + Math.sin(t * 17) * .6; flareB.position.y -= dt * .3; }
  opsWorld(dt);
}
function frame(now) { FRAMES++;
  requestAnimationFrame(frame);
  const bruto = now - last, dt = Math.min(.05, bruto / 1000); last = now; const t = now / 1000;
  qualidade(bruto, now);
  localInput(dt);
  const me = H[ME];
  if (ROLE === 'host' || ROLE === 'tv') {
    passos(bruto, h => simula(h, t));
    lagRecord(now);
    if (ROLE === 'host') hostNet(RELOGIO.real, now); else { tvNet(RELOGIO.real, now); if (H.some(p => p.net && p.conn)) hostNet(RELOGIO.real, now); }
  } else if (ROLE === 'client') {
    // suaviza posições recebidas
    const k = Math.min(1, dt * 14), kp = Math.min(1, dt * 16), nowT = performance.now();
    target.forEach((T, a) => {
      if (a.i === ME) return;
      else if (a.nb && a.nb.length && NCLK.off != null && !window.__noInterp) interpRemote(a, nowT);
      else { const ag = a.alive ? Math.min(.15, (nowT - (T.t || nowT)) / 1000) : 0; a.pos.lerp(tmpV.set(T.x + (T.vx || 0) * ag, T.y, T.z + (T.vz || 0) * ag), kp); let dy = T.yaw - a.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; a.yaw += dy * k; a.pitch += (T.pitch - a.pitch) * k; }
    });
    passos(bruto, predictMe);
    AG.forEach(a => { if (!a.active) return; if (!a.alive) a.deadT += dt; else a.deadT = 0; const sp = Math.hypot(a.vel.x, a.vel.y); a.bob += dt * (sp > .8 && a.ground ? (a.sprint ? 15 : 11) * (a.crouch ? .6 : 1) : 0); a.flashT -= Math.min(dt, .03); a.throwT -= dt; a.swapT -= dt; a.meleeT -= dt; });
    me.blind = Math.max(0, me.blind - dt);
    ZOMB.forEach(z => { if (!z.g.visible) return; z.pos.x += (z.tx - z.pos.x) * k; z.pos.y += (z.ty - z.pos.y) * k; z.pos.z += (z.tz - z.pos.z) * k;
      if (z.dying > 0) { z.g.rotation.x = -Math.min(1, (1.6 - z.dying) * 3) * Math.PI / 2; z.g.position.set(z.pos.x, z.pos.y - (z.dying < .5 ? (.5 - z.dying) * 1.5 : 0), z.pos.z); return; }
      const sw = z.climb ? 0 : Math.sin(z.bob) * .5; z.legL.rotation.x = sw; z.legR.rotation.x = -sw; const at = z.atkV ? .5 : 0;
      z.armL.rotation.x = z.climb ? -2.6 : -1.45 + sw * .2 - at; z.armR.rotation.x = z.climb ? -2.6 : -1.45 - sw * .2 - at;
      z.g.position.set(z.pos.x, z.pos.y + Math.abs(Math.sin(z.bob)) * .05, z.pos.z); z.g.rotation.y = z.yaw; });
    THR.forEach(g => { if (g.on) { g.m.position.copy(g.pos); g.m.rotation.x += dt * 8; } }); npcClient(dt); droneClient(dt); dogClient(dt);
    updFires(0, t);
    if (flareB.visible) flareL.intensity = 2 + Math.sin(t * 17) * .6; else flareL.intensity = 0;
    if (hostConn && performance.now() - lastSnapT > 4000 && state !== 'menu') showWarn('Sem resposta do anfitrião…'); else if ($('warn').textContent.startsWith('Sem resposta')) showWarn('');
  }
  // visual comum
  if (ROLE !== 'client') AG.forEach(a => { if (a.flashT > 0) a.flashT -= Math.min(dt, .03); });      // min: aparece ao menos 1 quadro em aparelho lento; no convidado já é descontado acima
  if (ROLE === 'client') HORSES.forEach(h => { if (h.rider === H[ME] && PRED.on) return; const k = Math.min(1, dt * 12); h.pos.x += (h.tx - h.pos.x) * k; h.pos.y += (h.ty - h.pos.y) * k; h.pos.z += (h.tz - h.pos.z) * k; let d = h.tyaw - h.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; h.yaw += d * k; });
  updHorseVis(dt, t); opsVis(dt, t); worldVis(t);
  if (ROLE !== 'tv' && me && me.active && me.alive && state === 'play') footsteps(me, dt);
  engineUpd();
  const pv = ROLE !== 'tv' && me && me.active && LOWGFX ? me.pos : null;
  PICK.forEach(k => { if (!k.active) return; if (pv) { const v = Math.abs(k.x - pv.x) + Math.abs(k.z - pv.z) < 45; k.mesh.visible = v; if (!v) return; } });
  if (window.NAT) NAT.anima(t);
  if (window.CEN) CEN.marcas(scene, ROLE === 'client' && CLDROPS.length ? PICK.concat(CLDROPS) : PICK, PCOL);
  PADS.forEach(pd => { pd.t -= dt; pd.ring.position.y = .2 + Math.max(0, pd.t) * 1.5 + Math.sin(t * 5) * .04; });
  ZIPS.forEach(z => { z.tag.position.y = z.a.y - .9 + Math.sin(t * 4) * .08; z.tag.rotation.y = t * 2; });
  tracers.forEach(T => { if (T.t > 0) { T.t -= dt; if (T.t <= 0) T.l.visible = false; } });
  boomLight.intensity = Math.max(0, boomLight.intensity - dt * 9); flashLight.intensity = Math.max(0, flashLight.intensity - dt * 12);
  MINES.forEach(M => { if (M.on && M.g.userData.led) M.g.userData.led.visible = M.arm > 0 || Math.sin(t * 6) > 0; });
  const inMatch = (ROLE === 'host' || ROLE === 'client' || ROLE === 'tv') && state !== 'lobby' && state !== 'menu';
  const nearV = ROLE === 'tv' ? null : (me && me.active ? me : null);
  updSnow(dt); objAnim(dt, performance.now() / 1000); mxAnim(dt, performance.now() / 1000); dayNight(dt); dogAnim(dt); if (ROLE === 'tv') flashUpd(null); droneVis(performance.now() / 1000);
  const dta = Math.min(.25, bruto / 1000);      // animação no tempo de verdade mesmo com poucos quadros
  AG.forEach(a => { if (!a.active) return; placeBody(a, t); if (ROLE === 'tv') { let v = null, bd = 1e9; VIEWS.forEach(w => { const d = w.p.pos.distanceTo(a.pos); if (d < bd) { bd = d; v = w.p; } }); syncChar(a, dta, v); return; } if (a !== me || !inMatch) syncChar(a, dta, me && me.active ? me : null); else if (a.char) { a.char.update(dta); syncGun3(a); } });
  let cam = menuCam;
  if (ROLE === 'tv') {
    GFX.FX.quadro(dt, VIEWS.length ? VIEWS[0].p.cam : menuCam, FIRES, SMOKES, CFG.half, t);
    if (inMatch) { tvRenderViews(t, dt); miniT -= dt; if (miniT <= 0) { miniT = .06; VIEWS.forEach(v => drawMini(v.p)); } drawScore(); $('score').classList.remove('hide'); }
    else { $('score').classList.add('hide'); renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.setScissor(0, 0, innerWidth, innerHeight); renderer.render(scene, menuCam); camT += dt * .05; menuCam.position.set(Math.sin(camT) * 34, 14, Math.cos(camT) * 34); menuCam.lookAt(0, 2, 0); }
    return;
  }
  if (me && me.char) { const want = inMatch && me.alive ? 1 : 0; if (me.char._l !== want) { me.char.setLayer(want); me.char._l = want; if (me.gun3) me.gun3.traverse(o => o.layers.set(want)); } }
  if (inMatch && me && me.active) { syncLocalCam(me, t, dt); cam = me.cam; flashUpd(me); }
  else { flashUpd(null); camT += dt * .05; menuCam.position.set(Math.sin(camT) * 34, 14, Math.cos(camT) * 34); menuCam.lookAt(0, 2, 0); }
  if ((inMatch && me && me.active) || editing) {
    drawHUD(me, dt);
    miniT -= dt; if (miniT <= 0) { miniT = TOUCH ? .12 : .05; drawMini(me); }
    drawScore(); boardT -= dt; if (boardT <= 0) { boardT = .5; drawBoard(); }
    $('vp0').classList.remove('hide'); $('score').classList.toggle('hide', !inMatch);
  } else { $('vp0').classList.add('hide'); $('score').classList.add('hide'); }
  if (TOUCH && me) { const mb = $('touch').querySelector('[data-id=mount]'); if (mb) { const dr = me.alive && (me.droneReady || me.drone || me.droneC) && !me.mount && !horseNear(me); mb.classList.toggle('off', !editing && !(me.mount || dr || (me.alive && horseNear(me)))); const lab = dr ? (me.drone || me.droneC ? 'VOLTAR' : '🛸 DRONE') : 'MONTAR'; if (mb.textContent !== lab) mb.textContent = lab; mb.style.background = dr ? 'rgba(255,200,40,.6)' : ''; } }
  $('touch').classList.toggle('on', editing || (inMatch && TOUCH && !$('pause').classList.contains('on')));
  renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.setScissor(0, 0, innerWidth, innerHeight);
  tracerFix(inMatch && me && me.active ? me : null); GFX.FX.quadro(dt, cam, FIRES, SMOKES, CFG.half, t);
  postRender(cam, dt);
  msFrame(dt);
}
// ronco da moto mais próxima (um som só, contínuo)
let ENG = null;
function engineUpd() {
  if (!AC || AC.state !== 'running') return;
  const views = ROLE === 'tv' ? (typeof VIEWS !== 'undefined' ? VIEWS.map(v => v.p) : []) : [H[ME]];
  let best = null, bd = 1e9;
  HORSES.forEach(h => { if (h.kind !== 'moto' || !h.rider) return; views.forEach(v => { if (!v || !v.active) return; const d = v.pos.distanceTo(h.pos); if (d < bd) { bd = d; best = h; } }); });
  if (!ENG) { if (!best) return; const o = AC.createOscillator(), o2 = AC.createOscillator(), f = AC.createBiquadFilter(), g = AC.createGain(); o.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 700; g.gain.value = 0; o.connect(f); o2.connect(f); f.connect(g); g.connect(AC.destination); o.start(); o2.start(); ENG = { o, o2, g }; }
  const t = AC.currentTime, vol = best ? clamp(1 - bd / 40, 0, 1) * .06 : 0, fq = best ? 34 + best.sp * 5 : 34;
  ENG.g.gain.setTargetAtTime(vol, t, .12); ENG.o.frequency.setTargetAtTime(fq, t, .08); ENG.o2.frequency.setTargetAtTime(fq * .5 + 3, t, .08);
}
// passos dos inimigos por perto (ouvir quem vem no beco)
function footsteps(me, dt) {
  for (const a of AG) {
    if (a === me || !a.active || !a.alive || !enemies(me, a) || !a.ground || a.crouch || a.mount) continue;
    const sp = Math.hypot(a.vel.x, a.vel.y); if (sp < 2.6) continue;
    a.stepT = (a.stepT || 0) - dt * sp / 5.6; if (a.stepT > 0) continue; a.stepT = .36;
    if (a.gfx && a.gfx.quiet && !a.sprint) continue;
    const d = me.pos.distanceTo(a.pos); if (d > 20) continue;
    sfx('step', (1 - d / 20) * (a.sprint ? .55 : .38));
  }
}
function drawScore() {
  let html;
  if (mode === 'coop') html = `<span class="a">ONDA ${Math.max(1, wave)}</span><span class="m">${interT > 0 ? 'próxima em ' + Math.ceil(interT) : '🧟 ' + (ROLE === 'host' ? toSpawn + zAlive() : zLeft)}</span>`;
  else {
    const m = Math.ceil(matchT), tm = `${m / 60 | 0}:${String(m % 60).padStart(2, '0')}`;
    const mh = mxHtml(tm);
    if (mh) html = mh;
    else if (OBJM()) html = objHtml(tm);
    else if (TM()) html = `<span class="a" style="background:${AS.TEAMCOL[0]}">${teamK[0]}</span><span class="m">${tm}</span><span class="a" style="background:${AS.TEAMCOL[1]}">${teamK[1]}</span>`;
    else { const L = standings(), top = L[0]; html = `<span class="m">${tm}</span><span class="a" style="background:${top ? agColor(top) : '#444'}">${top ? esc(top.name) + ' ' + top.kills : ''}</span><span class="m">${mode === 'gg' ? 'corrida armada · ' + AS.GG.length + ' armas' : 'meta ' + SET.kills}</span>`; }
  }
  if ($('score').dataset.h !== html) { $('score').dataset.h = html; $('score').innerHTML = html; }
}
function drawBoard() {
  if (!$('board').classList.contains('on')) return;
  const L = standings();
  $('board').innerHTML = `<table class="rank"><tr><th></th><th>Jogador</th><th>${mode === 'coop' ? 'Zumbis' : 'Abates'}</th><th>Mortes</th></tr>` + L.map((a, k) => `<tr style="--c:${agColor(a)}"${a.i === ME ? ' class="me"' : ''}><td>${k + 1}º</td><td><b>${esc(a.name)}</b></td><td>${mode === 'coop' ? a.zk : a.kills}</td><td>${a.deaths}</td></tr>`).join('') + '</table>';
}


/* ================= telas: entrada, sala, pausa, fim ================= */
let PROF = AS.loadProfile();
if (AS.conta && $('contaSlot').appendChild) { AS.conta.montar($('contaSlot')); AS.conta.aoCarregar = P => { PROF = P; try { buildMenu(); showCash(); pushProf(); } catch (_) { } }; }
function scr(id) { ['menu', 'room', 'endS'].forEach(s => $(s).classList.toggle('hide', s !== id)); }
function buildMenu() {
  $('nome').value = PROF.nome;
  $('chars').innerHTML = AS.charsLivres().map(c => `<button class="ch${c.id === PROF.char ? ' sel' : ''}" data-c="${c.id}"><img src="assets/chars/${c.id}.webp" alt=""><b>${c.nome}</b></button>`).join('');
  $('kits').innerHTML = PROF.kits.map((k, i) => `<button class="kt${i === PROF.kit ? ' sel' : ''}" data-k="${i}"><b>${esc(k.nome)}</b><small>${WEAP[k.pri.id].name} · ${WEAP[k.sec.id].name}<br>${AS.EXP[k.exp].nome} · ${AS.TAC[k.tac].nome}</small></button>`).join('');
  const q = new URLSearchParams(location.search).get('sala');
  if (q && !$('code').value) $('code').value = q.toUpperCase().slice(0, 5);
}
$('chars').addEventListener('click', e => { const b = e.target.closest('.ch'); if (!b) return; PROF.char = b.dataset.c; AS.saveProfile(PROF); buildMenu(); pushProf(); });
$('kits').addEventListener('click', e => { const b = e.target.closest('.kt'); if (!b) return; PROF.kit = +b.dataset.k; AS.saveProfile(PROF); buildMenu(); pushProf(); sendKit(PROF.kit); });
$('nome').addEventListener('change', () => { PROF.nome = $('nome').value.trim().slice(0, 16) || 'Soldado'; AS.saveProfile(PROF); pushProf(); });
function pushProf() {
  PROF = AS.loadProfile();
  if (ROLE === 'client' && hostConn) send(hostConn, { t: 'prof', prof: PROF });
  if (ROLE === 'host') { const me = H[0]; me.prof = PROF; me.name = PROF.nome; if (state === 'lobby') me.kitI = PROF.kit; setChar(me, PROF.char); sendRoster(); }
}
function sendKit(i) { if (ROLE === 'client' && hostConn) send(hostConn, { t: 'kit', i }); else if (ROLE === 'host') { const me = H[0]; if (me.alive && state === 'play') me.nextKit = i; else me.kitI = i; } }
function gesture() { audio(); if (TOUCH) { const d = document.documentElement; try { const r = (d.requestFullscreen || d.webkitRequestFullscreen).call(d, { navigationUI: 'hide' }); if (r && r.catch) r.catch(() => { }); } catch (_) { } try { screen.orientation.lock('landscape').catch(() => { }); } catch (_) { } } }
$('criar').onclick = () => { gesture(); PROF.nome = $('nome').value.trim().slice(0, 16) || 'Soldado'; AS.saveProfile(PROF); state = 'lobby'; hostStart(); showRoom(); };
$('entrar').onclick = () => { const c = $('code').value.trim().toUpperCase(); if (c.length < 4) { $('joinMsg').textContent = 'Digite o código da sala.'; return; } gesture(); PROF.nome = $('nome').value.trim().slice(0, 16) || 'Soldado'; AS.saveProfile(PROF); clientJoin(c); };
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') $('entrar').click(); });
function showRoom() {
  if (state === 'menu') state = 'lobby';
  scr('room');
  $('rcode').textContent = room;
  const link = location.origin + location.pathname.replace(/[^/]*$/, '') + 'online.html?sala=' + room + '&entrar=1';
  if (AS.conta && AS.conta.salaAtual !== room) { AS.conta.salaAtual = room; AS.conta.ping(); }
  if ($('rinv')) $('rinv').classList.toggle('hide', !(AS.conta && AS.conta.user));
  $('rlink').textContent = link; $('rlink').href = link;
  $('rstart').style.display = ROLE === 'host' ? '' : 'none';
  if (ROLE === 'host' && TOUCH) $('rwarn').textContent = 'Deixe esta tela aberta: se trocar de app para mandar o link, volte aqui que a sala reabre com o mesmo código.';
  renderSet(); onRoster(ROLE === 'host' ? null : ROSTER);
}
$('rcopy').onclick = () => { const link = $('rlink').textContent; try { navigator.clipboard.writeText(link).then(() => { $('rcopy').textContent = 'COPIADO ✓'; setTimeout(() => $('rcopy').textContent = 'COPIAR LINK', 1500); }); } catch (_) { } if (navigator.share && TOUCH) navigator.share({ title: 'Arena Split', text: 'Entra na minha sala do Arena Split: ' + room, url: link }).catch(() => { }); };
let myReady = false;
$('rready').onclick = () => { myReady = !myReady; $('rready').classList.toggle('on', myReady); $('rready').textContent = myReady ? 'PRONTO ✓' : 'ESTOU PRONTO'; if (ROLE === 'client') send(hostConn, { t: 'ready', v: myReady }); else { H[0].ready = myReady; sendRoster(); } };
$('rstart').onclick = () => { if (ROLE === 'host' && canPlay()) { gesture(); matchStart(); } else if (ROLE === 'host') $('rwarn').textContent = mode === 'ffa' || TM() ? 'Precisa de pelo menos 2 jogadores (ou bots).' : ''; };
$('rteam').onclick = () => { const me = H[ME]; const v = me.team ? 0 : 1; if (ROLE === 'client') send(hostConn, { t: 'team', v }); else { me.team = v; SET.split = 'manual'; saveSet(); sendRoster(); } };
$('rsair').onclick = $('psair').onclick = () => { if (AS.conta) { AS.conta.salaAtual = null; AS.conta.ping(); } location.href = TVM ? location.pathname : './'; };
function onRoster(list) {
  if (ROLE === 'host') list = AG.filter(a => (a.bot ? false : a.connected)).map(a => ({ i: a.i, n: a.name, c: a.charId || (a.prof && a.prof.char), tm: a.team, r: a.ready, on: 1 }));
  if (!list) return;
  const humans = list.filter(r => r.i < MAXH);
  $('rplayers').innerHTML = humans.map(r => `<div class="pl${r.r ? ' rd' : ''}" style="--c:${TM() ? AS.TEAMCOL[r.tm] : AS.PCOL[r.i]}"><img src="assets/chars/${AS.charById(r.c).id}.webp" alt=""><b>${esc(r.n)}${r.i === ME ? ' (você)' : ''}${r.i === 0 ? ' ★' : ''}</b><span>${r.r ? 'PRONTO' : 'na sala'}${TM() ? ' · ' + AS.TEAMNOME[r.tm] : ''}</span></div>`).join('')
    + Array.from({ length: Math.max(0, MAXH - humans.length) }, () => `<div class="pl vaz"><span>vaga livre</span></div>`).join('');
  $('rteam').style.display = TM() ? '' : 'none';
  $('rcount').textContent = `${humans.length}/${MAXH} jogadores` + (SET.bots ? ` + ${SET.bots} bots` : '');
  renderSet();
}
function onStateChange(prev, st) {
  if (st === 'countdown' && prev !== 'play' && prev !== 'paused') setTimeout(warmShaders, 0);
  if (st === 'end' || st === 'lobby') setTimeout(nivelSobe, 1500);
  if (st === 'countdown' && $('ganho')) $('ganho').textContent = '';
  if (ROLE === 'tv') { $('lobby').classList.toggle('hide', st !== 'lobby'); $('endS').classList.toggle('hide', st !== 'end'); if (st === 'end') endScreen(); if (st === 'lobby') { tvLayout.key = ''; for (let i = 0; i < MAXH; i++) $('vp' + i).classList.add('hide'); } tvRender(); return; }
  if (st === 'lobby') { scr('room'); myReady = false; $('rready').classList.remove('on'); $('rready').textContent = 'ESTOU PRONTO'; if (document.pointerLockElement) document.exitPointerLock(); }
  else if (st === 'countdown' || st === 'play') { scr(''); closePause(); applyHudLayout(); if (!TOUCH && prev !== 'play') { try { const r = renderer.domElement.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (_) { } } buildTouch(); }
  else if (st === 'end') { scr('endS'); endScreen(); if (document.pointerLockElement) document.exitPointerLock(); }
}
$('again').onclick = () => { if (ROLE === 'host') matchStart(); };
$('back').onclick = () => { if (ROLE === 'host') toLobby(); };
/* pausa e ajustes (o jogo continua para os outros) */
function openPause() { $('pause').classList.add('on'); $('aa').value = LOCAL.aa; if ($('af')) $('af').checked = !!LOCAL.af; if ($('corporal')) $('corporal').checked = !!LOCAL.corporal; if ($('borrao')) $('borrao').checked = LOCAL.borrao !== false; $('hudBtn').style.display = TOUCH ? '' : 'none'; $('sens').value = LOCAL.sens; $('msens').value = LOCAL.msens; $('adsS').value = LOCAL.adsS; $('inv').checked = LOCAL.inv; $('vibOn').checked = LOCAL.vibOn; $('adsHold').checked = LOCAL.adsHold; LOCAL.f = false; }
function closePause() { $('pause').classList.remove('on'); }
$('pbtn').onclick = openPause;
$('pok').onclick = () => { LOCAL.aa = +$('aa').value; if ($('af')) LOCAL.af = $('af').checked; if ($('corporal')) LOCAL.corporal = $('corporal').checked; if ($('borrao')) LOCAL.borrao = $('borrao').checked; LOCAL.sens = +$('sens').value; LOCAL.msens = +$('msens').value; LOCAL.adsS = +$('adsS').value; LOCAL.inv = $('inv').checked; LOCAL.vibOn = $('vibOn').checked; LOCAL.adsHold = $('adsHold').checked; saveCtl(); closePause(); if (!TOUCH) { try { const r = renderer.domElement.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (_) { } } };
/* escolha de kit ao morrer */
let deadShown = false;
function prende() { const cv = renderer.domElement; if (TOUCH || ROLE === 'tv' || document.pointerLockElement === cv || $('pause').classList.contains('on')) return; try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => { }); } catch (_) { } }
function deadUI() {
  const me = H[ME], show = (state === 'play') && me && me.active && !me.alive;
  if (show !== deadShown) {
    deadShown = show; $('dkits').classList.toggle('on', show);
    if (show) { if (document.pointerLockElement) document.exitPointerLock(); $('dkits').innerHTML = '<b>KIT PARA RENASCER</b>' + PROF.kits.map((k, i) => `<button data-k="${i}" class="${i === me.kitI ? 'sel' : ''}">${esc(k.nome)}<small>${WEAP[k.pri.id].name} · ${WEAP[k.sec.id].name}</small></button>`).join(''); }
    else if (state === 'play' && me && me.alive) prende();      // renasceu: a mira volta sozinha; se o navegador recusar, um clique na tela resolve
  }
}
$('dkits').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const i = +b.dataset.k; sendKit(i); $('dkits').querySelectorAll('button').forEach(x => x.classList.toggle('sel', x === b)); prende(); });
setInterval(deadUI, 200);
buildMenu(); scr('menu');


/* ================= MEU SOLDADO: personagem 3D, kits, peças e retículo ================= */
const MS = { r: null, scene: null, cam: null, C: null, gun: null, yaw: .5, dist: 4.4, open: false, tab: 'pers', kit: 0, slot: 'pri', anim: 'mirar' };
function msInit() {
  if (MS.r) return;
  const cv = $('msView');
  MS.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); GFX.output(MS.r, .8);
  MS.scene = new THREE.Scene();
  MS.scene.add(new THREE.HemisphereLight(0xe4ecf4, 0x5a5044, .8));
  const sun = new THREE.DirectionalLight(0xfff1d6, 2); sun.position.set(-3, 5, -4); MS.scene.add(sun);   // de frente para o soldado
  const fl = new THREE.Mesh(new THREE.CircleGeometry(1.4, 32), new THREE.MeshLambertMaterial({ color: 0x3a4230 })); fl.rotation.x = -Math.PI / 2; MS.scene.add(fl);
  MS.cam = new THREE.PerspectiveCamera(30, 1, .1, 50);
  // girar com o dedo / mouse, aproximar com pinça / roda
  let drag = null, pinch = 0;
  cv.addEventListener('pointerdown', e => { drag = { x: e.clientX }; cv.setPointerCapture(e.pointerId); });
  cv.addEventListener('pointermove', e => { if (!drag) return; MS.yaw -= (e.clientX - drag.x) * .012; drag.x = e.clientX; });
  cv.addEventListener('pointerup', () => drag = null); cv.addEventListener('pointercancel', () => drag = null);
  cv.addEventListener('wheel', e => { e.preventDefault(); MS.dist = clamp(MS.dist + e.deltaY * .003, 1.6, 6); }, { passive: false });
  cv.addEventListener('touchmove', e => { if (e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pinch) MS.dist = clamp(MS.dist - (d - pinch) * .01, 1.4, 5); pinch = d; drag = null; } }, { passive: true });
  cv.addEventListener('touchend', () => pinch = 0);
}
function msChar() {
  const id = PROF.char;
  AS.loadChar(id).then(g => {
    if (PROF.char !== id) return;
    if (MS.C) MS.scene.remove(MS.C.g);
    MS.C = AS.makeChar(g, { cor: AS.PCOL[ME % 6] }); MS.C.g.rotation.y = 0; MS.scene.add(MS.C.g); MS.C.play(MS.anim, 0); MS.gunKey = ''; msGun();
  });
}
function msGun() {
  if (!MS.C) return;
  const K = PROF.kits[MS.kit], w = K.pri, key = JSON.stringify(w);
  if (MS.gunKey === key) return; MS.gunKey = key;
  if (MS.gun) MS.C.g.remove(MS.gun);
  const g = gunModel(w.id, AS.partOp('skin', w.skin).c, w, 2); const k = AS.charById(PROF.char).h / 1.8;
  g.position.set(.1, 1.24 * k, -.42); g.scale.setScalar(.95); MS.C.g.add(g); MS.gun = g; MS.gunId = w.id;
}
function msFrame(dt) {
  if (!MS.open || !MS.r) return;
  const cv = $('msView'), w = cv.clientWidth, h = cv.clientHeight;
  if (cv.width !== Math.round(w * Math.min(devicePixelRatio, 2)) || cv.height !== Math.round(h * Math.min(devicePixelRatio, 2))) { MS.r.setPixelRatio(Math.min(devicePixelRatio, 2)); MS.r.setSize(w, h, false); MS.cam.aspect = w / h; MS.cam.updateProjectionMatrix(); }
  const k = AS.charById(PROF.char).h / 1.8;
  MS.cam.position.set(Math.sin(MS.yaw) * -MS.dist, 1.05 * k + (MS.dist < 2 ? .35 : 0), Math.cos(MS.yaw) * -MS.dist); MS.cam.lookAt(0, (MS.dist < 2 ? 1.4 : .95) * k, 0);
  if (MS.C) { MS.C.update(dt); if (MS.gun) { MS.gun.rotation.x = 0; MS.gun.visible = MS.anim !== 'comemorar'; if (MS.C.esq) CORPO.arma(MS.C, MS.C.esq, MS.gun, 0, MS.anim === 'mirar' ? 1 : 0, MS.gunId, k, MS.gun.visible); } }
  GFX.noOcc(() => MS.r.render(MS.scene, MS.cam));
}
function openSoldado() { msInit(); MS.open = true; $('soldado').classList.remove('hide'); msChar(); msRender(); }
function closeSoldado() { MS.open = false; $('soldado').classList.add('hide'); AS.saveProfile(PROF); pushProf(); buildMenu(); }
$('msBtn').onclick = openSoldado; $('msBtn2').onclick = openSoldado; $('msClose').onclick = closeSoldado;
// loja acessível de qualquer tela (menu, sala, pausa, fim de partida)
function openShop() { openSoldado(); MS.tab = 'loja'; msRender(); }
function showCash() { document.querySelectorAll('.shopBtn .cash').forEach(e => e.textContent = AS.money((PROF || AS.loadProfile()).dinheiro | 0)); }
document.querySelectorAll('.shopBtn').forEach(b => b.onclick = () => { gesture(); openShop(); });
showCash(); setInterval(showCash, 1500);
$('msTabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; MS.tab = b.dataset.t; msRender(); });
$('msAnim').onclick = () => { MS.anim = MS.anim === 'mirar' ? 'parado' : MS.anim === 'parado' ? 'andar' : MS.anim === 'andar' ? 'comemorar' : 'mirar'; if (MS.C) MS.C.play(MS.anim, .2); };
function save() { AS.saveProfile(PROF); msGun(); }
function bars(wid, parts) {
  const A = AS.stats(wid, {}), B = AS.stats(wid, parts);
  return AS.BARS.map(([nome, f]) => { const a = clamp(f(A), 0, 1), b = clamp(f(B), 0, 1), d = b - a; return `<div class="bar"><span>${nome}</span><div class="bt"><i style="width:${(a * 100).toFixed(0)}%"></i><b class="${d > .005 ? 'up' : d < -.005 ? 'dn' : ''}" style="width:${(b * 100).toFixed(0)}%"></b></div></div>`; }).join('');
}
function opts(list, cur, attr) { return list.map(([id, nome]) => `<button class="op${id === cur ? ' sel' : ''}" data-${attr}="${id}">${esc(nome)}</button>`).join(''); }
function msRender() {
  document.querySelectorAll('#msTabs button').forEach(b => b.classList.toggle('sel', b.dataset.t === MS.tab));
  const el = $('msBody');
  if (MS.tab === 'pers') {
    el.innerHTML = `<label class="fld">Nome<input class="tx" id="msNome" maxlength="16" value="${esc(PROF.nome)}"></label>
      <div class="grid3">${AS.charsLivres().map(c => `<button class="ch${c.id === PROF.char ? ' sel' : ''}" data-c="${c.id}"><img src="assets/chars/${c.id}.webp" alt=""><b>${c.nome}</b><small style="color:${AS.opOf(c.id).cor};font-weight:700;letter-spacing:1px">${AS.opOf(c.id).papel}</small><small>${esc(c.desc)}</small></button>`).join('')}</div>${(AS.opCSS(), AS.opCard(PROF.char))}
      <div class="st4">${[['Partidas', PROF.stats.partidas], ['Vitórias', PROF.stats.vitorias], ['Abates', PROF.stats.abates], ['Mortes', PROF.stats.mortes], ['Precisão', (PROF.stats.tiros ? Math.round(PROF.stats.acertos / PROF.stats.tiros * 100) : 0) + '%']].map(([a, b]) => `<div><b>${b}</b><span>${a}</span></div>`).join('')}</div>`;
    $('msNome').onchange = e => { PROF.nome = e.target.value.trim().slice(0, 16) || 'Soldado'; save(); };
  } else if (MS.tab === 'loja') {
    AS.shopUI(el, PROF, () => { AS.saveProfile(PROF); });
  } else if (MS.tab === 'kits') {
    const K = PROF.kits[MS.kit], W = K[MS.slot] || K.pri;
    const isW = MS.slot === 'pri' || MS.slot === 'sec';
    let h = `<div class="seg">${PROF.kits.map((k, i) => `<button class="${i === MS.kit ? 'sel' : ''}" data-kit="${i}">${esc(k.nome)}</button>`).join('')}</div>
      <label class="fld">Nome do kit<input class="tx" id="msKn" maxlength="14" value="${esc(K.nome)}"></label>
      <label class="ck"><input type="radio" name="usar" ${PROF.kit === MS.kit ? 'checked' : ''} id="msUse"> Usar este kit na próxima partida</label>
      <div class="seg">${[['pri', 'Principal'], ['sec', 'Secundária'], ['exp', 'Explosivo'], ['tac', 'Complementar']].map(([s, n]) => `<button class="${s === MS.slot ? 'sel' : ''}" data-slot="${s}">${n}</button>`).join('')}</div>`;
    if (isW) {
      const list = (MS.slot === 'pri' ? AS.PRI : AS.SEC).map(id => [id, WEAP[id].name + (AS.owns(PROF, id) ? '' : ' 🔒 ' + AS.money(AS.SHOP.weapons[id]))]);
      h += `<div class="ops">${opts(list, W.id, 'w')}</div>`;
      const ML = AS.mastery(PROF, W.id);
      h += `<div class="prow"><span>Maestria</span><div class="ops"><span class="mast"><b>NÍVEL ${ML.lv}</b> · ${ML.k} abates${ML.ate ? ' · próximo nível com ' + ML.ate : ' · MÁXIMO'}<i style="width:${ML.ate ? Math.round((ML.k - ML.de) / (ML.ate - ML.de) * 100) : 100}%"></i></span></div></div>`;
      AS.WPARTS.concat('skin').forEach(part => {
        if (!AS.partAllowed(W.id, part)) return;
        h += `<div class="prow"><span>${AS.PARTS[part].nome}</span><div class="ops">${AS.PARTS[part].ops.filter(o => AS.opOk(W.id, o)).map(o => `<button class="op${(W[part] || AS.PARTS[part].ops[0].id) === o.id ? ' sel' : ''}" data-part="${part}" data-v="${o.id}">${part === 'skin' ? `<i class="sw" style="background:#${o.c.toString(16).padStart(6, '0')}"></i>` : ''}${esc(o.nome)}${part === 'skin' && AS.skinLock(PROF, W.id, o) ? ' 🔒 ' + AS.skinLock(PROF, W.id, o) : ''}</button>`).join('')}</div></div>`;
      });
      if (WEAP[W.id].scope) h += `<p class="obs">A sniper usa a luneta própria.</p>`;
      if (WEAP[W.id].melee) h += `<p class="obs">Arma branca não leva peças: ataque corpo a corpo, ${WEAP[W.id].dmg} de dano.</p>`;
      else h += `<h4>Números da arma <small>cinza = sem peças · cor = com as peças</small></h4>${bars(W.id, W)}`;
    } else {
      const C = MS.slot === 'exp' ? AS.EXP : AS.TAC;
      h += `<div class="ops col">${Object.entries(C).map(([id, o]) => `<button class="op${K[MS.slot] === id ? ' sel' : ''}" data-x="${id}"><b>${o.nome}</b><small>${o.desc}</small></button>`).join('')}</div>`;
    }
    el.innerHTML = h;
    $('msKn').onchange = e => { K.nome = e.target.value.trim().slice(0, 14) || ('KIT ' + (MS.kit + 1)); save(); msRender(); };
    $('msUse').onchange = () => { PROF.kit = MS.kit; save(); sendKit(MS.kit); };
  } else {
    const X = PROF.cross;
    el.innerHTML = `<div class="xprev" id="xprev">${AS.crossSVG(X)}</div>
      <div class="ops">${opts(AS.CROSS_STYLES, X.style, 'xs')}</div>
      <label class="fld">Cor <span class="row">${['#ffffff', '#7ee06a', '#ffd23a', '#ff4b3e', '#3dd6ff', '#ff4bd8'].map(c => `<button class="swb${X.color === c ? ' sel' : ''}" data-xc="${c}" style="background:${c}"></button>`).join('')}<input type="color" id="xcol" value="${X.color}"></span></label>
      <label class="fld">Tamanho <input type="range" id="xsize" min="10" max="64" value="${X.size}"></label>
      <label class="fld">Espessura <input type="range" id="xthick" min="1" max="6" value="${X.thick}"></label>
      <label class="fld">Espaçamento <input type="range" id="xgap" min="0" max="20" value="${X.gap}"></label>
      <label class="ck"><input type="checkbox" id="xout" ${X.outline ? 'checked' : ''}> Contorno escuro</label>
      <button class="big ghost" id="xreset">PADRÃO</button>`;
    const upd = () => { $('xprev').innerHTML = AS.crossSVG(X); save(); };
    $('xsize').oninput = e => { X.size = +e.target.value; upd(); }; $('xthick').oninput = e => { X.thick = +e.target.value; upd(); }; $('xgap').oninput = e => { X.gap = +e.target.value; upd(); };
    $('xout').onchange = e => { X.outline = e.target.checked; upd(); }; $('xcol').oninput = e => { X.color = e.target.value; upd(); };
    $('xreset').onclick = () => { PROF.cross = Object.assign({}, AS.CROSS_DEF); save(); msRender(); };
  }
}
$('msBody').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const K = PROF.kits[MS.kit], d = b.dataset;
  if (d.c) { PROF.char = d.c; save(); msChar(); }
  else if (d.kit) { MS.kit = +d.kit; MS.gunKey = ''; msGun(); }
  else if (d.slot) MS.slot = d.slot;
  else if (d.w && !AS.owns(PROF, d.w)) { MS.tab = 'loja'; }
  else if (d.part === 'skin' && !AS.skinOk(PROF, K[MS.slot].id, d.v)) { const o = AS.PARTS.skin.ops.find(x => x.id === d.v); if (o && o.p) MS.tab = 'loja'; else { toastMsg('🔒 Libera com ' + AS.skinLock(PROF, K[MS.slot].id, o) + ' desta arma'); return; } }
  else if (d.w) { const sk = K[MS.slot].skin || 'preto'; K[MS.slot] = { id: d.w, sight: 'iron', barrel: 'none', mag: 'std', grip: 'none', skin: AS.skinOk(PROF, d.w, sk) ? sk : 'preto' }; save(); }
  else if (d.part) { K[MS.slot][d.part] = d.v; save(); }
  else if (d.x) { K[MS.slot] = d.x; save(); }
  else if (d.xs) { PROF.cross.style = d.xs; save(); }
  else if (d.xc) { PROF.cross.color = d.xc; save(); }
  else return;
  msRender();
});


/* ================= MODO TV: até 6 na mesma tela, celulares como controle ================= */
const TVMODE = TVM;
let testMode = false, tvPeer = null, tvBroker = false, tvRecon = 0;
const TVPREFIX = 'arena-split-v1-';
const ctrlURL = slot => `${location.href.replace(/[#?].*$/, '').replace(/index\.html$/, '').replace(/tv\.html$/, '')}c.html?s=${room}&p=${slot}`;
function qrSVG(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
function tvStart() {
  ROLE = 'tv'; ME = 0; state = 'lobby';
  H.forEach(p => { p.remote = false; p.prof = null; });
  const saved = store('as-host-room'); if (!room) room = (saved && /^[A-Z0-9]{5}$/.test(saved)) ? saved : randCode();
  tvRender();
  if (typeof Peer === 'undefined') { showWarn('Sem internet: use Shift+T para testar no teclado.'); return; }
  tvPeer = new Peer(TVPREFIX + room, Object.assign({ debug: 1, config: ICE, pingInterval: 4000 }, window.AS_PEER || {}));
  tvPeer.on('open', () => { tvBroker = true; store('as-host-room', room); tvOnlineOpen(); H.forEach(p => { const q = $('q' + (p.i + 1)); if (q) q.innerHTML = qrSVG(ctrlURL(p.i + 1)); }); $('code').textContent = 'CÓDIGO DA SALA: ' + room; showWarn(''); tvRender(); });
  tvPeer.on('error', e => {
    if (e.type === 'unavailable-id') { tvPeer.destroy(); room = randCode(); setTimeout(tvStart, 2500); return; }
    if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { tvBroker = false; showWarn('Servidor de pareamento instável — reconectando… (quem já está conectado continua jogando)'); clearTimeout(tvRecon); tvRecon = setTimeout(() => { try { if (tvPeer.disconnected) tvPeer.reconnect(); } catch (_) { } }, 2000); }
  });
  tvPeer.on('disconnected', () => { tvBroker = false; setTimeout(() => { try { if (tvPeer && tvPeer.disconnected && !tvPeer.destroyed) tvPeer.reconnect(); } catch (_) { } }, 1500); });
  tvPeer.on('connection', c => {
    const slot = +(c.metadata && c.metadata.p);
    if (!(slot >= 1 && slot <= MAXH)) { c.close(); return; }
    const p = H[slot - 1];
    c.on('open', () => {
      if (p.net && p.connected) { try { c.send({ t: 'full', limit: LIMIT }); setTimeout(() => c.close(), 300); } catch (_) { } return; }
      if (!p.connected && H.filter(q => q.connected && !q.net).length >= LIMIT) { try { c.send({ t: 'full', limit: LIMIT }); setTimeout(() => c.close(), 300); } catch (_) { } return; }
      if (p.conn && p.conn !== c) try { p.conn.close(); } catch (_) { }
      p.conn = c; p.connected = true; p.remote = false; p.net = false; p.last = performance.now(); p.seen = null; p.lastQ = 0; p.rtt = 0;
      if (!p.prof) { p.prof = AS.defProfile(); p.prof.char = AS.CHARS[p.i % 6].id; p.name = 'P' + slot; setChar(p, p.prof.char); }
      c.send({ t: 'hi', p: slot, room, limit: LIMIT });
      sfx('pick'); tvConn(p, true);
    });
    c.on('data', d => tvData(p, c, d));
    c.on('close', () => { if (p.conn === c) { p.connected = false; p.conn = null; tvConn(p, false); } });
    c.on('error', () => { });
  });
}
// sala online da TV: quem está longe entra pelo online.html com o mesmo código e joga na própria tela
let tvOnPeer = null, tvOnT = 0;
const onlineURL = () => `${location.href.replace(/[#?].*$/, '').replace(/index\.html$/, '').replace(/tv\.html$/, '')}online.html?sala=${room}`;
function tvOnlineOpen() {
  clearTimeout(tvOnT);
  if (typeof Peer === 'undefined') return;
  if (!loadTurn.done) { loadTurn().then(() => { loadTurn.done = 1; tvOnlineOpen(); }); return; }
  if (tvOnPeer && !tvOnPeer.destroyed) { if (tvOnPeer.disconnected) try { tvOnPeer.reconnect(); } catch (_) { } return; }
  const pr = tvOnPeer = new Peer(OPREFIX + room, Object.assign({ debug: 1, config: ICE, pingInterval: 4000 }, window.AS_PEER || {}));
  pr.on('open', () => { tvOnlineUI(true); });
  pr.on('connection', onIncoming);
  pr.on('error', e => { if (pr !== tvOnPeer) return; if (e.type === 'unavailable-id') { try { pr.destroy(); } catch (_) { } tvOnPeer = null; tvOnT = setTimeout(tvOnlineOpen, 3000); } });
  pr.on('disconnected', () => { tvOnT = setTimeout(() => { try { if (pr === tvOnPeer && pr.disconnected && !pr.destroyed) pr.reconnect(); } catch (_) { } }, 1500); });
  pr.on('close', () => { if (pr === tvOnPeer) { tvOnPeer = null; tvOnT = setTimeout(tvOnlineOpen, 2000); } });
  try { hostRelay(); } catch (_) { }
}
function tvOnlineUI(ok) {
  const el = $('onl'); if (!el || !el.querySelector) return;
  const u = onlineURL();
  el.innerHTML = `<div class="oqr">${qrSVG(u)}</div><div><h3>🌐 JOGAR DE LONGE</h3><p>Quem não está aqui abre <b>${u.replace(/^https?:\/\//, '').replace(/\?.*$/, '')}</b>, toca em <b>ENTRAR</b> e digita o código <b class="cd">${room}</b> — ou lê este QR. Joga na tela do próprio celular, na mesma partida.</p></div>`;
  el.classList.toggle('hide', !ok);
}
function tvData(p, c, d) {
  if (p.conn !== c || !d) return;
  p.last = performance.now();
  if (Array.isArray(d)) {
    p.pdx += clamp(+d[4] || 0, -1.5, 1.5); p.pdy += clamp(+d[5] || 0, -1.5, 1.5);
    const q = d[0] | 0; if (q && q <= p.lastQ) return; p.lastQ = q;
    const fl = d[3] | 0;
    p.inp.mx = clamp(+d[1] || 0, -1, 1); p.inp.my = clamp(+d[2] || 0, -1, 1); p.inp.f = !!(fl & 1); p.inp.sp = !!(fl & 2); p.inp.ah = !!(fl & 4);
    const C = { j: d[6] | 0, r: d[7] | 0, s: d[8] | 0, c: d[9] | 0, a: d[10] | 0, g: d[11] | 0, h: d[12] | 0, t: d[13] | 0, m: d[14] | 0, q: d[16] | 0, e: d[17] | 0, x: d[18] | 0 };
    if (!p.seen) p.seen = Object.assign({}, C);
    p.ctr = C; return;
  }
  if (d.t === 'P') { p.rtt = Math.round(performance.now() - d.ts); return; }
  if (d.t === 'cfg') { p.opt.af = !!d.af; p.opt.aa = clamp(+d.aa || 0, 0, 1); return; }
  if (d.t === 'prof') { p.prof = AS.fixProfile(d.prof); p.name = p.prof.nome || ('P' + (p.i + 1)); if (state === 'lobby' || !p.alive) p.kitI = p.prof.kit; setChar(p, p.prof.char); tvRender(); return; }
  if (d.t === 'kit') { const k = clamp(d.i | 0, 0, 2); if (p.alive && state === 'play') p.nextKit = k; else { p.kitI = k; p.nextKit = -1; } return; }
  if (d.t === 'team') { if (state === 'lobby' && TM()) { p.team = d.v ? 1 : 0; SET.split = 'manual'; saveSet(); tvRender(); } return; }
  if (d.t === 'set') { if (state === 'lobby' && H.find(q => q.connected) === p) { if (d.k === 'mode' && AS.MODES[d.v]) setMode(d.v); else { const R = SETROWS.find(r => r.k === d.k); if (R && d.k !== 'mode' && R.ops().includes(d.v)) { SET[d.k] = d.v; saveSet(); if (d.k === 'map') loadMap(d.v); } } tvRender(); } return; }
  if (d.t === 'again') { if (state === 'end') matchStart(); }
  else if (d.t === 'lobby') { if (state === 'end') toLobby(); }
  else if (d.t === 'mode') { if (state === 'lobby' && AS.MODES[d.m]) { setMode(d.m); tvRender(); } }
  else if (d.t === 'ready') { if (state === 'lobby') { p.ready = !!d.v; tvRender(); tvReadyCheck(); } }
}
function tvReadyCheck() { const on = H.filter(q => q.connected); if (state === 'lobby' && canPlay() && on.length && on.every(q => q.ready)) matchStart(); }
function tvConn(p, joined) {
  if (!joined) p.ready = false;
  if (!joined && p.net && state !== 'lobby') { p.active = false; p.alive = false; p.body.visible = false; if (p.mount) dismount(p); }
  if (joined && TM() && SET.split === 'auto' && state === 'lobby') autoTeams();
  tvRender();
  if (state === 'lobby') return;
  if (state === 'lobby') sendRoster();
  if (joined && !p.active && (p.net || viewers().length < LIMIT)) {
    p.active = true; p.kills = p.deaths = p.shots = p.hits = p.heads = p.zk = 0;
    if (TM()) { const n0 = AG.filter(a => a.active && a.team === 0).length, n1 = AG.filter(a => a.active && a.team === 1).length; p.team = n0 <= n1 ? 0 : 1; }
    if (p.char) p.char.setColor(agColor(p));
    spawn(p, false); note(p, 'VOCÊ ENTROU NA PARTIDA', true);
  }
  if (state === 'play' && !testMode && !H.some(q => q.active && q.connected)) state = 'paused';
  else if (state === 'paused' && H.some(q => q.active && q.connected)) { state = 'countdown'; countT = 3.99; }
}
const viewers = () => H.filter(p => p.active && !p.net && (p.connected || (testMode && p.i === 0) || p.alive !== undefined && p.view));
function tvRender() {
  if (!TVMODE) return;
  H.forEach(p => {
    const s = p.i + 1, card = $('c' + s); if (!card) return;
    card.classList.toggle('ok', p.connected); card.classList.toggle('rd', p.connected && p.ready);
    card.style.setProperty('--c', TM() && p.connected ? AS.TEAMCOL[p.team] : AS.PCOL[p.i]);
    $('st' + s).textContent = p.connected ? (p.net ? '🌐 ONLINE · ' : '') + (p.ready ? 'PRONTO ✓' : 'AJUSTANDO…') + (p.rtt ? ` · ${p.rtt} ms` : '') : (tvPeer && tvPeer.open ? 'LEIA O QR' : 'CONECTANDO…');
    card.querySelector('h2').textContent = p.connected ? p.name : 'JOGADOR ' + s;
    const im = card.querySelector('img'), want = p.connected && p.prof ? `assets/chars/${AS.charById(p.prof.char).id}.webp` : '';
    if (im.dataset.src !== want) { im.dataset.src = want; if (want) im.src = want; im.style.display = want ? 'block' : 'none'; }
  });
  const n = H.filter(p => p.connected && !p.net).length;
  $('limit').textContent = n >= LIMIT ? `Limite deste aparelho: ${LIMIT} jogadores na tela${isTV ? ' (Smart TV). Use um PC ligado na TV para até 6.' : '.'}` : '';
  renderSet();
}
// mensagem de estado para cada celular
let tvSeq = 0;
function tvMsg(p) {
  const w = p.w[p.cur] || { mag: 0, res: 0 }, W = p.st[p.cur] || WEAP.rifle;
  const L = standings(), lead = L.find(a => a !== p);
  const others = H.filter(q => q !== p && q.connected), own = H.find(q => q.connected);
  return {
    t: 's', n: ++tvSeq, st: state === 'menu' ? 'lobby' : state, mode, ab: [Math.ceil(p.ab ? p.ab.q : 0), Math.ceil(p.ab ? p.ab.e : 0), Math.floor(p.ult || 0), p.jamT > 0 ? 1 : 0], dk: p.drone ? 2 : p.droneReady ? 1 : 0, hp: Math.max(0, Math.round(p.hp)), ar: Math.round(p.ar), w: W.name, mag: W.melee ? '' : w.mag, res: W.melee ? '' : w.res, rl: p.rl > 0,
    g: p.expN, gx: AS.EXP[p.expT] ? AS.EXP[p.expT].nome : '', tc: p.tacN, tx: AS.TAC[p.tacT] ? AS.TAC[p.tacT].nome : '', med: p.med, heal: p.healT > 0,
    k: TM() ? (OBJM() ? teamS : teamK)[p.team] : mode === 'coop' ? p.zk : p.kills, ek: TM() ? (OBJM() ? teamS : teamK)[1 - p.team] : lead ? lead.kills : 0, d: p.deaths, al: p.alive, rt: Math.ceil(p.rt), tm: Math.ceil(matchT),
    win: state === 'end' ? (p.won ? 1 : mode === 'coop' ? 0 : -1) : null, oc: others.length > 0, rd: p.ready, ord: others.length > 0 && others.every(q => q.ready), wave, ads: p.ads > .5, cr: p.crouch, rtt: p.rtt, zip: !!p.zip,
    team: p.team, kit: p.nextKit >= 0 ? p.nextKit : p.kitI, own: own === p, nh: H.filter(q => q.connected).length, lim: LIMIT,
    set: { map: MAPID, time: SET.time, kills: SET.kills, bots: SET.bots, diff: SET.diff, split: SET.split }
  };
}
let tvSendT = 0, tvPingT = 0;
function tvNet(dt, now) {
  H.forEach(p => { if (!p.net && p.connected && p.conn && now - p.last > 4000) { p.connected = false; try { p.conn.close(); } catch (_) { } p.conn = null; tvConn(p, false); } });
  tvPingT -= dt; if (tvPingT <= 0) { tvPingT = 1; H.forEach(p => { if (p.conn && !p.net) send(p, { t: 'p', ts: now }); }); if (state === 'lobby') tvRender(); }
  tvSendT -= dt; if (tvSendT <= 0) { tvSendT = .1; H.forEach(p => { if (p.conn && !p.net) send(p, tvMsg(p)); }); }
}
// grade de telas conforme o número de jogadores
let VIEWS = [];
function tvLayout() {
  const V = H.filter(p => p.active && !p.net && (p.connected || (testMode && p.i === 0) || p.alive)).slice(0, LIMIT);
  const key = V.map(p => p.i).join(',');
  if (tvLayout.key === key && tvLayout.w === innerWidth && tvLayout.h === innerHeight) return;
  tvLayout.key = key; tvLayout.w = innerWidth; tvLayout.h = innerHeight;
  const n = V.length, cols = n <= 2 ? 1 : n <= 4 ? 2 : 3, rows = n <= 1 ? 1 : 2;
  const W = innerWidth / cols, Hh = innerHeight / rows;
  VIEWS = V.map((p, k) => { const c = n === 2 ? 0 : k % cols, r = n === 2 ? k : Math.floor(k / cols); return { p, x: c * W, y: r * Hh, w: W, h: Hh }; });
  for (let i = 0; i < MAXH; i++) { const el = $('vp' + i); if (el) el.classList.add('hide'); }
  VIEWS.forEach(v => {
    const el = $('vp' + v.p.i); hudFor(v.p); el.classList.remove('hide');
    Object.assign(el.style, { left: v.x + 'px', top: v.y + 'px', width: v.w + 'px', height: v.h + 'px' });
    el.classList.toggle('sm', n >= 3); el.classList.toggle('xs', n >= 5);
    const asp = v.w / v.h; v.p.cam.aspect = asp; v.p.cam.userData.base = asp > 2.6 ? 46 : asp > 1.9 ? 56 : asp > 1.4 ? 66 : 74; v.p.cam.fov = v.p.cam.userData.base; v.p.cam.far = n >= 5 ? 95 : n >= 3 ? 120 : 200; v.p.cam.updateProjectionMatrix();
  });
  const sc = $('score'); sc.style.top = n <= 1 ? '10px' : (n <= 2 ? '50%' : (100 / rows) + '%'); sc.style.transform = n <= 1 ? 'translateX(-50%)' : 'translate(-50%,-50%)';
  const k = n >= 5 ? .7 : n >= 3 ? .85 : 1; renderer.setPixelRatio(Math.max(.5, pixelRatio * k)); renderer.setSize(innerWidth, innerHeight);
  scene.fog.far = ENV.far * (n >= 5 ? .77 : n >= 3 ? .9 : 1);
  const u = SHADOWS && n > 1; if (u !== SHQ.unica) { SHQ.unica = u; SHQ.feita = 0; if (SHADOWS) GFX.shadowCfg(sun, true, u ? 0 : SHQ.k); }
}
function tvRenderViews(t, dt) {
  tvLayout();
  if (!VIEWS.length) { renderer.setViewport(0, 0, innerWidth, innerHeight); renderer.setScissor(0, 0, innerWidth, innerHeight); renderer.render(scene, menuCam); return; }
  for (const v of VIEWS) {
    const p = v.p;
    syncLocalCam(p, t, dt); drawHUD(p, dt);
    // esconde o próprio corpo só na própria tela
    if (p.char && p.alive) { p.char.setLayer(1); if (p.gun3) p.gun3.traverse(o => o.layers.set(1)); }
    const y = innerHeight - v.y - v.h;
    renderer.setViewport(v.x, y, v.w, v.h); renderer.setScissor(v.x, y, v.w, v.h); tracerFix(p); renderer.render(scene, p.cam);
    if (p.char) { p.char.setLayer(0); if (p.gun3) p.gun3.traverse(o => o.layers.set(0)); }
  }
}
// teclado (Shift+T no lobby): jogador 1 sem celular
addEventListener('keydown', e => {
  if (!TVMODE) return;
  if (e.code === 'KeyF' && state !== 'play') toggleFS();
  const enter = e.code === 'Enter' || e.code === 'NumpadEnter' || e.keyCode === 13;
  if (state === 'lobby') {
    if (e.code === 'KeyT' && e.shiftKey) { testMode = true; H[0].remote = true; if (!H[0].prof) { H[0].prof = AS.loadProfile(); H[0].name = H[0].prof.nome; setChar(H[0], H[0].prof.char); } matchStart(); }
    else if (enter && canPlay()) matchStart();
  } else if (state === 'end') {
    if (enter) matchStart();
    if (e.code === 'Escape' || e.code === 'Backspace' || e.keyCode === 10009 || e.keyCode === 461) toLobby();
  }
});
function toggleFS() { const d = document.documentElement; try { const r = document.fullscreenElement ? document.exitFullscreen() : (d.requestFullscreen || d.webkitRequestFullscreen).call(d); if (r && r.catch) r.catch(() => { }); } catch (_) { } }
if (TVMODE) {
  $('fsBtn').onclick = toggleFS;
  $('goBtn').onclick = () => { if (state === 'lobby' && canPlay()) matchStart(); };
}



/* ================= personalização do HUD (celular) ================= */
// itens editáveis: botões de toque + elementos do HUD (minimapa, vida, munição)
const NOMES = { fire: 'Atirar', fire2: 'Atirar (esquerda)', ads: 'Mira', jump: 'Pular', crouch: 'Agachar', reload: 'Recarregar', exp: 'Explosivo', tac: 'Complementar', heal: 'Curar', swap: 'Trocar arma', w_mini: 'Minimapa', w_hp: 'Vida', w_am: 'Munição e itens', w_kd: 'Nome e placar' };
const WIDG = { w_mini: '.mini', w_hp: '.hpw', w_am: '.amw', w_kd: '.tag' };
if (!TL.h) TL.h = {};
let editing = false, edSel = 'fire', edDrag = null, edBackup = null;
const isW = id => id.startsWith('w_');
function wEl(id) { const h = hudFor(H[ME] || H[0]); return h.h.querySelector(WIDG[id]); }
function applyHudLayout() {
  if (!TOUCH) return;
  Object.keys(WIDG).forEach(id => {
    const el = wEl(id), c = TL.h[id]; if (!el) return;
    if (!c) { el.style.cssText = ''; el.classList.remove('ehide'); return; }
    Object.assign(el.style, { left: (c.x * 100) + '%', top: (c.y * 100) + '%', right: 'auto', bottom: 'auto', transform: `translate(-50%,-50%) scale(${c.s || 1})`, transformOrigin: 'center', opacity: c.op ?? 1 });
    el.classList.toggle('ehide', !!c.hide);
  });
}
function editItems() { return [...TBTN.filter(([id]) => id !== 'fire2' || TL.fire2).map(b => b[0]), ...Object.keys(WIDG)]; }
function itemCenter(id) {
  if (!isW(id)) { const b = TL.b[id]; return { x: (TL.mirror ? 1 - b.x : b.x) * innerWidth, y: b.y * innerHeight, r: Math.max(34, b.s * .6) }; }
  const r = wEl(id).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: Math.max(40, Math.max(r.width, r.height) / 2), box: r };
}
function openEditor() {
  editing = true; edBackup = JSON.stringify(TL);
  $('pause').classList.remove('on'); $('editor').classList.add('on'); $('touch').classList.add('on', 'ed');
  if (state === 'lobby' || state === 'menu') scr('');
  $('vp0').classList.remove('hide'); hudFor(H[ME]); applyHudLayout();
  buildTouch(); edSelect(edSel);
}
function closeEditor(save) {
  if (save) store('as-tlay', JSON.stringify(TL)); else TL = JSON.parse(edBackup);
  editing = false; $('editor').classList.remove('on'); $('touch').classList.remove('ed'); buildTouch(); applyHudLayout();
  if (state === 'lobby' || state === 'menu') { $('vp0').classList.add('hide'); scr('room'); }
}
function cur() { return isW(edSel) ? (TL.h[edSel] || {}) : TL.b[edSel]; }
function edSelect(id) {
  if (!editItems().includes(id)) id = 'fire';
  edSel = id; const c = cur();
  $('touch').querySelectorAll('.tb').forEach(el => el.classList.toggle('sel', el.dataset.id === id));
  Object.keys(WIDG).forEach(w => { const el = wEl(w); if (el) el.classList.toggle('esel', w === id); });
  $('eName').textContent = NOMES[id] || id;
  const sc = isW(id) ? Math.round((c.s || 1) * 100) : Math.round(c.s / (TBTN.find(b => b[0] === id) || [0, 0, 0, 0, 60])[4] * 100);
  $('eSize').value = sc; $('eSizeV').textContent = sc + '%';
  const op = Math.round((c.op ?? (isW(id) ? 1 : TL.op)) * 100); $('eOp').value = op; $('eOpV').textContent = op + '%';
  $('eHide').checked = !!c.hide;
}
function edApply() {
  if (isW(edSel)) applyHudLayout();
  const el = $('touch').querySelector(`.tb[data-id="${edSel}"]`), b = TL.b[edSel];
  if (el && b) { el.style.left = (TL.mirror ? 1 - b.x : b.x) * innerWidth + 'px'; el.style.top = b.y * innerHeight + 'px'; el.style.width = el.style.height = b.s + 'px'; el.style.opacity = b.op ?? ''; el.classList.toggle('hid', !!b.hide); }
}
// garante que um elemento do HUD tenha posição própria antes de mexer nele
function wGrab(id) { if (TL.h[id]) return TL.h[id]; const c = itemCenter(id); TL.h[id] = { x: c.x / innerWidth, y: c.y / innerHeight, s: 1, op: 1 }; applyHudLayout(); return TL.h[id]; }
document.addEventListener('touchstart', e => {
  if (!editing || (e.target.closest && e.target.closest('#epanel'))) return;
  e.preventDefault(); const ch = e.changedTouches[0]; let best = null, bd = 1e9;
  editItems().forEach(id => { const c = itemCenter(id); const inside = c.box ? (ch.clientX >= c.box.left - 10 && ch.clientX <= c.box.right + 10 && ch.clientY >= c.box.top - 10 && ch.clientY <= c.box.bottom + 10) : false; const d = Math.hypot(ch.clientX - c.x, ch.clientY - c.y); if ((inside || d < c.r) && d < bd) { bd = d; best = id; } });
  if (best) { edSelect(best); const c = itemCenter(best); edDrag = { id: best, tid: ch.identifier, ox: ch.clientX - c.x, oy: ch.clientY - c.y }; }
}, { passive: false, capture: true });
document.addEventListener('touchmove', e => {
  if (!editing || !edDrag) return; e.preventDefault();
  for (const ch of e.changedTouches) {
    if (ch.identifier !== edDrag.tid) continue;
    const x = clamp(ch.clientX - edDrag.ox, 10, innerWidth - 10), y = clamp(ch.clientY - edDrag.oy, 10, innerHeight - 10);
    if (isW(edDrag.id)) { const c = wGrab(edDrag.id); c.x = x / innerWidth; c.y = y / innerHeight; }
    else { const b = TL.b[edDrag.id]; b.x = TL.mirror ? 1 - x / innerWidth : x / innerWidth; b.y = y / innerHeight; }
    edApply();
  }
}, { passive: false, capture: true });
document.addEventListener('touchend', () => { edDrag = null; }, { capture: true });
$('eSize').oninput = e => {
  const v = +e.target.value; $('eSizeV').textContent = v + '%';
  if (isW(edSel)) wGrab(edSel).s = v / 100; else TL.b[edSel].s = Math.round((TBTN.find(b => b[0] === edSel) || [0, 0, 0, 0, 60])[4] * v / 100);
  edApply();
};
$('eOp').oninput = e => { const v = +e.target.value; $('eOpV').textContent = v + '%'; if (isW(edSel)) wGrab(edSel).op = v / 100; else TL.b[edSel].op = v / 100; edApply(); };
$('eHide').onchange = e => { if (isW(edSel)) wGrab(edSel).hide = e.target.checked; else TL.b[edSel].hide = e.target.checked; edApply(); };
// setas: ajuste fino (segurar repete)
let nudgeT = 0;
function nudge(dx, dy) {
  const k = 2;
  if (isW(edSel)) { const c = wGrab(edSel); c.x = clamp(c.x + dx * k / innerWidth, 0, 1); c.y = clamp(c.y + dy * k / innerHeight, 0, 1); }
  else { const b = TL.b[edSel]; b.x = clamp(b.x + (TL.mirror ? -dx : dx) * k / innerWidth, 0, 1); b.y = clamp(b.y + dy * k / innerHeight, 0, 1); }
  edApply();
}
document.querySelectorAll('#epad button').forEach(b => {
  const [dx, dy] = b.dataset.d.split(',').map(Number);
  const start = e => { e.preventDefault(); nudge(dx, dy); clearInterval(nudgeT); let n = 0; nudgeT = setInterval(() => { nudge(dx, dy); if (++n > 8) nudge(dx, dy); }, 70); };
  const stop = () => clearInterval(nudgeT);
  b.addEventListener('touchstart', start, { passive: false }); b.addEventListener('mousedown', start);
  ['touchend', 'touchcancel', 'mouseup', 'mouseleave'].forEach(ev => b.addEventListener(ev, stop));
});
$('eReset').onclick = () => {
  if (isW(edSel)) delete TL.h[edSel];
  else { const d = TBTN.find(b => b[0] === edSel); TL.b[edSel] = { x: d[2], y: d[3], s: d[4] }; }
  applyHudLayout(); buildTouch(); edSelect(edSel);
};
$('eResetAll').onclick = () => { TL = { mirror: false, op: .8, fire2: false, b: {}, h: {} }; TBTN.forEach(([id, , x, y, s]) => TL.b[id] = { x, y, s }); applyHudLayout(); buildTouch(); edSelect('fire'); $('eMirror').classList.remove('on'); $('eFire2').classList.remove('on'); };
$('eMirror').onclick = () => { TL.mirror = !TL.mirror; $('eMirror').classList.toggle('on', TL.mirror); buildTouch(); edSelect(edSel); };
$('eFire2').onclick = () => { TL.fire2 = !TL.fire2; $('eFire2').classList.toggle('on', TL.fire2); buildTouch(); edSelect(TL.fire2 ? 'fire2' : edSel); };
$('eSave').onclick = () => closeEditor(true);
$('eCancel').onclick = () => closeEditor(false);
$('eFold').onclick = () => $('epanel').classList.toggle('fold');
$('hudBtn').onclick = openEditor; $('hudBtn2').onclick = openEditor;

/* ================= mira assistida local (toque) ================= */
// reduz a velocidade da mira sobre um alvo e puxa a mira ao apertar MIRA
let snapL = null, lastA = 0;
function localAimFriction() {
  const me = H[ME]; if (!me || !me.alive || !TOUCH || LOCAL.aa <= 0) return 1;
  me.pitch = LOCAL.pitch; me.yaw = LOCAL.yaw;
  for (const t of targets(me)) { const { a, dist } = angleTo(me, t); if (a < Math.max(.035, .8 / dist)) return 1 - .35 * LOCAL.aa; }
  return 1;
}
function localSnapStart() {
  const me = H[ME]; if (!me || !me.alive || !TOUCH || LOCAL.aa <= 0) return;
  me.pitch = LOCAL.pitch; me.yaw = LOCAL.yaw;
  let best = null, ba = .14 * (.5 + LOCAL.aa);
  for (const t of targets(me)) { const { a, dist } = angleTo(me, t); if (a < ba && dist < 70) { ba = a; best = t; } }
  if (best) snapL = { t: best, k: .14 };
}
function localSnap(dt) {
  if (LOCAL.ctr.a !== lastA) { lastA = LOCAL.ctr.a; localSnapStart(); }
  if (LOCAL.ah && !localSnap.ah) localSnapStart(); localSnap.ah = LOCAL.ah;
  if (!snapL) return;
  const me = H[ME]; snapL.k -= dt; const t = snapL.t;
  eye(me, eyeV); const dx = t.x - eyeV.x, dy = t.y - eyeV.y, dz = t.z - eyeV.z;
  const ty = Math.atan2(-dx, -dz), tp = Math.atan2(dy, Math.hypot(dx, dz));
  let d = ty - LOCAL.yaw; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
  const s = Math.min(1, dt * 18 * LOCAL.aa); LOCAL.yaw += d * s; LOCAL.pitch += (tp - LOCAL.pitch) * s;
  if (snapL.k <= 0) snapL = null;
}

/* ================= previsão do meu movimento (convidado) ================= */
// o convidado anda na hora no próprio aparelho e vai corrigindo aos poucos para a posição do anfitrião
const PRED = { vel: new THREE.Vector2(), vy: 0, ground: true, jumpSeen: 0, on: false, vault: null, after: 0 };
const HIST = [];
function predictMe(dt) {
  const me = H[ME], T = target.get(me);
  if (me && T && me.tpSnap) { me.tpSnap = false; me.pos.set(T.x, T.y, T.z); PRED.on = false; HIST.length = 0; }
  if (!me || !T || !me.alive || state !== 'play' || me.zip || me.onLadder || me.droneC || me.dashing) { PRED.on = false; if (T) me.pos.lerp(tmpV.set(T.x, T.y, T.z), Math.min(1, dt * 18)); PRED.jumpSeen = LOCAL.ctr.j; return; }
  if (!PRED.on) { PRED.on = true; HIST.length = 0; PRED.cx = PRED.cz = 0; PRED.vel.copy(me.vel); PRED.vy = 0; PRED.ground = true; PRED.jumpSeen = LOCAL.ctr.j; }
  if (me.mount) { // a cavalo: prevê o cavalo e corrige devagar para o anfitrião
    const h = me.mount; let mx = LOCAL.mx, my = LOCAL.my; const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
    if (h.kind === 'moto') { my = Math.max(my, -.4); mx *= .6; }
    const spd = hspd(h, LOCAL.sp || my > .85) * (me.ads > .5 ? .55 : 1), s = Math.sin(LOCAL.yaw), c = Math.cos(LOCAL.yaw);
    let jmp = false; if (LOCAL.ctr.j !== PRED.jumpSeen) { PRED.jumpSeen = LOCAL.ctr.j; jmp = true; }
    if (!PRED.horse || PRED.horse !== h) { PRED.horse = h; h.pos.set(T.x, T.y, T.z); }
    horseMove(h, dt, (c * mx - s * my) * spd, (-s * mx - c * my) * spd, jmp);
    const err = Math.hypot(T.x - h.pos.x, T.z - h.pos.z);
    if (err > 4) h.pos.set(T.x, T.y, T.z); else { const k = Math.min(1, dt * (err > 1.5 ? 4 : 1.5)); h.pos.x += (T.x - h.pos.x) * k; h.pos.z += (T.z - h.pos.z) * k; if (!h.ground) h.pos.y += (T.y - h.pos.y) * Math.min(1, dt * 4); }
    me.pos.copy(h.pos); me.vel.copy(h.vel); me.ground = h.ground; PRED.vel.copy(h.vel);
    return;
  }
  PRED.horse = null;
  const W = me.st[me.cur] || WEAP.rifle;
  let mx = LOCAL.mx, my = LOCAL.my; const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  const sprint = LOCAL.sp && my > .4 && me.ads < .3 && !LOCAL.f && me.healT <= 0;
  const spd = CFG.speed * (sprint ? 1.6 : 1) * (me.crouch ? .5 : 1) * (me.ads > .5 ? .6 : 1) * (me.healT > 0 ? .4 : 1) * (W.slow || 1) * (AS.gearFx(PROF).speed) * (me.flag ? .9 : 1) * (me.inf ? 1.2 : 1) * (me.spK || 1);
  const s = Math.sin(LOCAL.yaw), c = Math.cos(LOCAL.yaw), wx = (c * mx - s * my) * spd, wz = (-s * mx - c * my) * spd;
  const acc = PRED.ground ? 42 : me.chute ? 30 : 11, ddx = wx - PRED.vel.x, ddz = wz - PRED.vel.y, dl = Math.hypot(ddx, ddz), stp = acc * dt;
  if (me.slideT > 0) PRED.vel.copy(me.vel); else if (dl <= stp) PRED.vel.set(wx, wz); else { PRED.vel.x += ddx / dl * stp; PRED.vel.y += ddz / dl * stp; }
  if (PRED.vault) {
    if (stepVault(me, PRED.vault, dt)) { me.ground = false; PRED.vel.set(0, 0); PRED.vy = 0; return; }
    const V = PRED.vault; PRED.vault = null; PRED.ground = true; PRED.vy = 0; PRED.vel.set(V.dx * CFG.speed * .8, V.dz * CFG.speed * .8); PRED.after = .35;
  }
  if (LOCAL.ctr.j !== PRED.jumpSeen) { PRED.jumpSeen = LOCAL.ctr.j; if (PRED.ground && !me.crouch) { const D = vaultDir(me, LOCAL.yaw, mx, my), V = D && planVault(me, D[0], D[1]); if (V) { PRED.vault = V; stepVault(me, V, dt); return; } } PRED.jbuf = .14; }
  PRED.coy = PRED.ground ? .12 : (PRED.coy || 0) - dt; PRED.jbuf = (PRED.jbuf || 0) - dt;
  if (PRED.jbuf > 0 && (PRED.ground || PRED.coy > 0) && PRED.vy <= .1) { PRED.jbuf = 0; PRED.coy = 0; PRED.vy = CFG.jump; PRED.ground = false; }
  PRED.after = Math.max(0, (PRED.after || 0) - dt);
  PRED.vy -= CFG.gravity * dt; if (me.chute) PRED.vy = Math.max(PRED.vy, -4.5);
  const P = { pos: me.pos, vel: PRED.vel };
  me.pos.x += PRED.vel.x * dt; me.pos.z += PRED.vel.y * dt; me.pos.y += PRED.vy * dt;
  if (PRED.newSnap) {
    PRED.newSnap = false; let h = null;
    for (let i = HIST.length - 1; i >= 0; i--) if (HIST[i][0] <= PRED.ack) { h = HIST[i]; break; }
    if (h) { const ex = T.x - h[1], ez = T.z - h[2], e = Math.hypot(ex, ez); if (e > 3) { me.pos.x = T.x; me.pos.z = T.z; HIST.length = 0; PRED.cx = PRED.cz = 0; } else if (e > .18) { PRED.cx = ex; PRED.cz = ez; } else PRED.cx = PRED.cz = 0; }
    else if (Math.hypot(T.x - me.pos.x, T.z - me.pos.z) > 3) { me.pos.x = T.x; me.pos.z = T.z; }
  }
  { const k = Math.min(1, dt * 8), cx = (PRED.cx || 0) * k, cz = (PRED.cz || 0) * k; me.pos.x += cx; me.pos.z += cz; PRED.cx = (PRED.cx || 0) - cx; PRED.cz = (PRED.cz || 0) - cz; for (const h of HIST) { h[1] += cx; h[2] += cz; } }
  const gh = collide(P, CFG.r, me.crouch ? 1.2 : 1.8);
  if (me.pos.y <= gh) { me.pos.y = gh; PRED.vy = 0; PRED.ground = true; } else if (PRED.ground && me.pos.y - gh < .5 && PRED.vy <= 0) { me.pos.y = gh; PRED.vy = 0; } else if (me.pos.y > gh + .05) PRED.ground = false;
  // altura: só corrige quando muito diferente (rampas, quedas)
  const ey = Math.abs(T.y - me.pos.y);
  if (ey > 2.5) me.pos.y = T.y; else if (!PRED.ground && ey > .6 && PRED.after <= 0) me.pos.y += (T.y - me.pos.y) * Math.min(1, dt * 4);
  HIST.push([LOCAL.seq, me.pos.x, me.pos.z]); if (HIST.length > 120) HIST.shift();
  me.vel.copy(PRED.vel); me.ground = PRED.ground;
}

// ---- simulação rápida só com bots (equilíbrio das armas) ----
const KST = {}, UST = {};
function balanceSim(sec, nb = 6) {
  ROLE = 'host'; ME = 0; H.forEach(p => { p.connected = false; p.active = false; });
  SET.bots = Math.min(5, nb); mode = 'ffa'; SET.kills = 9999; SET.time = 99999; SET.diff = 'dificil';
  resetMatch(); state = 'play';
  const dt = 1 / 30;
  for (let t = 0; t < sec; t += dt) {
    AG.forEach(p => { if (p.active && p.alive) UST[p.cur] = (UST[p.cur] || 0) + dt; if (p.bot && p.active && !p.alive && p.rt < .05) { const K = p.prof.kits[p.kitI]; K.pri.id = pick(AS.PRI); K.sec.id = pick(AS.SEC); } });
    AG.forEach(p => { if (p.active) { p.body.position.copy(p.pos); p.body.rotation.y = p.yaw; p.body.updateMatrixWorld(true); } });
    AG.forEach(p => updatePlayer(p, dt)); separateAgents(); updThrown(dt); updMines(dt, t); updFires(dt, t);
    PICK.forEach(k => { if (!k.active && !k.dead) { k.t -= dt; if (k.t <= 0) { k.active = true; } } });
  }
  const out = {}; Object.keys(UST).forEach(w => { const n = WEAP[w] ? WEAP[w].name : w; out[n] = { min: +(UST[w] / 60).toFixed(1), abates: KST[n] || 0, porMin: +((KST[n] || 0) / (UST[w] / 60)).toFixed(2) }; });
  Object.keys(KST).forEach(n => { if (!out[n]) out[n] = { abates: KST[n] }; });
  return out;
}

/* ================= retransmissão pela internet (quando a ligação direta falha) =================
   Cliente MQTT mínimo sobre WebSocket (servidores públicos gratuitos). Cada sala usa tópicos próprios:
   arenasplit/v4/SALA/h  → mensagens para o anfitrião     arenasplit/v4/SALA/c/ID → mensagens para um convidado */
const BROKERS = window.AS_BROKERS || ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt'];
const TOPIC = r => 'arenasplit/v4/' + r;
const enc = new TextEncoder(), dec = new TextDecoder();
function mqttStr(s) { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b]; }
function mqttLen(n) { const o = []; do { let d = n % 128; n = Math.floor(n / 128); if (n > 0) d |= 128; o.push(d); } while (n > 0); return o; }
function mqttPkt(type, body) { return new Uint8Array([type, ...mqttLen(body.length), ...body]); }
class Emit { constructor() { this.h = {}; } on(e, f) { (this.h[e] = this.h[e] || []).push(f); } emit(e, ...a) { (this.h[e] || []).forEach(f => { try { f(...a); } catch (x) { console.error(x); } }); } }
class Mqtt extends Emit {
  constructor() { super(); this.ws = null; this.ok = false; this.subs = new Set(); this.bi = 0; this.buf = new Uint8Array(0); this.pid = 1; this.dead = false; this.connect(); }
  connect() {
    if (this.dead) return;
    const url = BROKERS[this.bi % BROKERS.length];
    let ws; try { ws = new WebSocket(url, ['mqtt']); } catch (e) { this.bi++; setTimeout(() => this.connect(), 1000); return; }
    ws.binaryType = 'arraybuffer'; this.ws = ws; this.ok = false;
    const to = setTimeout(() => { if (!this.ok) { try { ws.close(); } catch (_) { } } }, 6000);
    ws.onopen = () => {
      const id = 'as' + Math.random().toString(36).slice(2, 12);
      ws.send(mqttPkt(0x10, [...mqttStr('MQTT'), 4, 2, 0, 40, ...mqttStr(id)]));
    };
    ws.onmessage = e => this.read(new Uint8Array(e.data));
    ws.onclose = () => { clearTimeout(to); const was = this.ok; this.ok = false; clearInterval(this.ping); if (this.dead) return; if (!was) this.bi++; this.emit('down'); setTimeout(() => this.connect(), was ? 500 : 1200); };
    ws.onerror = () => { };
  }
  read(chunk) {
    const b = new Uint8Array(this.buf.length + chunk.length); b.set(this.buf); b.set(chunk, this.buf.length);
    let i = 0;
    while (i < b.length) {
      let mul = 1, len = 0, j = i + 1, byte;
      do { if (j >= b.length) { this.buf = b.slice(i); return; } byte = b[j++]; len += (byte & 127) * mul; mul *= 128; } while (byte & 128);
      if (j + len > b.length) { this.buf = b.slice(i); return; }
      const type = b[i] >> 4, body = b.subarray(j, j + len);
      if (type === 2) { this.ok = true; this.subs.forEach(t => this.subNow(t)); this.ping = setInterval(() => { try { this.ws.send(new Uint8Array([0xC0, 0])); } catch (_) { } }, 20000); this.emit('up'); }
      else if (type === 3) { const tl = (body[0] << 8) | body[1], topic = dec.decode(body.subarray(2, 2 + tl)); let p = 2 + tl; if ((b[i] >> 1) & 3) p += 2; try { this.emit('msg', topic, JSON.parse(dec.decode(body.subarray(p)))); } catch (_) { } }
      i = j + len;
    }
    this.buf = new Uint8Array(0);
  }
  subNow(t) { const id = this.pid++ & 65535 || 1; try { this.ws.send(mqttPkt(0x82, [id >> 8, id & 255, ...mqttStr(t), 0])); } catch (_) { } }
  sub(t) { this.subs.add(t); if (this.ok) this.subNow(t); }
  pub(t, obj) { if (!this.ok) return false; try { this.ws.send(mqttPkt(0x30, [...mqttStr(t), ...enc.encode(JSON.stringify(obj))])); return true; } catch (_) { return false; } }
  end() { this.dead = true; clearInterval(this.ping); try { this.ws.close(); } catch (_) { } }
}
// conexão virtual com a mesma cara de uma conexão do PeerJS (open, send, on data/close)
class RelayConn extends Emit {
  constructor(mq, outTopic, wrap, metadata) { super(); this.mq = mq; this.out = outTopic; this.wrap = wrap; this.metadata = metadata; this.open = false; this.relay = true; this.peerConnection = null; }
  send(d) { if (this.open) this.mq.pub(this.out, this.wrap(d)); }
  close() { if (!this.open) return; this.mq.pub(this.out, this.wrap({ t: '__bye' })); this.open = false; this.emit('close'); }
}
/* --- anfitrião: escuta convidados pela retransmissão --- */
let hostMq = null; const relayConns = new Map();
function hostRelay() {
  if (hostMq || typeof WebSocket === 'undefined') return;
  hostMq = new Mqtt();
  const room0 = room; hostMq.sub(TOPIC(room0) + '/h');
  hostMq.on('msg', (topic, m) => {
    if (!m || !m.f || topic !== TOPIC(room0) + '/h') return;
    let c = relayConns.get(m.f);
    if (m.d && m.d.t === '__hello') {
      if (c && c.open) { c.open = false; c.emit('close'); }
      c = new RelayConn(hostMq, TOPIC(room0) + '/c/' + m.f, d => ({ d }), m.d.md || {});
      relayConns.set(m.f, c);
      onIncoming(c); c.open = true; c.emit('open'); return;
    }
    if (!c || !c.open) { if (m.d && m.d.t !== '__bye') hostMq.pub(TOPIC(room0) + '/c/' + m.f, { d: { t: '__reset' } }); return; }
    if (m.d && m.d.t === '__bye') { c.open = false; c.emit('close'); relayConns.delete(m.f); return; }
    c.emit('data', m.d);
  });
}
/* --- convidado: entra pela retransmissão --- */
let cliMq = null;
function relayJoin(again) {
  if (cliMq) cliMq.end();
  const mq = cliMq = new Mqtt(), cid = clientUID + Math.random().toString(36).slice(2, 6);
  const c = new RelayConn(mq, TOPIC(room) + '/h', d => ({ f: cid, d }), {});
  mq.sub(TOPIC(room) + '/c/' + cid);
  $('joinMsg').textContent = 'Entrando pela retransmissão da internet…';
  let helloT = 0, tries = 0;
  const hello = () => { if (c.open) return; if (++tries > 8) { again(1500, 'A sala não respondeu pela retransmissão.'); mq.end(); return; } mq.pub(TOPIC(room) + '/h', { f: cid, d: { t: '__hello', md: { v: 4, uid: clientUID, prof: AS.loadProfile() } } }); helloT = setTimeout(hello, 2500); };
  mq.on('up', () => { clearTimeout(helloT); tries = 0; setTimeout(hello, 300); });
  mq.on('msg', (topic, m) => {
    if (!m || !m.d) return;
    if (m.d.t === '__reset' || m.d.t === '__bye') { if (c.open) { c.open = false; c.emit('close'); } return; }
    if (!c.open) { c.open = true; clearTimeout(helloT); c.emit('open'); }
    c.emit('data', m.d);
  });
  c.on('open', () => { hostConn = c; joinFails = 0; showWarn(''); relayMode = true; });
  c.on('data', d => NETLAG ? setTimeout(() => clientData(d), NETLAG / 2) : clientData(d));
  c.on('close', () => { if (hostConn === c) { hostConn = null; showWarn('Conexão com o anfitrião caiu. Reconectando…'); joinT = setTimeout(() => relayJoin(again), 1500); } });
}
let relayMode = false;
// diagnóstico da conexão do convidado: atraso real e se passa direto ou por servidor de retransmissão
setInterval(() => {
  if (ROLE !== 'client' || !H[ME]) return;
  const me = H[ME];
  if (relayMode) { me.netk = 'relé MQTT (lento)'; return; }
  const pc = hostConn && hostConn.peerConnection; if (!pc || !pc.getStats) return;
  pc.getStats().then(st => {
    let pair = null, loc = {}, rem = {};
    st.forEach(r => { if (r.type === 'transport' && r.selectedCandidatePairId) pair = st.get(r.selectedCandidatePairId); });
    if (!pair) st.forEach(r => { if (r.type === 'candidate-pair' && r.state === 'succeeded' && (r.nominated || r.selected)) pair = r; });
    if (!pair) return;
    loc = st.get(pair.localCandidateId) || {}; rem = st.get(pair.remoteCandidateId) || {};
    if (pair.currentRoundTripTime) me.rtt = Math.round(pair.currentRoundTripTime * 1000);
    me.netk = loc.candidateType === 'relay' || rem.candidateType === 'relay' ? 'via servidor' : 'direto';
  }).catch(() => { });
}, 2000);


/* ================= gráficos: céu, sombras e qualidade (v5) ================= */
// Baixo: leve para TV fraca · Médio: céu + sombra simples · Alto: sombras de verdade · Ultra: sombras nítidas e mais resolução
const GFXQ = ['auto', 'baixo', 'medio', 'alto', 'ultra'], GFXN = { auto: 'AUTOMÁTICO', baixo: 'BAIXO', medio: 'MÉDIO', alto: 'ALTO', ultra: 'ULTRA' };
let gfxPick = GFXQ.includes(store('as-gfx')) ? store('as-gfx') : 'auto';
const AUTO0 = isTV ? 'baixo' : LOWGFX ? 'medio' : 'alto';      // ponto de partida e teto do automático (ultra só por escolha)
let autoN = null; try { autoN = JSON.parse(store('as-gfxauto')); } catch (_) { } if (!autoN || autoN.de !== AUTO0 || !GFXQ.includes(autoN.q)) autoN = { de: AUTO0, q: AUTO0, quedas: 0 };
const gfxLevel = () => gfxPick !== 'auto' ? gfxPick : autoN.q;
const skyMat = GFX.skyMat;                          // céu, ambiente e exposição de cada mapa: tabela ENVS em gfx-core.js
const sky = new THREE.Mesh(new THREE.SphereGeometry(120, 24, 12), skyMat);
sky.frustumCulled = false; sky.renderOrder = 900;      // por último entre os opacos: só paga onde nada tapou
 sky.castShadow = sky.receiveShadow = false;
sky.onBeforeRender = (r, s, cam) => { sky.position.copy(cam.position); sky.updateMatrixWorld(); };
scene.add(sky);
scene.add(sun.target);
const SUNDIR = new THREE.Vector3(.5, .7, .3).normalize();
let SHADOWS = false, gfxApplied = '';
const BLOBG = new THREE.CircleGeometry(.5, 16), BLOBM = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .32, depthWrite: false });
function gfxEnv(map) { // ao carregar mapa (map = true refaz a grade de oclusão) e ao trocar a qualidade
  const q = gfxLevel(), E = (MAPS[MAPID] || {}).env; if (!E) return;
  GFX.env(MAPID, E, map ? OBS : null, RAMPS, CFG.half); SUNDIR.copy(skyMat.uniforms.sunDir.value); ENV.far = GFX.fogFar;
  LAMPS.forEach(L => { L.intensity = (L.userData.k === undefined ? 1.2 : L.userData.k) * GFX.lampK(); });
  sky.visible = q !== 'baixo'; DN.base = { far: ENV.far }; DN.k = -1;
}
function applyGfx(force) {
  const q = gfxLevel(); if (!force && gfxApplied === q) return; gfxApplied = q; GFX.setLevel(q); CORPO.nivel();
  const sh = q === 'alto' || q === 'ultra';
  if (sh !== SHADOWS || force) {
    SHADOWS = sh; renderer.shadowMap.enabled = sh; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  GFX.shadowCfg(sun, sh, SHQ.k); SHQ.feita = 0;
  shadowFlags(); bumpApply();
  AG.forEach(a => { if (a.blob) a.blob.visible = !sh && q !== 'baixo' && a.body.visible; });
  prMax = Math.min(devicePixelRatio || 1, q === 'ultra' ? 2 : q === 'alto' ? 1.5 : q === 'medio' ? (TOUCH ? 1 : 1.25) : .9);
  const wasPost = POST.on;
  POST.on = sh && !isTV && ROLE !== 'tv' && renderer.capabilities.isWebGL2 && !window.__noPost;
  if (wasPost && !POST.on) postFree();
  GFX.setPost(POST.on);                                 // com pós, a curva entra só no passe final
  const v = $('vig'); if (v) v.style.display = q === 'baixo' || POST.on ? 'none' : '';
  gfxEnv(); degraus(); mdlNivel();
}
/* ---------- controlador de qualidade ----------
   PERF.Controle decide (gfx-perf.js); aqui se aplica o degrau. Automático: resolução, SSAO, MSAA, sombra, distância e, no fim da
   escada, o nível. Escolha manual: só a resolução. O nível só volta a subir fora da partida (refazer os materiais custa um engasgo). */
let CTL = null, ESCADA = [], DEGRAU = null, nivelT = 0;
function degraus() { ESCADA = gfxPick === 'auto' ? PERF.ESCADAS[gfxApplied] : PERF.manual(gfxApplied); CTL = new PERF.Controle({ n: ESCADA.length, lim: LOWGFX ? 21 : 19.5 }); degrau(0); }
function degrau(g) {
  const e = DEGRAU = ESCADA[g], ao = POST.on && (gfxApplied === 'ultra' || !TOUCH) && !!e.ao, ms = POST.on && !TOUCH && !!e.msaa;
  if (POST.on && (ao !== POST.ao || ms !== POST.msaa)) postFree(); POST.ao = ao; POST.msaa = ms; PERF.raio = e.det; PERF.lod = e.lod; SHQ.passo = e.passo;
  if (SHQ.k !== e.sombra) { SHQ.k = e.sombra; SHQ.feita = 0; if (SHADOWS && !SHQ.unica) GFX.shadowCfg(sun, true, SHQ.k); }
  pixelRatio = Math.max(Math.min(.5, prMax), prMax * e.res); resize(); if (ROLE === 'tv') tvLayout.key = '';
}
function qualidade(ms, now) {
  if (!GFX.fila.livre && FRAMES % 30 === 0 && (MDL.ok || !MDL.vem) && now > 3000 && !AG.some(a => a.active && a.charId && !a.char) && (state !== 'menu' || now > 9000)) GFX.libera();      // já dá para jogar: começam as texturas grandes
  if (window.__bancada || !CTL || state !== 'play' || document.hidden) { if (CTL && CTL.L.length) CTL.zera(3); return; }
  const a = CTL.quadro(ms); if (!a) return;
  if (a.motivo !== 'fundo') { degrau(a.g); return; }
  const k = GFXQ.indexOf(autoN.q); if (gfxPick !== 'auto' || k <= 1 || a.ms < 27 || now - nivelT < 25000) return;
  nivelT = now; autoN.q = GFXQ[k - 1]; autoN.quedas++; store('as-gfxauto', JSON.stringify(autoN)); applyGfx(true); gfxUI();
}
// fim de partida: se sobrou desempenho no nível reduzido, tenta de novo o de cima (no máximo 2 vezes por aparelho)
function nivelSobe() { if (gfxPick !== 'auto' || autoN.q === AUTO0 || autoN.quedas > 2 || !CTL || CTL.g || CTL.t < 60 || CTL.ms > CTL.bom) return; autoN.q = GFXQ[GFXQ.indexOf(autoN.q) + 1]; store('as-gfxauto', JSON.stringify(autoN)); applyGfx(true); gfxUI(); }
// relevo nas superfícies (alto/ultra): a própria textura serve de mapa de relevo, sem textura extra
function bumpApply() {
  // v16: o relevo passou para o próprio material (GMat em gfx-core.js usa o desenho como relevo só enquanto não há mapa normal)
}
const SHSMALL = [], _shv = new THREE.Vector3(), _shc = new THREE.Vector3(); let shTick = 0;
function shadowNear(cam) { if (shTick++ % 15) return; _shc.setFromMatrixPosition(cam.matrixWorld); for (const o of SHSMALL) o.castShadow = _shv.setFromMatrixPosition(o.matrixWorld).distanceToSquared(_shc) < 196; }
function shadowFlags() {
  const on = SHADOWS;
  MAPG.traverse(o => { if (o.isMesh) { o.castShadow = on && !o.userData.semSombra && !o.userData.emLote && !o.material.transparent && !o.material.isMeshBasicMaterial && o.geometry.type !== 'PlaneGeometry' && o.geometry.type !== 'RingGeometry'; o.receiveShadow = on; } });
  if (ground) ground.receiveShadow = on; PERF.sombra(MAPG, on);
  // itens pequenos (munição, armas no chão, cones) só projetam sombra perto da câmera: longe ela não se vê e custa uma chamada cada
  SHSMALL.length = 0; if (on) MAPG.traverse(o => { if (!o.isMesh || !o.castShadow || o.isInstancedMesh) return; const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); o.getWorldScale(_shv); if (g.boundingSphere.radius * Math.max(_shv.x, _shv.y, _shv.z) < 1.1) SHSMALL.push(o); });
  AG.forEach(a => { if (a.char) a.char.g.traverse(o => { if (o.isMesh || o.isSkinnedMesh) o.castShadow = on; }); });
}
// sombra acompanha a câmera de cada tela (alinhada à grade para não tremer)
const SHQ = { k: 0, passo: 1, unica: false, feita: 0 };      // k = tamanho, passo = de quantos em quantos quadros (controlador)
const _rr = renderer.render.bind(renderer);
renderer.render = (sc, cam) => {
  PERF.novaVista(); if (sc === scene) PERF.cam = cam; if (cam && cam.isCamera && sc === scene) { PERF.encheLotes(sc, cam); if (!cam.parent) cam.updateMatrixWorld(); PERF.encheFolhas(cam); }
  if (SHADOWS && cam && cam.isCamera && sc === scene && !GFX.CINE.espelhando) {
    if (SHQ.unica) { if (SHQ.feita !== FRAMES) { SHQ.feita = FRAMES; GFX.shadowTudo(sun, CFG.half); shadowNear(cam); renderer.shadowMap.needsUpdate = true; } }      // tela dividida: um passe de sombra para todas as telas
    else if (!SHQ.feita || FRAMES - SHQ.feita >= SHQ.passo) { SHQ.feita = FRAMES; GFX.shadowFollow(sun, cam); shadowNear(cam); renderer.shadowMap.needsUpdate = true; }
  }
  _rr(sc, cam);
};
/* ================= pós-processamento (níveis ALTO e ULTRA, fora da TV) =================
   A cena é desenhada num alvo HDR; depois: brilho (bloom) em cadeia de reduções, sombra de contato (SSAO) em meia
   resolução, e um passe final com curva de cinema (ACES), correção de cor, vinheta e nitidez. */
var POST_READY = false;
const POST = { on: false, ao: false, w: 0, h: 0, rt: null, mips: [], aoRT: null, cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), scene: new THREE.Scene(), quad: null, t: 0 };
const PVS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
POST.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); POST.quad.frustumCulled = false; POST.scene.add(POST.quad);
const pmat = (frag, uni) => new THREE.ShaderMaterial({ uniforms: uni, vertexShader: PVS, fragmentShader: frag, depthTest: false, depthWrite: false });
POST.mBright = pmat(`uniform sampler2D t; uniform vec2 px; uniform float expo; varying vec2 vUv;
  void main(){ vec3 c = vec3(0.); for (int i = 0; i < 4; i++) { vec2 o = vec2(i < 2 ? -1. : 1., mod(float(i), 2.) < .5 ? -1. : 1.); c += texture2D(t, vUv + o * px).rgb; } c *= .25;
    c = max(c, 0.) * expo; float l = max(c.r, max(c.g, c.b)); c *= smoothstep(1.3, 3.2, l); gl_FragColor = vec4(min(c, vec3(8.)), 1.); }`, { expo: { value: 1 }, t: { value: null }, px: { value: new THREE.Vector2() } });
POST.mDown = pmat(`uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
  void main(){ vec3 c = texture2D(t, vUv).rgb * .4; c += (texture2D(t, vUv + vec2(-1.5, -1.5) * px).rgb + texture2D(t, vUv + vec2(1.5, -1.5) * px).rgb + texture2D(t, vUv + vec2(-1.5, 1.5) * px).rgb + texture2D(t, vUv + vec2(1.5, 1.5) * px).rgb) * .15; gl_FragColor = vec4(c, 1.); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
POST.mAO = pmat(`uniform sampler2D tDepth; uniform mat4 invProj; uniform vec2 pscale; uniform float seed; varying vec2 vUv;
  vec3 vp(vec2 uv){ float d = texture2D(tDepth, uv).x; vec4 v = invProj * vec4(uv * 2. - 1., d * 2. - 1., 1.); return v.xyz / v.w; }
  float hsh(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
  void main(){
    float d0 = texture2D(tDepth, vUv).x; if (d0 > .99995) { gl_FragColor = vec4(1.); return; }
    vec3 p = vp(vUv); float z = -p.z; if (z < .55 || z > 55.) { gl_FragColor = vec4(1.); return; }
    vec3 n = normalize(cross(dFdx(p), dFdy(p)));
    float R = .75, occ = 0., a0 = hsh(gl_FragCoord.xy) * 6.2832 + seed;
    vec2 rr = R * pscale / z;
    for (int i = 0; i < 9; i++) { float fi = float(i), a = a0 + fi * 2.39996, r = sqrt((fi + .5) / 9.);
      vec3 v = vp(vUv + vec2(cos(a), sin(a)) * r * rr) - p; float d2 = dot(v, v);
      occ += max(dot(v, n) - .06 - .022 * z, 0.) / (d2 + .05) * step(d2, R * R * 1.6); }
    float ao = clamp(1. - occ * .2, 0., 1.); ao = mix(ao, 1., smoothstep(18., 34., z));
    gl_FragColor = vec4(vec3(ao), 1.); }`, { tDepth: { value: null }, invProj: { value: new THREE.Matrix4() }, pscale: { value: new THREE.Vector2() }, seed: { value: 0 } });
POST.mFinal = pmat(`uniform sampler2D t, b0, b1, b2, b3, b4, tAO; uniform vec2 px, apx; uniform sampler2D tVol; uniform vec2 vpx; uniform float useVol; uniform float bloom, expo, useAO, sat, time, night, corporal; varying vec2 vUv0;
  ${GFX.CINE.BORRAO}
  ${GFX.CURVE}
  void main(){
    vec2 cq = vUv0 - .5, vUv = .5 + cq * (1. + corporal * .34 * dot(cq, cq)) / (1. + corporal * .17);      // lente aberta: o centro (mira) não sai do lugar
    vec3 c = max(texture2D(t, vUv).rgb, 0.);                                      // luz linear, sem curva
    vec3 nb = (texture2D(t, vUv + vec2(px.x, 0.)).rgb + texture2D(t, vUv - vec2(px.x, 0.)).rgb + texture2D(t, vUv + vec2(0., px.y)).rgb + texture2D(t, vUv - vec2(0., px.y)).rgb) * .25;
    c *= clamp(1. + .22 * (c - nb) / (c + nb + .02), .85, 1.15);                  // nitidez proporcional: não estoura borda clara
    c = borrado(t, vUv, c, px);
    if (useAO > .5) { float ao = (texture2D(tAO, vUv + apx * vec2(.5, .5)).r + texture2D(tAO, vUv + apx * vec2(-.5, .5)).r + texture2D(tAO, vUv + apx * vec2(.5, -.5)).r + texture2D(tAO, vUv + apx * vec2(-.5, -.5)).r
        + texture2D(tAO, vUv + apx * vec2(1.5, 0.)).r + texture2D(tAO, vUv + apx * vec2(-1.5, 0.)).r + texture2D(tAO, vUv + apx * vec2(0., 1.5)).r + texture2D(tAO, vUv + apx * vec2(0., -1.5)).r) * .125;
      float lit = smoothstep(.12, .9, dot(c, vec3(.2126, .7152, .0722)) * expo);  // onde bate sol a oclusão quase não pesa
      c *= mix(mix(.42, .8, lit), 1., ao); }
    if (useVol > .5) c += (texture2D(tVol, vUv + vpx * vec2(.9, .4)).rgb + texture2D(tVol, vUv + vpx * vec2(-.4, .9)).rgb + texture2D(tVol, vUv + vpx * vec2(-.9, -.4)).rgb + texture2D(tVol, vUv + vpx * vec2(.4, -.9)).rgb
        + texture2D(tVol, vUv + vpx * vec2(2.1, -.6)).rgb + texture2D(tVol, vUv + vpx * vec2(.6, 2.1)).rgb + texture2D(tVol, vUv + vpx * vec2(-2.1, .6)).rgb + texture2D(tVol, vUv + vpx * vec2(-.6, -2.1)).rgb) * .125;      // luz no ar
    vec3 b = texture2D(b0, vUv).rgb * .22 + texture2D(b1, vUv).rgb * .26 + texture2D(b2, vUv).rgb * .24 + texture2D(b3, vUv).rgb * .18 + texture2D(b4, vUv).rgb * .1;
    c = gfxCurve(c * expo + b * bloom);                                           // única curva do quadro, a mesma dos níveis sem pós
    c *= 1. - dot(cq, cq) * .5; c *= 1. - corporal * smoothstep(.16, .52, dot(cq, cq)) * .85;                                  // vinheta
    c = mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
    c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .016; // grão: tira faixas do degradê
    gl_FragColor = vec4(c, 1.); }`, { t: { value: null }, b0: { value: null }, b1: { value: null }, b2: { value: null }, b3: { value: null }, b4: { value: null }, tAO: { value: null }, px: { value: new THREE.Vector2() }, apx: { value: new THREE.Vector2() },
  tVol: { value: null }, vpx: { value: new THREE.Vector2() }, useVol: { value: 0 }, ...GFX.CINE.uBorrao,
  corporal: { value: 0 }, bloom: { value: .16 }, expo: { value: 1 }, useAO: { value: 0 }, sat: { value: 1 }, time: { value: 0 }, night: { value: 0 } });
POST.mFinal.vertexShader = POST.mFinal.vertexShader.replace(/vUv/g, 'vUv0');
function postFree() { if (POST.rt) { POST.rt.depthTexture && POST.rt.depthTexture.dispose(); POST.rt.dispose(); POST.rt = null; } POST.mips.forEach(m => m.dispose()); POST.mips.length = 0; if (POST.aoRT) { POST.aoRT.dispose(); POST.aoRT = null; } if (POST.volRT) { POST.volRT.dispose(); POST.volRT = null; } POST.w = 0; }
function postSize() {
  const sz = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(8, sz.x | 0), h = Math.max(8, sz.y | 0);
  if (POST.rt && POST.w === w && POST.h === h && !!POST.aoRT === POST.ao) return;
  postFree(); POST.w = w; POST.h = h;
  const dt = new THREE.DepthTexture(w, h); dt.type = THREE.UnsignedIntType; dt.minFilter = dt.magFilter = THREE.NearestFilter;
  POST.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, depthTexture: dt, samples: POST.msaa ? 4 : 0 });
  let mw = w, mh = h;
  for (let k = 0; k < 5; k++) { mw = Math.max(2, mw >> 1); mh = Math.max(2, mh >> 1); POST.mips.push(new THREE.WebGLRenderTarget(mw, mh, { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false })); }
  if (POST.ao) POST.aoRT = new THREE.WebGLRenderTarget(Math.max(2, w >> 1), Math.max(2, h >> 1), { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
}
function postPass(mat, target) { POST.quad.material = mat; renderer.setRenderTarget(target); _rr(POST.scene, POST.cam); }
function postRender(cam, dt) {
  const cine = !DEGRAU || DEGRAU.cine !== 0, me = H[ME], pr = renderer.getPixelRatio();
  GFX.CINE.ar(scene, cam, sun, hemi, performance.now() / 1000, innerHeight * pr, !renderer.capabilities.isWebGL2 || gfxApplied === 'baixo' ? 0 : POST.on ? (cine ? 1600 : 700) : cine ? 350 : 0);
  if (!POST.on) { renderer.render(scene, cam); return; }
  postSize(); GFX.CINE.reflexo(renderer, scene, cam, POST.w, POST.h, cine, gfxApplied === 'ultra' ? 1 : 2); POST.t += dt || 0; POST.mBright.uniforms.expo.value = POST.mFinal.uniforms.expo.value = GFX.exposure;
  renderer.setRenderTarget(POST.rt); renderer.render(scene, cam);
  let src = POST.rt.texture, sw = POST.w, sh = POST.h;
  POST.mips.forEach((m, k) => { const M = k ? POST.mDown : POST.mBright; M.uniforms.t.value = src; M.uniforms.px.value.set(1 / sw, 1 / sh); postPass(M, m); src = m.texture; sw = m.width; sh = m.height; });
  const F = POST.mFinal.uniforms;
  if (POST.ao && POST.aoRT) { const A = POST.mAO.uniforms; A.tDepth.value = POST.rt.depthTexture; A.invProj.value.copy(cam.projectionMatrixInverse); A.pscale.value.set(cam.projectionMatrix.elements[0] * .5, cam.projectionMatrix.elements[5] * .5); A.seed.value = 0; postPass(POST.mAO, POST.aoRT); F.tAO.value = POST.aoRT.texture; F.apx.value.set(1 / POST.aoRT.width, 1 / POST.aoRT.height); }
  const vol = cine && GFX.CINE.ligado.volume; F.useVol.value = vol ? 1 : 0;
  if (vol) { if (!POST.volRT) POST.volRT = new THREE.WebGLRenderTarget(Math.max(2, POST.w / 3 | 0), Math.max(2, POST.h / 3 | 0), { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    postPass(GFX.CINE.volume(sun, cam, POST.rt.depthTexture), POST.volRT); F.tVol.value = POST.volRT.texture; F.vpx.value.set(1 / POST.volRT.width, 1 / POST.volRT.height); }
  GFX.CINE.borrao(cam, POST.rt.depthTexture, dt || .016, cine && LOCAL.borrao !== false && !!(me && me.active && me.alive), me && me.ads || 0);
  F.corporal.value = LOCAL.corporal ? 1 : 0;
  F.useAO.value = POST.ao && POST.aoRT ? 1 : 0; F.t.value = POST.rt.texture; F.px.value.set(1 / POST.w, 1 / POST.h); F.time.value = POST.t % 100; F.night.value = skyMat.uniforms.night.value;
  for (let k = 0; k < 5; k++) F['b' + k].value = POST.mips[k].texture;
  postPass(POST.mFinal, null);
}
POST_READY = true;
function blobFor(a) {
  if (a.blob) return a.blob;
  a.blob = new THREE.Mesh(BLOBG, BLOBM); a.blob.rotation.x = -Math.PI / 2; a.blob.renderOrder = 1; scene.add(a.blob); return a.blob;
}
function gfxUI() {
  const b = $('gfxBtn'); if (b) b.textContent = '🎨 GRÁFICOS: ' + GFXN[gfxPick] + (gfxPick === 'auto' ? ' (' + GFXN[gfxLevel()] + ')' : '');
  const s = $('gfxSel'); if (s && s.options) { if (!s.options.length) s.innerHTML = GFXQ.map(q => `<option value="${q}">${GFXN[q]}${q === 'auto' ? '' : q === 'baixo' ? ' · mais leve' : q === 'ultra' ? ' · PC forte' : ''}</option>`).join(''); s.value = gfxPick; }
}
setTimeout(() => { gfxUI(); const b = $('gfxBtn'); if (b) b.onclick = () => { cycleGfx(1); gfxUI(); }; const s = $('gfxSel'); if (s && s.options) s.onchange = () => { gfxPick = s.value; store('as-gfx', gfxPick); applyGfx(true); gfxUI(); }; }, 0);
function cycleGfx(dir = 1) { gfxPick = GFXQ[(GFXQ.indexOf(gfxPick) + dir + GFXQ.length) % GFXQ.length]; store('as-gfx', gfxPick); applyGfx(true); return gfxPick; }

/* ---------- FAVELA: morro em 3 níveis, becos, casas, lajes e escadarias · combate em localidade ---------- */
TX.brick = tex(128, 128, (g, w, h) => { noise(g, w, h, '#a85a34', 26, 900); g.fillStyle = 'rgba(70,40,25,.55)'; for (let y = 0; y < h; y += 16) { g.fillRect(0, y, w, 3); for (let x = (y / 16 % 2) * 16; x < w; x += 32) g.fillRect(x, y, 3, 16); } for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(${150 + Math.random() * 60 | 0},${70 + Math.random() * 30 | 0},40,.35)`; g.fillRect(Math.random() * w, Math.random() * h, 12, 10); } });
TX.paint = tex(128, 128, (g, w, h) => { noise(g, w, h, '#eeeeea', 16, 1600); const gr = g.createLinearGradient(0, h * .7, 0, h); gr.addColorStop(0, 'rgba(60,45,30,0)'); gr.addColorStop(1, 'rgba(60,45,30,.35)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 6; i++) { g.fillStyle = 'rgba(90,70,50,.12)'; g.fillRect(Math.random() * w, 0, 3 + Math.random() * 4, h * Math.random()); } });
TX.slab = tex(128, 128, (g, w, h) => { noise(g, w, h, '#8f8b82', 22, 2200); g.strokeStyle = 'rgba(0,0,0,.15)'; g.lineWidth = 2; g.strokeRect(0, 0, w, h); });
TX.br = tex(64, 44, (g, w, h) => { g.fillStyle = '#1a9b3c'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd400'; g.beginPath(); g.moveTo(w / 2, 4); g.lineTo(w - 5, h / 2); g.lineTo(w / 2, h - 4); g.lineTo(5, h / 2); g.closePath(); g.fill(); g.fillStyle = '#1f3f94'; g.beginPath(); g.arc(w / 2, h / 2, h * .25, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(w / 2, h / 2 + 7, h * .32, Math.PI * 1.22, Math.PI * 1.78); g.stroke(); });
TX.br.wrapS = TX.br.wrapT = THREE.ClampToEdgeWrapping; TX.br.repeat.set(1, 1);
const PAINTS = [0xe48aa0, 0x8fd1c4, 0xf2d36b, 0x8fb4e8, 0xf0a868, 0xc9e08a, 0xd8d0c4, 0xb89ad8, 0x7fc8e0, 0xe8e2d0];
Object.assign(MMF, {
  brick: () => surf('tijolo', { map: TX.brick, tile: [2.2, 1.4] }),
  laje: () => surf('concreto', { map: TX.slab, tile: 3 }),
  asfalto: () => surf('asfalto', {}), terra: () => surf('terra', { color: 0x8a6848 }), calc: () => surf('concreto_piso', {}),
  tankB: () => lam({ color: 0x2f6fb4 }), rebar: () => lam({ color: 0x6a4a34 }), glassD: () => lam({ color: 0x1c2228 }),
  brf: () => lam({ map: TX.br, side: THREE.DoubleSide }), rubble: () => lam({ color: 0x8a7a6a }), burnt: () => lam({ color: 0x2a2420 }),
  goal: () => lam({ color: 0xf2f2ee }), wire: () => new THREE.LineBasicMaterial({ color: 0x151515 }),
  cl0: () => lam({ color: 0xd63a3a, side: THREE.DoubleSide }), cl1: () => lam({ color: 0x3a7ad6, side: THREE.DoubleSide }), cl2: () => lam({ color: 0xf2e24a, side: THREE.DoubleSide }), cl3: () => lam({ color: 0xffffff, side: THREE.DoubleSide }), cl4: () => lam({ color: 0x3ab86a, side: THREE.DoubleSide })
});
PAINTS.forEach((c, i) => { MMF['paint' + i] = () => surf('reboco', { map: TX.paint, color: c, tile: 3.5 }); });
const FAV_SP = [[-28, 31, 0], [0, 31, 0], [28, 31, 0], [21, 19, 0], [-14, 15.5, 0], [-30, 10.6, 3], [30, 10.6, 3], [6, 10.6, 3], [-20, 2.25, 3], [22, 2.25, 3], [-29, -12.6, 6], [29, -12.6, 6], [-6, -12.6, 6], [-21, -21.3, 6], [21, -21.3, 6], [-24, -33, 6], [24, -33, 6],
  [-40, 31, 0], [40, 31, 0], [-38, 15.5, 0], [38, 15.5, 0], [-38, 42.8, 0], [36, 42.8, 0], [-40, 10.6, 3], [40, 2.25, 3], [-40, -21.4, 6], [40, -12.6, 6], [-8, -42.8, 6], [12, -42.8, 6]];
// caminhos dos moradores: [x, z, y]
const FAV_NODES = (() => { const N = []; const lane = (z, y, x0 = -41, x1 = 41, st = 4.5) => { for (let x = x0; x <= x1; x += st) N.push([x, z, y]); };
  lane(29, 0); lane(32, 0); lane(15.5, 0); lane(42.8, 0, -41, 41, 6); lane(10.6, 3); lane(2.25, 3); lane(-12.5, 6); lane(-21.4, 6); lane(-33, 6); lane(-42.8, 6, -41, 41, 6);
  [-24.5, 0, 23.5, -35.5, 35.5].forEach(x => { N.push([x, 13, 0], [x, 17, 0], [x, 21.5, 0]); }); return N; })();
function buildFavela() {
  const H = CFG.half, rr = rng(7777), R = (a, b) => a + rr() * (b - a), pickR = a => a[rr() * a.length | 0];
  const wires = [], roofs = [];
  // contorno: prédios altos de tijolo fechando o morro
  [[0, -H - .5, H * 2 + 2, 1, 12], [0, H + .5, H * 2 + 2, 1, 7], [-H - .5, 0, 1, H * 2, 10], [H + .5, 0, 1, H * 2, 10]].forEach(([x, z, w, d, h], i) => ARQ.casario(box(x, z, w, d, h, MM('brick')), ['z+', 'z-', 'x+', 'x-'][i], ['tijolo', 'tijolo', 'tijolo', 0xb98f86, 0x9db0a4, 0xc7ae7c, 0x9aa6b4], { terreo: i === 1 ? 'mix' : 'cego' }));
  // níveis do morro (o topo deles é o chão): nível 1 em y=3, nível 2 em y=6
  const T1 = box(0, .5, H * 2, 23, 3, MM('laje')), T2 = box(0, -(10.8 + H) / 2, H * 2, H - 10.8, 6, MM('laje')); // sobrepõe um pouco o nível 1 para não abrir fresta entre os dois
  T1.userData.o.terrain = T2.userData.o.terrain = true;
  ARQ.patamar(T1, 'z+', [[-26, -23], [-1.6, 1.6], [22, 25], [-37, -34], [34, 37]]); ARQ.patamar(T2, 'z+', [[-15, -12], [-1.6, 1.6], [12, 15], [-41, -38], [38, 41]]);
  // escadarias entre os níveis
  [[-26, -23], [-1.6, 1.6], [22, 25], [-37, -34], [34, 37]].forEach(([a, b]) => ramp(a, b, 12, 19, 'z', 3, 0, MM('laje')));
  [[-15, -12], [-1.6, 1.6], [12, 15], [-41, -38], [38, 41]].forEach(([a, b]) => ramp(a, b, -11, -4, 'z', 6, 3, MM('laje'), { base: 3 }));
  // corrimão das escadarias (não segura ninguém, só enfeite)
  [[-26, -23], [-1.6, 1.6], [22, 25]].forEach(([a, b]) => { ARQ.esconde(box(a - .05, 15.5, .06, 7, .06, M.metal, 2.0, false)); ARQ.esconde(box(b + .05, 15.5, .06, 7, .06, M.metal, 2.0, false)); });

  const ferro = m => { ARQ.vergalhao(m.position.x, m.position.y - m.scale.y / 2, m.position.z, m.scale.y); ARQ.esconde(m); };
  const tanque = (tk, r, h) => { ARQ.caixaDagua([tk.position.x, tk.position.y - h / 2, tk.position.z], r, h); ARQ.esconde(tk); };
  // casa: paredes com porta e janelas, laje em cima (dá para andar), às vezes 2º andar e escada
  function fHouse(x0, x1, z0, z1, y0, front, opt = {}) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, h = 2.8;
    const mat = opt.mat || (rr() < .38 ? MM('brick') : MM('paint' + (rr() * PAINTS.length | 0)));
    const along = s => (s[0] === 'z' ? w : d);
    const door = (s, c) => ({ c: c !== undefined ? c : clamp(R(1, along(s) - 1), 1, along(s) - 1), w: 1.15, y0: 0, y1: 2.2 });
    const win = (s) => ({ c: R(.9, along(s) - .9), w: .95, y0: 1.0, y1: 1.9 });
    const back = front === 'z+' ? 'z-' : 'z+';
    const gaps = { 'z-': [], 'z+': [], 'x-': [], 'x+': [] };
    const broken = opt.broken !== undefined ? opt.broken : rr() < .26, hs = { 'z-': h, 'z+': h, 'x-': h, 'x+': h };
    if (broken) { const bs = pickR(['x-', 'x+', back]); hs[bs] = R(.7, 1.5); }
    gaps[front].push(opt.wide ? { c: w / 2, w: Math.min(w - 1, 3.4), y0: 0, y1: 2.3 } : door(front));
    if (opt.through || rr() < .45) gaps[back].push(door(back)); else if (rr() < .7) gaps[back].push(win(back));
    ['x-', 'x+'].forEach(s => { const r = rr(); if (r < .3 && !opt.noSideDoor) gaps[s].push(door(s)); else if (r < .75) gaps[s].push(win(s)); });
    const gz = k => hs[k] < h ? [] : gaps[k], V = o => ({ out: o, int: mat.tg.t === 'tijolo' ? 0xa88f80 : 0xb5b0a4 });
    wallLine(x0, z0, x1, z0, hs['z-'], mat, gz('z-'), y0, .25, V(-1)); wallLine(x0, z1, x1, z1, hs['z+'], mat, gz('z+'), y0, .25, V(1));
    wallLine(x0, z0 + .125, x0, z1 - .125, hs['x-'], mat, gz('x-'), y0, .25, V(-1)); wallLine(x1, z0 + .125, x1, z1 - .125, hs['x+'], mat, gz('x+'), y0, .25, V(1));
    ARQ.cantos(x0, x1, z0, z1, y0, hs, mat);
    const top = y0 + h + .22;
    if (broken) {
      // laje caída pela metade, entulho e marca de fogo
      const half = rr() < .5 ? [z0, cz] : [cz, z1];
      box(cx, (half[0] + half[1]) / 2, w + .2, half[1] - half[0] + .1, .22, MM('laje'), y0 + h); roofs.push([x0, x1, half[0], half[1], top]);
      const oz = half[0] === z0 ? (cz + z1) / 2 : (z0 + cz) / 2;
      for (let k = 0; k < 5; k++) ARQ.entulho(box(cx + R(-w / 3, w / 3), oz + R(-d / 5, d / 5), R(.4, 1.1), R(.4, 1), R(.2, .55), MM(rr() < .5 ? 'rubble' : 'laje'), y0));
      box(cx + R(-w / 4, w / 4), oz, R(1.2, 2.2), R(1.2, 2), .5, MM('laje'), y0, true).rotation.set(R(-.25, .25), R(0, 3), R(.15, .4));
      ARQ.esconde(box(cx, cz, w - .4, d - .4, .02, MM('burnt'), y0 + .01, false)); ARQ.piso('queim', cx - w * .15, cz, .9, 1, y0); ARQ.piso('queim', cx + w * .2, cz + d * .12, .8, 2.4, y0);
      ['z-', 'z+', 'x-', 'x+'].forEach(k => { if (hs[k] < h && rr() < .7) { const hz = k[0] === 'z' ? (k === 'z-' ? z0 : z1) : cz, hx = k[0] === 'x' ? (k === 'x-' ? x0 : x1) : cx; ARQ.entulho(box(hx + R(-.6, .6), hz + R(-.6, .6), R(.5, 1.1), R(.5, 1.1), R(.3, .7), MM('rubble'), y0)); } });
    } else { ARQ.laje(box(cx, cz, w + .2, d + .2, .22, MM('laje'), y0 + h)); ARQ.forro(x0 + .125, x1 - .125, z0 + .125, z1 - .125, y0 + h); roofs.push([x0, x1, z0, z1, top]); }
    // vergalhões nos cantos da laje
    if (rr() < .6) [[x0 + .1, z0 + .1], [x1 - .1, z0 + .1], [x0 + .1, z1 - .1], [x1 - .1, z1 - .1]].forEach(([x, z]) => ferro(box(x, z, .05, .05, R(.4, .9), MM('rebar'), top, false)));
    // dentro: mesa / armário (cobertura)
    if (w > 4 && rr() < .7) ARQ.movel(box(cx + R(-.8, .8), cz + R(-.6, .6), R(.9, 1.4), R(.6, .9), .85, M.plank, y0));
    if (rr() < .4) ARQ.movel(box(x0 + .45, cz, .5, R(1, 1.8), 1.7, MM('paint' + (rr() * PAINTS.length | 0)), y0), 0x7a6a55);
    // 2º andar na metade da frente (a laje de trás vira terraço)
    if (!broken && (opt.floor2 || (rr() < .32 && w > 4.4))) {
      const fz0 = front === 'z+' ? cz : z0, fz1 = front === 'z+' ? z1 : cz, h2 = 2.6, y2 = top;
      const g2 = { 'z-': [], 'z+': [], 'x-': [], 'x+': [] };
      g2[front].push({ c: w / 2, w: 1.1, y0: 1.0, y1: 1.9 }); g2[back].push({ c: R(1, w - 1), w: 1.1, y0: 0, y1: 2.15 });
      const m2 = rr() < .5 ? MM('brick') : mat;
      wallLine(x0, fz0, x1, fz0, h2, m2, g2['z-'], y2, .22, V(-1)); wallLine(x0, fz1, x1, fz1, h2, m2, g2['z+'], y2, .22, V(1));
      wallLine(x0, fz0 + .11, x0, fz1 - .11, h2, m2, [], y2, .22, V(-1)); wallLine(x1, fz0 + .11, x1, fz1 - .11, h2, m2, [], y2, .22, V(1)); ARQ.cantos(x0, x1, fz0, fz1, y2, { 'z-': h2, 'z+': h2, 'x-': h2, 'x+': h2 }, m2); ARQ.forro(x0 + .11, x1 - .11, fz0 + .11, fz1 - .11, y2 + h2);
      box(cx, (fz0 + fz1) / 2, w + .2, fz1 - fz0 + .2, .2, MM('laje'), y2 + h2);
      roofs.push([x0, x1, fz0, fz1, y2 + h2 + .2]);
      if (rr() < .6) { const tz = (fz0 + fz1) / 2; const tk = new THREE.Mesh(new THREE.CylinderGeometry(.55, .6, .9, 12), MM('tankB')); tk.position.set(cx + R(-1, 1), y2 + h2 + .65, tz); MAPG.add(tk); STATIC.push(tk); tanque(tk, .55, .9); }
    } else if (rr() < .45) { // caixa d'água na laje
      const tx = cx + R(-w / 4, w / 4), tz = cz + R(-d / 4, d / 4);
      const tk = new THREE.Mesh(new THREE.CylinderGeometry(.55, .6, .9, 12), MM('tankB')); tk.position.set(tx, top + .45, tz); MAPG.add(tk); STATIC.push(tk); tanque(tk, .55, .9);
      OBS.push({ x0: tx - .55, x1: tx + .55, z0: tz - .55, z1: tz + .55, b: top, t: top + .9 });
    }
    // escada para a laje
    if (!broken && (opt.ladder || rr() < .42)) { const lz = back === 'z+' ? z1 + .125 : z0 - .125; ladder(clamp(cx + R(-w / 3, w / 3), x0 + .6, x1 - .6), lz, back, top, y0); }
    // fios entre lajes
    wires.push(new THREE.Vector3(x0 + .1, top + R(.4, 1.6), z0 + .1), new THREE.Vector3(x1 - .1, top + R(.4, 1.6), z1 - .1));
  }
  // prédio de vários andares com escada por dentro (rampa ao longo da parede do fundo)
  function predio(x0, x1, z0, z1, y0, floors, front, obra) {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, fh = 3;
    const mat = obra ? MM('brick') : MM(rr() < .5 ? 'brick' : 'paint' + (rr() * PAINTS.length | 0));
    const bz = front === 'z+' ? z0 : z1, sgn = front === 'z+' ? 1 : -1, V = o => ({ out: o, int: mat.tg.t === 'tijolo' ? 0xa88f80 : 0xb5b0a4 }); // parede do fundo (onde fica a rampa)
    for (let f = 0; f < floors; f++) {
      const y = y0 + f * fh, wins = n => Array.from({ length: n }, (_, k) => ({ c: (k + .5) * (w / n), w: 1.1, y0: 1, y1: 2 }));
      const fg = f === 0 ? [{ c: w / 2, w: 1.3, y0: 0, y1: 2.3 }] : wins(3);
      const side = [{ c: d / 2, w: 1, y0: 1, y1: 2 }];
      if (!obra || f === 0) {
        wallLine(x0, z0, x1, z0, fh, mat, front === 'z-' ? fg : wins(2), y, .25, V(-1)); wallLine(x0, z1, x1, z1, fh, mat, front === 'z+' ? fg : wins(2), y, .25, V(1)); ARQ.cantos(x0, x1, z0, z1, y, { 'z-': fh, 'z+': fh, 'x-': fh, 'x+': fh }, mat);
        wallLine(x0, z0 + .125, x0, z1 - .125, fh, mat, f === 0 && rr() < .5 ? [{ c: d / 2, w: 1.1, y0: 0, y1: 2.2 }] : side, y, .25, V(-1)); wallLine(x1, z0 + .125, x1, z1 - .125, fh, mat, side, y, .25, V(1));
      } else {
        [[x0 + .2, z0 + .2], [x1 - .2, z0 + .2], [x0 + .2, z1 - .2], [x1 - .2, z1 - .2], [cx, z0 + .2], [cx, z1 - .2]].forEach(([x, z]) => box(x, z, .4, .4, fh, MM('calc'), y));
        wallLine(x0, z0, x1, z0, .9, mat, [], y, .2); wallLine(x0, z1, x1, z1, .9, mat, [], y, .2);
      }
      // rampa para o andar de cima, encostada no fundo
      const rz0 = front === 'z+' ? bz + .2 : bz - 1.55, rz1 = rz0 + 1.35;
      ramp(x0 + 1, x0 + 6, rz0, rz1, 'x', y, y + fh, MM('laje'), { base: y, susp: true, corrimao: [front === 'z+' ? -1.31 : -.04] });
      // piso de cima com o vão da rampa
      const sy = y + fh - .22;
      if (front === 'z+') { box(cx, (rz1 + .05 + z1) / 2, w + .2, z1 - rz1 - .05 + .1, .22, MM('laje'), sy); box((x0 + 6.2 + x1) / 2, (z0 + rz1) / 2, x1 - x0 - 6.2, rz1 - z0, .22, MM('laje'), sy); }
      else { box(cx, (z0 + rz0 - .05) / 2, w + .2, rz0 - .05 - z0 + .1, .22, MM('laje'), sy); box((x0 + 6.2 + x1) / 2, (rz0 + z1) / 2, x1 - x0 - 6.2, z1 - rz0, .22, MM('laje'), sy); }
      if (front === 'z+') ARQ.forro(x0 + .2, x1 - .2, rz1 + .1, z1 - .2, sy); else ARQ.forro(x0 + .2, x1 - .2, z0 + .2, rz0 - .1, sy);
      // cobertura dentro: sofá, mesa, entulho
      if (rr() < .8) ARQ[obra ? 'entulho' : 'movel'](box(cx + R(0, w / 3), cz - sgn * R(0, d / 5), R(1, 1.6), R(.6, .9), .85, obra ? MM('rubble') : M.plank, y));
      if (rr() < .5) ARQ[obra ? 'entulho' : 'movel'](box(x1 - .7, cz, .6, R(1.2, 2), 1.1, obra ? MM('laje') : MM('paint' + (rr() * PAINTS.length | 0)), y), obra ? null : 0x7a6a55);
    }
    const top = y0 + floors * fh;
    wallLine(x0, z0, x1, z0, .9, mat, [], top, .2); wallLine(x0, z1, x1, z1, .9, mat, [], top, .2); wallLine(x0, z0 + .1, x0, z1 - .1, .9, mat, [], top, .2); wallLine(x1, z0 + .1, x1, z1 - .1, .9, mat, [], top, .2);
    roofs.push([x0, x1, z0, z1, top]);
    if (!obra) { const tk = new THREE.Mesh(new THREE.CylinderGeometry(.6, .65, 1, 12), MM('tankB')); tk.position.set(x1 - 1.2, top + .5, cz); MAPG.add(tk); STATIC.push(tk); tanque(tk, .6, 1); OBS.push({ x0: x1 - 1.8, x1: x1 - .6, z0: cz - .6, z1: cz + .6, b: top, t: top + 1 }); }
    else for (let k = 0; k < 8; k++) ferro(box(x0 + .2 + k * (w - .4) / 7, z0 + .2, .05, .05, 1.2, MM('rebar'), top, false));
  }
  // fileira de casas com becos entre elas, pulando os trechos livres
  function row(xa, xb, z0, z1, y0, front, skip = []) {
    let x = xa;
    while (x < xb - 3.5) {
      const blocked = skip.find(([a, b]) => x < b && x + 4 > a);
      if (blocked) { x = blocked[1] + R(.8, 1.6); continue; }
      let w = R(4.2, 6.4); const nb = skip.find(([a]) => a > x && a < x + w + .6); if (nb) w = Math.min(w, nb[0] - x - .8);
      if (x + w > xb) w = xb - x; if (w < 3.4) { x += w + 1; continue; }
      fHouse(x, x + w, z0, z1, y0, front);
      x += w + R(1.7, 2.6); // beco
    }
  }
  /* nível 0: rua, casas e campinho */
  const asf = new THREE.Mesh(new THREE.PlaneGeometry(H * 2, 7.6), MM('asfalto')); asf.rotation.x = -Math.PI / 2; asf.position.set(0, .02, 30.2); MAPG.add(asf);
  for (let x = -H + 2; x < H; x += 5) box(x, 30.2, 2.2, .12, .02, MM('goal'), .02, false); // faixa da rua
  box(0, 26.3, H * 2, .25, .18, MM('calc'), 0, false);                                     // meio-fio
  row(-H + .6, 8, 19.6, 25.4, 0, 'z+', [[-37.6, -33.4], [-26.6, -22.4], [-7.4, 2.2]]);
  row(33.4, H - .6, 19.6, 25.4, 0, 'z+', [[33, 37.6]]);
  fHouse(-6.5, -2.6, 19.6, 25.4, 0, 'z+', { wide: true, noSideDoor: true }); // birosca (bar com balcão)
  box(-4.55, 24.3, 3.2, .5, 1.05, M.plank, 0);
  // campinho de terra com traves e alambrado baixo
  const tr = new THREE.Mesh(new THREE.PlaneGeometry(21, 12), MM('terra')); tr.rotation.x = -Math.PI / 2; tr.position.set(21, .03, 19.2); MAPG.add(tr);
  [[10.8, 19.2], [31.2, 19.2]].forEach(([x, z]) => { const s = x < 20 ? 1 : -1; box(x, z - 1.6, .12, .12, 2, MM('goal')); box(x, z + 1.6, .12, .12, 2, MM('goal')); box(x, z, .12, 3.3, .12, MM('goal'), 1.95, false); box(x - s * .6, z, .04, 3.2, .04, MM('goal'), .02, false); });
  [[21, 25.6, 21, .12]].forEach(([x, z, w, d]) => { box(x - 6.5, z, 8, d, .9, MM('calc')); box(x + 6.5, z, 8, d, .9, MM('calc')); });
  // carros, motos estacionadas, barricadas e tambores
  car(-22, 31, true, 0); car(7, 32.2, true, 2); car(25, 29.6, true, 1);
  [[-10, 28.4, 2], [-8.8, 28.4, 1], [14, 29, 2], [15.2, 29, 1]].forEach(([x, z, n]) => tireStack(x, z, n));
  box(-31, 28.5, 2.6, .8, 1.1, M.sand); box(31, 28.5, 2.6, .8, 1.1, M.sand);
  barrel(-18, 27.2); barrel(19, 27.4); crate(-30, 32.5); crate(3, 27.4); crate(32.4, 32.4);
  // postes
  [[-20, 26.6], [0, 26.6], [20, 26.6]].forEach(([x, z]) => { box(x, z, .2, .2, 7, MM('calc'), 0, true); wires.push(new THREE.Vector3(x, 6.8, z), new THREE.Vector3(x + 20, 6.8, z)); });
  /* nível 1 (y=3): duas fileiras com viela no meio */
  row(-H + .6, H - .6, 3.2, 9.0, 3, 'z+', [[-37.6, -33.4], [-26.6, -22.4], [-2.2, 2.2], [21.4, 25.6], [33.4, 37.6]]);
  row(-H + .6, H - .6, -4.0, 1.3, 3, 'z-', [[-41.6, -37.4], [-16, -11], [-2.2, 2.2], [11, 16], [37.4, 41.6]]);
  crate(-8, 10.6, 1.1, 3); crate(16, 10.4, 1.1, 3); barrel(30, 10.8); crate(-31, 1.6, 1.1, 3);
  /* nível 2 (y=6): fileiras, prédio alto com laje de tiro */
  row(-H + .6, H - .6, -19.6, -13.8, 6, 'z+', [[-41.6, -37.4], [-16, -11], [-2.2, 2.2], [11, 16], [-5, 5], [37.4, 41.6]]);
  row(-H + .6, H - .6, -29.4, -23.4, 6, 'z+', [[-5.5, 5.5]]);
  /* topo do morro (y=6): prédios com andares por dentro e casas quebradas */
  predio(-31, -21, -41.6, -35.4, 6, 3, 'z+'); predio(21, 31, -41.6, -35.4, 6, 3, 'z+');
  row(-H + .6, H - .6, -41.6, -35.4, 6, 'z+', [[-31.6, -20.4], [20.4, 31.6]]);
  crate(-14, -33, 1.1, 6); crate(14, -33.4, 1.1, 6); box(0, -33.2, 2.6, .8, 1.1, M.sand, 6);
  /* baixada (y=0, atrás da rua): prédio em obra, casas quebradas e beco */
  predio(-12, -2, 35.6, 41.6, 0, 3, 'z-', true);
  row(-H + .6, H - .6, 35.6, 41.6, 0, 'z-', [[-12.6, -1.4]]);
  box(H - 2, 42.8, 2.4, .8, 1.1, M.sand); crate(-20, 42.8); crate(18, 42.6); barrel(4, 42.8);
  // prédio de 3 andares (só por fora) com escada até a laje mais alta do morro
  ARQ.predio(box(0, -26.4, 10, 6, 8.4, MM('brick'), 6), null, { t: 'tijolo', livre: [[5.8, 7.2]] }); box(0, -26.4, 10.3, 6.3, .25, MM('laje'), 14.4);
  for (let k = 0; k < 3; k++) [-3, 0, 3].forEach(x => ARQ.esconde(box(x, -23.36, 1.1, .1, 1.1, MM('glassD'), 7.2 + k * 2.6, false)));
  wallLine(-5, -29.4, 5, -29.4, .9, MM('brick'), [], 14.65, .2); wallLine(-5, -23.4, 5, -23.4, .9, MM('brick'), [{ c: 5, w: 1.2, y0: 0, y1: .9 }], 14.65, .2);
  ladder(1.5, -23.275, 'z+', 14.65, 6);
  crate(-8, -12.4, 1.1, 6); crate(9, -12.6, 1.1, 6); barrel(-31, -12.5); crate(31, -32, 1.1, 6);
  // fios e varais
  const fio = []; for (let i = 0; i + 1 < wires.length; i += 2) { fio.push(wires[i], wires[i + 1]); if (i + 3 < wires.length && rr() < .5) fio.push(wires[i + 1], wires[i + 2]); }
  for (let k = 0; k < 26; k++) { const a = pickR(roofs), b = pickR(roofs); if (a === b || Math.abs(a[0] - b[0]) > 14) continue; fio.push(new THREE.Vector3((a[0] + a[1]) / 2, a[4] + 1.3, (a[2] + a[3]) / 2), new THREE.Vector3((b[0] + b[1]) / 2, b[4] + 1.3, (b[2] + b[3]) / 2)); }
  const lg = new THREE.BufferGeometry().setFromPoints(ARQ.catenaria(fio)); MAPG.add(new THREE.LineSegments(lg, MM('wire')));
  // roupas no varal de algumas lajes
  roofs.forEach(([x0, x1, z0, z1, top]) => { if (rr() > .3) return; for (let k = 0; k < 4; k++) { const br = rr() < .5, m = new THREE.Mesh(new THREE.PlaneGeometry(br ? .7 : .5, br ? .48 : .65), MM(br ? 'brf' : 'cl' + (rr() * 5 | 0))); m.position.set(x0 + .6 + k * ((x1 - x0 - 1.2) / 3), top + 1.0, (z0 + z1) / 2); MAPG.add(m); STATIC.push(m); } });
  // varal de bandeirinhas do Brasil (clima de Copa) cruzando a rua e as vielas
  const bunt = [], flag = (a, b, n) => { bunt.push(a, b); for (let k = 1; k < n; k++) { const t = k / n, sag = Math.sin(t * Math.PI) * .6; const m = new THREE.Mesh(new THREE.PlaneGeometry(.42, .3), MM('brf')); m.position.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - sag - .17, a.z + (b.z - a.z) * t); m.rotation.y = Math.atan2(b.x - a.x, b.z - a.z) + Math.PI / 2; MAPG.add(m); STATIC.push(m); } };
  for (let x = -H + 4; x < H - 2; x += 7) flag(new THREE.Vector3(x, 5.4, 26.4), new THREE.Vector3(x + 3, 5.4, 34), 14);
  for (let x = -H + 3; x < H - 6; x += 9) { flag(new THREE.Vector3(x, 7.6, 1.3), new THREE.Vector3(x + 6, 7.6, 3.2), 10); flag(new THREE.Vector3(x + 2, 10.6, -13.8), new THREE.Vector3(x + 7, 10.6, -11), 10); flag(new THREE.Vector3(x, 10.6, -23.4), new THREE.Vector3(x + 5, 10.6, -19.6), 10); }
  MAPG.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(bunt), MM('wire')));
  // antenas parabólicas
  roofs.forEach(([x0, x1, z0, z1, top]) => { if (rr() > .2) return; const m = new THREE.Mesh(new THREE.SphereGeometry(.42, 10, 6, 0, Math.PI * 2, 0, 1.1), M.metal); m.rotation.x = -1.1; m.position.set(x1 - .5, top + .55, z0 + .5); MAPG.add(m); STATIC.push(m); });
}

/* ---------- TRINCHEIRA: front de inverno no leste europeu · linhas de trincheira, terra de ninguém, neve ao norte ---------- */
TX.snow = tex(128, 128, (g, w, h) => { noise(g, w, h, '#e9edf0', 10, 1400); for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(150,160,175,${.06 + Math.random() * .1})`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 4 + Math.random() * 14, 2 + Math.random() * 6, Math.random() * 3, 0, Math.PI * 2); g.fill(); } });
TX.lama = tex(128, 128, (g, w, h) => { noise(g, w, h, '#4e4232', 26, 1800); for (let i = 0; i < 50; i++) { g.fillStyle = `rgba(${90 + Math.random() * 40 | 0},${80 + Math.random() * 30 | 0},60,.3)`; g.fillRect(Math.random() * w, Math.random() * h, 3 + Math.random() * 9, 2 + Math.random() * 5); } });
TX.snowMud = tex(128, 128, (g, w, h) => { noise(g, w, h, '#6a604f', 24, 1600); for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(232,236,240,${.35 + Math.random() * .4})`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 2 + Math.random() * 9, 1 + Math.random() * 4, Math.random() * 3, 0, Math.PI * 2); g.fill(); } });
Object.assign(MMF, {
  snow: () => surf('neve', { map: TX.snow, tile: 6 }),
  lama: () => surf('lama', { map: TX.lama, tile: 4 }),
  snowMud: () => surf('neve', { color: 0xa39b8e }),
  tankG: () => lam({ color: 0x3d4430 }), tankD: () => lam({ color: 0x23251e }), rust: () => lam({ color: 0x6b3f22 }), trunk: () => lam({ color: 0x2e2620 }),
  conc2: () => surf('concreto', { color: 0x8a8d8c }), wire2: () => new THREE.LineBasicMaterial({ color: 0x3a3632 })
});
let SNOW = null;
function updSnow(dt) {
  if (!SNOW) return; const P = SNOW.geometry.attributes.position, a = P.array;
  for (let i = 0; i < a.length; i += 3) { a[i + 1] -= dt * (1.6 + (i % 7) * .12); a[i] += Math.sin(a[i + 1] * .7 + i) * dt * .3; if (a[i + 1] < 0) a[i + 1] += 20; }
  P.needsUpdate = true;
}
const TR_SP = [[-36, 27, 0], [-20, 29, 0], [-4, 27, 0], [12, 29, 0], [28, 27, 0], [40, 29, 0], [-30, 40, 0], [30, 40, 0], [0, 40, 0],
  [-36, -27, 0], [-20, -29, 0], [-4, -27, 0], [12, -29, 0], [28, -27, 0], [40, -29, 0], [-30, -40, 0], [30, -40, 0], [0, -40, 0], [-12, 16, 0], [12, -16, 0]];
function buildTrincheira() {
  const H = CFG.half, C = 2, N = Math.round(H * 2 / C), TD = 1.5, rr = rng(4242), R = (a, b) => a + rr() * (b - a);
  const T = new Uint8Array(N * N), cx = i => -H + C * (i + .5), ci = x => clamp(Math.floor((x + H) / C), 0, N - 1);
  const dig = (x0, z0, x1, z1) => { for (let i = ci(Math.min(x0, x1) + .01); i <= ci(Math.max(x0, x1) - .01); i++) for (let j = ci(Math.min(z0, z1) + .01); j <= ci(Math.max(z0, z1) - .01); j++) T[j * N + i] = 1; };
  const zig = [], pits = [[-20, 2], [0, -8], [2, 8], [18, 14], [-24, -14], [30, -12], [-36, 8], [36, 4]];
  // linhas principais em zigue-zague (sul = lama, norte = neve)
  [27, -27].forEach(z => { for (let x = -H + 2, k = 0; x < H - 2; x += 8, k++) { const zc = z + (k % 2 ? 2 : 0); dig(x, zc - 1, Math.min(H - 2, x + 8), zc + 1); if (k) dig(x - 1, z - 1, x + 1, z + 3); zig.push([x + 4, zc]); } });
  // trincheiras de ligação até a retaguarda e sapas avançando na terra de ninguém
  [-30, 0, 30].forEach(x => { dig(x - 1, 28, x + 1, H - 2); dig(x - 1, -H + 2, x + 1, -28); });
  dig(-13, 12, -11, 27); dig(11, -27, 13, -12); dig(-13, 12, -5, 14); dig(5, -14, 13, -12);
  pits.forEach(([x, z]) => dig(x - 3, z - 3, x + 3, z + 3));
  // terreno alto: caixas grandes (algoritmo guloso) fora das trincheiras
  const used = new Uint8Array(N * N), snowAt = z => z < -3 ? 'snow' : z < 3 ? 'snowMud' : 'lama';
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (T[j * N + i] || used[j * N + i]) continue;
    const zone = snowAt(cx(j)); let w = 1; while (i + w < N && !T[j * N + i + w] && !used[j * N + i + w] && snowAt(cx(j)) === zone) w++;
    let h = 1; grow: while (j + h < N && snowAt(cx(j + h)) === zone) { for (let k = 0; k < w; k++) if (T[(j + h) * N + i + k] || used[(j + h) * N + i + k]) break grow; h++; }
    for (let a = 0; a < h; a++) for (let b = 0; b < w; b++) used[(j + a) * N + i + b] = 1;
    const bx = box(-H + C * (i + w / 2), -H + C * (j + h / 2), w * C, h * C, TD, MM(zone)); bx.userData.o.terrain = true;
  }
  // revestimento de tábuas nas paredes das trincheiras e sacos de areia na borda
  const isT = (i, j) => i >= 0 && j >= 0 && i < N && j < N && T[j * N + i];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    if (!T[j * N + i]) continue; const x = cx(i), z = cx(j);
    [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([di, dj]) => {
      const ni = i + di, nj = j + dj; if (ni < 0 || nj < 0 || ni >= N || nj >= N || isT(ni, nj)) return;
      const wx = x + di * (C / 2 - .06), wz = z + dj * (C / 2 - .06);
      if ((i + j) % 3 !== 0) box(wx, wz, di ? .1 : C, dj ? .1 : C, TD - .05, M.plank, 0, false);
      // sacos de areia virados para a terra de ninguém (dá para atirar subindo no degrau)
      const front = Math.abs(z) > 20 && Math.sign(dj) === -Math.sign(z);
      if (front && (i % 4 !== 1)) box(x + di * (C / 2 + .35), z + dj * (C / 2 + .35), di ? .7 : C, dj ? .7 : C, .45, M.sand, TD);
    });
  }
  // degraus de tiro nas linhas principais
  zig.forEach(([x, z], k) => { if (k % 2) return; const s = z > 0 ? -1 : 1; box(x, z + s * .55, 3.2, .7, .5, M.plank, 0); });
  // rampas para sair da trincheira (fim das ligações e nos buracos)
  [-30, 0, 30].forEach(x => { ramp(x - 1, x + 1, H - 6, H - 2, 'z', 0, TD, MM('lama')); ramp(x - 1, x + 1, -H + 2, -H + 6, 'z', TD, 0, MM('snow')); });
  pits.forEach(([x, z]) => ramp(x - 1, x + 1, z + .2, z + 3, 'z', 0, TD, MM(z < 0 ? 'snow' : 'lama')));
  // escadas de mão na parede da frente
  const odd = x => Math.floor((x - (-H + 2)) / 8) % 2 === 1;
  for (let x = -H + 6; x < H - 6; x += 12) { ladder(x, 26 + (odd(x) ? 2 : 0), 'z+', TD, 0); ladder(x + 4, -28 + (odd(x + 4) ? 2 : 0) + 2, 'z-', TD, 0); }
  // abrigos cobertos (troncos e sacos por cima)
  [[-36, 27], [20, 29], [-12, -27], [36, -29]].forEach(([x, z]) => { box(x, z, 4.4, 2.6, .25, M.plank, TD); box(x, z, 3.6, 2, .35, M.sand, TD + .25); [-1.9, 1.9].forEach(o => box(x + o, z - 1.05, .22, .22, TD, M.plank, 0, false)); });
  // bunker de concreto no norte
  box(-22, -38, 7, 5, 2.6, MM('conc2'), TD); box(-22, -38, 7.6, 5.6, .35, MM('conc2'), TD + 2.6);
  wallLine(-25.5, -35.5, -18.5, -35.5, 2.6, MM('conc2'), [{ c: 3.5, w: 1.3, y0: 0, y1: 2.2 }, { c: 1.3, w: 1.4, y0: 1.5, y1: 1.9 }, { c: 5.7, w: 1.4, y0: 1.5, y1: 1.9 }], TD, .5);
  /* terra de ninguém: casa e celeiro destruídos, tanque queimado, ouriços, arame, árvores mortas */
  const rh = (x0, x1, z0, z1, y0, mat) => {
    const w = x1 - x0, d = z1 - z0;
    wallLine(x0, z0, x1, z0, R(1.2, 3), mat, [{ c: w * .3, w: 1.2, y0: 0, y1: 2.2 }, { c: w * .75, w: 1, y0: 1, y1: 1.9 }], y0, .3);
    wallLine(x0, z1, x1, z1, 3, mat, [{ c: w * .6, w: 1.1, y0: 1, y1: 1.9 }, { c: w * .2, w: 1.6, y0: 1.4, y1: 3 }], y0, .3);
    wallLine(x0, z0 + .15, x0, z1 - .15, R(.8, 1.6), mat, [], y0, .3); wallLine(x1, z0 + .15, x1, z1 - .15, 3, mat, [{ c: d / 2, w: 1.1, y0: 0, y1: 2.2 }], y0, .3);
    for (let k = 0; k < 7; k++) box(x0 + R(.6, w - .6), z0 + R(.6, d - .6), R(.4, 1.3), R(.4, 1.2), R(.2, .7), MM(rr() < .5 ? 'rubble' : 'rust'), y0);
    box(x0 + w * .7, z0 + d * .4, R(2, 3), .2, 1.6, MM('trunk'), y0 + .4, false).rotation.set(0, R(0, 3), .5);
  };
  rh(20, 29, -5, 3, TD, MM('brick')); rh(-34, -26, 16, 22, TD, M.plank); rh(-6, 2, -22, -16, TD, MM('conc2'));
  // tanque queimado
  box(8, 0, 6.4, 3.2, 1.3, MM('tankG'), TD + .3); box(8, 0, 6.8, 3.6, .55, MM('tankD'), TD); box(7.6, 0, 3, 2.4, .9, MM('tankG'), TD + 1.6, true).rotation.y = .5;
  box(10.6, 1.4, 3.6, .22, .22, MM('tankD'), TD + 2, false).rotation.y = .9; box(8, 2.2, 6.6, .4, .3, MM('rust'), TD + .1, false);
  // ouriços antitanque e arame farpado
  const wire = [];
  for (let k = 0; k < 18; k++) { const x = R(-H + 4, H - 4), z = rr() < .5 ? R(17, 22) : R(-22, -17); [[.8, 0, 0], [0, .8, 0], [0, 0, .8]].forEach(([a, b, c]) => box(x, z, .18, .18, 1.9, MM('rust'), TD + .05, false).rotation.set(a, b, c + .4)); box(x, z, .8, .8, .9, MM('rust'), TD, true).visible = false; }
  [21, -21].forEach(z => { for (let x = -H + 3; x < H - 3; x += 3) { if (Math.abs(x - 0) < 2 || Math.abs(x + 30) < 2 || Math.abs(x - 30) < 2) continue; box(x, z, .08, .08, 1.1, M.plank, TD, false); wire.push(new THREE.Vector3(x, TD + .4, z), new THREE.Vector3(x + 3, TD + .9, z), new THREE.Vector3(x, TD + .9, z), new THREE.Vector3(x + 3, TD + .4, z), new THREE.Vector3(x, TD + 1, z), new THREE.Vector3(x + 3, TD + 1, z)); } });
  MAPG.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(wire), MM('wire2')));
  // árvores mortas e tocos
  for (let k = 0; k < 26; k++) {
    const x = R(-H + 3, H - 3), z = R(-H + 3, H - 3); if (T[ci(z) * N + ci(x)]) continue;
    const h = rr() < .3 ? R(1, 2.5) : R(5, 9), novo = MDL.ok && window.NAT, tr = new THREE.Mesh(new THREE.CylinderGeometry(.12, .22, h, 6), MM('trunk')); tr.position.set(x, TD + h / 2, z); tr.rotation.z = R(-.12, .12); if (novo) { tr.userData.rayOnly = true; const v = NAT.tronco(h, .19, x * 3.7 + z * 5 + 700, lowProps(), true); v.position.copy(tr.position); v.rotation.z = tr.rotation.z; v.translateY(-h / 2); MAPG.add(v); STATIC.push(v); } else MAPG.add(tr); STATIC.push(tr);
    OBS.push({ x0: x - .25, x1: x + .25, z0: z - .25, z1: z + .25, b: TD, t: TD + h });
    if (h > 4) for (let b = 0; b < 3; b++) { const br = new THREE.Mesh(new THREE.CylinderGeometry(.04, .08, R(1, 2.2), 5), MM('trunk')); br.position.set(x, TD + h * R(.55, .9), z); br.rotation.set(R(-1, 1), R(0, 3), R(.6, 1.2) * (rr() < .5 ? -1 : 1)); br.userData.rayOnly = novo; if (!novo) MAPG.add(br); STATIC.push(br); }
  }
  // caixas de munição e tambores nas trincheiras
  [[-24, 27], [4, 29], [26, 27], [-28, -27], [6, -29], [34, -27]].forEach(([x, z]) => crate(x, z, .9));
  barrel(-6, 29); barrel(16, -29);
  // neve caindo na metade norte
  const sp = new Float32Array(1400 * 3); for (let i = 0; i < 1400; i++) { sp[i * 3] = R(-H, H); sp[i * 3 + 1] = R(0, 20); sp[i * 3 + 2] = R(-H, 4); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
  SNOW = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: .07, transparent: true, opacity: .85, depthWrite: false })); SNOW.material.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.a *= 1. - smoothstep( .15, .5, length( gl_PointCoord - .5 ) );'); };      // floco redondo e macio, não quadrado SNOW.frustumCulled = false; MAPG.add(SNOW);
}

/* ================= modos com objetivo: CAPTURA DE BANDEIRA e CONQUISTA ================= */
let teamS = [0, 0];
const OB = { fl: [], pt: [], tick: 0 };
const CTF_WIN = 3, DOM_WIN = 150, DOM_R = 4.5;
const TCOLN = [0x2f7dff, 0xff3b3b], GRAYC = 0xb8b8b8;
const TSCORE = t => OBJM() ? teamS[t] * 1000 + teamK[t] : teamK[t];
const LTEX = {};                                   // uma textura por letra: antes sobravam duas a cada troca de mapa
function letterSprite(txt) {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.arc(32, 32, 29, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.font = 'bold 42px Oswald, Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 32, 35);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: LTEX[txt] || (LTEX[txt] = Object.assign(new THREE.CanvasTexture(c), { encoding: THREE.sRGBEncoding })), depthTest: false, transparent: true })); sp.scale.set(1.3, 1.3, 1); sp.renderOrder = 5; return sp;
}
function objSites() {
  const D = MAPS[MAPID], S = D.spawns.map(s => [s[0], s[1], s[2] || 0]);
  if (D.obj) return D.obj;
  const sc0 = s => s[1] + Math.abs(s[0]) * .3, sc1 = s => s[1] - Math.abs(s[0]) * .3;
  const f0 = S.reduce((a, b) => sc0(b) < sc0(a) ? b : a), f1 = S.reduce((a, b) => sc1(b) > sc1(a) ? b : a);
  const near = (x, z, not) => S.filter(s => !not.includes(s)).reduce((a, b) => Math.hypot(b[0] - x, b[1] - z) < Math.hypot(a[0] - x, a[1] - z) ? b : a);
  const lerp = t => [f0[0] + (f1[0] - f0[0]) * t, f0[1] + (f1[1] - f0[1]) * t];
  const B = near(...lerp(.5), [f0, f1]), A = near(...lerp(.2), [f0, f1, B]), C = near(...lerp(.8), [f0, f1, B, A]);
  return { flags: [f0, f1], pts: [A, B, C] };
}
function objBuild() {
  OB.fl = []; OB.pt = [];
  const Sx = objSites();
  Sx.flags.forEach(([x, z, y], t) => {
    const home = new THREE.Vector3(x, y, z), g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.04, .04, 2.6, 6), lam({ color: 0xdddddd })); pole.position.y = 1.3; if (window.CEN && CEN.ok) g.add(CEN.grupo([['c_mastro', null]], null, lowProps())); else g.add(pole);
    const cloth = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .7, 6, 1), new THREE.MeshLambertMaterial({ color: TCOLN[t], side: THREE.DoubleSide, emissive: TCOLN[t], emissiveIntensity: window.CEN && CEN.ok ? .12 : .35 })); cloth.position.set(.57, 2.2, 0); g.add(cloth);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.09, .09, 26, 6, 1, true), new THREE.MeshBasicMaterial({ color: TCOLN[t], transparent: true, opacity: .35, depthWrite: false })); beam.position.y = 15; g.add(beam);
    const pad = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.9, 28), new THREE.MeshBasicMaterial({ color: TCOLN[t], transparent: true, opacity: .8, side: THREE.DoubleSide })); pad.rotation.x = -Math.PI / 2; pad.position.set(x, y + .04, z); MAPG.add(pad);
    g.position.copy(home); MAPG.add(g);
    OB.fl.push({ t, home, pos: home.clone(), st: 0, car: null, rt: 0, g, cloth, pad });
  });
  Sx.pts.forEach(([x, z, y], k) => {
    const pos = new THREE.Vector3(x, y, z), g = new THREE.Group(); g.position.copy(pos);
    const ring = new THREE.Mesh(new THREE.RingGeometry(DOM_R - .3, DOM_R, 40), new THREE.MeshBasicMaterial({ color: GRAYC, transparent: true, opacity: .8, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = .05; g.add(ring);
    const fill = new THREE.Mesh(new THREE.CircleGeometry(DOM_R - .3, 40), new THREE.MeshBasicMaterial({ color: GRAYC, transparent: true, opacity: .22, side: THREE.DoubleSide, depthWrite: false })); fill.rotation.x = -Math.PI / 2; fill.position.y = .06; g.add(fill);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.18, .18, 30, 8, 1, true), new THREE.MeshBasicMaterial({ color: GRAYC, transparent: true, opacity: .3, depthWrite: false })); beam.position.y = 15; g.add(beam);
    const lt = letterSprite('ABC'[k]); lt.position.y = 3.4; g.add(lt);
    MAPG.add(g);
    OB.pt.push({ k, pos, own: -1, pr: 0, g, ring, fill, beam });
  });
  objShow();
}
function objShow() {
  const c = mode === 'ctf', d = mode === 'dom';
  OB.fl.forEach(f => { f.g.visible = c; f.pad.visible = c; }); OB.pt.forEach((p, k) => p.g.visible = d || (mode === 'rei' && k === MX.hill) || (mode === 'sd' && k !== 1));
}
function objReset() {
  teamS = [0, 0]; OB.tick = 0;
  OB.fl.forEach(f => { f.st = 0; f.car = null; f.pos.copy(f.home); f.rt = 0; });
  OB.pt.forEach(p => { p.own = -1; p.pr = 0; });
  AG.forEach(a => { a.flag = null; a.caps = 0; });
  objShow();
}
function objNoteAll(txt) { AG.forEach(a => { if (a.active && !a.bot) note(a, txt, true); }); feed(txt); }
function dropFlag(f, ret) {
  if (f.car) f.car.flag = null; f.car = null;
  if (ret) { f.st = 0; f.pos.copy(f.home); }
  else { f.st = 2; f.rt = 25; f.pos.y = groundAt(f.pos.x, f.pos.y + .5, f.pos.z); }
}
function updObj(dt) {
  objShow();
  if (!OBJM() || state !== 'play') return;
  if (mode === 'ctf') {
    for (const f of OB.fl) {
      if (f.st === 1) {
        const a = f.car;
        if (!a || !a.active || !a.alive) { dropFlag(f, false); objNoteAll(`🚩 bandeira ${AS.TEAMNOME[f.t]} caiu`); continue; }
        f.pos.copy(a.pos);
        const mine = OB.fl[a.team];
        if (mine.st === 0 && Math.hypot(a.pos.x - mine.home.x, a.pos.z - mine.home.z) < 2.2 && Math.abs(a.pos.y - mine.home.y) < 2.5) {
          teamS[a.team]++; a.caps = (a.caps | 0) + 1; dropFlag(f, true);
          objNoteAll(`🚩 ${agLabel(a)} CAPTUROU! ${AS.TEAMNOME[a.team]} ${teamS[a.team]}/${CTF_WIN}`); sfxAt('kill', a.pos, 1, null); vib(a, [40, 40, 80]);
          if (teamS[a.team] >= CTF_WIN) setTimeout(() => { if (state === 'play') endMatch(); }, 1200);
        }
        continue;
      }
      if (f.st === 2) { f.rt -= dt; if (f.rt <= 0) { dropFlag(f, true); objNoteAll(`🚩 bandeira ${AS.TEAMNOME[f.t]} voltou para a base`); continue; } }
      for (const a of AG) {
        if (!a.active || !a.alive || a.drone) continue;
        if (Math.hypot(a.pos.x - f.pos.x, a.pos.z - f.pos.z) > 1.6 || Math.abs(a.pos.y - f.pos.y) > 2.2) continue;
        if (a.team !== f.t) { if (a.flag) continue; f.st = 1; f.car = a; a.flag = f; objNoteAll(`🚩 ${agLabel(a)} pegou a bandeira ${AS.TEAMNOME[f.t]}`); if (!a.bot) note(a, 'LEVE A BANDEIRA PARA A SUA BASE', true); break; }
        else if (f.st === 2) { dropFlag(f, true); a.caps = (a.caps | 0) + .5; objNoteAll(`🚩 ${agLabel(a)} devolveu a bandeira ${AS.TEAMNOME[f.t]}`); break; }
      }
    }
  } else if (mode === 'dom' || mode === 'rei') {
    for (const p of OB.pt) {
      if (mode === 'rei' && p.k !== MX.hill) continue;
      const n = [0, 0]; const inside = [];
      for (const a of AG) { if (!a.active || !a.alive || a.drone) continue; if (Math.hypot(a.pos.x - p.pos.x, a.pos.z - p.pos.z) < DOM_R && Math.abs(a.pos.y - p.pos.y) < 3) { n[a.team]++; inside.push(a); } }
      if (n[0] && n[1]) continue;
      const t = n[0] ? 0 : n[1] ? 1 : -1; if (t < 0) continue;
      const dir = t ? 1 : -1, rate = dt * (mode === 'rei' ? .5 : 1) * (.25 + .1 * (n[t] - 1));
      if (p.own === t && Math.abs(p.pr) >= 1) continue;
      const before = p.own; p.pr = clamp(p.pr + dir * rate, -1, 1);
      if (p.own >= 0 && p.own !== t && Math.sign(p.pr) !== (p.own ? 1 : -1)) { p.own = -1; objNoteAll(`⚑ ponto ${'ABC'[p.k]} neutralizado`); }
      if (Math.abs(p.pr) >= 1 && before !== t) { p.own = t; inside.forEach(a => { if (a.team === t) a.caps = (a.caps | 0) + 1; }); objNoteAll(`⚑ ${AS.TEAMNOME[t]} conquistou o ponto ${'ABC'[p.k]}`); }
    }
    OB.tick += dt;
    const per = mode === 'rei' ? 1 : 1.5, win = mode === 'rei' ? 100 : DOM_WIN;
    if (OB.tick >= per) { OB.tick = 0; OB.pt.forEach(p => { if (p.own >= 0 && (mode !== 'rei' || p.k === MX.hill)) teamS[p.own]++; }); if (teamS.some(v => v >= win)) endMatch(); }
  }
}
// aparência (anfitrião e convidado)
function objAnim(dt, t) {
  if (mode === 'ctf') OB.fl.forEach(f => {
    if (f.st === 1 && f.car) { const a = f.car; f.g.position.set(a.pos.x - Math.sin(a.yaw) * -.35, a.pos.y + .3, a.pos.z - Math.cos(a.yaw) * -.35); f.g.scale.setScalar(.75); }
    else { f.g.position.copy(f.pos); f.g.scale.setScalar(1); }
    const P = f.cloth.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i) + .55; P.setZ(i, Math.sin(t * 6 + x * 5) * .08 * x); } P.needsUpdate = true;
  });
  if (mode === 'dom') OB.pt.forEach(p => {
    const c = p.own >= 0 ? TCOLN[p.own] : GRAYC, prc = p.pr < 0 ? TCOLN[0] : p.pr > 0 ? TCOLN[1] : GRAYC;
    p.ring.material.color.setHex(c); p.beam.material.color.setHex(c); p.fill.material.color.setHex(prc);
    const s = Math.max(.02, Math.abs(p.pr)); p.fill.scale.set(s, s, 1);
  });
}
function objSnap() { if (!OBJM()) return 0; return mode === 'ctf' ? OB.fl.map(f => [f.st, r2(f.pos.x), r2(f.pos.y), r2(f.pos.z), f.car ? f.car.i : -1]) : OB.pt.map(p => [p.own, +p.pr.toFixed(2)]); }
function objApply(L, ts) {
  teamS = ts || [0, 0]; objShow(); if (!L) return;
  if (mode === 'ctf') L.forEach((r, k) => { const f = OB.fl[k]; if (!f) return; f.st = r[0]; f.pos.set(r[1], r[2], r[3]); f.car = r[4] >= 0 ? AG[r[4]] : null; AG.forEach(a => { if (a.flag === f && a !== f.car) a.flag = null; }); if (f.car) f.car.flag = f; });
  else L.forEach((r, k) => { const p = OB.pt[k]; if (p) { p.own = r[0]; p.pr = r[1]; } });
}
// para onde o bot vai quando não está em combate
function objGoal(b) {
  const mg = mxGoal(b); if (mg) return mg;
  if (mode !== 'ctf' && mode !== 'dom') return null;
  const V = (p, s = 2) => new THREE.Vector3(p.x + rnd(-s, s), p.y, p.z + rnd(-s, s));
  if (mode === 'ctf') {
    const mine = OB.fl[b.team], theirs = OB.fl[1 - b.team]; if (!mine || !theirs) return null;
    if (b.flag) return V(mine.home, .3);
    if (mine.st === 1 && mine.car) return V(mine.car.pos, 1);
    if (mine.st === 2) return V(mine.pos, .3);
    return b.i % 3 === 2 ? V(mine.home, 6) : V(theirs.pos, .4);
  }
  let best = null, bd = 1e9;
  OB.pt.forEach(p => { const d = Math.hypot(p.pos.x - b.pos.x, p.pos.z - b.pos.z) * (p.own === b.team ? 3 : 1) + (b.i % 3) * 7 * p.k; if (d < bd) { bd = d; best = p; } });
  return best ? V(best.pos, 2.5) : null;
}
function objHtml(tm) {
  if (mode === 'ctf') {
    const ic = f => f ? (f.st === 0 ? '🏁' : f.st === 1 ? '🏃' : '⚠') : '';
    return `<span class="a" style="background:${AS.TEAMCOL[0]}">🚩 ${teamS[0]}/${CTF_WIN} ${ic(OB.fl[0])}</span><span class="m">${tm}</span><span class="a" style="background:${AS.TEAMCOL[1]}">${ic(OB.fl[1])} ${teamS[1]}/${CTF_WIN} 🚩</span>`;
  }
  const chip = p => `<span class="a" style="background:${p.own >= 0 ? AS.TEAMCOL[p.own] : '#555'};padding:2px 8px">${'ABC'[p.k]}</span>`;
  return `<span class="a" style="background:${AS.TEAMCOL[0]}">${teamS[0]}</span>${OB.pt.map(chip).join('')}<span class="m">${tm}</span><span class="a" style="background:${AS.TEAMCOL[1]}">${teamS[1]}</span>`;
}

/* ================= DRONE (5 abates seguidos) =================
   Aperta MONTAR (V) para lançar. Você pilota (anda para onde olha), atira, e depois de 1 abate
   ele volta. Seu corpo fica parado onde estava — se te matarem lá, o drone cai. */
const DGUN = { id: 'dgun', name: 'DRONE', dmg: 30, rate: .1, mag: 1e9, res: 0, spread: .007, adsSp: .005, pel: 1, reload: 1, range: 110, auto: true, kick: .003, zoom: 60, adsT: .2, snd: 3, push: .4, pen: .2 };
const DST = { mag: 1e9, res: 0 }, DRONE_T = 30, DRONE_HP = 40;
const DMAT = lam({ color: 0x2b2f33 }), DMAT2 = lam({ color: 0x111111 }), DLED = new THREE.MeshBasicMaterial({ color: 0xff3030 }), DBLUR = new THREE.MeshBasicMaterial({ color: 0x50565a, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false });
function droneModel(a) {
  const g = new THREE.Group(), novo = window.CEN && CEN.ok;
  if (novo) {
    const lv = lowProps(); g.add(CEN.grupo([['c_drone', null]], null, lv)); g.userData.rot = [];
    const led = new THREE.Mesh(new THREE.SphereGeometry(.012, 6, 4), DLED); led.position.set(0, .05, .19); g.add(led);
    [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => { const r = new THREE.Group(); r.add(CEN.grupo([['c_helice', null]], null, lv)); r.add(new THREE.Mesh(new THREE.CircleGeometry(.165, 20).rotateX(-Math.PI / 2), DBLUR)); r.position.set(x * .33, .078, z * .33); g.add(r); g.userData.rot.push(r); });
  } else {
  const body = new THREE.Mesh(BOXG, DMAT); body.scale.set(.42, .14, .42); g.add(body);
  const cam = new THREE.Mesh(BOXG, DMAT2); cam.scale.set(.14, .12, .14); cam.position.set(0, -.1, -.18); g.add(cam);
  const led = new THREE.Mesh(BOXG, DLED); led.scale.set(.05, .05, .05); led.position.set(0, .08, -.2); g.add(led);
  g.userData.rot = [];
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, z]) => {
    const arm = new THREE.Mesh(BOXG, DMAT); arm.scale.set(.05, .04, .36); arm.position.set(x * .2, 0, z * .2); arm.rotation.y = x * z > 0 ? -Math.PI / 4 : Math.PI / 4; g.add(arm);
    const r = new THREE.Mesh(new THREE.CylinderGeometry(.17, .17, .01, 12), new THREE.MeshBasicMaterial({ color: 0x9aa0a6, transparent: true, opacity: .45 })); r.position.set(x * .33, .08, z * .33); g.add(r); g.userData.rot.push(r);
  });
  }
  const hb = new THREE.Mesh(new THREE.SphereGeometry(.55, 8, 6), new THREE.MeshBasicMaterial({ visible: false })); hb.userData = { droneOf: a }; g.add(hb); RAYOBJ.push(hb);
  g.visible = false; scene.add(g); return g;
}
function launchDrone(p) {
  if (p.drone || !p.droneReady || p.mount || !p.alive) return false;
  if (p.flag) dropFlag(p.flag, false);
  p.droneReady = false; if (!p.dg) p.dg = droneModel(p);
  const pos = new THREE.Vector3(p.pos.x, p.pos.y + p.eyeH + .6, p.pos.z);
  p.drone = { pos, vel: new THREE.Vector3(), t: DRONE_T, hp: DRONE_HP, kills: 0, end: 0, yaw0: p.yaw };
  p.rl = 0; p.ads = 0; p.adsT = false; p.healT = 0; p.vel.set(0, 0); p.cd = .3;
  note(p, '🛸 DRONE NO AR · 1 ABATE E ELE VOLTA', true); feed(`${agLabel(p)} lançou um DRONE`); sfxAt('zip', p.pos, .6, p);
  AG.forEach(o => { if (o !== p && o.active && o.alive && enemies(p, o)) note(o, '⚠ DRONE INIMIGO NO AR', true); });
  return true;
}
function endDrone(p, why) {
  if (!p.drone) return;
  p.drone = null; if (p.dg) p.dg.visible = false; p.cd = .4;
  if (p.alive && why) note(p, why, true);
  EV(['sp', ...[p.pos.x, p.pos.y + 1, p.pos.z].map(r2)]);
}
function hurtDrone(o, d, by) {
  if (!o.drone || (by && !enemies(by, o))) return;
  o.drone.hp -= d;
  if (by && !by.bot) dmgNum(by, d, false);
  if (o.drone.hp <= 0) { const at = o.drone.pos.clone(); endDrone(o, 'DRONE DERRUBADO'); spark(at, 0xffaa33); sfxAt('kill', at, .8, null); if (by) { feed(`${agLabel(by)} derrubou o drone de ${agLabel(o)}`); if (!by.bot) note(by, 'DRONE DERRUBADO', true); } }
}
const DTMP = new THREE.Vector3();
function updDrone(p, dt, mx, my, up, down) {
  const D = p.drone;
  D.t -= dt; if (D.end > 0) { D.end -= dt; if (D.end <= 0) return endDrone(p, '✓ ABATE CONFIRMADO · DRONE VOLTOU'); }
  if (D.t <= 0) return endDrone(p, 'BATERIA DO DRONE ACABOU');
  if (edge(p, 'm')) return endDrone(p, 'DRONE RECOLHIDO');
  // anda para onde olha (frente/trás inclui subir e descer); lado na horizontal
  const cp = Math.cos(p.pitch), fx = -Math.sin(p.yaw) * cp, fy = Math.sin(p.pitch), fz = -Math.cos(p.yaw) * cp;
  const rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw), sp = 12;
  DTMP.set(fx * my + rx * mx, fy * my, fz * my + rz * mx).multiplyScalar(sp);
  if (up) D.vel.y += 6; if (down) D.vel.y -= 6;
  D.vel.lerp(DTMP, Math.min(1, dt * 3.5));
  // colisão simples por eixo
  const r = .45, nx = D.pos.x + D.vel.x * dt, ny = D.pos.y + D.vel.y * dt, nz = D.pos.z + D.vel.z * dt;
  const hit = (x, y, z) => { for (let i = 0; i < OBS.length; i++) { const o = OBS[i]; if (o.off) continue; if (x > o.x0 - r && x < o.x1 + r && z > o.z0 - r && z < o.z1 + r && y > o.b - r && y < o.t + r) return true; } return false; };
  if (!hit(nx, D.pos.y, D.pos.z)) D.pos.x = nx; else D.vel.x *= -.3;
  if (!hit(D.pos.x, D.pos.y, nz)) D.pos.z = nz; else D.vel.z *= -.3;
  if (!hit(D.pos.x, ny, D.pos.z)) D.pos.y = ny; else D.vel.y *= -.3;
  const L = CFG.half - .6; D.pos.x = clamp(D.pos.x, -L, L); D.pos.z = clamp(D.pos.z, -L, L);
  D.pos.y = clamp(D.pos.y, groundAt(D.pos.x, D.pos.y + .3, D.pos.z) + .35, 30);
  // corpo parado
  p.vel.set(0, 0); p.sprint = false; p.ads = 0; p.rl = 0; p.healT = 0; p.swapT = 0;
  firing(p, DGUN, dt);
  const tl = Math.ceil(D.t);
  p.hint = `🛸 DRONE · ${tl}s · ♥ ${Math.max(0, Math.ceil(D.hp))} · VOLTAR (V) recolhe`;
  Object.assign(p.seen, p.ctr);
}
// desenho dos drones (todos os papéis)
function droneVis(t) {
  AG.forEach(a => {
    const D = a.drone || a.droneC;
    if (!D) { if (a.dg) a.dg.visible = false; return; }
    if (!a.dg) a.dg = droneModel(a);
    const g = a.dg; g.visible = true; g.position.copy(D.pos); g.rotation.set(0, a.yaw, 0);
    g.userData.rot.forEach((r, k) => r.rotation.y = t * 40 + k);
  });
}
function droneSnap() { const L = []; AG.forEach(a => { if (a.drone) L.push([a.i, r2(a.drone.pos.x), r2(a.drone.pos.y), r2(a.drone.pos.z), Math.ceil(a.drone.t), Math.ceil(a.drone.hp)]); }); return L; }
function droneApply(L) {
  const on = new Set();
  (L || []).forEach(r => { const a = AG[r[0]]; if (!a) return; on.add(a); if (!a.droneC) a.droneC = { pos: new THREE.Vector3(r[1], r[2], r[3]), tgt: new THREE.Vector3() }; a.droneC.tgt.set(r[1], r[2], r[3]); a.droneC.t = r[4]; a.droneC.hp = r[5]; });
  AG.forEach(a => { if (a.droneC && !on.has(a)) a.droneC = null; });
}
function droneClient(dt) { AG.forEach(a => { if (a.droneC) a.droneC.pos.lerp(a.droneC.tgt, Math.min(1, dt * 14)); }); }

/* ================= MODOS EXTRAS =================
   rei  · Rei do morro: uma zona só, muda de lugar a cada minuto.
   inf  · Infecção: 1 infectado; quem ele mata vira infectado.
   br   · Battle royale: salto de paraquedas, só faca, gás fechando, sem renascer.
   sd   · Busca e destruição: rodadas, azul planta a bomba, vermelha desarma.
   ref  · Resgate: azul tira o refém da base vermelha e leva até o helicóptero.
   cmb  · Comboio: azul escolta o caminhão até a base vermelha. */
let modeWin = null; // { team } ou { ag }
const MX = { hill: 1, hillT: 60, gas: null, sd: null, hs: null, tr: null, live: false };
const ROUNDM = () => mode === 'sd';
const NORESP = () => mode === 'br' || mode === 'sd';
const OWNCLOCK = () => mode === 'sd';
function mxPath() { // rota do comboio: base azul → A → B → C → base vermelha
  const S = objSites(); return [S.flags[0], ...S.pts, S.flags[1]].map(([x, z, y]) => new THREE.Vector3(x, y || 0, z));
}
/* ---------- objetos visuais dos modos ---------- */
function mxBuild() {
  MX.gas = null; MX.hs = null; MX.tr = null; MX.heli = null; MX.bombM = null;
  // gás do battle royale
  const gw = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 60, 48, 1, true), new THREE.MeshBasicMaterial({ color: 0x9a2be2, transparent: true, opacity: .22, side: THREE.DoubleSide, depthWrite: false }));
  gw.position.y = 20; gw.visible = false; MAPG.add(gw); MX.gasM = gw;
  // refém (macacão laranja) e helicóptero de resgate
  const hs = new THREE.Group(), add = (w, h, d, x, y, z, c, p = hs) => { const m = new THREE.Mesh(BOXG, lam({ color: c })); m.scale.set(w, h, d); m.position.set(x, y, z); p.add(m); return m; };
  add(.5, .62, .28, 0, 1.15, 0, 0xff8a1e); add(.3, .3, .3, 0, 1.66, 0, 0xc68e64); add(.42, .85, .24, 0, .42, 0, 0xff8a1e); add(.6, .1, .3, 0, 1.4, .12, 0x222222);
  hs.visible = false; MAPG.add(hs); MX.hsM = hs; CORPO.vesteNpc(hs, {}, 'refem');
  const he = new THREE.Group(); add(3.6, 1.5, 1.6, 0, 1.3, 0, 0x3d4a30, he); add(3, .3, .3, -3, 1.6, 0, 0x3d4a30, he); add(.8, 1, 1.4, 1.9, 1.1, 0, 0x6aa0c8, he);
  add(4, .1, .12, -1.5, .1, .7, 0x222222, he); add(4, .1, .12, -1.5, .1, -.7, 0x222222, he);
  const rot = add(7, .04, .25, 0, 2.2, 0, 0x111111, he); he.userData.rot = rot; he.visible = false; MAPG.add(he); MX.heli = he;
  // caminhão do comboio
  const tr = new THREE.Group(); add(2.2, 1.2, 4.6, 0, 1.1, 0, 0x5a5f3a, tr); add(2.1, 1.1, 1.6, 0, 1.95, -1.4, 0x4a4f2e, tr); add(1.9, .5, .1, 0, 2.1, -2.22, 0x88aacc, tr);
  [[-1.1, -1.5], [1.1, -1.5], [-1.1, 1.5], [1.1, 1.5]].forEach(([x, z]) => { const w = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, .35, 12), lam({ color: 0x151515 })); w.rotation.z = Math.PI / 2; w.position.set(x, .45, z); tr.add(w); });
  const ring = new THREE.Mesh(new THREE.RingGeometry(6.6, 7, 40), new THREE.MeshBasicMaterial({ color: 0x2f7dff, transparent: true, opacity: .55, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = .06; tr.add(ring); tr.userData.ring = ring;
  tr.visible = false; MAPG.add(tr); MX.trM = tr;
  // bomba
  const bm = new THREE.Group(); add(.5, .3, .35, 0, .15, 0, 0x2a2a2a, bm); const led = add(.08, .08, .08, .1, .32, 0, 0xff2020, bm); bm.userData.led = led; bm.visible = false; MAPG.add(bm); MX.bombM = bm;
  MX.path = mxPath();
}
/* ---------- início de partida e de rodada ---------- */
function mxReset() {
  modeWin = null; MX.live = false; MX.hill = 1; MX.hillT = 60;
  AG.forEach(a => { a.inf = false; a.chute = false; a.bomb = false; a.esc = false; });
  MX.gas = mode === 'br' ? { x: 0, z: 0, r: CFG.half * 1.6, r0: CFG.half * 1.6 } : null;
  MX.hs = mode === 'ref' ? { st: 0, by: null, pos: new THREE.Vector3(), wait: 0 } : null;
  MX.tr = mode === 'cmb' ? { d: 0, cp: 0, idle: 0, pos: new THREE.Vector3(), yaw: 0, push: 0 } : null;
  MX.sd = mode === 'sd' ? { round: 0, t: 100, st: 0, bomb: null, bt: 0, plant: 0, defuse: 0, next: 0 } : null;
  if (MX.hs) MX.hs.pos.copy(OB.fl[1] ? OB.fl[1].home : new THREE.Vector3());
  if (MX.tr && MX.path) MX.tr.pos.copy(MX.path[0]);
  mxShow();
}
function mxShow() {
  MX.gasM && (MX.gasM.visible = mode === 'br' && !!MX.gas);
  MX.hsM && (MX.hsM.visible = mode === 'ref'); MX.heli && (MX.heli.visible = mode === 'ref');
  MX.trM && (MX.trM.visible = mode === 'cmb'); MX.bombM && (MX.bombM.visible = mode === 'sd' && !!(MX.sd && (MX.sd.st === 1 || MX.sd.bombDrop)));
  if (mode === 'ref' && MX.heli && OB.fl[0]) { MX.heli.position.copy(OB.fl[0].home); MX.heli.position.x += 3; }
}
// chamado quando a contagem termina e a partida começa
function mxOnPlay() {
  MX.live = true;
  if (mode === 'inf') {
    const L = AG.filter(a => a.active); L.forEach(a => { a.team = 0; a.inf = false; });
    const z = L[Math.random() * L.length | 0]; if (z) infect(z, true);
    objNoteAll('☣ INFECÇÃO! FUJA DE ' + (z ? z.name : '?'));
  }
  if (mode === 'br') {
    const S = SPAWNS[Math.random() * SPAWNS.length | 0]; MX.gas.x = S[0]; MX.gas.z = S[1];
    AG.forEach(a => { if (!a.active) return; const ang = Math.random() * Math.PI * 2, r = Math.random() * CFG.half * .8; a.pos.set(Math.cos(ang) * r, 38 + Math.random() * 6, Math.sin(ang) * r); a.vy = 0; a.vel.set(0, 0); a.chute = true; a.ground = false; a.inv = 0;
      a.w = {}; a.st = {}; a.slots = [null, null]; giveWeapon(a, 'sec', 'knife', {}); setWeapon(a, 'knife'); a.expN = 0; a.tacN = 0;
      if (!a.bot) note(a, '🪂 ESCOLHA ONDE CAIR · PEGUE ARMAS NO CHÃO', true); });
    // armas espalhadas pelo mapa
    const W = ['rifle', 'smg', 'shotgun', 'dmr', 'ak', 'burst', 'lmg', 'sniper', 'pistol', 'revolver'];
    for (let k = 0; k < 26; k++) { const s = SPAWNS[k % SPAWNS.length], x = s[0] + rnd(-6, 6), z = s[1] + rnd(-6, 6); if (!freeSpot(x, z, .5)) continue; dropPick(x, z, k % 4 === 3 ? pick(['hp', 'armor', 'ammo', 'gren']) : pick(W), groundAt(x, (s[2] || 0) + 2, z)); PICK[PICK.length - 1].drop = 1e9; }
    DROPS.forEach(k => { if (k.active) k.drop = 1e9; });
  }
  if (mode === 'sd') sdRound(true);
}
function infect(a, first) {
  a.inf = true; a.team = 1;
  if (!first) { note(a, '☣ VOCÊ FOI INFECTADO', true); feed(`☣ ${agLabel(a)} virou infectado`); }
  if (a.alive) { resetLoadout(a); a.hp = 150; }
}
function sdRound(first) {
  const S = MX.sd; S.round++; S.t = 100; S.st = 0; S.bt = 0; S.plant = S.defuse = 0; S.bombDrop = null; S.next = 0;
  AG.forEach(a => { a.bomb = false; if (!a.active) return; spawn(a, true); a.inv = 2; });
  const atk = AG.filter(a => a.active && a.alive && a.team === 0); const c = atk[Math.random() * atk.length | 0];
  if (c) { c.bomb = true; if (!c.bot) note(c, '💣 VOCÊ ESTÁ COM A BOMBA · PLANTE EM A OU C', true); }
  objNoteAll(`RODADA ${S.round} · AZUL ATACA, VERMELHA DEFENDE`);
}
function sdEnd(w, why) {
  const S = MX.sd; if (S.next) return; teamS[w]++; S.next = 4; S.st = 3;
  objNoteAll(`${why} · RODADA DA EQUIPE ${AS.TEAMNOME[w]} (${teamS[0]}×${teamS[1]})`);
  AG.forEach(a => { if (a.active && a.team === w && !a.bot) a.caps = (a.caps || 0) + .5; });
  if (teamS[w] >= 4) { modeWin = { team: w }; setTimeout(() => { if (state === 'play') endMatch(); }, 1500); }
}
/* ---------- atualização (anfitrião) ---------- */
function mxUpdate(dt) {
  mxShow();
  if (!MX.live || state !== 'play') return;
  const alive = AG.filter(a => a.active && a.alive);
  if (mode === 'rei') {
    MX.hillT -= dt;
    if (MX.hillT <= 0) { let k; do k = Math.random() * OB.pt.length | 0; while (OB.pt.length > 1 && k === MX.hill); MX.hill = k; MX.hillT = 60; OB.pt.forEach(p => { p.own = -1; p.pr = 0; }); objNoteAll(`👑 A ZONA MUDOU PARA ${'ABC'[k]}`); }
  }
  if (mode === 'inf') {
    const hum = AG.filter(a => a.active && !a.inf);
    if (!hum.length) { modeWin = { team: 1 }; teamS[1] = 1; objNoteAll('☣ TODOS INFECTADOS'); endMatch(); }
  }
  if (mode === 'br' && MX.gas) {
    const G = MX.gas, el = SET.time - matchT, rmin = 5;
    G.r = el < 30 ? G.r0 : Math.max(rmin, G.r0 - (G.r0 - rmin) * Math.min(1, (el - 30) / Math.max(30, SET.time - 60)));
    AG.forEach(a => { if (!a.active || !a.alive) return; if (a.chute && a.ground) a.chute = false; if (Math.hypot(a.pos.x - G.x, a.pos.z - G.z) > G.r) { a.gasT = (a.gasT || 0) - dt; if (a.gasT <= 0) { a.gasT = .5; damage(a, 3, null, 'GÁS', null, true); if (!a.bot) note(a, '☠ VOLTE PARA A ÁREA SEGURA'); } } });
    const vivos = AG.filter(a => a.active && a.alive);
    if (vivos.length <= 1 && AG.filter(a => a.active).length > 1) { modeWin = { ag: vivos[0] || null }; if (vivos[0]) objNoteAll(`🏆 ${vivos[0].name} É O ÚLTIMO DE PÉ`); endMatch(); }
  }
  if (mode === 'ref' && MX.hs) {
    const S = MX.hs, home = OB.fl[1].home, ext = OB.fl[0].home;
    if (S.st === 1) {
      const a = S.by;
      if (!a || !a.alive || !a.active) { S.st = 2; S.wait = 20; S.by = null; if (a) a.esc = false; objNoteAll('🧍 O REFÉM FICOU PARADO'); }
      else {
        const bx = a.pos.x + Math.sin(a.yaw) * 1.6, bz = a.pos.z + Math.cos(a.yaw) * 1.6, dx = bx - S.pos.x, dz = bz - S.pos.z, d = Math.hypot(dx, dz);
        if (d > .3) { const st = Math.min(d, 7 * dt) / d; S.pos.x += dx * st; S.pos.z += dz * st; }
        S.pos.y += (a.pos.y - S.pos.y) * Math.min(1, dt * 6);
        if (Math.hypot(a.pos.x - ext.x, a.pos.z - ext.z) < 3.5 && Math.hypot(S.pos.x - ext.x, S.pos.z - ext.z) < 6) {
          teamS[0]++; a.caps = (a.caps || 0) + 1; a.esc = false; S.st = 0; S.by = null; S.pos.copy(home);
          objNoteAll(`🚁 ${agLabel(a)} RESGATOU O REFÉM (${teamS[0]}/2)`);
          if (teamS[0] >= 2) { modeWin = { team: 0 }; setTimeout(() => { if (state === 'play') endMatch(); }, 1200); }
        }
      }
    } else {
      if (S.st === 2) { S.wait -= dt; if (S.wait <= 0) { S.st = 0; S.pos.copy(home); objNoteAll('🧍 O REFÉM VOLTOU PARA O CATIVEIRO'); } }
      for (const a of alive) {
        if (Math.hypot(a.pos.x - S.pos.x, a.pos.z - S.pos.z) > 1.8 || Math.abs(a.pos.y - S.pos.y) > 2) continue;
        if (a.team === 0) { S.st = 1; S.by = a; a.esc = true; objNoteAll(`🧍 ${agLabel(a)} ESTÁ COM O REFÉM`); if (!a.bot) note(a, 'LEVE O REFÉM ATÉ O HELICÓPTERO', true); break; }
        else if (S.st === 2) { S.st = 0; S.pos.copy(home); objNoteAll('🧍 REFÉM DE VOLTA AO CATIVEIRO'); break; }
      }
    }
  }
  if (mode === 'cmb' && MX.tr && MX.path) {
    const T = MX.tr, P = MX.path;
    const n0 = alive.filter(a => a.team === 0 && a.pos.distanceTo(T.pos) < 7).length, n1 = alive.filter(a => a.team === 1 && a.pos.distanceTo(T.pos) < 7).length;
    T.push = n0 && !n1 ? 1 : n1 && !n0 ? -1 : 0;
    if (T.push > 0) { T.d += dt * (1.9 + .25 * Math.min(3, n0 - 1)); T.idle = 0; }
    else if (!n0) { T.idle += dt; if (T.idle > 10) T.d = Math.max(segStart(T.cp), T.d - dt * .6); }
    // posição na rota
    let d = T.d, k = 0; while (k < P.length - 2 && d > P[k].distanceTo(P[k + 1])) { d -= P[k].distanceTo(P[k + 1]); k++; }
    const A = P[k], B = P[k + 1], L = A.distanceTo(B) || 1, u = Math.min(1, d / L);
    T.pos.set(A.x + (B.x - A.x) * u, 0, A.z + (B.z - A.z) * u); T.pos.y = groundAt(T.pos.x, Math.max(A.y, B.y) + 1, T.pos.z); T.yaw = Math.atan2(-(B.x - A.x), -(B.z - A.z));
    if (k > T.cp) { T.cp = k; matchT += 60; teamS[0] = k; objNoteAll(`🚚 COMBOIO PASSOU DO PONTO ${'ABC'[k - 1] || ''} · +1 MIN`); }
    if (k === P.length - 2 && u >= 1) { teamS[0] = P.length - 1; modeWin = { team: 0 }; objNoteAll('🚚 COMBOIO CHEGOU! AZUL VENCE'); endMatch(); }
  }
  if (mode === 'sd' && MX.sd) {
    const S = MX.sd;
    if (S.next) { S.next -= dt; if (S.next <= 0 && state === 'play' && !modeWin) sdRound(false); matchT = Math.max(1, S.t); return; }
    const sites = [OB.pt[0], OB.pt[2]].filter(Boolean);
    if (S.st === 0) {
      S.t -= dt;
      const car = AG.find(a => a.bomb && a.active && a.alive);
      if (!car) { // bomba no chão
        const drop = S.bombDrop || (S.bombDrop = AG.find(a => a.bomb) ? AG.find(a => a.bomb).pos.clone() : null);
        AG.forEach(a => a.bomb = false);
        if (drop) { MX.bombM.position.copy(drop); for (const a of alive) if (a.team === 0 && Math.hypot(a.pos.x - drop.x, a.pos.z - drop.z) < 1.6) { a.bomb = true; S.bombDrop = null; if (!a.bot) note(a, '💣 VOCÊ PEGOU A BOMBA', true); break; } }
      } else {
        S.bombDrop = null;
        const site = sites.find(p => Math.hypot(car.pos.x - p.pos.x, car.pos.z - p.pos.z) < DOM_R && Math.abs(car.pos.y - p.pos.y) < 2.5);
        if (site && car.vel.length() < 1.2) { S.plant += dt; if (!car.bot) car.hint = `💣 PLANTANDO… ${Math.max(0, 3 - S.plant).toFixed(1)}s`; if (S.plant >= 3) { S.st = 1; S.bt = 35; S.bomb = car.pos.clone(); car.bomb = false; car.caps = (car.caps || 0) + 1; MX.bombM.position.copy(S.bomb); objNoteAll(`💣 BOMBA PLANTADA NO PONTO ${'ABC'[site.k]} · 35s`); } }
        else S.plant = 0;
      }
      if (S.t <= 0) sdEnd(1, 'TEMPO ESGOTADO');
      else if (!alive.some(a => a.team === 0)) sdEnd(1, 'ATACANTES ELIMINADOS');
      else if (!alive.some(a => a.team === 1)) sdEnd(0, 'DEFENSORES ELIMINADOS');
    } else if (S.st === 1) {
      S.bt -= dt; MX.bombM.userData.led.visible = Math.sin(performance.now() / (S.bt < 10 ? 60 : 160)) > 0;
      const df = alive.find(a => a.team === 1 && Math.hypot(a.pos.x - S.bomb.x, a.pos.z - S.bomb.z) < 1.8 && a.vel.length() < 1.2);
      if (df) { S.defuse += dt; if (!df.bot) df.hint = `✂ DESARMANDO… ${Math.max(0, 5 - S.defuse).toFixed(1)}s`; if (S.defuse >= 5) { df.caps = (df.caps || 0) + 1; S.st = 2; sdEnd(1, '✂ BOMBA DESARMADA'); } } else S.defuse = 0;
      if (S.bt <= 0 && S.st === 1) { S.st = 2; explode(S.bomb.clone().setY(S.bomb.y + .5), null, 14, 300, 'BOMBA'); sdEnd(0, '💥 A BOMBA EXPLODIU'); }
      else if (S.st === 1 && !alive.some(a => a.team === 1)) sdEnd(0, 'DEFENSORES ELIMINADOS');
    }
    matchT = Math.max(1, S.st === 1 ? S.bt : S.t);
  }
}
function segStart(cp) { let s = 0; for (let k = 0; k < cp; k++) s += MX.path[k].distanceTo(MX.path[k + 1]); return s; }
/* ---------- desenho (todos) ---------- */
function mxAnim(dt, t) {
  mxShow();
  if (MX.gasM && MX.gasM.visible && MX.gas) { MX.gasM.position.set(MX.gas.x, 20, MX.gas.z); MX.gasM.scale.set(MX.gas.r, 1, MX.gas.r); }
  if (MX.hsM && MX.hsM.visible && MX.hs) { MX.hsM.position.copy(MX.hs.pos); if (MX.hs.by) MX.hsM.rotation.y = MX.hs.by.yaw; }
  if (MX.heli && MX.heli.visible) MX.heli.userData.rot.rotation.y = t * 9;
  if (MX.trM && MX.trM.visible && MX.tr) { MX.trM.position.copy(MX.tr.pos); MX.trM.rotation.y = MX.tr.yaw; MX.trM.userData.ring.material.color.setHex(MX.tr.push > 0 ? 0x2f7dff : MX.tr.push < 0 ? 0xff3b3b : 0xaaaaaa); }
  if (MX.bombM && MX.sd) { const S = MX.sd; MX.bombM.visible = mode === 'sd' && (S.st === 1 || !!S.bombDrop); if (S.st === 1 && S.bomb) MX.bombM.position.copy(S.bomb); else if (S.bombDrop) MX.bombM.position.copy(S.bombDrop); }
  AG.forEach(a => { if (!a.chuteM) { if (!a.chute) return; const c = new THREE.Mesh(new THREE.SphereGeometry(1.6, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: AS.PCOL[a.i % 6] ? new THREE.Color(AS.PCOL[a.i % 6]) : 0xffffff, side: THREE.DoubleSide })); c.scale.y = .55; a.chuteM = c; scene.add(c); }
    a.chuteM.visible = !!a.chute && a.alive && a.active; if (a.chuteM.visible) a.chuteM.position.set(a.pos.x, a.pos.y + 3.4, a.pos.z); });
}
function mxSnap() {
  if (!['rei', 'inf', 'br', 'sd', 'ref', 'cmb'].includes(mode)) return 0;
  const o = { h: MX.hill, ht: Math.ceil(MX.hillT) };
  if (MX.gas) o.g = [r2(MX.gas.x), r2(MX.gas.z), r2(MX.gas.r)];
  if (MX.hs) o.r = [MX.hs.st, r2(MX.hs.pos.x), r2(MX.hs.pos.y), r2(MX.hs.pos.z), MX.hs.by ? MX.hs.by.i : -1];
  if (MX.tr) o.c = [r2(MX.tr.pos.x), r2(MX.tr.pos.y), r2(MX.tr.pos.z), +MX.tr.yaw.toFixed(2), MX.tr.push, MX.tr.cp, Math.round(MX.tr.d / Math.max(1, segStart(MX.path.length - 1)) * 100)];
  if (MX.sd) { const S = MX.sd; o.s = [S.round, S.st, S.bomb ? r2(S.bomb.x) : 0, S.bomb ? r2(S.bomb.y) : 0, S.bomb ? r2(S.bomb.z) : 0, S.bombDrop ? [r2(S.bombDrop.x), r2(S.bombDrop.y), r2(S.bombDrop.z)] : 0]; }
  o.w = modeWin ? (modeWin.team !== undefined ? 't' + modeWin.team : modeWin.ag ? 'a' + modeWin.ag.i : 0) : 0;
  o.i = AG.filter(a => a.inf).map(a => a.i); o.ch = AG.filter(a => a.chute).map(a => a.i); o.b = (AG.find(a => a.bomb) || {}).i;
  return o;
}
function mxApply(o) {
  if (!o) { modeWin = null; return; }
  modeWin = !o.w ? null : o.w[0] === 't' ? { team: +o.w.slice(1) } : { ag: AG[+o.w.slice(1)] || null };
  MX.hill = o.h; MX.hillT = o.ht;
  if (o.g) MX.gas = { x: o.g[0], z: o.g[1], r: o.g[2] };
  if (o.r) { MX.hs = MX.hs || { pos: new THREE.Vector3() }; MX.hs.st = o.r[0]; MX.hs.pos.set(o.r[1], o.r[2], o.r[3]); MX.hs.by = o.r[4] >= 0 ? AG[o.r[4]] : null; }
  if (o.c) { MX.tr = MX.tr || { pos: new THREE.Vector3() }; MX.tr.pos.set(o.c[0], o.c[1], o.c[2]); MX.tr.yaw = o.c[3]; MX.tr.push = o.c[4]; MX.tr.cp = o.c[5]; MX.tr.pct = o.c[6]; }
  if (o.s) { MX.sd = MX.sd || {}; const S = MX.sd; S.round = o.s[0]; S.st = o.s[1]; S.bomb = S.st === 1 ? new THREE.Vector3(o.s[2], o.s[3], o.s[4]) : null; S.bombDrop = o.s[5] ? new THREE.Vector3(...o.s[5]) : null; }
  AG.forEach(a => { a.inf = o.i.includes(a.i); a.chute = o.ch.includes(a.i); a.bomb = o.b === a.i; });
}
function mxHtml(tm) {
  const T = (t, v) => `<span class="a" style="background:${AS.TEAMCOL[t]}">${v}</span>`;
  if (mode === 'rei') return `${T(0, teamS[0])}<span class="a" style="background:#c9a227">👑 ${'ABC'[MX.hill]} · ${Math.ceil(MX.hillT)}s</span><span class="m">${tm}</span>${T(1, teamS[1])}`;
  if (mode === 'inf') { const h = AG.filter(a => a.active && !a.inf).length, z = AG.filter(a => a.active && a.inf).length; return `<span class="a" style="background:${AS.TEAMCOL[0]}">🧍 ${h}</span><span class="m">${tm}</span><span class="a" style="background:#3f8f2a">☣ ${z}</span>`; }
  if (mode === 'br') { const v = AG.filter(a => a.active && a.alive).length; return `<span class="a" style="background:#7a2bb8">☠ GÁS</span><span class="m">${tm}</span><span class="a" style="background:#333">VIVOS ${v}</span>`; }
  if (mode === 'sd') { const S = MX.sd || {}; return `${T(0, teamS[0])}<span class="a" style="background:#333">R${S.round || 1}${S.st === 1 ? ' 💣' : ''}</span><span class="m">${tm}</span>${T(1, teamS[1])}`; }
  if (mode === 'ref') return `${T(0, '🚁 ' + teamS[0] + '/2')}<span class="m">${tm}</span>${T(1, '🧍 ' + (MX.hs && MX.hs.st === 1 ? 'FUGINDO' : 'PRESO'))}`;
  if (mode === 'cmb') { const p = MX.tr ? (MX.tr.pct !== undefined ? MX.tr.pct : Math.round(MX.tr.d / Math.max(1, segStart(MX.path.length - 1)) * 100)) : 0; return `${T(0, '🚚 ' + p + '%')}<span class="m">${tm}</span>${T(1, MX.tr && MX.tr.push < 0 ? 'PARADO' : 'DEFESA')}`; }
  return '';
}
// para onde os bots vão nos modos extras
function mxGoal(b) {
  const V = (p, s = 2) => new THREE.Vector3(p.x + rnd(-s, s), p.y, p.z + rnd(-s, s));
  if (mode === 'rei') { const p = OB.pt[MX.hill]; return p ? V(p.pos, 2.5) : null; }
  if (mode === 'br' && !b.slots[0]) { let best = null, bd = 60; PICK.forEach(k => { if (k.active && WEAP[k.type] && !WEAP[k.type].melee) { const d = Math.hypot(k.x - b.pos.x, k.z - b.pos.z); if (d < bd) { bd = d; best = k; } } }); if (best) return new THREE.Vector3(best.x, best.y, best.z); }
  if (mode === 'br' && MX.gas) { if (Math.hypot(b.pos.x - MX.gas.x, b.pos.z - MX.gas.z) > MX.gas.r * .8) return V({ x: MX.gas.x, y: 0, z: MX.gas.z }, MX.gas.r * .3); return null; }
  if (mode === 'inf') { if (!b.inf) return null; const h = AG.filter(a => a.active && a.alive && !a.inf).sort((x, y) => x.pos.distanceTo(b.pos) - y.pos.distanceTo(b.pos))[0]; return h ? V(h.pos, .5) : null; }
  if (mode === 'ref' && MX.hs) { if (b.esc) return V(OB.fl[0].home, .5); return b.team === 0 ? V(MX.hs.pos, .3) : V(MX.hs.st === 1 && MX.hs.by ? MX.hs.by.pos : OB.fl[1].home, MX.hs.st === 1 ? .5 : 5); }
  if (mode === 'cmb' && MX.tr) return V(MX.tr.pos, 4);
  if (mode === 'sd' && MX.sd) { const S = MX.sd, sites = [OB.pt[0], OB.pt[2]].filter(Boolean); if (!sites.length) return null;
    if (S.st === 1 && S.bomb) return V(S.bomb, b.team === 1 ? .3 : 4);
    if (b.team === 0 && S.bombDrop) return V(S.bombDrop, .3);
    const s = sites[(b.i + S.round) % sites.length]; return V(s.pos, b.bomb ? .5 : 3); }
  return null;
}

/* ================= DIA E NOITE (noite a cada 5 minutos) + LANTERNA ================= */
const DN = { base: null, k: -1 };
const noiteOn = () => SET.noite !== 'off' && MAPID !== 'galpao' && (state === 'play' || state === 'countdown' || state === 'end');
function nightK() {
  if (!noiteOn()) return 0;
  const el = ((SET.time || 360) - matchT) % 300; // 0-210 dia · 210-225 anoitece · 225-285 noite · 285-300 amanhece
  return el < 210 ? 0 : el < 225 ? (el - 210) / 15 : el < 285 ? 1 : 1 - (el - 285) / 15;
}
const NIGHTC = new THREE.Color(0x0a1020), DNC = new THREE.Color(), DNT = new THREE.Color();
const flash = new THREE.SpotLight(0xfff2d8, 0, 34, .42, .5, 1.4); flash.castShadow = false; scene.add(flash, flash.target);
function dayNight(dt) {
  const E = (MAPS[MAPID] || {}).env; if (!E || !DN.base) return;
  const k = Math.min(isTV ? .75 : .92, nightK());
  if (Math.abs(k - DN.k) < .004) { if (k !== DN.k0) { DN.k0 = k; GFX.setTime(k); } return; } DN.k = k;
  GFX.setTime(k); ENV.far = GFX.fogFar;
}
// lanterna do jogador local (online) e feixe visível dos outros
const BEAMG = new THREE.ConeGeometry(.9, 9, 12, 1, true); BEAMG.translate(0, -4.5, 0); BEAMG.rotateX(-Math.PI / 2);
const BEAMM = new THREE.MeshBasicMaterial({ color: 0xfff0c8, transparent: true, opacity: .07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
function flashUpd(me) {
  const k = DN.k > 0 ? DN.k : 0, on = k > .35;
  flash.intensity = on && ROLE !== 'tv' && me && me.alive ? 1.6 * k : 0;
  if (flash.intensity > 0) { const c = me.cam; flash.position.copy(c.position); DNT.set(0, 0, -1); const d = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion); flash.target.position.copy(c.position).addScaledVector(d, 10); flash.target.updateMatrixWorld(); }
  AG.forEach(a => {
    if (!a.beam) { if (!on) return; a.beam = new THREE.Mesh(BEAMG, BEAMM); scene.add(a.beam); }
    const vis = on && a.active && a.alive && a.body.visible && !(ROLE !== 'tv' && a === me);
    a.beam.visible = vis; if (!vis) return;
    a.beam.position.set(a.pos.x - Math.sin(a.yaw) * .3, a.pos.y + (a.crouch ? 1 : 1.45), a.pos.z - Math.cos(a.yaw) * .3); a.beam.rotation.set(a.pitch, a.yaw, 0, 'YXZ');
  });
}

/* ================= CÃO DE GUERRA (4 abates seguidos) ================= */
const DOGS = [], DOGMAT = lam({ color: 0x5a3a22 }), DOGMAT2 = lam({ color: 0x2a1a10 });
function dogModel() {
  const g = new THREE.Group(), add = (w, h, d, x, y, z, m, p = g) => { const b = new THREE.Mesh(BOXG, m); b.scale.set(w, h, d); b.position.set(x, y, z); p.add(b); return b; };
  add(.36, .34, .9, 0, .62, 0, DOGMAT); add(.3, .28, .34, 0, .86, -.55, DOGMAT); add(.16, .14, .2, 0, .8, -.78, DOGMAT2); add(.07, .14, .07, -.1, 1.04, -.52, DOGMAT2); add(.07, .14, .07, .1, 1.04, -.52, DOGMAT2);
  const tail = add(.06, .06, .34, 0, .78, .55, DOGMAT); tail.rotation.x = -.6;
  const legs = [[-.12, -.3], [.12, -.3], [-.12, .32], [.12, .32]].map(([x, z]) => { const L = new THREE.Group(); L.position.set(x, .5, z); add(.09, .5, .09, 0, -.25, 0, DOGMAT2, L); g.add(L); return L; });
  const vest = add(.38, .2, .5, 0, .72, -.05, lam({ color: 0x2b3a1e }));
  const hb = new THREE.Mesh(new THREE.BoxGeometry(.5, .6, 1.2), new THREE.MeshBasicMaterial({ visible: false })); hb.position.y = .6; g.add(hb); RAYOBJ.push(hb);
  g.userData = { legs, tail, hb }; scene.add(g); CORPO.vesteNpc(g, g.userData, 'cao'); return g;
}
function spawnDog(own) {
  let d = DOGS.find(x => !x.on); if (!d) { d = { g: dogModel(), pos: new THREE.Vector3(), vy: 0 }; d.g.userData.hb.userData = { dog: d }; DOGS.push(d); }
  Object.assign(d, { on: true, own, hp: 60, t: 40, bite: 0, tg: null, yaw: own.yaw, run: 0, ph: 0 });
  d.pos.set(own.pos.x + Math.sin(own.yaw) * -1.2, own.pos.y, own.pos.z + Math.cos(own.yaw) * -1.2); d.g.visible = true;
  feed(`${agLabel(own)} soltou o CÃO DE GUERRA 🐕`); AG.forEach(o => { if (o.active && o.alive && enemies(own, o)) note(o, '🐕 CÃO INIMIGO SOLTO', true); });
  sfxAt('wave', d.pos, .7, null);
}
function hurtDog(d, dmg, by) { if (!d.on || (by && !enemies(by, d.own))) return; d.hp -= dmg; if (by && !by.bot) dmgNum(by, dmg, false); if (d.hp <= 0) { d.on = false; d.g.visible = false; feed(`${by ? agLabel(by) : ''} abateu o cão de ${agLabel(d.own)}`); } }
function updDogs(dt) {
  for (const d of DOGS) {
    if (!d.on) continue;
    d.t -= dt; if (d.t <= 0 || !d.own.active || state !== 'play') { d.on = false; d.g.visible = false; continue; }
    if (!d.tg || !d.tg.alive || !d.tg.active) { let best = null, bd = 42; AG.forEach(o => { if (!o.active || !o.alive || !enemies(d.own, o) || o.inv > 1) return; const q = o.pos.distanceTo(d.pos); if (q < bd) { bd = q; best = o; } }); d.tg = best; }
    const goal = d.tg ? d.tg.pos : d.own.pos, dx = goal.x - d.pos.x, dz = goal.z - d.pos.z, dist = Math.hypot(dx, dz);
    d.bite -= dt; d.run = 0;
    if (d.tg && dist < 1.3 && Math.abs(d.tg.pos.y - d.pos.y) < 1.5) { if (d.bite <= 0) { d.bite = .9; damage(d.tg, 35, d.own, 'CÃO', d.pos); sfxAt('hurt', d.pos, .6, null); } }
    else if (dist > (d.tg ? .9 : 2.5)) {
      const sp = d.tg ? 8.5 : 6; d.pos.x += dx / dist * sp * dt; d.pos.z += dz / dist * sp * dt; d.run = d.tg ? 2 : 1;
      d.yaw = Math.atan2(-dx, -dz);
      const gh = collide(d, .3, .9); d.vy -= CFG.gravity * dt; d.pos.y += d.vy * dt; if (d.pos.y <= gh) { d.pos.y = gh; d.vy = 0; } else if (d.vy <= 0 && d.pos.y - gh < .6) { d.pos.y = gh; d.vy = 0; }
      if (dist > 30 && !d.tg) d.pos.copy(d.own.pos);
    }
  }
}
function dogAnim(dt) {
  for (const d of DOGS) { if (!d.g.visible) continue; d.ph = (d.ph || 0) + dt * (d.run ? (d.run > 1 ? 18 : 11) : 0); const s = Math.sin(d.ph) * (d.run ? .7 : 0), L = d.g.userData.legs;
    L[0].rotation.x = s; L[3].rotation.x = s; L[1].rotation.x = -s; L[2].rotation.x = -s; d.g.userData.tail.rotation.y = Math.sin(performance.now() / 120) * .5;
    d.g.position.set(d.pos.x, d.pos.y + Math.abs(Math.sin(d.ph)) * .05, d.pos.z); d.g.rotation.y = d.yaw; }
}
function dogSnap() { return DOGS.map(d => d.on ? [r2(d.pos.x), r2(d.pos.y), r2(d.pos.z), +d.yaw.toFixed(2), d.run] : 0); }
function dogApply(L) {
  (L || []).forEach((r, k) => { let d = DOGS[k]; if (!d) { d = { g: dogModel(), pos: new THREE.Vector3(), vy: 0, on: false }; d.g.userData.hb.userData = { dog: d }; DOGS.push(d); }
    if (!r) { d.on = false; d.g.visible = false; return; } if (!d.on) d.pos.set(r[0], r[1], r[2]); d.on = true; d.g.visible = true; d.tx = r[0]; d.ty = r[1]; d.tz = r[2]; d.yaw = r[3]; d.run = r[4]; });
  for (let k = (L || []).length; k < DOGS.length; k++) { DOGS[k].on = false; DOGS[k].g.visible = false; }
}
function dogClient(dt) { const k = Math.min(1, dt * 12); DOGS.forEach(d => { if (d.on && d.tx !== undefined) { d.pos.x += (d.tx - d.pos.x) * k; d.pos.y += (d.ty - d.pos.y) * k; d.pos.z += (d.tz - d.pos.z) * k; } }); }


/* ================= NAVEGAÇÃO DOS BOTS =================
   Grade de pontos andáveis (vários andares por célula) ligada aos vizinhos.
   O bot pede um caminho (A*) até o objetivo e segue ponto a ponto: contorna paredes,
   usa rampas, escadarias e pula de lajes baixas. */
const NAV = { C: 2, N: 0, cells: null, nodes: [] };
const NV_A = new THREE.Vector3(), NV_B = new THREE.Vector3();
function navBuild() {
  const soft = OBS.filter(o => o.soft && !o.off); soft.forEach(o => o.off = true);
  try { navBuild0(); } finally { soft.forEach(o => o.off = false); }
}
function navBuild0() {
  const C = NAV.C, H = CFG.half - .8, N = Math.ceil(H * 2 / C), cells = new Array(N * N), nodes = [];
  NAV.N = N; NAV.H = H; NAV.cells = cells; NAV.nodes = nodes; NAV.map = MAPID;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -H + C * (i + .5), z = -H + C * (j + .5), list = [];
    let y = 60, guard = 0;
    while (guard++ < 8) {
      const h = groundAt(x, y, z);
      if (colFree(x, z, .38, h + .35, h + 1.75) && !list.some(n => Math.abs(n.h - h) < .5)) { const n = { k: nodes.length, x, z, h, i, j, e: [] }; nodes.push(n); list.push(n); }
      if (h <= 0.01) break; y = h - .6;
    }
    cells[j * N + i] = list;
  }
  const pass = (a, b) => { // caminho reto entre dois pontos vizinhos está livre?
    const top = Math.max(a.h, b.h);
    for (const t of [.33, .66]) { const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, g = groundAt(x, top + .3, z); if (g < Math.min(a.h, b.h) - 3.6) return false; if (!colFree(x, z, .3, Math.max(g, Math.min(a.h, b.h)) + .4, top + 1.6)) return false; }
    return true;
  };
  for (const n of nodes) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    if (!di && !dj) continue; const i = n.i + di, j = n.j + dj; if (i < 0 || j < 0 || i >= N || j >= N) continue;
    for (const m of cells[j * N + i]) {
      const dh = m.h - n.h;
      if (dh > 1.55 || dh < -3.6) continue; // sobe até 1,55 m (pulo ou escalada de mureta); desce até 3,6 m
      if (di && dj && !(pass(n, cells[n.j * N + i].find(q => Math.abs(q.h - n.h) < 1.3) || n) && pass(n, cells[j * N + n.i].find(q => Math.abs(q.h - n.h) < 1.3) || n))) continue;
      if (!pass(n, m)) continue;
      n.e.push([m.k, Math.hypot(m.x - n.x, m.z - n.z) + Math.max(0, dh) * 1.5]);
    }
  }
  // escadas de mão: liga a base ao topo
  for (const l of LADDERS) { const cx = (l.x0 + l.x1) / 2, cz = (l.z0 + l.z1) / 2, lo = navNear(cx, l.y0 || 0, cz, 3), hi = navNear(cx, l.top, cz, 3.2); if (lo && hi && lo !== hi && hi.h > lo.h) { lo.e.push([hi.k, 6]); hi.e.push([lo.k, 4]); } }
}
function navNear(x, y, z, maxD = 4) {
  if (!NAV.cells) return null;
  const C = NAV.C, N = NAV.N, ci = Math.floor((x + NAV.H) / C), cj = Math.floor((z + NAV.H) / C); let best = null, bd = 1e9;
  for (let dj = -2; dj <= 2; dj++) for (let di = -2; di <= 2; di++) { const i = ci + di, j = cj + dj; if (i < 0 || j < 0 || i >= N || j >= N) continue;
    for (const n of NAV.cells[j * N + i]) { const d = Math.hypot(n.x - x, n.z - z) + Math.abs(n.h - y) * 3; if (d < bd && (n.e.length || d < 1)) { bd = d; best = n; } } }
  return bd <= maxD * 3 ? best : null;
}
function navPath(a, b) { // A*
  const nodes = NAV.nodes, open = [a.k], g = new Map([[a.k, 0]]), from = new Map(), hz = n => Math.hypot(n.x - b.x, n.z - b.z) + Math.abs(n.h - b.h);
  const f = new Map([[a.k, hz(a)]]), closed = new Set(); let it = 0;
  while (open.length && it++ < 4000) {
    let bi = 0; for (let k = 1; k < open.length; k++) if (f.get(open[k]) < f.get(open[bi])) bi = k;
    const cur = open[bi]; open.splice(bi, 1);
    if (cur === b.k) { const out = [nodes[cur]]; let c = cur; while (from.has(c)) { c = from.get(c); out.push(nodes[c]); } return out.reverse(); }
    closed.add(cur);
    for (const [m, w] of nodes[cur].e) { if (closed.has(m)) continue; const ng = g.get(cur) + w; if (ng < (g.has(m) ? g.get(m) : 1e9)) { from.set(m, cur); g.set(m, ng); f.set(m, ng + hz(nodes[m])); if (!open.includes(m)) open.push(m); } }
  }
  return null;
}
// devolve o próximo ponto que o bot deve buscar para chegar em "goal"
function navStep(b, goal) {
  if (!NAV.cells || !NAV.nodes.length || NAV.map !== MAPID) return goal;
  const A = b.ai, now = performance.now();
  // perto e no mesmo nível com visão livre: vai direto
  const dd = Math.hypot(goal.x - b.pos.x, goal.z - b.pos.z), gy = goal.y || 0;
  if (dd < 7 && Math.abs(gy - b.pos.y) < .8) { NV_A.set(b.pos.x, b.pos.y + 1, b.pos.z); NV_B.set(goal.x, gy + 1, goal.z); if (!losBlocked(NV_A, NV_B)) { A.path = null; return goal; } }
  const moved = A.pGoal ? Math.hypot(A.pGoal.x - goal.x, A.pGoal.z - goal.z) : 99;
  if (!A.path || moved > 3 || now - (A.pT || 0) > 5000 || A.repath) {
    A.repath = false; A.pT = now; A.pGoal = { x: goal.x, z: goal.z };
    const s = navNear(b.pos.x, b.pos.y, b.pos.z), e = navNear(goal.x, gy, goal.z, 6);
    A.path = s && e ? navPath(s, e) : null; A.pi = 1;
    if (!A.path) return goal;
  }
  const P = A.path; if (!P || A.pi >= P.length) { A.path = null; return goal; }
  let n = P[A.pi];
  // já passou? avança (aceita pular pontos se o próximo está à vista)
  while (A.pi < P.length - 1 && Math.hypot(n.x - b.pos.x, n.z - b.pos.z) < 1.3 && Math.abs(n.h - b.pos.y) < 1.4) { A.pi++; n = P[A.pi]; }
  if (A.pi < P.length - 1) { const m = P[A.pi + 1]; if (Math.abs(m.h - b.pos.y) < .4 && Math.abs(n.h - b.pos.y) < .4) { NV_A.set(b.pos.x, b.pos.y + .9, b.pos.z); NV_B.set(m.x, m.h + .9, m.z); if (!losBlocked(NV_A, NV_B)) { A.pi++; n = m; } } }
  if (n.h > b.pos.y + .5 && Math.hypot(n.x - b.pos.x, n.z - b.pos.z) < 2.2 && A.jumpCd <= 0) { b.ctr.j++; A.jumpCd = .8; } // degrau alto: pula
  return { x: n.x, y: n.h, z: n.z };
}

/* ================= moradores e bonde (favela) =================
   Moradores andam pela favela e fogem do tiroteio: matar um custa R$ 50.
   O bonde (facção fictícia, colete e bandana laranja) patrulha e atira em quem aparece: abater vale R$ 70. */
const NPCW = 'BONDE', NCIV = isTV ? 6 : 8, NFAC = isTV ? 3 : 4, NPC = [];
const nSkin = [0xc68e64, 0x8d5a3a, 0x5e3a24, 0xe0b08a, 0xa86f4a], nShirt = [0xe2e2dc, 0x2f6fb4, 0xf2d36b, 0x3ab86a, 0xd8784a, 0x9a7ad6, 0x55a0c8, 0xe48aa0], nPants = [0x2c3a58, 0x3a3a3a, 0x6b5a44, 0x2a4a3a];
const NMAT = lam({ vertexColors: true }), NCOL = new THREE.Color();
// junta várias caixas coloridas numa malha só (1 desenho por parte do corpo)
function boxesGeo(L) {
  const pos = [], nor = [], col = [];
  L.forEach(([w, h, d, x, y, z, c]) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z); NCOL.setHex(c); const P = g.attributes.position.array, N = g.attributes.normal.array; for (let i = 0; i < P.length; i += 3) { pos.push(P[i], P[i + 1], P[i + 2]); nor.push(N[i], N[i + 1], N[i + 2]); col.push(NCOL.r, NCOL.g, NCOL.b); } g.dispose(); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}
for (let i = 0; i < NCIV + NFAC; i++) {
  const fac = i >= NCIV, g = new THREE.Group(), r = rng(900 + i);
  const legL = new THREE.Group(), legR = new THREE.Group(), armL = new THREE.Group(), armR = new THREE.Group();
  legL.position.set(-.13, .85, 0); legR.position.set(.13, .85, 0); armL.position.set(-.35, 1.38, 0); armR.position.set(.35, 1.38, 0);
  g.add(legL, legR, armL, armR);
  const skin = nSkin[r() * nSkin.length | 0], shirt = fac ? 0x23272b : nShirt[r() * nShirt.length | 0], pants = fac ? 0x1e1e22 : nPants[r() * nPants.length | 0], hair = 0x1c1410;
  const body = [[.5, .62, .28, 0, 1.15, 0, shirt], [.3, .3, .3, 0, 1.66, 0, skin], [.31, .1, .31, 0, 1.83, .01, hair]];
  if (fac) body.push([.32, .13, .32, 0, 1.6, -.005, 0xff7a1a], [.54, .4, .32, 0, 1.2, 0, 0x2e3338]);
  const mk = (L, parent) => { const m = new THREE.Mesh(boxesGeo(L), NMAT); m.castShadow = true; parent.add(m); return m; };
  mk(body, g); mk([[.21, .85, .23, 0, -.42, 0, pants]], legL); mk([[.21, .85, .23, 0, -.42, 0, pants]], legR);
  mk([[.14, .6, .14, 0, -.28, 0, fac ? 0x23272b : skin]], armL); mk(fac ? [[.14, .6, .14, 0, -.28, 0, 0x23272b], [.08, .1, .55, 0, -.62, -.22, 0x111111]] : [[.14, .6, .14, 0, -.28, 0, skin]], armR);
  const inv = new THREE.MeshBasicMaterial({ visible: false });
  const n = { g, legL, legR, armL, armR, fac, pos: new THREE.Vector3(0, -50, 0), tx: 0, ty: -50, tz: 0, vy: 0, yaw: 0, alive: false, dying: 0, hp: 0, bob: r() * 6, st: 0, goal: null, flee: 0, fireT: 1, aim: 0, stuck: 0, rt: 0, spd: 0 };
  const hb = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, 1.48, 8), inv); hb.position.y = .74; hb.userData = { npc: n, head: false };
  const hh = new THREE.Mesh(new THREE.SphereGeometry(.24, 8, 6), inv); hh.position.y = 1.66; hh.userData = { npc: n, head: true };
  g.add(hb, hh); RAYOBJ.push(hb, hh);
  g.visible = false; scene.add(g); NPC.push(n);
  CORPO.vesteNpc(g, n, fac ? 'bonde' : i % 2 ? 'civil_f' : 'civil_m', { camisa: shirt, calca: pants, pele: skin }, B => { if (fac) { const arma = () => { if (!MDL.ok) return setTimeout(arma, 500); CORPO.armaNpc(B, gunModel('ak', 0x1e1f1c), MDL.o.g_ak && MDL.o.g_ak.meta); }; arma(); } });
}
const npcOn = () => MAPID === 'favela' && mode !== 'coop';
const npcNodes = () => (MAPS[MAPID] && MAPS[MAPID].npcNodes) || [];
function npcFreeNode(far) {
  const N = npcNodes(); if (!N.length) return null;
  for (let t = 0; t < 30; t++) { const q = N[Math.random() * N.length | 0]; if (!far || AG.every(a => !a.active || !a.alive || Math.hypot(a.pos.x - q[0], a.pos.z - q[1]) > 20)) return q; }
  return N[Math.random() * N.length | 0];
}
function npcSpawn(n) {
  const q = npcFreeNode(true); if (!q) return;
  n.pos.set(q[0] + rnd(-.8, .8), q[2] + .05, q[1] + rnd(-.8, .8)); n.vy = 0; n.alive = true; n.dying = 0; n.hp = n.fac ? 100 : 60; n.flee = 0; n.goal = null; n.fireT = 1 + Math.random(); n.st = 0;
  n.g.visible = true; n.g.rotation.set(0, 0, 0); n.g.position.copy(n.pos);
}
function npcReset() { NPC.forEach(n => { n.alive = false; n.dying = 0; n.g.visible = false; n.pos.set(0, -50, 0); n.rt = 0; if (npcOn()) npcSpawn(n); }); }
function npcHide() { NPC.forEach(n => { n.alive = false; n.dying = 0; n.g.visible = false; n.pos.set(0, -50, 0); }); }
function hurtNpc(n, d, by, head, what) {
  if (!n.alive) return;
  n.hp -= d * (head ? 2 : 1); if (by && !by.bot) dmgNum(by, d * (head ? 2 : 1), head);
  if (!n.fac) n.flee = 6;
  else if (by && by.alive) n.aim = Math.max(n.aim, .4);
  if (n.hp > 0) return;
  n.alive = false; n.dying = 1.6; n.rt = 20; sfxAt('kill', n.pos, .6, null);
  if (!by || by.bot) return;
  if (n.fac) { by.facK = (by.facK | 0) + 1; note(by, 'BONDE ABATIDO  +R$ 70', true); feed(`${agLabel(by)} ✕ bonde · ${what || 'TIRO'}`); vib(by, [30, 40, 60]); }
  else { by.civK = (by.civK | 0) + 1; note(by, 'MORADOR ABATIDO  −R$ 50', true); feed(`${agLabel(by)} matou um morador · −R$ 50`); vib(by, 300); }
}
function npcAnim(n, dt, moving, run) {
  if (n.dying > 0) { n.g.rotation.x = -Math.min(1, (1.6 - n.dying) * 3) * Math.PI / 2; n.g.position.set(n.pos.x, n.pos.y - (n.dying < .5 ? (.5 - n.dying) * 1.5 : 0), n.pos.z); n.g.rotation.y = n.yaw; return; }
  n.bob += dt * (moving ? (run ? 11 : 6.5) : 0);
  const sw = moving ? Math.sin(n.bob) * (run ? .8 : .45) : 0;
  n.legL.rotation.x = sw; n.legR.rotation.x = -sw;
  if (n.fac) { const ai = n.st === 2 ? 1 : 0; n.armR.rotation.x = ai ? -1.5 : -.6 - sw * .2; n.armL.rotation.x = ai ? -1.35 : -sw * .5; n.armL.rotation.z = ai ? -.45 : 0; }
  else if (n.st === 1) { n.armL.rotation.x = n.armR.rotation.x = -2.9 + Math.sin(n.bob * 2) * .2; } // fugindo com as mãos para cima
  else { n.armL.rotation.x = -sw * .7; n.armR.rotation.x = sw * .7; }
  n.g.position.set(n.pos.x, n.pos.y + (moving ? Math.abs(Math.sin(n.bob)) * .04 : 0), n.pos.z); n.g.rotation.y = n.yaw;
}
const NEYE = new THREE.Vector3(), NTG = new THREE.Vector3();
function updNpcs(dt) {
  if (!npcOn()) return;
  for (const n of NPC) {
    if (n.dying > 0) { n.dying -= dt; if (n.dying <= 0) { n.g.visible = false; n.pos.set(0, -50, 0); } else npcAnim(n, dt, false); continue; }
    if (!n.alive) { n.rt -= dt; if (n.rt <= 0) npcSpawn(n); continue; }
    // ouve tiro por perto
    let noise = null; for (const a of AG) if (a.active && a.alive && a.firedT > 1.6 && Math.hypot(a.pos.x - n.pos.x, a.pos.z - n.pos.z) < 22) { noise = a; break; }
    if (!n.fac && noise && n.flee <= 0) { n.flee = 7; n.goal = null; }
    // bonde: procura alvo
    let tg = null;
    if (n.fac) {
      let bd = 26; NEYE.set(n.pos.x, n.pos.y + 1.55, n.pos.z);
      for (const a of AG) { if (!a.active || !a.alive || a.inv > 0) continue; const d = Math.hypot(a.pos.x - n.pos.x, a.pos.y - n.pos.y, a.pos.z - n.pos.z); if (d > bd) continue; NTG.set(a.pos.x, a.pos.y + (a.crouch ? .8 : 1.25), a.pos.z); if (losBlocked(NEYE, NTG)) continue; bd = d; tg = a; }
      if (!tg && noise) { n.goal = [noise.pos.x, noise.pos.z, noise.pos.y]; }
    }
    n.st = tg ? 2 : (!n.fac && n.flee > 0) ? 1 : 0; n.flee -= dt;
    let moving = false, run = false;
    if (tg) {
      const ty = Math.atan2(-(tg.pos.x - n.pos.x), -(tg.pos.z - n.pos.z)); let dy = ty - n.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; n.yaw += dy * Math.min(1, dt * 7);
      n.aim = Math.min(1, n.aim + dt * .9); n.fireT -= dt;
      if (n.fireT <= 0 && Math.abs(dy) < .35) {
        n.fireT = .45 + Math.random() * .5;
        const d = n.pos.distanceTo(tg.pos), mv = Math.hypot(tg.vel.x, tg.vel.y);
        let ch = (.62 - d * .016) * (.45 + n.aim * .55) * (mv > 4 ? .65 : 1) * (tg.crouch ? .8 : 1) * (tg.ads > .5 ? .9 : 1);
        const hit = Math.random() < Math.max(.08, ch);
        NEYE.set(n.pos.x - Math.sin(n.yaw) * .4, n.pos.y + 1.4, n.pos.z - Math.cos(n.yaw) * .4);
        NTG.set(tg.pos.x + (hit ? 0 : rnd(-1.2, 1.2)), tg.pos.y + (hit ? 1.2 : rnd(.2, 2.2)), tg.pos.z + (hit ? 0 : rnd(-1.2, 1.2)));
        tracer(NEYE, NTG); sfxAt('shot1', NEYE, .8, null);
        if (hit) { damage(tg, 9 + Math.random() * 5, null, NPCW, n.pos); spark(NTG, 0xb0121a); }
      }
    } else {
      n.aim = Math.max(0, n.aim - dt * .3);
      if (!n.goal || Math.hypot(n.goal[0] - n.pos.x, n.goal[1] - n.pos.z) < 1 || n.stuck > 1.2) {
        const N = npcNodes(); let best = null;
        for (let t = 0; t < 14; t++) { const q = N[Math.random() * N.length | 0]; if (!q || Math.abs(q[2] - n.pos.y) > 3.6) continue; const d = Math.hypot(q[0] - n.pos.x, q[1] - n.pos.z); if (d < 4 || d > 26) continue;
          if (n.flee > 0 && noise && Math.hypot(q[0] - noise.pos.x, q[1] - noise.pos.z) < Math.hypot(n.pos.x - noise.pos.x, n.pos.z - noise.pos.z)) continue; best = q; break; }
        n.goal = best || n.goal; n.stuck = 0; n.wait = n.flee > 0 ? 0 : Math.random() < .3 ? 1 + Math.random() * 3 : 0;
      }
      if (n.wait > 0) n.wait -= dt;
      else if (n.goal) {
        run = n.flee > 0 || (n.fac && noise); const sp = run ? 4.4 : n.fac ? 1.9 : 1.5;
        let dx = n.goal[0] - n.pos.x, dz = n.goal[1] - n.pos.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        for (const o of NPC) { if (o === n || !o.alive) continue; const ox = n.pos.x - o.pos.x, oz = n.pos.z - o.pos.z, od = Math.hypot(ox, oz); if (od < .8 && od > .01) { dx += ox / od * .5; dz += oz / od * .5; } }
        const sx = n.pos.x, sz = n.pos.z;
        n.pos.x += dx * sp * dt; n.pos.z += dz * sp * dt;
        const ty = Math.atan2(-dx, -dz); let dy = ty - n.yaw; while (dy > Math.PI) dy -= Math.PI * 2; while (dy < -Math.PI) dy += Math.PI * 2; n.yaw += dy * Math.min(1, dt * 6);
        moving = true;
        const gh = collide(n, .34, 1.8);
        n.vy -= CFG.gravity * dt; n.pos.y += n.vy * dt; if (n.pos.y <= gh) { n.pos.y = gh; n.vy = 0; } else if (n.vy <= 0 && n.pos.y - gh < .5) { n.pos.y = gh; n.vy = 0; }
        if (Math.hypot(n.pos.x - sx, n.pos.z - sz) < sp * dt * .3) n.stuck += dt; else n.stuck = Math.max(0, n.stuck - dt);
        const L = CFG.half - .8; n.pos.x = clamp(n.pos.x, -L, L); n.pos.z = clamp(n.pos.z, -L, L);
      }
    }
    n.spd = moving ? (run ? 2 : 1) : 0;
    npcAnim(n, dt, moving, run);
  }
}
// convidado: desenha o que o anfitrião manda
function npcSnap() { return NPC.map(n => n.g.visible ? [r2(n.pos.x), r2(n.pos.y), r2(n.pos.z), +n.yaw.toFixed(2), n.alive ? 1 : 0, r2(n.dying), n.st, n.spd] : 0); }
function npcApply(L) { NPC.forEach((n, k) => { const r = L && L[k]; if (!r) { n.g.visible = false; n.alive = false; return; } if (!n.g.visible) { n.pos.set(r[0], r[1], r[2]); n.g.visible = true; n.g.rotation.set(0, 0, 0); } n.tx = r[0]; n.ty = r[1]; n.tz = r[2]; n.yaw = r[3]; n.alive = !!r[4]; n.dying = r[5]; n.st = r[6]; n.spd = r[7]; }); }
function npcClient(dt) { const k = Math.min(1, dt * 12); NPC.forEach(n => { if (!n.g.visible) return; n.pos.x += (n.tx - n.pos.x) * k; n.pos.y += (n.ty - n.pos.y) * k; n.pos.z += (n.tz - n.pos.z) * k; npcAnim(n, dt, n.spd > 0, n.spd > 1); }); }

/* ================= mapas ================= */
const ENV = { far: 110 };
const MAPS = {
  campo: {
    name: 'CAMPO DE TREINO', desc: 'Pátio, contêineres, colina com torre e vila', half: 42,
    env: { bg: 0xa9b8b0, near: 38, far: 110, hemi: [0xe8efe4, 0x4b4334, .85], sun: [0xfff1d6, .75, 18, 30, 10] },
    ground: 'ground', build: buildCampo,
    spawns: [[-36, -40], [36, 40], [-39, 38], [39, -32], [-6, -40], [6, 40], [-40, 0], [40, 10], [-20, -20], [22, -21], [-14, 18], [20, 18], [-38, -12], [10, -8]],
    horses: [[-6, -12, 0], [10, 16, 1.6], [-30, 0, 3], [26, -10, -1.5]], motos: [[-3, 16, 0], [4, -24, 1.5], [-24, 12, 0], [28, 6, -1.5]],
    coop: [[-2, -9], [2, -9], [-4, -7], [4, -7], [-2, 9], [2, 9], [-9, 2], [9, -2], [-6, 6], [6, -6], [0, -12], [0, 12]],
    picks() {
      [[-9, .5], [9, -.5], [-30, 30], [30, -30], [-36, 0], [36, 24], [0, 34]].forEach(([x, z]) => addPick('hp', x, z));
      [[0, -9], [0, 9], [-22, -30], [22, -30], [-24, 27], [16, 6]].forEach(([x, z]) => addPick('ammo', x, z));
      addPick('shotgun', 0, 3.3); addPick('shotgun', 7, 27); addPick('smg', -36, 4); addPick('smg', 36, -22); addPick('lmg', -10, 33); addPick('dmr', 24, -8);
      addPick('sniper', 32.5, -2, 11); addPick('sniper', -21, -36, 5.2);
      addPick('gren', 37, -37, 5); addPick('gren', -37, -37, 5); addPick('gren', -27, -21, 5); addPick('gren', 0, -26, 5.2);
      addPick('armor', -25.5, -21, 5); addPick('armor', 24, 29, 3.5); addPick('armor', 31, 3, 3);
    }
  },
  porto: {
    name: 'PORTO', desc: 'Cais com guindastes, pilhas de contêineres e armazéns · fim de tarde', half: 46,
    env: { bg: 0xd0a888, near: 36, far: 115, hemi: [0xd8c4d8, 0x4a3a2c, .8], sun: [0xffb070, .85, -34, 9, 18] },
    ground: 'concrete', miniC: '#3b3d3a', build: buildPorto,
    spawns: [[-42, -42], [42, -42], [-30, -18], [30, -18], [-20, -6], [18, -6], [2, 9], [-40, 3], [39, 5], [-24, 20], [26, 42], [-42, 42], [0, -28], [-8, -36]],
    horses: [[-6, 10, 0], [8, -7, 1.6], [-30, 12, 3]], motos: [[-4, 6, 0], [22, 2, 1.6], [-20, -10, 0]],
    coop: [[-3, 12], [3, 12]],
    picks() {
      [[-20, -30], [20, -30], [-40, -4], [38, 8], [-6, 24], [24, 42]].forEach(([x, z]) => addPick('hp', x, z));
      [[0, -30], [-30, -6], [32, -6], [-24, 14], [24, 10], [0, -43]].forEach(([x, z]) => addPick('ammo', x, z));
      addPick('shotgun', 2, 2); addPick('shotgun', -27, 31); addPick('smg', -35, -31); addPick('smg', 35, -30); addPick('lmg', 10, 32); addPick('dmr', 26, -8);
      addPick('sniper', -15, 0, 7.8); addPick('sniper', 36.5, -24, 7.8);
      addPick('gren', -35, -24, 5.2); addPick('gren', 15, -24, 5.2); addPick('gren', 0, 40, 3.5); addPick('gren', -10, -12, 2.6);
      addPick('armor', -25, -24, 5.2); addPick('armor', 25, -24, 2.6); addPick('armor', -14, 30);
    }
  },
  galpao: {
    name: 'GALPÃO', desc: 'Armazém com estantes e mezanino, pátio com caminhões · noite', half: 34,
    env: { bg: 0x0d121c, near: 18, far: 80, hemi: [0x5a6c9a, 0x1c1c24, .55], sun: [0xa8bcff, .3, 12, 22, -14] },
    ground: 'concrete', miniC: '#2e302e', build: buildGalpao,
    spawns: [[-30, -31], [30, 30], [-28, 31], [30, -17], [-27, -12], [27, 4], [-12, -2], [12, 2], [0, -25], [0, 17], [-10, 31], [16, 26], [-31, 6], [8, -30]],
    horses: [[-26, -2, 0], [26, 10, 1.6], [0, -24, 3]], motos: [[-20, -26, 0], [20, 26, 3]],
    coop: COOP_GALPAO,
    picks() {
      [[-12, -2], [12, -1], [-26, -20], [26, 16], [0, 31], [-32, 22]].forEach(([x, z]) => addPick('hp', x, z));
      [[0, 4.4], [-16, -4], [16, -4], [-26, 4], [26, -14], [10, -28]].forEach(([x, z]) => addPick('ammo', x, z));
      addPick('shotgun', -14, 10.2, 3.4); addPick('shotgun', 14, -1); addPick('smg', -32, -30); addPick('smg', 31, 22); addPick('lmg', 0, -17); addPick('dmr', -20, -6);
      addPick('sniper', -26, 22, 5.2); addPick('sniper', 27, 25, 5.2);
      addPick('gren', -12, 26, 2.6); addPick('gren', 12, 21, 2.6); addPick('gren', 28, -6, 2.6); addPick('gren', -3.5, 10.4, 3.4);
      addPick('armor', -15, -10); addPick('armor', 0, -30.5, 2.9); addPick('armor', 25.5, -31);
    }
  },
  selva: {
    name: 'SELVA', desc: 'Base avançada na mata, igarapé com pontes e palafitas', half: 40,
    env: { bg: 0x93a294, near: 22, far: 85, hemi: [0xc4d6c0, 0x3a3820, .9], sun: [0xfff2d6, .65, 10, 36, 12] },
    ground: 'mud', miniC: '#26301e', build: buildSelva,
    spawns: SELVA_SP, coop: [[1, -2], [3.4, -2]], horses: [[-4, -20, 0], [20, -4, 1.6], [-20, 16, 3]], motos: [[-6, -26, 0], [24, -20, 1.6]],
    picks() {
      [[-26, -12], [26, -4], [30, -30], [-30, -36], [20, 34], [-36, 18]].forEach(([x, z]) => addPick('hp', x, z));
      [[8, -8], [-20, 10], [20, 20], [-12, -30], [36, 22], [-2, -14]].forEach(([x, z]) => addPick('ammo', x, z));
      addPick('shotgun', 2, 8.4); addPick('shotgun', -28, -26, 1.8); addPick('smg', 24, 26, 1.8); addPick('smg', -30, 24, 1.8); addPick('lmg', 12, 33, 1.6); addPick('dmr', 24, -23);
      addPick('sniper', 8, -16, 6); addPick('sniper', 2, 8.4, 2.5);
      addPick('gren', 26, -26); addPick('gren', -12, -18, .7); addPick('gren', 14, -8);
      addPick('armor', 14, 6); addPick('armor', -12, 16, .7); addPick('armor', 33, 16, 1.8);
    }
  }
};
MAPS.favela = {
  name: 'FAVELA', desc: 'Morro em 3 níveis: becos, prédios, casas quebradas, moradores e o bonde · combate em localidade', half: 44, npcNodes: FAV_NODES,
  env: { bg: 0xe0b896, near: 20, far: 92, hemi: [0xffe6c8, 0x5a4636, .78], sun: [0xffc27a, 1.0, -30, 24, 26] },
  ground: 'concrete', miniC: '#3a3a36', build: buildFavela,
  spawns: FAV_SP, coop: [[18, 17], [24, 17]], horses: [], motos: [[-14, 29, 1.57], [10, 28.2, 1.57], [28, 32.4, -1.57], [-28, 32.8, 1.57]],
  picks() {
    [[-14, 16, 0], [21, 14, 0], [-18, 2.25, 3], [18, 2.25, 3], [-22, -21.5, 6], [22, -31.6, 6], [8, -12.5, 6]].forEach(([x, z, y]) => addPick('hp', x, z, y));
    [[2, 28, 0], [-30, 10.6, 3], [30, 2.25, 3], [-30, -12.6, 6], [30, -21.5, 6]].forEach(([x, z, y]) => addPick('ammo', x, z, y));
    addPick('shotgun', -4.5, 22.5, 0); addPick('shotgun', 8, 2.25, 3); addPick('smg', -24, 2.25, 3); addPick('smg', 24, -12.6, 6); addPick('lmg', 0, 10.6, 3); addPick('dmr', -20, -31.6, 6);
    addPick('sniper', 0, -26.4, 14.65); addPick('dmr', -26, -38.5, 15); addPick('lmg', 26, -38.5, 12); addPick('hp', -7, 38.6, 3); addPick('ammo', 30, 42.8, 0); addPick('armor', -40, 42.8, 0); addPick('smg', 40, 10.6, 3);
    addPick('gren', 21, 23.5, 0); addPick('gren', -6, 2.25, 3); addPick('gren', 12, -21.5, 6);
    addPick('armor', 30, 14.5, 0); addPick('armor', -30, 2.25, 3); addPick('armor', 4, -12.5, 6);
  }
};
MAPS.trincheira = {
  name: 'TRINCHEIRA', desc: 'Front de inverno: linhas de trincheira, terra de ninguém, bunkers e neve ao norte', half: 46,
  env: { bg: 0xb9c1c8, near: 22, far: 95, overcast: 1, hemi: [0xdfe6ee, 0x4a4438, .9], sun: [0xe8eef8, .55, -20, 30, -24] },
  ground: 'mud', miniC: '#4a4436', build: buildTrincheira,
  spawns: TR_SP, coop: [[-1, 27], [1, 27]], horses: [], motos: [[-36, 40, 0], [36, 38, 0]],
  picks() {
    [[-34, 27, 0], [34, 29, 0], [-34, -27, 0], [34, -29, 0], [0, 40, 0], [0, -40, 0], [-20, 2, 0], [24, -1, 1.5]].forEach(([x, z, y]) => addPick('hp', x, z, y));
    [[-16, 29, 0], [16, 27, 0], [-16, -27, 0], [16, -29, 0], [2, 8, 0], [0, -8, 0]].forEach(([x, z, y]) => addPick('ammo', x, z, y));
    addPick('shotgun', -12, 18, 0); addPick('shotgun', 12, -18, 0); addPick('smg', -30, 34, 0); addPick('smg', 30, -34, 0); addPick('lmg', -22, -38, 1.5); addPick('lmg', 4, 27, 0);
    addPick('sniper', -22, -38, 4.45); addPick('sniper', 24, 2, 1.5); addPick('dmr', -30, 19, 1.5);
    addPick('gren', 18, 14, 0); addPick('gren', -24, -14, 0); addPick('gren', 36, 4, 0); addPick('gren', -36, 8, 0);
    addPick('armor', -30, 44, 0); addPick('armor', 30, -44, 0); addPick('armor', 8, 0, 3.4);
  }
};
/* ---------- teleportes e postos de munição (mundo interativo) ---------- */
const TELE = [], STATIONS = [];
const TELM = new THREE.MeshBasicMaterial({ color: 0x9d6bff, transparent: true, opacity: .28, side: THREE.DoubleSide, depthWrite: false }), TELR = new THREE.MeshBasicMaterial({ color: 0xc9a8ff });
function teleport(x0, z0, x1, z1, y0 = 0, y1 = 0) {
  [[x0, z0, y0, x1, z1, y1], [x1, z1, y1, x0, z0, y0]].forEach(([x, z, y, tx, tz, ty]) => {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.05, .09, 6, 24), TELR); ring.rotation.x = Math.PI / 2; ring.position.set(x, y + .12, z); MAPG.add(ring);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 3.2, 20, 1, true), TELM); beam.position.set(x, y + 1.6, z); MAPG.add(beam);
    TELE.push({ x, z, y, tx, tz, ty, ring, beam });
  });
}
function station(x, z, y0 = 0) {
  box(x, z, 1.3, .8, .9, MM('stationB'), y0); box(x, z, 1.34, .84, .12, MM('stationT'), y0 + .9, false);
  STATIONS.push({ x, z, y: y0 });
}
MMF.stationB = () => lam({ color: 0x2f6b3a }); MMF.stationT = () => lam({ color: 0xffd24a, emissive: 0x4a3a00 });
function worldUse(p, dt) {            // por jogador vivo (anfitrião)
  p.tpT = (p.tpT || 0) - dt; p.stT = (p.stT || 0) - dt;
  if (p.tpT <= 0 && p.ground) for (const T of TELE) {
    if (Math.abs(p.pos.y - T.y) > 1 || Math.hypot(p.pos.x - T.x, p.pos.z - T.z) > .95) continue;
    ringFx(new THREE.Vector3(T.x, T.y, T.z), 2.2, 0x9d6bff, .5); p.pos.set(T.tx, T.ty, T.tz); p.vel.set(0, 0); p.vy = 0; p.tpT = 2.5; p.tpN = (p.tpN | 0) + 1; p.inv = Math.max(p.inv, .4);
    ringFx(p.pos, 2.2, 0x9d6bff, .5); sfxAt('abil', p.pos, .9, p); vib(p, 60); if (p.i === ME && ROLE === 'host') { /* câmera segue sozinha */ }
    break;
  }
  if (p.stT <= 0) for (const S of STATIONS) {
    if (Math.abs(p.pos.y - S.y) > 1.5 || Math.hypot(p.pos.x - S.x, p.pos.z - S.z) > 1.7) continue;
    let got = false;
    p.slots.forEach(n => { const st = n && p.st[n], w = n && p.w[n]; if (!st || !w || st.melee) return; const max = Math.round(st.res * ((p.gfx && p.gfx.ammo) || 1)); if (w.res < max) { w.res = max; got = true; } });
    if (p.expN < 2) { p.expN = 2; got = true; } if (p.tacN < 2) { p.tacN = 2; got = true; }
    if (got) { p.stT = 25; note(p, '📦 MUNIÇÃO REABASTECIDA'); sfxAt('pick', p.pos, .9, p); } else p.stT = 1;
    break;
  }
}
function worldVis(t) { for (const T of TELE) { T.ring.rotation.z = t * 1.5; T.beam.material.opacity = .2 + Math.sin(t * 3) * .07; } }

/* ---------- CIDADELA: mapa grande em 3 corredores, dois pontos (A e B), meio com praça e passarelas ---------- */
const PAINTC = {};
function paintM(hex) { if (!PAINTC[hex]) { PAINTC[hex] = surf('reboco', { map: TX.paint, color: hex, tile: 4 }); } return PAINTC[hex]; }
const CID_SP = [[-46, -54, 0], [-30, -55, 0], [-14, -54, 0], [0, -55, 0], [14, -54, 0], [30, -55, 0], [46, -54, 0],
  [-46, 54, 0], [-30, 55, 0], [-14, 54, 0], [0, 55, 0], [14, 54, 0], [30, 55, 0], [46, 54, 0],
  [-55, -20, 0], [55, 20, 0], [-55, 22, 0], [55, -22, 0], [-30, -30, 0], [30, 30, 0], [-30, 30, 0], [30, -30, 0], [0, -37, 0], [0, 37, 0]];
function buildCidadela() {
  const H = CFG.half, C = { teal: 0x3fb8a8, coral: 0xf0715a, sand: 0xe8d2a0, blue: 0x4f8fe0, plum: 0x8a5ac8, cream: 0xf2ead8, mint: 0x9fdcc0, gold: 0xf0b83a, slate: 0x56657a };
  [[0, -H - .5, H * 2 + 2, 1], [0, H + .5, H * 2 + 2, 1], [-H - .5, 0, 1, H * 2], [H + .5, 0, 1, H * 2]].forEach(([x, z, w, d], i) => ARQ.casario(box(x, z, w, d, 7, paintM(C.slate)), ['z+', 'z-', 'x+', 'x-'][i], [0xb8a78c, 0xa99c8e, 0x9aa7ab, 0xb58f7a, 0xc2b48e, 0x8f9a86, 'tijolo']));
  const blk = (x0, x1, z0, z1, h, col, trim = true) => { ARQ.predio(box((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0, h, paintM(col)), ARQ.gasta(col, .42), { semTopo: trim }); if (trim) box((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0 + .4, z1 - z0 + .4, .35, M.roofC, h); };
  roadStrip(0, -28, 6, 36); roadStrip(0, 28, 6, 36);

  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const X = (a, b) => sx < 0 ? [-b, -a] : [a, b], Z = (a, b) => sz < 0 ? [-b, -a] : [a, b];
    const B = (xa, xb, za, zb, h, col, trim) => { const [x0, x1] = X(xa, xb), [z0, z1] = Z(za, zb); blk(x0, x1, z0, z1, h, col, trim); };
    const col1 = sx * sz > 0 ? C.teal : C.coral, col2 = sx < 0 ? C.sand : C.cream, col3 = sz < 0 ? C.blue : C.plum;
    // quadra de fora (entre o beco lateral e o corredor do ponto): prédio alto + casa com porta e janelas
    B(35, 49, 28, 40, 8, col1);
    house(sx * 42, sz * 19, 13, 13, 3.4, sx < 0 ? 'x+' : 'x-', { parapet: true, parapetGap: sx < 0 ? 'x-' : 'x+' });
    ladder(sx * (48.5 + .15), sz * 19, sx < 0 ? 'x-' : 'x+', 3.7);
    // quadra de dentro (entre o corredor do ponto e o meio): prédio grande, passagem, bloco baixo com terraço
    B(7, 25, 23, 40, 9, col3);
    B(7, 25, 12, 18, 4.5, col2);
    // passagem entre os dois (4 m), com tábuas quebráveis no meio
    brk('wood', sx * 16, sz * 20.5, .3, 3.6, 1.5); brk('wood', sx * 11, sz * 21.6, 2.2, .3, 1.5);
    // escada para o terraço (pelo corredor do ponto) e mureta
    ladder(sx * (25 + .22), sz * 15, sx > 0 ? 'x+' : 'x-', 4.8);
    wallLine(sx < 0 ? -25 : 7, sz * 12.1, sx < 0 ? -7 : 25, sz * 12.1, 1, paintM(col2), [], 4.5, .25);
    // cobertura no corredor do ponto e no beco lateral
    crate(sx * 30, sz * 34); crate(sx * 31.3, sz * 33.2); box(sx * 28, sz * 24, 2.4, 1.2, 1.3, M.sand);
    barrel(sx * 33.5, sz * 44); crate(sx * 55, sz * 30); ARQ.muro(box(sx * 53.5, sz * 12, 1.2, 4, 2.2, paintM(C.slate)), { t: 'reboco', c: 0x8f9696 });
    // base (nascimento): mureta, caixas e posto de munição
    texBox(sx * 22, sz * 46.5, 12, .8, 1.2, M.sand, 6, 1); crate(sx * 38, sz * 49); box(sx * 9, sz * 50, 2, 2, 2, M.crate);
    // arco do meio
    lamp(sx * 6.5, sz * 30, 6, sx, 0);
  }
  for (const sz of [-1, 1]) {
    wallLine(-7, sz * 30, 7, sz * 30, 5.5, paintM(C.gold), [{ c: 7, w: 5, y0: 0, y1: 3.4 }], 0, .5, { band: 0, cor: 0xbfa468, semBase: true }); ARQ.arco(sz * 30);          // arco
    car(sz * 3.2, sz * 38, false, sz > 0 ? 1 : 2); crate(-sz * 4, sz * 24); barrel(-sz * 4.6, sz * 36);
    brk('wood', sz * 3, sz * 19, 3, .3, 1.5); box(-sz * 3.5, sz * 18, 2.6, 1.2, 1.2, M.sand);                      // barraca da praça
    station(sz * 20, sz * 53); station(-sz * 50, sz * 44);
    box(0, sz * 15, 12.4, 2.2, .25, M.plank, 4.5); wallLine(-6, sz * 13.9, 6, sz * 13.9, .9, M.plank, [], 4.75, .12); wallLine(-6, sz * 16.1, 6, sz * 16.1, .9, M.plank, [], 4.75, .12); // passarela sobre o meio
  }
  // PRAÇA DO MEIO: chafariz com pilar
  ARQ.esconde(box(0, 0, 5, 5, .8, paintM(C.cream))); ARQ.esconde(box(0, 0, 3.4, 3.4, .5, MM('water'), .8, false)); ARQ.esconde(box(0, 0, 1.2, 1.2, 4.6, paintM(C.gold))); ARQ.esconde(box(0, 0, 2, 2, .4, paintM(C.gold), 4.6, false)); ARQ.chafariz();
  [[-4.6, 3], [4.6, -3]].forEach(([x, z]) => box(x, z, 1.2, 2.6, 1.2, M.sand)); crate(4.2, 4.2); crate(-4.2, -4.2);
  station(-7.5, -9);
  // PONTO A (oeste): palco elevado, gerador, sacos de areia
  ARQ.plinto(box(-42, 0, 10, 12, 2.2, paintM(C.mint)), 'reboco', 0xb3bdb0); ramp(-37, -33, -2, 2, 'x', 2.2, 0, M.plank); wallLine(-47, -6, -37, -6, 1, paintM(C.mint), [], 2.2, .25); wallLine(-47, 6, -37, 6, 1, paintM(C.mint), [], 2.2, .25);
  ARQ.gerador(box(-28, 3.5, 3, 2, 1.5, MM('yellow'))); box(-28, 3.5, 2, 1.2, .6, MM('dark'), 1.5); texBox(-24, -4, .9, 5, 1.2, M.sand, 2.5, 1); crate(-31, -6); crate(-22.5, 6.5); barrel(-26, -7.5); barrel(-44, 3, ); crate(-44, -3, 1.2, 2.2);
  station(-34.5, 8);
  // PONTO B (leste): contêineres, tanque e caminhão
  container(41, -3, false, true, 1); container(34, 5.5, true, false, 3); container(27, -5, true, false, 0); ladder(41, -3 + 3.27, 'z+', 5.2);
  tank(46, 6, 2.2, 4); crate(24, 2); crate(31, -8); barrel(37.5, -8); barrel(22.5, -7); texBox(23.5, 6.5, 4.5, .9, 1.2, M.sand, 2.2, 1);
  station(34.5, -8.6);
  // becos laterais: teleporte que cruza o mapa, plataformas de salto para os telhados
  teleport(-55, 40, 55, -40);
  pad(-55, -6, 15, 0, 0); pad(55, 6, 15, 0, 0); pad(-30, 44.5, 14, 0, 0); pad(30, -44.5, 14, 0, 0);
  truck(-55, -34, false, 2); car(55, 33, false, 0); crate(-56, 18); crate(56, -18); barrel(-53.4, 26); barrel(53.4, -26);
  // tirolesas dos prédios altos para os pontos
  zipline(-16, 11.4, -23.6, -30, 2.6, -9); zipline(16, 11.4, 23.6, 30, 2.6, 9); box(-16, -23.6, .25, .25, 2.2, M.metal, 9.35, false); box(16, 23.6, .25, .25, 2.2, M.metal, 9.35, false);
  ladder(-16, -40.22, 'z-', 9.35); ladder(16, 40.22, 'z+', 9.35);
  // letras dos pontos
  [['A', -30, 0], ['B', 30, 0]].forEach(([t, x, z]) => { const sp = letterSprite(t); sp.scale.set(3, 3, 1); sp.material.depthTest = true; sp.position.set(x, 7.5, z); MAPG.add(sp); });
}
MAPS.cidadela = {
  name: 'CIDADELA', desc: 'Mapa grande: 3 corredores, pontos A e B, praça, passarelas, portas, vidros e teleporte', half: 60,
  env: { bg: 0xa8d4f0, near: 45, far: 150, hemi: [0xeaf4ff, 0x8a7458, .92], sun: [0xffe6b8, .85, 24, 34, 14] },
  ground: 'concrete', miniC: '#3a4048', build: buildCidadela,
  spawns: CID_SP, coop: [[-4, -6], [4, -6], [-4, 6], [4, 6], [-8, 0], [8, 0], [0, -9]], horses: [], motos: [[-50, -52, 0], [50, 52, 3.1], [-55, 8, 0], [55, -8, 3.1]],
  obj: { flags: [[0, -54, 0], [0, 54, 0]], pts: [[-30, 0, 0], [0, 9.5, 0], [30, 0, 0]] },
  picks() {
    [[-30, -20], [30, 20], [-55, 0], [55, 0], [0, -24], [0, 24], [-42, 0, 2.2], [16, 15, 4.5]].forEach(([x, z, y]) => addPick('hp', x, z, y || 0));
    [[-30, 20], [30, -20], [-16, -15, 4.5], [0, -44], [0, 44], [-55, -44], [55, 44]].forEach(([x, z, y]) => addPick('ammo', x, z, y || 0));
    addPick('sniper', -16, -30, 9); addPick('sniper', 16, 30, 9); addPick('lmg', -42, 3, 2.2); addPick('lmg', 41, -3, 5.2); addPick('shotgun', -42, -19, 0); addPick('shotgun', 42, 19, 0);
    addPick('smg', -42, 19, 0); addPick('smg', 42, -19, 0); addPick('dmr', 0, -15, 4.75); addPick('dmr', 0, 15, 4.75);
    addPick('gren', -20, 0, 0); addPick('gren', 20, 0, 0); addPick('gren', 0, -33, 0); addPick('gren', 0, 33, 0);
    addPick('armor', -55, -24, 0); addPick('armor', 55, 24, 0); addPick('armor', 0, 3.6, 0);
  }
};
const MAPORDER = ['cidadela', 'campo', 'porto', 'galpao', 'selva', 'favela', 'trincheira'];
let MAPID = '';
function inMapGroup(o) { for (let x = o; x; x = x.parent) if (x === MAPG) return true; return false; }
function clearMap() {
  npcHide(); SNOW = null;
  for (let i = RAYOBJ.length - 1; i >= 0; i--) if (inMapGroup(RAYOBJ[i]) || RAYCHUNK.includes(RAYOBJ[i])) RAYOBJ.splice(i, 1);
  RAYCHUNK.forEach(m => m.geometry.dispose()); RAYCHUNK.length = 0;
  const geos = new Set(); MAPG.traverse(o => { if (o.geometry && o.geometry !== BOXG && !Object.values(PGEO).includes(o.geometry)) geos.add(o.geometry); });
  geos.forEach(g => g.dispose());
  MAPG.clear(); PERF.soltaLotes(); PERF.soltaFolhas(); GFX.soltaParadas(); PERF.soltaSombra();
  AG.forEach(a => { a.mount = null; a.vault = null; });
  [HORSES, OBS, STATIC, STATICRAY, LADDERS, RAMPS, PADS, ZIPS, CRATES, BARRELS, PICK, DROPS, CLDROPS, LAMPS, ROADS, WATERS, SPAWNS, COOP_SPAWN, TELE, STATIONS].forEach(a => { a.length = 0; });
}
function loadMap(id) {
  const first = !MAPID;
  if (!MAPS[id]) id = 'campo';
  const D = MAPS[id], E = D.env;
  clearMap(); GFX.FX.limpa(); MAPID = id; CFG.half = D.half;
  ARQ.begin(id); buildGround(D); D.build(); mergeStatic(); brkFinish();
  D.spawns.forEach(s => SPAWNS.push(s));
  D.coop.forEach(s => COOP_SPAWN.push(s));
  for (const [cx, cz] of D.coop.slice()) for (const [dx, dz] of [[-2, 0], [2, 0], [0, 2], [0, -2], [-2, 2], [2, -2], [2, 2], [-2, -2]]) if (COOP_SPAWN.length < 12 && freeSpot(cx + dx, cz + dz, .5)) COOP_SPAWN.push([cx + dx, cz + dz]);
  GFX.CINE.limpa(); GFX.CINE.tapa = losBlocked; GFX.CINE.mapa(id); WATERS.forEach(([x0, z0, x1, z1]) => GFX.CINE.superficie({ y: .05, x0, z0, x1, z1 })); if (id === 'porto') GFX.CINE.superficie({ y: -.4, x0: -120, z0: -CFG.half - 60, x1: 120, z1: -CFG.half - 4 });
  if (window.NAT) {      // sujeira, pedrisco, capim, manchas e poças: só visual
    const B = OBS.slice(), beira = []; WATERS.forEach(([x0, z0, x1, z1]) => { for (let z = z0 + 1; z < z1 - 1; z += .55) [x0 - .5, x1 + .5].forEach((x, i) => { const h = hash2(z, x); if (h < .6) beira.push([x + (h - .3) * (i ? 1.6 : -1.6), z]); }); });
    const naAgua = (x, z, r) => WATERS.some(w => x > w[0] - r - .3 && x < w[2] + r + .3 && z > w[1] && z < w[3]);
    NAT.chao({ OBS: B, H: CFG.half, mapa: id, nivel: gfxApplied || (isTV ? 'baixo' : LOWGFX ? 'medio' : 'alto'), beira, aguas: WATERS, livre: (x, z, r) => !naAgua(x, z, r) && !B.some(o => o.b < .5 && x > o.x0 - r && x < o.x1 + r && z > o.z0 - r && z < o.z1 + r) && !RAMPS.some(q => x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r) }).forEach(m => MAPG.add(m));
  }
  D.picks(); BASEPICK = PICK.length;
  buildHorses(D.horses, D.motos);
  drawMiniBase(D); objBuild(); mxBuild(); if (OPS_READY) opsMapInit();
  PERF.lotes(MAPG); MAPG.traverse(o => { if (o.isInstancedMesh && o.material.name === 'folhagem') PERF.folhagem(o); });
  while (LAMPS.length < lightCap()) { const L = new THREE.PointLight(0xffffff, 0, 1, 2); L.position.set(0, -50, 0); L.userData.k = 0; MAPG.add(L); LAMPS.push(L); }      // sempre o mesmo número de luzes: trocar de mapa não recompila os materiais
  if (ground) ground.renderOrder = 6; MAPG.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.userData.parada && o.geometry.type === 'PlaneGeometry' && !o.material.transparent && !o.renderOrder && Math.abs(o.rotation.x + Math.PI / 2) < .01) o.renderOrder = 5; });      // chão por último entre os opacos (antes só do céu)
  gfxEnv(true); shadowFlags(); bumpApply(); GFX.trim(scene);
  if (ROLE !== 'client' && state === 'lobby') AG.forEach(a => { if (a.active && a.alive) spawn(a, true); });
  if (typeof tvLayout === 'function' && ROLE === 'tv') { tvLayout.key = ''; }
  if (!first) setTimeout(warmShaders, 50);
}
// compila de uma vez os materiais de tudo que ainda está escondido (efeitos, itens, destroços): evita engasgo na primeira explosão
function warmShaders() {
  const hid = []; scene.traverse(o => { if (!o.visible && !o.isLight) { hid.push(o); o.visible = true; } });
  const rt = renderer.getRenderTarget(); if (POST.on) { postSize(); renderer.setRenderTarget(POST.rt); }   // compila a variante certa (com pós a saída é linear)
  try { renderer.compile(scene, menuCam); } catch (_) { }
  renderer.setRenderTarget(rt);
  hid.forEach(o => o.visible = false);
}
ARQ.init({ STATIC, MAPG, BOXG, low: lowProps, mdl, pool: () => MM('pool') });   // peças de arquitetura: gfx-arq.js
GFX.setLevel(gfxLevel()); loadMap(SET.map); applyGfx(true); setTimeout(warmShaders, 300);
MDL.wait.push(() => {      // granada na mão, arremessados, minas e drones que nasceram antes de o arquivo chegar
  if (!(window.CEN && CEN.ok)) return;
  AG.forEach(a => { if (a.hg) { const v = a.hg.visible, L = a.hg.children[0] ? a.hg.children[0].layers.mask : 1, n = grenModel(); a.cam.remove(a.hg); n.traverse(o => { o.layers.mask = L; }); n.position.set(-.25, -.3, -.45); n.visible = v; a.cam.add(n); a.hg = n; } });
  THR.forEach(T => { T.kind = ''; T.m.clear(); });
});
MDL.wait.push(() => { MDL.k = lowProps() ? 'M' : ''; armasRefaz(); MDL.remap = true; if (ROLE === 'client' ? ROSTER.length : state === 'lobby' || (ROLE === 'menu' && !querEntrar)) mapaRefaz(); });      // quem está entrando numa sala espera o mapa dela: monta uma vez só
mdlLoad();
window.__AS = { NAV, navPath, navNear, DOGS, spawnDog, get matchT() { return matchT; }, set matchT(v) { matchT = v; }, MX, get modeWin() { return modeWin; }, damage, hurtDrone, OB, get teamS() { return teamS; }, scene, NPC, hurtNpc, onIncoming, get VIEWS() { return VIEWS; }, giveWeapon, setWeapon, streakReward, supplyDrop, endMatch, mount, fire, THR, PICK, applyGfx, HORSES, planVault, renderer, RAYOBJ, MAPG, MAPS, loadMap, get map() { return MAPID; }, OBS, PICK, balanceSim, AG, H, ZOMB, get state() { return state; }, get countT() { return countT; }, get frames() { return FRAMES; }, get ROLE() { return ROLE; }, get ME() { return ME; }, SET, setMode: m => setMode(m), matchStart: () => matchStart(), hostStart, LOCAL };
renderer.setScissorTest(true);
/* ================= OPERADORES: habilidades (Q, E) e suprema (X) =================
   Tudo roda no anfitrião. Vai para os convidados: bits no estado de cada agente (escudo, camuflagem, fúria, estimulante),
   paredes e zonas no snapshot (wl, zn), recargas no bloco "me" (ab) e efeitos por evento ('rg' anel, 'ab' som). */
const WALLS = [], ZONES = [], RINGS = [];
const WALLM = new THREE.MeshLambertMaterial({ color: 0x9fe4ff, emissive: 0x1c5a80, transparent: true, opacity: .82 });
const ZCOL = { cura: 0x4fd17a, frio: 0x8fd8ff };
function opsInit() {
  for (let k = 0; k < 4; k++) {
    const m = new THREE.Mesh(BOXG, WALLM); m.visible = false; scene.add(m);
    const W = { m, o: { x0: 0, x1: 0, z0: 0, z1: 0, b: 0, t: 0, off: true }, on: false, t: 0, hp: 0, ax: 0, x: 0, y: 0, z: 0 };
    m.userData = { wall: W }; RAYOBJ.push(m); WALLS.push(W);
  }
  for (let k = 0; k < 4; k++) {
    const g = new THREE.Group(); g.visible = false;
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false });
    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 28, 1, true), mat); cyl.position.y = .5;
    const ring = new THREE.Mesh(new THREE.RingGeometry(.93, 1, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .9, side: THREE.DoubleSide, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = .06;
    g.add(cyl, ring); scene.add(g);
    ZONES.push({ g, cyl, ring, on: false, t: 0, r: 1, kind: 'cura', own: null, pos: new THREE.Vector3(), tick: 0 });
  }
  for (let k = 0; k < 6; k++) {
    const m = new THREE.Mesh(new THREE.RingGeometry(.92, 1, 48), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.visible = false; scene.add(m); RINGS.push({ m, t: 0, r: 1, d: 1 });
  }
}
opsInit();
var OPS_READY = true; opsMapInit();
function opsMapInit() { WALLS.forEach(W => { W.on = false; W.m.visible = false; W.o.off = true; if (!OBS.includes(W.o)) OBS.push(W.o); }); ZONES.forEach(Z => { Z.on = false; Z.g.visible = false; }); }
function opsReset() {
  opsMapInit();
  AG.forEach(a => { a.ab = { q: 0, e: 0 }; a.ult = 0; opsClear(a); });
}
function opsClear(a) { a.shieldT = a.cloakT = a.furyT = a.buffT = a.jamT = a.dashT = a.slowT = 0; a.charge = null; a.spK = 1; }
function ringFx(pos, r, col, dur = .7) { EV(['rg', r2(pos.x), r2(pos.y), r2(pos.z), r, col, dur]); ringShow(pos.x, pos.y, pos.z, r, col, dur); }
function ringShow(x, y, z, r, col, dur) { const R = RINGS.find(q => q.t <= 0) || RINGS[0]; R.m.position.set(x, y + .08, z); R.m.material.color.set(col); R.t = R.d = dur; R.r = r; R.m.visible = true; }
// ponto no mundo para onde o jogador está mirando (bot: o alvo dele)
function opAim(p, range) {
  if (p.bot && p.ai && p.ai.tg && p.ai.tg.pos) { const t = p.ai.tg.pos; return new THREE.Vector3(t.x, groundAt(t.x, t.y + 1, t.z), t.z); }
  eye(p, eyeV); aimDir(p, tmpD);
  ray.set(eyeV, tmpD); ray.far = range;
  const h = ray.intersectObjects(RAYCHUNK, false)[0];
  const pt = h ? h.point.clone().addScaledVector(tmpD, -.4) : eyeV.clone().addScaledVector(tmpD, range);
  pt.x = clamp(pt.x, -CFG.half + 1, CFG.half - 1); pt.z = clamp(pt.z, -CFG.half + 1, CFG.half - 1);
  pt.y = groundAt(pt.x, pt.y + .5, pt.z);
  return pt;
}
const opFoes = (p, pos, r) => AG.filter(o => o.active && o.alive && enemies(p, o) && Math.hypot(o.pos.x - pos.x, o.pos.z - pos.z) < r && Math.abs(o.pos.y - pos.y) < 6);
const opAllies = (p, pos, r) => AG.filter(o => o.active && o.alive && sameSide(p, o) && Math.hypot(o.pos.x - pos.x, o.pos.z - pos.z) < r && Math.abs(o.pos.y - pos.y) < 6);
const markKey = p => TM() ? 'T' + p.team : p.i;
function zoneStart(kind, pos, r, t, own) {
  const Z = ZONES.find(z => !z.on) || ZONES.slice().sort((a, b) => a.t - b.t)[0];
  Z.on = true; Z.kind = kind; Z.pos.copy(pos); Z.r = r; Z.t = t; Z.own = own; Z.tick = 0; zoneShow(Z); return Z;
}
function zoneShow(Z) { Z.g.visible = Z.on; if (!Z.on) return; Z.g.position.copy(Z.pos); const h = Z.kind === 'frio' ? 5 : 2.2; Z.cyl.scale.set(Z.r, h, Z.r); Z.ring.scale.set(Z.r, Z.r, 1); const c = ZCOL[Z.kind] || 0xffffff; Z.cyl.material.color.set(c); Z.ring.material.color.set(c); }
function wallStart(p) {
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw), ax = Math.abs(s) > Math.abs(c) ? 1 : 0;   // ax 1: olhando ao longo de X -> parede ao longo de Z
  const x = clamp(p.pos.x - s * 3.2, -CFG.half + 1, CFG.half - 1), z = clamp(p.pos.z - c * 3.2, -CFG.half + 1, CFG.half - 1), y = groundAt(x, p.pos.y + .6, z);
  const W = WALLS.find(w => !w.on) || WALLS.slice().sort((a, b) => a.t - b.t)[0];
  Object.assign(W, { on: true, t: 12, hp: 420, ax, x, y, z }); wallShow(W);
  debris(new THREE.Vector3(x, y + .5, z), 6, 0xbfeeff, 5, [.15, .15, .15]); sfxAt('crate', p.pos, .8, p);
  return true;
}
function wallShow(W) {
  W.m.visible = W.on; W.o.off = !W.on; if (!W.on) return;
  const L = 6.4, th = .55, h = 2.9, w = W.ax ? th : L, d = W.ax ? L : th;
  W.m.scale.set(w, h, d); W.m.position.set(W.x, W.y + h / 2, W.z); W.m.updateMatrixWorld();
  Object.assign(W.o, { x0: W.x - w / 2, x1: W.x + w / 2, z0: W.z - d / 2, z1: W.z + d / 2, b: W.y, t: W.y + h });
}
function wallHurt(W, d, at) { if (!W.on) return; W.hp -= d; if (W.hp <= 0) { W.on = false; wallShow(W); debris(at || W.m.position, 10, 0xbfeeff, 7, [.2, .2, .2]); sfxAt('crate', W.m.position, 1); } }
const OPFX = {
  dash(p) {
    let mx = p.inp.mx, my = p.inp.my; const l = Math.hypot(mx, my); if (l < .2) { mx = 0; my = 1; } else { mx /= l; my /= l; }
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw);
    p.vel.set((c * mx - s * my) * 25, (-s * mx - c * my) * 25); p.dashT = .2; p.crouch = false; p.slideT = 0; sfxAt('zip', p.pos, .8, p);
  },
  clarao(p) { // não cega quem lançou (flashBang recebe noSelf)
    eye(p, eyeV); aimDir(p, tmpD); ray.set(eyeV, tmpD); ray.far = 9; const h = ray.intersectObjects(RAYCHUNK, false)[0];
    const pos = eyeV.clone().addScaledVector(tmpD, h ? Math.max(.5, h.distance - .6) : 9), id = matchId; sfxAt('pin', p.pos, .8, p);
    setTimeout(() => { if (state === 'play' && id === matchId) flashBang(pos, p, true); }, 380);
  },
  furia(p) { p.furyT = 10; },
  muralha(p) { return wallStart(p); },
  armadilha(p) { p.expN++; if (!placeMine(p)) { p.expN--; return false; } },
  nevasca(p) { const pos = opAim(p, 34); zoneStart('frio', pos, 11, 10, p); ringFx(pos, 11, 0x8fd8ff, 1); opFoes(p, pos, 11).forEach(o => note(o, '❄️ NEVASCA! SAIA DA ÁREA', true)); },
  sonar(p) {
    const L = opFoes(p, p.pos, 24); L.forEach(o => { o.markT = 5; o.markBy = markKey(p); });
    ringFx(p.pos, 24, 0xffb020, .9); note(p, L.length ? `📡 ${L.length} INIMIGO${L.length > 1 ? 'S' : ''} REVELADO${L.length > 1 ? 'S' : ''}` : '📡 NINGUÉM POR PERTO');
  },
  camuflagem(p) { p.cloakT = 6; },
  aguia(p) { AG.forEach(o => { if (o.active && o.alive && enemies(p, o)) { o.markT = 8; o.markBy = markKey(p); note(o, '🦅 VOCÊ FOI REVELADO', true); } }); },
  escudo(p) { p.shieldT = 5; },
  investida(p) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw); p.vel.set(-s * 19, -c * 19); p.dashT = .48; p.charge = new Set(); p.crouch = false; p.slideT = 0; sfxAt('zip', p.pos, 1, p); },
  terremoto(p) {
    const pos = p.pos.clone(); boomFx(pos.clone().setY(pos.y + .4), 5); sfxAt('boom', pos, 1); ringFx(pos, 9, 0xff8a2a, .6); debris(pos, 10, 0x6a5a48, 9, [.25, .2, .25]);
    AG.forEach(o => { if (o.active) shakeAg(o, Math.max(0, 1 - o.pos.distanceTo(pos) / 16) * .5); });
    opFoes(p, pos, 9).forEach(o => { const d = Math.hypot(o.pos.x - pos.x, o.pos.z - pos.z), k = 1 - d / 9, hd = d || 1; o.vel.x += (o.pos.x - pos.x) / hd * 9 * k; o.vel.y += (o.pos.z - pos.z) / hd * 9 * k; o.vy = Math.max(o.vy, 6.5 * k + 2); o.ground = false; o.stun = 1.6; damage(o, 20 + 70 * k, p, 'TERREMOTO', pos); });
    ZOMB.forEach(z => { if (z.alive && z.pos.distanceTo(pos) < 9) { z.stunT = 2.5; hurtZombie(z, 120, p, false, pos); } });
  },
  cortina(p) { startSmoke(opAim(p, 32)); },
  interferencia(p) { const L = opFoes(p, p.pos, 15); L.forEach(o => { o.jamT = 6; o.cloakT = 0; note(o, '📵 INTERFERÊNCIA: SEM RADAR E SEM HABILIDADES', true); }); ringFx(p.pos, 15, 0xb46bff, .8); note(p, `📵 ${L.length} ATINGIDO${L.length === 1 ? '' : 'S'}`); },
  bombardeio(p) { if (!airStrike(p, opAim(p, 60))) return false; },
  cura(p) { zoneStart('cura', p.pos.clone().setY(groundAt(p.pos.x, p.pos.y + .3, p.pos.z)), 4.5, 8, p); },
  estimulante(p) { opAllies(p, p.pos, 9).forEach(o => { o.buffT = 6; if (o !== p) note(o, '⚡ ESTIMULANTE!'); }); ringFx(p.pos, 9, 0x4fd17a, .6); },
  ressuprimento(p) { opAllies(p, p.pos, 12).forEach(o => { o.hp = Math.max(o.hp, CFG.hp); o.ar = Math.max(o.ar, 100); o.med = Math.max(o.med, 1); if (o !== p) note(o, '📦 RESSUPRIDO!', true); }); ringFx(p.pos, 12, 0x4fd17a, .8); supplyDrop(p.pos.x, p.pos.z, true); },
  sinalizador(p) { const pos = opAim(p, 45), L = opFoes(p, pos, 13); L.forEach(o => { o.markT = 7; o.markBy = markKey(p); }); ringFx(pos, 13, 0xffe27a, 1); sfxAt('zip', pos, .7); note(p, L.length ? `🎇 ${L.length} MARCADO${L.length > 1 ? 'S' : ''}` : '🎇 NINGUÉM NA ÁREA'); },
  cao(p) { if (DOGS.some(d => d.on && d.own === p)) { note(p, 'SEU CÃO JÁ ESTÁ EM CAMPO'); return false; } spawnDog(p); },
  morteiro(p) {
    const tg = opAim(p, 60), id = matchId; ringFx(tg, 7, 0xff3b30, 1.4);
    AG.forEach(o => { if (o.active && o.alive && Math.hypot(o.pos.x - tg.x, o.pos.z - tg.z) < 12) { note(o, '⚠ MORTEIRO CAINDO!', true); vib(o, [60, 60, 60]); } });
    for (let k = 0; k < 5; k++) setTimeout(() => {
      if (state !== 'play' || id !== matchId) return;
      const a = Math.random() * Math.PI * 2, r = k ? 1.5 + Math.random() * 4 : 0, x = clamp(tg.x + Math.cos(a) * r, -CFG.half + 1, CFG.half - 1), z = clamp(tg.z + Math.sin(a) * r, -CFG.half + 1, CFG.half - 1);
      explode(new THREE.Vector3(x, groundAt(x, 40, z) + .3, z), p, 5.5, 120, 'MORTEIRO');
    }, 1300 + k * 420);
  }
};
Object.assign(window.__AS, { tracers, muzzleFor, WALLS, ZONES, opsUse, setChar, OPFX, resetLoadout, CRATES, breakCrate, renderer }); Object.defineProperty(window.__AS, 'room', { get: () => room });
function opsUse(p, slot) {
  if (state !== 'play' || !p.alive || p.drone || p.zip) return;
  const A = AS.opOf(p.charId)[slot]; if (!A || !OPFX[A.id]) return;
  if (p.jamT > 0) { note(p, '📵 HABILIDADES BLOQUEADAS'); return; }
  if (slot === 'x') { if (p.ult < 100) { note(p, `SUPREMA EM ${Math.floor(p.ult)}%`); return; } }
  else if (p.ab[slot] > 0) return;
  if (OPFX[A.id](p) === false) return;
  if (A.id !== 'camuflagem') p.cloakT = 0;
  p.healT = 0;
  if (slot === 'x') { p.ult = 0; p.ultN = (p.ultN | 0) + 1; feed(`${agLabel(p)} usou ${A.ic} <b>${A.nome}</b>`); sfxAt('ult', p.pos, 1, p); }
  else { p.ab[slot] = A.cd; p.abN = (p.abN | 0) + 1; sfxAt('abil', p.pos, .7, p); }
  vib(p, slot === 'x' ? [40, 30, 80] : 30);
}
function opsOnKill(a, v) {
  a.ult = Math.min(100, (a.ult || 0) + 20);
  if (a.furyT > 0) a.hp = Math.min(CFG.hp, a.hp + 40);
}
const OPBOT = { facil: .2, medio: .55, dificil: 1, insano: 1 };
function opsBot(p, dt) {
  const ai = p.ai; if (!ai) return; ai.opT = (ai.opT || 1 + Math.random() * 3) - dt; if (ai.opT > 0) return; ai.opT = .8 + Math.random() * 1.2;
  if (Math.random() > (OPBOT[SET.diff] || .5)) return;
  const tg = ai.tg && ai.tg.alive !== false && ai.tg.pos ? ai.tg : null, d = tg ? tg.pos.distanceTo(p.pos) : 99, hurt = p.hp < 55, O = AS.opOf(p.charId);
  const want = id => ({ dash: hurt && tg, clarao: tg && d < 16, furia: tg && d < 30, muralha: hurt && tg && d > 6, armadilha: !tg && Math.random() < .25, nevasca: tg && d < 34 && d > 8,
    sonar: !tg && Math.random() < .5, camuflagem: !tg && Math.random() < .35, aguia: Math.random() < .5, escudo: tg && (hurt || d < 14), investida: tg && d < 10 && d > 3, terremoto: tg && d < 7,
    cortina: hurt && tg, interferencia: tg && d < 14, bombardeio: tg && d > 12, cura: p.hp < 65, estimulante: tg && d < 30, ressuprimento: p.hp < 50, sinalizador: !tg && Math.random() < .3, cao: !!tg, morteiro: tg && d > 10 && d < 60 })[id];
  if (p.ult >= 100 && SET.diff !== 'facil' && want(O.x.id)) return opsUse(p, 'x');
  if (p.ab.q <= 0 && want(O.q.id)) return opsUse(p, 'q');
  if (p.ab.e <= 0 && want(O.e.id)) return opsUse(p, 'e');
}
// por jogador, a cada quadro (anfitrião)
function opsTick(p, dt) {
  if (!p.ab) { p.ab = { q: 0, e: 0 }; p.ult = 0; opsClear(p); }
  p.ab.q = Math.max(0, p.ab.q - dt); p.ab.e = Math.max(0, p.ab.e - dt);
  if (state === 'play') p.ult = Math.min(100, p.ult + dt * (p.bot ? .35 : .8));
  p.shieldT -= dt; p.furyT -= dt; p.buffT -= dt; p.jamT -= dt; p.slowT -= dt; if (p.cloakT > 0) { p.cloakT -= dt; if (p.inp.f) p.cloakT = 0; }
  p.spK = (p.furyT > 0 ? 1.25 : 1) * (p.buffT > 0 ? 1.3 : 1) * (p.slowT > 0 ? .55 : 1);
  if (edge(p, 'q')) opsUse(p, 'q');
  if (edge(p, 'e')) opsUse(p, 'e');
  if (edge(p, 'x')) opsUse(p, 'x');
  if (p.bot) opsBot(p, dt);
  if (p.charge && p.dashT > 0) for (const o of AG) {
    if (!o.active || !o.alive || !enemies(p, o) || p.charge.has(o) || Math.hypot(o.pos.x - p.pos.x, o.pos.z - p.pos.z) > 1.5 || Math.abs(o.pos.y - p.pos.y) > 1.6) continue;
    p.charge.add(o); const l = Math.hypot(p.vel.x, p.vel.y) || 1; o.vel.x += p.vel.x / l * 11; o.vel.y += p.vel.y / l * 11; o.vy = Math.max(o.vy, 4.5); o.ground = false; o.stun = .9; damage(o, 45, p, 'INVESTIDA');
  }
  if (p.dashT <= 0 && p.charge) p.charge = null;
}
// mundo: paredes e zonas (anfitrião)
function opsWorld(dt) {
  for (const W of WALLS) if (W.on) { W.t -= dt; if (W.t <= 0) { W.on = false; wallShow(W); } }
  for (const Z of ZONES) {
    if (!Z.on) continue; Z.t -= dt; if (Z.t <= 0 || !Z.own || !Z.own.active) { Z.on = false; Z.g.visible = false; continue; }
    Z.tick -= dt; if (Z.tick > 0) continue; Z.tick = .5;
    if (Z.kind === 'cura') opAllies(Z.own, Z.pos, Z.r).forEach(o => { if (o.hp < CFG.hp) { o.hp = Math.min(CFG.hp, o.hp + 7); } });
    else if (Z.kind === 'frio') opFoes(Z.own, Z.pos, Z.r).forEach(o => { o.slowT = .7; damage(o, 4, Z.own, 'NEVASCA', Z.pos, true); });
  }
}
const opsSnap = () => [WALLS.map(W => W.on ? [r2(W.x), r2(W.y), r2(W.z), W.ax] : 0), ZONES.map(Z => Z.on ? [Z.kind === 'frio' ? 1 : 0, r2(Z.pos.x), r2(Z.pos.y), r2(Z.pos.z), Z.r] : 0)];
function opsApply(L) {
  if (!L) return;
  WALLS.forEach((W, k) => { const r = L[0][k]; const on = !!r; if (on) { if (!W.on || W.x !== r[0] || W.z !== r[2]) { W.on = true; W.x = r[0]; W.y = r[1]; W.z = r[2]; W.ax = r[3]; wallShow(W); } } else if (W.on) { W.on = false; wallShow(W); } });
  ZONES.forEach((Z, k) => { const r = L[1][k]; const on = !!r; if (on) { const kind = r[0] ? 'frio' : 'cura'; if (!Z.on || Z.pos.x !== r[1] || Z.pos.z !== r[3] || Z.kind !== kind) { Z.on = true; Z.kind = kind; Z.pos.set(r[1], r[2], r[3]); Z.r = r[4]; zoneShow(Z); } } else if (Z.on) { Z.on = false; Z.g.visible = false; } });
}
// visual (todos os papéis)
const FXG = new THREE.SphereGeometry(1, 14, 10), RVG = new THREE.OctahedronGeometry(.22);
function opsVis(dt, t) {
  for (const R of RINGS) { if (R.t <= 0) continue; R.t -= dt; const k = 1 - Math.max(0, R.t) / R.d, s = R.r * (.1 + .9 * k); R.m.scale.set(s, s, 1); R.m.material.opacity = (1 - k) * .9; if (R.t <= 0) R.m.visible = false; }
  for (const Z of ZONES) if (Z.on) { Z.cyl.material.opacity = .13 + Math.sin(t * 4) * .04; Z.ring.rotation.z = t * .6; }
  const me = H[ME];
  for (const a of AG) {
    if (!a.active) continue;
    const st = a.shieldT > 0 ? 1 : a.furyT > 0 ? 2 : a.buffT > 0 ? 3 : 0;
    if (st || a.fx) {
      if (!a.fx) { a.fx = new THREE.Mesh(FXG, new THREE.MeshBasicMaterial({ transparent: true, opacity: .2, depthWrite: false })); a.fx.scale.set(.75, 1.05, .75); a.fx.position.y = .95; a.body.add(a.fx); }
      a.fx.visible = !!st && a.alive && !(a.i === ME && ROLE !== 'tv');
      if (st && a.fxS !== st) { a.fxS = st; a.fx.material.color.set(st === 1 ? 0x5ec8ff : st === 2 ? 0xff4d4d : 0x4fd17a); a.fx.material.opacity = st === 1 ? .28 : .16; }
    }
    if (a.char && ROLE !== 'tv') { const foe = me && a !== me && a.alive && !(a.cloakT > 0) && enemies(me, a), hi = gfxApplied === 'alto' || gfxApplied === 'ultra';
      const want = foe && hi && a.char.lod < 2 ? 0xc42e3c : null, tint = foe && !(hi && a.char.lod < 2) ? 0x30080c : null;
      const ok = Math.round((1 - .8 * (GFX.noite || 0)) * 20) / 20;      // contorno acompanha o escurecer do mapa
      if (a.olC !== want || a.olK !== ok) { a.olC = want; a.olK = ok; a.char.setOutline(want, ok); } if (a.tnC !== tint) { a.tnC = tint; a.char.setTint(tint); } }
    const cl = a.cloakT > 0 && a.alive;
    if (cl !== !!a.cl && a.char) { a.cl = cl; a.char.g.traverse(o => { if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { m.transparent = cl; m.opacity = cl ? .1 : 1; m.depthWrite = !cl; }); }); }
    if (cl) { if (a.gun3) a.gun3.visible = false; a.mk.visible = false; if (a.blob) a.blob.visible = false; }
    // revelado: losango visto através das paredes (só para quem marcou)
    const rv = ROLE !== 'tv' && me && a !== me && a.alive && a.markT > 0 && (ROLE === 'client' || a.markBy === markKey(me)) && enemies(me, a);
    if (rv || a.rv) {
      if (!a.rv) { a.rv = new THREE.Mesh(RVG, new THREE.MeshBasicMaterial({ color: 0xff2a7a, depthTest: false, transparent: true, opacity: .9 })); a.rv.renderOrder = 50; a.rv.position.y = 1.1; a.body.add(a.rv); }
      a.rv.visible = !!rv; if (rv) a.rv.rotation.y = t * 3;
    }
  }
}
/* barra de habilidades no HUD e nos botões de toque */
(() => { const s = document.createElement('style'); s.textContent = `
.abil{position:absolute;left:50%;bottom:calc(3.2% + env(safe-area-inset-bottom));transform:translateX(-50%);display:flex;gap:8px;align-items:flex-end;pointer-events:none}
.abil i{position:relative;width:46px;height:46px;border-radius:10px;background:rgba(10,14,12,.62);border:2px solid rgba(255,255,255,.28);display:grid;place-items:center;font:normal 22px/1 sans-serif;color:#fff;overflow:hidden}
.abil i.x{width:54px;height:54px;border-radius:50%;font-size:25px}
.abil i u{position:absolute;left:0;right:0;bottom:0;background:rgba(0,0,0,.66);height:0;text-decoration:none}
.abil i b{position:absolute;inset:0;display:grid;place-items:center;font:700 17px Oswald,sans-serif;color:#fff;text-shadow:0 1px 3px #000}
.abil i s{position:absolute;right:3px;top:1px;font:700 10px Inter,sans-serif;text-decoration:none;opacity:.8}
.abil i.rdy{border-color:var(--opc,#ffd24a);box-shadow:0 0 10px -2px var(--opc,#ffd24a)}
.abil i.x.rdy{animation:ultp 1s infinite alternate;background:rgba(60,45,0,.7)}
.abil i.jam{filter:grayscale(1) brightness(.6)}
@keyframes ultp{to{box-shadow:0 0 18px 2px var(--opc,#ffd24a)}}
.touchdev .abil i s{display:none}
.vp.small .abil i{width:34px;height:34px;font-size:16px}.vp.small .abil i.x{width:40px;height:40px}
.mast{position:relative;display:block;padding:8px 12px;border-radius:10px;background:rgba(255,255,255,.07);font-size:13px;overflow:hidden;min-width:260px}.mast b{color:#ffd24a;font-family:Oswald,sans-serif;letter-spacing:1px}.mast i{position:absolute;left:0;bottom:0;height:3px;background:#ffd24a}
.medals{display:flex;gap:10px;justify-content:center;flex-wrap:wrap;margin:0 0 12px}.medal{background:rgba(255,255,255,.08);border:1px solid rgba(255,210,74,.4);border-radius:12px;padding:8px 14px;font-size:15px}.medal small{display:block;font-size:11px;letter-spacing:1.5px;opacity:.7}
.tb.cd{filter:brightness(.55)}.tb.rdy{box-shadow:0 0 12px 1px #ffd24a;border-color:#ffd24a}`; document.head.appendChild(s); })();
function opsHUD(Hd, p) {
  if (!Hd.ab) {
    const d = document.createElement('div'); d.className = 'abil'; d.innerHTML = '<i class="q"><span></span><u></u><b></b><s>Q</s></i><i class="e"><span></span><u></u><b></b><s>E</s></i><i class="x"><span></span><u></u><b></b><s>X</s></i>';
    Hd.h.appendChild(d); Hd.ab = { d, q: d.children[0], e: d.children[1], x: d.children[2] };
  }
  const O = AS.opOf(p.charId), ab = p.ab || { q: 0, e: 0 }, jam = p.jamT > 0;
  if (Hd.cache.opc !== p.charId) { Hd.cache.opc = p.charId; Hd.ab.d.style.setProperty('--opc', O.cor); ['q', 'e', 'x'].forEach(k => { Hd.ab[k].firstChild.textContent = O[k].ic; Hd.ab[k].title = O[k].nome; }); }
  for (const k of ['q', 'e']) {
    const el = Hd.ab[k], cd = Math.ceil(ab[k] || 0), key = cd + (jam ? 'j' : '');
    if (Hd.cache['ab' + k] === key) continue; Hd.cache['ab' + k] = key;
    el.children[2].textContent = cd > 0 ? cd : ''; el.children[1].style.height = cd > 0 ? Math.min(100, (ab[k] / O[k].cd) * 100).toFixed(0) + '%' : '0'; el.classList.toggle('rdy', cd <= 0 && !jam); el.classList.toggle('jam', jam);
  }
  const u = Math.floor(p.ult || 0), key = u + (jam ? 'j' : '');
  if (Hd.cache.abx !== key) { Hd.cache.abx = key; const el = Hd.ab.x; el.children[2].textContent = u >= 100 ? '' : u + '%'; el.children[1].style.height = (100 - u) + '%'; el.classList.toggle('rdy', u >= 100 && !jam); el.classList.toggle('jam', jam); el.firstChild.style.opacity = u >= 100 ? 1 : .35; }
  Hd.ab.d.style.display = p.alive && !(TOUCH && ROLE !== 'tv') ? '' : 'none';
  if (TOUCH && ROLE !== 'tv' && p.i === ME) for (const [id, k] of [['ab1', 'q'], ['ab2', 'e'], ['ult', 'x']]) {
    const el = (opsHUD.el || (opsHUD.el = {}))[id] && opsHUD.el[id].isConnected ? opsHUD.el[id] : (opsHUD.el[id] = $('touch').querySelector(`[data-id=${id}]`)); if (!el) continue;
    const rdy = k === 'x' ? u >= 100 : !(ab[k] > 0), lab = O[k].ic + (k === 'x' ? (u >= 100 ? '' : ' ' + u + '%') : ab[k] > 0 ? ' ' + Math.ceil(ab[k]) : '');
    if (el.textContent !== lab) el.textContent = lab; el.classList.toggle('cd', !rdy || jam); el.classList.toggle('rdy', k === 'x' && rdy && !jam);
  }
}

/* ================= vindo do hub: ?criar=1 · ?solo=1 · ?sala=X&entrar=1 · ?soldado=1 · ?convidar=<id> ================= */
const convidados = new Set();
async function convidarAmigo(id, nome) {
  if (!AS.conta || !room) return 'erro';
  try { const r = await AS.conta.convidar(id, room); if (r === 'ok') { convidados.add(id); toastMsg('Convite enviado' + (nome ? ' para ' + nome : '') + ' ✓'); } return r; } catch (e) { toastMsg(e.message || 'Não consegui convidar'); return 'erro'; }
}
function toastMsg(t) { const el = document.createElement('div'); el.className = 'convToast'; el.style.cssText = 'position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:99;background:#141a14;border:1px solid rgba(255,255,255,.15);color:#fff;padding:10px 16px;border-radius:12px;font:600 14px Inter,sans-serif'; el.textContent = t; document.body.appendChild(el); setTimeout(() => el.remove(), 2800); }
async function abrirConvites() {
  const box = $('invBox'); if (!box) return;
  box.classList.remove('hide');
  const L = $('invList'); L.innerHTML = '<div class="invE">carregando amigos…</div>';
  let A = [];
  try { A = (await AS.conta.amigos()).filter(a => a.tipo === 'amigo'); } catch (e) { L.innerHTML = '<div class="invE">' + esc(e.message || 'Erro') + '</div>'; return; }
  A.sort((a, b) => (b.online - a.online) || String(a.nome).localeCompare(b.nome));
  L.innerHTML = A.length ? A.map(a => `<div class="invR"><span class="invD${a.sala ? ' g' : a.online ? ' on' : ''}"></span><div class="invN"><b>${esc(a.nome)}</b><small>@${esc(a.usuario || '')} · ${a.sala === room ? 'nesta sala' : a.sala ? 'em outra sala' : a.online ? 'online' : 'offline'}</small></div>${a.sala === room ? '' : `<button class="invB" data-id="${a.id}" data-n="${esc(a.nome)}"${convidados.has(a.id) ? ' disabled' : ''}>${convidados.has(a.id) ? 'ENVIADO ✓' : 'CONVIDAR'}</button>`}</div>`).join('')
    : '<div class="invE">Você ainda não tem amigos adicionados. Adicione pelo @usuário no hub, ou mande o link da sala.</div>';
}
if ($('rinv')) {
  $('rinv').onclick = abrirConvites;
  $('invX').onclick = () => $('invBox').classList.add('hide');
  $('invList').addEventListener('click', async e => { const b = e.target.closest('.invB'); if (!b) return; b.disabled = true; b.textContent = '…'; const r = await convidarAmigo(b.dataset.id, b.dataset.n); b.textContent = r === 'ok' ? 'ENVIADO ✓' : r === 'nao_amigo' ? 'NÃO É AMIGO' : 'TENTAR DE NOVO'; if (r !== 'ok') b.disabled = false; });
}
// false = não mostrar o aviso grande (mesma sala, ou no meio da partida: só um aviso discreto)
if (AS.conta) AS.conta.aoConvite = c => { if (room && c.sala === room) return false; if (state === 'play') { toastMsg(c.de_nome + ' te chamou para a sala ' + c.sala); return false; } return true; };
(() => {
  if (TVM) return;
  const Q = new URLSearchParams(location.search), sala = (Q.get('sala') || '').toUpperCase().slice(0, 5);
  if (Q.has('sala') || Q.has('criar') || Q.has('soldado') || Q.has('convidar')) history.replaceState(null, '', location.pathname);
  if (Q.get('soldado')) { openSoldado(); return; }
  if (Q.get('criar')) {
    if (Q.get('solo')) { mode = 'solo'; store('as-mode', 'solo'); if (!SET.bots) { SET.bots = 3; saveSet(); } }
    PROF = AS.loadProfile(); state = 'lobby'; hostStart(); showRoom();
    const alvo = Q.get('convidar');
    if (alvo) { const tenta = (n) => { if (room && AS.conta && AS.conta.user) convidarAmigo(alvo); else if (n < 20) setTimeout(() => tenta(n + 1), 500); }; setTimeout(() => tenta(0), 600); }
    return;
  }
  if (sala && Q.get('entrar')) { querEntrar = true; $('code').value = sala; setTimeout(() => $('entrar').click(), 50); }
})();
if (TVM) tvStart();
requestAnimationFrame(frame);
})();
