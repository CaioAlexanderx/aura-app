// ============================================================
// AURA. — app para PC (ap-24c): margem e escala de cada modelo de impressão,
// sem impressora.
//
// Criado: 12/12/2026 (ap-24c; checklist em docs/impressao-modelos.md)
//
// Roda o MESMO caminho da impressão direta (src/impressao: janela
// invisível, sessão própria, window.print desligado, espera de fontes e
// imagens) com o HTML dos geradores DE VERDADE do painel (etiquetas de cada
// modelo, fechamento de caixa, orçamento, consumo da comanda) e, se
// AURA_BACKEND apontar para o aura-backend, também os do servidor (garantia,
// OS, carnê A4, DANFE NFC-e A4/80 mm). Para cada modelo:
//   1. pedido montado pelo painel (lib/impressaoDesktop: pedidoDeEtiqueta,
//      tipo do papel), opções pelo processo principal (pagina.js);
//   2. printToPDF com as mesmas medidas (opcoesDoPdf);
//   3. confere a página (MediaBox) e o número de páginas;
//   4. rasteriza a 1ª página (pdftoppm, 300 dpi, cinza) e mede a caixa do
//      que foi impresso: nada encostado na borda (corte) e, na etiqueta, a
//      largura impressa igual à da tabela na tela (escala 100%, sem
//      "ajustar à página").
//
//   cd desktop && xvfb-run -a npx electron scripts/fumaca-modelos.js
//   AURA_BACKEND=../../aura-backend   geradores do servidor também
//   AURA_JSBARCODE=<JsBarcode.all.min.js>  serve o JsBarcode do CDN de um
//                 arquivo (máquina sem internet); sem ele, a rede.
//   AURA_IMPRESSORA_ETIQUETA=<nome> e/ou AURA_IMPRESSORA_A4=<nome>: manda
//                 também cada modelo para essa impressora, pelo caminho do
//                 IPC (api.imprimir: webContents.print silencioso). Bancada:
//                 a impressora de verdade; sem hardware, uma fila CUPS
//                 "raw" num socket que grava o trabalho (o PDF que o
//                 Chromium mandou) e confere a página dele.
//
//   AURA_FUMACA_DEBUG=1 mostra cada modelo no stderr.
//
// Sai com código 0 se todos os modelos passaram; imprime um resumo JSON.
// ============================================================
"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const Module = require("module");
const childProcess = require("child_process");
const { app, BrowserWindow, protocol, session } = require("electron");

const { criarImpressao } = require("../src/impressao");
const { mesclar, configuracaoVazia } = require("../src/impressao/configuracao");
const { opcoesDoPdf } = require("../src/impressao/pagina");

const RAIZ = path.resolve(__dirname, "..", "..");
const SAIDA = process.env.AURA_FUMACA_SAIDA || fs.mkdtempSync(path.join(os.tmpdir(), "aura-modelos-"));
app.setPath("userData", path.join(SAIDA, "dados"));

protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

// ─── carregar os geradores .ts do painel (sucrase + alias "@/") ──────────
const STUBS = {
  "react-native": { Platform: { OS: "web", select: (o) => o.web || o.default } },
  "@/components/Toast": { toast: { success() {}, error() {}, info() {}, warning() {} } },
};
function ligarTs() {
  const { transform } = require(path.join(RAIZ, "node_modules", "sucrase"));
  const resolver = Module._resolveFilename;
  Module._resolveFilename = function (pedido, pai, ...resto) {
    if (STUBS[pedido]) return "stub:" + pedido;
    if (pedido.startsWith("@/")) {
      const base = path.join(RAIZ, pedido.slice(2));
      for (const ext of ["", ".ts", ".tsx", ".js", "/index.ts", "/index.js"]) {
        if (fs.existsSync(base + ext) && fs.statSync(base + ext).isFile()) return base + ext;
      }
    }
    return resolver.call(this, pedido, pai, ...resto);
  };
  for (const [nome, valor] of Object.entries(STUBS)) {
    const m = new Module("stub:" + nome);
    m.exports = valor;
    m.loaded = true;
    Module._cache["stub:" + nome] = m;
  }
  for (const ext of [".ts", ".tsx"]) {
    require.extensions[ext] = function (m, arquivo) {
      const codigo = fs.readFileSync(arquivo, "utf8");
      const r = transform(codigo, { transforms: ["typescript", "imports", "jsx"], filePath: arquivo });
      m._compile(r.code, arquivo);
    };
  }
}

// ─── PDF: página e contagem ────────────────────────────────────────────────
const PT_POR_MM = 72 / 25.4;
function paginas(pdf) {
  const t = pdf.toString("latin1");
  const caixas = [];
  const re = /\/MediaBox\s*\[\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\]/g;
  let m;
  while ((m = re.exec(t)) !== null) caixas.push({ larguraPt: Number(m[3]) - Number(m[1]), alturaPt: Number(m[4]) - Number(m[2]) });
  return { primeira: caixas[0] || null, total: (t.match(/\/Type\s*\/Page[^s]/g) || []).length };
}

// ─── PGM: caixa do que foi impresso (pixel < 200) na 1ª página ────────────
const DPI = 300;
function caixaImpressa(arquivoPdf) {
  const base = arquivoPdf.replace(/\.pdf$/, "");
  childProcess.execFileSync("pdftoppm", ["-r", String(DPI), "-gray", "-f", "1", "-l", "1", "-singlefile", arquivoPdf, base]);
  const buf = fs.readFileSync(base + ".pgm");
  // Cabeçalho P5: "P5\n<l> <a>\n255\n"
  const cab = /^P5\s+(\d+)\s+(\d+)\s+(\d+)\s/.exec(buf.toString("latin1", 0, 64));
  if (!cab) return null;
  const l = Number(cab[1]), a = Number(cab[2]);
  const dados = buf.subarray(cab[0].length);
  let x0 = l, y0 = a, x1 = -1, y1 = -1;
  for (let y = 0; y < a; y++) {
    const linha = y * l;
    for (let x = 0; x < l; x++) {
      if (dados[linha + x] < 200) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
  }
  const mm = (px) => Math.round((px * 25.4 / DPI) * 10) / 10;
  if (x1 < 0) return { vazia: true, larguraMm: mm(l), alturaMm: mm(a) };
  return {
    larguraMm: mm(l), alturaMm: mm(a),
    esquerdaMm: mm(x0), topoMm: mm(y0), direitaMm: mm(l - 1 - x1), baseMm: mm(a - 1 - y1),
    conteudoLarguraMm: mm(x1 - x0 + 1),
  };
}

// ─── os modelos ────────────────────────────────────────────────────────────
function modelosDoPainel() {
  const etq = require(path.join(RAIZ, "components/screens/estoque/labels/buildLabelHtml.ts"));
  const { pedidoDeEtiqueta } = require(path.join(RAIZ, "lib/impressaoDesktop.ts"));
  const { buildCashClosePdfHtml } = require(path.join(RAIZ, "utils/cashClosePdf.ts"));
  const { buildQuoteHtml } = require(path.join(RAIZ, "utils/quotePdf.ts"));
  const { htmlDoConsumo } = require(path.join(RAIZ, "utils/comanda.ts"));

  const ITEM = { name: "Blusa Linho Manga Longa", price: 189.9, barcode: "7891234567895", size: "M", color: "#1e3a8a", qty: 1 };
  const modelos = [];
  function etiqueta(nome, opts, qtd) {
    const preset = opts.customSpec ? null : etq.LABEL_SIZE_PRESETS[opts.labelSize];
    const html = etq.buildLabelHtml([Object.assign({}, ITEM, { qty: qtd })], Object.assign({ mode: "barcode", storeName: "Loja Exemplo", showStoreName: true }, opts));
    const pedido = pedidoDeEtiqueta(html);
    let paginasEsperadas = null;
    if (preset) {
      const linhas = Math.ceil(qtd / preset.cols);
      paginasEsperadas = opts.continuous ? 1 : Math.ceil(linhas / (preset.rowsPerPage || 1));
    }
    modelos.push({ nome, grupo: "etiqueta", pedido, paginasEsperadas, larguraTabelaMm: preset ? preset.pageWidthMm : null });
  }
  for (const k of etq.LABEL_SIZE_KEYS) {
    const p = etq.LABEL_SIZE_PRESETS[k];
    etiqueta("etiqueta " + k, { labelSize: k }, p.cols * (p.rowsPerPage || 1) * 2); // 2 páginas cheias
  }
  etiqueta("etiqueta 99x21 QR", { labelSize: "99x21", mode: "qr" }, 3);
  etiqueta("etiqueta 30x25 contínua (9)", { labelSize: "30x25", continuous: true }, 9);
  etiqueta("etiqueta 40x25 preço no cartão", { labelSize: "40x25" }, 2);
  modelos[modelos.length - 1].pedido = pedidoDeEtiqueta(etq.buildLabelHtml([Object.assign({}, ITEM, { qty: 2, cardPrice: 199.9 })], { mode: "barcode", storeName: "Loja", showStoreName: true, labelSize: "40x25" }));
  // Minha medida: rolo 50x30 e folha A4 de 65 (Pimaco).
  etiqueta("minha medida 50x30 (rolo)", { customSpec: { id: "m1", larguraMm: 50, alturaMm: 30, colunas: 1, espacoLadoMm: 0, espacoLinhaMm: 2, ajusteXMm: 0, ajusteYMm: 0 } }, 2);
  etiqueta("minha medida folha A4 65", { customSpec: { id: "f65", larguraMm: 38.2, alturaMm: 21.2, colunas: 5, espacoLadoMm: 2.5, espacoLinhaMm: 0, ajusteXMm: 0, ajusteYMm: 0, folhaA4: true, linhas: 13, margemEsquerdaMm: 4.5, margemTopoMm: 10.7 } }, 20);
  modelos[modelos.length - 1].paginasEsperadas = 1;

  modelos.push({ nome: "fechamento de caixa", grupo: "a4", pedido: { tipo: "a4", html: buildCashClosePdfHtml({
    companyName: "Loja Exemplo", companyCnpj: "12.345.678/0001-90", operatorName: "Ana", sessaoLabel: "#00184",
    openedAtIso: "2026-12-12T11:00:00Z", closedAtIso: "2026-12-12T21:00:00Z", salesCount: 42, newCustomersCount: 3,
    grossRevenue: 5230.5, entradasTotal: 5100, trocoInicial: 200, vendasEmDinheiro: 830, suprimentos: 100, sangrias: 300,
    dinheiroEsperado: 830, dinheiroContado: 825, diferenca: -5, observacao: "Faltaram R$ 5",
    paymentMix: [{ label: "Pix", amount: 2500 }, { label: "Crédito", amount: 1400 }, { label: "Débito", amount: 370 }, { label: "Dinheiro", amount: 830 }],
  }) }, paginasEsperadas: 1 });
  const itens = [];
  for (let i = 1; i <= 30; i++) itens.push({ name: "Produto de orçamento número " + i, qty: i % 4 + 1, unitPrice: 12.5 * i });
  modelos.push({ nome: "orçamento (30 itens)", grupo: "a4", pedido: { tipo: "a4", html: buildQuoteHtml({ companyName: "Loja Exemplo", customerName: "Maria", items: itens, total: 9999, validityDays: 7 }) }, paginasEsperadas: null });
  const comanda = { id: "c1", number: 12, name: "Mesa 4", status: "open", opened_at: "2026-12-12T20:00:00Z", items_count: 3, subtotal: 96, items: [
    { id: "i1", product_id: null, variant_id: null, name: "Pizza grande", unit: null, quantity: 1, unit_price: 70, total: 70 },
    { id: "i2", product_id: null, variant_id: null, name: "Refrigerante 2L", unit: null, quantity: 2, unit_price: 13, total: 26 },
  ] };
  modelos.push({ nome: "consumo da comanda (80 mm)", grupo: "cupom", pedido: { tipo: "cupom", html: htmlDoConsumo({ comanda, loja: "Loja Exemplo", taxaPct: 10, agora: new Date("2026-12-12T21:00:00Z") }) }, paginasEsperadas: 1 });
  return modelos;
}

function modelosDoServidor(dir) {
  const modelos = [];
  const req = (f) => require(path.join(dir, "src", "utils", f));
  const empresa = { trade_name: "Loja Exemplo", legal_name: "Loja Exemplo LTDA", cnpj: "12345678000190", address_street: "Rua A", address_number: "10", address_city: "São José dos Campos", address_state: "SP", inscricao_estadual: "123" };
  const tentar = (nome, grupo, tipo, fazer, achado) => {
    try { modelos.push({ nome, grupo, pedido: { tipo, html: fazer() }, paginasEsperadas: 1, achado }); }
    catch (e) { modelos.push({ nome, grupo, erroNoGerador: String((e && e.message) || e) }); }
  };
  tentar("garantia (A4)", "a4", "a4", () => req("buildWarrantyHtml").buildWarrantyHtml({
    warranty: { warranty_number: 7, code: "K7M4Q9XD", sale_number: 12, created_at: "2026-09-30T17:22:00Z", customer_name: "Maria Souza", customer_cpf: "32397192829", customer_phone: "5512988327114", terms_text: null },
    items: [{ product_name: "Galaxy J5", serial: "3563", quantity: 1, unit_price: 290, days: 365, starts_on: "2026-09-30", expires_on: "2027-09-30" }],
    company: empresa, brand: {},
  }));
  tentar("ordem de serviço (A4)", "a4", "a4", () => req("buildServiceOrderHtml").buildServiceOrderHtml({
    os: { id: "os-1", os_number: 81, status: "aberta", customer_name: "João", device: "Notebook", problem: "Não liga", created_at: "2026-12-12T12:00:00Z", estimated_amount: 350 },
    items: [{ description: "Troca de fonte", quantity: 1, unit_price: 250, total_price: 250 }], company: empresa, brand: {},
  }));
  tentar("carnê (A4)", "a4", "a4", () => req("buildCarneA4Html").buildCarneA4Html({
    company: empresa, customer: { name: "Maria Souza", cpf: "32397192829" }, now: new Date("2026-12-12T12:00:00Z"),
    groups: [{ account_name: "Carnê", installments: [1, 2, 3].map((n) => ({ id: "p" + n, number: n, total: 3, due_date: "2027-0" + n + "-10", amount_due: 100, status: "pending" })) }],
  }));
  tentar("DANFE NFC-e (A4)", "a4", "a4", () => req("buildDanfeNfceA4Html").buildDanfeNfceA4Html({
    emission: { items: [{ description: "Camiseta", quantity: 2, unit_price: 50, total: 100 }], total_products: 100, total_nfce: 100, numero: 12, serie: 1, chave_acesso: "35261212345678000190650010000000121000000121", payments: [{ method: "pix", amount: 100 }], status: "authorized", created_at: "2026-12-12T12:00:00Z" },
    company: empresa,
  }));
  tentar("DANFE NFC-e (80 mm)", "cupom", "cupom", () => req("buildDanfeNfceHtml").buildDanfeNfceHtml({
    emission: { items: [{ description: "Camiseta", quantity: 2, unit_price: 50, total: 100 }], total_products: 100, total_nfce: 100, numero: 12, serie: 1, chave_acesso: "35261212345678000190650010000000121000000121", payments: [{ method: "pix", amount: 100 }], status: "authorized", created_at: "2026-12-12T12:00:00Z" },
    company: empresa,
  // Achado do ap-24c (docs/impressao-modelos.md): o @page dele é margin:0 e
  // o texto começa a ~2 mm da borda, fora dos 72 mm que a cabeça de 80 mm
  // alcança. Igual no navegador; a correção é no aura-backend.
  }), "DANFE NFC-e 80 mm com @page margin:0 (aura-backend)");
  return modelos;
}

// ─── conferência de cada modelo ────────────────────────────────────────────
const A4 = { larguraPt: 595.28, alturaPt: 841.89 };
function conferir(modelo, r, config) {
  const falhas = [];
  const pg = r.pagina;
  if (!pg) falhas.push("PDF sem MediaBox");
  const perto = (a, b, tol) => Math.abs(a - b) <= tol;
  let esperado = null;
  if (modelo.pedido.tipo === "a4") esperado = A4;
  else if (modelo.pedido.tipo === "etiqueta") esperado = { larguraPt: modelo.pedido.pagina.larguraMm * PT_POR_MM, alturaPt: modelo.pedido.pagina.alturaMm * PT_POR_MM };
  else esperado = { larguraPt: (config.cupom.papel === 58 ? 58 : 80) * PT_POR_MM, alturaPt: null };
  if (pg && !perto(pg.larguraPt, esperado.larguraPt, 1)) falhas.push("largura " + pg.larguraPt.toFixed(1) + " pt, esperado " + esperado.larguraPt.toFixed(1));
  if (pg && esperado.alturaPt && !perto(pg.alturaPt, esperado.alturaPt, 1)) falhas.push("altura " + pg.alturaPt.toFixed(1) + " pt, esperado " + esperado.alturaPt.toFixed(1));
  if (modelo.paginasEsperadas && r.paginas !== modelo.paginasEsperadas) falhas.push(r.paginas + " página(s), esperado " + modelo.paginasEsperadas);
  const c = r.caixa;
  if (!c || c.vazia) falhas.push("página em branco");
  else {
    // Borda: nada colado (< 0,3 mm) na borda = conteúdo cortado ou encolhido para caber.
    const borda = modelo.pedido.tipo === "etiqueta" ? 0 : 3;
    for (const lado of ["esquerdaMm", "direitaMm", "topoMm"]) {
      if (c[lado] < borda) falhas.push("conteúdo a " + c[lado] + " mm da borda (" + lado.replace("Mm", "") + ")");
    }
    // Escala: a tabela de etiquetas medida na tela (CSS mm) = a impressa.
    if (r.tabelaNaTelaMm && modelo.larguraTabelaMm) {
      if (!perto(r.tabelaNaTelaMm, modelo.larguraTabelaMm, 0.3)) falhas.push("tabela " + r.tabelaNaTelaMm + " mm na tela, modelo " + modelo.larguraTabelaMm);
      if (c.conteudoLarguraMm > modelo.larguraTabelaMm + 0.3) falhas.push("impresso mais largo que a página do modelo");
    }
    if (r.barrasNaTelaMm && r.barrasImpressasMm && !perto(r.barrasNaTelaMm, r.barrasImpressasMm, 0.4)) {
      falhas.push("código de barras " + r.barrasImpressasMm + " mm no papel, " + r.barrasNaTelaMm + " mm na tela (escala)");
    }
  }
  return falhas;
}

// Largura do 1º código de barras (SVG) impresso: a faixa preta mais larga da
// linha do meio do 1º SVG. Simples: o bbox de pixels escuros dentro do
// retângulo do SVG na 1ª página.
function larguraDasBarrasImpressas(arquivoPdf, svg) {
  if (!svg) return null;
  const buf = fs.readFileSync(arquivoPdf.replace(/\.pdf$/, ".pgm"));
  const cab = /^P5\s+(\d+)\s+(\d+)\s+(\d+)\s/.exec(buf.toString("latin1", 0, 64));
  const l = Number(cab[1]);
  const dados = buf.subarray(cab[0].length);
  const px = (mm) => Math.round(mm * DPI / 25.4);
  // Linha no terço de cima das barras (os dígitos ficam embaixo).
  const y = px(svg.topoMm + svg.alturaMm * 0.3);
  let x0 = -1, x1 = -1;
  for (let x = Math.max(0, px(svg.esquerdaMm) - px(2)); x < Math.min(l, px(svg.esquerdaMm + svg.larguraMm) + px(2)); x++) {
    if (dados[y * l + x] < 128) { if (x0 < 0) x0 = x; x1 = x; }
  }
  return x0 < 0 ? null : Math.round(((x1 - x0 + 1) * 25.4 / DPI) * 100) / 100;
}

const MEDIR_NA_TELA = "(function(){var mm=25.4/96;var t=document.getElementById('labelsTable')||document.querySelector('.folha table')||document.querySelector('table');" +
  "var s=document.querySelector('svg[data-code]');var b=null;" +
  "if(s){var r=s.getBoundingClientRect();" +
  // Largura das barras: do 1º ao último <rect> preto do SVG.
  "var rs=[].slice.call(s.querySelectorAll('rect')).filter(function(x){return getComputedStyle(x).fill==='rgb(0, 0, 0)';});" +
  "if(rs.length){var a=rs[0].getBoundingClientRect(),z=rs[rs.length-1].getBoundingClientRect();b={esquerdaMm:r.left*mm,topoMm:r.top*mm,larguraMm:r.width*mm,alturaMm:r.height*mm,barrasMm:(z.right-a.left)*mm,barrasEsqMm:a.left*mm};}}" +
  "return {tabelaMm:t?Math.round(t.getBoundingClientRect().width*mm*100)/100:null,svg:b};})()";

async function main() {
  ligarTs();
  const logs = [];
  const imp = criarImpressao({ app, BrowserWindow, session, net: require("electron").net, preferenciasSeguras, log: (m) => logs.push(m) });
  const config = mesclar(configuracaoVazia(), { cupom: { papel: 80 } });

  // Rede hermética na sessão da impressão: JsBarcode do arquivo, fontes do
  // Google e o resto respondem 404 na hora (a fonte cai no Arial reserva).
  const jsbarcode = process.env.AURA_JSBARCODE && fs.existsSync(process.env.AURA_JSBARCODE) ? fs.readFileSync(process.env.AURA_JSBARCODE) : null;
  if (jsbarcode) {
    const sessao = session.fromPartition("aura-impressao", { cache: false });
    sessao.protocol.handle("https", (req) => {
      if (/JsBarcode\.all\.min\.js$/.test(req.url)) return new Response(jsbarcode, { headers: { "Content-Type": "application/javascript" } });
      return new Response("", { status: 404 });
    });
  }

  let modelos = modelosDoPainel();
  const dirBackend = process.env.AURA_BACKEND ? path.resolve(process.env.AURA_BACKEND) : null;
  if (dirBackend && fs.existsSync(path.join(dirBackend, "src", "utils"))) modelos = modelos.concat(modelosDoServidor(dirBackend));

  const resumo = { saida: SAIDA, jsbarcodeLocal: !!jsbarcode, modelos: [] };
  let n = 0;
  for (const modelo of modelos) {
    if (modelo.erroNoGerador) { resumo.modelos.push({ nome: modelo.nome, ok: null, pulado: "gerador pediu outros dados: " + modelo.erroNoGerador }); continue; }
    if (!modelo.pedido) { resumo.modelos.push({ nome: modelo.nome, ok: false, falhas: ["o painel não montou pedido direto (ficaria na janela)"] }); continue; }
    if (process.env.AURA_FUMACA_DEBUG) console.error("modelo:", modelo.nome);
    const arquivo = path.join(SAIDA, String(++n).padStart(2, "0") + "-" + modelo.nome.replace(/[^a-z0-9]+/gi, "-").toLowerCase() + ".pdf");
    const r = await imp.renderizar(modelo.pedido, config, "PDF", async (wc, opcoes) => {
      // Medida com o CSS de impressão (sem a barra e o guia da tela), na
      // largura da página: o lugar do código de barras no papel.
      let tela = null;
      try {
        wc.debugger.attach("1.3");
        await wc.debugger.sendCommand("Emulation.setEmulatedMedia", { media: "print" });
        tela = await wc.executeJavaScript(MEDIR_NA_TELA);
        await wc.debugger.sendCommand("Emulation.setEmulatedMedia", { media: "" });
      } catch (e) { if (process.env.AURA_FUMACA_DEBUG) console.error("cdp:", e.message); } finally { try { if (wc.debugger.isAttached()) wc.debugger.detach(); } catch { /* já solto */ } }
      const pdf = await wc.printToPDF(opcoesDoPdf(opcoes));
      fs.writeFileSync(arquivo, pdf);
      const pg = paginas(pdf);
      return { ok: true, opcoes, pagina: pg.primeira, paginas: pg.total, tela };
    });
    if (!r.ok) { resumo.modelos.push({ nome: modelo.nome, ok: false, falhas: ["renderizar: " + r.codigo + " " + (r.detalhe || "")] }); continue; }
    r.caixa = caixaImpressa(arquivo);
    r.tabelaNaTelaMm = r.tela && r.tela.tabelaMm;
    if (r.tela && r.tela.svg) {
      r.barrasNaTelaMm = Math.round(r.tela.svg.barrasMm * 100) / 100;
      r.barrasImpressasMm = larguraDasBarrasImpressas(arquivo, r.tela.svg);
    }
    const falhas = conferir(modelo, r, config);
    resumo.modelos.push({
      nome: modelo.nome, tipo: modelo.pedido.tipo, ok: falhas.length === 0 ? true : modelo.achado ? "achado" : false, falhas,
      achado: falhas.length && modelo.achado ? modelo.achado : undefined,
      pageSize: r.opcoes.pageSize, margens: r.opcoes.margins && r.opcoes.margins.marginType,
      paginaMm: r.pagina ? { largura: Math.round(r.pagina.larguraPt / PT_POR_MM * 10) / 10, altura: Math.round(r.pagina.alturaPt / PT_POR_MM * 10) / 10 } : null,
      paginas: r.paginas, bordasMm: r.caixa && !r.caixa.vazia ? { esq: r.caixa.esquerdaMm, dir: r.caixa.direitaMm, topo: r.caixa.topoMm, base: r.caixa.baseMm } : null,
      tabelaNaTelaMm: r.tabelaNaTelaMm || undefined, barrasNaTelaMm: r.barrasNaTelaMm, barrasImpressasMm: r.barrasImpressasMm, arquivo,
    });
  }
  // Impressora de verdade (ou fila CUPS de teste), pelo caminho do IPC.
  const naImpressora = { etiqueta: (process.env.AURA_IMPRESSORA_ETIQUETA || "").trim(), a4: (process.env.AURA_IMPRESSORA_A4 || "").trim() };
  if (naImpressora.etiqueta || naImpressora.a4) {
    const lista = new BrowserWindow({ show: false, webPreferences: preferenciasSeguras() });
    await lista.loadURL("about:blank");
    await imp.api.salvarConfiguracao(lista.webContents, { impressoras: { etiqueta: naImpressora.etiqueta || null, a4: naImpressora.a4 || null } });
    resumo.naImpressora = [];
    for (const modelo of modelos) {
      if (!modelo.pedido || !naImpressora[modelo.pedido.tipo]) continue;
      const r = await imp.api.imprimir(lista.webContents, modelo.pedido);
      resumo.naImpressora.push({ nome: modelo.nome, impressora: naImpressora[modelo.pedido.tipo], pagina: modelo.pedido.pagina || "A4", resultado: r });
    }
    lista.destroy();
  }

  resumo.logs = logs;
  resumo.ok = resumo.modelos.every((m) => m.ok !== false) && (resumo.naImpressora || []).every((x) => x.resultado && x.resultado.ok);
  console.log(JSON.stringify(resumo, null, 2));
  app.exit(resumo.ok ? 0 : 1);
}

function preferenciasSeguras() {
  return { contextIsolation: true, sandbox: true, nodeIntegration: false, nodeIntegrationInSubFrames: false, webSecurity: true, allowRunningInsecureContent: false, webviewTag: false };
}

// Cada papel abre e fecha a sua janela invisível; sem isto, a 1ª a fechar
// encerraria o app (no app de verdade a janela do painel fica aberta).
app.on("window-all-closed", () => { /* fica: o main() decide a saída */ });

app.whenReady().then(main).catch((e) => { console.error(e); app.exit(2); });
