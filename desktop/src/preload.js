// ============================================================
// AURA. — app para PC (ap-23): o que o painel enxerga da casca.
//
// Criado: 12/12/2026 (ap-23, casca Electron)
//
// Só window.auraDesktop, congelado e pequeno: { plataforma, versao,
// ehDesktop }. O painel lê por lib/desktop.ts (ehDesktop / versaoDesktop)
// e manda "X-Aura-App: desktop/<versao>" ao backend (services/api.ts).
//
// Roda com sandbox: sem require de arquivo, sem fs. A versão chega pelo
// argumento --aura-versao=<x> que o src/main.js põe na janela.
//
// Próximos cards entram AQUI, um método por vez e nunca o ipcRenderer
// cru: ap-24a (imprimir sem caixa de diálogo), ap-26 (atualização),
// ap-28 (banco local cifrado no processo principal).
// ============================================================
"use strict";

const { contextBridge } = require("electron");

function lerArgumento(nome) {
  const prefixo = "--" + nome + "=";
  const achado = (process.argv || []).find((a) => typeof a === "string" && a.startsWith(prefixo));
  return achado ? achado.slice(prefixo.length) : null;
}

contextBridge.exposeInMainWorld(
  "auraDesktop",
  Object.freeze({
    plataforma: process.platform,
    versao: lerArgumento("aura-versao") || "0.0.0",
    ehDesktop: true,
  }),
);
