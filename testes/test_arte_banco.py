"""v0.153.0: a Arte das notícias gravada no banco (radar_conteudos.arte).

  * no banco: gravar só a arte não muda a data do conteúdo (a trava do Salvar do texto), não derruba a aprovação nem a autorização do
    site, não vai para a trilha (Histórico); a coluna só aceita objeto até 20 000 caracteres; o leitor não grava;
  * a migração sql/radar-arte-v0.153.0.sql roda duas vezes sobre o banco instalado (evidência: três "true") e a reversão desfaz;
  * na tela: o molde, as cores, o formato e os textos escolhidos no bloco Arte voltam depois de recarregar e para outro usuário; o leitor
    vê a arte gravada e o que ele mexe não vai ao banco; sem a coluna (migração não rodada) a tela segue como antes, só na tela.

Dados de mentira (os usuários e o assunto de teste da suíte).
"""
from __future__ import annotations

import json

import psycopg
import pytest

from conftest import ADMIN, EDITOR, LEITOR, RAIZ, como, psql
from test_radar_banco import aprovar, cenario_publicavel, pauta  # noqa: F401 (fixture: a assinatura com o CNPJ e o CRC)
from test_radar_telas import (abrir_assunto, com_imagem, com_kit_v42, entrar, navegador, pagina,  # noqa: F401 (fixtures)
                              por_etapas, pronto_para_o_site)

ARTE = {"estilo": {"molde": "alerta", "paleta": "marinho"}, "formato": "carrossel",
        "textos": {"titulo": "Título só da arte", "apoio": "Apoio da arte", "cartoes": []}}


# ------------------------------------------------------------------ banco
def test_gravar_a_arte_nao_mexe_na_data_na_aprovacao_na_autorizacao_nem_na_trilha(limpo):
    a, c = cenario_publicavel(limpo)
    aprovar(c)
    lido = limpo.execute("select atualizado_em from radar_conteudos where id = %s", (c,)).fetchone()[0]
    with como("authenticated", ADMIN) as x:
        envio = x.execute("select radar_autorizar_site(%s, 'Tributário', %s)", (c, lido)).fetchone()[0]
    trilha = limpo.execute("select count(*) from radar_auditoria where tabela = 'radar_conteudos'").fetchone()[0]
    limpo.execute("update teste.ajustes set conferencia_automatica = false")      # o gatilho só dos testes regrava a conferência
    try:
        with como("authenticated", EDITOR) as x:
            assert x.execute("update radar_conteudos set arte = %s where id = %s returning id", (json.dumps(ARTE), c)).fetchall() == [(c,)]
    finally:
        limpo.execute("update teste.ajustes set conferencia_automatica = true")
    linha = limpo.execute("select atualizado_em, status, arte from radar_conteudos where id = %s", (c,)).fetchone()
    assert linha == (lido, "aprovado", ARTE)
    assert limpo.execute("select situacao from radar_site_envios where id = %s", (envio,)).fetchone()[0] == "autorizado"
    assert limpo.execute("select count(*) from radar_auditoria where tabela = 'radar_conteudos'").fetchone()[0] == trilha
    # o texto mudou junto: aí vale a regra de sempre (data nova, volta para revisão) e a trilha guarda o texto, sem a arte
    with como("authenticated", EDITOR) as x:
        x.execute("update radar_conteudos set corpo = corpo || ' Mais.', arte = '{}' where id = %s", (c,))
    assert limpo.execute("select atualizado_em > %s, status from radar_conteudos where id = %s", (lido, c)).fetchone() == (True, "em_revisao")
    antes, depois = limpo.execute("""select antes, depois from radar_auditoria where tabela = 'radar_conteudos' and registro_id = %s
                                      order by id desc limit 1""", (str(c),)).fetchone()
    assert "arte" not in antes and "arte" not in depois and depois["corpo"].endswith(" Mais.")


def test_a_arte_so_aceita_objeto_pequeno_e_o_leitor_nao_grava(limpo):
    a, c = cenario_publicavel(limpo)
    for ruim in ("[]", '"texto"', json.dumps({"textos": {"titulo": "x" * 20001}})):
        with como("authenticated", EDITOR) as x, pytest.raises(psycopg.errors.CheckViolation, match="radar_conteudos_arte"):
            x.execute("update radar_conteudos set arte = %s where id = %s", (ruim, c))
    with como("authenticated", LEITOR) as x:
        assert x.execute("update radar_conteudos set arte = %s where id = %s returning id", (json.dumps(ARTE), c)).fetchall() == []
    assert limpo.execute("select arte from radar_conteudos where id = %s", (c,)).fetchone()[0] == {}


def test_migracao_roda_duas_vezes_e_a_reversao_desfaz(limpo):
    try:
        r = psql(RAIZ / "sql" / "radar-arte-reversao.sql")
        assert r.returncode == 0, r.stderr
        assert limpo.execute("""select count(*) from information_schema.columns
                                 where table_name = 'radar_conteudos' and column_name = 'arte'""").fetchone()[0] == 0
        for nome in ("radar_fn_atualizado_em()", "radar_fn_auditar()"):
            assert "'arte'" not in limpo.execute("select pg_get_functiondef(%s::regprocedure)", (nome,)).fetchone()[0]
    finally:
        for _ in range(2):
            r = psql(RAIZ / "sql" / "radar-arte-v0.153.0.sql")
            assert r.returncode == 0, r.stderr
            assert [linha for linha in r.stdout.splitlines() if "|" in linha] == [
                "coluna arte em radar_conteudos|true", "a data do conteúdo ignora a arte|true", "a trilha ignora a arte|true"]
    # as funções da migração são as do setup (o setup e a migração dão o mesmo banco)
    setup = (RAIZ / "sql" / "radar-setup-v0.50.0.sql").read_text(encoding="utf-8")
    migracao = (RAIZ / "sql" / "radar-arte-v0.153.0.sql").read_text(encoding="utf-8")
    for inicio in ("create or replace function public.radar_fn_atualizado_em()", "create or replace function public.radar_fn_auditar()"):
        i = migracao.index(inicio)
        corpo = migracao[i:migracao.index("end $$;", i)]
        assert corpo in setup, inicio


# ------------------------------------------------------------------ tela
def _assunto_com_arte(pagina, db, email="admin@artecon.test"):
    a, c = pronto_para_o_site(db)
    com_imagem(db, c, tamanho=(1200, 800), ia=True)
    com_kit_v42(db, c)
    por_etapas(pagina)
    entrar(pagina, email)
    pagina.wait_for_selector("text=Painel do dia")
    abrir_assunto(pagina, "Informativo de teste")
    pagina.click(f"#bloco-arte-{c} > summary")
    pagina.wait_for_selector(f"#arte-galeria-{c}")
    return c


def _reabrir(pagina, c):
    pagina.reload()
    pagina.wait_for_selector("text=Painel do dia")
    abrir_assunto(pagina, "Informativo de teste")
    pagina.click(f"#bloco-arte-{c} > summary")
    pagina.wait_for_selector(f"#arte-galeria-{c}")


def _arte_no_banco(db, c, esperado=None, vezes=40):
    import time
    for _ in range(vezes):
        arte = db.execute("select arte from radar_conteudos where id = %s", (c,)).fetchone()[0]
        if esperado is None or esperado(arte):
            return arte
        time.sleep(0.25)
    return arte


def test_a_escolha_da_arte_volta_depois_de_recarregar_e_para_outro_usuario(pagina, pauta):
    c = _assunto_com_arte(pagina, pauta)
    lido = pauta.execute("select atualizado_em from radar_conteudos where id = %s", (c,)).fetchone()[0]
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="alerta"]')
    pagina.wait_for_selector(f'#arte-galeria-{c} [data-molde="alerta"][aria-pressed=true]')
    pagina.check(f"#arte-b-{c} .arte-formato[value=carrossel]")
    arte = _arte_no_banco(pauta, c, lambda a: a.get("formato") == "carrossel" and a.get("estilo", {}).get("molde") == "alerta")
    assert arte["formato"] == "carrossel" and arte["estilo"]["molde"] == "alerta", arte
    # a data do texto não mudou: o Salvar do texto aberto antes continua valendo
    assert pauta.execute("select atualizado_em from radar_conteudos where id = %s", (c,)).fetchone()[0] == lido
    _reabrir(pagina, c)
    assert pagina.get_attribute(f'#arte-galeria-{c} [data-molde="alerta"]', "aria-pressed") == "true"
    assert pagina.is_checked(f"#arte-b-{c} .arte-formato[value=carrossel]")
    # outro usuário (a editora) vê a mesma escolha
    pagina.click('header button[data-acao="sair"]')
    pagina.wait_for_selector("#email")
    entrar(pagina, "editora@artecon.test")
    pagina.wait_for_selector("text=Painel do dia")
    abrir_assunto(pagina, "Informativo de teste")
    pagina.click(f"#bloco-arte-{c} > summary")
    pagina.wait_for_selector(f'#arte-galeria-{c} [data-molde="alerta"][aria-pressed=true]')
    # voltar ao Padrão do Radar também grava (o molde sai do banco)
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde=""]')
    arte = _arte_no_banco(pauta, c, lambda a: "estilo" not in a)
    assert "estilo" not in arte and arte.get("formato") == "carrossel", arte


def test_textos_da_arte_gravados_e_o_leitor_so_ve(pagina, pauta):
    c = _assunto_com_arte(pagina, pauta)
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="alerta"]')
    pagina.wait_for_selector(f"#arte-textos-{c}")
    pagina.evaluate(f"() => {{ const d = document.querySelector('#arte-textos-{c}'); d.open = true; }}")
    pagina.fill(f"#arte-titulo-{c}", "Título só da arte")
    arte = _arte_no_banco(pauta, c, lambda a: a.get("textos", {}).get("titulo") == "Título só da arte")
    assert arte["textos"]["titulo"] == "Título só da arte", arte
    assert pauta.execute("select titulo from radar_conteudos where id = %s", (c,)).fetchone()[0] == "Informativo de teste"  # o site: o aprovado
    # o leitor abre: vê o molde e o título da arte gravados; o que ele escolhe fica só na tela dele
    pagina.click('header button[data-acao="sair"]')
    pagina.wait_for_selector("#email")
    entrar(pagina, "leitor@artecon.test")
    pagina.wait_for_selector("text=Painel do dia")
    abrir_assunto(pagina, "Informativo de teste")
    assert pagina.evaluate(f"() => estiloRedeDe({c})?.molde") == "alerta"
    assert pagina.evaluate(f"() => textosDaArte(E.conteudoDados[{c}].c).titulo") == "Título só da arte"
    pedidos = []
    pagina.on("request", lambda r: pedidos.append(r.url) if r.method == "PATCH" else None)
    pagina.evaluate(f"() => {{ E.formatoRede[{c}] = 'reel'; document.body.click(); }}")
    pagina.wait_for_timeout(1200)
    assert pedidos == [] and _arte_no_banco(pauta, c, vezes=1).get("formato") is None


def test_sem_a_coluna_a_tela_segue_como_antes(pagina, pauta):
    """Banco sem a migração v0.153.0: a escolha fica só na tela, sem erro e sem pedido ao banco."""
    try:
        r = psql(RAIZ / "sql" / "radar-arte-reversao.sql")
        assert r.returncode == 0, r.stderr
        pauta.execute("notify pgrst, 'reload schema'")
        c = _assunto_com_arte(pagina, pauta)
        pedidos = []
        pagina.on("request", lambda r: pedidos.append(r.url) if r.method == "PATCH" else None)
        pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="alerta"]')
        pagina.wait_for_selector(f'#arte-galeria-{c} [data-molde="alerta"][aria-pressed=true]')
        pagina.wait_for_timeout(1200)
        assert pedidos == [] and pagina.evaluate("() => Object.keys(E.arteSalva || {}).length") == 0
    finally:
        r = psql(RAIZ / "sql" / "radar-arte-v0.153.0.sql")
        assert r.returncode == 0, r.stderr
        pauta.execute("notify pgrst, 'reload schema'")


# ------------------------------------------------------------------ v0.153.1: os textos da arte desatualizados
def test_textos_da_arte_avisam_quando_o_texto_muda_depois_do_ajuste_v1531(pagina, pauta):
    """Os Textos da arte guardam a marca do texto de quando foram ajustados. O texto (ou o kit) mudou depois: o bloco Arte avisa (aberto,
    com o resumo marcado) até puxar de novo do texto aprovado ou "Conferi: manter os meus textos". Sem mudança, nada de aviso."""
    c = _assunto_com_arte(pagina, pauta)
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="alerta"]')
    pagina.wait_for_selector(f"#arte-textos-{c}")
    pagina.evaluate(f"() => {{ document.querySelector('#arte-textos-{c}').open = true; }}")
    pagina.fill(f"#arte-titulo-{c}", "Prazo até 31/01 na arte")
    arte = _arte_no_banco(pauta, c, lambda a: a.get("textos", {}).get("titulo") == "Prazo até 31/01 na arte" and a["textos"].get("base"))
    marca = arte["textos"]["base"]
    assert marca and pagina.locator(f"#arte-desatualizada-{c}").count() == 0
    # recarregar sem mudar o texto: a marca bate, nada de aviso
    _reabrir(pagina, c)
    assert pagina.locator(f"#arte-desatualizada-{c}").count() == 0
    assert "a conferir" not in pagina.inner_text(f"#bloco-arte-{c} > summary")
    # o texto muda (outra pessoa, ou a revisão da IA): ao reabrir, o aviso aparece com o bloco dos textos aberto
    pauta.execute("update radar_conteudos set corpo = replace(corpo, '31/01', '28/02') where id = %s", (c,))
    _reabrir(pagina, c)
    pagina.wait_for_selector(f"#arte-textos-{c}[open] #arte-desatualizada-{c}")
    assert "a conferir" in pagina.inner_text(f"#bloco-arte-{c} > summary")
    assert pagina.input_value(f"#arte-titulo-{c}") == "Prazo até 31/01 na arte"                  # o ajuste não some sozinho
    # "Conferi: manter os meus textos": o aviso sai e a marca nova vai ao banco
    pagina.click(f"#arte-desatualizada-{c} [data-acao=arte-manter]")
    pagina.wait_for_selector(f"#arte-desatualizada-{c}", state="detached")
    arte = _arte_no_banco(pauta, c, lambda a: a.get("textos", {}).get("base") not in (None, marca))
    assert arte["textos"]["base"] != marca and arte["textos"]["titulo"] == "Prazo até 31/01 na arte", arte
    assert "a conferir" not in pagina.inner_text(f"#bloco-arte-{c} > summary")
    # o kit muda (a IA refez os cartões; o kit novo sai sem a marca de desatualizado que a troca do texto pôs): avisa de novo; "Puxar de novo" volta ao texto aprovado e tira os textos do banco
    pauta.execute("""update radar_conteudos set kit_ia = jsonb_set(kit_ia - 'desatualizado', '{cartoes,0,titulo}', '"Cartão refeito pela IA"')
                      where id = %s""", (c,))
    _reabrir(pagina, c)
    pagina.wait_for_selector(f"#arte-desatualizada-{c}")
    pagina.click(f"#arte-desatualizada-{c} [data-acao=arte-puxar]")
    pagina.wait_for_selector(f"#arte-desatualizada-{c}", state="detached")
    arte = _arte_no_banco(pauta, c, lambda a: "textos" not in a)
    assert "textos" not in arte and arte["estilo"]["molde"] == "alerta", arte
    assert pagina.input_value(f"#arte-titulo-{c}") == "Informativo de teste"


def test_textos_da_arte_sem_marca_e_quem_so_le_v1531(pagina, pauta):
    """Os textos ajustados antes da v0.153.1 (sem a marca) não avisam; o leitor vê o aviso, mas sem os botões."""
    a, c = pronto_para_o_site(pauta)
    com_imagem(pauta, c, tamanho=(1200, 800), ia=True)
    com_kit_v42(pauta, c)
    pauta.execute("update radar_conteudos set arte = %s where id = %s",
                  (json.dumps({"estilo": {"molde": "alerta", "paleta": "marinho"}, "textos": {"titulo": "Sem marca", "apoio": ""}}), c))
    por_etapas(pagina)
    entrar(pagina, "leitor@artecon.test")
    pagina.wait_for_selector("text=Painel do dia")
    abrir_assunto(pagina, "Informativo de teste")
    assert pagina.evaluate(f"() => textosDaArte(E.conteudoDados[{c}].c)") ["desatualizado"] is False
    pagina.evaluate(f"() => {{ E.arteTextos[{c}].base = 'marca-velha'; }}")
    html = pagina.evaluate(f"() => {{ const d = E.conteudoDados[{c}]; return blocoTextosArte(d.c, estiloRedeDe({c}), false, false); }}")
    assert "arte-desatualizada" in html and "arte-manter" not in html and "arte-puxar" not in html
