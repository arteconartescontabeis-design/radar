-- Radar Artecon — reversão da v0.163.0 (a biblioteca de músicas dos reels): tira a tabela e as funções.
-- ATENÇÃO: apaga a lista das músicas cadastradas (nome, fonte, licença, crédito e link). Os arquivos MP3 ficam no bucket privado
-- radar-videos, em musicas/: apague-os à mão no Supabase → Storage se for o caso. Rode só se for voltar a tela para a v0.162.1
-- (a tela v0.163.0 sem a tabela mostra o painel "Músicas dos reels" com o aviso de que a biblioteca precisa do SQL).

begin;
drop table if exists public.radar_musicas cascade;
drop function if exists public.radar_musica_campos_falta(text, text, text, text, boolean, text, text);
drop function if exists public.radar_musica_criar(text, text, text, text, boolean, text, text, text, int, numeric);
drop function if exists public.radar_musica_para_envio(bigint);
drop function if exists public.radar_musica_enviada(bigint);
drop function if exists public.radar_musica_para_ouvir(bigint);
drop function if exists public.radar_musica_editar(bigint, text, text, text, text, boolean, text, text);
drop function if exists public.radar_musica_ativar(bigint, boolean);
commit;

select count(*) as tabelas_restantes from pg_class c join pg_namespace n on n.oid = c.relnamespace
 where n.nspname = 'public' and c.relname = 'radar_musicas' and c.relkind = 'r';
