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
import { contaDoFechamento } from "@/utils/trocasDoFechamento";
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
  test("sem vale: nenhuma linha", () => {
    const t = montar({ pix: 150, geral: 150 });
    expect(JSON.stringify(t.toJSON())).not.toContain("Vale-presente");
    t.unmount();
  });
});
