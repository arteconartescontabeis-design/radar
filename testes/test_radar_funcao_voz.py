"""v0.147.0: a função radar-voz (a narração do Story e do reel animados) de verdade no Deno, com o banco real (PostgREST) e um Azure de
mentira. Sem o Deno instalado, o arquivo é pulado.

Confere: só o editor ou o administrador pedem a voz (o leitor, o visitante e a chave interna não); o diagnóstico é só do administrador;
cada texto vira um pedido ao Azure com a voz fixa (feminina ou masculina: nenhuma outra passa), o SSML com o texto escapado e sem as
marcas do roteiro ([VERIFICAR], **, {PESSOA1}); os áudios voltam na ordem, em base64, e o texto vazio volta vazio (sem pedido); os
limites (14 trechos, 400 caracteres por trecho, 3.000 no total); o 429 do Azure espera e tenta de novo uma vez; a chave recusada e a
falta dos segredos dão a mensagem em português; a chave do Azure nunca volta para a tela nem vai para o registro (log).
"""
from __future__ import annotations

import base64
import json
import os
import shutil
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest
import requests

from conftest import ADMIN, API, EDITOR, LEITOR, RAIZ, SECRETA, gateway, jwt

PORTA_PONTE, PORTA_FUNCAO, PORTA_SEM_CHAVE = 3974, 3973, 3972
PONTE = f"http://127.0.0.1:{PORTA_PONTE}"
CHAVE_AZURE = "chave-azure-de-mentira-0123456789"
MP3 = b"ID3" + bytes(range(256)) * 2                      # um "áudio" de mentira (o conteúdo não importa para a função)
ESTADO: dict = {}


class PonteVoz(BaseHTTPRequestHandler):
    """/rest/v1 → PostgREST (pelo gateway do Supabase); /azure → o Azure de mentira."""
    def log_message(self, *a):
        pass

    def _responder(self, status, corpo, tipo="application/json"):
        dados = corpo if isinstance(corpo, bytes) else json.dumps(corpo).encode()
        try:
            self.send_response(status)
            self.send_header("Content-Type", tipo)
            self.send_header("Content-Length", str(len(dados)))
            self.end_headers()
            self.wfile.write(dados)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_POST(self):
        corpo = self.rfile.read(int(self.headers.get("Content-Length") or 0)) or None
        if self.path.startswith("/rest/v1"):
            auth = gateway(self.headers)
            if auth is None:
                return self._responder(401, {"message": "Invalid Compact JWS"})
            cab = {"Content-Type": "application/json"} | ({"Authorization": auth} if auth else {})
            r = requests.post(API + self.path.removeprefix("/rest/v1"), headers=cab, data=corpo, timeout=30)
            return self._responder(r.status_code, r.content)
        if self.path == "/azure/cognitiveservices/v1":
            ESTADO["azure"].append({"cab": {k.lower(): v for k, v in self.headers.items()}, "ssml": corpo.decode()})
            if ESTADO["recusar"]:
                return self._responder(401, b"", "text/plain")
            if ESTADO["limite"] > 0:
                ESTADO["limite"] -= 1
                return self._responder(429, b"", "text/plain")
            if self.headers.get("Ocp-Apim-Subscription-Key") != CHAVE_AZURE:
                return self._responder(401, b"", "text/plain")
            return self._responder(200, MP3 + str(len(ESTADO["azure"])).encode(), "audio/mpeg")
        self._responder(404, {"message": "não existe"})


def _subir(porta, extra, registro):
    ambiente = dict(os.environ, SUPABASE_URL=PONTE, SUPABASE_ANON_KEY=jwt("anon"), RADAR_PORTA_LOCAL=str(porta), NO_COLOR="1",
                    SUPABASE_SERVICE_ROLE_KEY=SECRETA, SUPABASE_SECRET_KEYS=json.dumps({"default": SECRETA}))
    for nome in ("AZURE_FALA_CHAVE", "AZURE_FALA_REGIAO", "AZURE_FALA_URL"):
        ambiente.pop(nome, None)
    ambiente.update(extra)
    proc = subprocess.Popen(["deno", "run", "--allow-net", "--allow-env", "--no-prompt", str(RAIZ / "supabase" / "functions" / "radar-voz" / "index.ts")],
                            env=ambiente, stdout=registro, stderr=subprocess.STDOUT)
    for _ in range(150):
        try:
            requests.options(f"http://127.0.0.1:{porta}/", timeout=1)
            break
        except requests.RequestException:
            time.sleep(0.2)
    return proc


@pytest.fixture(scope="module")
def funcao(api_postgrest, tmp_path_factory):
    if shutil.which("deno") is None:
        pytest.skip("deno não instalado")
    pasta = tmp_path_factory.mktemp("registros-voz")
    ponte = ThreadingHTTPServer(("127.0.0.1", PORTA_PONTE), PonteVoz)
    threading.Thread(target=ponte.serve_forever, daemon=True).start()
    processos, arquivos = [], []
    try:
        for porta, extra in ((PORTA_FUNCAO, {"AZURE_FALA_CHAVE": CHAVE_AZURE, "AZURE_FALA_URL": PONTE + "/azure/cognitiveservices/v1"}),
                             (PORTA_SEM_CHAVE, {})):
            arquivos.append(open(pasta / f"{porta}.log", "wb"))
            processos.append(_subir(porta, extra, arquivos[-1]))
        yield pasta
    finally:
        for p in processos:
            p.terminate()
        for p in processos:
            p.wait(timeout=10)
        for a in arquivos:
            a.close()
        ponte.shutdown()
        ponte.server_close()


@pytest.fixture()
def azure(funcao):
    ESTADO.update(azure=[], recusar=False, limite=0)
    yield ESTADO


def pedir(corpo, quem=EDITOR, porta=PORTA_FUNCAO, cab=None):
    h = {"apikey": jwt("anon"), "Content-Type": "application/json"}
    if quem:
        h["Authorization"] = "Bearer " + jwt("authenticated", quem)
    h.update(cab or {})
    r = requests.post(f"http://127.0.0.1:{porta}/", headers=h, data=json.dumps(corpo), timeout=60)
    return r.status_code, r.json()


def test_falar_devolve_um_audio_por_texto_com_a_voz_fixa_e_o_texto_limpo(azure, funcao):
    st, r = pedir({"acao": "falar", "voz": "masculina", "textos": ["Até 15/10: prazo do <Simples> & do MEI.", "", "Fale com {PESSOA1} **hoje** [VERIFICAR]"]})
    assert st == 200, r
    assert r["voz"] == "masculina" and r["formato"] == "audio/mpeg" and r["versao"] == "0.147.0"
    assert len(r["audios"]) == 3 and r["audios"][1] == ""
    assert base64.b64decode(r["audios"][0]) == MP3 + b"1" and base64.b64decode(r["audios"][2]) == MP3 + b"2"
    assert len(azure["azure"]) == 2                                                        # o texto vazio não vai ao Azure
    a, b = azure["azure"]
    assert a["cab"]["x-microsoft-outputformat"] == "audio-24khz-96kbitrate-mono-mp3" and a["cab"]["content-type"] == "application/ssml+xml"
    assert 'name="pt-BR-AntonioNeural"' in a["ssml"] and "Até 15/10: prazo do &lt;Simples&gt; &amp; do MEI." in a["ssml"]
    assert ">Fale com hoje</prosody>" in b["ssml"]
    # a voz feminina é a padrão; outra voz qualquer não passa
    assert pedir({"acao": "falar", "textos": ["Olá."]})[0] == 200 and "pt-BR-FranciscaNeural" in azure["azure"][-1]["ssml"]
    st, r = pedir({"acao": "falar", "voz": "pt-BR-ThalitaNeural", "textos": ["Olá."]})
    assert st == 400 and r["message"] == "Escolha a voz: feminina ou masculina."
    # a chave do Azure nunca volta nem vai ao registro
    assert CHAVE_AZURE not in json.dumps(r) and CHAVE_AZURE not in (funcao / f"{PORTA_FUNCAO}.log").read_text()


def test_quem_pode_pedir_a_voz(azure):
    assert pedir({"acao": "falar", "textos": ["Olá."]}, quem=ADMIN)[0] == 200
    st, r = pedir({"acao": "falar", "textos": ["Olá."]}, quem=LEITOR)
    assert st == 403 and r["message"] == "Só o editor ou o administrador usa a narração."
    st, r = pedir({"acao": "falar", "textos": ["Olá."]}, quem=None)
    assert st == 401
    st, r = pedir({"acao": "falar", "textos": ["Olá."]}, quem=None, cab={"apikey": SECRETA, "Authorization": "Bearer " + jwt("service_role")})
    assert st == 403 and "sessão de quem está logado" in r["message"]
    st, r = pedir({"acao": "diagnostico"}, quem=EDITOR)
    assert st == 403 and r["message"] == "Só o administrador vê o diagnóstico da voz."
    st, r = pedir({"acao": "diagnostico"}, quem=ADMIN)
    assert st == 200 and r["ok"] is True
    assert pedir({"acao": "outra"})[0] == 400
    assert len(azure["azure"]) == 2                                                        # o falar do admin e o teste do diagnóstico


def test_limites_da_narracao(azure):
    st, r = pedir({"acao": "falar", "textos": ["a"] * 15})
    assert st == 400 and "no máximo 14 trechos" in r["message"]
    st, r = pedir({"acao": "falar", "textos": ["x" * 401]})
    assert st == 400 and "até 400 caracteres" in r["message"]
    st, r = pedir({"acao": "falar", "textos": ["x" * 400] * 8})
    assert st == 400 and "3.000 caracteres no total" in r["message"]
    st, r = pedir({"acao": "falar", "textos": ["  ", "[VERIFICAR]"]})
    assert st == 400 and r["message"] == "Os textos da narração estão vazios."
    assert azure["azure"] == []


def test_azure_no_limite_recusando_ou_sem_os_segredos(azure, funcao):
    azure["limite"] = 1                                                                    # o 1º pedido leva 429: espera e tenta de novo
    st, r = pedir({"acao": "falar", "textos": ["Olá."]})
    assert st == 200 and len(azure["azure"]) == 2
    azure["limite"] = 5
    st, r = pedir({"acao": "falar", "textos": ["Olá."]})
    assert st == 429 and "limite de pedidos" in r["message"]
    azure.update(limite=0, recusar=True)
    st, r = pedir({"acao": "falar", "textos": ["Olá."]})
    assert st == 503 and "O Azure recusou a chave da voz" in r["message"]
    st, r = pedir({"acao": "falar", "textos": ["Olá."]}, porta=PORTA_SEM_CHAVE)
    assert st == 503 and "AZURE_FALA_CHAVE" in r["message"]
    st, r = pedir({"acao": "diagnostico"}, quem=ADMIN, porta=PORTA_SEM_CHAVE)
    assert st == 200 and r["ok"] is False and "AZURE_FALA_CHAVE e AZURE_FALA_REGIAO" in r["problemas"][0]
    registro = (funcao / f"{PORTA_FUNCAO}.log").read_text()
    assert "Olá" not in registro and CHAVE_AZURE not in registro
