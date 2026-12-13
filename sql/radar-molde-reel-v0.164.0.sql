-- Radar Artecon — migração v0.164.0: o REEL COM A GRAVAÇÃO DENTRO DO MOLDE (o robô do corretor monta; a tela vem na v0.165.0).
-- O pedido de vídeo ganha a escolha do molde, em radar_videos.ajustes.molde:
--   {modelo: "tela-cheia" | "moldura" | "cartao" | "cartao-escuro" | "lista" | "plantao" | "janela" (os 7 aprovados em 13/12/2026;
--             o Plantão é o da tarja embaixo da legenda),
--    camera: true | false (o movimento leve de câmera; o padrão é ligado),
--    musica: o número da música da biblioteca (radar_musicas) ou null (sem música),
--    final: "cartela" (a cartela de sempre depois do molde, o padrão) | "molde" (a identificação no próprio molde, sem cartela),
--    abertura: {titulo (1 a 40), apoio (até 48)}: o texto da abertura de 1,6 s,
--    cenas: 1 a 6 trechos {texto (1 a 90), destaque (até 40, um pedaço do texto), rotulo (até 28), apoio (até 80),
--           itens (nenhum ou 3, de 1 a 18 cada: os ícones da Lista)}: o robô troca de trecho pelo tempo da fala,
--    fonte: até 60 (a linha "Fonte:" do Plantão)}.
-- Os textos sem { } \ < > nem caractere de controle (o robô desenha no canvas; a regra é a mesma dos outros ajustes). Sem a chave
-- "molde", o reel sai como sempre. O gancho continua no ajuste sem_gancho (com molde, o robô o desenha no lugar do texto do molde, nos
-- primeiros 3 s, nunca sobre o rosto).
-- E o robô pega a música escolhida: radar_video_musica_do_pedido (só a função radar-video, com a chave de serviço) devolve o caminho
-- do MP3 se a música ainda estiver pronta e ativa; a função assina o link de 600 s, como o dos clipes.
-- Aditiva e idempotente (pode rodar de novo): quatro funções novas e três redefinidas (radar_video_ajustes_falta, radar_video_ajustar e radar_video_editar); nenhuma tabela muda; nada é apagado.
-- O banco segue registrado como v0.50.0 (rodar o radar-setup-v0.50.0.sql tem o mesmo efeito). Reversão: sql/radar-molde-reel-reversao.sql.

begin;

-- 1) os textos do molde: string de min a max caracteres (sem os espaços das pontas), sem { } \ < > nem controle
create or replace function public.radar_video_molde_texto_ok(x jsonb, p_min int, p_max int) returns boolean
language sql immutable set search_path = public as $$
  select coalesce(jsonb_typeof(x) = 'string' and length(btrim(x #>> '{}')) between p_min and p_max
                  and (x #>> '{}') !~ '[{}\\<>[:cntrl:]]', false)
$$;

-- 2) a forma do molde: NULL = confere; senão o motivo (começa com "molde:")
create or replace function public.radar_video_molde_falta(m jsonb) returns text
language plpgsql immutable set search_path = public as $$
declare
  c   jsonb;
  k   int := 0;
begin
  if m is null or jsonb_typeof(m) <> 'object' then return 'molde: um objeto com o modelo, a abertura e as cenas'; end if;
  if exists (select 1 from jsonb_object_keys(m) x where x not in ('modelo','camera','musica','final','abertura','cenas','fonte')) then
    return 'molde: campo desconhecido';
  end if;
  if jsonb_typeof(m->'modelo') is distinct from 'string'
     or m->>'modelo' not in ('tela-cheia','moldura','cartao','cartao-escuro','lista','plantao','janela') then
    return 'molde: escolha um dos 7 modelos (tela cheia, moldura, cartão, cartão escuro, lista, plantão ou janela)';
  end if;
  if m ? 'camera' and jsonb_typeof(m->'camera') <> 'boolean' then return 'molde: câmera ligada ou desligada'; end if;
  if m ? 'musica' and jsonb_typeof(m->'musica') <> 'null'
     and (jsonb_typeof(m->'musica') <> 'number' or (m->>'musica') !~ '^[1-9][0-9]{0,9}$' or (m->>'musica')::bigint > 2147483647) then
    return 'molde: a música é o número dela na biblioteca (ou nenhuma)';
  end if;
  if m ? 'final' and (jsonb_typeof(m->'final') <> 'string' or m->>'final' not in ('cartela','molde')) then
    return 'molde: o final é a cartela ou a identificação no molde';
  end if;
  if jsonb_typeof(m->'abertura') is distinct from 'object'
     or exists (select 1 from jsonb_object_keys(m->'abertura') x where x not in ('titulo','apoio'))
     or not public.radar_video_molde_texto_ok(m->'abertura'->'titulo', 1, 40)
     or (m->'abertura' ? 'apoio' and not public.radar_video_molde_texto_ok(m->'abertura'->'apoio', 0, 48)) then
    return 'molde: a abertura tem o título (1 a 40 caracteres) e o apoio (até 48), sem { } \ < > nem quebra de linha';
  end if;
  if m ? 'fonte' and not public.radar_video_molde_texto_ok(m->'fonte', 0, 60) then
    return 'molde: a fonte do Plantão tem até 60 caracteres, sem { } \ < > nem quebra de linha';
  end if;
  if jsonb_typeof(m->'cenas') is distinct from 'array' or jsonb_array_length(m->'cenas') not between 1 and 6 then
    return 'molde: de 1 a 6 cenas';
  end if;
  for c in select value from jsonb_array_elements(m->'cenas') loop
    k := k + 1;
    if jsonb_typeof(c) <> 'object'
       or exists (select 1 from jsonb_object_keys(c) x where x not in ('texto','destaque','rotulo','apoio','itens'))
       or not public.radar_video_molde_texto_ok(c->'texto', 1, 90)
       or (c ? 'destaque' and not public.radar_video_molde_texto_ok(c->'destaque', 0, 40))
       or (c ? 'rotulo' and not public.radar_video_molde_texto_ok(c->'rotulo', 0, 28))
       or (c ? 'apoio' and not public.radar_video_molde_texto_ok(c->'apoio', 0, 80)) then
      return format('molde: a cena %s tem o texto (1 a 90 caracteres), o destaque (até 40), o rótulo (até 28) e o apoio (até 80), sem { } \ < > nem quebra de linha', k);
    end if;
    if length(btrim(coalesce(c->>'destaque', ''))) > 0
       and position(lower(btrim(c->>'destaque')) in lower(c->>'texto')) = 0 then
      return format('molde: o destaque da cena %s tem de ser um pedaço do texto dela', k);
    end if;
    if c ? 'itens' and (jsonb_typeof(c->'itens') <> 'array' or jsonb_array_length(c->'itens') not in (0, 3)
                        or exists (select 1 from jsonb_array_elements(c->'itens') y where not public.radar_video_molde_texto_ok(y, 1, 18))) then
      return format('molde: os itens da cena %s são 3 (de 1 a 18 caracteres cada) ou nenhum', k);
    end if;
  end loop;
  return null;
end $$;

-- 3) os ajustes aceitam a chave "molde" (o resto igual ao da v0.78.0)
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
                              'cortar','inicio_q','fim_q','capa_q','legenda_tamanho','legenda_posicao','legenda_cor','cartela_extra','capa',
                              'molde')) then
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
  -- v0.164.0: o REEL NO MOLDE (a gravação dentro de um dos 7 modelos aprovados); "molde": null tira o molde
  if p ? 'molde' and jsonb_typeof(p->'molde') <> 'null' then
    k := public.radar_video_molde_falta(p->'molde');
    if k is not null then return k; end if;
  end if;
  return null;
end $$;

-- 3b) todos os textos do molde (a abertura, a fonte e os das cenas), para a conferência do boletim pago
create or replace function public.radar_video_molde_textos(m jsonb) returns text[]
language sql immutable set search_path = public as $$
  select coalesce(array_agg(t), '{}') from (
    select m->'abertura'->>'titulo' as t union all select m->'abertura'->>'apoio' union all select m->>'fonte'
    union all select c->>k from jsonb_array_elements(case when jsonb_typeof(m->'cenas') = 'array' then m->'cenas' else '[]' end) c,
                                unnest(array['texto','destaque','rotulo','apoio']) k
    union all select y #>> '{}' from jsonb_array_elements(case when jsonb_typeof(m->'cenas') = 'array' then m->'cenas' else '[]' end) c,
                                     jsonb_array_elements(case when jsonb_typeof(c->'itens') = 'array' then c->'itens' else '[]' end) y
  ) x where t is not null and btrim(t) <> ''
$$;

-- 3c) o administrador escolhe o molde pela tela (radar_video_ajustar, o mesmo caminho dos outros ajustes): o resto igual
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
  -- v0.164.0: os textos do molde aparecem no vídeo: nada copiado do boletim pago (ITC), como o gancho e o texto extra da cartela
  if jsonb_typeof(p_ajustes->'molde') = 'object' and public.radar_pauta_copia_paga(public.radar_video_molde_textos(p_ajustes->'molde')) then
    raise exception 'RADAR303: um texto do molde tem frase igual à do boletim pago (ITC): reescreva com palavras próprias'
      using errcode = 'P0001';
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

-- 4) a música do pedido que está com o robô nesta rodada: o caminho do MP3 (a função assina o link), se ainda estiver pronta e ativa;
-- null sem molde, sem música ou com a música desativada/apagada depois da escolha (o robô monta sem música e avisa)
create or replace function public.radar_video_musica_do_pedido(p_id uuid, p_tentativa int) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v  public.radar_videos%rowtype;
  m  public.radar_musicas%rowtype;
  n  text;
begin
  v := public.radar_video_do_robo(p_id, p_tentativa);
  n := case when jsonb_typeof(v.ajustes->'molde') = 'object' and jsonb_typeof(v.ajustes->'molde'->'musica') = 'number'
            then v.ajustes->'molde'->>'musica' end;
  if n is null or n !~ '^[1-9][0-9]{0,9}$' then return null; end if;
  select * into m from public.radar_musicas where id = n::bigint and situacao = 'pronta' and ativa;
  if not found then return null; end if;
  return jsonb_build_object('id', m.id, 'caminho', 'musicas/' || m.id || '/' || m.sha256 || '.mp3', 'bytes', m.bytes,
                            'sha256', m.sha256, 'duracao_s', m.duracao_s);
end $$;

-- 5) a edição da aba Vídeo (radar_video_editar) também confere os textos do molde com o boletim pago (o resto igual)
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
  -- v0.164.0: os textos do molde aparecem no vídeo: nada copiado do boletim pago (ITC)
  if jsonb_typeof(p_ajustes->'molde') = 'object' and public.radar_pauta_copia_paga(public.radar_video_molde_textos(p_ajustes->'molde')) then
    raise exception 'RADAR303: um texto do molde tem frase igual à do boletim pago (ITC): reescreva com palavras próprias'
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

revoke all on function public.radar_video_molde_texto_ok(jsonb, int, int) from public, anon;
revoke all on function public.radar_video_molde_falta(jsonb) from public, anon;
revoke all on function public.radar_video_molde_textos(jsonb) from public, anon;
grant execute on function public.radar_video_molde_texto_ok(jsonb, int, int) to authenticated, service_role;
grant execute on function public.radar_video_molde_falta(jsonb) to authenticated, service_role;
grant execute on function public.radar_video_molde_textos(jsonb) to authenticated, service_role;
revoke all on function public.radar_video_musica_do_pedido(uuid, int) from public, anon, authenticated;
grant execute on function public.radar_video_musica_do_pedido(uuid, int) to service_role;

commit;

select proname as funcao from pg_proc p join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public' and proname in ('radar_video_molde_texto_ok','radar_video_molde_falta','radar_video_molde_textos','radar_video_musica_do_pedido')
 order by 1;
