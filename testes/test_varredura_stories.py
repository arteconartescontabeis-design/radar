"""Varredura de bugs: as correções do radar-stories.js (o reel no bloco Arte, o Story, o reel animado e a prévia nos moldes)."""
from __future__ import annotations

from conftest import EDITOR, como
from test_radar_banco import pauta  # noqa: F401 (fixture: a assinatura com o CNPJ e o CRC)
from test_radar_telas import (_voz_falsa, abrir_assunto, com_imagem, com_kit_v42, entrar, navegador, pagina,  # noqa: F401 (fixtures)
                              por_etapas, pronto_para_o_site)

ESPERA_DOWNLOAD = 60000


def _arte_aberta(pagina, db, reel=True, aprovado=True):
    """O assunto aprovado com a imagem da IA (vai de fundo no reel) e o kit; o bloco Arte aberto (no Reel, se pedir)."""
    a, c = pronto_para_o_site(db)
    com_imagem(db, c, tamanho=(1200, 800), ia=True)
    com_kit_v42(db, c)
    if aprovado:
        with como("authenticated", EDITOR) as x:
            x.execute("update radar_conteudos set status = 'aprovado' where id = %s", (c,))
    por_etapas(pagina)
    entrar(pagina, "admin@artecon.test")
    pagina.wait_for_selector("text=Painel do dia")
    abrir_assunto(pagina, "Informativo de teste")
    pagina.click(f"#bloco-arte-{c} > summary")
    pagina.wait_for_selector(f"#arte-galeria-{c}")
    if reel:
        pagina.check(f"#arte-b-{c} .arte-formato[value=reel]")
        pagina.wait_for_selector(f"#arte-reel-{c}")
        pagina.wait_for_function("() => !!REEL_ARTE.st && !!REEL_ARTE.img && REEL_ARTE.raf > 0")
    return c


def test_reel_arte_titulo_longo_trava_o_download_e_o_video_usa_o_fundo_do_reel(pagina, pauta):
    """O título (até 200 na arte) e o apoio (até 400) passam do campo do molde (140 e 220): antes saíam aparados no vídeo e na narração
    com as conferências verdes; agora a conferência fica vermelha e o download trava. Na gravação, cada quadro usa o fundo do reel,
    mesmo que a tela troque o SM.IMG no meio."""
    c = _arte_aberta(pagina, pauta)
    pagina.select_option(f"#arte-reel-musica-{c}", "nenhuma")
    pagina.select_option(f"#arte-reel-dur-{c}", "4")
    pagina.click(f"#arte-textos-{c} > summary")
    pagina.fill(f"#arte-titulo-{c}", "Título " + "longo " * 25)                                 # 157 caracteres
    pagina.fill(f"#arte-apoio-{c}", "Apoio " + "comprido " * 26)                               # 240 caracteres
    pagina.wait_for_selector(f"#arte-reel-confs-{c} li.err >> text=O título passa de 140 caracteres no reel")
    assert pagina.locator(f"#arte-reel-confs-{c} li.err >> text=O texto de apoio passa de 220 caracteres no reel").count() == 1
    assert pagina.locator(f"#arte-reel-confs-{c} li.ok >> text=Nenhum texto cortado").count() == 0
    baixados = []
    pagina.on("download", lambda d: baixados.append(d))
    pagina.click(f"#arte-reel-{c} [data-acao=arte-reel-video]")
    pagina.wait_for_selector("#recado >> text=Corrija o que está em vermelho nas Conferências do reel")
    assert baixados == []
    # encurtado: libera, e o vídeo sai com o fundo do reel em todo quadro
    pagina.fill(f"#arte-titulo-{c}", "CBS: nova regra")
    pagina.fill(f"#arte-apoio-{c}", "Veja o que muda")
    pagina.wait_for_function("() => REEL_ARTE.st.d.apoio === 'Veja o que muda'")
    assert pagina.locator(f"#arte-reel-confs-{c} >> text=passa de").count() == 0
    pagina.evaluate("""() => { const o = storyGravar; window.__fundos = [];
      storyGravar = (des, dur, som, ac) => o((cv, t) => { SM.IMG.escritorio = SM.IMG.fotoGrupo = undefined; des(cv, t);
        window.__fundos.push(!!REEL_ARTE.img && SM.IMG.escritorio === REEL_ARTE.img && SM.IMG.fotoGrupo === REEL_ARTE.img); }, dur, som, ac); }""")
    with pagina.expect_download(timeout=ESPERA_DOWNLOAD):
        pagina.click(f"#arte-reel-{c} [data-acao=arte-reel-video]")
    fundos = pagina.evaluate("window.__fundos")
    assert len(fundos) > 10 and all(fundos)


def test_reel_arte_com_som_clique_duplo_e_erro_fecham_o_audio(pagina, pauta):
    """“Com som” é ação de navegação (não trava a tela): o 2º clique enquanto a narração carrega é ignorado (um pedido só à voz paga, sem
    som por cima); com erro na narração, o contexto de áudio fecha (antes ficava aberto)."""
    pagina.add_init_script("""(() => { const O = window.AudioContext; window.__acs = [];
      window.AudioContext = class extends O { constructor(...a){ super(...a); window.__acs.push(this); } }; })()""")
    falhas = []
    def falhar(rota):
        falhas.append(1)
        rota.fulfill(status=500, content_type="application/json", body='{"erro":"Falhou a voz (teste)."}')
    pagina.route("**/functions/v1/radar-voz", falhar)
    c = _arte_aberta(pagina, pauta)
    pagina.select_option(f"#arte-reel-voz-{c}", "feminina")
    pagina.wait_for_function("() => REEL_ARTE.st.d.voz === 'feminina'")
    pagina.click(f"#arte-reel-{c} [data-acao=arte-reel-tocar]")
    pagina.wait_for_function("() => window.__acs.length === 1 && !STORY_SOM.carregando && window.__acs[0].state === 'closed'")
    assert falhas == [1] and pagina.evaluate("STORY_SOM.tocando") is None
    # a voz de volta: dois cliques seguidos, um pedido e um som
    pagina.unroute("**/functions/v1/radar-voz")
    pedidos = []
    _voz_falsa(pagina, pedidos)
    pagina.evaluate(f"() => {{ const b = document.querySelector('#arte-reel-{c} [data-acao=arte-reel-tocar]'); b.click(); b.click(); }}")
    pagina.wait_for_function("() => !!STORY_SOM.tocando && !STORY_SOM.carregando")
    assert len(pedidos) == 1
    assert pagina.evaluate("window.__acs.length") == 2 and pagina.evaluate("STORY_SOM.tocando === window.__acs[1]") is True
    pagina.evaluate("storyPararSom()")
    pagina.wait_for_function("() => window.__acs.every(a => a.state === 'closed')")


def test_reel_arte_pausa_fechado_para_com_movimento_reduzido_e_montagem_velha_nao_vale(pagina, pauta):
    """A prévia do reel para com o bloco fechado (volta ao abrir), fica no quadro final com “reduzir movimento”, e a montagem que
    terminou depois de uma mais nova (outro assunto, o bloco redesenhado) não passa por cima dela."""
    c = _arte_aberta(pagina, pauta, aprovado=False)
    pagina.click(f"#bloco-arte-{c} > summary")                                                    # fecha o bloco
    pagina.wait_for_function("() => REEL_ARTE.raf === 0")
    pagina.click(f"#bloco-arte-{c} > summary")
    pagina.wait_for_function("() => REEL_ARTE.raf > 0")
    # reduzir movimento: o quadro final, parado
    pagina.emulate_media(reduced_motion="reduce")
    pagina.evaluate("() => { REEL_ARTE.t0 = performance.now(); }")
    pagina.wait_for_timeout(200); q1 = pagina.evaluate(f"document.querySelector('#arte-reel-canvas-{c}').toDataURL()")
    pagina.wait_for_timeout(700); q2 = pagina.evaluate(f"document.querySelector('#arte-reel-canvas-{c}').toDataURL()")
    assert q1 == q2
    pagina.emulate_media(reduced_motion="no-preference")
    # duas montagens: a 1ª (lenta) termina depois da 2ª e é descartada
    r = pagina.evaluate(f"""async () => {{ const box = document.querySelector('#arte-reel-{c}'), orig = reelArteImagens;
      const cv = document.createElement('canvas'); cv.width = cv.height = 8; const velha = await storyCarregar(cv.toDataURL());
      let n = 0;
      reelArteImagens = async capa => {{ const k = n++, img = await orig(capa); if(k) return img; await new Promise(ok => setTimeout(ok, 500)); return velha; }};
      try{{ await Promise.all([montarReelArte(box), new Promise(ok => setTimeout(ok, 50)).then(() => montarReelArte(box))]); }}
      finally{{ reelArteImagens = orig; }}
      return [!!REEL_ARTE.img, REEL_ARTE.img !== velha]; }}""")
    assert r == [True, True]
    # o bloco saiu da tela no meio da montagem: nada muda
    assert pagina.evaluate(f"""async () => {{ const box = document.querySelector('#arte-reel-{c}'); REEL_ARTE.st = null; REEL_ARTE.id = 0;
      const p = montarReelArte(box); box.remove(); await p; return [REEL_ARTE.st, REEL_ARTE.id]; }}""") == [None, 0]


def test_textos_da_arte_cartao_novo_depois_da_ia_refazer_o_kit(pagina, pauta):
    """Os Textos da arte já ajustados com menos cartões (a IA refez o kit com mais): o que se digita no cartão novo vale (antes era
    ignorado, sem cartão em E.arteTextos)."""
    c = _arte_aberta(pagina, pauta, reel=False, aprovado=False)
    pagina.check(f"#arte-b-{c} .arte-formato[value=carrossel]")
    pagina.wait_for_function(f"() => document.querySelectorAll('#arte-laminas-{c} img.peca-arte').length === 4")
    pagina.evaluate(f"""() => {{ E.arteTextos = {{{c}: {{titulo:'Informativo de teste', apoio:'', cartoes:[{{titulo:'Só o primeiro', texto:'Texto 1'}}]}}}};
      (E.arteTextosAberto ||= {{}})[{c}] = true; redesenharArteB({c}); }}""")
    pagina.wait_for_selector(f"#arte-textos-{c}[open] #arte-ct-{c}-2")
    pagina.fill(f"#arte-ct-{c}-2", "Cartão novo")
    pagina.wait_for_function(f"() => E.arteTextos[{c}].cartoes[2]?.titulo === 'Cartão novo'")
    tit = pagina.evaluate(f"(() => {{ const d = E.conteudoDados[{c}]; return laminasDaNoticia(d.c, d.capa, estiloRedeDe({c})).map(l => l.titulo); }})()")
    assert tit[1] == "Só o primeiro" and tit[3] == "Cartão novo"
    assert pagina.input_value(f"#arte-cx-{c}-2") != ""                                          # o texto do cartão novo veio do kit


def test_esc_fecha_a_previa_nos_moldes_como_o_fechar(pagina, pauta):
    """O Esc fecha “Pré-visualizar nos moldes” pelo mesmo caminho do Fechar: a tela redesenha (o molde escolhido aparece no bloco)."""
    _arte_aberta(pagina, pauta, reel=False)
    pagina.click("#proximo-passo [data-acao=moldes-previa]")
    pagina.wait_for_selector("#moldes-previa")
    pagina.evaluate("() => { window.__desenhos = 0; const o = desenhar; desenhar = async (...a) => { window.__desenhos++; return o(...a); }; }")
    pagina.keyboard.press("Escape")
    pagina.wait_for_function("() => !document.querySelector('#moldes-previa') && window.__desenhos === 1")


def test_foto_do_story_reel_fundo_e_video_escolhido_sem_corrida(pagina, pauta):
    """Sem tela de peça (os estados montados à mão): duas fotos escolhidas seguidas no Story — a que carregar por último não passa por
    cima da mais nova; o fundo do reel animado trocado e a peça fechada logo depois — sem erro solto; o vídeo escolhido em “Foto do
    vídeo” é solto ao redesenhar a Pauta."""
    entrar(pagina, "admin@artecon.test")
    pagina.wait_for_selector("text=Painel do dia")
    assert pagina.evaluate("""async () => {
      const img = async cor => { const c = document.createElement('canvas'); c.width = c.height = 8; const x = c.getContext('2d'); x.fillStyle = cor; x.fillRect(0, 0, 8, 8); return storyCarregar(c.toDataURL()); };
      const A = await img('#f00'), B = await img('#00f'), orig = storyImagem, ant = STORY_ATIVO;
      storyImagem = id => !id ? Promise.resolve(null) : new Promise(ok => setTimeout(() => ok(id === 1 ? A : B), id === 1 ? 400 : 10));
      STORY_ATIVO = {peca:0, st:{molde:'alerta', d:storyDados(SM.M.alerta, {titulo:'Teste'}, true), fotos:{pessoa:null, fundo:null}}, ctx:{}, acervo:[], feed:false, vez:99};
      const sel = v => { const s = document.createElement('select'); s.dataset.storyFoto = 'fundo'; s.innerHTML = `<option value="${v}">x</option>`; return s; };
      try{ await Promise.all([storyLerFoto(sel(1)), storyLerFoto(sel(2))]); return [SM.IMG.escritorio === B, STORY_ATIVO.st.fotos.fundo]; }
      finally{ storyImagem = orig; STORY_ATIVO = ant; } }""") == [True, 2]
    # o fundo do reel animado trocado e a peça fechada antes das imagens: sem TypeError solto (a fixture confere os erros da página)
    assert pagina.evaluate("""async () => {
      const box = document.createElement('section'); box.id = 'reel-animado';
      box.innerHTML = '<select data-reel-campo="fundo"><option value="cor">c</option><option value="pessoa">p</option></select>';
      document.body.appendChild(box); REEL_ATIVO = {cfg:{fundo:'cor', fotos:{}}, img:{}, t0:0, vez:1};
      const s = box.querySelector('select'); s.value = 'pessoa'; s.dispatchEvent(new Event('change', {bubbles:true}));
      REEL_ATIVO = null; await new Promise(ok => setTimeout(ok, 300)); box.remove(); return REEL_ATIVO; }""") is None
    # o vídeo escolhido: solto quando a Pauta redesenha sem ele
    assert pagina.evaluate("""async () => {
      const box = document.createElement('div'); box.innerHTML = '<input type="file" id="reel-video-arquivo"><video id="reel-video-ver" hidden></video>';
      document.body.appendChild(box); REEL_ATIVO = {cfg:{fundo:'cor', fotos:{}}, img:{}, t0:0, vez:1};
      const inp = box.querySelector('input'), dt = new DataTransfer(); dt.items.add(new File(['abc'], 'v.mp4', {type:'video/mp4'})); inp.files = dt.files;
      inp.dispatchEvent(new Event('change', {bubbles:true}));
      const url = REEL_VIDEO_URL, antes = (await (await fetch(url)).text()) === 'abc';
      box.querySelector('video').onerror = null; box.remove(); await montarReelAnimado({});
      let solto = false; try{ await fetch(url); }catch(e){ solto = true; }
      return [antes, solto, REEL_VIDEO_URL, REEL_ATIVO]; }""") == [True, True, "", None]
