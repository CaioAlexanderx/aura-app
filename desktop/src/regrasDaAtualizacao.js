// ============================================================
// AURA. — app para PC (ap-26): as regras da atualização automática.
//
// Criado: 12/12/2026 (ap-26)
//
// Só decisões, sem electron e sem disco: src/atualizacao.js chama estas
// funções e faz o resto (electron-updater, IPC, arquivo de estado). O
// jest da raiz testa tudo aqui (__tests__/desktop/regrasDaAtualizacao).
//
// As quatro regras:
//   1. De onde vem a atualização: o endereço do feed (genérico, um
//      latest.yml por sistema). Padrão downloads.getaura.com.br/desktop/;
//      AURA_ATUALIZACAO_URL troca (teste com servidor local).
//   2. "No meio de uma venda": o painel avisa ocupado/livre. A marca vence
//      sozinha em 30 min, para um aviso perdido não travar a atualização
//      para sempre.
//   3. Quando instalar: nunca no meio da venda. Baixou e está livre →
//      aviso "Nova versão pronta". Instala ao fechar o app ou no clique.
//   4. Saúde e volta: a versão nova tem que dizer "saudável" (painel
//      carregou) em até 90 s. Dois inícios seguidos sem isso → a versão é
//      marcada ruim e o app volta para a anterior.
// ============================================================
"use strict";

const FEED_PADRAO = "https://downloads.getaura.com.br/desktop/";
const LIMITE_OCUPADO_MS = 30 * 60 * 1000;
const PRAZO_SAUDE_MS = 90 * 1000;
const INICIOS_SEM_SAUDE_PARA_VOLTAR = 2;
const MAX_VERSOES_RUINS = 20;

// ─── 1. Feed ──────────────────────────────────────────────────────────────

function ehLocal(host) {
  return host === "localhost" || host === "127.0.0.1" || host === "[::1]";
}

/**
 * Endereço do feed, sempre terminado em "/". https sempre; http só para
 * servidor local (teste). Valor inválido no ambiente → padrão. "0" ou
 * "desligado" → null (atualização desligada).
 */
function resolverFeed(valorDoAmbiente, padrao) {
  const base = padrao === undefined ? FEED_PADRAO : padrao;
  const v = typeof valorDoAmbiente === "string" ? valorDoAmbiente.trim() : "";
  if (!v) return base;
  if (v === "0" || v.toLowerCase() === "desligado") return null;
  let u;
  try { u = new URL(v); } catch { return base; }
  if (u.username || u.password || u.search || u.hash) return base;
  const ok = u.protocol === "https:" || (u.protocol === "http:" && ehLocal(u.hostname));
  if (!ok) return base;
  const texto = u.toString();
  return texto.endsWith("/") ? texto : texto + "/";
}

/** Pasta do feed de uma versão guardada (a volta): <feed>versoes/<versao>/ */
function feedDaVersao(feed, versao) {
  if (!feed || !versaoValida(versao)) return null;
  return feed + "versoes/" + versao + "/";
}

// ─── Versões ──────────────────────────────────────────────────────────────

function versaoValida(v) {
  return typeof v === "string" && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(v);
}

/** Compara x.y.z (pré-lançamento vem antes da versão cheia). -1, 0, 1. */
function compararVersoes(a, b) {
  const [na, pa] = String(a).split("-", 2);
  const [nb, pb] = String(b).split("-", 2);
  const xa = na.split(".").map((n) => parseInt(n, 10) || 0);
  const xb = nb.split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((xa[i] || 0) !== (xb[i] || 0)) return (xa[i] || 0) < (xb[i] || 0) ? -1 : 1;
  }
  if (pa === pb) return 0;
  if (pa === undefined) return 1;
  if (pb === undefined) return -1;
  return pa < pb ? -1 : 1;
}

// ─── 2. Ocupado (venda em andamento) ──────────────────────────────────────

/** A marca de ocupado vale só por LIMITE_OCUPADO_MS desde o último aviso. */
function estaOcupado(marca, agora, limite) {
  if (!marca || !marca.ocupado) return false;
  const desde = Number(marca.desde);
  if (!Number.isFinite(desde)) return false;
  const lim = limite === undefined ? LIMITE_OCUPADO_MS : limite;
  return agora - desde < lim;
}

/** Nova marca a partir do aviso do painel. Só aceita boolean de verdade. */
function marcarOcupado(valor, agora) {
  return valor === true ? { ocupado: true, desde: agora } : { ocupado: false, desde: null };
}

// ─── Estado guardado (userData/atualizacao.json) ──────────────────────────

function estadoVazio() {
  return {
    versao: 1,
    // Baixada e esperando a hora de instalar.
    baixada: null, // { versao }
    // Baixada e prestes a instalar: { de, para }. Vira "emTeste" no início na versão nova.
    instalando: null,
    // Versão nova rodando e ainda sem "saudável": { versao, anterior, inicios }
    emTeste: null,
    // Versões que não ficaram saudáveis: nunca mais oferecer.
    ruins: [],
    // Voltando para a anterior: { de, para }
    voltando: null,
  };
}

/** Lê o JSON guardado com tolerância: o que não reconhece, descarta. */
function normalizarEstado(bruto) {
  const e = estadoVazio();
  if (!bruto || typeof bruto !== "object") return e;
  const b = bruto;
  if (b.baixada && versaoValida(b.baixada.versao)) e.baixada = { versao: b.baixada.versao };
  if (b.instalando && versaoValida(b.instalando.de) && versaoValida(b.instalando.para)) {
    e.instalando = { de: b.instalando.de, para: b.instalando.para };
  }
  if (b.emTeste && versaoValida(b.emTeste.versao)) {
    e.emTeste = {
      versao: b.emTeste.versao,
      anterior: versaoValida(b.emTeste.anterior) ? b.emTeste.anterior : null,
      inicios: Math.max(0, Math.floor(Number(b.emTeste.inicios) || 0)),
    };
  }
  if (Array.isArray(b.ruins)) e.ruins = b.ruins.filter(versaoValida).slice(-MAX_VERSOES_RUINS);
  if (b.voltando && versaoValida(b.voltando.de) && versaoValida(b.voltando.para)) {
    e.voltando = { de: b.voltando.de, para: b.voltando.para };
  }
  return e;
}

// ─── 3. Instalar ou não ───────────────────────────────────────────────────

/** A versão do feed pode ser baixada? Só se for mais nova e não for ruim. */
function podeBaixar(versaoDoFeed, versaoAtual, ruins) {
  if (!versaoValida(versaoDoFeed) || !versaoValida(versaoAtual)) return false;
  if ((ruins || []).includes(versaoDoFeed)) return false;
  return compararVersoes(versaoDoFeed, versaoAtual) > 0;
}

/**
 * O que fazer com uma versão baixada.
 *   "nada"     não há versão baixada
 *   "esperar"  venda em andamento: nem avisa (avisa quando liberar)
 *   "avisar"   mostra "Nova versão pronta" (instala ao fechar ou no clique)
 *   "instalar" agora: pedido da pessoa, ou início do app (janela ainda
 *              fechada), ou volta para a versão anterior
 */
function decidirInstalacao({ baixada, ocupado, pedido, antesDaJanela, voltando }) {
  if (!baixada) return "nada";
  if (antesDaJanela) return "instalar";
  if (ocupado) return "esperar";
  if (pedido || voltando) return "instalar";
  return "avisar";
}

// ─── 4. Saúde e volta ─────────────────────────────────────────────────────

/**
 * No início do app: em que situação a versão que está rodando está?
 *   devolve { estado (novo), acao }
 *   acao "nenhuma"   segue normal
 *   "vigiar"         versão nova em teste: liga o prazo de saúde
 *   "voltar"         dois inícios sem saúde: volta para estado.emTeste.anterior
 */
function aoIniciar(estado, versaoAtual) {
  const e = normalizarEstado(estado);

  // Voltou mesmo para a anterior: some o "voltando".
  if (e.voltando && versaoAtual === e.voltando.para) e.voltando = null;

  // A instalação (ao fechar ou no clique) aconteceu: a versão nova entra em
  // teste. Ainda na versão de antes: a instalação segue pendente.
  if (e.instalando) {
    const { de, para } = e.instalando;
    if (versaoAtual === para) {
      e.instalando = null;
      e.emTeste = { versao: para, anterior: de, inicios: 0 };
    } else if (versaoAtual !== de) {
      e.instalando = null;
    }
  }
  // A baixada já é a que está rodando (instalou ao fechar): limpa.
  if (e.baixada && compararVersoes(e.baixada.versao, versaoAtual) <= 0) e.baixada = null;

  // A volta foi pedida e não aconteceu (instalador falhou, app fechado à
  // força): tenta de novo.
  if (e.voltando && versaoAtual === e.voltando.de) {
    e.emTeste = null;
    return { estado: e, acao: "voltar" };
  }

  if (!e.emTeste || e.emTeste.versao !== versaoAtual) {
    e.emTeste = null;
    return { estado: e, acao: "nenhuma" };
  }
  if (e.emTeste.inicios >= INICIOS_SEM_SAUDE_PARA_VOLTAR) {
    return voltarOuDesistir(e);
  }
  e.emTeste = { ...e.emTeste, inicios: e.emTeste.inicios + 1 };
  return { estado: e, acao: "vigiar" };
}

/** O painel disse "saudável": a versão em teste está aprovada. */
function aoFicarSaudavel(estado, versaoAtual) {
  const e = normalizarEstado(estado);
  if (e.emTeste && e.emTeste.versao === versaoAtual) e.emTeste = null;
  return e;
}

/** Passou o prazo sem "saudável". Volta se já foram os inícios do limite. */
function aoVencerPrazo(estado, versaoAtual) {
  const e = normalizarEstado(estado);
  if (!e.emTeste || e.emTeste.versao !== versaoAtual) return { estado: e, acao: "nenhuma" };
  if (e.emTeste.inicios >= INICIOS_SEM_SAUDE_PARA_VOLTAR) return voltarOuDesistir(e);
  return { estado: e, acao: "nenhuma" };
}

function voltarOuDesistir(e) {
  const { versao, anterior } = e.emTeste;
  if (!e.ruins.includes(versao)) e.ruins = [...e.ruins, versao].slice(-MAX_VERSOES_RUINS);
  e.emTeste = null;
  e.baixada = null;
  if (!anterior || compararVersoes(anterior, versao) >= 0) {
    // Sem anterior conhecida: só marca a versão ruim (não oferece de novo).
    return { estado: e, acao: "marcar-ruim" };
  }
  e.voltando = { de: versao, para: anterior };
  return { estado: e, acao: "voltar" };
}

/**
 * Baixou uma versão. Guarda "baixada" e, se não é a volta, "instalando"
 * (a instalação pode acontecer em qualquer fechamento do app, pelo
 * autoInstallOnAppQuit, sem passar por aqui de novo).
 */
function aoBaixar(estado, versaoBaixada, versaoAtual) {
  const e = normalizarEstado(estado);
  if (!versaoValida(versaoBaixada)) return e;
  e.baixada = { versao: versaoBaixada };
  if (!e.voltando && versaoValida(versaoAtual) && compararVersoes(versaoBaixada, versaoAtual) > 0) {
    e.instalando = { de: versaoAtual, para: versaoBaixada };
  }
  return e;
}

/** Há versão baixada esperando desde o uso anterior (app fechado à força)? */
function temPendenteNoInicio(estado, versaoAtual) {
  const e = normalizarEstado(estado);
  return !!(e.baixada && !e.voltando && !e.ruins.includes(e.baixada.versao) &&
    compararVersoes(e.baixada.versao, versaoAtual) > 0);
}

/** O que o painel recebe (evento aura:atualizacao:estado). */
function vistaParaOPainel({ baixada, ocupado, voltando }) {
  if (!baixada) return { fase: "nenhuma", versao: null };
  if (voltando) return { fase: "voltando", versao: baixada.versao };
  if (ocupado) return { fase: "esperando-venda", versao: baixada.versao };
  return { fase: "pronta", versao: baixada.versao };
}

module.exports = {
  FEED_PADRAO,
  LIMITE_OCUPADO_MS,
  PRAZO_SAUDE_MS,
  INICIOS_SEM_SAUDE_PARA_VOLTAR,
  resolverFeed,
  feedDaVersao,
  versaoValida,
  compararVersoes,
  estaOcupado,
  marcarOcupado,
  estadoVazio,
  normalizarEstado,
  podeBaixar,
  decidirInstalacao,
  aoIniciar,
  aoFicarSaudavel,
  aoVencerPrazo,
  aoBaixar,
  temPendenteNoInicio,
  vistaParaOPainel,
};
