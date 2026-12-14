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
    _rolagem_parada(pagina)                       # v0.160.0: abrir pelo título traz o bloco para a tela (rolagem suave)
    return c


def _rolagem_parada(pagina):
    """A rolagem suave começa dois quadros depois do clique (trazerAoMeio): espera ela começar e parar (a posição igual por 300 ms)."""
    pagina.wait_for_timeout(400)
    pagina.wait_for_function("() => new Promise(ok => { const y = scrollY; setTimeout(() => ok(Math.abs(scrollY - y) < 1), 300); })")


def _reabrir(pagina, c):
    pagina.reload()
    pagina.wait_for_selector("text=Painel do dia")
    abrir_assunto(pagina, "Informativo de teste")
    pagina.click(f"#bloco-arte-{c} > summary")
    pagina.wait_for_selector(f"#arte-galeria-{c}")
    _rolagem_parada(pagina)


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


# ------------------------------------------------------------------ v0.154.0: o molde preenchido com a própria notícia
def test_molde_vem_preenchido_com_a_noticia_e_os_campos_sao_ajustaveis_v154(pagina, pauta):
    """Os moldes não mostram mais só o título: os itens do Checklist vêm dos cartões do kit, o rótulo da categoria, a fonte do crédito; a
    galeria desenha cada molde com a notícia (não com o exemplo do molde); os campos aparecem nos Textos da arte, ajustáveis e gravados."""
    c = _assunto_com_arte(pagina, pauta)
    pauta.execute("update radar_conteudos set fonte_credito = 'Receita Federal' where id = %s", (c,))
    _reabrir(pagina, c)
    itens_kit = "Quem é afetado\nO que fazer\nOnde ler mais"
    # a amostra da galeria: o Checklist com os itens da notícia (antes: os itens de exemplo do molde)
    mini = pagina.evaluate(f"() => arteMini(E.conteudoDados[{c}].c, SM.M.checklist, null).d")
    assert mini["itens"] == itens_kit and mini["titulo"] == "Informativo de teste"
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="checklist"]')
    pagina.wait_for_selector(f"#arte-campos-{c} #arte-m-itens-{c}", state="attached")
    assert pagina.input_value(f"#arte-m-itens-{c}") == itens_kit
    lam = pagina.evaluate(f"() => {{ const d = E.conteudoDados[{c}]; return laminasDaNoticia(d.c, d.capa, estiloRedeDe({c}))[0]; }}")
    assert lam["itens"] == itens_kit.split("\n") and lam["estilo"]["d"]["itens"] == itens_kit
    # Radar Notícias: o rótulo (a categoria do site, ou "Radar Notícias") e a fonte
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="noticias"]')
    pagina.wait_for_selector(f"#arte-m-nota-{c}", state="attached")
    assert pagina.input_value(f"#arte-m-nota-{c}") == "Fonte: Receita Federal"
    assert pagina.input_value(f"#arte-m-eyebrow-{c}") != ""
    # ajustar um campo do molde: vai à lâmina e ao banco
    pagina.evaluate(f"() => {{ document.querySelector('#arte-textos-{c}').open = true; }}")
    pagina.fill(f"#arte-m-eyebrow-{c}", "Prazo da Receita")
    arte = _arte_no_banco(pauta, c, lambda a: a.get("textos", {}).get("campos", {}).get("eyebrow") == "Prazo da Receita")
    assert arte["textos"]["campos"]["eyebrow"] == "Prazo da Receita", arte
    assert pagina.evaluate(f"() => {{ const d = E.conteudoDados[{c}]; return laminasDaNoticia(d.c, d.capa, estiloRedeDe({c}))[0].estilo.d.eyebrow; }}") == "Prazo da Receita"
    assert pagina.locator(f"#arte-avisos-{c} .arte-problema").count() == 0


def test_numero_fora_do_texto_aprovado_trava_e_dados_sem_numeros_avisam_v154(pagina, pauta):
    """Número escrito na arte que não está no texto aprovado aparece em vermelho e trava a autorização; o 31/01 do texto passa. Os Dados e
    indicadores sem números no texto pedem os números (ou outro molde)."""
    c = _assunto_com_arte(pagina, pauta)
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="checklist"]')
    pagina.wait_for_selector(f"#arte-m-itens-{c}", state="attached")
    pagina.evaluate(f"() => {{ document.querySelector('#arte-textos-{c}').open = true; }}")
    pagina.fill(f"#arte-m-itens-{c}", "Prazo até 31/01\nMulta de 20%")
    pagina.wait_for_selector(f"#arte-avisos-{c} .arte-problema")
    aviso = pagina.inner_text(f"#arte-avisos-{c} .arte-problema")
    assert "20" in aviso and "31/01" not in aviso
    probs = pagina.evaluate(f"() => arteProblemas(E.conteudoDados[{c}].c, estiloRedeDe({c}))")
    assert len(probs) == 1 and "Número que não está no texto aprovado: 20" in probs[0]
    pagina.fill(f"#arte-m-itens-{c}", "Prazo até 31/01\nConfira a opção")
    pagina.wait_for_function(f"() => !document.querySelector('#arte-avisos-{c} .arte-problema')")
    # Dados e indicadores: o texto de teste não tem linha "rótulo: número" — os itens ficam vazios e a arte pede os números
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="dados"]')
    pagina.wait_for_selector(f"#arte-m-itens-{c}", state="attached")
    pagina.evaluate(f"() => {{ delete E.arteTextos[{c}]; redesenharArteB({c}); }}")
    pagina.wait_for_selector(f"#arte-avisos-{c} .arte-problema")
    assert "Dados e indicadores" in pagina.inner_text(f"#arte-avisos-{c}")
    # com linhas "rótulo: número" no texto, os Dados vêm preenchidos (e os números estão no texto)
    auto = pagina.evaluate(f"""() => {{ const d = E.conteudoDados[{c}]; const c2 = {{...d.c, corpo:d.c.corpo + '\\n\\n- 2026: 10%\\n- 2027: 25%'}};
      E.conteudoDados[{c}] = {{...d, c:c2}}; return arteCamposAuto(c2, SM.M.dados); }}""")
    assert auto["itens"] == "2026 · 10\n2027 · 25" and auto["unidade"] == "%"
    assert pagina.evaluate(f"() => arteProblemas(E.conteudoDados[{c}].c, estiloRedeDe({c}))") == []


def test_previa_ao_lado_da_arte_muda_a_cada_escolha_v155(pagina, pauta):
    """Como no modelo aprovado: a prévia fica ao lado das opções da Arte (antes, o “Como fica” vinha no fim do bloco, longe do clique), com
    as abas Site, Instagram e Facebook e a arte do molde na moldura do post; cada escolha muda a prévia; no reel, a prévia toca a animação e
    diz o som escolhido; fechada a Arte, a prévia lateral mostra nas redes a arte do molde (antes, só a imagem da publicação)."""
    c = _assunto_com_arte(pagina, pauta)
    pagina.evaluate(f"() => document.querySelector('#arte-b-{c}').scrollIntoView({{block:'start'}})")      # medido com o bloco no alto
    _rolagem_parada(pagina)
    op = pagina.locator(f"#arte-b-{c} .arte-opcoes").bounding_box()
    pv = pagina.locator(f"#arte-previa-{c}").bounding_box()
    assert pv["x"] >= op["x"] + op["width"] - 1 and abs(pv["y"] - op["y"]) < 60, (op, pv)          # lado a lado
    assert pagina.locator(f"#arte-previa-{c} .pv-rede #arte-laminas-{c}").count() == 1
    assert pagina.get_attribute(f"#arte-previa-{c}", "data-canal") == "instagram"
    assert pagina.is_visible("#previa-b .pb-na-arte") and not pagina.is_visible("#previa-b .previa-b-corpo")
    pronta = f"() => {{ const i = [...document.querySelectorAll('#arte-laminas-{c} img.peca-arte')]; return i.length && i.every(x => !x.dataset.pendente && x.complete && x.naturalWidth); }}"
    nomes = pagina.evaluate("() => ({n:SM.M.noticias.nome, k:SM.M.checklist.nome, a:SM.ANIM[SM.M.noticias.padrao.anim]})")
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="noticias"]')
    pagina.wait_for_function(pronta)
    um = pagina.get_attribute(f"#arte-laminas-{c} img.peca-arte", "src")
    assert pagina.inner_text(f"#arte-previa-nome-{c}") == f"Instagram · Molde {nomes['n']} · foto única · {nomes['a']}"   # v0.159.0: e a animação
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="checklist"]')
    pagina.wait_for_function(f"a => document.querySelector('#arte-laminas-{c} img.peca-arte:not([data-pendente])')?.src !== a", arg=um)
    assert nomes["k"] in pagina.inner_text(f"#arte-previa-nome-{c}")
    pagina.wait_for_function(pronta)                                    # todas as lâminas montadas antes de guardar a imagem
    pagina.wait_for_timeout(300)                                        # e nenhum redesenho atrasado a caminho
    pagina.wait_for_function(pronta)
    dois = pagina.get_attribute(f"#arte-laminas-{c} img.peca-arte", "src")
    # as abas: só a moldura muda (a arte montada fica)
    pagina.click(f"#arte-previa-{c} [data-acao=arte-vista][data-canal=facebook]")
    assert pagina.get_attribute(f"#arte-previa-{c}", "data-canal") == "facebook"
    assert pagina.is_visible(f"#arte-previa-{c} .pb-legenda.pv-fb") and not pagina.is_visible(f"#arte-previa-{c} .pb-legenda.pv-ig")
    assert pagina.get_attribute(f"#arte-laminas-{c} img.peca-arte", "src") == dois
    assert pagina.inner_text(f"#arte-previa-nome-{c}").startswith("Facebook · ")
    pagina.click(f"#arte-previa-{c} [data-acao=arte-vista][data-canal=site]")
    assert pagina.is_visible(f"#arte-previa-{c} .pv-site") and not pagina.is_visible(f"#arte-laminas-{c}")
    assert "sem molde" in pagina.inner_text(f"#arte-previa-{c} .pv-site")
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="noticias"]')           # escolher o molde volta para a rede
    pagina.wait_for_selector(f"#arte-previa-{c}[data-canal=instagram]")
    # o reel: a prévia ao lado anima e diz o som
    pagina.check(f"input[name=arte-formato-{c}][value=reel]")
    pagina.wait_for_selector(f"#arte-previa-{c} #arte-reel-canvas-{c}")
    assert "Reel de" in pagina.inner_text(f"#arte-previa-nome-{c}") and "Sem narração" in pagina.inner_text(f"#arte-som-{c}")
    quadro = f"() => document.querySelector('#arte-reel-canvas-{c}').toDataURL('image/jpeg', .5)"
    pagina.wait_for_timeout(300)
    q1 = pagina.evaluate(quadro)
    pagina.wait_for_timeout(700)
    assert pagina.evaluate(quadro) != q1                                                     # anima
    pagina.select_option(f"#arte-reel-voz-{c}", "feminina")
    pagina.wait_for_function(f"() => document.querySelector('#arte-som-{c}').textContent.includes('Voz feminina')")
    # fechada a Arte, a prévia lateral mostra a arte do molde nas redes
    pagina.check(f"input[name=arte-formato-{c}][value=foto]")
    pagina.wait_for_function(pronta)
    pagina.click(f"#bloco-arte-{c} > summary")
    pagina.wait_for_selector("#previa-b .previa-b-corpo", state="visible")
    pagina.wait_for_selector("#previa-b [data-acao=previa-b][data-canal=instagram][aria-pressed=true]")      # refeita no "toggle" (logo depois)
    pagina.wait_for_function(f"() => {{ const i = document.querySelector('#previa-b img[data-pb-arte]'); return i && i.src !== E.conteudoDados[{c}].capa; }}")
    assert f"Molde {nomes['n']}" in pagina.inner_text("#previa-b .pb-arte-rot")
    pagina.click("#previa-b [data-acao=previa-b][data-canal=site]")
    assert pagina.locator("#previa-b img[data-pb-arte]").count() == 0                          # no site, a imagem da publicação


def test_a_arte_se_mexe_na_previa_e_nas_miniaturas_v156(pagina, pauta):
    """Como nos vídeos de modelo: a capa na prévia toca a entrada do molde (um canvas por cima do desenho do molde, a lâmina pronta
    continua a imagem que vai ao ar) e as miniaturas da galeria também se mexem; o carrossel anima só a capa, com a página “1/4”."""
    c = _assunto_com_arte(pagina, pauta)
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="checklist"]')
    pagina.wait_for_selector(f"#arte-laminas-{c} figure canvas.arte-anim")
    assert pagina.locator(f"#arte-laminas-{c} img.peca-arte").count() == 1            # a lâmina pronta continua lá (o arquivo)
    quadros = pagina.evaluate("() => { const c = ARTE_ANIM.capa; const q = t => (c.desenhar(t), c.cv.toDataURL('image/jpeg', .6));"
                              " return [q(0.15), q(0.6), q(c.dur + 1)]; }")
    assert len(set(quadros)) == 3                                                     # a entrada muda de quadro em quadro
    pagina.wait_for_function("() => ARTE_ANIM.raf !== 0")                             # o laço está rodando
    n = pagina.locator(f"#arte-galeria-{c} canvas[data-arte-mini]").count()
    assert pagina.evaluate("() => ARTE_ANIM.minis.length") == n
    mini = pagina.evaluate("() => { const x = ARTE_ANIM.minis.find(m => m.cv.dataset.arteMini === 'checklist');"
                           " const q = t => (x.desenhar(t), x.cv.toDataURL('image/jpeg', .6)); return [q(0.2), q(x.dur + 1)]; }")
    assert mini[0] != mini[1]
    # o carrossel: só a capa anima, com a página
    pagina.check(f"input[name=arte-formato-{c}][value=carrossel]")
    pagina.wait_for_function(f"() => document.querySelectorAll('#arte-laminas-{c} img.peca-arte:not([data-pendente])').length === 4")
    pagina.wait_for_selector(f"#arte-laminas-{c} figure:first-child canvas.arte-anim")
    assert pagina.locator(f"#arte-laminas-{c} canvas.arte-anim").count() == 1
    # fechado o bloco, o laço para
    pagina.click(f"#bloco-arte-{c} > summary")
    pagina.wait_for_function("() => ARTE_ANIM.raf === 0 || !document.querySelector('details.bloco-b[data-bloco=arte][open]')")


def test_com_reduzir_movimento_a_arte_fica_parada_v156(pagina, pauta):
    pagina.emulate_media(reduced_motion="reduce")
    c = _assunto_com_arte(pagina, pauta)
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="checklist"]')
    pagina.wait_for_function(f"() => {{ const i = document.querySelector('#arte-laminas-{c} img.peca-arte'); return i && !i.dataset.pendente; }}")
    pagina.wait_for_timeout(500)
    # v0.160.0: o canvas fica (no quadro final, igual à lâmina), para o ▶ Ver a animação tocar; o laço não roda
    pagina.wait_for_selector(f"#arte-laminas-{c} canvas.arte-anim", state="attached")
    assert pagina.evaluate("() => ARTE_ANIM.raf") == 0


def test_post_do_feed_baixa_em_video_4x5_v156(pagina, pauta):
    """A foto única no molde também sai como vídeo (1080 × 1350, a entrada animada), depois de aprovar o texto; antes, o botão explica."""
    from pathlib import Path
    c = _assunto_com_arte(pagina, pauta)
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="noticias"]')
    pagina.wait_for_selector(f"#arte-previa-{c} .arte-video-feed")
    assert "Depois de aprovar o texto" in pagina.inner_text(f"#arte-previa-{c} .arte-video-feed")
    assert pagina.locator(f"#arte-previa-{c} [data-acao=arte-feed-video]").count() == 0
    with como("authenticated", EDITOR) as x:
        x.execute("update radar_conteudos set status = 'aprovado' where id = %s", (c,))
    pagina.evaluate(f"() => {{ E.conteudoDados[{c}].c.status = 'aprovado'; redesenharArteB({c}); }}")
    pagina.wait_for_function(f"() => {{ const i = document.querySelector('#arte-laminas-{c} img.peca-arte'); return i && !i.dataset.pendente; }}")
    with pagina.expect_download(timeout=60000) as dl:
        pagina.click(f"#arte-previa-{c} [data-acao=arte-feed-video]")
    nome = dl.value.suggested_filename
    assert nome.startswith(f"post-noticia-{c}-noticias.") and nome.rsplit(".", 1)[1] in ("mp4", "webm")
    assert Path(dl.value.path()).stat().st_size > 10000
    pagina.wait_for_selector("#recado >> text=Vídeo do post baixado")
    # no carrossel e no Padrão do Radar, não há vídeo do post
    pagina.check(f"input[name=arte-formato-{c}][value=carrossel]")
    pagina.wait_for_selector(f"#arte-previa-{c}")
    assert pagina.locator(f"#arte-previa-{c} .arte-video-feed").count() == 0


NOVOS_157 = ["selo", "cartaopreto", "fotoicones", "numerogrande", "telejornal", "notificacoes", "busca", "linhatempo",
             "calendario", "cupom", "rosca", "istoouaquilo", "chat", "carimbo", "cinetica", "postit"]


def test_os_16_moldes_novos_animam_cabem_e_vao_para_a_noticia_v157(pagina, pauta):
    """v0.157.0: os 4 moldes dos vídeos de referência e os 12 da pesquisa. Cada um tem a entrada animada (o quadro do início é outro que o
    do fim), desenha sem erro e sem corte, deixa textos, logo e botão na zona segura e mostra a identificação legal; a galeria da Pauta
    tem os 40 moldes em grupos, cada um uma vez. Na notícia entram os que não pedem dado próprio (o calendário, a rosca, o número gigante e
    a conversa ficam na Pauta e nos Stories) e o molde novo vira a lâmina da prévia."""
    c = _assunto_com_arte(pagina, pauta)
    res = pagina.evaluate("""ids => { const out = {}; for(const id of ids){ const m = SM.M[id];
        const d = {...m.padrao, tel:"(48) 0000-0000", end1:"Rua de Teste, 1", end2:"Cidade · SC"};
        const cv = document.createElement("canvas"); cv.width = 270; cv.height = 480;
        const q = t => { const R = desenharStory(cv, {molde:id, d}, t); return [R, cv.toDataURL("image/jpeg", .7)]; };
        const [, ini] = q(0.3), [R, fim] = q(+d.dur + 3);
        out[id] = {anima: ini !== fim, erro: R.erro || "", cortes: R.cortes.join(","), legal: !!R.temLegal,
                   fora: R.boxes.filter(b => b.y < SM.ZT - 0.5 || b.y + b.h > SM.ZB + 0.5).map(b => b.name).join(",")}; }
        return out; }""", NOVOS_157)
    ruins = {k: v for k, v in res.items() if not v["anima"] or v["erro"] or v["cortes"] or v["fora"] or not v["legal"]}
    assert len(res) == 16 and not ruins, ruins
    grupos = pagina.evaluate("() => STORY_GRUPOS.flatMap(g => g[1])")
    assert sorted(grupos) == sorted(pagina.evaluate("() => SM.MOLDES.map(m => m.id)")) and len(grupos) == 40
    fora = {"numerogrande", "calendario", "rosca", "chat"}
    galeria = pagina.locator(f"#arte-galeria-{c} [data-acao=arte-molde]").evaluate_all("bs => bs.map(b => b.dataset.molde)")
    assert set(NOVOS_157) - fora <= set(galeria) and not fora & set(galeria)
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="telejornal"]')
    pagina.wait_for_function(f"() => {{ const i = document.querySelector('#arte-laminas-{c} img.peca-arte'); return i && !i.dataset.pendente; }}")
    assert "Plantão (telejornal)" in pagina.inner_text(f"#arte-previa-nome-{c}")
    assert pagina.locator(f"#arte-avisos-{c} .aviso.erro").count() == 0, pagina.inner_text(f"#arte-avisos-{c}")


def test_as_12_animacoes_do_texto_e_os_itens_digitados_v158(pagina, pauta):
    """v0.158.0: a Animação do texto tem 12 opções — as 5 de antes, 3 dos vídeos de modelo (Faixa que varre, Pulo, Linha por linha
    subindo) e 4 da pesquisa (Marca-texto, Desfoque para nítido, Letra por letra, Embaralhar). Cada uma muda o meio da entrada e termina
    no mesmo quadro parado da Palavra por palavra (a Marca-texto acrescenta a marca no destaque). Os itens, o botão e o contato são
    digitados, como nos vídeos: perto do fim da entrada ainda falta letra; no “Tudo junto, suave” aparecem inteiros."""
    c = _assunto_com_arte(pagina, pauta)
    res = pagina.evaluate("""() => { const out = {}; const m = SM.M.cartao, cv = document.createElement("canvas"); cv.width = 216; cv.height = 384;
        const cx = cv.getContext("2d"), base = {...m.padrao, destaque:"defasada", tel:"(48) 0000-0000", end1:"Rua de Teste, 1", end2:"Cidade · SC"};
        const px = (a, t) => { desenharStory(cv, {molde:"cartao", d:{...base, anim:a}}, t); return cx.getImageData(0, 0, 216, 384).data; };
        const dif = (x, y) => { let n = 0; for(let i = 0; i < x.length; i += 4) if(Math.abs(x[i]-y[i]) + Math.abs(x[i+1]-y[i+1]) + Math.abs(x[i+2]-y[i+2]) > 60) n++; return n; };
        const fim = px("palavra", 9), meio = px("palavra", 0.9);
        for(const a of ["faixa", "pulo", "subir", "marca", "desfoque", "letra", "embaralhar"]) out[a] = {fim:dif(px(a, 9), fim), meio:dif(px(a, 0.9), meio)};
        // os itens digitados: o Checklist, um pouco antes do fim da entrada, ainda está escrevendo; no "junto", não
        const ck = SM.M.checklist, d = {...ck.padrao, contato:false}, c2 = document.createElement("canvas"); c2.width = 216; c2.height = 384;
        const q = (a, t) => { const R = desenharStory(c2, {molde:"checklist", d:{...d, anim:a}}, t); return [R, c2.getContext("2d").getImageData(0, 0, 216, 384).data]; };
        const [R] = q("palavra", 20), [, f1] = q("palavra", 20), [, quase] = q("palavra", R.fim - 0.15);
        out.digita = dif(quase, f1); const [Rj] = q("junto", 20); out.junto = Rj.fim < R.fim;
        return {out, nomes:Object.keys(SM.ANIM)}; }""")
    assert res["nomes"] == ["palavra", "maquina", "deslizar", "cortina", "junto", "faixa", "pulo", "subir", "marca", "desfoque", "letra", "embaralhar"]
    o = res["out"]
    assert all(v["meio"] > 40 for k, v in o.items() if isinstance(v, dict) and k != "marca"), o   # cada uma tem a sua entrada (a marca vem depois)
    assert all(v["fim"] <= 40 for k, v in o.items() if isinstance(v, dict) and k != "marca"), o   # e termina no texto parado
    assert o["marca"]["fim"] > 40                                                               # a marca fica no destaque
    assert o["digita"] > 0 and o["junto"] is True, o
    # as opções do reel na Arte trazem as 12
    pagina.check(f"#arte-b-{c} .arte-formato[value=reel]")
    pagina.wait_for_selector(f"#arte-reel-{c}")
    assert pagina.locator(f"#arte-reel-{c} select[id*=anim] option").count() == 12


def test_animacao_do_texto_na_foto_unica_e_no_carrossel_da_noticia_v159(pagina, pauta):
    """v0.159.0: na notícia, a Animação do texto (as 12) também na Foto única e no Carrossel, ao lado das cores — antes só o Reel tinha a
    escolha. Vale para a capa animada da prévia, as miniaturas e o vídeo 4:5; fica gravada com a arte (radar_conteudos.arte.estilo.anim),
    volta depois de recarregar, passa de um molde para outro e é a animação inicial do Reel. Sem escolher, vale a do molde."""
    c = _assunto_com_arte(pagina, pauta)
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="checklist"]')
    pagina.wait_for_selector(f"#arte-anim-{c}")
    assert pagina.locator(f"#arte-anim-{c} option").count() == 12
    assert pagina.input_value(f"#arte-anim-{c}") == "palavra"                                   # a do molde
    pagina.select_option(f"#arte-anim-{c}", "faixa")
    pagina.wait_for_function(f"() => document.querySelector('#arte-previa-nome-{c}')?.textContent.includes('Faixa que varre')")
    assert pagina.evaluate(f"() => estiloRedeDe({c}).anim") == "faixa"
    assert pagina.evaluate(f"() => estiloDaNoticia(estiloRedeDe({c}), E.conteudoDados[{c}].c).d.anim") == "faixa"   # a lâmina, a capa e o vídeo
    assert pagina.evaluate(f"() => arteMini(E.conteudoDados[{c}].c, SM.M.lista, estiloRedeDe({c})).d.anim") == "faixa"  # as miniaturas
    arte = _arte_no_banco(pauta, c, lambda a: (a or {}).get("estilo", {}).get("anim") == "faixa")
    assert arte["estilo"] == {"molde": "checklist", "paleta": pagina.evaluate(f"() => estiloRedeDe({c}).paleta"), "caps": False, "anim": "faixa"}
    # outro molde mantém a animação; depois de recarregar, continua
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="lista"]')
    pagina.wait_for_function(f"() => estiloRedeDe({c})?.molde === 'lista'")
    assert pagina.input_value(f"#arte-anim-{c}") == "faixa"
    _arte_no_banco(pauta, c, lambda a: (a or {}).get("estilo", {}).get("molde") == "lista")
    _reabrir(pagina, c)
    pagina.wait_for_selector(f"#arte-anim-{c}")
    assert pagina.input_value(f"#arte-anim-{c}") == "faixa"
    # o Reel começa com a animação escolhida
    pagina.check(f"#arte-b-{c} .arte-formato[value=reel]")
    pagina.wait_for_selector(f"#arte-reel-{c}")
    assert pagina.input_value(f"#arte-reel-anim-{c}") == "faixa"
    # no Padrão do Radar não há animação a escolher
    pagina.check(f"#arte-b-{c} .arte-formato[value=foto]")
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde=""]')
    pagina.wait_for_selector(f"#arte-anim-{c}", state="detached")
