"""v0.160.0: os três pontos da análise de 09/12 — (1) a animação escolhida aparece na prévia (a entrada repete a cada poucos segundos e, com
“reduzir movimento” ligado no computador, escolher a animação ou apertar ▶ toca a entrada uma vez); (2) o Reel da Pauta tira a imagem do
vídeo também quando o vídeo não abre no navegador (o aviso, a foto no lugar e o vídeo do Corretor de vídeo); (3) abrir um bloco pelo
título leva o bloco para a tela (antes, o bloco de cima fechava e o título ia para fora da tela)."""
from __future__ import annotations

import base64
import json
import shutil
import subprocess

import pytest

from test_arte_banco import _assunto_com_arte
from test_radar_banco import pauta  # noqa: F401 (fixture)
from test_radar_telas import BASE, navegador, pagina, reel_escolher, reel_secao  # noqa: F401 (fixtures)
from test_reel_pauta_b import _abrir, _pronto

QUADRO_CAPA = "() => ARTE_ANIM.capa && ARTE_ANIM.capa.cv.toDataURL('image/jpeg', .5)"
QUADRO_REEL = "() => document.querySelector('#reel-canvas').toDataURL('image/jpeg', .5)"


def _quadros(pagina, js, n=8, intervalo=120):
    out = []
    for _ in range(n):
        out.append(pagina.evaluate(js))
        pagina.wait_for_timeout(intervalo)
    return out


def test_a_previa_da_arte_repete_so_a_entrada_e_a_escolha_aparece_v160(pagina, pauta):
    c = _assunto_com_arte(pagina, pauta)
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="checklist"]')
    pagina.wait_for_selector(f"#arte-laminas-{c} canvas.arte-anim")
    # o ciclo da prévia é a entrada (+1 s), não a duração inteira do vídeo
    dur, molde = pagina.evaluate(f"() => [ARTE_ANIM.capa.dur, estiloDaNoticia(estiloRedeDe({c}), E.conteudoDados[{c}].c).d.dur]")
    assert 0 < dur < float(molde), (dur, molde)
    assert all(0 < x["dur"] <= 15 for x in pagina.evaluate("() => ARTE_ANIM.minis.map(m => ({dur:m.dur}))"))
    # há o ▶ Ver a animação; sem “reduzir movimento”, nenhum aviso
    assert pagina.locator(f"#arte-b-{c} [data-acao=arte-anim-ver]").count() == 1
    assert pagina.locator(f"#arte-b-{c} .nota-movimento").count() == 0
    # trocar a animação: a capa nova se mexe logo
    pagina.select_option(f"#arte-anim-{c}", "letra")
    pagina.wait_for_function("() => ARTE_ANIM.capa && ARTE_ANIM.capa.cv.isConnected && performance.now() - ARTE_ANIM.capa.t0 < 400")
    assert len(set(_quadros(pagina, QUADRO_CAPA, 6, 100))) >= 3


def test_com_reduzir_movimento_escolher_a_animacao_toca_uma_vez_v160(pagina, pauta):
    pagina.emulate_media(reduced_motion="reduce")
    c = _assunto_com_arte(pagina, pauta)
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="checklist"]')
    pagina.wait_for_selector(f"#arte-laminas-{c} canvas.arte-anim", state="attached")
    assert "reduzir movimento" in pagina.inner_text(f"#arte-b-{c} .nota-movimento")
    pagina.wait_for_timeout(400)
    assert len(set(_quadros(pagina, QUADRO_CAPA, 4))) == 1                             # parada no fim
    # escolher a animação toca a entrada (mesmo com “reduzir movimento”)
    pagina.select_option(f"#arte-anim-{c}", "faixa")
    pagina.wait_for_function("() => ARTE_ANIM.capa && ARTE_ANIM.capa.cv.isConnected && ARTE_ANIM.raf !== 0")
    assert len(set(_quadros(pagina, QUADRO_CAPA, 6, 100))) >= 3
    # passou o “uma vez”: para, no quadro final
    pagina.evaluate("() => { STORY_MOVER_ATE = 0; }")
    pagina.wait_for_function("() => ARTE_ANIM.raf === 0")
    final = pagina.evaluate(QUADRO_CAPA)
    assert final == pagina.evaluate("() => (ARTE_ANIM.capa.desenhar(ARTE_ANIM.capa.dur + 2), ARTE_ANIM.capa.cv.toDataURL('image/jpeg', .5))")
    # ▶ Ver a animação: toca de novo
    pagina.click(f"#arte-b-{c} [data-acao=arte-anim-ver]")
    pagina.wait_for_function("() => ARTE_ANIM.raf !== 0")
    assert len(set(_quadros(pagina, QUADRO_CAPA, 6, 100))) >= 3


def test_reel_da_pauta_com_reduzir_movimento_toca_a_animacao_escolhida_v160(pagina, pauta):
    pagina.emulate_media(reduced_motion="reduce")
    _abrir(pagina, pauta)
    _pronto(pagina)
    reel_secao(pagina, 2)
    assert "reduzir movimento" in pagina.inner_text("#reel-secao-2 .nota-movimento")
    pagina.wait_for_timeout(300)
    assert len(set(_quadros(pagina, QUADRO_REEL, 4))) == 1                             # parado
    reel_escolher(pagina, "anim", "pulo")
    assert pagina.evaluate("() => REEL_ATIVO.cfg.anim") == "pulo"
    assert len(set(_quadros(pagina, QUADRO_REEL, 6, 100))) >= 3                        # a escolha toca
    pagina.evaluate("() => { STORY_MOVER_ATE = 0; }")
    pagina.wait_for_timeout(300)
    assert len(set(_quadros(pagina, QUADRO_REEL, 4))) == 1
    pagina.click("[data-acao=reel-repetir]")
    assert len(set(_quadros(pagina, QUADRO_REEL, 6, 100))) >= 3


TOPO = "id => { const r = document.querySelector('#' + id).getBoundingClientRect(); return [Math.round(r.top), innerHeight]; }"


def _no_meio(pagina, ident):
    pagina.wait_for_timeout(900)                                                       # a rolagem suave
    topo, alto = pagina.evaluate(TOPO, ident)
    assert 0 <= topo <= alto * 0.6, (ident, topo, alto)


def test_abrir_um_bloco_pelo_titulo_leva_o_bloco_para_a_tela_v160(pagina, pauta):
    pagina.set_viewport_size({"width": 1366, "height": 768})
    c = _assunto_com_arte(pagina, pauta)                         # abre o Arte (o clique no título)
    _no_meio(pagina, f"bloco-arte-{c}")
    for ident in (f"bloco-texto-{c}", f"bloco-arte-{c}", f"bloco-legendas-{c}", "bloco-fonte", f"bloco-arte-{c}"):
        pagina.evaluate("id => document.querySelector('#' + id).scrollIntoView({block:'center'})", ident)
        pagina.click(f"#{ident} > summary")
        _no_meio(pagina, ident)
    # fechar não rola
    pagina.wait_for_timeout(300)
    antes = pagina.evaluate("() => scrollY")
    pagina.click(f"#bloco-arte-{c} > summary")
    pagina.wait_for_timeout(600)
    assert pagina.evaluate("() => scrollY") == antes


def test_abrir_uma_secao_do_reel_pelo_titulo_leva_a_secao_para_a_tela_v160(pagina, pauta):
    pagina.set_viewport_size({"width": 1366, "height": 768})
    _abrir(pagina, pauta)
    _pronto(pagina)
    for n in (1, 2, 3, 4, 2):
        pagina.evaluate("n => document.querySelector('#reel-secao-' + n + ' > summary').scrollIntoView({block:'center'})", n)
        pagina.click(f"#reel-secao-{n} > summary")
        _no_meio(pagina, f"reel-secao-{n}")


def _png(cor=(200, 40, 40), tam=(320, 400)):
    import io
    from PIL import Image
    b = io.BytesIO()
    Image.new("RGB", tam, cor).save(b, "PNG")
    return b.getvalue()


def test_reel_foto_do_video_avisa_aceita_foto_e_usa_o_video_do_corretor_v160(pagina, pauta, tmp_path):
    if shutil.which("ffmpeg") is None:
        pytest.skip("ffmpeg não instalado (gera os vídeos do teste)")
    hevc, webm = tmp_path / "iphone.mov", tmp_path / "corrigido.webm"   # gerados na hora (nenhum vídeo entra no repositório)
    r = subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=320x568:rate=10", "-t", "2", "-c:v", "libx265",
                        "-tag:v", "hvc1", str(hevc)], capture_output=True)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "testsrc=size=360x640:rate=10", "-t", "3", "-c:v", "libvpx",
                    "-b:v", "300k", str(webm)], check=True)
    db = pauta
    pid = _abrir(pagina, db)
    _pronto(pagina)
    reel_secao(pagina, 4)
    # (a) o vídeo que não abre no navegador: o aviso, com as saídas
    if r.returncode == 0:
        pagina.set_input_files("#reel-video-arquivo", str(hevc))
        pagina.wait_for_selector("#reel-video-erro:not([hidden])", timeout=20000)
        assert "HEVC" in pagina.inner_text("#reel-video-erro") and "Corretor de vídeo" in pagina.inner_text("#reel-video-erro")
        pagina.click("[data-acao=reel-quadro-pessoa]")
        pagina.wait_for_selector("#recado .erro")
    # (b) a foto no lugar do vídeo
    foto = tmp_path / "print.png"
    foto.write_bytes(_png())
    antes = db.execute("select count(*) from radar_imagens").fetchone()[0]
    pagina.set_input_files("#reel-foto-arquivo", str(foto))
    pagina.wait_for_selector("#reel-foto-ver:not([hidden])")
    assert pagina.evaluate("() => document.querySelector('#reel-video-ver').hidden") and pagina.locator("#reel-video-erro:not([hidden])").count() == 0
    pagina.click("[data-acao=reel-quadro-pessoa]")
    pagina.wait_for_selector("#recado >> text=Quadro guardado como a foto da pessoa")
    assert db.execute("select count(*) from radar_imagens").fetchone()[0] == antes + 1
    img = db.execute("select largura, altura from radar_imagens where id = %s", (pagina.evaluate("() => REEL_ATIVO.cfg.fotos.pessoa"),)).fetchone()
    assert img == (320, 400)
    # a foto que não abre (HEIC): o aviso
    falsa = tmp_path / "foto.png"
    falsa.write_bytes(b"isto nao e uma imagem")
    pagina.set_input_files("#reel-foto-arquivo", str(falsa))
    pagina.wait_for_selector("#reel-video-erro:not([hidden]) >> text=HEIC")
    # (c) o vídeo do Corretor: sem o vídeo corrigido, o recado; com ele, o quadro sai do vídeo do Corretor
    pagina.click("[data-acao=reel-video-corretor]")
    pagina.wait_for_selector("#recado .erro >> text=O Corretor de vídeo ainda não tem o vídeo corrigido desta peça")
    vid, sha = "11111111-2222-3333-4444-555555555555", "a" * 64
    pagina.evaluate("([pid, vid, sha]) => { const ev = estadoVideo(); ev.peca = pid; ev.atual = {id:vid, situacao:'pronto', sha256:sha}; }", [pid, vid, sha])
    link = f"{BASE}/storage/v1/object/sign/radar-videos/corrigido/{vid}/{sha}.mp4?token=t"
    pedidos = []

    def funcao(rota):
        pedidos.append(json.loads(rota.request.post_data or "{}"))
        rota.fulfill(status=200, content_type="application/json", body=json.dumps(
            {"video": link, "quadros": [link] * 4, "sha256": sha, "expira_s": 600}))
    pagina.route("**/functions/v1/radar-video", funcao)
    pagina.route(f"**/storage/v1/object/sign/radar-videos/corrigido/{vid}/**",
                 lambda rota: rota.fulfill(status=200, content_type="video/webm", body=webm.read_bytes(), headers={"Access-Control-Allow-Origin": "*"}))
    pagina.click("[data-acao=reel-video-corretor]")
    pagina.wait_for_function("() => { const v = document.querySelector('#reel-video-ver'); return !v.hidden && v.readyState >= 2 && v.videoWidth > 0; }", timeout=20000)
    assert pedidos == [{"acao": "previa", "id": vid}]
    assert pagina.evaluate("() => document.querySelector('#reel-foto-ver').hidden")
    pagina.evaluate("() => new Promise(ok => { const v = document.querySelector('#reel-video-ver'); v.onseeked = () => ok(); v.currentTime = 1; })")
    pagina.click("[data-acao=reel-quadro-fundo]")
    pagina.wait_for_selector("#recado >> text=Quadro guardado como o fundo")
    img = db.execute("select largura, altura from radar_imagens where id = %s", (pagina.evaluate("() => REEL_ATIVO.cfg.fotos.fundo"),)).fetchone()
    assert img == (360, 640)
    assert pagina.evaluate("() => REEL_ATIVO.cfg.fundo") == "quadro"
