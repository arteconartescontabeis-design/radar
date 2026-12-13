"""v0.164.0 — o REEL COM A GRAVAÇÃO DENTRO DO MOLDE: o banco (sql/radar-molde-reel-v0.164.0.sql: a escolha em radar_videos.ajustes.molde,
conferida no ajustar e no editar, e a música do pedido só para o robô), a função radar-video de verdade (Deno: o link da música no
pegar), o robô (molde.py, navegador.py, molde_pagina.html + molde_robo.js e o radar-molde-reel.js da raiz, o caminho do molde em
montar.py e corrigir.py) e a reversão.

De ponta a ponta com a radar-video e a Azure simuladas (os helpers de test_radar_video_corrigir.py) e o vídeo sintético: o reel sai
com a abertura, as cenas trocando pela fala, a câmera, a música da biblioteca (baixada pelo link, conferida pelo sha256) e o final
escolhido, e passa na mesma conferência de sempre (1080x1920, 30 fps, h264 High, AAC 48 kHz, -14 LUFS ±1). O navegador é o Chromium
do ambiente (RADAR_VIDEO_CHROME ou o do Playwright); sem ele, os testes que desenham são pulados. Nomes, textos e músicas fictícios
(a "música" é um acorde gerado pelo ffmpeg).
"""
from __future__ import annotations

import contextlib
import hashlib
import io
import json
import os
import re
import shutil
import socket
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import psycopg
import pytest

import test_radar_funcao_video as fv

import radar_video_sintetico as sint
from conftest import ADMIN, EDITOR, RAIZ, carregar_fontes_novas, como, psql
from radar_video_funcao_falsa import FuncaoFalsa, pedido
from test_radar_banco import pauta  # noqa: F401
from test_radar_funcao_video import PONTE, ROBO as CAB_ROBO, funcao, na_fila_com_clipes, pedir, vid  # noqa: F401
from test_radar_video_banco import (ate_pronto, corretor, editar, pegar, pronto_com_mapa, reel, robo, tela,  # noqa: F401
                                    video)
from test_radar_video_corrigir import (ANON, CARTELA, CFG, CHAVE, FALA, FFMPEG, GANCHO, VID, _ambiente, _log_limpo, _partes,  # noqa: F401
                                       _workflow, clipes)

import conversa  # noqa: E402
import molde as mol  # noqa: E402
import navegador  # noqa: E402
from segredo import ErroVideo  # noqa: E402

MUSICA_ID = 7
SHA_M = "c" * 64
LINK = "https://mixkit.co/license/#musicFree"
FRASE_ITC = "o comitê gestor publicou nesta semana a orientação completa sobre o novo prazo de entrega"   # 89 caracteres


def _chrome() -> str | None:
    for c in (os.environ.get("RADAR_VIDEO_CHROME"), "/opt/pw-browsers/chromium", *map(shutil.which, ("google-chrome", "chromium"))):
        if c and Path(c).is_file() and os.access(c, os.X_OK):
            return c
    return None


CHROME = pytest.mark.skipif(_chrome() is None, reason="sem o Chrome/Chromium (o runner do GitHub tem o google-chrome)")


def _molde(**kw) -> dict:
    m = {"modelo": "plantao", "camera": True, "musica": MUSICA_ID, "final": "molde",
         "abertura": {"titulo": "Prazo do eSocial", "apoio": "O que muda"},
         "cenas": [{"texto": "O prazo do eSocial vence em 30/10", "destaque": "30/10", "rotulo": "Prazo"}],
         "fonte": "Fonte de teste"}
    m.update(kw)
    return m


# ================================================================== o banco
def test_migracao_roda_duas_vezes_e_a_reversao_desfaz(db):
    funcoes = ["radar_video_molde_falta", "radar_video_molde_texto_ok", "radar_video_molde_textos", "radar_video_musica_do_pedido"]
    for _ in range(2):
        r = psql(RAIZ / "sql" / "radar-molde-reel-v0.164.0.sql")
        assert r.returncode == 0, r.stderr
        assert r.stdout.split() == funcoes, r.stdout
    r = psql(RAIZ / "sql" / "radar-molde-reel-reversao.sql")
    assert r.returncode == 0 and r.stdout.strip() == "0", (r.stdout, r.stderr)
    # as três redefinidas voltam a ser as de antes (sem o molde)
    for f in ("radar_video_ajustes_falta", "radar_video_ajustar", "radar_video_editar"):
        assert db.execute("select prosrc !~ 'radar_video_molde' from pg_proc where proname = %s", (f,)).fetchone() == (True,), f
    assert db.execute("select public.radar_video_ajustes_falta('{\"molde\": {}}')").fetchone()[0] == "ajuste desconhecido"
    assert psql(RAIZ / "sql" / "radar-molde-reel-v0.164.0.sql").returncode == 0          # volta (para os outros testes)
    # o setup (o banco do zero) tem o mesmo: as funções novas e as três redefinidas com o molde
    setup = (RAIZ / "sql" / "radar-setup-v0.50.0.sql").read_text(encoding="utf-8")
    mig = (RAIZ / "sql" / "radar-molde-reel-v0.164.0.sql").read_text(encoding="utf-8")
    corpo = mig[mig.index("begin;\n") + 7:mig.rindex("commit;")].strip()
    assert corpo in setup
    rev = (RAIZ / "sql" / "radar-reversao-v0.50.0.sql").read_text(encoding="utf-8")
    assert all(f"drop function if exists public.{f}(" in rev for f in funcoes)


def _ajustar(vid, a):
    return tela("select radar_video_ajustar(%s, %s, null)", vid, json.dumps(a), uid=ADMIN)


def test_molde_conferido_no_ajustar(corretor, request):
    db = corretor
    pid, ana = reel(db)
    vid, _ = ate_pronto(db, pid, ana)
    cena = {"texto": "O prazo vence dia 20", "destaque": "dia 20"}
    for ruim, msg in [
            ("plantao", "molde: um objeto"),
            ({**_molde(), "cor": "azul"}, "molde: campo desconhecido"),
            (_molde(modelo="novela"), "molde: escolha um dos 7 modelos"),
            (_molde(camera="sim"), "molde: câmera ligada ou desligada"),
            (_molde(musica="7"), "molde: a música é o número dela"), (_molde(musica=0), "molde: a música é o número dela"),
            (_molde(final="nenhum"), "molde: o final é a cartela ou a identificação no molde"),
            (_molde(abertura={"titulo": ""}), "molde: a abertura tem o título"), (_molde(abertura={"titulo": "x" * 41}), "molde: a abertura"),
            (_molde(abertura={"titulo": "Prazo", "apoio": "a <b>"}), "molde: a abertura"),
            (_molde(fonte="x" * 61), "molde: a fonte do Plantão"),
            (_molde(cenas=[]), "molde: de 1 a 6 cenas"), (_molde(cenas=[cena] * 7), "molde: de 1 a 6 cenas"),
            (_molde(cenas=[cena, {"texto": "x" * 91}]), "molde: a cena 2 tem o texto"),
            (_molde(cenas=[{"texto": "Com {chave}"}]), "molde: a cena 1 tem o texto"),
            (_molde(cenas=[{"texto": "Linha\nquebrada"}]), "molde: a cena 1 tem o texto"),
            (_molde(cenas=[{"texto": "Prazo", "outro": 1}]), "molde: a cena 1 tem o texto"),
            (_molde(cenas=[{"texto": "O prazo vence", "destaque": "dia 20"}]), "molde: o destaque da cena 1 tem de ser um pedaço do texto"),
            (_molde(cenas=[{"texto": "Três coisas", "itens": ["A", "B"]}]), "molde: os itens da cena 1 são 3"),
            (_molde(cenas=[{"texto": "Três coisas", "itens": ["A", "B", "x" * 19]}]), "molde: os itens da cena 1 são 3")]:
        with pytest.raises(psycopg.errors.RaiseException, match="RADAR310: " + re.escape(msg)):
            _ajustar(vid, {"molde": ruim})
    # o bom: os 7 modelos, a Lista com os 3 itens; e "molde": null (sem molde) também passa
    bom = _molde(modelo="lista", camera=False, musica=None, final="cartela",
                 cenas=[{"texto": "Três obrigações do mês", "destaque": "Três", "rotulo": "Agenda", "itens": ["DAS", "FGTS", "DCTFWeb"]},
                        {"texto": "Fale com a gente", "apoio": "Atendimento de segunda a sexta"}])
    assert _ajustar(vid, {"molde": bom}) == {"id": vid, "modo": "montagem"}
    assert video(db, vid, "ajustes") == {"molde": bom}
    for modelo in mol.MODELOS:
        assert db.execute("select radar_video_ajustes_falta(%s)", (json.dumps({"molde": _molde(modelo=modelo)}),)).fetchone() == (None,)
    assert db.execute("select radar_video_ajustes_falta('{\"molde\": null}')").fetchone() == (None,)
    assert sorted(db.execute("select radar_video_molde_textos(%s)", (json.dumps(bom),)).fetchone()[0]) == sorted(
        ["Prazo do eSocial", "O que muda", "Fonte de teste", "Três obrigações do mês", "Três", "Agenda", "DAS", "FGTS", "DCTFWeb",
         "Fale com a gente", "Atendimento de segunda a sexta"])
    # um texto do molde copiado do boletim pago (ITC): recusado no ajustar, como o gancho
    db.execute("update radar_videos set situacao = 'pronto' where id = %s", (vid,))
    carregar_fontes_novas(db, request)
    db.execute("""insert into radar_capturas (fonte_id, url, titulo, texto, hash_titulo)
                  select id, 'https://boletim.exemplo/m', 'Boletim de mentira', %s, 'h-boletim-molde' from radar_fontes where slug = 'itc-email'""",
               (FRASE_ITC,))
    with pytest.raises(psycopg.errors.RaiseException, match="RADAR303: um texto do molde"):
        _ajustar(vid, {"molde": _molde(cenas=[{"texto": FRASE_ITC}])})
    assert video(db, vid, "ajustes") == {"molde": bom}


def test_molde_conferido_no_editar_da_aba_video(corretor, request):
    db = corretor
    pid, ana, vid = pronto_com_mapa(db)
    with pytest.raises(psycopg.errors.RaiseException, match="RADAR310: molde: escolha um dos 7 modelos"):
        editar(vid, {"molde": _molde(modelo="novela")})
    carregar_fontes_novas(db, request)
    db.execute("""insert into radar_capturas (fonte_id, url, titulo, texto, hash_titulo)
                  select id, 'https://boletim.exemplo/n', 'Boletim de mentira', %s, 'h-boletim-molde-e' from radar_fontes where slug = 'itc-email'""",
               (FRASE_ITC,))
    with pytest.raises(psycopg.errors.RaiseException, match="RADAR303: um texto do molde"):
        editar(vid, {"molde": _molde(abertura={"titulo": "Prazo"}, cenas=[{"texto": FRASE_ITC}])})
    assert editar(vid, {"legenda_cor": "azul", "molde": _molde()})["modo"] == "montagem"
    assert video(db, vid, "ajustes") == {"legenda_cor": "azul", "molde": _molde()}


def _musica_no_banco(db, ativa=True, situacao="pronta") -> int:
    return db.execute("""insert into radar_musicas (nome, estilo, fonte, licenca, link_licenca, sha256, bytes, duracao_s, situacao, ativa)
                         values ('Acorde de teste', 'corporativa', 'Mixkit', 'Mixkit Free License', %s, %s, 20000, 60, %s, %s)
                         returning id""", (LINK, SHA_M, situacao, ativa)).fetchone()[0]


@pytest.fixture()
def com_musicas(corretor):
    yield corretor
    corretor.execute("truncate radar_musicas restart identity")


def test_musica_do_pedido_so_para_o_robo_e_so_a_pronta_e_ativa(com_musicas):
    db = com_musicas
    m = _musica_no_banco(db)
    pid, ana = reel(db)
    vid, _ = ate_pronto(db, pid, ana)
    _ajustar(vid, {"molde": _molde(musica=m)})
    p = pegar()
    assert p["id"] == vid and p["ajustes"]["molde"]["musica"] == m
    sql = "select radar_video_musica_do_pedido(%s, %s)"
    assert robo(sql, vid, p["tentativa"]) == {"id": m, "caminho": f"musicas/{m}/{SHA_M}.mp3", "bytes": 20000, "sha256": SHA_M,
                                              "duracao_s": 60}
    # a equipe não chama (é do papel interno); a rodada errada é recusada, como as outras ações do robô
    for papel, uid in (("authenticated", ADMIN), ("authenticated", EDITOR), ("anon", None)):
        with como(papel, uid) as c, pytest.raises(psycopg.errors.InsufficientPrivilege):
            c.execute(sql, (vid, p["tentativa"]))
    with pytest.raises(psycopg.errors.RaiseException, match="RADAR316"):
        robo(sql, vid, p["tentativa"] + 1)
    # desativada (ou ainda enviando): sem música, o reel sai sem ela
    db.execute("update radar_musicas set ativa = false where id = %s", (m,))
    assert robo(sql, vid, p["tentativa"]) is None
    db.execute("update radar_musicas set ativa = true, situacao = 'enviando' where id = %s", (m,))
    assert robo(sql, vid, p["tentativa"]) is None
    db.execute("update radar_videos set ajustes = %s where id = %s", (json.dumps({"molde": _molde(musica=None)}), vid))
    assert robo(sql, vid, p["tentativa"]) is None


# ================================================================== a função radar-video (Deno)
def test_funcao_pegar_da_o_link_da_musica_do_molde(vid):
    db = vid
    try:
        m = _musica_no_banco(db)
        pid, ana, v = na_fila_com_clipes(db)
        db.execute("update radar_videos set ajustes = %s where id = %s", (json.dumps({"molde": _molde(musica=m)}), v))
        # o MP3 sumiu do armazenamento: o pegar segue, sem a música (o robô monta sem ela e avisa)
        status, r = pedir({"acao": "pegar"}, cab=CAB_ROBO)
        assert status == 200 and r["pedido"]["id"] == v and r["links"]["musica"] is None, (status, r)
        pedir({"acao": "falhar", "id": v, "tentativa": 1, "codigo": "formato"}, cab=CAB_ROBO)
        db.execute("update radar_videos set situacao = 'na_fila', tentativas = 0 where id = %s", (v,))
        fv.guardar(f"musicas/{m}/{SHA_M}.mp3", 20000, "audio/mpeg")
        status, r = pedir({"acao": "pegar"}, cab=CAB_ROBO)
        assert status == 200 and r["pedido"]["id"] == v, (status, r)
        t = r["pedido"]["tentativa"]
        mus = r["links"]["musica"]
        assert {k: mus[k] for k in ("id", "bytes", "sha256")} == {"id": m, "bytes": 20000, "sha256": SHA_M}
        assert mus["url"].split("?")[0] == f"{PONTE}/storage/v1/object/sign/radar-videos/musicas/{m}/{SHA_M}.mp3"
        # o robô só lê a música do pedido (o links não dá outra)
        st, ln = pedir({"acao": "links", "id": v, "tentativa": t, "ler": [f"musicas/{m}/{SHA_M}.mp3"]}, cab=CAB_ROBO)
        assert st == 403
        pedir({"acao": "falhar", "id": v, "tentativa": t, "codigo": "formato"}, cab=CAB_ROBO)
        # a música desativada antes de o robô pegar: o pedido vem sem ela
        db.execute("update radar_musicas set ativa = false")
        db.execute("update radar_videos set situacao = 'na_fila', tentativas = 0 where id = %s", (v,))
        status, r = pedir({"acao": "pegar"}, cab=CAB_ROBO)
        assert status == 200 and r["pedido"]["id"] == v and r["links"]["musica"] is None, (status, r)
    finally:
        db.execute("truncate radar_musicas restart identity")


# ================================================================== o robô, por partes
def test_dados_do_molde_normalizados_e_fora_da_forma_sem_molde():
    m = mol.dados_de({"molde": _molde(camera=None, cenas=[{"texto": "  O prazo   vence  ", "destaque": "prazo"}])})
    assert m == {"modelo": "plantao", "camera": True, "musica": MUSICA_ID, "final": "molde",
                 "abertura": {"titulo": "Prazo do eSocial", "apoio": "O que muda"},
                 "cenas": [{"texto": "O prazo vence", "destaque": "prazo", "rotulo": "", "apoio": "", "itens": []}], "fonte": "Fonte de teste"}
    assert mol.dados_de({"molde": _molde(camera=False, musica=True, final="x")})["camera"] is False
    assert mol.dados_de({"molde": _molde(musica=True)})["musica"] is None and mol.dados_de({"molde": _molde(final="x")})["final"] == "cartela"
    for ruim in ({}, {"molde": None}, {"molde": _molde(modelo="novela")}, {"molde": _molde(cenas=[])}, {"molde": _molde(cenas=[{"texto": "a<b"}])},
                 {"molde": _molde(cenas=[{"texto": "Prazo", "destaque": "multa"}])}, {"molde": _molde(abertura={})},
                 {"molde": _molde(cenas=[{"texto": "Itens", "itens": ["A"]}])}, "molde"):
        assert mol.dados_de(ruim) is None, ruim


def test_cenas_trocam_no_comeco_de_frase_com_no_minimo_2_5_s():
    blocos = [{"em_s": 0.0, "texto": "O prazo do eSocial"}, {"em_s": 2.1, "texto": "vence em 30/10."}, {"em_s": 4.6, "texto": "Quem"},
              {"em_s": 5.2, "texto": "atrasa paga multa."}, {"em_s": 8.9, "texto": "Fale com a gente."}, {"em_s": 10.4, "texto": "Até logo"}]
    # 3 cenas em 12 s: as divisões (4 e 8) vão para os começos de frase mais perto (4,6 e 8,9)
    assert mol.planejar(3, blocos, 12.0) == ([(0.0, 4.6), (4.6, 8.9), (8.9, 12.0)], 0)
    # com o gancho de 3 s: as cenas começam no fim dele
    tempos, cortadas = mol.planejar(2, blocos, 12.0, 3.0)
    assert tempos == [(3.0, 7.5), (7.5, 12.0)] and cortadas == 0              # 8,9 fica longe demais da divisão (7,5): fica a divisão
    # sem tempo para todas: as do fim ficam de fora (2,5 s cada)
    tempos, cortadas = mol.planejar(6, blocos, 6.0)
    assert len(tempos) == 2 and cortadas == 4 and all(b - a >= mol.CENA_MIN_S for a, b in tempos)
    # fala curta: uma cena só, a fala inteira
    assert mol.planejar(3, blocos[:1], 1.5) == ([(0.0, 1.5)], 2)


def test_conversa_confere_a_musica_do_pegar():
    link = lambda url, caminho: f"{url}#{caminho}"
    bom = {"id": 7, "bytes": 20000, "sha256": SHA_M, "url": "https://x/musica"}
    assert conversa._musica(bom, link) == {**bom, "caminho": f"musicas/7/{SHA_M}.mp3", "url": f"https://x/musica#musicas/7/{SHA_M}.mp3"}
    for ruim in (None, [], {**bom, "id": True}, {**bom, "id": "7"}, {**bom, "id": 0}, {**bom, "bytes": 100}, {**bom, "bytes": 30 * 1024 * 1024},
                 {**bom, "sha256": "C" * 64}, {**bom, "sha256": "c" * 63}):
        assert conversa._musica(ruim, link) is None, ruim

    def recusa(url, caminho):
        raise ErroVideo("resposta_invalida", "pegar")
    assert conversa._musica(bom, recusa) is None
    assert re.fullmatch(conversa._CAMINHO, f"musicas/7/{SHA_M}.mp3") and not re.fullmatch(conversa._CAMINHO, f"musicas/7/{SHA_M}.wav")


def test_paleta_do_molde_igual_a_dos_stories():
    js = (RAIZ / "radar-molde-reel.js").read_text(encoding="utf-8")
    st = (RAIZ / "radar-stories.js").read_text(encoding="utf-8")
    bloco = js[js.index("const PAL = {"):js.index("}};", js.index("const PAL = {"))]
    for nome, campos in re.findall(r"(\w+):\{([^}]*)\}", bloco):
        do_story = re.search(rf"\b{nome}:\{{([^}}]*)\}}", st).group(1)
        for k, v in re.findall(r"(\w+):\"(#[0-9A-F]{6})\"", campos):
            assert f'{k}:"{v}"' in do_story, (nome, k, v)
    assert 'versao:"0.164.0"' in js.replace(" ", "")


# ================================================================== o navegador sem rede e os 7 modelos
@pytest.fixture(scope="module")
def quadro_cinza(tmp_path_factory):
    """Um quadro da "gravação" todo cinza médio (128): o que o molde desenhar por cima aparece."""
    if not sint.tem_ffmpeg():
        pytest.skip("ffmpeg e ffprobe não instalados")
    p = tmp_path_factory.mktemp("molde_quadro") / "q.jpg"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "color=c=0x808080:s=1080x1920:d=1", "-frames:v", "1", "-q:v", "2", str(p)],
                   check=True)
    return p


def _cfg(modelo: str, **kw) -> dict:
    m = mol.dados_de({"molde": _molde(modelo=modelo, cenas=[
        {"texto": "O prazo do eSocial vence em 30/10", "destaque": "30/10", "rotulo": "Prazo", "apoio": "Confira a agenda do mês",
         "itens": ["DAS", "FGTS", "DCTFWeb"]},
        {"texto": "Fale com a gente", "rotulo": "Contato"}])})
    cenas = [{**c, "ini": a, "fim": b} for c, (a, b) in zip(m["cenas"], [(0.0, 4.0), (4.0, 8.0)])]
    return {"modelo": modelo, "camera": m["camera"], "final": m["final"], "abertura": m["abertura"], "cenas": cenas, "fonte": m["fonte"],
            "legal": CARTELA[0], **kw}


def _cinza_no_rosto(dado: str, tmp: Path) -> float:
    """O desvio médio do cinza 128 na região do rosto (x 380 a 700, y 640 a 1040): perto de 0 = nada desenhado sobre o rosto."""
    from PIL import Image
    tmp.write_bytes(__import__("base64").b64decode(dado.split(",", 1)[1]))
    im = Image.open(tmp).convert("L").crop((380, 640, 700, 1040))
    px = im.tobytes()
    return sum(abs(p - 128) for p in px) / len(px)


@CHROME
def test_os_7_modelos_desenham_sem_nada_sobre_o_rosto(quadro_cinza, tmp_path, monkeypatch):
    """Cada modelo: a abertura e um quadro de cada cena (com o gancho nos 3 primeiros segundos), JPEGs diferentes entre os modelos; o
    rosto (o centro da gravação) fica sem texto nem painel, com e sem a câmera."""
    monkeypatch.setenv("RADAR_VIDEO_CHROME", _chrome())
    vistos = set()
    with navegador.Navegador(mol.arquivos_da_pagina(), quadros=lambda c: quadro_cinza if c.startswith("/q/") else None) as nav:
        nav.abrir_pagina()
        for modelo in mol.MODELOS:
            for camera in (True, False):
                cfg = {**_cfg(modelo), "camera": camera, "gancho": {"texto": GANCHO, "fim": 3.0}}
                r = nav.avaliar(f"ROBO.iniciar({json.dumps(cfg, ensure_ascii=False)})")
                assert r["cabem"] is True and r["naoCabem"] == [] and r["ganchoNaoCabe"] is False and r["fonte"] is True, (modelo, r)
                assert [c[0] for c in r["cenas"]][0] == "gancho" and r["cenas"][-1][2] == 8.0, (modelo, r["cenas"])
                for tipo, t in (("a", 1.2), ("m", 1.5), ("m", 3.5), ("m", 6.0)):
                    dado = nav.avaliar(f"ROBO.quadro('{tipo}', 1, {t}, 0.5, 0.9)")
                    assert dado.startswith("data:image/jpeg;base64,") and len(dado) > 20000, (modelo, tipo, t)
                    if camera:                                     # (no cinza liso, a câmera não muda o quadro)
                        vistos.add(hashlib.sha256(dado.encode()).hexdigest())
                    if tipo == "m":
                        assert _cinza_no_rosto(dado, tmp_path / "q.jpg") < 6, (modelo, camera, t)
    assert len(vistos) == len(mol.MODELOS) * 4


@CHROME
def test_texto_que_nao_cabe_e_o_gancho_que_nao_cabe(quadro_cinza, monkeypatch):
    monkeypatch.setenv("RADAR_VIDEO_CHROME", _chrome())
    longo = "Palavrasimensasquenaoquebram" * 3
    with navegador.Navegador(mol.arquivos_da_pagina(), quadros=lambda c: quadro_cinza) as nav:
        nav.abrir_pagina()
        cfg = _cfg("cartao")
        cfg["cenas"][1]["texto"] = longo[:90]
        r = nav.avaliar(f"ROBO.iniciar({json.dumps(cfg)})")
        assert r["cabem"] is False and r["naoCabem"] == [2]
        cfg = {**_cfg("cartao"), "gancho": {"texto": longo, "fim": 3.0}}
        r = nav.avaliar(f"ROBO.iniciar({json.dumps(cfg)})")
        assert r["cabem"] is False and r["naoCabem"] == [] and r["ganchoNaoCabe"] is True          # o robô tira o gancho e desenha


class _Contador(BaseHTTPRequestHandler):
    pedidos = 0

    def log_message(self, *a):
        pass

    def do_GET(self):
        type(self).pedidos += 1
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"ok")


@CHROME
def test_navegador_sem_rede_so_os_arquivos_da_lista(tmp_path, monkeypatch):
    """A página não alcança nada fora da lista: nem a internet, nem um servidor local, nem um arquivo do disco que não está na lista."""
    monkeypatch.setenv("RADAR_VIDEO_CHROME", _chrome())
    srv = ThreadingHTTPServer(("127.0.0.1", 0), _Contador)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    porta = srv.server_address[1]
    segredo_ = tmp_path / "segredo.txt"
    segredo_.write_text("nao pode sair", encoding="utf-8")
    try:
        with navegador.Navegador(mol.arquivos_da_pagina(), quadros=lambda c: None) as nav:
            nav.abrir_pagina()
            js = """(async () => { const r = [];
              for (const u of %s) { try { const x = await fetch(u); r.push(x.status); } catch (e) { r.push("bloqueado"); } }
              return r; })()"""
            alvos = ["https://example.com/", f"http://127.0.0.1:{porta}/", f"http://localhost:{porta}/", "file://" + str(segredo_),
                     "/q/1.jpg", "/../segredo.txt", "/radar-molde-reel.js"]
            # a CSP da página já recusa todo fetch (connect-src 'none')
            assert nav.avaliar(js % json.dumps(alvos)) == ["bloqueado"] * 7
            # e sem a CSP, a interceptação: só o que está na lista sai (o resto nem chega à rede)
            nav.chamar("Page.setBypassCSP", {"enabled": True}, sessao=True)
            nav.abrir_pagina()
            assert nav.avaliar(js % json.dumps(alvos)) == ["bloqueado"] * 6 + [200]
            assert nav.avaliar("ROBO.iniciar({}).then(() => 1, () => 1)") == 1           # forma ruim: erro na página, sem travar
    finally:
        srv.shutdown()
        srv.server_close()
    assert _Contador.pedidos == 0


def test_sem_o_navegador_o_erro_e_navegador_ausente(monkeypatch):
    monkeypatch.setenv("RADAR_VIDEO_CHROME", "/nao/existe/chrome")
    with pytest.raises(ErroVideo) as e:
        with navegador.Navegador(mol.arquivos_da_pagina()):
            pass
    assert e.value.codigo == "navegador_ausente"


# ================================================================== de ponta a ponta
@pytest.fixture(scope="module")
def musica(tmp_path_factory) -> bytes:
    """12 s de um acorde (a "música" da biblioteca), em MP3."""
    if not sint.tem_ffmpeg():
        pytest.skip("ffmpeg e ffprobe não instalados")
    p = tmp_path_factory.mktemp("molde_musica") / "m.mp3"
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", "sine=f=220:d=12", "-f", "lavfi", "-i", "sine=f=330:d=12",
                    "-f", "lavfi", "-i", "sine=f=440:d=12", "-filter_complex", "amix=inputs=3,volume=2", "-ac", "2", "-ar", "44100",
                    "-c:a", "libmp3lame", "-b:a", "128k", str(p)], check=True)
    return p.read_bytes()


def _rodar(pasta: Path, clipes, musica: bytes | None, molde: dict, gancho: str | None = GANCHO, musica_ruim: bool = False):
    f = FuncaoFalsa(CHAVE, ANON)
    for n, d in enumerate((clipes.c1, clipes.c2), 1):
        f.guardar(f"bruto/{VID}/{n}", d, "video/mp4")
    if musica is not None:
        cam = f"musicas/{MUSICA_ID}/{hashlib.sha256(musica).hexdigest()}.mp3"
        f.guardar(cam, musica[:-100] + b"\0" * 100 if musica_ruim else musica, "audio/mpeg")
        f.musicas[MUSICA_ID] = cam
    f.enfileirar(pedido(VID, _partes(clipes.c1, clipes.c2), FALA, CFG, cartela=CARTELA, gancho=gancho, ajustes={"molde": molde}))
    log = io.StringIO()
    try:
        with _ambiente(f, RADAR_VIDEO_CHROME=_chrome() or ""), contextlib.redirect_stdout(log):
            passos = _workflow(pasta / "trabalho", pasta / "saidas")
    finally:
        f.fechar()
    fim = f.final.get(VID) or {}
    video_ = pasta / "reel.mp4"
    if fim.get("sha256"):
        video_.write_bytes(f.objetos[f"corrigido/{VID}/{fim['sha256']}.mp4"]["dados"])
    return f, passos, log.getvalue(), fim, video_


def _rms(video_: Path, ini: float, dur: float) -> float:
    """O volume médio (dBFS) de um trecho do áudio do reel."""
    r = subprocess.run(["ffmpeg", "-v", "info", "-ss", str(ini), "-t", str(dur), "-i", str(video_), "-af", "volumedetect", "-f", "null", "-"],
                       capture_output=True, text=True)
    return float(re.search(r"mean_volume: (-?[\d.]+) dB", r.stderr).group(1))


@pytest.fixture(scope="module")
def plantao(clipes, musica, tmp_path_factory):
    if _chrome() is None:
        pytest.skip("sem o Chrome/Chromium")
    pasta = tmp_path_factory.mktemp("molde_plantao")
    return (*_rodar(pasta, clipes, musica, _molde()), pasta)


@FFMPEG
@CHROME
def test_plantao_com_gancho_musica_e_final_no_molde(plantao):
    f, passos, log, fim, video_, pasta = plantao
    assert {k: v[0] for k, v in passos.items()} == {"pegar": 0, "preparar": 0, "transcrever": 0, "alinhar": 0, "montar": 0, "entregar": 0}
    assert fim.get("situacao") == "pronto", (fim, log)
    rel = fim["relatorio"]
    m, saida, conf = rel["molde"], rel["saida"], rel["conferencia"]
    assert {k: m[k] for k in ("modelo", "camera", "final", "musica", "musica_escolhida", "gancho", "linear")} == {
        "modelo": "plantao", "camera": True, "final": "molde", "musica": MUSICA_ID, "musica_escolhida": MUSICA_ID, "gancho": True,
        "linear": True}
    # o gancho nos 3 primeiros segundos da fala, no lugar do texto do molde; a cena única até o fim (a última, com o "Fale conosco")
    assert m["cenas"] == [["gancho", 0.0, 3.0], ["cta", 3.0, round(saida["fala_s"], 3)]] or m["cenas"][0][:3] == ["gancho", 0.0, 3.0]
    # a abertura (1,6 s) + a fala + a identificação no molde (1,5 s), sem a cartela; os quadros todos desenhados
    assert (saida["abertura_s"], saida["final_molde_s"], saida["cartela_s"]) == (1.6, 1.5, 0.0)
    assert fim["duracao"] == pytest.approx(1.6 + saida["fala_s"] + 1.5, abs=0.07)
    assert m["quadros"] == round((1.6 + saida["fala_s"] + 1.5) * 30) or abs(m["quadros"] - (1.6 + saida["fala_s"] + 1.5) * 30) <= 2
    # a mesma conferência de sempre
    assert conf["codec"] == "h264 high" and conf["fps"] == 30 and conf["audio"] == "aac 48 kHz 2 canais" and conf["sem_gps"] is True
    assert conf["lufs"] == pytest.approx(-14, abs=1) and conf["moov_inicio"] is True
    # a legenda embaixo, sem o gancho no libass (o molde desenha o gancho)
    assert rel["legenda"]["posicao"] == "baixo"
    ass = (pasta / "trabalho" / "sai" / "legenda.ass").read_text(encoding="utf-8")
    assert GANCHO not in ass and "eSocial muda" not in ass
    # a música: baixada pelo link (conferida pelo sha256) e tocando na abertura, onde ainda não há fala
    assert any(g.startswith(f"musicas/{MUSICA_ID}/") for g in f.gets)
    assert _rms(video_, 0.1, 1.2) > -35
    # a capa, os quadros e o vídeo subiram como sempre; o log sem os textos
    assert all(f"quadros/{VID}/{fim['sha256']}/q{k}.jpg" in f.objetos for k in range(1, 5))
    _log_limpo(log, "Plantão", "Fonte de teste", "O que muda")
    assert not list((pasta / "trabalho" / "sai").glob("mo/*.jpg")) and not list((pasta / "trabalho" / "sai").glob("mq/*.jpg"))


@pytest.fixture(scope="module")
def tela_cheia(clipes, musica, tmp_path_factory):
    if _chrome() is None:
        pytest.skip("sem o Chrome/Chromium")
    pasta = tmp_path_factory.mktemp("molde_tela_cheia")
    molde = _molde(modelo="tela-cheia", camera=False, final="cartela", fonte="",
                   cenas=[{"texto": "O prazo do eSocial vence em 30/10", "destaque": "30/10"}, {"texto": "Fale com a gente"}])
    return (*_rodar(pasta, clipes, musica, molde, gancho=None, musica_ruim=True), pasta)


@FFMPEG
@CHROME
def test_tela_cheia_sem_camera_com_cartela_e_musica_que_nao_confere(tela_cheia):
    """A música baixada que não é a da biblioteca (o sha256 não confere): o reel sai sem ela, com o aviso. O final é a cartela de
    sempre, depois do molde; sem o gancho, as cenas começam no início da fala."""
    f, passos, log, fim, video_, pasta = tela_cheia
    assert fim.get("situacao") == "pronto", (fim, log)
    rel = fim["relatorio"]
    m, saida = rel["molde"], rel["saida"]
    assert m["modelo"] == "tela-cheia" and m["camera"] is False and m["final"] == "cartela" and m["gancho"] is False
    assert m["musica"] is None and m["musica_escolhida"] == MUSICA_ID and "musica_indisponivel" in rel["avisos"]
    assert m["cenas"][0][1] == 0.0 and len(m["cenas"]) in (1, 2)
    if len(m["cenas"]) == 1:
        assert "molde_cenas_cortadas" in rel["avisos"]
    assert saida["abertura_s"] == 1.6 and saida["final_molde_s"] == 0.0 and saida["cartela_s"] > 0
    assert rel["conferencia"]["lufs"] == pytest.approx(-14, abs=1)
    assert _rms(video_, 0.1, 1.2) < -60                                                          # sem música: a abertura em silêncio
    _log_limpo(log)


@FFMPEG
@CHROME
def test_fala_longa_sai_sem_o_molde(clipes, tmp_path, monkeypatch):
    """Acima de 3 minutos de fala, o reel sai como sempre (sem o molde), com o aviso."""
    monkeypatch.setattr(mol, "FALA_MAX_S", 2.0)
    f, passos, log, fim, video_ = _rodar(tmp_path, clipes, None, _molde(musica=None))
    rel = fim["relatorio"]
    assert fim["situacao"] == "pronto" and "molde_longo" in rel["avisos"] and rel.get("molde", {}).get("modelo") is None
    assert rel["saida"].get("abertura_s", 0) == 0 and rel["legenda"]["gancho"] is True
