"""Radar Artecon — robô de coleta das fontes oficiais.

Uso:
    python radar_coletar.py                 # todas as fontes ativas, respeitando a frequência
    python radar_coletar.py --fonte pgfn-noticias --forcar

Variáveis de ambiente: SUPABASE_URL e SUPABASE_SERVICE_KEY (chave service_role).

Regras:
  * cada fonte roda isolada — a falha de uma não interrompe as outras;
  * falha de download ou página sem nenhum item reconhecido NUNCA vira
    "sem novidades": fica registrada como 'falha' ou 'vazio_suspeito';
  * o texto de cada item é guardado com hash; se o texto mudar numa nova
    visita, o banco preserva a versão anterior.
"""
from __future__ import annotations

import argparse
import os
import signal
import sys
import threading
import time
import traceback
from datetime import date, datetime, timedelta, timezone

import requests

import radar_ciga
import radar_ia
import radar_dou_site
import radar_inlabs
import radar_legislativo
import radar_normas
import radar_rascunhos
from radar_banco import Banco, ErroBanco
from radar_coletores import Item, data_no_texto, listar_paginas, texto_do_ato_normas
from radar_util import (VERSAO, ErroDownload, agora_iso, baixar, extrair_texto,
                        hash_conteudo, hash_titulo)


def _instante(valor: str | None) -> datetime | None:
    if not valor:
        return None
    return datetime.fromisoformat(valor.replace("Z", "+00:00"))


def fonte_esta_na_hora(fonte: dict, agora: datetime) -> bool:
    ultimo = _instante(fonte.get("ultimo_sucesso_em"))
    if ultimo is None:
        return True
    # tolerância de 1h para o atraso natural do agendador
    return agora - ultimo >= timedelta(hours=int(fonte["frequencia_horas"]) - 1)


def deve_revisitar(existente: dict, config: dict, agora: datetime) -> bool:
    """Itens recentes são relidos (no máximo 1x por dia) para detectar alteração.
    Item cujo texto ainda não foi obtido é tentado a cada execução — mas só
    enquanto for recente (um link para PDF não fica sendo relido para sempre)."""
    capturado = _instante(existente.get("capturado_em")) or agora
    verificado = _instante(existente.get("verificado_em")) or capturado
    dentro = agora - capturado <= timedelta(days=int(config.get("revisitar_dias", 7)))
    if not existente.get("hash_conteudo"):
        return dentro
    return dentro and agora - verificado >= timedelta(hours=20)


def obter_texto(item: Item, config: dict, sessao: requests.Session, tipo: str | None = None) -> tuple[str | None, str | None]:
    if config.get("sem_pagina_de_texto"):
        # a fonte não oferece o texto integral por endereço direto: guarda-se o que a
        # listagem oficial traz (ementa) e isso fica anotado na captura
        return (item.texto_da_listagem, None) if item.texto_da_listagem else (None, "a listagem não trouxe ementa")
    minimo = int(config.get("texto_minimo", 80))
    if tipo == "normas_rfb" and item.url_texto:
        # v0.31.0: o texto do ato vem da consulta externa do Normas, em JSON (epígrafe, ementa e artigos)
        try:
            _, conteudo = baixar(item.url_texto, sessao, tentativas=2)
        except ErroDownload as e:
            return None, str(e)
        try:
            texto = texto_do_ato_normas(conteudo)
        except (ValueError, TypeError, AttributeError):
            return None, "o texto do ato veio em formato inesperado"
        if len(texto) < minimo:
            return None, f"texto curto demais ({len(texto)} caracteres)"
        return texto, None
    if config.get("texto_do_feed") and len(item.texto_da_listagem or "") >= minimo:
        # o feed já traz a notícia inteira: não é preciso abrir a página (site lento ou que recusa robôs)
        return item.texto_da_listagem, None
    try:
        _, html = baixar(item.url_texto or item.url, sessao, tentativas=2)
    except ErroDownload as e:
        return None, str(e)
    texto = extrair_texto(html, config.get("seletor_texto"))
    if len(texto) < minimo:
        return None, f"texto curto demais ({len(texto)} caracteres)"
    return texto, None


TEMPO_MAX_PADRAO = 300     # segundos por fonte; ajustável em config.tempo_max_segundos
# v0.11.1: prazo da rodada inteira. O passo "Coletar" do GitHub tem 16 minutos; o robô para antes, guarda o que fez
# e deixa o resto para a próxima coleta (6 h depois). Ajustável pela variável RADAR_PRAZO_MINUTOS.
PRAZO_PADRAO_MIN = 13
FOLGA_FONTE = 5            # a fonte só começa se couber inteira (tempo máximo dela + esta folga): o prazo nunca a corta no meio
FOLGA_IA = 150             # uma chamada à IA pode levar até 120 s


def prazo_da_rodada() -> float:
    try:
        minutos = float(os.environ.get("RADAR_PRAZO_MINUTOS") or PRAZO_PADRAO_MIN)
    except ValueError:
        minutos = PRAZO_PADRAO_MIN
    return time.monotonic() + max(1.0, min(minutos, 14.0)) * 60      # o passo do GitHub corta em 16 min


def restante(prazo: float | None) -> float:
    return float("inf") if prazo is None else prazo - time.monotonic()


class TempoEsgotado(BaseException):
    """A fonte passou do tempo máximo (padrão de links mal escrito, site lento demais...).
    BaseException: nenhum "except Exception" pelo caminho (requests, leitura das páginas) a engole."""


class limite_de_tempo:
    """Interrompe o bloco depois de `segundos` (só no Linux/macOS e na thread principal;
    fora disso, roda sem limite). Interrompe até uma expressão regular que não termina."""

    def __init__(self, segundos: float):
        self.segundos = segundos
        self.ativo = (segundos > 0 and hasattr(signal, "SIGALRM")
                      and threading.current_thread() is threading.main_thread())

    def _estourou(self, *_):
        raise TempoEsgotado(f"a fonte passou de {self.segundos:g} s e foi interrompida")

    def __enter__(self):
        if self.ativo:
            self.anterior = signal.signal(signal.SIGALRM, self._estourou)
            signal.setitimer(signal.ITIMER_REAL, self.segundos)
        return self

    def __exit__(self, *_):
        if self.ativo:
            signal.setitimer(signal.ITIMER_REAL, 0)
            signal.signal(signal.SIGALRM, self.anterior)
        return False


def tempo_maximo(config: dict) -> float:
    try:
        valor = float(config.get("tempo_max_segundos", TEMPO_MAX_PADRAO))
    except (TypeError, ValueError):
        return TEMPO_MAX_PADRAO
    return valor if 0 < valor <= 3600 else TEMPO_MAX_PADRAO


# v0.31.0: a fonte do INLABS cujos dias a rodada já baixou (para outra fonte do INLABS) só filtra e grava: não precisa dos 10 minutos
TEMPO_INLABS_EM_MEMORIA = 90


def tempo_da_fonte(fonte: dict, sessao, hoje: date | None = None) -> float:
    """O tempo máximo da fonte nesta rodada: é com ele que a rodada decide se ela cabe e é ele que interrompe a fonte."""
    tempo = tempo_maximo(fonte.get("config") or {})
    if fonte.get("tipo_coletor") == "inlabs" and radar_inlabs.janela_em_memoria(sessao, fonte, hoje):
        return min(tempo, TEMPO_INLABS_EM_MEMORIA)
    return tempo


def coletar_fonte(banco: Banco, fonte: dict, sessao: requests.Session,
                  hoje: date | None = None, pausa: float = 1.0) -> dict:
    config = fonte.get("config") or {}
    agora = datetime.now(timezone.utc)
    resultado = {"fonte": fonte["slug"], "status": "falha", "encontrados": 0, "novos": 0,
                 "atualizados": 0, "sem_texto": 0, "com_erro": 0, "fora_do_tema": 0, "erro": None}
    execucao = banco.abrir_execucao(fonte["id"])      # se nem isto funcionar, o banco está fora: aborta
    http = None
    tipo = fonte.get("tipo_coletor")
    try:
        with limite_de_tempo(tempo_da_fonte(fonte, sessao, hoje)):
            if tipo == "inlabs":
                listagem, http = radar_inlabs.listar_paginas(sessao, fonte, hoje)
            elif tipo == "dou_site":
                # v0.65.0: o DOU pela Leitura do Jornal do site oficial (sem login; o INLABS está em manutenção)
                listagem, http = radar_dou_site.listar_paginas(sessao, fonte, hoje)
            elif tipo == "ciga_dados":
                # v0.45.0: DOM/SC pelos dados abertos da CIGA (1 rodada/dia; nunca diariomunicipal.sc.gov.br)
                listagem, http = radar_ciga.listar_paginas(sessao, fonte, hoje)
            elif tipo == "normas_rfb":
                listagem, http = radar_normas.listar_paginas(sessao, fonte, hoje, pausa=pausa)    # v0.31.0: a pesquisa nova (POST)
            elif tipo == "api_legislativo":
                listagem, http = radar_legislativo.listar_paginas(sessao, fonte, hoje)            # APIs da Câmara e do Senado
            else:
                listagem, http = listar_paginas(lambda url: baixar(url, sessao), fonte, hoje)
            resultado["encontrados"] = len(listagem.itens)
            resultado["fora_do_tema"] = listagem.fora_do_tema      # v0.31.0: não viram captura; só contam no resumo da rodada

            if listagem.brutos == 0 and listagem.vazio_esperado:
                resultado["status"] = "ok"                         # ex.: nenhum dia da janela teve edição do DOU: não é falha
                resultado["observacao"] = listagem.vazio_esperado
            elif listagem.brutos == 0:
                resultado["status"] = "vazio_suspeito"
                resultado["erro"] = ("a página respondeu, mas nenhum item foi reconhecido — "
                                     "possível mudança de layout; revisar a configuração da fonte")
            else:
                existentes = banco.capturas_da_fonte(fonte["id"])
                ja_rendeu_texto = any(e.get("hash_conteudo") for e in existentes.values())
                novos_tentados = novos_sem_texto = textos_obtidos = 0
                for item in listagem.itens:
                    existente = existentes.get(item.url)
                    if existente and not deve_revisitar(existente, config, agora):
                        continue
                    texto, erro_texto = obter_texto(item, config, sessao, tipo)
                    if not (config.get("sem_pagina_de_texto") or config.get("texto_do_feed")):
                        time.sleep(pausa)                          # gentileza com o site (só quando houve pedido)
                    if item.data is None and texto and config.get("data_do_texto"):
                        item.data, na_janela = data_no_texto(texto, config, hoje)    # a listagem não traz data
                        if not na_janela and existente is None:
                            continue                               # notícia antiga: fica fora, como as demais
                    if existente is None:
                        novos_tentados += 1
                        novos_sem_texto += 0 if texto else 1
                    textos_obtidos += 1 if texto else 0
                    h_conteudo = hash_conteudo(texto) if texto else None
                    metadados = dict(item.metadados)
                    if config.get("sem_pagina_de_texto") and texto:
                        metadados["texto_parcial"] = True          # só a ementa; o texto integral está na fonte
                    if erro_texto:
                        metadados["erro_texto"] = erro_texto
                        resultado["sem_texto"] += 1
                    try:
                        if existente is None:
                            h_titulo = hash_titulo(item.titulo)
                            gravada = banco.gravar_captura({
                                "fonte_id": fonte["id"], "url": item.url, "titulo": item.titulo,
                                "data_publicacao": item.data.isoformat() if item.data else None,
                                "resumo_fonte": item.resumo, "texto": texto, "hash_titulo": h_titulo,
                                "duplicata_de": banco.buscar_duplicata(fonte["id"], h_titulo, h_conteudo),
                                "metadados": metadados, "verificado_em": agora_iso(),
                            })
                            if gravada is not None:
                                resultado["novos"] += 1
                        elif texto and h_conteudo != existente.get("hash_conteudo"):
                            eh_alteracao = bool(existente.get("hash_conteudo"))
                            banco.atualizar_captura(existente["id"], {
                                "titulo": item.titulo, "texto": texto,
                                "metadados": metadados, "verificado_em": agora_iso()})
                            if eh_alteracao:
                                resultado["atualizados"] += 1
                        elif texto:
                            banco.atualizar_captura(existente["id"], {"verificado_em": agora_iso()})
                        # sem texto: não marca como verificado — a conferência não aconteceu
                    except ErroBanco as e:
                        # um item recusado pelo banco não derruba os demais nem as outras fontes
                        resultado["com_erro"] += 1
                        resultado["erro"] = resultado["erro"] or f"item '{item.titulo[:60]}': {e}"

                if listagem.incompleta:
                    resultado["status"] = "parcial"
                    resultado["erro"] = resultado["erro"] or listagem.incompleta
                elif resultado["com_erro"]:
                    resultado["status"] = "parcial"
                elif resultado["sem_texto"] and textos_obtidos == 0 and (
                        (novos_tentados and novos_sem_texto == novos_tentados) or not ja_rendeu_texto):
                    # nenhum item NOVO veio com texto, ou a fonte nunca entregou texto algum.
                    # (Um item isolado sem texto — ex.: link para PDF — não derruba a fonte.)
                    resultado["status"] = "parcial"
                    resultado["erro"] = ("a lista foi lida, mas nenhum item trouxe ementa" if config.get("sem_pagina_de_texto") else
                                         "a lista foi lida, mas o texto de nenhum item pôde ser obtido — "
                                         "revisar 'seletor_texto'/'url_texto' da fonte ou bloqueio do site")
                else:
                    resultado["status"] = "ok"
    except TempoEsgotado as e:
        # o que já foi gravado fica; a fonte é marcada para revisão
        resultado["status"] = "parcial" if resultado["novos"] or resultado["atualizados"] else "falha"
        resultado["erro"] = f"{e} — revisar o padrão de links da fonte ou a lentidão do site"
    except ErroDownload as e:
        http = e.http_status or http
        resultado["erro"] = str(e)
    except ErroBanco as e:
        resultado["erro"] = str(e)
    except Exception as e:  # erro de leitura da página: registra e segue para a próxima fonte
        resultado["erro"] = f"{type(e).__name__}: {e}"
        traceback.print_exc()
    finally:
        try:
            banco.fechar_execucao(execucao, status=resultado["status"], http_status=http,
                                  itens_encontrados=resultado["encontrados"],
                                  itens_novos=resultado["novos"],
                                  itens_atualizados=resultado["atualizados"],
                                  itens_sem_texto=resultado["sem_texto"],
                                  itens_com_erro=resultado["com_erro"],
                                  erro=resultado["erro"])
        except ErroBanco as e:
            print(f"  ! não foi possível fechar a execução {execucao}: {e}", file=sys.stderr)
    return resultado


def resumo_markdown(resultados: list[dict], pulados: list[str]) -> str:
    linhas = [f"## Radar Artecon — coleta v{VERSAO}", "",
              "| Fonte | Situação | Na janela | Fora do tema | Novos | Alterados | Sem texto | Com erro | Observação |",
              "|---|---|---:|---:|---:|---:|---:|---:|---|"]
    for r in resultados:
        linhas.append(f"| {r['fonte']} | {r['status']} | {r['encontrados']} | {r.get('fora_do_tema', 0)} | {r['novos']} | "
                      f"{r['atualizados']} | {r['sem_texto']} | {r['com_erro']} | {(r['erro'] or r.get('observacao') or '')[:160]} |")
    fora = sum(r.get("fora_do_tema", 0) for r in resultados)
    if fora:
        # v0.31.0: o filtro de tema ("palavras" / "excluir_palavras" da fonte) deixou de fora; nada disso vira captura
        linhas += ["", f"Fora do tema (não viraram captura): {fora} item(ns). O filtro fica em Fontes → Configurar → "
                       "\"palavras\" e \"excluir_palavras\"."]
    if pulados:
        linhas += ["", "Fora do horário (frequência ainda não venceu): " + ", ".join(pulados)]
    return "\n".join(linhas)


def alimentada_por_fora(fonte: dict) -> bool:
    """Fonte cujas capturas chegam por outro caminho (ex.: e-mail lido pela rotina diária): o robô não a visita."""
    return (fonte.get("config") or {}).get("origem") == "email"


def executar(banco: Banco, slug: str | None = None, forcar: bool = False,
             hoje: date | None = None, pausa: float = 1.0, prazo: float | None = None) -> tuple[list[dict], list[str]]:
    orfas = banco.encerrar_execucoes_orfas()
    if orfas:
        print(f"! {orfas} execução(ões) anterior(es) ficou(aram) sem terminar e foi(ram) marcada(s) como falha")
    fontes = banco.fontes_ativas(slug)
    if slug and not fontes:
        raise SystemExit(f"fonte '{slug}' não existe ou está inativa")
    agora = datetime.now(timezone.utc)
    sessao = requests.Session()
    resultados, pulados = [], []
    # v0.11.1: a fonte há mais tempo sem visita vai primeiro; se o prazo da rodada acabar, a que ficou de fora abre a próxima
    fontes = sorted(fontes, key=lambda f: max(f.get("ultimo_sucesso_em") or "", f.get("ultima_falha_em") or ""))
    for fonte in fontes:
        if alimentada_por_fora(fonte):
            continue
        if not forcar and not fonte_esta_na_hora(fonte, agora):
            pulados.append(fonte["slug"])
            continue
        if restante(prazo) < tempo_da_fonte(fonte, sessao, hoje) + FOLGA_FONTE:
            # o prazo da rodada acabou: a fonte não é visitada (nem conta como falha) e entra na próxima coleta
            resultados.append({"fonte": fonte["slug"], "status": "sem tempo", "encontrados": 0, "novos": 0, "atualizados": 0,
                               "sem_texto": 0, "com_erro": 0, "fora_do_tema": 0,
                               "erro": "o prazo desta rodada acabou; fica para a próxima coleta"})
            print(f"→ {fonte['slug']}: sem tempo nesta rodada")
            continue
        print(f"→ {fonte['slug']}")
        r = coletar_fonte(banco, fonte, sessao, hoje, pausa)
        print(f"  {r['status']}: {r['encontrados']} na janela, {r['novos']} novos, "
              f"{r['atualizados']} alterados" + (f", {r['fora_do_tema']} fora do tema" if r.get("fora_do_tema") else "")
              + (f" — {r['erro']}" if r["erro"] else ""))
        resultados.append(r)
    return resultados, pulados


def avaliar_com_ia(banco: Banco, sem_ia: bool = False, prazo: float | None = None) -> dict:
    """Nota da IA para as capturas novas. Nunca derruba a coleta: qualquer problema vira aviso no resumo."""
    token = os.environ.get("RADAR_IA_GATEWAY_TOKEN", "").strip()
    if sem_ia:
        return {"pulado": "opção --sem-ia."}
    if not token:
        return {"pulado": "falta o segredo RADAR_IA_GATEWAY_TOKEN no GitHub (token do Radar na IA Central)."}
    if restante(prazo) < FOLGA_IA:
        return {"pulado": "o prazo desta rodada acabou; as notas ficam para a próxima coleta."}
    try:
        r = radar_ia.avaliar_capturas(banco, token, os.environ.get("IA_GATEWAY_URL") or radar_ia.GATEWAY_PADRAO,
                                      os.environ.get("RADAR_IA_MODELO_RAPIDO") or radar_ia.MODELO_PADRAO,
                                      prazo=None if prazo is None else prazo - FOLGA_IA)
    except Exception as e:                      # noqa: BLE001 — a avaliação é um extra da coleta
        return {"pulado": radar_ia._sem_segredo(f"erro inesperado ({type(e).__name__}: {str(e)[:200]}).", token)}
    print(f"IA: {r['avaliadas']} de {r['pendentes']} avaliada(s), {r['repetidas']} repetição(ões)" + (f" — {r['erro']}" if r["erro"] else ""))
    return r


def banco_sem_funcao(e: Exception) -> bool:
    """A função ainda não existe no banco (SQL da versão não aplicado). Outro erro (tempo, 500, rede) não é isso."""
    s = str(e)          # 404 com código do Postgres (42P01, 42883) é erro DENTRO da função, não falta dela
    return "PGRST202" in s or ("HTTP 404" in s and '"code":"42' not in s)


def preparar_rascunhos(banco: Banco, sem_ia: bool = False, prazo: float | None = None) -> str:
    """Rascunhos das notícias de topo (v0.9.0). Extra da coleta: sem token, banco antigo ou erro não derrubam nada."""
    token = os.environ.get("RADAR_IA_GATEWAY_TOKEN", "").strip()
    if sem_ia or not token:
        return ""
    if restante(prazo) < FOLGA_IA + 30:
        return "\n\n_Rascunhos automáticos ficaram para a próxima coleta (o prazo desta rodada acabou)._"
    try:
        r = radar_rascunhos.executar(banco, token, os.environ.get("IA_GATEWAY_URL") or radar_ia.GATEWAY_PADRAO,
                                     os.environ.get("RADAR_IA_MODELO") or radar_rascunhos.MODELO_PADRAO,
                                     tempo_total=None if prazo is None else min(radar_rascunhos.TEMPO_TOTAL, restante(prazo) - FOLGA_IA))
    except Exception as e:                      # noqa: BLE001 — os rascunhos são um extra da coleta
        return "\n\n_Rascunhos automáticos não foram feitos: " + radar_ia._sem_segredo(f"{type(e).__name__}: {str(e)[:200]}", token) + "_"
    return radar_rascunhos.resumo_markdown(r)


def limpar_imagens(banco: Banco) -> str:
    """Faxina das imagens sem uso; é um extra da coleta: banco antigo ou erro não derrubam nada."""
    try:
        n = banco.limpar_imagens_sem_uso()
    except ErroBanco as e:
        if banco_sem_funcao(e):
            return ""                                   # banco ainda sem o SQL da v0.7.1
        return f"\n\n_Limpeza de imagens sem uso não foi feita: {str(e)[:200]}_"
    return f"\n\n_Imagens sem uso apagadas: {n}._" if n else ""


def arquivar_fila(banco: Banco) -> str:
    """Fila antiga e sem importância sai da triagem (v0.9.0); extra da coleta: banco antigo ou erro não derrubam nada."""
    try:
        n = banco.arquivar_fila()
    except ErroBanco as e:
        if banco_sem_funcao(e):
            return ""                                   # banco ainda sem o SQL da v0.9.0
        return f"\n\n_Arquivamento da fila antiga não foi feito: {str(e)[:200]}_"
    return f"\n\n_Capturas antigas e sem importância tiradas da fila (Assuntos → Ignorado): {n}._" if n else ""


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Radar Artecon — coleta das fontes oficiais")
    ap.add_argument("--fonte", help="slug de uma única fonte")
    ap.add_argument("--forcar", action="store_true", help="ignora a frequência configurada")
    ap.add_argument("--sem-ia", action="store_true", help="não pede à IA a nota das capturas novas")
    args = ap.parse_args(argv)

    print(f"Radar Artecon — robô de coleta v{VERSAO}")
    prazo = prazo_da_rodada()
    try:
        banco = Banco(os.environ.get("SUPABASE_URL", ""), os.environ.get("SUPABASE_SERVICE_KEY", ""))
        resultados, pulados = executar(banco, args.fonte, args.forcar, prazo=prazo)
    except ErroBanco as e:
        print(f"ERRO DE BANCO: {e}", file=sys.stderr)
        return 2

    destino = os.environ.get("GITHUB_STEP_SUMMARY")
    def registrar(parte: str) -> None:            # o resumo é gravado aos poucos: se o passo for interrompido, o feito fica
        print(parte)
        if destino and parte:
            with open(destino, "a", encoding="utf-8") as f:
                f.write(parte + "\n")

    registrar("\n" + resumo_markdown(resultados, pulados))
    registrar(radar_ia.resumo_markdown(avaliar_com_ia(banco, args.sem_ia, prazo)))
    registrar(limpar_imagens(banco) + arquivar_fila(banco))
    registrar(preparar_rascunhos(banco, args.sem_ia, prazo))      # por último: é o passo mais demorado

    if resultados and all(r["status"] not in ("ok", "sem tempo") for r in resultados):
        return 1   # nenhuma fonte funcionou: o workflow fica vermelho
    return 0


if __name__ == "__main__":
    sys.exit(main())
