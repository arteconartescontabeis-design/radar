"""Radar Artecon — corretor de vídeo (v0.164.0): o REEL COM A GRAVAÇÃO DENTRO DO MOLDE (ajustes.molde; os 7 modelos aprovados pelo
dono em 13/12/2026: tela cheia, moldura, cartão, cartão escuro, lista com ícones, plantão — com a tarja embaixo da legenda — e janela).

O que muda com o molde (sem ele, o reel sai como sempre):
  * a montagem grava a fala com a legenda em quadros (sai/mq/), sem a cartela; o NAVEGADOR SEM REDE (navegador.py) desenha cada
    quadro dentro do molde com o MESMO código da prévia da tela (radar-molde-reel.js, na raiz) e grava sai/mo/;
  * antes da fala, a abertura de 1,6 s (o primeiro quadro parado, com o texto da abertura do molde);
  * as cenas (1 a 6 textos) trocam pelo TEMPO DA FALA: o tempo de cada uma é dividido por igual e cada troca cai no começo de frase
    mais perto (o começo de um bloco da legenda depois de ponto), sem cena com menos de 2,5 s;
  * a câmera (opcional, ligada por padrão): zoom leve de no máximo 12%, ancorado entre o rosto e a legenda (a legenda nunca sai);
  * o gancho do corretor (opcional, o ajuste sem_gancho de sempre) é desenhado PELO MOLDE nos primeiros 3 s, no lugar do texto do
    molde — nunca sobre o rosto (sem molde, ele fica onde sempre ficou);
  * a legenda fica sempre EMBAIXO (os moldes foram desenhados para ela ali; as outras posições cobririam o texto do molde);
  * a música da biblioteca (opcional): mais alta na abertura, mais baixa durante a fala e abaixando sozinha quando a pessoa fala
    (sidechain); a voz e o total ficam no volume das Configurações (-14 LUFS), como sempre;
  * o final: a cartela de sempre depois do molde, ou a identificação no próprio molde ("Fale conosco" e a linha legal) por 1,5 s.
Reel com mais de 3 minutos de fala sai sem o molde (aviso molde_longo): os quadros ocupariam o disco do runner.
Um texto que não cabe no modelo (nem na letra mínima) para o vídeo com o erro molde_texto (a tela confere antes, com o mesmo código).
"""
from __future__ import annotations

import base64
import math
import os
import re
from pathlib import Path

import audio
import isolado
from segredo import ErroVideo

RAIZ = Path(__file__).resolve().parent.parent.parent
AQUI = Path(__file__).resolve().parent
MODELOS = ("tela-cheia", "moldura", "cartao", "cartao-escuro", "lista", "plantao", "janela")
FPS = 30
ABERTURA_S = 1.6
ABERTURA_Q = round(ABERTURA_S * FPS)            # 48 quadros
FINAL_MOLDE_S = 1.5                             # a identificação no próprio molde (final "molde")
FALA_MAX_S = 180.0                              # acima disso, sem molde (aviso molde_longo)
CENA_MIN_S = 2.5
QUALIDADE = 0.92                                # JPEG dos quadros desenhados
_PROIBIDO = re.compile(r"[{}\\<>\x00-\x1f\x7f]")
# a música: na abertura, perto de -10,5 LUFS; na fala, 4,4 dB abaixo, e o sidechain abaixa mais quando a pessoa fala (a receita da
# demonstração aprovada, com a voz a -14 LUFS)
MUSICA_ABERTURA_LUFS = -10.5
MUSICA_FALA_DB = -4.4
DUCK = "sidechaincompress=threshold=0.03:ratio=6:attack=25:release=300"


# ------------------------------------------------------------------ a escolha (o banco já conferiu; aqui, por garantia)
def _txt(x, minimo: int, maximo: int) -> str | None:
    if not isinstance(x, str):
        return None
    t = " ".join(x.split())
    return t if minimo <= len(t) <= maximo and not _PROIBIDO.search(x) else None


def dados_de(ajustes: dict) -> dict | None:
    """O molde dos ajustes, normalizado, ou None (sem molde, ou fora da forma: o reel sai como sempre)."""
    m = ajustes.get("molde") if isinstance(ajustes, dict) else None
    if not isinstance(m, dict) or m.get("modelo") not in MODELOS:
        return None
    ab = m.get("abertura") if isinstance(m.get("abertura"), dict) else {}
    titulo = _txt(ab.get("titulo"), 1, 40)
    cenas_in = m.get("cenas") if isinstance(m.get("cenas"), list) else []
    if titulo is None or not 1 <= len(cenas_in) <= 6:
        return None
    cenas = []
    for c in cenas_in:
        if not isinstance(c, dict):
            return None
        texto = _txt(c.get("texto"), 1, 90)
        destaque, rotulo, apoio = (_txt(c.get(k, ""), 0, n) for k, n in (("destaque", 40), ("rotulo", 28), ("apoio", 80)))
        itens = c.get("itens", [])
        if texto is None or None in (destaque, rotulo, apoio) or not isinstance(itens, list) or len(itens) not in (0, 3):
            return None
        itens = [_txt(i, 1, 18) for i in itens]
        if None in itens or (destaque and destaque.lower() not in texto.lower()):
            return None
        cenas.append({"texto": texto, "destaque": destaque, "rotulo": rotulo, "apoio": apoio, "itens": itens})
    musica = m.get("musica")
    musica = musica if isinstance(musica, int) and not isinstance(musica, bool) and musica >= 1 else None
    return {"modelo": m["modelo"], "camera": m.get("camera") is not False, "musica": musica,
            "final": "molde" if m.get("final") == "molde" else "cartela",
            "abertura": {"titulo": titulo, "apoio": _txt(ab.get("apoio", ""), 0, 48) or ""},
            "cenas": cenas, "fonte": _txt(m.get("fonte", ""), 0, 60) or ""}


# ------------------------------------------------------------------ o tempo das cenas
def planejar(n_cenas: int, blocos: list[dict], fala_s: float, inicio_s: float = 0.0) -> tuple[list[tuple[float, float]], int]:
    """O tempo [ini, fim] de cada cena, de inicio_s (o fim do gancho, quando houver) ao fim da fala. blocos: a lista da legenda
    ({em_s, texto}). Cada troca cai no começo de frase mais perto da divisão por igual (até 30% do tamanho da cena de distância), ou no
    começo de bloco mais perto, ou na divisão. Sem tempo para todas (2,5 s cada), as do fim ficam de fora. Devolve (tempos, cortadas)."""
    util = max(0.0, fala_s - inicio_s)
    cabem = max(1, min(n_cenas, int(util // CENA_MIN_S) if util >= CENA_MIN_S else 1))
    cortadas = n_cenas - cabem
    starts = sorted({round(float(b["em_s"]), 3) for b in blocos if isinstance(b.get("em_s"), (int, float))})
    frases = []
    for k, b in enumerate(blocos):
        anterior = blocos[k - 1]["texto"].rstrip() if k else ""
        if k == 0 or anterior[-1:] in ".!?:;…":
            frases.append(round(float(b["em_s"]), 3))
    seg = util / cabem
    cortes = []
    for k in range(1, cabem):
        alvo = inicio_s + k * seg
        ant = cortes[-1] if cortes else inicio_s
        ok = lambda x: ant + CENA_MIN_S <= x <= fala_s - CENA_MIN_S * (cabem - k)
        escolha = None
        for lista in (frases, starts):
            perto = [x for x in lista if abs(x - alvo) <= 0.3 * seg and ok(x)]
            if perto:
                escolha = min(perto, key=lambda x: abs(x - alvo))
                break
        if escolha is None:
            escolha = min(max(alvo, ant + CENA_MIN_S), fala_s - CENA_MIN_S * (cabem - k))
        cortes.append(round(escolha, 3))
    limites = [inicio_s, *cortes, fala_s]
    return [(limites[k], limites[k + 1]) for k in range(cabem)], cortadas


# ------------------------------------------------------------------ o nível da voz (a borda da Janela)
def niveis(pastas: isolado.Pastas, wav: str, n: int) -> list[float]:
    """0..1 por quadro (a energia da voz, de -42 a -14 dBFS), com subida rápida e descida lenta (a borda pulsa com a fala)."""
    db = audio.energia_por_quadro(pastas, wav)
    out, atual = [], 0.0
    for k in range(n):
        alvo = min(1.0, max(0.0, ((db[k] if k < len(db) else -120.0) + 42) / 28))
        atual = atual + (alvo - atual) * (0.6 if alvo > atual else 0.15)
        out.append(round(atual, 3))
    return out


# ------------------------------------------------------------------ o desenho
def arquivos_da_pagina() -> dict[str, Path]:
    """Os únicos arquivos que o navegador pode ler (além dos quadros)."""
    return {"/pagina.html": AQUI / "molde_pagina.html", "/radar-molde-reel.js": RAIZ / "radar-molde-reel.js", "/molde_robo.js": AQUI / "molde_robo.js",
            "/fontes/Montserrat-Variavel.ttf": AQUI / "fontes" / "Montserrat-Variavel.ttf",
            "/fontes/DMSans-Bold.ttf": AQUI / "fontes" / "DMSans-Bold.ttf", "/fontes/DMSans-Medium.ttf": AQUI / "fontes" / "DMSans-Medium.ttf",
            "/logo-cor.png": RAIZ / "radar-logo-artecon.png", "/logo-branco.png": RAIZ / "radar-logo-artecon-branco.png"}


def _gravar(destino: Path, dado: str) -> None:
    if not isinstance(dado, str) or not dado.startswith("data:image/jpeg;base64,"):
        raise ErroVideo("navegador_falhou", "molde")
    destino.write_bytes(base64.b64decode(dado.split(",", 1)[1]))


def desenhar(pastas: isolado.Pastas, m: dict, tempos: list[tuple[float, float]], n_fala: int, niv: list[float], legal: str,
             gancho: tuple[str, float] | None, final_q: int) -> dict:
    """Desenha sai/mo/00001.jpg… a partir de sai/mq/ (a fala com a legenda): a abertura (ABERTURA_Q quadros), a fala (n_fala) e, no
    final "molde", final_q quadros com o último quadro parado. Os quadros da fala vão sendo apagados depois de usados (o disco).
    Devolve {quadros, cenas: [[tipo, ini, fim]], sandbox}."""
    import navegador
    mq, mo = pastas.sai / "mq", pastas.sai / "mo"
    mo.mkdir(exist_ok=True)
    cenas = [{**c, "ini": a, "fim": b} for c, (a, b) in zip(m["cenas"], tempos)]
    cfg = {"modelo": m["modelo"], "camera": m["camera"], "final": m["final"], "abertura": m["abertura"], "cenas": cenas,
           "fonte": m["fonte"], "legal": legal, **({"gancho": {"texto": gancho[0], "fim": gancho[1]}} if gancho else {})}

    def quadro(caminho: str):
        achado = re.fullmatch(r"/q/([0-9]{1,6})\.jpg", caminho)
        return mq / f"{int(achado.group(1)):05d}.jpg" if achado else None

    import json
    with navegador.Navegador(arquivos_da_pagina(), quadros=quadro) as nav:
        nav.abrir_pagina()
        r = nav.avaliar(f"ROBO.iniciar({json.dumps(cfg, ensure_ascii=False)})")
        gancho_fora = False
        if isinstance(r, dict) and r.get("ganchoNaoCabe") and not r.get("naoCabem"):
            # o gancho não coube no lugar do texto do molde: o vídeo sai sem ele (aviso gancho_nao_cabe), como sem o molde
            cfg.pop("gancho", None)
            gancho_fora = True
            r = nav.avaliar(f"ROBO.iniciar({json.dumps(cfg, ensure_ascii=False)})")
        if not isinstance(r, dict):
            raise ErroVideo("navegador_falhou", "molde")
        if not r.get("cabem"):
            raise ErroVideo("molde_texto", "molde", [f"cena_{k}" for k in r.get("naoCabem") or []][:6])
        k = 0
        for a in range(ABERTURA_Q):                             # a abertura: o 1º quadro parado
            k += 1
            _gravar(mo / f"{k:05d}.jpg", nav.avaliar(f"ROBO.quadro('a', 1, {a / FPS:.4f}, 0, {QUALIDADE})"))
        for n in range(1, n_fala + 1):                          # a fala, quadro a quadro
            k += 1
            nivel = niv[n - 1] if n - 1 < len(niv) else 0
            _gravar(mo / f"{k:05d}.jpg", nav.avaliar(f"ROBO.quadro('m', {n}, {(n - 1) / FPS:.4f}, {nivel}, {QUALIDADE})"))
            if 1 < n < n_fala:
                (mq / f"{n:05d}.jpg").unlink(missing_ok=True)
        for h in range(final_q):                                # o final no molde: o último quadro parado
            k += 1
            _gravar(mo / f"{k:05d}.jpg", nav.avaliar(f"ROBO.quadro('m', {n_fala}, {(n_fala - 1 + h + 1) / FPS:.4f}, 0, {QUALIDADE})"))
        sandbox = nav.sandbox
    for f in mq.glob("*.jpg"):
        f.unlink(missing_ok=True)
    return {"quadros": k, "cenas": r.get("cenas") or [], "sandbox": sandbox, "fonte_ok": bool(r.get("fonte")),
            "gancho": bool(cfg.get("gancho")), "gancho_fora": gancho_fora}


def ganho_musica(pastas: isolado.Pastas) -> float | None:
    """O ganho (dB) que leva a música a MUSICA_ABERTURA_LUFS; None se não der para medir (o reel sai sem música)."""
    try:
        lufs = audio.ebur128("/ent/musica", pastas)["lufs"]
    except ErroVideo:
        return None
    if not math.isfinite(lufs) or lufs < -60:
        return None
    return max(-30.0, min(20.0, MUSICA_ABERTURA_LUFS - lufs))


def tem_musica(pastas: isolado.Pastas) -> bool:
    return (pastas.ent / "musica").is_file() and os.path.getsize(pastas.ent / "musica") > 0
