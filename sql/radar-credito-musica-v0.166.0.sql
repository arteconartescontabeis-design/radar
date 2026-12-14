-- Radar Artecon — migração v0.166.0: o CRÉDITO DA MÚSICA DO REEL NA LEGENDA.
-- O reel montado no molde com uma música da biblioteca cuja licença exige crédito (radar_musicas.exige_credito) só fica pronto e só é
-- aprovado com o texto do crédito (radar_musicas.credito, como está na biblioteca) em cada legenda que vai ao ar. A música é a que está
-- no vídeo vivo da peça (relatorio.molde.musica: a que o robô gravou; sem o MP3, o robô monta sem música e o crédito não é pedido).
-- O crédito em si não passa pelas travas de número e de nome (ex.: "CC BY 4.0" não é número a conferir). A tela da peça ganha o botão
-- "Acrescentar o crédito da música às legendas" (o texto entra no fim de cada legenda; quem salva é a pessoa).
-- Aditiva e idempotente (pode rodar de novo): uma função redefinida (radar_pauta_problemas, o resto igual); nenhuma tabela muda; nada
-- é apagado. O banco segue registrado como v0.50.0 (rodar o radar-setup-v0.50.0.sql tem o mesmo efeito). Reversão:
-- sql/radar-credito-musica-reversao.sql.

begin;

create or replace function public.radar_pauta_problemas(p_peca bigint, p_canais text[], p_data date) returns text[]
language plpgsql stable set search_path = public as $$
declare
  p          public.radar_pauta_pecas%rowtype;
  v          text[] := '{}';
  v_canais   text[];
  v_canal    text;
  v_leg      text;
  v_textos   text[] := '{}';     -- o que vai ao ar, cada campo à parte (legendas, chamada, apoio, roteiro e cada cartão)
  v_tudo     text;
  v_lista    text[] := '{}';     -- na Agenda da semana em Imagem 4:5, a lista desenhada na lâmina (a informação de cada conferida)
  v_ar       text;               -- tudo o que vai ao ar: v_tudo e a lista da lâmina
  v_cmp      text;               -- v_ar para achar nome: em NFC e sem acento, com a maiúscula (radar_pauta_sem_acento)
  v_num      text;               -- v_tudo para contar os números (o roteiro sem as marcações de tempo)
  v_base     text;
  v_x        text;
  v_i        bigint;
  v_item     jsonb;
  v_pe       public.radar_pessoas%rowtype;
  v_vid      public.radar_videos%rowtype;    -- v0.22.0: o vídeo vivo do reel
  v_cred     text := '';         -- v0.166.0: o crédito que a licença da música do vídeo exige na legenda ('' sem música ou sem crédito)
  v_marcadas text[];             -- os nomes das pessoas marcadas, sem acento (o xará que não está marcado não é acusado por eles)
  v_forma    text;
  v_n        text;
  -- começo e fim de palavra, com acento, sem depender do idioma do servidor
  b constant text := '(?<![A-Za-zÀ-ÿ0-9])';
  e constant text := '(?![A-Za-zÀ-ÿ0-9])';
  v_contador text := b || public.radar_rx_termo('contador') || '(?:[aA]|\([aA]\))?' || e;
  v_tecnico  text := b || public.radar_rx_termo('tecnic') || '(?:[oO]\([aA]\)|[oaOA])' || e;
  v_espec    text := b || public.radar_rx_termo('especialista') || '[sS]?' || e;
begin
  select * into p from public.radar_pauta_pecas where id = p_peca;
  if p.id is null then return array['Peça não encontrada.']; end if;
  select coalesce(array_agg(distinct c), '{}') into v_canais from unnest(coalesce(p_canais, '{}')) c;
  -- 1. tipo e formato
  if p.tipo = 'noticia' then v := array_append(v, 'Dia de notícia: publique por Assuntos ou Publicações'); end if;
  if p.tipo = 'sem_post' or p.formato in ('story','nenhum') then v := array_append(v, 'Sem publicação pela Pauta nesta versão'); end if;
  if p.tipo = 'quem_cuida' and cardinality(p.pessoas) = 0 then v := array_append(v, 'Quem cuida: marque a pessoa em Quem aparece'); end if;
  if p.formato = 'foto' and cardinality(p.fotos) = 0 then v := array_append(v, 'Foto: envie a foto da peça'); end if;
  if p.formato = 'carrossel_fotos' and cardinality(p.fotos) not between 2 and 10 then
    v := array_append(v, 'Carrossel de fotos: envie de 2 a 10 fotos');
  end if;
  -- no carrossel de fotos, o cartão vai na lâmina da foto da mesma ordem: o que passa do número de fotos não aparece em lâmina nenhuma
  if p.formato = 'carrossel_fotos' and cardinality(p.fotos) > 0 and jsonb_array_length(p.cartoes) > cardinality(p.fotos) then
    v := array_append(v, format('Carrossel de fotos: o cartão nº %s não tem foto (a peça tem %s): tire o cartão ou envie mais uma foto',
                                cardinality(p.fotos) + 1, cardinality(p.fotos)));
  end if;
  if p.formato = 'carrossel' and jsonb_array_length(p.cartoes) not between 2 and 9 then
    v := array_append(v, 'Carrossel: escreva de 2 a 9 cartões');
  end if;
  if p.formato = 'reel' and btrim(p.roteiro) = '' then v := array_append(v, 'Reel: cole o roteiro'); end if;
  -- v0.22.0: o reel só fica pronto (e só é aprovado) com o vídeo corrigido pronto e em dia com a peça
  if p.formato = 'reel' then
    v_x := public.radar_video_pendencia(p.id);
    if v_x is not null then v := array_append(v, v_x); end if;
  end if;
  if p.tipo = 'agenda' and jsonb_array_length(p.conferidas) = 0 then
    v := array_append(v, 'Agenda da semana: calcule a agenda e confira as datas (Informações conferidas)');
  end if;
  for v_item, v_i in select c, o from jsonb_array_elements(p.cartoes) with ordinality t(c, o) loop
    if jsonb_typeof(v_item) is distinct from 'object' or coalesce(jsonb_typeof(v_item->'titulo'), 'string') not in ('string','null')
       or coalesce(jsonb_typeof(v_item->'texto'), 'string') not in ('string','null') then
      v := array_append(v, 'Cartão nº ' || v_i || ': título e texto em formato inválido');
    end if;
  end loop;
  -- v0.166.0: a música que está no vídeo vivo do reel (a do molde que o robô gravou: relatorio.molde.musica, null quando o MP3 não
  -- estava disponível) com a licença que exige crédito: o texto do crédito, como está na biblioteca, tem de estar em cada legenda
  if p.formato = 'reel' then
    select coalesce(btrim(m.credito), '') into v_cred
      from (select x.relatorio from public.radar_videos x
             where x.peca_id = p.id and x.situacao in ('pronto','regravar') order by x.versao desc limit 1) vv
      join public.radar_musicas m on jsonb_typeof(vv.relatorio->'molde'->'musica') = 'number'
                                 and (vv.relatorio->'molde'->>'musica') ~ '^[1-9][0-9]{0,9}$'
                                 and m.id = (vv.relatorio->'molde'->>'musica')::bigint
     where m.exige_credito;
    v_cred := coalesce(v_cred, '');
  end if;
  -- 2. canais e legendas; 3. identificação legal em cada legenda
  if cardinality(v_canais) = 0 then v := array_append(v, 'Escolha ao menos um canal (escreva a legenda do Instagram ou do Facebook)'); end if;
  foreach v_canal in array v_canais loop
    if v_canal not in ('instagram','facebook') then v := array_append(v, 'Canal desconhecido'); continue; end if;
    v_leg := case v_canal when 'instagram' then p.legenda_instagram else p.legenda_facebook end;
    if length(btrim(v_leg)) not between 10 and 2200 then
      v := array_append(v, 'Legenda do ' || initcap(v_canal) || ': de 10 a 2.200 caracteres');
    end if;
    v_x := public.radar_pauta_identificacao_falta(v_leg);
    if v_x like 'Identificação legal incompleta%' then
      if not v_x = any(v) then v := array_append(v, v_x); end if;
    elsif v_x is not null then
      v := array_append(v, 'Legenda do ' || initcap(v_canal) || ': ' || v_x);
    end if;
    -- v0.166.0: o crédito da música; ele mesmo não passa pelas travas de número e de nome (é o texto da licença, não um fato da peça)
    if v_cred <> '' then
      if strpos(v_leg, v_cred) = 0 then
        v := array_append(v, 'Legenda do ' || initcap(v_canal) || ': falta o crédito da música do vídeo, que a licença exige: “' || v_cred
                             || '” (use “Acrescentar o crédito da música às legendas”)');
      end if;
      v_leg := replace(v_leg, v_cred, ' ');
    end if;
    v_textos := array_append(v_textos, v_leg);
  end loop;
  v_textos := v_textos || array[p.chamada, p.apoio]
              || coalesce((select array_agg(concat_ws(E'\n', c->>'titulo', c->>'texto') order by o)
                             from jsonb_array_elements(p.cartoes) with ordinality t(c, o) where jsonb_typeof(c) = 'object'), '{}');
  -- v0.22.0: o que o vídeo do reel leva ao ar — a fala (o texto final da legenda gravada), o texto do gancho gravado de 0 a 3 s (a cópia
  -- da chamada no envio, que pode ser diferente da chamada de hoje), as linhas da cartela e o texto extra dela que o robô gravou (o do
  -- relatório; o das Configurações só no relatório sem ele) — passa pelas mesmas travas do resto: boletim pago, números, nomes,
  -- marcadores e "contador" sem registro. É o texto que está no vídeo, e não o da peça ou das Configurações de hoje
  if p.formato = 'reel' then
    select * into v_vid from public.radar_videos
     where peca_id = p.id and situacao in ('pronto','regravar') order by versao desc limit 1;
    if v_vid.id is not null then
      v_textos := v_textos || array[coalesce(v_vid.relatorio->>'texto_final', ''), array_to_string(v_vid.cartela_linhas, E'\n'),
                                    case when v_vid.relatorio ? 'cartela_extra' then coalesce(v_vid.relatorio->>'cartela_extra', '')
                                         else public.radar_video_cfg_texto('cartela_extra') end,
                                    case when v_vid.ajustes->'sem_gancho' is distinct from 'true'::jsonb then coalesce(v_vid.gancho, '') else '' end];
    end if;
  end if;
  -- os números, sem os do marcador entre chaves ({PESSOA2}: a trava do marcador já pega) e, no roteiro do reel, sem as marcações da
  -- gravação ("0 a 3 s", "cerca de 44 segundos", "0:15", "110 palavras"): o tempo de cada cena não é fato que vai ao ar
  v_num := regexp_replace(array_to_string(v_textos, E'\n') || E'\n'
             || regexp_replace(p.roteiro, '[0-9]{1,2}:[0-9]{2}(?::[0-9]{2})?|(?<![0-9.,])[0-9]+(?:,[0-9]+)?(?:[[:blank:]]*(?:a|até|–|-)[[:blank:]]*[0-9]+(?:,[0-9]+)?)?'
                                       '[[:blank:]]*(?:s|seg|segundos?|palavras)(?![A-Za-zÀ-ÿ0-9])', ' ', 'gi'),
             '\{[^{}\n]{1,120}\}', ' ', 'g');
  v_textos := array_append(v_textos, p.roteiro);
  v_tudo := array_to_string(v_textos, E'\n');
  -- a Agenda da semana em Imagem 4:5 desenha na lâmina a informação de cada conferida (laminasPeca, em radar-pauta.js): a lista vai
  -- ao ar e passa pelas mesmas travas de marca, de chaves e de nome (os números dela são a própria base)
  if p.tipo = 'agenda' and p.formato = 'imagem' then
    v_lista := coalesce((select array_agg(c->>'informacao' order by o) from jsonb_array_elements(p.conferidas) with ordinality t(c, o)
                          where jsonb_typeof(c) = 'object' and jsonb_typeof(c->'informacao') = 'string'), '{}');
  end if;
  v_ar := array_to_string(array_append(v_lista, v_tudo), E'\n');
  v_cmp := public.radar_pauta_sem_acento(v_ar);
  -- 4. marcas: [VERIFICAR …], {confirmar …} (a IA marca o fato que não está nas informações conferidas) e qualquer outro marcador
  --    dos modelos do plano entre chaves ({formação}, {ano de entrada}, {PESSOA2}…), que iria ao ar escrito assim
  v_x := public.radar_marcas_verificar(v_ar);
  if v_x is not null then v := array_append(v, regexp_replace(v_x, '^RADAR139: ', '')); end if;
  if v_ar ~* '\{\s*confirmar[^}]*\}' then
    v := array_append(v, 'Há {confirmar …} no texto: troque pela informação conferida (ou tire o trecho)');
  end if;
  if regexp_replace(v_ar, '\{\s*confirmar[^}]*\}', ' ', 'gi') ~ '\{[^{}\n]{1,120}\}' then
    v := array_append(v, 'Há marcador do modelo entre chaves ({…}): troque pelo texto ou tire');
  end if;
  -- "(conferir)": a marca de que falta conferir (no texto colado, ou na fonte escrita à mão) não vai ao ar
  if v_tudo ~* '\(\s*conferir\s*\)' then
    v := array_append(v, 'Há “(conferir)” no texto: confira na fonte oficial e tire a marca');
  end if;
  -- 5. informações conferidas: informação e fonte, e a fonte nunca é o boletim pago
  for v_item, v_i in select c, o from jsonb_array_elements(p.conferidas) with ordinality t(c, o) loop
    if jsonb_typeof(v_item) is distinct from 'object' or jsonb_typeof(v_item->'informacao') is distinct from 'string'
       or jsonb_typeof(v_item->'fonte') is distinct from 'string'
       or length(btrim(v_item->>'informacao')) not between 1 and 300 or length(btrim(v_item->>'fonte')) not between 1 and 300 then
      v := array_append(v, 'Informação conferida nº ' || v_i || ': escreva a informação e a fonte (até 300 caracteres cada)');
    elsif (v_item->>'fonte') ~* '\mITC\M|itcnet|i\.t\.c\.|boletim pago' then
      v := array_append(v, 'Informação conferida nº ' || v_i || ': use a fonte oficial (o boletim pago da ITC não é fonte)');
    elsif concat_ws(E'\n', v_item->>'informacao', v_item->>'fonte') ~* '\(\s*conferir\s*\)' then
      v := array_append(v, 'Informação conferida nº ' || v_i || ': troque “(conferir)” pela fonte oficial em que a informação foi conferida');
    end if;
  end loop;
  -- a base dos números: as informações conferidas e o registro no CRC das pessoas marcadas ("Ana, contadora · CRC-SC 012345")
  v_base := concat_ws(E'\n', (select string_agg(concat_ws(E'\n', c->>'informacao', c->>'fonte'), E'\n')
                                from jsonb_array_elements(p.conferidas) c where jsonb_typeof(c) = 'object'),
                      (select string_agg(pe.crc, E'\n') from public.radar_pessoas pe where pe.id = any(p.pessoas)));
  -- 6. boletim pago: só sim ou não (o trecho não aparece)
  if public.radar_pauta_copia_paga(v_textos || coalesce((select array_agg(c->>'informacao') from jsonb_array_elements(p.conferidas) c
                                                          where jsonb_typeof(c) = 'object'), '{}')) then
    v := array_append(v, 'Há frase igual à do boletim pago (ITC): reescreva com palavras próprias');
  end if;
  -- 7. números que não estão nas informações conferidas (como estão escritos no texto)
  v_x := array_to_string(public.radar_pauta_numeros_fora(v_num, v_base), ', ');
  if v_x <> '' then
    v := array_append(v, 'Números que não estão nas informações conferidas: ' || v_x || '. Acrescente cada um em Informações conferidas, com a fonte (ou tire do texto)');
  end if;
  -- 8. o termo de cada pessoa marcada, em cada canal, no dia da peça (v0.22.0: no reel, também a que estava marcada quando o vídeo foi
  --    gravado e foi desmarcada depois: ela continua no vídeo; v0.28.0: o(a) sócio(a) da Artecon passa por radar_pauta_termo_ok)
  foreach v_i in array p.pessoas || array(select x from unnest(coalesce(v_vid.pessoas, '{}')) x where not x = any(p.pessoas)) loop
    select * into v_pe from public.radar_pessoas where id = v_i;
    foreach v_canal in array v_canais loop
      continue when v_canal not in ('instagram','facebook');
      v_x := public.radar_pauta_termo_ok(v_i, p.tipo, v_canal, p_data);
      if v_x is not null then
        v_x := '“' || coalesce(v_pe.nome_na_peca, 'pessoa nº ' || v_i) || '” (' || initcap(v_canal) || '): ' || v_x;
        if not v_x = any(v) then v := array_append(v, v_x); end if;
      end if;
    end loop;
  end loop;
  -- 9. nome no texto: de toda pessoa, ativa ou não (palavra inteira, com a maiúscula, sem diferença de acento nem de NFC/NFD, e
  --    também em caixa alta: radar_pauta_rx_nome no texto sem acento)
  select coalesce(array_agg(distinct public.radar_pauta_sem_acento(x)), '{}') into v_marcadas
    from public.radar_pessoas pe
         cross join lateral unnest(array[btrim(pe.nome_na_peca), btrim(pe.nome), split_part(btrim(pe.nome), ' ', 1)]) x
   where pe.id = any(p.pessoas);
  for v_pe in select * from public.radar_pessoas order by id loop
    if v_pe.id = any(p.pessoas) then
      -- marcada: a palavra do nome completo (com maiúscula e 3 letras ou mais) que o termo não autoriza é sobrenome a tirar. v0.28.0:
      -- sócio(a) da Artecon (maior de idade) não tem termo: o recado fala do "Nome na peça" do cadastro (a regra é a mesma)
      if exists (select 1 from regexp_split_to_table(btrim(v_pe.nome), '\s+') w
                  where length(w) >= 3 and w ~ '^[A-ZÀ-Ý]'
                    and not public.radar_pauta_sem_acento(w) = any(regexp_split_to_array(public.radar_pauta_sem_acento(btrim(v_pe.nome_na_peca)), '\s+'))
                    and v_cmp ~ public.radar_pauta_rx_nome(w)) then
        v := array_append(v, case when v_pe.socio and not v_pe.menor
          then 'O “Nome na peça” do(a) sócio(a) é só “' || btrim(v_pe.nome_na_peca) || '”: tire o sobrenome (ou mude o Nome na peça em Pessoas e termos)'
          else 'O termo autoriza só “' || btrim(v_pe.nome_na_peca) || '”: tire o sobrenome' end);
      end if;
    else
      for v_forma in select x from unnest(array[btrim(v_pe.nome_na_peca), btrim(v_pe.nome),
                                                case when length(split_part(btrim(v_pe.nome), ' ', 1)) >= 3 then split_part(btrim(v_pe.nome), ' ', 1) end]) x
                      where x is not null and not public.radar_pauta_sem_acento(x) = any(v_marcadas) loop
        if v_cmp ~ public.radar_pauta_rx_nome(v_forma) then
          v := array_append(v, '“' || v_forma || '” aparece no texto e não está marcada em Quem aparece');
          exit;
        end if;
      end loop;
    end if;
    -- 10. "contador(a)", "técnico(a)" e "especialista" a até uns 40 caracteres do nome na peça, conforme o registro da pessoa (o
    --     nome sem diferença de maiúscula: a palavra vizinha já evita confundir com uma palavra comum)
    v_n := public.radar_pauta_rx_nome(v_pe.nome_na_peca);
    continue when not v_cmp ~* v_n;
    if v_pe.categoria = ''
       and v_cmp ~* ('(?:' || v_n || ')[^\n]{0,40}(?:' || v_contador || '|' || v_tecnico || ')|(?:' || v_contador || '|' || v_tecnico || ')[^\n]{0,40}(?:' || v_n || ')') then
      v := array_append(v, '“' || btrim(v_pe.nome_na_peca) || '” não tem registro no CRC (Pauta → Pessoas e termos): não chame de contador(a) nem de técnico(a)');
    end if;
    if v_pe.categoria in ('tecnico','tecnica')
       and v_cmp ~* ('(?:' || v_n || ')[^\n]{0,40}(?:' || v_contador || ')|(?:' || v_contador || ')[^\n]{0,40}(?:' || v_n || ')') then
      v := array_append(v, '“' || btrim(v_pe.nome_na_peca) || '” é técnico(a) em contabilidade: não chame de contador(a)');
    end if;
    if v_cmp ~* ('(?:' || v_n || ')[^\n]{0,40}(?:' || v_espec || ')|(?:' || v_espec || ')[^\n]{0,40}(?:' || v_n || ')') then
      v := array_append(v, '“especialista” perto de “' || btrim(v_pe.nome_na_peca) || '”: não há título de especialista registrado, tire a palavra');
    end if;
  end loop;
  return v;
end $$;

revoke all on function public.radar_pauta_problemas(bigint, text[], date) from public, anon, authenticated, service_role;

commit;

-- A evidência: a função com a regra do crédito
select proname, position('v_cred' in prosrc) > 0 as com_credito from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and proname = 'radar_pauta_problemas';
