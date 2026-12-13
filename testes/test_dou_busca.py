"""v0.162.0: a Busca no DOU (aba Notícias → Legislação), no estilo do Ro-DOU — o banco (sql/radar-dou-busca-v0.162.0.sql), a
comparação dos termos (robo/radar_dou_busca.py) e a rodada do robô com um Diário Oficial de mentira (os XML no formato do INLABS).
Sem CNPJ nem nome de cliente: essa busca fica em outro aplicativo (relatorios/handoff-dou-busca-por-cnpj.md)."""
from __future__ import annotations

from datetime import date

import psycopg
import pytest

import radar_dou_busca as D
import radar_inlabs
from conftest import ADMIN, EDITOR, LEITOR, RAIZ, como, jwt, psql
from radar_banco import Banco
from radar_util import ErroDownload

HOJE = date(2026, 12, 10)


@pytest.fixture()
def dou(limpo):
    limpo.execute("truncate radar_dou_resultados, radar_dou_buscas, radar_dou_monitoramentos restart identity cascade")
    yield limpo
    limpo.execute("truncate radar_dou_resultados, radar_dou_buscas, radar_dou_monitoramentos restart identity cascade")


# ------------------------------------------------------------------------------------------------ o banco
def test_migracao_roda_duas_vezes_e_a_reversao_desfaz(dou):
    for _ in range(2):
        r = psql(RAIZ / "sql" / "radar-dou-busca-v0.162.0.sql")
        assert r.returncode == 0, r.stderr
        assert r.stdout.split() == ["radar_dou_buscas|t|3", "radar_dou_monitoramentos|t|4", "radar_dou_resultados|t|1"], r.stdout
    r = psql(RAIZ / "sql" / "radar-dou-busca-reversao.sql")
    assert r.returncode == 0 and r.stdout.strip() == "0", (r.stdout, r.stderr)
    assert psql(RAIZ / "sql" / "radar-dou-busca-v0.162.0.sql").returncode == 0          # volta (para os outros testes)


def test_quem_le_quem_grava_e_o_visto(dou):
    # o editor cria; os termos saem sem linhas vazias nem repetidas; quem criou é do banco
    with como("authenticated", EDITOR) as c:
        mid = c.execute("""insert into radar_dou_monitoramentos (nome, tipo, termos, ignorar) values
                           (' Simples Nacional ', 'assunto', array['Simples Nacional', ' simples nacional ', '', 'CGSN'], array['', 'Rondônia'])
                           returning id""").fetchone()[0]
        lin = c.execute("select nome, termos, ignorar, criado_por::text from radar_dou_monitoramentos where id = %s", (mid,)).fetchone()
        assert lin == ("Simples Nacional", ["Simples Nacional", "CGSN"], ["Rondônia"], EDITOR)
        # o órgão inteiro pede o órgão; o assunto pede um termo
        for sql in ("insert into radar_dou_monitoramentos (nome, tipo) values ('Sem nada', 'orgao')",
                    "insert into radar_dou_monitoramentos (nome, tipo, termos) values ('Vazio', 'assunto', array['  '])"):
            with pytest.raises(psycopg.errors.CheckViolation):
                c.execute(sql)
    # o leitor lê, mas não grava
    with como("authenticated", LEITOR) as c:
        assert c.execute("select count(*) from radar_dou_monitoramentos").fetchone()[0] == 1
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            c.execute("insert into radar_dou_monitoramentos (nome, tipo, orgao) values ('X', 'orgao', 'CONFAZ')")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            c.execute("insert into radar_dou_buscas (termo) values ('ICMS')")
    # o visitante não lê nada
    with como("anon") as c:
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            c.execute("select count(*) from radar_dou_resultados")
    # a busca: quem pede só pede (a situação é do banco); no máximo 3 esperando; depois de pedida, não muda
    with como("authenticated", ADMIN) as c:
        bid = c.execute("insert into radar_dou_buscas (termo, situacao, achados) values (' ICMS ', 'pronta', 99) returning id").fetchone()[0]
        assert c.execute("select termo, situacao, achados, pedida_por::text from radar_dou_buscas where id = %s", (bid,)).fetchone() == ("ICMS", "pedida", None, ADMIN)
        c.execute("insert into radar_dou_buscas (termo) values ('IBS')")
        c.execute("insert into radar_dou_buscas (termo) values ('CBS')")
        with pytest.raises(psycopg.errors.RaiseException, match="RADAR380"):
            c.execute("insert into radar_dou_buscas (termo) values ('IPI')")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):       # nem a permissão de mudar (o gatilho é a 2ª trava: RADAR381)
            c.execute("update radar_dou_buscas set termo = 'outro' where id = %s", (bid,))
        # resultado só o robô grava
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            c.execute("""insert into radar_dou_resultados (busca_id, inlabs_id, titulo, link) values (%s, '1', 'T', 'https://x')""", (bid,))
    # o robô anda com a busca e grava o resultado (o mesmo ato uma vez só)
    with como("service_role") as c:
        c.execute("update radar_dou_buscas set situacao = 'pronta', achados = 1 where id = %s", (bid,))
        for _ in range(2):
            c.execute("""insert into radar_dou_resultados (busca_id, inlabs_id, titulo, link) values (%s, '77', 'Ato', 'https://www.in.gov.br/a')
                         on conflict (busca_id, inlabs_id) do nothing""", (bid,))
        rid = c.execute("select id from radar_dou_resultados").fetchone()[0]
        with pytest.raises(psycopg.errors.CheckViolation):           # o link é https
            c.execute("insert into radar_dou_resultados (monitoramento_id, inlabs_id, titulo, link) values (%s, '2', 'T', 'javascript:x')", (mid,))
    assert dou.execute("select count(*) from radar_dou_resultados").fetchone()[0] == 1
    # "visto": editor e administrador; o leitor não
    with como("authenticated", EDITOR) as c:
        assert c.execute("select radar_dou_marcar_visto(array[%s]::bigint[], true)", (rid,)).fetchone()[0] == 1
        assert c.execute("select visto_por::text from radar_dou_resultados where id = %s", (rid,)).fetchone()[0] == EDITOR
        c.execute("select radar_dou_marcar_visto(array[%s]::bigint[], false)", (rid,))
        assert c.execute("select visto_em from radar_dou_resultados where id = %s", (rid,)).fetchone()[0] is None
    with como("authenticated", LEITOR) as c:
        with pytest.raises(psycopg.errors.RaiseException, match="RADAR382"):
            c.execute("select radar_dou_marcar_visto(array[%s]::bigint[], true)", (rid,))
    # apagar o monitoramento leva os resultados dele
    with como("authenticated", EDITOR) as c:
        c.execute("delete from radar_dou_monitoramentos where id = %s", (mid,))


# ------------------------------------------------------------------------------------------------ a comparação
def ato(i, titulo, texto="", ementa="", orgao="Ministério da Fazenda/Receita Federal do Brasil", tipo="Instrução Normativa", secao="DO1", dia=HOJE):
    return {"id": str(i), "titulo": titulo, "ementa": ementa, "texto": texto, "orgao": orgao, "tipo": tipo, "secao": secao, "data": dia,
            "pagina": f"https://www.in.gov.br/web/dou/-/ato-{i}"}


def _alvo(termos, exata=True, **m):
    return D.alvo_do_monitoramento({"id": 1, "tipo": m.pop("tipo", "assunto"), "termos": termos, "exata": exata, **m}, {HOJE})


def test_termos_como_no_ro_dou():
    a = ato(1, "Instrução Normativa RFB nº 2.300", texto="Altera as regras do Simples Nacional para o regime tributário das microempresas.")
    assert D.conferir(_alvo(["simples nacional"]), a)                                   # sem diferença de maiúsculas
    assert D.conferir(_alvo(["SIMPLES NACIONAL"]), a)["termo"] == "SIMPLES NACIONAL"
    assert D.conferir(_alvo(["tributario"]), a)                                         # sem acento acha com acento
    assert not D.conferir(_alvo(["tribut"]), a)                                         # exata: a palavra inteira
    assert D.conferir(_alvo(["tribut"], exata=False), a)                                # aproximada: o começo da palavra
    assert D.conferir(_alvo(['"regime tributário"']), a)                                # frase
    assert not D.conferir(_alvo(['"regime microempresas"']), a)
    assert D.conferir(_alvo(["Simples AND microempresas"]), a)
    assert D.conferir(_alvo(["Simples microempresas"]), a)                              # lado a lado = AND
    assert not D.conferir(_alvo(["Simples AND MEI"]), a)
    assert D.conferir(_alvo(["MEI OR microempresas"]), a) and D.conferir(_alvo(["MEI OU microempresas"]), a)
    assert not D.conferir(_alvo(["Simples NOT microempresas"]), a)
    assert D.conferir(_alvo(["Simples NÃO MEI"]), a)
    assert D.conferir(_alvo(["isto ou aquilo", "Simples"]), a)                          # "ou" minúsculo é palavra; basta um termo
    assert D.compilar("NOT Simples", True) is None                                      # só NOT não procura nada
    # ignorar, só no título, órgão e tipo do ato
    assert not D.conferir(_alvo(["Simples"], ignorar=["microempresas"]), a)
    assert not D.conferir(_alvo(["Simples"], campo="titulo"), a) and D.conferir(_alvo(["2.300"], campo="titulo"), a)
    assert D.conferir(_alvo(["Simples"], orgao="receita federal"), a) and not D.conferir(_alvo(["Simples"], orgao="CONFAZ"), a)
    assert D.conferir(_alvo(["Simples"], tipo_ato="instrução"), a) and not D.conferir(_alvo(["Simples"], tipo_ato="Portaria"), a)
    # órgão inteiro (sem termo): todo ato do órgão, com o começo da ementa
    o = D.conferir(_alvo([], tipo="orgao", orgao="Receita Federal"), ato(2, "Ato Declaratório", ementa="Divulga o leiaute."))
    assert o["trecho"] == "Divulga o leiaute." and o["termo"] == ""
    # o trecho: o texto original (com acento), o termo entre ⟦ ⟧ e o link oficial
    r = D.conferir(_alvo(['"regime tributario"']), a)
    assert "⟦regime tributário⟧" in r["trecho"] and r["link"] == "https://www.in.gov.br/web/dou/-/ato-1?materia=1" and r["inlabs_id"] == "1"
    longo = ato(3, "Portaria", texto=("palavra " * 200) + "Simples Nacional" + (" depois" * 200))
    t = D.conferir(_alvo(["Simples Nacional"]), longo)["trecho"]
    assert t.startswith("…") and t.endswith("…") and "⟦Simples Nacional⟧" in t and len(t) < 600


def test_link_do_inlabs_em_http_vira_https_v1621():
    """v0.162.1: no INLABS de verdade, o pdfPage vem em http:// (pesquisa.in.gov.br). O banco guarda só https://: antes o robô descartava
    todo resultado (a 1ª busca em produção leu 851 atos da Seção 1 e não achou "Receita Federal")."""
    a = ato(7, "Instrução Normativa RFB nº 2.300", texto="A Receita Federal do Brasil altera...")
    a["pagina"] = "http://pesquisa.in.gov.br/imprensa/jsp/visualiza/index.jsp?data=10/12/2026&jornal=515&pagina=19"
    r = D.conferir(_alvo(["Receita Federal"]), a)
    assert r and r["link"] == "https://pesquisa.in.gov.br/imprensa/jsp/visualiza/index.jsp?data=10/12/2026&jornal=515&pagina=19&materia=7"
    # o XML de verdade (o mesmo formato da coleta): lido por radar_inlabs.ler_xml e conferido
    xml = (b'<?xml version="1.0" encoding="UTF-8"?><xml><article id="9" idMateria="9" name="IN RFB" pubName="DO1" artType="Instru\xc3\xa7\xc3\xa3o Normativa" '
           b'pubDate="10/12/2026" artCategory="Minist\xc3\xa9rio da Fazenda/Receita Federal do Brasil" '
           b'pdfPage="http://pesquisa.in.gov.br/imprensa/jsp/visualiza/index.jsp?data=10/12/2026&amp;jornal=515&amp;pagina=19">'
           b'<body><Identifica><![CDATA[INSTRU\xc3\x87\xc3\x83O NORMATIVA RFB N\xc2\xba 2.300]]></Identifica><Ementa><![CDATA[]]></Ementa>'
           b'<Texto><![CDATA[<p class="ementa">Altera a <b>Receita Federal</b> do Brasil.</p>]]></Texto></body></article></xml>')
    lido = radar_inlabs.ler_xml(xml)
    r = D.conferir(_alvo(["Receita Federal"]), lido)
    assert r and r["link"].startswith("https://pesquisa.in.gov.br/") and "⟦Receita Federal⟧" in r["trecho"], (lido, r)


def test_varrer_baixa_cada_dia_uma_vez_e_respeita_as_secoes():
    pedidos = []
    dias = {(HOJE, "DO1"): [ato(1, "IN sobre o Simples Nacional")], (HOJE, "DO3"): [ato(2, "Edital Simples Nacional", secao="DO3")]}

    def baixar(sessao, dia, secao):
        pedidos.append((dia, secao))
        return dias.get((dia, secao), [])
    a1 = _alvo(["Simples Nacional"], secoes=["DO1"])
    a2 = _alvo(["Simples Nacional"])
    lidos = D.varrer(None, [a1, a2], baixar)
    assert sorted(pedidos) == sorted({(HOJE, s) for s in D.SECOES})                 # cada (dia, seção) uma vez, para os dois
    assert [r["inlabs_id"] for r in a1.achados] == ["1"] and sorted(r["inlabs_id"] for r in a2.achados) == ["1", "2"]
    assert lidos[id(a1)] == 1 and lidos[id(a2)] == 2


# ------------------------------------------------------------------------------------------------ a rodada do robô (PostgREST)
def test_rodada_do_robo_grava_monitoramentos_e_responde_a_busca_livre(dou, api_postgrest, monkeypatch):
    monkeypatch.setattr(radar_inlabs, "entrar", lambda sessao, *a, **k: None)
    ontem = date(2026, 12, 9)
    dias = {(HOJE, "DO1"): [ato(10, "Resolução CGSN nº 999", texto="Altera o Simples Nacional."),
                            ato(11, "Convênio ICMS nº 201", texto="Crédito presumido de ICMS.", orgao="Ministério da Fazenda/Conselho Nacional de Política Fazendária")],
            (ontem, "DO3"): [ato(12, "Edital", texto="Licitação com crédito presumido de ICMS.", secao="DO3", dia=ontem)]}
    baixados = []

    def baixar(sessao, dia, secao):
        baixados.append((dia, secao))
        return dias.get((dia, secao), [])
    dou.execute("""insert into radar_dou_monitoramentos (nome, tipo, termos) values ('Simples', 'assunto', array['Simples Nacional'])""")
    dou.execute("""insert into radar_dou_monitoramentos (nome, tipo, orgao, secoes) values ('CONFAZ', 'orgao', 'Política Fazendária', '{DO1}')""")
    dou.execute("""insert into radar_dou_monitoramentos (nome, tipo, termos, ativo) values ('Desligado', 'assunto', array['ICMS'], false)""")
    dou.execute("insert into radar_dou_buscas (termo, dias, exata) values ('\"crédito presumido\" ICMS', 5, true)")
    dou.execute("insert into radar_dou_buscas (termo) values ('NOT nada')")
    banco = Banco(api_postgrest, jwt("service_role"), prefixo="")
    r = D.rodar(banco, hoje=HOJE, baixar=baixar)
    assert r == {"monitoramentos": 2, "buscas": 1, "novos": 2}
    res = dou.execute("""select coalesce(m.nome, 'busca ' || r.busca_id), r.inlabs_id, r.secao from radar_dou_resultados r
                         left join radar_dou_monitoramentos m on m.id = r.monitoramento_id
                        order by coalesce(m.nome, 'busca ' || r.busca_id) collate "C", 2""").fetchall()     # "C": a mesma ordem em qualquer banco (o do GitHub não separa maiúsculas)
    assert res == [("CONFAZ", "11", "DO1"), ("Simples", "10", "DO1"), ("busca 1", "11", "DO1"), ("busca 1", "12", "DO3")], res
    b = dou.execute("select situacao, achados, atos_lidos, concluida_em is not null from radar_dou_buscas where id = 1").fetchone()
    assert b == ("pronta", 2, 3, True)
    assert dou.execute("select situacao, erro from radar_dou_buscas where id = 2").fetchone() == ("erro", "O termo ficou vazio: escreva uma palavra ou uma frase.")
    # a mesma rodada de novo: nada repetido; só as buscas: os monitoramentos não rodam
    assert D.rodar(banco, hoje=HOJE, baixar=baixar)["novos"] == 2
    assert dou.execute("select count(*) from radar_dou_resultados").fetchone()[0] == 4
    baixados.clear()
    assert D.rodar(banco, hoje=HOJE, baixar=baixar, so_buscas=True) == {"monitoramentos": 0, "buscas": 0, "novos": 0}
    assert baixados == []                                                         # sem busca pedida, nem entra no INLABS
    # o INLABS fora do ar: a busca vira erro com o recado (sem segredo); nada é gravado
    dou.execute("insert into radar_dou_buscas (termo) values ('IBS')")

    def fora(sessao, dia, secao):
        raise ErroDownload("INLABS indisponível (HTTP 503)")
    r = D.rodar(banco, hoje=HOJE, baixar=fora, so_buscas=True)
    assert r["erro"] == "inlabs"
    assert dou.execute("select situacao, erro from radar_dou_buscas where termo = 'IBS'").fetchone() == (
        "erro", "O INLABS (o Diário Oficial em arquivos) está fora do ar ou recusou o acesso: tente mais tarde.")


def test_sem_as_tabelas_o_robo_avisa_e_nao_fica_vermelho(monkeypatch, capsys):
    class SemTabela:
        def _pedir(self, *a, **k):
            from radar_banco import ErroBanco
            raise ErroBanco('GET radar_dou_buscas: HTTP 404 — {"code":"PGRST205"}')
    monkeypatch.setattr(D, "Banco", lambda *a, **k: SemTabela())
    assert D.main([]) == 0
    assert "rode o sql/radar-dou-busca-v0.162.0.sql" in capsys.readouterr().err


# ------------------------------------------------------------------------------------------------ a tela (aba Legislação)
from test_radar_telas import entrar, ir_aba, navegador, pagina  # noqa: E402,F401 (fixtures)


def _legislacao(pagina, email="editora@artecon.test"):
    entrar(pagina, email)
    pagina.wait_for_selector("text=Painel do dia")
    ir_aba(pagina, "Legislação")
    pagina.wait_for_selector("#dou-busca")


def test_tela_monitoramentos_resultados_visto_e_busca_livre(dou, pagina):
    acionou = []

    def funcao(rota):
        import json as _j
        acionou.append(_j.loads(rota.request.post_data or "{}"))
        rota.fulfill(status=200, content_type="application/json", body='{"acionado": true}')
    pagina.route("**/functions/v1/radar-redes", funcao)
    _legislacao(pagina)
    assert "Cadastre um monitoramento" in pagina.inner_text("#dou-busca")
    # um monitoramento de assunto: o formulário pede o termo; salvo, aparece na lista
    pagina.click("[data-acao=dou-novo]")
    pagina.wait_for_selector("#dou-form")
    pagina.fill("#dou-nome", "Simples Nacional")
    pagina.click("#dou-form button.btn:not(.sec)")
    pagina.wait_for_selector("#recado >> text=Escreva ao menos um termo")
    pagina.fill("#dou-termos", '"Simples Nacional"\nCGSN\n')
    pagina.uncheck("#dou-form input[name=secoes][value=DO3E]")
    pagina.click("#dou-form button.btn:not(.sec)")
    pagina.wait_for_selector("#recado >> text=Monitoramento salvo")
    m = dou.execute("select id, termos, secoes, exata, tipo from radar_dou_monitoramentos").fetchone()
    assert m[1:] == (['"Simples Nacional"', "CGSN"], ["DO1", "DO1E", "DO3"], True, "assunto")
    # órgão inteiro: o órgão é obrigatório (o rádio troca o rótulo)
    pagina.click("[data-acao=dou-novo]")
    pagina.check("#dou-form input[name=tipo][value=orgao]")
    assert "obrigatório" in pagina.inner_text('label[for="dou-orgao"]')
    pagina.fill("#dou-nome", "CONFAZ")
    pagina.click("#dou-form button.btn:not(.sec)")
    pagina.wait_for_selector("#recado >> text=Escreva o órgão")
    pagina.fill("#dou-orgao", "Conselho Nacional de Política Fazendária")
    pagina.click("#dou-form button.btn:not(.sec)")
    pagina.wait_for_selector("#recado >> text=Monitoramento salvo")
    # o robô achou: o resultado aparece agrupado, com o termo destacado e o link oficial; "marcar como visto"
    dou.execute("""insert into radar_dou_resultados (monitoramento_id, inlabs_id, data_publicacao, secao, orgao, tipo, titulo, trecho, termo, link)
                   values (%s, '900', current_date, 'DO1', 'Comitê Gestor do Simples Nacional', 'Resolução', 'Resolução CGSN nº 999',
                           'Altera o ⟦Simples Nacional⟧ <b>sem tag</b>', '"Simples Nacional"', 'https://www.in.gov.br/web/dou/-/res-999?materia=900')""", (m[0],))
    pagina.reload()
    pagina.wait_for_selector("text=Painel do dia")
    ir_aba(pagina, "Legislação")
    pagina.wait_for_selector("#dou-busca .dou-ato")
    assert pagina.inner_text("#dou-busca .dou-ato mark") == "Simples Nacional"
    assert "<b>sem tag</b>" in pagina.inner_text("#dou-busca .dou-ato") and pagina.locator("#dou-busca .dou-ato b").count() == 0   # texto, nunca HTML
    assert pagina.get_attribute("#dou-busca .dou-ato a", "href") == "https://www.in.gov.br/web/dou/-/res-999?materia=900"
    assert pagina.inner_text("#dou-n-novos") == "1"
    pagina.click("#dou-busca [data-acao=dou-visto]")
    pagina.wait_for_function("() => document.querySelector('#dou-n-novos')?.textContent === '0'")
    assert dou.execute("select visto_em is not null from radar_dou_resultados").fetchone()[0]
    assert "Nada novo nos monitoramentos" in pagina.inner_text("#dou-busca .dou-res")
    pagina.click("[data-acao=dou-filtro][data-valor=todos]")
    pagina.wait_for_selector("#dou-busca .dou-ato.dou-visto")
    # a busca livre: grava o pedido e aciona o robô (o termo não vai na função)
    pagina.fill("#dou-q", '"crédito presumido" AND ICMS')
    pagina.select_option("#dou-dias", "30")
    pagina.click("#dou-busca-form button.btn")
    pagina.wait_for_selector("#recado >> text=o robô começou a procurar")
    b = dou.execute("select id, termo, dias, secoes, exata, situacao from radar_dou_buscas").fetchone()
    assert b[1:] == ('"crédito presumido" AND ICMS', 30, ["DO1", "DO1E", "DO3", "DO3E"], True, "pedida")
    assert acionou == [{"acao": "acionar_dou"}]
    assert "na fila do robô" in pagina.inner_text("#dou-busca .dou-buscas")
    # o robô termina: a tela confere sozinha (15 s) e mostra; "Ver os resultados"
    with como("service_role") as c:
        c.execute("insert into radar_dou_resultados (busca_id, inlabs_id, titulo, trecho, link, secao, data_publicacao) values (%s, '5', 'Convênio ICMS nº 201', 'concede ⟦crédito presumido⟧ de ICMS', 'https://www.in.gov.br/x?materia=5', 'DO1', current_date)", (b[0],))
        c.execute("update radar_dou_buscas set situacao = 'pronta', achados = 1, atos_lidos = 4210, concluida_em = now() where id = %s", (b[0],))
    pagina.wait_for_selector("#dou-busca .dou-buscas >> text=1 encontrada(s) em 4.210 atos", timeout=25000)
    pagina.click("[data-acao=dou-busca-ver]")
    pagina.wait_for_selector("#dou-busca .dou-buscas .dou-ato >> text=Convênio ICMS nº 201")
    # sem a função nova (versão antiga): o pedido fica e a reserva de 20 minutos pega
    pagina.unroute("**/functions/v1/radar-redes")
    pagina.route("**/functions/v1/radar-redes", lambda rota: rota.fulfill(status=400, content_type="application/json", body='{"message":"Ação desconhecida."}'))
    pagina.fill("#dou-q", "IBS")
    pagina.click("#dou-busca-form button.btn")
    pagina.wait_for_selector("#recado >> text=o robô pega em até 20 minutos")
    # editar e desligar um monitoramento; excluir leva os resultados
    pagina.click(f"[data-acao=dou-ativar][data-id='{m[0]}']")
    pagina.wait_for_function("() => !!document.querySelector('.dou-mon.dou-desligado')")
    assert dou.execute("select ativo from radar_dou_monitoramentos where id = %s", (m[0],)).fetchone()[0] is False
    pagina.on("dialog", lambda d: d.accept())
    pagina.click(f"[data-acao=dou-excluir][data-id='{m[0]}']")
    pagina.wait_for_selector("#recado >> text=Monitoramento excluído")
    assert dou.execute("select count(*) from radar_dou_resultados where monitoramento_id is not null").fetchone()[0] == 0


def test_tela_do_leitor_e_sem_o_banco_novo(dou, pagina):
    dou.execute("insert into radar_dou_monitoramentos (nome, tipo, termos) values ('Reforma', 'assunto', array['IBS'])")
    _legislacao(pagina, "leitor@artecon.test")
    texto = pagina.inner_text("#dou-busca")
    assert "Reforma" in texto and "Só o editor e o administrador pedem a busca." in texto
    assert pagina.locator("#dou-busca-form, [data-acao=dou-novo], [data-acao=dou-editar]").count() == 0
    # sem o SQL da v0.162.0: o aviso, e o resto da aba Legislação continua
    pagina.route("**/rest/v1/radar_dou_monitoramentos*", lambda rota: rota.fulfill(status=404, content_type="application/json",
                 body='{"code":"PGRST205","message":"Could not find the table public.radar_dou_monitoramentos"}'))
    pagina.reload()
    pagina.wait_for_selector("text=Painel do dia")
    ir_aba(pagina, "Legislação")
    pagina.wait_for_selector("#dou-busca .aviso")
    assert "sql/radar-dou-busca-v0.162.0.sql" in pagina.inner_text("#dou-busca") and pagina.locator("h2.leg-normas").count() == 1
