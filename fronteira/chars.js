/* Arena Split v4 — personagens 3D (.glb): carga, cópia por jogador, cor da equipe, LOD e animações */
(function (G) {
'use strict';
const AS = G.AS = G.AS || {};
const BASE = (G.AS_BASE || '') + '../assets/chars/';
const cache = {};        // id -> Promise<gltf>
AS.loadChar = id => {
  if (!cache[id]) cache[id] = new Promise((res, rej) => new THREE.GLTFLoader().load(BASE + id + '.glb', g => {
    // cores por vértice já vêm lineares e o jogo agora faz a conta em luz linear (gfx-core.js): nada a converter
    // corpos v16: a cor vem de assets/chars/tex/ID_a.webp (relevo e rugosidade só em alto/ultra, por gfx-corpo.js)
    const ex = g.asset && g.asset.extras; g.v16 = !!(ex && ex.v === 16); g.id = id;
    if (!g.v16) { AS.alisa(g.scene); res(g); } else CORPO.carrega(id).then(() => res(g), () => res(g));
  }, undefined, rej));
  return cache[id];
};
AS.preloadChars = (ids, onProgress) => {
  let n = 0;
  return Promise.all(ids.map(id => AS.loadChar(id).then(g => { n++; onProgress && onProgress(n, ids.length); return g; }).catch(e => { console.warn('personagem', id, e); n++; return null; })));
};

// personagem antigo (rosto escaneado): o corpo vinha facetado; junta as normais de quinas suaves. O rosto não muda.
AS.alisa = scene => scene.traverse(o => {
  if (!o.isMesh || o.geometry.userData.liso) return; const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, M = new Map(), n = P.count, rosto = i => U && U.getY(i) < .5 && U.getX(i) + U.getY(i) > 0, key = i => Math.round(P.getX(i) * 4e3) + ',' + Math.round(P.getY(i) * 4e3) + ',' + Math.round(P.getZ(i) * 4e3); g.userData.liso = true;
  for (let i = 0; i < n; i++) { const k = key(i); (M.get(k) || M.set(k, []).get(k)).push(i); } const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { let x = N.getX(i), y = N.getY(i), z = N.getZ(i); if (!rosto(i)) { let a = 0, b = 0, c = 0; for (const j of M.get(key(i))) { const d = N.getX(j) * x + N.getY(j) * y + N.getZ(j) * z; if (d > .35) { a += N.getX(j); b += N.getY(j); c += N.getZ(j); } } const l = Math.hypot(a, b, c) || 1; x = a / l; y = b / l; z = c / l; } out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z; }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
});
const LOOP = { parado: 1, andar: 1, correr: 1, agachar: 1, agachar_andar: 1, mirar: 1, tirolesa: 1, comemorar: 1, curar: 1 };
// cria uma cópia animável. opts: { cor: '#rrggbb', lod: true }
AS.makeChar = (gltf, opts = {}) => {
  const root = THREE.SkeletonUtils.clone(gltf.scene);
  const g = new THREE.Group();
  root.rotation.y = Math.PI;                 // o modelo olha para +Z; no jogo a frente é -Z
  g.add(root);
  const lodM = [[], [], []], sockets = {};
  const teamMats = [];
  root.traverse(o => {
    if (o.isMesh) {
      // recorte por câmera com uma esfera folgada (o corpo se mexe com a animação)
      if (!o.geometry.userData.bsOk) { o.geometry.computeBoundingSphere(); o.geometry.boundingSphere.radius *= 1.6; o.geometry.userData.bsOk = true; }
      o.frustumCulled = true;
      const n = (o.name || '') + ' ' + (o.parent ? o.parent.name : '');
      lodM[/_LOD1/.test(n) ? 1 : /_LOD2/.test(n) ? 2 : 0].push(o);
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      const nm = mats.map(m => {
        const c = m.clone();
        // corpo v16: um material só, com a pele, o tecido, o couro e o metal no mapa de rugosidade
        if (c.name === 'Corpo') return CORPO.material(opts.farda ? gltf.id + '.' + opts.farda : gltf.id, { name: 'Corpo' });
        if (c.name === 'Base') return new GFX.GMat({ vertexColors: true, roughness: .84, metalness: 0, name: 'Base' });
        if (/EQUIPE/.test(c.name)) { const E = new GFX.GMat({ color: 0xffffff, roughness: .8, metalness: 0, name: 'EQUIPE' }); E.emissive = new THREE.Color(0x0a0a0a); teamMats.push(E); return E; }
        // materiais Lambert são bem mais leves na TV
        // "Textura" (personagens com rosto escaneado): usa a imagem do atlas em vez das cores por vértice
        if (c.map) { c.map.encoding = THREE.sRGBEncoding; c.map.anisotropy = 4; return CORPO.material(gltf.id + '_rosto', { name: c.name }, c.map); }      // rosto escaneado: imagem original, brilho de pele e de cabelo
        return new GFX.GMat({ vertexColors: true, roughness: .8, metalness: 0, name: c.name });
      });
      o.material = Array.isArray(o.material) ? nm : nm[0];
    }
    if (/_mao_direita_arma$/.test(o.name)) sockets.rhand = o;
    if (/_mao_esquerda_apoio$/.test(o.name)) sockets.lhand = o;
    if (/_cabeca_capacete$/.test(o.name)) sockets.head = o;
    if (/_costas_mochila$/.test(o.name)) sockets.back = o;
    if (/_cintura_secundaria$/.test(o.name)) sockets.hip = o;
  });
  if (G.CHAPEU && opts.cabeca && (AS.charById(gltf.id) || {}).chapeu && AS.charById(gltf.id).id === gltf.id) CHAPEU.poe(root, gltf.id, opts.cabeca, opts.corCabeca);      // gorro de selva: vai no osso, ainda na pose de repouso
  // só um nível de detalhe visível por vez
  const lods = lodM.filter(a => a.length);
  lods.forEach((a, i) => a.forEach(m => m.visible = i === 0));
  const mixer = new THREE.AnimationMixer(root);
  const acts = {};
  (gltf.animations || []).forEach(cl => {
    const a = mixer.clipAction(cl);
    if (!LOOP[cl.name]) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    acts[cl.name] = a;
  });
  // contorno colorido (leitura de inimigo): casca invertida que acompanha o esqueleto; criada só quando pedir
  let outl = null, outlOn = false;
  const outlineMat = () => { const m = new THREE.MeshBasicMaterial({ color: 0xff3b4e, side: THREE.BackSide });
    m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(objectNormal) * 0.017;')
      // empurra a casca 20 cm para trás só na profundidade: sobra a silhueta, somem os riscos por cima do rosto, do cabelo e do colete
      .replace('#include <project_vertex>', '#include <project_vertex>\n { vec4 oz = projectionMatrix * vec4( mvPosition.xyz * ( 1. + .2 / max( .2, length( mvPosition.xyz ) ) ), 1. ); gl_Position.z = oz.z / oz.w * gl_Position.w; }'); }; return m; };
  const C = {
    esq: CORPO.esqueleto(root, gltf.asset && gltf.asset.extras && gltf.asset.extras.garra),      // antes da 1ª animação: guarda a pose de repouso
    g, root, mixer, acts, sockets, lods, cur: null, curName: '', lod: 0,
    // k: força do contorno. A cor não recebe luz, então à noite ele precisa cair junto com a cena para não virar neon
    setOutline(hex, k = 1) {
      const on = hex !== null && hex !== undefined; if (!on && !outl) return;
      if (on && !outl) { outl = { mat: outlineMat(), list: [] }; lods.forEach((a, k) => a.forEach(m => { if (!m.isSkinnedMesh) return; const o2 = new THREE.SkinnedMesh(m.geometry, outl.mat); o2.bind(m.skeleton, m.bindMatrix); o2.frustumCulled = m.frustumCulled; o2.castShadow = false; o2.userData.lod = k; m.parent.add(o2); outl.list.push(o2); })); }
      if (on) outl.mat.color.set(hex).multiplyScalar(k); outlOn = on; outl.list.forEach(o => { o.visible = on && o.userData.lod === C.lod; });
    },
    setColor(hex) { teamMats.forEach(m => m.color.set(hex)); },
    // brilho de cor (sem custo): usado para destacar inimigo nos níveis leves
    setTint(hex) { root.traverse(o => { if (!o.isMesh || (outl && outl.list.includes(o))) return; (Array.isArray(o.material) ? o.material : [o.material]).forEach(m => { if (!m.emissive) return; if (m.userData.em0 === undefined) m.userData.em0 = m.emissive.getHex(); m.emissive.setHex(hex === null || hex === undefined ? m.userData.em0 : hex); }); }); },
    setLod(i) { i = Math.min(i, lods.length - 1); if (i === C.lod) return; lods.forEach((a, k) => a.forEach(m => m.visible = k === i)); C.lod = i; if (outl) outl.list.forEach(o => { o.visible = outlOn && o.userData.lod === i; }); },
    play(name, fade = .18, speed = 1) {
      const a = acts[name]; if (!a) return;
      a.timeScale = speed;
      if (C.curName === name) return;
      a.reset(); a.enabled = true; a.setEffectiveWeight(1); a.play();
      if (C.cur) C.cur.crossFadeTo(a, fade, false);
      C.cur = a; C.curName = name;
    },
    // ação curta por cima (atirar, recarregar, arremessar, dano): troca e depois volta
    once(name, fade = .08, speed = 1) { const a = acts[name]; if (!a) return; C.curName = ''; C.play(name, fade, speed); C._once = name; C.lock = (a.getClip().duration / speed) * .92; },
    lock: 0,
    acc: 0, skip: 0,
    // longe da câmera a animação é atualizada menos vezes por segundo
    update(dt, far) { if (C.lock > 0) C.lock -= dt; C.acc += dt; if (far && ++C.skip % 3) return; CORPO.solta(C.esq); mixer.update(C.acc); C.acc = 0; },
    setLayer(l) { g.traverse(o => o.layers.set(l)); }
  };
  if (opts.cor) C.setColor(opts.cor);
  C.play('parado', 0);
  return C;
};
})(typeof window !== 'undefined' ? window : globalThis);
