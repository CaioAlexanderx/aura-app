// ============================================================
// AURA. — app para PC (ap-24a): teste de fumaça da impressão direta.
//
// Criado: 12/12/2026 (ap-24a)
//
// Roda o MESMO caminho do app (src/impressao: janela invisível, sessão
// própria, window.print desligado, espera de imagens, medida da altura) com
// um cupom de verdade (lib/cupom + fixtures) e:
//   - sempre: salva em PDF (printToPDF com as mesmas medidas) e confere a
//     largura da página (80 mm = 226,77 pt);
//   - com AURA_IMPRESSORA=<nome>: manda também para a impressora, sem
//     caixa de diálogo (bancada do req-08: Elgin USB + gaveta);
//   - com AURA_GAVETA=1 junto: abre a gaveta por essa impressora.
//
//   cd desktop && npx electron scripts/fumaca-impressao.js
//   (Linux sem tela: xvfb-run -a npx electron scripts/fumaca-impressao.js)
//
// Sai com código 0 se tudo deu certo; imprime um resumo JSON no fim.
// ============================================================
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { app, BrowserWindow, protocol, session } = require("electron");

const { criarImpressao } = require("../src/impressao");
const { mesclar, configuracaoVazia } = require("../src/impressao/configuracao");
const { opcoesDoPdf } = require("../src/impressao/pagina");
const { paginaDeTeste } = require("../src/impressao/paginaDeTeste");

const RAIZ = path.resolve(__dirname, "..", "..");
const { cupom } = require(path.join(RAIZ, "lib", "cupom"));
const casos = require(path.join(RAIZ, "lib", "cupom", "fixtures", "casos.json"));

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

const SAIDA = process.env.AURA_FUMACA_SAIDA || fs.mkdtempSync(path.join(os.tmpdir(), "aura-fumaca-"));
// impressao.json do teste fica na pasta do teste, nunca na do app de verdade.
app.setPath("userData", path.join(SAIDA, "dados"));

function preferenciasSeguras() {
  return { contextIsolation: true, sandbox: true, nodeIntegration: false, nodeIntegrationInSubFrames: false, webSecurity: true, allowRunningInsecureContent: false, webviewTag: false };
}

// Largura/altura da primeira página do PDF, em pontos (MediaBox).
function tamanhoDaPagina(pdf) {
  const m = /\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/.exec(pdf.toString("latin1"));
  return m ? { larguraPt: Number(m[3]) - Number(m[1]), alturaPt: Number(m[4]) - Number(m[2]) } : null;
}

function contarPaginas(pdf) {
  return (pdf.toString("latin1").match(/\/Type\s*\/Page[^s]/g) || []).length;
}

async function main() {
  const logs = [];
  const imp = criarImpressao({ app, BrowserWindow, session, net: require("electron").net, preferenciasSeguras, log: (m) => logs.push(m) });
  const resumo = { saida: SAIDA, casos: [] };

  // Uma janela só para listar (o getPrintersAsync é do webContents).
  const lista = new BrowserWindow({ show: false, webPreferences: preferenciasSeguras() });
  await lista.loadURL("about:blank");
  resumo.impressoras = (await imp.api.listar(lista.webContents)).impressoras;

  const config = mesclar(configuracaoVazia(), { cupom: { papel: Number(process.env.AURA_PAPEL) === 58 ? 58 : 80 } });
  let dialogoChamado = false;

  for (const nome of ["dinheiro-com-troco", "varios-pagamentos-desconto-e-obs", "crediario-com-parcelas-e-logo"]) {
    const c = casos[nome];
    // autoprint: true → o HTML traz o autoPrintScript, que chamaria window.print().
    const html = cupom.receiptHTML(Object.assign({}, c, { options: Object.assign({}, c.options, { autoprint: true }) }));
    const r = await imp.renderizar({ tipo: "cupom", html }, config, "PDF", async (wc, opcoes) => {
      // Espera o autoPrintScript rodar (250 ms + 50 ms) e confere que o
      // window.print da página é o nosso "não faz nada".
      await new Promise((ok) => setTimeout(ok, 600));
      const desligado = await wc.executeJavaScript("String(window.print).indexOf('[native code]') === -1");
      if (!desligado) dialogoChamado = true;
      const pdf = await wc.printToPDF(opcoesDoPdf(opcoes));
      const arquivo = path.join(SAIDA, nome + ".pdf");
      fs.writeFileSync(arquivo, pdf);
      return { ok: true, arquivo, opcoes, pagina: tamanhoDaPagina(pdf), paginas: contarPaginas(pdf), printDesligado: desligado };
    });
    resumo.casos.push(Object.assign({ nome }, r));
  }

  // Página de teste do cupom, também em PDF.
  const teste = await imp.renderizar({ tipo: "cupom", html: paginaDeTeste({ tipo: "cupom", papel: config.cupom.papel, nomeDaLoja: "Loja Exemplo", agora: new Date() }) }, config, "PDF", async (wc, opcoes) => {
    const pdf = await wc.printToPDF(opcoesDoPdf(opcoes));
    const arquivo = path.join(SAIDA, "pagina-de-teste.pdf");
    fs.writeFileSync(arquivo, pdf);
    return { ok: true, arquivo, pagina: tamanhoDaPagina(pdf), paginas: contarPaginas(pdf) };
  });
  resumo.casos.push(Object.assign({ nome: "pagina-de-teste" }, teste));

  // Impressora de verdade (bancada req-08).
  const nomeDaImpressora = (process.env.AURA_IMPRESSORA || "").trim();
  if (nomeDaImpressora) {
    await imp.api.salvarConfiguracao(lista.webContents, { impressoras: { cupom: nomeDaImpressora }, gaveta: { ligada: process.env.AURA_GAVETA === "1", impressora: nomeDaImpressora } });
    const c = casos["dinheiro-com-troco"];
    resumo.impressoraDeVerdade = await imp.api.imprimir(lista.webContents, { tipo: "cupom", html: cupom.receiptHTML(Object.assign({}, c, { options: { autoprint: true } })) });
    resumo.teste = await imp.api.imprimirTeste(lista.webContents, { tipo: "cupom", nomeDaLoja: "Loja Exemplo" });
    if (process.env.AURA_GAVETA === "1") resumo.gaveta = await imp.api.abrirGaveta(lista.webContents);
  }
  // Impressora que não existe: tem de dar código, não travar.
  resumo.semImpressora = await imp.api.imprimir(lista.webContents, { tipo: "etiqueta", html: "<p>x</p>" });

  resumo.logs = logs;
  resumo.dialogoChamado = dialogoChamado;
  const ok80 = resumo.casos.every((c) => c.ok && c.pagina && Math.abs(c.pagina.larguraPt - (config.cupom.papel === 58 ? 164.41 : 226.77)) < 1 && c.paginas === 1);
  resumo.ok = ok80 && !dialogoChamado && resumo.casos.every((c) => c.printDesligado !== false);
  console.log(JSON.stringify(resumo, null, 2));
  lista.destroy();
  app.exit(resumo.ok ? 0 : 1);
}

app.whenReady().then(main).catch((e) => { console.error(e); app.exit(2); });
