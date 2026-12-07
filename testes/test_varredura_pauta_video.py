"""Varredura de bugs: as correções da Pauta (radar-pauta.js) e do Vídeo (radar-video.js)."""
from __future__ import annotations

from datetime import date, timedelta

from test_radar_banco import nova_pessoa, pauta  # noqa: F401  (pauta: a fixture da assinatura com CNPJ e CRC)
from test_radar_telas import (abrir_pauta, abrir_peca, csv_pauta, entrar, limpar_recados, mudar_situacao,  # noqa: F401 (fixtures)
                              navegador, pagina, peca_db, semana_de_hoje)


def entrar_admin(pg):
    entrar(pg, "admin@artecon.test")
    pg.wait_for_selector("text=Painel do dia")


# ------------------------------------------------------------------------------------------------ Pauta

def test_cartao_de_dia_passado_so_fica_atrasado_se_vai_ao_ar_pela_pauta(pagina):
    """O dia de notícia (sai por Assuntos), o "sem post", o story e o formato "nenhum" de um dia que passou NÃO ficam vermelhos."""
    entrar_admin(pagina)
    cor = lambda p: pagina.evaluate("p => situacaoCartao(p)", p)
    ontem = (date.today() - timedelta(days=3)).isoformat()
    base = {"situacao": "planejada", "data": ontem, "radar_redes_envios": []}
    assert cor({**base, "tipo": "bastidor", "formato": "imagem"}) == "atrasada"
    assert cor({**base, "tipo": "noticia", "formato": "nenhum"}) == "planejada"
    assert cor({**base, "tipo": "noticia", "formato": "carrossel"}) == "planejada"
    assert cor({**base, "tipo": "sem_post", "formato": "imagem"}) == "planejada"
    assert cor({**base, "tipo": "bastidor", "formato": "story"}) == "planejada"
    assert cor({**base, "tipo": "educativo", "formato": "nenhum"}) == "planejada"
    assert cor({**base, "tipo": "bastidor", "formato": "story", "situacao": "em_producao"}) == "pronta"
    assert cor({**base, "tipo": "bastidor", "formato": "imagem", "situacao": "cancelada"}) == "planejada"


def test_previa_do_csv_compara_com_a_peca_mais_antiga_do_dia(pagina, limpo, tmp_path):
    """Com duas peças no dia, o banco casa a linha com a MAIS ANTIGA (menor id): a prévia também (antes, a última lida)."""
    dia = "2027-03-03"                                                          # quarta-feira
    velha = peca_db(limpo, dia, "educativo", "imagem", assunto="Checklist do mês")
    nova = peca_db(limpo, dia, "bastidor", "foto", assunto="Outra peça do dia")
    mudar_situacao(limpo, nova, "em_producao")
    assert velha < nova
    arquivo = csv_pauta(tmp_path, [["03/03/2027", "qua", "1", "Educativo", "Imagem 4:5", "Checklist do mês", "", "", ""]])
    entrar_admin(pagina)
    abrir_pauta(pagina)
    pagina.set_input_files("#pauta-csv", arquivo)
    pagina.wait_for_selector("#pauta-previa-resumo")
    assert "1 linha(s): 0 nova(s), 0 alterada(s), 1 igual(is) e 0 mantida(s)" in pagina.inner_text("#pauta-previa-resumo")


def test_acoes_da_peca_que_redesenham_pedem_para_salvar_antes(pagina, pauta):
    """Mudar o dia, Desfazer aprovação e Não publicar neste canal redesenham a peça: com algo não salvo, avisam e não fazem nada."""
    db = pauta
    dia = (date.fromisoformat(semana_de_hoje()) + timedelta(days=9)).isoformat()
    pid = peca_db(db, dia, "educativo", "imagem", assunto="Assunto salvo")
    entrar_admin(pagina)
    abrir_peca(pagina, pid, dia)
    pagina.evaluate("""() => { const c = document.querySelector('#peca-assunto'); c.value = 'Assunto digitado e não salvo';
                                c.dispatchEvent(new Event('input', {bubbles:true})); }""")   # o plano fica num quadro recolhido
    novo = (date.fromisoformat(dia) + timedelta(days=1)).isoformat()
    pagina.fill("#peca-novo-dia", novo)
    limpar_recados(pagina)
    pagina.click("[data-acao=peca-mudar-data]")
    pagina.wait_for_selector("#recado .erro >> text=Há alterações não salvas")
    assert "Assunto" in pagina.inner_text("#recado")
    assert str(db.execute("select data from radar_pauta_pecas where id = %s", (pid,)).fetchone()[0]) == dia
    assert pagina.input_value("#peca-assunto") == "Assunto digitado e não salvo"     # o texto continua na tela
    for acao, el in (("peca-desaprovar", "null"), ("peca-nao-publicar-canal", "{dataset:{canal:'instagram', envio:'1', situacao:'erro'}}")):
        msg = pagina.evaluate(f"""async () => {{ const c0 = window.confirm; let perguntou = false; window.confirm = () => (perguntou = true, false);
            try{{ await PAUTA.acoes["{acao}"]({el}); return "sem aviso" + (perguntou ? " (perguntou)" : ""); }}
            catch(e){{ return e.message; }} finally{{ window.confirm = c0; }} }}""")
        assert msg.startswith("Há alterações não salvas"), (acao, msg)


def test_assinatura_exige_traco_e_nao_grava_duas_vezes(pagina, pauta):
    """Um toque no quadro não é assinatura; o "Assinar e gravar" trava o botão DE ENVIAR (não o "Fechar") e o 2º envio não grava outra."""
    db = pauta
    pessoa = nova_pessoa(db, nome="Carla Exemplo", na_peca="Carla", assinado=None)
    entrar_admin(pagina)
    pagina.evaluate("id => assinarTermo(id)", pessoa)
    pagina.wait_for_selector("#assinar-termo #assinar-quadro")
    pagina.wait_for_timeout(150)
    pagina.fill("#assinar-cpf", "11144477735")
    cx = pagina.locator("#assinar-quadro").bounding_box()
    pagina.mouse.click(cx["x"] + 60, cx["y"] + 60)                              # um toque só
    pagina.click("#assinar-gravar")
    pagina.wait_for_selector("#assinar-termo .erro-assinatura:not([hidden])")
    assert "Assine no quadro" in pagina.inner_text("#assinar-termo .erro-assinatura")
    pagina.mouse.move(cx["x"] + 30, cx["y"] + 60); pagina.mouse.down()
    pagina.mouse.move(cx["x"] + 120, cx["y"] + 110); pagina.mouse.move(cx["x"] + 220, cx["y"] + 70); pagina.mouse.up()
    limpar_recados(pagina)
    travas = pagina.evaluate("""() => { const f = document.querySelector('#assinar-termo form');
        f.requestSubmit();
        const r = {enviar:document.querySelector('#assinar-gravar').disabled,
                   fechar:document.querySelector('#assinar-termo .barra-previa [data-cancelar]').disabled};
        f.requestSubmit();                                                        // o 2º toque, com o 1º ainda gravando
        return r; }""")
    assert travas == {"enviar": True, "fechar": False}
    pagina.wait_for_selector("#recado >> text=Termo assinado e guardado.")
    pagina.wait_for_timeout(400)
    assert db.execute("select count(*) from radar_pessoas_termos where pessoa_id = %s", (pessoa,)).fetchone()[0] == 1


# ------------------------------------------------------------------------------------------------ Vídeo
# o teleprompter com um gravador de mentira: o stop() deixa o estado "inactive" NA HORA e o onstop chega depois (como o de verdade)
GRAVADOR_FALSO = """{
  window.__gravadores = 0;
  window.MediaRecorder = class { constructor(){ window.__gravadores++; this.state = "inactive"; this.mimeType = "video/webm"; }
    start(){ this.state = "recording"; }
    stop(){ this.state = "inactive"; setTimeout(() => { this.ondataavailable?.({data:new Blob(["tomada"])}); this.onstop?.(); }, 300); } };
  const c = document.createElement("canvas"); c.width = 108; c.height = 192; c.getContext("2d").fillRect(0, 0, 108, 192);
  window.__fluxo = c.captureStream(5);
  TELE = {pid:987, veloc:40, letra:44, y:0, rolando:false, tomadas:0, gravador:null, fluxo:window.__fluxo, pedacos:[], inicioMs:0,
          url:null, cancelando:false, micId:"", recorte:null, esperaAte:0}; }
"""


def test_teleprompter_toque_duplo_no_parar_nao_perde_a_tomada(pagina):
    entrar_admin(pagina)
    r = pagina.evaluate("""async () => {""" + GRAVADOR_FALSO + """
      await VIDEO.acoes["tele-gravar"]();                                        // começa
      const a = VIDEO.acoes["tele-gravar"](), b = VIDEO.acoes["tele-gravar"]();  // "Parar e guardar" com toque duplo
      await Promise.all([a, b]);
      return {gravadores:window.__gravadores, clipes:clipesDe(987).map(c => c.nome), gravando:!!TELE.gravador}; }""")
    assert r == {"gravadores": 1, "clipes": ["teleprompter-1.webm"], "gravando": False}


def test_teleprompter_fechar_gravando_ou_parando_guarda_a_tomada(pagina):
    entrar_admin(pagina)
    r = pagina.evaluate("""async () => {""" + GRAVADOR_FALSO + """
      await VIDEO.acoes["tele-gravar"]();
      const parando = VIDEO.acoes["tele-gravar"]();                              // "Parar e guardar"...
      await VIDEO.acoes["tele-fechar"]();                                        // ...e "Fechar" antes de terminar
      await parando;
      const um = {tele:TELE, clipes:clipesDe(987).length, camera:window.__fluxo.getTracks().map(t => t.readyState)};
      // fechar no MEIO da gravação também guarda a tomada (e desliga a câmera)
      """ + GRAVADOR_FALSO + """
      await VIDEO.acoes["tele-gravar"]();
      await VIDEO.acoes["tele-fechar"]();
      return [um, {tele:TELE, clipes:clipesDe(987).length, camera:window.__fluxo.getTracks().map(t => t.readyState)}]; }""")
    assert r == [{"tele": None, "clipes": 1, "camera": ["ended"]}, {"tele": None, "clipes": 2, "camera": ["ended"]}]


def test_teleprompter_fechado_durante_a_permissao_solta_a_camera(pagina):
    """Fechar (ou abrir de novo) enquanto o aparelho pede a permissão da câmera não deixa a câmera ligada."""
    entrar_admin(pagina)
    r = pagina.evaluate("""async () => {
      document.body.insertAdjacentHTML("beforeend", '<textarea id="vaba-avulso-fala">Olá, este é um teste do teleprompter.</textarea>');
      const fluxos = [];
      navigator.mediaDevices.getUserMedia = () => new Promise(ok => setTimeout(() => {
        const c = document.createElement("canvas"); c.width = 108; c.height = 192; c.getContext("2d").fillRect(0, 0, 108, 192);
        const s = c.captureStream(5); fluxos.push(s); ok(s); }, 300));
      const espera = ms => new Promise(ok => setTimeout(ok, ms));
      const a = abrirTeleprompter(0); await espera(50);
      await fecharTeleprompter(); await a;
      const fechado = {tele:TELE, camera:fluxos.map(s => s.getTracks()[0].readyState)};
      const b = abrirTeleprompter(0); await espera(20); const c = abrirTeleprompter(0);   // toque duplo em "Gravar pelo navegador"
      await Promise.all([b, c]);
      const duplo = {janelas:document.querySelectorAll("#teleprompter").length, camera:fluxos.slice(1).map(s => s.getTracks()[0].readyState),
                     noAr:TELE.fluxo === fluxos[2]};
      await fecharTeleprompter();
      return [fechado, duplo, fluxos.map(s => s.getTracks()[0].readyState)]; }""")
    assert r == [{"tele": None, "camera": ["ended"]}, {"janelas": 1, "camera": ["ended", "live"], "noAr": True}, ["ended", "ended", "ended"]]


def test_legenda_do_reel_aceita_o_bloco_apagado_pelo_admin(pagina):
    """ajustesDaTela (o "Montar de novo" do reel) usa o mesmo critério da aba Vídeo: o administrador pode excluir o bloco."""
    entrar_admin(pagina)
    r = pagina.evaluate("""() => {
      document.body.insertAdjacentHTML("beforeend", `<div id="video-reel"><label for="leg-x">Bloco 1 · 0–2 s</label>
        <textarea id="leg-x" class="video-legenda-texto" data-original="Olá pessoal" data-u="3" data-n="2" data-bloco="0"></textarea></div>`);
      try{ return ajustesDaTela({ajustes:{}, relatorio:{}, fala_roteiro:[]}).legenda; }catch(e){ return e.message; }
      finally{ document.querySelector("#video-reel").remove(); } }""")
    assert r == [["3:2", ""]]


def test_polir_solta_o_link_local_ao_terminar(pagina):
    """O link local (blob:) do original só serve à pré-visualização: terminado o polimento (pronto ou erro), é solto. Sem a duração
    legível, vai 60 s (a radar-polir recusa a duração vazia)."""
    entrar_admin(pagina)
    r = pagina.evaluate("""async () => {
      const soltos = [], r0 = URL.revokeObjectURL.bind(URL), f0 = window.fetch;
      URL.revokeObjectURL = u => { soltos.push(u); r0(u); };
      let n = 0;
      funcaoPolir = async acao => { if(++n > 2) throw new ErroApi("Falhou de mentira.");
        return acao === "preparar" ? {id:"x", envio:{url:"/nada"}} : {video_url:"blob:nada", srt:""}; };
      window.fetch = async () => ({ok:true, status:200});
      try{
        await escolherPolir({files:[new File(["a"], "a.mp4", {type:"video/mp4"}), new File(["b"], "b.mp4", {type:"video/mp4"})], value:""});
        const fila = estadoPolir().fila, urls = fila.map(it => it.url), durs = fila.map(it => it.dur);
        await polirTodos();
        return {durs, situacoes:fila.map(it => it.situacao), soltos:urls.every(u => soltos.includes(u)), restam:fila.map(it => it.url)};
      }finally{ URL.revokeObjectURL = r0; window.fetch = f0; } }""")
    assert r == {"durs": [60, 60], "situacoes": ["pronto", "erro"], "soltos": True, "restam": ["", ""]}
