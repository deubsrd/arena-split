/* Comprime os .glb do jogo (EXT_meshopt_compression, lido por lib/meshopt_decoder.js) e gera modelos_leve.glb.
   Fonte = arquivos .glb como saem do Blender/tools; roda por cima deles mesmos e pula o que já está comprimido.
   uso: GT=/pasta/node_modules node comprime.mjs PASTA_ASSETS
   - posição continua em ponto flutuante (arredondada a 1/16384 m): encaixe de mãos, contorno e caixas de tiro não mudam
   - cor de 8 bits fica exata (no modelos.glb o alfa guarda a classe do material)
   - modelos_leve.glb (celular, TV e nível baixo): versões L* + armas, miras e mãos de 1ª pessoa simplificadas (M*) */
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { pathToFileURL } from 'url';
const GT = process.env.GT || '/home/claude/gt/node_modules', A = process.argv[2], imp = p => import(pathToFileURL(path.join(GT, p)).href);
const pk = n => { const j = JSON.parse(fs.readFileSync(path.join(GT, n, 'package.json'))), e = j.exports && (j.exports['.'] || j.exports); const f = e && (e.import || e.default || e.node) || j.module || j.main; return n + '/' + (typeof f === 'string' ? f : f.default); };
const { NodeIO, Logger, PropertyType, VertexLayout } = await imp(pk('@gltf-transform/core')), { ALL_EXTENSIONS, EXTMeshoptCompression } = await imp(pk('@gltf-transform/extensions'));
const { dedup, prune, reorder, quantize, weld, simplifyPrimitive } = await imp(pk('@gltf-transform/functions'));
const { MeshoptEncoder, MeshoptDecoder, MeshoptSimplifier } = await imp(pk('meshoptimizer')); await MeshoptEncoder.ready; await MeshoptDecoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder }).setVertexLayout(process.env.SEP ? VertexLayout.SEPARATE : VertexLayout.INTERLEAVED), log = new Logger(Logger.Verbosity.ERROR);
const kb = f => (fs.statSync(f).size / 1024 | 0) + ' KB', tris = n => { let t = 0; n.traverse(o => { const m = o.getMesh(); if (m) m.listPrimitives().forEach(p => t += p.getIndices().getCount() / 3); }); return t; };
async function grava(doc, f, pos) {
  doc.setLogger(log);
  for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const P = p.getAttribute('POSITION'), a = P.getArray(); if (a instanceof Float32Array) P.setArray(a.map(v => Math.round(v * 16384) / 16384)); }
  await doc.transform(dedup({ propertyTypes: [PropertyType.ACCESSOR] }), reorder({ encoder: MeshoptEncoder, target: 'size' }), quantize({ pattern: pos ? /./ : /^(NORMAL|TEXCOORD|WEIGHTS|JOINTS)/, quantizePosition: 13, quantizeNormal: pos ? 8 : 10, quantizeColor: 8, quantizeTexcoord: 14, quantizeWeight: 8 }), prune({ keepAttributes: true, keepLeaves: true, keepExtras: true }));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE }); await io.write(f, doc);
}
const comprimido = d => d.getRoot().listExtensionsUsed().some(e => e.extensionName === 'EXT_meshopt_compression');
/* 1ª pessoa leve: [nome, fração dos triângulos, erro máximo em metros]. A malha do Blender tem um vértice por face nas quinas, o que
   trava o simplificador: aqui os vértices são juntados por posição e cor, simplificados, e as normais refeitas com quina acima de 50°. */
const LEVE = [[/^h_/, .26, .004], [/^i_/, .3, .002], [/^g_(rifle|burst|dmr|ak|sniper|pesada|auto12|lmg)$/, .42, .003], [/^g_/, .55, .0025], [/^a_/, .4, .002]];
function simplifica(p, frac, erro) {
  const P = p.getAttribute('POSITION'), C = p.getAttribute('COLOR_0'), I = p.getIndices().getArray(), n = P.getCount(), K = new Map(), re = new Uint32Array(n), pos = [], col = [], v = [], c = [];
  for (let i = 0; i < n; i++) { P.getElement(i, v); C.getElement(i, c); const k = v.map(x => Math.round(x * 2e4)).join() + '|' + (Math.round(c[3] * 255) >> 4) + '|' + c.slice(0, 3).map(x => Math.round(x * 12)); let j = K.get(k);      // desgaste da aresta e variação miúda de cor não seguram o vértice
    if (j === undefined) { K.set(k, j = pos.length / 3); pos.push(...v.slice(0, 3)); const q = c.map(x => Math.round(x * 255)); q[3] = (q[3] & 240) | Math.min(q[3] & 15, 4); col.push(...q); }      // aresta gasta sai: na malha simples ela clareava a face inteira
     re[i] = j; }
  const nc = c.length; let ix = []; for (let i = 0; i < I.length; i += 3) { const a = re[I[i]], b = re[I[i + 1]], d = re[I[i + 2]]; if (a !== b && b !== d && a !== d) ix.push(a, b, d); }
  const F = Float32Array.from(pos), esc = MeshoptSimplifier.getScale(F, 3), alvo = Math.max(12, Math.round(I.length / 3 * frac)) * 3; let [ox] = MeshoptSimplifier.simplify(Uint32Array.from(ix), F, 3, alvo, erro / esc);
  // normais: média ponderada pela área das faces vizinhas que formam menos de 50° com a face
  const nf = ox.length / 3, fn = [], viz = new Map(); for (let f = 0; f < nf; f++) { const q = [0, 1, 2].map(k => ox[f * 3 + k] * 3), e = [0, 1, 2].map(k => F[q[1] + k] - F[q[0] + k]), g = [0, 1, 2].map(k => F[q[2] + k] - F[q[0] + k]); fn.push([e[1] * g[2] - e[2] * g[1], e[2] * g[0] - e[0] * g[2], e[0] * g[1] - e[1] * g[0]]); q.forEach(t => { const kp = Math.round(F[t] * 2e4) + ',' + Math.round(F[t + 1] * 2e4) + ',' + Math.round(F[t + 2] * 2e4); (viz.get(kp) || viz.set(kp, []).get(kp)).push(f); }); }
  const oP = [], oN = [], oC = [], oI = [], V = new Map(), len = a => Math.hypot(...a) || 1e-12;
  for (let f = 0; f < nf; f++) for (let k = 0; k < 3; k++) { const t = ox[f * 3 + k] * 3, kp = Math.round(F[t] * 2e4) + ',' + Math.round(F[t + 1] * 2e4) + ',' + Math.round(F[t + 2] * 2e4), a = fn[f], la = len(a), s = [0, 0, 0]; for (const h of viz.get(kp)) { const b = fn[h], d = (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / la / len(b); if (d > .64) for (let e = 0; e < 3; e++) s[e] += b[e]; } const l = len(s), N = s.map(x => Math.round(x / l * 127)), key = t + '|' + N; let j = V.get(key); if (j === undefined) { V.set(key, j = oP.length / 3); oP.push(F[t], F[t + 1], F[t + 2]); oN.push(...N.map(x => x / 127)); for (let e = 0; e < nc; e++) oC.push(col[t / 3 * nc + e]); } oI.push(j); }
  const at = (tipo, arr, norm) => p.getAttribute('POSITION') && doc0.createAccessor().setType(tipo).setArray(arr).setNormalized(!!norm).setBuffer(doc0.getRoot().listBuffers()[0]);
  p.setAttribute('POSITION', at('VEC3', new Float32Array(oP))).setAttribute('NORMAL', at('VEC3', new Float32Array(oN))).setAttribute('COLOR_0', at('VEC' + nc, new Uint8Array(oC), true)).setIndices(at('SCALAR', oP.length / 3 > 65535 ? new Uint32Array(oI) : new Uint16Array(oI)));
}
let doc0 = null;
async function leve(f) {
  const doc = doc0 = await io.read(f), rel = {}; doc.setLogger(log);
  for (const n of doc.getRoot().getDefaultScene().listChildren()) {
    const nome = n.getName(); if (/^L/.test(nome)) continue; const R = LEVE.find(r => r[0].test(nome)); if (!R) { n.dispose(); continue; }
    n.setName('M' + nome); const a = tris(n); n.traverse(o => { const m = o.getMesh(); if (m) { const s = o.getWorldScale()[0]; m.listPrimitives().forEach(p => simplifica(p, R[1], R[2] / s)); } }); rel[nome] = [a, tris(n)];
  }
  await doc.transform(prune({ keepAttributes: true, keepLeaves: false, keepExtras: true })); const s = path.join(path.dirname(f), 'modelos_leve.glb'); await grava(doc, s, true); console.log('modelos_leve.glb', kb(s), JSON.stringify(rel));
}
/* cenario_leve.glb: as peças grandes (moto, cavalo, carros, kit) ainda tinham de 1 a 5 mil triângulos no celular. A costura de textura
   é preservada pelo simplificador; erro máximo de 1,2% do tamanho da peça. */
async function cenLeve(f) {
  const doc = await io.read(f), rel = {}; doc.setLogger(log); await doc.transform(weld());
  for (const n of doc.getRoot().getDefaultScene().listChildren()) { if (!/^Lc_/.test(n.getName())) continue; const a = tris(n); const saco = /saco/.test(n.getName()); if (a < 600 && !saco) continue; const k = saco ? .45 : Math.max(.42, 500 / a);      // o saco se repete às centenas
    n.traverse(o => { const m = o.getMesh(); if (m) m.listPrimitives().forEach(p => simplifyPrimitive(p, { simplifier: MeshoptSimplifier, ratio: k, error: saco ? .04 : .012 })); }); rel[n.getName()] = [a, tris(n)]; }
  await grava(doc, f); console.log(path.basename(f), kb(f), JSON.stringify(rel));
}
const M = path.join(A, 'modelos'), Q = path.join(A, 'chars'), L = [path.join(M, 'modelos.glb'), path.join(M, 'cenario.glb'), path.join(M, 'cenario_leve.glb'), ...fs.readdirSync(Q).filter(f => f.endsWith('.glb')).map(f => path.join(Q, f))];
if (!comprimido(await io.read(L[0]))) await leve(L[0]);
for (const f of [L[1], L[2]]) if (!comprimido(await io.read(f))) await cenLeve(f);      // as versões Lc_* existem nos dois arquivos
for (const f of L) { const doc = await io.read(f); if (comprimido(doc)) { console.log(path.basename(f), 'já comprimido'); continue; } const a = kb(f); await grava(doc, f); console.log(path.basename(f), a, '->', kb(f)); }
