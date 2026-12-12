// ============================================================
// AURA. — app para PC (ap-24a): imprimir direto, sem caixa de diálogo.
//
// Criado: 12/12/2026 (ap-24a, impressão direta; ap-25, gaveta)
//
// Só a cola com o Electron. As decisões estão nos módulos puros ao lado,
// testados pelo jest da raiz (__tests__/desktop/impressao*.test.ts):
//   impressoras.js   lista e palpite térmica/etiqueta
//   configuracao.js  o impressao.json deste computador
//   pagina.js        tamanho da página, margens, window.print desligado
//   pedidos.js       o que o painel pode pedir (IPC)
//   erros.js         códigos e mensagens
//   fila.js          uma impressão de cada vez
//   gaveta.js        pulso ESC/POS (ap-25)
//   paginaDeTeste.js a página "Imprimir teste"
//
// Como um papel sai:
//   1. pedido validado (tipo, html OU url da API da Aura, cópias e, na
//      etiqueta, a página exata do modelo: ap-24c);
//   2. impressora do tipo na configuração; sem ela → SEM_IMPRESSORA (o
//      painel volta para a janela de sempre); fora da lista do sistema →
//      IMPRESSORA_NAO_ENCONTRADA; offline conhecido → IMPRESSORA_OFFLINE;
//   3. o HTML ganha um window.print que não faz nada antes de qualquer
//      script (o autoPrintScript do cupom abriria a caixa de diálogo);
//   4. janela invisível numa sessão SÓ DELA (partição em memória, sem
//      localStorage nem cookies do painel), endereço app://impressao/<n>,
//      servido da memória. Mesmas travas da janela principal (sandbox,
//      contextIsolation, sem Node, sem preload); JavaScript ligado (papel
//      que monta pedaço por script continua igual ao do navegador);
//   5. espera fontes e imagens (teto 3 s), mede a altura, imprime com
//      webContents.print({ silent: true, deviceName, ... });
//   6. fecha a janela. Tudo numa fila: um papel de cada vez.
// ============================================================
"use strict";

const fs = require("fs");
const path = require("path");
const childProcess = require("child_process");
const net = require("net");

const { normalizarLista, SCRIPT_DA_LISTA_WINDOWS, lerListaDoWindows, lerPadraoDoLpstat } = require("./impressoras");
const { lerTexto, paraTexto, sugerirPadroes, configuracaoVazia } = require("./configuracao");
const { larguraDaJanela, opcoesDeImpressao, opcoesDoPdf, prepararHtml, scriptDeEspera, mmParaPx } = require("./pagina");
const { validarPedido, validarTipo, validarConfiguracao, origensDaApi } = require("./pedidos");
const { erro, erroDoPrint } = require("./erros");
const { criarFila, comTempo } = require("./fila");
const gaveta = require("./gaveta");
const { paginaDeTeste } = require("./paginaDeTeste");

const CANAL = "aura:impressao:";
const PARTICAO = "aura-impressao"; // sem "persist:": só na memória
const HOST_DA_IMPRESSAO = "impressao";
const TETO_CARREGAR_MS = 20000;
const TETO_ESPERA_MS = 3000;
const TETO_IMPRIMIR_MS = 60000;
const VALIDADE_DOS_EXTRAS_MS = 60000;
const MAX_RESPOSTA = 2 * 1024 * 1024;

/**
 * @param {{ app, BrowserWindow, session, net: object, ipcMain?, podeChamar?: (url: string) => boolean,
 *           preferenciasSeguras: (comPreload: boolean) => object, log?: (m: string) => void }} e
 */
function criarImpressao(e) {
  const { app, BrowserWindow, session } = e;
  const log = e.log || (() => {});
  const plataforma = process.platform;
  const origens = origensDaApi(process.env.AURA_API_URL);
  const fila = criarFila();
  const arquivo = () => path.join(app.getPath("userData"), "impressao.json");

  // ─── configuração (arquivo do computador) ───────────────────────────────
  let config = null;
  async function lerConfiguracao() {
    if (config) return config;
    let textoDoArquivo = "";
    try { textoDoArquivo = await fs.promises.readFile(arquivo(), "utf8"); } catch { /* primeira vez */ }
    config = lerTexto(textoDoArquivo);
    return config;
  }
  async function gravarConfiguracao(nova) {
    const destino = arquivo();
    const tmp = destino + "." + process.pid + ".tmp";
    await fs.promises.mkdir(path.dirname(destino), { recursive: true });
    await fs.promises.writeFile(tmp, paraTexto(nova), "utf8");
    await fs.promises.rename(tmp, destino); // atômico: nunca meio arquivo
    config = nova;
    return nova;
  }

  // ─── sessão e protocolo só da impressão ─────────────────────────────────
  let sessao = null;
  const documentos = new Map(); // "/<n>" → html
  let proximo = 1;
  function sessaoDaImpressao() {
    if (sessao) return sessao;
    sessao = session.fromPartition(PARTICAO, { cache: false });
    sessao.setPermissionRequestHandler((_wc, _p, responder) => responder(false));
    sessao.setPermissionCheckHandler(() => false);
    sessao.protocol.handle("app", (req) => {
      let u;
      try { u = new URL(req.url); } catch { u = null; }
      const html = u && u.host === HOST_DA_IMPRESSAO ? documentos.get(u.pathname) : undefined;
      if (html === undefined) return new Response("Não encontrado", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
      return new Response(html, { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } });
    });
    return sessao;
  }

  // ─── lista de impressoras ───────────────────────────────────────────────
  let extras = { padrao: null, windows: null, em: 0 };
  function rodarParaTexto(arquivoExe, args, tetoMs) {
    return new Promise((resolver) => {
      childProcess.execFile(arquivoExe, args, { timeout: tetoMs, windowsHide: true, maxBuffer: 1024 * 1024, encoding: "utf8" }, (falha, saida) => {
        resolver(falha ? "" : String(saida || ""));
      });
    });
  }
  async function lerExtras(forcar) {
    if (!forcar && Date.now() - extras.em < VALIDADE_DOS_EXTRAS_MS) return extras;
    if (plataforma === "win32") {
      const saida = await rodarParaTexto("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", gaveta.scriptCodificado(SCRIPT_DA_LISTA_WINDOWS)], 8000);
      const lido = lerListaDoWindows(saida);
      extras = { padrao: lido.padrao, windows: Object.keys(lido.windows).length ? lido.windows : null, em: Date.now() };
    } else {
      const saida = await rodarParaTexto("lpstat", ["-d"], 4000);
      extras = { padrao: lerPadraoDoLpstat(saida), windows: null, em: Date.now() };
    }
    return extras;
  }
  async function listarCom(wc, forcar) {
    const [infos, ex] = await Promise.all([wc.getPrintersAsync(), lerExtras(forcar).catch(() => extras)]);
    return normalizarLista(infos, ex);
  }

  /** Configuração atual, com a sugestão automática da primeira vez. */
  async function configuracaoComPadroes(wc) {
    const atual = await lerConfiguracao();
    if (atual.detectada) return atual;
    const lista = await listarCom(wc, false);
    const sugerida = sugerirPadroes(atual, lista);
    if (sugerida.detectada) {
      try { await gravarConfiguracao(sugerida); log("impressoras sugeridas: " + JSON.stringify(sugerida.impressoras)); } catch (falha) { log("não gravou impressao.json: " + falha); }
    }
    return sugerida;
  }

  // ─── buscar o papel pela URL (só a API da Aura; ver pedidos.js) ─────────
  async function buscarHtml(url) {
    const resp = await comTempo(e.net.fetch(url, { redirect: "error", cache: "no-store" }), TETO_CARREGAR_MS);
    if (!resp.ok) return { erro: erro("FALHOU", "o servidor respondeu " + resp.status) };
    const texto = await resp.text();
    if (texto.length > MAX_RESPOSTA) return { erro: erro("PEDIDO_INVALIDO", "papel grande demais") };
    return { html: texto };
  }

  /**
   * Monta o papel na janela invisível e entrega a `saida(wc, opcoes)`.
   * O teste de fumaça (scripts/fumaca-impressao.js) usa este mesmo caminho
   * com saída em PDF.
   */
  async function renderizar(pedido, cfg, impressora, saida) {
    let html = pedido.html;
    let base = null;
    if (pedido.url) {
      const r = await buscarHtml(pedido.url);
      if (r.erro) return r.erro;
      html = r.html;
      base = pedido.url;
    }
    const caminho = "/" + proximo++ + ".html";
    documentos.set(caminho, prepararHtml(html, base));
    const largura = larguraDaJanela(pedido.tipo, cfg.cupom.papel, pedido.pagina);
    const janela = new BrowserWindow({
      show: false,
      width: largura,
      height: 200, // baixa de propósito: a medida é do conteúdo, não da janela
      useContentSize: true,
      webPreferences: Object.assign({}, e.preferenciasSeguras(false), {
        session: sessaoDaImpressao(),
        javascript: true,
        backgroundThrottling: false,
        spellcheck: false,
      }),
    });
    const wc = janela.webContents;
    // Nada de janela nova saindo do papel.
    wc.setWindowOpenHandler(() => ({ action: "deny" }));
    try {
      await comTempo(janela.loadURL("app://" + HOST_DA_IMPRESSAO + caminho), TETO_CARREGAR_MS);
      let alturaPx = 0;
      try {
        const medida = await comTempo(wc.executeJavaScript(scriptDeEspera(TETO_ESPERA_MS), true), TETO_ESPERA_MS + 3000);
        alturaPx = medida && Number(medida.alturaPx) > 0 ? Number(medida.alturaPx) : 0;
        if (medida && medida.imagensPendentes) log("imagem não carregou em " + TETO_ESPERA_MS + " ms; imprimindo sem ela");
      } catch (falha) { log("não mediu a altura: " + ((falha && falha.message) || (falha && falha.tempoEsgotado ? "tempo esgotado" : falha))); }
      // Sem medida, uma folha de 297 mm: sobra papel, mas não corta o cupom.
      if (!alturaPx) alturaPx = mmParaPx(297);
      const opcoes = opcoesDeImpressao({ tipo: pedido.tipo, impressora, copias: pedido.copias || (pedido.tipo === "cupom" ? cfg.cupom.copias : 1), config: cfg, alturaPx, pagina: pedido.pagina });
      return await comTempo(saida(wc, opcoes), TETO_IMPRIMIR_MS);
    } catch (falha) {
      if (falha && falha.tempoEsgotado) return erro("TEMPO_ESGOTADO");
      return erro("FALHOU", (falha && falha.message) || String(falha));
    } finally {
      documentos.delete(caminho);
      try { if (!janela.isDestroyed()) janela.destroy(); } catch { /* já fechou */ }
    }
  }

  function saidaNaImpressora(wc, opcoes) {
    return new Promise((resolver) => {
      wc.print(opcoes, (sucesso, motivo) => resolver(sucesso ? { ok: true } : erroDoPrint(motivo)));
    });
  }

  async function imprimirAgora(pedido, wcDaLista) {
    const cfg = await configuracaoComPadroes(wcDaLista);
    const impressora = cfg.impressoras[pedido.tipo];
    if (!impressora) return erro("SEM_IMPRESSORA");
    const infos = await wcDaLista.getPrintersAsync();
    if (!infos.some((i) => i && i.name === impressora)) return erro("IMPRESSORA_NAO_ENCONTRADA", impressora);
    // Situação só se for recente (lista aberta há pouco): nunca atrasamos a
    // venda esperando o PowerShell. E atualiza no fundo para a próxima.
    const recente = Date.now() - extras.em < VALIDADE_DOS_EXTRAS_MS ? extras : null;
    if (!recente) lerExtras(true).catch(() => {});
    if (recente) {
      const st = normalizarLista(infos, recente).find((i) => i.nome === impressora);
      if (st && st.status === "offline") return erro("IMPRESSORA_OFFLINE", impressora);
    }
    const r = await renderizar(pedido, cfg, impressora, saidaNaImpressora);
    log("impressão " + pedido.tipo + " em " + impressora + ": " + (r.ok ? "ok" : r.codigo + " " + (r.detalhe || "")));
    return r;
  }

  // ─── API (o que o IPC chama) ────────────────────────────────────────────
  const api = {
    async listar(wc) {
      return { ok: true, impressoras: await listarCom(wc, true) };
    },
    async configuracao(wc) {
      return { ok: true, configuracao: await configuracaoComPadroes(wc) };
    },
    async salvarConfiguracao(wc, entrada) {
      const atual = await configuracaoComPadroes(wc);
      const nova = validarConfiguracao(entrada, atual);
      if (!nova) return erro("PEDIDO_INVALIDO", "configuração inválida");
      nova.detectada = true;
      await gravarConfiguracao(nova);
      return { ok: true, configuracao: nova };
    },
    imprimir(wc, entrada) {
      const v = validarPedido(entrada, origens);
      if (!v.ok) return Promise.resolve(erro("PEDIDO_INVALIDO", v.motivo));
      return fila.adicionar(() => imprimirAgora(v.pedido, wc));
    },
    async imprimirTeste(wc, entrada) {
      const tipo = entrada && typeof entrada === "object" ? entrada.tipo : entrada;
      if (!validarTipo(tipo)) return erro("PEDIDO_INVALIDO", "tipo desconhecido");
      const cfg = await configuracaoComPadroes(wc);
      const nomeDaLoja = entrada && typeof entrada.nomeDaLoja === "string" ? entrada.nomeDaLoja.slice(0, 120) : "";
      const html = paginaDeTeste({ tipo, papel: cfg.cupom.papel, nomeDaLoja, impressora: cfg.impressoras[tipo] || "", agora: new Date(), versao: app.getVersion() });
      return fila.adicionar(() => imprimirAgora({ tipo, html, copias: 1 }, wc));
    },
    async abrirGaveta(wc) {
      const cfg = await configuracaoComPadroes(wc);
      // Na fila: depois do cupom que está saindo, nunca no meio dele.
      return fila.adicionar(() => gaveta.abrirGaveta(cfg, { spawn: childProcess.spawn, net, plataforma, env: process.env }))
        .then((r) => { log("gaveta: " + (r.ok ? "ok" : r.codigo + " " + (r.detalhe || ""))); return r; });
    },
  };

  /** Liga os canais aura:impressao:* (só a janela do painel pode chamar). */
  function registrarCanais(ipcMain) {
    const nomes = ["listar", "configuracao", "salvarConfiguracao", "imprimir", "imprimirTeste", "abrirGaveta"];
    for (const nome of nomes) {
      ipcMain.handle(CANAL + nome, async (evento, entrada) => {
        const quem = (evento.senderFrame && evento.senderFrame.url) || "";
        if (e.podeChamar && !e.podeChamar(quem)) return erro("PEDIDO_INVALIDO", "origem não permitida");
        try {
          return await api[nome](evento.sender, entrada);
        } catch (falha) {
          log("impressão: erro em " + nome + ": " + ((falha && falha.stack) || falha));
          return erro("FALHOU", (falha && falha.message) || String(falha));
        }
      });
    }
  }

  return { api, registrarCanais, renderizar, opcoesDoPdf, configuracaoVazia, lerConfiguracao };
}

module.exports = { criarImpressao, CANAL };
