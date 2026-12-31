/* Arena Split v16 — núcleo gráfico (window.GFX): cor linear, materiais PBR, céu, luz ambiente, oclusão do céu e exposição.
   Carregar depois de lib/three.min.js e ANTES de chars.js e game.js. O game.js chama GFX.init({ renderer, scene, hemi, sun }).

   Fluxo de cor (igual em todos os níveis): cor hexadecimal e albedo em sRGB -> conta linear -> exposição -> GFX_CURVE -> sRGB.
   No three r147 o toneMapping também age ao desenhar em alvo HDR; por isso, com pós-processamento ligado, o renderer fica
   sem toneMapping e a MESMA curva entra uma vez só, no passe final. A neblina do r147 é somada depois da codificação;
   aqui ela passa para antes da curva.

   Níveis: baixo/medio = Lambert (oclusão calculada por vértice) · alto/ultra = Standard (oclusão por pixel, ambiente por imagem). */
(function (G) {
'use strict';
const T = G.THREE;
T.ColorManagement.legacyMode = false;            // new Color(0xRRGGBB) passa a guardar o valor linear
const BASE = (G.AS_BASE || '') + '../assets/tex/';
const s2l = c => c < .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4);

/* ================= curva de filme (aproximação polinomial da AgX, de B. Wrensch, licença MIT) ================= */
const CURVE = `
// a mistura entre canais da AgX entra só a 45%: inteira, vermelho ao sol virava rosa e azul virava roxo
vec3 gfxCurve(vec3 c){
  c = mat3(0.9291156, 0.01904771, 0.01906904, 0.03529512, 0.9453109, 0.03529512, 0.03565069, 0.03562476, 0.9456143) * max(c, vec3(0.));
  c = clamp((log2(max(c, vec3(1e-6))) + 12.47393) / 16.5, 0., 1.);
  vec3 a = c * c, b = a * a;
  c = 15.5 * b * a - 40.14 * b * c + 31.96 * b - 6.868 * a * c + .4298 * a + .1191 * c - .00232;
  c = pow(max(c, vec3(0.)), vec3(1.28)); float l = dot(c, vec3(.2126, .7152, .0722)); c = l + (c - l) * 1.06;   // contraste e cor
  c = mat3(1.077891, -0.02092945, -0.02095532, -0.03878255, 1.060096, -0.03878608, -0.0391766, -0.03914865, 1.059765) * c;
  return pow(clamp(c, 0., 1.), vec3(2.2));       // devolve linear: quem chama codifica em sRGB
}`;
/* a mesma curva já somada à codificação sRGB, com um logaritmo no lugar de 15 potências por ponto da tela: polinômios ajustados
   à curva acima (erro máximo 1,2 em 255, médio 0,5 em 200 mil cores). Usada onde a curva entra direto no material (níveis leves). */
const RAPIDA = `
vec3 gfxRapida(vec3 c){
  c = mat3(0.9291156, 0.01904771, 0.01906904, 0.03529512, 0.9453109, 0.03529512, 0.03565069, 0.03562476, 0.9456143) * max(c, vec3(0.));
  c = clamp((log2(max(c, vec3(1e-6))) + 12.47393) / 16.5, 0., 1.);
  c = max((((((22.879087 * c - 65.614977) * c + 63.569897) * c - 23.486197) * c + 3.8484986) * c - .2020246) * c + .00194897, vec3(0.));
  c = clamp(mat3(1.129809, -0.034941, -0.034969, -0.084019, 1.080789, -0.084026, -0.045859, -0.04583, 1.119019) * c, 0., 1.);
  return clamp(c * ((-.12745873 * c + 1.17762778) * c - .0260722) / (c + .025), 0., 1.);
}`;
// a mesma curva em JS (cor de fundo do nível baixo, que não desenha o céu)
function curveJS(r, g, b) {
  const m = (M, v) => [0, 1, 2].map(i => M[i] * v[0] + M[i + 3] * v[1] + M[i + 6] * v[2]);
  let c = m([0.9291156, 0.01904771, 0.01906904, 0.03529512, 0.9453109, 0.03529512, 0.03565069, 0.03562476, 0.9456143], [r, g, b]);
  c = c.map(x => { x = Math.min(1, Math.max(0, (Math.log2(Math.max(x, 1e-6)) + 12.47393) / 16.5)); const a = x * x, d = a * a; return Math.pow(Math.max(0, 15.5 * d * a - 40.14 * d * x + 31.96 * d - 6.868 * a * x + .4298 * a + .1191 * x - .00232), 1.28); });
  const l = c[0] * .2126 + c[1] * .7152 + c[2] * .0722; c = c.map(x => l + (x - l) * 1.06);
  return m([1.077891, -0.02092945, -0.02095532, -0.03878255, 1.060096, -0.03878608, -0.0391766, -0.03914865, 1.059765], c).map(x => Math.pow(Math.min(1, Math.max(0, x)), 2.2));
}

/* ================= trechos do three trocados uma vez, antes de compilar qualquer coisa ================= */
const C = T.ShaderChunk;
C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', CURVE + '\nvec3 CustomToneMapping( vec3 color ) { return gfxCurve( color * toneMappingExposure ); }');
// neblina em luz linear, antes da curva (na tela o three entrega fogColor já em sRGB: desfaz)
// nos materiais iluminados a cor da neblina chega linear por uniforme próprio e a saída já vem codificada (GFX_RAPIDA)
C.encodings_fragment = '#ifndef GFX_RAPIDA\n' + C.encodings_fragment + '\n#endif';
C.tonemapping_fragment = C.fog_fragment.replace('fogColor, fogFactor', 'gfxFog, fogFactor').replace('gl_FragColor.rgb = mix', `
	#if defined( GFX_RAPIDA )
		vec3 gfxFog = gFogL;
	#elif defined( TONE_MAPPING )
		vec3 gfxFog = mix( fogColor / 12.92, pow( ( fogColor + .055 ) / 1.055, vec3( 2.4 ) ), step( .04045, fogColor ) );
	#else
		vec3 gfxFog = fogColor;
	#endif
	gl_FragColor.rgb = mix`) + '\n#ifdef GFX_RAPIDA\n\tgl_FragColor.rgb = gfxRapida( gl_FragColor.rgb * toneMappingExposure );\n#else\n' + C.tonemapping_fragment + '\n#endif';
C.fog_fragment = '';
// céu por imagem substitui a luz hemisférica só em quem recebe o ambiente; os outros continuam com ela
C.lights_fragment_begin = `
#ifdef GFX_OCC
	vec2 gOcc = vec2( 1. );
	#if GFX_OCC == 2
		gOcc = texture( gOccT, ( vGW + inverseTransformDirection( normal, viewMatrix ) * .7 - gOccO ) * gOccS ).rg;
	#else
		gOcc = vec2( vGO.x, .22 + .78 * vGO.y );        // sem mapa de sombra a grade é grosseira: não apaga o sol por inteiro
	#endif
	gOcc = mix( vec2( 1. ), gOcc, gOccK );
#endif
` + C.lights_fragment_begin.replace('( NUM_HEMI_LIGHTS > 0 )', '( NUM_HEMI_LIGHTS > 0 ) && ! ( defined( USE_ENVMAP ) && defined( STANDARD ) )')
  .replace(/(getDirectionalLightInfo\([^;]*;)/, `$1
		#ifdef GFX_OCC
			directLight.color *= smoothstep( 0., .1, dot( geometryNormal, directLight.direction ) );   // face de costas para o sol não acende pelo relevo
			directLight.visible = dot( geometryNormal, directLight.direction ) > 0.;                                    // e nem consulta o mapa de sombra
			#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
				directLight.color *= receiveShadow ? mix( 1., gOcc.y, smoothstep( .8, 1., 2. * max( abs( vDirectionalShadowCoord[ i ].x - .5 ), abs( vDirectionalShadowCoord[ i ].y - .5 ) ) ) ) : gOcc.y;
			#else
				directLight.color *= gOcc.y;
			#endif
		#endif`)
  .replace(/(getPointLightInfo\([^]*?)(RE_Direct\( directLight, geometry, material, reflectedLight \);)/, '$1if ( directLight.visible ) $2')      // lâmpada apagada ou fora do alcance não paga a conta do brilho
  .replace(/(getSpotLightInfo\([^]*?)(RE_Direct\( directLight, geometry, material, reflectedLight \);)/, '$1if ( directLight.visible ) $2')
  .replace(/(getDirectionalLightInfo\([^]*?)directLight\.color \*= all\( bvec2\( directLight\.visible, receiveShadow \) \) \? (getShadow\([^;]*\)) : 1\.0;([^]*?)RE_Direct\( /, '$1if ( directLight.visible && receiveShadow ) directLight.color *= $2;$3if ( directLight.visible ) RE_Direct( ')
  .replace('getPointLightInfo( pointLight, geometry, directLight );', 'directLight.visible = false; if ( pointLight.color.r + pointLight.color.g + pointLight.color.b > 0. ) getPointLightInfo( pointLight, geometry, directLight );')
  .replace('getSpotLightInfo( spotLight, geometry, directLight );', 'directLight.visible = false; if ( spotLight.color.r + spotLight.color.g + spotLight.color.b > 0. ) getSpotLightInfo( spotLight, geometry, directLight );');
C.aomap_fragment += `
#ifdef GFX_OCC
	float gA = gOcc.x;
	#ifdef GFX_ORM
		gA *= texelRoughness.r;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		reflectedLight.indirectDiffuse *= gEnvK; reflectedLight.indirectSpecular *= gEnvK * mix( .06, 1., gA * gA );
	#endif
	// onde não se vê céu, a luz ambiente é o rebote das paredes: neutro e quase sem direção
	reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * gA + material.diffuseColor * gFloor * ( 1. - gA ) * ( .9 + .1 * inverseTransformDirection( normal, viewMatrix ).y );
#endif`;
C.worldpos_vertex += `
#ifdef GFX_OCC
	vec4 gwp = vec4( transformed, 1. );
	#ifdef USE_INSTANCING
		gwp = instanceMatrix * gwp;
	#endif
	vGW = ( modelMatrix * gwp ).xyz;
	#if GFX_OCC == 1
		vGO = vec2( 1. );
		#ifdef GFX_OCCB
			vGO = goccb;                              // malha parada: já veio lida da grade (GFX.assa), sem textura 3D por vértice
		#elif __VERSION__ == 300
			vGO = texture( gOccT, ( vGW + inverseTransformDirection( transformedNormal, viewMatrix ) * .7 - gOccO ) * gOccS ).rg;
		#endif
		#ifdef GFX_OCCA
			vGO.x *= .35 + .65 * gocc;
		#endif
	#endif
#endif`;
C.metalnessmap_fragment += '\n#ifdef GFX_ORM\n\tmetalnessFactor = texelRoughness.b;\n#endif\n';
C.uv_vertex += '\n#if defined( USE_UV ) && defined( GFX_UV )\n\tvUv *= gUvK;\n#endif\n';
// variação larga (../assets/tex/macro.webp, uma repetição a cada 17 m do mundo): quebra a repetição vista de longe
C.map_fragment += `
#ifdef GFX_MACRO
	diffuseColor.rgb *= .62 + .76 * texture2D( gMacT, vec2( vGW.x + vGW.y * .6, vGW.z + vGW.y * .37 ) / 17. ).r;
#endif`;

/* ================= uniformes comuns a todos os materiais iluminados ================= */
const px1 = (a, srgb) => { const t = new T.DataTexture(new Uint8Array(a), 1, 1); t.wrapS = t.wrapT = T.RepeatWrapping; if (srgb) t.encoding = T.sRGBEncoding; t.needsUpdate = true; return t; };
/* texturas de 1 ponto: enquanto a definitiva não chega o material já compila com todos os encaixes. Trocar o ponto pela imagem
   não recompila nada: o quadro não engasga no meio da partida e o aquecimento vale desde o começo. */
const WHITE1 = px1([255, 255, 255, 255], true), FLATN = px1([128, 128, 255, 255]), ORM1 = {}, orm1 = me => ORM1[me] || (ORM1[me] = px1([255, 255, Math.round(me * 255), 255]));
const empty3 = new T.Data3DTexture(new Uint8Array([255, 255]), 1, 1, 1); empty3.format = T.RGFormat; empty3.unpackAlignment = 1; empty3.needsUpdate = true;
const grey = new T.DataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1); grey.needsUpdate = true;
const U = { gMacT: { value: grey }, gOccT: { value: empty3 }, gOccO: { value: new T.Vector3() }, gOccS: { value: new T.Vector3(1, 1, 1) }, gOccK: { value: 1 }, gFloor: { value: new T.Vector3(.25, .23, .2) }, gEnvK: { value: 1 }, gFogL: { value: new T.Color() } };
let LEVEL = 'baixo', HI = false, GEN = 0, GL2 = true;
const occMode = () => HI && GL2 ? 2 : 1;
const HEADV = () => `#define GFX_OCC ${occMode()}
varying vec3 vGW; varying vec2 vGO;
#if __VERSION__ == 300
uniform highp sampler3D gOccT;
#endif
uniform vec3 gOccO, gOccS; uniform vec2 gUvK;
#ifdef GFX_OCCA
attribute float gocc;
#endif
#ifdef GFX_OCCB
attribute vec2 goccb;
#endif
`, HEADF = () => `#define GFX_OCC ${occMode()}
varying vec3 vGW; varying vec2 vGO;
#if GFX_OCC == 2
uniform highp sampler3D gOccT;
#endif
uniform vec3 gOccO, gOccS, gFloor; uniform float gOccK, gEnvK; uniform sampler2D gMacT; uniform vec3 gFogL;
#ifdef TONE_MAPPING
#define GFX_RAPIDA
${RAPIDA}
#endif
`;
// o mesmo material troca de Lambert para Standard: os uniformes ficam num conjunto único por renderer
function patch(sh, r) {
  const store = this._gu || (this._gu = new WeakMap()); let S = store.get(r); if (!S) store.set(r, S = {});
  for (const k in sh.uniforms) if (!(k in S)) S[k] = sh.uniforms[k];
  Object.assign(S, U); S.gUvK = this._uvk || (this._uvk = { value: new T.Vector2(1, 1) }); sh.uniforms = S;
  sh.vertexShader = HEADV() + sh.vertexShader; sh.fragmentShader = HEADF() + sh.fragmentShader;
  if (this.tg) want(this.tg);
}
const pkey = function () { return 'gfx' + occMode(); };
[T.MeshLambertMaterial, T.MeshPhongMaterial, T.MeshStandardMaterial].forEach(K => { K.prototype.onBeforeCompile = patch; K.prototype.customProgramCacheKey = pkey; });
// trocar o nível soma 1 à versão de TODO material, visível ou guardado: ninguém fica com o shader velho
Object.defineProperty(T.Material.prototype, 'version', { configurable: true, get() { return this._ver + GEN + (this.tg ? this.tg.gen : 0); }, set(v) { this._ver = v - GEN - (this.tg ? this.tg.gen : 0); } });

/* ================= tipos de superfície =================
   m = metros por repetição · ro/me = rugosidade e metal sem textura · c = cor média (sRGB) quando falta o arquivo */
const TIPOS = {
  concreto: { m: 3, ro: .88, me: 0, c: 0x8f8c87 }, concreto_piso: { m: 4, ro: .7, me: 0, c: 0x97958f }, asfalto: { m: 2.5, ro: .9, me: 0, c: 0x53524f }, reboco: { m: 3.5, ro: .9, me: 0, c: 0xc2bbac },
  tijolo: { m: 2, ro: .9, me: 0, c: 0x906758 }, bloco: { m: 2.4, ro: .92, me: 0, c: 0x928f87 }, osb: { m: 2, ro: .78, me: 0, c: 0xb4946c }, madeira: { m: 1.6, ro: .8, me: 0, c: 0xa4835d },
  chapa: { m: 2, ro: .55, me: .1, c: 0xb4b3ae }, metal_pintado: { m: 2, ro: .5, me: 0, c: 0xb7b5b0 }, aco: { m: 1, ro: .4, me: .95, c: 0x9d9c98 }, ferrugem: { m: 1.5, ro: .9, me: 0, c: 0x6d4833 },
  terra: { m: 3, ro: .97, me: 0, c: 0x7c6047 }, lama: { m: 3, ro: .6, me: 0, c: 0x685342 }, areia: { m: 3, ro: .95, me: 0, c: 0xbda67f }, grama: { m: 2, ro: .9, me: 0, c: 0x676f3c }, casca: { m: 1.5, ro: .95, me: 0, c: 0x614f3f },
  folha: { m: 1, ro: .6, me: 0, c: 0x586b35 }, telha: { m: 2, ro: .88, me: 0, c: 0x8e5f4a }, tecido: { m: .5, ro: .95, me: 0, c: 0xb2b1ab }, borracha: { m: .6, ro: .88, me: 0, c: 0x3d3c3a }, polimero: { m: .5, ro: .55, me: 0, c: 0x807e7b },
  vidro: { m: 1, ro: .06, me: 0, c: 0x788079 }, neve: { m: 4, ro: .75, me: 0, c: 0xdde1e6 }
};
const TG = {};                                     // estado das texturas por tipo
function tgOf(t) { return TG[t] || (TG[t] = { t, gen: 0, m: TIPOS[t].m, lin: new T.Color(TIPOS[t].c).toArray(), hi: {}, lo: {}, st: {} }); }
let IDX = null, IDXP = null, ANISO = 4;
function loadIdx() { return IDXP || (IDXP = fetch(BASE + 'tex.json').then(r => r.ok ? r.json() : null).catch(() => null).then(j => { IDX = (j && (j.tipos || j)) || {}; for (const t in IDX) if (TIPOS[t]) { const g = tgOf(t), d = IDX[t] || {}; g.m = +(d.metros || d.m || d) || g.m; if (Array.isArray(d.linear)) g.lin = d.linear; } })); }
const LD = new T.TextureLoader();
/* ---------- fila de download ----------
   etapa 0 = precisa para jogar (sai na hora) · etapa 1 = conjunto grande do PC: só depois de GFX.libera(), poucos por vez, um
   conjunto aplicado por quadro. LEVE (celular e TV) nunca entra na etapa 1: usa a cor pequena em qualquer nível. */
const LEVE = !!(typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches || 'ontouchstart' in G || (typeof navigator !== 'undefined' && /SMART-TV|SmartTV|Tizen|Web0S|webOS|NetCast|BRAVIA|HbbTV|AFT|CrKey|Android TV/i.test(navigator.userAgent)));
const FILA = []; let LIVRE = false, ABERTOS = 0;
function anda() { while (LIVRE && ABERTOS < 2 && FILA.length) { const f = FILA.shift(); ABERTOS++; const fim = () => { ABERTOS--; anda(); }; Promise.resolve().then(f).then(fim, fim); } }
const depois = f => new Promise((ok, no) => { FILA.push(() => Promise.resolve(f()).then(ok, no)); anda(); });
let vez = Promise.resolve(); const umPorQuadro = f => (vez = vez.then(() => new Promise(ok => { const q = G.requestAnimationFrame && !G.document.hidden ? requestAnimationFrame : k => setTimeout(k, 16); q(() => { f(); ok(); }); })));
// decodifica fora do quadro: senão a imagem é aberta no meio do desenho
const pronta = t => t && t.image && t.image.decode ? t.image.decode().then(() => t, () => t) : t;
// nitidez do chão visto de lado no médio: só os tipos de piso, 2 leituras no toque e 4 no PC. No baixo fica 1
const PISO = { terra: 1, concreto_piso: 1, asfalto: 1 }, anisoLeve = t => LEVEL === 'medio' && PISO[t] ? Math.min(LEVE ? 2 : 4, ANISO) : 1;
function pisoNitido() { if (HI) return; for (const t in PISO) { const a = TG[t] && TG[t].lo.a, n = anisoLeve(t); if (a && a.anisotropy !== n) { a.anisotropy = n; a.needsUpdate = true; } } }
function loadTex(file, srgb) { return new Promise((ok, no) => LD.load(BASE + file, t => { t.wrapS = t.wrapT = T.RepeatWrapping; if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = HI ? ANISO : 1; ok(pronta(t)); }, undefined, no)); }
// pede as texturas do tipo só quando um material dele vai mesmo ser desenhado; falhou = fica a cor média ou o desenho provisório
function want(g) {
  if (!g.st.lo) { g.st.lo = 1; loadIdx().then(() => { if (IDX[g.t]) return loadTex(g.t + '_a_m.webp', true).then(a => { if (!HI) a.anisotropy = anisoLeve(g.t); g.lo = { a, n: null, r: null }; g.gen++; GFX.dirty = true; if (HI && g.hi.a) a.dispose(); }); }).catch(() => { }); }
  if (!HI || LEVE || g.st.hi) return; g.st.hi = 1;
  depois(() => loadIdx().then(() => { if (!HI) { g.st.hi = 0; return; } if (!IDX[g.t]) return;
    if (U.gMacT.value === grey && !want.mac) { want.mac = 1; loadTex('macro.webp').then(t => { U.gMacT.value = t; }).catch(() => { }); }
    return Promise.all([loadTex(g.t + '_a.webp', true), loadTex(g.t + '_n.webp').catch(() => null), loadTex(g.t + '_r.webp').catch(() => null)]).then(([a, n, r]) => umPorQuadro(() => { g.hi = { a, n: n || null, r: r || null }; g.gen++; GFX.dirty = true; if (HI && g.lo.a) g.lo.a.dispose(); }));
  })).catch(() => { });
}
const real = m => { const g = m.tg; if (!g) return null; const s = HI ? g.hi : g.lo; return s.a ? s : HI && g.lo.a ? g.lo : null; };        // em alto, a cor pequena serve até a grande chegar

/* ================= material único: Lambert em baixo/médio, Standard em alto/ultra ================= */
const DEF = {}; const defs = k => DEF[k] || (DEF[k] = Object.assign(k[0] === '1' ? { STANDARD: '' } : {}, k[1] === '1' ? { GFX_ORM: '' } : {}, k[2] === '1' ? { GFX_MACRO: '' } : {}, k[3] === '1' ? { GFX_UV: '' } : {}, k[4] === '1' ? { GFX_OCCA: '' } : {}, k[5] === '1' ? { GFX_OCCB: '' } : {}));
class GMat extends T.MeshStandardMaterial {
  constructor(o) { super(); this.isGfx = true; this._rough = .85; this._metal = 0; this.bumpScale = .03; if (o) this.setValues(o); }
  copy(s) {
    super.copy(s); if (!s.isGfx) return this;
    this.tg = s.tg; this._col.copy(s._col); this._map = s._map; this._bump = s._bump; this._rough = s._rough; this._metal = s._metal; this._tint = s._tint; this._white = s._white; this.occA = s.occA; this._tile = s._tile;
    return this;
  }
}
const acc = (k, get, set) => Object.defineProperty(GMat.prototype, k, { configurable: true, get, set: set || function () { } });
const NOPE = null, WHITE = new T.Color(1, 1, 1);
acc('type', () => HI ? 'MeshStandardMaterial' : 'MeshLambertMaterial');
acc('isMeshStandardMaterial', () => HI); acc('isMeshLambertMaterial', () => !HI);
acc('map', function () { const s = real(this); return s ? s.a : this._map || (this.tg ? WHITE1 : NOPE); }, function (v) { this._map = v; });
acc('normalMap', function () { if (!HI || !this.tg) return NOPE; const s = real(this); return s && s.n || FLATN; });
acc('roughnessMap', function () { if (!HI || !this.tg) return NOPE; const s = real(this); return s && s.r || orm1(this._metal); });
acc('metalnessMap', () => NOPE);
acc('bumpMap', function () { return HI && this._map && !this.tg && !this.transparent && !this.userData.noBump ? this._map : NOPE; });
acc('roughness', function () { const s = HI && real(this); return s && s.r ? 1 : this._rough; }, function (v) { this._rough = v; });
acc('metalness', function () { return this._metal; }, function (v) { this._metal = v; });
// com a textura definitiva, a cor pedida vira tinta relativa à cor média: o resultado médio continua sendo a cor pedida
acc('color', function () {
  const s = real(this); if (!s) return this._white ? WHITE : this._col; const c = this._cr || (this._cr = new T.Color()); if (!this._tint) return c.setRGB(1, 1, 1);
  const l = this.tg.lin; return c.setRGB(Math.min(2, this._col.r / Math.max(.02, l[0])), Math.min(2, this._col.g / Math.max(.02, l[1])), Math.min(2, this._col.b / Math.max(.02, l[2])));
}, function (v) { this._col = v; });
acc('defines', function () {
  const s = real(this), k = this._uvk || (this._uvk = { value: new T.Vector2(1, 1) });
  if (s) { const t = this.userData.tile || [this.tg.m, this.tg.m]; k.value.set(t[0] / this.tg.m, t[1] / this.tg.m); } else k.value.set(1, 1);
  return defs((HI && !this.fosco ? '1' : '0') + (HI && this.tg ? '1' : '0') + (HI && this.tg && !this.tg.semMacro ? '1' : '0') + (this.tg ? '1' : '0') + (this.occA ? '1' : '0') + (this.occA && !HI && ASSADO ? '1' : '0'));
});

/* ================= oclusão do céu e sol por grade =================
   Grade de 1 m sobre o mapa, montada das caixas de colisão. Para cada direção do céu a visibilidade é varrida camada a
   camada (cada célula herda da vizinha na direção do raio), o que custa uma passada por direção em vez de lançar raios.
   Canal R = quanto do céu a célula enxerga; canal G = quanto do sol (serve de sombra macia onde não há mapa de sombra). */
const DIRS = (() => { const L = [[0, 1, 0, 1.2]]; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .4; L.push([Math.cos(a) * .5, .866, Math.sin(a) * .5, 1]); } for (let i = 0; i < 7; i++) { const a = i * Math.PI * 2 / 7 + .2; L.push([Math.cos(a) * .82, .57, Math.sin(a) * .82, .8]); } for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; L.push([Math.cos(a) * .96, .28, Math.sin(a) * .96, .4]); } return L; })();
let occTex = null, OCD = null, ASSADO = false; const PARADAS = new Set();
// lê a grade para cada vértice de uma malha parada (mesma conta trilinear da placa) e guarda no atributo goccb
function assa(g) {
  const P = g.attributes.position.array, N = g.attributes.normal.array, n = P.length / 3, { d, W, H, x0, y0, z0 } = OCD, sy = W * 2, sz = W * H * 2, out = new Uint8Array(n * 2), cl = (v, m) => v < 0 ? 0 : v > m ? m : v;
  for (let i = 0, k = 0; i < n; i++, k += 3) {
    const x = cl(P[k] + N[k] * .7 - x0 - .5, W - 1.001), y = cl(P[k + 1] + N[k + 1] * .7 - y0 - .5, H - 1.001), z = cl(P[k + 2] + N[k + 2] * .7 - z0 - .5, W - 1.001), a = x | 0, b = y | 0, c = z | 0, u = x - a, v = y - b, w = z - c, o = a * 2 + b * sy + c * sz;
    for (let e = 0; e < 2; e++) { const q = o + e, p = (d[q] * (1 - u) + d[q + 2] * u) * (1 - v) + (d[q + sy] * (1 - u) + d[q + sy + 2] * u) * v, r = (d[q + sz] * (1 - u) + d[q + sz + 2] * u) * (1 - v) + (d[q + sz + sy] * (1 - u) + d[q + sz + sy + 2] * u) * v; out[i * 2 + e] = p * (1 - w) + r * w + .5; }
  }
  const t = g.attributes.goccb; if (t && t.array.length === out.length) { t.array.set(out); t.needsUpdate = true; } else g.setAttribute('goccb', new T.BufferAttribute(out, 2, true));
}
function assaTudo() { if (!OCD || ASSADO) return; PARADAS.forEach(assa); ASSADO = true; }
function buildOcc(OBS, RAMPS, half, sun) {
  const t0 = performance.now(), W = Math.ceil(half) * 2 + 8, H = 18, x0 = -W / 2, y0 = -1, z0 = -W / 2, sy = W, sz = W * H, N = W * W * H;
  const S = new Float32Array(N), V = new Float32Array(N), A = new Float32Array(N);
  const add = (bx0, bx1, by0, by1, bz0, bz1) => {
    const a0 = Math.max(1, Math.floor(bx0 - x0)), a1 = Math.min(W - 2, Math.floor(bx1 - x0 - 1e-4)), b0 = Math.max(1, Math.floor(by0 - y0)), b1 = Math.min(H - 2, Math.floor(by1 - y0 - 1e-4)), c0 = Math.max(1, Math.floor(bz0 - z0)), c1 = Math.min(W - 2, Math.floor(bz1 - z0 - 1e-4));
    for (let c = c0; c <= c1; c++) { const fz = Math.min(1, bz1 - z0 - c) - Math.max(0, bz0 - z0 - c);
      for (let b = b0; b <= b1; b++) { const fy = Math.min(1, by1 - y0 - b) - Math.max(0, by0 - y0 - b);
        for (let a = a0; a <= a1; a++) { const fx = Math.min(1, bx1 - x0 - a) - Math.max(0, bx0 - x0 - a), mn = Math.min(fx, fy, fz), k = mn > 0 ? fx * fy * fz / mn : 0, i = a + b * sy + c * sz; // face mais fina não conta: parede de 25 cm tampa a célula
          S[i] = Math.min(1, S[i] + k); } } } };
  OBS.forEach(o => { if (!o.soft && !o.see && o.t > .3) add(o.x0, o.x1, o.b, o.t, o.z0, o.z1); });
  (RAMPS || []).forEach(r => { const n = Math.max(1, Math.round(r.axis === 'x' ? r.x1 - r.x0 : r.z1 - r.z0)); for (let i = 0; i < n; i++) { const h = r.h0 + (r.h1 - r.h0) * (i + .5) / n; if (h > .4) r.axis === 'x' ? add(r.x0 + (r.x1 - r.x0) * i / n, r.x0 + (r.x1 - r.x0) * (i + 1) / n, 0, h, r.z0, r.z1) : add(r.x0, r.x1, 0, h, r.z0 + (r.z1 - r.z0) * i / n, r.z0 + (r.z1 - r.z0) * (i + 1) / n); } });
  const D = [W, H, W], st = [1, sy, sz];
  function sweep(dx, dy, dz) {
    const d = [dx, dy, dz], ab = d.map(Math.abs), a = ab[1] >= ab[0] && ab[1] >= ab[2] ? 1 : ab[0] >= ab[2] ? 0 : 2, u = a === 0 ? 1 : 0, v = a === 2 ? 1 : 2, sg = d[a] > 0 ? 1 : -1;
    let du = d[u] / ab[a], dv = d[v] / ab[a]; const iu = Math.floor(du), iv = Math.floor(dv); du -= iu; dv -= iv;
    const w00 = (1 - du) * (1 - dv), w10 = du * (1 - dv), w01 = (1 - du) * dv, w11 = du * dv, o = sg * st[a] + iu * st[u] + iv * st[v], ou = st[u], ov = st[v], Nu = D[u], Nv = D[v];
    V.fill(1);
    for (let i = 1; i < D[a] - 1; i++) { const L = (sg > 0 ? D[a] - 1 - i : i) * st[a];
      for (let q = 1; q < Nv - 1; q++) { let p = L + q * ov + ou; for (let k = 1; k < Nu - 1; k++, p += ou) { const e = p + o; V[p] = (V[e] * w00 + V[e + ou] * w10 + V[e + ov] * w01 + V[e + ou + ov] * w11); } }
      // depois da camada pronta, o que é sólido deixa de passar luz para a próxima
      for (let q = 1; q < Nv - 1; q++) { let p = L + q * ov + ou; for (let k = 1; k < Nu - 1; k++, p += ou) if (S[p] > 0) { VS.push(p); VV.push(V[p]); V[p] *= 1 - S[p]; } } }
    for (let i = 0; i < VS.length; i++) V[VS[i]] = VV[i]; VS.length = VV.length = 0;
  }
  const VS = [], VV = [];
  let tw = 0; DIRS.forEach(([x, y, z, w]) => { sweep(x, y, z); tw += w; for (let i = 0; i < N; i++) A[i] += V[i] * w; });
  sweep(sun.x, Math.max(.12, sun.y), sun.z);
  const out = new Uint8Array(N * 2);
  for (let i = 0; i < N; i++) A[i] /= tw;
  for (let c = 0; c < W; c++) for (let b = 0; b < H; b++) for (let a = 0; a < W; a++) { const i = a + b * sy + c * sz; let r = A[i], g = V[i];
    if ((S[i] > .5 || b === 0) && a && c && a < W - 1 && c < W - 1 && b < H - 1) { // dentro de sólido: média das vizinhas livres, para a interpolação não puxar para o escuro
      let n = 0, sr = 0, sg = 0; for (const o of [1, -1, sy, b ? -sy : sy, sz, -sz]) if (S[i + o] <= .5 && (b || o === sy)) { n++; sr += A[i + o]; sg += V[i + o]; } if (n) { r = sr / n; g = sg / n; } }
    out[i * 2] = r * 255; out[i * 2 + 1] = g * 255; }
  OCD = { d: out, W, H, x0, y0, z0 }; ASSADO = false; if (!HI) assaTudo();
  if (occTex) occTex.dispose();
  occTex = new T.Data3DTexture(out, W, H, W); occTex.format = T.RGFormat; occTex.type = T.UnsignedByteType; occTex.minFilter = occTex.magFilter = T.LinearFilter; occTex.unpackAlignment = 1; occTex.needsUpdate = true;
  U.gOccT.value = occTex; U.gOccO.value.set(x0, y0, z0); U.gOccS.value.set(1 / W, 1 / H, 1 / W);
  GFX.occMs = performance.now() - t0; GFX.occGrid = [W, H, W];
}

/* ================= céu, sol, ambiente e exposição por mapa =================
   zen/hor = céu no alto e no horizonte · sun = cor e força · gnd = cor média do chão (rebote) · expo = exposição
   floor = fração da luz ambiente que chega onde não se vê céu (rebote interno) · lamp = força das lâmpadas */
const ENVS = {
  campo: { zen: [0x1c74bc, 1], hor: [0xb0d8ea, 1.1], sun: [0xffecd0, 4.3], gnd: 0x86806f, cloud: .5, expo: .9, floor: [0.78, 0.73, 0.64] },
  porto: { zen: [0x5a80b4, .75], hor: [0xf0c8a0, 1], sun: [0xffbd80, 4.2], gnd: 0x85807a, cloud: .5, expo: 1.0, floor: [1.33, 1.26, 1.15], lamp: 1.4 },
  galpao: { zen: [0x1c2b46, .5], hor: [0x3a4a66, .55], sun: [0xa9c0ff, .5], gnd: 0x85837e, cloud: .3, expo: 1.75, floor: [1.09, 1.09, 1.12], lamp: 1.5, night: 1 },
  selva: { zen: [0x7f98a0, .8], hor: [0xc9d6cf, 1.05], sun: [0xf4f0dc, 2.4], gnd: 0x5c5a38, cloud: .8, expo: 1.02, floor: [0.87, 0.90, 0.64] },
  favela: { zen: [0x247cc4, .95], hor: [0xd4dce4, 1.05], sun: [0xffd9a4, 4.3], gnd: 0x948672, cloud: .45, expo: .88, floor: [0.87, 0.77, 0.64] },
  trincheira: { zen: [0x94a4b4, .95], hor: [0xccd4da, 1.05], sun: [0xeef2fa, .95], gnd: 0x7a7266, cloud: .6, expo: 1.15, floor: [0.81, 0.78, 0.73] },
  cidadela: { zen: [0x1c74c4, 1], hor: [0xb2daec, 1.1], sun: [0xffeccc, 4.3], gnd: 0x8c8880, cloud: .5, expo: .88, floor: [0.78, 0.73, 0.66] }
};
const NIGHT = { zen: [0x101c34, .42], hor: [0x26344e, .5], sun: [0x9db8ff, .42], expo: 1.7 };
const col = (a, out = new T.Color()) => out.set(a[0]).multiplyScalar(a[1]);
const SKYU = { top: { value: new T.Color() }, hor: { value: new T.Color() }, gnd: { value: new T.Color() }, sunDir: { value: new T.Vector3(.4, .6, .3) }, sunCol: { value: new T.Color() }, night: { value: 0 }, cloud: { value: .7 }, gain: { value: 1 }, t: { value: 0 } };
const skyFrag = `uniform vec3 top, hor, gnd, sunCol, sunDir; uniform float night, t, cloud, gain; varying vec3 vD;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
  void main(){
    vec3 d = normalize(vD); float y = max(d.y, 0.); vec3 c = mix(hor, top, pow(y, .5));
    float sd = max(dot(d, normalize(sunDir)), 0.), day = 1. - night;
    c += sunCol * (pow(sd, 6.) * .05 + pow(sd, 60.) * .16) * day;
    #ifndef ENVPASS
      c += sunCol * smoothstep(.99925, .9997, sd) * mix(9., 2.5, night);
    #endif
    if (d.y > 0.) {
      vec2 uv = d.xz / (d.y + .16) * 1.1 + vec2(t * .006, t * .002);
      float q = n(uv) * .5 + n(uv * 2.1 + 3.7) * .26 + n(uv * 4.4 + 9.1) * .14 + n(uv * 9.3) * .1, cl = smoothstep(.44, .8, q) * smoothstep(.0, .22, d.y) * cloud;
      float lit = clamp(1. - (n(uv + normalize(sunDir.xz + .001) * .22) - n(uv)) * 1.3, .84, 1.2);
      vec3 wh = mix(hor, vec3(dot(hor, vec3(.2126, .7152, .0722))) * vec3(1., 1.01, 1.03), .8) * 1.75;   // nuvem branca, só tocada pela cor do horizonte
      c = mix(c, (wh + sunCol * .1 * day) * lit, cl);
      #ifndef ENVPASS
        if (night > .5) { vec2 g = floor(d.xz / (d.y + .25) * 260.); c += vec3(step(.9972, h(g)) * smoothstep(.08, .45, d.y)) * .35 * (1. - cl); }
      #endif
    } else {
      #ifdef ENVPASS
        c = mix(hor, gnd, smoothstep(0., .12, -d.y));
      #else
        c = hor;
      #endif
    }
    #ifndef ENVPASS
      c *= gain;                                    // o céu visto é mais claro que a luz que ele entrega: dia aberto sem lavar o chão
    #endif
    gl_FragColor = vec4(c, 1.);
    #include <tonemapping_fragment>
    #include <encodings_fragment>
  }`;
const skyVert = 'varying vec3 vD; void main(){ vD = (modelMatrix * vec4(position, 0.0)).xyz; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }';
const skyMat = new T.ShaderMaterial({ uniforms: SKYU, vertexShader: skyVert, fragmentShader: skyFrag, side: T.BackSide, depthWrite: false, fog: false });
const envScene = new T.Scene(); envScene.add(new T.Mesh(new T.SphereGeometry(10, 24, 12), new T.ShaderMaterial({ uniforms: SKYU, vertexShader: skyVert, fragmentShader: skyFrag, defines: { ENVPASS: '' }, side: T.BackSide, depthWrite: false, depthTest: false, fog: false })));

let R = null, CX = null, PM = null, envRT = null, envE = 1, envT = 0, envK = -9, cur = null, curK = 0;
const tmpA = new T.Color(), tmpB = new T.Color(), eUp = new T.Color(), eDn = new T.Color();
const lum = c => c.r * .2126 + c.g * .7152 + c.b * .0722;
// luz que o céu entrega para cima e para baixo: a luz hemisférica dos níveis leves sai da mesma conta que a imagem de ambiente
function skyIrr() {
  const h = SKYU.hor.value, z = SKYU.top.value, s = SKYU.sunCol.value, cl = SKYU.cloud.value * .22; eUp.setRGB(0, 0, 0); let w = 0;
  for (let i = 0; i < 12; i++) { const y = (i + .5) / 12, k = Math.sqrt(y); tmpA.copy(h).lerp(z, k); tmpB.copy(h).multiplyScalar(.85).add(tmpA.clone().set(0).copy(z).multiplyScalar(.2)); eUp.r += (tmpA.r * (1 - cl) + tmpB.r * cl) * y; eUp.g += (tmpA.g * (1 - cl) + tmpB.g * cl) * y; eUp.b += (tmpA.b * (1 - cl) + tmpB.b * cl) * y; w += y; tmpA.copy(h).lerp(z, k); }
  eUp.multiplyScalar(1 / w); eUp.r += s.r * .02; eUp.g += s.g * .02; eUp.b += s.b * .02;
}
function envBake(k) {
  if (!HI || !GL2) { if (envRT) { envRT.dispose(); envRT = null; CX.scene.environment = null; } return; }
  if (!PM) { PM = new T.PMREMGenerator(R); const f = PM._setSize; if (f) PM._setSize = function () { return f.call(this, 128); }; }   // céu é liso: 128 basta
  const auto = R.shadowMap.autoUpdate; R.shadowMap.autoUpdate = false; const o = envRT; envRT = PM.fromScene(envScene, 0, .1, 100); R.shadowMap.autoUpdate = auto;
  CX.scene.environment = envRT.texture; if (o) o.dispose(); envE = Math.max(1e-4, lum(eUp)); envK = k; envT = performance.now(); U.gEnvK.value = 1;
}
/* aplica o momento do dia: k = 0 dia do mapa, 1 noite fechada */
function setTime(k, force) {
  const E = cur; if (!E || !CX) return; curK = k; const { scene, hemi, sun } = CX, L = (a, b, out) => col(a, out).lerp(col(b, tmpB), k);
  L(E.zen, NIGHT.zen, SKYU.top.value); L(E.hor, NIGHT.hor, SKYU.hor.value); L(E.sun, NIGHT.sun, SKYU.sunCol.value);
  if (k > 0 && k < 1) SKYU.sunCol.value.multiplyScalar(1 - .75 * Math.sin(k * Math.PI));                  // crepúsculo: o sol some antes de a lua valer
  GFX.noite = E.night ? 1 : k; SKYU.night.value = E.night || k > .55 ? 1 : 0; SKYU.cloud.value = E.cloud * (1 - .5 * k);
  skyIrr(); const s = SKYU.sunCol.value, sy = Math.max(.1, SKYU.sunDir.value.y);
  SKYU.gnd.value.set(E.gnd); const g = SKYU.gnd.value; g.r *= (s.r * sy * .55 + eUp.r * .8); g.g *= (s.g * sy * .55 + eUp.g * .8); g.b *= (s.b * sy * .55 + eUp.b * .8); eDn.copy(g);
  sun.color.copy(s); sun.intensity = 1; hemi.color.copy(eUp); hemi.groundColor.copy(eDn); hemi.intensity = 1;
  const near = E.near, far = E.far * (1 - .4 * k); scene.fog.near = near; scene.fog.far = GFX.fogFar = far; SKYU.gain.value = E.night ? 1 : 1.55 - .55 * k; scene.fog.color.copy(SKYU.hor.value).multiplyScalar(SKYU.gain.value); U.gFogL.value = scene.fog.color;
  const x = GFX.exposure = E.expo * Math.pow(NIGHT.expo / E.expo, E.night ? 0 : k * .85); R.toneMappingExposure = x;
  const c = curveJS(scene.fog.color.r * x, scene.fog.color.g * x, scene.fog.color.b * x); (scene.background || (scene.background = new T.Color())).setRGB(c[0], c[1], c[2]);
  // rebote interno: neutro/quente mesmo com céu azul (senão o piso coberto fica azul-marinho)
  const fl = E.floor, q = (lum(eUp) * .75 + lum(eDn) * .45) * (1 + 1.1 * k); U.gFloor.value.set(fl[0] * q, fl[1] * q, fl[2] * q);
  // de dia para a noite a imagem de ambiente é refeita em poucos degraus; entre eles só a força acompanha
  const now = performance.now(); if (force || (Math.abs(k - envK) > .001 && (Math.abs(k - envK) > .22 || k === 0 || k >= .9) && now - envT > 900)) envBake(k); else U.gEnvK.value = lum(eUp) / envE;
}

/* ================= sombra do sol: acompanha a câmera, presa à grade do próprio mapa de sombra ================= */
const vf = new T.Vector3(), vr = new T.Vector3(), vu = new T.Vector3(), vc = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
// k: 0 cheia, 1 metade da resolução, 2 um quarto e mais curta (controlador de qualidade)
function shadowCfg(sun, on, k = 0) {
  sun.castShadow = on; if (!on) return; R.shadowMap.autoUpdate = false; R.shadowMap.needsUpdate = true; const q = LEVEL === 'ultra', S = (q ? 4096 : 2048) >> k, rr = (q ? 40 : 28) * (k > 1 ? .7 : 1), s = sun.shadow, c = s.camera;
  c.left = c.bottom = -rr; c.right = c.top = rr; c.near = 1; c.far = 150; c.updateProjectionMatrix(); s.bias = -.00012; s.normalBias = .02; s.radius = 1;
  if (s.mapSize.x !== S || !s.map) { s.mapSize.set(S, S); if (s.map) { s.map.dispose(); s.map = null; } }
}
function shadowFollow(sun, cam) {
  const d = SKYU.sunDir.value, c = sun.shadow.camera, tx = c.right * 2 / sun.shadow.mapSize.x;
  cam.getWorldDirection(vf); vf.y = 0; if (vf.lengthSq() > 1e-4) vf.normalize(); vc.setFromMatrixPosition(cam.matrixWorld).addScaledVector(vf, c.right * .55); vc.y = 0;   // cobre mais à frente do que atrás
  vr.crossVectors(UP, d).normalize(); vu.crossVectors(d, vr); const a = Math.round(vc.dot(vr) / tx) * tx, b = Math.round(vc.dot(vu) / tx) * tx, e = vc.dot(d);
  vc.set(0, 0, 0).addScaledVector(vr, a).addScaledVector(vu, b).addScaledVector(d, e); sun.target.position.copy(vc); sun.position.copy(vc).addScaledVector(d, 75); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
}

// tela dividida: o sol cobre o mapa inteiro num passe só, igual para todas as telas
function shadowTudo(sun, half) {
  const c = sun.shadow.camera, rr = half * 1.18; if (c.right !== rr) { c.left = c.bottom = -rr; c.right = c.top = rr; c.updateProjectionMatrix(); }
  sun.target.position.set(0, 0, 0); sun.position.copy(SKYU.sunDir.value).multiplyScalar(75); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
}

/* ================= contrato público ================= */
const MATS = new Map();
const GFX = G.GFX = {
  CURVE, TIPOS, uniforms: U, skyMat, GMat, exposure: 1, fogFar: 100, occMs: 0, dirty: false, ENVS,
  level: () => LEVEL, hi: () => HI,
  init(c) {
    CX = c; R = c.renderer; GL2 = R.capabilities.isWebGL2; ANISO = Math.min(8, R.capabilities.getMaxAnisotropy()); GFX.output(R); return GFX;
  },
  // saída de um renderer que desenha direto na tela (a vitrine do soldado também usa)
  output(r, expo) { r.outputEncoding = T.sRGBEncoding; r.toneMapping = T.CustomToneMapping; if (expo) r.toneMappingExposure = expo; },
  setPost(on) { const t = on ? T.NoToneMapping : T.CustomToneMapping; if (R.toneMapping !== t) R.toneMapping = t; },
  // material solto (cor ou desenho próprio, sem tipo do contrato)
  lam: o => new GMat(o),
  /* material do contrato, em cache. opções: color (tinta), tile (metros por repetição [u, v] ou número), vertexColors, side,
     map (desenho provisório até a textura do tipo existir; mapCor: true = o desenho já tem a cor, não pintar de novo), e qualquer propriedade de MeshStandardMaterial */
  mat(tipo, o = {}) {
    if (!TIPOS[tipo]) { console.warn('GFX.mat: tipo desconhecido', tipo); tipo = 'concreto'; }
    const key = tipo + JSON.stringify(o, (k, v) => v && v.isTexture ? v.uuid : v && v.isColor ? v.getHex() : v); let m = MATS.get(key); if (m) return m;
    const D = TIPOS[tipo], { color, tile, mapCor, ...r } = o; m = new GMat(Object.assign({ roughness: D.ro, metalness: D.me }, r)); m.name = tipo;
    m.tg = tgOf(tipo); m._ver -= m.tg.gen; m._tint = color !== undefined; m._white = !!mapCor; m._col.set(color !== undefined ? color : o.map ? 0xffffff : D.c);
    m.userData.tile = tile ? (Array.isArray(tile) ? tile : [tile, tile]) : [D.m, D.m]; MATS.set(key, m); return m;
  },
  setLevel(q) {
    if (q === LEVEL && GEN) return; const was = HI; LEVEL = q; HI = q === 'alto' || q === 'ultra'; GEN++; if (!HI) assaTudo(); else for (const t in TG) if (TG[t].st.lo && !TG[t].st.hi) want(TG[t]);
    if (was !== HI) for (const t in TG) { const s = was ? TG[t].hi : TG[t].lo; for (const k in s) if (s[k]) s[k].dispose(); }      // tira da placa o conjunto que saiu de uso
    pisoNitido(); if (cur) setTime(curK, true);
  },
  /* céu, ambiente, exposição e neblina do mapa. E = env do mapa (posição do sol e distâncias) */
  env(id, E, OBS, RAMPS, half) {
    const P = ENVS[id] || { zen: [E.hemi[0], .9], hor: [E.bg, 1], sun: [E.sun[0], E.sun[1] * 4], gnd: E.hemi[1], cloud: .6, expo: .65, floor: [0.81, 0.76, 0.70] };
    const fz = P.night ? [1, 1.25] : [1.6, 1.9];                 // de dia, a 40 m o objeto ainda tem cor e contorno; a névoa só fecha o fundo
    cur = Object.assign({ near: E.near * fz[0], far: E.far * fz[1] * (LEVEL === 'baixo' ? .9 : LEVEL === 'ultra' ? 1.2 : 1.05) }, P); SKYU.sunDir.value.set(E.sun[2], E.sun[3], E.sun[4]).normalize();
    if (OBS && GL2) buildOcc(OBS, RAMPS, half, SKYU.sunDir.value); setTime(0, true); return cur;
  },
  setTime, shadowCfg, shadowFollow, shadowTudo, buildOcc,
  // malha parada do mapa: entra na oclusão assada dos níveis leves (chamar antes de GFX.env; GFX.solta tira)
  parada: g => { PARADAS.add(g); }, soltaParadas: () => PARADAS.clear(),
  /* imagem solta em duas etapas: a pequena (_m) já, a grande na fila do PC. A textura devolvida é sempre a mesma */
  duas(base, { srgb = true, flipY = true, aniso = 4, v = '' } = {}) {
    const t = new T.Texture(); t.flipY = flipY; if (srgb) t.encoding = T.sRGBEncoding; let q = 0;
    const poe = (f, n) => new Promise((ok, no) => LD.load(base + f + '.webp' + v, x => Promise.resolve(pronta(x)).then(() => umPorQuadro(() => { if (n > q) { if (q) t.dispose(); q = n; t.image = x.image; t.anisotropy = n > 1 ? aniso : 1; t.needsUpdate = true; } ok(t); })), undefined, no));
    t.userData = { pequena: poe('_m', 1).catch(() => { }) }; if (!LEVE) depois(() => poe('', 2)).catch(() => { }); return t;
  },
  /* material sempre Lambert, também em alto: para o que cobre muita tela em camadas e não tem brilho (folhagem). A luz do céu vem da
     hemisférica, que sai da mesma conta da imagem de ambiente */
  fosco(m) { const f = v => ({ configurable: true, get: () => v, set() { } }); Object.defineProperties(m, { type: f('MeshLambertMaterial'), isMeshStandardMaterial: f(false), isMeshLambertMaterial: f(true) }); m.fosco = true; return m; },
  decais: () => GFX._dec || (GFX._dec = GFX.duas(BASE + 'decais_a')),      // atlas de decalques: um só para arquitetura e chão
  leve: LEVE, depois, pronta, umPorQuadro, get fila() { return { livre: LIVRE, esperando: FILA.length, abertos: ABERTOS }; },
  // a partida já dá para jogar: começa a baixar o conjunto grande (PC)
  libera() { if (!LIVRE) { LIVRE = true; anda(); } },
  lampK: () => (cur && cur.lamp) || 1,
  // desenha outra cena (vitrine) sem a oclusão do mapa atual
  noOcc(f) { const k = U.gOccK.value, e = U.gEnvK.value; U.gOccK.value = 0; U.gEnvK.value = 1; try { f(); } finally { U.gOccK.value = k; U.gEnvK.value = e; } },
  // ao trocar de mapa: libera da placa as texturas de tipos que a cena nova não usa (voltam sozinhas se forem precisas)
  trim(scene) { const on = new Set(); scene.traverse(o => { if (o.material) [].concat(o.material).forEach(m => { if (m.tg) on.add(m.tg); }); }); for (const t in TG) if (!on.has(TG[t])) [TG[t].hi, TG[t].lo].forEach(s => { for (const k in s) if (s[k]) s[k].dispose(); }); },
  // sombra de contato antiga dos cantos, agora fora da cor: só escurece a luz ambiente (atributo 'gocc', níveis leves)
  // clone() do three não leva onBeforeCompile: sem copiar, efeito próprio do material (verniz dos carros) sumia na malha parada
  occMat(m) { const c = m.clone(); for (const k of ['onBeforeCompile', 'customProgramCacheKey']) if (Object.prototype.hasOwnProperty.call(m, k)) c[k] = m[k]; c.occA = true; c.userData = { tile: m.userData.tile, noBump: m.userData.noBump }; return c; }
};
})(typeof window !== 'undefined' ? window : globalThis);
