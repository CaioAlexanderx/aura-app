// ============================================================
// AURA. — app para PC (ap-54b): a ponte do cofre fiscal no Electron.
//
// Criado: 22/12/2026 (ap-54b, certificado A1, senha e CSC no cofre)
//
// Liga src/cofreFiscal.js (puro) ao Electron: pasta userData, safeStorage e
// os canais aura:cofreFiscal:*, que só a janela principal de app://aura
// chama (remetenteValido, o mesmo do banco local).
//
// O que cada canal devolve ao painel (nunca o segredo):
//   chavePublica  { ok, chavePublica, impressao }   a pública, para cadastrar
//   guardar       { ok, estado }                    recebe o SELO (cifrado)
//   estado        { ok, estado }
//   apagar        { ok, estado }
// Erro: { ok: false, erro: { codigo, mensagem } }, sem detalhe do segredo.
// ============================================================
"use strict";

const { app, ipcMain, safeStorage } = require("electron");
const { criarCofreFiscal } = require("./cofreFiscal");
const { remetenteValido } = require("./bancoCifrado");

const CANAIS = {
  chavePublica: "aura:cofreFiscal:chavePublica",
  guardar: "aura:cofreFiscal:guardar",
  estado: "aura:cofreFiscal:estado",
  apagar: "aura:cofreFiscal:apagar",
};

let cofre = null;

function log(texto) {
  console.log("[aura-desktop][cofre-fiscal] " + texto);
}

function erroPublico(e) {
  const codigo = (e && typeof e.code === "string" && e.code) || "ERRO_DO_COFRE";
  const mensagem = e && e.name === "ErroDoCofreFiscal" ? e.message : "O cofre fiscal deste computador não respondeu.";
  return { ok: false, erro: { codigo, mensagem } };
}

/** Trata um pedido do painel. Exportado para teste (com cofre e remetente falsos). */
function tratar(c, canal, args) {
  try {
    if (canal === CANAIS.chavePublica) return { ok: true, ...c.chavePublica() };
    if (canal === CANAIS.guardar) {
      const [selo, esperado] = args;
      return { ok: true, estado: c.guardar(selo, esperado) };
    }
    if (canal === CANAIS.estado) return { ok: true, estado: c.estado() };
    if (canal === CANAIS.apagar) {
      const [opcoes] = args;
      return { ok: true, estado: c.apagar({ tambemChave: !!(opcoes && opcoes.tambemChave === true) }) };
    }
    return { ok: false, erro: { codigo: "CANAL_DESCONHECIDO", mensagem: "Pedido desconhecido." } };
  } catch (e) {
    if (!(e && e.name === "ErroDoCofreFiscal")) log("erro: " + (e && e.name));
    return erroPublico(e);
  }
}

function iniciarCofreFiscal({ permitidas }) {
  cofre = criarCofreFiscal({
    pasta: app.getPath("userData"),
    safeStorage,
    plataforma: process.platform,
    log,
  });
  for (const canal of Object.values(CANAIS)) {
    ipcMain.handle(canal, (evento, ...args) => {
      if (!remetenteValido(evento, permitidas)) {
        return { ok: false, erro: { codigo: "REMETENTE_RECUSADO", mensagem: "Pedido ao cofre fiscal de fora da janela do app." } };
      }
      return tratar(cofre, canal, args);
    });
  }
  return cofre;
}

/** Para a assinatura no processo principal (ap-55a). Nunca pela ponte. */
function cofreFiscalDoApp() {
  return cofre;
}

module.exports = { CANAIS, tratar, iniciarCofreFiscal, cofreFiscalDoApp };
