/**
 * @jest-environment node
 */
// ============================================================
// ap-24c (12/12/2026): a página de cada modelo no processo principal do app
// para PC (desktop/src/impressao/pagina.js e pedidos.js, sem electron).
// Etiqueta com a página exata do modelo, em mícrons e sem margem; A4 e
// bobina como no ap-24a. O teste de fumaça (desktop/scripts/
// fumaca-modelos.js) confere as mesmas medidas no PDF do Electron.
// ============================================================
/* eslint-disable @typescript-eslint/no-var-requires */
const pagina = require("../../desktop/src/impressao/pagina");
const pedidos = require("../../desktop/src/impressao/pedidos");
const { configuracaoVazia } = require("../../desktop/src/impressao/configuracao");
/* eslint-enable @typescript-eslint/no-var-requires */

const config = configuracaoVazia();

describe("paginaValida", () => {
  test.each([
    [{ larguraMm: 99, alturaMm: 21 }, { larguraMm: 99, alturaMm: 21 }],
    [{ larguraMm: 72, alturaMm: 82.5 }, { larguraMm: 72, alturaMm: 82.5 }],
    [{ larguraMm: 94, alturaMm: 27.123 }, { larguraMm: 94, alturaMm: 27.12 }],
    [{ larguraMm: "58", alturaMm: "84" }, { larguraMm: 58, alturaMm: 84 }],
  ])("%j vale", (entrada, esperado) => {
    expect(pagina.paginaValida(entrada)).toEqual(esperado);
  });

  test.each([
    null, undefined, "99x21", [99, 21], {}, { larguraMm: 99 }, { larguraMm: NaN, alturaMm: 21 },
    { larguraMm: 9, alturaMm: 21 }, { larguraMm: 99, alturaMm: 9.9 }, { larguraMm: 331, alturaMm: 21 },
    { larguraMm: 99, alturaMm: 5001 }, { larguraMm: Infinity, alturaMm: 21 },
  ])("%j não vale", (entrada) => {
    expect(pagina.paginaValida(entrada)).toBeNull();
  });

  test("em mícrons, arredondado", () => {
    expect(pagina.paginaEmMicrons({ larguraMm: 72, alturaMm: 82.5 })).toEqual({ width: 72000, height: 82500 });
    expect(pagina.paginaEmMicrons({ larguraMm: 94, alturaMm: 27.12 })).toEqual({ width: 94000, height: 27120 });
  });
});

describe("opcoesDeImpressao por modelo", () => {
  test("etiqueta COM página: tamanho exato, sem margem, sem o padrão do driver", () => {
    const o = pagina.opcoesDeImpressao({ tipo: "etiqueta", impressora: "Argox OS-214", config, pagina: { larguraMm: 105, alturaMm: 23.5 } });
    expect(o.pageSize).toEqual({ width: 105000, height: 23500 });
    expect(o.margins).toEqual({ marginType: "none" });
    expect(o.usePrinterDefaultPageSize).toBeUndefined();
    expect(o.scaleFactor).toBeUndefined(); // 100%
    expect(o.silent).toBe(true);
    expect(o.color).toBe(false);
  });

  test("etiqueta SEM página (página de teste): o papel do driver, como no ap-24a", () => {
    const o = pagina.opcoesDeImpressao({ tipo: "etiqueta", impressora: "Zebra", config });
    expect(o.usePrinterDefaultPageSize).toBe(true);
    expect(o.pageSize).toBeUndefined();
    expect(o.margins).toEqual({ marginType: "none" });
  });

  test("etiqueta com página fora da medida: o papel do driver (nunca uma página absurda)", () => {
    const o = pagina.opcoesDeImpressao({ tipo: "etiqueta", impressora: "Zebra", config, pagina: { larguraMm: 2, alturaMm: 2 } });
    expect(o.usePrinterDefaultPageSize).toBe(true);
  });

  test("A4: página A4, margens do documento, em cores; a página da etiqueta não vaza", () => {
    const o = pagina.opcoesDeImpressao({ tipo: "a4", impressora: "HP", config, pagina: { larguraMm: 99, alturaMm: 21 } });
    expect(o.pageSize).toBe("A4");
    expect(o.margins).toEqual({ marginType: "default" });
    expect(o.color).toBe(true);
  });

  test("cupom continua com a largura da bobina e a altura medida", () => {
    const o = pagina.opcoesDeImpressao({ tipo: "cupom", impressora: "Elgin", config, alturaPx: 378, pagina: { larguraMm: 99, alturaMm: 21 } });
    expect(o.pageSize.width).toBe(80000);
  });

  test("janela invisível da etiqueta tem a largura da página", () => {
    expect(pagina.larguraDaJanela("etiqueta", 80, { larguraMm: 99, alturaMm: 21 })).toBe(pagina.mmParaPx(99));
    expect(pagina.larguraDaJanela("etiqueta", 80)).toBe(pagina.mmParaPx(110));
    expect(pagina.larguraDaJanela("a4", 80, { larguraMm: 99, alturaMm: 21 })).toBe(pagina.mmParaPx(210));
  });

  test("PDF da etiqueta: mesma página em polegadas e margem zero", () => {
    const o = pagina.opcoesDeImpressao({ tipo: "etiqueta", impressora: "PDF", config, pagina: { larguraMm: 50.8, alturaMm: 25.4 } });
    const pdf = pagina.opcoesDoPdf(o);
    expect(pdf.pageSize).toEqual({ width: 2, height: 1 });
    expect(pdf.margins).toEqual({ top: 0, bottom: 0, left: 0, right: 0 });
  });

  test("PDF do A4 e do cupom: margem do documento (sem margins)", () => {
    expect(pagina.opcoesDoPdf(pagina.opcoesDeImpressao({ tipo: "a4", impressora: "PDF", config })).margins).toBeUndefined();
    expect(pagina.opcoesDoPdf(pagina.opcoesDeImpressao({ tipo: "cupom", impressora: "PDF", config, alturaPx: 300 })).margins).toBeUndefined();
  });
});

describe("validarPedido: página", () => {
  test("etiqueta com página válida passa (arredondada)", () => {
    const r = pedidos.validarPedido({ tipo: "etiqueta", html: "<p>x</p>", pagina: { larguraMm: 94, alturaMm: 27.004 } });
    expect(r).toEqual({ ok: true, pedido: { tipo: "etiqueta", html: "<p>x</p>", pagina: { larguraMm: 94, alturaMm: 27 } } });
  });

  test("sem página continua valendo (e não ganha a chave)", () => {
    const r = pedidos.validarPedido({ tipo: "etiqueta", html: "<p>x</p>" });
    expect(r.ok).toBe(true);
    expect("pagina" in r.pedido).toBe(false);
  });

  test("página fora da medida ou em outro papel: recusado", () => {
    expect(pedidos.validarPedido({ tipo: "etiqueta", html: "<p>x</p>", pagina: { larguraMm: 1000, alturaMm: 21 } })).toEqual({ ok: false, motivo: "página da etiqueta fora da medida" });
    expect(pedidos.validarPedido({ tipo: "etiqueta", html: "<p>x</p>", pagina: "99x21" })).toEqual({ ok: false, motivo: "página da etiqueta fora da medida" });
    expect(pedidos.validarPedido({ tipo: "a4", html: "<p>x</p>", pagina: { larguraMm: 99, alturaMm: 21 } })).toEqual({ ok: false, motivo: "página só na etiqueta" });
    expect(pedidos.validarPedido({ tipo: "cupom", html: "<p>x</p>", pagina: { larguraMm: 80, alturaMm: 100 } })).toEqual({ ok: false, motivo: "página só na etiqueta" });
  });
});
