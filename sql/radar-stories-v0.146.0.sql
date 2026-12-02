-- Radar Artecon — migração v0.146.0: o Story animado na Pauta (os 24 moldes de radar-stories.js).
-- Aditiva e idempotente (pode rodar de novo). O banco segue registrado como v0.50.0 (rodar o radar-setup-v0.50.0.sql tem o mesmo efeito).
-- Reversão: sql/radar-stories-reversao.sql.

-- 1) a coluna do Story: o molde, os campos, as cores, a animação e as fotos do acervo escolhidas ({} = sem Story montado)
-- v0.146.0: o Story animado da peça (radar-stories.js): o molde, os campos, as cores, a animação e as fotos do acervo escolhidas
-- ({} = sem Story montado). É o que vai ao ar na peça de formato "story": mudou, muda a versao_publicavel (como os textos).
alter table public.radar_pauta_pecas add column if not exists story jsonb not null default '{}'
  constraint radar_pauta_pecas_story_check check (jsonb_typeof(story) = 'object' and length(story::text) <= 20000);

-- 2) o gatilho da peça: mudar o Story é mudar o que vai ao ar (versao_publicavel nova, a liberação do administrador cai, e a peça
--    planejada ou pronta vai para a produção; na aprovada ou cancelada, a trava de sempre)
create or replace function public.radar_fn_pauta_peca() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_funcao boolean := coalesce(current_setting('radar.pauta', true), '') = '1';
  v_mudou  boolean := false;      -- mudou o que vai ao ar
  v_novas  bigint[];              -- as pessoas acrescentadas agora
begin
  if tg_op = 'INSERT' then
    -- toda peça nasce planejada, sem aprovação, sem lâminas e sem registro (vale também para a importação)
    new.situacao := 'planejada';
    new.aprovado_por := null; new.aprovado_em := null; new.aprovado_modo := null; new.aprovado_conferencias := '{}';
    new.aprovado_canais := '{}'; new.manual_desfeita_em := null;
    new.artes := '{}'; new.arte_identificacao := null; new.link_instagram := null; new.link_facebook := null;
    new.publicado_manual_em := null; new.publicado_manual_por := null;
    new.video_id := null; new.video_sha256 := null;                                    -- v0.22.0: só a aprovação amarra o vídeo
    new.liberacao := null;                                                             -- v0.120.0: nasce sem liberação do administrador
    new.versao_publicavel := now(); new.criado_por := auth.uid(); new.criado_em := now();
    v_novas := new.pessoas;
  else
    new.criado_por := public.radar_manter_usuario(old.criado_por, new.criado_por);
    new.criado_em  := old.criado_em;
    -- v0.64.0: "data" saiu daqui — mudar o dia não é mexer no que vai ao ar (a Conferência continua valendo)
    v_mudou := new.tipo is distinct from old.tipo or new.formato is distinct from old.formato
            or new.chamada is distinct from old.chamada or new.apoio is distinct from old.apoio or new.cartoes is distinct from old.cartoes
            or new.roteiro is distinct from old.roteiro or new.legenda_instagram is distinct from old.legenda_instagram
            or new.legenda_facebook is distinct from old.legenda_facebook or new.fotos is distinct from old.fotos
            or new.pessoas is distinct from old.pessoas or new.conferidas is distinct from old.conferidas
            or new.story is distinct from old.story;                       -- v0.146.0: o Story animado
    if not v_funcao then
      -- o que só as funções mudam fica como estava (quem aprovou ou registrou só vira nulo se o usuário foi excluído)
      new.aprovado_por := public.radar_manter_usuario(old.aprovado_por, new.aprovado_por);
      new.aprovado_em := old.aprovado_em; new.aprovado_modo := old.aprovado_modo; new.aprovado_conferencias := old.aprovado_conferencias;
      new.aprovado_canais := old.aprovado_canais; new.manual_desfeita_em := old.manual_desfeita_em;
      new.artes := old.artes; new.arte_identificacao := old.arte_identificacao;
      new.video_id := old.video_id; new.video_sha256 := old.video_sha256;            -- v0.22.0
      new.link_instagram := old.link_instagram; new.link_facebook := old.link_facebook;
      new.publicado_manual_em := old.publicado_manual_em;
      new.publicado_manual_por := public.radar_manter_usuario(old.publicado_manual_por, new.publicado_manual_por);
      new.versao_publicavel := old.versao_publicavel;
      if old.situacao = 'aprovada' then
        -- v0.64.0: a data entra na trava por extenso (o dia da aprovada muda só por radar_pauta_mudar_data)
        if v_mudou or new.data is distinct from old.data or new.hora is distinct from old.hora or new.situacao is distinct from old.situacao then
          raise exception 'RADAR162: a peça está aprovada: para mudar, use Desfazer aprovação (o administrador pode mudar só o dia em "Mudar o dia e a hora")' using errcode = 'P0001';
        end if;
      elsif old.situacao = 'cancelada' then
        if v_mudou or new.data is distinct from old.data or new.hora is distinct from old.hora then
          raise exception 'RADAR162: a peça está cancelada: para mudar, use Reabrir' using errcode = 'P0001';
        end if;
        if new.situacao not in ('cancelada','planejada') then
          raise exception 'RADAR159: a peça cancelada só volta a planejada (Reabrir)' using errcode = 'P0001';
        end if;
      elsif new.situacao is distinct from old.situacao
            and not (new.situacao = 'cancelada' or (old.situacao = 'pronta' and new.situacao = 'em_producao')) then
        raise exception 'RADAR159: esta mudança de situação só é feita pelos botões da Pauta (Salvar e marcar como pronta, Aprovar)'
          using errcode = 'P0001';
      elsif v_mudou and new.situacao in ('planejada','pronta') then
        new.situacao := 'em_producao';            -- mexeu no que vai ao ar: vai (ou volta) para a produção
      end if;
    end if;
    if v_mudou then
      new.versao_publicavel := now();
      new.liberacao := null;                           -- v0.120.0: mudou o que vai ao ar: a liberação do administrador não vale mais
    end if;
    v_novas := array(select x from unnest(new.pessoas) x where not x = any(old.pessoas));
  end if;
  -- pessoa e foto: nada repetido; a pessoa acrescentada está cadastrada e ativa (quem já estava fica, mesmo inativa); a foto existe
  if (select count(*) <> count(distinct x) from unnest(new.pessoas) x) or (select count(*) <> count(distinct x) from unnest(new.fotos) x)
     or (select count(*) <> count(distinct x) from unnest(new.artes) x) then
    raise exception 'RADAR176: pessoa ou foto repetida na peça' using errcode = 'P0001';
  end if;
  if exists (select 1 from unnest(v_novas) x where not exists (select 1 from public.radar_pessoas pe where pe.id = x and pe.ativo)) then
    raise exception 'RADAR176: pessoa que não está cadastrada (ou não está ativa) em Pauta → Pessoas e termos' using errcode = 'P0001';
  end if;
  if (tg_op = 'INSERT' or new.fotos is distinct from old.fotos)
     and exists (select 1 from unnest(new.fotos) x where not exists (select 1 from public.radar_imagens i where i.id = x)) then
    raise exception 'RADAR176: foto que não está mais no banco: envie de novo' using errcode = 'P0001';
  end if;
  return new;
end $$;
