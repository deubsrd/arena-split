/* Arena Split v16 — itens e objetos do cenário feitos no Blender (tools/blender/cenario.py), com textura assada.
   Carregar depois de three.min.js/GLTFLoader e antes de game.js. O game.js chama CEN.load(pronto) uma vez.
   cenario.glb: cada nó c_NOME tem a versão leve Lc_NOME; materiais "Assado_A|B" (atlas) e "Tinta_A|B" (multiplica a cor pedida).
   Nada aqui cria colisão: quem chama mantém OBS e as caixas de tiro. */
(function (G) {
'use strict';
const T = G.THREE, DIR = '../assets/modelos/', V = '?v=3';
const CEN = G.CEN = { ok: false, o: {}, tex: {} };
const HIW = !(matchMedia('(pointer: coarse)').matches || 'ontouchstart' in G);          // celular e TV baixam só a cor pequena
const mats = {}, geos = {};
const branco = new T.DataTexture(new Uint8Array([150, 148, 140, 255]), 1, 1); branco.needsUpdate = true;

function tx(f, srgb) { return new Promise(ok => new T.TextureLoader().load(DIR + f + V, t => { t.flipY = false; if (srgb && G.GFX) t.encoding = T.sRGBEncoding; t.anisotropy = HIW ? 4 : 1; ok(G.GFX.pronta(t)); }, undefined, () => ok(null))); }
/* material de um atlas; tinta = cor (hex) para as peças "Tinta", null para o resto. Em cache: um só por atlas e cor.
   Usa o material único do gfx-core (GMat): o atlas entra no lugar das texturas de um "tipo", com versão alta e leve. */
const TGC = {};
function tgCen(at) {
  if (TGC[at]) return TGC[at];
  return (TGC[at] = { t: 'cen_' + at, gen: 0, m: 1, lin: [.56, .56, .56], hi: {}, lo: { a: branco, n: null, r: null }, st: { hi: 1, lo: 1 } });      // as imagens entram depois, sem recompilar
}
CEN.mat = (at, tinta = null, vz = false) => {      // face dupla só em B e C, que têm aros e calotas abertos
  const k = at + '|' + (tinta == null ? '' : tinta) + (vz ? 'V' : ''); if (mats[k]) return mats[k];
  const m = new G.GFX.GMat({ roughness: .75, metalness: 0, side: at === 'A' ? T.FrontSide : T.DoubleSide }); m.name = 'cen_' + at; m.tg = tgCen(at); m._tint = tinta != null; m._col.set(tinta != null ? tinta : 0xffffff);
  m.userData.noBump = true; m.userData.cen = 1; if (vz) G.GFX.CINE.verniz(m); return (mats[k] = m);
};
function geoDe(m) {           // geometria em coordenadas do nó, com cor branca (o mergeStatic junta por cor de vértice)
  const g = new T.BufferGeometry(), s = m.geometry, n = s.attributes.position.count, P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), C = new Float32Array(n * 3).fill(1), v = new T.Vector3(), nm = new T.Matrix3().getNormalMatrix(m.matrixWorld);
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(s.attributes.position, i).applyMatrix4(m.matrixWorld).toArray(P, i * 3); v.fromBufferAttribute(s.attributes.normal, i).applyMatrix3(nm).normalize().toArray(N, i * 3); U[i * 2] = s.attributes.uv.getX(i); U[i * 2 + 1] = s.attributes.uv.getY(i); }
  g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('normal', new T.BufferAttribute(N, 3)); g.setAttribute('uv', new T.BufferAttribute(U, 2)); g.setAttribute('color', new T.BufferAttribute(C, 3)); g.setIndex(s.index.clone()); g.computeBoundingBox(); g.computeBoundingSphere(); return g;
}
CEN.load = pronto => {
  if (!T.GLTFLoader || G.__noCen) return pronto();
  const L = [new Promise(ok => new T.GLTFLoader().load(DIR + (HIW ? 'cenario.glb' : 'cenario_leve.glb') + V, ok, undefined, e => { console.warn('cenário', e); ok(null); }))];
  // imagens fora da espera: a peça aparece na cor média, recebe a pequena e, no PC, a grande quando a partida já corre
  for (const k of 'ABC') { const g = tgCen(k); tx(`cen_${k}_a_m.webp`, true).then(a => { if (a) G.GFX.umPorQuadro(() => { g.lo = { a, n: null, r: null }; g.gen++; if (g.hi.a) a.dispose(); }); });
    if (HIW) G.GFX.depois(() => Promise.all([tx(`cen_${k}_a.webp`, true), tx(`cen_${k}_n.webp`), tx(`cen_${k}_r.webp`)]).then(([a, n, r]) => a && G.GFX.umPorQuadro(() => { g.hi = { a, n, r }; g.gen++; if (G.GFX.hi() && g.lo.a) g.lo.a.dispose(); }))); }
  if (G.NAT) L.push(G.NAT.pronto);
  Promise.all(L).then(([g]) => {
    if (g) { g.scene.updateMatrixWorld(true); g.scene.children.forEach(n => { const o = CEN.o[n.name] = []; n.traverse(m => { if (m.isMesh) { const [tipo, at] = m.material.name.split('_'); o.push({ g: geoDe(m), at, tinta: tipo === 'Tinta' }); } }); }); CEN.ok = true; }
    pronto();
  });
};
CEN.tem = (n, leve) => CEN.ok ? ((leve || !CEN.o[n]) && CEN.o['L' + n] ? 'L' + n : CEN.o[n] ? n : null) : null;
/* junta peças [nome, Matrix4 ou null] numa lista de malhas, uma por atlas/tinta */
CEN.pecas = (itens, tinta = null, leve = false, vz = false) => {
  const key = (leve ? 'L' : '') + itens.map(([n, m]) => n + (m ? m.elements.map(e => e.toFixed(3)) : '')).join(';'); let R = geos[key];
  if (!R) {
    const Q = {}; itens.forEach(([n, m]) => { const r = CEN.tem(n, leve); if (r) CEN.o[r].forEach(p => { const k = p.at + (p.tinta ? 'T' : ''); (Q[k] || (Q[k] = { at: p.at, tinta: p.tinta, l: [] })).l.push([p.g, m]); }); });
    R = geos[key] = Object.values(Q).map(q => ({ at: q.at, tinta: q.tinta, g: q.l.length === 1 && !q.l[0][1] ? q.l[0][0] : junta(q.l) }));
  }
  return R.map((r, i) => { const m = new T.Mesh(r.g, CEN.mat(r.at, r.tinta ? (tinta == null ? 0xffffff : tinta) : null, vz && r.tinta)); m.userData.noRay = m.userData.mdl = m.userData.cen = true; m.name = itens[0][0]; if (!leve) m.userData.leve = () => { const q = CEN.pecas(itens, tinta, true, vz)[i]; return q && q.material === m.material && q.geometry.index.count < m.geometry.index.count * .7 ? q.geometry : null; }; return m; });      // leve(): geometria para longe (lotes do gfx-perf.js)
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

/* ================= natureza e chão =================
   Só visual (sem OBS, sem teste de tiro). Moitas e copas usam a MESMA malha e as mesmas posições em todos os níveis: a
   folhagem esconde igual para todo mundo. O que muda por nível é capim rasteiro, pedrisco e resolução da imagem. */
(function (G) {
'use strict';
const T = G.THREE, CEN = G.CEN, HIW = !(matchMedia('(pointer: coarse)').matches || 'ontouchstart' in G), uT = { value: 0 };
const NAT = G.NAT = { uT }, V3 = T.Vector3, UP = new V3(0, 1, 0);
const rng = s => () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const cor = h => new T.Color(h);

/* ---------- folhagem: planos com recorte; a normal sai do centro da copa (luz macia) e o vento balança as pontas ---------- */
let FOL = null;
NAT.folhaMat = () => {
  if (FOL) return FOL;
  const tx = G.GFX.duas('../assets/modelos/cen_folhas', { v: '?v=1' });
  const m = FOL = G.GFX.lam({ map: tx, alphaTest: .4, side: T.DoubleSide, roughness: .72 }); m.name = 'folhagem'; G.GFX.fosco(m); m.userData.noBump = true; const base = m.onBeforeCompile, key = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    base.call(this, sh, r); sh.uniforms.gVento = uT; sh.vertexShader = 'uniform float gVento;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
	#ifdef USE_INSTANCING
		float gvp = instanceMatrix[3].x * .7 + instanceMatrix[3].z * .5; transformed.xz += vec2(sin(gVento * 1.3 + gvp + position.y * 2.), cos(gVento * 1.1 + gvp + position.x * 2.)) * .025 * max(0., position.y + .2);
	#endif`);
    sh.fragmentShader = '#undef SHADOWMAP_TYPE_PCF_SOFT\n' + sh.fragmentShader;      // folha é miúda e tremida: uma leitura do mapa de sombra basta, a borda macia não se vê
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', T.ShaderChunk.normal_fragment_begin.replace('gl_FrontFacing ? 1.0 : - 1.0', '1.0'));
  };
  m.customProgramCacheKey = function () { return key.call(this) + 'folha'; }; return m;
};
const CEL = [[0, .5], [.5, .5], [0, 0], [.5, 0]];      // galho largo, fronde, capim, galho miúdo
function malhaCartas(L) {     // L: [{c: célula, p: [4 ou 2n cantos], uv: [...], n: normais}]
  const P = [], N = [], U = [], I = []; L.forEach(q => { const o = P.length / 3; q.p.forEach((v, i) => { P.push(v.x, v.y, v.z); N.push(q.n[i].x, q.n[i].y, q.n[i].z); U.push(CEL[q.c][0] + q.uv[i][0] * .5, CEL[q.c][1] + q.uv[i][1] * .5); }); for (let k = 0; k + 3 < q.p.length; k += 2) I.push(o + k, o + k + 1, o + k + 3, o + k, o + k + 3, o + k + 2); });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeBoundingSphere(); return g;
}
const nEsf = (v, c, k = .35) => v.clone().sub(c).normalize().addScaledVector(UP, k).normalize();
function carta(c, ce, dir, giro, tam, centro) {        // quadrado de frente para `dir`
  const z = dir.clone().normalize(), x = new V3().crossVectors(Math.abs(z.y) > .95 ? new V3(1, 0, 0) : UP, z).normalize().applyAxisAngle(z, giro), y = new V3().crossVectors(z, x), h = tam / 2;
  const p = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => ce.clone().addScaledVector(x, a * h).addScaledVector(y, b * h)); return { c, p, uv: [[.01, .01], [.99, .01], [.01, .99], [.99, .99]], n: p.map(v => nEsf(v, centro)) };
}
function fronde(a, L, alt, larg, seg, giro = 0) {      // fronde de samambaia arqueada saindo da origem
  const d = new V3(Math.cos(a), 0, Math.sin(a)), s = new V3(-d.z, 0, d.x), p = [], uv = [], n = []; for (let i = 0; i <= seg; i++) { const t = i / seg, c = d.clone().multiplyScalar(L * (t * .55 + t * t * .45)); c.y = alt * (Math.sin(t * 2.3) * 1.25 - t * t * .35); for (const k of [-1, 1]) { p.push(c.clone().addScaledVector(s, k * larg / 2).add(new V3(0, -.06 * larg, 0))); uv.push([k < 0 ? .16 : .92, .02 + t * .95]); n.push(new V3(d.x * .4, 1, d.z * .4).normalize()); } } return { c: 1, p, uv, n };
}
const GEO = {};
const geo = (k, f) => GEO[k] || (GEO[k] = f());
const copaG = v => geo('copa' + v, () => { const r = rng(91 + v * 17), L = [], O = new V3(0, -.35, 0); for (let i = 0; i < 26; i++) { const a = i * 2.39996, y = 1 - (i + .5) / 26 * 1.55, q = Math.sqrt(Math.max(.05, 1 - y * y)), d = new V3(Math.cos(a) * q, y, Math.sin(a) * q), c = d.clone().multiplyScalar(.52 + r() * .3); c.y *= .62; L.push(carta(i % 3 ? 0 : 3, c, new V3(d.x + r() - .5, d.y * .7 + .5 + r() * .5, d.z + r() - .5), r() * 6, .85 + r() * .35, O)); } return malhaCartas(L); });
const moitaG = v => geo('moita' + v, () => { const r = rng(41 + v * 13), L = [], O = new V3(0, -.3, 0); for (let i = 0; i < (v === 1 ? 11 : 6); i++) L.push(fronde(i * 2.39996 + r() * .4, .95 + r() * .35, .55 + r() * .35, .42, 3)); if (v !== 1) for (let i = 0; i < 13; i++) { const a = i * 2.39996, d = new V3(Math.cos(a), .25 + r() * 1.1, Math.sin(a)); L.push(carta(v === 2 ? 3 : 0, new V3(Math.cos(a) * (.25 + r() * .5), .3 + r() * .55, Math.sin(a) * (.25 + r() * .5)), d, r() * 6, .75 + r() * .3, O)); } return malhaCartas(L); });
const capimG = () => geo('capim', () => { const L = []; for (let i = 0; i < 2; i++) { const a = i * Math.PI / 2 + .3, x = Math.cos(a) * .5, z = Math.sin(a) * .5; L.push({ c: 2, p: [new V3(-x, 0, -z), new V3(x, 0, z), new V3(-x, .9, -z), new V3(x, .9, z)], uv: [[.01, .012], [.99, .012], [.01, .9], [.99, .9]], n: [0, 1, 2, 3].map(() => new V3(x * .3, 1, z * .3).normalize()) }); } return malhaCartas(L); });
/* lista de [x, y, z, sx, sy, sz, giro, cor] -> malha instanciada */
function inst(g, m, L, sombra = true) { if (!L.length) return null; const I = new T.InstancedMesh(g, m, L.length), M = new T.Matrix4(), q = new T.Quaternion(), p = new V3(), s = new V3(), c = new T.Color(); L.forEach((a, i) => { M.compose(p.set(a[0], a[1], a[2]), q.setFromAxisAngle(UP, a[6] || 0), s.set(a[3], a[4], a[5])); I.setMatrixAt(i, M); if (a[7] !== undefined) I.setColorAt(i, a[7].isColor ? a[7] : c.set(a[7])); }); I.frustumCulled = false; I.raycast = () => { }; I.userData.noRay = true; I.userData.semSombra = !sombra; I.receiveShadow = true; return I; }
NAT.inst = inst;
const verde = r => new T.Color().setRGB(1.25 + r() * .55, 1.25 + r() * .4, .9 + r() * .4);
NAT.copas = (canopy, seed) => { const r = rng(seed), G3 = [[], [], []]; canopy.forEach(([x, h, z, w], i) => { const k = Math.min(w, 4.6); G3[i % 3].push([x, h - .3, z, k * 1.02, k * .95, k * 1.02, r() * 6, verde(r)]); if (w > 3.4) { const a = r() * 6; G3[(i + 1) % 3].push([x + Math.cos(a) * k * .55, h - k * .55, z + Math.sin(a) * k * .55, k * .6, k * .55, k * .6, r() * 6, verde(r)]); } }); return G3.map((L, v) => inst(copaG(v), NAT.folhaMat(), L)).filter(Boolean); };
NAT.moitas = (pos, seed) => { const r = rng(seed), G3 = [[], [], []]; pos.forEach(([x, z, s], i) => G3[i % 3].push([x, 0, z, s * 1.2, s * 1.0, s * 1.2, r() * 6, verde(r)])); return G3.map((L, v) => inst(moitaG(v), NAT.folhaMat(), L)).filter(Boolean); };

/* ---------- tronco: base alargada em sapopemas, tortuoso, galhos que entram na copa ---------- */
let CASCA = null; const cascaM = () => { if (!CASCA) { CASCA = G.GFX.mat('casca', { color: 0x7a6650, roughness: .951 }); CASCA.userData.tile = null; } return CASCA; };
let CASCAQ = null; const cascaQ = () => { if (!CASCAQ) { CASCAQ = G.GFX.mat('casca', { color: 0x3a332d, roughness: .952 }); CASCAQ.userData.tile = null; } return CASCAQ; };
function tubo(P, R, seg, B, m = 1.5, lobo = null) {    // P: pontos, R: raios
  const o = B.p.length / 3, u = new V3(1, 0, 0), t = new V3(), v = new V3(), w = new V3(); let len = 0;
  P.forEach((p, i) => { t.copy(P[Math.min(i + 1, P.length - 1)]).sub(P[Math.max(i - 1, 0)]).normalize(); u.addScaledVector(t, -u.dot(t)); if (u.lengthSq() < 1e-4) u.set(0, 0, 1).addScaledVector(t, -t.z); u.normalize(); v.crossVectors(t, u); if (i) len += p.distanceTo(P[i - 1]);
    for (let k = 0; k <= seg; k++) { const a = k / seg * Math.PI * 2, r = R[i] * (lobo ? lobo(a, i, p) : 1); w.set(0, 0, 0).addScaledVector(u, Math.cos(a)).addScaledVector(v, Math.sin(a)); B.p.push(p.x + w.x * r, p.y + w.y * r, p.z + w.z * r); B.n.push(w.x, w.y, w.z); B.u.push(k / seg * Math.max(1, Math.round(R[0] * 6.28 / m * 1.2)), len / m); } });
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < seg; k++) { const a = o + i * (seg + 1) + k, b = a + seg + 1; B.i.push(a, a + 1, b + 1, a, b + 1, b); }
}
NAT.tronco = (h, r, seed, leve, seca) => {
  const q = rng(seed * 9973 | 0), B = { p: [], n: [], u: [], i: [] }, f1 = q() * 6, f2 = q() * 6, tor = Math.min(.9, h * .045), ys = leve ? [-.05, .12, .5, 1.6, h * .5, h] : [-.05, .06, .2, .45, .9, 1.7, 3, h * .42, h * .6, h * .8, h].filter((y, i, a) => !i || y > a[i - 1]);
  const eixo = y => { const t = Math.max(0, y / h - .12); return new V3(Math.sin(t * 5 + f1) * tor * t, y, Math.cos(t * 4 + f2) * tor * t); }, raio = y => r * (1 - .45 * Math.max(0, y / h));
  const nl = 4 + (q() * 3 | 0); tubo(ys.map(eixo), ys.map(raio), leve ? 7 : 12, B, 1.5, (a, i, p) => { const b = seca ? .5 : 1, e = Math.exp(-Math.max(0, p.y) * 2.6); return 1 + b * e * (.45 + .75 * Math.pow(.5 + .5 * Math.cos(a * nl + f1), 2)) + .06 * Math.sin(a * 3 + p.y * 2 + f2); });
  const ng = seca ? 5 : leve ? 3 : 5; for (let i = 0; i < ng; i++) { const y = h * (seca ? .45 + .5 * i / ng : .74 + .22 * i / ng), a = i * 2.4 + f1, L = (seca ? .8 + q() * 1.4 : 1.4 + q() * 1.5) * Math.min(1, h / 7), b = eixo(y), P = [0, .35, .7, 1].map((t, k) => b.clone().add(new V3(Math.cos(a + t * .4) * L * t, L * (.35 * t + .5 * t * t) * (seca ? .7 : 1) + (k && seca ? (q() - .5) * .3 : 0), Math.sin(a + t * .4) * L * t))); tubo(P, [raio(y) * .5, raio(y) * .36, raio(y) * .22, raio(y) * .08], leve ? 4 : 6, B); }
  if (seca) { const b = eixo(h); tubo([b, b.clone().add(new V3(.05, .35, .03))], [raio(h), .01], leve ? 5 : 8, B); }     // ponta lascada
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(B.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(B.u, 2)); g.setIndex(B.i);
  const m = new T.Mesh(g, seca ? cascaQ() : cascaM()); m.userData.noRay = true; return m;
};
NAT.tora = (len, seed, leve) => { const B = { p: [], n: [], u: [], i: [] }, q = rng(seed * 7919 | 0), f = q() * 6, n = leve ? 3 : 8, P = [], R = []; for (let i = 0; i <= n; i++) { const t = i / n; P.push(new V3(Math.sin(t * 3 + f) * .05, .34 + Math.sin(t * 4 + f) * .03, (t - .5) * len)); R.push(.37 - .05 * t); } tubo(P, R, leve ? 8 : 13, B, 1.5, (a, i) => 1 + .05 * Math.sin(a * 5 + i * .8) + .03 * Math.sin(a * 9 + f)); if (!leve) tubo([new V3(.2, .5, len * .2), new V3(.42, .72, len * .23), new V3(.5, .95, len * .22)], [.09, .06, .03], 6, B);
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(B.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(B.n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(B.u, 2)); g.setIndex(B.i); const m = new T.Mesh(g, cascaM()); m.userData.noRay = true;
  const L = [m]; [-1, 1].forEach(s => { const c = new T.Mesh(new T.CircleGeometry(s < 0 ? .365 : .315, leve ? 8 : 13), topoM()); c.position.set(P[s < 0 ? 0 : n].x, P[s < 0 ? 0 : n].y, s * len / 2); if (s < 0) c.rotation.y = Math.PI; c.userData.noRay = true; L.push(c); }); return L; };
let TOPO = null; function topoM() { if (TOPO) return TOPO; const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); g.fillStyle = '#4b3a28'; g.fillRect(0, 0, 128, 128); const r = rng(3); for (let i = 58; i > 1; i -= 1.6 + r() * 1.6) { g.fillStyle = r() < .5 ? '#a58a62' : '#8f744e'; g.beginPath(); for (let k = 0; k < 40; k++) { const a = k / 40 * 6.283, q = i * (1 + .03 * Math.sin(a * 3 + 1) + .02 * Math.sin(a * 7)); g.lineTo(64 + Math.cos(a) * q, 64 + Math.sin(a) * q); } g.fill(); } g.strokeStyle = 'rgba(40,28,16,.7)'; for (let i = 0; i < 5; i++) { const a = r() * 6; g.lineWidth = 1 + r(); g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 50, 64 + Math.sin(a) * 50); g.stroke(); } const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; TOPO = G.GFX.lam({ map: t }); return TOPO; }

/* ---------- água: quase preta, lisa, com ondulação que reflete o céu ---------- */
let ONDA = null; const AG = [];
function ondas() {            // normal repetível, soma de senos em frequências inteiras
  if (ONDA) return ONDA; const S = HIW ? 256 : 64, D = new Uint8Array(S * S * 4), r = rng(8), W = []; for (let i = 0; i < 22; i++) { const k = 1 + i * .55, a = r() * 6.28; W.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), r() * 6.28, 1 / (1.5 + k)]); }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let dx = 0, dy = 0; for (const [a, b, f, p] of W) { const c = Math.cos((a * x + b * y) / S * 6.283 + f) * p; dx += a * c; dy += b * c; } const n = new V3(-dx * .055, -dy * .055, 1).normalize(), i = (y * S + x) * 4; D[i] = n.x * 127 + 128; D[i + 1] = n.y * 127 + 128; D[i + 2] = n.z * 127 + 128; D[i + 3] = 255; }
  ONDA = new T.DataTexture(D, S, S); ONDA.wrapS = ONDA.wrapT = T.RepeatWrapping; ONDA.minFilter = T.LinearMipmapLinearFilter; ONDA.magFilter = T.LinearFilter; ONDA.generateMipmaps = true; ONDA.anisotropy = HIW ? 4 : 1; ONDA.needsUpdate = true; return ONDA;
}
let ONDC = null;
// nos níveis leves não há reflexo: o céu refletido na ondulação vai pintado na cor
function ondasCor() { if (ONDC) return ONDC; const n = ondas(), S = n.image.width, D = new Uint8Array(S * S * 4); for (let i = 0; i < S * S; i++) { const q = Math.max(0, Math.min(1, .42 + (n.image.data[i * 4] - 128) / 52 + (n.image.data[i * 4 + 1] - 128) / 90)), k = q * q; D[i * 4] = 112 + 70 * k; D[i * 4 + 1] = 118 + 76 * k; D[i * 4 + 2] = 116 + 90 * k; D[i * 4 + 3] = 255; } ONDC = new T.DataTexture(D, S, S); ONDC.encoding = T.sRGBEncoding; ONDC.wrapS = ONDC.wrapT = T.RepeatWrapping; ONDC.minFilter = T.LinearMipmapLinearFilter; ONDC.magFilter = T.LinearFilter; ONDC.generateMipmaps = true; ONDC.needsUpdate = true; return ONDC; }
NAT.aguaMat = (c, opac, forca = .5, vel = [.02, .012]) => {
  const a = new T.DataTexture(new Uint8Array([52, 52, 52, 255]), 1, 1); a.wrapS = a.wrapT = T.RepeatWrapping; a.needsUpdate = true; const la = ondasCor().clone(); la.needsUpdate = true; const m = new G.GFX.GMat({ roughness: .06, metalness: 0, transparent: opac < 1, opacity: opac }); m.name = 'agua'; m.tg = { t: 'agua', gen: 0, m: 1, lin: [1, 1, 1], hi: { a, n: ondas(), r: null }, lo: { a: la }, st: { hi: 1, lo: 1 } };
  m._tint = true; m._col.set(c); m.normalScale.set(forca, forca); m.userData.noBump = true; G.GFX.CINE.espelha(m, forca > .6 ? .05 : .03); AG.push([a, vel], [la, vel]); return m;
};
NAT.plano = (w, d, m, esc) => { const g = new T.PlaneGeometry(w, d), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * w / esc, u.getY(i) * d / esc); const q = new T.Mesh(g, m); q.rotation.x = -Math.PI / 2; q.userData.noRay = true; return q; };
NAT.anima = t => { uT.value = t % 6283; AG.forEach(([a, v]) => a.offset.set(t * v[0] % 1, t * v[1] % 1)); };

/* ---------- decalques: tudo de um mapa numa malha só ---------- */
let DEC = null, DECJ = null, SUJ = null, POC = null;
function decMat() { if (!DEC) { const t = G.GFX.decais(); DEC = G.GFX.lam({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); DEC.userData.noBump = true; } return DEC; }
const DN = { rachadura_1: 0, rachadura_2: 1, oleo_1: 2, oleo_2: 3, pneu: 0, queimado: 0, escorrido: 0 };
function quads(L, m) {       // L: [centro V3, eixo u V3 (meia largura), eixo v V3 (meia altura), [u0, v0, u1, v1], normal]
  if (!L.length) return null; const P = [], N = [], U = [], I = []; L.forEach(([c, u, v, r, n], i) => { [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => { P.push(c.x + u.x * a + v.x * b, c.y + u.y * a + v.y * b, c.z + u.z * a + v.z * b); N.push(n.x, n.y, n.z); U.push(a < 0 ? r[0] : r[2], b < 0 ? r[1] : r[3]); }); const o = i * 4; new V3().crossVectors(u, v).dot(n) > 0 ? I.push(o, o + 1, o + 2, o, o + 2, o + 3) : I.push(o, o + 2, o + 1, o, o + 3, o + 2); });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(U, 2)); g.setIndex(I); const q = new T.Mesh(g, m); q.raycast = () => { }; q.userData.noRay = q.userData.semSombra = true; q.renderOrder = 1; return q;
}
function desenho(S, f) { const c = document.createElement('canvas'); c.width = c.height = S; f(c.getContext('2d'), S); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; return t; }
function sujMat() {           // terra acumulada no pé da parede: densa em v = 0, some em v = 1
  if (!SUJ) { const t = desenho(256, (g, S) => { const r = rng(12), im = g.createImageData(S, S), k = [1, 2, 3, 5, 8, 13].map(f => [f, r() * 6.28, 1 / Math.sqrt(f)]); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = 1 - y / S, b = k.reduce((s, [f, p, a]) => s + Math.sin(x / S * 6.283 * f + p) * a, 0) * .07 + .52, e = Math.max(0, 1 - v / b), i = (y * S + x) * 4; im.data[i] = 74; im.data[i + 1] = 64; im.data[i + 2] = 51; im.data[i + 3] = Math.min(1, Math.pow(e, 1.25) * 1.25) * (.7 + r() * .3) * 215; } g.putImageData(im, 0, 0); }); t.wrapS = T.RepeatWrapping;
    SUJ = G.GFX.lam({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }); SUJ.userData.noBump = true; } return SUJ;
}
function pocaMat() {          // poça: lâmina lisa de contorno irregular
  if (!POC) { const t = desenho(256, (g, S) => { const r = rng(21); g.fillStyle = 'rgba(30,29,27,.93)'; g.filter = 'blur(5px)'; g.beginPath(); const f = [r() * 6, r() * 6, r() * 6]; for (let k = 0; k <= 80; k++) { const a = k / 80 * 6.283, q = S * (.33 + .06 * Math.sin(a * 2 + f[0]) + .045 * Math.sin(a * 3 + f[1]) + .02 * Math.sin(a * 7 + f[2])); g.lineTo(S / 2 + Math.cos(a) * q, S / 2 + Math.sin(a) * q); } g.fill(); });
    POC = G.GFX.lam({ map: t, transparent: true, depthWrite: false, roughness: .05, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); POC.userData.noBump = true; G.GFX.CINE.espelha(POC, .012); } return POC;
}
const pedraG = () => geo('pedra', () => { const g = new T.IcosahedronGeometry(1, 0), p = g.attributes.position, v = new V3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = .72 + .42 * Math.abs(Math.sin(v.x * 7.1 + v.y * 3.3 + v.z * 5.7)); p.setXYZ(i, v.x * k, v.y * k * .6, v.z * k); } g.computeVertexNormals(); return g; });
/* pé das paredes, pedrisco, capim, manchas e poças. o = { OBS, H, mapa, y, nivel, livre(x, z, r), ruas } -> lista de malhas */
const CH = { campo: { suj: 1, pedra: 1, capim: .5, oleo: 14, rach: 44, pneu: 14, poca: 0 }, porto: { suj: 1, pedra: .6, capim: .1, oleo: 44, rach: 40, pneu: 26, poca: 26 }, galpao: { suj: .8, pedra: .5, capim: 0, oleo: 22, rach: 20, pneu: 10, poca: 0 }, selva: { suj: 0, pedra: .8, capim: 0, solto: 1500, poca: 14 }, favela: { suj: .8, pedra: .8, capim: .3, oleo: 8, rach: 16, poca: 8 }, cidadela: { suj: .7, pedra: .4, capim: .2, oleo: 6, rach: 20, pneu: 6, poca: 0 } };
NAT.chao = o => {
  const C = CH[o.mapa]; if (!C) return []; const r = rng(777), lv = o.nivel === 'baixo' ? .35 : o.nivel === 'medio' ? .5 : 1, S = [], D = [], Q = [], P = [], K = [], R = [], Y = .012;
  const B = o.OBS.filter(b => b.b < .1 && b.t > 1.2 && !b.soft && !b.off), dentro = (x, z) => o.OBS.some(b => b.b < .2 && x > b.x0 - .02 && x < b.x1 + .02 && z > b.z0 - .02 && z < b.z1 + .02);
  B.forEach(b => { const w = b.x1 - b.x0, d = b.z1 - b.z0; if (Math.max(w, d) < 1) return;
    [[0, -1, w], [0, 1, w], [-1, 0, d], [1, 0, d]].forEach(([nx, nz, L]) => { if (L < 1) return; const cx = (b.x0 + b.x1) / 2 + nx * w / 2, cz = (b.z0 + b.z1) / 2 + nz * d / 2, tx = nz ? 1 : 0, tz = nx ? 1 : 0, n = Math.max(1, Math.round(L / 2));
      for (let i = 0; i < n; i++) { const u = (i + .5) / n * L - L / 2, x = cx + tx * u, z = cz + tz * u; if (Math.abs(x) > o.H || Math.abs(z) > o.H || dentro(x + nx * .25, z + nz * .25)) continue; const l = .5 + r() * .6;
        if (C.suj && r() < C.suj) S.push([new V3(x + nx * l / 2, Y, z + nz * l / 2), new V3(tx * L / n / 2, 0, tz * L / n / 2), new V3(nx * l / 2, 0, nz * l / 2), [i * .5 + r(), 0, 0, 1], UP]);
        if (S.length && C.suj) { const q = S[S.length - 1][3]; q[2] = q[0] + .55; }
        for (let k = 0; k < 3; k++) if (r() < C.pedra * lv * .7) { const e = .02 + Math.pow(r(), 3) * .085, f = .04 + r() * r() * .6; R.push([x + nx * f + tx * (r() - .5) * 2, e * .2, z + nz * f + tz * (r() - .5) * 2, e, e, e * (1 + r()), r() * 6]); }
        if (r() < C.capim * lv) { const e = .18 + r() * .3; K.push([x + nx * (.05 + r() * .12) + tx * (r() - .5), 0, z + nz * (.05 + r() * .12) + tz * (r() - .5), e * 1.2, e, e * 1.2, r() * 3, new T.Color(1.5 + r() * .5, 1.35 + r() * .3, .9)]); } } }); });
  const solto = (n, f, m = .8) => { for (let i = 0, t = 0; i < n && t < n * 12; t++) { const x = (r() * 2 - 1) * (o.H - 2), z = (r() * 2 - 1) * (o.H - 2); if (!o.livre(x, z, m)) continue; f(x, z); i++; } };
  const I = DECJ && DECJ.itens, dec = nm => (x, z) => { const q = I[nm], a = r() * 6.28, e = .8 + r() * .6, c = Math.cos(a), s = Math.sin(a), w = q.metros[0] * e / 2, h = q.metros[1] * e / 2; D.push([new V3(x, Y + .003, z), new V3(c * w, 0, s * w), new V3(-s * h, 0, c * h), [q.x + .002, 1 - q.y - q.h + .002, q.x + q.w - .002, 1 - q.y - .002], UP]); };
  // ferrugem escorrida nas laterais dos contêineres
  if (I) o.OBS.forEach(b => { const w = b.x1 - b.x0, d = b.z1 - b.z0; if (b.snd !== 'metal' || Math.abs(b.t - b.b - 2.6) > .05 || Math.max(w, d) < 5 || Math.min(w, d) > 3) return; const q = I.escorrido, al = w > d;
    [-1, 1].forEach(s => { for (let k = 0; k < 2; k++) { if (r() > .6) continue; const e = .5 + r() * .5, u = (r() - .5) * (Math.max(w, d) - 1.8), c = al ? new V3((b.x0 + b.x1) / 2 + u, 0, s > 0 ? b.z1 + .022 : b.z0 - .022) : new V3(s > 0 ? b.x1 + .022 : b.x0 - .022, 0, (b.z0 + b.z1) / 2 + u); c.y = b.t - .13 - e * .7; D.push([c, al ? new V3(e * .7, 0, 0) : new V3(0, 0, e * .7), new V3(0, e * .7, 0), [q.x + .002, 1 - q.y - q.h + .002, q.x + q.w - .002, 1 - q.y - .002], al ? new V3(0, 0, s) : new V3(s, 0, 0)]); } }); });
  // barranco do igarapé: a lama morre na terra em vez de acabar numa linha
  (o.aguas || []).forEach(([x0, z0, x1, z1]) => { for (let z = z0; z < z1; z += 3) [[x0 - 1.55, -1], [x1 + 1.55, 1]].forEach(([x, s]) => { const l = .7 + r() * .5; S.push([new V3(x + s * l / 2, .024, z + 1.5), new V3(0, 0, 1.5), new V3(s * l / 2, 0, 0), [r(), 0, 0, 1], UP]); const q = S[S.length - 1][3]; q[2] = q[0] + .9; }); });
  if (I) { solto(C.oleo | 0, (x, z) => dec(r() < .5 ? 'oleo_1' : 'oleo_2')(x, z), .9); solto((C.rach | 0) * (lv > .6 ? 1 : .5), (x, z) => dec(r() < .5 ? 'rachadura_1' : 'rachadura_2')(x, z), .8); solto(C.pneu | 0, dec('pneu'), 1); }
  // poças: cada uma tem sorteio próprio, separado do capim e do pedrisco, que mudam com o nível: todos na sala veem as mesmas (o celular não carrega os enfeites miúdos, então eles não contam)
  for (let i = 0; i < (C.poca | 0); i++) { const q = rng(4100 + i * 37); let x = 0, z = 0, ok = false; for (let k = 0; k < 24 && !ok; k++) { x = (q() * 2 - 1) * (o.H - 2); z = (q() * 2 - 1) * (o.H - 2); ok = o.livre(x, z, 1.6, true); } if (!ok) continue; const a = q() * 6.28, e = .7 + q() * 1.3, c = Math.cos(a) * e, s = Math.sin(a) * e; P.push([new V3(x, Y + .006, z), new V3(c * 1.5, 0, s * 1.5), new V3(-s, 0, c), [0, 0, 1, 1], UP]); }
  if (P.length) G.GFX.CINE.superficie({ y: Y + .006, pontos: P.map(q => [q[0].x, q[0].z, Math.max(q[1].length(), q[2].length())]) });
  if (C.solto) { solto(C.solto * lv, (x, z) => { const e = .22 + r() * .3; K.push([x, 0, z, e * 1.5, e, e * 1.5, r() * 3, new T.Color(1.3 + r() * .6, 1.35 + r() * .4, .9)]); }, .15); solto(260 * lv, (x, z) => { const e = .02 + Math.pow(r(), 4) * .13; R.push([x, e * .15, z, e, e, e * (1 + r()), r() * 6]); }, .2); }
  (o.beira || []).forEach(([x, z]) => { const e = .06 + r() * .2; R.push([x, e * .1, z, e, e, e * (1 + r() * .6), r() * 6]); if (r() < .5 * lv) K.push([x + r() - .5, 0, z + r() - .5, .7, .5, .7, r() * 3, new T.Color(1.3, 1.5, .9)]); });
  return [quads(S, sujMat()), quads(D, decMat()), quads(P, pocaMat()), inst(pedraG(), G.GFX.mat(o.mapa === 'selva' ? 'concreto' : 'concreto', { color: o.mapa === 'selva' ? 0x6d685c : 0x8a8478 }), R, false), inst(capimG(), NAT.folhaMat(), K, false)].filter(Boolean);
};
NAT.pronto = fetch('../assets/tex/decais.json').then(r => r.json()).then(j => { DECJ = j; }).catch(() => { });
})(window);
