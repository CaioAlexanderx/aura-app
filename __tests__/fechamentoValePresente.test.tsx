// ============================================================
// AURA. — "Vale-presente vendido" no fechamento do caixa (22/12/2026)
//
// O dinheiro do vale entrou no caixa, mas não é venda (parecer, condição 8):
// aparece numa linha separada de "Vendas". O valor já está na forma em que
// foi pago e em Entradas; a linha só explica a diferença.
//   1. Sem vale: relatório, conta e prévia iguais aos de antes.
//   2. Com vale: um quadro a mais no papel e uma linha na prévia.
//   3. Num dia com troca, a conta Vendas → Entradas continua fechando.
//   4. Reimpressão: o detalhe da sessão leva o valor.
// ============================================================
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/services/api", () => ({ request: jest.fn() }));
import fs from "fs";
import path from "path";
import React from "react";
import renderer, { act } from "react-test-renderer";
import { buildCashClosePdfHtml } from "@/utils/cashClosePdf";
import { dadosDoFechamentoReimpresso } from "@/utils/fechamentoReimpresso";
import { contaDoFechamento, linhasDaDiferenca, valorDaDiferenca } from "@/utils/trocasDoFechamento";
import { VendasPorForma } from "@/components/screens/pdv/VendasPorForma";
import { ENTRADAS_SEM_TROCA } from "./__fixtures__/cashClose/entradasSemTroca";
import { comAssinatura } from "./__fixtures__/cashClose/comAssinatura";

const { nome, data } = ENTRADAS_SEM_TROCA[0];
const antes = comAssinatura(fs.readFileSync(path.join(__dirname, "__fixtures__", "cashClose", nome + ".html"), "utf8"));

test("sem vale: o relatório é o de antes, byte a byte", () => {
  expect(buildCashClosePdfHtml({ ...data, valePresenteVendido: 0 })).toBe(antes);
  expect(buildCashClosePdfHtml({ ...data, valePresenteVendido: undefined })).toBe(antes);
});

test("com vale: um quadro a mais; Vendas e Entradas não mudam", () => {
  const html = buildCashClosePdfHtml({ ...data, valePresenteVendido: 100 });
  expect(html).toMatch(/Vale-presente vendido<\/div><div class="v">R\$\s?100,00</);
  expect(html.replace(/<div class="kpi"><div class="l">Vale-presente vendido<\/div><div class="v">[^<]*<\/div><\/div>/, "")).toBe(antes);
});

test("reimpressão lê o valor do detalhe da sessão", () => {
  const base: any = { id: "0f5e2c1a-0000-0000-0000-000000000000", opened_at: "2026-12-22T12:00:00.000Z" };
  expect(dadosDoFechamentoReimpresso({ ...base, vale_presente_vendido: "100.00" }, { companyName: "Ateliê da Bia" }).valePresenteVendido).toBe(100);
  expect(dadosDoFechamentoReimpresso(base, { companyName: "Ateliê da Bia" }).valePresenteVendido).toBe(0);
});

describe("a conta de Vendas até Entradas, num dia com troca", () => {
  const trocas: any[] = [{
    id: "t1", created_at: "2026-12-22T15:00:00Z", tipo: "troca", devolvidos: [], levados: [],
    recebido: { total: 10, metodos: [{ method: "pix", amount: 10 }] }, devolvido_cliente: { total: 0, metodos: [] }, credito_carteira: 0,
  }];
  test("com vale: linha própria e nada sobra para os ajustes", () => {
    const c = contaDoFechamento({ vendas: 200, entradas: 310, trocas, valeVendido: 100 });
    expect(c.linhas.map((l) => [l.chave, l.valor])).toEqual([["vendas", 200], ["vale", 100], ["diferenca", 10]]);
    expect(c.linhas[1].rotulo).toBe("+ Vale-presente vendido");
  });
  test("sem vale: as linhas de sempre", () => {
    const c = contaDoFechamento({ vendas: 200, entradas: 210, trocas });
    expect(c.linhas.map((l) => l.chave)).toEqual(["vendas", "diferenca"]);
  });
});

describe("compra e troca pagas com vale-presente", () => {
  const fmt = (n: number) => "R$ " + n.toFixed(2).replace(".", ",");
  const nada = { total: 0, metodos: [] };
  const troca = (vale: any = {}, extra: any = {}): any => ({
    id: "t1", created_at: "2026-12-22T15:00:00Z", tipo: "troca", devolvidos: [], levados: [],
    recebido: nada, devolvido_cliente: nada, credito_carteira: 0, ...vale, ...extra,
  });
  const linhas = (t: any) => linhasDaDiferenca(t, fmt).map((d) => [d.kind, d.texto, valorDaDiferenca(d.valor, fmt, d.semSinal)]);
  const soma = (c: ReturnType<typeof contaDoFechamento>) => c.linhas.reduce((a, l) => a + l.valor, 0);

  test("a conta fecha em Entradas e nada sobra para os ajustes", () => {
    const c = contaDoFechamento({ vendas: 300, entradas: 320, trocas: [troca({ pago_com_vale: 48 })], valeVendido: 100, valeUsado: 80 });
    expect(c.linhas.map((l) => [l.rotulo, l.valor])).toEqual([
      ["Vendas do período", 300], ["+ Vale-presente vendido", 100], ["− Pago com vale-presente", -80], ["+ Diferença paga em trocas", 0],
    ]);
    expect(soma(c)).toBe(320);
  });
  test("com crediário no mesmo dia, só ele fica nos ajustes", () => {
    const c = contaDoFechamento({ vendas: 300, entradas: 170, trocas: [troca()], valeUsado: 80 });
    expect(c.linhas[c.linhas.length - 1]).toMatchObject({ chave: "ajustes", valor: -50 });
    expect(soma(c)).toBe(170);
  });
  test("na troca: o vale que pagou e o que voltou, sem sinal e fora da gaveta", () => {
    expect(linhas(troca({ pago_com_vale: 48, devolvido_ao_vale: 0 }))).toEqual([["zero", "Diferença paga com vale-presente", "R$ 48,00"]]);
    expect(linhas(troca({ devolvido_ao_vale: 60 }))).toEqual([["zero", "De volta ao vale-presente", "R$ 60,00"]]);
    expect(linhas(troca({ pago_com_vale: 48 }, { recebido: { total: 10, metodos: [{ method: "pix", amount: 10 }] } }))).toEqual([
      ["in", "Cliente pagou a diferença no Pix", "+ R$ 10,00"], ["zero", "Diferença paga com vale-presente", "R$ 48,00"],
    ]);
  });
  test("sem os campos: as linhas de sempre", () => {
    expect(linhas(troca())).toEqual([["zero", "Sem diferença", "R$ 0,00"]]);
    expect(contaDoFechamento({ vendas: 300, entradas: 220, trocas: [troca()] }).linhas.map((l) => l.chave)).toEqual(["vendas", "diferenca", "ajustes"]);
    expect(buildCashClosePdfHtml({ ...data, valePresenteUsado: 0 })).toBe(antes);
  });
  test("o papel e a reimpressão levam as linhas; o total de entradas não muda", () => {
    const d = dadosDoFechamentoReimpresso({
      id: "0f5e2c1a-0000-0000-0000-000000000000", opened_at: "2026-12-22T12:00:00.000Z", total_vendas: 300, total_geral: 220, total_pix: 220,
      vale_presente_usado: "80.00", trocas: [troca({ pago_com_vale: 48 })],
    } as any, { companyName: "Ateliê da Bia" });
    expect(d.valePresenteUsado).toBe(80);
    const cru = buildCashClosePdfHtml(d);
    const html = cru.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    expect(html).toMatch(/− Pago com vale-presente − R\$ 80,00/);
    expect(html).toMatch(/Diferença paga com vale-presente R\$ 48,00/);
    expect(html).toMatch(/Total de entradas R\$ 220,00 Fora do total, pago com vale-presente R\$ 80,00/);
    expect(html).not.toContain("Crediário e outros ajustes");
  });
});

describe("prévia antes de fechar", () => {
  const montar = (totais: any) => { let t!: renderer.ReactTestRenderer; act(() => { t = renderer.create(<VendasPorForma totais={totais} />); }); return t; };
  test("a linha aparece com o valor e o total de entradas não soma de novo", () => {
    const t = montar({ pix: 150, geral: 150, vale_presente_vendido: 100 });
    const json = JSON.stringify(t.toJSON());
    expect(json).toContain("Desse total, vale-presente vendido");
    expect(json).toContain("R$ 100,00");
    expect(json).toContain("R$ 150,00");
    expect(json).not.toContain("R$ 250,00");
    t.unmount();
  });
  test("compra paga com vale: linha própria, fora do total de entradas", () => {
    const t = montar({ pix: 150, geral: 150, vale_presente_usado: 80 });
    const json = JSON.stringify(t.toJSON());
    expect(json).toMatch(/Total de entradas.*R\$ 150,00.*Fora do total, pago com vale-presente.*R\$ 80,00/);
    t.unmount();
    const so = montar({ geral: 0, vale_presente_usado: 80 });
    expect(JSON.stringify(so.toJSON())).not.toContain("Ainda não há vendas");
    so.unmount();
  });
  test("sem vale: nenhuma linha", () => {
    const t = montar({ pix: 150, geral: 150 });
    expect(JSON.stringify(t.toJSON())).not.toContain("Vale-presente");
    t.unmount();
  });
});
