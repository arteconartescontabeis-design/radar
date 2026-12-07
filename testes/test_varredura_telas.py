"""v0.151.0 — varredura de bugs: as correções da tela principal (index.html)."""
from __future__ import annotations

from test_radar_telas import (abrir_assunto, captura, entrar, ir_aba, navegador, openai, pagina,  # noqa: F401 (fixtures)
                              preparar_aprovado)


def test_seguidores_usa_as_leituras_mais_novas_v151(pagina, limpo):
    """Com mais de 400 leituras, o quadro mostra o total ATUAL (antes lia as 400 mais antigas)."""
    limpo.execute("""insert into radar_redes_seguidores (canal, dia, seguidores, publicacoes)
        select 'instagram', d::date, 1000 + n, null from generate_series(1, 420) n, lateral (select date '2025-09-01' + n as d) x""")
    entrar(pagina)
    pagina.wait_for_selector("#dash-seguidores")
    assert "1.420" in pagina.inner_text("#dash-seguidores")


def test_seguidores_queda_sem_sinal_duplo_v151(pagina, limpo):
    limpo.execute("""insert into radar_redes_seguidores (canal, dia, seguidores, publicacoes) values
        ('instagram','2026-11-25',1476,null),('instagram','2026-11-27',1464,null)""")
    entrar(pagina)
    pagina.wait_for_selector("#dash-seguidores .seg-delta")
    txt = pagina.inner_text("#dash-seguidores .seg-delta")
    assert "▼ −12" in txt and "-12" not in txt


def test_versoes_mostra_o_negrito_e_nao_as_marcas_v151(pagina):
    entrar(pagina)
    pagina.wait_for_selector("text=Painel do dia")
    pagina.click(".versao")
    pagina.wait_for_selector("text=Versão em uso")
    assert "<b>" not in pagina.inner_text("main")
    assert pagina.locator("main li b").count() > 0


def test_sair_limpa_o_estado_da_tela_v151(pagina):
    entrar(pagina)
    pagina.wait_for_selector("text=Painel do dia")
    pagina.evaluate("""() => { E.arteTextos = {5:{titulo:'x', apoio:'', cartoes:[]}}; E.formatoRede = {5:'carrossel'};
        E.estiloRede = {5:{molde:'a', paleta:'marinho'}}; E.venc = {editar:3, renovar:null}; limparEstado(); }""")
    assert pagina.evaluate("[Object.keys(E.arteTextos).length, Object.keys(E.formatoRede).length, Object.keys(E.estiloRede).length, E.venc.editar]") == [0, 0, 0, None]


def test_hoje_local_e_o_dia_de_brasilia_v151(pagina):
    entrar(pagina)
    pagina.wait_for_selector("text=Painel do dia")
    assert pagina.evaluate("hojeLocal() === hojeBrasilia()")


def test_salvar_texto_alterado_em_outra_tela_nao_sobrescreve_v151(pagina, limpo):
    """Dois editores no mesmo texto: quem salva por último com a versão velha na tela é avisado e nada é gravado."""
    a, c = preparar_aprovado(limpo)
    entrar(pagina)
    pagina.wait_for_selector("text=Painel do dia")
    abrir_assunto(pagina, "Informativo de teste")
    # outra pessoa salva antes
    limpo.execute("update radar_conteudos set corpo = 'Versão da outra pessoa.' where id = %s", (c,))
    form = pagina.locator("form[data-form=conteudo]")
    form.locator("[name=corpo]").fill("Minha versão velha.")
    pagina.click("form[data-form=conteudo] [data-acao=salvar-conteudo]")
    pagina.wait_for_selector("#recado >> text=foi alterado em outra tela")
    assert limpo.execute("select corpo from radar_conteudos where id = %s", (c,)).fetchone()[0] == "Versão da outra pessoa."
    # e o salvamento normal continua funcionando (depois de recarregar)
    pagina.reload()
    pagina.wait_for_selector("text=Painel do dia")
    abrir_assunto(pagina, "Informativo de teste")
    if pagina.locator("text=Recuperar o texto não salvo").count():
        pagina.click("text=Recuperar o texto não salvo")
    form.locator("[name=corpo]").fill("Agora sim.")
    pagina.click("form[data-form=conteudo] [data-acao=salvar-conteudo]")
    pagina.wait_for_selector("#recado >> text=Conteúdo salvo.")
    form.locator("[name=corpo]").fill("E de novo, na mesma tela.")
    pagina.click("form[data-form=conteudo] [data-acao=salvar-conteudo]")
    import time
    for _ in range(50):
        if limpo.execute("select corpo from radar_conteudos where id = %s", (c,)).fetchone()[0] == "E de novo, na mesma tela.":
            break
        time.sleep(0.1)
    assert limpo.execute("select corpo from radar_conteudos where id = %s", (c,)).fetchone()[0] == "E de novo, na mesma tela."
    assert pagina.locator("#recado >> text=foi alterado em outra tela").count() == 0


def test_trocar_de_aba_com_texto_nao_salvo_pergunta_v151(pagina, limpo):
    a, c = preparar_aprovado(limpo)
    entrar(pagina)
    pagina.wait_for_selector("text=Painel do dia")
    abrir_assunto(pagina, "Informativo de teste")
    pagina.locator("form[data-form=conteudo] [name=corpo]").fill("Digitado e não salvo.")
    pagina.evaluate("window.perguntas = []; window.confirm = m => { window.perguntas.push(m === undefined ? new Error().stack : m); return false; }")
    pagina.click("[data-acao=voltar]")
    perguntas = pagina.evaluate("window.perguntas")
    assert any("não salvo" in str(p) for p in perguntas), perguntas
    assert pagina.locator("form[data-form=conteudo]").count() == 1          # recusou: continua na tela, com o texto
    assert pagina.locator("form[data-form=conteudo] [name=corpo]").input_value() == "Digitado e não salvo."


def test_marcar_todos_so_marca_o_que_a_busca_mostra_v151(pagina, limpo):
    for t in ("Simples Nacional: novo limite", "CBS na transição", "IBS e o split payment"):
        limpo.execute("insert into radar_assuntos (titulo, resumo) values (%s, 'x')", (t,))
    entrar(pagina)
    pagina.wait_for_selector("text=Painel do dia")
    ir_aba(pagina, "Assuntos")
    pagina.wait_for_selector("#marcar-assuntos")
    pagina.fill("#busca-assuntos", "simples")
    pagina.check("#marcar-assuntos")
    marcados = pagina.eval_on_selector_all(".sel-assunto:checked", "xs => xs.map(x => x.dataset.titulo)")
    assert marcados == ["Simples Nacional: novo limite"]
