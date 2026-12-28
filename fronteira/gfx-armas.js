/* Arena Split v16 — material das armas, luvas e miras (window.GFX.arma e GFX.vidroMira).
   Carregar depois de gfx-core.js e antes de game.js.

   Uma malha só por arma, um material só: a classe de cada peça vem no atributo `amat` (classe, desgaste, rugosidade,
   metal), que o game.js monta a partir do alfa da cor em assets/modelos/modelos.glb (classe * 16 + desgaste da aresta).
   O microrrelevo (granulado do polímero, usinagem, trama do tecido, veio da madeira) sai de uma textura de 256 px gerada
   aqui, um tipo por canal, projetada em metros da própria arma: o glb não precisa de UV.
   alto/ultra = Standard com relevo e reflexo do céu · baixo/medio = Lambert com um reflexo barato do céu e do sol. */
(function (G) {
'use strict';
const T = G.THREE, GFX = G.GFX;
/* classes, na mesma ordem de tools/blender/modelos_lib.py: [rugosidade, metal] */
const CL = GFX.ARMA_CLASSES = [
  [.46, .35],   // 0 receptor pintado / anodizado (recebe a cor da arma)
  [.40, .85],   // 1 aço fosfatizado
  [.36, 1],     // 2 aço polido
  [.60, 0],     // 3 polímero
  [.42, 0],     // 4 madeira envernizada
  [.88, 0],     // 5 borracha
  [.95, 0],     // 6 furo, janela, ranhura
  [.06, 0],     // 7 lente
  [.74, 0],     // 8 luva
  [.93, 0],     // 9 manga
  [.62, .1],    // 10 pintura verde militar
  [.28, 1],     // 11 latão
  [.5, 0]       // 12 marcação pintada
];
// desenho repetível: R polímero, G usinagem, B trama, A veio de madeira
function detTex() {
  const S = 256, D = new Uint8Array(S * S * 4); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647, L = Array.from({ length: 4096 }, rnd);
  const n2 = (x, y, px, py, o) => { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = (p, q) => L[(((p % px) + px) % px * 131 + ((q % py) + py) % py * 57 + o * 911) & 4095]; return (a(i, j) * (1 - f) + a(i + 1, j) * f) * (1 - g) + (a(i, j + 1) * (1 - f) + a(i + 1, j + 1) * f) * g; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const u = x / S, v = y / S, k = (y * S + x) * 4;
    D[k] = 255 * (n2(u * 64, v * 64, 64, 64, 1) * .6 + n2(u * 128, v * 128, 128, 128, 2) * .4);
    D[k + 1] = 255 * (n2(u * 5, v * 128, 5, 128, 3) * .4 + n2(u * 6, v * 6, 6, 6, 4) * .35 + n2(u * 24, v * 24, 24, 24, 5) * .25);
    const a = (u * 32 + v * 32) % 1, b = (v * 64) % 1; D[k + 2] = 255 * (Math.sin(a * Math.PI) * .55 + Math.sin(b * Math.PI) * .2 + n2(u * 40, v * 40, 40, 40, 6) * .25);
    const w = v * 22 + (n2(u * 3, v * 4, 3, 4, 7) - .5) * 5; D[k + 3] = 255 * (n2(u * 4, w, 4, 22, 8) * .65 + n2(u * 10, v * 110, 10, 110, 9) * .35);
  }
  const t = new T.DataTexture(D, S, S); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const DET = { value: null };
// mapa escuro (exposição alta): a arma na mão recebe um pouco mais do rebote, senão vira silhueta preta
const LIFT = { get value() { return Math.min(2.6, Math.max(1, 1 + (GFX.exposure - .95) * 2)); } };
const VPARS = `attribute vec4 amat; varying vec4 vAm; varying vec3 vOP, vON;
`, FPARS = `varying vec4 vAm; varying vec3 vOP, vON; uniform sampler2D gDet; uniform float gLift;
float aHgt( vec2 uv, vec4 k ) { return dot( texture2D( gDet, uv ), k ); }
`;
// níveis leves: sem grão, trama nem veio (a arma ocupa um quinto da tela e cada leitura de textura pesa no celular). O desenho das
// peças vem da cor, da classe e do desgaste por vértice; no médio uma leitura só ainda dá a variação da tinta
const FLEVE = `
	float aT = floor( vAm.x + .5 ), aRo = vAm.z / 255., aMe = vAm.w / 255., aH = .5, aSuj = .5;
	#ifdef ARMA_UMA
		vec3 aN = abs( vON ); vec2 aP = aN.x > aN.y && aN.x > aN.z ? vOP.zy : aN.y > aN.z ? vOP.zx : vOP.xy; vec4 aD = texture2D( gDet, aP * ( aT == 4. ? 7. : aT > 7. && aT < 10. ? 17. : 3.1 ) ); aSuj = aT > 7. && aT < 10. ? aD.b : aT == 4. ? aD.a : aD.g;
	#endif
	if ( aT == 4. ) diffuseColor.rgb *= .62 + .7 * aSuj; else if ( aT == 8. || aT == 9. ) diffuseColor.rgb *= .7 + .6 * aSuj; else if ( aT != 7. ) diffuseColor.rgb *= .86 + .28 * aSuj;
	float aW = smoothstep( .56, .8, vAm.y / 15. * ( .38 + .95 * aSuj ) );
	if ( aT < 2. || aT == 10. ) { diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .27, .27, .265 ), aW * .55 ); aMe = mix( aMe, .95, aW * .8 ); } else if ( aT == 3. || aT == 4. ) diffuseColor.rgb *= 1. + aW * .55;
	vec3 aBase = diffuseColor.rgb; diffuseColor.rgb *= 1. - .6 * aMe;`;
const FCOR = `
	float aT = floor( vAm.x + .5 ), aRo = vAm.z / 255., aMe = vAm.w / 255., aBu = .0, aSc = 8.; vec4 aK = vec4( 0., 1., 0., 0. );
	vec3 aN = abs( vON ); vec2 aP = aN.x > aN.y && aN.x > aN.z ? vOP.zy : aN.y > aN.z ? vOP.zx : vOP.xy;
	if ( aT == 3. || aT == 5. || aT == 6. ) { aK = vec4( 1., 0., 0., 0. ); aSc = 20.; aBu = .00016; }
	else if ( aT == 4. ) { aK = vec4( 0., 0., 0., 1. ); aSc = 7.; aBu = .0002; }
	else if ( aT == 8. ) { aK = vec4( .5, 0., .5, 0. ); aSc = 26.; aBu = .0003; }
	else if ( aT == 9. ) { aK = vec4( 0., 0., 1., 0. ); aSc = 17.; aBu = .0005; }
	else if ( aT == 0. || aT == 10. ) { aK = vec4( .6, .4, 0., 0. ); aSc = 16.; aBu = .00005; }
	else if ( aT == 7. ) aSc = 0.;
	else aBu = .00003;
	vec2 aUv = aP * aSc; float aH = aHgt( aUv, aK ), aSuj = texture2D( gDet, aP * 3.1 + .37 ).g;
	if ( aT == 4. ) diffuseColor.rgb *= mix( vec3( .56, .48, .42 ), vec3( 1.36, 1.3, 1.22 ), smoothstep( .2, .8, aH ) );
	else if ( aT == 8. || aT == 9. ) diffuseColor.rgb *= ( .66 + .68 * aH ) * ( .8 + .4 * aSuj );
	else if ( aT != 7. ) { diffuseColor.rgb *= .86 + .28 * aSuj; aRo = clamp( aRo + ( aSuj - .5 ) * .34 + ( aH - .5 ) * .08, .05, 1. ); }
	// aresta gasta: aparece o metal por baixo da tinta; no polímero e na madeira só clareia e alisa
	float aW = smoothstep( .56, .8, vAm.y / 15. * ( .38 + .95 * aSuj ) );
	if ( aT < 2. || aT == 10. ) { diffuseColor.rgb = mix( diffuseColor.rgb, vec3( .27, .27, .265 ), aW * .55 ); aRo = mix( aRo, .3, aW * .8 ); aMe = mix( aMe, .95, aW * .8 ); }
	else if ( aT == 3. || aT == 4. ) { diffuseColor.rgb *= 1. + aW * .55; aRo = mix( aRo, .4, aW * .6 ); }
	#ifndef STANDARD
		vec3 aBase = diffuseColor.rgb; diffuseColor.rgb *= 1. - .6 * aMe;
	#endif`;
// relevo a partir da altura (mesma conta do bumpmap do three), só em alto/ultra
const FNOR = `
	#if defined( STANDARD ) && __VERSION__ == 300
	if ( aBu > 0. ) {
		vec2 aDx = dFdx( aUv ), aDy = dFdy( aUv ); float aSm = 1. / ( 1. + 60. * dot( aDx, aDx ) * 60. );      // longe o grão vira só rugosidade
		vec3 aS = dFdx( -vViewPosition ), aT2 = dFdy( -vViewPosition ), aR1 = cross( aT2, normal ), aR2 = cross( normal, aS ); float aDet = dot( aS, aR1 ) * faceDirection;
		vec3 aG = sign( aDet ) * ( ( aHgt( aUv + aDx, aK ) - aH ) * aR1 + ( aHgt( aUv + aDy, aK ) - aH ) * aR2 ) * aBu * aSm;
		normal = normalize( abs( aDet ) * normal - aG );
	}
	#endif`;
const FLUZ = `
	{
	vec3 aV = normalize( vViewPosition ), aRf = inverseTransformDirection( reflect( -aV, normal ), viewMatrix ); float aFr = pow( 1. - saturate( dot( aV, normal ) ), 5. );
	#if defined( STANDARD ) && defined( GFX_OCC )
		// na sombra e dentro de prédio o metal reflete o rebote das paredes e uma faixa de janela, em vez de ficar preto
		float aFx = ( .22 + .6 * smoothstep( -.35, .75, aRf.y ) + 1.1 * smoothstep( .25, .5, aRf.y ) * smoothstep( .85, .6, aRf.y ) * ( 1. - aRo ) );
		reflectedLight.indirectSpecular += gFloor * ( 1. - .92 * gA / gLift ) * gLift * ( material.specularColor + ( 1. - aRo ) * aFr ) * aFx * 1.25; reflectedLight.indirectDiffuse *= gLift;
	#elif ! defined( STANDARD )
		vec3 aF0 = mix( vec3( aT == 8. || aT == 9. ? .008 : .032 ), aBase, aMe ) + ( 1. - aRo ) * aFr * .3; float aG2 = ( 1. - aRo * .55 );
		#if NUM_HEMI_LIGHTS > 0
			reflectedLight.indirectDiffuse += mix( hemisphereLights[ 0 ].groundColor, hemisphereLights[ 0 ].skyColor, smoothstep( -.25, .6, aRf.y ) ) * aF0 * aG2 * ( .3 + .7 * gOcc.x ); reflectedLight.indirectDiffuse *= .75 + .25 * gLift;
		#endif
		#if NUM_DIR_LIGHTS > 0
			reflectedLight.directDiffuse += directionalLights[ 0 ].color * aF0 * gOcc.y * pow( saturate( dot( normal, normalize( aV + directionalLights[ 0 ].direction ) ) ), mix( 90., 6., aRo ) ) * mix( 2.2, .15, aRo );
		#endif
	#endif
	}`;
const base = T.MeshStandardMaterial.prototype.onBeforeCompile, arma = GFX.arma = GFX.lam({ vertexColors: true, roughness: 1, metalness: 1 });
arma.name = 'arma';
arma.onBeforeCompile = function (sh, r) {
  base.call(this, sh, r); if (!DET.value) DET.value = detTex(); sh.uniforms.gDet = DET; sh.uniforms.gLift = LIFT;
  sh.vertexShader = VPARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvAm = amat; vOP = position; vON = normal;');
  sh.fragmentShader = FPARS + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>' + (GFX.hi() ? FCOR : (GFX.level() === 'medio' ? '\n#define ARMA_UMA\n' : '') + FLEVE))
    .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n\troughnessFactor = aRo; metalnessFactor = aMe;')
    .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n\tmaterial.specularColor *= aT == 8. || aT == 9. ? .3 : aT == 6. ? .15 : aT == 3. || aT == 5. ? .65 : 1.;      // tecido e furo quase não refletem')
    .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>' + (GFX.hi() ? FNOR : '')).replace('#include <aomap_fragment>', '#include <aomap_fragment>' + FLUZ);
};
arma.customProgramCacheKey = function () { return 'arma' + (GFX.hi() ? '' : GFX.level()) + T.MeshStandardMaterial.prototype.customProgramCacheKey.call(this); };

/* ================= vidro da mira com ponto colimado =================
   O ponto não está pintado no vidro: aparece onde a linha do olho fica paralela ao cano, como numa mira de verdade.
   Mirando ele cai no centro da tela; no quadril a janela fica limpa. */
const VID = {};
GFX.vidroMira = tipo => VID[tipo] || (VID[tipo] = new T.ShaderMaterial({
  transparent: true, depthWrite: false, side: T.DoubleSide, fog: false, extensions: { derivatives: true }, defines: { TIPO: tipo === 'holo' ? 1 : tipo === 'acog' ? 2 : 0 },
  vertexShader: `varying vec3 vD; varying vec2 vQ;
  void main(){ mat3 m = mat3( modelViewMatrix ); vec3 t = modelViewMatrix[3].xyz; vD = position + ( t * m ) / dot( m[0], m[0] ); vQ = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }`,
  fragmentShader: `varying vec3 vD; varying vec2 vQ;
  void main(){
    vec2 p = vD.xy / max( 1e-4, -vD.z ); float r = length( p ), w = max( length( vec2( dFdx( p.x ), dFdy( p.y ) ) ), 1e-5 ), k = 0.; vec3 c = vec3( .10, .13, .15 ); float a = .05 + .10 * smoothstep( .72, 1., max( abs( vQ.x ), abs( vQ.y ) ) );
    #if TIPO == 0
      k = 1. - smoothstep( max( .0017, w * 1.1 ), max( .0017, w * 1.1 ) + w, r );
    #elif TIPO == 1
      float e = max( .0006, w * .6 ); k = max( 1. - smoothstep( max( .0009, w * .8 ), max( .0009, w * .8 ) + w, r ), .85 * ( 1. - smoothstep( e, e + w, abs( r - .0125 ) ) ) );
      vec2 q = abs( p ); k = max( k, .85 * ( 1. - smoothstep( e, e + w, min( q.x, q.y ) ) ) * step( .0125, r ) * step( r, .0158 ) );
    #else
      if ( dot( vQ, vQ ) > 1. ) discard; float e = max( .0004, w * .55 ); vec2 q = abs( p ); a = .03 + .5 * smoothstep( .82, 1., length( vQ ) );
      float l = max( ( 1. - smoothstep( e, e + w, q.x ) ) * step( p.y, -.008 ), ( 1. - smoothstep( e, e + w, q.y ) ) * step( .018, q.x ) ); a = max( a, l * .8 ); c = mix( c, vec3( .004 ), max( l, smoothstep( .8, 1., length( vQ ) ) ) );
      k = 1. - smoothstep( w, w * 2., abs( p.y + q.x * 1.5 ) * .55 - .0004 ); k *= step( q.x, .0042 );
    #endif
    gl_FragColor = vec4( mix( c, vec3( 2.6, .10, .05 ), k ), max( a, k ) );
    #include <tonemapping_fragment>
    #include <encodings_fragment>
  }` }));
})(typeof window !== 'undefined' ? window : globalThis);
