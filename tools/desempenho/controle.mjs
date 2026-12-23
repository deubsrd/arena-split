/* Prova do controlador de qualidade com tempo de quadro simulado (sem navegador). uso: node controle.mjs [--csv arquivo]
   A "máquina" tem um custo por quadro que depende do degrau; a tela só mostra múltiplos do seu período (sincronia vertical). */
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { fileURLToPath } from 'url';
const J = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'), W = {}; W.window = W; vm.runInNewContext(fs.readFileSync(path.join(J, 'gfx-perf.js'), 'utf8'), W); const { Controle, ESCADAS } = W.PERF;
let sd = 7; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647, CSV = [];
/* custo(t, g) em ms de trabalho; hz = tela. Devolve a história de degraus */
function roda(nome, custo, { hz = 60, seg = 120, n = 8, lim = 19.5 } = {}) {
  const C = new Controle({ n, lim }), P = 1000 / hz, H = [[0, 0, 'início']]; let t = 0; const vis = [];
  while (t < seg * 1000) { const c = custo(t / 1000, C.g) * (1 + (rnd() - .5) * .08) + (rnd() < .004 ? 60 : 0), ms = Math.max(1, Math.ceil(c / P - .02)) * P + (rnd() - .5) * .6; t += ms; vis.push([t / 1000, ms]); const a = C.quadro(ms); if (a && a.motivo !== 'fundo') H.push([+(t / 1000).toFixed(1), a.g, a.motivo]); if (!(vis.length % 30)) CSV.push([nome, (t / 1000).toFixed(1), C.g, ms.toFixed(1)].join()); }
  const fim = vis.filter(v => v[0] > seg - 20).map(v => v[1]), med = fim.reduce((a, b) => a + b, 0) / fim.length; return { nome, H, g: C.g, med, esp: C.esp };
}
const escala = (b, k = .82) => (t, g) => b * Math.pow(k, g); const R = []; let ok = true;
const prova = (r, cond, txt) => { if (!cond) ok = false; console.log(`${cond ? 'ok   ' : 'FALHA'} ${r.nome}: ${txt}\n        ${r.H.map(h => `${h[0]}s ${h[2]}→${h[1]}`).join(' · ')} · quadro médio no fim ${r.med.toFixed(1)} ms`); };
let r = roda('aparelho folgado', escala(8)); prova(r, r.H.length === 1, 'não mexe em nada');
r = roda('aparelho fraco', escala(34)); prova(r, r.g >= 3 && r.med < 21, 'desce até caber em 60 quadros/s');
r = roda('carga que passa', (t, g) => (t > 20 && t < 50 ? 30 : 9) * Math.pow(.82, g), { seg: 200 }); prova(r, r.H.some(h => h[2] === 'desce') && r.g === 0, 'desce na carga e volta ao degrau cheio depois');
r = roda('no limite', escala(18.5, .85), { seg: 600 }); { const m = r.H.filter(h => h[0] > 120).length; prova(r, m <= 6, `fica na divisa: ${r.H.length - 1} trocas em 10 min, ${m} depois dos 2 primeiros minutos (espera por degrau: ${r.esp.map(x => x || 8)} s)`); }
r = roda('tela presa em 30 quadros/s', escala(12), { hz: 30, seg: 120 }); prova(r, r.g === 0, 'percebe que baixar não adianta e devolve a qualidade');
for (const [b, k] of [[31, .9], [28, .91], [24, .93]]) { r = roda(`melhora escondida pela sincronia (${b} ms)`, escala(b, k), { seg: 240 }); prova(r, r.med < 21 && r.g > 0, 'não confunde com teto e termina em 60 quadros/s'); }
r = roda('nem no último degrau cabe em 60', escala(30, .93), { seg: 60 }); prova(r, r.g === 0, '30 quadros/s de qualquer jeito: fica com a imagem melhor');
r = roda('muito lento', escala(90, .8), { seg: 60 }); prova(r, r.g === 7 && r.H.length <= 7, 'desce de dois em dois');
r = roda('engasgos isolados', (t, g) => rnd() < .03 ? 120 : 10); prova(r, r.H.length === 1, 'engasgo solto não derruba a qualidade');
r = roda('tela de 120 Hz', escala(7), { hz: 120 }); prova(r, r.H.length === 1, 'folgado em 120 Hz não mexe');
const i = process.argv.indexOf('--csv'); if (i > 0) fs.writeFileSync(process.argv[i + 1], 'caso,s,degrau,ms\n' + CSV.join('\n')); process.exit(ok ? 0 : 1);
