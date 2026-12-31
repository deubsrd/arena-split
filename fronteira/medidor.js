/* Fronteira Norte — medidor de desempenho. Só é carregado com ?perf=1 no endereço (vale para a aba até ?perf=0).
   Mostra tempo de quadro, processador e, onde o navegador permite, tempo da placa por etapa. O teste dos 3 pontos trava a qualidade,
   para o relógio e leva a câmera a lugares fixos da selva; só funciona com você sozinho na sala, porque move o jogador.
   game.js chama inicio/fase/fim a cada quadro e entrega em liga() o que este arquivo precisa ler. */
(function (G) {
'use strict';
const VERSAO = 'graficos-1', JAN = 5000, PONTOS = [['clareira, contra o sol', [-22, 0, -2, -2.03, .3]], ['igarapé', [-12, 0, 8, 0, -.08]], ['mata', [-20, 0, 8, 1.11, .1]]];
let J = null, gl = null, ext = null, aberta = null, faseAtual = '', quadro = 0, tIni = 0, tAnt = 0, info = null;
const livres = [], espera = [], Q = [], GPU = [];      // Q: quadros [t, ms, cpu] · GPU: quadros [t, { fase: ms }]
const porQuadro = new Map();
const pct = (L, p) => { if (!L.length) return 0; const s = L.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
const n1 = v => v.toFixed(1).replace('.', ',');

/* ---------- tempo da placa: consultas em sequência, nunca uma dentro da outra ---------- */
function fecha() { if (aberta) { gl.endQuery(ext.TIME_ELAPSED_EXT); espera.push(aberta); aberta = null; } }
function abre(f) { if (!ext || espera.length > 90) return; const q = livres.pop() || gl.createQuery(); gl.beginQuery(ext.TIME_ELAPSED_EXT, q); aberta = { q, f, n: quadro }; }
function colhe() {
  if (!ext) return; const torto = gl.getParameter(ext.GPU_DISJOINT_EXT);
  while (espera.length && gl.getQueryParameter(espera[0].q, gl.QUERY_RESULT_AVAILABLE)) {
    const e = espera.shift(), ms = gl.getQueryParameter(e.q, gl.QUERY_RESULT) / 1e6; livres.push(e.q); if (torto) { porQuadro.delete(e.n); continue; }
    const o = porQuadro.get(e.n) || porQuadro.set(e.n, {}).get(e.n); o[e.f] = (o[e.f] || 0) + ms;
  }
  const lim = espera.length ? espera[0].n : quadro; for (const [n, o] of porQuadro) if (n < lim) { GPU.push([performance.now(), o]); porQuadro.delete(n); }
}
const M = G.MEDIDOR = {
  liga(api) {
    J = api; const R = J.renderer; gl = R.getContext(); ext = R.capabilities.isWebGL2 ? gl.getExtension('EXT_disjoint_timer_query_webgl2') : null; R.info.autoReset = false;
    const S = R.shadowMap, r0 = S.render; S.render = function () { if (!S.enabled || !(S.autoUpdate || S.needsUpdate) || !arguments[0].length) return r0.apply(S, arguments); const f = faseAtual; M.fase('sombra'); r0.apply(S, arguments); M.fase(f); };
    painel();
  },
  inicio(now) { if (!J) return; colhe(); quadro++; tIni = performance.now(); if (tAnt) Q.push([now, now - tAnt, 0]); tAnt = now; while (Q.length && now - Q[0][0] > JAN) Q.shift(); while (GPU.length && performance.now() - GPU[0][0] > JAN) GPU.shift(); J.renderer.info.reset(); if (TESTE) passo(now); },
  fase(f) { if (!J) return; faseAtual = f; if (!ext) return; fecha(); if (f) abre(f); },
  fim() { if (!J) return; M.fase(''); if (Q.length) Q[Q.length - 1][2] = performance.now() - tIni; const r = J.renderer.info.render; info = { cham: r.calls, tri: r.triangles }; }
};

/* ---------- leitura ---------- */
function resumo() {
  const ms = Q.map(q => q[1]), o = { med: pct(ms, .5), p95: pct(ms, .95), cpu: pct(Q.map(q => q[2]), .5), cham: info ? info.cham : 0, tri: info ? info.tri : 0, gpu: null };
  if (ext && GPU.length > 2) { const f = {}; GPU.forEach(g => { for (const k in g[1]) f[k] = 1; }); o.gpu = {}; for (const k in f) o.gpu[k] = pct(GPU.map(g => g[1][k] || 0), .5); o.total = pct(GPU.map(g => { let s = 0; for (const k in g[1]) s += g[1][k]; return s; }), .5); }
  return o;
}
const linhaGpu = o => o.gpu ? `placa ${n1(o.total)} ms (${['sombra', 'reflexo', 'cena', 'efeitos'].filter(k => o.gpu[k] !== undefined).map(k => k + ' ' + n1(o.gpu[k])).join(' · ')})` : ext ? 'placa: poucos quadros para medir' : 'placa: indisponível neste navegador';
const linhas = o => [`quadro ${n1(o.med)} ms (${Math.round(1000 / Math.max(.1, o.med))} fps) · piores 5%: ${n1(o.p95)} ms`, `processador ${n1(o.cpu)} ms`, linhaGpu(o), `${o.cham} desenhos · ${Math.round(o.tri / 1000)} mil triângulos`];
function aparelho() {
  let g = ''; try { const e = gl.getExtension('WEBGL_debug_renderer_info'); g = gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER); } catch (_) { }
  return `${VERSAO} · tela ${innerWidth}x${innerHeight} @${(devicePixelRatio || 1).toFixed(2)} · ${g}\n${navigator.userAgent}`;
}

/* ---------- teste dos 3 pontos ---------- */
let TESTE = null, texto = '', aviso = '';
function comeca() {
  if (TESTE) return; const e = J.podeTestar(); if (e) { aviso = e; return pinta(); }
  aviso = ''; texto = ''; const P = J.estado().mapa === 'selva' ? PONTOS : [['onde você está', null]];
  TESTE = { P, i: 0, t0: 0, R: [], volta: J.prepara() }; J.trava(true); travado = true;
}
function passo(now) {
  const T = TESTE, e = J.podeTestar(true); if (e) { acaba(e); return; }
  if (!T.t0) { T.t0 = now; } J.segura(T.volta, T.P[T.i][1]); const s = (now - T.t0) / 1000; aviso = `Medindo ${T.i + 1} de ${T.P.length}: ${T.P[T.i][0]} (${Math.max(0, Math.ceil(8 - s))} s)`;
  if (s < 8) return; T.R.push([T.P[T.i][0], resumo()]); T.i++; T.t0 = 0; if (T.i >= T.P.length) acaba('');
}
function acaba(erro) {
  const T = TESTE; TESTE = null; J.devolve(T.volta); J.trava(false); travado = false; if (erro) { aviso = 'Teste interrompido: ' + erro; return pinta(); }
  const s = J.estado(); texto = `FRONTEIRA NORTE · mapa ${s.mapa} · gráfico ${s.nivel} · ${s.w}x${s.h}\n` + T.R.map(([n, o]) => `\n[${n}]\n` + linhas(o).join('\n')).join('\n') + '\n\n' + aparelho(); aviso = 'Teste pronto. Copie e mande o resultado.'; pinta();
}

/* ---------- painel ---------- */
let D = null, corpo = null, area = null, travado = false, fechado = false;
function botao(t, f) { const b = document.createElement('button'); b.textContent = t; b.style.cssText = 'font:600 12px sans-serif;padding:8px 10px;margin:6px 6px 0 0;border:0;border-radius:6px;background:#2f6b45;color:#fff;touch-action:manipulation'; b.onclick = e => { e.stopPropagation(); f(b); }; D.appendChild(b); return b; }
function painel() {
  D = document.createElement('div'); D.id = 'medidor'; D.style.cssText = 'position:fixed;left:50%;top:44px;transform:translateX(-50%);z-index:9999;max-width:min(94vw,520px);padding:8px 10px;border-radius:8px;background:rgba(8,16,11,.86);color:#dff3e4;font:12px/1.45 ui-monospace,monospace;pointer-events:auto;user-select:text';
  ['touchstart', 'touchmove', 'touchend', 'mousedown', 'mouseup', 'pointerdown'].forEach(k => D.addEventListener(k, e => e.stopPropagation(), { passive: true }));
  corpo = document.createElement('div'); corpo.style.whiteSpace = 'pre-wrap'; D.appendChild(corpo); area = document.createElement('textarea'); area.readOnly = true; area.style.cssText = 'display:none;width:100%;height:110px;margin-top:6px;font:11px monospace;box-sizing:border-box'; D.appendChild(area);
  const T = J.toque; botao(T ? 'Testar 3 pontos' : 'Testar 3 pontos (F8)', comeca);
  botao(T ? 'Copiar' : 'Copiar (F9)', copia); botao('Esconder', b => { fechado = !fechado; corpo.style.display = fechado ? 'none' : ''; area.style.display = fechado || !texto ? 'none' : ''; b.textContent = fechado ? 'Mostrar' : 'Esconder'; });
  document.body.appendChild(D); addEventListener('keydown', e => { if (e.code === 'F8') { e.preventDefault(); comeca(); } else if (e.code === 'F9') { e.preventDefault(); copia(); } }, true);
  setInterval(pinta, 1000); pinta();
}
function pinta() {
  const s = J.estado(), o = resumo(); corpo.textContent = [`MEDIDOR ${VERSAO} · gráfico ${s.nivel} · degrau ${s.degrau}${travado ? ' (travado)' : ''} · ${s.w}x${s.h}`].concat(Q.length > 5 ? linhas(o) : ['esperando quadros…'], aviso ? [aviso] : []).join('\n');
  area.value = texto; area.style.display = texto && !fechado ? '' : 'none';
}
function copia() {
  const s = J.estado(), t = texto || `FRONTEIRA NORTE · mapa ${s.mapa} · gráfico ${s.nivel} · degrau ${s.degrau} · ${s.w}x${s.h}\n` + linhas(resumo()).join('\n') + '\n\n' + aparelho(), ok = () => { aviso = 'Copiado.'; pinta(); };
  const mao = () => { texto = t; pinta(); area.focus(); area.select(); try { document.execCommand('copy') ? ok() : 0; } catch (_) { aviso = 'Selecione o texto e copie.'; } };
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(ok, mao); else mao();
}
})(window);
