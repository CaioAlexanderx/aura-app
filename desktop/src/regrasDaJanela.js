// ============================================================
// AURA. — app para PC (ap-23): o que a janela pode abrir e pedir.
// Sem electron aqui de propósito: o jest da raiz testa este módulo direto
// (__tests__/desktop/regrasDaJanela.test.ts). O src/main.js só obedece.
//
// Criado: 12/12/2026 (ap-23, casca Electron)
//
// Três perguntas:
//   1. Navegar DENTRO da janela para este endereço?  Só app://aura (ou o
//      servidor do Expo, no modo de desenvolvimento).
//   2. Uma janela nova (window.open, link target=_blank)?
//        - http/https de fora  → abre no navegador do computador;
//        - about:blank, blob: e o próprio app → janela do app. O painel
//          de hoje imprime assim (window.open("") + document.write, ou
//          blob com o HTML do recibo/certificado). Negar quebraria a
//          impressão antes do ap-24a (impressão silenciosa) existir;
//        - o resto (file:, javascript:, data:, outro esquema) → negado.
//   3. Permissão do navegador (câmera, notificação, localização...)?
//      Negada, menos a lista curta do que o painel usa hoje no PC.
// ============================================================
"use strict";

const ORIGEM_DO_APP = "app://aura";

function lerUrl(endereco) {
  try { return new URL(String(endereco || "")); } catch { return null; }
}

/** Origem (esquema://host[:porta]) do endereço, ou null. */
function origemDe(endereco) {
  const url = lerUrl(endereco);
  if (!url) return null;
  // new URL("app://aura/x").origin dá "null" no Node (esquema não especial).
  if (url.protocol === "app:") return url.host ? "app://" + url.host : null;
  return url.origin && url.origin !== "null" ? url.origin : null;
}

/** As origens em que a janela pode ficar: o app e, em dev, o servidor do Expo. */
function origensPermitidas(urlDeDesenvolvimento) {
  const lista = [ORIGEM_DO_APP];
  const dev = urlDeDesenvolvimento ? origemDe(urlDeDesenvolvimento) : null;
  if (dev && /^https?:\/\//.test(dev)) lista.push(dev);
  return lista;
}

/** 1. A janela pode navegar para cá? */
function podeNavegarNaJanela(endereco, permitidas) {
  const origem = origemDe(endereco);
  return !!origem && (permitidas || [ORIGEM_DO_APP]).indexOf(origem) !== -1;
}

/** Só http e https vão para o navegador do computador. */
function podeAbrirNoNavegador(endereco) {
  const url = lerUrl(endereco);
  return !!url && (url.protocol === "http:" || url.protocol === "https:");
}

/**
 * 2. O que fazer com um pedido de janela nova.
 * @returns {"navegador" | "janela-do-app" | "negar"}
 */
function decidirJanelaNova(endereco, permitidas) {
  const texto = String(endereco || "");
  if (texto === "" || texto === "about:blank") return "janela-do-app";
  if (podeNavegarNaJanela(texto, permitidas)) return "janela-do-app";
  // blob: criado pelo próprio app (blob:app://aura/<uuid>).
  if (texto.startsWith("blob:") && podeNavegarNaJanela(texto.slice(5), permitidas)) return "janela-do-app";
  if (podeAbrirNoNavegador(texto)) return "navegador";
  return "negar";
}

// 3. Permissões liberadas, e só para o próprio app. Espelha o que o painel
// usa hoje no navegador (Permissions-Policy de public/_headers:
// camera=(self), microphone=()).
const PERMISSOES_LIBERADAS = [
  "clipboard-sanitized-write", // botão "Copiar" (Pix, links, códigos)
  "media",                     // câmera: leitor do Caixa (ScannerInput) e foto do Odonto (WebcamCapture). Só vídeo, ver abaixo.
  // "notifications",          // avisos de pedido: entram junto com o web push no app para PC
  // "geolocation",            // hoje não usamos
  // "clipboard-read",         // hoje não usamos
];

/** 3. Liberar esta permissão? */
function podeDarPermissao(permissao, origem, detalhes, permitidas) {
  if (PERMISSOES_LIBERADAS.indexOf(permissao) === -1) return false;
  if (!podeNavegarNaJanela(origem, permitidas)) return false;
  if (permissao === "media") {
    const tipos = (detalhes && detalhes.mediaTypes) || [];
    // Microfone segue negado, como no navegador (microphone=()).
    if (tipos.indexOf("audio") !== -1) return false;
  }
  return true;
}

module.exports = {
  ORIGEM_DO_APP,
  PERMISSOES_LIBERADAS,
  origemDe,
  origensPermitidas,
  podeNavegarNaJanela,
  podeAbrirNoNavegador,
  decidirJanelaNova,
  podeDarPermissao,
};
