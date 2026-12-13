/* Radar Artecon — v0.164.0: o REEL COM A GRAVAÇÃO DENTRO DO MOLDE (os 7 modelos aprovados pelo dono em 13/12/2026).

   O MESMO código desenha a prévia na tela (v0.165.0) e o vídeo no robô do corretor (robo/video/molde.py abre este arquivo num
   Chrome sem rede e pede cada quadro): o que a tela mostra é o que o robô grava.

   Regras de todos os modelos (pedido do dono): a LEGENDA gravada pelo corretor fica sempre inteira e visível, e NENHUM texto passa na
   frente do rosto. A gravação chega em 1080×1920 com a legenda já gravada (embaixo: a caixa vai de y≈1387 a 1560); a cabeça fica entre
   y≈600 e 1070. Os textos do molde ficam acima da cabeça ou abaixo da legenda. A câmera (opcional) faz um zoom leve, de no máximo 12%,
   ancorado entre o rosto e a legenda (540, 1080): a legenda nunca sai do quadro.

   Uso: MOLDE_REEL.iniciar({modelo, camera, final, abertura:{titulo, apoio}, cenas:[{texto, destaque, rotulo, apoio, itens, ini, fim}],
        fonte, legal, logoBranco, logoCor, gancho:{texto, fim}?}) → {cabem:true|false, naoCabem:[nº das cenas]}; depois
        MOLDE_REEL.abertura(img, t) (0 ≤ t < ABERTURA_S) e MOLDE_REEL.quadro(img, t, nivel) (t = o tempo da fala; nivel 0..1 da voz,
        para a borda da Janela), que desenham no canvas MOLDE_REEL.canvas (1080×1920) e o devolvem. ini/fim das cenas em segundos da
        fala; a última cena vira a chamada final ("Fale conosco") quando final = "molde". */
(function(raiz){
"use strict";
const L = 1080, A = 1920, ABERTURA_S = 1.6;
const MODELOS = ["tela-cheia", "moldura", "cartao", "cartao-escuro", "lista", "plantao", "janela"];
const NOMES = {"tela-cheia":"Tela cheia", moldura:"Moldura", cartao:"Cartão", "cartao-escuro":"Cartão escuro", lista:"Lista com ícones",
               plantao:"Plantão", janela:"Janela"};
// as paletas dos Stories (radar-stories.js, STORY_MOTOR.PAL): as mesmas cores, conferidas por teste
const PAL = {
  marinho:{bg1:"#041838", bg2:"#0D2B63", texto:"#FFFFFF", sec:"#C7D3EE", destaque:"#6A88FF", chip:"#3D5AFE", chipTxt:"#FFFFFF", cta:"#3D5AFE", ctaTxt:"#FFFFFF"},
  eletrico:{bg1:"#0A1545", bg2:"#2E46E6", texto:"#FFFFFF", sec:"#DDE4FF", destaque:"#AFC0FF", chip:"#3D5AFE", chipTxt:"#FFFFFF", cta:"#FFFFFF", ctaTxt:"#1D2FB8"},
  claro:{bg1:"#F4F7FD", bg2:"#DCE5F7", texto:"#0B1B3F", sec:"#3A4863", destaque:"#2F55D4", chip:"#2F55D4", chipTxt:"#FFFFFF", cta:"#0B1B3F", ctaTxt:"#FFFFFF"},
  festivo:{bg1:"#7E0D12", bg2:"#C8161D", texto:"#FFFFFF", sec:"#FFE3E3", destaque:"#FFD45C", chip:"#FFD45C", chipTxt:"#5A0A0D", cta:"#FFFFFF", ctaTxt:"#B3141A"}};
const NEON = "#4FD1FF", VERMELHO = "#BC151B", SOBE = 300;     // SOBE: a gravação sobe 300 px nos modelos com painel embaixo

const novo = (w, h) => typeof document !== "undefined" ? Object.assign(document.createElement("canvas"), {width:w, height:h}) : new OffscreenCanvas(w, h);
const C = novo(L, A), CAM = novo(L, A), RUIDO = novo(180, 320);
let CFG = null, CENAS = [], KF = [[0, 1]];

const ease = v => 1 - Math.pow(1 - Math.max(0, Math.min(1, v)), 3);
const back = v => { v = Math.max(0, Math.min(1, v)); const s = 1.9; return 1 + (s + 1) * Math.pow(v - 1, 3) + s * Math.pow(v - 1, 2); };
const sm = v => v * v * (3 - 2 * v);
const rg = (h, a) => { const n = parseInt(h.slice(1), 16); return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`; };
const F = (w, px) => `${w} ${px}px Montserrat, "DM Sans", Arial`;
const ini = x => { x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1; x.textBaseline = "top"; x.textAlign = "left"; x.shadowBlur = 0;
  x.shadowOffsetY = 0; x.filter = "none"; x.imageSmoothingEnabled = true; };
const quebrar = (x, txt, w) => { const ps = String(txt).split(/\s+/).filter(Boolean), ls = []; let l = [];
  for(const p of ps){ if(l.length && x.measureText([...l, p].join(" ")).width > w){ ls.push(l); l = [p]; } else l.push(p); }
  if(l.length) ls.push(l); return ls; };
const norm = s => String(s || "").replace(/[:,.;!?]/g, "").toLocaleLowerCase("pt-BR");
const caixaAlta = s => String(s || "").toLocaleUpperCase("pt-BR");
// a letra que faz o texto caber numa linha de largura w (de px para baixo, até min)
const caber = (x, txt, peso, px, w, min = 20) => { x.font = F(peso, px); while(px > min && x.measureText(txt).width > w){ px -= 2; x.font = F(peso, px); } return px; };

/* ------------------------------------------------------------------ as cenas no tempo */
const cena = t => { const i0 = CENAS.findIndex(c => t < c.fim), i = i0 < 0 ? CENAS.length - 1 : i0; return [i, CENAS[i], t - CENAS[i].ini]; };
const sair = (c, tl) => c.ultima ? 1 : Math.min(1, Math.max(0, (c.fim - c.ini - tl) / 0.25));
const hiSet = c => { const pal = c.texto.split(/\s+/).filter(Boolean), alvo = norm(c.destaque).split(/\s+/).filter(Boolean), s = new Set();
  if(!alvo.length) return s;
  for(let a = 0; a + alvo.length <= pal.length; a++) if(pal.slice(a, a + alvo.length).map(norm).join(" ") === alvo.join(" ")) for(let b = 0; b < alvo.length; b++) s.add(a + b);
  return s; };
// o arranjo do texto: a letra diminui até caber em "max" linhas (cabe = false se nem no mínimo)
const arranjo = (x, txt, o) => { let px = o.px; const peso = o.peso || 900; x.font = F(peso, px); let ls = quebrar(x, txt, o.w);
  while(ls.length > (o.max || 3) && px > (o.min || 36)){ px -= 2; x.font = F(peso, px); ls = quebrar(x, txt, o.w); }
  return {px, ls, cabe:ls.length <= (o.max || 3) && ls.every(l => x.measureText(l.join(" ")).width <= o.w + 1)}; };
// o texto da cena, palavra por palavra, com o destaque
const texto = (x, c, tl, o) => { const txt = o.caps ? caixaAlta(c.texto) : c.texto, peso = o.peso || 900, {px, ls} = arranjo(x, txt, o);
  x.font = F(peso, px); const hs = hiSet(c), sai = sair(c, tl); let n = 0, y = o.y;
  for(const l of ls){ const lw = x.measureText(l.join(" ")).width; let xx = o.align === "center" ? o.x + (o.w - lw) / 2 : o.x;
    for(const p of l){ const e = o.pop ? back((tl - .15 - n * .08) / .3) : ease((tl - .15 - n * .07) / .35), w = x.measureText(p).width;
      x.globalAlpha = Math.min(1, Math.max(0, e)) * sai; x.fillStyle = hs.has(n) ? o.hi : o.cor;
      if(o.pop){ if(e > 0){ x.save(); x.translate(xx + w / 2, y + px / 2); const k = 0.6 + 0.4 * e; x.scale(k, k); x.textBaseline = "middle"; x.textAlign = "center"; x.fillText(p, 0, 0); x.restore(); } }
      else x.fillText(p, xx, y + (1 - e) * 20);
      xx += x.measureText(p + " ").width; n++; }
    y += px * (o.lh || 1.12); }
  x.globalAlpha = 1; return {y, px, linhas:ls.length}; };
const pilula = (x, txt, X, Y, fundo, cor, px = 30, alfa = 1, maxW = 900) => { if(!txt) return 0; px = caber(x, txt, 800, px, maxW - px * 1.6, 18);
  x.font = F(800, px); const w = x.measureText(txt).width + px * 1.6, h = px * 1.85;
  x.globalAlpha = alfa; x.fillStyle = fundo; x.beginPath(); x.roundRect(X, Y, w, h, h / 2); x.fill();
  x.fillStyle = cor; x.textBaseline = "middle"; x.fillText(txt, X + px * 0.8, Y + h / 2 + 1); x.textBaseline = "top"; x.globalAlpha = 1; return w; };
const logo = (x, branco, X, Y, w, alfa = 1) => { const Lg = branco ? (CFG.logoBranco || CFG.logoCor) : (CFG.logoCor || CFG.logoBranco); if(!Lg) return 0;
  const h = Lg.height * w / Lg.width; x.globalAlpha = alfa; x.drawImage(Lg, X, Y, w, h); x.globalAlpha = 1; return h; };
const legal = (x, cor, y = 1862) => { const t = CFG.legal || ""; if(!t) return; caber(x, t, 600, 26, 1000, 16); x.fillStyle = cor; x.textAlign = "center"; x.fillText(t, 540, y); x.textAlign = "left"; };
const umaLinha = (x, txt, peso, px, X, Y, w, alinhar = "left") => { if(!txt) return; caber(x, txt, peso, px, w, 18); x.textAlign = alinhar; x.fillText(txt, alinhar === "center" ? X + w / 2 : X, Y); x.textAlign = "left"; };
// a chamada final dentro do próprio molde (o final "molde", sem cartela)
const cta = (x, c, tl, X, Y, fundo, cor) => { if(c.tipo !== "cta") return; const e = ease((tl - .9) / .4); if(e > 0) pilula(x, "Fale conosco", X, Y, fundo, cor, 34, e * sair(c, tl)); };
// um pedaço da gravação (em coordenadas 1080×1920 do quadro) desenhado no destino
const video = (x, v, sx, sy, sw, sh, dx, dy, dw) => { const k = (v.width || L) / L, dh = dw * sh / sw; x.drawImage(v, sx * k, sy * k, sw * k, sh * k, dx, dy, dw, dh); return dh; };

/* ------------------------------------------------------------------ a câmera: zoom ancorado ENTRE o rosto e a legenda */
// a cada cena: volta ao quadro inteiro na troca, aproxima devagar até 1,12× e segura (máx. 1,12×: a legenda nunca sai do quadro)
function quadrosChave(cs){
  const k = [[0, 1.0]];
  cs.forEach(c => { const a = c.ini, b = c.fim, d = b - a;
    if(a > 0) k.push([a + 0.5, 1.0]);
    if(d >= 3.2){ k.push([a + 1.6, 1.04], [a + 2.2, 1.10], [b - 0.3, 1.12]); }
    else if(d >= 1.6) k.push([b - 0.3, 1.06]); });
  const fim = cs.length ? cs[cs.length - 1].fim : 0; k.push([fim + 2, 1.03]);
  const out = []; for(const p of k) if(!out.length || p[0] > out[out.length - 1][0] + 0.05) out.push(p);
  return out;
}
const zoomEm = t => { for(let k = 1; k < KF.length; k++) if(t <= KF[k][0]){ const [a, za] = KF[k - 1], [b, zb] = KF[k]; return za + (zb - za) * sm((t - a) / (b - a)); }
  return KF[KF.length - 1][1]; };
function camera(img, t, ligada){
  if(!ligada) return img;
  const x = CAM.getContext("2d"), z = zoomEm(t), ax = 540, ay = 1080, dx = 6 * Math.sin(t * 0.7), dy = 4.5 * Math.sin(t * 0.9 + 1);
  x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = "#000"; x.fillRect(0, 0, L, A); x.translate(ax + dx, ay + dy); x.scale(z * 1.012, z * 1.012); x.translate(-ax, -ay);
  x.drawImage(img, 0, 0, L, A); x.setTransform(1, 0, 0, 1, 0, 0); return CAM;
}

/* ================================================================== os 7 modelos: m (a fala) e a (a abertura) */
const M = {}, AB = {}, CABE = {};

// ---- 1. TELA CHEIA (marinho): a gravação inteira; o texto só acima da cabeça
M["tela-cheia"] = (x, v, t) => { const P = PAL.marinho, [i, c, tl] = cena(t); x.drawImage(v, 0, 0, L, A);
  let g = x.createLinearGradient(0, 0, 0, 640); g.addColorStop(0, rg(P.bg1, .92)); g.addColorStop(.7, rg(P.bg1, .75)); g.addColorStop(1, rg(P.bg1, 0)); x.fillStyle = g; x.fillRect(0, 0, L, 640);
  g = x.createLinearGradient(0, 1680, 0, A); g.addColorStop(0, rg(P.bg1, 0)); g.addColorStop(1, rg(P.bg1, .85)); x.fillStyle = g; x.fillRect(0, 1680, L, 240);
  CENAS.forEach((z, j) => { const w = (900 - (CENAS.length - 1) * 8) / CENAS.length, xx = 90 + j * (w + 8); x.fillStyle = "rgba(255,255,255,.28)"; x.beginPath(); x.roundRect(xx, 60, w, 7, 3); x.fill();
    const f = j < i ? 1 : j > i ? 0 : Math.min(1, tl / Math.max(0.1, z.fim - z.ini)); x.fillStyle = "#fff"; x.beginPath(); x.roundRect(xx, 60, w * f, 7, 3); x.fill(); });
  logo(x, true, 990 - 190, 96, 190);
  pilula(x, caixaAlta(c.rotulo), 90, 100, P.chip, "#fff", 26, ease(tl / .3) * sair(c, tl), 680);
  x.shadowColor = "rgba(0,0,0,.45)"; x.shadowBlur = 18; const r = texto(x, c, tl, CABE["tela-cheia"]); x.shadowBlur = 0;
  cta(x, c, tl, 90, r.y + 14, P.cta, "#fff"); legal(x, P.sec); };
CABE["tela-cheia"] = {x:90, y:175, w:900, px:68, max:3, cor:"#fff", hi:PAL.marinho.destaque};
AB["tela-cheia"] = (x, v, t) => { const P = PAL.marinho, ab = CFG.abertura; x.drawImage(v, 0, 0, L, A);
  x.fillStyle = rg(P.bg1, 0.85 - 0.45 * ease((t - 0.9) / 0.6)); x.fillRect(0, 0, L, A);
  const e = back(t / 0.55), Lg = CFG.logoBranco || CFG.logoCor; if(e > 0 && Lg){ x.save(); x.translate(540, 300); x.scale(e, e); const w = 520, h = Lg.height * w / Lg.width; x.drawImage(Lg, -w / 2, -h / 2, w, h); x.restore(); }
  const f = ease((t - 0.5) / 0.35); x.globalAlpha = f; x.fillStyle = "#fff"; umaLinha(x, ab.titulo, 800, 50, 40, 1720, 1000, "center");
  if(ab.apoio){ x.fillStyle = P.sec; umaLinha(x, ab.apoio, 600, 36, 40, 1790, 1000, "center"); } x.globalAlpha = 1;
  if(t > 1.45){ x.globalAlpha = (t - 1.45) / 0.15 * 0.7; x.fillStyle = "#fff"; x.fillRect(0, 0, L, A); x.globalAlpha = 1; } };

// ---- 2. MOLDURA (claro): a gravação num quadro com borda, do cabelo à legenda; o texto acima, o logo abaixo
const MOL = {sx:130, sy:530, sw:820, sh:1120, dx:150, dy:500, dw:780};
const moldura = (x, v, k = 1) => { const dh = MOL.dw * MOL.sh / MOL.sw, cx = 540, cy = MOL.dy + dh / 2, w = MOL.dw * k, h = dh * k, X = cx - w / 2, Y = cy - h / 2;
  x.save(); x.shadowColor = "rgba(11,27,63,.28)"; x.shadowBlur = 40; x.shadowOffsetY = 16; x.fillStyle = "#fff"; x.beginPath(); x.roundRect(X - 18, Y - 18, w + 36, h + 36, 56); x.fill(); x.restore();
  x.save(); x.beginPath(); x.roundRect(X, Y, w, h, 42); x.clip(); video(x, v, MOL.sx, MOL.sy, MOL.sw, MOL.sh, X, Y, w); x.restore();
  x.strokeStyle = "#2F55D4"; x.lineWidth = 4; x.beginPath(); x.roundRect(X - 18, Y - 18, w + 36, h + 36, 56); x.stroke(); };
const fundoClaro = x => { const P = PAL.claro, g = x.createLinearGradient(0, 0, 0, A); g.addColorStop(0, P.bg1); g.addColorStop(1, P.bg2); x.fillStyle = g; x.fillRect(0, 0, L, A);
  x.fillStyle = "rgba(47,85,212,.06)"; x.beginPath(); x.arc(980, 180, 260, 0, 7); x.fill(); x.beginPath(); x.arc(80, 1750, 220, 0, 7); x.fill(); };
M.moldura = (x, v, t) => { const P = PAL.claro, [i, c, tl] = cena(t); fundoClaro(x); moldura(x, v);
  x.globalAlpha = ease(tl / .3) * sair(c, tl); x.fillStyle = P.chip; umaLinha(x, caixaAlta(c.rotulo), 800, 26, 90, 92, 900, "center"); x.globalAlpha = 1;
  texto(x, c, tl, CABE.moldura);
  logo(x, false, 540 - 130, 1640, 260); if(c.tipo === "cta"){ const e = ease((tl - .9) / .4); x.font = F(800, 34); const w = x.measureText("Fale conosco").width + 54; pilula(x, "Fale conosco", 540 - w / 2, 1760, P.cta, "#fff", 34, e * sair(c, tl)); }
  legal(x, P.sec, 1868); };
CABE.moldura = {x:90, y:140, w:900, px:62, max:4, min:44, cor:PAL.claro.texto, hi:PAL.claro.destaque, align:"center", caps:true, lh:1.08};
AB.moldura = (x, v, t) => { const P = PAL.claro, ab = CFG.abertura; fundoClaro(x); const k = back((t - 0.1) / 0.6); if(k > 0.01) moldura(x, v, k);
  x.globalAlpha = ease((t - 0.55) / 0.35); x.fillStyle = P.texto; umaLinha(x, caixaAlta(ab.titulo), 900, 70, 70, 190, 940, "center");
  x.fillStyle = P.chip; umaLinha(x, ab.apoio, 700, 44, 70, 290, 940, "center"); x.globalAlpha = 1;
  logo(x, false, 540 - 130, 1640, 260, ease((t - 0.8) / 0.4)); };

// ---- 3. CARTÃO (azul elétrico): a gravação no alto (do cabelo à legenda); o cartão branco com o texto embaixo
const fundoEletrico = (x, y0) => { const P = PAL.eletrico, g = x.createLinearGradient(0, y0, 0, A); g.addColorStop(0, rg(P.bg1, 0)); g.addColorStop(.12, rg(P.bg1, .96)); g.addColorStop(1, P.bg2); x.fillStyle = g; x.fillRect(0, y0, L, A - y0); };
const topoEletrico = x => { const g = x.createLinearGradient(0, 0, 0, 240); g.addColorStop(0, rg(PAL.eletrico.bg1, .75)); g.addColorStop(1, rg(PAL.eletrico.bg1, 0)); x.fillStyle = g; x.fillRect(0, 0, L, 240); };
M.cartao = (x, v, t) => { const P = PAL.eletrico, [i, c, tl] = cena(t); x.fillStyle = P.bg1; x.fillRect(0, 0, L, A); x.drawImage(v, 0, -SOBE, L, A);
  fundoEletrico(x, 1300); topoEletrico(x); logo(x, true, 1000 - 180, 60, 180);
  const e = ease((tl - 0.05) / 0.35), Y = 1380 + 40 * (1 - e); x.globalAlpha = sair(c, tl) * e; x.fillStyle = "#fff"; x.beginPath(); x.roundRect(60, Y, 960, 450, 40); x.fill(); x.globalAlpha = 1;
  pilula(x, c.rotulo, 100, Y + 36, P.chip, "#fff", 26, e * sair(c, tl), 880);
  const r = texto(x, c, tl, {...CABE.cartao, y:Y + 112});
  if(c.tipo === "cta") cta(x, c, tl, 100, Math.min(r.y + 10, Y + 360), P.chip, "#fff");
  else if(c.apoio){ x.globalAlpha = ease((tl - .8) / .4) * sair(c, tl); x.fillStyle = "#3A4863"; umaLinha(x, c.apoio, 600, 28, 100, Math.min(r.y + 14, Y + 392), 880); x.globalAlpha = 1; }
  legal(x, P.sec, 1868); };
CABE.cartao = {x:100, y:1492, w:880, px:56, max:3, min:42, cor:"#0B1B3F", hi:PAL.eletrico.chip, caps:true, lh:1.08};
AB.cartao = (x, v, t) => { const P = PAL.eletrico, ab = CFG.abertura, sh = t < 0.7 ? 14 * Math.sin(t * 70) * (0.7 - t) : 0; x.fillStyle = P.bg1; x.fillRect(0, 0, L, A);
  x.drawImage(v, sh, -SOBE, L, A); fundoEletrico(x, 1300); x.fillStyle = rg(P.bg1, 0.55 * (1 - ease((t - 0.8) / 0.6))); x.fillRect(0, 0, L, 1300);
  const k = 1 + 1.4 * (1 - ease(t / 0.3)), px = caber(x, caixaAlta(ab.titulo), 900, 150, 980, 60); x.save(); x.translate(540, 1560); x.scale(k, k); x.globalAlpha = Math.min(1, t / 0.15);
  x.font = F(900, px); x.fillStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(caixaAlta(ab.titulo), 0, 0); x.restore();
  x.globalAlpha = ease((t - 0.5) / 0.3); x.fillStyle = P.destaque; umaLinha(x, ab.apoio, 700, 44, 40, 1700, 1000, "center"); x.globalAlpha = 1;
  topoEletrico(x); logo(x, true, 1000 - 180, 60, 180);
  if(t > 1.45){ x.globalAlpha = (t - 1.45) / 0.15 * 0.7; x.fillStyle = "#fff"; x.fillRect(0, 0, L, A); x.globalAlpha = 1; } };

// ---- 4. CARTÃO ESCURO: o texto num cartão escuro no alto; a gravação num painel (do cabelo à legenda) embaixo
const PAI = {sx:100, sy:520, sw:880, sh:1140, dx:100, dy:520, dw:880};
const fundoEscuro = (x, t) => { x.fillStyle = "#05070D"; x.fillRect(0, 0, L, A); x.strokeStyle = "rgba(79,209,255,.07)"; x.lineWidth = 2;
  for(let k = 0; k < A; k += 60){ x.beginPath(); x.moveTo(0, k + (t * 20) % 60); x.lineTo(L, k + (t * 20) % 60); x.stroke(); } };
const painel = (x, v) => { const h = PAI.dw * PAI.sh / PAI.sw; x.save(); x.beginPath(); x.roundRect(PAI.dx, PAI.dy, PAI.dw, h, 36); x.clip(); video(x, v, PAI.sx, PAI.sy, PAI.sw, PAI.sh, PAI.dx, PAI.dy, PAI.dw); x.restore();
  x.strokeStyle = NEON; x.lineWidth = 4; x.beginPath(); x.roundRect(PAI.dx, PAI.dy, PAI.dw, h, 36); x.stroke(); };
M["cartao-escuro"] = (x, v, t) => { const [i, c, tl] = cena(t); fundoEscuro(x, t); painel(x, v);
  const e = ease(tl / .3); x.fillStyle = "#0E1424"; x.beginPath(); x.roundRect(60, 70, 960, 410, 30); x.fill(); x.fillStyle = NEON; x.fillRect(60, 110, 8 * e, 330);
  x.globalAlpha = e * sair(c, tl); x.fillStyle = NEON; umaLinha(x, caixaAlta(c.rotulo), 800, 26, 100, 104, 880); x.globalAlpha = 1;
  const r = texto(x, c, tl, CABE["cartao-escuro"]);
  cta(x, c, tl, 100, Math.min(r.y + 6, 390), NEON, "#05070D"); logo(x, true, 540 - 120, 1700, 240); legal(x, "#8FA3C7", 1868); };
CABE["cartao-escuro"] = {x:100, y:152, w:880, px:58, max:4, min:42, cor:"#fff", hi:NEON, lh:1.08};
AB["cartao-escuro"] = (x, v, t) => { const ab = CFG.abertura; fundoEscuro(x, t); painel(x, v);
  for(let k = 0; k < 6; k++){ const e = ease((t - 0.15 - k * 0.07) / 0.45), w = 180; x.fillStyle = k % 2 ? "#0E1424" : "#05070D"; x.fillRect(k * w, (k % 2 ? -1 : 1) * A * e, w, A); }
  const f = ease((t - 0.6) / 0.35); x.globalAlpha = f; x.fillStyle = "#0E1424"; x.beginPath(); x.roundRect(60, 70, 960, 410, 30); x.fill();
  x.fillStyle = "#fff"; umaLinha(x, ab.titulo, 900, 74, 100, 150, 880); x.fillStyle = NEON; umaLinha(x, ab.apoio, 900, 74, 100, 240, 880); x.globalAlpha = 1;
  logo(x, true, 540 - 120, 1700, 240, f); };

// ---- 5. LISTA COM ÍCONES (claro): a gravação no alto; o painel branco com o texto e 3 ícones embaixo
const icone = (x, k, X, Y, r, cor) => { x.fillStyle = cor; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); x.strokeStyle = "#fff"; x.lineWidth = 7; x.lineCap = "round"; x.lineJoin = "round"; x.beginPath();
  if(k === 0){ x.rect(X - r * .5, Y - r * .35, r, r * .7); x.moveTo(X - r * .5, Y - r * .35); x.lineTo(X, Y + r * .05); x.lineTo(X + r * .5, Y - r * .35); }        // envelope
  else if(k === 1){ x.arc(X, Y, r * .48, 0, 7); x.moveTo(X, Y); x.lineTo(X, Y - r * .3); x.moveTo(X, Y); x.lineTo(X + r * .22, Y + r * .12); }                       // relógio
  else { x.moveTo(X - r * .4, Y); x.lineTo(X - r * .1, Y + r * .3); x.lineTo(X + r * .42, Y - r * .3); }                                                       // ok
  x.stroke(); };
const CORES_ICONE = () => [PAL.claro.chip, "#E2A400", "#1F9D61"];
M.lista = (x, v, t) => { const P = PAL.claro, [i, c, tl] = cena(t); x.fillStyle = "#000"; x.fillRect(0, 0, L, A); x.drawImage(v, 0, -SOBE, L, A);
  const g = x.createLinearGradient(0, 0, 0, 230); g.addColorStop(0, "rgba(4,24,56,.7)"); g.addColorStop(1, "rgba(4,24,56,0)"); x.fillStyle = g; x.fillRect(0, 0, L, 230);
  logo(x, true, 1000 - 170, 54, 170); pilula(x, c.rotulo, 80, 58, P.chip, "#fff", 26, ease(tl / .3) * sair(c, tl), 700);
  x.fillStyle = "#fff"; x.beginPath(); x.roundRect(0, 1360, L, 600, [44, 44, 0, 0]); x.fill();
  const r = texto(x, c, tl, CABE.lista), y0 = Math.max(r.y + 34, 1600), itens = Array.isArray(c.itens) && c.itens.length === 3 ? c.itens : [];
  itens.forEach((rot, k) => { const e = back((tl - 0.6 - k * 0.25) / 0.4), X = 200 + k * 340; if(e <= 0) return; x.save(); x.globalAlpha = Math.min(1, e) * sair(c, tl); x.translate(X, y0 + 56); x.scale(e, e); icone(x, k, 0, 0, 56, CORES_ICONE()[k]); x.restore();
    x.globalAlpha = Math.min(1, e) * sair(c, tl); x.fillStyle = P.texto; umaLinha(x, rot, 700, 30, X - 160, y0 + 128, 320, "center"); x.globalAlpha = 1; });
  if(c.tipo === "cta"){ const e = ease((tl - 1.6) / .4); x.globalAlpha = e; x.font = F(800, 30); x.fillStyle = P.chip; x.textAlign = "center"; x.fillText("Fale conosco", 540, 1814); x.textAlign = "left"; x.globalAlpha = 1; }
  legal(x, P.sec, 1868); };
CABE.lista = {x:80, y:1400, w:920, px:56, max:3, min:42, cor:PAL.claro.texto, hi:PAL.claro.destaque, lh:1.08};
AB.lista = (x, v, t) => { const P = PAL.claro, ab = CFG.abertura, b = 24 * (1 - ease((t - 0.1) / 0.9)); x.fillStyle = "#000"; x.fillRect(0, 0, L, A);
  x.filter = `blur(${b}px)`; x.drawImage(v, 0, -SOBE, L, A); x.filter = "none";
  const e = ease((t - 0.2) / 0.5); x.fillStyle = "#fff"; x.beginPath(); x.roundRect(0, 1360 + 560 * (1 - e), L, 600, [44, 44, 0, 0]); x.fill();
  x.globalAlpha = ease((t - 0.6) / 0.4); x.fillStyle = P.texto; umaLinha(x, ab.titulo, 900, 60, 80, 1420, 920); x.fillStyle = P.chip; umaLinha(x, ab.apoio, 700, 40, 80, 1510, 920); x.globalAlpha = 1;
  [0, 1, 2].forEach(k => { const f = back((t - 0.8 - k * 0.12) / 0.35); if(f > 0){ x.save(); x.translate(200 + k * 340, 1660); x.scale(f, f); icone(x, k, 0, 0, 50, CORES_ICONE()[k]); x.restore(); } });
  logo(x, true, 1000 - 170, 54, 170); };

// ---- 6. PLANTÃO (telejornal, aprovado com a tarja EMBAIXO da legenda): a gravação sobe; a tarja e a manchete logo abaixo da legenda
const aoVivo = (x, t, alfa = 1) => { x.globalAlpha = alfa; x.fillStyle = VERMELHO; x.beginPath(); x.roundRect(70, 56, 230, 60, 30); x.fill(); x.fillStyle = "#fff"; x.globalAlpha = alfa * (0.5 + 0.5 * Math.sin(t * 6)); x.beginPath(); x.arc(104, 86, 12, 0, 7); x.fill();
  x.globalAlpha = alfa; x.font = F(900, 30); x.textBaseline = "middle"; x.fillText("AO VIVO", 126, 88); x.textBaseline = "top"; x.globalAlpha = 1; logo(x, true, 1010 - 200, 52, 200, alfa); };
const telejornal = (x, c, tl, Y, px, maxL) => { const sai = sair(c, tl), et = ease(tl / 0.35), tag = caixaAlta(c.rotulo); x.font = F(900, 30); const tw = tag ? x.measureText(tag).width + 100 : 0;
  x.globalAlpha = sai; if(tag){ x.fillStyle = VERMELHO; x.fillRect(0, Y, Math.min(1040, tw) * et, 58); if(et > 0.6){ x.fillStyle = "#fff"; x.textBaseline = "middle"; umaLinha(x, tag, 900, 30, 64, Y + 30, 940); x.textBaseline = "top"; x.beginPath(); x.arc(36, Y + 29, 9, 0, 7); x.fill(); } }
  const {ls, px:p2} = arranjo(x, c.texto, {w:940, px, max:maxL, min:34, peso:800}), ch = 30 + Math.min(ls.length, maxL) * p2 * 1.16, ec = ease((tl - 0.1) / 0.3);
  x.fillStyle = "#fff"; x.fillRect(0, Y + 58, L * ec, ch); x.globalAlpha = 1;
  texto(x, c, tl, {...CABE.plantao, y:Y + 58 + 16}); return Y + 58 + ch; };
const ticker = (x, c, t, Y) => { x.fillStyle = "#0D2B63"; x.fillRect(0, Y, L, 58); const s0 = c.apoio || CFG.abertura.titulo || ""; if(!s0) return;
  x.font = F(700, 28); x.fillStyle = "#fff"; x.save(); x.beginPath(); x.rect(0, Y, L, 58); x.clip();
  const s = s0 + "   ·   ", w = x.measureText(s).width; x.fillText(s.repeat(Math.ceil(2200 / w) + 1), 30 - (t * 140) % w, Y + 15); x.restore(); };
M.plantao = (x, v, t) => { const [i, c, tl] = cena(t); x.fillStyle = "#041838"; x.fillRect(0, 0, L, A); x.drawImage(v, 0, -SOBE, L, A);
  let g = x.createLinearGradient(0, 0, 0, 200); g.addColorStop(0, "rgba(4,24,56,.75)"); g.addColorStop(1, "rgba(4,24,56,0)"); x.fillStyle = g; x.fillRect(0, 0, L, 200);
  g = x.createLinearGradient(0, 1320, 0, A); g.addColorStop(0, "rgba(4,24,56,0)"); g.addColorStop(.1, "rgba(4,24,56,.95)"); g.addColorStop(1, "#041838"); x.fillStyle = g; x.fillRect(0, 1320, L, 600);
  aoVivo(x, t); const y = telejornal(x, c, tl, 1376, 44, 3), yT = Math.max(y + 22, 1670); ticker(x, c, t, yT);
  if(CFG.fonte){ x.fillStyle = "#C7D3EE"; umaLinha(x, "Fonte: " + CFG.fonte, 600, 26, 64, yT + 74, c.tipo === "cta" ? 600 : 950); }
  cta(x, c, tl, 700, yT + 64, VERMELHO, "#fff"); legal(x, "#C7D3EE", 1872); };
CABE.plantao = {x:64, y:1450, w:940, px:44, max:3, min:34, cor:"#0B1B3F", hi:VERMELHO, peso:800, lh:1.16};
const abPlantao = (x, t) => { x.fillStyle = "rgba(0,0,0,.12)"; for(let y = 0; y < A; y += 6) x.fillRect(0, y, L, 2);
  if(t < 0.36){ const r = RUIDO.getContext("2d"), d = r.createImageData(180, 320); let s = 7 + Math.floor(t * 1000);
    for(let k = 0; k < d.data.length; k += 4){ s = (s * 1103515245 + 12345) & 0x7fffffff; const q = s % 255; d.data[k] = d.data[k + 1] = d.data[k + 2] = q; d.data[k + 3] = 255; }
    r.putImageData(d, 0, 0); x.globalAlpha = t < 0.24 ? 1 : (0.36 - t) / 0.12; x.imageSmoothingEnabled = false; x.drawImage(RUIDO, 0, 0, L, A); x.imageSmoothingEnabled = true; x.globalAlpha = 1; } };
AB.plantao = (x, v, t) => { const ab = CFG.abertura; x.fillStyle = "#041838"; x.fillRect(0, 0, L, A); x.drawImage(v, 0, -SOBE, L, A); x.fillStyle = "rgba(4,24,56,.35)"; x.fillRect(0, 0, L, A); abPlantao(x, t);
  const e = ease((t - 0.3) / 0.3); x.fillStyle = VERMELHO; x.fillRect(0, 1400, L * e, 170);
  if(e > 0.5){ x.globalAlpha = (e - 0.5) / 0.5; x.font = F(900, 120); x.fillStyle = "#fff"; x.textAlign = "center"; x.fillText("PLANTÃO", 540, 1424); x.textAlign = "left"; x.globalAlpha = 1; }
  aoVivo(x, t, ease((t - 0.55) / 0.25)); const eh = ease((t - 0.8) / 0.35); x.globalAlpha = eh; x.fillStyle = "#fff"; x.fillRect(0, 1600, L * eh, 100); x.fillStyle = "#0B1B3F"; umaLinha(x, ab.titulo, 800, 42, 50, 1630, 980); x.globalAlpha = 1;
  if(t > 1.45){ x.globalAlpha = (t - 1.45) / 0.15; x.fillStyle = "#fff"; x.fillRect(0, 0, L, A); x.globalAlpha = 1; } };

// ---- 7. JANELA (festivo): a gravação numa janela grande (do cabelo à legenda) com a borda que pulsa com a voz
const JAN = {sx:60, sy:500, sw:960, sh:1160, dx:60, dy:84, dw:960};
const fundoV = (x, t) => { const P = PAL.festivo, g = x.createLinearGradient(0, 0, L, A); g.addColorStop(0, P.bg1); g.addColorStop(1, P.bg2); x.fillStyle = g; x.fillRect(0, 0, L, A);
  x.strokeStyle = "rgba(255,255,255,.06)"; x.lineWidth = 40; for(let k = 0; k < 5; k++){ const o = (t * 120 + k * 420) % 2700 - 400; x.beginPath(); x.moveTo(-100, o); x.lineTo(1180, o - 500); x.stroke(); } };
const janela = (x, v, nivel) => { const J = JAN, h = J.dw * J.sh / J.sw, p = 8 + 18 * nivel; x.fillStyle = "rgba(255,212,92," + (0.3 + 0.55 * nivel) + ")"; x.beginPath(); x.roundRect(J.dx - p, J.dy - p, J.dw + 2 * p, h + 2 * p, 44 + p); x.fill();
  x.save(); x.beginPath(); x.roundRect(J.dx, J.dy, J.dw, h, 44); x.clip(); video(x, v, J.sx, J.sy, J.sw, J.sh, J.dx, J.dy, J.dw); x.restore(); x.strokeStyle = "#fff"; x.lineWidth = 8; x.beginPath(); x.roundRect(J.dx, J.dy, J.dw, h, 44); x.stroke(); return h; };
M.janela = (x, v, t, nivel) => { const P = PAL.festivo, [i, c, tl] = cena(t); fundoV(x, t); const h = janela(x, v, nivel || 0);
  pilula(x, "Artecon explica", JAN.dx + 36, JAN.dy - 30, P.chip, P.chipTxt, 30);
  const r = texto(x, c, tl, {...CABE.janela, y:JAN.dy + h + 50});
  if(c.tipo === "cta"){ const e = ease((tl - .9) / .4); x.font = F(800, 34); const w = x.measureText("Fale conosco").width + 54; pilula(x, "Fale conosco", 540 - w / 2, r.y + 10, "#fff", P.ctaTxt, 34, e * sair(c, tl)); }
  logo(x, true, 540 - 100, 1730, 200); legal(x, "#FFE3E3", 1868); };
CABE.janela = {x:70, y:1294, w:940, px:60, max:3, min:44, cor:"#fff", hi:PAL.festivo.destaque, align:"center", caps:true, pop:true, lh:1.1};
AB.janela = (x, v, t) => { const P = PAL.festivo, ab = CFG.abertura; fundoV(x, t); const ep = back(t / 0.45), em = ease((t - 0.85) / 0.55), H = JAN.dw * JAN.sh / JAN.sw, r0 = 250 * ep, cx0 = 540, cy0 = JAN.dy + 330;
  const X = cx0 - r0 + (JAN.dx - (cx0 - r0)) * em, Y = cy0 - r0 + (JAN.dy - (cy0 - r0)) * em, W = 2 * r0 + (JAN.dw - 2 * r0) * em, Hh = 2 * r0 + (H - 2 * r0) * em, R = r0 + (44 - r0) * em;
  if(r0 > 1){ x.fillStyle = "rgba(255,212,92,.6)"; x.beginPath(); x.roundRect(X - 14, Y - 14, W + 28, Hh + 28, R + 14); x.fill();
    x.save(); x.beginPath(); x.roundRect(X, Y, W, Hh, R); x.clip(); video(x, v, JAN.sx, JAN.sy, JAN.sw, JAN.sh, JAN.dx, JAN.dy, JAN.dw); x.restore();
    x.strokeStyle = "#fff"; x.lineWidth = 8; x.beginPath(); x.roundRect(X, Y, W, Hh, R); x.stroke(); }
  const et = back((t - 0.3) / 0.35), tt = caixaAlta(ab.titulo); if(et > 0){ const px = caber(x, tt, 900, 104, 980, 48); x.save(); x.translate(540, 1430); x.scale(et, et); x.textAlign = "center"; x.textBaseline = "middle"; x.font = F(900, px); x.fillStyle = P.destaque; x.fillText(tt, 0, 0); x.restore(); }
  x.globalAlpha = ease((t - 0.6) / 0.3); x.fillStyle = "#fff"; umaLinha(x, ab.apoio, 800, 52, 40, 1520, 1000, "center"); x.globalAlpha = 1;
  logo(x, true, 540 - 100, 1730, 200, ease((t - 0.8) / 0.4)); };

/* ================================================================== a interface */
// as cenas sem tempo (a prévia da tela): divididas por igual na duração
function dividir(cs, dur){ const n = cs.length; return cs.map((c, k) => ({...c, ini:dur * k / n, fim:dur * (k + 1) / n})); }

function iniciar(o){
  if(!o || !MODELOS.includes(o.modelo)) throw new Error("modelo desconhecido");
  const cs = (Array.isArray(o.cenas) ? o.cenas : []).map(c => ({tipo:"cena", texto:String(c.texto || "").trim(), destaque:String(c.destaque || "").trim(),
    rotulo:String(c.rotulo || "").trim(), apoio:String(c.apoio || "").trim(), itens:Array.isArray(c.itens) ? c.itens.map(String) : [],
    ini:+c.ini || 0, fim:+c.fim || 0}));
  if(!cs.length) throw new Error("sem cenas");
  // o gancho do corretor (opcional): nos primeiros segundos, no lugar do texto do molde (nunca sobre o rosto)
  if(o.gancho && o.gancho.texto && +o.gancho.fim > 0){ const g = +o.gancho.fim;
    cs[0].ini = Math.max(cs[0].ini, g); cs.unshift({tipo:"gancho", texto:String(o.gancho.texto).trim(), destaque:"", rotulo:cs[0].rotulo, apoio:cs[0].apoio, itens:[], ini:0, fim:g}); }
  cs[0].ini = 0;
  for(let k = 1; k < cs.length; k++) cs[k].ini = cs[k - 1].fim;
  const ult = cs[cs.length - 1]; ult.fim = Math.max(ult.fim, ult.ini + 0.5); ult.ultima = true;
  if(o.final === "molde") ult.tipo = "cta";
  CENAS = cs;
  CFG = {modelo:o.modelo, camera:o.camera !== false, final:o.final === "molde" ? "molde" : "cartela",
         abertura:{titulo:String(o.abertura?.titulo || "").trim(), apoio:String(o.abertura?.apoio || "").trim()},
         fonte:String(o.fonte || "").trim(), legal:String(o.legal || "").trim(), logoBranco:o.logoBranco || null, logoCor:o.logoCor || null};
  KF = quadrosChave(cs);
  return conferir();
}
// cada cena cabe no lugar do texto do modelo (na letra mínima, no máximo de linhas)? O robô para com a lista das que não cabem.
function conferir(){
  const x = C.getContext("2d"); ini(x); const o = CABE[CFG.modelo], nao = [];
  CENAS.forEach((c, k) => { if(c.tipo === "gancho") return; if(!arranjo(x, o.caps ? caixaAlta(c.texto) : c.texto, o).cabe) nao.push(k + 1 - (CENAS[0].tipo === "gancho" ? 1 : 0)); });
  const g = CENAS[0].tipo === "gancho" && !arranjo(x, o.caps ? caixaAlta(CENAS[0].texto) : CENAS[0].texto, o).cabe;
  return {cabem:!nao.length && !g, naoCabem:nao, ganchoNaoCabe:g};
}
function abertura(img, t){ const x = C.getContext("2d"); ini(x); AB[CFG.modelo](x, img, Math.max(0, Math.min(ABERTURA_S, t))); ini(x); return C; }
function quadro(img, t, nivel){ const x = C.getContext("2d"); ini(x); M[CFG.modelo](x, camera(img, t, CFG.camera), t, nivel || 0); ini(x); return C; }

raiz.MOLDE_REEL = {MODELOS, NOMES, PAL, ABERTURA_S, iniciar, abertura, quadro, dividir, zoomEm:t => zoomEm(t), cenas:() => CENAS.map(c => ({...c})),
                   canvas:C, versao:"0.164.0"};
})(typeof window !== "undefined" ? window : globalThis);
