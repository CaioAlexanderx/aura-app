// ============================================================
// Vendas — lucro por venda (09/12/2026), render da tela.
//
//   1. quem vê custo: placa "Lucro das vendas", colunas Custo e Lucro, os
//      casos da linha (ok, parcial, sem custo, troca, cancelada) e o aviso
//      dos itens sem custo com "Cadastrar custos";
//   2. pode_ver_custo:false: sem placa, sem colunas, sem interruptor;
//   3. "Mostrar lucro" desligado: some a placa e as colunas, e fica lembrado;
//   4. consolidado: o selo da loja em cada venda e "Por empresa" com lucro.
// Dados fictícios.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@expo-google-fonts/dm-sans", () => ({}), { virtual: true });
// Largura da janela: no jsdom o RN Web mede 0 (celular). 1280 = computador; 390 = celular.
let mockLargura = 1280;
jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  return {
    ...RN,
    Modal: ({ visible, children }: any) => (visible ? children : null),
    useWindowDimensions: () => ({ width: mockLargura, height: 900, scale: 1, fontScale: 1 }),
  };
});
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ active, children }: any) => (active ? children : null) }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/components/EmptyState", () => ({ EmptyState: "EmptyState" }));
jest.mock("@/components/screens/vendas/SaleDetailModal", () => ({ SaleDetailModal: () => null }));
jest.mock("@/components/screens/vendas/FechamentosTab", () => ({ FechamentosTab: "FechamentosTab" }));
jest.mock("@/components/screens/vendas/SalesRanking", () => ({ SalesRanking: "SalesRanking" }));
jest.mock("@/hooks/usePedidos", () => ({
  useAbaPedidos: () => ({ visivel: false }),
  usePedidos: () => ({ numeros: null, isFetching: false, refetch: jest.fn() }),
}));
jest.mock("@/components/screens/vendas/pedidos/AbaPedidos", () => ({ AbaPedidos: "AbaPedidos" }));
jest.mock("@/hooks/useAbaCondicionais", () => ({ useAbaCondicionais: () => ({ visivel: false }) }));
jest.mock("@/hooks/useCondicionais", () => ({ useCondicionais: () => ({ contagem: null }) }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: mockPush }),
  router: { push: (...a: any[]) => mockPush(...a), setParams: jest.fn() },
}));
let mockConsolidado = false;
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = () => ({ company: { id: "comp-1", trade_name: "Loja Exemplo" }, consolidatedView: mockConsolidado, token: "t" });
  useAuthStore.getState = () => ({ token: "t" });
  return { useAuthStore };
});
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => new Set(["estoque", "vendas"]) }));

let mockLista: any = {};
jest.mock("@/hooks/useSales", () => ({
  useSalesList: () => mockLista,
  useHideSale: () => ({ hideSale: jest.fn(), isHiding: false }),
}));

import VendasScreen from "@/app/(tabs)/vendas";
import { CHAVE_MOSTRAR_LUCRO } from "@/utils/lucroDaVenda";

function lucro(situacao: string, extra: any = {}) {
  return { situacao, faturamento: 100, custo: 55, lucro: 45, margem_pct: 45, receita_com_custo: 100, receita_sem_custo: 0, itens_sem_custo: 0, ...extra };
}
function venda(id: string, extra: any = {}) {
  return {
    id, sale_number: Number(id), status: "completed", type: "sale", total_amount: 100, discount_amount: 0,
    created_at: "2026-12-09T19:42:00Z", customer: { id: "c" + id, name: "Cliente " + id }, seller: { id: null, name: "Vendedora A" },
    payment_method: "pix", items_count: 2, transaction_id: null, ...extra,
  };
}

const VENDAS = [
  venda("142", { lucro: lucro("ok") }),
  venda("139", { lucro: lucro("parcial", { itens_sem_custo: 1, receita_sem_custo: 40, receita_com_custo: 60, custo: 30, lucro: 30, margem_pct: 50 }) }),
  venda("138", { lucro: lucro("sem_custo", { custo: null, lucro: null, margem_pct: null, receita_com_custo: 0, receita_sem_custo: 100, itens_sem_custo: 2 }) }),
  venda("137", { type: "troca", total_amount: 180, net_amount: 20, lucro: lucro("troca", { faturamento: 20, custo: null, lucro: null, margem_pct: null, receita_com_custo: 0 }) }),
  venda("136", { status: "cancelled", lucro: lucro("cancelada", { custo: null, lucro: null, margem_pct: null, receita_com_custo: 0 }) }),
];

const STATS = {
  total_sales: 5, active_sales: 4, cancelled_sales: 1, revenue: 400, avg_ticket: 100,
  lucro: { n_vendas: 3, faturamento: 300, custo: 85, lucro: 75, margem_pct: 46.9, receita_com_custo: 160, receita_sem_custo: 140, itens_sem_custo: 3 },
};

function lista(extra: any = {}) {
  return {
    sales: VENDAS, stats: STATS, total: VENDAS.length, isLoading: false, isFetching: false, error: null, refetch: jest.fn(),
    breakdown: [], companyCount: 1, podeVerCusto: true, ...extra,
  };
}

function montar() {
  let tree: any;
  act(() => { tree = renderer.create(<VendasScreen />); });
  return tree;
}
const porId = (tree: any, testID: string) => tree.root.findAllByProps({ testID }, { deep: false });
function texto(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(texto).join("");
  return texto(node.children);
}

beforeEach(() => {
  mockLargura = 1280;
  mockConsolidado = false;
  mockLista = lista();
  mockPush.mockReset();
  localStorage.removeItem(CHAVE_MOSTRAR_LUCRO);
});

describe("Vendas — lucro por venda", () => {
  it("1. com custo: placa, colunas Custo e Lucro e os casos da linha", () => {
    const tree = montar();
    expect(porId(tree, "vendas-placa-lucro").length).toBe(1);
    expect(porId(tree, "vendas-col-custo").length).toBe(1);
    expect(porId(tree, "vendas-col-lucro").length).toBe(1);
    expect(porId(tree, "vendas-mostrar-lucro").length).toBe(1);

    const placa = texto(tree.toJSON());
    expect(placa).toContain("Lucro das vendas");
    expect(placa).toContain("R$ 300,00");
    expect(placa).toContain("R$ 75,00");
    expect(placa).toContain("46,9%");
    expect(placa).toContain("R$ 140,00 em 3 itens sem custo ficaram fora do lucro.");

    expect(texto(porId(tree, "vendas-linha-lucro-142")[0].children)).toContain("R$ 45,00");
    expect(texto(porId(tree, "vendas-linha-lucro-142")[0].children)).toContain("45,0%");
    expect(texto(porId(tree, "vendas-linha-lucro-139")[0].children)).toContain("1 item sem custo fora do lucro");
    expect(porId(tree, "vendas-sem-custo-138").length).toBe(1);
    expect(texto(porId(tree, "vendas-linha-lucro-137")[0].children)).toContain("Troca fica fora do lucro");
    expect(texto(porId(tree, "vendas-linha-137")[0].children)).toContain("+ R$ 20,00");
    expect(texto(porId(tree, "vendas-linha-lucro-136")[0].children)).toBe("—");
    expect(porId(tree, "excluir-venda-136").length).toBe(1);

    // "Cadastrar custos" vai para o mesmo destino do Financeiro.
    act(() => { porId(tree, "vendas-cadastrar-custos")[0].props.onPress(); });
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/estoque");

    // Os 4 cartões antigos saíram; os números estão no subtítulo.
    const sub = texto(porId(tree, "vendas-subtitulo")[0].children);
    expect(sub).toContain("5 vendas em ");
    expect(sub).toContain("R$ 400,00 de receita de vendas");
    expect(sub).toContain("ticket médio de R$ 100,00");
    expect(placa).not.toContain("Ativas4");
  });

  it("2. pode_ver_custo:false: sem placa, sem colunas e sem interruptor", () => {
    mockLista = lista({
      podeVerCusto: false,
      sales: VENDAS.map((v: any) => ({ ...v, lucro: undefined })),
      stats: { ...STATS, lucro: undefined },
    });
    const tree = montar();
    expect(porId(tree, "vendas-placa-lucro").length).toBe(0);
    expect(porId(tree, "vendas-col-custo").length).toBe(0);
    expect(porId(tree, "vendas-col-lucro").length).toBe(0);
    expect(porId(tree, "vendas-mostrar-lucro").length).toBe(0);
    expect(porId(tree, "vendas-linha-lucro-142").length).toBe(0);
    const tudo = texto(tree.toJSON());
    expect(tudo).not.toContain("Lucro");
    expect(tudo).not.toContain("sem custo");
    // a lista continua: Faturamento, troca e o Excluir da cancelada
    expect(porId(tree, "vendas-linha-142").length).toBe(1);
    expect(porId(tree, "excluir-venda-136").length).toBe(1);
  });

  it("3. interruptor desligado esconde a placa e as colunas e fica lembrado", () => {
    const tree = montar();
    const sw = porId(tree, "vendas-mostrar-lucro")[0].findByProps({ role: "switch" });
    expect(sw.props["aria-checked"]).toBe(true);
    act(() => { sw.props.onClick(); });
    expect(porId(tree, "vendas-placa-kpis").length).toBe(0);
    expect(porId(tree, "vendas-col-custo").length).toBe(0);
    expect(porId(tree, "vendas-linha-lucro-142").length).toBe(0);
    expect(porId(tree, "vendas-mostrar-lucro").length).toBe(1);
    expect(localStorage.getItem(CHAVE_MOSTRAR_LUCRO)).toBe("0");

    // Abre de novo: continua desligado.
    const outra = montar();
    expect(porId(outra, "vendas-mostrar-lucro")[0].findByProps({ role: "switch" }).props["aria-checked"]).toBe(false);
    expect(porId(outra, "vendas-col-custo").length).toBe(0);
  });

  it("4. consolidado: selo da loja em cada venda e Por empresa com custo e lucro", () => {
    mockConsolidado = true;
    mockLista = lista({
      companyCount: 2,
      sales: VENDAS.map((v: any, i: number) => ({ ...v, company_id: i % 2 ? "comp-2" : "comp-1", company_name: i % 2 ? "Loja Norte" : "Loja Sul" })),
      breakdown: [
        { company_id: "comp-1", company_name: "Loja Sul", is_primary: true, total_sales: 3, active_sales: 3, cancelled_sales: 0, revenue: 250, avg_ticket: 83.33,
          lucro: { n_vendas: 3, faturamento: 250, custo: 60, lucro: 50, margem_pct: 45.5, receita_com_custo: 110, receita_sem_custo: 140, itens_sem_custo: 3 } },
        { company_id: "comp-2", company_name: "Loja Norte", is_primary: false, total_sales: 2, active_sales: 1, cancelled_sales: 1, revenue: 150, avg_ticket: 150,
          lucro: { n_vendas: 1, faturamento: 50, custo: 25, lucro: 25, margem_pct: 50, receita_com_custo: 50, receita_sem_custo: 0, itens_sem_custo: 0 } },
      ],
    });
    const tree = montar();
    expect(texto(porId(tree, "vendas-selo-loja-142")[0].children)).toBe("Loja Sul");
    expect(texto(porId(tree, "vendas-selo-loja-139")[0].children)).toBe("Loja Norte");
    const empresas = porId(tree, "vendas-por-empresa");
    expect(empresas.length).toBe(1);
    const linhaNorte = texto(porId(tree, "vendas-por-empresa-comp-2")[0].children);
    expect(linhaNorte).toContain("R$ 50,00");
    expect(linhaNorte).toContain("R$ 25,00");
    expect(linhaNorte).toContain("50,0%");
    expect(texto(porId(tree, "vendas-meta")[0].children)).toContain("Todas as lojas");
  });

  it("5. celular: custo e lucro na segunda linha da venda, Planilha ao lado da busca", () => {
    mockLargura = 390;
    const tree = montar();
    expect(porId(tree, "vendas-col-custo").length).toBe(0);
    expect(texto(porId(tree, "vendas-linha-lucro-142")[0].children)).toBe("custo R$ 55,00 · lucro R$ 45,00 45,0%");
    expect(porId(tree, "vendas-sem-custo-138").length).toBe(1);
    expect(texto(porId(tree, "vendas-baixar-planilha")[0].children)).toContain("Planilha");
    expect(texto(porId(tree, "vendas-placa-lucro")[0].children)).toContain("R$ 140,00 em 3 itens sem custo ficaram fora.");
  });
});
