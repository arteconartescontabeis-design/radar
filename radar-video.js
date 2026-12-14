"use strict";
/* ====================================================================
   RADAR ARTECON — corretor de vídeo dos reels (v0.22.0)
   Na peça "reel" da Pauta: a fala para conferência (extrairFala: a mesma regra de robo/video/alinhar.py, extrair_fala), o envio de 1
   a 12 clipes direto do navegador ao bucket PRIVADO radar-videos (TUS retomável, com o token de envio de um caminho só que a função
   radar-video entrega no cabeçalho x-signature; nada passa por servidor), a situação (de 20 em 20 s enquanto o robô trabalha; para com
   a aba oculta), o relatório (parcial e final), a prévia (links de 600 s, prazo fixo na função), os ajustes do administrador ("Manter
   este trecho", "A transcrição errou (vale o roteiro)", o editor de legenda com as recusas do robô, legenda compacta, sem o gancho e
   refazer a cartela; o áudio nunca muda), "Tentar de novo", "Conferir com o roteiro novo", "Descartar", o "Apaguei do celular" e, na
   peça aprovada à mão, "Baixar o vídeo aprovado" (link de 300 s). A aprovação do reel (radar-pauta.js) pega daqui o sha256 do vídeo que
   o administrador abriu na prévia (videoParaAprovar) e a conferência dos termos de publicidade na fala transcrita (conferenciaDoVideo).
   Carregado ANTES do script principal, depois do radar-pauta.js (index.html): aqui só há declarações e o objeto VIDEO ({acoes, forms,
   navegacao}), que o script principal junta aos dele. Nada roda no carregamento. Quem trava de verdade é o banco (radar_video_*) e a
   função radar-video: a tela ajuda, mostra e confere antes de mandar. Tudo o que vem do relatório (a fala, o roteiro, os nomes dos
   arquivos) é escapado (h()); nenhum link, token ou nome vai para o console nem para o localStorage (lá fica só o endereço do envio
   retomável, bruto/<id>/<n>, sem nome).
   v0.28.0: o(a) sócio(a) da Artecon (Pauta → Pessoas e termos) não precisa do termo do corretor: o aviso "sem o termo novo" não aparece
   para ele(a); as quatro declarações do envio continuam obrigatórias para todos.
   v0.29.0: só a versão e o recado do banco (o setup da v0.29.0); o lembrete "vídeo do reel para conferir" é do banco e do robô dos
   lembretes (robo/radar_lembretes.py).
   v0.30.0: só a versão e o recado do banco (o setup da v0.30.0).
   v0.31.0: só a versão e o recado do banco (o setup da v0.31.0); a versão traz as fontes oficiais que faltavam (robô).
   v0.33.0: a aba Vídeo (o editor do vídeo corrigido: cortes, legenda, estilo, gancho, cartela e capa), os cortes por padrão
   (muletas, repetições e voz entre palavras), a meta de duração (90 s; o teto é o reel de 15 min do Instagram) e o recado do banco
   (o setup então em uso).
   v0.36.0: a correção avulsa — analisar e corrigir um vídeo SEM criar uma peça na Pauta (pedido do dono de 18/10). Na aba Vídeo:
   "Corrigir um vídeo avulso" (título próprio, a fala para conferência colada direto, quem aparece escolhida ali, a mesma cartela,
   as mesmas 4 declarações e a mesma cota) e a lista das correções avulsas. O avulso segue o MESMO caminho do reel (envio TUS,
   robô, relatório, ajustes, editor, prévia); o que muda: não passa pela aprovação da peça e NUNCA é publicado pelo Radar — o
   administrador baixa o vídeo pronto (registrado) e "Conferir com o roteiro novo" não existe (a fala É o roteiro). Banco: o setup
   então em uso (radar_video_criar_avulso, radar_video_baixar_avulso; peca_id opcional + titulo em radar_videos).
   v0.40.0 (a melhoria "v0.37" da proposta): o corretor entende paráfrase e diz o que faltou — o robô ganha o juiz de sentido
   (robo/video/juiz.py, IA Central): a divergência de TERMO em que a pessoa quis dizer o mesmo deixa de pedir regravação sozinha, e
   cada divergência julgada chega com o motivo em português (relatorio.divergencias[].veredito/juiz e relatorio.veredito.resumo).
   Na tela: o resumo do juiz, o motivo em cada divergência e o botão "Aceitar (quis dizer o mesmo)" (radar_video_aceitar: o banco
   decide a situação de novo NA HORA, sem montar de novo — o avulso pronto já libera o Baixar). Avisos novos de arquivo fraco na
   chegada: resolucao_baixa (o WhatsApp comprime) e ruido_alto. Banco: a função radar_video_aceitar e a chave ajustes.aceitas
   (ajustes_falta/ajustar/concluir/reconferir). O robô honra as aceitas e carrega o veredito no parcial e no final.
   v0.44.0: o TELEPROMPTER com gravação pelo navegador — na peça de reel (e no avulso), o botão "Gravar pelo navegador
   (teleprompter)" abre o roteiro rolando em letras grandes (tamanho, velocidade e espelho ajustáveis) com a câmera do aparelho;
   a gravação (MediaRecorder) entra na LISTA DE CLIPES como um arquivo normal — o envio TUS, o robô (sondagem endurecida, agora
   também para o WEBM do navegador), a cota, os termos e as 4 declarações são os de sempre, e nada sobe até a pessoa ENVIAR.
   O WEBM do Chrome/Android sai sem a duração escrita e consertarDuracaoWebm a escreve (Segment → Info → Duration) antes de
   entrar na lista; o Safari grava MP4, que já entrava. Banco: radar_video_criar e radar_video_criar_avulso aceitam 'video/webm'
   (setup v0.44.0); função radar-video v0.44.0 (a lista TIPOS). As letras grandes do aplicativo ficam no index.html.
   ==================================================================== */
const VIDEO_VERSAO = "0.166.0";        // igual à VERSAO do index.html; diferente, um dos dois ficou guardado no navegador (Ctrl+F5)
const VIDEO_PEDACO = 6 * 1024 * 1024;                 // TUS do Supabase: pedaços de 6 MiB (“must be set to 6MB”), o último menor
const VIDEO_MAX_CLIPES = 12, VIDEO_MAX_BYTES = 500 * 1024 * 1024, VIDEO_MAX_SEGUNDOS = 960;   // v0.33.0: o Instagram aceita reel de 15 min pela API; 960 s dão folga
// o envio retomável: o caminho com o token assinado (a rota "/sign" do Storage confere o x-signature, sem sessão); o segundo é a reserva
// do desenho (a documentação manda o x-signature no envio retomável sem dizer a rota): o teste real 3 confirma qual vale
const TUS_CAMINHOS = ["/storage/v1/upload/resumable/sign", "/storage/v1/upload/resumable"];
let VIDEO_INTERVALO = 20000;          // a situação, enquanto na fila ou com o robô (os testes encurtam)
let VIDEO_ESPERAS = [1000, 3000, 9000, 20000];        // novas tentativas de um pedaço que não foi (rede ruim): depois, “Continuar o envio”
const VIDEO_TEMPO_PEDACO = 180000;    // um pedaço de 6 MiB em até 3 min (35 KB/s)
const SITUACOES_VIDEO = {aguardando_envio:"Envio não terminado", na_fila:"Na fila do corretor", processando:"O corretor está trabalhando",
  pronto:"Vídeo corrigido pronto", regravar:"Precisa regravar", erro:"O corretor parou", substituido:"Substituído", descartado:"Descartado"};
const TIPO_SELO_VIDEO = {aguardando_envio:"alerta", na_fila:"neutro", processando:"neutro", pronto:"ok", regravar:"erro", erro:"erro"};
const DECLARACOES_VIDEO = [["so_marcadas", "No vídeo só aparecem as pessoas marcadas"], ["sem_fundo", "Sem tela, documento ou cliente ao fundo"],
  ["so_voz", "Só a voz: sem música, rádio ou TV"], ["fala_confere", "A fala para conferência é o que foi gravado"]];
const RECADO_GRAVAR = "Grave em 1080p, 30 quadros por segundo, Vídeo HDR desligado, na vertical. Grave por bloco; apague as tomadas ruins e envie as boas na ordem. Não edite antes de enviar; sem música, rádio ou TV ao fundo.";
const AVISO_FORMATO_FALA = "Formato não reconhecido: confira a fala para conferência; se estiver errada, deixe no roteiro só o que vai ser falado (ou a tabela Tempo | Fala | Texto na tela).";
const AVISO_NAO_FECHE = "Não feche nem bloqueie a tela até 100%.";
// os códigos do robô (robo/video) e do banco (radar_video_falhar), em português; o que não estiver aqui aparece com o código
const ERROS_VIDEO = {
  formato:"um dos clipes não é MP4 ou MOV de câmera nem gravação do navegador (ou não tem imagem, ou está sem a duração): envie os arquivos originais do celular ou grave de novo pelo teleprompter",
  sem_audio:"um dos clipes está sem som: grave de novo com o microfone ligado",
  deitado:"um dos clipes está deitado (horizontal): grave na vertical",
  longo_demais:"os clipes somam mais de 16 minutos (960 s): envie só as tomadas boas",
  arquivo_grande:"um clipe chegou maior que o declarado: envie a gravação de novo",
  sem_fala:"nenhuma fala foi encontrada nos clipes: confira o som e grave de novo",
  cartela_nao_cabe:"a cartela final não coube: encurte a identificação (Configurações → Assinatura), o nome na peça de quem fala (Pauta → Pessoas e termos) ou o texto extra (Configurações → Corretor de vídeo) e use Tentar de novo (a cartela é refeita com o que estiver lá; o texto extra próprio deste vídeo, escolhido na aba Vídeo, sai e volta o das Configurações: um mais curto se escolhe de novo na aba Vídeo, com o vídeo pronto)",
  conferencia_falhou:"o vídeo montado não passou na conferência final: tente de novo; se repetir, avise o administrador",
  transcricao_ocupada:"Transcrição ocupada; tente de novo (a Azure gratuita atende um pedido por vez e é dividida com a Agenda)",
  azure_cota:"A cota grátis da Azure do mês acabou (5 h, divididas com a Agenda) ou a assinatura parou",
  azure_chave:"Chave da Azure recusada: o administrador confere o segredo AZURE_FALA_CHAVE no repositório privado radar-video",
  azure_fora:"a Azure não respondeu: tente de novo em alguns minutos",
  azure_erro:"a Azure recusou o pedido de transcrição: tente de novo; se repetir, avise o administrador",
  azure_sem_chave:"falta o segredo AZURE_FALA_CHAVE (ou AZURE_FALA_REGIAO) no repositório privado radar-video",
  azure_config:"a configuração da transcrição no repositório privado radar-video está errada (AZURE_FALA_MODO, AZURE_FALA_REGIAO ou AZURE_FALA_ENDPOINT)",
  azure_sem_sdk:"o robô ficou sem o Speech SDK da Azure: o administrador confere o workflow do repositório privado",
  cota_radar:"Limite de minutos do Radar no mês (Configurações → Corretor de vídeo → limite_min_mes)",
  termo:"uma pessoa da peça não pode mais aparecer no vídeo (termo revogado ou vencido, pessoa inativa ou menor de idade, ou quem fala desmarcada da peça, ou a marca de sócio(a) tirada sem os termos): confira em Pauta → Pessoas e termos e depois use Tentar de novo",
  robo_nao_pegou:"o robô não pegou o pedido depois de 3 acionamentos da reserva: o administrador confere no repositório privado radar-video o segredo RADAR_VIDEO_ROBO_CHAVE e as variáveis RADAR_VIDEO_URL e RADAR_VIDEO_COMMIT (e, no Supabase, o segredo RADAR_VIDEO_GITHUB_TOKEN); depois, Tentar de novo",
  robo_chave:"o robô foi recusado pela função radar-video: o administrador confere o segredo RADAR_VIDEO_ROBO_CHAVE do repositório privado (cópia do Vault radar_video_robo)",
  robo_sem_chave:"falta o segredo RADAR_VIDEO_ROBO_CHAVE no repositório privado radar-video",
  robo_config:"a configuração do repositório privado radar-video está errada (RADAR_VIDEO_URL ou RADAR_VIDEO_COMMIT)",
  github:"o robô parou antes de terminar (ele tenta de novo sozinho; depois de 3 vezes, use Tentar de novo)",
  tempo_esgotado:"o robô passou do tempo: tente de novo",
  storage:"o armazenamento não respondeu: tente de novo", rede:"falha de rede no robô: tente de novo",
  limite_armazenamento:"o vídeo corrigido passou do limite de tamanho de arquivo do armazenamento (no plano Free do Supabase, 50 MB por arquivo): grave um reel mais curto e envie de novo; no plano Pro, o administrador sobe o limite em Supabase → Storage → Settings e usa Tentar de novo",
  ffmpeg_falhou:"a montagem do vídeo falhou: tente de novo; se repetir, avise o administrador",
  ffmpeg_tempo:"a montagem do vídeo passou do tempo: tente de novo", medida_falhou:"a medida do som falhou: tente de novo",
  // v0.33.0: a aba Vídeo
  robo_desatualizado:"o robô do repositório privado ainda está no commit antigo e não aplica as mudanças da aba Vídeo: o administrador troca a variável RADAR_VIDEO_COMMIT do repositório radar-video pelo commit desta versão (LEIAME) e usa Tentar de novo",
  edicao_curta:"os cortes da aba Vídeo deixaram menos de 2 s de fala: desfaça os cortes do editor e monte de novo",
  // v0.164.0: o reel no molde
  molde_texto:"um texto do molde não coube no modelo escolhido, nem na letra mínima: encurte o texto do trecho (ou troque o modelo) e monte de novo",
  navegador_ausente:"o robô não encontrou o navegador que desenha o molde: avise o responsável pelo robô (ou monte sem o molde)",
  navegador_falhou:"o navegador que desenha o molde parou no meio: use “Tentar de novo”; se repetir, monte sem o molde e avise o responsável pelo robô"};
const ERRO_INTERNO_VIDEO = "erro interno do corretor: tente de novo; se repetir, avise o administrador";
const AVISOS_VIDEO = {
  fala_diferente_do_roteiro:"A fala ficou muito diferente do roteiro (menos de 60% do roteiro foi reconhecido): ouça a prévia e confira a fala para conferência.",
  legenda_recusada:"Parte da edição da legenda foi recusada (veja em Legenda).",
  duracao_acima_do_limite:"O vídeo passou do limite de duração das Configurações: a aprovação pede confirmação.",
  relatorio_resumido:"O relatório ficou grande e foi resumido (as divergências estão todas aqui).",
  transcricao_vazia:"A transcrição não reconheceu nenhuma palavra: os cortes foram feitos só pelos silêncios; ouça a prévia antes de aprovar.",
  boletim_pago:"A fala tem frase igual à do boletim pago (ITC): grave de novo com palavras próprias.",
  // v0.164.0: o reel no molde
  molde_longo:"O reel tem mais de 3 minutos de fala: saiu sem o molde (como sempre). Para usar o molde, corte a gravação.",
  molde_cenas_cortadas:"A fala ficou curta para todos os trechos do molde (cada um fica pelo menos 2,5 s na tela): os últimos ficaram de fora.",
  musica_indisponivel:"A música escolhida não pôde ser usada (foi desativada ou o arquivo não confere com o da biblioteca): o reel saiu sem música.",
  gancho_nao_cabe:"O texto do gancho não coube na tela e ficou de fora: encurte o texto do gancho ou marque “Sem o texto do gancho”.",
  lista_resumida:"As listas do relatório ficaram longas e foram resumidas.",
  capa_movida:"A capa escolhida caiu num trecho cortado e foi para o quadro mais perto: confira na aba Vídeo.",
  // v0.40.0: o arquivo fraco na chegada e o juiz de sentido
  resolucao_baixa:"A gravação chegou com resolução baixa (o WhatsApp comprime o vídeo): da próxima vez, envie o arquivo original do celular (cabo, AirDrop ou um drive) para um reel nítido.",
  ruido_alto:"O áudio chegou com muito ruído de fundo: o corretor limpa o que dá, mas fica melhor gravando em lugar silencioso ou com microfone.",
  juiz_indisponivel:"O juiz de sentido (IA) não respondeu nesta rodada: as divergências ficaram sem julgamento (dá para aceitar à mão ou montar de novo)."};
const MOTIVOS_LEGENDA = {bloco_inexistente:"o bloco não existe mais (o vídeo mudou: recarregue a peça)",
  texto_invalido:"texto vazio, com mais de 120 caracteres ou com { } \\ < >",
  numero_de_palavras:"o bloco fica com o mesmo número de palavras (troque palavra por palavra)",
  numero_ou_termo:"número, data, mês ou termo do glossário não muda pela legenda (se a fala está errada, regrave; se a transcrição errou, use “A transcrição errou (vale o roteiro)”)",
  palavra_diferente:"cada palavra nova é a do roteiro ou parecida com a que estava"};
const TIPOS_CORTE = {pausa:"pausa longa encurtada", hesitacao:"hesitação", muleta:"muleta (né, tipo…)", voz_entre_palavras:"voz entre palavras (hesitação ou repetição)",
  repeticao:"repetição", falso_inicio:"falso início", remover:"trecho", editor:"corte da aba Vídeo", editor_fora:"fora do começo ou do fim marcados"};
const TIPOS_DIVERGENCIA = {numero:"número", data:"data", termo:"termo"};
// varredura geral (v0.22.0): + "pessoas" (quem estava marcada no envio): a caixa "A pessoa viu o vídeo final" da aprovação olha para elas
const CAMPOS_VIDEO = "id,peca_id,titulo,versao,situacao,modo,partes,fala_pessoa,pessoas,fala_roteiro,roteiro_hash,cartela_linhas,gancho,ajustes,tentativas," +
  "sha256,bytes,duracao_final,relatorio,erro_codigo,enviado_por,enviado_em,atualizado_em,apagado_aparelho_em,arquivos_apagados";
const VIVAS_VIDEO = "in.(aguardando_envio,na_fila,processando,pronto,regravar,erro)";

/* ------------------------------------------------------------- utilidades */
const estadoVideo = () => (E.video ||= {arquivos:{}});
const objVideo = v => v && typeof v === "object" && !Array.isArray(v) ? v : {};
const listaVideo = v => (Array.isArray(v) ? v : []).filter(x => x && typeof x === "object");
// v0.96.0: as LINHAS da capa são texto, não objeto — listaVideo (que só mantém objetos) as descartava, deixando a capa salva
// "sumir" no editor, a remoção da capa (apagar as linhas) não funcionar e a comparação de mudança da capa ignorar o título
const textosVideo = v => (Array.isArray(v) ? v : []).filter(x => typeof x === "string");
const numVideo = v => { const n = Number(v); return v !== null && v !== "" && Number.isFinite(n) ? n : null; };
const segVideo = (v, casas = 1) => Number(v).toLocaleString("pt-BR", {minimumFractionDigits:0, maximumFractionDigits:casas});
const mbVideo = b => (b / 1024 / 1024).toLocaleString("pt-BR", {maximumFractionDigits:1}) + " MB";
const UUID_VIDEO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const ehJwtVideo = k => /^[\w-]+\.[\w-]+\.[\w-]+$/.test(k);
const lerLocalVideo = k => { try{ return JSON.parse(localStorage.getItem(k) || "null"); }catch(e){ return null; } };
const guardarLocalVideo = (k, v) => { try{ localStorage.setItem(k, JSON.stringify(v)); }catch(e){} };
const apagarLocalVideo = k => { try{ localStorage.removeItem(k); }catch(e){} };
const esperarVideo = ms => new Promise(ok => setTimeout(ok, ms));
// o link assinado que a função devolve: só do armazenamento deste projeto (nunca outro endereço na tela)
const linkVideoOk = u => typeof u === "string" && /^https?:\/\/[!-~]+$/.test(u) && !/["'<>`\\]/.test(u) && u.startsWith(URL_BASE + "/storage/v1/object/sign/radar-videos/");
const confVideo = () => objVideo(CONF_PAUTA.corretor_video);
const limiteDuracaoVideo = () => { const n = numVideo(confVideo().duracao_max_s); return n !== null && n >= 15 && n <= 900 ? n : 90; };   // v0.33.0: a meta (só aviso); o teto da API é 900 s
// o texto de um código do robô ou do relatório: só o que é do mapa (nunca "constructor" ou "__proto__", que o objeto herda)
const deMapaVideo = (m, k) => typeof k === "string" && Object.prototype.hasOwnProperty.call(m, k) ? m[k] : null;
const erroDoVideo = c => deMapaVideo(ERROS_VIDEO, c) || (/^[a-z_]{3,40}$/.test(String(c || "")) ? ERRO_INTERNO_VIDEO + ` (${c})` : ERRO_INTERNO_VIDEO);
// o banco ainda é o da v0.21.0 (sem a tabela do vídeo): a tela diz o que falta em vez do erro cru do PostgREST
const semTabelaDoVideo = e => e.status === 404 || /radar_videos|termo_corretor_em|quer_ver_peca/.test(e.message || "");

/* A função radar-video (o banco confere tudo; a função assina os links com prazo fixo). Os erros conhecidos viram recado claro. */
async function funcaoVideo(acao, extra = {}, tempo = 60000){
  try{ return await pedir("POST", "/functions/v1/radar-video", {corpo:{acao, ...extra}, tempo}); }
  catch(e){
    if(e.status === 404 && /function was not found|not_found/i.test(e.message || ""))
      throw new ErroApi("A função radar-video ainda não foi instalada no Supabase (Edge Functions): o administrador cria a função desta versão (passo a passo no LEIAME).", 404);
    if(e.status === 0) throw new ErroApi("Não foi possível falar com o corretor de vídeo (sem resposta). Confira a internet e tente de novo.", 0);
    if(/invalid jwt|missing authorization/i.test(e.message || "")) throw new ErroApi("O corretor de vídeo recusou a sessão. Saia do Radar, entre de novo e repita.", e.status);
    throw e;
  }
}
/* Aciona o robô (só com pedido na fila; a função tem pausa de 30 s). Nunca lança: o pedido já está na fila e a reserva da agenda aciona. */
async function acionarCorretor(){
  try{ return textoDe((await funcaoVideo("acionar", {}, 30000))?.mensagem); }
  catch(e){ return `O robô não foi acionado agora (${e.message}); o vídeo continua na fila e a reserva da agenda tenta de novo em até 10 minutos.`; }
}

/* ------------------------------------------- a fala para conferência (a mesma regra de alinhar.extrair_fala) */
/* (a) formato do kit: as linhas "… — Fala: X | Na tela: …" (roteiroDoKit, index.html): pega o X; (b) a tabela do plano: a coluna "Fala"
   de cada linha (Tempo | Fala | Texto na tela), sem as aspas; (c) sem marcador: o texto inteiro (a tela avisa). "Na tela", "Tarja",
   "Gancho" e "Chamada final" nunca entram. testes/test_radar_telas.py compara com o Python, roteiro por roteiro. */
const ASPAS_FALA = "\"'“”‘’«»";
const letrasFala = t => String(t ?? "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
const juntarFala = t => String(t).split(/\s+/).filter(Boolean).join(" ");
const cortarFala = t => Array.from(t).slice(0, 6000).join("");                  // radar_videos.fala_roteiro: até 6.000 caracteres
const semAspasFala = c => { c = c.trim(); return c.length >= 2 && ASPAS_FALA.includes(c[0]) && ASPAS_FALA.includes(c[c.length - 1]) ? c.slice(1, -1).trim() : c; };
function extrairFala(roteiro){
  const linhas = String(roteiro ?? "").replace(/\r\n/g, "\n").split("\n");
  const kit = linhas.map(l => /^[^\n]*?\s[—–]\s*Fala:\s*([^\n]+?)(?:\s+\|\s*Na tela:[^\n]*)?$/.exec(l.trim())).filter(Boolean).map(m => m[1]);
  if(kit.length) return {fala:cortarFala(kit.map(juntarFala).join(" ")), formato:"kit"};
  const falas = []; let col = null;
  for(const l of linhas){
    const s = l.trim();
    if(!s.startsWith("|")){ col = null; continue; }
    const cel = s.replace(/^\|+|\|+$/g, "").split("|").map(c => c.trim());
    if(col === null){ const nomes = cel.map(letrasFala); col = nomes.includes("fala") ? nomes.indexOf("fala") : null; continue; }   // o cabeçalho
    if(cel.filter(Boolean).every(c => /^:?-{2,}:?$/.test(c))) continue;                                                                 // |---|---|
    const c = col < cel.length ? semAspasFala(cel[col]) : "";
    if(c) falas.push(juntarFala(c));
  }
  if(falas.length) return {fala:cortarFala(falas.join(" ")), formato:"tabela"};
  return {fala:cortarFala(juntarFala(String(roteiro ?? ""))), formato:"texto"};
}
/* radar_hash_texto (o banco): sha256 do texto com o espaço sem quebra virando espaço, os brancos juntados e sem espaço nas pontas.
   Diferente do roteiro_hash do vídeo: o roteiro mudou depois da gravação. Sem o crypto.subtle (página fora de https), null. */
async function hashTextoVideo(t){
  if(t === null || t === undefined) return null;
  const s = String(t).replace(/\u00a0/g, " ").replace(/[ \t\n\r\f\v]+/g, " ").replace(/^ +| +$/g, "");
  try{ const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join(""); }
  catch(e){ return null; }
}

/* ------------------------------------------------------------- a cartela */
/* As linhas que a tela manda (o banco confere: radar_video_cartela_falta): a identificação legal das Configurações e, se quem fala tem
   registro no CRC (Pauta → Pessoas e termos), a linha dela ("Ana, contadora · CRC-SC 012345/O-9", a mesma da arte: linhaPessoa). O texto
   extra (Configurações → Corretor de vídeo → cartela_extra) o robô acrescenta: a tela só mostra. */
function linhasCartela(pessoa){
  const x = (E.pauta.pessoas || {})[pessoa], linhas = [linhaIdentificacao()].filter(Boolean);
  if(x && ROTULO_CATEGORIA[x.categoria]) linhas.push(linhaPessoa(x));
  return linhas;
}
function htmlCartela(pessoa){
  const linhas = linhasCartela(pessoa), extra = textoDe(confVideo().cartela_extra);
  return `<ul class="video-cartela">${linhas.map(l => `<li>${h(l)}</li>`).join("")}${extra ? `<li class="sub">${h(extra)} <i>(texto extra das Configurações)</i></li>` : ""}</ul>
    ${faltaIdentificacao().length ? `<div class="aviso erro">A cartela leva a identificação legal: falta ${faltaIdentificacao().join(" e ")} em Configurações → Assinatura (o administrador preenche).</div>` : ""}`;
}

/* ---------------------------------------------------------- o bloco na peça */
/* Chamado por telaPeca (radar-pauta.js) na peça reel, para quem edita: lê o vídeo vivo e o envio a caminho da peça e devolve o quadro
   "Corretor de vídeo" (fora do formulário da peça: os campos daqui não contam como mudança da peça). */
/* v0.103.0: a TRILHA DOS 4 PASSOS do reel — uma barra no topo que mostra onde a gravação está e leva a cada parte. É só guia:
   o passo sai do estado que já existe (nada novo no banco) e clicar num passo rola até a parte dele (não pula etapa). */
const PASSOS_REEL = ["Gravar", "Correção", "Ajustar", "Aprovar"];
function passoDoReel(p, v){
  if(p.situacao === "aprovada" || p.situacao === "pronta") return 4;      // pronta: falta aprovar; aprovada: passo concluído
  if(v && v.situacao === "pronto") return 3;                              // vídeo corrigido pronto: ajustar
  if(v && ["na_fila", "processando", "erro", "regravar"].includes(v.situacao)) return 2;   // na correção (ou voltou com erro/regravar)
  return 1;                                                               // sem vídeo, aguardando envio: gravar
}
function htmlBarraPassos(p, v){
  const n = passoDoReel(p, v), fim = p.situacao === "aprovada";
  const estado = s => (s < n || (s === 4 && fim)) ? "feito" : s === n ? "atual" : "";
  const segs = PASSOS_REEL.map((_, i) => `<span class="rp-seg ${estado(i + 1)}"></span>`).join("");
  const bts = PASSOS_REEL.map((rot, i) => { const s = i + 1, e = estado(s);
    return `<button class="rp-btn ${e}" type="button" data-acao="reel-ir-passo" data-passo="${s}" aria-current="${s === n}">
      <span class="rp-n">${e === "feito" ? "✓" : s}</span><span class="rp-t">${rot}</span></button>`; }).join("");
  return `<nav class="reel-passos" id="reel-passos" aria-label="Passos do reel"><div class="rp-barra">${segs}</div><div class="rp-rot">${bts}</div></nav>`;
}
async function blocoVideo(p){
  const ev = estadoVideo();
  if(VIDEO_VERSAO !== VERSAO) return `<div class="aviso erro" id="video-versao">Esta tela (v${h(VERSAO)}) e o arquivo do corretor de vídeo (radar-video.js, v${h(VIDEO_VERSAO)}) são de versões diferentes: um deles ficou guardado no navegador. Aperte Ctrl+F5 (no celular, recarregue a página).</div>`;
  let vivos;
  try{ vivos = await videosDaPeca(p.id); }
  catch(e){ if(semTabelaDoVideo(e)) return `<div class="aviso erro" id="video-sem-banco">O corretor de vídeo precisa do banco da v0.32.0 (ou mais nova): o administrador roda o <b>sql/radar-setup-v0.50.0.sql</b> (Supabase → SQL Editor) e recarrega esta página.</div>`; throw e; }
  if(ev.peca !== p.id){ ev.nova = false; ev.previa = null; ev.visto = null; }
  ev.peca = p.id;
  ev.pecaDados = {id:p.id, data:p.data, situacao:p.situacao, roteiro:p.roteiro || "", chamada:p.chamada || "", pessoas:p.pessoas || [],
    aprovado_modo:p.aprovado_modo, assunto:p.assunto || "", tipo:p.tipo || ""};   // v0.78.0: o assunto e o tipo alimentam a capa-arte
  await restaurarTomadas(p.id);                        // v0.74.0: as tomadas guardadas no aparelho voltam à lista
  // quanto o corretor ainda transcreve neste mês (o banco confere de novo no envio, com a duração dos clipes); sem a resposta, nada
  ev.cota = ["planejada", "em_producao", "pronta"].includes(p.situacao) ? await rpc("radar_video_cota", {}).catch(() => null) : null;
  await guardarVideos(vivos);
  return `${htmlBarraPassos(p, ev.atual)}<details class="painel video-reel" id="video-reel" data-peca="${p.id}" open><summary><h2>Corretor de vídeo</h2> <span id="video-selo">${seloVideo(ev.atual || ev.envio)}</span></summary>
    <div id="video-corpo">${corpoVideo()}</div></details>`;
}
/* O vídeo vivo da peça (na fila, com o robô, pronto, para regravar ou com erro) e, ao lado dele, o envio que espera os arquivos: o vivo
   só sai quando os clipes do novo chegam (radar_video_enviado). */
async function videosDaPeca(pid){
  const vivos = await ler("radar_videos", {select:CAMPOS_VIDEO, peca_id:"eq." + pid, situacao:VIVAS_VIDEO, order:"versao.desc", limit:"2"});
  return {atual:vivos.find(x => x.situacao !== "aguardando_envio") || null, envio:vivos.find(x => x.situacao === "aguardando_envio") || null};
}
async function guardarVideos({atual, envio}){
  const ev = estadoVideo(), p = ev.pecaDados, v = atual;
  ev.atual = v; ev.envio = envio;
  const hash = v ? await hashTextoVideo(p.roteiro || "") : null;
  ev.roteiroMudou = !!v && (hash ? hash !== v.roteiro_hash : extrairFala(p.roteiro).fala !== v.fala_roteiro);
  if(ev.previa && (!v || ev.previa.id !== v.id || ev.previa.sha256 !== v.sha256)) ev.previa = null;
  ev.credito = await creditoDoVideo(v);
}
/* v0.166.0: o crédito que a licença da música gravada no vídeo exige na legenda do post (relatorio.molde.musica: a que o robô gravou;
   null sem música, sem crédito ou sem a biblioteca). O banco exige o mesmo texto na aprovação (radar_pauta_problemas). */
async function creditoDoVideo(v){
  const id = objVideo(objVideo(v?.relatorio).molde).musica;
  if(!v || !["pronto", "regravar"].includes(v.situacao) || !Number.isInteger(id) || id < 1) return null;
  const [m] = await ler("radar_musicas", {select:"id,nome,exige_credito,credito", id:"eq." + id}).catch(() => []);
  return m?.exige_credito && textoDe(m.credito) ? {nome:textoDe(m.nome), texto:textoDe(m.credito)} : null;
}
/* o aviso do crédito ao lado das legendas da peça (radar-pauta.js), com o botão que acrescenta o texto no fim de cada legenda */
function htmlCreditoMusica(p, editavel){
  const ev = estadoVideo(), c = ev.peca === p.id ? ev.credito : null; if(!c) return "";
  const falta = ["instagram", "facebook"].filter(k => textoDe(p["legenda_" + k]) && !String(p["legenda_" + k]).includes(c.texto));
  return `<div class="aviso alerta" id="peca-credito-musica">A música do vídeo (“${h(c.nome)}”) tem licença que exige crédito: cada legenda que vai ao ar leva “<b>${h(c.texto)}</b>”. Sem ele, a peça não fica pronta.
    ${editavel ? `<div class="acoes"><button class="btn peq" type="button" data-acao="peca-credito-musica">Acrescentar o crédito da música às legendas</button>
      <span class="sub">${falta.length ? "Falta em: " + falta.map(k => k === "instagram" ? "Instagram" : "Facebook").join(" e ") + " (na legenda salva)." : "As legendas salvas já têm o crédito."}</span></div>` : ""}</div>`;
}
/* Depois de uma ação do corretor: com a peça sem alteração, a tela inteira (a lista do que falta na peça muda junto); com texto não
   salvo na peça, só o quadro do corretor (relido do banco), sem apagar o que foi digitado; se a pessoa saiu da peça (o envio leva
   minutos no celular), nada. */
async function depoisDoVideo(pid){
  if(E.aba !== "pauta" || E.pauta.peca !== pid) return;
  if(!pecaMudou($("form[data-form=peca]"))) return desenhar();
  const ev = estadoVideo();
  if(ev.pecaDados?.id !== pid || !$("#video-reel")) return;
  await guardarVideos(await videosDaPeca(pid));
  if(estadoVideo().peca !== pid) return;
  const c = $("#video-corpo"), s = $("#video-selo");
  if(c) c.innerHTML = corpoVideo();
  if(s) s.innerHTML = seloVideo(ev.atual || ev.envio);
  const b = $("#reel-passos"); if(b && ev.pecaDados) b.outerHTML = htmlBarraPassos(ev.pecaDados, ev.atual);   // v0.103.0: a barra acompanha o corretor (passo 2→3)
  depoisDeDesenharVideo();
}
const seloVideo = v => v ? selo(`${deMapaVideo(SITUACOES_VIDEO, v.situacao) || v.situacao} (gravação ${v.versao})`, deMapaVideo(TIPO_SELO_VIDEO, v.situacao) ?? "neutro") : selo("Sem gravação", "neutro");
/* O miolo do quadro (refeito pela sondagem sem redesenhar a peça) */
function corpoVideo(){
  const ev = estadoVideo(), p = ev.pecaDados, v = ev.atual, envio = ev.envio, adm = ehAdmin();
  if(!p) return "";
  const livre = ["planejada", "em_producao", "pronta"].includes(p.situacao);
  const partes = [];
  if(p.situacao === "aprovada") partes.push(`<div class="aviso info">Peça aprovada${v?.sha256 ? ` com o vídeo da gravação ${v.versao}` : ""}: o vídeo não muda. Para mudar, Desfazer aprovação.</div>`);
  if(p.situacao === "cancelada") partes.push(`<div class="aviso alerta">Peça cancelada: para gravar, Reabrir.</div>`);
  if(v) partes.push(situacaoVideo(v, p, livre, adm));
  const formulario = livre && (!v || ev.nova || !!envio);
  if(formulario || !v) partes.push(blocoFala(p));
  if(formulario) partes.push(formEnvio(p, v, envio));
  else if(livre && v)
    partes.push(`<div class="acoes"><button class="btn sec" type="button" data-acao="video-nova">Enviar nova gravação</button>
      <span class="sub">${h(AVISO_SUBSTITUI)}</span></div>`);
  return partes.join("");
}
const AVISO_SUBSTITUI = "A gravação atual continua valendo até os clipes da nova chegarem ao armazenamento; só então a nova a substitui.";
// quando apagar os clipes do celular: depois do relatório (o envio novo substitui TODOS os clipes: quem apagou cedo regrava tudo por um
// bloco só), e no mesmo dia do envio, como o termo pede
const QUANDO_APAGAR = {
  na_fila:"Guarde os clipes no celular até o relatório (em alguns minutos): se precisar regravar um bloco, os outros vão de novo sem regravar. Depois, apague do celular e da nuvem pessoal, no mesmo dia do envio (o termo pede).",
  pronto:"Vídeo corrigido pronto: apague hoje os clipes do celular e da nuvem pessoal (inclusive da lixeira) e marque aqui; o termo pede no mesmo dia do envio.",
  regravar:"Para enviar de novo, regrave só o bloco errado e mande os outros clipes como estão. Apague todos do celular e da nuvem pessoal no mesmo dia do envio (o termo pede).",
  erro:"Guarde os clipes até o corretor terminar (Tentar de novo) ou até enviar de novo; apague do celular e da nuvem pessoal no mesmo dia do envio (o termo pede)."};
QUANDO_APAGAR.processando = QUANDO_APAGAR.na_fila;
/* A fala para conferência (o que o robô compara) e o recado de como gravar */
function blocoFala(p){
  const {fala, formato} = extrairFala(p.roteiro), n = fala ? fala.split(" ").length : 0;
  return `<div class="video-antes"><h3>Antes de gravar</h3><p class="sub">${h(RECADO_GRAVAR)}</p>
    ${!fala ? `<div class="aviso alerta">Cole o roteiro na peça e salve antes de gravar: a fala para conferência sai dele.</div>`
      : `<details class="video-fala"${formato === "texto" ? " open" : ""}><summary>Fala para conferência (${n} palavra${n === 1 ? "" : "s"}): o que o corretor compara com a gravação</summary>
        <p class="video-fala-texto">${h(fala)}</p></details>
        ${formato === "texto" ? `<div class="aviso alerta" id="video-formato-fala">${h(AVISO_FORMATO_FALA)}</div>` : ""}`}</div>`;
}

/* ------------------------------------------------------------- o envio */
const clipesDe = pid => (estadoVideo().arquivos[pid] ||= []);
/* v0.74.0: as tomadas do teleprompter GUARDADAS NO APARELHO (IndexedDB) — sair da tela, trocar de aplicativo ou
   recarregar a página não perde mais a gravação: ela volta à lista de clipes, para assistir e enviar. Saem do
   aparelho no envio concluído ou no "Tirar"; sem IndexedDB (ou sem espaço), tudo segue como antes, só sem a guarda. */
function tomadasPedido(modo, corpo){
  return new Promise((ok, falha) => {
    const ab = indexedDB.open("radar_tomadas", 1);
    ab.onupgradeneeded = () => { ab.result.createObjectStore("tomadas", {keyPath:"chave"}); };
    ab.onerror = () => falha(ab.error || new Error("sem IndexedDB"));
    ab.onsuccess = () => {
      const db = ab.result;
      try{
        const tx = db.transaction("tomadas", modo), req = corpo(tx.objectStore("tomadas"));
        req.onsuccess = () => { db.close(); ok(req.result); };
        req.onerror = () => { db.close(); falha(req.error); };
      }catch(e){ db.close(); falha(e); }
    };
  });
}
async function guardarTomada(pid, c){
  if(!c) return;
  const chave = `${pid}:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`;
  try{
    await tomadasPedido("readwrite", s => s.put({chave, pid, nome:c.nome, tipo:c.tipo, duracao:c.duracao || 0,
      aviso:c.aviso || "", em:Date.now(), blob:c.arquivo}));
    c.chaveTomada = chave;
  }catch(e){ /* sem espaço ou sem IndexedDB: a tomada só não fica guardada */ }
}
const apagarTomada = chave => chave ? tomadasPedido("readwrite", s => s.delete(chave)).catch(() => {}) : Promise.resolve();
async function apagarTomadasDe(pid){
  try{
    const chaves = ((await tomadasPedido("readonly", s => s.getAll())) || []).filter(t => t.pid === pid).map(t => t.chave);
    if(!chaves.length) return;
    // v0.77.0: todas numa transação só (antes, uma abertura do banco por tomada)
    await tomadasPedido("readwrite", s => { chaves.slice(0, -1).forEach(k => s.delete(k)); return s.delete(chaves.at(-1)); });
  }catch(e){ /* já saíram */ }
}
async function restaurarTomadas(pid){
  const lista = clipesDe(pid);
  if(lista.length) return;
  try{
    const tudo = ((await tomadasPedido("readonly", s => s.getAll())) || []).filter(t => t.pid === pid && t.blob instanceof Blob);
    for(const t of tudo.sort((a, b) => a.em - b.em)){
      const arquivo = new File([t.blob], t.nome || "tomada.webm", {type:t.tipo || t.blob.type || "video/webm"});
      lista.push({arquivo, nome:arquivo.name, bytes:arquivo.size, tipo:tipoClipe(arquivo), duracao:t.duracao || 0,
                  aviso:t.aviso || "", chaveTomada:t.chave});
    }
  }catch(e){ /* sem IndexedDB: nada a restaurar */ }
}
/* v0.78.0: o TÍTULO DA CAPA-ARTE, gerado SOZINHO no envio — a IA Central escreve (radar-ia, ação "capa"); se ela não
   responder, vier fora do formato ou com termo vetado da publicidade, a RESERVA determinística assume (das primeiras
   palavras do assunto). A capa NUNCA trava nem atrasa um envio além do tempo da chamada. */
const CATEGORIA_CAPA = {quem_cuida:"Nossa equipe", data_equipe:"Nossa equipe", captacao:"Artecon", agenda:"Agenda da semana",
  noticia:"Notícia", educativo:"Conteúdo contábil", bastidor:"Bastidores", reel:"Conteúdo contábil"};
// v0.84.0: palavras fracas que não devem FECHAR o título (a última linha sai em amarelo, em destaque): artigos,
// preposições, conjunções e pronomes curtos. "Conheça a equipe que acompanha sua empresa" → termina em "empresa", não "sua".
const PALAVRA_FRACA = new Set("a o e as os um uma uns umas de da do das dos em no na nos nas que e ou se com por para pra sua seu suas seus meu minha nossa nosso ao aos à às".split(" "));
function capaReserva(assunto, tipo){
  const palavras = String(assunto || "").split(/[.!?|]/)[0].replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const linhas = [];
  let atual = "";
  for(const w of palavras){
    const junta = atual ? atual + " " + w : w;
    if(junta.length <= 16) atual = junta;
    else{ if(atual) linhas.push(atual); atual = w.slice(0, 16); if(linhas.length === 2) break; }
  }
  if(atual && linhas.length < 3) linhas.push(atual);
  // v0.84.0: apara as palavras fracas do FIM do título (a última linha sai em amarelo, em destaque): a truncação em 3
  // linhas não deixa o título fechar em "sua", "que", "de"… — some a linha que vira vazia
  while(linhas.length){
    const ws = linhas[linhas.length - 1].split(" ");
    while(ws.length > (linhas.length > 1 ? 0 : 1) && PALAVRA_FRACA.has(ws[ws.length - 1].toLowerCase())) ws.pop();
    if(!ws.length){ linhas.pop(); continue; }
    linhas[linhas.length - 1] = ws.join(" ");
    break;
  }
  return {linhas:linhas.length ? linhas.slice(0, 3) : ["Artecon"],
          categoria:CATEGORIA_CAPA[tipo] || "Conteúdo contábil", subtitulo:"Artecon Artes Contábeis"};
}
/* v0.80.0: o banco recusa { } \ e caracteres de controle no título (RADAR356) — a limpeza aqui garante que a capa
   NUNCA derruba um envio nem um ajuste por causa de um caractere que veio da IA, do assunto ou da digitação */
const capaLimpa = x => String(x ?? "").replace(/[{}\\\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
function capaValida(c){
  const linhas = textosVideo(c?.linhas).map(x => capaLimpa(x).slice(0, 18).trim()).filter(Boolean).slice(0, 3);   // v0.101.0: as linhas são TEXTO (listaVideo, só objetos, devolvia sempre None → o título da IA nunca valia)
  if(!linhas.length) return null;
  const categoria = capaLimpa(c?.categoria).slice(0, 24).trim(), subtitulo = capaLimpa(c?.subtitulo).slice(0, 48).trim();
  const tudo = [...linhas, categoria, subtitulo].join(" ");
  if(termosPublicidade(tudo).trava.length || termosPeca(tudo).length) return null;
  return {linhas, ...(categoria ? {categoria} : {}), ...(subtitulo ? {subtitulo} : {})};
}
// v0.85.0: a primeira frase do roteiro (sem as marcações de tempo/tabela), para a reserva quando o assunto vem vazio —
// o roteiro do reel chega sempre; assim o título nunca cai no genérico "Artecon"
function fraseDoRoteiro(roteiro){
  const linhas = String(roteiro || "").replace(/\r/g, "").split("\n")
    .map(l => l.replace(/^\s*\|.*$/, "").replace(/\b\d+\s*[aà]\s*\d+\s*s\b/gi, "").replace(/[|#>*_]+/g, " ").trim())
    .filter(l => l.split(/\s+/).filter(Boolean).length >= 3 && !/^(gancho|fala|texto na tela|tempo|dura)/i.test(l));
  const frase = (linhas[0] || "").split(/[.!?]/)[0].replace(/\s+/g, " ").trim();
  return frase.split(/\s+/).filter(Boolean).length >= 3 ? frase : "";
}
// v0.90.0: só a limpeza e o recorte da reserva (SEM o veto de termos de publicidade): o texto vem do assunto/roteiro
// da própria peça, que já passaram pela conferência da Pauta. O veto de capaValida é para o que a IA escreve, não para
// a reserva — e estava dando falso positivo em alguns navegadores, derrubando um título legítimo
function capaDaReserva(assunto, tipo){
  const rsv = capaReserva(assunto, tipo);
  const linhas = textosVideo(rsv.linhas).map(x => capaLimpa(x).slice(0, 18).trim()).filter(Boolean).slice(0, 3);   // v0.101.0: texto, não objeto (ver capaValida)
  if(!linhas.length) return null;
  return {linhas, categoria:capaLimpa(rsv.categoria).slice(0, 24).trim() || undefined,
          subtitulo:capaLimpa(rsv.subtitulo).slice(0, 48).trim() || undefined};
}
async function capaParaEnvio(roteiro, assunto, tipo){
  const generico = new Set(Object.values(CATEGORIA_CAPA).map(x => x.toLowerCase()));   // "conteúdo contábil", "nossa equipe"…
  try{
    const r = await pedir("POST", "/functions/v1/radar-ia", {corpo:{acao:"capa", roteiro:String(roteiro || ""), assunto:String(assunto || "")}, tempo:25000});
    const v = capaValida(r);                                 // o VETO de termos vale para o texto da IA
    // v0.91.0: só aceita o título da IA se tiver 2+ linhas e não for só o nome genérico da categoria (o modelo às vezes
    // devolve "Conteúdo contábil" como título); senão, cai na reserva do conteúdo da peça
    if(v && v.linhas.length >= 2 && !generico.has(v.linhas.join(" ").toLowerCase())){ return v; }   // v0.99.0: sem _fonte — o banco recusa capa com chave fora de linhas/categoria/subtitulo
  }catch(e){ /* a IA fora do ar ou no limite: a reserva assume */ }
  // reserva do assunto; se vier vazio, da primeira frase do roteiro; só então o último recurso
  // v0.102.0: o assunto (o "Plano") NÃO passa pela conferência de termos da Pauta (só o roteiro e as legendas passam), então
  // um assunto com termo vetado da publicidade contábil (superlativo, promessa) não pode virar o título da capa, que vai ao ar
  // gravado no vídeo. Se o assunto tropeçar no veto, cai na frase do roteiro (que é conferida). O veto aqui é sobre o texto-fonte
  // inteiro; a capaDaReserva segue SEM veto interno (o falso-positivo da v0.90.0 era no recorte curto de ≤18 caracteres).
  let base = (assunto && assunto.trim()) ? assunto.trim() : "";
  if(base && (termosPublicidade(base).trava.length || termosPeca(base).length)) base = "";
  if(!base) base = fraseDoRoteiro(roteiro);
  const res = capaDaReserva(base, tipo);
  if(res){ return res; }
  // v0.92.0: montagem INLINE, sem funções intermediárias (à prova de qualquer quirk de navegador): as primeiras palavras
  // do assunto/roteiro em 1 a 3 linhas de até 16 caracteres
  const palavras = String(base || "").replace(/[{}\\]/g, " ").split(/\s+/).filter(Boolean).slice(0, 10);
  if(palavras.length){
    const linhas = []; let atual = "";
    for(const w of palavras){
      const junta = atual ? atual + " " + w : w;
      if(junta.length <= 16) atual = junta;
      else{ if(atual) linhas.push(atual); atual = w.slice(0, 16); if(linhas.length === 3) break; }
    }
    if(atual && linhas.length < 3) linhas.push(atual);
    if(linhas.length) return {linhas:linhas.slice(0, 3), categoria:CATEGORIA_CAPA[tipo] || "Conteúdo contábil"};
  }
  return {linhas:[CATEGORIA_CAPA[tipo] || "Artecon"]};
}
// o tipo que o banco aceita: MP4 ou MOV (o iPhone manda "video/quicktime"; sem tipo, pela extensão);
// v0.44.0: + o WEBM da gravação do teleprompter pelo navegador (o MediaRecorder do Chrome/Android; o do Safari grava MP4)
const tipoClipe = a => /^video\/(mp4|quicktime|webm)$/.test(String(a.type).split(";")[0]) ? String(a.type).split(";")[0]
  : /\.(mp4|m4v)$/i.test(a.name) ? "video/mp4" : /\.mov$/i.test(a.name) ? "video/quicktime" : /\.webm$/i.test(a.name) ? "video/webm" : "";
/* v: o vídeo vivo da peça (a gravação nova o substitui quando os clipes chegam); envio: o que espera os arquivos ("Continuar o envio") */
function formEnvio(p, v, envio){
  const lista = clipesDe(p.id), pessoas = p.pessoas.map(id => (E.pauta.pessoas || {})[id]).filter(Boolean);
  const pr = estadoVideo().progresso;
  if(pr && pr.peca === p.id) return blocoProgresso(pr);
  const vivo = v ? `<p class="sub">${h(AVISO_SUBSTITUI)}</p>` : "";
  // só quem começou o envio (ou o administrador) continua (radar_video_para_envio): para os outros, o aviso e o descartar
  if(envio && envio.enviado_por !== E.sessao?.user?.id && !ehAdmin()) return `<div class="video-envio" id="video-envio"><h3>Envio não terminado</h3>
      <div class="aviso alerta" id="video-envio-outro">O envio da gravação ${h(envio.versao)} foi começado por outra pessoa e não terminou: só ela (ou o administrador) continua. Você pode descartar este envio e enviar de novo.</div>${vivo}
      <div class="acoes"><button class="btn perigo" type="button" data-acao="video-descartar" data-id="${h(envio.id)}">Descartar este envio</button></div></div>`;
  if(envio) return `<div class="video-envio" id="video-envio"><h3>Continuar o envio</h3>
      <div class="aviso alerta">O envio da gravação ${h(envio.versao)} não terminou (${listaVideo(envio.partes).length} clipe(s)). ${lista.length === listaVideo(envio.partes).length ? "Os arquivos ainda estão nesta tela:" : "Escolha de novo os MESMOS arquivos, na mesma ordem:"} o envio continua de onde parou.</div>${vivo}
      ${campoClipes(p)}<div id="video-clipes">${listaClipes(p.id, listaVideo(envio.partes))}</div>
      <p class="sub">${h(AVISO_NAO_FECHE)}</p>
      <div class="acoes"><button class="btn verde" type="button" data-acao="video-continuar" data-id="${h(envio.id)}">Continuar o envio</button>
        <button class="btn perigo" type="button" data-acao="video-descartar" data-id="${h(envio.id)}">Descartar este envio</button></div></div>`;
  const quem = estadoVideo().quem?.[p.id] ?? (pessoas.length === 1 ? pessoas[0].id : "");
  // v0.28.0: sócio(a) da Artecon (maior de idade) não precisa do termo novo (o banco também dispensa: radar_video_pessoa_falta)
  const falta = pessoas.map(x => [x, x.menor ? "menor de idade: o corretor não aceita nesta versão" : !x.socio && !x.termo_corretor_em ? "sem o termo novo, que cita o corretor de vídeo" : !x.ativo ? "inativa" : ""]).filter(([, m]) => m);
  return `<div class="video-envio" id="video-envio"><h3>${v ? "Enviar nova gravação" : "Enviar a gravação"}</h3>
    ${!pessoas.length ? `<div class="aviso alerta">Marque em Quem aparece (e salve) a pessoa que fala no vídeo.</div>` : ""}
    ${falta.length ? `<div class="aviso alerta" id="video-pessoas-falta"><b>Antes de gravar, em Pauta → Pessoas e termos:</b><ul class="pauta-erros">${falta.map(([x, m]) => `<li>${h(x.nome_na_peca)}: ${h(m)}</li>`).join("")}</ul></div>` : ""}
    ${campoClipes(p)}<div id="video-clipes">${listaClipes(p.id)}</div>${linhaCotaVideo()}
    <div class="grade"><div><label for="video-quem">Quem fala</label><select id="video-quem">${pessoas.length > 1 ? `<option value="">Escolha</option>` : ""}${pessoas.map(x =>
      `<option value="${x.id}"${String(x.id) === String(quem) ? " selected" : ""}>${h(x.nome_na_peca)}</option>`).join("")}</select></div></div>
    <label>Cartela final (a identificação legal${pessoas.some(x => ROTULO_CATEGORIA[x.categoria]) ? " e a linha de quem fala, se tem registro no CRC" : ""})</label><div id="video-cartela">${htmlCartela(quem)}</div>
    ${textoDe(p.chamada) ? `<label class="video-check"><input type="checkbox" id="video-gancho"> Texto do gancho de 0 a 3 s: “${h(p.chamada)}”</label>` : `<p class="sub">Sem texto do gancho (o campo “Texto do gancho” da peça está vazio).</p>`}
    <fieldset class="checks video-declaracoes"><legend>Declarações (as quatro são obrigatórias)</legend>${DECLARACOES_VIDEO.map(([k, t]) =>
      `<label><input type="checkbox" class="video-declaracao" value="${k}" data-texto="${h(t)}"> ${h(t)}</label>`).join("")}</fieldset>
    <p class="sub"><b>${h(AVISO_NOVO_ENVIO)}</b></p>${vivo}
    <div class="acoes"><button class="btn verde" type="button" data-acao="video-enviar">${v ? "Enviar a nova gravação para correção" : "Enviar para correção (o corretor de vídeo)"}</button>
      ${v ? `<button class="btn sec" type="button" data-acao="video-nova-cancelar">Cancelar</button>` : ""}</div></div>`;
}
const AVISO_NOVO_ENVIO = "Os clipes vão direto para o armazenamento privado do Radar. " + AVISO_NAO_FECHE + " Se a internet cair, o envio continua de onde parou.";
const campoClipes = p => `<label for="video-arquivos">Clipes, na ordem do roteiro (1 a 12, MP4, MOV ou a gravação do navegador, até 500 MB no total)</label>
  <input id="video-arquivos" type="file" multiple accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm" data-video-arquivos="${p.id}">
  <div class="acoes"><button class="btn sec" type="button" data-acao="video-teleprompter" data-id="${p.id}">Gravar pelo navegador (teleprompter)</button></div>
  <div class="aviso info" id="video-dica-captions"><b>Dica (opcional): deixe o vídeo mais firme antes de aprovar.</b> Depois de gravar, você pode passar a tomada por apps de IA — o <b>Captions</b> e o <b>Adobe Podcast</b> (grátis) — que fazem a correção <b>automática</b>: tiram os vícios de fala (“é…/ããh”), cortam as pausas, ajustam o contato visual, melhoram o som (voz de estúdio) e põem legenda. Depois é só enviar o arquivo pronto aqui ao corretor, <b>revisar e aprovar antes de publicar</b>. É só edição — a fala e a imagem continuam reais, sem rótulo de IA.<br><b>Na hora de gravar, para passar mais segurança:</b><ul><li>Olhe <b>na lente</b> da câmera (teleprompter na altura dos olhos).</li><li>Grave <b>em pé</b> e com a <b>luz na sua frente</b>.</li><li>Faça <b>2 ou 3 tomadas</b> e escolha a melhor.</li><li>Respire antes e fale um pouco mais devagar.</li></ul></div>`;
/* Os segundos de transcrição que sobram no mês (radar_video_cota) ou null; a linha que o formulário do envio mostra */
const restaVideo = () => { const c = objVideo(estadoVideo().cota), u = numVideo(c.segundos_mes), l = numVideo(c.limite_s); return u !== null && l !== null ? Math.max(0, l - u) : null; };
const linhaCotaVideo = () => { const c = objVideo(estadoVideo().cota), r = restaVideo(); return r === null ? "" :
  `<p class="sub" id="video-cota">Transcrição do corretor neste mês: ${segVideo(numVideo(c.segundos_mes) / 60)} de ${segVideo(numVideo(c.limite_s) / 60)} minutos usados (restam ${segVideo(r / 60)} min, cerca de ${segVideo(r, 0)} s).</p>`; };
/* A soma das durações que o navegador leu (null se algum clipe não abriu: o robô confere) */
const duracaoClipes = l => l.length && l.every(c => c.duracao) ? l.reduce((s, c) => s + c.duracao, 0) : null;
/* A lista dos clipes escolhidos (reordenável); "partes": as do envio que não terminou (o tamanho de cada uma confere) */
function listaClipes(pid, partes){
  const l = clipesDe(pid);
  if(!l.length) return `<p class="sub">Nenhum clipe escolhido.</p>`;
  const total = l.reduce((s, c) => s + c.bytes, 0), dur = duracaoClipes(l), resta = restaVideo();
  const avisos = [l.length > VIDEO_MAX_CLIPES ? `São ${l.length} clipes: envie no máximo ${VIDEO_MAX_CLIPES}.` : "",
    total > VIDEO_MAX_BYTES ? `Os clipes somam ${mbVideo(total)}: o máximo é 500 MB.` : "",
    dur && dur > VIDEO_MAX_SEGUNDOS ? `Os clipes somam cerca de ${segVideo(dur, 0)} s: o corretor recusa acima de 16 minutos (envie só as tomadas boas).` : "",
    dur && resta !== null && dur > resta ? `Os clipes somam cerca de ${segVideo(dur, 0)} s, e o corretor só pode transcrever mais ${segVideo(resta, 0)} s neste mês: o envio é recusado (grave mais curto, espere o mês que vem ou peça ao administrador a transcrição paga da Azure — segredo AZURE_FALA_MODO “rapido” no repositório privado).` : ""].filter(Boolean);
  return `<ol class="video-clipes">${l.map((c, i) => { const parte = partes?.[i], difere = parte && (parte.bytes !== c.bytes || parte.tipo !== c.tipo);
    return `<li data-i="${i}"><span class="video-clipe-nome"><b>${i + 1}.</b> ${h(c.nome)} · ${mbVideo(c.bytes)}${c.duracao ? ` · ${segVideo(c.duracao)} s` : ""}</span>
      ${!c.tipo ? selo("não é MP4, MOV nem gravação do navegador", "erro") : ""}${c.aviso ? " " + selo(c.aviso, "alerta") : ""}${difere ? " " + selo(`não é o clipe nº ${i + 1} do envio`, "erro") : ""}
      <span class="acoes"><button class="btn peq sec" type="button" data-acao="video-clipe-ver" data-pid="${pid}" data-i="${i}">▶ Assistir</button>
        <button class="btn peq sec" type="button" data-acao="video-clipe-mover" data-i="${i}" data-passo="-1"${i ? "" : " disabled"} aria-label="Subir o clipe ${i + 1}">↑</button>
        <button class="btn peq sec" type="button" data-acao="video-clipe-mover" data-i="${i}" data-passo="1"${i < l.length - 1 ? "" : " disabled"} aria-label="Descer o clipe ${i + 1}">↓</button>
        <button class="btn peq perigo" type="button" data-acao="video-clipe-tirar" data-i="${i}">Tirar</button></span></li>`; }).join("")}</ol>
    <p class="sub">${l.length} clipe(s), ${mbVideo(total)} no total${dur ? `, cerca de ${segVideo(dur, 0)} s` : ""}.${dur && resta !== null && dur <= resta ? ` <span id="video-gasto-cota">Este envio gasta cerca de ${segVideo(dur, 0)} s da transcrição do mês (sobram ${segVideo(Math.max(0, resta - dur), 0)} s).</span>` : ""}</p>
    ${avisos.map(a => `<div class="aviso alerta">${h(a)}</div>`).join("")}`;
}
const redesenharClipes = pid => { const box = $("#video-clipes"); if(box) box.innerHTML = listaClipes(pid, estadoVideo().envio ? listaVideo(estadoVideo().envio.partes) : null); };
/* A duração e a orientação lidas pelo <video> do navegador: SÓ aviso (o HEVC do iPhone não abre em todo navegador; o robô confere). */
const lerMetadadosVideo = arquivo => new Promise(ok => {
  const u = URL.createObjectURL(arquivo), el = document.createElement("video");
  const fim = r => { clearTimeout(relogio); el.removeAttribute("src"); el.load?.(); URL.revokeObjectURL(u); ok(r); };
  const relogio = setTimeout(() => fim(null), 5000);
  el.preload = "metadata"; el.muted = true;
  el.onloadedmetadata = () => fim({duracao:Number.isFinite(el.duration) ? el.duration : null, largura:el.videoWidth, altura:el.videoHeight});
  el.onerror = () => fim(null);
  el.src = u;
});
/* Os arquivos escolhidos entram no fim da lista (o mesmo campo pode ser usado de novo) */
async function escolherClipes(campo){
  const pid = Number(campo.dataset.videoArquivos), novos = [...campo.files]; campo.value = "";
  if(!novos.length || estadoVideo().peca !== pid) return;
  const l = clipesDe(pid);
  for(const a of novos){
    const m = await lerMetadadosVideo(a);
    l.push({arquivo:a, nome:a.name, bytes:a.size, tipo:tipoClipe(a), duracao:m?.duracao || null,
      aviso:!m ? "o navegador não abriu: o robô confere" : m.largura > m.altura ? "parece deitado (horizontal)" : ""});
  }
  redesenharClipes(pid);
  if(l.length > VIDEO_MAX_CLIPES) recado(`São ${l.length} clipes: tire ${l.length - VIDEO_MAX_CLIPES} (no máximo ${VIDEO_MAX_CLIPES}).`, true);
}

/* ------------------------------------------------------------- o teleprompter (v0.44.0) */
/* O roteiro rolando em LETRAS GRANDES enquanto a pessoa grava pelo próprio navegador (de preferência o do celular, em pé: o
   corretor só aceita vídeo na vertical). A gravação (MediaRecorder) entra na lista de clipes como um arquivo normal — o envio,
   o robô e as travas são os de sempre; nada sobe daqui. No Chrome/Android a gravação sai WEBM, e o MediaRecorder não escreve a
   duração no arquivo: consertarDuracaoWebm a escreve (sem ela o robô recusa, de propósito). No Safari/iPhone sai MP4, que já
   entrava. Nenhuma imagem ou som sai do aparelho até a pessoa ENVIAR os clipes, como sempre. */
/* As linhas que rolam: no roteiro do kit, a Fala de cada linha; na tabela do plano, a coluna Fala; sem marcador, as frases. */
function linhasTeleprompter(roteiro){
  const linhas = String(roteiro ?? "").replace(/\r\n/g, "\n").split("\n");
  const kit = linhas.map(l => /^[^\n]*?\s[—–]\s*Fala:\s*([^\n]+?)(?:\s+\|\s*Na tela:[^\n]*)?$/.exec(l.trim())).filter(Boolean).map(m => juntarFala(m[1]));
  if(kit.length) return kit;
  const falas = []; let col = null;
  for(const l of linhas){
    const s = l.trim();
    if(!s.startsWith("|")){ col = null; continue; }
    const cel = s.replace(/^\|+|\|+$/g, "").split("|").map(c => c.trim());
    if(col === null){ const nomes = cel.map(letrasFala); col = nomes.includes("fala") ? nomes.indexOf("fala") : null; continue; }
    if(cel.filter(Boolean).every(c => /^:?-{2,}:?$/.test(c))) continue;
    const c = col < cel.length ? semAspasFala(cel[col]) : "";
    if(c) falas.push(juntarFala(c));
  }
  if(falas.length) return falas;
  return juntarFala(String(roteiro ?? "")).split(/(?<=[.!?…])\s+/).filter(Boolean);
}
/* O WEBM do MediaRecorder sai sem a duração escrita (o navegador não sabe o fim na hora do cabeçalho). Aqui a duração medida
   pelo relógio da gravação entra no lugar certo (Segment → Info → Duration, id 0x4489), sem tocar no resto do arquivo. EBML:
   cada elemento é id (1–4 bytes) + tamanho (VINT de 1–8 bytes) + conteúdo; só o começo do arquivo é lido. Qualquer coisa fora
   do esperado devolve o blob como veio (o robô então recusa com o motivo, como deve). */
function lerVintTele(b, i, ehId){
  if(i >= b.length || !b[i]) return null;
  const n = Math.clz32(b[i]) - 24 + 1;
  if(n < 1 || n > 8 || i + n > b.length) return null;
  let v = ehId ? b[i] : b[i] & (0xff >> n);
  for(let k = 1; k < n; k++) v = v * 256 + b[i + k];
  return {v, n, desconhecido:!ehId && v === Math.pow(2, 7 * n) - 1};
}
async function consertarDuracaoWebm(blob, duracaoMs){
  try{
    const b = new Uint8Array(await blob.slice(0, 65536).arrayBuffer());
    const cab = lerVintTele(b, 0, true);                                        // o cabeçalho EBML (0x1A45DFA3)
    if(!cab || cab.v !== 0x1A45DFA3) return blob;
    const cabTam = lerVintTele(b, cab.n);
    if(!cabTam || cabTam.desconhecido) return blob;
    let i = cab.n + cabTam.n + cabTam.v;
    const seg = lerVintTele(b, i, true);                                        // o Segment (0x18538067), tamanho desconhecido
    if(!seg || seg.v !== 0x18538067) return blob;
    const segTam = lerVintTele(b, i + seg.n);
    if(!segTam) return blob;
    i += seg.n + segTam.n;
    while(i < b.length){                                                        // os filhos do Segment, até o Info (0x1549A966)
      const id = lerVintTele(b, i, true), tam = id && lerVintTele(b, i + id.n);
      if(!id || !tam || tam.desconhecido) return blob;
      const conteudo = i + id.n + tam.n, fim = conteudo + tam.v;
      if(id.v === 0x1549A966){
        if(fim > b.length) return blob;
        let escala = 1e6, j = conteudo, dur = null;
        while(j < fim){                                                         // dentro do Info: TimecodeScale e Duration
          const fid = lerVintTele(b, j, true), ftam = fid && lerVintTele(b, j + fid.n);
          if(!fid || !ftam || ftam.desconhecido) return blob;
          const c = j + fid.n + ftam.n;
          if(fid.v === 0x2AD7B1){ let e = 0; for(let k = 0; k < ftam.v; k++) e = e * 256 + b[c + k]; if(e) escala = e; }
          if(fid.v === 0x4489) dur = {pos:c, bytes:ftam.v};
          j = c + ftam.v;
        }
        const valor = duracaoMs * 1e6 / escala;
        if(dur){                                                                // já tem a duração: troca no lugar (4 ou 8 bytes)
          if(dur.bytes !== 4 && dur.bytes !== 8) return blob;
          const f = new Uint8Array(dur.bytes), dv = new DataView(f.buffer);
          if(dur.bytes === 8) dv.setFloat64(0, valor); else dv.setFloat32(0, valor);
          return new Blob([blob.slice(0, dur.pos), f, blob.slice(dur.pos + dur.bytes)], {type:blob.type});
        }
        const f8 = new Uint8Array(8); new DataView(f8.buffer).setFloat64(0, valor);
        // o Info cresce 11 bytes (44 89 + 88 + os 8 do número) e o tamanho dele é reescrito num VINT de 8 bytes (sempre cabe);
        // o Segment tem tamanho desconhecido, então nada acima precisa mudar
        const vint8 = new Uint8Array(8); vint8[0] = 0x01;
        let v = tam.v + 11;
        for(let k = 7; k >= 1; k--){ vint8[k] = v % 256; v = Math.floor(v / 256); }
        if(v) return blob;
        return new Blob([blob.slice(0, i + id.n), vint8, blob.slice(conteudo, fim),
                         new Uint8Array([0x44, 0x89, 0x88, ...f8]), blob.slice(fim)], {type:blob.type});
      }
      i = fim;
    }
    return blob;
  }catch(e){ return blob; }
}
/* O estado do teleprompter aberto (só um por vez); nada dele fica guardado além da gravação que entra na lista de clipes */
let TELE = null;
async function fecharTeleprompter(){
  const t = TELE;
  if(!t) return;
  // fechar no meio da gravação (ou com o "Parar e guardar" ainda terminando) GUARDA a tomada antes de desligar a câmera
  t.fechando = true;
  try{ await pararGravacaoTele(); }catch(e){ /* segue fechando */ }
  if(TELE !== t) return;                                             // outro "Fechar" já fechou
  try{ if(TELE.gravador && TELE.gravador.state !== "inactive") TELE.gravador.stop(); }catch(e){ /* já parou */ }
  try{ (TELE.fluxo?.getTracks() || []).forEach(t => t.stop()); }catch(e){ /* sem câmera */ }
  // v0.68.0: desliga o endireitamento (o desenho, o quadro e o vídeo escondido)
  try{ if(TELE.recorte){ TELE.recorte.vivo = false; if(TELE.recorte.relogio) cancelAnimationFrame(TELE.recorte.relogio);
    TELE.recorte.fluxo.getTracks().forEach(t => t.stop()); TELE.recorte.fonte.srcObject = null; } }catch(e){ /* sem recorte */ }
  if(TELE.relogio) cancelAnimationFrame(TELE.relogio);
  if(TELE.url) URL.revokeObjectURL(TELE.url);
  $("#teleprompter")?.remove();
  TELE = null;
}
function rolarTeleprompter(agora){
  if(!TELE || !TELE.rolando) return;
  // v0.71.0: a espera de 2 segundos antes de o texto andar (ao ligar a rolagem e ao voltar ao início): as primeiras
  // palavras ficam paradas na tela — dava para perdê-las, porque o texto já saía andando no clique
  if(TELE.esperaAte && agora < TELE.esperaAte){
    const b = $("#tele-rolar"); if(b) b.textContent = `Rolando em ${Math.ceil((TELE.esperaAte - agora) / 1000)} s…`;
    TELE.antes = agora;
    TELE.relogio = requestAnimationFrame(rolarTeleprompter);
    return;
  }
  if(TELE.esperaAte){ TELE.esperaAte = 0; const b = $("#tele-rolar"); if(b) b.textContent = "Parar o texto"; }
  const rolo = $("#tele-rolo");
  if(rolo){
    TELE.y += TELE.veloc * ((agora - (TELE.antes || agora)) / 1000);
    rolo.style.transform = `translateY(${-Math.round(TELE.y)}px)`;
  }
  TELE.antes = agora;
  TELE.relogio = requestAnimationFrame(rolarTeleprompter);
}
async function abrirTeleprompter(pid){
  if(TELE) await fecharTeleprompter();
  // na peça, o roteiro dela; no avulso (pid 0), a fala para conferência colada no formulário (ela é o "roteiro" do avulso)
  const roteiro = pid ? pecaDoVideo().p?.roteiro : $("#vaba-avulso-fala")?.value;
  const linhas = linhasTeleprompter(roteiro);
  if(!linhas.length || !textoDe(roteiro)){ recado(pid ? "A peça está sem roteiro: escreva o roteiro antes de abrir o teleprompter." :
    "Cole primeiro a fala para conferência: é ela que o teleprompter mostra.", true); return; }
  const podeGravar = !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder);
  TELE = {pid, veloc:40, letra:44, y:0, rolando:false, tomadas:0, gravador:null, fluxo:null, pedacos:[], inicioMs:0, url:null, cancelando:false, micId:"", recorte:null, esperaAte:0};
  document.body.insertAdjacentHTML("beforeend", `<div class="fundo-previa" id="teleprompter"><div class="caixa-previa caixa-tele" role="dialog" aria-modal="true" aria-label="Teleprompter">
    <div class="tele-topo">
      <video id="tele-camera" autoplay muted playsinline></video>
      <div class="tele-controles">
        <div class="acoes">${podeGravar ? `<button class="btn verde" type="button" data-acao="tele-gravar" id="tele-gravar">Começar a gravar</button>
          <button class="btn perigo" type="button" data-acao="tele-cancelar" id="tele-cancelar" hidden>Cancelar</button>` : ""}
          <button class="btn sec" type="button" data-acao="tele-rolar" id="tele-rolar">Rolar o texto</button>
          <button class="btn sec" type="button" data-acao="tele-inicio">↑ Início</button>
          <button class="btn sec" type="button" data-acao="tele-fechar">Fechar</button>
          <button class="btn verde" type="button" data-acao="tele-enviar" id="tele-enviar" hidden>Enviar para a correção</button></div>
        <div class="acoes tele-ajustes"><button class="btn peq sec" type="button" data-acao="tele-letra" data-passo="-1" aria-label="Letra menor">A−</button>
          <button class="btn peq sec" type="button" data-acao="tele-letra" data-passo="1" aria-label="Letra maior">A+</button>
          <button class="btn peq sec" type="button" data-acao="tele-veloc" data-passo="-1">Mais devagar</button>
          <button class="btn peq sec" type="button" data-acao="tele-veloc" data-passo="1">Mais rápido</button>
          <button class="btn peq sec" type="button" data-acao="tele-espelho">Espelhar o texto</button></div>
        ${podeGravar ? `<div class="acoes tele-cam-linha" hidden><label for="tele-cam" class="sub">Câmera:</label>
          <select id="tele-cam" aria-label="Câmera"></select></div>
        <div class="acoes tele-mic-linha" hidden><label for="tele-mic" class="sub">Microfone:</label>
          <select id="tele-mic" aria-label="Microfone"><option value="">Microfone padrão</option></select></div>` : ""}
        <p class="sub" id="tele-aviso">${podeGravar ? "Enquadre pelo preview (mostra o quadro inteiro, 9:16) e deixe o celular RETO à sua frente, na altura dos olhos. Ao gravar, o TEXTO sobe para o alto da tela, pertinho da câmera: leia ali e o olhar cai na lente — não olhe para o próprio rosto nem para os botões. Nada é enviado até você mandar."
          : "Este navegador não grava vídeo: use o teleprompter só para ler e grave pela câmera do celular."}</p>
      </div>
    </div>
    <div class="tele-janela"><div class="tele-rolo" id="tele-rolo" style="font-size:${TELE.letra}px">${linhas.map(l => `<p>${h(l)}</p>`).join("")}</div></div>
  </div></div>`);
  // v0.59.0: com clipes já na lista (tomadas de antes ou arquivos escolhidos), o envio à correção já fica à mão aqui
  if(clipesDe(TELE.pid).length){ const env = $("#tele-enviar"); if(env) env.hidden = false; }
  if(podeGravar){
    try{
      // v0.74.0: a câmera lembrada da última gravação (quando o aparelho tem mais de uma frontal, ex.: a grande-angular)
      const lembrada = (() => { try{ return localStorage.getItem("radar_tele_cam") || ""; }catch(e){ return ""; } })();
      const t = TELE;
      const fluxo = await navigator.mediaDevices.getUserMedia({audio:true,
        video:{facingMode:"user", ...(lembrada ? {deviceId:{ideal:lembrada}} : {}), width:{ideal:2160}, height:{ideal:3840}, aspectRatio:{ideal:9 / 16}}});
      // fechado (ou aberto de novo) enquanto o aparelho pedia a permissão: solta a câmera, senão ela fica ligada
      if(TELE !== t){ fluxo.getTracks().forEach(x => x.stop()); return; }
      t.fluxo = fluxo;
      await prepararQuadroTele();
      await popularMicsTele();                                        // v0.51.0: lista os microfones (lapela) e liga a troca
      const selMic = $("#tele-mic"); if(selMic) selMic.addEventListener("change", trocarMicTele);
      await popularCamsTele();                                        // v0.74.0: lista as câmeras e liga a troca
      const selCam = $("#tele-cam"); if(selCam) selCam.addEventListener("change", trocarCamTele);
    }catch(e){
      const av = $("#tele-aviso");
      if(av) av.textContent = "A câmera não abriu (sem permissão ou sem câmera): use o teleprompter só para ler e grave pelo celular.";
    }
  }
}
/* v0.74.0: prepara (ou re-prepara, na troca de câmera) o quadro do teleprompter: desliga o recorte anterior, abre o
   ângulo no máximo que a câmera deixar (zoom no mínimo) e decide entre o caminho direto (câmera em pé) e o
   endireitamento (câmera deitada — v0.68.0). */
async function prepararQuadroTele(){
  const cam = $("#tele-camera");
  try{ if(TELE.recorte){ TELE.recorte.vivo = false; if(TELE.recorte.relogio) cancelAnimationFrame(TELE.recorte.relogio);
    TELE.recorte.fluxo.getTracks().forEach(t => t.stop()); TELE.recorte.fonte.srcObject = null; TELE.recorte = null; } }catch(e){ /* sem recorte */ }
  const faixa = TELE.fluxo.getVideoTracks()[0];
  // v0.74.0: o ÂNGULO MAIS ABERTO que a câmera oferecer — o zoom vai ao mínimo quando o aparelho expõe o controle.
  // v0.75.0: dos dois jeitos que os navegadores aceitam (alguns aparelhos ignoram o "advanced")
  try{
    const cap = faixa?.getCapabilities?.(), d0 = faixa?.getSettings?.() || {};
    if(cap?.zoom && typeof cap.zoom.min === "number" && (d0.zoom === undefined || d0.zoom > cap.zoom.min)){
      try{ await faixa.applyConstraints({advanced:[{zoom:cap.zoom.min}]}); }catch(e){ /* tenta do outro jeito */ }
      const d1 = faixa?.getSettings?.() || {};
      if(d1.zoom === undefined || d1.zoom > cap.zoom.min) await faixa.applyConstraints({zoom:cap.zoom.min});
    }
  }catch(e){ /* a câmera não deixa mexer no zoom: fica como está */ }
  const d = faixa?.getSettings?.() || {};
  // v0.68.0: alguns celulares entregam a câmera DEITADA ao navegador mesmo com o aparelho em pé (a gravação era
  // recusada pelo corretor). A tela ENDIREITA sozinha: desenha o recorte central 9:16 num quadro vertical e
  // grava o quadro — o preview mostra exatamente o que o corretor recebe.
  if(d.width && d.height && d.width > d.height && window.HTMLCanvasElement?.prototype?.captureStream){
    montarRecorteTele(d);
    if(cam) cam.srcObject = TELE.recorte.fluxo;
    $("#tele-aviso").textContent = "A câmera deste aparelho entrega a imagem deitada: o Radar endireitou sozinho — " +
      "grava só o centro, na vertical (9:16), exatamente como aparece no quadro. Enquadre por ele.";
  }else{
    if(cam) cam.srcObject = TELE.fluxo;
    if(d.width && d.height && d.width > d.height)
      $("#tele-aviso").textContent = "A câmera está DEITADA (horizontal): o corretor recusa. Grave pelo celular em pé, ou use o teleprompter só para ler.";
  }
}
/* v0.74.0: a lista de câmeras — como a de microfones. v0.75.0: SÓ AS FRONTAIS (a traseira não serve para ler o
   teleprompter), com nome amigável ("Frontal 1", "Frontal 2 — grande-angular"); sem câmera lembrada, a tela troca
   sozinha para a grande-angular quando o aparelho diz qual é (o ângulo mais aberto a 1,5 m). */
const camTraseira = d => /\b(back|rear|tras|environment)\b|traseira/i.test(d.label || "");
const camAberta   = d => /ultra|wide|grande|0[.,]5/i.test(d.label || "") && !/telephoto|tele\b/i.test(d.label || "");
async function popularCamsTele(){
  const sel = $("#tele-cam"); if(!sel || !navigator.mediaDevices?.enumerateDevices) return;
  try{
    const todas = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "videoinput");
    const frontais = todas.filter(d => !camTraseira(d));
    const cams = frontais.length ? frontais : todas;                      // sem rótulo que diga o lado: ficam todas
    const linha = sel.closest(".tele-cam-linha");
    if(cams.length < 2){ linha?.setAttribute("hidden", ""); return; }
    const atual = TELE?.fluxo?.getVideoTracks?.()[0]?.getSettings?.().deviceId || "";
    sel.innerHTML = cams.map((d, i) => `<option value="${h(d.deviceId)}"${d.deviceId === atual ? " selected" : ""} title="${h(d.label || "")}">` +
      `Frontal ${i + 1}${camAberta(d) ? " — grande-angular" : ""}</option>`).join("");
    linha?.removeAttribute("hidden");
    // sem escolha lembrada, a grande-angular vira a câmera da gravação (dá para voltar pela lista)
    const lembrada = (() => { try{ return localStorage.getItem("radar_tele_cam") || ""; }catch(e){ return ""; } })();
    const aberta = cams.find(camAberta);
    if(!lembrada && aberta && aberta.deviceId && aberta.deviceId !== atual){ sel.value = aberta.deviceId; await trocarCamTele("auto"); }
  }catch(e){ /* sem lista de câmeras: fica a aberta */ }
}
/* v0.77.0: na troca AUTOMÁTICA (modo "auto", a grande-angular na abertura), a falha é silenciosa — o select volta à
   câmera que está no ar e nada de recado vermelho sem o usuário ter clicado; o erro só aparece na troca manual. */
async function trocarCamTele(modo){
  const sel = $("#tele-cam");
  if(!TELE || !sel || (TELE.gravador && TELE.gravador.state === "recording")) return;
  const id = sel.value;
  const altas = {deviceId:{exact:id}, width:{ideal:2160}, height:{ideal:3840}, aspectRatio:{ideal:9 / 16}};
  const faixasVideo = () => TELE.fluxo?.getVideoTracks?.() || [];
  const soltarVideo = () => faixasVideo().forEach(t => { try{ TELE.fluxo.removeTrack(t); }catch(e){ /* já saiu */ } t.stop(); });
  const atual = faixasVideo()[0]?.getSettings?.().deviceId || "";
  try{
    let novo;
    try{
      novo = await navigator.mediaDevices.getUserMedia({video:altas});          // caminho de sempre: abre a nova e depois solta a antiga
    }catch(e1){
      // v0.116.0: muitos aparelhos (Android) não mantêm duas câmeras frontais abertas ao mesmo tempo — a 2ª falhava e a
      // tela voltava sozinha para a 1ª. Então SOLTA a câmera atual e tenta de novo (e, se ainda assim não vier, sem a 4K).
      soltarVideo();
      try{ novo = await navigator.mediaDevices.getUserMedia({video:altas}); }
      catch(e2){ novo = await navigator.mediaDevices.getUserMedia({video:{deviceId:{exact:id}}}); }
    }
    const faixa = novo.getVideoTracks()[0];
    if(!faixa) throw new Error("sem faixa de vídeo");
    soltarVideo();                                                              // garante que a antiga saiu (no caminho de sempre)
    TELE.fluxo?.addTrack(faixa);
    try{ localStorage.setItem("radar_tele_cam", id); }catch(e){ /* sem localStorage */ }
    await prepararQuadroTele();
  }catch(e){
    // não abriu a nova nem soltando a atual: tenta VOLTAR para a de antes, para o preview não ficar preto
    if(!faixasVideo().length && atual){
      try{ const v = await navigator.mediaDevices.getUserMedia({video:{deviceId:{exact:atual}}});
           const f = v.getVideoTracks()[0]; if(f){ TELE.fluxo?.addTrack(f); await prepararQuadroTele(); } }catch(e3){ /* nem a antiga voltou */ }
    }
    const volta = faixasVideo()[0]?.getSettings?.().deviceId || atual;
    if(volta && sel.querySelector(`option[value="${CSS?.escape ? CSS.escape(volta) : volta}"]`)) sel.value = volta;
    if(modo !== "auto") recado("Não consegui usar essa câmera (o aparelho pode não deixar): escolha outra.", true);
  }
}
/* v0.68.0: o endireitamento do teleprompter — a câmera que só entrega a imagem deitada (alguns Android) vira um quadro
   VERTICAL: um <video> escondido recebe a câmera e um canvas 9:16 desenha o recorte central de cada quadro, 30 por
   segundo. O preview e a gravação usam o canvas: o que se vê no quadro é o que o corretor recebe, já de pé. */
function montarRecorteTele(d){
  // v0.100.0: o recorte sai no tamanho NATIVO do corte central 9:16 (sem ampliar), até o teto do reel (1080×1920). Com a câmera
  // em alta resolução (4K no S25 Ultra, pedido no getUserMedia) o corte tem ~1215 px de largura e REDUZ para 1080 → nítido. Com a
  // frontal deitada em 1080p continua ~607 (e o robô avisa "resolução baixa"): o ganho vem de pedir resolução alta à câmera.
  const alt = Math.max(2, Math.floor(Math.min(1920, d.height || 720) / 2) * 2);
  const larg = Math.max(2, Math.floor(alt * 9 / 16 / 2) * 2);
  const fonte = document.createElement("video");
  fonte.muted = true; fonte.playsInline = true; fonte.autoplay = true;
  fonte.srcObject = new MediaStream(TELE.fluxo.getVideoTracks());
  const quadro = document.createElement("canvas");
  quadro.width = larg; quadro.height = alt;
  const cx = quadro.getContext("2d");
  cx.fillStyle = "#000"; cx.fillRect(0, 0, larg, alt);
  TELE.recorte = {fonte, quadro, cx, fluxo:quadro.captureStream(30), vivo:true, relogio:0};
  const desenhar = () => {
    const r = TELE?.recorte;
    if(!r || !r.vivo) return;
    const vw = fonte.videoWidth, vh = fonte.videoHeight;
    if(vw && vh){
      // o recorte central que COBRE o quadro (vale também se a câmera mudar de medida no meio da conversa)
      const esc = Math.max(larg / vw, alt / vh), cw = larg / esc, ch = alt / esc;
      r.cx.drawImage(fonte, (vw - cw) / 2, (vh - ch) / 2, cw, ch, 0, 0, larg, alt);
    }
    r.relogio = requestAnimationFrame(desenhar);
  };
  fonte.play?.()?.catch?.(() => {});
  desenhar();
}
/* O tipo da gravação: o primeiro que o navegador sabe gravar (Safari grava MP4; Chrome/Android, WEBM) */
function tipoGravacaoTele(){
  for(const t of ["video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"])
    if(window.MediaRecorder?.isTypeSupported?.(t)) return t;
  return "";
}
/* Para a gravação e guarda a tomada. Um só fim por gravação: o 2º toque em "Parar e guardar" (ou o "Fechar" no meio)
   espera o MESMO fim — antes, o stop() deixava o gravador "inactive" na hora e o 2º toque começava outra gravação,
   perdendo a 1ª. Trabalha sobre o teleprompter de quando foi chamado (o "Fechar" no meio não derruba a tomada). */
function pararGravacaoTele(){
  const t = TELE;
  if(!t) return Promise.resolve();
  if(t.parando) return t.parando;
  const g = t.gravador;
  if(!g || g.state === "inactive") return Promise.resolve();
  t.parando = (async () => {
    const cancelado = t.cancelando; t.cancelando = false;
    const fim = new Promise(ok => { g.onstop = ok; });
    g.stop();
    await fim;
    t.gravador = null;
    const viva = () => TELE === t;                                    // a tela ainda é a deste teleprompter
    if(viva()){
      $("#teleprompter")?.classList.remove("tele-gravando");          // v0.51.0: o vídeo volta ao tamanho de enquadrar e o texto ao normal
      const cancelBtn = $("#tele-cancelar"); if(cancelBtn) cancelBtn.hidden = true;
      const gBtn = $("#tele-gravar");
      if(gBtn){ gBtn.textContent = "Começar a gravar"; gBtn.classList.remove("perigo"); gBtn.classList.add("verde"); }
    }
    if(cancelado){ t.pedacos = [];
      const avC = viva() && $("#tele-aviso"); if(avC) avC.textContent = "Gravação cancelada: nada foi guardado. Quando quiser, “Começar a gravar” de novo.";
      return; }
    const duracaoMs = Math.max(200, Date.now() - t.inicioMs);
    const tipo = String(g.mimeType || tipoGravacaoTele()).split(";")[0] || "video/webm";
    let blob = new Blob(t.pedacos, {type:tipo});
    t.pedacos = [];
    if(tipo === "video/webm") blob = await consertarDuracaoWebm(blob, duracaoMs);
    t.tomadas += 1;
    const nome = `teleprompter-${t.tomadas}.${tipo === "video/mp4" ? "mp4" : "webm"}`;
    const arquivo = new File([blob], nome, {type:tipo});
    const d = t.fluxo?.getVideoTracks?.()[0]?.getSettings?.() || {};
    clipesDe(t.pid).push({arquivo, nome, bytes:arquivo.size, tipo:tipoClipe(arquivo), duracao:duracaoMs / 1000,
      // v0.68.0: com o endireitamento, a tomada já sai vertical — sem o aviso de deitado
      aviso:!t.recorte && d.width && d.height && d.width > d.height ? "parece deitado (horizontal)" : ""});
    await guardarTomada(t.pid, clipesDe(t.pid).at(-1));   // v0.74.0: a tomada fica no aparelho (sair da tela não perde)
    redesenharClipes(t.pid);
    if(!viva() || t.fechando) return;                                 // fechando: a tomada já está na lista; sem prévia
    if(t.url) URL.revokeObjectURL(t.url);
    t.url = URL.createObjectURL(arquivo);
    const av = $("#tele-aviso");
    if(av) av.innerHTML = `Tomada ${t.tomadas} (${segVideo(duracaoMs / 1000)} s) entrou na lista de clipes. <button class="btn peq sec" type="button" data-acao="tele-assistir">▶ Assistir</button> <a href="${t.url}" download="${h(nome)}">Baixar esta tomada</a>.`;
    const env = $("#tele-enviar"); if(env) env.hidden = false;        // v0.59.0: dá para mandar ao corretor dali mesmo
  })().finally(() => { t.parando = null; });
  return t.parando;
}
/* v0.51.0: a lista de microfones (o nome só aparece depois da permissão da câmera/áudio). Com um só, a linha fica escondida
   (não há o que escolher). Trocar é só fora da gravação: para a faixa de áudio atual e põe a do microfone escolhido (a lapela). */
async function popularMicsTele(){
  const sel = $("#tele-mic"); if(!sel || !navigator.mediaDevices?.enumerateDevices) return;
  try{
    const mics = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === "audioinput");
    const linha = sel.closest(".tele-mic-linha");
    if(mics.length < 2){ linha?.setAttribute("hidden", ""); return; }
    const atual = TELE?.fluxo?.getAudioTracks?.()[0]?.getSettings?.().deviceId || "";
    sel.innerHTML = mics.map((d, i) => `<option value="${h(d.deviceId)}"${d.deviceId === atual ? " selected" : ""}>${h(d.label || ("Microfone " + (i + 1)))}</option>`).join("");
    linha?.removeAttribute("hidden");
  }catch(e){ /* sem lista de microfones: fica o padrão */ }
}
async function trocarMicTele(){
  const sel = $("#tele-mic");
  if(!TELE || !sel || (TELE.gravador && TELE.gravador.state === "recording")) return;
  const id = sel.value;
  try{
    const novo = await navigator.mediaDevices.getUserMedia(id ? {audio:{deviceId:{exact:id}}} : {audio:true});
    const faixa = novo.getAudioTracks()[0];
    if(!faixa){ return; }
    (TELE.fluxo?.getAudioTracks?.() || []).forEach(t => { try{ TELE.fluxo.removeTrack(t); }catch(e){ /* já saiu */ } t.stop(); });
    TELE.fluxo?.addTrack(faixa);
    TELE.micId = id;
  }catch(e){ recado("Não consegui usar esse microfone (o aparelho pode não aceitar): escolha outro.", true); }
}
/* O que vai à função no envio: confere tudo o que a tela sabe ANTES de qualquer arquivo sair (o banco confere de novo) */
function conferirEnvio(p, lista){
  if(!lista.length) throw new ErroApi("Escolha os clipes do reel (de 1 a 12, na ordem do roteiro).");
  if(lista.length > VIDEO_MAX_CLIPES) throw new ErroApi(`São ${lista.length} clipes: envie no máximo ${VIDEO_MAX_CLIPES} (tire as tomadas que não vão).`);
  const ruim = lista.filter(c => !c.tipo);
  if(ruim.length) throw new ErroApi(`Só vídeo MP4 ou MOV, como sai da câmera do celular, ou a gravação do teleprompter: ${ruim.map(c => c.nome).join(", ")}.`);
  const vazio = lista.filter(c => c.bytes < 1);
  if(vazio.length) throw new ErroApi(`Arquivo vazio: ${vazio.map(c => c.nome).join(", ")}.`);
  const total = lista.reduce((s, c) => s + c.bytes, 0);
  if(total > VIDEO_MAX_BYTES) throw new ErroApi(`Os clipes somam ${mbVideo(total)}: o máximo é 500 MB. Grave em 1080p e envie só as tomadas boas.`);
}

/* ----------------------------------------------------- o envio retomável (TUS) */
/* O endereço do armazenamento: o direto do Storage (https://<ref>.storage.supabase.co, o recomendado para arquivo grande); fora do
   Supabase (os testes), o do projeto */
function enderecoArmazenamento(){
  const m = /^https:\/\/([a-z0-9]{20})\.supabase\.co$/.exec(URL_BASE);
  return m ? `https://${m[1]}.storage.supabase.co` : URL_BASE;
}
async function pedidoTus(url, metodo, cab, corpo, tempo){
  const limite = new AbortController(), relogio = setTimeout(() => limite.abort(), tempo);
  try{ return await fetch(url, {method:metodo, headers:cab, body:corpo, signal:limite.signal}); }
  finally{ clearTimeout(relogio); }
}
/* Um clipe por TUS (protocolo 1.0.0, como o tus-js-client da documentação do Supabase): cria o envio (POST, com o tamanho e os metadados:
   bucket, caminho, tipo e cache de 60 s), manda em pedaços de 6 MiB (PATCH com o Upload-Offset) e, se um pedaço não vai (rede ruim),
   espera e pergunta ao armazenamento até onde chegou (HEAD) antes de seguir. O endereço do envio fica no localStorage (só o caminho
   bruto/<id>/<n>, sem nome): ao reabrir a peça e escolher o mesmo arquivo, continua de onde parou. Sem x-upsert: o caminho que já existe
   dá "já existe" (o clipe já tinha chegado). Devolve sem erro quando o clipe está inteiro no armazenamento. */
async function enviarTus(arquivo, envio, bucket, tipo, aoProgresso){
  const chave = "radar_tus_" + envio.caminho, base = enderecoArmazenamento(), n = envio.n;
  const cab = extra => ({apikey:CHAVE, ...(ehJwtVideo(CHAVE) ? {Authorization:"Bearer " + CHAVE} : {}), "x-signature":envio.token, "Tus-Resumable":"1.0.0", ...extra});
  // o endereço do envio (o Location do armazenamento, ou o guardado): só deste projeto, para o token nunca ir a outro lugar
  const doArmazenamento = u => typeof u === "string" && [base, URL_BASE].some(b => u.startsWith(b + "/storage/v1/upload/resumable/"));
  const ondeEsta = async u => { try{ const r = await pedidoTus(u, "HEAD", cab({}), undefined, 30000), o = Number(r.headers.get("Upload-Offset"));
    return r.ok && r.headers.get("Upload-Offset") !== null && Number.isSafeInteger(o) && o >= 0 && o <= arquivo.size ? o : null; }catch(e){ return null; } };
  let url = null, offset = 0;
  const salvo = lerLocalVideo(chave);
  if(salvo && salvo.bytes === arquivo.size && doArmazenamento(salvo.url)){
    const o = await ondeEsta(salvo.url);
    if(o !== null){ url = salvo.url; offset = o; }
  }
  if(!url){
    const meta = [["bucketName", bucket], ["objectName", envio.caminho], ["contentType", tipo], ["cacheControl", "60"]].map(([k, v]) => k + " " + btoa(v)).join(",");
    let r = null;
    for(let i = 0; i <= VIDEO_ESPERAS.length && !r; i++){
      for(const caminho of TUS_CAMINHOS){
        try{ r = await pedidoTus(base + caminho, "POST", cab({"Upload-Length":String(arquivo.size), "Upload-Metadata":meta}), undefined, 60000); }
        catch(e){ r = null; break; }
        if(r.status !== 404) break;
      }
      if(r && r.status >= 500){ r = null; }
      if(!r && i < VIDEO_ESPERAS.length) await esperarVideo(VIDEO_ESPERAS[i]);
    }
    if(!r) throw new ErroApi(`O envio do clipe nº ${n} não começou: o armazenamento não respondeu. Confira a internet e clique em Continuar o envio.`, 0);
    const texto = r.status === 201 ? "" : await r.text().catch(() => "");
    if(r.status === 409 || (r.status === 400 && /already exists|duplicate|409/i.test(texto))){ apagarLocalVideo(chave); aoProgresso(1); return; }
    const loc = r.headers.get("Location");
    if(r.status === 413) throw new ErroApi(`O clipe nº ${n} passou do limite de tamanho de arquivo do armazenamento (no plano Free do Supabase, 50 MB por arquivo): grave blocos mais curtos (de 10 a 20 s, em 1080p e 30 quadros por segundo) e envie de novo.`, 413);
    if(r.status === 401 || r.status === 403) throw new ErroApi(`O armazenamento recusou o envio do clipe nº ${n} (o link de envio vale 2 horas): clique em Continuar o envio.`, r.status);
    if(r.status !== 201 || !loc) throw new ErroApi(`O armazenamento não aceitou o clipe nº ${n} (erro ${r.status}): clique em Continuar o envio; se repetir, avise o administrador.`, r.status);
    url = new URL(loc, base + "/").href;
    if(!doArmazenamento(url)) throw new ErroApi(`O armazenamento devolveu um endereço de envio fora deste projeto para o clipe nº ${n}: nada foi enviado. Avise o administrador.`);
    guardarLocalVideo(chave, {url, bytes:arquivo.size});
  }
  aoProgresso(offset / arquivo.size);
  let falhas = 0;
  while(offset < arquivo.size){
    const pedaco = arquivo.slice(offset, Math.min(arquivo.size, offset + VIDEO_PEDACO));
    let r = null;
    try{ r = await pedidoTus(url, "PATCH", cab({"Upload-Offset":String(offset), "Content-Type":"application/offset+octet-stream"}), pedaco, VIDEO_TEMPO_PEDACO); }
    catch(e){ r = null; }
    const novo = r && r.status === 204 ? Number(r.headers.get("Upload-Offset")) : NaN;
    if(Number.isSafeInteger(novo) && novo > offset && novo <= arquivo.size){ offset = novo; falhas = 0; aoProgresso(offset / arquivo.size); continue; }
    if(r && (r.status === 401 || r.status === 403))
      throw new ErroApi(`O armazenamento recusou o envio do clipe nº ${n} (o link de envio vale 2 horas): clique em Continuar o envio (o que já subiu fica).`, r.status);
    if(r && (r.status === 404 || r.status === 410)){
      apagarLocalVideo(chave);
      throw new ErroApi(`O envio do clipe nº ${n} venceu no armazenamento: clique em Continuar o envio (este clipe recomeça).`, r.status);
    }
    // a rede caiu, o armazenamento falhou ou o deslocamento não confere (o pedaço chegou e a resposta não): espera e pergunta até onde foi
    if(++falhas > VIDEO_ESPERAS.length)
      throw new ErroApi(`O envio parou no clipe nº ${n} (${Math.floor(100 * offset / arquivo.size)}%): a internet caiu ou ficou lenta. Clique em Continuar o envio (o que já subiu fica).`, 0);
    await esperarVideo(VIDEO_ESPERAS[falhas - 1]);
    const o = await ondeEsta(url);
    if(o !== null && o >= offset){ offset = o; aoProgresso(offset / arquivo.size); }
  }
  apagarLocalVideo(chave);
}
/* Enquanto os clipes sobem: o andamento de cada um na tela (refeito se a tela for redesenhada) e o aviso do navegador ao sair */
const naoSairVideo = ev => { ev.preventDefault(); ev.returnValue = ""; };
function blocoProgresso(pr){
  return `<div class="video-envio" id="video-envio"><h3>Enviando a gravação</h3><div class="aviso alerta"><b>${h(AVISO_NAO_FECHE)}</b></div>
    <ol class="video-progresso">${Object.entries(pr.partes).map(([n, f]) => `<li><span>Clipe ${h(n)}</span>
      <progress id="video-prog-${h(n)}" max="100" value="${Math.round(100 * f)}"></progress><span class="sub" id="video-pct-${h(n)}">${Math.round(100 * f)}%</span></li>`).join("")}</ol></div>`;
}
function mostrarProgresso(n, f){
  const pr = estadoVideo().progresso; if(pr) pr.partes[n] = f;
  const b = $("#video-prog-" + n), t = $("#video-pct-" + n);
  if(b) b.value = Math.round(100 * f);
  if(t) t.textContent = Math.round(100 * f) + "%";
}
/* Os clipes do envio, um de cada vez (envios: os tokens da função, [{n, caminho, token}]) */
async function subirClipes(pid, id, envios, lista, bucket){
  const caminho = new RegExp(`^bruto/${id}/(\\d{1,2})$`);
  for(const e of envios){
    const m = caminho.exec(String(e?.caminho || ""));
    if(!m || Number(m[1]) !== e.n || !lista[e.n - 1] || typeof e.token !== "string" || !e.token) throw new ErroApi("A função devolveu um envio fora do formato. Nada foi enviado: tente de novo.");
  }
  const ev = estadoVideo();
  ev.progresso = {peca:pid, id, partes:Object.fromEntries(envios.map(e => [e.n, 0]))};
  const box = $("#video-envio"); if(box) box.outerHTML = blocoProgresso(ev.progresso);
  window.addEventListener("beforeunload", naoSairVideo);
  // no celular, a tela acesa enquanto sobe (a tela bloqueada para o envio): o pedido do navegador (Screen Wake Lock); sem ele, só o aviso.
  // O navegador solta o pedido sozinho quando a página fica oculta (a troca rápida de aplicativo): ao voltar, pede de novo
  let acesa = null;
  const acender = async () => { try{ acesa = await navigator.wakeLock?.request("screen") || null; }catch(e){ acesa = null; } };
  const voltou = () => { if(!document.hidden && ev.progresso) acender(); };
  await acender();
  document.addEventListener("visibilitychange", voltou);
  try{
    for(const e of envios){ const c = lista[e.n - 1]; await enviarTus(c.arquivo, e, bucket, c.tipo, f => mostrarProgresso(e.n, f)); }
  }finally{
    window.removeEventListener("beforeunload", naoSairVideo); document.removeEventListener("visibilitychange", voltou);
    ev.progresso = null; if(acesa) acesa.release().catch(() => {});
  }
}

/* ------------------------------------------------------------- a situação */
function situacaoVideo(v, p, livre, adm){
  const r = objVideo(v.relatorio), final = ["pronto", "regravar"].includes(v.situacao) && !relatorioParcial(v);
  const podeAjustar = adm && livre && ["pronto", "regravar", "erro"].includes(v.situacao) && !relatorioParcial(v) && Object.keys(r).length > 0;
  const partes = [];
  if(v.situacao === "aguardando_envio") return "";                         // o formulário do envio mostra
  if(v.situacao === "na_fila" || v.situacao === "processando")
    partes.push(`<div class="aviso info" id="video-trabalhando">${v.situacao === "na_fila" ? "Na fila do corretor" : "O corretor está trabalhando"} (gravação ${v.versao}${v.modo === "montagem" ? ", só a montagem: a transcrição é a mesma" : ""}). Esta tela atualiza sozinha; pode sair e voltar depois.</div>`);
  if(v.situacao === "erro"){
    partes.push(`<div class="aviso erro" id="video-erro"><b>O corretor parou:</b> ${h(erroDoVideo(v.erro_codigo))}.</div>`);
    if(livre) partes.push(`<div class="acoes"><button class="btn" type="button" data-acao="video-de-novo" data-id="${h(v.id)}">Tentar de novo</button></div>`);
  }
  if(livre && estadoVideo().roteiroMudou && ["pronto", "regravar", "erro"].includes(v.situacao))
    partes.push(`<div class="aviso alerta" id="video-roteiro-mudou">O roteiro da peça mudou depois desta gravação. Se a fala gravada continua valendo, “Conferir com o roteiro novo” (o corretor compara de novo, sem transcrever de novo); senão, grave de novo.
      <div class="acoes"><button class="btn peq" type="button" data-acao="video-reconferir" data-id="${h(v.id)}">Conferir com o roteiro novo</button></div></div>`);
  if(Object.keys(r).length) partes.push(blocoRelatorio(v, podeAjustar));
  // v0.33.0: o editor do vídeo na aba Vídeo (cortes, legenda, estilo, gancho, cartela e capa)
  if(v.situacao !== "aguardando_envio")
    partes.push(`<div class="acoes video-ir-aba"><button class="btn sec" type="button" data-acao="video-aba" data-id="${h(v.id)}">${adm ? "Editar na aba Vídeo" : "Ver na aba Vídeo"}</button></div>`);
  if(final && v.sha256 && !(Array.isArray(v.arquivos_apagados) ? v.arquivos_apagados : []).includes("corrigido"))
    partes.push(`<div class="video-previa-quadro"><h3>Prévia</h3><div id="video-previa">${htmlPrevia()}</div></div>`);
  if(podeAjustar) partes.push(blocoAjustes(v));
  if(livre && ["pronto", "regravar", "erro"].includes(v.situacao))
    partes.push(`<div class="acoes video-descartar"><button class="btn peq perigo" type="button" data-acao="video-descartar" data-id="${h(v.id)}">Descartar esta gravação</button></div>`);
  // os clipes no celular: guardados até o relatório (para regravar só o bloco errado: o envio novo substitui todos) e apagados no
  // mesmo dia do envio, como o termo pede; o "Apaguei" ganha destaque quando o vídeo fica pronto
  if(v.enviado_em && ["na_fila", "processando", "pronto", "regravar", "erro"].includes(v.situacao))
    partes.push(v.apagado_aparelho_em ? `<p class="sub" id="video-apaguei-feito">Registrado: os clipes foram apagados do celular e da nuvem pessoal em ${h(dataHora(v.apagado_aparelho_em))}.</p>`
      : `<div class="acoes video-apaguei"><button class="btn ${v.situacao === "pronto" ? "" : "peq sec"}" type="button" data-acao="video-apaguei" data-id="${h(v.id)}">Apaguei do celular e da nuvem pessoal</button>
        <span class="sub" id="video-apaguei-quando">${h(QUANDO_APAGAR[v.situacao] || QUANDO_APAGAR.na_fila)}</span></div>`);
  return `<div class="video-situacao" id="video-situacao">${partes.join("")}</div>`;
}

/* ------------------------------------------------------------- o relatório */
/* v0.33.0 (pedido do dono: "o aplicativo não corrigiu nada"): o resumo, no topo, do que o corretor corrigiu e do que falta decidir */
function resumoCorrecoesVideo(v){
  const r = objVideo(v.relatorio), aj = objVideo(v.ajustes);
  const manter = new Set(listaMarcas(aj.manter, CHAVE_CORTE)), errou = new Set(listaMarcas(aj.transcricao_errou, ID_DIVERGENCIA));
  const aceitas = new Set(listaMarcas(aj.aceitas, ID_DIVERGENCIA));                      // v0.40.0: "Aceitar — quis dizer o mesmo"
  const cortes = listaVideo(r.cortes), meio = cortes.filter(c => numVideo(c.em_s) !== null && !c.mantido && !manter.has(String(c.chave ?? "")));
  const soma = l => segVideo(l.reduce((t, c) => t + (numVideo(c.dur_s) || 0), 0));
  const bordas = new Set(cortes.filter(c => c.tipo === "inicio" || c.tipo === "fim").map(c => c.clipe)).size;
  const pausas = meio.filter(c => c.tipo === "pausa"), editor = meio.filter(c => c.tipo === "editor");
  const sons = meio.filter(c => !["pausa", "editor"].includes(c.tipo));
  const fez = [];
  if(bordas) fez.push(`aparou o começo e o fim de ${bordas} clipe(s)`);
  if(sons.length) fez.push(`tirou ${sons.length} muleta(s), hesitação(ões) ou repetição(ões) (−${soma(sons)} s)`);
  if(pausas.length) fez.push(`encurtou ${pausas.length} pausa(s) longa(s) (−${soma(pausas)} s)`);
  if(editor.length) fez.push(`aplicou ${editor.length} corte(s) da aba Vídeo`);
  const trocas = listaVideo(r.trocas);
  if(trocas.length) fez.push(`escreveu ${trocas.length} palavra(s) da legenda na grafia do roteiro`);
  if(numVideo(objVideo(r.saida).lufs) !== null) fez.push("acertou o volume");
  if(numVideo(objVideo(r.legenda).blocos)) fez.push("gravou a legenda e a cartela");
  const divs = listaVideo(r.divergencias).filter(d => d.regravar !== false && !d.transcricao_errou && d.aceita !== true
    && !errou.has(String(d.id ?? "")) && !aceitas.has(String(d.id ?? "")));
  const fora = listaVideo(r.fora_do_roteiro), sug = listaVideo(r.sugestoes);
  const falta = [];
  if(divs.length) falta.push(`${divs.length} divergência(s) com o roteiro (regravar, cortar o trecho na aba Vídeo, marcar “A transcrição errou” ou “Aceitar — quis dizer o mesmo”)`);
  if(fora.length) falta.push(`${fora.length} trecho(s) falado(s) fora do roteiro (ficam no vídeo; a aba Vídeo corta cada um com um clique)`);
  if(sug.length) falta.push(`${sug.length} trecho(s) para ouvir`);
  if(!fez.length && !falta.length) return "";
  return `<p class="sub" id="video-resumo-correcoes"><b>O corretor corrigiu:</b> ${fez.length ? fez.join("; ") : "nada precisou de correção"}. ${falta.length ? `<b>Falta decidir:</b> ${falta.join("; ")}.` : "<b>Nada falta decidir.</b>"}</p>`;
}
/* Em português simples, com os tempos do vídeo corrigido (em_s). O parcial (logo depois do alinhamento) já diz se precisa regravar. */
function blocoRelatorio(v, podeAjustar){
  const r = objVideo(v.relatorio), parcial = relatorioParcial(v), aj = objVideo(v.ajustes);
  const manter = new Set(listaMarcas(aj.manter, CHAVE_CORTE)), errou = new Set(listaMarcas(aj.transcricao_errou, ID_DIVERGENCIA));
  const aceitasAj = new Set(listaMarcas(aj.aceitas, ID_DIVERGENCIA));                     // v0.40.0
  const podeAceitar = podeAjustar && ["pronto", "regravar"].includes(v.situacao);         // o aceitar libera NA HORA, sem montar de novo
  const em = x => numVideo(x) !== null ? `aos ${segVideo(x)} s` : "";
  const ouvir = x => !parcial && numVideo(x) !== null ? ` <button class="btn peq sec" type="button" data-acao="video-ouvir" data-em="${numVideo(x)}">▶ ouvir</button>` : "";
  const itens = [], saida = objVideo(r.saida), conf = objVideo(r.conferencia), entrada = objVideo(r.entrada);
  const avisos = [...new Set((Array.isArray(r.avisos) ? r.avisos : []).map(String))];
  if(!parcial) itens.push(resumoCorrecoesVideo(v));                                  // v0.33.0: o que foi corrigido e o que falta, no topo
  // v0.40.0: o resumo do juiz de sentido (a IA que compara o sentido da fala com o roteiro), quando ele julgou
  const ver = objVideo(r.veredito);
  if(textoDe(ver.resumo)) itens.push(`<p class="sub video-veredito" id="video-veredito"><b>Juiz de sentido:</b> ${h(ver.resumo)}${numVideo(ver.liberadas) ? ` (${numVideo(ver.liberadas)} divergência(s) liberada(s): quis dizer o mesmo)` : ""}</p>`);
  if(avisos.length) itens.push(`<div class="aviso alerta video-avisos"><ul class="pauta-erros">${avisos.map(a => `<li>${h(deMapaVideo(AVISOS_VIDEO, a) || "Aviso do corretor: " + a)}</li>`).join("")}</ul></div>`);
  // o que precisa regravar: número, data ou termo diferente do roteiro
  const divs = listaVideo(r.divergencias), abertas = divs.filter(d => d.regravar !== false && !d.transcricao_errou && d.aceita !== true && !errou.has(d.id) && !aceitasAj.has(String(d.id ?? "")));
  if(divs.length) itens.push(`<div class="${abertas.length ? "aviso erro" : "aviso info"} video-divergencias"><b>${abertas.length ? "Precisa regravar:" : "Divergências (todas decididas):"}</b>
    <ul class="pauta-erros">${divs.map(d => { const k = Number(d.k), marca = ID_DIVERGENCIA.test(String(d.id ?? "")) ? d.id : "", marcado = !!d.transcricao_errou || errou.has(marca);
      const aceita = d.aceita === true || aceitasAj.has(marca);                           // v0.40.0
      return `<li class="video-divergencia" data-k="${h(k)}">${h(em(d.em_s) ? em(d.em_s)[0].toUpperCase() + em(d.em_s).slice(1) : "No vídeo")} a fala diz “${h(d.falado)}” e o roteiro diz “${h(d.roteiro)}”${deMapaVideo(TIPOS_DIVERGENCIA, d.tipo) ? ` (${h(deMapaVideo(TIPOS_DIVERGENCIA, d.tipo))})` : ""}.${d.parece_transcricao === true && !marcado && !aceita && d.cortada !== true ? ` <b>Parece erro da transcrição</b> (palavra repetida ou confiança baixa): ouça e, se a pessoa disse certo, marque “A transcrição errou”.` : ""}${textoDe(d.juiz) && !marcado && !aceita && d.cortada !== true ? ` <span class="video-juiz">Juiz de sentido: ${h(d.juiz)}</span>` : ""}${d.veredito === "equivalente" && d.regravar === false && !aceita ? ` <span class="selo ok">quis dizer o mesmo (juiz de sentido)</span>` : ""}${aceita ? ` <span class="selo ok">aceita: quis dizer o mesmo</span>` : ""}${d.cortada === true ? ` <span class="selo ok">cortada na aba Vídeo: não vai ao ar</span>` : ""}${ouvir(d.em_s)}
        ${podeAjustar && marca && !aceita ? `<label class="video-check"><input type="checkbox" class="video-errou" value="${h(marca)}"${marcado ? " checked" : ""}> A transcrição errou (vale o roteiro)</label>`
          : marcado ? ` <span class="selo ok">a transcrição errou: vale o roteiro</span>` : ""}${podeAceitar && marca && !aceita && !marcado && d.regravar !== false && d.cortada !== true ? ` <button class="btn peq sec video-btn-aceitar" type="button" data-acao="video-aceitar" data-id="${h(v.id)}" data-marca="${h(marca)}">Aceitar (quis dizer o mesmo)</button>` : ""}</li>`; }).join("")}</ul>
    ${podeAjustar && abertas.length ? `<p class="sub">Administrador: ouça na prévia. Se a pessoa disse o que está no roteiro e a transcrição é que errou, marque “A transcrição errou (vale o roteiro)” e aplique os ajustes (a legenda passa a usar o roteiro naquele trecho; o áudio não muda). Se disse o MESMO com outras palavras, use “Aceitar (quis dizer o mesmo)”: libera na hora, sem montar de novo. Se a fala está errada, grave de novo.</p>` : ""}</div>`);
  if(parcial) itens.unshift(`<p class="sub video-parcial">${["na_fila", "processando"].includes(v.situacao) ? "Relatório parcial: a fala já foi comparada com o roteiro; o vídeo ainda está sendo montado."
    : "Relatório parcial da última rodada: o corretor parou antes de montar o vídeo."}</p>`);
  // a duração
  const dur = numVideo(saida.duracao_s) ?? numVideo(v.duracao_final), max = limiteDuracaoVideo();
  if(dur !== null) itens.push(`<li id="video-duracao">Duração: ${segVideo(dur)} s${numVideo(saida.fala_s) !== null ? ` (fala ${segVideo(saida.fala_s)} s + cartela ${segVideo(saida.cartela_s ?? 3)} s)` : ""}. ${dur > 900
    ? "<b>Passou de 15 minutos: o Instagram não aceita reel mais longo pela API — corte na aba Vídeo ou grave mais curto.</b>"
    : dur > max ? `<b>Acima da meta de ${max} s</b> (Configurações → Corretor de vídeo): aceito, e a aprovação pede confirmação.${dur > 90 ? " Acima de 90 s o Facebook não aceita reel: publique só no Instagram." : ""}`
    : `Dentro da meta de ${max} s.${dur > 90 ? " Acima de 90 s o Facebook não aceita reel: publique só no Instagram." : ""}`}</li>`);
  // os cortes
  const cortes = listaVideo(r.cortes), borda = new Set(cortes.filter(c => c.tipo === "inicio" || c.tipo === "fim").map(c => c.clipe)).size;
  const meio = cortes.filter(c => numVideo(c.em_s) !== null), pausas = meio.filter(c => c.tipo === "pausa"), hes = meio.filter(c => c.tipo !== "pausa");
  const soma = l => segVideo(l.reduce((s, c) => s + (numVideo(c.dur_s) || 0), 0), 2);
  const semFala = cortes.filter(c => c.tipo === "clipe_sem_fala").length;
  if(cortes.length) itens.push(`<li id="video-cortes">Cortes: começo e fim de ${borda} clipe(s)${pausas.length ? `; ${pausas.length} pausa(s) longa(s) encurtada(s) (${soma(pausas)} s)` : ""}${hes.length ? `; ${hes.length} trecho(s) de hesitação (${soma(hes)} s)` : ""}${semFala ? `; ${semFala} clipe(s) sem fala ficaram de fora` : ""}.
    ${meio.length ? `<details class="video-cortes-meio"${meio.length <= 8 ? " open" : ""}><summary>Cortes no meio da fala (${meio.length})</summary><ul>${meio.map(c => { const k = Number(c.k), chave = CHAVE_CORTE.test(String(c.chave ?? "")) ? c.chave : "", mantido = !!c.mantido || manter.has(chave);
      return `<li class="video-corte" data-k="${h(k)}">${h(em(c.em_s))}: ${h(deMapaVideo(TIPOS_CORTE, c.tipo) || c.tipo)} (${segVideo(c.dur_s, 2)} s)${textoDe(c.texto) ? ` — “${h(c.texto)}”` : ""}${ouvir(c.em_s)}
        ${podeAjustar && chave ? `<label class="video-check"><input type="checkbox" class="video-manter" value="${h(chave)}"${mantido ? " checked" : ""}> Manter este trecho</label>` : mantido ? ` <span class="selo neutro">mantido</span>` : ""}</li>`; }).join("")}</ul></details>` : ""}</li>`);
  const sug = listaVideo(r.sugestoes);
  if(sug.length) itens.push(`<li id="video-sugestoes">Para ouvir (não foi cortado): ${sug.map(s => `${h(em(s.em_s))}, ${h(deMapaVideo(TIPOS_CORTE, s.tipo) || s.tipo)}${textoDe(s.texto) ? ` “${h(s.texto)}”` : ""}${ouvir(s.em_s)}`).join("; ")}. Se atrapalhar, grave o trecho de novo.</li>`);
  // a legenda
  const trocas = listaVideo(r.trocas);
  if(trocas.length) itens.push(`<li id="video-trocas">Legenda na grafia do roteiro: ${trocas.map(t => `“${h(t.de)}” → “${h(t.para)}”${em(t.em_s) ? ` (${h(em(t.em_s))})` : ""}`).join("; ")}.</li>`);
  const fora = listaVideo(r.fora_do_roteiro), omitido = listaVideo(r.omitido);
  if(fora.length) itens.push(`<li id="video-fora">Falado fora do roteiro (vai na legenda como foi dito): ${fora.map(x => `“${h(x.texto)}”${em(x.em_s) ? ` (${h(em(x.em_s))})` : ""}`).join("; ")}. A aba Vídeo corta cada trecho com um clique.</li>`);
  if(omitido.length) itens.push(`<li id="video-omitido">Do roteiro e não dito (fica fora da legenda): ${omitido.map(x => `“${h(x.texto)}”`).join("; ")}.</li>`);
  const fala = textoDe(r.texto_final);
  if(!parcial){
    const trava = [...new Set([...termosPublicidade(fala).trava, ...termosPeca(fala)])], aviso = termosPublicidade(fala).aviso.filter(x => !trava.some(y => y.includes(x)));
    itens.push(trava.length ? `<li id="video-termos" class="video-trava"><b>Precisa regravar:</b> a fala tem ${trava.map(t => `“${h(t)}”`).join(", ")}, que a publicidade da profissão contábil não usa.</li>`
      : `<li id="video-termos">Termos de publicidade na fala: ${aviso.length ? `${aviso.map(t => `“${h(t)}”`).join(", ")} (confira se é informação, e não propaganda; a aprovação pede confirmação)` : "nenhum"}.</li>`);
    const leg = objVideo(r.legenda), rec = listaVideo(leg.recusados);
    itens.push(`<li id="video-legenda-resumo">Legenda: ${numVideo(leg.blocos) ?? 0} bloco(s), ${leg.estilo === "compacta" ? "compacta (1 linha)" : "normal (até 2 linhas)"}${leg.gancho ? ", com o texto do gancho de 0 a 3 s" : ""}${numVideo(leg.editados) ? `; ${numVideo(leg.editados)} bloco(s) editado(s)` : ""}.
      ${rec.length ? `<span class="video-recusados">Edição recusada: ${rec.map(x => `bloco ${h(x.bloco)}, ${h(deMapaVideo(MOTIVOS_LEGENDA, x.motivo) || x.motivo)}`).join("; ")}.</span>` : ""}</li>`);
    const lufs = numVideo(saida.lufs ?? conf.lufs), pico = numVideo(saida.pico_dbtp ?? conf.pico_dbtp), audio = objVideo(r.audio);
    const ra = numVideo(audio.ruido_antes_db), rd = numVideo(audio.ruido_depois_db);
    // ruído "reduzido" só com a medida: o ruído de fundo em relação à voz caiu (o relatório traz os dois números)
    if(lufs !== null) itens.push(`<li id="video-som">Som: volume ${segVideo(lufs)} LUFS (o padrão das redes é −14)${pico !== null ? `, pico ${segVideo(pico)} dBTP` : ""}${ra !== null && rd !== null && rd < ra - 1 ? `; ruído de fundo ${segVideo(ra - rd)} dB mais baixo em relação à voz` : ""}.</li>`);
    if(conf.codec) itens.push(`<li id="video-imagem">Imagem: 1080×1920, ${h(conf.fps || 30)} quadros por segundo${entrada.clipes ? ` (gravação: ${h(entrada.clipes)} clipe(s), ${segVideo(entrada.duracao_s)} s${entrada.resolucao ? `, ${h(String(entrada.resolucao).replace("x", "×"))}` : ""}${entrada.hdr ? ", HDR convertido" : ""}${entrada.girado ? ", girado" : ""})` : ""}.</li>`);
    if(conf.moov_inicio && conf.sem_edit_list) itens.push(`<li id="video-formato">Formato aceito pelo Instagram e pelo Facebook${conf.sem_gps ? "; localização do celular removida" : ""}.</li>`);
    itens.push(`<li>Confira nos 4 quadros da prévia: o fundo, as pessoas e a posição da legenda.</li>`);
  }
  const tr = objVideo(r.transcricao), cob = numVideo(r.cobertura);
  if(numVideo(tr.segundos_audio) !== null) itens.push(`<li id="video-transcricao" class="sub">Transcrição: ${segVideo(tr.segundos_audio)} s de áudio (${tr.servico === "azure_rapido" ? "Azure, modo rápido" : "Azure gratuita"}), ${numVideo(tr.palavras) ?? 0} palavra(s)${cob !== null ? `; ${Math.round(100 * cob)}% do roteiro reconhecido` : ""}.</li>`);
  const lista = itens.filter(x => x.startsWith("<li")), fora_lista = itens.filter(x => !x.startsWith("<li"));
  return `<div class="video-relatorio" id="video-relatorio"><h3>${parcial ? "Relatório parcial" : "Vídeo corrigido"} — gravação ${h(v.versao)}</h3>${fora_lista.join("")}<ul>${lista.join("")}</ul></div>`;
}
/* As marcas dos ajustes apontam o trecho pelo que ele é, e não pela posição na lista (o robô alinha de novo a cada rodada, e a
   numeração muda): a divergência pelo id (o instante e o texto dela) e o corte pela chave "<clipe>:<quadro>" (onde começa o que ele
   corta). A que não confere com nenhum item do relatório novo fica sem efeito. */
const ID_DIVERGENCIA = /^[0-9a-f]{16}$/, CHAVE_CORTE = /^\d{1,2}:\d{1,6}b{0,3}$/;
const listaMarcas = (v, forma) => (Array.isArray(v) ? v : []).filter(x => typeof x === "string" && forma.test(x));
// o relatório é parcial (robo: parcial true; o concluir grava false); sem a marca, o do vídeo pronto ou para regravar é o final
const relatorioParcial = v => { const r = objVideo(v.relatorio); return r.parcial === true || (r.parcial !== false && !["pronto", "regravar"].includes(v.situacao)); };

/* ------------------------------------------------------------- a prévia */
function htmlPrevia(){
  const ev = estadoVideo(), pv = ev.previa, v = ev.atual;
  if(!pv || !v || pv.id !== v.id) return `<div class="acoes"><button class="btn" type="button" data-acao="video-previa" data-id="${h(v?.id || "")}">Ver o vídeo corrigido</button>
    <span class="sub">Link de 10 minutos, só para quem está logado; quem viu fica registrado.${ehAdmin() ? " A aprovação fica amarrada ao vídeo que você abrir aqui." : ""}</span></div>`;
  const quadros = Array.isArray(objVideo(v.relatorio).quadros_ms) ? objVideo(v.relatorio).quadros_ms : [];
  return `<video id="video-player" controls playsinline preload="metadata" src="${h(pv.video)}"></video>
    <div class="video-quadros">${pv.quadros.map((q, i) => `<figure><img src="${h(q)}" alt="Quadro ${i + 1} do vídeo corrigido">
      <figcaption class="sub">Quadro ${i + 1}${numVideo(quadros[i]) !== null ? `, aos ${segVideo(quadros[i] / 1000)} s` : ""}</figcaption></figure>`).join("")}</div>
    <p class="sub">Aberto às ${h(new Date(pv.em).toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"}))}; o link vale 10 minutos (vencido, a tela pede outro sozinha).</p>`;
}
async function abrirPreviaVideo(id, silencioso){
  const ev = estadoVideo(), v = ev.atual;
  if(!v || v.id !== id) throw new ErroApi("A gravação mudou: recarregue a peça.");
  const r = await funcaoVideo("previa", {id});
  if(!linkVideoOk(r?.video) || !Array.isArray(r?.quadros) || r.quadros.length !== 4 || !r.quadros.every(linkVideoOk) || !/^[0-9a-f]{64}$/.test(String(r?.sha256)))
    throw new ErroApi("A função devolveu a prévia fora do formato.");
  if(r.sha256 !== v.sha256) throw new ErroApi("O vídeo corrigido mudou enquanto a prévia abria: recarregue a peça.");
  ev.previa = {id, sha256:r.sha256, video:r.video, quadros:r.quadros, em:Date.now()};
  ev.visto = {id, sha256:r.sha256};                 // o que a aprovação manda (videoParaAprovar)
  const box = $("#video-previa"); if(box) box.innerHTML = htmlPrevia();
  ligarPlayerVideo();
  if(!silencioso) $("#video-player")?.scrollIntoView({block:"nearest"});
}
/* O link venceu (10 minutos) e o <video> deu erro: pede outro uma vez (sem repetir sem parar) */
function ligarPlayerVideo(){
  const pl = $("#video-player"); if(!pl || pl.dataset.ligado) return;
  pl.dataset.ligado = "1";
  pl.addEventListener("error", () => { const pv = estadoVideo().previa;
    if(pv && !pv.renovado && Date.now() - pv.em > 60000){ pv.renovado = true; abrirPreviaVideo(pv.id, true).catch(() => {}); } });
}

/* ------------------------------------------------------------- os ajustes */
/* Do administrador, depois de ouvir: "Manter este trecho" e "A transcrição errou" (no relatório), o editor de legenda (palavra por
   palavra), legenda compacta, sem o gancho e refazer a cartela. Tudo vai num radar_video_ajustar só; o robô monta de novo, sem
   transcrever de novo. */
function blocoAjustes(v){
  const r = objVideo(v.relatorio), leg = objVideo(r.legenda), aj = objVideo(v.ajustes), blocos = listaVideo(leg.lista);
  const cartelaNova = linhasCartela(v.fala_pessoa), mudouCartela = JSON.stringify(cartelaNova) !== JSON.stringify(v.cartela_linhas || []);
  return `<div class="video-ajustes painel" id="video-ajustes"><h3>Ajustes do administrador</h3>
    <p class="sub">Junto com o que estiver marcado no relatório (“Manter este trecho” e “A transcrição errou”). O vídeo é montado de novo; o áudio não muda.</p>
    ${blocos.length ? `<details class="video-legenda"><summary>Editar a legenda (${blocos.length} bloco${blocos.length > 1 ? "s" : ""})</summary>
      <p class="sub">Troque palavra por palavra, com o mesmo número de palavras: cada palavra nova é a do roteiro ou parecida com a que estava; número, data, mês e termo do glossário não mudam aqui. O robô confere de novo e lista o que recusar.</p>
      ${blocos.map((b, i) => { const u = numVideo(b.u), n = numVideo(b.palavras), ok = Number.isInteger(u) && Number.isInteger(n);
        return `<div class="video-bloco"><label for="video-leg-${i}">${numVideo(b.em_s) !== null ? `Aos ${segVideo(b.em_s)} s` : `Bloco ${i + 1}`} · ${ok ? `${n} palavra${n === 1 ? "" : "s"}` : "não editável"}</label>
          <input id="video-leg-${i}" type="text" class="video-legenda-texto" maxlength="120" value="${h(b.texto)}" data-original="${h(b.texto)}" data-bloco="${i}"${ok ? ` data-u="${u}" data-n="${n}"` : " disabled"}></div>`; }).join("")}</details>` : ""}
    <label class="video-check"><input type="checkbox" id="video-compacta"${aj.estilo === "compacta" ? " checked" : ""}> Legenda compacta (1 linha, letra menor: quando a legenda cobre a boca)</label>
    ${v.gancho ? `<label class="video-check"><input type="checkbox" id="video-sem-gancho"${aj.sem_gancho === true ? " checked" : ""}> Sem o texto do gancho (0 a 3 s)</label>` : ""}
    <label class="video-check"><input type="checkbox" id="video-refazer-cartela"> Refazer a cartela com as Configurações e Pessoas e termos de hoje${mudouCartela ? ` <span class="selo alerta">mudou: ${h(cartelaNova.join(" / "))}</span>` : ""}</label>
    <div class="acoes"><button class="btn" type="button" data-acao="video-ajustar" data-id="${h(v.id)}">Aplicar os ajustes e montar de novo</button></div></div>`;
}
/* As recusas do editor de legenda, como o robô (alinhar._edicao): o texto, o número de palavras, o sentido (números, meses e termos do
   glossário) e cada palavra (igual a uma do roteiro PERTO do bloco — `perto`, as letras que o robô manda em cada bloco da lista — ou
   parecida, ≥ 0,6, com a que estava). null = passa; senão o código do motivo. O que o robô recusa, a tela recusa antes
   (testes/test_radar_telas.py compara os dois, caso a caso); a tela é mais rígida só no número escrito de outro jeito ("20" e "vinte",
   "dois" e "duas": o mesmo valor para o robô). Sem o `perto` (o relatório de antes dele), vale a fala inteira do roteiro. */
const MESES_VIDEO = new Set(["janeiro", "fevereiro", "marco", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"]);
const EXTENSO_VIDEO = new Set(("zero dois duas tres quatro cinco seis sete oito nove dez onze doze treze catorze quatorze quinze dezesseis dezessete dezoito " +
  "dezenove vinte trinta quarenta cinquenta sessenta setenta oitenta noventa cem cento duzentos duzentas trezentos trezentas quatrocentos quatrocentas " +
  "quinhentos quinhentas seiscentos seiscentas setecentos setecentas oitocentos oitocentas novecentos novecentas mil milhao milhoes bilhao bilhoes " +
  "primeiro primeira segundo segunda terceiro terceira quarto quarta quinto quinta sexto sexta setimo setima oitavo oitava nono nona decimo decima " +
  "reais real centavos").split(" "));
const COMUNS_VIDEO = new Set(["das", "dar", "mas"]);   // termo de uma palavra que também é palavra do dia a dia: só em maiúsculas (numeros.COMUNS)
// os termos do glossário pela chave do robô: as letras juntas ("Simples Nacional" → simplesnacional, "PGDAS-D" → pgdasd)
function termosDoGlossario(){
  const g = Array.isArray(confVideo().glossario) ? confVideo().glossario : [];
  return new Set(g.filter(t => typeof t === "string").map(letrasFala).filter(k => k.length >= 2));
}
const termoDaPalavra = (w, termos) => { const l = letrasFala(w); return termos.has(l) && (!COMUNS_VIDEO.has(l) || /\p{Lu}/u.test(w)) ? l : ""; };
function sentidoDaPalavra(w, termos){
  if(/[\d$]/.test(w)) return "n" + w.replace(/[^0-9A-Za-z%º°ª$\/]/g, "");              // "20", "30/10", "13º", "R$", "US$"
  const l = letrasFala(w);
  if(MESES_VIDEO.has(l)) return "m" + l;
  if(EXTENSO_VIDEO.has(l)) return "e" + l;
  const t = termoDaPalavra(w, termos);
  return t ? "t" + t : "";
}
// os termos do texto, como numeros.fichas: até 6 palavras seguidas cujas letras, juntas, são as de um termo ("e social", "Simples Nacional")
function sentidoDoTexto(ws, termos){
  const ls = ws.map(letrasFala), r = [];
  for(let i = 0; i < ls.length; i++)
    for(let tam = Math.min(6, ls.length - i); tam >= 1; tam--){
      const k = ls.slice(i, i + tam).join("");
      if(ls[i] && termos.has(k) && (tam > 1 || termoDaPalavra(ws[i], termos))){ r.push(k); i += tam - 1; break; }
    }
  return r.join("|");
}
/* SequenceMatcher.ratio do difflib (sem lixo: palavras curtas), para a semelhança das letras */
function razaoVideo(a, b){
  if(!a.length && !b.length) return 1;
  const b2j = {}; [...b].forEach((c, j) => (b2j[c] ||= []).push(j));
  const maior = (alo, ahi, blo, bhi) => { let bi = alo, bj = blo, bk = 0, j2len = {};
    for(let i = alo; i < ahi; i++){ const novo = {};
      for(const j of b2j[a[i]] || []){ if(j < blo) continue; if(j >= bhi) break; const k = novo[j] = (j2len[j - 1] || 0) + 1; if(k > bk){ bi = i - k + 1; bj = j - k + 1; bk = k; } }
      j2len = novo; }
    return [bi, bj, bk]; };
  let m = 0; const fila = [[0, a.length, 0, b.length]];
  while(fila.length){ const [alo, ahi, blo, bhi] = fila.pop(), [i, j, k] = maior(alo, ahi, blo, bhi);
    if(k){ m += k; if(alo < i && blo < j) fila.push([alo, i, blo, j]); if(i + k < ahi && j + k < bhi) fila.push([i + k, ahi, j + k, bhi]); } }
  return 2 * m / (a.length + b.length);
}
function recusaLegenda(velho, novo, n, perto, admin){
  // v0.138.0: bloco vazio = excluir a legenda do bloco; só o administrador pode (o robô aplica deixando as unidades sem texto)
  if(!novo) return admin ? "" : "texto_invalido";
  if(novo.length > 120 || /[{}\\<>\u0000-\u001f\u007f]/.test(novo)) return "texto_invalido";
  const vs = velho.split(" ").filter(Boolean), ns = novo.split(" ").filter(Boolean);
  const termos = termosDoGlossario();
  const doRoteiro = new Set((Array.isArray(perto) ? perto : String(perto || "").split(/\s+/)).map(letrasFala).filter(Boolean));
  const parecida = (ve, no) => sentidoDaPalavra(ve, termos) === sentidoDaPalavra(no, termos)
    && (letrasFala(ve) === letrasFala(no) || doRoteiro.has(letrasFala(no)) || razaoVideo(letrasFala(ve), letrasFala(no)) >= 0.6);
  // v0.139.0: só o administrador pode TIRAR palavra(s) que a IA transcreveu errado: menos palavras que o bloco; as que ficam casam na ordem
  if(admin && ns.length && ns.length < n && vs.length === n){
    let j = 0;
    for(const ve of vs) if(j < ns.length && parecida(ve, ns[j])) j++;
    return j === ns.length ? null : "palavra_diferente";
  }
  if(ns.length !== n || vs.length !== ns.length) return "numero_de_palavras";
  if(sentidoDoTexto(vs, termos) !== sentidoDoTexto(ns, termos)) return "numero_ou_termo";
  for(let i = 0; i < vs.length; i++){
    if(sentidoDaPalavra(vs[i], termos) !== sentidoDaPalavra(ns[i], termos)) return "numero_ou_termo";
    const lv = letrasFala(vs[i]), ln = letrasFala(ns[i]);
    if(ln !== lv && !doRoteiro.has(ln) && razaoVideo(lv, ln) < 0.6) return "palavra_diferente";
  }
  return null;
}
/* Os ajustes da tela: os de antes (as edições da legenda ficam: o robô já aplicou, e a chave "u:n" aponta as palavras do alinhamento,
   que não muda com os cortes) e o que está marcado agora. As edições vão numa LISTA [["u:n", "texto"], …], na ordem em que o robô
   aplica: a nova, no fim, vale sobre a antiga que cai no mesmo trecho (num objeto, o jsonb devolveria as chaves em outra ordem e a
   antiga desfaria a nova em silêncio). */
function ajustesDaTela(v){
  const antes = objVideo(v.ajustes), aj = {}, blocos = listaVideo(objVideo(objVideo(v.relatorio).legenda).lista);
  const manter = [...document.querySelectorAll("#video-reel .video-manter:checked")].map(c => c.value).filter(x => CHAVE_CORTE.test(x));
  const errou = [...document.querySelectorAll("#video-reel .video-errou:checked")].map(c => c.value).filter(x => ID_DIVERGENCIA.test(x));
  if(manter.length) aj.manter = manter;
  if(errou.length) aj.transcricao_errou = errou;
  // v0.40.0: as aceitas ("quis dizer o mesmo") ficam valendo na montagem nova (radar_video_ajustar substitui a lista: vai a de antes)
  const aceitas = listaMarcas(antes.aceitas, ID_DIVERGENCIA);
  if(aceitas.length) aj.aceitas = aceitas;
  let legenda = edicoesLegenda(antes.legenda);
  for(const c of document.querySelectorAll("#video-reel .video-legenda-texto:not(:disabled)")){
    const novo = c.value.replace(/\s+/g, " ").trim(), u = c.dataset.u, n = Number(c.dataset.n);
    if(novo === c.dataset.original) continue;
    const perto = blocos[Number(c.dataset.bloco)]?.perto;
    // o mesmo critério da aba Vídeo: o administrador pode excluir o bloco ou tirar palavra (sem o admin, a tela recusava)
    const motivo = recusaLegenda(c.dataset.original, novo, n, Array.isArray(perto) ? perto : v.fala_roteiro, ehAdmin());
    if(motivo) throw new ErroApi(`Legenda (${c.labels?.[0]?.textContent?.split(" · ")[0] || "bloco"}): ${MOTIVOS_LEGENDA[motivo]}.`);
    legenda = legenda.filter(([k]) => k !== u && !k.startsWith(u + ":"));
    legenda.push([`${u}:${n}`, novo]);
  }
  if(legenda.length) aj.legenda = legenda;
  if($("#video-compacta")?.checked) aj.estilo = "compacta";
  if($("#video-sem-gancho")?.checked) aj.sem_gancho = true;
  return aj;
}
/* As edições da legenda guardadas: a lista [["u:n", "texto"], …] (na ordem) ou o objeto de antes */
const edicoesLegenda = x => Array.isArray(x) ? x.filter(e => Array.isArray(e) && e.length === 2 && typeof e[0] === "string" && typeof e[1] === "string").map(([k, t]) => [k, t])
  : Object.entries(objVideo(x)).filter(([, t]) => typeof t === "string");
const ajustesIguais = (a, b) => {
  // manter e transcricao_errou em qualquer ordem; a legenda, na ordem (é a ordem em que o robô aplica);
  // v0.78.0: a capa comparada pelo conteúdo (o jsonb do banco reordena as chaves) e o null dela vale como ausente
  const capaCanon = c => c && typeof c === "object" ? [textosVideo(c.linhas), textoDe(c.categoria), textoDe(c.subtitulo)] : null;
  // v0.165.0: o molde na forma normal (moldeNormal: as chaves sempre na mesma ordem)
  const ord = x => JSON.stringify(Object.keys(x).sort().map(k => [k, k === "legenda" ? edicoesLegenda(x[k]) : k === "capa" ? capaCanon(x[k]) : k === "molde" ? moldeNormal(x[k])
    : Array.isArray(x[k]) ? x[k].map(String).sort() : x[k]]));
  const sem = x => { const y = {...objVideo(x)}; if(y.estilo === "normal") delete y.estilo; if(y.sem_gancho === false) delete y.sem_gancho;
    if(y.capa === null || y.capa === undefined) delete y.capa; if(!objVideo(y.molde).modelo) delete y.molde; return y; };
  return ord(sem(a)) === ord(sem(b)); };

/* ------------------------------------------- depois de desenhar: a sondagem da situação */
/* Enquanto o vídeo está na fila ou com o robô, a tela pergunta ao banco de VIDEO_INTERVALO em VIDEO_INTERVALO (só a linha do vídeo)
   e refaz só o quadro do corretor; para com a aba oculta (visibilitychange) e quando a peça sai da tela. */
function depoisDeDesenharVideo(atraso){
  const ev = estadoVideo();
  clearTimeout(ev.relogio);
  if(!ev.visibilidade){ ev.visibilidade = true; document.addEventListener("visibilitychange", () => { if(!document.hidden) depoisDeDesenharVideo(500); }); }
  ligarPlayerVideo();
  const v = ev.atual;
  if(!v || !$("#video-reel") || !["na_fila", "processando"].includes(v.situacao)) return;
  ev.relogio = setTimeout(sondarVideo, atraso ?? VIDEO_INTERVALO);
}
async function sondarVideo(){
  const ev = estadoVideo(), v = ev.atual, caixa = $("#video-reel");
  if(!v || !caixa || Number(caixa.dataset.peca) !== v.peca_id || E.aba !== "pauta" || E.pauta.peca !== v.peca_id || document.hidden) return;
  let novo = null;
  try{ [novo] = await ler("radar_videos", {select:CAMPOS_VIDEO, id:"eq." + v.id}); }
  catch(e){ depoisDeDesenharVideo(); return; }
  if(estadoVideo().atual?.id !== v.id || !$("#video-reel")) return;                       // a tela mudou enquanto o banco respondia
  if(novo && (novo.atualizado_em !== v.atualizado_em || novo.situacao !== v.situacao)){
    ev.atual = novo;
    const c = $("#video-corpo"), s = $("#video-selo");
    if(c) c.innerHTML = corpoVideo();
    if(s) s.innerHTML = seloVideo(novo);
    if(novo.situacao !== v.situacao && ["pronto", "regravar", "erro"].includes(novo.situacao))
      recado(novo.situacao === "pronto" ? "Vídeo corrigido pronto: veja o relatório e a prévia." : novo.situacao === "regravar" ? "O vídeo corrigido ficou pronto, mas precisa regravar: veja o relatório." : "O corretor parou com erro: veja o motivo no quadro do vídeo.", novo.situacao === "pronto" ? false : "aviso");
  }
  depoisDeDesenharVideo();
}

/* ------------------------------------------- o que a aprovação do reel usa (radar-pauta.js) */
/* O sha256 do vídeo que o administrador abriu na prévia: é o que a aprovação manda (radar_pauta_aprovar confere com o vídeo pronto). */
function videoParaAprovar(){
  const ev = estadoVideo(), v = ev.atual, visto = ev.visto;
  if(!v || v.situacao !== "pronto" || !v.sha256) throw new ErroApi("O reel só é aprovado com o vídeo corrigido pronto (quadro Corretor de vídeo).");
  if(!visto || visto.id !== v.id || visto.sha256 !== v.sha256)
    throw new ErroApi("Abra a prévia (“Ver o vídeo corrigido”) e assista antes de aprovar: a aprovação fica amarrada ao vídeo que você viu.");
  return v.sha256;
}
/* Os termos de publicidade no que está gravado no vídeo — a fala transcrita (texto_final: a legenda do vídeo), o texto do gancho (a
   cópia da chamada no envio, que pode ser diferente da chamada de hoje) e o texto extra da cartela que o robô gravou — e a duração: o
   que trava vira "Precisa regravar"; o aviso, confirmação na aprovação (conferirPecaTela, radar-pauta.js) */
function conferenciaDoVideo(){
  const ev = estadoVideo(), v = ev.atual, travas = [], avisos = [];
  if(!v || !E.pauta.aberta || E.pauta.aberta.formato !== "reel" || v.peca_id !== E.pauta.aberta.id) return {travas, avisos};
  const r = objVideo(v.relatorio), fala = textoDe(r.texto_final);
  const gancho = objVideo(v.ajustes).sem_gancho === true ? "" : textoDe(v.gancho), extra = textoDe(r.cartela_extra);
  const trava = [...new Set([...termosPublicidade(fala).trava, ...termosPeca(fala)])];
  if(trava.length) travas.push(`Precisa regravar: a fala do vídeo tem ${trava.map(t => `“${t}”`).join(", ")}. A publicidade da profissão contábil informa, não vende: grave de novo sem ${trava.length > 1 ? "esses termos" : "esse termo"}.`);
  const noGancho = [...new Set([...termosPublicidade(gancho).trava, ...termosPeca(gancho)])], naCartela = [...new Set([...termosPublicidade(extra).trava, ...termosPeca(extra)])];
  if(noGancho.length) travas.push(`O texto do gancho gravado no vídeo tem ${noGancho.map(t => `“${t}”`).join(", ")}: o administrador marca “Sem o texto do gancho” nos ajustes, ou envie a gravação de novo com a chamada reescrita.`);
  if(naCartela.length) travas.push(`O texto extra da cartela gravado no vídeo tem ${naCartela.map(t => `“${t}”`).join(", ")}: troque em Configurações → Corretor de vídeo e refaça a cartela nos ajustes.`);
  const aviso = termosPublicidade(fala, gancho, extra).aviso.filter(x => ![...trava, ...noGancho, ...naCartela].some(y => y.includes(x)));
  if(aviso.length) avisos.push(`Termos que a publicidade contábil evita no que está gravado no vídeo (fala, gancho, cartela): ${aviso.map(t => `“${t}”`).join(", ")}. Confira se é informação, e não propaganda.`);
  const dur = numVideo(v.duracao_final) ?? numVideo(objVideo(r.saida).duracao_s), max = limiteDuracaoVideo();
  if(dur !== null && dur > max) avisos.push(`O vídeo tem ${segVideo(dur)} s, acima da meta de ${max} s (Configurações → Corretor de vídeo): confirme que é isso mesmo.${dur > 90 ? " Acima de 90 s o Facebook não aceita reel pela API: publique só no Instagram." : ""}`);
  return {travas, avisos};
}
/* Na peça aprovada à mão: "Baixar o vídeo aprovado" (link de 300 s, depois que o banco confere o termo de hoje e o hash aprovado) */
const botaoBaixarVideo = () => `<button class="btn sec" type="button" data-acao="video-baixar">Baixar o vídeo aprovado</button>`;

/* ------------------------------------------- Configurações: o diagnóstico (só o administrador) */
async function diagnosticoVideo(){
  const box = $("#diag-video"); if(!box) return;
  box.innerHTML = `<p class="sub">Testando…</p>`;
  try{
    const r = await funcaoVideo("diagnostico");
    box.innerHTML = `<ul class="diag">${listaVideo(r?.itens).map(i => `<li>${selo(i.ok ? "ok" : "falta", i.ok ? "ok" : "erro")} <b>${h(i.item)}</b>: ${h(i.detalhe)}</li>`).join("")}</ul>
      <p class="sub">${r?.tudo_certo ? "Tudo certo." : "Corrija o que falta (passo a passo no LEIAME)."} Função radar-video v${h(r?.versao || "?")}.</p>`;
  }catch(e){ box.innerHTML = `<div class="aviso erro">${h(e.message)}</div>`; }
}

/* O fim do envio (a função confere os clipes no armazenamento e põe na fila). Se falhar com os clipes já no armazenamento (falta um,
   tempo esgotado, rede), o quadro sai do "Enviando… 100%" e volta ao "Continuar o envio", com os arquivos ainda na tela. */
async function concluirEnvio(pid, id){
  try{ return await funcaoVideo("envio_concluido", {id}); }
  catch(e){
    await depoisDoVideo(pid).catch(() => {});
    throw new ErroApi(`${String(e.message || "").replace(/[\s.]*$/, "")}. Depois, clique em “Continuar o envio” (os arquivos continuam escolhidos nesta tela).`, e.status);
  }
}

/* ====================================================================
   v0.33.0: a aba Vídeo — o editor do vídeo corrigido
   A aba lista os reels com vídeo (o vivo de cada peça) e abre o EDITOR: a prévia, a linha do tempo com as palavras da legenda, os
   cortes (o começo, o fim e trechos do meio), o texto da legenda palavra por palavra, o estilo (tamanho, posição e cor, só a paleta da
   Artecon: radar_video_paleta), o texto do gancho, o texto extra da cartela e a capa. Só o administrador muda; o editor só vê (o
   leitor não vê a aba: o vídeo tem o rosto e a voz da equipe). As mudanças ficam SÓ na memória desta tela (E.video.aba.rascunhos,
   por vídeo: nada no localStorage, nem a fala) até "Montar de novo com estas mudanças" (radar_video_editar): o robô monta outra
   rodada SEM transcrever de novo. A prévia pula os cortes novos no próprio navegador, sobre o vídeo já montado.
   Os cortes, o começo, o fim e a capa vão em QUADROS (1/30 s) da linha original (os clipes em sequência): a tela converte o instante
   do vídeo que o administrador vê pelo "mapa" que o robô gravou no relatório (qDoVideo; tDoQ é o contrário), e a duração depois de
   montar é a mesma conta do banco e do robô (duracaoEstimadaVideo). Quem trava de verdade é o banco: a tela só ajuda e confere antes.
   ==================================================================== */
const CHAVES_EDITOR_VIDEO = ["cortar", "inicio_q", "fim_q", "capa_q", "legenda_tamanho", "legenda_posicao", "legenda_cor", "cartela_extra"];
const ABA_VIDEO_FPS = 30;
const ABA_VIDEO_LIMITES = {min:5, max:900, fala:2, cortes:30, corteMin:3};   // v0.33.0: o teto é o da API do Instagram (15 min); a meta das Configurações é só aviso
const ABA_VIDEO_CAMPOS = CAMPOS_VIDEO + ",palavras_tentativa,rodada";
const ABA_VIDEO_SEM_BANCO = `<div class="aviso erro" id="vaba-sem-banco">A aba Vídeo precisa do banco desta versão: o administrador roda o <b>sql/radar-setup-v0.50.0.sql</b> (Supabase → SQL Editor) e recarrega esta página.</div>`;
const abaVideo = () => (estadoVideo().aba ||= {filtro:"futuro", rascunhos:{}, previaLigada:true, abertas:{cortes:true}});
const ehEditorVideo = v => CHAVES_EDITOR_VIDEO.some(k => Object.prototype.hasOwnProperty.call(objVideo(v?.ajustes), k));
const inteiroVideo = x => Number.isInteger(x) ? x : null;

/* ------------------------------------------------------------- o mapa (a linha original) */
const mapaVideo = v => { const m = objVideo(objVideo(v?.relatorio).mapa);
  return Number.isInteger(m.linha_q) && Array.isArray(m.trechos) && Array.isArray(m.faixas) ? m : null; };
/* o quadro da linha original do instante t do vídeo corrigido (null: depois da fala, na cartela) — cortes.original do robô */
function qDoVideo(mapa, t){
  const q = Math.floor(Number(t) * ABA_VIDEO_FPS + 1e-6); let acum = 0;
  for(const [qa, qb] of mapa.trechos){ if(q < acum + (qb - qa)) return qa + Math.max(0, q - acum); acum += qb - qa; }
  return null;
}
/* o instante no vídeo corrigido do quadro q da linha original e se ele ficou (false: caiu num corte, levado à emenda) — cortes.video_de */
function tDoQ(mapa, q){
  let acum = 0;
  for(const [qa, qb] of mapa.trechos){
    if(q < qa) return [acum / ABA_VIDEO_FPS, false];
    if(q < qb) return [(acum + q - qa) / ABA_VIDEO_FPS, true];
    acum += qb - qa;
  }
  return [acum / ABA_VIDEO_FPS, false];
}
const falaDoVideoS = mapa => mapa.trechos.reduce((s, [a, b]) => s + b - a, 0) / ABA_VIDEO_FPS;
/* o quadro q fica depois de montar com estes ajustes? (radar_video_edicao_duracao no banco, cortes._fica no robô) */
function quadroFicaVideo(mapa, aj, q){
  const manter = new Set((Array.isArray(aj.manter) ? aj.manter : []).filter(x => typeof x === "string"));
  const ini = inteiroVideo(aj.inicio_q), fim = inteiroVideo(aj.fim_q), cortar = Array.isArray(aj.cortar) ? aj.cortar : [];
  return mapa.faixas.some(([a, b]) => q >= a && q < b) && !listaVideo(mapa.automaticos).some(x => q >= x.de && q < x.ate && !manter.has(x.chave))
    && !cortar.some(([a, b]) => q >= a && q < b) && (ini === null || q >= ini) && (fim === null || q < fim);
}
const quadrosQueFicamVideo = (mapa, aj) => { const out = []; for(let q = 0; q < Math.min(mapa.linha_q, 29000); q++) if(quadroFicaVideo(mapa, aj, q)) out.push(q); return out; };
const falaEstimadaQVideo = (mapa, aj) => quadrosQueFicamVideo(mapa, aj).length;
const cartelaSVideo = () => { const n = numVideo(confVideo().cartela_s); return n !== null && n >= 2 && n <= 5 ? n : 3; };
/* o pad do fim (o último quadro parado, como o robô monta): o vídeo precisa de 0,45 s depois da última palavra que fica. O último trecho
   é a última sequência de quadros que ficam, dentro da faixa do clipe; a última palavra é a que termina mais tarde entre as que passam
   por ele (mapa.palavras, [ini, fim] em ms; cortada no meio, termina onde o trecho termina; nenhuma, o começo do trecho) */
function padEstimadoVideo(mapa, ficam){
  if(!ficam.length) return 0;
  const qb = ficam[ficam.length - 1] + 1, f = mapa.faixas.filter(([a, b]) => qb - 1 >= a && qb - 1 < b).map(([a]) => a);
  const f0 = f.length ? Math.min(...f) : qb - 1; let i = ficam.length - 1;
  while(i > 0 && ficam[i - 1] === ficam[i] - 1 && ficam[i - 1] >= f0) i--;
  const qa = ficam[i], fins = listaVideo(mapa.palavras).filter(w => Array.isArray(w) && w.length === 2 && w.every(Number.isFinite) && w[0] * 3 < qb * 100 && w[1] * 3 > qa * 100).map(w => w[1]);
  const u = fins.length ? Math.min(Math.max(...fins) * 3 / 100, qb) : qa;
  return Math.max(0, Math.ceil(u - qb + 13.5 - 1e-6));                                      // 13,5 quadros = 0,45 s
}
/* a duração depois de montar: a fala que fica + o pad do fim + a cartela − 0,4 s da transição, arredondada como o numeric do banco */
function duracaoEstimadaVideo(mapa, aj, cartela_s = cartelaSVideo()){
  const ficam = quadrosQueFicamVideo(mapa, objVideo(aj)), total = ficam.length + padEstimadoVideo(mapa, ficam);
  // v0.165.0: no molde, a abertura (1,6 s = 48 quadros) vem antes da fala; o final é a cartela (− 0,4 s da transição) ou 1,5 s no molde
  const mo = objVideo(aj).molde;
  if(mo && typeof mo === "object") return Math.floor((MOLDE_ABERTURA_Q + total + (mo.final === "molde" ? MOLDE_FINAL_Q : 30 * cartela_s - 12)) / 3 + 0.5 + 1e-9) / 10;
  return Math.floor((total - 12 + 30 * cartela_s) / 3 + 0.5 + 1e-9) / 10;                // (quadros − 0,4 s + cartela) × 10 / 30
}

/* ------------------------------------------------------------- v0.165.0: o REEL NO MOLDE (a escolha na aba Vídeo)
   A gravação entra num dos 7 modelos aprovados (radar-molde-reel.js: o MESMO desenho da prévia daqui e do robô do corretor). A tela
   guarda a escolha em ajustes.molde (radar_video_editar; o banco confere a forma, radar_video_molde_falta, e o boletim pago) e o robô
   monta de novo, sem transcrever. Os textos vêm sozinhos da peça (o título da capa, o roteiro, os cartões) e se editam aqui. */
const MOLDE_MODELOS = ["tela-cheia", "moldura", "cartao", "cartao-escuro", "lista", "plantao", "janela"];
const MOLDE_NOMES = {"tela-cheia":"Tela cheia", moldura:"Moldura", cartao:"Cartão", "cartao-escuro":"Cartão escuro", lista:"Lista com ícones", plantao:"Plantão", janela:"Janela"};
const MOLDE_ABERTURA_Q = 48, MOLDE_FINAL_Q = 45, MOLDE_CENA_MIN_S = 2.5, MOLDE_FALA_MAX_S = 180;     // os mesmos do robô (molde.py)
const MOLDE_LIMITES = {titulo:40, apoioAbertura:48, fonte:60, texto:90, destaque:40, rotulo:28, apoio:80, item:18, cenas:6};
// o texto como o banco aceita: sem { } \ < > nem controle, os espaços juntos, até n caracteres (cortado na última palavra inteira)
function moldeTexto(x, n){
  const s = String(x ?? "").replace(/[{}\\<>\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim(), a = Array.from(s);
  if(a.length <= n) return s;
  const corte = a.slice(0, n + 1).join(""), i = corte.lastIndexOf(" ");
  return (i >= n * 0.5 ? corte.slice(0, i) : a.slice(0, n).join("")).replace(/[\s,;:–—-]+$/, "").trim();
}
/* a forma que vai ao banco (e a forma comparada: o jsonb reordena as chaves), de um molde do rascunho ou dos ajustes */
function moldeNormal(m){
  if(!m || typeof m !== "object" || Array.isArray(m)) return null;
  const modelo = MOLDE_MODELOS.includes(m.modelo) ? m.modelo : "tela-cheia", ab = objVideo(m.abertura), L = MOLDE_LIMITES;
  const cenas = listaVideo(m.cenas).map(c => {
    const texto = moldeTexto(c.texto, L.texto), destaque = moldeTexto(c.destaque, L.destaque), rotulo = moldeTexto(c.rotulo, L.rotulo), apoio = moldeTexto(c.apoio, L.apoio);
    const itens = (Array.isArray(c.itens) ? c.itens : []).slice(0, 3).map(i => moldeTexto(i, L.item));
    return {texto, ...(destaque && texto.toLocaleLowerCase("pt-BR").includes(destaque.toLocaleLowerCase("pt-BR")) ? {destaque} : {}),
      ...(rotulo ? {rotulo} : {}), ...(apoio ? {apoio} : {}), ...(modelo === "lista" && itens.length === 3 && itens.every(Boolean) ? {itens} : {})};
  }).filter(c => c.texto).slice(0, L.cenas);
  const titulo = moldeTexto(ab.titulo, L.titulo), apoio = moldeTexto(ab.apoio, L.apoioAbertura), fonte = modelo === "plantao" ? moldeTexto(m.fonte, L.fonte) : "";
  return {modelo, camera:m.camera !== false, musica:Number.isInteger(m.musica) && m.musica > 0 ? m.musica : null, final:m.final === "molde" ? "molde" : "cartela",
    abertura:{titulo, ...(apoio ? {apoio} : {})}, cenas, ...(fonte ? {fonte} : {})};
}
/* o molde do rascunho em edição (os campos todos, mesmo vazios: a tela mostra cada um) */
function moldeRascunho(m){
  const ab = objVideo(m.abertura);
  return {modelo:MOLDE_MODELOS.includes(m.modelo) ? m.modelo : "tela-cheia", camera:m.camera !== false,
    musica:Number.isInteger(m.musica) && m.musica > 0 ? m.musica : null, final:m.final === "molde" ? "molde" : "cartela",
    abertura:{titulo:textoDe(ab.titulo), apoio:textoDe(ab.apoio)}, fonte:textoDe(m.fonte),
    cenas:listaVideo(m.cenas).slice(0, MOLDE_LIMITES.cenas).map(c => ({texto:textoDe(c.texto), destaque:textoDe(c.destaque), rotulo:textoDe(c.rotulo), apoio:textoDe(c.apoio),
      itens:[0, 1, 2].map(i => textoDe(textosVideo(c.itens)[i]))}))};
}
/* os textos que vêm sozinhos: o título da capa-arte (ou o assunto) na abertura; as cenas do roteiro (o "Texto na tela" de cada linha,
   sem o gancho e a chamada final), ou os cartões, ou o apoio; o rótulo é a categoria da capa; os 3 ícones da Lista, os títulos dos cartões.
   No máximo uma cena a cada 4 s da fala (o robô dá ao menos 2,5 s a cada uma). */
function moldePadraoVideo(v, p){
  const aj = objVideo(v.ajustes), capa = objVideo(aj.capa), L = MOLDE_LIMITES, m = mapaVideo(v);
  const capaTitulo = textosVideo(capa.linhas).join(" ").trim();
  const titulo = moldeTexto(capaTitulo || p?.assunto || v.titulo || "", L.titulo) || "Artecon informa";
  const fala = m ? falaDoVideoS(m) : numVideo(v.duracao_final) || 30, maxCenas = Math.max(1, Math.min(L.cenas, Math.floor(fala / 4)));
  const cartoes = listaVideo(p?.cartoes).filter(c => textoDe(c.titulo) || textoDe(c.texto));
  let textos = [];
  if(p?.roteiro && typeof reelCenas === "function"){
    try{ textos = reelCenas(p.roteiro, p.chamada).filter(c => c.tipo === "cena").map(c => c.tela); }catch(e){ textos = []; }
  }
  if(!textos.length) textos = cartoes.map(c => [textoDe(c.titulo), textoDe(c.texto)].filter(Boolean).join(": "));
  if(!textos.length) textos = [p?.apoio || p?.assunto || v.titulo || titulo];
  const vistos = new Set(), cenasTxt = textos.map(t => moldeTexto(t, L.texto)).filter(t => t && !vistos.has(t.toLowerCase()) && vistos.add(t.toLowerCase())).slice(0, maxCenas);
  const itens = cartoes.length >= 3 ? cartoes.slice(0, 3).map(c => moldeTexto(textoDe(c.titulo) || textoDe(c.texto), L.item)) : ["", "", ""];
  const rotulo = moldeTexto(capa.categoria, L.rotulo);
  return {modelo:"tela-cheia", camera:true, musica:null, final:"cartela", abertura:{titulo, apoio:moldeTexto(capa.subtitulo, L.apoioAbertura)}, fonte:"",
    cenas:(cenasTxt.length ? cenasTxt : [titulo]).map(texto => ({texto, destaque:"", rotulo, apoio:"", itens:[...itens]}))};
}
/* todos os textos do molde que aparecem no vídeo (para os termos da publicidade) */
const textosMoldeVideo = mo => mo ? [mo.abertura.titulo, mo.abertura.apoio, mo.fonte, ...mo.cenas.flatMap(c => [c.texto, c.destaque, c.rotulo, c.apoio, ...(c.itens || [])])].filter(Boolean) : [];
/* o que falta no molde antes de montar (a mesma regra do banco, em português); null = confere */
function moldeFaltaVideo(r){
  if(!r.molde) return null;
  const mo = moldeNormal(r.molde), cru = listaVideo(r.molde.cenas);
  if(!mo.abertura.titulo) return "Molde: escreva o título da abertura.";
  if(!mo.cenas.length) return "Molde: escreva o texto de pelo menos um trecho.";
  for(const [i, c] of cru.entries()){
    if(!textoDe(c.texto).trim()) continue;
    const d = moldeTexto(c.destaque, MOLDE_LIMITES.destaque);
    if(d && !moldeTexto(c.texto, MOLDE_LIMITES.texto).toLocaleLowerCase("pt-BR").includes(d.toLocaleLowerCase("pt-BR"))) return `Molde: o destaque do trecho ${i + 1} tem de ser um pedaço do texto dele.`;
    const it = (c.itens || []).map(x => moldeTexto(x, MOLDE_LIMITES.item));
    if(mo.modelo === "lista" && it.some(Boolean) && !it.every(Boolean)) return `Molde: os ícones do trecho ${i + 1} são 3 (ou nenhum).`;
  }
  const cabe = conferirMoldeVideo(r);
  if(cabe && cabe.naoCabem.length) return `Molde: o texto do trecho ${cabe.naoCabem.join(", ")} não cabe no modelo ${MOLDE_NOMES[mo.modelo]}: encurte.`;
  return null;
}
/* os textos cabem no lugar do modelo? (o mesmo arranjo do robô: MOLDE_REEL.iniciar); null sem o desenho carregado */
function conferirMoldeVideo(r, modelo){
  const M = window.MOLDE_REEL; if(!M || !r.molde) return null;
  const mo = moldeNormal({...r.molde, modelo:modelo || r.molde.modelo}); if(!mo.cenas.length) return null;
  try{ return M.iniciar({...mo, cenas:M.dividir(mo.cenas, mo.cenas.length * 3), gancho:ganchoDaPreviaMolde(r)}); }catch(e){ return null; }
}
const ganchoDaPreviaMolde = r => !r.sem_gancho && textoDe(r.gancho).trim() ? {texto:r.gancho.replace(/\s+/g, " ").trim(), fim:2.5} : null;
/* v0.165.0: no vídeo montado no molde, a fala começa depois da abertura: o relatório (as palavras, o mapa, os cortes) conta o tempo da
   fala; o player conta o do vídeo. abVideo é a diferença (0 sem molde). */
const abVideo = v => { const n = numVideo(objVideo(objVideo(v?.relatorio).molde).abertura_s); return n !== null && n > 0 && n < 10 ? n : 0; };
const falaNoPlayer = (v, pl) => (pl.currentTime || 0) - abVideo(v);

/* ------------------------------------------------------------- o rascunho (as mudanças ainda não montadas) */
function rascunhoNovoVideo(v){
  const aj = objVideo(v.ajustes);
  return {sha256:v.sha256, cortar:(Array.isArray(aj.cortar) ? aj.cortar : []).map(c => [c[0], c[1]]),
    inicio_q:inteiroVideo(aj.inicio_q), fim_q:inteiroVideo(aj.fim_q), capa_q:inteiroVideo(aj.capa_q),
    tamanho:aj.legenda_tamanho || "M", posicao:aj.legenda_posicao || "baixo", cor:aj.legenda_cor || "marinho", compacta:aj.estilo === "compacta",
    gancho:textoDe(v.gancho), sem_gancho:aj.sem_gancho === true,
    extra:typeof aj.cartela_extra === "string" ? {modo:aj.cartela_extra ? "proprio" : "sem", texto:aj.cartela_extra} : {modo:"config", texto:""},
    // v0.78.0: o título da capa-arte (ajustes.capa); sem ele (envio antigo), os campos ficam vazios e nada muda
    capa:{linhas:[0, 1, 2].map(i => textoDe(textosVideo(objVideo(aj.capa).linhas)[i])),
          categoria:textoDe(objVideo(aj.capa).categoria), subtitulo:textoDe(objVideo(aj.capa).subtitulo)},
    refazer:false, legenda:{}, manter:listaMarcas(aj.manter, CHAVE_CORTE), errou:listaMarcas(aj.transcricao_errou, ID_DIVERGENCIA),
    // v0.165.0: o reel no molde (null = o reel de sempre); "guardado" lembra os textos ao desligar e ligar de novo
    molde:objVideo(aj.molde).modelo ? moldeRascunho(aj.molde) : null, moldeGuardado:null};
}
function rascunhoVideo(v){
  const a = abaVideo(); let r = a.rascunhos[v.id];
  if(r && r.sha256 !== v.sha256){ a.rascunhoPerdido = r.mexido === true; r = null; }     // montado de novo (ou trocado) enquanto a tela guardava
  return (a.rascunhos[v.id] = r || rascunhoNovoVideo(v));
}
/* o rascunho que vai mudar agora (a marca "mexido": só a mudança de verdade conta como perdida, se o vídeo for montado de novo) */
const rascunhoMexidoVideo = v => { const r = rascunhoVideo(v); r.mexido = true; return r; };
/* os cortes em ordem, juntos e dentro da linha (o banco recusa os que se sobrepõem) */
function juntarCortesVideo(lista, linha){
  const ord = lista.map(([a, b]) => [Math.max(0, Math.min(linha, a)), Math.max(0, Math.min(linha, b))]).filter(([a, b]) => b - a >= ABA_VIDEO_LIMITES.corteMin)
    .sort((x, y) => x[0] - y[0] || x[1] - y[1]), out = [];
  for(const c of ord){ if(out.length && c[0] <= out[out.length - 1][1]) out[out.length - 1][1] = Math.max(out[out.length - 1][1], c[1]); else out.push([c[0], c[1]]); }
  return out;
}
/* os ajustes que vão ao banco: os de antes que o editor não mexe (as edições da legenda já aplicadas) e o que está no rascunho */
function ajustesDoEditor(v, r){
  const antes = objVideo(v.ajustes), aj = {}, blocos = listaVideo(objVideo(objVideo(v.relatorio).legenda).lista);
  if(r.manter.length) aj.manter = [...r.manter];
  if(r.errou.length) aj.transcricao_errou = [...r.errou];
  // v0.40.0: as aceitas ("quis dizer o mesmo") não se editam aqui — vão sempre as do vídeo de agora, para continuarem valendo
  // na montagem nova (o aceitar é na hora, radar_video_aceitar, e pode acontecer com o rascunho já aberto)
  const aceitas = listaMarcas(antes.aceitas, ID_DIVERGENCIA);
  if(aceitas.length) aj.aceitas = aceitas;
  let legenda = edicoesLegenda(antes.legenda);
  for(const [i, novo] of Object.entries(r.legenda)){
    const b = blocos[Number(i)], u = numVideo(b?.u), n = numVideo(b?.palavras);
    if(!b || !Number.isInteger(u) || !Number.isInteger(n) || novo === b.texto) continue;
    legenda = legenda.filter(([k]) => k !== String(u) && !k.startsWith(u + ":"));
    legenda.push([`${u}:${n}`, novo]);
  }
  if(legenda.length) aj.legenda = legenda;
  if(r.compacta) aj.estilo = "compacta";
  if(r.sem_gancho) aj.sem_gancho = true;
  const m = mapaVideo(v), cortar = juntarCortesVideo(r.cortar, m ? m.linha_q : 29000);
  if(cortar.length) aj.cortar = cortar;
  for(const k of ["inicio_q", "fim_q", "capa_q"]) if(r[k] !== null && r[k] !== undefined) aj[k] = r[k];
  if(r.tamanho !== "M") aj.legenda_tamanho = r.tamanho;
  if(r.posicao !== "baixo") aj.legenda_posicao = r.posicao;
  if(r.cor !== "marinho") aj.legenda_cor = r.cor;
  if(r.extra.modo === "proprio") aj.cartela_extra = r.extra.texto.replace(/\s+/g, " ").trim();
  if(r.extra.modo === "sem") aj.cartela_extra = "";
  // v0.78.0: o título da capa-arte segue nos ajustes; apagar todas as linhas manda "capa": null (tira a arte — a
  // capa volta a ser só o quadro), porque o ajustar do banco mescla e manteria a de antes sem a marca
  // v0.80.0: a mesma limpeza do envio (capaLimpa): { } \ e caractere de controle digitados não derrubam o ajuste no banco
  const capaLinhas = (r.capa?.linhas || []).map(l => capaLimpa(l).slice(0, 18).trim()).filter(Boolean).slice(0, 3);
  const capaCat = capaLimpa(r.capa?.categoria).slice(0, 24).trim(), capaSub = capaLimpa(r.capa?.subtitulo).slice(0, 48).trim();
  if(capaLinhas.length) aj.capa = {linhas:capaLinhas, ...(capaCat ? {categoria:capaCat} : {}), ...(capaSub ? {subtitulo:capaSub} : {})};
  else if(textosVideo(objVideo(objVideo(v.ajustes).capa).linhas).length) aj.capa = null;
  // v0.165.0: o molde vai inteiro (o editar do banco troca os ajustes todos: sem a chave, o reel volta a sair sem molde)
  const mo = r.molde ? moldeNormal(r.molde) : null;
  if(mo) aj.molde = mo;
  return aj;
}
/* o texto do gancho que vai à função: null = não mexe; "" = sem o texto do gancho; texto = o novo (muda também a chamada da peça) */
function ganchoDoEditor(v, r){
  const antes = objVideo(v.ajustes).sem_gancho === true, texto = r.gancho.replace(/\s+/g, " ").trim(), atual = textoDe(v.gancho);
  if(r.sem_gancho || !texto) return antes || (!atual && !texto) ? null : "";
  if(texto !== atual || antes) return texto;
  return null;
}
const cartelaDoEditor = (v, r) => r.refazer ? linhasCartela(v.fala_pessoa) : null;
const mudouAbaVideo = (v, r) => !ajustesIguais(ajustesDoEditor(v, r), v.ajustes) || ganchoDoEditor(v, r) !== null || r.refazer;
/* as recusas da legenda (a mesma regra do robô): {bloco: motivo} */
function recusasLegendaVideo(v, r){
  const blocos = listaVideo(objVideo(objVideo(v.relatorio).legenda).lista), out = {}, adm = ehAdmin();   // v0.138.0: admin pode excluir (bloco vazio)
  for(const [i, novo] of Object.entries(r.legenda)){
    const b = blocos[Number(i)]; if(!b || novo === b.texto) continue;
    const n = numVideo(b.palavras), motivo = Number.isInteger(n) ? recusaLegenda(b.texto, novo, n, Array.isArray(b.perto) ? b.perto : v.fala_roteiro, adm) : "bloco_inexistente";
    if(motivo) out[i] = motivo;
  }
  return out;
}
/* os termos da publicidade que travam no gancho e no texto extra (antes de mandar) */
function termosDoEditor(r){
  const trava = t => [...new Set([...termosPublicidade(t).trava, ...termosPeca(t)])];
  return [["no texto do gancho", r.sem_gancho ? "" : r.gancho], ["no texto extra da cartela", r.extra.modo === "proprio" ? r.extra.texto : ""],
    ["nos textos do molde", textosMoldeVideo(r.molde ? moldeNormal(r.molde) : null).join(" · ")]]
    .map(([lugar, t]) => [lugar, trava(t)]).filter(([, l]) => l.length);
}
/* o resumo das mudanças, em português */
function resumoMudancasVideo(v, r){
  const antes = objVideo(v.ajustes), m = mapaVideo(v), partes = [], velhos = Array.isArray(antes.cortar) ? antes.cortar : [];
  const chave = c => c[0] + ":" + c[1], novos = r.cortar.filter(c => !velhos.some(x => chave(x) === chave(c))), desfeitos = velhos.filter(c => !r.cortar.some(x => chave(x) === chave(c)));
  if(novos.length) partes.push(`${novos.length} corte${novos.length > 1 ? "s" : ""} novo${novos.length > 1 ? "s" : ""} (−${segVideo(novos.reduce((s, [a, b]) => s + b - a, 0) / ABA_VIDEO_FPS)} s)`);
  if(desfeitos.length) partes.push(`${desfeitos.length} corte${desfeitos.length > 1 ? "s" : ""} desfeito${desfeitos.length > 1 ? "s" : ""}`);
  if(r.inicio_q !== inteiroVideo(antes.inicio_q)) partes.push(r.inicio_q === null ? "sem o começo marcado" : `começo aos ${segVideo(m ? tDoQ(m, r.inicio_q)[0] : 0)} s`);
  if(r.fim_q !== inteiroVideo(antes.fim_q)) partes.push(r.fim_q === null ? "sem o fim marcado" : `fim aos ${segVideo(m ? tDoQ(m, r.fim_q)[0] : 0)} s`);
  const nLeg = Object.entries(r.legenda).filter(([i, t]) => t !== listaVideo(objVideo(objVideo(v.relatorio).legenda).lista)[Number(i)]?.texto).length;
  if(nLeg) partes.push(`legenda: ${nLeg} bloco${nLeg > 1 ? "s" : ""} editado${nLeg > 1 ? "s" : ""}`);
  const pal = objVideo(abaVideo().paleta), nome = (lista, k) => listaVideo(pal[lista]).find(x => x.chave === k)?.nome?.replace(/ \(padrão\)$/, "").toLowerCase() || k;
  if(r.tamanho !== (antes.legenda_tamanho || "M") || r.posicao !== (antes.legenda_posicao || "baixo") || r.cor !== (antes.legenda_cor || "marinho"))
    partes.push(`legenda ${nome("tamanhos", r.tamanho)}, ${nome("posicoes", r.posicao)}, ${nome("cores", r.cor)}`);
  if(r.compacta !== (antes.estilo === "compacta")) partes.push(r.compacta ? "legenda compacta" : "legenda normal");
  const g = ganchoDoEditor(v, r);
  if(g !== null) partes.push(g === "" ? "sem o texto do gancho" : "texto do gancho novo");
  const extraAntes = typeof antes.cartela_extra === "string" ? antes.cartela_extra : null, extraAgora = r.extra.modo === "config" ? null : r.extra.modo === "sem" ? "" : r.extra.texto.trim();
  if(extraAgora !== extraAntes) partes.push(extraAgora === null ? "texto extra das Configurações" : extraAgora === "" ? "sem texto extra na cartela" : "texto extra próprio na cartela");
  if(r.refazer) partes.push("cartela refeita");
  if(r.capa_q !== inteiroVideo(antes.capa_q)) partes.push(r.capa_q === null ? "sem a capa escolhida" : `capa aos ${segVideo(m ? tDoQ(m, r.capa_q)[0] : 0)} s`);
  // v0.78.0: o título da capa-arte (comparado pelo conteúdo: o jsonb do banco reordena as chaves)
  const capaTupla = c => c && typeof c === "object" ? JSON.stringify([textosVideo(c.linhas), textoDe(c.categoria), textoDe(c.subtitulo)]) : "null";
  const capaAgora = ajustesDoEditor(v, r).capa ?? null, capaAntes = objVideo(antes.capa).linhas ? antes.capa : null;
  if(capaTupla(capaAgora) !== capaTupla(capaAntes))
    partes.push(capaAgora === null ? "sem a capa-arte (capa simples)" : "título da capa novo");
  // v0.165.0: o molde (ligado, desligado, outro modelo ou textos novos)
  const moAntes = objVideo(antes.molde).modelo ? moldeNormal(antes.molde) : null, moAgora = r.molde ? moldeNormal(r.molde) : null;
  if(!moAntes && moAgora) partes.push(`no molde ${MOLDE_NOMES[moAgora.modelo]}`);
  else if(moAntes && !moAgora) partes.push("sem o molde");
  else if(moAntes && JSON.stringify(moAntes) !== JSON.stringify(moAgora)) partes.push(moAntes.modelo !== moAgora.modelo ? `molde trocado para ${MOLDE_NOMES[moAgora.modelo]}` : "molde ajustado");
  if(JSON.stringify([...r.manter].sort()) !== JSON.stringify(listaMarcas(antes.manter, CHAVE_CORTE).sort())) partes.push("cortes do robô mantidos ou desfeitos");
  if(JSON.stringify([...r.errou].sort()) !== JSON.stringify(listaMarcas(antes.transcricao_errou, ID_DIVERGENCIA).sort())) partes.push("“a transcrição errou” marcada ou desmarcada");
  return partes;
}
/* os trechos que a prévia pula (no tempo do vídeo já montado): os cortes novos, o começo e o fim marcados agora */
function pulosDaPreviaVideo(v, r){
  const m = mapaVideo(v); if(!m) return [];
  const antes = objVideo(v.ajustes), velhos = (Array.isArray(antes.cortar) ? antes.cortar : []).map(c => c.join(":")), pulos = [];
  const ab = abVideo(v), fala = falaDoVideoS(m), cartela = Math.max(0, fala + numVideo(m.pad_q || 0) / ABA_VIDEO_FPS - (ab ? 0 : 0.4));
  for(const c of r.cortar){ if(velhos.includes(c.join(":"))) continue; const a = tDoQ(m, c[0])[0], b = tDoQ(m, c[1])[0]; if(b - a > 0.01) pulos.push([a, b]); }
  if(r.inicio_q !== null && (inteiroVideo(antes.inicio_q) === null || r.inicio_q > antes.inicio_q)){ const b = tDoQ(m, r.inicio_q)[0]; if(b > 0.01) pulos.push([0, b]); }
  if(r.fim_q !== null && (inteiroVideo(antes.fim_q) === null || r.fim_q < antes.fim_q)){ const a = tDoQ(m, r.fim_q)[0]; if(cartela - a > 0.01) pulos.push([a, cartela]); }
  // v0.165.0: no vídeo no molde, os pulos (no tempo da fala) passam para o tempo do player (depois da abertura)
  return pulos.map(([x, y]) => [x + ab, y + ab]).sort((x, y) => x[0] - y[0]);
}

/* ------------------------------------------------------------- a lista */
async function telaAbaVideo(){
  const a = abaVideo();
  if(VIDEO_VERSAO !== VERSAO) return `<h1>Vídeo</h1><div class="aviso erro" id="vaba-versao">Esta tela (v${h(VERSAO)}) e o arquivo do corretor de vídeo (radar-video.js, v${h(VIDEO_VERSAO)}) são de versões diferentes: um deles ficou guardado no navegador. Aperte Ctrl+F5 (no celular, recarregue a página).</div>`;
  try{
    if(!a.paleta) a.paleta = objVideo(await rpc("radar_video_paleta", {}));
    await lerConfPauta();
    if(a.nova) await restaurarTomadas(0);              // v0.74.0: as tomadas do avulso guardadas no aparelho
    return a.id ? await editorAbaVideo(a.id) : a.nova ? await formAvulso() : await listaAbaVideo();
  }catch(e){ if(semTabelaDoVideo(e) || /radar_video_paleta/.test(e.message || "")) return `<h1>Vídeo</h1>${ABA_VIDEO_SEM_BANCO}`; throw e; }
}
async function listaAbaVideo(){
  const a = abaVideo(), hoje = hojeBrasilia(), desde = a.filtro === "60" ? somarDias(hoje, -60) : hoje;
  const vivos = await ler("radar_videos", {select:"id,peca_id,titulo,versao,situacao,duracao_final,sha256,ajustes,erro_codigo,atualizado_em,rodada", situacao:VIVAS_VIDEO,
    order:"atualizado_em.desc", limit:"200"});
  const avulsos = vivos.filter(v => v.peca_id === null);
  const ids = [...new Set(vivos.filter(v => v.peca_id !== null).map(v => v.peca_id))];
  const pecas = ids.length ? await ler("radar_pauta_pecas", {select:"id,data,hora,situacao,assunto,formato", id:`in.(${ids.join(",")})`, data:"gte." + desde}) : [];
  const linhas = pecas.map(p => { const dela = vivos.filter(v => v.peca_id === p.id);
    return {p, v:dela.find(v => v.situacao !== "aguardando_envio") || dela[0], envio:dela.some(v => v.situacao === "aguardando_envio") && dela.some(v => v.situacao !== "aguardando_envio")}; })
    .filter(x => x.v).sort((x, y) => (x.p.data + x.p.hora).localeCompare(y.p.data + y.p.hora));
  const adm = ehAdmin();
  let vendaRoteiros = null;   // v0.60.0: null = o banco ainda não tem a biblioteca (a seção orienta a rodar o SQL)
  try{ vendaRoteiros = await ler("radar_venda_roteiros", {select:"id,servico,titulo,roteiro,criado_em", order:"criado_em.desc", limit:"60"}); }
  catch(e){ vendaRoteiros = null; }
  return `<h1>Vídeo dos reels</h1><p class="sub">O vídeo corrigido de cada reel da Pauta. O administrador edita aqui; a aprovação continua na peça e nada é publicado sem ela.</p>
    <div class="acoes vaba-filtros"><button class="btn peq${a.filtro === "60" ? " sec" : ""}" type="button" data-acao="vaba-filtro" data-filtro="futuro">De hoje em diante</button>
      <button class="btn peq${a.filtro === "60" ? "" : " sec"}" type="button" data-acao="vaba-filtro" data-filtro="60">Últimos 60 dias</button></div>
    ${!linhas.length ? `<p class="sub" id="vaba-vazia">Nenhum reel com vídeo neste período.</p>` : `<div class="vaba-lista-caixa"><table class="vaba-lista" id="vaba-lista">
      <thead><tr><th>Dia</th><th>Reel</th><th>Vídeo</th><th>Peça</th><th></th></tr></thead><tbody>
      ${linhas.map(({p, v, envio}) => `<tr data-video="${h(v.id)}"><td data-rotulo="Dia">${h(dataCurta(p.data))} ${h(String(p.hora || "").slice(0, 5))}</td>
        <td data-rotulo="Reel" class="vaba-assunto">${h(cortarPauta(p.assunto || "Reel sem assunto", 60))}</td>
        <td data-rotulo="Vídeo">${seloVideo(v)}${numVideo(v.duracao_final) !== null ? ` <span class="sub">${segVideo(v.duracao_final)} s</span>` : ""}${ehEditorVideo(v) ? " " + selo("editado", "neutro") : ""}${envio ? " " + selo("envio novo a caminho", "alerta") : ""}</td>
        <td data-rotulo="Peça">${selo(deMapaVideo(SITUACOES_PAUTA, p.situacao) || p.situacao, p.situacao === "aprovada" ? "ok" : "neutro")}</td>
        <td><button class="btn peq${adm ? "" : " sec"}" type="button" data-acao="vaba-abrir" data-id="${h(v.id)}">${adm ? "Editar" : "Ver"}</button></td></tr>`).join("")}
      </tbody></table></div>`}
    <h2 class="vaba-avulsos-titulo">Correções avulsas</h2>
    <p class="sub">O vídeo avulso é analisado e corrigido SEM peça na Pauta: ele não passa pela aprovação e nunca é publicado pelo Radar — o administrador baixa o vídeo pronto e posta à mão. As travas são as mesmas (termos das pessoas, cartela, declarações e o limite de minutos do mês).</p>
    <div class="acoes"><button class="btn verde" type="button" data-acao="vaba-avulso-novo">Corrigir um vídeo avulso</button></div>
    ${!avulsos.length ? `<p class="sub" id="vaba-avulsos-vazia">Nenhuma correção avulsa em andamento.</p>` : `<div class="vaba-lista-caixa"><table class="vaba-lista" id="vaba-avulsos">
      <thead><tr><th>Título</th><th>Vídeo</th><th></th></tr></thead><tbody>
      ${avulsos.map(v => `<tr data-video="${h(v.id)}"><td data-rotulo="Título" class="vaba-assunto">${h(cortarPauta(v.titulo || "Vídeo avulso", 60))}</td>
        <td data-rotulo="Vídeo">${seloVideo(v)}${numVideo(v.duracao_final) !== null ? ` <span class="sub">${segVideo(v.duracao_final)} s</span>` : ""}${ehEditorVideo(v) ? " " + selo("editado", "neutro") : ""}</td>
        <td><button class="btn peq${adm ? "" : " sec"}" type="button" data-acao="vaba-abrir" data-id="${h(v.id)}">${adm ? "Editar" : "Ver"}</button></td></tr>`).join("")}
      </tbody></table></div>`}
    ${blocoVenda(adm, vendaRoteiros)}
    <h2 class="vaba-avulsos-titulo">Polir um vídeo (sem roteiro)</h2>
    <p class="sub">Para vídeos <b>sem roteiro</b> (vídeos de venda, gravações livres): a IA tira os vícios de fala (“é/né”), corta as pausas, melhora o áudio e gera a legenda em português. Nada é publicado — você baixa o vídeo pronto. Dá para <b>escolher vários</b> e <b>pré-visualizar</b> antes de polir. Usa a cota de polimento do mês (Configurações → Polimento). <i>Diferente do corretor dos reels, que já faz isso quando há roteiro.</i></p>
    <div id="vpolir-area"><label for="vpolir-arquivo">Escolha um ou mais vídeos (MP4 ou MOV)</label>
      <input id="vpolir-arquivo" type="file" accept="video/mp4,video/quicktime,.mp4,.mov,.m4v" multiple>
      <div id="vpolir-fila"></div>
      <div class="acoes"><button class="btn verde" type="button" data-acao="vpolir-todos" id="vpolir-botao">Polir todos</button></div></div>
    <div id="vpolir-resultado"></div>`;
}

/* ---------------------------------- Vídeo de VENDA (v0.60.0): roteiro pela IA + biblioteca (o projeto dos serviços) */
const VENDA_SERVICOS = ["Departamento Pessoal", "Abertura de empresa", "Fiscal e Reforma Tributária", "Contábil", "Outro serviço"];
const VENDA_FECHO_PADRAO = "Fale com a gente: www.artecon.cnt.br";
function estadoVenda(){
  const a = abaVideo();
  a.venda = {servico:VENDA_SERVICOS[0], outro:"", destaque:"", fecho:VENDA_FECHO_PADRAO, titulo:"", roteiro:"", avisos:[], ...(a.venda || {})};
  return a.venda;
}
const servicoVenda = v => (v.servico === "Outro serviço" ? v.outro : v.servico).trim();
function blocoVenda(adm, roteiros){
  const v = estadoVenda();
  const biblioteca = roteiros === null
    ? `<div class="aviso alerta" id="venda-sem-banco">A biblioteca dos vídeos de venda ainda não está no banco: o administrador roda o <b>sql/radar-venda-v0.60.0.sql</b> no SQL Editor (passo a passo no LEIAME, “Da v0.59.0 para a v0.60.0”).</div>`
    : !roteiros.length ? `<p class="sub" id="venda-vazia">Nenhum roteiro guardado ainda.</p>`
    : `<div class="vaba-lista-caixa"><table class="vaba-lista" id="venda-lista"><thead><tr><th>Serviço</th><th>Roteiro</th><th>Guardado em</th><th></th></tr></thead><tbody>
      ${roteiros.map(r => `<tr data-roteiro="${r.id}"><td data-rotulo="Serviço">${h(cortarPauta(r.servico, 40))}</td>
        <td data-rotulo="Roteiro" class="vaba-assunto">${h(cortarPauta(r.titulo, 60))}</td>
        <td data-rotulo="Guardado em">${h(dataCurta(String(r.criado_em).slice(0, 10)))}</td>
        <td><span class="acoes"><button class="btn peq" type="button" data-acao="venda-usar" data-id="${r.id}">Usar</button>
          ${adm ? `<button class="btn peq perigo" type="button" data-acao="venda-apagar" data-id="${r.id}">Apagar</button>` : ""}</span></td></tr>`).join("")}
      </tbody></table></div>`;
  return `<h2 class="vaba-avulsos-titulo">Vídeo de venda (roteiro pela IA)</h2>
    <p class="sub">A IA escreve o <b>roteiro falado</b> (30 a 60 s) que apresenta um serviço da Artecon — <b>informa, não vende</b>: sem número, sem promessa, sem preço (as travas de publicidade valem como nas peças). Você revisa o texto, guarda na <b>biblioteca</b> e grava <b>lendo no teleprompter</b> pelo vídeo avulso: a correção, as declarações e a cartela são as de sempre, e nada é publicado pelo Radar.</p>
    <div class="grade"><div><label for="venda-servico">Serviço</label><select id="venda-servico">${VENDA_SERVICOS.map(s =>
      `<option${s === v.servico ? " selected" : ""}>${h(s)}</option>`).join("")}</select></div>
      <div id="venda-outro-caixa"${v.servico === "Outro serviço" ? "" : " hidden"}><label for="venda-outro">Qual serviço?</label><input id="venda-outro" maxlength="80" value="${h(v.outro)}"></div></div>
    <label for="venda-destaque">O que destacar (opcional: o problema do cliente, o diferencial, o público)</label>
    <textarea id="venda-destaque" rows="2" maxlength="300">${h(v.destaque)}</textarea>
    <div class="acoes"><button class="btn${v.roteiro ? "" : " verde"}" type="button" data-acao="venda-gerar">${v.roteiro ? "Escrever outro roteiro com a IA" : "Escrever o roteiro com a IA"}</button></div>
    <div id="venda-resultado">${!v.roteiro ? "" : `
      ${(v.avisos || []).map(a => `<div class="aviso alerta">${h(a)}</div>`).join("")}
      <div class="grade"><div><label for="venda-titulo">Título do roteiro (como fica na biblioteca)</label><input id="venda-titulo" maxlength="120" value="${h(v.titulo)}"></div></div>
      <label for="venda-roteiro">Roteiro (revise à vontade: é exatamente o que você vai ler no teleprompter)</label>
      <textarea id="venda-roteiro" rows="8" maxlength="4000">${h(v.roteiro)}</textarea>
      <label for="venda-fecho">Fecho com o contato (entra no fim da fala; a identificação legal da cartela continua automática)</label>
      <input id="venda-fecho" maxlength="160" value="${h(v.fecho)}">
      <div class="acoes"><button class="btn" type="button" data-acao="venda-guardar">Guardar na biblioteca</button>
        <button class="btn verde" type="button" data-acao="venda-gravar-video">Gravar este roteiro (vídeo avulso)</button></div>`}
    </div>
    <h3 class="vaba-avulsos-titulo" style="font-size:1rem">Biblioteca de roteiros</h3>
    ${biblioteca}`;
}

/* ---------------------------------- Polir vídeos SEM roteiro: pré-visualizar + fila (v0.58.0) */
const estadoPolir = () => (estadoVideo().polir ||= {fila:[], ocupado:false, cota:null});
let POLIR_SEQ = 0;
async function funcaoPolir(acao, extra = {}, tempo = 120000){
  try{ return await pedir("POST", "/functions/v1/radar-polir", {corpo:{acao, ...extra}, tempo}); }
  catch(e){
    if(e.status === 404 && /function was not found|not_found/i.test(e.message || ""))
      throw new ErroApi("O polimento ainda não foi instalado no Supabase (função radar-polir). Fale com o administrador.", 404);
    throw e;
  }
}
function linhaCotaPolirTexto(c){
  const u = numVideo(c.segundos_mes), l = numVideo(c.limite_s), custo = numVideo(c.custo_mes_brl);
  if(u === null || l === null) return "";
  return `<p class="sub" id="vpolir-cota">Polimento usado no mês: ${Math.round(u / 60)} de ${Math.round(l / 60)} min${custo !== null ? ` · custo estimado R$ ${custo.toFixed(2)}` : ""}.</p>`;
}
/* Os vídeos escolhidos entram na fila (lê a duração e cria o link local da pré-visualização). */
async function escolherPolir(campo){
  const novos = [...(campo.files || [])]; campo.value = "";
  if(!novos.length) return;
  const pol = estadoPolir();
  for(const arquivo of novos){
    const m = await lerMetadadosVideo(arquivo).catch(() => null);
    // sem a duração legível, vai 60 s: a radar-polir exige um número (> 0) para conferir a cota e recusa o vazio
    pol.fila.push({id: ++POLIR_SEQ, arquivo, nome: arquivo.name || "vídeo", bytes: arquivo.size || 0, dur: m?.duracao || 60,
      url: URL.createObjectURL(arquivo), previa: false, situacao: "espera", fase: "", erro: "", resultado: null});
  }
  polirRedesenhar();
}
function seloPolirItem(it){
  if(it.situacao === "fazendo") return selo(it.fase || "processando…", "alerta");
  if(it.situacao === "pronto") return selo("polido", "ok");
  if(it.situacao === "erro") return selo("erro", "erro");
  return selo("na fila", "neutro");
}
/* Desenha a fila do polimento (restaurada a cada render da aba por depoisDeDesenharAbaVideo). */
function polirRedesenhar(){
  const box = $("#vpolir-fila"), pol = estadoPolir(); if(!box) return;
  box.innerHTML = !pol.fila.length ? `<p class="sub" id="vpolir-fila-vazia">Nenhum vídeo escolhido ainda.</p>`
    : pol.fila.map(it => {
      const r = it.resultado, srtUrl = r?.srt ? "data:text/plain;charset=utf-8," + encodeURIComponent(r.srt) : "";
      return `<div class="vpolir-item" id="vpolir-item-${it.id}" style="border:1px solid var(--linha);border-radius:8px;padding:10px 12px;margin:8px 0">
        <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><b>${h(cortarPauta(it.nome, 48))}</b>
          <span class="sub">${(it.bytes / 1048576).toFixed(1)} MB</span> ${seloPolirItem(it)}
          <span class="acoes" style="margin:0 0 0 auto">
            ${it.url ? `<button class="btn peq sec" type="button" data-acao="vpolir-previa" data-id="${it.id}">${it.previa ? "Ocultar" : "👁 Pré-visualizar"}</button>` : ""}
            ${it.situacao === "espera" ? `<button class="btn peq sec" type="button" data-acao="vpolir-tirar" data-id="${it.id}">Tirar</button>` : ""}</span></div>
        ${it.previa && it.url ? `<video controls playsinline preload="metadata" src="${h(it.url)}" style="max-width:100%;max-height:40vh;border-radius:8px;margin-top:8px"></video>` : ""}
        ${it.situacao === "fazendo" ? `<div class="aviso info" style="margin-top:8px">${h(it.fase || "Processando…")}</div>` : ""}
        ${it.situacao === "erro" ? `<div class="aviso erro" style="margin-top:8px">${h(it.erro)}</div>` : ""}
        ${it.situacao === "pronto" && r ? `<div class="aviso info" style="margin-top:8px"><b>Vídeo polido!</b> Revise e baixe — nada foi publicado.</div>
          <video controls playsinline preload="metadata" src="${h(r.video_url)}" style="max-width:100%;max-height:40vh;border-radius:8px"></video>
          <div class="acoes"><a class="btn verde" href="${h(r.video_url)}" download="polido-${it.id}.mp4">Baixar o vídeo</a>${srtUrl ? ` <a class="btn sec" href="${srtUrl}" download="legenda-${it.id}.srt">Baixar a legenda</a>` : ""}</div>
          ${r.transcricao ? `<details><summary>Ver a transcrição</summary><p class="sub" style="white-space:pre-wrap">${h(r.transcricao)}</p></details>` : ""}` : ""}
      </div>`;
    }).join("");
  const botao = $("#vpolir-botao");
  if(botao){ botao.disabled = pol.ocupado || !pol.fila.some(it => it.situacao === "espera");
    botao.textContent = pol.ocupado ? "Polindo…" : "Polir todos"; }
  const res = $("#vpolir-resultado"); if(res) res.innerHTML = pol.cota ? linhaCotaPolirTexto(pol.cota) : "";
}
function previaPolir(id){ const it = estadoPolir().fila.find(x => x.id === id); if(it?.url){ it.previa = !it.previa; polirRedesenhar(); } }
/* o link local do original só serve à pré-visualização antes de polir: terminado (polido ou com erro), é solto */
function soltarUrlPolir(it){ if(!it?.url) return; try{ URL.revokeObjectURL(it.url); }catch(e){ /* ignora */ } it.url = ""; it.previa = false; }
function tirarPolir(id){
  const pol = estadoPolir(), i = pol.fila.findIndex(x => x.id === id);
  if(i < 0 || pol.fila[i].situacao !== "espera") return;
  try{ URL.revokeObjectURL(pol.fila[i].url); }catch(e){ /* ignora */ }
  pol.fila.splice(i, 1); polirRedesenhar();
}
async function polirUm(it){
  it.situacao = "fazendo"; it.erro = ""; it.resultado = null;
  it.fase = "Preparando o envio…"; polirRedesenhar();
  const pre = await funcaoPolir("preparar", {duracao_s: it.dur});
  it.fase = "Enviando o vídeo…"; polirRedesenhar();
  const up = await fetch(pre.envio.url, {method:"PUT", body: it.arquivo, headers:{"content-type": it.arquivo.type || "video/mp4", "cache-control":"60", "x-upsert":"true"}});
  if(!up.ok) throw new ErroApi(`O armazenamento não aceitou o vídeo (erro ${up.status}). Tente de novo.`, up.status);
  it.fase = "Tratando com IA (vícios, pausas, áudio e legenda) — um ou dois minutos…"; polirRedesenhar();
  it.resultado = await funcaoPolir("processar", {id: pre.id, duracao_s: it.dur}, 300000);
  if(it.resultado?.cota) estadoPolir().cota = it.resultado.cota;
  it.situacao = "pronto"; it.fase = "";
}
async function polirTodos(){
  const pol = estadoPolir();
  if(pol.ocupado) return;
  const pendentes = pol.fila.filter(it => it.situacao === "espera");
  if(!pendentes.length) return;
  pol.ocupado = true; polirRedesenhar();
  try{
    for(const it of pendentes){
      try{ await polirUm(it); soltarUrlPolir(it); }
      catch(e){
        it.situacao = "erro"; it.fase = ""; it.erro = e?.message || "Não foi possível polir este vídeo.";
        soltarUrlPolir(it);
        polirRedesenhar();
        if(/cota/i.test(it.erro)) break;        // cota do mês esgotada: para a fila; os demais ficam esperando
      }
    }
  }finally{
    pol.ocupado = false; polirRedesenhar();
  }
}

/* ------------------------------------------------------------- a correção avulsa (v0.36.0) */
/* O formulário do vídeo avulso: título, a fala para conferência colada direto (ela É o roteiro do avulso), quem aparece e quem fala
   (Pauta → Pessoas e termos), a cartela, as quatro declarações e os clipes. O banco confere tudo ANTES de qualquer arquivo sair
   (radar_video_criar_avulso, pela função radar-video); dali em diante o caminho é o mesmo do reel. Os clipes escolhidos ficam em
   clipesDe(0): o avulso não tem número de peça (nenhuma peça tem id 0). */
async function formAvulso(){
  const ev = estadoVideo(), a = abaVideo();
  const pessoas = await ler("radar_pessoas", {select:"id,nome_na_peca,area,categoria,crc,ativo,termo_corretor_em,quer_ver_peca,menor,socio", order:"nome_na_peca,id"});
  E.pauta.pessoas = Object.fromEntries(pessoas.map(x => [x.id, x]));
  ev.peca = 0; ev.envio = null;
  ev.cota = await rpc("radar_video_cota", {}).catch(() => null);
  const f = (a.avulso ||= {titulo:"", fala:"", quem:"", marcadas:[]});
  // v0.28.0: sócio(a) da Artecon (maior de idade) não precisa do termo novo (o banco também dispensa: radar_video_pessoa_falta)
  const falta = pessoas.map(x => [x, x.menor ? "menor de idade: o corretor não aceita nesta versão" : !x.ativo ? "inativa" : !x.socio && !x.termo_corretor_em ? "sem o termo novo, que cita o corretor de vídeo" : ""]);
  const aptas = falta.filter(([, m]) => !m).map(([x]) => x);
  const pr = ev.progresso;
  const miolo = pr && pr.peca === 0 ? blocoProgresso(pr) : `<div class="video-envio" id="video-envio">
    <div class="grade"><div><label for="vaba-avulso-titulo">Título (como o vídeo aparece na lista da aba; nada de nome de cliente)</label>
      <input id="vaba-avulso-titulo" maxlength="120" value="${h(f.titulo)}"></div></div>
    <label for="vaba-avulso-fala">Fala para conferência: o que foi falado na gravação, palavra por palavra (ela é o “roteiro” do avulso; ao menos 10 palavras)</label>
    <textarea id="vaba-avulso-fala" rows="6" maxlength="6000">${h(f.fala)}</textarea>
    <p class="sub">${h(RECADO_GRAVAR)}</p>
    ${!aptas.length ? `<div class="aviso alerta" id="vaba-avulso-sem-pessoa">Nenhuma pessoa pode aparecer no vídeo hoje: confira em Pauta → Pessoas e termos (“Ativa”, a idade e o termo do corretor).</div>` : ""}
    <fieldset class="checks" id="vaba-avulso-pessoas"><legend>Quem aparece no vídeo</legend>${falta.map(([x, m]) =>
      `<label><input type="checkbox" class="vaba-avulso-pessoa" value="${x.id}"${f.marcadas.includes(x.id) ? " checked" : ""}${m ? " disabled" : ""}> ${h(x.nome_na_peca)}${m ? ` <span class="sub">(${h(m)})</span>` : ""}</label>`).join("")}</fieldset>
    <div class="grade"><div><label for="vaba-avulso-quem">Quem fala</label><select id="vaba-avulso-quem"><option value="">Escolha</option>${aptas.map(x =>
      `<option value="${x.id}"${String(x.id) === String(f.quem) ? " selected" : ""}>${h(x.nome_na_peca)}</option>`).join("")}</select></div></div>
    <label>Cartela final (a identificação legal${aptas.some(x => ROTULO_CATEGORIA[x.categoria]) ? " e a linha de quem fala, se tem registro no CRC" : ""})</label><div id="vaba-avulso-cartela">${htmlCartela(numVideo(f.quem))}</div>
    ${campoClipes({id:0})}<div id="video-clipes">${listaClipes(0)}</div>${linhaCotaVideo()}
    <fieldset class="checks video-declaracoes"><legend>Declarações (as quatro são obrigatórias)</legend>${DECLARACOES_VIDEO.map(([k, t]) =>
      `<label><input type="checkbox" class="video-declaracao" value="${k}" data-texto="${h(t)}"> ${h(t)}</label>`).join("")}</fieldset>
    <p class="sub"><b>${h(AVISO_NOVO_ENVIO)}</b></p>
    <div class="acoes"><button class="btn verde" type="button" data-acao="vaba-avulso-enviar">Enviar para o corretor</button>
      <button class="btn sec" type="button" data-acao="vaba-avulso-cancelar">Cancelar</button></div></div>`;
  return `<div id="vaba-avulso-form"><button class="voltar" data-acao="vaba-avulso-cancelar">← Voltar à lista</button>
    <h1>Corrigir um vídeo avulso</h1>
    <p class="sub">Sem peça na Pauta: o corretor transcreve, compara com a fala para conferência, corta e legenda; o vídeo aparece na lista da aba com o relatório e o editor. O avulso não passa pela aprovação e nunca é publicado pelo Radar: só o administrador baixa o vídeo pronto (fica registrado).</p>
    ${miolo}</div>`;
}
/* O envio do avulso que não terminou ("Continuar o envio", dentro do editor da aba) */
function htmlAvulsoContinuar(v){
  const lista = clipesDe(0), pr = estadoVideo().progresso;
  if(pr && pr.peca === 0) return blocoProgresso(pr);
  if(v.enviado_por !== E.sessao?.user?.id && !ehAdmin()) return `<div class="video-envio" id="video-envio"><h3>Envio não terminado</h3>
    <div class="aviso alerta" id="vaba-avulso-envio-outro">O envio deste avulso foi começado por outra pessoa e não terminou: só ela (ou o administrador) continua. Você pode descartar este envio e enviar de novo.</div>
    <div class="acoes"><button class="btn perigo" type="button" data-acao="vaba-avulso-descartar">Descartar este envio</button></div></div>`;
  return `<div class="video-envio" id="video-envio"><h3>Continuar o envio</h3>
    <div class="aviso alerta">O envio deste avulso não terminou (${listaVideo(v.partes).length} clipe(s)). ${lista.length === listaVideo(v.partes).length ? "Os arquivos ainda estão nesta tela:" : "Escolha de novo os MESMOS arquivos, na mesma ordem:"} o envio continua de onde parou.</div>
    ${campoClipes({id:0})}<div id="video-clipes">${listaClipes(0, listaVideo(v.partes))}</div>
    <p class="sub">${h(AVISO_NAO_FECHE)}</p>
    <div class="acoes"><button class="btn verde" type="button" data-acao="vaba-avulso-continuar">Continuar o envio</button>
      <button class="btn perigo" type="button" data-acao="vaba-avulso-descartar">Descartar este envio</button></div></div>`;
}
/* Baixar (só o administrador, só o vídeo pronto), o registro do "apaguei" e o descartar do avulso */
function htmlRodapeAvulso(v){
  if(v.peca_id !== null || v.situacao === "aguardando_envio") return "";
  const adm = ehAdmin(), partes = [`<h2 class="vaba-avulsos-titulo">Baixar e postar à mão</h2>`];
  const pronto = v.situacao === "pronto" && v.sha256 && !(Array.isArray(v.arquivos_apagados) ? v.arquivos_apagados : []).includes("corrigido");
  if(!pronto) partes.push(`<p class="sub">O vídeo avulso se baixa quando está “Vídeo corrigido pronto” (sem divergência pendente e sem erro).</p>`);
  else if(!adm) partes.push(`<p class="sub">Só o administrador baixa o vídeo avulso (fica registrado quem baixou).</p>`);
  else partes.push(`<div id="vaba-avulso-baixar"><div class="acoes"><button class="btn" type="button" data-acao="vaba-avulso-baixar">Baixar o vídeo corrigido (link de 5 minutos)</button></div>
    <p class="sub">Fica registrado quem baixou. O avulso não é publicado pelo Radar: poste onde quiser e depois apague do aparelho.</p></div>`);
  partes.push(v.apagado_aparelho_em ? `<p class="sub" id="vaba-avulso-apagou">Registrado: os clipes foram apagados do celular e da nuvem pessoal em ${h(dataHora(v.apagado_aparelho_em))}.</p>`
    : `<div class="acoes"><button class="btn peq sec" type="button" data-acao="vaba-avulso-apaguei">Apaguei os clipes do celular e da nuvem pessoal</button>
      <span class="sub">O termo pede apagar no mesmo dia do envio; guarde até o relatório, se precisar regravar um bloco.</span></div>`);
  partes.push(`<div class="acoes"><button class="btn peq perigo" type="button" data-acao="vaba-avulso-descartar">Descartar esta gravação</button>
    <span class="sub">Os arquivos saem do armazenamento na limpeza seguinte.</span></div>`);
  return `<div class="vaba-avulso-rodape" id="vaba-avulso-rodape">${partes.join("")}</div>`;
}

/* ------------------------------------------------------------- o editor */
async function editorAbaVideo(id){
  const a = abaVideo();
  const [v] = await ler("radar_videos", {select:ABA_VIDEO_CAMPOS, id:"eq." + id});
  if(!v){ a.id = null; return `<button class="voltar" data-acao="vaba-voltar">← Voltar à lista</button><div class="aviso erro">Vídeo não encontrado (foi substituído ou descartado).</div>`; }
  const avulso = v.peca_id === null;           // v0.36.0: a correção avulsa não tem peça
  const [p] = avulso ? [null] : await ler("radar_pauta_pecas", {select:"id,data,hora,situacao,assunto,chamada,apoio,cartoes,roteiro,pessoas,formato,tipo,aprovado_modo,video_id", id:"eq." + v.peca_id});
  const pessoas = await ler("radar_pessoas", {select:"id,nome_na_peca,area,categoria,crc,ativo,termo_corretor_em,quer_ver_peca,menor,socio", order:"nome_na_peca,id"});
  E.pauta.pessoas = Object.fromEntries(pessoas.map(x => [x.id, x]));
  const hash = avulso ? null : await hashTextoVideo(p?.roteiro || "");
  a.v = v; a.peca = p || null;
  // v0.165.0: as músicas prontas e ativas da biblioteca (a escolha do molde); sem a tabela ou sem acesso, null (o reel sai sem música)
  a.musicas = await ler("radar_musicas", {select:"id,nome,estilo,duracao_s,exige_credito,credito", situacao:"eq.pronta", ativa:"eq.true", order:"nome.asc,id.asc"}).catch(() => null);
  a.roteiroMudou = !!p && (hash ? hash !== v.roteiro_hash : extrairFala(p.roteiro).fala !== v.fala_roteiro);
  if(a.previa && (a.previa.id !== v.id || a.previa.sha256 !== v.sha256)) a.previa = null;
  if(avulso && v.situacao === "aguardando_envio"){ const ev = estadoVideo(); ev.peca = 0; ev.envio = v; }
  if(v.situacao !== "aguardando_envio") rascunhoVideo(v);
  return htmlEditorAbaVideo();
}
/* o vídeo pode ser editado agora? (o administrador, a peça livre — ou o avulso, que não tem peça —, o vídeo pronto ou para regravar,
   montado, com a transcrição guardada) */
function editavelVideo(v, p){
  const livre = v.peca_id === null || (!!p && ["planejada", "em_producao", "pronta"].includes(p.situacao));
  return ehAdmin() && livre && ["pronto", "regravar"].includes(v.situacao)
    && !relatorioParcial(v) && !!v.sha256 && !(Array.isArray(v.arquivos_apagados) ? v.arquivos_apagados : []).includes("corrigido") && v.palavras_tentativa !== null;
}
function htmlEditorAbaVideo(){
  const a = abaVideo(), v = a.v, p = a.peca, adm = ehAdmin();
  const avulso = v.peca_id === null;                    // v0.36.0: a correção avulsa não tem peça
  const livre = avulso || (p && ["planejada", "em_producao", "pronta"].includes(p.situacao));
  const topo = `<div class="vaba-topo"><button class="voltar" data-acao="vaba-voltar">← Voltar à lista</button>
    <h1>${avulso ? "Vídeo avulso" : `Reel de ${p ? h(dataCurta(p.data)) + " · " + h(String(p.hora || "").slice(0, 5)) : "—"}`}</h1>
    <p class="vaba-titulo"><span class="vaba-assunto">${h(cortarPauta(avulso ? v.titulo || "" : p?.assunto || "", 90))}</span> ${seloVideo(v)}${numVideo(v.duracao_final) !== null ? ` <span class="sub">${segVideo(v.duracao_final)} s</span>` : ""}${numVideo(v.rodada) > 1 ? ` <span class="sub">· montado ${numVideo(v.rodada)} vezes</span>` : ""}
      ${p ? `<button class="btn peq sec" type="button" data-acao="vaba-peca" data-id="${h(p.id)}">Abrir a peça na Pauta</button>` : ""}</p></div>`;
  const avisos = [];
  if(a.rascunhoPerdido){ avisos.push(`<div class="aviso alerta" id="vaba-perdido">O vídeo foi montado de novo enquanto esta tela guardava mudanças: as mudanças ainda não montadas foram descartadas.</div>`); a.rascunhoPerdido = false; }
  if(p?.situacao === "aprovada") avisos.push(`<div class="aviso info" id="vaba-aprovada">Peça aprovada: o vídeo não muda. Para editar, Desfazer aprovação na peça.</div>`);
  if(p?.situacao === "cancelada") avisos.push(`<div class="aviso alerta" id="vaba-cancelada">Peça cancelada: o vídeo não muda. Para editar, Reabrir a peça.</div>`);
  if(v.situacao === "aguardando_envio" && !avulso) avisos.push(`<div class="aviso alerta" id="vaba-envio">O envio da gravação ${h(v.versao)} não terminou: termine (ou descarte) na peça.</div>`);
  if(["na_fila", "processando"].includes(v.situacao))
    avisos.push(`<div class="aviso info" id="vaba-trabalhando">O corretor está montando${v.modo === "montagem" ? " (sem transcrever de novo)" : ""}. Esta tela atualiza sozinha; pode sair e voltar depois.</div>`);
  if(v.situacao === "erro"){
    const r = objVideo(v.relatorio);
    avisos.push(`<div class="aviso erro" id="vaba-erro"><b>O corretor parou:</b> ${h(erroDoVideo(v.erro_codigo))}.
      ${livre ? `<div class="acoes"><button class="btn peq" type="button" data-acao="vaba-de-novo" data-id="${h(v.id)}">Tentar de novo</button>
        ${adm && v.erro_codigo === "edicao_curta" && r.parcial === false && r.mapa ? `<button class="btn peq sec" type="button" data-acao="vaba-desfazer-edicao" data-id="${h(v.id)}">Desfazer os cortes do editor e montar de novo</button>` : ""}</div>` : ""}</div>`);
  }
  if(a.roteiroMudou && ["pronto", "regravar", "erro"].includes(v.situacao))
    avisos.push(`<div class="aviso alerta" id="vaba-roteiro-mudou">O roteiro da peça mudou depois desta gravação: confira na peça (“Conferir com o roteiro novo”) antes de editar.</div>`);
  if(v.palavras_tentativa === null && ["pronto", "regravar"].includes(v.situacao))
    avisos.push(`<div class="aviso alerta" id="vaba-sem-transcricao">A transcrição desta gravação não ficou guardada: o editor não monta de novo (transcreveria outra vez e gastaria minutos do mês). Para mudar, envie a gravação de novo.</div>`);
  if(!adm) avisos.push(`<p class="sub" id="vaba-so-ver">Só o administrador muda o vídeo; aqui você vê o vídeo e o que foi feito.</p>`);
  // v0.36.0: a fala do avulso fica à mão (no reel ela está no roteiro da peça); para mudar a fala, envia-se um avulso novo
  if(avulso && v.situacao !== "aguardando_envio" && textoDe(v.fala_roteiro)){
    const n = v.fala_roteiro.split(" ").length;
    avisos.push(`<details class="video-fala" id="vaba-avulso-fala-guardada"><summary>Fala para conferência (${n} palavra${n === 1 ? "" : "s"}): o que o corretor compara com a gravação</summary>
      <p class="video-fala-texto">${h(v.fala_roteiro)}</p><p class="sub">Para mudar a fala, envie a gravação de novo (um avulso novo): o avulso não tem “Conferir com o roteiro novo”.</p></details>`);
  }
  const tem = ["pronto", "regravar"].includes(v.situacao) && v.sha256 && !(Array.isArray(v.arquivos_apagados) ? v.arquivos_apagados : []).includes("corrigido");
  return `<div id="vaba-editor" class="vaba-pagina" data-video="${h(v.id)}">${topo}<div id="vaba-avisos">${avisos.join("")}</div>
    ${avulso && v.situacao === "aguardando_envio" ? htmlAvulsoContinuar(v) : ""}
    ${tem ? `<div class="vaba-editor"><div class="vaba-player" id="vaba-player-col">${htmlPlayerAbaVideo()}</div>
      <div class="vaba-secoes" id="vaba-secoes">${htmlSecoesAbaVideo()}</div></div>
      <div class="vaba-rodape" id="vaba-rodape">${htmlRodapeAbaVideo()}</div>`
      : avulso && v.situacao === "aguardando_envio" ? "" : `<p class="sub">${v.situacao === "aguardando_envio" ? "" : "O vídeo corrigido aparece aqui quando o corretor terminar."}</p>`}
    ${htmlRodapeAvulso(v)}</div>`;
}
function htmlPlayerAbaVideo(){
  const a = abaVideo(), v = a.v, pv = a.previa, r = objVideo(v.relatorio), qms = Array.isArray(r.quadros_ms) ? r.quadros_ms : [], capa = objVideo(r.capa);
  if(!pv || pv.id !== v.id) return `<div class="acoes"><button class="btn" type="button" data-acao="vaba-previa" data-id="${h(v.id)}">Ver o vídeo (link de 10 minutos)</button></div>
    <p class="sub">Só para quem está logado; quem viu fica registrado.</p>`;
  return `<video id="vaba-player" controls playsinline preload="auto" src="${h(pv.video)}"></video>
    <p class="sub" id="vaba-tempo">0 s</p>
    <div class="acoes vaba-passos"><button class="btn peq sec" type="button" data-acao="vaba-passo" data-passo="-1">−1 s</button>
      <button class="btn peq sec" type="button" data-acao="vaba-passo" data-passo="-0.1">−0,1 s</button>
      <button class="btn peq" type="button" data-acao="vaba-passo" data-passo="0" aria-label="Tocar ou pausar">▶ / ❚❚</button>
      <button class="btn peq sec" type="button" data-acao="vaba-passo" data-passo="0.1">+0,1 s</button>
      <button class="btn peq sec" type="button" data-acao="vaba-passo" data-passo="1">+1 s</button></div>
    <label class="video-check"><input type="checkbox" id="vaba-previa-ligada"${a.previaLigada ? " checked" : ""}> Prévia com as mudanças (pula os cortes)</label>
    ${pv.capa ? `<figure class="vaba-capa-previa"><figcaption class="sub"><b>Capa do reel — é assim que vai sair no Instagram:</b></figcaption>
      <img src="${h(pv.capa)}" alt="Capa do reel, como vai aparecer na publicação"></figure>` : ""}
    <details class="vaba-quadros"><summary>${pv.capa ? "Quadros do vídeo" : "Capa e quadros"}</summary>
      ${!pv.capa ? `<p class="sub">Sem capa-arte: o Instagram usa o primeiro quadro. Para gerar a capa, use o botão em “Capa do reel”, abaixo.</p>` : ""}
      <div class="video-quadros">${pv.quadros.map((q, i) => `<figure><img src="${h(q)}" alt="Quadro ${i + 1} do vídeo corrigido">
        <figcaption class="sub">Quadro ${i + 1}${numVideo(qms[i]) !== null ? `, aos ${segVideo(qms[i] / 1000)} s` : ""}</figcaption></figure>`).join("")}</div></details>
    <p class="sub">Aberto às ${h(new Date(pv.em).toLocaleTimeString("pt-BR", {hour:"2-digit", minute:"2-digit"}))}; o link vale 10 minutos (vencido, a tela pede outro sozinha). A prévia pula os cortes novos; o que volta ao vídeo (um corte desfeito, um trecho mantido) só aparece depois de montar.</p>`;
}
const secaoAbaVideo = (id, titulo, corpo, resumo) => `<details class="painel vaba-secao" id="vaba-sec-${id}" data-secao="${id}"${abaVideo().abertas[id] ? " open" : ""}><summary><h2>${titulo}</h2>${resumo ? ` <span class="vaba-sec-resumo">${h(resumo)}</span>` : ""}</summary>${corpo}</details>`;
// v0.97.0: o resumo do estado de cada seção, à vista no título — você vê como está sem precisar abrir
function resumoSecaoVideo(v, r){
  const pal = objVideo(abaVideo().paleta), rel = objVideo(v.relatorio);
  const nome = (lista, chave, padrao) => (listaVideo(pal[lista]).find(x => x.chave === chave)?.nome || padrao).replace(/ \(padrão\)$/, "");
  const cortesMeio = listaVideo(rel.cortes).filter(c => numVideo(c.em_s) !== null).length;
  const blocos = listaVideo(objVideo(rel.legenda).lista).length;
  const capaLinhas = textosVideo(r.capa?.linhas).filter(Boolean);
  return {
    cortes: [numVideo(v.duracao_final) !== null ? segVideo(v.duracao_final) + " s" : "", cortesMeio ? cortesMeio + " no meio" : "começo e fim"].filter(Boolean).join(" · "),
    estilo: [nome("tamanhos", r.tamanho, "Média"), nome("posicoes", r.posicao, "Rodapé"), nome("cores", r.cor, "Marinho")].join(" · ") + (r.compacta ? " · compacta" : ""),
    legenda: blocos ? blocos + " bloco" + (blocos > 1 ? "s" : "") : "",
    capa: capaLinhas.length ? "“" + cortarPauta(capaLinhas.join(" "), 22) + "”" : "sem capa-arte",
    gancho: r.sem_gancho ? "sem gancho" : (textoDe(r.gancho) ? "“" + cortarPauta(r.gancho, 18) + "”" : "—"),
    cartela: r.molde && r.molde.final === "molde" ? "final no molde" : r.extra && r.extra.modo === "sem" ? "sem texto extra" : r.extra && r.extra.modo === "proprio" ? "texto próprio" : "texto das Configurações",
    molde: r.molde ? [MOLDE_NOMES[r.molde.modelo], r.molde.camera ? "câmera" : "", r.molde.musica ? "música" : "", r.molde.final === "molde" ? "final no molde" : ""].filter(Boolean).join(" · ") : "desligado"
  };
}
function htmlSecoesAbaVideo(){
  const a = abaVideo(), v = a.v, ed = editavelVideo(v, a.peca), r = rascunhoVideo(v), s = resumoSecaoVideo(v, r);
  // v0.97.0: os três principais primeiro (Cortes, Legenda, Capa) e os extras (gancho, cartela) ao fim; cada um com o resumo do estado.
  // v0.101.0 (fluxo do reel enxuto): a capa em DESTAQUE no topo; a Legenda vira um bloco só (estilo + “corrigir o texto” aninhado);
  // emojis nos títulos. O que abre por padrão não muda (só Cortes) nem as funções: só a organização.
  const capaTopo = a.previa?.capa ? `<figure class="vaba-capa-topo"><img src="${h(a.previa.capa)}" alt="Capa do reel"><figcaption class="sub">A capa que vai sair — abra “Capa” abaixo para trocar.</figcaption></figure>` : "";
  const legenda = secaoAbaVideo("estilo", "📝 Legenda",
    htmlEstiloAbaVideo(v, r, ed) + secaoAbaVideo("legenda", "Corrigir o texto palavra por palavra", htmlLegendaAbaVideo(v, r, ed), s.legenda), s.estilo);
  return capaTopo + [secaoAbaVideo("cortes", "✂️ Cortes — começo, fim e trechos", htmlCortesAbaVideo(v, r, ed), s.cortes),
    legenda,
    secaoAbaVideo("capa", "🖼️ Capa do reel", htmlCapaAbaVideo(v, r, ed), s.capa),
    secaoAbaVideo("molde", "🎞️ Molde do reel", htmlMoldeAbaVideo(v, r, ed), s.molde),
    secaoAbaVideo("gancho", "🎬 Gancho (0 a 3 s)", htmlGanchoAbaVideo(v, r, ed), s.gancho),
    secaoAbaVideo("cartela", "🏷️ Cartela final", htmlCartelaAbaVideo(v, r, ed), s.cartela)].join("");
}
/* 1. Cortar: a linha do tempo, as palavras, a seleção, os cortes novos, os já no vídeo, os do robô e as divergências */
function htmlCortesAbaVideo(v, r, ed){
  const a = abaVideo(), m = mapaVideo(v), rel = objVideo(v.relatorio), dis = ed ? "" : " disabled";
  if(!m) return `<div class="aviso alerta" id="vaba-sem-mapa">Este vídeo foi montado pelo robô de antes desta versão: os cortes e a capa precisam de uma montagem nova (não transcreve de novo).</div>
    ${ed ? `<div class="acoes"><button class="btn" type="button" data-acao="vaba-liberar">Montar de novo para liberar os cortes e a capa</button></div>` : ""}`;
  const fala = falaDoVideoS(m), total = fala + numVideo(m.pad_q || 0) / ABA_VIDEO_FPS + cartelaSVideo() - 0.4, pct = t => Math.max(0, Math.min(100, 100 * t / total));
  const pulos = pulosDaPreviaVideo(v, r), unidades = listaVideo(rel.unidades);
  const linha = `<div class="vaba-linha" id="vaba-linha" role="img" aria-label="Linha do tempo do vídeo">
    ${pulos.map(([x, y]) => `<span class="vaba-faixa novo" style="left:${pct(x)}%;width:${pct(y) - pct(x)}%"></span>`).join("")}
    <span class="vaba-faixa cartela" style="left:${pct(Math.max(0, fala + numVideo(m.pad_q || 0) / ABA_VIDEO_FPS - 0.4))}%;right:0"></span>
    <span class="vaba-cursor" id="vaba-cursor" style="left:0"></span></div>
    <p class="sub vaba-legenda-linha"><span class="vaba-marca novo"></span> corte novo · <span class="vaba-marca cartela"></span> cartela (fica sempre)</p>`;
  const cortada = u => pulos.some(([x, y]) => u.a >= x - 0.01 && u.b <= y + 0.01);
  const sel = a.selecao;
  const palavras = unidades.length ? `<div class="vaba-palavras" id="vaba-palavras">${unidades.map((u, i) => `<button type="button" class="vaba-p${cortada(u) ? " cortada" : ""}${sel && i >= sel[0] && i <= sel[1] ? " sel" : ""}" data-acao="vaba-palavra" data-i="${i}" data-a="${numVideo(u.a) ?? 0}">${h(u.t)}</button>`).join("")}</div>`
    : `<p class="sub">As palavras não vieram no relatório (ele ficou grande e foi resumido): marque os cortes pelo player.</p>`;
  const nomeSel = sel ? `“${h(unidades[sel[0]]?.t)}”${sel[1] !== sel[0] ? ` a “${h(unidades[sel[1]]?.t)}”` : ""}` : "";
  const botoes = !ed ? "" : `<div class="acoes vaba-sel">${sel ? `<button class="btn peq" type="button" data-acao="vaba-cortar">Cortar ${nomeSel}</button>
      <button class="btn peq sec" type="button" data-acao="vaba-comecar-palavra">Começar nesta palavra</button>
      <button class="btn peq sec" type="button" data-acao="vaba-terminar-palavra">Terminar depois dela</button>
      <button class="btn peq sec" type="button" data-acao="vaba-limpar-selecao">Limpar a seleção</button>` : `<span class="sub">Selecione uma palavra (ou duas, para um trecho).</span>`}</div>
    <div class="acoes vaba-pelo-player"><span class="sub">Pelo player:</span>
      <button class="btn peq sec" type="button" data-acao="vaba-marcar-de"${a.previa ? "" : " disabled"}>Marcar começo do corte</button>
      <button class="btn peq sec" type="button" data-acao="vaba-marcar-ate"${a.previa && a.marca !== null && a.marca !== undefined ? "" : " disabled"}>Marcar fim do corte</button>
      <button class="btn peq sec" type="button" data-acao="vaba-comecar-aqui"${a.previa ? "" : " disabled"}>Começar aqui</button>
      <button class="btn peq sec" type="button" data-acao="vaba-terminar-aqui"${a.previa ? "" : " disabled"}>Terminar aqui</button></div>
    ${a.marca !== null && a.marca !== undefined ? `<p class="sub" id="vaba-marca">Começo do corte marcado aos ${segVideo(tDoQ(m, a.marca)[0])} s: leve o player ao fim e clique em “Marcar fim do corte”.</p>` : ""}`;
  // os cortes novos (ainda não montados) e os do editor que já estão no vídeo (com o desfazer)
  const antes = objVideo(v.ajustes), velhos = Array.isArray(antes.cortar) ? antes.cortar : [], chave = c => c[0] + ":" + c[1];
  const cortesRel = listaVideo(rel.cortes).filter(c => c.tipo === "editor");
  const novos = r.cortar.filter(c => !velhos.some(x => chave(x) === chave(c)));
  const listaNovos = `<h3>Mudanças de corte (ainda não montadas)</h3>${novos.length || r.inicio_q !== inteiroVideo(antes.inicio_q) || r.fim_q !== inteiroVideo(antes.fim_q) ? `<ol class="vaba-cortes" id="vaba-cortes-novos">
    ${novos.map(c => { const x = tDoQ(m, c[0])[0], y = tDoQ(m, c[1])[0], txt = unidades.filter(u => u.a >= x - 0.01 && u.b <= y + 0.01).map(u => u.t).join(" ");
      return `<li>${segVideo(x)} s a ${segVideo(y)} s (${segVideo((c[1] - c[0]) / ABA_VIDEO_FPS)} s)${txt ? ` “${h(cortarPauta(txt, 60))}”` : ""}
        <span class="acoes"><button class="btn peq sec" type="button" data-acao="vaba-ouvir" data-em="${x}">Ouvir</button>${ed ? `<button class="btn peq sec" type="button" data-acao="vaba-desfazer" data-de="${c[0]}" data-ate="${c[1]}">Desfazer</button>` : ""}</span></li>`; }).join("")}
    ${r.inicio_q !== inteiroVideo(antes.inicio_q) ? `<li>${r.inicio_q === null ? "Sem o começo marcado (volta na próxima montagem)" : `Começa aos ${segVideo(tDoQ(m, r.inicio_q)[0])} s`}${ed ? ` <span class="acoes"><button class="btn peq sec" type="button" data-acao="vaba-desfazer" data-marca="inicio_q">Desfazer</button></span>` : ""}</li>` : ""}
    ${r.fim_q !== inteiroVideo(antes.fim_q) ? `<li>${r.fim_q === null ? "Sem o fim marcado (volta na próxima montagem)" : `Termina aos ${segVideo(tDoQ(m, r.fim_q)[0])} s`}${ed ? ` <span class="acoes"><button class="btn peq sec" type="button" data-acao="vaba-desfazer" data-marca="fim_q">Desfazer</button></span>` : ""}</li>` : ""}</ol>`
    : `<p class="sub">Nenhuma ainda. Até 30 cortes por vídeo.</p>`}`;
  const listaVelhos = velhos.length || inteiroVideo(antes.inicio_q) !== null || inteiroVideo(antes.fim_q) !== null ? `<h3>Já no vídeo</h3><ul class="vaba-cortes" id="vaba-cortes-velhos">
    ${velhos.map(c => { const fica = r.cortar.some(x => chave(x) === chave(c)), info = cortesRel.find(x => x.chave === "e:" + c[0]);
      return `<li>Corte do editor${info && numVideo(info.em_s) !== null ? ` aos ${segVideo(info.em_s)} s` : ""} (${segVideo((c[1] - c[0]) / ABA_VIDEO_FPS)} s)${textoDe(info?.texto) ? ` “${h(info.texto)}”` : ""}
        ${fica ? (ed ? `<span class="acoes"><button class="btn peq sec" type="button" data-acao="vaba-desfazer-salvo" data-de="${c[0]}" data-ate="${c[1]}">Desfazer</button></span>` : "")
          : ` ${selo("desfeito: volta na próxima montagem (a prévia ainda não mostra)", "alerta")}${ed ? ` <span class="acoes"><button class="btn peq sec" type="button" data-acao="vaba-refazer-salvo" data-de="${c[0]}" data-ate="${c[1]}">Manter o corte</button></span>` : ""}`}</li>`; }).join("")}
    ${inteiroVideo(antes.inicio_q) !== null ? `<li>Começo marcado (${segVideo(objVideo(rel.edicao).inicio_cortado_s || 0)} s tirados do começo)</li>` : ""}
    ${inteiroVideo(antes.fim_q) !== null ? `<li>Fim marcado (${segVideo(objVideo(rel.edicao).fim_cortado_s || 0)} s tirados do fim)</li>` : ""}</ul>` : "";
  // os cortes do robô no meio da fala ("Manter este trecho") e as divergências ("A transcrição errou" e "Cortar este trecho")
  const meio = listaVideo(rel.cortes).filter(c => numVideo(c.em_s) !== null && c.tipo !== "editor");
  const robo = meio.length ? `<h3>Cortes do robô</h3><ul class="vaba-cortes" id="vaba-cortes-robo">${meio.map(c => { const k = CHAVE_CORTE.test(String(c.chave ?? "")) ? c.chave : "";
    return `<li>${h(deMapaVideo(TIPOS_CORTE, c.tipo) || c.tipo)} aos ${segVideo(c.em_s)} s (${segVideo(c.dur_s, 2)} s)${textoDe(c.texto) ? ` “${h(c.texto)}”` : ""}
      ${k ? `<label class="video-check"><input type="checkbox" class="vaba-manter" value="${h(k)}"${r.manter.includes(k) ? " checked" : ""}${dis}> Manter este trecho</label>` : ""}</li>`; }).join("")}</ul>` : "";
  const divs = listaVideo(rel.divergencias), aceitasAba = listaMarcas(objVideo(v.ajustes).aceitas, ID_DIVERGENCIA);
  const divergencias = divs.length ? `<h3>Divergências com o roteiro</h3><ul class="vaba-cortes" id="vaba-divergencias">${divs.map((d, i) => { const marca = ID_DIVERGENCIA.test(String(d.id ?? "")) ? d.id : "";
    const aceita = d.aceita === true || aceitasAba.includes(marca);                      // v0.40.0: "Aceitar — quis dizer o mesmo"
    return `<li>${numVideo(d.em_s) !== null ? `Aos ${segVideo(d.em_s)} s` : "No vídeo"} a fala diz “${h(d.falado)}” e o roteiro diz “${h(d.roteiro)}”${d.parece_transcricao === true && !d.cortada && !aceita ? ` — <b>parece erro da transcrição</b>: ouça e confirme` : ""}${textoDe(d.juiz) && !d.cortada && !aceita && !d.transcricao_errou ? ` — juiz de sentido: ${h(d.juiz)}` : ""}${d.veredito === "equivalente" && d.regravar === false && !aceita ? ` ${selo("quis dizer o mesmo (juiz de sentido)", "ok")}` : ""}${aceita ? ` ${selo("aceita: quis dizer o mesmo", "ok")}` : ""}${d.cortada ? ` ${selo("cortada: não vai ao ar", "ok")}` : ""}
      ${!d.cortada && ed && numVideo(d.ate_s) !== null ? `<span class="acoes"><button class="btn peq sec" type="button" data-acao="vaba-cortar-divergencia" data-i="${i}">Cortar este trecho</button></span>` : ""}
      ${!d.cortada && marca && !aceita ? `<label class="video-check"><input type="checkbox" class="vaba-errou" value="${h(marca)}"${r.errou.includes(marca) ? " checked" : ""}${dis}> A transcrição errou (vale o roteiro)</label>` : ""}
      ${ed && ["pronto", "regravar"].includes(v.situacao) && marca && !aceita && !d.transcricao_errou && !r.errou.includes(marca) && d.regravar !== false && !d.cortada ? `<span class="acoes"><button class="btn peq sec video-btn-aceitar" type="button" data-acao="vaba-aceitar" data-marca="${h(marca)}">Aceitar (quis dizer o mesmo)</button></span>` : ""}</li>`; }).join("")}</ul>` : "";
  // v0.33.0 (pedido do dono): o falado fora do roteiro, marcado para cortar com um clique (não sai sozinho: pode mudar o sentido)
  const foras = listaVideo(rel.fora_do_roteiro);
  const foraDoRoteiro = foras.length ? `<h3>Falado fora do roteiro (fica no vídeo e na legenda)</h3><ul class="vaba-cortes" id="vaba-fora">${foras.map((x, i) =>
    `<li>${numVideo(x.em_s) !== null ? `Aos ${segVideo(x.em_s)} s` : "No vídeo"}: “${h(x.texto)}”
      ${ed && numVideo(x.em_s) !== null && numVideo(x.ate_s) !== null ? `<span class="acoes"><button class="btn peq sec" type="button" data-acao="vaba-cortar-fora" data-i="${i}">Cortar este trecho</button></span>` : ""}</li>`).join("")}</ul>` : "";
  return linha + palavras + botoes + listaNovos + listaVelhos + robo + divergencias + foraDoRoteiro;
}
/* 2. Texto da legenda: um bloco por linha, cada palavra num campo */
function htmlLegendaAbaVideo(v, r, ed){
  const blocos = listaVideo(objVideo(objVideo(v.relatorio).legenda).lista), recusas = recusasLegendaVideo(v, r), rec = listaVideo(objVideo(objVideo(v.relatorio).legenda).recusados);
  const pulos = pulosDaPreviaVideo(v, r), adm = ehAdmin();   // v0.138.0: só o administrador exclui um bloco da legenda
  if(!blocos.length) return `<p class="sub">A lista dos blocos da legenda não veio no relatório.</p>`;
  return `<p class="sub">Troque palavra por palavra: cada palavra nova é a do roteiro ou parecida com a que estava; número, data, mês e termo do glossário não mudam aqui (se a fala está errada, corte o trecho ou grave de novo).${adm ? " Só o administrador pode <b>tirar</b> uma palavra (o <b>×</b> ao lado dela) que a IA transcreveu errado, ou <b>Excluir</b> o bloco inteiro: some só da legenda (o áudio e o resto não mudam)." : ""}</p>
    ${rec.length ? `<div class="aviso alerta" id="vaba-recusados">Na montagem anterior, foi recusado: ${rec.map(x => `bloco ${h(x.bloco)}, ${h(deMapaVideo(MOTIVOS_LEGENDA, x.motivo) || x.motivo)}`).join("; ")}.</div>` : ""}
    ${blocos.map((b, i) => { const ok = Number.isInteger(numVideo(b.u)) && Number.isInteger(numVideo(b.palavras)), em = numVideo(b.em_s);
      const excluido = ok && r.legenda[i] === "", texto = excluido ? "" : String(r.legenda[i] ?? b.texto ?? "");
      const sai = em !== null && pulos.some(([x, y]) => em >= x - 0.01 && em < y);
      return `<div class="vaba-bloco${sai ? " sai" : ""}${excluido ? " vaba-bloco-excluido" : ""}" data-bloco="${i}"><span class="sub">${em !== null ? `Aos ${segVideo(em)} s` : `Bloco ${i + 1}`}${sai ? " · sai com o corte" : ""}${excluido ? " · legenda excluída" : !ok ? " · não editável" : ""}</span>
        <span class="vaba-bloco-palavras">${excluido ? `<span class="sub">— legenda deste bloco excluída —</span>`
          : (ws => ws.map((w, k) => `<span class="vaba-palavra"><input type="text" class="vaba-leg" data-bloco="${i}" data-k="${k}" value="${h(w)}" size="${Math.max(2, Array.from(w).length + 1)}" maxlength="40" aria-label="Palavra ${k + 1} do bloco ${i + 1}"${ed && ok ? "" : " disabled"}>${adm && ed && ok && ws.length > 1 ? `<button class="vaba-tirar" type="button" data-acao="vaba-tirar-palavra" data-bloco="${i}" data-k="${k}" title="Tirar esta palavra (erro da IA)" aria-label="Tirar a palavra ${k + 1} do bloco ${i + 1}">×</button>` : ""}</span>`).join(""))(texto.split(" "))}</span>
        ${ed && ok ? `<button class="btn peq sec" type="button" data-acao="vaba-desfazer-bloco" data-bloco="${i}" aria-label="Desfazer a edição do bloco ${i + 1}">Desfazer</button>${adm && !excluido ? `<button class="btn peq perigo" type="button" data-acao="vaba-excluir-bloco" data-bloco="${i}" aria-label="Excluir a legenda do bloco ${i + 1}">Excluir</button>` : ""}` : ""}
        <span class="vaba-recusa sub" id="vaba-recusa-${i}">${recusas[i] ? h("Recusado: " + (deMapaVideo(MOTIVOS_LEGENDA, recusas[i]) || recusas[i]) + ".") : ""}</span></div>`; }).join("")}`;
}
/* 3. Estilo: tamanho, posição e cor (a paleta do banco), a compacta e a amostra */
function htmlEstiloAbaVideo(v, r, ed){
  const pal = objVideo(abaVideo().paleta), dis = ed ? "" : " disabled";
  const grupo = (nome, lista, atual, rotulo) => `<fieldset class="checks vaba-escolha"><legend>${rotulo}</legend>${listaVideo(pal[lista]).map(x =>
    `<label><input type="radio" name="vaba-${nome}" value="${h(x.chave)}"${x.chave === atual ? " checked" : ""}${dis}> ${h(x.nome)}</label>`).join("")}</fieldset>`;
  return `${r.molde ? `<p class="sub" id="vaba-estilo-molde">No molde, a legenda sai sempre embaixo (a posição daqui vale para o reel sem molde); o tamanho e a cor valem nos dois.</p>` : ""}
    ${grupo("tamanho", "tamanhos", r.tamanho, "Tamanho")}${grupo("posicao", "posicoes", r.posicao, "Posição")}
    <fieldset class="checks vaba-cores"><legend>Cor (só as da Artecon)</legend>${listaVideo(pal.cores).map(c =>
      `<label class="vaba-cor"><input type="radio" name="vaba-cor" value="${h(c.chave)}"${c.chave === r.cor ? " checked" : ""}${dis}>
        <span class="vaba-amostra-cor" style="background:${/^#[0-9A-Fa-f]{6}$/.test(c.caixa) ? c.caixa : "#011F48"};color:${/^#[0-9A-Fa-f]{6}$/.test(c.texto) ? c.texto : "#FFFFFF"}">Aa</span> ${h(c.nome)}</label>`).join("")}</fieldset>
    <label class="video-check"><input type="checkbox" id="vaba-compacta"${r.compacta ? " checked" : ""}${dis}> Legenda compacta (1 linha, letra menor)</label>
    <div class="vaba-amostra-caixa">${htmlAmostraLegenda(v, r)}<p class="sub">Amostra: o vídeo muda depois de montar de novo. “Em cima” pode cobrir o rosto.</p></div>`;
}
function htmlAmostraLegenda(v, r){
  const c = listaVideo(objVideo(abaVideo().paleta).cores).find(x => x.chave === r.cor) || {texto:"#FFFFFF", caixa:"#011F48"};
  const cor = x => /^#[0-9A-Fa-f]{6}$/.test(x) ? x : "#011F48", bloco = listaVideo(objVideo(objVideo(v.relatorio).legenda).lista)[0];
  const texto = r.legenda[0] ?? bloco?.texto ?? "O texto da legenda";
  const gancho = r.sem_gancho ? "" : r.gancho.replace(/\s+/g, " ").trim();
  return `<div class="vaba-amostra" id="vaba-amostra" data-posicao="${h(r.posicao)}" data-tamanho="${h(r.tamanho)}">
    <span class="vaba-amostra-rosto"></span>
    ${gancho ? `<span class="vaba-amostra-gancho" style="background:${cor(c.caixa)}cc;color:${cor(c.texto)}">${h(cortarPauta(gancho, 44))}</span>` : ""}
    <span class="vaba-amostra-fala${r.compacta ? " compacta" : ""}" style="background:${cor(c.caixa)}cc;color:${cor(c.texto)}">${h(cortarPauta(texto, r.compacta ? 30 : 48))}</span></div>`;
}
/* 4. Gancho */
function htmlGanchoAbaVideo(v, r, ed){
  const dis = ed ? "" : " disabled", travas = termosDoEditor(r).filter(([l]) => l === "no texto do gancho");
  return `<label for="vaba-gancho">Texto do gancho (de 0 a 3 s)</label>
    <input id="vaba-gancho" type="text" maxlength="120" value="${h(r.gancho)}"${r.sem_gancho ? " disabled" : dis}>
    <p class="sub"><span id="vaba-gancho-conta">${Array.from(r.gancho).length}</span>/120 · Até uns 44 caracteres cabem em 2 linhas; o que não couber fica de fora com aviso.</p>
    <label class="video-check"><input type="checkbox" id="vaba-sem-gancho"${r.sem_gancho ? " checked" : ""}${dis}> Sem texto do gancho</label>
    <div id="vaba-gancho-termos">${travas.length ? `<div class="aviso erro">${h(msgTermosPeca(travas, "montar"))}</div>` : ""}</div>
    <p class="sub">É o “Texto do gancho” da peça: mudar aqui muda lá também (a peça pronta volta a “em produção”).</p>`;
}
/* 5. Cartela final: as linhas (refazer) e o texto extra (o das Configurações, um próprio ou sem) */
function htmlCartelaAbaVideo(v, r, ed){
  const dis = ed ? "" : " disabled", nova = linhasCartela(v.fala_pessoa), mudou = JSON.stringify(nova) !== JSON.stringify(v.cartela_linhas || []);
  const linhas = r.refazer ? nova : (Array.isArray(v.cartela_linhas) ? v.cartela_linhas : []), conf = textoDe(confVideo().cartela_extra);
  const travas = termosDoEditor(r).filter(([l]) => l === "no texto extra da cartela");
  return `${r.molde?.final === "molde" ? `<div class="aviso info" id="vaba-cartela-molde">No molde, com o final “identificação no próprio molde”, a cartela não entra: a 1ª linha abaixo (a linha legal) sai no fim do molde, com “Fale conosco”.</div>` : ""}
    <ul class="video-cartela" id="vaba-cartela-linhas">${linhas.map(l => `<li>${h(l)}</li>`).join("")}</ul>
    <label class="video-check"><input type="checkbox" id="vaba-refazer"${r.refazer ? " checked" : ""}${dis}> Refazer com as Configurações e Pessoas e termos de hoje${mudou ? ` <span class="selo alerta">mudou</span>` : ""}</label>
    <fieldset class="checks vaba-extra"><legend>Texto extra</legend>
      <label><input type="radio" name="vaba-extra" value="config"${r.extra.modo === "config" ? " checked" : ""}${dis}> O das Configurações: “${h(conf || "nenhum")}”</label>
      <label><input type="radio" name="vaba-extra" value="proprio"${r.extra.modo === "proprio" ? " checked" : ""}${dis}> Próprio deste vídeo:</label>
      <input id="vaba-extra-texto" type="text" maxlength="120" value="${h(r.extra.texto)}" aria-label="Texto extra próprio deste vídeo"${ed && r.extra.modo === "proprio" ? "" : " disabled"}>
      <label><input type="radio" name="vaba-extra" value="sem"${r.extra.modo === "sem" ? " checked" : ""}${dis}> Sem texto extra</label></fieldset>
    <div id="vaba-extra-termos">${travas.length ? `<div class="aviso erro">${h(msgTermosPeca(travas, "montar"))}</div>` : ""}</div>
    ${faltaIdentificacao().length ? `<div class="aviso erro">A cartela leva a identificação legal: falta ${faltaIdentificacao().join(" e ")} em Configurações → Assinatura.</div>` : ""}
    <p class="sub">A identificação legal e a linha de quem fala vêm das Configurações e de Pessoas e termos: não se editam aqui.</p>`;
}
/* 6. Capa */
function htmlCapaAbaVideo(v, r, ed){
  const a = abaVideo(), m = mapaVideo(v), capa = objVideo(objVideo(v.relatorio).capa);
  const caiu = m && r.capa_q !== null && !quadroFicaVideo(m, ajustesDoEditor(v, r), r.capa_q);
  return `${a.previa?.capa ? `<figure class="vaba-capa"><img src="${h(a.previa.capa)}" alt="Capa atual do reel"><figcaption class="sub">Capa atual${numVideo(capa.em_ms) !== null ? `, aos ${segVideo(capa.em_ms / 1000)} s` : ""}${capa.movida ? " (foi para o quadro mais perto)" : ""}</figcaption></figure>`
      : `<p class="sub" id="vaba-capa-atual">${numVideo(capa.em_ms) !== null ? `Capa aos ${segVideo(capa.em_ms / 1000)} s (abra o vídeo para ver).` : "Sem capa escolhida: o Instagram usa o primeiro quadro."}</p>`}
    ${r.capa_q !== inteiroVideo(objVideo(v.ajustes).capa_q) && m ? `<p id="vaba-capa-nova">${r.capa_q === null ? "A capa escolhida sai na próxima montagem." : `Capa nova aos ${segVideo(tDoQ(m, r.capa_q)[0])} s (aparece depois de montar).`}</p>` : ""}
    ${caiu ? `<div class="aviso erro" id="vaba-capa-cortada">A capa caiu num trecho cortado: escolha outro quadro.</div>` : ""}
    ${ed && m ? `<div class="acoes"><button class="btn peq" type="button" data-acao="vaba-capa-aqui"${a.previa ? "" : " disabled"}>Usar o quadro do player como capa (agora: <span id="vaba-capa-agora">0</span> s)</button>
      ${r.capa_q !== null ? `<button class="btn peq sec" type="button" data-acao="vaba-capa-tirar">Tirar a capa escolhida</button>` : ""}</div>` : ""}
    <h4>Título da capa (a arte do molde)</h4>
    ${ed && v.peca_id ? `<div class="acoes"><button class="btn verde peq" type="button" data-acao="vaba-capa-ia">Gerar a capa com a IA e montar de novo</button>
      ${["pronto", "regravar"].includes(v.situacao) ? `<button class="btn peq sec" type="button" data-acao="vaba-capa-ver">Visualizar a capa</button>` : ""}
      <span class="sub">Um clique: a IA escreve o título a partir do roteiro da peça e o robô já remonta o vídeo com a capa-arte no molde (e a legenda no rodapé). Depois é só aprovar. Para o vídeo gravado antes da capa automática — no envio novo, isso já acontece sozinho.</span></div>` : ""}
    ${[0, 1, 2].map(i => `<input id="vaba-capa-linha-${i}" type="text" maxlength="18" value="${h(r.capa.linhas[i])}" aria-label="Linha ${i + 1} do título da capa" placeholder="Linha ${i + 1}${i === 2 ? " (sai em amarelo)" : ""}"${ed ? "" : " disabled"}>`).join("")}
    <div class="grade"><div><label for="vaba-capa-categoria">Categoria (a faixa vermelha)</label>
      <input id="vaba-capa-categoria" type="text" maxlength="24" value="${h(r.capa.categoria)}"${ed ? "" : " disabled"}></div>
    <div><label for="vaba-capa-subtitulo">Subtítulo</label>
      <input id="vaba-capa-subtitulo" type="text" maxlength="48" value="${h(r.capa.subtitulo)}"${ed ? "" : " disabled"}></div></div>
    <p class="sub">Com o título, o robô desenha a CAPA-ARTE no molde da Artecon (a pessoa recortada, o painel e o logotipo), no quadro escolhido acima ou no mais nítido. A última linha preenchida sai em amarelo. Apagar as linhas volta à capa simples (só o quadro). Sem escolher quadro, com o título, a capa sai mesmo assim.</p>
    <p class="sub">A capa é um quadro da fala, sem a legenda; na peça aprovada, baixe-a junto com o vídeo para postar.</p>`;
}
/* 7. v0.165.0: o MOLDE DO REEL — a gravação dentro de um dos 7 modelos (a prévia animada, o modelo, a câmera, o gancho, a música, o final
   e os textos de cada trecho). Nada vai ao banco até "Montar de novo com estas mudanças". */
function htmlMoldeAbaVideo(v, r, ed){
  const a = abaVideo(), dis = ed ? "" : " disabled", mo = r.molde, L = MOLDE_LIMITES;
  const liga = `<label class="video-check"><input type="checkbox" id="vaba-molde-ligado"${mo ? " checked" : ""}${dis}> Montar este reel no molde da Artecon</label>
    <p class="sub">A gravação entra num dos 7 modelos aprovados: uma abertura de 1,6 s, os textos de cada trecho em volta da pessoa e o final. A legenda gravada fica inteira, sempre embaixo, e nenhum texto passa na frente do rosto. Montar de novo não transcreve de novo.</p>`;
  if(!mo) return liga + (abVideo(v) ? `<p class="sub" id="vaba-molde-saindo">Este vídeo está no molde agora: desligado, a próxima montagem sai sem ele.</p>` : "");
  const fala = mapaVideo(v) ? falaDoVideoS(mapaVideo(v)) : null, musicas = Array.isArray(a.musicas) ? a.musicas : null;
  const campo = (id, rot, valor, max, extra = "") => `<div><label for="${id}">${rot}</label><input id="${id}" type="text" maxlength="${max}" value="${h(valor)}"${dis}${extra}></div>`;
  const mini = MOLDE_MODELOS.map(k => `<label class="vaba-molde-mod${mo.modelo === k ? " escolhido" : ""}"><input type="radio" name="vaba-molde-modelo" value="${k}"${mo.modelo === k ? " checked" : ""}${dis}>
      <canvas class="vaba-molde-mini" data-modelo="${k}" width="108" height="192" aria-hidden="true"></canvas><span>${h(MOLDE_NOMES[k])}</span></label>`).join("");
  const opcoes = musicas ? musicas.map(x => `<option value="${h(x.id)}"${mo.musica === x.id ? " selected" : ""}>${h(x.nome)} (${h(x.estilo)}, ${h(minSegVideo(x.duracao_s))})</option>`).join("") : "";
  const fora = mo.musica && musicas && !musicas.some(x => x.id === mo.musica) ? `<option value="${h(mo.musica)}" selected>Música nº ${h(mo.musica)} (fora da biblioteca: o reel sai sem música)</option>` : "";
  const escolhida = musicas?.find(x => x.id === mo.musica);
  const cenas = mo.cenas.map((c, i) => `<fieldset class="vaba-molde-cena" data-cena="${i}"><legend>Trecho ${i + 1}</legend>
      <div class="grade">${campo(`vaba-molde-texto-${i}`, `Texto (até ${L.texto})`, c.texto, L.texto)}
        ${campo(`vaba-molde-destaque-${i}`, "Destaque (um pedaço do texto, em cor)", c.destaque, L.destaque)}
        ${campo(`vaba-molde-rotulo-${i}`, `Rótulo (até ${L.rotulo})`, c.rotulo, L.rotulo)}
        ${campo(`vaba-molde-apoio-${i}`, `Apoio (até ${L.apoio})`, c.apoio, L.apoio)}</div>
      ${mo.modelo === "lista" ? `<div class="grade vaba-molde-itens">${[0, 1, 2].map(j => campo(`vaba-molde-item-${i}-${j}`, `Ícone ${j + 1}`, c.itens[j], L.item)).join("")}</div>` : ""}
      ${ed && mo.cenas.length > 1 ? `<button class="btn peq sec" type="button" data-acao="vaba-molde-tirar" data-cena="${i}">Tirar este trecho</button>` : ""}</fieldset>`).join("");
  const longo = fala !== null && fala > MOLDE_FALA_MAX_S, muitas = fala !== null && mo.cenas.length > Math.max(1, Math.floor(fala / MOLDE_CENA_MIN_S));
  return liga + `<div class="vaba-molde">
    <figure class="vaba-molde-previa"><canvas id="vaba-molde-canvas" width="270" height="480" aria-label="Prévia animada do molde ${h(MOLDE_NOMES[mo.modelo])}"></canvas>
      <figcaption class="sub" id="vaba-molde-legenda-previa">${a.previa && !abVideo(v) ? "Prévia com a gravação (a do player)." : "Prévia: a silhueta fica no lugar da pessoa; abra o vídeo para ver com a gravação."} Os tempos dos trechos saem da fala na montagem.</figcaption></figure>
    <div class="vaba-molde-campos">
    <fieldset class="vaba-molde-modelos"><legend>Modelo</legend><div class="vaba-molde-grade">${mini}</div></fieldset>
    <div class="vaba-molde-liga">
      <label class="video-check"><input type="checkbox" id="vaba-molde-camera"${mo.camera ? " checked" : ""}${dis}> Câmera (um zoom leve, de até 12%)</label>
      <label class="video-check"><input type="checkbox" id="vaba-molde-gancho"${r.sem_gancho ? "" : " checked"}${dis}> Gancho nos primeiros segundos (o texto da seção “Gancho”)</label></div>
    <div class="vaba-molde-musica"><label for="vaba-molde-musica">Música de fundo</label>
      ${musicas === null ? `<p class="sub" id="vaba-molde-sem-biblioteca">A biblioteca de músicas não abriu: o reel sai sem música (veja Configurações → Músicas dos reels).</p>`
        : `<div class="acoes"><select id="vaba-molde-musica"${dis}><option value="">Sem música</option>${fora}${opcoes}</select>
          <button class="btn peq sec" type="button" data-acao="vaba-molde-ouvir"${escolhida ? "" : " disabled"}>▶ Ouvir</button></div><div id="vaba-molde-som"></div>
          ${escolhida?.exige_credito ? `<div class="aviso alerta" id="vaba-molde-credito">Esta música pede crédito na legenda do post: “${h(escolhida.credito)}”. Depois de montar, a peça mostra o botão que acrescenta o crédito às legendas (sem ele, a peça não fica pronta).</div>` : ""}
          ${!musicas.length ? `<p class="sub">Nenhuma música pronta na biblioteca ainda (Configurações → Músicas dos reels).</p>` : ""}`}</div>
    <fieldset class="checks vaba-molde-final"><legend>Final</legend>
      <label><input type="radio" name="vaba-molde-final" value="cartela"${mo.final === "cartela" ? " checked" : ""}${dis}> A cartela de sempre, depois do molde</label>
      <label><input type="radio" name="vaba-molde-final" value="molde"${mo.final === "molde" ? " checked" : ""}${dis}> A identificação no próprio molde (“Fale conosco” e a linha legal, 1,5 s), sem cartela</label></fieldset>
    <h4>Abertura (1,6 s)</h4>
    <div class="grade">${campo("vaba-molde-titulo", `Título (até ${L.titulo})`, mo.abertura.titulo, L.titulo)}${campo("vaba-molde-ab-apoio", `Apoio (até ${L.apoioAbertura})`, mo.abertura.apoio, L.apoioAbertura)}</div>
    ${mo.modelo === "plantao" ? campo("vaba-molde-fonte", `Fonte (a linha “Fonte:” do Plantão, até ${L.fonte})`, mo.fonte, L.fonte) : ""}
    <h4>Os trechos (o robô troca de trecho pelo tempo da fala)</h4>
    <div id="vaba-molde-cenas">${cenas}</div>
    ${ed ? `<div class="acoes">${mo.cenas.length < L.cenas ? `<button class="btn peq sec" type="button" data-acao="vaba-molde-mais">+ Trecho</button>` : ""}
      <button class="btn peq sec" type="button" data-acao="vaba-molde-padrao">Recomeçar com os textos da peça</button></div>` : ""}
    <div id="vaba-molde-confere">${htmlConfereMoldeVideo(v, r)}</div>
    ${longo ? `<div class="aviso alerta" id="vaba-molde-longo">A fala tem ${segVideo(fala)} s: o molde vale até ${MOLDE_FALA_MAX_S / 60} minutos de fala; acima disso o reel sai sem o molde, com aviso.</div>` : ""}
    ${muitas && !longo ? `<div class="aviso alerta" id="vaba-molde-muitas">A fala tem ${segVideo(fala)} s: cabem ${Math.max(1, Math.floor(fala / MOLDE_CENA_MIN_S))} trechos (cada um fica ao menos ${segVideo(MOLDE_CENA_MIN_S)} s); os do fim ficam de fora.</div>` : ""}
    </div></div>`;
}
/* o crédito que a música escolhida exige na legenda do post ("" sem música ou sem crédito) */
const creditoMoldeVideo = r => { const id = r.molde?.musica, x = id && Array.isArray(abaVideo().musicas) ? abaVideo().musicas.find(m => m.id === id) : null;
  return x?.exige_credito ? textoDe(x.credito) : ""; };
const minSegVideo = s => { const t = Math.round(Number(s) || 0); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
/* a conferência ao vivo: os textos cabem? os termos da publicidade? (o mesmo arranjo do robô) */
function htmlConfereMoldeVideo(v, r){
  if(!r.molde) return "";
  const falta = moldeFaltaVideo(r), cabe = conferirMoldeVideo(r), termos = termosDoEditor(r).filter(([l]) => l === "nos textos do molde");
  const out = [];
  if(falta) out.push(`<div class="aviso erro">${h(falta)}</div>`);
  if(termos.length) out.push(`<div class="aviso erro">${h(msgTermosPeca(termos, "montar"))}</div>`);
  if(cabe?.ganchoNaoCabe) out.push(`<div class="aviso alerta">O texto do gancho não cabe no lugar do texto deste modelo: o reel sai sem ele (encurte na seção “Gancho”).</div>`);
  if(!out.length) out.push(`<p class="sub vaba-molde-ok">${cabe ? "✓ Os textos cabem no modelo." : "Os textos são conferidos de novo na montagem."}</p>`);
  return out.join("");
}
/* a prévia animada: a grande (o modelo escolhido) e as 7 miniaturas, um laço só (uma miniatura por quadro, revezando) */
const MOLDE_PREVIA = {base:null, logos:null, legal:""};
function moldeBaseVideo(){
  if(MOLDE_PREVIA.base) return MOLDE_PREVIA.base;
  const c = document.createElement("canvas"); c.width = 1080; c.height = 1920; const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, 1920); g.addColorStop(0, "#5B6B82"); g.addColorStop(1, "#2A3446"); x.fillStyle = g; x.fillRect(0, 0, 1080, 1920);
  x.fillStyle = "#93A1B5"; x.beginPath(); x.ellipse(540, 820, 175, 215, 0, 0, Math.PI * 2); x.fill();                    // a silhueta (nunca um rosto)
  x.beginPath(); x.ellipse(540, 1420, 420, 330, 0, Math.PI, 0); x.lineTo(960, 1920); x.lineTo(120, 1920); x.fill();
  x.fillStyle = "rgba(4,24,56,0.86)"; x.beginPath(); x.roundRect(110, 1400, 860, 150, 28); x.fill();                    // a legenda gravada (embaixo)
  x.fillStyle = "#FFFFFF"; x.font = "800 50px Montserrat, 'DM Sans', Arial"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText("A legenda gravada fica aqui", 540, 1475);
  return (MOLDE_PREVIA.base = c);
}
function logosMoldeVideo(){
  if(!MOLDE_PREVIA.logos){
    const carregar = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
    MOLDE_PREVIA.logos = {cor:null, branco:null};
    Promise.all([carregar("radar-logo-artecon.png"), carregar("radar-logo-artecon-branco.png")]).then(([cor, branco]) => { MOLDE_PREVIA.logos.cor = cor; MOLDE_PREVIA.logos.branco = branco; });
  }
  return MOLDE_PREVIA.logos;
}
function desenharMoldeVideo(mo, r, img, t, legal){
  const M = window.MOLDE_REEL, n = mo.cenas.length, D = Math.max(6, n * 3), lg = logosMoldeVideo();
  M.iniciar({...mo, cenas:M.dividir(mo.cenas, D), gancho:ganchoDaPreviaMolde(r), legal, logoCor:lg.cor, logoBranco:lg.branco});
  const ciclo = M.ABERTURA_S + D + (mo.final === "molde" ? 1.5 : 0.6), tl = t % ciclo;
  return tl < M.ABERTURA_S ? M.abertura(img, tl) : M.quadro(img, tl - M.ABERTURA_S, 0.5 + 0.5 * Math.sin(t * 9));
}
function animarMoldeVideo(){
  const a = abaVideo(); if(a.moldeLaco || !window.MOLDE_REEL || !$("#vaba-molde-canvas")) return;
  const t0 = performance.now(); let k = 0, ultimo = 0;
  const passo = agora => {
    const cv = $("#vaba-molde-canvas"), v = a.v, r = v && a.rascunhos[v.id];
    if(!cv || !r?.molde || E.aba !== "video"){ a.moldeLaco = null; return; }
    a.moldeLaco = requestAnimationFrame(passo);
    if(document.hidden || agora - ultimo < 33) return;                      // até 30 quadros por segundo
    ultimo = agora;
    const t = (agora - t0) / 1000, pl = $("#vaba-player"), comVideo = pl && pl.readyState >= 2 && !abVideo(v);
    const img = comVideo ? pl : moldeBaseVideo(), legal = (r.refazer ? linhasCartela(v.fala_pessoa) : textosVideo(v.cartela_linhas))[0] || "";
    const mo = moldeNormal(r.molde); if(!mo.cenas.length) mo.cenas = [{texto:"…"}];
    if(!mo.abertura.titulo) mo.abertura.titulo = "…";
    try{
      cv.getContext("2d").drawImage(desenharMoldeVideo(mo, r, img, t, legal), 0, 0, cv.width, cv.height);
      const minis = document.querySelectorAll(".vaba-molde-mini"), mc = minis[k++ % Math.max(1, minis.length)];
      if(mc) mc.getContext("2d").drawImage(desenharMoldeVideo({...mo, modelo:mc.dataset.modelo}, r, img, t + 0.4, legal), 0, 0, mc.width, mc.height);
    }catch(e){ /* um quadro que falha (o vídeo trocando de link) não para o laço */ }
  };
  a.moldeLaco = requestAnimationFrame(passo);
}
/* O rodapé: o resumo, a duração e os botões (só o administrador, com o vídeo editável) */
function htmlRodapeAbaVideo(){
  const a = abaVideo(), v = a.v;
  if(!editavelVideo(v, a.peca)) return "";
  const r = rascunhoVideo(v), m = mapaVideo(v), mudou = mudouAbaVideo(v, r), resumo = resumoMudancasVideo(v, r);
  const dur = m ? duracaoEstimadaVideo(m, ajustesDoEditor(v, r)) : null, meta = limiteDuracaoVideo();
  const fora = dur !== null && (dur < ABA_VIDEO_LIMITES.min || dur > ABA_VIDEO_LIMITES.max), acima = !fora && dur !== null && dur > meta;
  return `<p class="vaba-resumo" id="vaba-resumo">${resumo.length ? "Mudanças: " + h(resumo.join(", ")) : "Nenhuma mudança ainda."}</p>
    ${dur !== null ? `<p id="vaba-duracao" class="${fora ? "vaba-fora" : acima ? "vaba-acima" : ""}">Duração depois de montar: cerca de ${segVideo(dur)} s (meta: até ${segVideo(meta)} s; mínimo 5 s, máximo 15 min)${acima ? " — acima da meta: aceito, e a aprovação pede confirmação" + (dur > 90 ? "; acima de 90 s o reel sai só no Instagram" : "") : ""}</p>` : ""}
    <div class="acoes">${mudou ? `<button class="btn peq sec" type="button" data-acao="vaba-descartar">Descartar as mudanças</button>` : ""}
      <button class="btn verde" type="button" data-acao="vaba-montar"${mudou && !fora ? "" : " disabled"}>Montar de novo com estas mudanças</button>
      ${v.situacao === "pronto" && a.peca ? `<button class="btn" type="button" data-acao="vaba-publicar" data-id="${h(a.peca.id)}">Aprovar e publicar →</button>` : ""}</div>
    ${v.situacao === "pronto" && a.peca ? `<p class="sub" id="vaba-publicar-dica">Está bom? <b>Aprovar e publicar →</b> abre a peça na Pauta para conferir, aprovar e publicar — agora, em data e hora definida ou no próximo dia útil.</p>` : ""}`;
}
/* refaz as seções e o rodapé (o player fica: o vídeo não recarrega), com as seções abertas como estavam */
function redesenharEditorVideo(){
  const a = abaVideo(); if(!a.v || !$("#vaba-secoes")) return;
  a.pulos = pulosDaPreviaVideo(a.v, rascunhoVideo(a.v));
  const s = $("#vaba-secoes"), rod = $("#vaba-rodape"), y = window.scrollY;
  s.innerHTML = htmlSecoesAbaVideo();
  if(rod) rod.innerHTML = htmlRodapeAbaVideo();
  window.scrollTo(0, y);
  atualizarTempoVideo();
  animarMoldeVideo();
}
/* só o rodapé, a amostra e as recusas (enquanto digita: o campo não perde o foco) */
function atualizarRodapeVideo(){
  const a = abaVideo(), v = a.v; if(!v) return;
  const r = rascunhoVideo(v), rod = $("#vaba-rodape"), am = $("#vaba-amostra"), rec = recusasLegendaVideo(v, r);
  a.pulos = pulosDaPreviaVideo(v, r);
  if(rod) rod.innerHTML = htmlRodapeAbaVideo();
  if(am) am.outerHTML = htmlAmostraLegenda(v, r);
  document.querySelectorAll(".vaba-recusa").forEach(el => { const i = el.id.replace("vaba-recusa-", "");
    el.textContent = rec[i] ? "Recusado: " + (deMapaVideo(MOTIVOS_LEGENDA, rec[i]) || rec[i]) + "." : ""; });
  const termos = termosDoEditor(r), g = $("#vaba-gancho-termos"), x = $("#vaba-extra-termos");
  const msg = lugar => { const t = termos.filter(([l]) => l === lugar); return t.length ? `<div class="aviso erro">${h(msgTermosPeca(t, "montar"))}</div>` : ""; };
  if(g) g.innerHTML = msg("no texto do gancho");
  if(x) x.innerHTML = msg("no texto extra da cartela");
  const mc = $("#vaba-molde-confere"); if(mc) mc.innerHTML = htmlConfereMoldeVideo(v, r);      // v0.165.0
}

/* ------------------------------------------------------------- o player e a prévia */
async function abrirPreviaAbaVideo(silencioso){
  const a = abaVideo(), v = a.v; if(!v) return;
  const r = await funcaoVideo("previa", {id:v.id});
  if(!linkVideoOk(r?.video) || !Array.isArray(r?.quadros) || r.quadros.length !== 4 || !r.quadros.every(linkVideoOk) || !/^[0-9a-f]{64}$/.test(String(r?.sha256))
     || (r.capa !== null && r.capa !== undefined && !linkVideoOk(r.capa)))
    throw new ErroApi("A função devolveu a prévia fora do formato.");
  if(r.sha256 !== v.sha256) throw new ErroApi("O vídeo corrigido mudou enquanto a prévia abria: volte à lista e abra de novo.");
  a.previa = {id:v.id, sha256:r.sha256, video:r.video, quadros:r.quadros, capa:r.capa || null, em:Date.now()};
  const col = $("#vaba-player-col"); if(col) col.innerHTML = htmlPlayerAbaVideo();
  redesenharEditorVideo();
  ligarPlayerAbaVideo();
  if(!silencioso) $("#vaba-player")?.scrollIntoView({block:"nearest"});
}
/* o instante do player nos textos (o tempo, a palavra atual, o cursor da linha do tempo e a capa "agora") */
function atualizarTempoVideo(){
  const a = abaVideo(), pl = $("#vaba-player"); if(!pl || !a.v) return;
  // v0.165.0: no vídeo no molde, a fala começa depois da abertura (ab): o relatório conta o tempo da fala, o player o do vídeo
  const ab = abVideo(a.v), tv = pl.currentTime || 0, t = tv - ab, m = mapaVideo(a.v), el = $("#vaba-tempo"), agora = $("#vaba-capa-agora"), cur = $("#vaba-cursor");
  if(el) el.textContent = `${segVideo(tv)} s${Number.isFinite(pl.duration) ? ` de ${segVideo(pl.duration)} s` : ""}${ab ? (t < 0 ? " · abertura do molde" : ` · fala aos ${segVideo(t)} s`) : ""}`;
  if(agora) agora.textContent = segVideo(Math.max(0, t));
  if(cur && m){ const total = falaDoVideoS(m) + numVideo(m.pad_q || 0) / ABA_VIDEO_FPS + cartelaSVideo() - 0.4; cur.style.left = Math.max(0, Math.min(100, 100 * t / total)) + "%"; }
  const us = listaVideo(objVideo(a.v.relatorio).unidades);
  document.querySelectorAll("#vaba-palavras .vaba-p").forEach((b, i) => b.classList.toggle("atual", !!us[i] && t >= us[i].a && t < us[i].b + 0.05));
}
/* a prévia com as mudanças: dentro de um trecho que sai, o player salta para o fim dele (laço a cada quadro enquanto toca) */
function pularCortesVideo(){
  const a = abaVideo(), pl = $("#vaba-player");
  if(!pl || !a.previaLigada) return;
  const t = pl.currentTime;
  for(const [x, y] of a.pulos || []) if(t >= x && t < y - 0.02){ pl.currentTime = y; break; }
}
function ligarPlayerAbaVideo(){
  const a = abaVideo(), pl = $("#vaba-player"); if(!pl || pl.dataset.ligado) return;
  pl.dataset.ligado = "1";
  a.pulos = a.v ? pulosDaPreviaVideo(a.v, rascunhoVideo(a.v)) : [];
  const laco = () => { if(pl.paused || pl.ended || !pl.isConnected) return; pularCortesVideo(); atualizarTempoVideo(); requestAnimationFrame(laco); };
  pl.addEventListener("play", () => { pularCortesVideo(); requestAnimationFrame(laco); });
  for(const ev of ["seeking", "timeupdate"]) pl.addEventListener(ev, () => { pularCortesVideo(); atualizarTempoVideo(); });
  pl.addEventListener("loadedmetadata", atualizarTempoVideo);
  // o link venceu (10 minutos): pede outro uma vez
  pl.addEventListener("error", () => { const pv = abaVideo().previa;
    if(pv && !pv.renovado && Date.now() - pv.em > 60000){ pv.renovado = true; abrirPreviaAbaVideo(true).catch(() => {}); } });
}
/* os campos do editor (input e change, no próprio #vaba-editor; nada roda no carregamento do arquivo) */
function ligarEditorVideo(){
  const box = $("#vaba-editor"); if(!box || box.dataset.ligado) return;
  box.dataset.ligado = "1";
  const r = () => rascunhoMexidoVideo(abaVideo().v);
  box.addEventListener("input", ev => {
    const t = ev.target, a = abaVideo(); if(!a.v || !editavelVideo(a.v, a.peca)) return;
    if(t.matches(".vaba-leg")){
      const i = t.dataset.bloco, ws = [...box.querySelectorAll(`.vaba-leg[data-bloco="${i}"]`)].map(x => x.value.replace(/\s+/g, " ").trim());
      r().legenda[i] = ws.join(" ").replace(/\s+/g, " ").trim();
    }
    if(t.id === "vaba-gancho"){ r().gancho = t.value; const c = $("#vaba-gancho-conta"); if(c) c.textContent = Array.from(t.value).length; }
    if(t.id === "vaba-extra-texto") r().extra.texto = t.value;
    if(t.id.startsWith("vaba-capa-linha-")) r().capa.linhas[Number(t.id.slice(-1))] = t.value;      // v0.78.0
    if(t.id === "vaba-capa-categoria") r().capa.categoria = t.value;
    if(t.id === "vaba-capa-subtitulo") r().capa.subtitulo = t.value;
    // v0.165.0: os textos do molde
    const mo = abaVideo().rascunhos[a.v.id]?.molde, mt = /^vaba-molde-(texto|destaque|rotulo|apoio)-(\d)$/.exec(t.id), mi = /^vaba-molde-item-(\d)-(\d)$/.exec(t.id);
    if(mo && mt && mo.cenas[Number(mt[2])]) r().molde.cenas[Number(mt[2])][mt[1]] = t.value;
    if(mo && mi && mo.cenas[Number(mi[1])]) r().molde.cenas[Number(mi[1])].itens[Number(mi[2])] = t.value;
    if(mo && t.id === "vaba-molde-titulo") r().molde.abertura.titulo = t.value;
    if(mo && t.id === "vaba-molde-ab-apoio") r().molde.abertura.apoio = t.value;
    if(mo && t.id === "vaba-molde-fonte") r().molde.fonte = t.value;
    atualizarRodapeVideo();
  });
  box.addEventListener("change", ev => {
    const t = ev.target, a = abaVideo(); if(!a.v) return;
    if(t.id === "vaba-previa-ligada"){ a.previaLigada = t.checked; return; }
    if(!editavelVideo(a.v, a.peca)) return;
    const rr = r();
    if(t.matches(".vaba-manter")) rr.manter = [...box.querySelectorAll(".vaba-manter:checked")].map(x => x.value).filter(x => CHAVE_CORTE.test(x));
    else if(t.matches(".vaba-errou")) rr.errou = [...box.querySelectorAll(".vaba-errou:checked")].map(x => x.value).filter(x => ID_DIVERGENCIA.test(x));
    else if(t.name === "vaba-tamanho") rr.tamanho = t.value;
    else if(t.name === "vaba-posicao") rr.posicao = t.value;
    else if(t.name === "vaba-cor") rr.cor = t.value;
    else if(t.id === "vaba-compacta") rr.compacta = t.checked;
    else if(t.id === "vaba-sem-gancho"){ rr.sem_gancho = t.checked; const g = $("#vaba-gancho"); if(g) g.disabled = t.checked; const mg = $("#vaba-molde-gancho"); if(mg) mg.checked = !t.checked; }
    // v0.165.0: o molde do reel
    else if(t.id === "vaba-molde-ligado"){
      if(t.checked) rr.molde = rr.moldeGuardado || moldePadraoVideo(a.v, a.peca);
      else { rr.moldeGuardado = rr.molde; rr.molde = null; }
      return redesenharEditorVideo();
    }
    else if(t.name === "vaba-molde-modelo" && rr.molde){ rr.molde.modelo = MOLDE_MODELOS.includes(t.value) ? t.value : "tela-cheia"; return redesenharEditorVideo(); }
    else if(t.id === "vaba-molde-camera" && rr.molde) rr.molde.camera = t.checked;
    else if(t.id === "vaba-molde-gancho"){ rr.sem_gancho = !t.checked; return redesenharEditorVideo(); }
    else if(t.id === "vaba-molde-musica" && rr.molde){ const n = Number(t.value); rr.molde.musica = Number.isInteger(n) && n > 0 ? n : null; return redesenharEditorVideo(); }
    else if(t.name === "vaba-molde-final" && rr.molde){ rr.molde.final = t.value === "molde" ? "molde" : "cartela"; return redesenharEditorVideo(); }
    else if(t.id === "vaba-refazer"){ rr.refazer = t.checked; return redesenharEditorVideo(); }
    else if(t.name === "vaba-extra"){ rr.extra.modo = t.value; const x = $("#vaba-extra-texto"); if(x) x.disabled = t.value !== "proprio"; }
    else return;
    atualizarRodapeVideo();
  });
  box.addEventListener("toggle", ev => { if(ev.target.dataset?.secao) abaVideo().abertas[ev.target.dataset.secao] = ev.target.open; }, true);
  // a linha do tempo: o toque leva o player ao ponto tocado
  box.addEventListener("click", ev => {
    const barra = ev.target.closest?.("#vaba-linha"), pl = $("#vaba-player"), m = mapaVideo(abaVideo().v);
    if(!barra || !pl || !m) return;
    const c = barra.getBoundingClientRect(), total = falaDoVideoS(m) + numVideo(m.pad_q || 0) / ABA_VIDEO_FPS + cartelaSVideo() - 0.4;
    pl.currentTime = abVideo(abaVideo().v) + Math.max(0, Math.min(total, total * (ev.clientX - c.left) / Math.max(1, c.width)));
  });
}
/* Depois de desenhar (index.html, desenhar()): liga o editor e o player; enquanto o vídeo está na fila ou com o robô, sonda */
function depoisDeDesenharAbaVideo(atraso){
  const a = abaVideo();
  clearTimeout(a.relogio);
  if(!a.visibilidade){ a.visibilidade = true; document.addEventListener("visibilitychange", () => { if(!document.hidden && E.aba === "video") depoisDeDesenharAbaVideo(500); }); }
  ligarEditorVideo();
  ligarPlayerAbaVideo();
  atualizarTempoVideo();
  animarMoldeVideo();       // v0.165.0: a prévia animada do molde (se a seção está na tela)
  polirRedesenhar();        // v0.58.0: restaura a fila do polimento (vídeos sem roteiro) depois de cada render da aba
  const v = a.v;
  if(!a.id || !v || !$("#vaba-editor") || !["na_fila", "processando"].includes(v.situacao)) return;
  a.relogio = setTimeout(sondarAbaVideo, atraso ?? VIDEO_INTERVALO);
}
async function sondarAbaVideo(){
  const a = abaVideo(), v = a.v;
  if(!v || E.aba !== "video" || a.id !== v.id || !$("#vaba-editor") || document.hidden) return;
  let novo = null;
  try{ [novo] = await ler("radar_videos", {select:"id,situacao,atualizado_em", id:"eq." + v.id}); }
  catch(e){ depoisDeDesenharAbaVideo(); return; }
  if(abaVideo().id !== v.id || !$("#vaba-editor")) return;
  if(novo && (novo.situacao !== v.situacao || novo.atualizado_em !== v.atualizado_em)){
    if(["pronto", "regravar"].includes(novo.situacao)) recado(v.peca_id === null ? "Vídeo montado de novo: confira a prévia; o avulso pronto se baixa nesta aba (só o administrador)."
      : "Vídeo montado de novo: confira a prévia; a aprovação é na peça.");
    else if(novo.situacao === "erro") recado("O corretor parou com erro: veja o motivo.", "aviso");
    if(!["na_fila", "processando"].includes(novo.situacao) || novo.situacao !== v.situacao) return desenhar();
  }
  depoisDeDesenharAbaVideo();
}

/* ------------------------------------------------------------- as ações */
const videoDaAba = () => { const a = abaVideo(); if(!a.v || !$("#vaba-editor")) throw new ErroApi("Abra o vídeo de novo na aba Vídeo."); return a.v; };
const playerDaAba = () => { const pl = $("#vaba-player"); if(!pl) throw new ErroApi("Abra o vídeo (“Ver o vídeo”) para marcar pelo player."); return pl; };
const editavelDaAba = () => { const a = abaVideo(), v = videoDaAba(); if(!editavelVideo(v, a.peca)) throw new ErroApi("Este vídeo não pode ser editado agora."); return v; };
/* a seleção de palavras vira quadros da linha original: do meio do vão antes da 1ª ao meio do vão depois da última */
function corteDasPalavrasVideo(v, i0, i1){
  const m = mapaVideo(v), us = listaVideo(objVideo(v.relatorio).unidades), fala = falaDoVideoS(m), u0 = us[i0], u1 = us[i1], ant = us[i0 - 1], prox = us[i1 + 1];
  const de = ant ? (ant.b + u0.a) / 2 : Math.max(0, u0.a - 0.1), ate = prox ? (u1.b + prox.a) / 2 : Math.min(fala, u1.b + 0.1);
  const q0 = qDoVideo(m, de), q1 = qDoVideo(m, Math.max(de, ate - 1e-6));
  if(q0 === null || q1 === null) throw new ErroApi("A cartela fica sempre (identificação legal).");
  return [q0, q1 + 1];
}
function acrescentarCorteVideo(v, c){
  const r = rascunhoMexidoVideo(v), m = mapaVideo(v), novo = juntarCortesVideo([...r.cortar, c], m.linha_q);
  if(novo.length > ABA_VIDEO_LIMITES.cortes) throw new ErroApi("Até 30 cortes por vídeo.");
  if(c[1] - c[0] < ABA_VIDEO_LIMITES.corteMin) throw new ErroApi("O trecho é curto demais (menos de 0,1 s): marque um trecho maior.");
  r.cortar = novo; abaVideo().selecao = null;
  redesenharEditorVideo();
}
/* v0.33.0: corta um trecho apontado pelo relatório (uma divergência ou um falado fora do roteiro), pelas palavras quando dá */
function cortarTrechoRelatado(v, lista, i, recado){
  const d = listaVideo(objVideo(v.relatorio)[lista])[i], us = listaVideo(objVideo(v.relatorio).unidades);
  if(!d || numVideo(d.em_s) === null || numVideo(d.ate_s) === null) throw new ErroApi(recado);
  const dentro = us.map((u, k) => [u, k]).filter(([u]) => u.b > d.em_s + 0.01 && u.a < d.ate_s - 0.01).map(([, k]) => k);
  if(dentro.length) return acrescentarCorteVideo(v, corteDasPalavrasVideo(v, dentro[0], dentro[dentro.length - 1]));
  const m = mapaVideo(v), q0 = qDoVideo(m, Math.max(0, d.em_s - 0.05)), q1 = qDoVideo(m, d.ate_s + 0.05);
  if(q0 === null || q1 === null) throw new ErroApi("A cartela fica sempre (identificação legal).");
  acrescentarCorteVideo(v, [q0, q1 + 1]);
}
const ACOES_ABA_VIDEO = {
  /* da peça (radar-pauta.js): "Editar na aba Vídeo"; com texto não salvo na peça, pergunta antes */
  "video-aba"(el){
    const f = $("form[data-form=peca]");
    if(f && pecaMudou(f) && !confirm(avisoPecaSuja(f, "A peça tem alteração não salva.") + " Sair da peça sem salvar?")) return;
    E.etapa = null; E.assunto = null; E.informativo = null; E.aba = "video"; E.pauta.peca = null;
    const a = abaVideo(); a.id = String(el.dataset.id || ""); a.selecao = null; a.marca = null;
    window.scrollTo(0, 0); return desenhar();
  },
  "vaba-filtro"(el){ const a = abaVideo(); a.filtro = el.dataset.filtro === "60" ? "60" : "futuro"; return desenhar(); },
  "vaba-abrir"(el){ const a = abaVideo(); a.id = String(el.dataset.id || ""); a.nova = false; a.selecao = null; a.marca = null; window.scrollTo(0, 0); return desenhar(); },
  "vaba-voltar"(){ const a = abaVideo(); a.id = null; a.v = null; a.nova = false; a.selecao = null; a.marca = null; return desenhar(); },
  /* v0.36.0: a correção avulsa (o formulário abre e fecha sem gravar nada) */
  "vaba-avulso-novo"(){ const a = abaVideo(); a.nova = true; a.id = null; a.v = null; window.scrollTo(0, 0); return desenhar(); },
  "vaba-avulso-cancelar"(){ const a = abaVideo(); a.nova = false; return desenhar(); },
  "vpolir-todos"(){ return polirTodos(); },
  "vpolir-previa"(el){ previaPolir(Number(el.dataset.id)); },
  "vpolir-tirar"(el){ tirarPolir(Number(el.dataset.id)); },
  "vaba-peca"(el){ E.aba = "pauta"; E.pauta.peca = Number(el.dataset.id); E.pauta.vista = "semana"; E.pauta.nova = null; abaVideo().id = null; window.scrollTo(0, 0); return desenhar(); },
  // v0.98.0 (Fase 4 do fluxo do reel): "Aprovar e publicar →" leva à peça na Pauta (onde se aprova e publica); mesmo destino que "Abrir a peça na Pauta"
  "vaba-publicar"(el){ E.aba = "pauta"; E.pauta.peca = Number(el.dataset.id); E.pauta.vista = "semana"; E.pauta.nova = null; abaVideo().id = null; window.scrollTo(0, 0); return desenhar(); },
  "vaba-palavra"(el){
    const a = abaVideo(), i = Number(el.dataset.i), pl = $("#vaba-player");
    if(pl && Number.isFinite(Number(el.dataset.a))) pl.currentTime = Number(el.dataset.a) + abVideo(a.v);
    if(!editavelVideo(a.v, a.peca)) return;
    a.selecao = a.selecao && a.selecao[0] === a.selecao[1] && a.selecao[0] !== i ? [Math.min(a.selecao[0], i), Math.max(a.selecao[0], i)] : [i, i];
    redesenharEditorVideo();
  },
  "vaba-limpar-selecao"(){ abaVideo().selecao = null; redesenharEditorVideo(); },
  "vaba-cortar"(){ const v = editavelDaAba(), s = abaVideo().selecao; if(!s) throw new ErroApi("Selecione uma palavra (ou duas, para um trecho).");
    acrescentarCorteVideo(v, corteDasPalavrasVideo(v, s[0], s[1])); },
  "vaba-comecar-palavra"(){ const v = editavelDaAba(), s = abaVideo().selecao, u = listaVideo(objVideo(v.relatorio).unidades)[s?.[0]];
    if(!u) throw new ErroApi("Selecione uma palavra.");
    rascunhoMexidoVideo(v).inicio_q = qDoVideo(mapaVideo(v), Math.max(0, u.a - 0.12)); abaVideo().selecao = null; redesenharEditorVideo(); },
  "vaba-terminar-palavra"(){ const v = editavelDaAba(), s = abaVideo().selecao, us = listaVideo(objVideo(v.relatorio).unidades), u = us[s?.[1]], prox = us[(s?.[1] ?? -2) + 1];
    if(!u) throw new ErroApi("Selecione uma palavra.");
    const m = mapaVideo(v), t = Math.min(u.b + 0.45, prox ? prox.a - 0.05 : u.b + 0.45, falaDoVideoS(m) - 1e-6), q = qDoVideo(m, Math.max(u.b, t));
    rascunhoMexidoVideo(v).fim_q = q === null ? null : q + 1; abaVideo().selecao = null; redesenharEditorVideo(); },
  "vaba-marcar-de"(){ const v = editavelDaAba(), q = qDoVideo(mapaVideo(v), falaNoPlayer(v, playerDaAba()));
    if(q === null) throw new ErroApi("A cartela fica sempre (identificação legal)."); abaVideo().marca = q; redesenharEditorVideo(); },
  "vaba-marcar-ate"(){ const v = editavelDaAba(), a = abaVideo(), q = qDoVideo(mapaVideo(v), falaNoPlayer(v, playerDaAba()));
    if(a.marca === null || a.marca === undefined) throw new ErroApi("Marque antes o começo do corte.");
    if(q === null) throw new ErroApi("A cartela fica sempre (identificação legal).");
    const c = [Math.min(a.marca, q), Math.max(a.marca, q) + 1]; a.marca = null; acrescentarCorteVideo(v, c); },
  "vaba-comecar-aqui"(){ const v = editavelDaAba(), q = qDoVideo(mapaVideo(v), falaNoPlayer(v, playerDaAba()));
    if(q === null) throw new ErroApi("A cartela fica sempre (identificação legal)."); rascunhoMexidoVideo(v).inicio_q = q; redesenharEditorVideo(); },
  "vaba-terminar-aqui"(){ const v = editavelDaAba(), q = qDoVideo(mapaVideo(v), falaNoPlayer(v, playerDaAba()));
    if(q === null) throw new ErroApi("A cartela fica sempre (identificação legal)."); rascunhoMexidoVideo(v).fim_q = q; redesenharEditorVideo(); },
  "vaba-desfazer"(el){ const v = editavelDaAba(), r = rascunhoMexidoVideo(v), antes = objVideo(v.ajustes);
    if(el.dataset.marca === "inicio_q" || el.dataset.marca === "fim_q") r[el.dataset.marca] = inteiroVideo(antes[el.dataset.marca]);
    else r.cortar = r.cortar.filter(c => !(c[0] === Number(el.dataset.de) && c[1] === Number(el.dataset.ate)));
    redesenharEditorVideo(); },
  "vaba-desfazer-salvo"(el){ const v = editavelDaAba(), r = rascunhoMexidoVideo(v);
    r.cortar = r.cortar.filter(c => !(c[0] === Number(el.dataset.de) && c[1] === Number(el.dataset.ate))); redesenharEditorVideo(); },
  "vaba-refazer-salvo"(el){ const v = editavelDaAba(), r = rascunhoMexidoVideo(v);
    r.cortar = juntarCortesVideo([...r.cortar, [Number(el.dataset.de), Number(el.dataset.ate)]], mapaVideo(v).linha_q); redesenharEditorVideo(); },
  "vaba-desfazer-bloco"(el){ const v = editavelDaAba(); delete rascunhoMexidoVideo(v).legenda[el.dataset.bloco]; redesenharEditorVideo(); },
  // v0.138.0: o administrador exclui a legenda de um bloco (a IA entendeu errado): o trecho fica sem legenda; o resto não muda
  "vaba-excluir-bloco"(el){
    if(!ehAdmin()){ recado("Só o administrador exclui um bloco da legenda.", true); return; }
    if(!confirm("Excluir a legenda deste bloco? A legenda daquele trecho some do vídeo (o áudio e o resto da legenda não mudam). Dá para desfazer antes de montar.")) return;
    rascunhoMexidoVideo(editavelDaAba()).legenda[el.dataset.bloco] = ""; redesenharEditorVideo();
  },
  // v0.139.0: o administrador TIRA uma palavra que a IA transcreveu errado (erro da análise, não do nosso texto): some só
  // aquela palavra da legenda; as outras ficam com o tempo do karaokê. Para tirar a última, usa-se Excluir (o bloco inteiro).
  "vaba-tirar-palavra"(el){
    if(!ehAdmin()){ recado("Só o administrador tira uma palavra da legenda.", true); return; }
    const v = editavelDaAba(), r = rascunhoMexidoVideo(v), i = el.dataset.bloco, k = Number(el.dataset.k);
    const b = listaVideo(objVideo(objVideo(v.relatorio).legenda).lista)[Number(i)];
    const ws = String(r.legenda[i] ?? b?.texto ?? "").split(" ").filter(Boolean);
    if(!(k >= 0 && k < ws.length)) return;
    if(ws.length <= 1){ recado("Para tirar a última palavra, use Excluir (o bloco inteiro).", true); return; }
    ws.splice(k, 1);
    r.legenda[i] = ws.join(" ");
    redesenharEditorVideo();
  },
  "vaba-ouvir"(el){ const pl = playerDaAba(); pl.currentTime = Math.max(0, Number(el.dataset.em) + abVideo(abaVideo().v) - 2); pl.scrollIntoView({block:"nearest"}); pl.play?.().catch(() => {}); },
  "vaba-passo"(el){ const pl = playerDaAba(), passo = Number(el.dataset.passo);
    if(!passo){ if(pl.paused) pl.play?.().catch(() => {}); else pl.pause(); return; }
    pl.pause(); pl.currentTime = Math.max(0, Math.min(Number.isFinite(pl.duration) ? pl.duration : 1e9, pl.currentTime + passo)); },
  "vaba-capa-aqui"(){ const v = editavelDaAba(), q = qDoVideo(mapaVideo(v), falaNoPlayer(v, playerDaAba()));
    if(q === null) throw new ErroApi("A capa é um quadro da fala: a cartela não vira capa."); rascunhoMexidoVideo(v).capa_q = q; redesenharEditorVideo(); },
  "vaba-capa-tirar"(){ const v = editavelDaAba(); rascunhoMexidoVideo(v).capa_q = null; redesenharEditorVideo(); },
  /* v0.165.0: o molde do reel — mais um trecho, tirar um, recomeçar com os textos da peça e ouvir a música escolhida */
  "vaba-molde-mais"(){ const v = editavelDaAba(), r = rascunhoMexidoVideo(v); if(!r.molde || r.molde.cenas.length >= MOLDE_LIMITES.cenas) return;
    const u = r.molde.cenas[r.molde.cenas.length - 1] || {};
    r.molde.cenas.push({texto:"", destaque:"", rotulo:textoDe(u.rotulo), apoio:"", itens:["", "", ""]}); redesenharEditorVideo();
    $(`#vaba-molde-texto-${r.molde.cenas.length - 1}`)?.focus(); },
  "vaba-molde-tirar"(el){ const v = editavelDaAba(), r = rascunhoMexidoVideo(v), i = Number(el.dataset.cena);
    if(!r.molde || r.molde.cenas.length <= 1 || !Number.isInteger(i) || !r.molde.cenas[i]) return; r.molde.cenas.splice(i, 1); redesenharEditorVideo(); },
  "vaba-molde-padrao"(){ const a = abaVideo(), v = editavelDaAba(), r = rascunhoMexidoVideo(v); if(!r.molde) return;
    if(!confirm("Trocar os textos do molde pelos que vêm da peça (o título da capa, o roteiro e os cartões)? O modelo, a câmera, a música e o final ficam.")) return;
    const novo = moldePadraoVideo(v, a.peca); r.molde = {...novo, modelo:r.molde.modelo, camera:r.molde.camera, musica:r.molde.musica, final:r.molde.final, fonte:r.molde.fonte};
    redesenharEditorVideo(); },
  async "vaba-molde-ouvir"(){ const v = videoDaAba(), r = rascunhoVideo(v), id = r.molde?.musica, caixa = $("#vaba-molde-som");
    if(!id || !caixa) throw new ErroApi("Escolha uma música da lista para ouvir.");
    const x = await funcaoVideo("musica_ouvir", {musica:id});
    if(typeof linkMusicaOk === "function" ? !linkMusicaOk(x?.url) : !linkVideoOk(x?.url)) throw new ErroApi("O corretor devolveu um link fora do esperado.");
    caixa.innerHTML = `<audio controls autoplay preload="auto" src="${h(x.url)}" aria-label="Ouvir a música escolhida"></audio>`; },
  /* v0.80.0 (v0.81.0: um clique só, pedido do dono): no vídeo JÁ GRAVADO (antes da v0.78 a capa não nascia no envio),
     o botão gera o título com a mesma IA do envio e JÁ MANDA MONTAR — o robô desenha a capa-arte no molde e refaz a
     legenda no estilo atual (karaokê). Depois é só aprovar. capaValida limpa e, com termo vetado ou IA fora do ar,
     entra a reserva do assunto: nunca trava. */
  async "vaba-capa-ia"(){
    const v = editavelDaAba();
    if(!v.peca_id) throw new ErroApi("A capa-arte é do reel da Pauta: o vídeo avulso não leva o molde.");
    recado("⏳ Gerando o título da capa com a IA… aguarde alguns segundos.", "aviso");
    // v0.87.0: a FALA GRAVADA (v.fala_roteiro) já vem no próprio vídeo e nunca está vazia num reel — é a fonte mais
    // confiável para o título; o assunto/roteiro/tipo da peça entram quando a aba os tem (abaVideo().peca)
    const pec = abaVideo().peca || {};
    const roteiro = (pec.roteiro && pec.roteiro.trim()) ? pec.roteiro : (v.fala_roteiro || "");
    const c = await capaParaEnvio(roteiro, pec.assunto || "", pec.tipo);
    const r = rascunhoMexidoVideo(v);
    r.capa = {linhas:[0, 1, 2].map(i => textoDe(c.linhas[i])), categoria:c.categoria || "", subtitulo:c.subtitulo || ""};
    redesenharEditorVideo();
    // v0.83.0: sempre remonta (forcar), mesmo se o título repetir — assim a capa e a legenda nova (rodapé) são aplicadas
    const robo = await montarDeNovoVideo(`O título da capa ficou:\n\n“${ajustesDoEditor(v, r).capa.linhas.join(" / ")}”\n\nMontar o vídeo agora com a capa-arte e a legenda atual?`, true);
    if(robo !== null) recado(`✅ Enviado ao corretor! O robô está montando o vídeo com a capa (leva alguns minutos). Esta tela avisa quando ficar pronto — aí é só aprovar. ${robo}`);
    else recado("Título preenchido (nada foi montado). Revise e clique de novo, ou use “Montar de novo com estas mudanças”.", "aviso");
  },
  /* v0.83.0: ver a capa desenhada (abre a prévia, que a carrega, e rola até a imagem) */
  async "vaba-capa-ver"(){
    const v = videoDaAba(), a = abaVideo();
    if(!["pronto", "regravar"].includes(v.situacao)) throw new ErroApi("A capa aparece quando o vídeo fica pronto. Se acabou de mandar montar, aguarde o corretor terminar.");
    if(!a.previa || a.previa.id !== v.id || !a.previa.capa) await abrirPreviaAbaVideo(false);
    const fig = $(".vaba-capa-previa");
    if(fig) fig.scrollIntoView({block:"center"});
    else recado("Este vídeo não tem capa-arte ainda: use “Gerar a capa com a IA e montar de novo”.", "aviso");
  },
  "vaba-cortar-divergencia"(el){
    cortarTrechoRelatado(editavelDaAba(), "divergencias", Number(el.dataset.i), "O trecho desta divergência não está no relatório.");
  },
  /* v0.33.0 (pedido do dono): o falado fora do roteiro se corta com um clique */
  "vaba-cortar-fora"(el){
    cortarTrechoRelatado(editavelDaAba(), "fora_do_roteiro", Number(el.dataset.i), "O trecho não está no relatório: monte de novo para liberar.");
  },
  "vaba-descartar"(){ const a = abaVideo(), v = videoDaAba();
    if(!confirm("Descartar as mudanças que ainda não foram montadas?")) return;
    a.rascunhos[v.id] = rascunhoNovoVideo(v); a.selecao = null; a.marca = null; redesenharEditorVideo(); recado("Mudanças descartadas."); },
  async "vaba-previa"(){ await abrirPreviaAbaVideo(false); },
  /* Montar de novo com estas mudanças (só o administrador): a tela confere o que sabe; o banco confere tudo de novo */
  async "vaba-montar"(){
    const robo = await montarDeNovoVideo("Montar o vídeo de novo com estas mudanças?");
    if(robo !== null) recado(`Mudanças gravadas: o corretor monta o vídeo de novo. ${robo}`);
  },
  /* o vídeo do robô de antes (sem o mapa): monta de novo com os mesmos ajustes, para liberar os cortes e a capa (não transcreve) */
  async "vaba-liberar"(){
    const v = editavelDaAba();
    if(!confirm("Montar o vídeo de novo, sem mudança, para liberar os cortes e a capa? Não transcreve de novo e leva alguns minutos.")) return;
    await rpc("radar_video_editar", {p_id:v.id, p_sha256:v.sha256, p_ajustes:objVideo(v.ajustes), p_cartela:null, p_gancho:null});
    const robo = await acionarCorretor(); abaVideo().previa = null; await desenhar(); recado(`O corretor monta o vídeo de novo. ${robo}`);
  },
  async "vaba-de-novo"(){
    const v = videoDaAba(), refazer = v.erro_codigo === "cartela_nao_cabe";
    if(refazer && faltaIdentificacao().length) throw new ErroApi(`A cartela leva a identificação legal: falta ${faltaIdentificacao().join(" e ")} em Configurações → Assinatura.`);
    await rpc("radar_video_de_novo", {p_id:v.id, p_cartela:refazer ? linhasCartela(v.fala_pessoa) : null});
    const robo = await acionarCorretor(); await desenhar(); recado(`Pedido de novo ao corretor. ${robo}`);
  },
  /* v0.40.0: "Aceitar (quis dizer o mesmo)" na aba Vídeo — o mesmo radar_video_aceitar da peça: na hora, sem montar de novo */
  async "vaba-aceitar"(el){
    if(!ehAdmin()) throw new ErroApi("Só o administrador aceita uma divergência do vídeo.");
    const v = videoDaAba(), marca = String(el.dataset.marca || "");
    if(!ID_DIVERGENCIA.test(marca)) throw new ErroApi("A divergência não confere com o relatório: recarregue a aba Vídeo.");
    if(!confirm("Aceitar esta divergência: a pessoa quis dizer o MESMO com outras palavras? Ela deixa de pedir regravação na hora (sem montar de novo); a legenda fica com o que foi dito.")) return;
    const r = await rpc("radar_video_aceitar", {p_id:v.id, p_aceitas:[marca]});
    await desenhar();
    recado(r?.situacao === "pronto" ? "Divergência aceita: o vídeo corrigido está pronto." : "Divergência aceita; ainda há o que decidir.");
  },
  /* edicao_curta: os cortes do editor deixaram menos de 2 s de fala — tira os cortes, o começo e o fim e monta de novo */
  async "vaba-desfazer-edicao"(){
    if(!ehAdmin()) throw new ErroApi("Só o administrador edita o vídeo do reel.");
    const v = videoDaAba(), aj = {...objVideo(v.ajustes)};
    for(const k of ["cortar", "inicio_q", "fim_q", "capa_q"]) delete aj[k];
    if(!confirm("Tirar os cortes, o começo e o fim marcados na aba Vídeo e montar de novo? Não transcreve de novo.")) return;
    await rpc("radar_video_editar", {p_id:v.id, p_sha256:v.sha256, p_ajustes:aj, p_cartela:null, p_gancho:null});
    delete abaVideo().rascunhos[v.id];
    const robo = await acionarCorretor(); await desenhar(); recado(`O corretor monta o vídeo de novo, sem os cortes do editor. ${robo}`);
  },
  /* v0.36.0: o envio do vídeo avulso — a tela confere o que sabe; o banco confere tudo ANTES de qualquer arquivo sair
     (radar_video_criar_avulso) e só então os clipes sobem, um de cada vez (o mesmo TUS do reel) */
  async "vaba-avulso-enviar"(){
    const a = abaVideo();
    const titulo = juntarFala($("#vaba-avulso-titulo")?.value || "");
    const fala = cortarFala(juntarFala($("#vaba-avulso-fala")?.value || ""));
    const quem = Number($("#vaba-avulso-quem")?.value || 0);
    const marcadas = [...document.querySelectorAll(".vaba-avulso-pessoa:checked")].map(c => Number(c.value));
    const lista = clipesDe(0);
    a.avulso = {titulo, fala, quem:quem || "", marcadas};
    if(titulo.length < 3) throw new ErroApi("Dê um título ao vídeo avulso (de 3 a 120 caracteres).");
    conferirEnvio(null, lista);
    if(fala.length < 20 || fala.split(" ").length < 10) throw new ErroApi("Cole a fala para conferência (ao menos 10 palavras): é com ela que o corretor compara a gravação.");
    if(!marcadas.length) throw new ErroApi("Marque quem aparece no vídeo.");
    if(!quem || !marcadas.includes(quem)) throw new ErroApi("Escolha quem fala (e marque essa pessoa em Quem aparece).");
    const decl = [...document.querySelectorAll("#video-envio .video-declaracao")], faltaD = decl.filter(c => !c.checked);
    if(decl.length !== 4 || faltaD.length) throw new ErroApi("Marque as quatro declarações: " + faltaD.map(c => `“${c.dataset.texto}”`).join(", ") + ".");
    const achados = [["na fala para conferência", [...new Set([...termosPublicidade(fala).trava, ...termosPeca(fala)])]]].filter(([, l]) => l.length);
    if(achados.length) throw new ErroApi(msgTermosPeca(achados, "gravar"));
    if(faltaIdentificacao().length) throw new ErroApi(`A cartela leva a identificação legal: falta ${faltaIdentificacao().join(" e ")} em Configurações → Assinatura (o administrador preenche).`);
    const r = await funcaoVideo("envio_iniciar_avulso", {titulo, partes:lista.map((c, i) => ({n:i + 1, tipo:c.tipo, bytes:c.bytes})), fala_pessoa:quem,
      pessoas:marcadas, fala_roteiro:fala, cartela:linhasCartela(quem), declaracoes:decl.map(c => c.value), duracao:duracaoClipes(lista)}, 90000);
    if(!UUID_VIDEO.test(String(r?.id)) || !Array.isArray(r?.envios) || r.envios.length !== lista.length) throw new ErroApi("A função devolveu o envio fora do formato. Nada foi enviado.");
    try{ await subirClipes(0, r.id, r.envios, lista, String(r.bucket || "radar-videos")); }
    catch(e){ a.nova = false; a.id = String(r.id); await desenhar().catch(() => {}); throw e; }   // o editor do avulso tem o "Continuar o envio"
    const fim = await concluirEnvio(0, r.id);
    delete estadoVideo().arquivos[0]; a.nova = false; a.avulso = null; a.id = String(r.id);
    apagarTomadasDe(0);                                             // v0.74.0
    await desenhar();
    recado(`Gravação enviada: na fila do corretor. ${textoDe(fim?.robo?.mensagem)} Guarde os clipes no celular até o relatório dizer “Vídeo corrigido pronto” (se precisar regravar um bloco, os outros vão de novo) e então apague do celular e da nuvem pessoal, no mesmo dia.`);
  },
  /* Continuar o envio do avulso que não terminou: tokens novos só para os clipes que faltam (como na peça) */
  async "vaba-avulso-continuar"(){
    const v = videoDaAba();
    if(v.peca_id !== null || v.situacao !== "aguardando_envio") throw new ErroApi("Este envio não está mais esperando os arquivos.");
    const lista = clipesDe(0), partes = listaVideo(v.partes);
    if(lista.length !== partes.length || lista.some((c, i) => c.bytes !== partes[i].bytes || c.tipo !== partes[i].tipo))
      throw new ErroApi(`Escolha os MESMOS ${partes.length} arquivos do envio, na mesma ordem (o tamanho de cada um confere), ou descarte este envio e envie de novo.`);
    const r = await funcaoVideo("envio_renovar", {id:v.id});
    try{ await subirClipes(0, v.id, Array.isArray(r?.envios) ? r.envios : [], lista, String(r?.bucket || "radar-videos")); }
    catch(e){ await desenhar().catch(() => {}); throw e; }
    const fim = await concluirEnvio(0, v.id);
    delete estadoVideo().arquivos[0];
    apagarTomadasDe(0);                                             // v0.74.0
    await desenhar();
    recado(`Gravação enviada: na fila do corretor. ${textoDe(fim?.robo?.mensagem)}`);
  },
  /* Baixar o vídeo avulso pronto (só o administrador; o banco confere e registra: radar_video_baixar_avulso, pela função) */
  async "vaba-avulso-baixar"(){
    if(!ehAdmin()) throw new ErroApi("Só o administrador baixa o vídeo avulso corrigido.");
    const v = videoDaAba();
    const r = await funcaoVideo("baixar_avulso", {id:v.id});
    if(!linkVideoOk(r?.url) || (r.capa_url !== null && r.capa_url !== undefined && !linkVideoOk(r.capa_url))) throw new ErroApi("A função devolveu o link fora do formato.");
    const nome = `avulso-${hojeBrasilia()}.mp4`, capa = linkVideoOk(r.capa_url), box = $("#vaba-avulso-baixar");
    if(box) box.innerHTML = `<p><a class="btn peq" id="vaba-avulso-link" href="${h(r.url)}" download="${h(nome)}" rel="noopener noreferrer">Baixar ${h(nome)}</a>
      ${capa ? `<a class="btn peq sec" id="vaba-avulso-capa" href="${h(r.capa_url)}" download="${h(`avulso-${hojeBrasilia()}-capa.jpg`)}" rel="noopener noreferrer">Baixar a capa</a>` : ""}
      <span class="sub">O link vale 5 minutos (vencido, clique em “Baixar o vídeo corrigido” de novo). Poste onde quiser e depois apague do celular e da nuvem pessoal.</span></p>`;
    recado("Vídeo avulso liberado: baixe, poste à mão e depois apague do aparelho.");
  },
  async "vaba-avulso-apaguei"(){
    const v = videoDaAba();
    await rpc("radar_video_apaguei", {p_id:v.id});
    await desenhar(); recado("Registrado: os clipes foram apagados do celular e da nuvem pessoal.");
  },
  async "vaba-avulso-descartar"(){
    const v = videoDaAba(), envio = v.situacao === "aguardando_envio";
    if(!confirm(envio ? "Descartar o envio deste avulso? O que já subiu sai do armazenamento na limpeza seguinte."
      : "Descartar este vídeo avulso? Os arquivos saem do armazenamento na limpeza seguinte; para corrigir de novo, envie outro avulso.")) return;
    await rpc("radar_video_descartar", {p_id:v.id});
    delete estadoVideo().arquivos[0];
    for(const pt of listaVideo(v.partes)) apagarLocalVideo(`radar_tus_bruto/${v.id}/${pt.n}`);
    const a = abaVideo(); a.id = null; a.v = null;
    await desenhar(); recado(envio ? "Envio descartado." : "Gravação descartada.");
  }
};
// as que não gravam nada (só a tela): navegam sem a trava de "uma ação por vez"
const ACOES_VENDA = {
  /* v0.60.0: o vídeo de venda — a IA escreve o roteiro; a pessoa revisa, guarda na biblioteca e grava pelo avulso */
  async "venda-gerar"(){
    const v = estadoVenda();
    v.servico = $("#venda-servico")?.value || v.servico; v.outro = $("#venda-outro")?.value ?? v.outro;
    v.destaque = $("#venda-destaque")?.value ?? v.destaque;
    const servico = servicoVenda(v);
    if(servico.length < 3) throw new ErroApi("Diga o serviço do vídeo (de 3 a 80 caracteres).");
    const r = await ia("roteiro_venda", {servico, destaque:v.destaque.trim()});
    v.titulo = String(r.titulo || "").slice(0, 120); v.roteiro = String(r.roteiro || ""); v.avisos = Array.isArray(r.avisos) ? r.avisos : [];
    await desenhar();
    $("#venda-roteiro")?.scrollIntoView({block:"center"});
    recado("Roteiro escrito: revise o texto (e o fecho com o contato) antes de guardar ou gravar.");
  },
  async "venda-guardar"(){
    const v = estadoVenda();
    v.titulo = $("#venda-titulo")?.value ?? v.titulo; v.roteiro = $("#venda-roteiro")?.value ?? v.roteiro;
    const id = await rpc("radar_venda_gravar", {p_servico:servicoVenda(v), p_titulo:v.titulo.trim(), p_roteiro:v.roteiro.trim()});
    await desenhar();
    recado(`Roteiro nº ${id} guardado na biblioteca.`);
  },
  /* abre o formulário do vídeo avulso com o título e a fala (roteiro + fecho) preenchidos: teleprompter, envio e travas de sempre */
  "venda-gravar-video"(){
    const v = estadoVenda(), a = abaVideo();
    v.titulo = $("#venda-titulo")?.value ?? v.titulo; v.roteiro = $("#venda-roteiro")?.value ?? v.roteiro; v.fecho = $("#venda-fecho")?.value ?? v.fecho;
    const fala = (v.roteiro.trim() + (v.fecho.trim() ? "\n" + v.fecho.trim() : "")).trim();
    if(fala.split(/\s+/).length < 10) throw new ErroApi("Escreva (ou gere) o roteiro antes: é ele que você lê no teleprompter.");
    a.avulso = {titulo:v.titulo.trim().slice(0, 120) || "Vídeo de venda", fala, quem:"", marcadas:[]};
    a.nova = true; a.id = null;
    return desenhar();
  },
  async "venda-usar"(el){
    const [r] = await ler("radar_venda_roteiros", {select:"id,servico,titulo,roteiro", id:"eq." + Number(el.dataset.id)});
    if(!r) throw new ErroApi("Roteiro não encontrado (atualize a página).");
    const v = estadoVenda();
    v.servico = VENDA_SERVICOS.includes(r.servico) ? r.servico : "Outro serviço";
    if(v.servico === "Outro serviço") v.outro = r.servico;
    v.titulo = r.titulo; v.roteiro = r.roteiro; v.avisos = [];
    await desenhar();
    $("#venda-roteiro")?.scrollIntoView({block:"center"});
  },
  async "venda-apagar"(el){
    if(!confirm("Apagar este roteiro da biblioteca? Os vídeos já gravados não mudam.")) return;
    await rpc("radar_venda_apagar", {p_id:Number(el.dataset.id)});
    await desenhar(); recado("Roteiro apagado da biblioteca.");
  },
};

const NAVEGACAO_ABA_VIDEO = ["video-aba", "vaba-filtro", "vaba-abrir", "vaba-voltar", "vaba-avulso-novo", "vaba-avulso-cancelar", "vaba-peca", "vaba-palavra", "vaba-limpar-selecao", "vaba-cortar",
  "vaba-comecar-palavra", "vaba-terminar-palavra", "vaba-marcar-de", "vaba-marcar-ate", "vaba-comecar-aqui", "vaba-terminar-aqui", "vaba-desfazer",
  "vaba-desfazer-salvo", "vaba-refazer-salvo", "vaba-desfazer-bloco", "vaba-ouvir", "vaba-passo", "vaba-capa-aqui", "vaba-capa-tirar", "vaba-capa-ver",
  "vaba-cortar-divergencia", "vaba-cortar-fora", "vaba-descartar", "vaba-molde-mais", "vaba-molde-tirar", "vaba-molde-padrao"];

/* v0.81.0: o caminho único do "Montar de novo" (o botão do rodapé e o da capa com IA): as conferências da tela, a
   pergunta de confirmação e o pedido ao banco (radar_video_editar). Devolve o recado do acionamento do robô, ou
   null quando a pessoa cancelou na pergunta. */
async function montarDeNovoVideo(pergunta, forcar){
  if(!ehAdmin()) throw new ErroApi("Só o administrador edita o vídeo do reel.");
  const v = editavelDaAba(), r = rascunhoMexidoVideo(v), m = mapaVideo(v);
  // v0.83.0: forcar = remonta mesmo sem mudança nos ajustes (o botão da capa: aplica a capa-arte e a legenda nova mesmo
  // quando o título repete). Sem forcar (o botão "Montar de novo"), ainda exige alguma mudança.
  if(!forcar && !mudouAbaVideo(v, r)) throw new ErroApi("Nada mudou.");
  const aj = ajustesDoEditor(v, r), dur = m ? duracaoEstimadaVideo(m, aj) : null;
  if(m && falaEstimadaQVideo(m, aj) < ABA_VIDEO_LIMITES.fala * ABA_VIDEO_FPS) throw new ErroApi("Os cortes deixam menos de 2 s de fala: desfaça um corte.");
  if(dur !== null && (dur < ABA_VIDEO_LIMITES.min || dur > ABA_VIDEO_LIMITES.max))
    throw new ErroApi(`O vídeo ficaria com cerca de ${segVideo(dur)} s: ${dur < ABA_VIDEO_LIMITES.min ? "o mínimo é 5 s" : "o máximo é 15 minutos (o Instagram não aceita reel mais longo)"}.`);
  const recusas = recusasLegendaVideo(v, r), blocos = listaVideo(objVideo(objVideo(v.relatorio).legenda).lista);
  for(const [i, motivo] of Object.entries(recusas)) throw new ErroApi(`Legenda (aos ${segVideo(numVideo(blocos[Number(i)]?.em_s) ?? 0)} s): ${MOTIVOS_LEGENDA[motivo] || motivo}.`);
  const termos = termosDoEditor(r);
  if(termos.length) throw new ErroApi(msgTermosPeca(termos, "montar"));
  const faltaMolde = moldeFaltaVideo(r);                      // v0.165.0: o molde (o banco confere tudo de novo)
  if(faltaMolde) throw new ErroApi(faltaMolde);
  if(m && aj.capa_q !== undefined && !quadroFicaVideo(m, aj, aj.capa_q)) throw new ErroApi("A capa caiu num trecho cortado: escolha outro quadro.");
  if(r.refazer && faltaIdentificacao().length) throw new ErroApi(`A cartela leva a identificação legal: falta ${faltaIdentificacao().join(" e ")} em Configurações → Assinatura.`);
  const gancho = ganchoDoEditor(v, r);
  if(!confirm(pergunta + " Não transcreve de novo (não gasta minutos do mês) e leva alguns minutos." + (v.peca_id === null ? "" : " Enquanto o robô monta, o reel não pode ser aprovado.")
    + (gancho !== null && gancho !== "" && v.peca_id !== null ? " O texto do gancho também muda na peça." : "")
    + (creditoMoldeVideo(r) ? ` A música escolhida pede crédito na legenda do post (“${creditoMoldeVideo(r)}”): na peça, o botão “Acrescentar o crédito da música às legendas” põe o texto, e a peça só fica pronta com ele.` : "")
    + (dur !== null && dur > limiteDuracaoVideo() ? ` O vídeo fica com cerca de ${segVideo(dur)} s, acima da meta de ${segVideo(limiteDuracaoVideo())} s${dur > 90 ? " (acima de 90 s, o reel sai só no Instagram)" : ""}.` : ""))) return null;
  await rpc("radar_video_editar", {p_id:v.id, p_sha256:v.sha256, p_ajustes:aj, p_cartela:cartelaDoEditor(v, r), p_gancho:gancho});
  const robo = await acionarCorretor();
  delete abaVideo().rascunhos[v.id];
  abaVideo().previa = null;
  await desenhar();
  return robo;
}

/* ------------------------------------------------- ações (o index.html junta) */
const pecaDoVideo = () => { const f = $("form[data-form=peca]"), p = estadoVideo().pecaDados;
  if(!f || !p || Number(f.dataset.id) !== p.id) throw new ErroApi("Abra a peça de novo."); return {f, p}; };
const videoDaTela = el => { const ev = estadoVideo(), v = [ev.atual, ev.envio].find(x => x && x.id === el.dataset.id);
  if(!v) throw new ErroApi("A gravação mudou: recarregue a peça."); return v; };
const VIDEO = {
  // não gravam nada: só a tela (o que grava é feito uma ação por vez)
  navegacao:["video-nova", "video-nova-cancelar", "video-clipe-mover", "video-clipe-tirar", "video-ouvir",
    "video-teleprompter", "tele-fechar", "tele-rolar", "tele-letra", "tele-veloc", "tele-espelho", "tele-gravar",   // v0.44.0
    "video-clipe-ver", "video-clipe-ver-fechar",   // v0.74.0: assistir um clipe da lista
    "tele-inicio", "tele-cancelar",   // v0.51.0: voltar o texto ao início e cancelar a gravação (nada sobe)
    "tele-assistir",   // v0.52.0: rever a tomada gravada no próprio teleprompter
    ...NAVEGACAO_ABA_VIDEO],
  acoes:{
    /* v0.103.0: a barra dos 4 passos leva até a parte de cada passo (só rola a tela; não pula etapa) */
    "reel-ir-passo"(el){
      const alvos = {1:["#video-envio", "#video-reel"], 2:["#video-trabalhando", "#video-reel"],
        3:["#video-previa", "#video-reel"], 4:["#peca-aprovada-quadro", "#peca-aprovar", "#video-reel"]}[el.dataset.passo] || [];
      for(const sel of alvos){ const t = $(sel); if(t){ if(t.tagName === "DETAILS") t.open = true; t.scrollIntoView({behavior:"smooth", block:"start"}); break; } }
    },
    /* v0.44.0: o teleprompter (ler o roteiro em letras grandes e, se o navegador souber, gravar ali mesmo) */
    async "video-teleprompter"(el){ await abrirTeleprompter(Number(el.dataset.id)); },
    async "tele-fechar"(){ await fecharTeleprompter(); },
    "tele-rolar"(){ if(!TELE) return; TELE.rolando = !TELE.rolando; TELE.antes = null;
      // v0.71.0: ligando, o texto espera 2 s parado antes de andar (o botão mostra a contagem)
      TELE.esperaAte = TELE.rolando ? performance.now() + 2000 : 0;
      const b = $("#tele-rolar"); if(b) b.textContent = TELE.rolando ? "Rolando em 2 s…" : "Rolar o texto";
      if(TELE.rolando) TELE.relogio = requestAnimationFrame(rolarTeleprompter); },
    "tele-letra"(el){ if(!TELE) return; TELE.letra = Math.min(96, Math.max(24, TELE.letra + 8 * Number(el.dataset.passo)));
      const r = $("#tele-rolo"); if(r) r.style.fontSize = `${TELE.letra}px`; },
    "tele-veloc"(el){ if(!TELE) return; TELE.veloc = Math.min(160, Math.max(10, TELE.veloc + 10 * Number(el.dataset.passo))); },
    "tele-espelho"(){ $("#tele-rolo")?.classList.toggle("tele-espelhado"); },
    async "tele-gravar"(){
      const t = TELE;
      // parando (2º toque no "Parar e guardar") ou fechando: o toque não começa outra gravação
      if(!t || t.parando || t.fechando) return;
      if(t.gravador && t.gravador.state === "recording"){ await pararGravacaoTele(); return; }
      if(!t.fluxo){ recado("A câmera não está aberta: grave pelo celular e use o teleprompter só para ler.", true); return; }
      const tipo = tipoGravacaoTele();
      t.pedacos = [];
      // v0.68.0: com o endireitamento ligado, grava o quadro vertical (o recorte) com o áudio do microfone de agora
      const origem = t.recorte ? new MediaStream([...t.recorte.fluxo.getVideoTracks(), ...t.fluxo.getAudioTracks()]) : t.fluxo;
      t.gravador = new MediaRecorder(origem, tipo ? {mimeType:tipo} : undefined);
      t.gravador.ondataavailable = ev => { if(ev.data?.size) t.pedacos.push(ev.data); };
      t.inicioMs = Date.now();
      t.gravador.start(1000);
      t.cancelando = false;
      t.y = 0; t.antes = null;                                  // v0.51.0: o texto volta ao início ao começar a gravar
      const rolo = $("#tele-rolo"); if(rolo) rolo.style.transform = "translateY(0)";
      $("#teleprompter")?.classList.add("tele-gravando");             // v0.51.0: encolhe o vídeo e deixa o texto grande
      $("#tele-previa")?.remove();                                    // v0.52.0: fecha a prévia da tomada anterior ao gravar de novo
      const cancel = $("#tele-cancelar"); if(cancel) cancel.hidden = false;
      const b = $("#tele-gravar");
      if(b){ b.textContent = "Parar e guardar"; b.classList.remove("verde"); b.classList.add("perigo"); }
      const av = $("#tele-aviso");
      if(av) av.textContent = "Gravando… Fale com o texto rolando; ao terminar, “Parar e guardar” põe a tomada na lista de clipes.";
    },
    "tele-inicio"(){ if(!TELE) return; TELE.y = 0; TELE.antes = null;      // v0.51.0: volta o texto ao começo
      // v0.71.0: com a rolagem ligada, as primeiras palavras também ganham os 2 s paradas
      if(TELE.rolando) TELE.esperaAte = performance.now() + 2000;
      const r = $("#tele-rolo"); if(r) r.style.transform = "translateY(0)"; },
    async "tele-cancelar"(){ if(!TELE?.gravador || TELE.gravador.state !== "recording" || TELE.parando) return;   // v0.51.0: descarta a tomada
      TELE.cancelando = true; await pararGravacaoTele(); },
    "tele-assistir"(){ if(!TELE?.url) return;                                   // v0.52.0: rever a tomada no teleprompter (abre/fecha a prévia)
      const aberta = $("#tele-previa"); if(aberta){ aberta.remove(); return; }
      $(".tele-topo")?.insertAdjacentHTML("beforeend", `<div id="tele-previa" class="tele-previa-caixa"><video controls autoplay playsinline src="${TELE.url}"></video>
        <button class="btn peq sec" type="button" data-acao="tele-assistir">Fechar a prévia</button></div>`); },
    /* v0.59.0: enviar ao corretor dali mesmo — fecha o teleprompter e dispara o MESMO envio da tela de trás (peça ou
       avulso): as conferências de sempre (quem fala, declarações, termos) continuam valendo e, faltando algo, o aviso
       de sempre diz o que falta (a tomada fica guardada na lista de clipes) */
    async "tele-enviar"(){
      const t = TELE;
      if(!t || t.fechando) return;
      await pararGravacaoTele();                                     // gravando: a tomada de agora entra na lista antes de contar
      if(TELE !== t) return;
      const acao = t.pid ? "video-enviar" : "vaba-avulso-enviar";
      const n = clipesDe(t.pid).length;
      if(!n){ recado("Grave uma tomada primeiro: é ela que vai ao corretor.", true); return; }
      // v0.70.0: TODAS as tomadas da lista vão juntas e o corretor as EMENDA em sequência — quem regravou a mesma
      // fala precisa tirar as tomadas ruins antes (aconteceu de verdade: 5 tomadas subiram num envio só)
      if(n > 1 && !confirm(`Há ${n} tomadas na lista, e o corretor vai EMENDAR todas, em sequência, num vídeo só.\n\n` +
          `Se você gravou a MESMA fala mais de uma vez, cancele e tire as tomadas ruins (botão “Tirar” na lista de clipes), deixando só as boas, na ordem do roteiro.\n\nEnviar as ${n} tomadas emendadas?`)){
        await fecharTeleprompter();
        $("#video-envio")?.scrollIntoView({block:"start"});
        recado("Nada foi enviado. Na lista de clipes, use “Tirar” nas tomadas que não vão e envie pelo botão “Enviar a gravação”.", "aviso");
        return;
      }
      await fecharTeleprompter();
      $("#video-envio")?.scrollIntoView({block:"start"});
      await VIDEO.acoes[acao]();
    },
    "video-nova"(){ const ev = estadoVideo(); ev.nova = true; const c = $("#video-corpo"); if(c) c.innerHTML = corpoVideo(); $("#video-envio")?.scrollIntoView({block:"nearest"}); },
    "video-nova-cancelar"(){ const ev = estadoVideo(); ev.nova = false; const c = $("#video-corpo"); if(c) c.innerHTML = corpoVideo(); },
    "video-clipe-mover"(el){ const pid = estadoVideo().peca, l = clipesDe(pid), i = Number(el.dataset.i), j = i + Number(el.dataset.passo);
      if(i < 0 || j < 0 || j >= l.length) return; [l[i], l[j]] = [l[j], l[i]]; redesenharClipes(pid); },
    "video-clipe-tirar"(el){ const pid = estadoVideo().peca, l = clipesDe(pid), i = Number(el.dataset.i);
      if(l[i]?.chaveTomada) apagarTomada(l[i].chaveTomada);        // v0.74.0: sai também da guarda do aparelho
      l.splice(i, 1); redesenharClipes(pid); },
    /* v0.74.0: "▶ Assistir" em qualquer clipe da lista (a tomada guardada ou o arquivo escolhido) */
    "video-clipe-ver"(el){
      const c = clipesDe(Number(el.dataset.pid))[Number(el.dataset.i)];
      if(!c?.arquivo){ recado("Este clipe não está mais na lista: atualize a página.", true); return; }
      const velho = $("#clipe-previa");
      if(velho){ URL.revokeObjectURL(velho.dataset.url || ""); velho.remove(); }   // v0.77.0: sem vazar o URL do anterior
      const u = URL.createObjectURL(c.arquivo);
      document.body.insertAdjacentHTML("beforeend", `<div class="fundo-previa" id="clipe-previa"><div class="caixa-previa" role="dialog" aria-modal="true" aria-label="Assistir o clipe">
        <div class="barra-previa"><span>${h(c.nome)}</span><button class="btn peq sec" type="button" data-acao="video-clipe-ver-fechar">Fechar</button></div>
        <div style="padding:12px 16px"><video controls autoplay playsinline src="${u}" style="max-width:100%;max-height:70vh"></video></div></div></div>`);
      $("#clipe-previa").dataset.url = u;
    },
    "video-clipe-ver-fechar"(){ const cx = $("#clipe-previa"); if(cx){ URL.revokeObjectURL(cx.dataset.url || ""); cx.remove(); } },
    "video-ouvir"(el){ const pl = $("#video-player");
      if(!pl){ recado("Abra a prévia (“Ver o vídeo corrigido”) para ouvir o trecho.", "aviso"); $("#video-previa")?.scrollIntoView({block:"nearest"}); return; }
      pl.currentTime = Math.max(0, Number(el.dataset.em) + abVideo(estadoVideo().atual) - 1.5); pl.scrollIntoView({block:"nearest"}); pl.play?.().catch(() => {}); },
    /* Enviar a gravação: o banco confere tudo ANTES (radar_video_criar, pela função) e só então os clipes sobem, um de cada vez */
    async "video-enviar"(){
      const {f, p} = pecaDoVideo();
      if(pecaMudou(f)) throw new ErroApi(avisoPecaSuja(f));                 // v0.28.1: o aviso diz o que mudou (radar-pauta.js)
      const lista = clipesDe(p.id);
      conferirEnvio(p, lista);
      const quem = Number($("#video-quem")?.value || 0);
      if(!quem) throw new ErroApi("Escolha quem fala no vídeo.");
      const decl = [...document.querySelectorAll("#video-envio .video-declaracao")], faltaDecl = decl.filter(c => !c.checked);
      if(decl.length !== 4) throw new ErroApi("Recarregue a peça: as quatro declarações não apareceram na tela.");
      const {fala} = extrairFala(p.roteiro), gancho = !!$("#video-gancho")?.checked;
      if(fala.length < 20 || fala.split(" ").length < 10) throw new ErroApi("A fala para conferência ficou curta (menos de 10 palavras): confira o roteiro da peça.");
      // o texto do gancho também vai gravado no vídeo (de 0 a 3 s): passa pelos mesmos termos antes de qualquer arquivo sair
      const achados = [["roteiro", fala], ["no texto do gancho", gancho ? p.chamada : ""]]
        .map(([lugar, t]) => [lugar, [...new Set([...termosPublicidade(t).trava, ...termosPeca(t)])]]).filter(([, l]) => l.length);
      if(faltaIdentificacao().length) throw new ErroApi(`A cartela leva a identificação legal: falta ${faltaIdentificacao().join(" e ")} em Configurações → Assinatura (o administrador preenche).`);
      // v0.74.0: ENVIAR MESMO ASSIM — as pendências não travam mais o envio à correção quando o ADMINISTRADOR
      // confirma (fica registrado no banco quem assumiu). A aprovação e a publicação continuam exigindo tudo em dia.
      const pend = [];
      if(faltaDecl.length) pend.push(`declarações não marcadas: ${faltaDecl.map(c => `“${c.dataset.texto}”`).join("; ")}`);
      if(achados.length) pend.push(msgTermosPeca(achados, "gravar"));
      let assumir = false;
      if(pend.length){
        if(!ehAdmin()) throw new ErroApi("Há pendências, e só o administrador envia mesmo assim — " + pend.join(" · "));
        if(!confirm(`ENVIAR MESMO ASSIM?\n\nPendências deste envio:\n• ${pend.join("\n• ")}\n\nAo confirmar, você assume as pendências (fica registrado) e o vídeo vai à correção. A aprovação e a publicação continuam exigindo tudo em dia.`)) return;
        assumir = true;
        // v0.77.0: as caixas ficam COMO ESTÃO — o assumir vai ao banco e as declarações continuam retratando o que
        // o usuário marcou (se o envio falhar no meio, a nova tentativa pergunta de novo, com o registro certo)
      }
      const capa = await capaParaEnvio(p.roteiro, p.assunto, p.tipo);       // v0.78.0: o título da capa-arte, sozinho
      const corpo = {peca:p.id, partes:lista.map((c, i) => ({n:i + 1, tipo:c.tipo, bytes:c.bytes})), fala_pessoa:quem,
        fala_roteiro:fala, cartela:linhasCartela(quem), gancho, declaracoes:decl.map(c => c.value), duracao:duracaoClipes(lista),
        ...(capa ? {capa} : {}), ...(assumir ? {assumir:true} : {})};
      let r;
      try{ r = await funcaoVideo("envio_iniciar", corpo, 90000); }
      catch(e){
        // a trava que só o banco conhece (termo da pessoa, boletim pago): o administrador pode assumir e reenviar na
        // hora. v0.77.0: a função devolve a mensagem SEM o código RADAR (ela o remove), então a recusa é reconhecida
        // pelo texto fixo; menor de idade e pessoa não cadastrada continuam impeditivos (sem a oferta).
        const m = String(e?.message || "");
        const assumivel = /RADAR30[34]|frase igual à do boletim pago|não pode aparecer no vídeo/.test(m)
          && !/menor de idade|pessoa não cadastrada/.test(m);
        if(!assumir && ehAdmin() && assumivel
           && confirm(`O envio travou numa pendência:\n\n${m}\n\nENVIAR MESMO ASSIM? Ao confirmar, você assume a pendência (fica registrado) e o vídeo vai à correção; a aprovação e a publicação continuam exigindo tudo em dia.`)){
          r = await funcaoVideo("envio_iniciar", {...corpo, assumir:true}, 90000);
        }else throw e;
      }
      if(!UUID_VIDEO.test(String(r?.id)) || !Array.isArray(r?.envios) || r.envios.length !== lista.length) throw new ErroApi("A função devolveu o envio fora do formato. Nada foi enviado.");
      try{ await subirClipes(p.id, r.id, r.envios, lista, String(r.bucket || "radar-videos")); }
      catch(e){ await depoisDoVideo(p.id); throw e; }
      const fim = await concluirEnvio(p.id, r.id);
      delete estadoVideo().arquivos[p.id]; estadoVideo().nova = false;
      apagarTomadasDe(p.id);                                        // v0.74.0: a guarda do aparelho sai junto (o termo pede)
      await depoisDoVideo(p.id);
      recado(`Gravação enviada: na fila do corretor. ${textoDe(fim?.robo?.mensagem)} Guarde os clipes no celular até o relatório dizer “Vídeo corrigido pronto” (se precisar regravar um bloco, os outros vão de novo) e então apague do celular e da nuvem pessoal, no mesmo dia.`);
    },
    /* Continuar o envio que não terminou: tokens novos só para os clipes que faltam (a função lista o armazenamento) */
    async "video-continuar"(el){
      const {p} = pecaDoVideo(), v = videoDaTela(el), lista = clipesDe(p.id), partes = listaVideo(v.partes);
      if(lista.length !== partes.length || lista.some((c, i) => c.bytes !== partes[i].bytes || c.tipo !== partes[i].tipo))
        throw new ErroApi(`Escolha os MESMOS ${partes.length} arquivos do envio, na mesma ordem (o tamanho de cada um confere), ou descarte este envio e envie de novo.`);
      const r = await funcaoVideo("envio_renovar", {id:v.id});
      try{ await subirClipes(p.id, v.id, Array.isArray(r?.envios) ? r.envios : [], lista, String(r?.bucket || "radar-videos")); }
      catch(e){ await depoisDoVideo(p.id); throw e; }
      const fim = await concluirEnvio(p.id, v.id);
      delete estadoVideo().arquivos[p.id]; estadoVideo().nova = false;
      apagarTomadasDe(p.id);                                        // v0.74.0
      await depoisDoVideo(p.id);
      recado(`Gravação enviada: na fila do corretor. ${textoDe(fim?.robo?.mensagem)}`);
    },
    async "video-previa"(el){ await abrirPreviaVideo(videoDaTela(el).id, false); },
    /* A cartela que não coube só sai do erro refeita (as linhas ficam guardadas desde o envio): manda as de hoje */
    async "video-de-novo"(el){
      const v = videoDaTela(el), refazer = v.erro_codigo === "cartela_nao_cabe";
      if(refazer && faltaIdentificacao().length) throw new ErroApi(`A cartela leva a identificação legal: falta ${faltaIdentificacao().join(" e ")} em Configurações → Assinatura.`);
      await rpc("radar_video_de_novo", {p_id:v.id, p_cartela:refazer ? linhasCartela(v.fala_pessoa) : null});
      const robo = await acionarCorretor(); await depoisDoVideo(v.peca_id); recado(`Pedido de novo ao corretor. ${robo}`);
    },
    /* Com a mesma fala para conferência (mudou só o "Texto na tela", os tempos ou a tarja), o vídeo é o mesmo: o banco só registra o
       roteiro novo, e as marcas do administrador continuam valendo. Com a fala mudada, o corretor alinha e monta de novo. */
    async "video-reconferir"(el){
      const {f, p} = pecaDoVideo(), v = videoDaTela(el);
      if(pecaMudou(f)) throw new ErroApi(avisoPecaSuja(f));
      const {fala} = extrairFala(p.roteiro), igual = fala === v.fala_roteiro;
      if(!confirm(igual ? "A fala para conferência do roteiro novo é a mesma da gravação (mudou só o que não é falado): o vídeo continua o mesmo, com os ajustes de antes. Registrar o roteiro novo?"
        : "Conferir a gravação com o roteiro novo? O corretor compara de novo a fala gravada com a fala para conferência do roteiro salvo (sem transcrever de novo); “Manter este trecho”, “A transcrição errou” e a legenda editada deixam de valer.")) return;
      const r = await rpc("radar_video_reconferir", {p_id:v.id, p_fala_roteiro:fala});
      if(!r?.modo){ await depoisDoVideo(p.id); recado("Roteiro novo registrado: a fala para conferência é a mesma, e o vídeo corrigido continua valendo."); return; }
      const robo = await acionarCorretor(); await depoisDoVideo(p.id); recado(`O corretor confere com o roteiro novo. ${robo}`);
    },
    async "video-descartar"(el){
      const v = videoDaTela(el);
      const envio = v.situacao === "aguardando_envio", vivo = envio ? estadoVideo().atual : null;
      if(!confirm(envio ? `Descartar o envio da gravação ${v.versao}? O que já subiu sai do armazenamento na limpeza seguinte.${vivo ? ` A gravação ${vivo.versao} continua valendo.` : ""}`
        : `Descartar a gravação ${v.versao}? Os arquivos saem do armazenamento na limpeza seguinte; para o reel, envie outra gravação.`)) return;
      await rpc("radar_video_descartar", {p_id:v.id});
      delete estadoVideo().arquivos[v.peca_id];
      for(const p of listaVideo(v.partes)) apagarLocalVideo(`radar_tus_bruto/${v.id}/${p.n}`);
      await depoisDoVideo(v.peca_id); recado(envio ? "Envio descartado." : "Gravação descartada.");
    },
    async "video-apaguei"(el){
      const v = videoDaTela(el);
      await rpc("radar_video_apaguei", {p_id:v.id});
      await depoisDoVideo(v.peca_id); recado("Registrado: os clipes foram apagados do celular e da nuvem pessoal.");
    },
    /* Depois de baixar e postar o vídeo aprovado: registra que quem baixou apagou o vídeo final do aparelho (à parte dos clipes) */
    async "video-apaguei-baixado"(el){
      const v = videoDaTela(el);
      const em = await rpc("radar_video_apaguei_baixado", {p_id:v.id});
      const box = $("#video-apaguei-baixado"); if(box) box.outerHTML = `<p class="sub" id="video-apaguei-baixado-feito">Registrado: você apagou o vídeo aprovado do celular e da nuvem pessoal${typeof em === "string" ? ` em ${h(dataHora(em))}` : ""}.</p>`;
      recado("Registrado: você apagou o vídeo aprovado que baixou do celular e da nuvem pessoal.");
    },
    async "video-ajustar"(el){
      const {p} = pecaDoVideo(), v = videoDaTela(el);
      if(!ehAdmin()) throw new ErroApi("Só o administrador ajusta o vídeo corrigido.");
      const aj = ajustesDaTela(v), cartela = $("#video-refazer-cartela")?.checked ? linhasCartela(v.fala_pessoa) : null;
      // v0.33.0: as chaves do editor da aba Vídeo não estão neste quadro (o banco as guarda): compara sem elas
      const semEditor = x => { const y = {...objVideo(x)}; for(const k of CHAVES_EDITOR_VIDEO) delete y[k]; return y; };
      if(ajustesIguais(aj, semEditor(v.ajustes)) && !cartela){ recado("Nada mudou nos ajustes."); return; }
      if(cartela && faltaIdentificacao().length) throw new ErroApi(`A cartela leva a identificação legal: falta ${faltaIdentificacao().join(" e ")} em Configurações → Assinatura.`);
      if(!confirm("Montar o vídeo de novo com estes ajustes? O áudio não muda (sem transcrever de novo); leva alguns minutos.")) return;
      await rpc("radar_video_ajustar", {p_id:v.id, p_ajustes:aj, p_cartela:cartela});
      if(p.id !== estadoVideo().peca) return;
      const robo = await acionarCorretor(); estadoVideo().previa = null; await depoisDoVideo(p.id);
      recado(`Ajustes gravados: o corretor monta o vídeo de novo. ${robo}`);
    },
    /* v0.40.0: "Aceitar (quis dizer o mesmo)" — o banco tira a regravação daquela divergência e decide a situação de novo NA HORA
       (radar_video_aceitar): nada é montado de novo (a legenda já é o que foi dito) e o vídeo pode ficar pronto no mesmo clique */
    async "video-aceitar"(el){
      const {p} = pecaDoVideo(), v = videoDaTela(el), marca = String(el.dataset.marca || "");
      if(!ehAdmin()) throw new ErroApi("Só o administrador aceita uma divergência do vídeo.");
      if(!ID_DIVERGENCIA.test(marca)) throw new ErroApi("A divergência não confere com o relatório: recarregue a peça.");
      if(!confirm("Aceitar esta divergência: a pessoa quis dizer o MESMO com outras palavras? Ela deixa de pedir regravação na hora (sem montar de novo); a legenda fica com o que foi dito.")) return;
      const r = await rpc("radar_video_aceitar", {p_id:v.id, p_aceitas:[marca]});
      await depoisDoVideo(p.id);
      recado(r?.situacao === "pronto" ? "Divergência aceita: o vídeo corrigido está pronto." : "Divergência aceita; ainda há o que decidir no relatório.");
    },
    /* À mão: o vídeo aprovado, com o banco conferindo o termo de hoje e o hash aprovado (radar_video_para_baixar, pela função) */
    async "video-baixar"(){
      const f = $("form[data-form=peca]"), box = $("#video-baixar"), a = E.pauta.aberta; if(!f || !box || !a) return;
      const r = await funcaoVideo("baixar", {peca:Number(f.dataset.id), lido:f.dataset.lido});
      if(!linkVideoOk(r?.url) || (r.capa_url !== null && r.capa_url !== undefined && !linkVideoOk(r.capa_url))) throw new ErroApi("A função devolveu o link fora do formato.");
      const nome = `reel-${a.data}.mp4`, v = estadoVideo().atual, capa = linkVideoOk(r.capa_url);    // v0.33.0: + a capa escolhida na aba Vídeo
      box.innerHTML = `<p><a class="btn peq" id="video-baixar-link" href="${h(r.url)}" download="${h(nome)}" rel="noopener noreferrer">Baixar ${h(nome)}</a>
        ${capa ? `<a class="btn peq sec" id="video-baixar-capa" href="${h(r.capa_url)}" download="${h(`reel-${a.data}-capa.jpg`)}" rel="noopener noreferrer">Baixar a capa</a>` : ""}
        <span class="sub">O link vale 5 minutos (vencido, clique em “Baixar o vídeo aprovado” de novo). Poste no Instagram e no Facebook e registre o link abaixo.${capa ? " Ao postar o reel, na tela da capa, escolha adicionar da galeria e use esta imagem." : ""}</span></p>
        ${v ? `<div class="acoes" id="video-apaguei-baixado"><button class="btn peq sec" type="button" data-acao="video-apaguei-baixado" data-id="${h(v.id)}">Apaguei do celular e da nuvem pessoal (depois de postar${capa ? ": o vídeo e a capa" : ""})</button></div>` : ""}`;
      recado("Vídeo aprovado liberado: baixe, poste e depois apague do aparelho.");
    },
    "video-diagnostico"(){ return diagnosticoVideo(); },
    ...ACOES_ABA_VIDEO,                                   // v0.33.0: a aba Vídeo
    ...ACOES_VENDA                                        // v0.60.0: o vídeo de venda (roteiro pela IA + biblioteca)
  },
  forms:{}
};
