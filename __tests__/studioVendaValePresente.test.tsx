// 22/12/2026 — detalhe da venda no Studio com vale-presente: as mesmas regras
// de Vendas (2ª via, sem nota na venda só de vale, estorno só com saldo cheio).
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("react-native-web/dist/cjs/exports/Modal", () => ({ __esModule: true, default: ({ visible, children }: any) => (visible ? children : null) }));
jest.mock("react-dom", () => ({ ...jest.requireActual("react-dom"), createPortal: (n: any) => n }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/studio/pdv/icons", () => ({ Ic: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/services/printWindow", () => ({ openPrintWindow: jest.fn() }));
jest.mock("@/services/api", () => ({ request: jest.fn(), BASE_URL: "http://api.test" }));
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign(() => ({ token: "t", company: { id: "loja-1" } }), { getState: () => ({ token: "t" }) }) }));
jest.mock("@/services/nfceApi", () => ({ nfceApi: { getConfig: jest.fn().mockResolvedValue({ config: { is_active: true } }) } }));
const mockNota = jest.fn();
jest.mock("@/components/screens/pdv/NfceActions", () => ({ NfceActions: (p: any) => { mockNota(p); return null; } }));
const mockImprimir = jest.fn();
jest.mock("@/services/imprimirVale", () => ({ imprimirPapelDoVale: (...a: any[]) => mockImprimir(...a) }));
let mockDetalhe: any;
jest.mock("@/services/salesApi", () => ({ salesApi: { get: async () => mockDetalhe, detail: async () => mockDetalhe, getDetail: async () => mockDetalhe, cancel: jest.fn() } }));

import { StudioSaleDetailModal } from "@/components/studio/vendas/StudioSaleDetailModal";

const VALE = { codigo: "VP-7K4M-92QX", valor_inicial: 100, saldo: 100, valido_ate: "2027-12-22", para_quem: null, vencido: false };
const base = (sale: any, resto: any) => ({
  sale: { id: "v1", total_amount: 0, discount_amount: 0, payment_method: "pix", status: "completed", created_at: "2026-12-22T15:00:00Z", notes: null, coupon_code: null, ...sale },
  customer: null, seller: { id: null, name: null }, items: [], payments: [], ...resto,
});
function texto(n: any): string {
  if (n == null || n === false) return "";
  if (typeof n === "string") return n;
  if (Array.isArray(n)) return n.map(texto).join("");
  return texto(n.children);
}
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props && n.props.testID === id, { deep: false });
async function abrir() {
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<StudioSaleDetailModal visible saleId="v1" companyId="loja-1" onClose={() => {}} />); });
  await act(async () => {});
  return t;
}
beforeEach(() => jest.clearAllMocks());

it("venda só de vale: valor, 2ª via, sem nota nem itens; cancela com o saldo inteiro", async () => {
  mockDetalhe = base({ type: "vale_presente" }, { vale_presente: { vendidos: [VALE], usados: [], devolvidos: [], pagamentos: [{ method: "pix", amount: 100 }] } });
  const t = await abrir();
  const tx = texto(t.toJSON());
  expect(tx).toContain("100,00");
  expect(tx).toContain("VP-7K4M-92QX");
  expect(tx).not.toContain("Itens");
  expect(tx).toContain("Cancelar venda");
  expect(mockNota).not.toHaveBeenCalled();
  act(() => { porId(t, "studio-venda-imprimir-vale")[0].props.onPress(); });
  expect(mockImprimir).toHaveBeenCalledWith("loja-1", "v1", "t");
});

it("vale já usado: não cancela e diz por quê", async () => {
  mockDetalhe = base({ type: "vale_presente" }, { vale_presente: { vendidos: [{ ...VALE, saldo: 10 }], usados: [], devolvidos: [], pagamentos: [] } });
  const tx = texto((await abrir()).toJSON());
  expect(tx).not.toContain("Cancelar venda");
  expect(tx).toContain("O vale-presente já foi usado. Por isso a venda não pode ser cancelada.");
});

it("compra paga com vale: a nota leva a forma do vale", async () => {
  const item = { id: "i1", product_id: "p1", product_name: "Caneca", quantity: 1, unit_price: 60, discount: 0, total_price: 60 };
  mockDetalhe = base({ type: "sale", total_amount: 60, payment_method: "vale_presente" }, {
    items: [item], payments: [{ method: "vale_presente", amount: 60 }],
    vale_presente: { vendidos: [], usados: [{ ...VALE, saldo: 40, usado: 60 }], devolvidos: [], pagamentos: [] },
  });
  const t = await abrir();
  expect(mockNota.mock.calls[0][0].payments).toEqual([{ method: "vale_presente", value: 60 }]);
  expect(porId(t, "studio-venda-imprimir-vale")).toHaveLength(0);
});

it("sem vale: nada muda", async () => {
  mockDetalhe = base({ type: "sale", total_amount: 60 }, { items: [{ id: "i1", product_id: "p1", product_name: "Caneca", quantity: 1, unit_price: 60, discount: 0, total_price: 60 }] });
  const t = await abrir();
  expect(texto(t.toJSON())).not.toMatch(/vale/i);
  expect(mockNota.mock.calls[0][0].payments).toBeUndefined();
});
