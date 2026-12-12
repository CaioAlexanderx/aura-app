// ============================================================
// AURA. — app para PC (ap-23): que arquivo do pacote web cada endereço
// app://aura/... recebe. Sem electron aqui de propósito: o jest da raiz
// testa este módulo direto (__tests__/desktop/arquivosDoApp.test.ts).
//
// Criado: 12/12/2026 (ap-23, casca Electron)
//
// Regras:
//   1. Só o host "aura". app://outro/... não existe.
//   2. O caminho resolvido NUNCA sai da pasta do pacote (app://aura/../..
//      ou %2e%2e%2f não leem arquivo do computador da pessoa).
//   3. Arquivo que existe é servido como está.
//   4. Caminho sem extensão que não é arquivo (/login, /pdv, /produtos/123)
//      recebe o index.html: é a mesma regra do Cloudflare
//      ("single-page-application" em wrangler.jsonc). Quem decide a tela é
//      o expo-router, no navegador.
//   5. Caminho COM extensão que não existe é 404 (um chunk JS que sumiu não
//      pode voltar como index.html: o navegador tentaria rodar HTML como JS).
// ============================================================
"use strict";

const fs = require("fs");
const path = require("path");

const HOST_DO_APP = "aura";
const INDEX = "index.html";

// Os tipos que o export do Expo (npx expo export -p web) gera hoje, mais os
// que estão em public/. O que não está aqui sai como octet-stream.
const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".wasm": "application/wasm",
  ".pdf": "application/pdf",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** Content-Type pelo nome do arquivo. */
function tipoDoArquivo(arquivo) {
  const ext = path.extname(String(arquivo || "")).toLowerCase();
  return TIPOS[ext] || "application/octet-stream";
}

function ehArquivo(p) {
  try { return fs.statSync(p).isFile(); } catch { return false; }
}

/**
 * Que arquivo serve este endereço.
 *
 * @param {string} endereco  URL completa pedida (app://aura/_expo/static/js/web/entry-abc.js)
 * @param {string} pasta     pasta do pacote web (desktop/app, ou resources/app/app instalado)
 * @param {(p: string) => boolean} [existe]  para os testes; padrão: fs
 * @returns {{ arquivo: string, tipo: string, spa: boolean } | null}  null = 404
 */
function resolverArquivo(endereco, pasta, existe) {
  const temArquivo = typeof existe === "function" ? existe : ehArquivo;
  let url;
  try { url = new URL(endereco); } catch { return null; }
  if (url.protocol !== "app:" || url.hostname !== HOST_DO_APP) return null;

  let caminho;
  try { caminho = decodeURIComponent(url.pathname); } catch { return null; }
  // Byte nulo e barra invertida não aparecem em endereço do app; no Windows
  // a barra invertida vira separador e abriria outra pasta.
  if (caminho.indexOf("\0") !== -1 || caminho.indexOf("\\") !== -1) return null;

  const raiz = path.resolve(pasta);
  const alvo = path.resolve(raiz, "." + path.posix.normalize("/" + caminho));
  if (alvo !== raiz && !alvo.startsWith(raiz + path.sep)) return null;

  const index = path.join(raiz, INDEX);
  if (alvo === raiz || caminho.endsWith("/")) {
    const dentro = path.join(alvo, INDEX);
    if (temArquivo(dentro)) return { arquivo: dentro, tipo: tipoDoArquivo(dentro), spa: false };
    return { arquivo: index, tipo: tipoDoArquivo(index), spa: alvo !== raiz };
  }
  if (temArquivo(alvo)) return { arquivo: alvo, tipo: tipoDoArquivo(alvo), spa: false };
  if (path.extname(alvo) === "") return { arquivo: index, tipo: tipoDoArquivo(index), spa: true };
  return null;
}

module.exports = { HOST_DO_APP, tipoDoArquivo, resolverArquivo };
