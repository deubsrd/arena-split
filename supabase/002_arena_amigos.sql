-- Arena Split · @usuário, amigos, presença e convites de jogo
-- Escrita só pelas funções abaixo (security definer), que conferem quem está logado.

alter table public.arena_perfis add column if not exists usuario text;
alter table public.arena_perfis add column if not exists visto timestamptz;
alter table public.arena_perfis add column if not exists sala text;
create unique index if not exists arena_perfis_usuario_idx on public.arena_perfis (lower(usuario));

create table if not exists public.arena_amizades (
  de uuid not null references auth.users (id) on delete cascade,
  para uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pendente' check (status in ('pendente', 'aceita')),
  criado timestamptz not null default now(),
  primary key (de, para),
  check (de <> para)
);
create index if not exists arena_amizades_para_idx on public.arena_amizades (para);

create table if not exists public.arena_convites (
  id bigint generated always as identity primary key,
  de uuid not null references auth.users (id) on delete cascade,
  para uuid not null references auth.users (id) on delete cascade,
  sala text not null,
  estado text not null default 'novo' check (estado in ('novo', 'aceito', 'recusado')),
  criado timestamptz not null default now()
);
create index if not exists arena_convites_para_idx on public.arena_convites (para, criado desc);

alter table public.arena_amizades enable row level security;
alter table public.arena_convites enable row level security;
create policy "arena amizades: participantes leem" on public.arena_amizades for select to authenticated using ((select auth.uid()) in (de, para));
create policy "arena convites: participantes leem" on public.arena_convites for select to authenticated using ((select auth.uid()) in (de, para));

-- @usuário livre? (usado na tela de cadastro, antes de ter conta)
create or replace function public.arena_usuario_livre(u text) returns boolean
language sql stable security definer set search_path = public as $$
  select lower(u) ~ '^[a-z0-9_]{3,16}$' and not exists (select 1 from arena_perfis where lower(usuario) = lower(u));
$$;

-- define o @usuário do jogador logado
create or replace function public.arena_definir_usuario(u text) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'precisa entrar'; end if;
  u := lower(trim(u));
  if u !~ '^[a-z0-9_]{3,16}$' then return 'invalido'; end if;
  if exists (select 1 from arena_perfis where lower(usuario) = u and id <> me) then return 'ocupado'; end if;
  insert into arena_perfis (id, usuario) values (me, u) on conflict (id) do update set usuario = excluded.usuario;
  return 'ok';
end $$;

-- presença: marca "online" e a sala em que está (null = fora de sala)
create or replace function public.arena_ping(sala_atual text default null) returns void
language sql security definer set search_path = public as $$
  update arena_perfis set visto = now(), sala = nullif(upper(trim(sala_atual)), '') where id = auth.uid();
$$;

-- pedir amizade pelo @usuário (se a outra pessoa já tinha pedido, vira amizade na hora)
create or replace function public.arena_pedir_amizade(u text) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); outro uuid;
begin
  if me is null then raise exception 'precisa entrar'; end if;
  select id into outro from arena_perfis where lower(usuario) = lower(trim(ltrim(u, '@')));
  if outro is null then return 'nao_encontrado'; end if;
  if outro = me then return 'voce_mesmo'; end if;
  if exists (select 1 from arena_amizades where status = 'aceita' and ((de = me and para = outro) or (de = outro and para = me))) then return 'ja_amigos'; end if;
  if exists (select 1 from arena_amizades where de = outro and para = me) then
    update arena_amizades set status = 'aceita' where de = outro and para = me; return 'aceito';
  end if;
  insert into arena_amizades (de, para) values (me, outro) on conflict do nothing;
  return 'enviado';
end $$;

create or replace function public.arena_responder_amizade(outro uuid, aceitar boolean) returns void
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'precisa entrar'; end if;
  if aceitar then update arena_amizades set status = 'aceita' where de = outro and para = me;
  else delete from arena_amizades where de = outro and para = me and status = 'pendente'; end if;
end $$;

create or replace function public.arena_remover_amigo(outro uuid) returns void
language sql security definer set search_path = public as $$
  delete from arena_amizades where (de = auth.uid() and para = outro) or (de = outro and para = auth.uid());
$$;

-- lista de amigos e pedidos, com quem está online e em qual sala
create or replace function public.arena_amigos()
returns table (id uuid, usuario text, nome text, xp int, online boolean, sala text, tipo text)
language sql stable security definer set search_path = public as $$
  select p.id, p.usuario, p.nome, p.xp,
         coalesce(p.visto > now() - interval '2 minutes', false) as online,
         case when a.status = 'aceita' and p.visto > now() - interval '2 minutes' then p.sala end as sala,
         case when a.status = 'aceita' then 'amigo' when a.para = auth.uid() then 'recebido' else 'enviado' end as tipo
  from arena_amizades a
  join arena_perfis p on p.id = case when a.de = auth.uid() then a.para else a.de end
  where auth.uid() in (a.de, a.para)
  order by (a.status = 'aceita') , online desc, p.nome;
$$;

-- convidar um amigo para a sala
create or replace function public.arena_convidar(para_id uuid, sala_cod text) returns text
language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'precisa entrar'; end if;
  if not exists (select 1 from arena_amizades where status = 'aceita' and ((de = me and para = para_id) or (de = para_id and para = me))) then return 'nao_amigo'; end if;
  if upper(trim(sala_cod)) !~ '^[A-Z0-9]{4,6}$' then return 'sala_invalida'; end if;
  delete from arena_convites where de = me and para = para_id and estado = 'novo';
  insert into arena_convites (de, para, sala) values (me, para_id, upper(trim(sala_cod)));
  return 'ok';
end $$;

-- convites de jogo recebidos nos últimos 15 minutos
create or replace function public.arena_convites_novos()
returns table (id bigint, de_usuario text, de_nome text, sala text, criado timestamptz)
language sql stable security definer set search_path = public as $$
  select c.id, p.usuario, p.nome, c.sala, c.criado from arena_convites c join arena_perfis p on p.id = c.de
  where c.para = auth.uid() and c.estado = 'novo' and c.criado > now() - interval '15 minutes'
  order by c.criado desc limit 10;
$$;

create or replace function public.arena_responder_convite(convite bigint, aceitar boolean) returns void
language sql security definer set search_path = public as $$
  update arena_convites set estado = case when aceitar then 'aceito' else 'recusado' end where id = convite and para = auth.uid();
$$;

-- ranking passa a mostrar o @usuário
drop function if exists public.arena_ranking(int);
create function public.arena_ranking(limite int default 50)
returns table (usuario text, nome text, xp int, abates int, vitorias int)
language sql stable security definer set search_path = public as $$
  select usuario, nome, xp, abates, vitorias from public.arena_perfis order by xp desc, abates desc limit least(coalesce(limite, 50), 100);
$$;

revoke all on function public.arena_definir_usuario(text), public.arena_ping(text), public.arena_pedir_amizade(text), public.arena_responder_amizade(uuid, boolean),
  public.arena_remover_amigo(uuid), public.arena_amigos(), public.arena_convidar(uuid, text), public.arena_convites_novos(), public.arena_responder_convite(bigint, boolean),
  public.arena_usuario_livre(text), public.arena_ranking(int) from public, anon;
grant execute on function public.arena_definir_usuario(text), public.arena_ping(text), public.arena_pedir_amizade(text), public.arena_responder_amizade(uuid, boolean),
  public.arena_remover_amigo(uuid), public.arena_amigos(), public.arena_convidar(uuid, text), public.arena_convites_novos(), public.arena_responder_convite(bigint, boolean) to authenticated;
grant execute on function public.arena_usuario_livre(text), public.arena_ranking(int) to anon, authenticated;
