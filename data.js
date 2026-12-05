/* Arena Split v4 — catálogo de armas, peças, explosivos, personagens e perfil (compartilhado por TV, celular e Meu Soldado) */
(function (G) {
'use strict';
const AS = G.AS = G.AS || {};

/* ---------------- personagens ---------------- */
AS.CHARS = [
  { id: 'rainha',  nome: 'Rainha',  desc: 'Coque crespo volumoso e tiara tática dourada.', h: 1.72 },
  { id: 'nordica', nome: 'Nórdica', desc: 'Trança loira, capacete com headset e joelheiras.', h: 1.80 },
  { id: 'morena',  nome: 'Morena',  desc: 'Rabo de cavalo, boné com óculos escuros e bandana.', h: 1.76 },
  { id: 'tanque',  nome: 'Tanque',  desc: 'Fortão de barba, colete pesado com placas.', h: 1.86 },
  { id: 'vareta',  nome: 'Vareta',  desc: 'Magrelo de óculos, rádio com antena nas costas.', h: 1.95 },
  { id: 'bigode',  nome: 'Bigode',  desc: 'Gordão de bigode, boné para trás e mochila de saúde.', h: 1.72 }
];
AS.charById = id => AS.CHARS.find(c => c.id === id) || AS.CHARS[0];

/* ---------------- armas ----------------
   dmg dano por projétil, rate intervalo entre tiros (s), mag pente, res reserva, spread dispersão (rad),
   ads dispersão mirando (opcional), reload (s), range alcance (m), kick recuo, zoom fov mirando,
   adsT tempo para mirar (s), snd som, push empurrão, slot pri/sec */
AS.WEAP = {
  rifle:    { name: 'FUZIL',        slot: 'pri', dmg: 18, rate: 0.1,   mag: 30, res: 120, spread: 0.016, pel: 1, reload: 1.8, range: 150, auto: true,  kick: 0.011, zoom: 34, adsT: .25, snd: 0, push: .5 },
  smg:      { name: 'SMG',          slot: 'pri', dmg: 12, rate: 0.066, mag: 32, res: 160, spread: 0.03,  pel: 1, reload: 1.5, range: 70,  auto: true,  kick: 0.007, zoom: 40, adsT: .18, snd: 3, push: .3 },
  shotgun:  { name: 'ESCOPETA',     slot: 'pri', dmg: 12, rate: 0.85,  mag: 6,  res: 30,  spread: 0.075, pel: 9, reload: 2.2, range: 34,  auto: false, kick: 0.05,  zoom: 46, adsT: .22, snd: 2, push: .6 },
  sniper:   { name: 'SNIPER',       slot: 'pri', dmg: 95, rate: 1.25,  mag: 5,  res: 20,  spread: 0.06,  ads: 0.0006, pel: 1, reload: 2.6, range: 260, auto: false, kick: 0.07, zoom: 12, adsT: .45, snd: 4, scope: true, push: 3 },
  lmg:      { name: 'METRALHADORA', slot: 'pri', dmg: 16, rate: 0.085, mag: 75, res: 150, spread: 0.032, pel: 1, reload: 3.4, range: 120, auto: true,  kick: 0.009, zoom: 38, adsT: .42, snd: 0, push: .5, slow: .88 },
  dmr:      { name: 'DMR',          slot: 'pri', dmg: 42, rate: 0.3,   mag: 12, res: 48,  spread: 0.014, ads: 0.003, pel: 1, reload: 2.2, range: 200, auto: false, kick: 0.035, zoom: 26, adsT: .34, snd: 1, push: 1 },
  pistol:   { name: 'PISTOLA',      slot: 'sec', dmg: 24, rate: 0.22,  mag: 12, res: 72,  spread: 0.01,  pel: 1, reload: 1.2, range: 90,  auto: false, kick: 0.02,  zoom: 42, adsT: .14, snd: 1, push: .5 },
  revolver: { name: 'REVÓLVER',     slot: 'sec', dmg: 48, rate: 0.5,   mag: 6,  res: 36,  spread: 0.012, pel: 1, reload: 2.4, range: 80,  auto: false, kick: 0.055, zoom: 40, adsT: .18, snd: 2, push: 1 },
  knife:    { name: 'FACA',         slot: 'sec', dmg: 55, rate: 0.55,  mag: 1,  res: 0,   spread: 0,     pel: 1, reload: 0,   range: 2.3, auto: false, kick: 0.0,   zoom: 50, adsT: .1,  snd: -1, push: 1.5, melee: true }
};
AS.PRI = ['rifle', 'smg', 'shotgun', 'sniper', 'lmg', 'dmr'];
AS.SEC = ['pistol', 'revolver', 'knife'];

/* ---------------- peças ---------------- */
AS.PARTS = {
  sight:  { nome: 'Mira', ops: [
    { id: 'iron',   nome: 'Mira de ferro' },
    { id: 'reddot', nome: 'Red dot',     m: { adsT: .9, adsSp: .9 } },
    { id: 'holo',   nome: 'Holográfica', m: { adsT: 1.0, adsSp: .8 } },
    { id: 'scope4', nome: 'Luneta 4x',   m: { adsT: 1.35, adsSp: .55, zoom: 20 } }] },
  barrel: { nome: 'Cano', ops: [
    { id: 'none', nome: 'Padrão' },
    { id: 'sil',  nome: 'Silenciador', m: { range: .78, dmg: .95, silent: 1 } },
    { id: 'comp', nome: 'Compensador', m: { kick: .72, spread: 1.06 } }] },
  mag:    { nome: 'Pente', ops: [
    { id: 'std', nome: 'Padrão' },
    { id: 'ext', nome: 'Estendido', m: { mag: 1.5, reload: 1.25 } }] },
  grip:   { nome: 'Empunhadura', ops: [
    { id: 'none',  nome: 'Sem empunhadura' },
    { id: 'vert',  nome: 'Vertical (menos recuo)', m: { kick: .8 } },
    { id: 'angle', nome: 'Angulada (mira rápida)', m: { adsT: .75 } }] },
  skin:   { nome: 'Cor', ops: [
    { id: 'preto',  nome: 'Preto',     c: 0x1e1f1c },
    { id: 'oliva',  nome: 'Oliva',     c: 0x4e5a30 },
    { id: 'areia',  nome: 'Areia',     c: 0xb39b6a },
    { id: 'cinza',  nome: 'Cinza',     c: 0x6b6f73 },
    { id: 'dourado', nome: 'Dourado',  c: 0xc99a3a }] }
};
AS.partAllowed = (wid, part) => {
  const W = AS.WEAP[wid]; if (!W || W.melee) return false;
  if (part === 'skin') return true;
  if (part === 'sight' && W.scope) return false;
  if (W.slot === 'sec' && (part === 'grip' || part === 'sight')) return part === 'sight' && wid !== 'revolver' ? true : false;
  return true;
};
AS.partOp = (part, id) => { const P = AS.PARTS[part]; return P.ops.find(o => o.id === id) || P.ops[0]; };

// números finais de uma arma com as peças escolhidas
AS.stats = (wid, parts) => {
  const W = AS.WEAP[wid] || AS.WEAP.rifle, s = Object.assign({}, W);
  s.adsSp = W.ads !== undefined ? W.ads : W.spread * .45; s.silent = false; s.id = wid;
  parts = parts || {};
  ['sight', 'barrel', 'mag', 'grip'].forEach(k => {
    if (!AS.partAllowed(wid, k)) return;
    const o = AS.partOp(k, parts[k]); if (!o.m) return;
    for (const [f, v] of Object.entries(o.m)) {
      if (f === 'silent') s.silent = true;
      else if (f === 'zoom') s.zoom = Math.min(s.zoom, v);
      else if (f === 'mag') s.mag = Math.round(s.mag * v);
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
    if (c.outline) body += cross().map(a => line(...a) + ` ${o}/>`).join('');
    body += cross().map(a => line(...a) + ` stroke="${col}" stroke-width="${t}"/>`).join('');
  }
  if (c.style === 'circulo') {
    const r = Math.max(4, L - 1);
    if (c.outline) body += `<circle cx="${m}" cy="${m}" r="${r}" fill="none" ${o}/>`;
    body += `<circle cx="${m}" cy="${m}" r="${r}" fill="none" stroke="${col}" stroke-width="${t}"/>`;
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
  atualizado: 0
});
AS.fixProfile = (p) => {
  const d = AS.defProfile();
  if (!p || typeof p !== 'object') return d;
  const o = Object.assign(d, p);
  if (!AS.CHARS.some(c => c.id === o.char)) o.char = 'rainha';
  if (!Array.isArray(o.kits) || o.kits.length !== 3) o.kits = d.kits.slice();
  o.kits = o.kits.map((k, i) => {
    const dk = AS.defKit(i); k = Object.assign({}, dk, k || {});
    k.pri = Object.assign({}, dk.pri, k.pri || {}); k.sec = Object.assign({}, dk.sec, k.sec || {});
    if (!AS.PRI.includes(k.pri.id)) k.pri.id = dk.pri.id;
    if (!AS.SEC.includes(k.sec.id)) k.sec.id = dk.sec.id;
    if (!AS.EXP[k.exp]) k.exp = 'grenade'; if (!AS.TAC[k.tac]) k.tac = 'smoke';
    k.nome = String(k.nome || ('KIT ' + (i + 1))).slice(0, 14);
    return k;
  });
  o.kit = Math.max(0, Math.min(2, o.kit | 0));
  o.cross = Object.assign({}, AS.CROSS_DEF, o.cross || {});
  o.stats = Object.assign({}, d.stats, o.stats || {});
  o.nome = String(o.nome || 'Soldado').slice(0, 16);
  return o;
};
AS.loadProfile = () => { try { return AS.fixProfile(JSON.parse(localStorage.getItem('as-profile'))); } catch (e) { return AS.defProfile(); } };
AS.saveProfile = (p) => { p.atualizado = Date.now(); try { localStorage.setItem('as-profile', JSON.stringify(p)); } catch (e) { } if (AS.conta && AS.conta.sync) AS.conta.sync(p); };

/* ---------------- cores dos jogadores e das equipes ---------------- */
AS.PCOL = ['#3d8bff', '#ff4b3e', '#4fc94a', '#ffcc33', '#b46bff', '#ff8a2a'];
AS.TEAMCOL = ['#3d8bff', '#ff4b3e'];
AS.TEAMNOME = ['AZUL', 'VERMELHA'];
AS.MODES = {
  solo:  { nome: 'SOZINHO CONTRA BOTS', desc: 'Você contra bots, com quantidade e dificuldade escolhidas.' },
  ffa:   { nome: 'TODOS CONTRA TODOS',  desc: 'Cada um por si. Vence quem chegar ao limite de abates.' },
  teams: { nome: 'EQUIPES',             desc: 'Azul × vermelha. Sem fogo amigo. Placar por equipe.' },
  coop:  { nome: 'NÓS × ZUMBIS',        desc: 'Cooperativo em ondas, até 6 jogadores.' }
};
})(typeof window !== 'undefined' ? window : globalThis);
