-- Radar v0.151.0 — correções da varredura das funções Edge e do banco (rodar no Supabase → SQL Editor).
-- Idempotente (create or replace, drop ... if exists, revoke/grant, índice com guarda). NÃO apaga dados. O conteúdo abaixo é o MESMO
-- já incorporado em sql/radar-setup-v0.50.0.sql (a fonte dos testes); esta migração só o aplica a um banco já instalado.
-- Depois, republique as funções Edge radar-meta-webhook, radar-redes, radar-copia, radar-itc, radar-ia, radar-polir e
-- portal-provisionar (supabase functions deploy). A portal-provisionar passa a EXIGIR o segredo ORG_PERMITIDA (o id da organização
-- Artecon no núcleo): sem ele, recusa tudo.
--
-- (1) Resposta automática a comentário: o aviso da Meta reivindica o registro ('enviando') antes de responder (radar_respostas_receber),
--     como a fila; a agenda (só 'pendente') não o pega junto e a falha ao gravar o resultado não o devolve à fila. O preso em
--     'enviando' continua virando 'erro' em 15 min (radar_respostas_pendentes, sem reenviar).
-- (2) Nenhuma função radar_* executável por anon ou PUBLIC (radar_pauta_aprovar e radar_pauta_marcar_pronta, recriadas pela v0.120.0,
--     e radar_pauta_pessoas_conferir, da v0.102.0, ficaram com a concessão padrão do Supabase).
-- (3) O robô do site (service_role) só grava as colunas do andamento em radar_site_envios e só nas transições dele (gatilho).
-- (O índice único em radar_divulgacoes foi considerado e descartado: registrar de novo o MESMO link depois de atualizar o texto
--  é o caminho certo da tela — “Atualizar o site e registrar de novo”.)

begin;

-- (1) o aviso da Meta reivindica o registro antes de responder
create or replace function public.radar_respostas_receber(p_rede text, p_midia text, p_comentario text,
                                                          p_autor_id text, p_autor_nome text, p_texto text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_g   public.radar_respostas_gatilhos%rowtype;
  v_id  bigint;
  v_desc text := null;
begin
  if p_rede not in ('instagram', 'facebook') or coalesce(p_comentario, '') !~ '^[0-9][0-9_]{0,59}$' then
    return jsonb_build_object('acao', 'ignorado', 'motivo', 'pedido fora do formato');
  end if;
  select * into v_g from public.radar_respostas_gatilhos g where g.rede = p_rede and g.midia_id = p_midia and g.ativo;
  if v_g.id is null then
    return jsonb_build_object('acao', 'ignorado', 'motivo', 'sem gatilho ativo para a publicação');
  end if;
  -- a trava contra resposta em dobro: o mesmo comentário entra uma vez só
  insert into public.radar_respostas_registro (gatilho_id, rede, comentario_id, autor_id, autor_nome, texto_comentario, situacao)
  values (v_g.id, p_rede, p_comentario, left(coalesce(p_autor_id, ''), 40), left(coalesce(p_autor_nome, ''), 120),
          left(coalesce(p_texto, ''), 500), 'pendente')
  on conflict (rede, comentario_id) do nothing
  returning id into v_id;
  if v_id is null then
    return jsonb_build_object('acao', 'ignorado', 'motivo', 'comentário já tratado');
  end if;
  if coalesce(p_autor_id, '') <> '' and exists (select 1 from public.radar_respostas_contas c
                                                where c.rede = p_rede and c.ativo and c.conta_id = p_autor_id) then
    v_desc := 'comentário da própria conta';
  elsif position(public.radar_respostas_normalizar(v_g.palavra_chave) in public.radar_respostas_normalizar(p_texto)) = 0
        or public.radar_respostas_normalizar(v_g.palavra_chave) = '' then
    v_desc := 'sem a palavra-chave';
  elsif not (public.radar_respostas_cfg()->>'ligado')::boolean then
    v_desc := 'pausado (interruptor geral)';
  end if;
  if v_desc is not null then
    update public.radar_respostas_registro set situacao = 'descartado', motivo = v_desc where id = v_id;
    return jsonb_build_object('acao', 'descartado', 'registro', v_id, 'motivo', v_desc);
  end if;
  -- v0.151.0: o 'enviando' (reivindicado, ainda saindo na Meta) também conta no limite por hora, como na fila
  if (select count(*) from public.radar_respostas_registro r
      where r.gatilho_id = v_g.id
        and ((r.situacao = 'enviado' and r.enviado_em > now() - interval '1 hour') or r.situacao = 'enviando')) >= v_g.limite_hora then
    return jsonb_build_object('acao', 'pendente', 'registro', v_id, 'motivo', 'limite por hora: sai na hora seguinte');
  end if;
  -- v0.151.0: o aviso da Meta REIVINDICA o registro (pendente → enviando, enviado_em = agora) antes de a função responder, como a
  -- fila (radar_respostas_pendentes). Antes ele ficava 'pendente' enquanto a função falava com a Meta: a agenda (que só olha
  -- 'pendente') podia pegá-lo ao mesmo tempo, e uma falha ao gravar o resultado o devolvia à fila — resposta pública e privada em
  -- dobro. Se a função cair entre reivindicar e gravar o resultado, a fila o recupera para 'erro' em 15 min (sem reenviar).
  update public.radar_respostas_registro set situacao = 'enviando', enviado_em = now()
   where id = v_id and situacao = 'pendente';
  if not found then
    return jsonb_build_object('acao', 'ignorado', 'motivo', 'comentário já tratado');
  end if;
  return jsonb_build_object('acao', 'responder', 'registro', v_id, 'rede', p_rede, 'comentario_id', p_comentario,
                            'resposta_publica', v_g.resposta_publica, 'mensagem_privada', v_g.mensagem_privada,
                            'link', v_g.link_material);
end $$;

-- (2) funções: nada executável pelo visitante (anon) nem por PUBLIC
revoke all on function public.radar_pauta_pessoas_conferir(public.radar_pauta_pecas) from public, anon, authenticated, service_role;
revoke all on function public.radar_pauta_marcar_pronta(bigint, timestamptz, jsonb),
                       public.radar_pauta_aprovar(bigint, timestamptz, text[], text, bigint[], text, text[], text, jsonb) from public, anon;
grant execute on function public.radar_pauta_marcar_pronta(bigint, timestamptz, jsonb) to authenticated;
grant execute on function public.radar_pauta_aprovar(bigint, timestamptz, text[], text, bigint[], text, text[], text, jsonb) to authenticated;
-- e a mesma garantia para todas as radar_* (o setup faz o mesmo no fim): as concessões a authenticated e service_role ficam como estão
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as assinatura from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'radar\_%' loop
    execute format('revoke execute on function %s from public, anon', f.assinatura);
  end loop;
end $$;

-- (3) o robô do site: só as colunas do andamento e só as transições dele
revoke update on public.radar_site_envios from service_role;
grant update (situacao, erro, url, enviado_em, atualizado_em) on public.radar_site_envios to service_role;
create or replace function public.radar_fn_site_envio_robo() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user <> 'service_role' then
    return new;
  end if;
  if not ((old.situacao = 'autorizado' and new.situacao in ('enviando', 'cancelado', 'erro'))
          or (old.situacao = 'enviando' and new.situacao in ('enviando', 'publicado', 'erro'))) then
    raise exception 'RADAR430: o robô do site não muda a publicação de "%" para "%"', old.situacao, new.situacao using errcode = '42501';
  end if;
  if new.url is distinct from old.url and new.situacao <> 'publicado' then
    raise exception 'RADAR430: o robô do site só grava o link ao concluir a publicação' using errcode = '42501';
  end if;
  if new.enviado_em is distinct from old.enviado_em and not (old.situacao = 'autorizado' and new.situacao = 'enviando') then
    raise exception 'RADAR430: o robô do site só marca a hora do envio ao começar a enviar' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists radar_tg_site_envio_robo on public.radar_site_envios;
create trigger radar_tg_site_envio_robo before update on public.radar_site_envios
  for each row execute function public.radar_fn_site_envio_robo();
revoke all on function public.radar_fn_site_envio_robo() from public, anon, authenticated, service_role;


commit;

-- EVIDÊNCIA: as duas linhas devem dizer 0 e true.
select 'funcoes radar_* executaveis pelo anon' as item,
       count(*)::text as valor
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and p.proname like 'radar\_%' and has_function_privilege('anon', p.oid, 'execute')
union all
select 'gatilho do robô do site', (exists (select 1 from pg_trigger where tgname = 'radar_tg_site_envio_robo'))::text;
