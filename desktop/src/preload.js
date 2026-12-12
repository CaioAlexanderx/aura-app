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
// cru: ap-26 (atualização), ap-28 (banco local cifrado no processo
// principal).
//
// ap-24a/ap-25 (12/12/2026): window.auraDesktop.impressao, congelado. Cada
// função só faz ipcRenderer.invoke de UM canal aura:impressao:*; quem
// valida o pedido é o processo principal (src/impressao/pedidos.js). O
// painel usa por lib/impressaoDesktop.ts.
// ============================================================
"use strict";

const { contextBridge, ipcRenderer } = require("electron");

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
    impressao: Object.freeze({
      listar: () => ipcRenderer.invoke("aura:impressao:listar"),
      configuracao: () => ipcRenderer.invoke("aura:impressao:configuracao"),
      salvarConfiguracao: (mudancas) => ipcRenderer.invoke("aura:impressao:salvarConfiguracao", mudancas),
      imprimir: (pedido) => ipcRenderer.invoke("aura:impressao:imprimir", pedido),
      imprimirTeste: (pedido) => ipcRenderer.invoke("aura:impressao:imprimirTeste", pedido),
      abrirGaveta: () => ipcRenderer.invoke("aura:impressao:abrirGaveta"),
    }),
  }),
);
