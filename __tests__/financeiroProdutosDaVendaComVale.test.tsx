// 22/12/2026 — Financeiro › editar o lançamento de uma venda: em venda que
// vendeu ou usou vale-presente, sem lixeira e sem "Adicionar produto".
import React from "react";
import renderer, { act } from "react-test-renderer";
import { TextInput } from "react-native";

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
const mockErro = jest.fn();
const mockCerto = jest.fn();
jest.mock("@/components/Toast", () => ({ toast: { success: (...a: any[]) => mockCerto(...a), info: jest.fn(), error: (...a: any[]) => mockErro(...a) } }));
jest.mock("@/components/ConfirmDialog", () => {
  const R = require("react");
  return { ConfirmDialog: (p: any) => (p.visible ? R.createElement("Confirma", p) : null) };
});
jest.mock("expo-router", () => ({ router: { push: jest.fn() } }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "loja-1" } }) }));
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: [{ id: "p2", name: "Camisa Polo", price: 50, stock: 5 }] }) }));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: {} }) }));
jest.mock("@/services/api", () => ({ companiesApi: { variants: jest.fn() } }));
let mockDetalhes: any;
const mockRemover = jest.fn();
const mockAdicionar = jest.fn();
jest.mock("@/hooks/useTransactionSale", () => ({
  useTransactionSale: () => ({ details: mockDetalhes, isLoading: false, removeItem: mockRemover, addItem: mockAdicionar, updateSeller: jest.fn() }),
}));

import { SaleDetailsSection } from "@/components/screens/financeiro/SaleDetailsSection";
import { TEXTOS_DO_VALE_DEPOIS } from "@/utils/valePresentePapel";

const venda = (sale: any = {}, extra: any = {}) => ({
  has_sale: true, sale_source: "pdv", transaction: { id: "tx-1", amount: 80, description: "Venda" },
  sale: { id: "v1", total_amount: 80, discount_amount: 0, payment_method: "pix", status: "completed", created_at: "2026-12-22T15:00:00Z", can_add_items: true, ...sale },
  items: [{ id: "i1", product_id: "p1", product_name: "Blusa", quantity: 1, unit_price: 80, discount: 0, total_price: 80 }],
  available_employees: [], ...extra,
});
const onClose = jest.fn();
let tree: renderer.ReactTestRenderer;
function montar(d: any) { mockDetalhes = d; act(() => { tree = renderer.create(<SaleDetailsSection txId="tx-1" onClose={onClose} />); }); }
const porId = (id: string) => tree.root.findAll((n) => typeof n.type !== "string" && n.props.testID === id && typeof n.props.onPress === "function");
const tela = () => JSON.stringify(tree.toJSON());
beforeEach(() => jest.clearAllMocks());
afterEach(() => act(() => { tree.unmount(); }));

const RECUSA = { status: 409, message: "x", data: { error: "Frase do servidor.", code: "GIFT_CARD_SALE" } };

test.each([
  ["compra toda no vale", venda({ payment_method: "vale_presente" })],
  ["parte no vale, parte no Pix", venda({}, { vale_presente: { vendidos: [], usados: [{ codigo: "VP-ABCD-2345", usado: 40 }] } })],
  ["produto e vale vendido na mesma venda", venda({}, { vale_presente: { vendidos: [{ codigo: "VP-ABCD-2345", valor_inicial: 100, saldo: 100 }], usados: [] } })],
  ["parte no vale, parte no crediário", venda({ is_credit: true, can_add_items: false }, { sale_source: "credit", vale_presente: { vendidos: [], usados: [{ codigo: "VP-ABCD-2345", usado: 40 }] } })],
])("%s: mostra os produtos e a frase, sem remover nem adicionar", (_n, d) => {
  montar(d);
  expect(tela()).toContain("Blusa");
  expect(tela()).toContain("Esta venda tem vale-presente, então os produtos, a forma de pagamento e o cliente ficam como estão. Para corrigir, cancele a venda e faça de novo.");
  expect(tela()).not.toContain(TEXTOS_DO_VALE_DEPOIS.naoEditaJaUsado);
  expect(porId("remover-item-i1")).toHaveLength(0);
  expect(porId("adicionar-produto")).toHaveLength(0);
  expect(tela()).not.toContain("Remover");
  expect(tela()).not.toContain("Venda no crediário");
});

test.each([["usado em parte", 60], ["usado inteiro", 0]])("vendeu um vale já %s: a venda fica como está", (_n, saldo) => {
  montar(venda({}, { vale_presente: { vendidos: [{ codigo: "VP-ABCD-2345", valor_inicial: 100, saldo }], usados: [] } }));
  expect(tela()).toContain("O vale-presente desta venda já foi usado, então ela fica como está.");
  expect(tela()).not.toContain("cancele a venda");
  expect(porId("remover-item-i1")).toHaveLength(0);
  expect(porId("adicionar-produto")).toHaveLength(0);
});

test.each([["não vem", {}], ["vem nulo", { vale_presente: null }]])("o campo vale_presente %s: a tela abre como sempre", (_n, extra) => {
  montar(venda({}, extra));
  expect(porId("remover-item-i1").length).toBeGreaterThan(0);
  expect(porId("adicionar-produto").length).toBeGreaterThan(0);
});

test("venda comum: nada muda", () => {
  montar(venda());
  expect(porId("remover-item-i1").length).toBeGreaterThan(0);
  expect(porId("adicionar-produto").length).toBeGreaterThan(0);
  expect(tela()).toContain("Remover devolve a quantidade ao estoque");
  expect(tela()).not.toContain("vale-presente");
});

test("409 ao remover: a frase do servidor, e a tela continua aberta", async () => {
  mockRemover.mockRejectedValue(RECUSA);
  montar(venda());
  act(() => { porId("remover-item-i1")[0].props.onPress(); });
  await act(async () => { await tree.root.findByType("Confirma" as any).props.onConfirm(); });
  expect(mockErro).toHaveBeenCalledWith("Frase do servidor.");
  expect(onClose).not.toHaveBeenCalled();
  expect(tela()).toContain("Blusa");
});

test("409 ao adicionar: a frase do servidor, e a busca e a quantidade ficam", async () => {
  mockAdicionar.mockRejectedValue(RECUSA);
  montar(venda());
  act(() => { porId("adicionar-produto")[0].props.onPress(); });
  const campos = () => tree.root.findAllByType(TextInput);
  act(() => { campos()[0].props.onChangeText("Camisa"); campos()[1].props.onChangeText("2"); });
  const linha = tree.root.findAll((n) => typeof n.type !== "string" && typeof n.props.onPress === "function" && n.findAll((f) => f.props.children === "Camisa Polo").length > 0);
  await act(async () => { await linha[linha.length - 1].props.onPress(); });
  expect(mockAdicionar).toHaveBeenCalledTimes(1);
  expect(mockErro).toHaveBeenCalledWith("Frase do servidor.");
  expect(campos().map((c) => c.props.value)).toEqual(["Camisa", "2"]);
  expect(onClose).not.toHaveBeenCalled();
});

test.each([
  [undefined, "Devolução feita: Blusa. R$ 80,00 devolvido."],
  [1, "Devolução feita: Blusa. R$ 80,00 devolvido. 1 peça já estava fora do estoque e não voltou para ele."],
  [2, "Devolução feita: Blusa. R$ 80,00 devolvido. 2 peças já estavam fora do estoque e não voltaram para ele."],
])("remover o produto da venda lançada no lugar de uma mudança à mão (nao_voltou %s)", async (nao_voltou, frase) => {
  mockRemover.mockResolvedValue({ ok: true, removed_item: { id: "i1", name: "Blusa", quantity: 2, refund_amount: 80, nao_voltou }, new_sale_total: 0, new_tx_amount: 0, sale_cancelled: false });
  montar(venda());
  act(() => { porId("remover-item-i1")[0].props.onPress(); });
  await act(async () => { await tree.root.findByType("Confirma" as any).props.onConfirm(); });
  expect(String(mockCerto.mock.calls[0][0]).replace(/\u00a0/g, " ")).toBe(frase);
});
