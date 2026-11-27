-- =====================================================================
-- Plinc — MIGRAÇÃO 10: recursos do casal e do assistente
-- • gastos pessoais: quem lançou vê tudo; o outro só vê valor, data e forma de pagamento (para os totais
--   e as faturas baterem), nunca a descrição nem a categoria
-- • mesadas: valor livre por mês de cada pessoa
-- • comentarios (em gastos) e pedidos ("posso comprar isto?")
-- • dividas: o plano para sair das dívidas
-- • fechamentos: a reunião do casal de cada mês (nota, focos e quem já confirmou)
-- • assinaturas.plano: mensal ou anual
-- • indicação: cada família tem um código; quem entra pelo link fica ligado a quem indicou
-- Rode UMA vez em: Supabase → SQL Editor → New query → Run. Pode rodar de novo sem problema.
-- Desfazer: migracao-10-desfazer.sql
-- =====================================================================
begin;

-- ---------- Gastos pessoais ----------
alter table public.gastos add column if not exists pessoal boolean not null default false;

-- troca a regra única ("a família faz tudo") por quatro: gasto pessoal só para quem lançou
drop policy if exists "familia gerencia gastos" on public.gastos;
drop policy if exists "membros gerenciam gastos" on public.gastos;
drop policy if exists "familia ve gastos" on public.gastos;
drop policy if exists "familia cria gastos" on public.gastos;
drop policy if exists "familia altera gastos" on public.gastos;
drop policy if exists "familia apaga gastos" on public.gastos;
create policy "familia ve gastos" on public.gastos for select to authenticated
  using (familia_id = public.minha_familia() and (not pessoal or created_by = auth.uid()));
create policy "familia cria gastos" on public.gastos for insert to authenticated
  with check (familia_id = public.minha_familia() and (not pessoal or created_by = auth.uid()));
create policy "familia altera gastos" on public.gastos for update to authenticated
  using (familia_id = public.minha_familia() and (not pessoal or created_by = auth.uid()))
  with check (familia_id = public.minha_familia() and (not pessoal or created_by = auth.uid()));
create policy "familia apaga gastos" on public.gastos for delete to authenticated
  using (familia_id = public.minha_familia() and (not pessoal or created_by = auth.uid()));

-- gastos pessoais dos outros membros: só o necessário para os totais (sem descrição nem categoria)
create or replace function public.gastos_pessoais_dos_outros()
returns table (id uuid, data date, valor numeric, responsavel text, forma_pagamento text, cartao_id uuid, parcelas integer)
language sql stable security definer set search_path = public as $$
  select g.id, g.data, g.valor, g.responsavel, g.forma_pagamento, g.cartao_id, g.parcelas::integer
  from public.gastos g
  where g.familia_id = public.minha_familia() and g.pessoal and g.created_by is distinct from auth.uid();
$$;
revoke all on function public.gastos_pessoais_dos_outros() from public;
grant execute on function public.gastos_pessoais_dos_outros() to authenticated;

-- ---------- Tabelas novas da família ----------
create table if not exists public.mesadas (
  id          uuid primary key default gen_random_uuid(),
  familia_id  uuid not null default public.minha_familia() references public.familias (id) on delete cascade,
  pessoa      text not null,
  valor       numeric(12,2) not null check (valor >= 0),
  created_at  timestamptz not null default now(),
  unique (familia_id, pessoa)
);

create table if not exists public.comentarios (
  id          uuid primary key default gen_random_uuid(),
  familia_id  uuid not null default public.minha_familia() references public.familias (id) on delete cascade,
  gasto_id    uuid not null references public.gastos (id) on delete cascade,
  autor       text not null,
  texto       text check (char_length(texto) <= 500),
  reacao      text check (reacao is null or char_length(reacao) <= 8),
  created_by  uuid default auth.uid() references auth.users (id) on delete set null,
  created_at  timestamptz not null default now(),
  check (texto is not null or reacao is not null)
);
create index if not exists comentarios_gasto_idx on public.comentarios (gasto_id);

create table if not exists public.pedidos (
  id              uuid primary key default gen_random_uuid(),
  familia_id      uuid not null default public.minha_familia() references public.familias (id) on delete cascade,
  descricao       text not null check (char_length(descricao) <= 120),
  valor           numeric(12,2) not null check (valor >= 0),
  autor           text not null,
  motivo          text check (char_length(motivo) <= 300),
  status          text not null default 'aberto' check (status in ('aberto', 'aprovado', 'recusado', 'comprado')),
  resposta        text check (char_length(resposta) <= 300),
  respondido_por  text,
  respondido_em   timestamptz,
  created_by      uuid default auth.uid() references auth.users (id) on delete set null,
  created_at      timestamptz not null default now()
);

create table if not exists public.dividas (
  id           uuid primary key default gen_random_uuid(),
  familia_id   uuid not null default public.minha_familia() references public.familias (id) on delete cascade,
  nome         text not null check (char_length(nome) <= 80),
  tipo         text,
  saldo        numeric(12,2) not null check (saldo >= 0),
  juros_mes    numeric(6,3) not null default 0 check (juros_mes >= 0 and juros_mes <= 100),
  parcela      numeric(12,2) not null default 0 check (parcela >= 0),
  responsavel  text,
  ativa        boolean not null default true,
  created_at   timestamptz not null default now()
);

create table if not exists public.fechamentos (
  id            uuid primary key default gen_random_uuid(),
  familia_id    uuid not null default public.minha_familia() references public.familias (id) on delete cascade,
  competencia   date not null,
  nota          integer check (nota between 0 and 100),
  focos         jsonb not null default '[]'::jsonb,
  combinado     text check (char_length(combinado) <= 500),
  confirmados   text[] not null default '{}',
  created_at    timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  unique (familia_id, competencia)
);

do $$
declare t text;
begin
  foreach t in array array['mesadas', 'comentarios', 'pedidos', 'dividas', 'fechamentos'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "familia gerencia %s" on public.%I', t, t);
    execute format('create policy "familia gerencia %s" on public.%I for all to authenticated using (familia_id = public.minha_familia()) with check (familia_id = public.minha_familia())', t, t);
    -- sem assinatura em dia: só consulta (igual às outras tabelas)
    execute format('drop policy if exists "assinatura em dia (criar)" on public.%I', t);
    execute format('drop policy if exists "assinatura em dia (alterar)" on public.%I', t);
    execute format('drop policy if exists "assinatura em dia (apagar)" on public.%I', t);
    execute format('create policy "assinatura em dia (criar)" on public.%I as restrictive for insert to authenticated with check (public.familia_liberada(public.minha_familia()))', t);
    execute format('create policy "assinatura em dia (alterar)" on public.%I as restrictive for update to authenticated using (public.familia_liberada(public.minha_familia())) with check (public.familia_liberada(public.minha_familia()))', t);
    execute format('create policy "assinatura em dia (apagar)" on public.%I as restrictive for delete to authenticated using (public.familia_liberada(public.minha_familia()))', t);
  end loop;
end $$;

-- comentário só no gasto que a pessoa consegue ver (gasto pessoal do outro: não)
drop policy if exists "comentario em gasto visivel" on public.comentarios;
create policy "comentario em gasto visivel" on public.comentarios as restrictive for insert to authenticated
  with check (exists (select 1 from public.gastos g where g.id = gasto_id));

-- ---------- Plano da assinatura ----------
alter table public.assinaturas add column if not exists plano text not null default 'mensal';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'assinaturas_plano_valido') then
    alter table public.assinaturas add constraint assinaturas_plano_valido check (plano in ('mensal', 'anual'));
  end if;
end $$;

create or replace function public.minha_assinatura()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'status', a.status,
    'valido_ate', a.valido_ate,
    'pago', a.pago,
    'plano', a.plano,
    'liberada', public.familia_liberada(a.familia_id),
    'tolerancia_ate', case when a.pago and a.valido_ate is not null and a.status <> 'cancelada' then a.valido_ate + interval '7 days' else a.valido_ate end,
    'mp_email', a.mp_email
  )
  from public.assinaturas a where a.familia_id = public.minha_familia();
$$;
grant execute on function public.minha_assinatura() to authenticated;

-- ---------- Indicação ----------
alter table public.familias add column if not exists codigo text;
update public.familias set codigo = upper(substr(md5(id::text || clock_timestamp()::text), 1, 6)) where codigo is null;
alter table public.familias alter column codigo set default upper(substr(md5(gen_random_uuid()::text), 1, 6));
create unique index if not exists familias_codigo_idx on public.familias (codigo);

create table if not exists public.indicacoes (
  id               uuid primary key default gen_random_uuid(),
  familia_origem   uuid not null references public.familias (id) on delete cascade,
  familia_nova     uuid not null unique references public.familias (id) on delete cascade,
  recompensada_em  timestamptz,
  created_at       timestamptz not null default now(),
  check (familia_origem <> familia_nova)
);
alter table public.indicacoes enable row level security;
-- cada família vê as indicações em que aparece; só o servidor grava
drop policy if exists "familia ve indicacoes" on public.indicacoes;
create policy "familia ve indicacoes" on public.indicacoes for select to authenticated
  using (familia_origem = public.minha_familia() or familia_nova = public.minha_familia());

-- cadastro: igual ao da migração 07 + liga a família nova a quem indicou (código no link de cadastro)
create or replace function public.ao_criar_usuario()
returns trigger language plpgsql security definer set search_path = public as $$
declare c record; f uuid; nome_pessoa text; tem_convite boolean; origem uuid;
begin
  select * into c from public.convites
  where lower(email) = lower(new.email) and aceito_em is null
  order by created_at desc limit 1;
  tem_convite := found;   -- guardado: o FOUND muda a cada comando abaixo

  if tem_convite and c.familia_id is not null then
    insert into public.membros (user_id, nome, familia_id, papel, email) values (new.id, c.nome, c.familia_id, 'membro', new.email);
    update public.familias set pessoas = array_append(pessoas, c.nome) where id = c.familia_id and not (c.nome = any (pessoas));
    update public.convites set aceito_em = now() where id = c.id;
    return new;
  end if;

  if tem_convite then
    nome_pessoa := c.nome;
  else
    nome_pessoa := coalesce(nullif(trim(new.raw_user_meta_data ->> 'nome'), ''), initcap(split_part(new.email, '@', 1)));
    nome_pessoa := left(nome_pessoa, 40);
  end if;

  insert into public.familias (nome, pessoas)
  values (coalesce(nullif(case when tem_convite then c.familia_nome end, ''), 'Família de ' || nome_pessoa), array[nome_pessoa])
  returning id into f;
  insert into public.membros (user_id, nome, familia_id, papel, email) values (new.id, nome_pessoa, f, 'dono', new.email);
  insert into public.assinaturas (familia_id, status) values (f, case when tem_convite then 'cortesia' else 'pendente' end);
  if to_regclass('public.orcamentos') is not null then
    insert into public.orcamentos (familia_id, categoria, limite) values
      (f, 'Mercado', 1000), (f, 'Restaurantes e delivery', 300), (f, 'Lazer', 300),
      (f, 'Farmácia', 150), (f, 'Transporte', 300), (f, 'Compras', 300), (f, 'Casa', 200);
  end if;
  if tem_convite then update public.convites set aceito_em = now() where id = c.id; end if;

  -- indicação (só família nova sem convite; código inválido é ignorado)
  if not tem_convite and nullif(trim(new.raw_user_meta_data ->> 'indicacao'), '') is not null and to_regclass('public.indicacoes') is not null then
    select id into origem from public.familias where codigo = upper(trim(new.raw_user_meta_data ->> 'indicacao')) and id <> f;
    if origem is not null then
      insert into public.indicacoes (familia_origem, familia_nova) values (origem, f) on conflict (familia_nova) do nothing;
    end if;
  end if;
  return new;
end $$;

drop trigger if exists ao_criar_usuario on auth.users;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.ao_criar_usuario();

commit;
