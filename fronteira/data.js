/* Arena Split v4 — catálogo de armas, peças, explosivos, personagens e perfil (compartilhado por TV, celular e Meu Soldado) */
(function (G) {
'use strict';
const AS = G.AS = G.AS || {};

/* ---------------- personagens ---------------- */
AS.CHARS = [
  { id: 'rainha',  nome: 'Rainha',  desc: 'Coque crespo volumoso e tiara tática dourada.', h: 1.72 },
  { id: 'nordica', nome: 'Nórdica', desc: 'Trança loira, capacete com headset e joelheiras.', h: 1.80 },
  { id: 'morena',  nome: 'Morena',  desc: 'Rabo de cavalo, boné com óculos escuros e bandana.', h: 1.76 },
  { id: 'tanque',  nome: 'Tanque',  desc: 'Fortão de barba e colete pesado.', h: 1.86, chapeu: true },
  { id: 'vareta',  nome: 'Vareta',  desc: 'Magrelo de óculos, rádio com antena nas costas.', h: 1.95 },
  { id: 'bigode',  nome: 'Bigode',  desc: 'Gordão de bigode, boné para trás e mochila de saúde.', h: 1.72 },
  { id: 'albuquerque', nome: 'Ten Albuquerque', desc: 'Rosto escaneado. Exclusivo.', h: 1.80, chapeu: true, exclusivo: true }
];
/* ---------------- operadores: cada personagem tem um papel, 2 habilidades (recarga por tempo) e 1 suprema (carga) ----------------
   q/e: { id, nome, ic, cd (s), desc }   x: { id, nome, ic, desc }  — a lógica de cada id está em game.js (opsUse) */
AS.OPS = {
  rainha: { papel: 'DUELISTA', cor: '#ff4d6d',
    q: { id: 'dash', nome: 'IMPULSO', ic: '💨', cd: 10, desc: 'Arrancada rápida na direção em que você anda.' },
    e: { id: 'clarao', nome: 'CLARÃO', ic: '✨', cd: 22, desc: 'Lança um clarão que cega quem estiver olhando.' },
    x: { id: 'furia', nome: 'BOTE DA ONÇA', ic: '🔥', desc: '10 s mais rápida, recarga veloz e cada abate cura 40 de vida.' } },
  nordica: { papel: 'SENTINELA', cor: '#5ec8ff',
    q: { id: 'muralha', nome: 'MURALHA', ic: '🧊', cd: 24, desc: 'Ergue uma parede de gelo que bloqueia tiros e passagem por 12 s.' },
    e: { id: 'armadilha', nome: 'ARMADILHA', ic: '🪤', cd: 20, desc: 'Planta uma mina de proximidade onde você está.' },
    x: { id: 'nevasca', nome: 'NEVASCA', ic: '❄️', desc: 'Tempestade numa área grande: inimigos ficam lentos e perdem vida.' } },
  morena: { papel: 'BATEDORA', cor: '#ffb020',
    q: { id: 'sonar', nome: 'SONAR', ic: '📡', cd: 22, desc: 'Pulso que revela inimigos próximos no radar e através das paredes.' },
    e: { id: 'camuflagem', nome: 'CAMUFLAGEM', ic: '👻', cd: 24, desc: 'Fica quase invisível por 6 s. Atirar desfaz.' },
    x: { id: 'aguia', nome: 'OLHO DA ONÇA', ic: '🐆', desc: 'Revela todos os inimigos do mapa para a sua equipe por 8 s.' } },
  tanque: { papel: 'VANGUARDA', cor: '#ff8a2a',
    q: { id: 'escudo', nome: 'ESCUDO', ic: '🛡️', cd: 22, desc: 'Por 5 s você recebe só 40% do dano.' },
    e: { id: 'investida', nome: 'INVESTIDA', ic: '🐂', cd: 16, desc: 'Corre em linha reta derrubando e ferindo quem estiver na frente.' },
    x: { id: 'terremoto', nome: 'TERREMOTO', ic: '💥', desc: 'Golpeia o chão: dano e atordoamento em volta.' } },
  vareta: { papel: 'CONTROLADOR', cor: '#b46bff',
    q: { id: 'cortina', nome: 'CORTINA', ic: '🌫️', cd: 18, desc: 'Fumaça instantânea no ponto em que você mira.' },
    e: { id: 'interferencia', nome: 'INTERFERÊNCIA', ic: '📵', cd: 26, desc: 'Pulso que desliga radar e habilidades dos inimigos próximos por 6 s.' },
    x: { id: 'bombardeio', nome: 'BOMBARDEIO', ic: '✈️', desc: 'Ataque aéreo em linha sobre o ponto em que você mira.' } },
  bigode: { papel: 'SUPORTE', cor: '#4fd17a',
    q: { id: 'cura', nome: 'ZONA DE CURA', ic: '💚', cd: 24, desc: 'Área que cura você e os aliados por 8 s.' },
    e: { id: 'estimulante', nome: 'ESTIMULANTE', ic: '⚡', cd: 22, desc: 'Você e aliados próximos correm e recarregam mais rápido por 6 s.' },
    x: { id: 'ressuprimento', nome: 'RESSUPRIMENTO', ic: '📦', desc: 'Vida e colete cheios para a equipe por perto e uma caixa de arma pesada.' } },
  albuquerque: { papel: 'COMANDANTE', cor: '#d9c48f',
    q: { id: 'sinalizador', nome: 'SINALIZADOR', ic: '🎇', cd: 22, desc: 'Marca os inimigos em volta do ponto em que você mira.' },
    e: { id: 'cao', nome: 'CÃO DE GUERRA', ic: '🐕', cd: 40, desc: 'Solta um cão que caça o inimigo mais próximo.' },
    x: { id: 'morteiro', nome: 'FOGO DE MORTEIRO', ic: '🎯', desc: 'Cinco granadas de morteiro caem no ponto em que você mira.' } }
};
AS.opOf = id => AS.OPS[id] || AS.OPS.rainha;
// ordem das armas na Corrida Armada (a última é o facão)
AS.GG = ['vetor', 'smg', 'ak', 'rifle', 'burst', 'fal', 'auto12', 'shotgun', 'lmg', 'dmr', 'sniper', 'besta', 'deagle', 'revolver', 'facao'];
// cartão com as habilidades de um personagem (hub, menu do jogo e controle)
AS.opCard = id => { const O = AS.opOf(id); return `<div class="opCard" style="--opc:${O.cor}"><b class="opRole">${O.papel}</b>` + ['q', 'e', 'x'].map(k => `<div class="opRow"><span class="opIc">${O[k].ic}</span><div><b>${O[k].nome}${k === 'x' ? ' <em>SUPREMA</em>' : ` <em>${O[k].cd}s</em>`}</b><small>${O[k].desc}</small></div></div>`).join('') + '</div>'; };
AS.opCSS = () => { if (document.getElementById('opCss')) return; const st = document.createElement('style'); st.id = 'opCss';
  st.textContent = `.opCard{border:1px solid rgba(255,255,255,.14);border-left:4px solid var(--opc);border-radius:12px;padding:10px 12px;background:rgba(10,14,12,.55);text-align:left;margin-top:10px;max-width:560px}
.opRole{font:700 13px Arena,sans-serif;letter-spacing:3px;color:var(--opc)}.opRow{display:flex;gap:10px;align-items:flex-start;margin-top:8px}.opIc{font-size:22px;width:30px;text-align:center;flex:none}
.opRow b{font:700 15px Arena,sans-serif;letter-spacing:1px;color:#fff}.opRow em{font:600 11px Saira,sans-serif;font-style:normal;opacity:.6;margin-left:6px}.opRow small{display:block;font-size:12.5px;opacity:.75;line-height:1.35;color:#fff}`;
  document.head.appendChild(st); };
// personagens exclusivos: só aparecem para a conta que tem o direito (lista vem do servidor ao entrar)
AS.exclusivos = (() => { try { return JSON.parse(localStorage.getItem('as-excl')) || []; } catch (e) { return []; } })();
AS.podeChar = id => { const c = AS.CHARS.find(x => x.id === id); return !!c && (!c.exclusivo || AS.exclusivos.includes(id)); };
AS.charsLivres = () => AS.CHARS.filter(c => AS.podeChar(c.id));
AS.charById = id => AS.CHARS.find(c => c.id === id) || AS.CHARS[0];

/* ---------------- armas ----------------
   dmg dano por projétil, rate intervalo entre tiros (s), mag pente, res reserva, spread dispersão (rad),
   ads dispersão mirando (opcional), reload (s), range alcance (m), kick recuo, zoom fov mirando,
   adsT tempo para mirar (s), snd som, push empurrão, slot pri/sec */
AS.WEAP = {
  rifle:    { name: 'FUZIL',        slot: 'pri', dmg: 18, rate: 0.1,   mag: 30, res: 120, spread: 0.016, pel: 1, reload: 1.8, range: 150, auto: true,  kick: 0.011, zoom: 34, adsT: .25, snd: 0, push: .5 },
  smg:      { name: 'SMG',          slot: 'pri', dmg: 12, rate: 0.066, mag: 32, res: 160, spread: 0.03,  pel: 1, reload: 1.5, range: 70,  auto: true,  kick: 0.007, zoom: 40, adsT: .18, snd: 3, push: .3 },
  shotgun:  { name: 'ESCOPETA',     slot: 'pri', dmg: 13, rate: 0.8,   mag: 6,  res: 30,  spread: 0.055, pel: 9, reload: 2.2, range: 38,  auto: false, kick: 0.05,  zoom: 46, adsT: .22, snd: 2, push: .6 },
  sniper:   { name: 'SNIPER',       slot: 'pri', dmg: 95, rate: 1.25,  mag: 5,  res: 20,  spread: 0.06,  ads: 0.0006, pel: 1, reload: 2.6, range: 260, auto: false, kick: 0.07, zoom: 12, adsT: .45, snd: 4, scope: true, push: 3 },
  lmg:      { name: 'METRALHADORA', slot: 'pri', dmg: 17, rate: 0.085, mag: 75, res: 150, spread: 0.028, pel: 1, reload: 3.4, range: 120, auto: true,  kick: 0.009, zoom: 38, adsT: .42, snd: 0, push: .5, slow: .88 },
  dmr:      { name: 'DMR',          slot: 'pri', dmg: 36, rate: 0.36,  mag: 10, res: 40,  spread: 0.016, ads: 0.004, pel: 1, reload: 2.4, range: 200, auto: false, kick: 0.045, zoom: 26, adsT: .38, snd: 1, push: 1 },
  pistol:   { name: 'PISTOLA',      slot: 'sec', dmg: 24, rate: 0.22,  mag: 12, res: 72,  spread: 0.01,  pel: 1, reload: 1.2, range: 90,  auto: false, kick: 0.02,  zoom: 42, adsT: .14, snd: 1, push: .5 },
  revolver: { name: 'REVÓLVER',     slot: 'sec', dmg: 48, rate: 0.5,   mag: 6,  res: 36,  spread: 0.012, pel: 1, reload: 2.4, range: 80,  auto: false, kick: 0.055, zoom: 40, adsT: .18, snd: 2, push: 1 },
  knife:    { name: 'FACA',         slot: 'sec', dmg: 55, rate: 0.55,  mag: 1,  res: 0,   spread: 0,     pel: 1, reload: 0,   range: 2.3, auto: false, kick: 0.0,   zoom: 50, adsT: .1,  snd: -1, push: 1.5, melee: true }
};
// v5: armas novas (as 4 primeiras se compram na loja; o RPG só aparece na caixa de suprimentos)
Object.assign(AS.WEAP, {
  ak:       { name: 'AK',             slot: 'pri', dmg: 25, rate: 0.115, mag: 30, res: 120, spread: 0.021, pel: 1, reload: 2.1, range: 140, auto: true,  kick: 0.016, zoom: 36, adsT: .3,  snd: 5, push: .7, pen: .6 },
  burst:    { name: 'M16 RAJADA',     slot: 'pri', dmg: 22, rate: 0.065, burst: 3, bcd: .34, mag: 30, res: 120, spread: 0.012, ads: 0.004, pel: 1, reload: 1.9, range: 170, auto: false, kick: 0.008, zoom: 32, adsT: .26, snd: 0, push: .5, pen: .5 },
  launcher: { name: 'LANÇA-GRANADAS', slot: 'pri', dmg: 110, proj: 'lgren', rate: 0.9, mag: 1, res: 8, spread: 0.008, pel: 1, reload: 1.5, range: 60, auto: false, kick: 0.07, zoom: 44, adsT: .3, snd: 6, push: 0 },
  mpistol:  { name: 'PISTOLA AUTO',   slot: 'sec', dmg: 13, rate: 0.075, mag: 20, res: 100, spread: 0.034, pel: 1, reload: 1.5, range: 55,  auto: true,  kick: 0.012, zoom: 44, adsT: .13, snd: 3, push: .3 },
  rpg:      { name: 'RPG',            slot: 'pri', dmg: 150, proj: 'rocket', rate: 1, mag: 1, res: 2, spread: 0.004, pel: 1, reload: 2.8, range: 200, auto: false, kick: 0.09, zoom: 40, adsT: .4, snd: 6, push: 0, power: true }
});
// atravessar parede fina (fração do dano que passa)
Object.assign(AS.WEAP.rifle, { pen: .5 }); Object.assign(AS.WEAP.lmg, { pen: .7 }); Object.assign(AS.WEAP.dmr, { pen: .7 }); Object.assign(AS.WEAP.sniper, { pen: .8 }); Object.assign(AS.WEAP.smg, { pen: .3 }); Object.assign(AS.WEAP.revolver, { pen: .4 });
// v13: arsenal ampliado
Object.assign(AS.WEAP, {
  fal:     { name: 'FUZIL PESADO',    slot: 'pri', dmg: 34, rate: 0.155, mag: 20, res: 80,  spread: 0.018, ads: 0.005, pel: 1, reload: 2.3, range: 180, auto: true,  kick: 0.026, zoom: 32, adsT: .32, snd: 5, push: .9, pen: .75 },
  vetor:   { name: 'SMG COMPACTA',    slot: 'pri', dmg: 10, rate: 0.048, mag: 28, res: 168, spread: 0.034, pel: 1, reload: 1.35, range: 48, auto: true,  kick: 0.0055, zoom: 42, adsT: .15, snd: 3, push: .25, pen: .2 },
  auto12:  { name: 'ESCOPETA AUTO',   slot: 'pri', dmg: 9,  rate: 0.27,  mag: 8,  res: 40,  spread: 0.07,  pel: 8, reload: 2.6, range: 30,  auto: true,  kick: 0.036, zoom: 46, adsT: .24, snd: 2, push: .5 },
  besta:   { name: 'BESTA',           slot: 'pri', dmg: 115, rate: 1.1,  mag: 1,  res: 16,  spread: 0.006, ads: 0.001, pel: 1, reload: 1.5, range: 130, auto: false, kick: 0.02, zoom: 24, adsT: .3, snd: -1, push: 1.5, quiet: true, pen: .3 },
  rotativa:{ name: 'ROTATIVA',        slot: 'pri', dmg: 13, rate: 0.042, mag: 150, res: 150, spread: 0.042, pel: 1, reload: 4.6, range: 100, auto: true,  kick: 0.006, zoom: 40, adsT: .5, snd: 0, push: .5, slow: .74, pen: .6 },
  pesada:  { name: 'SNIPER PESADA',   slot: 'pri', dmg: 160, rate: 1.7,  mag: 3,  res: 12,  spread: 0.07,  ads: 0.0004, pel: 1, reload: 3.4, range: 300, auto: false, kick: 0.09, zoom: 9, adsT: .55, snd: 4, scope: true, push: 4, slow: .9, pen: 1 },
  deagle:  { name: 'PISTOLA PESADA',  slot: 'sec', dmg: 56, rate: 0.34,  mag: 7,  res: 35,  spread: 0.011, pel: 1, reload: 1.7, range: 100, auto: false, kick: 0.06, zoom: 40, adsT: .17, snd: 2, push: 1.2, pen: .5 },
  duplas:  { name: 'PISTOLAS DUPLAS', slot: 'sec', dmg: 19, rate: 0.105, mag: 24, res: 96,  spread: 0.03,  pel: 1, reload: 2.2, range: 60,  auto: true,  kick: 0.013, zoom: 46, adsT: .14, snd: 1, push: .4 },
  facao:   { name: 'FACÃO',           slot: 'sec', dmg: 85, rate: 0.8,   mag: 1,  res: 0,   spread: 0,     pel: 1, reload: 0,   range: 2.8, auto: false, kick: 0.0,  zoom: 50, adsT: .1,  snd: -1, push: 2.5, melee: true }
});
AS.PRI = ['rifle', 'smg', 'shotgun', 'sniper', 'lmg', 'dmr', 'ak', 'burst', 'fal', 'vetor', 'auto12', 'besta', 'rotativa', 'pesada', 'launcher'];
AS.SEC = ['pistol', 'revolver', 'knife', 'mpistol', 'deagle', 'duplas', 'facao'];
// classe de cada arma (filtros da loja e peças permitidas)
AS.WCLASS = { rifle: 'fuzil', ak: 'fuzil', burst: 'fuzil', fal: 'fuzil', smg: 'smg', vetor: 'smg', shotgun: 'esc', auto12: 'esc', sniper: 'prec', pesada: 'prec', dmr: 'prec', besta: 'prec', lmg: 'pesada', rotativa: 'pesada', launcher: 'exp', rpg: 'exp', pistol: 'pist', revolver: 'pist', mpistol: 'pist', deagle: 'pist', duplas: 'pist', knife: 'faca', facao: 'faca' };

/* ---------------- peças ---------------- */
AS.PARTS = {
  sight:  { nome: 'Mira', ops: [
    { id: 'iron',   nome: 'Mira de ferro' },
    { id: 'reddot', nome: 'Red dot',     m: { adsT: .9, adsSp: .9 } },
    { id: 'holo',   nome: 'Holográfica', m: { adsT: 1.0, adsSp: .8 } },
    { id: 'acog',   nome: 'Luneta 2,5x', m: { adsT: 1.18, adsSp: .65, zoom: 27 } },
    { id: 'scope4', nome: 'Luneta 4x',   m: { adsT: 1.35, adsSp: .55, zoom: 20 } },
    { id: 'scope6', nome: 'Luneta 6x',   m: { adsT: 1.55, adsSp: .4, zoom: 14 }, ok: c => c === 'fuzil' || c === 'prec' || c === 'pesada' }] },
  barrel: { nome: 'Cano', ops: [
    { id: 'none', nome: 'Padrão' },
    { id: 'sil',  nome: 'Silenciador', m: { range: .78, dmg: .95, silent: 1 } },
    { id: 'comp', nome: 'Compensador', m: { kick: .72, spread: 1.06 } },
    { id: 'longo', nome: 'Cano longo (alcance)', m: { range: 1.22, dmg: 1.04, adsT: 1.1 } },
    { id: 'curto', nome: 'Cano curto (ágil)', m: { adsT: .86, range: .84, spread: 1.1 } }] },
  mag:    { nome: 'Pente', ops: [
    { id: 'std', nome: 'Padrão' },
    { id: 'ext', nome: 'Estendido', m: { mag: 1.5, reload: 1.25 } },
    { id: 'rapido', nome: 'Pente rápido', m: { mag: .85, reload: .7 } },
    { id: 'tambor', nome: 'Tambor (dobro de tiros)', m: { mag: 2, reload: 1.55, adsT: 1.12 }, ok: c => c === 'fuzil' || c === 'smg' || c === 'esc' }] },
  grip:   { nome: 'Empunhadura', ops: [
    { id: 'none',  nome: 'Sem empunhadura' },
    { id: 'vert',  nome: 'Vertical (menos recuo)', m: { kick: .8 } },
    { id: 'angle', nome: 'Angulada (mira rápida)', m: { adsT: .75 } },
    { id: 'bipe',  nome: 'Bipé (agachado quase sem recuo)', m: { kickC: .45, adsT: 1.08 }, ok: c => c === 'pesada' || c === 'prec' || c === 'fuzil' }] },
  ammo:   { nome: 'Munição', ops: [
    { id: 'std', nome: 'Comum' },
    { id: 'fmj', nome: 'Perfurante (atravessa mais)', m: { penAdd: .3, dmg: .96 } },
    { id: 'hp',  nome: 'Expansiva (mais dano de perto)', m: { dmg: 1.1, range: .82, penMul: .4 } },
    { id: 'leve', nome: 'Leve (mais munição)', m: { res: 1.35, dmg: .95 } }] },
  stock:  { nome: 'Coronha', ops: [
    { id: 'std', nome: 'Padrão' },
    { id: 'leve', nome: 'Leve (mira e corrida)', m: { adsT: .85, kick: 1.12, slow: 1.04 } },
    { id: 'pesada', nome: 'Pesada (firme)', m: { kick: .84, adsT: 1.12 } }] },
  laser:  { nome: 'Acessório', ops: [
    { id: 'none', nome: 'Nenhum' },
    { id: 'laser', nome: 'Laser (precisão sem mirar)', m: { spread: .72 } },
    { id: 'gatilho', nome: 'Gatilho leve (cadência)', m: { rate: .92, kick: 1.08 } }] },
  skin:   { nome: 'Cor', ops: [
    { id: 'preto',  nome: 'Preto',     c: 0x1e1f1c },
    { id: 'oliva',  nome: 'Oliva',     c: 0x4e5a30 },
    { id: 'areia',  nome: 'Areia',     c: 0xb39b6a },
    { id: 'cinza',  nome: 'Cinza',     c: 0x6b6f73 },
    { id: 'dourado', nome: 'Dourado',  c: 0xc99a3a },
    { id: 'mata',    nome: 'Verde mata', c: 0x2f4a26, p: 300 },
    { id: 'deserto', nome: 'Deserto',   c: 0xc8a76e, p: 300 },
    { id: 'urbano',  nome: 'Urbano',    c: 0x8a9098, p: 400 },
    { id: 'sangue',  nome: 'Vermelho',  c: 0x8a1f1a, p: 600 },
    { id: 'cobalto', nome: 'Cobalto',   c: 0x2a4fa8, p: 600 },
    { id: 'neon',    nome: 'Neon',      c: 0x23d6a0, p: 900, r: 3 },
    { id: 'rosa',    nome: 'Rosa',      c: 0xe26aa8, p: 900 },
    { id: 'ouro',    nome: 'Ouro puro', c: 0xf2c94c, p: 3000, r: 10 },
    { id: 'bronze',  nome: 'Bronze',    c: 0xb0703a, ms: 2 },
    { id: 'prata',   nome: 'Prata',     c: 0xc9d1d9, ms: 4 },
    { id: 'obsidiana', nome: 'Obsidiana', c: 0x2b1b4a, ms: 6 },
    { id: 'coral',   nome: 'Coral',     c: 0xff6b5e, ps: 5 },
    { id: 'aurora',  nome: 'Aurora',    c: 0x4fe0c8, ps: 12 },
    { id: 'magma',   nome: 'Magma',     c: 0xff5a1f, ps: 20 },
    { id: 'prisma',  nome: 'Prisma',    c: 0xb07bff, ps: 30 }] }
};
AS.partAllowed = (wid, part) => {
  const W = AS.WEAP[wid]; if (!W || W.melee) return false;
  if (part === 'skin') return true;
  if (part === 'sight' && W.scope) return false;
  if (W.proj && part !== 'sight') return false;
  if (W.slot === 'sec' && (part === 'grip' || part === 'sight' || part === 'stock')) return part === 'sight' && wid !== 'revolver' ? true : false;
  if (wid === 'besta' && (part === 'barrel' || part === 'mag' || part === 'laser')) return false;
  return true;
};
// uma opção de peça serve nesta arma?
AS.opOk = (wid, o) => !o.ok || o.ok(AS.WCLASS[wid]);
AS.WPARTS = ['sight', 'barrel', 'mag', 'grip', 'ammo', 'stock', 'laser'];
AS.partOp = (part, id) => { const P = AS.PARTS[part]; return P.ops.find(o => o.id === id) || P.ops[0]; };

// números finais de uma arma com as peças escolhidas
AS.stats = (wid, parts) => {
  const W = AS.WEAP[wid] || AS.WEAP.rifle, s = Object.assign({}, W);
  s.adsSp = W.ads !== undefined ? W.ads : W.spread * .45; s.silent = !!W.quiet; s.id = wid; s.pen = W.pen || 0; s.kickC = 1; s.slow = W.slow || 1;
  parts = parts || {};
  AS.WPARTS.forEach(k => {
    if (!AS.partAllowed(wid, k)) return;
    const o = AS.partOp(k, parts[k]); if (!o.m || !AS.opOk(wid, o)) return;
    for (const [f, v] of Object.entries(o.m)) {
      if (f === 'silent') s.silent = true;
      else if (f === 'zoom') s.zoom = Math.min(s.zoom, v);
      else if (f === 'mag') s.mag = Math.max(1, Math.round(s.mag * v));
      else if (f === 'res') s.res = Math.round(s.res * v);
      else if (f === 'penAdd') s.pen = Math.min(1, s.pen + v);
      else if (f === 'penMul') s.pen *= v;
      else s[f] *= v;
    }
  });
  s.color = AS.partOp('skin', parts.skin).c;
  return s;
};
// valores 0..1 para as barras da tela de personalização (maior = melhor)
AS.BARS = [
  ['Dano', s => s.dmg * s.pel / 110],
  ['Alcance', s => s.range / 260],
  ['Controle de recuo', s => 1 - s.kick / .075],
  ['Precisão', s => 1 - s.spread / .08],
  ['Velocidade de mira', s => 1 - s.adsT / .6],
  ['Capacidade', s => s.mag / 110],
  ['Velocidade de recarga', s => 1 - s.reload / 4.5]
];

/* ---------------- explosivos e complementares ---------------- */
AS.EXP = {
  grenade: { nome: 'Granada',  desc: 'Explode depois de 2 segundos.' },
  molotov: { nome: 'Molotov',  desc: 'Deixa uma área de fogo no chão por alguns segundos.' },
  mine:    { nome: 'Mina',     desc: 'Explode quando um inimigo passa perto. O dono não ativa.' }
};
AS.TAC = {
  smoke: { nome: 'Fumígena',       desc: 'Nuvem que bloqueia a visão.' },
  flare: { nome: 'Sinalizador',    desc: 'Marca inimigos próximos no minimapa por alguns segundos.' },
  flash: { nome: 'Granada de luz', desc: 'Cega e ensurdece por um instante quem olha.' }
};

/* ---------------- retículo ---------------- */
AS.CROSS_DEF = { style: 'cruz', color: '#ffffff', size: 26, thick: 2, gap: 6, outline: true };
AS.CROSS_STYLES = [['cruz', 'Cruz'], ['ponto', 'Só ponto'], ['cruzponto', 'Cruz com ponto'], ['circulo', 'Círculo']];
// gera o HTML/SVG do retículo (usado na TV e na prévia)
AS.crossSVG = (c) => {
  c = Object.assign({}, AS.CROSS_DEF, c || {});
  const S = Math.max(10, Math.min(64, +c.size || 26)), t = Math.max(1, Math.min(6, +c.thick || 2)), g = Math.max(0, Math.min(20, +c.gap || 0));
  const W = S + 8, m = W / 2, col = /^#[0-9a-f]{6}$/i.test(c.color) ? c.color : '#ffffff', o = c.outline ? `stroke="#000" stroke-width="${t + 2}" stroke-opacity=".7"` : '';
  const L = S / 2;
  let body = '';
  const line = (x1, y1, x2, y2) => `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke-linecap="butt"`;
  const cross = () => [[m, m - L, m, m - g], [m, m + g, m, m + L], [m - L, m, m - g, m], [m + g, m, m + L, m]];
  if (c.style === 'cruz' || c.style === 'cruzponto') {
    if (c.outline) body += cross().map((a, k) => line(...a) + ` class="k${k}" ${o}/>`).join('');
    body += cross().map((a, k) => line(...a) + ` class="k${k}" stroke="${col}" stroke-width="${t}"/>`).join('');
  }
  if (c.style === 'circulo') {
    const r = Math.max(4, L - 1);
    if (c.outline) body += `<circle cx="${m}" cy="${m}" r="${r}" fill="none" class="kc" ${o}/>`;
    body += `<circle cx="${m}" cy="${m}" r="${r}" fill="none" class="kc" stroke="${col}" stroke-width="${t}"/>`;
  }
  if (c.style === 'ponto' || c.style === 'cruzponto' || c.style === 'circulo') {
    const r = Math.max(1.5, t * .9);
    body += `<circle cx="${m}" cy="${m}" r="${r + (c.outline ? 1 : 0)}" fill="${c.outline ? '#000' : col}" fill-opacity="${c.outline ? .7 : 1}"/><circle cx="${m}" cy="${m}" r="${r}" fill="${col}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${W}" viewBox="0 0 ${W} ${W}">${body}</svg>`;
};

/* ---------------- perfil (convidado: salvo no aparelho) ---------------- */
AS.defKit = (i) => [
  { nome: 'ASSALTO',   pri: { id: 'rifle', sight: 'reddot', barrel: 'none', mag: 'std', grip: 'vert', skin: 'preto' }, sec: { id: 'pistol', sight: 'iron', barrel: 'none', mag: 'std', skin: 'preto' }, exp: 'grenade', tac: 'smoke' },
  { nome: 'PERTO',     pri: { id: 'shotgun', sight: 'iron', barrel: 'none', mag: 'ext', grip: 'none', skin: 'oliva' }, sec: { id: 'knife', skin: 'preto' }, exp: 'molotov', tac: 'flash' },
  { nome: 'LONGE',     pri: { id: 'sniper', barrel: 'sil', mag: 'std', grip: 'angle', skin: 'areia' }, sec: { id: 'revolver', barrel: 'none', mag: 'std', skin: 'preto' }, exp: 'mine', tac: 'flare' }
][i % 3];
AS.defProfile = () => ({
  v: 1, nome: 'Soldado', char: 'rainha', kit: 0, kits: [AS.defKit(0), AS.defKit(1), AS.defKit(2)],
  cross: Object.assign({}, AS.CROSS_DEF), equipe: 'auto',
  stats: { partidas: 0, vitorias: 0, abates: 0, mortes: 0, tiros: 0, acertos: 0, cabeca: 0 },
  dinheiro: 500, gear: { cap: 0, vest: 0, bag: 0, med: 0, boots: 0 }, own: [], ultimoGanho: 0,
  atualizado: 0
});
/* ---------------- vestiário (Fronteira Norte): vai no perfil em P.fn = { cab, f } e aparece para os outros jogadores ---------------- */
AS.CAB = { gorro: ['Gorro com a onça', 'Aberto na demonstração'], liso: ['Gorro liso', 'De selva'], preto: ['Capacete preto', 'Corte alto, com trilhos'], casco: ['Capacete verde', 'Corte alto, com trilhos'], bone: ['Boné', 'Na cor da farda'] };
AS.FARDAS = { rajada: ['Rajada', 'De selva'], verde: ['Verde-oliva', 'Lisa'], noturna: ['Noturna', 'Preta'], digital: ['Digital', 'Pontos de mata'] };
AS.vestUI = p => { const f = AS.fnFix(p.fn), ch = AS.charById(p.char);      // a mesma lista no menu e na sala
  return `<h3>Cabeça</h3>` + (ch.chapeu ? `<div class="vcab">${Object.entries(AS.CAB).map(([id, o]) => `<button class="${f.cab === id ? 'sel' : ''}" data-cab="${id}"><b>${o[0]}</b><small>${o[1]}</small></button>`).join('')}</div>` : `<p class="empty">${ch.nome} usa o próprio visual na cabeça. Gorro, capacete e boné vestem ${AS.charsLivres().filter(c => c.chapeu).map(c => c.nome).join(' e ')}.</p>`)
    + `<h3>Farda</h3><div class="vfar">${Object.entries(AS.FARDAS).map(([id, o]) => `<button class="${f.f === id ? 'sel' : ''}" data-farda="${id}"><i style="background-image:url(img/f-${id}.webp)"></i><b>${o[0]}</b><small>${o[1]}</small></button>`).join('')}</div>`; };
AS.vestPega = (p, d) => { const f = AS.fnFix(p.fn); if (d.cab) f.cab = d.cab; else if (d.farda) f.f = d.farda; else return false; p.fn = AS.fnFix(f); return true; };
AS.outraVersao = s => s && s[0] !== '1' ? '../' : '';      // código sem 1 na frente é sala da versão clássica
AS.fnFix = f => ({ cab: f && AS.CAB[f.cab] ? f.cab : 'gorro', f: f && AS.FARDAS[f.f] ? f.f : 'rajada' });
AS.fnKey = (id, f) => { f = AS.fnFix(f); return id + '|' + f.f + '|' + f.cab; };
AS.fnOpts = (id, f) => { f = AS.fnFix(f); const c = { gorro: ['gorro'], liso: ['liso'], preto: ['capacete', 'preto'], casco: ['capacete', 'verde'], bone: ['bone', { rajada: 'rajado', noturna: 'preto' }[f.f] || 'verde'] }[f.cab]; return { farda: f.f, cabeca: c[0], corCabeca: c[1] }; };
// corpo e tecido juntos, para o boneco não aparecer sem farda
AS.loadVest = (id, f) => Promise.all([AS.loadChar(id), window.CORPO ? CORPO.carrega(id + '.' + AS.fnFix(f).f).catch(() => null) : null]).then(a => a[0]);
AS.fixProfile = (p) => {
  const d = AS.defProfile();
  if (!p || typeof p !== 'object') return d;
  const o = Object.assign(d, p);
  if (!AS.CHARS.some(c => c.id === o.char)) o.char = 'rainha';
  if (!Array.isArray(o.kits) || o.kits.length !== 3) o.kits = d.kits.slice();
  o.kits = o.kits.map((k, i) => {
    const dk = AS.defKit(i); k = Object.assign({}, dk, k || {});
    k.pri = Object.assign({}, dk.pri, k.pri || {}); k.sec = Object.assign({}, dk.sec, k.sec || {});
    ['pri', 'sec'].forEach(sl => AS.WPARTS.forEach(pt => { const v = k[sl][pt]; if (v === undefined) return; const o = AS.PARTS[pt].ops.find(x => x.id === v); if (!o || !AS.opOk(k[sl].id, o)) delete k[sl][pt]; }));
    if (!AS.PRI.includes(k.pri.id)) k.pri.id = dk.pri.id;
    if (!AS.SEC.includes(k.sec.id)) k.sec.id = dk.sec.id;
    if (!AS.EXP[k.exp]) k.exp = 'grenade'; if (!AS.TAC[k.tac]) k.tac = 'smoke';
    k.nome = String(k.nome || ('KIT ' + (i + 1))).slice(0, 14);
    return k;
  });
  o.kit = Math.max(0, Math.min(2, o.kit | 0));
  o.cross = Object.assign({}, AS.CROSS_DEF, o.cross || {});
  o.stats = Object.assign({}, d.stats, o.stats || {});
  o.dinheiro = Math.max(0, Math.floor(+o.dinheiro || 0));
  o.gear = Object.assign({}, d.gear, o.gear || {});
  Object.keys(o.gear).forEach(k => { const G = AS.SHOP.gear.find(g => g.id === k); o.gear[k] = G ? Math.max(0, Math.min(G.lv.length, o.gear[k] | 0)) : 0; });
  o.xp = Math.max(0, o.xp | 0); if (!o.miss || typeof o.miss !== 'object') o.miss = null;
  o.own = Array.isArray(o.own) ? o.own.filter(x => typeof x === 'string').slice(0, 80) : [];
  // arma ou cor que ainda não foi comprada volta para a padrão
  o.kits.forEach((k, i) => { const dk = AS.defKit(i);
    if (!AS.owns(o, k.pri.id)) k.pri.id = dk.pri.id; if (!AS.owns(o, k.sec.id)) k.sec.id = dk.sec.id;
    ['pri', 'sec'].forEach(s => { if (k[s].skin && !AS.skinOk(o, k[s].id, k[s].skin)) k[s].skin = 'preto'; }); });
  o.wk = o.wk && typeof o.wk === 'object' ? o.wk : {};
  o.titulos = Array.isArray(o.titulos) ? o.titulos.slice(0, 20) : []; o.titulo = typeof o.titulo === 'string' && o.titulos.includes(o.titulo) ? o.titulo : '';
  if (o.passe && (typeof o.passe !== 'object' || typeof o.passe.t !== 'string')) o.passe = null;
  if (o.sem && typeof o.sem !== 'object') o.sem = null; if (o.dias && typeof o.dias !== 'object') o.dias = null;
  o.nome = String(o.nome || 'Soldado').slice(0, 16); o.fn = AS.fnFix(o.fn);
  return o;
};
AS.loadProfile = () => { let P; try { P = AS.fixProfile(JSON.parse(localStorage.getItem('as-profile'))); } catch (e) { P = AS.defProfile(); } if (!AS.podeChar(P.char)) P.char = 'rainha'; return P; };
AS.saveProfile = (p) => { p.atualizado = Date.now(); try { localStorage.setItem('as-profile', JSON.stringify(p)); } catch (e) { } if (AS.conta && AS.conta.sync) AS.conta.sync(p); };

/* ---------------- loja, dinheiro e equipamentos (v5) ---------------- */
AS.SHOP = {
  gear: [
    { id: 'cap',   nome: 'Capacete',      icon: '⛑', lv: [[700, 'Tiro na cabeça tira 20% menos'], [1600, 'Tiro na cabeça tira 35% menos'], [3200, 'Tiro na cabeça tira 50% menos']] },
    { id: 'vest',  nome: 'Colete',        icon: '🦺', lv: [[800, 'Começa cada vida com 25 de colete'], [1800, 'Começa com 50 de colete'], [3600, 'Começa com 75 de colete']] },
    { id: 'bag',   nome: 'Mochila',       icon: '🎒', lv: [[700, '+1 explosivo e +1 complementar'], [2000, '+2 explosivos, +2 complementares e +30% de munição']] },
    { id: 'med',   nome: 'Bolsa médica',  icon: '✚', lv: [[500, 'Começa com 2 kits de saúde'], [1400, 'Começa com 3 kits e cura 30% mais rápido']] },
    { id: 'boots', nome: 'Botas táticas', icon: '🥾', lv: [[900, '+5% de velocidade e metade do dano de queda'], [2200, '+9% de velocidade e passos silenciosos']] }
  ],
  weapons: { ak: 1200, burst: 1500, mpistol: 900, launcher: 2800, fal: 1800, vetor: 1400, auto12: 2000, besta: 1600, rotativa: 4000, pesada: 3200, deagle: 1100, duplas: 1300, facao: 800 }
};
AS.owns = (P, id) => {
  if (!id) return true;
  if (id.startsWith('skin:')) { const o = AS.PARTS.skin.ops.find(x => x.id === id.slice(5)); return !o || (!o.p && !o.ms && !o.ps) || (P.own || []).includes(id) || (!!o.ps && AS.passLevel(P) >= o.ps); }
  if (AS.SHOP.weapons[id] === undefined) return true;
  return (P.own || []).includes(id);
};
// efeitos dos equipamentos comprados (usados pela TV/anfitrião ao surgir)
AS.gearFx = (P) => {
  const g = (P && P.gear) || {};
  return {
    head: [1, .8, .65, .5][g.cap | 0] || 1,
    armor: [0, 25, 50, 75][g.vest | 0] || 0,
    exp: [0, 1, 2][g.bag | 0] || 0, tac: [0, 1, 2][g.bag | 0] || 0, ammo: (g.bag | 0) >= 2 ? 1.3 : 1,
    med: [1, 2, 3][g.med | 0] || 1, heal: (g.med | 0) >= 2 ? .7 : 1,
    speed: [1, 1.05, 1.09][g.boots | 0] || 1, fall: (g.boots | 0) >= 1 ? .5 : 1, quiet: (g.boots | 0) >= 2
  };
};
// dinheiro ganho numa partida
AS.reward = (r) => {
  if (!r) return 0;
  if (r.modo === 'coop') return 50 + (r.abates | 0) * 25 + (r.onda | 0) * 60 + (r.cabeca | 0) * 10;
  // oponente 🌰 100 · bonde 🌰 70 · morador −🌰 50
  return 50 + (r.abates | 0) * 100 + (r.fac | 0) * 70 - (r.civ | 0) * 50 + (r.cap | 0) * 150 + (r.cabeca | 0) * 30 + (r.vitoria ? 400 : 0) + Math.min(300, (r.serie | 0) * 50);
};
/* ---------------- patentes (XP de cada partida) ---------------- */
AS.RANKS = [[0, 'Recruta', 'REC'], [200, 'Soldado', 'SD'], [500, 'Cabo', 'CB'], [900, '3º Sargento', '3º SGT'], [1400, '2º Sargento', '2º SGT'], [2000, '1º Sargento', '1º SGT'], [2800, 'Subtenente', 'ST'],
  [3800, 'Aspirante', 'ASP'], [5000, '2º Tenente', '2º TEN'], [6500, '1º Tenente', '1º TEN'], [8500, 'Capitão', 'CAP'], [11000, 'Major', 'MAJ'], [14000, 'Tenente-Coronel', 'TC'], [18000, 'Coronel', 'CEL'], [24000, 'General', 'GEN']];
AS.rank = xp => { let i = 0; while (i < AS.RANKS.length - 1 && xp >= AS.RANKS[i + 1][0]) i++; const R = AS.RANKS[i], N = AS.RANKS[i + 1]; return { i, nome: R[1], sig: R[2], de: R[0], ate: N ? N[0] : null, prox: N ? N[1] : null }; };
AS.xpOf = r => 25 + (r.abates | 0) * 10 + (r.cabeca | 0) * 5 + (r.vitoria ? 60 : 0) + (r.cap | 0) * 30 + (r.fac | 0) * 5;
/* ---------------- missões diárias ---------------- */
AS.MISS_POOL = [
  { id: 'abates', nome: 'Faça 15 abates', key: 'abates', meta: 15, premio: 400 },
  { id: 'cabeca', nome: 'Acerte 8 tiros na cabeça', key: 'cabeca', meta: 8, premio: 350 },
  { id: 'vit', nome: 'Vença 1 partida', key: 'vitoria', meta: 1, premio: 500 },
  { id: 'cap', nome: 'Faça 2 capturas ou objetivos', key: 'cap', meta: 2, premio: 450 },
  { id: 'part', nome: 'Jogue 3 partidas', key: 'partidas', meta: 3, premio: 300 },
  { id: 'serie', nome: 'Faça 5 abates seguidos', key: 'serie', meta: 5, premio: 500, max: true },
  { id: 'bonde', nome: 'Use 10 habilidades', key: 'hab', meta: 10, premio: 350 },
  { id: 'abates2', nome: 'Faça 30 abates', key: 'abates', meta: 30, premio: 700 }];
AS.today = () => { const d = new Date(); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
AS.missions = P => {
  const day = AS.today();
  if (!P.miss || P.miss.day !== day) { let h = 0; for (const c of day) h = (h * 31 + c.charCodeAt(0)) >>> 0; const pool = AS.MISS_POOL.slice(), L = [];
    while (L.length < 3 && pool.length) { h = (h * 1103515245 + 12345) >>> 0; const M = pool.splice(h % pool.length, 1)[0]; if (!L.some(x => x.key === M.key)) L.push({ id: M.id, prog: 0, done: false }); }
    P.miss = { day, list: L }; }
  return P.miss.list.map(x => Object.assign({}, AS.MISS_POOL.find(M => M.id === x.id), x));
};
/* ---------------- maestria de arma: abates com cada arma sobem o nível dela e liberam cores só dela ---------------- */
AS.MAST = [0, 10, 30, 60, 100, 160, 250];              // abates para os níveis 0..6
AS.mastery = (P, wid) => { const k = (P.wk && P.wk[wid]) | 0; let lv = 0; while (lv < AS.MAST.length - 1 && k >= AS.MAST[lv + 1]) lv++; return { k, lv, de: AS.MAST[lv], ate: AS.MAST[lv + 1] || null }; };
AS.skinOk = (P, wid, sid) => { const o = AS.PARTS.skin.ops.find(x => x.id === sid); if (!o) return false; if (o.ms) return AS.mastery(P, wid).lv >= o.ms; return AS.owns(P, 'skin:' + sid); };
AS.skinLock = (P, wid, o) => AS.skinOk(P, wid, o.id) ? '' : o.ms ? `maestria ${o.ms}` : o.ps ? `passe ${o.ps}` : o.p ? AS.money(o.p) : '';

/* ---------------- passe de temporada: 30 níveis, XP de partida e de missão; recompensa cai sozinha ao subir ---------------- */
AS.PASS_XP = 260;                                      // XP por nível
AS.season = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); };
AS.seasonNome = () => 'TEMPORADA ' + ['JANEIRO', 'FEVEREIRO', 'MARÇO', 'ABRIL', 'MAIO', 'JUNHO', 'JULHO', 'AGOSTO', 'SETEMBRO', 'OUTUBRO', 'NOVEMBRO', 'DEZEMBRO'][new Date().getMonth()];
AS.TITULOS = { 3: 'Novato', 8: 'Linha de Frente', 14: 'Veterano', 18: 'Caçador', 24: 'Elite', 28: 'Lenda da Arena' };
AS.passReward = n => {                                 // recompensa do nível n (1..30)
  const sk = AS.PARTS.skin.ops.find(o => o.ps === n); if (sk) return { t: 'cor', id: sk.id, nome: 'Cor ' + sk.nome, ic: '🎨', c: sk.c };
  if (AS.TITULOS[n]) return { t: 'titulo', nome: 'Título “' + AS.TITULOS[n] + '”', ic: '🏷️', v: AS.TITULOS[n] };
  if (n % 10 === 0) return { t: 'din', v: 2500, nome: AS.money(2500), ic: '🧺' };
  return { t: 'din', v: 200 + (n % 5 === 0 ? 600 : n * 20), nome: AS.money(200 + (n % 5 === 0 ? 600 : n * 20)), ic: '🌰' };
};
AS.passFix = P => { const t = AS.season(); if (!P.passe || P.passe.t !== t) P.passe = { t, xp: 0 }; P.passe.xp = Math.max(0, P.passe.xp | 0); return P.passe; };
AS.passLevel = P => { const pa = P && P.passe && P.passe.t === AS.season() ? P.passe : null; return pa ? Math.min(30, Math.floor(pa.xp / AS.PASS_XP)) : 0; };
AS.passAdd = (P, xp) => {                              // soma XP e entrega o que subir; devolve a lista de recompensas
  const pa = AS.passFix(P), a = AS.passLevel(P); pa.xp += Math.max(0, xp | 0); const b = AS.passLevel(P), got = [];
  for (let n = a + 1; n <= b; n++) { const R = AS.passReward(n); got.push(Object.assign({ n }, R));
    if (R.t === 'din') P.dinheiro = (P.dinheiro | 0) + R.v; else if (R.t === 'cor') { if (!P.own.includes('skin:' + R.id)) P.own.push('skin:' + R.id); } else if (R.t === 'titulo') { P.titulos = P.titulos || []; if (!P.titulos.includes(R.v)) P.titulos.push(R.v); P.titulo = R.v; } }
  return got;
};

/* ---------------- desafios da semana (maiores que as missões do dia) ---------------- */
AS.WEEK_POOL = [
  { id: 'w_ab', nome: 'Faça 120 abates', key: 'abates', meta: 120, premio: 1800, xp: 500 },
  { id: 'w_vi', nome: 'Vença 8 partidas', key: 'vitoria', meta: 8, premio: 2000, xp: 500 },
  { id: 'w_hs', nome: 'Acerte 50 tiros na cabeça', key: 'cabeca', meta: 50, premio: 1600, xp: 450 },
  { id: 'w_hab', nome: 'Use 60 habilidades', key: 'hab', meta: 60, premio: 1400, xp: 400 },
  { id: 'w_ult', nome: 'Use a suprema 12 vezes', key: 'ult', meta: 12, premio: 1600, xp: 450 },
  { id: 'w_pa', nome: 'Jogue 15 partidas', key: 'partidas', meta: 15, premio: 1500, xp: 450 },
  { id: 'w_cap', nome: 'Faça 12 capturas ou objetivos', key: 'cap', meta: 12, premio: 1800, xp: 500 },
  { id: 'w_mvp', nome: 'Seja o destaque (MVP) 4 vezes', key: 'mvp', meta: 4, premio: 2200, xp: 550 }];
AS.week = () => { const d = new Date(), a = new Date(d.getFullYear(), 0, 1); return d.getFullYear() + '-S' + Math.ceil(((d - a) / 864e5 + a.getDay() + 1) / 7); };
AS.weekly = P => {
  const wk = AS.week();
  if (!P.sem || P.sem.wk !== wk) { let h = 7; for (const c of wk) h = (h * 31 + c.charCodeAt(0)) >>> 0; const pool = AS.WEEK_POOL.slice(), L = [];
    while (L.length < 3 && pool.length) { h = (h * 1103515245 + 12345) >>> 0; L.push({ id: pool.splice(h % pool.length, 1)[0].id, prog: 0, done: false }); }
    P.sem = { wk, list: L }; }
  return P.sem.list.map(x => Object.assign({}, AS.WEEK_POOL.find(M => M.id === x.id), x));
};

/* ---------------- bônus de entrada diária: dias seguidos pagam mais (até 7) ---------------- */
AS.daily = P => {                                      // chama ao abrir o hub; devolve { v, seq } se pagou agora
  const day = AS.today(), D = P.dias || (P.dias = { ult: '', seq: 0 });
  if (D.ult === day) return null;
  const y = new Date(Date.now() - 864e5), ontem = y.getFullYear() + '-' + (y.getMonth() + 1) + '-' + y.getDate();
  D.seq = D.ult === ontem ? Math.min(7, (D.seq | 0) + 1) : 1; D.ult = day;
  const v = 100 + D.seq * 60; P.dinheiro = (P.dinheiro | 0) + v; return { v, seq: D.seq };
};

AS.applyResult = (P, r) => {
  const S = P.stats; S.partidas++; S.vitorias += r.vitoria | 0; S.abates += r.abates | 0; S.mortes += r.mortes | 0; S.tiros += r.tiros | 0; S.acertos += r.acertos | 0; S.cabeca += r.cabeca | 0;
  S.mvp = (S.mvp | 0) + (r.mvp | 0);
  let g = AS.reward(r), pxp = AS.xpOf(r) + (r.mvp ? 40 : 0);
  // patente
  const r0 = AS.rank(P.xp | 0).i; P.xp = (P.xp | 0) + AS.xpOf(r); const r1 = AS.rank(P.xp).i; P.subiu = r1 > r0 ? AS.rank(P.xp).nome : '';
  // maestria por arma
  P.wk = P.wk || {}; P.mastUp = [];
  Object.entries(r.wk || {}).forEach(([wid, n]) => { if (!AS.WEAP[wid]) return; const a = AS.mastery(P, wid).lv; P.wk[wid] = (P.wk[wid] | 0) + (n | 0); const b = AS.mastery(P, wid).lv; if (b > a) { P.mastUp.push(AS.WEAP[wid].name + ' nv ' + b); g += 150 * b; } });
  // missões do dia e desafios da semana
  AS.missions(P); AS.weekly(P); P.missOk = [];
  const prog = (list, pool) => list.forEach(x => { const M = pool.find(m => m.id === x.id); if (!M || x.done) return; const v = M.key === 'partidas' ? 1 : (r[M.key] | 0);
    x.prog = M.max ? Math.max(x.prog, v) : x.prog + v; if (x.prog >= M.meta) { x.prog = M.meta; x.done = true; g += M.premio; pxp += M.xp || 120; P.missOk.push(M.nome + ' +' + AS.money(M.premio)); } });
  prog(P.miss.list, AS.MISS_POOL); prog(P.sem.list, AS.WEEK_POOL);
  P.dinheiro = Math.max(0, (P.dinheiro | 0) + g);
  P.passeUp = AS.passAdd(P, pxp);
  P.ultimoGanho = g; return g;
};
AS.money = v => '🌰 ' + Math.round(v || 0).toLocaleString('pt-BR');
// tela da loja (usada no Meu Soldado do online e no celular do modo TV)
AS.shopCSS = () => {
  if (typeof document === 'undefined' || document.getElementById('shopcss')) return;
  const st = document.createElement('style'); st.id = 'shopcss';
  st.textContent = `.shop{display:flex;flex-direction:column;gap:12px;text-align:left}.shop .saldo{font:700 26px Arena,sans-serif;color:#7ee06a;display:flex;justify-content:space-between;align-items:center;gap:10px}
.shop .saldo small{font:500 13px Saira,sans-serif;color:#cfd6c4;opacity:.8}.shop h4{margin:6px 0 0;font:700 15px Arena,sans-serif;letter-spacing:1px;color:#d9c48f}
.shop .it{display:grid;grid-template-columns:34px minmax(0,1fr) auto;gap:10px;align-items:center;background:rgba(255,255,255,.06);border-radius:10px;padding:9px 10px}
.shop .ic{font-size:22px;text-align:center}.shop .it b{display:block;font:700 15px Arena,sans-serif;letter-spacing:.5px}.shop .it small{display:block;opacity:.75;font-size:12px;line-height:1.35}
.shop .lv{display:flex;gap:3px;margin-top:4px}.shop .lv i{width:16px;height:5px;border-radius:2px;background:rgba(255,255,255,.18)}.shop .lv i.on{background:#7ee06a}
.shop button.buy{font:700 13px Arena,sans-serif;letter-spacing:1px;padding:9px 12px;border-radius:9px;border:0;background:#3a9d3a;color:#fff;min-height:40px;white-space:nowrap;cursor:pointer}
.shop button.buy:disabled{background:rgba(255,255,255,.12);color:rgba(255,255,255,.5)}.shop button.buy.ok{background:transparent;border:1px solid rgba(126,224,106,.5);color:#7ee06a}
.shop .sw{width:22px;height:22px;border-radius:6px;display:inline-block;border:2px solid rgba(255,255,255,.3)}.shop .msg{min-height:18px;font-size:13px;color:#ffd36b}`;
  document.head.appendChild(st);
};
AS.shopUI = (el, P, onChange) => {
  AS.shopCSS();
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const btn = (key, price, owned) => owned ? `<button class="buy ok" disabled>✓ COMPRADO</button>` : `<button class="buy" data-buy="${key}" ${P.dinheiro < price ? 'disabled' : ''}>${AS.money(price)}</button>`;
  const draw = (msg) => {
    const RK = AS.rank(P.xp | 0), pc = RK.ate ? Math.round(((P.xp | 0) - RK.de) / (RK.ate - RK.de) * 100) : 100;
    let h = `<div class="shop"><div class="saldo"><span>${AS.money(P.dinheiro)}</span><small>Ganhe castanhas a cada partida:<br>🌰 100 por abate · 🌰 150 por captura</small></div>`
      + `<div class="it"><span class="ic">🎖️</span><div><b>${esc(RK.nome)} · ${P.xp | 0} XP</b><small>${RK.prox ? 'Próxima patente: ' + esc(RK.prox) + ' em ' + (RK.ate - (P.xp | 0)) + ' XP' : 'Patente máxima'}</small><span class="lv"><i class="on" style="width:${pc}%;max-width:none;flex:none"></i></span></div></div>`
      + `<h4>MISSÕES DE HOJE</h4>` + AS.missions(P).map(M => `<div class="it"><span class="ic">${M.done ? '✅' : '🎯'}</span><div><b>${esc(M.nome)}</b><small>${M.prog}/${M.meta} · prêmio ${AS.money(M.premio)}</small><span class="lv"><i class="on" style="width:${Math.round(M.prog / M.meta * 100)}%;max-width:none;flex:none"></i></span></div></div>`).join('')
      + `<div class="msg">${esc(msg || '')}</div><h4>EQUIPAMENTOS</h4>`;
    AS.SHOP.gear.forEach(G => {
      const lv = P.gear[G.id] | 0, nx = G.lv[lv];
      h += `<div class="it"><span class="ic">${G.icon}</span><div><b>${G.nome}${lv ? ' · nível ' + lv : ''}</b><small>${esc(nx ? 'Próximo: ' + nx[1] : G.lv[G.lv.length - 1][1])}</small><span class="lv">${G.lv.map((_, k) => `<i class="${k < lv ? 'on' : ''}"></i>`).join('')}</span></div>${nx ? btn('gear:' + G.id, nx[0], false) : '<button class="buy ok" disabled>MÁXIMO</button>'}</div>`;
    });
    h += `<h4>ARMAS</h4>`;
    Object.entries(AS.SHOP.weapons).forEach(([id, p]) => { const W = AS.WEAP[id]; h += `<div class="it"><span class="ic">${W.slot === 'pri' ? '🔫' : '🔫'}</span><div><b>${W.name}</b><small>${esc({ ak: 'Fuzil pesado: mais dano, mais recuo.', burst: 'Rajada de 3 tiros, muito precisa.', mpistol: 'Secundária automática para combate de perto.', launcher: 'Granada explosiva que estoura no impacto.', fal: 'Poucos tiros, muito dano e alcance. Atravessa parede.', vetor: 'A cadência mais alta do jogo. Só de perto.', auto12: 'Escopeta automática com 8 cartuchos.', besta: 'Silenciosa. Um virote, quase sempre um abate.', rotativa: '150 tiros sem parar. Pesada: você anda devagar.', pesada: 'Um tiro no corpo derruba. Atravessa qualquer parede fina.', deagle: 'Secundária de dano alto e coice forte.', duplas: 'Duas pistolas, 24 tiros em sequência.', facao: 'Mais alcance e dano que a faca.' }[id] || '')}</small></div>${btn('w:' + id, p, AS.owns(P, id))}</div>`; });
    h += `<h4>CORES DE ARMA</h4>`;
    AS.PARTS.skin.ops.filter(o => o.p).forEach(o => { const lock = o.r && RK.i < o.r && !AS.owns(P, 'skin:' + o.id); h += `<div class="it"><span class="ic"><span class="sw" style="background:#${o.c.toString(16).padStart(6, '0')}"></span></span><div><b>${esc(o.nome)}</b><small>${lock ? '🔒 Libera na patente ' + esc(AS.RANKS[o.r][1]) : 'Aplica em qualquer arma no editor de kits.'}</small></div>${lock ? '<button class="buy" disabled>🔒</button>' : btn('s:' + o.id, o.p, AS.owns(P, 'skin:' + o.id))}</div>`; });
    el.innerHTML = h + '</div>';
  };
  el.onclick = e => {
    const b = e.target.closest('[data-buy]'); if (!b) return;
    const [k, id] = b.dataset.buy.split(':'); let price = 0, ok = false, nome = '';
    if (k === 'gear') { const G = AS.SHOP.gear.find(g => g.id === id), lv = P.gear[id] | 0; if (!G || !G.lv[lv]) return; price = G.lv[lv][0]; nome = G.nome + ' nível ' + (lv + 1); if (P.dinheiro >= price) { P.gear[id] = lv + 1; ok = true; } }
    else if (k === 'w') { price = AS.SHOP.weapons[id]; nome = AS.WEAP[id].name; if (P.dinheiro >= price && !AS.owns(P, id)) { P.own.push(id); ok = true; } }
    else if (k === 's') { const o = AS.PARTS.skin.ops.find(x => x.id === id); price = o.p; nome = 'Cor ' + o.nome; if (o.r && AS.rank(P.xp | 0).i < o.r) return draw('Precisa da patente ' + AS.RANKS[o.r][1] + '.'); if (P.dinheiro >= price && !AS.owns(P, 'skin:' + id)) { P.own.push('skin:' + id); ok = true; } }
    if (ok) { P.dinheiro -= price; AS.saveProfile(P); if (onChange) onChange(); draw('Comprado: ' + nome); }
    else draw('Dinheiro insuficiente.');
  };
  draw();
};

/* ---------------- cores dos jogadores e das equipes ---------------- */
AS.PCOL = ['#3d8bff', '#ff4b3e', '#4fc94a', '#ffcc33', '#b46bff', '#ff8a2a'];
AS.TEAMCOL = ['#3d8bff', '#ff4b3e'];
AS.TEAMNOME = ['AZUL', 'VERMELHA'];
AS.MODES = {
  solo:  { nome: 'PISTA DE INSTRUÇÃO', desc: 'Você contra bots, com quantidade e dificuldade escolhidas.' },
  ffa:   { nome: 'TODOS CONTRA TODOS',  desc: 'Cada um por si. Vence quem chegar ao limite de abates.' },
  teams: { nome: 'AZUL CONTRA VERMELHA', desc: 'Azul × vermelha. Sem fogo amigo. Placar por equipe.' },
  ctf:   { nome: 'CAPTURA DE BANDEIRA', desc: 'Pegue a bandeira inimiga e leve até a sua base. 3 capturas vencem.' },
  dom:   { nome: 'TOMAR AS MARGENS',    desc: 'Domine os pontos A, B e C. Cada ponto seu soma pontos; 150 vence.' },
  rei:   { nome: 'REI DO MORRO',        desc: 'Uma zona só, que muda de lugar a cada minuto. Quem fica nela pontua; 100 vence.' },
  sd:    { nome: 'RÁDIO CLANDESTINO',  desc: 'Rodadas sem renascer. Azul põe a carga no rádio A ou C, vermelha defende e desarma. 4 rodadas vencem.' },
  ref:   { nome: 'RESGATE DO GUIA',    desc: 'Azul tira o guia ribeirinho do cativeiro e leva até o helicóptero. 2 resgates vencem.' },
  cmb:   { nome: 'ESCOLTA DA CARGA',    desc: 'Azul escolta o caminhão até a base vermelha; ele só anda com azul perto e sem vermelho.' },
  inf:   { nome: 'INFECÇÃO',            desc: 'Começa com 1 infectado de faca. Quem ele mata vira infectado. Sobreviva até o fim.' },
  gg:    { nome: 'CORRIDA ARMADA',      desc: 'Cada abate troca a sua arma pela próxima da lista. Abate de faca rouba um nível do inimigo. Quem matar com a última arma vence.' },
  br:    { nome: 'BATTLE ROYALE',       desc: 'Todos saltam de paraquedas só com faca. Armas no chão, gás fechando, sem renascer. Último de pé vence.' },
  coop:  { nome: 'NOITE DO MAPINGUARI', desc: 'Resistir em grupo, até 6 jogadores, contra ondas de criaturas.' }
};
/* mapas e grupos de modos para os menus (nome curto; o jogo tem a descrição completa em MAPS) */
AS.MAPAS = {
  selva: ['Igarapé do Rastro', 'Mata com neblina e pontes'], campo: ['Campo de treino', 'Pátio, colina com torre e vila'], cidadela: ['Cidadela', 'Três corredores, praça e passarelas'],
  porto: ['Porto', 'Contêineres e guindastes, fim de tarde'], galpao: ['Galpão', 'Armazém com mezanino, à noite'], favela: ['Favela', 'Morro em três níveis, becos e lajes'], trincheira: ['Trincheira', 'Front de inverno com neve e bunkers']
};
AS.MAPAS_MENU = ['selva', 'campo', 'cidadela', 'porto', 'galpao'];      // os outros continuam abrindo por código de sala
AS.GRUPOS = [['Missões', ['coop', 'ref', 'cmb', 'sd', 'dom']], ['Força adversária', ['teams', 'ffa', 'ctf']], ['Instrução', ['solo', 'gg']]];
AS.MODON = { solo: 'Pista de instrução', ffa: 'Cada um por si', teams: 'Azul contra vermelha', ctf: 'Captura de bandeira', dom: 'Tomar as margens', rei: 'Rei do morro', sd: 'Rádio clandestino', ref: 'Resgate do guia', cmb: 'Escolta da carga', inf: 'Infecção', gg: 'Corrida armada', br: 'Battle royale', coop: 'Noite do Mapinguari' };
AS.DICAS = ['Quem agacha para atirar espalha menos os tiros.', 'O radar aparece com 3 abates seguidos. Com 9 vem o RPG.', 'Porta fechada não segura tiro de fuzil: atire através dela.', 'O Vestiário fica no menu: sua farda aparece para todo mundo na sala.', 'Troque para a secundária em vez de recarregar no meio da troca de tiros.', 'Segure a granada menos tempo do que parece: ela rola.', 'Passos correndo dão para ouvir a 20 metros. Andar agachado não faz barulho.'];
/* tela de carga, igual no hub e no jogo */
AS.carga = (on, o = {}) => {
  let el = document.getElementById('carga'); if (!el) { if (!on) return; el = document.createElement('div'); el.id = 'carga'; document.body.appendChild(el); }
  if (!on) { el.classList.remove('on'); return; } const m = AS.MAPAS[o.mapa] ? o.mapa : 'campo';
  if (el.dataset.k !== m + o.modo + o.txt) { el.dataset.k = m + o.modo + o.txt; el.style.backgroundImage = `url(mapas/${m}.webp)`; el.innerHTML = `<div><div class="t">${o.modo ? AS.MAPAS[m][0] : 'Fronteira Norte'}</div><p>${o.modo ? AS.MODON[o.modo] || '' : ''}</p><p class="dica">${o.txt || AS.DICAS[Math.random() * AS.DICAS.length | 0]}</p><div class="barra"><i></i></div></div>`; }
  el.classList.add('on'); if (o.p !== undefined) { const b = el.querySelector('.barra i'); requestAnimationFrame(() => { b.style.width = Math.round(o.p * 100) + '%'; }); }
};
})(typeof window !== 'undefined' ? window : globalThis);
