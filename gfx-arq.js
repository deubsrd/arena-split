/* Arena Split v16 — arquitetura (window.ARQ): paredes com vãos de verdade, fachadas, galpão, escadas, lajes e acabamentos.
   Carregar depois de gfx-core.js e antes de game.js.

   Regra de ouro: aqui só se desenha. A colisão (OBS, RAMPS, LADDERS) e o teste de tiro continuam nas caixas simples do game.js:
   cada caixa trocada vira "rayOnly" (invisível, mas ainda segura bala). Nenhum sorteio daqui usa o gerador do mapa.

   As peças se acumulam por TIPO de superfície do contrato GFX, com a cor em cada vértice: todas as tintas de reboco do mapa
   viram uma malha só (uma chamada de desenho), e a sujeira do rodapé e do topo entra na mesma cor. */
(function (G) {
'use strict';
const T = G.THREE, GFX = G.GFX, PI = Math.PI;
let E = null, low = false, BUF = {}, DT = 0;
const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], neg = a => [-a[0], -a[1], -a[2]];
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix = (a, b, k) => a + (b - a) * k, cl = (v, a, b) => v < a ? a : v > b ? b : v;
const h1 = (a, b = 0, c = 0) => { const s = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return s - Math.floor(s); };
function vn(x, y) { const i = Math.floor(x), j = Math.floor(y); let a = x - i, b = y - j; a *= a * (3 - 2 * a); b *= b * (3 - 2 * b); return mix(mix(h1(i, j), h1(i + 1, j), a), mix(h1(i, j + 1), h1(i + 1, j + 1), a), b); }

/* ---------- cores: hexadecimal -> multiplicador relativo à cor média da textura do tipo ---------- */
const LC = {}, _c = new T.Color(), lin = h => LC[h] || (LC[h] = _c.set(h).toArray());
const CC = {};
function C(t, hex) { if (hex == null) return [1, 1, 1]; const k = t + hex; if (CC[k]) return CC[k]; const D = GFX.TIPOS[t]; if (!D) return CC[k] = lin(hex); const l = lin(D.c), c = lin(hex); return CC[k] = [0, 1, 2].map(i => Math.min(2.6, c[i] / Math.max(.02, l[i]))); }
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
// tinta gasta: puxa a cor viva para o barro/poeira
const gasta = (hex, k = .46) => { const a = _c.set(hex).convertLinearToSRGB().toArray(), b = [.66, .61, .54]; return new T.Color().setRGB(...a.map((v, i) => mix(v, b[i], k) * .93)).convertSRGBToLinear().getHex(); };

/* ---------- materiais e acumuladores ---------- */
const MT = {};
function mat(t) {
  if (MT[t]) return MT[t];
  if (t === 'luz') return MT[t] = new T.MeshBasicMaterial({ vertexColors: true });
  if (t === 'feixe') return MT[t] = new T.MeshBasicMaterial({ vertexColors: true, map: E.pool(), blending: T.AdditiveBlending, transparent: true, depthWrite: false, opacity: .3 });
  if (t === 'decal') {
    const tx = new T.TextureLoader().load((G.AS_BASE || '') + 'assets/tex/decais_a' + (low ? '_m' : '') + '.webp'); tx.encoding = T.sRGBEncoding; tx.anisotropy = low ? 1 : 4;
    return MT[t] = GFX.lam({ map: tx, transparent: true, depthWrite: false, vertexColors: true, roughness: .85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }
  return MT[t] = GFX.mat(t, { vertexColors: true });
}
const B = t0 => { const t = DT && t0 !== 'decal' && t0 !== 'luz' && t0 !== 'feixe' ? t0 + '|d' : t0; return BUF[t] || (BUF[t] = { p: [], n: [], c: [], u: [], i: [], k: 0 }); };
// detalhe miúdo (caixilho, grade, veneziana, mobília): malhas separadas por quadra, sem sombra, desenhadas só perto da câmera
const miudo = f => function () { const o = DT; DT = 1; try { return f.apply(this, arguments); } finally { DT = o; } };
function vtx(b, p, n, c, u = 0, v = 0) { b.p.push(p[0], p[1], p[2]); b.n.push(n[0], n[1], n[2]); b.c.push(c[0], c[1], c[2]); b.u.push(u, v); return b.k++; }
function quad(t, c, a, b, d, e, n, uv) { // a,b,d,e em volta; a ordem é corrigida pela normal
  const f = B(t), w = dot(cross(sub(b, a), sub(d, a)), n) >= 0, C4 = Array.isArray(c[0]) ? c : [c, c, c, c], q = uv || [0, 0, 1, 0, 1, 1, 0, 1];
  const i = vtx(f, a, n, C4[0], q[0], q[1]); vtx(f, b, n, C4[1], q[2], q[3]); vtx(f, d, n, C4[2], q[4], q[5]); vtx(f, e, n, C4[3], q[6], q[7]);
  w ? f.i.push(i, i + 1, i + 2, i, i + 2, i + 3) : f.i.push(i, i + 2, i + 1, i, i + 3, i + 2);
}

/* ---------- caixa chanfrada (24 vértices, 44 triângulos): a quina pega luz como quina de verdade ---------- */
const HX = (() => { // vértice k do lado s do eixo a: tangentes nas pontas
  const V = []; for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const p of [-1, 1]) for (const q of [-1, 1]) { const v = [0, 0, 0], u = (a + 1) % 3, w = (a + 2) % 3; v[a] = s; v[u] = p; v[w] = q; V.push({ a, v }); }
  const at = (a, x, y, z) => V.findIndex(o => o.a === a && o.v[0] === x && o.v[1] === y && o.v[2] === z), Q = [], TR = [];
  const pos = i => { const o = V[i]; return o.v.map((x, k) => k === o.a ? x : x * .8); };
  const tri = (i, j, k, L) => { const p = pos(i), n = cross(sub(pos(j), p), sub(pos(k), p)), m = add(add(p, pos(j)), pos(k)); dot(n, m) >= 0 ? L.push(i, j, k) : L.push(i, k, j); };
  const qd = (a, b, c, d, L) => { tri(a, b, c, L); tri(a, c, d, L); };
  for (let f = 0; f < 6; f++) { const o = f * 4; qd(o, o + 1, o + 3, o + 2, Q); }
  for (let e = 0; e < 3; e++) { const a = (e + 1) % 3, b = (e + 2) % 3; for (const s of [-1, 1]) for (const t of [-1, 1]) { const g = (ax, k) => { const v = [0, 0, 0]; v[e] = k; v[a] = s; v[b] = t; return at(ax, ...v); }; qd(g(a, -1), g(a, 1), g(b, 1), g(b, -1), TR); } }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(at(0, x, y, z), at(1, x, y, z), at(2, x, y, z), TR);
  return { V, Q, TR };
})();
function hex(t, c, o, A, w, h, d, b = .012, k0 = 1) { // o centro · A = [eixo x, y, z] · w,h,d meias medidas não: medidas inteiras
  const f = B(t), s = [w / 2, h / 2, d / 2]; b = low || Math.min(w, h, d) < .05 ? 0 : Math.min(b, s[0] * .6, s[1] * .6, s[2] * .6); const j = 1 + (h1(o[0], o[1], o[2]) - .5) * .13, i0 = f.k;
  for (const { a, v } of HX.V) {
    const l = v.map((x, i) => x * (s[i] - (i === a ? 0 : b))), p = [0, 1, 2].map(i => o[i] + A[0][i] * l[0] + A[1][i] * l[1] + A[2][i] * l[2]);
    const g = j * k0 * (v[1] < 0 ? .9 : 1); vtx(f, p, A[a].map(x => x * v[a]), [c[0] * g, c[1] * g, c[2] * g]);
  }
  const [q1, q2] = dot(cross(A[0], A[1]), A[2]) < 0 ? [2, 1] : [1, 2];                      // referencial canhoto: inverte a ordem para a face não sumir
  for (const L of b > 0 ? [HX.Q, HX.TR] : [HX.Q]) for (let i = 0; i < L.length; i += 3) f.i.push(i0 + L[i], i0 + L[i + q1], i0 + L[i + q2]);
}
const AX = [X, Y, Z];
const cube = (t, c, x0, x1, y0, y1, z0, z1, b, k) => { if (x1 - x0 > 1e-3 && y1 - y0 > 1e-3 && z1 - z0 > 1e-3) hex(t, c, [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], AX, x1 - x0, y1 - y0, z1 - z0, b, k); };
// barra de a até b, com largura w e altura h
function bar(t, c, a, b, w, h, bev = .006, up = Y) { const D = sub(b, a), L = Math.hypot(...D), x = norm(D); let z = cross(x, up); if (Math.hypot(...z) < .01) z = cross(x, X); z = norm(z); hex(t, c, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [x, cross(z, x), z], L, h, w, bev); }
function tube(t, c, a, b, r, n = 8, r2 = r, cap) {
  if (low) n = Math.min(n, 5); const f = B(t), x = norm(sub(b, a)); let u = cross(x, Math.abs(x[1]) > .9 ? X : Y); u = norm(u); const w = cross(x, u), i0 = f.k;
  for (let i = 0; i <= n; i++) { const g = i / n * PI * 2, d = [0, 1, 2].map(k => u[k] * Math.cos(g) + w[k] * Math.sin(g)); vtx(f, add(a, d, r), d, c); vtx(f, add(b, d, r2), d, c); }
  for (let i = 0; i < n; i++) { const q = i0 + i * 2; f.i.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
  if (cap) for (const [p, d, R] of [[a, neg(x), r], [b, x, r2]]) { const q = vtx(f, p, d, c); for (let i = 0; i <= n; i++) { const g = i / n * PI * 2; vtx(f, [0, 1, 2].map(k => p[k] + (u[k] * Math.cos(g) + w[k] * Math.sin(g)) * R), d, c); } for (let i = 0; i < n; i++) d === x ? f.i.push(q, q + 1 + i, q + 2 + i) : f.i.push(q, q + 2 + i, q + 1 + i); }
}

/* ---------- face plana com furos, onda e sujeira ----------
   F = { O origem, U direção, V "para cima", N para fora } · holes [{a,b,c,d}] em u e v */
const cuts = (L, xs, step) => { const s = [0, L]; xs.forEach(x => { if (x > .004 && x < L - .004) s.push(x); }); s.sort((a, b) => a - b); const o = [s[0]]; for (let i = 1; i < s.length; i++) { const a = o[o.length - 1], b = s[i]; if (b - a < .004) continue; const n = step ? Math.max(1, Math.round((b - a) / step)) : 1; for (let k = 1; k <= n; k++) o.push(a + (b - a) * k / n); } return o; };
function face(t, c, F, L, H, holes = [], o = {}) {
  if (L < .01 || H < .01) return; const { O, U, N } = F, V = F.V || Y, f = B(t), wv = !low && o.wave, st = low ? 4 : o.step || 1.25, hv = [], hu = []; holes.forEach(h => { hu.push(h.a, h.b); hv.push(h.c, h.d); });
  const g = o.g === undefined ? 1 : o.g, rows = o.flat ? [] : low ? [.5] : [.2, .55, H - .7, H - .25]; if (o.band) hv.push(o.band);
  let us; if (wv) { const p = wv.p, k = [0, .2, .5, .7]; us = []; if (wv.sin) for (let x = 0; x < L; x += p / 6) us.push(x); else for (let x = 0; x < L; x += p) k.forEach(q => us.push(x + q * p)); us = cuts(L, us.concat(hu)); } else us = cuts(L, hu, o.flat ? 0 : st);
  const vs = cuts(H, hv.concat(rows.filter(r => r > .1 && r < H - .1)), o.flat || wv ? 0 : low ? 4 : 1.5);
  const disp = u => { if (!wv) return 0; if (wv.sin) return Math.cos(u / wv.p * PI * 2) * wv.a; const q = ((u / wv.p) % 1 + 1) % 1; return wv.a * (q < .2 ? q / .2 : q < .5 ? 1 : q < .7 ? 1 - (q - .5) / .2 : 0); };
  const cw = dot(cross(U, V), N) > 0, P = (u, v, d) => [0, 1, 2].map(i => O[i] + U[i] * u + V[i] * v + N[i] * d);
  const shade = (p, v, cc) => { if (o.g === 0) return cc; const s = p[0] * U[0] + p[2] * U[2], n = vn(s * .55 + 9, dot(p, V) * .5 + 3), m = vn(s * 1.7 + 40, 7), y = v + (o.v0 || 0), q = Math.exp(-y / .38) * .42 * (.45 + m) * g + Math.exp(-(H - v) / .45) * .2 * g * (.4 + m), k = .86 + .26 * n; return [cc[0] * k * (1 - q), cc[1] * k * (1 - q * 1.06), cc[2] * k * (1 - q * 1.16)]; };
  for (let i = 0; i + 1 < us.length; i++) {
    const u0 = us[i], u1 = us[i + 1], um = (u0 + u1) / 2, d0 = wv && !wv.sin ? disp(u0 + 1e-5) : disp(u0), d1 = wv && !wv.sin ? disp(u1 - 1e-5) : disp(u1); let n0 = N, n1 = N;
    if (wv) { if (wv.sin) { const k = u => Math.sin(u / wv.p * PI * 2) * wv.a * PI * 2 / wv.p; n0 = norm(add(N, U, k(u0))); n1 = norm(add(N, U, k(u1))); } else n0 = n1 = norm(add(N, U, -(d1 - d0) / (u1 - u0))); }
    let hm = null; const col = holes.filter(h => um > h.a && um < h.b);
    for (let j = 0; j + 1 < vs.length; j++) {
      const v0 = vs[j], v1 = vs[j + 1], vm = (v0 + v1) / 2; if (col.some(h => vm > h.c && vm < h.d)) continue;
      const cc = o.band && vm < o.band ? o.bandC : c, a = P(u0, v0, d0), b = P(u1, v0, d1), d = P(u1, v1, d1), e = P(u0, v1, d0);
      const k = vtx(f, a, n0, shade(a, v0, cc)); vtx(f, b, n1, shade(b, v0, cc)); vtx(f, d, n1, shade(d, v1, cc)); vtx(f, e, n0, shade(e, v1, cc));
      cw ? f.i.push(k, k + 1, k + 2, k, k + 2, k + 3) : f.i.push(k, k + 2, k + 1, k, k + 3, k + 2);
    }
  }
  if (o.rev) holes.forEach(h => reveal(t, mul(o.revC || c, .92), F, h, o.rev, H));
}
// espessura da parede dentro do vão
function reveal(t, c, F, h, dp, H) {
  const { O, U, N } = F, V = F.V || Y, P = (u, v, d) => [0, 1, 2].map(i => O[i] + U[i] * u + V[i] * v + N[i] * d);
  quad(t, c, P(h.a, h.c, 0), P(h.a, h.c, -dp), P(h.a, h.d, -dp), P(h.a, h.d, 0), U); quad(t, c, P(h.b, h.c, 0), P(h.b, h.c, -dp), P(h.b, h.d, -dp), P(h.b, h.d, 0), neg(U));
  if (h.c > .01) quad(t, c, P(h.a, h.c, 0), P(h.b, h.c, 0), P(h.b, h.c, -dp), P(h.a, h.c, -dp), V); if (h.d < H - .01) quad(t, mul(c, .8), P(h.a, h.d, 0), P(h.b, h.d, 0), P(h.b, h.d, -dp), P(h.a, h.d, -dp), neg(V));
}
// caixa nas coordenadas da face: u0..u1, v0..v1, n0..n1 (n > 0 = para fora)
function fb(t, c, F, u0, u1, v0, v1, n0, n1, b, k) { const { O, U, N } = F, V = F.V || Y, um = (u0 + u1) / 2, vm = (v0 + v1) / 2, nm = (n0 + n1) / 2; if (u1 - u0 < 1e-3 || v1 - v0 < 1e-3) return; hex(t, c, [0, 1, 2].map(i => O[i] + U[i] * um + V[i] * vm + N[i] * nm), [U, V, N], u1 - u0, v1 - v0, n1 - n0, b, k); }
const pt = (F, u, v, d = 0) => [0, 1, 2].map(i => F.O[i] + F.U[i] * u + (F.V || Y)[i] * v + F.N[i] * d);

/* ---------- decalques do atlas ---------- */
const DEC = { rach1: [0, 0, .25, .25, 1.2, 1.2], rach2: [.25, 0, .25, .25, 1.2, 1.2], oleo1: [.5, 0, .25, .25, 1.3, 1.3], oleo2: [.75, 0, .25, .25, 1.3, 1.3], pneu: [0, .5, .25, .5, .36, 1.44], desc: [.25, .5, .25, .25, 1, 1], esc: [.5, .5, .25, .25, 1.4, 1.4], queim: [.75, .5, .25, .25, 2.4, 2.4], pich1: [.25, .75, .5, .25, 2.4, 1.2], pich2: [.75, .75, .25, .25, 1, 1] };
function decal(k, p, U, V, N, s = 1, c = [1, 1, 1], sv = s) { if (low) return; const d = DEC[k], w = d[4] * s / 2, h = d[5] * sv / 2, e = .004, q = (a, b) => [0, 1, 2].map(i => p[i] + U[i] * a + V[i] * b + N[i] * .006); const x0 = d[0] + e, x1 = d[0] + d[2] - e, y0 = 1 - d[1] - e, y1 = 1 - d[1] - d[3] + e; quad('decal', c, q(-w, -h), q(w, -h), q(w, h), q(-w, h), N, [x0, y1, x1, y1, x1, y0, x0, y0]); }
const fdec = (k, F, u, v, s, c, sv) => decal(k, pt(F, u, v), dot(cross(F.U, F.V || Y), F.N) < 0 ? neg(F.U) : F.U, F.V || Y, F.N, s, c, sv);   // sem espelhar as letras
const piso = (k, x, z, s = 1, a = 0, y = 0, c, sv) => decal(k, [x, y + .004, z], [Math.cos(a), 0, Math.sin(a)], [Math.sin(a), 0, -Math.cos(a)], Y, s, c, sv);
// junta serrada no piso: tira fina escura (miolo da mancha de óleo do atlas)
function junta(x0, z0, x1, z1, y = 0, w = .014) { if (low) return; const a = x1 !== x0, u = .625, v = .875; quad('decal', [.35, .35, .35], [x0 - (a ? 0 : w), y + .008, z0 - (a ? w : 0)], [x1 + (a ? 0 : w), y + .008, z0 - (a ? w : 0)], [x1 + (a ? 0 : w), y + .008, z1 + (a ? w : 0)], [x0 - (a ? 0 : w), y + .008, z1 + (a ? w : 0)], Y, [u, v, u, v, u, v, u, v]); }

/* ---------- cores de acabamento ---------- */
const K = { conc: 0x98948b, concE: 0x7d7a72, pinus: 0xc9a877, pinusE: 0xa98a5e, aluminio: 0xa9abab, acoE: 0x33363a, acoM: 0x55595d, porta: 0x7d5636, pvc: 0xc9c5bb, amianto: 0x9b9a94, vidro: 0x2a3338, ferro: 0x6b4a36 };
const esq = ['madeira', K.porta, 'madeira', 0x5f6f62, 'metal_pintado', 0x8d918f, 'metal_pintado', 0x6d4636];
const acab = s => { const i = (s * 4 | 0) * 2; return [esq[i], C(esq[i], esq[i + 1])]; };

/* ---------- vãos ---------- */
function batente(F, h, th, t = 'madeira', c = C('madeira', 0x6a4c30), l = .05, sol = true) { // moldura da porta: três peças com a espessura da parede e guarnição
  const e = .022; for (const [a, b] of [[h.a - .055, h.a + l * .6], [h.b - l * .6, h.b + .055]]) fb(t, c, F, a, b, h.c, h.d + .055, -th - e, e, .006); fb(t, c, F, h.a, h.b, h.d - l * .5, h.d + .055, -th - e, e, .006);
  if (sol && h.c <= .01) fb('concreto', C('concreto', 0xb0aca2), F, h.a, h.b, 0, .018, -th - .03, .03, .006);
}
function vaoJanela(F, h, th, s, tj = 'metal_pintado', cj = C('metal_pintado', K.aluminio), molde) { // janela de verdade (atravessa a parede): só o contorno, sem tapar a mira
  const q = .032, m = th / 2; for (const [a, b] of [[h.a, h.a + q], [h.b - q, h.b]]) fb(tj, cj, F, a, b, h.c, h.d, -m - .035, -m + .035, .005); for (const [a, b] of [[h.c, h.c + q], [h.d - q, h.d]]) fb(tj, cj, F, h.a, h.b, a, b, -m - .035, -m + .035, .005);
  const pc = C('concreto', 0xb3aea4); fb('concreto', pc, F, h.a - .09, h.b + .09, h.c - .06, h.c + .004, -th * .5, .05, .01); fb('concreto', pc, F, h.a - .04, h.b + .04, h.c - .045, h.c + .004, -th - .03, -th * .5, .01);   // peitoril com pingadeira
  if (molde) { const w = .1, e = .02; fb('concreto', molde, F, h.a - w, h.a, h.c, h.d + w, 0, e, .006); fb('concreto', molde, F, h.b, h.b + w, h.c, h.d + w, 0, e, .006); fb('concreto', molde, F, h.a, h.b, h.d, h.d + w, 0, e, .006); }
  fdec('esc', F, (h.a + h.b) / 2, h.c - .5, (h.b - h.a) / 1.5, [.8, .75, .7], .62);
}
function folha(F, u0, u1, v0, v1, n, t, c, vz = true) { // folha de veneziana: quadro e réguas
  const e = .035; if (low) { fb(t, c, F, u0, u1, v0, v1, n, n + e); return; }
  fb(t, c, F, u0, u0 + .055, v0, v1, n, n + e, .005); fb(t, c, F, u1 - .055, u1, v0, v1, n, n + e, .005); fb(t, c, F, u0, u1, v0, v0 + .06, n, n + e, .005); fb(t, c, F, u0, u1, v1 - .06, v1, n, n + e, .005);
  if (!vz) { fb(t, mul(c, .9), F, u0 + .05, u1 - .05, v0 + .05, v1 - .05, n, n + .015, 0); return; }
  const k = Math.max(2, Math.round((v1 - v0 - .12) / .085)), dv = (v1 - v0 - .12) / k; for (let i = 0; i < k; i++) { const y = v0 + .06 + i * dv, a = pt(F, u0 + .05, y, n + .028), b = pt(F, u1 - .05, y, n + .028), d = pt(F, u1 - .05, y + dv, n + .004), g = pt(F, u0 + .05, y + dv, n + .004); quad(t, [mul(c, 1.02), mul(c, 1.02), mul(c, .5), mul(c, .5)], a, b, d, g, norm(add(F.N, F.V || Y, .3))); }
}
function janelaCega(F, h, s, o = {}) { // janela de fachada maciça: recuo, vidro escuro, caixilho, peitoril, às vezes veneziana ou grade
  const r = o.rec || .16, w = h.b - h.a, t = h.d - h.c, [tj, cj] = acab(h1(s, 3)), um = (h.a + h.b) / 2, pc = C('concreto', 0xb0aba0), kd = h1(s, 7), G2 = { O: pt(F, h.a, h.c, -r + .012), U: F.U, N: F.N };
  const cz = h1(s, 12) < .45 ? [.75, .72, .66] : [1, 1, 1];
  face('vidro', mul(C('vidro', K.vidro), .55 + h1(s, 5) * .5), G2, w, t, [], { flat: true, g: 0 });
  if (!low && h1(s, 12) < .45) grade(() => { const n = Math.max(2, Math.round(w / .13)); for (let i = 0; i < n; i++) { const a = h.a + w * i / n * (h1(s, 13) < .5 ? .45 : 1); quad('tecido', mul(C('tecido', [0x8d8576, 0x6f7a80, 0x8a6a5c, 0x9a978d][h1(s, 14) * 4 | 0]), .35 + .15 * (i % 2)), pt(F, a, h.c + .05, -r + .018), pt(F, a + w / n * .45, h.c + .05, -r + .018), pt(F, a + w / n * .45, h.d, -r + .018), pt(F, a, h.d, -r + .018), F.N); } });
  grade(() => { const q = .05, z0 = -r, z1 = -r + .06; fb(tj, cj, F, h.a, h.a + q, h.c, h.d, z0, z1, .005); fb(tj, cj, F, h.b - q, h.b, h.c, h.d, z0, z1, .005); fb(tj, cj, F, h.a, h.b, h.c, h.c + q, z0, z1, .005); fb(tj, cj, F, h.a, h.b, h.d - q, h.d, z0, z1, .005);
  if (w > .7) fb(tj, cj, F, um - .025, um + .025, h.c, h.d, z0, z1 + .01, .005); if (!low && t > 1.1) fb(tj, cj, F, h.a, h.b, h.c + t * .68, h.c + t * .68 + .035, z0, z1, .004); });
  fb('concreto', pc, F, h.a - .09, h.b + .09, h.c - .07, h.c, -r, .05, .012); if (o.verga !== 0) fb('concreto', mul(pc, .92), F, h.a - .12, h.b + .12, h.d, h.d + .14, -.05, .025, .01);
  if (kd < .3 && w < 1.7) { const lw = w / 2; folha(F, h.a - lw - .02, h.a - .02, h.c, h.d, .006, tj, cj); folha(F, h.b + .02, h.b + lw + .02, h.c, h.d, .006, tj, cj); }
  else if (kd < .48) { folha(F, h.a + .04, um, h.c + .04, h.d - .04, -r + .05, tj, mul(cj, .92)); if (h1(s, 8) < .6) folha(F, um, h.b - .04, h.c + .04, h.d - .04, -r + .05, tj, mul(cj, .92)); }
  else if (kd < .72 && !low) grade(() => { const n = Math.round(w / .13), cg = C('metal_pintado', 0x4a4844); for (let i = 1; i < n; i++) { const u = h.a + w * i / n; tube('metal_pintado', cg, pt(F, u, h.c, -.03), pt(F, u, h.d, -.03), .008, 4); } for (const v of [h.c + t * .25, h.c + t * .75]) fb('metal_pintado', cg, F, h.a, h.b, v, v + .025, -.036, -.026, 0); });
  fdec('esc', F, um, h.c - .55, w / 1.45, [.75, .7, .65], .7);
}
function portaCega(F, h, s, r = .14) { // porta fechada em fachada maciça
  const [t, c0] = acab(h1(s, 21)), c = mul(c0, .9), w = h.b - h.a, H = h.d - h.c, z = -r + .01; fb(t, c, F, h.a, h.b, h.c, h.d, z - .02, z + .02, .004);
  if (!low) grade(() => { const n = w > 1.5 ? 2 : 1; for (let i = 0; i < n; i++) { const a = h.a + w * i / n + .09, b = h.a + w * (i + 1) / n - .09; for (const [y0, y1] of [[.14, .42], [.48, .94]]) { fb(t, mul(c, .8), F, a, b, h.c + H * y0, h.c + H * y1, z + .02, z + .028, 0); fb(t, c, F, a + .05, b - .05, h.c + H * y0 + .05, h.c + H * y1 - .05, z + .02, z + .04, .008); } } fb('aco', [1, 1, 1], F, h.b - .11, h.b - .05, h.c + 1, h.c + 1.12, z + .02, z + .06, .006); });
  batente({ O: F.O, U: F.U, N: F.N }, h, r - .02, t, mul(c, .75), .06);
}
function enrolar(F, h, c, r = .13, cx = true) { // porta de enrolar: lâminas, guias, caixa do eixo e soleira
  const w = h.b - h.a, H = h.d - h.c; fb('metal_pintado', low ? c : mul(c, .9), F, h.a, h.b, h.c, h.d, -r - .02, -r + .003, 0); grade(() => { if (!low) face('metal_pintado', c, { O: pt(F, h.a, h.c, -r + .02), U: Y, V: F.U, N: F.N }, H, w, [], { wave: { p: .11, a: .014, sin: true }, flat: true, g: .3 }); });
  for (const [a, b] of [[h.a - .02, h.a + .07], [h.b - .07, h.b + .02]]) fb('metal_pintado', C('metal_pintado', K.acoM), F, a, b, h.c, h.d, -r, .02, .006); fb('metal_pintado', mul(c, .7), F, h.a + .07, h.b - .07, h.c, h.c + .1, -r + .01, -r + .05, .006);
  if (cx) fb('metal_pintado', mul(c, .9), F, h.a - .06, h.b + .06, h.d - .02, h.d + .3, -.02, h.d > 2.35 ? .16 : .05, .03);
}
function toldo(F, u0, u1, v, dp, cor, s) { // aba de telha ondulada sobre mão francesa, acima da cabeça
  const w = u1 - u0, dir = norm(add(F.N, Y, -.3)), n = norm(add(Y, F.N, .3)), len = dp * 1.05, O = pt(F, u0, v, 0);
  const t = cor === 'telha' ? 'telha' : cor === 'chapa' ? 'chapa' : 'concreto', c = C(t, cor === 'telha' ? 0x8e5f4a : cor === 'chapa' ? 0x9a9c98 : K.amianto), wv = { wave: { p: t === 'telha' ? .2 : .177, a: t === 'telha' ? .035 : .024, sin: true }, flat: true, g: .3 };
  face(t, c, { O, U: F.U, V: dir, N: n }, w, len, [], wv); face(t, mul(c, .6), { O: add(O, n, -.012), U: F.U, V: dir, N: neg(n) }, w, len, [], wv);
  if (low) return; grade(() => { const cb = C('madeira', K.pinusE), k = Math.max(2, Math.round(w / 1.6) + 1); for (let i = 0; i < k; i++) { const u = u0 + .08 + (w - .16) * i / (k - 1), a = pt(F, u, v - .06, .01), b = add(add(a, dir, len * .94), Y, 0); bar('madeira', cb, a, b, .05, .07); bar('madeira', cb, pt(F, u, v - .42, .02), add(a, dir, len * .7), .04, .05); } bar('madeira', cb, add(pt(F, u0, v - .03, 0), dir, len * .85), add(pt(F, u1, v - .03, 0), dir, len * .85), .05, .05); });
}
function balcao(F, u0, u1, v, dp, s) { const c = C('concreto', K.conc), cg = C('metal_pintado', 0x3a3a3a); fb('concreto', c, F, u0, u1, v - .14, v, -.02, dp, .015); if (low) return; grade(() => { const n = Math.round((u1 - u0) / .14); for (const [a, b] of [[u0 + .03, u1 - .03]]) { fb('metal_pintado', cg, F, a, b, v + .92, v + .96, dp - .06, dp - .02, .006); fb('metal_pintado', cg, F, a, b, v + .06, v + .09, dp - .05, dp - .03, 0); for (let i = 0; i <= n; i++) { const u = a + (b - a) * i / n; tube('metal_pintado', cg, pt(F, u, v, dp - .04), pt(F, u, v + .93, dp - .04), .009, 4); } } for (const u of [u0 + .03, u1 - .03]) { fb('metal_pintado', cg, F, u - .02, u + .02, v + .92, v + .96, 0, dp - .04, .006); for (let k = 1; k < 4; k++) tube('metal_pintado', cg, pt(F, u, v, dp * k / 4), pt(F, u, v + .93, dp * k / 4), .009, 4); } }); }
function cano(F, u, v0, v1, r = .027, c = C('metal_pintado', K.pvc)) { r = Math.min(r, .027); tube('metal_pintado', c, pt(F, u, v0, r + .004), pt(F, u, v1, r + .004), r, 6); if (low) return; for (let v = v0 + .6; v < v1; v += 1.9) fb('metal_pintado', mul(c, .8), F, u - r - .015, u + r + .015, v, v + .035, 0, .06, .004); }   // no máximo 6 cm para fora da parede
function luzParede(F, u, v) { fb('metal_pintado', C('metal_pintado', K.acoE), F, u - .07, u + .07, v, v + .2, 0, .09, .015); }
const RYN = N => N[2] < -.5 ? 0 : N[2] > .5 ? PI : N[0] > .5 ? -PI / 2 : PI / 2;
const arCond = (F, u, v) => { const p = pt(F, u, v, .17); E.mdl('p_ac', p[0], p[1], p[2], RYN(F.N)); };

folha = miudo(folha); vaoJanela = miudo(vaoJanela); batente = miudo(batente); luzParede = miudo(luzParede); const grade = miudo(f => f());

/* ---------- fachada inteira de um volume maciço ---------- */
function fachada(F, L, H, o) { // o: tipo, cor, s (semente), terreo ('loja' | 'cego' | 'mix'), v0 (altura do piso), rica
  const t = o.t || 'reboco', c = C(t, o.c), s = o.s, H0 = o.h0 || 3.15, HF = 2.9, n = Math.max(1, Math.round(L / 3.5)), bw = L / n, holes = [], J = [], base = o.v0 || 0, dc = C('concreto', K.conc);
  for (let i = 0; i < n; i++) {
    const um = bw * (i + .5), r = h1(s, i, 1), ok = (a, b) => !(o.livre || []).some(q => b > q[0] && a < q[1]);
    if (o.terreo !== 'cego' && bw > 2.2 && H > 2.7) {
      if (r < .42 && bw > 3) { const w = Math.min(2.7, bw - .7), h = { a: um - w / 2, b: um + w / 2, c: 0, d: 2.55 }; if (ok(h.a, h.b)) { holes.push(h); J.push(() => enrolar(F, h, C('metal_pintado', [0x7e8583, 0x5b6f7c, 0x8a5a48, 0x6e7a62][h1(s, i, 2) * 4 | 0]))); if (h1(s, i, 9) < .25) J.push(() => fdec('pich1', F, um, 1.2, Math.min(1, w / 2.6))); if (H > 3.4 && h1(s, i, 3) < .55) J.push(() => toldo(F, h.a - .3, h.b + .3, 3.15, .75, h1(s, i, 4) < .5 ? 'chapa' : 'telha')); } }
      else if (r < .66) { const h = { a: um - .5, b: um + .5, c: 0, d: 2.2 }; if (ok(h.a, h.b)) { holes.push(h); J.push(() => portaCega(F, h, s + i)); if (h1(s, i, 6) < .5 && bw > 2.9) { const g = { a: um + .85, b: um + 1.5, c: 1.1, d: 2.05 }; holes.push(g); J.push(() => janelaCega(F, g, s + i + .5)); } J.push(() => luzParede(F, um - .85, 2.3)); } }
      else if (r < .92) { const h = { a: um - .65, b: um + .65, c: 1.05, d: 2.2 }; if (ok(h.a, h.b)) { holes.push(h); J.push(() => janelaCega(F, h, s + i * 1.3)); } }
    }
    for (let y = o.terreo === 'cego' ? Math.max(0, o.c0 || 0) : H0, k = 0; y + 2.3 < H; y += HF, k++) {
      const q = h1(s, i, k + 20); if (q > .93) continue; const w = q < .25 ? 1 : 1.35, bal = o.rica && q < .2 && y + base > 2.9 && !low, h = { a: um - w / 2, b: um + w / 2, c: y + (bal ? .02 : .85), d: y + 2.1 }; if (h.a < .35 || h.b > L - .35) continue;
      holes.push(h); J.push(() => janelaCega(F, h, s * 3 + i * 7 + k)); if (bal) J.push(() => balcao(F, h.a - .4, h.b + .4, y, .6)); else if (q > .7 && !low && y + base > 2 && bw > 2.9) J.push(() => arCond(F, um + bw / 2 - .45, y + 1));
    }
  }
  const barra = t === 'reboco' && h1(s, 40) < .6 && base < .1;
  face(t, c, F, L, H, holes, { step: 1.8, rev: .17, band: barra ? .95 : 0, bandC: mul(c, .58), v0: base }); J.forEach(f => f());
  if (o.nu) return;
  if (t === 'reboco') { for (const u of [0, L - .3]) fb(t, mul(c, .9), F, u, u + .3, 0, H, -.02, .035, .012); for (let y = H0 - .12; y < H - .5; y += HF) fb('concreto', mul(dc, 1.08), F, 0, L, y, y + .13, -.02, y + base > 2.2 ? .07 : .04, .015); fb('concreto', dc, F, 0, L, 0, .28, -.02, .03, .012); }
  else { const k = Math.max(1, Math.round(L / 3.5)); for (let i = 0; i <= k; i++) { const u = cl(L * i / k, .14, L - .14); if (!holes.some(h => u + .16 > h.a && u - .16 < h.b)) fb('concreto', dc, F, u - .14, u + .14, 0, H, -.03, .028, .008); } for (let y = H0 - .2; y < H; y += HF) fb('concreto', dc, F, 0, L, y, y + .22, -.03, .035, .008); }
  if (!low) { const lado = h1(s, 41) < .5 ? .42 : L - .42; if (!holes.some(h => Math.abs(lado - (h.a + h.b) / 2) < (h.b - h.a) / 2 + .12)) cano(F, lado, .05, H - .1); for (let i = 0; i < L / 4; i++) { const u = h1(s, i, 50) * (L - 1.4) + .7, v = .6 + h1(s, i, 51) * Math.min(1.8, H - 1.4); if (holes.some(h => u + .6 > h.a && u - .6 < h.b && v + .6 > h.c && v - .6 < h.d)) continue; fdec(t === 'reboco' ? ['desc', 'rach1', 'rach2', 'desc'][i % 4] : 'rach2', F, u, v, .8 + h1(s, i, 52) * .7); } for (let i = 0; i < L / 3; i++) fdec('esc', F, (i + .5) * 3 + h1(s, i, 53), H - .7, 1.5, [.7, .66, .6], 1); }
}
// os quatro lados de uma caixa, olhando para fora
const lados = (x0, x1, z0, z1, y) => [[{ O: [x0, y, z0], U: X, N: neg(Z) }, x1 - x0, 'z-'], [{ O: [x0, y, z1], U: X, N: Z }, x1 - x0, 'z+'], [{ O: [x0, y, z0], U: Z, N: neg(X) }, z1 - z0, 'x-'], [{ O: [x1, y, z0], U: Z, N: X }, z1 - z0, 'x+']];
const dims = m => { const p = m.position, s = m.scale; return { x0: p.x - s.x / 2, x1: p.x + s.x / 2, y0: p.y - s.y / 2, y1: p.y + s.y / 2, z0: p.z - s.z / 2, z1: p.z + s.z / 2, w: s.x, h: s.y, d: s.z }; };
function esconde(m) { if (m && m.userData && m.isMesh) { E.MAPG.remove(m); m.userData.arq = 1; if (m.userData.noRay) m.userData.fora = 1; else m.userData.rayOnly = true; } return m; }   // sai do desenho; continua segurando tiro se já segurava
const tampo = (t, c, b, o) => face(t, c, { O: [b.x0, b.y1, b.z0], U: X, V: Z, N: Y }, b.w, b.d, [], Object.assign({ g: 0, step: 2 }, o));

/* prédio maciço (cidadela): fachadas dos quatro lados e cobertura */
function predio(m, cor, o = {}) { const b = dims(m); esconde(m); lados(b.x0, b.x1, b.z0, b.z1, b.y0).forEach(([F, L, k], i) => { if (o.so && !o.so.includes(k)) return; fachada(F, L, b.h, Object.assign({ c: cor, s: b.x0 * 1.7 + b.z0 * .9 + i * 5.3, rica: true, v0: b.y0 > .1 ? b.y0 : 0 }, o)); }); if (!o.semTopo) tampo('concreto', C('concreto', K.conc), b); }
/* casario: uma parede comprida vira uma fileira de prédios diferentes, vistos só do lado de dentro do mapa */
function casario(m, face0, cores, o = {}) {
  const b = dims(m), [F, L] = lados(b.x0, b.x1, b.z0, b.z1, b.y0).find(l => l[2] === face0); esconde(m); let u = 0, i = 0;
  while (u < L - .1) { let w = 7 + h1(u, b.x0 + b.z0, 3) * 6; if (L - u - w < 5) w = L - u; const s = u * 1.31 + b.x0 + b.z0 * 2.1, G2 = { O: pt(F, u, 0), U: F.U, N: F.N }, cr = cores[h1(s, 60) * cores.length | 0]; fachada(G2, w, b.h, Object.assign({ t: cr === 'tijolo' ? 'tijolo' : 'reboco', c: cr === 'tijolo' ? null : cr, s }, o)); const al = h1(s, 61) * 1.4; if (!low) { fb('concreto', C('concreto', K.conc), F, u, u + w, b.h, b.h + .12, -.9, .1, .02); fb(cr === 'tijolo' ? 'tijolo' : 'reboco', C(cr === 'tijolo' ? 'tijolo' : 'reboco', cr === 'tijolo' ? null : cr), F, u + .1, u + w - .1, b.h + .12, b.h + .3 + al, -.6, -.3, .02); if (h1(s, 62) < .6) caixaDagua(pt(F, u + w * .6, b.h + .1, -.8), .6, 1); } u += w; i++; }
}
/* muro: pilaretes, chapim, base suja */
function muro(m, o = {}) {
  const b = dims(m), t = o.t || 'bloco', c = C(t, o.c), dc = C('concreto', K.conc), ax = b.w >= b.d, L = ax ? b.w : b.d, th = ax ? b.d : b.w; esconde(m);
  const grande = b.h > 3 && th > .8; lados(b.x0, b.x1, b.z0, b.z1, b.y0).forEach(([F, l]) => { if (o.so && !o.so.includes(F === undefined)) return; face(t, c, F, l, b.h, [], { v0: 0, band: o.faixa && b.h > 1.6 ? 1.15 : 0, bandC: o.faixa && C(t, o.faixa) }); if (!low && l > 3) for (let i = 0; i < l / 7; i++) { const s = b.x0 + b.z0 + i * 3.7 + F.N[0] * 9 + F.N[2] * 4, u = h1(s, 1) * (l - 2.6) + 1.3; fdec(['rach1', 'desc', 'rach2', 'rach1', 'queim', 'desc', 'pich1', 'pich2'][h1(s, 2) * 8 | 0], F, u, Math.min(b.h - .7, .8 + h1(s, 3) * 1.2), .9 + h1(s, 4) * .5); fdec('esc', F, h1(s, 5) * (l - 2) + 1, b.h - .75, 1.4, [.7, .66, .6], 1); } });
  const F = ax ? { O: [b.x0, b.y0, (b.z0 + b.z1) / 2], U: X, N: Z } : { O: [(b.x0 + b.x1) / 2, b.y0, b.z0], U: Z, N: X }, n = Math.max(1, Math.round(L / 3.8)), e = .055;
  if (b.h > .8) for (let i = 0; i <= n; i++) { const u = cl(L * i / n, .16 - e, L - .16 + e); fb('concreto', mul(dc, 1.22), F, u - .16, u + .16, 0, b.h, -th / 2 - e, th / 2 + e, .015); }
  fb('concreto', mul(dc, 1.05), F, -.04, L + .04, b.h - .1, b.h + .015, -th / 2 - .05, th / 2 + .05, .02); if (b.h > 1.6) fb('concreto', mul(dc, .85), F, -.02, L + .02, 0, .24, -th / 2 - .02, th / 2 + .02, .015);
  if (grande) fb('concreto', dc, F, 0, L, b.h * .5, b.h * .5 + .22, -th / 2 - .045, th / 2 + .045, .015, 1.2);
  if (grande && !low) grade(() => { const cf = C('metal_pintado', 0x6a6c6a); for (const [o2, y] of [[0, .25], [0, .45], [0, .65]]) for (let u = 0; u < L; u += 8) bar('metal_pintado', cf, pt(F, u, b.h + y, o2), pt(F, Math.min(L, u + 8), b.h + y, o2), .012, .012, 0); for (let u = .2; u < L; u += 4) fb('metal_pintado', cf, F, u - .02, u + .02, b.h, b.h + .7, -.02, .02, 0); });
}
function caixaDagua(p, r, h, c = 0x3d6f9e) { // caixa d'água de plástico com frisos e tampa
  const k = C('polimero', c), n = low ? 7 : 12, R = [[0, .86], [.08, .9], [.3, .95], [.32, .98], [.36, .98], [.38, .96], [.62, .99], [.64, 1.02], [.68, 1.02], [.7, 1], [.86, 1.02], [.88, 1.08], [.92, 1.08], [.94, .9], [1, .3], [1.01, 0]].filter((_, i) => !low || i % 3 === 0 || i > 13);
  for (let i = 0; i + 1 < R.length; i++) tube('polimero', mul(k, i % 2 ? 1 : .95), add(p, Y, R[i][0] * h), add(p, Y, R[i + 1][0] * h), R[i][1] * r, n, R[i + 1][1] * r);
  if (!low) tube('metal_pintado', C('metal_pintado', K.pvc), add(p, [r * .97, .12, 0]), add(p, [r + .2, .12, 0]), .025, 6);
}
function vergalhao(x, y, z, h) { if (low) { cube('ferrugem', [1, 1, 1], x - .03, x + .03, y, y + h, z - .03, z + .03); return; } cube('concreto', C('concreto', K.concE), x - .11, x + .11, y, y + .12, z - .11, z + .11, .02); for (const [a, b] of [[-.06, -.06], [.06, -.06], [-.06, .06], [.06, .06]]) { const j = h1(x + a, z + b), t = add([x + a, y, z + b], [(j - .5) * .16, h * (.75 + j * .4), (h1(z + b, x) - .5) * .16]); tube('ferrugem', C('ferrugem', 0x7a4f38), [x + a, y, z + b], t, .008, 5); } }

/* ---------- paredes (wallLine) ---------- */
function gapsOf(gaps, len, h) { return gaps.map(g => ({ a: Math.max(0, g.c - g.w / 2), b: Math.min(len, g.c + g.w / 2), c: Math.max(0, g.y0), d: Math.min(h, g.y1), g })).filter(g => g.b - g.a > .04 && g.d > g.c); }
function tabuas(F, L, H, th, c, holes, vert, s = 0) { // tábuas soltas, cada uma com cor e folga próprias, sempre dentro da espessura
  if (low) { face('madeira', c, F, L, H, holes, { rev: th }); face('madeira', c, { O: pt(F, 0, 0, -th), U: F.U, N: neg(F.N) }, L, H, holes); return; }
  const A = vert ? L : H, W = vert ? H : L, n = Math.max(1, Math.round(A / .17)), dw = A / n, cs = cuts(A, holes.flatMap(h => vert ? [h.a, h.b] : [h.c, h.d]).concat(Array.from({ length: n }, (_, i) => i * dw))); 
  for (let i = 0; i + 1 < cs.length; i++) { const a = cs[i], b = cs[i + 1], m = (a + b) / 2, hs = holes.filter(h => vert ? m > h.a && m < h.b : m > h.c && m < h.d).map(h => vert ? [h.c, h.d] : [h.a, h.b]).sort((p, q) => p[0] - q[0]); let y = 0; const j = h1(a, s, F.O[0] + F.O[2]), k = .72 + j * .5, e = j * .012; for (const [p, q] of hs.concat([[W, W]])) { if (p - y > .02) vert ? fb('madeira', mul(c, k), F, a + .003, b - .003, y, p, -th + e, -e, .005) : fb('madeira', mul(c, k), F, y, p, a + .003, b - .003, -th + e, -e, .005); y = q; } }
}
function osb(F, L, H, holes, th, o = {}) { // drywall de obra: placas de OSB de um lado, montantes de pinus à vista do outro
  const n = Math.max(1, Math.round(L / 1.22)), p = L / n, cp = C('madeira', K.pinus), st = o.st || .044;
  for (let i = 0; i < n; i++) { const a = i * p + .003, b = (i + 1) * p - .003, k = .86 + h1(i, F.O[0], F.O[2]) * .28, hs = holes.filter(h => h.b > a && h.a < b).map(h => ({ a: Math.max(0, h.a - a), b: Math.min(b - a, h.b - a), c: h.c, d: h.d })); face('osb', mul([1, 1, 1], k), { O: pt(F, a, 0, 0), U: F.U, N: F.N }, b - a, H, hs, { rev: .014, g: .5 }); if (!o.semVerso) face('osb', mul([1, 1, 1], k * .8), { O: pt(F, a, 0, -.014), U: F.U, N: neg(F.N) }, b - a, H, hs, { g: .5 }); }
  if (o.semVerso) return;
  const z0 = -th, z1 = -.014, dentro = (u, w = st) => holes.find(h => u + w > h.a && u < h.b), m = Math.max(1, Math.round(L / .61));
  for (let i = 0; i <= m; i++) { const u = cl(L * i / m - st / 2, 0, L - st), h = dentro(u); if (!h) fb('madeira', mul(cp, .85 + h1(i, L) * .3), F, u, u + st, 0, H, z0, z1, .004); else { if (h.c > .1) fb('madeira', cp, F, u, u + st, 0, h.c, z0, z1, .004); if (h.d < H - .1) fb('madeira', cp, F, u, u + st, h.d, H, z0, z1, .004); } }
  for (const h of holes) { fb('madeira', cp, F, h.a - st, h.a, h.c, h.d, z0, .004, .004); fb('madeira', cp, F, h.b, h.b + st, h.c, h.d, z0, .004, .004); if (h.d < H - .05) fb('madeira', cp, F, h.a - st, h.b + st, h.d, h.d + .09, z0, .004, .004); if (h.c > .05) fb('madeira', cp, F, h.a - st, h.b + st, h.c - st, h.c, z0, .004, .004); }
  for (const [a, b] of [[0, st], [H - st, H]]) { let u = 0; for (const h of holes.filter(h => h.c < b && h.d > a).sort((p, q) => p.a - q.a).concat([{ a: L, b: L }])) { fb('madeira', cp, F, u, h.a, a, b, z0, z1, .004); u = h.b; } }
}
function parede(x0, z0, x1, z1, h, mat0, gaps, y0, th, v = {}) { // devolve true se cuidou da parte visível
  if (!E) return false; if (v.nada) return true; let t = mat0.tg && mat0.tg.t; if (!t) return false;
  const hz = Math.abs(z1 - z0) < 1e-6, L = hz ? x1 - x0 : z1 - z0, sg = v.out || 1, N = hz ? [0, 0, sg] : [sg, 0, 0], F = { O: hz ? [x0, y0, z0 + sg * th / 2] : [x0 + sg * th / 2, y0, z0], U: hz ? X : Z, N }, I = { O: pt(F, 0, 0, -th), U: F.U, N: neg(N) };
  const hs = gapsOf(gaps, L, h), hex0 = v.cor || (mat0._tint ? mat0._col.getHex() : null), s = x0 * 1.3 + z0 * 2.7 + y0, dc = C('concreto', K.conc), baixo = h < 1.35;
  if (v.osb) { osb(F, L, h, hs, th, v); return true; }
  if (t === 'metal_pintado' && baixo) t = 'madeira';
  if (t === 'madeira') { const c = C('madeira', v.c || hex0 || 0x8a6a46); tabuas(F, L, h, th, c, hs, !baixo); if (!low) { hs.forEach(q => batente(F, q, th, 'madeira', mul(c, .7), .05, false)); if (baixo) fb('madeira', mul(c, .8), F, -.02, L + .02, h - .05, h + .012, -th - .02, .02, .01); else for (const y of [.35, h - .4]) { let u = 0; for (const q of hs.filter(q => q.c < y + .1 && q.d > y).sort((a, b) => a.a - b.a).concat([{ a: L, b: L }])) { fb('madeira', mul(c, .75), F, u, q.a, y, y + .1, -th - .03, -th, .006); u = q.b; } } } return true; }
  const c = C(t, hex0 == null ? null : t === 'reboco' && !v.cor ? gasta(hex0) : hex0), ci = v.int ? C(t, v.int) : c, bd = t === 'reboco' && !baixo && y0 < 7 && v.band !== 0 && h1(s, 2) < .55 ? .9 : 0;
  face(t, c, F, L, h, hs, { rev: th, band: bd, bandC: mul(c, .6), g: baixo ? .6 : 1 }); face(t, ci, I, L, h, hs, { g: .7 });
  if (th > .16) { const pe = [[0, neg(F.U)], [L, F.U]]; for (const [u, n] of pe) quad(t, mul(c, .9), pt(F, u, 0, 0), pt(F, u, 0, -th), pt(F, u, h, -th), pt(F, u, h, 0), n); }
  quad(t, mul(c, .85), pt(F, 0, h, 0), pt(F, L, h, 0), pt(F, L, h, -th), pt(F, 0, h, -th), Y);
  if (baixo) { let u = 0; for (const q of hs.filter(q => q.d > h - .1).sort((a, b) => a.a - b.a).concat([{ a: L, b: L }])) { fb('concreto', dc, F, u - .02, q.a + .02, h - .07, h + .012, -th - .03, .03, .014); u = q.b; } return true; }
  const livre = u => !hs.some(q => u + .2 > q.a && u - .2 < q.b);
  if (t === 'tijolo') { // estrutura de concreto aparente, como obra de laje
    const n = Math.max(1, Math.round(L / 3)); for (let i = 0; i <= n; i++) { const u = cl(L * i / n, .13, L - .13); if (livre(u)) fb('concreto', dc, F, u - .13, u + .13, 0, h, -th - .02, .02, .008); }
    fb('concreto', mul(dc, .95), F, 0, L, h - .2, h, -th - .025, .025, .008); hs.forEach(q => { if (q.d < h - .25) fb('concreto', mul(dc, 1.05), F, q.a - .2, q.b + .2, q.d, q.d + .15, -th - .015, .015, .008); });
  } else if (!v.semBase) { let u = 0; for (const q of hs.filter(q => q.c < .1).sort((a, b) => a.a - b.a).concat([{ a: L, b: L }])) { if (q.a - u > .05) { fb('concreto', mul(dc, .85), F, u, q.a, 0, .22, -.02, .022, .012); fb('madeira', C('madeira', 0x5f4630), F, u, q.a, 0, .09, -th - .014, -th, .004); } u = q.b; } }
  hs.forEach((q, i) => {
    const w = q.b - q.a; if (w < .6) return;
    if (q.c <= .01) { if (w > 2.6) { const k = C('metal_pintado', K.acoM); batente(F, q, th, 'metal_pintado', k, .1, false); } else if (q.d < h) { const [a, b] = acab(h1(s, i, 4)); batente(F, q, th, a, mul(b, .75)); if (v.out && !low && v.toldo !== 0 && h1(s, i, 5) < .6 && h > 2.55) toldo(F, q.a - .3, q.b + .3, Math.min(h + .02, 2.75), .7, ['chapa', 'telha', 'am'][h1(s, i, 6) * 3 | 0]); } }
    else { const [a, b] = acab(h1(s, i, 7)); vaoJanela(F, q, th, s + i, a, b, t === 'reboco' ? mul(dc, 1.15) : null); if (v.out && !low && w < 1.7 && h1(s, i, 8) < .65) { const f = w / 2, y = q.c, z = q.d, ok = (p, r) => p > .02 && r < L - .02 && !hs.some(o => o !== q && r > o.a && p < o.b); if (ok(q.a - f - .1, q.a)) folha(F, q.a - f - .1, q.a - .1, y, z, .02, a, b); if (ok(q.b, q.b + f + .1)) folha(F, q.b + .1, q.b + f + .1, y, z, .02, a, b); } }
  });
  if (!low) for (let i = 0; i < L / 2.6; i++) for (const [f, k] of [[F, 1], [I, .5]]) { const q = h1(s, i, 20 + k); if (q > (k === 1 ? .75 : .4)) continue; const u = h1(s, i, 21 + k) * (L - 1.2) + .6, y = .5 + h1(s, i, 22 + k) * Math.max(.1, h - 1.3); if (hs.some(o => u + .55 > o.a && u - .55 < o.b && y + .55 > o.c && y - .55 < o.d)) continue; fdec(t === 'reboco' ? (q < .4 ? 'desc' : 'rach1') : 'rach2', f, u, y, .7 + h1(s, i, 23) * .6); }
  return true;
}

/* ---------- casa: cunhais, laje, forro com vigotas, luz, quadro de força ---------- */
function laje(m, o = {}) { const b = dims(m), c = C('concreto', o.c || K.conc); esconde(m); cube('concreto', c, b.x0, b.x1, b.y0, b.y1, b.z0, b.z1, .03); if (low || b.h > .5) return; if (o.ping !== 0) for (const [F, L] of lados(b.x0, b.x1, b.z0, b.z1, b.y0)) for (let u = .8; u < L; u += 2.2) fdec('esc', F, u, .02, .5, [.6, .57, .52], .18); }
function forro(x0, x1, z0, z1, y, o = {}) { // por dentro: vigotas da laje, eletroduto e lâmpada pendurada
  if (low) return; const ax = x1 - x0 < z1 - z0, c = C('concreto', 0x8a867d), A = ax ? z1 - z0 : x1 - x0, n = Math.max(1, Math.round(A / .95)); for (let i = 1; i < n; i++) { const p = (ax ? z0 : x0) + A * i / n; ax ? cube('concreto', c, x0, x1, y - .09, y + .01, p - .06, p + .06, .008) : cube('concreto', c, p - .06, p + .06, y - .09, y + .01, z0, z1, .008); }
  const cx = (x0 + x1) / 2 + .2, cz = (z0 + z1) / 2 + .1, k = C('metal_pintado', K.pvc); tube('metal_pintado', k, [cx, y - .11, z0], [cx, y - .11, cz], .013, 5); tube('metal_pintado', C('metal_pintado', 0x222222), [cx, y - .1, cz], [cx, y - .42, cz], .006, 4); tube('metal_pintado', C('metal_pintado', 0x2a2a2a), [cx, y - .5, cz], [cx, y - .42, cz], .028, 6); tube('luz', [3.4, 2.7, 1.7], [cx, y - .6, cz], [cx, y - .5, cz], .035, 7, .022, true);
}
function cunhal(x, z, y0, h, t, c, e = .17) { cube(t, c, x - e, x + e, y0, y0 + h, z - e, z + e, .02); }

/* ---------- escada no lugar da rampa lisa: o degrau acompanha o plano da colisão (no máximo 6 cm acima) ---------- */
function rampa(m) {
  const r = m.userData.ramp, t = m.material.tg && m.material.tg.t; if (!r || low || !(t === 'concreto' || t === 'madeira')) return false; const ax = r.axis === 'x', L = ax ? r.x1 - r.x0 : r.z1 - r.z0, W = ax ? r.z1 - r.z0 : r.x1 - r.x0, dh = r.h1 - r.h0, sl = Math.abs(dh) / L; if (sl < .28) return false;
  const base = r.base || 0, n = Math.max(3, Math.round(Math.abs(dh) / .165)), run = L / n, up = dh > 0, F = ax ? { O: [r.x0, 0, r.z0], U: X, N: neg(Z) } : { O: [r.x0, 0, r.z0], U: Z, N: neg(X) }, wood = t === 'madeira', c = wood ? C('madeira', K.pinus) : C('concreto', K.conc); esconde(m);
  const rise = Math.abs(dh) / n, sob = Math.max(0, rise / 2 - .06);                              // o meio do degrau bate com a rampa; o excesso desce
  for (let i = 0; i < n; i++) { const u0 = i * run, u1 = u0 + run, y = r.h0 + dh * (i + .5) / n - sob, a = up ? u0 - .025 : u0, b = up ? u1 : u1 + .025;
    if (wood) { const e = .045; fb('madeira', mul(c, .8 + h1(i, L) * .35), F, a, b, y - e, y, -W + .05, -.05, .008); if (r.fechada !== false) fb('osb', mul([1, 1, 1], .75), F, up ? u0 : u1 - .015, up ? u0 + .015 : u1, y - rise, y - e, -W + .06, -.06, 0); }
    else { fb('concreto', mul(c, .92 + h1(i, W) * .16), F, a, b, Math.max(base, y - rise * 1.6), y, -W, 0, .014); } }
  for (const s of [0, 1]) { const N = s ? neg(F.N) : F.N, O = pt(F, 0, 0, s ? -W : 0); // lateral: perna de madeira ou parede inclinada
    if (wood) { const d = s ? -W + .025 : -.025, a = pt(F, 0, r.h0 - .16, d), b = pt(F, L, r.h1 - .16, d); bar('madeira', mul(c, .85), a, b, .05, .3, .008); const k = Math.max(2, Math.round(L / .61)); for (let i = 0; i <= k; i++) { const u = cl(L * i / k, .03, L - .03), hh = r.h0 + dh * u / L - .2; if (hh > base + .25) fb('madeira', c, F, u - .022, u + .022, base, hh, d - .02, d + .02, .004); } }
    const lo2 = y => r.susp ? Math.max(base, y - .42) : base, pn = i => { const u = L * i / 8; return [u, r.h0 + dh * i / 8 - (wood ? .1 : .04)]; }; for (let i = 0; i < 8; i++) { const [a, ya] = pn(i), [b, yb] = pn(i + 1), dd = wood ? (s ? -W + .06 : -.06) : (s ? -W + .004 : -.004), cc = wood ? [.8, .8, .8] : c; if (Math.max(ya, yb) <= base) continue; if (r.susp && !s) quad('concreto', mul(c, .6), pt(F, a, lo2(ya), 0), pt(F, b, lo2(yb), 0), pt(F, b, lo2(yb), -W), pt(F, a, lo2(ya), -W), neg(Y)); quad(wood ? 'osb' : 'concreto', [mul(cc, .6), mul(cc, .6), cc, cc], pt(F, a, lo2(ya), dd), pt(F, b, lo2(yb), dd), pt(F, b, Math.max(base, yb), dd), pt(F, a, Math.max(base, ya), dd), N); } }
  const fim = up ? L : 0, hy = Math.max(r.h0, r.h1); if (!r.susp) quad(wood ? 'osb' : 'concreto', mul(c, .7), pt(F, fim, base, 0), pt(F, fim, base, -W), pt(F, fim, hy - .1, -W), pt(F, fim, hy - .1, 0), up ? F.U : neg(F.U));
  if (r.corrimao !== 0) grade(() => { const cg = wood ? C('madeira', K.pinus) : C('metal_pintado', 0x6d6f6c); for (const d of r.corrimao || [-.04, -W + .04]) { const k = Math.max(2, Math.round(L / 1.4)); for (let i = 0; i <= k; i++) { const u = cl(L * i / k, .06, L - .06), y = r.h0 + dh * u / L; wood ? fb('madeira', cg, F, u - .03, u + .03, y - .1, y + .92, d - .03, d + .03, .006) : tube('metal_pintado', cg, pt(F, u, y - .05, d), pt(F, u, y + .92, d), .02, 6); } for (const q of [.92, .5]) wood ? bar('madeira', cg, pt(F, 0, r.h0 + q, d), pt(F, L, r.h1 + q, d), .06, q > .6 ? .045 : .07) : tube('metal_pintado', cg, pt(F, 0, r.h0 + q, d), pt(F, L, r.h1 + q, d), q > .6 ? .024 : .014, 6); } });
  return true;
}

/* ---------- galpão ---------- */
function galpao(cx, cz, w, d, h, cor, gaps, roof, o = {}) {
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2, th = .25, e = th / 2, cs = C('chapa', cor), ci = C('concreto', o.int || 0xb9b6ad), ca = C('metal_pintado', K.acoE), cg = C('metal_pintado', 0x2b2e31), dc = C('concreto', K.conc), hb = 1.1;
  const S = [['z-', { O: [x0, 0, z0], U: X, N: neg(Z) }, w], ['z+', { O: [x0, 0, z1], U: X, N: Z }, w], ['x-', { O: [x0, 0, z0], U: Z, N: neg(X) }, d], ['x+', { O: [x1, 0, z0], U: Z, N: X }, d]];
  for (const [k, F0, L] of S) {
    const dz = k[0] === 'x' ? .13 : 0, gs = gapsOf((gaps[k] || []).map(g => ({ ...g, c: g.c + dz })), L, h), n = Math.max(1, Math.round(L / 5.5)), bay = L / n, W = [], v0 = h - 1.95, v1 = h - .75;
    if (k[0] === 'z' && roof) for (let i = 0; i < n; i++) { const a = i * bay + .55, b = (i + 1) * bay - .55; if (!gs.some(g => g.b > a - .1 && g.a < b + .1 && g.d > v0 - .1)) W.push({ a, b, c: v0, d: v1 }); }
    const Fo = { O: pt(F0, 0, 0, e - .035), U: F0.U, N: F0.N }, Fi = { O: pt(F0, 0, 0, -e), U: F0.U, N: neg(F0.N) }, H = gs.concat(W);
    // por fora: mureta de bloco embaixo e chapa trapezoidal em cima
    const cut = (L0, a, b) => L0.filter(g => g.d > a && g.c < b).map(g => ({ ...g, c: Math.max(0, g.c - a), d: Math.min(b, g.d) - a }));
    face('bloco', C('bloco', null), { O: pt(F0, 0, 0, e), U: F0.U, N: F0.N }, L, hb, cut(H, 0, hb)); { let u = 0; for (const g of gs.filter(g => g.c < hb && g.d > hb).sort((a, b) => a.a - b.a).concat([{ a: L, b: L }])) { fb('concreto', dc, F0, u, g.a, hb - .04, hb + .04, -.05, e + .02, .01); u = g.b; } }
    face('chapa', cs, { O: pt(Fo, 0, hb), U: F0.U, N: F0.N }, L, h - hb + (roof ? .15 : 0), cut(H, hb, h + 1), { wave: { p: .25, a: .035 }, v0: hb, g: .8 });
    face('concreto', ci, Fi, L, h, H, { step: 1.4 }); H.forEach(g => reveal('concreto', mul(ci, .8), { O: pt(F0, 0, 0, e), U: F0.U, N: F0.N }, g, th, h));
    // pilares e travessas de aço por dentro
    const cols = []; for (let i = 0; i <= n; i++) { const u = cl(i * bay, .2, L - .2); if (!gs.some(g => u + .22 > g.a && u - .22 < g.b)) cols.push(u); }
    for (const u of cols) { fb('metal_pintado', ca, Fi, u - .15, u + .15, 0, h - .1, .035, .055, .004); fb('metal_pintado', ca, Fi, u - .02, u + .02, 0, h - .1, 0, .04, 0); fb('concreto', dc, Fi, u - .22, u + .22, 0, .16, 0, .058, .012); fb('metal_pintado', mul(cs, .55), F0, u - .06, u + .06, hb, h, e - .03, e + .025, .01); }
    for (const [y, hh] of [[1.25, .15], [v0 - .32, .16]]) { let u = 0; for (const g of gs.filter(g => g.c < y + hh && g.d > y).sort((a, b) => a.a - b.a).concat([{ a: L, b: L }])) { if (g.a - u > .1) { fb('metal_pintado', cg, Fi, u, g.a, y, y + hh, 0, .045, .008); } u = g.b; } }
    // janelas altas estouradas de luz
    for (const q of W) { const a = pt(F0, 0, 0, -.02), J = { O: a, U: F0.U, N: F0.N }, P = (u, v, z) => pt(J, u, v, z); quad('luz', [5.2, 5.8, 6.6], P(q.a, q.c, -.01), P(q.b, q.c, -.01), P(q.b, q.d, -.01), P(q.a, q.d, -.01), neg(F0.N)); quad('luz', o.fora || [.62, .72, .86], P(q.a, q.c, .01), P(q.b, q.c, .01), P(q.b, q.d, .01), P(q.a, q.d, .01), F0.N); const m = Math.round((q.b - q.a) / .9); for (let i = 0; i <= m; i++) { const u = q.a + (q.b - q.a) * i / m; fb('metal_pintado', ca, J, u - .022, u + .022, q.c, q.d, -.04, .04, 0); } for (const v of [q.c, (q.c + q.d) / 2, q.d]) fb('metal_pintado', ca, J, q.a, q.b, v - .022, v + .022, -.04, .04, 0); fb('concreto', dc, F0, q.a - .1, q.b + .1, q.c - .08, q.c, -e - .04, e + .05, .01);
      if (roof && o.feixe) { const um = (q.a + q.b) / 2, p = pt(Fi, um, .02, 3.1), hw = (q.b - q.a) * .62, U = F0.U, N = neg(F0.N); quad('feixe', [.55, .64, .8], [0, 1, 2].map(i => p[i] - U[i] * hw - N[i] * 2.3), [0, 1, 2].map(i => p[i] + U[i] * hw - N[i] * 2.3), [0, 1, 2].map(i => p[i] + U[i] * hw + N[i] * 2.3), [0, 1, 2].map(i => p[i] - U[i] * hw + N[i] * 2.3), Y); } }
    // portões e portas
    for (const g of gs) { const w2 = g.b - g.a, Fe = { O: pt(F0, 0, 0, e), U: F0.U, N: F0.N }; if (g.c > .01) { vaoJanela(Fe, g, th, 1); continue; } batente(Fe, g, th, 'metal_pintado', C('metal_pintado', w2 > 2.6 ? 0x9a7a2c : K.acoM), w2 > 2.6 ? .12 : .05, false);
      if (w2 > 2.6) { const y = g.d + .34; if (y + .3 < h) { tube('metal_pintado', C('metal_pintado', 0x8d9294), pt(Fi, g.a - .15, y, .28), pt(Fi, g.b + .15, y, .28), .26, 14, .26, true); fb('metal_pintado', cg, Fi, g.a - .3, g.a - .15, y - .32, y + .32, 0, .56, .01); fb('metal_pintado', cg, Fi, g.b + .15, g.b + .3, y - .32, y + .32, 0, .56, .01); } for (const u of [g.a - .3, g.b + .3]) { const p = pt(F0, u, 0, e + .12), cy = C('metal_pintado', 0xb8952c); if (!o.semBal) fb('metal_pintado', cy, F0, u - .07, u + .07, 0, .9, e, e + .055, .02); } }
      else { fb('chapa', mul(cs, .8), F0, g.a - .3, g.b + .3, g.d + .22, g.d + .27, e, e + .7, .01); if (!low) for (const u of [g.a - .2, g.b + .2]) bar('metal_pintado', cg, pt(F0, u, g.d - .1, e), pt(F0, u, g.d + .22, e + .6), .03, .03); luzParede({ O: pt(F0, 0, 0, e), U: F0.U, N: F0.N }, (g.a + g.b) / 2, g.d + .4); } }
    if (!low) { for (const u of cols.filter((_, i) => i % 2 === 0)) cano({ O: pt(F0, 0, 0, e), U: F0.U, N: F0.N }, cl(u + .3, .3, L - .3), .1, h - .1, .05, C('metal_pintado', 0x8c8f8f));
      for (let i = 0; i < L / 5; i++) { const s = i * 3.3 + L + F0.O[0] * .7 + F0.O[2], u = 1 + h1(s, 1) * (L - 2), v = .9 + h1(s, 2) * 1.6, q = h1(s, 3); if (gs.some(g => u + 1.3 > g.a && u - 1.3 < g.b)) continue; fdec(q < .35 ? 'pich1' : q < .5 ? 'pich2' : q < .75 ? 'rach1' : 'rach2', Fi, u, v, .8 + h1(s, 4) * .5); fdec('esc', Fi, 1 + h1(s, 5) * (L - 2), v0 - .85, 1.5, [.8, .8, .8], 1.2); } }
  }
  for (const [x, z] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) cube('metal_pintado', mul(cs, .6), x - .17, x + .17, 0, h + .1, z - .17, z + .17, .02);
  if (!roof) return;
  // cobertura: tesouras treliçadas, terças, telha por baixo e por cima em duas águas
  const n = Math.max(1, Math.round(w / 5.5)), yb = h - 1.12, yt = h - .16, ze = d / 2 - e, up = o.cume === undefined ? 1.5 : o.cume, wv = { p: .33, a: .04 };
  for (let i = 0; i <= n; i++) { const x = cl(x0 + w * i / n, x0 + .2, x1 - .2); for (const y of [yb, yt]) cube('metal_pintado', ca, x - .05, x + .05, y, y + .1, cz - ze, cz + ze, .006); const m = Math.round(ze * 2 / (low ? 4 : 1.5)); if (!low || i % 2 === 0) for (let k = 0; k < m; k++) { const a = cz - ze + ze * 2 * k / m, b = cz - ze + ze * 2 * (k + 1) / m; bar('metal_pintado', ca, [x, k % 2 ? yt : yb + .08, a], [x, k % 2 ? yb + .08 : yt, b], .05, .05, 0); if (!low) cube('metal_pintado', ca, x - .022, x + .022, yb + .08, yt, a - .022, a + .022, 0); } }
  const np = Math.round(d / 2); for (let i = 1; i < np; i++) { const z = z0 + d * i / np; cube('metal_pintado', mul(ca, .9), x0 + .2, x1 - .2, h - .08, h - .005, z - .03, z + .03, 0); }
  face('chapa', C('chapa', 0x4b4f52), { O: [x0 - .3, h, z0 - .3], U: X, V: Z, N: neg(Y) }, w + .6, d + .6, [], { wave: wv, flat: true, g: 0 });
  const hd = d / 2 + .35, ln = Math.hypot(hd, up), ct = C('chapa', o.telha || 0x7f8588); for (const s of [-1, 1]) face('chapa', ct, { O: [x0 - .35, h + .16, cz + s * hd], U: X, V: norm([0, up, -s * hd]), N: norm([0, hd, s * up]) }, w + .7, ln, [], { wave: wv, g: .5, step: 9 });
  for (const s of [-1, 1]) { const x = s < 0 ? x0 - .12 : x1 + .12, m = low ? 4 : Math.round(d / .33); for (let k = 0; k < m; k++) { const a = -hd + hd * 2 * k / m, b = -hd + hd * 2 * (k + 1) / m, y = q => h + up * (1 - Math.abs(q) / hd) + .13, j = k % 2 ? .02 : 0; quad('chapa', mul(cs, .85 + (k % 2) * .2), [x + s * j, h - .02, cz + a], [x + s * j, h - .02, cz + b], [x + s * j, y(b), cz + b], [x + s * j, y(a), cz + a], [s, 0, 0]); } for (const q of [-1, 1]) bar('chapa', mul(ct, .8), [x + s * .2, h + .14, cz + q * hd], [x + s * .2, h + up + .2, cz], .06, .22, .01); }
  cube('chapa', mul(ct, .9), x0 - .35, x1 + .35, h + up + .16, h + up + .24, cz - .22, cz + .22, .02);
  for (const s of [-1, 1]) { const z = cz + s * (d / 2 + .4); tube('metal_pintado', C('metal_pintado', 0x8c8f8f), [x0 - .35, h + .04, z], [x1 + .35, h + .04, z], .1, 8, .1, true); }
  if (!low) for (let i = 0; i < 3; i++) { const p = [cx + (i - 1) * w * .3, h + up + .2, cz], k = C('metal_pintado', 0xa8acad); tube('metal_pintado', k, p, add(p, Y, .3), .2, 12); for (let j = 0; j < 6; j++) { const a = j / 6 * PI - PI / 2, b = (j + 1) / 6 * PI - PI / 2; tube('metal_pintado', mul(k, j % 2 ? .75 : 1), add(p, Y, .55 + Math.sin(a) * .28), add(p, Y, .55 + Math.sin(b) * .28), .06 + Math.cos(a) * .28, 12, .06 + Math.cos(b) * .28); } }
}
function luminaria(x, y, z, ax = true) { // calha com dois tubos, pendurada na tesoura
  const c = C('metal_pintado', 0xc9ccca), L = .66; ax ? cube('metal_pintado', c, x - L, x + L, y, y + .05, z - .13, z + .13, .01) : cube('metal_pintado', c, x - .13, x + .13, y, y + .05, z - L, z + L, .01);
  for (const s of [-.065, .065]) { const a = ax ? [x - L + .03, y - .02, z + s] : [x + s, y - .02, z - L + .03], b = ax ? [x + L - .03, y - .02, z + s] : [x + s, y - .02, z + L - .03]; tube('luz', [5, 5.5, 6], a, b, .019, 5); }
  if (!low) for (const s of [-.5, .5]) tube('metal_pintado', C('metal_pintado', 0x222222), ax ? [x + s, y + .05, z] : [x, y + .05, z + s], ax ? [x + s, y + .5, z] : [x, y + .5, z + s], .004, 3);
}
// lambri de OSB com montantes aparentes encostado na parede (até 6 cm de espessura)
function lambri(F, L, H) { osb({ O: pt(F, 0, 0, .012), U: F.U, N: F.N }, L, H, [], .012, { semVerso: true }); const n = Math.round(L / .61), c = C('madeira', K.pinus); for (let i = 0; i <= n; i++) { const u = cl(L * i / n, .022, L - .022); fb('madeira', mul(c, .85 + h1(i, L) * .3), F, u - .022, u + .022, 0, H, .012, .055, .004); } for (const v of [0, H - .044, H * .5]) fb('madeira', c, F, 0, L, v, v + .044, .012, v === H * .5 ? .05 : .056, .004); }

/* madeiramento e acabamento próprios do mapa GALPÃO */
function obraGalpao() {
  const cp = C('madeira', K.pinus), ce = C('madeira', K.pinusE), x0 = -17.85, x1 = 10.85, z0 = 8.55, z1 = 11.85;
  // mezanino: piso de OSB, barrotes à vista, viga de borda, pilares com mão francesa
  for (let i = 0, n = Math.round((x1 - x0) / 1.22); i < n; i++) { const a = x0 + (x1 - x0) * i / n; cube('osb', mul([1, 1, 1], .8 + h1(i, 9) * .3), a + .003, a + (x1 - x0) / n - .003, 3.37, 3.4, z0, z1, .003); }
  for (let i = 0, n = Math.round((x1 - x0) / (low ? 1.8 : .6)); i <= n; i++) { const x = cl(x0 + (x1 - x0) * i / n, x0 + .03, x1 - .03); cube('madeira', mul(cp, .8 + h1(i, 4) * .3), x - .025, x + .025, 3.17, 3.37, z0 + .02, z1, .004); }
  for (const z of [z0, z1 - .06]) cube('madeira', ce, x0, x1, 3.14, 3.37, z, z + .055, .006);
  for (const x of [-16.5, -10.5, -4.5, 1.5, 7.5]) { cube('madeira', ce, x - .1, x + .1, 0, 3.15, 8.6, 8.8, .012); if (low) continue; cube('metal_pintado', C('metal_pintado', K.acoM), x - .115, x + .115, 0, .14, 8.585, 8.815, .006); for (const s of [-1, 1]) if (x + s * .7 > x0) bar('madeira', cp, [x + s * .06, 2.42, 8.7], [x + s * .75, 3.13, 8.7], .05, .09); bar('madeira', cp, [x, 2.42, 8.76], [x, 3.13, 9.45], .05, .09); }
  fb('madeira', cp, { O: [x0, 4.4, 8.5], U: X, N: neg(Z) }, 0, 28.25, -.045, .005, -.12, .02, .008);
  // teto do escritório
  cube('osb', [.95, .95, .95], -17.82, -11.98, 2.69, 2.72, -11.82, -7.98, .004); for (let i = 0; i <= 10; i++) { const x = -17.78 + i * .575; cube('madeira', mul(cp, .8 + h1(i, 6) * .3), x - .022, x + .022, 2.6, 2.69, -11.82, -7.98, .004); }
  tube('luz', [3.6, 3.8, 4], [-15.6, 2.56, -10], [-14.2, 2.56, -10], .02, 5);
  // lambris de OSB nas paredes de concreto
  lambri({ O: [-9.5, 0, 11.87], U: X, N: neg(Z) }, 9.76, 2.44); lambri({ O: [1.7, 0, -11.87], U: X, N: Z }, 6.1, 2.44); lambri({ O: [17.87, 0, 4.2], U: Z, N: neg(X) }, 4.88, 2.44); lambri({ O: [-17.87, 0, 3.6], U: Z, N: X }, 4.88, 2.44);
  // piso: juntas serradas, pichações, óleo e marcas de pneu
  for (let x = -12; x <= 12; x += 6) junta(x, -11.8, x, 11.8); for (let z = -6; z <= 6; z += 6) junta(-17.8, z, 17.8, z);
  [[-6, .6, 1.1, .2], [3.5, 2.2, 1.3, 2.9], [11, -1.5, 1.2, .5], [-12.5, 6.6, 1, 1.4], [5, -9.4, 1, 3.3], [-3, 7.1, 1.1, .1], [13.8, 6.8, .9, 2]].forEach(([x, z, s, a], i) => piso(i % 3 === 2 ? 'pich2' : 'pich1', x, z, s, a));
  [[0, -2.6, 1.3], [-9, 1.8, 1], [9.5, 1, 1.1], [15, -8, .9]].forEach(([x, z, s], i) => piso(i % 2 ? 'oleo2' : 'oleo1', x, z, s, i, 0, [.8, .8, .8])); [[-14, -2], [7.4, -2], [2, 6.9], [-7, -9.6], [14, 3]].forEach(([x, z], i) => piso(i % 2 ? 'rach1' : 'rach2', x, z, 1.7, i * 1.7));
  for (let x = -17; x < 17; x += 1.42) for (const z of [-1.0, .9]) if (h1(x, z) < .62) piso('pneu', x, z + h1(x, 3) * .12, 1, PI / 2, 0, [.6, .6, .6]);
  [[-27, -16], [-24, 0], [25, 0], [0, -17], [20, 17], [-6, 18]].forEach(([x, z], i) => { piso(['oleo1', 'rach1', 'oleo2', 'rach2'][i % 4], x, z, 1.5, i * 2.1); piso('rach2', x + 3, z + 1.4, 1.6, i); }); for (let x = -32; x <= 32; x += 8) { junta(x, -33.5, x, -12.6); junta(x, 12.6, x, 33.5); } for (const z of [-28, -20, 20, 28]) junta(-33.5, z, 33.5, z);
}
/* favela: muro de arrimo dos patamares, quinas das casas, fios com barriga */
function patamar(m, lado, livres) {
  const b = dims(m), c = C('concreto', 0x9a958a), [F, L] = lados(b.x0, b.x1, b.z0, b.z1, b.y0).find(l => l[2] === lado), y0 = b.h > 4 ? 3 : 0; esconde(m); tampo('concreto', c, b, { step: 1.6, g: .001 }); const Fb = { O: pt(F, 0, y0), U: F.U, N: F.N }, H = b.h - y0;
  face('concreto', c, Fb, L, H, []); const ok = (a, e) => !livres.some(([p, q]) => e > p - b.x0 && a < q - b.x0);
  for (let u = 1.4, i = 0; u < L; u += 2.8, i++) { if (!ok(u - .3, u + .3)) continue; fb('concreto', mul(c, .92), Fb, u - .16, u + .16, 0, H - .16, -.02, .05, .015); if (!low) { tube('metal_pintado', C('metal_pintado', K.pvc), pt(Fb, u + 1.4, .55, -.05), pt(Fb, u + 1.4, .5, .055), .04, 8); fdec('esc', Fb, u + 1.4, .28, .35, [.6, .6, .5], .42); fdec('esc', Fb, u + 1.3, H - .85, 1.6, [.65, .63, .55], 1.1); const q = h1(i, b.h); if (q < .3) fdec('pich1', Fb, u + 1.4, 1.5, .9); else if (q < .7) fdec(q < .5 ? 'rach1' : 'desc', Fb, u + 1.4, 1.5, 1.2); } }
  let u = 0; for (const [p, q] of livres.map(([p, q]) => [p - b.x0, q - b.x0]).sort((x, y) => x[0] - y[0]).concat([[L, L]])) { fb('concreto', mul(c, 1.05), Fb, u, p, H - .17, H + .012, -.3, .055, .015); u = q; }
}
function cantos(x0, x1, z0, z1, y, hs, mt) { const tj = mt.tg.t === 'tijolo', t = tj ? 'concreto' : 'reboco', c = tj ? C('concreto', K.conc) : mul(C('reboco', gasta(mt._col.getHex())), .8); for (const [x, a] of [[x0, 'x-'], [x1, 'x+']]) for (const [z, b] of [[z0, 'z-'], [z1, 'z+']]) cunhal(x, z, y, Math.min(hs[a], hs[b]), t, c, .15); }
function catenaria(P) { if (low) return P; const o = []; for (let i = 0; i + 1 < P.length; i += 2) { const a = P[i], b = P[i + 1], d = Math.hypot(a.x - b.x, a.z - b.z), s = Math.min(1.1, d * .055), n = 7; let p = a; for (let k = 1; k <= n; k++) { const t = k / n, q = a.clone().lerp(b, t); q.y -= Math.sin(t * PI) * s; o.push(p, q); p = q; } } return o; }
/* cidadela: arco de cantaria, gerador, palco e chafariz */
function arco(z, cor) { // moldura de pedra no portal que já existe (vão de 5 m, 3,4 m de altura, parede de 50 cm)
  const c = C('concreto', 0xb0a58f); for (const s of [-1, 1]) { const F = { O: [-7, 0, z + s * .25], U: X, N: [0, 0, s] }; for (const [a, d] of [[4.5, -1], [9.5, 1]]) for (let i = 0; i < 8; i++) { const w = i % 2 ? .62 : .4; fb('concreto', mul(c, .9 + h1(i, z + s, d) * .2), F, d < 0 ? a - w : a, d < 0 ? a : a + w, i * .425 + .006, (i + 1) * .425 - .006, -.02, .05, .025); }
    for (let i = 0; i < 9; i++) { const u = 4.5 + i * 5 / 9, k = i === 4; fb('concreto', mul(c, .92 + h1(i, z, s) * .18), F, u + .006, u + 5 / 9 - .006, 3.4, k ? 4.1 : 3.92, -.02, k ? .09 : .055, .025); }
    for (const u of [0, 13.4]) fb('concreto', c, F, u, u + .6, 0, 5.2, -.02, .05, .025); fb('concreto', mul(c, 1.05), F, 0, 14, 4.35, 4.5, -.02, .08, .03); fb('concreto', mul(c, .9), F, 0, 14, 0, .35, -.02, .045, .02); }
  for (const [e, y, h] of [[.33, 5.12, .14], [.42, 5.26, .14], [.5, 5.4, .13]]) cube('concreto', c, -7, 7, y, y + h, z - e, z + e, .03);
}
function gerador(m) { const b = dims(m), c = C('metal_pintado', 0xb08a30), k = C('metal_pintado', 0x2c2e30); esconde(m); cube('metal_pintado', k, b.x0, b.x1, 0, .14, b.z0, b.z1, .02); cube('metal_pintado', c, b.x0 + .03, b.x1 - .03, .14, b.y1, b.z0 + .03, b.z1 - .03, .05); if (low) return;
  lados(b.x0 + .03, b.x1 - .03, b.z0 + .03, b.z1 - .03, .14).forEach(([F, L]) => { const n = Math.round(L / .95), H = b.h - .14; for (let i = 0; i < n; i++) { const a = L * i / n + .05, e = L * (i + 1) / n - .05; if (i % 2 === 0) { fb('metal_pintado', mul(k, .7), F, a, e, H * .3, H * .85, -.01, .006, 0); for (let q = 0; q < 9; q++) fb('metal_pintado', mul(c, .8), F, a, e, H * (.31 + q * .06), H * (.335 + q * .06), 0, .03, 0); } else { fb('metal_pintado', mul(c, .93), F, a, e, .08, H - .08, 0, .018, .006); fb('metal_pintado', k, F, e - .1, e - .06, H * .5, H * .62, .018, .05, .006); } } });
  tube('metal_pintado', k, [b.x1 - .4, b.y1, b.z0 + .4], [b.x1 - .4, b.y1 + .75, b.z0 + .4], .06, 10, .06, true); piso('oleo1', b.x0 - .3, b.z1 + .2, 1.4, 1); }

function plinto(m, t, hx) { const b = dims(m), c = C(t, hx), dc = C('concreto', K.conc); esconde(m); tampo('concreto_piso', [1, 1, 1], b, { step: 1.5, g: .001 }); lados(b.x0, b.x1, b.z0, b.z1, b.y0).forEach(([F, L]) => { face(t, c, F, L, b.h, []); const n = Math.max(1, Math.round(L / 2.4)); for (let i = 0; i <= n; i++) { const u = cl(L * i / n, .15, L - .15); fb('concreto', dc, F, u - .15, u + .15, 0, b.h - .14, -.02, .04, .015); } fb('concreto', mul(dc, 1.08), F, -.05, L + .05, b.h - .15, b.h + .012, -.32, .055, .02); fb('concreto', mul(dc, .85), F, -.03, L + .03, 0, .3, -.02, .05, .015); for (let i = 0; i < n; i++) fdec(['rach1', 'desc', 'pich2', 'esc'][i % 4], F, L * (i + .5) / n, 1.1, 1); }); }
function chafariz() {
  const c = C('concreto', 0xb5ac99), d = C('concreto', 0x9d9484), R = 2.5; for (const s of [-1, 1]) { cube('concreto', c, -R, R, 0, .66, s > 0 ? 1.75 : -R, s > 0 ? R : -1.75, .03); cube('concreto', c, s > 0 ? 1.75 : -R, s > 0 ? R : -1.75, 0, .66, -1.75, 1.75, .03); cube('concreto', d, -R - .05, R + .05, .66, .81, s > 0 ? 1.7 : -R - .05, s > 0 ? R + .05 : -1.7, .035); cube('concreto', d, s > 0 ? 1.7 : -R - .05, s > 0 ? R + .05 : -1.7, .66, .81, -1.7, 1.7, .035); }
  cube('concreto', mul(d, .7), -R - .04, R + .04, 0, .12, -R - .04, R + .04, .02); quad('vidro', mul(C('vidro', 0x31504e), .9), [-1.75, .7, -1.75], [1.75, .7, -1.75], [1.75, .7, 1.75], [-1.75, .7, 1.75], Y);
  cube('concreto', d, -.62, .62, .6, 1.15, -.62, .62, .04); cube('concreto', c, -.5, .5, 1.15, 4.25, -.5, .5, .06); for (const [e, y, h] of [[.58, 1.15, .1], [.56, 4.1, .1], [.7, 4.25, .16], [.85, 4.41, .14], [1, 4.55, .22], [.9, 4.77, .1], [.55, 4.87, .13]]) cube('concreto', d, -e, e, y, y + h, -e, e, .03); if (!low) for (const [F] of lados(-.5, .5, -.5, .5, 1.3)) { fb('concreto', mul(d, .85), F, .15, .85, .1, 2.6, -.02, .012, .01); fb('concreto', c, F, .22, .78, .2, 2.5, 0, .03, .02); }
}
function palhoca(cx, cz, w, d, y) { // cabana: caibros, beiral de palha em camadas e barrotes do piso
  const c = C('madeira', 0x6a5138), a = w / 2 + .62, b = d / 2 + .62, yb = y + 2.36, top = [cx, y + 4.22, cz]; for (const s of [-1, 1]) { bar('madeira', c, [cx - a, yb, cz + s * b], [cx + a, yb, cz + s * b], .08, .08); bar('madeira', c, [cx + s * a, yb, cz - b], [cx + s * a, yb, cz + b], .08, .08); for (const q of [-1, 1]) bar('madeira', c, [cx + s * a, yb, cz + q * b], top, .07, .09); }
  if (low) return; for (const s of [-1, 1]) for (let i = -2; i <= 2; i++) { bar('madeira', c, [cx + i * w / 5, yb, cz + s * b], add(top, [i * .16, -.12, s * .1]), .045, .06, 0); bar('madeira', c, [cx + s * a, yb, cz + i * d / 5], add(top, [s * .1, -.12, i * .16]), .045, .06, 0); }
  grade(() => { const p = C('madeira', 0xa08a55); for (const [F, L] of lados(cx - a - .06, cx + a + .06, cz - b - .06, cz + b + .06, yb)) for (let u = 0; u < L; u += .055) { const j = h1(u, F.O[0], F.O[2]), h = .1 + j * .2; bar('madeira', mul(p, .6 + j * .7), pt(F, u, .07, -.02 + j * .04), pt(F, u + (j - .5) * .08, -h, .02 + j * .05), .03, .012, 0); } });
}
function cerca(x0, z0, x1, z1, h) { const L = Math.hypot(x1 - x0, z1 - z0), U = norm([x1 - x0, 0, z1 - z0]), N = [-U[2], 0, U[0]], F = { O: [x0, 0, z0], U, N }, c = C('metal_pintado', 0x868a88), n = Math.max(1, Math.round(L / 3)); for (let i = 0; i <= n; i++) { const u = L * i / n; tube('metal_pintado', c, pt(F, u, 0), pt(F, u, h), .035, 8); fb('concreto', C('concreto', K.conc), F, u - .13, u + .13, 0, .08, -.05, .05, .015); if (!low) tube('metal_pintado', c, pt(F, u, h), pt(F, u, h + .4, .3), .022, 6); } for (const y of [h - .03, .08]) tube('metal_pintado', c, pt(F, 0, y), pt(F, L, y), .022, 6); if (!low) for (const k of [.35, .7, 1]) tube('metal_pintado', mul(c, .7), pt(F, 0, h + .4 * k, .3 * k), pt(F, L, h + .4 * k, .3 * k), .006, 3); fb('concreto', C('concreto', K.concE), F, 0, L, 0, .1, -.055, .055, .015); }

/* ---------- mobília e entulho no lugar de cubos ---------- */
function movel(m, cor) { // armário/balcão: rodapé recuado, tampo e portas, no mesmo volume da caixa
  const b = dims(m), t = 'madeira', c = C(t, cor || 0x8a6a46), fr = b.w >= b.d; esconde(m); cube(t, mul(c, .5), b.x0 + .05, b.x1 - .05, b.y0, b.y0 + .09, b.z0 + .05, b.z1 - .05, 0); cube(t, mul(c, .82), b.x0 + .015, b.x1 - .015, b.y0 + .08, b.y1 - .035, b.z0 + .015, b.z1 - .015, .01); cube(t, mul(c, 1.15), b.x0, b.x1, b.y1 - .04, b.y1, b.z0, b.z1, .012); if (low) return;
  lados(b.x0 + .015, b.x1 - .015, b.z0 + .015, b.z1 - .015, b.y0 + .1).forEach(([F, L, k]) => { if ((k[0] === 'z') !== fr) return; const n = Math.max(1, Math.round(L / .5)), H = b.h - .16, R = b.h > 1.3 ? 2 : 1; for (let i = 0; i < n; i++) for (let j = 0; j < R; j++) { const u0 = L * i / n + .012, u1 = L * (i + 1) / n - .012, v0 = H * j / R + .01, v1 = H * (j + 1) / R - .01; fb(t, mul(c, .9 + h1(i, j, b.x0) * .25), F, u0, u1, v0, v1, 0, .014, .006); fb('aco', [1, 1, 1], F, i % 2 ? u0 + .05 : u1 - .07, i % 2 ? u0 + .07 : u1 - .05, (v0 + v1) / 2 - .06, (v0 + v1) / 2 + .06, .014, .035, .004); } });
}
function entulho(m, cor) { const b = dims(m), n = low ? 2 : 7, s = b.x0 * 3.1 + b.z0; esconde(m); const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; for (let i = 0; i < n; i++) { const g = i === 0, k = g ? .92 : .25 + h1(s, i, 1) * .35, a = h1(s, i, 2) * 6, q = (h1(s, i, 3) - .5) * (g ? .12 : .9), px = g ? cx : cx + (h1(s, i, 4) - .5) * b.w * .8, pz = g ? cz : cz + (h1(s, i, 5) - .5) * b.d * .8, w = b.w * k * (g ? .95 : 1), h = g ? b.h * .82 : b.h * (.3 + h1(s, i, 6) * .3), d = b.d * k, x = [Math.cos(a) * Math.cos(q), Math.sin(q), Math.sin(a) * Math.cos(q)], z = norm(cross(x, Y)), tt = h1(s, i, 7) < .45 ? 'tijolo' : 'concreto'; hex(tt, C(tt, tt === 'tijolo' ? null : K.concE), [px, b.y0 + (g ? h / 2 : b.h * (.35 + h1(s, i, 8) * .5)), pz], [x, cross(z, x), z], g ? Math.min(b.w, b.d) * .95 : w, h, g ? Math.min(b.w, b.d) * .95 : d, .05); } }
/* estante de paletes */
function estante(x, z, len, ax, d, lv, H, n, cor) {
  const c = C('metal_pintado', cor), F = ax ? { O: [x - len / 2, 0, z], U: X, N: Z } : { O: [x, 0, z - len / 2], U: Z, N: X };
  for (let i = 0; i < n; i++) { const u = len * i / (n - 1); for (const s of [-1, 1]) { const v = s * d / 2; fb('metal_pintado', c, F, u - .045, u + .045, 0, H, v - .045, v - .035, .002); fb('metal_pintado', c, F, u - .045, u + .045, 0, H, v + .035, v + .045, .002); fb('metal_pintado', mul(c, .75), F, u - .036, u + .036, 0, H, v - .03, v + .03, 0); if (!low) { fb('aco', [1, 1, 1], F, u - .08, u + .08, 0, .012, v - .06, v + .06, 0); fb('metal_pintado', C('metal_pintado', 0xc79a22), F, u - .055, u + .055, .012, .38, v - .055, v + .055, .008); } }
    if (!low) for (let y = .3, k = 0; y < H - .5; y += .62, k++) bar('metal_pintado', mul(c, .8), pt(F, u, y, k % 2 ? d / 2 : -d / 2), pt(F, u, y + .62, k % 2 ? -d / 2 : d / 2), .03, .03, 0); }
  lv.forEach((y, i) => { const k = Math.max(1, Math.round(len / 1.22)); for (let j = 0; j < k; j++) fb('osb', mul([1, 1, 1], .8 + h1(j, i, x + z) * .3), F, len * j / k + .004, len * (j + 1) / k - .004, y + .055, y + .1, -d / 2 + .02, d / 2 - .02, .003); for (const s of [-1, 1]) { fb(i ? 'metal_pintado' : 'madeira', i ? mul(c, 1.05) : C('madeira', K.pinusE), F, 0, len, i ? y - .06 : y, y + .058, s * d / 2 - .03, s * d / 2 + .03, .01); } if (!low) for (let u = .4; u < len; u += .8) fb('madeira', C('madeira', K.pinusE), F, u, u + .07, y, y + .055, -d / 2 + .03, d / 2 - .03, .004); });
}
function deck(m) { // tabuado: réguas em cima, barrotes embaixo
  const b = dims(m), c = C('madeira', m.material._tint ? m.material._col.getHex() : 0x8a6a46), ax = b.w >= b.d, F = { O: [b.x0, b.y0, b.z0], U: ax ? X : Z, V: ax ? Z : X, N: Y }, L = ax ? b.w : b.d, W = ax ? b.d : b.w; esconde(m); if (low) { cube('madeira', c, b.x0, b.x1, b.y0, b.y1, b.z0, b.z1); return; }
  const n = Math.max(1, Math.round(L / .18)), e = Math.min(.045, b.h * .6); for (let i = 0; i < n; i++) { const k = .74 + h1(i, b.x0, b.z0) * .45; fb('madeira', mul(c, k), F, L * i / n + .003, L * (i + 1) / n - .003, 0, W, b.h - e - (h1(i, 5) * .004), b.h - h1(i, 7) * .004, .004); }
  const k = Math.max(2, Math.round(W / .8) + 1); if (b.h - e > .03) for (let i = 0; i < k; i++) { const v = cl(W * i / (k - 1), .035, W - .035); fb('madeira', mul(c, .62), F, .01, L - .01, v - .035, v + .035, 0, b.h - e, .004); }
}
function caixaTabua(m) { const b = dims(m), c = C('madeira', m.material._tint ? m.material._col.getHex() : 0x8a6a46); esconde(m); lados(b.x0, b.x1, b.z0, b.z1, b.y0).forEach(([F, L]) => tabuas({ O: pt(F, 0, 0, -.004), U: F.U, N: F.N }, L, b.h, .03, c, [], false, 3)); const e = .05; for (const x of [b.x0, b.x1]) for (const z of [b.z0, b.z1]) cube('madeira', mul(c, .7), x - e, x + e, b.y0, b.y1 - .02, z - e, z + e, .01); const q = { O: [b.x0, b.y1 - .05, b.z0], U: X, V: Z, N: Y }, n = Math.max(1, Math.round(b.w / .18)); if (low) tampo('madeira', c, b); else for (let i = 0; i < n; i++) fb('madeira', mul(c, .75 + h1(i, b.x0) * .45), q, b.w * i / n + .003, b.w * (i + 1) / n - .003, -.02, b.d + .02, .01, .05, .005); }
function arrimo(m) { // talude cortado: dormentes de madeira travados com estacas
  const b = dims(m); esconde(m); tampo('terra', C('terra', 0x7b6a48), b, { step: 1.2 }); const c = C('madeira', 0x6b5138); lados(b.x0, b.x1, b.z0, b.z1, b.y0).forEach(([F, L], q) => { if (low) { face('madeira', c, F, L, b.h); return; } const n = Math.round(b.h / .25), hh = b.h / n; for (let i = 0; i < n; i++) { let u = 0, k = 0; while (u < L - .01) { let w = (i + k) % 2 ? 2.4 : 1.7; if (L - u - w < .8) w = L - u; fb('madeira', mul(c, .7 + h1(i, k, q + b.x0) * .5), F, u + .006, u + w - .006, i * hh + .004, (i + 1) * hh - .004, -.2, .008 + h1(k, i, q) * .02, .025); u += w; k++; } } for (let u = .15; u <= L; u += 2) fb('madeira', mul(c, .6), F, u - .08, u + .08, 0, b.h - .12, 0, .058, .02); });
}
function telhado(m) { const b = dims(m), c = C('chapa', m.material._tint ? m.material._col.getHex() : 0x7f8588), wv = { wave: { p: .25, a: .03 }, flat: true, g: .3 }; esconde(m); face('chapa', c, { O: [b.x0, b.y1 - .03, b.z0], U: X, V: Z, N: Y }, b.w, b.d, [], wv); face('chapa', mul(c, .6), { O: [b.x0, b.y0 + .03, b.z0], U: X, V: Z, N: neg(Y) }, b.w, b.d, [], wv); for (const [F, L] of lados(b.x0, b.x1, b.z0, b.z1, b.y0)) fb('metal_pintado', mul(C('metal_pintado', K.acoM), .9), F, 0, L, 0, b.h, -.05, .005, .008); if (low) return; const n = Math.max(1, Math.round(b.d / 2)); for (let i = 1; i < n; i++) { const z = b.z0 + b.d * i / n; cube('metal_pintado', C('metal_pintado', K.acoM), b.x0, b.x1, b.y0 - .1, b.y0 + .03, z - .035, z + .035, .004); } const k = Math.round(b.w / 5); if (b.w > 8) for (let i = 0; i <= k; i++) { const x = cl(b.x0 + b.w * i / k, b.x0 + .1, b.x1 - .1); cube('metal_pintado', C('metal_pintado', K.acoE), x - .06, x + .06, b.y0 - .3, b.y0 - .1, b.z0, b.z1, .006); } }

/* ---------- acabamento automático: tudo que ainda for caixa lisa ganha quina, cor por peça e sujeira ---------- */
function auto(m) {
  const t = m.material.tg && m.material.tg.t; if (!t || m.material.transparent || m.material.emissive && m.material.emissive.getHex()) return; const s = m.scale, r = m.rotation, rot = r.x || r.y || r.z, mn = Math.min(s.x, s.z), mx = Math.max(s.x, s.z), hx = m.material._tint ? m.material._col.getHex() : null;
  if (!rot && s.y > .8 && t === 'bloco' && mn < 1.3) return muro(m, { faixa: ARQ.faixa });
  if (!rot && t === 'bloco' && s.y > 3) return predio(m, null, { t: 'bloco' });
  if (!rot && t === 'madeira' && s.y <= .3 && mn > .7) return deck(m);
  if (!rot && t === 'madeira' && s.y > .5 && mn > .5) return caixaTabua(m);
  if (!rot && t === 'madeira' && s.y > .5 && mn < .3 && mx > .8) { const b = dims(m), ax = b.w >= b.d; esconde(m); tabuas(ax ? { O: [b.x0, b.y0, b.z1], U: X, N: Z } : { O: [b.x1, b.y0, b.z0], U: Z, N: X }, mx, b.h, mn, C('madeira', hx || 0x8a6a46), [], false, 1); return; }
  if (!rot && t === 'terra' && s.y > 1.5 && mn > 3) return arrimo(m);
  if (!rot && t === 'chapa' && s.y < .3 && mn > 2) return telhado(m);
  if (mx > 60 && s.y > 2) return;                                                                         // terreno (patamares do morro): tratado à parte
  const c = C(t, hx == null ? null : t === 'reboco' ? gasta(hx) : hx), b = dims(m); m.updateMatrixWorld(true); const e = m.matrixWorld.elements, A = [[e[0], e[1], e[2]], [e[4], e[5], e[6]], [e[8], e[9], e[10]]].map(norm), o = [e[12], e[13], e[14]]; esconde(m);
  if (!rot && s.y > 1 && mn > 1 && !low) { lados(b.x0, b.x1, b.z0, b.z1, b.y0).forEach(([F, L]) => face(t, c, F, L, b.h)); tampo(t, c, b); return; }
  hex(t, c, o, A, s.x, s.y, s.z, cl(Math.min(s.x, s.y, s.z) * .16, .003, .03));
}

/* ---------- peças de porta e tábua quebráveis (malha instanciada, em medidas de 0 a 1) ---------- */
const BG = {};
function brkGeo(k) {
  if (BG[k]) return BG[k]; const sv = BUF, lo = low; BUF = {}; low = false; const F = { O: [-.5, -.5, .5], U: X, N: Z }, c = [1, 1, 1], q = (a, b, y0, y1, n0, n1, g = 1) => fb('madeira', mul(c, g), F, a, b, y0, y1, n0, n1, 0);
  if (k === 'door') { q(0, 1, 0, 1, -.72, -.28, .8); for (const [n0, n1] of [[-1, -.72], [-.28, 0]]) { q(0, .1, 0, 1, n0, n1); q(.9, 1, 0, 1, n0, n1); q(.46, .54, .09, .93, n0, n1); for (const [a, b] of [[0, .09], [.4, .47], [.93, 1]]) q(.1, .9, a, b, n0, n1); for (const [a, b] of [[.15, .41], [.59, .85]]) for (const [y0, y1] of [[.13, .36], [.51, .89]]) q(a, b, y0, y1, n0 + (n0 < -.5 ? .1 : 0), n1 - (n0 < -.5 ? 0 : .1), .93); } }
  else { for (let i = 0; i < 6; i++) { const g = .78 + h1(i, 3) * .4; q(h1(i, 4) * .02, 1 - h1(i, 5) * .02, i / 6 + .008, (i + 1) / 6 - .008, -.72 + h1(i, 6) * .05, -.28, g); } for (const u of [.08, .84]) { q(u, u + .08, .02, .98, -.28, -.05, .8); q(u, u + .08, .02, .98, -.95, -.72, .8); } }
  const b = BUF.madeira, g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3)); const u = []; for (let i = 0; i < b.k; i++) { const nx = Math.abs(b.n[i * 3]) > .5; u.push(nx ? b.p[i * 3 + 2] * .2 : b.p[i * 3], b.p[i * 3 + 1] * 1.3); } g.setAttribute('uv', new T.Float32BufferAttribute(u, 2)); g.setIndex(b.i); g.computeBoundingSphere(); g.computeBoundingBox(); BUF = sv; low = lo; return BG[k] = g;
}

movel = miudo(movel); forro = miudo(forro); vergalhao = miudo(vergalhao);
const ARQ = G.ARQ = {
  init(e) { E = e; },
  begin(id) { BUF = {}; DT = 0; low = E.low(); ARQ.dets.length = 0; ARQ.claro = id === 'galpao' ? [17.95, 7.6, 11.95, 2.8] : null; ARQ.faixa = id === 'campo' ? 0x66705a : id === 'galpao' ? 0x8a7a4a : null; },
  dets: [],
  // a cada desenho: só os blocos de detalhe perto desta câmera
  perto(cam) { const e = cam.matrixWorld.elements, R = low ? 16 : GFX.level() === 'ultra' ? 40 : 26; for (const m of ARQ.dets) { const b = m.geometry.boundingBox, dx = Math.max(b.min.x - e[12], 0, e[12] - b.max.x), dz = Math.max(b.min.z - e[14], 0, e[14] - b.max.z); m.visible = dx * dx + dz * dz < R * R; } },
  // fecha as peças do mapa: uma malha por tipo, entregue ao mergeStatic
  flush() {
    const S = E.STATIC; for (const m of S.slice()) { if (m.userData.arq || m.userData.mdl || m.userData.rayOnly) continue; if (m.userData.ramp) { rampa(m); continue; } if (m.geometry === E.BOXG) auto(m); }
    let k = 0; for (const m of S) if (!m.userData.fora) S[k++] = m; S.length = k; ARQ.tris = {};
    if (low && ARQ.claro) for (const t in BUF) if (t !== 'luz' && t !== 'feixe') { const b = BUF[t], [x, y, z, k] = ARQ.claro; for (let i = 0; i < b.k * 3; i += 3) if (Math.abs(b.p[i]) < x && b.p[i + 1] < y && Math.abs(b.p[i + 2]) < z) { b.c[i] *= k; b.c[i + 1] *= k; b.c[i + 2] *= k; } }   // níveis leves não têm as luzes do teto: o interior clareia pela cor
    const malha = (t, b, cel) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(b.c, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(b.u, 2)); g.setIndex(b.k > 65535 ? new T.Uint32BufferAttribute(b.i, 1) : new T.Uint16BufferAttribute(b.i, 1)); ARQ.tris[t] = (ARQ.tris[t] || 0) + b.i.length / 3; const m = new T.Mesh(g, mat(t.split('|')[0])); m.userData = { noRay: true, arq: 1 }; if (cel) m.userData.cel = cel; E.MAPG.add(m); S.push(m); };
    for (const t in BUF) {
      const b = BUF[t]; if (!b.k) continue; if (!t.endsWith('|d')) { malha(t, b); continue; }
      const Q = {}, S2 = 30; for (let i = 0; i < b.i.length; i += 3) { const a = b.i[i] * 3, k = Math.floor(b.p[a] / S2) + ':' + Math.floor(b.p[a + 2] / S2), q = Q[k] || (Q[k] = { p: [], n: [], c: [], u: [], i: [], k: 0, M: new Map() }); for (let j = 0; j < 3; j++) { const v = b.i[i + j]; let w = q.M.get(v); if (w === undefined) { w = q.k++; q.M.set(v, w); const o = v * 3; q.p.push(b.p[o], b.p[o + 1], b.p[o + 2]); q.n.push(b.n[o], b.n[o + 1], b.n[o + 2]); q.c.push(b.c[o], b.c[o + 1], b.c[o + 2]); q.u.push(0, 0); } q.i.push(w); } }
      for (const k in Q) malha(t, Q[k], k);
    } BUF = {};
  },
  C, K, X, Y, Z, neg, mul, pt, h1, gasta, cube, bar, tube, face, fb, quad, decal, fdec, piso, junta, lados, dims, esconde, hex,
  parede, galpao, luminaria, lambri, predio, casario, muro, fachada, laje, forro, cunhal, caixaDagua, vergalhao, movel, entulho, estante, deck, toldo, cano, arCond, brkGeo, osb, obraGalpao, patamar, cantos, catenaria, plinto, chafariz, arco, gerador, palhoca, cerca, low: () => low
};
})(window);
