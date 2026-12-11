/* Radar Artecon — o Story animado (v0.146.0; v0.147.0: os moldes na Imagem 4:5 e no Carrossel, o reel animado do roteiro e o som).
   Os 24 moldes de Story (1080 × 1920, 9:16) desenhados no navegador, em canvas, com a animação do texto (palavra por palavra, máquina
   de escrever, linhas deslizando, cortina, tudo junto), as 5 paletas e as faixas que o Instagram cobre (250 px no topo, 340 px na
   base). Na peça da Pauta de formato "story": a galeria dos moldes, os campos, a prévia animada, as conferências (zona segura, texto
   que coube, identificação legal com o CRC, publicidade contábil, números só com fonte nas Informações conferidas, termo de imagem e
   tempo de leitura) e o download do vídeo (MP4 ou WebM, gravado do próprio desenho) e da imagem (PNG). A configuração do Story vai na
   peça (radar_pauta_pecas.story, sql/radar-stories-v0.146.0.sql) pelo Salvar de sempre.
   Fotos: só as do acervo da Artecon (radar_fotos_acervo), inteiras, numa moldura; nenhuma foto sai do Radar para serviço externo e nada
   altera o rosto de ninguém. A publicação automática nos Stories (Instagram e Facebook) fica para uma próxima versão.
   v0.147.0: "Criar Story desta notícia" (o conteúdo aprovado vira um Story de hoje, já montado); o "Estilo da arte" da Imagem 4:5 e do
   Carrossel (um dos 24 moldes, parado, em 1080 × 1350, com a faixa legal: vai pela aprovação e pela agenda de sempre); o reel animado
   (as cenas do roteiro, sem gravar) e o som do Story e do reel: a música feita no navegador (WebAudio) e a narração pela função
   radar-voz (a voz neural do Azure; só o texto das falas sai do Radar).
   STORY_MOTOR é o desenho (sem tela, sem banco); STORY é o que a tela registra (ações), como PAUTA e VIDEO. */
"use strict";
const STORY_VERSAO = "0.162.1";

/* ================================================================== o motor: paletas, animações, utilidades de desenho e os 24 moldes */
const STORY_MOTOR = (() => {
  const W=1080,H=1920,ZT=250,ZB=1580;
  const C={tel:"",end1:"",end2:"",legal:""};          // o contato e a linha legal: vêm da peça (configurar) a cada desenho
  const IMG={},IMGF={};          // IMG: as imagens do desenho (logo, fotos); IMGF: a pessoa com a base esfumada
  const PAL={
    marinho:{nome:"Marinho Artecon",uso:"padrão institucional",bg1:"#041838",bg2:"#0D2B63",texto:"#FFFFFF",sec:"#C7D3EE",destaque:"#6A88FF",chip:"#3D5AFE",chipTxt:"#FFFFFF",cta:"#3D5AFE",ctaTxt:"#FFFFFF",escuro:true,base:"#041838"},
    eletrico:{nome:"Azul elétrico",uso:"o tom das referências",bg1:"#0A1545",bg2:"#2E46E6",texto:"#FFFFFF",sec:"#DDE4FF",destaque:"#AFC0FF",chip:"#3D5AFE",chipTxt:"#FFFFFF",cta:"#FFFFFF",ctaTxt:"#1D2FB8",escuro:true,base:"#0A1545"},
    claro:{nome:"Claro institucional",uso:"orientações leves e fotos claras",bg1:"#F4F7FD",bg2:"#DCE5F7",texto:"#0B1B3F",sec:"#3A4863",destaque:"#2F55D4",chip:"#2F55D4",chipTxt:"#FFFFFF",cta:"#0B1B3F",ctaTxt:"#FFFFFF",escuro:false,base:"#FFFFFF"},
    premium:{nome:"Premium dourado",uso:"a identidade da capa dos reels",bg1:"#011F48",bg2:"#0A3462",texto:"#FFFFFF",sec:"#E9DDBF",destaque:"#E0AC45",chip:"#E0AC45",chipTxt:"#011F48",cta:"#E0AC45",ctaTxt:"#011F48",escuro:true,base:"#011F48"},
    festivo:{nome:"Festivo vermelho",uso:"datas comemorativas",bg1:"#7E0D12",bg2:"#C8161D",texto:"#FFFFFF",sec:"#FFE3E3",destaque:"#FFD45C",chip:"#FFD45C",chipTxt:"#5A0A0D",cta:"#FFFFFF",ctaTxt:"#B3141A",escuro:true,base:"#9E1016"}
  };
  const ANIM={palavra:"Palavra por palavra",maquina:"Máquina de escrever",deslizar:"Linhas deslizando",cortina:"Cortina",junto:"Tudo junto, suave",
    faixa:"Faixa que varre",pulo:"Pulo",subir:"Linha por linha subindo",marca:"Marca-texto",desfoque:"Desfoque para nítido",letra:"Letra por letra",embaralhar:"Embaralhar"};
  const TERMOS=/gr[áa]tis|gratuit|de gra[çc]a|sem custo|brindes?|sorteio|promo[çc][ãa]o|desconto|ganhe|b[ôo]nus|garantid|o melhor|a melhor|menor pre[çc]o|imperd[íi]vel/i;

  /* ---------------- utilidades de desenho ---------------- */
  function rgba(hex,a){const h=hex.replace("#","");const n=parseInt(h.length===3?h.split("").map(c=>c+c).join(""):h,16);return `rgba(${n>>16&255},${n>>8&255},${n&255},${a})`;}
  function ease(x){x=Math.max(0,Math.min(1,x));return 1-Math.pow(1-x,3);}
  function prog(t,s,d){return ease((t-s)/d);}
  function E(R,s,d){return prog(R.t,R.A==="junto"?s*0.4:s,d);}
  function setFont(cx,w,px,fam,it){cx.font=`${it?"italic ":""}${w} ${px}px ${fam==="Cookie"?"Cookie, cursive":(fam||"Montserrat")+", \"DM Sans\", Arial, sans-serif"}`;}
  function rr(cx,x,y,w,h,r){cx.beginPath();if(cx.roundRect)cx.roundRect(x,y,w,Math.max(0,h),Math.min(r,Math.max(0,h)/2));else cx.rect(x,y,w,h);}
  function band(cx,y0,y1,c0,c1){const g=cx.createLinearGradient(0,y0,0,y1);g.addColorStop(0,c0);g.addColorStop(1,c1);cx.fillStyle=g;cx.fillRect(0,y0,W,y1-y0);}
  function cover(cx,img,x,y,w,h,z=1,ax=.5,ay=.5){if(!img)return;const s=Math.max(w/img.naturalWidth,h/img.naturalHeight)*z;const iw=img.naturalWidth*s,ih=img.naturalHeight*s;cx.save();cx.beginPath();cx.rect(x,y,w,h);cx.clip();cx.drawImage(img,x+(w-iw)*ax,y+(h-ih)*ay,iw,ih);cx.restore();}
  function zoomOf(R){return R.d.zoom?1+0.08*Math.min(1,R.t/R.dur):1;}
  function person(R,key,cxp,bottom,h,start){const img=IMG[key];if(!img||key==="nenhuma")return;const e=E(R,start,0.8);if(e<=0)return;let w=h*img.naturalWidth/img.naturalHeight;if(w>1000){h=h*1000/w;w=1000;}cxp=Math.max(w/2+10,Math.min(W-w/2-10,cxp));const rente=bottom>=H-4;const src=(!rente&&IMGF[key])?IMGF[key]:img;R.cx.globalAlpha=e;R.cx.drawImage(src,cxp-w/2,bottom-h+(1-e)*50,w,h);R.cx.globalAlpha=1;(R.pessoas=R.pessoas||[]).push({key,x:cxp-w/2,w,rente});}

  function layout(cx,text,o){
    const px=o.px,weight=o.weight||800,fam=o.fam||"Montserrat",lh=o.lh||1.1;
    let s=String(text||"").trim();if(o.caps)s=s.toLocaleUpperCase("pt-BR");
    setFont(cx,weight,px,fam,o.italic);
    const ws=s.split(/\s+/).filter(Boolean),lines=[];let cur=[],wide=false;
    for(const w of ws){const test=[...cur,w].join(" ");if(cx.measureText(test).width>o.w&&cur.length){lines.push(cur);cur=[w];}else cur.push(w);if(cx.measureText(w).width>o.w)wide=true;}
    if(cur.length)lines.push(cur);
    const max=o.maxLines||99;let cut=false;if(lines.length>max){lines.length=max;cut=true;}
    const words=[];let ci=0,k=0;
    lines.forEach((ln,i)=>{const lw=cx.measureText(ln.join(" ")).width;const sx=o.align==="center"?o.x+(o.w-lw)/2:o.align==="right"?o.x+o.w-lw:o.x;let acc="";
      ln.forEach((w,j)=>{const x=sx+(j?cx.measureText(acc+" ").width:0);words.push({txt:w,x,y:o.y+i*px*lh,line:i,ci,k:k++});acc=acc?acc+" "+w:w;ci+=w.length+1;});});
    return {words,nl:lines.length,h:lines.length*px*lh,px,weight,fam,lh,x:o.x,y:o.y,w:o.w,cut,wide,chars:ci,italic:o.italic};
  }
  // v0.148.2: na lâmina do feed (OPC.folga), o texto que não cabe na letra mínima do Story ainda tenta letra menor (até 60% da mínima,
  // nunca abaixo de 36 px) e até 2 linhas a mais, na mesma altura da caixa, antes de sair cortado: o título da notícia é mais longo que
  // o de um Story
  const OPC={folga:false};
  function fit(cx,text,o,maxPx,minPx,maxLines,maxH){
    for(let px=maxPx;px>=minPx;px-=4){const L=layout(cx,text,{...o,px});if(L.nl<=maxLines&&L.h<=maxH+0.5&&!L.wide)return L;}
    if(OPC.folga){const piso=Math.max(36,Math.round(minPx*0.6));
      for(let px=minPx-2;px>=piso;px-=2){const L=layout(cx,text,{...o,px});if(L.nl<=maxLines+2&&L.h<=maxH+0.5&&!L.wide)return L;}}
    return layout(cx,text,{...o,px:minPx,maxLines});
  }
  function hiSet(L,hi){const set=new Set();if(!hi||!String(hi).trim())return set;const n=s=>s.toLocaleLowerCase("pt-BR");const joined=n(L.words.map(w=>w.txt).join(" "));const h=n(String(hi).trim().replace(/\s+/g," "));const i=joined.indexOf(h);if(i<0)return set;const j=i+h.length;L.words.forEach(w=>{if(w.ci<j&&w.ci+w.txt.length>i)set.add(w.k);});return set;}
  // v0.158.0: mais 8 animações do texto — as dos vídeos de modelo (faixa que varre, pulo, linha por linha subindo) e as da pesquisa
  // (marca-texto, desfoque, letra por letra, embaralhar); o último quadro de todas é o texto parado, igual
  const LETRA=0.024,EMB=0.45;
  function tEnd(L,start,step,A){if(A==="maquina")return start+L.chars*0.028;if(A==="deslizar")return start+L.nl*0.16+0.35;if(A==="cortina")return start+L.nl*0.18+0.35;if(A==="junto")return start+0.3;
    if(A==="subir")return start+L.nl*0.16+0.5;if(A==="faixa")return start+L.nl*0.24+0.7;if(A==="letra")return start+L.chars*LETRA+0.3;if(A==="embaralhar")return start+L.words.length*step+EMB+0.1;
    if(A==="pulo")return start+L.words.length*step+0.45;if(A==="desfoque")return start+L.words.length*step+0.5;if(A==="marca")return start+L.words.length*step+0.25+0.55;return start+L.words.length*step+0.25;}
  const saltar=x=>{x=Math.max(0,Math.min(1,x));const c=1.70158;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2);};
  const BAGUNCA="ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
  function embaralhado(txt,n,seed){let o="";for(let j=0;j<txt.length;j++){const ch=txt[j];if(j<n||!/[\p{L}]/u.test(ch)){o+=ch;continue;}let k=(seed*31+j*17)%BAGUNCA.length;const c=BAGUNCA[k];o+=ch===ch.toLocaleUpperCase("pt-BR")?c.toUpperCase():c.toLowerCase();}return o;}
  function linhasDe(cx,L){const ls=[];for(const w of L.words){const x1=w.x+cx.measureText(w.txt).width;const l=ls[w.line]||(ls[w.line]={x0:w.x,x1,y:w.y});l.x0=Math.min(l.x0,w.x);l.x1=Math.max(l.x1,x1);}return ls;}
  function drawText(R,L,o){
    const {cx,t,A}=R;const start=o.start||0,step=o.step||0.09;
    setFont(cx,L.weight,L.px,L.fam,L.italic);cx.textBaseline="top";cx.textAlign="left";
    if(o.shadow){cx.shadowColor="rgba(0,0,0,.35)";cx.shadowBlur=18;cx.shadowOffsetY=4;}
    const hs=hiSet(L,o.hi);
    if(A==="marca"&&o.hi!==undefined){const m=prog(t,start+L.words.length*step+0.25,0.55);if(m>0){const alvo=hs.size?L.words.filter(w=>hs.has(w.k)):L.words.filter(w=>w.line===L.nl-1);const ls=linhasDe(cx,{words:alvo});
      cx.save();cx.shadowColor="transparent";cx.fillStyle=rgba("#FFD43B",0.55);ls.forEach(l=>{if(!l)return;const w=(l.x1-l.x0+16)*m;cx.beginPath();cx.moveTo(l.x0-8,l.y+L.px*0.5);cx.lineTo(l.x0-8+w,l.y+L.px*0.46);cx.lineTo(l.x0-8+w,l.y+L.px*1.02);cx.lineTo(l.x0-8,l.y+L.px*1.0);cx.closePath();cx.fill();});cx.restore();}}
    if(A==="faixa"){const ls=linhasDe(cx,L),cor=o.faixa||R.P.destaque;
      ls.forEach((l,i)=>{if(!l)return;const p=Math.max(0,Math.min(1,(t-(start+i*0.24))/0.7));if(p<=0)return;const lw=l.x1-l.x0+24,x0=l.x0-12,y=l.y-L.px*0.12,h=L.px*1.22;
        const ini=x0+lw*ease(Math.max(0,p*2-1)),fim=x0+lw*ease(Math.min(1,p*2));
        cx.save();cx.beginPath();cx.rect(p>=1?x0-40:x0,y-L.px*0.4,p>=1?lw+80:ini-x0,h+L.px*0.7);cx.clip();for(const w of L.words)if(w.line===i){cx.fillStyle=hs.has(w.k)?o.hiColor:o.color;cx.fillText(w.txt,w.x,w.y);}cx.restore();
        if(fim>ini){const sh=cx.shadowColor;cx.shadowColor="transparent";cx.fillStyle=cor;cx.fillRect(ini,y,fim-ini,h);cx.shadowColor=sh;}});}
    else for(const w of L.words){
      let a=1,dx=0,dy=0,txt=w.txt;const col=hs.has(w.k)?o.hiColor:o.color;
      if(A==="maquina"){const n=Math.floor((t-start)/0.028)-w.ci;if(n<=0)continue;txt=w.txt.slice(0,n);}
      else if(A==="deslizar"){const e=prog(t,start+w.line*0.16,0.5);if(e<=0)continue;a=e;dx=-(1-e)*90;}
      else if(A==="cortina"){const e=prog(t,start+w.line*0.18,0.5);if(e<=0)continue;cx.save();cx.beginPath();cx.rect(w.x-8,w.y-L.px*0.15,cx.measureText(w.txt).width+16,L.px*1.3);cx.clip();cx.fillStyle=col;cx.fillText(txt,w.x,w.y+(1-e)*L.px*1.25);cx.restore();continue;}
      else if(A==="junto"){a=prog(t,start*0.4,0.6);if(a<=0)continue;}
      else if(A==="subir"){const e=prog(t,start+w.line*0.16,0.5);if(e<=0)continue;a=Math.min(1,e*1.4);dy=(1-e)*L.px*0.9;}
      else if(A==="pulo"){const x=(t-(start+w.k*step))/0.45;if(x<=0)continue;const k=saltar(x),ww=cx.measureText(w.txt).width;cx.save();cx.globalAlpha=Math.min(1,x*3);cx.translate(w.x+ww/2,w.y+L.px/2);cx.scale(k,k);cx.fillStyle=col;cx.fillText(txt,-ww/2,-L.px/2);cx.restore();continue;}
      else if(A==="desfoque"){const e=prog(t,start+w.k*step,0.5);if(e<=0)continue;a=e;if(e<1){cx.save();cx.filter=`blur(${((1-e)*L.px*0.22).toFixed(1)}px)`;cx.globalAlpha=a;cx.fillStyle=col;cx.fillText(txt,w.x,w.y);cx.restore();continue;}}
      else if(A==="letra"){const ini=start+w.ci*LETRA;if(t<ini)continue;if(t<ini+w.txt.length*LETRA+0.3){let x=w.x;cx.fillStyle=col;for(let j=0;j<w.txt.length;j++){const e=prog(t,ini+j*LETRA,0.3),ch=w.txt[j];if(e>0){cx.globalAlpha=e;cx.fillText(ch,x,w.y+(1-e)*L.px*0.45);}x+=cx.measureText(w.txt.slice(0,j+1)).width-cx.measureText(w.txt.slice(0,j)).width;}cx.globalAlpha=1;continue;}}
      else if(A==="embaralhar"){const ini=start+w.k*step;if(t<ini)continue;const f=(t-ini)/EMB;a=Math.min(1,f*4);if(f<1)txt=embaralhado(w.txt,Math.floor(f*w.txt.length),Math.floor(t*24)+w.ci);}
      else{const e=prog(t,start+w.k*step,0.4);if(e<=0)continue;a=e;dy=(1-e)*L.px*0.35;}
      cx.globalAlpha=a;cx.fillStyle=col;cx.fillText(txt,w.x+dx,w.y+dy);
    }
    cx.globalAlpha=1;cx.shadowColor="transparent";cx.shadowBlur=0;cx.shadowOffsetY=0;
    const end=tEnd(L,start,step,A);R.fim=Math.max(R.fim||0,end);
    if(o.name&&L.words.length){R.boxes.push({name:o.name,x:L.x,y:L.y,w:L.w,h:L.h});if(L.cut||L.wide)R.cortes.push(o.name);}
    return end;
  }
  // v0.158.0: os itens, o botão e o contato digitados, como nos vídeos de modelo (no "Tudo junto, suave", aparecem inteiros)
  const DIG=0.02;
  function digitado(R,s,txt){txt=String(txt||"");if(R.A==="junto")return txt;R.fim=Math.max(R.fim||0,s+txt.length*DIG);const n=Math.floor((R.t-s)/DIG);return n>=txt.length?txt:txt.slice(0,Math.max(0,n));}
  function digW(R,s,w,L){if(R.A==="junto")return w.txt;R.fim=Math.max(R.fim||0,s+L.chars*DIG);const n=Math.floor((R.t-s)/DIG)-w.ci;return n>=w.txt.length?w.txt:w.txt.slice(0,Math.max(0,n));}
  function logo(R,x,y,w,start,variante){const v=variante||(R.P.escuro?"branco":"cor");const img=v==="branco"?IMG.logoBranco:IMG.logoCor;if(!img)return 0;const h=w*img.naturalHeight/img.naturalWidth;const e=E(R,start,0.5);R.cx.globalAlpha=e;R.cx.drawImage(img,x,y,w,h);R.cx.globalAlpha=1;R.boxes.push({name:"Logo",x,y,w,h});return h;}
  function icone(cx,tipo,x,y,r,bg){cx.fillStyle=bg;cx.beginPath();cx.arc(x,y,r,0,Math.PI*2);cx.fill();cx.fillStyle="#fff";cx.strokeStyle="#fff";
    if(tipo==="tel"){cx.lineWidth=4;cx.beginPath();cx.arc(x,y-1,r*0.5,0,Math.PI*2);cx.stroke();cx.beginPath();cx.moveTo(x-r*0.42,y+r*0.3);cx.lineTo(x-r*0.55,y+r*0.62);cx.lineTo(x-r*0.18,y+r*0.48);cx.fill();cx.beginPath();cx.arc(x,y-1,r*0.2,Math.PI*0.6,Math.PI*1.6);cx.lineWidth=5;cx.stroke();}
    else{cx.beginPath();cx.arc(x,y-r*0.16,r*0.4,Math.PI,0);cx.lineTo(x,y+r*0.58);cx.closePath();cx.fill();cx.fillStyle=bg;cx.beginPath();cx.arc(x,y-r*0.16,r*0.16,0,Math.PI*2);cx.fill();}}
  function contato(R,x,y,start,txtEscuro){if(R.d.contato===false)return;const {cx,P}=R;const e=E(R,start,0.5);const cor=txtEscuro?"#0B1B3F":P.texto;cx.globalAlpha=e;cx.textBaseline="top";
    icone(cx,"tel",x+26,y+30,26,P.chip==="#FFD45C"?"#B3141A":P.chip);setFont(cx,500,22);cx.fillStyle=cor;cx.fillText("Entre em contato",x+66,y+6);setFont(cx,700,28);cx.fillText(digitado(R,start+0.25,C.tel),x+66,y+32);
    icone(cx,"pin",x+26,y+104,26,P.chip==="#FFD45C"?"#B3141A":P.chip);cx.fillStyle=cor;setFont(cx,500,23);cx.fillText(digitado(R,start+0.45,C.end1),x+66,y+82);cx.fillText(digitado(R,start+0.45+String(C.end1).length*DIG,C.end2),x+66,y+110);
    cx.globalAlpha=1;R.boxes.push({name:"Contato",x,y,w:330,h:140});}
  function legal(R,y,cor,align="center",x=90){if(R.d.legal===false)return;const {cx}=R;const e=E(R,1.6,0.6);setFont(cx,500,22);cx.textBaseline="top";const tw=cx.measureText(C.legal).width;const sx=align==="center"?(W-tw)/2:x;cx.globalAlpha=e*0.95;cx.fillStyle=cor;cx.fillText(C.legal,sx,y);cx.globalAlpha=1;R.boxes.push({name:"Identificação legal",x:sx,y,w:tw,h:26});R.temLegal=true;}
  function cta(R,x,y,w,h,start){const txt=R.d.cta;if(!txt||txt==="nenhum")return;const {cx,P}=R;const e=E(R,start,0.55);if(e<=0){R.boxes.push({name:"Botão",x,y,w,h});return;}const dx=(1-e)*120;cx.globalAlpha=e;cx.fillStyle=P.cta;rr(cx,x+dx,y,w,h,h/2);cx.fill();setFont(cx,800,30);cx.fillStyle=P.ctaTxt;cx.textBaseline="middle";cx.fillText(digitado(R,start+0.25,txt.toLocaleUpperCase("pt-BR")),x+dx+38,y+h/2+2,w-120);
    const ax=x+dx+w-48,ay=y+h/2;cx.strokeStyle=P.ctaTxt;cx.lineWidth=6;cx.lineCap="round";cx.lineJoin="round";cx.beginPath();cx.moveTo(ax-30,ay);cx.lineTo(ax,ay);cx.moveTo(ax-13,ay-13);cx.lineTo(ax,ay);cx.lineTo(ax-13,ay+13);cx.stroke();
    cx.globalAlpha=1;cx.textBaseline="top";R.boxes.push({name:"Botão",x,y,w,h});}
  function chips(R,items,y,start,max){const {cx,P,t}=R;let yy=y,end=start;const h=62;
    items.slice(0,max||3).forEach((it,i)=>{setFont(cx,600,29);const s=start+i*0.22;const tw=Math.min(cx.measureText(it).width,880);const w=tw+48;const x=(W-w)/2;const e=E(R,s,0.45);
      if(e>0){cx.fillStyle=P.chip;cx.globalAlpha=Math.min(1,e*1.5);rr(cx,x,yy,w*e,h,10);cx.fill();cx.globalAlpha=1;let txt=it;if(R.A!=="junto"){const n=Math.floor((t-s-0.1)/0.012);txt=it.slice(0,Math.max(0,n));}
        cx.save();cx.beginPath();cx.rect(x,yy,w*e,h);cx.clip();setFont(cx,600,29);cx.fillStyle=P.chipTxt;cx.textBaseline="middle";cx.fillText(txt,x+24,yy+h/2+1,880);cx.restore();cx.textBaseline="top";}
      R.boxes.push({name:"Itens",x,y:yy,w,h});if(cx.measureText(it).width>880)R.cortes.push("Itens");end=s+0.1+it.length*0.012;yy+=h+20;});
    R.fim=Math.max(R.fim||0,end);return yy;}
  function linhas(s){return String(s||"").split("\n").map(x=>x.trim()).filter(Boolean);}
  function neve(R){const {cx,t}=R;cx.fillStyle="#FFFFFF";for(let i=0;i<70;i++){const sx=(i*137.5)%W,sp=60+(i*53)%90,r=3+(i*7)%7;const y=((i*211)%H+t*sp)%H;const x=sx+Math.sin(t*1.2+i)*18;cx.globalAlpha=0.45+((i*13)%50)/100;cx.beginPath();cx.arc(x,y,r,0,Math.PI*2);cx.fill();}cx.globalAlpha=1;}
  function estrela(cx,x,y,s){cx.beginPath();cx.moveTo(x,y-s*2);cx.quadraticCurveTo(x,y,x+s*2,y);cx.quadraticCurveTo(x,y,x,y+s*2);cx.quadraticCurveTo(x,y,x-s*2,y);cx.quadraticCurveTo(x,y,x,y-s*2);cx.fill();}
  function brilhos(R){const {cx,t}=R;cx.fillStyle="#FFE7A3";for(let i=0;i<34;i++){const x=(i*173+40)%W,y=900+((i*97)%640);const a=0.5+0.5*Math.sin(t*3+i*1.7);cx.globalAlpha=a*0.9;estrela(cx,x,y,5+(i%4)*4);}cx.globalAlpha=1;}

  /* ---------------- moldes ---------------- */
  const MOLDES=[
   {id:"pessoa",nome:"Pessoa em destaque",grupo:"ref",uso:"Prazo ou orientação curta com uma pessoa da equipe ao centro.",
    campos:["titulo","destaque","apoio","pessoa","contato","zoom"],
    padrao:{paleta:"claro",anim:"palavra",dur:5,caps:true,legal:true,titulo:"2ª parcela do 13º salário e encargos",destaque:"",apoio:"Atenção ao prazo de dezembro e ao impacto no caixa da empresa.",pessoa:"pessoa1",contato:true,zoom:true,cta:"nenhum"},
    ia:[{titulo:"13º salário: a 2ª parcela vence em 18/12",destaque:"18/12",apoio:"O dia 20 cai num domingo: programe o caixa para antecipar o pagamento."},{titulo:"Dezembro pede caixa para o 13º",destaque:"13º",apoio:"Parcela, encargos e férias coletivas chegam juntos no fim do ano."}],
    draw(R){const {cx,d,P}=R;
     cx.fillStyle=P.base;cx.fillRect(0,0,W,H);
     cx.globalAlpha=E(R,0,0.6);cover(cx,IMG.escritorio,0,0,W,H,zoomOf(R));cx.globalAlpha=1;
     band(cx,0,H,rgba(P.base,P.escuro?0.78:0.4),rgba(P.base,P.escuro?0.5:0.08));
     const L=fit(cx,d.titulo,{x:90,y:290,w:900,align:"center",weight:800,caps:d.caps,lh:1.06},100,60,3,330);
     const A=fit(cx,d.apoio,{x:110,y:290+L.h+22,w:860,align:"center",weight:500,lh:1.25},36,28,2,100);
     person(R,d.pessoa,540,1690,Math.min(1000,1690-(290+L.h+22+A.h+30)),0.5);
     band(cx,1270,1600,rgba(P.base,0),rgba(P.base,0.97));cx.fillStyle=P.base;cx.fillRect(0,1600,W,H-1600);
     const e=drawText(R,L,{color:P.texto,hi:d.destaque,hiColor:P.destaque,start:0.3,name:"Título"});
     drawText(R,A,{color:P.sec,start:e,step:0.05,name:"Apoio"});
     contato(R,90,1400,1.4,!P.escuro);logo(R,770,1408,220,1.5);legal(R,1552,P.sec);}},
   {id:"dupla",nome:"Dupla com chamada",grupo:"ref",uso:"O Story que acompanha um post do feed, com “Leia no feed”.",
    campos:["titulo","destaque","apoio","pessoa","cta"],
    padrao:{paleta:"marinho",anim:"palavra",dur:5,caps:true,legal:true,titulo:"Encerramento do ano na empresa",destaque:"do ano na empresa",apoio:"O que revisar antes da virada para começar o próximo ciclo com clareza.",pessoa:"duplaA",cta:"Leia no feed"},
    ia:[{titulo:"Fechamento contábil sem correria",destaque:"sem correria",apoio:"Documentos, estoque e contas a receber: o que separar ainda em dezembro."},{titulo:"Sua empresa pronta para 2027",destaque:"para 2027",apoio:"Os pontos que valem uma conversa com a contabilidade antes de janeiro."}],
    draw(R){const {cx,d,P}=R;
     band(cx,0,H,P.bg1,P.bg2);
     const g=cx.createRadialGradient(540,1150,50,540,1150,720);g.addColorStop(0,rgba(P.destaque,0.3));g.addColorStop(1,rgba(P.destaque,0));cx.fillStyle=g;cx.fillRect(0,0,W,H);
     const ei=E(R,0.5,0.9);cx.save();cx.globalAlpha=0.15*ei;cx.translate(560,1170);cx.scale(0.9+0.1*ei,0.9+0.1*ei);cx.strokeStyle="#FFFFFF";cx.lineWidth=34;cx.lineCap="round";cx.lineJoin="round";cx.beginPath();cx.arc(0,0,300,Math.PI*0.15,Math.PI*1.85);cx.stroke();cx.beginPath();cx.moveTo(-120,-10);cx.lineTo(-20,90);cx.lineTo(200,-170);cx.stroke();cx.restore();
     const L=fit(cx,d.titulo,{x:70,y:400,w:940,align:"center",weight:900,caps:d.caps,lh:1.02},116,64,4,400);
     const A=fit(cx,d.apoio,{x:110,y:400+L.h+20,w:860,align:"center",weight:500,lh:1.22},38,28,2,100);
     person(R,d.pessoa,540,1920,Math.min(1010,1920-(400+L.h+20+A.h+10)),0.6);
     band(cx,1380,1920,rgba(P.bg1,0),rgba(P.bg1,0.92));
     logo(R,90,262,200,0.2);
     const e=drawText(R,L,{color:P.texto,hi:d.destaque,hiColor:P.destaque,start:0.25,name:"Título",step:0.11});
     drawText(R,A,{color:P.sec,start:e,step:0.05,name:"Apoio"});
     cta(R,560,1430,430,96,1.6);legal(R,1552,P.sec);}},
   {id:"lista",nome:"Lista",grupo:"ref",uso:"Até 3 pontos curtos: o que a lei exige, o que separar, o que muda.",
    campos:["titulo","destaque","apoio","itens","pessoa","contato"],
    padrao:{paleta:"eletrico",anim:"palavra",dur:5,caps:true,legal:true,titulo:"Férias coletivas no fim de ano",destaque:"",apoio:"O que a lei exige antes de paralisar a operação da sua empresa:",itens:"Comunicação prévia ao órgão trabalhista e ao sindicato\nPagamento antecipado com acréscimo de um terço\nRegras para quem tem menos de um ano de casa",pessoa:"duplaB",contato:true},
    ia:[{titulo:"Antes de fechar para as férias",apoio:"Três cuidados para não ter surpresa na folha de janeiro:",itens:"Aviso com 15 dias de antecedência\nFérias e terço pagos antes do início\nProporcionais para os mais novos"}],
    draw(R){const {cx,d,P}=R;
     const g=cx.createLinearGradient(0,0,0,H);g.addColorStop(0,P.bg1);g.addColorStop(0.55,P.bg2);g.addColorStop(1,P.bg1);cx.fillStyle=g;cx.fillRect(0,0,W,H);
     const L=fit(cx,d.titulo,{x:70,y:290,w:940,align:"center",weight:900,caps:d.caps,lh:1.04},96,60,2,210);
     const A=fit(cx,d.apoio,{x:110,y:290+L.h+14,w:860,align:"center",weight:500,lh:1.22},36,28,2,92);
     const its=linhas(d.itens);const yChips=290+L.h+14+A.h+36;const fimChips=yChips+Math.min(3,its.length)*82;
     person(R,d.pessoa,540,1680,Math.min(820,1680-fimChips-10),0.5);
     band(cx,1320,1430,"rgba(255,255,255,0)","rgba(255,255,255,1)");cx.fillStyle="#FFFFFF";cx.fillRect(0,1430,W,H-1430);cx.fillStyle=P.chip;cx.fillRect(0,H-36,W,36);
     let e=drawText(R,L,{color:P.texto,hi:d.destaque,hiColor:P.destaque,start:0.2,name:"Título"});
     e=drawText(R,A,{color:P.sec,start:e,step:0.05,name:"Apoio"});
     chips(R,its,yChips,e,3);
     contato(R,90,1418,1.5,true);logo(R,770,1425,220,1.6,"cor");legal(R,1552,"#3A4863");}},
   {id:"cartao",nome:"Foto + cartão",grupo:"ref",uso:"Foto da equipe em destaque e um cartão com a mensagem embaixo.",
    campos:["titulo","destaque","apoio","pilula","zoom"],
    padrao:{paleta:"eletrico",anim:"palavra",dur:5,caps:true,legal:true,titulo:"Não comece 2027 com a tabela de preços defasada",destaque:"",apoio:"O enquadramento tributário escolhido agora define sua margem no próximo ano.",pilula:"Impacto real dos tributos na formação de preço",zoom:true},
    ia:[{titulo:"Preço de 2027 se calcula agora",apoio:"CBS, regime e margem: revise antes de enviar propostas.",pilula:"Formação de preço com a reforma"}],
    draw(R){const {cx,d,P}=R;
     const g=cx.createLinearGradient(0,1000,0,H);g.addColorStop(0,P.escuro?P.bg2:"#C9D5F2");g.addColorStop(1,P.escuro?P.bg1:"#EEF2FB");cx.fillStyle=g;cx.fillRect(0,0,W,H);
     cover(cx,IMG.fotoDupla,0,0,W,1240,zoomOf(R),0.5,0.3);
     band(cx,980,1240,rgba(P.escuro?P.bg2:"#C9D5F2",0),rgba(P.escuro?P.bg2:"#C9D5F2",1));
     const v=1-E(R,0,0.9);if(v>0){cx.fillStyle=rgba(P.chip,0.75*v);cx.fillRect(0,0,W,H);}
     logo(R,790,262,200,1.4,"cor");
     const x=120,cw=840,card=P.escuro?P.bg1:"#0B1B3F",hi=P.escuro?P.destaque:"#9FB3FF";
     const L0=fit(cx,d.titulo,{x:x+50,y:0,w:cw-100,align:"center",weight:800,caps:d.caps,lh:1.08},60,40,3,200);
     const A0=fit(cx,d.apoio,{x:x+60,y:0,w:cw-120,align:"center",weight:500,lh:1.25},31,24,2,80);
     const y=Math.min(1120,1572-(64+L0.h+16+A0.h+26+64+22+30+26));
     const L=fit(cx,d.titulo,{x:x+50,y:y+64,w:cw-100,align:"center",weight:800,caps:d.caps,lh:1.08},60,40,3,200);
     const A=fit(cx,d.apoio,{x:x+60,y:y+64+L.h+16,w:cw-120,align:"center",weight:500,lh:1.25},31,24,2,80);
     const py=y+64+L.h+16+A.h+26,hc=py+64+22+30+26-y;
     const ec=E(R,0.5,0.6);cx.fillStyle=rgba(card,0.97);rr(cx,x,y,cw,hc*ec,30);cx.fill();
     R.boxes.push({name:"Cartão",x,y,w:cw,h:hc});
     const eb=E(R,0.9,0.4);cx.globalAlpha=eb;cx.fillStyle=P.chip;cx.beginPath();cx.arc(x+cw-44,y,46,0,Math.PI*2);cx.fill();setFont(cx,900,44);cx.fillStyle=P.chipTxt;cx.textBaseline="middle";cx.textAlign="center";cx.fillText("%",x+cw-44,y+2);cx.textAlign="left";cx.textBaseline="top";cx.globalAlpha=1;
     if(ec>0.85){let e=drawText(R,L,{color:"#FFFFFF",hi:d.destaque,hiColor:hi,start:0.8,name:"Título"});e=drawText(R,A,{color:"#D5DDF0",start:e,step:0.05,name:"Apoio"});
      const ep=E(R,e,0.4);if(ep>0&&d.pilula){cx.globalAlpha=ep;cx.fillStyle="#E9EDF7";rr(cx,x+70,py,cw-140,64,32);cx.fill();cx.strokeStyle="#0B1B3F";cx.lineWidth=4;cx.lineCap="round";cx.beginPath();cx.moveTo(x+104,py+32);cx.lineTo(x+136,py+32);cx.moveTo(x+124,py+21);cx.lineTo(x+136,py+32);cx.lineTo(x+124,py+43);cx.stroke();
       const n=R.A==="junto"?999:Math.floor((R.t-e)/0.014);setFont(cx,600,25);cx.fillStyle="#0B1B3F";cx.textBaseline="middle";cx.fillText(d.pilula.slice(0,Math.max(0,n)),x+156,py+33,cw-260);cx.textBaseline="top";cx.globalAlpha=1;R.fim=Math.max(R.fim||0,e+d.pilula.length*0.014);}
      if(R.d.legal!==false){setFont(cx,500,21);const tw=cx.measureText(C.legal).width;cx.globalAlpha=E(R,1.6,0.6);cx.fillStyle="#B9C5E2";cx.fillText(C.legal,(W-tw)/2,py+64+22);cx.globalAlpha=1;R.boxes.push({name:"Identificação legal",x:(W-tw)/2,y:py+86,w:tw,h:26});R.temLegal=true;}}
     else R.boxes.push({name:"Título",x:x+50,y:y+64,w:cw-100,h:L.h});}},
   {id:"data",nome:"Data comemorativa",grupo:"ref",uso:"Avisos institucionais: recesso, horário especial, feriados.",
    campos:["titulo","destaque","apoio","saudacao","cta","efeito"],
    padrao:{paleta:"claro",anim:"palavra",dur:5,caps:false,legal:true,titulo:"Expediente de final de ano",destaque:"",apoio:"Confira os dias de atendimento e recesso da Artecon.",saudacao:"Boas festas!",cta:"Leia no feed",efeito:true},
    ia:[{titulo:"Horário especial de fim de ano",apoio:"Veja quando a equipe atende entre o Natal e o Ano-Novo.",saudacao:"Feliz Natal!"}],
    draw(R){const {cx,d,P}=R;
     cx.fillStyle=P.base;cx.fillRect(0,0,W,H);
     cx.globalAlpha=E(R,0,0.6);cover(cx,IMG.natal,0,0,W,H,zoomOf(R));cx.globalAlpha=1;
     if(P.escuro)band(cx,0,H,rgba(P.bg1,0.8),rgba(P.bg1,0.3));else band(cx,0,1100,"rgba(255,255,255,.38)","rgba(255,255,255,0)");
     if(d.efeito)neve(R);
     const L=fit(cx,d.titulo,{x:90,y:300,w:780,align:"left",weight:800,caps:d.caps,lh:1.05},96,60,3,320);
     const A=fit(cx,d.apoio,{x:90,y:300+L.h+26,w:720,align:"left",weight:500,lh:1.25},36,28,3,140);
     let e=drawText(R,L,{color:P.texto,hi:d.destaque,hiColor:P.destaque,start:0.3,name:"Título"});
     e=drawText(R,A,{color:P.sec,start:e,step:0.05,name:"Apoio"});
     let y=300+L.h+26+A.h+30;
     if(d.cta&&d.cta!=="nenhum"){const ec=E(R,e,0.5);setFont(cx,600,34);cx.globalAlpha=ec;cx.fillStyle=P.texto;cx.fillText(d.cta+".",90,y);cx.globalAlpha=1;R.boxes.push({name:"Botão",x:90,y,w:400,h:40});y+=72;}
     if(d.saudacao){const es=E(R,e+0.25,0.7);setFont(cx,400,120,"Cookie");cx.save();cx.globalAlpha=es;cx.fillStyle=P.texto;cx.translate(90,y+(1-es)*24);cx.rotate(-0.05);cx.fillText(d.saudacao,0,0);cx.restore();R.boxes.push({name:"Saudação",x:90,y,w:cx.measureText(d.saudacao).width,h:130});y+=150;R.fim=Math.max(R.fim||0,e+0.95);}
     const lh=logo(R,90,y,200,e+0.4);legal(R,y+lh+18,P.sec,"left");}},
   {id:"festiva",nome:"Equipe festiva",grupo:"ref",uso:"Datas especiais com a foto do grupo: Natal, aniversário do escritório.",
    campos:["titulo","apoio","efeito","zoom"],
    padrao:{paleta:"festivo",anim:"palavra",dur:5,caps:false,legal:true,titulo:"Boas Festas",apoio:"Gratidão pela confiança construída ao longo do ano.",efeito:true,zoom:true},
    ia:[{titulo:"Feliz 2027",apoio:"Obrigado por mais um ano de parceria. Seguimos juntos."}],
    draw(R){const {cx,d,P}=R;
     const g=cx.createLinearGradient(0,0,0,H);g.addColorStop(0,P.bg1);g.addColorStop(0.5,P.bg2);g.addColorStop(1,P.bg1);cx.fillStyle=g;cx.fillRect(0,0,W,H);
     cover(cx,IMG.fotoGrupo,0,130,W,840,zoomOf(R),0.5,0.3);
     band(cx,130,270,P.bg1,rgba(P.bg1,0));band(cx,740,975,rgba(P.bg2,0),P.bg2);
     const v=1-E(R,0,0.8);if(v>0){cx.fillStyle=rgba(P.bg2,0.85*v);cx.fillRect(0,130,W,845);}
     if(d.efeito)brilhos(R);
     const L=fit(cx,d.titulo,{x:80,y:985,w:920,align:"center",weight:400,fam:"Cookie",lh:0.9,caps:false},250,64,4,400);
     const A=fit(cx,d.apoio,{x:120,y:985+L.h+18,w:840,align:"center",weight:500,lh:1.25},36,28,2,92);
     const e=drawText(R,L,{color:P.texto,start:0.6,step:0.28,name:"Título",shadow:P.escuro});
     drawText(R,A,{color:P.sec,start:e,step:0.05,name:"Apoio"});
     logo(R,(W-230)/2,1412,230,1.4);legal(R,1552,P.sec);}},

   {id:"prazo",nome:"Prazo em contagem",grupo:"novo",uso:"Vencimentos da agenda do Radar: a data grande, quantos dias faltam e o ajuste do dia útil.",
    campos:["titulo","dia","mes","semana","faltam","apoio","cta"],
    padrao:{paleta:"marinho",anim:"palavra",dur:5,caps:false,legal:true,titulo:"2ª parcela do 13º salário",dia:"18",mes:"DEZ",semana:"sexta-feira",faltam:"16",apoio:"O dia 20 cai num domingo: o pagamento antecipa para sexta, 18/12.",cta:"Leia no feed"},
    ia:[{titulo:"DAS do Simples Nacional",dia:"21",mes:"DEZ",semana:"segunda-feira",faltam:"19",apoio:"O dia 20 cai num domingo: o vencimento passa para segunda, 21/12."}],
    draw(R){const {cx,d,P,t}=R;
     band(cx,0,H,P.bg1,P.bg2);
     cx.fillStyle=rgba(P.texto,0.05);for(let i=0;i<12;i++)for(let j=0;j<20;j++){cx.beginPath();cx.arc(60+i*90,60+j*96,4,0,Math.PI*2);cx.fill();}
     const ep=E(R,0.1,0.4);cx.globalAlpha=ep;cx.fillStyle="#FFC83D";rr(cx,90,280,170,58,29);cx.fill();setFont(cx,900,26);cx.fillStyle="#2A1C00";cx.textBaseline="middle";cx.fillText("PRAZO",120,310);cx.textBaseline="top";cx.globalAlpha=1;R.boxes.push({name:"Rótulo",x:90,y:280,w:170,h:58});
     const L=fit(cx,d.titulo,{x:90,y:372,w:900,align:"left",weight:800,caps:d.caps,lh:1.08},74,48,2,170);
     const e=drawText(R,L,{color:P.texto,start:0.25,name:"Título"});
     const cy=Math.max(860,372+L.h+290),r=250;
     cx.lineWidth=28;cx.lineCap="round";cx.strokeStyle=rgba(P.texto,0.14);cx.beginPath();cx.arc(540,cy,r,0,Math.PI*2);cx.stroke();
     const falt=Math.max(0,Math.min(30,parseInt(d.faltam)||0)),fr=(30-falt)/30*E(R,0.5,1.2);
     if(fr>0){cx.strokeStyle="#FFC83D";cx.beginPath();cx.arc(540,cy,r,-Math.PI/2,-Math.PI/2+Math.PI*2*fr);cx.stroke();}
     const dia=parseInt(d.dia)||0,ed=E(R,0.5,1.0),nd=Math.max(1,Math.round(dia*ed));
     cx.globalAlpha=Math.min(1,ed*2);cx.textAlign="center";cx.textBaseline="middle";setFont(cx,900,230);cx.fillStyle=P.texto;cx.fillText(isNaN(dia)||!dia?d.dia:String(nd),540,cy-40);
     setFont(cx,800,70);cx.fillStyle="#FFC83D";cx.fillText(d.mes||"",540,cy+108);setFont(cx,500,34);cx.fillStyle=P.sec;cx.fillText(d.semana||"",540,cy+170);
     cx.globalAlpha=1;R.boxes.push({name:"Data",x:290,y:cy-r,w:500,h:2*r});
     const ef=E(R,1.2,0.5);const nf=Math.round(falt*E(R,1.2,0.9));const tf=`Faltam ${nf} dias`;setFont(cx,800,34);const wf=cx.measureText(`Faltam ${falt} dias`).width+64;cx.globalAlpha=ef;cx.fillStyle=rgba(P.texto,0.12);rr(cx,540-wf/2,cy+r+40,wf,70,35);cx.fill();cx.fillStyle=P.texto;cx.fillText(tf,540,cy+r+76);cx.globalAlpha=1;cx.textAlign="left";cx.textBaseline="top";R.boxes.push({name:"Contagem",x:540-wf/2,y:cy+r+40,w:wf,h:70});
     const A=fit(cx,d.apoio,{x:110,y:cy+r+140,w:860,align:"center",weight:500,lh:1.25},34,26,3,130);
     drawText(R,A,{color:P.sec,start:Math.max(e,1.3),step:0.05,name:"Apoio"});
     logo(R,90,1440,190,1.6);cta(R,560,1430,430,96,1.7);legal(R,1552,P.sec);}},
   {id:"numero",nome:"Número em destaque",grupo:"novo",uso:"Quando a notícia cabe num número: alíquota, limite, valor, quantidade.",
    campos:["eyebrow","numero","titulo","apoio","nota","pessoa","cta"],
    padrao:{paleta:"claro",anim:"palavra",dur:5,caps:false,legal:true,eyebrow:"Distribuição de lucros",numero:"10%",titulo:"de IR retido na fonte",apoio:"quando a mesma empresa paga mais de R$ 50 mil no mês à mesma pessoa física.",nota:"Lei 15.270/2025 · há exceções",pessoa:"pessoa1",cta:"Leia no feed"},
    ia:[{eyebrow:"Imposto de Renda",numero:"R$ 600 mil",titulo:"por ano de renda total",apoio:"é a faixa a partir da qual a pessoa física pode ter a tributação mínima.",nota:"Lei 15.270/2025 · alíquota de até 10%"}],
    draw(R){const {cx,d,P}=R;
     band(cx,0,H,P.bg1,P.bg2);
     setFont(cx,900,1300);cx.fillStyle=rgba(P.destaque,0.06);cx.textBaseline="top";cx.fillText("%",420,240);
     person(R,d.pessoa,830,1600,d.pessoa==="pessoa1"?720:560,0.6);
     band(cx,1360,1600,rgba(P.bg2,0),P.bg2);cx.fillStyle=P.bg2;cx.fillRect(0,1600,W,H-1600);
     logo(R,90,262,190,0.2);
     const ee=E(R,0.2,0.4);setFont(cx,800,30);cx.globalAlpha=ee;cx.fillStyle=P.destaque;try{cx.letterSpacing="4px";}catch(_){}cx.fillText((d.eyebrow||"").toLocaleUpperCase("pt-BR"),90,430);try{cx.letterSpacing="0px";}catch(_){}cx.globalAlpha=1;R.boxes.push({name:"Rótulo",x:90,y:430,w:700,h:34});
     const m=/^([^\d]*)([\d.,]+)(.*)$/.exec(d.numero||"");let px=380;setFont(cx,900,px);while(cx.measureText(d.numero||"").width>920&&px>120){px-=10;setFont(cx,900,px);}
     const en=E(R,0.5,0.9);let shown=d.numero||"";if(m){const alvo=parseFloat(m[2].replace(/\./g,"").replace(",","."));if(!isNaN(alvo)){const casas=(m[2].split(",")[1]||"").length;const v=alvo*en;let s=casas?v.toFixed(casas).replace(".",","):Math.round(v).toLocaleString("pt-BR");shown=m[1]+s+m[3];}}
     cx.globalAlpha=Math.min(1,en*2);cx.fillStyle=P.destaque;cx.fillText(shown,82,480);cx.globalAlpha=1;R.boxes.push({name:"Número",x:82,y:480,w:900,h:px*0.85});
     const y2=480+px*0.86+10;
     const L=fit(cx,d.titulo,{x:90,y:y2,w:520,align:"left",weight:800,caps:d.caps,lh:1.08},60,40,2,140);
     const e=drawText(R,L,{color:P.texto,start:0.9,name:"Título"});
     const A=fit(cx,d.apoio,{x:90,y:y2+L.h+18,w:500,align:"left",weight:500,lh:1.28},34,26,5,230);
     const e2=drawText(R,A,{color:P.sec,start:e,step:0.04,name:"Apoio"});
     if(d.nota){const en2=E(R,e2,0.4);setFont(cx,700,26);cx.globalAlpha=en2;cx.fillStyle=P.destaque;cx.fillText(d.nota,90,y2+L.h+18+A.h+24,520);cx.globalAlpha=1;R.boxes.push({name:"Nota",x:90,y:y2+L.h+18+A.h+24,w:520,h:30});}
     cta(R,90,1430,430,96,1.8);legal(R,1552,P.sec);}},
   {id:"pergunta",nome:"Pergunta e resposta",grupo:"novo",uso:"Dúvida real de cliente: a pergunta é digitada e a resposta aparece em seguida.",
    campos:["eyebrow","titulo","apoio","pessoa","cta"],
    padrao:{paleta:"eletrico",anim:"maquina",dur:7,caps:false,legal:true,eyebrow:"Pergunta de cliente",titulo:"Posso pagar contas pessoais pela conta da empresa?",apoio:"Não é o ideal. Separe as contas e faça as retiradas dos sócios com orientação contábil.",pessoa:"pessoa1",cta:"Leia no feed"},
    ia:[{titulo:"Só o saldo do banco não basta para a contabilidade?",apoio:"Não. O extrato completo mostra cada entrada e saída, e é ele que fecha a conta."}],
    draw(R){const {cx,d,P}=R;
     const g=cx.createLinearGradient(0,0,0,H);g.addColorStop(0,P.bg1);g.addColorStop(1,P.bg2);cx.fillStyle=g;cx.fillRect(0,0,W,H);
     person(R,d.pessoa,840,1700,d.pessoa==="pessoa1"?700:520,1.2);band(cx,1420,1700,rgba(P.bg2,0),P.bg2);cx.fillStyle=P.bg2;cx.fillRect(0,1700,W,H-1700);
     logo(R,800,262,190,0.2);
     const ee=E(R,0.1,0.4);setFont(cx,800,26);const we=cx.measureText((d.eyebrow||"").toLocaleUpperCase("pt-BR")).width+48;cx.globalAlpha=ee;cx.fillStyle="#FFFFFF";rr(cx,90,290,we,54,27);cx.fill();cx.fillStyle=P.bg1;cx.textBaseline="middle";cx.fillText((d.eyebrow||"").toLocaleUpperCase("pt-BR"),114,318);cx.textBaseline="top";cx.globalAlpha=1;R.boxes.push({name:"Rótulo",x:90,y:290,w:we,h:54});
     const L=fit(cx,d.titulo,{x:140,y:426,w:800,align:"left",weight:800,caps:d.caps,lh:1.12},62,42,4,290);
     const bh=L.h+96,eb=E(R,0.2,0.45);
     cx.globalAlpha=eb;cx.fillStyle="#FFFFFF";rr(cx,90,380,900,bh,36);cx.fill();cx.beginPath();cx.moveTo(170,380+bh-2);cx.lineTo(160,380+bh+56);cx.lineTo(250,380+bh-2);cx.fill();cx.globalAlpha=1;R.boxes.push({name:"Pergunta",x:90,y:380,w:900,h:bh});
     const qe=drawText(R,L,{color:"#0B1B3F",start:0.55,name:"Pergunta",step:0.08});
     const y2=380+bh+96;const A=fit(cx,d.apoio,{x:130,y:y2+82,w:560,align:"left",weight:600,lh:1.26},40,28,6,320);
     const ea=E(R,qe+0.4,0.55);const ch=A.h+124;
     if(ea>0){cx.save();cx.globalAlpha=ea;cx.translate(0,(1-ea)*60);cx.fillStyle=rgba(P.bg1,0.94);rr(cx,90,y2,640,ch,30);cx.fill();cx.strokeStyle=P.destaque;cx.lineWidth=3;cx.stroke();setFont(cx,800,26);cx.fillStyle=P.destaque;try{cx.letterSpacing="3px";}catch(_){}cx.fillText("RESPOSTA",130,y2+36);try{cx.letterSpacing="0px";}catch(_){}cx.restore();
      cx.save();cx.translate(0,(1-ea)*60);const RA={...R,A:R.A==="maquina"?"palavra":R.A};drawText(RA,A,{color:"#FFFFFF",start:qe+0.6,step:0.05});cx.restore();}
     R.boxes.push({name:"Resposta",x:90,y:y2,w:640,h:ch});if(A.cut)R.cortes.push("Resposta");R.fim=Math.max(R.fim||0,qe+0.6+A.words.length*0.05+0.3);
     cta(R,90,1440,420,92,qe+1.2);legal(R,1552,P.sec);}},
   {id:"mito",nome:"Mito ou verdade",grupo:"novo",uso:"Desfaz uma crença comum do empresário com um carimbo de veredito.",
    campos:["titulo","veredito","apoio"],
    padrao:{paleta:"claro",anim:"palavra",dur:6,caps:false,legal:true,titulo:"Vender muito é sinal de lucro.",veredito:"MITO",apoio:"Faturamento não é resultado: despesas, impostos e compromissos entram na conta antes de sobrar alguma coisa."},
    ia:[{titulo:"Pagar conta pessoal pela empresa pode gerar questionamento fiscal.",veredito:"VERDADE",apoio:"Misturar as contas confunde o resultado e pode virar problema numa fiscalização."}],
    draw(R){const {cx,d,P}=R;
     band(cx,0,H,P.bg1,P.bg2);setFont(cx,900,1100);cx.fillStyle=rgba(P.destaque,0.05);cx.textBaseline="top";cx.fillText("?",560,420);
     const LH=layout(cx,"Mito ou verdade?",{x:90,y:300,w:900,align:"center",weight:900,caps:true,px:64,lh:1});
     const e0=drawText(R,LH,{color:P.texto,hi:"verdade?",hiColor:P.destaque,start:0.1,name:"Título"});
     const L=fit(cx,"“"+(d.titulo||"")+"”",{x:150,y:470,w:780,align:"center",weight:800,caps:d.caps,lh:1.12},64,42,4,300);
     const hc=L.h+110,ec=E(R,0.3,0.5);cx.save();cx.globalAlpha=ec;cx.shadowColor="rgba(4,24,56,.18)";cx.shadowBlur=40;cx.shadowOffsetY=12;cx.fillStyle="#FFFFFF";rr(cx,90,415,900,hc,32);cx.fill();cx.restore();R.boxes.push({name:"Afirmação",x:90,y:415,w:900,h:hc});
     const e1=drawText(R,L,{color:"#0B1B3F",start:Math.max(e0,0.6),name:"Afirmação"});
     const ver=(d.veredito||"MITO").toUpperCase(),cor=ver==="VERDADE"?"#13795B":"#D62828";const sy=415+hc+170;
     const es=E(R,e1+0.3,0.45);if(es>0){cx.save();cx.globalAlpha=Math.min(1,es*1.4);cx.translate(540,sy);cx.rotate(-0.14);const sc=1+0.8*(1-es);cx.scale(sc,sc);setFont(cx,900,ver.length>5?130:170);const tw=cx.measureText(ver).width;cx.strokeStyle=cor;cx.lineWidth=14;rr(cx,-tw/2-40,-110,tw+80,220,26);cx.stroke();cx.fillStyle=cor;cx.textAlign="center";cx.textBaseline="middle";cx.fillText(ver,0,8);cx.restore();}
     R.boxes.push({name:"Veredito",x:240,y:sy-120,w:600,h:240});R.fim=Math.max(R.fim||0,e1+0.75);
     const A=fit(cx,d.apoio,{x:110,y:sy+170,w:860,align:"center",weight:500,lh:1.28},38,28,4,200);
     drawText(R,A,{color:P.sec,start:e1+0.8,step:0.04,name:"Explicação"});
     logo(R,(W-200)/2,1420,200,1.8);legal(R,1552,P.sec);}},
   {id:"especialista",nome:"Palavra do especialista",grupo:"novo",uso:"Uma orientação curta assinada por alguém da equipe, com nome e registro.",
    campos:["titulo","destaque","nome","cargo","pessoa"],
    padrao:{paleta:"premium",anim:"cortina",dur:6,caps:false,legal:true,titulo:"Antes de renovar contratos para 2027, revise custos e preços com a reforma tributária em mente.",destaque:"revise custos e preços",nome:"Nome da pessoa",cargo:"Contador · CRC-SC 000000/O-0",pessoa:"pessoa1"},
    ia:[{titulo:"Separar as contas da empresa e dos sócios é o cuidado mais simples para um resultado confiável.",destaque:"o cuidado mais simples"}],
    draw(R){const {cx,d,P}=R;
     band(cx,0,H,P.bg1,P.bg2);
     person(R,d.pessoa,790,1660,d.pessoa==="pessoa1"?640:520,0.9);band(cx,1420,1660,rgba(P.bg2,0),P.bg2);cx.fillStyle=P.bg2;cx.fillRect(0,1660,W,H-1660);
     const eq=E(R,0,0.5);setFont(cx,900,520);cx.globalAlpha=0.9*eq;cx.fillStyle=P.destaque;cx.textBaseline="top";cx.fillText("“",60,190);cx.globalAlpha=1;
     logo(R,800,262,190,0.2);
     const L=fit(cx,d.titulo,{x:90,y:560,w:900,align:"left",weight:700,caps:d.caps,lh:1.18},64,42,6,440);
     const e=drawText(R,L,{color:P.texto,hi:d.destaque,hiColor:P.destaque,start:0.3,name:"Citação"});
     const yn=Math.max(560+L.h+50,1050);const en=E(R,e,0.5);
     cx.globalAlpha=en;cx.fillStyle=P.destaque;cx.fillRect(90,yn,70,6);setFont(cx,800,40);cx.fillText(d.nome||"",90,yn+24,460);setFont(cx,500,28);cx.fillStyle=P.sec;cx.fillText(d.cargo||"",90,yn+78,460);cx.globalAlpha=1;R.boxes.push({name:"Nome",x:90,y:yn,w:460,h:112});R.fim=Math.max(R.fim||0,e+0.5);
     legal(R,1552,P.sec);}},
   {id:"checklist",nome:"Checklist animado",grupo:"novo",uso:"Lista do que separar ou conferir; cada item é marcado na sequência.",
    campos:["titulo","apoio","itens","cta"],
    padrao:{paleta:"claro",anim:"palavra",dur:7,caps:false,legal:true,titulo:"Fechamento do ano: já enviou tudo?",apoio:"Confira o que a contabilidade precisa antes da virada.",itens:"Notas fiscais de entrada e saída\nExtratos completos de todas as contas\nContratos novos ou renovados\nContas a receber e a pagar\nContagem do estoque",cta:"Leia no feed"},
    ia:[{titulo:"Antes de distribuir lucros",apoio:"Quatro conferências que evitam retenção inesperada.",itens:"Valor por sócio no mês\nResultado apurado na contabilidade\nExceções previstas na lei\nRecibos e documentos de pagamento"}],
    draw(R){const {cx,d,P,t}=R;
     band(cx,0,H,P.bg1,P.bg2);cx.fillStyle=rgba(P.destaque,0.07);cx.beginPath();cx.arc(980,300,320,0,Math.PI*2);cx.fill();
     logo(R,90,262,180,0.1);
     const L=fit(cx,d.titulo,{x:90,y:420,w:900,align:"left",weight:800,caps:d.caps,lh:1.08},80,52,3,260);
     let e=drawText(R,L,{color:P.texto,start:0.2,name:"Título"});
     const A=fit(cx,d.apoio,{x:90,y:420+L.h+18,w:880,align:"left",weight:500,lh:1.25},36,28,2,92);
     e=drawText(R,A,{color:P.sec,start:e,step:0.04,name:"Apoio"});
     const its=linhas(d.itens).slice(0,6);let y=420+L.h+18+A.h+46;const passo=its.length>5?84:96;
     its.forEach((it,i)=>{const s=e+0.1+i*0.38;const ea=E(R,s,0.35),ec=E(R,s+0.15,0.35);
      cx.globalAlpha=ea;cx.fillStyle=P.escuro?rgba("#FFFFFF",0.1):"#FFFFFF";rr(cx,90,y,62,62,16);cx.fill();cx.strokeStyle=P.destaque;cx.lineWidth=5;cx.stroke();
      if(ec>0){cx.strokeStyle=P.destaque;cx.lineWidth=8;cx.lineCap="round";cx.lineJoin="round";cx.beginPath();const p1=[104,y+32],p2=[118,y+46],p3=[142,y+18];const f=Math.min(1,ec*2),g2=Math.max(0,ec*2-1);cx.moveTo(...p1);cx.lineTo(p1[0]+(p2[0]-p1[0])*f,p1[1]+(p2[1]-p1[1])*f);if(g2>0)cx.lineTo(p2[0]+(p3[0]-p2[0])*g2,p2[1]+(p3[1]-p2[1])*g2);cx.stroke();}
      setFont(cx,600,36);cx.fillStyle=P.texto;cx.fillText(digitado(R,s+0.15,it),180,y+12,800);if(cx.measureText(it).width>800)R.cortes.push("Itens");cx.globalAlpha=1;R.boxes.push({name:"Itens",x:90,y,w:900,h:62});y+=passo;R.fim=Math.max(R.fim||0,s+0.5);});
     cta(R,90,1440,420,92,R.fim+0.2);legal(R,1552,P.sec);}},
   {id:"comparativo",nome:"Comparativo",grupo:"novo",uso:"Antes e depois de uma mudança: reforma tributária, regra nova, prazo novo.",
    campos:["titulo","destaque","antes","depois","itens","apoio","cta"],
    padrao:{paleta:"marinho",anim:"palavra",dur:6,caps:true,legal:true,titulo:"O que muda nos tributos em 2027",destaque:"2027",antes:"Até 2026",depois:"A partir de 2027",itens:"PIS e Cofins → CBS\nICMS e ISS → IBS, aos poucos até 2033",apoio:"Revise preços e contratos antes de renovar.",cta:"Leia no feed"},
    ia:[{titulo:"Dividendos: antes e depois",destaque:"depois",antes:"Até 2025",depois:"Desde 2026",itens:"Sem retenção → 10% acima de R$ 50 mil/mês",apoio:"Vale para a mesma pessoa física, no mesmo mês."}],
    draw(R){const {cx,d,P}=R;
     band(cx,0,H,P.bg1,P.bg2);
     const L=fit(cx,d.titulo,{x:70,y:290,w:940,align:"center",weight:900,caps:d.caps,lh:1.04},92,58,2,200);
     let e=drawText(R,L,{color:P.texto,hi:d.destaque,hiColor:P.destaque,start:0.2,name:"Título"});
     let y=290+L.h+56;const eh=E(R,e,0.4);setFont(cx,800,28);cx.globalAlpha=eh;try{cx.letterSpacing="3px";}catch(_){}cx.fillStyle=P.sec;cx.fillText((d.antes||"").toLocaleUpperCase("pt-BR"),90,y,420);cx.fillStyle=P.destaque;cx.fillText((d.depois||"").toLocaleUpperCase("pt-BR"),590,y,400);try{cx.letterSpacing="0px";}catch(_){}cx.globalAlpha=1;R.boxes.push({name:"Colunas",x:90,y,w:900,h:34});
     y+=60;const pares=linhas(d.itens).slice(0,3).map(s=>s.split(/\s*(?:→|->)\s*/));
     pares.forEach((p,i)=>{const s=e+0.3+i*0.5,ea=E(R,s,0.45),eb=E(R,s+0.3,0.5);const hb=150;
      cx.globalAlpha=ea;cx.fillStyle=rgba(P.texto,0.09);rr(cx,90,y,420,hb,22);cx.fill();const La=fit(cx,p[0]||"",{x:110,y:0,w:380,align:"center",weight:700,lh:1.12},40,26,2,100);setFont(cx,700,La.px);cx.fillStyle=P.texto;La.words.forEach(w=>cx.fillText(digW(R,s+0.1,w,La),w.x,y+(hb-La.h)/2+(w.y)));
      cx.strokeStyle=P.destaque;cx.lineWidth=6;cx.lineCap="round";cx.beginPath();cx.moveTo(526,y+hb/2);cx.lineTo(526+38*ea,y+hb/2);cx.moveTo(552,y+hb/2-12);cx.lineTo(564,y+hb/2);cx.lineTo(552,y+hb/2+12);cx.stroke();cx.globalAlpha=1;
      if(eb>0){cx.save();cx.globalAlpha=eb;cx.translate((1-eb)*80,0);cx.fillStyle=P.chip;rr(cx,580,y,410,hb,22);cx.fill();const Lb=fit(cx,p[1]||"",{x:600,y:0,w:370,align:"center",weight:800,lh:1.12},40,26,2,100);setFont(cx,800,Lb.px);cx.fillStyle=P.chipTxt;Lb.words.forEach(w=>cx.fillText(digW(R,s+0.4,w,Lb),w.x,y+(hb-Lb.h)/2+w.y));if(Lb.cut||Lb.wide)R.cortes.push("Itens");cx.restore();}
      if(La.cut||La.wide)R.cortes.push("Itens");R.boxes.push({name:"Itens",x:90,y,w:900,h:hb});y+=hb+28;R.fim=Math.max(R.fim||0,s+0.8);});
     const A=fit(cx,d.apoio,{x:110,y:y+20,w:860,align:"center",weight:500,lh:1.25},36,28,2,92);
     drawText(R,A,{color:P.sec,start:R.fim,step:0.04,name:"Apoio"});
     logo(R,90,1440,190,1.6);cta(R,560,1430,430,96,R.fim+0.1);legal(R,1552,P.sec);}},
   {id:"alerta",nome:"Alerta",grupo:"novo",uso:"Notícia de relevância alta do Radar: norma nova, mudança que pede ação.",
    campos:["eyebrow","titulo","destaque","apoio","cta"],
    padrao:{paleta:"marinho",anim:"deslizar",dur:5,caps:false,legal:true,eyebrow:"Atenção",titulo:"Notas fiscais: novos campos de IBS e CBS",destaque:"IBS e CBS",apoio:"Confira com quem emite as suas notas se o sistema já foi atualizado.",cta:"Leia no feed"},
    ia:[{eyebrow:"Mudou",titulo:"Novo limite para retenção de IR sobre lucros",destaque:"retenção de IR",apoio:"Veja no feed quem é afetado e quando a regra começa a valer."}],
    draw(R){const {cx,d,P,t}=R;
     cx.fillStyle=P.bg1;cx.fillRect(0,0,W,H);band(cx,900,H,rgba(P.bg2,0),P.bg2);
     cx.strokeStyle=rgba(P.texto,0.04);cx.lineWidth=2;for(let i=-20;i<40;i++){cx.beginPath();cx.moveTo(i*80,0);cx.lineTo(i*80+1200,H);cx.stroke();}
     const et=E(R,0,0.4);cx.save();cx.globalAlpha=et;cx.beginPath();cx.rect(0,290,W,92);cx.clip();cx.fillStyle="#FFC83D";cx.fillRect(0,290,W,92);
     const off=(t*120)%1400;setFont(cx,900,44);cx.fillStyle="#1A1400";cx.textBaseline="middle";const tx=((d.eyebrow||"Atenção").toLocaleUpperCase("pt-BR")+"   •   ").repeat(8);cx.fillText(tx,-off,338);cx.restore();cx.textBaseline="top";R.boxes.push({name:"Tarja",x:0,y:290,w:W,h:92});
     const pu=0.5+0.5*Math.sin(t*6);cx.globalAlpha=E(R,0.3,0.4);cx.fillStyle="#FF4D4F";cx.beginPath();cx.arc(104,466,12+4*pu,0,Math.PI*2);cx.fill();setFont(cx,800,30);cx.fillStyle=P.texto;try{cx.letterSpacing="4px";}catch(_){}cx.fillText("NOVO NO RADAR",132,451);try{cx.letterSpacing="0px";}catch(_){}cx.globalAlpha=1;R.boxes.push({name:"Rótulo",x:90,y:448,w:420,h:36});
     const L=fit(cx,d.titulo,{x:90,y:530,w:900,align:"left",weight:900,caps:d.caps,lh:1.04},108,62,4,470);
     const e=drawText(R,L,{color:P.texto,hi:d.destaque,hiColor:"#FFC83D",start:0.35,name:"Título"});
     const A=fit(cx,d.apoio,{x:90,y:530+L.h+30,w:860,align:"left",weight:500,lh:1.28},40,30,3,160);
     drawText(R,A,{color:P.sec,start:e,step:0.04,name:"Apoio"});
     cx.globalAlpha=0.1*E(R,0.6,0.6);cx.strokeStyle=P.texto;cx.lineWidth=26;cx.beginPath();cx.arc(880,1200,170,0,Math.PI*2);cx.stroke();setFont(cx,900,240);cx.fillStyle=P.texto;cx.textAlign="center";cx.textBaseline="middle";cx.fillText("!",880,1210);cx.textAlign="left";cx.textBaseline="top";cx.globalAlpha=1;
     cta(R,90,1430,430,96,1.6);logo(R,790,1440,190,1.6);legal(R,1552,P.sec);}}
  ];
  const M=Object.fromEntries(MOLDES.map(m=>[m.id,m]));

  /* ---------------- moldes novos (vindos do relatório) ---------------- */
  function pill(R,x,y,txt,bg,fg,start){const {cx}=R;const e=E(R,start,0.4);setFont(cx,900,26);try{cx.letterSpacing="3px";}catch(_){}const w=cx.measureText(txt).width+44;
    if(e>0){cx.globalAlpha=e;cx.fillStyle=bg;rr(cx,x,y,w,56,28);cx.fill();cx.fillStyle=fg;cx.textBaseline="middle";cx.fillText(txt,x+22,y+29);cx.textBaseline="top";cx.globalAlpha=1;}
    try{cx.letterSpacing="0px";}catch(_){}R.boxes.push({name:"Rótulo",x,y,w,h:56});return w;}
  function tricolor(R,x,y,w,start){const {cx}=R;const e=E(R,start,0.7);if(e<=0)return;const v=w*e;cx.fillStyle="#BC151B";cx.fillRect(x,y,v*.68,10);cx.fillStyle="#00AEEF";cx.fillRect(x+v*.68,y,v*.22,10);cx.fillStyle="#FFD700";cx.fillRect(x+v*.9,y,v*.1,10);}
  function itemFit(cx,txt,w){for(let px=30;px>=24;px-=2){setFont(cx,600,px);if(cx.measureText(txt).width<=w)return px;}return 0;}
  const NOVOS=[
   {id:"noticias",nome:"Radar Notícias",grupo:"novo",uso:"Manchete do dia, com fonte e data.",campos:["eyebrow","titulo","destaque","apoio","nota","cta"],
    padrao:{paleta:"marinho",anim:"palavra",dur:8,caps:false,legal:true,eyebrow:"Radar Notícias",titulo:"CBS substitui PIS e Cofins a partir de 2027",destaque:"2027",apoio:"Revise preços e contratos com antecedência: a mudança afeta o valor negociado com clientes e fornecedores.",nota:"Fonte: Lei Complementar 214/2025",cta:"Leia no feed"},
    draw(R){const {cx,d,P}=R;
     cx.fillStyle=P.bg1;cx.fillRect(0,0,W,H);
     cx.globalAlpha=E(R,0,0.6);cover(cx,IMG.escritorio,0,0,W,1000,zoomOf(R),0.5,0.5);cx.globalAlpha=1;
     band(cx,0,1000,rgba(P.bg1,P.escuro?0.45:0.25),rgba(P.bg1,P.escuro?0.6:0.4));band(cx,600,1000,rgba(P.bg1,0),P.bg1);
     tricolor(R,90,290,420,0.1);
     pill(R,90,322,(d.eyebrow||"Radar Notícias").toLocaleUpperCase("pt-BR"),"#BC151B","#FFFFFF",0.2);
     const L=fit(cx,d.titulo,{x:90,y:640,w:900,align:"left",weight:900,caps:d.caps,lh:1.05},92,56,4,400);
     const e=drawText(R,L,{color:P.texto,hi:d.destaque,hiColor:P.destaque,start:0.4,name:"Título",shadow:P.escuro});
     const A=fit(cx,d.apoio,{x:90,y:640+L.h+26,w:880,align:"left",weight:500,lh:1.28},38,28,3,150);
     const e2=drawText(R,A,{color:P.sec,start:e,step:0.04,name:"Apoio"});
     if(d.nota){const y=640+L.h+26+A.h+24;setFont(cx,600,26);cx.globalAlpha=E(R,e2,0.5);cx.fillStyle=P.sec;cx.fillText(d.nota,90,y,900);cx.globalAlpha=1;R.boxes.push({name:"Fonte",x:90,y,w:900,h:32});R.fim=Math.max(R.fim,e2+0.5);}
     cta(R,90,1430,430,96,Math.max(1.6,e2));logo(R,790,1440,190,1.6);legal(R,1552,P.sec);}},
   {id:"solucoes",nome:"Soluções Artecon",grupo:"novo",uso:"Problema do cliente, o serviço e uma chamada discreta.",campos:["eyebrow","titulo","destaque","apoio","itens","pessoa","cta"],
    padrao:{paleta:"claro",anim:"palavra",dur:10,caps:false,legal:true,eyebrow:"Soluções Artecon",titulo:"Sua empresa já sabe quanto a CBS vai pesar no preço?",destaque:"CBS",apoio:"Revisamos custos, preços e contratos para 2027 junto com você.",itens:"Simulação do impacto no preço\nRevisão dos contratos de 2027\nRegime escolhido com números",pessoa:"duplaA",cta:"Fale com a gente"},
    draw(R){const {cx,d,P}=R;
     band(cx,0,H,P.bg1,P.bg2);
     const g=cx.createRadialGradient(860,1150,40,860,1150,620);g.addColorStop(0,rgba(P.destaque,0.28));g.addColorStop(1,rgba(P.destaque,0));cx.fillStyle=g;cx.fillRect(0,0,W,H);
     person(R,d.pessoa,840,1440,470,0.7);
     band(cx,1300,1440,rgba(P.bg1,0),P.bg1);cx.fillStyle=P.bg1;cx.fillRect(0,1440,W,H-1440);
     pill(R,90,290,(d.eyebrow||"Soluções Artecon").toLocaleUpperCase("pt-BR"),P.chip,P.chipTxt,0.1);
     const L=fit(cx,d.titulo,{x:90,y:380,w:900,align:"left",weight:900,caps:d.caps,lh:1.05},84,54,4,360);
     let e=drawText(R,L,{color:P.texto,hi:d.destaque,hiColor:P.destaque,start:0.3,name:"Título"});
     const A=fit(cx,d.apoio,{x:90,y:380+L.h+22,w:860,align:"left",weight:500,lh:1.26},36,28,2,100);
     e=drawText(R,A,{color:P.sec,start:e,step:0.04,name:"Apoio"});
     let y=380+L.h+22+A.h+34;
     linhas(d.itens).slice(0,3).forEach((it,i)=>{const s=e+i*0.3,ei=E(R,s,0.45),h=74,w=580;const px=itemFit(cx,it,w-96);
      if(ei>0){cx.save();cx.globalAlpha=ei;cx.translate(-(1-ei)*60,0);cx.fillStyle=P.escuro?rgba(P.bg1,0.88):"rgba(255,255,255,.92)";rr(cx,90,y,w,h,18);cx.fill();
       cx.fillStyle=P.chip;cx.beginPath();cx.arc(130,y+h/2,20,0,Math.PI*2);cx.fill();cx.strokeStyle=P.chipTxt;cx.lineWidth=5;cx.lineCap="round";cx.lineJoin="round";cx.beginPath();cx.moveTo(121,y+h/2);cx.lineTo(128,y+h/2+7);cx.lineTo(140,y+h/2-7);cx.stroke();
       setFont(cx,600,px||24);cx.fillStyle=P.texto;cx.textBaseline="middle";cx.fillText(digitado(R,s+0.15,it),166,y+h/2+1,w-96);cx.textBaseline="top";cx.restore();}
      if(!px)R.cortes.push("Itens");R.boxes.push({name:"Itens",x:90,y,w,h});y+=h+14;R.fim=Math.max(R.fim,s+0.5);});
     cta(R,90,1436,470,96,Math.max(1.8,e+0.9));logo(R,790,1444,190,1.6);legal(R,1552,P.sec);}},
   {id:"vocesabia",nome:"Você sabia?",grupo:"novo",uso:"Curiosidade educativa em uma frase.",campos:["titulo","destaque","apoio","cta"],
    padrao:{paleta:"eletrico",anim:"palavra",dur:8,caps:false,legal:true,eyebrow:"Você sabia?",titulo:"Pagar conta pessoal pela conta da empresa mistura o resultado do negócio.",destaque:"mistura o resultado",apoio:"Separe as contas e faça as retiradas dos sócios com orientação contábil.",cta:"Envie sua dúvida"},
    draw(R){const {cx,d,P}=R;
     band(cx,0,H,P.bg2,P.bg1);
     cx.globalAlpha=0.08*E(R,0,0.8);setFont(cx,900,900);cx.fillStyle=P.texto;cx.textAlign="center";cx.textBaseline="middle";cx.fillText("?",830,1060);cx.textAlign="left";cx.textBaseline="top";cx.globalAlpha=1;
     const es=E(R,0.1,0.7);setFont(cx,400,190,"Cookie");cx.save();cx.globalAlpha=es;cx.fillStyle=P.destaque;cx.translate(90,290+(1-es)*30);cx.rotate(-0.04);cx.fillText(d.eyebrow||"Você sabia?",0,0);cx.restore();R.boxes.push({name:"Rótulo",x:90,y:290,w:800,h:200});
     tricolor(R,96,520,300,0.5);
     const L=fit(cx,d.titulo,{x:90,y:580,w:900,align:"left",weight:800,caps:d.caps,lh:1.1},76,50,5,430);
     let e=drawText(R,L,{color:P.texto,hi:d.destaque,hiColor:P.destaque,start:0.7,name:"Título"});
     const A=fit(cx,d.apoio,{x:90,y:580+L.h+28,w:860,align:"left",weight:500,lh:1.28},38,28,3,150);
     e=drawText(R,A,{color:P.sec,start:e,step:0.04,name:"Apoio"});
     cta(R,90,1430,430,96,Math.max(1.6,e));logo(R,790,1440,190,1.6);legal(R,1552,P.sec);}},
   {id:"resumo",nome:"Resumo da semana",grupo:"novo",uso:"As notícias e orientações da semana, dia a dia.",campos:["titulo","itens","cta"],
    padrao:{paleta:"marinho",anim:"palavra",dur:10,caps:false,legal:true,titulo:"30/11 a 05/12",itens:"Seg · DAS de dezembro vence em 21/12\nTer · CBS substitui PIS e Cofins em 2027\nQua · Revise preços e contratos para 2027\nQui · Separe as contas da empresa e dos sócios",cta:"Leia no feed"},
    draw(R){const {cx,d,P}=R;
     const g=cx.createLinearGradient(0,0,0,H);g.addColorStop(0,P.bg1);g.addColorStop(1,P.bg2);cx.fillStyle=g;cx.fillRect(0,0,W,H);
     tricolor(R,90,290,300,0.05);
     const eb=E(R,0.1,0.4);setFont(cx,800,30);try{cx.letterSpacing="5px";}catch(_){}cx.globalAlpha=eb;cx.fillStyle=P.destaque;cx.fillText("RESUMO DA SEMANA",90,322);try{cx.letterSpacing="0px";}catch(_){}cx.globalAlpha=1;R.boxes.push({name:"Rótulo",x:90,y:322,w:500,h:36});
     const L=fit(cx,d.titulo,{x:90,y:372,w:900,align:"left",weight:900,caps:d.caps,lh:1.05},86,56,2,190);
     const e=drawText(R,L,{color:P.texto,start:0.25,name:"Título"});
     let y=372+L.h+40;const its=linhas(d.itens).slice(0,5);
     its.forEach((it,i)=>{const p=it.split("·");const tg=p.length>1?p[0].trim():"";const tx=p.length>1?p.slice(1).join("·").trim():it;
      const T=fit(cx,tx,{x:254,y:0,w:700,align:"left",weight:600,lh:1.2},34,26,2,84);const h=Math.max(104,T.h+40);const s=e+i*0.35,ei=E(R,s,0.45);
      if(ei>0){cx.save();cx.globalAlpha=ei;cx.translate((1-ei)*70,0);cx.fillStyle=P.escuro?"rgba(255,255,255,.1)":"rgba(255,255,255,.85)";rr(cx,90,y,900,h,20);cx.fill();
       cx.fillStyle=P.chip;rr(cx,110,y+20,124,h-40,14);cx.fill();setFont(cx,800,30);cx.fillStyle=P.chipTxt;cx.textAlign="center";cx.textBaseline="middle";cx.fillText(tg.toLocaleUpperCase("pt-BR"),172,y+h/2+1,110);cx.textAlign="left";cx.textBaseline="top";
       setFont(cx,600,T.px);cx.fillStyle=P.texto;T.words.forEach(w=>cx.fillText(digW(R,s+0.15,w,T),w.x,y+(h-T.h)/2+w.y));cx.restore();}
      if(T.cut||T.wide)R.cortes.push("Itens");R.boxes.push({name:"Itens",x:90,y,w:900,h});y+=h+16;R.fim=Math.max(R.fim,s+0.5);});
     cta(R,90,1430,430,96,Math.max(1.6,e+its.length*0.35));logo(R,790,1440,190,1.6);legal(R,1552,P.sec);}}
  ];
  NOVOS.forEach(m=>{MOLDES.push(m);M[m.id]=m;});
  /* ---------------- os 6 moldes que faltavam ---------------- */
  function caixa(R,x,y,w,h,r,cor,a){const {cx}=R;cx.globalAlpha=a;cx.fillStyle=cor;rr(cx,x,y,w,h,r);cx.fill();cx.globalAlpha=1;}
  const MAIS=[
   {id:"atualizacao",nome:"Atualização de notícia",grupo:"novo",uso:"Quando uma notícia já publicada muda: mostra o antes e o agora.",campos:["eyebrow","titulo","destaque","antes","depois","apoio","nota","cta"],
    padrao:{paleta:"marinho",anim:"palavra",dur:8,caps:false,legal:true,eyebrow:"Atualização",titulo:"Notas fiscais: novos campos de IBS e CBS",destaque:"IBS e CBS",antes:"Ontem: em fase de testes",depois:"Hoje: regra publicada e conferida",apoio:"Atualizamos a notícia com o texto publicado no portal oficial.",nota:"Fonte: Portal Nacional da NF-e",cta:"Leia no feed"},
    draw(R){const {cx,d,P,t}=R;
     const g=cx.createLinearGradient(0,0,0,H);g.addColorStop(0,P.bg1);g.addColorStop(1,P.bg2);cx.fillStyle=g;cx.fillRect(0,0,W,H);
     tricolor(R,90,290,360,0.05);
     const w=pill(R,150,322,(d.eyebrow||"Atualização").toLocaleUpperCase("pt-BR"),P.chip,P.chipTxt,0.15);
     const ei=E(R,0.15,0.4);if(ei>0){cx.save();cx.globalAlpha=ei;cx.translate(116,350);cx.rotate(t*2.2);cx.strokeStyle=P.destaque;cx.lineWidth=6;cx.lineCap="round";cx.beginPath();cx.arc(0,0,18,0.4,Math.PI*1.75);cx.stroke();cx.fillStyle=P.destaque;cx.beginPath();cx.moveTo(14,-22);cx.lineTo(26,-6);cx.lineTo(6,-6);cx.fill();cx.restore();}
     const L=fit(cx,d.titulo,{x:90,y:430,w:900,align:"left",weight:900,caps:d.caps,lh:1.05},88,56,3,290);
     let e=drawText(R,L,{color:P.texto,hi:d.destaque,hiColor:P.destaque,start:0.35,name:"Título"});
     let y=430+L.h+50;const h=120;
     const ea=E(R,e,0.4);caixa(R,90,y,900,h,22,P.texto,0.08*ea);setFont(cx,700,24);cx.globalAlpha=ea*0.8;cx.fillStyle=P.sec;cx.fillText("ANTES",126,y+22);
     const Lb=fit(cx,d.antes,{x:126,y:y+54,w:830,align:"left",weight:600,lh:1.1},40,28,1,48);setFont(cx,600,Lb.px);cx.fillStyle=P.sec;cx.fillText(Lb.words.map(x=>x.txt).join(" "),126,y+54);
     const es=E(R,e+0.45,0.5);if(es>0){const tw=cx.measureText(Lb.words.map(x=>x.txt).join(" ")).width;cx.strokeStyle="#FF6B6B";cx.lineWidth=5;cx.beginPath();cx.moveTo(122,y+54+Lb.px*0.55);cx.lineTo(122+(tw+8)*es,y+54+Lb.px*0.55);cx.stroke();}
     cx.globalAlpha=1;R.boxes.push({name:"Antes",x:90,y,w:900,h});if(Lb.cut||Lb.wide)R.cortes.push("Antes");
     y+=h+18;const ed=E(R,e+0.9,0.5);
     if(ed>0){cx.save();cx.globalAlpha=ed;cx.translate(0,(1-ed)*40);cx.fillStyle=P.chip;rr(cx,90,y,900,h+10,22);cx.fill();setFont(cx,800,24);cx.fillStyle=P.chipTxt;cx.globalAlpha=ed*0.85;cx.fillText("AGORA",126,y+22);cx.globalAlpha=ed;
      const La=fit(cx,d.depois,{x:126,y:y+54,w:830,align:"left",weight:800,lh:1.1},42,28,1,50);setFont(cx,800,La.px);cx.fillText(La.words.map(x=>x.txt).join(" "),126,y+56);if(La.cut||La.wide)R.cortes.push("Agora");cx.restore();}
     R.boxes.push({name:"Agora",x:90,y,w:900,h:h+10});y+=h+10+40;R.fim=Math.max(R.fim,e+1.4);
     const A=fit(cx,d.apoio,{x:90,y,w:880,align:"left",weight:500,lh:1.28},36,28,3,140);
     const e2=drawText(R,A,{color:P.sec,start:e+1.3,step:0.04,name:"Apoio"});
     if(d.nota){const yn=y+A.h+20;setFont(cx,600,26);cx.globalAlpha=E(R,e2,0.5);cx.fillStyle=P.sec;cx.fillText(d.nota,90,yn,900);cx.globalAlpha=1;R.boxes.push({name:"Fonte",x:90,y:yn,w:900,h:32});}
     cta(R,90,1430,430,96,Math.max(2,e2));logo(R,790,1440,190,1.6);legal(R,1552,P.sec);}},
   {id:"dados",nome:"Dados e indicadores",grupo:"novo",uso:"Números de uma fonte oficial em barras que crescem, com a fonte na arte.",campos:["eyebrow","titulo","itens","unidade","nota","cta"],
    padrao:{paleta:"eletrico",anim:"palavra",dur:8,caps:false,legal:true,eyebrow:"Reforma tributária",titulo:"Quanto do ICMS e do ISS o IBS assume, ano a ano",itens:"2029 · 10\n2030 · 20\n2031 · 30\n2032 · 40\n2033 · 100",unidade:"%",nota:"Fonte: Emenda Constitucional 132/2023",cta:"Entenda o que muda"},
    draw(R){const {cx,d,P}=R;
     band(cx,0,H,P.bg1,P.bg2);
     cx.strokeStyle=rgba(P.texto,0.05);cx.lineWidth=2;for(let x=90;x<=990;x+=90){cx.beginPath();cx.moveTo(x,700);cx.lineTo(x,1340);cx.stroke();}
     const ee=E(R,0.05,0.4);setFont(cx,800,28);cx.globalAlpha=ee;cx.fillStyle=P.destaque;try{cx.letterSpacing="4px";}catch(_){}cx.fillText((d.eyebrow||"").toLocaleUpperCase("pt-BR"),90,300);try{cx.letterSpacing="0px";}catch(_){}cx.globalAlpha=1;R.boxes.push({name:"Rótulo",x:90,y:300,w:800,h:34});
     const L=fit(cx,d.titulo,{x:90,y:350,w:900,align:"left",weight:900,caps:d.caps,lh:1.05},76,50,4,300);
     const e=drawText(R,L,{color:P.texto,start:0.2,name:"Título"});
     const its=linhas(d.itens).slice(0,6).map(s=>{const p=s.split("·");return {r:(p[0]||"").trim(),v:parseFloat(String(p[1]||"0").replace(",","."))||0};});
     const mx=Math.max(...its.map(i=>i.v),1);let y=Math.max(350+L.h+60,720);const passo=Math.min(110,(1330-y)/Math.max(1,its.length));
     its.forEach((it,i)=>{const s=e+i*0.22,eb=E(R,s,0.9);const bw=Math.max(8,(700*it.v/mx)*eb);
      setFont(cx,800,34);cx.globalAlpha=Math.min(1,eb*2);cx.fillStyle=P.sec;cx.fillText(it.r,90,y+passo/2-20,140);
      const gb=cx.createLinearGradient(250,0,250+bw,0);gb.addColorStop(0,P.chip);gb.addColorStop(1,P.destaque);cx.fillStyle=gb;rr(cx,250,y+passo/2-30,bw,60,14);cx.fill();
      const val=(it.v*eb).toFixed(String(it.v).includes(".")?1:0).replace(".",",")+(d.unidade||"");setFont(cx,900,36);cx.fillStyle=P.texto;cx.fillText(val,Math.min(250+bw+16,880),y+passo/2-20);cx.globalAlpha=1;
      R.boxes.push({name:"Barras",x:90,y,w:900,h:passo});y+=passo;R.fim=Math.max(R.fim,s+0.9);});
     if(d.nota){setFont(cx,600,26);cx.globalAlpha=E(R,R.fim,0.4);cx.fillStyle=P.sec;cx.fillText(d.nota,90,y+16,900);cx.globalAlpha=1;R.boxes.push({name:"Fonte",x:90,y:y+16,w:900,h:32});}
     cta(R,90,1430,470,96,R.fim+0.2);logo(R,790,1440,190,1.6);legal(R,1552,P.sec);}},
   {id:"preparada",nome:"Sua empresa está preparada?",grupo:"novo",uso:"Autoavaliação rápida: o cliente responde de cabeça e vê se precisa de ajuda.",campos:["titulo","destaque","itens","apoio","cta"],
    padrao:{paleta:"claro",anim:"palavra",dur:10,caps:false,legal:true,titulo:"Sua empresa está preparada para 2027?",destaque:"2027",itens:"Já simulou a CBS nos preços de venda?\nOs contratos longos têm cláusula de revisão?\nO sistema de notas já foi atualizado?",apoio:"Se a resposta foi “não” em algum item, vale conversar com a contabilidade.",cta:"Envie sua dúvida"},
    draw(R){const {cx,d,P,t}=R;
     band(cx,0,H,P.bg1,P.bg2);cx.fillStyle=rgba(P.destaque,0.07);cx.beginPath();cx.arc(940,330,260,0,Math.PI*2);cx.fill();
     tricolor(R,90,290,300,0.05);
     const L=fit(cx,d.titulo,{x:90,y:340,w:900,align:"left",weight:900,caps:d.caps,lh:1.05},92,58,3,300);
     let e=drawText(R,L,{color:P.texto,hi:d.destaque,hiColor:P.destaque,start:0.2,name:"Título"});
     let y=340+L.h+50;
     linhas(d.itens).slice(0,4).forEach((it,i)=>{const s=e+i*0.5,ei=E(R,s,0.45);const T=fit(cx,it,{x:200,y:0,w:740,align:"left",weight:700,lh:1.18},36,26,2,90);const h=Math.max(110,T.h+44);
      if(ei>0){cx.save();cx.globalAlpha=ei;cx.translate(0,(1-ei)*40);cx.fillStyle=P.escuro?"rgba(255,255,255,.1)":"#FFFFFF";rr(cx,90,y,900,h,24);cx.fill();
       const pu=0.5+0.5*Math.sin((t-s)*4);cx.strokeStyle=P.destaque;cx.lineWidth=5;rr(cx,120,y+h/2-30,60,60,14);cx.stroke();cx.globalAlpha=ei*(0.35+0.4*pu);setFont(cx,900,40);cx.fillStyle=P.destaque;cx.textAlign="center";cx.textBaseline="middle";cx.fillText("?",150,y+h/2+2);cx.textAlign="left";cx.textBaseline="top";cx.globalAlpha=ei;
       setFont(cx,700,T.px);cx.fillStyle=P.texto;T.words.forEach(w=>cx.fillText(digW(R,s+0.15,w,T),w.x,y+(h-T.h)/2+w.y));cx.restore();}
      if(T.cut||T.wide)R.cortes.push("Itens");R.boxes.push({name:"Itens",x:90,y,w:900,h});y+=h+18;R.fim=Math.max(R.fim,s+0.5);});
     const A=fit(cx,d.apoio,{x:90,y:y+16,w:880,align:"left",weight:600,lh:1.26},36,28,3,140);
     drawText(R,A,{color:P.sec,start:R.fim,step:0.04,name:"Apoio"});
     cta(R,90,1430,430,96,R.fim+0.2);logo(R,790,1440,190,1.6);legal(R,1552,P.sec);}},
   {id:"bastidores",nome:"Bastidores",grupo:"novo",uso:"Foto do dia a dia da equipe, em clima de álbum, com uma frase curta.",campos:["eyebrow","titulo","apoio","zoom"],
    padrao:{paleta:"claro",anim:"palavra",dur:6,caps:false,legal:true,eyebrow:"Bastidores",titulo:"Dezembro na Artecon: fechamento de cada empresa, conferido em equipe",apoio:"Quem cuida da sua contabilidade, perto de você.",zoom:true,cta:"nenhum"},
    draw(R){const {cx,d,P,t}=R;
     band(cx,0,H,P.bg1,P.bg2);
     const es=E(R,0.1,0.7),rot=d.eyebrow||"Bastidores";setFont(cx,400,170,"Cookie");const rw=cx.measureText(rot).width;if(rw>880)setFont(cx,400,Math.max(64,Math.floor(170*880/rw)),"Cookie");cx.save();cx.globalAlpha=es;cx.fillStyle=P.destaque;cx.translate(90,270+(1-es)*30);cx.rotate(-0.05);cx.fillText(rot,0,0);cx.restore();R.boxes.push({name:"Rótulo",x:90,y:270,w:700,h:180});
     const ef=E(R,0.3,0.8);if(ef>0){cx.save();cx.globalAlpha=ef;cx.translate(540,800);cx.rotate(0.035*(1-ef)+0.025);cx.translate(0,(1-ef)*60);
      cx.shadowColor="rgba(4,24,56,.28)";cx.shadowBlur=40;cx.shadowOffsetY=16;cx.fillStyle="#FFFFFF";cx.fillRect(-440,-330,880,700);cx.shadowColor="transparent";
      const img=IMG.fotoGrupo;if(img)cover(cx,img,-410,-300,820,560,zoomOf(R),0.5,0.4);else{cx.fillStyle="#CBD5E6";cx.fillRect(-410,-300,820,560);}
      setFont(cx,400,54,"Cookie");cx.fillStyle="#3A4863";cx.fillText("equipe Artecon",-400,280);cx.restore();}
     R.boxes.push({name:"Foto",x:100,y:470,w:880,h:700});if(IMG.fotoGrupo)(R.pessoas=R.pessoas||[]).push({key:"fotoGrupo",x:100,w:880,rente:false});
     const L=fit(cx,d.titulo,{x:90,y:1220,w:900,align:"left",weight:800,caps:d.caps,lh:1.12},52,38,3,180);
     const e=drawText(R,L,{color:P.texto,start:0.9,name:"Título"});
     const A=fit(cx,d.apoio,{x:90,y:1220+L.h+14,w:600,align:"left",weight:500,lh:1.25},32,26,2,84);
     drawText(R,A,{color:P.sec,start:e,step:0.04,name:"Apoio"});
     logo(R,790,1450,190,1.6);legal(R,1552,P.sec);}},
   {id:"autoridade",nome:"Autoridade e história",grupo:"novo",uso:"A história e a experiência do escritório, sem superlativo nem comparação.",campos:["eyebrow","numero","titulo","itens"],
    padrao:{paleta:"premium",anim:"cortina",dur:7,caps:false,legal:true,eyebrow:"Desde",numero:"1984",titulo:"Mais de 40 anos acompanhando empresas da região",itens:"Contábil\nFiscal\nDepartamento pessoal",cta:"nenhum"},
    draw(R){const {cx,d,P}=R;
     cx.fillStyle=P.bg1;cx.fillRect(0,0,W,H);cx.globalAlpha=0.35*E(R,0,0.8);cover(cx,IMG.escritorio,0,0,W,1100,zoomOf(R)||1,0.5,0.5);cx.globalAlpha=1;band(cx,500,1100,rgba(P.bg1,0),P.bg1);band(cx,0,500,rgba(P.bg1,0.7),rgba(P.bg1,0));
     logo(R,90,262,200,0.1);
     const ee=E(R,0.2,0.4);setFont(cx,800,34);cx.globalAlpha=ee;cx.fillStyle=P.sec;try{cx.letterSpacing="8px";}catch(_){}cx.fillText((d.eyebrow||"").toLocaleUpperCase("pt-BR"),96,520);try{cx.letterSpacing="0px";}catch(_){}cx.globalAlpha=1;
     const n=parseInt(d.numero,10),en=E(R,0.3,1.2);let shown=d.numero||"";if(!isNaN(n)&&/^\d{4}$/.test(d.numero)){shown=String(Math.round(n-40*(1-en)));}
     setFont(cx,900,300);cx.globalAlpha=Math.min(1,en*2);const gd=cx.createLinearGradient(0,580,0,860);gd.addColorStop(0,"#F7DFA0");gd.addColorStop(1,P.destaque);cx.fillStyle=gd;cx.fillText(shown,78,570);cx.globalAlpha=1;R.boxes.push({name:"Ano",x:78,y:560,w:900,h:270});
     cx.fillStyle=P.destaque;cx.fillRect(90,880,140*E(R,1,0.5),8);
     const L=fit(cx,d.titulo,{x:90,y:920,w:900,align:"left",weight:800,caps:d.caps,lh:1.12},64,44,3,230);
     const e=drawText(R,L,{color:P.texto,start:1.1,name:"Título"});
     let x=90;const y=920+L.h+50;linhas(d.itens).slice(0,4).forEach((it,i)=>{setFont(cx,700,30);const w=cx.measureText(it).width+52;const ei=E(R,e+i*0.2,0.4);if(x+w>990)return;
      cx.globalAlpha=ei;cx.strokeStyle=P.destaque;cx.lineWidth=3;rr(cx,x,y,w,64,32);cx.stroke();cx.fillStyle=P.texto;cx.textBaseline="middle";cx.fillText(digitado(R,e+i*0.2+0.1,it),x+26,y+33);cx.textBaseline="top";cx.globalAlpha=1;R.boxes.push({name:"Áreas",x,y,w,h:64});x+=w+14;R.fim=Math.max(R.fim,e+i*0.2+0.4);});
     legal(R,1552,P.sec);}},
   {id:"convite",nome:"Convites e eventos",grupo:"novo",uso:"Palestra, café com clientes ou atendimento especial, com data, hora e local.",campos:["eyebrow","dia","mes","titulo","itens","cta"],
    padrao:{paleta:"marinho",anim:"palavra",dur:8,caps:false,legal:true,eyebrow:"Convite",dia:"10",mes:"MAR",titulo:"Café com empresários: a reforma tributária na prática",itens:"Horário · 8h30 às 10h\nLocal · Rua Livorno, nº 15, Pagani\nVagas · inscrição pelo direct",cta:"Participe conosco"},
    draw(R){const {cx,d,P,t}=R;
     band(cx,0,H,P.bg1,P.bg2);
     for(let i=0;i<26;i++){const x=(i*211)%W,y=200+((i*137)%900);const a=0.5+0.5*Math.sin(t*2+i);cx.globalAlpha=0.12+0.2*a;cx.fillStyle=i%3?P.destaque:"#FFD700";cx.beginPath();cx.arc(x,y,4+(i%4)*2,0,Math.PI*2);cx.fill();}cx.globalAlpha=1;
     pill(R,90,290,(d.eyebrow||"Convite").toLocaleUpperCase("pt-BR"),P.chip,P.chipTxt,0.05);
     const ec=E(R,0.2,0.6);if(ec>0){cx.save();cx.globalAlpha=ec;cx.translate(0,(1-ec)*50);cx.fillStyle="#FFFFFF";rr(cx,90,400,260,300,30);cx.fill();cx.fillStyle="#BC151B";rr(cx,90,400,260,80,30);cx.fill();cx.fillRect(90,450,260,30);
      setFont(cx,800,40);cx.fillStyle="#FFFFFF";cx.textAlign="center";cx.textBaseline="middle";cx.fillText((d.mes||"").toLocaleUpperCase("pt-BR"),220,442);setFont(cx,900,150);cx.fillStyle="#0B1B3F";cx.fillText(d.dia||"",220,600);cx.textAlign="left";cx.textBaseline="top";cx.restore();}
     R.boxes.push({name:"Data",x:90,y:400,w:260,h:300});
     const L=fit(cx,d.titulo,{x:400,y:410,w:590,align:"left",weight:900,caps:d.caps,lh:1.06},70,44,5,300);
     const e=drawText(R,L,{color:P.texto,start:0.5,name:"Título"});
     let y=Math.max(740,410+L.h+40);
     linhas(d.itens).slice(0,4).forEach((it,i)=>{const p=it.split("·");const r=p.length>1?p[0].trim():"",tx=p.length>1?p.slice(1).join("·").trim():it;const s=e+i*0.3,ei=E(R,s,0.45);
      if(ei>0){cx.save();cx.globalAlpha=ei;cx.translate((1-ei)*60,0);cx.fillStyle="rgba(255,255,255,.1)";rr(cx,90,y,900,100,20);cx.fill();setFont(cx,800,24);cx.fillStyle=P.destaque;try{cx.letterSpacing="3px";}catch(_){}cx.fillText(r.toLocaleUpperCase("pt-BR"),124,y+18);try{cx.letterSpacing="0px";}catch(_){}
       const px=itemFit(cx,tx,820);setFont(cx,600,px||24);cx.fillStyle=P.texto;cx.fillText(tx,124,y+50,820);cx.restore();if(!px)R.cortes.push("Itens");}
      R.boxes.push({name:"Itens",x:90,y,w:900,h:100});y+=116;R.fim=Math.max(R.fim,s+0.5);});
     cta(R,90,1430,470,96,R.fim+0.2);logo(R,790,1440,190,1.6);legal(R,1552,P.sec);}}
  ];
  MAIS.forEach(m=>{MOLDES.push(m);M[m.id]=m;});

  /* ---------------- v0.157.0: moldes novos — 4 dos vídeos de referência do escritório e 4 da pesquisa (layouts genéricos) ----------------
     Todos com a entrada em etapas (a caixa, o título, os itens, o botão, a logo, o contato), a identificação legal e as caixas na zona
     segura (250 a 1580). Nenhum desenha número, órgão ou aplicativo que não esteja nos campos. */
  const backOut=x=>{x=Math.max(0,Math.min(1,x));const c=1.70158;return 1+(c+1)*Math.pow(x-1,3)+c*Math.pow(x-1,2);};
  function textoArco(cx,txt,x,y,r,a0,px,cor){setFont(cx,800,px);cx.fillStyle=cor;cx.textBaseline="middle";cx.textAlign="center";const s=(" "+txt+" ·").toLocaleUpperCase("pt-BR");const passo=Math.PI*2/s.length;
    for(let i=0;i<s.length;i++){const a=a0+i*passo;cx.save();cx.translate(x+Math.cos(a)*r,y+Math.sin(a)*r);cx.rotate(a+Math.PI/2);cx.fillText(s[i],0,0);cx.restore();}cx.textAlign="left";cx.textBaseline="top";}
  function desenho(cx,tipo,x,y,s,cor){cx.save();cx.strokeStyle=cor;cx.fillStyle=cor;cx.lineWidth=Math.max(3,s*0.12);cx.lineCap="round";cx.lineJoin="round";cx.beginPath();
    if(tipo==="check"){cx.moveTo(x-s*.45,y);cx.lineTo(x-s*.1,y+s*.35);cx.lineTo(x+s*.5,y-s*.35);cx.stroke();}
    else if(tipo==="doc"){rr(cx,x-s*.38,y-s*.5,s*.76,s,s*.1);cx.stroke();cx.beginPath();for(const k of [-.2,.05,.3]){cx.moveTo(x-s*.2,y+s*k);cx.lineTo(x+s*.2,y+s*k);}cx.stroke();}
    else if(tipo==="cal"){rr(cx,x-s*.48,y-s*.4,s*.96,s*.86,s*.1);cx.stroke();cx.beginPath();cx.moveTo(x-s*.48,y-s*.12);cx.lineTo(x+s*.48,y-s*.12);cx.moveTo(x-s*.25,y-s*.55);cx.lineTo(x-s*.25,y-s*.3);cx.moveTo(x+s*.25,y-s*.55);cx.lineTo(x+s*.25,y-s*.3);cx.stroke();}
    else if(tipo==="moeda"){cx.arc(x,y,s*.45,0,Math.PI*2);cx.stroke();setFont(cx,900,s*.5);cx.textAlign="center";cx.textBaseline="middle";cx.fillText("$",x,y+s*.03);cx.textAlign="left";cx.textBaseline="top";}
    else if(tipo==="sino"){cx.moveTo(x-s*.4,y+s*.25);cx.quadraticCurveTo(x-s*.38,y-s*.5,x,y-s*.5);cx.quadraticCurveTo(x+s*.38,y-s*.5,x+s*.4,y+s*.25);cx.closePath();cx.fill();cx.beginPath();cx.arc(x,y+s*.36,s*.11,0,Math.PI*2);cx.fill();}
    else if(tipo==="lupa"){cx.arc(x-s*.08,y-s*.08,s*.3,0,Math.PI*2);cx.moveTo(x+s*.14,y+s*.14);cx.lineTo(x+s*.42,y+s*.42);cx.stroke();}
    else if(tipo==="escudo"){cx.moveTo(x,y-s*.55);cx.lineTo(x+s*.45,y-s*.38);cx.quadraticCurveTo(x+s*.45,y+s*.3,x,y+s*.55);cx.quadraticCurveTo(x-s*.45,y+s*.3,x-s*.45,y-s*.38);cx.closePath();cx.fill();}
    else if(tipo==="seta"){cx.moveTo(x-s*.35,y);cx.lineTo(x+s*.35,y);cx.moveTo(x+s*.1,y-s*.25);cx.lineTo(x+s*.35,y);cx.lineTo(x+s*.1,y+s*.25);cx.stroke();}
    cx.restore();}
  const DESENHOS=["doc","cal","moeda","check"];
  function itemFitL(cx,txt,o,maxPx,minPx,maxL,maxH){return fit(cx,txt,{weight:600,lh:1.2,...o},maxPx,minPx,maxL,maxH);}
  const MAIS2=[
   {id:"selo",nome:"Selo girando",grupo:"novo",uso:"Orientação com um cartão, a foto de fundo e um selo circular que gira com o tema escrito em volta.",
    campos:["titulo","destaque","apoio","pilula","pessoa","contato","cta"],
    padrao:{paleta:"eletrico",anim:"palavra",dur:5,caps:true,legal:true,titulo:"Pró-labore não é saldo de caixa",destaque:"saldo de caixa",apoio:"O erro que confunde as finanças dos sócios.",pilula:"Retirada com segurança",pessoa:"pessoa1",contato:true,cta:"Entenda a diferença"},
    ia:[{titulo:"Distribuir lucro tem regra",destaque:"tem regra",apoio:"Antes de transferir, confira o resultado apurado na contabilidade.",pilula:"Lucro com segurança"}],
    draw(R){const {cx,d,P,t}=R;
     cx.fillStyle=P.bg1;cx.fillRect(0,0,W,H);cx.globalAlpha=E(R,0,0.6);cover(cx,IMG.escritorio,0,0,W,H,zoomOf(R));cx.globalAlpha=1;band(cx,0,H,rgba(P.bg1,0.5),rgba(P.bg1,0.88));
     const temP=d.pessoa!=="nenhuma"&&!!IMG[d.pessoa];person(R,d.pessoa,800,1600,840,0.45);
     const x=70,y=290,cw=temP?620:940,tc=P.chipTxt,hc=P.escuro?P.bg1:"#0B1B3F",temCta=d.cta&&d.cta!=="nenhum";
     const L=fit(cx,d.titulo,{x:x+44,y:y+44,w:cw-88,align:"left",weight:900,caps:d.caps,lh:1.04},78,46,4,340);
     const A=fit(cx,d.apoio,{x:x+44,y:y+44+L.h+16,w:cw-88,align:"left",weight:500,lh:1.25},32,24,3,130);
     const ch=44+L.h+16+A.h+(temCta?118:0)+40,ec=E(R,0,0.5);
     if(ec>0){cx.globalAlpha=Math.min(1,ec*1.5);cx.fillStyle=P.chip;rr(cx,x,y,cw*(0.55+0.45*ec),ch*(0.4+0.6*ec),40);cx.fill();cx.globalAlpha=1;}
     let e=drawText(R,L,{color:tc,hi:d.destaque,hiColor:hc,start:0.35,name:"Título"});e=drawText(R,A,{color:rgba(tc,0.86),start:e,step:0.04,name:"Apoio"});
     if(temCta){const by=y+ch-40-84,bw=Math.min(cw-88,520),eb=E(R,e,0.45);if(eb>0){cx.globalAlpha=eb;const bx=x+44-(1-eb)*80;cx.fillStyle=rgba("#020814",0.82);rr(cx,bx,by,bw,84,20);cx.fill();
       cx.fillStyle=P.chip;cx.beginPath();cx.arc(bx+44,by+42,26,0,Math.PI*2);cx.fill();desenho(cx,"seta",bx+44,by+42,34,"#FFFFFF");setFont(cx,700,28);cx.fillStyle="#FFFFFF";cx.textBaseline="middle";cx.fillText(d.cta,bx+86,by+43,bw-104);cx.textBaseline="top";cx.globalAlpha=1;}
       R.boxes.push({name:"Botão",x:x+44,y:by,w:bw,h:84});R.fim=Math.max(R.fim,e+0.45);}
     const sx=temP?270:780,sy=1215,r=150,es=E(R,0.9,0.7);
     if(es>0){cx.save();cx.globalAlpha=es;cx.translate(sx,sy);cx.scale(0.6+0.4*backOut(es),0.6+0.4*backOut(es));cx.translate(-sx,-sy);
       cx.strokeStyle=rgba(P.texto,0.35);cx.lineWidth=3;cx.beginPath();cx.arc(sx,sy,r,0,Math.PI*2);cx.stroke();if(d.pilula)textoArco(cx,d.pilula,sx,sy,r-30,-Math.PI/2+t*0.45,30,P.texto);else{cx.setLineDash([4,22]);cx.lineWidth=8;cx.lineCap="round";cx.beginPath();cx.arc(sx,sy,r-30,t*0.45,t*0.45+Math.PI*2);cx.stroke();cx.setLineDash([]);}
       cx.fillStyle=P.chip;cx.beginPath();cx.arc(sx,sy,78,0,Math.PI*2);cx.fill();desenho(cx,"escudo",sx,sy,96,"#FFFFFF");desenho(cx,"check",sx,sy+2,40,P.chip);cx.restore();}
     R.boxes.push({name:"Pílula",x:sx-r,y:sy-r,w:2*r,h:2*r});R.fim=Math.max(R.fim,1.6);
     contato(R,90,1400,1.5,false);logo(R,790,1440,200,1.6);legal(R,1552,P.sec);}},
   {id:"cartaopreto",nome:"Cartão escuro + equipe",grupo:"novo",uso:"Chamada forte num cartão escuro, a foto da equipe embaixo e até 3 tópicos por cima da foto.",
    campos:["titulo","destaque","apoio","itens","contato"],
    padrao:{paleta:"eletrico",anim:"palavra",dur:6,caps:true,legal:true,titulo:"Chega de contabilidade de papel",destaque:"Chega de",apoio:"Sua empresa precisa de agilidade digital.",itens:"Relatórios na palma da sua mão\nMenos burocracia, mais estratégia",contato:true},
    ia:[{titulo:"Chega de nota fiscal na gaveta",destaque:"Chega de",apoio:"Documentos digitais, enviados no mesmo dia.",itens:"Envio pelo celular\nConferência pela contabilidade"}],
    draw(R){const {cx,d,P}=R;
     band(cx,0,H,P.bg2,P.bg1);
     ["doc","check","cal"].forEach((k,i)=>{const e=E(R,0.05+i*0.1,0.35);if(e<=0)return;const s=64*backOut(e),xx=430+i*90;cx.globalAlpha=Math.min(1,e*1.5);cx.fillStyle=i?P.chip:"#FFFFFF";rr(cx,xx+32-s/2,292+32-s/2,s,s,14);cx.fill();desenho(cx,k,xx+32,324,s*0.6,i?"#FFFFFF":P.chip);cx.globalAlpha=1;});
     const L=fit(cx,d.titulo,{x:130,y:410,w:820,align:"center",weight:900,caps:d.caps,lh:1.0},96,54,3,280);
     const A=fit(cx,d.apoio,{x:150,y:410+L.h+14,w:780,align:"center",weight:700,lh:1.2},32,24,2,84);
     const ch=50+L.h+14+A.h+40,ec=E(R,0.25,0.5);
     if(ec>0){cx.globalAlpha=ec;cx.fillStyle="#04060D";rr(cx,90,380-(1-ec)*40,900,ch,36);cx.fill();cx.globalAlpha=1;}
     let e=drawText(R,L,{color:"#FFFFFF",hi:d.destaque,hiColor:P.escuro?P.destaque:"#8FA8FF",start:0.45,name:"Título"});e=drawText(R,A,{color:"#D7DEF5",start:e,step:0.04,name:"Apoio"});
     const fy=380+ch+28,fh=Math.max(260,1360-fy),ef=E(R,0.6,0.8);
     if(ef>0){cx.save();cx.globalAlpha=ef;rr(cx,90,fy,900,fh,34);cx.clip();if(IMG.fotoGrupo)cover(cx,IMG.fotoGrupo,90,fy,900,fh,1.06-0.06*ef,0.5,0.35);else{cx.fillStyle=rgba("#FFFFFF",0.14);cx.fillRect(90,fy,900,fh);}cx.restore();cx.globalAlpha=1;}
     const its=linhas(d.itens).slice(0,3);let yy=fy+28;
     its.forEach((it,i)=>{const s=e+0.1+i*0.3,ei=E(R,s,0.4);const I=itemFitL(cx,it,{x:200,y:yy+16,w:400,align:"left"},28,22,2,70);const hh=I.h+32;
      if(ei>0){cx.globalAlpha=ei;const dx=-(1-ei)*60;cx.fillStyle=rgba("#FFFFFF",0.93);rr(cx,120+dx,yy,500,hh,16);cx.fill();cx.fillStyle=P.chip;cx.beginPath();cx.arc(160+dx,yy+hh/2,22,0,Math.PI*2);cx.fill();desenho(cx,"seta",160+dx,yy+hh/2,28,"#FFFFFF");
       setFont(cx,600,I.px);cx.fillStyle="#0B1B3F";cx.textBaseline="top";I.words.forEach(w=>cx.fillText(digW(R,s+0.15,w,I),w.x+dx,w.y));cx.globalAlpha=1;}
      R.boxes.push({name:"Itens",x:120,y:yy,w:500,h:hh});if(I.cut||I.wide)R.cortes.push("Itens");yy+=hh+12;R.fim=Math.max(R.fim,s+0.4);});
     contato(R,90,1395,1.7,!P.escuro);logo(R,790,1435,200,1.8);legal(R,1552,P.sec);}},
   {id:"fotoicones",nome:"Foto + lista com ícones",grupo:"novo",uso:"A foto em cima, a faixa com o título e até 3 pontos com ícones; bom para prazos e condições.",
    campos:["titulo","apoio","itens","nota"],
    padrao:{paleta:"marinho",anim:"palavra",dur:6,caps:true,legal:true,titulo:"Reta final da transação fiscal",apoio:"Últimos dias para regularizar débitos federais.",itens:"Descontos em juros e multas\nPrazos diferenciados para adesão\nAdesão só até o fim do prazo",nota:"artecon.cnt.br"},
    ia:[{titulo:"Parcelamento com desconto",apoio:"Condições especiais para regularizar débitos.",itens:"Entrada reduzida\nJuros e multas menores\nAdesão pelo portal"}],
    draw(R){const {cx,d,P}=R;const claro="#EEF1F6",tinta="#0B1B3F";
     cx.fillStyle=claro;cx.fillRect(0,0,W,H);
     const ef=E(R,0,0.7);cx.globalAlpha=ef;if(IMG.fotoGrupo)cover(cx,IMG.fotoGrupo,0,0,W,780,1.08-0.08*ef,0.5,0.3);else band(cx,0,780,P.bg2,P.bg1);cx.globalAlpha=1;
     const L=fit(cx,d.titulo,{x:90,y:740,w:900,align:"left",weight:900,caps:d.caps,lh:1.02},80,48,2,170);
     const A=fit(cx,d.apoio,{x:90,y:740+L.h+12,w:900,align:"left",weight:500,lh:1.2},32,24,2,80);
     const by=700,bh=40+L.h+12+A.h+36,eb=E(R,0.25,0.45);cx.fillStyle=P.bg1;cx.fillRect(0,by,W*eb,bh);
     let e=drawText(R,L,{color:"#FFFFFF",start:0.45,name:"Título"});e=drawText(R,A,{color:P.sec,start:e,step:0.04,name:"Apoio"});
     const its=linhas(d.itens).slice(0,3);let yy=by+bh+50;
     its.forEach((it,i)=>{const s=e+0.1+i*0.3,ei=E(R,s,0.45);const I=itemFitL(cx,it,{x:200,y:0,w:520,align:"left"},34,26,2,90);const hh=Math.max(90,I.h+20);
      if(ei>0){const k=backOut(ei);cx.globalAlpha=Math.min(1,ei*1.5);cx.fillStyle=P.bg1;cx.beginPath();cx.arc(135,yy+hh/2,40*k,0,Math.PI*2);cx.fill();desenho(cx,DESENHOS[i%4],135,yy+hh/2,44*k,"#FFFFFF");
       setFont(cx,600,I.px);cx.fillStyle=tinta;cx.textBaseline="top";const oy=yy+(hh-I.h)/2;I.words.forEach(w=>cx.fillText(digW(R,s+0.15,w,I),w.x+(1-ei)*40,oy+(w.y)));cx.globalAlpha=1;}
      R.boxes.push({name:"Itens",x:90,y:yy,w:640,h:hh});if(I.cut||I.wide)R.cortes.push("Itens");yy+=hh+22;R.fim=Math.max(R.fim,s+0.45);});
     const ex=820,ey=by+bh+60,ep=E(R,e+0.3,1);if(ep>0){cx.save();cx.strokeStyle=P.bg1;cx.lineWidth=7;cx.lineJoin="round";cx.globalAlpha=0.85;rr(cx,ex,ey,170,230,18);cx.stroke();cx.fillStyle=P.chip;rr(cx,ex+50,ey-16,70,30,10);cx.fill();
       [0,1,2].forEach(j=>{const f=Math.max(0,Math.min(1,ep*3-j));if(f<=0)return;cx.strokeStyle=P.chip;cx.lineWidth=7;cx.beginPath();cx.moveTo(ex+30,ey+70+j*55);cx.lineTo(ex+30+110*f,ey+70+j*55);cx.stroke();});cx.restore();}
     logo(R,90,1440,200,1.6,"cor");
     if(d.nota){const en=E(R,1.7,0.4);setFont(cx,700,28);cx.globalAlpha=en;cx.fillStyle=tinta;const tw=Math.min(cx.measureText(d.nota).width,520);cx.fillText(d.nota,990-tw,1478,520);cx.globalAlpha=1;R.boxes.push({name:"Nota",x:990-tw,y:1478,w:tw,h:32});}
     legal(R,1552,"#3A4863");}},
   {id:"numerogrande",nome:"Número gigante",grupo:"novo",uso:"Uma pergunta, o título e um número enorme que conta até o valor; o número precisa estar no texto.",
    campos:["eyebrow","titulo","numero","apoio","pessoa","cta"],
    padrao:{paleta:"claro",anim:"palavra",dur:5,caps:true,legal:true,eyebrow:"Sua empresa está pagando imposto demais?",titulo:"Como reduzir seus custos de forma",numero:"100%",apoio:"legal",pessoa:"duplaA",cta:"Leia a legenda"},
    ia:[{eyebrow:"Você sabe quanto paga de imposto?",titulo:"A carga sobre a folha pode passar de",numero:"30%",apoio:"do salário"}],
    draw(R){const {cx,d,P}=R;
     band(cx,0,H,P.bg1,P.bg2);cx.strokeStyle=rgba(P.texto,0.05);cx.lineWidth=2;for(let i=-H;i<W;i+=90){cx.beginPath();cx.moveTo(i,0);cx.lineTo(i+H*0.6,H);cx.stroke();}
     person(R,d.pessoa,760,1600,780,0.6);band(cx,1380,1600,rgba(P.bg2,0),P.bg2);cx.fillStyle=P.bg2;cx.fillRect(0,1600,W,H-1600);
     const Y=fit(cx,d.eyebrow,{x:90,y:300,w:900,align:"left",weight:500,lh:1.15},40,30,2,96);let e=drawText(R,Y,{color:P.sec,start:0.1,step:0.05,name:"Rótulo"});
     const L=fit(cx,d.titulo,{x:90,y:300+Y.h+16,w:900,align:"left",weight:800,caps:d.caps,lh:1.05},64,42,2,140);e=drawText(R,L,{color:P.texto,start:e,name:"Título"});
     const ny=300+Y.h+16+L.h+6;let px=360;setFont(cx,900,px);while(cx.measureText(d.numero||"").width>940&&px>120){px-=10;setFont(cx,900,px);}
     const m=/^([^\d]*)([\d.,]+)(.*)$/.exec(d.numero||""),en=E(R,e,0.9);let shown=d.numero||"";
     if(m){const alvo=parseFloat(m[2].replace(/\./g,"").replace(",","."));if(!isNaN(alvo)){const casas=(m[2].split(",")[1]||"").length,v=alvo*en;shown=m[1]+(casas?v.toFixed(casas).replace(".",","):Math.round(v).toLocaleString("pt-BR"))+m[3];}}
     cx.globalAlpha=Math.min(1,en*2);cx.fillStyle=P.destaque;cx.textBaseline="top";cx.save();const sc=0.85+0.15*backOut(en);cx.translate(82,ny);cx.scale(sc,sc);cx.fillText(shown,0,0);cx.restore();cx.globalAlpha=1;
     R.boxes.push({name:"Número",x:82,y:ny,w:Math.min(940,cx.measureText(d.numero||"").width),h:px*0.85});R.fim=Math.max(R.fim,e+0.9);
     const A=fit(cx,d.apoio,{x:90,y:ny+px*0.86+4,w:900,align:"left",weight:900,caps:true,lh:1.0},110,56,2,230);drawText(R,A,{color:P.texto,start:e+0.6,name:"Apoio"});
     cta(R,560,1440,430,92,1.8);logo(R,90,1440,200,1.6);legal(R,1552,P.sec);}},
   {id:"telejornal",nome:"Plantão (telejornal)",grupo:"novo",uso:"Mudança urgente como no telejornal: a tarja do plantão, a manchete e uma faixa de texto correndo embaixo.",
    campos:["eyebrow","titulo","destaque","apoio","nota"],
    padrao:{paleta:"marinho",anim:"palavra",dur:6,caps:false,legal:true,eyebrow:"Plantão fiscal",titulo:"Prazo de entrega da declaração foi prorrogado",destaque:"prorrogado",apoio:"Confira o novo calendário · Veja quem precisa entregar · Fale com a sua contabilidade",nota:"Fonte: Receita Federal"},
    ia:[{eyebrow:"Plantão fiscal",titulo:"Nova regra para emissão de notas fiscais",destaque:"Nova regra",apoio:"O que muda na emissão · Quem é afetado · Quando começa a valer"}],
    draw(R){const {cx,d,P,t}=R;
     cx.fillStyle=P.bg1;cx.fillRect(0,0,W,H);cx.globalAlpha=E(R,0,0.5);cover(cx,IMG.escritorio,0,0,W,H,zoomOf(R));cx.globalAlpha=1;band(cx,0,H,rgba(P.bg1,0.35),rgba(P.bg1,0.92));
     logo(R,790,280,200,0.1);
     const tag=(d.eyebrow||"").toLocaleUpperCase("pt-BR");setFont(cx,900,34);try{cx.letterSpacing="3px";}catch(_){}const tw=Math.min(cx.measureText(tag).width,760)+150,et=E(R,0.15,0.35);
     cx.fillStyle="#BC151B";cx.fillRect(0,880,tw*et,78);if(et>0.6){cx.globalAlpha=(et-0.6)/0.4;cx.fillStyle="#FFFFFF";cx.textBaseline="middle";cx.fillText(tag,100,920,760);const pul=0.5+0.5*Math.sin(t*6);cx.globalAlpha*=0.5+0.5*pul;cx.beginPath();cx.arc(60,919,12,0,Math.PI*2);cx.fill();cx.textBaseline="top";cx.globalAlpha=1;}
     try{cx.letterSpacing="0px";}catch(_){}R.boxes.push({name:"Rótulo",x:0,y:880,w:tw,h:78});
     const L=fit(cx,d.titulo,{x:90,y:1000,w:880,align:"left",weight:800,caps:d.caps,lh:1.08},66,44,3,230);const bh=L.h+64,eb=E(R,0.4,0.45);
     cx.save();cx.beginPath();cx.rect(0,958+bh*(1-eb),W-50,bh*eb);cx.clip();cx.fillStyle="#FFFFFF";cx.fillRect(0,958,W-50,bh);cx.restore();
     cx.fillStyle="#00AEEF";cx.fillRect(0,958,(W-50)*eb*0.3,8);cx.fillStyle="#FFD700";cx.fillRect((W-50)*eb*0.3,958,(W-50)*eb*0.1,8);
     const e=drawText(R,L,{color:"#0B1B3F",hi:d.destaque,hiColor:"#BC151B",start:0.65,name:"Título"});
     const ty=958+bh,eT=E(R,e,0.35);cx.fillStyle=P.bg1;cx.fillRect(0,ty,(W-50)*eT,72);
     if(eT>0.5){const txt=(d.apoio||"")+"     ·     ";setFont(cx,600,30);const lw=cx.measureText(txt).width;const off=t>R.dur?0:((t-e)*150)%lw;cx.save();cx.beginPath();cx.rect(0,ty,W-50,72);cx.clip();cx.fillStyle="#FFFFFF";cx.textBaseline="middle";cx.globalAlpha=Math.min(1,(eT-0.5)*2);
      for(let x=90-off;x<W;x+=lw)cx.fillText(txt,x,ty+37);cx.restore();cx.textBaseline="top";cx.globalAlpha=1;}
     R.boxes.push({name:"Apoio",x:0,y:ty,w:W-50,h:72});R.fim=Math.max(R.fim,e+0.4);
     if(d.nota){const en=E(R,e+0.3,0.4);setFont(cx,600,26);cx.globalAlpha=en;cx.fillStyle=P.sec;cx.fillText(d.nota,90,ty+96,900);cx.globalAlpha=1;R.boxes.push({name:"Nota",x:90,y:ty+96,w:900,h:30});}
     legal(R,1552,P.sec);}},
   {id:"notificacoes",nome:"Lembretes no celular",grupo:"novo",uso:"Obrigações e prazos como notificações que chegam uma a uma (até 4); rótulo genérico, sem órgão nem aplicativo.",
    campos:["eyebrow","titulo","itens","cta"],
    padrao:{paleta:"eletrico",anim:"palavra",dur:6,caps:false,legal:true,eyebrow:"Lembrete fiscal",titulo:"Obrigações desta semana",itens:"DAS do Simples Nacional\nDCTFWeb e eSocial em dia\nNotas fiscais enviadas à contabilidade",cta:"Fale com a gente"},
    ia:[{eyebrow:"Lembrete fiscal",titulo:"Antes de fechar o mês",itens:"Folha de pagamento conferida\nGuias pagas até o vencimento\nExtratos enviados"}],
    draw(R){const {cx,d,P,t}=R;
     band(cx,0,H,P.bg1,P.bg2);cx.fillStyle=rgba(P.destaque,0.12);cx.beginPath();cx.arc(200,1300,380,0,Math.PI*2);cx.fill();cx.beginPath();cx.arc(940,420,260,0,Math.PI*2);cx.fill();
     const es=E(R,0,0.45);if(es>0){cx.save();cx.globalAlpha=es;cx.translate(540,360);cx.rotate(Math.sin(t*7)*0.25*Math.max(0,1-t/1.6));cx.fillStyle=P.chip;cx.beginPath();cx.arc(0,0,74*backOut(es),0,Math.PI*2);cx.fill();desenho(cx,"sino",0,0,76,P.chipTxt);cx.restore();}
     const L=fit(cx,d.titulo,{x:90,y:470,w:900,align:"center",weight:800,caps:d.caps,lh:1.06},72,46,2,160);let e=drawText(R,L,{color:P.texto,start:0.3,name:"Título"});
     const its=linhas(d.itens).slice(0,4),rot=(d.eyebrow||"Lembrete").toLocaleUpperCase("pt-BR");let yy=470+L.h+50;const claro=!P.escuro;
     its.forEach((it,i)=>{const I=itemFitL(cx,it,{x:230,y:0,w:700,align:"left"},32,24,2,84);const hh=Math.max(128,I.h+70),s=e+0.05+i*0.28,ei=E(R,s,0.5);
      if(ei>0){const dy=-(1-backOut(ei))*160,pul=i===its.length-1?1+0.03*Math.max(0,Math.sin((t-s-0.5)*6))*Math.max(0,1-(t-s-0.5)):1;cx.save();cx.globalAlpha=Math.min(1,ei*1.6);cx.translate(540,yy+hh/2);cx.scale(pul,pul);cx.translate(-540,-(yy+hh/2));
       cx.shadowColor="rgba(0,0,0,.18)";cx.shadowBlur=24;cx.shadowOffsetY=6;cx.fillStyle=claro?"#FFFFFF":rgba("#FFFFFF",0.94);rr(cx,90,yy+dy,900,hh,32);cx.fill();cx.shadowColor="transparent";cx.shadowBlur=0;cx.shadowOffsetY=0;
       cx.fillStyle=P.chip;rr(cx,122,yy+dy+28,76,76,20);cx.fill();desenho(cx,"sino",160,yy+dy+66,42,"#FFFFFF");
       setFont(cx,800,21);cx.fillStyle="#6B7590";cx.textBaseline="top";try{cx.letterSpacing="2px";}catch(_){}cx.fillText(rot,230,yy+dy+26,560);try{cx.letterSpacing="0px";}catch(_){}setFont(cx,500,21);const ag="agora";cx.fillText(ag,960-cx.measureText(ag).width,yy+dy+26);
       setFont(cx,600,I.px);cx.fillStyle="#0B1B3F";I.words.forEach(w=>cx.fillText(digW(R,s+0.2,w,I),w.x,yy+dy+58+w.y));cx.restore();}
      R.boxes.push({name:"Itens",x:90,y:yy,w:900,h:hh});if(I.cut||I.wide)R.cortes.push("Itens");yy+=hh+20;R.fim=Math.max(R.fim,s+0.5);});
     cta(R,90,1440,430,92,R.fim+0.1);logo(R,790,1448,190,R.fim);legal(R,1552,P.sec);}},
   {id:"busca",nome:"Barra de busca",grupo:"novo",uso:"A dúvida do cliente digitada numa barra de pesquisa e a resposta da contabilidade num cartão que sobe.",
    campos:["titulo","eyebrow","apoio","cta"],
    padrao:{paleta:"claro",anim:"palavra",dur:6,caps:false,legal:true,titulo:"MEI pode ter funcionário?",eyebrow:"Resposta da contabilidade",apoio:"Pode, com limite: um empregado, com salário mínimo ou o piso da categoria, e os encargos em dia.",cta:"Envie sua dúvida"},
    ia:[{titulo:"Quem paga o IBS?",eyebrow:"Resposta da contabilidade",apoio:"O consumidor final, embutido no preço; a empresa recolhe e abate o que já pagou nas compras."}],
    draw(R){const {cx,d,P,t}=R;
     band(cx,0,H,P.bg1,P.bg2);logo(R,90,280,190,0.05);
     const R2={...R,A:R.A==="junto"?"junto":"maquina"};const L=fit(cx,d.titulo,{x:150,y:0,w:700,align:"left",weight:600,lh:1.2},44,28,4,230);const bh=Math.max(124,L.h+64),by=470;
     const eb=E(R,0.1,0.45),bw=900*(0.3+0.7*eb);if(eb>0){cx.globalAlpha=Math.min(1,eb*1.5);cx.shadowColor="rgba(1,31,72,.18)";cx.shadowBlur=30;cx.shadowOffsetY=8;cx.fillStyle="#FFFFFF";rr(cx,540-bw/2,by,bw,bh,bh/2>62?40:bh/2);cx.fill();cx.shadowColor="transparent";cx.shadowBlur=0;cx.shadowOffsetY=0;cx.globalAlpha=1;}
     const L2=fit(cx,d.titulo,{x:150,y:by+32,w:700,align:"left",weight:600,lh:1.2},44,28,4,230);const e=drawText(R2,L2,{color:"#0B1B3F",start:0.55,name:"Título"});R.fim=Math.max(R.fim||0,R2.fim);
     if(t<e+0.8||Math.floor(t*2.2)%2===0){const lw=L2.words[L2.words.length-1];if(lw&&t>=0.55){setFont(cx,600,L2.px);const n=Math.floor((t-0.55)/0.028);let cxp=lw.x+cx.measureText(lw.txt).width+6,cyp=lw.y;
       if(n<L2.chars){const w=L2.words.find(w=>n>=w.ci&&n<w.ci+w.txt.length+1)||lw;cxp=w.x+cx.measureText(w.txt.slice(0,Math.max(0,n-w.ci))).width+4;cyp=w.y;}cx.fillStyle=P.chip;cx.fillRect(cxp,cyp+4,4,L2.px);}}
     const ek=E(R,e+0.1,0.3),pul=ek>0&&ek<1?1+0.25*Math.sin(ek*Math.PI):1;if(eb>0){cx.save();cx.globalAlpha=Math.min(1,eb*1.5);cx.fillStyle=P.chip;cx.beginPath();cx.arc(540+bw/2-62,by+bh/2,40*pul,0,Math.PI*2);cx.fill();desenho(cx,"lupa",540+bw/2-62,by+bh/2,44,"#FFFFFF");cx.restore();}
     const cy=by+bh+56,A=fit(cx,d.apoio,{x:140,y:cy+92,w:800,align:"left",weight:500,lh:1.3},40,28,6,330),ch=92+A.h+50,ec=E(R,e+0.35,0.5);
     if(ec>0){cx.globalAlpha=ec;const dy=(1-ec)*80;cx.shadowColor="rgba(1,31,72,.15)";cx.shadowBlur=30;cx.shadowOffsetY=10;cx.fillStyle=P.escuro?rgba("#FFFFFF",0.1):"#FFFFFF";rr(cx,90,cy+dy,900,ch,32);cx.fill();cx.shadowColor="transparent";cx.shadowBlur=0;cx.shadowOffsetY=0;
      cx.fillStyle=P.destaque;rr(cx,90,cy+dy+40,10,ch-80,5);cx.fill();setFont(cx,800,24);try{cx.letterSpacing="3px";}catch(_){}cx.fillText((d.eyebrow||"").toLocaleUpperCase("pt-BR"),140,cy+dy+40,800);try{cx.letterSpacing="0px";}catch(_){}cx.globalAlpha=1;}
     R.boxes.push({name:"Rótulo",x:140,y:cy+40,w:800,h:30});if(ec>0){cx.save();cx.translate(0,(1-ec)*80);drawText(R,A,{color:P.texto,start:e+0.6,step:0.03,name:"Apoio"});cx.restore();}else R.fim=Math.max(R.fim,e+0.6+A.words.length*0.03+0.25);
     cta(R,90,1440,430,92,R.fim+0.1);legal(R,1552,P.sec);}},
   {id:"linhatempo",nome:"Linha do tempo",grupo:"novo",uso:"Etapas ou marcos em ordem (até 6), com a linha desenhada e cada marco acendendo; escreva “marco: o que acontece”.",
    campos:["titulo","destaque","itens","nota"],
    padrao:{paleta:"marinho",anim:"palavra",dur:7,caps:false,legal:true,titulo:"A transição da Reforma Tributária",destaque:"Reforma Tributária",itens:"Primeiro: CBS e IBS em fase de teste\nDepois: CBS no lugar de PIS e Cofins\nAos poucos: ICMS e ISS diminuem\nNo fim: o modelo novo completo",nota:"Fonte: Lei Complementar"},
    ia:[{titulo:"Abrir empresa, passo a passo",itens:"Consulta: nome e atividade\nRegistro: contrato e CNPJ\nInscrições: estado e município\nPronto: alvará e primeira nota"}],
    draw(R){const {cx,d,P,t}=R;
     band(cx,0,H,P.bg1,P.bg2);logo(R,790,280,190,0.05);
     const L=fit(cx,d.titulo,{x:90,y:400,w:900,align:"left",weight:800,caps:d.caps,lh:1.06},78,48,3,250);const e=drawText(R,L,{color:P.texto,hi:d.destaque,hiColor:P.destaque,start:0.2,name:"Título"});
     const its=linhas(d.itens).slice(0,6),n=Math.max(1,its.length),y0=400+L.h+70,y1=1450,step=Math.min(230,(y1-y0)/n),pl=E(R,e,0.35+0.25*n);
     cx.strokeStyle=rgba(P.texto,0.18);cx.lineWidth=6;cx.beginPath();cx.moveTo(150,y0);cx.lineTo(150,y0+step*(n-0.5));cx.stroke();
     cx.strokeStyle=P.destaque;cx.lineWidth=6;cx.beginPath();cx.moveTo(150,y0);cx.lineTo(150,y0+step*(n-0.5)*pl);cx.stroke();
     its.forEach((it,i)=>{const p=i/n,ny=y0+step*i+18,on=Math.max(0,Math.min(1,(pl-p)*n*1.5));const k=it.indexOf(":"),marco=k>0&&k<30?it.slice(0,k).trim():"",resto=k>0&&k<30?it.slice(k+1).trim():it;
      if(on>0){cx.fillStyle=P.destaque;cx.beginPath();cx.arc(150,ny,18*backOut(on),0,Math.PI*2);cx.fill();cx.fillStyle=P.bg1;cx.beginPath();cx.arc(150,ny,7*on,0,Math.PI*2);cx.fill();}
      const mh=marco?54:0;const I=itemFitL(cx,resto,{x:210,y:ny-20+mh,w:780,align:"left",weight:500},38,26,2,Math.max(40,step-mh-14));
      if(on>0){cx.globalAlpha=on;const dx=(1-on)*50;if(marco){setFont(cx,900,44);cx.fillStyle=P.destaque;cx.textBaseline="top";cx.fillText(marco,210+dx,ny-24,780);}setFont(cx,500,I.px);cx.fillStyle=P.texto;I.words.forEach(w=>cx.fillText(w.txt,w.x+dx,w.y));cx.globalAlpha=1;}
      R.boxes.push({name:"Itens",x:210,y:ny-22,w:780,h:mh+I.h});if(I.cut||I.wide)R.cortes.push("Itens");});R.fim=Math.max(R.fim,e+0.35+0.25*n+0.2);
     if(d.nota){const en=E(R,R.fim,0.4);setFont(cx,600,26);cx.globalAlpha=en;cx.fillStyle=P.sec;cx.fillText(d.nota,90,1490,900);cx.globalAlpha=1;R.boxes.push({name:"Nota",x:90,y:1490,w:900,h:30});}
     legal(R,1552,P.sec);}}
  ];
  MAIS2.forEach(m=>{MOLDES.push(m);M[m.id]=m;});
  /* mais 8 da pesquisa: calendário, cupom, rosca, isto ou aquilo, conversa, carimbo, tipografia cinética e post-it */
  const MESES=["JAN","FEV","MAR","ABR","MAI","JUN","JUL","AGO","SET","OUT","NOV","DEZ"],MESES_NOME=["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
  // o ano do calendário: o que bate com o dia da semana escrito (perto de hoje) ou, sem ele, a próxima vez que a data chega
  function anoDaData(dia,mi,sem){const hoje=new Date(),y0=hoje.getFullYear(),nomes=["dom","seg","ter","qua","qui","sex","s"];const s=String(sem||"").toLocaleLowerCase("pt-BR").normalize("NFD").replace(/[̀-ͯ]/g,"");
    const k=s?nomes.findIndex(n=>s.startsWith(n)):-1;if(k>=0){const ok=[y0,y0+1,y0-1].find(y=>new Date(y,mi,dia).getDay()===k);if(ok!==undefined)return ok;}
    return new Date(y0,mi,dia)<new Date(y0,hoje.getMonth(),hoje.getDate()-45)?y0+1:y0;}
  function larguraReal(cx,L){setFont(cx,L.weight,L.px,L.fam,L.italic);let m=0;L.words.forEach(w=>{m=Math.max(m,w.x+cx.measureText(w.txt).width-L.x);});return m;}
  function contar(txt,e){const m=/^([^\d]*)([\d.,]+)(.*)$/.exec(txt||"");if(!m)return {txt:txt||"",v:NaN};const alvo=parseFloat(m[2].replace(/\./g,"").replace(",","."));if(isNaN(alvo))return {txt,v:NaN};
    const casas=(m[2].split(",")[1]||"").length,v=alvo*e;return {txt:m[1]+(casas?v.toFixed(casas).replace(".",","):Math.round(v).toLocaleString("pt-BR"))+m[3],v:alvo};}
  const MONO="\"Courier New\", monospace";
  const MAIS3=[
   {id:"calendario",nome:"Calendário circulado",grupo:"novo",uso:"O mês inteiro, os dias entrando e a data circulada à mão; para vencimentos e datas que não podem passar.",
    campos:["eyebrow","titulo","destaque","dia","mes","semana","apoio","cta"],
    padrao:{paleta:"claro",anim:"palavra",dur:6,caps:false,legal:true,eyebrow:"Anote na agenda",titulo:"Vencimento do DAS do Simples Nacional",destaque:"DAS",dia:"20",mes:"JAN",semana:"",apoio:"Pague em dia e evite multa e juros sobre a guia.",cta:"Fale com a gente"},
    ia:[{eyebrow:"Anote na agenda",titulo:"Último dia para enviar os documentos do mês",dia:"5",mes:"FEV",apoio:"Com tudo enviado, a folha e as guias saem no prazo."}],
    draw(R){const {cx,d,P,t}=R;
     band(cx,0,H,P.bg1,P.bg2);const tinta=P.escuro?P.texto:"#0B1B3F";
     const ey=(d.eyebrow||"").toLocaleUpperCase("pt-BR"),ee=E(R,0.05,0.4);if(ey){setFont(cx,800,26);try{cx.letterSpacing="3px";}catch(_){}const tw=Math.min(cx.measureText(ey).width,700);cx.globalAlpha=ee;cx.fillStyle=P.chip;rr(cx,90,280,tw+56,56,28);cx.fill();cx.fillStyle=P.chipTxt;cx.textBaseline="middle";cx.fillText(ey,118,309,700);cx.textBaseline="top";try{cx.letterSpacing="0px";}catch(_){}cx.globalAlpha=1;R.boxes.push({name:"Rótulo",x:90,y:280,w:tw+56,h:56});}
     const L=fit(cx,d.titulo,{x:90,y:364,w:900,align:"left",weight:800,caps:d.caps,lh:1.06},70,46,2,156);let e=drawText(R,L,{color:tinta,hi:d.destaque,hiColor:P.destaque,start:0.2,name:"Título"});
     const mi=MESES.indexOf(String(d.mes||"").toLocaleUpperCase("pt-BR").slice(0,3)),dia=parseInt(d.dia,10),y=364+L.h+44;
     const ec=E(R,0.3,0.5);cx.globalAlpha=ec;cx.shadowColor="rgba(1,31,72,.16)";cx.shadowBlur=30;cx.shadowOffsetY=10;cx.fillStyle="#FFFFFF";
     if(mi<0||!(dia>=1&&dia<=31)){rr(cx,90,y,900,420,36);cx.fill();cx.shadowColor="transparent";cx.shadowBlur=0;cx.shadowOffsetY=0;setFont(cx,900,200);cx.fillStyle=P.chip;cx.textAlign="center";cx.fillText(`${d.dia||""} ${d.mes||""}`.trim(),540,y+100,820);cx.textAlign="left";cx.globalAlpha=1;R.boxes.push({name:"Data",x:90,y,w:900,h:420});}
     else{const ano=anoDaData(dia,mi,d.semana),ini=new Date(ano,mi,1).getDay(),nd=new Date(ano,mi+1,0).getDate(),linhasN=Math.ceil((ini+nd)/7),ch=96+56+linhasN*84+26;
      rr(cx,90,y,900,ch,36);cx.fill();cx.shadowColor="transparent";cx.shadowBlur=0;cx.shadowOffsetY=0;cx.fillStyle=P.chip;cx.save();rr(cx,90,y,900,ch,36);cx.clip();cx.fillRect(90,y,900,90);cx.restore();
      setFont(cx,900,44);cx.fillStyle=P.chipTxt;cx.textAlign="center";cx.textBaseline="middle";cx.fillText(MESES_NOME[mi].toLocaleUpperCase("pt-BR"),540,y+47);
      setFont(cx,800,26);cx.fillStyle="#6B7590";["D","S","T","Q","Q","S","S"].forEach((s,i)=>cx.fillText(s,90+64+i*128.6,y+96+28));
      for(let k=1;k<=nd;k++){const pos=ini+k-1,col=pos%7,row=Math.floor(pos/7),ek=E(R,0.45+k*0.018,0.25);if(ek<=0)continue;cx.globalAlpha=ec*ek;setFont(cx,k===dia?900:600,34);cx.fillStyle=k===dia?P.chip:"#1E2A47";cx.fillText(String(k),90+64+col*128.6,y+96+56+row*84+42+(1-ek)*14);}
      cx.textAlign="left";cx.textBaseline="top";cx.globalAlpha=1;R.boxes.push({name:"Data",x:90,y,w:900,h:ch});
      const pos=ini+dia-1,ox=90+64+(pos%7)*128.6,oy=y+96+56+Math.floor(pos/7)*84+42,eo=E(R,1.1,0.7);
      if(eo>0){cx.save();cx.strokeStyle="#D7263D";cx.lineWidth=7;cx.lineCap="round";cx.beginPath();for(let i=0;i<=60*eo;i++){const a=-2.2+i/60*Math.PI*2.15,rr2=1+0.06*Math.sin(i*0.35);const px=ox+Math.cos(a)*62*rr2,py=oy+Math.sin(a)*46*rr2;i?cx.lineTo(px,py):cx.moveTo(px,py);}cx.stroke();cx.restore();}
      R.fim=Math.max(R.fim,1.8);e=Math.max(e,1.8);
      const A=fit(cx,d.apoio,{x:90,y:y+ch+34,w:900,align:"left",weight:500,lh:1.25},36,26,2,96);drawText(R,A,{color:P.escuro?P.sec:"#3A4863",start:e,step:0.04,name:"Apoio"});}
     cta(R,90,1440,430,92,R.fim+0.1);logo(R,790,1448,190,1.6);legal(R,1552,P.sec);}},
   {id:"cupom",nome:"Cupom fiscal",grupo:"novo",uso:"Um comprovante impresso linha a linha: os itens (com “ · valor” só se o valor estiver no texto) e a conclusão embaixo.",
    campos:["eyebrow","titulo","itens","apoio","nota"],
    padrao:{paleta:"marinho",anim:"palavra",dur:6,caps:false,legal:true,eyebrow:"Comprovante do mês",titulo:"O que a contabilidade entrega todo mês",itens:"Folha de pagamento\nGuias de impostos\nObrigações acessórias\nBalancete mensal",apoio:"Tudo conferido e no prazo",nota:"artecon.cnt.br"},
    ia:[{eyebrow:"Comprovante da abertura",titulo:"Abrir empresa com a contabilidade",itens:"Escolha do regime\nRegistro e CNPJ\nInscrições e alvará",apoio:"Empresa pronta para emitir nota"}],
    draw(R){const {cx,d,P,t}=R;
     band(cx,0,H,P.bg1,P.bg2);cx.fillStyle=rgba(P.texto,0.04);for(let i=0;i<14;i++){cx.fillRect(0,i*140,W,2);}
     const L=fit(cx,d.titulo,{x:90,y:290,w:900,align:"center",weight:800,caps:d.caps,lh:1.06},64,38,4,230);let e=drawText(R,L,{color:P.texto,start:0.15,name:"Título"});
     const its=linhas(d.itens).slice(0,5),x=130,w=820,y0=290+L.h+50,pad=56;
     const rows=[];let yy=y0+pad;const add=(h,f)=>{rows.push({y:yy,h,f});yy+=h;};
     const ey=(d.eyebrow||"").toLocaleUpperCase("pt-BR");if(ey)add(74,(a)=>{setFont(cx,800,36,MONO);cx.fillStyle="#111";cx.textAlign="center";cx.fillText(ey,540,a,w-2*pad);cx.textAlign="left";});
     add(34,(a)=>{cx.strokeStyle="#9AA3B5";cx.lineWidth=3;cx.setLineDash([10,8]);cx.beginPath();cx.moveTo(x+pad,a+16);cx.lineTo(x+w-pad,a+16);cx.stroke();cx.setLineDash([]);});
     its.forEach((it,i)=>{const k=it.lastIndexOf(" · "),txt=k>0?it.slice(0,k):it,val=k>0?it.slice(k+3):"";setFont(cx,700,38,MONO);const vw=val?cx.measureText(val).width:40;let px=38;while(px>24&&cx.measureText(txt).width>w-2*pad-vw-40){px-=2;setFont(cx,700,px,MONO);}
      if(cx.measureText(txt).width>w-2*pad-vw-40)R.cortes.push("Itens");
      add(80,(a)=>{setFont(cx,700,px,MONO);cx.fillStyle="#111";cx.fillText(txt,x+pad,a+18,w-2*pad-vw-40);const tw=Math.min(cx.measureText(txt).width,w-2*pad-vw-40);cx.fillStyle="#9AA3B5";for(let dx=x+pad+tw+12;dx<x+w-pad-vw-14;dx+=14)cx.fillRect(dx,a+48,4,4);
       if(val){setFont(cx,800,38,MONO);cx.fillStyle="#111";cx.fillText(val,x+w-pad-vw,a+18);}else desenho(cx,"check",x+w-pad-20,a+38,42,"#1F8A4C");});});
     add(34,(a)=>{cx.strokeStyle="#9AA3B5";cx.lineWidth=3;cx.setLineDash([10,8]);cx.beginPath();cx.moveTo(x+pad,a+16);cx.lineTo(x+w-pad,a+16);cx.stroke();cx.setLineDash([]);});
     let A=null;if(d.apoio){const ap=(d.apoio||"").toLocaleUpperCase("pt-BR"),oA={x:x+pad,y:0,w:w-2*pad,align:"center",weight:900,lh:1.2,fam:MONO};for(let px=40;px>=24;px-=2){A=layout(cx,ap,{...oA,px});if(A.nl<=3&&!A.wide)break;}if(A.nl>3)A=layout(cx,ap,{...oA,px:24,maxLines:3});if(A.cut||A.wide)R.cortes.push("Apoio");
      add(A.h+34,(a)=>{setFont(cx,900,A.px,MONO);cx.fillStyle="#111";A.words.forEach(wd=>cx.fillText(wd.txt,wd.x,a+10+wd.y));});}
     add(150,(a)=>{let bx=x+pad+40;const fim=x+w-pad-40;let s=7;cx.fillStyle="#111";while(bx<fim){s=(s*37+11)%101;const bw=2+s%4*2;cx.fillRect(bx,a+24,bw,104);bx+=bw+3+(s>>3)%4;}});
     const hTot=yy-y0+pad,pr=E(R,e-0.2,0.5+0.28*rows.length),hv=hTot*pr;
     if(pr>0){cx.save();cx.shadowColor="rgba(0,0,0,.25)";cx.shadowBlur=30;cx.shadowOffsetY=10;cx.fillStyle="#FBFBF7";cx.beginPath();cx.moveTo(x,y0);cx.lineTo(x+w,y0);cx.lineTo(x+w,y0+hv);
       const dente=24;for(let dx=x+w;dx>x;dx-=dente){cx.lineTo(dx-dente/2,y0+hv-14);cx.lineTo(dx-dente,y0+hv);}cx.closePath();cx.fill();cx.restore();
       cx.fillStyle="#2B3448";cx.fillRect(x-24,y0-14,w+48,22);
       cx.save();cx.beginPath();cx.rect(x,y0,w,Math.max(0,hv-14));cx.clip();cx.textBaseline="top";rows.forEach(r=>{if(r.y+r.h*0.6<y0+hv)r.f(r.y);});cx.restore();}
     R.boxes.push({name:"Itens",x,y:y0,w,h:hTot});R.fim=Math.max(R.fim,e-0.2+0.5+0.28*rows.length);
     logo(R,90,1448,190,R.fim);
     if(d.nota){const en=E(R,R.fim,0.4);setFont(cx,700,28);cx.globalAlpha=en;cx.fillStyle=P.sec;const tw=Math.min(cx.measureText(d.nota).width,520);cx.fillText(d.nota,990-tw,1478,520);cx.globalAlpha=1;R.boxes.push({name:"Nota",x:990-tw,y:1478,w:tw,h:32});}
     legal(R,1552,P.sec);}},
   {id:"rosca",nome:"Rosca de percentual",grupo:"novo",uso:"Um percentual num anel que se completa e conta até o valor; o número precisa estar no texto conferido.",
    campos:["eyebrow","titulo","numero","apoio","nota","cta"],
    padrao:{paleta:"marinho",anim:"palavra",dur:5,caps:false,legal:true,eyebrow:"Você sabia?",titulo:"Alíquota de referência estimada do IVA dual",numero:"28%",apoio:"A soma da CBS com o IBS, segundo estimativa do governo federal.",nota:"Fonte: Ministério da Fazenda",cta:"Leia na legenda"},
    ia:[{eyebrow:"Você sabia?",titulo:"Parte do preço que vira imposto",numero:"40%",apoio:"Em alguns produtos, a carga tributária passa disso.",nota:"Fonte: indique a fonte oficial"}],
    draw(R){const {cx,d,P}=R;
     band(cx,0,H,P.bg1,P.bg2);
     const Y=fit(cx,(d.eyebrow||"").toLocaleUpperCase("pt-BR"),{x:90,y:290,w:900,align:"center",weight:800,lh:1.1},30,24,1,40);let e=drawText(R,Y,{color:P.destaque,start:0.05,step:0.05,name:"Rótulo"});
     const L=fit(cx,d.titulo,{x:90,y:290+Y.h+18,w:900,align:"center",weight:800,caps:d.caps,lh:1.06},64,42,3,210);e=drawText(R,L,{color:P.texto,start:e,name:"Título"});
     const r=270,cy=290+Y.h+18+L.h+60+r+40,eg=E(R,e,1.1),c=contar(d.numero,eg),pct=/%/.test(d.numero||"")?Math.max(0,Math.min(1,c.v/100)):1;
     cx.lineCap="round";cx.lineWidth=84;cx.strokeStyle=rgba(P.texto,0.12);cx.beginPath();cx.arc(540,cy,r,0,Math.PI*2);cx.stroke();
     if(eg>0&&pct>0){const g=cx.createLinearGradient(310,cy-r,770,cy+r);g.addColorStop(0,P.destaque);g.addColorStop(1,P.chip);cx.strokeStyle=g;cx.beginPath();cx.arc(540,cy,r,-Math.PI/2,-Math.PI/2+Math.PI*2*pct*eg*0.9999);cx.stroke();}
     let px=150;setFont(cx,900,px);while(cx.measureText(d.numero||"").width>r*1.5&&px>60){px-=6;setFont(cx,900,px);}
     cx.globalAlpha=Math.min(1,E(R,e,0.4));cx.fillStyle=P.texto;cx.textAlign="center";cx.textBaseline="middle";cx.fillText(c.txt,540,cy+4);cx.textAlign="left";cx.textBaseline="top";cx.globalAlpha=1;
     R.boxes.push({name:"Número",x:540-r-42,y:cy-r-42,w:2*r+84,h:2*r+84});R.fim=Math.max(R.fim,e+1.1);
     const A=fit(cx,d.apoio,{x:90,y:cy+r+80,w:900,align:"center",weight:500,lh:1.25},36,26,2,96);e=drawText(R,A,{color:P.sec,start:e+0.7,step:0.04,name:"Apoio"});
     if(d.nota){const ny=cy+r+80+A.h+16;setFont(cx,600,26);cx.globalAlpha=E(R,e,0.4);cx.fillStyle=P.sec;cx.textAlign="center";cx.fillText(d.nota,540,ny,900);cx.textAlign="left";cx.globalAlpha=1;R.boxes.push({name:"Nota",x:90,y:ny,w:900,h:30});}
     cta(R,90,1448,430,88,R.fim+0.1);logo(R,790,1452,190,1.6);legal(R,1552,P.sec);}},
   {id:"istoouaquilo",nome:"Isto ou aquilo",grupo:"novo",uso:"Duas opções lado a lado; a da direita é a recomendada (acende com o visto) e a linha de apoio explica por quê.",
    campos:["titulo","destaque","antes","depois","apoio","nota"],
    padrao:{paleta:"eletrico",anim:"palavra",dur:5,caps:true,legal:true,titulo:"Planilha ou contabilidade integrada?",destaque:"contabilidade integrada",antes:"Controle na planilha",depois:"Contabilidade integrada",apoio:"Com os lançamentos integrados, os relatórios saem no prazo e sem retrabalho.",nota:""},
    ia:[{titulo:"Nota no papel ou nota eletrônica?",antes:"Nota no papel",depois:"Nota eletrônica",apoio:"A nota eletrônica chega à contabilidade no mesmo dia e evita erro de digitação."}],
    draw(R){const {cx,d,P,t}=R;
     band(cx,0,H,P.bg1,P.bg2);
     const L=fit(cx,d.titulo,{x:90,y:300,w:900,align:"center",weight:900,caps:d.caps,lh:1.04},76,46,3,250);let e=drawText(R,L,{color:P.texto,hi:d.destaque,hiColor:P.destaque,start:0.15,name:"Título"});
     const y=300+L.h+70,ch=540,cw=430,lados=[[80,d.antes,-1],[570,d.depois,1]];const ev=E(R,e+0.9,0.5);
     lados.forEach(([x,txt,lado],i)=>{const ei=E(R,e+i*0.25,0.5);if(ei<=0)return;const bom=lado>0,sc=bom?1+0.05*ev:1-0.04*ev;cx.save();cx.globalAlpha=Math.min(1,ei*1.5)*(bom?1:1-0.45*ev);cx.translate(x+cw/2,y+ch/2);cx.scale(sc,sc);cx.translate(-(x+cw/2),-(y+ch/2)+(1-ei)*60);
      cx.fillStyle=bom&&ev>0?P.chip:rgba("#FFFFFF",P.escuro?0.12:0.9);rr(cx,x,y,cw,ch,34);cx.fill();if(bom&&ev>0){cx.strokeStyle=rgba("#FFFFFF",0.85*ev);cx.lineWidth=6;rr(cx,x,y,cw,ch,34);cx.stroke();}
      const T=fit(cx,txt||"",{x:x+36,y:y+190,w:cw-72,align:"center",weight:800,lh:1.1},58,34,4,300);setFont(cx,800,T.px);cx.fillStyle=bom&&ev>0?P.chipTxt:P.escuro?P.texto:"#0B1B3F";cx.textBaseline="top";const oy=(300-T.h)/2;T.words.forEach(w=>cx.fillText(w.txt,w.x,w.y+oy));
      if(T.cut||T.wide)R.cortes.push(bom?"Coluna da direita":"Coluna da esquerda");
      const ix=x+cw/2,iy=y+104;if(ev>0){cx.globalAlpha*=1;cx.fillStyle=bom?"#FFFFFF":"#D7263D";cx.beginPath();cx.arc(ix,iy,44*backOut(ev),0,Math.PI*2);cx.fill();if(bom)desenho(cx,"check",ix,iy,46*ev,P.chip);else{cx.strokeStyle="#FFFFFF";cx.lineWidth=8;cx.lineCap="round";cx.beginPath();cx.moveTo(ix-16*ev,iy-16*ev);cx.lineTo(ix+16*ev,iy+16*ev);cx.moveTo(ix+16*ev,iy-16*ev);cx.lineTo(ix-16*ev,iy+16*ev);cx.stroke();}}
      cx.restore();R.boxes.push({name:bom?"Coluna da direita":"Coluna da esquerda",x,y,w:cw,h:ch});});
     const eo=E(R,e+0.3,0.4);if(eo>0){cx.save();cx.globalAlpha=eo*(1-ev*0.6);cx.fillStyle=P.destaque;cx.beginPath();cx.arc(545,y+ch/2,54*backOut(eo),0,Math.PI*2);cx.fill();setFont(cx,900,36);cx.fillStyle=P.bg1;cx.textAlign="center";cx.textBaseline="middle";cx.fillText("OU",545,y+ch/2+2);cx.restore();cx.textAlign="left";cx.textBaseline="top";}
     R.fim=Math.max(R.fim,e+1.4);
     const A=fit(cx,d.apoio,{x:90,y:y+ch+50,w:900,align:"center",weight:500,lh:1.25},38,28,3,150);e=drawText(R,A,{color:P.sec,start:e+1.3,step:0.04,name:"Apoio"});
     if(d.nota){const ny=y+ch+50+A.h+16;setFont(cx,600,26);cx.globalAlpha=E(R,e,0.4);cx.fillStyle=P.sec;cx.textAlign="center";cx.fillText(d.nota,540,ny,900);cx.textAlign="left";cx.globalAlpha=1;R.boxes.push({name:"Nota",x:90,y:ny,w:900,h:30});}
     logo(R,445,1440,190,R.fim);legal(R,1552,P.sec);}},
   {id:"chat",nome:"Conversa no chat",grupo:"novo",uso:"A dúvida do cliente num balão, os três pontinhos de digitando e a resposta da contabilidade (até 2 balões extras).",
    campos:["eyebrow","titulo","apoio","itens","cta"],
    padrao:{paleta:"claro",anim:"palavra",dur:7,caps:false,legal:true,eyebrow:"Sua contabilidade",titulo:"Posso pagar conta pessoal com o dinheiro da empresa?",apoio:"Não é o ideal: misturar as contas atrapalha o controle e pode trazer problema com o Fisco.",itens:"Separe as contas da empresa e a sua\nRetire o pró-labore e os lucros do jeito certo",cta:"Mande sua dúvida"},
    ia:[{eyebrow:"Sua contabilidade",titulo:"Preciso emitir nota para pessoa física?",apoio:"Na maioria dos casos, sim: a nota registra a venda e protege a empresa.",itens:"Confira as regras do seu município"}],
    draw(R){const {cx,d,P,t}=R;
     band(cx,0,H,P.bg1,P.bg2);const px0=70,pw=940,py0=280,ph=1130,ep=E(R,0,0.45);
     cx.globalAlpha=ep;cx.shadowColor="rgba(1,31,72,.2)";cx.shadowBlur=40;cx.shadowOffsetY=12;cx.fillStyle="#EEF2F8";rr(cx,px0,py0+(1-ep)*60,pw,ph,44);cx.fill();cx.shadowColor="transparent";cx.shadowBlur=0;cx.shadowOffsetY=0;
     cx.save();rr(cx,px0,py0+(1-ep)*60,pw,ph,44);cx.clip();cx.fillStyle=P.chip;cx.fillRect(px0,py0+(1-ep)*60,pw,130);cx.restore();
     cx.fillStyle="#FFFFFF";cx.beginPath();cx.arc(px0+82,py0+65+(1-ep)*60,40,0,Math.PI*2);cx.fill();desenho(cx,"doc",px0+82,py0+65+(1-ep)*60,40,P.chip);
     setFont(cx,800,34);cx.fillStyle=P.chipTxt;cx.textBaseline="top";cx.fillText(d.eyebrow||"",px0+144,py0+34+(1-ep)*60,700);setFont(cx,500,24);cx.globalAlpha=ep*0.85;cx.fillText("online",px0+144,py0+78+(1-ep)*60);cx.globalAlpha=1;
     R.boxes.push({name:"Rótulo",x:px0,y:py0,w:pw,h:130});
     let y=py0+170;const balao=(txt,dir,start,nome,peso)=>{const L=fit(cx,txt,{x:0,y:0,w:600,align:"left",weight:peso||500,lh:1.25},38,28,6,330);const lw=larguraReal(cx,L),bw=lw+64,bh=L.h+44,bx=dir>0?px0+pw-40-bw:px0+40;
       const eb=E(R,start,0.4);if(eb>0){cx.save();cx.globalAlpha=Math.min(1,eb*1.6);const ox=dir>0?bx+bw:bx,oy=y+bh;cx.translate(ox,oy);cx.scale(0.7+0.3*backOut(eb),0.7+0.3*backOut(eb));cx.translate(-ox,-oy);
        cx.fillStyle=dir>0?P.chip:"#FFFFFF";rr(cx,bx,y,bw,bh,30);cx.fill();cx.beginPath();if(dir>0){cx.moveTo(bx+bw-30,y+bh);cx.lineTo(bx+bw+14,y+bh+10);cx.lineTo(bx+bw-6,y+bh-26);}else{cx.moveTo(bx+30,y+bh);cx.lineTo(bx-14,y+bh+10);cx.lineTo(bx+6,y+bh-26);}cx.fill();
        setFont(cx,peso||500,L.px);cx.fillStyle=dir>0?P.chipTxt:"#0B1B3F";L.words.forEach(w=>cx.fillText(w.txt,bx+32+w.x,y+22+w.y));
        if(dir>0){cx.strokeStyle=rgba(P.chipTxt,0.8);cx.lineWidth=3;cx.lineCap="round";[0,10].forEach(o=>{cx.beginPath();cx.moveTo(bx+bw-58+o,y+bh-20);cx.lineTo(bx+bw-52+o,y+bh-14);cx.lineTo(bx+bw-42+o,y+bh-26);cx.stroke();});}cx.restore();}
       if(L.cut||L.wide)R.cortes.push(nome);R.boxes.push({name:nome,x:bx,y,w:bw,h:bh});y+=bh+34;R.fim=Math.max(R.fim,start+0.4);return start+0.4;};
     let e=balao(d.titulo,1,0.4,"Título",600);
     const td=e+0.1,tf=td+1.0;if(t>=td&&(t<tf||R.A==="junto")&&R.A!=="junto"){cx.fillStyle="#FFFFFF";rr(cx,px0+40,y,150,74,30);cx.fill();for(let i=0;i<3;i++){const b=Math.sin((t-td)*8-i*0.8);cx.fillStyle=rgba("#0B1B3F",0.35+0.3*Math.max(0,b));cx.beginPath();cx.arc(px0+80+i*35,y+37-6*Math.max(0,b),10,0,Math.PI*2);cx.fill();}}
     e=balao(d.apoio,-1,R.A==="junto"?e:tf,"Apoio");linhas(d.itens).slice(0,2).forEach((it,i)=>{e=balao(it,-1,e+0.25,"Itens");});
     if(y>py0+ph-20)R.cortes.push("Itens");
     cta(R,90,1446,430,88,R.fim+0.1);logo(R,790,1450,190,1.6);legal(R,1552,P.sec);}},
   {id:"carimbo",nome:"Documento com carimbo",grupo:"novo",uso:"Uma folha com os pontos marcados um a um e o carimbo batendo no fim; bom para “confira antes de assinar”.",
    campos:["eyebrow","titulo","itens","pilula","nota"],
    padrao:{paleta:"marinho",anim:"palavra",dur:6,caps:false,legal:true,eyebrow:"Antes de assinar",titulo:"Contrato social: o que conferir",itens:"Atividades da empresa (CNAE)\nCapital social e participação\nQuem administra e assina\nRegras de saída de sócio",pilula:"Conferido",nota:"artecon.cnt.br"},
    ia:[{eyebrow:"Antes de enviar",titulo:"Declaração conferida pela contabilidade",itens:"Rendimentos informados\nDespesas com comprovante\nBens e dívidas atualizados",pilula:"Conferido"}],
    draw(R){const {cx,d,P,t}=R;
     band(cx,0,H,P.bg1,P.bg2);const its=linhas(d.itens).slice(0,4),x=130,w=820,y0=290,h=1100,ed=E(R,0,0.5);
     const est=E(R,0,1)>0?Math.max(0,(t-(0.9+its.length*0.35)))*1:0,bate=est>0&&est<0.25?Math.sin(est*40)*6*(1-est*4):0;
     cx.save();cx.translate(540,y0+h/2+(1-ed)*100);cx.rotate(-0.025);cx.translate(-540+bate,-(y0+h/2));cx.globalAlpha=ed;
     cx.shadowColor="rgba(0,0,0,.3)";cx.shadowBlur=40;cx.shadowOffsetY=14;cx.fillStyle="#FDFDFB";cx.fillRect(x,y0,w,h);cx.shadowColor="transparent";cx.shadowBlur=0;cx.shadowOffsetY=0;
     cx.fillStyle=P.chip;cx.fillRect(x,y0,w,14);
     setFont(cx,800,24);try{cx.letterSpacing="3px";}catch(_){}cx.fillStyle="#6B7590";cx.textBaseline="top";cx.fillText((d.eyebrow||"").toLocaleUpperCase("pt-BR"),x+60,y0+60,w-120);try{cx.letterSpacing="0px";}catch(_){}
     const L=fit(cx,d.titulo,{x:x+60,y:y0+104,w:w-120,align:"left",weight:800,caps:d.caps,lh:1.08},66,42,3,220);cx.restore();
     cx.save();cx.translate(540,y0+h/2+(1-ed)*100);cx.rotate(-0.025);cx.translate(-540+bate,-(y0+h/2));
     let e=drawText(R,L,{color:"#0B1B3F",start:0.3,name:"Título"});let yy=y0+104+L.h+50;
     its.forEach((it,i)=>{const s=e+i*0.35,ei=E(R,s,0.35);const I=itemFitL(cx,it,{x:x+130,y:0,w:w-190,align:"left"},40,28,2,100);const hh=Math.max(92,I.h+34);
      cx.strokeStyle="#9AA3B5";cx.lineWidth=4;cx.strokeRect(x+60,yy+hh/2-24,48,48);if(ei>0)desenho(cx,"check",x+84,yy+hh/2,44*ei,"#1F8A4C");
      cx.globalAlpha=ed*Math.min(1,0.25+ei);setFont(cx,600,I.px);cx.fillStyle="#1E2A47";const oy=yy+(hh-I.h)/2;I.words.forEach(w2=>cx.fillText(digW(R,s,w2,I),w2.x,oy+w2.y));cx.globalAlpha=1;
      R.boxes.push({name:"Itens",x:x+60,y:yy,w:w-120,h:hh});if(I.cut||I.wide)R.cortes.push("Itens");yy+=hh+18;R.fim=Math.max(R.fim,s+0.35);});
     cx.fillStyle="#E3E7EF";for(let k=0;k<3;k++){if(yy+40+k*44>y0+h-260)break;cx.fillRect(x+60,yy+30+k*44,(w-120)*(k===2?0.6:1),14);}
     cx.restore();
     const s0=0.9+its.length*0.35,es=E(R,s0,0.3);const sx=700,sy=y0+h-200,txt=(d.pilula||"").toLocaleUpperCase("pt-BR");
     if(es>0){cx.save();cx.translate(sx,sy);cx.rotate(-0.22);const k=2.2-1.2*es;cx.scale(k,k);cx.globalAlpha=Math.min(1,es*1.4)*0.9;cx.strokeStyle="#C0262D";cx.fillStyle="#C0262D";
      setFont(cx,900,54);const tw=Math.max(260,Math.min(cx.measureText(txt).width,520)+70);cx.lineWidth=8;rr(cx,-tw/2,-62,tw,124,18);cx.stroke();cx.lineWidth=3;rr(cx,-tw/2+12,-50,tw-24,100,12);cx.stroke();
      cx.textAlign="center";cx.textBaseline="middle";if(txt)cx.fillText(txt,0,4,520);else desenho(cx,"check",0,0,70,"#C0262D");cx.restore();cx.textAlign="left";cx.textBaseline="top";}
     R.boxes.push({name:"Pílula",x:sx-300,y:sy-140,w:600,h:280});R.fim=Math.max(R.fim,s0+0.3);
     logo(R,90,1450,190,R.fim);
     if(d.nota){const en=E(R,R.fim,0.4);setFont(cx,700,28);cx.globalAlpha=en;cx.fillStyle=P.sec;const tw=Math.min(cx.measureText(d.nota).width,520);cx.fillText(d.nota,990-tw,1478,520);cx.globalAlpha=1;R.boxes.push({name:"Nota",x:990-tw,y:1478,w:tw,h:32});}
     legal(R,1552,P.sec);}},
   {id:"cinetica",nome:"Tipografia cinética",grupo:"novo",uso:"O título entra palavra por palavra, enorme e em ritmo, e depois se monta inteiro com o destaque; sem foto.",
    campos:["titulo","destaque","apoio","cta"],
    padrao:{paleta:"eletrico",anim:"palavra",dur:6,caps:true,legal:true,titulo:"Imposto não se paga duas vezes",destaque:"duas vezes",apoio:"Na Reforma, o crédito do que a empresa já pagou abate o imposto da venda.",cta:"Entenda na legenda"},
    ia:[{titulo:"Nota fiscal é proteção",destaque:"proteção",apoio:"Ela registra a venda e evita autuação."}],
    draw(R){const {cx,d,P,t}=R;
     const pal=(d.titulo||"").trim().split(/\s+/).filter(Boolean),por=Math.max(1,Math.ceil(pal.length/8)),blocos=[];for(let i=0;i<pal.length;i+=por)blocos.push(pal.slice(i,i+por).join(" "));
     const passo=0.36,t1=0.15+blocos.length*passo,junto=R.A==="junto",fase1=!junto&&t<t1;
     const hs=(()=>{const L0=layout(cx,d.titulo||"",{x:0,y:0,w:99999,align:"left",weight:900,px:10,lh:1});return hiSet(L0,d.destaque);})();
     const fundo=fase1?Math.floor((t-0.15)/passo)%2:0;band(cx,0,H,fundo?P.bg2:P.bg1,fundo?P.bg1:P.bg2);
     cx.strokeStyle=rgba(P.texto,0.06);cx.lineWidth=40;for(let i=0;i<5;i++){const o=((Math.min(t,R.dur)*120)+i*420)%(H+800)-400;cx.beginPath();cx.moveTo(-100,o);cx.lineTo(W+100,o-500);cx.stroke();}
     if(fase1){const i=Math.max(0,Math.floor((t-0.15)/passo)),b=blocos[i]||"",lt=(t-0.15-i*passo)/passo;let k0=0;for(let j=0;j<i;j++)k0+=blocos[j].split(" ").length;const quente=b.split(" ").some((_,j)=>hs.has(k0+j));
      let px=240;const txt=d.caps?b.toLocaleUpperCase("pt-BR"):b;setFont(cx,900,px);while(cx.measureText(txt).width>920&&px>90){px-=8;setFont(cx,900,px);}
      const sc=0.7+0.3*backOut(Math.min(1,lt*3)),rot=(i%2?1:-1)*0.04*(1-Math.min(1,lt*3));cx.save();cx.translate(540,900);cx.rotate(rot);cx.scale(sc,sc);cx.fillStyle=quente?P.destaque:P.texto;cx.textAlign="center";cx.textBaseline="middle";cx.fillText(txt,0,0,960);cx.restore();cx.textAlign="left";cx.textBaseline="top";
      R.boxes.push({name:"Título",x:60,y:900-px*0.6,w:960,h:px*1.2});}
     const L=fit(cx,d.titulo,{x:90,y:380,w:900,align:"left",weight:900,caps:d.caps,lh:1.0},130,64,5,620);
     const ef=junto?E(R,0,0.6):E(R,t1,0.45);if(ef>0){cx.save();cx.globalAlpha=Math.min(1,ef*1.4);const sc=1.08-0.08*ef;cx.translate(540,380+L.h/2);cx.scale(sc,sc);cx.translate(-540,-(380+L.h/2));
       setFont(cx,L.weight,L.px);cx.textBaseline="top";L.words.forEach(w=>{cx.fillStyle=hs.has(w.k)?P.destaque:P.texto;cx.fillText(w.txt,w.x,w.y);});cx.restore();}
     R.boxes.push({name:"Título",x:L.x,y:L.y,w:L.w,h:L.h});if(L.cut||L.wide)R.cortes.push("Título");
     const e=(junto?0:t1)+0.5;R.fim=Math.max(R.fim,e);cx.fillStyle=P.destaque;cx.fillRect(90,380+L.h+30,260*E(R,e,0.4),12);
     const A=fit(cx,d.apoio,{x:90,y:380+L.h+80,w:900,align:"left",weight:500,lh:1.25},38,28,3,150);const e2=drawText(R,A,{color:P.sec,start:e+0.1,step:0.04,name:"Apoio"});
     cta(R,90,1446,460,92,e2);logo(R,790,1452,190,e2);legal(R,1552,P.sec);}},
   {id:"postit",nome:"Post-its na parede",grupo:"novo",uso:"Até 4 lembretes em post-its coloridos que caem e grudam na parede, com o título em cima.",
    campos:["titulo","destaque","itens","nota","cta"],
    padrao:{paleta:"marinho",anim:"palavra",dur:6,caps:false,legal:true,titulo:"Lembretes para fechar o ano",destaque:"fechar o ano",itens:"Conferir o estoque\nRevisar o pró-labore\nSeparar os recibos\nPlanejar o regime do ano que vem",nota:"",cta:"Fale com a gente"},
    ia:[{titulo:"Antes de contratar",itens:"Registro desde o primeiro dia\nExame admissional\nContrato assinado"}],
    draw(R){const {cx,d,P,t}=R;
     band(cx,0,H,P.bg2,P.bg1);cx.fillStyle=rgba(P.texto,0.05);for(let i=0;i<24;i++)for(let j=0;j<40;j++){if((i+j)%3)continue;cx.fillRect(i*48+12,j*48+12,4,4);}
     const L=fit(cx,d.titulo,{x:90,y:300,w:900,align:"center",weight:800,caps:d.caps,lh:1.06},70,46,2,156);let e=drawText(R,L,{color:P.texto,hi:d.destaque,hiColor:P.destaque,start:0.15,name:"Título"});
     const its=linhas(d.itens).slice(0,4),n=its.length,cores=["#FFE77A","#FFB8C9","#A8E0FF","#B9F2A1"],tam=n===1?560:400,top=300+L.h+60;
     const pos=n===1?[[540,top+tam/2+20]]:n===2?[[300,top+tam/2+40],[780,top+tam/2+80]]:n===3?[[300,top+tam/2+10],[780,top+tam/2+50],[540,top+tam*1.5+70]]:[[300,top+tam/2+10],[780,top+tam/2+40],[300,top+tam*1.5+50],[780,top+tam*1.5+80]];
     its.forEach((it,i)=>{const [px,py]=pos[i],s=e+i*0.3,ei=E(R,s,0.5);const ang=[-0.05,0.04,0.03,-0.04][i];
      const T=fit(cx,it,{x:px-tam/2+44,y:0,w:tam-88,align:"center",weight:700,lh:1.18},n===1?56:42,26,5,tam-130);
      if(T.cut||T.wide)R.cortes.push("Itens");R.boxes.push({name:"Itens",x:px-tam/2,y:py-tam/2,w:tam,h:tam});R.fim=Math.max(R.fim,s+0.5);
      if(ei<=0)return;cx.save();cx.globalAlpha=Math.min(1,ei*2);cx.translate(px,py-(1-backOut(ei))*120);cx.rotate(ang*(0.4+0.6*ei)+(1-ei)*0.25);const k=1.15-0.15*ei;cx.scale(k,k);
      cx.shadowColor="rgba(0,0,0,.28)";cx.shadowBlur=26;cx.shadowOffsetY=14;cx.fillStyle=cores[i];cx.fillRect(-tam/2,-tam/2,tam,tam);cx.shadowColor="transparent";cx.shadowBlur=0;cx.shadowOffsetY=0;
      cx.fillStyle="rgba(0,0,0,.06)";cx.fillRect(-tam/2,-tam/2,tam,40);
      cx.fillStyle=P.chip;cx.beginPath();cx.arc(0,-tam/2+22,16,0,Math.PI*2);cx.fill();cx.fillStyle="rgba(255,255,255,.6)";cx.beginPath();cx.arc(-5,-tam/2+17,5,0,Math.PI*2);cx.fill();
      setFont(cx,700,T.px);cx.fillStyle="#2A2A2A";cx.textBaseline="top";const oy=-T.h/2+18;T.words.forEach(w=>cx.fillText(digW(R,s+0.3,w,T),w.x-px,oy+w.y));cx.restore();});
     if(d.nota){const en=E(R,R.fim,0.4);setFont(cx,600,26);cx.globalAlpha=en;cx.fillStyle=P.sec;cx.fillText(d.nota,90,1400,900);cx.globalAlpha=1;R.boxes.push({name:"Nota",x:90,y:1400,w:900,h:30});}
     cta(R,90,1446,430,88,R.fim+0.1);logo(R,790,1450,190,1.6);legal(R,1552,P.sec);}}
  ];
  MAIS3.forEach(m=>{MOLDES.push(m);M[m.id]=m;});
  // "especialista" não pode aparecer na peça (não há título registrado): o molde passa a se chamar Palavra da equipe
  M.especialista.nome="Palavra da equipe";M.especialista.uso="Uma orientação curta assinada por alguém da equipe, com nome e categoria (contador, técnico) e o registro.";

  /* ---------------- v0.147.0: o reel animado (o roteiro da peça, cena a cena) ----------------
     Não é um dos 24 moldes: desenha as cenas do roteiro (d.cenas: {tipo "gancho" | "cena" | "cta", tela, fala, fonte, p0, p1}, p0 e p1
     em fração da duração d.dur), com a barra de progresso das cenas, o texto na tela animado palavra por palavra (o número em destaque),
     a fonte da informação conferida e a identificação legal em toda cena. Sem pessoa e sem câmera. */
  function cenaAtual(cs,t,D){let i=cs.findIndex(c=>t<c.p1*D);return i<0?cs.length-1:i;}
  function ctaReel(R,c,P,y){const {cx}=R;const L=fit(cx,c.tela,{x:90,y,w:900,align:"center",weight:900,lh:1.08},76,48,3,260);drawText(R,L,{color:P.texto,start:0.3,name:"Chamada final"});
    R.fim=Math.max(R.fim,1.4);}
  const REEL={id:"reelanim",nome:"Reel animado",
   draw(R){const {cx,d,P}=R;const cs=d.cenas||[];if(!cs.length)return;const D=+d.dur;const i=cenaAtual(cs,R.t,D),c=cs[i];const s0=c.p0*D;
    const R2={...R,t:R.t-s0,fim:0};
    const g=cx.createLinearGradient(0,0,W,H);g.addColorStop(0,P.bg1);g.addColorStop(1,P.bg2);cx.fillStyle=g;cx.fillRect(0,0,W,H);
    // v0.147.2: a foto de fundo (acervo), com zoom lento no reel inteiro, escurecida para o texto aparecer
    const kEsc=d.escurecer==="nao"?0:d.escurecer==="leve"?0.6:1;
    if(IMG.reelFundo){cover(cx,IMG.reelFundo,0,0,W,H,1+0.12*Math.min(1,R.t/D),0.5,0.4);if(kEsc)band(cx,0,H,rgba(P.bg1,0.8*kEsc),rgba(P.bg2,0.66*kEsc));}
    const sombra=P.escuro||!!IMG.reelFundo;                             // com a foto no fundo, o texto sempre com sombra
    const comPessoa=!!IMG.reelPessoa&&(c.tipo==="gancho"||c.tarja);   // v0.147.2: a pessoa no gancho e na cena da tarja
    cx.fillStyle=rgba(P.destaque,0.08);cx.beginPath();cx.arc(900+40*Math.sin(R.t*0.6),420,300,0,Math.PI*2);cx.fill();cx.beginPath();cx.arc(140,1300+30*Math.cos(R.t*0.5),220,0,Math.PI*2);cx.fill();
    // a barra de progresso das cenas
    cs.forEach((x,k)=>{const w=(900-(cs.length-1)*8)/cs.length,xx=90+k*(w+8);cx.fillStyle=rgba(P.texto,0.25);rr(cx,xx,262,w,6,3);cx.fill();const f=k<i?1:k>i?0:Math.max(0,Math.min(1,(R.t-x.p0*D)/((x.p1-x.p0)*D)));cx.fillStyle=P.texto;rr(cx,xx,262,w*f,6,3);cx.fill();});
    const num=(String(c.tela||"").match(/\d[\d.,\/]*%?/)||[])[0]||"";
    if(c.tipo==="gancho"){
     pill(R2,90,310,"REEL · "+Math.round(D)+" s",P.chip,P.chipTxt,0);
     const L=fit(cx,c.tela,{x:90,y:420,w:900,align:"left",weight:900,lh:1.04},110,56,6,comPessoa?440:620);
     drawText(R2,L,{color:P.texto,hi:num,hiColor:P.destaque,start:0.15,step:0.07,name:"Gancho",shadow:sombra});
     if(comPessoa)person(R2,"reelPessoa",540,1530,Math.min(680,1530-(420+L.h+40)),0.25);else logo(R2,790,1440,190,0.6);
    }else if(c.tipo==="cta"){
     logo(R2,(W-300)/2,520,300,0.1);ctaReel(R2,c,P,880);
    }else{
     tricolor(R2,90,330,260,0);
     const L=fit(cx,c.tela,{x:90,y:440,w:900,align:"left",weight:900,lh:1.06},96,54,6,comPessoa?420:640);
     const e=drawText(R2,L,{color:P.texto,hi:num,hiColor:P.destaque,start:0.2,step:0.07,name:"Texto da cena",shadow:sombra});
     if(comPessoa)person(R2,"reelPessoa",540,1530,Math.min(680,1530-(440+L.h+40)),0.3);
     if(c.fonte){const y=440+L.h+40;const ef=E(R2,e,0.4);caixa(R2,90,y,900,70,16,P.escuro?"#FFFFFF":"#0B1B3F",0.1*ef);setFont(cx,600,26);cx.globalAlpha=ef;cx.fillStyle=P.sec;cx.textBaseline="top";cx.fillText("Fonte: "+c.fonte,116,y+22,850);cx.globalAlpha=1;R.boxes.push({name:"Fonte",x:90,y,w:900,h:70});}
     if(!comPessoa)logo(R2,790,1440,190,0.6);
    }
    legal({...R2,t:99},1552,P.sec);          // a identificação legal visível desde o começo de toda cena (a cena curta não espera o efeito)
    // no fim (a conferência), o texto de todas as cenas tem de caber
    if(R.t>D){cs.forEach((x,k)=>{const L=fit(cx,x.tela,{x:90,y:0,w:900,align:"left",weight:900,lh:1.04},x.tipo==="cta"?76:96,48,x.tipo==="cta"?3:6,x.tipo==="cta"?260:IMG.reelPessoa&&(x.tipo==="gancho"||x.tarja)?420:640);if(L.cut||L.wide)R.cortes.push("Cena "+(k+1));});}
    R.fim=s0+R2.fim;R.temLegal=R2.temLegal;R.boxes.push(...R2.boxes.filter(b=>!R.boxes.includes(b)));}};

  return {W, H, ZT, ZB, C, IMG, IMGF, PAL, ANIM, TERMOS, MOLDES, M, REEL, OPC};
})();

/* ================================================================== a tela: o Story animado na peça da Pauta (formato "story") */
const SM = STORY_MOTOR;
// os 40 moldes em 5 grupos (a galeria da peça)
const STORY_GRUPOS = [["Prazos e agenda", ["prazo", "checklist", "data", "notificacoes", "linhatempo", "calendario"]],
  ["Notícias", ["noticias", "alerta", "atualizacao", "numero", "dados", "comparativo", "resumo", "telejornal", "numerogrande", "rosca", "cinetica"]],
  ["Orientação e dúvidas", ["pergunta", "mito", "vocesabia", "lista", "preparada", "busca", "selo", "fotoicones", "istoouaquilo", "chat", "carimbo"]],
  ["Pessoas e institucional", ["pessoa", "dupla", "cartao", "especialista", "festiva", "bastidores", "autoridade", "cartaopreto"]],
  ["Comercial e eventos", ["solucoes", "convite", "cupom", "postit"]]];
// os campos dos moldes (rótulo, tipo e dica); os exemplos do molde aparecem como "Ex.: …" no campo vazio
const STORY_CAMPOS = {
  eyebrow:{rot:"Rótulo (acima do título)", tipo:"texto", max:40}, titulo:{rot:"Título", tipo:"area", max:140},
  destaque:{rot:"Palavras em destaque", tipo:"texto", max:80, dica:"Copie do título as palavras que mudam de cor."},
  apoio:{rot:"Linha de apoio", tipo:"area", max:220}, itens:{rot:"Itens (um por linha)", tipo:"area", max:400, linhas:4},
  pilula:{rot:"Texto da pílula", tipo:"texto", max:70}, saudacao:{rot:"Saudação manuscrita", tipo:"texto", max:30},
  numero:{rot:"Número em destaque", tipo:"texto", max:12, dica:"Conta de zero até o número na animação."}, unidade:{rot:"Unidade dos números", tipo:"texto", max:12},
  nota:{rot:"Nota ou fonte", tipo:"texto", max:90}, dia:{rot:"Dia", tipo:"texto", max:2}, mes:{rot:"Mês (3 letras)", tipo:"texto", max:3},
  semana:{rot:"Dia da semana", tipo:"texto", max:16}, faltam:{rot:"Faltam (dias)", tipo:"texto", max:3},
  veredito:{rot:"Veredito", tipo:"sel", ops:[["MITO", "Mito"], ["VERDADE", "Verdade"]]},
  nome:{rot:"Nome (como na peça)", tipo:"texto", max:40}, cargo:{rot:"Categoria e registro", tipo:"texto", max:60, dica:"Ex.: Contadora · CRC-SC 000000/O-0 (sem “especialista”)."},
  antes:{rot:"Coluna da esquerda", tipo:"texto", max:30}, depois:{rot:"Coluna da direita", tipo:"texto", max:30},
  pessoa:{rot:"Pessoa", tipo:"sel", ops:[["pessoa1", "Com a foto da pessoa"], ["nenhuma", "Sem pessoa"]]},
  cta:{rot:"Botão desenhado (não é link)", tipo:"sel", ops:[["Leia no feed", "Leia no feed"], ["Veja no feed", "Veja no feed"], ["Fale com a gente", "Fale com a gente"],
    ["Confira a notícia completa", "Confira a notícia completa"], ["Entenda o que muda", "Entenda o que muda"], ["Fique atento ao prazo", "Fique atento ao prazo"],
    ["Envie sua dúvida", "Envie sua dúvida"], ["nenhum", "Sem botão"]]},
  contato:{rot:"Mostrar telefone e endereço", tipo:"check"}, zoom:{rot:"Zoom lento na foto", tipo:"check"}, efeito:{rot:"Efeito de fundo (neve ou brilhos)", tipo:"check"}};
// os campos de texto (começam vazios num molde novo: os exemplos do molde não vão ao ar sem querer)
const STORY_TEXTOS = ["eyebrow", "titulo", "destaque", "apoio", "itens", "pilula", "saudacao", "numero", "unidade", "nota", "dia", "mes", "semana", "faltam", "nome", "cargo", "antes", "depois"];
// o molde sugerido pelo tipo da peça (a pessoa troca se quiser)
const STORY_SUGERIDO = {agenda:"prazo", noticia:"alerta", educativo:"vocesabia", quem_cuida:"especialista", bastidor:"bastidores", data_equipe:"data",
  captacao:"solucoes", comercial:"solucoes", reel:"pessoa"};
const STORY_FONE = {tel:"(48) 3242-0530", end1:"Rua Livorno, nº 15", end2:"Pagani, Palhoça/SC"};
const storyUsaFundo = m => /IMG\.(escritorio|natal|fotoDupla|fotoGrupo)/.test(String(m.draw));
const storyUsaPessoa = m => m.campos.includes("pessoa");
const storyLimpo = v => String(v ?? "").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");

/* O Story guardado na peça (radar_pauta_pecas.story), conferido: o molde existe, os campos são texto (ou sim/não) e cabem; o que não
   for do molde fica de fora. Peça sem Story: o molde sugerido pelo tipo, com o título e o apoio da peça e os outros textos vazios. */
function storyDe(p){
  const s = p.story && typeof p.story === "object" && !Array.isArray(p.story) ? p.story : {};
  const m = SM.M[s.molde] || SM.M[STORY_SUGERIDO[p.tipo]] || SM.M.pessoa;
  const d = storyDados(m, s.molde === m.id && s.d && typeof s.d === "object" ? s.d : {titulo:p.chamada || "", apoio:p.apoio || ""}, !SM.M[s.molde]);
  const foto = k => Number.isInteger(s.fotos?.[k]) && s.fotos[k] > 0 ? s.fotos[k] : null;
  return {molde:m.id, d, fotos:{pessoa:foto("pessoa"), fundo:foto("fundo")}};
}
function storyDados(m, d, novo){
  const pad = m.padrao, r = {};
  for(const k of Object.keys(pad)) r[k] = novo && STORY_TEXTOS.includes(k) ? "" : pad[k];
  for(const k of ["paleta", "anim", "dur", "caps"]) if(d[k] !== undefined) r[k] = d[k];
  for(const k of [...m.campos, "titulo", "apoio"]) if(k in pad || k === "titulo" || k === "apoio"){
    const c = STORY_CAMPOS[k], v = d[k];
    if(v === undefined) continue;
    if(c?.tipo === "check") r[k] = !!v;
    else if(c?.tipo === "sel") r[k] = c.ops.some(o => o[0] === v) ? v : r[k];
    else r[k] = storyLimpo(v).slice(0, c?.max || 200);
  }
  if(!SM.PAL[r.paleta]) r.paleta = pad.paleta;
  if(!SM.ANIM[r.anim]) r.anim = pad.anim;
  r.dur = Math.min(15, Math.max(4, Math.round(Number(r.dur) || pad.dur)));
  r.caps = !!r.caps; r.legal = true;
  r.musica = STORY_MUSICAS[d.musica] ? d.musica : "nenhuma"; r.voz = STORY_VOZES[d.voz] ? d.voz : "nenhuma";     // v0.147.0: o som                                        // a identificação legal vai em todo Story (como em toda arte)
  for(const k of ["tel", "end1", "end2"]) r[k] = storyLimpo(d[k] ?? STORY_FONE[k]).slice(0, 40);
  return r;
}
/* Troca de molde: os textos que os dois têm passam junto; o resto começa vazio (com o exemplo do molde novo no campo) */
function storyTrocarMolde(st, id){
  const m = SM.M[id]; if(!m) return st;
  const d = storyDados(m, {}, true);
  for(const k of [...STORY_TEXTOS, "paleta", "anim", "tel", "end1", "end2", "musica", "voz"]) if(k in d && st.d[k] !== undefined && (STORY_TEXTOS.includes(k) ? st.d[k] : true)) d[k] = st.d[k];
  if(!storyUsaPessoa(m)) delete d.pessoa;
  return {molde:id, d:storyDados(m, d, false), fotos:st.fotos};
}

/* ---------------------------------------------------------------- as imagens: a logo, a foto da pessoa (em moldura) e a de fundo */
const STORY_IMG = {cache:{}, logos:null};
const storyCarregar = src => new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
async function storyLogos(){
  if(!STORY_IMG.logos) STORY_IMG.logos = Promise.all([storyCarregar("radar-logo-artecon.png"), storyCarregar("radar-logo-artecon-branco.png")]);
  const [cor, branco] = await STORY_IMG.logos; SM.IMG.logoCor = cor || undefined; SM.IMG.logoBranco = branco || cor || undefined;
}
async function storyImagem(id){
  if(!id) return null;
  if(!STORY_IMG.cache[id]) STORY_IMG.cache[id] = (async () => {
    const [x] = await ler("radar_imagens", {select:"dados", id:"eq." + id});
    return /^data:image\/(jpeg|png|webp);base64,/.test(x?.dados || "") ? storyCarregar(x.dados) : null;
  })().catch(() => null);
  return STORY_IMG.cache[id];
}
/* A pessoa entra numa moldura em arco, com a base esfumada: a foto inteira do acervo, sem recorte de fundo e sem mexer no rosto
   (o recorte sem fundo, feito no robô, fica para uma próxima versão). */
function storyRetrato(img){
  const c = document.createElement("canvas"); c.width = 800; c.height = 1000;
  const x = c.getContext("2d"), r = 400;
  x.beginPath(); x.moveTo(0, 1000); x.lineTo(0, r); x.arc(r, r, r, Math.PI, 0); x.lineTo(800, 1000); x.closePath(); x.clip();
  const s = Math.max(800 / img.naturalWidth, 1000 / img.naturalHeight), w = img.naturalWidth * s, a = img.naturalHeight * s;
  x.drawImage(img, (800 - w) / 2, (1000 - a) * 0.3, w, a);
  c.naturalWidth = 800; c.naturalHeight = 1000;
  return c;
}
function storyEsfumar(img){
  const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext("2d"); x.drawImage(img, 0, 0); x.globalCompositeOperation = "destination-out";
  const y0 = c.height * 0.78, g = x.createLinearGradient(0, y0, 0, c.height); g.addColorStop(0, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(0,0,0,1)");
  x.fillStyle = g; x.fillRect(0, y0, c.width, c.height - y0); c.naturalWidth = c.width; c.naturalHeight = c.height;
  return c;
}
async function storyMontarImagens(st, vale){          // "vale" falso depois de carregar: outra escolha veio depois, não mexe no SM.IMG
  await storyLogos();
  const [pessoa, fundo] = await Promise.all([storyImagem(st.fotos.pessoa), storyImagem(st.fotos.fundo)]);
  if(vale && !vale()) return false;
  const ret = pessoa ? storyRetrato(pessoa) : null, esf = ret ? storyEsfumar(ret) : null;
  for(const k of ["pessoa1", "duplaA", "duplaB", "trio", "equipe"]){ SM.IMG[k] = ret || undefined; SM.IMGF[k] = esf || undefined; }
  for(const k of ["escritorio", "natal", "fotoDupla", "fotoGrupo"]) SM.IMG[k] = fundo || undefined;
  return true;
}

/* ---------------------------------------------------------------- o desenho e a gravação */
function storyLegal(){
  const ident = typeof textoIdentificacao === "function" ? textoIdentificacao : () => "";
  const crc = ident("crc"); const crcTxt = crc ? (typeof crcFormatado === "function" && crcFormatado(crc)) || crc : "";
  return [ident("empresa"), crcTxt].filter(Boolean).join(" · ");
}
/* v0.160.0: com "reduzir movimento" ligado no sistema (acessibilidade do Windows, do Mac ou do celular), as prévias ficam paradas no
   quadro final — e quem escolhia a animação do texto não via diferença nenhuma. Agora, escolher a animação (ou ▶ Ver a animação / Repetir)
   toca a entrada uma vez, mesmo assim; o resto continua parado. */
let STORY_MOVER_ATE = 0;
const storyReduzMovimento = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const storyParado = () => storyReduzMovimento() && performance.now() > STORY_MOVER_ATE;
const storyMoverUmaVez = (seg = 10) => { STORY_MOVER_ATE = performance.now() + seg * 1000; };
const storyNotaMovimento = () => storyReduzMovimento() ? `<p class="sub nota-movimento">O seu computador está com “reduzir movimento” ligado (acessibilidade):
  as prévias ficam paradas no quadro final. Escolher a animação ou apertar ▶ toca a entrada uma vez.</p>` : "";
function desenharStory(canvas, st, t){
  const m = SM.M[st.molde], cx = canvas.getContext("2d"), k = canvas.width / SM.W;
  cx.setTransform(k, 0, 0, k, 0, 0); cx.globalAlpha = 1; cx.shadowBlur = 0; cx.shadowColor = "transparent"; cx.textBaseline = "top"; cx.textAlign = "left";
  try{ cx.letterSpacing = "0px"; }catch(e){}
  cx.clearRect(0, 0, SM.W, SM.H);
  Object.assign(SM.C, {tel:st.d.tel || "", end1:st.d.end1 || "", end2:st.d.end2 || "", legal:storyLegal()});
  const R = {cx, t, d:st.d, P:SM.PAL[st.d.paleta] || SM.PAL.marinho, A:st.d.anim, dur:+st.d.dur, boxes:[], cortes:[], fim:0};
  try{ m.draw(R); }catch(e){ R.erro = String(e?.message || e); }
  return R;
}
// v0.147.1: o ordinal (13º, 1ª, 2ª) não é um número a conferir
const storyNumeros = t => String(t || "").match(/\d+(?:[.,\/]\d+)*%?(?![ºª°\d])/g) || [];
const storySoDigitos = t => String(t).replace(/[^\d]/g, "");
/* As conferências do Story, a cada mudança: [situacao, título, texto]; "err" trava o download. */
function conferirStory(st, ctx){
  const m = SM.M[st.molde], d = st.d, out = [];
  const R = desenharStory(document.createElement("canvas"), st, +d.dur + 3);     // o quadro final (tudo já entrou)
  if(R.erro) out.push(["err", "Desenho", "O molde não conseguiu desenhar com estes campos: " + R.erro]);
  const vazio = ["titulo", ...(m.campos.includes("dia") ? ["dia", "mes"] : []), ...(m.campos.includes("numero") ? ["numero"] : [])].filter(k => !String(d[k] || "").trim());
  out.push(vazio.length ? ["err", "Campos", `Preencha: ${vazio.map(k => STORY_CAMPOS[k]?.rot || k).join(", ")}.`] : ["ok", "Campos", "Os campos principais estão preenchidos."]);
  const fora = [...new Set(R.boxes.filter(b => b.y < SM.ZT || b.y + b.h > SM.ZB).map(b => b.name))];
  out.push(fora.length ? ["err", "Zona segura", `${fora.join(", ")} fica embaixo da interface do Instagram: encurte o texto.`]
    : ["ok", "Zona segura", "Textos, logo e botão fora das faixas que o Instagram cobre (250 px no topo e 340 px na base)."]);
  const cortes = [...new Set(R.cortes)];
  out.push(cortes.length ? ["err", "Texto que coube", `Encurte: ${cortes.join(", ")}.`] : ["ok", "Texto que coube", "Nenhum texto cortado."]);
  const legal = storyLegal(), falta = typeof faltaIdentificacao === "function" ? faltaIdentificacao() : [];
  out.push(falta.length || !legal ? ["err", "Identificação legal", `Falta ${falta.join(" e ") || "a identificação"} em Configurações → Assinatura (o administrador preenche).`]
    : R.temLegal ? ["ok", "Identificação legal", legal + "."] : ["err", "Identificação legal", "Este molde não mostrou a linha com o CRC."]);
  const textos = STORY_TEXTOS.filter(k => m.campos.includes(k) || k === "titulo" || k === "apoio").map(k => d[k] || "").join("\n");
  const termo = textos.match(SM.TERMOS), especialista = /especialista/i.test(textos);
  if(especialista) out.push(["err", "Publicidade contábil", "“Especialista” não pode aparecer: a Artecon não tem título de especialista registrado."]);
  out.push(termo ? ["warn", "Publicidade contábil", `“${termo[0]}”: notícia pode citar; oferta do escritório não deve prometer. Confira o contexto.`]
    : especialista ? ["ok", "Promessa e oferta", "Sem termos de oferta ou promessa."] : ["ok", "Publicidade contábil", "Sem termos de oferta ou promessa."]);
  // os números do Story precisam estar nas Informações conferidas da peça (como na arte e no reel)
  const fonte = (ctx.conferidas || []).map(c => `${c.informacao || ""} ${c.fonte || ""}`).join(" ");
  const fonteDig = storySoDigitos(fonte), semFonte = [...new Set(storyNumeros(textos))].filter(n => !fonte.includes(n) && !(storySoDigitos(n).length >= 2 && fonteDig.includes(storySoDigitos(n))));
  out.push(semFonte.length ? ["err", "Números conferidos", `Sem fonte nas Informações conferidas da peça: ${semFonte.join(", ")}. Acrescente a informação com a fonte oficial (e salve) ou tire o número.`]
    : ["ok", "Números conferidos", storyNumeros(textos).length ? "Todo número do Story está nas Informações conferidas." : "O Story não tem número."]);
  // termo de imagem: com a foto de alguém, as pessoas da foto marcadas em "Quem aparece" e com o termo valendo no dia da peça
  const comPessoa = (storyUsaPessoa(m) && d.pessoa !== "nenhuma" && st.fotos.pessoa) || (storyUsaFundo(m) && st.fotos.fundo && ctx.grupoFoto?.(st.fotos.fundo) === "socios");
  if(comPessoa) out.push(!(ctx.pessoas || []).length ? ["err", "Termo de imagem", "Marque em “Quem aparece” quem está na foto (e salve): só aparece quem tem o termo de uso de imagem valendo."]
    : ctx.termoFalha ? ["err", "Termo de imagem", "O termo de uso de imagem de alguém marcado não vale no dia da peça: confira em Pauta → Pessoas e termos."]
    : ["ok", "Termo de imagem", "As pessoas marcadas têm o termo valendo no dia da peça."]);
  if(storyUsaPessoa(m) && d.pessoa !== "nenhuma" && !st.fotos.pessoa) out.push(["warn", "Foto da pessoa", "Escolha a foto da pessoa no acervo (ou marque “Sem pessoa”)."]);
  if(d.musica !== "nenhuma" || d.voz !== "nenhuma"){
    const fala = storyFalaDoStory(st);
    out.push(d.voz !== "nenhuma" && fala.length > 400 ? ["err", "Som", "A narração lê o título e o apoio: juntos passam de 400 caracteres. Encurte ou tire a narração."]
      : ["ok", "Som", [d.musica !== "nenhuma" ? "Música: " + STORY_MUSICAS[d.musica].toLowerCase() : "", d.voz !== "nenhuma" ? STORY_VOZES[d.voz] + " (o vídeo dura o que a fala pedir)" : ""].filter(Boolean).join(". ") + "."]);
  }
  const fim = R.fim || 0, sobra = +d.dur - fim, s = v => v.toFixed(1).replace(".", ",");
  out.push(sobra < 1.5 ? ["warn", "Tempo de leitura", `O texto termina de aparecer em ${s(fim)} s: aumente a duração ou encurte.`]
    : ["ok", "Tempo de leitura", `Tudo aparece em ${s(fim)} s e fica ${s(sobra)} s parado para leitura.`]);
  return out;
}
const storyTipoVideo = () => typeof MediaRecorder === "undefined" ? "" :
  ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find(t => MediaRecorder.isTypeSupported(t)) || "";
/* O vídeo do Story (1080 × 1920), gravado do próprio desenho em tempo real: MP4 quando o navegador grava MP4, senão WebM. */
async function gravarVideoStory(st, segundos, aviso, ac, antes){       // "antes": refaz o que o quadro precisa (o fundo do reel da arte)
  const som = await storySomDoStory(st, aviso);
  return storyGravar((cv, t) => { antes?.(); desenharStory(cv, st, t); }, segundos ?? som.dur, som, ac);
}
function storyBaixar(blob, nome){
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
}

/* ---------------------------------------------------------------- o bloco da peça */
let STORY_ATIVO = null;          // {peca, st, acervo, ctx, quadro, ...} do Story aberto na tela
function storyEstilo(){
  if(document.getElementById("story-estilo")) return;
  const s = document.createElement("style"); s.id = "story-estilo";
  s.textContent = `.story-grade{display:grid;grid-template-columns:minmax(0,290px) minmax(0,1fr);gap:18px;align-items:start}
  .story-tela{position:relative;width:100%;max-width:290px;aspect-ratio:9/16;border-radius:18px;overflow:hidden;background:#0B1B3F;box-shadow:0 6px 20px rgba(1,31,72,.25)}
  .story-tela canvas{width:100%;height:100%;display:block}
  .story-tela .story-zona{position:absolute;left:0;right:0;background:repeating-linear-gradient(45deg,rgba(188,21,27,.22) 0 8px,transparent 8px 16px);pointer-events:none}
  .story-galeria{display:grid;grid-template-columns:repeat(auto-fill,minmax(96px,1fr));gap:10px;margin:8px 0}
  .story-galeria button{border:2px solid var(--linha);border-radius:12px;background:#fff;padding:4px;cursor:pointer;text-align:center;font-size:.72rem;color:var(--marinho);font-weight:700}
  .story-galeria button[aria-pressed=true]{border-color:var(--vermelho)}
  .story-galeria canvas{width:100%;aspect-ratio:9/16;border-radius:8px;display:block;margin-bottom:3px;background:#0B1B3F}
  .story-filtro{display:flex;flex-wrap:wrap;gap:6px}
  .story-confs{list-style:none;padding:0;margin:8px 0}.story-confs li{display:flex;gap:8px;padding:5px 0;border-bottom:1px solid var(--linha);font-size:.88rem}
  .story-confs i{font-style:normal;font-weight:800;width:20px;text-align:center}.story-confs .ok i{color:#1E7B34}.story-confs .warn i{color:#A86A00}.story-confs .err i{color:var(--vermelho)}
  #reel-video-ver:not([hidden]),#reel-foto-ver:not([hidden]){display:block}#reel-quadro{max-width:100%;box-sizing:border-box;overflow:hidden}
  #moldes-previa .story-galeria{display:flex;overflow-x:auto;gap:8px;padding-bottom:6px}#moldes-previa .story-galeria button{flex:0 0 92px}
  #moldes-previa .peca-artes img.peca-arte{max-width:min(100%,420px)}
  #rede-estilo{min-width:0;max-width:100%;box-sizing:border-box}#rede-estilo select{max-width:100%;width:100%;box-sizing:border-box}#rede-estilo details{min-width:0}
  @media (max-width:640px){.story-grade{grid-template-columns:minmax(0,1fr)}.story-tela{margin:0 auto;max-width:240px}}`;
  document.head.appendChild(s);
}
const storyCampoHtml = (k, d, pad, des) => {
  const c = STORY_CAMPOS[k]; if(!c) return "";
  const id = "story-c-" + k, v = d[k], ex = pad[k] && typeof pad[k] === "string" ? ` placeholder="Ex.: ${h(String(pad[k]).split("\n")[0])}"` : "";
  if(c.tipo === "check") return `<label><input type="checkbox" id="${id}" data-story-campo="${k}"${v ? " checked" : ""}${des}> ${h(c.rot)}</label>`;
  const rot = `<label for="${id}">${h(c.rot)}</label>`, dica = c.dica ? `<p class="sub" style="margin:2px 0 0">${h(c.dica)}</p>` : "";
  if(c.tipo === "sel") return `<div>${rot}<select id="${id}" data-story-campo="${k}"${des}>${c.ops.map(([o, n]) => `<option value="${h(o)}"${o === v ? " selected" : ""}>${h(n)}</option>`).join("")}</select>${dica}</div>`;
  if(c.tipo === "area") return `<div>${rot}<textarea id="${id}" data-story-campo="${k}" maxlength="${c.max}" rows="${c.linhas || 2}"${ex}${des}>${h(v ?? "")}</textarea>${dica}</div>`;
  return `<div>${rot}<input id="${id}" type="text" data-story-campo="${k}" maxlength="${c.max}" value="${h(v ?? "")}"${ex}${des}>${dica}</div>`;
};
function storyCamposHtml(st, des, feed = !!STORY_ATIVO?.feed, opc = STORY_ATIVO?.opc || {}){
  const m = SM.M[st.molde], d = st.d, pad = m.padrao;
  const ordem = ["eyebrow", "titulo", "destaque", "numero", "unidade", "dia", "mes", "semana", "faltam", "veredito", "antes", "depois", "apoio", "itens", "pilula", "saudacao", "nome", "cargo", "nota"];
  // v0.147.0: na publicação (feed), o título e o apoio são a Chamada e a Linha de apoio da peça; sem botão desenhado, sem foto de pessoa
  const textos = ordem.filter(k => feed ? m.campos.includes(k) && !STORY_FEED_FORA.includes(k) && !(opc.agenda && k === "itens") : m.campos.includes(k) || (k === "titulo"));
  const fotoSel = (k, rot, lista) => `<div><label for="story-foto-${k}">${rot}</label><select id="story-foto-${k}" data-story-foto="${k}"${des}>
      <option value="">— nenhuma —</option>${lista.map(a => `<option value="${a.imagem_id}"${st.fotos[k] === a.imagem_id ? " selected" : ""}>${h(a.rotulo)}</option>`).join("")}</select></div>`;
  const acervo = (STORY_ATIVO?.acervo || []).filter(a => !feed || a.grupo !== "socios");
  return `<p class="sub" style="margin:0 0 6px"><b>${h(m.nome)}</b>: ${h(m.uso)}</p>
    <div class="grade">
      <div><label for="story-paleta">Cores</label><select id="story-paleta" data-story-campo="paleta"${des}>${Object.entries(SM.PAL).map(([k, p]) => `<option value="${k}"${k === d.paleta ? " selected" : ""}>${h(p.nome)}</option>`).join("")}</select></div>
      ${feed ? "" : `<div><label for="story-anim">Animação do texto</label><select id="story-anim" data-story-campo="anim"${des}>${Object.entries(SM.ANIM).map(([k, n]) => `<option value="${k}"${k === d.anim ? " selected" : ""}>${h(n)}</option>`).join("")}</select></div>
      <div><label for="story-dur">Duração (segundos)</label><input id="story-dur" type="number" min="4" max="15" step="1" data-story-campo="dur" value="${h(d.dur)}"${des}></div>`}</div>
    ${feed ? "" : `<div class="grade"><div><label for="story-musica">Música</label><select id="story-musica" data-story-campo="musica"${des}>${Object.entries(STORY_MUSICAS).map(([k, n]) => `<option value="${k}"${k === d.musica ? " selected" : ""}>${h(n)}</option>`).join("")}</select></div>
      <div><label for="story-voz">Narração (o título e o apoio)</label><select id="story-voz" data-story-campo="voz"${des}>${Object.entries(STORY_VOZES).map(([k, n]) => `<option value="${k}"${k === d.voz ? " selected" : ""}>${h(n)}</option>`).join("")}</select></div></div>`}
    <label><input type="checkbox" data-story-campo="caps"${d.caps ? " checked" : ""}${des}> Título em letras maiúsculas</label>
    ${textos.map(k => storyCampoHtml(k, d, pad, des)).join("")}
    ${storyUsaPessoa(m) && !feed ? `<div class="grade">${storyCampoHtml("pessoa", d, pad, des)}${fotoSel("pessoa", "Foto da pessoa (acervo, grupo Sócios)", acervo.filter(a => a.grupo === "socios"))}</div>` : ""}
    ${storyUsaFundo(m) && !(feed && opc.comFoto) ? `<div class="grade">${fotoSel("fundo", feed ? "Foto de fundo (acervo da Artecon, grupo Ambiente: sem pessoas)" : "Foto de fundo (acervo da Artecon)", acervo)}</div>` : ""}
    ${["cta", "contato", "zoom", "efeito"].filter(k => m.campos.includes(k) && !(feed && STORY_FEED_FORA.includes(k))).map(k => storyCampoHtml(k, d, pad, des)).join("")}
    ${m.campos.includes("contato") ? `<div class="grade">${["tel", "end1", "end2"].map(k => `<div><label for="story-c-${k}">${{tel:"Telefone", end1:"Endereço (linha 1)", end2:"Endereço (linha 2)"}[k]}</label>
      <input id="story-c-${k}" type="text" maxlength="40" data-story-campo="${k}" value="${h(d[k] || "")}"${des}></div>`).join("")}</div>` : ""}`;
}
/* O bloco do Story na peça (só quem edita). A configuração vai num campo escondido do formulário da peça ("story"): o Salvar de sempre
   grava junto com o resto, com a mesma trava da versão; o que não foi salvo aparece como alteração não salva. */
function blocoStory(p, ed, travada){
  if(ed && storyNoFeed(p)) return blocoEstiloArte(p, travada);
  if(!ed || p.formato !== "story") return "";
  storyEstilo();
  const st = storyDe(p), des = travada ? " disabled" : "", novo = !(p.story && typeof p.story === "object" && Object.keys(p.story).length);
  return `<section class="story-estudio" id="story-estudio" data-peca="${p.id}">
    <h3>Story animado</h3>
    <p class="sub">Escolha um dos ${SM.MOLDES.length} moldes, escreva os textos e confira: a prévia mostra o Story como sai (1080 × 1920), com as faixas que o Instagram cobre marcadas.
      Salve a peça e baixe o vídeo para postar nos Stories do Instagram e do Facebook pelo celular (a publicação automática dos Stories vem numa próxima versão).</p>
    <textarea name="story" id="story-dados" hidden${novo ? ' data-novo="1"' : ""}${des}>${h(JSON.stringify(st))}</textarea>
    <div class="story-grade">
      <div><div class="story-tela" id="story-tela"><canvas width="540" height="960" id="story-canvas" role="img" aria-label="Prévia do Story"></canvas>
          <div class="story-zona" style="top:0;height:${(SM.ZT / SM.H * 100).toFixed(2)}%" hidden></div><div class="story-zona" style="bottom:0;height:${((SM.H - SM.ZB) / SM.H * 100).toFixed(2)}%" hidden></div></div>
        <div class="acoes"><button class="btn peq sec" type="button" data-acao="story-repetir">↻ Repetir</button>
          <button class="btn peq sec" type="button" data-acao="story-tocar">▶ Com som</button>
          <label class="sub" style="margin:0"><input type="checkbox" id="story-ver-zonas"> Ver as faixas do Instagram</label></div></div>
      <div>
        <details id="story-moldes"${p.story && Object.keys(p.story).length ? "" : " open"}><summary><b>Molde: <span id="story-molde-nome">${h(SM.M[st.molde].nome)}</span></b> (trocar: ${SM.MOLDES.length} moldes)</summary>
          <div class="story-filtro" role="group" aria-label="Grupos de moldes"><button class="chip" type="button" data-acao="story-grupo" data-grupo="" aria-pressed="true">Todos (24)</button>
            ${STORY_GRUPOS.map(([n, ids]) => `<button class="chip" type="button" data-acao="story-grupo" data-grupo="${h(n)}" aria-pressed="false">${h(n)} (${ids.length})</button>`).join("")}</div>
          <div class="story-galeria" id="story-galeria">${STORY_GRUPOS.flatMap(([n, ids]) => ids.map(id => `<button type="button" data-acao="story-molde" data-molde="${id}" data-grupo="${h(n)}"
            aria-pressed="${id === st.molde}"${des}><canvas width="180" height="320" data-story-mini="${id}" aria-hidden="true"></canvas>${h(SM.M[id].nome)}</button>`)).join("")}</div></details>
        <div id="story-campos">${storyCamposHtml(st, des)}</div>
        <h4 style="margin:12px 0 2px">Conferências</h4><ul class="story-confs" id="story-confs" aria-live="polite"></ul>
        <div class="acoes"><button class="btn verde" type="button" data-acao="story-video">Baixar o vídeo do Story</button>
          <button class="btn sec" type="button" data-acao="story-png">Baixar a imagem (PNG)</button>
          <span class="sub" id="story-andamento" role="status" aria-live="polite"></span></div>
        <p class="sub">O vídeo sai do Story <b>salvo</b> e só com as conferências sem vermelho. O botão desenhado não é link: no Story manual, ponha a figurinha de link pelo celular.</p>
      </div></div></section>`;
}
/* Depois de desenhar a peça: o acervo (só a lista; a foto escolhida vem do banco), as imagens, a prévia animada e as miniaturas */
async function montarStory(p, ctx){
  const box = $("#story-estudio"); if(!box) { STORY_ATIVO = null; return; }
  const lista = (typeof listaAcervo === "function" ? await listaAcervo() : null) || [];
  const acervo = lista.map(a => ({imagem_id:a.imagem_id, grupo:a.grupo, rotulo:`${a.grupo === "socios" ? "Sócios" : "Ambiente"} · ${a.nome || "foto " + a.id}`}));
  const feed = box.dataset.feed === "1", st = feed ? storyDoFeed(p) : storyDe(p);
  if(feed) st.fotos.pessoa = null;
  STORY_ATIVO = {peca:p.id, data:p.data, st, acervo, feed, opc:feed ? storyOpcFeed(p) : {}, ligado:feed && storyFeedLigado(p), ctx:{...ctx, grupoFoto:id => acervo.find(a => a.imagem_id === id)?.grupo}, t0:performance.now(), vez:(STORY_ATIVO?.vez || 0) + 1};
  if(acervo.length) $("#story-campos").innerHTML = storyCamposHtml(st, $("#story-estudio [data-story-campo]")?.disabled ? " disabled" : "", feed, STORY_ATIVO.opc);
  const eu = STORY_ATIVO;
  await storyMontarImagens(st, () => STORY_ATIVO === eu && !eu.fotoVez);       // a foto trocada no meio da montagem vale mais
  storyAtualizar(false);
  storyMiniaturas();
  const vez = STORY_ATIVO.vez, cv = $("#story-canvas");
  const passo = now => {
    if(!STORY_ATIVO || STORY_ATIVO.vez !== vez || !document.body.contains(cv)) return;
    const a = STORY_ATIVO, dur = +a.st.d.dur + 1.2; let t = (now - a.t0) / 1000;
    if(t > dur){ a.t0 = now; t = 0; }
    desenharStory(cv, a.st, storyParado() ? +a.st.d.dur : t);
    requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}
function storyMiniaturas(){
  for(const c of document.querySelectorAll("[data-story-mini]")){
    const m = SM.M[c.dataset.storyMini], d = m.id === STORY_ATIVO?.st.molde ? STORY_ATIVO.st.d : {...m.padrao, tel:STORY_FONE.tel, end1:STORY_FONE.end1, end2:STORY_FONE.end2, legal:true};
    desenharStory(c, {molde:m.id, d, fotos:{}}, +d.dur + 2);
  }
}
/* Uma mudança nos campos: o estado, o campo escondido do formulário (só se mudou de verdade), a prévia e as conferências */
function storyAtualizar(gravar = true){
  const a = STORY_ATIVO; if(!a) return;
  if(a.feed){
    if(a.st.d.cta !== "nenhum") a.st = {...a.st, d:{...a.st.d, cta:"nenhum"}};       // no feed, sem botão desenhado (nem depois de trocar o molde)
    const campo = $("#story-dados"), novo = a.ligado ? JSON.stringify({...a.st, feed:true}) : "";
    if(gravar && campo && campo.value !== novo){ campo.value = novo; if(typeof pecaArteMudou === "function") pecaArteMudou(); }
    a.erros = 0; return;
  }
  if(gravar){
    const campo = $("#story-dados"), novo = JSON.stringify(a.st);
    if(campo && campo.value !== novo) campo.value = novo;
  }
  const confs = conferirStory(a.st, a.ctx), ic = {ok:"✓", warn:"!", err:"×"};
  const ul = $("#story-confs");
  if(ul) ul.innerHTML = confs.map(([s, t, x]) => `<li class="${s}"><i aria-hidden="true">${ic[s]}</i><div><b>${h(t)}</b> <span>${h(x)}</span></div></li>`).join("");
  a.erros = confs.filter(c => c[0] === "err").length;
}
function storyLerCampo(el){
  const a = STORY_ATIVO; if(!a) return;
  const k = el.dataset.storyCampo, m = SM.M[a.st.molde];
  const d = {...a.st.d, [k]:el.type === "checkbox" ? el.checked : el.value};
  a.st = {...a.st, d:storyDados(m, d, false)};
  if(k === "dur" || k === "anim") a.t0 = performance.now();
  if(k === "anim") storyMoverUmaVez();                                       // v0.160.0
  storyAtualizar();
  const mini = document.querySelector(`[data-story-mini="${a.st.molde}"]`); if(mini) desenharStory(mini, a.st, +a.st.d.dur + 2);
}
async function storyLerFoto(el){
  const a = STORY_ATIVO; if(!a) return;
  a.st = {...a.st, fotos:{...a.st.fotos, [el.dataset.storyFoto]:Number(el.value) || null}};
  const vez = a.fotoVez = (a.fotoVez || 0) + 1;          // duas escolhas seguidas: a que carregar por último não passa por cima da mais nova
  if(!(await storyMontarImagens(a.st, () => STORY_ATIVO === a && a.fotoVez === vez))) return;
  storyAtualizar(); storyMiniaturas();
}
function storyPodeBaixar(el){
  const a = STORY_ATIVO; if(!a) throw new ErroApi("Abra a peça de novo.");
  const f = el.closest("form[data-form=peca]");
  if(f && typeof pecaMudou === "function" && pecaMudou(f)) throw new ErroApi("Há alterações não salvas na peça: salve antes de baixar (o arquivo sai do Story salvo).");
  if($("#story-dados")?.dataset.novo) throw new ErroApi("Salve a peça com o Story antes de baixar (o arquivo sai do Story salvo).");
  storyAtualizar(false);
  if(a.erros) throw new ErroApi("Corrija o que está em vermelho nas Conferências antes de baixar.");
  return a;
}
const storyNomeArquivo = (a, ext) => `story-${a.data}-peca-${a.peca}.${ext}`;

const STORY = {
  acoes:{
    "story-molde": el => { const a = STORY_ATIVO; if(!a || el.disabled) return;
      a.st = storyTrocarMolde(a.st, el.dataset.molde); a.t0 = performance.now();
      document.querySelectorAll("[data-acao=story-molde]").forEach(b => b.setAttribute("aria-pressed", String(b === el)));
      $("#story-molde-nome").textContent = SM.M[a.st.molde].nome;
      $("#story-campos").innerHTML = storyCamposHtml(a.st, "", a.feed);
      if(a.feed && !a.ligado){ a.ligado = true; const t = $("#estilo-tipo"); if(t) t.value = "molde"; }
      storyAtualizar(); },
    "story-grupo": el => { document.querySelectorAll("[data-acao=story-grupo]").forEach(b => b.setAttribute("aria-pressed", String(b === el)));
      document.querySelectorAll("#story-galeria [data-acao=story-molde]").forEach(b => { b.hidden = !!b.dataset.semFoto || (!!el.dataset.grupo && b.dataset.grupo !== el.dataset.grupo); }); },
    "story-repetir": () => { if(STORY_ATIVO){ storyMoverUmaVez(); STORY_ATIVO.t0 = performance.now(); } },
    "story-png": el => { const a = storyPodeBaixar(el), cv = document.createElement("canvas"); cv.width = SM.W; cv.height = SM.H;
      desenharStory(cv, a.st, +a.st.d.dur + 3);
      return new Promise(ok => cv.toBlob(b => { storyBaixar(b, storyNomeArquivo(a, "png")); recado("Imagem do Story baixada (1080 × 1920)."); ok(); }, "image/png")); },
    "story-video": async el => { const a = storyPodeBaixar(el), and = $("#story-andamento"), ac = storyNovoAudio(a.st.d);
      if(and) and.textContent = `Gravando o vídeo (${a.st.d.dur} s)…`;
      try{ const b = await gravarVideoStory(a.st, undefined, t => { if(and) and.textContent = t; }, ac); storyBaixar(b, storyNomeArquivo(a, b.type === "video/mp4" ? "mp4" : "webm"));
        recado(`Vídeo do Story baixado (${b.type === "video/mp4" ? "MP4" : "WebM"}, 1080 × 1920${b.comSom ? ", com som" : ""}). Poste pelo celular nos Stories do Instagram e do Facebook.`); }
      catch(e){ storyFecharAudio(ac); throw e; }
      finally{ if(and) and.textContent = ""; } },
    "story-tocar": async () => { const a = STORY_ATIVO; if(!a) return; const st = a.st;
      if(!(await storyTocar(st.d, () => storySomDoStory(st), () => STORY_ATIVO === a, t0 => { a.t0 = t0; })))
        recado("Escolha a música ou a narração para ouvir o Story com som.", "aviso"); }},
  forms:{}, navegacao:["story-grupo", "story-repetir", "story-tocar"]
};
document.addEventListener("input", ev => { if(ev.target.matches?.("#story-estudio [data-story-campo]")) storyLerCampo(ev.target); });
document.addEventListener("change", ev => {
  if(ev.target.matches?.("#story-estudio select[data-story-campo], #story-estudio input[type=checkbox][data-story-campo]")) storyLerCampo(ev.target);
  if(ev.target.matches?.("#story-estudio [data-story-foto]")) storyLerFoto(ev.target);
  if(ev.target.id === "estilo-tipo" && STORY_ATIVO?.feed){ STORY_ATIVO.ligado = ev.target.value === "molde"; const c = $("#estilo-corpo"); if(c) c.hidden = !STORY_ATIVO.ligado; storyAtualizar(); }
  if(ev.target.id === "story-ver-zonas") document.querySelectorAll("#story-tela .story-zona").forEach(z => { z.hidden = !ev.target.checked; });
});

/* ---------------------------------------------------------------- v0.147.0: "Criar Story desta notícia" (o conteúdo aprovado) */
/* A notícia aprovada vira uma peça da Pauta de tipo "notícia" e formato "story", de hoje, já com o Story montado: o molde pela relevância
   (alta: Alerta; as outras: Radar Notícias), o título, a primeira frase do texto como apoio e a fonte na nota. As frases do texto com
   número ou data vão para as Informações conferidas, com a fonte da notícia (o texto aprovado já passou pela conferência do Radar):
   assim o Story não pede para digitar de novo. A mesma notícia não vira dois Stories: o segundo clique abre o que já existe. */
const storySemMarcas = t => String(t || "").replace(/\*\*/g, "").replace(/^#{1,6}\s*/gm, "").replace(/^\s*-\s+/gm, "").replace(/\\\|/g, "|");
const storyFrases = t => storySemMarcas(t).split("\n").filter(l => !/^\s*\|/.test(l)).join("\n")
  .split(/(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ0-9"“])|\n+/u).map(s => s.replace(/\s+/g, " ").trim()).filter(s => s.length >= 12);
const storyCortar = (t, max) => { t = String(t || "").trim(); if(t.length <= max) return t; const c = t.slice(0, max - 1); return (c.includes(" ") ? c.replace(/\s+\S*$/, "") : c).replace(/[\s,;:.]+$/, "") + "…"; };
function storyDaNoticiaDados(c){
  const alta = c.radar_assuntos?.relevancia === "alta", m = SM.M[alta ? "alerta" : "noticias"], fonte = storyCortar(c.fonte_credito || "", 120);
  const frases = storyFrases(c.corpo), titulo = storyCortar(storySemMarcas(c.titulo).replace(/\s+/g, " "), 140);
  const apoio = storyCortar(frases.find(f => f.toLowerCase() !== titulo.toLowerCase()) || "", 220);
  const d = storyDados(m, {eyebrow:alta ? "Atenção" : "Radar Notícias", titulo, apoio, nota:fonte ? "Fonte: " + fonte : "", cta:"Confira a notícia completa"}, true);
  const conferidas = [...new Set([titulo, ...frases].filter(f => /\d/.test(f)))].slice(0, 12)
    .map(f => ({informacao:storyCortar(f, 300), fonte:storyCortar(fonte ? `${fonte} (notícia aprovada no Radar)` : "Notícia aprovada no Radar", 300)}));
  return {story:{molde:m.id, d, fotos:{pessoa:null, fundo:null}}, conferidas, titulo};
}
async function storyDaNoticia(id){
  if(typeof podeEditar === "function" && !podeEditar()) throw new ErroApi("Só quem edita cria o Story.");
  const [c] = await ler("radar_conteudos", {select:"id,titulo,corpo,fonte_credito,status,radar_assuntos(relevancia)", id:"eq." + Number(id)});
  if(!c) throw new ErroApi("Conteúdo não encontrado (atualize a página).");
  if(c.status !== "aprovado") throw new ErroApi("Só a notícia aprovada vira Story: aprove o texto antes.");
  const marca = `[notícia ${c.id}]`, abrir = async (pid, msg) => {
    E.etapa = null; E.assunto = null; E.aba = "pauta"; E.pauta.peca = Number(pid); E.pauta.vista = "semana"; E.pauta.nova = null; E.pauta.novaReel = null; window.scrollTo(0, 0);
    await desenhar(); recado(msg); };
  const [ja] = await ler("radar_pauta_pecas", {select:"id", formato:"eq.story", situacao:"neq.cancelada", observacao:"like.*" + marca + "*", order:"id.desc", limit:"1"});
  if(ja) return abrir(ja.id, "Esta notícia já tem um Story: abri o que já existe.");
  if(typeof ehAdmin === "function" && !ehAdmin()) throw new ErroApi("Esta notícia ainda não tem Story e só o administrador cria peça nova na Pauta: peça a ele (o botão é este mesmo). Depois de criado, você abre e edita por aqui.");
  const x = storyDaNoticiaDados(c);
  const pid = Number(await rpc("radar_pauta_criar", {p_peca:{data:hojeBrasilia(), tipo:"noticia", formato:"story", assunto:storyCortar(x.titulo, 1000),
    objetivo:"Informar", quem_aparece:"", observacao:`Story criado da notícia aprovada ${marca}`}}));
  await alterar("radar_pauta_pecas", {id:"eq." + pid, select:"id"}, {story:x.story, conferidas:x.conferidas});
  return abrir(pid, `Story criado para hoje com o molde ${SM.M[x.story.molde].nome}${x.conferidas.length ? ` e ${x.conferidas.length} informação(ões) conferida(s) da notícia` : ""}. Confira a prévia, salve se mudar algo e baixe o vídeo.`);
}
STORY.acoes["story-da-noticia"] = el => storyDaNoticia(el.dataset.id);

/* ---------------------------------------------------------------- v0.147.0: os 24 moldes na publicação (Imagem 4:5) e no carrossel */
/* Na peça de Imagem 4:5 ou Carrossel (não agenda), o "Estilo da arte": o padrão do Radar ou um dos 24 moldes, parado (o último quadro
   da animação), em 1080 × 1350. Vai na mesma coluna do Story (radar_pauta_pecas.story, com feed:true; vazio = o padrão do Radar).
   A Chamada e a Linha de apoio da peça são o título e o apoio do molde; os cartões do carrossel saem no mesmo estilo (no molde que não é
   de texto corrido, no Radar Notícias com as mesmas cores). Sem botão desenhado (no feed não faz sentido), sem a foto de pessoa (a foto
   da peça segue o termo de imagem da Pauta) e a identificação legal na faixa branca de toda lâmina, como no padrão. A lâmina passa
   pela mesma prévia, conferência, aprovação e publicação automática de sempre. */
const STORY_FEED_FORA = ["titulo", "apoio", "cta", "pessoa"];
const STORY_FEED_FORMATOS = ["imagem", "carrossel", "foto", "carrossel_fotos"];          // v0.148.0: também Foto e Carrossel de fotos
// v0.161.0: nos moldes de equipe e de foto grande o texto do cartão (até 220 caracteres) não cabe: os cartões vão no Radar Notícias
const STORY_CARTAO_OK = m => !["pessoa", "dupla", "festiva", "bastidores"].includes(m.id)
  && m.campos.every(k => ["eyebrow", "titulo", "destaque", "apoio", "nota", "cta", "pessoa", "contato", "zoom", "efeito", "saudacao"].includes(k));
const storyNoFeed = p => STORY_FEED_FORMATOS.includes(p.formato) && !["noticia", "sem_post"].includes(p.tipo);       // v0.148.0: e a Agenda da semana
/* v0.148.0: nos formatos com foto (Foto e Carrossel de fotos), a foto da peça entra no lugar da foto do molde: só os moldes com lugar
   para foto (de fundo ou da pessoa) servem. Na Agenda da semana, a lista dos compromissos vai nos itens do molde (no molde sem itens,
   no apoio); o que passa do que o molde mostra vai para os cortes (a aprovação trava), nunca some calado. */
const storyFeedComFoto = formato => ["foto", "carrossel_fotos"].includes(formato);
const storyTemFoto = m => storyUsaFundo(m) || storyUsaPessoa(m);
const STORY_ITENS_MAX = {lista:3, checklist:6, comparativo:3, solucoes:3, resumo:5, dados:6, preparada:4, autoridade:4, convite:4, cartaopreto:3, fotoicones:3, notificacoes:4, linhatempo:6, cupom:5, chat:2, carimbo:4, postit:4};
const storyFeedLigado = p => !!(p.story && typeof p.story === "object" && SM.M[p.story.molde]);
// o molde sugerido no feed pelo tipo da peça (só moldes sem foto de pessoa); os textos de exemplo do molde não vão ao ar sem querer
const STORY_FEED_SUGERIDO = {educativo:"vocesabia", comercial:"solucoes", captacao:"solucoes", bastidor:"bastidores", agenda:"resumo"};
const storyOpcFeed = p => ({comFoto:storyFeedComFoto(p.formato), agenda:p.tipo === "agenda"});
function storyDoFeed(p){
  if(storyFeedLigado(p)){ const st = storyDe(p); st.d = storyDados(SM.M[st.molde], {...st.d, cta:"nenhum"}, false); return st; }
  let m = SM.M[STORY_FEED_SUGERIDO[p.tipo]] || SM.M.noticias;
  if(storyFeedComFoto(p.formato)) m = SM.M[{quem_cuida:"pessoa", bastidor:"bastidores", data_equipe:"festiva"}[p.tipo]] || (storyTemFoto(m) ? m : SM.M.cartao);
  return {molde:m.id, d:storyDados(m, {titulo:p.chamada || (p.tipo === "agenda" ? "Agenda da semana" : ""), apoio:p.apoio || "", cta:"nenhum"}, true), fotos:{pessoa:null, fundo:null}};
}
function blocoEstiloArte(p, travada){
  storyEstilo();
  const st = storyDoFeed(p), des = travada ? " disabled" : "", ligado = storyFeedLigado(p), opc = storyOpcFeed(p);
  const semFoto = id => opc.comFoto && !storyTemFoto(SM.M[id]);
  const nFoto = Object.values(SM.M).filter(m => m.id !== "reelanim" && storyTemFoto(m)).length;
  return `<section class="story-estudio" id="story-estudio" data-feed="1" data-peca="${p.id}"${opc.comFoto ? ' data-com-foto="1"' : ""}${opc.agenda ? ' data-agenda="1"' : ""}>
    <h3>Estilo da arte</h3>
    <p class="sub">O padrão do Radar ou um dos ${SM.MOLDES.length} moldes dos Stories, parado, em 1080 × 1350. A Chamada da arte e a Linha de apoio são o título e o apoio do molde${["carrossel", "carrossel_fotos"].includes(p.formato) ? "; os cartões saem no mesmo estilo" : ""}.
      A identificação legal vai na faixa branca de toda lâmina. A prévia é a da Arte, abaixo: o que aparece lá é o que se aprova e o que a agenda publica.</p>
    ${opc.comFoto ? `<p class="sub" id="estilo-com-foto">A foto da peça entra no lugar da foto do molde (de fundo ou da pessoa, em moldura), sem mexer no rosto; a linha das pessoas vai logo acima da faixa legal. Aparecem só os ${nFoto} moldes com lugar para foto.</p>` : ""}
    ${opc.agenda ? `<p class="sub" id="estilo-agenda">Agenda da semana: as Informações conferidas vão nos itens do molde (um por linha; no molde sem itens, no apoio). O que não couber trava a aprovação, como no padrão.</p>` : ""}
    <textarea name="story" id="story-dados" hidden${des}>${ligado ? h(JSON.stringify({...st, feed:true})) : ""}</textarea>
    <div><label for="estilo-tipo">Estilo</label><select id="estilo-tipo"${des}><option value=""${ligado ? "" : " selected"}>Padrão do Radar</option>
      <option value="molde"${ligado ? " selected" : ""}>Um dos ${SM.MOLDES.length} moldes</option></select></div>
    <div id="estilo-corpo"${ligado ? "" : " hidden"}>
      <details id="story-moldes"${ligado ? "" : " open"}><summary><b>Molde: <span id="story-molde-nome">${h(SM.M[st.molde].nome)}</span></b> (trocar: ${SM.MOLDES.length} moldes)</summary>
        <div class="story-filtro" role="group" aria-label="Grupos de moldes"><button class="chip" type="button" data-acao="story-grupo" data-grupo="" aria-pressed="true">Todos (24)</button>
          ${STORY_GRUPOS.map(([n, ids]) => `<button class="chip" type="button" data-acao="story-grupo" data-grupo="${h(n)}" aria-pressed="false">${h(n)} (${ids.length})</button>`).join("")}</div>
        <div class="story-galeria" id="story-galeria">${STORY_GRUPOS.flatMap(([n, ids]) => ids.map(id => `<button type="button" data-acao="story-molde" data-molde="${id}" data-grupo="${h(n)}"
          aria-pressed="${id === st.molde}"${semFoto(id) ? " data-sem-foto=\"1\" hidden" : ""}${des}><canvas width="180" height="320" data-story-mini="${id}" aria-hidden="true"></canvas>${h(SM.M[id].nome)}</button>`)).join("")}</div></details>
      <div id="story-campos">${storyCamposHtml(st, des, true, opc)}</div>
      <p class="sub">Número ou data nos campos do molde também precisa estar nas Informações conferidas (a conferência da peça trava como na chamada).</p></div></section>`;
}
/* O estilo salvo/na tela (o campo escondido): {molde, d, fotos} ou null (o padrão do Radar) */
function storyEstiloDoForm(f){
  const c = f?.elements?.story; if(!c || !$("#story-estudio[data-feed='1']")) return null;
  let x = null; try{ x = c.value.trim() ? JSON.parse(c.value) : null; }catch(e){ return null; }
  return x && SM.M[x.molde] ? x : null;
}
/* Os textos do molde além do título e do apoio (o que também vai ao ar na lâmina): para os termos e os números da conferência */
function storyTextosFeed(f){
  const est = storyEstiloDoForm(f); if(!est) return "";
  const m = SM.M[est.molde];
  const agenda = (f.elements.tipo?.value || f.dataset.tipo) === "agenda";
  return STORY_TEXTOS.filter(k => m.campos.includes(k) && !STORY_FEED_FORA.includes(k) && !(agenda && k === "itens")).map(k => String(est.d?.[k] || "").trim()).filter(Boolean).join("\n");
}
/* Uma lâmina do molde (a capa ou um cartão) em larg × alt (a área acima da faixa legal): a zona segura do Story (de 250 a 1580 px),
   inteira e centrada, com as laterais preenchidas pelo próprio desenho desfocado. Devolve {canvas, textos, cortes, lugar} ou {erro}.
   v0.148.0: "imagem" (a foto da peça ou a imagem da notícia, já carregada como data URL) entra no lugar da foto do molde: de fundo, ou da
   pessoa (em moldura) quando "podePessoa" e a peça tem pessoa (ou o molde só tem esse lugar); "fotoObrigatoria" (Foto e Carrossel de
   fotos) recusa o molde sem lugar para foto. "itens" (a lista da Agenda da semana) vai nos itens do molde ou no apoio. O título e o apoio
   que passam do tamanho do campo do molde vão para os cortes (antes saíam aparados, calados). "avisoIA": a imagem da IA leva o aviso. */
/* v0.156.0: a lâmina em qualquer instante da animação — storyLaminaPreparar monta tudo uma vez (as fotos, os textos, os cortes) e devolve
   quadro(t), que desenha o instante t no tamanho pedido (a prévia anima com ele; o arquivo usa o quadro final, como antes). As fotos da
   lâmina são guardadas e voltam a cada quadro (outras artes da tela trocam o SM.IMG no meio). */
const STORY_FOTOS = ["pessoa1", "duplaA", "duplaB", "trio", "equipe", "escritorio", "natal", "fotoDupla", "fotoGrupo"];
function storyComFotos(f, fn){
  const antes = STORY_FOTOS.map(k => [SM.IMG[k], SM.IMGF[k]]);
  STORY_FOTOS.forEach(k => { SM.IMG[k] = f.IMG[k]; SM.IMGF[k] = f.IMGF[k]; });
  try{ return fn(); } finally{ STORY_FOTOS.forEach((k, i) => { SM.IMG[k] = antes[i][0]; SM.IMGF[k] = antes[i][1]; }); }
}
const storyFotosAgora = () => ({IMG:Object.fromEntries(STORY_FOTOS.map(k => [k, SM.IMG[k]])), IMGF:Object.fromEntries(STORY_FOTOS.map(k => [k, SM.IMGF[k]]))});
async function storyLamina(l, larg, alt, topo = 0){          // v0.148.2: "topo", a faixa de cima livre (a página "1/4" do carrossel)
  const p = await storyLaminaPreparar(l, larg, alt, topo); if(p.erro) return p;
  const R = p.quadro(p.final); if(R.erro) return {erro:"O molde não conseguiu desenhar com estes textos: " + R.erro};
  R.cortes.forEach(c => p.cortes.add(p.nomes[c] || "texto"));
  return {canvas:p.canvas, textos:p.textos, cortes:[...p.cortes], lugar:p.lugar};
}
/* v0.161.0: o fundo no lugar da foto, quando não há foto: o degradê das cores do molde com dois círculos e linhas finas (um por paleta) */
const STORY_FUNDO_SEM_FOTO = {};
function storyFundoSemFoto(paleta){
  if(STORY_FUNDO_SEM_FOTO[paleta]) return STORY_FUNDO_SEM_FOTO[paleta];
  const P = SM.PAL[paleta] || SM.PAL.marinho, c = document.createElement("canvas"); c.width = c.naturalWidth = 1080; c.height = c.naturalHeight = 1350;
  const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, 1080, 1350);
  g.addColorStop(0, P.bg2); g.addColorStop(1, P.bg1); x.fillStyle = g; x.fillRect(0, 0, 1080, 1350);
  x.fillStyle = P.destaque; x.globalAlpha = .22; x.beginPath(); x.arc(850, 330, 380, 0, 2 * Math.PI); x.fill();
  x.globalAlpha = .14; x.beginPath(); x.arc(170, 1120, 460, 0, 2 * Math.PI); x.fill();
  x.globalAlpha = .07; x.strokeStyle = P.texto; x.lineWidth = 2;
  for(let i = -1350; i < 1080; i += 54){ x.beginPath(); x.moveTo(i, 0); x.lineTo(i + 1350, 1350); x.stroke(); }
  x.globalAlpha = 1;
  return STORY_FUNDO_SEM_FOTO[paleta] = c;
}
async function storyLaminaPreparar(l, larg, alt, topo = 0){
  const est = l.estilo || {}, m0 = SM.M[est.molde];
  if(!m0) return {erro:"O molde escolhido não existe mais: escolha outro no Estilo da arte."};
  const temImagem = /^data:image\/(jpeg|png|webp);base64,/.test(String(l.imagem || ""));
  if(temImagem && l.fotoObrigatoria && !storyTemFoto(m0))
    return {erro:`O molde ${m0.nome} não tem lugar para foto: escolha no Estilo da arte um molde com foto (a foto da peça precisa ir na lâmina).`};
  const base = storyDados(m0, est.d && typeof est.d === "object" ? est.d : {}, false);
  const m = l.cartao && !(temImagem && l.fotoObrigatoria) && !STORY_CARTAO_OK(m0) ? SM.M.noticias : m0;
  const cortes = new Set(), itens = Array.isArray(l.itens) ? l.itens.map(x => String(x || "").replace(/\s+/g, " ").trim()).filter(Boolean) : null;
  let texto = String(l.texto || "");
  if(itens && !m.campos.includes("itens")) texto = [texto, ...itens].filter(Boolean).join("\n");
  if(String(l.titulo || "").length > STORY_CAMPOS.titulo.max) cortes.add("titulo");
  if(texto.length > STORY_CAMPOS.apoio.max) cortes.add("texto");
  const d = l.cartao ? storyDados(m, {paleta:base.paleta, caps:base.caps, eyebrow:m === m0 ? base.eyebrow : "", titulo:l.titulo || "", apoio:texto}, true)
    : storyDados(m0, {...base, titulo:l.titulo || "", apoio:texto}, false);
  if(itens && m.campos.includes("itens")){
    const junto = itens.join("\n");
    if(itens.length > (STORY_ITENS_MAX[m.id] || 3) || junto.length > STORY_CAMPOS.itens.max) cortes.add("lista");
    d.itens = junto.slice(0, STORY_CAMPOS.itens.max);
  }
  d.cta = "nenhum"; d.legal = false; if("pessoa" in d) d.pessoa = "nenhuma";
  if(l.cartao){ d.nota = ""; d.destaque = ""; }
  // o lugar da foto: o fundo, ou a pessoa em moldura (só a foto da peça, que passou pelo termo de imagem da Pauta)
  const lugar = !temImagem ? "" : l.podePessoa && storyUsaPessoa(m) && (l.comPessoa || !storyUsaFundo(m)) ? "pessoa" : storyUsaFundo(m) ? "fundo" : "";
  const fundoId = Number.isInteger(est.fotos?.fundo) ? est.fotos.fundo : null, grupo = STORY_ATIVO?.ctx?.grupoFoto?.(fundoId);
  const st = {molde:m.id, d, fotos:{pessoa:null, fundo:temImagem || grupo === "socios" ? null : fundoId}};
  await storyMontarImagens(st);
  if(temImagem){
    const img = await storyCarregar(l.imagem);
    if(!img || !img.naturalWidth) return {erro:"Não foi possível ler a foto da lâmina: envie de novo."};
    if(lugar === "fundo") for(const k of ["escritorio", "natal", "fotoDupla", "fotoGrupo"]) SM.IMG[k] = img;
    if(lugar === "pessoa"){ const ret = storyRetrato(img), esf = storyEsfumar(ret); d.pessoa = "pessoa1";
      for(const k of ["pessoa1", "duplaA", "duplaB", "trio", "equipe"]){ SM.IMG[k] = ret; SM.IMGF[k] = esf; } }
  }
  // v0.161.0: sem foto, o lugar da foto de fundo ganha um fundo desenhado nas cores do molde (antes, um bloco vazio ou cinza)
  if(!temImagem && fundoId === null && storyUsaFundo(m)) for(const k of ["escritorio", "natal", "fotoDupla", "fotoGrupo"]) SM.IMG[k] = storyFundoSemFoto(d.paleta);
  const fotos = storyFotosAgora(), e = larg / 1080, s = Math.min(1, larg * 1.25 / SM.W);       // o desenho do molde em escala (a prévia é pequena)
  const cv = document.createElement("canvas"); cv.width = Math.round(SM.W * s); cv.height = Math.round(SM.H * s);
  const out = document.createElement("canvas"); out.width = larg; out.height = alt;
  const x = out.getContext("2d"), zh = SM.ZB - SM.ZT, k = Math.min(larg / SM.W, (alt - topo) / zh), w = SM.W * k, a = zh * k, kc = Math.max(larg / SM.W, alt / zh);
  const textos = STORY_TEXTOS.filter(k => m.campos.includes(k) || k === "titulo" || k === "apoio").map(k => String(d[k] || "").trim()).filter(Boolean);
  const av = typeof AVISO_IA === "string" ? AVISO_IA : "Imagem ilustrativa gerada por IA", comAviso = !!(l.avisoIA && lugar);
  if(comAviso) textos.push(av);
  const quadro = t => {
    SM.OPC.folga = true;
    let R; try{ R = storyComFotos(fotos, () => desenharStory(cv, st, t)); } finally{ SM.OPC.folga = false; }
    if(R.erro) return R;
    x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
    x.fillStyle = (SM.PAL[d.paleta] || SM.PAL.marinho).bg1; x.fillRect(0, 0, larg, alt);
    try{ x.filter = `blur(${26 * e}px)`; }catch(err){}
    x.drawImage(cv, 0, SM.ZT * s, SM.W * s, zh * s, (larg - SM.W * kc) / 2 - 30 * e, (alt - zh * kc) / 2 - 30 * e, SM.W * kc + 60 * e, zh * kc + 60 * e);
    try{ x.filter = "none"; }catch(err){}
    x.drawImage(cv, 0, SM.ZT * s, SM.W * s, zh * s, (larg - w) / 2, topo + (alt - topo - a) / 2, w, a);
    if(comAviso){         // a imagem gerada por IA leva o aviso na própria lâmina (como na imagem da publicação)
      x.font = `600 ${24 * e}px "DM Sans", Arial, sans-serif`; x.textBaseline = "middle"; const wa = x.measureText(av).width + 32 * e;
      x.fillStyle = "rgba(1,31,72,.78)"; x.beginPath(); x.roundRect ? x.roundRect(larg - wa - 24 * e, alt - 66 * e, wa, 44 * e, 22 * e) : x.rect(larg - wa - 24 * e, alt - 66 * e, wa, 44 * e); x.fill();
      x.fillStyle = "#fff"; x.fillText(av, larg - wa - 8 * e, alt - 44 * e);
    }
    return R;
  };
  // v0.161.0: os itens que o Radar tirou do texto (não os escritos à mão): o que não cabe no molde sai do fim (ficam pelo menos 2), em vez
  // de sair cortado e travar a autorização
  if(l.itensAuto && itens && d.itens) for(;;){
    const R = quadro(+d.dur + 3), ls = String(d.itens).split("\n");
    if(R.erro || !R.cortes.includes("Itens") || ls.length <= 2) break;
    d.itens = ls.slice(0, -1).join("\n");
  }
  return {canvas:out, quadro, final:+d.dur + 3, dur:+d.dur, textos, cortes, lugar, nomes:{"Título":"titulo", "Apoio":"texto", "Itens":itens ? "lista" : "texto"}};
}

/* ---------------------------------------------------------------- v0.148.0: os 24 moldes na notícia (passo 3 Publicar) */
/* No quadro do Instagram e do Facebook da notícia aprovada, o "Estilo da arte": o padrão do Radar (a imagem do site, ou a capa com a foto
   e os cartões do kit, como sempre) ou um dos 24 moldes, parado, em 1080 × 1350. Só se escolhem o molde e as cores: os textos são os da
   notícia aprovada (o título e os cartões do kit), sem campo a mais (nenhum número novo a conferir). A imagem da notícia entra como foto
   de fundo nos moldes que têm esse lugar (a imagem da IA leva o aviso na lâmina); nunca no lugar da pessoa. A escolha vale para o
   conteúdo (os dois canais); v0.153.0: fica gravada na notícia (radar_conteudos.arte, arteGravar em index.html), não mais só na tela.
   "Publicar em todos" e "nos que faltam" seguem com a imagem do site. */
/* Os moldes que pedem um dado próprio que a notícia não tem (a data e os dias que faltam, o veredito, o antes e o agora, a data do
   convite, a resposta) ficam de fora da notícia: sem ele, a lâmina sairia com "Faltam 0 dias", o carimbo "Mito" ou caixas vazias.
   Continuam na Pauta e nos Stories, onde esses campos são preenchidos. */
const STORY_NOTICIA_FORA = ["prazo", "mito", "atualizacao", "convite", "pergunta", "numero", "numerogrande", "calendario", "rosca", "chat"];      // v0.148.2: e o Número em destaque (sem o número, só o “%”)
const storyMoldeNaNoticia = id => !!SM.M[id] && id !== "reelanim" && !STORY_NOTICIA_FORA.includes(id);
const estiloRedeDe = id => {
  const x = (typeof E === "object" && E.estiloRede || {})[id], m = x && storyMoldeNaNoticia(x.molde) ? SM.M[x.molde] : null;
  return m ? {molde:m.id, paleta:SM.PAL[x.paleta] ? x.paleta : m.padrao.paleta, caps:!!x.caps,             // v0.150.0: + o título em maiúsculas
    ...(SM.ANIM[x.anim] ? {anim:x.anim} : {})} : null;                                                 // v0.159.0: + a animação do texto (sem ela, a do molde)
};
/* O estilo no formato da lâmina (storyLamina). v0.154.0: com a notícia (c), os campos próprios do molde (o rótulo, as palavras em destaque, os
   itens, a fonte, as colunas…) vêm preenchidos com ela (arteCampos); sem a notícia (o reel da Pauta), vazios como antes. */
const estiloDaNoticia = (est, c = null) => {
  const m = SM.M[est.molde], campos = c ? arteCampos(c, m) : {};
  return {molde:est.molde, d:storyDados(m, {...campos, paleta:est.paleta, cta:"nenhum", caps:!!est.caps, ...(SM.ANIM[est.anim] ? {anim:est.anim} : {})}, true), fotos:{pessoa:null, fundo:null}};
};
/* ---------------------------------------------------------------- v0.154.0: o molde preenchido com a própria notícia */
/* Antes só o título (e o apoio, se escrito) iam ao molde: os itens do Checklist, as barras dos Dados, o rótulo, o destaque e a fonte ficavam
   vazios e trocar de molde parecia mudar só o fundo. Agora cada molde recebe a notícia nas partes dele — o rótulo (a categoria do site), as
   palavras em destaque (o ano e as siglas do título), os itens (os cartões do kit; sem kit, os tópicos do texto), a fonte (o crédito da
   notícia), as colunas do Comparativo e, nos Dados e indicadores, as linhas "rótulo: número" do texto — tudo ajustável nos Textos da arte
   (E.arteTextos[id].campos, gravado na notícia). Número que não está no texto aprovado não vai ao ar (arteProblemas: a autorização trava). */
const ARTE_CAMPOS_MOLDE = ["eyebrow", "destaque", "antes", "depois", "itens", "unidade", "numero", "nota", "pilula", "saudacao", "nome", "cargo"];
/* v0.161.0: os moldes que pedem um dado que a notícia não tem — sem ele, a arte saía com buracos ou com o texto de exemplo ("Como era",
   "Como fica", a grade vazia). Ficam na notícia, mas a tela pede os campos (abre os Textos da arte, marca em vermelho) e a autorização
   trava até preencher. "apoio" é a linha de apoio dos Textos da arte. */
const ARTE_OBRIGATORIOS = {comparativo:["antes", "depois", "itens"], istoouaquilo:["antes", "depois"], dados:["itens"], autoridade:["numero"],
  busca:["apoio"], especialista:["nome", "cargo"]};
const ARTE_DICA_OBRIG = {comparativo:{antes:"ex.: Até 2026", depois:"ex.: A partir de 2027", itens:"uma por linha: antes → depois (ex.: PIS e Cofins → CBS)"},
  istoouaquilo:{antes:"a opção da esquerda", depois:"a opção da direita"}, autoridade:{numero:"o ano ou o número do escritório (ex.: 1984)"},
  busca:{apoio:"a resposta, curta"}, especialista:{nome:"quem assina a análise", cargo:"ex.: Contadora · CRC-SC 000000/O-0"}};
/* os campos obrigatórios do molde que ainda estão vazios (os rótulos, para o aviso) */
function arteFaltam(c, m){
  const ks = m ? ARTE_OBRIGATORIOS[m.id] || [] : []; if(!ks.length) return [];
  const v = arteCampos(c, m), tx = typeof textosDaArte === "function" ? textosDaArte(c) : {apoio:""};
  return ks.filter(k => !String(k === "apoio" ? tx.apoio : v[k] || "").trim()).map(k => k === "apoio" ? "Linha de apoio" : STORY_CAMPOS[k].rot.replace(" (um por linha)", ""));
}
const camposDoMolde = m => m ? ARTE_CAMPOS_MOLDE.filter(k => m.campos.includes(k)) : [];
const arteNoticia = c => (typeof E === "object" && E.conteudoDados || {})[c?.id] || {};
/* os itens da notícia. v0.161.0: curtos e inteiros, sem "…" — antes cada tópico ia inteiro e cortado ("pessoas físicas com receita anual
   inferior a 50% do limite…"), em letra miúda, e o corte travava a publicação em 8 moldes. A ordem: os cartões do kit (o título); os
   tópicos do texto pelo destaque em negrito ("**Nanoempreendedores:** …" → "Nanoempreendedores"), ou o tópico curto; os subtítulos
   (sem a "Análise Artecon"); as frases curtas. Vale a 1ª lista com 2 ou mais itens que caibam; o que passa do total do molde sai do fim. */
const ITEM_MAX = 44;
function arteItemCurto(l){
  const m = l.match(/^\s*(?:[-*•]|\d+[.)])?\s*\*\*(.+?)\*\*/), t = (m ? m[1] : l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "")).replace(/\*\*/g, "").replace(/\s+/g, " ").trim().replace(/[.;:]+$/, "");
  if(t.length <= ITEM_MAX) return t;
  const c = t.match(/^(.{12,58}?)(?:[:;(—–]|,\s)/);                  // a 1ª parte da frase, se for curta
  return c ? c[1].trim().replace(/[.;:,]+$/, "") : "";
}
function arteItensDaNoticia(c, max){
  const x = arteNoticia(c).c || c, linhas = String(x.corpo || "").split("\n");
  const kit = (typeof cartoesDoKit === "function" ? cartoesDoKit(x) : []).map(k => arteItemCurto(k.titulo && k.titulo.length >= 4 ? k.titulo : k.texto || ""));
  const topicos = linhas.filter(l => /^\s*(?:[-*•]|\d+[.)])\s+/.test(l)).map(arteItemCurto);
  const subt = linhas.filter(l => /^#{2,4}\s+/.test(l) && !/an[áa]lise artecon/i.test(l)).map(l => arteItemCurto(l.replace(/^#{2,4}\s+/, "")));
  const tit = storySemMarcas(x.titulo || "").trim().toLowerCase();
  const frases = storyFrases(x.corpo).filter(f => f.toLowerCase() !== tit && f.length <= ITEM_MAX).map(f => f.replace(/[.;:]+$/, ""));
  const lista = [kit, topicos, subt, frases].map(l => l.filter(t => t.length >= 3)).find(l => l.length >= 2) || [];
  const out = lista.slice(0, max);
  while(out.length > 2 && out.join("\n").length > STORY_CAMPOS.itens.max) out.pop();
  return out;
}
/* os Dados e indicadores: só as linhas do texto no formato "rótulo: número" (os números já estão no texto aprovado) */
function arteDadosDaNoticia(c){
  const x = arteNoticia(c).c || c, itens = []; let pct = false;
  for(const l0 of storySemMarcas(x.corpo || "").split("\n")){
    const l = l0.replace(/\s+/g, " ").trim(), r = l.match(/^(.{2,28}?)\s*[:·–—]\s*(?:R\$\s*)?(\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?)\s*(%)?\s*\.?$/);
    if(r && /[\p{L}\d]/u.test(r[1])){ itens.push(`${r[1].trim()} · ${r[2]}`); if(r[3]) pct = true; }
  }
  return {itens:itens.slice(0, 6).join("\n"), unidade:pct ? "%" : ""};
}
/* o que o Radar põe sozinho em cada campo do molde */
function arteCamposAuto(c, m){
  const n = arteNoticia(c), x = n.c || c, o = {}, k = camposDoMolde(m);
  const cat = typeof CATEGORIA_SITE === "object" ? CATEGORIA_SITE[n.categoria] : "";
  if(k.includes("eyebrow")) o.eyebrow = storyCortar(cat || "Radar Notícias", 40);
  if(k.includes("destaque")){
    const tit = storySemMarcas(x.titulo || ""), achados = [...new Set([...tit.matchAll(/\b(?:19|20)\d{2}\b|\b[A-ZÁÉÍÓÚÂÊÔÃÕÇ]{2,6}\b/gu)].map(r => r[0]))];
    o.destaque = achados.slice(0, 3).join(" ");
  }
  if(k.includes("nota")){ const f = storyCortar(String(x.fonte_credito || "").replace(/\s+/g, " ").trim(), 82); o.nota = f ? "Fonte: " + f : ""; }
  if(k.includes("pilula")) o.pilula = storyCortar(cat || "", 70);                   // v0.161.0: a pílula com a categoria (antes, vazia)
  if(m.id === "dados") Object.assign(o, arteDadosDaNoticia(c));
  else if(m.id === "comparativo") o.itens = "";               // v0.161.0: as comparações (antes → depois) são escritas à mão
  else if(k.includes("itens")) o.itens = arteItensDaNoticia(c, STORY_ITENS_MAX[m.id] || 3).join("\n");
  return o;                                                    // v0.161.0: sem "Como era" / "Como fica" de exemplo
}
/* os campos do molde que vão ao ar: o ajustado nos Textos da arte ou, sem ajuste, o automático */
function arteCampos(c, m){
  const auto = arteCamposAuto(c, m), aj = (typeof E === "object" && E.arteTextos || {})[c?.id]?.campos || {};
  return Object.fromEntries(camposDoMolde(m).map(k => [k, String(aj[k] ?? auto[k] ?? "")]));
}
/* v0.154.0: os números da arte precisam estar no texto aprovado (o título, o texto, os cartões do kit e a fonte). "31/01", "2027", "10%",
   "1.500,00": comparados sem o "%". Devolve os que não estão. */
const ARTE_NUMERO = /\d+(?:[.,/]\d+)*/g;
function arteNumerosFora(c, est){
  const x = arteNoticia(c).c || c;
  const aprovado = new Set([x.titulo, x.corpo, x.fonte_credito, ...(typeof cartoesDoKit === "function" ? cartoesDoKit(x) : []).flatMap(k => [k.titulo, k.texto])]
    .flatMap(t => String(t || "").match(ARTE_NUMERO) || []));
  const tx = typeof textosDaArte === "function" ? textosDaArte(x) : {titulo:x.titulo, apoio:"", cartoes:[]}, m = est ? SM.M[est.molde] : null;
  // v0.161.0: o número do escritório (a Autoridade: desde 1984) e o registro de quem assina (o CRC) não são da notícia
  const fora = {autoridade:["numero", "eyebrow"], especialista:["nome", "cargo"]}[m?.id] || [];
  const naArte = [tx.titulo, tx.apoio, ...tx.cartoes.flatMap(k => [k.titulo, k.texto]), ...(m ? Object.entries(arteCampos(x, m)).filter(([k]) => !fora.includes(k)).map(([, v]) => v) : [])];
  return [...new Set(naArte.flatMap(t => String(t || "").match(ARTE_NUMERO) || []))].filter(n => !aprovado.has(n));
}
/* o que trava a autorização da arte no molde (além do texto que não coube): número fora do texto e os Dados sem números */
function arteProblemas(c, est){
  const out = [], fora = arteNumerosFora(c, est);
  if(fora.length) out.push(`Número que não está no texto aprovado: ${fora.join(", ")}. Corrija nos Textos da arte (ou ponha o número no texto e aprove de novo).`);
  const m = est ? SM.M[est.molde] : null, faltam = arteFaltam(c, m);
  if(faltam.length) out.push(m.id === "dados"
    ? "No molde Dados e indicadores, escreva os números em “Itens”, um por linha (rótulo · número, ex.: 2027 · 10): cada número precisa estar no texto aprovado. Ou escolha outro molde."
    : `No molde ${m.nome}, preencha nos Textos da arte: ${faltam.join(", ")}. Ou escolha outro molde.`);   // v0.161.0
  return out;
}
function blocoEstiloNoticia(c, carrossel){
  storyEstilo();
  const est = estiloRedeDe(c.id), m = est ? SM.M[est.molde] : null;
  const comFundo = Object.values(SM.M).filter(x => storyMoldeNaNoticia(x.id) && storyUsaFundo(x)).map(x => x.nome);
  const nNoticia = Object.keys(SM.M).filter(storyMoldeNaNoticia).length;
  return `<fieldset class="checks rede-estilo" id="rede-estilo" data-id="${c.id}"><legend>Estilo da arte</legend>
    <div><label for="rede-estilo-tipo">Estilo</label><select id="rede-estilo-tipo" data-id="${c.id}">
      <option value=""${est ? "" : " selected"}>Padrão do Radar (${carrossel ? "a capa com a foto e os cartões, como hoje" : "a imagem do site, como hoje"})</option>
      <option value="molde"${est ? " selected" : ""}>Um dos moldes dos Stories</option></select></div>
    ${est ? `<details id="rede-estilo-moldes"><summary><b>Molde: <span id="rede-estilo-nome">${h(m.nome)}</span></b> (trocar: ${nNoticia} moldes)</summary>
      <div class="story-galeria" id="rede-estilo-galeria">${STORY_GRUPOS.flatMap(([, ids]) => ids.filter(storyMoldeNaNoticia).map(id => `<button type="button" data-acao="rede-estilo-molde" data-id="${c.id}" data-molde="${id}"
        aria-pressed="${id === est.molde}"><canvas width="180" height="320" data-rede-mini="${id}" aria-hidden="true"></canvas>${h(SM.M[id].nome)}</button>`)).join("")}</div></details>
    <div><label for="rede-estilo-paleta">Cores</label><select id="rede-estilo-paleta" data-id="${c.id}">${Object.entries(SM.PAL).map(([k, p]) =>
      `<option value="${k}"${k === est.paleta ? " selected" : ""}>${h(p.nome)}</option>`).join("")}</select></div>
    <span class="sub" id="rede-estilo-sub">Vão ao ar só os textos da notícia aprovada: o título${carrossel ? " na capa e os cartões do kit, um por lâmina" : ""}. A imagem da notícia entra como foto de fundo
      nos moldes que têm esse lugar (${h(comFundo.join(", "))}); nos outros, a arte é só do molde.
      ${h(STORY_NOTICIA_FORA.map(id => SM.M[id]?.nome).filter(Boolean).join(", "))} pedem um dado próprio (a data, o veredito, o antes e o agora, a resposta, o número) e ficam na Pauta e nos Stories. Vale para o Instagram e o Facebook; “Publicar em todos” e “nos que faltam” saem com a imagem do site.</span>` : ""}
  </fieldset>`;
}
/* Depois de desenhar a tela: as miniaturas dos moldes (o exemplo de cada um, nas cores escolhidas) */
function montarEstiloRede(){
  const box = $("#rede-estilo"), est = box && estiloRedeDe(Number(box.dataset.id)); if(!est) return;
  storyLogos().then(() => { for(const c of box.querySelectorAll("[data-rede-mini]")){ const m = SM.M[c.dataset.redeMini];
    desenharStory(c, {molde:m.id, d:{...m.padrao, paleta:est.paleta, tel:STORY_FONE.tel, end1:STORY_FONE.end1, end2:STORY_FONE.end2, legal:true}, fotos:{}}, +m.padrao.dur + 2); } }).catch(() => {});
}
const ESTILO_REDE_INICIAL = c => c?.radar_assuntos?.relevancia === "alta" ? "alerta" : "noticias";
STORY.acoes["rede-estilo-molde"] = async el => {
  const id = Number(el.dataset.id), atual = estiloRedeDe(id), m = SM.M[el.dataset.molde]; if(!m) return;
  (E.estiloRede ||= {})[id] = {molde:m.id, paleta:atual?.paleta || m.padrao.paleta};
  await desenhar();
};
document.addEventListener("change", ev => {
  const t = ev.target; if(!t?.matches?.("#rede-estilo-tipo, #rede-estilo-paleta")) return;
  const id = Number(t.dataset.id);
  executar(async () => {
    if(t.id === "rede-estilo-tipo"){
      if(t.value === "molde"){ const m = SM.M[ESTILO_REDE_INICIAL(E.conteudoRede?.[id])]; (E.estiloRede ||= {})[id] = {molde:m.id, paleta:m.padrao.paleta}; }
      else if(E.estiloRede) delete E.estiloRede[id];
    } else { const est = estiloRedeDe(id); if(est) E.estiloRede[id] = {...est, paleta:t.value}; }
    await desenhar();
  }, false);
});

/* ---------------------------------------------------------------- v0.149.0 (Modelo B): o bloco 3, Arte, na tela do assunto */
/* O formato (foto única, carrossel ou reel), a galeria dos moldes — o Padrão do Radar e os moldes da notícia, cada um com a amostra nas
   cores escolhidas —, as cores e a prévia das lâminas como vão ao ar (laminasDaNoticia + desenharPeca, as mesmas do Publicar). Muda na
   hora, a cada escolha, sem recarregar a tela. A escolha (E.estiloRede e E.formatoRede) é gravada na notícia (v0.153.0: radar_conteudos.arte),
   como no “Pré-visualizar nos moldes”: os quadros do Instagram e do Facebook já abrem com ela. O site usa sempre a imagem da publicação. */
const ARTE_B = {vez:{}};
function blocoArteB(c, imagem, ed){
  storyEstilo();
  const id = c.id, est = estiloRedeDe(id), cartoes = cartoesDaArte(c), podeCarrossel = cartoes.length >= 2, formato = arteFormatoDe(c);
  const radio = (v, rotulo, desligado = false) => `<label><input type="radio" name="arte-formato-${id}" class="arte-formato" data-id="${id}" value="${v}"${formato === v ? " checked" : ""}${desligado ? " disabled" : ""}> ${rotulo}</label>`;
  const moldes = STORY_GRUPOS.flatMap(([, ids]) => ids.filter(storyMoldeNaNoticia)), temImg = /^data:image\/(jpeg|png|webp);base64,/.test(imagem || "");
  // v0.155.0 (como no modelo aprovado): as opções à esquerda e a prévia ao lado, que muda a cada escolha (Site, Instagram, Facebook)
  return `<div class="arte-b" id="arte-b-${id}" data-id="${id}"><div class="arte-duas"><div class="arte-opcoes">
    <fieldset class="checks arte-formato-b"><legend>Formato</legend>${radio("foto", "Foto única")}${radio("carrossel", podeCarrossel ? `Carrossel (a capa + ${cartoes.length} cartões)` : "Carrossel", !podeCarrossel)}${radio("reel", "Reel")}
      ${podeCarrossel ? "" : `<span class="sub arte-sem-cartoes">Para o carrossel, o texto precisa de 2 ou mais subtítulos (## …), um por cartão, ou gere o kit das redes (bloco 4).</span>`}</fieldset>
    ${formato === "reel" ? blocoReelArte(c, imagem, ed) : `
    <div class="rotulo-arte">Molde <span class="sub">(o Padrão do Radar e ${moldes.length} moldes; vale para o Instagram e o Facebook — o site usa a imagem da publicação)</span></div>
    <div class="story-galeria arte-galeria" id="arte-galeria-${id}">
      <button type="button" data-acao="arte-molde" data-id="${id}" data-molde="" aria-pressed="${!est}">${temImg ? `<img class="arte-mini-padrao" src="${h(imagem)}" alt="">` : `<span class="arte-mini-padrao"></span>`}Padrão do Radar</button>
      ${moldes.map(m => `<button type="button" data-acao="arte-molde" data-id="${id}" data-molde="${m}" aria-pressed="${est?.molde === m}"><canvas width="180" height="320" data-arte-mini="${m}" aria-hidden="true"></canvas>${h(SM.M[m].nome)}</button>`).join("")}
    </div>
    ${est ? `<div class="arte-cores"><label for="arte-paleta-${id}">Cores</label><select id="arte-paleta-${id}" class="arte-paleta" data-id="${id}">${Object.entries(SM.PAL).map(([k, p]) =>
      `<option value="${k}"${k === est.paleta ? " selected" : ""}>${h(p.nome)}</option>`).join("")}</select></div>
    <div class="arte-cores"><label for="arte-anim-${id}">Animação do texto</label><select id="arte-anim-${id}" class="arte-anim" data-id="${id}">${Object.entries(SM.ANIM).map(([k, n]) =>
      `<option value="${k}"${k === (est.anim || SM.M[est.molde].padrao.anim) ? " selected" : ""}>${h(n)}</option>`).join("")}</select>
      <button class="btn peq sec" type="button" data-acao="arte-anim-ver" data-id="${id}">▶ Ver a animação</button></div>${storyNotaMovimento()}
    <p class="sub arte-anim-nota">A animação aparece na prévia, nas miniaturas e no vídeo 4:5; o post publicado pelo Radar leva o quadro final.</p>` : ""}
    ${blocoTextosArte(c, est, formato === "carrossel", ed)}`}
    </div>${arteLadoB(c, imagem, formato, est)}</div></div>`;
}
/* v0.155.0: o formato da arte (foto única, carrossel ou reel), o mesmo do bloco e da prévia */
const arteFormatoDe = c => { const fmt = (E.formatoRede || {})[c.id]; return fmt === "reel" ? "reel" : fmt === "carrossel" && cartoesDaArte(c).length >= 2 ? "carrossel" : "foto"; };
/* v0.155.0: a prévia ao lado das opções da Arte, como no modelo aprovado: as abas Site, Instagram e Facebook (a mesma escolha da prévia
   lateral, E.previaB), o post montado com a arte do molde (as lâminas, ou o reel animado com o som escolhido), o nome do que vai e os avisos.
   Trocar de aba não redesenha a arte: só mostra a moldura do canal (CSS por data-canal). */
const ARTE_CANAIS = {site:"Site", instagram:"Instagram", facebook:"Facebook"};
const arteCanal = () => ARTE_CANAIS[E.previaB] ? E.previaB : "instagram";
function arteNomeB(c){
  const canal = arteCanal(), formato = arteFormatoDe(c), est = estiloRedeDe(c.id);
  if(canal === "site") return "Site · a imagem da publicação, sem molde";
  if(formato === "reel"){ const cfg = reelArteCfg(c); return `${ARTE_CANAIS[canal]} · Molde ${SM.M[cfg.molde].nome} · Reel de ${cfg.dur} s`; }
  return `${ARTE_CANAIS[canal]} · ${est ? "Molde " + SM.M[est.molde].nome : "Padrão do Radar"} · ${formato === "carrossel" ? `carrossel de ${cartoesDaArte(c).length + 1}` : "foto única"}`
    + (est ? ` · ${SM.ANIM[est.anim || SM.M[est.molde].padrao.anim]}` : "");                                // v0.159.0: e a animação do texto
}
const arteSomB = c => { const cfg = reelArteCfg(c); return `${STORY_MUSICAS[cfg.musica] === "Sem música" ? "Sem música" : "Música: " + STORY_MUSICAS[cfg.musica].toLowerCase()} · ${STORY_VOZES[cfg.voz]} · ${SM.ANIM[cfg.anim] || ""}`; };
function arteLadoB(c, imagem, formato, est){
  const id = c.id, canal = arteCanal(), cat = ((E.conteudoDados || {})[id] || {}).categoria, temImg = /^data:image\/(jpeg|png|webp);base64,/.test(imagem || "");
  const perfil = (typeof textoIdentificacao === "function" && textoIdentificacao("empresa")) || "Artecon";
  const leg = k => { let t = ""; try{ t = (typeof legendaIA === "function" ? legendaIA(c, k, "artecon.cnt.br/news", 2000) : null) ?? (typeof legendaRede === "function" ? legendaRede(c, k, "artecon.cnt.br/news", cat, 2000) : ""); }catch(e){ t = ""; }
    t = String(t || "").replace(/\n\s*\n+/g, "\n").trim(); return h(t.length > 130 ? t.slice(0, 130).trimEnd() + "…" : t).replace(/\n/g, "<br>"); };     // o começo da legenda, como no feed
  const arte = formato === "reel"
    ? `<div class="story-tela"><canvas width="540" height="960" id="arte-reel-canvas-${id}" class="arte-reel-canvas" data-id="${id}" role="img" aria-label="Prévia do reel no molde ${h(SM.M[reelArteCfg(c).molde].nome)}"></canvas></div>
      <div class="acoes arte-reel-botoes"><button class="btn peq sec" type="button" data-acao="arte-reel-repetir" data-id="${id}">↻ Repetir</button>
        <button class="btn peq sec" type="button" data-acao="arte-reel-tocar" data-id="${id}">▶ Com som</button></div>
      <p class="sub arte-som" id="arte-som-${id}">${h(arteSomB(c))}</p>`
    : `<div class="peca-artes arte-laminas" id="arte-laminas-${id}">${temImg || est ? `<p class="sub">Montando a arte…</p>` : `<p class="sub arte-sem-imagem">Escolha a imagem da publicação (logo abaixo) para ver como fica.</p>`}</div>
      ${est && !temImg ? `<p class="sub arte-sem-imagem">Ainda sem a imagem da publicação: a prévia mostra o molde com o fundo dele. A imagem é obrigatória para publicar (vai ao site e, nos moldes com foto, ao fundo).</p>` : ""}`;
  return `<div class="arte-previa" id="arte-previa-${id}" data-id="${id}" data-canal="${canal}">
    <div class="rotulo-arte">Prévia <span class="sub">(muda a cada escolha)</span></div>
    <div class="abas-b" role="group" aria-label="Prévia da arte em">${Object.entries(ARTE_CANAIS).map(([k, n]) =>
      `<button type="button" class="aba-b" data-acao="arte-vista" data-id="${id}" data-canal="${k}" aria-pressed="${k === canal}">${n}</button>`).join("")}</div>
    <div class="pv-site">${typeof previaBCorpo === "function" ? previaBCorpo(c, imagem, cat, "site") : ""}<p class="sub">No site vai a imagem da publicação, sem molde. O molde é para o Instagram e o Facebook.</p></div>
    <div class="pv-rede pb-rede"><div class="rede-top"><b>${h(perfil)}</b><span class="sub pv-fb"> · Agora · 🌐</span></div>
      <div class="pb-legenda pv-fb">${leg("facebook")}</div>
      ${arte}
      <div class="pb-legenda pv-ig"><b>${h(perfil)}</b> ${leg("instagram")}</div></div>
    <p class="sub arte-previa-nome" id="arte-previa-nome-${id}">${h(arteNomeB(c))}</p>
    ${formato === "reel" ? "" : `<div id="arte-avisos-${id}"></div>`}
    ${formato === "foto" && est && temImg ? arteVideoFeedHtml(c) : ""}
  </div>`;
}
/* v0.150.0: os Textos da arte — o título, o apoio (no molde) e os cartões (no carrossel), puxados do texto aprovado e do kit, e ajustáveis
   aqui para a arte (E.arteTextos: gravados na notícia com o molde, v0.153.0; o site usa sempre o texto aprovado). "Título em letras maiúsculas", no molde. */
function blocoTextosArte(c, est, carrossel, ed, reel = false){
  const id = c.id, tx = textosDaArte(c), des = ed ? "" : " disabled";
  const campo = (rot, idc, campo, valor, linhas, i = "") => `<label for="${idc}">${rot}</label><textarea id="${idc}" class="arte-texto" data-id="${id}" data-campo="${campo}"${i !== "" ? ` data-i="${i}"` : ""} rows="${linhas}" maxlength="${campo === "titulo" ? 200 : 400}"${des}>${h(valor)}</textarea>`;
  // v0.153.1: o texto (ou o kit) mudou depois do ajuste — o aviso, com o bloco aberto, até puxar de novo ou manter
  const velho = tx.desatualizado ? `<div class="aviso alerta arte-desatualizada" id="arte-desatualizada-${id}"><b>O texto da notícia mudou depois que os textos da arte foram ajustados.</b> Confira se o título${est || reel ? ", o apoio" : ""}${carrossel ? " e os cartões" : ""} da arte continuam certos (uma data ou um valor pode ter mudado no texto).${ed ? ` Puxe de novo do texto aprovado ou mantenha os seus.
    <div class="acoes"><button class="btn peq" type="button" data-acao="arte-puxar" data-id="${id}">↻ Puxar de novo do texto aprovado</button><button class="btn peq sec" type="button" data-acao="arte-manter" data-id="${id}">Conferi: manter os meus textos</button></div>` : ""}</div>` : "";
  return `<details class="arte-textos-b" id="arte-textos-${id}"${(E.arteTextosAberto || {})[id] || tx.desatualizado ? " open" : ""}><summary><b>Textos da arte</b>${tx.desatualizado ? ` <span class="sub">⚠ a conferir</span>` : ""} <span class="sub">(${tx.editado ? "ajustados aqui para a arte" : `puxados do texto${c.status === "aprovado" ? " aprovado" : ""}${carrossel ? " e do kit" : ""}`})</span></summary>${velho}
    ${campo("Título na arte", `arte-titulo-${id}`, "titulo", tx.titulo, 2)}
    ${est || reel ? (est?.molde === "busca" && !reel ? campo(`Linha de apoio <b class="obrig">obrigatório</b> <span class="sub">(a resposta, curta: aparece no resultado da busca)</span>`, `arte-apoio-${id}`, "apoio", tx.apoio, 2).replace('class="arte-texto"', `class="arte-texto${tx.apoio ? "" : " falta"}"`)
      : campo(`Texto de apoio (opcional; aparece abaixo do título${reel ? " e a narração lê" : ""})`, `arte-apoio-${id}`, "apoio", tx.apoio, 2)) : ""}
    ${carrossel ? tx.cartoes.map((x, i) => `<fieldset class="arte-cartao"><legend>Lâmina ${i + 2}</legend>${campo("Título", `arte-ct-${id}-${i}`, "ctitulo", x.titulo, 1, i)}${campo("Texto", `arte-cx-${id}-${i}`, "ctexto", x.texto, 2, i)}</fieldset>`).join("") : ""}
    ${blocoCamposMolde(c, reel ? SM.M[reelArteCfg(c).molde] : est ? SM.M[est.molde] : null, ed)}
    ${est && !reel ? `<label class="check arte-caps-b"><input type="checkbox" class="arte-caps" data-id="${id}"${est.caps ? " checked" : ""}${des}> Título em letras maiúsculas</label>` : ""}
    ${ed ? `<div class="acoes"><button class="btn peq sec" type="button" data-acao="arte-puxar" data-id="${id}"${tx.editado ? "" : " disabled"}>↻ Puxar de novo do texto aprovado</button></div>` : ""}
    <p class="sub" style="margin:4px 0 0">Vale só na arte${reel ? " e no reel" : ""} do Instagram e do Facebook, e ficam gravados na notícia (como o molde). O site usa sempre o texto aprovado; mudou o texto? Salve: a arte acompanha, se você não a ajustou aqui (se ajustou, o Radar avisa para conferir).</p></details>`;
}
/* v0.154.0: os campos próprios do molde escolhido (o rótulo, o destaque, os itens, a fonte…), já preenchidos com a notícia e ajustáveis */
const ARTE_DICA = {itens:"um por linha", destaque:"palavras do título que mudam de cor", nota:"aparece pequena, no pé do molde"};
function blocoCamposMolde(c, m, ed){
  const ks = camposDoMolde(m); if(!ks.length) return "";
  const v = arteCampos(c, m), aj = (E.arteTextos || {})[c.id]?.campos || {}, des = ed ? "" : " disabled";
  const ob = ARTE_OBRIGATORIOS[m.id] || [];
  const dica = k => m.id === "dados" && k === "itens" ? "um por linha: rótulo · número (ex.: 2027 · 10); cada número precisa estar no texto aprovado"
    : ARTE_DICA_OBRIG[m.id]?.[k] || ARTE_DICA[k] || "";
  const falta = k => ob.includes(k) && !String(v[k] || "").trim() ? " falta" : "", obr = k => ob.includes(k) ? ` <b class="obrig">obrigatório</b>` : "";
  return `<fieldset class="arte-campos-molde" id="arte-campos-${c.id}"><legend>No molde ${h(m.nome)} <span class="sub">(preenchido com a notícia${Object.keys(aj).some(k => ks.includes(k)) ? "; ajustado aqui" : ""})</span></legend>
    ${ks.map(k => { const cp = STORY_CAMPOS[k], idc = `arte-m-${k}-${c.id}`, rot = `${h(cp.rot.replace(" (um por linha)", ""))}${obr(k)}${dica(k) ? ` <span class="sub">(${h(dica(k))})</span>` : ""}`;
      return cp.tipo === "area" ? `<label for="${idc}">${rot}</label><textarea id="${idc}" class="arte-texto${falta(k)}" data-id="${c.id}" data-campo="m:${k}" rows="${cp.linhas || 3}" maxlength="${cp.max}"${des}>${h(v[k])}</textarea>`
        : `<label for="${idc}">${rot}</label><input id="${idc}" class="arte-texto${falta(k)}" data-id="${c.id}" data-campo="m:${k}" maxlength="${cp.max}" value="${h(v[k])}"${des}>`; }).join("")}
  </fieldset>`;
}
/* v0.150.0: o Reel no bloco Arte — um dos moldes da notícia, animado, com os textos da arte (o título e o apoio), a imagem da notícia de
   fundo (nos moldes com esse lugar), as cores, a animação do texto, a duração, a música, a narração (lê o título e o apoio), o zoom lento e o
   efeito de fundo. A escolha (E.reelArte) fica gravada na notícia, como o molde (v0.153.0); a prévia anima ao vivo e o vídeo (1080 × 1920) baixa com som, depois
   de aprovar o texto e sem nada em vermelho nas conferências. O reel com o roteiro de cenas continua na Pauta ("Criar peça de reel na Pauta"). */
const REEL_ARTE = {raf:0, id:0, t0:0, st:null, vez:0};
function reelArteCfg(c){
  const x = (E.reelArte || {})[c.id] || {}, base = estiloRedeDe(c.id);
  const m = SM.M[storyMoldeNaNoticia(x.molde) ? x.molde : base?.molde || ESTILO_REDE_INICIAL(c)];
  const dur = Math.min(15, Math.max(4, Math.round(Number(x.dur) || m.padrao.dur)));
  return {molde:m.id, paleta:SM.PAL[x.paleta] ? x.paleta : base?.paleta || m.padrao.paleta, anim:SM.ANIM[x.anim] ? x.anim : base?.anim || m.padrao.anim, dur,
    musica:STORY_MUSICAS[x.musica] ? x.musica : "calma", voz:STORY_VOZES[x.voz] ? x.voz : "nenhuma",
    zoom:m.campos.includes("zoom") ? (x.zoom ?? !!m.padrao.zoom) : false, efeito:m.campos.includes("efeito") ? (x.efeito ?? !!m.padrao.efeito) : false,
    caps:x.caps ?? !!base?.caps};
}
/* O Story do reel: o rótulo, a nota (a fonte) e o botão do "Criar Story desta notícia", no molde escolhido, com os textos da arte */
function reelArteStory(c){
  const cfg = reelArteCfg(c), m = SM.M[cfg.molde], tx = textosDaArte(c), base = storyDaNoticiaDados(c).story;
  const st = storyTrocarMolde(base, m.id);
  // v0.154.0: + os campos do molde (arteCampos)
  const d = storyDados(m, {...st.d, ...arteCampos(c, m), titulo:tx.titulo, apoio:tx.apoio, paleta:cfg.paleta, anim:cfg.anim, dur:cfg.dur, caps:cfg.caps, musica:cfg.musica, voz:cfg.voz,
    ...(m.campos.includes("zoom") ? {zoom:cfg.zoom} : {}), ...(m.campos.includes("efeito") ? {efeito:cfg.efeito} : {}), ...(storyUsaPessoa(m) ? {pessoa:"nenhuma"} : {})}, false);
  return {molde:m.id, d, fotos:{pessoa:null, fundo:null}};
}
/* a imagem da notícia de fundo (nos moldes com esse lugar); nunca no lugar da pessoa */
async function reelArteImagens(capa){            // devolve a imagem (quem chama confere se ainda vale antes de guardar)
  await storyMontarImagens({fotos:{pessoa:null, fundo:null}});
  const img = /^data:image\/(jpeg|png|webp);base64,/.test(capa || "") ? await storyCarregar(capa) : null;
  return img && img.naturalWidth ? img : null;
}
const reelArteFundo = (img = REEL_ARTE.img) => { for(const k of ["escritorio", "natal", "fotoDupla", "fotoGrupo"]) SM.IMG[k] = img || undefined; };
function blocoReelArte(c, imagem, ed){
  const id = c.id, cfg = reelArteCfg(c), m = SM.M[cfg.molde], moldes = STORY_GRUPOS.flatMap(([, ids]) => ids.filter(storyMoldeNaNoticia));
  const aprovado = c.status === "aprovado";
  const sel = (campo, rot, ops, v) => `<div><label for="arte-reel-${campo}-${id}">${rot}</label><select id="arte-reel-${campo}-${id}" class="arte-reel-campo" data-id="${id}" data-campo="${campo}">${ops.map(([k, n]) =>
    `<option value="${k}"${String(k) === String(v) ? " selected" : ""}>${h(n)}</option>`).join("")}</select></div>`;
  const chk = (campo, rot, v) => `<label class="check"><input type="checkbox" class="arte-reel-campo" id="arte-reel-${campo}-${id}" data-id="${id}" data-campo="${campo}"${v ? " checked" : ""}> ${rot}</label>`;
  const durs = Array.from({length:12}, (_, k) => [k + 4, `${k + 4} segundos`]);
  return `<div class="arte-reel-b" id="arte-reel-${id}" data-id="${id}">
    <div class="rotulo-arte">Molde do reel <span class="sub">(${moldes.length} moldes, cada um com a amostra desta notícia; a imagem da publicação entra de fundo nos moldes que têm esse lugar)</span></div>
    <div class="story-galeria arte-galeria" id="arte-reel-galeria-${id}">${moldes.map(k => `<button type="button" data-acao="arte-reel-molde" data-id="${id}" data-molde="${k}" aria-pressed="${k === cfg.molde}">
      <canvas width="180" height="320" data-arte-reel-mini="${k}" aria-hidden="true"></canvas>${h(SM.M[k].nome)}</button>`).join("")}</div>
    <div class="arte-reel-grade">
      <div>
        <div class="grade">${sel("paleta", "Cores", Object.entries(SM.PAL).map(([k, p]) => [k, p.nome]), cfg.paleta)}
          ${sel("anim", "Animação do texto", Object.entries(SM.ANIM), cfg.anim)}
          ${sel("dur", "Duração", durs, cfg.dur)}</div>${storyNotaMovimento()}
        <div class="grade">${sel("musica", "Música", Object.entries(STORY_MUSICAS), cfg.musica)}
          ${sel("voz", "Narração (lê o título e o apoio)", Object.entries(STORY_VOZES), cfg.voz)}</div>
        <div class="checks arte-reel-checks">${chk("caps", "Título em letras maiúsculas", cfg.caps)}
          ${m.campos.includes("zoom") ? chk("zoom", "Zoom lento na foto", cfg.zoom) : ""}
          ${m.campos.includes("efeito") ? chk("efeito", "Efeito de fundo (neve ou brilhos)", cfg.efeito) : ""}</div>
        ${blocoTextosArte(c, null, false, ed, true)}
        <h4 style="margin:12px 0 2px">Conferências</h4><ul class="story-confs" id="arte-reel-confs-${id}" aria-live="polite"></ul>
        <div class="acoes">${aprovado && ed ? `<button class="btn verde" type="button" data-acao="arte-reel-video" data-id="${id}">Baixar o vídeo do reel (1080 × 1920)</button>` : ""}
          <span class="sub" id="arte-reel-andamento-${id}" role="status" aria-live="polite"></span></div>
        ${!aprovado ? `<p class="sub arte-reel-aprovar">O vídeo baixa depois de aprovar o texto (bloco 2).</p>` : ed ? "" : `<p class="sub">Só quem edita baixa o vídeo do reel.</p>`}
        <p class="sub">Poste pelo celular, como Reel do Instagram e do Facebook. A narração usa a voz do Azure (Microsoft): só o título e o apoio saem do Radar para virar áudio; a música é feita no próprio navegador.</p>
        <div class="aviso info arte-reel">Reel com roteiro de cenas (a fala de cada cena, a foto da pessoa tirada do vídeo dela): monte na Pauta, a partir do roteiro do kit das redes (bloco 4).
          ${!aprovado ? "Depois de aprovar o texto, o botão “Criar peça de reel na Pauta” fica em “Levar adiante” (bloco 2)."
            : ed && ehAdmin() ? `<div class="acoes"><button class="btn peq sec" type="button" data-acao="ir" data-alvo="#levar-${id}">Criar peça de reel na Pauta</button></div>` : "Só o administrador cria a peça de reel na Pauta."}</div>
      </div></div></div>`;     // v0.155.0: a prévia animada (e o Repetir e o Com som) foi para a prévia ao lado (arteLadoB)
}
/* as conferências do reel (as mesmas do Story: o texto que coube, a zona segura, a identificação legal, os números da notícia, o som).
   O título e o apoio da arte vão até 200 e 400 caracteres; no reel, os campos do molde (140 e 220): passou, trava (antes saía aparado, calado). */
function reelArteConferir(id){
  const d = (E.conteudoDados || {})[id], ul = $(`#arte-reel-confs-${id}`); if(!d || !REEL_ARTE.st) return [];
  reelArteFundo();
  const confs = conferirStory(REEL_ARTE.st, {conferidas:storyDaNoticiaDados(d.c).conferidas}), ic = {ok:"✓", warn:"!", err:"×"};
  const tx = textosDaArte(d.c), longo = [["titulo", "O título", "o título"], ["apoio", "O texto de apoio", "o texto de apoio"]]
    .filter(([k]) => String(tx[k] || "").length > STORY_CAMPOS[k].max);
  const msgs = longo.map(([k, nome, o]) => ["err", "Texto que coube", `${nome} passa de ${STORY_CAMPOS[k].max} caracteres no reel (sairia cortado no vídeo e na narração): encurte ${o} nos Textos da arte.`]);
  const i = confs.findIndex(c => c[1] === "Texto que coube");
  if(msgs.length) confs.splice(i < 0 ? 0 : confs[i][0] === "ok" ? i : i + 1, confs[i]?.[0] === "ok" ? 1 : 0, ...msgs);
  if(ul) ul.innerHTML = confs.map(([s, t, x]) => `<li class="${s}"><i aria-hidden="true">${ic[s]}</i><div><b>${h(t)}</b> <span>${h(x)}</span></div></li>`).join("");
  return confs;
}
/* monta o reel aberto: as amostras dos moldes (com o título da notícia), a prévia animada e as conferências */
async function montarReelArte(box){
  const id = Number(box.dataset.id), d = (E.conteudoDados || {})[id]; if(!d) return;
  const vez = ++REEL_ARTE.vez;            // outro assunto (ou o bloco redesenhado) no meio do carregamento: o mais novo vale
  const img = await reelArteImagens(typeof fotoDoMolde === "function" ? fotoDoMolde(d.c, d.capa) : d.capa); await storyLogos();      // v0.150.1: a foto sem o título
  if(REEL_ARTE.vez !== vez || !box.isConnected) return;
  REEL_ARTE.img = img; REEL_ARTE.id = id; REEL_ARTE.st = reelArteStory(d.c); REEL_ARTE.t0 = performance.now();
  reelArteFundo();
  const fotosReel = storyFotosAgora();
  for(const cv of box.querySelectorAll("[data-arte-reel-mini]")){
    const st = {...REEL_ARTE.st, molde:cv.dataset.arteReelMini}, m = SM.M[st.molde];
    const sm = {...st, d:storyDados(m, {...REEL_ARTE.st.d, ...arteCampos(d.c, m), ...(storyUsaPessoa(m) ? {pessoa:"nenhuma"} : {})}, false)};
    arteMiniRegistrar(cv, t => storyComFotos(fotosReel, () => desenharStory(cv, sm, t)), +sm.d.dur);       // v0.156.0: a amostra se mexe
  }
  reelArteConferir(id);
  reelArteAnimar();
}
/* a prévia animada: para com o bloco fechado (volta ao abrir, no "toggle") e, com "reduzir movimento", fica no quadro final */
function reelArteAnimar(){
  cancelAnimationFrame(REEL_ARTE.raf);
  const quadro = () => {
    const cv = $(`#arte-reel-canvas-${REEL_ARTE.id}`), det = cv?.closest("details");
    if(!cv || !REEL_ARTE.st || (det && !det.open)){ REEL_ARTE.raf = 0; return; }
    if(!cv.offsetParent){ REEL_ARTE.raf = requestAnimationFrame(quadro); return; }        // v0.155.0: na aba Site o reel não aparece
    const dur = +REEL_ARTE.st.d.dur + 1.5, t = ((performance.now() - REEL_ARTE.t0) / 1000);
    reelArteFundo(); desenharStory(cv, REEL_ARTE.st, storyParado() ? +REEL_ARTE.st.d.dur : t < 0 ? 0 : t % dur);
    REEL_ARTE.raf = requestAnimationFrame(quadro);
  };
  REEL_ARTE.raf = requestAnimationFrame(quadro);
}
document.addEventListener("toggle", ev => { if(ev.target?.open && !REEL_ARTE.raf && REEL_ARTE.st && ev.target.querySelector?.(`#arte-reel-canvas-${REEL_ARTE.id}`)) reelArteAnimar(); }, true);
/* uma escolha do reel: refaz o Story, a amostra do molde e as conferências (sem redesenhar o bloco, menos ao trocar o molde) */
function reelArteMudou(id, recomecar = true){
  const d = (E.conteudoDados || {})[id]; if(!d || REEL_ARTE.id !== id) return;
  REEL_ARTE.st = reelArteStory(d.c); if(recomecar) REEL_ARTE.t0 = performance.now();
  const som = $(`#arte-som-${id}`), nome = $(`#arte-previa-nome-${id}`);           // v0.155.0: a prévia ao lado acompanha
  if(som) som.textContent = arteSomB(d.c); if(nome) nome.textContent = arteNomeB(d.c);
  const mini = $(`#arte-reel-${id} [data-arte-reel-mini="${REEL_ARTE.st.molde}"]`);
  if(mini){ reelArteFundo(); desenharStory(mini, REEL_ARTE.st, +REEL_ARTE.st.d.dur + 2); }
  reelArteConferir(id);
}
Object.assign(STORY.acoes, {
  "arte-reel-molde": el => { const id = Number(el.dataset.id); if(!storyMoldeNaNoticia(el.dataset.molde)) return;
    const x = (E.reelArte ||= {})[id] ||= {}; x.molde = el.dataset.molde; delete x.anim; delete x.zoom; delete x.efeito; arteVerRede(); redesenharArteB(id); },
  "arte-reel-repetir": () => { storyMoverUmaVez(); REEL_ARTE.t0 = performance.now(); },
  "arte-reel-tocar": async el => { const id = Number(el.dataset.id), st = REEL_ARTE.id === id && REEL_ARTE.st; if(!st) return;
    if(!(await storyTocar(st.d, () => storySomDoStory(st, t => recado(t)), () => REEL_ARTE.id === id && !!REEL_ARTE.st, t0 => { REEL_ARTE.t0 = t0; })))
      recado("Escolha a música ou a narração para ouvir o reel com som.", "aviso"); },
  "arte-reel-video": async el => { const id = Number(el.dataset.id), d = (E.conteudoDados || {})[id], and = $(`#arte-reel-andamento-${id}`);
    if(!d || REEL_ARTE.id !== id || !REEL_ARTE.st) throw new ErroApi("Abra o bloco Arte de novo.");
    if(d.c.status !== "aprovado") throw new ErroApi("Aprove o texto antes de baixar o vídeo do reel.");
    const st = REEL_ARTE.st, erros = reelArteConferir(id).filter(x => x[0] === "err");
    if(erros.length) throw new ErroApi("Corrija o que está em vermelho nas Conferências do reel antes de baixar.");
    const ac = storyNovoAudio(st.d), img = REEL_ARTE.img;
    if(and) and.textContent = `Gravando o vídeo (${st.d.dur} s)…`;
    try{ reelArteFundo(img);           // o fundo do reel, de novo a cada quadro (a tela pode trocar o SM.IMG durante a gravação)
      const b = await gravarVideoStory(st, undefined, t => { if(and) and.textContent = t; }, ac, () => reelArteFundo(img));
      storyBaixar(b, `reel-noticia-${id}-${SM.M[st.molde].id}.${b.type === "video/mp4" ? "mp4" : "webm"}`);
      recado(`Vídeo do reel baixado (${b.type === "video/mp4" ? "MP4" : "WebM"}, 1080 × 1920${b.comSom ? ", com som" : ""}). Poste pelo celular, como Reel do Instagram e do Facebook.`); }
    catch(e){ storyFecharAudio(ac); throw e; }
    finally{ if(and) and.textContent = ""; } }});
STORY.navegacao.push("arte-reel-molde", "arte-reel-repetir", "arte-reel-tocar");
document.addEventListener("change", ev => {
  const t = ev.target; if(!t?.matches?.(".arte-reel-campo")) return;
  const id = Number(t.dataset.id), x = (E.reelArte ||= {})[id] ||= {}, k = t.dataset.campo;
  x[k] = t.type === "checkbox" ? t.checked : k === "dur" ? Number(t.value) : t.value;
  if(!x.molde) x.molde = reelArteCfg((E.conteudoDados || {})[id]?.c || {id}).molde;
  if(k === "anim") storyMoverUmaVez();                                       // v0.160.0
  reelArteMudou(id, ["anim", "dur", "zoom", "efeito"].includes(k));
});
/* v0.154.0: a amostra de um molde na galeria já com a notícia (o título da arte, o apoio e os campos do molde), como vai ao ar; as fotos
   são as do molde (a da notícia entra na lâmina) e o botão desenhado não aparece (a notícia sai sem ele) */
function arteMini(c, m, est){
  const tx = typeof textosDaArte === "function" ? textosDaArte(c) : {titulo:c.titulo || "", apoio:""};
  const d = storyDados(m, {...arteCampos(c, m), titulo:storyCortar(tx.titulo, STORY_CAMPOS.titulo.max), apoio:storyCortar(tx.apoio, STORY_CAMPOS.apoio.max),
    paleta:est?.paleta || m.padrao.paleta, caps:!!est?.caps, cta:"nenhum", ...(SM.ANIM[est?.anim] ? {anim:est.anim} : {})}, true);
  if("pessoa" in d) d.pessoa = m.padrao.pessoa || d.pessoa;
  return {molde:m.id, d, fotos:{}};
}
/* desenha as amostras dos moldes e as lâminas do bloco Arte aberto (ou de todos, sem raiz) */
function montarArteB(raiz = document){
  for(const box of raiz.querySelectorAll(".arte-b")){
    const id = Number(box.dataset.id), d = (E.conteudoDados || {})[id]; if(!d) continue;
    const reel = box.querySelector(".arte-reel-b"); if(reel){ montarReelArte(reel).catch(() => {}); continue; }      // v0.150.0
    const est = estiloRedeDe(id);
    arteMinisAnimadas(box, d, est).catch(() => {});     // v0.154.0: com a notícia, não com o exemplo; v0.156.0: e se mexendo
    desenharLaminasArteB(id, d.c, d.capa).catch(() => {});
  }
}
async function desenharLaminasArteB(id, c, capa){
  const box = $(`#arte-laminas-${id}`), avisos = $(`#arte-avisos-${id}`); if(!box) return;
  // v0.161.0: no molde, a prévia sai também sem a imagem da publicação (antes, nada aparecia: a maioria dos rascunhos não tem imagem);
  // a foto do molde fica com o fundo do molde. No Padrão do Radar, a imagem é a própria arte: sem ela, o recado de sempre.
  const est = estiloRedeDe(id), temCapa = /^data:image\/(jpeg|png|webp);base64,/.test(capa || "");
  if(!temCapa && !est) return;
  const vez = ARTE_B.vez[id] = (ARTE_B.vez[id] || 0) + 1;
  const carrossel = (E.formatoRede || {})[id] === "carrossel" && cartoesDaArte(c).length >= 2;
  if(!est && !carrossel){ box.innerHTML = `<figure><img class="peca-arte" src="${h(capa)}" alt="A imagem da publicação (a mesma do site)"><figcaption class="sub">Foto única no Padrão do Radar: a imagem da publicação, a mesma do site</figcaption></figure>`;
    if(avisos) avisos.innerHTML = ""; return; }
  if(typeof desenharPeca !== "function"){ box.innerHTML = `<p class="sub">Aperte Ctrl+F5: o arquivo radar-pauta.js não carregou.</p>`; return; }
  let lams = laminasDaNoticia(c, capa, est);
  if(!carrossel) lams = lams.slice(0, 1).map(l => ({...l, pagina:""}));
  box.innerHTML = lams.map((_, i) => `<figure><img class="peca-arte" data-pendente="1" alt="Lâmina ${i + 1} de ${lams.length} (montando…)">
    <figcaption class="sub">${!carrossel ? (est ? "Foto única no molde " + h(SM.M[est.molde].nome) : "A imagem da publicação") : i ? `Cartão ${i} — lâmina ${i + 1} de ${lams.length}` : `Capa — lâmina 1 de ${lams.length}`}</figcaption></figure>`).join("");
  const feitas = [];
  for(const l of lams){
    let r;
    try{ r = await desenharPeca(l); }catch(e){ r = {erro:e.message || "Não foi possível montar a lâmina."}; }
    if(ARTE_B.vez[id] !== vez) return;
    const alvo = box.querySelectorAll("img.peca-arte")[feitas.length]; if(!alvo) return;
    if(r.dados){ alvo.src = r.dados; alvo.removeAttribute("data-pendente"); alvo.alt = alvo.alt.replace(" (montando…)", ""); }
    else alvo.dataset.erro = r.erro;
    if(!feitas.length && r.molde) arteCapaAnimada(alvo, l, r.molde, id, vez).catch(() => {});        // v0.156.0: a capa se mexe na prévia
    feitas.push(r);
  }
  if(avisos) avisos.innerHTML = feitas.map((r, i) => r.erro ? `<div class="aviso erro">Lâmina ${i + 1}: ${h(r.erro)}</div>`
    : r.cortes?.length ? `<div class="aviso ${r.cortes.includes("identificacao") || est ? "erro" : "alerta"}">${h(msgCortePeca(i + 1, r.cortes))}${est ? " No molde, a autorização trava: troque de molde ou volte ao Padrão do Radar." : ""}</div>` : "").join("")
    + (est ? arteProblemas(c, est).map(t => `<div class="aviso erro arte-problema">${h(t)}</div>`).join("") : "");          // v0.154.0
}
/* v0.155.0: a prévia lateral (#previa-b) no Instagram e no Facebook mostra a arte escolhida no bloco Arte — a capa no molde (ou a do
   carrossel) ou um quadro do reel —, não só a imagem da publicação; na foto única do Padrão do Radar, a imagem é a própria publicação */
const PB_ARTE = {vez:0};
async function montarPreviaBArte(){
  const img = $("#previa-b img[data-pb-arte]"), d = img && (E.conteudoDados || {})[img.dataset.pbArte];
  if(!d || !/^data:image\/(jpeg|png|webp);base64,/.test(d.capa || "")) return;
  const vez = ++PB_ARTE.vez, formato = arteFormatoDe(d.c), est = estiloRedeDe(d.c.id), rot = $("#previa-b .pb-arte-rot");
  let src = null;
  if(formato === "reel"){
    const foto = await reelArteImagens(typeof fotoDoMolde === "function" ? fotoDoMolde(d.c, d.capa) : d.capa); await storyLogos();
    if(vez !== PB_ARTE.vez || !img.isConnected) return;
    const st = reelArteStory(d.c), cv = document.createElement("canvas"); cv.width = 540; cv.height = 960;
    reelArteFundo(foto); desenharStory(cv, st, +st.d.dur + 1); reelArteFundo(); src = cv.toDataURL("image/jpeg", .85);
  } else if(est || formato === "carrossel"){
    if(typeof desenharPeca !== "function" || typeof laminasDaNoticia !== "function") return;
    const l = laminasDaNoticia(d.c, d.capa, est)[0];
    let r; try{ r = await desenharPeca(formato === "carrossel" ? l : {...l, pagina:""}); }catch(e){ r = {}; }
    src = r.dados || null;
  }
  if(vez !== PB_ARTE.vez || !img.isConnected) return;
  if(rot) rot.textContent = arteNomeB(d.c).replace(/^(Instagram|Facebook|Site) · /, "");
  if(!src) return;
  img.src = src; img.alt = "A arte do post: " + arteNomeB(d.c).replace(/^(Instagram|Facebook|Site) · /, "");
}
/* v0.156.0: a Arte se mexe, como nos modelos (a caixa aparece, o título entra, depois os itens, o botão, a logo): a capa na prévia toca a
   entrada do molde por cima da lâmina pronta (que é o que vai ao ar como imagem), e as miniaturas da galeria também. Um só laço, até 15
   quadros por segundo, só no que está à vista (bloco aberto, aba da rede, dentro da galeria e da tela); com "reduzir movimento" no
   sistema, tudo fica parado no quadro final. O ciclo: a entrada, o quadro final por 2 s, e de novo. */
const ARTE_ANIM = {raf:0, capa:null, minis:[], t0:performance.now(), ultimo:0};
const arteParado = () => storyParado();
/* v0.160.0: a prévia repete só a entrada (até o último elemento entrar, + 1 s), e não a duração inteira do vídeo: a troca da animação
   aparece em seguida, a cada 3 a 5 s (antes, a entrada durava 1 s e o quadro ficava parado 6 a 8 s) */
const arteEntrada = (R, dur) => R && !R.erro && R.fim > 0 ? Math.min(dur, R.fim + 1) : dur;
const arteCiclo = (agora, t0, dur) => { const t = ((agora - t0) / 1000) % (dur + 2); return Math.min(t, dur + 1); };
function arteVisivel(el){
  const det = el.closest("details"); if((det && !det.open) || !el.offsetParent) return false;
  const r = el.getBoundingClientRect(); if(r.bottom < 0 || r.top > innerHeight || !r.width) return false;
  const g = el.closest(".arte-galeria")?.getBoundingClientRect();
  return !g || (r.bottom > g.top && r.top < g.bottom);
}
function arteAnimar(){
  if(ARTE_ANIM.raf || arteParado()) return;
  const passo = agora => {
    ARTE_ANIM.raf = 0;
    if(ARTE_ANIM.capa && !ARTE_ANIM.capa.cv.isConnected) ARTE_ANIM.capa = null;
    ARTE_ANIM.minis = ARTE_ANIM.minis.filter(x => x.cv.isConnected);
    if(!ARTE_ANIM.capa && !ARTE_ANIM.minis.length) return;
    if(arteParado()){ const c = ARTE_ANIM.capa; if(c) c.desenhar(c.dur + 2); for(const x of ARTE_ANIM.minis) x.desenhar(x.dur + 2); return; }   // v0.160.0: acabou o "uma vez"
    if(agora - ARTE_ANIM.ultimo >= 66){
      ARTE_ANIM.ultimo = agora;
      const c = ARTE_ANIM.capa; if(c && arteVisivel(c.cv)) c.desenhar(arteCiclo(agora, c.t0, c.dur));
      for(const x of ARTE_ANIM.minis) if(arteVisivel(x.cv)) x.desenhar(arteCiclo(agora, ARTE_ANIM.t0, x.dur));
    }
    ARTE_ANIM.raf = requestAnimationFrame(passo);
  };
  ARTE_ANIM.raf = requestAnimationFrame(passo);
}
/* uma miniatura: o quadro final na hora (como antes) e, depois, a animação no laço */
function arteMiniRegistrar(cv, desenhar, dur){
  const R = desenhar(dur + 2); dur = arteEntrada(R, dur);
  ARTE_ANIM.minis = ARTE_ANIM.minis.filter(x => x.cv !== cv && x.cv.isConnected); ARTE_ANIM.minis.push({cv, desenhar, dur});
  arteAnimar();
}
async function arteMinisAnimadas(box, d, est){
  await storyLogos();
  const foto = typeof fotoDoMolde === "function" ? fotoDoMolde(d.c, d.capa) : d.capa;
  const img = /^data:image\/(jpeg|png|webp);base64,/.test(foto || "") ? await storyCarregar(foto) : null;
  const vazio = {IMG:{}, IMGF:{}}, comFundo = {IMG:Object.fromEntries(["escritorio", "natal", "fotoDupla", "fotoGrupo"].map(k => [k, img?.naturalWidth ? img : undefined])), IMGF:{}};
  for(const cv of box.querySelectorAll("[data-arte-mini]")){
    const m = SM.M[cv.dataset.arteMini]; if(!m) continue;
    const st = arteMini(d.c, m, est), semFoto = storyUsaFundo(m) && !img?.naturalWidth                       // v0.161.0: sem foto, o fundo desenhado
      ? {IMG:Object.fromEntries(["escritorio", "natal", "fotoDupla", "fotoGrupo"].map(k => [k, storyFundoSemFoto(st.d.paleta)])), IMGF:{}} : null;
    const f = semFoto || (storyUsaFundo(m) ? comFundo : vazio);       // a foto da notícia no fundo, como na lâmina
    arteMiniRegistrar(cv, t => storyComFotos(f, () => desenharStory(cv, st, t)), +st.d.dur);
  }
}
/* a capa da prévia: um canvas por cima do desenho do molde na lâmina (a faixa legal e a foto continuam as da lâmina pronta) */
async function arteCapaAnimada(img, l, g, id, vez){          // v0.160.0: também com "reduzir movimento" (parada no fim; o ▶ toca)
  const larg = 432, k = larg / 1080, alt = Math.round(g.alt * k);
  const p = await storyLaminaPreparar(l, larg, alt, Math.round(g.topo * k));
  if(p.erro || ARTE_B.vez[id] !== vez || !img.isConnected) return;
  const fig = img.closest("figure"); fig.querySelector("canvas.arte-anim")?.remove();
  const cv = document.createElement("canvas"); cv.width = larg; cv.height = alt; cv.className = "arte-anim"; cv.setAttribute("aria-hidden", "true");
  fig.insertBefore(cv, img.nextSibling); fig.classList.add("com-anim");
  const x = cv.getContext("2d");
  const desenhar = t => { const R = p.quadro(t); if(R.erro) return; x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(p.canvas, 0, 0);
    if(g.pagina){ x.setTransform(k, 0, 0, k, 0, 0); x.font = '700 28px "DM Sans", Arial, sans-serif'; x.textBaseline = "middle"; const w = x.measureText(g.pagina).width + 40;
      x.fillStyle = "rgba(1,31,72,.55)"; x.beginPath(); x.roundRect ? x.roundRect(1080 - 72 - w, 40, w, 56, 28) : x.rect(1080 - 72 - w, 40, w, 56); x.fill();
      x.fillStyle = "#fff"; x.fillText(g.pagina, 1080 - 72 - w + 20, 68); } };
  desenhar(arteParado() ? p.final : 0);
  ARTE_ANIM.capa = {cv, desenhar, dur:arteEntrada(p.quadro(p.final), p.dur), t0:performance.now()};
  arteAnimar();
}
/* v0.156.0: o post do feed também em vídeo — a foto única no molde, com a mesma entrada animada da prévia, em 1080 × 1350 (4:5), sem som.
   Baixa depois de aprovar o texto e sem nada em vermelho na Arte (como o reel); posta-se pelo celular (no Instagram, vídeo vai como Reel). */
function arteVideoFeedHtml(c){
  const ed = typeof podeEditar === "function" && podeEditar(), aprovado = c.status === "aprovado";
  return `<div class="arte-video-feed">${aprovado && ed ? `<button class="btn peq sec" type="button" data-acao="arte-feed-video" data-id="${c.id}">⬇ Baixar como vídeo (4:5)</button>
      <span class="sub" id="arte-feed-andamento-${c.id}" role="status" aria-live="polite"></span>`
    : `<p class="sub">${aprovado ? "Só quem edita baixa o vídeo do post." : "Depois de aprovar o texto, o post também baixa como vídeo (4:5), com a entrada animada."}</p>`}</div>`;
}
STORY.acoes["arte-feed-video"] = async el => {
  const id = Number(el.dataset.id), d = (E.conteudoDados || {})[id], est = estiloRedeDe(id), and = $(`#arte-feed-andamento-${id}`);
  if(!d || !est) throw new ErroApi("Escolha um molde na Arte para baixar o post em vídeo.");
  if(d.c.status !== "aprovado") throw new ErroApi("Aprove o texto antes de baixar o vídeo do post.");
  const probs = arteProblemas(d.c, est); if(probs.length) throw new ErroApi(probs[0]);
  if($(`#arte-avisos-${id} .aviso.erro`)) throw new ErroApi("Corrija o que está em vermelho na Arte antes de baixar o vídeo.");
  const l = {...laminasDaNoticia(d.c, d.capa, est)[0], pagina:""};
  if(and) and.textContent = "Montando o vídeo…";
  try{
    const r = await desenharPeca(l); if(!r.molde) throw new ErroApi("Não foi possível montar a lâmina do post.");
    if(r.cortes?.length) throw new ErroApi("Parte do texto não coube na lâmina: ajuste os Textos da arte antes de baixar o vídeo.");
    const [base, p] = await Promise.all([storyCarregar(r.dados), storyLaminaPreparar(l, 1080, r.molde.alt, r.molde.topo)]);
    if(p.erro) throw new ErroApi(p.erro);
    if(!base?.naturalWidth) throw new ErroApi("Não foi possível ler a lâmina do post.");
    const dur = Math.min(10, p.dur + 1.5);
    if(and) and.textContent = `Gravando o vídeo (${Math.round(dur)} s)…`;
    const b = await storyGravar((cv, t) => { const x = cv.getContext("2d"); x.setTransform(1, 0, 0, 1, 0, 0); x.drawImage(base, 0, 0);
      p.quadro(Math.min(t, p.dur + 1)); x.drawImage(p.canvas, 0, 0); }, dur, null, null, [1080, 1350]);
    storyBaixar(b, `post-noticia-${id}-${est.molde}.${b.type === "video/mp4" ? "mp4" : "webm"}`);
    recado(`Vídeo do post baixado (${b.type === "video/mp4" ? "MP4" : "WebM"}, 1080 × 1350). Poste pelo celular; no Instagram, vídeo no feed vai como Reel.`);
  } finally{ if(and) and.textContent = ""; }
};
/* uma escolha no bloco Arte: refaz só o bloco (sem recarregar a tela) */
function redesenharArteB(id){
  const box = $(`#arte-b-${id}`), d = (E.conteudoDados || {})[id]; if(!box || !d) return;
  box.outerHTML = blocoArteB(d.c, d.capa, podeEditar());
  const est = estiloRedeDe(id), fmt = (E.formatoRede || {})[id], resumo = $(`#bloco-arte-${id} .resumo-b`);     // o resumo do bloco acompanha
  if(resumo && /^data:image\//.test(d.capa || "")) resumo.textContent = fmt === "reel" ? "Reel no molde " + SM.M[reelArteCfg(d.c).molde].nome
    : (est ? "Molde " + SM.M[est.molde].nome : "Padrão do Radar") + (fmt === "carrossel" ? " · carrossel" : " · foto única")
    + (textosDaArte(d.c).desatualizado ? " · ⚠ textos da arte a conferir" : "");                                      // v0.153.1
  montarArteB($(`#arte-b-${id}`).parentElement);
}
STORY.acoes["arte-molde"] = el => {
  const id = Number(el.dataset.id), m = SM.M[el.dataset.molde], atual = estiloRedeDe(id);
  if(m && storyMoldeNaNoticia(m.id)) (E.estiloRede ||= {})[id] = {molde:m.id, paleta:atual?.paleta || m.padrao.paleta, caps:!!atual?.caps, ...(atual?.anim ? {anim:atual.anim} : {})};
  else if(E.estiloRede) delete E.estiloRede[id];
  if(m && ARTE_OBRIGATORIOS[m.id] && arteFaltam((E.conteudoDados || {})[id]?.c || {id}, m).length) (E.arteTextosAberto ||= {})[id] = true;   // v0.161.0
  arteVerRede(); redesenharArteB(id);
};
/* v0.155.0: escolher o molde ou o formato mostra a prévia da rede (na aba Site, o molde não aparece) */
const arteVerRede = () => { if(E.previaB !== "facebook") E.previaB = "instagram"; };
/* v0.155.0: as abas da prévia ao lado da Arte — só a moldura muda (a arte já montada fica) */
STORY.acoes["arte-vista"] = el => {
  const id = Number(el.dataset.id), box = $(`#arte-previa-${id}`), d = (E.conteudoDados || {})[id]; if(!box || !ARTE_CANAIS[el.dataset.canal]) return;
  E.previaB = el.dataset.canal; box.dataset.canal = E.previaB;
  box.querySelectorAll(".aba-b").forEach(b => b.setAttribute("aria-pressed", String(b === el)));
  const nome = $(`#arte-previa-nome-${id}`); if(nome && d) nome.textContent = arteNomeB(d.c);
};
STORY.navegacao.push("arte-vista");
/* v0.160.0: ▶ Ver a animação — a entrada de novo, do começo (na capa e nas miniaturas), mesmo com "reduzir movimento" */
STORY.acoes["arte-anim-ver"] = () => { storyMoverUmaVez(); const agora = performance.now(); ARTE_ANIM.t0 = agora; if(ARTE_ANIM.capa) ARTE_ANIM.capa.t0 = agora; arteAnimar(); };
STORY.navegacao.push("arte-anim-ver");
STORY.acoes["arte-puxar"] = el => { const id = Number(el.dataset.id); if(E.arteTextos) delete E.arteTextos[id]; redesenharArteB(id); };
/* v0.153.1: "Manter os meus textos" — conferidos depois que o texto (ou o kit) mudou: a marca passa a ser a do texto de agora */
STORY.acoes["arte-manter"] = el => {
  const id = Number(el.dataset.id), d = (E.conteudoDados || {})[id], x = (E.arteTextos || {})[id]; if(!d || !x) return;
  x.base = arteBase(d.c); redesenharArteB(id);
};
/* v0.150.0: o que se digita nos Textos da arte e o "maiúsculas" redesenham só as lâminas (o cursor fica no campo) */
const ARTE_DIGITA = {};
document.addEventListener("input", ev => {
  const t = ev.target; if(!t?.matches?.(".arte-texto")) return;
  const id = Number(t.dataset.id), d = (E.conteudoDados || {})[id]; if(!d) return;
  t.classList.toggle("falta", t.classList.contains("falta") && !t.value.trim());        // v0.161.0: preenchido, sai o vermelho
  const atual = textosDaArte(d.c), x = (E.arteTextos ||= {})[id] ||= {titulo:atual.titulo, apoio:atual.apoio, cartoes:atual.cartoes.map(k => ({...k})),
    base:arteBase(d.c)};                                                       // v0.153.1: a marca do texto de quando foi ajustado
  if(t.dataset.campo === "titulo" || t.dataset.campo === "apoio") x[t.dataset.campo] = t.value;
  else if(t.dataset.campo.startsWith("m:")) (x.campos ||= {})[t.dataset.campo.slice(2)] = t.value;      // v0.154.0: um campo do molde
  else { const i = Number(t.dataset.i), k = (x.cartoes ||= [])[i] ||= {...(atual.cartoes[i] || {})};       // o cartão novo (a IA refez o kit com mais cartões)
    k[t.dataset.campo === "ctitulo" ? "titulo" : "texto"] = t.value; }
  const puxar = $(`#arte-textos-${id} [data-acao=arte-puxar]`); if(puxar) puxar.disabled = false;
  clearTimeout(ARTE_DIGITA[id]); ARTE_DIGITA[id] = setTimeout(() => { if($(`#arte-reel-${id}`)) return reelArteMudou(id, false);
    desenharLaminasArteB(id, d.c, d.capa).catch(() => {}); }, 450);
});
document.addEventListener("toggle", ev => { if(ev.target?.matches?.("details.arte-textos-b")) (E.arteTextosAberto ||= {})[ev.target.id.replace("arte-textos-", "")] = ev.target.open; }, true);
document.addEventListener("change", ev => {
  const t = ev.target; if(!t?.matches?.(".arte-formato, .arte-paleta, .arte-caps, .arte-anim")) return;
  const id = Number(t.dataset.id);
  if(t.matches(".arte-caps")){ const est = estiloRedeDe(id), d = (E.conteudoDados || {})[id]; if(!est || !d) return;
    E.estiloRede[id] = {...est, caps:t.checked}; desenharLaminasArteB(id, d.c, d.capa).catch(() => {}); return; }
  if(t.matches(".arte-anim")){ const est = estiloRedeDe(id); if(est && SM.ANIM[t.value]) E.estiloRede[id] = {...est, anim:t.value}; storyMoverUmaVez(); }      // v0.159.0 (v0.160.0: toca)
  else if(t.matches(".arte-formato")){ (E.formatoRede ||= {})[id] = t.value; arteVerRede(); }
  else { const est = estiloRedeDe(id); if(est) E.estiloRede[id] = {...est, paleta:t.value}; }
  redesenharArteB(id);
});

/* ---------------------------------------------------------------- v0.148.1: "Pré-visualizar nos moldes" (antes de publicar) */
/* Na notícia aprovada, antes de qualquer publicação: uma janela com o Estilo (o padrão ou um molde), as cores e "Como sai" (foto única ou
   carrossel), com as lâminas exatamente como iriam ao ar (laminasDaNoticia + desenharPeca, as mesmas do passo 3). Nada é publicado: a
   escolha (E.estiloRede e E.formatoRede) fica gravada na notícia (v0.153.0, se o assunto foi aberto) e os quadros do Instagram e do
   Facebook, que aparecem depois que a notícia entra no site, já abrem com ela. */
const PREVIA_MOLDES = {c:null, capa:"", vez:0};
function previaMoldesCorpo(){
  const {c} = PREVIA_MOLDES, id = c.id, est = estiloRedeDe(id), cartoes = cartoesDaArte(c), podeCarrossel = cartoes.length >= 2;
  const carrossel = podeCarrossel && (E.formatoRede || {})[id] === "carrossel";
  const nNoticia = Object.keys(SM.M).filter(storyMoldeNaNoticia).length;
  return `<fieldset class="checks" id="moldes-previa-formato"><legend>Como sai</legend>
      <label><input type="radio" name="moldes-previa-formato" data-acao="moldes-previa-formato" data-valor="foto"${carrossel ? "" : " checked"}> Foto única</label>
      <label><input type="radio" name="moldes-previa-formato" data-acao="moldes-previa-formato" data-valor="carrossel"${carrossel ? " checked" : ""}${podeCarrossel ? "" : " disabled"}> Carrossel (a capa + ${podeCarrossel ? `os ${cartoes.length} cartões do kit` : "os cartões do kit"})</label>
      ${podeCarrossel ? "" : `<span class="sub" id="moldes-previa-sem-cartoes">O kit das redes desta notícia não tem os cartões do carrossel.</span>`}</fieldset>
    <div class="grade"><div><label for="moldes-previa-tipo">Estilo</label><select id="moldes-previa-tipo">
        <option value=""${est ? "" : " selected"}>Padrão do Radar</option><option value="molde"${est ? " selected" : ""}>Um dos moldes dos Stories</option></select></div>
      ${est ? `<div><label for="moldes-previa-paleta">Cores</label><select id="moldes-previa-paleta">${Object.entries(SM.PAL).map(([k, p]) =>
        `<option value="${k}"${k === est.paleta ? " selected" : ""}>${h(p.nome)}</option>`).join("")}</select></div>` : ""}</div>
    ${est ? `<details id="moldes-previa-moldes" open><summary><b>Molde: ${h(SM.M[est.molde].nome)}</b> (${nNoticia} moldes: arraste para o lado)</summary>
      <div class="story-galeria">${STORY_GRUPOS.flatMap(([, ids]) => ids.filter(storyMoldeNaNoticia).map(m => `<button type="button" data-acao="moldes-previa-molde" data-molde="${m}"
        aria-pressed="${m === est.molde}"><canvas width="180" height="320" data-previa-mini="${m}" aria-hidden="true"></canvas>${h(SM.M[m].nome)}</button>`)).join("")}</div></details>` : ""}
    <p class="sub" id="moldes-previa-legenda">${est ? `${carrossel ? "Carrossel" : "Foto única"} no molde ${h(SM.M[est.molde].nome)}` : carrossel ? "Carrossel no padrão do Radar (a capa com a foto e os cartões)" : "Foto única no padrão do Radar: a imagem da publicação, a mesma do site"}. É assim que vai ao ar pelo quadro do Instagram ou do Facebook.</p>
    <div class="peca-artes" id="moldes-previa-laminas"></div><div id="moldes-previa-avisos"></div>`;
}
async function previaMoldesDesenhar(){
  const P = PREVIA_MOLDES, caixa = $("#moldes-previa-corpo"); if(!caixa || !P.c) return;
  const vez = ++P.vez, id = P.c.id;
  caixa.innerHTML = previaMoldesCorpo();
  const est = estiloRedeDe(id), carrossel = (E.formatoRede || {})[id] === "carrossel" && cartoesDaArte(P.c).length >= 2;
  const box = $("#moldes-previa-laminas"), avisos = $("#moldes-previa-avisos");
  storyLogos().then(() => { for(const cv of caixa.querySelectorAll("[data-previa-mini]")){ const m = SM.M[cv.dataset.previaMini];
    desenharStory(cv, arteMini(P.c, m, est), +m.padrao.dur + 2); } }).catch(() => {});                 // v0.154.0: com a notícia
  if(!est && !carrossel){         // o padrão da foto única: a própria imagem da publicação
    box.innerHTML = `<figure><img class="peca-arte" src="${h(P.capa)}" alt="A imagem da publicação (a mesma do site)"><figcaption class="sub">A imagem da publicação (a mesma do site)</figcaption></figure>`;
    return;
  }
  let lams = laminasDaNoticia(P.c, P.capa, est);
  if(!carrossel) lams = lams.slice(0, 1).map(l => ({...l, pagina:""}));
  box.innerHTML = lams.map((_, i) => `<figure><img class="peca-arte" data-pendente="1" alt="Lâmina ${i + 1} de ${lams.length} (montando…)">
    <figcaption class="sub">${!carrossel ? "A imagem da publicação" : i ? `Cartão ${i} — lâmina ${i + 1} de ${lams.length}` : `Capa — lâmina 1 de ${lams.length}`}</figcaption></figure>`).join("");
  const feitas = [];
  for(const l of lams){
    let r;
    try{ r = await desenharPeca(l); }catch(e){ r = {erro:e.message || "Não foi possível montar a lâmina."}; }
    if(P.vez !== vez) return;
    const alvo = box.querySelectorAll("img.peca-arte")[feitas.length]; if(!alvo) return;
    if(r.dados){ alvo.src = r.dados; alvo.removeAttribute("data-pendente"); alvo.alt = alvo.alt.replace(" (montando…)", ""); }
    else alvo.dataset.erro = r.erro;
    feitas.push(r);
  }
  avisos.innerHTML = feitas.map((r, i) => r.erro ? `<div class="aviso erro">Lâmina ${i + 1}: ${h(r.erro)}</div>`
    : r.cortes.length ? `<div class="aviso ${r.cortes.includes("identificacao") || est ? "erro" : "alerta"}">${h(msgCortePeca(i + 1, r.cortes))}${est ? " No molde, a autorização trava: troque de molde ou volte ao Padrão do Radar." : ""}</div>` : "").join("")
    + (est ? arteProblemas(P.c, est).map(t => `<div class="aviso erro arte-problema">${h(t)}</div>`).join("") : "");             // v0.154.0
}
function previaMoldesFechar(){ $("#moldes-previa")?.remove(); PREVIA_MOLDES.c = null; PREVIA_MOLDES.vez++; }
STORY.acoes["moldes-previa"] = async el => {
  const id = Number(el.dataset.id);
  if(typeof desenharPeca !== "function") throw new ErroApi("Aperte Ctrl+F5: o arquivo radar-pauta.js não carregou.");
  const [c] = await ler("radar_conteudos", {select:"id,titulo,kit_ia,imagem_id,ilustracao_id", id:"eq." + id});
  if(!c) throw new ErroApi("Este conteúdo não existe mais: atualize a página.");
  const [img] = c.imagem_id ? await ler("radar_imagens", {select:"dados", id:"eq." + c.imagem_id}) : [null];
  const capa = img?.dados || "";
  if(!/^data:image\/(jpeg|png|webp);base64,/.test(capa)) throw new ErroApi("A notícia está sem a imagem da publicação: gere a imagem no passo 1 antes de ver nos moldes.");
  storyEstilo();
  if(!estiloRedeDe(id)){ const m = SM.M[ESTILO_REDE_INICIAL((E.conteudoRede || {})[id])]; (E.estiloRede ||= {})[id] = {molde:m.id, paleta:m.padrao.paleta}; }
  if((E.formatoRede || {})[id] === undefined && kitDe(c)?.formato_pretendido === "carrossel" && cartoesDoKit(c).length >= 2) (E.formatoRede ||= {})[id] = "carrossel";
  Object.assign(PREVIA_MOLDES, {c, capa});
  $("#moldes-previa")?.remove();
  document.body.insertAdjacentHTML("beforeend", `<div class="fundo-previa" id="moldes-previa"><div class="caixa-previa caixa-fotos" role="dialog" aria-modal="true" aria-label="Pré-visualizar nos moldes">
    <div class="barra-previa"><span>Pré-visualizar nos moldes — como vai ficar no Instagram e no Facebook</span><button class="btn peq sec" type="button" data-acao="moldes-previa-fechar">Fechar</button></div>
    <div style="padding:12px 16px;max-height:78vh;overflow:auto"><p class="sub" style="margin:0 0 8px">Nada é publicado nem guardado por aqui. A escolha fica valendo nesta tela: os quadros do Instagram e do Facebook (que aparecem depois que a notícia entra no site) já abrem com ela. O “Publicar em todos” continua saindo com a imagem do site.</p>
    <div id="moldes-previa-corpo"></div></div></div></div>`);
  previaMoldesDesenhar();
};
STORY.acoes["moldes-previa-molde"] = el => { const c = PREVIA_MOLDES.c; if(!c) return; const m = SM.M[el.dataset.molde]; if(!m) return;
  (E.estiloRede ||= {})[c.id] = {molde:m.id, paleta:estiloRedeDe(c.id)?.paleta || m.padrao.paleta}; previaMoldesDesenhar(); };
STORY.acoes["moldes-previa-formato"] = el => { const c = PREVIA_MOLDES.c; if(!c || el.disabled) return; (E.formatoRede ||= {})[c.id] = el.dataset.valor; previaMoldesDesenhar(); };
STORY.acoes["moldes-previa-fechar"] = async () => { previaMoldesFechar(); if(E.assunto) await desenhar(); };
STORY.navegacao.push("moldes-previa-molde", "moldes-previa-formato");
document.addEventListener("change", ev => {
  const t = ev.target, c = PREVIA_MOLDES.c; if(!c) return;
  if(t?.matches?.("input[data-acao=moldes-previa-formato]")) return STORY.acoes["moldes-previa-formato"](t);     // o rádio (o clique em input não dispara ação)
  if(!t?.matches?.("#moldes-previa-tipo, #moldes-previa-paleta")) return;
  if(t.id === "moldes-previa-tipo"){
    if(t.value === "molde"){ const m = SM.M[ESTILO_REDE_INICIAL((E.conteudoRede || {})[c.id])]; (E.estiloRede ||= {})[c.id] = {molde:m.id, paleta:m.padrao.paleta}; }
    else if(E.estiloRede) delete E.estiloRede[c.id];
  } else { const est = estiloRedeDe(c.id); if(est) E.estiloRede[c.id] = {...est, paleta:t.value}; }
  previaMoldesDesenhar();
});
document.addEventListener("keydown", ev => { if(ev.key !== "Escape" || !$("#moldes-previa")) return;          // o Esc faz o mesmo que o Fechar (redesenha a tela)
  if(typeof executar === "function") executar(STORY.acoes["moldes-previa-fechar"], false); else previaMoldesFechar(); });

/* ---------------------------------------------------------------- v0.147.0: o som (a música e a narração) */
/* A música é sintetizada no navegador (WebAudio: acordes, baixo e arpejo, sem arquivo e sem direito autoral de terceiros), em 4 estilos;
   ela abaixa sozinha enquanto a narração fala. A narração vem da função radar-voz (a voz neural do Azure, em português do Brasil):
   só o texto que vai ao ar sai do Radar; o áudio volta, fica guardado só nesta página (para não pedir de novo) e entra no vídeo. */
const STORY_MUSICAS = {nenhuma:"Sem música", calma:"Calma", corporativa:"Corporativa", animada:"Animada", festiva:"Festiva"};
const STORY_VOZES = {nenhuma:"Sem narração", feminina:"Voz feminina", masculina:"Voz masculina"};
const STORY_TRILHAS = {
  calma:{bpm:68, acordes:[[48, 55, 64, 71], [45, 52, 60, 67], [41, 48, 57, 64], [43, 50, 59, 65]], onda:"sine", arpejo:0, sino:false},
  corporativa:{bpm:96, acordes:[[48, 55, 64, 67], [43, 50, 59, 62], [45, 52, 60, 64], [41, 48, 57, 60]], onda:"triangle", arpejo:2, sino:false},
  animada:{bpm:116, acordes:[[48, 55, 64, 67], [45, 52, 57, 64], [41, 48, 57, 60], [43, 50, 55, 62]], onda:"triangle", arpejo:4, sino:false},
  festiva:{bpm:120, acordes:[[53, 60, 65, 69], [48, 55, 64, 67], [50, 57, 62, 65], [46, 53, 58, 62]], onda:"triangle", arpejo:4, sino:true}};
const STORY_SOM = {cache:{}, tocando:null, carregando:false};
const storyHz = n => 440 * Math.pow(2, (n - 69) / 12);
function storyNota(ac, saida, f, t, d, onda, vol, ataque, solta){
  const o = ac.createOscillator(), g = ac.createGain(); o.type = onda; o.frequency.value = f;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + ataque); g.gain.setValueAtTime(vol, t + Math.max(ataque, d - solta));
  g.gain.linearRampToValueAtTime(0, t + d + 0.05); o.connect(g); g.connect(saida); o.start(t); o.stop(t + d + 0.1);
}
function storyToque(ac, saida, f, t, d, vol, onda = "triangle"){
  const o = ac.createOscillator(), g = ac.createGain(); o.type = onda; o.frequency.value = f;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d); o.connect(g); g.connect(saida); o.start(t); o.stop(t + d + 0.05);
}
/* A trilha de "dur" segundos a partir de t0, abaixando durante as falas ([[início, fim], …], em segundos a partir de t0) */
function storyTrilha(ac, destino, estilo, t0, dur, falas){
  const tr = STORY_TRILHAS[estilo]; if(!tr) return;
  const filtro = ac.createBiquadFilter(); filtro.type = "lowpass"; filtro.frequency.value = 2600; filtro.connect(destino);
  const mestre = ac.createGain(), alto = 0.16, baixo = 0.05; mestre.connect(filtro);
  mestre.gain.setValueAtTime(0, t0); mestre.gain.linearRampToValueAtTime(falas.length && falas[0][0] < 1.2 ? baixo : alto, t0 + 1);
  for(const [a, b] of falas){ mestre.gain.setTargetAtTime(baixo, t0 + Math.max(1, a - 0.25), 0.08); mestre.gain.setTargetAtTime(alto, t0 + b + 0.15, 0.3); }
  mestre.gain.setTargetAtTime(0, t0 + Math.max(1.2, dur - 1.3), 0.35);
  const compasso = 4 * 60 / tr.bpm;
  for(let i = 0, t = t0; t < t0 + dur; i++, t += compasso){
    const ac_ = tr.acordes[i % tr.acordes.length];
    for(const n of ac_.slice(1)) storyNota(ac, mestre, storyHz(n), t, compasso, tr.onda, 0.05, Math.min(0.6, compasso / 3), Math.min(0.8, compasso / 3));
    storyNota(ac, mestre, storyHz(ac_[0] - 12), t, compasso, "sine", 0.1, 0.05, 0.4);
    if(tr.arpejo){ const passo = compasso / (tr.arpejo * 2);
      for(let k = 0; k < tr.arpejo * 2; k++) storyToque(ac, mestre, storyHz(ac_[k % ac_.length] + 12), t + k * passo, passo * 1.8, 0.04); }
    if(tr.sino && i % 2 === 0) storyToque(ac, mestre, storyHz(ac_[3] + 24), t, 1.2, 0.03, "sine");
  }
}
/* Os áudios da narração (um por texto; "" = sem fala): os que já vieram nesta página não são pedidos de novo */
async function storyNarracao(textos, voz){
  const chave = t => voz + "|" + t, faltam = [...new Set(textos.filter(t => t && !STORY_SOM.cache[chave(t)]))];
  if(faltam.length){
    const r = await pedir("POST", "/functions/v1/radar-voz", {corpo:{acao:"falar", voz, textos:faltam}, tempo:120000});
    const lista = Array.isArray(r?.audios) ? r.audios : [];
    if(lista.length !== faltam.length) throw new ErroApi("A narração voltou incompleta: tente de novo.");
    const dec = new OfflineAudioContext(1, 1, 24000);
    for(const [i, b64] of lista.entries()){
      const bin = atob(String(b64 || "")), bytes = new Uint8Array(bin.length); for(let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
      try{ STORY_SOM.cache[chave(faltam[i])] = await dec.decodeAudioData(bytes.buffer); }
      catch(e){ throw new ErroApi("Não foi possível ler o áudio da narração: tente de novo."); }
    }
  }
  return textos.map(t => t ? STORY_SOM.cache[chave(t)] : null);
}
/* Agenda a música e as falas no contexto de áudio; devolve o instante (do relógio do áudio) em que o vídeo começa */
function storyAgendarSom(ac, destino, som){
  const t0 = ac.currentTime + 0.15;
  if(som.musica !== "nenhuma") storyTrilha(ac, destino, som.musica, t0, som.dur, som.falas.map(f => [f.inicio, f.inicio + f.buf.duration]));
  for(const f of som.falas){ const s = ac.createBufferSource(), g = ac.createGain(); g.gain.value = 1; s.buffer = f.buf; s.connect(g); g.connect(destino); s.start(t0 + f.inicio); }
  return t0;
}
function storyPararSom(){ const ac = STORY_SOM.tocando; STORY_SOM.tocando = null; storyFecharAudio(ac); }
// fecha o contexto de áudio (o 2º close rejeita: calado)
const storyFecharAudio = ac => { try{ ac?.close?.()?.catch?.(() => {}); }catch(e){} };
/* "Com som" (o Story, o reel e o reel da arte): o 2º clique enquanto a narração carrega é ignorado (não pede a voz paga duas vezes nem
   toca por cima); o contexto de áudio fecha se der erro, ou se a tela mudou no meio ("vale" falso). Devolve false sem música e sem narração. */
async function storyTocar(d, preparar, vale, comecar){
  if(STORY_SOM.carregando) return true;
  storyPararSom();
  const ac = storyNovoAudio(d); if(!ac) return false;
  STORY_SOM.carregando = true;
  try{
    const som = await preparar();
    if(!(await storyAudioPronto(ac))) throw new ErroApi("O navegador não liberou o som: clique de novo em “Com som”.");
    if(!vale()){ storyFecharAudio(ac); return true; }
    storyPararSom();
    const t0 = storyAgendarSom(ac, ac.destination, som);
    STORY_SOM.tocando = ac; comecar(performance.now() + (t0 - ac.currentTime) * 1000);
    setTimeout(() => { if(STORY_SOM.tocando === ac) storyPararSom(); }, (som.dur + 1) * 1000);
    return true;
  }catch(e){ storyFecharAudio(ac); throw e; }
  finally{ STORY_SOM.carregando = false; }
}
const storyFalaDoStory = st => [st.d.titulo, st.d.apoio].map(t => storySemMarcas(t).replace(/\s+/g, " ").trim()).filter(Boolean)
  .map(t => /[.!?…]$/.test(t) ? t : t + ".").join(" ");
/* O som do Story: a música e a narração do título e do apoio (começa em 0,5 s); o vídeo dura o que a fala pedir */
async function storySomDoStory(st, aviso){
  const d = st.d, som = {musica:d.musica || "nenhuma", falas:[], dur:+d.dur + 0.5};
  if(d.voz && d.voz !== "nenhuma"){
    const texto = storyFalaDoStory(st);
    if(texto){ aviso?.("Pedindo a narração…"); const [buf] = await storyNarracao([texto], d.voz);
      if(buf){ som.falas.push({buf, inicio:0.5}); som.dur = Math.max(som.dur, 0.5 + buf.duration + 1.2); } }
  }
  return som;
}
const storyTipoVideoSom = () => typeof MediaRecorder === "undefined" ? "" :
  ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,mp4a", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus"].find(t => MediaRecorder.isTypeSupported(t)) || "";
/* Grava o desenho (1080 × 1920) em tempo real, com o som quando há música ou narração: MP4 (H.264 + AAC) quando o navegador grava
   MP4, senão WebM (VP9 + Opus). O relógio é o do áudio: a imagem fica sincronizada com a fala. */
/* O contexto de áudio nasce no clique (o navegador só libera o som com o gesto de quem clicou); null sem música e sem narração */
const storyNovoAudio = d => (d.musica && d.musica !== "nenhuma") || (d.voz && d.voz !== "nenhuma") ? (typeof AudioContext === "function" ? new AudioContext() : null) : null;
async function storyAudioPronto(ac){
  try{ await Promise.race([ac.resume(), new Promise(ok => setTimeout(ok, 1500))]); }catch(e){}
  return ac.state === "running";
}
async function storyGravar(desenhar, dur, som, acPronto, tam = null){        // v0.156.0: "tam", outro tamanho (o post do feed, 1080 × 1350)
  const comSom = !!som && (som.musica !== "nenhuma" || som.falas.length > 0) && !!storyTipoVideoSom();
  let ac = null, destino = null;
  if(comSom){ ac = acPronto || (typeof AudioContext === "function" ? new AudioContext() : null);
    if(ac && !(await storyAudioPronto(ac))){ try{ await ac.close(); }catch(e){} ac = null; } }        // sem o som liberado: grava sem som
  else if(acPronto){ try{ await acPronto.close(); }catch(e){} }
  const tipo = ac ? storyTipoVideoSom() : storyTipoVideo();
  if(!tipo) throw new ErroApi("Este navegador não grava vídeo. Use o Chrome, o Edge ou o Safari atualizado no computador.");
  const cv = document.createElement("canvas"); cv.width = tam?.[0] || SM.W; cv.height = tam?.[1] || SM.H;
  const stream = cv.captureStream(30), partes = [];
  if(ac){ destino = ac.createMediaStreamDestination(); destino.stream.getAudioTracks().forEach(t => stream.addTrack(t)); }
  const rec = new MediaRecorder(stream, {mimeType:tipo, videoBitsPerSecond:8000000, ...(ac ? {audioBitsPerSecond:128000} : {})});
  rec.ondataavailable = e => { if(e.data?.size) partes.push(e.data); };
  const parou = new Promise(ok => { rec.onstop = ok; });
  desenhar(cv, 0); rec.start(250);
  const t0 = ac ? storyAgendarSom(ac, destino, som) : 0, p0 = performance.now();
  const agora = () => ac ? ac.currentTime - t0 : (performance.now() - p0) / 1000;
  await new Promise(ok => { const passo = () => { const t = agora(); desenhar(cv, Math.max(0, t)); t < dur ? setTimeout(passo, 1000 / 30) : ok(); }; passo(); });
  rec.stop(); await parou; stream.getTracks().forEach(x => x.stop()); try{ await ac?.close(); }catch(e){}
  const b = new Blob(partes, {type:tipo.split(";")[0]}); b.comSom = !!ac;
  return b;
}

/* ---------------------------------------------------------------- v0.147.0: o reel animado (o roteiro da peça, sem gravar) */
/* Na peça de reel, o Radar monta o vídeo com o roteiro (o formato do Gerar com IA e do kit: "0–3 s — Fala: … | Na tela: …", o
   "Gancho:" e a "Chamada final:"): uma cena por linha, com o texto na tela animado, a fonte da informação conferida do número e a
   identificação legal; a música e a narração da fala de cada cena (cada cena dura o tempo da sua fala). Baixado, o vídeo vai pelo
   corretor de vídeo (abaixo) como um vídeo gravado: ele confere a fala com o roteiro e só então a peça segue para a aprovação. */
const REEL_CORES = ["marinho", "eletrico", "premium", "claro", "festivo"];
let REEL_ATIVO = null;
function reelCfgDe(p){
  const r = p.story && typeof p.story === "object" && p.story.reel && typeof p.story.reel === "object" ? p.story.reel : {};
  return {paleta:REEL_CORES.includes(r.paleta) ? r.paleta : "marinho", musica:STORY_MUSICAS[r.musica] ? r.musica : "corporativa",
    voz:STORY_VOZES[r.voz] ? r.voz : "feminina", ...(r.fotos && typeof r.fotos === "object" ? {fotos:{pessoa:reelId(r.fotos.pessoa), fundo:reelId(r.fotos.fundo)}} : {}),
    // v0.147.3: o fundo das cenas (só a cor, o quadro da pessoa ou outro quadro do vídeo) e quanto escurecer
    fundo:REEL_FUNDOS[r.fundo] ? r.fundo : reelId(r.fotos?.fundo) ? "quadro" : "cor", escurecer:REEL_ESCURECER[r.escurecer] ? r.escurecer : "forte",
    // v0.152.0 (Modelo B): o estilo (o Reel animado, cena a cena, ou um dos moldes da notícia), a animação do texto, as maiúsculas, a
    // duração (no molde; o Reel animado dura o roteiro) e o zoom lento da foto (no molde)
    estilo:storyMoldeNaNoticia(r.estilo) ? r.estilo : "reelanim", anim:SM.ANIM[r.anim] ? r.anim : "palavra", caps:r.caps === true,
    dur:REEL_DURS.includes(r.dur) ? r.dur : "auto", zoom:r.zoom !== false};
}
const REEL_DURS = [6, 8, 10, 12, 15];
const reelMoldes = () => STORY_GRUPOS.flatMap(([, ids]) => ids.filter(storyMoldeNaNoticia));
const REEL_FUNDOS = {cor:"Só a cor", pessoa:"O quadro da pessoa (o mesmo da foto)", quadro:"Outro quadro do vídeo"};
const REEL_ESCURECER = {forte:"Forte (o texto mais legível)", leve:"Leve", nao:"Não escurecer"};
const reelId = v => Number.isInteger(v) && v > 0 ? v : null;
const reelNum = t => String(t).replace(",", ".");
/* As cenas do roteiro (no máximo 12, mais a chamada final) */
/* v0.147.1: o roteiro em tabela (| 0 a 3 s | "Fala" | Texto na tela |), o formato dos roteiros da Pauta: cada "→" do texto na tela
   vira uma cena seguida (a fala dividida pelas frases, em ordem), "Tarja:" vira o texto da cena e "cartela final" vira a chamada final
   (com a última frase da fala) */
const reelTempoTab = /^(\d+(?:[.,]\d+)?)\s*(?:a|até|–|-)\s*(\d+(?:[.,]\d+)?)\s*s(?:eg(?:undos)?)?\.?$/i;
const reelTirarAspas = t => String(t || "").trim().replace(/^["“”']+/, "").replace(/["“”']+$/, "").trim();
const reelFrases = t => String(t || "").split(/(?<=[.!?…])\s+(?=["“]?[A-ZÀ-ÖØ-Þ0-9])/).map(x => x.trim()).filter(Boolean);
function reelLinhaTabela(l){
  if(!/^\|/.test(l)) return null;
  const cel = l.replace(/^\|/, "").replace(/\|\s*$/, "").split(/(?<!\\)\|/).map(c => c.trim());
  const m = reelTempoTab.exec(cel[0] || ""); if(!m) return null;
  const de = Number(reelNum(m[1])), ate = Number(reelNum(m[2]));
  const fala = reelTirarAspas(storySemMarcas(cel[1] || "")), telaTxt = storySemMarcas(cel.slice(2).join(" | "));
  const brutas = telaTxt.split(/\s*(?:→|->)\s*/).map(x => reelTirarAspas(x)).filter(Boolean);
  const tarjas = brutas.map(x => /^Tarja:/i.test(x)), telas = brutas.map(x => x.replace(/^Tarja:\s*/i, "").trim());
  const cta = telas.length > 0 && /^(?:cartela|tela)(?:\s+final)?\.?$/i.test(telas[telas.length - 1]); if(cta){ telas.pop(); tarjas.pop(); }
  const frases = reelFrases(fala), out = [];
  const falaCta = cta && (frases.length > 1 || !telas.length) ? frases.pop() : "";
  if(!telas.length && frases.length) telas.push(frases[0]);
  const total = Math.max(2, ate - de || 3) - (cta ? 3.5 : 0), n = frases.length, k = telas.length;
  telas.forEach((t, i) => out.push({tipo:"cena", tela:t, fala:frases.slice(Math.round(i * n / k), Math.round((i + 1) * n / k)).join(" "),
    seg:Math.min(15, Math.max(2, total / k)), ...(tarjas[i] ? {tarja:true} : {})}));
  if(cta) out.push({tipo:"cta", tela:falaCta || "Fale com a Artecon", fala:falaCta, seg:3.5});
  return out;
}
function reelCenas(roteiro, gancho){
  const linhas = String(roteiro || "").replace(/\r\n/g, "\n").split("\n").map(l => l.trim());
  const g = (linhas.map(l => /^Gancho:\s*(.+)$/i.exec(l)).find(Boolean)?.[1] || gancho || "").trim();
  const fim = (linhas.map(l => /^Chamada final:\s*(.+)$/i.exec(l)).find(Boolean)?.[1] || "").trim();
  const cenas = []; let tabela = false;
  for(const l of linhas){
    const t = reelLinhaTabela(l); if(t){ tabela = true; cenas.push(...t); continue; }
    const m = /^(\d+(?:[.,]\d+)?)\s*[–-]\s*(\d+(?:[.,]\d+)?)\s*s\s*[—–-]\s*Fala:\s*(.+?)(?:\s+\|\s*Na tela:\s*(.+))?$/i.exec(l); if(!m) continue;
    const de = Number(reelNum(m[1])), ate = Number(reelNum(m[2])), fala = storySemMarcas(m[3]).trim(), tela = storySemMarcas(m[4] || "").trim();
    cenas.push({tipo:"cena", tela:tela || fala, fala, seg:Math.min(15, Math.max(2, ate - de || 3))});
  }
  if(cenas.length && tabela){ if(cenas[0].tipo === "cena") cenas[0].tipo = "gancho"; }        // na tabela, a 1ª linha é o gancho, com o próprio texto
  else if(cenas.length && g){ cenas[0].tipo = "gancho"; cenas[0].tela = storySemMarcas(g).trim(); }
  const lista = cenas.slice(0, 12);
  if(fim && !lista.some(c => c.tipo === "cta")) lista.push({tipo:"cta", tela:storySemMarcas(fim).trim(), fala:storySemMarcas(fim).trim(), seg:3.5});
  return lista;
}
/* A fonte do número da cena: a 1ª informação conferida com o mesmo número */
function reelFonte(c, conferidas){
  const n = (String(c.tela).match(/\d[\d.,\/]*%?/) || [])[0]; if(!n) return "";
  const dig = storySoDigitos(n), x = conferidas.find(k => String(k.informacao || "").includes(n) || (dig.length >= 2 && storySoDigitos(k.informacao).includes(dig)));
  return x?.fonte ? storyCortar(x.fonte, 60) : "";
}
/* O plano do vídeo: as cenas com p0/p1 (a fração da duração), a duração e as falas (com a narração: cada cena dura a fala + 0,6 s) */
function reelPlano(cfg, cenas, bufs){
  const durs = cenas.map((c, i) => bufs?.[i] ? Math.max(c.tipo === "cta" ? 3.2 : 2.2, bufs[i].duration + 0.6) : c.seg);
  const D = durs.reduce((a, b) => a + b, 0) || 1; let acc = 0; const falas = [];
  // v0.152.0: o texto da tela em maiúsculas, se escolhido (a conferência do texto que coube mede já em maiúsculas)
  const cs = cenas.map((c, i) => { const p0 = acc / D; if(bufs?.[i]) falas.push({buf:bufs[i], inicio:acc + 0.25}); acc += durs[i];
    return {...c, ...(cfg.caps ? {tela:String(c.tela).toLocaleUpperCase("pt-BR")} : {}), p0, p1:acc / D}; });
  return {paleta:cfg.paleta, anim:SM.ANIM[cfg.anim] ? cfg.anim : "palavra", cenas:cs, D, som:{musica:cfg.musica, falas, dur:D + 0.4}};
}
/* "o": o que muda só numa amostra (a animação, as cores, o fundo e o escurecer de cada miniatura da galeria) */
function desenharReel(canvas, pl, t, o = {}){
  const cx = canvas.getContext("2d"), k = canvas.width / SM.W;
  cx.setTransform(k, 0, 0, k, 0, 0); cx.globalAlpha = 1; cx.shadowBlur = 0; cx.shadowColor = "transparent"; cx.textBaseline = "top"; cx.textAlign = "left";
  try{ cx.letterSpacing = "0px"; }catch(e){}
  cx.clearRect(0, 0, SM.W, SM.H);
  Object.assign(SM.C, {legal:storyLegal()});
  const img = REEL_ATIVO?.img || {};                                  // v0.147.2: a foto da pessoa (em moldura) e a de fundo
  const fundo = o.fundo ? (o.fundo === "pessoa" ? img.foto : o.fundo === "quadro" ? img.quadro : null) : img.fundo;
  SM.IMG.reelPessoa = img.pessoa || undefined; SM.IMGF.reelPessoa = img.pessoaF || undefined; SM.IMG.reelFundo = fundo || undefined;
  const paleta = o.paleta || pl.paleta, anim = o.anim || pl.anim || "palavra";
  const R = {cx, t, d:{paleta, anim, dur:pl.D, cenas:pl.cenas, legal:true, escurecer:o.escurecer || REEL_ATIVO?.cfg?.escurecer || "forte"}, P:SM.PAL[paleta] || SM.PAL.marinho, A:anim, dur:pl.D, boxes:[], cortes:[], fim:0};
  if(!pl.cenas.length){ cx.fillStyle = R.P.bg1; cx.fillRect(0, 0, SM.W, SM.H); cx.fillStyle = R.P.sec; cx.font = '600 40px Montserrat, "DM Sans", Arial, sans-serif';
    cx.fillText("O reel animado aparece aqui", 90, 900); cx.fillText("quando o roteiro tiver as cenas.", 90, 956); return R; }
  try{ SM.REEL.draw(R); }catch(e){ R.erro = String(e?.message || e); }
  return R;
}
/* v0.152.0 (Modelo B, a demonstração aprovada): o reel da peça em quatro seções, uma aberta de cada vez — 1. Roteiro (o gancho e o roteiro
   da peça, com o Gerar com IA), 2. Visual (o estilo: o Reel animado ou um dos moldes da notícia; a animação do texto, as cores, o fundo e
   o escurecer ou o zoom, a duração e as maiúsculas, cada opção com a sua miniatura), 3. Som (a música e a narração, com a amostra) e
   4. Foto e conferências —, com a prévia fixa ao lado e o card “Vídeo e agenda”. "campos": o HTML do gancho e do roteiro da peça (os
   mesmos campos do formulário, só mudam de lugar). */
const REEL_SECOES = ["Roteiro", "Visual", "Som", "Foto e conferências"];
const REEL_MUSICA_USO = {nenhuma:"Só a narração", calma:"Piano suave, 68 batidas", corporativa:"Neutra, para avisos e prazos", animada:"Mais rápida, para dicas",
  festiva:"Com sinos, para datas comemorativas"};
const REEL_VOZ_USO = {nenhuma:"Só o texto na tela e a música", feminina:"Voz neural do Azure, em português", masculina:"Voz neural do Azure, em português"};
function reelEstilo(){
  if(document.getElementById("reel-estilo")) return;
  const s = document.createElement("style"); s.id = "reel-estilo";
  s.textContent = `.reel-b{display:flex;flex-wrap:wrap;gap:18px;align-items:flex-start;margin-top:8px}
  .reel-b-esq{flex:999 1 520px;min-width:0;display:flex;flex-direction:column;gap:10px}
  .reel-b-dir{flex:1 1 260px;min-width:0;display:flex;flex-direction:column;gap:12px;position:sticky;top:12px}
  .reel-secao{border:1px solid var(--linha);border-radius:10px;background:#fff;min-width:0}.reel-secao[open]{border-color:#569DCC}
  .reel-secao>summary{display:flex;gap:12px;align-items:center;padding:12px 14px;cursor:pointer;list-style:none}.reel-secao>summary::-webkit-details-marker{display:none}
  .reel-bola{width:28px;height:28px;flex:none;border-radius:50%;display:grid;place-items:center;font-weight:700;font-size:.85rem;background:#DEDEDE;color:#4F4C4D}
  .reel-secao[open] .reel-bola{background:var(--marinho);color:#fff}.reel-bola.feito,.reel-secao[open] .reel-bola.feito{background:#1E7B4A;color:#fff}
  .reel-titulo{flex:1;min-width:0}.reel-nome{display:block;font-weight:700;color:var(--marinho);font-size:1.02rem}.reel-titulo .sub{display:block;margin:0}
  .reel-acao{font-weight:700;color:#2F6FA3;font-size:.88rem;white-space:nowrap}.reel-secao[open] .reel-acao .fechado,.reel-secao:not([open]) .reel-acao .aberto{display:none}
  .reel-corpo{padding:0 14px 14px;display:flex;flex-direction:column;gap:12px;min-width:0}.reel-corpo>label{margin-bottom:-8px}
  .reel-grupo{border:1px solid var(--linha);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:6px;min-width:0}.reel-grupo[hidden]{display:none}
  .reel-rot{margin:0;font-weight:700;color:var(--marinho)}.reel-rot .sub{font-weight:400}
  .reel-galeria{grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:6px;margin:2px 0}.reel-galeria.alta{max-height:340px;overflow-y:auto}
  .reel-galeria button{border-width:1px;font-weight:600}.reel-galeria button[aria-pressed=true]{border:2px solid var(--marinho);background:#E8F1F9}
  .reel-galeria button:disabled{opacity:.4;cursor:default}
  .reel-chips button{border-radius:999px;border:1px solid #C9D2DC;background:#fff;min-height:34px;padding:0 12px;cursor:pointer;color:#4F4C4D;font:inherit}
  .reel-chips button[aria-pressed=true]{border:2px solid var(--marinho);color:var(--marinho);font-weight:700;background:#E8F1F9}.reel-chips button:disabled{opacity:.45;cursor:default}
  .reel-sons{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}
  .reel-som{border:1px solid var(--linha);border-radius:8px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;background:#fff}
  .reel-som.on{border:2px solid var(--marinho);background:#E8F1F9}
  .reel-som>button:first-child{background:none;border:0;padding:0;text-align:left;cursor:pointer;color:var(--marinho);font:inherit;display:flex;flex-direction:column;gap:2px}
  .reel-som>button:first-child .sub{margin:0;font-size:.8rem}.reel-som>button:first-child:disabled{cursor:default}
  .reel-ouvir{align-self:flex-start;border:1px solid #2F6FA3;color:#2F6FA3;background:#fff;border-radius:999px;padding:3px 10px;font:600 .8rem inherit;cursor:pointer}
  .reel-cartao{border:1px solid var(--linha);border-radius:10px;background:#fff;padding:12px;display:flex;flex-direction:column;gap:8px;min-width:0}
  .reel-cartao.pronto{border:2px solid #1E7B4A}.reel-previa{align-items:center}.reel-previa .story-tela{max-width:230px}
  .reel-pv-nome{margin:0;font-weight:700;color:var(--marinho);text-align:center}.reel-baixar{width:100%;min-height:44px;white-space:normal;height:auto;padding:8px 12px}
  .reel-progresso{font-size:.8rem;font-weight:700;color:var(--marinho);background:#E8F1F9;border-radius:999px;padding:2px 10px;margin-left:8px;vertical-align:middle}
  @media (max-width:860px){.reel-b-dir{position:static;order:-1}}`;
  document.head.appendChild(s);
}
function blocoReelAnimado(p, travada, campos = {}){
  storyEstilo(); reelEstilo();
  const cfg = reelCfgDe(p), des = travada ? " disabled" : "", salvo = p.story?.reel ? JSON.stringify({reel:cfg}) : "";
  const abre = reelCenas(p.roteiro, p.chamada).length >= 2 ? 2 : 1, moldes = reelMoldes();
  const secao = (n, corpo) => `<details class="reel-secao" id="reel-secao-${n}" name="reel-secoes"${n === abre ? " open" : ""}>
    <summary><span class="reel-bola" id="reel-bola-${n}" aria-hidden="true">${n}</span><span class="reel-titulo"><span class="reel-nome">${n}. ${REEL_SECOES[n - 1]}</span>
      <span class="sub" id="reel-resumo-${n}"></span></span><span class="reel-acao"><span class="fechado" id="reel-acao-${n}">Abrir</span><span class="aberto">Fechar</span></span></summary>
    <div class="reel-corpo">${corpo}</div></details>`;
  const escolha = (campo, valor, rotulo, mini = "", titulo = "") => `<button type="button" data-acao="reel-escolher" data-campo="${campo}" data-valor="${h(String(valor))}"
    aria-pressed="false"${titulo ? ` title="${h(titulo)}"` : ""}${des}>${mini}${h(rotulo)}</button>`;
  const mini = (campo, valor) => `<canvas width="135" height="240" data-reel-mini="${campo}" data-valor="${h(String(valor))}" aria-hidden="true"></canvas>`;
  const galeria = (campo, ops, classe = "") => `<div class="story-galeria reel-galeria${classe}" id="reel-galeria-${campo}">${ops.map(([k, n, t]) => escolha(campo, k, n, mini(campo, k), t)).join("")}</div>`;
  const cartaoSom = (campo, k, nome, uso) => `<div class="reel-som">${escolha(campo, k, "", `<b>${h(nome)}</b><span class="sub">${h(uso)}</span>`)}
    ${k === "nenhuma" ? "" : `<button class="reel-ouvir" type="button" data-acao="reel-amostra" data-tipo="${campo}" data-valor="${k}">▶ Ouvir amostra</button>`}</div>`;
  const roteiro = `${campos.gancho || ""}${campos.roteiro || ""}
    <p class="sub" id="reel-cenas-info" role="status" style="margin:0"></p>
    ${travada ? "" : `<div class="acoes" style="margin:0"><button class="btn verde" type="button" data-acao="peca-ia">Gerar com IA a partir do título e do assunto</button></div>
      <p class="sub" style="margin:0">A sugestão aparece em “Gerar com IA” (acima), com o que falta conferir; “Usar a sugestão” traz o roteiro para cá. Sem IA: uma cena por linha,
        como “0–3 s — Fala: … | Na tela: …”, ou a tabela | Tempo | Fala | Texto na tela |.</p>`}`;
  const visual = `<div class="reel-grupo"><p class="reel-rot">Estilo do reel <span class="sub">(${moldes.length + 1} opções; cada miniatura é a amostra, e a prévia ao lado toca a animação)</span></p>
      ${galeria("estilo", [["reelanim", "Reel animado", "Cena a cena, com o roteiro"], ...moldes.map(id => [id, SM.M[id].nome, SM.M[id].uso || ""])], " alta")}
      <p class="sub" id="reel-estilo-uso" style="margin:0"></p></div>
    <div class="reel-grupo"><p class="reel-rot">Animação do texto <span class="sub">(as amostras se mexem)</span></p>
      <div class="story-galeria reel-galeria" id="reel-galeria-anim">${Object.entries(SM.ANIM).map(([k, n]) =>
        escolha("anim", k, n, `<canvas width="90" height="160" data-reel-anim="${k}" aria-hidden="true"></canvas>`)).join("")}</div>${storyNotaMovimento()}</div>
    <div class="reel-grupo"><p class="reel-rot">Cores</p>${galeria("paleta", Object.entries(SM.PAL).map(([k, x]) => [k, x.nome, x.uso || ""]))}</div>
    <div class="reel-grupo" id="reel-grupo-fundo"><p class="reel-rot">Fundo das cenas</p>
      ${galeria("fundo", [["cor", "Só a cor", "O fundo na cor escolhida"], ["pessoa", "Quadro da pessoa", "O mesmo quadro da foto da pessoa, com zoom lento"],
        ["quadro", "Outro quadro", "Outro quadro do vídeo, com zoom lento"]])}
      <div id="reel-grupo-escurecer"><p class="reel-rot" style="margin-top:4px">Escurecer o fundo</p>
        ${galeria("escurecer", [["forte", "Forte", "O texto mais legível"], ["leve", "Leve"], ["nao", "Não escurecer"]])}</div>
      <p class="sub" style="margin:0">A foto da pessoa e o outro quadro saem do vídeo dela (4. Foto e conferências).</p></div>
    <div class="reel-grupo" id="reel-grupo-zoom" hidden><p class="reel-rot">Foto do molde</p>
      ${galeria("zoom", [["1", "Com zoom lento", "A foto se aproxima devagar"], ["0", "Sem zoom", "A foto parada"]])}</div>
    <div class="reel-grupo"><p class="reel-rot">Duração</p>
      <div class="acoes reel-chips" style="margin:0">${[["auto", "Pelo roteiro"], ...REEL_DURS.map(d => [d, d + " s"])].map(([k, n]) =>
        `<button type="button" data-acao="reel-escolher" data-campo="dur" data-valor="${k}" aria-pressed="false"${k === "auto" ? ` id="reel-dur-auto"` : ""}${des}>${n}</button>`).join("")}</div>
      <p class="sub" id="reel-dur-nota" style="margin:0"></p></div>
    <label class="check"><input type="checkbox" id="reel-caps" data-reel-campo="caps"${cfg.caps ? " checked" : ""}${des}> Texto em letras maiúsculas</label>`;
  const som = `<div class="reel-grupo"><p class="reel-rot">Música <span class="sub">(feita no navegador; ouça a amostra de cada uma)</span></p>
      <div class="reel-sons" id="reel-musicas">${Object.entries(STORY_MUSICAS).map(([k, n]) => cartaoSom("musica", k, n, REEL_MUSICA_USO[k])).join("")}</div></div>
    <div class="reel-grupo"><p class="reel-rot">Narração <span class="sub">(no Reel animado, a fala de cada cena, e cada cena dura o tempo da fala; no molde, o título e o apoio)</span></p>
      <div class="reel-sons" id="reel-vozes">${Object.entries(STORY_VOZES).map(([k, n]) => cartaoSom("voz", k, n, REEL_VOZ_USO[k])).join("")}</div>
      <p class="sub" style="margin:0">A narração usa a voz neural do Azure (Microsoft): só o texto das falas sai do Radar para virar áudio. A amostra lê a fala da 1ª cena.</p></div>`;
  const foto = `${travada ? "" : `<div class="reel-grupo" id="reel-quadro">
      <p class="reel-rot">Foto do vídeo <span class="sub">(opcional)</span></p>
      <label for="reel-video-arquivo" style="margin:0">Escolha o vídeo da pessoa (do computador ou do celular), pause no momento certo e use o quadro: como foto da pessoa
        (numa moldura, no gancho e na cena da tarja) ou como fundo das cenas. Sem IA no rosto.</label>
      <input type="file" id="reel-video-arquivo" accept="video/*" style="max-width:100%;width:100%">
      <div class="acoes" style="margin:0"><button class="btn peq sec" type="button" data-acao="reel-video-corretor">Usar o vídeo enviado ao Corretor de vídeo</button></div>
      <label for="reel-foto-arquivo" style="margin:0">Ou envie uma foto (um print do vídeo tirado no celular, em JPG ou PNG)</label>
      <input type="file" id="reel-foto-arquivo" accept="image/jpeg,image/png,image/webp" style="max-width:100%;width:100%">
      <div class="aviso erro" id="reel-video-erro" role="alert" hidden></div>
      <video id="reel-video-ver" controls playsinline muted preload="metadata" hidden style="max-width:100%;max-height:340px;margin:8px 0;border-radius:8px"></video>
      <img id="reel-foto-ver" alt="A foto escolhida" hidden style="max-width:100%;max-height:340px;margin:8px 0;border-radius:8px">
      <div class="acoes" style="margin:0"><button class="btn peq" type="button" data-acao="reel-quadro-pessoa">Usar este quadro: foto da pessoa</button>
        <button class="btn peq sec" type="button" data-acao="reel-quadro-fundo">Usar este quadro: fundo</button>
        <button class="btn peq sec" type="button" data-acao="reel-quadro-tirar">Tirar a foto da pessoa</button></div>
      <p class="sub" id="reel-quadro-info" style="margin:0"></p>
      <p class="sub" style="margin:0">O vídeo fica só no seu navegador: só a imagem do quadro é guardada na peça (pelo Salvar).</p></div>`}
    <div class="reel-grupo"><p class="reel-rot">Conferências</p><ul class="story-confs" id="reel-confs" aria-live="polite" style="margin:0"></ul></div>`;
  return `<section class="story-estudio" id="reel-animado" data-peca="${p.id}">
    <h3>Reel animado (sem gravar)<span class="reel-progresso" id="reel-progresso"></span></h3>
    <p class="sub">O Radar monta o reel com o roteiro: cena a cena (o Reel animado) ou num dos moldes da notícia, com a fonte do número, a identificação legal, a música e,
      se quiser, a narração por uma voz neural. Baixe o vídeo (1080 × 1920) e, para a agenda publicar, envie o arquivo no corretor de vídeo (abaixo), como um vídeo gravado.</p>
    <textarea name="story" id="reel-dados" hidden${des}>${h(salvo)}</textarea>
    <div class="reel-b"><div class="reel-b-esq">${secao(1, roteiro)}${secao(2, visual)}${secao(3, som)}${secao(4, foto)}</div>
      <div class="reel-b-dir">
        <div class="reel-cartao reel-previa"><p class="reel-rot">Prévia: muda a cada escolha</p>
          <div class="story-tela"><canvas width="540" height="960" id="reel-canvas" role="img" aria-label="Prévia do reel animado"></canvas></div>
          <div class="acoes" style="justify-content:center;margin:0"><button class="btn peq sec" type="button" data-acao="reel-repetir">↻ Repetir</button>
            <button class="btn peq sec" type="button" data-acao="reel-tocar">▶ Com som</button></div>
          <p class="reel-pv-nome" id="reel-pv-nome"></p><p class="sub" id="reel-pv-som" style="margin:0;text-align:center"></p></div>
        <div class="reel-cartao" id="reel-publicar"><p class="reel-rot" style="font-size:1.05rem">Vídeo e agenda</p>
          <button class="btn verde reel-baixar" type="button" data-acao="reel-video">Baixar o vídeo do reel (1080 × 1920)</button>
          <span class="sub" id="reel-andamento" role="status" aria-live="polite"></span>
          <p class="sub" style="margin:0">Para a agenda publicar, envie o arquivo no corretor de vídeo (abaixo): ele confere a fala com o roteiro, como num vídeo gravado.</p>
          <div id="reel-depois" hidden><p style="margin:0;color:#1E7B4A;font-weight:700">Vídeo baixado.</p>
            <div class="acoes" style="margin:4px 0 0"><button class="btn peq" type="button" data-acao="ir" data-alvo="#video-reel">Ir ao corretor de vídeo</button></div></div></div>
      </div></div></section>`;
}
/* O que está na tela agora: o roteiro e o gancho do formulário, as informações conferidas das linhas e as escolhas */
function reelDaTela(){
  const f = $("form[data-form=peca]"), a = REEL_ATIVO; if(!f || !a) return null;
  const conferidas = [...f.querySelectorAll("#peca-conferidas .conf-linha")].map(l => ({informacao:(l.querySelector("[name=conf-informacao]")?.value || "").trim(),
    fonte:(l.querySelector("[name=conf-fonte]")?.value || "").trim()})).filter(c => c.informacao);
  const cenas = reelCenas(f.elements.roteiro?.value, f.elements.chamada?.value).map(c => ({...c, fonte:reelFonte(c, conferidas)}));
  return {f, cfg:a.cfg, cenas, conferidas, ctx:a.ctx || {}, gancho:(f.elements.chamada?.value || "").trim()};
}
function conferirReel(x){
  const out = [], pl = reelPlano(x.cfg, x.cenas, null);
  if(!x.cenas.length) return [["err", "Cenas", "O roteiro não tem cenas no formato “0–3 s — Fala: … | Na tela: …” (o do Gerar com IA). Gere com IA ou escreva assim."]];
  out.push(["ok", "Cenas", `${x.cenas.length} cena(s)${x.cenas.some(c => c.tipo === "cta") ? ", com a chamada final" : ""}; sem narração, ${pl.D.toFixed(1).replace(".", ",")} s.`]);
  const R = desenharReel(document.createElement("canvas"), pl, pl.D + 1);
  if(R.erro) out.push(["err", "Desenho", "O reel não conseguiu desenhar: " + R.erro]);
  const cortes = [...new Set(R.cortes)];
  out.push(cortes.length ? ["err", "Texto que coube", `Encurte o texto na tela: ${cortes.join(", ")}.`] : ["ok", "Texto que coube", "O texto de todas as cenas coube."]);
  const legal = storyLegal(), falta = typeof faltaIdentificacao === "function" ? faltaIdentificacao() : [];
  out.push(falta.length || !legal ? ["err", "Identificação legal", `Falta ${falta.join(" e ") || "a identificação"} em Configurações → Assinatura (o administrador preenche).`]
    : ["ok", "Identificação legal", legal + " (em toda cena)."]);
  const fonte = x.conferidas.map(c => `${c.informacao} ${c.fonte}`).join(" "), fonteDig = storySoDigitos(fonte);
  // v0.147.1: o CRC (o da tarja e o da identificação legal) não é um número a conferir
  const textos = x.cenas.map(c => c.tela + " " + (x.cfg.voz !== "nenhuma" ? c.fala : "")).join("\n")
    .split(legal || "\u0000").join(" ").replace(/CRC[\s-]*[A-Z]{2}[\s:nº°.-]*[\w./-]*\d[\w./-]*/gi, " ");
  const semFonte = [...new Set(storyNumeros(textos))].filter(n => !fonte.includes(n) && !(storySoDigitos(n).length >= 2 && fonteDig.includes(storySoDigitos(n))));
  out.push(semFonte.length ? ["err", "Números conferidos", `Sem fonte nas Informações conferidas da peça: ${semFonte.join(", ")}. Acrescente a informação com a fonte oficial ou tire o número.`]
    : ["ok", "Números conferidos", storyNumeros(textos).length ? "Todo número do reel está nas Informações conferidas." : "O reel não tem número."]);
  const termo = textos.match(SM.TERMOS);
  if(termo) out.push(["warn", "Publicidade contábil", `“${termo[0]}”: confira o contexto (a conferência da peça trava oferta e promessa).`]);
  if(x.cfg.voz !== "nenhuma"){
    const longa = x.cenas.findIndex(c => c.fala.length > 400), total = x.cenas.reduce((s, c) => s + c.fala.length, 0);
    out.push(longa >= 0 ? ["err", "Narração", `A fala da cena ${longa + 1} passa de 400 caracteres: divida a cena.`]
      : total > 3000 ? ["err", "Narração", "As falas passam de 3.000 caracteres: encurte o roteiro."]
      : ["ok", "Narração", `${STORY_VOZES[x.cfg.voz]}: ${total.toLocaleString("pt-BR")} caracteres; cada cena dura o tempo da fala.`]);
  }
  // v0.147.2: com a foto da pessoa, quem aparece marcado e com o termo de uso de imagem valendo no dia da peça (como no Story)
  if(x.cfg.fotos?.pessoa) out.push(!(x.ctx?.pessoas || []).length ? ["err", "Termo de imagem", "Marque em “Quem aparece” quem está na foto (e salve): só aparece quem tem o termo de uso de imagem valendo."]
    : x.ctx.termoFalha ? ["err", "Termo de imagem", "O termo de uso de imagem de alguém marcado não vale no dia da peça: confira em Pauta → Pessoas e termos."]
    : ["ok", "Termo de imagem", "A foto da pessoa vai no gancho e na cena da tarja; as pessoas marcadas têm o termo valendo no dia da peça."]);
  else if(x.cenas.some(c => c.tarja)) out.push(["warn", "Foto da pessoa", "O roteiro tem a tarja de uma pessoa: tire a foto dela de um quadro do vídeo (“Foto do vídeo”); ela aparece no gancho e na cena da tarja."]);
  if(x.cfg.fundo === "quadro" && !x.cfg.fotos?.fundo) out.push(["warn", "Fundo", "Escolha “Usar este quadro: fundo” num momento do vídeo (até lá, o fundo é só a cor)."]);
  if(pl.D > 90 && x.cfg.voz === "nenhuma") out.push(["warn", "Duração", "Passa de 90 s: o Facebook não publica reel assim (o Instagram, sim)."]);
  return out;
}
/* v0.152.0: um dos moldes da notícia como reel — o gancho (a 1ª cena) como título, a 2ª cena como apoio, a fonte do número como nota, sem o
   botão desenhado; a foto da pessoa (o quadro do vídeo) no molde com pessoa e o quadro de fundo (ou o da pessoa) no molde com foto de fundo. */
function reelMoldeStory(cfg, x){
  const m = SM.M[storyMoldeNaNoticia(cfg.estilo) ? cfg.estilo : "noticias"], cs = x?.cenas || [];
  const titulo = String(cs[0]?.tela || x?.gancho || "").trim(), apoio = String(cs.find((c, i) => i > 0 && c.tipo === "cena")?.tela || "").trim();
  const pessoa = reelId(cfg.fotos?.pessoa), fundo = reelId(cfg.fotos?.fundo) || pessoa;
  const base = estiloDaNoticia({molde:m.id, paleta:cfg.paleta, caps:cfg.caps}).d;
  const d = storyDados(m, {...base, titulo, apoio, nota:cs.find(c => c.fonte)?.fonte || "", paleta:cfg.paleta, caps:cfg.caps, anim:cfg.anim,
    dur:cfg.dur === "auto" ? m.padrao.dur : cfg.dur, musica:cfg.musica, voz:cfg.voz, ...(m.campos.includes("zoom") ? {zoom:cfg.zoom} : {}),
    ...(storyUsaPessoa(m) ? {pessoa:pessoa ? "pessoa1" : "nenhuma"} : {})}, false);
  return {molde:m.id, d, fotos:{pessoa:storyUsaPessoa(m) ? pessoa : null, fundo:storyUsaFundo(m) ? fundo : null}, titulo, apoio};
}
/* as conferências do molde: as do Story (o texto que coube, a zona segura, a identificação legal, os números com fonte, o som), mais o
   tamanho do gancho e do apoio (o molde corta em 140 e 220 caracteres) e o termo de imagem com a foto da pessoa */
function conferirReelMolde(x, st){
  const confs = conferirStory(st, {conferidas:x.conferidas, pessoas:x.ctx?.pessoas, termoFalha:x.ctx?.termoFalha}), antes = [];
  if(!x.cenas.length) antes.push(["err", "Cenas", "O roteiro não tem cenas no formato “0–3 s — Fala: … | Na tela: …” (o do Gerar com IA): o molde usa o gancho como título e a 2ª cena como apoio."]);
  if(st.titulo.length > STORY_CAMPOS.titulo.max) antes.push(["err", "Texto que coube", `O gancho passa de ${STORY_CAMPOS.titulo.max} caracteres no molde (sairia cortado): encurte o texto da 1ª cena.`]);
  if(st.apoio.length > STORY_CAMPOS.apoio.max) antes.push(["err", "Texto que coube", `A 2ª cena passa de ${STORY_CAMPOS.apoio.max} caracteres no molde (sairia cortada): encurte o texto dela.`]);
  const pessoa = reelId(x.cfg.fotos?.pessoa), usa = pessoa && (st.fotos.pessoa === pessoa || st.fotos.fundo === pessoa);
  if(usa && !confs.some(c => c[1] === "Termo de imagem")) confs.push(!(x.ctx?.pessoas || []).length
    ? ["err", "Termo de imagem", "Marque em “Quem aparece” quem está na foto (e salve): só aparece quem tem o termo de uso de imagem valendo."]
    : x.ctx.termoFalha ? ["err", "Termo de imagem", "O termo de uso de imagem de alguém marcado não vale no dia da peça: confira em Pauta → Pessoas e termos."]
    : ["ok", "Termo de imagem", "As pessoas marcadas têm o termo valendo no dia da peça."]);
  if(x.cfg.voz !== "nenhuma") confs.push(["warn", "Narração no molde", "No molde, a narração lê o título e o apoio (não a fala de cada cena). Para a agenda publicar, o corretor de vídeo confere a fala com o roteiro: no Reel animado, a narração é a do roteiro."]);
  return [...antes, ...confs];
}
const reelEhMolde = a => !!a && a.cfg.estilo !== "reelanim";
const reelSeg = v => (Math.round(v * 10) / 10).toLocaleString("pt-BR");
function reelAtualizar(gravar = true){
  const a = REEL_ATIVO, x = reelDaTela(); if(!a || !x) return;
  if(gravar){ const c = $("#reel-dados"), novo = JSON.stringify({reel:a.cfg}); if(c && !c.disabled && c.value !== novo) c.value = novo; }
  a.x = x; a.plano = a.planoSom && a.planoSom.chave === JSON.stringify([x.cenas, a.cfg]) ? a.planoSom : reelPlano(a.cfg, x.cenas, null);
  a.st = reelEhMolde(a) ? reelMoldeStory(a.cfg, x) : null;
  const confs = a.st ? conferirReelMolde(x, a.st) : conferirReel(x), ic = {ok:"✓", warn:"!", err:"×"}, ul = $("#reel-confs");
  if(ul) ul.innerHTML = confs.map(([s, t, y]) => `<li class="${s}"><i aria-hidden="true">${ic[s]}</i><div><b>${h(t)}</b> <span>${h(y)}</span></div></li>`).join("");
  a.erros = confs.filter(c => c[0] === "err").length;
  reelResumo(confs);
}
/* o resumo de cada seção (a bola fica verde quando a seção está pronta), "x de 4 prontos" e o nome da prévia */
function reelResumo(confs){
  const a = REEL_ATIVO, x = a?.x; if(!a || !x) return;
  const cfg = a.cfg, molde = reelEhMolde(a), nome = molde ? SM.M[cfg.estilo].nome : "Reel animado", pal = (SM.PAL[cfg.paleta] || SM.PAL.marinho).nome;
  const anim = SM.ANIM[cfg.anim] || "", voz = cfg.voz !== "nenhuma", ok = confs.filter(c => c[0] === "ok").length, erros = a.erros;
  const durTxt = molde ? `${a.st.d.dur} s${voz ? " (ou o tempo da fala)" : ""}` : voz ? "cada cena no tempo da fala" : `${reelSeg(a.plano.D)} s, pelo roteiro`;
  const gancho = x.cenas[0]?.tela || "", cta = x.cenas.some(c => c.tipo === "cta");
  const secs = [
    [x.cenas.length >= 2, x.cenas.length >= 2 ? `${x.cenas.length} cenas${gancho ? ` · gancho “${storyCortar(gancho, 60)}”` : ""}` : "Escreva ao menos duas cenas (ou gere com IA)"],
    [true, `${nome} · ${pal} · ${anim}${molde ? "" : " · fundo: " + {cor:"só a cor", pessoa:"quadro da pessoa", quadro:"outro quadro"}[cfg.fundo]}`],
    [true, `Música ${STORY_MUSICAS[cfg.musica].toLowerCase()} · ${STORY_VOZES[cfg.voz]}`],
    [!erros, `${cfg.fotos?.pessoa ? "Com a foto da pessoa" : "Sem foto da pessoa"} · ${ok} de ${confs.length} conferências em ✓${erros ? ` · ${erros} em vermelho` : ""}`]];
  secs.forEach(([feito, resumo], i) => { const n = i + 1, b = $(`#reel-bola-${n}`);
    const r = $(`#reel-resumo-${n}`); if(r) r.textContent = resumo;
    if(b){ b.classList.toggle("feito", feito); b.textContent = feito ? "✓" : String(n); }
    const ac = $(`#reel-acao-${n}`); if(ac) ac.textContent = feito ? "Ajustar" : "Abrir"; });
  const feitos = secs.filter(s => s[0]).length, set = (sel, t) => { const el = $(sel); if(el) el.textContent = t; };
  set("#reel-progresso", `${feitos} de 4 prontos`);
  $("#reel-publicar")?.classList.toggle("pronto", feitos === 4);
  set("#reel-pv-nome", `${nome} · ${pal} · ${durTxt}`);
  set("#reel-pv-som", `Música: ${STORY_MUSICAS[cfg.musica].toLowerCase()} · ${STORY_VOZES[cfg.voz]} · ${anim}. Com som, a prévia toca a música e a narração.`);
  set("#reel-cenas-info", x.cenas.length ? `${x.cenas.length} cena(s) reconhecida(s)${cta ? ", com a chamada final" : ""}. A prévia ao lado já usa o roteiro como está.`
    : "Nenhuma cena reconhecida ainda.");
  set("#reel-estilo-uso", molde ? `${nome}: ${String(SM.M[cfg.estilo].uso || "").replace(/\.+$/, "")}. Usa o gancho como título e a 2ª cena como apoio.`
    : "Reel animado: uma cena por linha do roteiro, com o texto da tela animado, a fonte do número e a identificação legal.");
  set("#reel-dur-nota", molde ? `O vídeo terá ${a.st.d.dur} s${voz ? "; com narração, dura o que a fala pedir" : ""}.`
    : `No Reel animado, cada cena dura o tempo do roteiro${voz ? " ou da fala narrada, o que for maior" : ""}: agora, ${durTxt}.`);
}
/* as escolhas marcadas (aria-pressed), os grupos que valem para o estilo (o fundo e o escurecer no Reel animado; o zoom no molde que tem
   foto) e a duração (o Reel animado dura o roteiro: só “Pelo roteiro”) */
function reelMarcar(){
  const a = REEL_ATIVO, box = $("#reel-animado"); if(!a || !box) return;
  const cfg = a.cfg, molde = reelEhMolde(a), m = SM.M[cfg.estilo];
  for(const b of box.querySelectorAll("[data-acao=reel-escolher]")){
    const k = b.dataset.campo, v = b.dataset.valor;
    const sim = k === "zoom" ? v === (cfg.zoom ? "1" : "0") : k === "dur" && !molde ? v === "auto" : String(cfg[k]) === v;
    b.setAttribute("aria-pressed", String(sim));
    if(k === "dur") b.disabled = !!a.travada || (!molde && v !== "auto");
  }
  for(const s of box.querySelectorAll(".reel-som")) s.classList.toggle("on", !!s.querySelector("[aria-pressed=true]"));
  const auto = $("#reel-dur-auto"); if(auto) auto.textContent = molde ? "O do molde" : "Pelo roteiro";
  const g = (id, esconder) => { const el = $(id); if(el) el.hidden = esconder; };
  g("#reel-grupo-fundo", molde); g("#reel-grupo-escurecer", molde || cfg.fundo === "cor"); g("#reel-grupo-zoom", !molde || !m?.campos.includes("zoom"));
  const caps = $("#reel-caps"); if(caps) caps.checked = !!cfg.caps;
}
/* as miniaturas das galerias (o estilo, as cores, o fundo, o escurecer e o zoom), refeitas depois de cada mudança (sem pressa) */
function reelMinisDepois(){ const a = REEL_ATIVO; if(!a) return; clearTimeout(a.relMini); a.relMini = setTimeout(reelMinis, 300); }
function reelMinis(){
  const a = REEL_ATIVO, box = $("#reel-animado"); if(!a || !box || !a.x) return;
  const pl = reelPlano(a.cfg, a.x.cenas, null), tm = pl.cenas.length ? Math.max(0.4, pl.cenas[0].p1 * pl.D - 0.4) : 1;
  const comFoto = a.cfg.fundo === "cor" ? (a.img?.quadro ? "quadro" : "pessoa") : a.cfg.fundo;
  for(const c of box.querySelectorAll("canvas[data-reel-mini]")){
    const campo = c.dataset.reelMini, v = c.dataset.valor;
    const cfg = campo === "estilo" ? {...a.cfg, estilo:v} : campo === "paleta" ? {...a.cfg, paleta:v} : a.cfg;
    try{
      if(campo === "fundo" || campo === "escurecer" || (cfg.estilo === "reelanim" && campo !== "zoom"))
        desenharReel(c, cfg === a.cfg ? pl : reelPlano(cfg, a.x.cenas, null), tm, campo === "fundo" ? {fundo:v} : campo === "escurecer" ? {fundo:comFoto, escurecer:v} : {});
      else { const st = reelMoldeStory(cfg, a.x); desenharStory(c, campo === "zoom" ? {...st, d:{...st.d, zoom:v === "1"}} : st, +st.d.dur + 1); }
    }catch(e){}
  }
}
let REEL_VIDEO_URL = "";        // o vídeo escolhido em "Foto do vídeo" (solto ao redesenhar a Pauta: a peça de novo ou outra tela dela)
const reelSoltarVideo = () => { if(REEL_VIDEO_URL) URL.revokeObjectURL(REEL_VIDEO_URL); REEL_VIDEO_URL = ""; };
async function montarReelAnimado(p){
  const v = $("#reel-video-ver"); if(!v || v.src !== REEL_VIDEO_URL) reelSoltarVideo();
  const box = $("#reel-animado"); if(!box){ REEL_ATIVO = null; return; }
  await storyLogos();
  let salvo = {}; try{ salvo = JSON.parse($("#reel-dados")?.value || "{}"); }catch(e){}         // as escolhas salvas na peça (o campo escondido)
  REEL_ATIVO = {peca:p.id, data:p.data, cfg:reelCfgDe({story:salvo}), ctx:{pessoas:p.pessoas || [], termoFalha:!!p.termoFalha}, img:{},
    t0:performance.now(), vez:(REEL_ATIVO?.vez || 0) + 1, travada:!!$("#reel-dados")?.disabled};
  const eu = REEL_ATIVO;
  // v0.147.3: sem escolha salva, a foto da pessoa tirada do vídeo noutra peça com a mesma pessoa (a última)
  if(!eu.cfg.fotos?.pessoa && !salvo.reel?.fotos && (p.pessoas || []).length){
    const pessoa = await reelSugestao(p);
    if(pessoa && REEL_ATIVO === eu) eu.cfg = {...eu.cfg, fotos:{...(eu.cfg.fotos || {}), pessoa}, ...(eu.cfg.fundo === "cor" && !salvo.reel ? {fundo:"pessoa"} : {})};
  }
  if(REEL_ATIVO !== eu) return;
  reelCamposFoto();
  await reelImagens();
  if(REEL_ATIVO !== eu) return;
  reelAtualizar(false); reelMarcar(); reelMinis();
  const vez = REEL_ATIVO.vez, cv = $("#reel-canvas");
  const passo = now => {
    if(!REEL_ATIVO || REEL_ATIVO.vez !== vez || !document.body.contains(cv)) return;
    const a = REEL_ATIVO, parado = storyParado(), st = reelEhMolde(a) ? a.st : null;
    const D = st ? +st.d.dur : a.plano.D, dur = D + (st ? 1.5 : 1); let t = (now - a.t0) / 1000;
    if(t > dur){ a.t0 = now; t = 0; }
    if(st) desenharStory(cv, st, parado ? D + 1 : t); else desenharReel(cv, a.plano, parado ? D : t);
    // as amostras da animação do texto, sempre em movimento (com a seção Visual aberta)
    if(now - (a.tA || 0) > 66 && $("#reel-secao-2")?.open){ a.tA = now; const ta = parado ? 3 : (now / 1000) % 4.5;
      for(const c of document.querySelectorAll("#reel-animado canvas[data-reel-anim]")){ const k = c.dataset.reelAnim;
        try{ if(st) desenharStory(c, {...st, d:{...st.d, anim:k}}, Math.min(ta, 3.5)); else desenharReel(c, a.plano, Math.min(ta, 3.2), {anim:k}); }catch(e){} } }
    if(STORY_SOM.amostra && !STORY_SOM.tocando && !STORY_SOM.carregando){ STORY_SOM.amostra = ""; reelBotoesAmostra(); }
    requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}
/* v0.147.3: a foto da pessoa e o fundo saem de quadros do próprio vídeo (o acervo é das notícias). A sugestão: o quadro da pessoa usado
   por último no reel de outra peça com a mesma pessoa. */
async function reelSugestao(p){
  const outras = await ler("radar_pauta_pecas", {select:"story", formato:"eq.reel", pessoas:"ov.{" + p.pessoas.join(",") + "}", id:"neq." + p.id, order:"id.desc", limit:"40"}).catch(() => []);
  for(const o of outras || []){ const id = reelId(o.story?.reel?.fotos?.pessoa); if(id) return id; }
  return null;
}
function reelCamposFoto(){
  const a = REEL_ATIVO, info = $("#reel-quadro-info"); if(!a) return;
  const f = a.cfg.fotos || {};
  if(info) info.textContent = `Foto da pessoa: ${f.pessoa ? "escolhida ✓" : "nenhuma"} · Outro quadro para o fundo: ${f.fundo ? "escolhido ✓" : "nenhum"}.`;
  reelMarcar();
}
/* as imagens: a pessoa em moldura (e esfumada), o quadro dela e o outro quadro (as amostras do fundo usam os dois); nos moldes, a pessoa
   no lugar da pessoa e o outro quadro (ou o da pessoa) no lugar da foto de fundo */
async function reelImagens(){
  const a = REEL_ATIVO; if(!a) return;
  const f = a.cfg.fotos || {}, vez = a.imgVez = (a.imgVez || 0) + 1;
  const [pessoa, outro] = await Promise.all([storyImagem(f.pessoa), storyImagem(f.fundo)]);
  if(a.imgVez !== vez || REEL_ATIVO !== a) return;            // outra escolha veio depois: a mais nova vale
  const ret = pessoa ? storyRetrato(pessoa) : null, esf = ret ? storyEsfumar(ret) : null;
  a.img = {pessoa:ret, pessoaF:esf, foto:pessoa, quadro:outro, fundo:a.cfg.fundo === "pessoa" ? pessoa : a.cfg.fundo === "quadro" ? outro : null};
  for(const k of ["pessoa1", "duplaA", "duplaB", "trio", "equipe"]){ SM.IMG[k] = ret || undefined; SM.IMGF[k] = esf || undefined; }
  for(const k of ["escritorio", "natal", "fotoDupla", "fotoGrupo"]) SM.IMG[k] = outro || pessoa || undefined;
}
/* O quadro do vídeo que está na tela vira imagem (JPEG, até 1280 px) e vai para radar_imagens; a peça guarda o número (pelo Salvar) */
async function reelGuardarQuadro(k){
  const a = REEL_ATIVO, v = $("#reel-video-ver"), f = $("#reel-foto-ver"); if(!a) throw new ErroApi("Abra a peça de novo.");
  // v0.160.0: a fonte é o vídeo (o arquivo ou o do Corretor) ou a foto enviada — a que está na tela
  const foto = f && !f.hidden && f.naturalWidth ? f : null, src = foto || v;
  const lw = foto ? f.naturalWidth : v?.videoWidth, la = foto ? f.naturalHeight : v?.videoHeight;
  if(!foto && (!v || v.hidden || !v.videoWidth)) throw new ErroApi("Escolha o vídeo (e pause no momento da foto) ou envie uma foto.");
  const esc = Math.min(1, 1280 / Math.max(lw, la)), c = document.createElement("canvas");
  c.width = Math.round(lw * esc); c.height = Math.round(la * esc);
  c.getContext("2d").drawImage(src, 0, 0, c.width, c.height);
  let q = 0.88, dados;
  try{ dados = c.toDataURL("image/jpeg", q); }
  catch(e){ throw new ErroApi("O navegador não deixou copiar este quadro do vídeo do Corretor: escolha o arquivo do vídeo ou envie uma foto."); }
  while(dados.length > 600000 && q > 0.5){ q -= 0.1; dados = c.toDataURL("image/jpeg", q); }
  const [nova] = await rest("POST", "radar_imagens", {corpo:{dados, largura:c.width, altura:c.height}, params:{select:"id"}, prefer:"return=representation"});
  if(!nova?.id) throw new ErroApi("Não consegui guardar o quadro: tente de novo.");
  STORY_IMG.cache[nova.id] = storyCarregar(dados);
  const fundo = k === "fundo" ? "quadro" : a.cfg.fundo === "cor" && !a.cfg.fotos?.pessoa ? "pessoa" : a.cfg.fundo;
  a.cfg = {...a.cfg, fotos:{...(a.cfg.fotos || {}), [k]:nova.id}, fundo};
  await reelImagens(); reelCamposFoto(); a.t0 = performance.now(); reelAtualizar(); reelMinisDepois();
  recado(k === "pessoa" ? "Quadro guardado como a foto da pessoa: salve a peça para ficar." : "Quadro guardado como o fundo: salve a peça para ficar.");
}
/* v0.160.0: o vídeo que não abre (o HEVC do iPhone, o "Alta eficiência" da câmera, não abre em todo navegador: às vezes dá erro, às vezes
   toca só o som com a tela preta) — antes, nada era dito; agora o aviso com as saídas. A foto (um print do vídeo) e o vídeo do Corretor
   de vídeo (já em MP4) são as outras fontes do quadro. */
const REEL_VIDEO_NAO_ABRIU = "Este vídeo não abriu no navegador (a imagem não aparece). O iPhone grava em HEVC (“Alta eficiência”), que o Chrome e o Edge do computador nem sempre leem. Saídas: use o vídeo enviado ao Corretor de vídeo (botão acima, já em MP4), envie uma foto (um print do vídeo) ou, no iPhone, Ajustes → Câmera → Formatos → “Mais compatível”.";
function reelVideoErro(texto){
  const box = $("#reel-video-erro"); if(box){ box.textContent = texto || ""; box.hidden = !texto; }
  if(texto) recado(texto, "erro");
}
function reelVerVideo(v, url, cors){
  reelVideoErro(""); const f = $("#reel-foto-ver"); if(f){ f.hidden = true; f.removeAttribute("src"); }
  if(cors) v.crossOrigin = "anonymous"; else v.removeAttribute("crossorigin");
  v.onerror = () => reelVideoErro(REEL_VIDEO_NAO_ABRIU);
  v.onloadeddata = () => { if(!v.videoWidth) reelVideoErro(REEL_VIDEO_NAO_ABRIU); };          // só o som, sem imagem
  v.src = url; v.hidden = false;
  const eu = v.src; setTimeout(() => { if(v.isConnected && v.src === eu && !v.hidden && v.readyState < 2 && !v.error) reelVideoErro(REEL_VIDEO_NAO_ABRIU); }, 15000);
}
async function reelVideoDoCorretor(){
  const a = REEL_ATIVO, v = $("#reel-video-ver"); if(!a || !v) throw new ErroApi("Abra a peça de novo.");
  const ev = typeof estadoVideo === "function" ? estadoVideo() : null, vid = ev?.peca === a.peca ? ev.atual : null;
  if(!vid || !["pronto", "regravar"].includes(vid.situacao))
    throw new ErroApi("O Corretor de vídeo ainda não tem o vídeo corrigido desta peça: envie a gravação no Corretor (mais abaixo) e espere ficar pronto — ou escolha o arquivo do vídeo aqui.");
  recado("Abrindo o vídeo do Corretor…");
  const r = await funcaoVideo("previa", {id:vid.id});
  if(!linkVideoOk(r?.video)) throw new ErroApi("A função devolveu o vídeo fora do formato.");
  if(REEL_ATIVO !== a || !v.isConnected) return;
  reelSoltarVideo(); const arq = $("#reel-video-arquivo"); if(arq) arq.value = "";
  reelVerVideo(v, r.video, true);
  recado("Vídeo do Corretor aberto: pause no momento certo e use o quadro.");
}
/* O plano com o som (pede a narração das falas, quando escolhida) */
async function reelPlanoComSom(aviso){
  const a = REEL_ATIVO, x = reelDaTela(); if(!a || !x) throw new ErroApi("Abra a peça de novo.");
  const chave = JSON.stringify([x.cenas, a.cfg]);
  if(a.planoSom?.chave === chave) return a.planoSom;
  let bufs = null;
  if(a.cfg.voz !== "nenhuma" && x.cenas.length){ aviso?.("Pedindo a narração das cenas…"); bufs = await storyNarracao(x.cenas.map(c => c.fala), a.cfg.voz); }
  a.planoSom = {...reelPlano(a.cfg, x.cenas, bufs), chave}; a.plano = a.planoSom;
  return a.planoSom;
}
/* a amostra de cada música (6 s, feita no navegador) e de cada voz (a fala da 1ª cena, pela radar-voz: a mesma fala do vídeo, que não é
   pedida de novo); o 2º clique na mesma amostra para */
function reelBotoesAmostra(){
  for(const b of document.querySelectorAll("#reel-animado [data-acao=reel-amostra]"))
    b.textContent = STORY_SOM.tocando && STORY_SOM.amostra === b.dataset.tipo + ":" + b.dataset.valor ? "■ Parar" : "▶ Ouvir amostra";
}
async function reelAmostra(el){
  const a = REEL_ATIVO, tipo = el.dataset.tipo, k = el.dataset.valor, chave = tipo + ":" + k; if(!a || STORY_SOM.carregando) return;
  if(STORY_SOM.tocando && STORY_SOM.amostra === chave){ storyPararSom(); STORY_SOM.amostra = ""; reelBotoesAmostra(); return; }
  if(tipo === "musica" ? !STORY_TRILHAS[k] : !STORY_VOZES[k] || k === "nenhuma") return;
  storyPararSom();
  const ac = typeof AudioContext === "function" ? new AudioContext() : null; if(!ac) throw new ErroApi("Este navegador não toca som.");
  STORY_SOM.carregando = true;
  try{
    let som = {musica:k, falas:[], dur:6};
    if(tipo === "voz"){ const x = reelDaTela(), texto = String(x?.cenas?.[0]?.fala || x?.gancho || "").trim() || "Esta é a voz da narração do reel.";
      recado("Pedindo a amostra da narração…"); const [buf] = await storyNarracao([texto], k);
      som = {musica:"nenhuma", falas:[{buf, inicio:0.1}], dur:buf.duration + 0.4}; }
    if(!(await storyAudioPronto(ac))) throw new ErroApi("O navegador não liberou o som: clique de novo na amostra.");
    if(REEL_ATIVO !== a){ storyFecharAudio(ac); return; }
    storyPararSom(); storyAgendarSom(ac, ac.destination, som); STORY_SOM.tocando = ac; STORY_SOM.amostra = chave;
    setTimeout(() => { if(STORY_SOM.tocando === ac){ storyPararSom(); STORY_SOM.amostra = ""; reelBotoesAmostra(); } }, (som.dur + 0.8) * 1000);
  }catch(e){ storyFecharAudio(ac); throw e; }
  finally{ STORY_SOM.carregando = false; reelBotoesAmostra(); }
}
const REEL_ESCOLHAS = {estilo:v => v === "reelanim" || storyMoldeNaNoticia(v), anim:v => !!SM.ANIM[v], paleta:v => !!SM.PAL[v], fundo:v => !!REEL_FUNDOS[v],
  escurecer:v => !!REEL_ESCURECER[v], dur:v => v === "auto" || REEL_DURS.includes(v), zoom:() => true, caps:() => true, musica:v => !!STORY_MUSICAS[v], voz:v => !!STORY_VOZES[v]};
async function reelEscolher(campo, valor){
  const a = REEL_ATIVO; if(!a || a.travada || !REEL_ESCOLHAS[campo]) return;
  const v = campo === "dur" ? (valor === "auto" ? "auto" : Number(valor)) : campo === "zoom" ? valor === "1" || valor === true : campo === "caps" ? !!valor : valor;
  if(!REEL_ESCOLHAS[campo](v)) return;
  a.cfg = {...a.cfg, [campo]:v}; a.t0 = performance.now();
  if(campo === "anim") storyMoverUmaVez();                                   // v0.160.0
  if(campo === "fundo") await reelImagens();
  if(REEL_ATIVO !== a) return;
  reelAtualizar(); reelMarcar();
  if(!["musica", "voz"].includes(campo)) reelMinisDepois();
}
const reelNomeArquivo = (a, ext) => `reel-animado-${a.data}-peca-${a.peca}.${ext}`;
Object.assign(STORY.acoes, {
  "reel-escolher": el => reelEscolher(el.dataset.campo, el.dataset.valor),
  "reel-amostra": el => reelAmostra(el),
  "reel-quadro-pessoa": () => reelGuardarQuadro("pessoa"),
  "reel-quadro-fundo": () => reelGuardarQuadro("fundo"),
  "reel-video-corretor": () => reelVideoDoCorretor(),
  "reel-quadro-tirar": async () => { const a = REEL_ATIVO; if(!a) return;
    a.cfg = {...a.cfg, fotos:{...(a.cfg.fotos || {}), pessoa:null}, fundo:a.cfg.fundo === "pessoa" ? "cor" : a.cfg.fundo};
    await reelImagens(); reelCamposFoto(); reelAtualizar(); reelMinisDepois(); },
  "reel-repetir": () => { if(REEL_ATIVO){ storyMoverUmaVez(); REEL_ATIVO.t0 = performance.now(); } },
  "reel-tocar": async () => { const a = REEL_ATIVO; if(!a || STORY_SOM.carregando) return; reelAtualizar(false);
    if(reelEhMolde(a)){ const st = a.st;
      if(!(await storyTocar(st.d, () => storySomDoStory(st, t => recado(t)), () => REEL_ATIVO === a, t0 => { a.t0 = t0; })))
        recado("Escolha a música ou a narração para ouvir o reel com som.", "aviso");
      return; }
    if(!a.x?.cenas?.length){ storyPararSom(); throw new ErroApi("O roteiro ainda não tem cenas para tocar."); }
    if(!(await storyTocar(a.cfg, async () => (await reelPlanoComSom(t => recado(t))).som, () => REEL_ATIVO === a, t0 => { a.t0 = t0; })))
      recado("Escolha a música ou a narração para ouvir o reel com som.", "aviso"); },
  "reel-video": async () => { const a = REEL_ATIVO, and = $("#reel-andamento"); if(!a) throw new ErroApi("Abra a peça de novo.");
    reelAtualizar(false);
    if(a.erros) throw new ErroApi("Corrija o que está em vermelho nas Conferências do reel animado antes de baixar.");
    const st = reelEhMolde(a) ? a.st : null, ac = storyNovoAudio(st ? st.d : a.cfg);
    try{ let b, seg;
      if(st){ if(and) and.textContent = `Gravando o vídeo (${st.d.dur} s)…`;
        b = await gravarVideoStory(st, undefined, t => { if(and) and.textContent = t; }, ac); seg = null; }
      else { const pl = await reelPlanoComSom(t => { if(and) and.textContent = t; });
        if(and) and.textContent = `Gravando o vídeo (${Math.round(pl.som.dur)} s)…`;
        b = await storyGravar((cv, t) => desenharReel(cv, pl, t), pl.som.dur, pl.som, ac); seg = Math.round(pl.som.dur); }
      storyBaixar(b, reelNomeArquivo(a, b.type === "video/mp4" ? "mp4" : "webm"));
      const depois = $("#reel-depois"); if(depois && REEL_ATIVO === a) depois.hidden = false;
      recado(`Vídeo do reel animado baixado (${b.type === "video/mp4" ? "MP4" : "WebM"}, 1080 × 1920${seg ? `, ${seg} s` : ""}${b.comSom ? ", com som" : ""}). Para a agenda publicar, envie o arquivo no corretor de vídeo.`); }
    catch(e){ storyFecharAudio(ac); throw e; }
    finally{ if(and) and.textContent = ""; } }});
STORY.navegacao.push("reel-repetir", "reel-tocar", "reel-amostra");
document.addEventListener("change", ev => {
  if(ev.target.id === "reel-video-arquivo" && REEL_ATIVO){
    const arq = ev.target.files?.[0], v = $("#reel-video-ver"); if(!arq || !v) return;
    reelSoltarVideo(); REEL_VIDEO_URL = URL.createObjectURL(arq); reelVerVideo(v, REEL_VIDEO_URL, false);
  }
  if(ev.target.id === "reel-foto-arquivo" && REEL_ATIVO){          // v0.160.0: a foto no lugar do vídeo
    const arq = ev.target.files?.[0], f = $("#reel-foto-ver"), v = $("#reel-video-ver"); if(!arq || !f) return;
    reelVideoErro("");
    const rd = new FileReader();
    rd.onload = () => { f.onload = () => { if(v){ v.pause?.(); v.hidden = true; } f.hidden = false; reelVideoErro(""); };
      f.onerror = () => { f.hidden = true; reelVideoErro("Esta foto não abriu no navegador (a foto HEIC do iPhone não abre): tire um print da tela (sai em PNG) ou envie em JPG."); };
      f.src = String(rd.result); };
    rd.readAsDataURL(arq);
  }
  if(ev.target.id === "reel-caps" && REEL_ATIVO) reelEscolher("caps", ev.target.checked).catch(() => {});
});
document.addEventListener("input", ev => {
  if(REEL_ATIVO && ev.target.closest?.("form[data-form=peca]") && (ev.target.name === "roteiro" || ev.target.name === "chamada" || ev.target.closest("#peca-conferidas"))){
    clearTimeout(REEL_ATIVO.relogio); REEL_ATIVO.relogio = setTimeout(() => { reelAtualizar(false); reelMinisDepois(); }, 300); }
});
