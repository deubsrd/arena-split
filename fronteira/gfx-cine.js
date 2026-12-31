/* Arena Split v17 — recursos de cinema (window.GFX.CINE). Carregar depois de gfx-core.js e ANTES de gfx-natureza.js e game.js.
     verniz(mat)    segunda camada lisa sobre a pintura (carros, motos): reflexo nítido do céu e do sol por cima da cor
     espelha(mat)   material de água/poça passa a ler o reflexo planar; superficie({...}) diz onde há espelho no mapa
     reflexo(...)   desenha a cena espelhada no plano mais próximo (só em alto/ultra, com superfície à vista)
     volume(...)    luz volumétrica: marcha pelo ar lendo o mapa de sombra do sol e, fora dele, a grade de oclusão; o alfa leva a distância
     AMPLIA         soma a luz do ar (1/3 da resolução) no passe final só com amostras da mesma distância: a claridade do céu não vaza na folha
     borrao(...)    matriz do quadro anterior para o desfoque de movimento da câmera (o desfoque roda no passe final)
     ar(...)        partículas do ar (poeira, folhas, cinza) calculadas inteiras na placa de vídeo
   Tudo é visual: nada muda colisão, regra ou rede. DEGRAU.cine (gfx-perf.js) desliga o que é caro quando o aparelho não acompanha. */
(function (G) {
'use strict';
const T = G.THREE, GFX = G.GFX, U = GFX.uniforms, V3 = T.Vector3, C = GFX.CINE = { espelhando: false, ligado: { reflexo: true, volume: true, borrao: true } };
const stdBase = T.MeshStandardMaterial.prototype.onBeforeCompile, stdKey = T.MeshStandardMaterial.prototype.customProgramCacheKey;
function estende(m, nome, f) {      // acrescenta um trecho ao fim da luz, sem perder o que o núcleo já põe
  m.onBeforeCompile = function (sh, r) { stdBase.call(this, sh, r); f(sh); };
  m.customProgramCacheKey = function () { return nome + stdKey.call(this); }; return m;
}

/* ================= camada de verniz ================= */
C.verniz = m => estende(m, 'verniz', sh => {
  sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
#if defined( USE_ENVMAP ) && defined( STANDARD )
	{ // verniz: lâmina lisa (índice 1,5) sobre a tinta, com a normal da lataria e não a do relevo
		vec3 cV = normalize( vViewPosition ); float cF = .04 + .96 * pow( 1. - saturate( dot( geometryNormal, cV ) ), 5. );
		reflectedLight.directDiffuse *= 1. - cF; reflectedLight.indirectDiffuse *= 1. - cF; reflectedLight.indirectSpecular *= 1. - cF;
		reflectedLight.indirectSpecular += getIBLRadiance( cV, geometryNormal, .04 ) * cF * gEnvK * mix( .12, 1., gOcc.x );
		#if NUM_DIR_LIGHTS > 0
			float cH = saturate( dot( geometryNormal, normalize( cV + directionalLights[ 0 ].direction ) ) );
			reflectedLight.directSpecular += directionalLights[ 0 ].color * cF * gOcc.y * step( 0., dot( geometryNormal, directionalLights[ 0 ].direction ) ) * ( 90. * pow( cH, 1400. ) + .8 * pow( cH, 60. ) );
		#endif
	}
#endif`);
});

/* ================= reflexo planar ================= */
const RT = { rt: null, cam: new T.PerspectiveCamera(), y: 0, vale: 0, n: 0, conta: 0, s: null }, RU = { cEspT: { value: null }, cEspM: { value: new T.Matrix4() }, cEspK: { value: 0 }, cEspY: { value: 0 } };
RT.cam.matrixAutoUpdate = false; RT.cam.layers.enable(1);      // camada 1: o próprio corpo aparece no reflexo
C.espelha = (m, treme = .03) => estende(m, 'espelho' + treme, sh => {
  Object.assign(sh.uniforms, RU);
  sh.fragmentShader = 'uniform sampler2D cEspT; uniform mat4 cEspM; uniform float cEspK, cEspY;\n' + sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
#if defined( USE_ENVMAP ) && defined( STANDARD )
	if ( cEspK > 0. && abs( vGW.y - cEspY ) < .2 ) {
		vec3 eN = inverseTransformDirection( normal, viewMatrix ), eV = normalize( cameraPosition - vGW ); vec4 eP = cEspM * vec4( vGW.x, cEspY, vGW.z, 1. );
		vec2 eU = eP.xy / eP.w + eN.xz * ${treme.toFixed(3)}; float eF = .05 + .95 * pow( 1. - saturate( eV.y ), 5. );
		vec2 eB = smoothstep( vec2( 0. ), vec2( .04 ), eU ) * smoothstep( vec2( 0. ), vec2( .04 ), 1. - eU );
		reflectedLight.indirectSpecular = mix( reflectedLight.indirectSpecular, texture2D( cEspT, clamp( eU, .002, .998 ) ).rgb * eF, eB.x * eB.y * cEspK );
	}
#endif`);
});
let SUP = [];
C.limpa = () => { SUP = []; RU.cEspK.value = 0; RT.vale = 0; RT.s = null; ANT.ok = false; };
C.superficie = s => { SUP.push(s); };      // { y, pontos: [[x, z, r]] } ou { y, x0, z0, x1, z1 }
const fr = new T.Frustum(), pm = new T.Matrix4(), sph = new T.Sphere(), bx = new T.Box3(), pc = new V3(), pl = new T.Plane(), cp = new T.Vector4(), q4 = new T.Vector4(), pn = new V3(), ESPX = new T.Matrix4();
const va = new V3(), vb = new V3();
function tampada(x, y, z, r) {      // centro e duas beiradas da poça atrás de parede: não vale um passe inteiro
  if (!C.tapa) return false; va.copy(pc); const dx = x - pc.x, dz = z - pc.z, l = Math.hypot(dx, dz) || 1, a = -dz / l * r * .8, b = dx / l * r * .8;
  for (const k of [0, 1, -1]) if (!C.tapa(va, vb.set(x + a * k, y + .06, z + b * k))) return false; return true;
}
function perto(cam) {      // a superfície visível mais próxima da câmera, até 38 m
  fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); let best = null, bd = 38;
  for (const s of SUP) {
    if (pc.y < s.y + .05) continue;
    if (s.pontos) { for (const [x, z, r] of s.pontos) { const d = Math.hypot(x - pc.x, z - pc.z) - r; if (d < Math.min(bd, 16) && fr.intersectsSphere(sph.set(pn.set(x, s.y, z), r)) && !tampada(x, s.y, z, r)) { bd = d; best = s; } } }
    else { const d = Math.hypot(Math.max(s.x0 - pc.x, 0, pc.x - s.x1), Math.max(s.z0 - pc.z, 0, pc.z - s.z1)); if (d < bd && fr.intersectsBox(bx.set(pn.set(s.x0, s.y - .05, s.z0), sph.center.set(s.x1, s.y + .05, s.z1)))) { bd = d; best = s; } }
  }
  return best;
}
C.reflexo = (renderer, cena, cam, w, h, on, passo) => {
  if (!on || !C.ligado.reflexo || !SUP.length) { RU.cEspK.value = 0; RT.vale = 0; return; }
  cam.updateMatrixWorld(); pc.setFromMatrixPosition(cam.matrixWorld);
  if (RT.conta++ % 4 === 0 || !RT.s) RT.s = perto(cam); const s = RT.s;      // a busca é barata, mas não precisa ser a cada quadro
  RT.vale = Math.max(0, Math.min(1, RT.vale + (s ? .15 : -1))); RU.cEspK.value = RT.vale; if (!s) return;
  if (RT.rt && RT.y === s.y && RT.n++ % passo) return;      // entre um passe e outro vale o reflexo do quadro anterior, com a matriz dele
  const W = Math.min(960, w >> 1), H = Math.max(8, Math.round(W * h / w));
  if (!RT.rt || RT.rt.width !== W || RT.rt.height !== H) { if (RT.rt) RT.rt.dispose(); RT.rt = new T.WebGLRenderTarget(W, H, { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter }); }
  RT.y = s.y; RU.cEspY.value = s.y; RU.cEspT.value = null;
  const v = RT.cam; ESPX.set(1, 0, 0, 0, 0, -1, 0, 2 * s.y, 0, 0, 1, 0, 0, 0, 0, 1);      // espelha o mundo no plano y = s.y
  // câmera espelhada: posição e olhar refletidos; o eixo x é invertido para as faces não virarem do avesso
  v.matrixWorld.copy(cam.matrixWorld).premultiply(ESPX).multiply(pm.makeScale(1, -1, 1)); v.matrixWorldInverse.copy(v.matrixWorld).invert(); v.projectionMatrix.copy(cam.projectionMatrix); v.near = cam.near; v.far = cam.far; v.fov = cam.fov; v.aspect = cam.aspect;
  RU.cEspM.value.set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse);
  // corta o que está abaixo da água (plano próximo oblíquo)
  pl.setFromNormalAndCoplanarPoint(pn.set(0, 1, 0), pc.set(0, s.y + .01, 0)).applyMatrix4(v.matrixWorldInverse); cp.set(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant); const e = v.projectionMatrix.elements;
  q4.set((Math.sign(cp.x) + e[8]) / e[0], (Math.sign(cp.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); cp.multiplyScalar(2 / cp.dot(q4)); e[2] = cp.x; e[6] = cp.y; e[10] = cp.z + 1; e[14] = cp.w; v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
  const ar = AR && AR.visible; if (AR) AR.visible = false; C.espelhando = true; const k = RU.cEspK.value; RU.cEspK.value = 0;
  renderer.setRenderTarget(RT.rt); try { renderer.render(cena, v); } finally { C.espelhando = false; if (AR) AR.visible = ar; RU.cEspK.value = k; RU.cEspT.value = RT.rt.texture; }
};

/* ================= luz volumétrica ================= */
// densidade do ar por mapa e quanto a luz se espalha para a frente (g)
const AR_MAPA = { campo: [.0035, .55], porto: [.007, .55], galpao: [.03, .3], selva: [.0065, .6], favela: [.0055, .55], trincheira: [.012, .4], cidadela: [.0045, .55] };
C.VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
C.mVol = new T.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: C.VERT, fragmentShader: `
  #include <packing>
  uniform highp sampler3D gOccT; uniform vec3 gOccO, gOccS; uniform sampler2D tDepth, tSom; uniform mat4 invVP, somM; uniform vec3 olho, solD, solC; uniform float dens, g, temSom, tempo; varying vec2 vUv;
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
  float sol(vec3 p){      // 1 onde o sol chega
    vec4 s = somM * vec4(p, 1.); vec3 c = s.xyz / s.w; vec2 b = abs(c.xy - .5);
    float o = texture(gOccT, (p - gOccO) * gOccS).g;
    if (temSom > .5 && max(b.x, b.y) < .49 && c.z < 1.) { float m = step(c.z - .0006, unpackRGBAToDepth(texture2D(tSom, c.xy))); return mix(m, o, smoothstep(.4, .49, max(b.x, b.y))); }
    return o; }
  void main(){
    float d = texture2D(tDepth, vUv).x; vec4 w = invVP * vec4(vUv * 2. - 1., d * 2. - 1., 1.); vec3 v = w.xyz / w.w - olho; float L = length(v); v /= L; L = min(L, 46.);
    float mu = dot(v, solD), f = (1. - g * g) / (12.566 * pow(1. + g * g - 2. * g * mu, 1.5)), dt = L / 14., t = dt * ign(gl_FragCoord.xy + tempo), s = 0.;
    for (int i = 0; i < 14; i++) { vec3 p = olho + v * t; s += sol(p) * exp(-max(p.y, 0.) * .07) * exp(-t * dens); t += dt; }
    gl_FragColor = vec4(solC * (s * dt * dens * f * 3.1416), L); }`,
  uniforms: { gOccT: U.gOccT, gOccO: U.gOccO, gOccS: U.gOccS, tDepth: { value: null }, tSom: { value: null }, invVP: { value: new T.Matrix4() }, somM: { value: new T.Matrix4() }, olho: { value: new V3() }, solD: { value: new V3() }, solC: { value: new T.Color() }, dens: { value: .01 }, g: { value: .6 }, temSom: { value: 0 }, tempo: { value: 0 } } });
C.AMPLIA = `
  uniform mat4 invVP; uniform vec3 olho;
  vec3 luzAr(sampler2D tv, vec2 uv, vec2 p){
    vec4 w = invVP * vec4(uv * 2. - 1., texture2D(tDepth, uv).x * 2. - 1., 1.); float L = min(length(w.xyz / w.w - olho), 46.), k = 1. / (.02 + .01 * L * L), sw = 0., md = 1e9; vec3 s = vec3(0.), mc = vec3(0.);
    vec2 a = vec2(.9, .4), b = vec2(2.1, -.6);
    for (int i = 0; i < 8; i++) { vec2 o = i < 4 ? a : b; vec4 q = texture2D(tv, uv + o * p); float d = abs(q.a - L), e = exp(-d * d * k); s += q.rgb * e; sw += e; if (d < md) { md = d; mc = q.rgb; }
      if (i < 4) a = vec2(-a.y, a.x); else b = vec2(-b.y, b.x); }
    return sw > .05 ? s / sw : mc; }`;
C.uAmplia = { invVP: C.mVol.uniforms.invVP, olho: C.mVol.uniforms.olho };
C.mapa = id => { const a = AR_MAPA[id] || [.005, .55]; C.mVol.uniforms.dens.value = a[0]; C.mVol.uniforms.g.value = a[1]; TIPO = id === 'selva' ? 1 : id === 'trincheira' ? 2 : 0; };
C.volume = (sun, cam, depth, t) => {      // prepara; quem chama desenha com postPass
  const u = C.mVol.uniforms, s = sun.shadow; u.tDepth.value = depth; u.invVP.value.multiplyMatrices(cam.matrixWorld, cam.projectionMatrixInverse); u.olho.value.setFromMatrixPosition(cam.matrixWorld);
  u.solD.value.copy(GFX.skyMat.uniforms.sunDir.value).normalize(); u.solC.value.copy(sun.color).multiplyScalar(sun.intensity); u.temSom.value = sun.castShadow && s.map ? 1 : 0; u.tSom.value = s.map ? s.map.texture : null; u.somM.value.copy(s.matrix); u.tempo.value = 0;
  return C.mVol;
};

/* ================= desfoque de movimento (câmera) ================= */
const ANT = { ok: false, vp: new T.Matrix4(), p: new V3() }, vpA = new T.Matrix4(), pA = new V3();
C.BORRAO = `
  uniform sampler2D tDepth; uniform mat4 repro; uniform vec3 borr; // borr: força, m10, m14 da projeção
  float longe(vec2 uv){ return borr.z / ((texture2D(tDepth, uv).x * 2. - 1.) + borr.y); }
  vec3 borrado(sampler2D t, vec2 uv, vec3 c, vec2 px){
    if (borr.x <= 0. || longe(uv) < 1.4) return c;                      // arma e mãos nunca borram
    vec4 a = repro * vec4(uv * 2. - 1., texture2D(tDepth, uv).x * 2. - 1., 1.); vec2 v = (uv - (a.xy / a.w * .5 + .5)) * borr.x; float l = length(v); if (l < px.x * 1.5) return c;
    v *= min(1., .022 / l); float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5, w = 1.; vec3 s = c;
    for (int i = 0; i < 6; i++) { vec2 q = uv + v * ((float(i) + .5 + n) / 6. - .5); if (longe(q) > 1.4) { s += max(texture2D(t, q).rgb, 0.); w += 1.; } }
    return s / w; }`;
C.uBorrao = { tDepth: { value: null }, repro: { value: new T.Matrix4() }, borr: { value: new V3() } };
C.borrao = (cam, depth, dt, on, mira) => {
  const u = C.uBorrao; pA.setFromMatrixPosition(cam.matrixWorld); vpA.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); u.tDepth.value = depth;
  // obturador de 1/120 s: com poucos quadros por segundo o rastro não cresce junto; mirando quase some
  const k = on && C.ligado.borrao && ANT.ok && ANT.p.distanceToSquared(pA) < 4 ? Math.min(.55, .0083 / Math.max(dt, .004)) * (1 - .8 * mira) : 0;
  u.repro.value.copy(vpA).invert().premultiply(ANT.vp); u.borr.value.set(k, cam.projectionMatrix.elements[10], cam.projectionMatrix.elements[14]);
  ANT.vp.copy(vpA); ANT.p.copy(pA); ANT.ok = true;
};

/* ================= partículas do ar, calculadas na placa =================
   Cada ponto só guarda números sorteados: posição, balanço e giro saem do tempo no vertex shader, sempre em volta da câmera.
   A grade de oclusão diz se ali bate sol (a poeira acende dentro do facho) e se há telhado (folha não cai dentro de casa). */
let AR = null, TIPO = 0; const AU = { t: { value: 0 }, olho: { value: new V3() }, solC: { value: new T.Color() }, ceuC: { value: new T.Color() }, alt: { value: 500 }, tipo: { value: 0 }, gOccT: U.gOccT, gOccO: U.gOccO, gOccS: U.gOccS };
function cria() {
  const N = 1600, r = new Float32Array(N * 4); for (let i = 0; i < N * 4; i++) r[i] = Math.random();
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('sorte', new T.BufferAttribute(r, 4));
  AR = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, uniforms: AU, vertexShader: `
    uniform highp sampler3D gOccT; uniform vec3 gOccO, gOccS, olho, solC, ceuC; uniform float t, alt, tipo; attribute vec4 sorte; varying vec4 vC; varying vec2 vG;
    void main(){
      float folha = step(.5, tipo) * step(tipo, 1.5) * step(.8, sorte.w), cinza = step(1.5, tipo) * step(.55, sorte.w); vec3 cx = vec3(22., 9., 22.);
      vec3 v = mix(vec3(.10, -.015, .06), vec3(.45, -.85, .25), folha); v = mix(v, vec3(.5, -.35, .2), cinza); v *= .6 + .8 * sorte.z;
      vec3 p = sorte.xyz * cx + v * t + vec3(sin(t * (.4 + sorte.w) + sorte.x * 40.), .4 * sin(t * .6 + sorte.y * 50.), cos(t * (.35 + sorte.z) + sorte.z * 40.)) * mix(.22, .5, folha);
      p = olho + mod(p - olho + cx * .5, cx) - cx * .5; vec2 o = texture(gOccT, (p - gOccO) * gOccS).rg;
      vec4 m = viewMatrix * vec4(p, 1.); float d = -m.z, tam = mix(mix(.006, .013, sorte.w), .055, folha); tam = mix(tam, .017, cinza);
      float a = smoothstep(.5, 1.6, d) * (1. - smoothstep(7., 11., d)) * step(.02, p.y); a *= mix(1., smoothstep(.35, .7, o.r), max(folha, cinza));
      vec3 L = solC * o.g * mix(.5, .32, folha) + ceuC * (.25 + .75 * o.r) * .5;
      vC = vec4(L * mix(mix(vec3(.95, .9, .8), vec3(.32, .36, .10), folha), vec3(.62), cinza), a * mix(.16 + .5 * o.g, .95, max(folha, cinza * .7)));
      vG = vec2(folha, t * (1. + sorte.x * 2.) + sorte.y * 6.28); gl_Position = projectionMatrix * m; gl_PointSize = max(1.2, tam * alt * projectionMatrix[1][1] / max(d, .1)); if (a < .01) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `varying vec4 vC; varying vec2 vG; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float c = cos(vG.y), s = sin(vG.y); vec2 f = mat2(c, -s, s, c) * q; f.y *= 1. + 2.2 * abs(sin(vG.y * .7));
      float a = mix(1. - smoothstep(.2, 1., length(q)), 1. - smoothstep(.85, 1., length(vec2(f.x, f.y * 1.8 / max(.15, 1. - f.x * f.x)))), vG.x); if (a * vC.a < .01) discard; gl_FragColor = vec4(vC.rgb, a * vC.a);
      #include <tonemapping_fragment>
      #include <encodings_fragment>
    }` }));
  AR.frustumCulled = false; AR.renderOrder = 3; AR.raycast = () => { }; AR.name = 'ar'; return AR;
}
C.ar = (cena, cam, sun, hemi, t, alt, n) => {
  if (!n) { if (AR) AR.visible = false; return; } if (!AR) cena.add(cria()); AR.visible = true; AR.geometry.setDrawRange(0, n);
  AU.t.value = t % 9000; AU.olho.value.setFromMatrixPosition(cam.matrixWorld); AU.solC.value.copy(sun.color).multiplyScalar(sun.intensity * .32); AU.ceuC.value.copy(hemi.color).multiplyScalar(hemi.intensity); AU.alt.value = alt * .5; AU.tipo.value = TIPO;
};
C.sups = () => SUP;
C.estado = () => ({ reflexo: RU.cEspK.value, sup: SUP.length, rt: RT.rt ? [RT.rt.width, RT.rt.height] : null, borr: C.uBorrao.borr.value.x, ar: AR && AR.visible ? AR.geometry.drawRange.count : 0 });
})(typeof window !== 'undefined' ? window : globalThis);
