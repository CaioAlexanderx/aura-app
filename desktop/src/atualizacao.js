// ============================================================
// AURA. — app para PC (ap-26): atualização automática que espera a venda.
//
// Criado: 12/12/2026 (ap-26)
//
// O painel vai DENTRO do instalador (desktop/app → app.asar): sem isto,
// cada mudança no painel pediria um instalador novo na mão de cada loja.
//
// Como funciona (as regras moram em src/regrasDaAtualizacao.js):
//   - Procura no feed genérico (latest.yml / latest-mac.yml) 30 s depois
//     de abrir e a cada 4 h. Versão nova e não marcada ruim → baixa em
//     segundo plano.
//   - Baixou: se o painel diz que há venda em andamento (aura:app:ocupado),
//     espera. Livre → avisa o painel ("Nova versão pronta"). Instala ao
//     fechar o app (autoInstallOnAppQuit) ou quando a pessoa clica em
//     "Reiniciar agora". Nunca reinicia sozinho no meio do turno.
//   - App fechado à força com versão baixada: instala no próximo início,
//     antes de mostrar a janela.
//   - Saúde: a versão nova tem 90 s para o painel dizer "saudável"
//     (aura:app:saudavel). Dois inícios seguidos sem isso → marca a versão
//     ruim e volta para a anterior, baixada de <feed>versoes/<anterior>/
//     com allowDowngrade (o feed guarda cada versão publicada; ver o PR).
//   - Estado em <userData>/atualizacao.json, gravado por cima de forma
//     atômica (arquivo temporário + rename).
//
// Variáveis de ambiente:
//   AURA_ATUALIZACAO_URL  troca o feed (teste com servidor local; http só
//                         em localhost). "0" desliga.
//   AURA_DESKTOP_LOG=1    registra tudo no terminal.
// ============================================================
"use strict";

const path = require("path");
const fs = require("fs");
const { app, ipcMain } = require("electron");
const R = require("./regrasDaAtualizacao");

const PRIMEIRA_BUSCA_MS = 30 * 1000;
const INTERVALO_MS = 4 * 60 * 60 * 1000;
const ESPERA_NO_INICIO_MS = 12 * 1000;

const CANAIS = {
  ocupado: "aura:app:ocupado",
  saudavel: "aura:app:saudavel",
  reiniciar: "aura:atualizacao:reiniciar",
  consultar: "aura:atualizacao:consultar",
  estado: "aura:atualizacao:estado",
};

function log(...partes) {
  if (process.env.AURA_DESKTOP_LOG) console.log("[aura-desktop] atualizacao:", ...partes);
}

// ─── Estado em disco ──────────────────────────────────────────────────────
function arquivoDoEstado() {
  return path.join(app.getPath("userData"), "atualizacao.json");
}

function lerEstado() {
  try {
    return R.normalizarEstado(JSON.parse(fs.readFileSync(arquivoDoEstado(), "utf8")));
  } catch {
    return R.estadoVazio();
  }
}

function gravarEstado(estado) {
  const final = arquivoDoEstado();
  const temp = final + "." + process.pid + ".tmp";
  try {
    fs.mkdirSync(path.dirname(final), { recursive: true });
    fs.writeFileSync(temp, JSON.stringify(estado, null, 2), "utf8");
    fs.renameSync(temp, final);
  } catch (e) {
    log("não gravou o estado", e && e.message);
    try { fs.unlinkSync(temp); } catch { /* nada */ }
  }
}

// ─── O módulo ─────────────────────────────────────────────────────────────
let atualizador = null; // electron-updater, carregado só com o app empacotado
let feed = null;
let obterJanela = () => null;
let estado = R.estadoVazio();
let marca = R.marcarOcupado(false, 0);
let timerDaMarca = null;
let instalandoAgora = false;

const versaoAtual = () => app.getVersion();
const ocupado = () => R.estaOcupado(marca, Date.now());

function carregarAtualizador() {
  try {
    return require("electron-updater").autoUpdater;
  } catch (e) {
    log("electron-updater ausente", e && e.message);
    return null;
  }
}

function salvar(novo) {
  estado = novo;
  gravarEstado(estado);
}

function avisarPainel() {
  const j = obterJanela();
  if (!j || j.isDestroyed()) return;
  j.webContents.send(CANAIS.estado, vista());
}

function vista() {
  return R.vistaParaOPainel({ baixada: estado.baixada, ocupado: ocupado(), voltando: estado.voltando });
}

function instalar() {
  if (!atualizador || instalandoAgora) return;
  instalandoAgora = true;
  log("instalando " + (estado.baixada && estado.baixada.versao));
  // silencioso no Windows; abre o app de novo depois.
  setImmediate(() => atualizador.quitAndInstall(true, true));
}

/** Reavalia o que fazer com a versão baixada (depois de baixar, ao liberar a venda, no clique). */
function reavaliar(opcoes) {
  const decisao = R.decidirInstalacao({
    baixada: estado.baixada,
    ocupado: ocupado(),
    pedido: !!(opcoes && opcoes.pedido),
    antesDaJanela: !!(opcoes && opcoes.antesDaJanela),
    voltando: !!estado.voltando,
  });
  log("decisão: " + decisao);
  if (decisao === "instalar") instalar();
  else avisarPainel();
  return decisao;
}

function procurar() {
  if (!atualizador) return Promise.resolve(null);
  return atualizador.checkForUpdates().catch((e) => {
    log("falhou a busca", e && e.message);
    return null;
  });
}

function apontarFeed() {
  if (estado.voltando) {
    const url = R.feedDaVersao(feed, estado.voltando.para);
    atualizador.allowDowngrade = true;
    atualizador.setFeedURL({ provider: "generic", url });
    log("feed da volta " + url);
  } else {
    atualizador.allowDowngrade = false;
    atualizador.setFeedURL({ provider: "generic", url: feed });
  }
}

function ligarEventos() {
  atualizador.on("update-available", (info) => {
    const v = info && info.version;
    const volta = estado.voltando;
    const serve = volta ? v === volta.para : R.podeBaixar(v, versaoAtual(), estado.ruins);
    log("feed oferece " + v + (serve ? " → baixando" : " → ignorada"));
    if (serve) atualizador.downloadUpdate().catch((e) => log("falhou o download", e && e.message));
  });
  atualizador.on("update-not-available", (info) => log("sem versão nova (" + (info && info.version) + ")"));
  atualizador.on("error", (e) => log("erro", e && e.message));
  atualizador.on("update-downloaded", (info) => {
    const v = info && info.version;
    log("baixada " + v);
    salvar(R.aoBaixar(estado, v, versaoAtual()));
    if (aoBaixarNoInicio) { aoBaixarNoInicio(); return; }
    reavaliar();
  });
}

// No início, com versão pendente: instala antes da janela, ou desiste no prazo.
let aoBaixarNoInicio = null;

function ligarIpc() {
  const daJanela = (evento) => {
    const j = obterJanela();
    return !!(j && !j.isDestroyed() && evento.sender === j.webContents);
  };

  ipcMain.on(CANAIS.ocupado, (evento, valor) => {
    if (!daJanela(evento) || typeof valor !== "boolean") return;
    const antes = ocupado();
    marca = R.marcarOcupado(valor, Date.now());
    clearTimeout(timerDaMarca);
    // A marca vence sozinha: aí reavalia (pode avisar a versão pronta).
    if (valor) timerDaMarca = setTimeout(() => reavaliar(), R.LIMITE_OCUPADO_MS + 1000);
    if (antes !== ocupado() && estado.baixada) reavaliar();
  });

  ipcMain.on(CANAIS.saudavel, (evento) => {
    if (!daJanela(evento)) return;
    if (estado.emTeste && estado.emTeste.versao === versaoAtual()) {
      log("versão " + versaoAtual() + " saudável");
      salvar(R.aoFicarSaudavel(estado, versaoAtual()));
    }
  });

  ipcMain.handle(CANAIS.consultar, (evento) => (daJanela(evento) ? vista() : null));

  ipcMain.handle(CANAIS.reiniciar, (evento) => {
    if (!daJanela(evento)) return "recusado";
    if (ocupado()) return "ocupado";
    return reavaliar({ pedido: true });
  });
}

function vigiarSaude() {
  setTimeout(() => {
    const r = R.aoVencerPrazo(estado, versaoAtual());
    if (r.acao === "nenhuma") return;
    log("versão " + versaoAtual() + " sem saúde no prazo → " + r.acao);
    salvar(r.estado);
    if (r.acao === "voltar") { apontarFeed(); procurar(); }
  }, R.PRAZO_SAUDE_MS).unref();
}

/**
 * Chamado pelo main.js antes de criar a janela. Resolve quando a janela
 * pode ser criada (se for instalar agora, o app fecha antes disso).
 */
async function iniciar(opcoes) {
  obterJanela = (opcoes && opcoes.obterJanela) || obterJanela;
  ligarIpc(); // sempre: o painel chama mesmo com a atualização desligada

  feed = R.resolverFeed(process.env.AURA_ATUALIZACAO_URL);
  // Microsoft Store (decisão de 12/12): o pacote MSIX é assinado e
  // atualizado pela loja (o Windows procura a cada 24 h). O electron-updater
  // não sabe atualizar MSIX e nem conseguiria gravar na pasta protegida do
  // pacote, então na versão da loja ele fica desligado, e a "volta para a
  // versão anterior" também (na loja quem segura versão ruim é a liberação
  // gradual do Partner Center + a versão mínima do servidor, ap-14).
  const daLoja = !!process.windowsStore;
  const desligada = !app.isPackaged || (opcoes && opcoes.desenvolvimento) || !feed || daLoja;
  if (desligada) {
    log("desligada (" + (daLoja ? "Microsoft Store: a loja atualiza" : !feed ? "AURA_ATUALIZACAO_URL=0" : "fora do instalador") + ")");
    return;
  }
  atualizador = carregarAtualizador();
  if (!atualizador) return;

  atualizador.autoDownload = false; // só baixa o que podeBaixar aprovar
  atualizador.autoInstallOnAppQuit = true;
  atualizador.autoRunAppAfterInstall = true;
  if (process.env.AURA_DESKTOP_LOG) atualizador.logger = console;

  const inicio = R.aoIniciar(lerEstado(), versaoAtual());
  salvar(inicio.estado);
  log("início na " + versaoAtual() + " → " + inicio.acao + " (feed " + feed + ")");

  ligarEventos();
  apontarFeed();

  if (inicio.acao === "vigiar") vigiarSaude();

  if (inicio.acao === "voltar" || R.temPendenteNoInicio(estado, versaoAtual())) {
    // Janela ainda fechada: ninguém está vendendo. O download já está no
    // cache do electron-updater; espera um pouco por ele e instala.
    await new Promise((resolve) => {
      const prazo = setTimeout(() => { aoBaixarNoInicio = null; resolve(); }, ESPERA_NO_INICIO_MS);
      aoBaixarNoInicio = () => {
        clearTimeout(prazo);
        aoBaixarNoInicio = null;
        reavaliar({ antesDaJanela: true });
        resolve();
      };
      procurar().then((r) => { if (!r || r.isUpdateAvailable === false) { clearTimeout(prazo); aoBaixarNoInicio = null; resolve(); } });
    });
  }

  setTimeout(procurar, PRIMEIRA_BUSCA_MS).unref();
  setInterval(procurar, INTERVALO_MS).unref();
}

module.exports = { iniciar, CANAIS };
