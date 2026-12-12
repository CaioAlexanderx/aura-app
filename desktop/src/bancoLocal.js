// ============================================================
// AURA. — app para PC (ap-28): o banco local cifrado no processo principal.
//
// Criado: 12/12/2026 (ap-28, banco local cifrado)
//
// Liga as peças no Electron:
//   1. abre userData/aura-local.db cifrado (src/bancoCifrado.js, chave no
//      cofre do sistema por src/chaveDoBanco.js);
//   2. roda as migrações (abrirBancoLocal, lib/offline/adaptador.ts), com
//      cópia cifrada em userData/backups antes de migrar banco com dado;
//   3. SÓ DEPOIS registra a ponte: ipcMain.handle(CANAL_BANCO) →
//      tratarPedidoDoBanco (lib/offline/ipcBanco.ts), aceitando apenas a
//      janela principal de app://aura;
//   4. fecha o arquivo quando o app sai.
//
// O lib/offline é TypeScript; o principal é JS. `npm run principal` (tsc,
// desktop/tsconfig.principal.json) compila os três arquivos para
// desktop/dist-main/offline, e o start e o instalador rodam isso antes.
//
// Desenvolvimento no Linux sem chaveiro: AURA_BANCO_SEM_COFRE=1 grava a
// chave SEM o cofre (marcada como tal). Só vale fora do instalador.
// ============================================================
"use strict";

const path = require("path");
const crypto = require("crypto");
const { app, ipcMain, safeStorage } = require("electron");

const { abrirBancoCifrado, copiarAntesDeMigrar, remetenteValido, estadoPublico } = require("./bancoCifrado");

const CANAL_ESTADO_DO_BANCO = "aura:banco:estado";

let estado = { pronto: false, codigo: "ABRINDO" };
let adaptador = null;
let dbAberto = null;

function log(texto) {
  console.log("[aura-desktop][banco] " + texto);
}

function codigoDoErro(e) {
  if (e && e.name === "EsquemaMaisNovoQueOApp") return "BANCO_MAIS_NOVO_QUE_O_APP";
  if (e && e.name === "MigracaoFalhou") return "MIGRACAO_FALHOU";
  return "ERRO_AO_ABRIR";
}

/**
 * Abre, migra e registra a ponte. Nunca lança: se o banco não abrir, a
 * ponte responde com o código do problema e o painel segue online.
 */
async function iniciarBancoLocal({ permitidas }) {
  const pasta = app.getPath("userData");
  try {
    // O pacote do lib/offline compilado só é carregado aqui: sem ele
    // (esqueceu o npm run principal) o app abre do mesmo jeito.
    const Database = require("better-sqlite3-multiple-ciphers");
    const { criarAdaptadorSincrono, abrirBancoLocal } = require("../dist-main/offline/adaptador");

    const semCofre = process.env.AURA_BANCO_SEM_COFRE === "1" && !app.isPackaged;
    const aberto = abrirBancoCifrado({
      pasta,
      Database,
      safeStorage,
      plataforma: process.platform,
      semCofre,
      aleatorio: (n) => crypto.randomBytes(n),
      log,
    });
    if (aberto.db) {
      dbAberto = aberto.db;
      const a = criarAdaptadorSincrono(aberto.db);
      await abrirBancoLocal(a, {
        copiar: (versao) => {
          const destino = copiarAntesDeMigrar({ db: aberto.db, pasta, versao });
          log("cópia antes de migrar: " + path.basename(destino));
        },
      });
      adaptador = a;
    }
    estado = aberto.estado;
    if (estado.recriado) log("banco recriado (" + estado.motivo + "); arquivos de lado: " + estado.arquivosDeLado.join(", "));
    log(estado.pronto ? "pronto" : "não abriu: " + estado.codigo);
  } catch (e) {
    estado = { pronto: false, codigo: codigoDoErro(e) };
    log("não abriu: " + estado.codigo + " " + (e && e.message));
    adaptador = null;
    if (dbAberto) { try { dbAberto.close(); } catch { /* já caiu */ } dbAberto = null; }
  }

  registrarPonte(permitidas);
  app.on("will-quit", fecharBancoLocal);
}

function registrarPonte(permitidas) {
  const { CANAL_BANCO, tratarPedidoDoBanco } = carregarPonte();
  ipcMain.handle(CANAL_BANCO, (evento, pedido) => {
    if (!remetenteValido(evento, permitidas)) {
      return { ok: false, erro: { nome: "ErroDoBanco", mensagem: "Pedido ao banco local de fora da janela do app.", codigo: "REMETENTE_RECUSADO" } };
    }
    if (!adaptador) {
      return { ok: false, erro: { nome: "ErroDoBanco", mensagem: "O banco local deste computador não está aberto.", codigo: estado.codigo || "BANCO_INDISPONIVEL" } };
    }
    return tratarPedidoDoBanco(adaptador, pedido);
  });
  ipcMain.handle(CANAL_ESTADO_DO_BANCO, (evento) => (remetenteValido(evento, permitidas) ? estadoPublico(estado) : null));
}

function carregarPonte() {
  try {
    return require("../dist-main/offline/ipcBanco");
  } catch (e) {
    log("falta desktop/dist-main (rode: npm run principal): " + (e && e.message));
    // Sem o contrato compilado, a ponte responde que o banco não abriu.
    return {
      CANAL_BANCO: "aura:banco",
      tratarPedidoDoBanco: async () => ({ ok: false, erro: { nome: "ErroDoBanco", mensagem: "Banco local indisponível.", codigo: "BANCO_INDISPONIVEL" } }),
    };
  }
}

function fecharBancoLocal() {
  adaptador = null;
  if (!dbAberto) return;
  try { dbAberto.close(); } catch (e) { log("erro ao fechar: " + (e && e.message)); }
  dbAberto = null;
}

module.exports = { iniciarBancoLocal, fecharBancoLocal, CANAL_ESTADO_DO_BANCO };
