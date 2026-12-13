"""v0.163.0: a BIBLIOTECA DE MÚSICAS dos reels (Configurações → “Músicas dos reels”) — o banco (sql/radar-musicas-v0.163.0.sql: a
tabela, as funções e as permissões), a função radar-video de verdade (Deno) com o armazenamento de mentira de
test_radar_funcao_video.py (musica_enviar, musica_concluida e musica_ouvir) e a tela com um MP3 de verdade (gerado pelo ffmpeg: um
tom de 12 s, sem música de ninguém)."""
from __future__ import annotations

import hashlib
import shutil
import subprocess

import psycopg
import pytest

import test_radar_funcao_video as fv
from conftest import ADMIN, EDITOR, LEITOR, RAIZ, como, psql
from test_radar_funcao_video import ANON, PONTE, funcao, pedir, subir  # noqa: F401 (funcao: fixture)

SHA_A, SHA_B = "a" * 64, "b" * 64
LINK = "https://mixkit.co/license/#musicFree"
CRIAR = "select radar_musica_criar(%s, %s, %s, %s, %s, %s, %s, %s, %s, %s::numeric)"
CAMPOS = ("Running Out of Time", "corporativa", "Mixkit", "Mixkit Free License", False, "", LINK)


def criar(c, sha=SHA_A, campos=CAMPOS, bytes_=120_000, dur=95.24):
    return c.execute(CRIAR, (*campos, sha, bytes_, dur)).fetchone()[0]


def erro(c, sql, args=()):
    with pytest.raises(psycopg.errors.RaiseException) as e:
        c.execute(sql, args)
    return str(e.value).split("\n")[0]


@pytest.fixture()
def mus(limpo):
    yield limpo
    limpo.execute("truncate radar_musicas restart identity")


# ------------------------------------------------------------------------------------------------ o banco
def test_migracao_roda_duas_vezes_e_a_reversao_desfaz(mus):
    for _ in range(2):
        r = psql(RAIZ / "sql" / "radar-musicas-v0.163.0.sql")
        assert r.returncode == 0, r.stderr
        assert r.stdout.split() == ["radar_musicas|t|1"], r.stdout
    r = psql(RAIZ / "sql" / "radar-musicas-reversao.sql")
    assert r.returncode == 0 and r.stdout.strip() == "0", (r.stdout, r.stderr)
    assert mus.execute("select count(*) from pg_proc where proname like 'radar_musica%'").fetchone()[0] == 0
    assert psql(RAIZ / "sql" / "radar-musicas-v0.163.0.sql").returncode == 0          # volta (para os outros testes)


def test_quem_envia_quem_ve_e_o_que_o_banco_confere(mus):
    # o leitor e o visitante não enviam; o leitor não vê o envio que não terminou
    with como("authenticated", LEITOR) as c:
        assert "RADAR431" in erro(c, CRIAR, (*CAMPOS, SHA_A, 120_000, 95))
    with como("anon") as c:
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            criar(c)
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            c.execute("select id from radar_musicas")
    with como("authenticated", EDITOR) as c:
        # os campos: a mesma mensagem que a tela mostra
        for campos, trecho in (((" a", *CAMPOS[1:]), "o nome da música tem de 2 a 80"), ((CAMPOS[0], "pop", *CAMPOS[2:]), "escolha o estilo"),
                               ((*CAMPOS[:2], "<b>", *CAMPOS[3:]), "informe a fonte"), ((*CAMPOS[:4], True, " ", LINK), "a licença exige crédito"),
                               ((*CAMPOS[:6], "http://mixkit.co/license"), "informe o link da licença"), ((*CAMPOS[:6], "https://a b.com/x"), "informe o link da licença")):
            assert erro(c, CRIAR, (*campos, SHA_A, 120_000, 95)).startswith(f"RADAR432: {trecho}"), campos
        for sha, b, d, trecho in (("x" * 64, 120_000, 95, "não foi lido"), (SHA_A, 9_000, 95, "de 10 KB a 20 MB"), (SHA_A, 120_000, 9.9, "de 10 segundos")):
            assert erro(c, CRIAR, (*CAMPOS, sha, b, d)).startswith("RADAR433"), trecho
        m = criar(c, dur=95.24)
        assert c.execute("select count(*) from radar_musicas").fetchone()[0] == 0         # enviando: ninguém vê
        assert c.execute("select radar_musica_para_envio(%s)", (m,)).fetchone()[0] == {
            "id": m, "situacao": "enviando", "bytes": 120_000, "caminho": f"musicas/{m}/{SHA_A}.mp3"}
        assert "RADAR436" in erro(c, "select radar_musica_para_ouvir(%s)", (m,))         # ainda não se ouve
        # o mesmo arquivo de novo, antes de terminar: o envio anterior sai e começa outro
        m2 = criar(c)
        assert m2 != m and mus.execute("select array_agg(id) from radar_musicas").fetchone()[0] == [m2]
        c.execute("select radar_musica_enviada(%s)", (m2,))
        assert "RADAR436" in erro(c, "select radar_musica_enviada(%s)", (m2,))           # uma vez só
        assert erro(c, CRIAR, (*CAMPOS, SHA_A, 120_000, 95)) == \
            f"RADAR434: esta música já está na biblioteca (“Running Out of Time”, nº {m2})"
        # o crédito só fica quando a licença exige; a duração com uma casa
        m3 = criar(c, SHA_B, ("  Investigations ", "noticia", "Kevin MacLeod (incompetech)", "CC BY 4.0", True,
                              " Música: “Investigations” — Kevin MacLeod (incompetech.com), licença CC BY 4.0 ", LINK), dur=180.06)
        c.execute("select radar_musica_enviada(%s)", (m3,))
        assert mus.execute("select nome, credito, duracao_s::text, criado_por::text from radar_musicas where id = %s", (m3,)).fetchone() == (
            "Investigations", "Música: “Investigations” — Kevin MacLeod (incompetech.com), licença CC BY 4.0", "180.1", EDITOR)
    # o leitor vê a lista (sem o sha256 nem quem enviou) e ouve, mas não muda
    with como("authenticated", LEITOR) as c:
        assert c.execute("select id, nome, ativa from radar_musicas order by nome").fetchall() == [(m3, "Investigations", True), (m2, "Running Out of Time", True)]
        for col in ("sha256", "criado_por", "*"):
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                c.execute(f"select {col} from radar_musicas")
        assert c.execute("select radar_musica_para_ouvir(%s)", (m2,)).fetchone()[0] == f"musicas/{m2}/{SHA_A}.mp3"
        assert "RADAR431" in erro(c, "select radar_musica_ativar(%s, false)", (m2,))
        assert "RADAR431" in erro(c, "select radar_musica_editar(%s, %s, %s, %s, %s, %s, %s, %s)", (m2, *CAMPOS))
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            c.execute("update radar_musicas set ativa = false")
        with pytest.raises(psycopg.errors.InsufficientPrivilege):
            c.execute("select radar_musica_campos_falta(%s, %s, %s, %s, %s, %s, %s)", CAMPOS)
    # o administrador edita (o crédito sai quando a licença não exige) e desativa; a desativada segue na lista (a tela esconde)
    with como("authenticated", ADMIN) as c:
        c.execute("select radar_musica_editar(%s, %s, %s, %s, %s, %s, %s, %s)", (m3, "Investigations", "piano", "Kevin MacLeod", "CC BY 4.0", False, "x", LINK))
        assert "RADAR432" in erro(c, "select radar_musica_editar(%s, %s, %s, %s, %s, %s, %s, %s)", (m3, "Investigations", "piano", "K", "CC", True, "", LINK))
        c.execute("select radar_musica_ativar(%s, false)", (m3,))
        assert c.execute("select estilo, credito, exige_credito, ativa from radar_musicas where id = %s", (m3,)).fetchone() == ("piano", "", False, False)
        assert "RADAR436" in erro(c, "select radar_musica_ativar(%s, true)", (999,))
    # o robô (service_role) lê tudo, até o sha256, para baixar a música nas próximas versões
    with como("service_role") as c:
        assert c.execute("select count(sha256) from radar_musicas").fetchone()[0] == 2


def test_a_biblioteca_tem_limite_de_300(mus):
    mus.execute("""insert into radar_musicas (nome, estilo, fonte, licenca, link_licenca, sha256, bytes, duracao_s, situacao)
                   select 'M' || g, 'lofi', 'Mixkit', 'Mixkit Free License', %s, lpad(to_hex(g), 64, '0'), 20000, 60, 'pronta'
                     from generate_series(1, 300) g""", (LINK,))
    with como("authenticated", EDITOR) as c:
        assert erro(c, CRIAR, (*CAMPOS, SHA_A, 120_000, 95)).startswith("RADAR435")


# ------------------------------------------------------------------------------------------------ a função radar-video
@pytest.fixture()
def fmus(funcao, mus):
    fv.zerar()
    return mus


def dados_envio(sha=SHA_A, **extra):
    return {"acao": "musica_enviar", "nome": "Running Out of Time", "estilo": "corporativa", "fonte": "Mixkit", "licenca": "Mixkit Free License",
            "exige_credito": False, "credito": "", "link_licenca": LINK, "sha256": sha, "bytes": 20_000, "duracao_s": 95.2, **extra}


def test_funcao_envia_confere_o_arquivo_e_da_o_link_de_ouvir(fmus):
    db = fmus
    # o bucket antigo (sem o audio/mpeg nos tipos): a função acrescenta o tipo, sem tirar os outros e sem deixar público
    fv.ARM["buckets"]["radar-videos"] = {"id": "radar-videos", "name": "radar-videos", "public": False,
                                         "allowed_mime_types": ["video/mp4", "video/quicktime", "video/webm", "application/json", "image/jpeg"]}
    # o leitor não usa a função (nem envia nem ouve: a biblioteca fica em Configurações); o visitante nem chega ao banco
    for acao in (dados_envio(), {"acao": "musica_ouvir", "musica": 1}):
        assert pedir(acao, uid=LEITOR) == (403, {"message": "Só o editor ou o administrador usa o corretor de vídeo."})
    assert pedir(dados_envio(), cab=ANON)[0] in (401, 403)
    assert pedir(dados_envio(sha="x"))[0] == 400 and fv.ARM["envios"] == []
    status, r = pedir(dados_envio(link_licenca="http://mixkit.co/license"))
    assert status == 400 and r["message"].startswith("informe o link da licença") and fv.ARM["envios"] == []
    # deu certo: um token de um caminho só (sem upsert), o bucket com o tipo novo
    status, r = pedir(dados_envio())
    m = r["id"]
    assert status == 200 and r["caminho"] == f"musicas/{m}/{SHA_A}.mp3" and r["cache_s"] == 60
    assert r["url"].startswith(f"{PONTE}/storage/v1/object/upload/sign/radar-videos/musicas/{m}/{SHA_A}.mp3?token=")
    assert fv.ARM["envios"] == [(f"musicas/{m}/{SHA_A}.mp3", None)]
    assert fv.ARM["buckets"]["radar-videos"]["public"] is False and fv.ARM["buckets"]["radar-videos"]["allowed_mime_types"] == [
        "video/mp4", "video/quicktime", "video/webm", "application/json", "image/jpeg", "audio/mpeg"]
    # nada chegou; chegou com outro tamanho; chegou com outro tipo: a música não entra
    assert pedir({"acao": "musica_concluida", "musica": m}) == (409, {"message": "O MP3 ainda não chegou ao armazenamento: envie a música de novo."})
    fv.guardar(f"musicas/{m}/{SHA_A}.mp3", 19_999, "audio/mpeg")
    assert pedir({"acao": "musica_concluida", "musica": m})[0] == 409
    fv.ARM["objetos"].clear()
    assert subir(r["url"], b"\xff\xfb" + b"x" * 19_998, "video/mp4") == 200
    assert pedir({"acao": "musica_concluida", "musica": m})[1]["message"].startswith("O MP3 chegou diferente do que a tela declarou")
    assert subir(r["url"], b"y" * 20_000, "audio/mpeg") == 400                  # o mesmo caminho não se sobrescreve
    fv.ARM["objetos"].clear()
    assert subir(r["url"], b"\xff\xfb" + b"x" * 19_998, "audio/mpeg") == 200
    assert db.execute("select situacao from radar_musicas where id = %s", (m,)).fetchone()[0] == "enviando"
    assert pedir({"acao": "musica_concluida", "musica": m}) == (200, {"id": m, "situacao": "pronta"})
    assert pedir({"acao": "musica_concluida", "musica": m}) == (200, {"id": m, "situacao": "pronta"})      # de novo: nada muda
    # ouvir: um link de 600 s só daquele arquivo
    status, o = pedir({"acao": "musica_ouvir", "musica": m}, uid=ADMIN)
    assert status == 200 and o["url"].split("?")[0] == f"{PONTE}/storage/v1/object/sign/radar-videos/musicas/{m}/{SHA_A}.mp3"
    assert fv.ARM["assinaturas"][-1] == (f"musicas/{m}/{SHA_A}.mp3", 600)
    assert pedir({"acao": "musica_ouvir", "musica": "1; drop"})[0] == 400
    assert pedir({"acao": "musica_ouvir", "musica": 999})[1]["message"].startswith("esta música não está mais na biblioteca")
    # o mesmo arquivo de novo: o banco recusa antes do token
    n = len(fv.ARM["envios"])
    status, r2 = pedir(dados_envio())
    assert status == 400 and r2["message"].startswith("esta música já está na biblioteca") and len(fv.ARM["envios"]) == n
    # os registros da função: nunca o token nem o link assinado
    texto = "\n".join(p.read_text() for p in fv.LOGS.values())
    assert "token=" not in texto and "envio." not in texto and "assinado." not in texto


def test_funcao_recusa_o_caminho_fora_do_esperado(fmus):
    db = fmus
    status, r = pedir(dados_envio())
    m = r["id"]
    db.execute("alter function radar_musica_para_ouvir(bigint) rename to radar_musica_para_ouvir_ok")
    try:
        db.execute("""create function radar_musica_para_ouvir(p_id bigint) returns text language sql security definer set search_path = public
                      as $$ select 'corrigido/' || gen_random_uuid() || '/' || repeat('a', 64) || '.mp4' $$""")
        db.execute("grant execute on function radar_musica_para_ouvir(bigint) to authenticated")
        assert pedir({"acao": "musica_ouvir", "musica": m}) == (502, {"message": "O banco devolveu um caminho fora do esperado."})
    finally:
        db.execute("drop function if exists radar_musica_para_ouvir(bigint)")
        db.execute("alter function radar_musica_para_ouvir_ok(bigint) rename to radar_musica_para_ouvir")


# ------------------------------------------------------------------------------------------------ a tela
from test_radar_telas import corretor_tela, entrar, ir_aba, navegador, pagina  # noqa: E402,F401 (fixtures)


@pytest.fixture(scope="module")
def mp3(tmp_path_factory):
    """Um MP3 de verdade de 12 s (um tom de 440 Hz, gerado aqui: sem música de ninguém)."""
    if shutil.which("ffmpeg") is None:
        pytest.skip("ffmpeg não instalado")
    pasta = tmp_path_factory.mktemp("mp3")
    saida = pasta / "running_out-of_time.mp3"
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", "sine=frequency=440:duration=12", "-c:a", "libmp3lame", "-b:a", "64k",
                        str(saida)], capture_output=True, timeout=60)
    if r.returncode != 0:
        pytest.skip("ffmpeg sem o libmp3lame")
    (pasta / "falso.mp3").write_bytes(b"RIFF" + b"\x00" * 20_000)
    return saida, pasta / "falso.mp3"


def _musicas(pg, email="admin@artecon.test"):
    entrar(pg, email)
    pg.wait_for_selector("nav.abas")
    ir_aba(pg, "Configurações")
    pg.wait_for_selector("#painel-musicas")


def test_tela_envia_ouve_edita_e_desativa(mus, corretor_tela, pagina, mp3):
    corretor_tela.zerar()
    bom, falso = mp3
    _musicas(pagina)
    painel = pagina.locator("#painel-musicas")
    assert "Nenhuma música na biblioteca ainda." in painel.inner_text()
    assert painel.locator("details.musica-nova[open]").count() == 1                 # a biblioteca vazia abre o envio
    f = painel.locator("form[data-form=musica]")
    # o arquivo que não é MP3 (pelos primeiros bytes) não sai da tela
    f.locator("[name=arquivo]").set_input_files(str(falso))
    f.locator("[name=fonte]").fill("Mixkit")
    f.locator("[name=fonte]").dispatch_event("change")
    f.locator("button:has-text('Enviar música')").click()
    pagina.wait_for_selector("#recado .erro >> text=Este arquivo não é um MP3")
    assert corretor_tela.ARM["envios"] == []
    # o MP3 de verdade: o nome sai do arquivo; a fonte Mixkit sugeriu a licença e o link
    f.locator("[name=nome]").fill("")
    f.locator("[name=arquivo]").set_input_files(str(bom))
    assert f.locator("[name=nome]").input_value() == "running out of time"
    assert f.locator("[name=licenca]").input_value() == "Mixkit Free License" and f.locator("[name=link_licenca]").input_value() == LINK
    f.locator("[name=nome]").fill("Running Out of Time")
    f.locator("button:has-text('Enviar música')").click()
    pagina.wait_for_selector("#recado >> text=A música “Running Out of Time” entrou na biblioteca.")
    m, sha, dur, situacao = mus.execute("select id, sha256, duracao_s, situacao from radar_musicas").fetchone()
    assert sha == hashlib.sha256(bom.read_bytes()).hexdigest() and 11.5 <= float(dur) <= 12.5 and situacao == "pronta"
    o = corretor_tela.ARM["objetos"][f"musicas/{m}/{sha}.mp3"]
    assert o["dados"] == bom.read_bytes() and o["tipo"] == "audio/mpeg"
    linha = painel.locator(f"tr[data-id='{m}']")
    assert "Running Out of Time" in linha.inner_text() and "0:12" in linha.inner_text() and "sem crédito" in linha.inner_text()
    # ouvir: o player com o link assinado de 10 minutos
    linha.locator("[data-acao=musica-ouvir]").click()
    pagina.wait_for_selector(f"#musica-som-{m} audio")
    assert f"/storage/v1/object/sign/radar-videos/musicas/{m}/{sha}.mp3?token=" in pagina.get_attribute(f"#musica-som-{m} audio", "src")
    # editar: a licença do Kevin MacLeod exige crédito
    linha.locator("[data-acao=musica-editar]").click()
    ed = painel.locator(f"form[data-form=musicaEditar][data-id='{m}']")
    ed.locator("[name=exige_credito]").check()
    ed.locator("button:has-text('Salvar')").click()
    pagina.wait_for_selector("#recado .erro >> text=A licença exige crédito")
    ed.locator("[name=credito]").fill("Música: “Running Out of Time” — Mixkit")
    ed.locator("[name=estilo]").select_option("impacto")
    ed.locator("button:has-text('Salvar')").click()
    pagina.wait_for_selector("#recado >> text=Música salva.")
    assert mus.execute("select estilo, exige_credito, credito from radar_musicas").fetchone() == ("impacto", True, "Música: “Running Out of Time” — Mixkit")
    assert "exige crédito" in painel.locator(f"tr[data-id='{m}']").inner_text()
    # desativar: some da lista (o contador mostra) e volta ao mostrar as desativadas
    painel.locator(f"tr[data-id='{m}'] [data-acao=musica-ativar]").click()
    pagina.wait_for_selector("#recado >> text=A música saiu da lista de escolha dos reels")
    assert painel.locator(f"tr[data-id='{m}']").count() == 0 and "1 desativada(s)" in painel.inner_text()
    painel.locator("[data-acao=musica-desativadas]").click()
    painel.locator(f"tr.musica-desativada[data-id='{m}'] [data-acao=musica-ativar]:has-text('Reativar')").click()
    pagina.wait_for_selector("#recado >> text=A música voltou à lista de escolha dos reels.")
    assert mus.execute("select ativa from radar_musicas").fetchone()[0] is True
    # o mesmo arquivo de novo: o banco recusa e nada vai ao armazenamento
    n = len(corretor_tela.ARM["envios"])
    painel.locator("details.musica-nova summary").click()
    f = painel.locator("form[data-form=musica]")
    f.locator("[name=arquivo]").set_input_files(str(bom))
    for campo, valor in (("fonte", "Mixkit"), ("licenca", "Mixkit Free License"), ("link_licenca", LINK)):
        f.locator(f"[name={campo}]").fill(valor)
    f.locator("button:has-text('Enviar música')").click()
    pagina.wait_for_selector("#recado .erro >> text=esta música já está na biblioteca")
    assert len(corretor_tela.ARM["envios"]) == n


def test_tela_sem_a_tabela_e_sem_a_funcao_nova(mus, corretor_tela, pagina, mp3):
    """Sem o SQL da v0.163.0, o painel diz o que rodar; com a função antiga (sem as ações novas), o recado diz para fazer o Deploy."""
    corretor_tela.zerar()
    pagina.route("**/rest/v1/radar_musicas*", lambda rota: rota.fulfill(status=404, content_type="application/json",
                                                                       body='{"code":"42P01","message":"relation \\"public.radar_musicas\\" does not exist"}'))
    _musicas(pagina)
    assert "rode no Supabase (SQL Editor) o sql/radar-musicas-v0.163.0.sql" in pagina.inner_text("#painel-musicas")
    pagina.unroute("**/rest/v1/radar_musicas*")
    pagina.route("**/functions/v1/radar-video", lambda rota: rota.fulfill(status=400, content_type="application/json",
                                                                        body='{"message":"Ação desconhecida."}'))
    pagina.reload()
    pagina.wait_for_selector("nav.abas")
    ir_aba(pagina, "Configurações")
    f = pagina.locator("form[data-form=musica]")
    f.locator("[name=arquivo]").set_input_files(str(mp3[0]))
    for campo, valor in (("nome", "Tom"), ("fonte", "Mixkit"), ("licenca", "Mixkit Free License"), ("link_licenca", LINK)):
        f.locator(f"[name={campo}]").fill(valor)
    f.locator("button:has-text('Enviar música')").click()
    pagina.wait_for_selector("#recado .erro >> text=A função radar-video instalada ainda não tem a biblioteca de músicas")
    assert mus.execute("select count(*) from radar_musicas").fetchone()[0] == 0
