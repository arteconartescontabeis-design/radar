"""Radar Artecon — Busca no DOU (v0.162.0), no estilo do Ro-DOU, dentro do Radar.

Os MONITORAMENTOS da aba Notícias → Legislação (um assunto, com termos, ou um órgão inteiro) são conferidos no Diário Oficial da União
dos últimos dias, e a BUSCA LIVRE (um termo e um período, pedida na tela) é feita na hora. A fonte é o INLABS (os XML oficiais da
Imprensa Nacional, com o mesmo acesso da coleta: INLABS_EMAIL e INLABS_SENHA): o site www.in.gov.br passou a recusar robôs. Tudo é
conferido AQUI, nos arquivos baixados: o termo pesquisado não vai a buscador nenhum. Só o ato que bateu é guardado
(radar_dou_resultados), com o trecho (o termo entre ⟦ ⟧, que a tela destaca) e o link oficial.

Os termos, como no Ro-DOU: um por linha (basta um bater); dentro de um termo, "aspas" para a frase, AND/OR/NOT (ou OU/NÃO) entre as
palavras — palavras lado a lado valem como AND. Sem diferença de maiúsculas nem de acentos. Busca exata: a palavra inteira; aproximada:
o começo da palavra ("tribut" acha "tributário"). "Ignorar": se aparecer, o ato fica de fora. Órgão e tipo do ato: pedaço do nome.

Cada (dia, seção) é baixado uma vez por rodada e conferido contra todos os monitoramentos e buscas que pedem aquele dia; depois sai da
memória (a Seção 3 é grande). A rodada é idempotente: o mesmo ato não entra duas vezes no mesmo monitoramento.

Uso (workflow radar-dou.yml):  python radar_dou_busca.py [--so-buscas]
Variáveis: SUPABASE_URL, SUPABASE_SERVICE_KEY, INLABS_EMAIL, INLABS_SENHA. Nunca fica vermelho: o erro vai para o registro (sem
segredo) e, na busca livre, para a tela ("o INLABS está fora do ar: tente mais tarde").
"""
from __future__ import annotations

import os
import re
import sys
import unicodedata
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone

import requests

import radar_inlabs
from radar_banco import Banco, ErroBanco
from radar_util import ErroDownload, hoje_brasilia

SECOES = ("DO1", "DO1E", "DO3", "DO3E")
JANELA_MONITORAMENTO = 3          # dias (hoje e os 2 anteriores: cobre o fim de semana; o robô roda 4 vezes por dia)
MAX_RESULTADOS_BUSCA = 200
MAX_RESULTADOS_RODADA = 300       # por monitoramento numa rodada (um termo genérico demais não enche o banco)
MARCA_INI, MARCA_FIM = "⟦", "⟧"
OPERADORES = {"AND": "AND", "OR": "OR", "OU": "OR", "NOT": "NOT", "NÃO": "NOT", "NAO": "NOT"}     # só em MAIÚSCULAS (como no Ro-DOU)


# ------------------------------------------------------------------------------------------------ o texto normalizado
def _sem_acento(c: str) -> str:
    return "".join(x for x in unicodedata.normalize("NFKD", c.lower()) if not unicodedata.combining(x))


def normalizar(texto: str) -> tuple[str, list[int]]:
    """O texto em minúsculas, sem acentos e com um espaço só entre as palavras, e, para cada letra dele, a posição no original
    (o trecho guardado é o do texto original, com os acentos)."""
    out, mapa, espaco = [], [], True
    for i, c in enumerate(texto or ""):
        if c.isspace():
            if not espaco:
                out.append(" "); mapa.append(i)
            espaco = True
            continue
        for x in _sem_acento(c):
            out.append(x); mapa.append(i)
        espaco = False
    if out and out[-1] == " ":
        out.pop(); mapa.pop()
    return "".join(out), mapa


def norm(texto: str) -> str:
    return normalizar(texto)[0]


# ------------------------------------------------------------------------------------------------ os termos
@dataclass
class Termo:
    texto: str
    grupos: list[list[tuple[bool, re.Pattern]]] = field(default_factory=list)     # OU de grupos; cada grupo: E de (negado?, padrão)
    frases: list[re.Pattern | None] = field(default_factory=list)                 # por grupo: as palavras juntas (o destaque inteiro)

    def procurar(self, alvo: str) -> tuple[int, int] | None:
        """O primeiro trecho (início, fim) do texto normalizado que satisfaz o termo, ou None."""
        for i, g in enumerate(self.grupos):
            achados, ok = [], True
            for negado, padrao in g:
                m = padrao.search(alvo)
                if negado:
                    if m:
                        ok = False; break
                elif not m:
                    ok = False; break
                else:
                    achados.append(m.span())
            if ok and achados:
                f = self.frases[i] if i < len(self.frases) else None
                m = f.search(alvo) if f else None                # as palavras lado a lado: destaca a frase toda
                return m.span() if m else min(achados)
        return None


def _padrao(palavras: str, exata: bool) -> re.Pattern | None:
    n = norm(palavras)
    if not n:
        return None
    corpo = r"\s".join(re.escape(p) for p in n.split(" "))
    return re.compile(r"(?<![a-z0-9])" + corpo + (r"(?![a-z0-9])" if exata else ""))


def _frase(partes: list[str], exata: bool) -> re.Pattern | None:
    return _padrao(" ".join(partes), exata) if len(partes) >= 2 else None


def compilar(texto: str, exata: bool) -> Termo | None:
    """Um termo: "frase entre aspas", palavras, AND/OR/NOT (OU/NÃO). Lado a lado = AND. None se não sobra nada para procurar."""
    termo, grupos, atual, negar, frases, partes = Termo(texto), [], [], False, [], []
    for m in re.finditer(r'"([^"]+)"|(\S+)', texto or ""):
        frase, palavra = m.group(1), m.group(2)
        if palavra is not None and palavra in OPERADORES:
            op = OPERADORES[palavra]
            if op == "OR":
                if atual:
                    grupos.append(atual); frases.append(_frase(partes, exata))
                atual, negar, partes = [], False, []
            elif op == "NOT":
                negar = True
            continue
        p = _padrao(frase if frase is not None else palavra, exata)
        if p is not None:
            atual.append((negar, p))
            if not negar:
                partes.append(frase if frase is not None else palavra)
        negar = False
    if atual:
        grupos.append(atual); frases.append(_frase(partes, exata))
    vale = [i for i, g in enumerate(grupos) if any(not n for n, _ in g)]   # um grupo só com NOT não acha nada sozinho
    termo.grupos, termo.frases = [grupos[i] for i in vale], [frases[i] for i in vale]
    return termo if termo.grupos else None


# ------------------------------------------------------------------------------------------------ o alvo (monitoramento ou busca)
@dataclass
class Alvo:
    tipo: str                    # "monitoramento" | "busca"
    id: int
    termos: list[Termo]
    ignorar: list[Termo]
    orgao: str = ""
    tipo_ato: str = ""
    campo: str = "tudo"
    secoes: tuple = SECOES
    dias: set = field(default_factory=set)
    maximo: int = MAX_RESULTADOS_RODADA
    achados: list[dict] = field(default_factory=list)


def alvo_do_monitoramento(m: dict, dias: set) -> Alvo | None:
    exata = bool(m.get("exata", True))
    termos = [t for t in (compilar(x, exata) for x in m.get("termos") or []) if t]
    if m.get("tipo") == "assunto" and not termos:
        return None
    if m.get("tipo") == "orgao" and len(norm(m.get("orgao") or "")) < 2:
        return None
    return Alvo("monitoramento", int(m["id"]), termos, [t for t in (compilar(x, False) for x in m.get("ignorar") or []) if t],
                orgao=norm(m.get("orgao") or ""), tipo_ato=norm(m.get("tipo_ato") or ""), campo=m.get("campo") or "tudo",
                secoes=tuple(s for s in (m.get("secoes") or SECOES) if s in SECOES), dias=dias)


def alvo_da_busca(b: dict, hoje: date) -> Alvo | None:
    termo = compilar(b.get("termo") or "", bool(b.get("exata", True)))
    if not termo:
        return None
    dias = {hoje - timedelta(days=n) for n in range(max(1, min(30, int(b.get("dias") or 15))))}
    return Alvo("busca", int(b["id"]), [termo], [], secoes=tuple(s for s in (b.get("secoes") or SECOES) if s in SECOES),
                dias=dias, maximo=MAX_RESULTADOS_BUSCA)


def trecho(original: str, ini: int, fim: int, antes: int = 160, depois: int = 320) -> str:
    """O pedaço do texto original em volta do achado, com o termo entre ⟦ ⟧ (a tela destaca), cortado em palavra inteira."""
    a, b = max(0, ini - antes), min(len(original), fim + depois)
    if a > 0:
        k = original.find(" ", a)
        a = k + 1 if 0 <= k < ini else a
    if b < len(original):
        k = original.rfind(" ", fim, b)
        b = k if k > fim else b
    pre = re.sub(r"\s+", " ", original[a:ini]).replace(MARCA_INI, "").replace(MARCA_FIM, "")
    meio = re.sub(r"\s+", " ", original[ini:fim]).replace(MARCA_INI, "").replace(MARCA_FIM, "")
    pos = re.sub(r"\s+", " ", original[fim:b]).replace(MARCA_INI, "").replace(MARCA_FIM, "")
    t = ("…" if a > 0 else "") + pre + MARCA_INI + meio + MARCA_FIM + pos + ("…" if b < len(original) else "")
    return t.strip()[:1200]


def conferir(alvo: Alvo, ato: dict) -> dict | None:
    """O resultado (o que vai ao banco) se o ato bate com o alvo; senão None."""
    if alvo.orgao and alvo.orgao not in norm(ato.get("orgao") or ""):
        return None
    if alvo.tipo_ato and alvo.tipo_ato not in norm(ato.get("tipo") or ""):
        return None
    titulo = ato.get("titulo") or ""
    campos = [titulo] if alvo.campo == "titulo" else [titulo, ato.get("ementa") or "", ato.get("texto") or ""]
    normal = [normalizar(c) for c in campos]
    if any(t.procurar(n) for t in alvo.ignorar for n, _ in normal):
        return None
    achado, termo_achado = None, ""
    if alvo.termos:
        for t in alvo.termos:
            for (n, mapa), original in zip(normal, campos):
                span = t.procurar(n)
                if span:
                    ini, fim = mapa[span[0]], mapa[span[1] - 1] + 1
                    achado, termo_achado = trecho(original, ini, fim), t.texto
                    break
            if achado:
                break
        if not achado:
            return None
    else:                                                     # órgão inteiro: o começo da ementa (ou do texto)
        base = ato.get("ementa") or ato.get("texto") or ""
        achado = re.sub(r"\s+", " ", base)[:400] + ("…" if len(base) > 400 else "")
    # v0.162.1: o pdfPage dos XML do INLABS vem em http:// (pesquisa.in.gov.br); o banco guarda só https:// — antes o robô descartava
    # todo resultado real (os testes usavam links https e não pegaram)
    link = re.sub(r"^http://", "https://", radar_inlabs.endereco(ato))
    if not link.startswith("https://"):
        return None
    return {("monitoramento_id" if alvo.tipo == "monitoramento" else "busca_id"): alvo.id,
            "inlabs_id": str(ato.get("id") or "")[:60], "data_publicacao": ato["data"].isoformat() if ato.get("data") else None,
            "secao": (ato.get("secao") or "")[:12], "orgao": (ato.get("orgao") or "")[:400], "tipo": (ato.get("tipo") or "")[:120],
            "titulo": (titulo or "(sem título)")[:400], "trecho": achado[:1200], "termo": termo_achado[:200], "link": link[:600]}


# ------------------------------------------------------------------------------------------------ a rodada
def baixar_dia(sessao: requests.Session, dia: date, secao: str) -> list[dict]:
    dados = radar_inlabs.baixar_secao(sessao, dia, secao)
    return radar_inlabs.atos_do_zip(dados) if dados else []


def varrer(sessao: requests.Session, alvos: list[Alvo], baixar=baixar_dia) -> dict:
    """Baixa cada (dia, seção) que algum alvo pede, uma vez, e confere todos os alvos daquele dia; devolve os atos lidos por alvo."""
    pedidos = sorted({(d, s) for a in alvos for d in a.dias for s in a.secoes}, reverse=True)
    lidos = {id(a): 0 for a in alvos}
    for dia, secao in pedidos:
        quem = [a for a in alvos if dia in a.dias and secao in a.secoes]
        if not quem:
            continue
        atos = baixar(sessao, dia, secao)
        for a in quem:
            lidos[id(a)] += len(atos)
            if len(a.achados) >= a.maximo:
                continue
            for ato in atos:
                if not ato or not ato.get("id"):
                    continue
                r = conferir(a, ato)
                if r:
                    a.achados.append(r)
                    if len(a.achados) >= a.maximo:
                        break
    return lidos


class BancoDou:
    def __init__(self, banco: Banco):
        self.b = banco

    def monitoramentos(self) -> list[dict]:
        return self.b._pedir("GET", "radar_dou_monitoramentos", params={"select": "*", "ativo": "eq.true", "order": "id"}) or []

    def buscas_pedidas(self) -> list[dict]:
        return self.b._pedir("GET", "radar_dou_buscas", params={"select": "*", "situacao": "eq.pedida", "order": "pedida_em", "limit": "3"}) or []

    def marcar_busca(self, bid: int, **campos) -> None:
        self.b._pedir("PATCH", "radar_dou_buscas", params={"id": f"eq.{bid}"}, corpo=campos, prefer="return=minimal")

    def gravar(self, linhas: list[dict], conflito: str) -> None:
        for i in range(0, len(linhas), 200):
            self.b._pedir("POST", "radar_dou_resultados", params={"on_conflict": conflito}, corpo=linhas[i:i + 200],
                          prefer="resolution=ignore-duplicates,return=minimal")

    def faxina(self) -> None:
        """Buscas livres com mais de 30 dias saem (com os resultados); a que ficou "rodando" há mais de 2 horas vira erro."""
        agora = datetime.now(timezone.utc)
        self.b._pedir("DELETE", "radar_dou_buscas", params={"pedida_em": f"lt.{(agora - timedelta(days=30)).isoformat()}"}, prefer="return=minimal")
        self.b._pedir("PATCH", "radar_dou_buscas", params={"situacao": "eq.rodando", "pedida_em": f"lt.{(agora - timedelta(hours=2)).isoformat()}"},
                      corpo={"situacao": "erro", "erro": "A busca parou no meio: peça de novo.", "concluida_em": agora.isoformat()}, prefer="return=minimal")


def rodar(banco: Banco, sessao: requests.Session | None = None, hoje: date | None = None, so_buscas: bool = False, baixar=baixar_dia) -> dict:
    hoje = hoje or hoje_brasilia()
    db = BancoDou(banco)
    db.faxina()
    buscas = db.buscas_pedidas()
    mons = [] if so_buscas else db.monitoramentos()
    janela = {hoje - timedelta(days=n) for n in range(JANELA_MONITORAMENTO)}
    alvos_m = [a for a in (alvo_do_monitoramento(m, janela) for m in mons) if a]
    alvos_b = []
    for b in buscas:
        a = alvo_da_busca(b, hoje)
        if a is None:
            db.marcar_busca(b["id"], situacao="erro", erro="O termo ficou vazio: escreva uma palavra ou uma frase.",
                            concluida_em=datetime.now(timezone.utc).isoformat())
            continue
        db.marcar_busca(b["id"], situacao="rodando")
        alvos_b.append(a)
    if not alvos_m and not alvos_b:
        return {"monitoramentos": 0, "buscas": 0, "novos": 0}
    sessao = sessao or requests.Session()
    try:
        radar_inlabs.entrar(sessao)
        lidos = varrer(sessao, alvos_m + alvos_b, baixar)
    except ErroDownload as e:
        motivo = "O INLABS (o Diário Oficial em arquivos) está fora do ar ou recusou o acesso: tente mais tarde."
        for a in alvos_b:
            db.marcar_busca(a.id, situacao="erro", erro=motivo, concluida_em=datetime.now(timezone.utc).isoformat())
        print(f"radar_dou_busca: INLABS indisponível — {str(e)[:200]}", file=sys.stderr)
        return {"monitoramentos": len(alvos_m), "buscas": len(alvos_b), "novos": 0, "erro": "inlabs"}
    novos = 0
    for a in alvos_m:
        if a.achados:
            db.gravar(a.achados, "monitoramento_id,inlabs_id")
            novos += len(a.achados)
    for a in alvos_b:
        if a.achados:
            db.gravar(a.achados, "busca_id,inlabs_id")
        db.marcar_busca(a.id, situacao="pronta", atos_lidos=lidos[id(a)], achados=len(a.achados),
                        concluida_em=datetime.now(timezone.utc).isoformat())
    return {"monitoramentos": len(alvos_m), "buscas": len(alvos_b), "novos": novos}


def main(argv=None) -> int:
    argv = sys.argv[1:] if argv is None else argv
    try:
        banco = Banco(os.environ.get("SUPABASE_URL", ""), os.environ.get("SUPABASE_SERVICE_KEY", ""))
        r = rodar(banco, so_buscas="--so-buscas" in argv)
        print(f"radar_dou_busca: {r['monitoramentos']} monitoramento(s), {r['buscas']} busca(s), {r['novos']} resultado(s) novo(s)"
              + (" — INLABS indisponível" if r.get("erro") else ""))
    except ErroBanco as e:
        if "radar_dou_" in str(e) and ("404" in str(e) or "42P01" in str(e) or "PGRST205" in str(e)):
            print("radar_dou_busca: o banco ainda não tem a Busca no DOU (rode o sql/radar-dou-busca-v0.162.0.sql)", file=sys.stderr)
        else:
            print(f"radar_dou_busca: erro no banco — {str(e)[:300]}", file=sys.stderr)
    except Exception as e:                                   # nunca vermelho: a próxima rodada tenta de novo
        print(f"radar_dou_busca: erro inesperado — {type(e).__name__}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
