-- Radar — v0.145.0 — Novas fontes de notícia (varredura de fontes não-oficiais)
-- Aplicar em instalações JÁ existentes: o seed do radar-setup só roda na 1ª instalação
-- (guard "where not exists ... depois is not null"), então as fontes novas entram por aqui.
-- Idempotente: on conflict (slug) do nothing. Espelha robo/radar_fontes.json.
--
-- Observação: eSocial, Previdência/INSS e os atos do MTE já estão no Radar (migração v0.31.0,
-- fontes esocial-noticias / previdencia-noticias / inss-noticias / dou-trabalho-previdencia).
-- Esta versão acrescenta jornalismo tributário/jurídico e portal contábil nacional que faltavam.
--
-- Não-oficiais (portais de notícia contábil/fiscal; os generalistas com filtro de "palavras"):
insert into public.radar_fontes (slug, nome, orgao, abrangencia, oficial, tipo_coletor, url, config, categoria_padrao, frequencia_horas)
values
  ('contabeis-noticias', 'Portal Contábeis — Notícias', 'Portal Contábeis', 'federal', false, 'rss', 'https://www.contabeis.com.br/rss/noticias/', '{"janela_dias": 30, "excluir_url": "\\.(png|jpe?g|gif|pdf|mp4)$"}'::jsonb, 'contabilidade', 6),
  ('contabeis-legislacao', 'Portal Contábeis — Legislação', 'Portal Contábeis', 'federal', false, 'rss', 'https://www.contabeis.com.br/rss/legislacao/', '{"janela_dias": 30, "excluir_url": "\\.(png|jpe?g|gif|pdf|mp4)$"}'::jsonb, 'federal', 12),
  ('jornalcontabil-noticias', 'Jornal Contábil — Notícias', 'Jornal Contábil', 'federal', false, 'rss', 'https://www.jornalcontabil.com.br/feed/', '{"janela_dias": 30, "excluir_url": "\\.(png|jpe?g|gif|pdf|mp4)$", "palavras": "tribut|imposto|icms|\\biss\\b|\\bcbs\\b|\\bibs\\b|\\bpis\\b|cofins|reforma tribut|simples|\\bmei\\b|trabalh|\\bclt\\b|emprego|fgts|inss|previd|salario|folha|contab|fiscal|escritur|\\bdctf\\b|\\bsped\\b|declara"}'::jsonb, 'contabilidade', 12),
  ('jota-noticias', 'JOTA — Tributário/Trabalhista', 'JOTA', 'federal', false, 'rss', 'https://www.jota.info/feed', '{"janela_dias": 30, "excluir_url": "\\.(png|jpe?g|gif|pdf|mp4)$", "palavras": "tribut|imposto|icms|\\biss\\b|\\bcbs\\b|\\bibs\\b|\\bpis\\b|cofins|reforma tribut|simples|\\bmei\\b|trabalh|\\bclt\\b|emprego|fgts|inss|previd|salario|folha|fiscal|receita federal|carf|\\bstf\\b|\\bstj\\b"}'::jsonb, 'federal', 12),
  ('conjur-noticias', 'Conjur — Tributário/Trabalhista', 'Consultor Jurídico (Conjur)', 'federal', false, 'rss', 'https://www.conjur.com.br/rss.xml', '{"janela_dias": 30, "excluir_url": "\\.(png|jpe?g|gif|pdf|mp4)$", "palavras": "tribut|imposto|icms|\\biss\\b|\\bcbs\\b|\\bibs\\b|\\bpis\\b|cofins|reforma tribut|simples|\\bmei\\b|trabalh|\\bclt\\b|emprego|fgts|inss|previd|salario|folha|fiscal|carf|\\bstf\\b|\\bstj\\b|execucao fiscal"}'::jsonb, 'federal', 12)
on conflict (slug) do nothing;
