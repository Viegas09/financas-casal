-- =====================================================================
-- Plinc — MIGRAÇÃO 11: R$ 19,90 a cada 3 meses (pagamento avulso, sem renovação automática)
--
-- Rode UMA vez em: Supabase → SQL Editor → New query → Run   (depois da 10)
--
-- • Tudo numa transação: se der erro em qualquer linha, NADA muda.
-- • Novo plano "trimestral" (passa a ser o padrão). Mensal/anual ficam aceitos só
--   para assinaturas antigas que ainda existirem.
-- • assinatura_pagamentos: cada pagamento aprovado do Mercado Pago vira uma linha
--   (a chave é o id do pagamento), para o mesmo aviso nunca somar 3 meses duas vezes
--   e para o estorno tirar exatamente o período que aquele pagamento deu.
-- • minha_assinatura() passa a dizer se a assinatura é "recorrente" (antiga, com
--   cobrança automática) — só essas mostram "Cancelar" no app.
-- • Famílias em cortesia, prazos e a tolerância de 7 dias não mudam.
-- • Para voltar atrás: supabase/migracao-11-desfazer.sql
-- =====================================================================
begin;

-- ---------- Plano ----------
alter table public.assinaturas drop constraint if exists assinaturas_plano_valido;
alter table public.assinaturas add constraint assinaturas_plano_valido check (plano in ('trimestral', 'mensal', 'anual'));
alter table public.assinaturas alter column plano set default 'trimestral';
-- quem ainda não pagou nunca teve plano de verdade: já fica no novo
update public.assinaturas set plano = 'trimestral' where status = 'pendente' and not pago;

-- ---------- Pagamentos avulsos ----------
create table if not exists public.assinatura_pagamentos (
  mp_payment_id  text primary key,                   -- id do pagamento no Mercado Pago
  familia_id     uuid not null references public.familias (id) on delete cascade,
  valor          numeric(10, 2) not null,
  inicio         timestamptz not null,               -- período que este pagamento liberou
  fim            timestamptz not null,
  estornado_em   timestamptz,                        -- devolvido: o período foi tirado do prazo
  created_at     timestamptz not null default now()
);
create index if not exists assinatura_pagamentos_familia_idx on public.assinatura_pagamentos (familia_id);
alter table public.assinatura_pagamentos enable row level security;
-- a família vê os próprios pagamentos; só o servidor grava (chave de serviço)
drop policy if exists "familia ve pagamentos" on public.assinatura_pagamentos;
create policy "familia ve pagamentos" on public.assinatura_pagamentos
  for select to authenticated using (familia_id = public.minha_familia());

-- ---------- O que o app recebe ----------
create or replace function public.minha_assinatura()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'status', a.status,
    'valido_ate', a.valido_ate,
    'pago', a.pago,
    'plano', a.plano,
    'recorrente', a.mp_preapproval_id is not null and a.plano in ('mensal', 'anual') and a.status in ('ativa', 'atrasada', 'pausada'),
    'liberada', public.familia_liberada(a.familia_id),
    'tolerancia_ate', case when a.pago and a.valido_ate is not null and a.status <> 'cancelada' then a.valido_ate + interval '7 days' else a.valido_ate end,
    'mp_email', a.mp_email
  )
  from public.assinaturas a where a.familia_id = public.minha_familia();
$$;
grant execute on function public.minha_assinatura() to authenticated;

commit;
