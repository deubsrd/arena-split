/* Arena Split v19 — modelos das armas e objetos (window.MDLS), usados pelo jogo e pelo menu.
   Carregar depois de gfx-armas.js, GLTFLoader e data.js (AS.WEAP), e antes de game.js. Quem usa define MDLS.leve(). */
(function (G) {
'use strict';
const THREE = G.THREE, GFX = G.GFX, WEAP = G.AS.WEAP, M = G.MDLS = { leve: () => false };
const MDL = { ok: false, o: {}, wait: [], remap: false };
const _mc = new THREE.Color();
function mdlGeo(m) {
  const g = m.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, n = P.count, v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(m.matrixWorld);
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), am = new Uint8Array(n * 4);      // am: classe, desgaste, rugosidade, metal (gfx-armas.js)
  for (let i = 0; i < n; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); pos[i * 3] = v.x; pos[i * 3 + 1] = v.y; pos[i * 3 + 2] = v.z;
    v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[i * 3] = v.x; nor[i * 3 + 1] = v.y; nor[i * 3 + 2] = v.z;
    if (C) { _mc.setRGB(C.getX(i), C.getY(i), C.getZ(i)).convertSRGBToLinear(); col[i * 3] = _mc.r; col[i * 3 + 1] = _mc.g; col[i * 3 + 2] = _mc.b; } else   // o gerador grava a cor hexadecimal direto (sRGB)
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = 1;
    const k = C && C.itemSize > 3 ? Math.round(C.getW(i) * 255) : 255, c = k >> 4, q = GFX.ARMA_CLASSES[c] || [.6, 0]; am[i * 4] = c; am[i * 4 + 1] = k & 15; am[i * 4 + 2] = q[0] * 255; am[i * 4 + 3] = q[1] * 255;
  }
  return { pos, nor, col, am, idx: g.index ? Array.from(g.index.array) : Array.from({ length: n }, (_, i) => i) };
}
/* modelos.glb = completo (PC em médio, alto e ultra) · modelos_leve.glb = versões L* e armas/mãos simplificadas M* (celular, TV, nível baixo) */
const MDLF = {};
function mdlArq(leve) {
  const f = leve ? 'modelos_leve.glb' : 'modelos.glb'; return MDLF[f] || (MDLF[f] = new Promise((ok, no) => new THREE.GLTFLoader().load('../assets/modelos/' + f + '?v=17', g => {
    g.scene.updateMatrixWorld(true);
    g.scene.children.forEach(n => { const o = { meta: n.userData || {}, t: null, f: null }; n.traverse(m => { if (m.isMesh) o[m.material && m.material.name === 'Tinta' ? 't' : 'f'] = mdlGeo(m); }); if (!MDL.o[n.name] || MDL.o[n.name].emp) MDL.o[n.name] = o; if (n.name[0] === 'M' && !MDL.o[n.name.slice(1)]) MDL.o[n.name.slice(1)] = Object.assign({ emp: 1 }, o); });
    ok();
  }, undefined, no)));
}
// junta peças numa malha só. item: [nome, matriz ou null, cor da tinta ou null]
const _bm3 = new THREE.Matrix3(), _bv = new THREE.Vector3(), _bc = new THREE.Color();
function mdlBuild(items, arma) {
  let vc = 0, ic = 0; const L = [];
  items.forEach(([name, mat, tint]) => { const o = MDL.o[name]; if (!o) return; [o.t, o.f].forEach((p, k) => { if (!p) return; L.push([p, mat, k === 0 ? tint : null]); vc += p.pos.length / 3; ic += p.idx.length; }); });
  const pos = new Float32Array(vc * 3), nor = new Float32Array(vc * 3), col = new Float32Array(vc * 3), idx = vc > 65535 ? new Uint32Array(ic) : new Uint16Array(ic), am = arma ? new Uint8Array(vc * 4) : null; let vo = 0, io = 0;
  L.forEach(([p, mat, tint]) => {
    if (am) am.set(p.am, vo * 4);
    const n = p.pos.length / 3; let flip = false, r = 1, g = 1, b = 1;
    if (mat) { _bm3.getNormalMatrix(mat); flip = mat.determinant() < 0; }
    if (tint != null) { _bc.set(tint); r = _bc.r; g = _bc.g; b = _bc.b; }
    for (let i = 0; i < n; i++) {
      const k = i * 3, q = (vo + i) * 3;
      _bv.set(p.pos[k], p.pos[k + 1], p.pos[k + 2]); if (mat) _bv.applyMatrix4(mat); pos[q] = _bv.x; pos[q + 1] = _bv.y; pos[q + 2] = _bv.z;
      _bv.set(p.nor[k], p.nor[k + 1], p.nor[k + 2]); if (mat) _bv.applyMatrix3(_bm3).normalize(); nor[q] = _bv.x; nor[q + 1] = _bv.y; nor[q + 2] = _bv.z;
      col[q] = p.col[k] * r; col[q + 1] = p.col[k + 1] * g; col[q + 2] = p.col[k + 2] * b;
    }
    for (let i = 0; i < p.idx.length; i += 3) { idx[io + i] = p.idx[i] + vo; idx[io + i + 1] = p.idx[i + (flip ? 2 : 1)] + vo; idx[io + i + 2] = p.idx[i + (flip ? 1 : 2)] + vo; }
    vo += n; io += p.idx.length;
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  if (am) geo.setAttribute('amat', new THREE.BufferAttribute(am, 4));
  geo.setIndex(new THREE.BufferAttribute(idx, 1)); geo.computeBoundingSphere(); geo.computeBoundingBox(); return geo;
}
// arma modelada. hi: 0 = leve (3ª pessoa, chão), 1 = detalhada com as mãos (1ª pessoa), 2 = detalhada sem mãos (vitrine)
const VMMAT = GFX.arma, GEOC = new Map(), GLASSG = {}, FLIPX = new THREE.Matrix4().makeScale(-1, 1, 1);
const GLASS = { reddot: [.029, .025, .034, .008], holo: [.038, .030, .040, .020], acog: [.0448, .0448, .036, .05] };      // vidro: largura, altura, altura do centro sobre o trilho, avanço
const _bt = (x, yb, zb) => new THREE.Matrix4().makeTranslation(x, zb, -yb);          // Blender (x, frente, cima) -> jogo
function gunMdl(kind, col, parts, hi) {
  _bc.set(col).convertLinearToSRGB(); const tint = new THREE.Color(_bc.r * .86 + .075, _bc.g * .86 + .078, _bc.b * .86 + .082).convertSRGBToLinear();   // aço escuro, mas sem virar uma mancha preta
  const pre = hi ? hi === 1 && M.leve() && MDL.o['Mg_' + kind] ? 'M' : '' : 'L', Mt = MDL.o['g_' + kind].meta, g = new THREE.Group(), W = WEAP[kind] || {}, it = [[pre + 'g_' + kind, null, tint]]; let glass = null, adsZ = 0;
  let mz = Mt.mz, aim = W.melee ? .3 : Mt.za || Mt.top + .013; const top = Mt.top, ry = Mt.ry || 0, bz = Mt.bz || 0;
  if (!W.melee) {
    const s = parts.sight || 'iron';
    if (s === 'reddot') { it.push([pre + 'a_reddot', _bt(0, ry, top)]); glass = s; }
    else if (s === 'holo') { it.push([pre + 'a_holo', _bt(0, ry, top)]); glass = s; }
    else if (s === 'acog') { it.push([pre + 'a_acog', _bt(0, ry, top)]); glass = s; adsZ = .12; }
    else if (s === 'scope4' && !W.scope) { it.push([pre + 'a_scope4', _bt(0, ry, top)]); aim = top + .036; }
    else if (s === 'scope6' && !W.scope) { it.push([pre + 'a_scope6', _bt(0, ry, top)]); aim = top + .042; }
    else if (hi && MDL.o['i_' + kind]) it.push([(MDL.o[pre + 'i_' + kind] ? pre : '') + 'i_' + kind, null]);      // mira de ferro: peça à parte, some quando há óptica
    if (glass) aim = top + GLASS[glass][2];
    const b = parts.barrel;
    if (b === 'sil') { it.push([pre + 'a_sil', _bt(0, mz, bz)]); mz += .2; } else if (b === 'comp') { it.push([pre + 'a_comp', _bt(0, mz, bz)]); mz += .07; } else if (b === 'longo') { it.push([pre + 'a_longo', _bt(0, mz, bz)]); mz += .2; }
    if (Mt.mb) { if (parts.mag === 'ext' && kind !== 'shotgun' && kind !== 'revolver') it.push([pre + 'a_ext', _bt(0, Mt.mb[0], Mt.mb[1] + .012)]); else if (parts.mag === 'tambor') it.push([pre + 'a_tambor', _bt(0, Mt.mb[0], Mt.mb[1] + .07)]); }
    if (Mt.uy != null) {
      if (parts.laser === 'laser') { it.push([pre + 'a_laser', _bt(Mt.sx || .026, Mt.uy + .07, bz)]); }
      if (parts.grip === 'bipe') it.push([pre + 'a_bipe', _bt(0, Mt.uy + .08, Mt.uz)]); else if (parts.grip === 'vert') it.push([pre + 'a_vert', _bt(0, Mt.uy, Mt.uz)]); else if (parts.grip === 'angle') it.push([pre + 'a_angle', _bt(0, Mt.uy, Mt.uz)]);
    }
  }
  if (hi === 1 && Mt.hands && Mt.gr) {
    const gr = Mt.gr, gl = Mt.gl || gr, H = Mt.hands, hp = pre && MDL.o.Mh_r ? 'M' : '', dx = Mt.dx || 0;
    if (H === 'dual') { it.push([hp + 'h_r', _bt(dx, gr[0], gr[1])]); it.push([hp + 'h_r', _bt(-dx, gr[0], gr[1]).multiply(FLIPX)]); }
    else { it.push([hp + 'h_r', _bt(0, gr[0], gr[1])]); if (H === 'rifle') it.push(kind === 'rpg' ? [hp + 'h_r', _bt(0, gl[0], gl[1]).multiply(FLIPX)] : parts.grip === 'vert' && Mt.uy != null ? [hp + 'h_lv', _bt(0, Mt.uy, Mt.uz - .058).multiply(FLIPX)] : [hp + 'h_l', _bt(0, gl[0], gl[1] - (parts.grip === 'angle' ? .03 : 0))]); else if (H === 'pistol') it.push([hp + 'h_l2', _bt(0, gl[0], gl[1])]); }
  }
  const mao = hi === 1 && it.length > 1 && /^M?h_l/.test(it[it.length - 1][0]) ? it.pop() : null;
  const key = kind + '|' + col + '|' + hi + pre + '|' + JSON.stringify(parts); let geo = GEOC.get(key);
  if (!geo) { geo = mdlBuild(it, true); if (GEOC.size < 160) GEOC.set(key, geo); }
  g.add(new THREE.Mesh(geo, VMMAT));
  if (mao) {
    let gm = GEOC.get('mao|' + key); if (!gm) { gm = mdlBuild([mao], true); if (GEOC.size < 160) GEOC.set('mao|' + key, gm); }
    const m = new THREE.Mesh(gm, VMMAT), gl = Mt.gl || Mt.gr, b = Mt.mb && kind !== 'shotgun' && kind !== 'revolver' ? Mt.mb : [gl[0] * .45 + Mt.gr[0] * .55, gl[1] - .02]; m.userData.pente = [b[1] - gl[1] - .03, gl[0] - b[0]]; g.add(m); g.userData.maoE = m;      // do guarda-mão até o carregador
  }
  if (glass && hi) { const q = GLASS[glass], m = new THREE.Mesh(GLASSG[glass] || (GLASSG[glass] = new THREE.PlaneGeometry(q[0], q[1])), GFX.vidroMira(glass)); m.position.set(0, top + q[2], -(ry + q[3])); m.raycast = () => { }; g.add(m); }
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, bz, -mz); g.add(muzzle); g.userData.muzzle = muzzle; g.userData.aimY = aim; g.userData.adsZ = adsZ; g.userData.mdl = true;
  return g;
}
Object.assign(M, { MDL, mdlArq, mdlBuild, gunMdl, GEOC });
})(typeof window !== 'undefined' ? window : globalThis);
