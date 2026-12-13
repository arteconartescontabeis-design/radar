-- Radar Artecon — reversão da v0.164.0 (o reel com a gravação dentro do molde): volta radar_video_ajustes_falta e radar_video_ajustar
-- ao que eram na v0.163.0 e tira as funções novas. Tira também a escolha do molde dos vídeos que a tinham (radar_videos.ajustes.molde):
-- sem isso, o ajuste desses vídeos seria recusado ("ajuste desconhecido"). Os vídeos já montados no molde ficam como estão.
-- Rode só se for voltar o robô (RADAR_VIDEO_COMMIT) e a função radar-video para a v0.163.0.

begin;
update public.radar_videos set ajustes = ajustes - 'molde' where ajustes ? 'molde';

create or replace function public.radar_video_ajustes_falta(p jsonb) returns text
language plpgsql immutable set search_path = public as $$
declare
  k   text;
  x   jsonb;
  pal constant jsonb := public.radar_video_paleta();
begin
  if p is null or jsonb_typeof(p) <> 'object' or length(p::text) > 20000 then return 'os ajustes vão num objeto de até 20.000 caracteres'; end if;
  if exists (select 1 from jsonb_object_keys(p) c
              where c not in ('manter','transcricao_errou','aceitas','legenda','estilo','sem_gancho',
                              'cortar','inicio_q','fim_q','capa_q','legenda_tamanho','legenda_posicao','legenda_cor','cartela_extra','capa')) then
    return 'ajuste desconhecido';
  end if;
  -- (cada conferência só depois da forma: jsonb_array_elements e jsonb_each não rodam sobre o que não é lista nem objeto)
  -- v0.40.0: aceitas — as divergências aceitas ("quis dizer o mesmo"), a mesma forma de transcricao_errou
  foreach k in array array['manter','transcricao_errou','aceitas'] loop
    continue when not p ? k;
    x := p->k;
    if jsonb_typeof(x) <> 'array' or jsonb_array_length(x) > 200
       or exists (select 1 from jsonb_array_elements(x) y
                   where jsonb_typeof(y) <> 'string'
                      or (y #>> '{}') !~ case k when 'manter' then '^[0-9]{1,2}:[0-9]{1,6}b{0,3}$' else '^[0-9a-f]{16}$' end) then
      return k || case k when 'manter' then ': uma lista de até 200 chaves de corte do relatório ("clipe:quadro")'
                         else ': uma lista de até 200 códigos de divergência do relatório' end;
    end if;
  end loop;
  if p ? 'legenda' then
    x := p->'legenda';
    if jsonb_typeof(x) = 'array' then                   -- cada item [chave, texto] (o case confere a forma antes do resto)
      if jsonb_array_length(x) > 200
         or exists (select 1 from jsonb_array_elements(x) y
                     where case when jsonb_typeof(y) <> 'array' then true
                                when jsonb_array_length(y) <> 2 then true
                                when jsonb_typeof(y->0) <> 'string' or jsonb_typeof(y->1) <> 'string' then true
                                else (y->>0) !~ '^[0-9]{1,4}(:[0-9]{1,3})?$' or length(btrim(y->>1)) not between 1 and 120
                                     or (y->>1) ~ '[{}\\<>[:cntrl:]]' end) then
        return 'legenda: até 200 blocos ("u" ou "u:n"), cada um com um texto de 1 a 120 caracteres, sem { } \ < > nem caractere de controle';
      end if;
    elsif jsonb_typeof(x) <> 'object' then
      return 'legenda: até 200 blocos ("u" ou "u:n"), cada um com um texto de 1 a 120 caracteres, sem { } \ < > nem caractere de controle';
    elsif (select count(*) from jsonb_object_keys(x)) > 200
       or exists (select 1 from jsonb_each(x) w
                   where w.key !~ '^[0-9]{1,4}(:[0-9]{1,3})?$' or jsonb_typeof(w.value) <> 'string'
                      or length(btrim(w.value #>> '{}')) not between 1 and 120 or (w.value #>> '{}') ~ '[{}\\<>[:cntrl:]]') then
      return 'legenda: até 200 blocos ("u" ou "u:n"), cada um com um texto de 1 a 120 caracteres, sem { } \ < > nem caractere de controle';
    end if;
  end if;
  if p ? 'estilo' and (jsonb_typeof(p->'estilo') <> 'string' or p->>'estilo' not in ('normal','compacta')) then
    return 'estilo: normal ou compacta';
  end if;
  if p ? 'sem_gancho' and jsonb_typeof(p->'sem_gancho') <> 'boolean' then return 'sem_gancho: sim ou não'; end if;
  -- v0.33.0: o editor da aba Vídeo
  if p ? 'cortar' then
    x := p->'cortar';
    if jsonb_typeof(x) <> 'array' or jsonb_array_length(x) > 30
       or exists (select 1 from jsonb_array_elements(x) y
                   where case when jsonb_typeof(y) <> 'array' then true
                              when jsonb_array_length(y) <> 2 then true
                              when jsonb_typeof(y->0) <> 'number' or jsonb_typeof(y->1) <> 'number' then true
                              when (y->>0) !~ '^[0-9]{1,4}$' or (y->>1) !~ '^[0-9]{1,4}$' then true
                              else (y->>1)::int > 29000 or (y->>1)::int - (y->>0)::int < 3 end) then
      return 'cortar: até 30 trechos [começo, fim] em quadros (inteiros de 0 a 29000, cada um com 3 quadros ou mais)';
    end if;
  end if;
  foreach k in array array['inicio_q','fim_q','capa_q'] loop
    continue when not p ? k;
    if jsonb_typeof(p->k) <> 'number' or (p->>k) !~ '^[0-9]{1,5}$' or (p->>k)::int > 29000 then
      return k || ': um quadro do vídeo (inteiro de 0 a 29000)';
    end if;
  end loop;
  if p ? 'legenda_tamanho' and (jsonb_typeof(p->'legenda_tamanho') <> 'string'
       or not exists (select 1 from jsonb_array_elements(pal->'tamanhos') t where t->>'chave' = p->>'legenda_tamanho')) then
    return 'tamanho da legenda: pequena, média ou grande';
  end if;
  if p ? 'legenda_posicao' and (jsonb_typeof(p->'legenda_posicao') <> 'string'
       or not exists (select 1 from jsonb_array_elements(pal->'posicoes') t where t->>'chave' = p->>'legenda_posicao')) then
    return 'posição da legenda: em cima, no meio ou embaixo';
  end if;
  if p ? 'legenda_cor' and (jsonb_typeof(p->'legenda_cor') <> 'string'
       or not exists (select 1 from jsonb_array_elements(pal->'cores') t where t->>'chave' = p->>'legenda_cor')) then
    return 'cor da legenda fora da paleta da Artecon';
  end if;
  if p ? 'cartela_extra' and (jsonb_typeof(p->'cartela_extra') <> 'string' or length(p->>'cartela_extra') > 120
                              or (p->>'cartela_extra') ~ '[{}\\<>[:cntrl:]]') then
    return 'texto extra da cartela: até 120 caracteres, sem { } \ < > nem quebra de linha';
  end if;
  -- v0.46.0 do corretor: a CAPA-ARTE automática ({linhas, categoria, subtitulo}), escrita no envio (radar_video_criar)
  -- e editável pelo administrador; o robô desenha o molde com ela
  if p ? 'capa' then
    x := p->'capa';
    if jsonb_typeof(x) = 'null' then
      null;                                            -- "capa": null tira a capa-arte (o ajustar mescla; sem a marca, a de antes ficaria)
    elsif jsonb_typeof(x) <> 'object'
       or exists (select 1 from jsonb_object_keys(x) c where c not in ('linhas','categoria','subtitulo'))
       or jsonb_typeof(x->'linhas') <> 'array' or jsonb_array_length(x->'linhas') not between 1 and 3
       or exists (select 1 from jsonb_array_elements(x->'linhas') y
                   where jsonb_typeof(y) <> 'string' or length(btrim(y #>> '{}')) not between 1 and 18
                      or (y #>> '{}') ~ '[{}\\[:cntrl:]]')
       or (x ? 'categoria' and (jsonb_typeof(x->'categoria') <> 'string' or length(x->>'categoria') > 24
                                or (x->>'categoria') ~ '[{}\\[:cntrl:]]'))
       or (x ? 'subtitulo' and (jsonb_typeof(x->'subtitulo') <> 'string' or length(x->>'subtitulo') > 48
                                or (x->>'subtitulo') ~ '[{}\\[:cntrl:]]')) then
      return 'capa: linhas (1 a 3, cada uma de 1 a 18 caracteres), categoria (até 24) e subtitulo (até 48), sem { } \ nem caractere de controle';
    end if;
  end if;
  return null;
end $$;

create or replace function public.radar_video_ajustar(p_id uuid, p_ajustes jsonb, p_cartela text[] default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v      public.radar_videos%rowtype;
  v_aj   jsonb;
  v_modo text;
  v_x    text;
begin
  if auth.uid() is null or coalesce(public.radar_papel(), '') <> 'admin' then
    raise exception 'RADAR300: só o administrador ajusta o vídeo corrigido' using errcode = '42501';
  end if;
  v := public.radar_video_travar(p_id);
  v_modo := public.radar_video_refazer(v);
  v_x := public.radar_video_ajustes_falta(p_ajustes);
  if v_x is not null then
    raise exception 'RADAR310: %', v_x using errcode = 'P0001';
  end if;
  if p_ajustes ?| array['cortar','inicio_q','fim_q','capa_q','legenda_tamanho','legenda_posicao','legenda_cor','cartela_extra'] then
    raise exception 'RADAR310: os cortes, o começo e o fim, a capa, o estilo da legenda e o texto extra da cartela mudam na aba Vídeo'
      using errcode = 'P0001';
  end if;
  v_aj := p_ajustes || ((v.ajustes - array['manter','transcricao_errou','aceitas','legenda','estilo','sem_gancho'])
                        - array(select jsonb_object_keys(p_ajustes)));
  v_x := public.radar_video_ajustes_falta(v_aj);
  if v_x is not null then
    raise exception 'RADAR310: %', v_x using errcode = 'P0001';
  end if;
  if p_cartela is not null then
    v_x := public.radar_video_cartela_falta(p_cartela, v.fala_pessoa);
    if v_x is not null then
      raise exception 'RADAR305: %', v_x using errcode = 'P0001';
    end if;
  end if;
  update public.radar_videos
     set ajustes = v_aj,
         cartela_linhas = case when p_cartela is null then cartela_linhas
                               else array(select btrim(l) from unnest(p_cartela) with ordinality t(l, o) order by o) end,
         modo = v_modo, situacao = 'na_fila', tentativas = 0, fila_em = now(), reservas = 0, pego_em = null, erro_codigo = null
   where id = v.id;
  return jsonb_build_object('id', v.id, 'modo', v_modo);
end $$;

create or replace function public.radar_video_editar(p_id uuid, p_sha256 text, p_ajustes jsonb, p_cartela text[] default null,
                                                     p_gancho text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v      public.radar_videos%rowtype;
  v_aj   jsonb := p_ajustes;
  v_modo text;
  v_x    text;
  v_g    text := btrim(regexp_replace(coalesce(p_gancho, ''), '[[:space:]]+', ' ', 'g'));
  v_peca text;
begin
  if auth.uid() is null or coalesce(public.radar_papel(), '') <> 'admin' then
    raise exception 'RADAR300: só o administrador edita o vídeo do reel' using errcode = '42501';
  end if;
  v := public.radar_video_travar(p_id);
  if not (v.situacao in ('pronto','regravar')
          or (v.situacao = 'erro' and v.erro_codigo = 'edicao_curta' and v.relatorio->'parcial' = 'false'::jsonb and v.relatorio ? 'mapa')) then
    raise exception 'RADAR309: só o vídeo pronto ou para regravar se edita (situação atual: %)', v.situacao using errcode = 'P0001';
  end if;
  if p_sha256 is null or v.sha256 is null or p_sha256 <> v.sha256 then
    raise exception 'RADAR318: o vídeo mudou enquanto você editava (foi montado de novo, ajustado ou trocado): recarregue a aba Vídeo e refaça as mudanças'
      using errcode = 'P0001';
  end if;
  if v.palavras_tentativa is null then
    raise exception 'RADAR319: a transcrição desta gravação não ficou guardada: montar de novo pelo editor transcreveria outra vez (gasta minutos do mês). Envie a gravação de novo'
      using errcode = 'P0001';
  end if;
  v_modo := public.radar_video_refazer(v);
  v_x := public.radar_video_ajustes_falta(p_ajustes);
  if v_x is null then
    v_x := public.radar_video_edicao_falta(v, p_ajustes);              -- (só sobre a forma já conferida)
  end if;
  if v_x is not null then
    raise exception 'RADAR310: %', v_x using errcode = 'P0001';
  end if;
  if p_cartela is not null then
    v_x := public.radar_video_cartela_falta(p_cartela, v.fala_pessoa);
    if v_x is not null then
      raise exception 'RADAR305: %', v_x using errcode = 'P0001';
    end if;
  end if;
  if public.radar_pauta_copia_paga(array[case when p_gancho is not null then v_g else '' end, coalesce(p_ajustes->>'cartela_extra', '')]) then
    raise exception 'RADAR303: o texto do gancho (ou o texto extra da cartela) tem frase igual à do boletim pago (ITC): reescreva com palavras próprias'
      using errcode = 'P0001';
  end if;
  if p_gancho is not null then
    if v_g = '' then
      v_aj := v_aj || '{"sem_gancho": true}'::jsonb;
    else
      if length(v_g) > 120 or v_g ~ '[{}\\<>[:cntrl:]]' then
        raise exception 'RADAR308: o texto do gancho tem de 1 a 120 caracteres, sem { } \ < >' using errcode = 'P0001';
      end if;
      v_aj := v_aj - 'sem_gancho';
      select chamada into v_peca from public.radar_pauta_pecas where id = v.peca_id;
      if v_peca is distinct from v_g then
        -- como uma mudança feita na peça: o gatilho leva a peça pronta de volta à produção e a trilha registra quem mudou
        update public.radar_pauta_pecas set chamada = v_g where id = v.peca_id;
      end if;
    end if;
  end if;
  update public.radar_videos
     set ajustes = v_aj,
         gancho = case when p_gancho is not null and v_g <> '' then v_g else gancho end,
         cartela_linhas = case when p_cartela is null then cartela_linhas
                               else array(select btrim(l) from unnest(p_cartela) with ordinality t(l, o) order by o) end,
         modo = v_modo, situacao = 'na_fila', tentativas = 0, fila_em = now(), reservas = 0, pego_em = null, erro_codigo = null
   where id = v.id;
  return jsonb_build_object('id', v.id, 'modo', v_modo, 'duracao_s', public.radar_video_edicao_duracao(v, v_aj));
end $$;

drop function if exists public.radar_video_musica_do_pedido(uuid, int);
drop function if exists public.radar_video_molde_falta(jsonb);
drop function if exists public.radar_video_molde_textos(jsonb);
drop function if exists public.radar_video_molde_texto_ok(jsonb, int, int);
commit;

select count(*) as funcoes_restantes from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and proname in ('radar_video_molde_texto_ok','radar_video_molde_falta','radar_video_molde_textos','radar_video_musica_do_pedido');
