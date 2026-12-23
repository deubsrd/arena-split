/* Arena Split v16 — efeitos e sensação de tiro (window.GFX.FX).
   Carregar depois de gfx-core.js e ANTES de game.js. O game.js chama FX.init({ scene, OBS, RAYCHUNK, groundAt, som, piso, leve, tv }).

   Tudo aqui é visual: não muda dano, cadência, dispersão, velocidade nem protocolo. Anfitrião e convidado chamam as mesmas
   funções a partir dos eventos que já existiam ('sp', 'bo', 'mf', 'tr'); material e direção da superfície são achados
   localmente pela posição, por isso nada novo viaja pela rede.

     FX.clarao(tam)                 malha do clarão (1 por arma); FX.acende(malha, p, a, meu) liga, varia e apaga
     FX.disparo(p, arma, meu, W)    fumaça da boca, luz e cápsula, uma vez por tiro
     FX.impacto(pt, cor)            poeira, faísca, lasca, sangue e marca, conforme o material tocado
     FX.explosao(pos, R)            bola de fogo, fumaça, poeira e chão queimado
     FX.estilhacos(pos, n, cor, v, tam)
     FX.mola(p, dt, a, W, rl)       recuo, balanço e atraso da arma em 1ª pessoa
     FX.quadro(dt, cam, FIRES, SMOKES)   uma vez por quadro: simula e grava os vértices
     FX.coberto(x, y, z)            há laje ou telhado acima?

   Uma chamada de desenho para todas as partículas, uma para as marcas, uma para estilhaços e uma para cápsulas.
   As listas são circulares e de tamanho fixo: nenhum objeto é criado por tiro. */
(function (G) {
'use strict';
const T = G.THREE, GFX = G.GFX, R = Math.random, V3 = T.Vector3, FX = GFX.FX = {};
let C = null, Q = 1;                                             // Q: densidade por nível (0,5 baixo · 0,7 médio · 1 alto/ultra)
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, sst = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); }, rs = k => (R() - .5) * 2 * k;

/* ================= desenhos (gerados por conta, sem arquivo) ================= */
let sd = 11; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, LT = Array.from({ length: 4096 }, rnd);
const n2 = (x, y, o) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = (p, q) => LT[(p * 131 + q * 57 + o * 911 + 262144) & 4095]; return (a(i, j) * (1 - f) + a(i + 1, j) * f) * (1 - g) + (a(i, j + 1) * (1 - f) + a(i + 1, j + 1) * f) * g; };
const fbm = (x, y, o, n = 4) => { let s = 0, k = .5, w = 0; for (let i = 0; i < n; i++) { s += n2(x, y, o + i) * k; w += k; k *= .52; x *= 2.03; y *= 2.03; } return s / w; };
// quadros: 0-3 fumaça · 4-5 fogo · 6 brilho · 7 risco · 8-11 clarão · 12-13 jato · 14 terra jogada · 15 respingo.  R densidade, G luz de cima, B calor
function atlas(S) {
  const W = S * 4, D = new Uint8Array(W * W * 4);
  for (let q = 0; q < 16; q++) for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = (i + .5) / S * 2 - 1, y = (j + .5) / S * 2 - 1, r = Math.hypot(x, y), an = Math.atan2(y, x), edge = 1 - sst(.8, .98, r); let d = 0, l = .5, h = 0;
    if (q < 4) { const n = fbm(x * 2.1 + 9, y * 2.1 + 9, q * 17), m = fbm(x * 2.1 + 9, y * 2.1 + 8.62, q * 17); d = sst(.12, .72, (1 - r) * 1.2 + (n - .5) * 1.5) * edge; l = clamp(.5 + y * .28 + (n - m) * 2.2, 0, 1); }
    else if (q < 6) { const n = 1 - Math.abs(2 * fbm(x * 2 + 5, y * 1.5 + 5, q * 23) - 1), m = fbm(x * 4 + 3, y * 3 + 3, q * 31, 3); d = sst(.5, 1.15, (1 - r) * 1.15 + (n - .55) * 1.2 + (m - .5) * .5) * edge; h = d * d; l = .5; }
    else if (q === 6) { d = Math.exp(-r * r * 5) * edge; h = Math.exp(-r * r * 26); }
    else if (q === 7) { d = Math.exp(-x * x * 26) * (1 - sst(.55, 1, Math.abs(y))); h = Math.exp(-x * x * 90); }
    else if (q < 12) {      // clarão: línguas irregulares de gás em volta do cano, nunca pontas iguais
      const wx = x + (fbm(x * 2.2 + 4, y * 2.2 + 4, q * 53, 3) - .5) * 1.1, wy = y + (fbm(x * 2.2 + 8, y * 2.2 + 8, q * 59, 3) - .5) * 1.1, wr = Math.hypot(wx, wy), wa = Math.atan2(wy, wx), a = fbm(Math.cos(wa) + 7, Math.sin(wa) + 7, q * 41, 2), rad = .3 + .62 * sst(.36, .7, a), n = fbm(x * 4 + 6, y * 4 + 6, q * 13, 4);
      d = Math.exp(-Math.pow(wr / rad, 2) * 2.2) * sst(.12, .62, n + .5 * Math.exp(-r * r * 9)) * edge; d = Math.max(d, Math.exp(-r * r * 22) * .9); h = Math.exp(-r * r * 16) + d * d * .25; }
    else if (q < 14) {      // jato para a frente: base estreita, corpo rasgado
      const t = (y + 1) / 2, w = .1 + .5 * Math.sqrt(t) * (1.05 - t * .55), n = fbm(x * 3 + 4, t * 5 + 2, q * 19), la = Math.abs(x) / w + (n - .5) * 1.5;
      d = sst(1.05, .1, la) * sst(0, .05, t) * Math.pow(1 - t, 1.15) * (.5 + n); h = Math.exp(-t * 5) * sst(1, .1, Math.abs(x) / w); }
    else if (q === 14) { const t = (y + 1) / 2, k = fbm(x * 7 + 3, 2, 77, 2), al = .35 + .6 * k, n = fbm(x * 6 + 4, y * 3 + 4, 55); d = sst(1, .25, t / al) * sst(1, .4, Math.abs(x) / (.25 + t * .75)) * sst(.28, .6, n) * sst(0, .06, t); l = .35 + .4 * n; }
    else { const n = fbm(x * 5 + 4, y * 5 + 4, 91); d = sst(.45, .8, (1 - r) * .8 + (n - .4) * 1.1) * edge; l = .4 + .3 * n; }
    const o = (((q >> 2) * S + j) * W + (q & 3) * S + i) * 4; D[o] = clamp(d, 0, 1) * 255; D[o + 1] = clamp(l, 0, 1) * 255; D[o + 2] = clamp(h, 0, 1) * 255; D[o + 3] = 255;
  }
  const t = new T.DataTexture(D, W, W); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
// marcas: 0 concreto · 1 metal · 2 madeira · 3 terra/saco · 4 vidro · 5 queimado (cor em linear, alfa no A)
function marcas(S) {
  const W = S * 4, H = S * 2, D = new Uint8Array(W * H * 4);
  for (let q = 0; q < 6; q++) for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
    const x = (i + .5) / S * 2 - 1, y = (j + .5) / S * 2 - 1, r = Math.hypot(x, y), an = Math.atan2(y, x), ca = Math.cos(an) * 2 + 9, sa = Math.sin(an) * 2 + 9, nr = fbm(ca, sa, q * 29, 3), n = fbm(x * 6 + 5, y * 6 + 5, q * 37); let c = [0, 0, 0], a = 0;
    if (q === 0) { const cr = .3 + .55 * nr, bur = sst(.26, .15, r), lasca = sst(cr, cr * .72, r), rach = sst(.035, .0, Math.abs(((an * 1.5 + nr * 3) % 1.57) - .78) * r) * sst(.95, .4, r) * .5, g = .27 + .3 * n + .16 * (y - x); c = [g, g * .94, g * .85]; a = lasca * .85; if (rach > a) { c = [.05, .05, .05]; a = rach; } c = c.map(v => v * (1 - bur) + .008 * bur); a = Math.max(a, bur, sst(1, .2, r) * .22); }
    else if (q === 1) { const bur = sst(.27, .2, r), aro = sst(.42, .34, r) * (1 - bur), g = .16 + .4 * sst(-.3, .35, y - x * .4) + .2 * (n - .5); c = [g, g, g * 1.02]; a = aro * .95; const su = sst(1, .3, r) * .55 * (.5 + n); if (a < su) { c = [.02, .02, .02]; a = su; } c = c.map(v => v * (1 - bur) + .004 * bur); a = Math.max(a, bur); }
    else if (q === 2) { const rx = Math.hypot(x * 1.7, y * .75), k = .25 + .5 * fbm(x * 9 + 3, y * 1.2 + 3, 71, 3), bur = sst(.2, .12, rx), las = sst(k + .12, k * .6, rx); c = [.52, .36, .2].map(v => v * (.55 + .7 * n)); a = las * .85; c = c.map(v => v * (1 - bur) + .008 * bur); a = Math.max(a, bur, sst(.9, .2, r) * .2); }
    else if (q === 3) { const k = .45 + .45 * nr; c = [.05, .038, .026].map(v => v * (.6 + n)); a = sst(k, k * .2, r) * .75; }
    else if (q === 4) { const ra = Math.pow(Math.abs(Math.sin(an * 5 + nr * 5)), 40) * sst(1, .1, r), an2 = sst(.05, 0, Math.abs(r - .38 - .1 * nr)) * .5, bur = sst(.14, .1, r); c = [.75, .8, .82]; a = Math.max(ra * .8, an2, sst(.3, .1, r) * .7); c = c.map(v => v * (1 - bur) + .02 * bur); a = Math.max(a, bur); }
    else { const k = .55 + .45 * nr; c = [.014, .012, .011]; a = sst(k, k * .15, r) * (.5 + .55 * n) * .9; }
    a *= 1 - sst(.9, 1, r); const o = (((q >> 2) * S + j) * W + (q & 3) * S + i) * 4; D[o] = clamp(c[0], 0, 1) * 255; D[o + 1] = clamp(c[1], 0, 1) * 255; D[o + 2] = clamp(c[2], 0, 1) * 255; D[o + 3] = clamp(a, 0, 1) * 255;
  }
  const t = new T.DataTexture(D, W, H); t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}

/* ================= partículas: placas viradas para a câmera, um desenho só =================
   Mistura pré-multiplicada: a mesma chamada desenha fumaça (cobre) e fogo (soma). Ordenadas do fundo para a frente. */
const FINAL = `
	#include <tonemapping_fragment>
	#include <encodings_fragment>`;
const U = { map: { value: null }, fogR: { value: new T.Vector2(60, 160) }, fogC: { value: new T.Color() }, expo: { value: 1 } };
const PVERT = `attribute vec4 iP, iC, iM, iV; uniform vec2 fogR; varying vec2 vU; varying vec4 vC; varying vec3 vK; varying vec3 vN; varying vec2 vT;
void main() {
	vec4 mv = viewMatrix * vec4( iP.xyz, 1. ); float c = cos( iM.x ), s = sin( iM.x ); vec2 o = mat2( c, s, -s, c ) * position.xy * iP.w; vec3 d = mat3( viewMatrix ) * iV.xyz;
	if ( dot( iV.xyz, iV.xyz ) > 1e-6 ) { float L = length( d.xy ); vec2 e = L > 1e-4 ? d.xy / L : vec2( 0., 1. ); o = e * position.y * ( L + iP.w ) + vec2( -e.y, e.x ) * position.x * iP.w; }
	float dist = -mv.z; mv.xy += o; gl_Position = projectionMatrix * mv;
	float wy = iP.y + dot( viewMatrix[ 1 ].xyz, vec3( o, 0. ) );
	vC = iC; vU = position.xy + .5; vT = vec2( mod( iM.y, 4. ), floor( iM.y / 4. ) );
	vK = vec3( iM.z, iV.w < -90. ? 1. : ( wy - iV.w ) / ( .3 * iP.w + .02 ), smoothstep( fogR.x, fogR.y, dist ) );
	vC.a *= smoothstep( .12, .35 + .3 * min( iP.w, 1. ), dist );
	// perto do olho, partícula de tiro abre um furo em volta da mira
	vN = vec3( gl_Position.xy / max( gl_Position.w, 1e-3 ) * vec2( projectionMatrix[ 1 ][ 1 ] / projectionMatrix[ 0 ][ 0 ], 1. ), iM.w * ( 1. - smoothstep( 1.6, 3., dist ) ) );
}`;
const PFRAG = `uniform sampler2D map; uniform vec3 fogC; uniform float expo; varying vec2 vU; varying vec4 vC; varying vec3 vK; varying vec3 vN; varying vec2 vT;
void main() {
	vec4 t = texture2D( map, ( vT + clamp( vU, .01, .99 ) ) * .25 ); float a = vC.a * smoothstep( ( 1. - vC.a ) * .3, 1., t.r + .12 * vC.a ) * smoothstep( 0., 1., vK.y );
	a *= mix( 1., smoothstep( .07, .24, length( vN.xy ) ), vN.z ); if ( a < .004 ) discard;
	vec3 s = vC.rgb * mix( .55, 1.2, t.g ), f = vC.rgb * mix( vec3( 1., .42, .13 ), vec3( 1.5, 1.25, .8 ), t.b ), c = mix( mix( s, fogC, vK.z ), f, vK.x );
	gl_FragColor = vec4( c, 1. );${FINAL}
	gl_FragColor = vec4( gl_FragColor.rgb * a, a * ( 1. - vK.x ) ) * ( 1. - vK.z * vK.x );
}`;
const PRE = { transparent: true, depthWrite: false, fog: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor, blendEquation: T.AddEquation };
// campos: 0-2 pos · 3-5 vel · 6 tam ini · 7 tam fim · 8 giro · 9 vel giro · 10 idade · 11 vida · 12-14 cor · 15 alfa · 16 soma · 17 quadro · 18 arrasto · 19 gravidade · 20 piso · 21 risco · 22 fura mira · 23 entrada · 24 quica
const N = 25; let MAX = 0, EXT = 0, P = null, pi = 0, nx = 0, PG = null, PM = null, A = null, ord = null, key = null, cnt = null, bk = null;
const p0 = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: .1, s1: .1, rot: 0, vr: 0, vida: .5, r: 1, g: 1, b: 1, a: 1, soma: 0, q: 0, arr: 0, grav: 0, piso: -99, risco: 0, fura: 0, ent: 0, quica: 0 }, W0 = Object.assign({}, p0);
function poe(slot) { const o = slot * N, w = W0; P[o] = w.x; P[o + 1] = w.y; P[o + 2] = w.z; P[o + 3] = w.vx; P[o + 4] = w.vy; P[o + 5] = w.vz; P[o + 6] = w.s0; P[o + 7] = w.s1; P[o + 8] = w.rot; P[o + 9] = w.vr; P[o + 10] = 0; P[o + 11] = w.vida; P[o + 12] = w.r; P[o + 13] = w.g; P[o + 14] = w.b; P[o + 15] = w.a; P[o + 16] = w.soma; P[o + 17] = w.q; P[o + 18] = w.arr; P[o + 19] = w.grav; P[o + 20] = w.piso; P[o + 21] = w.risco; P[o + 22] = w.fura; P[o + 23] = w.ent; P[o + 24] = w.quica; }
const nova = () => Object.assign(W0, p0);
const emite = () => { poe(pi); pi = (pi + 1) % MAX; };
// partícula calculada na hora (cortina de fumaça): vale só este quadro
const extra = () => { if (nx < EXT) { poe(MAX + nx); nx++; } };
const cor = (c, l) => { W0.r = c[0] * l[0]; W0.g = c[1] * l[1]; W0.b = c[2] * l[2]; };

/* ================= luz do lugar, para a fumaça não brilhar no escuro ================= */
const LZ = [1, 1, 1], ESC = [1, 1, 1];
FX.coberto = (x, y, z) => { const O = C.OBS; for (let i = 0; i < O.length; i++) { const o = O[i]; if (!o.off && x > o.x0 && x < o.x1 && z > o.z0 && z < o.z1 && o.b > y + 1.5) return true; } return false; };
function luz(x, y, z) {
  const h = C.hemi, s = C.sun, dentro = FX.coberto(x, y, z), F = GFX.uniforms.gFloor.value, k = dentro ? .12 : 1, m = dentro ? .55 : 0;
  LZ[0] = (h.color.r * .85 + s.color.r * .55) * k + F.x * m; LZ[1] = (h.color.g * .85 + s.color.g * .55) * k + F.y * m; LZ[2] = (h.color.b * .85 + s.color.b * .55) * k + F.z * m;
  const c = LZ[0] * .3 + LZ[1] * .59 + LZ[2] * .11; for (let i = 0; i < 3; i++) LZ[i] = LZ[i] * .3 + c * .7; return LZ;      // poeira espalha luz de todo lado: quase sem a cor do céu
}
// brilho próprio: divide pela exposição do mapa, para o fogo ter a mesma força de dia e de noite
const br = k => k / Math.max(.3, GFX.exposure);

/* ================= superfície tocada: material e direção ================= */
const KT = { concreto: 0, concreto_piso: 0, asfalto: 0, reboco: 0, tijolo: 0, bloco: 0, telha: 0, osb: 2, madeira: 2, casca: 2, chapa: 1, metal_pintado: 1, aco: 1, ferrugem: 1, terra: 3, lama: 3, areia: 3, grama: 3, folha: 3, tecido: 3, borracha: 3, polimero: 2, vidro: 4, neve: 5 };
FX.TIPO = new Map();                                            // material -> tipo, para os que não têm nome no contrato (o game.js preenche)
FX.tipoDe = m => { const k = FX.TIPO.get(m); return k !== undefined ? k : m && m.tg && KT[m.tg.t] !== undefined ? KT[m.tg.t] : 255; };
const SUP = { k: 0, n: new V3(), d: 0, achou: false };
function superficie(p) {
  const x = p.x, y = p.y, z = p.z; let bd = .05, L = C.RAYCHUNK; SUP.achou = false; SUP.k = 255;
  for (let c = 0; c < L.length; c++) {
    const m = L[c], g = m.geometry, B = g.boundingBox; if (!B || x < B.min.x - .05 || x > B.max.x + .05 || y < B.min.y - .05 || y > B.max.y + .05 || z < B.min.z - .05 || z > B.max.z + .05) continue;
    const a = g.attributes.position.array, K = m.userData.fxk;
    for (let i = 0, n = a.length; i < n; i += 9) {
      const ay = a[i + 1], by = a[i + 4], cy = a[i + 7]; if (ay > y + .05 && by > y + .05 && cy > y + .05 || ay < y - .05 && by < y - .05 && cy < y - .05) continue;
      const ax = a[i], bx = a[i + 3], cx = a[i + 6]; if (ax > x + .05 && bx > x + .05 && cx > x + .05 || ax < x - .05 && bx < x - .05 && cx < x - .05) continue;
      const az = a[i + 2], bz = a[i + 5], cz = a[i + 8]; if (az > z + .05 && bz > z + .05 && cz > z + .05 || az < z - .05 && bz < z - .05 && cz < z - .05) continue;
      const ux = bx - ax, uy = by - ay, uz = bz - az, vx = cx - ax, vy = cy - ay, vz = cz - az; let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-9) continue; nx /= l; ny /= l; nz /= l;
      const px = x - ax, py = y - ay, pz = z - az, d = Math.abs(px * nx + py * ny + pz * nz); if (d >= bd) continue;
      // dentro do triângulo (com folga de 3 cm)
      const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz, wu = px * ux + py * uy + pz * uz, wv = px * vx + py * vy + pz * vz, D = uv * uv - uu * vv, s = (uv * wv - vv * wu) / D, t = (uv * wu - uu * wv) / D; if (s < -.05 || t < -.05 || s + t > 1.05) continue;
      bd = d; SUP.achou = true; SUP.n.set(nx, ny, nz); SUP.k = K ? K[i / 9] : 255;
    }
  }
  if (SUP.achou && SUP.k === 255) { SUP.k = 0; const O = C.OBS; for (let i = 0; i < O.length; i++) { const o = O[i]; if (o.snd && x > o.x0 - .06 && x < o.x1 + .06 && z > o.z0 - .06 && z < o.z1 + .06 && y > o.b - .06 && y < o.t + .06) { SUP.k = o.snd === 'wood' ? 2 : 1; break; } } }
  if (!SUP.achou && Math.abs(y - C.groundAt(x, y + .1, z)) < .06) { SUP.achou = true; SUP.n.set(0, 1, 0); SUP.k = C.piso(x, z); }
  // a face pode estar enrolada ao contrário: a direção boa é a que aponta para quem está olhando
  if (SUP.achou && C.cam) { const e = C.cam.matrixWorld.elements; if ((e[12] - x) * SUP.n.x + (e[13] - y) * SUP.n.y + (e[14] - z) * SUP.n.z < 0 && Math.abs(SUP.n.y) < .99) SUP.n.negate(); else if (SUP.n.y < -.99 && y < 1) SUP.n.negate(); }
  return SUP;
}
FX.superficie = superficie;

/* ================= marcas de bala: lista circular ================= */
let DM = 0, di = 0, dn = 0, DA = null, DG = null, DMESH = null;
const DVERT = `attribute vec4 dA, dB, dC; uniform vec2 fogR; varying vec2 vU, vT; varying vec4 vC; varying float vF;
void main() {
	vec3 n = dB.xyz, t = normalize( abs( n.y ) > .9 ? vec3( 1., 0., 0. ) : cross( vec3( 0., 1., 0. ), n ) ), b = cross( n, t ); float c = cos( dB.w ), s = sin( dB.w ); vec2 q = mat2( c, s, -s, c ) * position.xy * dA.w;
	vec4 mv = viewMatrix * vec4( dA.xyz + n * .006 + t * q.x + b * q.y, 1. ); gl_Position = projectionMatrix * mv; float d = -mv.z; gl_Position.z -= .00035 * gl_Position.w * min( 1., d / 20. );
	vU = position.xy + .5; vT = vec2( mod( dC.x, 4. ), floor( dC.x / 4. ) ); vC = vec4( dC.yzw, 1. ); vF = 1. - smoothstep( fogR.x, fogR.y, d );
}`, DFRAG = `uniform sampler2D map; varying vec2 vU, vT; varying vec4 vC; varying float vF;
void main() { vec4 t = texture2D( map, ( vT + clamp( vU, .01, .99 ) ) * vec2( .25, .5 ) ); if ( t.a < .01 ) discard; gl_FragColor = vec4( t.rgb * vC.rgb, 1. );${FINAL}
	gl_FragColor.a = t.a * vF; }`;
FX.marca = (p, n, q, tam, l) => {
  const o = di * 4; DA[0].array.set([p.x, p.y, p.z, tam], o); DA[1].array.set([n.x, n.y, n.z, q === 2 ? 0 : R() * 6.28], o); DA[2].array.set([q, l[0], l[1], l[2]], o);
  di = (di + 1) % DM; dn = Math.min(DM, dn + 1); DG.instanceCount = dn; DA.forEach(a => { a.needsUpdate = true; }); DMESH.visible = true;
};
// troca de mapa ou de partida: nada fica pendurado no ar
FX.limpa = () => { if (!C) return; di = dn = 0; DG.instanceCount = 0; DMESH.visible = false; for (let i = 0; i < MAX; i++) P[i * N + 10] = P[i * N + 11] = 0; EST.forEach(d => { d.t = 0; }); CAP.forEach(d => { d.t = 0; }); };

/* ================= impacto ================= */
const COR = [[.62, .60, .56], [.5, .5, .5], [.5, .36, .22], [.36, .27, .18], [.7, .76, .78], [.9, .92, .95]], _p = new V3(), _n = new V3(0, 1, 0);
const poeira = (p, n, c, l, qt, tam, alfa, vel, vida) => { for (let i = 0; i < qt; i++) { const w = nova(), v = vel * (.4 + R() * .9); w.x = p.x + n.x * .03; w.y = p.y + n.y * .03; w.z = p.z + n.z * .03; w.vx = n.x * v + rs(vel * .35); w.vy = n.y * v + rs(vel * .35) + .12; w.vz = n.z * v + rs(vel * .35); w.s0 = tam * .22; w.s1 = tam * (.8 + R() * .7); w.rot = R() * 6.28; w.vr = rs(1.2); w.vida = vida * (.7 + R() * .6); w.a = alfa; w.q = R() * 4 | 0; w.arr = 5; cor(c, l); w.ent = .02; emite(); } };
const graos = (p, n, c, l, qt, tam, vel, q = 6) => { for (let i = 0; i < qt; i++) { const w = nova(), v = vel * (.35 + R()); w.x = p.x; w.y = p.y; w.z = p.z; w.vx = n.x * v + rs(vel * .55); w.vy = n.y * v + R() * vel * .5; w.vz = n.z * v + rs(vel * .55); w.s0 = tam * (.5 + R()); w.s1 = w.s0; w.vida = .3 + R() * .35; w.a = .95; w.q = q; w.grav = 9; cor(c, l); emite(); } };
const faiscas = (p, n, qt, vel, vida = .28) => { for (let i = 0; i < qt; i++) { const w = nova(), v = vel * (.3 + R()); w.x = p.x; w.y = p.y; w.z = p.z; w.vx = n.x * v + rs(vel * .6); w.vy = n.y * v + rs(vel * .5) + vel * .15; w.vz = n.z * v + rs(vel * .6); w.s0 = .016; w.s1 = .008; w.vida = vida * (.4 + R()); w.a = 1; w.q = 7; w.soma = 1; w.risco = .022; w.grav = 9; w.arr = 1.5; const k = br(5); w.r = k; w.g = k; w.b = k; emite(); } };
const brilho = (p, tam, vida, k, fura = 0) => { const w = nova(); w.x = p.x; w.y = p.y; w.z = p.z; w.s0 = tam; w.s1 = tam * .8; w.vida = vida; w.a = .8; w.q = 6; w.soma = 1; w.r = w.g = w.b = br(k); w.fura = fura; emite(); };
const SANG = 0xb0121a, ZUMB = 0x3f6b1c, VIDR = 0xbfeeff, FOGT = 0xffaa33, DRON = 0xffcc55, _c = new T.Color(), cc = [0, 0, 0];
FX.impacto = (pt, col) => {
  if (!C) return; const longe = C.cam ? C.cam.getWorldPosition(_p).distanceTo(pt) : 10, k = Q * (longe > 40 ? .5 : 1), q = n => Math.max(1, Math.round(n * k)); _p.copy(pt);
  if (col === FOGT) {      // rastro do foguete e drone caindo
    const l = luz(pt.x, pt.y, pt.z); brilho(pt, .5, .07, 3); poeira(pt, _n.set(0, .3, 0), [.7, .7, .7], l, 1, 1.1, .5, .6, 1.1); return; }
  const l = luz(pt.x, pt.y, pt.z); LZ2[0] = l[0]; LZ2[1] = l[1]; LZ2[2] = l[2];
  // direção para quem olha: serve para alvos sem parede (gente, caixote, drone)
  if (C.cam) { C.cam.getWorldPosition(_n).sub(pt); _n.y *= .4; _n.normalize(); } else _n.set(0, 1, 0);
  if (col === SANG || col === ZUMB) { const c = col === SANG ? [.22, .012, .012] : [.12, .17, .03]; for (let i = 0; i < q(2); i++) { const w = nova(); w.x = pt.x; w.y = pt.y; w.z = pt.z; w.vx = rs(.5) + _n.x * .4; w.vy = rs(.3); w.vz = rs(.5) + _n.z * .4; w.s0 = .07; w.s1 = .26 + R() * .12; w.rot = R() * 6.28; w.vida = .22 + R() * .12; w.a = .6; w.q = 15; w.arr = 4; cor(c, LZ2); emite(); } graos(pt, _n, c, LZ2, q(3), .022, 1.4); return; }
  if (col === DRON) { faiscas(pt, _n, q(7), 4); poeira(pt, _n, [.25, .25, .25], LZ2, 1, .3, .3, .5, .5); return; }
  if (col === VIDR) { graos(pt, _n, [.8, .95, 1], LZ2, q(6), .03, 2.6, 6); brilho(pt, .16, .05, .8); return; }
  if (col) { _c.setHex(col); cc[0] = _c.r; cc[1] = _c.g; cc[2] = _c.b; poeira(pt, _n, cc, LZ2, q(2), .4, .35, 1, .5); graos(pt, _n, cc, LZ2, q(4), .03, 2.6); return; }
  const S = superficie(pt);
  if (!S.achou) { faiscas(pt, _n, q(6), 3.4); brilho(pt, .14, .04, 2); return; }       // barril, drone, objeto móvel: metal, sem marca (ela ficaria no ar)
  const n = _n.copy(S.n), t = S.k, c = COR[t] || COR[0];
  if (t === 1) { faiscas(pt, n, q(8), 4.2); brilho(pt, .16, .045, 2.2); poeira(pt, n, c, LZ2, 1, .28, .22, .5, .45); FX.marca(pt, n, 1, .11 + R() * .03, LZ2); }
  else if (t === 2) { poeira(pt, n, c, LZ2, q(2), .42, .34, 1, .55); graos(pt, n, [.45, .3, .16], LZ2, q(5), .028, 2.4); FX.marca(pt, n, 2, .18 + R() * .07, LZ2); }
  else if (t === 3 || t === 5) { poeira(pt, n, c, LZ2, q(3), .6, t === 5 ? .6 : .5, 1.5, .7); graos(pt, n, c, LZ2, q(6), .032, 3); if (n.y > .7) { const w = nova(); w.x = pt.x; w.y = pt.y + .16; w.z = pt.z; w.s0 = .22; w.s1 = .62; w.vy = .5; w.vida = .3; w.a = .75; w.q = 14; cor(c, LZ2); emite(); } FX.marca(pt, n, 3, .18 + R() * .08, LZ2); }
  else if (t === 4) { graos(pt, n, [.8, .9, .95], LZ2, q(7), .024, 2.8); FX.marca(pt, n, 4, .3 + R() * .1, LZ2); }
  else { poeira(pt, n, c, LZ2, q(3), .55, .42, 1.3, .65); graos(pt, n, [.42, .4, .37], LZ2, q(5), .024, 2.8); if (R() < .25) faiscas(pt, n, 2, 2.6, .14); FX.marca(pt, n, 0, .19 + R() * .09, LZ2); }
};
const LZ2 = [1, 1, 1];

/* ================= explosão e fogo ================= */
FX.explosao = (pos, tam) => {
  if (!C) return; const l = luz(pos.x, pos.y, pos.z), g = C.groundAt(pos.x, pos.y + .5, pos.z), k = tam / 6; LZ2[0] = l[0]; LZ2[1] = l[1]; LZ2[2] = l[2]; const q = n => Math.max(2, Math.round(n * Q));
  brilho(pos, tam * 1.5, .09, 5);
  for (let i = 0; i < q(14); i++) { const w = nova(), a = R() * 6.28, e = R() * 1.3, v = (3 + R() * 5) * k; w.x = pos.x + rs(.3); w.y = pos.y + .2; w.z = pos.z + rs(.3); w.vx = Math.cos(a) * Math.cos(e) * v; w.vy = Math.sin(e) * v + 1; w.vz = Math.sin(a) * Math.cos(e) * v; w.s0 = .7 * k; w.s1 = (2 + R() * 1.3) * k; w.rot = R() * 6.28; w.vr = rs(2); w.vida = .22 + R() * .28; w.a = 1; w.q = 4 + (R() * 2 | 0); w.soma = .85; w.arr = 5; w.r = br(2.4); w.g = br(1.35); w.b = br(.7); w.piso = g; emite(); }
  for (let i = 0; i < q(14); i++) { const w = nova(), a = R() * 6.28, v = (1 + R() * 2.6) * k; w.x = pos.x + rs(.5) * k; w.y = pos.y + .3 + R() * .6; w.z = pos.z + rs(.5) * k; w.vx = Math.cos(a) * v; w.vy = 1.2 + R() * 2.4; w.vz = Math.sin(a) * v; w.s0 = .9 * k; w.s1 = (2.8 + R() * 1.8) * k; w.rot = R() * 6.28; w.vr = rs(.5); w.vida = 1.3 + R() * 1.5; w.a = .72; w.q = R() * 4 | 0; w.arr = 1.6; w.ent = .12; w.piso = g; const s = .07 + R() * .12; cor([s * 1.1, s, s * .92], LZ2); emite(); }
  for (let i = 0; i < q(12); i++) { const w = nova(), a = i / q(12) * 6.28 + rs(.2), v = (5 + R() * 3) * k; w.x = pos.x; w.y = g + .25; w.z = pos.z; w.vx = Math.cos(a) * v; w.vy = .3 + R() * .6; w.vz = Math.sin(a) * v; w.s0 = .5 * k; w.s1 = 2.1 * k; w.rot = R() * 6.28; w.vida = .8 + R() * .7; w.a = .42; w.q = R() * 4 | 0; w.arr = 4; w.piso = g; cor([.55, .48, .4], LZ2); emite(); }
  faiscas(pos, _n.set(0, .6, 0), q(18), 9 * k, .6);
  if (pos.y - g < 1.6) { _p.set(pos.x, g, pos.z); _n.set(0, 1, 0); FX.marca(_p, _n, 5, tam * .62, LZ2); }
};
let fogoT = 0;
function fogos(dt, L) {      // molotov: labaredas nascem sem parar enquanto o fogo durar (anfitrião e convidado têm a mesma lista)
  fogoT += dt; const passo = .008 / Q; let n = Math.min(9, Math.floor(fogoT / passo)); fogoT -= n * passo; if (fogoT > passo) fogoT = 0;
  for (const F of L) { if (F.t <= 0) continue; const k = Math.min(1, F.t / 1.2), l = luz(F.pos.x, F.pos.y, F.pos.z); { const w = nova(); w.x = F.pos.x; w.y = F.pos.y + .35; w.z = F.pos.z; w.s0 = w.s1 = F.R * 2.6; w.vida = 1; w.a = .22 * k; w.q = 6; w.soma = 1; w.r = br(.9); w.g = br(.5); w.b = br(.25); extra(); }
    for (let i = 0; i < n; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * F.R * .92, x = F.pos.x + Math.cos(a) * d, z = F.pos.z + Math.sin(a) * d, w = nova(), c = 1 - d / F.R * .5; w.x = x; w.y = F.pos.y + .12; w.z = z; w.vx = rs(.25); w.vy = (1.1 + R() * 1.3) * c; w.vz = rs(.25); w.s0 = (.85 + R() * .6) * k; w.s1 = .35; w.risco = .4 * k; w.rot = rs(.5); w.vr = rs(1.4); w.vida = (.4 + R() * .4) * c + .1; w.a = 1; w.q = 4 + (R() * 2 | 0); w.soma = .9; w.ent = .08; w.piso = F.pos.y - .12; w.r = br(1.5); w.g = br(.82); w.b = br(.4); emite();
      if (R() < .1) { const w2 = nova(); w2.x = x; w2.y = F.pos.y + 1; w2.z = z; w2.vx = rs(.3); w2.vy = 1.5 + R(); w2.vz = rs(.3); w2.s0 = .4; w2.s1 = 1.7; w2.rot = R() * 6.28; w2.vr = rs(.6); w2.vida = 1.3 + R() * .8; w2.a = .3; w2.q = R() * 4 | 0; w2.ent = .3; cor([.1, .095, .09], l); emite(); } } }
}
/* cortina de fumaça: tão fechada quanto a regra do jogo (smokeBlocks), em qualquer nível, para ninguém ver através dela */
function cortinas(L, t) {
  for (let s = 0; s < L.length; s++) { const S = L[s]; if (S.t <= 0) continue; const age = 13 - S.t, grow = Math.min(1, age / 1.6), g = 1 - (1 - grow) * (1 - grow), fade = Math.min(1, S.t / 2.5), l = luz(S.pos.x, S.pos.y, S.pos.z), n = (EXT - 4) / L.length | 0;
    for (let i = 0; i < n; i++) { const u = (i + .5) / n, a = i * 2.39996 + s, w = nova(), r = Math.pow(u, .62) * 3.6 * g, alt = (i * .618034 + .15) % 1, h = LT[i * 7 + s & 4095], giro = t * .05 * (h - .5);
      w.x = S.pos.x + Math.cos(a + giro) * r; w.z = S.pos.z + Math.sin(a + giro) * r; w.y = S.pos.y + .75 + alt * 2.9 * (1 - u * .5) * g + Math.sin(t * .6 + i) * .12; w.s0 = w.s1 = (n > 30 ? 2.7 : n > 20 ? 3.2 : 3.5) * (.85 + h * .35) * (.3 + .7 * g); w.rot = h * 6.28 + t * .07 * (i % 2 ? 1 : -1); w.vida = 1; w.a = .97 * fade; w.q = i % 4; w.piso = S.pos.y - 1.1; const c = .66 + .12 * h; cor([c, c, c * 1.01], l); extra(); } }
}

/* ================= estilhaços e cápsulas: malhas repetidas ================= */
const EST = [], CAP = []; let em = null, cm = null, ei = 0, ci = 0; const _m = new T.Matrix4(), _q = new T.Quaternion(), _e = new T.Euler(), _s = new V3();
function caco() {      // lasca irregular em vez de cubo
  const g = new T.IcosahedronGeometry(.62, 0), a = g.attributes.position, h = {}; for (let i = 0; i < a.count; i++) { const k = [a.getX(i), a.getY(i), a.getZ(i)].map(v => v.toFixed(3)).join(), f = h[k] || (h[k] = .55 + rnd() * .75); a.setXYZ(i, a.getX(i) * f, a.getY(i) * f, a.getZ(i) * f); } g.deleteAttribute('uv'); g.computeVertexNormals(); return g;
}
const inst = (g, m, n) => { const I = new T.InstancedMesh(g, m, n); I.instanceMatrix.setUsage(T.DynamicDrawUsage); I.setColorAt(0, _c.setRGB(1, 1, 1)); I.count = 0; I.visible = false; I.frustumCulled = false; I.raycast = () => { }; I.receiveShadow = true; C.scene.add(I); return I; };
FX.estilhacos = (pos, n, hex, vel, tam) => {
  if (!C) return; for (let i = 0; i < n; i++) { const d = EST[ei++ % EST.length]; d.p.set(pos.x + rs(.3), pos.y + R() * .5, pos.z + rs(.3)); d.v.set(rs(.5) * vel, R() * vel * .8 + 2, rs(.5) * vel); d.w.set(rs(6), rs(6), rs(6)); d.r.set(R() * 6, R() * 6, R() * 6); d.c.setHex(hex).multiplyScalar(.7 + R() * .5); d.s.set(tam[0] * (.5 + R()), tam[1] * (.5 + R()), tam[2] * (.5 + R())); d.t = 3 + R() * 1.5; d.para = false; }
};
const LAT = new T.Color(0xc99a4a), VERM = new T.Color(0x9c2a1c);
// geo: 0 pistola · 1 fuzil · 2 cartucho. Medidas reais aproximadas (diâmetro, comprimento)
const CART = [[.0098, .019], [.0098, .045], [.02, .062]];
function capsula(x, y, z, vx, vy, vz, tipo) {
  const d = CAP[ci++ % CAP.length]; d.p.set(x, y, z); d.v.set(vx, vy, vz); d.w.set(rs(22), rs(10), rs(22)); d.r.set(1.57, 0, 0); d.s.set(CART[tipo][0], CART[tipo][1], CART[tipo][0]); d.c.copy(tipo === 2 ? VERM : LAT); d.t = 4; d.para = false; d.som = true; d.ch = C.groundAt(x + vx * .45, y, z + vz * .45) + CART[tipo][0] * .5;
}
function corpos(L, I, dt, half, cap) {
  let n = 0; for (let i = 0; i < L.length; i++) { const d = L[i]; if (d.t <= 0) continue; d.t -= dt;
    if (!d.para) { d.v.y -= (cap ? 9.8 : 20) * dt; d.p.addScaledVector(d.v, dt); const g = cap ? d.ch : C.groundAt(d.p.x, d.p.y, d.p.z) + .04;
      if (d.p.y < g) { d.p.y = g; d.v.y *= -.35; d.v.x *= .55; d.v.z *= .55; d.w.multiplyScalar(.5); if (cap && d.som) { d.som = false; C.som('capsula', d.p); } if (Math.abs(d.v.y) < .5 && Math.hypot(d.v.x, d.v.z) < .3) { d.para = true; if (cap) { d.r.x = 1.57; d.r.z = 0; } } }
      if (Math.abs(d.p.x) > half) { d.v.x *= -.4; d.p.x = Math.sign(d.p.x) * half; } if (Math.abs(d.p.z) > half) { d.v.z *= -.4; d.p.z = Math.sign(d.p.z) * half; }
      d.r.x += d.w.x * dt; d.r.y += d.w.y * dt; d.r.z += d.w.z * dt; }
    if (d.t <= 0) continue; const k = Math.min(1, d.t / .5); _m.compose(d.p, _q.setFromEuler(_e.set(d.r.x, d.r.y, d.r.z)), _s.copy(d.s).multiplyScalar(k)); I.setMatrixAt(n, _m); I.setColorAt(n, d.c); n++; }
  I.count = n; I.visible = n > 0; if (n) { I.instanceMatrix.needsUpdate = true; I.instanceColor.needsUpdate = true; }
}

/* ================= clarão =================
   Duas partes: uma mancha irregular de gás virada para a câmera e um jato rasgado na direção do cano. Quatro desenhos, giro e
   tamanho sorteados a cada tiro. Na própria arma, um furo em volta do centro da tela garante que a mira nunca é coberta. */
let FG = null, FM = null;
const FVERT = `attribute float parte; uniform float tam, giro, jato; uniform vec2 quad; varying vec2 vU, vT, vN; varying float vJ;
void main() {
	vec4 mv; vJ = parte; float e = length( modelMatrix[ 0 ].xyz );
	if ( parte < .5 ) { float c = cos( giro ), s = sin( giro ); mv = modelViewMatrix * vec4( 0., 0., -.02, 1. ); mv.xy += mat2( c, s, -s, c ) * position.xy * tam * e; mv.z += .01; vT = vec2( mod( quad.x, 4. ), 2. ); }
	else { mv = modelViewMatrix * vec4( position.xy * tam * .62, position.z * tam * jato, 1. ); vT = vec2( quad.y, 3. ); }
	gl_Position = projectionMatrix * mv; vU = uv; vN = gl_Position.xy / max( gl_Position.w, 1e-3 ) * vec2( projectionMatrix[ 1 ][ 1 ] / projectionMatrix[ 0 ][ 0 ], 1. );
}`, FFRAG = `uniform sampler2D map; uniform float forca, furo; varying vec2 vU, vT, vN; varying float vJ;
void main() {
	vec4 t = texture2D( map, ( vT + clamp( vU, .01, .99 ) ) * .25 ); float a = t.r * ( vJ < .5 ? 1. : .75 ) * min( forca, 1. ); if ( furo > 0. ) a *= smoothstep( furo, furo * 2.6, length( vN ) ); if ( a < .004 ) discard;
	vec3 c = mix( vec3( 1., .36, .09 ), vec3( 1.7, 1.35, .85 ), clamp( t.b * 1.3 + t.r * .25, 0., 1. ) ) * forca * 2.;
	gl_FragColor = vec4( c, 1. );${FINAL}
	gl_FragColor = vec4( gl_FragColor.rgb * a, a * .25 );
}`;
FX.clarao = tam => {
  if (!FG) {
    const pos = [], uv = [], pt = [], ix = [], put = (v, u, k) => { const b = pos.length / 3; v.forEach(q => pos.push(...q)); u.forEach(q => uv.push(...q)); for (let i = 0; i < 4; i++) pt.push(k); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }, q = [[0, 0], [1, 0], [1, 1], [0, 1]];
    put([[-.5, -.5, 0], [.5, -.5, 0], [.5, .5, 0], [-.5, .5, 0]], q, 0); [0, 1.05, 2.1].forEach(a => { const c = Math.cos(a) * .5, s = Math.sin(a) * .5; put([[-c, -s, 0], [c, s, 0], [c, s, -1], [-c, -s, -1]], q, 1); });
    FG = new T.BufferGeometry(); FG.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); FG.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); FG.setAttribute('parte', new T.Float32BufferAttribute(pt, 1)); FG.setIndex(ix); FG.boundingSphere = new T.Sphere(new V3(), 1.5);
    FM = new T.ShaderMaterial(Object.assign({ vertexShader: FVERT, fragmentShader: FFRAG, side: T.DoubleSide, uniforms: { map: U.map, tam: { value: 1 }, giro: { value: 0 }, jato: { value: 1 }, quad: { value: new T.Vector2() }, forca: { value: 1 }, furo: { value: 0 } } }, PRE));
  }
  const m = new T.Mesh(FG, FM), d = m.userData; Object.assign(d, { s: tam, tam, giro: 0, jato: 1.4, q0: 0, q1: 0, forca: 1, furo: 0, n: -1 }); m.visible = false; m.raycast = () => { }; m.castShadow = m.receiveShadow = false; m.renderOrder = 3;
  m.onBeforeRender = () => { const u = FM.uniforms; u.tam.value = d.tam; u.giro.value = d.giro; u.jato.value = d.jato; u.quad.value.set(d.q0, d.q1); u.forca.value = d.forca; u.furo.value = d.furo; FM.uniformsNeedUpdate = true; };
  return m;
};
// potência do clarão por arma (1 = fuzil); com silenciador quase some
const FORCA = { pistol: .6, revolver: .95, smg: .7, vetor: .65, mpistol: .6, deagle: 1.2, duplas: .6, shotgun: 1.45, auto12: 1.3, sniper: 1.4, pesada: 1.7, dmr: 1.15, fal: 1.2, ak: 1.12, lmg: 1.1, rotativa: 1, launcher: .7, rpg: 1.8, besta: 0 };
FX.acende = (f, p, a, meu, W) => {
  const d = f.userData, n = p.tiroN || 0, id = W && W.id || p.cur, k = FORCA[id] === undefined ? 1 : FORCA[id], lig = p.flashT > 0 && k > 0; f.visible = lig; if (!lig) { d.n = n; return; }
  if (d.n !== n || d.n < 0) { d.n = n; d.giro = R() * 6.28; d.q0 = R() * 4 | 0; d.q1 = R() * 2 | 0; d.sorte = .8 + R() * .45; }
  const sil = W && W.silent ? .22 : 1; d.tam = d.s * d.sorte * k * (.5 + .5 * sil) * (meu ? 1.5 - .35 * a : 1.25); d.jato = meu ? 1.3 - .5 * a : 1.7; d.forca = clamp(p.flashT / .03, .35, 1) * (1 - a * .35) * sil * br(1.5); d.furo = meu ? .04 + a * .015 : 0;
};
const _w = new V3(), _d = new V3(), _l = new V3();
// uma vez por tiro: fumaça da boca, luz do clarão e cápsula
const SEMCAP = { revolver: 1, launcher: 1, rpg: 1, besta: 1, knife: 1, facao: 1 }, CARTT = { shotgun: 2, auto12: 2, pistol: 0, smg: 0, vetor: 0, mpistol: 0, deagle: 0, duplas: 0 };
FX.disparo = (p, arma, meu, W, a) => {
  if (!C || !arma || !arma.userData.muzzle) return; const n = p.tiroN || 0; if (p._fxT === n) return; const novo = p._fxT !== undefined && n > p._fxT; p._fxT = n; if (!novo || !p.alive) return;
  const id = W && W.id || p.cur, k = FORCA[id] === undefined ? 1 : FORCA[id]; arma.userData.muzzle.getWorldPosition(_w); _d.set(0, 0, -1).transformDirection(arma.matrixWorld); const l = luz(_w.x, _w.y, _w.z), al = meu ? .1 - .05 * a : .16;
  for (let i = 0; i < (Q > .9 ? 2 : 1); i++) { const w = nova(), v = 1.4 + R() * 1.6; w.x = _w.x + _d.x * .1; w.y = _w.y + _d.y * .1; w.z = _w.z + _d.z * .1; w.vx = _d.x * v + rs(.2); w.vy = _d.y * v + .3 + R() * .2; w.vz = _d.z * v + rs(.2); w.s0 = .06; w.s1 = (.3 + R() * .2) * (.7 + k * .4); w.rot = R() * 6.28; w.vr = rs(1); w.vida = .35 + R() * .35; w.a = al * (.6 + k * .5); w.q = R() * 4 | 0; w.arr = 4; w.fura = meu ? 1 : 0; w.ent = .03; cor([.72, .72, .74], l); emite(); }
  if (k > 0 && !(W && W.silent) && C.luzTiro) C.luzTiro(_w, k * (meu ? 1 : .7));
  if (SEMCAP[id]) return; const M = C.meta ? C.meta(id) : null, z = M && M.gr ? -(M.gr[0] + .1) : -.08, dx = M && M.dx ? M.dx * (n % 2 ? 1 : -1) : 0; _l.set(dx + .022, M ? (M.bz || 0) + .012 : .02, z).applyMatrix4(arma.matrixWorld);
  _d.set(1, 0, 0).transformDirection(arma.matrixWorld); const v = 1.9 + R() * .9 + a, t = CARTT[id] === undefined ? 1 : CARTT[id]; capsula(_l.x, _l.y, _l.z, _d.x * v + p.vel.x + rs(.25), (1.2 + R() * .7) * (1 - .8 * a), _d.z * v + p.vel.y + rs(.25), t);
};

/* ================= sensação da arma: molas =================
   Só desenho: a direção do tiro continua saindo de pitch, yaw e rec. A mola recebe um empurrão por tiro, um atraso ao girar
   a câmera e uma batida ao pousar; em passos fixos, para dar o mesmo resultado com 30 ou 144 quadros. */
const mk = () => ({ z: 0, vz: 0, r: 0, vr: 0, y: 0, vy: 0, rolo: 0, vrolo: 0, sx: 0, sy: 0, yw: null, pt: 0, n: undefined, ch: true, qy: 0, py: 0, abre: 0, t: R() * 9 });
FX.mola = (p, dt, a, W, yaw, pitch) => {
  const M = p._mola || (p._mola = mk()), n = p.tiroN || 0, k = Math.min(.09, (W && W.kick) || .01), h = 1 - a * .62;
  if (M.n !== undefined && n > M.n) { const f = .45 + k * 13; M.vz += 1.25 * f * h; M.vr += (1.5 + k * 34) * h * (1 - a * .45); M.vrolo += rs(1.1) * f * h; M.abre = Math.min(1, M.abre + .3 + k * 6); } M.n = n;
  if (M.yw === null) { M.yw = yaw; M.pt = pitch; } let dy = yaw - M.yw; while (dy > Math.PI) dy -= 6.2832; while (dy < -Math.PI) dy += 6.2832; const dp = pitch - M.pt; M.yw = yaw; M.pt = pitch; const g = Math.max(dt, .008), tx = clamp(dy / g * .012, -.05, .05), ty = clamp(dp / g * .01, -.035, .035), e = 1 - Math.exp(-dt * 11); M.sx += (tx - M.sx) * e; M.sy += (ty - M.sy) * e;
  if (!M.ch && p.ground) M.vy -= clamp(M.qy, 0, 12) * .055; const v = (M.py - p.pos.y) / g; M.qy = p.ground ? 0 : Math.max(0, v); M.ch = p.ground; M.py = p.pos.y;
  for (let r = Math.min(dt, .1); r > 0; r -= .008) { const q = Math.min(r, .008); M.vz += (-520 * M.z - 30 * M.vz) * q; M.z += M.vz * q; M.vr += (-430 * M.r - 26 * M.vr) * q; M.r += M.vr * q; M.vrolo += (-300 * M.rolo - 20 * M.vrolo) * q; M.rolo += M.vrolo * q; M.vy += (-180 * M.y - 17 * M.vy) * q; M.y += M.vy * q; }
  M.z = clamp(M.z, -.03, .11); M.r = clamp(M.r, -.1, .3); M.abre *= Math.exp(-dt * 6); M.t += dt; return M;
};

/* recarga: a mão de apoio larga o guarda-mão, tira o carregador, desce, volta com outro, bate e retorna. O modelo da arma não muda */
const PASSOS = [[0, 0, 0], [.16, 1, 0], [.34, 1, 1], [.52, 1, 1], [.7, 1, 0], [.76, 1, -.12], [.82, 1, .05], [1, 0, 0]];
FX.recarga = (m, u) => {
  if (u <= 0) { if (m.userData.mexe) { m.position.set(0, 0, 0); m.rotation.set(0, 0, 0); m.userData.mexe = false; } return; }
  let i = 0; while (i < PASSOS.length - 2 && u > PASSOS[i + 1][0]) i++; const a = PASSOS[i], b = PASSOS[i + 1], k = sst(a[0], b[0], u), pe = a[1] + (b[1] - a[1]) * k, d = a[2] + (b[2] - a[2]) * k, g = m.userData.pente;
  m.position.set(-.05 * Math.sin(pe * Math.PI) - .03 * Math.max(0, d), g[0] * pe - .24 * d, g[1] * pe + .07 * Math.max(0, d)); m.rotation.set(0, 0, .25 * Math.max(0, d)); m.userData.mexe = true;
};

/* ================= início e quadro ================= */
FX.init = c => {
  C = c; Q = c.tv ? .5 : c.leve ? .7 : 1; MAX = c.tv ? 220 : c.leve ? 320 : 800; EXT = (c.tv ? 72 : c.leve ? 88 : 136) + 4; U.map.value = atlas(c.tv || c.leve ? 64 : 128); const TT = MAX + EXT; P = new Float32Array(TT * N); ord = new Uint16Array(TT); key = new Uint8Array(TT); bk = new Uint16Array(TT); cnt = new Uint16Array(257);
  PG = new T.InstancedBufferGeometry(); PG.setAttribute('position', new T.Float32BufferAttribute([-.5, -.5, 0, .5, -.5, 0, .5, .5, 0, -.5, .5, 0], 3)); PG.setIndex([0, 1, 2, 0, 2, 3]); A = ['iP', 'iC', 'iM', 'iV'].map(k => { const a = new T.InstancedBufferAttribute(new Float32Array(TT * 4), 4); a.setUsage(T.DynamicDrawUsage); PG.setAttribute(k, a); return a; }); PG.instanceCount = 0;
  PM = new T.Mesh(PG, new T.ShaderMaterial(Object.assign({ vertexShader: PVERT, fragmentShader: PFRAG, uniforms: U, side: T.DoubleSide }, PRE))); PM.frustumCulled = false; PM.raycast = () => { }; PM.renderOrder = 4; PM.visible = false; c.scene.add(PM);
  DM = c.tv ? 48 : c.leve ? 72 : 180; DG = new T.InstancedBufferGeometry(); DG.setAttribute('position', PG.attributes.position); DG.setIndex(PG.index); DA = ['dA', 'dB', 'dC'].map(k => { const a = new T.InstancedBufferAttribute(new Float32Array(DM * 4), 4); DG.setAttribute(k, a); return a; }); DG.instanceCount = 0;
  DMESH = new T.Mesh(DG, new T.ShaderMaterial({ vertexShader: DVERT, fragmentShader: DFRAG, uniforms: { map: { value: marcas(c.tv || c.leve ? 64 : 128) }, fogR: U.fogR }, transparent: true, depthWrite: false, side: T.DoubleSide })); DMESH.frustumCulled = false; DMESH.raycast = () => { }; DMESH.renderOrder = 1; DMESH.visible = false; c.scene.add(DMESH);
  const corpo = () => ({ p: new V3(), v: new V3(), w: new V3(), r: new V3(), s: new V3(), c: new T.Color(), t: 0, para: false, som: false, ch: 0 });
  for (let i = 0; i < (c.tv ? 36 : 60); i++) EST.push(corpo()); for (let i = 0; i < (c.tv ? 16 : c.leve ? 20 : 40); i++) CAP.push(corpo());
  em = inst(caco(), GFX.lam({ color: 0xffffff, roughness: .85 }), EST.length); cm = inst(new T.CylinderGeometry(.5, .5, 1, c.tv || c.leve ? 6 : 10), GFX.lam({ color: 0xffffff, roughness: .32, metalness: .8 }), CAP.length); FX.EST = EST; return FX;
};
FX.quadro = (dt, cam, fogo, fumo, half, t) => {
  if (!C) return; C.cam = cam || C.cam; const E = C.cam ? C.cam.matrixWorld.elements : null, f = C.scene.fog; if (f) { U.fogR.value.set(f.near + (f.far - f.near) * .15, f.far); U.fogC.value.copy(f.color); }
  nx = 0; fogos(dt, fogo); cortinas(fumo, t); corpos(EST, em, dt, half, false); corpos(CAP, cm, dt, half, true);
  // idade, movimento e distância (ordem por 256 faixas: sem alocar nada)
  let n = 0; const TT = MAX + nx; cnt.fill(0);
  for (let i = 0; i < TT; i++) { const o = i * N, vida = P[o + 11]; if (vida <= 0) continue;
    if (i < MAX) { const id = P[o + 10] += dt; if (id >= vida) { P[o + 11] = 0; continue; } const ar = Math.exp(-P[o + 18] * dt); P[o + 3] *= ar; P[o + 4] = P[o + 4] * ar - P[o + 19] * dt; P[o + 5] *= ar; P[o] += P[o + 3] * dt; P[o + 1] += P[o + 4] * dt; P[o + 2] += P[o + 5] * dt; P[o + 8] += P[o + 9] * dt; }
    const d = E ? Math.hypot(P[o] - E[12], P[o + 1] - E[13], P[o + 2] - E[14]) : 0, k = 255 - Math.min(255, Math.sqrt(d) * 24) | 0; key[i] = k; cnt[k + 1]++; bk[n++] = i; }
  PM.visible = n > 0; PG.instanceCount = n; if (!n) return; for (let k = 1; k < 257; k++) cnt[k] += cnt[k - 1]; for (let j = 0; j < n; j++) ord[cnt[key[bk[j]]]++] = bk[j];
  const a = A[0].array, c = A[1].array, m = A[2].array, v = A[3].array;
  for (let j = 0; j < n; j++) { const i = ord[j], o = i * N, q = j * 4, sta = i >= MAX, u = sta ? 0 : P[o + 10] / P[o + 11], cr = 1 - (1 - u) * (1 - u), ent = P[o + 23], al = sta ? P[o + 15] : P[o + 15] * (ent > 0 ? Math.min(1, P[o + 10] / ent) : 1) * (P[o + 16] > 0 ? 1 - u * u : (1 - u) * (1 + u * .4));
    a[q] = P[o]; a[q + 1] = P[o + 1]; a[q + 2] = P[o + 2]; a[q + 3] = P[o + 6] + (P[o + 7] - P[o + 6]) * cr; c[q] = P[o + 12]; c[q + 1] = P[o + 13]; c[q + 2] = P[o + 14]; c[q + 3] = al; m[q] = P[o + 8]; m[q + 1] = P[o + 17]; m[q + 2] = P[o + 16]; m[q + 3] = P[o + 22]; const r = P[o + 21]; v[q] = P[o + 3] * r; v[q + 1] = P[o + 4] * r; v[q + 2] = P[o + 5] * r; v[q + 3] = P[o + 20]; }
  A.forEach(b => { b.updateRange.offset = 0; b.updateRange.count = n * 4; b.needsUpdate = true; });
};
FX.conta = () => { let n = 0; for (let i = 0; i < MAX; i++) if (P[i * N + 11] > 0) n++; return { particulas: n, max: MAX, marcas: dn, capsulas: CAP.filter(d => d.t > 0).length }; };
})(typeof window !== 'undefined' ? window : globalThis);
