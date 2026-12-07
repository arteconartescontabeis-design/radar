"""Varredura do robô (dez/2026), sem rede e sem banco.

* DOU pelo site oficial (radar_dou_site): a janela inteira sem edição (fim de semana, feriado) é "ok, sem edição", não
  "nenhum item reconhecido — possível mudança de layout"; a janela sem nada porque o in.gov.br respondeu 502 (a CDN fora do ar)
  ou não respondeu é falha, com o motivo real (site oficial indisponível).
* Datas RFC 822 de RSS cujo mês em inglês também é português (Jan, Mar, Jun, Jul, Nov) viram o dia de Brasília.
* O login do painel do site só manda usuário e senha para o próprio site, por https.
* O pré-teste do workflow de publicação manda a chave nova (sb_secret_…) só no apikey.
* O SQL das fontes do DOU, rodado de novo, não tira tipos de coletor que já existem.
* O diagnóstico usa os mesmos coletores da coleta (dou_site, ciga_dados, api_legislativo).
* O resumo semanal (issue pública) não leva Markdown/HTML do título capturado nem link que não seja http(s).
"""
from __future__ import annotations

import json
import os
import re
import stat
import subprocess
from datetime import date
from pathlib import Path
from types import SimpleNamespace

import pytest
import requests
import yaml

import radar_alertas
import radar_coletar
import radar_diagnostico
import radar_dou_site
import radar_resumo
import radar_site_admin as sa
from radar_coletores import Item, Listagem
from radar_util import ErroDownload, interpretar_data

RAIZ = Path(__file__).resolve().parent.parent
SEGUNDA = date(2026, 12, 7)          # janela de 3 dias: segunda (a edição ainda não saiu), domingo e sábado
DOMINGO = date(2026, 12, 6)          # janela: domingo, sábado e sexta (a sexta teve edição)
FONTE = {"id": 9, "slug": "dou-inlabs-site", "tipo_coletor": "dou_site", "url": "https://www.in.gov.br/leiturajornal",
         "config": {"secoes": ["do1"], "janela_dias": 3, "orgaos": "Receita Federal", "sem_pagina_de_texto": True}}
SEM_LISTA = '<html><script id="params" type="application/json">{"outra": 1}</script></html>'


def pagina(*materias) -> str:
    corpo = json.dumps({"jsonArray": list(materias)}, ensure_ascii=False)
    return f'<html><head><script id="params" type="application/json">{corpo}</script></head><body>Leitura</body></html>'


def materia(data="04/12/2026") -> dict:
    return {"urlTitle": "instrucao-normativa-rfb-n-2310-742000001", "title": "INSTRUÇÃO NORMATIVA RFB Nº 2.310",
            "artType": "Instrução Normativa", "hierarchyStr": "Ministério da Fazenda/Secretaria Especial da Receita Federal do Brasil",
            "content": "Dispõe sobre a DCTFWeb. " * 20, "pubDate": data, "pubName": "DO1", "numberPage": "10"}


class SiteFalso:
    """O in.gov.br de mentira: "dd-mm-aaaa/secao" -> html, um int (HTTP de erro) ou uma exceção (queda); o resto é 404."""

    def __init__(self, paginas):
        self.paginas, self.pedidos = paginas, []

    def get(self, url, timeout=None, headers=None):
        self.pedidos.append(url)
        resposta = self.paginas.get(url.split("data=")[1].replace("&secao=", "/"))
        if isinstance(resposta, Exception):
            raise resposta
        if resposta is None:
            return SimpleNamespace(status_code=404, text="")
        if isinstance(resposta, int):
            return SimpleNamespace(status_code=resposta, text="<html>502 Bad Gateway — Azion</html>")
        return SimpleNamespace(status_code=200, text=resposta)


class BancoFalso:
    def __init__(self):
        self.fechadas = []

    def abrir_execucao(self, fonte_id):
        return 1

    def capturas_da_fonte(self, fonte_id):
        return {}

    def fechar_execucao(self, execucao, **campos):
        self.fechadas.append(campos)


@pytest.fixture(autouse=True)
def sem_pausa(monkeypatch):
    monkeypatch.setattr(radar_dou_site, "_pausa", lambda *a, **k: None)


# ------------------------------------------------------------------ 1 e 8: DOU pelo site oficial
def test_janela_inteira_sem_edicao_e_ok_sem_edicao_e_nao_alarme_de_layout():
    site = SiteFalso({"06-12-2026/do1": SEM_LISTA})               # segunda cedo: nada; domingo sem a lista; sábado 404
    listagem, http = radar_dou_site.listar_paginas(site, FONTE, SEGUNDA)
    assert (listagem.brutos, listagem.itens, listagem.incompleta, http) == (0, [], None, 200)
    assert "sem edição do DOU de 05/12 a 07/12/2026" in listagem.vazio_esperado
    banco = BancoFalso()
    r = radar_coletar.coletar_fonte(banco, FONTE, site, SEGUNDA, pausa=0)
    assert r["status"] == "ok" and r["erro"] is None and "sem edição" in r["observacao"]
    assert banco.fechadas[-1]["status"] == "ok" and banco.fechadas[-1]["erro"] is None
    assert "sem edição do DOU" in radar_coletar.resumo_markdown([r], [])


def test_janela_sem_nada_porque_o_site_deu_502_e_falha_com_o_motivo_real():
    site = SiteFalso({"04-12-2026/do1": 502})                     # domingo e sábado sem edição; a sexta (que teve) deu 502
    with pytest.raises(ErroDownload) as e:
        radar_dou_site.listar_paginas(site, FONTE, DOMINGO)
    assert e.value.http_status == 502
    assert "site oficial (in.gov.br) está indisponível" in str(e.value) and "04/12/2026 do1: HTTP 502" in str(e.value)
    assert "não mudança de layout" in str(e.value)
    banco = BancoFalso()
    r = radar_coletar.coletar_fonte(banco, FONTE, site, DOMINGO, pausa=0)
    assert r["status"] == "falha" and "possível mudança de layout" not in r["erro"] and "HTTP 502" in r["erro"]
    assert banco.fechadas[-1]["http_status"] == 502
    # o aviso de fonte com falha trata como serviço oficial fora do ar (espera mais antes de abrir alarme)
    assert radar_alertas._indisponivel({"ultimo_erro": r["erro"]})


def test_hoje_com_502_ou_sem_resposta_diz_que_o_site_oficial_esta_indisponivel():
    with pytest.raises(ErroDownload, match=r"in\.gov\.br\) está indisponível.*HTTP 502") as e:
        radar_dou_site.listar_paginas(SiteFalso({"07-12-2026/do1": 502}), FONTE, SEGUNDA)
    assert e.value.http_status == 502
    queda = SiteFalso({"07-12-2026/do1": requests.ReadTimeout("read timed out")})
    with pytest.raises(ErroDownload, match=r"está indisponível.*ReadTimeout"):
        radar_dou_site.listar_paginas(queda, FONTE, SEGUNDA)
    # recusa (4xx) não é "site fora do ar": a mensagem fica a de sempre
    with pytest.raises(ErroDownload) as e:
        radar_dou_site.listar_paginas(SiteFalso({"07-12-2026/do1": 403}), FONTE, SEGUNDA)
    assert "indisponível" not in str(e.value) and "HTTP 403" in str(e.value)


def test_dia_antigo_com_502_e_outro_com_materias_continua_parcial():
    site = SiteFalso({"05-12-2026/do1": 502, "04-12-2026/do1": pagina(materia())})
    listagem, _ = radar_dou_site.listar_paginas(site, FONTE, DOMINGO)
    assert listagem.brutos == 1 and len(listagem.itens) == 1 and listagem.vazio_esperado is None
    assert "05/12/2026" in listagem.incompleta and "HTTP 502" in listagem.incompleta


# ------------------------------------------------------------------ 2: data RFC 822 no dia de Brasília
@pytest.mark.parametrize("texto, esperado", [
    ("Fri, 06 Nov 2026 02:00:00 +0000", date(2026, 11, 5)),       # 23h de 05/11 em Brasília
    ("Fri, 06 Nov 2026 12:00:00 +0000", date(2026, 11, 6)),
    ("Thu, 01 Jan 2026 01:30:00 GMT", date(2025, 12, 31)),
    ("Wed, 01 Jul 2026 02:59:59 +0000", date(2026, 6, 30)),
    ("Wed, 30 Sep 2026 10:00:00 -0300", date(2026, 9, 30)),
    ("Sex, 06 de novembro de 2026", date(2026, 11, 6)),           # parece RFC 822, mas é português: segue a régua de sempre
    ("6 nov 2026", date(2026, 11, 6)),
])
def test_data_rfc822_vira_o_dia_de_brasilia(texto, esperado):
    assert interpretar_data(texto) == esperado


# ------------------------------------------------------------------ 3: login só para o próprio site, por https
FORM_LOGIN = """<form method="post" action="{acao}"><input type="hidden" name="_token" value="abc">
<input name="email" type="email"><input name="password" type="password"><button>Entrar</button></form>"""


class SessaoLogin:
    def __init__(self, html):
        self.html, self.posts = html, []

    def get(self, url, **k):
        return SimpleNamespace(url=url, text=self.html, status_code=200, raise_for_status=lambda: None)

    def post(self, url, data=None, **k):
        self.posts.append((url, data))
        return SimpleNamespace(url=sa.BASE + "/admin", text="<nav>painel</nav>", status_code=200)


@pytest.mark.parametrize("acao", ["https://coletor.exemplo.com/login", "http://artecon.cnt.br/admin/signin",
                                  "//outro.exemplo.com/admin/signin"])
def test_login_nao_manda_a_senha_para_fora_nem_sem_https(acao):
    s = SessaoLogin(FORM_LOGIN.format(acao=acao))
    with pytest.raises(sa.Parada, match="fora do site ou não usa https"):
        sa.entrar(s, "robo@artecon", "segredo")
    assert s.posts == []


def test_login_no_proprio_site_continua_indo():
    for acao in ("/admin/signin", "https://www.artecon.cnt.br/admin/signin"):
        s = SessaoLogin(FORM_LOGIN.format(acao=acao))
        assert sa.entrar(s, "u", "segredo") == "<nav>painel</nav>" and len(s.posts) == 1


# ------------------------------------------------------------------ 4: chave nova do Supabase no pré-teste da publicação
def _passo_da_fila() -> str:
    wf = yaml.safe_load((RAIZ / ".github" / "workflows" / "radar-site-publicar.yml").read_text(encoding="utf-8"))
    return next(p["run"] for p in wf["jobs"]["publicar"]["steps"] if p.get("id") == "fila")


@pytest.mark.parametrize("chave, com_bearer", [("sb_secret_abc123", False), ("eyJhbGciOiJIUzI1NiJ9.x.y", True)])
def test_pre_teste_da_publicacao_manda_a_chave_nova_so_no_apikey(tmp_path, chave, com_bearer):
    curl = tmp_path / "curl"
    curl.write_text('#!/bin/bash\nprintf "%s\\n" "$@" >> "$REGISTRO"\necho "[]"\n', encoding="utf-8")
    curl.chmod(curl.stat().st_mode | stat.S_IEXEC)
    saida, registro = tmp_path / "saida", tmp_path / "registro"
    env = dict(os.environ, PATH=f"{tmp_path}:{os.environ['PATH']}", SUPABASE_URL="https://x.supabase.co/",
               SUPABASE_SERVICE_KEY=chave, GITHUB_OUTPUT=str(saida), REGISTRO=str(registro))
    subprocess.run(["bash", "-e", "-c", _passo_da_fila()], env=env, check=True, cwd=tmp_path)
    args = registro.read_text(encoding="utf-8")
    assert args.count(f"apikey: {chave}") == 3                     # as três consultas
    assert args.count(f"Authorization: Bearer {chave}") == (3 if com_bearer else 0)
    assert saida.read_text(encoding="utf-8").strip() == "pendente=nao"


# ------------------------------------------------------------------ 5: SQL das fontes do DOU com todos os tipos de coletor
def _tipos(sql: str) -> list[str]:
    return re.findall(r"'(\w+)'", re.findall(r"check \(tipo_coletor in \(([^)]*)\)\)", sql)[-1])


def test_sql_das_fontes_do_dou_rodado_de_novo_nao_tira_tipo_de_coletor():
    dou = (RAIZ / "sql" / "radar-fontes-dou-2026-11.sql").read_text(encoding="utf-8")
    setup = (RAIZ / "sql" / "radar-setup-v0.50.0.sql").read_text(encoding="utf-8")
    assert set(_tipos(dou)) == set(_tipos(setup)) and "api_legislativo" in _tipos(dou)


# ------------------------------------------------------------------ 6: diagnóstico com os coletores da coleta
def test_diagnostico_do_dou_pelo_site_usa_o_coletor_dele(tmp_path, monkeypatch):
    monkeypatch.setattr(radar_dou_site, "hoje_brasilia", lambda: DOMINGO)
    site = SiteFalso({"04-12-2026/do1": pagina(materia())})
    r = radar_diagnostico.diagnosticar(FONTE, tmp_path, site)
    assert (r["veredito"], r["brutos"], r["na_janela"], r["http"]) == ("OK", 1, 1, 200)
    assert "desconhecido" not in str(r["erro"]) and r["texto_primeiro_item"] > 40
    # fim de semana sem edição: OK, com o motivo (não "REVISAR — nenhum item reconhecido")
    monkeypatch.setattr(radar_dou_site, "hoje_brasilia", lambda: SEGUNDA)
    vazio = radar_diagnostico.diagnosticar(FONTE, tmp_path, SiteFalso({}))
    assert vazio["veredito"].startswith("OK (sem edição do DOU")
    # o site fora do ar: falha com o motivo
    monkeypatch.setattr(radar_dou_site, "hoje_brasilia", lambda: DOMINGO)
    fora = radar_diagnostico.diagnosticar(FONTE, tmp_path, SiteFalso({"04-12-2026/do1": 502}))
    assert fora["veredito"] == "FALHA" and fora["http"] == 502 and "indisponível" in fora["erro"]


@pytest.mark.parametrize("tipo, modulo", [("ciga_dados", "radar_ciga"), ("api_legislativo", "radar_legislativo")])
def test_diagnostico_de_ciga_e_legislativo_usa_o_coletor_deles(tmp_path, monkeypatch, tipo, modulo):
    import importlib
    chamadas = []
    item = Item(url="https://dados.exemplo.gov.br/ato/1", titulo="Ato 1", data=SEGUNDA, texto_da_listagem="x" * 300)

    def falso(sessao, fonte, hoje=None):
        chamadas.append((sessao, fonte["slug"]))
        return Listagem(brutos=1, itens=[item]), 200

    monkeypatch.setattr(importlib.import_module(modulo), "listar_paginas", falso)
    fonte = {"slug": f"teste-{tipo}", "tipo_coletor": tipo, "url": "https://dados.exemplo.gov.br/", "config": {"sem_pagina_de_texto": True}}
    sessao = object()
    r = radar_diagnostico.diagnosticar(fonte, tmp_path, sessao)
    assert chamadas == [(sessao, f"teste-{tipo}")] and r["veredito"] == "OK" and r["brutos"] == 1


# ------------------------------------------------------------------ 7: resumo semanal sem Markdown do título capturado
def test_resumo_semanal_escapa_o_titulo_e_so_aceita_link_http():
    from datetime import datetime, timezone
    fonte = {"nome": "Portal [x](https://golpe.exemplo)", "oficial": True}
    itens = [{"titulo": "Prazo <!-- x --> [clique](https://golpe.exemplo) @fulano **já**", "url": "https://gov.br/a",
              "ia_tema": "Tema ### <b>", "radar_fontes": fonte},
             {"titulo": "Sem link de verdade", "url": "javascript:alert(1)", "radar_fontes": fonte},
             {"titulo": "Link com parêntese", "url": "https://gov.br/a) [x](https://golpe.exemplo", "radar_fontes": fonte}]
    corpo = radar_resumo.corpo_resumo(itens, 0, {}, datetime(2026, 11, 30, tzinfo=timezone.utc), datetime(2026, 12, 7, tzinfo=timezone.utc))
    assert "](https://golpe.exemplo)" not in corpo and "<!--" not in corpo and "<b>" not in corpo and "@fulano" not in corpo
    assert "javascript:" not in corpo and "- Sem link de verdade — Portal" in corpo and "- Link com parêntese — Portal" in corpo
    assert "- [Prazo !-- x -- clique (https://golpe.exemplo) (a)fulano já](https://gov.br/a) — Portal x (https://golpe.exemplo)" in corpo
