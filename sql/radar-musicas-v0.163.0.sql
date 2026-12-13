-- Radar Artecon — migração v0.163.0: a BIBLIOTECA DE MÚSICAS dos reels (Configurações → "Músicas dos reels").
-- A equipe envia o MP3 (só música com licença que permite uso comercial nas redes: Mixkit, Pixabay, YouTube Audio Library,
-- Kevin MacLeod/incompetech, Uppbeat, Epidemic Sound…) com o nome, o estilo, a fonte, a licença, se exige crédito (e o texto do
-- crédito, que vai sozinho na legenda do post) e o link da licença. O arquivo fica no bucket PRIVADO "radar-videos", em
-- musicas/<id>/<sha256>.mp3, e só a função radar-video toca nele (a tela pede o envio e o link de ouvir a ela). As músicas servem
-- ao "Reel com a gravação dentro do molde" (abertura e fundo, mixadas pelo robô do corretor nas versões seguintes).
-- Aditiva e idempotente (pode rodar de novo): uma tabela nova e funções novas; nenhuma tabela existente muda; nada é apagado.
-- O banco segue registrado como v0.50.0 (rodar o radar-setup-v0.50.0.sql tem o mesmo efeito). Reversão: sql/radar-musicas-reversao.sql.

begin;

-- 1) a tabela
create table if not exists public.radar_musicas (
  id            bigint generated always as identity primary key,
  nome          text not null check (length(btrim(nome)) between 2 and 80 and nome !~ '[<>{}\\]' and nome !~ '[[:cntrl:]]'),
  estilo        text not null check (estilo in ('lofi','corporativa','eletronica','noticia','piano','hiphop','inspiradora','impacto','outra')),
  fonte         text not null check (length(btrim(fonte)) between 2 and 80 and fonte !~ '[<>{}\\]' and fonte !~ '[[:cntrl:]]'),
  licenca       text not null check (length(btrim(licenca)) between 2 and 120 and licenca !~ '[<>{}\\]' and licenca !~ '[[:cntrl:]]'),
  exige_credito boolean not null default false,
  credito       text not null default '' check (length(credito) <= 300 and credito !~ '[<>{}\\]' and credito !~ '[[:cntrl:]]'),
  link_licenca  text not null check (length(link_licenca) between 12 and 500 and link_licenca ~ '^https://[^[:space:]<>"''`\\]+$'),
  sha256        text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  bytes         int not null check (bytes between 10240 and 20971520),            -- de 10 KB a 20 MB
  duracao_s     numeric(6,1) not null check (duracao_s between 10 and 900),
  situacao      text not null default 'enviando' check (situacao in ('enviando','pronta')),
  ativa         boolean not null default true,
  criado_por    uuid default auth.uid() references auth.users(id) on delete set null,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  constraint radar_musicas_credito check (not exige_credito or length(btrim(credito)) >= 3)
);
-- a mesma música (o mesmo arquivo) entra uma vez só
create unique index if not exists radar_musicas_sha256_uk on public.radar_musicas (sha256);

-- 2) a forma dos campos (o mesmo para criar e editar): devolve a mensagem do que está fora ou null
create or replace function public.radar_musica_campos_falta(p_nome text, p_estilo text, p_fonte text, p_licenca text,
                                                             p_exige_credito boolean, p_credito text, p_link text) returns text
language sql immutable set search_path = public as $$
  select case
    when length(btrim(coalesce(p_nome, ''))) not between 2 and 80 or p_nome ~ '[<>{}\\]' or p_nome ~ '[[:cntrl:]]'
      then 'o nome da música tem de 2 a 80 caracteres, sem < > { } nem \'
    when coalesce(p_estilo, '') not in ('lofi','corporativa','eletronica','noticia','piano','hiphop','inspiradora','impacto','outra')
      then 'escolha o estilo da música na lista'
    when length(btrim(coalesce(p_fonte, ''))) not between 2 and 80 or p_fonte ~ '[<>{}\\]' or p_fonte ~ '[[:cntrl:]]'
      then 'informe a fonte da música (ex.: Mixkit, Pixabay, Kevin MacLeod), com até 80 caracteres'
    when length(btrim(coalesce(p_licenca, ''))) not between 2 and 120 or p_licenca ~ '[<>{}\\]' or p_licenca ~ '[[:cntrl:]]'
      then 'informe a licença da música (ex.: Mixkit Free License, CC BY 4.0), com até 120 caracteres'
    when coalesce(p_exige_credito, false) and length(btrim(coalesce(p_credito, ''))) < 3
      then 'a licença exige crédito: escreva o texto do crédito (ele vai na legenda do post)'
    when length(coalesce(p_credito, '')) > 300 or p_credito ~ '[<>{}\\]' or p_credito ~ '[[:cntrl:]]'
      then 'o crédito tem até 300 caracteres, sem < > { } nem \'
    when coalesce(btrim(p_link), '') !~ '^https://[^[:space:]<>"''`\\]+$' or length(btrim(p_link)) not between 12 and 500
      then 'informe o link da licença (o endereço começa com https://), para guardar a prova de que o uso é permitido'
  end
$$;

-- 3) o envio: a tela manda à função radar-video, que chama aqui com a sessão de quem envia; só depois sai o token do arquivo
create or replace function public.radar_musica_criar(p_nome text, p_estilo text, p_fonte text, p_licenca text, p_exige_credito boolean,
                                                     p_credito text, p_link text, p_sha256 text, p_bytes int, p_duracao numeric) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_falta text; v_id bigint; v_existe record;
begin
  if auth.uid() is null or coalesce(public.radar_papel(), '') not in ('admin','editor') then
    raise exception 'RADAR431: só o editor ou o administrador envia música para a biblioteca' using errcode = 'P0001';
  end if;
  v_falta := public.radar_musica_campos_falta(p_nome, p_estilo, p_fonte, p_licenca, p_exige_credito, p_credito, p_link);
  if v_falta is not null then raise exception 'RADAR432: %', v_falta using errcode = 'P0001'; end if;
  if coalesce(p_sha256, '') !~ '^[0-9a-f]{64}$' then
    raise exception 'RADAR433: o arquivo da música não foi lido direito: escolha o MP3 de novo' using errcode = 'P0001';
  end if;
  if p_bytes is null or p_bytes not between 10240 and 20971520 then
    raise exception 'RADAR433: o MP3 tem de ter de 10 KB a 20 MB' using errcode = 'P0001';
  end if;
  if p_duracao is null or p_duracao not between 10 and 900 then
    raise exception 'RADAR433: a música tem de ter de 10 segundos a 15 minutos' using errcode = 'P0001';
  end if;
  select id, nome, situacao into v_existe from public.radar_musicas where sha256 = p_sha256;
  if found then
    if v_existe.situacao = 'pronta' then
      raise exception 'RADAR434: esta música já está na biblioteca (“%”, nº %)', v_existe.nome, v_existe.id using errcode = 'P0001';
    end if;
    delete from public.radar_musicas where id = v_existe.id;          -- o envio anterior do mesmo arquivo não terminou: começa de novo
  end if;
  if (select count(*) from public.radar_musicas where situacao = 'pronta') >= 300 then
    raise exception 'RADAR435: a biblioteca chegou a 300 músicas: desative ou apague as que não usa antes de enviar outra' using errcode = 'P0001';
  end if;
  insert into public.radar_musicas (nome, estilo, fonte, licenca, exige_credito, credito, link_licenca, sha256, bytes, duracao_s)
  values (btrim(p_nome), p_estilo, btrim(p_fonte), btrim(p_licenca), coalesce(p_exige_credito, false),
          case when coalesce(p_exige_credito, false) then btrim(coalesce(p_credito, '')) else '' end, btrim(p_link),
          p_sha256, p_bytes, round(p_duracao, 1))
  returning id into v_id;
  return v_id;
end $$;

-- 4) o que a função radar-video confere no armazenamento antes de dar a música por pronta (e o caminho do arquivo)
create or replace function public.radar_musica_para_envio(p_id bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  if auth.uid() is null or coalesce(public.radar_papel(), '') not in ('admin','editor') then
    raise exception 'RADAR431: só o editor ou o administrador envia música para a biblioteca' using errcode = 'P0001';
  end if;
  select * into m from public.radar_musicas where id = p_id;
  if not found then raise exception 'RADAR436: esta música não está mais na biblioteca: atualize a página' using errcode = 'P0001'; end if;
  return jsonb_build_object('id', m.id, 'situacao', m.situacao, 'bytes', m.bytes,
                            'caminho', 'musicas/' || m.id || '/' || m.sha256 || '.mp3');
end $$;

-- 5) o arquivo chegou (a função conferiu o tamanho e o tipo): a música entra na lista
create or replace function public.radar_musica_enviada(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(public.radar_papel(), '') not in ('admin','editor') then
    raise exception 'RADAR431: só o editor ou o administrador envia música para a biblioteca' using errcode = 'P0001';
  end if;
  update public.radar_musicas set situacao = 'pronta', atualizado_em = now() where id = p_id and situacao = 'enviando';
  if not found then raise exception 'RADAR436: esta música não está mais esperando o arquivo: atualize a página' using errcode = 'P0001'; end if;
end $$;

-- 6) ouvir: o caminho da música pronta (a função assina o link de 600 s); toda a equipe ouve
create or replace function public.radar_musica_para_ouvir(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare m record;
begin
  if auth.uid() is null or public.radar_papel() is null then
    raise exception 'RADAR431: entre no Radar para ouvir as músicas' using errcode = 'P0001';
  end if;
  select * into m from public.radar_musicas where id = p_id and situacao = 'pronta';
  if not found then raise exception 'RADAR436: esta música não está mais na biblioteca: atualize a página' using errcode = 'P0001'; end if;
  return 'musicas/' || m.id || '/' || m.sha256 || '.mp3';
end $$;

-- 7) editar os dados (o arquivo não muda: outro arquivo é outra música) e ligar/desligar
create or replace function public.radar_musica_editar(p_id bigint, p_nome text, p_estilo text, p_fonte text, p_licenca text,
                                                      p_exige_credito boolean, p_credito text, p_link text) returns void
language plpgsql security definer set search_path = public as $$
declare v_falta text;
begin
  if auth.uid() is null or coalesce(public.radar_papel(), '') not in ('admin','editor') then
    raise exception 'RADAR431: só o editor ou o administrador muda a biblioteca de músicas' using errcode = 'P0001';
  end if;
  v_falta := public.radar_musica_campos_falta(p_nome, p_estilo, p_fonte, p_licenca, p_exige_credito, p_credito, p_link);
  if v_falta is not null then raise exception 'RADAR432: %', v_falta using errcode = 'P0001'; end if;
  update public.radar_musicas
     set nome = btrim(p_nome), estilo = p_estilo, fonte = btrim(p_fonte), licenca = btrim(p_licenca),
         exige_credito = coalesce(p_exige_credito, false),
         credito = case when coalesce(p_exige_credito, false) then btrim(coalesce(p_credito, '')) else '' end,
         link_licenca = btrim(p_link), atualizado_em = now()
   where id = p_id and situacao = 'pronta';
  if not found then raise exception 'RADAR436: esta música não está mais na biblioteca: atualize a página' using errcode = 'P0001'; end if;
end $$;

create or replace function public.radar_musica_ativar(p_id bigint, p_ativa boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or coalesce(public.radar_papel(), '') not in ('admin','editor') then
    raise exception 'RADAR431: só o editor ou o administrador muda a biblioteca de músicas' using errcode = 'P0001';
  end if;
  update public.radar_musicas set ativa = coalesce(p_ativa, true), atualizado_em = now() where id = p_id and situacao = 'pronta';
  if not found then raise exception 'RADAR436: esta música não está mais na biblioteca: atualize a página' using errcode = 'P0001'; end if;
end $$;

-- 8) permissões: a equipe lê a lista (sem o envio que não terminou); tudo o que muda passa pelas funções acima
alter table public.radar_musicas enable row level security;
revoke all on public.radar_musicas from public, anon, authenticated, service_role;
revoke all on sequence public.radar_musicas_id_seq from public, anon, authenticated, service_role;
drop policy if exists radar_musicas_sel on public.radar_musicas;
create policy radar_musicas_sel on public.radar_musicas for select to authenticated
  using ((select public.radar_papel()) is not null and situacao = 'pronta');
grant select (id, nome, estilo, fonte, licenca, exige_credito, credito, link_licenca, bytes, duracao_s, situacao, ativa, criado_em, atualizado_em)
  on public.radar_musicas to authenticated;
grant select on public.radar_musicas to service_role;                       -- o robô do corretor (próximas versões)
do $$
declare f text;
begin
  foreach f in array array[
    'public.radar_musica_campos_falta(text, text, text, text, boolean, text, text)',
    'public.radar_musica_criar(text, text, text, text, boolean, text, text, text, int, numeric)',
    'public.radar_musica_para_envio(bigint)', 'public.radar_musica_enviada(bigint)', 'public.radar_musica_para_ouvir(bigint)',
    'public.radar_musica_editar(bigint, text, text, text, text, boolean, text, text)', 'public.radar_musica_ativar(bigint, boolean)'] loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function public.radar_musica_criar(text, text, text, text, boolean, text, text, text, int, numeric) to authenticated;
grant execute on function public.radar_musica_para_envio(bigint) to authenticated;
grant execute on function public.radar_musica_enviada(bigint) to authenticated;
grant execute on function public.radar_musica_para_ouvir(bigint) to authenticated;
grant execute on function public.radar_musica_editar(bigint, text, text, text, text, boolean, text, text) to authenticated;
grant execute on function public.radar_musica_ativar(bigint, boolean) to authenticated;

commit;

-- EVIDÊNCIA: a tabela com RLS ligada e a política de leitura
select c.relname as tabela, c.relrowsecurity as rls,
       (select count(*) from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname) as politicas
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relname = 'radar_musicas';
