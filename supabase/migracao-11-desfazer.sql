-- Plinc — DESFAZ a migração 11 (volta ao mensal/anual da migração 10).
-- Atenção: os registros de pagamentos avulsos são apagados; os prazos (valido_ate) das famílias ficam como estão.
begin;
drop table if exists public.assinatura_pagamentos;
update public.assinaturas set plano = 'mensal' where plano = 'trimestral';
alter table public.assinaturas drop constraint if exists assinaturas_plano_valido;
alter table public.assinaturas add constraint assinaturas_plano_valido check (plano in ('mensal', 'anual'));
alter table public.assinaturas alter column plano set default 'mensal';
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
commit;
