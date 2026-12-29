// ============================================================
// "Lançar a venda" (histórico do produto, entrega 3): o caminho mais sensível.
//
// O usePdvState e o useCart de verdade. A venda comum não pode mudar em nada;
// `no_lugar_da_mudanca` só vai na venda que nasceu do botão e nunca vai para a
// fila sem internet; a venda que já estava começada não se perde.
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
  const estado: any = { company: { id: "co-1", plan: "negocio" }, user: { id: "u-1", is_staff: false }, isDemo: false, companyLogo: null, switchCompany: jest.fn(() => Promise.resolve()) };
  (globalThis as any).__estadoAuth = estado;
  const useAuthStore = Object.assign(
    (sel?: (s: any) => any) => (typeof sel === "function" ? sel(estado) : estado),
    { getState: () => estado, setState: () => {}, subscribe: () => () => {} },
  );
  return { useAuthStore };
});
const mockToast = { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() };
jest.mock("@/components/Toast", () => ({
  toast: {
    error: (...a: any[]) => mockToast.error(...a), success: (...a: any[]) => mockToast.success(...a),
    info: (...a: any[]) => mockToast.info(...a), warning: (...a: any[]) => mockToast.warning(...a),
  },
}));
const mockInvalidate = jest.fn();
const mockMutate = jest.fn();
const mockCache = jest.fn();
const mockQueries: any[] = [];
jest.mock("@tanstack/react-query", () => ({
  useQuery: (opts: any) => {
    mockQueries.push(opts);
    if (opts?.queryKey?.[0] === "caixa-mudanca-variacoes" && opts.enabled !== false) return (globalThis as any).__variacoes;
    return { data: undefined, isLoading: false };
  },
  useQueryClient: () => ({ invalidateQueries: (...a: any[]) => mockInvalidate(...a), setQueryData: jest.fn(), setQueriesData: (...a: any[]) => mockCache(...a) }),
  useMutation: (o: any) => { if (o && o.onSuccess && o.networkMode === "always") (globalThis as any).__mutacao = o; return ({ mutate: (...a: any[]) => mockMutate(...a), mutateAsync: jest.fn() }); },
}));
const mockPush = jest.fn();
const mockSetParams = jest.fn();
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => (globalThis as any).__params || {},
  router: { push: (...a: any[]) => mockPush(...a), setParams: (...a: any[]) => mockSetParams(...a), replace: jest.fn() },
  useRouter: () => ({ push: (...a: any[]) => mockPush(...a), replace: jest.fn(), setParams: jest.fn() }),
  usePathname: () => "/pdv",
}));
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: (globalThis as any).__produtos || [], isLoading: !!(globalThis as any).__carregando }) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: [] }) }));
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: (globalThis as any).__settings || {}, isLoading: false, invalidate: jest.fn() }),
  validateSaleAgainstSettings: () => ({ ok: true, missing: [] }),
}));
jest.mock("@/hooks/useCategories", () => ({ useCategories: () => ({ flattened: [] }) }));
jest.mock("@/hooks/useCaixa", () => ({ useCaixa: () => ({ sessaoAtiva: null, isAberto: true, isLoading: false, invalidate: jest.fn() }) }));
jest.mock("@/hooks/useGlobalBarcodeScanner", () => ({ useGlobalBarcodeScanner: () => {} }));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => null }));
jest.mock("@/hooks/useMatconQuote", () => ({ useMatconQuote: () => ({}) }));
jest.mock("@/hooks/useMatconReferral", () => ({ useMatconReferral: () => ({ clear: () => {} }) }));
jest.mock("@/hooks/useOrcamentoNoCaixa", () => ({ useOrcamentoNoCaixa: () => {}, chaveDoOrcamento: () => null }));
jest.mock("@/hooks/useComandaNoCaixa", () => ({ useComandaNoCaixa: () => ({}) }));
jest.mock("@/components/screens/pdv/ComandasAbertasPanel", () => ({ useComandasAbertas: () => ({ comandas: [] }) }));
jest.mock("@/components/screens/pdv/flyToCart", () => ({ flyToCart: jest.fn() }));
const mockFila = jest.fn((..._a: any[]) => Promise.resolve(null));
jest.mock("@/lib/offline/caixaPelaFila", () => ({ ...jest.requireActual("@/lib/offline/caixaPelaFila"), finalizarPelaFila: (...a: any[]) => mockFila(...a) }));
let mockDesktop = false;
jest.mock("@/lib/desktop", () => ({ ...jest.requireActual("@/lib/desktop"), ehDesktop: () => mockDesktop }));
jest.mock("@/services/nfceApi", () => ({ nfceApi: {} }));
jest.mock("@/services/creditApi", () => ({ creditApi: {} }));
jest.mock("@/services/warrantiesApi", () => ({ warrantiesApi: {} }));
const mockScan = jest.fn((..._a: any[]) => Promise.resolve({} as any));
jest.mock("@/services/api", () => ({
  companiesApi: { variants: jest.fn(() => Promise.resolve({ variants: [] })) },
  pdvApi: { scan: (...a: any[]) => mockScan(...a), createSale: jest.fn() },
  couponsApi: {},
  employeesApi: { list: jest.fn() },
  request: jest.fn(),
}));

import { usePdvState } from "@/hooks/usePdvState";
import { guardarVenda, recuperarVenda } from "@/utils/vendaGuardada";
import {
  avisoDaVendaNoLugar, camposDaMudancaNaVenda, itensQueBaixam, lerNoLugar, mudancaDaUrl, rotaDaVendaNoLugar, TEXTOS_DA_MUDANCA as T,
} from "@/utils/vendaNoLugar";
import { motivoParaNaoIrPelaFila } from "@/lib/offline/vendaPelaFila";

const LOJA = "co-1";
const P1 = "11111111-1111-4111-8111-111111111111";
const P2 = "22222222-2222-4222-8222-222222222222";
const V1 = "33333333-3333-4333-8333-333333333333";
const URL_MUDANCA = { mudanca: "8123", produto: P1, variacao: V1, pecas: "2", loja: LOJA };
const CATALOGO = [
  { id: P1, name: "Vestido Midi", price: 189.9, stock: 6, unit: "un", has_variants: true, outQty: 0, outByVariant: {} },
  { id: P2, name: "Brinco Argola", price: 59.9, stock: 5, unit: "un", outQty: 0, outByVariant: {} },
];
const VARIACOES = { data: { variants: [{ id: V1, attributes: [{ attribute: "cor", value: "Azul" }, { attribute: "tamanho", value: "M" }], stock_qty: 2, is_active: true, price: null }] }, isError: false, refetch: jest.fn() };
const LINHA = P1 + "__" + V1;
const GUARDADA = { cart: [{ productId: P2, name: "Brinco Argola", price: 59.9, qty: 3 }], payment: "dinheiro", idempotencyKey: "chave-da-guardada" };

let host: HTMLDivElement, root: Root, st: ReturnType<typeof usePdvState>;
function Caixa() { st = usePdvState(); return null; }
const poe = (k: string, v: any) => { (globalThis as any)[k] = v; };
async function montar() { await act(async () => { root.render(<Caixa />); }); await esperar(); }
async function esperar() { await act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); }); }
const faz = async (f: () => any) => { await act(async () => { await f(); }); await esperar(); };
const carrinho = () => (st.displayItems as any[]).map((i) => [i.productId, i.qty, i.price]);
const guardada = () => recuperarVenda<any>(LOJA, "u-1");
const corpo = () => mockMutate.mock.calls[mockMutate.mock.calls.length - 1][0];
const callbacks = () => mockMutate.mock.calls[mockMutate.mock.calls.length - 1][1];
const venda = (noLugar: any) => ({ sale: { id: "venda-1", sale_number: 1341 }, no_lugar: noLugar });

beforeEach(() => {
  poe("IS_REACT_ACT_ENVIRONMENT", true);
  window.localStorage.clear(); window.sessionStorage.clear();
  poe("__produtos", CATALOGO); poe("__carregando", false); poe("__variacoes", VARIACOES); poe("__settings", {});
  poe("__params", { ...URL_MUDANCA });
  mockQueries.length = 0; mockDesktop = false;
  [mockToast.error, mockToast.success, mockToast.info, mockInvalidate, mockMutate, mockPush, mockSetParams, mockScan, mockFila, mockCache].forEach((m) => (m as jest.Mock).mockClear());
  (globalThis as any).__estadoAuth.company = { id: LOJA, plan: "negocio" };
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

describe("regras", () => {
  test("endereço de ida e volta; pela metade não vale", () => {
    const rota = rotaDaVendaNoLugar({ mudanca: "8123", produto: P1, variacao: null, pecas: 2.5, loja: LOJA });
    expect(rota).toBe("/pdv?mudanca=8123&produto=" + P1 + "&pecas=2.5&loja=co-1");
    expect(mudancaDaUrl(Object.fromEntries(new URLSearchParams(rota.split("?")[1])))).toEqual({ mudanca: "8123", produto: P1, variacao: null, pecas: 2.5, loja: LOJA });
    [{}, null, { ...URL_MUDANCA, pecas: "0" }, { ...URL_MUDANCA, loja: "" }, { ...URL_MUDANCA, mudanca: undefined }].forEach((x) => expect(mudancaDaUrl(x as any)).toBeNull());
  });
  test("corpo da venda comum: nenhum campo", () => {
    expect(Object.keys(camposDaMudancaNaVenda(null))).toEqual([]);
    expect(camposDaMudancaNaVenda("8123")).toEqual({ no_lugar_da_mudanca: "8123" });
  });
  test("aviso ao concluir", () => {
    const l = (o: any) => lerNoLugar({ no_lugar: { historico_id: "8123", pecas: 2, resto: 0, estoque: 6, ...o } });
    expect(avisoDaVendaNoLugar(1341, l({}), 2)).toBe("Venda nº 1341 lançada. Ela ficou no lugar da mudança à mão e o estoque continua em 6.");
    expect(avisoDaVendaNoLugar(1341, l({}), 3)).toBe("Venda nº 1341 lançada. Ela ficou no lugar da mudança à mão.");
    expect(avisoDaVendaNoLugar(1341, l({ pecas: 1, resto: 1 }), 1)).toBe("Venda nº 1341 lançada. Ela ficou no lugar de 1 das 2 peças. Falta 1 sem motivo.");
    expect(avisoDaVendaNoLugar(1341, l({ pecas: 0 }), 0)).toBeNull();
    expect(avisoDaVendaNoLugar(1341, lerNoLugar({}), 2)).toBeNull();
  });
  test("o estoque da tela só baixa o que saiu agora", () => {
    const itens = [{ product_id: P1, variant_id: V1, quantity: 3 }, { product_id: P2, variant_id: null, quantity: 1 }];
    const l = lerNoLugar({ no_lugar: { historico_id: "1", pecas: 2, resto: 0, estoque: 5 } });
    expect(itensQueBaixam(itens, l, { produto: P1, variacao: V1 }).map((i) => i.quantity)).toEqual([1, 1]);
    expect(itensQueBaixam(itens, null, null)).toBe(itens);
  });
  test("a fila do computador recusa a venda com o campo", () => {
    expect(motivoParaNaoIrPelaFila({ items: [{ product_id: P1, quantity: 1, unit_price: 10 }], payment_method: "pix", no_lugar_da_mudanca: "8123" } as any)).toBeTruthy();
  });
});

describe("a venda comum não muda", () => {
  test("sem ?mudanca=: nenhuma busca, nenhum campo no POST, guarda como sempre", async () => {
    poe("__params", {});
    await montar();
    expect(st.mudanca.ativa).toBe(false);
    await faz(() => st.handleAddProduct(CATALOGO[1] as any));
    await faz(() => st.cartProps.onFinalize());
    expect("no_lugar_da_mudanca" in corpo()).toBe(false);
    expect(mockQueries.some((q) => q.queryKey?.[0] === "caixa-mudanca-variacoes" && q.enabled)).toBe(false);
    await faz(() => callbacks().onSuccess({ sale: { id: "v", sale_number: 9 } }));
    expect(mockToast.success).toHaveBeenCalledWith("Venda registrada!");
    expect(st.lastSale!.noLugar).toBeUndefined();
  });
  test("sem ?mudanca= a venda guardada volta ao abrir e a fila sem internet segue valendo", async () => {
    guardarVenda(LOJA, "u-1", GUARDADA);
    poe("__params", {});
    mockDesktop = true;
    await montar();
    expect(carrinho()).toEqual([[P2, 3, 59.9]]);
    await faz(() => st.setPayment("pix"));
    await faz(() => st.cartProps.onFinalize());
    await faz(() => callbacks().onError({ isNetworkError: true, status: 0 }));
    expect(mockFila).toHaveBeenCalledTimes(1);
  });
});

describe("a venda no lugar da mudança", () => {
  test("produto, cor, tamanho e quantidade já postos; o POST leva o campo", async () => {
    await montar();
    expect(st.mudanca.estado).toBe("pronta");
    expect(carrinho()).toEqual([[LINHA, 2, 189.9]]);
    expect(st.mudanca.nome).toBe("Vestido Midi (Azul · M)");
    await faz(() => st.cartProps.onFinalize());
    expect(corpo().no_lugar_da_mudanca).toBe("8123");
    expect(corpo().items).toEqual([expect.objectContaining({ product_id: P1, variant_id: V1, quantity: 2 })]);
  });
  test("preço, quantidade e outros produtos continuam livres", async () => {
    await montar();
    await faz(() => st.cartProps.onSetQty(LINHA, 1));
    await faz(() => st.cartProps.onPriceChange(LINHA, 150));
    await faz(() => st.handleAddProduct(CATALOGO[1] as any));
    expect(carrinho()).toEqual([[LINHA, 1, 150], [P2, 1, 59.9]]);
    await faz(() => st.cartProps.onFinalize());
    expect(corpo().no_lugar_da_mudanca).toBe("8123");
  });
  test("concluiu: aviso, histórico atualizado, URL limpa e a próxima venda sem o campo", async () => {
    await montar();
    await faz(() => st.cartProps.onFinalize());
    await faz(() => callbacks().onSuccess(venda({ historico_id: "8123", pecas: 2, resto: 0, estoque: 6 })));
    expect(st.lastSale!.noLugar).toEqual({ texto: "Venda nº 1341 lançada. Ela ficou no lugar da mudança à mão e o estoque continua em 6.", produto: P1 });
    expect(mockInvalidate).toHaveBeenCalledWith({ queryKey: ["historico-produto"] });
    expect(mockSetParams.mock.calls[0][0]).toHaveProperty("mudanca", undefined);
    // A URL do teste não muda sozinha: mesmo assim o pedido não vale de novo.
    expect(st.mudanca.ativa).toBe(false);
    await faz(() => st.newSale());
    await faz(() => st.handleAddProduct(CATALOGO[1] as any));
    await faz(() => st.cartProps.onFinalize());
    expect("no_lugar_da_mudanca" in corpo()).toBe(false);
  });
  test("o estoque guardado na tela não baixa as peças que já tinham saído", async () => {
    await montar();
    await faz(() => st.cartProps.onFinalize());
    (globalThis as any).__mutacao.onSuccess(venda({ historico_id: "8123", pecas: 2, resto: 0, estoque: 6 }), corpo());
    const muda = mockCache.mock.calls[0][1];
    expect(muda({ products: [{ id: P1, variants_stock_total: 6 }] }).products[0].variants_stock_total).toBe(6);
  });
  test("tirou o produto e deixou outro: a venda sai comum, sem o campo", async () => {
    await montar();
    await faz(() => st.handleAddProduct(CATALOGO[1] as any));
    await faz(() => st.cartProps.onRemove(LINHA));
    expect(st.mudanca).toMatchObject({ estado: "pronta", noCarrinho: false });
    await faz(() => st.cartProps.onFinalize());
    expect("no_lugar_da_mudanca" in corpo()).toBe(false);
  });
  test("esvaziou o carrinho (lixeira ou Limpar): saiu do modo, e o que vier depois é venda comum", async () => {
    await montar();
    await faz(() => st.cartProps.onRemove(LINHA));
    expect(st.mudanca.ativa).toBe(false);
    await faz(() => st.handleAddProduct(CATALOGO[1] as any));
    await faz(() => st.cartProps.onFinalize());
    expect("no_lugar_da_mudanca" in corpo()).toBe(false);
  });
  test("Limpar faz o mesmo", async () => {
    await montar();
    await faz(() => st.cartProps.onClear());
    expect(st.mudanca.ativa).toBe(false);
    expect(carrinho()).toEqual([]);
  });
  test("desistir: carrinho vazio, nada vendido, volta ao histórico do produto", async () => {
    await montar();
    await faz(() => st.mudanca.desistir());
    expect(st.mudanca.ativa).toBe(false);
    expect(carrinho()).toEqual([]);
    expect(mockMutate).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith("/estoque/historico?produto=" + P1);
  });
  test("trocou de loja no meio: sai do modo", async () => {
    await montar();
    (globalThis as any).__estadoAuth.company = { id: "co-2", plan: "negocio" };
    await montar();
    expect(st.mudanca.ativa).toBe(false);
    expect(carrinho()).toEqual([]);
  });
  test("aberto em outra loja: não monta e oferece trocar", async () => {
    poe("__params", { ...URL_MUDANCA, loja: "co-2" });
    await montar();
    expect(st.mudanca).toMatchObject({ estado: "outra_loja", aviso: T.outraLoja });
    expect(carrinho()).toEqual([]);
    await faz(() => st.mudanca.trocarDeLoja());
    expect((globalThis as any).__estadoAuth.switchCompany).toHaveBeenCalledWith("co-2");
  });
  test("o que não combina some: orçamento, pedido, comanda, condicional e ordem de serviço", async () => {
    poe("__settings", { comanda_enabled: true, os_enabled: true });
    await montar();
    expect(st.cartProps).toMatchObject({ showOrcamento: false, onSaveQuote: undefined, pedido: null, comanda: null, condicionalMenu: null, condicional: null });
    await faz(() => st.lancarOsNoCarrinho("os-1", [{ description: "Lente", quantity: 1, unit_price: 100 }]));
    expect(carrinho()).toEqual([[LINHA, 2, 189.9]]);
  });
  test("enquanto abre, nada entra no carrinho nem se conclui", async () => {
    poe("__variacoes", { data: undefined, isError: false, refetch: jest.fn() });
    await montar();
    expect(st.mudanca.estado).toBe("carregando");
    await faz(() => st.handleAddProduct(CATALOGO[1] as any));
    await faz(() => st.cartProps.onFinalize());
    expect(carrinho()).toEqual([]);
    expect(mockMutate).not.toHaveBeenCalled();
  });
  test("cor desativada ou produto fora do Caixa: diz e não monta", async () => {
    poe("__variacoes", { ...VARIACOES, data: { variants: [] } });
    await montar();
    expect(st.mudanca).toMatchObject({ estado: "erro", aviso: T.semVariacao });
    poe("__params", { ...URL_MUDANCA, produto: "nao-existe" });
    await montar();
    expect(st.mudanca).toMatchObject({ estado: "erro", aviso: T.semProduto });
  });
});

describe("recusa e sem internet", () => {
  test("409 MUDANCA_COM_VENDA: a frase do servidor na faixa, carrinho intacto", async () => {
    await montar();
    await faz(() => st.cartProps.onFinalize());
    await faz(() => callbacks().onError({ status: 409, data: { error: "Esta mudança já virou a venda nº 1340.", code: "MUDANCA_COM_VENDA" } }));
    expect(st.mudanca.aviso).toBe("Esta mudança já virou a venda nº 1340.");
    expect(mockToast.error).not.toHaveBeenCalled();
    expect(carrinho()).toEqual([[LINHA, 2, 189.9]]);
  });
  test("app para PC sem internet: nunca vai para a fila; o carrinho e o campo ficam", async () => {
    mockDesktop = true;
    await montar();
    await faz(() => st.cartProps.onFinalize());
    await faz(() => callbacks().onError({ isNetworkError: true, status: 0 }));
    expect(mockFila).not.toHaveBeenCalled();
    expect(mockToast.error).toHaveBeenCalledWith(T.semInternetNaVenda);
    expect(carrinho()).toEqual([[LINHA, 2, 189.9]]);
    expect(guardada()).toBeNull();
    await faz(() => st.cartProps.onFinalize());
    expect(corpo().no_lugar_da_mudanca).toBe("8123");
  });
});

describe("já havia uma venda começada", () => {
  beforeEach(() => { guardarVenda(LOJA, "u-1", GUARDADA); });
  test("pergunta antes e não mexe em nada", async () => {
    await montar();
    expect(st.mudanca.estado).toBe("perguntando");
    expect(carrinho()).toEqual([]);
    expect(guardada()).toMatchObject({ idempotencyKey: "chave-da-guardada" });
  });
  test("continuar a que estava: ela volta inteira e o modo acaba", async () => {
    await montar();
    await faz(() => st.mudanca.continuarAOutra());
    expect(st.mudanca.ativa).toBe(false);
    expect(carrinho()).toEqual([[P2, 3, 59.9]]);
  });
  test("lançar esta e concluir: a outra não é tocada e volta na próxima venda", async () => {
    await montar();
    await faz(() => st.mudanca.lancarEsta());
    expect(carrinho()).toEqual([[LINHA, 2, 189.9]]);
    await act(async () => { await new Promise((r) => setTimeout(r, 450)); });
    expect(guardada().cart).toEqual(GUARDADA.cart);
    await faz(() => st.cartProps.onFinalize());
    await faz(() => callbacks().onSuccess(venda({ historico_id: "8123", pecas: 2, resto: 0, estoque: 6 })));
    expect(guardada().cart).toEqual(GUARDADA.cart);
    await faz(() => st.newSale());
    expect(carrinho()).toEqual([[P2, 3, 59.9]]);
    await faz(() => st.setPayment("pix"));
    await faz(() => st.cartProps.onFinalize());
    expect("no_lugar_da_mudanca" in corpo()).toBe(false);
  });
  test("lançar esta e desistir: a outra volta", async () => {
    await montar();
    await faz(() => st.mudanca.lancarEsta());
    await faz(() => st.mudanca.desistir());
    expect(carrinho()).toEqual([[P2, 3, 59.9]]);
  });
  test("carrinho na tela (o Caixa já estava aberto): é guardado antes; sem poder guardar, não começa", async () => {
    window.localStorage.clear();
    poe("__params", {});
    await montar();
    await faz(() => st.handleAddProduct(CATALOGO[1] as any));
    poe("__params", { ...URL_MUDANCA });
    await montar();
    expect(st.mudanca.estado).toBe("perguntando");
    expect(carrinho()).toEqual([[P2, 1, 59.9]]);
    const trava = jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("cheio"); });
    await faz(() => st.mudanca.lancarEsta());
    expect(st.mudanca).toMatchObject({ estado: "perguntando", aviso: T.naoGuardou });
    expect(carrinho()).toEqual([[P2, 1, 59.9]]);
    trava.mockRestore();
    await faz(() => st.mudanca.lancarEsta());
    expect(carrinho()).toEqual([[LINHA, 2, 189.9]]);
    expect(guardada().cart[0]).toMatchObject({ productId: P2, qty: 1 });
  });
});
