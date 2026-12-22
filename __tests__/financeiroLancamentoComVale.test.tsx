// 22/12/2026 — "Editar lançamento" de venda com vale-presente: tipo, valor,
// data e forma só para leitura; salvar o resto não manda nenhum dos quatro.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { TextInput } from "react-native";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), info: jest.fn(), warning: jest.fn(), error: jest.fn() } }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "loja-1" }, user: { id: "u1" }, isDemo: false }) }));
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: [] }) }));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: {} }) }));
jest.mock("@/hooks/useFinanceCategories", () => ({ useFinanceCategories: () => ({ lista: null }) }));
jest.mock("@tanstack/react-query", () => ({ useQueryClient: () => ({ invalidateQueries: jest.fn() }), useQuery: () => ({ data: undefined }) }));
let mockDetalhes: any;
jest.mock("@/hooks/useTransactionSale", () => ({ useTransactionSale: () => ({ details: mockDetalhes, isLoading: !mockDetalhes }) }));
const mockUpdate = jest.fn((..._a: any[]) => Promise.resolve({}));
jest.mock("@/services/api", () => ({
  request: jest.fn(), pdvApi: {}, employeesApi: { list: jest.fn() },
  companiesApi: { customers: jest.fn(), variants: jest.fn(), updateTransaction: (...a: any[]) => mockUpdate(...a) },
}));

import { TransactionModal } from "@/components/screens/financeiro/TransactionModal";

const TX: any = { id: "tx-1", type: "income", status: "confirmed", amount: 80, desc: "Venda PDV", category: "Vendas", date: "22/12/2026", due_date: "2026-12-22T00:00:00.000Z", payment_method: null, idempotency_key: "pdv-sale-v1" };
const venda = (forma: string, vale?: any) => ({
  has_sale: true, transaction: { id: "tx-1", amount: 80, description: "Venda" },
  sale: { id: "v1", total_amount: 80, discount_amount: 0, payment_method: forma, status: "completed", created_at: "2026-12-22T15:00:00Z", can_add_items: true },
  ...(vale ? { vale_presente: vale } : {}), items: [], available_employees: [],
});
const VALE = { codigo: "VP-ABCD-2345", valor_inicial: 100 };
let tree: renderer.ReactTestRenderer;
const el = () => <TransactionModal visible onClose={jest.fn()} onSave={jest.fn()} editTransaction={TX} />;
function montar(d: any) { mockDetalhes = d; act(() => { tree = renderer.create(el()); }); }
const porId = (id: string) => tree.root.findAll((n) => typeof n.type !== "string" && n.props.testID === id)[0];
const tela = () => JSON.stringify(tree.toJSON());
const mudarDescricao = () => act(() => { tree.root.findAll((n) => n.type === TextInput && n.props.value === "Venda PDV")[0].props.onChangeText("Venda da Marina"); });
async function salvar() {
  const b = tree.root.findAll((n) => typeof n.type !== "string" && typeof n.props.onPress === "function" && n.findAll((f) => f.props.children === "Salvar alterações").length > 0);
  await act(async () => { await b[b.length - 1].props.onPress(); });
  return mockUpdate.mock.calls[0][2];
}
const TRAVADOS = ["type", "amount", "due_date", "payment_method"];
beforeEach(() => mockUpdate.mockClear());
afterEach(() => act(() => { tree.unmount(); }));

const COM_VALE: [string, any, string][] = [
  ["compra toda no vale", venda("vale_presente"), "Esta venda tem vale-presente"],
  ["venda mista", venda("pix", { vendidos: [], usados: [{ ...VALE, saldo: 60, usado: 40 }] }), "Esta venda tem vale-presente"],
  ["vale vendido já usado", venda("pix", { vendidos: [{ ...VALE, saldo: 60 }], usados: [] }), "O vale-presente desta venda já foi usado"],
];
test.each(COM_VALE)("%s: os quatro campos travados, e o PATCH só leva o resto", async (_n, d, frase) => {
  montar(d);
  expect(tela()).toContain(frase);
  expect(porId("tx-valor").props.editable).toBe(false);
  expect(porId("tx-data").props.editable).toBe(false);
  ["tx-tipo-receita", "tx-tipo-despesa", "tx-forma-pix"].forEach((id) => expect(porId(id).props.disabled).toBe(true));
  mudarDescricao();
  const corpo = await salvar();
  expect(corpo).toMatchObject({ description: "Venda da Marina", category: "Vendas" });
  TRAVADOS.forEach((c) => expect(corpo).not.toHaveProperty(c));
});

test("mexeu antes de a venda carregar: volta ao gravado e não vai no PATCH", async () => {
  montar(undefined);
  act(() => { porId("tx-tipo-despesa").props.onPress(); });
  act(() => { porId("tx-valor").props.onChangeText("9900"); porId("tx-data").props.onChangeText("01/11/2026"); porId("tx-forma-pix").props.onPress(); });
  mockDetalhes = COM_VALE[1][1];
  act(() => { tree.update(el()); });
  expect(porId("tx-valor").props.value).toContain("80,00");
  expect(porId("tx-data").props.value).toBe("22/12/2026");
  const corpo = await salvar();
  TRAVADOS.forEach((c) => expect(corpo).not.toHaveProperty(c));
});

test("venda comum: tudo editável e tudo vai no PATCH", async () => {
  montar(venda("pix"));
  expect(porId("tx-valor").props.editable).toBe(true);
  expect(porId("tx-data").props.editable).toBe(true);
  expect(tela()).toContain("sincronizadas com a venda");
  expect(porId("tx-tipo-despesa").props.disabled).toBeFalsy();
  act(() => { porId("tx-valor").props.onChangeText("9900"); porId("tx-data").props.onChangeText("21/12/2026"); porId("tx-forma-pix").props.onPress(); });
  expect(await salvar()).toMatchObject({ type: "income", amount: 99, due_date: "2026-12-21", payment_method: "pix" });
});
