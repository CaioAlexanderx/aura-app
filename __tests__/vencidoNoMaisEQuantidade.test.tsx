// ============================================================
// 21/12/2026 (QA qa-pf-01, Perfumaria): o aviso de produto vencido
// aparecia no bipe e no toque, mas o "+" do carrinho e a quantidade
// digitada punham o lote vencido sem aviso. Agora toda forma de aumentar a
// quantidade que alcance o lote vencido pergunta igual:
//   1. "+" que passa do que sai antes do vencido: aviso; "no prazo" soma
//   2. quantidade digitada que passa: aviso; "Não vender" deixa como estava
//   3. diminuir ou ficar dentro do bom: nada pergunta
//   4. "Não deixar vender": o "+" nunca passa
//   5. 29/12/2026: o que entra de uma vez (ordem, comanda, orçamento, venda
//      recuperada) pergunta no Finalizar, antes de cobrar; é aviso, não trava
//   6. 29/12/2026: o mesmo item avulso e dentro de kit soma, em qualquer ordem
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
// p1: 2 unidades saem antes do lote vencido (antes_do_vencido = 2).
const mockVencidos = { controle: true, vencido_no_caixa: "avisa", itens: [
  { product_id: "perfume06", variant_id: null, antes_do_vencido: 2, lote: "H2207", validade: "2026-11-30", vencidas: 4 },
  // O kit leva 1 perfume: sozinho, 2 kits saem antes do vencido.
  { product_id: "kitDia", variant_id: null, antes_do_vencido: 2, lote: "H2207", validade: "2026-11-30", vencidas: 1, kit: true },
] };
const mockItensDosKits = { kitDia: [
  { product_id: "perfume06", variant_id: null, quantidade: 1, nome: "Perfume" },
  { product_id: "sabonete", variant_id: null, quantidade: 1, nome: "Sabonete" },
] };
let mockSettings: any = { lote_validade: true };
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => ({ data: o && o.queryKey && o.queryKey[0] === "validades-caixa" ? mockVencidos : o && o.queryKey && o.queryKey[0] === "kit" ? mockItensDosKits : undefined, isLoading: false }),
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
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => ({}),
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), setParams: jest.fn() }),
  usePathname: () => "/pdv",
}));
const mockProdutos = [
  { id: "blusa143", name: "Blusa Bojo", price: 50, stock: 5, stock_qty: 5, barcode: "143", is_active: true },
  { id: "cordao243", name: "Cordão", price: 60, stock: 5, stock_qty: 5, barcode: "243", is_active: true },
  { id: "vestido43", name: "Vestido Laço", price: 79.9, stock: 6, stock_qty: 6, barcode: "", has_variants: true, variant_barcodes: ["43"], is_active: true },
  { id: "perfume06", name: "Perfume", price: 329.9, stock: 6, stock_qty: 6, barcode: "06", is_active: true },
  { id: "kitDia", name: "Kit Dia", price: 399, stock: 6, stock_qty: 6, barcode: "", kitModo: "na_hora", is_active: true },
  { id: "conjunto65", name: "Conjunto Coração", price: 69.9, stock: 1, stock_qty: 1, barcode: "", has_variants: true, variant_barcodes: ["65"], is_active: true },
  { id: "macaquinho65", name: "Macaquinho Bordado", price: 129.9, stock: 4, stock_qty: 4, barcode: "65", is_active: true },
  { id: "tenisDaLoja", name: "Tênis da Loja", price: 200, stock: 4, stock_qty: 4, barcode: "7890000000011", lojaDonaId: "co-1", is_active: true },
  { id: "tenisDoGrupo", name: "Tênis do Grupo", price: 210, stock: 4, stock_qty: 4, barcode: "7890000000011", lojaDonaId: "co-2", isGroupShared: true, is_active: true },
];
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: mockProdutos }) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: [] }) }));
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: mockSettings, isLoading: false, invalidate: jest.fn() }),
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
jest.mock("@/hooks/useComandaNoCaixa", () => ({ useComandaNoCaixa: () => ({}) }));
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
  mockSettings = { lote_validade: true };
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

const perfume = () => mockProdutos.find((p) => p.id === "perfume06") as any;
async function tocar() { await act(async () => { st.handleAddProduct(perfume()); }); await esperar(); }
async function mais() { await act(async () => { st.cartProps.onInc("perfume06"); }); await esperar(); }
async function digitar(n: number) { await act(async () => { st.cartProps.onSetQty!("perfume06", n); }); await esperar(); }
async function menos() { await act(async () => { st.cartProps.onDec("perfume06"); }); await esperar(); }

describe("vencido no + e na quantidade digitada", () => {
  it("+ que passa do lote bom: aviso; \"a embalagem está no prazo\" soma e não pergunta de novo", async () => {
    await abrirCaixa();
    await tocar();
    await mais();
    expect(carrinho()).toEqual(["perfume06×2"]);
    expect(st.avisoVencido).toBeNull();
    await mais(); // a 3a unidade já é do lote vencido
    expect(st.avisoVencido).toMatchObject({ lote: "H2207", nome: "Perfume" });
    expect(carrinho()).toEqual(["perfume06×2"]);
    await act(async () => { st.venderVencido(); });
    await esperar();
    expect(carrinho()).toEqual(["perfume06×3"]);
    await mais(); // "Só avisar": conferido, não pergunta de novo
    expect(st.avisoVencido).toBeNull();
    expect(carrinho()).toEqual(["perfume06×4"]);
  });

  it("quantidade digitada que passa: aviso; \"Não vender\" deixa como estava; dentro do bom passa direto", async () => {
    await abrirCaixa();
    await tocar();
    await digitar(2);
    expect(st.avisoVencido).toBeNull();
    expect(carrinho()).toEqual(["perfume06×2"]);
    await digitar(5);
    expect(st.avisoVencido).not.toBeNull();
    expect(carrinho()).toEqual(["perfume06×2"]);
    await act(async () => { st.naoVenderVencido(); });
    await esperar();
    expect(carrinho()).toEqual(["perfume06×2"]);
    await digitar(5);
    await act(async () => { st.venderVencido(); });
    await esperar();
    expect(carrinho()).toEqual(["perfume06×5"]);
  });

  it("diminuir não pergunta", async () => {
    await abrirCaixa();
    await tocar();
    await mais();
    await mais();
    await act(async () => { st.venderVencido(); });
    await esperar();
    await menos();
    await digitar(1);
    expect(st.avisoVencido).toBeNull();
    expect(carrinho()).toEqual(["perfume06×1"]);
  });

  it("Não deixar vender: o + nunca passa do lote bom", async () => {
    mockSettings = { lote_validade: true, vencido_no_caixa: "trava" };
    await abrirCaixa();
    await tocar();
    await mais();
    await mais();
    expect(st.avisoVencido).toMatchObject({ modo: "trava" });
    await act(async () => { st.venderVencido(); });
    await esperar();
    expect(carrinho()).toEqual(["perfume06×2"]);
  });
});

describe("o mesmo item avulso e dentro do kit", () => {
  const kit = () => mockProdutos.find((p) => p.id === "kitDia") as any;
  const tocarKit = async () => { await act(async () => { st.handleAddProduct(kit()); }); await esperar(); };
  const finalizar = async () => { await act(async () => { st.handleFinalize(); }); await esperar(); };

  it("2 avulsos e depois o kit: o kit pergunta e diz qual item", async () => {
    await abrirCaixa();
    await tocar();
    await mais();
    expect(st.avisoVencido).toBeNull();
    await tocarKit();
    expect(st.avisoVencido).toMatchObject({ lote: "H2207", nome: "Kit Dia · Perfume", modo: "avisa" });
    expect(carrinho()).toEqual(["perfume06×2"]);
    await act(async () => { st.venderVencido(); });
    await esperar();
    expect(carrinho().sort()).toEqual(["kitDia×1", "perfume06×2"]);
    // Conferido: nem o + nem o Finalizar perguntam de novo.
    await mais();
    expect(st.avisoVencido).toBeNull();
    await act(async () => { st.cartProps.onPay("pix" as any); });
    await finalizar();
    expect(st.avisoVencido).toBeNull();
    expect(mockCreateSale).toHaveBeenCalledTimes(1);
  });

  it("kit primeiro: o primeiro avulso ainda passa, o segundo pergunta", async () => {
    await abrirCaixa();
    await tocarKit();
    await tocar();
    expect(st.avisoVencido).toBeNull();
    await mais();
    expect(st.avisoVencido).toMatchObject({ nome: "Perfume" });
    expect(carrinho().sort()).toEqual(["kitDia×1", "perfume06×1"]);
  });

  it("o que entrou de uma vez (kit e avulsos): Finalizar pergunta", async () => {
    await abrirCaixa();
    await act(async () => { st.cartProps.onPay("pix" as any); });
    await act(async () => {
      st.lancarOsNoCarrinho("os-1", [
        { description: "Perfume", product_id: "perfume06", quantity: 2, unit_price: 329.9 },
        { description: "Kit Dia", product_id: "kitDia", quantity: 1, unit_price: 399 },
      ]);
    });
    await finalizar();
    expect(st.avisoVencido).toMatchObject({ lote: "H2207" });
    expect(mockCreateSale).not.toHaveBeenCalled();
  });

  it("Não deixar vender: o kit que passa do lote bom não entra", async () => {
    mockSettings = { lote_validade: true, vencido_no_caixa: "trava" };
    await abrirCaixa();
    await tocar();
    await mais();
    await tocarKit();
    expect(st.avisoVencido).toMatchObject({ modo: "trava" });
    await act(async () => { st.venderVencido(); });
    await esperar();
    expect(carrinho()).toEqual(["perfume06×2"]);
  });

  it("dentro do lote bom: 1 avulso e 1 kit vendem direto", async () => {
    await abrirCaixa();
    await act(async () => { st.cartProps.onPay("pix" as any); });
    await tocar();
    await tocarKit();
    await finalizar();
    expect(st.avisoVencido).toBeNull();
    expect(mockCreateSale).toHaveBeenCalledTimes(1);
  });
});

describe("vencido que entrou de uma vez no carrinho", () => {
  const lancar = (qtd: number) => act(async () => {
    st.lancarOsNoCarrinho("os-1", [{ description: "Perfume", product_id: "perfume06", quantity: qtd, unit_price: 329.9 }]);
  });
  const finalizar = async () => { await act(async () => { st.handleFinalize(); }); await esperar(); };

  it("ordem ou comanda com 3 (2 bons): Finalizar pergunta; \"no prazo\" vende sem perguntar de novo", async () => {
    await abrirCaixa();
    await act(async () => { st.cartProps.onPay("pix" as any); });
    await lancar(3);
    await finalizar();
    expect(st.avisoVencido).toMatchObject({ lote: "H2207", nome: "Perfume", modo: "avisa" });
    expect(mockCreateSale).not.toHaveBeenCalled();
    await act(async () => { st.naoVenderVencido(); });
    await esperar();
    expect(carrinho()).toEqual(["perfume06×3"]);
    await finalizar();
    await act(async () => { st.venderVencido(); });
    await esperar();
    expect(st.avisoVencido).toBeNull();
    expect(mockCreateSale).toHaveBeenCalledTimes(1);
  });

  it("dentro do lote bom: vende direto", async () => {
    await abrirCaixa();
    await act(async () => { st.cartProps.onPay("pix" as any); });
    await lancar(2);
    await finalizar();
    expect(st.avisoVencido).toBeNull();
    expect(mockCreateSale).toHaveBeenCalledTimes(1);
  });

  it("venda recuperada: a resposta de antes não vale; pergunta no Finalizar", async () => {
    await abrirCaixa();
    await act(async () => { st.cartProps.onPay("pix" as any); });
    await tocar();
    await digitar(3);
    await act(async () => { st.venderVencido(); });
    await esperar();
    await act(async () => { root.unmount(); });
    root = createRoot(host);
    await abrirCaixa();
    expect(carrinho()).toEqual(["perfume06×3"]);
    await finalizar();
    expect(st.avisoVencido).not.toBeNull();
    expect(mockCreateSale).not.toHaveBeenCalled();
  });

  it("controle desligado: nada pergunta", async () => {
    mockSettings = { lote_validade: false };
    await abrirCaixa();
    await act(async () => { st.cartProps.onPay("pix" as any); });
    await lancar(3);
    await finalizar();
    expect(st.avisoVencido).toBeNull();
    expect(mockCreateSale).toHaveBeenCalledTimes(1);
  });
});
