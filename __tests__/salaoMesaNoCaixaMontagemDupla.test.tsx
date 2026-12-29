// ============================================================
// 21/12/2026 (QA qa-ad-01, Adega): "Cobrar no Caixa" e "Dividir" da conta
// da mesa abriam o Caixa vazio; pelo endereço recarregado funcionava. A URL
// (?comanda=N&taxa=10) era limpa na primeira montagem, e quando o Caixa
// monta de novo na chegada a montagem que fica não via mais a comanda.
//   1. Cobrar com montagem dupla: a montagem que fica põe a comanda, 10% e
//      couvert no carrinho; a URL só é limpa depois
//   2. Dividir com montagem dupla: o modal abre na montagem que fica; a URL
//      sai quando o modal fecha
//   3. montagem única (recarregar): igual a antes, uma busca só
// ============================================================
import React from "react";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRoot } = require("react-dom/client") as { createRoot: (el: Element) => Root };
type Root = { render: (n: React.ReactNode) => void; unmount: () => void };
const act = (React as any).act as (fn: () => void | Promise<void>) => Promise<void>;

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/stores/auth", () => {
  const estado = { company: { id: "co-1", plan: "negocio" }, user: { id: "u-1" }, isDemo: false, companyLogo: null };
  const useAuthStore = Object.assign(
    (sel?: (s: any) => any) => (typeof sel === "function" ? sel(estado) : estado),
    { getState: () => estado, setState: () => {}, subscribe: () => () => {} },
  );
  return { useAuthStore };
});
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@tanstack/react-query", () => ({
  useQuery: () => ({ data: undefined, isLoading: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueryData: jest.fn(), getQueryData: jest.fn() }),
  // A venda volta na hora com o número 1048.
  useMutation: (cfg: any) => ({
    mutate: (body: any, cbs: any) => {
      Promise.resolve()
        .then(() => cfg.mutationFn(body))
        .then((r: any) => { cfg.onSuccess?.(r); cbs?.onSuccess?.(r); }, (e: any) => { cbs?.onError?.(e); });
    },
    mutateAsync: jest.fn(),
  }),
}));
// A URL do Caixa: setParams muda o que useLocalSearchParams devolve (como
// no expo-router, o valor limpo vira a string "undefined").
let mockUrl: Record<string, string> = {};
const mockSetParams = jest.fn((p: Record<string, unknown>) => {
  const novo = { ...mockUrl };
  Object.keys(p).forEach((k) => { novo[k] = String(p[k]); });
  mockUrl = novo;
});
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockUrl,
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), setParams: (p: any) => mockSetParams(p) }),
  router: { push: jest.fn(), replace: jest.fn(), setParams: (p: any) => mockSetParams(p) },
  usePathname: () => "/pdv",
}));
const mockGetComanda = jest.fn();
jest.mock("@/services/comandaApi", () => ({ comandaApi: { get: (...a: any[]) => mockGetComanda(...a), addItems: jest.fn() } }));
const mockProdutos = [
  { id: "blusa143", name: "Blusa Bojo", price: 50, stock: 5, stock_qty: 5, barcode: "143", is_active: true },
  { id: "cordao243", name: "Cordão", price: 60, stock: 5, stock_qty: 5, barcode: "243", is_active: true },
  { id: "vestido43", name: "Vestido Laço", price: 79.9, stock: 6, stock_qty: 6, barcode: "", has_variants: true, variant_barcodes: ["43"], is_active: true },
  { id: "perfume06", name: "Perfume", price: 329.9, stock: 1, stock_qty: 1, barcode: "06", is_active: true },
  { id: "conjunto65", name: "Conjunto Coração", price: 69.9, stock: 1, stock_qty: 1, barcode: "", has_variants: true, variant_barcodes: ["65"], is_active: true },
  { id: "macaquinho65", name: "Macaquinho Bordado", price: 129.9, stock: 4, stock_qty: 4, barcode: "65", is_active: true },
  { id: "tenisDaLoja", name: "Tênis da Loja", price: 200, stock: 4, stock_qty: 4, barcode: "7890000000011", lojaDonaId: "co-1", is_active: true },
  { id: "tenisDoGrupo", name: "Tênis do Grupo", price: 210, stock: 4, stock_qty: 4, barcode: "7890000000011", lojaDonaId: "co-2", isGroupShared: true, is_active: true },
];
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: mockProdutos }) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: [] }) }));
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: { comanda_enabled: true }, isLoading: false, invalidate: jest.fn() }),
  validateSaleAgainstSettings: () => ({ ok: true, missing: [] }),
}));
jest.mock("@/hooks/useCategories", () => ({ useCategories: () => ({ flattened: [] }) }));
jest.mock("@/hooks/useCaixa", () => ({ useCaixa: () => ({ sessaoAtiva: null, isAberto: true, isLoading: false, invalidate: jest.fn() }) }));
// O leitor global: guarda o que o Caixa passou, para "bipar" daqui.
const mockLeitor: { onScan: ((c: string) => void) | null; enabled: boolean | undefined; aceitaCurto?: (c: string) => boolean } = { onScan: null, enabled: undefined };
jest.mock("@/hooks/useGlobalBarcodeScanner", () => ({
  useGlobalBarcodeScanner: (o: any) => { mockLeitor.onScan = o.onScan; mockLeitor.enabled = o.enabled; mockLeitor.aceitaCurto = o.aceitaCurto; },
}));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => null }));
jest.mock("@/hooks/useMatconQuote", () => ({ useMatconQuote: () => ({}) }));
jest.mock("@/hooks/useMatconReferral", () => ({ useMatconReferral: () => ({ clear: jest.fn() }) }));
jest.mock("@/hooks/useOrcamentoNoCaixa", () => ({ useOrcamentoNoCaixa: () => {}, chaveDoOrcamento: () => null }));
jest.mock("@/components/screens/pdv/ComandasAbertasPanel", () => ({ useComandasAbertas: () => ({ comandas: [] }) }));
jest.mock("@/components/screens/pdv/flyToCart", () => ({ flyToCart: jest.fn() }));
jest.mock("@/services/nfceApi", () => ({ nfceApi: {} }));
jest.mock("@/services/creditApi", () => ({ creditApi: {} }));
jest.mock("@/services/warrantiesApi", () => ({ warrantiesApi: {} }));
const mockScan = jest.fn((..._a: any[]) => Promise.resolve({ match: "none" } as any));
const mockCreateSale = jest.fn((..._a: any[]) => Promise.resolve({ sale: { id: "venda-1048", sale_number: 1048 } }));
jest.mock("@/services/api", () => ({
  companiesApi: { variants: jest.fn(() => Promise.resolve({ variants: [] })) },
  pdvApi: { scan: (...a: any[]) => mockScan(...a), createSale: (...a: any[]) => mockCreateSale(...a) },
  couponsApi: {},
  employeesApi: { list: jest.fn() },
}));
jest.mock("@/services/pdvApi", () => ({ pdvApi: { scan: (...a: any[]) => mockScan(...a) } }));

import { usePdvState } from "@/hooks/usePdvState";
import { __zerarParaTestes } from "@/utils/vendaGuardada";


let host: HTMLDivElement;
let root: Root;
let st: ReturnType<typeof usePdvState>;
function Caixa() { st = usePdvState(); return null; }

beforeEach(() => {
  mockUrl = {};
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  try { window.localStorage.clear(); window.sessionStorage.clear(); } catch {}
  __zerarParaTestes();
  jest.clearAllMocks();
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(() => { root.unmount(); });
  host.remove();
  document.body.innerHTML = "";
});

async function esperar() {
  await act(async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); });
}
const carrinho = () => (st.displayItems as Array<{ productId: string; qty: number }>).map(i => i.productId + "×" + i.qty);

async function abrirCaixa() {
  await act(async () => { root.render(<Caixa />); });
  await esperar();
}
async function buscar(texto: string) {
  await act(async () => { st.setQuery(texto); });
  await esperar();
}
async function enterNaBusca(texto: string) {
  await act(async () => { await st.handleSearchSubmit(texto); });
  await esperar();
}

const LONG = "blusa143";
const MESA = {
  id: "55555555-5555-4555-8555-555555555555", number: 14, status: "open", opened_at: "", items_count: 2, subtotal: 100,
  pessoas: 4, mesa: { id: "m7", numero: 7 }, couvert: { unit: 15, pessoas: 4, total: 60 },
  items: [
    { id: "i1", product_id: LONG, variant_id: null, name: "Long neck", unit: null, quantity: 5, unit_price: 12, total: 60, rodada: 1 },
    { id: "i2", product_id: null, variant_id: null, name: "Porção", unit: null, quantity: 1, unit_price: 40, total: 40, rodada: 2 },
  ],
};
const linhas = () => (st.displayItems as Array<{ name: string; qty: number }>).map((i) => i.name + "×" + i.qty);
const ESPERADO = ["Long neck×5", "Porção×1", "Taxa de serviço (10%)×1", "Couvert artístico (4 × R$ 15,00)×1"];

/** A chegada com montagem dupla: monta, desmonta na mesma hora e monta de novo. */
async function chegarComMontagemDupla() {
  await act(async () => { root.render(<Caixa />); });
  await act(async () => { root.unmount(); });
  root = createRoot(host);
  await act(async () => { root.render(<Caixa />); });
  await esperar();
}

describe("conta da mesa abrindo o Caixa", () => {
  it("Cobrar no Caixa com montagem dupla: a comanda chega no carrinho e a URL só sai depois", async () => {
    // A resposta chega depois da segunda montagem (a rede leva tempo).
    const pendentes: Array<(v: any) => void> = [];
    mockGetComanda.mockImplementation(() => new Promise((ok) => { pendentes.push(ok); }));
    mockUrl = { comanda: "14", taxa: "10" };
    await chegarComMontagemDupla();
    expect(linhas()).toEqual([]);
    expect(mockSetParams).not.toHaveBeenCalled();
    await act(async () => { pendentes.forEach((ok) => ok({ comanda: MESA })); });
    await esperar();
    expect(linhas()).toEqual(ESPERADO);
    expect(mockUrl.comanda).toBe("undefined");
    expect(mockSetParams).toHaveBeenCalledTimes(1);
  });

  it("Dividir com montagem dupla: o modal abre; a URL sai quando ele fecha", async () => {
    mockUrl = { comanda: "14", taxa: "10", modo: "dividir" };
    await chegarComMontagemDupla();
    expect(st.comandas.showFechar).toBe(true);
    expect(st.comandas.numeroParaCobrar).toBe(14);
    expect(st.comandas.inicioDaCobranca).toEqual({ taxa: true, modo: "dividir" });
    expect(mockSetParams).not.toHaveBeenCalled();
    await act(async () => { st.comandas.fecharFechar(); });
    await esperar();
    expect(mockUrl.comanda).toBe("undefined");
    expect(st.comandas.showFechar).toBe(false);
  });

  it("montagem única (endereço recarregado): uma busca, comanda no carrinho", async () => {
    mockGetComanda.mockResolvedValue({ comanda: MESA });
    mockUrl = { comanda: "14", taxa: "10" };
    await abrirCaixa();
    expect(mockGetComanda).toHaveBeenCalledTimes(1);
    expect(linhas()).toEqual(ESPERADO);
    // URL limpa: re-render não cobra de novo.
    await act(async () => { root.render(<Caixa />); });
    await esperar();
    expect(mockGetComanda).toHaveBeenCalledTimes(1);
  });
});

// 29/12/2026 (qa-ad-07): a taxa e o couvert deixam de parecer produto só NA
// TELA. A venda (e a nota, que sai dela) vai com as mesmas linhas e valores.
describe("a venda da mesa continua a mesma", () => {
  it("linhas, valores e total do POST", async () => {
    mockGetComanda.mockResolvedValue({ comanda: MESA });
    mockUrl = { comanda: "14", taxa: "10" };
    await abrirCaixa();
    await act(async () => { st.cartProps.onFinalize(); });
    await esperar();
    expect(mockCreateSale).toHaveBeenCalledTimes(1);
    const corpo: any = mockCreateSale.mock.calls[0][1];
    expect(corpo.items.map((i: any) => [i.product_id, i.product_name_snapshot, i.quantity, i.unit_price])).toEqual([
      [undefined, "Long neck", 5, 12],
      [undefined, "Porção", 1, 40],
      [undefined, "Taxa de serviço (10%)", 1, 10],
      [undefined, "Couvert artístico (4 × R$ 15,00)", 1, 60],
    ]);
    expect(corpo).toMatchObject({ payment_method: "pix", comanda_service_fee_pct: 10 });
  });
});

// 29/12/2026: cobrar a mesa apagava em silêncio a venda que estava no Caixa.
describe("cobrar a mesa com uma venda começada", () => {
  async function comVenda() {
    await abrirCaixa();
    await enterNaBusca("243");
    mockGetComanda.mockResolvedValue({ comanda: MESA });
    mockUrl = { comanda: "14", taxa: "10" };
    await act(async () => { root.render(<Caixa />); });
    await esperar();
  }

  it("pergunta antes; Ficar na venda não mexe em nada e limpa o endereço", async () => {
    await comVenda();
    expect(linhas()).toEqual(["Cordão×1"]);
    expect(st.comandas.pergunta).toEqual({
      titulo: "Já tem uma venda começada",
      texto: "Para cobrar a mesa 07, o Caixa precisa limpar a venda que está aberta. Os itens dela saem do carrinho.",
      limpar: "Limpar e cobrar a mesa",
      ficar: "Ficar na venda",
    });
    await act(async () => { st.comandas.ficarNaVenda(); });
    await esperar();
    expect(st.comandas.pergunta).toBeNull();
    expect(linhas()).toEqual(["Cordão×1"]);
    expect(mockUrl.comanda).toBe("undefined");
  });

  it("Limpar e cobrar: só a comanda no carrinho, e a venda dela é a de sempre", async () => {
    await comVenda();
    await act(async () => { st.comandas.confirmarCobranca(); });
    await esperar();
    expect(st.comandas.pergunta).toBeNull();
    expect(linhas()).toEqual(ESPERADO);
    expect(mockUrl.comanda).toBe("undefined");
    await act(async () => { st.cartProps.onFinalize(); });
    await esperar();
    const corpo: any = mockCreateSale.mock.calls[0][1];
    expect(corpo.items.map((i: any) => [i.product_name_snapshot, i.quantity, i.unit_price])).toEqual([
      ["Long neck", 5, 12], ["Porção", 1, 40], ["Taxa de serviço (10%)", 1, 10], ["Couvert artístico (4 × R$ 15,00)", 1, 60],
    ]);
  });

  it("a venda recuperada ao abrir o Caixa também conta", async () => {
    await abrirCaixa();
    await enterNaBusca("243");
    await act(async () => { root.unmount(); });
    root = createRoot(host);
    mockGetComanda.mockResolvedValue({ comanda: MESA });
    mockUrl = { comanda: "14", taxa: "10" };
    await abrirCaixa();
    expect(st.comandas.pergunta).toBeTruthy();
    expect(linhas()).toEqual(["Cordão×1"]);
  });

  it("a mesma comanda que já está no carrinho entra de novo sem pergunta", async () => {
    mockGetComanda.mockResolvedValue({ comanda: MESA });
    mockUrl = { comanda: "14", taxa: "10" };
    await abrirCaixa();
    await act(async () => { root.render(<Caixa />); });
    mockUrl = { comanda: "14", taxa: "0" };
    await act(async () => { root.render(<Caixa />); });
    await esperar();
    expect(st.comandas.pergunta).toBeNull();
    expect(linhas()).toEqual(["Long neck×5", "Porção×1", "Couvert artístico (4 × R$ 15,00)×1"]);
  });
});

describe("no celular, a tela rola até o carrinho", () => {
  const larguraDeAntes = window.innerWidth;
  afterEach(() => { (window as any).innerWidth = larguraDeAntes; });
  async function rolagens(largura: number) {
    (window as any).innerWidth = largura;
    const rolar = jest.fn();
    await abrirCaixa();
    (st.cartHeadRef as any).current = { scrollIntoView: rolar };
    mockGetComanda.mockResolvedValue({ comanda: MESA });
    mockUrl = { comanda: "14", taxa: "10" };
    await act(async () => { root.render(<Caixa />); });
    await esperar();
    await act(async () => { await new Promise((ok) => setTimeout(ok, 250)); });
    expect(linhas()).toEqual(ESPERADO);
    return rolar.mock.calls;
  }
  it("em 390 px, uma vez, com o topo do carrinho no topo da tela", async () => {
    expect(await rolagens(390)).toEqual([[{ behavior: "smooth", block: "start" }]]);
  });
  it("no computador o carrinho já está à vista: não rola", async () => {
    expect(await rolagens(1300)).toEqual([]);
  });
});

describe("busca da comanda que falha", () => {
  it("avisa, limpa a URL e o próximo toque na mesma mesa busca de novo", async () => {
    mockGetComanda.mockRejectedValueOnce({ status: 0 });
    mockUrl = { comanda: "14", taxa: "10" };
    await abrirCaixa();
    expect(mockUrl.comanda).toBe("undefined");
    // No expo-router, limpar a URL renderiza a tela de novo.
    await act(async () => { root.render(<Caixa />); });
    // A mesma mesa de novo, com o Caixa ainda montado.
    mockGetComanda.mockResolvedValueOnce({ comanda: MESA });
    mockUrl = { comanda: "14", taxa: "10" };
    await act(async () => { root.render(<Caixa />); });
    await esperar();
    expect(mockGetComanda).toHaveBeenCalledTimes(2);
    expect(linhas()).toEqual(ESPERADO);
  });
});
