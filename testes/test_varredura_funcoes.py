"""Varredura das funções Edge e do banco (v0.151.0): o que cada correção garante, no banco de teste com o setup real e, na
portal-provisionar, com a função rodando de verdade no Deno contra um Supabase (Auth + núcleo do portal) de mentira.

  * nenhuma função radar_* é executável pelo visitante (anon) — nem por PUBLIC, que ele herda — e o helper
    radar_pauta_pessoas_conferir não é executável por papel nenhuma da API;
  * o robô do site (service_role) só grava as colunas do andamento de radar_site_envios e só nas transições dele;
  * radar_divulgacoes não aceita o mesmo link duas vezes para o mesmo conteúdo;
  * a migração sql/radar-varredura-v0.151.0.sql roda (duas vezes) sobre o banco instalado e a evidência sai como esperado;
  * a portal-provisionar recusa tudo sem ORG_PERMITIDA, não toma conta que não foi criada por ela e não devolve mensagem crua.

Dados de mentira: e-mails exemplo.test, ids inventados; nada real.
"""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse

import psycopg
import pytest
import requests

from conftest import ADMIN, RAIZ, como, psql
from test_radar_banco import aprovar, cenario_publicavel

# as funções que o visitante (anon) pode executar: nenhuma (o Radar não tem página pública desde a v0.5.0)
ANON_PODE: set[str] = set()


# ------------------------------------------------------------------ privilégios das funções
def test_nenhuma_funcao_do_radar_e_executavel_pelo_anon(limpo):
    linhas = limpo.execute("""select p.oid::regprocedure::text, has_function_privilege('public', p.oid, 'execute')
                                from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                               where n.nspname = 'public' and p.proname like 'radar\\_%%'
                                 and has_function_privilege('anon', p.oid, 'execute')""").fetchall()
    assert {nome.split("(")[0] for nome, _ in linhas} <= ANON_PODE, linhas
    # as da v0.120.0 continuam com a equipe logada (as funções conferem o papel por dentro)
    for assinatura in ("public.radar_pauta_aprovar(bigint, timestamptz, text[], text, bigint[], text, text[], text, jsonb)",
                       "public.radar_pauta_marcar_pronta(bigint, timestamptz, jsonb)"):
        assert limpo.execute("select has_function_privilege('anon', %s, 'execute'), has_function_privilege('authenticated', %s, 'execute')",
                             (assinatura, assinatura)).fetchone() == (False, True)
    # o helper do consentimento só é chamado por dentro das funções de publicação (security definer)
    helper = "public.radar_pauta_pessoas_conferir(public.radar_pauta_pecas)"
    assert limpo.execute("select has_function_privilege('anon', %s, 'execute'), has_function_privilege('authenticated', %s, 'execute'), "
                         "has_function_privilege('service_role', %s, 'execute')", (helper, helper, helper)).fetchone() == (False, False, False)


# ------------------------------------------------------------------ o robô do site em radar_site_envios
def _envio_autorizado(db):
    a, c1 = cenario_publicavel(db)
    aprovar(c1)
    lido = db.execute("select atualizado_em from radar_conteudos where id = %s", (c1,)).fetchone()[0]
    with como("authenticated", ADMIN) as c:
        return c1, c.execute("select radar_autorizar_site(%s, 'Tributário', %s)", (c1, lido)).fetchone()[0]


def test_robo_do_site_so_grava_o_andamento_e_so_nas_transicoes_dele(limpo):
    c1, envio = _envio_autorizado(limpo)
    with como("service_role") as c:
        # colunas fora do andamento: sem permissão (a chave vazada não reescreve a autorização)
        for coluna, valor in (("categoria", "'Outra'"), ("conteudo_lido_em", "now()"), ("autorizado_por", "null"), ("agendado_para", "now()")):
            with pytest.raises(psycopg.errors.InsufficientPrivilege):
                c.execute(f"update radar_site_envios set {coluna} = {valor} where id = %s", (envio,))
        # autorizado → publicado direto: recusado (o robô passa por "enviando"); o link só ao concluir
        with pytest.raises(psycopg.errors.InsufficientPrivilege, match="RADAR430"):
            c.execute("update radar_site_envios set situacao = 'publicado', url = 'https://artecon.cnt.br/news/view/x' where id = %s", (envio,))
        with pytest.raises(psycopg.errors.InsufficientPrivilege, match="RADAR430"):
            c.execute("update radar_site_envios set url = 'https://artecon.cnt.br/news/view/x' where id = %s", (envio,))
        # o caminho do robô (Publicador.marcar): autorizado → enviando (com a hora), a nota, enviando → publicado com o link
        assert c.execute("update radar_site_envios set situacao = 'enviando', enviado_em = now(), atualizado_em = now() "
                         "where id = %s and situacao = 'autorizado' returning id", (envio,)).fetchone()
        with pytest.raises(psycopg.errors.InsufficientPrivilege, match="RADAR430"):     # a hora do envio não muda depois
            c.execute("update radar_site_envios set enviado_em = now() - interval '1 day' where id = %s", (envio,))
        c.execute("update radar_site_envios set erro = 'a conferir', atualizado_em = now() where id = %s and situacao = 'enviando'", (envio,))
        c.execute("update radar_site_envios set situacao = 'publicado', url = 'https://artecon.cnt.br/news/view/x', erro = null "
                  "where id = %s and situacao = 'enviando'", (envio,))
        # publicada: o robô não reabre nem troca o link
        for sql in ("update radar_site_envios set situacao = 'enviando' where id = %s",
                    "update radar_site_envios set situacao = 'erro' where id = %s",
                    "update radar_site_envios set url = 'https://golpe.example/pix' where id = %s"):
            with pytest.raises(psycopg.errors.InsufficientPrivilege, match="RADAR430"):
                c.execute(sql, (envio,))
    assert limpo.execute("select situacao, url from radar_site_envios where id = %s", (envio,)).fetchone() == \
        ("publicado", "https://artecon.cnt.br/news/view/x")
    # as funções do banco (como o dono) e o próprio banco seguem livres
    limpo.execute("update radar_site_envios set situacao = 'cancelado' where id = %s", (envio,))


def test_robo_do_site_cancela_ou_recusa_a_autorizada_e_nao_mexe_na_cancelada(limpo):
    c1, envio = _envio_autorizado(limpo)
    with como("service_role") as c:
        c.execute("update radar_site_envios set situacao = 'erro', erro = 'Não publicado: x.' where id = %s and situacao = 'autorizado'", (envio,))
    limpo.execute("update radar_site_envios set situacao = 'cancelado' where id = %s", (envio,))
    with como("service_role") as c, pytest.raises(psycopg.errors.InsufficientPrivilege, match="RADAR430"):
        c.execute("update radar_site_envios set situacao = 'enviando' where id = %s", (envio,))


# ------------------------------------------------------------------ radar_divulgacoes: o mesmo link uma vez só por conteúdo
def test_o_mesmo_link_nao_e_registrado_duas_vezes_para_o_mesmo_conteudo(limpo):
    a, c1 = cenario_publicavel(limpo)
    aprovar(c1)
    url = "https://artecon.cnt.br/news/view/mesma"
    with como("service_role") as c:
        c.execute("insert into radar_divulgacoes (conteudo_id, url, publicado_em) values (%s, %s, current_date)", (c1, url))
        with pytest.raises(psycopg.errors.UniqueViolation):
            c.execute("insert into radar_divulgacoes (conteudo_id, url, publicado_em) values (%s, %s, current_date)", (c1, url))
    assert limpo.execute("select count(*) from radar_divulgacoes where conteudo_id = %s", (c1,)).fetchone()[0] == 1


# ------------------------------------------------------------------ a migração
def test_migracao_roda_duas_vezes_sobre_o_banco_instalado(limpo):
    migracao = RAIZ / "sql" / "radar-varredura-v0.151.0.sql"
    for _ in range(2):
        r = psql(migracao)
        assert r.returncode == 0, r.stderr
        assert [linha for linha in r.stdout.splitlines() if "|" in linha] == [
            "funcoes radar_* executaveis pelo anon|0", "gatilho do robô do site|true", "indice unico das publicacoes no site|true"]


# ------------------------------------------------------------------ portal-provisionar (Deno, com um Supabase de mentira)
PORTA_PORTAL, PORTA_PORTAL_SEM_ORG, PORTA_FALSO = 3931, 3932, 3933
FALSO = f"http://127.0.0.1:{PORTA_FALSO}"
ORG = "org-artecon-teste"
EXECUTOR = {"id": "11111111-1111-1111-1111-111111111111", "email": "dono@exemplo.test"}
DO_RADAR = "22222222-2222-2222-2222-222222222222"         # criada no próprio Radar (sem a marca do portal)
DO_PORTAL = "33333333-3333-3333-3333-333333333333"        # criada pelo portal (marca no app_metadata)
ANTIGA_PORTAL = "44444444-4444-4444-4444-444444444444"   # criada pelo portal antes da v0.151.0 (marca só no user_metadata)
PORTAL = {"usuarios": [], "pedidos": [], "falhar_lista": False}


def _usuarios_iniciais():
    return [
        {"id": DO_RADAR, "email": "admin.radar@exemplo.test", "app_metadata": {}, "user_metadata": {"nome": "Admin"},
         "banned_until": None},
        {"id": DO_PORTAL, "email": "nova@exemplo.test", "app_metadata": {"criado_pelo_portal": True},
         "user_metadata": {"criado_pelo_portal": "dono@exemplo.test"}, "banned_until": "2999-01-01T00:00:00Z"},
        {"id": ANTIGA_PORTAL, "email": "antiga@exemplo.test", "app_metadata": {},
         "user_metadata": {"criado_pelo_portal": "dono@exemplo.test"}, "banned_until": None},
    ]


class SupabaseFalso(BaseHTTPRequestHandler):
    def _responder(self, status, corpo):
        dados = json.dumps(corpo).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(dados)))
        self.end_headers()
        self.wfile.write(dados)

    def _tratar(self):
        partes = urlparse(self.path)
        corpo = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        dados = json.loads(corpo) if corpo else None
        PORTAL["pedidos"].append((self.command, partes.path, dados))
        if partes.path == "/auth/v1/user":                                  # a sessão do portal (projeto do DP)
            return self._responder(200, EXECUTOR)
        if partes.path == "/rest/v1/rpc/is_admin":                          # o núcleo: é administrador da organização
            return self._responder(200, dados == {"p_org": ORG})
        if partes.path == "/auth/v1/admin/users" and self.command == "GET":
            if PORTAL["falhar_lista"]:
                return self._responder(400, {"msg": "falha interna com dono@exemplo.test e detalhe sigiloso"})
            return self._responder(200, {"users": PORTAL["usuarios"], "aud": "authenticated"})
        if partes.path == "/auth/v1/admin/users" and self.command == "POST":
            novo = {"id": "55555555-5555-5555-5555-555555555555", "email": dados["email"], "app_metadata": dados.get("app_metadata") or {},
                    "user_metadata": dados.get("user_metadata") or {}, "banned_until": None}
            PORTAL["usuarios"].append(novo)
            return self._responder(200, novo)
        if partes.path.startswith("/auth/v1/admin/users/") and self.command == "PUT":
            uid = partes.path.rsplit("/", 1)[1]
            u = next(x for x in PORTAL["usuarios"] if x["id"] == uid)
            return self._responder(200, u)
        if partes.path == "/rest/v1/radar_perfis":                          # nenhum perfil ainda: a função insere
            return self._responder(200 if self.command == "GET" else 201, [] if self.command == "GET" else None)
        return self._responder(404, {"message": "não existe"})

    do_GET = do_POST = do_PUT = do_PATCH = do_DELETE = _tratar

    def log_message(self, *a):
        pass


EMBRULHO = """
const porta = Number(Deno.env.get("PORTA_TESTE"));
const original = Deno.serve.bind(Deno);
// a função chama Deno.serve(handler) sem porta (no Supabase quem escolhe é a plataforma): aqui, a porta do teste
// deno-lint-ignore no-explicit-any
(Deno as any).serve = (a: any, b?: any) => typeof a === "function" ? original({ port: porta, hostname: "127.0.0.1" }, a)
  : original({ ...a, port: porta, hostname: "127.0.0.1" }, b);
await import(Deno.env.get("MODULO_TESTE")!);
"""


@pytest.fixture(scope="module")
def portal(tmp_path_factory):
    if shutil.which("deno") is None:
        pytest.skip("deno não instalado")
    pasta = tmp_path_factory.mktemp("portal-provisionar")
    (pasta / "embrulho.ts").write_text(EMBRULHO, encoding="utf-8")
    falso = ThreadingHTTPServer(("127.0.0.1", PORTA_FALSO), SupabaseFalso)
    threading.Thread(target=falso.serve_forever, daemon=True).start()
    modulo = (RAIZ / "supabase" / "functions" / "portal-provisionar" / "index.ts").as_uri()
    processos, logs = [], {}
    try:
        for porta, org in ((PORTA_PORTAL, ORG), (PORTA_PORTAL_SEM_ORG, "")):
            ambiente = dict(os.environ, PORTA_TESTE=str(porta), MODULO_TESTE=modulo, DP_URL=FALSO, DP_PUBLISHABLE_KEY="sb_publishable_teste",
                            SUPABASE_URL=FALSO, SUPABASE_SERVICE_ROLE_KEY="chave-de-servico-de-mentira", ORG_PERMITIDA=org, NO_COLOR="1")
            logs[porta] = pasta / f"{porta}.log"
            with open(logs[porta], "wb") as saida:
                processos.append(subprocess.Popen(["deno", "run", "--allow-net", "--allow-env", "--allow-read", "--no-prompt",
                                                   str(pasta / "embrulho.ts")], env=ambiente, stdout=saida, stderr=subprocess.STDOUT))
            for _ in range(300):
                try:
                    requests.options(f"http://127.0.0.1:{porta}/", timeout=1)
                    break
                except requests.RequestException:
                    time.sleep(0.2)
        yield logs
    finally:
        for p in processos:
            p.terminate()
        falso.shutdown()
        falso.server_close()


def pedir_portal(corpo, porta=PORTA_PORTAL):
    PORTAL["pedidos"].clear()
    r = requests.post(f"http://127.0.0.1:{porta}/", json=corpo, headers={"Authorization": "Bearer sessao-do-portal"}, timeout=60)
    return r.status_code, r.json()


@pytest.fixture()
def contas(portal):
    PORTAL.update(usuarios=_usuarios_iniciais(), pedidos=[], falhar_lista=False)
    yield portal


def _mudou_auth():
    return [(m, p, d) for m, p, d in PORTAL["pedidos"] if p.startswith("/auth/v1/admin/users/") or (m == "POST" and p == "/auth/v1/admin/users")]


def test_portal_sem_org_permitida_recusa_tudo(contas):
    status, r = pedir_portal({"acao": "lista", "org": "qualquer"}, porta=PORTA_PORTAL_SEM_ORG)
    assert status == 503 and "ORG_PERMITIDA" in r["erro"]
    assert PORTAL["pedidos"] == []                                        # nem a sessão do portal foi consultada
    status, r = pedir_portal({"acao": "lista", "org": "outra-org"})
    assert status == 403 and PORTAL["pedidos"] == []


def test_portal_nao_troca_senha_nem_desbloqueia_conta_que_nao_criou(contas):
    status, r = pedir_portal({"acao": "criar", "org": ORG, "email": "admin.radar@exemplo.test", "perfil": "admin", "senha": "trocada123"})
    assert status == 409 and "não foi criada pelo portal" in r["erro"]
    assert _mudou_auth() == [] and not [p for m, p, _ in PORTAL["pedidos"] if p == "/rest/v1/radar_perfis"]
    # a criada pelo portal (marca no app_metadata) é reativada, com a senha nova
    status, r = pedir_portal({"acao": "criar", "org": ORG, "email": "nova@exemplo.test", "perfil": "editor", "senha": "trocada123"})
    assert status == 200 and r["criado"] is False, r
    (metodo, caminho, dados), = _mudou_auth()
    assert (metodo, caminho) == ("PUT", f"/auth/v1/admin/users/{DO_PORTAL}") and dados["ban_duration"] == "none" and dados["password"] == "trocada123"
    # a criada pelo portal antes desta versão (marca só no user_metadata) também
    status, r = pedir_portal({"acao": "criar", "org": ORG, "email": "antiga@exemplo.test", "perfil": "leitura"})
    assert status == 200 and [p for _, p, _ in _mudou_auth()] == [f"/auth/v1/admin/users/{ANTIGA_PORTAL}"]


def test_portal_marca_a_conta_que_cria(contas):
    status, r = pedir_portal({"acao": "criar", "org": ORG, "email": "pessoa.nova@exemplo.test", "perfil": "editor", "senha": "provisoria1"})
    assert status == 200 and r["criado"] is True, r
    (metodo, caminho, dados), = _mudou_auth()
    assert (metodo, caminho) == ("POST", "/auth/v1/admin/users") and dados["app_metadata"] == {"criado_pelo_portal": True}


def test_portal_erro_inesperado_nao_devolve_a_mensagem_crua(contas):
    PORTAL["falhar_lista"] = True
    status, r = pedir_portal({"acao": "lista", "org": ORG})
    assert status == 500 and r == {"ok": False, "erro": "erro inesperado ao gerir a conta no Radar; tente de novo"}
    time.sleep(0.3)
    registro = contas[PORTA_PORTAL].read_text(encoding="utf-8", errors="replace")
    assert "sigiloso" not in registro and "erro inesperado" in registro
