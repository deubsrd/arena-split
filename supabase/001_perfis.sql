-- Arena Split · contas e progresso dos jogadores
-- Rode no SQL Editor do Supabase (uma vez).

create table if not exists public.perfis (
  id uuid primary key references auth.users (id) on delete cascade,
  nome text not null default 'Soldado',
  perfil jsonb not null default '{}'::jsonb,
  xp int generated always as (coalesce((perfil->>'xp')::int, 0)) stored,
  abates int generated always as (coalesce((perfil->'stats'->>'abates')::int, 0)) stored,
  vitorias int generated always as (coalesce((perfil->'stats'->>'vitorias')::int, 0)) stored,
  criado timestamptz not null default now(),
  atualizado timestamptz not null default now()
);

alter table public.perfis enable row level security;

-- cada jogador só lê e grava o próprio perfil
drop policy if exists "perfil: ler o meu" on public.perfis;
create policy "perfil: ler o meu" on public.perfis for select using (auth.uid() = id);
drop policy if exists "perfil: criar o meu" on public.perfis;
create policy "perfil: criar o meu" on public.perfis for insert with check (auth.uid() = id);
drop policy if exists "perfil: atualizar o meu" on public.perfis;
create policy "perfil: atualizar o meu" on public.perfis for update using (auth.uid() = id) with check (auth.uid() = id);

-- ranking público (só nome, XP, abates e vitórias)
create or replace function public.ranking(limite int default 50)
returns table (nome text, xp int, abates int, vitorias int)
language sql stable security definer set search_path = public as $$
  select nome, xp, abates, vitorias from public.perfis order by xp desc, abates desc limit least(coalesce(limite, 50), 100);
$$;
grant execute on function public.ranking(int) to anon, authenticated;
