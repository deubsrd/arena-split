/* Arena Split · tela de login e hub (página inicial)
   Login → hub com: jogar (criar sala, entrar com código, TV, treino), missões, soldado, loja, ranking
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
  function mostrar(qual) { $('login').classList.toggle('hide', qual !== 'login'); $('hub').classList.toggle('hide', qual !== 'hub'); if (qual === 'hub') renderTudo(); }
  function decidir() {
    if (logado()) return mostrar('hub');
    if (!C || !C.ok || sessionStorage.getItem('as-guest')) return mostrar('hub');
    mostrar('login');
  }

  /* ---------------- login ---------------- */
  function setAba(a) {
    aba = a; document.querySelectorAll('#login .tabs button').forEach(b => b.classList.toggle('sel', b.dataset.t === a));
    $('fCriar').classList.toggle('hide', a !== 'criar'); $('lgT').textContent = a === 'criar' ? 'CRIAR CONTA' : 'ENTRAR'; $('fGo').textContent = a === 'criar' ? 'CRIAR CONTA' : 'ENTRAR';
    $('fSenha').autocomplete = a === 'criar' ? 'new-password' : 'current-password'; $('fErr').textContent = '';
    if (a === 'criar' && !$('fNome').value) $('fNome').value = P.nome && P.nome !== 'Soldado' ? P.nome : '';
  }
  document.querySelectorAll('#login .tabs button').forEach(b => b.onclick = () => setAba(b.dataset.t));
  let userT = 0;
  $('fUser').addEventListener('input', () => {
    const u = $('fUser').value.replace(/^@/, '').toLowerCase().replace(/[^a-z0-9_]/g, ''); $('fUser').value = u;
    clearTimeout(userT); const h = $('fUserH');
    if (u.length < 3) { h.textContent = '3 a 16 letras, números ou _ · é assim que os amigos te acham'; h.className = 'uhint'; return; }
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
    $('fGo').disabled = true; $('fGo').textContent = 'AGUARDE…'; er.textContent = '';
    try {
      if (aba === 'criar') { criando = true; const m = await C.criar(em, se, P.nome, u).finally(() => { criando = false; }); if (m) { er.textContent = m; if (/^Conta criada!/.test(m)) setAba('entrar'); } else if (logado()) { if (C.usuario) $('userM').classList.remove('on'); else pedirUsuario(); renderTopo(); pendenteAmigo(); } }
      else await C.entrar(em, se);
    } catch (e) { er.textContent = e.message || String(e); }
    $('fGo').disabled = false; $('fGo').textContent = aba === 'criar' ? 'CRIAR CONTA' : 'ENTRAR';
  };
  $('fSenha').addEventListener('keydown', e => { if (e.key === 'Enter') $('fGo').click(); });
  $('guest').onclick = () => { sessionStorage.setItem('as-guest', '1'); mostrar('hub'); };

  /* ---------------- topo e jogar ---------------- */
  function renderTopo() {
    P = AS.loadProfile();
    const R = AS.rank(P.xp | 0), pc = R.ate ? Math.round(((P.xp | 0) - R.de) / (R.ate - R.de) * 100) : 100, img = `assets/chars/${P.char}.webp`;
    $('cash').textContent = AS.money(P.dinheiro | 0); $('rkNome').textContent = R.nome; $('rkBar').style.width = pc + '%';
    $('rkChip').title = `${P.xp | 0} XP` + (R.prox ? ` · faltam ${R.ate - (P.xp | 0)} para ${R.prox}` : '');
    $('meImg').src = img; $('stImg').src = img; $('meNome').textContent = P.nome; $('stNome').textContent = P.nome.toUpperCase();
    $('meUser').textContent = logado() ? (C.usuario ? '@' + C.usuario : C.user.email) : 'convidado · entrar';
    $('stUser').textContent = logado() ? (C.usuario ? '@' + C.usuario : '') : 'Jogando como convidado: o progresso fica só neste aparelho';
    $('stRank').textContent = `🎖️ ${R.nome} · ${P.xp | 0} XP` + (P.titulo ? ` · “${P.titulo}”` : '') + ` · 🎟️ ${AS.passLevel(P)}`;
    const linha = M => `<div class="mi"><span>${M.done ? '✅' : '📅'}</span><div style="flex:1"><div>${esc(M.nome)} <small style="opacity:.6">${M.prog}/${M.meta}</small></div><div class="bar"><i style="width:${Math.round(M.prog / M.meta * 100)}%"></i></div></div><span class="pr">${AS.money(M.premio)}</span></div>`;
    $('weekList').innerHTML = AS.weekly(P).map(linha).join('');
    $('missList').innerHTML = AS.missions(P).map(M => `<div class="mi"><span>${M.done ? '✅' : '🎯'}</span><div style="flex:1"><div>${esc(M.nome)} <small style="opacity:.6">${M.prog}/${M.meta}</small></div><div class="bar"><i style="width:${Math.round(M.prog / M.meta * 100)}%"></i></div></div><span class="pr">${AS.money(M.premio)}</span></div>`).join('');
  }
  function renderSoldado() {
    $('chars').innerHTML = AS.charsLivres().map(c => `<button class="ch${c.id === P.char ? ' sel' : ''}" data-c="${c.id}"><img src="assets/chars/${c.id}.webp" alt=""><b>${esc(c.nome)}</b><small style="color:${AS.opOf(c.id).cor};font:700 11px Inter;letter-spacing:1.5px">${AS.opOf(c.id).papel}</small></button>`).join('');
    AS.opCSS(); let oc = $('opBox'); if (!oc) { oc = document.createElement('div'); oc.id = 'opBox'; $('chars').after(oc); } oc.innerHTML = AS.opCard(P.char);
    $('kits').innerHTML = P.kits.map((k, i) => `<button class="kit${i === P.kit ? ' sel' : ''}" data-k="${i}" style="text-align:left;color:#fff"><b>${esc(k.nome)}</b><small>${esc(AS.WEAP[k.pri.id].name)} · ${esc(AS.WEAP[k.sec.id].name)}<br>${esc((AS.EXP[k.exp] || {}).nome || '')} · ${esc((AS.TAC[k.tac] || {}).nome || '')}</small></button>`).join('');
  }
  $('chars').onclick = e => { const b = e.target.closest('.ch'); if (!b) return; P.char = b.dataset.c; AS.saveProfile(P); renderSoldado(); renderTopo(); };
  $('kits').onclick = e => { const b = e.target.closest('.kit'); if (!b) return; P.kit = +b.dataset.k; AS.saveProfile(P); renderSoldado(); };
  function renderPasse() {
    AS.passFix(P); const lv = AS.passLevel(P), xp = P.passe.xp, into = lv >= 30 ? AS.PASS_XP : xp - lv * AS.PASS_XP;
    $('passT').textContent = '🎟️ PASSE · ' + AS.seasonNome(); $('passLv').textContent = 'NÍVEL ' + lv + (lv >= 30 ? ' · COMPLETO' : '');
    $('passXp').textContent = lv >= 30 ? 'Você pegou tudo desta temporada' : `${into} / ${AS.PASS_XP} XP para o nível ${lv + 1}`; $('passBar').style.width = Math.round(into / AS.PASS_XP * 100) + '%';
    let h = ''; for (let n = 1; n <= 30; n++) { const R = AS.passReward(n); h += `<div class="pl${n <= lv ? ' ok' : n === lv + 1 ? ' next' : ''}"><u>NÍVEL ${n}</u>${R.t === 'cor' ? `<i style="background:#${R.c.toString(16).padStart(6, '0')}"></i>` : `<span>${R.ic}</span>`}<div>${esc(R.nome)}</div></div>`; }
    $('passTrack').innerHTML = h;
    const T = P.titulos || [];
    $('titulos').innerHTML = T.length ? [''].concat(T).map(t => `<button class="kit${(P.titulo || '') === t ? ' sel' : ''}" data-t="${esc(t)}" style="text-align:left;color:#fff"><b>${t ? '“' + esc(t) + '”' : 'Sem título'}</b></button>`).join('') : '<div class="empty">Os títulos vêm nos níveis 3, 8, 14, 18, 24 e 28 do passe.</div>';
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
  document.querySelectorAll('.nav button').forEach(b => b.onclick = () => {
    document.querySelectorAll('.nav button').forEach(x => x.classList.toggle('sel', x === b));
    document.querySelectorAll('.pane').forEach(p => p.classList.toggle('on', p.id === 'p-' + b.dataset.p));
    if (b.dataset.p === 'soldado') renderSoldado(); if (b.dataset.p === 'loja') renderLoja(); if (b.dataset.p === 'passe') renderPasse(); if (b.dataset.p === 'ranking') renderRanking();
  });
  const ir = url => { location.href = url; };
  $('playBtn').onclick = () => ir('online.html?criar=1');
  $('joinBtn').onclick = () => { const c = $('code').value.trim().toUpperCase(); if (c.length < 4) { $('joinErr').textContent = 'Digite o código da sala (5 letras).'; return; } ir(`online.html?sala=${c}&entrar=1`); };
  $('code').addEventListener('input', () => { $('code').value = $('code').value.toUpperCase().replace(/[^A-Z0-9]/g, ''); $('joinErr').textContent = ''; });
  $('code').addEventListener('keydown', e => { if (e.key === 'Enter') $('joinBtn').click(); });
  $('tvBtn').onclick = () => ir('tv.html');
  $('soloBtn').onclick = () => ir('online.html?criar=1&solo=1');
  $('editKits').onclick = () => ir('online.html?soldado=1');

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
    try { if (navigator.share && matchMedia('(pointer: coarse)').matches) await navigator.share({ title: 'Arena Split', text: `Me adiciona no Arena Split: @${C.usuario}`, url: link }); else { await navigator.clipboard.writeText(link); toast('🔗 Link copiado! Mande para o seu amigo.<br><small>' + esc(link) + '</small>', 4500); } }
    catch (_) { toast('Seu link: ' + esc(link), 6000); }
  };
  $('sideLogin').onclick = () => { sessionStorage.removeItem('as-guest'); mostrar('login'); };
  $('friendsBtn').onclick = () => $('side').classList.toggle('open');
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
    const sub = a.sala ? `🎮 na sala ${esc(a.sala)}` : a.online ? 'online no hub' : 'offline';
    let acts = '';
    if (a.sala) acts += `<button class="btn y sm" data-a="entrar" data-s="${esc(a.sala)}">ENTRAR</button>`;
    if (a.online) acts += `<button class="btn b sm" data-a="chamar" data-id="${a.id}" title="Criar uma sala e convidar">CHAMAR</button>`;
    acts += `<button class="btn sm" data-a="rem" data-id="${a.id}" data-u="${esc(a.usuario)}" title="Desfazer amizade">✕</button>`;
    return `<div class="fr"><div class="av ${st}">${ini(a)}</div><div class="nm"><b>${esc(a.nome)}</b><small>@${esc(a.usuario || '')} · ${sub} · ${esc(AS.rank(a.xp || 0).sig)}</small></div><div class="acts">${acts}</div></div>`;
  }
  async function renderAmigos() {
    const ok = logado(); $('sideGuest').classList.toggle('hide', ok); $('sideOk').classList.toggle('hide', !ok); $('linkBtn').classList.toggle('hide', !ok);
    if (!ok) { $('frBadge').classList.add('hide'); return; }
    try { amigosCache = await C.amigos(); } catch (_) { }
    try { convCache = await C.convitesNovos(); } catch (_) { }
    const A = amigosCache, am = A.filter(a => a.tipo === 'amigo'), rec = A.filter(a => a.tipo === 'recebido'), env = A.filter(a => a.tipo === 'enviado');
    $('convL').innerHTML = convCache.length ? '<h3>🎮 CONVITES DE JOGO</h3>' + convCache.map(c => `<div class="fr" style="border-color:var(--ylw)"><div class="av game">${esc((c.de_nome || '?')[0]).toUpperCase()}</div><div class="nm"><b>${esc(c.de_nome)}</b><small>@${esc(c.de_usuario)} te chamou · sala ${esc(c.sala)}</small></div><div class="acts"><button class="btn y sm" data-a="cv-ok" data-id="${c.id}" data-s="${esc(c.sala)}">ENTRAR</button><button class="btn sm" data-a="cv-no" data-id="${c.id}">✕</button></div></div>`).join('') : '';
    $('pedN').innerHTML = rec.length ? `<span class="badge">${rec.length}</span>` : '';
    $('pedL').innerHTML = rec.length ? rec.map(a => `<div class="fr"><div class="av ${a.online ? 'on' : ''}">${ini(a)}</div><div class="nm"><b>${esc(a.nome)}</b><small>@${esc(a.usuario || '')} quer ser seu amigo</small></div><div class="acts"><button class="btn y sm" data-a="aceitar" data-id="${a.id}">ACEITAR</button><button class="btn sm" data-a="recusar" data-id="${a.id}">✕</button></div></div>`).join('') : '<div class="empty">Nenhum pedido.</div>';
    const on = am.filter(a => a.online), off = am.filter(a => !a.online);
    $('onL').innerHTML = on.length ? on.map(linhaAmigo).join('') : `<div class="empty">${am.length ? 'Nenhum amigo online agora.' : 'Adicione amigos pelo @usuário ou mande o seu link 🔗.'}</div>`;
    $('offL').innerHTML = off.length ? off.map(linhaAmigo).join('') : '<div class="empty">—</div>';
    $('envL').innerHTML = env.length ? '<h3>ENVIADOS</h3>' + env.map(a => `<div class="fr"><div class="av">${ini(a)}</div><div class="nm"><b>${esc(a.nome)}</b><small>@${esc(a.usuario || '')} · aguardando</small></div><div class="acts"><button class="btn sm" data-a="cancelar" data-id="${a.id}">CANCELAR</button></div></div>`).join('') : '';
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
      else if (a === 'rem') { if (remArm !== id) { remArm = id; b.textContent = 'TEM CERTEZA?'; setTimeout(() => { if (remArm === id) { remArm = null; renderAmigos(); } }, 3000); return; } remArm = null; await C.removerAmigo(id); toast(`@${esc(b.dataset.u)} removido dos amigos.`); }
      else if (a === 'cv-ok') { await C.responderConvite(+id, true).catch(() => { }); ir(`online.html?sala=${b.dataset.s}&entrar=1`); return; }
      else if (a === 'cv-no') await C.responderConvite(+id, false);
    } catch (err) { toast(esc(err.message || err)); }
    renderAmigos();
  });

  function bonusDiario() { const b = AS.daily(P); if (!b) return; AS.saveProfile(P); toast(`🎁 Bônus de entrada: <b>${AS.money(b.v)}</b> · ${b.seq} dia${b.seq > 1 ? 's' : ''} seguido${b.seq > 1 ? 's' : ''}` + (b.seq < 7 ? ' · volte amanhã para ganhar mais' : ' · bônus máximo!'), 5000); }
  function renderTudo() { P = AS.loadProfile(); bonusDiario(); renderTopo(); renderAmigos(); }

  /* ---------------- ligação com a conta ---------------- */
  if (C) {
    C.aoCarregar = () => { P = AS.loadProfile(); if (!$('hub').classList.contains('hide')) renderTudo(); if (criando) return; if (logado() && !C.usuario) pedirUsuario(); else pendenteAmigo(); };
    C.aoAtualizar = () => { if (!$('hub').classList.contains('hide')) renderAmigos(); };
    C.aoConvite = c => { renderAmigos(); toast(`🎮 <b>${esc(c.de_nome)}</b> te chamou para a sala <b>${esc(c.sala)}</b> — veja em AMIGOS`, 5000); if (matchMedia('(max-width:980px)').matches) $('side').classList.add('open'); return false; };
    let antes = null;
    C.on(c => { const agora = c.estado + (c.pronto ? '1' : '0'); if (agora === antes) return; antes = agora; if (c.ok && !c.pronto) return; decidir(); });
    setTimeout(() => { if ($('login').classList.contains('hide') && $('hub').classList.contains('hide')) decidir(); }, 2500);
  } else mostrar('hub');
  if (sessionStorage.getItem('as-amigo') && !logado()) setTimeout(() => { if (!logado()) toast('Entre ou crie sua conta para adicionar o amigo do link 🔗', 5000); }, 1500);
})();
