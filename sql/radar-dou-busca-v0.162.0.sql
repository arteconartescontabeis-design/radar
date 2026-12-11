-- Radar Artecon — migração v0.162.0: a Busca no DOU (aba Notícias → Legislação), no estilo do Ro-DOU.
-- Os MONITORAMENTOS (um assunto, com termos, ou um órgão inteiro) que o robô confere no Diário Oficial da União (INLABS: Seções 1 e 3
-- e as edições extras), os RESULTADOS que ele guarda (só o ato que bateu, com o trecho e o link oficial) e a BUSCA LIVRE (um termo e
-- um período, feita pelo robô nos arquivos oficiais: o termo não sai do Radar). A busca por CNPJ de cliente fica em outro aplicativo
-- (relatorios/handoff-dou-busca-por-cnpj.md): aqui não há nome nem CNPJ de cliente.
-- Aditiva e idempotente (pode rodar de novo): três tabelas novas, duas funções de gatilho e uma função; nada é apagado.
-- O banco segue registrado como v0.50.0 (rodar o radar-setup-v0.50.0.sql tem o mesmo efeito). Reversão: sql/radar-dou-busca-reversao.sql.

begin;

-- 1) as tabelas
create table if not exists public.radar_dou_monitoramentos (
  id            bigint generated always as identity primary key,
  nome          text not null check (length(btrim(nome)) between 1 and 80 and nome !~ '[<>{}\\]' and nome !~ '[[:cntrl:]]'),
  tipo          text not null check (tipo in ('assunto','orgao')),
  termos        text[] not null default '{}' check (cardinality(termos) <= 20 and length(array_to_string(termos, '|')) <= 1200),
  ignorar       text[] not null default '{}' check (cardinality(ignorar) <= 20 and length(array_to_string(ignorar, '|')) <= 600),
  orgao         text not null default '' check (length(orgao) <= 160 and orgao !~ '[[:cntrl:]]'),
  tipo_ato      text not null default '' check (length(tipo_ato) <= 120 and tipo_ato !~ '[[:cntrl:]]'),
  secoes        text[] not null default '{DO1,DO1E,DO3,DO3E}'
                check (cardinality(secoes) between 1 and 4 and secoes <@ array['DO1','DO1E','DO3','DO3E']),
  campo         text not null default 'tudo' check (campo in ('tudo','titulo')),
  exata         boolean not null default true,
  ativo         boolean not null default true,
  criado_por    uuid default auth.uid() references auth.users(id) on delete set null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint radar_dou_monitoramentos_alvo check ((tipo = 'assunto' and cardinality(termos) >= 1) or (tipo = 'orgao' and length(btrim(orgao)) >= 2))
);

create table if not exists public.radar_dou_buscas (
  id           bigint generated always as identity primary key,
  termo        text not null check (length(btrim(termo)) between 2 and 200 and termo !~ '[[:cntrl:]]'),
  dias         int not null default 15 check (dias between 1 and 30),
  secoes       text[] not null default '{DO1,DO1E,DO3,DO3E}'
               check (cardinality(secoes) between 1 and 4 and secoes <@ array['DO1','DO1E','DO3','DO3E']),
  exata        boolean not null default true,
  situacao     text not null default 'pedida' check (situacao in ('pedida','rodando','pronta','erro')),
  atos_lidos   int check (atos_lidos >= 0),
  achados      int check (achados >= 0),
  erro         text check (length(erro) <= 400),
  pedida_por   uuid default auth.uid() references auth.users(id) on delete set null,
  pedida_em    timestamptz not null default now(),
  concluida_em timestamptz
);

create table if not exists public.radar_dou_resultados (
  id               bigint generated always as identity primary key,
  monitoramento_id bigint references public.radar_dou_monitoramentos(id) on delete cascade,
  busca_id         bigint references public.radar_dou_buscas(id) on delete cascade,
  inlabs_id        text not null check (length(inlabs_id) between 1 and 60),
  data_publicacao  date,
  secao            text not null default '' check (length(secao) <= 12),
  orgao            text not null default '' check (length(orgao) <= 400),
  tipo             text not null default '' check (length(tipo) <= 120),
  titulo           text not null check (length(titulo) between 1 and 400),
  trecho           text not null default '' check (length(trecho) <= 1200),
  termo            text not null default '' check (length(termo) <= 200),
  link             text not null check (length(link) <= 600 and link ~ '^https://'),
  visto_em         timestamptz,
  visto_por        uuid references auth.users(id) on delete set null,
  criado_em        timestamptz not null default now(),
  constraint radar_dou_resultados_origem check (num_nonnulls(monitoramento_id, busca_id) = 1),
  -- o mesmo ato uma vez só por monitoramento e por busca (o nulo da outra coluna não conflita): o robô grava "ignorando repetidos"
  constraint radar_dou_resultados_mon_uk unique (monitoramento_id, inlabs_id),
  constraint radar_dou_resultados_bus_uk unique (busca_id, inlabs_id)
);
create index if not exists radar_dou_resultados_data on public.radar_dou_resultados (data_publicacao desc, id desc);

-- 2) o monitoramento: termos e "ignorar" sem linhas vazias nem repetidas; quem criou e quando mudou ficam por conta do banco
create or replace function public.radar_fn_dou_monitoramento() returns trigger
language plpgsql set search_path = public as $$
begin
  new.nome := btrim(new.nome); new.orgao := btrim(coalesce(new.orgao, '')); new.tipo_ato := btrim(coalesce(new.tipo_ato, ''));
  new.termos := coalesce(array(select t from (select distinct on (lower(btrim(x))) btrim(x) as t, n from unnest(new.termos) with ordinality u(x, n)
                   where btrim(x) <> '' order by lower(btrim(x)), n) s order by n), '{}');      -- na ordem digitada
  new.ignorar := coalesce(array(select t from (select distinct on (lower(btrim(x))) btrim(x) as t, n from unnest(new.ignorar) with ordinality u(x, n)
                   where btrim(x) <> '' order by lower(btrim(x)), n) s order by n), '{}');      -- na ordem digitada
  if tg_op = 'INSERT' then
    new.criado_por := auth.uid(); new.criado_em := now();
  else
    new.criado_por := old.criado_por; new.criado_em := old.criado_em;
  end if;
  new.atualizado_em := now();
  return new;
end $$;
drop trigger if exists radar_tg_dou_monitoramento on public.radar_dou_monitoramentos;
create trigger radar_tg_dou_monitoramento before insert or update on public.radar_dou_monitoramentos
  for each row execute function public.radar_fn_dou_monitoramento();

-- 3) a busca livre: quem pede só pede (a situação, os números e o erro são do robô); no máximo 3 esperando de uma vez
-- (não é security definer: current_user é o papel de quem grava — o robô entra como service_role)
create or replace function public.radar_fn_dou_busca() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user = 'service_role' then return new; end if;                  -- o robô anda com a busca
  if tg_op = 'INSERT' then
    if (select count(*) from public.radar_dou_buscas b where b.situacao in ('pedida','rodando')) >= 3 then
      raise exception 'RADAR380: já há 3 buscas no Diário Oficial esperando o robô: espere uma terminar' using errcode = 'P0001';
    end if;
    new.termo := btrim(new.termo); new.situacao := 'pedida'; new.atos_lidos := null; new.achados := null; new.erro := null;
    new.pedida_por := auth.uid(); new.pedida_em := now(); new.concluida_em := null;
    return new;
  end if;
  raise exception 'RADAR381: a busca no Diário Oficial não muda depois de pedida: peça outra' using errcode = 'P0001';
end $$;
drop trigger if exists radar_tg_dou_busca on public.radar_dou_buscas;
create trigger radar_tg_dou_busca before insert or update on public.radar_dou_buscas
  for each row execute function public.radar_fn_dou_busca();

-- 4) "visto": a única coisa que a equipe muda num resultado
create or replace function public.radar_dou_marcar_visto(p_ids bigint[], p_visto boolean) returns int
language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if auth.uid() is null or coalesce(public.radar_papel(), '') not in ('admin','editor') then
    raise exception 'RADAR382: só o editor ou o administrador marca o que já viu no Diário Oficial' using errcode = 'P0001';
  end if;
  if cardinality(coalesce(p_ids, '{}')) > 500 then
    raise exception 'RADAR382: no máximo 500 de uma vez' using errcode = 'P0001';
  end if;
  update public.radar_dou_resultados r
     set visto_em = case when p_visto then now() end, visto_por = case when p_visto then auth.uid() end
   where r.id = any(p_ids);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- 5) permissões: a equipe lê; editor e administrador criam e mudam os monitoramentos e pedem a busca; o robô grava os resultados
alter table public.radar_dou_monitoramentos enable row level security;
alter table public.radar_dou_buscas enable row level security;
alter table public.radar_dou_resultados enable row level security;
revoke all on public.radar_dou_monitoramentos, public.radar_dou_buscas, public.radar_dou_resultados from public, anon, authenticated, service_role;
revoke all on sequence public.radar_dou_monitoramentos_id_seq, public.radar_dou_buscas_id_seq, public.radar_dou_resultados_id_seq
  from public, anon, authenticated, service_role;
do $$
declare t text;
begin
  foreach t in array array['radar_dou_monitoramentos','radar_dou_buscas','radar_dou_resultados'] loop
    execute format('drop policy if exists %I on public.%I', t || '_sel', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.radar_papel()) is not null)', t || '_sel', t);
  end loop;
end $$;
drop policy if exists radar_dou_monitoramentos_ins on public.radar_dou_monitoramentos;
create policy radar_dou_monitoramentos_ins on public.radar_dou_monitoramentos for insert to authenticated
  with check ((select public.radar_papel()) in ('admin','editor'));
drop policy if exists radar_dou_monitoramentos_upd on public.radar_dou_monitoramentos;
create policy radar_dou_monitoramentos_upd on public.radar_dou_monitoramentos for update to authenticated
  using ((select public.radar_papel()) in ('admin','editor')) with check ((select public.radar_papel()) in ('admin','editor'));
drop policy if exists radar_dou_monitoramentos_del on public.radar_dou_monitoramentos;
create policy radar_dou_monitoramentos_del on public.radar_dou_monitoramentos for delete to authenticated
  using ((select public.radar_papel()) in ('admin','editor'));
drop policy if exists radar_dou_buscas_ins on public.radar_dou_buscas;
create policy radar_dou_buscas_ins on public.radar_dou_buscas for insert to authenticated
  with check ((select public.radar_papel()) in ('admin','editor'));
drop policy if exists radar_dou_buscas_del on public.radar_dou_buscas;
create policy radar_dou_buscas_del on public.radar_dou_buscas for delete to authenticated
  using ((select public.radar_papel()) in ('admin','editor'));
grant select, insert, update, delete on public.radar_dou_monitoramentos to authenticated;     -- quem decide é a RLS
grant select, insert, delete on public.radar_dou_buscas to authenticated;
grant select on public.radar_dou_resultados to authenticated;
-- o robô (service_role): lê os monitoramentos, anda com as buscas e grava os resultados (e apaga os das buscas antigas)
grant select on public.radar_dou_monitoramentos to service_role;
grant select, update, delete on public.radar_dou_buscas to service_role;
grant select, insert, delete on public.radar_dou_resultados to service_role;
revoke all on function public.radar_dou_marcar_visto(bigint[], boolean) from public, anon, authenticated, service_role;
grant execute on function public.radar_dou_marcar_visto(bigint[], boolean) to authenticated;
revoke all on function public.radar_fn_dou_monitoramento() from public, anon, authenticated, service_role;     -- funções de gatilho
revoke all on function public.radar_fn_dou_busca() from public, anon, authenticated, service_role;

commit;

-- EVIDÊNCIA: as três tabelas com RLS ligada
select c.relname as tabela, c.relrowsecurity as rls,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as politicas
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relname in ('radar_dou_monitoramentos','radar_dou_buscas','radar_dou_resultados')
 order by 1;
