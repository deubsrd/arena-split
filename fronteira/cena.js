/* Fronteira Norte — cenário 3D do menu (window.CENA): o operador da conta, com a farda e a arma dele, na beira do igarapé com neblina.
   Usa os mesmos modelos, texturas e materiais do jogo (o que baixa aqui já fica pronto para a partida).
     CENA.monta(canvas)      liga tudo; devolve false se o aparelho não tem WebGL
     CENA.vista(nome)        move a câmera: jogar, soldado, arsenal, fundo, entrada
     CENA.operador(id, cor)  · CENA.arma(kit)  · CENA.pose(nome)
   Só desenha com a página visível; no celular a 30 quadros/s. */
(function (G) {
'use strict';
const T = G.THREE, GFX = G.GFX, C = G.CENA = { ok: false, quadros: 0 };
const TOQUE = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in G, CALMA = matchMedia('(prefers-reduced-motion: reduce)').matches;
let R, S, cam, sol, ceu, op = null, opId = '', arma = null, armaId = '', vit = null, pivo, kit = null, pose = 'mirar', giro = 0, giroV = 0, mx = 0, my = 0, zoom = 0, ult = 0, nome = 'jogar', poeira, frente, altK = 1;
// câmera: posição, alvo, abertura e para que lado o assunto vai (fração da tela; livre = sem o menu por cima)
const V = {
  entrada: { p: [-1.5, 1.35, -4.6], a: [.1, 1.2, 0], f: 34, x: -.22 },
  jogar: { p: [-1.25, 1.12, -3.9], a: [0, 1.1, 0], f: 31, x: .13 },
  soldado: { p: [.75, 1.5, -2.55], a: [0, 1.32, 0], f: 31, x: .2 },
  arsenal: { p: [-2.6, 1.46, -4.6], a: [-4.4, 1.42, -4.6], f: 34, x: .19 },
  fundo: { p: [-3.4, 1.6, -5.4], a: [.6, 1.3, 1.5], f: 38, x: .3 }
}, at = { p: new T.Vector3(...V.entrada.p), a: new T.Vector3(...V.entrada.a), f: V.entrada.f, x: V.entrada.x, y: 0 }, v1 = new T.Vector3(), v2 = new T.Vector3();
const luzTex = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t; };

// o igarapé é a foto do próprio mapa (img/menu.webp) atrás de uma tela transparente; aqui só o chão que recebe a sombra e a névoa rasteira
function beira() {
  const ch = new T.Mesh(new T.PlaneGeometry(40, 40), new T.ShadowMaterial({ opacity: .42 })); ch.rotation.x = -Math.PI / 2; ch.receiveShadow = true; S.add(ch);
  const d = luzTex(32, 32, (c, w) => { const a = c.createRadialGradient(16, 16, 0, 16, 16, 16); a.addColorStop(0, '#fff'); a.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = a; c.fillRect(0, 0, w, w); });
  const N = TOQUE ? 50 : 110, p = new Float32Array(N * 3); for (let i = 0; i < N; i++) { p[i * 3] = (Math.random() - .5) * 9; p[i * 3 + 1] = Math.random() * 3; p[i * 3 + 2] = -2 + Math.random() * 7; }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(p, 3)); poeira = new T.Points(g, new T.PointsMaterial({ map: d, color: 0xf2f6ec, size: .018, transparent: true, opacity: .5, depthWrite: false, fog: false })); S.add(poeira);
}

C.monta = canvas => {
  try { R = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (_) { return false; }
  S = new T.Scene(); S.fog = new T.Fog(0xb9c8bf, 30, 90); cam = new T.PerspectiveCamera(33, 1, .05, 120);
  ceu = new T.HemisphereLight(0xffffff, 0x444444, .6); sol = new T.DirectionalLight(0xffffff, 3); S.add(ceu, sol, sol.target);
  frente = new T.DirectionalLight(0xe6efe6, .8); frente.position.set(-3.2, 3.4, -5); S.add(frente, frente.target);
  R.shadowMap.enabled = true; R.shadowMap.type = T.PCFSoftShadowMap;
  let n = ''; try { n = localStorage.getItem('as-gfx'); } catch (_) { } GFX.ENVS.menu = { zen: [0x7f98a0, .8], hor: [0xc9d6cf, 1.05], sun: [0xf4f0dc, 2.2], gnd: 0x4a4a34, cloud: .8, expo: 1, floor: [.95, 1, .92] };
  GFX.init({ renderer: R, scene: S, hemi: ceu, sun: sol }); GFX.setLevel(TOQUE || n === 'baixo' || n === 'medio' ? 'medio' : 'alto');
  GFX.env('menu', { near: 30, far: 90, sun: [0xf4f0dc, 1, -7, 11, -6], hemi: [0xc4d6c0, 0x3a3820, .8], bg: 0xb9c8bf }, null);
  GFX.shadowCfg(sol, true, TOQUE ? 1 : 0); const q = sol.shadow.camera; q.left = q.bottom = -9; q.right = q.top = 9; q.updateProjectionMatrix();
  G.CORPO.init({ vitrine: true, scene: S, camada: () => 0, escadas: [], tirolesas: [], metaArma: k => G.MDLS.MDL.o['g_' + k] ? G.MDLS.MDL.o['g_' + k].meta : null, alturaDe: p => 1 });
  G.MDLS.leve = () => !GFX.hi(); pivo = new T.Group(); pivo.position.set(-4.4, 1.42, -4.6); S.add(pivo);
  beira(); C.ok = true;
  G.MDLS.mdlArq(!GFX.hi()).then(() => { G.MDLS.MDL.ok = true; poeArma(); }).catch(() => { });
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
C.operador = (id, cor, fn) => {
  if (!C.ok) return; const vk = G.AS.fnKey(id, fn); if (vk === opId) { if (op && cor) op.setColor(cor); return; } opId = vk;
  G.AS.loadVest(id, fn).then(g => {
    if (vk !== opId) return; if (op) S.remove(op.g); op = G.AS.makeChar(g, Object.assign({ cor }, G.AS.fnOpts(id, fn))); altK = G.AS.charById(id).h / 1.8; op.g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); S.add(op.g); op.play('parado', 0); armaId = ''; poeArma(); C.pronto = true; if (C.aoAparecer) C.aoAparecer();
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
  v1.set(...(nome === 'arsenal' ? [4, 3.2, -1.6] : [-3.2, 3.4, -5])); frente.position.lerp(v1, k); frente.intensity += ((nome === 'arsenal' ? 2 : .8) - frente.intensity) * k;
  if (op) {
    if (nome !== 'arsenal') { giro += giroV; giroV *= Math.exp(-dt * 5); } const mira = nome === 'jogar' || nome === 'entrada' ? 0 : pose === 'mirar' ? 1 : 0; op.g.rotation.y = giro; op.play(pose === 'comemorar' ? 'comemorar' : mira ? 'mirar' : 'parado', .35); op.update(dt);
    if (arma) { arma.visible = pose !== 'comemorar'; if (op.esq) G.CORPO.arma(op, op.esq, arma, 0, mira, arma.userData.id, altK, arma.visible); }
  }
  if (nome === 'arsenal') { giro += giroV; giroV *= Math.exp(-dt * 5); const s = pivo.userData.k || 1; pivo.scale.setScalar(s); pivo.rotation.set(.05, -.34 + giro + (CALMA ? 0 : Math.sin(t * .0005) * .1), 0, 'YXZ'); } pivo.visible = nome === 'arsenal';
  if (poeira) { poeira.rotation.y = Math.sin(t * .00004) * .2; poeira.position.y = Math.sin(t * .00018) * .15; }
  sol.target.position.set(nome === 'arsenal' ? -4 : 0, .5, 1); sol.position.copy(sol.target.position).addScaledVector(GFX.uniforms ? GFX.skyMat.uniforms.sunDir.value : v1, 30); sol.target.updateMatrixWorld(); R.shadowMap.needsUpdate = true;
  S.background = null; GFX.noOcc(() => R.render(S, cam));
}
})(window);
