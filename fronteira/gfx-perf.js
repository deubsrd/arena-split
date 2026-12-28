/* Arena Split v16 — desempenho (window.PERF). Carregar depois de gfx-core.js, GLTFLoader e meshopt_decoder.js, e ANTES de game.js.

   1. Modelos comprimidos: todo GLTFLoader do jogo passa a ler EXT_meshopt_compression (tools/desempenho/comprime.mjs).
   2. Blocos recortáveis: a malha única de cada material continua sendo UMA chamada, mas o índice é ordenado por quadra de 12 m e só
      as quadras dentro da câmera (ou da câmera do sol) são desenhadas (22 m e trechos vizinhos juntos nos níveis leves: cada trecho custa um pouco na placa do celular), com WEBGL_multi_draw. Sem a extensão, um drawElements por
      trecho, sem trocar estado. O detalhe miúdo da arquitetura entra na mesma malha, com raio próprio e fora da sombra.
   3. Sombra única: as malhas paradas do mapa projetam sombra juntas, numa malha só de posições. (PERF.prepasse = true usa a
      mesma malha como passe de profundidade; na selva rendeu 4% e custa ~200 mil triângulos: fica desligado.)
   4. Controlador automático de qualidade por tempo de quadro, com histerese (PERF.Controle é puro: tools/desempenho/controle.mjs o prova). */
(function (G) {
'use strict';
const T = G.THREE, GFX = G.GFX;
const PERF = G.PERF = { corte: true, ordena: true, prepasse: false, folhas: true, raio: 1, lod: 1 };

/* ================= 1. modelos comprimidos ================= */
if (T && T.GLTFLoader && G.MeshoptDecoder) {
  const L = T.GLTFLoader; T.GLTFLoader = class extends L { constructor(m) { super(m); this.setMeshoptDecoder(G.MeshoptDecoder); } };
}

/* ================= 2. blocos recortáveis ================= */
const RAIO = { baixo: 17, medio: 17, alto: 36, ultra: 52 };
// triângulo miúdo (área em m²) deixa de ser desenhado a partir de: nos níveis leves ~3 pontos de tela, em alto/ultra ~1,5
const MIUDO = { baixo: [.012, 26], medio: [.012, 28], alto: [.0016, 45], ultra: [.0008, 60] };
/* geo: malha estática já com índice · det: Uint8Array por triângulo (1 = detalhe miúdo) ou null · sol: malha da sombra (sem corte por tamanho) */
PERF.blocos = (geo, det = null, S = GFX.hi() ? 12 : 22, sol = false) => {
  const I = geo.index.array, P = geo.attributes.position.array, nt = I.length / 3; if (nt < 400 && !det) return;
  const mi = MIUDO[GFX.level()] || MIUDO.alto, am = sol ? 0 : (mi[0] * 2) ** 2, area = (a, b, c) => { const x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], u = P[c] - P[a], v = P[c + 1] - P[a + 1], w = P[c + 2] - P[a + 2]; return (y * w - z * v) ** 2 + (z * u - x * w) ** 2 + (x * v - y * u) ** 2; };
  const M = new Map(), L = [], bl = new Uint32Array(nt);
  for (let t = 0; t < nt; t++) {
    const a = I[t * 3] * 3, b = I[t * 3 + 1] * 3, c = I[t * 3 + 2] * 3, d = det && det[t] ? 1 : area(a, b, c) < am ? 2 : 0, s = d === 1 ? (GFX.hi() ? 10 : 15) : S, k = (d << 20) | ((Math.floor((P[a + 2] + P[b + 2] + P[c + 2]) / 3 / s) + 512) << 10) | (Math.floor((P[a] + P[b] + P[c]) / 3 / s) + 512);
    let q = M.get(k); if (!q) { M.set(k, q = { k, d, n: 0, i: 0, b: [1e9, 1e9, 1e9, -1e9, -1e9, -1e9] }); L.push(q); } q.n++;
    for (const v of [a, b, c]) for (let e = 0; e < 3; e++) { const x = P[v + e]; if (x < q.b[e]) q.b[e] = x; if (x > q.b[e + 3]) q.b[e + 3] = x; } bl[t] = k;
  }
  L.sort((x, y) => x.k - y.k); const n = L.length, B = { n, de: new Int32Array(n), qt: new Int32Array(n), d: new Uint8Array(n), r2: mi[1], c: new Float32Array(n * 6) }; let o = 0;
  L.forEach((q, i) => { B.de[i] = o; B.qt[i] = q.n * 3; B.d[i] = q.d; q.i = o; o += q.n * 3; for (let e = 0; e < 3; e++) { B.c[i * 6 + e] = (q.b[e] + q.b[e + 3]) / 2; B.c[i * 6 + 3 + e] = (q.b[e + 3] - q.b[e]) / 2; } });
  const N = new I.constructor(I.length); for (let t = 0; t < nt; t++) { const q = M.get(bl[t]), i = q.i; N[i] = I[t * 3]; N[i + 1] = I[t * 3 + 1]; N[i + 2] = I[t * 3 + 2]; q.i += 3; }
  geo.setIndex(new T.BufferAttribute(N, 1)); geo.userData.blocos = B;
};
let R = null, gl = null, MD = null, VEZ = 0, ATIVO = false, nF = 0;
const DE = new Int32Array(4096), QT = new Int32Array(4096), OFF = new Int32Array(4096), DS = new Float32Array(4096), pm = T ? new T.Matrix4() : null, CAMS = new WeakMap();
function planos(cam) {
  let C = CAMS.get(cam); if (!C) CAMS.set(cam, C = { v: -1, p: new Float32Array(24), f: new T.Frustum() }); if (C.v === VEZ) return C; C.v = VEZ;
  C.f.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); C.f.planes.forEach((q, i) => { C.p[i * 4] = q.normal.x; C.p[i * 4 + 1] = q.normal.y; C.p[i * 4 + 2] = q.normal.z; C.p[i * 4 + 3] = q.constant; }); return C;
}
// trechos do índice que esta câmera vê; devolve quantos índices serão desenhados
function faixas(B, cam, sombra) {
  const p = planos(cam).p, e = cam.matrixWorld.elements, r = (RAIO[GFX.level()] || 26) * PERF.raio, r2 = r * r, m2 = (B.r2 * (.4 + .6 * PERF.raio)) ** 2, c = B.c, perto = MD && PERF.ordena && !sombra && GFX.hi(); let tot = 0; nF = 0;
  for (let i = 0, k = 0; i < B.n; i++, k += 6) {
    const x = c[k], y = c[k + 1], z = c[k + 2], a = c[k + 3], b = c[k + 4], d = c[k + 5];
    if (B.d[i]) { if (sombra && B.d[i] === 1) continue; const u = Math.max(0, Math.abs(e[12] - x) - a), w = Math.max(0, Math.abs(e[14] - z) - d); if (u * u + w * w > (B.d[i] === 1 ? r2 : m2)) continue; }
    let fora = false; for (let q = 0; q < 24; q += 4) if (p[q] * x + p[q + 1] * y + p[q + 2] * z + p[q + 3] + Math.abs(p[q]) * a + Math.abs(p[q + 1]) * b + Math.abs(p[q + 2]) * d < 0) { fora = true; break; }
    if (fora) continue; tot += B.qt[i];
    if (perto) { const u = Math.max(0, Math.abs(e[12] - x) - a), v = Math.max(0, Math.abs(e[13] - y) - b), w = Math.max(0, Math.abs(e[14] - z) - d), q = u * u + v * v + w * w; let j = nF++; while (j > 0 && DS[j - 1] > q) { DS[j] = DS[j - 1]; DE[j] = DE[j - 1]; QT[j] = QT[j - 1]; j--; } DS[j] = q; DE[j] = B.de[i]; QT[j] = B.qt[i]; continue; }      // de perto para longe: o que tapa é pintado antes e o tapado nem chega a ser iluminado
    if (nF && DE[nF - 1] + QT[nF - 1] === B.de[i]) QT[nF - 1] += B.qt[i]; else { DE[nF] = B.de[i]; QT[nF++] = B.qt[i]; }
  }
  return tot;
}
PERF.init = c => {
  R = c.renderer; gl = R.getContext(); try { MD = gl.getExtension('WEBGL_multi_draw'); } catch (_) { MD = null; } PERF.multi = !!MD;
  const de = gl.drawElements.bind(gl);
  gl.drawElements = (m, n, t, o) => {
    if (!ATIVO) return de(m, n, t, o); const b = t === gl.UNSIGNED_INT ? 4 : 2; if (nF === 1) return de(m, QT[0], t, DE[0] * b);
    PERF.trechos = (PERF.trechos || 0) + nF; if (MD) { for (let i = 0; i < nF; i++) OFF[i] = DE[i] * b; MD.multiDrawElementsWEBGL(m, QT, 0, t, OFF, 0, nF); } else for (let i = 0; i < nF; i++) de(m, QT[i], t, DE[i] * b);
  };
  const o = R.renderBufferDirect;
  R.renderBufferDirect = function (cam, cena, geo, mat, obj, grupo) {
    const U = obj.userData; if (U.emLote || (U.soSombra && cena !== null && !PERF.prepasse)) return;      // desenhado pelo lote · malha da sombra, que na cena só serve de passe de profundidade
    if (U.folha) { const c = obj.count; obj.count = cena === null ? U.sombra : U.vistos; try { if (obj.count) o.call(this, cam, cena, geo, mat, obj, grupo); } finally { obj.count = c; } return; }
    if (U.lote === null && !obj.count) return;
    if (U.lote) { const c = obj.count; if (cena === null) obj.count = U.perto; try { if (obj.count) o.call(this, cam, cena, geo, mat, obj, grupo); } finally { obj.count = c; } return; }
    const B = PERF.corte && !grupo && geo.userData.blocos; if (!B) return o.call(this, cam, cena, geo, mat, obj, grupo);
    const n = faixas(B, cam, cena === null); if (!n) return; const full = geo.index.count; ATIVO = n !== full;
    try { o.call(this, cam, cena, geo, mat, obj, grupo); } finally { if (ATIVO) R.info.render.triangles -= (full - n) / 3; ATIVO = false; }      // o contador do three não sabe do recorte
  };
};
PERF.novaVista = () => { VEZ++; };            // a cada renderer.render: os planos de cada câmera são refeitos uma vez

/* ================= 3. sombra única das malhas paradas ================= */
const SOMB = [];
// tira de menos de 2 cm (chanfro das quinas): menor que um ponto do mapa de sombra, e era quase metade dos triângulos do passe
function fina(V, a, b, c) { const x = V[b] - V[a], y = V[b + 1] - V[a + 1], z = V[b + 2] - V[a + 2], u = V[c] - V[a], v = V[c + 1] - V[a + 1], w = V[c + 2] - V[a + 2], p = V[c] - V[b], q = V[c + 1] - V[b + 1], r = V[c + 2] - V[b + 2], n = Math.hypot(y * w - z * v, z * u - x * w, x * v - y * u); return n < .02 * Math.sqrt(Math.max(x * x + y * y + z * z, u * u + v * v + w * w, p * p + q * q + r * r)); }
PERF.soltaSombra = () => { SOMB.forEach(m => { m.geometry.dispose(); m.removeFromParent(); }); SOMB.length = 0; };
PERF.sombra = (raiz, on) => {
  if (!on) { PERF.soltaSombra(); return; } const L = []; raiz.traverse(o => { if (o.isMesh && o.userData.parada && o.castShadow) L.push(o); }); if (!L.length) return;
  if (!SOMB.length) for (const lado of [T.FrontSide, T.DoubleSide]) {
    const Q = L.filter(m => m.material.side === lado && !m.material.alphaTest); if (!Q.length) continue; let vc = 0, ic = 0;
    const util = m => { const B = m.geometry.userData.blocos; if (!B) return [[0, m.geometry.index.count]]; const r = []; for (let i = 0; i < B.n; i++) if (B.d[i] !== 1) r.push([B.de[i], B.qt[i]]); return r; };
    Q.forEach(m => { vc += m.geometry.attributes.position.count; util(m).forEach(u => ic += u[1]); }); if (!ic) continue;
    const P = new Float32Array(vc * 3), I = vc > 65535 ? new Uint32Array(ic) : new Uint16Array(ic); let v = 0, k = 0;
    Q.forEach(m => { const g = m.geometry, X = g.index.array; P.set(g.attributes.position.array, v * 3); const V = g.attributes.position.array; util(m).forEach(([a, n]) => { for (let i = a; i < a + n; i += 3) if (!fina(V, X[i] * 3, X[i + 1] * 3, X[i + 2] * 3)) { I[k++] = X[i] + v; I[k++] = X[i + 1] + v; I[k++] = X[i + 2] + v; } }); v += g.attributes.position.count; });
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setIndex(new T.BufferAttribute(I.slice(0, k), 1)); PERF.blocos(g, null, 8, true); g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new T.Mesh(g, new T.MeshBasicMaterial({ side: lado, colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 2 })); m.renderOrder = -100; m.userData.soSombra = m.userData.noRay = true; m.raycast = () => { }; m.frustumCulled = false; m.receiveShadow = false; raiz.add(m); SOMB.push(m);
  }
  L.forEach(m => { if (!m.material.alphaTest) m.castShadow = false; }); SOMB.forEach(m => { m.castShadow = true; });
};

/* ================= lotes de objetos soltos repetidos =================
   Itens, barris, caixotes, cones, motos: mesma geometria e material viram uma chamada instanciada. Os objetos originais continuam na
   cena (visibilidade, posição, tiro); só não são desenhados. A cada vista entram os visíveis na câmera; os de até 14 m vêm antes e são
   os únicos na sombra. Quem ficaria menor que ~2 pontos na tela não entra. */
const LOTES = [], CLM = new WeakMap(), sph = T ? new T.Sphere() : null;
function gemeo(m) { let c = CLM.get(m); if (!c) { c = m.clone(); for (const k of ['onBeforeCompile', 'customProgramCacheKey']) if (Object.prototype.hasOwnProperty.call(m, k)) c[k] = m[k]; c.name = m.name; CLM.set(m, c); } return c; }      // material próprio: alternar instanciado/solto no mesmo faria o three reprocurar o programa a cada objeto
PERF.soltaLotes = () => { LOTES.forEach(l => { l.dispose(); l.removeFromParent(); }); LOTES.length = 0; };
PERF.lotes = raiz => {
  PERF.soltaLotes(); if (!PERF.corte) return; const M = new Map();
  raiz.traverse(o => { if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.userData.parada || o.userData.soSombra || Array.isArray(o.material) || !o.material.isGfx || o.material.transparent || o.material.visible === false || o.renderOrder) return; const k = o.geometry.uuid + o.material.uuid; (M.get(k) || M.set(k, []).get(k)).push(o); });
  M.forEach(L => {
    const g = L[0].geometry, lv = L[0].userData.leve && L[0].userData.leve(); if (L.length < 2 && !lv) return; if (!g.boundingSphere) g.computeBoundingSphere(); const I = new T.InstancedMesh(g, gemeo(L[0].material), L.length); I.instanceMatrix.setUsage(T.DynamicDrawUsage); I.frustumCulled = false; I.raycast = () => { }; I.count = 0; I.receiveShadow = true;
    I.userData = { lote: L, perto: 0, noRay: true }; L.forEach(o => { o.userData.emLote = true; o.castShadow = false; }); raiz.add(I); LOTES.push(I);
    if (lv) { const J = new T.InstancedMesh(lv, I.material, L.length); J.instanceMatrix.setUsage(T.DynamicDrawUsage); J.frustumCulled = false; J.raycast = () => { }; J.count = 0; J.receiveShadow = true; J.userData = { lote: null, perto: 0, noRay: true, semSombra: true }; I.userData.longe = J; raiz.add(J); LOTES.push(J); }      // peça de cenário grande: ao longe entra a versão leve
  });
};
PERF.encheLotes = (cena, cam) => {
  if (!LOTES.length) return; cena.updateMatrixWorld(); if (!cam.parent) cam.updateMatrixWorld(); const F = planos(cam).f, e = cam.matrixWorld.elements, lim = (GFX.hi() ? .0022 : .005) / Math.max(.2, PERF.lod);
  for (const I of LOTES) {
    if (!I.userData.lote) continue; const J = I.userData.longe, JA = J && J.instanceMatrix.array; let jn = 0;
    const L = I.userData.lote, A = I.instanceMatrix.array, bs = I.geometry.boundingSphere, raiz = I.parent; let n = 0, p = 0;
    for (const o of L) {
      let v = true; for (let q = o; q && q !== raiz; q = q.parent) if (!q.visible) { v = false; break; } if (!v) continue;
      sph.copy(bs).applyMatrix4(o.matrixWorld); const dx = sph.center.x - e[12], dy = sph.center.y - e[13], dz = sph.center.z - e[14], d2 = dx * dx + dy * dy + dz * dz, perto = d2 < 196; if (!perto && (sph.radius * sph.radius < lim * lim * d2 || !F.intersectsSphere(sph))) continue;
      if (J && d2 > 200 * PERF.lod * (1 + bs.radius) ** 2) { JA.set(o.matrixWorld.elements, jn++ * 16); continue; }
      if (perto && p < n) { A.copyWithin(n * 16, p * 16, p * 16 + 16); A.set(o.matrixWorld.elements, p * 16); p++; } else { A.set(o.matrixWorld.elements, n * 16); if (perto) p++; } n++;
    }
    if (J) { J.count = jn; if (jn) { J.instanceMatrix.updateRange.count = jn * 16; J.instanceMatrix.needsUpdate = true; } }
    I.count = n; I.userData.perto = p; if (n) { I.instanceMatrix.updateRange.offset = 0; I.instanceMatrix.updateRange.count = n * 16; I.instanceMatrix.needsUpdate = true; }
  }
};

/* ================= folhagem =================
   Malhas instanciadas paradas (copas, moitas, capim): a cada vista, só as que a câmera vê, de perto para longe; depois delas, as que só
   importam para a sombra. Refeito quando a câmera anda 40 cm ou gira ~3 graus, com folga na borda. */
const FOLHAS = []; let FK = new Float32Array(4096), FI = new Int32Array(4096);
PERF.soltaFolhas = () => { FOLHAS.length = 0; };
PERF.folhagem = I => {
  if (!PERF.folhas || I.count < 3) return; const g = I.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); const n = I.count, C = new Float32Array(n * 4); if (n > FK.length) { FK = new Float32Array(n); FI = new Int32Array(n); }
  for (let i = 0; i < n; i++) { pm.fromArray(I.instanceMatrix.array, i * 16); sph.copy(g.boundingSphere).applyMatrix4(pm); C[i * 4] = sph.center.x; C[i * 4 + 1] = sph.center.y; C[i * 4 + 2] = sph.center.z; C[i * 4 + 3] = sph.radius; }
  I.userData.folha = { n, C, M: I.instanceMatrix.array.slice(), K: I.instanceColor ? I.instanceColor.array.slice() : null }; I.userData.vistos = I.userData.sombra = n; I.instanceMatrix.setUsage(T.DynamicDrawUsage); if (I.instanceColor) I.instanceColor.setUsage(T.DynamicDrawUsage); FOLHAS.push(I);
};
const fcam = { p: T ? new T.Vector3() : null, q: T ? new T.Quaternion() : null, fov: 0, asp: 0, n: -1, hi: null }, fp = T ? new T.Vector3() : null, fq = T ? new T.Quaternion() : null, fs = T ? new T.Vector3() : null;
PERF.encheFolhas = cam => {
  if (!FOLHAS.length) return; const e = cam.matrixWorld.elements; cam.matrixWorld.decompose(fp, fq, fs); const hi = GFX.hi();
  if (fcam.n === FOLHAS.length && fcam.hi === hi && fcam.fov === cam.fov && fcam.asp === cam.aspect && fcam.p.distanceToSquared(fp) < .16 && Math.abs(fcam.q.dot(fq)) > .9996) return;
  fcam.p.copy(fp); fcam.q.copy(fq); fcam.fov = cam.fov; fcam.asp = cam.aspect; fcam.n = FOLHAS.length; fcam.hi = hi; const P = planos(cam).p;
  for (const I of FOLHAS) {
    const F = I.userData.folha, C = F.C, A = I.instanceMatrix.array, K = I.instanceColor && I.instanceColor.array; let n = 0, m = F.n;
    for (let i = 0, k = 0; i < F.n; i++, k += 4) { const x = C[k], y = C[k + 1], z = C[k + 2], d = Math.hypot(x - e[12], y - e[13], z - e[14]), r = C[k + 3] + .45 + d * .06; let v = true; for (let q = 0; q < 24; q += 4) if (P[q] * x + P[q + 1] * y + P[q + 2] * z + P[q + 3] < -r) { v = false; break; }
      if (v) { let j = n++; while (j > 0 && FK[j - 1] > d) { FK[j] = FK[j - 1]; FI[j] = FI[j - 1]; j--; } FK[j] = d; FI[j] = i; } else if (hi && I.castShadow && d < 55) FI[--m] = i; }
    let t = n; for (let j = m; j < F.n; j++) FI[t++] = FI[j];
    for (let j = 0; j < t; j++) { const i = FI[j]; for (let q = 0; q < 16; q++) A[j * 16 + q] = F.M[i * 16 + q]; if (K) { K[j * 3] = F.K[i * 3]; K[j * 3 + 1] = F.K[i * 3 + 1]; K[j * 3 + 2] = F.K[i * 3 + 2]; } }
    I.userData.vistos = n; I.userData.sombra = t; if (!t) continue; I.instanceMatrix.updateRange.count = t * 16; I.instanceMatrix.needsUpdate = true; if (K) { I.instanceColor.updateRange.count = t * 3; I.instanceColor.needsUpdate = true; }
  }
};

/* ================= 4. controlador =================
   Janela de ~1,2 s de tempos de quadro; o décimo mais lento (engasgo isolado) não conta.
   desce: mediana aparada acima do limite em 2 janelas seguidas (ou 1, se passar do dobro).
   sobe: no ritmo da tela por `espera` segundos. Se depois de subir voltar a cair em 15 s, aquela subida espera o triplo (até 4 min):
   é o que impede o vai e vem, já que a sincronia da tela esconde quanta folga existe.
   teto: se três descidas seguidas não mudarem nada e o ritmo for constante, vai direto ao último degrau tirar a prova; se nem ali mudar
   (tela de 30 Hz, economia de bateria), devolve a qualidade. */
class Controle {
  constructor(o = {}) { this.n = o.n || 1; this.lim = o.lim || 19.5; this.bom = o.bom || 17.6; this.g = 0; this.zera(o.graca === undefined ? 4 : o.graca); this.esp = []; this.subiu = -1e9; this.seguidas = []; this.t = 0; this.teto = 0; this.bomT = 0; }
  zera(graca = .7) { this.L = []; this.T = 0; this.ruins = 0; this.calma = graca; this.bomT = 0; }
  degraus(n) { this.n = n; this.g = Math.min(this.g, n - 1); }
  // ms = tempo do quadro. Devolve null ou { g: novo degrau, motivo, ms }; motivo 'fundo' = já está no último e continua lento
  quadro(ms) {
    if (!(ms > 0) || ms > 1500) { this.L.length = 0; this.T = 0; return null; } const s = ms / 1000; this.t += s; if (this.calma > 0) { this.calma -= s; return null; }
    this.L.push(ms); this.T += s; if (this.T < 1.2 || (this.L.length < 12 && this.T < 3)) return null;
    const L = this.L.sort((a, b) => a - b), k = Math.max(1, Math.floor(L.length * .9)); let m = 0; for (let i = 0; i < k; i++) m += L[i]; m /= k; const reg = L[Math.floor(L.length * .85)] - L[Math.floor(L.length * .1)] < 3.5, dur = this.T; this.L = []; this.T = 0; this.ms = m;
    const lim = this.teto ? Math.max(this.lim, this.teto * 1.2) : this.lim, bom = this.teto ? Math.max(this.bom, this.teto * 1.06) : this.bom;
    if (m > lim) {
      this.bomT = 0; if (++this.ruins < 2 && m < lim * 2) return null; this.ruins = 0;
      const S = this.seguidas; if (S.length && this.t - S[S.length - 1].t > 20) S.length = 0;
      const igual = S.length >= 3 && reg && !this.teto && S.every(q => q.reg && Math.abs(q.m - m) < m * .05);
      // três degraus sem efeito: a sincronia pode estar escondendo a melhora (31 ms e 18 ms aparecem ambos como 33). Tira a prova no último degrau
      if (igual && this.g < this.n - 1) { this.g = this.n - 1; this.calma = .7; return { g: this.g, motivo: 'prova', ms: m }; }
      if (igual) { const g = S[0].g; this.teto = m; S.length = 0; this.g = g; this.calma = 1; return { g, motivo: 'teto', ms: m }; }
      if (this.t - this.subiu < 15) { this.esp[this.g] = Math.min(240, (this.esp[this.g] || 8) * 3); this.subiu = -1e9; }
      if (this.g >= this.n - 1) return { g: this.g, motivo: 'fundo', ms: m };
      S.push({ m, g: this.g, reg, t: this.t }); this.g = Math.min(this.n - 1, this.g + (m > lim * 2 ? 2 : 1)); this.calma = .7; return { g: this.g, motivo: 'desce', ms: m };
    }
    this.ruins = 0; if (m > bom) { this.bomT = 0; return null; }
    this.bomT += dur; if (!this.g || this.bomT < (this.esp[this.g - 1] || 8)) return null;
    this.g--; this.bomT = 0; this.subiu = this.t; this.calma = .7; this.seguidas.length = 0; return { g: this.g, motivo: 'sobe', ms: m };
  }
}
PERF.Controle = Controle;
/* degraus de cada nível, do completo ao mais leve. res = fração da resolução · ao, msaa = pós · sombra: 0 cheia, 1 meia,
   2 = 1/4 e curta · passo = sombra refeita a cada N quadros · det = raio do detalhe miúdo · lod = distância dos modelos cheios. Em escolha manual só a resolução anda. */
const cheio = { res: 1, ao: 1, msaa: 1, sombra: 0, det: 1, lod: 1, passo: 1, cine: 1 }, monta = L => { let a = cheio; return L.map(q => (a = Object.assign({}, a, q))); };
const ESC = PERF.ESCADAS = {
  ultra: monta([{}, { passo: 2 }, { cine: 0 }, { res: .85 }, { res: .72 }, { ao: 0 }, { msaa: 0 }, { sombra: 1 }, { det: .7, lod: .75 }, { res: .6 }]),
  alto: monta([{}, { passo: 2 }, { cine: 0 }, { res: .88 }, { res: .76 }, { ao: 0 }, { msaa: 0 }, { sombra: 1 }, { det: .65, lod: .7 }, { res: .64, sombra: 2 }]),
  medio: monta([{}, { res: .88, cine: 0 }, { res: .78 }, { det: .7, lod: .7 }, { res: .68 }, { res: .6, det: .5, lod: .5 }]),
  baixo: monta([{}, { res: .88 }, { res: .78 }, { det: .6, lod: .6 }, { res: .68 }, { res: .6, det: .4, lod: .4 }])
};
PERF.manual = q => (q === 'alto' || q === 'ultra' ? [1, .9, .8, .7, .6] : [1, .88, .78, .68, .6]).map(res => Object.assign({}, cheio, { res, cine: res > .75 ? 1 : 0 }));
})(typeof window !== 'undefined' ? window : globalThis);
