// =====================================================================
// RADAR ARTECON — Edge Function "radar-voz" (v0.147.0)
//
// A NARRAÇÃO do Story animado e do reel animado da Pauta: a tela manda os textos (um por cena) e recebe o áudio de cada um (MP3,
// 24 kHz, mono), falado por uma voz neural do Azure (Microsoft) em português do Brasil. A tela junta o áudio ao vídeo que ela
// mesma grava do desenho (radar-stories.js): cada cena dura o tempo da sua fala.
//
// * Quem chama: o editor ou o administrador logado (o banco diz o papel: radar_papel). A chave interna do Supabase não chama aqui.
// * O que vai ao Azure: SÓ o texto que vai ao ar (a fala de cada cena, já na tela da peça), nunca nome de cliente, foto ou dado da
//   peça. A voz é uma de duas, fixas (FranciscaNeural, feminina, e AntonioNeural, masculina): ninguém escolhe outra pelo pedido.
// * Limites: até 14 textos, cada um até 400 caracteres e 3.000 no total (um reel de 60 s cabe com folga). O recurso gratuito (F0) do
//   Azure dá 500 mil caracteres por mês: um Story narrado gasta ~150; um reel, ~800.
// * Nada é gravado: o áudio volta para a tela (base64) e some. O registro (log) diz só a ação, a quantidade e o resultado.
//
// Segredos (Supabase → Edge Functions → Secrets): AZURE_FALA_CHAVE (a chave do recurso de Fala do Azure) e AZURE_FALA_REGIAO (a
// região do recurso, ex.: brazilsouth). AZURE_FALA_URL só nos testes (o Azure de mentira).
//
// Ações: "falar" (os textos → os áudios) e "diagnostico" (só o administrador: os segredos e uma fala curta de teste).
// =====================================================================

const VERSAO = "0.147.0";
const env = (k: string, padrao = "") => (Deno.env.get(k) ?? padrao);
const SUPABASE_URL = env("SUPABASE_URL").replace(/\/+$/, "");
function chavePublica(): string {
  try {
    const k = JSON.parse(env("SUPABASE_PUBLISHABLE_KEYS") || "{}");
    const v = k?.default ?? Object.values(k ?? {}).find((x) => typeof x === "string" && x);
    if (typeof v === "string" && v.trim()) return v.trim();
  } catch { /* sem a lista nova: fica a anon */ }
  return env("SUPABASE_ANON_KEY").trim();
}
const ANON = chavePublica();

const VOZES: Record<string, string> = { feminina: "pt-BR-FranciscaNeural", masculina: "pt-BR-AntonioNeural" };
const VELOCIDADES: Record<string, string> = { normal: "+0%", rapida: "+8%", calma: "-6%" };
const MAX_TEXTOS = 14, MAX_TEXTO = 400, MAX_TOTAL = 3000, MAX_PEDIDO = 32 * 1024;
const FORMATO = "audio-24khz-96kbitrate-mono-mp3";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
class Erro extends Error {
  status: number;
  constructor(status: number, mensagem: string) { super(mensagem); this.status = status; }
}
const responder = (status: number, corpo: unknown) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// ------------------------------------------------------------------ quem chama
const ehJwt = (k: string) => /^[\w-]+\.[\w-]+\.[\w-]+$/.test(k);
/** O pedido veio com uma chave interna do Supabase? Ela fura todas as regras de acesso: aqui ninguém chama com ela. */
function ehChaveInterna(req: Request): boolean {
  const auth = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "").trim(), apikey = (req.headers.get("apikey") ?? "").trim();
  const chaves = [env("SUPABASE_SERVICE_ROLE_KEY").trim()];
  try { chaves.push(...Object.values(JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}") ?? {}).filter((v): v is string => typeof v === "string")); }
  catch { /* sem a lista nova */ }
  if (chaves.some((k) => k.length >= 20 && (k === auth || k === apikey))) return true;
  if (auth.startsWith("sb_secret_") || apikey.startsWith("sb_secret_")) return true;
  return [auth, apikey].some((t) => {
    if (!ehJwt(t)) return false;
    try { return ["service_role", "supabase_admin"].includes(String(JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")))?.role ?? "")); }
    catch { return false; }
  });
}
/** O papel de quem está logado (o banco responde; a sessão vai como veio). */
async function papelDe(req: Request): Promise<string> {
  const sessao = req.headers.get("Authorization") ?? "";
  if (!/^Bearer\s+\S+/.test(sessao)) throw new Erro(401, "Sessão não informada.");
  let r: Response;
  try {
    r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/radar_papel`, {
      method: "POST", headers: { apikey: ANON || sessao.replace(/^Bearer\s+/i, ""), Authorization: sessao, "Content-Type": "application/json" },
      body: "{}", signal: AbortSignal.timeout(15_000),
    });
  } catch { throw new Erro(502, "O banco não respondeu. Tente de novo em alguns minutos."); }
  if (r.status === 401) throw new Erro(401, "Sessão vencida: entre de novo.");
  if (!r.ok) throw new Erro(502, "O banco não respondeu. Tente de novo em alguns minutos.");
  return String(await r.json().catch(() => ""));
}

// ------------------------------------------------------------------ o texto e a voz
/** O texto que vai ao Azure: sem caracteres de controle, sem marcas do roteiro e com os espaços arrumados; XML escapado no SSML. */
export function limparTexto(t: unknown): string {
  return String(t ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ").replace(/\[VERIFICAR\]/gi, "").replace(/\*\*/g, "")
    .replace(/\{[A-Z0-9_]+\}/g, "").replace(/\s+/g, " ").trim();
}
const xml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
export function ssml(texto: string, voz: string, velocidade: string): string {
  return `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="pt-BR"><voice name="${voz}">` +
    `<prosody rate="${velocidade}">${xml(texto)}</prosody></voice></speak>`;
}
function urlAzure(): string {
  const teste = env("AZURE_FALA_URL").trim();
  if (teste) return teste;
  const regiao = env("AZURE_FALA_REGIAO").trim().toLowerCase();
  if (!/^[a-z0-9]{3,30}$/.test(regiao)) throw new Erro(503, "Falta a região do Azure (AZURE_FALA_REGIAO, ex.: brazilsouth) nos segredos da função radar-voz.");
  return `https://${regiao}.tts.speech.microsoft.com/cognitiveservices/v1`;
}
const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
/** Uma fala: o MP3 em base64. 429 (muitos pedidos no minuto) espera e tenta de novo uma vez. A resposta do Azure nunca vai para a tela. */
async function falar1(texto: string, voz: string, velocidade: string): Promise<string> {
  const chave = env("AZURE_FALA_CHAVE").trim();
  if (!chave) throw new Erro(503, "Falta a chave do Azure (AZURE_FALA_CHAVE) nos segredos da função radar-voz: o administrador configura.");
  const url = urlAzure();
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    let r: Response;
    try {
      r = await fetch(url, {
        method: "POST",
        headers: { "Ocp-Apim-Subscription-Key": chave, "Content-Type": "application/ssml+xml", "X-Microsoft-OutputFormat": FORMATO, "User-Agent": "radar-voz" },
        body: ssml(texto, voz, velocidade), signal: AbortSignal.timeout(30_000),
      });
    } catch { throw new Erro(502, "O serviço de voz (Azure) não respondeu. Tente de novo em alguns minutos."); }
    if (r.status === 429 && tentativa === 0) { await r.body?.cancel(); await espera(1500); continue; }
    if (r.status === 401 || r.status === 403) { await r.body?.cancel(); throw new Erro(503, "O Azure recusou a chave da voz (AZURE_FALA_CHAVE ou AZURE_FALA_REGIAO errada, ou o recurso foi desativado)."); }
    if (r.status === 429) { await r.body?.cancel(); throw new Erro(429, "O serviço de voz está no limite de pedidos (ou o limite gratuito do mês acabou). Tente de novo daqui a pouco."); }
    if (!r.ok) { await r.body?.cancel(); throw new Erro(502, `O serviço de voz respondeu com erro (${r.status}). Tente de novo.`); }
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.length < 100) throw new Erro(502, "O serviço de voz devolveu um áudio vazio. Tente de novo.");
    let bin = "";
    for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(bin);
  }
  throw new Erro(429, "O serviço de voz está no limite de pedidos. Tente de novo daqui a pouco.");
}

/** "falar": os textos (um por cena) → os áudios, na mesma ordem. Texto vazio volta vazio (a cena sem fala). */
async function falar(pedido: any) {
  const lista = Array.isArray(pedido?.textos) ? pedido.textos : null;
  if (!lista || !lista.length) throw new Erro(400, "Envie os textos da narração.");
  if (lista.length > MAX_TEXTOS) throw new Erro(400, `A narração leva no máximo ${MAX_TEXTOS} trechos (um por cena).`);
  const textos = lista.map(limparTexto);
  if (textos.some((t: string) => t.length > MAX_TEXTO)) throw new Erro(400, `Cada trecho da narração vai até ${MAX_TEXTO} caracteres: encurte a fala da cena.`);
  const total = textos.reduce((s: number, t: string) => s + t.length, 0);
  if (!total) throw new Erro(400, "Os textos da narração estão vazios.");
  if (total > MAX_TOTAL) throw new Erro(400, `A narração vai até ${MAX_TOTAL.toLocaleString("pt-BR")} caracteres no total: encurte o roteiro.`);
  const voz = VOZES[String(pedido?.voz ?? "feminina")];
  if (!voz) throw new Erro(400, "Escolha a voz: feminina ou masculina.");
  const velocidade = VELOCIDADES[String(pedido?.velocidade ?? "normal")] ?? VELOCIDADES.normal;
  const audios: string[] = [];
  for (const t of textos) audios.push(t ? await falar1(t, voz, velocidade) : "");
  return { versao: VERSAO, voz: String(pedido?.voz ?? "feminina"), formato: "audio/mpeg", caracteres: total, audios };
}

async function diagnostico() {
  const falta = [!env("AZURE_FALA_CHAVE").trim() ? "AZURE_FALA_CHAVE" : "", !env("AZURE_FALA_REGIAO").trim() && !env("AZURE_FALA_URL").trim() ? "AZURE_FALA_REGIAO" : ""].filter(Boolean);
  if (falta.length) return { versao: VERSAO, ok: false, problemas: [`Faltam os segredos ${falta.join(" e ")} na função radar-voz (Supabase → Edge Functions → Secrets).`] };
  try { await falar1("Teste da voz do Radar.", VOZES.feminina, VELOCIDADES.normal); }
  catch (e) { return { versao: VERSAO, ok: false, problemas: [e instanceof Erro ? e.message : "Falha no teste da voz."] }; }
  return { versao: VERSAO, ok: true, problemas: [] };
}

// ------------------------------------------------------------------ a porta
async function tratar(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  let acao = "";
  const registro = (r: string) => console.log(`radar-voz ${VERSAO}: ${acao || "?"} → ${r}`);
  try {
    if (req.method !== "POST") throw new Erro(405, "Use POST.");
    if (ehChaveInterna(req)) throw new Erro(403, "A voz é pedida pela tela, com a sessão de quem está logado.");
    const bruto = await req.text();
    if (bruto.length > MAX_PEDIDO) throw new Erro(413, "Pedido grande demais.");
    let pedido: any;
    try { pedido = JSON.parse(bruto || "{}"); } catch { throw new Erro(400, "Pedido inválido."); }
    acao = String(pedido?.acao ?? "");
    if (!["falar", "diagnostico"].includes(acao)) throw new Erro(400, "Ação desconhecida.");
    const papel = await papelDe(req);
    if (papel !== "admin" && papel !== "editor") throw new Erro(403, "Só o editor ou o administrador usa a narração.");
    if (acao === "diagnostico" && papel !== "admin") throw new Erro(403, "Só o administrador vê o diagnóstico da voz.");
    const r = acao === "falar" ? await falar(pedido) : await diagnostico();
    registro(acao === "falar" ? `${r.audios?.length ?? 0} trecho(s), ${r.caracteres ?? 0} caracteres` : (r as any).ok ? "ok" : "com problemas");
    return responder(200, r);
  } catch (e) {
    if (e instanceof Erro) { registro(`recusado (${e.status})`); return responder(e.status, { message: e.message }); }
    console.error(`radar-voz: ${acao || "?"} → erro inesperado`, e instanceof Error ? e.name : "");
    return responder(500, { message: "Erro inesperado na voz." });
  }
}

const portaLocal = Deno.env.get("RADAR_PORTA_LOCAL");       // só para rodar/testar fora do Supabase
portaLocal ? Deno.serve({ port: Number(portaLocal), hostname: "127.0.0.1" }, tratar) : Deno.serve(tratar);
