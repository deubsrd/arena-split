/* Arena Split v4 — personagens 3D (.glb): carga, cópia por jogador, cor da equipe, LOD e animações */
(function (G) {
'use strict';
const AS = G.AS = G.AS || {};
const BASE = (G.AS_BASE || '') + 'assets/chars/';
const cache = {};        // id -> Promise<gltf>
AS.loadChar = id => {
  if (!cache[id]) cache[id] = new Promise((res, rej) => new THREE.GLTFLoader().load(BASE + id + '.glb', g => {
    // cores por vértice vêm lineares; o jogo não usa gestão de cor, então volta para sRGB
    const done = new Set();
    g.scene.traverse(o => { const a = o.isMesh && o.geometry.attributes.color; if (!a || done.has(a)) return; done.add(a);
      for (let i = 0; i < a.count; i++) { a.setXYZ(i, Math.pow(a.getX(i), 1 / 2.2), Math.pow(a.getY(i), 1 / 2.2), Math.pow(a.getZ(i), 1 / 2.2)); } a.needsUpdate = true; });
    res(g);
  }, undefined, rej));
  return cache[id];
};
AS.preloadChars = (ids, onProgress) => {
  let n = 0;
  return Promise.all(ids.map(id => AS.loadChar(id).then(g => { n++; onProgress && onProgress(n, ids.length); return g; }).catch(e => { console.warn('personagem', id, e); n++; return null; })));
};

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
        // materiais Lambert são bem mais leves na TV
        // "Textura" (personagens com rosto escaneado): usa a imagem do atlas em vez das cores por vértice
        if (c.map) { c.map.encoding = THREE.LinearEncoding; c.map.anisotropy = 4; return new THREE.MeshLambertMaterial({ map: c.map, name: c.name }); }
        const L = new THREE.MeshLambertMaterial({ color: /EQUIPE/.test(c.name) ? c.color : 0xffffff, vertexColors: !/EQUIPE/.test(c.name), name: c.name });
        if (/EQUIPE/.test(c.name)) { L.emissive = new THREE.Color(0x111111); teamMats.push(L); }
        return L;
      });
      o.material = Array.isArray(o.material) ? nm : nm[0];
    }
    if (/_mao_direita_arma$/.test(o.name)) sockets.rhand = o;
    if (/_mao_esquerda_apoio$/.test(o.name)) sockets.lhand = o;
    if (/_cabeca_capacete$/.test(o.name)) sockets.head = o;
    if (/_costas_mochila$/.test(o.name)) sockets.back = o;
    if (/_cintura_secundaria$/.test(o.name)) sockets.hip = o;
  });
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
    m.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n transformed += normalize(objectNormal) * 0.028;'); }; return m; };
  const C = {
    g, root, mixer, acts, sockets, lods, cur: null, curName: '', lod: 0,
    setOutline(hex) {
      const on = hex !== null && hex !== undefined; if (!on && !outl) return;
      if (on && !outl) { outl = { mat: outlineMat(), list: [] }; lods.forEach((a, k) => a.forEach(m => { if (!m.isSkinnedMesh) return; const o2 = new THREE.SkinnedMesh(m.geometry, outl.mat); o2.bind(m.skeleton, m.bindMatrix); o2.frustumCulled = m.frustumCulled; o2.castShadow = false; o2.userData.lod = k; m.parent.add(o2); outl.list.push(o2); })); }
      if (on) outl.mat.color.set(hex); outlOn = on; outl.list.forEach(o => { o.visible = on && o.userData.lod === C.lod; });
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
    once(name, fade = .08, speed = 1) { const a = acts[name]; if (!a) return; C.curName = ''; C.play(name, fade, speed); C.lock = (a.getClip().duration / speed) * .92; },
    lock: 0,
    acc: 0, skip: 0,
    // longe da câmera a animação é atualizada menos vezes por segundo
    update(dt, far) { if (C.lock > 0) C.lock -= dt; C.acc += dt; if (far && ++C.skip % 3) return; mixer.update(C.acc); C.acc = 0; },
    setLayer(l) { g.traverse(o => o.layers.set(l)); }
  };
  if (opts.cor) C.setColor(opts.cor);
  C.play('parado', 0);
  return C;
};
})(typeof window !== 'undefined' ? window : globalThis);
