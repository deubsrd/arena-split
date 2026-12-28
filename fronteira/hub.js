/* Arena Split · tela de login e hub (página inicial)
   Login → hub com: jogar (criar sala, entrar com código, treino), missões, soldado, loja, ranking
   e painel de amigos (adicionar por @usuário ou link, pedidos, quem está online, entrar na sala do amigo, convidar). */
(() => {
  const $ = id => document.getElementById(id);
  const C = AS.conta;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const QP = new URLSearchParams(location.search);
  if (QP.get('amigo')) { sessionStorage.setItem('as-amigo', QP.get('amigo').replace(/^@/, '').toLowerCase()); history.replaceState(null, '', location.pathname); }
  let criando = false, P = AS.loadProfile(), aba = 'entrar', amigosCache = [], convCache = [];

  function toast(t, ms = 3200) { const el = document.createElement('div'); el.className = 'toast'; el.innerHTML = t; document.body.appendChild(el); setTimeout(() => el.remove(), ms); }
  const logado = () => !!(C && C.ok && C.user);

  /* ---------------- telas ---------------- */
  function mostrar(qual) { $('login').classList.toggle('hide', qual !== 'login'); $('hub').classList.toggle('hide', qual !== 'hub'); if (qual === 'hub') renderTudo(); vista(); }
  function decidir() {
    if (logado()) return mostrar('hub');
    if (!C || !C.ok || sessionStorage.getItem('as-guest')) return mostrar('hub');
    mostrar('login');
  }

  /* ---------------- login ---------------- */
  function setAba(a) {
    aba = a; document.querySelectorAll('#login .tabs button').forEach(b => b.classList.toggle('sel', b.dataset.t === a));
    $('fCriar').classList.toggle('hide', a !== 'criar'); $('fGo').textContent = a === 'criar' ? 'Criar conta' : 'Entrar';
    $('fSenha').autocomplete = a === 'criar' ? 'new-password' : 'current-password'; $('fErr').textContent = '';
    if (a === 'criar' && !$('fNome').value) $('fNome').value = P.nome && P.nome !== 'Soldado' ? P.nome : '';
  }
  document.querySelectorAll('#login .tabs button').forEach(b => b.onclick = () => setAba(b.dataset.t));
  let userT = 0;
  $('fUser').addEventListener('input', () => {
    const u = $('fUser').value.replace(/^@/, '').toLowerCase().replace(/[^a-z0-9_]/g, ''); $('fUser').value = u;
    clearTimeout(userT); const h = $('fUserH');
    if (u.length < 3) { h.textContent = '3 a 16 letras, números ou _. É assim que os amigos te acham.'; h.className = 'uhint'; return; }
    userT = setTimeout(async () => { const ok = await C.usuarioLivre(u); h.textContent = ok ? `✓ @${u} está livre` : `✕ @${u} já está em uso`; h.className = 'uhint ' + (ok ? 'ok' : 'err'); }, 350);
  });
  $('fGo').onclick = async () => {
    const em = $('fEmail').value.trim(), se = $('fSenha').value, er = $('fErr');
    if (!/^\S+@\S+\.\S+$/.test(em)) { er.textContent = 'Digite um e-mail válido.'; return; }
    if (se.length < 6) { er.textContent = 'A senha precisa de pelo menos 6 caracteres.'; return; }
    let u = '';
    if (aba === 'criar') {
      u = $('fUser').value.trim(); if (!/^[a-z0-9_]{3,16}$/.test(u)) { er.textContent = 'Escolha um @usuário de 3 a 16 letras, números ou _.'; return; }
      const nm = $('fNome').value.trim().slice(0, 16); if (nm) { P.nome = nm; localStorage.setItem('as-profile', JSON.stringify(P)); }
    }
    $('fGo').disabled = true; $('fGo').textContent = 'Aguarde…'; er.textContent = '';
    try {
      if (aba === 'criar') { criando = true; const m = await C.criar(em, se, P.nome, u).finally(() => { criando = false; }); if (m) { er.textContent = m; if (/^Conta criada!/.test(m)) setAba('entrar'); } else if (logado()) { if (C.usuario) $('userM').classList.remove('on'); else pedirUsuario(); renderTopo(); pendenteAmigo(); } }
      else await C.entrar(em, se);
    } catch (e) { er.textContent = e.message || String(e); }
    $('fGo').disabled = false; $('fGo').textContent = aba === 'criar' ? 'Criar conta' : 'Entrar';
  };
  $('fSenha').addEventListener('keydown', e => { if (e.key === 'Enter') $('fGo').click(); });
  $('guest').onclick = () => { sessionStorage.setItem('as-guest', '1'); mostrar('hub'); };

  /* ---------------- topo e jogar ---------------- */
  const linha = M => `<div class="mi${M.done ? ' ok' : ''}"><div><span>${esc(M.nome)}</span><b>${M.done ? 'Feita' : AS.money(M.premio)}</b></div><span class="barra${M.done ? ' ok' : ''}"><i style="width:${Math.round(M.prog / M.meta * 100)}%"></i></span></div>`;
  function renderTopo() {
    P = AS.loadProfile();
    const R = AS.rank(P.xp | 0), pc = R.ate ? Math.round(((P.xp | 0) - R.de) / (R.ate - R.de) * 100) : 100, img = `retratos/${P.char}.webp`;
    $('cash').textContent = AS.money(P.dinheiro | 0); $('rkNome').textContent = R.nome; $('rkBar').style.width = pc + '%';
    $('rkChip').title = `${P.xp | 0} XP` + (R.prox ? `, faltam ${R.ate - (P.xp | 0)} para ${R.prox}` : '');
    $('meImg').src = img; $('meNome').textContent = P.nome; $('stNome').textContent = P.nome;
    $('meUser').textContent = logado() ? (C.usuario ? '@' + C.usuario : C.user.email) : 'Convidado';
    $('stUser').textContent = logado() ? '' : 'Sem conta, o progresso fica só neste aparelho.';
    $('stRank').textContent = `${R.nome}, nível ${AS.passLevel(P)} do passe` + (P.titulo ? `. “${P.titulo}”` : '');
    $('weekList').innerHTML = AS.weekly(P).map(linha).join(''); $('missList').innerHTML = AS.missions(P).map(linha).join('');
    cenaPerfil();
  }
  document.querySelectorAll('.miss .cab button').forEach(b => b.onclick = () => { document.querySelectorAll('.miss .cab button').forEach(x => { x.classList.toggle('sel', x === b); $(x.dataset.m).classList.toggle('hide', x !== b); }); });
  function renderSoldado() {
    $('chars').innerHTML = AS.charsLivres().map(c => `<button class="ch${c.id === P.char ? ' sel' : ''}" data-c="${c.id}"><img src="retratos/${c.id}.webp" alt=""><span><b>${esc(c.nome)}</b><small>${esc(AS.opOf(c.id).papel.toLowerCase().replace(/^./, x => x.toUpperCase()))}</small></span></button>`).join('');
    AS.opCSS(); $('vest').innerHTML = AS.vestUI(P); $('opBox').innerHTML = AS.opCard(P.char);
  }
  $('chars').onclick = e => { const b = e.target.closest('.ch'); if (!b) return; P.char = b.dataset.c; AS.saveProfile(P); renderSoldado(); renderTopo(); };
  $('vest').onclick = e => { const b = e.target.closest('button'); if (!b || !AS.vestPega(P, b.dataset)) return; AS.saveProfile(P); renderSoldado(); renderTopo(); };
  function renderPasse() {
    AS.passFix(P); const lv = AS.passLevel(P), xp = P.passe.xp, into = lv >= 30 ? AS.PASS_XP : xp - lv * AS.PASS_XP;
    $('passT').textContent = 'Passe, ' + AS.seasonNome().toLowerCase(); $('passLv').textContent = 'Nível ' + lv + (lv >= 30 ? ', completo' : '');
    $('passXp').textContent = lv >= 30 ? 'Você pegou tudo desta temporada' : `${into} / ${AS.PASS_XP} XP para o nível ${lv + 1}`; $('passBar').style.width = Math.round(into / AS.PASS_XP * 100) + '%';
    let h = ''; for (let n = 1; n <= 30; n++) { const R = AS.passReward(n); h += `<div class="pl${n <= lv ? ' ok' : n === lv + 1 ? ' next' : ''}"><u>Nível ${n}</u>${R.t === 'cor' ? `<i style="background:#${R.c.toString(16).padStart(6, '0')}"></i>` : `<span>${R.ic}</span>`}<div>${esc(R.nome.replace('🌰 ', ''))}</div></div>`; }
    $('passTrack').innerHTML = h;
    const T = P.titulos || [];
    $('titulos').innerHTML = T.length ? [''].concat(T).map(t => `<button class="kit${(P.titulo || '') === t ? ' sel' : ''}" data-t="${esc(t)}">${t ? '“' + esc(t) + '”' : 'Sem título'}</button>`).join('') : '<div class="empty">Os títulos vêm nos níveis 3, 8, 14, 18, 24 e 28 do passe.</div>';
  }
  $('titulos').onclick = e => { const b = e.target.closest('[data-t]'); if (!b) return; P.titulo = b.dataset.t; AS.saveProfile(P); renderPasse(); renderTopo(); };
  function renderLoja() { AS.shopUI($('loja'), P, () => { AS.saveProfile(P); renderTopo(); }); }
  async function renderRanking() {
    const tb = $('rankB');
    if (!C || !C.ok) { tb.innerHTML = '<tr><td colspan="5" class="empty">Ranking indisponível.</td></tr>'; return; }
    try {
      const L = await C.ranking();
      tb.innerHTML = L.length ? L.map((r, i) => `<tr class="${C.usuario && r.usuario === C.usuario ? 'me' : ''}"><td class="pos">${i < 3 ? ['🥇', '🥈', '🥉'][i] : i + 1}</td><td><b>${esc(r.nome)}</b> <small style="opacity:.6">${r.usuario ? '@' + esc(r.usuario) : ''}</small><br><small style="opacity:.6">${esc(AS.rank(r.xp).nome)}</small></td><td>${r.xp}</td><td>${r.abates}</td><td>${r.vitorias}</td></tr>`).join('') : '<tr><td colspan="5" class="empty">Ainda ninguém no ranking. Jogue uma partida!</td></tr>';
    } catch (_) { tb.innerHTML = '<tr><td colspan="5" class="empty">Não consegui carregar o ranking.</td></tr>'; }
  }
  /* ---------------- abas ---------------- */
  const ABAS = [...document.querySelectorAll('.nav button')]; let atual = 'jogar';
  function abre(n) {
    atual = n; document.body.dataset.aba = n; document.body.classList.toggle('largo', ['passe', 'loja', 'ranking'].includes(n));
    ABAS.forEach(x => x.classList.toggle('sel', x.dataset.p === n)); document.querySelectorAll('.pane').forEach(p => p.classList.toggle('on', p.id === 'p-' + n));
    $('placa').classList.toggle('hide', n !== 'jogar'); $('dica1').classList.toggle('hide', n !== 'jogar'); $('dica2').textContent = n === 'arsenal' ? 'Arraste a arma para girar' : 'Arraste o soldado para girar'; $('dica2').classList.toggle('hide', document.body.classList.contains('largo'));
    if (n === 'soldado') renderSoldado(); if (n === 'arsenal') renderArsenal(); if (n === 'loja') renderLoja(); if (n === 'passe') renderPasse(); if (n === 'ranking') renderRanking(); vista(); cenaPerfil();
  }
  ABAS.forEach(b => b.onclick = () => abre(b.dataset.p));
  addEventListener('keydown', e => {
    if ($('hub').classList.contains('hide') || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || document.querySelector('.modal.on')) return; const k = e.key.toLowerCase();
    if (k === 'q' || k === 'e') { const i = ABAS.findIndex(b => b.dataset.p === atual); abre(ABAS[(i + (k === 'e' ? 1 : -1) + ABAS.length) % ABAS.length].dataset.p); som(1); }
    else if (k === 'f') { $('side').classList.toggle('open'); som(1); } else if (k === 'escape') $('side').classList.remove('open');
    else if (k === 'enter' && atual === 'jogar' && !/BUTTON|A/.test(e.target.tagName)) $('playBtn').click();
    else if ((k === 'arrowdown' || k === 'arrowup') && atual === 'jogar') { const L = AS.GRUPOS[grupo][1], i = L.indexOf(modo); escolheModo(L[(i + (k === 'arrowdown' ? 1 : -1) + L.length) % L.length]); som(0); e.preventDefault(); }
  });

  /* ---------------- cenário 3D ---------------- */
  const cena = () => window.CENA && CENA.ok ? CENA : null;
  function vista() { const c = cena(); if (!c) return; c.vista(!$('login').classList.contains('hide') ? 'entrada' : { jogar: 'jogar', soldado: 'soldado', arsenal: 'arsenal' }[atual] || 'fundo'); }
  function cenaPerfil() { const c = cena(); if (!c) return; c.operador(P.char, AS.PCOL[0], P.fn); const K = P.kits[atual === 'arsenal' ? A.kit : P.kit], w = A.slot === 'sec' ? K.sec : K.pri; c.arma({ pri: K.pri, mao: K.pri, vitrine: atual === 'arsenal' ? w : K.pri }); }
  AS.hub = { cena() { vista(); cenaPerfil(); } };

  /* ---------------- sons do menu (sintetizados, baixinhos) ---------------- */
  let AC = null, mudo = localStorage.getItem('as-mudo') === '1'; const rotSom = () => { $('somBtn').textContent = mudo ? 'Sons do menu: desligados' : 'Sons do menu: ligados'; }; rotSom();
  $('somBtn').onclick = () => { mudo = !mudo; localStorage.setItem('as-mudo', mudo ? '1' : '0'); rotSom(); };
  addEventListener('pointerdown', () => { try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume(); } catch (_) { } }, { passive: true });
  function som(t) { if (mudo || !AC || AC.state !== 'running') return; const n = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(), f = t === 2 ? [150, 46, .26, .16] : t === 1 ? [310, 170, .08, .05] : [900, 700, .03, .012]; o.type = t === 2 ? 'sine' : 'triangle'; o.frequency.setValueAtTime(f[0], n); o.frequency.exponentialRampToValueAtTime(f[1], n + f[2]); g.gain.setValueAtTime(f[3], n); g.gain.exponentialRampToValueAtTime(.0001, n + f[2]); o.connect(g); g.connect(AC.destination); o.start(n); o.stop(n + f[2] + .02); }
  let sobre = null; document.addEventListener('pointerover', e => { const b = e.target.closest('button'); if (b && b !== sobre && e.pointerType === 'mouse') som(0); sobre = b; });
  document.addEventListener('click', e => { const b = e.target.closest('button'); if (b) som(b.classList.contains('b1') ? 2 : 1); });

  /* ---------------- jogar: modo, mapa e sala ---------------- */
  const lerSet = () => { try { return JSON.parse(localStorage.getItem('fn-set')) || {}; } catch (_) { return {}; } };
  let modo = localStorage.getItem('fn-mode'), mapa = lerSet().map, grupo = 0; if (!AS.GRUPOS.some(g => g[1].includes(modo))) { modo = 'coop'; localStorage.setItem('fn-mode', modo); }; if (!AS.MAPAS_MENU.includes(mapa)) { mapa = 'selva'; const S = lerSet(); S.map = mapa; localStorage.setItem('fn-set', JSON.stringify(S)); }; grupo = Math.max(0, AS.GRUPOS.findIndex(g => g[1].includes(modo)));
  function renderJogar() {
    $('czFoto').style.backgroundImage = `url(mapas/${mapa}.webp)`; $('czModo').textContent = AS.MODON[modo]; $('czMapa').textContent = `${AS.MAPAS[mapa][0]}. ${AS.MAPAS[mapa][1]}.`; $('playBtn').textContent = modo === 'solo' ? 'Entrar na pista' : 'Criar sala';
    $('grupos').innerHTML = AS.GRUPOS.map((g, i) => `<button class="${i === grupo ? 'sel' : ''}" data-g="${i}">${g[0]}</button>`).join('');
    $('modos').innerHTML = AS.GRUPOS[grupo][1].map(m => `<button class="${m === modo ? 'sel' : ''}" data-m="${m}">${AS.MODON[m]}<small>${esc(AS.MODES[m].desc)}</small></button>`).join('');
    if (!$('mapas').children.length) $('mapas').innerHTML = AS.MAPAS_MENU.map(m => `<button data-m="${m}" style="background-image:url(mapas/${m}.webp)"><b>${AS.MAPAS[m][0]}</b></button>`).join(''); [...$('mapas').children].forEach(b => b.classList.toggle('sel', b.dataset.m === mapa));
  }
  function escolheModo(m) { modo = m; localStorage.setItem('fn-mode', m); renderJogar(); }
  function escolheMapa(m) { mapa = m; const S = lerSet(); S.map = m; localStorage.setItem('fn-set', JSON.stringify(S)); renderJogar(); }
  $('grupos').onclick = e => { const b = e.target.closest('button'); if (!b) return; grupo = +b.dataset.g; if (!AS.GRUPOS[grupo][1].includes(modo)) modo = AS.GRUPOS[grupo][1][0]; escolheModo(modo); };
  $('modos').onclick = e => { const b = e.target.closest('button'); if (b) escolheModo(b.dataset.m); };
  $('mapas').onclick = e => { const b = e.target.closest('button'); if (b) escolheMapa(b.dataset.m); };
  $('cartaz').onclick = () => { const L = AS.MAPAS_MENU; escolheMapa(L[(L.indexOf(mapa) + 1) % L.length]); const s = $('mapas').querySelector('.sel'); if (s) s.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); };
  $('mapas').addEventListener('wheel', e => { if (!e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { $('mapas').scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
  renderJogar();
  const ir = url => { const minha = /criar=1/.test(url); url = AS.outraVersao((/[?&]sala=(\w+)/.exec(url) || [])[1]) + url; AS.carga(true, minha ? { mapa, modo, p: .12 } : { mapa: 'selva', modo: '', txt: 'Procurando a sala…', p: .12 }); setTimeout(() => { location.href = url; }, 240); };
  addEventListener('pageshow', e => { if (e.persisted) AS.carga(false); });
  $('playBtn').onclick = () => ir('online.html?criar=1' + (modo === 'solo' ? '&solo=1' : ''));
  $('joinBtn').onclick = () => { const c = $('code').value.trim().toUpperCase(); if (c.length < 4) { $('joinErr').textContent = 'Digite as 5 letras do código que seu amigo mandou.'; return; } ir(`online.html?sala=${c}&entrar=1`); };
  $('code').addEventListener('input', () => { $('code').value = $('code').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); $('joinErr').textContent = ''; });
  $('code').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });

  /* ---------------- arsenal ---------------- */
  const SL = [['pri', 'Principal'], ['sec', 'Secundária'], ['exp', 'Explosivo'], ['tac', 'Tático'], ['ret', 'Retículo']], A = { kit: P.kit | 0, slot: 'pri', peca: 'sight' };
  const grava = () => { AS.saveProfile(P); cenaPerfil(); };
  function renderArsenal() {
    if (!P.kits[A.kit]) A.kit = 0; const K = P.kits[A.kit], arma = A.slot === 'pri' || A.slot === 'sec';
    $('aKits').innerHTML = P.kits.map((k, i) => `<button class="${i === A.kit ? 'sel' : ''}" data-k="${i}">${esc(k.nome)}</button>`).join(''); if (document.activeElement !== $('aNome')) $('aNome').value = K.nome;
    $('aUsar').textContent = P.kit === A.kit ? 'Em uso' : 'Usar este kit'; $('aUsar').disabled = P.kit === A.kit;
    $('aSlots').innerHTML = SL.map(([s, n]) => `<button class="${s === A.slot ? 'sel' : ''}" data-s="${s}">${n}</button>`).join('');
    const co = $('aCorpo'); $('bPecas').innerHTML = $('bEsc').innerHTML = $('bNums').innerHTML = '';
    if (arma) {
      const W = K[A.slot], ML = AS.mastery(P, W.id), M = AS.WEAP[W.id];
      co.innerHTML = '<div class="lst">' + (A.slot === 'pri' ? AS.PRI : AS.SEC).map(id => { const tem = AS.owns(P, id); return `<button class="${id === W.id ? 'sel' : ''}${tem ? '' : ' trc'}" data-w="${id}"><span>${esc(AS.WEAP[id].name)}</span><small>${tem ? '' : AS.money(AS.SHOP.weapons[id])}</small></button>`; }).join('') + '</div>';
      $('bNome').textContent = M.name; $('bInfo').textContent = `Maestria ${ML.lv}, ${ML.k} abates` + (ML.ate ? `. Próximo nível com ${ML.ate}.` : '. Nível máximo.');
      const s0 = AS.stats(W.id, {}), s1 = AS.stats(W.id, W), lim = x => Math.max(0, Math.min(1, x)) * 100;
      if (!M.melee) $('bNums').innerHTML = AS.BARS.map(([n, f]) => { const a = lim(f(s0)), b = lim(f(s1)); return `<div class="nb"><span>${n}</span><span class="barra"><i style="width:${Math.min(a, b)}%"></i><u class="${b < a ? 'dn' : ''}" style="left:${Math.min(a, b)}%;width:${Math.abs(b - a)}%"></u></span></div>`; }).join('');
      const PT = AS.WPARTS.concat('skin').filter(p => AS.partAllowed(W.id, p)); if (!PT.includes(A.peca)) A.peca = PT[0]; const val = p => W[p] || AS.PARTS[p].ops[0].id;
      $('bPecas').innerHTML = PT.map(p => { const o = AS.PARTS[p].ops.find(x => x.id === val(p)) || AS.PARTS[p].ops[0]; return `<button class="${p === A.peca ? 'sel' : ''}" data-p="${p}"><small>${esc(AS.PARTS[p].nome)}</small><b>${esc(o.nome)}</b></button>`; }).join('');
      if (A.peca) $('bEsc').innerHTML = AS.PARTS[A.peca].ops.filter(o => AS.opOk(W.id, o)).map(o => { const tr = A.peca === 'skin' ? AS.skinLock(P, W.id, o) : ''; return `<button class="${val(A.peca) === o.id ? 'sel' : ''}${tr ? ' trc' : ''}" data-v="${o.id}">${A.peca === 'skin' ? `<i class="sw" style="background:#${o.c.toString(16).padStart(6, '0')}"></i>` : ''}${esc(o.nome)}${tr ? ` <small>${esc(tr)}</small>` : ''}</button>`; }).join('');
      if (matchMedia('(max-width:860px),(max-height:480px)').matches) { co.insertAdjacentHTML('afterbegin', '<h3>Peças</h3>'); const d = document.createElement('div'); d.id = 'aPecas'; co.children[0].after(d); d.append(...[...$('bEsc').childNodes].length ? [Object.assign(document.createElement('div'), { className: 'escolhas', innerHTML: $('bEsc').innerHTML }), Object.assign(document.createElement('div'), { className: 'pecas', innerHTML: $('bPecas').innerHTML })] : []); }
    } else if (A.slot === 'ret') {
      const X = P.cross; $('bNome').textContent = ''; $('bInfo').textContent = '';
      co.innerHTML = `<div class="xprev" id="xprev">${AS.crossSVG(X)}</div><div class="seg">${AS.CROSS_STYLES.map(([id, n]) => `<button class="${X.style === id ? 'sel' : ''}" data-xs="${id}">${n}</button>`).join('')}</div>
        <label class="fld">Cor<input type="color" data-x="color" value="${X.color}" style="width:70px;height:36px;border:0;background:none"></label>` + [['size', 'Tamanho', 10, 64], ['thick', 'Espessura', 1, 6], ['gap', 'Espaço', 0, 20]].map(([k, n, a, b]) => `<label class="fld">${n}<input type="range" data-x="${k}" min="${a}" max="${b}" value="${X[k]}"></label>`).join('')
        + `<label class="fld">Contorno<input type="checkbox" data-x="outline" ${X.outline ? 'checked' : ''} style="width:24px;height:24px;accent-color:var(--giz)"></label><button class="b2" data-xz="1">Voltar ao padrão</button>`;
    } else {
      const L = A.slot === 'exp' ? AS.EXP : AS.TAC; co.innerHTML = '<div class="lst">' + Object.entries(L).map(([id, o]) => `<button class="col${K[A.slot] === id ? ' sel' : ''}" data-x2="${id}">${esc(o.nome)}<small>${esc(o.desc)}</small></button>`).join('') + '</div>'; $('bNome').textContent = AS.WEAP[K.pri.id].name; $('bInfo').textContent = 'Arma principal do kit';
    }
  }
  $('aNome').onchange = e => { P.kits[A.kit].nome = e.target.value.trim().slice(0, 14) || 'Kit ' + (A.kit + 1); grava(); renderArsenal(); };
  $('aUsar').onclick = () => { P.kit = A.kit; grava(); renderArsenal(); toast('Kit pronto para a próxima partida.'); };
  function cliqueArsenal(e) {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, K = P.kits[A.kit];
    if (d.k !== undefined) A.kit = +d.k; else if (d.s) A.slot = d.s; else if (d.p) A.peca = d.p; else if (d.x2) K[A.slot] = d.x2; else if (d.xs) P.cross.style = d.xs; else if (d.xz) P.cross = Object.assign({}, AS.CROSS_DEF);
    else if (d.w) { if (!AS.owns(P, d.w)) { toast(`${esc(AS.WEAP[d.w].name)} custa ${AS.money(AS.SHOP.weapons[d.w])}. Compre na loja.`); return; } if (K[A.slot].id !== d.w) { const W = K[A.slot] = Object.assign({}, K[A.slot], { id: d.w }); AS.WPARTS.forEach(p => { if (W[p] === undefined) return; const o = AS.PARTS[p].ops.find(x => x.id === W[p]); if (!o || !AS.partAllowed(d.w, p) || !AS.opOk(d.w, o)) delete W[p]; }); if (!AS.skinOk(P, d.w, W.skin)) W.skin = AS.PARTS.skin.ops[0].id; } }
    else if (d.v) { const W = K[A.slot]; if (A.peca === 'skin' && !AS.skinOk(P, W.id, d.v)) { const o = AS.PARTS.skin.ops.find(x => x.id === d.v); toast(o.p ? `Essa cor custa ${AS.money(o.p)} na loja.` : `Essa cor libera com ${esc(AS.skinLock(P, W.id, o))}.`); return; } W[A.peca] = d.v; }
    else return; grava(); P = AS.loadProfile(); renderArsenal(); cenaPerfil();
  }
  $('p-arsenal').addEventListener('click', cliqueArsenal); $('banca').addEventListener('click', cliqueArsenal);
  $('aCorpo').addEventListener('input', e => { const k = e.target.dataset.x; if (!k) return; P.cross[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value; $('xprev').innerHTML = AS.crossSVG(P.cross); grava(); });


  /* ---------------- conta ---------------- */
  $('meBtn').onclick = () => {
    if (!logado()) { if (C && C.ok) { sessionStorage.removeItem('as-guest'); mostrar('login'); } return; }
    $('meInfo').innerHTML = `${esc(C.user.email)}<br>${C.usuario ? '@' + esc(C.usuario) : '(sem @usuário)'} · ${esc(AS.rank(P.xp | 0).nome)} · ${P.xp | 0} XP<br>Seu progresso é salvo na nuvem.`;
    $('meM').classList.add('on');
  };
  $('meClose').onclick = () => $('meM').classList.remove('on');
  $('meOut').onclick = async () => { $('meM').classList.remove('on'); sessionStorage.removeItem('as-guest'); await C.sair(); mostrar('login'); };
  $('meUser2').onclick = () => { $('meM').classList.remove('on'); pedirUsuario(); };
  function pedirUsuario() { $('umIn').value = C.usuario || ''; $('umErr').textContent = ''; $('userM').classList.add('on'); setTimeout(() => $('umIn').focus(), 50); }
  $('umIn').addEventListener('input', () => { $('umIn').value = $('umIn').value.replace(/^@/, '').toLowerCase().replace(/[^a-z0-9_]/g, ''); });
  $('umGo').onclick = async () => {
    const u = $('umIn').value.trim();
    if (!/^[a-z0-9_]{3,16}$/.test(u)) { $('umErr').textContent = '3 a 16 letras, números ou _.'; return; }
    try { const r = await C.definirUsuario(u); if (r === 'ok') { $('userM').classList.remove('on'); toast(`Pronto! Você é <b>@${esc(u)}</b>`); renderTopo(); pendenteAmigo(); } else $('umErr').textContent = r === 'ocupado' ? 'Esse @usuário já está em uso.' : '@usuário inválido.'; }
    catch (e) { $('umErr').textContent = e.message; }
  };

  /* ---------------- amigos ---------------- */
  const MSG = { enviado: 'Pedido enviado ✓', aceito: 'Vocês agora são amigos ✓', ja_amigos: 'Vocês já são amigos.', nao_encontrado: 'Não achei esse @usuário.', voce_mesmo: 'Esse é você 🙂' };
  async function adicionar(u) {
    u = (u || '').trim().replace(/^@/, '').toLowerCase(); const m = $('addMsg');
    if (!u) return;
    if (!C.usuario) { pedirUsuario(); return; }
    try { const r = await C.pedirAmizade(u); m.textContent = MSG[r] || r; m.className = 'err' + (r === 'enviado' || r === 'aceito' ? ' ok' : ''); if (r === 'enviado' || r === 'aceito') { $('addIn').value = ''; toast(`${MSG[r]} <b>@${esc(u)}</b>`); } renderAmigos(); }
    catch (e) { m.textContent = e.message; m.className = 'err'; }
  }
  $('addBtn').onclick = () => adicionar($('addIn').value);
  $('addIn').addEventListener('keydown', e => { if (e.key === 'Enter') $('addBtn').click(); });
  $('linkBtn').onclick = async () => {
    if (!logado()) { toast('Entre na sua conta para ter um link de amigo.'); return; }
    if (!C.usuario) { pedirUsuario(); return; }
    const link = C.linkAmigo();
    try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Fronteira Norte', text: `Me adiciona no Fronteira Norte: @${C.usuario}`, url: link }); else { await navigator.clipboard.writeText(link); toast('Link copiado. Mande para o seu amigo.<br><small>' + esc(link) + '</small>', 4500); } }
    catch (_) { toast('Seu link: ' + esc(link), 6000); }
  };
  $('sideLogin').onclick = () => { $('side').classList.remove('open'); sessionStorage.removeItem('as-guest'); mostrar('login'); };
  $('friendsBtn').onclick = () => $('side').classList.toggle('open'); $('sideX').onclick = () => $('side').classList.remove('open');
  async function pendenteAmigo() {
    const u = sessionStorage.getItem('as-amigo'); if (!u || !logado() || !C.usuario) return;
    sessionStorage.removeItem('as-amigo');
    if (u === C.usuario) return;
    const r = await C.pedirAmizade(u).catch(() => null);
    if (r) toast(r === 'enviado' ? `Pedido de amizade enviado para <b>@${esc(u)}</b> ✓` : r === 'aceito' ? `Você e <b>@${esc(u)}</b> agora são amigos ✓` : MSG[r] || r, 4500);
    renderAmigos();
  }
  const ini = a => esc((a.nome || a.usuario || '?').trim()[0] || '?').toUpperCase();
  function linhaAmigo(a) {
    const st = a.sala ? 'game' : a.online ? 'on' : '';
    const sub = a.sala ? `Na sala ${esc(a.sala)}` : a.online ? 'online no hub' : 'offline';
    let acts = '';
    if (a.sala) acts += `<button class="b1 sm" data-a="entrar" data-s="${esc(a.sala)}">Entrar</button>`;
    if (a.online) acts += `<button class="b2 sm" data-a="chamar" data-id="${a.id}" title="Criar uma sala e convidar">Chamar</button>`;
    acts += `<button class="b2 sm" data-a="rem" data-id="${a.id}" data-u="${esc(a.usuario)}" title="Desfazer amizade">✕</button>`;
    return `<div class="fr"><div class="av ${st}">${ini(a)}</div><div class="nm"><b>${esc(a.nome)}</b><small>@${esc(a.usuario || '')} · ${sub} · ${esc(AS.rank(a.xp || 0).sig)}</small></div><div class="acts">${acts}</div></div>`;
  }
  async function renderAmigos() {
    const ok = logado(); $('sideGuest').classList.toggle('hide', ok); $('sideOk').classList.toggle('hide', !ok); $('linkBtn').classList.toggle('hide', !ok);
    if (!ok) { $('frBadge').classList.add('hide'); return; }
    try { amigosCache = await C.amigos(); } catch (_) { }
    try { convCache = await C.convitesNovos(); } catch (_) { }
    const A = amigosCache, am = A.filter(a => a.tipo === 'amigo'), rec = A.filter(a => a.tipo === 'recebido'), env = A.filter(a => a.tipo === 'enviado');
    $('convL').innerHTML = convCache.length ? '<h3>Convites</h3>' + convCache.map(c => `<div class="fr" style="border-color:var(--ylw)"><div class="av game">${esc((c.de_nome || '?')[0]).toUpperCase()}</div><div class="nm"><b>${esc(c.de_nome)}</b><small>@${esc(c.de_usuario)} te chamou · sala ${esc(c.sala)}</small></div><div class="acts"><button class="b1 sm" data-a="cv-ok" data-id="${c.id}" data-s="${esc(c.sala)}">Entrar</button><button class="b2 sm" data-a="cv-no" data-id="${c.id}">✕</button></div></div>`).join('') : '';
    $('pedN').innerHTML = rec.length ? `<span class="badge">${rec.length}</span>` : '';
    $('pedL').innerHTML = rec.length ? rec.map(a => `<div class="fr"><div class="av ${a.online ? 'on' : ''}">${ini(a)}</div><div class="nm"><b>${esc(a.nome)}</b><small>@${esc(a.usuario || '')} quer ser seu amigo</small></div><div class="acts"><button class="b1 sm" data-a="aceitar" data-id="${a.id}">Aceitar</button><button class="b2 sm" data-a="recusar" data-id="${a.id}">✕</button></div></div>`).join('') : '<div class="empty">Nenhum pedido.</div>';
    const on = am.filter(a => a.online), off = am.filter(a => !a.online);
    $('onL').innerHTML = on.length ? on.map(linhaAmigo).join('') : `<div class="empty">${am.length ? 'Nenhum amigo online agora.' : 'Adicione amigos pelo @usuário ou mande o seu link.'}</div>`;
    $('offL').innerHTML = off.length ? off.map(linhaAmigo).join('') : '<div class="empty">Ninguém.</div>';
    $('envL').innerHTML = env.length ? '<h3>Enviados</h3>' + env.map(a => `<div class="fr"><div class="av">${ini(a)}</div><div class="nm"><b>${esc(a.nome)}</b><small>@${esc(a.usuario || '')} · aguardando</small></div><div class="acts"><button class="b2 sm" data-a="cancelar" data-id="${a.id}">Cancelar</button></div></div>`).join('') : '';
    const n = rec.length + convCache.length; $('frBadge').textContent = n; $('frBadge').classList.toggle('hide', !n);
  }
  let remArm = null;
  $('side').addEventListener('click', async e => {
    const b = e.target.closest('button[data-a]'); if (!b) return;
    const a = b.dataset.a, id = b.dataset.id;
    try {
      if (a === 'entrar') ir(`online.html?sala=${b.dataset.s}&entrar=1`);
      else if (a === 'chamar') ir(`online.html?criar=1&convidar=${id}`);
      else if (a === 'aceitar') { await C.responderAmizade(id, true); toast('Amizade aceita ✓'); }
      else if (a === 'recusar') await C.responderAmizade(id, false);
      else if (a === 'cancelar') await C.removerAmigo(id);
      else if (a === 'rem') { if (remArm !== id) { remArm = id; b.textContent = 'Remover?'; setTimeout(() => { if (remArm === id) { remArm = null; renderAmigos(); } }, 3000); return; } remArm = null; await C.removerAmigo(id); toast(`@${esc(b.dataset.u)} removido dos amigos.`); }
      else if (a === 'cv-ok') { await C.responderConvite(+id, true).catch(() => { }); ir(`online.html?sala=${b.dataset.s}&entrar=1`); return; }
      else if (a === 'cv-no') await C.responderConvite(+id, false);
    } catch (err) { toast(esc(err.message || err)); }
    renderAmigos();
  });

  function bonusDiario() { const b = AS.daily(P); if (!b) return; AS.saveProfile(P); toast(`Bônus de entrada: <b>${AS.money(b.v)}</b> · ${b.seq} dia${b.seq > 1 ? 's' : ''} seguido${b.seq > 1 ? 's' : ''}` + (b.seq < 7 ? ' · volte amanhã para ganhar mais' : ' · bônus máximo!'), 5000); }
  function renderTudo() { P = AS.loadProfile(); bonusDiario(); renderTopo(); renderAmigos(); }

  /* ---------------- ligação com a conta ---------------- */
  if (C) {
    C.aoCarregar = () => { P = AS.loadProfile(); if (!$('hub').classList.contains('hide')) renderTudo(); if (criando) return; if (logado() && !C.usuario) pedirUsuario(); else pendenteAmigo(); };
    C.aoAtualizar = () => { if (!$('hub').classList.contains('hide')) renderAmigos(); };
    C.aoConvite = c => { renderAmigos(); toast(`<b>${esc(c.de_nome)}</b> te chamou para a sala <b>${esc(c.sala)}</b>. Veja em Amigos`, 5000); $('side').classList.add('open'); return false; };
    let antes = null;
    C.on(c => { const agora = c.estado + (c.pronto ? '1' : '0'); if (agora === antes) return; antes = agora; if (c.ok && !c.pronto) return; decidir(); });
    setTimeout(() => { if ($('login').classList.contains('hide') && $('hub').classList.contains('hide')) decidir(); }, 2500);
  } else mostrar('hub');
  if (sessionStorage.getItem('as-amigo') && !logado()) setTimeout(() => { if (!logado()) toast('Entre ou crie sua conta para adicionar o amigo do link.', 5000); }, 1500);
})();
