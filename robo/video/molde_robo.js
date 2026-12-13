// Radar Artecon — corretor de vídeo (v0.164.0): o lado do ROBÔ na página do molde (molde_pagina.html). Arquivo à parte (não inline):
// a CSP da página só deixa rodar scripts da própria origem falsa, servidos pela interceptação do navegador.py.
"use strict";
const carregar = src => new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error("imagem")); i.src = src; });
window.ROBO = {
  // as fontes e os logotipos antes do primeiro quadro (sem isso, o canvas cairia na fonte do sistema)
  async iniciar(o){
    await Promise.all([500, 600, 700, 800, 900].map(w => document.fonts.load(`${w} 40px Montserrat`, "ÁÉÍÓÚÃÕÇ aà")));
    await Promise.all([500, 700].map(w => document.fonts.load(`${w} 40px "DM Sans"`)));
    const [cor, branco] = await Promise.all([carregar("/logo-cor.png"), carregar("/logo-branco.png")]);
    const r = MOLDE_REEL.iniciar({...o, logoCor:cor, logoBranco:branco});
    return {...r, fonte:document.fonts.check("800 40px Montserrat"), cenas:MOLDE_REEL.cenas().map(c => [c.tipo, +c.ini.toFixed(3), +c.fim.toFixed(3)])};
  },
  // um quadro: "a" = a abertura (o quadro n parado, t de 0 a 1,6 s), "m" = a fala (t = o tempo da fala) — devolve o JPEG (dataURL)
  async quadro(tipo, n, t, nivel, q){
    const img = await carregar("/q/" + n + ".jpg");
    const c = tipo === "a" ? MOLDE_REEL.abertura(img, t) : MOLDE_REEL.quadro(img, t, nivel);
    return c.toDataURL("image/jpeg", q);
  }
};
