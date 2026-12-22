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
    // "loja" (Microsoft Store, MSIX) ou "instalador" (NSIS / .dmg).
    distribuicao: lerArgumento("aura-distribuicao") === "loja" ? "loja" : "instalador",
    ehDesktop: true,
    // ap-26: atualização que espera a venda (src/atualizacao.js).
    atualizacao: Object.freeze({
      marcarOcupado: (sim) => ipcRenderer.send("aura:app:ocupado", sim === true),
      avisarSaudavel: () => ipcRenderer.send("aura:app:saudavel"),
      reiniciarAgora: () => ipcRenderer.invoke("aura:atualizacao:reiniciar"),
      consultar: () => ipcRenderer.invoke("aura:atualizacao:consultar"),
      aoMudar: (fn) => {
        if (typeof fn !== "function") return () => {};
        const ouvir = (_e, vista) => fn(vista);
        ipcRenderer.on("aura:atualizacao:estado", ouvir);
        return () => ipcRenderer.removeListener("aura:atualizacao:estado", ouvir);
      },
    }),
    // ap-28: banco local cifrado, que mora no processo principal. Formato
    // de PonteDoBanco (lib/offline/ipcBanco.ts): só pedir(pedido), que o
    // principal confere (lista de operações, SQL, remetente). Os nomes dos
    // canais repetem CANAL_BANCO e CANAL_ESTADO_DO_BANCO (src/bancoLocal.js):
    // o preload roda com sandbox e não carrega arquivo do pacote.
    banco: Object.freeze({
      pedir: (pedido) => ipcRenderer.invoke("aura:banco", pedido),
      /** { pronto, codigo?, recriado, motivo?, filaPodeTerSidoPerdida, quando? } */
      estado: () => ipcRenderer.invoke("aura:banco:estado"),
    }),
    // ap-54b: cofre fiscal (certificado A1, senha e CSC) no processo
    // principal. O painel entrega o SELO (cifrado para este computador) e
    // recebe só o estado; nunca vê o certificado, a senha ou o CSC. Os
    // canais repetem CANAIS de src/cofreFiscalNoApp.js.
    cofreFiscal: Object.freeze({
      chavePublica: () => ipcRenderer.invoke("aura:cofreFiscal:chavePublica"),
      guardar: (selo, esperado) => ipcRenderer.invoke("aura:cofreFiscal:guardar", selo, esperado),
      estado: () => ipcRenderer.invoke("aura:cofreFiscal:estado"),
      apagar: (opcoes) => ipcRenderer.invoke("aura:cofreFiscal:apagar", { tambemChave: !!(opcoes && opcoes.tambemChave === true) }),
    }),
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
