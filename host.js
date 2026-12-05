/* Arena Split v4 — tela principal (TV) e modo online. Three.js + PeerJS */
(() => {
'use strict';
const PREFIX = 'arena-split-v1-';
const ONPREFIX = 'arena-split-on1-'; // salas do modo online
// papel deste aparelho: 'tv' (tela dividida + celulares como controle), 'host' (criou a sala online) ou 'client' (entrou na sala)
const NET = { role: 'tv', me: -1 };
const isTouch = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || ('ontouchstart' in window && navigator.maxTouchPoints > 0);
const CFG = { kills: 10, time: 360, hp: 100, speed: 5.6, gravity: 22, jump: 7.6, eye: 1.6, eyeC: 1.05, r: 0.42, respawn: 3, half: 42 };
const WEAP = {
  rifle:   { name: 'FUZIL',    dmg: 18, rate: 0.1,  mag: 30, res: 120, spread: 0.016, pel: 1, reload: 1.8, range: 150, auto: true,  kick: 0.011, zoom: 34, snd: 0, push: .5 },
  smg:     { name: 'SMG',      dmg: 12, rate: 0.066,mag: 32, res: 160, spread: 0.03,  pel: 1, reload: 1.5, range: 70,  auto: true,  kick: 0.007, zoom: 40, snd: 3, push: .3 },
  shotgun: { name: 'ESCOPETA', dmg: 12, rate: 0.85, mag: 6,  res: 30,  spread: 0.075, pel: 9, reload: 2.2, range: 34,  auto: false, kick: 0.05,  zoom: 46, snd: 2, push: .6 },
  sniper:  { name: 'SNIPER',   dmg: 95, rate: 1.25, mag: 5,  res: 20,  spread: 0.06,  ads: 0.0006, pel: 1, reload: 2.6, range: 260, auto: false, kick: 0.07, zoom: 12, snd: 4, scope: true, push: 3 },
  pistol:  { name: 'PISTOLA',  dmg: 24, rate: 0.22, mag: 12, res: 72,  spread: 0.01,  pel: 1, reload: 1.2, range: 90,  auto: false, kick: 0.02,  zoom: 42, snd: 1, push: .5 }
};
const ORDER = ['rifle', 'smg', 'shotgun', 'sniper', 'pistol'];
const COLORS = [0x3d8bff, 0xff4b3e];
const ICE = { iceServers: [
  { urls: 'stun:stun.cloudflare.com:3478' },
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302', 'stun:stun2.l.google.com:19302'] },
  { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
  { urls: ['turn:openrelay.metered.ca:80', 'turn:openrelay.metered.ca:443', 'turn:openrelay.metered.ca:443?transport=tcp'], username: 'openrelayproject', credential: 'openrelayproject' }
], sdpSemantics: 'unified-plan' };
const $ = id => document.getElementById(id);
const UA = navigator.userAgent;
const isTV = /SMART-TV|SmartTV|Tizen|Web0S|webOS|NetCast|BRAVIA|HbbTV|AFT|CrKey|Android TV/i.test(UA);
const store = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/* ================= áudio (sintetizado, com eco, distância e lado) ================= */
let AC = null, noiseBuf = null, MASTER = null, REV = null, panOK = false;
function audio() {
  if (!AC) {
    try {
      AC = new (window.AudioContext || window.webkitAudioContext)();
      noiseBuf = AC.createBuffer(1, AC.sampleRate * 2.4, AC.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const comp = AC.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.connect(AC.destination);
      MASTER = AC.createGain(); MASTER.gain.value = .9; MASTER.connect(comp);
      // eco de ambiente aberto: ruído que decai (resposta ao impulso gerada aqui)
      const len = AC.sampleRate * 1.7 | 0, ir = AC.createBuffer(2, len, AC.sampleRate);
      for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); for (let i = 0; i < len; i++) b[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.4) * Math.min(1, i / (AC.sampleRate * .012)); }
      REV = AC.createConvolver(); REV.buffer = ir; const rg = AC.createGain(); rg.gain.value = .5; REV.connect(rg); rg.connect(comp);
      panOK = !!AC.createStereoPanner;
    } catch (e) { AC = null; }
  }
  if (AC && AC.state === 'suspended') AC.resume();
}
['keydown', 'pointerdown', 'click', 'touchstart'].forEach(ev => addEventListener(ev, audio));
function noiseShot(out, t, base, len, vol, type = 'lowpass', end = 120, q) {
  const s = AC.createBufferSource(); s.buffer = noiseBuf; s.playbackRate.value = .85 + Math.random() * .3;
  const f = AC.createBiquadFilter(); f.type = type; if (q) f.Q.value = q;
  f.frequency.setValueAtTime(base, t); f.frequency.exponentialRampToValueAtTime(end, t + len);
  const g = AC.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len);
  s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random() * 1.2); s.stop(t + len + 0.02);
}
function tone(out, t, type, f0, f1, len, vol) {
  const o = AC.createOscillator(), g = AC.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + len); o.connect(g); g.connect(out); o.start(t); o.stop(t + len + .02);
}
// tiros em camadas: estalo, corpo e pancada grave. shot0 fuzil, 1 pistola, 2 escopeta, 3 SMG, 4 sniper
const GUNSND = { shot0: [3400, .16, .55, 105, .13, .55], shot1: [4200, .11, .45, 140, .09, .4], shot2: [1700, .34, .75, 80, .2, .8], shot3: [4600, .09, .4, 150, .08, .35], shot4: [2400, .55, .8, 70, .28, .95] };
const WET = { shot0: .55, shot1: .45, shot2: .7, shot3: .4, shot4: .9, boom: 1, crate: .3, thud: .15, clang: .35, plink: .1, flesh: .1, zdie: .25, groan: .35, step: .06, stepM: .12, stepW: .08 };
function sfx(kind, vol = 1, o) {
  if (!AC || AC.state !== 'running' || vol < .02) return;
  const t = AC.currentTime, out = AC.createGain(); out.gain.value = vol;
  let node = out;
  if (o) { // longe: abafa os agudos; do lado: sai mais de um lado no fone
    const lp = AC.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(650, 19000 * Math.exp(-o.d / 26)); out.connect(lp); node = lp;
    if (panOK && o.pan) { const pn = AC.createStereoPanner(); pn.pan.value = o.pan; node.connect(pn); node = pn; }
  }
  node.connect(MASTER);
  if (REV && WET[kind]) { const sg = AC.createGain(); sg.gain.value = WET[kind] * (o ? Math.min(1.5, .45 + o.d / 28) : .45); node.connect(sg); sg.connect(REV); }
  const G = GUNSND[kind];
  if (G) {
    noiseShot(out, t, 9000, .025, .9, 'highpass', 2500);           // estalo
    noiseShot(out, t, G[0], G[1], G[2]);                             // corpo
    tone(out, t, 'sine', G[3], 32, G[4], G[5]);                     // pancada
    if (kind === 'shot2' || kind === 'shot4') noiseShot(out, t + .03, 600, G[1] * 1.6, .35, 'lowpass', 60);
    return;
  }
  switch (kind) {
    case 'boom': noiseShot(out, t, 1100, 1.7, 1, 'lowpass', 60); noiseShot(out, t + .05, 320, 2.4, .7, 'bandpass', 60, .7); tone(out, t, 'sine', 75, 22, .9, 1); noiseShot(out, t + .2, 4000, .5, .15, 'highpass', 1500); return;
    case 'crate': noiseShot(out, t, 2200, .22, .4); tone(out, t, 'triangle', 180, 90, .12, .25); noiseShot(out, t + .06, 1400, .15, .25); return;
    case 'zdie': noiseShot(out, t, 500, .3, .25); tone(out, t, 'sawtooth', 120, 60, .45, .08); return;
    case 'zip': noiseShot(out, t, 5000, .5, .12, 'bandpass', 2200, 2); return;
    case 'step': noiseShot(out, t, 1100 + Math.random() * 500, .07, .45, 'lowpass', 200); return;
    case 'stepW': noiseShot(out, t, 800, .08, .4, 'lowpass', 150); tone(out, t, 'triangle', 190, 120, .06, .14); return;
    case 'stepA': noiseShot(out, t, 1500, .18, .5, 'bandpass', 500, 1.5); noiseShot(out, t + .05, 3200, .12, .2, 'highpass', 1800); return;
    case 'stepM': noiseShot(out, t, 2800, .08, .3, 'bandpass', 1400, 3); tone(out, t, 'triangle', 820 + Math.random() * 200, 600, .07, .05); return;
    case 'shell': tone(out, t, 'sine', 4200 + Math.random() * 600, 3800, .06, .06); tone(out, t, 'sine', 6100, 5900, .04, .03); return;
    case 'empty': noiseShot(out, t, 3200, .02, .5, 'bandpass', 2000, 4); return;
    case 'reload': // tira o pente, põe o pente, puxa o ferrolho
      noiseShot(out, t, 2600, .035, .45, 'bandpass', 1500, 3);
      noiseShot(out, t + .42, 900, .06, .6, 'lowpass', 200); noiseShot(out, t + .44, 3000, .025, .35, 'bandpass', 2000, 4);
      noiseShot(out, t + .78, 3400, .03, .4, 'bandpass', 2200, 4); noiseShot(out, t + .9, 2600, .04, .45, 'bandpass', 1600, 3); return;
    case 'pin': tone(out, t, 'sine', 2600, 2200, .05, .08); noiseShot(out, t + .08, 3000, .03, .25, 'bandpass', 1800, 3); return;
    case 'groan': { const o = AC.createOscillator(), lf = AC.createOscillator(), lg = AC.createGain(), f = AC.createBiquadFilter(), g = AC.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(95 + Math.random() * 30, t); o.frequency.linearRampToValueAtTime(65, t + .8); lf.frequency.value = 6; lg.gain.value = 6; lf.connect(lg); lg.connect(o.frequency); f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 1.4; g.gain.setValueAtTime(.001, t); g.gain.linearRampToValueAtTime(.22, t + .15); g.gain.exponentialRampToValueAtTime(.001, t + .9); o.connect(f); f.connect(g); g.connect(out); o.start(t); lf.start(t); o.stop(t + 1); lf.stop(t + 1); return; }
    case 'boing': tone(out, t, 'sine', 180, 720, .3, .3); return;
    case 'thud': noiseShot(out, t, 700, .14, .55, 'lowpass', 90); tone(out, t, 'sine', 120, 55, .14, .35); return;
    case 'clang': tone(out, t, 'triangle', 330 + Math.random() * 90, 280, .45, .16); tone(out, t, 'sine', 1240 + Math.random() * 200, 1100, .3, .06); noiseShot(out, t, 2600, .05, .3, 'bandpass', 1600, 2); return;
    case 'plink': tone(out, t, 'triangle', 1100 + Math.random() * 300, 900, .06, .14); noiseShot(out, t, 3000, .03, .2, 'bandpass', 1800, 3); return;
    case 'plastic': tone(out, t, 'triangle', 520 + Math.random() * 150, 380, .07, .14); noiseShot(out, t, 1800, .05, .25, 'bandpass', 900, 2); return;
    case 'flesh': noiseShot(out, t, 420, .11, .5, 'lowpass', 70); return;
  }
  const tones = { hit: [[1400, .05]], head: [[1900, .05], [2400, .06]], kill: [[660, .09], [990, .16]], pick: [[880, .07], [1320, .1]], beep: [[600, .12]], go: [[1000, .3]], hurt: [[140, .12]], wave: [[392, .18], [523, .18], [659, .3]], armor: [[520, .06], [780, .06], [1040, .1]] }[kind];
  if (!tones) return;
  let at = t;
  tones.forEach(([fq, len]) => {
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = kind === 'hurt' ? 'sawtooth' : 'square'; o.frequency.value = fq;
    g.gain.setValueAtTime(.12, at); g.gain.exponentialRampToValueAtTime(0.001, at + len);
    o.connect(g); g.connect(out); o.start(at); o.stop(at + len + .01); at += len * .9;
  });
}
/* eventos do host para o convidado online (efeitos, sons, avisos) */
const EVQ = []; let EMIT_OFF = 0, SHOT_PRED = false;
const r2 = v => Math.round(v * 100) / 100, r3 = v => Math.round(v * 1000) / 1000;
function emit(ev) { if (NET.role === 'host' && !EMIT_OFF && P[1].connected) { EVQ.push(ev); if (EVQ.length > 300) EVQ.shift(); } }
// quem ouve: na TV o jogador mais perto (sem lado, as duas telas dividem o som); online o jogador deste aparelho
function listen(pos) {
  if (NET.role === 'tv') { let d = 1e9; P.forEach(p => { if (p.active) d = Math.min(d, p.pos.distanceTo(pos)); }); return { d, pan: 0 }; }
  const L = P[NET.me], dx = pos.x - L.pos.x, dz = pos.z - L.pos.z, d = Math.hypot(dx, pos.y - L.pos.y - 1, dz), hd = Math.hypot(dx, dz);
  return { d, pan: hd > .8 ? clamp((dx * Math.cos(L.yaw) - dz * Math.sin(L.yaw)) / hd, -1, 1) * .75 : 0 };
}
function sfxAt(kind, pos, vol = 1) {
  const L = listen(pos);
  sfx(kind, vol * clamp(1.15 - L.d / 45, .08, 1), L);
  emit(['sa', kind, r2(pos.x), r2(pos.y), r2(pos.z), vol]);
}
// só neste aparelho (passos, cápsulas): não vai pela rede
function sfxNear(kind, pos, vol = 1) { const L = listen(pos); if (L.d > 40) return; sfx(kind, vol * clamp(1.1 - L.d / 30, 0, 1), L); }
// som só para um jogador (marcador de acerto, dano, item...)
function sfxP(p, kind, vol = 1) { if (NET.role === 'host' && p && p.i !== NET.me) { emit(['sm', kind, vol]); return; } sfx(kind, vol); }
// som para todos (ondas, contagem, fim)
function sfxG(kind, vol = 1) { sfx(kind, vol); emit(['sf', kind, vol]); }

/* ================= renderer e cena ================= */
THREE.ColorManagement.legacyMode = false; // cores em sRGB de verdade (precisa vir antes de qualquer cor)
const Q = GFX.Q;
const renderer = new THREE.WebGLRenderer({ antialias: !isTV, powerPreference: 'high-performance' });
let pixelRatio = isTV ? 1 : Math.min(devicePixelRatio || 1, Q.level === 'alta' ? 1.75 : 1.5);
renderer.setPixelRatio(pixelRatio);
renderer.setSize(innerWidth, innerHeight);
renderer.setScissorTest(true);
renderer.outputEncoding = THREE.sRGBEncoding;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = Q.pbr ? .6 : .78;
if (Q.shadows) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; }
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
// sol (ou lua) de cada mapa: a mesma direção vale para o céu, a luz e as sombras. applyEnv troca tudo ao carregar o mapa
const SUN_DIR = new THREE.Vector3(.62, .64, .45).normalize();
scene.fog = new THREE.FogExp2(0xa9b8b0, .0056);
const hemi = new THREE.HemisphereLight(0xd8e4f0, 0x5a4b38, 1); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff0d8, 1); scene.add(sun, sun.target);
if (Q.shadows) {
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  const C = sun.shadow.camera; C.near = 20; C.far = 230;
  sun.shadow.bias = -.0004; sun.shadow.normalBias = .03;
  C.layers.enable(1); C.layers.enable(2); // os bonecos ficam nas camadas 1 e 2
}
// E: sun (direção), sunC, sunI, hemi [céu, chão, força], exp (exposição), fogD (densidade), sky (opções do céu)
function applyEnv(E) {
  SUN_DIR.set(E.sun[0], E.sun[1], E.sun[2]).normalize();
  const SK = GFX.sky(renderer, scene, SUN_DIR, E.sky || {});
  scene.fog.color.copy(SK.fog); scene.fog.density = E.fogD * (isTV ? 1.2 : 1);
  hemi.color.set(E.hemi[0]); hemi.groundColor.set(E.hemi[1]); hemi.intensity = E.hemi[2] * (Q.pbr ? 1 : 2);
  sun.color.set(E.sunC); sun.intensity = E.sunI * (Q.pbr ? 1 : .65); sun.position.copy(SUN_DIR).multiplyScalar(100);
  renderer.toneMappingExposure = E.exp * (Q.pbr ? 1 : 1.3);
  if (E.sky && E.sky.night) { // estrelas nítidas (no céu do cubo ficariam borradas)
    const r = GFX.rng(91), n = isTV ? 400 : 800, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, y = .1 + Math.pow(r(), .8) * .9, q = Math.sqrt(1 - y * y); pos[i * 3] = Math.cos(a) * q * 170; pos[i * 3 + 1] = y * 170; pos[i * 3 + 2] = Math.sin(a) * q * 170; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    MAPG.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xcfd8ff, size: isTV ? 1.2 : 1.6, sizeAttenuation: false, fog: false, depthWrite: false })));
  }
  if (Q.shadows) { const C = sun.shadow.camera, k = CFG.half * 1.3 + 6; C.left = C.bottom = -k; C.right = C.top = k; C.updateProjectionMatrix(); }
}
const boomLight = new THREE.PointLight(0xffa040, 0, 24); boomLight.position.set(0, -10, 0); scene.add(boomLight);
const flashLight = Q.light ? new THREE.PointLight(0xffb45a, 0, 9, 2) : null; if (flashLight) { flashLight.position.set(0, -10, 0); scene.add(flashLight); }

function tex(w, h, draw, rx = 1, ry = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.encoding = THREE.sRGBEncoding;
  return t;
}
const TX = {
  pad: tex(64, 64, (g, w, h) => { g.fillStyle = '#1b2a10'; g.fillRect(0, 0, w, h); g.fillStyle = '#9fe04a'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(32, 8 + i * 16); g.lineTo(50, 22 + i * 16); g.lineTo(14, 22 + i * 16); g.fill(); } })
};
// material com textura de relevo. tile = metros que cada repetição cobre (mapeamento pelo mundo, sem esticar)
function tm(name, o = {}, arg, tile, snd) { const m = GFX.texMat(name, o, arg); if (tile) m.userData.tile = tile; m.userData.snd = snd || 'hard'; return m; }
const pm = (o, snd) => { const m = GFX.mat(o); m.userData.snd = snd || 'hard'; return m; };
const M = {
  wall: tm('wall', { rough: .93 }, undefined, [4, 2]), crate: tm('wood', { rough: .85 }, 'crate', null, 'wood'), crateB: tm('wood', { rough: .8 }, 'crateB', null, 'wood'),
  plank: tm('wood', { rough: .85 }, 'plank', [2, 2], 'wood'), sand: tm('sand', { rough: .97 }, undefined, [2.4, 1.2], 'dirt'),
  tire: tm('tire', { rough: .95 }), metal: tm('metal', { rough: .55, metal: .45 }, undefined, [1.5, 1.5], 'metal'), ladder: tm('ladder', { rough: .6, metal: .3 }, undefined, null, 'metal'),
  barrel: tm('barrel', { rough: .5, metal: .35 }, undefined, null, 'metal'),
  roof: tm('metal', { color: 0x9aa47c, side: THREE.DoubleSide, rough: .6, metal: .4 }, undefined, [1.5, 1.5], 'metal'),
  dirt: tm('dirt', { rough: .96 }, undefined, [4, 4], 'dirt'), plaster: tm('plaster', { rough: .93 }, undefined, [3, 3]), roofC: tm('roofC', { rough: .9 }, undefined, [4, 4]),
  road: tm('road', { rough: .88 }), pad: pm({ map: TX.pad, emissive: 0x2a4010, rough: .7 }), glass: pm({ color: 0x1b2530, rough: .08, metal: .3, env: 1.5 }), cable: new THREE.LineBasicMaterial({ color: 0x202020 }),
  cont: [0x8f2f22, 0x2f5568, 0x4d5d2c, 0xa8692a, 0x6b6f73].map(c => tm('container', { rough: .62, metal: .35 }, c, null, 'metal')),
  car: [0x8a2c22, 0x2a4c6e, 0xd0c8b0, 0x3d4a2a].map(c => pm({ color: c, rough: .32, metal: .5 }, 'metal'))
};
const lam = o => GFX.mat(o); // materiais simples (cor sólida) dos modelos
// quanto dano sobra depois de atravessar (madeira, chapa de contêiner e de galpão, lataria, vidro)
// penT: espessura máxima que a bala vence (contêiner e carro são ocos por dentro)
[M.plank, M.crate].forEach(m => { m.userData.pen = .65; m.userData.penT = .4; }); M.cont.forEach(m => { m.userData.pen = .5; m.userData.penT = 2.7; }); M.roof.userData.pen = .5; M.roof.userData.penT = .4; M.car.forEach(m => { m.userData.pen = .55; m.userData.penT = 2.2; }); M.glass.userData.pen = .9; M.glass.userData.penT = 2.2;
const MAPG = new THREE.Group(); scene.add(MAPG); // tudo do mapa atual (trocar de mapa limpa este grupo)
let ground = null, GROUND_SND = 'dirt';
function buildGround(D) {
  const t = GFX.get(D.ground || 'ground'), S = CFG.half * 2 + 8, rep = S / (D.groundTile || 4);
  const map = t.map.clone(), nm = t.normalMap ? t.normalMap.clone() : null;
  [map, nm].forEach(x => { if (x) { x.repeat.set(rep, rep); x.needsUpdate = true; } });
  const o = { map, normalMap: nm, rough: D.groundR || .95 }; if (D.groundC) o.color = D.groundC;
  ground = new THREE.Mesh(new THREE.PlaneGeometry(S, S), GFX.mat(o));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; MAPG.add(ground);
  GROUND_SND = D.groundSnd || 'dirt';
}
/* entorno: campo, árvores, morros, água ou prédios além do muro (só visual, some na neblina) */
function outskirts(O = {}) {
  const gr = GFX.get(O.tex || 'grass'), gmap = gr.map.clone(), gnm = gr.normalMap.clone();
  [gmap, gnm].forEach(x => { x.repeat.set(70, 70); x.needsUpdate = true; });
  const gm = GFX.mat({ map: gmap, normalMap: gnm, rough: 1, color: O.texC || 0xffffff });
  const inner = CFG.half + 4, far = 280; // moldura em volta do chão do mapa (sem desenhar por baixo dele)
  [[0, -(inner + far) / 2, far * 2, far - inner], [0, (inner + far) / 2, far * 2, far - inner], [-(inner + far) / 2, 0, far - inner, inner * 2], [(inner + far) / 2, 0, far - inner, inner * 2]].forEach(([x, z, w, d]) => {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, d), gm); f.rotation.x = -Math.PI / 2; f.position.set(x, -.03, z); MAPG.add(f);
  });
  (O.water || []).forEach(([x, z, w, d]) => { // mar / rio: plano liso que reflete o céu
    const wt = GFX.get('water'), wm = wt.map.clone(), wn = wt.normalMap.clone(); [wm, wn].forEach(t => { t.repeat.set(w / 6, d / 6); t.needsUpdate = true; });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), GFX.mat({ map: wm, normalMap: wn, rough: .12, metal: .2, env: 1.4, color: 0x9ab0b4 })); m.rotation.x = -Math.PI / 2; m.position.set(x, -.02, z); MAPG.add(m);
  });
  const r = GFX.rng(O.seed || 77), N = Math.round(Q.trees * (O.trees === undefined ? 1 : O.trees));
  if (N > 0) {
    const tc = O.col || [.24, .07, .3, .2, .1, .09], th = O.th || [4, 7], cwr = O.cw || [2, 3.2], dist = O.dist || [52, 95];
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(.18, .28, 1, 6), GFX.mat({ color: 0x4a3a28, rough: 1 }), N);
    const crownG = new THREE.IcosahedronGeometry(1, isTV ? 0 : 1), crown = new THREE.InstancedMesh(crownG, GFX.mat({ color: 0xffffff, rough: 1 }), N * 2);
    const m4 = new THREE.Matrix4(), qn = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
    let k = 0, tries = 0;
    while (k < N && tries++ < N * 20) {
      const a = r() * Math.PI * 2, d = Math.max(dist[0], CFG.half + 8) + Math.pow(r(), .7) * dist[1], x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (Math.abs(x) < CFG.half + 6 && Math.abs(z) < CFG.half + 6) continue;
      if (O.skip && O.skip(x, z)) continue;
      const hgt = th[0] + r() * th[1], cw = cwr[0] + r() * cwr[1];
      qn.identity(); ps.set(x, hgt * .5, z); sc.set(1 + r() * .5, hgt, 1 + r() * .5); m4.compose(ps, qn, sc); trunk.setMatrixAt(k, m4);
      col.setHSL(tc[0] + r() * tc[1], tc[2] + r() * tc[3], tc[4] + r() * tc[5]);
      for (let c = 0; c < 2; c++) { const s2 = c ? .75 : 1, ox = c ? (r() - .5) * cw : 0, oz = c ? (r() - .5) * cw : 0; ps.set(x + ox, hgt + cw * (c ? .2 : .45), z + oz); sc.set(cw * s2, cw * (.65 + r() * .35) * s2, cw * s2); qn.setFromAxisAngle(up, r() * 6); m4.compose(ps, qn, sc); crown.setMatrixAt(k * 2 + c, m4); crown.setColorAt(k * 2 + c, col); }
      k++;
    }
    trunk.count = k; crown.count = k * 2;
    MAPG.add(trunk, crown);
  }
  if (O.hills !== false) {
    const hm = GFX.mat({ map: gmap, color: O.hillC || 0x9aa88a, rough: 1 });
    [[150, -40, 70, 18], [-130, 90, 90, 24], [60, 160, 80, 16], [-170, -110, 100, 28], [170, 120, 70, 20], [-40, -175, 85, 22]].forEach(([x, z, rad, h]) => {
      if (O.skip && O.skip(x, z)) return;
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2), hm); m.scale.set(rad, h, rad * .8); m.position.set(x, -.5, z); MAPG.add(m);
    });
  }
  if (O.city) { // silhuetas de prédios no horizonte (com janelas acesas à noite)
    const n = isTV ? 40 : 80, g = new THREE.InstancedMesh(BOXG, GFX.mat({ color: O.city.c, rough: 1, emissive: O.city.e || 0x000000, emissiveMap: O.city.e ? cityWin() : null }), n);
    const m4 = new THREE.Matrix4(), qn = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    let k = 0, tries = 0;
    while (k < n && tries++ < 2000) {
      const a = r() * Math.PI * 2, d = CFG.half + 45 + r() * 120, x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (O.skip && O.skip(x, z)) continue;
      const h = 8 + r() * 30, w = 10 + r() * 16;
      qn.setFromAxisAngle(up, Math.round(r() * 4) * Math.PI / 2 + (r() - .5) * .3); ps.set(x, h / 2, z); sc.set(w, h, 8 + r() * 14); m4.compose(ps, qn, sc); g.setMatrixAt(k++, m4);
    }
    g.count = k; MAPG.add(g);
  }
}
let CITYWIN = null;
function cityWin() { // janelas acesas (textura que acende a cor "emissive")
  if (CITYWIN) return CITYWIN;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = GFX.rng(5);
  g.fillStyle = '#000'; g.fillRect(0, 0, 64, 64);
  for (let y = 4; y < 64; y += 8) for (let x = 3; x < 64; x += 7) if (r() < .2) { g.fillStyle = r() < .5 ? '#ffd38a' : '#cfe0ff'; g.fillRect(x, y, 3, 4); }
  CITYWIN = new THREE.CanvasTexture(c); CITYWIN.encoding = THREE.sRGBEncoding; CITYWIN.wrapS = CITYWIN.wrapT = THREE.RepeatWrapping; CITYWIN.repeat.set(5, 7);
  return CITYWIN;
}
const OBS = [], RAYOBJ = [], STATIC = [], LADDERS = [], RAMPS = [], PADS = [], ZIPS = [], CRATES = [], BARRELS = [], PROPS = [], LAMPS = [];
const BOXG = new THREE.BoxGeometry(1, 1, 1);
function box(x, z, w, d, h, mat, y0 = 0, collide = true, stat = true) {
  const m = new THREE.Mesh(BOXG, mat);
  m.scale.set(w, h, d); m.position.set(x, y0 + h / 2, z); MAPG.add(m);
  let o = null;
  if (collide) { o = { x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, b: y0, t: y0 + h, snd: mat.userData.snd }; OBS.push(o); }
  if (stat) STATIC.push(m); else RAYOBJ.push(m);
  m.userData.o = o;
  return m;
}
// (o mapeamento pelo mundo em mergeStatic já repete a textura no tamanho certo)
function texBox(x, z, w, d, h, mat, rx, ry, y0 = 0) { return box(x, z, w, d, h, mat, y0); }
function tireStack(x, z, n) {
  for (let i = 0; i < n; i++) {
    const t = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.2, 8, 16), M.tire);
    t.rotation.x = Math.PI / 2; t.position.set(x, 0.2 + i * 0.4, z); MAPG.add(t); STATIC.push(t);
  }
  OBS.push({ x0: x - .62, x1: x + .62, z0: z - .62, z1: z + .62, b: 0, t: n * 0.4 });
}
function ladder(x, z, dir, top, y0 = 0) {
  const along = dir[0] === 'x' ? 'z' : 'x', sgn = dir[1] === '+' ? 1 : -1, off = .08 * sgn;
  const px = dir[0] === 'x' ? x + off : x, pz = dir[0] === 'z' ? z + off : z;
  [-.3, .3].forEach(o => { const ax = along === 'x' ? px + o : px, az = along === 'z' ? pz + o : pz; box(ax, az, .07, .07, top - y0 + .9, M.ladder, y0, false); });
  for (let y = y0 + .3; y < top; y += .36) box(px, pz, along === 'x' ? .6 : .05, along === 'z' ? .6 : .05, .05, M.ladder, y, false);
  const vx0 = dir[0] === 'x' ? Math.min(x, x + .75 * sgn) : x - .45, vx1 = dir[0] === 'x' ? Math.max(x, x + .75 * sgn) : x + .45;
  const vz0 = dir[0] === 'z' ? Math.min(z, z + .75 * sgn) : z - .45, vz1 = dir[0] === 'z' ? Math.max(z, z + .75 * sgn) : z + .45;
  LADDERS.push({ x0: vx0, x1: vx1, z0: vz0, z1: vz1, top, y0 });
}
function barrel(x, z) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, 1.15, 16), M.barrel); m.position.set(x, .575, z); m.castShadow = m.receiveShadow = true; MAPG.add(m);
  const o = { x0: x - .4, x1: x + .4, z0: z - .4, z1: z + .4, b: 0, t: 1.15, snd: 'metal', dyn: true }; OBS.push(o);
  const b = { m, o, x, z, hp: 30, alive: true, t: 0 }; m.userData = { barrel: b }; RAYOBJ.push(m); BARRELS.push(b);
  b.pr = addProp('barrel', m, o, 45, b);
}
// caixote destrutível (quebra com tiro/explosão, solta destroços e às vezes um item)
function crate(x, z, s = 1.2, y0 = 0) {
  const m = new THREE.Mesh(BOXG, M.crateB); m.scale.setScalar(s); m.position.set(x, y0 + s / 2, z); m.castShadow = m.receiveShadow = true; MAPG.add(m);
  const o = { x0: x - s / 2, x1: x + s / 2, z0: z - s / 2, z1: z + s / 2, b: y0, t: y0 + s, snd: 'wood', dyn: true }; OBS.push(o);
  const c = { m, o, x, z, y0, s, hp: 55, alive: true, t: 0 }; m.userData = { crate: c }; RAYOBJ.push(m); CRATES.push(c);
  c.pr = addProp('crate', m, o, 22 * s * s * s, c, s);
}
// objeto solto com física (o corpo no motor de física é criado mais abaixo, em PH)
function addProp(kind, m, o, mass, ref, s) {
  const pr = { kind, m, o, mass, ref, s, i: PROPID++, sp: m.position.clone(), sq: m.quaternion.clone(), in: false };
  if (o) o.pr = pr;
  PROPS.push(pr); return pr;
}
const PM = {
  cone: GFX.mat({ color: 0xe2571c, rough: .55 }), band: GFX.mat({ color: 0xe8e8e0, rough: .4 }), bucket: GFX.mat({ color: 0x8c9196, rough: .4, metal: .7 }),
  box: GFX.mat({ color: 0xa57b4b, rough: .95 }), tape: GFX.mat({ color: 0xcdb98c, rough: .6 }), jerry: GFX.mat({ color: 0x4b5b2b, rough: .55, metal: .35 }),
  drum: GFX.mat({ color: 0x2457a3, rough: .45 }), black: GFX.mat({ color: 0x1c1c1c, rough: .7 })
};
// massa (kg) e meia-altura de cada objeto solto
const PDEF = { cone: [2.5, .31], bucket: [1.6, .17], box: [3, .2], jerry: [12, .23], drum: [16, .45], pallet: [18, .07], tire: [9, .12], sack: [22, .1] };
function propMesh(kind) {
  const g = new THREE.Group(), add = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const bx = (w, h, d, mat, x, y, z) => { const m = add(BOXG, mat, x, y, z); m.scale.set(w, h, d); return m; };
  if (kind === 'cone') { add(new THREE.CylinderGeometry(.035, .19, .56, 12, 1, true), PM.cone, 0, .03); add(new THREE.CylinderGeometry(.097, .13, .12, 12, 1, true), PM.band, 0, .06); bx(.42, .04, .42, PM.cone, 0, -.29, 0); }
  else if (kind === 'bucket') add(new THREE.CylinderGeometry(.17, .14, .34, 14), PM.bucket);
  else if (kind === 'box') { bx(.56, .4, .42, PM.box, 0, 0, 0); bx(.57, .405, .08, PM.tape, 0, 0, 0); }
  else if (kind === 'jerry') { bx(.2, .46, .34, PM.jerry, 0, 0, 0); bx(.05, .05, .16, PM.jerry, 0, .25, -.04); add(new THREE.CylinderGeometry(.025, .025, .08, 8), PM.black, 0, .26, .12); }
  else if (kind === 'drum') { add(new THREE.CylinderGeometry(.3, .3, .9, 18), PM.drum); add(new THREE.CylinderGeometry(.305, .305, .04, 18, 1, true), PM.black, 0, .25); add(new THREE.CylinderGeometry(.305, .305, .04, 18, 1, true), PM.black, 0, -.25); }
  else if (kind === 'pallet') { [-.5, -.25, 0, .25, .5].forEach(x => bx(.18, .03, 1, M.plank, x, .055, 0)); [-.55, 0, .55].forEach(x => bx(.1, .11, 1, M.plank, x, -.015, 0)); }
  else if (kind === 'tire') { const t = add(new THREE.TorusGeometry(.34, .12, 8, 18), M.tire); t.rotation.x = Math.PI / 2; }
  else if (kind === 'sack') bx(.6, .2, .36, M.sand, 0, 0, 0);
  g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  return g;
}
// opt: objeto extra que não aparece na qualidade baixa (TV)
function prop(kind, x, z, y0 = 0, ry = 0, opt) {
  if (opt && Q.level === 'baixa') { PROPID++; return; }
  const d = PDEF[kind], m = propMesh(kind);
  m.position.set(x, y0 + d[1], z); m.rotation.y = ry; MAPG.add(m);
  const pr = addProp(kind, m, null, d[0], null);
  m.traverse(o => { if (o.isMesh) { o.userData = { prop: pr }; RAYOBJ.push(o); } });
}
// rampa (cunha): sobe ao longo de 'axis' de h0 (no início) até h1 (no fim)
function ramp(x0, x1, z0, z1, axis, h0, h1, mat) {
  const g = new THREE.BoxGeometry(1, 1, 1), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const vx = P.getX(i) + .5, vy = P.getY(i), vz = P.getZ(i) + .5;
    const t = axis === 'x' ? vx : vz, top = h0 + (h1 - h0) * t;
    P.setXYZ(i, x0 + vx * (x1 - x0), vy > 0 ? top : 0, z0 + vz * (z1 - z0));
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); MAPG.add(m); STATIC.push(m);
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
function tower(x, z, top, ladDir, y0 = 0) {
  const H = top - y0;
  [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]].forEach(([a, b]) => box(x + a, z + b, .3, .3, H, M.metal, y0));
  [[-1.5, 0, .12, 3], [1.5, 0, .12, 3], [0, -1.5, 3, .12], [0, 1.5, 3, .12]].forEach(([a, b, w, d]) => box(x + a, z + b, w, d, .12, M.metal, y0 + H * .45, false));
  box(x, z, 3.6, 3.6, .3, M.plank, top - .3);
  const R = 1.75, Hh = 1.05;
  const sides = { 'x+': [R, 0, .15, 3.6], 'x-': [-R, 0, .15, 3.6], 'z+': [0, R, 3.6, .15], 'z-': [0, -R, 3.6, .15] };
  Object.entries(sides).forEach(([k, [a, b, w, d]]) => {
    if (k === ladDir) {
      if (w > d) { box(x - 1.2, z + b, 1.2, d, Hh, M.plank, top); box(x + 1.2, z + b, 1.2, d, Hh, M.plank, top); }
      else { box(x + a, z - 1.2, w, 1.2, Hh, M.plank, top); box(x + a, z + 1.2, w, 1.2, Hh, M.plank, top); }
    } else box(x + a, z + b, w, d, Hh, M.plank, top);
  });
  [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]].forEach(([a, b]) => box(x + a, z + b, .12, .12, 2.4, M.metal, top, false));
  box(x, z, 4.2, 4.2, .12, M.roof, top + 2.4, false);
  const lx = ladDir === 'x+' ? x + 1.8 : ladDir === 'x-' ? x - 1.8 : x, lz = ladDir === 'z+' ? z + 1.8 : ladDir === 'z-' ? z - 1.8 : z;
  ladder(lx, lz, ladDir, top, y0);
}
// parede reta com vãos (portas/janelas)
function wallLine(x0, z0, x1, z1, h, mat, gaps = [], y0 = 0, th = .3) {
  const horiz = Math.abs(z1 - z0) < 1e-6, len = horiz ? x1 - x0 : z1 - z0;
  const seg = (a, b, ya, yb) => { if (b - a < .05 || yb - ya < .05) return; const c = (a + b) / 2, L = b - a; if (horiz) box(x0 + c, z0, L, th, yb - ya, mat, y0 + ya); else box(x0, z0 + c, th, L, yb - ya, mat, y0 + ya); };
  let pos = 0;
  gaps.slice().sort((a, b) => a.c - b.c).forEach(g => {
    const a = g.c - g.w / 2, b = g.c + g.w / 2;
    seg(pos, a, 0, h); if (g.y0 > 0) seg(a, b, 0, g.y0); if (g.y1 < h) seg(a, b, g.y1, h); pos = b;
  });
  seg(pos, len, 0, h);
}
const DOOR = len => ({ c: len / 2, w: 1.5, y0: 0, y1: 2.3 }), WIN = (len, c) => ({ c: c === undefined ? len / 2 : c, w: 1.6, y0: 1.0, y1: 2.1 });
function house(cx, cz, w, d, h, door, opt = {}) {
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
  const g = side => side === door ? [DOOR(side[0] === 'z' ? w : d)] : (opt.noWin === side ? [] : [WIN(side[0] === 'z' ? w : d)]);
  wallLine(x0, z0, x1, z0, h, M.plaster, g('z-')); wallLine(x0, z1, x1, z1, h, M.plaster, g('z+'));
  wallLine(x0, z0 + .15, x0, z1 - .15, h, M.plaster, g('x-')); wallLine(x1, z0 + .15, x1, z1 - .15, h, M.plaster, g('x+'));
  const hl = opt.hole;
  if (!hl) box(cx, cz, w + .3, d + .3, .3, M.roofC, h);
  else { // laje com abertura para a rampa
    const X0 = x0 - .15, X1 = x1 + .15, Z0 = z0 - .15, Z1 = z1 + .15;
    box((X0 + X1) / 2, (Z0 + hl.z0) / 2, X1 - X0, hl.z0 - Z0, .3, M.roofC, h);
    box((X0 + X1) / 2, (hl.z1 + Z1) / 2, X1 - X0, Z1 - hl.z1, .3, M.roofC, h);
    box((X0 + hl.x0) / 2, (hl.z0 + hl.z1) / 2, hl.x0 - X0, hl.z1 - hl.z0, .3, M.roofC, h);
    box((hl.x1 + X1) / 2, (hl.z0 + hl.z1) / 2, X1 - hl.x1, hl.z1 - hl.z0, .3, M.roofC, h);
  }
  if (opt.parapet) { const t = h + .3; wallLine(x0, z0, x1, z0, 1, M.plaster, [], t, .2); wallLine(x0, z1, x1, z1, 1, M.plaster, [], t, .2); wallLine(x0, z0, x0, z1, 1, M.plaster, opt.parapetGap === 'x-' ? [{ c: d / 2, w: 1.2, y0: 0, y1: 1 }] : [], t, .2); wallLine(x1, z0, x1, z1, 1, M.plaster, opt.parapetGap === 'x+' ? [{ c: d / 2, w: 1.2, y0: 0, y1: 1 }] : [], t, .2); }
}
function car(x, z, alongX, mi) {
  const L = 4.2, W = 1.8, m = M.car[mi % M.car.length];
  if (alongX) { box(x, z, L, W, 1.0, m, .3); box(x - .2, z, 2.2, W - .2, .75, m, 1.3); box(x - .2, z, 2.25, W - .3, .5, M.glass, 1.4, false); }
  else { box(x, z, W, L, 1.0, m, .3); box(x, z - .2, W - .2, 2.2, .75, m, 1.3); box(x, z - .2, W - .3, 2.25, .5, M.glass, 1.4, false); }
  [[-1.3, -.85], [1.3, -.85], [-1.3, .85], [1.3, .85]].forEach(([a, b]) => { const wh = new THREE.Mesh(new THREE.CylinderGeometry(.35, .35, .25, 10), M.tire); wh.rotation[alongX ? 'x' : 'z'] = Math.PI / 2; wh.position.set(x + (alongX ? a : b), .35, z + (alongX ? b : a)); MAPG.add(wh); STATIC.push(wh); });
}
function container(x, z, alongX, stack, ci) {
  const w = alongX ? 6.1 : 2.45, d = alongX ? 2.45 : 6.1;
  box(x, z, w, d, 2.6, M.cont[ci % M.cont.length]);
  if (stack) box(x, z, w, d, 2.6, M.cont[(ci + 1) % M.cont.length], 2.6);
}
function roadStrip(x, z, w, d) { const mm = M.road.clone(); ['map', 'normalMap'].forEach(k => { if (!M.road[k]) return; mm[k] = M.road[k].clone(); mm[k].needsUpdate = true; mm[k].repeat.set(1, d / 6); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mm); m.rotation.x = -Math.PI / 2; m.position.set(x, .02, z); m.receiveShadow = true; MAPG.add(m); }

/* ---------- CAMPO DE TREINO: mapa grande (84 x 84 m) em zonas ---------- */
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

  /* objetos soltos: dá para empurrar, derrubar com tiro e jogar longe com explosão */
  [[-3, -14], [3, -14], [-3, -40], [3, -40], [-3.4, 14], [3.4, 14], [-3, 40], [3, 40]].forEach(([x, z], i) => prop('cone', x, z, 0, i));
  prop('cone', 17, 2.8); prop('cone', 17, -2.8); prop('cone', -13, 21); prop('cone', -12.4, 21.6, 0, 0, 1);
  prop('pallet', -12, -21, 0, .3); prop('box', -12.2, -21.1, .14, .2); prop('box', -11.7, -20.8, .14, -.3, 1); prop('box', -12, -21, .54, .5, 1);
  prop('pallet', 13, -22, 0, -.2); prop('jerry', 12.6, -21.8, .14, .1); prop('jerry', 13.2, -22.1, .14, .4, 1); prop('jerry', 13, -21.5, .14, 0, 1);
  prop('pallet', -30, -26, 0, 1.2, 1);
  prop('drum', -33, -33); prop('drum', -32.3, -32.4, 0, 0, 1); prop('drum', 33, -32); prop('drum', 21, -10.5); prop('drum', 21.6, -11.1, 0, 0, 1);
  prop('bucket', -5, -22, 0, 0, 1); prop('bucket', -4.5, -22.6, 0, 0, 1);
  prop('sack', -4.5, 8.2, 0, .1); prop('sack', -4.5, 8.2, .2, -.1, 1); prop('tire', 8, 8); prop('tire', -8.4, -8.2, 0, 0, 1);
  prop('pallet', -25, 2, 0, .4); prop('box', -24.8, 2, .14, 0, 1);
  prop('box', -25.5, 29, 0, .3); prop('box', -25.3, 29.1, .4, .1, 1); prop('bucket', -22, 29.3, 0, 0, 1);
  prop('box', -11.5, 34.5, 0, .6); prop('jerry', -8.5, 35, 0, .2, 1);
  prop('box', 5.5, 29, 0, 0); prop('drum', 9, 29.2, 0, 0, 1);
  prop('pallet', 22, 26.5, 0, .2); prop('box', 22, 26.5, .14, 0, 1); prop('box', 27, 26, 0, .5);
  prop('tire', 1.5, 21.5);
}
// junta geometria estática por material (bem mais leve para TV)
function mergeStatic() {
  const groups = new Map();
  STATIC.forEach(m => { m.updateMatrixWorld(true); const k = m.material.uuid; if (!groups.has(k)) groups.set(k, { mat: m.material, list: [] }); groups.get(k).list.push(m); });
  const v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const { mat, list } of groups.values()) {
    let vc = 0, ic = 0;
    list.forEach(m => { const g = m.geometry; vc += g.attributes.position.count; ic += g.index ? g.index.count : g.attributes.position.count; });
    const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), uv = new Float32Array(vc * 2), idx = vc > 65535 ? new Uint32Array(ic) : new Uint16Array(ic);
    let vo = 0, io = 0;
    list.forEach(m => {
      const g = m.geometry, Pp = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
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
    if (tile) for (let i = 0; i < vc; i++) { // textura projetada pelo mundo: mesmo tamanho em qualquer caixa
      const nx = Math.abs(nor[i * 3]), ny = Math.abs(nor[i * 3 + 1]), x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
      if (ny > nx && ny > Math.abs(nor[i * 3 + 2])) { uv[i * 2] = x / tile[0]; uv[i * 2 + 1] = z / tile[0]; }
      else if (nx > Math.abs(nor[i * 3 + 2])) { uv[i * 2] = z / tile[0]; uv[i * 2 + 1] = y / tile[1]; }
      else { uv[i * 2] = x / tile[0]; uv[i * 2 + 1] = y / tile[1]; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere(); geo.computeBoundingBox();
    const mm = new THREE.Mesh(geo, mat); mm.castShadow = mm.receiveShadow = true; MAPG.add(mm); RAYOBJ.push(mm);
  }
  STATIC.length = 0;
}
let REAL = store('as-real') === '1', PROPID = 0, CAMRAY = [], SPAWNS = [], COOP_SPAWN = [], BASEPICK = 0, WATER = [], MAPID = '';

/* ---------- minimapa (fundo pré-desenhado) ---------- */
const MM_S = 4; let MM_W = 0;
const mmBase = document.createElement('canvas');
function drawMiniBase(D) {
  MM_W = (CFG.half * 2 + 2) * MM_S; mmBase.width = mmBase.height = MM_W;
  const g = mmBase.getContext('2d'), o = CFG.half + 1, k = MM_S;
  g.fillStyle = D.miniC || '#2b3024'; g.fillRect(0, 0, MM_W, MM_W);
  WATER.forEach(w => { g.fillStyle = '#2c4650'; g.fillRect((w[0] + o) * k, (w[1] + o) * k, (w[2] - w[0]) * k, (w[3] - w[1]) * k); });
  (D.roads || []).forEach(([x, z, w, d]) => { g.fillStyle = '#3a3c36'; g.fillRect((x - w / 2 + o) * k, (z - d / 2 + o) * k, w * k, d * k); });
  RAMPS.forEach(r => { g.fillStyle = '#6b5a3c'; g.fillRect((r.x0 + o) * k, (r.z0 + o) * k, (r.x1 - r.x0) * k, (r.z1 - r.z0) * k); });
  OBS.filter(o => !o.dyn).sort((a, b) => a.t - b.t).forEach(b => { const hgt = b.t; g.fillStyle = hgt > 4 ? '#c9c2a8' : hgt > 2 ? '#a49d86' : hgt > 1 ? '#7d7868' : '#5f5c50'; g.fillRect((b.x0 + o) * k, (b.z0 + o) * k, Math.max(1, (b.x1 - b.x0) * k), Math.max(1, (b.z1 - b.z0) * k)); });
  PADS.forEach(p => { g.fillStyle = '#9fe04a'; g.beginPath(); g.arc((p.x + o) * k, (p.z + o) * k, 4, 0, 7); g.fill(); });
  ZIPS.forEach(z => { g.strokeStyle = '#ffb347'; g.lineWidth = 2; g.beginPath(); g.moveTo((z.a.x + o) * k, (z.a.z + o) * k); g.lineTo((z.b.x + o) * k, (z.b.z + o) * k); g.stroke(); });
}

/* ================= modelos ================= */
const GUNMS = {}, GUNM = col => GUNMS[col] || (GUNMS[col] = GFX.mat({ color: col, rough: .38, metal: .7 })), GUNM2 = GFX.mat({ color: 0x3b3a33, rough: .75 });
function gunModel(kind, col = 0x1e1f1c) {
  const g = new THREE.Group(), m = GUNM(col), m2 = GUNM2;
  const add = (w, h, d, x, y, z, mat = m) => { const b = new THREE.Mesh(BOXG, mat); b.scale.set(w, h, d); b.position.set(x, y, z); g.add(b); return b; };
  let mz = -.85;
  const u = g.userData;
  if (kind === 'rifle') { add(.07, .1, .7, 0, 0, -.2); add(.06, .14, .22, 0, -.02, .25, m2); u.mag = add(.05, .16, .07, 0, -.12, -.05); add(.04, .04, .3, 0, .02, -.68); add(.06, .06, .12, 0, .09, -.1); add(.045, .05, .08, 0, -.08, .08, m2); u.bolt = add(.03, .025, .05, .045, .03, -.02); }
  else if (kind === 'smg') { add(.07, .11, .45, 0, 0, -.12); u.mag = add(.05, .2, .06, 0, -.14, -.12); add(.05, .12, .06, 0, -.1, .06, m2); add(.03, .03, .2, 0, .02, -.43); u.bolt = add(.025, .025, .04, .042, .03, -.05); mz = -.53; }
  else if (kind === 'pistol') { add(.056, .045, .27, 0, -.02, -.09); u.slide = add(.062, .05, .3, 0, .025, -.1); add(.055, .16, .07, 0, -.1, 0, m2); u.mag = add(.045, .1, .05, 0, -.15, 0); mz = -.27; }
  else if (kind === 'sniper') { add(.07, .09, 1.0, 0, 0, -.3); add(.07, .15, .3, 0, -.03, .3, m2); add(.035, .035, .35, 0, .01, -.95); const sc = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, .34, 8), m); sc.rotation.x = Math.PI / 2; sc.position.set(0, .1, -.12); g.add(sc); u.mag = add(.05, .07, .09, 0, -.08, -.02); u.bolt = add(.02, .02, .09, .06, .03, .08); mz = -1.12; }
  else { add(.08, .09, .85, 0, 0, -.25); add(.07, .12, .25, 0, -.03, .28, m2); u.pump = add(.06, .06, .4, 0, -.07, -.35, m2); mz = -.7; }
  ['mag', 'bolt', 'slide', 'pump'].forEach(k => { if (u[k]) u[k].userData.p0 = u[k].position.clone(); });
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, .01, mz); g.add(muzzle); u.muzzle = muzzle;
  return g;
}
// clarão do tiro: estrela em sprite, somando luz
const flashSprite = (sz, layer) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GFX.fx('flash'), color: 0xfff0c8, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); s.scale.setScalar(sz); s.layers.set(layer); s.visible = false; return s; };
// peças do corpo (servem para o boneco vivo e para o corpo caído)
const CAPG = {}, capG = (r, l) => CAPG[r + ':' + l] || (CAPG[r + ':' + l] = new THREE.CapsuleGeometry(r, l, 3, 8));
const HEADG = new THREE.SphereGeometry(.135, 12, 10), HELG = new THREE.SphereGeometry(.172, 14, 8, 0, Math.PI * 2, 0, Math.PI * .56);
const PACKM = GFX.texMat('fabric', { color: 0x4a5238, rough: .95 });
function bmesh(geo, mat, x, y, z, sx, sy, sz, parent) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); if (sx !== undefined) m.scale.set(sx, sy, sz); parent.add(m); return m; }
function legPart(M) { // raiz no quadril, joelho dobra
  const hip = new THREE.Group(), knee = new THREE.Group();
  bmesh(capG(.1, .26), M.uni, 0, -.21, 0, undefined, 0, 0, hip);
  knee.position.y = -.44; hip.add(knee);
  bmesh(capG(.085, .26), M.uni, 0, -.2, 0, undefined, 0, 0, knee);
  bmesh(BOXG, M.dark, 0, -.4, -.045, .14, .12, .28, knee); // bota
  bmesh(BOXG, M.dark, 0, -.02, -.085, .12, .1, .05, knee); // joelheira
  return { hip, knee };
}
function armPart(M) { // raiz no ombro, cotovelo dobra
  const sh = new THREE.Group(), el = new THREE.Group();
  bmesh(capG(.075, .17), M.uni, 0, -.13, 0, undefined, 0, 0, sh);
  el.position.y = -.28; sh.add(el);
  bmesh(capG(.065, .15), M.uni, 0, -.12, 0, undefined, 0, 0, el);
  bmesh(BOXG, M.dark, 0, -.27, 0, .085, .1, .1, el); // luva
  return { sh, el };
}
function torsoPart(M) { // raiz na cintura
  const t = new THREE.Group();
  bmesh(BOXG, M.uni, 0, .1, 0, .38, .24, .23, t);
  bmesh(BOXG, M.dark, 0, .02, 0, .4, .06, .25, t); // cinto
  bmesh(capG(.16, .16), M.uni, 0, .38, 0, 1.45, 1, .85, t);
  bmesh(BOXG, M.vest, 0, .4, 0, .47, .4, .31, t); // colete
  [-.13, 0, .13].forEach(x => bmesh(BOXG, M.dark, x, .3, -.175, .1, .13, .06, t)); // porta-carregadores
  bmesh(BOXG, M.pack, 0, .42, .22, .36, .42, .16, t); // mochila
  bmesh(capG(.06, .04), M.skin, 0, .6, 0, undefined, 0, 0, t);
  return t;
}
function headPart(M) { // raiz no pescoço
  const h = new THREE.Group();
  bmesh(HEADG, M.skin, 0, .12, 0, 1, 1.12, 1.05, h);
  bmesh(HELG, M.helm, 0, .15, .005, 1, 1, 1.06, h);
  bmesh(BOXG, M.dark, 0, .13, -.12, .22, .03, .04, h); // jugular do capacete
  return h;
}
// onde cada mão pega em cada arma (coordenadas da arma)
const HANDS = { rifle: [[0, -.07, .08], [0, -.06, -.3]], smg: [[0, -.09, .02], [0, -.12, -.12]], shotgun: [[0, -.07, .12], [0, -.09, -.38]], sniper: [[0, -.07, .18], [0, -.06, -.3]], pistol: [[0, -.08, 0], [-.025, -.09, .02]] };
const GUNAT = { rifle: [0, 0, -.28], smg: [0, 0, -.25], shotgun: [0, 0, -.3], sniper: [0, 0, -.34], pistol: [0, .02, -.42] };
function soldier(i) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const uni = GFX.texMat('camo', { rough: .95 }), vest = GFX.texMat('fabric', { color: COLORS[i], rough: .9 }), skin = GFX.texMat('skin', { color: 0xc69872, rough: .7 }), dark = GFX.mat({ color: 0x23261c, rough: .8 });
  const M = { uni, vest, skin, dark, pack: PACKM, helm: uni };
  const legL = legPart(M), legR = legPart(M); legL.hip.position.set(-.11, .9, 0); legR.hip.position.set(.11, .9, 0); body.add(legL.hip, legR.hip);
  const waist = new THREE.Group(); waist.position.set(0, .9, 0); body.add(waist); waist.add(torsoPart(M));
  const neck = new THREE.Group(); neck.position.set(0, .62, 0); waist.add(neck); neck.add(headPart(M));
  const chest = new THREE.Group(); chest.position.set(0, .5, 0); waist.add(chest);
  const armL = armPart(M), armR = armPart(M); armL.sh.position.set(-.27, .03, 0); armR.sh.position.set(.27, .03, 0); chest.add(armL.sh, armR.sh);
  const gp = new THREE.Group(); gp.rotation.order = 'YXZ'; gp.position.set(.15, 0, -.08); chest.add(gp);
  const guns = {}; ORDER.forEach(k => { const m = gunModel(k); m.position.set(...GUNAT[k]); m.visible = k === 'rifle'; gp.add(m); guns[k] = m; });
  const mk = new THREE.Mesh(new THREE.ConeGeometry(.16, .3, 4), new THREE.MeshBasicMaterial({ color: COLORS[i] }));
  mk.rotation.x = Math.PI; mk.position.y = 2.35; body.add(mk);
  const fl = flashSprite(.6, 1 + i); gp.add(fl);
  const inv = new THREE.MeshBasicMaterial({ visible: false });
  const hb = new THREE.Mesh(new THREE.CylinderGeometry(.4, .4, .66, 8), inv); hb.position.y = 1.17; hb.userData = { pl: i, head: false };
  const hl = new THREE.Mesh(new THREE.CylinderGeometry(.34, .3, .84, 8), inv); hl.position.y = .42; hl.userData = { pl: i, head: false, leg: true };
  const hh = new THREE.Mesh(new THREE.SphereGeometry(.24, 8, 6), inv); hh.position.y = 1.72; hh.userData = { pl: i, head: true };
  body.add(hb, hl, hh);
  g.traverse(o => { if (o.isMesh && o.material !== inv) { o.layers.set(1 + i); o.castShadow = true; } });
  g.userData = { legL: legL.hip, legR: legR.hip, kneeL: legL.knee, kneeR: legR.knee, arms: [armR, armL], waist, neck, chest, gp, guns, gun: guns.rifle, mk, flash: fl, body, mats: M };
  scene.add(g);
  return { g, hit: [hb, hl, hh] };
}
// braço que alcança um ponto (dois ossos): ombro mira no alvo e o cotovelo dobra o que falta
const _ikD = new THREE.Vector3(), _ikQ = new THREE.Quaternion(), _ikQ2 = new THREE.Quaternion(), _ikV = new THREE.Vector3(), IKDOWN = new THREE.Vector3(0, -1, 0), IKX = new THREE.Vector3(1, 0, 0);
function armIK(arm, tx, ty, tz) {
  const a = .28, b = .27, s0 = arm.sh.position;
  _ikD.set(tx - s0.x, ty - s0.y, tz - s0.z); let d = _ikD.length(); _ikD.divideScalar(d || 1);
  d = clamp(d, .08, a + b - .004);
  const al = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)), inn = Math.acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
  _ikQ.setFromUnitVectors(IKDOWN, _ikD); _ikQ2.setFromAxisAngle(IKX, -al); arm.sh.quaternion.copy(_ikQ).multiply(_ikQ2);
  arm.el.rotation.x = Math.PI - inn;
}
// ponto da arma (coordenadas da arma) no espaço do peito
function gunPt(u, k, l, out) { const at = GUNAT[k]; return out.set(l[0] + at[0], l[1] + at[1], l[2] + at[2]).applyQuaternion(u.gp.quaternion).add(u.gp.position); }

/* ================= pickups ================= */
const crossTex = tex(64, 64, (g, w, h) => { g.fillStyle = '#eee'; g.fillRect(0, 0, w, h); g.fillStyle = '#d22'; g.fillRect(24, 10, 16, 44); g.fillRect(10, 24, 44, 16); });
const ammoTex = tex(64, 64, (g, w, h) => { g.fillStyle = '#4d5a2f'; g.fillRect(0, 0, w, h); g.fillStyle = '#e3c23a'; g.fillRect(0, 26, w, 12); });
const grenMat = GFX.mat({ color: 0x4e5b2c, rough: .6, metal: .3 });
function grenModel() { const g = new THREE.Group(); const b = new THREE.Mesh(new THREE.SphereGeometry(.11, 8, 6), grenMat); b.scale.y = 1.25; g.add(b); const c = new THREE.Mesh(BOXG, M.metal); c.scale.set(.06, .07, .06); c.position.y = .14; g.add(c); return g; }
function vestModel() { const g = new THREE.Group(); const a = new THREE.Mesh(BOXG, lam({ color: 0x3a4a5a, emissive: 0x0a1420 })); a.scale.set(.55, .6, .22); g.add(a); const b = new THREE.Mesh(BOXG, lam({ color: 0x6fa8ff })); b.scale.set(.3, .1, .24); b.position.y = .12; g.add(b); return g; }
const PICK = [];
const PCOL = { hp: 0xff5555, ammo: 0xffd23a, gren: 0x9fd04a, armor: 0x6fa8ff, smg: 0x6fe0ff, shotgun: 0x6fe0ff, sniper: 0xd77bff };
function pickMesh(type) {
  if (type === 'hp') return new THREE.Mesh(new THREE.BoxGeometry(.55, .4, .55), lam({ map: crossTex, emissive: 0x331111 }));
  if (type === 'ammo') return new THREE.Mesh(new THREE.BoxGeometry(.6, .35, .4), lam({ map: ammoTex, emissive: 0x222200 }));
  if (type === 'gren') { const m = new THREE.Group(); [-.15, .15].forEach(o => { const g = grenModel(); g.position.x = o; m.add(g); }); m.scale.setScalar(1.4); return m; }
  if (type === 'armor') return vestModel();
  const m = gunModel(type, 0x2a2a2a); m.scale.setScalar(1.5); return m;
}
function addPick(type, x, z, y = 0) {
  const mesh = pickMesh(type); mesh.position.set(x, y + .7, z); mesh.traverse(o => { if (o.isMesh) o.castShadow = true; }); MAPG.add(mesh);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.5, .62, 24), new THREE.MeshBasicMaterial({ color: PCOL[type], transparent: true, opacity: .7, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.set(x, y + .03, z); MAPG.add(ring);
  PICK.push({ type, x, z, y, mesh, ring, active: true, t: 0 });
}

/* ================= jogadores ================= */
function mkPlayer(i) {
  const cam = new THREE.PerspectiveCamera(52, 2, 0.05, 200);
  cam.rotation.order = 'YXZ'; cam.layers.enable(0); cam.layers.enable(2 - i); cam.layers.enable(3 + i);
  scene.add(cam);
  const vm = {};
  ORDER.forEach(k => {
    const gm = gunModel(k); gm.scale.setScalar(.72); gm.position.set(.22, -.22, -.42); gm.traverse(o => o.layers.set(3 + i)); gm.visible = false; cam.add(gm); vm[k] = gm;
    const f = flashSprite(.34, 3 + i); f.position.copy(gm.userData.muzzle.position); gm.add(f); gm.userData.flash = f;
  });
  const hg = grenModel(); hg.traverse(o => o.layers.set(3 + i)); hg.position.set(-.25, -.3, -.45); hg.visible = false; cam.add(hg);
  const sold = soldier(i);
  sold.hit.forEach(h => RAYOBJ.push(h));
  return {
    i, cam, vm, hg, sold, pos: new THREE.Vector3(), vel: new THREE.Vector2(), vy: 0, yaw: 0, pitch: 0, rec: 0, ground: true, eyeH: CFG.eye,
    hp: 100, ar: 0, alive: true, rt: 0, inv: 0, kills: 0, deaths: 0, shots: 0, hits: 0, heads: 0, zk: 0,
    w: {}, cur: 'rifle', gren: 2, cd: 0, rl: 0, swapT: 0, throwT: 0, prevF: false, flashT: 0, bob: 0, deadT: 0, kickBack: 0, shake: 0,
    crouch: false, adsT: false, ads: 0, sprint: false, onLadder: false, slideT: 0, stun: 0, zip: null, firedT: 0, snap: null, afT: 0, afOn: false,
    inp: { mx: 0, my: 0, f: false, sp: false, ah: false }, ctr: { j: 0, r: 0, s: 0, c: 0, a: 0, g: 0 }, seen: null, lastQ: 0, pdx: 0, pdy: 0,
    opt: { af: false, aa: .6 }, rtt: 0, pingT: 0,
    spawnN: 0, local: false, remote: false, rawAim: false, cid: null, aimY: 0, aimP: 0, vpos: new THREE.Vector3(), pend: 0, pendT: 0, lockT: 0, shotsS: 0,
    conn: null, connected: false, ready: false, last: 0, active: false, hurtT: 0, dmgA: 0, hitT: 0, headHit: false, noteT: 0, note: '', noteBig: false
  };
}
const P = [mkPlayer(0), mkPlayer(1)];
const other = p => P[1 - p.i];

function resetLoadout(p) {
  p.w = { rifle: { mag: WEAP.rifle.mag, res: WEAP.rifle.res }, pistol: { mag: WEAP.pistol.mag, res: WEAP.pistol.res } };
  p.gren = 2; setWeapon(p, 'rifle');
}
function setWeapon(p, k) { p.cur = k; p.rl = 0; p.swapT = .35; ORDER.forEach(n => p.vm[n].visible = n === k); }
function spawn(p, first) {
  const o = other(p); let best;
  if (mode === 'coop') {
    best = COOP_SPAWN[p.i];
    if (!first) { let bd = -1e9; SPAWNS.forEach(s => { let d = 99; ZOMB.forEach(z => { if (z.alive) d = Math.min(d, Math.hypot(s[0] - z.pos.x, s[1] - z.pos.z)); }); if (o.alive && o.active) d -= Math.hypot(s[0] - o.pos.x, s[1] - o.pos.z) * .4; if (d > bd) { bd = d; best = s; } }); }
  } else {
    let bd = -1;
    SPAWNS.forEach(s => { const d = first ? (p.i === 0 ? -s[0] - s[1] : s[0] + s[1]) : Math.hypot(s[0] - o.pos.x, s[1] - o.pos.z) + Math.random() * 10; if (d > bd) { bd = d; best = s; } });
  }
  p.pos.set(best[0], 0, best[1]); p.vy = 0; p.vel.set(0, 0);
  p.yaw = Math.atan2(best[0], best[1]); p.pitch = 0; p.rec = 0;
  p.hp = CFG.hp; p.ar = 0; p.alive = true; p.inv = 1.5; p.deadT = 0; p.crouch = false; p.adsT = false; p.ads = 0; p.zip = null; p.slideT = 0; p.stun = 0;
  p.sold.g.visible = p.active; p.sold.g.rotation.set(0, 0, 0);
  p.spawnN++; p.vpos.copy(p.pos); p.aimY = p.yaw; p.aimP = 0; p.onLadder = false; p.ground = true; p.eyeH = CFG.eye; p.sprint = false;
  resetLoadout(p);
}

/* ================= colisão ================= */
function collide(e, r, h) {
  let gh = 0;
  for (const o of OBS) {
    if (o.off) continue;
    const cx = clamp(e.pos.x, o.x0, o.x1), cz = clamp(e.pos.z, o.z0, o.z1);
    const dx = e.pos.x - cx, dz = e.pos.z - cz, d2 = dx * dx + dz * dz;
    if (d2 >= (r + .06) * (r + .06)) continue;
    if (e.pos.y >= o.t - 0.46 && e.pos.y < o.t + 0.6) { if (d2 < (r * .7) ** 2 || e.pos.y >= o.t - 0.03) gh = Math.max(gh, o.t); continue; }
    if (d2 >= r * r) continue;
    if (e.pos.y + h <= o.b || e.pos.y >= o.t) continue;
    if (d2 > 1e-8) { const d = Math.sqrt(d2), push = r - d; e.pos.x += dx / d * push; e.pos.z += dz / d * push; if (e.vel) { const vn = (e.vel.x * dx + e.vel.y * dz) / d; if (vn < 0) { e.vel.x -= vn * dx / d; e.vel.y -= vn * dz / d; } } }
    else {
      const op = [[e.pos.x - o.x0 + r, -1, 0], [o.x1 - e.pos.x + r, 1, 0], [e.pos.z - o.z0 + r, 0, -1], [o.z1 - e.pos.z + r, 0, 1]].sort((a, b) => a[0] - b[0])[0];
      e.pos.x += op[1] * op[0]; e.pos.z += op[2] * op[0];
    }
  }
  for (const R of RAMPS) {
    const inside = e.pos.x > R.x0 - r * .5 && e.pos.x < R.x1 + r * .5 && e.pos.z > R.z0 - r * .5 && e.pos.z < R.z1 + r * .5;
    if (!inside) continue;
    const hr = rampH(R, e.pos.x, e.pos.z);
    if (e.pos.y >= hr - .55) gh = Math.max(gh, hr);
    else if (e.pos.y + h > 0) { // por baixo/lateral da rampa: empurra para fora pelo lado mais perto
      const op = [[e.pos.x - (R.x0 - r * .5), -1, 0], [(R.x1 + r * .5) - e.pos.x, 1, 0], [e.pos.z - (R.z0 - r * .5), 0, -1], [(R.z1 + r * .5) - e.pos.z, 0, 1]].sort((a, b) => a[0] - b[0])[0];
      e.pos.x += op[1] * op[0]; e.pos.z += op[2] * op[0];
    }
  }
  const L = CFG.half - r;
  e.pos.x = clamp(e.pos.x, -L, L); e.pos.z = clamp(e.pos.z, -L, L);
  return gh;
}
// altura do chão sob um ponto (para granadas e destroços)
function groundAt(x, y, z) {
  let gh = 0;
  for (const o of OBS) if (!o.off && x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && o.t <= y + .25) gh = Math.max(gh, o.t);
  for (const R of RAMPS) if (x > R.x0 && x < R.x1 && z > R.z0 && z < R.z1) { const h = rampH(R, x, z); if (h <= y + .4) gh = Math.max(gh, h); }
  return gh;
}
function ladderAt(p) {
  for (const l of LADDERS) if (p.pos.x > l.x0 - .15 && p.pos.x < l.x1 + .15 && p.pos.z > l.z0 - .15 && p.pos.z < l.z1 + .15 && p.pos.y < l.top + .2 && p.pos.y > l.y0 - .5) return l;
  return null;
}
function separatePlayers() {
  const a = P[0], b = P[1]; if (!a.alive || !b.alive || !a.active || !b.active) return;
  const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz), m = CFG.r * 2;
  if (d < m && d > 1e-4 && Math.abs(a.pos.y - b.pos.y) < 1.7) { const k = (m - d) / 2 / d; a.pos.x -= dx * k; a.pos.z -= dz * k; b.pos.x += dx * k; b.pos.z += dz * k; }
}

/* ================= efeitos ================= */
const tracers = [], sparks = [], DEB = [], PUFF = [], DECAL = [], SHELL = [];
const addBlend = { blending: THREE.AdditiveBlending, depthWrite: false, transparent: true };
for (let i = 0; i < 28; i++) {
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3));
  const l = new THREE.Line(geo, new THREE.LineBasicMaterial(Object.assign({ color: 0xffd98a, opacity: .8 }, addBlend))); l.visible = false; l.frustumCulled = false; scene.add(l); tracers.push({ l, t: 0 });
}
for (let i = 0; i < 24; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial(Object.assign({ map: GFX.fx('spark'), color: 0xffc070 }, addBlend))); s.visible = false; scene.add(s); sparks.push({ s, t: 0 }); }
// fumaça, poeira, sangue e fogo (sprites que crescem e somem)
for (let i = 0; i < Q.puffs; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GFX.fx('smoke'), transparent: true, depthWrite: false })); s.visible = false; scene.add(s); PUFF.push({ s, v: new THREE.Vector3(), t: 0, life: 1, s0: 1, s1: 1, op: 1, g: 0 }); }
// marcas de tiro nas paredes e no chão
const decalMat = new THREE.MeshBasicMaterial({ map: GFX.fx('hole'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
const decalG = new THREE.PlaneGeometry(1, 1);
for (let i = 0; i < Q.decals; i++) { const m = new THREE.Mesh(decalG, decalMat); m.visible = false; m.renderOrder = 1; scene.add(m); DECAL.push(m); }
// cápsulas que saem da arma
const shellMat = GFX.mat({ color: 0xc9a046, rough: .35, metal: .9 }), shellG = new THREE.CylinderGeometry(.008, .008, .038, 6);
for (let i = 0; i < Q.shells; i++) { const m = new THREE.Mesh(shellG, shellMat); m.visible = false; scene.add(m); SHELL.push({ m, v: new THREE.Vector3(), w: new THREE.Vector3(), t: 0, b: 0 }); }
for (let i = 0; i < (isTV ? 36 : 60); i++) { const m = new THREE.Mesh(BOXG, lam({ color: 0x8a6a3c })); m.visible = false; m.castShadow = true; scene.add(m); DEB.push({ m, p: new THREE.Vector3(), v: new THREE.Vector3(), w: new THREE.Vector3(), t: 0 }); }
let tri = 0, spi = 0, dbi = 0, pfi = 0, dci = 0, shi = 0;
function tracer(a, b) { const T = tracers[tri++ % tracers.length], p = T.l.geometry.attributes.position.array; p[0] = a.x; p[1] = a.y; p[2] = a.z; p[3] = b.x; p[4] = b.y; p[5] = b.z; T.l.geometry.attributes.position.needsUpdate = true; T.l.visible = true; T.t = .05; T.l.material.opacity = .8; emit(['tr', r2(a.x), r2(a.y), r2(a.z), r2(b.x), r2(b.y), r2(b.z)]); }
const PK = { // tamanho inicial/final, vida, subida, opacidade, gravidade, cor, soma luz
  dust: [.22, 1.0, .7, .5, .5, 0, 0xb5a78a], blood: [.16, .5, .32, .3, .85, 3.5, 0x6e0c10], zblood: [.16, .5, .32, .3, .8, 3.5, 0x3a5418],
  smoke: [1.6, 5.2, 2.8, 1.1, .72, 0, 0x4a4642], fire: [1.1, 3.4, .5, 1.6, 1, 0, 0xffa040, 1], mzl: [.1, .55, .55, .35, .22, 0, 0xc8c8c8], wood: [.2, .8, .6, .4, .55, 0, 0x8a6a40]
};
function puff(pos, kind, spread = .15) {
  if (!PUFF.length) return;
  const c = PK[kind], P_ = PUFF[pfi++ % PUFF.length], m = P_.s.material;
  P_.s.position.set(pos.x + (Math.random() - .5) * spread, pos.y + (Math.random() - .5) * spread, pos.z + (Math.random() - .5) * spread);
  P_.v.set((Math.random() - .5) * c[3] * .8, c[3] * (.6 + Math.random() * .6), (Math.random() - .5) * c[3] * .8);
  P_.s0 = c[0] * (.8 + Math.random() * .4); P_.s1 = c[1] * (.8 + Math.random() * .4); P_.life = P_.t = c[2] * (.8 + Math.random() * .4); P_.op = c[4]; P_.g = c[5];
  m.color.setHex(c[6]); m.blending = c[7] ? THREE.AdditiveBlending : THREE.NormalBlending; m.rotation = Math.random() * 6.28; m.opacity = c[4];
  P_.s.scale.setScalar(P_.s0); P_.s.visible = true;
}
const _n = new THREE.Vector3();
function decal(pt, n, size = .14) {
  if (!DECAL.length) return;
  const d = DECAL[dci++ % DECAL.length];
  d.position.copy(pt).addScaledVector(n, .01); _n.copy(pt).add(n); d.lookAt(_n); d.rotateZ(Math.random() * 6.28);
  d.scale.setScalar(size * (.8 + Math.random() * .5)); d.visible = true;
}
// impacto: brilho, poeira/sangue e marca na parede (n = normal da superfície, só em parede/chão fixos)
function spark(pt, col, n) {
  if (col === 0xb0121a) { puff(pt, 'blood', .05); puff(pt, 'blood', .1); }
  else if (col === 0x3f6b1c) { puff(pt, 'zblood', .05); puff(pt, 'zblood', .1); }
  else {
    const S = sparks[spi++ % sparks.length]; S.s.position.copy(pt); S.s.visible = true; S.t = .07; S.s.scale.setScalar(.35 + Math.random() * .2);
    puff(pt, col === 0x9a7440 ? 'wood' : 'dust', .05);
    if (n) { decal(pt, n); if (Math.random() < .5) puff(_n.copy(pt).addScaledVector(n, .1), 'dust', .1); }
  }
  emit(n ? ['sp', r2(pt.x), r2(pt.y), r2(pt.z), col || 0, r2(n.x), r2(n.y), r2(n.z)] : ['sp', r2(pt.x), r2(pt.y), r2(pt.z), col || 0]);
}
// clarão do tiro: luz rápida em volta e um fiapo de fumaça na boca da arma
const _mz = new THREE.Vector3();
function muzzleFx(p) {
  const g = p.sold.g.userData.guns[p.cur].userData.muzzle; g.getWorldPosition(_mz);
  if (flashLight) { flashLight.position.copy(_mz); flashLight.intensity = 3.2; }
  if (Math.random() < .6) puff(_mz, 'mzl', .02);
}
function ejectShell(p) {
  if (!SHELL.length) return;
  const s = SHELL[shi++ % SHELL.length], c = p.cam;
  s.m.position.set(.2, -.13, -.42).applyEuler(c.rotation).add(c.position);
  const right = _n.set(1, 0, 0).applyEuler(c.rotation);
  s.v.copy(right).multiplyScalar(1.8 + Math.random()).add(new THREE.Vector3(0, 1.6 + Math.random(), 0)); s.v.x += p.vel.x; s.v.z += p.vel.y;
  s.w.set(Math.random() * 30, Math.random() * 30, Math.random() * 30); s.t = 2.5; s.b = 0; s.m.visible = true;
}
function updFx(dt) {
  tracers.forEach(T => { if (T.t > 0) { T.t -= dt; T.l.material.opacity = Math.max(0, T.t / .05) * .8; if (T.t <= 0) T.l.visible = false; } });
  sparks.forEach(S => { if (S.t > 0) { S.t -= dt; if (S.t <= 0) S.s.visible = false; } });
  for (const p of PUFF) {
    if (p.t <= 0) continue;
    p.t -= dt; const k = 1 - p.t / p.life;
    p.v.y -= p.g * dt; p.v.multiplyScalar(1 - dt * .8); p.s.position.addScaledVector(p.v, dt);
    p.s.scale.setScalar(p.s0 + (p.s1 - p.s0) * (1 - (1 - k) * (1 - k)));
    p.s.material.opacity = p.op * Math.min(1, (1 - k) * 1.6);
    if (p.t <= 0) p.s.visible = false;
  }
  for (const s of SHELL) {
    if (s.t <= 0) continue;
    s.t -= dt; s.v.y -= 14 * dt; s.m.position.addScaledVector(s.v, dt);
    s.m.rotation.x += s.w.x * dt; s.m.rotation.y += s.w.y * dt; s.m.rotation.z += s.w.z * dt;
    const gh = groundAt(s.m.position.x, s.m.position.y, s.m.position.z) + .012;
    if (s.m.position.y < gh) { s.m.position.y = gh; if (s.v.y < -1 && s.b < 3) { s.b++; sfxNear('shell', s.m.position, .5); } s.v.y *= -.32; s.v.x *= .5; s.v.z *= .5; s.w.multiplyScalar(.4); }
    if (s.t <= 0) s.m.visible = false;
  }
  if (flashLight) flashLight.intensity = Math.max(0, flashLight.intensity - dt * 60);
}
function debris(pos, n, col, speed, size = [.25, .08, .45]) {
  emit(['db', r2(pos.x), r2(pos.y), r2(pos.z), n, col, speed, size[0], size[1], size[2]]);
  if (PH) { PH.debris(pos, n, col, speed, size); return; }
  for (let i = 0; i < n; i++) {
    const d = DEB[dbi++ % DEB.length];
    d.p.set(pos.x + (Math.random() - .5) * .6, pos.y + Math.random() * .5, pos.z + (Math.random() - .5) * .6);
    d.v.set((Math.random() - .5) * speed, Math.random() * speed * .8 + 2, (Math.random() - .5) * speed);
    d.w.set(Math.random() * 12 - 6, Math.random() * 12 - 6, Math.random() * 12 - 6);
    d.m.material.color.setHex(col); d.m.scale.set(size[0] * (.6 + Math.random() * .8), size[1] * (.6 + Math.random() * .8), size[2] * (.6 + Math.random() * .8));
    d.m.visible = true; d.t = 3 + Math.random() * 1.5; d.rest = false;
  }
}
function updDebris(dt) {
  for (const d of DEB) {
    if (d.t <= 0) continue;
    d.t -= dt;
    if (!d.rest) {
      d.v.y -= 20 * dt; d.p.addScaledVector(d.v, dt);
      const gh = groundAt(d.p.x, d.p.y, d.p.z) + .04;
      if (d.p.y < gh) { d.p.y = gh; d.v.y *= -.35; d.v.x *= .6; d.v.z *= .6; d.w.multiplyScalar(.6); if (Math.abs(d.v.y) < .6 && Math.hypot(d.v.x, d.v.z) < .3) d.rest = true; }
      d.m.rotation.x += d.w.x * dt; d.m.rotation.y += d.w.y * dt; d.m.rotation.z += d.w.z * dt;
      if (Math.abs(d.p.x) > CFG.half) d.v.x *= -.4, d.p.x = Math.sign(d.p.x) * CFG.half; if (Math.abs(d.p.z) > CFG.half) d.v.z *= -.4, d.p.z = Math.sign(d.p.z) * CFG.half;
    }
    d.m.position.copy(d.p);
    if (d.t < .6) d.m.scale.multiplyScalar(.93);
    if (d.t <= 0) d.m.visible = false;
  }
}

/* ================= física (cannon-es): objetos soltos, granadas, destroços e corpos caindo ================= */
// o host simula; o convidado online só mostra objetos soltos (vêm no estado do mundo) e simula o que é só visual
const PH = (() => {
  const C = window.CANNON; if (!C) return null;
  const L = Q.level === 'baixa' ? 0 : Q.level === 'media' ? 1 : 2;
  const CF = { step: [1 / 60, 1 / 75, 1 / 90][L], it: [7, 9, 10][L], deb: [14, 22, 32][L], rag: [2, 4, 7][L], life: [6, 9, 12][L] };
  const world = new C.World({ gravity: new C.Vec3(0, -16, 0), allowSleep: true });
  world.broadphase = new C.SAPBroadphase(world); world.broadphase.axisIndex = 0;
  world.solver.iterations = CF.it; world.quatNormalizeFast = true; world.quatNormalizeSkip = 0;
  world.defaultContactMaterial.friction = .5; world.defaultContactMaterial.restitution = .1;
  const SLEEP = C.Body.SLEEPING, DYN = C.Body.DYNAMIC, KIN = C.Body.KINEMATIC;
  const G = { ST: 1, HV: 2, LT: 4, DEB: 8, RAG: 16, CAP: 32, GR: 64 };
  const MT = {}; ['st', 'hv', 'lt', 'deb', 'rag', 'cap', 'gr'].forEach(k => MT[k] = new C.Material(k));
  const cm = (a, b, f, r, k) => world.addContactMaterial(new C.ContactMaterial(MT[a], MT[b], k ? { friction: f, restitution: r, contactEquationStiffness: k, contactEquationRelaxation: 4 } : { friction: f, restitution: r }));
  cm('st', 'hv', .55, .08); cm('st', 'lt', .5, .2); cm('hv', 'hv', .5, .05); cm('hv', 'lt', .45, .15); cm('lt', 'lt', .45, .15);
  cm('st', 'gr', .5, .38); cm('hv', 'gr', .45, .3); cm('lt', 'gr', .45, .3); cm('rag', 'gr', .6, .2);
  cm('st', 'deb', .7, .18); cm('hv', 'deb', .6, .15); cm('lt', 'deb', .6, .15);
  cm('st', 'rag', .85, 0); cm('hv', 'rag', .7, 0); cm('lt', 'rag', .6, 0); cm('rag', 'rag', .6, 0);
  cm('cap', 'hv', 0, 0, 2e5); cm('cap', 'lt', .2, .1); cm('cap', 'rag', .3, 0, 2e5); cm('cap', 'deb', .3, .1);
  const V3 = (x, y, z) => new C.Vec3(x, y, z), _v = new C.Vec3(), _r = new C.Vec3();
  const sim = () => NET.role !== 'client';
  let sndN = 0, sndT = 0;
  const sndOK = () => { const n = performance.now(); if (n - sndT > 1000) { sndT = n; sndN = 0; } return ++sndN <= 10; };

  /* ---------- mapa: caixas, rampas e chão viram corpos parados ---------- */
  const statics = [];
  function addStatic(shape, x, y, z) {
    const b = new C.Body({ mass: 0, type: C.Body.STATIC, material: MT.st, collisionFilterGroup: G.ST, collisionFilterMask: G.HV | G.LT | G.DEB | G.RAG | G.GR });
    b.addShape(shape); b.position.set(x, y, z); world.addBody(b); statics.push(b); return b;
  }
  function wedge(R) {
    const h0 = Math.max(.03, R.h0), h1 = Math.max(.03, R.h1), X = R.axis === 'x';
    const pts = [[R.x0, 0, R.z0], [R.x1, 0, R.z0], [R.x1, 0, R.z1], [R.x0, 0, R.z1], [R.x0, h0, R.z0], [R.x1, X ? h1 : h0, R.z0], [R.x1, h1, R.z1], [R.x0, X ? h0 : h1, R.z1]];
    const c = pts.reduce((a, p) => [a[0] + p[0] / 8, a[1] + p[1] / 8, a[2] + p[2] / 8], [0, 0, 0]);
    addStatic(new C.ConvexPolyhedron({ vertices: pts.map(p => V3(p[0] - c[0], p[1] - c[1], p[2] - c[2])), faces: [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [3, 2, 6, 7], [0, 3, 7, 4], [1, 5, 6, 2]] }), c[0], c[1], c[2]);
  }
  function buildStatic() {
    statics.forEach(b => world.removeBody(b)); statics.length = 0;
    const gp = addStatic(new C.Plane(), 0, 0, 0); gp.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    for (const o of OBS) { if (o.dyn) continue; addStatic(new C.Box(V3(Math.max(.02, (o.x1 - o.x0) / 2), Math.max(.02, (o.t - o.b) / 2), Math.max(.02, (o.z1 - o.z0) / 2))), (o.x0 + o.x1) / 2, (o.b + o.t) / 2, (o.z0 + o.z1) / 2); }
    RAMPS.forEach(wedge);
  }
  buildStatic();

  /* ---------- objetos soltos (barris, caixotes, cones, baldes...) ---------- */
  const PSH = { barrel: () => new C.Cylinder(.42, .42, 1.15, 12), crate: s => new C.Box(V3(s / 2, s / 2, s / 2)), cone: () => new C.Cylinder(.05, .22, .62, 8), bucket: () => new C.Cylinder(.17, .14, .34, 10), box: () => new C.Box(V3(.28, .2, .21)), jerry: () => new C.Box(V3(.1, .23, .17)), drum: () => new C.Cylinder(.3, .3, .9, 12), pallet: () => new C.Box(V3(.6, .07, .5)), tire: () => new C.Cylinder(.46, .46, .24, 12), sack: () => new C.Box(V3(.3, .1, .18)) };
  const PSND = { barrel: 'clang', bucket: 'plink', jerry: 'plastic', drum: 'plastic', cone: 'plastic' };
  let HVS = [], LIVE = [], BYID = new Map();
  function obsFrom(pr) { const b = pr.b; b.updateAABB(); const a = b.aabb, o = pr.o; o.x0 = a.lowerBound.x; o.x1 = a.upperBound.x; o.z0 = a.lowerBound.z; o.z1 = a.upperBound.z; o.b = Math.max(0, a.lowerBound.y); o.t = a.upperBound.y; }
  function place(pr) {
    const b = pr.b; b.position.set(pr.sp.x, pr.sp.y, pr.sp.z); b.quaternion.set(pr.sq.x, pr.sq.y, pr.sq.z, pr.sq.w);
    b.velocity.setZero(); b.angularVelocity.setZero(); b.interpolatedPosition.copy(b.position); b.interpolatedQuaternion.copy(b.quaternion); b.aabbNeedsUpdate = true;
    pr.m.position.copy(pr.sp); pr.m.quaternion.copy(pr.sq); pr.moved = pr.aw = pr.net = false; pr.freeT = 0;
    if (pr.o) obsFrom(pr);
    if (b.type === DYN) b.sleep();
  }
  function initProps() {
  LIVE = PROPS.slice(); HVS = PROPS.filter(pr => pr.o); BYID = new Map(PROPS.map(pr => [pr.i, pr]));
  PROPS.forEach(pr => {
    const hv = !!pr.o;
    const b = pr.b = new C.Body({ mass: pr.mass, material: hv ? MT.hv : MT.lt, collisionFilterGroup: hv ? G.HV : G.LT, collisionFilterMask: G.ST | G.HV | G.LT | G.DEB | G.RAG | G.CAP | G.GR, linearDamping: .04, angularDamping: .1, allowSleep: true, sleepSpeedLimit: .25, sleepTimeLimit: .4 });
    b.addShape(PSH[pr.kind](pr.s));
    b.addEventListener('collide', e => {
      if (!sim() || state !== 'play') return;
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal()), n = performance.now();
      if (v < 2.4 || n - (pr.sndT || 0) < 180 || !sndOK()) return;
      pr.sndT = n; sfxAt(PSND[pr.kind] || 'thud', pr.m.position, Math.min(1, v / 9) * (pr.mass > 15 ? 1 : .7));
    });
    world.addBody(b); pr.in = true; place(pr);
    if (!lastSim) { b.type = KIN; b.mass = 0; b.updateMassProperties(); }
  });
  }
  function propWant(pr) { return !pr.ref || pr.ref.alive; }
  function syncProp(pr) {
    const b = pr.b, aw = b.sleepState !== SLEEP;
    if (!aw && !pr.aw) return;
    pr.aw = aw; pr.moved = true;
    const p = b.interpolatedPosition, q = b.interpolatedQuaternion;
    pr.m.position.set(p.x, p.y, p.z); pr.m.quaternion.set(q.x, q.y, q.z, q.w);
    if (pr.o) obsFrom(pr);
    if (b.position.y < -8) place(pr); // caiu para fora do mundo
  }
  function clientProp(pr, dt) {
    if (!pr.net) return;
    const m = pr.m, k = 1 - Math.exp(-dt * 16);
    if (m.position.distanceTo(pr.tp) > 2.5) { m.position.copy(pr.tp); m.quaternion.copy(pr.tq); } else { m.position.lerp(pr.tp, k); m.quaternion.slerp(pr.tq, k); }
    const b = pr.b; b.position.set(m.position.x, m.position.y, m.position.z); b.quaternion.set(m.quaternion.x, m.quaternion.y, m.quaternion.z, m.quaternion.w); b.aabbNeedsUpdate = true;
    if (pr.o) obsFrom(pr);
    if (m.position.distanceToSquared(pr.tp) < 1e-6 && Math.abs(m.quaternion.dot(pr.tq)) > .99999) pr.net = false;
  }
  let lastSim = true;
  function setMode(S) {
    lastSim = S;
    PROPS.forEach(pr => { const b = pr.b; b.type = S ? DYN : KIN; b.mass = S ? pr.mass : 0; b.velocity.setZero(); b.angularVelocity.setZero(); b.updateMassProperties(); if (S) b.wakeUp(); });
  }
  let fullAt = 0;
  function netOut() {
    const now = performance.now(), full = now - fullAt > 1000; if (full) fullAt = now;
    const out = [];
    PROPS.forEach((pr, i) => {
      const b = pr.b, aw = pr.in && b.sleepState !== SLEEP;
      if (!full && !aw && !pr.naw) return;
      pr.naw = aw;
      const p = b.position, q = b.quaternion;
      out.push([pr.i, r2(p.x), r2(p.y), r2(p.z), r3(q.x), r3(q.y), r3(q.z), r3(q.w)]);
    });
    return out;
  }
  function netIn(list) {
    if (!Array.isArray(list)) return;
    list.forEach(a => { const pr = BYID.get(a[0]); if (!pr) return; (pr.tp || (pr.tp = new THREE.Vector3())).set(a[1], a[2], a[3]); (pr.tq || (pr.tq = new THREE.Quaternion())).set(a[4], a[5], a[6], a[7]).normalize(); pr.net = true; });
  }

  /* ---------- quem anda (jogadores e zumbis) empurra o que está solto ---------- */
  const CAPS = new Map();
  function capTick(e, on, pos, dt) {
    let c = CAPS.get(e);
    if (!c) {
      const b = new C.Body({ mass: 0, type: KIN, material: MT.cap, collisionFilterGroup: G.CAP, collisionFilterMask: G.HV | G.LT | G.RAG | G.DEB, allowSleep: false });
      b.addShape(new C.Sphere(.5), V3(0, .6, 0)); b.addShape(new C.Sphere(.42), V3(0, 1.3, 0));
      c = { b, in: false, x: 0, y: 0, z: 0 }; CAPS.set(e, c);
    }
    const b = c.b;
    if (!on) { if (c.in) { world.removeBody(b); c.in = false; } return; }
    if (!c.in) { c.x = pos.x; c.y = pos.y; c.z = pos.z; world.addBody(b); c.in = true; }
    // começa onde estava e anda até a posição nova durante o passo
    const k = 1 / Math.max(dt, .004);
    b.position.set(c.x, c.y, c.z); b.velocity.set((pos.x - c.x) * k, (pos.y - c.y) * k, (pos.z - c.z) * k);
    if (b.velocity.lengthSquared() > 900) { b.position.set(pos.x, pos.y, pos.z); b.velocity.setZero(); } // teleporte / renasceu
    c.x = pos.x; c.y = pos.y; c.z = pos.z;
    // objetos pesados parados não acordam sozinhos com quem só encosta
    for (const pr of HVS) {
      if (!pr.in) continue;
      const pb = pr.b, dx = pb.position.x - pos.x, dz = pb.position.z - pos.z, rr = pr.kind === 'crate' ? pr.s * .75 + .55 : 1;
      if (dx * dx + dz * dz < rr * rr && pb.position.y > pos.y - 1 && pb.position.y < pos.y + 2) { if (pb.sleepState === SLEEP) pb.wakeUp(); pr.pushT = .25; }
    }
  }

  /* ---------- granadas: quicam, rolam e batem nos objetos ---------- */
  function grenThrow(g, pos, vel) {
    if (!g.b) {
      g.b = new C.Body({ mass: .45, material: MT.gr, collisionFilterGroup: G.GR, collisionFilterMask: G.ST | G.HV | G.LT | G.RAG, linearDamping: .01, angularDamping: .35, allowSleep: false });
      g.b.addShape(new C.Sphere(.085));
      g.b.addEventListener('collide', e => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()), n = performance.now(); if (v > 1.5 && n - (g.sndT || 0) > 110) { g.sndT = n; sfxAt('plink', g.pos, Math.min(.8, v / 10)); } });
    }
    const b = g.b; b.position.set(pos.x, pos.y, pos.z); b.velocity.set(vel.x, vel.y, vel.z); b.quaternion.set(0, 0, 0, 1);
    b.angularVelocity.set(Math.random() * 10 - 5, Math.random() * 10 - 5, Math.random() * 10 - 5);
    b.interpolatedPosition.copy(b.position); b.interpolatedQuaternion.copy(b.quaternion);
    if (!g.in) { world.addBody(b); g.in = true; }
  }
  function grenOut(g) { if (g.in) { world.removeBody(g.b); g.in = false; } }

  /* ---------- destroços (madeira, metal, pedaços) ---------- */
  const DB = [];
  for (let i = 0; i < CF.deb && i < DEB.length; i++) {
    const sh = new C.Box(V3(.1, .1, .1));
    const b = new C.Body({ mass: 1, material: MT.deb, collisionFilterGroup: G.DEB, collisionFilterMask: G.ST | G.HV | G.LT | G.CAP, linearDamping: .05, angularDamping: .2, allowSleep: true, sleepSpeedLimit: .3, sleepTimeLimit: .3 });
    b.addShape(sh); DB.push({ b, sh, m: DEB[i].m, t: 0, on: false, sc: new THREE.Vector3() });
  }
  let dbk = 0;
  function debris(pos, n, col, speed, size) {
    for (let i = 0; i < n; i++) {
      const d = DB[dbk++ % DB.length], b = d.b;
      const sx = size[0] * (.6 + Math.random() * .8), sy = size[1] * (.6 + Math.random() * .8), sz = size[2] * (.6 + Math.random() * .8);
      d.sh.halfExtents.set(sx / 2, sy / 2, sz / 2); d.sh.updateConvexPolyhedronRepresentation(); d.sh.updateBoundingSphereRadius();
      b.mass = Math.max(.25, sx * sy * sz * 650); b.updateMassProperties(); b.updateBoundingRadius();
      b.position.set(pos.x + (Math.random() - .5) * .6, pos.y + Math.random() * .5, pos.z + (Math.random() - .5) * .6);
      b.velocity.set((Math.random() - .5) * speed, Math.random() * speed * .8 + 2, (Math.random() - .5) * speed);
      b.angularVelocity.set(Math.random() * 14 - 7, Math.random() * 14 - 7, Math.random() * 14 - 7);
      b.quaternion.setFromEuler(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      b.interpolatedPosition.copy(b.position); b.interpolatedQuaternion.copy(b.quaternion); b.aabbNeedsUpdate = true;
      if (!d.on) { world.addBody(b); d.on = true; } b.wakeUp();
      d.m.material.color.setHex(col); d.sc.set(sx, sy, sz); d.m.scale.copy(d.sc); d.m.visible = true;
      d.t = CF.life * .4 + Math.random() * 1.5;
    }
  }
  function tickDebris(dt) {
    for (const d of DB) {
      if (!d.on) continue;
      d.t -= dt;
      const p = d.b.interpolatedPosition, q = d.b.interpolatedQuaternion;
      d.m.position.set(p.x, p.y, p.z); d.m.quaternion.set(q.x, q.y, q.z, q.w);
      if (d.t < .6) d.m.scale.copy(d.sc).multiplyScalar(Math.max(.01, d.t / .6));
      if (d.t <= 0 || p.y < -5) { d.on = false; d.m.visible = false; world.removeBody(d.b); }
    }
  }

  /* ---------- tiros e explosões empurram ---------- */
  function hitBody(b, point, dir, J) {
    if (!b || b.type !== DYN) return;
    b.wakeUp(); _r.set((point.x - b.position.x) * .5, (point.y - b.position.y) * .5, (point.z - b.position.z) * .5);
    b.applyImpulse(_v.set(dir.x * J, dir.y * J, dir.z * J), _r);
  }
  function hitProp(pr, point, dir, J) { if (pr && pr.in && sim()) { pr.freeT = performance.now() + 1200; hitBody(pr.b, point, dir, J); } }
  const BL = []; // explosões recentes (para corpos que caem logo depois)
  function blastBody(b, e, kv, cap) {
    if (b.type !== DYN) return;
    const RR = e.R * 1.6, dx = b.position.x - e.x, dy = b.position.y - e.y, dz = b.position.z - e.z, d = Math.hypot(dx, dy, dz);
    if (d > RR) return;
    const k = 1 - d / RR, J = Math.min(b.mass * kv, cap) * k, l = d || 1;
    b.wakeUp(); _v.set(dx / l * J, (Math.max(0, dy / l) * .5 + .55) * J, dz / l * J);
    _r.set((Math.random() - .5) * .15, -.08, (Math.random() - .5) * .15); b.applyImpulse(_v, _r);
  }
  function blast(pos, R) {
    const e = { x: pos.x, y: pos.y, z: pos.z, R, t: performance.now() };
    BL.push(e); if (BL.length > 6) BL.shift();
    if (sim()) PROPS.forEach(pr => { if (pr.in) { pr.freeT = e.t + 2500; blastBody(pr.b, e, 9, 260); } });
    RAGS.forEach(r => { if (r.on && !r.sink) r.bodies.forEach(b => blastBody(b, e, 10, 220)); });
    DB.forEach(d => { if (d.on) blastBody(d.b, e, 8, 40); });
    GRENS.forEach(g => { if (g.in) blastBody(g.b, e, 8, 6); });
  }

  /* ---------- corpos que caem de verdade (ragdoll) ---------- */
  const RP = [ // meia-medida, centro (pés em y=0), massa
    [[.25, .31, .17], [0, 1.2, 0], 30], [[.15, .17, .15], [0, 1.67, 0], 5],
    [[.1, .45, .12], [-.11, .45, 0], 10], [[.1, .45, .12], [.11, .45, 0], 10],
    [[.075, .3, .075], [-.3, 1.13, 0], 4], [[.075, .3, .075], [.3, 1.13, 0], 4]];
  const RJ = [ // parte, pivô no tronco, pivô na parte, cone, torção
    [1, [0, .31, 0], [0, -.16, 0], .6, .5], [2, [-.11, -.3, 0], [0, .45, 0], .95, .3], [3, [.11, -.3, 0], [0, .45, 0], .95, .3],
    [4, [-.3, .23, 0], [0, .3, 0], 1.7, .6], [5, [.3, .23, 0], [0, .3, 0], 1.7, .6]];
  const RV = { // parte, medidas, posição, material
    zom: [[0, .54, .62, .3, 0, -.02, 0, 'shirt'], [1, .32, .32, .32, 0, -.02, -.04, 'skin'], [1, .06, .05, .02, -.08, .02, -.21, 'eye'], [1, .06, .05, .02, .08, .02, -.21, 'eye'],
      [2, .22, .85, .24, 0, 0, 0, 'dark'], [3, .22, .85, .24, 0, 0, 0, 'dark'], [4, .15, .6, .15, 0, -.02, 0, 'skin'], [5, .15, .6, .15, 0, -.02, 0, 'skin']]
  };
  const RAGS = [], ZR = [];
  const _yq = new THREE.Quaternion(), _a = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
  function mkRag(kind, mats) {
    const segs = RP.map(() => { const g = new THREE.Group(); g.visible = false; scene.add(g); return g; });
    const r = { kind, segs, meshes: [], bodies: [], cons: [], on: false, t: 0, sink: 0, life: 0, guns: null, gb: null, gun: null };
    if (kind === 'sol') { // mesmas peças do boneco vivo, cada uma no seu pedaço do corpo
      const t = torsoPart(mats); t.position.y = -.3; segs[0].add(t);
      const h = headPart(mats); h.position.y = -.15; segs[1].add(h);
      [2, 3].forEach(i => { const L = legPart(mats); L.hip.position.y = .45; L.knee.rotation.x = -.08; segs[i].add(L.hip); });
      [4, 5].forEach(i => { const A = armPart(mats); A.sh.position.y = .3; A.el.rotation.x = .15; segs[i].add(A.sh); });
      segs.forEach((g, si) => g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.userData = { rag: r, seg: si, mk: '' }; r.meshes.push(o); } }));
    } else RV[kind].forEach(([s, w, h, d, x, y, z, mk]) => {
      const m = new THREE.Mesh(BOXG, mats[mk]); m.scale.set(w, h, d); m.position.set(x, y, z); m.castShadow = mk !== 'eye';
      m.userData = { rag: r, seg: s, mk }; segs[s].add(m); r.meshes.push(m);
    });
    if (kind === 'sol') {
      r.guns = {}; ORDER.forEach(k => { const gm = gunModel(k); gm.visible = false; gm.traverse(o => { if (o.isMesh) o.castShadow = true; }); scene.add(gm); r.guns[k] = gm; });
      r.gb = new C.Body({ mass: 3, material: MT.deb, collisionFilterGroup: G.DEB, collisionFilterMask: G.ST | G.HV | G.LT | G.CAP, linearDamping: .05, angularDamping: .3, allowSleep: true });
      r.gb.addShape(new C.Box(V3(.04, .07, .4)));
      r.gb.addEventListener('collide', e => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v > 2) sfxNear('plink', r.gun ? r.gun.position : r.segs[0].position, Math.min(.7, v / 10)); });
    }
    RAGS.push(r); return r;
  }
  function ragStop(r) {
    if (!r.on) return;
    r.on = false; r.sink = 0;
    r.bodies.forEach(b => { if (b.world) world.removeBody(b); }); r.cons.forEach(c => world.removeConstraint(c)); r.bodies = []; r.cons = [];
    r.segs.forEach(g => { g.visible = false; });
    r.meshes.forEach(m => { const i = RAYOBJ.indexOf(m); if (i >= 0) RAYOBJ.splice(i, 1); });
    if (r.gun) { r.gun.visible = false; r.gun = null; if (r.gb.world) world.removeBody(r.gb); }
  }
  function ragStart(r, pos, yaw, vel, s, kick, life, gunKind) {
    ragStop(r);
    r.on = true; r.t = 0; r.sink = 0; r.life = life;
    _yq.setFromAxisAngle(UPV, yaw);
    r.bodies = RP.map(([he, c, m], i) => {
      const b = new C.Body({ mass: m * s * s * s, material: MT.rag, collisionFilterGroup: G.RAG, collisionFilterMask: G.ST | G.HV | G.LT | G.RAG | G.CAP | G.GR, linearDamping: .08, angularDamping: .3, allowSleep: true, sleepSpeedLimit: .35, sleepTimeLimit: .6 });
      b.addShape(new C.Box(V3(he[0] * s, he[1] * s, he[2] * s)));
      _a.set(c[0] * s, c[1] * s, c[2] * s).applyQuaternion(_yq).add(pos);
      b.position.set(_a.x, _a.y, _a.z); b.quaternion.set(_yq.x, _yq.y, _yq.z, _yq.w); b.velocity.set(vel.x, vel.y, vel.z);
      b.interpolatedPosition.copy(b.position); b.interpolatedQuaternion.copy(b.quaternion);
      if (i < 2) b.addEventListener('collide', e => { const v = Math.abs(e.contact.getImpactVelocityAlongNormal()); if (v > 3 && r.on && r.t < 4) sfxNear('flesh', r.segs[0].position, Math.min(1, v / 9)); });
      world.addBody(b); return b;
    });
    r.cons = RJ.map(([j, pa, pb, ang, tw]) => { const c = new C.ConeTwistConstraint(r.bodies[0], r.bodies[j], { pivotA: V3(pa[0] * s, pa[1] * s, pa[2] * s), pivotB: V3(pb[0] * s, pb[1] * s, pb[2] * s), axisA: V3(0, 1, 0), axisB: V3(0, 1, 0), angle: ang, twistAngle: tw }); world.addConstraint(c); return c; });
    // empurrão do golpe: tronco e cabeça vão primeiro, as pernas ficam (o corpo tomba)
    const t = r.bodies[0], h = r.bodies[1];
    t.applyImpulse(_v.set(kick.x * t.mass, kick.y * t.mass, kick.z * t.mass), _r.set(0, .25 * s, 0));
    h.applyImpulse(_v.set(kick.x * h.mass * 1.3, 0, kick.z * h.mass * 1.3), _r.set(0, 0, 0));
    const now = performance.now(); BL.forEach(e => { if (now - e.t < 300) r.bodies.forEach(b => blastBody(b, e, 10, 220)); });
    r.segs.forEach(g => { g.visible = true; g.scale.setScalar(s); });
    r.meshes.forEach(m => RAYOBJ.push(m));
    if (r.guns && gunKind && r.guns[gunKind]) {
      r.gun = r.guns[gunKind]; r.gun.visible = true;
      const b = r.gb; _a.set(.12, 1.22, -.45).applyQuaternion(_yq).add(pos);
      b.position.set(_a.x, _a.y, _a.z); b.quaternion.set(_yq.x, _yq.y, _yq.z, _yq.w);
      b.velocity.set(vel.x + kick.x * .5 + (Math.random() - .5), vel.y + 1.5, vel.z + kick.z * .5 + (Math.random() - .5));
      b.angularVelocity.set(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3);
      b.interpolatedPosition.copy(b.position); b.interpolatedQuaternion.copy(b.quaternion);
      if (!b.world) world.addBody(b); b.wakeUp();
    }
    syncRag(r);
  }
  function syncRag(r) {
    r.bodies.forEach((b, i) => { const p = b.interpolatedPosition, q = b.interpolatedQuaternion; r.segs[i].position.set(p.x, p.y - r.sink, p.z); r.segs[i].quaternion.set(q.x, q.y, q.z, q.w); });
    if (r.gun) { const p = r.gb.interpolatedPosition, q = r.gb.interpolatedQuaternion; r.gun.position.set(p.x, p.y - r.sink, p.z); r.gun.quaternion.set(q.x, q.y, q.z, q.w); }
  }
  function tickRag(r, dt) {
    if (!r.on) return;
    r.t += dt;
    if (r.t > r.life) { // afunda no chão e some
      if (!r.sink) { r.bodies.forEach(b => world.removeBody(b)); r.cons.forEach(c => world.removeConstraint(c)); r.cons = []; if (r.gun && r.gb.world) world.removeBody(r.gb); r.meshes.forEach(m => { const i = RAYOBJ.indexOf(m); if (i >= 0) RAYOBJ.splice(i, 1); }); }
      r.sink += dt * .5;
      if (r.sink > .9) { r.sink = 0; r.bodies = []; ragStop(r); return; }
    }
    syncRag(r);
  }
  function hitRag(r, seg, point, dir, J) { if (r && r.on && !r.sink && r.bodies[seg]) hitBody(r.bodies[seg], point, dir, J); }
  // direção do golpe que matou (para o corpo cair para o lado certo)
  function hitDir(p, out) {
    if (p.hurtT > 0 && p.dmgA !== undefined) { const s = Math.sin(p.yaw), c = Math.cos(p.yaw), ca = Math.cos(p.dmgA), sa = Math.sin(p.dmgA); out.set(-(-s * ca + c * sa), 0, -(-c * ca - s * sa)); }
    else out.set(Math.sin(p.yaw), 0, Math.cos(p.yaw));
    return out;
  }
  const _k = new THREE.Vector3(), _vel = new THREE.Vector3();
  function startPlayer(p) {
    const r = p.rag || (p.rag = mkRag('sol', p.sold.g.userData.mats));
    hitDir(p, _k).multiplyScalar(3.2); _k.y = .6;
    _vel.set(p.vel.x, p.remote || NET.role === 'client' && p.i !== NET.me ? 0 : Math.max(-6, p.vy || 0), p.vel.y);
    ragStart(r, p.pos, p.yaw, _vel, 1, _k, 14, p.cur);
  }
  function startZombie(z) {
    let r = ZR.find(x => !x.on);
    if (!r) { if (ZR.length < CF.rag) { r = mkRag('zom', { shirt: z.shirt, skin: zSkin, dark: zDark, eye: zEye }); ZR.push(r); } else r = ZR.reduce((a, b) => a.t > b.t ? a : b); }
    r.meshes.forEach(m => { if (m.userData.mk === 'shirt') m.material = z.shirt; });
    _k.set(Math.sin(z.yaw) * 1.6 + z.kv.x * .6, .4, Math.cos(z.yaw) * 1.6 + z.kv.y * .6);
    _vel.set(z.kv.x * .5, Math.max(-6, z.vy || 0), z.kv.y * .5);
    ragStart(r, z.pos, z.yaw, _vel, z.scale, _k, CF.life, null);
    r.owner = z; z.rag = r;
  }

  /* ---------- passo da física (todo quadro, em todos os aparelhos) ---------- */
  function step(dt) {
    const S = sim(); if (S !== lastSim) setMode(S);
    // corpos: quem acabou de morrer cai de verdade
    P.forEach(p => {
      if (!p.active) { if (p.rag && p.rag.on) ragStop(p.rag); p.ragDone = false; return; }
      if (!p.alive) { if (!p.ragDone && state !== 'lobby') { p.ragDone = true; startPlayer(p); } if (p.rag && p.rag.on) p.sold.g.visible = false; }
      else p.ragDone = false;
    });
    ZOMB.forEach(z => {
      if (z.dying > 0) { if (!z.ragDone) { z.ragDone = true; startZombie(z); } if (z.rag && z.rag.on && z.rag.owner === z) z.g.visible = false; }
      else if (z.alive) z.ragDone = false;
    });
    for (const pr of PROPS) { const w = propWant(pr); if (w !== pr.in) { if (w) world.addBody(pr.b); else world.removeBody(pr.b); pr.in = w; } }
    if (state === 'paused') return;
    P.forEach(p => capTick(p, p.active && p.alive && state !== 'lobby', p.pos, dt));
    ZOMB.forEach(z => capTick(z, z.alive, z.pos, dt));
    world.step(CF.step, Math.min(dt, .1), 5);
    const now = performance.now();
    if (S) {
      for (const pr of HVS) { // empurrar algo pesado é devagar (tiro e explosão não)
        if (!pr.in || pr.pushT <= 0) continue;
        pr.pushT -= dt;
        if (now < pr.freeT) continue;
        const v = pr.b.velocity, hs = Math.hypot(v.x, v.z), mx = pr.kind === 'barrel' ? 1.1 : 1.6;
        if (hs > mx) { v.x *= mx / hs; v.z *= mx / hs; }
      }
      for (const pr of PROPS) if (pr.in) syncProp(pr);
    } else for (const pr of PROPS) clientProp(pr, dt);
    tickDebris(dt);
    RAGS.forEach(r => tickRag(r, dt));
  }
  function reset() {
    PROPS.forEach(pr => { if (!pr.b) return; if (!pr.in) { world.addBody(pr.b); pr.in = true; } place(pr); });
    RAGS.forEach(ragStop);
    DB.forEach(d => { if (d.on) { d.on = false; d.m.visible = false; world.removeBody(d.b); } });
    GRENS.forEach(grenOut);
  }
  // trocou de mapa: tira tudo do mapa antigo e monta o novo
  function rebuild() {
    reset();
    LIVE.forEach(pr => { if (pr.b && pr.b.world) world.removeBody(pr.b); pr.in = false; });
    buildStatic(); initProps();
  }
  return { byId: i => BYID.get(i), world, step, reset, rebuild, place, debris, blast, hitProp, hitRag, grenThrow, grenOut, netOut, netIn, buildStatic, sim };
})();

/* ================= granadas, explosões, caixotes ================= */
const GRENS = [];
for (let i = 0; i < 8; i++) { const m = grenModel(); m.visible = false; scene.add(m); GRENS.push({ m, pos: new THREE.Vector3(), vel: new THREE.Vector3(), t: 0, on: false, owner: null }); }
function throwGrenade(p) {
  if (p.gren <= 0) { note(p, 'SEM GRANADAS'); sfxP(p, 'empty'); return; }
  const g = GRENS.find(x => !x.on); if (!g) return;
  p.gren--; p.throwT = .5; sfxP(p, 'pin');
  eye(p, g.pos); tmpD.set(0, 0, -1).applyEuler(p.cam.rotation);
  g.pos.addScaledVector(tmpD, .5);
  g.vel.copy(tmpD).multiplyScalar(PH ? 13.6 : 15); g.vel.y += PH ? 3.6 : 4; g.vel.x += p.vel.x * .6; g.vel.z += p.vel.y * .6;
  g.t = 2.3; g.on = true; g.owner = p; g.m.visible = true;
  if (PH) PH.grenThrow(g, g.pos, g.vel);
}
function updGrenades(dt) {
  for (const g of GRENS) {
    if (!g.on) continue;
    g.t -= dt;
    if (PH) { // granada no motor de física: quica, rola, bate em objetos e corpos
      const b = g.b; g.pos.set(b.interpolatedPosition.x, b.interpolatedPosition.y, b.interpolatedPosition.z); g.m.position.copy(g.pos);
      g.m.quaternion.set(b.interpolatedQuaternion.x, b.interpolatedQuaternion.y, b.interpolatedQuaternion.z, b.interpolatedQuaternion.w);
      if (g.t <= 0 || g.pos.y < -5) { g.on = false; g.m.visible = false; PH.grenOut(g); explode(g.pos.clone(), g.owner, 6.5, 130, 'GRANADA'); }
      continue;
    }
    g.vel.y -= 20 * dt;
    for (let s = 0; s < 3; s++) {
      g.pos.addScaledVector(g.vel, dt / 3);
      const gh = groundAt(g.pos.x, g.pos.y, g.pos.z) + .12;
      if (g.pos.y < gh) { g.pos.y = gh; if (g.vel.y < 0) g.vel.y *= -.35; g.vel.x *= .82; g.vel.z *= .82; }
      for (const o of OBS) {
        if (o.off) continue;
        const r = .12;
        if (g.pos.x > o.x0 - r && g.pos.x < o.x1 + r && g.pos.z > o.z0 - r && g.pos.z < o.z1 + r && g.pos.y > o.b - r && g.pos.y < o.t + r) {
          const pen = [[g.pos.x - (o.x0 - r), 'x', -1], [(o.x1 + r) - g.pos.x, 'x', 1], [g.pos.z - (o.z0 - r), 'z', -1], [(o.z1 + r) - g.pos.z, 'z', 1], [g.pos.y - (o.b - r), 'y', -1], [(o.t + r) - g.pos.y, 'y', 1]].sort((a, b) => a[0] - b[0])[0];
          g.pos[pen[1]] += pen[0] * pen[2]; g.vel[pen[1]] *= -.4;
          if (pen[1] === 'y' && pen[2] > 0) { g.vel.x *= .82; g.vel.z *= .82; }
        }
      }
      const L = CFG.half - .15; if (Math.abs(g.pos.x) > L) { g.pos.x = Math.sign(g.pos.x) * L; g.vel.x *= -.4; } if (Math.abs(g.pos.z) > L) { g.pos.z = Math.sign(g.pos.z) * L; g.vel.z *= -.4; }
    }
    g.m.position.copy(g.pos); g.m.rotation.x += dt * 8; g.m.rotation.z += dt * 5;
    if (g.t <= 0) { g.on = false; g.m.visible = false; explode(g.pos.clone(), g.owner, 6.5, 130, 'GRANADA'); }
  }
}
// clarão + fumaça + tremor de câmera (só visual)
function boomFx(pos, R) {
  for (let i = 0; i < 3; i++) puff(pos, 'fire', R * .25);
  for (let i = 0; i < (isTV ? 5 : 9); i++) puff(_n.set(pos.x, pos.y + .4, pos.z), 'smoke', R * .35);
  const gh = groundAt(pos.x, pos.y + .5, pos.z); if (pos.y - gh < 1.2) decal(_n.set(pos.x, gh + .02, pos.z), new THREE.Vector3(0, 1, 0), R * .55); // mancha queimada
  boomLight.position.copy(pos).y += 1; boomLight.intensity = 5;
  if (PH) PH.blast(pos, R);
  emit(['bm', r2(pos.x), r2(pos.y), r2(pos.z), R]);
}
function shakeFrom(p, pos) { const d = Math.hypot(p.pos.x - pos.x, p.pos.y + 1 - pos.y, p.pos.z - pos.z); p.shake = Math.max(p.shake, Math.max(0, 1 - d / 20) * .6); }
// empurrão: no convidado online quem move o boneco é o aparelho dele, então o empurrão vai para lá
function impulse(p, dvx, dvz, vy, stun) {
  p.vel.x += dvx; p.vel.y += dvz;
  if (vy !== undefined) { p.vy = Math.max(p.vy, vy); p.ground = false; }
  if (stun !== undefined) p.stun = stun;
  if (p.remote) emit(['kb', r2(dvx), r2(dvz), vy === undefined ? null : r2(vy), stun === undefined ? null : r2(stun)]);
}
function explode(pos, owner, R, dmg, what) {
  boomFx(pos, R);
  sfxAt('boom', pos); debris(pos, 8, 0x4a3f30, 9, [.18, .18, .18]);
  for (const p of P) {
    if (!p.active) continue;
    const dx = p.pos.x - pos.x, dy = p.pos.y + 1 - pos.y, dz = p.pos.z - pos.z, d = Math.hypot(dx, dy, dz);
    shakeFrom(p, pos);
    if (d < 18) vib(p, Math.round(220 * (1 - d / 18)) + 40);
    if (!p.alive || d >= R * 1.3) continue;
    const k = 1 - d / (R * 1.3), hd = Math.hypot(dx, dz) || 1; // empurrão físico
    impulse(p, dx / hd * 13 * k, dz / hd * 13 * k, 7 * k, .35 * k + .1);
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
  for (const b of BARRELS) { if (!b.alive) continue; const d = b.m.position.distanceTo(pos); if (d < R * .8 && d > .05) { b.hp = 0; setTimeout(() => blowBarrel(b, owner), 140); } }
  for (const c of CRATES) { if (!c.alive) continue; const d = c.m.position.distanceTo(pos); if (d < R) breakCrate(c, owner); }
}
function blowBarrel(b, owner) {
  if (!b.alive) return;
  b.alive = false; b.m.visible = false; b.o.off = true; b.t = 30;
  const bp = b.m.position.clone();
  debris(bp, 6, 0x8a2016, 10, [.3, .05, .3]);
  explode(bp.setY(bp.y + .1), owner, 6, 120, 'BARRIL');
}
function breakCrate(c, by) {
  if (!c.alive) return;
  c.alive = false; c.m.visible = false; c.o.off = true; c.t = 45;
  sfxAt('crate', c.m.position);
  debris(c.m.position, 9, 0x9a7440, 7);
  if (Math.random() < .4) { const r = Math.random(); dropPick(c.m.position.x, c.m.position.z, r < .3 ? 'ammo' : r < .55 ? 'hp' : r < .8 ? 'gren' : 'armor', Math.max(0, c.m.position.y - c.s / 2)); }
}

/* ================= zumbis ================= */
const ZOMB = [];
const zSkin = GFX.texMat('zskin', { rough: .85 }), zDark = GFX.texMat('fabric', { color: 0x2d2a24, rough: .95 }), zEye = new THREE.MeshBasicMaterial({ color: 0xff3a1a });
const zShirts = [0x6a5440, 0x46556a, 0x7a3a34, 0x66665e, 0x50603a].map(c => GFX.texMat('fabric', { color: c, rough: .95 }));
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
  armL.rotation.x = armR.rotation.x = 1.45;
  const inv = new THREE.MeshBasicMaterial({ visible: false });
  const z = { g, legL, legR, armL, armR, pos: new THREE.Vector3(0, -50, 0), kv: new THREE.Vector2(), vy: 0, alive: false, dying: 0, hp: 0, speed: 2, dmg: 10, atk: 0, yaw: 0, stuck: 0, side: 1, stuckT: 0, climb: false, scale: 1, type: 'n', bob: Math.random() * 6, groanT: Math.random() * 6 };
  const hb = new THREE.Mesh(new THREE.CylinderGeometry(.42, .42, .66, 8), inv); hb.position.y = 1.15; hb.userData = { z, head: false };
  const hl = new THREE.Mesh(new THREE.CylinderGeometry(.34, .3, .82, 8), inv); hl.position.y = .41; hl.userData = { z, head: false, leg: true };
  const hh = new THREE.Mesh(new THREE.SphereGeometry(.26, 8, 6), inv); hh.position.y = 1.66; hh.userData = { z, head: true };
  g.add(hb, hl, hh); RAYOBJ.push(hb, hl, hh);
  g.traverse(o => { if (o.isMesh && o.material !== inv && o.material !== zEye) o.castShadow = true; });
  g.position.copy(z.pos); g.visible = false; scene.add(g);
  z.shirt = shirt; ZOMB.push(z);
}
let wave = 0, toSpawn = 0, spawnT = 0, interT = 0;
function zAlive() { let n = 0; ZOMB.forEach(z => { if (z.alive) n++; }); return n; }
function startWave(n) {
  wave = n; toSpawn = 5 + n * 3 + (P[0].active && P[1].active ? n * 2 : 0); spawnT = 1;
  P.forEach(p => { if (p.active) { note(p, 'ONDA ' + n, true); if (!p.alive) spawn(p, false); } });
  sfxG('wave');
}
function freeSpot(x, z, r = .6) { for (const o of OBS) if (!o.off && x > o.x0 - r && x < o.x1 + r && z > o.z0 - r && z < o.z1 + r) return false; for (const R of RAMPS) if (x > R.x0 && x < R.x1 && z > R.z0 && z < R.z1) return false; return Math.abs(x) < CFG.half - 1 && Math.abs(z) < CFG.half - 1; }
function spawnZombie() {
  const z = ZOMB.find(x => !x.alive && x.dying <= 0); if (!z) return false;
  const act = P.filter(p => p.active && p.alive); if (!act.length) return false;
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
  z.pos.set(px, 0, pz); z.vy = 0; z.kv.set(0, 0); z.alive = true; z.dying = 0; z.atk = 0; z.stuck = 0; z.stuckT = 0; z.climb = false;
  z.g.scale.setScalar(z.scale); z.g.rotation.set(0, 0, 0); z.g.visible = true; z.g.position.copy(z.pos);
  return true;
}
function hurtZombie(z, d, by, head, at, push) {
  z.hp -= d;
  if (push && at && by) { const dx = z.pos.x - by.pos.x, dz = z.pos.z - by.pos.z, l = Math.hypot(dx, dz) || 1; z.kv.x += dx / l * push / z.scale; z.kv.y += dz / l * push / z.scale; }
  if (by && P.includes(by) && !SHOT_PRED) dmgNum(by, d, head);
  if (z.hp <= 0 && z.alive) {
    z.alive = false; z.dying = 1.6;
    if (by) { by.zk++; by.kills++; if (head) note(by, 'TIRO NA CABEÇA'); vib(by, [20, 30, 40]); }
    sfxAt('zdie', z.pos, .7);
    if (Math.random() < .12) dropPick(z.pos.x, z.pos.z, null, z.pos.y);
  }
}
const DROPS = [];
function dropPick(x, z, type, y = 0) {
  type = type || (Math.random() < .5 ? 'hp' : Math.random() < .6 ? 'ammo' : 'gren');
  let k = DROPS.find(d => d.dead && d.type === type);
  if (k) { k.x = x; k.z = z; k.y = y; k.mesh.position.set(x, y + .7, z); k.ring.position.set(x, y + .03, z); k.dead = false; k.active = true; k.mesh.visible = k.ring.visible = true; }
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
    let tg = null, bd = 1e9;
    P.forEach(p => { if (!p.active || !p.alive) return; const d = Math.hypot(p.pos.x - z.pos.x, p.pos.z - z.pos.z); if (d < bd) { bd = d; tg = p; } });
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
    if (close && z.atk <= 0 && tg.alive) { z.atk = z.type === 'b' ? 1.4 : 1.0; damage(tg, z.dmg, null, 'ZUMBI', z.pos); const l = Math.hypot(tg.pos.x - z.pos.x, tg.pos.z - z.pos.z) || 1, kf = z.type === 'b' ? 9 : 3; impulse(tg, (tg.pos.x - z.pos.x) / l * kf, (tg.pos.z - z.pos.z) / l * kf); }
    const sw = z.climb ? 0 : Math.sin(z.bob) * .5;
    z.legL.rotation.x = sw; z.legR.rotation.x = -sw;
    const at = z.atk > .7 ? Math.sin((1 - z.atk) * 12) * .6 : 0;
    z.armL.rotation.x = z.climb ? 2.6 + Math.sin(z.bob * 2) * .4 : 1.45 + sw * .2 + at; z.armR.rotation.x = z.climb ? 2.6 - Math.sin(z.bob * 2) * .4 : 1.45 - sw * .2 + at;
    z.g.position.set(z.pos.x, z.pos.y + Math.abs(Math.sin(z.bob)) * .05, z.pos.z); z.g.rotation.y = z.yaw;
    z.groanT -= dt; if (z.groanT <= 0) { z.groanT = 4 + Math.random() * 6; if (bd < 14) sfxAt('groan', z.pos, .5); }
  }
}
function updWaves(dt) {
  if (interT > 0) { interT -= dt; if (interT <= 0) startWave(wave + 1); return; }
  spawnT -= dt;
  if (toSpawn > 0 && spawnT <= 0 && zAlive() < MAXZ) { if (spawnZombie()) toSpawn--; spawnT = Math.max(.35, 1.5 - wave * .1); }
  if (toSpawn <= 0 && zAlive() === 0 && !ZOMB.some(z => z.dying > 0)) {
    interT = 8;
    P.forEach(p => { if (!p.active) return; note(p, `ONDA ${wave} CONCLUÍDA`, true); if (p.alive) { p.gren = Math.min(4, p.gren + 1); p.hp = Math.min(CFG.hp, p.hp + 30); } });
    sfxG('pick');
  }
}

/* ================= HUD ================= */
const HUD = P.map(p => {
  const h = $('h' + p.i);
  h.innerHTML = `<div class="vign"></div><div class="scope"></div><div class="tag">P${p.i + 1}<small class="net"></small></div><canvas class="mini" width="170" height="170"></canvas><div class="cross"><i></i></div><div class="hit"></div><div class="dmg"></div><div class="nums"></div><div class="note"></div><div class="hint"></div>
  <div class="stat hpw"><div><div class="pose"></div><div class="arbar"><b></b></div><div class="hpbar"><b></b></div><span class="hpn">100</span></div></div>
  <div class="stat amw"><span class="gren">💣 2</span><span class="wname">FUZIL</span><span class="ammo">30 <small>/ 120</small></span></div>
  <div class="msg"></div><div class="disc"><div class="qr"></div><div><h3>P${p.i + 1} DESCONECTADO</h3><p>Leia o QR com o celular para voltar.<br>A partida está pausada.</p></div></div>`;
  const q = s => h.querySelector(s);
  const mini = q('.mini');
  return { h, hp: q('.hpbar'), hpb: q('.hpbar b'), ar: q('.arbar'), arb: q('.arbar b'), hpn: q('.hpn'), wn: q('.wname'), am: q('.ammo'), gr: q('.gren'), pose: q('.pose'), hit: q('.hit'), dmg: q('.dmg'), nums: q('.nums'), vign: q('.vign'), msg: q('.msg'), note: q('.note'), hint: q('.hint'), net: q('.net'), disc: q('.disc'), dq: q('.disc .qr'), cross: q('.cross'), scope: q('.scope'), mini, mg: mini.getContext('2d'), cache: {} };
});
function setTxt(H, k, el, v, html) { if (H.cache[k] === v) return; H.cache[k] = v; if (html) el.innerHTML = v; else el.textContent = v; }
function note(p, txt, big) { p.note = txt; p.noteT = big ? 2.6 : 1.6; p.noteBig = !!big; if (NET.role === 'host' && p.i !== NET.me) emit(['nt', txt, !!big]); }
function feed(html) { emit(['fd', html]); const d = document.createElement('div'); d.innerHTML = html; $('feed').prepend(d); setTimeout(() => d.remove(), 4100); while ($('feed').children.length > 4) $('feed').lastChild.remove(); }
function dmgNum(p, d, head) {
  if (REAL) return; // realista: sem números de dano
  if (NET.role === 'host' && p.i !== NET.me) { emit(['dn', Math.round(d), !!head]); return; }
  const H = HUD[p.i]; if (H.nums.childElementCount > 5) H.nums.firstChild.remove();
  const e = document.createElement('b'); e.textContent = Math.round(d); if (head) e.className = 'hd';
  e.style.left = (Math.random() * 40 - 20) + 'px'; H.nums.appendChild(e); setTimeout(() => e.remove(), 650);
}
function drawMini(p) {
  const H = HUD[p.i], g = H.mg, S = 170, c = S / 2, sc = 2.2, o = CFG.half + 1;
  g.save(); g.clearRect(0, 0, S, S);
  g.beginPath(); g.arc(c, c, c - 2, 0, 7); g.clip();
  g.fillStyle = '#1c2018'; g.fillRect(0, 0, S, S);
  g.translate(c, c); g.rotate(p.yaw); g.scale(sc / MM_S, sc / MM_S);
  g.drawImage(mmBase, -(p.pos.x + o) * MM_S, -(p.pos.z + o) * MM_S);
  g.setTransform(1, 0, 0, 1, 0, 0);
  const dot = (x, z, col, r) => { const dx = (x - p.pos.x) * sc, dz = (z - p.pos.z) * sc, cs = Math.cos(p.yaw), sn = Math.sin(p.yaw); const rx = dx * cs - dz * sn, rz = dx * sn + dz * cs; g.fillStyle = col; g.beginPath(); g.arc(c + rx, c + rz, r, 0, 7); g.fill(); };
  PICK.forEach(k => { if (k.active && k.type !== 'hp' && k.type !== 'ammo') dot(k.x, k.z, '#' + PCOL[k.type].toString(16).padStart(6, '0'), 2.2); });
  if (mode === 'coop') { ZOMB.forEach(z => { if (z.alive) dot(z.pos.x, z.pos.z, z.type === 'b' ? '#ff9f1a' : '#ff3b30', z.type === 'b' ? 4.5 : 3); }); const o2 = other(p); if (o2.active && o2.alive) dot(o2.pos.x, o2.pos.z, '#' + COLORS[o2.i].toString(16).padStart(6, '0'), 4); }
  else { const o2 = other(p); if (o2.alive && o2.firedT > 0) dot(o2.pos.x, o2.pos.z, '#ff3b30', 4.5); }
  g.fillStyle = '#' + COLORS[p.i].toString(16).padStart(6, '0'); g.beginPath(); g.moveTo(c, c - 8); g.lineTo(c + 6, c + 6); g.lineTo(c, c + 3); g.lineTo(c - 6, c + 6); g.closePath(); g.fill();
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2; g.beginPath(); g.arc(c, c, c - 2, 0, 7); g.stroke();
}

/* ================= rede ================= */
let peer = null, room = '';
const baseURL = location.href.replace(/[#?].*$/, '').replace(/index\.html$/, '');
const ctrlURL = slot => `${baseURL}c.html?s=${room}&p=${slot}`;
function qrSVG(text) { const q = qrcode(0, 'M'); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
function randCode() { const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let s = ''; for (let i = 0; i < 5; i++) s += A[Math.random() * A.length | 0]; return s; }
let idTries = 0, brokerOK = false, reconT = 0;
const onlineURL = () => `${baseURL}?sala=${room}`;
function startPeer() {
  const online = NET.role === 'host', key = online ? 'as-on-room' : 'as-host-room';
  const saved = store(key);
  if (!room) room = (saved && /^[A-Z0-9]{5}$/.test(saved)) ? saved : randCode();
  peer = new Peer((online ? ONPREFIX : PREFIX) + room, { debug: 1, config: ICE, pingInterval: 4000 });
  peer.on('open', () => {
    idTries = 0; brokerOK = true; store(key, room);
    if (online) ONL.roomReady();
    else {
      [1, 2].forEach(s => { $('q' + s).innerHTML = qrSVG(ctrlURL(s)); HUD[s - 1].dq.innerHTML = qrSVG(ctrlURL(s)); });
      $('code').textContent = 'CÓDIGO DA SALA: ' + room;
    }
    showWarn(''); updLobby();
  });
  peer.on('error', e => {
    if (e.type === 'unavailable-id') { // o mesmo código ainda está preso no servidor: tenta de novo antes de trocar
      peer.destroy(); idTries++;
      if (idTries > 3) { room = randCode(); idTries = 0; }
      setTimeout(startPeer, 2500); return;
    }
    if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { brokerOK = false; showWarn('Servidor de pareamento instável — reconectando… (quem já está conectado continua jogando)'); scheduleRecon(); return; }
    console.warn('peer', e.type, e);
  });
  peer.on('disconnected', () => { brokerOK = false; scheduleRecon(); });
  peer.on('close', () => { brokerOK = false; setTimeout(() => { if (peer.destroyed) startPeer(); }, 2000); });
  peer.on('connection', c => {
    let slot;
    if (online) { // só existe uma vaga de convidado; se já tem alguém ativo, recusa (a não ser que seja o mesmo aparelho voltando)
      if (!c.metadata || !c.metadata.on) { c.close(); return; }
      slot = 2; const q = P[1];
      if (q.connected && q.cid && c.metadata.id !== q.cid && performance.now() - q.last < 3000) { c.on('open', () => { try { c.send({ t: 'full' }); } catch (_) { } setTimeout(() => { try { c.close(); } catch (_) { } }, 600); }); return; }
    } else { slot = +(c.metadata && c.metadata.p); if (slot !== 1 && slot !== 2) { c.close(); return; } }
    const p = P[slot - 1];
    c.on('open', () => {
      if (p.conn && p.conn !== c) try { p.conn.close(); } catch (_) { }
      p.conn = c; p.connected = true; p.last = performance.now(); p.seen = null; p.lastQ = 0; p.rtt = 0;
      if (online) p.cid = c.metadata.id;
      watchIce(p, c);
      send(p, { t: 'hi', p: slot, room });
      sfx('pick'); onConnChange(p, true);
    });
    c.on('data', d => onData(slot - 1, c, d));
    c.on('close', () => { if (p.conn === c) { p.connected = false; p.conn = null; onConnChange(p, false); } });
    c.on('error', () => { });
  });
}
function scheduleRecon() {
  clearTimeout(reconT);
  reconT = setTimeout(() => {
    if (!peer || brokerOK) return;
    if (peer.destroyed) { startPeer(); return; }
    try { if (peer.disconnected) peer.reconnect(); } catch (_) { }
    setTimeout(() => { if (!brokerOK) scheduleRecon(); }, 5000);
  }, 1500);
}
function watchIce(p, c) {
  const pc = c.peerConnection; if (!pc || !pc.addEventListener) return;
  pc.addEventListener('iceconnectionstatechange', () => { if (p.conn === c && pc.iceConnectionState === 'failed') { p.connected = false; p.conn = null; try { c.close(); } catch (_) { } onConnChange(p, false); } });
}
function send(p, m) { if (p.conn && p.conn.open) try { p.conn.send(m); } catch (_) { } }
function onData(i, c, d) {
  const p = P[i]; if (p.conn !== c || !d) return;
  p.last = performance.now();
  if (Array.isArray(d)) { // pacote compacto de entrada
    if (p.remote) { remoteInput(p, d); return; }
    p.pdx += +d[4] || 0; p.pdy += +d[5] || 0;
    const q = d[0] | 0; if (q && q <= p.lastQ) return; p.lastQ = q;
    const fl = d[3] | 0;
    p.inp.mx = clamp(+d[1] || 0, -1, 1); p.inp.my = clamp(+d[2] || 0, -1, 1); p.inp.f = !!(fl & 1); p.inp.sp = !!(fl & 2); p.inp.ah = !!(fl & 4);
    const C = { j: d[6] | 0, r: d[7] | 0, s: d[8] | 0, c: d[9] | 0, a: d[10] | 0, g: d[11] | 0 };
    if (!p.seen) p.seen = Object.assign({}, C);
    p.ctr = C; return;
  }
  if (d.t === 'P') { p.rtt = Math.round(performance.now() - d.ts); return; }
  if (d.t === 'cfg') { p.opt.af = !!d.af; p.opt.aa = clamp(+d.aa || 0, 0, 1); return; }
  if (p.remote) {
    if (d.t === 'f') { remoteShot(p, d); return; }
    if (d.t === 'fall') { if (p.alive && state === 'play' && (d.n | 0) === p.spawnN) damage(p, clamp(+d.d || 0, 0, 300), null, 'QUEDA'); return; }
  }
  if (d.t === 'again') { if (state === 'end') startCountdown(false); }
  else if (d.t === 'lobby') { if (state === 'end') toLobby(); }
  else if (d.t === 'mode') { if (state === 'lobby' && (d.m === 'vs' || d.m === 'coop')) setMode(d.m); }
  else if (d.t === 'map') { if (state === 'lobby' && typeof d.id === 'string') setMap(d.id); }
  else if (d.t === 'real') { if (state === 'lobby') setReal(!!d.v); }
  else if (d.t === 'ready') { if (state === 'lobby') { p.ready = !!d.v; updLobby(); checkStart(); } }
}
// pacote do convidado online: [seq, mx, my, flags, yaw, pitch, j, r, s, c, a, g, x, y, z, vx, vz, vy, -, spawnN, eyeH]
function remoteInput(p, d) {
  const q = d[0] | 0; if (q && q <= p.lastQ) return; p.lastQ = q;
  const fl = d[3] | 0;
  p.inp.mx = clamp(+d[1] || 0, -1, 1); p.inp.my = clamp(+d[2] || 0, -1, 1); p.inp.f = !!(fl & 1); p.inp.sp = !!(fl & 2); p.inp.ah = !!(fl & 4);
  const C = { j: d[6] | 0, r: d[7] | 0, s: d[8] | 0, c: d[9] | 0, a: d[10] | 0, g: d[11] | 0 };
  if (!p.seen) p.seen = Object.assign({}, C);
  p.ctr = C;
  if ((d[19] | 0) !== p.spawnN) return; // pacote de antes do último renascimento
  p.aimY = +d[4] || 0; p.aimP = clamp(+d[5] || 0, -1.5, 1.5);
  if (!p.alive || state !== 'play') return;
  const x = +d[12], y = +d[13], z = +d[14];
  if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return;
  const L = CFG.half; p.pos.set(clamp(x, -L, L), clamp(y, -1, 30), clamp(z, -L, L));
  p.vel.set(clamp(+d[15] || 0, -40, 40), clamp(+d[16] || 0, -40, 40)); p.vy = clamp(+d[17] || 0, -60, 60);
  p.crouch = !!(fl & 8); p.ground = !!(fl & 16); p.sprint = !!(fl & 32); p.onLadder = !!(fl & 64);
  p.zip = fl & 128 ? 1 : null; p.slideT = fl & 256 ? .1 : 0; p.ads = fl & 512 ? 1 : 0; p.afOn = !!(fl & 1024);
  p.eyeH = clamp(+d[20] || CFG.eye, .8, 1.7);
}
function showWarn(t) { ['warn', 'owarn'].forEach(id => { const w = $(id); if (w) { w.textContent = t; w.style.display = t ? 'block' : 'none'; } }); }
if (location.protocol === 'file:') showWarn('Este arquivo foi aberto direto do computador. Para os celulares entrarem, abra pelo endereço publicado (https).');

/* ================= estado da partida ================= */
let state = 'lobby', countT = 0, matchT = CFG.time, pausedFrom = false, testMode = false, mode = store('as-mode') === 'coop' ? 'coop' : 'vs', stSeq = 0;
function modeUI(m) { document.querySelectorAll('[data-m]').forEach(el => el.classList.toggle('sel', el.dataset.m === m)); }
function setMode(m) { mode = m; store('as-mode', m); modeUI(m); P.forEach(p => p.ready = false); updLobby(); broadcast(); }
setMode(mode);
$('lobby').querySelectorAll('.mode').forEach(el => el.onclick = () => { if (state === 'lobby') setMode(el.dataset.m); });
$('fsBtn').onclick = toggleFS; $('goBtn').onclick = () => tryStart(true);
// qualidade gráfica: troca e recarrega a TV (os celulares voltam sozinhos)
const QORDER = ['auto', 'baixa', 'media', 'alta'], QNAME = { baixa: 'BAIXA', media: 'MÉDIA', alta: 'ALTA' };
$('qBtn').textContent = 'QUALIDADE: ' + (Q.auto ? 'AUTO (' + QNAME[Q.level] + ')' : QNAME[Q.level]);
$('qBtn').onclick = () => { if (state !== 'lobby') return; const cur = Q.auto ? 'auto' : Q.level, nx = QORDER[(QORDER.indexOf(cur) + 1) % QORDER.length]; GFX.setLevel(nx); $('qBtn').textContent = 'RECARREGANDO…'; setTimeout(() => { location.href = baseURL + '?tv'; }, 300); };
function toggleFS() { const d = document.documentElement; try { const r = document.fullscreenElement ? document.exitFullscreen() : (d.requestFullscreen || d.webkitRequestFullscreen).call(d); if (r && r.catch) r.catch(() => { }); } catch (_) { } }
function broadcast() { if (NET.role === 'host') { ONL.sendWorld(); return; } P.forEach(p => { if (p.conn) send(p, stateMsg(p)); }); }
function canPlay() { if (testMode) return true; return mode === 'vs' ? (P[0].connected && P[1].connected) : (P[0].connected || P[1].connected); }
function showLobby() { if (NET.role === 'tv') $('lobby').classList.remove('hide'); else ONL.screen('olobby'); }
function updLobby() {
  if (NET.role !== 'tv') { ONL.upd(); return; }
  [1, 2].forEach(s => {
    const p = P[s - 1]; $('c' + s).classList.toggle('ok', p.connected); $('c' + s).classList.toggle('rd', p.connected && p.ready);
    $('st' + s).textContent = p.connected ? (p.ready ? 'PRONTO ✓' : 'CONECTADO · AJUSTANDO…') + (p.rtt ? ` · ${p.rtt} ms` : '') : (peer && peer.open ? 'AGUARDANDO…' : 'CONECTANDO…');
  });
}
function checkStart() { if (state !== 'lobby' || !canPlay()) return; if (P.every(p => !p.connected || p.ready)) matchStart(); }
function tryStart(force) { if (state === 'lobby' && canPlay()) { if (force) matchStart(); else checkStart(); } else if (state === 'end') startCountdown(false); }
function onConnChange(p, joined) {
  if (!joined) p.ready = false;
  updLobby();
  if (state === 'lobby') { checkStart(); broadcast(); return; }
  if (mode === 'coop') {
    if (joined && (state === 'play' || state === 'countdown' || state === 'paused')) { if (!p.active) { p.active = true; p.kills = p.deaths = p.shots = p.hits = p.heads = p.zk = 0; spawn(p, false); note(p, 'VOCÊ ENTROU NA PARTIDA', true); } }
    if (!joined && !testMode) { p.active = false; p.sold.g.visible = false; }
    if (state === 'play' && !P.some(q => q.active && q.connected) && !testMode) state = 'paused';
    else if (state === 'paused' && P.some(q => q.active && q.connected)) startCountdown(true);
  } else {
    if (state === 'play' && !testMode && !canPlay()) state = 'paused';
    else if (state === 'paused' && canPlay()) startCountdown(true);
    else if (state === 'countdown' && !canPlay() && !testMode) state = pausedFrom ? 'paused' : 'lobby';
  }
  if (state === 'lobby') showLobby();
  broadcast();
}
function resetMatch() {
  P.forEach(p => { p.active = mode === 'vs' ? true : (p.connected || (testMode && p.i === 0)); p.kills = p.deaths = p.shots = p.hits = p.heads = p.zk = 0; spawn(p, true); });
  PICK.forEach(k => { if (k.drop !== undefined) { k.active = false; k.mesh.visible = k.ring.visible = false; k.dead = true; } else { k.active = true; k.mesh.visible = k.ring.visible = true; } });
  BARRELS.forEach(b => { b.alive = true; b.m.visible = true; b.o.off = false; b.hp = 30; });
  CRATES.forEach(c => { c.alive = true; c.m.visible = true; c.o.off = false; c.hp = 55; });
  ZOMB.forEach(z => { z.alive = false; z.dying = 0; z.g.visible = false; z.pos.set(0, -50, 0); z.g.position.copy(z.pos); });
  GRENS.forEach(g => { g.on = false; g.m.visible = false; });
  DEB.forEach(d => { d.t = 0; d.m.visible = false; });
  if (PH) PH.reset();
  matchT = CFG.time; wave = 0; toSpawn = 0; interT = 0;
}
function matchStart() { resetMatch(); startCountdown(false, true); }
function startCountdown(resume, fresh) {
  if (!resume && !fresh) resetMatch();
  pausedFrom = resume; state = 'countdown'; countT = 3.99;
  hideScreens();
  broadcast();
}
function hideScreens() { $('lobby').classList.add('hide'); $('endS').classList.add('hide'); if (NET.role !== 'tv') ONL.screen(null); }
function toLobby() { state = 'lobby'; testMode = false; P.forEach(p => p.ready = false); $('endS').classList.add('hide'); showLobby(); updLobby(); broadcast(); }
function endMatch() {
  if (state === 'end') return;
  state = 'end';
  showEnd();
  sfxG('go');
  const [a, b] = P;
  if (NET.role === 'host') broadcast();
  P.forEach(p => { if (NET.role === 'tv') send(p, stateMsg(p)); vib(p, mode === 'coop' ? 400 : a.kills === b.kills ? 200 : ((p.kills > other(p).kills) ? [80, 60, 80, 60, 200] : 400)); });
}
// tela final (usada também pelo convidado online, com os números que vêm do host)
function showEnd() {
  const [a, b] = P;
  const nm = i => NET.role === 'tv' ? 'JOGADOR ' + (i + 1) : (i === NET.me ? 'VOCÊ' : (NET.role === 'host' ? 'CONVIDADO' : 'ANFITRIÃO'));
  if (mode === 'coop') {
    $('winT').textContent = `FIM · ONDA ${wave}`; $('winT').style.color = 'var(--zed)';
    $('stats').innerHTML = P.filter(p => p.active).map(p => `<div class="card" style="--c:var(--p${p.i + 1})"><h2>${nm(p.i)}</h2><table>
      <tr><td>Zumbis abatidos</td><td>${p.zk}</td></tr><tr><td>Mortes</td><td>${p.deaths}</td></tr>
      <tr><td>Precisão</td><td>${p.shots ? Math.round(p.hits / p.shots * 100) : 0}%</td></tr><tr><td>Tiros na cabeça</td><td>${p.heads}</td></tr></table></div>`).join('');
  } else {
    const tie = a.kills === b.kills, w = a.kills > b.kills ? 0 : 1;
    $('winT').textContent = tie ? 'EMPATE' : NET.role === 'tv' ? `JOGADOR ${w + 1} VENCEU` : (w === NET.me ? 'VITÓRIA!' : 'DERROTA');
    $('winT').style.color = tie ? '#fff' : (w === 0 ? 'var(--p1)' : 'var(--p2)');
    $('stats').innerHTML = P.map(p => `<div class="card" style="--c:var(--p${p.i + 1})"><h2>${nm(p.i)}</h2><table>
      <tr><td>Abates</td><td>${p.kills}</td></tr><tr><td>Mortes</td><td>${p.deaths}</td></tr>
      <tr><td>Precisão</td><td>${p.shots ? Math.round(p.hits / p.shots * 100) : 0}%</td></tr><tr><td>Tiros na cabeça</td><td>${p.heads}</td></tr></table></div>`).join('');
  }
  $('endS').classList.remove('hide');
}
function stateMsg(p) {
  const w = p.w[p.cur] || { mag: 0, res: 0 }, o = other(p);
  return { t: 's', n: ++stSeq, st: state, mode, hp: Math.max(0, Math.round(p.hp)), ar: Math.round(p.ar), w: WEAP[p.cur].name, mag: w.mag, res: w.res, rl: p.rl > 0, g: p.gren, k: mode === 'coop' ? p.zk : p.kills, ek: o.kills, d: p.deaths, al: p.alive, rt: Math.ceil(p.rt), tm: Math.ceil(matchT), win: state === 'end' ? (p.kills > o.kills ? 1 : p.kills < o.kills ? -1 : 0) : null, oc: o.connected, rd: p.ready, ord: o.ready, wave, ads: p.ads > .5, cr: p.crouch, rtt: p.rtt, zip: !!p.zip };
}
function vib(p, pattern) {
  if (NET.role === 'tv') { send(p, { t: 'v', p: pattern }); return; }
  if (p.i === NET.me) localVib(pattern); else emit(['vb', pattern]);
}
function localVib(pattern) { if (!isTouch || !TC.cfg.vibOn) return; try { navigator.vibrate && navigator.vibrate(pattern); } catch (_) { } }

/* ================= tiro ================= */
const ray = new THREE.Raycaster(), tmpV = new THREE.Vector3(), tmpD = new THREE.Vector3(), eyeV = new THREE.Vector3();
function eye(p, out) { return out.set(p.pos.x, p.pos.y + p.eyeH, p.pos.z); }
function firstHit(p, origin, dir, range) {
  ray.set(origin, dir); ray.far = range;
  const hits = ray.intersectObjects(RAYOBJ, false);
  for (const x of hits) {
    const u = x.object.userData || {};
    if (u.pl !== undefined) { if (u.pl === p.i) continue; const o = P[u.pl]; if (!o.alive || !o.active || mode === 'coop') continue; }
    if (u.z && !u.z.alive) continue;
    if (u.barrel && !u.barrel.alive) continue;
    if (u.crate && !u.crate.alive) continue;
    if (u.rag && !u.rag.on) continue;
    return x;
  }
  return null;
}
// a parede é fina o bastante? raio de volta, de um pouco além, procura a face de saída
const ray2 = new THREE.Raycaster(), _tp = new THREE.Vector3(), _td = new THREE.Vector3();
function thinAt(x, dir, T) { _tp.copy(x.point).addScaledVector(dir, T + .02); ray2.set(_tp, _td.copy(dir).negate()); ray2.far = T + .02; const h = ray2.intersectObject(x.object, false)[0]; return !!h && h.distance > .03; }
// tiro atravessando: fuzil, SMG e pistola passam 1 parede fina; sniper passa 2 e perde menos; escopeta não passa
function shotHit(p, origin, dir, range, W) {
  ray.set(origin, dir); ray.far = range;
  const hits = ray.intersectObjects(RAYOBJ, false), thru = [];
  let pm = 1, pen = W.pel > 1 ? 0 : W.snd === 4 ? 2 : 1;
  for (const x of hits) {
    const u = x.object.userData || {};
    if (u.pl !== undefined) { if (u.pl === p.i) continue; const o = P[u.pl]; if (!o.alive || !o.active || mode === 'coop') continue; }
    if (u.z && !u.z.alive) continue;
    if (u.barrel && !u.barrel.alive) continue;
    if (u.crate && !u.crate.alive) continue;
    if (u.rag && !u.rag.on) continue;
    const mu = x.object.material && x.object.material.userData, k = mu ? mu.pen : 0;
    if (k && pen > 0 && !(u.pl !== undefined || u.z || u.barrel || u.crate || u.prop || u.rag) && thinAt(x, dir, mu.penT || .4)) { pm *= W.snd === 4 ? Math.min(.88, k + .25) : k; pen--; thru.push(x); continue; }
    x.pm = pm; x.thru = thru; return x;
  }
  return thru.length ? { miss: true, thru, pm } : null;
}
function fire(p) {
  const W = WEAP[p.cur], st = p.w[p.cur];
  if (st.mag <= 0) { if (st.res > 0) startReload(p); else if (!p.prevF) { sfxP(p, 'empty'); note(p, 'SEM MUNIÇÃO — TROQUE DE ARMA'); } p.cd = .25; return; }
  if (p.remote) return; // o convidado online atira no aparelho dele e manda o resultado (remoteShot)
  st.mag--; p.cd = W.rate; p.shots++; p.flashT = .05; p.sprint = false; p.firedT = 2;
  sfxAt('shot' + W.snd, p.pos, W.snd === 4 ? 1 : .85);
  emit(['fr', p.i]); muzzleFx(p); if (W.pel === 1 || W.snd === 2) ejectShell(p);
  const hits = castShot(p, W);
  shotKick(p, W);
  applyHits(p, W, hits, false);
}
// projéteis saindo da visão do jogador: desenha rastros e faíscas e devolve o que cada um acertou
function castShot(p, W) {
  eye(p, eyeV);
  const muzzle = p.vm[p.cur].userData.muzzle.getWorldPosition(new THREE.Vector3());
  const moving = p.vel.length() > 1;
  let sp = W.spread * (p.ground ? 1 : 1.8) * (p.crouch ? .7 : 1) * (moving ? 1.25 : 1);
  if (p.ads > .5) sp = W.ads !== undefined ? W.ads : sp * .45;
  const out = [];
  for (let k = 0; k < W.pel; k++) {
    tmpD.set((Math.random() - .5) * 2 * sp, (Math.random() - .5) * 2 * sp, -1).normalize().applyEuler(p.cam.rotation);
    const r = shotHit(p, eyeV, tmpD, W.range, W), h = r && !r.miss ? r : null;
    if (r) r.thru.forEach(x => spark(x.point, 0, x.face ? x.face.normal.clone().transformDirection(x.object.matrixWorld) : null)); // furo na parede atravessada
    const end = h ? h.point.clone() : eyeV.clone().addScaledVector(tmpD, W.range);
    if (k < 3) tracer(p.ads > .5 && W.scope ? eyeV.clone().addScaledVector(tmpD, .5).setY(eyeV.y - .1) : muzzle, end);
    if (!h) { out.push({ end }); continue; }
    const u = h.object.userData || {}, isStatic = !(u.pl !== undefined || u.z || u.barrel || u.crate || u.prop || u.rag);
    const nrm = isStatic && h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : null;
    spark(h.point, u.pl !== undefined ? 0xb0121a : u.z ? 0x3f6b1c : u.crate ? 0x9a7440 : u.rag ? (u.rag.kind === 'zom' ? 0x3f6b1c : 0xb0121a) : 0, nrm);
    if (u.rag && PH) PH.hitRag(u.rag, u.seg, h.point, tmpD, W.dmg * .45); // corpo no chão também sente o tiro (só visual)
    out.push({ end, u, point: h.point.clone(), dist: h.distance, n: nrm, pm: h.pm });
  }
  return out;
}
// recuo: cada arma tem um padrão (sobe e depois desvia para os lados); segurar o gatilho faz o padrão crescer
const RECOIL = {
  rifle: i => [Math.sin(i * .7) * (i > 5 ? .6 : .15), i < 7 ? 1 : .55],
  smg: i => [Math.sin(i * 1.3) * .6, i < 9 ? .75 : .4],
  shotgun: () => [(Math.random() - .5) * .4, 1], sniper: () => [(Math.random() - .5) * .3, 1], pistol: () => [(Math.random() - .5) * .5, 1]
};
function shotKick(p, W) {
  const now = performance.now(); if (now - (p.rkT || 0) > W.rate * 1000 * 2.5 + 120) p.rk = 0; p.rkT = now;
  const r = RECOIL[p.cur](p.rk || 0), mod = (p.crouch ? .7 : 1) * (p.ads > .5 ? .75 : 1) * (p.ground ? 1 : 1.4);
  p.rk = (p.rk || 0) + 1;
  p.rec = Math.min(.24, p.rec + W.kick * r[1] * mod * (.85 + Math.random() * .3));
  p.yaw += W.kick * (r[0] * .8 + (Math.random() - .5) * .25) * mod;
  p.kickBack = .06; p.kickR = (Math.random() - .5) * W.kick * 5; p.cycT = 1;
}
// dano de um projétil: cabeça ×2, pernas ×0,72; cai com a distância (escopeta já cai por bago)
const FALL = { rifle: [45, 130, .72], smg: [18, 55, .6], pistol: [22, 70, .65], sniper: null, shotgun: null };
function hitDmg(W, k, u, dist) {
  let d = W.dmg * (u.head ? 2 : u.leg ? .72 : 1) * (REAL ? 1.6 : 1);
  if (W.pel > 1) d *= Math.max(.35, 1 - dist / W.range);
  const f = FALL[k]; if (f && dist > f[0]) d *= Math.max(f[2], 1 - (1 - f[2]) * (dist - f[0]) / (f[1] - f[0]));
  return d;
}
// aplica dano do tiro. pred = o convidado já mostrou marcador/número/som no aparelho dele
function applyHits(p, W, hits, pred) {
  let hitAny = false, head = false, dmgTotal = 0, victim = null;
  SHOT_PRED = pred;
  for (const h of hits) {
    const u = h.u; if (!u) continue;
    const d = hitDmg(W, p.cur, u, h.dist || 0) * (h.pm || 1);
    if (u.pl !== undefined) { const o = P[u.pl]; if (o.inv <= 0) { dmgTotal += d; hitAny = true; head = head || u.head; victim = o; } }
    else if (u.z) { hitAny = true; head = head || u.head; hurtZombie(u.z, d, p, u.head, h.point, W.push * 2); }
    else if (u.barrel) { u.barrel.hp -= d; if (u.barrel.hp <= 0) blowBarrel(u.barrel, p); else if (PH) PH.hitProp(u.barrel.pr, h.point, shotDir(p, h.point), W.dmg * .35); }
    else if (u.crate) { u.crate.hp -= d; debris(h.point, 1, 0x9a7440, 3, [.12, .05, .2]); if (u.crate.hp <= 0) breakCrate(u.crate, p); else if (PH) PH.hitProp(u.crate.pr, h.point, shotDir(p, h.point), W.dmg * .35); }
    else if (u.prop && PH) PH.hitProp(u.prop, h.point, shotDir(p, h.point), W.dmg * .3);
  }
  SHOT_PRED = false;
  if (hitAny) { p.hits++; if (head) p.heads++; if (!pred) { p.hitT = .18; p.headHit = head; sfxP(p, head ? 'head' : 'hit'); vib(p, 18); } }
  else if (!pred) vib(p, W.snd === 4 ? 40 : 8);
  if (victim) {
    const l = Math.hypot(victim.pos.x - p.pos.x, victim.pos.z - p.pos.z) || 1, k = W.push * W.pel * .6;
    impulse(victim, (victim.pos.x - p.pos.x) / l * k, (victim.pos.z - p.pos.z) / l * k);
    if (!pred) dmgNum(p, dmgTotal, head);
    damage(victim, dmgTotal, p, W.name);
  }
}
const _sd = new THREE.Vector3(), _se = new THREE.Vector3();
function shotDir(p, pt) { return _sd.copy(pt).sub(eye(p, _se)).normalize(); }
// tiro do convidado online: ele calculou no aparelho dele o que acertou; aqui confere e aplica
function near(pt, pos, rh, top) { return Math.hypot(pt.x - pos.x, pt.z - pos.z) < rh && pt.y > pos.y - .6 && pt.y < pos.y + top; }
function remoteShot(p, d) {
  if (state !== 'play' || !p.alive || !p.active || (d.n | 0) !== p.spawnN) return;
  const k = ORDER[d.w | 0]; if (k !== p.cur) return;
  const W = WEAP[k], st = p.w[k]; if (!st || st.mag <= 0 || p.rl > 0) return;
  st.mag--; p.cd = W.rate; p.shots++; p.flashT = .05; p.firedT = 2; p.sprint = false;
  eye(p, eyeV);
  const hits = [], list = Array.isArray(d.h) ? d.h.slice(0, W.pel) : [];
  EMIT_OFF++; // rastro, faísca e som do tiro o convidado já fez no aparelho dele
  sfxAt('shot' + W.snd, p.pos, W.snd === 4 ? 1 : .85); muzzleFx(p);
  list.forEach((e, i) => {
    if (!Array.isArray(e)) return;
    const end = new THREE.Vector3(+e[0] || 0, +e[1] || 0, +e[2] || 0), kind = e[3] | 0, idx = e[4] | 0, head = e[5] === 1, leg = e[5] === 2, dist = clamp(+e[6] || 0, 0, W.range);
    if (i < 3) tracer(new THREE.Vector3(eyeV.x, eyeV.y - .15, eyeV.z), end);
    let u = null;
    if (kind === 1) { const o = P[idx]; if (o && o !== p && o.alive && o.active && mode === 'vs' && near(end, o.pos, 2.2, 2.6)) u = { pl: idx, head, leg }; }
    else if (kind === 2) { const z = ZOMB[idx]; if (z && z.alive && near(end, z.pos, 1.8 * z.scale, 2.6 * z.scale)) u = { z, head, leg }; }
    else if (kind === 3) { const b = BARRELS[idx]; if (b && b.alive) u = { barrel: b }; }
    else if (kind === 4) { const c = CRATES[idx]; if (c && c.alive) u = { crate: c }; }
    else if (kind === 6) { const pr = PH && PH.byId(idx); if (pr && !pr.ref) u = { prop: pr }; }
    const nn = kind === 5 && e.length >= 10 ? new THREE.Vector3(+e[7] || 0, +e[8] || 0, +e[9] || 0) : null;
    if (kind) spark(end, kind === 1 ? 0xb0121a : kind === 2 ? 0x3f6b1c : kind === 4 ? 0x9a7440 : 0, nn && nn.lengthSq() > .5 ? nn.normalize() : null);
    if (u) hits.push({ u, point: end, dist, pm: kind !== 5 && e.length >= 8 ? clamp(+e[7] || 1, .2, 1) : 1 });
  });
  EMIT_OFF--;
  applyHits(p, W, hits, true);
}
// quem leva tiro sente: a mira dá um tranco
function flinch(p, d) { p.rec = Math.min(.24, (p.rec || 0) + Math.min(.05, d * .0012)); p.yaw += (Math.random() - .5) * Math.min(.06, d * .0015); }
function damage(v, d, a, what, from) {
  if (!v.alive || v.inv > 0 || state !== 'play') return;
  if (v.ar > 0) { const ab = Math.min(v.ar, d * .6); v.ar -= ab; d -= ab; }
  v.hp -= d; v.hurtT = .6; if (!v.remote) flinch(v, d);
  const src = a ? a.pos : from;
  if (src) { const dx = src.x - v.pos.x, dz = src.z - v.pos.z, s = Math.sin(v.yaw), c = Math.cos(v.yaw); v.dmgA = Math.atan2(dx * c - dz * s, -dx * s - dz * c); }
  if (v.remote) emit(['hu', r2(v.dmgA)]);
  sfxP(v, 'hurt'); vib(v, 60);
  if (v.hp > 0) return;
  v.hp = 0; v.alive = false; v.deaths++; v.deadT = 0; v.adsT = false; v.ads = 0; v.zip = null;
  sfxG('kill'); vib(v, 350);
  if (mode === 'coop') {
    v.rt = 12;
    feed(`<b style="color:var(--p${v.i + 1})">P${v.i + 1}</b> caiu · ${what || ''}`);
    if (!P.some(q => q.active && q.alive)) setTimeout(() => { if (state === 'play' && !P.some(q => q.active && q.alive)) endMatch(); }, 1500);
    else note(other(v), 'SEU PARCEIRO CAIU — AGUENTE!');
    return;
  }
  v.rt = REAL ? 5 : CFG.respawn;
  if (a && a !== v) { a.kills++; vib(a, [30, 40, 60]); note(a, 'ABATE  +1'); feed(`<b style="color:var(--p${a.i + 1})">P${a.i + 1}</b> ✕ <b style="color:var(--p${v.i + 1})">P${v.i + 1}</b> · ${what}`); if (a.kills >= CFG.kills) setTimeout(() => { if (state === 'play') endMatch(); }, 900); }
  else { v.kills = Math.max(0, v.kills - 1); feed(`<b style="color:var(--p${v.i + 1})">P${v.i + 1}</b> ${what === 'QUEDA' ? 'caiu de muito alto' : 'se explodiu'} · −1`); }
}
function startReload(p) {
  const W = WEAP[p.cur], st = p.w[p.cur];
  if (p.rl > 0 || st.mag >= W.mag || st.res <= 0) return;
  p.rl = W.reload; sfxP(p, 'reload');
}

/* ================= mira assistida e tiro automático (opcionais, ajustados no celular) ================= */
function targets(p) {
  const out = [];
  if (mode === 'vs') { const o = other(p); if (o.alive && o.active) out.push({ x: o.pos.x, y: o.pos.y + (o.crouch ? .8 : 1.2), z: o.pos.z }); }
  else ZOMB.forEach(z => { if (z.alive) out.push({ x: z.pos.x, y: z.pos.y + 1.2 * z.scale, z: z.pos.z }); });
  return out;
}
function angleTo(p, t) { eye(p, eyeV); tmpV.set(t.x - eyeV.x, t.y - eyeV.y, t.z - eyeV.z); const dist = tmpV.length(); tmpV.normalize(); tmpD.set(0, 0, -1).applyEuler(p.cam.rotation); return { a: Math.acos(clamp(tmpV.dot(tmpD), -1, 1)), dist }; }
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
function autoFire(p, dt) {
  if (!p.opt.af) { p.afOn = false; return; }
  p.afT -= dt; if (p.afT > 0) return; p.afT = .08;
  eye(p, eyeV); tmpD.set(0, 0, -1).applyEuler(p.cam.rotation);
  const h = firstHit(p, eyeV, tmpD, WEAP[p.cur].range * .9), u = h && h.object.userData;
  p.afOn = !!(u && ((u.pl !== undefined && mode === 'vs') || u.z));
}

/* ================= loop ================= */
const KEYS = {};
let tvStarted = false;
addEventListener('keydown', e => {
  if (e.target && /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
  KEYS[e.code] = true;
  if (e.code === 'KeyF') toggleFS();
  const enter = e.code === 'Enter' || e.code === 'NumpadEnter' || e.keyCode === 13;
  if (NET.role !== 'tv' || !tvStarted) return; // menu inicial e modo online têm teclas próprias (ONL)
  if (state === 'lobby') {
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.keyCode === 37 || e.keyCode === 39) setMode(mode === 'vs' ? 'coop' : 'vs');
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.keyCode === 38 || e.keyCode === 40) { const i = MAPORDER.indexOf(MAPID), n = MAPORDER.length; setMap(MAPORDER[(i + (e.code === 'ArrowUp' || e.keyCode === 38 ? n - 1 : 1)) % n]); }
    if (enter) tryStart(true);
    if (e.code === 'KeyT' && e.shiftKey) { testMode = true; matchStart(); }
  } else if (state === 'end') {
    if (enter) startCountdown(false);
    if (e.code === 'Escape' || e.code === 'Backspace' || e.keyCode === 10009 || e.keyCode === 461) toLobby();
  }
});
addEventListener('keyup', e => { KEYS[e.code] = false; });
function keyboardInput(p) {
  if (p.connected || !testMode) return;
  const k = KEYS;
  p.inp.mx = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0); p.inp.my = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0); p.inp.f = !!k.KeyJ; p.inp.sp = !!k.ShiftLeft;
  p.pdx += ((k.ArrowRight ? 1 : 0) - (k.ArrowLeft ? 1 : 0)) * .04; p.pdy += ((k.ArrowDown ? 1 : 0) - (k.ArrowUp ? 1 : 0)) * .03;
  if (!p.seen) p.seen = Object.assign({}, p.ctr);
  [['Space', 'j'], ['KeyR', 'r'], ['KeyQ', 's'], ['KeyC', 'c'], ['KeyE', 'a'], ['KeyG', 'g']].forEach(([key, c]) => { if (k[key] && !p['_' + key]) p.ctr[c]++; p['_' + key] = k[key]; });
}
function edge(p, c) { if (!p.seen) return false; if (p.ctr[c] !== p.seen[c]) { p.seen[c] = p.ctr[c]; return true; } return false; }
function zipNear(p) {
  for (const z of ZIPS) if (Math.hypot(p.pos.x - z.a.x, p.pos.z - z.a.z) < 1.8 && Math.abs(p.pos.y - (z.a.y - 1.9)) < 1.3) return z;
  return null;
}
function updatePlayer(p, dt) {
  if (!p.active) { p.pdx = p.pdy = 0; return; }
  const W = WEAP[p.cur];
  if (!p.alive) {
    p.rt -= dt; p.deadT += dt;
    p.sold.g.rotation.x = -Math.min(1, p.deadT * 3) * Math.PI / 2;
    if (p.deadT > 1.2) p.sold.g.visible = false;
    p.pdx = p.pdy = 0; if (p.seen) Object.assign(p.seen, p.ctr);
    if (p.rt <= 0) spawn(p, false);
    return;
  }
  p.inv = Math.max(0, p.inv - dt); p.firedT -= dt; p.stun -= dt;
  p.rec *= Math.exp(-dt * (p.inp.f ? 3 : 9));
  // ações
  const crouchPressed = edge(p, 'c');
  if (!p.remote) adsStep(p, dt);
  if (edge(p, 'r')) startReload(p);
  if (edge(p, 's')) { const own = ORDER.filter(k => p.w[k]); setWeapon(p, own[(own.indexOf(p.cur) + 1) % own.length]); }
  if (edge(p, 'g')) throwGrenade(p);
  const jumpPressed = edge(p, 'j');
  if (p.remote) { // convidado online: mira, movimento e mira com zoom são feitos no aparelho dele
    p.yaw = p.aimY; p.pitch = p.aimP;
    firing(p, W, dt);
    if (!p.zip) pickups(p);
    syncAnim(p, p.zip ? 0 : Math.hypot(p.vel.x, p.vel.y), dt);
    return;
  }
  aimStep(p, dt, W);
  if (moveStep(p, dt, jumpPressed, crouchPressed)) { firing(p, W, dt); syncAnim(p, 0, dt); return; }
  autoFire(p, dt);
  firing(p, W, dt);
  pickups(p);
  syncAnim(p, Math.hypot(p.vel.x, p.vel.y), dt);
}
function adsStep(p, dt) {
  if (edge(p, 'a')) { p.adsT = !p.adsT; if (p.adsT) startSnap(p); }
  if (p.inp.ah && !p.ahPrev) startSnap(p); p.ahPrev = p.inp.ah;
  const wantAds = (p.adsT || p.inp.ah) && p.rl <= 0 && !p.onLadder && !p.zip;
  p.ads += ((wantAds ? 1 : 0) - p.ads) * Math.min(1, dt * 12);
}
// mira: deltas do celular (suavizados, com assistência) ou do mouse (diretos)
function aimStep(p, dt, W) {
  let ax, ay;
  if (p.rawAim) { ax = p.pdx; ay = p.pdy; p.pdx = p.pdy = 0; }
  else { const sm = 1 - Math.exp(-dt * 28); ax = p.pdx * sm; ay = p.pdy * sm; p.pdx -= ax; p.pdy -= ay; }
  const fr = p.rawAim ? 1 : aimFriction(p), zf = p.ads > .5 ? (W.scope ? .35 : .75) : 1;
  p.yaw -= ax * fr * zf; p.pitch -= ay * fr * zf;
  updSnap(p, dt);
  p.pitch = clamp(p.pitch, -1.45, 1.45);
}
function fallDamage(p, d) { if (NET.role === 'client') ONL.sendFall(d); else damage(p, d, null, 'QUEDA'); }
// movimento (andar, correr, deslizar, pular, escada, tirolesa, trampolim). Devolve true se está na tirolesa
function moveStep(p, dt, jumpPressed, crouchPressed) {
  let mx = p.inp.mx, my = p.inp.my; const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw);

  /* --- tirolesa --- */
  if (!p.zip && jumpPressed) { const z = zipNear(p); if (z) { p.zip = { z, t: 0, v: 3 }; p.crouch = false; sfxP(p, 'zip', .6); vib(p, 30); } }
  if (p.zip) {
    const Z = p.zip; Z.v = Math.min(15, Z.v + 9 * dt); Z.t += Z.v * dt / Z.z.len;
    const a = Z.z.a, b = Z.z.b, t = Math.min(1, Z.t);
    p.pos.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - 1.9, a.z + (b.z - a.z) * t);
    p.onLadder = false; p.ground = false; p.eyeH = CFG.eye;
    const dir = new THREE.Vector3().subVectors(b, a).normalize();
    if (t >= 1 || (jumpPressed && Z.t > .05)) { p.zip = null; p.vel.set(dir.x * Z.v * .7, dir.z * Z.v * .7); p.vy = 2; }
    else { collide(p, CFG.r, 1.8); p.bob = 0; }
    return true;
  }

  // escada
  const lad = ladderAt(p);
  p.onLadder = false;
  if (lad && !(p.ground && p.pos.y >= lad.top - .05)) {
    if (my > .25 || p.inp.sp || jumpPressed) { p.vy = 3.8; p.onLadder = true; }
    else if (my < -.25 && p.pos.y > lad.y0 + .02) { p.vy = -3.2; p.onLadder = true; }
    else if (p.pos.y > lad.y0 + .05) { p.vy = 0; p.onLadder = true; }
  }
  /* --- correr, deslizar, agachar --- */
  p.sprint = p.inp.sp && my > .4 && p.ads < .3 && !p.inp.f && p.rl <= 0 && !p.onLadder;
  if (crouchPressed) {
    if (p.sprint && p.ground && p.slideT <= 0) { p.slideT = .8; const sp = CFG.speed * 1.9; p.vel.set((-s) * sp, (-c) * sp); p.crouch = true; sfxP(p, 'zip', .35); }
    else p.crouch = !p.crouch;
  }
  if (p.sprint && p.crouch && p.slideT <= 0) p.crouch = false;
  /* --- movimento com inércia --- */
  const spd = CFG.speed * (p.sprint ? 1.6 : 1) * (p.crouch ? .5 : 1) * (p.ads > .5 ? .6 : 1) * (p.onLadder ? .35 : 1);
  const wx = (c * mx - s * my) * spd, wz = (-s * mx - c * my) * spd;
  let acc = p.ground ? 42 : 11; if (p.slideT > 0) { p.slideT -= dt; acc = 2.5; } if (p.stun > 0) acc = 6;
  const ddx = wx - p.vel.x, ddz = wz - p.vel.y, dl = Math.hypot(ddx, ddz), stp = acc * dt;
  if (dl <= stp) p.vel.set(wx, wz); else { p.vel.x += ddx / dl * stp; p.vel.y += ddz / dl * stp; }
  p.pos.x += p.vel.x * dt; p.pos.z += p.vel.y * dt;
  if (p.onLadder && p.pos.y < lad.top - .05) { p.pos.x = clamp(p.pos.x, lad.x0 - .1, lad.x1 + .1); p.pos.z = clamp(p.pos.z, lad.z0 - .1, lad.z1 + .1); }
  if (!p.onLadder) {
    if (jumpPressed && p.ground) { p.vy = CFG.jump; p.ground = false; if (p.crouch && p.slideT <= 0) p.crouch = false; if (p.slideT > 0) { p.slideT = 0; p.vel.multiplyScalar(1.1); } }
    p.vy -= CFG.gravity * dt;
  }
  const wasGround = p.ground;
  p.pos.y += p.vy * dt;
  const gh = collide(p, CFG.r, p.crouch ? 1.2 : 1.8);
  if (p.pos.y <= gh) { if (p.vy < -14) fallDamage(p, (-p.vy - 14) * 6); p.pos.y = gh; if (p.vy < 0) p.vy = 0; p.ground = true; }
  else if (wasGround && p.vy <= 0 && p.pos.y - gh < .5 && !p.onLadder) { p.pos.y = gh; p.vy = 0; p.ground = true; } // gruda na descida de rampa
  else if (p.pos.y > gh + .05) p.ground = false;
  // trampolim
  if (p.ground) for (const pd of PADS) if (Math.hypot(p.pos.x - pd.x, p.pos.z - pd.z) < 1.05 && p.pos.y < .3) { p.vy = pd.v; p.ground = false; p.vel.x += pd.dx; p.vel.y += pd.dz; pd.t = .3; sfxP(p, 'boing'); vib(p, 40); p.crouch = false; }
  p.eyeH += ((p.crouch ? CFG.eyeC : CFG.eye) - p.eyeH) * Math.min(1, dt * 12);
  // dica de contexto
  p.hint = !p.zip && zipNear(p) ? 'PULAR = TIROLESA' : '';
  return false;
}
function pickups(p) {
  for (const k of PICK) {
    if (!k.active || Math.hypot(k.x - p.pos.x, k.z - p.pos.z) > 1.1 || Math.abs(p.pos.y - k.y) > 1.3) continue;
    if (k.type === 'hp') { if (p.hp >= CFG.hp) continue; p.hp = Math.min(CFG.hp, p.hp + 50); note(p, '+50 VIDA'); }
    else if (k.type === 'ammo') { ORDER.forEach(n => { if (p.w[n]) p.w[n].res = WEAP[n].res; }); note(p, 'MUNIÇÃO CHEIA'); }
    else if (k.type === 'gren') { if (p.gren >= 4) continue; p.gren = Math.min(4, p.gren + 2); note(p, '+2 GRANADAS'); }
    else if (k.type === 'armor') { if (p.ar >= 100) continue; p.ar = Math.min(100, p.ar + 60); note(p, 'COLETE +60'); sfxP(p, 'armor'); }
    else { const had = !!p.w[k.type]; p.w[k.type] = { mag: WEAP[k.type].mag, res: WEAP[k.type].res }; setWeapon(p, k.type); note(p, (had ? 'MUNIÇÃO · ' : '') + WEAP[k.type].name); }
    k.active = false; k.t = ['hp', 'ammo', 'gren'].includes(k.type) ? 15 : 22; k.mesh.visible = k.ring.visible = false; sfxP(p, 'pick'); vib(p, 25);
    if (k.drop !== undefined) k.dead = true;
  }
}
function firing(p, W, dt) {
  p.cd -= dt; p.swapT -= dt; p.throwT -= dt;
  if (p.rl > 0) { p.rl -= dt; if (p.rl <= 0) { const st = p.w[p.cur], need = W.mag - st.mag, take = Math.min(need, st.res); st.mag += take; st.res -= take; p.rl = 0; } }
  const trig = p.inp.f || p.afOn;
  if (trig && p.cd <= 0 && p.rl <= 0 && p.swapT <= 0 && p.throwT <= 0 && !p.onLadder && (W.auto || !p.prevF)) fire(p);
  p.prevF = trig;
}
function surfaceUnder(p) {
  if (p.onLadder) return 'metal';
  if (p.pos.y < .08) { for (const w of WATER) if (p.pos.x > w[0] && p.pos.x < w[2] && p.pos.z > w[1] && p.pos.z < w[3]) return 'water'; return GROUND_SND; }
  for (const o of OBS) if (!o.off && Math.abs(o.t - p.pos.y) < .12 && p.pos.x > o.x0 - .2 && p.pos.x < o.x1 + .2 && p.pos.z > o.z0 - .2 && p.pos.z < o.z1 + .2) return o.snd || 'hard';
  return 'dirt';
}
function stepSound(p) {
  if (!AC || state !== 'play' || !p.active) return;
  const s = surfaceUnder(p), kind = s === 'metal' ? 'stepM' : s === 'wood' ? 'stepW' : s === 'water' ? 'stepA' : 'step', vol = (p.sprint ? 1 : .7) * (p.crouch ? .4 : 1);
  if (NET.role === 'tv' || p.i === NET.me) sfx(kind, vol * .42); else sfxNear(kind, p.pos, vol);
}
function syncAnim(p, speed, dt) {
  const moving = speed > .8 && p.ground;
  p.bob += dt * (moving ? (p.sprint ? 15 : 11) * (p.crouch ? .6 : 1) * clamp(speed / CFG.speed, .5, 1.4) : 0);
  const ph = Math.floor(p.bob / Math.PI); if (ph !== p.stepPh) { p.stepPh = ph; if (moving && p.slideT <= 0) stepSound(p); }
  const u = p.sold.g.userData, W = WEAP[p.cur], run = p.sprint && moving ? 1 : 0, air = p.zip || p.onLadder;
  const sw = moving && p.slideT <= 0 ? Math.sin(p.bob) : 0, amp = run ? .75 : .5;
  p.crK = (p.crK || 0) + ((p.crouch ? 1 : 0) - (p.crK || 0)) * Math.min(1, dt * 10); const c = p.crK;
  // pernas: passada (joelho dobra quando a perna volta) e agachado
  u.legL.rotation.x = sw * amp + c * 1.15; u.legR.rotation.x = -sw * amp + c * 1.15;
  u.kneeL.rotation.x = -Math.max(0, -sw) * amp * 1.6 - c * 2.0; u.kneeR.rotation.x = -Math.max(0, sw) * amp * 1.6 - c * 2.0;
  u.body.position.y = -c * .4 + (moving ? Math.abs(Math.sin(p.bob)) * .03 : 0);
  // tronco, cabeça e arma seguem a mira (correndo: arma para baixo)
  const pit = clamp(p.pitch, -1.2, 1.2), rl = p.rl > 0 ? Math.sin(Math.min(1, 1 - p.rl / W.reload) * Math.PI) : 0;
  u.waist.rotation.set(pit * .3 - c * .25 - run * .2, 0, 0); u.neck.rotation.x = pit * .35 + c * .15;
  u.chest.rotation.x = air ? 0 : run ? -.2 : pit * .7 + c * .25;
  if (u.gun !== u.guns[p.cur]) { u.gun.visible = false; u.gun = u.guns[p.cur]; u.gun.visible = true; }
  u.gp.visible = !air;
  u.gp.rotation.set(run ? -.75 : -rl * .5 - (p.firedT > 1.9 ? .04 : 0), run ? .5 : 0, rl * .7);
  u.flash.position.copy(u.gun.position).add(u.gun.userData.muzzle.position);
  if (air) { armIK(u.arms[0], .25, .62, -.15); armIK(u.arms[1], -.25, .62, -.15); return; }
  const H = HANDS[p.cur]; gunPt(u, p.cur, H[0], _ikV); armIK(u.arms[0], _ikV.x, _ikV.y, _ikV.z);
  const sup = rl > .2 && W.pel === 1 ? [0, -.22, -.04] : H[1]; gunPt(u, p.cur, sup, _ikV); armIK(u.arms[1], _ikV.x, _ikV.y, _ikV.z);
}
// quem morreu vê o próprio corpo cair, de cima e de trás (sem atravessar parede)
const camRay = new THREE.Raycaster(), _ct = new THREE.Vector3(), _cv = new THREE.Vector3(), _cd = new THREE.Vector3(), _ce = new THREE.Vector3();
function deathCam(p, dt) {
  const T = p.rag.segs[0].position, k = Math.min(1, p.deadT * 1.5), e = k * k * (3 - 2 * k);
  if (p.deadT < .05 || p.dcYaw === undefined) { p.dcYaw = p.yaw; p.dcL = 3.4; p.dcN = 0; }
  _ct.set(T.x, T.y + .25, T.z);
  _cd.set(Math.sin(p.dcYaw) * 3.2, 2.3, Math.cos(p.dcYaw) * 3.2); const L = _cd.length(); _cd.divideScalar(L);
  if (--p.dcN <= 0) { p.dcN = 3; camRay.set(_ct, _cd); camRay.far = L; const h = camRay.intersectObjects(CAMRAY, false)[0]; p.dcT = h ? Math.max(.6, h.distance - .35) : L; }
  p.dcL += (p.dcT - p.dcL) * Math.min(1, dt * 8);
  _cv.copy(_ct).addScaledVector(_cd, p.dcL);
  _ce.set(p.pos.x, p.pos.y + p.eyeH, p.pos.z);
  p.cam.position.lerpVectors(_ce, _cv, e);
  const dx = _ct.x - p.cam.position.x, dy = _ct.y - p.cam.position.y, dz = _ct.z - p.cam.position.z;
  const yl = Math.atan2(-dx, -dz), pl = Math.atan2(dy, Math.hypot(dx, dz));
  let dyaw = yl - p.yaw; while (dyaw > Math.PI) dyaw -= Math.PI * 2; while (dyaw < -Math.PI) dyaw += Math.PI * 2;
  p.cam.rotation.set(p.pitch + (pl - p.pitch) * e, p.yaw + dyaw * e, 0);
}
const sm01 = x => x * x * (3 - 2 * x), angD = (a, b) => { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };
function syncCam(p, t, dt) {
  const W = WEAP[p.cur];
  const bob = p.alive && p.ground ? Math.sin(p.bob) * (p.sprint ? .06 : .035) : 0;
  p.shake = Math.max(0, p.shake - dt * 1.2);
  const sh = p.shake * p.shake;
  const roll = p.slideT > 0 ? .06 : p.zip ? Math.sin(t * 9) * .03 : 0;
  if (p.alive) {
    p.cam.position.set(p.pos.x, p.pos.y + p.eyeH + bob, p.pos.z);
    p.cam.rotation.set(Math.min(1.5, p.pitch + p.rec) + (Math.random() - .5) * sh * .2, p.yaw + (Math.random() - .5) * sh * .2, roll + (Math.random() - .5) * sh * .1);
  } else if (p.rag && p.rag.on) deathCam(p, dt);
  else { const k = Math.min(1, p.deadT * 2); p.cam.position.set(p.pos.x, p.pos.y + p.eyeH - k * (p.eyeH - .3), p.pos.z); p.cam.rotation.set(p.pitch * (1 - k) - k * .3, p.yaw, k * .6); }
  const base = p.cam.userData.base || 52;
  const fov = base + (p.sprint || p.slideT > 0 || p.zip ? 7 : 0) + (W.zoom - base) * p.ads;
  if (Math.abs(p.cam.fov - fov) > .05) { p.cam.fov += (fov - p.cam.fov) * Math.min(1, dt * 14); p.cam.updateProjectionMatrix(); }
  const vm = p.vm[p.cur], vu = vm.userData;
  p.kickBack = Math.max(0, p.kickBack - dt * 3); p.kickR = (p.kickR || 0) * Math.exp(-dt * 12);
  p.cycT = Math.max(0, (p.cycT || 0) - dt / (W.snd === 2 ? .55 : W.snd === 4 ? .9 : .09));
  const R = p.rl > 0 ? clamp(1 - p.rl / W.reload, 0, 1) : 0, rIn = p.rl > 0 ? sm01(Math.min(R / .12, 1)) * sm01(Math.min((1 - R) / .12, 1)) : 0;
  const sw = p.swapT > 0 ? p.swapT * .8 : 0, run = p.sprint ? 1 : 0, a = p.ads;
  // balanço: a arma atrasa um pouco quando a mira vira, respira parada e afunda ao cair no chão
  const dyaw = angD(p.yaw, p.lyaw === undefined ? p.yaw : p.lyaw), dpi = p.pitch - (p.lpitch === undefined ? p.pitch : p.lpitch); p.lyaw = p.yaw; p.lpitch = p.pitch;
  const kk = Math.min(1, dt * 10); p.swx = (p.swx || 0) + (clamp(-dyaw * 2.2, -.08, .08) - (p.swx || 0)) * kk; p.swy = (p.swy || 0) + (clamp(-dpi * 2.2, -.06, .06) - (p.swy || 0)) * kk;
  if (p.ground && !p.wasG && (p.lvy || 0) < -4) p.landT = .3; p.wasG = p.ground; p.lvy = p.vy; p.landT = Math.max(0, (p.landT || 0) - dt);
  const land = p.landT > 0 ? Math.sin(p.landT / .3 * Math.PI) * .05 : 0, br = Math.sin(t * 1.7) * .004 * (1 - a), sa = 1 - a * .85;
  vm.position.set(.22 * (1 - a) + (Math.cos(p.bob * .5) * .012 + p.swx * .5) * sa + run * .05 - rIn * .05,
    -.22 + .07 * a + (Math.abs(Math.sin(p.bob * .5)) * .012 + br + p.swy * .4) * sa - sw + rIn * .03 - run * .06 - land - (p.throwT > 0 ? .3 : 0),
    -.42 + p.kickBack + a * .06 + rIn * .06);
  vm.rotation.set(rIn * .32 + p.kickBack * 2 - run * .5 + p.swy * sa, rIn * .12 + run * .7 + p.swx * 1.5 * sa, -rIn * .6 + p.kickR * sa);
  // peças: pente sai e volta na recarga; ferrolho, corrediça e bomba correm depois do tiro
  if (vu.mag) { const m = vu.mag, p0 = m.userData.p0; let dy = 0, vis = true; if (p.rl > 0) { if (R > .15 && R < .42) dy = -Math.pow((R - .15) / .27, 2) * .5; else if (R >= .42 && R < .55) vis = false; else if (R >= .55 && R < .75) dy = -(1 - (R - .55) / .2) * .3; } m.position.y = p0.y + dy; m.visible = vis; }
  const cyc = p.cycT > 0 ? Math.sin((1 - p.cycT) * Math.PI) : 0, rack = p.rl > 0 && R > .78 && R < .92 ? Math.sin((R - .78) / .14 * Math.PI) : 0;
  if (vu.slide) vu.slide.position.z = vu.slide.userData.p0.z + Math.max(cyc, rack) * .06;
  if (vu.bolt) vu.bolt.position.z = vu.bolt.userData.p0.z + Math.max(W.snd === 4 ? cyc : cyc * .5, rack) * .08;
  if (vu.pump) vu.pump.position.z = vu.pump.userData.p0.z + Math.max(cyc, p.rl > 0 ? Math.abs(Math.sin(R * Math.PI * 6)) * .3 : 0) * .1;
  if (W.snd === 4 && p.cycT > 0) vm.rotation.z += cyc * .25; // sniper gira para puxar o ferrolho
  vm.visible = p.alive && !(W.scope && a > .7) && !p.onLadder && !p.zip;
  p.hg.visible = p.throwT > .2; if (p.hg.visible) p.hg.position.set(-.2, -.25 + (p.throwT - .2), -.5 - (.5 - p.throwT));
  vm.userData.flash.visible = p.flashT > 0 && vm.visible;
  p.sold.g.userData.flash.visible = p.flashT > 0;
  if (p.flashT > 0) { vm.userData.flash.material.rotation = Math.random() * 6.28; p.sold.g.userData.flash.material.rotation = Math.random() * 6.28; }
  p.flashT -= dt;
  if (p.remote) { if (p.vpos.distanceTo(p.pos) > 3) p.vpos.copy(p.pos); else p.vpos.lerp(p.pos, 1 - Math.exp(-dt * 25)); }
  p.sold.g.position.copy(p.remote ? p.vpos : p.pos); if (p.alive) p.sold.g.rotation.y = p.yaw;
  p.sold.g.userData.mk.position.y = 2.35 + Math.sin(t * 4) * .06;
}
let miniT = 0;
function drawHUD(p, dt) {
  const H = HUD[p.i], W = WEAP[p.cur], st = p.w[p.cur] || { mag: 0, res: 0 };
  const hp = Math.max(0, Math.round(p.hp)), ar = Math.round(p.ar);
  setTxt(H, 'hpn', H.hpn, ar > 0 ? `${hp} <small>+${ar}</small>` : String(hp), true);
  if (H.cache.hpw !== hp) { H.cache.hpw = hp; H.hpb.style.width = hp + '%'; H.hp.classList.toggle('low', hp <= 30); }
  if (H.cache.arw !== ar) { H.cache.arw = ar; H.arb.style.width = ar + '%'; H.ar.style.opacity = ar > 0 ? 1 : 0; }
  setTxt(H, 'wn', H.wn, p.rl > 0 ? 'RECARREGANDO…' : W.name);
  setTxt(H, 'am', H.am, `${st.mag} <small>/ ${st.res}</small>`, true);
  setTxt(H, 'gr', H.gr, '💣 ' + p.gren);
  setTxt(H, 'pose', H.pose, p.zip ? 'TIROLESA' : p.onLadder ? 'ESCADA' : p.slideT > 0 ? 'DESLIZANDO' : p.sprint ? 'CORRENDO' : p.crouch ? 'AGACHADO' : '');
  setTxt(H, 'hint', H.hint, p.hint || '');
  const rtt = NET.role === 'tv' ? p.rtt : ONL.rtt();
  const net = NET.role !== 'tv' ? (rtt ? `${rtt} ms` : '') : p.connected ? (rtt ? `${rtt} ms` : '') : (testMode && p.i === 0 ? 'teclado' : '');
  setTxt(H, 'net', H.net, net); if (H.cache.netc !== (rtt > 120)) { H.cache.netc = rtt > 120; H.net.classList.toggle('bad', rtt > 120); }
  p.hitT -= dt; p.hurtT -= dt; p.noteT -= dt;
  H.hit.style.opacity = p.hitT > 0 ? 1 : 0; H.hit.classList.toggle('head', !!p.headHit);
  H.dmg.style.opacity = p.hurtT > 0 ? Math.min(1, p.hurtT * 2) : 0; H.dmg.style.transform = `rotate(${p.dmgA}rad)`;
  const low = p.alive ? Math.max(0, (45 - hp) / 45) : 0;
  const vg = Math.max(low * .55, p.hurtT > 0 ? p.hurtT * .5 : 0).toFixed(2);
  if (H.cache.vg !== vg) { H.cache.vg = vg; H.vign.style.boxShadow = `inset 0 0 160px 40px rgba(200,0,0,${vg})`; }
  setTxt(H, 'note', H.note, p.note); H.note.style.opacity = p.noteT > 0 ? 1 : 0; H.note.classList.toggle('big', !!p.noteBig);
  const scoped = !!(W.scope && p.ads > .7 && p.alive);
  H.scope.classList.toggle('on', scoped);
  H.cross.style.opacity = p.alive && !scoped && !p.sprint && !p.zip && !REAL ? (p.ads > .5 ? .6 : 1) : 0;
  H.mini.style.display = REAL ? 'none' : '';
  H.cross.style.transform = `scale(${(1 + (p.inp.f ? .25 : 0) + Math.min(1, p.vel.length() / CFG.speed) * .3) * (p.ads > .5 ? .6 : 1)})`;
  H.cross.classList.toggle('af', !!p.afOn);
  let m = '';
  if (state === 'countdown') m = `${Math.max(1, Math.floor(countT))}<small>${pausedFrom ? 'voltando à partida' : mode === 'coop' ? 'os zumbis estão vindo' : 'prepare-se'}</small>`;
  else if (state === 'paused' && NET.role !== 'tv') m = 'PAUSADO<small>aguardando o outro jogador voltar</small>';
  else if (state === 'paused' && mode === 'coop') m = 'PAUSADO<small>aguardando um jogador reconectar</small>';
  else if (!p.alive && state === 'play') m = mode === 'coop' ? `CAIU<small>volta em ${Math.max(1, Math.ceil(p.rt))} s ou na próxima onda</small>` : `ABATIDO<small>renascendo em ${Math.max(1, Math.ceil(p.rt))}</small>`;
  setTxt(H, 'msg', H.msg, m, true); H.msg.classList.toggle('on', !!m); H.msg.classList.toggle('dead', !p.alive && state === 'play');
  H.disc.classList.toggle('on', NET.role === 'tv' && mode === 'vs' && (state === 'paused' || state === 'countdown') && !p.connected && !testMode);
}
/* ================= modo online =================
   Quem cria a sala (host) roda o jogo de verdade: vida, dano, zumbis, itens, placar.
   O convidado (client) desenha o mesmo mapa no aparelho dele, mexe o próprio boneco e atira
   na hora (sem esperar a rede); o host confere os tiros e manda o estado do mundo ~30 vezes/s. */
const ONL = (() => {
  const SCREENS = ['menu', 'online', 'olobby'];
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const lerpAng = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * k; };
  let cpeer = null, conn = null, connected = false, connecting = false, lastHost = 0, rtt = 0, fails = 0, retryT = 0, connT = 0, closed = false;
  let seq = 0, lastN = 0, sendLast = 0, prevKey = '', snapAt = 0, wseq = 0, firstSnap = true;
  let mouseF = false, mouseA = false, locked = false, wheelT = 0;
  let cid = '';
  try { cid = sessionStorage.getItem('as-cid') || ''; if (!cid) { cid = Math.random().toString(36).slice(2, 10); sessionStorage.setItem('as-cid', cid); } } catch (_) { cid = Math.random().toString(36).slice(2, 10); }
  const msens = () => +(store('as-ms') || 1);

  function screen(id) { SCREENS.forEach(s => $(s).classList.toggle('hide', s !== id)); if (id) setTimeout(() => { const b = $(id).querySelector('[autofocus],button:not(.hide)'); if (b && !isTouch) b.focus(); }, 30); }
  function bodyMode() { document.body.classList.add('online', isTouch ? 'touch' : 'pc'); }
  function setupLocal(p) {
    p.local = true; p.connected = true; p.rawAim = !isTouch; p.seen = null; p.remote = false;
    p.opt = { af: isTouch && !!TC.cfg.af, aa: isTouch ? +TC.cfg.aa : 0 };
  }
  function gesture() { // tela cheia, celular deitado e tela sempre acesa (precisa de um toque do usuário)
    audio();
    if (isTouch) {
      const d = document.documentElement;
      try { const r = (d.requestFullscreen ? d.requestFullscreen({ navigationUI: 'hide' }) : d.webkitRequestFullscreen && d.webkitRequestFullscreen()); if (r && r.catch) r.catch(() => { }); } catch (_) { }
      try { const so = window.screen.orientation; if (so && so.lock) so.lock('landscape').catch(() => { }); } catch (_) { }
      TC.gyro();
    }
    try { if ('wakeLock' in navigator) navigator.wakeLock.request('screen').catch(() => { }); } catch (_) { }
  }

  /* ---------- entrar ---------- */
  function startTV() { NET.role = 'tv'; tvStarted = true; screen(null); $('lobby').classList.remove('hide'); startPeer(); }
  function startHost() {
    gesture(); NET.role = 'host'; NET.me = 0; bodyMode();
    setupLocal(P[0]); P[1].remote = true; P[1].connected = false; P[1].local = false;
    room = ''; screen('olobby'); upd(); startPeer();
  }
  function startClient(code) {
    gesture(); NET.role = 'client'; NET.me = 1; bodyMode();
    setupLocal(P[1]); P[0].local = false; P[0].connected = false;
    room = code; screen('olobby'); upd(); connect(true);
  }
  function roomReady() {
    const url = onlineURL();
    $('oCode').textContent = room; $('oQr').innerHTML = qrSVG(url); $('oLink').textContent = url.replace(/^https?:\/\//, '');
    $('jq').innerHTML = qrSVG(url); $('join').querySelector('b').textContent = 'SALA ' + room;
    upd();
  }
  async function share() {
    const url = onlineURL(), txt = `Bora jogar Arena Split! Sala ${room}`;
    try { if (navigator.share) { await navigator.share({ title: 'Arena Split', text: txt, url }); return; } } catch (_) { return; }
    try { await navigator.clipboard.writeText(url); toast('Link copiado'); } catch (_) { prompt('Copie o link da sala:', url); }
  }
  function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('on'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 1800); }

  /* ---------- sala (lobby online) ---------- */
  function upd() {
    if (NET.role === 'tv') return;
    const me = P[NET.me], o = P[1 - NET.me], host = NET.role === 'host';
    $('oCode').textContent = room || '…';
    $('oShare').classList.toggle('hide', !host); $('oQrBox').classList.toggle('hide', !host);
    const st = (p, isMe) => isMe ? (p.ready ? 'VOCÊ · PRONTO ✓' : 'VOCÊ') : (p.connected ? (p.ready ? 'PRONTO ✓' : 'CONECTADO') : (host ? 'AGUARDANDO…' : 'CONECTANDO…'));
    [0, 1].forEach(i => { const isMe = i === NET.me; $('os' + i).textContent = isMe && !host && !connected ? 'CONECTANDO…' : st(P[i], isMe); $('oc' + i).classList.toggle('ok', isMe ? (host || connected) : P[i].connected); $('oc' + i).classList.toggle('rd', P[i].ready); });
    $('oReady').textContent = me.ready ? 'PRONTO ✓ (cancelar)' : 'ESTOU PRONTO';
    $('oReady').classList.toggle('ready', !!me.ready);
    $('oReady').disabled = !host && !connected;
    $('oStart').classList.toggle('hide', !host);
    $('oStart').disabled = !canPlay();
    $('oHint').textContent = mode === 'coop'
      ? (o.connected ? 'Os dois prontos e a partida começa. Dá para jogar sozinho também.' : host ? 'Dá para começar sozinho; o amigo pode entrar no meio da partida pelo link.' : 'Aguardando a sala…')
      : (o.connected ? 'Os dois prontos e a partida começa.' : host ? 'Mande o link ou o código para o outro jogador.' : 'Conectando à sala…');
    const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    $('oCtrl').innerHTML = isTouch ? 'Polegar esquerdo anda (empurre para cima para <b>correr</b>), direito mira. Ajuste os botões em <b>⚙ AJUSTES</b>.' + (ios && !navigator.standalone ? '<br>No iPhone, para jogar em tela cheia: <b>Compartilhar → Adicionar à Tela de Início</b> e abra pelo ícone.' : '')
      : '<b>WASD</b> anda · <b>Shift</b> corre · <b>mouse</b> mira · <b>clique</b> atira · <b>botão direito</b> mira com zoom · <b>Espaço</b> pula · <b>C</b> agacha · <b>R</b> recarrega · <b>Q</b> troca arma · <b>G</b> granada';
  }
  function toggleReady() {
    if (NET.role === 'host') { P[0].ready = !P[0].ready; updLobby(); checkStart(); broadcast(); }
    else if (connected) { P[1].ready = !P[1].ready; sendMsg({ t: 'ready', v: P[1].ready }); upd(); }
  }
  function pickMap(id) {
    if (state !== 'lobby') return;
    if (NET.role === 'host') setMap(id); else if (connected) sendMsg({ t: 'map', id });
  }
  function pickMode(m) {
    if (state !== 'lobby') return;
    if (NET.role === 'host') setMode(m); else if (connected) { sendMsg({ t: 'mode', m }); }
  }
  function again() { if (NET.role === 'host') { if (state === 'end') startCountdown(false); } else sendMsg({ t: 'again' }); }
  function backToRoom() { if (NET.role === 'host') { if (state === 'end') toLobby(); } else sendMsg({ t: 'lobby' }); }
  function leave() { try { if (cpeer) cpeer.destroy(); if (peer) peer.destroy(); } catch (_) { } location.href = baseURL; }

  /* ---------- convidado: conexão com o host ---------- */
  function cstatus(title, txt, final) {
    $('ostT').textContent = title; $('ostP').textContent = txt || '';
    $('ostat').classList.toggle('on', !!title && state !== 'lobby');
    $('olStat').textContent = title ? title + (txt ? ' — ' + txt : '') : '';
    $('ostBtn').classList.toggle('hide', !final);
    if (final) closed = true;
  }
  function newPeer() {
    if (cpeer) try { cpeer.destroy(); } catch (_) { }
    cpeer = new Peer({ debug: 1, config: ICE, pingInterval: 4000 });
    cpeer.on('open', open);
    cpeer.on('error', e => {
      connecting = false;
      if (e.type === 'peer-unavailable') {
        fails++;
        if (fails >= (firstSnap ? 4 : 8)) { cstatus(firstSnap ? 'SALA NÃO ENCONTRADA' : 'A SALA FOI FECHADA', firstSnap ? `Confira o código (${room}) e se quem criou a sala está com o jogo aberto.` : 'Quem criou a sala saiu do jogo.', true); return; }
        cstatus('CONECTANDO…', 'Procurando a sala ' + room + '…'); retry(1500); return;
      }
      cstatus('CONECTANDO…', 'Rede instável, tentando de novo…'); retry(1500, true);
    });
    cpeer.on('disconnected', () => setTimeout(() => { try { if (cpeer && !cpeer.destroyed && cpeer.disconnected) cpeer.reconnect(); } catch (_) { } }, 800));
  }
  function connect(fresh) {
    if (connected || closed) return;
    if (fresh || !cpeer || cpeer.destroyed) newPeer();
    else if (cpeer.disconnected) { try { cpeer.reconnect(); } catch (_) { newPeer(); } }
    else if (cpeer.open) open();
  }
  function retry(ms = 1500, fresh) { clearTimeout(retryT); retryT = setTimeout(() => { if (!connected) connect(fresh || fails >= 2); }, ms); }
  function open() {
    if (connecting || closed) return; connecting = true;
    if (conn) try { conn.close(); } catch (_) { }
    const c = conn = cpeer.connect(ONPREFIX + room, { metadata: { on: 1, id: cid }, serialization: 'json', reliable: false });
    clearTimeout(connT);
    connT = setTimeout(() => { if (conn === c && !connected) { connecting = false; fails++; try { c.close(); } catch (_) { } conn = null; cstatus('CONECTANDO…', fails >= 2 ? 'Tentando outro caminho de rede…' : 'Procurando a sala ' + room + '…'); retry(500, fails >= 2); } }, 8000);
    c.on('open', () => {
      if (conn !== c) return;
      connecting = false; connected = true; fails = 0; lastHost = performance.now(); clearTimeout(connT); lastN = 0;
      P[0].connected = true; cstatus('', ''); store('as-on-last', room);
      try { history.replaceState(null, '', '?sala=' + room); } catch (_) { }
      sendMsg({ t: 'cfg', af: P[1].opt.af, aa: P[1].opt.aa }); upd();
      const pc = c.peerConnection;
      if (pc && pc.addEventListener) pc.addEventListener('iceconnectionstatechange', () => { if (conn === c && (pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed')) lost(); });
    });
    c.on('data', onHost);
    c.on('close', () => { if (conn === c || conn === null) { connecting = false; if (connected) lost(); else retry(800); } });
    c.on('error', () => { if (conn === c) { connecting = false; if (connected) lost(); else retry(1000); } });
  }
  function lost(msg) {
    if (!connected && !conn) return;
    connected = false; P[0].connected = false; const c = conn; conn = null; try { c && c.close(); } catch (_) { }
    cstatus('RECONECTANDO…', msg || 'A conexão caiu. Tentando voltar sozinho…'); upd(); retry(600);
  }
  function sendMsg(m) { if (conn && conn.open) try { conn.send(m); } catch (_) { } }
  function sendFall(d) { sendMsg({ t: 'fall', d: r2(d), n: P[NET.me].spawnN }); }
  addEventListener('online', () => { if (NET.role === 'client' && !connected) connect(true); });
  document.addEventListener('visibilitychange', () => { if (NET.role === 'client' && document.visibilityState === 'visible' && (!connected || performance.now() - lastHost > 2500)) { if (connected) lost(); else connect(true); } });

  function onHost(m) {
    lastHost = performance.now();
    if (!m) return;
    if (m.t === 'p') { sendMsg({ t: 'P', ts: m.ts }); return; }
    if (m.t === 'w') { world(m); return; }
    if (m.t === 'full') { closed = true; cstatus('SALA CHEIA', 'Já tem outro jogador nessa sala.', true); try { conn && conn.close(); } catch (_) { } return; }
    if (m.t === 'v') localVib(m.p);
  }

  /* ---------- host: estado do mundo para o convidado ---------- */
  const plFlags = p => (p.alive ? 1 : 0) | (p.active ? 2 : 0) | (p.crouch ? 4 : 0) | (p.ground ? 8 : 0) | (p.sprint ? 16 : 0) | (p.zip ? 32 : 0) | (p.onLadder ? 64 : 0) | (p.slideT > 0 ? 128 : 0) | (p.inv > 0 ? 256 : 0) | (p.firedT > 0 ? 512 : 0) | (p.ads > .5 ? 1024 : 0);
  const plArr = p => [r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), r3(p.yaw), r3(p.pitch), plFlags(p), r2(p.vel.x), r2(p.vel.y), r2(p.eyeH), p.kills, p.deaths, p.zk, p.shots, p.hits, p.heads, p.spawnN];
  function sendWorld() {
    const g = P[1]; if (!g.conn || !g.conn.open) { EVQ.length = 0; return; }
    const st = g.w[g.cur] || { mag: 0, res: 0 };
    const z = [];
    ZOMB.forEach((q, i) => { if (q.alive || q.dying > 0) z.push([i, r2(q.pos.x), r2(q.pos.y), r2(q.pos.z), r2(q.yaw), q.type === 'b' ? 2 : q.type === 'r' ? 1 : 0, (q.alive ? 1 : 0) | (q.climb ? 2 : 0) | (q.dying > 0 ? 4 : 0), q.atk > .7 ? r2(q.atk) : 0, r2(q.speed), r2(q.dying)]); });
    const m = {
      t: 'w', n: ++wseq, st: state, mode, mp: MAPID, re: REAL ? 1 : 0, ct: r2(countT), tm: r2(matchT), pf: pausedFrom ? 1 : 0, wv: wave, ts: toSpawn, it: r2(interT),
      rd: [P[0].ready ? 1 : 0, P[1].ready ? 1 : 0],
      pl: [plArr(P[0]), plArr(P[1])],
      me: [Math.max(0, Math.round(g.hp)), Math.round(g.ar), ORDER.indexOf(g.cur), st.mag, st.res, g.gren, r2(Math.max(0, g.rl)), r2(Math.max(0, g.swapT)), r2(Math.max(0, g.throwT)), g.shots, r2(Math.max(0, g.rt)), g.rtt],
      z, g: GRENS.map(q => q.on ? [r2(q.pos.x), r2(q.pos.y), r2(q.pos.z)] : 0),
      b: BARRELS.map(q => q.alive ? 1 : 0).join(''), c: CRATES.map(q => q.alive ? 1 : 0).join(''), pr: PH ? PH.netOut() : null,
      pk: PICK.map(q => q.active ? 1 : 0).join(''), dr: PICK.slice(BASEPICK).map(q => [q.type, r2(q.x), r2(q.y), r2(q.z)]),
      ev: EVQ.splice(0)
    };
    try { g.conn.send(m); } catch (_) { }
  }

  /* ---------- convidado: aplica o estado que veio do host ---------- */
  function world(m) {
    if (Array.isArray(m.ev)) m.ev.forEach(ev => { try { runEv(ev); } catch (_) { } });
    if (m.n <= lastN && lastN - m.n < 100000) return; // chegou atrasado (canal sem ordem)
    lastN = m.n; snapAt = performance.now();
    if (m.mp && m.mp !== MAPID && MAPS[m.mp]) loadMap(m.mp); // quem criou a sala trocou o mapa
    if (!!m.re !== REAL) { REAL = !!m.re; realUI(); }
    const prev = state;
    if (m.mode !== mode) { mode = m.mode; modeUI(mode); }
    state = m.st; countT = m.ct; matchT = m.tm; pausedFrom = !!m.pf; wave = m.wv; toSpawn = m.ts; interT = m.it;
    P[0].ready = !!m.rd[0]; P[1].ready = !!m.rd[1];
    m.pl.forEach((a, i) => applyPl(P[i], a, i === NET.me));
    applyMe(P[NET.me], m.me);
    applyZ(m.z || []);
    (m.g || []).forEach((a, i) => { const q = GRENS[i]; if (!q) return; if (a) { if (!q.on) { q.pos.set(a[0], a[1], a[2]); q.m.position.copy(q.pos); } q.on = true; q.m.visible = true; q.tp = q.tp || V(0, 0, 0); q.tp.set(a[0], a[1], a[2]); } else { q.on = false; q.m.visible = false; } });
    const bits = (arr, s, f) => arr.forEach((q, i) => f(q, s[i] === '1'));
    bits(BARRELS, m.b || '', (q, al) => { q.alive = al; q.m.visible = al; q.o.off = !al; });
    bits(CRATES, m.c || '', (q, al) => { q.alive = al; q.m.visible = al; q.o.off = !al; });
    if (PH && m.pr) PH.netIn(m.pr);
    (m.dr || []).forEach((d, j) => {
      const i = BASEPICK + j;
      if (!PICK[i]) { addPick(d[0], d[1], d[3], d[2]); PICK[i].drop = 0; }
      const k = PICK[i]; if (k.x !== d[1] || k.z !== d[3] || k.y !== d[2]) { k.x = d[1]; k.y = d[2]; k.z = d[3]; k.mesh.position.set(k.x, k.y + .7, k.z); k.ring.position.set(k.x, k.y + .03, k.z); }
    });
    bits(PICK, m.pk || '', (q, al) => { q.active = al; q.mesh.visible = q.ring.visible = al; });
    if (prev !== state || firstSnap) onState(prev);
    firstSnap = false;
    if (state === 'lobby') upd();
  }
  function onState(prev) {
    if (state === 'lobby') { $('endS').classList.add('hide'); screen('olobby'); upd(); }
    else if (state === 'end') { showEnd(); }
    else hideScreens();
    if (state !== 'lobby') $('ostat').classList.toggle('on', !connected && !!$('ostT').textContent);
  }
  function applyPl(p, a, isMe) {
    const f = a[5], alive = !!(f & 1), sn = a[15];
    p.active = !!(f & 2); p.kills = a[9]; p.deaths = a[10]; p.zk = a[11]; p.shots = a[12]; p.hits = a[13]; p.heads = a[14];
    p.inv = f & 256 ? 1 : 0;
    if (isMe) {
      if (sn !== p.spawnN) {
        p.spawnN = sn; p.pos.set(a[0], a[1], a[2]); p.yaw = a[3]; p.pitch = a[4]; p.vel.set(0, 0); p.vy = 0;
        p.crouch = false; p.zip = null; p.slideT = 0; p.onLadder = false; p.ground = true; p.eyeH = CFG.eye; p.adsT = false; p.ads = 0; p.rec = 0; p.pend = 0; p.pdx = p.pdy = 0; p.stun = 0;
        p.alive = alive; p.deadT = 0;
      } else if (p.alive && !alive) { p.alive = false; p.deadT = 0; p.adsT = false; p.ads = 0; p.zip = null; p.inp.f = false; }
      else if (!p.alive && alive) p.alive = true;
      return;
    }
    // o outro jogador: posição suavizada (com um pouco de previsão pela velocidade)
    p.tpos = p.tpos || V(0, 0, 0); p.sp0 = p.sp0 || V(0, 0, 0);
    p.sp0.set(a[0], a[1], a[2]); p.tyaw = a[3]; p.tpitch = a[4];
    if (sn !== p.spawnN) { p.spawnN = sn; p.pos.copy(p.sp0); p.tpos.copy(p.sp0); p.yaw = a[3]; p.pitch = a[4]; p.deadT = 0; p.sold.g.rotation.set(0, 0, 0); }
    if (p.alive && !alive) p.deadT = 0;
    p.alive = alive; p.crouch = !!(f & 4); p.ground = !!(f & 8); p.sprint = !!(f & 16); p.zip = f & 32 ? 1 : null; p.onLadder = !!(f & 64);
    p.slideT = f & 128 ? .1 : 0; p.firedT = f & 512 ? 1 : 0; p.ads = f & 1024 ? 1 : 0;
    p.vel.set(a[6], a[7]); p.eyeH = a[8];
  }
  function applyMe(p, a) {
    if (!a) return;
    p.hp = a[0]; p.ar = a[1];
    const cur = ORDER[a[2]] || 'rifle';
    if (cur !== p.cur) { p.cur = cur; ORDER.forEach(n => p.vm[n].visible = n === cur); p.pend = 0; }
    const sh = a[9];
    if (sh < p.shotsS) p.pend = 0; else p.pend = Math.max(0, p.pend - (sh - p.shotsS));
    p.shotsS = sh;
    if (p.pend > 0 && performance.now() - p.pendT > 900 + rtt) p.pend = 0;
    const w = p.w[cur] || (p.w[cur] = { mag: 0, res: 0 });
    w.mag = Math.max(0, a[3] - p.pend); w.res = a[4];
    p.gren = a[5]; p.rl = a[6]; p.swapT = a[7]; p.throwT = a[8]; p.rt = a[10]; rtt = a[11] || rtt;
  }
  function applyZ(list) {
    const seen = new Set();
    list.forEach(e => {
      const z = ZOMB[e[0]]; if (!z) return; seen.add(z);
      const fl = e[6], alive = !!(fl & 1);
      z.tp = z.tp || V(0, 0, 0); z.tp.set(e[1], e[2], e[3]); z.ty = e[4];
      if (alive && !z.alive) { // apareceu (ou a vaga foi reaproveitada)
        const type = ['n', 'r', 'b'][e[5]] || 'n';
        z.type = type; z.scale = type === 'b' ? 1.4 : type === 'r' ? .92 : 1; z.g.scale.setScalar(z.scale);
        z.pos.copy(z.tp); z.yaw = e[4]; z.dying = 0; z.g.rotation.set(0, 0, 0); z.g.visible = true;
      }
      if (!alive && z.alive) { z.pos.copy(z.tp); z.dying = Math.max(.1, e[9] || 1.6); }
      z.alive = alive; z.climb = !!(fl & 2); z.speed = e[8] || 2;
      if (e[7] > 0) z.atk = e[7];
    });
    ZOMB.forEach(z => { if (!seen.has(z) && (z.alive || z.dying > 0)) { z.alive = false; z.dying = 0; z.g.visible = false; z.pos.set(0, -50, 0); z.g.position.copy(z.pos); } });
  }
  function runEv(e) {
    const me = P[NET.me];
    switch (e[0]) {
      case 'tr': tracer(V(e[1], e[2], e[3]), V(e[4], e[5], e[6])); break;
      case 'sp': spark(V(e[1], e[2], e[3]), e[4], e.length >= 8 ? V(e[5], e[6], e[7]) : null); break;
      case 'db': debris(V(e[1], e[2], e[3]), e[4], e[5], e[6], [e[7], e[8], e[9]]); break;
      case 'bm': { const v = V(e[1], e[2], e[3]); boomFx(v, e[4]); shakeFrom(me, v); break; }
      case 'sa': sfxAt(e[1], V(e[2], e[3], e[4]), e[5]); break;
      case 'sm': case 'sf': sfx(e[1], e[2]); break;
      case 'nt': note(me, e[1], e[2]); break;
      case 'dn': dmgNum(me, e[1], e[2]); break;
      case 'fd': feed(e[1]); break;
      case 'hu': me.hurtT = .6; me.dmgA = e[1]; flinch(me, 20); break;
      case 'kb': if (me.alive) impulse(me, e[1], e[2], e[3] === null ? undefined : e[3], e[4] === null ? undefined : e[4]); break;
      case 'fr': if (P[e[1]]) { P[e[1]].flashT = .05; muzzleFx(P[e[1]]); } break;
      case 'vb': localVib(e[1]); break;
    }
  }

  /* ---------- convidado: jogo rodando no aparelho ---------- */
  function clientFrame(dt, now) {
    const me = P[NET.me], o = P[1 - NET.me];
    if (connected) { const quiet = now - lastHost; if (quiet > 6000) lost('Sem resposta de quem criou a sala. Reconectando…'); }
    clientStep(me, dt, now);
    // outro jogador
    if (o.tpos) {
      const e = Math.min(.1, (now - snapAt) / 1000);
      o.tpos.set(o.sp0.x + o.vel.x * e, o.sp0.y, o.sp0.z + o.vel.y * e);
      const k = 1 - Math.exp(-dt * 18);
      if (o.pos.distanceTo(o.tpos) > 4) o.pos.copy(o.tpos); else o.pos.lerp(o.tpos, k);
      o.yaw = lerpAng(o.yaw, o.tyaw, k); o.pitch += (o.tpitch - o.pitch) * k;
      if (!o.alive) { o.deadT += dt; o.sold.g.rotation.x = -Math.min(1, o.deadT * 3) * Math.PI / 2; o.sold.g.visible = o.active && o.deadT <= 1.2; }
      else { o.sold.g.rotation.x = 0; o.sold.g.visible = o.active; }
      syncAnim(o, o.zip ? 0 : Math.hypot(o.vel.x, o.vel.y), dt);
    }
    // zumbis
    const kz = 1 - Math.exp(-dt * 14);
    for (const z of ZOMB) {
      if (z.dying > 0) {
        z.dying -= dt; z.g.rotation.x = -Math.min(1, (1.6 - z.dying) * 3) * Math.PI / 2;
        z.g.position.set(z.pos.x, z.dying < .5 ? z.pos.y - (.5 - z.dying) * 1.5 : z.pos.y, z.pos.z);
        if (z.dying <= 0) { z.g.visible = false; z.pos.set(0, -50, 0); z.g.position.copy(z.pos); }
        continue;
      }
      if (!z.alive || !z.tp) continue;
      if (z.pos.distanceTo(z.tp) > 3) z.pos.copy(z.tp); else z.pos.lerp(z.tp, kz);
      z.yaw = lerpAng(z.yaw, z.ty, kz);
      z.bob += dt * z.speed * 2.6; z.atk -= dt;
      const sw = z.climb ? 0 : Math.sin(z.bob) * .5, at = z.atk > .7 ? Math.sin((1 - z.atk) * 12) * .6 : 0;
      z.legL.rotation.x = sw; z.legR.rotation.x = -sw;
      z.armL.rotation.x = z.climb ? 2.6 + Math.sin(z.bob * 2) * .4 : 1.45 + sw * .2 + at; z.armR.rotation.x = z.climb ? 2.6 - Math.sin(z.bob * 2) * .4 : 1.45 - sw * .2 + at;
      z.g.position.set(z.pos.x, z.pos.y + Math.abs(Math.sin(z.bob)) * .05, z.pos.z); z.g.rotation.y = z.yaw;
    }
    // granadas
    GRENS.forEach(q => { if (!q.on || !q.tp) return; if (q.pos.distanceTo(q.tp) > 3) q.pos.copy(q.tp); else q.pos.lerp(q.tp, 1 - Math.exp(-dt * 20)); q.m.position.copy(q.pos); q.m.rotation.x += dt * 8; q.m.rotation.z += dt * 5; });
  }
  function clientStep(p, dt, now) {
    if (state !== 'play' || !p.active || !connected) { p.pdx = p.pdy = 0; if (p.seen) Object.assign(p.seen, p.ctr); p.inp.f = false; return; }
    if (!p.alive) { p.deadT += dt; p.pdx = p.pdy = 0; if (p.seen) Object.assign(p.seen, p.ctr); return; }
    const W = WEAP[p.cur];
    p.firedT -= dt; p.stun -= dt; p.lockT -= dt;
    p.rec *= Math.exp(-dt * (p.inp.f ? 3 : 9));
    p.rl = Math.max(0, p.rl - dt); p.swapT = Math.max(0, p.swapT - dt); p.throwT = Math.max(0, p.throwT - dt);
    const crouchPressed = edge(p, 'c');
    adsStep(p, dt);
    const lag = rtt / 1000;
    if (edge(p, 'r')) { const st = p.w[p.cur]; if (st && st.mag < W.mag && st.res > 0) p.lockT = Math.max(p.lockT, lag + .15); }
    if (edge(p, 's')) p.lockT = Math.max(p.lockT, .35 + lag);
    if (edge(p, 'g') && p.gren > 0) p.lockT = Math.max(p.lockT, .5 + lag);
    const jumpPressed = edge(p, 'j');
    aimStep(p, dt, W);
    const onZip = moveStep(p, dt, jumpPressed, crouchPressed);
    if (!onZip) autoFire(p, dt);
    clientFire(p, W, dt);
    syncAnim(p, onZip ? 0 : Math.hypot(p.vel.x, p.vel.y), dt);
    const o = P[1 - p.i]; // não atravessa o outro jogador
    if (o.alive && o.active) { const dx = p.pos.x - o.pos.x, dz = p.pos.z - o.pos.z, d = Math.hypot(dx, dz), m = CFG.r * 2; if (d < m && d > 1e-4 && Math.abs(p.pos.y - o.pos.y) < 1.7) { p.pos.x += dx / d * (m - d); p.pos.z += dz / d * (m - d); } }
  }
  function clientFire(p, W, dt) {
    p.cd -= dt;
    const trig = p.inp.f || p.afOn, st = p.w[p.cur];
    if (trig && p.cd <= 0 && p.rl <= 0 && p.swapT <= 0 && p.throwT <= 0 && p.lockT <= 0 && !p.onLadder && (W.auto || !p.prevF)) {
      if (st && st.mag > 0) shootLocal(p, W, st); else p.cd = .25; // sem bala: o host recarrega sozinho
    }
    p.prevF = trig;
  }
  function shootLocal(p, W, st) {
    st.mag--; p.pend++; p.pendT = performance.now(); p.cd = W.rate; p.flashT = .05; p.sprint = false; p.firedT = 2;
    sfx('shot' + W.snd, W.snd === 4 ? 1 : .85); muzzleFx(p); if (W.pel === 1 || W.snd === 2) ejectShell(p);
    const res = castShot(p, W);
    shotKick(p, W);
    let hit = false, head = false, dmg = 0;
    const list = res.map(h => {
      const e = [r2(h.end.x), r2(h.end.y), r2(h.end.z), 0, 0, 0, 0];
      const u = h.u; if (!u) return e;
      e[5] = u.head ? 1 : u.leg ? 2 : 0; e[6] = r2(h.dist);
      let counts = false;
      if (u.pl !== undefined) { e[3] = 1; e[4] = u.pl; counts = P[u.pl].inv <= 0; }
      else if (u.z) { e[3] = 2; e[4] = ZOMB.indexOf(u.z); counts = true; }
      else if (u.barrel) { e[3] = 3; e[4] = BARRELS.indexOf(u.barrel); }
      else if (u.crate) { e[3] = 4; e[4] = CRATES.indexOf(u.crate); }
      else if (u.prop) { e[3] = 6; e[4] = u.prop.i; }
      else if (u.rag) { e[3] = 0; }
      else { e[3] = 5; if (h.n) e.push(r2(h.n.x), r2(h.n.y), r2(h.n.z)); }
      if (counts) { dmg += hitDmg(W, p.cur, u, h.dist || 0) * (h.pm || 1); head = head || !!u.head; hit = true; }
      if (e[3] !== 5 && h.pm < 1) e[7] = r2(h.pm);
      return e;
    });
    if (hit) { p.hitT = .18; p.headHit = head; sfx(head ? 'head' : 'hit'); dmgNum(p, dmg, head); localVib(18); } else localVib(W.snd === 4 ? 40 : 8);
    sendMsg({ t: 'f', w: ORDER.indexOf(p.cur), n: p.spawnN, h: list });
  }
  function clientSend(now) {
    if (!connected || !conn || !conn.open || now - sendLast < 15) return;
    const p = P[NET.me], c = p.ctr;
    const fl = (p.inp.f ? 1 : 0) | (p.inp.sp ? 2 : 0) | (p.inp.ah ? 4 : 0) | (p.crouch ? 8 : 0) | (p.ground ? 16 : 0) | (p.sprint ? 32 : 0) | (p.onLadder ? 64 : 0) | (p.zip ? 128 : 0) | (p.slideT > 0 ? 256 : 0) | (p.ads > .5 ? 512 : 0) | (p.afOn ? 1024 : 0);
    const pkt = [0, r3(p.inp.mx), r3(p.inp.my), fl, r3(p.yaw), r3(p.pitch), c.j, c.r, c.s, c.c, c.a, c.g, r2(p.pos.x), r2(p.pos.y), r2(p.pos.z), r2(p.vel.x), r2(p.vel.y), r2(p.vy), 0, p.spawnN, r2(p.eyeH)];
    const key = pkt.join(',');
    if (key === prevKey && now - sendLast < 200) return;
    prevKey = key; sendLast = now; pkt[0] = ++seq;
    try { conn.send(pkt); } catch (_) { }
  }

  /* ---------- controles do aparelho ---------- */
  function input(dt) {
    const p = P[NET.me]; if (!p) return;
    const playing = state === 'play' || state === 'countdown', inMatch = playing || state === 'paused';
    TC.show(isTouch && inMatch && !overlayOpen());
    if (isTouch) {
      const I = TC.inp; TC.adsOn = p.ads > .5;
      p.inp.mx = I.mx; p.inp.my = I.my; p.inp.sp = I.sp; p.inp.f = I.f; p.inp.ah = I.ah;
      p.pdx += I.dx; p.pdy += I.dy; I.dx = I.dy = 0;
      p.ctr.j = I.j; p.ctr.r = I.r; p.ctr.s = I.s; p.ctr.c = I.c; p.ctr.a = I.a; p.ctr.g = I.g;
      TC.lit('ads', p.ads > .5); TC.lit('crouch', p.crouch);
    } else {
      const k = KEYS, on = locked && inMatch;
      p.inp.mx = on ? (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0) : 0;
      p.inp.my = on ? (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0) : 0;
      p.inp.sp = on && !!(k.ShiftLeft || k.ShiftRight); p.inp.f = on && mouseF; p.inp.ah = on && mouseA;
      if (on) [['Space', 'j'], ['KeyR', 'r'], ['KeyQ', 's'], ['KeyC', 'c'], ['KeyE', 'a'], ['KeyG', 'g']].forEach(([key, c]) => { if (k[key] && !p['_' + key]) p.ctr[c]++; p['_' + key] = k[key]; });
    }
    if (!p.seen) p.seen = Object.assign({}, p.ctr);
    if (locked && !inMatch) { try { document.exitPointerLock(); } catch (_) { } }
    // tela de "clique para jogar" (PC) e "gire o celular"
    const lo = !isTouch && inMatch && !locked && !overlayOpen(true), pz = state === 'paused';
    $('lockOv').classList.toggle('on', lo); document.body.classList.toggle('lockon', lo);
    if (lo && $('lockOv').dataset.pz !== String(pz)) { $('lockOv').dataset.pz = pz; $('lockT').textContent = pz ? 'PAUSADO' : 'CLIQUE PARA JOGAR'; $('lockSub').textContent = pz ? 'Aguardando o outro jogador voltar.' : ''; }
    $('gearOn').classList.toggle('on', inMatch);
    $('rot').classList.toggle('on', isTouch && innerHeight > innerWidth && state !== 'lobby' && state !== 'end');
  }
  const overlayOpen = skipLock => $('opts').classList.contains('on') || $('ostat').classList.contains('on') || $('hudEd').classList.contains('on') || (!skipLock && $('lockOv').classList.contains('on'));
  function lock() { if (isTouch || NET.role === 'tv') return; audio(); const c = renderer.domElement; try { const r = c.requestPointerLock({ unadjustedMovement: true }); if (r && r.catch) r.catch(() => { try { c.requestPointerLock(); } catch (_) { } }); } catch (_) { try { c.requestPointerLock(); } catch (_) { } } }
  document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === renderer.domElement; if (!locked) mouseF = mouseA = false; });
  addEventListener('mousemove', e => {
    if (!locked || NET.role === 'tv') return;
    const p = P[NET.me], k = .0022 * msens();
    p.pdx += e.movementX * k; p.pdy += e.movementY * k * (TC.cfg.inv ? -1 : 1);
  });
  addEventListener('mousedown', e => { if (!locked) return; if (e.button === 0) mouseF = true; if (e.button === 2) mouseA = true; });
  addEventListener('mouseup', e => { if (e.button === 0) mouseF = false; if (e.button === 2) mouseA = false; });
  addEventListener('contextmenu', e => { if (NET.role !== 'tv') e.preventDefault(); });
  addEventListener('wheel', e => { if (!locked) return; const t = performance.now(); if (t - wheelT > 180) { wheelT = t; P[NET.me].ctr.s++; } }, { passive: true });
  addEventListener('keydown', e => {
    if (NET.role === 'tv' || (e.target && /INPUT|TEXTAREA/.test(e.target.tagName))) return;
    const enter = e.code === 'Enter' || e.code === 'NumpadEnter';
    if (state === 'end' && enter) again();
    // ← → no menu: muda o botão em foco (controle remoto/teclado)
  });

  /* ---------- ajustes ---------- */
  function openOpts() {
    if (document.pointerLockElement) document.exitPointerLock();
    const c = TC.cfg;
    $('ms').value = msens(); $('sens').value = c.sens; $('adsS').value = c.adsS; $('aa').value = c.aa;
    ['inv', 'af', 'vibOn', 'fixStick', 'adsHold'].forEach(k => $(k).checked = !!c[k]);
    $('qSel').value = Q.auto ? 'auto' : Q.level; $('qSel').dataset.was = $('qSel').value;
    showVals(); $('optEnd').classList.toggle('hide', !(NET.role === 'host' && state !== 'lobby' && state !== 'end')); $('opts').classList.add('on');
  }
  function showVals() { ['ms', 'sens', 'adsS', 'aa'].forEach(k => $('v_' + k).textContent = (+$(k).value).toFixed(2) + 'x'); }
  function saveOpts() {
    store('as-ms', $('ms').value);
    if ($('qSel').value !== $('qSel').dataset.was) { GFX.setLevel($('qSel').value); toast('A qualidade muda quando abrir o jogo de novo'); }
    const c = TC.cfg; c.sens = +$('sens').value; c.adsS = +$('adsS').value; c.aa = +$('aa').value;
    ['inv', 'af', 'vibOn', 'fixStick', 'adsHold'].forEach(k => c[k] = $(k).checked);
    TC.saveCfg();
    const p = P[NET.me]; if (p && NET.role !== 'tv') { p.opt.af = isTouch && c.af; p.opt.aa = isTouch ? c.aa : 0; }
    $('opts').classList.remove('on');
  }

  /* ---------- botões e início ---------- */
  function boot() {
    const q = new URLSearchParams(location.search);
    $('goTV').onclick = startTV;
    $('goOn').onclick = () => { screen('online'); };
    $('mkRoom').onclick = startHost;
    const join = () => { const v = $('joinIn').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ''); if (v.length === 5) startClient(v); else { $('joinIn').classList.add('bad'); setTimeout(() => $('joinIn').classList.remove('bad'), 600); } };
    $('joinBtn').onclick = join;
    $('joinIn').addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
    $('joinIn').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase(); });
    $('onBack').onclick = () => screen('menu');
    $('tvBack').onclick = leave;
    $('olobby').querySelectorAll('[data-m]').forEach(el => el.onclick = () => pickMode(el.dataset.m));
    $('olobby').querySelectorAll('[data-map]').forEach(el => el.onclick = () => pickMap(el.dataset.map));
    $('olobby').querySelector('[data-real]').onclick = () => { if (state !== 'lobby') return; if (NET.role === 'host') setReal(!REAL); else if (connected) sendMsg({ t: 'real', v: !REAL }); };
    $('oReady').onclick = toggleReady;
    $('oStart').onclick = () => tryStart(true);
    $('oShare').onclick = share;
    $('oLeave').onclick = leave; $('optLeave').onclick = leave; $('ostBtn').onclick = leave; $('lockLeave').onclick = e => { e.stopPropagation(); leave(); };
    $('oOpts').onclick = openOpts; $('gearOn').onclick = openOpts; $('lockOpts').onclick = e => { e.stopPropagation(); openOpts(); };
    $('optSave').onclick = saveOpts;
    $('optEnd').onclick = () => { $('opts').classList.remove('on'); if (NET.role === 'host' && state !== 'lobby' && state !== 'end') endMatch(); };
    ['ms', 'sens', 'adsS', 'aa'].forEach(k => $(k).oninput = showVals);
    $('optHud').onclick = () => { $('opts').classList.remove('on'); $('hudFrame').src = 'c.html?edit=hud'; $('hudEd').classList.add('on'); };
    const closeEd = () => { $('hudEd').classList.remove('on'); $('hudFrame').src = 'about:blank'; TC.reload(); };
    $('hudClose').onclick = closeEd;
    addEventListener('message', e => { if (e.origin === location.origin && e.data === 'as-edit-done') closeEd(); });
    $('lockOv').onclick = lock;
    renderer.domElement.addEventListener('click', () => { if (NET.role !== 'tv' && !locked && state !== 'lobby' && state !== 'end') lock(); });
    $('endAgain').onclick = again; $('endRoom').onclick = backToRoom; $('endLeave').onclick = leave;
    // menu com setas (controle remoto)
    addEventListener('keydown', e => {
      const scr = SCREENS.find(s => !$(s).classList.contains('hide')); if (!scr || (e.target && e.target.tagName === 'INPUT')) return;
      const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!dir) return;
      const list = [...$(scr).querySelectorAll('button:not(.hide):not([disabled]),input')]; if (!list.length) return;
      const i = list.indexOf(document.activeElement); list[(i + dir + list.length) % list.length].focus(); e.preventDefault();
    });
    const sala = (q.get('sala') || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (sala.length === 5) { $('joinIn').value = sala; screen('online'); setTimeout(() => $('joinBtn').focus(), 40); $('joinBtn').classList.add('pulse'); }
    else if (q.has('tv') || q.has('s')) startTV();
    else screen('menu');
  }
  return { boot, screen, upd, roomReady, sendWorld, input, clientFrame, clientSend, sendFall, rtt: () => NET.role === 'host' ? P[1].rtt : rtt, get connected() { return connected; } };
})();

let last = performance.now(), sendT = 0, fpsAcc = 0, fpsN = 0, fpsT = 0, solo = -1, pingT = 0;
function layoutCams() {
  const w = innerWidth, h = innerHeight;
  P.forEach(p => { const hh = solo === p.i ? h : h / 2; p.cam.aspect = w / hh; p.cam.userData.base = p.cam.aspect > 3 ? 46 : p.cam.aspect > 2.2 ? 52 : 62; p.cam.fov = p.cam.userData.base; p.cam.updateProjectionMatrix(); });
}
function resize() { renderer.setPixelRatio(pixelRatio); renderer.setSize(innerWidth, innerHeight); layoutCams(); }
addEventListener('resize', resize); resize();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.05, (now - last) / 1000); last = now; const t = now / 1000;
  fpsAcc += dt; fpsN++; fpsT += dt;
  if (fpsT > 2.5) { const fps = fpsN / fpsAcc; if (fps < 42 && pixelRatio > .55) { pixelRatio = Math.max(.55, pixelRatio - .15); resize(); } fpsAcc = fpsN = fpsT = 0; }
  const host = NET.role !== 'client';
  // queda de conexão: 4 s sem nada do celular / do convidado
  P.forEach(p => { if (p.connected && !p.local && p.conn && now - p.last > 4000) { p.connected = false; try { p.conn.close(); } catch (_) { } p.conn = null; onConnChange(p, false); } });
  pingT -= dt; if (pingT <= 0) { pingT = 1; P.forEach(p => send(p, { t: 'p', ts: now })); if (state === 'lobby') updLobby(); }
  if (NET.role === 'tv') keyboardInput(P[0]); else ONL.input(dt);
  const ns = NET.role !== 'tv' ? NET.me : (mode === 'coop' && state !== 'lobby' && state !== 'end' && P.filter(p => p.active).length === 1) ? P.find(p => p.active).i : -1;
  if (ns !== solo) {
    solo = ns; layoutCams();
    P.forEach(p => { $('h' + p.i).classList.toggle('full', solo === p.i); $('h' + p.i).classList.toggle('off', solo >= 0 && solo !== p.i); });
    $('mid').style.display = solo >= 0 ? 'none' : ''; $('score').classList.toggle('solo', solo >= 0);
    if (NET.role === 'tv') { $('jq').innerHTML = room ? qrSVG(ctrlURL(solo === 0 ? 2 : 1)) : ''; $('join').querySelector('b').textContent = 'JOGADOR ' + (solo === 0 ? 2 : 1); }
  }
  $('join').classList.toggle('on', NET.role === 'tv' ? solo >= 0 : (NET.role === 'host' && mode === 'coop' && !P[1].connected && state !== 'lobby' && state !== 'end'));
  if (!host) ONL.clientFrame(dt, now);
  else {
  if (state === 'countdown' && !testMode && !canPlay()) state = 'paused';
  if (state === 'countdown') {
    const before = Math.floor(countT); countT -= dt; const after = Math.floor(countT);
    if (after !== before && after >= 1) sfxG('beep');
    if (countT <= 1) { state = 'play'; sfxG('go'); P.forEach(p => vib(p, 120)); if (mode === 'coop' && wave === 0) startWave(1); broadcast(); }
    P.forEach(p => { p.pdx = p.pdy = 0; if (p.seen) Object.assign(p.seen, p.ctr); });
  } else if (state === 'play') {
    P.forEach(p => updatePlayer(p, dt));
    separatePlayers();
    if (mode === 'vs') { matchT -= dt; if (matchT <= 0) { matchT = 0; endMatch(); } }
    else { updZombies(dt); updWaves(dt); P.forEach(p => { if (p.active && !p.alive && interT > 0 && interT < 7.5) spawn(p, false); }); }
    updGrenades(dt);
    PICK.forEach(k => { if (!k.active && !k.dead) { k.t -= dt; if (k.t <= 0) { k.active = true; k.mesh.visible = k.ring.visible = true; } } if (k.drop !== undefined && k.active) { k.drop -= dt; if (k.drop <= 0) { k.active = false; k.dead = true; k.mesh.visible = k.ring.visible = false; } } });
    const far = (x, z) => P.every(p => Math.hypot(p.pos.x - x, p.pos.z - z) > 1.6);
    BARRELS.forEach(b => { if (!b.alive) { b.t -= dt; if (b.t <= 0 && far(b.x, b.z)) { b.alive = true; b.m.visible = true; b.o.off = false; b.hp = 30; if (PH) PH.place(b.pr); } } });
    CRATES.forEach(c => { if (!c.alive) { c.t -= dt; if (c.t <= 0 && far(c.x, c.z)) { c.alive = true; c.m.visible = true; c.o.off = false; c.hp = 55; if (PH) PH.place(c.pr); } } });
  } else P.forEach(p => { p.pdx = p.pdy = 0; });
  }
  updDebris(dt);
  if (PH) PH.step(dt);
  PICK.forEach(k => { if (k.active) { k.mesh.rotation.y = t * 1.6; k.mesh.position.y = k.y + .7 + Math.sin(t * 2 + k.x) * .1; } });
  PADS.forEach(pd => { pd.t -= dt; pd.ring.position.y = .2 + Math.max(0, pd.t) * 1.5 + Math.sin(t * 5) * .04; });
  ZIPS.forEach(z => { z.tag.position.y = z.a.y - .9 + Math.sin(t * 4) * .08; z.tag.rotation.y = t * 2; });
  updFx(dt);
  boomLight.intensity = Math.max(0, boomLight.intensity - dt * 9);
  P.forEach(p => syncCam(p, t, dt));
  const sc = $('score'); sc.classList.toggle('coop', mode === 'coop');
  if (mode === 'coop') {
    const zl = toSpawn + zAlive();
    $('s1').textContent = 'ONDA ' + Math.max(1, wave); $('tm').textContent = interT > 0 ? `próxima em ${Math.ceil(interT)}` : `🧟 ${zl}`; $('s2').textContent = (P[0].zk + P[1].zk) + ' abates';
  } else {
    const m = Math.ceil(matchT);
    $('s1').textContent = P[0].kills; $('s2').textContent = P[1].kills; $('tm').textContent = `${m / 60 | 0}:${String(m % 60).padStart(2, '0')}`;
  }
  sendT += dt; if (NET.role === 'tv' ? sendT > .1 : NET.role === 'host' && sendT > 1 / 30) { sendT = 0; broadcast(); }
  if (NET.role === 'client') ONL.clientSend(now);
  P.forEach(p => { if (solo < 0 || solo === p.i) drawHUD(p, dt); });
  miniT -= dt; if (miniT <= 0 && state !== 'lobby') { miniT = .05; P.forEach(p => { if (p.active && (solo < 0 || solo === p.i)) drawMini(p); }); }
  const w = innerWidth, h = innerHeight, hh = Math.floor(h / 2);
  if (solo >= 0) { renderer.setViewport(0, 0, w, h); renderer.setScissor(0, 0, w, h); renderer.render(scene, P[solo].cam); }
  else {
    renderer.setViewport(0, h - hh, w, hh); renderer.setScissor(0, h - hh, w, hh); renderer.render(scene, P[0].cam);
    renderer.setViewport(0, 0, w, h - hh); renderer.setScissor(0, 0, w, h - hh); renderer.render(scene, P[1].cam);
  }
}

/* ---------- peças dos outros mapas (materiais criados só quando o mapa usa) ---------- */
const MMF = {
  conc: () => tm('concrete', { rough: .9 }, undefined, [4, 4]),
  shed: () => penM(tm('container', { rough: .6, metal: .4 }, 0x7d8a90, [3, 3], 'metal'), .5),
  shedB: () => penM(tm('container', { rough: .6, metal: .4 }, 0x3d5a78, [3, 3], 'metal'), .5),
  shedR: () => penM(tm('container', { rough: .6, metal: .4 }, 0x8a3a2a, [3, 3], 'metal'), .5),
  rack: () => pm({ color: 0xd2661c, rough: .5, metal: .5 }, 'metal'), rackB: () => pm({ color: 0x2b5c9a, rough: .5, metal: .5 }, 'metal'),
  yellow: () => pm({ color: 0xd8a51c, rough: .45, metal: .4 }, 'metal'), hull: () => pm({ color: 0x5a1e1a, rough: .6, metal: .3 }, 'metal'), hullD: () => pm({ color: 0x1c1c1e, rough: .7 }, 'metal'),
  white: () => pm({ color: 0xd6d4cc, rough: .6 }), tank: () => pm({ color: 0xc9c9c2, rough: .4, metal: .6 }, 'metal'), dark: () => pm({ color: 0x2a2a28, rough: .6, metal: .5 }, 'metal'),
  bark: () => tm('bark', { rough: 1 }, undefined, null, 'wood'), straw: () => tm('straw', { rough: 1, side: THREE.DoubleSide }, undefined, null, 'wood'),
  mudb: () => tm('mud', { rough: 1, color: 0x8a7a66 }, undefined, [4, 4], 'dirt'), pad: () => pm({ color: 0x5c5e58, rough: .9 }), mark: () => pm({ color: 0xd8d2b8, rough: .8 }),
  lampOn: () => new THREE.MeshBasicMaterial({ color: 0xfff2c8 }),
  fence: () => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.strokeStyle = '#b4b8b2'; g.lineWidth = 2; for (let i = -64; i < 128; i += 16) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 64, 64); g.stroke(); g.beginPath(); g.moveTo(i + 64, 0); g.lineTo(i, 64); g.stroke(); } const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; return GFX.mat({ map: t, alphaTest: .4, side: THREE.DoubleSide, rough: .5, metal: .5 }); },
  pool: () => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,.85)'); gr.addColorStop(.45, 'rgba(255,255,255,.3)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; return t; }
};
function penM(m, k) { m.userData.pen = k; m.userData.penT = .4; return m; }
const MMC = {}; const MM = k => MMC[k] || (MMC[k] = MMF[k]());
const lightCap = () => Q.level === 'alta' ? 6 : Q.level === 'media' ? 2 : 0;
// mancha de luz no chão (barata: soma cor) e, se couber, uma luz de verdade
function lightPool(x, y, z, size, col, op = .5) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: MM('pool'), color: col, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: op }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + .03, z); MAPG.add(m);
}
function realLight(x, y, z, col, dist, k = 1.6) { if (LAMPS.length >= lightCap()) return; const L = new THREE.PointLight(col, k, dist, 2); L.position.set(x, y, z); MAPG.add(L); LAMPS.push(L); }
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
  const b = new THREE.Mesh(BOXG, MM('lampOn')); b.scale.set(1.6, .06, .3); b.position.set(x, y - .05, z); MAPG.add(b);
  lightPool(x, 0, z, pool, col, .4); realLight(x, y - .6, z, col, pool * 2, 1.4);
}
// cerca de tela: segura gente e objetos, mas tiro passa
function fence(x0, z0, x1, z1, h = 2.4) {
  const horiz = Math.abs(z1 - z0) < 1e-6, len = horiz ? Math.abs(x1 - x0) : Math.abs(z1 - z0), n = Math.max(1, Math.round(len / 3));
  for (let i = 0; i <= n; i++) { const t = i / n; box(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, .1, .1, h, MM('dark'), 0, false); }
  box((x0 + x1) / 2, (z0 + z1) / 2, horiz ? len : .06, horiz ? .06 : len, .06, MM('dark'), h - .06, false);
  const g = new THREE.PlaneGeometry(len, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * len / 1.2, uv.getY(i) * h / 1.2);
  const m = new THREE.Mesh(g, MM('fence')); m.position.set((x0 + x1) / 2, h / 2, (z0 + z1) / 2); if (!horiz) m.rotation.y = Math.PI / 2; MAPG.add(m);
  const e = .06; OBS.push({ x0: Math.min(x0, x1) - (horiz ? 0 : e), x1: Math.max(x0, x1) + (horiz ? 0 : e), z0: Math.min(z0, z1) - (horiz ? e : 0), z1: Math.max(z0, z1) + (horiz ? e : 0), b: 0, t: h, snd: 'metal' });
}
// estante de paletes: colunas, vigas e prateleiras (os objetos em cima caem com tiro)
function rack(x, z, len, alongX, mat = 'rack') {
  const d = 1.1, lv = [.12, 1.45, 2.78], H = 3.3, n = Math.max(2, Math.round(len / 2.7) + 1);
  for (let i = 0; i < n; i++) { const t = -len / 2 + len * i / (n - 1); [-1, 1].forEach(s => box(alongX ? x + t : x + s * d / 2, alongX ? z + s * d / 2 : z + t, .09, .09, H, MM(mat), 0, true)); }
  lv.forEach(y => box(x, z, alongX ? len : d, alongX ? d : len, .1, M.plank, y, true));
  lv.slice(1).forEach(y => [-1, 1].forEach(s => box(alongX ? x : x + s * d / 2, alongX ? z + s * d / 2 : z, alongX ? len : .08, alongX ? .08 : len, .12, MM(mat), y - .12, false)));
  return lv.map(y => y + .1);
}
// galpão: paredes de chapa com vãos e telhado
function shed(cx, cz, w, d, h, mat, gaps = {}, roof = true) {
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
  wallLine(x0, z0, x1, z0, h, mat, gaps['z-'] || [], 0, .25); wallLine(x0, z1, x1, z1, h, mat, gaps['z+'] || [], 0, .25);
  wallLine(x0, z0 + .13, x0, z1 - .13, h, mat, gaps['x-'] || [], 0, .25); wallLine(x1, z0 + .13, x1, z1 - .13, h, mat, gaps['x+'] || [], 0, .25);
  if (roof) box(cx, cz, w + .6, d + .6, .2, MM('dark'), h, true);
}
const BIG = (c, w, y1) => ({ c, w, y0: 0, y1 });
function truck(x, z, alongX, ci) { // cavalo + carreta com contêiner
  const L = (a, b) => alongX ? [x + a, z + b] : [x + b, z + a];
  let [cx, cz] = L(5.2, 0); box(cx, cz, alongX ? 2.4 : 2.4, alongX ? 2.4 : 2.4, 2.1, M.car[ci % M.car.length], .5); box(cx, cz, 2.2, 2.2, .7, M.glass, 2.0, false);
  [cx, cz] = L(-1.2, 0); box(cx, cz, alongX ? 10 : 2.5, alongX ? 2.5 : 10, .4, MM('dark'), .8); box(cx, cz, alongX ? 9.8 : 2.45, alongX ? 2.45 : 9.8, 2.6, M.cont[ci % M.cont.length], 1.2);
  [-5, -3.6, 4.6, 6].forEach(a => [-1, 1].forEach(b => { const [wx, wz] = L(a, b * 1.05); const wh = new THREE.Mesh(new THREE.CylinderGeometry(.5, .5, .35, 12), M.tire); wh.rotation[alongX ? 'x' : 'z'] = Math.PI / 2; wh.position.set(wx, .5, wz); MAPG.add(wh); STATIC.push(wh); }));
}
function forklift(x, z, alongX) {
  const L = (a, b) => alongX ? [x + a, z + b] : [x + b, z + a];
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
function bollard(x, z) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.22, .28, .7, 10), MM('dark')); m.position.set(x, .35, z); MAPG.add(m); STATIC.push(m); OBS.push({ x0: x - .25, x1: x + .25, z0: z - .25, z1: z + .25, b: 0, t: .7, snd: 'metal' }); }
function crane(x, z) { // pórtico do cais: pernas amarelas, viga alta, lança sobre a água
  [[-5, -4], [5, -4], [-5, 4], [5, 4]].forEach(([a, b]) => box(x + a, z + b, 1, 1, 16, MM('yellow'), 0, true));
  [[-1, -4], [1, -4], [-1, 4], [1, 4]].forEach(([s, b]) => box(x + s * 5, z + b, 1.2, 1.2, .3, MM('dark'), 0, false));
  box(x, z - 4, 11, 1, 1.2, MM('yellow'), 16, false); box(x, z + 4, 11, 1, 1.2, MM('yellow'), 16, false); box(x, z, 11, 9, .5, MM('yellow'), 7, false);
  box(x - 5, z - 7, 1.2, 26, 1.4, MM('yellow'), 17.2, false); box(x + 5, z - 7, 1.2, 26, 1.4, MM('yellow'), 17.2, false);
  box(x, z - 2, 3.2, 3, 2.4, MM('white'), 14.4, false); box(x, z - 2, 3, 2.8, .6, M.glass, 15.4, false);
  [[-5, -15], [5, -15]].forEach(([a, b]) => box(x + a, z + b, .3, .3, 8, MM('dark'), 10, false));
}
// árvore da mata: tronco que segura (e para tiro) + copa leve (só visual)
function jtree(x, z, s, canopy, rr) {
  const h = 8 + s * 7, r = .22 + s * .22;
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r * .65, r * 1.15, h, 7), MM('bark')); t.position.set(x, h / 2, z); t.rotation.y = rr() * 6; MAPG.add(t); STATIC.push(t);
  if (s > .6) [0, 1, 2].forEach(k => { const a = k * 2.1 + rr(), rt = new THREE.Mesh(BOXG, MM('bark')); rt.scale.set(.18, .7, 1.3); rt.position.set(x + Math.cos(a) * .7, .3, z + Math.sin(a) * .7); rt.rotation.y = -a; MAPG.add(rt); STATIC.push(rt); }); // sapopemas
  OBS.push({ x0: x - r, x1: x + r, z0: z - r, z1: z + r, b: 0, t: h, snd: 'wood' });
  canopy.push([x, h, z, 2.6 + s * 3.2]);
}
function log(x, z, len, alongX) { // tronco caído (cobertura baixa)
  const m = new THREE.Mesh(new THREE.CylinderGeometry(.34, .4, len, 9), MM('bark')); m.rotation[alongX ? 'z' : 'x'] = Math.PI / 2; m.position.set(x, .36, z); MAPG.add(m); STATIC.push(m);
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
function stream(x0, z0, x1, z1) { // igarapé raso: dá para atravessar a pé (passo com som de água)
  WATER.push([x0, z0, x1, z1]);
  const wt = GFX.get('water'), w = x1 - x0, d = z1 - z0, wm = wt.map.clone(), wn = wt.normalMap.clone(); [wm, wn].forEach(t => { t.repeat.set(w / 5, d / 5); t.needsUpdate = true; });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), GFX.mat({ map: wm, normalMap: wn, rough: .1, metal: .2, env: 1.3, color: 0x8aa094 })); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, .05, (z0 + z1) / 2); MAPG.add(m);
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
function buildGalpao() {
  const H = CFG.half;
  [[0, -H - .5, H * 2 + 2, 1], [0, H + .5, H * 2 + 2, 1], [-H - .5, 0, 1, H * 2], [H + .5, 0, 1, H * 2]].forEach(([x, z, w, d]) => box(x, z, w, d, 4.2, M.wall));
  // galpão central (36 x 24 m): portões grandes a leste e oeste, portas nos outros lados
  shed(0, 0, 36, 24, 7.5, MM('shed'), { 'x-': [BIG(12, 6, 5.5)], 'x+': [BIG(12, 6, 5.5)], 'z-': [{ c: 8, w: 1.6, y0: 0, y1: 2.3 }, { c: 28, w: 1.6, y0: 0, y1: 2.3 }], 'z+': [{ c: 6, w: 1.6, y0: 0, y1: 2.3 }, WIN(36, 16), WIN(36, 24)] });
  // luzes do teto primeiro (ganham as luzes de verdade)
  [[-9, -5], [9, -5], [-9, 5], [9, 5], [0, 0]].forEach(([x, z]) => ceilLight(x, z, 7.4));
  // estantes com coisas que caem
  const sh = (x, z, len, m, stuff) => { const lv = rack(x, z, len, true, m); stuff.forEach(([k, dx, l, o]) => prop(k, x + dx, z, lv[l], (dx * 7) % 3, o)); };
  sh(-8.5, -6.6, 11, 'rack', [['box', -4, 0], ['box', -3.4, 1, 1], ['drum', -1, 0], ['box', 2, 1], ['jerry', 3.5, 2, 1], ['box', -2, 2]]);
  sh(8.5, -6.6, 11, 'rackB', [['box', -3, 1], ['bucket', 0, 2, 1], ['jerry', 1.5, 0], ['box', 4, 1, 1], ['drum', 3.5, 0, 1]]);
  sh(-8.5, 4.4, 11, 'rackB', [['box', -2, 0], ['box', 0, 1], ['box', 0.6, 2, 1], ['jerry', 3, 1]]);
  sh(8.5, 4.4, 11, 'rack', [['drum', -3.5, 0], ['box', -1, 1], ['box', 2.5, 2], ['bucket', 4, 1, 1]]);
  forklift(0, -1.5, true); prop('pallet', -3.2, -1.2, 0, .1); prop('box', -3.2, -1.2, .14, .2);
  // mezanino ao longo da parede norte, com escada
  box(-3.5, 10.2, 28.7, 3.3, .25, M.plank, 3.15); [-17, -11, -5, 1, 7].forEach(x => box(x + .5, 8.7, .2, .2, 3.15, MM('dark'), 0, true));
  wallLine(-17.85, 8.55, 10.4, 8.55, 1, MM('dark'), [], 3.4, .1);
  ramp(10.4, 16.5, 8.7, 10.5, 'x', 3.4, 0, M.plank);
  crate(-15, 10.2, 1.2, 3.4); prop('box', -12, 10.4, 3.4, .3); prop('drum', -8, 10.6, 3.4, 0, 1);
  // escritório no canto sudoeste
  wallLine(-17.85, -8, -12, -8, 2.6, M.plaster, [{ c: 3.5, w: 1.2, y0: 0, y1: 2.1 }], 0, .15); wallLine(-12, -11.85, -12, -8, 2.6, M.plaster, [WIN(3.85, 1.9)], 0, .15);
  box(-14.9, -9.9, 5.85, 3.85, .12, M.roofC, 2.6, true); prop('box', -16.5, -10.8, 0, .3);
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
  const H = CFG.half, rr = GFX.rng(4242), canopy = [];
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
  // copas e moitas (só visual: tiro passa pelas folhas)
  const leafG = new THREE.IcosahedronGeometry(1, isTV ? 0 : 1), leafM = GFX.mat({ color: 0xffffff, rough: 1 });
  const cn = canopy.length * 3, cm = new THREE.InstancedMesh(leafG, leafM, cn), m4 = new THREE.Matrix4(), qn = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3(), col = new THREE.Color(), up = new THREE.Vector3(0, 1, 0);
  let k = 0;
  canopy.forEach(([x, h, z, w]) => { for (let c = 0; c < 3; c++) { const s = c ? .7 : 1; ps.set(x + (c ? (rr() - .5) * w : 0), h + (c ? -w * .2 : w * .15), z + (c ? (rr() - .5) * w : 0)); qn.setFromAxisAngle(up, rr() * 6); sc.set(w * s, w * .55 * s, w * s); m4.compose(ps, qn, sc); cm.setMatrixAt(k, m4); col.setHSL(.25 + rr() * .08, .3 + rr() * .2, .07 + rr() * .07); cm.setColorAt(k, col); k++; } });
  cm.count = k; cm.castShadow = true; MAPG.add(cm);
  const bn = isTV ? 70 : 130, bm = new THREE.InstancedMesh(leafG, leafM, bn); k = 0;
  for (let tries = 0; k < bn && tries < 3000; tries++) {
    const x = (rr() * 2 - 1) * (H - 1), z = (rr() * 2 - 1) * (H - 1);
    if (clear.slice(0, 6).some(([a, b, c, d]) => x > a && x < c && z > b && z < d) || (x > -15 && x < -9) || SELVA_SP.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 2.5)) continue;
    if (OBS.some(o => !o.dyn && o.t > 1.6 && x > o.x0 - .5 && x < o.x1 + .5 && z > o.z0 - .5 && z < o.z1 + .5)) continue;
    const s = .6 + rr() * 1.1; ps.set(x, s * .35, z); qn.setFromAxisAngle(up, rr() * 6); sc.set(s * 1.3, s * .8, s * 1.2); m4.compose(ps, qn, sc); bm.setMatrixAt(k, m4); col.setHSL(.24 + rr() * .1, .28 + rr() * .2, .06 + rr() * .06); bm.setColorAt(k, col); k++;
  }
  bm.count = k; bm.castShadow = true; MAPG.add(bm);
  prop('cone', -8.2, -16.4); prop('sack', 8.5, -2.8, 0, .2); prop('sack', 8.5, -2.8, .2, -.3, 1); prop('tire', -6, 12);
}

/* ================= mapas ================= */
// cada mapa: tamanho (half), luz/céu (env), chão, entorno, construção, nascimentos e itens
const MAPS = {
  campo: {
    name: 'CAMPO DE TREINO', desc: 'Pátio, contêineres, colina com torre e vila', half: 42,
    env: { sun: [.62, .64, .45], sunC: 0xfff0d8, sunI: 2.6, hemi: [0xd8e4f0, 0x5a4b38, .5], exp: .6, fogD: .0056 },
    ground: 'ground', out: {}, roads: [[0, -27, 5, 30], [0, 27, 5, 30]], build: buildCampo,
    spawns: [[-36, -40], [36, 40], [-39, 38], [39, -32], [-6, -40], [6, 40], [-40, 0], [40, 10], [-20, -20], [22, -21], [-14, 18], [20, 18], [-38, -12], [10, -8]],
    coop: [[-2, -9], [2, -9]],
    picks() {
      [[-9, .5], [9, -.5], [-30, 30], [30, -30], [-36, 0], [36, 24], [0, 34]].forEach(([x, z]) => addPick('hp', x, z));
      [[0, -9], [0, 9], [-22, -30], [22, -30], [-24, 27], [16, 6]].forEach(([x, z]) => addPick('ammo', x, z));
      addPick('shotgun', 0, 3.3); addPick('shotgun', 7, 27); addPick('smg', -36, 4); addPick('smg', 36, -22); addPick('smg', -10, 33);
      addPick('sniper', 32.5, -2, 11); addPick('sniper', -21, -36, 5.2);
      addPick('gren', 37, -37, 5); addPick('gren', -37, -37, 5); addPick('gren', -27, -21, 5); addPick('gren', 0, -26, 5.2);
      addPick('armor', -25.5, -21, 5); addPick('armor', 24, 29, 3.5); addPick('armor', 31, 3, 3);
    }
  },
  porto: {
    name: 'PORTO', desc: 'Cais com guindastes, pilhas de contêineres e armazéns · fim de tarde', half: 46,
    env: { sun: [-.86, .2, .46], sunC: 0xffae66, sunI: 2.3, hemi: [0xb4b0d0, 0x5a4636, .5], exp: .66, fogD: .0058, sky: { turb: 7, ray: 3.2, mie: .008, k: .3, tint: [1.08, .92, .86] } },
    ground: 'concrete', groundTile: 4, groundSnd: 'hard', miniC: '#3b3d3a',
    out: { trees: .35, skip: (x, z) => z < -40, water: [[0, -50 - 140, 600, 280]], city: { c: 0x3a3a40 } },
    build: buildPorto,
    spawns: [[-42, -42], [42, -42], [-30, -18], [30, -18], [-20, -6], [18, -6], [2, 9], [-40, 3], [39, 5], [-24, 20], [26, 42], [-42, 42], [0, -28], [-8, -36]],
    coop: [[-3, 12], [3, 12]],
    picks() {
      [[-20, -30], [20, -30], [-40, -4], [38, 8], [-6, 24], [24, 42]].forEach(([x, z]) => addPick('hp', x, z));
      [[0, -30], [-30, -6], [32, -6], [-24, 14], [24, 10], [0, -43]].forEach(([x, z]) => addPick('ammo', x, z));
      addPick('shotgun', 2, 2); addPick('shotgun', -27, 31); addPick('smg', -35, -31); addPick('smg', 35, -30); addPick('smg', 10, 32);
      addPick('sniper', -15, 0, 7.8); addPick('sniper', 36.5, -24, 7.8);
      addPick('gren', -35, -24, 5.2); addPick('gren', 15, -24, 5.2); addPick('gren', 0, 40, 3.5); addPick('gren', -10, -12, 2.6);
      addPick('armor', -25, -24, 5.2); addPick('armor', 25, -24, 2.6); addPick('armor', -14, 30);
    }
  },
  galpao: {
    name: 'GALPÃO', desc: 'Armazém com estantes e mezanino, pátio com caminhões · noite', half: 34,
    env: { sun: [.35, .62, -.4], sunC: 0x9db4ff, sunI: .55, hemi: [0x3a4c74, 0x1c1c22, .8], exp: 1.05, fogD: .011, sky: { night: true, stars: 0, top: 0x03050c, hor: 0x141c2c, glow: 0x9fb2ff, fog: 0x0d121c } },
    ground: 'concrete', groundTile: 4, groundSnd: 'hard', miniC: '#2e302e',
    out: { trees: .25, hills: false, texC: 0x555555, city: { c: 0x101216, e: 0x8a7650 } },
    build: buildGalpao,
    spawns: [[-30, -31], [30, 30], [-28, 31], [30, -17], [-27, -12], [27, 4], [-12, -2], [12, 2], [0, -25], [0, 17], [-10, 31], [16, 26], [-31, 6], [8, -30]],
    coop: [[-4, 1], [4, 1]],
    picks() {
      [[-12, -2], [12, -1], [-26, -20], [26, 16], [0, 31], [-32, 22]].forEach(([x, z]) => addPick('hp', x, z));
      [[0, 4.4], [-16, -4], [16, -4], [-26, 4], [26, -14], [10, -28]].forEach(([x, z]) => addPick('ammo', x, z));
      addPick('shotgun', -14, 10.2, 3.4); addPick('shotgun', 14, -1); addPick('smg', -32, -30); addPick('smg', 31, 22); addPick('smg', 0, -17);
      addPick('sniper', -26, 22, 5.2); addPick('sniper', 27, 25, 5.2);
      addPick('gren', -12, 26, 2.6); addPick('gren', 12, 21, 2.6); addPick('gren', 28, -6, 2.6); addPick('gren', -3.5, 10.4, 3.4);
      addPick('armor', -15, -10); addPick('armor', 0, -30.5, 2.9); addPick('armor', 25.5, -31);
    }
  },
  selva: {
    name: 'SELVA', desc: 'Base avançada na mata, igarapé com pontes e palafitas', half: 40,
    env: { sun: [.25, .9, .3], sunC: 0xfff2d6, sunI: 1.7, hemi: [0xc4d6c0, 0x3a3820, .75], exp: .6, fogD: .0125, sky: { turb: 9, ray: 1.4, mie: .012, k: .27, tint: [.92, 1, .94], fog: 0x93a294 } },
    ground: 'mud', groundTile: 5, groundSnd: 'dirt', miniC: '#26301e',
    out: { tex: 'grass', texC: 0x6a7a50, trees: 2.2, col: [.25, .08, .35, .2, .08, .08], th: [12, 10], cw: [3.5, 4], dist: [46, 70], hillC: 0x4a6a3a },
    build: buildSelva,
    spawns: SELVA_SP, coop: [[1, -2], [3.4, -2]],
    picks() {
      [[-26, -12], [26, -4], [30, -30], [-30, -36], [20, 34], [-36, 18]].forEach(([x, z]) => addPick('hp', x, z));
      [[8, -8], [-20, 10], [20, 20], [-12, -30], [36, 22], [-2, -14]].forEach(([x, z]) => addPick('ammo', x, z));
      addPick('shotgun', 2, 8.4); addPick('shotgun', -28, -26, 1.8); addPick('smg', 24, 26, 1.8); addPick('smg', -30, 24, 1.8); addPick('smg', 12, 33, 1.6);
      addPick('sniper', 8, -16, 6); addPick('sniper', 2, 8.4, 2.5);
      addPick('gren', 26, -26); addPick('gren', -12, -18, .7); addPick('gren', 14, -8);
      addPick('armor', 14, 6); addPick('armor', -12, 16, .7); addPick('armor', 33, 16, 1.8);
    }
  }
};
const MAPORDER = ['campo', 'porto', 'galpao', 'selva'];
function inMapGroup(o) { for (let x = o; x; x = x.parent) if (x === MAPG) return true; return false; }
function clearMap() {
  for (let i = RAYOBJ.length - 1; i >= 0; i--) if (inMapGroup(RAYOBJ[i])) RAYOBJ.splice(i, 1);
  const geos = new Set(); MAPG.traverse(o => { if (o.geometry && o.geometry !== BOXG) geos.add(o.geometry); });
  geos.forEach(g => g.dispose());
  MAPG.clear(); PROPID = 0;
  [OBS, STATIC, LADDERS, RAMPS, PADS, ZIPS, CRATES, BARRELS, PROPS, PICK, DROPS, WATER, LAMPS].forEach(a => { a.length = 0; });
}
function loadMap(id) {
  const D = MAPS[id] || MAPS.campo;
  clearMap();
  MAPID = MAPS[id] ? id : 'campo'; CFG.half = D.half;
  applyEnv(D.env);
  buildGround(D); outskirts(D.out);
  D.build();
  mergeStatic();
  RAYOBJ.push(ground);
  CAMRAY = RAYOBJ.filter(m => inMapGroup(m) && !m.userData.prop); // paredes e chão (câmera de quem morreu não atravessa)
  SPAWNS = D.spawns; COOP_SPAWN = D.coop;
  D.picks(); BASEPICK = PICK.length;
  drawMiniBase(D);
  if (PH) PH.rebuild();
  ZOMB.forEach(z => { z.alive = false; z.dying = 0; z.g.visible = false; z.pos.set(0, -50, 0); z.g.position.copy(z.pos); });
  GRENS.forEach(g => { g.on = false; g.m.visible = false; });
  DEB.forEach(d => { d.t = 0; d.m.visible = false; });
  mapUI();
}
function mapUI() { document.querySelectorAll('[data-map]').forEach(el => el.classList.toggle('sel', el.dataset.map === MAPID)); document.querySelectorAll('.mapName').forEach(el => { el.textContent = MAPS[MAPID].name; }); }
// troca de mapa (só no lobby). Online: quem criou a sala manda o mapa no estado do mundo
// modo realista: dano 1,6×, sem mira na tela, sem minimapa e sem números; renasce em 5 s
function realUI() { document.querySelectorAll('[data-real]').forEach(el => { el.classList.toggle('on', REAL); el.textContent = 'MODO REALISTA: ' + (REAL ? 'SIM' : 'NÃO'); }); }
function setReal(v) { if (state !== 'lobby' || NET.role === 'client') return; REAL = !!v; store('as-real', REAL ? '1' : '0'); realUI(); updLobby(); broadcast(); }
function setMap(id) {
  if (!MAPS[id] || id === MAPID || state !== 'lobby' || NET.role === 'client') return;
  store('as-map', id); loadMap(id);
  P.forEach(p => { p.ready = false; if (p.active || p.connected) spawn(p, true); });
  updLobby(); broadcast();
}

window.__AS = { P, MAPS, loadMap, setMap, toLobby, renderer, get map() { return MAPID; }, ZOMB, CRATES, BARRELS, PICK, ZIPS, PADS, OBS, RAMPS, NET, PH, PROPS, GRENS, damage, throwGrenade, get state() { return state; }, get mode() { return mode; }, get wave() { return wave; }, get room() { return room; }, setMode, explode, ONL };
// botões de mapa no lobby da TV e na sala online
(function buildMapUI() {
  ['mapsTV', 'mapsOn'].forEach(id => {
    const box = $(id); if (!box) return;
    box.innerHTML = MAPORDER.map(k => `<button class="mapb" data-map="${k}"><b>${MAPS[k].name}</b><span>${MAPS[k].desc}</span></button>`).join('');
  });
  $('mapsTV').querySelectorAll('[data-map]').forEach(el => el.onclick = () => setMap(el.dataset.map));
  ['mapsTV', 'mapsOn'].forEach(id => { const b = document.createElement('button'); b.className = 'tbtn realb'; b.dataset.real = '1'; $(id).after(b); });
  document.querySelector('#lobby [data-real]').onclick = () => setReal(!REAL);
  realUI();
})();
loadMap(store('as-map') || 'campo');
P.forEach(p => { p.active = true; spawn(p, true); });
ONL.boot();
requestAnimationFrame(frame);
})();
