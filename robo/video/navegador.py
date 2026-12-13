"""Radar Artecon — corretor de vídeo (v0.164.0): o navegador SEM REDE que desenha o reel no molde.

O desenho dos 7 modelos é o MESMO código da prévia do Radar (radar-molde-reel.js, na raiz do repositório): o robô abre esse arquivo num
Chrome sem janela e pede cada quadro. Assim, o que a tela mostra é o que o robô grava.

Como o navegador roda (passo "Montar" do workflow, que NÃO tem segredo nenhum no ambiente):
  * o Chrome do runner (google-chrome, ou o de RADAR_VIDEO_CHROME), sem janela, com um perfil novo numa pasta temporária, sem
    extensões, sem sincronização, sem atualização de componentes e sem som;
  * SEM REDE: o proxy aponta para uma porta fechada e todo nome resolve para "não encontrado"; além disso, TODO pedido da página passa
    pela interceptação (Fetch) e só é atendido o que está na lista do robô (a página, o radar-molde-reel.js, as fontes, os logotipos e
    os quadros da gravação, todos arquivos locais); qualquer outro endereço é recusado;
  * o controle é pelo tubo do DevTools (--remote-debugging-pipe, descritores 3 e 4): nenhuma porta aberta na máquina;
  * o ambiente do processo é o mínimo (PATH, LANG, HOME temporária): nada do robô passa para o navegador;
  * a caixa de areia (sandbox) do Chrome fica ligada; só como root (os testes) ela sai, e se o Chrome não abrir com ela (o kernel
    sem os namespaces), abre sem ela — a página só tem o código daqui e os textos do molde, desenhados no canvas.
Só a biblioteca padrão do Python (nada a instalar). Uma falha vira ErroVideo("navegador_falhou") com a etapa; nada do navegador vai
para o log.
"""
from __future__ import annotations

import base64
import fcntl
import json
import os
import select
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from segredo import ErroVideo

ORIGEM = "https://molde.radar.invalid"          # .invalid: nunca resolve (RFC 2606); só existe na interceptação
CANDIDATOS = ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser")
TEMPO_ABRIR = 60                                # s
TEMPO_CHAMADA = 120                             # s por chamada (um quadro leva décimos)
MIME = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg",
        ".ttf": "font/ttf", ".json": "application/json"}


_TROCA = ("import os,sys\nr,w=int(sys.argv[1]),int(sys.argv[2])\nos.dup2(r,3)\nos.dup2(w,4)\nos.close(r)\nos.close(w)\n"
          "os.execv(sys.argv[3],sys.argv[3:])")


def _alto(fd: int) -> int:
    """O mesmo tubo num descritor >= 10 (o de antes é fechado)."""
    alto = fcntl.fcntl(fd, fcntl.F_DUPFD, 10)
    os.close(fd)
    return alto


def executavel() -> str | None:
    """O Chrome: RADAR_VIDEO_CHROME (caminho absoluto) ou o primeiro dos candidatos no PATH."""
    fixo = os.environ.get("RADAR_VIDEO_CHROME", "")
    if fixo:
        return fixo if os.path.isabs(fixo) and os.access(fixo, os.X_OK) else None
    for nome in CANDIDATOS:
        achado = shutil.which(nome)
        if achado:
            return achado
    return None


class Navegador:
    """Um Chrome sem janela, sem rede, com uma página só. arquivos: {caminho do endereço ("/pagina.html") → arquivo local};
    quadros(caminho) → arquivo local ou None, para os endereços que começam com "/q/" (os quadros da gravação)."""

    def __init__(self, arquivos: dict[str, Path], quadros=None, largura: int = 1080, altura: int = 1920):
        self.arquivos, self.quadros = dict(arquivos), quadros
        self.largura, self.altura = largura, altura
        self._id, self._buf, self.proc, self.sessao = 0, b"", None, None
        self.pasta = None
        self.sandbox = True

    # ------------------------------------------------------------------ abrir e fechar
    def __enter__(self):
        exe = executavel()
        if not exe:
            raise ErroVideo("navegador_ausente", "molde")
        tentativas = [False] if os.geteuid() == 0 else [True, False]
        for com_sandbox in tentativas:
            try:
                self._abrir(exe, com_sandbox)
                self.sandbox = com_sandbox
                return self
            except ErroVideo:
                self.fechar()
        raise ErroVideo("navegador_falhou", "molde")

    def __exit__(self, *_):
        self.fechar()

    def _abrir(self, exe: str, com_sandbox: bool) -> None:
        self.pasta = tempfile.mkdtemp(prefix="radar-molde-")
        args = [exe, "--headless=new", "--remote-debugging-pipe", f"--user-data-dir={self.pasta}", "--no-first-run",
                "--no-default-browser-check", "--disable-extensions", "--disable-sync", "--disable-background-networking",
                "--disable-component-update", "--disable-default-apps", "--disable-domain-reliability", "--disable-breakpad",
                "--metrics-recording-only", "--mute-audio", "--hide-scrollbars", "--disable-gpu", "--disable-dev-shm-usage",
                "--proxy-server=http://127.0.0.1:9", "--proxy-bypass-list=<-loopback>", "--host-resolver-rules=MAP * ~NOTFOUND",
                "--force-device-scale-factor=1", f"--window-size={self.largura},{self.altura}", "--force-color-profile=srgb",
                *([] if com_sandbox else ["--no-sandbox"]), "about:blank"]
        cmd_r, cmd_w = os.pipe()                     # robô → navegador (o 3 do navegador)
        evt_r, evt_w = os.pipe()                     # navegador → robô (o 4 do navegador)
        # as pontas do navegador para descritores altos: se o tubo pegasse o 3 ou o 4, os dup2 da troca se atropelariam
        cmd_r, evt_w = _alto(cmd_r), _alto(evt_w)

        amb = {"PATH": os.environ.get("PATH", "/usr/bin:/bin"), "LANG": "C.UTF-8", "HOME": self.pasta}
        try:
            # o tubo vira os descritores 3 e 4 do navegador por um Python mínimo (sem preexec_fn e sem o sh: o dash não aceita
            # descritor acima de 9), que fecha as pontas altas e vira o navegador (execv)
            self.proc = subprocess.Popen([sys.executable, "-I", "-S", "-c", _TROCA, str(cmd_r), str(evt_w), *args],
                                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, env=amb,
                                         pass_fds=(cmd_r, evt_w), close_fds=True)
        except OSError:
            raise ErroVideo("navegador_ausente", "molde") from None
        finally:
            os.close(cmd_r)
            os.close(evt_w)
        self._w, self._r = cmd_w, evt_r
        alvos = self.chamar("Target.getTargets", tempo=TEMPO_ABRIR)
        pagina = next((t["targetId"] for t in alvos.get("targetInfos", []) if t.get("type") == "page"), None)
        if not pagina:
            pagina = self.chamar("Target.createTarget", {"url": "about:blank"})["targetId"]
        self.sessao = self.chamar("Target.attachToTarget", {"targetId": pagina, "flatten": True})["sessionId"]
        self.chamar("Fetch.enable", {"patterns": [{"urlPattern": "*"}]}, sessao=True)
        self.chamar("Page.enable", sessao=True)
        self.chamar("Emulation.setDeviceMetricsOverride", {"width": self.largura, "height": self.altura, "deviceScaleFactor": 1,
                                                           "mobile": False}, sessao=True)

    def fechar(self) -> None:
        if self.proc is not None:
            try:
                self._enviar({"id": self._prox(), "method": "Browser.close"})
            except Exception:                        # noqa: BLE001 — já fechado
                pass
            try:
                self.proc.wait(timeout=10)
            except subprocess.TimeoutExpired:
                self.proc.kill()
                self.proc.wait(timeout=10)
            self.proc = None
            for fd in (getattr(self, "_w", None), getattr(self, "_r", None)):
                if fd is not None:
                    try:
                        os.close(fd)
                    except OSError:
                        pass
            self._w = self._r = None
        if self.pasta:
            shutil.rmtree(self.pasta, ignore_errors=True)
            self.pasta = None
        self._buf = b""

    # ------------------------------------------------------------------ o tubo do DevTools
    def _prox(self) -> int:
        self._id += 1
        return self._id

    def _enviar(self, msg: dict) -> None:
        dados = json.dumps(msg).encode("utf-8") + b"\0"
        while dados:
            n = os.write(self._w, dados)
            dados = dados[n:]

    def _ler(self, limite: float) -> dict:
        while b"\0" not in self._buf:
            resta = limite - time.monotonic()
            if resta <= 0 or self.proc.poll() is not None:
                raise ErroVideo("navegador_falhou", "molde")
            prontos, _, _ = select.select([self._r], [], [], min(resta, 1.0))
            if prontos:
                bloco = os.read(self._r, 1 << 20)
                if not bloco:
                    raise ErroVideo("navegador_falhou", "molde")
                self._buf += bloco
        msg, self._buf = self._buf.split(b"\0", 1)
        return json.loads(msg)

    def chamar(self, metodo: str, params: dict | None = None, sessao: bool = False, tempo: float = TEMPO_CHAMADA) -> dict:
        """Manda um comando e espera a resposta, atendendo no caminho os pedidos da página (Fetch.requestPaused)."""
        mid = self._prox()
        msg = {"id": mid, "method": metodo, "params": params or {}}
        if sessao:
            msg["sessionId"] = self.sessao
        self._enviar(msg)
        limite = time.monotonic() + tempo
        while True:
            r = self._ler(limite)
            if r.get("method") == "Fetch.requestPaused":
                self._atender(r)
                continue
            if r.get("id") == mid:
                if "error" in r:
                    raise ErroVideo("navegador_falhou", "molde")
                return r.get("result") or {}

    def _atender(self, evento: dict) -> None:
        """Só os arquivos da lista (e os quadros) saem; o resto é recusado. Nada vai para a rede."""
        p = evento.get("params") or {}
        pedido, url = p.get("requestId"), (p.get("request") or {}).get("url", "")
        arquivo = None
        if url.startswith(ORIGEM + "/"):
            caminho = url[len(ORIGEM):].split("?", 1)[0]
            arquivo = self.arquivos.get(caminho)
            if arquivo is None and caminho.startswith("/q/") and self.quadros is not None:
                arquivo = self.quadros(caminho)
        msg = {"id": self._prox(), "sessionId": evento.get("sessionId", self.sessao)}
        if arquivo is not None and Path(arquivo).is_file():
            corpo = Path(arquivo).read_bytes()
            msg.update(method="Fetch.fulfillRequest", params={
                "requestId": pedido, "responseCode": 200, "body": base64.b64encode(corpo).decode("ascii"),
                "responseHeaders": [{"name": "Content-Type", "value": MIME.get(Path(arquivo).suffix.lower(), "application/octet-stream")},
                                    {"name": "Cache-Control", "value": "no-store"}]})
        else:
            msg.update(method="Fetch.failRequest", params={"requestId": pedido, "errorReason": "BlockedByClient"})
        self._enviar(msg)

    # ------------------------------------------------------------------ a página
    def abrir_pagina(self, caminho: str = "/pagina.html") -> None:
        self.chamar("Page.navigate", {"url": ORIGEM + caminho}, sessao=True)
        limite = time.monotonic() + TEMPO_ABRIR
        while True:                                  # espera o "load", atendendo os pedidos da página
            r = self._ler(limite)
            if r.get("method") == "Fetch.requestPaused":
                self._atender(r)
            elif r.get("method") == "Page.loadEventFired":
                return

    def avaliar(self, expressao: str, tempo: float = TEMPO_CHAMADA):
        """Roda a expressão (pode devolver uma promessa) e devolve o valor (JSON). Erro na página: navegador_falhou."""
        r = self.chamar("Runtime.evaluate", {"expression": expressao, "awaitPromise": True, "returnByValue": True}, sessao=True,
                        tempo=tempo)
        if r.get("exceptionDetails"):
            raise ErroVideo("navegador_falhou", "molde")
        return (r.get("result") or {}).get("value")
