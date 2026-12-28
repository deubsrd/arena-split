/* Arena Split v16 — corpo (window.CORPO): material dos personagens, mãos que agarram e corpo em 1ª pessoa.
   Carregar depois de chars.js e ANTES de game.js. O game.js chama CORPO.init({ scene, camada, escadas, tirolesas, metaArma, som }).

   Uso (tudo é só visual: não muda colisão, regra nem protocolo):
     CORPO.terceira(p, dv)        depois de atualizar a animação: encaixa a arma nas mãos, agarra degraus ou a roldana (o que os outros veem)
     CORPO.primeira(p, dt)        braços com luva (escada e tirolesa) e pernas/botas (olhar para baixo) do jogador p, na camada dele
     CORPO.escadaDe(p), CORPO.tirolesaDe(p)   escada/tirolesa em uso, deduzidas só da posição (servem para anfitrião e convidado)
     CORPO.poseEscada(p, L)       alvos de mãos e pés na altura atual: { mao: [{ p, b, livre }], pe: [...] } — quem quiser refinar troca esta função
     CORPO.balanco(p, dt)         { x, y, rolo } da câmera na escada e na tirolesa
     CORPO.ik(ossos, alvo, polo)  cinemática inversa de dois ossos
   O encaixe de cada mão (centro da barra, eixo e palma) vem do próprio .glb (asset.extras.garra). */
(function (G) {
'use strict';
const T = G.THREE, GFX = G.GFX, V3 = T.Vector3, Q4 = T.Quaternion, M4 = T.Matrix4, BASE = (G.AS_BASE || '') + '../assets/chars/';
let CX = null;
const v = () => new V3(), t1 = v(), t2 = v(), t3 = v(), t4 = v(), t5 = v(), q1 = new Q4(), q2 = new Q4(), q3 = new Q4(), mA = new M4(), mB = new M4();
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, sstep = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

/* ================= material com textura própria (mesmo GMat do jogo) ================= */
const LD = new T.TextureLoader(), SETS = {}, REL = { corpo1pc: 'corpo1p' };
const load = (f, srgb) => new Promise((ok, no) => LD.load(BASE + 'tex/' + f + '.webp', t => { t.flipY = false; if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = 4; ok(GFX.pronta(t)); }, undefined, no));
// conjunto de texturas no formato que o GMat entende; relevo e rugosidade só são baixados em alto/ultra
function conj(id, map) {
  if (SETS[id]) return SETS[id]; const g = SETS[id] = { t: id, gen: 0, m: 1, lin: [1, 1, 1], hi: {}, lo: {}, st: { hi: 1, lo: 1 }, semMacro: true, pronto: null };
  const put = a => { g.lo = { a, n: null, r: null }; g.hi = { a, n: null, r: null }; g.gen++; return g; };
  g.pronto = map ? Promise.resolve(put(map)) : load(id + '_a_m', true).catch(() => load(id + '_a', true)).then(put); if (map) g.unica = true; return g;      // 512 px para entrar em cena; no PC a de 1024 vem depois, com o relevo
}
function relevo(g, id) { if (g.rel || GFX.leve || !GFX.hi() || !g.hi.a) return; g.rel = 1; GFX.depois(() => Promise.all([g.unica ? g.hi.a : load(id + '_a', true).catch(() => g.hi.a), /_rosto$/.test(id) ? null : load((REL[id] || id.split('.')[0]) + '_n').catch(() => null), load((REL[id] || id.split('.')[0]) + '_r').catch(() => null)]).then(([a, n, r]) => GFX.umPorQuadro(() => { const v = g.lo.a; g.lo = { a, n: null, r: null }; g.hi = { a, n, r }; g.gen++; if (v && v !== a) v.dispose(); }))); }
function material(id, o = {}, map) { const { tinta, ...r } = o, m = new GFX.GMat(Object.assign({ roughness: .85, metalness: 0 }, r)); m.tg = conj(id, map); m._ver -= m.tg.gen; m._white = !tinta; m.userData.tile = [1, 1]; m.userData.noBump = true; relevo(m.tg, id); return m; }
const carrega = id => conj(id).pronto;

/* ================= cinemática inversa ================= */
const dirW = (o, a, out) => out.setFromMatrixPosition(o.matrixWorld).sub(a);
function setW(b, q) { b.parent.getWorldQuaternion(q3).invert(); b.quaternion.copy(q3.multiply(q)); b.updateMatrixWorld(true); }
// gira o osso b para que o filho c aponte na direção d (rotação mínima)
function aponta(b, c, d) { t1.setFromMatrixPosition(b.matrixWorld); dirW(c, t1, t2).normalize(); q1.setFromUnitVectors(t2, d); b.getWorldQuaternion(q2); setW(b, q1.multiply(q2)); }
/* up, lo, end: ossos; alvo: posição do punho/tornozelo; polo: lado do cotovelo/joelho. Tudo no mundo. */
const ikA = v(), ikD = v(), ikP = v(), ikE = v();
function ik(up, lo, end, alvo, polo) {
  ikA.setFromMatrixPosition(up.matrixWorld); const s = up.getWorldScale(t4).y, a = lo.position.length() * s, b = end.position.length() * s; ikD.subVectors(alvo, ikA); let d = ikD.length(); if (d < 1e-4) return; ikD.divideScalar(d); d = clamp(d, Math.abs(a - b) + .02, (a + b) * .998);
  const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sn = Math.sqrt(1 - c * c); ikP.copy(polo).addScaledVector(ikD, -polo.dot(ikD)); if (ikP.lengthSq() < 1e-6) ikP.set(0, -1, 0).addScaledVector(ikD, ikD.y); ikP.normalize();
  ikE.copy(ikD).multiplyScalar(c).addScaledVector(ikP, sn).normalize(); aponta(up, lo, ikE);
  t5.setFromMatrixPosition(lo.matrixWorld); ikE.copy(ikA).addScaledVector(ikD, d).sub(t5).normalize(); aponta(lo, end, ikE);
}

/* ================= esqueleto com encaixes ================= */
const LADOS = ['L', 'R'], NOME = { L: 'Left', R: 'Right' };
function esqueleto(root, garra) {
  const o = {}; root.traverse(b => { if (b.isBone || /^mixamorig/.test(b.name)) o[b.name.replace(/^mixamorig:?/, '')] = b; });
  if (!o.LeftArm) return null; const S = { o, rest: {}, g: {} }; for (const k in o) S.rest[k] = o[k].quaternion.clone();
  // orientação de cada mão no repouso, no espaço do modelo
  const inv = new M4(); root.updateMatrixWorld(true); inv.copy(root.matrixWorld).invert();
  LADOS.forEach(s => {
    const h = o[NOME[s] + 'Hand'], m = new M4().multiplyMatrices(inv, h.matrixWorld), p = v(), q = new Q4(), e = v(); m.decompose(p, q, e); const fa = v().setFromMatrixPosition(o[NOME[s] + 'ForeArm'].matrixWorld).applyMatrix4(inv), G0 = garra && garra[s];
    let f, n, b, c; if (G0) { f = v().fromArray(G0.f); n = v().fromArray(G0.n); b = v().fromArray(G0.b); c = v().fromArray(G0.p); }
    else { f = p.clone().sub(fa).normalize(); b = new V3(0, 0, 1); b.addScaledVector(f, -b.dot(f)).normalize(); n = new V3(s === 'L' ? -1 : 1, 0, 0); n.addScaledVector(f, -n.dot(f)); n.addScaledVector(b, -n.dot(b)).normalize(); c = p.clone().addScaledVector(f, .075).addScaledVector(n, .02); }
    const base = new M4().makeBasis(f, n, b); S.g[s] = { q, off: c.sub(p), inv: new Q4().setFromRotationMatrix(base).invert(), det: v().crossVectors(f, n).dot(b) < 0 ? -1 : 1, base }; if (S.g[s].det < 0) { S.g[s].base.makeBasis(f, n.clone().negate(), b); S.g[s].inv.setFromRotationMatrix(S.g[s].base).invert(); }
  });
  S.hy = o.Hips.position.y; S.peito = v().setFromMatrixPosition(o.Spine2.matrixWorld).y; return S;
}
/* guarda a pose da animação antes de mexer nela e devolve antes do próximo quadro (o mixer do three não reescreve valor que não mudou) */
function guarda(S) { if (!S.sv) { S.sv = {}; for (const k in S.o) S.sv[k] = new Q4(); } for (const k in S.o) S.sv[k].copy(S.o[k].quaternion); S.mexido = true; }
function solta(S) { if (!S || !S.mexido) return; for (const k in S.o) S.o[k].quaternion.copy(S.sv[k]); S.mexido = false; }
const gF = v(), gN = v(), gB = v(), gW = v(), gO = v(), qH = new Q4(), qR = new Q4();
/* fecha a mão s numa barra: ponto = centro da barra; eixo = eixo da barra para o lado do polegar; dedos = para onde a mão aponta */
function agarra(S, s, ponto, eixo, dedos, polo, esc = 1) {
  const o = S.o, N = NOME[s], g = S.g[s]; gB.copy(eixo).normalize(); gF.copy(dedos).addScaledVector(gB, -dedos.dot(gB)).normalize(); gN.crossVectors(gB, gF);          // a base guardada é sempre destra (palma com o sinal trocado na mão canhota)
  mA.makeBasis(gF, gN, gB); qR.setFromRotationMatrix(mA).multiply(g.inv); gO.copy(g.off).multiplyScalar(esc).applyQuaternion(qR); gW.copy(ponto).sub(gO);
  ['Arm', 'ForeArm', 'Hand'].forEach(k => o[N + k].quaternion.copy(S.rest[N + k])); o[N + 'Arm'].updateMatrixWorld(true); ik(o[N + 'Arm'], o[N + 'ForeArm'], o[N + 'Hand'], gW, polo); qH.copy(qR).multiply(g.q); setW(o[N + 'Hand'], qH);
}
const pF = v();
/* apoia o pé: ponto = onde fica o meio da sola; frente = direção da ponta (horizontal) */
function pisa(S, s, ponto, frente, polo, alt = .09, ergue = 0) {
  const o = S.o, N = NOME[s]; pF.copy(ponto); pF.y += alt; pF.addScaledVector(frente, -.075);
  ['UpLeg', 'Leg', 'Foot'].forEach(k => o[N + k].quaternion.copy(S.rest[N + k])); o[N + 'UpLeg'].updateMatrixWorld(true); ik(o[N + 'UpLeg'], o[N + 'Leg'], o[N + 'Foot'], pF, polo);
  // sola na horizontal, ponta para a frente
  t3.copy(frente); t3.y = ergue - .32; t3.normalize(); aponta(o[N + 'Foot'], o[N + 'ToeBase'], t3);
}

/* ================= escada e tirolesa: quem está usando e onde vai cada mão ================= */
const PASSO = .36, D0 = .325;                                         // espaço entre degraus e altura do meio do primeiro (igual a ladder() do game.js)
function escadaDe(p) { if (p.zip || p.mount || !p.alive) return null; const L = CX.escadas; for (let i = 0; i < L.length; i++) { const l = L[i]; if (l.vis && p.pos.x > l.x0 - .15 && p.pos.x < l.x1 + .15 && p.pos.z > l.z0 - .15 && p.pos.z < l.z1 + .15 && p.pos.y < l.top + .1 && p.pos.y > l.y0 + .05 && !p.ground) return l; } return null; }
function tirolesaDe(p) {
  if (!p.zip) return null; if (p.zip.z) return p.zip.z; let best = null, bd = 9;      // convidado só sabe que está numa tirolesa: acha a mais perto
  for (const z of CX.tirolesas) { t1.subVectors(z.b, z.a); const k = clamp(t2.set(p.pos.x, p.pos.y + 1.9, p.pos.z).sub(z.a).dot(t1) / t1.lengthSq(), 0, 1), d = t2.copy(z.a).addScaledVector(t1, k).distanceToSquared(t3.set(p.pos.x, p.pos.y + 1.9, p.pos.z)); if (d < bd) { bd = d; best = z; } } return best;
}
/* cada membro sobe dois degraus por vez: fica preso metade do ciclo e troca na outra metade, alternando com o outro lado */
function membro(y, alt, par, out) { const u = (y + alt) / PASSO + par, c = u / 2, n = Math.floor(c), t = c - n, k = sstep(.5, .98, t); out.deg = 2 * (n + k) - par; out.solto = t > .5 && t < .98 ? Math.sin((t - .5) / .48 * Math.PI) : 0; out.n = n * 2 - par; return out; }
const EP = { L: { mao: { p: v(), b: v() }, pe: { p: v() } }, R: { mao: { p: v(), b: v() }, pe: { p: v() } }, dir: v(), lado: v() }, mb = {};
function poseEscada(p, l) {
  const V = l.vis, y = p.pos.y - l.y0 - D0, nm = Math.max(0, Math.ceil((l.top - l.y0 - .3) / PASSO) - 1); EP.dir.set(-V.nx, 0, -V.nz); EP.lado.set(V.nz, 0, -V.nx);            // dir = para a parede; lado = direita de quem sobe
  LADOS.forEach(s => {
    const sg = s === 'R' ? 1 : -1, H = EP[s].mao, F = EP[s].pe; membro(y, 1.80, s === 'R' ? 0 : 1, mb); H.solto = mb.solto; H.n = mb.n;
    if (mb.deg > nm + .01) { H.p.set(V.x, Math.min(l.top + .8, l.y0 + D0 + mb.deg * PASSO), V.z).addScaledVector(EP.lado, sg * .325).addScaledVector(EP.dir, -.022); H.b.set(0, 1, 0); }          // acabou o degrau: segura no montante, que passa da laje
    else { H.p.set(V.x, l.y0 + D0 + mb.deg * PASSO, V.z).addScaledVector(EP.lado, sg * .165); H.b.copy(EP.lado).multiplyScalar(-sg); }
    H.p.addScaledVector(EP.dir, -.11 * mb.solto);
    membro(y, .46, s === 'R' ? 1 : 0, mb); F.solto = mb.solto; F.n = mb.n; const fy = mb.deg < 0 ? 0 : D0 + .025 + Math.min(mb.deg, nm) * PASSO; F.p.set(V.x, l.y0 + fy, V.z).addScaledVector(EP.lado, sg * .125).addScaledVector(EP.dir, -.02 - .10 * mb.solto);
  });
  return EP;
}
/* roldana: carrinho no cabo com barra atravessada; uma por jogador */
let ROL = null;
function roldana(p) {
  if (p.rol) return p.rol; if (!ROL) {
    const A = GFX.lam({ color: 0x8d9094, roughness: .35, metalness: .9 }), B = GFX.lam({ color: 0x1b1c1e, roughness: .8 }), C = GFX.lam({ color: 0xa8551e, roughness: .5 }); ROL = new T.Group(); const c = (r, h, m, x, y, z, rx = 0, rz = 0) => { const e = new T.Mesh(new T.CylinderGeometry(r, r, h, 14), m); e.position.set(x, y, z); e.rotation.set(rx, 0, rz); ROL.add(e); return e; };
    c(.034, .016, A, 0, .02, -.05, 0, Math.PI / 2); c(.034, .016, A, 0, .02, .05, 0, Math.PI / 2); [-.016, .016].forEach(x => { const e = new T.Mesh(new T.BoxGeometry(.006, .085, .17), C); e.position.set(x, .0, 0); ROL.add(e); }); c(.008, .13, A, 0, -.095, 0); c(.013, .46, A, 0, -.16, 0, 0, Math.PI / 2); c(.0175, .13, B, -.14, -.16, 0, 0, Math.PI / 2); c(.0175, .13, B, .14, -.16, 0, 0, Math.PI / 2);
  }
  p.rol = ROL.clone(); p.rol.visible = false; CX.scene.add(p.rol); return p.rol;
}
const ZP = { L: v(), R: v(), dir: v(), lado: v() };
function poseTirolesa(p, z, frente) {
  ZP.dir.subVectors(z.b, z.a).normalize(); const r = roldana(p); r.position.set(p.pos.x, p.pos.y + 1.9, p.pos.z).addScaledVector(ZP.dir, frente); mA.lookAt(t1.set(0, 0, 0), ZP.dir, t2.set(0, 1, 0)); r.quaternion.setFromRotationMatrix(mA); r.visible = true; r.updateMatrixWorld(true);
  ZP.R.set(.14, -.16, 0).applyMatrix4(r.matrixWorld); ZP.L.set(-.14, -.16, 0).applyMatrix4(r.matrixWorld); ZP.lado.set(1, 0, 0).applyQuaternion(r.quaternion); return ZP;
}

/* ================= 3ª pessoa ================= */
const polo = v(), dedos = v(), eixo = v(), alvo = v(), FW = v(), RT = v(), UP = new V3(0, 1, 0);
const girado = (C, y) => { C.g.rotation.y = y; C._gy = y; };
function terceira(p, dv = 0) {
  const C = p.char; if (!C) return; const S = C.esq; if (!S) return; solta(S);
  const l = dv < 60 ? escadaDe(p) : null, z = l ? null : dv < 60 ? tirolesaDe(p) : null; if (p.rol && !z) p.rol.visible = false; C.naEscada = !!l;
  if (l) {
    if (p.gun3) p.gun3.visible = false; guarda(S); const P = poseEscada(p, l); girado(C, Math.atan2(P.dir.x, P.dir.z) + Math.PI - p.body.rotation.y); C.g.updateWorldMatrix(true, true);
    // quadril recuado e tronco um pouco para a escada
    S.o.Hips.rotation.z += Math.sin(p.pos.y / PASSO * Math.PI) * .05; S.o.Hips.updateMatrixWorld(true);
    LADOS.forEach(s => { const sg = s === 'R' ? 1 : -1, H = P[s].mao; polo.copy(P.lado).multiplyScalar(sg * .7).addScaledVector(UP, -1).addScaledVector(P.dir, -.3); dedos.copy(UP).multiplyScalar(.85).addScaledVector(P.dir, .5); agarra(S, s, H.p, H.b, dedos, polo);
      polo.copy(P.dir).addScaledVector(P.lado, sg * .55); pisa(S, s, P[s].pe.p, P.dir, polo); });
    return;
  }
  if (z) {
    guarda(S); const P = poseTirolesa(p, z, 0); girado(C, Math.atan2(P.dir.x, P.dir.z) + Math.PI - p.body.rotation.y); C.g.updateWorldMatrix(true, true);
    LADOS.forEach(s => { const sg = s === 'R' ? 1 : -1; polo.copy(P.lado).multiplyScalar(sg).addScaledVector(P.dir, .4); dedos.copy(UP); eixo.copy(P.lado).multiplyScalar(-sg); agarra(S, s, P[s], eixo, dedos, polo); }); return;
  }
  if (C._gy) girado(C, 0);
  // arma encaixada: acompanha o peito (agachado ela desce junto) e sobe ao ombro quando mira
  const g = p.gun3; if (!g || !p.alive || dv > 40) return; arma(C, S, g, p.pitch, p.ads > .5 ? 1 : 0, p.cur, CX.alturaDe(p), g.visible);
}
function arma(C, S, g, pitch, mira, kind, k, vis) {
  C.g.updateWorldMatrix(true, true); C.mira = (C.mira || 0) + (mira - (C.mira || 0)) * .25; const pt = t1.setFromMatrixPosition(S.o.Spine2.matrixWorld); C.g.worldToLocal(pt); const dy = pt.y - S.peito, m = C.mira, M = CX.metaArma(kind);
  const longa = M && M.hands === 'rifle'; g.position.set(.095 + .015 * m, (longa ? 1.27 + .135 * m : 1.30 + .15 * m) * k + dy, (longa ? -.36 : -.46) + pt.z); g.updateMatrixWorld(true);
  if (!vis || !M || !M.gr) return; guarda(S); const curto = C.lock > 0 && (C._once === 'arremessar'), recarga = C.lock > 0 && C._once === 'recarregar'; if (curto || C._once === 'morrer_1') return;
  FW.set(0, 0, -1).transformDirection(g.matrixWorld); RT.set(1, 0, 0).transformDirection(g.matrixWorld); gW.set(0, 1, 0).transformDirection(g.matrixWorld); const up = t5.copy(gW).clone(), fw = FW, rt = RT;
  alvo.set(M.dx || 0, M.gr[1], -M.gr[0]).applyMatrix4(g.matrixWorld); eixo.copy(up).addScaledVector(fw, .34); dedos.copy(fw).addScaledVector(rt, -.25); polo.copy(rt).addScaledVector(up, -1.1).addScaledVector(fw, -.3); agarra(S, 'R', alvo, eixo, dedos, polo);
  if (recarga || M.hands === 'one' || !M.gl) return;
  if (M.hands === 'dual') { alvo.set(-(M.dx || 0), M.gr[1], -M.gr[0]).applyMatrix4(g.matrixWorld); dedos.copy(fw).addScaledVector(rt, .25); }
  else if (M.hands === 'pistol') { alvo.set(-.012, M.gl[1] - .01, -M.gl[0] - .012).applyMatrix4(g.matrixWorld); dedos.copy(fw).addScaledVector(rt, .5); }
  else { alvo.set(0, M.gl[1] - .004, -M.gl[0]).applyMatrix4(g.matrixWorld); eixo.copy(fw).addScaledVector(rt, -.42); dedos.copy(rt).multiplyScalar(.75).addScaledVector(up, .42).addScaledVector(fw, .45); }
  polo.copy(rt).multiplyScalar(-.6).addScaledVector(up, -1); agarra(S, 'L', alvo, eixo, dedos, polo);
}

/* ================= 1ª pessoa ================= */
let FPG = null, FPP = null;
const TOM = {   // calça, manga e bota de cada personagem (o mesmo tom dos corpos em tools/personagens/cores.py); camuflado = usa o desenho camuflado
  rainha: [0x84714e, 0x5c6143, 0x4a3826], nordica: [0x9a8762, 0x9a8762, 0x6e573b], morena: [0x484a4b, 0x5c6143, 0x33302c], tanque: ['c', 0x484a4b, 0x2b2724], vareta: ['c', 'c', 0x51402c], bigode: [0x43492f, 0x5c6143, 0x47372a], albuquerque: ['c', 'c', 0x1d1b19] };
const TF = { rajada: 'c', digital: 'c', verde: 0x505a3c, noturna: 0x24272a }, tom = p => { const K = TOM[p.charId] || TOM.albuquerque, f = p.farda && TF[p.farda]; return f ? [f, f, K[2]] : K; };
function fpCarrega() { return FPP || (FPP = new Promise((ok, no) => new T.GLTFLoader().load(BASE + 'corpo1p.glb', ok, undefined, no)).then(g => Promise.all([carrega('corpo1p'), conj('corpo1p')]).then(() => { FPG = g; })).catch(e => { console.warn('corpo em 1ª pessoa', e); })); }
const lin = h => new T.Color(h);
function pinta(geo, K, cam) {   // COLOR_0 do arquivo é máscara: r calça, g manga, b bota
  const M = geo.attributes.color, c = new Float32Array(M.count * 3), N = lin(0x8a8a86), col = K.map(k => k === 'c' ? new T.Color(1, 1, 1) : lin(k)); if (!cam) col.forEach((q, i) => { if (K[i] === 'c') q.copy(lin(0x4d5238)); });
  for (let i = 0; i < M.count; i++) { const m = [M.getX(i), M.getY(i), M.getZ(i)], r = 1 - Math.min(1, m[0] + m[1] + m[2]); for (let e = 0; e < 3; e++) { const ch = 'rgb'[e]; let s = r; for (let j = 0; j < 3; j++) s += m[j] * (K[j] === 'c' && cam ? 1 : col[j][ch] / N[ch]); c[i * 3 + e] = s; } }
  const g = geo.clone(); g.setAttribute('color', new T.BufferAttribute(c, 3)); return g;
}
function fpDe(p) {
  if (!FPG) { fpCarrega(); return null; } const fid = p.charId + '|' + (p.farda || ''); if (p.fp && p.fp.id === fid) return p.fp; if (p.fp) { CX.scene.remove(p.fp.g); p.fp.g.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); }
  const root = T.SkeletonUtils.clone(FPG.scene), g = new T.Group(); root.rotation.y = Math.PI; g.add(root); const F = p.fp = { id: fid, g, root, pernas: null, bracos: null, k: CX.alturaDe(p) }, K = tom(p), cam = K.includes('c');
  root.traverse(o => { if (!o.isMesh) return; const pe = /perna/i.test(o.name + (o.parent && o.parent.name)); o.geometry = pinta(o.geometry, K, cam); o.material = material(cam ? 'corpo1pc' : 'corpo1p', { vertexColors: true, tinta: 1 }); o.material._tint = true; o.material._col.set(0xffffff); o.frustumCulled = false; o.receiveShadow = true; o.castShadow = false; F[pe ? 'pernas' : 'bracos'] = o; });
  const ex = FPG.asset && FPG.asset.extras; g.updateMatrixWorld(true); F.S = esqueleto(root, ex && ex.garra); g.traverse(o => o.layers.set(CX.camada(p.i))); CX.scene.add(g); return F;
}
const LEG = ['Hips', 'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'RightUpLeg', 'RightLeg', 'RightFoot'];
function primeira(p, dt) {
  const F = fpDe(p); if (!F) return; const anda = p.alive && !p.mount && !p.drone && !p.droneC && !p.vault; F.g.visible = anda; if (!anda) { if (p.rol && !p.zip) p.rol.visible = false; return; }
  const l = escadaDe(p), z = l ? null : tirolesaDe(p), S = F.S, o = S.o; F.bracos.visible = !!(l || z); if (p.rol && !z) p.rol.visible = false;
  const baixo = p.pitch < -.42 || l || z || p.slideT > 0; F.pernas.visible = !!baixo; if (!baixo && !F.bracos.visible) { F.g.visible = false; return; }
  for (const k in S.rest) o[k].quaternion.copy(S.rest[k]); if (F.h0 === undefined) { F.h0 = o.Hips.position.clone(); F.k = 1; } o.Hips.position.copy(F.h0); const ex = p.eyeH || 1.6;
  if (l) {
    const P = poseEscada(p, l); F.g.position.copy(p.pos).addScaledVector(P.dir, -.10); F.g.position.y += ex - 1.6; F.g.rotation.y = Math.atan2(P.dir.x, P.dir.z) + Math.PI; o.Hips.rotation.z += Math.sin(p.pos.y / PASSO * Math.PI) * .05; F.g.updateMatrixWorld(true);
    LADOS.forEach(s => { const sg = s === 'R' ? 1 : -1, H = P[s].mao; polo.copy(P.lado).multiplyScalar(sg * .9).addScaledVector(UP, -1).addScaledVector(P.dir, -.25); dedos.copy(UP).multiplyScalar(.8).addScaledVector(P.dir, .6); agarra(S, s, H.p, H.b, dedos, polo); polo.copy(P.dir).addScaledVector(P.lado, sg * .6); pisa(S, s, P[s].pe.p, P.dir, polo);
      if (F['n' + s] !== H.n) { if (F['n' + s] !== undefined && CX.som) CX.som(p, 'degrau'); F['n' + s] = H.n; } });
    return;
  }
  F.nL = F.nR = undefined;
  if (z) {
    const P = poseTirolesa(p, z, .30); F.g.position.copy(p.pos).addScaledVector(P.dir, -.08); F.g.rotation.y = Math.atan2(P.dir.x, P.dir.z) + Math.PI; const b = Math.sin(performance.now() / 260) * .10;
    LADOS.forEach(s => { const N = NOME[s], sg = s === 'R' ? 1 : -1; o[N + 'UpLeg'].rotateX(-.55 + b * sg); o[N + 'Leg'].rotateX(.75); }); F.g.updateMatrixWorld(true);
    LADOS.forEach(s => { const sg = s === 'R' ? 1 : -1; polo.copy(P.lado).multiplyScalar(sg).addScaledVector(UP, -.8); dedos.copy(UP).multiplyScalar(.8).addScaledVector(P.dir, .5); eixo.copy(P.lado).multiplyScalar(-sg); agarra(S, s, P[s], eixo, dedos, polo); });
    return;
  }
  // no chão: copia as pernas da animação do próprio personagem (andar, correr, agachar, pular)
  const C = p.char; 
  if (C && C.esq) { if (p.anim && C.lock <= 0) { const v2 = Math.hypot(p.vel.x, p.vel.y); C.play(p.anim, .18, /andar|correr/.test(p.anim) ? clamp(v2 / (p.anim === 'correr' ? 9 : p.anim === 'andar' ? 5.6 : 2.8), .6, 1.5) : 1); }
    const Q = C.esq; LEG.forEach(k => { if (k !== 'Hips' || p.slideT > 0) q1.copy(Q.rest[k]).invert().premultiply(Q.mexido ? Q.sv[k] : Q.o[k].quaternion), o[k].quaternion.copy(q1.multiply(S.rest[k])); }); if (p.anim !== 'pular') o.Hips.position.y = F.h0.y * Math.min(1.02, Q.o.Hips.position.y / Q.hy); }
  const s = Math.sin(p.yaw), c = Math.cos(p.yaw), rec = p.crouch ? .20 : .12; if (!p.crouch && p.slideT <= 0) ['Left', 'Right'].forEach(N => { q1.setFromAxisAngle(t1.set(1, 0, 0), -.26); o[N + 'UpLeg'].quaternion.multiply(q1); q1.invert(); o[N + 'Foot'].quaternion.multiply(q1); }); F.g.position.set(p.pos.x + s * rec, p.pos.y, p.pos.z + c * rec); F.g.rotation.y = p.yaw;
}
/* ================= zumbis, moradores, bonde, refém e cão (../assets/chars/npc.glb) =================
   vesteNpc(grupo, juntas, tipo, tons): troca as caixas do grupo por uma malha com esqueleto. Quem anima continua girando os mesmos
   grupos (legL, legR, armL, armR ou legs/tail); joelhos e cotovelos são deduzidos daqui. As caixas de acerto ficam como estavam. */
let NPCF = null; const NMAT = { hi: null }, NB = 0x9a9a96, NGEO = new Map();
const npcArq = () => NPCF || (NPCF = new Promise((ok, no) => new T.GLTFLoader().load(BASE + 'npc.glb', ok, undefined, no)));
function npcGeo(g, tipo, tons) {
  const key = tipo + JSON.stringify(tons); let q = NGEO.get(key); if (q) return q; let m = null; g.scene.traverse(o => { if (o.isMesh && o.name === tipo) m = o; }); q = m.geometry.clone(); const C = q.attributes.color, U = q.attributes.uv, c = new Float32Array(C.count * 3), b = new T.Color(NB), K = ['camisa', 'calca', 'pele'].map(k => tons && tons[k] !== undefined ? new T.Color(tons[k]) : null);
  for (let i = 0; i < C.count; i++) { const k = K[Math.round(U.getX(i) * 4) - 1]; c[i * 3] = C.getX(i) * (k ? k.r / b.r : 1); c[i * 3 + 1] = C.getY(i) * (k ? k.g / b.g : 1); c[i * 3 + 2] = C.getZ(i) * (k ? k.b / b.b : 1); }
  q.setAttribute('color', new T.BufferAttribute(c, 3)); q.deleteAttribute('uv'); NGEO.set(key, q); return q;
}
function vesteNpc(grupo, J, tipo, tons, pronto) {
  return npcArq().then(g => {
    const D = g.asset.extras.ossos[tipo], geo = npcGeo(g, tipo + (GFX.hi() ? '' : '_L'), tons), mat = NMAT.hi || (NMAT.hi = new GFX.GMat({ vertexColors: true, roughness: .86, metalness: 0 })), B = {}, root = new T.Group(); root.rotation.y = Math.PI;
    const L = D.nomes.map((n, i) => { const b = new T.Bone(); b.name = n; const p = D.pos[i], q = D.pais[i] >= 0 ? D.pos[D.pais[i]] : [0, 0, 0]; b.position.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); B[n] = b; return b; }); L.forEach((b, i) => { if (D.pais[i] >= 0) L[D.pais[i]].add(b); else root.add(b); });
    // tira as caixas antigas (as de acerto são invisíveis e ficam)
    const velho = []; grupo.traverse(o => { if (o.isMesh && o.material.visible !== false && !o.userData.fica) velho.push(o); }); velho.forEach(o => o.parent.remove(o));
    root.updateMatrixWorld(true); const m = new T.SkinnedMesh(geo, mat); m.bind(new T.Skeleton(L), new M4()); m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; m.raycast = () => { }; root.add(m); m.bindMode = 'attached'; root.updateMatrixWorld(true); m.bind(m.skeleton, m.matrixWorld); L.forEach((b, i) => m.skeleton.boneInverses[i].copy(b.matrixWorld).invert()); grupo.add(root);
    // versão leve no mesmo esqueleto: em alto entra a mais de 16 m da câmera; fora da câmera (e da sombra) não desenha
    const m2 = GFX.hi() ? new T.SkinnedMesh(npcGeo(g, tipo + '_L', tons), mat) : null; if (m2) { m2.castShadow = m2.receiveShadow = true; m2.raycast = () => { }; root.add(m2); m2.bind(m.skeleton, m.bindMatrix); m2.visible = false; }
    [m, m2].forEach(q => { if (!q) return; const G2 = q.geometry; if (!G2.userData.bs) { G2.computeBoundingSphere(); G2.boundingSphere.radius *= 1.6; G2.userData.bs = 1; } q.frustumCulled = true; });
    const cai = {}; ['E', 'D'].forEach(s => { if (B['Ante' + s]) cai[s] = new Q4().setFromUnitVectors(B['Ante' + s].position.clone().normalize(), new V3(0, -1, 0)); }); if (cai.D) { B.maoD = new T.Group(); B.maoD.quaternion.copy(cai.D).invert(); B.AnteD.add(B.maoD); B.BracoE.quaternion.copy(cai.E); B.BracoD.quaternion.copy(cai.D); }      // a malha é feita de braço aberto
    const an = { pv: {}, k: {} }, dobra = (b, f, r, max) => { const d = r - (an.pv[b] === undefined ? r : an.pv[b]); an.pv[b] = r; const w = Math.abs(d) < 1e-5 ? .06 : d * f > 0 ? max : .08; an.k[b] = (an.k[b] || 0) + (w - (an.k[b] || 0)) * .22; return an.k[b]; }, up = grupo.updateMatrixWorld;
    grupo.updateMatrixWorld = function (f) {
      if (this.visible) {
        const P = G.PERF; if (m2 && P && P.cam) { const e = P.cam.matrixWorld.elements, w = this.matrixWorld.elements, l = Math.hypot(w[12] - e[12], w[13] - e[13], w[14] - e[14]) > 16 * P.lod; m.visible = !l; m2.visible = l; }
        if (J.legL) {
          B.CoxaE.rotation.x = J.legL.rotation.x; B.CoxaD.rotation.x = J.legR.rotation.x; B.CanelaE.rotation.x = dobra('CanelaE', -1, J.legL.rotation.x, .95); B.CanelaD.rotation.x = dobra('CanelaD', -1, J.legR.rotation.x, .95);
          B.BracoE.quaternion.copy(J.armL.quaternion).multiply(cai.E); B.BracoD.quaternion.copy(J.armR.quaternion).multiply(cai.D); const z = tipo[0] === 'z'; B.AnteE.rotation.x = z ? -.18 + J.legL.rotation.x * .2 : J.armL.rotation.x < -1 ? -.12 : -.35; B.AnteD.rotation.x = z ? -.34 - J.legR.rotation.x * .2 : J.armR.rotation.x < -1 ? -.10 : -.35;
          if (z) { B.Cabeca.rotation.set(.10, 0, .16 + J.legL.rotation.x * .12); B.Tronco.rotation.x = .10; B.Tronco.rotation.y = J.legL.rotation.x * .16; } else B.Tronco.rotation.y = J.legL.rotation.x * .12;
        } else if (J.legs) { [1, 0, 3, 2].forEach((k, i) => { const r = J.legs[i].rotation.x; B['Perna' + k].rotation.x = r; B['Canela' + k].rotation.x = dobra('Canela' + k, -1, r, .9) * (k < 2 ? 1 : .8); }); B.Rabo.rotation.y = J.tail.rotation.y; B.Cabeca.rotation.x = .04 * Math.sin(performance.now() / 500); }
      }
      up.call(this, f);
    };
    if (pronto) pronto(B, m, root); return m;
  }).catch(e => console.warn('npc', tipo, e));
}
/* prende uma arma (gunModel) na mão direita de um morador do bonde */
function armaNpc(B, arma, M) { arma.traverse(o => { if (o.isMesh) o.raycast = () => { }; }); const m = new M4().makeBasis(new V3(-1, 0, 0), new V3(0, 0, 1), new V3(0, 1, 0)), gr = M && M.gr ? new V3(0, M.gr[1], -M.gr[0]) : new V3(0, -.1, 0); arma.quaternion.setFromRotationMatrix(m); arma.position.set(0, -.325, .025).sub(gr.applyMatrix4(m)); B.maoD.add(arma); }
const BL = { x: 0, y: 0, rolo: 0 };
function balanco(p) { const l = p.alive && escadaDe(p); if (!l) { BL.x = BL.y = BL.rolo = 0; return BL; } const u = p.pos.y / PASSO * Math.PI; BL.rolo = Math.sin(u) * .018; BL.x = Math.sin(u) * .022; BL.y = Math.abs(Math.sin(u)) * -.018; return BL; }
G.CORPO = { solta, guarda, init(c) { CX = c; if (!c.vitrine) fpCarrega(); return G.CORPO; }, material, carrega, conj, relevo, ik, agarra, pisa, esqueleto, escadaDe, tirolesaDe, poseEscada, poseTirolesa, terceira, primeira, balanco, arma, vesteNpc, armaNpc, PASSO,
  // nível gráfico mudou: baixa o relevo que faltar
  nivel() { for (const k in SETS) relevo(SETS[k], k); }, some(p) { if (p.fp) p.fp.g.visible = false; if (p.rol) p.rol.visible = false; } };
})(typeof window !== 'undefined' ? window : globalThis);
