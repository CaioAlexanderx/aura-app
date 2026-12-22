// 22/12/2026 — vale-presente vendido no Financeiro: aparece na lista, não é
// receita e não se edita nem exclui por ali (vem da venda).
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));

import { TransactionRow } from "@/components/screens/financeiro/TransactionRow";
import { buildDreModel } from "@/utils/dreReport";
import { contaNaReceita, ehLancamentoDeValeVendido } from "@/utils/valePresentePapel";

const venda: any = { id: "t1", type: "income", status: "confirmed", amount: 80, desc: "Venda", category: "Vendas", date: "22/12/2026", idempotency_key: "pdv-sale-1" };
const vale: any = { id: "t2", type: "income", status: "confirmed", amount: 100, desc: "Vale", category: "Vale-presente vendido", date: "22/12/2026", idempotency_key: "pdv-vale-presente-1" };
const despesa: any = { id: "t3", type: "expense", status: "confirmed", amount: 30, desc: "Luz", category: "Fixas", date: "22/12/2026", idempotency_key: null };

it("só o vale fica fora da receita", () => {
  expect([venda, vale, despesa].filter(contaNaReceita)).toEqual([venda]);
  expect(ehLancamentoDeValeVendido({ idempotency_key: "pdv-sale-9" })).toBe(false);
});

it("DRE exportado: receita e resultado sem o vale", () => {
  const m = buildDreModel([venda, vale, despesa]);
  expect(m.totalIncome).toBe(80);
  expect(m.net).toBe(50);
  expect(m.income.map((r) => r.category)).toEqual(["Vendas"]);
});

it("na lista, o vale explica por que não soma, no lugar da categoria", () => {
  const linha = (item: any) => {
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<TransactionRow item={item} />); });
    return JSON.stringify(t.toJSON());
  };
  expect(linha(vale)).toContain("vira faturamento quando for usado");
  expect(linha(vale)).not.toContain("Vale-presente vendido");
  expect(linha(venda)).toContain("Vendas");
  expect(linha(venda)).not.toContain("vira faturamento");
});

it("na lista, o vale não tem editar nem excluir; a venda tem", () => {
  const onEdit = jest.fn();
  const acoes = (item: any) => {
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<TransactionRow item={item} onEdit={onEdit} onDelete={jest.fn()} />); });
    return t.root.findAll((n) => typeof n.type !== "string" && typeof n.props.onPress === "function").length;
  };
  expect(acoes(venda)).toBeGreaterThan(0);
  expect(acoes(vale)).toBe(0);
});
