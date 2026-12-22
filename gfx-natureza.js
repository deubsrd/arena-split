/* Arena Split v16 — itens e objetos do cenário feitos no Blender (tools/blender/cenario.py), com textura assada.
   Carregar depois de three.min.js/GLTFLoader e antes de game.js. O game.js chama CEN.load(pronto) uma vez.
   cenario.glb: cada nó c_NOME tem a versão leve Lc_NOME; materiais "Assado_A|B" (atlas) e "Tinta_A|B" (multiplica a cor pedida).
   Nada aqui cria colisão: quem chama mantém OBS e as caixas de tiro. */
(function (G) {
'use strict';
const T = G.THREE, DIR = 'assets/modelos/', V = '?v=1';
const CEN = G.CEN = { ok: false, o: {}, tex: {} };
const HIW = !(matchMedia('(pointer: coarse)').matches || 'ontouchstart' in G || G.AS_TV);          // celular e TV baixam só a cor pequena
const mats = {}, geos = {};
const branco = new T.DataTexture(new Uint8Array([150, 148, 140, 255]), 1, 1); branco.needsUpdate = true;

function tx(f, srgb) { return new Promise(ok => new T.TextureLoader().load(DIR + f + V, t => { t.flipY = false; if (srgb && G.GFX) t.encoding = T.sRGBEncoding; t.anisotropy = HIW ? 4 : 1; ok(t); }, undefined, () => ok(null))); }
/* material de um atlas; tinta = cor (hex) para as peças "Tinta", null para o resto. Em cache: um só por atlas e cor.
   Usa o material único do gfx-core (GMat): o atlas entra no lugar das texturas de um "tipo", com versão alta e leve. */
const TGC = {};
function tgCen(at) {
  if (TGC[at]) return TGC[at]; const X = CEN.tex[at] || {}, a = X.a || branco, hi = { a, n: X.n || null, r: X.r || null };
  return (TGC[at] = { t: 'cen_' + at, gen: 0, m: 1, lin: [.56, .56, .56], hi, lo: { a }, st: { hi: 1, lo: 1 } });
}
CEN.mat = (at, tinta = null) => {
  const k = at + '|' + (tinta == null ? '' : tinta); if (mats[k]) return mats[k];
  const m = new G.GFX.GMat({ roughness: .75, metalness: 0 }); m.name = 'cen_' + at; m.tg = tgCen(at); m._tint = tinta != null; m._col.set(tinta != null ? tinta : 0xffffff);
  m.userData.noBump = true; m.userData.cen = 1; return (mats[k] = m);
};
function geoDe(m) {           // geometria em coordenadas do nó, com cor branca (o mergeStatic junta por cor de vértice)
  const g = new T.BufferGeometry(), s = m.geometry, n = s.attributes.position.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3).fill(1), v = new T.Vector3(), nm = new T.Matrix3().getNormalMatrix(m.matrixWorld);
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(s.attributes.position, i).applyMatrix4(m.matrixWorld).toArray(P, i * 3); v.fromBufferAttribute(s.attributes.normal, i).applyMatrix3(nm).normalize().toArray(N, i * 3); U[i * 2] = s.attributes.uv.getX(i); U[i * 2 + 1] = s.attributes.uv.getY(i); }
  g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setAttribute('color', new T.BufferAttribute(C, 3)); g.setIndex(s.index.clone()); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
CEN.load = pronto => {
  if (!T.GLTFLoader || G.__noCen) return pronto();
  const L = [new Promise(ok => new T.GLTFLoader().load(DIR + (HIW ? 'cenario.glb' : 'cenario_leve.glb') + V, ok, undefined, e => { console.warn('cenário', e); ok(null); }))];
  for (const k of 'AB') { const X = CEN.tex[k] = {}; if (HIW) { L.push(tx(`cen_${k}_a.webp`, true).then(t => X.a = t)); if (G.GFX) L.push(tx(`cen_${k}_n.webp`).then(t => X.n = t), tx(`cen_${k}_r.webp`).then(t => X.r = t)); } else L.push(tx(`cen_${k}_a_m.webp`, true).then(t => X.a = t)); }
  Promise.all(L).then(([g]) => {
    if (g) { g.scene.updateMatrixWorld(true); g.scene.children.forEach(n => { const o = CEN.o[n.name] = []; n.traverse(m => { if (m.isMesh) { const [tipo, at] = m.material.name.split('_'); o.push({ g: geoDe(m), at, tinta: tipo === 'Tinta' }); } }); }); CEN.ok = true; }
    pronto();
  });
};
CEN.tem = (n, leve) => CEN.ok ? ((leve || !CEN.o[n]) && CEN.o['L' + n] ? 'L' + n : CEN.o[n] ? n : null) : null;
/* junta peças [nome, Matrix4 ou null] numa lista de malhas, uma por atlas/tinta */
CEN.pecas = (itens, tinta = null, leve = false) => {
  const key = (leve ? 'L' : '') + itens.map(([n, m]) => n + (m ? m.elements.map(e => e.toFixed(3)) : '')).join(';'); let R = geos[key];
  if (!R) {
    const Q = {}; itens.forEach(([n, m]) => { const r = CEN.tem(n, leve); if (r) CEN.o[r].forEach(p => { const k = p.at + (p.tinta ? 'T' : ''); (Q[k] || (Q[k] = { at: p.at, tinta: p.tinta, l: [] })).l.push([p.g, m]); }); });
    R = geos[key] = Object.values(Q).map(q => ({ at: q.at, tinta: q.tinta, g: q.l.length === 1 && !q.l[0][1] ? q.l[0][0] : junta(q.l) }));
  }
  return R.map(r => { const m = new T.Mesh(r.g, CEN.mat(r.at, r.tinta ? (tinta == null ? 0xffffff : tinta) : null)); m.userData.noRay = m.userData.mdl = m.userData.cen = true; return m; });
};
function junta(L) {
  let vc = 0, ic = 0; L.forEach(([g]) => { vc += g.attributes.position.count; ic += g.index.count; });
  const P = new Float32Array(vc * 3), N = new Float32Array(vc * 3), U = new Float32Array(vc * 2), I = vc > 65535 ? new Uint32Array(ic) : new Uint16Array(ic), v = new T.Vector3(), nm = new T.Matrix3(), ID = new T.Matrix4(); let o = 0, q = 0;
  L.forEach(([g, m]) => { m = m || ID; nm.getNormalMatrix(m); const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(P, (o + i) * 3); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize().toArray(N, (o + i) * 3); U[(o + i) * 2] = u.getX(i); U[(o + i) * 2 + 1] = u.getY(i); } for (let i = 0; i < g.index.count; i++) I[q++] = g.index.getX(i) + o; o += p.count; });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setAttribute('color', new T.BufferAttribute(new Float32Array(vc * 3).fill(1), 3)); g.setIndex(new T.BufferAttribute(I, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
const E = new T.Euler(), QU = new T.Quaternion(), UM = new T.Vector3(1, 1, 1);
CEN.mx = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => new T.Matrix4().compose(new T.Vector3(x, y, z), QU.setFromEuler(E.set(rx, ry, rz, 'YXZ')), UM.clone().multiplyScalar(s));
CEN.grupo = (itens, tinta, leve) => { const g = new T.Group(); CEN.pecas(itens, tinta, leve).forEach(m => { m.castShadow = m.receiveShadow = true; g.add(m); }); return g; };

/* ---------- composições dos itens coletáveis (apoiados em y = 0) ---------- */
const mx = CEN.mx;
CEN.item = (tipo, leve) => {
  if (!CEN.ok) return null;
  const I = {
    hp: () => [['c_kit', mx(0, 0, 0)]],
    ammo: () => [['c_cunhete', mx(-.06, 0, -.05, 0, .12, 0, 1.12)], ['c_carreg', mx(.05, 0, .13, 0, .35, 0, 1.12)], ['c_carreg', mx(-.02, .031, .14, 0, .75, 0, 1.12)], ['c_carreg', mx(.255, .0, .03, 0, -1.2, 0, 1.12)], ['c_cart', mx(-.17, 0, .13, 0, .9, 0, 1.12)], ['c_cart', mx(-.21, 0, .09, 0, 2.2, 0, 1.12)], ['c_cart', mx(-.125, 0, .165, 0, -.5, 0, 1.12)]],
    armor: () => [['c_colete', mx(0, -.028, 0)]],
    gren: () => [['c_caixagr', mx(0, 0, 0, 0, 0, 0, 1.15)]].concat([[-.12, .05, 'c_granada', 1], [0, .05, 'c_fumaca', 0], [.12, .05, 'c_granada', 2], [-.12, -.06, 'c_flash', 1], [0, -.06, 'c_granada', 4], [.12, -.06, 'c_fumaca', 2]].map(([x, y, n, r]) => [n, mx(x * 1.15, .058, -y * 1.15, 0, r, 0, 1.15)]))
  }[tipo];
  return I ? CEN.grupo(I(), null, leve) : null;
};
CEN.explosivo = (tipo, leve) => {
  const R = { grenade: ['c_granada', 1.6, -.034], smoke: ['c_fumaca', 1.35, -.06], flash: ['c_flash', 1.4, -.055], flare: ['c_sinal', 1.1, -.1], molotov: ['c_molotov', 1.1, -.11], mine: ['c_mina', 1.1, -.012], lgren: ['c_gl40', 1.5, 0], rocket: ['c_foguete', 1, 0] }[tipo];
  if (!R || !CEN.tem(R[0], leve)) return null;
  return CEN.grupo([[R[0], mx(0, R[2] * R[1], 0, 0, 0, 0, R[1])]], null, leve);
};

/* ---------- marca discreta dos itens: cantoneiras pintadas no chão + ícone pequeno a média distância ----------
   Uma malha instanciada e um conjunto de pontos para o mapa inteiro (2 chamadas), no lugar de um anel por item. */
const NM = 160; let MK = null, PT = null, assin = 0;
const ICO = { hp: 0, ammo: 1, armor: 2, gren: 3 };
function desenhos() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.strokeStyle = '#fff'; g.lineWidth = 5; g.lineCap = 'butt';
  [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([a, b]) => { g.beginPath(); g.moveTo(64 + a * 52, 64 + b * 32); g.lineTo(64 + a * 52, 64 + b * 52); g.lineTo(64 + a * 32, 64 + b * 52); g.stroke(); });
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 260; i++) { g.globalAlpha = Math.random() * .7; g.fillRect(Math.random() * 128, Math.random() * 128, 1 + Math.random() * 3, 1 + Math.random() * 3); }     // tinta gasta
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; const r = g.createRadialGradient(64, 64, 8, 64, 64, 60); r.addColorStop(0, 'rgba(255,255,255,.34)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const d = document.createElement('canvas'); d.width = 320; d.height = 64; const h = d.getContext('2d'); h.fillStyle = h.strokeStyle = '#fff'; h.shadowColor = 'rgba(0,0,0,.9)'; h.shadowBlur = 6;
  h.fillRect(26, 12, 12, 40); h.fillRect(12, 26, 40, 12);                                                                                   // cruz
  [0, 1, 2].forEach(k => { const x = 64 + 13 + k * 14; h.beginPath(); h.moveTo(x, 52); h.lineTo(x, 26); h.quadraticCurveTo(x + 5, 10, x + 10, 26); h.lineTo(x + 10, 52); h.fill(); });   // cartuchos
  h.beginPath(); h.moveTo(160, 10); h.lineTo(180, 17); h.quadraticCurveTo(180, 42, 160, 54); h.quadraticCurveTo(140, 42, 140, 17); h.fill();        // escudo
  h.beginPath(); h.arc(224, 37, 15, 0, 7); h.fill(); h.fillRect(219, 14, 10, 9); h.fillRect(229, 14, 9, 4);                                      // granada
  h.fillRect(262, 27, 50, 7); h.fillRect(268, 30, 13, 12); h.fillRect(284, 32, 7, 14); h.fillRect(262, 24, 8, 13);                             // arma
  const f = k => { const t = new T.CanvasTexture(k); return t; }; return [f(c), f(d)];
}
CEN.marcas = (cena, PICK, cor, lim) => {
  if (!MK) {
    const [a, b] = desenhos();
    MK = new T.InstancedMesh(new T.PlaneGeometry(1.05, 1.05).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: a, transparent: true, opacity: .32, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), NM);
    MK.frustumCulled = false; MK.raycast = () => { }; MK.setColorAt(0, new T.Color(1, 1, 1)); MK.castShadow = false; MK.renderOrder = 1; cena.add(MK);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(NM * 3), 3)); g.setAttribute('cor', new T.BufferAttribute(new Float32Array(NM * 4), 4));
    PT = new T.Points(g, new T.ShaderMaterial({ uniforms: { m: { value: b }, px: { value: 1 } }, transparent: true, depthWrite: false,
      vertexShader: 'attribute vec4 cor; varying vec4 c; uniform float px; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); float d = -p.z; c = vec4(cor.rgb, smoothstep(2.2, 4., d) * (1. - smoothstep(24., 34., d)) * .8 + cor.a * 10.); gl_PointSize = px * mix(20., 13., clamp(d / 26., 0., 1.)); gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform sampler2D m; varying vec4 c; void main(){ float k = floor(c.a / 10. + .001); float a = c.a - k * 10.; vec4 t = texture2D(m, vec2((k + gl_PointCoord.x) / 5., 1. - gl_PointCoord.y)); gl_FragColor = vec4(mix(vec3(1.), c.rgb, .35) * t.r * 2.2, t.a * a); if (gl_FragColor.a < .02) discard;\n#include <tonemapping_fragment>\n#include <encodings_fragment>\n}', fog: false }));
    PT.frustumCulled = false; PT.raycast = () => { }; PT.renderOrder = 3; cena.add(PT);
  }
  let s = PICK.length; for (let i = 0; i < PICK.length; i++) { const k = PICK[i]; if (k.active && k.mesh.visible) s = (s * 31 + i * 7 + k.x * 13 + k.z * 17 + k.y * 5) % 1e9; }
  if (s === assin) return; assin = s; let n = 0; const M4 = new T.Matrix4(), C = new T.Color(), P = PT.geometry.attributes.position, A = PT.geometry.attributes.cor;
  for (const k of PICK) { if (!k.active || !k.mesh.visible || n >= NM) continue; M4.makeRotationY(k.ry || 0).setPosition(k.x, k.y + .025, k.z); MK.setMatrixAt(n, M4); C.set(cor[k.type] || 0xdddddd); C.lerp(new T.Color(1, 1, 1), .45); MK.setColorAt(n, C); P.setXYZ(n, k.x, k.y + (k.type === 'armor' ? .78 : .62), k.z); A.setXYZW(n, C.r, C.g, C.b, ICO[k.type] === undefined ? 4 : ICO[k.type]); n++; }
  MK.count = n; MK.instanceMatrix.needsUpdate = true; MK.instanceColor.needsUpdate = true; PT.geometry.setDrawRange(0, n); P.needsUpdate = A.needsUpdate = true;
};
CEN.pxPontos = v => { if (PT) PT.material.uniforms.px.value = v; };
CEN.refaz = () => { assin = 0; };
})(window);
