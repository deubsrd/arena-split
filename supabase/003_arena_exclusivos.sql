-- Arena Split · personagens exclusivos por conta (pelo e-mail do login)
create table if not exists public.arena_exclusivos (
  email text not null,
  personagem text not null,
  criado timestamptz not null default now(),
  primary key (email, personagem)
);
alter table public.arena_exclusivos enable row level security;   -- sem políticas: ninguém lê direto, só pela função

-- devolve os personagens exclusivos de quem está logado
create or replace function public.arena_meus_exclusivos()
returns table (personagem text)
language sql security definer set search_path = public stable as $$
  select e.personagem from arena_exclusivos e
  where lower(e.email) = lower(coalesce(auth.jwt() ->> 'email', ''));
$$;
revoke all on function public.arena_meus_exclusivos() from public, anon;
grant execute on function public.arena_meus_exclusivos() to authenticated;

-- Ten Albuquerque: só para deubsrd@gmail.com
insert into public.arena_exclusivos (email, personagem) values ('deubsrd@gmail.com', 'albuquerque')
on conflict do nothing;
