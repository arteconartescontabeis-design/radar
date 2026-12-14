"""v0.166.0 — o CRÉDITO DA MÚSICA DO REEL NA LEGENDA (sql/radar-credito-musica-v0.166.0.sql: radar_pauta_problemas redefinida).

O reel cujo vídeo vivo foi montado no molde com uma música da biblioteca de licença que exige crédito (relatorio.molde.musica, a que o
robô gravou) só fica pronto com o texto do crédito em cada legenda que vai ao ar; o crédito em si não passa pela trava dos números
("CC BY 4.0"). Sem música, com a música sem crédito ou com a música que o robô não conseguiu usar (null no relatório), nada muda.
Nomes, textos e músicas fictícios.
"""
from __future__ import annotations

import copy
import json

import pytest

from conftest import RAIZ, psql
from test_radar_banco import pauta  # noqa: F401
from test_radar_video_banco import REL_MAPA, corretor, pronto_com_mapa  # noqa: F401

CREDITO = "Música: “Acorde Fictício” — Kevin Teste (incompetech.com), licença CC BY 4.0"
LEGENDA = "O prazo do Simples vence no dia 20. Confira o que fazer."


def _musica(db, exige=True) -> int:
    return db.execute("""insert into radar_musicas (nome, estilo, fonte, licenca, link_licenca, sha256, bytes, duracao_s, situacao,
                                                    exige_credito, credito)
                         values ('Acorde Fictício', 'corporativa', 'Kevin MacLeod (incompetech)', 'CC BY 4.0',
                                 'https://incompetech.com/music/royalty-free/licenses/', md5(random()::text) || md5(random()::text),
                                 20000, 60, 'pronta', %s, %s) returning id""", (exige, CREDITO if exige else "")).fetchone()[0]


def _rel(musica) -> dict:
    r = copy.deepcopy(REL_MAPA)
    r["molde"] = {"modelo": "tela-cheia", "camera": True, "final": "cartela", "musica": musica, "musica_escolhida": musica, "abertura_s": 1.6}
    return r


def _problemas(db, pid, ig, fb=""):
    db.execute("update radar_pauta_pecas set legenda_instagram = %s, legenda_facebook = %s where id = %s", (ig, fb, pid))
    canais = [k for k, t in (("instagram", ig), ("facebook", fb)) if t.strip()]
    return db.execute("select public.radar_pauta_problemas(%s, %s, (select data from radar_pauta_pecas where id = %s))",
                      (pid, canais, pid)).fetchone()[0]


def _do_credito(probs):
    return [p for p in probs if "crédito da música" in p]


def test_migracao_roda_duas_vezes_e_a_reversao_desfaz(db):
    for _ in range(2):
        r = psql(RAIZ / "sql" / "radar-credito-musica-v0.166.0.sql")
        assert r.returncode == 0 and r.stdout.split() == ["radar_pauta_problemas|t"], (r.stdout, r.stderr)
    r = psql(RAIZ / "sql" / "radar-credito-musica-reversao.sql")
    assert r.returncode == 0 and r.stdout.split() == ["radar_pauta_problemas|f"], (r.stdout, r.stderr)
    assert psql(RAIZ / "sql" / "radar-credito-musica-v0.166.0.sql").returncode == 0                 # volta (para os outros testes)
    mig = (RAIZ / "sql" / "radar-credito-musica-v0.166.0.sql").read_text(encoding="utf-8")
    corpo = mig[mig.index("create or replace function public.radar_pauta_problemas"):mig.index("end $$;") + len("end $$;")]
    assert corpo in (RAIZ / "sql" / "radar-setup-v0.50.0.sql").read_text(encoding="utf-8")           # o setup tem o mesmo corpo
    rev = (RAIZ / "sql" / "radar-credito-musica-reversao.sql").read_text(encoding="utf-8")
    assert "v_cred     text" not in rev and "create or replace function public.radar_pauta_problemas" in rev
    # ninguém além do dono chama a função direto (a tela usa radar_pauta_conferir)
    assert db.execute("select proacl::text from pg_proc where proname = 'radar_pauta_problemas'").fetchone()[0] == "{postgres=X/postgres}"


def test_musica_com_credito_exige_o_texto_em_cada_legenda(corretor):
    db = corretor
    mus = _musica(db)
    pid, _, vid = pronto_com_mapa(db, relatorio=_rel(mus))
    sem = _do_credito(_problemas(db, pid, LEGENDA, LEGENDA))
    assert sorted(sem) == [f"Legenda do {c}: falta o crédito da música do vídeo, que a licença exige: “{CREDITO}” (use “Acrescentar o crédito da música às legendas”)"
                           for c in ("Facebook", "Instagram")]
    # só no Instagram: falta no Facebook; nos dois: nada; o "4.0" do crédito não é número a conferir
    assert len(_do_credito(_problemas(db, pid, LEGENDA + "\n\n" + CREDITO, LEGENDA))) == 1
    probs = _problemas(db, pid, LEGENDA + "\n\n" + CREDITO, LEGENDA + "\n\n" + CREDITO)
    assert _do_credito(probs) == [] and not any(p.startswith("Números que não estão") for p in probs), probs
    # o mesmo número fora do crédito continua travando
    probs = _problemas(db, pid, LEGENDA + " Versão 4.0 do manual.\n\n" + CREDITO)
    assert any(p.startswith("Números que não estão nas informações conferidas") for p in probs), probs
    # só o canal que vai: Facebook vazio não pede crédito
    assert _do_credito(_problemas(db, pid, LEGENDA + "\n\n" + CREDITO, "")) == []


@pytest.mark.parametrize("caso", ["sem_credito", "sem_musica", "musica_indisponivel", "sem_molde"])
def test_sem_musica_de_credito_nada_muda(corretor, caso):
    db = corretor
    mus = _musica(db, exige=caso != "sem_credito")
    rel = {"sem_credito": _rel(mus), "sem_musica": _rel(None), "musica_indisponivel": {**_rel(None), "molde": {**_rel(mus)["molde"], "musica": None}},
           "sem_molde": copy.deepcopy(REL_MAPA)}[caso]
    pid, _, _ = pronto_com_mapa(db, relatorio=rel)
    assert _do_credito(_problemas(db, pid, LEGENDA, LEGENDA)) == []
