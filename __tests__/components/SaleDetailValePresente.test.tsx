// ============================================================
// Detalhe da venda com vale-presente (22/12/2026)
//
//   - 2ª via do papel pela venda; o papel é da loja da venda
//   - venda só de vale: valor do vale, sem produtos, nota ou edição
//   - cancelar a venda do vale só enquanto o saldo for o inicial
//   - NFC-e da compra paga com vale leva as formas da venda
//   - venda sem vale continua igual
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/components/ResponsiveSheet", () => ({
  ResponsiveSheet: ({ visible, children }: any) => (visible ? children : null),
  SHEET_NARROW_BP: 500,
}));
jest.mock("@/components/Button", () => {
  const R = require("react");
  return { Button: (p: any) => R.createElement("Button", p, p.title) };
});
const mockEditar = jest.fn();
jest.mock("@/components/screens/vendas/EditarVendaModal", () => ({
  EditarVendaModal: (p: any) => { mockEditar(p); return null; },
}));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock("@/services/api", () => ({ request: jest.fn(), BASE_URL: "http://x" }));
jest.mock("@/services/printWindow", () => ({ openPrintWindow: jest.fn() }));
jest.mock("@/components/crediario/DevolucaoModal", () => ({ DevolucaoModal: () => null }));
jest.mock("@tanstack/react-query", () => ({ useQuery: () => ({ data: undefined, isLoading: false }) }));
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign(() => ({ company: { id: "loja-b" } }), { getState: () => ({ token: "t" }) }) }));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: {}, isLoading: false }) }));
jest.mock("@/services/matconApi", () => ({ matconApi: { createDelivery: jest.fn() } }));

let mockDetail: any = null;
const mockEmitir = jest.fn();
jest.mock("@/hooks/useSales", () => ({
  useSaleDetail: () => ({ detail: mockDetail, isLoading: false, error: null }),
  useCancelSale: () => ({ cancelSale: jest.fn(), isCancelling: false }),
  useEmitNfce: () => ({ emitNfce: (...a: any[]) => mockEmitir(...a), isEmitting: false }),
  useReemitTrocaFiscal: () => ({ reemitTrocaFiscal: jest.fn(), isReemitting: false }),
}));

const mockImprimir = jest.fn();
jest.mock("@/services/imprimirVale", () => ({ imprimirPapelDoVale: (...a: any[]) => mockImprimir(...a) }));

import { SaleDetailModal } from "@/components/screens/vendas/SaleDetailModal";

function detalhe(sale: any = {}, extra: any = {}) {
  return Object.assign({
    sale: Object.assign({
      id: "v1", sale_number: 1042, total_amount: 189.7, discount_amount: 0, payment_method: "dinheiro",
      status: "completed", type: "sale", created_at: "2026-11-07T18:42:00Z", notes: null,
      cash_tendered: null, coupon_code: null, transaction_id: "tx1",
    }, sale),
    customer: null,
    seller: { id: "ana", name: "Ana" },
    items: [{ id: "i1", product_id: "p1", product_name: "Batom", quantity: 1, unit_price: 189.7, discount: 0, total_price: 189.7 }],
    fiscal: [],
    returns: [],
    payments: [{ method: "dinheiro", amount: 100 }, { method: "pix", amount: 89.7 }],
    last_edit: null,
  }, extra);
}

function texto(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(texto).join("");
  return texto(node.children);
}
const porId = (tree: renderer.ReactTestRenderer, testID: string) => tree.root.findAllByProps({ testID }, { deep: false });
function montar() {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<SaleDetailModal visible saleId="v1" onClose={jest.fn()} companyId="loja-b" companyName="Loja Centro" />); });
  return tree;
}


const VALE = { codigo: "VP-7K4M-92QX", valor_inicial: 100, saldo: 100, valido_ate: "2027-12-22", para_quem: "Ana", vencido: false };
const soVale = (vale: any = {}, sale: any = {}) => detalhe(
  Object.assign({ type: "vale_presente", total_amount: 0, payment_method: "pix" }, sale),
  { items: [], payments: [], vale_presente: { vendidos: [Object.assign({}, VALE, vale)], usados: [], devolvidos: [], pagamentos: [{ method: "pix", amount: 100 }], comprador: { id: "c1", name: "Bia" } } },
);

beforeEach(() => { jest.clearAllMocks(); });

it("venda só de vale: valor do vale, código e 2ª via; sem produtos, nota nem edição", () => {
  mockDetail = soVale();
  const tree = montar();
  const t = texto(tree.toJSON());
  expect(texto(porId(tree, "venda-valor")[0].props.children)).toContain("100,00");
  expect(t).toContain("VP-7K4M-92QX");
  expect(t).toContain("Vale-presente vendido");
  expect(t).toContain("Bia");
  expect(t).toMatch(/pix/i);
  expect(t).not.toContain("Nota fiscal");
  expect(t).not.toContain("Esta venda não tem produtos");
  expect(t).toContain("Ana");
  expect(t).not.toContain("Comissão de");
  expect(porId(tree, "venda-editar")).toHaveLength(0);
  expect(porId(tree, "venda-editar-produtos")).toHaveLength(0);
  act(() => { porId(tree, "venda-imprimir-vale")[0].props.onPress(); });
  expect(mockImprimir).toHaveBeenCalledWith("loja-b", "v1", "t");
});

it("saldo inteiro: dá para cancelar", () => {
  mockDetail = soVale();
  const tree = montar();
  expect(porId(tree, "venda-cancelar")).toHaveLength(1);
  expect(porId(tree, "venda-vale-ja-usado")).toHaveLength(0);
});

it("vale já usado: sem Cancelar e com o motivo; a 2ª via continua", () => {
  mockDetail = soVale({ saldo: 40 });
  const tree = montar();
  expect(porId(tree, "venda-cancelar")).toHaveLength(0);
  expect(texto(tree.toJSON())).toContain("O vale-presente já foi usado. Por isso a venda não pode ser cancelada.");
  expect(porId(tree, "venda-imprimir-vale")).toHaveLength(1);
});

it("venda cancelada não reimprime o vale", () => {
  mockDetail = soVale({ cancelado: true, saldo: 0 }, { status: "cancelled", cancelled_at: "2026-12-22T15:00:00Z" });
  const tree = montar();
  expect(porId(tree, "venda-imprimir-vale")).toHaveLength(0);
  expect(texto(tree.toJSON())).not.toContain("saiu da receita");
});

it("produtos e vale: o valor é o dos produtos e o vale aparece à parte", () => {
  mockDetail = detalhe({}, { vale_presente: { vendidos: [VALE], usados: [], devolvidos: [], pagamentos: [] } });
  const tree = montar();
  expect(texto(porId(tree, "venda-valor")[0].props.children)).toContain("189,70");
  expect(texto(porId(tree, "venda-linha-vale")[0].props.children)).toContain("100,00");
  expect(texto(tree.toJSON())).toContain("Batom");
});

it("compra paga com vale: mostra o saldo, não edita e manda as formas na nota", async () => {
  mockEmitir.mockResolvedValue({ nfce: { status: "autorizada" } });
  mockDetail = detalhe({ payment_method: "misto" }, {
    payments: [{ method: "vale_presente", amount: 100 }, { method: "pix", amount: 89.7 }],
    vale_presente: { vendidos: [], usados: [{ ...VALE, saldo: 0, usado: 100 }], devolvidos: [], pagamentos: [] },
  });
  const tree = montar();
  expect(texto(tree.toJSON())).toContain("Vale-presente · R$ 100,00");
  expect(porId(tree, "venda-vale-usado-VP-7K4M-92QX")).not.toHaveLength(0);
  expect(porId(tree, "venda-imprimir-vale")).toHaveLength(0);
  expect(porId(tree, "venda-editar")).toHaveLength(0);
  expect(porId(tree, "venda-cancelar")).toHaveLength(1);
  const { formasDaVendaNaNota } = require("@/utils/valePresentePapel");
  expect(formasDaVendaNaNota(mockDetail.vale_presente, mockDetail.payments)).toEqual({
    payments: [{ method: "vale_presente", value: 100 }, { method: "pix", value: 89.7 }],
  });
});

it("venda sem vale: nada muda", () => {
  mockDetail = detalhe();
  const tree = montar();
  expect(porId(tree, "venda-vales")).toHaveLength(0);
  expect(porId(tree, "venda-imprimir-vale")).toHaveLength(0);
  expect(porId(tree, "venda-linha-vale")).toHaveLength(0);
  expect(porId(tree, "venda-editar")).toHaveLength(1);
  const { formasDaVendaNaNota } = require("@/utils/valePresentePapel");
  expect(formasDaVendaNaNota(null, mockDetail.payments)).toEqual({});
});
