# Busca no Diário Oficial da União por CNPJ cadastrado — relatório para a sessão que vai implantar

Escrito em 11/12/2026 a partir do trabalho no **Radar Artecon** (repositório `arteconartescontabeis-design/radar`), para outra sessão
implantar a busca **no aplicativo que já tem o cadastro de CNPJ** dos clientes. O Radar **não** vai buscar CNPJ (decisão do dono em
11/12/2026): lá fica só a busca por assunto e por órgão (aba Notícias → Legislação). Este documento junta o que já se sabe, as
decisões tomadas e o que falta confirmar. Não há dado de cliente, segredo ou senha aqui.

---

## 1. O objetivo

Avisar o escritório quando **um CNPJ cadastrado** (ou o nome da empresa) aparecer no **Diário Oficial da União** — edital de
intimação, notificação, ato declaratório, extrato de contrato, licitação —, com o trecho, a seção, o órgão e o link oficial, para a
equipe conferir. É o "Ro-DOU" do escritório, voltado aos clientes.

O que se espera da primeira versão:

1. Ler o DOU de cada dia útil (Seção 1, Seção 3 e as edições extras; a Seção 2 é opcional — ver § 4).
2. Achar, em cada ato, os CNPJs e os nomes empresariais do cadastro.
3. Guardar só as **ocorrências** (o ato que citou um cliente), sem duplicar, com o trecho e o link.
4. Mostrar na tela do aplicativo (lista do dia, por cliente, "marcar como visto"); aviso por e-mail fica para depois, se o dono pedir.
5. Uma busca retroativa pelos dias que o INLABS ainda tiver (para o cliente recém-cadastrado).

---

## 2. Decisões e descobertas que valem para esta implantação

| Assunto | O que vale | Por quê |
|---|---|---|
| Fonte dos dados | **INLABS** (inlabs.in.gov.br), os XML oficiais da Imprensa Nacional | O site `www.in.gov.br` (Leitura do Jornal e o buscador `/consulta`) passou a **redirecionar acessos automáticos** para `gov.br/imprensanacional` (proteção contra robôs). No Radar, as 5 fontes que liam o site falham desde **25/11/2026**; as do INLABS seguem funcionando (última coleta boa: 08/12/2026). **Não tentar contornar** a proteção (cabeçalhos de navegador, cookies etc.). |
| Onde comparar | **Localmente**, no robô do próprio aplicativo | O CNPJ e o nome do cliente **nunca** vão para um buscador de terceiros (nem o buscador oficial do DOU): baixa-se o DOU inteiro e a comparação é feita na nossa máquina. |
| Ro-DOU (MGI) | Serve de **referência de funcionalidades**, não de código | É um gerador de DAGs do Apache Airflow (Docker + Postgres, 4 GB de RAM) e a licença é **GPL-3.0**: copiar o código obrigaria a abrir o aplicativo na mesma licença. A ideia (termos → busca diária → resumo) é reimplementada. Documentação: https://gestaogovbr.github.io/Ro-dou/ |
| Aviso | Primeiro **só na tela** | O Radar avisa por issue do GitHub, e o repositório dele é **público**: nunca usar esse caminho para nada com CNPJ ou nome de cliente. E-mail só com um serviço próprio e com o aceite do dono. |
| CNPJ alfanumérico | Já tratar | A Receita passou a emitir CNPJ com **letras nas 12 primeiras posições** a partir de **julho de 2026** (IN RFB nº 2.229/2024). O reconhecimento precisa aceitar `[A-Z0-9]{12}` + 2 dígitos verificadores numéricos, além do formato antigo só com números. **Conferir a regra do dígito verificador alfanumérico na norma antes de implementar.** |

---

## 3. O INLABS na prática (como o Radar usa hoje)

Código de referência: `robo/radar_inlabs.py` do Radar (Python 3, `requests`, `zipfile`, `xml.etree`, `BeautifulSoup`). Dá para
reaproveitar as funções `entrar`, `baixar_secao`, `atos_do_zip` e `ler_xml` quase como estão.

**Acesso.** Cadastro gratuito em https://inlabs.in.gov.br. O e-mail e a senha ficam em segredos (no Radar: `INLABS_EMAIL` e
`INLABS_SENHA`, nos segredos do GitHub Actions) — nunca no código, no banco ou em log. Tirar espaços e quebras de linha das pontas
(um espaço colado no segredo já derrubou o login em produção).

**Login.** `POST https://inlabs.in.gov.br/logar.php` com o formulário `email` e `password`. Deu certo quando a sessão recebe o cookie
`inlabs_session_cookie`.

**Download de uma seção num dia.** `GET https://inlabs.in.gov.br/index.php?p=AAAA-MM-DD&dl=AAAA-MM-DD-DO3.zip`, com o cabeçalho
`origem: 736372697074` (é o que o Radar manda hoje). Respostas:
- `200` com o corpo começando por `PK` → o `.zip` da seção (um XML por ato);
- `404`, ou `200` sem `PK` e sem pedir login → **não houve edição** (fim de semana, feriado, sem extra);
- corpo com "logar"/"password" → a sessão caiu (logar de novo);
- `404`/`5xx` no **login**, ou a página com "em manutenção"/"temporariamente indisponível" → o **INLABS está fora do ar**: não é a
  senha. O Radar trata isso à parte (`_parece_manutencao`) e, quando o serviço volta, **alarga a janela** para recuperar os dias
  parados (até 20 dias: `TETO_JANELA_DIAS`).

**Seções.** O Radar usa `DO1` e `DO1E` (Seção 1 e a edição extra). Os nomes `DO2`, `DO3`, `DO2E`, `DO3E` seguem o mesmo padrão —
**confirmar** no portal (há também edições suplementares). Baixar com uma sessão só por rodada e guardar em memória o que já veio.

**O XML de cada ato** (atributos do `<article>` que o Radar lê): `idMateria` (id único do ato — usar como chave), `artType` (tipo:
Edital, Portaria, Ato Declaratório Executivo…), `artCategory` (órgão, com a hierarquia separada por "/"), `pubName` (seção), `pubDate`
(`dd/mm/aaaa`), `pdfPage` (link da página no DOU), `name`. No `<body>`: `Identifica` (o título do ato), `Ementa` (às vezes vazia: a
ementa vem no `<p class="ementa">` do texto), `Texto` (**HTML**: tirar as tags antes de procurar; ver § 5.4). Um XML estragado não pode
derrubar o dia (o Radar ignora o arquivo com `ParseError`).

**Link oficial.** O `pdfPage` do XML com `&materia=<idMateria>` (ou, sem ele, a Leitura do Jornal do dia e seção). Ver `endereco()`.

**Retenção.** Quantos dias para trás o INLABS mantém disponíveis **não está confirmado** — medir antes de prometer a busca retroativa.

---

## 4. Onde o CNPJ aparece no DOU (a confirmar com amostra)

- **Seção 3** — é a principal: editais de intimação e de notificação (Receita Federal, PGFN, INSS, agências, conselhos), extratos de
  contratos e de convênios, avisos de licitação e de resultado, penalidades. É a seção de **maior volume** (muitas vezes mais atos que
  a Seção 1).
- **Seção 1** — atos declaratórios executivos e portarias que citam empresas (habilitações, regimes especiais, cancelamentos).
- **Seção 2** — é de pessoal (nomeações, servidores): CNPJ é raro. Deixar opcional (desligada por padrão).
- **Edições extras** de cada seção.

Antes de fixar a lista: baixar uma semana real das Seções 1, 2 e 3, contar quantos atos têm CNPJ em cada seção e o tamanho dos `.zip`
(isso não foi medido).

---

## 5. Como comparar (a parte que mais erra)

### 5.1 CNPJ — o caminho seguro

1. Do texto do ato (sem as tags HTML), tirar **todos** os candidatos a CNPJ com uma expressão tolerante a pontuação e espaços, por
   exemplo `\b([A-Z0-9]{2})\.?\s?([A-Z0-9]{3})\.?\s?([A-Z0-9]{3})\s?/?\s?([A-Z0-9]{4})\s?-?\s?(\d{2})\b` (sem diferença de maiúsculas).
2. Normalizar para 14 caracteres (só letras maiúsculas e números) e **validar o dígito verificador** (descarta números parecidos:
   processos, protocolos, contas).
3. Comparar com o **conjunto** dos CNPJs cadastrados (um `set` em memória ou índice no banco): custo proporcional ao tamanho do DOU,
   não ao número de clientes.
4. Guardar a ocorrência com o CNPJ **como saiu** no texto e o trecho em volta (± 300 caracteres), com o CNPJ destacado.

### 5.2 A raiz do CNPJ (filiais)

A raiz (8 primeiros) acha a matriz e as filiais, mas um número de 8 dígitos sozinho é comum demais. Só aceitar a raiz quando vier no
formato de CNPJ (`12.345.678/`) **ou** perto da palavra "CNPJ"/"inscrita"/"inscrição". Marcar como "pela raiz (conferir a filial)".

### 5.3 O nome empresarial

Serve para o ato que cita a empresa **sem** o CNPJ (comum em extratos). Normalizar os dois lados: maiúsculas, sem acentos, sem
pontuação, sem os sufixos (LTDA, ME, EPP, EIRELI, S/A, SA, S.A., SLU, "EM RECUPERAÇÃO JUDICIAL"), espaços únicos; procurar como
palavras inteiras. **Homônimos existem**: ocorrência só pelo nome fica como "pelo nome (conferir)", nunca no mesmo nível da do CNPJ.
Nomes curtos ou genéricos (menos de 2 palavras significativas, ou palavras como "COMERCIO", "SERVICOS") geram muito falso positivo:
deixar o usuário desligar o nome por cliente.

### 5.4 Armadilhas do texto do INLABS

- O `Texto` é HTML: o CNPJ pode vir partido por tag (`12.345.678/<b>0001-90</b>`) ou por quebra de linha. Tirar as tags e juntar os
  espaços **antes** de procurar.
- Tabelas grandes (listas de empresas em editais) — o mesmo ato pode citar dezenas de clientes: uma ocorrência por **par
  (ato, cliente)**.
- O mesmo ato pode sair de novo (retificação, republicação): chave única `idMateria + cliente`; a retificação é outro `idMateria`.
- Datas e números de processo parecem CNPJ: por isso a validação do dígito.

---

## 6. Modelo de dados sugerido

- **monitoramento** (por cliente): `cliente_id`, buscar pelo CNPJ (sempre), pela raiz (sim/não), pelo nome (sim/não), seções.
- **dou_ocorrencias**: `id`, `cliente_id`, `inlabs_id` (idMateria), `data_publicacao`, `secao`, `orgao`, `tipo`, `titulo`, `trecho`
  (texto com o termo marcado), `como_achou` (cnpj | raiz | nome), `link`, `visto_em`, `visto_por`, `criado_em`. Única em
  `(inlabs_id, cliente_id)`.
- **dou_rodadas**: dia, seções baixadas, atos lidos, ocorrências novas, erro (sem CNPJ e sem nome no texto do erro), duração — para o
  vigia de "o robô parou".
- Acesso: só a equipe que já vê o cadastro; ocorrência é dado do cliente (LGPD: finalidade, guarda mínima, apagar junto com o
  cliente).

---

## 7. Rotina

- Rodar depois da publicação do dia (a edição sai de madrugada; extras ao longo do dia): por exemplo 07h30, 12h e 18h em dias úteis,
  com a janela de 2 a 5 dias para cobrir feriado e o INLABS fora do ar (como o Radar: alargar a janela até o último sucesso, com teto).
- Idempotente: rodar de novo o mesmo dia não duplica nada.
- Retroativa: ao cadastrar um cliente, varrer os dias que o INLABS ainda tiver (medir a retenção, § 3).
- Vigia: sem rodada boa há mais de 1 dia útil, avisar na tela.

---

## 8. Testes (sem dado real)

Montar `.zip` sintéticos com XML no formato do INLABS (o Radar tem exemplos em `testes/test_radar_coletores.py` e
`testes/test_radar_dou_site.py`). Casos mínimos:

1. CNPJ com pontuação, sem pontuação, com espaços, partido por tag HTML e por quebra de linha.
2. Dígito verificador errado (não acha); número de processo de 14 dígitos (não acha).
3. CNPJ alfanumérico válido (acha) e inválido (não acha).
4. Raiz no formato de CNPJ e perto de "CNPJ" (acha, como "raiz"); 8 dígitos soltos (não acha).
5. Nome com e sem sufixo, com acento, em maiúsculas; nome genérico desligado (não acha).
6. Mesmo ato em duas rodadas (uma ocorrência); ato com 3 clientes numa tabela (3 ocorrências).
7. `404` (sem edição), página de manutenção, login recusado, XML estragado (o dia continua).
8. Nada com CNPJ ou nome vai para log, erro ou serviço externo.

---

## 9. O que falta confirmar antes de codificar

1. Os nomes exatos das seções no INLABS (`DO2`, `DO3`, `DO2E`, `DO3E`, suplementos).
2. Por quantos dias o INLABS mantém os arquivos (a busca retroativa depende disso).
3. O tamanho dos `.zip` e o número de atos por seção num dia normal (a Seção 3 é a maior).
4. A regra do dígito verificador do CNPJ alfanumérico (IN RFB nº 2.229/2024 e atualizações).
5. Se o aplicativo do cadastro tem onde rodar a rotina (servidor, agendador) e onde guardar o segredo do INLABS.
6. Se o aviso fica só na tela ou também por e-mail (com qual serviço).

---

## 10. Checklist de entrega

- [ ] Login e download do INLABS reaproveitados do Radar, com o tratamento de "sem edição" e de "fora do ar".
- [ ] Extração de CNPJ (numérico e alfanumérico) com dígito verificador, raiz e nome, com os testes do § 8.
- [ ] Tabela de ocorrências única por ato e cliente; tela do dia com "marcar como visto" e o link oficial.
- [ ] Rotina diária idempotente + retroativa, com o vigia de rodada parada.
- [ ] Nenhum CNPJ ou nome de cliente sai do aplicativo (nem em log, nem para buscador externo, nem em repositório público).
