"""v0.152.0: o Reel da Pauta no Modelo B (a demonstração aprovada) — quatro seções (Roteiro, Visual, Som, Foto e conferências), uma
aberta de cada vez, com a prévia fixa ao lado; as galerias com a miniatura de cada opção (o estilo: o Reel animado ou um dos moldes da
notícia; a animação do texto, as cores, o fundo e o escurecer ou o zoom), a duração, as maiúsculas, a música e a narração com a amostra."""
from __future__ import annotations

from pathlib import Path

from test_radar_banco import nova_peca, pauta  # noqa: F401 (fixture: a assinatura com o CNPJ e o CRC)
from test_radar_telas import (ROTEIRO_ANIMADO, _voz_falsa, abrir_peca, data_peca, entrar, navegador, pagina,  # noqa: F401 (fixtures)
                              preencher_roteiro, reel_escolher, reel_secao, salvar_peca)

CONF = [{"informacao": "Prazo para solicitar o ingresso no Simples Nacional: até 15/10/2026", "fonte": "Resolução CGSN nº 999/2026"}]
ABERTAS = "() => [...document.querySelectorAll('#reel-animado details.reel-secao')].filter(d => d.open).map(d => d.id)"
PINTADO = """c => { const x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0;
                     for(let i = 3; i < x.length; i += 4) if(x[i]) n++; return n > x.length / 8; }"""


def _abrir(pagina, db, roteiro=ROTEIRO_ANIMADO, chamada="Simples Nacional: prazo até 15/10", email="editora@artecon.test", **campos):
    pid = nova_peca(db, dias=2, tipo="educativo", formato="reel", chamada=chamada, roteiro=roteiro, conferidas=CONF, **campos)
    entrar(pagina, email)
    pagina.wait_for_selector("text=Painel do dia")
    abrir_peca(pagina, pid, data_peca(db, pid))
    return pid


def _esc(pagina, sel):
    """O grupo escondido pelo estilo (o atributo hidden; a seção fechada não conta)."""
    return pagina.evaluate("s => document.querySelector(s).hidden", sel)


def _pronto(pagina):
    pagina.wait_for_selector("#reel-animado #reel-confs li", state="attached")
    pagina.wait_for_function("() => !!REEL_ATIVO?.x")


def test_reel_modelo_b_secoes_resumos_e_galerias_v152(pagina, pauta):
    """As 4 seções (uma aberta de cada vez: a Visual, com o roteiro já com cenas), o gancho e o roteiro da peça na seção 1, os resumos com a
    bola verde, “4 de 4 prontos”, as miniaturas desenhadas em cada galeria, a animação e as maiúsculas no desenho, a duração presa ao
    roteiro no Reel animado e os grupos que mudam com o estilo (o fundo e o escurecer; o zoom no molde que tem foto)."""
    db = pauta
    erros = []
    pagina.on("pageerror", lambda e: erros.append(str(e)))
    _abrir(pagina, db)
    _pronto(pagina)
    assert pagina.evaluate(ABERTAS) == ["reel-secao-2"]
    # o gancho e o roteiro da peça ficam na seção 1 (os mesmos campos do formulário)
    assert pagina.locator("#reel-secao-1 #peca-roteiro").count() == 1 and pagina.locator("#reel-secao-1 #peca-chamada").count() == 1
    assert pagina.locator("form[data-form=peca] #peca-roteiro").count() == 1
    reel_secao(pagina, 1)
    assert pagina.evaluate(ABERTAS) == ["reel-secao-1"]                                   # uma de cada vez
    assert "3 cena(s) reconhecida(s), com a chamada final" in pagina.inner_text("#reel-cenas-info")
    assert pagina.locator("#reel-secao-1 [data-acao=peca-ia]").count() == 1
    assert pagina.inner_text("#reel-progresso") == "4 de 4 prontos"
    assert "3 cenas · gancho “Simples Nacional: prazo até 15/10”" in pagina.text_content("#reel-resumo-1")
    assert pagina.text_content("#reel-resumo-2") == "Reel animado · Marinho Artecon · Palavra por palavra · fundo: só a cor"
    assert pagina.text_content("#reel-resumo-3") == "Música corporativa · Voz feminina"
    assert pagina.evaluate("() => [...document.querySelectorAll('.reel-bola')].map(b => b.textContent)") == ["✓", "✓", "✓", "✓"]
    assert pagina.text_content("#reel-pv-nome") == "Reel animado · Marinho Artecon · cada cena no tempo da fala"
    # as galerias: 1 Reel animado + 30 moldes da notícia (sem os 10 que pedem um dado próprio), 12 animações, 5 cores, 3 fundos, 3 escureceres
    estilos = pagina.evaluate("() => [...document.querySelectorAll('#reel-galeria-estilo [data-acao=reel-escolher]')].map(b => b.dataset.valor)")
    assert estilos[0] == "reelanim" and len(estilos) == 31 and not {"prazo", "mito", "atualizacao", "convite", "pergunta", "numero", "numerogrande", "calendario", "rosca", "chat"} & set(estilos)
    assert pagina.locator("#reel-galeria-anim canvas[data-reel-anim]").count() == 12 and pagina.locator("#reel-galeria-paleta canvas").count() == 5
    pagina.wait_for_function("() => [...document.querySelectorAll('#reel-animado canvas[data-reel-mini]')].every(c => { const x = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for(let i = 3; i < x.length; i += 400) if(x[i]) return true; return false; })")
    assert pagina.locator("#reel-galeria-estilo [aria-pressed=true]").get_attribute("data-valor") == "reelanim"
    # a duração: no Reel animado, só “Pelo roteiro”; o zoom só no molde
    assert pagina.evaluate("() => [...document.querySelectorAll('[data-campo=dur]')].map(b => [b.dataset.valor, b.disabled])") == [
        ["auto", False], ["6", True], ["8", True], ["10", True], ["12", True], ["15", True]]
    assert _esc(pagina, "#reel-grupo-zoom") and _esc(pagina, "#reel-grupo-escurecer") and not _esc(pagina, "#reel-grupo-fundo")
    # a animação e as maiúsculas mudam o desenho e o plano
    desenho = "() => { const c = document.createElement('canvas'); c.width = 270; c.height = 480; desenharReel(c, REEL_ATIVO.plano, 1.0); return c.toDataURL(); }"
    antes = pagina.evaluate(desenho)
    reel_escolher(pagina, "anim", "maquina")
    assert pagina.evaluate("() => REEL_ATIVO.plano.anim") == "maquina" and pagina.evaluate(desenho) != antes
    assert "Máquina de escrever" in pagina.text_content("#reel-resumo-2")
    pagina.check("#reel-caps")
    pagina.wait_for_function("() => REEL_ATIVO.cfg.caps === true")
    assert pagina.evaluate("() => REEL_ATIVO.plano.cenas.map(c => c.tela)") == ["SIMPLES NACIONAL: PRAZO ATÉ 15/10", "INGRESSO ATÉ 15/10/2026", "FALE COM A ARTECON"]
    # o fundo com foto mostra o escurecer
    reel_escolher(pagina, "fundo", "quadro")
    assert not _esc(pagina, "#reel-grupo-escurecer")
    assert ["warn", "Fundo"] in [c[:2] for c in pagina.evaluate("() => conferirReel(reelDaTela())")]
    # o molde: sem o fundo e o escurecer; o zoom no molde com foto (o Cartão); a duração livre
    reel_escolher(pagina, "estilo", "cartao")
    assert _esc(pagina, "#reel-grupo-fundo") and not _esc(pagina, "#reel-grupo-zoom")
    assert pagina.inner_text("#reel-dur-auto") == "O do molde"
    assert pagina.evaluate("() => [...document.querySelectorAll('[data-campo=dur]')].every(b => !b.disabled)")
    reel_escolher(pagina, "dur", "10")
    reel_escolher(pagina, "zoom", "0")
    st = pagina.evaluate("() => ({molde:REEL_ATIVO.st.molde, d:REEL_ATIVO.st.d})")
    assert st["molde"] == "cartao" and st["d"]["titulo"] == "Simples Nacional: prazo até 15/10" and st["d"]["apoio"] == "Ingresso até 15/10/2026"
    assert st["d"]["dur"] == 10 and st["d"]["zoom"] is False and st["d"]["anim"] == "maquina" and st["d"]["caps"] is True and st["d"]["paleta"] == "marinho"
    assert pagina.text_content("#reel-pv-nome") == "Foto + cartão · Marinho Artecon · 10 s (ou o tempo da fala)"
    reel_escolher(pagina, "estilo", "pessoa")
    assert _esc(pagina, "#reel-grupo-zoom") is False and pagina.evaluate("() => REEL_ATIVO.st.d.pessoa") == "nenhuma"
    reel_escolher(pagina, "estilo", "alerta")
    assert _esc(pagina, "#reel-grupo-zoom")
    assert not erros, erros


def test_reel_modelo_b_salva_as_escolhas_e_reabre_v152(pagina, pauta):
    """As escolhas novas (o estilo, a animação, as maiúsculas, a duração e o zoom) vão na peça pelo Salvar e voltam marcadas ao reabrir;
    sem cenas no roteiro, a peça abre na seção 1 (Roteiro), com a bola sem o ✓ e “3 de 4 prontos”."""
    db = pauta
    erros = []
    pagina.on("pageerror", lambda e: erros.append(str(e)))
    pid = _abrir(pagina, db)
    _pronto(pagina)
    reel_escolher(pagina, "estilo", "cartao")
    reel_escolher(pagina, "anim", "deslizar")
    reel_escolher(pagina, "paleta", "eletrico")
    reel_escolher(pagina, "dur", "12")
    reel_escolher(pagina, "zoom", "0")
    reel_secao(pagina, 2)
    pagina.check("#reel-caps")
    reel_escolher(pagina, "musica", "festiva")
    reel_escolher(pagina, "voz", "nenhuma")
    salvar_peca(pagina)
    assert db.execute("select story from radar_pauta_pecas where id = %s", (pid,)).fetchone()[0] == {"reel": {
        "paleta": "eletrico", "musica": "festiva", "voz": "nenhuma", "fundo": "cor", "escurecer": "forte", "estilo": "cartao", "anim": "deslizar", "caps": True,
        "dur": 12, "zoom": False}}
    _pronto(pagina)
    pressed = pagina.evaluate("() => Object.fromEntries([...document.querySelectorAll('#reel-animado [data-acao=reel-escolher][aria-pressed=true]')].map(b => [b.dataset.campo, b.dataset.valor]))")
    assert pressed == {"estilo": "cartao", "anim": "deslizar", "paleta": "eletrico", "fundo": "cor", "escurecer": "forte", "zoom": "0", "dur": "12", "musica": "festiva", "voz": "nenhuma"}
    assert pagina.is_checked("#reel-caps")
    assert pagina.locator("#reel-musicas .reel-som.on").count() == 1 and "Festiva" in pagina.text_content("#reel-musicas .reel-som.on")
    # uma peça sem cenas: abre no Roteiro, “Escreva ao menos duas cenas”
    db.execute("update radar_pauta_pecas set roteiro = 'Gravar falando do prazo.', story = '{}' where id = %s", (pid,))
    pagina.reload()
    pagina.wait_for_selector("text=Painel do dia")
    abrir_peca(pagina, pid, data_peca(db, pid))
    _pronto(pagina)
    assert pagina.evaluate(ABERTAS) == ["reel-secao-1"]
    assert pagina.inner_text("#reel-progresso") == "2 de 4 prontos"
    assert "Escreva ao menos duas cenas" in pagina.text_content("#reel-resumo-1") and pagina.text_content("#reel-bola-1") == "1"
    preencher_roteiro(pagina, ROTEIRO_ANIMADO)
    pagina.wait_for_function("() => document.querySelector('#reel-progresso').textContent === '4 de 4 prontos'")
    assert not erros, erros


def test_reel_modelo_b_no_molde_baixa_com_a_narracao_do_titulo_e_do_apoio_v152(pagina, pauta):
    """O molde como reel: a narração lê o título (o gancho) e o apoio (a 2ª cena), com o aviso de que o corretor confere a fala com o
    roteiro; o vídeo sai com a faixa de áudio e o card “Vídeo e agenda” mostra o caminho do corretor. O número do gancho no molde também
    precisa estar nas Informações conferidas."""
    db = pauta
    pedidos = []
    _voz_falsa(pagina, pedidos)
    erros = []
    pagina.on("pageerror", lambda e: erros.append(str(e)))
    pid = _abrir(pagina, db)
    _pronto(pagina)
    reel_escolher(pagina, "estilo", "alerta")
    confs = pagina.evaluate("() => conferirReelMolde(reelDaTela(), REEL_ATIVO.st)")
    assert not [c for c in confs if c[0] == "err"], confs
    assert ["warn", "Narração no molde"] in [c[:2] for c in confs]
    assert "8 de 9 conferências em ✓" in pagina.text_content("#reel-resumo-4")
    assert pagina.is_hidden("#reel-depois")
    with pagina.expect_download(timeout=60000) as d:
        pagina.click("[data-acao=reel-video]")
    assert d.value.suggested_filename.startswith(f"reel-animado-{data_peca(db, pid)}-peca-{pid}.")
    assert Path(d.value.path()).stat().st_size > 10000
    pagina.wait_for_selector("#recado >> text=Vídeo do reel animado baixado")
    assert "com som" in pagina.inner_text("#recado")
    assert pedidos == [{"acao": "falar", "voz": "feminina", "textos": ["Simples Nacional: prazo até 15/10. Ingresso até 15/10/2026."]}]
    grav = pagina.evaluate("() => window.__gravacoes")
    assert len(grav) == 1 and grav[0]["audio"] == 1, grav
    assert pagina.is_visible("#reel-depois [data-acao=ir][data-alvo='#video-reel']")
    # um número sem fonte no apoio do molde: vermelho, e o download recusa
    preencher_roteiro(pagina, ROTEIRO_ANIMADO.replace("Ingresso até 15/10/2026", "Multa de R$ 500"))
    pagina.wait_for_selector("#reel-confs li.err >> text=Números conferidos", state="attached")
    assert "1 em vermelho" in pagina.text_content("#reel-resumo-4") and pagina.text_content("#reel-bola-4") == "4"
    pagina.click("[data-acao=reel-video]")
    pagina.wait_for_selector("#recado >> text=Corrija o que está em vermelho nas Conferências do reel animado antes de baixar.")
    # o gancho longo demais para o título do molde
    preencher_roteiro(pagina, ROTEIRO_ANIMADO.replace("Gancho: Simples Nacional: prazo até 15/10", "Gancho: " + "Prazo do Simples " * 10))
    pagina.wait_for_selector("#reel-confs li.err >> text=O gancho passa de 140 caracteres", state="attached")
    assert len(pedidos) == 1 and not erros, erros


def test_reel_modelo_b_amostras_de_musica_e_de_voz_v152(pagina, pauta):
    """A amostra da música toca no navegador (o botão vira “■ Parar”, e o 2º clique para); a amostra da voz pede à radar-voz só a fala da
    1ª cena (a mesma do vídeo: não é pedida de novo ao baixar)."""
    db = pauta
    pedidos = []
    _voz_falsa(pagina, pedidos)
    erros = []
    pagina.on("pageerror", lambda e: erros.append(str(e)))
    _abrir(pagina, db)
    _pronto(pagina)
    reel_secao(pagina, 3)
    assert pagina.locator("#reel-musicas [data-acao=reel-amostra]").count() == 4 and pagina.locator("#reel-vozes [data-acao=reel-amostra]").count() == 2
    botao = "#reel-musicas [data-acao=reel-amostra][data-valor=calma]"
    pagina.click(botao)
    pagina.wait_for_function("() => STORY_SOM.tocando !== null && STORY_SOM.amostra === 'musica:calma'")
    assert pagina.inner_text(botao) == "■ Parar" and pedidos == []
    pagina.click(botao)
    pagina.wait_for_function("() => STORY_SOM.tocando === null")
    assert pagina.inner_text(botao) == "▶ Ouvir amostra"
    assert pagina.evaluate("() => REEL_ATIVO.cfg.musica") == "corporativa"                  # ouvir não escolhe
    pagina.click("#reel-vozes [data-acao=reel-amostra][data-valor=masculina]")
    pagina.wait_for_function("() => STORY_SOM.amostra === 'voz:masculina' && STORY_SOM.tocando !== null")
    assert pedidos == [{"acao": "falar", "voz": "masculina", "textos": ["O prazo do Simples Nacional mudou."]}]
    pagina.evaluate("() => storyPararSom()")
    pagina.wait_for_function("() => document.querySelector('#reel-vozes [data-valor=masculina][data-acao=reel-amostra]').textContent === '▶ Ouvir amostra'")
    assert not erros, erros


def test_reel_modelo_b_travado_e_quem_so_le_v152(pagina, pauta):
    """Na peça cancelada, as escolhas ficam travadas (a prévia e as amostras continuam); quem só lê não vê o Reel animado: o gancho e o
    roteiro ficam nos Textos, travados, como antes."""
    db = pauta
    erros = []
    pagina.on("pageerror", lambda e: erros.append(str(e)))
    pid = _abrir(pagina, db)
    _pronto(pagina)
    db.execute("update radar_pauta_pecas set situacao = 'cancelada' where id = %s", (pid,))
    pagina.reload()
    pagina.wait_for_selector("text=Painel do dia")
    abrir_peca(pagina, pid, data_peca(db, pid))
    _pronto(pagina)
    assert pagina.evaluate("() => [...document.querySelectorAll('#reel-animado [data-acao=reel-escolher]')].every(b => b.disabled)")
    assert pagina.is_disabled("#reel-caps") and pagina.locator("#reel-quadro").count() == 0 and pagina.locator("#reel-secao-1 [data-acao=peca-ia]").count() == 0
    assert pagina.is_disabled("#peca-roteiro")
    pagina.evaluate("() => reelEscolher('paleta', 'festivo')")
    assert pagina.evaluate("() => REEL_ATIVO.cfg.paleta") == "marinho"
    # quem só lê
    db.execute("update radar_pauta_pecas set situacao = 'planejada' where id = %s", (pid,))
    pagina.click("text=Sair")
    pagina.wait_for_selector("#email")
    entrar(pagina, "leitor@artecon.test")
    pagina.wait_for_selector("text=Painel do dia")
    abrir_peca(pagina, pid, data_peca(db, pid))
    assert pagina.locator("#reel-animado").count() == 0
    assert pagina.is_disabled("#peca-roteiro") and pagina.is_visible("#peca-roteiro")
    assert not erros, erros
