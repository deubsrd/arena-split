/* Arena Split — gorro bandeirante de selva: pala na frente, aba direita dobrada para cima com a onça, aba esquerda aberta (window.CHAPEU).
   A onça é desenho próprio do jogo, não é distintivo oficial.
   CHAPEU.poe(root, id): prende o gorro no osso da cabeça. Chamar com o boneco ainda na pose de repouso. Quem usa: `chapeu: true` em AS.CHARS. */
(function (G) {
'use strict';
const T = G.THREE, H = G.CHAPEU = {};
const BASE = (G.AS_BASE || '') + '../assets/emblemas/';
// altura da aba em relação ao topo da cabeça e folga em volta (cabelo alto pede mais)
const AJ = { albuquerque: { y: -.064, k: 1.04 }, tanque: { y: -.050, k: 1 } };
let geo, abaG, fita, placa, mPano, mAba, mFita, mOnca;
function pano(pesponto) {       // rajado próprio: massas de verde e marrom com pinceladas claras e escuras
  const W = 512, c = document.createElement('canvas'); c.width = c.height = W; const g = c.getContext('2d'); let s = 91; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const volta = f => { for (const ox of [-W, 0, W]) for (const oy of [-W, 0, W]) { g.save(); g.translate(ox, oy); f(); g.restore(); } };
  g.fillStyle = '#474c37'; g.fillRect(0, 0, W, W);
  const massa = (cor, n, R) => { for (let i = 0; i < n; i++) { const x = r() * W, y = r() * W, P = []; for (let k = 0; k < 11; k++) { const a = k / 11 * 6.283, d = R * (.5 + r() * .9), u = Math.cos(a) * d * .75, v = Math.sin(a) * d * 1.35; P.push([x + u * .8 - v * .6, y + u * .6 + v * .8]); }
    volta(() => { g.fillStyle = cor; g.beginPath(); P.forEach((p, k) => { const q = P[(k + 1) % 11], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; k ? g.quadraticCurveTo(p[0], p[1], m[0], m[1]) : g.moveTo(m[0], m[1]); }); g.quadraticCurveTo(P[0][0], P[0][1], (P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2); g.fill(); }); } };
  const pincel = (cor, n, L) => { for (let i = 0; i < n; i++) { const x = r() * W, y = r() * W, a = 2.2 + (r() - .5) * .9, F = []; for (let k = 0, m = 6 + r() * 6 | 0; k < m; k++) F.push([(k - m / 2) * (4.2 + r() * 1.8), (r() - .5) * L * .5, L * (.35 + r() * .65), 3 + r() * 4]);
    volta(() => { g.fillStyle = cor; g.translate(x, y); g.rotate(a); F.forEach(([v, u, l, e]) => { g.beginPath(); g.moveTo(u - l * .35, v); g.quadraticCurveTo(u, v - e, u + l * .65, v); g.quadraticCurveTo(u, v + e, u - l * .35, v); g.fill(); }); }); } };
  massa('#553d34', 17, 64); massa('#36432e', 10, 50); massa('#2a2c22', 7, 26); pincel('#262820', 10, 90); pincel('#989076', 13, 88); pincel('#553d34', 8, 70);
  g.fillStyle = 'rgba(0,0,0,.05)'; for (let i = 0; i < W; i += 4) { g.fillRect(i, 0, 1, W); g.fillRect(0, i, W, 1); }
  if (pesponto) for (let y = 10; y < W; y += 32) { g.fillStyle = 'rgba(0,0,0,.22)'; g.fillRect(0, y, W, 3); g.fillStyle = 'rgba(214,206,170,.34)'; for (let x = 0; x < W; x += 9) g.fillRect(x, y - 2, 5, 1.6); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t;
}
const RX = .1, RZ = .113;
const sv = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k;
// aba (a = ângulo, 0 na frente, negativo = direita de quem veste): a direita sobe junto da copa, em folha, com ponta atrás; o resto fica aberto e cai de leve
function aba(a, t, fora) {
  const g = a * 180 / Math.PI, d = -g, k = sv(30, 66, d) * (1 - sv(150, 178, d)), esq = sv(20, 80, g) * (1 - sv(140, 180, g)), tras = sv(130, 180, Math.abs(g));
  const f = mix(-.34 - .06 * esq + .16 * tras, 1.30, k), L = mix(.050 + .012 * esq - .006 * tras, .054 + .022 * Math.sin(sv(40, 165, d) * Math.PI), k), q = L * t;
  const o = -.003 + .015 * k + q * Math.cos(f) + k * .007 * Math.sin(t * Math.PI) + fora * Math.sin(Math.max(.4, f)), y = .002 - .004 * k + q * Math.sin(f) - (1 - k) * t * t * (.008 + .012 * esq) + (1 - k) * .003 * t * Math.sin(a * 5 + 1);
  return [Math.sin(a) * (RX + o), y, Math.cos(a) * (RZ + o)];
}
function malha(nu, nv, fn, uv, volta) {
  const p = [], u = [], ix = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { p.push(...fn(i / nu, j / nv)); u.push(...uv(i / nu, j / nv)); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeVertexNormals();
  if (volta) { const n = g.attributes.normal; for (let j = 0; j <= nv; j++) { const a = j * (nu + 1), b = a + nu, v = new T.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } }
  return g;
}
// copa: laterais quase retas, quina marcada pela costura e tampo oval levemente abaulado, mais alto na frente
const PERFIL = [[1, 0], [.99, .018], [.965, .038], [.93, .058], [.89, .075], [.845, .085], [.79, .0885], [.5, .094], [0, .095]];
function copa(u, v) {
  const a = (u - .5) * Math.PI * 2, q = v * (PERFIL.length - 1), i = Math.min(PERFIL.length - 2, q | 0), k = q - i, r = mix(PERFIL[i][0], PERFIL[i + 1][0], k), h = mix(PERFIL[i][1], PERFIL[i + 1][1], k);
  const m = Math.sin(Math.min(1, v * 1.15) * Math.PI), z = Math.cos(a) * r, ruga = m * (.0014 * Math.sin(a * 5 + v * 9) + .0010 * Math.sin(a * 11 - v * 15) + .0012 * Math.sin(v * 21 + 2 * Math.sin(a * 2)));
  return [Math.sin(a) * (RX * r + ruga), h * (1 + .13 * z) + ruga * .5, z * (RZ + ruga / Math.max(.3, r)) - h * .06];
}
function monta() {
  if (geo) return;
  const G1 = malha(44, 14, copa, (u, v) => [u * 3, v * .85], true), ang = u => (u - .5) * Math.PI * 2;
  // cordão ao longo de um caminho: bainha da aba, quina da copa, costuras da frente e jugular
  const cordao = (fn, n, r, fecha) => { const P = []; for (let i = 0; i < n + (fecha ? 0 : 1); i++) P.push(new T.Vector3(...fn(i / n))); return new T.TubeGeometry(new T.CatmullRomCurve3(P, !!fecha), n, r, 5, !!fecha); };
  const quina = 5 / (PERFIL.length - 1);
  geo = [G1]; abaG = malha(80, 6, (u, v) => aba(ang(u), v, 0), (u, v) => [u * 3.2 + .37, v * .34 + .2], true);
  fita = [cordao(u => aba(ang(u), 1, 0), 80, .0014, true), cordao(u => copa(u, quina), 60, .0012, true), ...[-.62, .62].map(q => cordao(t => copa(.5 + q / (Math.PI * 2), t * quina), 8, .0008))];
  // jugular: desce de trás das orelhas e passa pela nuca
  const jug = cordao(t => { const a = Math.PI + (t - .5) * 2.7, s = Math.sin(t * Math.PI); return [Math.sin(a) * (RX * (.99 - .10 * s)), .002 - .098 * s, Math.cos(a) * (RZ * .98) + .029 * s]; }, 26, .0016);
  // tudo da mesma cor numa peça só: 4 desenhos por gorro, não 8
  { const L = fita.concat(jug), p = [], n = [], u = [], ix = []; let b = 0; L.forEach(q => { p.push(...q.attributes.position.array); n.push(...q.attributes.normal.array); u.push(...q.attributes.uv.array); for (const i of q.index.array) ix.push(i + b); b += q.attributes.position.count; q.dispose(); });
    fita = new T.BufferGeometry(); fita.setAttribute('position', new T.Float32BufferAttribute(p, 3)); fita.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); fita.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); fita.setIndex(ix); }
  // onça na aba dobrada, acima da orelha, acompanhando a curva do pano
  const A = -1.72, da = .25; placa = malha(6, 4, (u, v) => aba(A + (u - .5) * 2 * da, .12 + v * .84, .0024), (u, v) => [u, v]);
  mPano = new G.GFX.GMat({ map: pano(), roughness: .93, metalness: 0, side: T.DoubleSide, name: 'Chapeu' });
  mAba = new G.GFX.GMat({ map: pano(true), roughness: .93, metalness: 0, side: T.DoubleSide, name: 'ChapeuAba' });
  mFita = new G.GFX.GMat({ color: 0x3a3d2c, roughness: .9, metalness: 0, name: 'ChapeuFita' });
  const t = new T.TextureLoader().load(BASE + 'onca.webp'); t.encoding = T.sRGBEncoding; t.anisotropy = 8;
  mOnca = new G.GFX.GMat({ map: t, alphaTest: .5, roughness: .6, metalness: 0, side: T.DoubleSide, name: 'ChapeuOnca' });
}
const m4 = () => new T.Matrix4();
// casca do capacete de corte alto: baixa na testa e na nuca, aberta acima das orelhas
const KX = .113, KZ = .128, KY = .124, BASEK = -.014, grau = a => Math.abs(a) * 180 / Math.PI;
const bordaK = a => { const g = grau(a); return mix(mix(.014, .040, sv(40, 68, g)), -.044, sv(108, 138, g)); };
function casca(a, y, fora) { const q = (y - BASEK) / KY, r = q <= 0 ? 1 : Math.pow(Math.max(0, 1 - q * q), .46), o = fora || 0; return [Math.sin(a) * (KX + o) * r, y + o * Math.max(0, q), Math.cos(a) * ((KZ + o) * r) - .004]; }
const faixaK = (a0, a1, y0, y1, o) => malha(14, 3, (u, v) => casca(a0 + (a1 - a0) * u, (typeof y0 === 'function' ? y0(u) : y0) + ((typeof y1 === 'function' ? y1(u) : y1) - (typeof y0 === 'function' ? y0(u) : y0)) * v, o), (u, v) => [u, v]);
const cordaoL = (P, r) => new T.TubeGeometry(new T.CatmullRomCurve3(P.map(p => new T.Vector3(...p))), P.length * 7, r, 5, false);
const caixa = (w, h, d, x, y, z, rx = 0) => { const g = new T.BoxGeometry(w, h, d); g.rotateX(rx); g.translate(x, y, z); return g; };
function junta(L) { const p = [], n = [], u = [], ix = []; let b = 0; L.forEach(q => { p.push(...q.attributes.position.array); n.push(...q.attributes.normal.array); u.push(...q.attributes.uv.array); for (const i of q.index.array) ix.push(i + b); b += q.attributes.position.count; });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; }
const TOPOK = BASEK + KY, PI2 = Math.PI * 2;
let kit = null, bon = null;
function montaCapacete() {
  if (kit) return kit;
  const cas = malha(64, 16, (u, v) => { const a = (u - .5) * PI2, e = bordaK(a), k = Math.sin(v * Math.PI / 2); return casca(a, TOPOK - (TOPOK - e) * (1 - Math.cos(v * Math.PI / 2)) , 0); }, (u, v) => [u, v], true);
  const borda = new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 72 }, (_, i) => { const a = i / 72 * PI2 - Math.PI; return new T.Vector3(...casca(a, bordaK(a), .0005)); }), true), 144, .0024, 5, true);
  const L = [borda];
  [-1, 1].forEach(s => {
    L.push(faixaK(s * .86, s * 2.12, .050, .065, .0055), faixaK(s * .86, s * 2.12, .050, .053, .0085), faixaK(s * .86, s * 2.12, .062, .065, .0085));       // trilho lateral
    [.95, 1.5, 2.03].forEach(q => { const p = casca(s * q, .0575, .008), b = new T.CylinderGeometry(.0034, .0034, .004, 8); b.rotateZ(Math.PI / 2); b.rotateY(-s * q + (s > 0 ? Math.PI / 2 : -Math.PI / 2)); b.translate(...p); L.push(b); });
    L.push(cordaoL([casca(s * 1.05, .042, -.004), [s * .099, .004, .036], [s * .092, -.050, .032], [s * .079, -.108, .040], [s * .042, -.158, .070], [0, -.170, .086]], .0032), cordaoL([casca(s * 2.1, .012, -.006), [s * .094, -.030, -.040], [s * .091, -.066, .006], [s * .086, -.092, .034]], .0026));   // jugular
  });
  L.push(caixa(.040, .042, .010, 0, .054, .1085, -.50), caixa(.026, .024, .010, 0, .056, .1125, -.50), caixa(.012, .007, .010, 0, .069, .1055, -.50));                      // base do visor noturno
  const vel = [faixaK(-.52, .52, .088, .100, .0014), faixaK(-2.75, -2.05, .045, .082, .0014), faixaK(2.05, 2.75, .045, .082, .0014), malha(12, 4, (u, v) => { const a = (u - .5) * PI2; return casca(a, TOPOK - .0045 * v, .0014); }, (u, v) => [u, v])];
  return kit = { cas, pecas: junta(L), vel: junta(vel) };
}
function montaBone() {
  if (bon) return bon;
  const BX = .101, BZ = .115, dome = (a, q) => { const c = Math.cos(a), h = .090 * (1 + .05 * c), y = h * Math.sin(q * Math.PI / 2) - .016 * sv(-.1, .9, -c) * (1 - q), r = Math.pow(Math.cos(q * Math.PI / 2), .74); return [Math.sin(a) * BX * r, y, Math.cos(a) * BZ * r * (c > 0 ? 1.02 : 1)]; };
  const cop = malha(60, 14, (u, v) => dome((u - .5) * PI2, v), (u, v) => [u * 3, v * .85], true);
  const pala = (u, v, o) => { const a = (u - .5) * 2.1, t = Math.pow(Math.max(0, 1 - (2 * u - 1) ** 2), .5), L = .070 * t * v; return [Math.sin(a) * (BX + .001) * (1 + v * .04 * t), .003 - .014 * v * v * t - .055 * (Math.sin(a) ** 2) * v * t + o, Math.cos(a) * (BZ + .0015) + L]; };
  const ab = [malha(26, 6, (u, v) => pala(u, v, .0022), (u, v) => [u * 1.1, v * .4]), malha(26, 6, (u, v) => pala(u, v, -.0012), (u, v) => [u * 1.1, v * .4])];
  const cost = [0, 1, 2, 3, 4, 5].map(k => cordaoL(Array.from({ length: 9 }, (_, i) => dome(k * PI2 / 6 + (k % 3 === 0 ? 0 : 0), i / 8 * .985)), .0007));
  const bt = new T.SphereGeometry(.0058, 10, 6); bt.scale(1, .5, 1); bt.translate(0, .0905, 0);
  const bd = cordaoL(Array.from({ length: 27 }, (_, i) => pala(i / 26, 1, .0005)), .0016), fx = new T.TubeGeometry(new T.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => new T.Vector3(...dome(i / 40 * PI2, 0))), true), 60, .0012, 5, true);
  return bon = { pano: junta([cop, ...ab]), det: junta([...cost, bt, bd, fx]) };
}
const CORES = H.CORES = { preto: [0x17181a, 0x0d0e0f], verde: [0x3f4a30, 0x23281c], rajado: [0xffffff, 0x23281c] };
const mats = {}, M = (n, c, r, map) => mats[n] || (mats[n] = new G.GFX.GMat({ color: c, roughness: r, metalness: 0, side: T.DoubleSide, name: n, ...(map ? { map } : {}) }));
/* tipo: 'gorro' (com a onça), 'liso' (gorro sem onça), 'capacete' ou 'bone' · cor: preto, verde ou rajado */
H.poe = (root, id, tipo = 'gorro', cor = 'verde') => {
  let osso = null, topo = null; root.traverse(o => { if (!osso && /Head$/.test(o.name)) osso = o; if (/_cabeca_capacete$/.test(o.name)) topo = o; }); if (!osso || !topo) return null;
  monta(); const a = AJ[id] || { y: -.075, k: 1 }, g = new T.Group(), C = CORES[cor] || CORES.verde; g.name = 'chapeu'; let P, dy = 0, rx = .07;
  if (tipo === 'capacete') { const K = montaCapacete(); P = [[K.cas, M('Casco_' + cor, C[0], .62)], [K.pecas, M('CascoP', 0x101112, .6)], [K.vel, M('CascoV_' + cor, C[1], .97)]]; dy = -.016; rx = .03; }
  else if (tipo === 'bone') { const B = montaBone(); P = [[B.pano, cor === 'rajado' ? mPano : M('Bone_' + cor, C[0], .94)], [B.det, M('BoneD_' + cor, C[1], .95)]]; dy = -.008; rx = .06; }
  else { P = [[geo[0], mPano], [abaG, mAba], [fita, mFita]]; if (tipo !== 'liso') P.push([placa, mOnca]); }
  P.forEach(([q, m]) => { const o = new T.Mesh(q, m.clone()); o.castShadow = o.receiveShadow = m !== mOnca; o.raycast = () => { }; g.add(o); });
  root.updateMatrixWorld(true); const inv = m4().copy(root.matrixWorld).invert(), y = new T.Vector3().setFromMatrixPosition(m4().multiplyMatrices(inv, topo.matrixWorld));
  const quer = m4().compose(new T.Vector3(0, y.y + a.y + dy, -.004), new T.Quaternion().setFromEuler(new T.Euler(rx, 0, 0)), new T.Vector3(a.k, a.k, a.k));
  m4().multiplyMatrices(m4().multiplyMatrices(inv, osso.matrixWorld).invert(), quer).decompose(g.position, g.quaternion, g.scale);
  osso.add(g); return g;
};
})(typeof window !== 'undefined' ? window : globalThis);
