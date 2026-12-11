"""v0.161.0: a Arte conferida com uma notícia no formato das reais (título longo, subtítulos, tópicos com o destaque em negrito, sem o kit
das redes e, no rascunho, sem a imagem). Antes os testes conferiam só que a arte "desenhava sem erro"; a conferência visual mostrou o
contrário: a prévia vazia sem imagem, os itens cortados com "…" (e a autorização travada em 8 moldes), "Como era / Como fica" de exemplo,
o título cortado na Equipe festiva e na capa do Padrão. Aqui se confere o resultado: nenhum corte, nenhum item com "…", os campos
obrigatórios pedidos e o carrossel com os tópicos do texto."""
from __future__ import annotations

import json

from test_radar_banco import pauta  # noqa: F401 (fixture)
from test_radar_telas import com_imagem, entrar, ir_aba, navegador, pagina, por_etapas, pronto_para_o_site  # noqa: F401 (fixtures)

TITULO = ("Cadastro novo: Receita abre inscrição para profissionais pessoas físicas com atividade econômica e explica quem deve conferir "
          "enquadramento")
CORPO = """A Receita Federal abriu em 30 de novembro um cadastro para quem atua por conta própria e pode ser contribuinte do IBS e da CBS.

## O que o cadastro é e o que não é

A inscrição tem finalidade cadastral. Quem a faz continua sendo pessoa física, com o mesmo CPF, sem contrato social.

## Quem pode ser alcançado

O noticiário aponta como grupos que precisam conferir sua situação: autônomos, profissionais liberais (médicos, dentistas, advogados, engenheiros, arquitetos, psicólogos, consultores), pessoas com operações imobiliárias e titulares de cartórios. Os pontos mais citados são:

- **Nanoempreendedores:** pessoas físicas com receita anual inferior a 50% do limite do MEI ficariam dispensadas até o fim de 2028.
- **Profissões regulamentadas:** advogados, dentistas, psicólogos e outros não entram na dispensa só por faturar pouco.
- **Locação de imóveis:** um dos critérios combina mais de três imóveis e renda anual acima de **R$ 240 mil**.
- **Produtores rurais e transportadores autônomos de carga:** há dispensas temporárias.

## Como é feita a inscrição

O pedido é gratuito, feito no Portal de Serviços da Receita Federal, com conta gov.br nível prata ou ouro.

## Análise Artecon

Quem é autônomo ou aluga imóveis pode começar conferindo o faturamento anual e a categoria profissional."""


def _noticia(pagina, db, imagem=False, status="aprovado"):
    a, c = pronto_para_o_site(db)
    db.execute("update radar_conteudos set kit_ia = '{}'::jsonb, titulo = %s, corpo = %s where id = %s", (TITULO, CORPO, c))
    if imagem:
        com_imagem(db, c)
    if status != "aprovado":
        db.execute("update radar_conteudos set status = %s, aprovado_por = null, aprovado_em = null where id = %s", (status, c))
    por_etapas(pagina)
    entrar(pagina, "admin@artecon.test")
    pagina.wait_for_selector("text=Painel do dia")
    ir_aba(pagina, "Assuntos")
    pagina.locator("tr.clicavel").first.click()
    pagina.wait_for_selector("#base-texto")
    pagina.click(f"#bloco-arte-{c} > summary")
    pagina.wait_for_selector(f"#arte-galeria-{c}")
    return c


LAMINA = """async ([c, m]) => { const d = E.conteudoDados[c]; const est = {molde:m, paleta:SM.M[m].padrao.paleta, caps:false};
  const l = {...laminasDaNoticia(d.c, d.capa, est)[0], pagina:""}; const r = await desenharPeca(l);
  return {ok:!!r.dados, erro:r.erro || null, cortes:r.cortes || [], itens:l.itens || [], problemas:arteProblemas(d.c, est)}; }"""


def test_sem_imagem_a_previa_mostra_o_molde_v161(pagina, pauta):
    c = _noticia(pagina, pauta, imagem=False, status="rascunho")
    # no Padrão do Radar, sem imagem, o recado de sempre
    assert "Escolha a imagem da publicação" in pagina.inner_text(f"#arte-laminas-{c}")
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="checklist"]')
    pagina.wait_for_function(f"() => {{ const i = document.querySelector('#arte-laminas-{c} img.peca-arte'); return i && !i.dataset.pendente && !i.dataset.erro; }}")
    assert "Ainda sem a imagem da publicação" in pagina.inner_text(f"#arte-previa-{c}")
    pagina.wait_for_selector(f"#arte-laminas-{c} canvas.arte-anim")              # a capa se mexe também sem imagem


def test_os_30_moldes_com_a_noticia_real_sem_corte_e_sem_reticencias_v161(pagina, pauta):
    c = _noticia(pagina, pauta, imagem=True)
    for imagem in (True, False):
        if not imagem:                                  # a mesma notícia, sem a imagem (o rascunho)
            pauta.execute("update radar_conteudos set imagem_id = null where id = %s", (c,))
            pagina.reload()
            pagina.wait_for_selector("text=Painel do dia")
            ir_aba(pagina, "Assuntos")
            pagina.locator("tr.clicavel").first.click()
            pagina.wait_for_selector("#base-texto")
            pagina.click(f"#bloco-arte-{c} > summary")
            pagina.wait_for_selector(f"#arte-galeria-{c}")
        moldes = pagina.evaluate("() => Object.keys(SM.M).filter(storyMoldeNaNoticia)")
        assert len(moldes) == 30
        obrig = set(pagina.evaluate("() => Object.keys(ARTE_OBRIGATORIOS)"))
        for m in moldes:
            r = pagina.evaluate(LAMINA, [c, m])
            assert r["ok"] and not r["erro"], (m, r)
            assert r["cortes"] == [], (m, imagem, r["cortes"])
            assert all("…" not in i and len(i) <= 60 for i in r["itens"]), (m, r["itens"])
            assert bool(r["problemas"]) == (m in obrig), (m, r["problemas"])
        # os itens são os destaques em negrito dos tópicos
        # (o 4º, "Produtores rurais e transportadores autônomos de carga", passa de 44 letras e fica de fora: nada sai cortado)
        assert pagina.evaluate(LAMINA, [c, "checklist"])["itens"] == ["Nanoempreendedores", "Profissões regulamentadas", "Locação de imóveis"]


def test_campos_obrigatorios_pedidos_e_destravados_ao_preencher_v161(pagina, pauta):
    c = _noticia(pagina, pauta, imagem=True)
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="comparativo"]')
    pagina.wait_for_selector(f"#arte-textos-{c}[open]")                            # os Textos da arte abrem sozinhos
    for k in ("antes", "depois", "itens"):
        assert pagina.locator(f"#arte-m-{k}-{c}.falta").count() == 1
        assert pagina.input_value(f"#arte-m-{k}-{c}") == ""                          # sem "Como era" / "Como fica" de exemplo
    pagina.wait_for_selector(f"#arte-avisos-{c} .arte-problema")
    assert "preencha nos Textos da arte: Coluna da esquerda, Coluna da direita, Itens" in pagina.inner_text(f"#arte-avisos-{c}")
    pagina.fill(f"#arte-m-antes-{c}", "Antes")
    assert pagina.locator(f"#arte-m-antes-{c}.falta").count() == 0                   # preenchido, sai o vermelho
    pagina.fill(f"#arte-m-depois-{c}", "Agora")      # (número fora do texto travaria: a regra de sempre)
    pagina.fill(f"#arte-m-itens-{c}", "Sem cadastro → Cadastro na Receita")
    pagina.wait_for_function(f"() => !document.querySelector('#arte-avisos-{c} .arte-problema')")
    # a Barra de busca pede a linha de apoio
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="busca"]')
    pagina.wait_for_selector(f"#arte-apoio-{c}.falta")
    pagina.wait_for_selector(f"#arte-avisos-{c} .arte-problema")
    pagina.fill(f"#arte-apoio-{c}", "Pode, se a atividade estiver no cadastro.")
    pagina.wait_for_function(f"() => !document.querySelector('#arte-avisos-{c} .arte-problema')")
    # a Palavra da equipe pede o nome e o registro; o número do CRC não é número da notícia (não trava)
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="especialista"]')
    pagina.wait_for_selector(f"#arte-m-nome-{c}.falta")
    pagina.fill(f"#arte-m-nome-{c}", "Ana Exemplo")
    pagina.fill(f"#arte-m-cargo-{c}", "Contadora · CRC-SC 000000/O-0")
    pagina.wait_for_function(f"() => !document.querySelector('#arte-avisos-{c} .arte-problema')")
    assert pagina.evaluate(f"() => arteProblemas(E.conteudoDados[{c}].c, estiloRedeDe({c}))") == []
    # gravado no banco, com a notícia
    for _ in range(40):
        arte = pauta.execute("select arte from radar_conteudos where id = %s", (c,)).fetchone()[0] or {}
        if ((arte.get("textos") or {}).get("campos") or {}).get("nome") == "Ana Exemplo":
            break
        pagina.wait_for_timeout(250)
    assert arte["textos"]["campos"]["nome"] == "Ana Exemplo", arte


def test_carrossel_sem_kit_com_os_topicos_do_texto_v161(pagina, pauta):
    c = _noticia(pagina, pauta, imagem=True)
    cartoes = pagina.evaluate(f"() => cartoesDaArte(E.conteudoDados[{c}].c)")
    assert [x["titulo"] for x in cartoes] == ["O que o cadastro é e o que não é", "Quem pode ser alcançado", "Como é feita a inscrição", "Análise Artecon"]
    assert all(x["texto"] and len(x["texto"]) <= 220 and "…" not in x["texto"] for x in cartoes), cartoes
    assert "(médicos" not in cartoes[1]["texto"]                                     # os exemplos entre parênteses saem para caber
    assert pagina.is_enabled(f"#arte-b-{c} .arte-formato[value=carrossel]")
    pagina.check(f"#arte-b-{c} .arte-formato[value=carrossel]")
    pagina.wait_for_function(f"() => document.querySelectorAll('#arte-laminas-{c} img.peca-arte:not([data-pendente])').length === 5")
    assert pagina.locator(f"#arte-avisos-{c} .aviso").count() == 0, pagina.inner_text(f"#arte-avisos-{c}")
    # no molde também, sem corte
    pagina.click(f'#arte-galeria-{c} [data-acao=arte-molde][data-molde="noticias"]')
    pagina.wait_for_function(f"() => document.querySelectorAll('#arte-laminas-{c} img.peca-arte:not([data-pendente])').length === 5")
    assert pagina.locator(f"#arte-avisos-{c} .aviso").count() == 0, pagina.inner_text(f"#arte-avisos-{c}")
    # menos de 2 subtítulos: sem carrossel
    assert pagina.evaluate("() => cartoesDaArte({id:0, corpo:'Texto sem subtítulos.\\n\\n## Um só'})") == []
