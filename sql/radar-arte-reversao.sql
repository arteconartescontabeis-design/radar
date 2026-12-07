-- Radar Artecon — reversão da v0.153.0 (a Arte das notícias no banco): volta as duas funções de gatilho ao que eram e tira a coluna
-- radar_conteudos.arte. ATENÇÃO: apaga as escolhas de Arte gravadas (formato, molde, cores, textos da arte e reel). Rode só se for
-- voltar a tela para a v0.152.0 (a tela v0.153.0 sem a coluna funciona como antes: a escolha fica só na tela).

begin;

create or replace function public.radar_fn_atualizado_em() returns trigger
language plpgsql set search_path = public as $$
begin
  -- marcar ou desmarcar "não vai ao site" não é alteração do texto: a data do conteúdo não muda
  -- v0.20.0: gravar o kit das redes (kit_ia) também não: a data é a versão do texto que foi visto e autorizado
  -- v0.24.0: nem a Conferência das Diretrizes (ela é presa à versão do texto, não à data)
  if tg_table_name = 'radar_conteudos'
     and (to_jsonb(new) - array['fora_do_site','kit_ia','conferencia']) = (to_jsonb(old) - array['fora_do_site','kit_ia','conferencia']) then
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

create or replace function public.radar_fn_auditar() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_reg jsonb;
  v_tira text[] := case tg_table_name
                     when 'radar_redes_envios' then array['imagem']
                     when 'radar_pauta_pecas'  then array['ia','assunto','objetivo','observacao','quem_aparece']
                     when 'radar_pessoas'      then array['nome','nome_na_peca','crc','area','cpf']   -- v0.46.0: + cpf
                     when 'radar_videos'       then array['relatorio','fala_roteiro','ajustes','cartela_linhas']
                     else array[]::text[] end;
begin
  if tg_op = 'DELETE' then v_reg := to_jsonb(old); else v_reg := to_jsonb(new); end if;
  -- v0.109.0: preparando_ia_em (o aviso "⏳ Preparando com IA") é marca de tela, não decisão de ninguém — fora da trilha
  if tg_op = 'UPDATE'
     and (to_jsonb(old) - array['ultimo_sucesso_em','ultima_falha_em','ultimo_erro','falhas_consecutivas','atualizado_em','preparando_ia_em'])
       = (to_jsonb(new) - array['ultimo_sucesso_em','ultima_falha_em','ultimo_erro','falhas_consecutivas','atualizado_em','preparando_ia_em']) then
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

alter table public.radar_conteudos drop constraint if exists radar_conteudos_arte;
alter table public.radar_conteudos drop column if exists arte;

commit;
