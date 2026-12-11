-- Radar Artecon — reversão da v0.162.0 (a Busca no DOU): tira as três tabelas, os gatilhos e a função.
-- ATENÇÃO: apaga os monitoramentos cadastrados, as buscas e os resultados guardados. Rode só se for voltar a tela para a v0.161.0
-- (a tela v0.162.0 sem as tabelas mostra a aba Legislação como antes, com o aviso de que a Busca no DOU precisa do SQL).

begin;
drop table if exists public.radar_dou_resultados, public.radar_dou_buscas, public.radar_dou_monitoramentos cascade;
drop function if exists public.radar_fn_dou_monitoramento();
drop function if exists public.radar_fn_dou_busca();
drop function if exists public.radar_dou_marcar_visto(bigint[], boolean);
commit;

select count(*) as tabelas_restantes from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relname like 'radar\_dou\_%' and c.relkind = 'r';
