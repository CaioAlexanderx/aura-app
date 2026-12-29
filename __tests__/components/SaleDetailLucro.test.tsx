// ============================================================
// Detalhe da venda — lucro por venda (09/12/2026).
//
// Quem vê custo: Produtos vira a tabela Produto | Receita | Custo | Lucro,
// com o desconto dividido, "Lucro da venda", o item sem custo com
// "Cadastrar custo" e o aviso âmbar. Sem permissão (pode_ver_custo:false):
// Produtos como antes. A meta do cabeçalho é "Venda nº X · data".
// Dados fictícios.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

// Computador: no jsdom o RN Web mede 0 de largura (estreito).
jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  return { ...RN, useWindowDimensions: () => ({ width: 1280, height: 900, scale: 1, fontScale: 1 }) };
});
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/ResponsiveSheet", () => ({
  ResponsiveSheet: ({ visible, children }: any) => (visible ? children : null),
  SHEET_NARROW_BP: 500,
}));
jest.mock("@/components/screens/vendas/EditarVendaModal", () => ({ EditarVendaModal: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ router: { push: (...a: any[]) => mockPush(...a), back: jest.fn() }, useRouter: () => ({ push: jest.fn() }) }));
jest.mock("@/services/api", () => ({ request: jest.fn(), employeesApi: { list: jest.fn() }, BASE_URL: "http://x" }));
jest.mock("@/services/printWindow", () => ({ openPrintWindow: jest.fn() }));
jest.mock("@/components/crediario/DevolucaoModal", () => ({ DevolucaoModal: () => null }));
let mockHistoricoNoAr = false;
jest.mock("@tanstack/react-query", () => ({ useQuery: (o: any) => ({ data: mockHistoricoNoAr && o?.queryKey?.[0] === "historico-produto" && o.enabled ? true : undefined, isLoading: false }) }));
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = () => ({ company: { id: "empresa-1", name: "Loja Exemplo" } });
  useAuthStore.getState = () => ({ token: "tk" });
  return { useAuthStore };
});
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: { matcon_enabled: false }, isLoading: false, error: null, invalidate: jest.fn() }),
}));
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => new Set(["conferencia_estoque", "estoque", "estoque.historico_produto"]), useVisibleModulesProntos: () => true }));

let mockDetail: any = null;
let mockPodeVerCusto = true;
jest.mock("@/hooks/useSales", () => ({
  useSaleDetail: () => ({ detail: mockDetail, podeVerCusto: mockPodeVerCusto, isLoading: false, error: null }),
  useCancelSale: () => ({ cancelSale: jest.fn(), isCancelling: false }),
  useEmitNfce: () => ({ emitNfce: jest.fn(), isEmitting: false }),
  useReemitTrocaFiscal: () => ({ reemitTrocaFiscal: jest.fn(), isReemitting: false }),
}));

import { SaleDetailModal } from "@/components/screens/vendas/SaleDetailModal";

function detalhe() {
  return {
    sale: {
      id: "venda-1", sale_number: 140, total_amount: 459.7, discount_amount: 40, payment_method: "credito",
      status: "completed", type: "sale", created_at: "2026-12-09T14:25:00Z", notes: null,
      cash_tendered: null, coupon_code: null, transaction_id: null,
    },
    customer: { id: "c1", name: "Cliente Exemplo", phone: null, email: null },
    seller: { id: null, name: "Vendedora A" },
    items: [
      { id: "i1", product_id: "p1", product_name: "Conjunto Verde M", quantity: 1, unit_price: 189.9, discount: 0, total_price: 189.9,
        lucro: { receita: 173.4, custo_unitario: 102.3, custo: 102.3, lucro: 71.1, margem_pct: 41, sem_custo: false } },
      { id: "i2", product_id: "p2", product_name: "Shorts Preto P", quantity: 1, unit_price: 149.9, discount: 0, total_price: 149.9,
        lucro: { receita: 136.4, custo_unitario: 70, custo: 70, lucro: 66.4, margem_pct: 48.7, sem_custo: false } },
      { id: "i3", product_id: "p3", product_name: "Macaquinho Areia G", quantity: 1, unit_price: 159.9, discount: 0, total_price: 159.9,
        lucro: { receita: 149.9, custo_unitario: null, custo: null, lucro: null, margem_pct: null, sem_custo: true } },
    ],
    lucro: { situacao: "parcial", faturamento: 459.7, custo: 172.3, lucro: 137.5, margem_pct: 44.4, receita_com_custo: 309.8, receita_sem_custo: 149.9, itens_sem_custo: 1 },
    pode_ver_custo: true,
    fiscal: [],
    returns: [],
  };
}

function montar() {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<SaleDetailModal visible saleId="venda-1" onClose={jest.fn()} companyId="empresa-1" />); });
  return tree;
}
function texto(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(texto).join("");
  return texto(node.children);
}
const porId = (tree: renderer.ReactTestRenderer, testID: string) => tree.root.findAllByProps({ testID }, { deep: false });

beforeEach(() => { mockHistoricoNoAr = false; mockPodeVerCusto = true; mockDetail = detalhe(); mockPush.mockReset(); });

test("quem vê custo: Produtos com receita, custo, lucro e o aviso do item sem custo", () => {
  const tree = montar();
  expect(texto(porId(tree, "venda-meta")[0])).toBe("Venda nº 140 · 09/12/2026, 11:25");
  expect(texto(porId(tree, "venda-valor")[0])).toBe("R$ 459,70");
  expect(texto(porId(tree, "venda-linha-valor")[0])).toBe("Crédito · subtotal R$ 499,70 · desconto de R$ 40,00 (8%)");
  expect(porId(tree, "venda-produtos-lucro").length).toBe(1);
  expect(texto(porId(tree, "venda-desconto-dividido")[0])).toBe("O desconto de R$ 40,00 foi dividido entre os produtos pelo valor de cada um.");
  expect(texto(porId(tree, "venda-item-lucro-i1")[0])).toContain("1 × R$ 189,90 · com o desconto, R$ 173,40");
  expect(texto(porId(tree, "venda-item-lucro-i1")[0])).toContain("41,0%");
  expect(texto(porId(tree, "venda-item-lucro-i3")[0])).toContain("sem custo");
  expect(texto(porId(tree, "venda-lucro-total")[0])).toBe("Lucro da vendaR$ 459,70R$ 172,30R$ 137,50 44,4%");
  expect(texto(porId(tree, "venda-aviso-sem-custo")[0])).toBe("R$ 149,90 de 1 item sem custo ficaram fora do lucro. A margem de 44,4% é sobre os R$ 309,80 dos itens com custo.");
  act(() => { porId(tree, "venda-cadastrar-custo-i3")[0].props.onPress(); });
  expect(mockPush).toHaveBeenCalledWith("/conferencia-estoque/custos");
});

test("sem permissão de custo: Produtos como antes, sem custo nem lucro", () => {
  mockPodeVerCusto = false;
  const d: any = detalhe();
  d.items = d.items.map((it: any) => ({ ...it, lucro: undefined }));
  d.lucro = undefined;
  d.pode_ver_custo = false;
  mockDetail = d;
  const tree = montar();
  expect(porId(tree, "venda-produtos-lucro").length).toBe(0);
  const tudo = texto(tree.toJSON());
  expect(tudo).toContain("Conjunto Verde M");
  expect(tudo).not.toContain("Lucro da venda");
  expect(tudo).not.toContain("sem custo");
  expect(porId(tree, "venda-desconto-dividido").length).toBe(0);
});

// 28/12/2026: o nome do produto abre o histórico dele, com esta venda.
test.each([[true], [false]])("nome do produto abre o histórico com a venda destacada (com lucro: %s)", (comLucro) => {
  mockHistoricoNoAr = true;
  mockPodeVerCusto = comLucro;
  mockDetail = detalhe();
  mockDetail.sale.created_at = new Date().toISOString();
  if (!comLucro) { mockDetail.lucro = undefined; mockDetail.pode_ver_custo = false; mockDetail.items.forEach((i: any) => { i.lucro = undefined; }); }
  const tree = montar();
  const link = tree.root.findAll((n: any) => n.type === "a" && n.props["data-testid"] === "venda-historico-i1")[0];
  expect(link.props.href).toBe("/estoque/historico?produto=p1&venda=venda-1");
  expect(porId(tree, "venda-produtos-lucro").length).toBe(comLucro ? 1 : 0);
});
test("sem o servidor novo, só o nome", () => {
  const tree = montar();
  expect(tree.root.findAll((n: any) => n.type === "a" && /historico/.test(n.props.href || ""))).toHaveLength(0);
});
