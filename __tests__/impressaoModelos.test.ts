// ============================================================
// ap-24c (12/12/2026): cada modelo de impressão no app para PC.
// Checklist em docs/impressao-modelos.md.
//
// 1. Etiquetas: a página exata de cada modelo sai do @page do
//    buildLabelHtml de verdade; folha A4 vai para a impressora A4; lote
//    grande pede confirmação.
// 2. Documentos A4 e bobina via openPrintWindow (OS, garantia, carnê,
//    condicional, 2ª via A4) vão para a impressora certa no PC e, no
//    NAVEGADOR, a janela abre no clique como sempre.
// 3. Barra "Imprimir / Salvar PDF" (fechamento, orçamento, holerite): no PC,
//    "Imprimir" vai direto e "Outra impressora ou PDF" abre a caixa de
//    diálogo; no navegador a janela fica intocada.
// ============================================================
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/services/instalarApp", () => ({ ehIphoneInstalado: () => false }));
jest.mock("@/components/ImpressaoNoIphone", () => ({ avisarImpressaoNoIphone: jest.fn() }));
jest.mock("@/stores/auth", () => ({ useAuthStore: { getState: () => ({ token: "tk" }) } }));

import {
  paginaDoCss, ehFolhaA4, pedidoDeEtiqueta, paginaDeEtiquetaAceita, precisaConfirmarEtiquetas,
  ETIQUETAS_SEM_CONFIRMAR, imprimirEtiquetasDireto, tipoDoCarne, ligarBarraNoDesktop,
} from "@/lib/impressaoDesktop";
import {
  buildLabelHtml, buildLabelTestHtml, LABEL_SIZE_PRESETS, LABEL_SIZE_KEYS, type LabelItem, type LabelSizeKey,
} from "@/components/screens/estoque/labels/buildLabelHtml";
import type { CustomLabelSpec } from "@/components/screens/estoque/labels/customLabel";
import { buildCashClosePdfHtml } from "@/utils/cashClosePdf";
import { buildQuoteHtml } from "@/utils/quotePdf";
import { printOs } from "@/services/serviceOrdersApi";
import { printWarranty } from "@/services/warrantiesApi";
import { printCarne, printReceipt } from "@/services/creditApi";
import { imprimirComprovanteDaCondicional } from "@/services/imprimirCondicional";

function ponte(resposta: any = { ok: true }) {
  return {
    listar: jest.fn(), configuracao: jest.fn(), salvarConfiguracao: jest.fn(),
    imprimir: jest.fn(() => Promise.resolve(resposta)),
    imprimirTeste: jest.fn(), abrirGaveta: jest.fn(),
  };
}
function virarDesktop(p: any) {
  (window as any).auraDesktop = { ehDesktop: true, versao: "0.1.0", plataforma: "win32", impressao: p };
}
const espera = () => new Promise((ok) => setTimeout(ok, 0));
const SEM = { ok: false, codigo: "SEM_IMPRESSORA", mensagem: "Nenhuma impressora escolhida." };

const ITEM: LabelItem = { name: "Blusa Linho", price: 89.9, barcode: "7891234567895", size: "M", color: "Azul", qty: 6 };

beforeAll(() => {
  let n = 0;
  (URL as any).createObjectURL = jest.fn(() => "blob:doc-" + ++n);
  (URL as any).revokeObjectURL = jest.fn();
});
beforeEach(() => {
  delete (window as any).auraDesktop;
  jest.clearAllMocks();
  (global as any).fetch = jest.fn(() => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve("<!DOCTYPE html><html><head></head><body>doc</body></html>") }));
});
afterAll(() => { delete (window as any).auraDesktop; });

describe("paginaDoCss", () => {
  test("lê o primeiro @page com mm x mm", () => {
    expect(paginaDoCss("<style>@page{margin:0;size:99mm 21mm}*{}</style>")).toEqual({ larguraMm: 99, alturaMm: 21 });
    expect(paginaDoCss("<style>@page { margin: 0; size: 72mm 82.5mm; }</style>")).toEqual({ larguraMm: 72, alturaMm: 82.5 });
  });
  test("A4 por nome, auto, bobina de altura automática ou sem @page: null", () => {
    expect(paginaDoCss("@page { size: A4; margin: 15mm; }")).toBeNull();
    expect(paginaDoCss("@page{size:80mm auto;margin:4mm}")).toBeNull();
    expect(paginaDoCss("@page { margin: 10mm 12mm; size: auto; }")).toBeNull();
    expect(paginaDoCss("<p>nada</p>")).toBeNull();
    expect(paginaDoCss(null)).toBeNull();
  });
  test("ignora um @page sem size e acha o seguinte", () => {
    expect(paginaDoCss("@page{margin:0}@page{size:50mm 30mm}")).toEqual({ larguraMm: 50, alturaMm: 30 });
  });
});

describe("etiquetas: a página de cada modelo (buildLabelHtml de verdade)", () => {
  test.each(LABEL_SIZE_KEYS.map((k) => [k]))("%s: página = largura do modelo x (passo x linhas por página)", (k) => {
    const key = k as LabelSizeKey;
    const preset = LABEL_SIZE_PRESETS[key];
    const html = buildLabelHtml([ITEM], { mode: "barcode", storeName: "Loja", showStoreName: true, labelSize: key });
    const p = paginaDoCss(html);
    expect(p).toEqual({ larguraMm: preset.pageWidthMm, alturaMm: preset.pageHeightMm * (preset.rowsPerPage || 1) });
    expect(pedidoDeEtiqueta(html)).toEqual({ tipo: "etiqueta", html, pagina: p });
  });

  test("40x25 (impressora de cupom 80 mm): 72 x 82,5 mm, em pé", () => {
    const p = paginaDoCss(buildLabelHtml([ITEM], { mode: "barcode", storeName: "", showStoreName: false, labelSize: "40x25" }));
    expect(p).toEqual({ larguraMm: 72, alturaMm: 82.5 });
    expect(p!.alturaMm).toBeGreaterThan(p!.larguraMm);
  });

  test("modo contínuo: a página tem a altura do trabalho inteiro", () => {
    const html = buildLabelHtml([{ ...ITEM, qty: 9 }], { mode: "barcode", storeName: "", showStoreName: false, labelSize: "30x25", continuous: true });
    expect(paginaDoCss(html)).toEqual({ larguraMm: 94, alturaMm: 81 }); // 3 linhas x 27 mm
  });

  test("linha de teste do rolo também tem página exata", () => {
    const html = buildLabelTestHtml({ mode: "barcode", storeName: "", showStoreName: false, labelSize: "105x21", rows: 2 });
    expect(pedidoDeEtiqueta(html)).toMatchObject({ tipo: "etiqueta", pagina: { larguraMm: 105, alturaMm: 23.5 } });
  });

  test("Minha medida em folha A4: vai para a impressora A4, sem página de etiqueta", () => {
    const folha: CustomLabelSpec = {
      id: "folha65", larguraMm: 38.2, alturaMm: 21.2, colunas: 5, espacoLadoMm: 0, espacoLinhaMm: 0,
      ajusteXMm: 0, ajusteYMm: 0, folhaA4: true, linhas: 13, margemEsquerdaMm: 9.5, margemTopoMm: 10.7,
    } as CustomLabelSpec;
    const html = buildLabelHtml([ITEM], { mode: "barcode", storeName: "", showStoreName: false, customSpec: folha } as any);
    expect(ehFolhaA4(paginaDoCss(html))).toBe(true);
    expect(pedidoDeEtiqueta(html)).toEqual({ tipo: "a4", html });
  });

  test("página fora do que a impressão direta aceita: fica na janela", () => {
    expect(paginaDeEtiquetaAceita({ larguraMm: 99, alturaMm: 6000 })).toBe(false);
    expect(pedidoDeEtiqueta("<style>@page{margin:0;size:99mm 6000mm}</style>")).toBeNull();
    expect(pedidoDeEtiqueta("<p>sem @page</p>")).toBeNull();
  });

  test(`lote: até ${ETIQUETAS_SEM_CONFIRMAR} direto; acima, confirmação`, () => {
    expect(precisaConfirmarEtiquetas(1)).toBe(false);
    expect(precisaConfirmarEtiquetas(ETIQUETAS_SEM_CONFIRMAR)).toBe(false);
    expect(precisaConfirmarEtiquetas(ETIQUETAS_SEM_CONFIRMAR + 1)).toBe(true);
  });

  test("NAVEGADOR: imprimirEtiquetasDireto devolve navegador, ponte nunca chamada", async () => {
    const html = buildLabelHtml([ITEM], { mode: "barcode", storeName: "", showStoreName: false, labelSize: "99x21" });
    expect(await imprimirEtiquetasDireto(html)).toBe("navegador");
  });

  test("PC: manda tipo etiqueta e a página do modelo", async () => {
    const p = ponte();
    virarDesktop(p);
    const html = buildLabelHtml([ITEM], { mode: "barcode", storeName: "", showStoreName: false, labelSize: "58mm" });
    expect(await imprimirEtiquetasDireto(html)).toBe("impresso");
    expect(p.imprimir).toHaveBeenCalledWith({ tipo: "etiqueta", html, pagina: { larguraMm: 58, alturaMm: 84 } });
  });

  test("PC sem impressora de etiqueta: navegador (a janela de sempre)", async () => {
    virarDesktop(ponte(SEM));
    const html = buildLabelHtml([ITEM], { mode: "barcode", storeName: "", showStoreName: false, labelSize: "99x21" });
    expect(await imprimirEtiquetasDireto(html)).toBe("navegador");
  });
});

describe("carnê: tipo pelo formato", () => {
  test("A4 → a4; bobina, 58 ou nada → cupom", () => {
    expect(tipoDoCarne("a4")).toBe("a4");
    expect(tipoDoCarne("A4")).toBe("a4");
    expect(tipoDoCarne("bobina")).toBe("cupom");
    expect(tipoDoCarne("58")).toBe("cupom");
    expect(tipoDoCarne(undefined)).toBe("cupom");
  });
});

describe("documentos por openPrintWindow", () => {
  function janelaFalsa() {
    return { document: { open: jest.fn(), write: jest.fn(), close: jest.fn() }, location: { href: "" }, close: jest.fn() } as any;
  }

  test("NAVEGADOR: OS abre a janela no clique, antes do fetch, como sempre", async () => {
    const abrir = jest.spyOn(window, "open").mockReturnValue(janelaFalsa());
    const p = printOs("c1", "os1");
    expect(abrir).toHaveBeenCalledTimes(1);
    // A janela abre ANTES do fetch (ainda dentro do gesto do clique).
    expect(abrir.mock.invocationCallOrder[0]).toBeLessThan((global as any).fetch.mock.invocationCallOrder[0]);
    await p;
    abrir.mockRestore();
  });

  test.each([
    ["OS", () => printOs("c1", "os1"), "a4"],
    ["garantia", () => printWarranty("c1", "g1"), "a4"],
    ["carnê A4", () => printCarne("c1", "cli1", { format: "a4" }), "a4"],
    ["carnê bobina", () => printCarne("c1", "cli1"), "cupom"],
    ["recibo do crediário", () => printReceipt("c1", "tx1"), "cupom"],
    ["condicional A4", () => imprimirComprovanteDaCondicional("c1", "cd1", "a4"), "a4"],
    ["condicional bobina", () => imprimirComprovanteDaCondicional("c1", "cd1", "bobina"), "cupom"],
  ])("PC: %s vai direto para a impressora %s, sem janela", async (_nome, chamar, tipo) => {
    const p = ponte();
    virarDesktop(p);
    const abrir = jest.spyOn(window, "open");
    await (chamar as () => Promise<any>)();
    expect(abrir).not.toHaveBeenCalled();
    expect(p.imprimir).toHaveBeenCalledWith(expect.objectContaining({ tipo }));
    abrir.mockRestore();
  });
});

describe("barra Imprimir / Salvar PDF (ligarBarraNoDesktop)", () => {
  // Uma janela de revisão de verdade (iframe do jsdom, mesma origem).
  function janelaCom(html: string) {
    const f = document.createElement("iframe");
    document.body.appendChild(f);
    const win: any = f.contentWindow;
    win.document.open();
    win.document.write(html);
    win.document.close();
    // O jsdom não roda o <script> do documento escrito; o auraImprimir de
    // sempre é este (o da utils/printBar chama window.print()).
    win.auraImprimir = jest.fn();
    win.alert = jest.fn();
    return win;
  }
  const FECHAMENTO = () => buildCashClosePdfHtml({
    companyName: "Loja", operatorName: "Ana", openedAtIso: "2026-12-12T11:00:00Z", closedAtIso: "2026-12-12T21:00:00Z",
    salesCount: 3, newCustomersCount: 0, grossRevenue: 300, entradasTotal: 300, trocoInicial: 100, vendasEmDinheiro: 50,
    dinheiroEsperado: 150, dinheiroContado: 150, diferenca: 0, paymentMix: [{ label: "Pix", amount: 250 }, { label: "Dinheiro", amount: 50 }],
  } as any);

  test("NAVEGADOR: não mexe em nada (janela byte a byte)", () => {
    const win = janelaCom(FECHAMENTO());
    const antes = win.document.documentElement.outerHTML;
    const original = win.auraImprimir;
    expect(ligarBarraNoDesktop(win)).toBe(false);
    expect(win.document.documentElement.outerHTML).toBe(antes);
    expect(win.auraImprimir).toBe(original);
  });

  test("PC: Imprimir vai direto para a A4; Outra impressora ou PDF abre a caixa de diálogo", async () => {
    const p = ponte();
    virarDesktop(p);
    const win = janelaCom(FECHAMENTO());
    const original = win.auraImprimir;
    expect(ligarBarraNoDesktop(win)).toBe(true);
    const botoes = win.document.querySelectorAll(".no-print button");
    expect(Array.from(botoes).map((b: any) => b.textContent)).toEqual(["Imprimir", "Outra impressora ou PDF"]);
    win.auraImprimir(botoes[0]);
    await espera();
    expect(p.imprimir).toHaveBeenCalledTimes(1);
    const pedido = (p.imprimir.mock.calls[0] as any[])[0];
    expect(pedido.tipo).toBe("a4");
    expect(pedido.html).toMatch(/^<!DOCTYPE html>/);
    expect(pedido.html).toContain("Fechamento de caixa");
    expect(original).not.toHaveBeenCalled();
    (botoes[1] as any).click();
    expect(original).toHaveBeenCalledTimes(1);
  });

  test("PC sem impressora A4 escolhida: Imprimir cai na caixa de diálogo de sempre", async () => {
    virarDesktop(ponte(SEM));
    const win = janelaCom(buildQuoteHtml({ companyName: "Loja", items: [{ name: "Cimento", qty: 2, unitPrice: 30 }], total: 60 } as any));
    const original = win.auraImprimir;
    expect(ligarBarraNoDesktop(win)).toBe(true);
    win.auraImprimir(win.document.querySelector("button"));
    await espera(); await espera();
    expect(original).toHaveBeenCalledTimes(1);
  });

  test("PC com a impressora desligada: avisa na própria janela, sem diálogo", async () => {
    virarDesktop(ponte({ ok: false, codigo: "IMPRESSORA_OFFLINE", mensagem: "A impressora está desligada." }));
    const win = janelaCom(FECHAMENTO());
    const original = win.auraImprimir;
    ligarBarraNoDesktop(win);
    win.auraImprimir(win.document.querySelector("button"));
    await espera(); await espera();
    expect(win.alert).toHaveBeenCalledWith("A impressora está desligada.");
    expect(original).not.toHaveBeenCalled();
  });

  test("holerite (botão solto .no-print): o botão novo também é .no-print", () => {
    virarDesktop(ponte());
    const win = janelaCom('<!DOCTYPE html><html><head></head><body><button type="button" class="print-btn no-print" onclick="auraImprimir(this)">Imprimir / Salvar PDF</button><p>holerite</p></body></html>');
    expect(ligarBarraNoDesktop(win)).toBe(true);
    const novo = win.document.querySelector('[data-aura-dialogo="1"]');
    expect(novo.className).toBe("no-print");
    expect(novo.getAttribute("style")).toContain("display:block");
  });

  test("janela sem a barra (ou sem auraImprimir): false", () => {
    virarDesktop(ponte());
    const win = janelaCom("<!DOCTYPE html><html><body><p>sem barra</p></body></html>");
    expect(ligarBarraNoDesktop(win)).toBe(false);
    delete win.auraImprimir;
    expect(ligarBarraNoDesktop(win)).toBe(false);
    expect(ligarBarraNoDesktop(null)).toBe(false);
  });
});
