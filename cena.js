/* Arena Split v19 — cenário 3D do menu (window.CENA): o operador da conta, com a arma do kit dele, na porta de um hangar ao entardecer.
   Usa os mesmos modelos, texturas e materiais do jogo (o que baixa aqui já fica pronto para a partida).
     CENA.monta(canvas)      liga tudo; devolve false se o aparelho não tem WebGL
     CENA.vista(nome)        move a câmera: jogar, soldado, arsenal, fundo, entrada
     CENA.operador(id, cor)  · CENA.arma(kit)  · CENA.pose(nome)
   Só desenha com a página visível; no celular a 30 quadros/s. */
(function (G) {
'use strict';
const T = G.THREE, GFX = G.GFX, C = G.CENA = { ok: false, quadros: 0 };
const TOQUE = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in G, CALMA = matchMedia('(prefers-reduced-motion: reduce)').matches;
let R, S, cam, sol, ceu, op = null, opId = '', arma = null, armaId = '', vit = null, pivo, kit = null, pose = 'mirar', giro = 0, giroV = 0, mx = 0, my = 0, zoom = 0, ult = 0, nome = 'jogar', poeira, facho, frente, altK = 1;
// câmera: posição, alvo, abertura e para que lado o assunto vai (fração da tela; livre = sem o menu por cima)
const V = {
  entrada: { p: [-1.5, 1.35, -4.6], a: [.1, 1.2, 0], f: 34, x: -.22 },
  jogar: { p: [-1.25, 1.12, -3.9], a: [0, 1.1, 0], f: 31, x: .13 },
  soldado: { p: [.75, 1.5, -2.55], a: [0, 1.32, 0], f: 31, x: .2 },
  arsenal: { p: [-2.6, 1.46, -4.6], a: [-4.4, 1.42, -4.6], f: 34, x: .19 },
  fundo: { p: [-3.4, 1.6, -5.4], a: [.6, 1.3, 1.5], f: 38, x: .3 }
}, at = { p: new T.Vector3(...V.entrada.p), a: new T.Vector3(...V.entrada.a), f: V.entrada.f, x: V.entrada.x, y: 0 }, v1 = new T.Vector3(), v2 = new T.Vector3();
const luzTex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t; };

function hangar() {
  const cx = (w, h, d, m, x, y, z, s = true) => { const g = new T.BoxGeometry(w, h, d), U = g.attributes.uv, N = g.attributes.normal, P = g.attributes.position, t = m.userData.tile || [2, 2];
    for (let i = 0; i < U.count; i++) { const nx = Math.abs(N.getX(i)), ny = Math.abs(N.getY(i)); U.setXY(i, (nx > .5 ? P.getZ(i) + z : P.getX(i) + x) / t[0], (ny > .5 ? P.getZ(i) + z : P.getY(i) + y) / t[1]); }
    const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = s; o.receiveShadow = true; S.add(o); return o; };
  const piso = GFX.mat('concreto_piso', { color: 0x74787a }), rua = GFX.mat('asfalto', { color: 0x5a5a5c }), chapa = GFX.mat('chapa', { color: 0x3a464e }), aco = GFX.mat('aco', { color: 0x2b3237 });
  cx(23, .2, 23, piso, 0, -.1, -2.4, false); cx(120, .2, 70, rua, 0, -.12, 44.1, false);
  // pátio lá fora, contra a luz: contêineres, galpão e uma torre
  [[-7, 24, 0x7a3a2a, 2], [-.4, 27, 0x35566a, 1], [6.4, 25, 0x6a5a34, 3], [13, 29, 0x3f4a44, 2], [-14, 30, 0x565a5e, 3]].forEach(([x, z, c, n]) => { const m = GFX.mat('chapa', { color: c }); for (let i = 0; i < n; i++) cx(6.1, 2.55, 2.4, m, x + (i % 2) * .5, 1.27 + i * 2.6, z, false); });
  cx(26, 8, 12, aco, 22, 4, 46, false); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b]) => cx(.25, 11, .25, aco, -3.6 + a * 1.1, 5.5, 40 + b * 1.1, false)); cx(3.4, 2.4, 3.4, aco, -3.6, 12, 40, false);
  // parede do fundo com o portão aberto; por ele entra o sol baixo
  cx(14, 7, .3, chapa, -11.2, 3.5, 9); cx(14, 7, .3, chapa, 11.2, 3.5, 9); cx(8.5, 1.8, .3, chapa, 0, 6.1, 9); cx(.35, 5.2, .5, aco, -4.2, 2.6, 8.9); cx(.35, 5.2, .5, aco, 4.2, 2.6, 8.9); cx(8.7, .3, .5, aco, 0, 5.2, 8.9);
  cx(.3, 7, 22, chapa, -11, 3.5, -1.5); cx(.3, 7, 22, chapa, 11, 3.5, -1.5); cx(23, .2, 22, aco, 0, 7.05, -1.6);
  for (let z = -6; z < 9; z += 3.6) { cx(22, .3, .18, aco, 0, 6.3, z); [-10.7, 10.7].forEach(x => cx(.3, 6.4, .3, aco, x, 3.2, z)); }
}
function adereco() {      // veículo e carga ao fundo: chegam depois, sem atrasar o operador
  if (!G.CEN || !G.MDLS) return; const lv = !GFX.hi();
  const poe = (n, x, z, ry, cor = null, s = 1) => { try { const g = new T.Group(); CEN.pecas([[n, null]], cor, lv, true).forEach(m => { m.castShadow = m.receiveShadow = true; g.add(m); }); g.position.set(x, 0, z); g.rotation.y = ry; g.scale.setScalar(s); S.add(g); return g; } catch (e) { return null; } };
  CEN.load(() => { if (!CEN.ok) return; poe('c_picape', 3.6, 4.6, -.62, 0x59624a); poe('c_moto', -3.3, 3.3, 2.2, 0x8a2f22); poe('c_caixagr', -1.9, 1.7, .4, null, 1.7); poe('c_cunhete', -2.25, 1.35, -.3, null, 1.5); });
}
function clima() {
  // névoa de luz que entra pelo portão e poeira dentro dela
  const t = luzTex(128, 128, (g, w, h) => { const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, 'rgba(255,214,160,.75)'); a.addColorStop(.6, 'rgba(255,196,140,.22)'); a.addColorStop(1, 'rgba(255,190,130,0)'); g.fillStyle = a; g.fillRect(0, 0, w, h); const b = g.createLinearGradient(0, 0, w, 0); b.addColorStop(0, 'rgba(0,0,0,1)'); b.addColorStop(.25, 'rgba(0,0,0,0)'); b.addColorStop(.75, 'rgba(0,0,0,0)'); b.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = b; g.fillRect(0, 0, w, h); });
  facho = []; for (let i = 0; i < 4; i++) { const m = new T.Mesh(new T.PlaneGeometry(9 - i * .6, 11), new T.MeshBasicMaterial({ map: t, transparent: true, opacity: .1, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide, fog: false })); m.position.set(.4 * i, 2.7 - i * .35, 5.6 - i * 1.3); m.rotation.x = 1.02; S.add(m); facho.push(m); }
  const N = TOQUE ? 90 : 220, p = new Float32Array(N * 3); for (let i = 0; i < N; i++) { p[i * 3] = (Math.random() - .5) * 9; p[i * 3 + 1] = Math.random() * 4; p[i * 3 + 2] = -2 + Math.random() * 9; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3));
  const d = luzTex(32, 32, (c, w) => { const a = c.createRadialGradient(16, 16, 0, 16, 16, 16); a.addColorStop(0, '#fff'); a.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = a; c.fillRect(0, 0, w, w); });
  poeira = new T.Points(g, new T.PointsMaterial({ map: d, color: 0xffd7a6, size: .022, transparent: true, opacity: .55, blending: T.AdditiveBlending, depthWrite: false })); S.add(poeira);
}

C.monta = canvas => {
  try { R = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (_) { return false; }
  S = new T.Scene(); S.fog = new T.Fog(0x8a6a58, 16, 60); cam = new T.PerspectiveCamera(33, 1, .05, 120);
  ceu = new T.HemisphereLight(0xffffff, 0x444444, .6); sol = new T.DirectionalLight(0xffffff, 3); S.add(ceu, sol, sol.target);
  frente = new T.DirectionalLight(0xc4d8ee, 1.5); frente.position.set(-3.2, 3.4, -5); S.add(frente, frente.target);
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
  let n = ''; try { n = localStorage.getItem('as-gfx'); } catch (_) { } GFX.ENVS.menu = { zen: [0x2c4468, .42], hor: [0xf09a62, .62], sun: [0xffa562, 4.4], gnd: 0x4c4a4a, cloud: .8, expo: .92, floor: [.95, .95, 1] };
  GFX.init({ renderer: R, scene: S, hemi: ceu, sun: sol }); GFX.setLevel(TOQUE || n === 'baixo' || n === 'medio' ? 'medio' : 'alto');
  S.add(new T.Mesh(new T.SphereGeometry(90, 24, 16), GFX.skyMat));
  GFX.env('menu', { near: 12, far: 58, sun: [0xffb070, 1, -5, 4.6, 14], hemi: [0x6a7c94, 0x5a5048, .6], bg: 0xffc89a }, null);
  GFX.shadowCfg(sol, true, TOQUE ? 1 : 0); const q = sol.shadow.camera; q.left = q.bottom = -9; q.right = q.top = 9; q.updateProjectionMatrix();
  G.CORPO.init({ vitrine: true, scene: S, camada: () => 0, escadas: [], tirolesas: [], metaArma: k => G.MDLS.MDL.o['g_' + k] ? G.MDLS.MDL.o['g_' + k].meta : null, alturaDe: p => 1 });
  G.MDLS.leve = () => !GFX.hi(); pivo = new T.Group(); pivo.position.set(-4.4, 1.42, -4.6); S.add(pivo);
  hangar(); clima(); C.ok = true;
  G.MDLS.mdlArq(!GFX.hi()).then(() => { G.MDLS.MDL.ok = true; poeArma(); setTimeout(adereco, 600); }).catch(() => { });
  const solta = GFX.libera; if (solta) setTimeout(() => solta(), 2500);
  // girar o operador (ou a arma) arrastando; aproximar com a roda ou a pinça; a câmera acompanha o mouse de leve
  let px = null, pin = 0; const base = canvas;
  base.addEventListener('pointerdown', e => { px = e.clientX; base.setPointerCapture(e.pointerId); base.classList.add('pegou'); });
  base.addEventListener('pointermove', e => { if (px !== null) { giroV = (e.clientX - px) * .011; giro += giroV; px = e.clientX; } });
  ['pointerup', 'pointercancel'].forEach(k => base.addEventListener(k, () => { px = null; base.classList.remove('pegou'); }));
  base.addEventListener('wheel', e => { zoom = Math.max(-.35, Math.min(.45, zoom - e.deltaY * .0006)); }, { passive: true });
  base.addEventListener('touchmove', e => { if (e.touches.length === 2) { const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY); if (pin) zoom = Math.max(-.35, Math.min(.45, zoom + (d - pin) * .003)); pin = d; px = null; } }, { passive: true });
  base.addEventListener('touchend', () => { pin = 0; });
  if (!TOQUE && !CALMA) addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = e.clientY / innerHeight * 2 - 1; }, { passive: true });
  requestAnimationFrame(quadro); return true;
};
C.vista = n => { if (!V[n] || n === nome) return; nome = n; giro = n === 'arsenal' ? 0 : giro % (Math.PI * 2); zoom = 0; poeArma(); };
C.operador = (id, cor) => {
  if (!C.ok) return; if (id === opId) { if (op && cor) op.setColor(cor); return; } opId = id;
  G.AS.loadChar(id).then(g => {
    if (id !== opId) return; if (op) S.remove(op.g); op = G.AS.makeChar(g, { cor }); altK = G.AS.charById(id).h / 1.8; op.g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); S.add(op.g); op.play('parado', 0); armaId = ''; poeArma(); C.pronto = true; if (C.aoAparecer) C.aoAparecer();
  }).catch(() => { });
};
C.arma = k => { kit = k; poeArma(); };
C.pose = p => { pose = p; };
function modelo(w) { const o = G.AS.PARTS.skin.ops.find(x => x.id === w.skin) || G.AS.PARTS.skin.ops[0]; const g = G.MDLS.gunMdl(w.id, o.c, w, 2); g.traverse(m => { if (m.isMesh) { m.castShadow = m.receiveShadow = true; } }); return g; }
function poeArma() {
  if (!C.ok || !kit || !G.MDLS.MDL.ok) return;
  const w = kit.mao || kit.pri, k = JSON.stringify(w) + opId;
  if (op && armaId !== k) { armaId = k; if (arma) op.g.remove(arma); arma = modelo(w); arma.userData.id = w.id; arma.scale.setScalar(.95); op.g.add(arma); }
  const v = kit.vitrine || w, q = JSON.stringify(v); if (nome === 'arsenal' && (!vit || vit.userData.q !== q)) {
    if (vit) pivo.remove(vit); vit = modelo(v); vit.userData.q = q; const b = new T.Box3().setFromObject(vit), c = b.getCenter(new T.Vector3()), s = Math.max(b.max.z - b.min.z, .42); vit.position.set(-c.x, -c.y, -c.z); const p = new T.Group(); p.add(vit); pivo.clear(); pivo.add(p); pivo.userData.k = Math.min(2.2, .98 / s); vit.userData.q = q;
  }
}
function quadro(t) {
  requestAnimationFrame(quadro); if (document.hidden || C.parado) { ult = t; return; } if (TOQUE && t - ult < 30) return;
  const dt = Math.min(.1, (t - ult) / 1000 || .016); ult = t; C.quadros++;
  const cv = R.domElement, w = cv.clientWidth, h = cv.clientHeight; if (!w || !h) return; const pr = Math.min(devicePixelRatio || 1, TOQUE ? 1.4 : 1.6); if (cv.width !== Math.floor(w * pr) || cv.height !== Math.floor(h * pr)) { R.setPixelRatio(pr); R.setSize(w, h, false); }
  const v = V[nome], k = CALMA ? 1 : 1 - Math.exp(-dt * 4.2), estreita = w / h < .85, ret = w / h; at.p.lerp(v1.set(...v.p), k); at.a.lerp(v2.set(...v.a), k); at.f += (v.f - at.f) * k; at.y += ((estreita ? (nome === 'arsenal' ? .27 : .24) : nome === 'arsenal' ? (h < 480 ? .06 : .15) : 0) - at.y) * k; at.x += ((estreita ? 0 : v.x * Math.min(1, ret / 1.5)) - at.x) * k;
  v1.copy(at.p).sub(at.a).multiplyScalar((1 - zoom) * (estreita ? (nome === 'soldado' ? 1.5 : nome === 'arsenal' ? 1.95 : 1.7) : 1)); cam.position.copy(at.a).add(v1); cam.position.x += Math.sin(t * .00023) * .03 - mx * .07; cam.position.y += Math.sin(t * .00031) * .015 + my * .035; cam.lookAt(at.a);
  cam.fov = at.f; cam.aspect = ret; cam.setViewOffset(w, h, -at.x * w, at.y * h, w, h); cam.updateMatrixWorld();
  v1.set(...(nome === 'arsenal' ? [4, 3.2, -1.6] : [-3.2, 3.4, -5])); frente.position.lerp(v1, k); frente.intensity += ((nome === 'arsenal' ? 3 : 1.5) - frente.intensity) * k;
  if (op) {
    if (nome !== 'arsenal') { giro += giroV; giroV *= Math.exp(-dt * 5); } const mira = nome === 'jogar' || nome === 'entrada' ? 0 : pose === 'mirar' ? 1 : 0; op.g.rotation.y = giro; op.play(pose === 'comemorar' ? 'comemorar' : mira ? 'mirar' : 'parado', .35); op.update(dt);
    if (arma) { arma.visible = pose !== 'comemorar'; if (op.esq) G.CORPO.arma(op, op.esq, arma, 0, mira, arma.userData.id, altK, arma.visible); }
  }
  if (nome === 'arsenal') { giro += giroV; giroV *= Math.exp(-dt * 5); const s = pivo.userData.k || 1; pivo.scale.setScalar(s); pivo.rotation.set(.05, -.34 + giro + (CALMA ? 0 : Math.sin(t * .0005) * .1), 0, 'YXZ'); } pivo.visible = nome === 'arsenal';
  if (poeira) { poeira.rotation.y = Math.sin(t * .00004) * .2; poeira.position.y = Math.sin(t * .00018) * .15; } if (facho) facho.forEach((m, i) => { m.material.opacity = .085 + .02 * Math.sin(t * .0004 + i * 1.7); });
  sol.target.position.set(nome === 'arsenal' ? -4 : 0, .5, 1); sol.position.copy(sol.target.position).addScaledVector(GFX.uniforms ? GFX.skyMat.uniforms.sunDir.value : v1, 30); sol.target.updateMatrixWorld(); R.shadowMap.needsUpdate = true;
  GFX.noOcc(() => R.render(S, cam));
}
})(window);
