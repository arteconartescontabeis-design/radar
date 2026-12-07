-- Radar Artecon — migração v0.153.0: a Arte das notícias gravada no banco (antes ficava só na tela de quem escolheu).
-- O formato (foto única, carrossel ou reel), o molde e as cores, os textos ajustados para a arte e as opções do reel, escolhidos no
-- bloco Arte do assunto, ficam em radar_conteudos.arte: valem depois de recarregar, em outro aparelho e para os outros usuários.
-- Aditiva e idempotente (pode rodar de novo): uma coluna nova e duas funções de gatilho trocadas (create or replace); nada é apagado.
-- O banco segue registrado como v0.50.0 (rodar o radar-setup-v0.50.0.sql tem o mesmo efeito). Reversão: sql/radar-arte-reversao.sql.

begin;

-- 1) a coluna
-- v0.153.0: a ARTE da notícia escolhida no bloco Arte (passo 3): o formato (foto única, carrossel ou reel), o molde e as cores, os
-- textos ajustados para a arte e as opções do reel. É escolha visual da equipe, não o texto: gravá-la não muda a data do conteúdo
-- (radar_fn_atualizado_em), não derruba aprovação nem autorização e não vai para a trilha (radar_fn_auditar). O que vai ao ar
-- continua sendo o que o administrador autoriza (as lâminas conferidas na autorização). '{}' = nada escolhido (o padrão do Radar).
alter table public.radar_conteudos add column if not exists arte jsonb not null default '{}'::jsonb;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'radar_conteudos_arte') then
    alter table public.radar_conteudos add constraint radar_conteudos_arte
      check (jsonb_typeof(arte) = 'object' and length(arte::text) <= 20000);
  end if;
end $$;

-- 2) gravar a arte não muda a data do conteúdo (a trava "alterado em outra tela" do texto continua valendo só para o texto)
create or replace function public.radar_fn_atualizado_em() returns trigger
language plpgsql set search_path = public as $$
begin
  -- marcar ou desmarcar "não vai ao site" não é alteração do texto: a data do conteúdo não muda
  -- v0.20.0: gravar o kit das redes (kit_ia) também não: a data é a versão do texto que foi visto e autorizado
  -- v0.24.0: nem a Conferência das Diretrizes (ela é presa à versão do texto, não à data)
  -- v0.153.0: nem a arte escolhida no bloco Arte (o formato, o molde, as cores, os textos da arte e o reel)
  if tg_table_name = 'radar_conteudos'
     and (to_jsonb(new) - array['fora_do_site','kit_ia','conferencia','arte']) = (to_jsonb(old) - array['fora_do_site','kit_ia','conferencia','arte']) then
    new.atualizado_em := old.atualizado_em;
    return new;
  end if;
  -- v0.21.0: na peça da Pauta, gravar só a sugestão da IA (ia) também não muda a versão que a tela abriu
  if tg_table_name = 'radar_pauta_pecas' and (to_jsonb(new) - 'ia') = (to_jsonb(old) - 'ia') then
    new.atualizado_em := old.atualizado_em;
    return new;
  end if;
  -- v0.109.0: marcar/desmarcar "⏳ Preparando com IA" (preparando_ia_em) é só um aviso da tela, não edição do assunto:
  -- a data não muda (senão o item saltaria na lista ordenada por atualizado_em a cada preparo)
  if tg_table_name = 'radar_assuntos' and (to_jsonb(new) - 'preparando_ia_em') = (to_jsonb(old) - 'preparando_ia_em') then
    new.atualizado_em := old.atualizado_em;
    return new;
  end if;
  new.atualizado_em := now();
  return new;
end $$;

-- 3) nem vai para a trilha de auditoria (Histórico): é escolha de tela, como o aviso "Preparando com IA"
create or replace function public.radar_fn_auditar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_reg jsonb;
  v_tira text[] := case tg_table_name
                     when 'radar_redes_envios' then array['imagem']
                     when 'radar_pauta_pecas'  then array['ia','assunto','objetivo','observacao','quem_aparece']
                     when 'radar_pessoas'      then array['nome','nome_na_peca','crc','area','cpf']   -- v0.46.0: + cpf
                     when 'radar_videos'       then array['relatorio','fala_roteiro','ajustes','cartela_linhas']
                     when 'radar_conteudos'    then array['arte']                                      -- v0.153.0
                     else array[]::text[] end;
begin
  if tg_op = 'DELETE' then v_reg := to_jsonb(old); else v_reg := to_jsonb(new); end if;
  -- v0.109.0: preparando_ia_em (o aviso "⏳ Preparando com IA") é marca de tela, não decisão de ninguém — fora da trilha
  -- v0.153.0: a arte escolhida no bloco Arte da notícia (radar_conteudos.arte) também é escolha de tela — fora da trilha
  if tg_op = 'UPDATE'
     and (to_jsonb(old) - array['ultimo_sucesso_em','ultima_falha_em','ultimo_erro','falhas_consecutivas','atualizado_em','preparando_ia_em','arte'])
       = (to_jsonb(new) - array['ultimo_sucesso_em','ultima_falha_em','ultimo_erro','falhas_consecutivas','atualizado_em','preparando_ia_em','arte']) then
    return new;
  end if;
  if tg_op = 'UPDATE' and tg_table_name in ('radar_redes_envios','radar_pauta_pecas','radar_pessoas','radar_videos')
     and (to_jsonb(old) - v_tira - array['atualizado_em','disparos','disparado_em','pego_em','tentativas','rodada','palavras_tentativa','fila_em','reservas','retentar_em'])
       = (to_jsonb(new) - v_tira - array['atualizado_em','disparos','disparado_em','pego_em','tentativas','rodada','palavras_tentativa','fila_em','reservas','retentar_em']) then
    return new;
  end if;
  insert into public.radar_auditoria (tabela, registro_id, acao, usuario, antes, depois)
  values (tg_table_name,
          coalesce(v_reg->>'id', v_reg->>'user_id', v_reg->>'slug', v_reg->>'chave', '?'),
          tg_op, auth.uid(),
          case when tg_op <> 'INSERT' then to_jsonb(old) - v_tira end,
          case when tg_op <> 'DELETE' then to_jsonb(new) - v_tira end);
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;

commit;

-- EVIDÊNCIA: as três linhas devem dizer true.
select 'coluna arte em radar_conteudos' as item,
       (exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'radar_conteudos' and column_name = 'arte'))::text as valor
union all
select 'a data do conteúdo ignora a arte', (position('''arte''' in pg_get_functiondef('public.radar_fn_atualizado_em()'::regprocedure)) > 0)::text
union all
select 'a trilha ignora a arte', (position('''arte''' in pg_get_functiondef('public.radar_fn_auditar()'::regprocedure)) > 0)::text;
