// ============================================================
// AURA. — app para PC (ap-24a): o que o painel pode pedir à impressão.
// Sem electron aqui de propósito (testado pelo jest da raiz).
//
// Criado: 12/12/2026 (ap-24a, impressão direta)
//
// Todo pedido que chega pelo IPC (aura:impressao:*) passa por aqui antes de
// qualquer coisa. O painel é confiável, mas é uma página web: se um dia
// rodar um script que não é nosso, o pior que ele consegue é imprimir um
// papel. Nunca ler arquivo do disco (file://), nunca buscar endereço
// qualquer da internet pelo processo principal.
//
//   tipo   cupom | etiqueta | a4
//   html   texto, até 2 MB (o cupom com logo tem dezenas de KB)
//   url    só https do servidor da Aura (o da API do app e o domínio
//          próprio) ou app://aura. Sem usuário:senha na URL.
//   copias 1 a 5 (opcional; sem = o da configuração)
//   pagina só na etiqueta (ap-24c): { larguraMm, alturaMm } do modelo,
//          10 a 330 mm de largura e 10 a 5000 mm de altura (pagina.js)
// ============================================================
"use strict";

const { TIPOS, MAX_COPIAS, mesclar, configuracaoVazia } = require("./configuracao");
const { paginaValida } = require("./pagina");

const MAX_HTML = 2 * 1024 * 1024;
const MAX_URL = 4096;

// A API padrão do app (services/api.ts) e o domínio próprio. O
// desenvolvimento acrescenta a sua por AURA_API_URL (ver origensDaApi).
const ORIGENS_DA_API = ["https://aura-backend-production-f805.up.railway.app", "https://api.getaura.com.br"];
const ORIGEM_DO_APP = "app://aura";

/** Origens aceitas para `url`, com a do ambiente (AURA_API_URL) se houver. */
function origensDaApi(urlDoAmbiente) {
  const lista = ORIGENS_DA_API.slice();
  try {
    if (urlDoAmbiente) {
      const u = new URL(String(urlDoAmbiente));
      if (u.protocol === "https:" || (u.protocol === "http:" && /^(localhost|127\.0\.0\.1)$/.test(u.hostname))) lista.push(u.origin);
    }
  } catch { /* variável ruim: ignora */ }
  return lista;
}

function urlPermitida(endereco, origens) {
  if (typeof endereco !== "string" || !endereco || endereco.length > MAX_URL) return false;
  let u;
  try { u = new URL(endereco); } catch { return false; }
  if (u.username || u.password) return false;
  if (u.protocol === "app:") return u.host === "aura";
  if (u.protocol !== "https:" && u.protocol !== "http:") return false;
  return (origens || ORIGENS_DA_API).indexOf(u.origin) !== -1;
}

/**
 * @returns {{ ok: true, pedido: { tipo, html?, url?, copias?, pagina? } } | { ok: false, motivo: string }}
 */
function validarPedido(entrada, origens) {
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) return { ok: false, motivo: "pedido vazio" };
  const tipo = entrada.tipo;
  if (TIPOS.indexOf(tipo) === -1) return { ok: false, motivo: "tipo desconhecido" };
  const temHtml = typeof entrada.html === "string" && entrada.html.length > 0;
  const temUrl = typeof entrada.url === "string" && entrada.url.length > 0;
  if (temHtml === temUrl) return { ok: false, motivo: "mande html OU url" };
  const pedido = { tipo };
  if (temHtml) {
    if (entrada.html.length > MAX_HTML) return { ok: false, motivo: "html grande demais" };
    pedido.html = entrada.html;
  } else {
    if (!urlPermitida(entrada.url, origens)) return { ok: false, motivo: "endereço não permitido" };
    pedido.url = entrada.url;
  }
  if (entrada.copias !== undefined && entrada.copias !== null) {
    const n = Number(entrada.copias);
    if (!Number.isInteger(n) || n < 1 || n > MAX_COPIAS) return { ok: false, motivo: "cópias fora de 1 a " + MAX_COPIAS };
    pedido.copias = n;
  }
  if (entrada.pagina !== undefined && entrada.pagina !== null) {
    if (tipo !== "etiqueta") return { ok: false, motivo: "página só na etiqueta" };
    const pagina = paginaValida(entrada.pagina);
    if (!pagina) return { ok: false, motivo: "página da etiqueta fora da medida" };
    pedido.pagina = pagina;
  }
  return { ok: true, pedido };
}

function validarTipo(tipo) {
  return TIPOS.indexOf(tipo) !== -1;
}

/** O salvar da tela: só objeto; o resto o mesclar já filtra campo a campo. */
function validarConfiguracao(entrada, atual) {
  if (!entrada || typeof entrada !== "object" || Array.isArray(entrada)) return null;
  return mesclar(atual || configuracaoVazia(), entrada);
}

module.exports = {
  MAX_HTML,
  ORIGENS_DA_API,
  ORIGEM_DO_APP,
  origensDaApi,
  urlPermitida,
  validarPedido,
  validarTipo,
  validarConfiguracao,
};
