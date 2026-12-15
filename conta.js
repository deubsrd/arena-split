/* Arena Split · conta do jogador (login com e-mail e senha no Supabase)
   Sem conta: joga como convidado e o progresso fica só neste aparelho.
   Com conta: o perfil (dinheiro, compras, kits, XP, missões, estatísticas) fica salvo na nuvem
   e aparece em qualquer aparelho em que você entrar. */
(() => {
  const CFG = window.AS_SUPA || {};
  const ok = !!(CFG.url && CFG.key && window.supabase);
  const sb = ok ? window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'as-auth' } }) : null;
  const C = AS.conta = { ok, user: null, estado: ok ? 'saiu' : 'off', msg: '' };
  const listeners = [];
  C.on = f => { listeners.push(f); f(C); };
  const emit = () => listeners.forEach(f => { try { f(C); } catch (_) { } });
  let syncT = 0, pending = null, pulling = false;

  // grava na nuvem (com espera curta para juntar várias mudanças seguidas)
  C.sync = P => {
    if (!sb || !C.user || pulling) return;
    pending = P; clearTimeout(syncT);
    syncT = setTimeout(async () => {
      const p = pending; pending = null; if (!p) return;
      const { error } = await sb.from('arena_perfis').upsert({ id: C.user.id, nome: (p.nome || 'Soldado').slice(0, 24), perfil: p, atualizado: new Date().toISOString() });
      C.salvo = error ? 'erro ao salvar' : 'salvo na nuvem'; emit();
    }, 1500);
  };
  // ao entrar: se a conta já tem perfil, ele passa a valer neste aparelho; se não, sobe o progresso deste aparelho
  async function puxar() {
    if (!sb || !C.user) return;
    pulling = true;
    try {
      const { data, error } = await sb.from('arena_perfis').select('perfil').eq('id', C.user.id).maybeSingle();
      if (error) throw error;
      if (data && data.perfil && Object.keys(data.perfil).length) {
        const P = AS.fixProfile(data.perfil);
        localStorage.setItem('as-profile', JSON.stringify(P));
        C.msg = 'Progresso da conta carregado';
      } else {
        const P = AS.loadProfile(); pulling = false; C.sync(P); clearTimeout(syncT);
        await sb.from('arena_perfis').upsert({ id: C.user.id, nome: (P.nome || 'Soldado').slice(0, 24), perfil: P });
        C.msg = 'Seu progresso deste aparelho foi salvo na conta';
      }
    } catch (e) { C.msg = 'Não consegui carregar a conta: ' + (e.message || e); }
    pulling = false; emit();
    if (typeof C.aoCarregar === 'function') C.aoCarregar(AS.loadProfile());
  }
  if (sb) {
    sb.auth.getSession().then(({ data }) => { C.user = data.session ? data.session.user : null; C.estado = C.user ? 'entrou' : 'saiu'; emit(); if (C.user) puxar(); });
    sb.auth.onAuthStateChange((ev, s) => { const antes = C.user && C.user.id; C.user = s ? s.user : null; C.estado = C.user ? 'entrou' : 'saiu'; emit(); if (C.user && C.user.id !== antes) puxar(); });
  }
  C.entrar = async (email, senha) => {
    const { error } = await sb.auth.signInWithPassword({ email, password: senha });
    if (error) throw new Error(/invalid/i.test(error.message) ? 'E-mail ou senha errados.' : /confirm/i.test(error.message) ? 'Confirme seu e-mail pelo link que enviamos e tente de novo.' : error.message);
  };
  C.criar = async (email, senha, nome) => {
    const { data, error } = await sb.auth.signUp({ email, password: senha, options: { data: { nome, jogo: 'arena-split' }, emailRedirectTo: location.origin + location.pathname } });
    if (error) throw new Error(/rate limit/i.test(error.message) ? 'Muitos cadastros seguidos. Espere alguns minutos e tente de novo.' : /registered|already/i.test(error.message) ? 'Esse e-mail já tem conta. Use ENTRAR.' : /password/i.test(error.message) ? 'A senha precisa de pelo menos 6 caracteres.' : error.message);
    if (!data.session) return 'Conta criada! Abra o link que enviamos para o seu e-mail e depois entre.';
    return '';
  };
  // ao sair, este aparelho volta a ser de convidado (o progresso continua salvo na conta)
  C.sair = async () => { clearTimeout(syncT); pending = null; if (sb) await sb.auth.signOut(); C.user = null; C.estado = 'saiu'; try { localStorage.setItem('as-profile', JSON.stringify(AS.defProfile())); } catch (_) { } emit(); if (typeof C.aoCarregar === 'function') C.aoCarregar(AS.loadProfile()); };
  C.ranking = async () => { if (!sb) return []; const { data } = await sb.rpc('arena_ranking', { limite: 30 }); return data || []; };

  /* ---------- interface: cartão da conta + janela de login ---------- */
  const css = document.createElement('style');
  css.textContent = `.contaBox{display:flex;align-items:center;gap:10px;flex-wrap:wrap;justify-content:center;font:14px Inter,system-ui,sans-serif;color:#dfe6dc;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.14);border-radius:12px;padding:8px 12px;margin:8px auto;max-width:640px}
.contaBox b{color:#ffd24a}.contaBox button{font:700 14px Oswald,sans-serif;letter-spacing:1px;padding:8px 14px;border-radius:9px;border:0;background:#ffd24a;color:#1a1400;cursor:pointer}.contaBox button.gh{background:rgba(255,255,255,.12);color:#fff}
#contaOv{position:fixed;inset:0;z-index:40;background:rgba(5,8,5,.92);display:none;align-items:flex-start;justify-content:center;overflow:auto;padding:16px}#contaOv.on{display:flex}
#contaOv .cx{margin:auto;width:min(420px,100%);background:#141a14;border:1px solid rgba(255,255,255,.15);border-radius:16px;padding:20px;color:#eef2ea;font:15px Inter,system-ui,sans-serif}
#contaOv h3{margin:0 0 4px;font:700 26px Oswald,sans-serif;letter-spacing:2px;color:#ffd24a}#contaOv p{margin:4px 0 12px;opacity:.8;font-size:13px;line-height:1.4}
#contaOv input{width:100%;box-sizing:border-box;margin:5px 0;padding:12px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:#0b0f0b;color:#fff;font-size:16px}
#contaOv .tabs{display:flex;gap:6px;margin:10px 0}#contaOv .tabs button{flex:1;padding:10px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:transparent;color:#fff;font:700 15px Oswald,sans-serif;letter-spacing:1px}#contaOv .tabs button.sel{background:#2f7dff;border-color:#2f7dff}
#contaOv .go{width:100%;margin-top:10px;padding:13px;border:0;border-radius:11px;background:#ffd24a;color:#1a1400;font:700 18px Oswald,sans-serif;letter-spacing:2px}#contaOv .x{float:right;background:none;border:0;color:#fff;font-size:22px}
#contaOv .er{color:#ff8a7f;min-height:18px;font-size:13px}#contaOv .rk{max-height:40vh;overflow:auto;font-size:13px}#contaOv .rk div{display:flex;gap:8px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,.07)}#contaOv .rk span:first-child{width:24px;opacity:.6}#contaOv .rk span:nth-child(2){flex:1}`;
  document.head.appendChild(css);
  const ov = document.createElement('div'); ov.id = 'contaOv'; document.body.appendChild(ov);
  let aba = 'entrar';
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function desenhar(er = '') {
    if (C.user) {
      const P = AS.loadProfile(), R = AS.rank ? AS.rank(P.xp | 0) : { nome: '' };
      ov.innerHTML = `<div class="cx"><button class="x" data-a="fechar">✕</button><h3>MINHA CONTA</h3><p>${esc(C.user.email)}<br>${esc(P.nome)} · ${esc(R.nome)} · ${P.xp | 0} XP · ${AS.money(P.dinheiro | 0)}</p>
        <p>Seu progresso é salvo na nuvem a cada partida e compra. Entre com este e-mail em qualquer aparelho para continuar de onde parou.</p>
        <h3 style="font-size:18px">🏆 RANKING</h3><div class="rk">carregando…</div><button class="go" data-a="sair" style="background:rgba(255,255,255,.12);color:#fff">SAIR DA CONTA</button></div>`;
      C.ranking().then(L => { const el = ov.querySelector('.rk'); if (el) el.innerHTML = L.length ? L.map((r, i) => `<div><span>${i + 1}º</span><span>${esc(r.nome)}</span><span>${r.xp} XP · ${r.abates} abates</span></div>`).join('') : 'Ainda sem jogadores no ranking.'; });
    } else {
      ov.innerHTML = `<div class="cx"><button class="x" data-a="fechar">✕</button><h3>CONTA</h3><p>Com conta, seu dinheiro, compras, kits, patente e missões ficam salvos e você continua de qualquer aparelho. ${AS.loadProfile().xp ? 'O progresso deste aparelho vai para a conta nova.' : ''}</p>
        <div class="tabs"><button data-t="entrar" class="${aba === 'entrar' ? 'sel' : ''}">ENTRAR</button><button data-t="criar" class="${aba === 'criar' ? 'sel' : ''}">CRIAR CONTA</button></div>
        ${aba === 'criar' ? `<input id="cNome" maxlength="16" placeholder="Nome no jogo" value="${esc(AS.loadProfile().nome || '')}">` : ''}
        <input id="cEmail" type="email" autocomplete="email" placeholder="E-mail"><input id="cSenha" type="password" autocomplete="${aba === 'criar' ? 'new-password' : 'current-password'}" placeholder="Senha (mínimo 6)">
        <div class="er">${esc(er)}</div><button class="go" data-a="ok">${aba === 'criar' ? 'CRIAR CONTA' : 'ENTRAR'}</button></div>`;
    }
  }
  ov.addEventListener('click', async e => {
    const t = e.target; if (t === ov) { ov.classList.remove('on'); return; }
    if (t.dataset.t) { aba = t.dataset.t; desenhar(); return; }
    const a = t.dataset.a; if (!a) return;
    if (a === 'fechar') { ov.classList.remove('on'); return; }
    if (a === 'sair') { await C.sair(); ov.classList.remove('on'); return; }
    if (a === 'ok') {
      const em = ov.querySelector('#cEmail').value.trim(), se = ov.querySelector('#cSenha').value, nm = ov.querySelector('#cNome');
      if (!/^\S+@\S+\.\S+$/.test(em)) return desenhar('Digite um e-mail válido.');
      if (se.length < 6) return desenhar('A senha precisa de pelo menos 6 caracteres.');
      t.disabled = true; t.textContent = 'AGUARDE…';
      try {
        if (aba === 'criar') { if (nm && nm.value.trim()) { const P = AS.loadProfile(); P.nome = nm.value.trim().slice(0, 16); localStorage.setItem('as-profile', JSON.stringify(P)); } const m = await C.criar(em, se, nm ? nm.value.trim() : ''); if (m) { aba = 'entrar'; return desenhar(m); } }
        else await C.entrar(em, se);
        ov.classList.remove('on');
      } catch (err) { desenhar(err.message || String(err)); }
    }
  });
  C.abrir = () => { if (!ok) return; desenhar(); ov.classList.add('on'); };
  // cartão pequeno para colocar nos menus
  C.montar = el => {
    if (!el) return;
    const box = document.createElement('div'); box.className = 'contaBox'; el.appendChild(box);
    C.on(() => {
      if (!ok) { box.style.display = 'none'; return; }
      box.innerHTML = C.user ? `👤 <span><b>${esc(AS.loadProfile().nome)}</b> · conta salva na nuvem${C.salvo === 'erro ao salvar' ? ' (⚠ erro ao salvar)' : ''}</span><button class="gh" data-c="1">MINHA CONTA</button>`
        : `👤 <span>Jogando como <b>convidado</b> · o progresso fica só neste aparelho</span><button data-c="1">ENTRAR / CRIAR CONTA</button>`;
      box.querySelector('[data-c]').onclick = C.abrir;
    });
  };
})();
