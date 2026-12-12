// ============================================================
// AURA. — app para PC (ap-24a): como cada papel vai para a impressora.
// Sem electron aqui de propósito (testado pelo jest da raiz).
//
// Criado: 12/12/2026 (ap-24a, impressão direta)
//
// Bobina (cupom 80/58 mm): a página tem a LARGURA do papel e a ALTURA do
// conteúdo. O index.js mede a altura do documento numa janela invisível da
// largura da bobina e pede pageSize = { width, height } em mícrons (o que o
// webContents.print do Electron 45 aceita; mínimo 353 µm). Por quê:
//   - sem pageSize, o Chromium usa o papel padrão do driver (muitos drivers
//     de térmica vêm com "80 x 297 mm" ou até A4): o cupom sai encolhido ou
//     com meio metro de papel em branco;
//   - altura fixa curta quebra o cupom em "páginas", e vários drivers
//     cortam o papel a cada página (cupom picotado no meio).
// A medição é em tela (media screen); a folga (8% + 15 mm) cobre a pequena
// diferença do layout de impressão. Papel em branco no fim custa menos que
// um corte no meio do cupom.
//
// Margens: "default" = o Chromium respeita o @page { margin } do documento.
// Todos os nossos papéis de bobina declaram margem (cupom 4mm 5mm, comanda
// 2mm), e é ela que deixa o texto dentro da área imprimível (72 mm em 80,
// 48 mm em 58). Com "none" o conteúdo encostaria na borda e perderia letra.
//
// Etiqueta: o tamanho vem do driver (usePrinterDefaultPageSize). O rolo de
// etiqueta é configurado no driver (Zebra/Argox/Elgin L42) e o @page do
// buildLabelHtml já fala em mm.
//
// A4: pageSize "A4", margens do documento.
// ============================================================
"use strict";

const MICRONS_POR_MM = 1000;
const PX_POR_MM = 96 / 25.4; // CSS: 96 px por polegada
const ALTURA_MINIMA_MM = 40;
const ALTURA_MAXIMA_MM = 5000; // 5 m de cupom: acima disso, páginas
const FOLGA_PROPORCIONAL = 0.08;
const FOLGA_FIXA_MM = 15;

function mmParaPx(mm) {
  return Math.round(mm * PX_POR_MM);
}

function pxParaMm(px) {
  return px / PX_POR_MM;
}

/** Largura (px) da janela invisível: a da bobina, ou a de uma folha A4. */
function larguraDaJanela(tipo, papelMm) {
  if (tipo === "cupom") return mmParaPx(papelMm === 58 ? 58 : 80);
  if (tipo === "etiqueta") return mmParaPx(110);
  return mmParaPx(210);
}

/** Altura da bobina em mícrons para um conteúdo de `alturaPx`. */
function alturaDaBobinaEmMicrons(alturaPx) {
  const px = Number(alturaPx);
  const mmConteudo = Number.isFinite(px) && px > 0 ? pxParaMm(px) : 0;
  let mm = mmConteudo * (1 + FOLGA_PROPORCIONAL) + FOLGA_FIXA_MM;
  if (mm < ALTURA_MINIMA_MM) mm = ALTURA_MINIMA_MM;
  if (mm > ALTURA_MAXIMA_MM) mm = ALTURA_MAXIMA_MM;
  return Math.ceil(mm) * MICRONS_POR_MM;
}

/**
 * Opções do webContents.print para um trabalho.
 * @param {{ tipo: "cupom"|"etiqueta"|"a4", impressora: string, copias?: number,
 *           config: object, alturaPx?: number }} p
 */
function opcoesDeImpressao(p) {
  const config = p.config || {};
  const cupom = config.cupom || {};
  const copias = Number.isInteger(p.copias) && p.copias >= 1 ? Math.min(p.copias, 5) : 1;
  const base = {
    silent: true,
    deviceName: p.impressora,
    printBackground: true,
    color: p.tipo === "a4",
    copies: copias,
    margins: { marginType: "default" },
  };
  if (p.tipo === "cupom") {
    if (cupom.ajuste === "impressora") return { ...base, usePrinterDefaultPageSize: true };
    const papel = cupom.papel === 58 ? 58 : 80;
    return { ...base, pageSize: { width: papel * MICRONS_POR_MM, height: alturaDaBobinaEmMicrons(p.alturaPx) } };
  }
  if (p.tipo === "etiqueta") return { ...base, margins: { marginType: "none" }, usePrinterDefaultPageSize: true };
  return { ...base, pageSize: "A4" };
}

/**
 * As mesmas medidas para o printToPDF (teste de fumaça e diagnóstico).
 * O printToPDF fala em polegadas, não em mícrons.
 */
function opcoesDoPdf(opcoes) {
  const pol = (microns) => microns / 25400;
  const r = { printBackground: !!opcoes.printBackground, preferCSSPageSize: false };
  if (opcoes.pageSize && typeof opcoes.pageSize === "object") r.pageSize = { width: pol(opcoes.pageSize.width), height: pol(opcoes.pageSize.height) };
  else if (typeof opcoes.pageSize === "string") r.pageSize = opcoes.pageSize;
  return r;
}

// O app manda papéis que se imprimem sozinhos (autoPrintScript do cupom,
// window.print() da comanda). Na janela invisível isso abriria a caixa de
// diálogo que viemos tirar. Antes de QUALQUER script da página, window.print
// vira um "não faz nada"; quem imprime é o processo principal.
const SEM_DIALOGO =
  '<script data-aura-impressao-direta>(function(){var n=function(){};' +
  'try{Object.defineProperty(window,"print",{value:n,writable:false,configurable:false});}catch(e){window.print=n;}' +
  "})();</script>";

/**
 * Põe o SEM_DIALOGO como primeiro script do documento, sem tirar o
 * <!doctype> do lugar (antes dele a página cairia em modo "quirks" e o
 * layout do cupom mudaria). Dentro do <head> se houver; senão logo depois
 * do <html>; senão depois do doctype; senão no começo.
 * Com `base`, põe também <base href> (papel que veio de uma URL: imagens e
 * estilos relativos continuam achando o servidor).
 */
function prepararHtml(html, base) {
  const doc = String(html == null ? "" : html);
  const baseTag = base ? '<base href="' + String(base).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;") + '">' : "";
  const injetar = SEM_DIALOGO + baseTag;
  const tentativas = [/<head(?:\s[^>]*)?>/i, /<html(?:\s[^>]*)?>/i, /<!doctype[^>]*>/i];
  for (const re of tentativas) {
    const m = re.exec(doc);
    if (m) {
      const fim = m.index + m[0].length;
      return doc.slice(0, fim) + injetar + doc.slice(fim);
    }
  }
  return injetar + doc;
}

// Roda na página (executeJavaScript) depois do load: espera fontes e
// imagens (load OU error; teto de `tetoMs`) e devolve a altura do conteúdo.
// Mesma regra do autoPrintScript: imagem pendurada não segura o cupom.
// setTimeout e não requestAnimationFrame: janela escondida pode não pintar.
function scriptDeEspera(tetoMs) {
  const teto = Number.isFinite(tetoMs) ? Math.max(0, Math.floor(tetoMs)) : 3000;
  return "(function(){" +
    // Só o body: o scrollHeight do <html> nunca é menor que a janela.
    "function altura(){var b=document.body;if(!b)return 0;var r=b.getBoundingClientRect();" +
    "return Math.ceil(Math.max(b.scrollHeight,b.offsetHeight,r.bottom+(window.scrollY||0)));}" +
    "var esperas=[];" +
    "try{if(document.fonts&&document.fonts.ready)esperas.push(document.fonts.ready);}catch(e){}" +
    "[].slice.call(document.images||[]).forEach(function(i){if(!i.complete)esperas.push(new Promise(function(r){" +
    "i.addEventListener('load',r);i.addEventListener('error',r);}));});" +
    "var tudo=Promise.all(esperas).then(function(){return false;});" +
    "var teto=new Promise(function(r){setTimeout(function(){r(true);}," + teto + ");});" +
    "return Promise.race([tudo,teto]).then(function(estourou){" +
    "return new Promise(function(r){setTimeout(function(){r({alturaPx:altura(),imagensPendentes:!!estourou});},50);});});" +
    "})()";
}

module.exports = {
  MICRONS_POR_MM,
  mmParaPx,
  pxParaMm,
  larguraDaJanela,
  alturaDaBobinaEmMicrons,
  opcoesDeImpressao,
  opcoesDoPdf,
  SEM_DIALOGO,
  prepararHtml,
  scriptDeEspera,
};
