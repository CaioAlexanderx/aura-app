// ============================================================
// AURA. — app para PC (ap-23): a casca instalável que abre o painel.
//
// Criado: 12/12/2026 (ap-23, casca Electron; decisão D1 do plano Apps Aura)
//
// O que faz:
//   - Serve o painel exportado (npx expo export -p web, copiado para
//     desktop/app por scripts/copiar-web.js) pelo endereço app://aura/.
//     O esquema é "standard" + "secure": o backend recebe
//     Origin: app://aura e libera o CORS (Aura-backend#1230, ap-23b).
//   - Uma janela só, isolada: contextIsolation, sandbox, sem Node.
//     O painel enxerga apenas window.auraDesktop (src/preload.js).
//   - Link de fora abre no navegador do computador; a janela nunca sai do
//     app (src/regrasDaJanela.js).
//   - Uma instância só: abrir de novo traz a janela que já está aberta.
//
// Desenvolvimento: AURA_DESKTOP_URL=http://localhost:8081 npm start
// abre o servidor do Expo (npx expo start --web, na raiz) em vez do pacote.
//
// Impressão direta (ap-24a) e gaveta (ap-25): src/impressao/, canais
// aura:impressao:* que só a janela do painel pode chamar.
//
// Fica para os próximos cards:
//   ap-26   atualização automática
//   ap-27   assinatura do instalador (Windows e Mac)
//   ap-28   banco local cifrado no processo principal
// ============================================================
"use strict";

const path = require("path");
const fs = require("fs");
const { app, BrowserWindow, ipcMain, net, protocol, session, shell } = require("electron");

const { resolverArquivo } = require("./arquivosDoApp");
const atualizacao = require("./atualizacao");
const {
  ORIGEM_DO_APP,
  origensPermitidas,
  podeNavegarNaJanela,
  podeAbrirNoNavegador,
  decidirJanelaNova,
  podeDarPermissao,
} = require("./regrasDaJanela");
const { iniciarBancoLocal } = require("./bancoLocal");
const { iniciarCofreFiscal } = require("./cofreFiscalNoApp");
const { criarImpressao } = require("./impressao");

const PASTA_DO_PAINEL = path.join(__dirname, "..", "app");
const URL_DE_DESENVOLVIMENTO = (process.env.AURA_DESKTOP_URL || "").trim() || null;
const ENDERECO_INICIAL = URL_DE_DESENVOLVIMENTO || ORIGEM_DO_APP + "/";
const PERMITIDAS = origensPermitidas(URL_DE_DESENVOLVIMENTO);

// Tem que ser antes do app.whenReady(). "standard" dá origem de verdade
// (app://aura) para localStorage, cookies e CORS; "secure" conta como
// https (fetch para a API https sem "conteúdo misto", crypto.subtle).
protocol.registerSchemesAsPrivileged([
  {
    scheme: "app",
    privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true },
  },
]);

let janela = null;

// ─── Uma instância só ─────────────────────────────────────────────────────
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (!janela) return;
    if (janela.isMinimized()) janela.restore();
    janela.show();
    janela.focus();
  });
  app.whenReady().then(iniciar);
}

// ─── app://aura/ → arquivo do pacote ──────────────────────────────────────
function registrarProtocolo() {
  protocol.handle("app", async (req) => {
    const achado = resolverArquivo(req.url, PASTA_DO_PAINEL);
    if (!achado) return new Response("Não encontrado", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    try {
      const conteudo = await fs.promises.readFile(achado.arquivo);
      return new Response(conteudo, {
        status: 200,
        headers: {
          "Content-Type": achado.tipo,
          "X-Content-Type-Options": "nosniff",
          // index.html sempre fresco; o resto tem hash no nome (como no
          // public/_headers do Cloudflare).
          "Cache-Control": achado.arquivo.endsWith(".html") ? "no-cache" : "public, max-age=31536000, immutable",
        },
      });
    } catch {
      return new Response("Não encontrado", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
  });
}

// ─── Permissões: negadas, menos a lista de src/regrasDaJanela.js ──────────
function registrarPermissoes() {
  const s = session.defaultSession;
  s.setPermissionRequestHandler((wc, permissao, responder, detalhes) => {
    const origem = (detalhes && detalhes.requestingUrl) || (wc && wc.getURL()) || "";
    responder(podeDarPermissao(permissao, origem, detalhes, PERMITIDAS));
  });
  s.setPermissionCheckHandler((_wc, permissao, origem, detalhes) => {
    const tipos = detalhes && detalhes.mediaType ? [detalhes.mediaType] : [];
    return podeDarPermissao(permissao, origem, { mediaTypes: tipos }, PERMITIDAS);
  });
}

// ─── Regras de navegação, para TODA página (janela principal e filhas) ────
function protegerPagina(wc) {
  const barrar = (evento, url) => {
    if (podeNavegarNaJanela(url, PERMITIDAS)) return;
    evento.preventDefault();
    if (podeAbrirNoNavegador(url)) shell.openExternal(url).catch(() => { /* sem navegador: nada a fazer */ });
  };
  wc.on("will-navigate", barrar);
  wc.on("will-redirect", barrar);
  wc.on("will-attach-webview", (evento) => evento.preventDefault());

  wc.setWindowOpenHandler(({ url }) => {
    const decisao = decidirJanelaNova(url, PERMITIDAS);
    if (decisao === "navegador") {
      shell.openExternal(url).catch(() => { /* sem navegador: nada a fazer */ });
      return { action: "deny" };
    }
    if (decisao === "janela-do-app") {
      // Recibo, certificado, etiqueta: o painel abre e chama print().
      return {
        action: "allow",
        overrideBrowserWindowOptions: {
          autoHideMenuBar: true,
          webPreferences: preferenciasSeguras(false),
        },
      };
    }
    return { action: "deny" };
  });
}

function preferenciasSeguras(comPreload) {
  const prefs = {
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    nodeIntegrationInSubFrames: false,
    webSecurity: true,
    allowRunningInsecureContent: false,
    webviewTag: false,
    spellcheck: true,
  };
  if (comPreload) {
    prefs.preload = path.join(__dirname, "preload.js");
    prefs.additionalArguments = [
      "--aura-versao=" + app.getVersion(),
      // Microsoft Store (12/12): quem atualiza é a loja, não o ap-26.
      "--aura-distribuicao=" + (process.windowsStore ? "loja" : "instalador"),
    ];
  }
  return prefs;
}

function criarJanela() {
  janela = new BrowserWindow({
    width: 1366,
    height: 860,
    minWidth: 1024,
    minHeight: 640,
    title: "Aura",
    backgroundColor: "#060816", // mesmo theme-color do public/index.html
    show: false,
    autoHideMenuBar: true,
    webPreferences: preferenciasSeguras(true),
  });
  janela.once("ready-to-show", () => janela && janela.show());
  janela.on("closed", () => { janela = null; });

  if (process.env.AURA_DESKTOP_LOG) {
    // AURA_DESKTOP_LOG=1: registra no terminal o que a página fez (teste de
    // fumaça e diagnóstico).
    const wc = janela.webContents;
    wc.on("did-finish-load", () => console.log("[aura-desktop] did-finish-load " + wc.getURL()));
    wc.on("did-fail-load", (_e, codigo, descricao, url) => console.log("[aura-desktop] did-fail-load " + codigo + " " + descricao + " " + url));
    wc.on("console-message", (evento) => console.log("[aura-desktop] console." + evento.level + " " + evento.message));
  }

  janela.loadURL(ENDERECO_INICIAL);
}

async function iniciar() {
  if (!URL_DE_DESENVOLVIMENTO && !fs.existsSync(path.join(PASTA_DO_PAINEL, "index.html"))) {
    console.error("[aura-desktop] Falta o painel em " + PASTA_DO_PAINEL + ". Rode: npm run web");
  }
  registrarProtocolo();
  registrarPermissoes();
  app.on("web-contents-created", (_e, wc) => protegerPagina(wc));
  // ap-26: pode instalar uma versão pendente antes de abrir a janela.
  await atualizacao.iniciar({ obterJanela: () => janela, desenvolvimento: !!URL_DE_DESENVOLVIMENTO })
    .catch((e) => console.error("[aura-desktop] atualização:", e && e.message));
  // ap-28: banco local cifrado aberto e migrado ANTES da janela e da ponte.
  await iniciarBancoLocal({ permitidas: PERMITIDAS });
  // ap-54b: certificado A1, senha e CSC no cofre do sistema (só o estado
  // vai para o painel).
  iniciarCofreFiscal({ permitidas: PERMITIDAS });
  criarImpressao({
    app, BrowserWindow, session, net,
    preferenciasSeguras,
    podeChamar: (url) => podeNavegarNaJanela(url, PERMITIDAS),
    log: (m) => { if (process.env.AURA_DESKTOP_LOG) console.log("[aura-desktop] " + m); },
  }).registrarCanais(ipcMain);
  criarJanela();
}

app.on("window-all-closed", () => {
  // No Mac o app continua no Dock, como os outros apps de lá.
  if (process.platform !== "darwin") app.quit();
});

app.on("activate", () => {
  if (app.isReady() && BrowserWindow.getAllWindows().length === 0) criarJanela();
});
