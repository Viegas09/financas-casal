-- Desfaz a migração 10. ATENÇÃO: apaga mesadas, comentários, pedidos, dívidas, fechamentos e indicações,
-- e os gastos marcados como pessoais voltam a aparecer para toda a família.
begin;
drop function if exists public.gastos_pessoais_dos_outros();
drop table if exists public.comentarios, public.pedidos, public.mesadas, public.dividas, public.fechamentos, public.indicacoes;
drop policy if exists "familia ve gastos" on public.gastos;
drop policy if exists "familia cria gastos" on public.gastos;
drop policy if exists "familia altera gastos" on public.gastos;
drop policy if exists "familia apaga gastos" on public.gastos;
drop policy if exists "familia gerencia gastos" on public.gastos;
create policy "familia gerencia gastos" on public.gastos for all to authenticated using (familia_id = public.minha_familia()) with check (familia_id = public.minha_familia());
alter table public.gastos drop column if exists pessoal;
drop index if exists public.familias_codigo_idx;
alter table public.familias drop column if exists codigo;
-- volta as funções da migração 07
create or replace function public.minha_assinatura()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object(
    'status', a.status,
    'valido_ate', a.valido_ate,
    'pago', a.pago,
    'liberada', public.familia_liberada(a.familia_id),
    'tolerancia_ate', case when a.pago and a.valido_ate is not null and a.status <> 'cancelada' then a.valido_ate + interval '7 days' else a.valido_ate end,
    'mp_email', a.mp_email
  )
  from public.assinaturas a where a.familia_id = public.minha_familia();
$$;
create or replace function public.ao_criar_usuario()
returns trigger language plpgsql security definer set search_path = public as $$
declare c record; f uuid; nome_pessoa text; tem_convite boolean;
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
  return new;
end $$;
alter table public.assinaturas drop constraint if exists assinaturas_plano_valido;
alter table public.assinaturas drop column if exists plano;
commit;
