// ============================================================
// Caixa novo no computador (31/12/2026): a tela do Caixa de verdade, com o
// usePdvState e o carrinho de verdade, no DOM. De mentira só a rede, a lista
// de produtos e o que não faz parte da venda (o mesmo molde de
// caixaReceberPeloTeclado).
//
// O que mais importa: só a loja de teste vê a tela nova, nenhuma tecla muda de
// efeito, nenhum bipe se perde e nenhum botão some. Nomes e valores inventados.
// ============================================================
import React from "react";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { createRoot } = require("react-dom/client");
const act = (React as any).act as (fn: () => void | Promise<void>) => Promise<void>;

jest.mock("@/components/Icon", () => { const R = jest.requireActual("react"); return { Icon: (p: any) => R.createElement("i", { "data-icone": p.name }) }; });
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/RequireCompanyScope", () => ({ RequireCompanyScope: ({ children }: any) => children }));
let mockLoja = "co-1"; let mockSandbox: any = true;
jest.mock("@/stores/auth", () => {
  const estado = () => ({ company: { id: mockLoja, plan: "negocio", segment: "varejo", name: "Loja Exemplo", is_sandbox: mockSandbox }, consolidatedView: false, availableCompanies: [], user: { id: "u-1" }, token: "t", isDemo: false, companyLogo: null, trialEndsAt: null });
  const useAuthStore = Object.assign((sel?: (s: any) => any) => (typeof sel === "function" ? sel(estado()) : estado()), { getState: estado, setState: () => {}, subscribe: () => () => {} });
  return { useAuthStore };
});
const mockToast = { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() };
jest.mock("@/components/Toast", () => ({ toast: { error: (...a: any[]) => mockToast.error(...a), success: (...a: any[]) => mockToast.success(...a), info: (...a: any[]) => mockToast.info(...a), warning: jest.fn() } }));
// O carrinho de verdade, com a porta aberta para o teste lancarNela desconto, frete, crédito e vale.
let mockCarrinho: any;
jest.mock("@/hooks/useCreditoDaCliente", () => ({ ...jest.requireActual("@/hooks/useCreditoDaCliente"), useCreditoDaCliente: () => ({ saldo: 0 }) }));
jest.mock("@/hooks/useCart", () => { const real = jest.requireActual("@/hooks/useCart"); return { ...real, useCart: (...a: any[]) => (mockCarrinho = real.useCart(...a)) }; });
let mockConfig: any; let mockValidades: any;
const mockVendas: { corpo: any; opcoes: any }[] = [];
let mockServidor: () => Promise<any>;
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => (o?.queryKey?.[0] === "pdv-settings" ? { data: { settings: mockConfig }, isLoading: false, error: null } : { data: o?.queryKey?.[0] === "validades-caixa" ? mockValidades : undefined, isLoading: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn(), setQueryData: jest.fn(), setQueriesData: jest.fn(), getQueryData: () => undefined, removeQueries: jest.fn() }),
  useMutation: (cfg: any) => ({
    mutate: (body: any, cbs: any) => { Promise.resolve().then(() => cfg.mutationFn(body)).then((r: any) => { cfg.onSuccess?.(r); cbs?.onSuccess?.(r); }, (e: any) => { cbs?.onError?.(e); }); },
    mutateAsync: jest.fn(),
  }),
}));
jest.mock("expo-router", () => ({ router: { setParams: jest.fn(), push: jest.fn() }, useLocalSearchParams: () => ({}), useRouter: () => ({ push: jest.fn(), replace: jest.fn(), setParams: jest.fn() }), usePathname: () => "/pdv" }));
let mockProdutos: any[];
jest.mock("@/hooks/useProducts", () => ({ useProducts: () => ({ products: mockProdutos, semNenhum: mockProdutos.length === 0 }) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: [{ id: "c-1", name: "Ana Exemplo", phone: "11900000000" }] }) }));
jest.mock("@/hooks/useCategories", () => ({ useCategories: () => ({ flattened: [] }) }));
let mockAberto = true;
jest.mock("@/hooks/useCaixa", () => ({ useCaixa: () => ({ sessaoAtiva: mockAberto ? { id: "s1" } : null, isAberto: mockAberto, isLoading: false, invalidate: jest.fn() }) }));
let mockLargo = true;
jest.mock("@/hooks/useViewport", () => ({ ...jest.requireActual("@/hooks/useViewport"), useViewport: () => ({ ...jest.requireActual("@/hooks/useViewport").computeViewport?.(mockLargo ? 1440 : 390), w: mockLargo ? 1440 : 390, width: mockLargo ? 1440 : 390, wide: mockLargo, compact: !mockLargo, sm: !mockLargo, xxl: false }) }));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => ({}) }));
jest.mock("@/hooks/useMatconQuote", () => ({ useMatconQuote: () => ({}) }));
jest.mock("@/hooks/useMatconReferral", () => ({ useMatconReferral: () => ({ clear: jest.fn(), active: false }) }));
jest.mock("@/hooks/useOrcamentoNoCaixa", () => ({ useOrcamentoNoCaixa: () => {}, chaveDoOrcamento: () => null }));
let mockComandas: any = {};
jest.mock("@/hooks/useComandaNoCaixa", () => ({ useComandaNoCaixa: () => mockComandas }));
jest.mock("@/components/screens/pdv/ComandasAbertasPanel", () => ({ useComandasAbertas: () => ({ comandas: mockComandas.abertas || [], data: { comandas: mockComandas.abertas || [] } }), ComandasAbertasPanel: () => null }));
jest.mock("@/components/screens/pdv/flyToCart", () => ({ flyToCart: jest.fn() }));
jest.mock("@/components/avisar-chegada/useFolhaAvisar", () => ({ useFolhaAvisar: () => ({ folha: null, abrir: null }) }));
jest.mock("@/components/QuickCustomerModal", () => ({ QuickCustomerModal: () => null }));
jest.mock("@/components/screens/pdv/TrocaModal", () => { const R = jest.requireActual("react"); return { TrocaModal: (p: any) => (p.visible ? R.createElement("button", { "data-testid": "janela-da-troca", onClick: p.onClose }) : null) }; });
jest.mock("@/components/screens/pdv/OpenCloseCashModal", () => { const R = jest.requireActual("react"); return { OpenCloseCashModal: (p: any) => (p.visible ? R.createElement("div", { "data-testid": "janela-do-caixa" }) : null) }; });
jest.mock("@/components/screens/pdv/CreditInstallmentModal", () => { const R = jest.requireActual("react"); return { CreditInstallmentModal: (p: any) => (p.visible ? R.createElement("div", { "data-testid": "janela-do-crediario" }) : null) }; });
jest.mock("@/components/screens/pdv/ComandaModals", () => ({ AdicionarAComandaModal: () => null, FecharComandaModal: () => null }));
jest.mock("@/components/screens/pdv/pedido/PedidoModal", () => ({ PedidoModal: () => null }));
jest.mock("@/components/screens/pdv/EntregaModal", () => { const R = jest.requireActual("react"); return { EntregaModal: (p: any) => (p.pedido ? R.createElement("div", { "data-testid": "janela-da-entrega" }) : null) }; });
jest.mock("@/components/screens/pdv/NovaVendedoraModal", () => ({ NovaVendedoraModal: () => null }));
jest.mock("@/components/volta/FaixaDaManha", () => ({ FaixaDaManha: () => jest.requireActual("react").createElement("div", { "data-testid": "faixa-da-manha" }) }));
jest.mock("@/components/reservas/CartaoDaReserva", () => { const R = jest.requireActual("react"); return { CartaoDaReserva: (p: any) => (p.emLinha ? p.emLinha({ texto: "Vestido M: uma peça está reservada até hoje, às 18:00.", mais: null, ver: mockVer }) : R.createElement("div", { "data-testid": "cartao-da-reserva" })) }; });
let mockConexao: any = null; const mockVer = jest.fn();
jest.mock("@/components/desktop/FaixaDeConexao", () => ({ FaixaDeConexao: () => jest.requireActual("react").createElement("div", { "data-testid": "faixa-de-conexao" }), FaixaDeConexaoVisual: (p: any) => jest.requireActual("react").createElement("div", { "data-testid": "detalhe-da-conexao" }, p.estado.tipo), useConexaoDoCaixa: () => mockConexao }));
jest.mock("@/components/desktop/OperadorDoCaixa", () => ({ OperadorDoCaixa: () => jest.requireActual("react").createElement("div", { "data-testid": "operador-do-caixa" }), useEscolhaComPin: () => ({ teclado: null, escolher: jest.fn() }) }));
jest.mock("@/components/screens/pdv/CaixaBackdrop", () => ({ CaixaBackdrop: () => null }));
jest.mock("@/components/painel-vidro/FundoDoPainel", () => ({ FundoDoPainel: () => null }));
jest.mock("@/components/screens/pdv/MerchantLogo", () => ({ MerchantLogo: () => null, useMerchantBrand: () => ({}) }));
jest.mock("@/components/screens/pdv/CaixaButton", () => ({ CaixaButton: () => null, fmtSince: () => "há 1h" }));
jest.mock("@/components/screens/pdv/SaleComplete", () => { const R = jest.requireActual("react"); return { SaleComplete: R.forwardRef((p: any, _r: any) => R.createElement("div", { "data-testid": "venda-concluida", "data-camera": String(!!p.pelaCamera), onClick: p.onNewSale }, "total " + p.sale.total)) }; });
jest.mock("@/hooks/useVisibleModules", () => ({ ...jest.requireActual("@/hooks/useVisibleModules"), useVisibleModules: () => new Set(["pdv", "estoque"]), useVisibleModulesProntos: () => true }));
jest.mock("@/components/manda-foto/useMandaFoto", () => ({ useMandaFoto: () => ({ data: null }) }));
jest.mock("@/services/nfceApi", () => ({ nfceApi: {} }));
jest.mock("@/services/creditApi", () => ({ creditApi: {} }));
jest.mock("@/services/warrantiesApi", () => ({ warrantiesApi: {} }));
const mockVariantes = jest.fn(); const mockScan = jest.fn();
jest.mock("@/services/api", () => ({
  request: jest.fn(async () => ({})),
  companiesApi: { variants: (...a: any[]) => mockVariantes(...a) },
  pdvApi: { scan: (...a: any[]) => mockScan(...a), createSale: (_c: string, corpo: any, opcoes: any) => { mockVendas.push({ corpo: JSON.parse(JSON.stringify(corpo)), opcoes }); return mockServidor(); } },
  pdvSettingsApi: { get: jest.fn(), save: jest.fn() }, couponsApi: {}, employeesApi: { list: jest.fn() },
}));
jest.mock("@/services/pdvApi", () => ({ pdvApi: { scan: jest.fn() } }));

let mockLigada = true;
jest.mock("@/utils/receberNoCaixa", () => { const real = jest.requireActual("@/utils/receberNoCaixa"); return Object.defineProperty({ ...real }, "PAGAMENTO_PELO_TECLADO", { enumerable: true, get: () => mockLigada }); });
jest.mock("@/hooks/useCondicionalLiberada", () => ({ useCondicionalLiberada: () => true }));

import CaixaScreen from "@/app/(tabs)/pdv";
import { __zerarParaTestes } from "@/utils/vendaGuardada";
import { esquecerVariacoes } from "@/utils/cacheDeVariacoes";

const prod = (id: string, name: string, price: number, extra: any = {}) => ({ id, name, price, stock: 500, unit: "un", barcode: "", category: "Elétrica", code: "", cost: 0, minStock: 0, ...extra });
const TOMADA = prod("p1", "Tomada dupla", 12, { barcode: "4680" });
const INTERRUPTOR = prod("p2", "Interruptor simples", 9.5, { barcode: "4681" });
const FITA = prod("p6", "Fita isolante", 7, { barcode: "7891234100258" });
const LUVA = prod("p3", "Luva de proteção", 15, { barcode: "4690", has_variants: true });
const CABO = prod("p4", "Cabo flexível", 4, { barcode: "4700", unit: "m" });
const TIJOLO = prod("p5", "Tijolo baiano", 900, { barcode: "4710", unit: "mlh" });
const V = (id: string, tam: string) => ({ id, attributes: [{ attribute: "Tamanho", value: tam }], stock_qty: 50, price_override: null, is_active: true, barcode: null });
const BASE = { caixa_enabled: false, require_customer: false, require_seller: false, cash_tender_modal_enabled: false };

let host: HTMLDivElement; let root: any;
const um = (id: string) => document.querySelector(`[data-testid="${id}"]`) as any;
const busca = () => um("pdv-busca") as HTMLInputElement;
const naBusca = () => !!busca() && document.activeElement === busca();
const espera = (ms = 200) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const texto = () => document.body.textContent || "";
const porTexto = (t: string) => Array.from(document.querySelectorAll("div")).filter((e) => e.textContent === t).pop() as any;
const clicar = async (el: any, ms?: number) => {
  if (!el) throw new Error("não está na tela");
  await act(async () => { el.dispatchEvent(new Event("pointerdown", { bubbles: true })); el.click(); }); await espera(ms);
};
const tocar = (id: string, ms?: number) => clicar(um(id), ms);
const naGrade = (nome: string) => clicar(Array.from(document.querySelectorAll('[aria-label],[role="button"],[tabindex="0"]')).filter((e) => (e.textContent || "").includes(nome) && !e.closest('[data-testid^="carrinho"]')).pop());
const carrinho = () => Object.fromEntries((mockCarrinho.cart as any[]).map((i) => [i.productId, i.qty]));

/** Uma tecla onde está o foco. O caractere entra no campo que tiver o foco DEPOIS dos ouvidos, como no navegador. */
function apertar(key: string, extra: KeyboardEventInit = {}, hora?: number): KeyboardEvent {
  const ev = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, code: /^\d$/.test(key) ? "Digit" + key : key === "*" ? "NumpadMultiply" : key, ...extra });
  if (hora !== undefined) Object.defineProperty(ev, "timeStamp", { value: hora });
  (document.activeElement || document.body).dispatchEvent(ev);
  const el: any = document.activeElement;
  if (!ev.defaultPrevented && key.length === 1 && el && el.tagName === "INPUT") {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, el.value + key);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  }
  return ev;
}
const tecla = async (key: string, extra?: KeyboardEventInit, ms = 200) => { let ev: any; await act(async () => { ev = apertar(key, extra); }); await espera(ms); return ev as KeyboardEvent; };
/** Gente: 55 ms entre as teclas. */
const digitar = async (t: string) => { for (const ch of t) await tecla(ch, {}, 55); };
const enter = () => tecla("Enter");
const lancar = async (t: string) => { await digitar(t); await enter(); };
/** Leitor: 5 ms entre as teclas (hora carimbada na tecla: não depende da velocidade da máquina), com Enter no fim ou sem. */
const bipar = async (code: string, comEnter = true, ms = 350) => { await act(async () => { let t = new Event("x").timeStamp; for (const ch of code) apertar(ch, {}, (t += 5)); if (comEnter) apertar("Enter", {}, (t += 5)); }); await espera(ms); };

const fecharTamanho = () => clicar(porTexto("x").parentElement, 600);
const montar = async (ms = 600) => { await act(async () => { root.render(<CaixaScreen />); }); await espera(ms); };
const desmontar = async () => { await act(async () => { root.unmount(); }); root = createRoot(host); };
const comMouse = (sim: boolean) => { (window as any).matchMedia = (q: string) => ({ matches: sim ? /hover: hover|pointer: fine/.test(q) : /hover: none|pointer: coarse/.test(q), media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }); };

jest.setTimeout(60000);
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  __zerarParaTestes(); esquecerVariacoes(); window.localStorage.clear(); window.sessionStorage.clear();
  jest.clearAllMocks(); mockVendas.length = 0; mockLigada = true;
  mockLoja = "co-1"; mockSandbox = true; mockValidades = undefined; mockConfig = { ...BASE }; mockAberto = true; mockLargo = true; mockComandas = {}; mockConexao = null;
  mockProdutos = [TOMADA, INTERRUPTOR, LUVA, CABO, TIJOLO, FITA];
  mockServidor = async () => ({ sale: { id: "venda-1", items: [] } });
  mockVariantes.mockImplementation(async () => ({ variants: [V("v1", "P"), V("v2", "M")] }));
  mockScan.mockResolvedValue({ match: "none" });
  comMouse(true);
  jest.spyOn(console, "warn").mockImplementation(() => {});
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); delete (window as any).matchMedia; jest.restoreAllMocks(); });


const mexer = async (fn: () => void, ms = 100) => { await act(async () => { fn(); }); await espera(ms); };
const selo = () => um("pdv-selo-quantidade")?.textContent ?? null;
const rotulo = () => um("pdv-rotulo-da-busca")?.textContent ?? null;
const total = () => um("caixa-novo-total")?.textContent ?? null;
const marcada = () => (document.querySelector('[data-testid^="pagamento-"][aria-pressed="true"]') as any)?.getAttribute("data-testid").replace("pagamento-", "") ?? null;
const f = (n: number) => tecla("F" + n, { code: "F" + n });
const comItem = async (code = "4680") => { await montar(); await lancar(code); await espera(400); };
const nova = () => !!um("caixa-novo");
const DE_ANTES = "aura:caixa-tela-de-antes";

describe("a chave", () => {
  test("loja comum: a tela de hoje, sem nada da nova", async () => {
    mockSandbox = false; await montar();
    expect(nova()).toBe(false); expect(um("caixa-usar-tela-nova")).toBeNull(); expect(rotulo()).toBe("Próximo produto");
    expect(texto()).not.toContain("Usar a tela"); expect(texto()).not.toContain("Venda vazia");
  });
  test("loja comum com a preferência guardada: continua igual", async () => {
    mockSandbox = false; window.localStorage.setItem(DE_ANTES, "1"); await montar();
    expect(nova()).toBe(false); expect(um("caixa-usar-tela-nova")).toBeNull();
  });
  test("loja de teste: a tela nova, também no celular (etapa 4)", async () => {
    await montar(); expect(nova()).toBe(true); expect(rotulo()).toBeNull(); await desmontar();
    mockLargo = false; await montar(); expect(nova()).toBe(true); expect(um("caixa-novo-folha")).toBeTruthy(); expect(um("caixa-usar-tela-nova")).toBeNull();
  });
  test("volta à tela de antes e à nova sem perder a venda, e a escolha fica neste computador", async () => {
    await comItem(); await tocar("caixa-novo-mais"); await tocar("mais-tela-de-antes");
    expect(nova()).toBe(false); expect(carrinho()).toEqual({ p1: 1 }); expect(window.localStorage.getItem(DE_ANTES)).toBe("1");
    await desmontar(); await montar(); expect(nova()).toBe(false);
    await tocar("caixa-usar-tela-nova"); expect(nova()).toBe(true); expect(carrinho()).toEqual({ p1: 1 }); expect(window.localStorage.getItem(DE_ANTES)).toBeNull();
  });
});

describe("a venda e as teclas", () => {
  test("cursor na busca ao abrir, depois do código, do clique e do F9; a venda registra com a forma escolhida", async () => {
    await montar(); expect(naBusca()).toBe(true); expect(texto()).toContain("Venda vazia");
    await lancar("4680"); expect(naBusca()).toBe(true); await naGrade("Interruptor"); expect(naBusca()).toBe(true);
    expect(carrinho()).toEqual({ p1: 1, p2: 1 }); expect(total()).toContain("R$ 21,50"); expect(marcada()).toBeNull();
    await espera(400); await f(9); expect(um("pdv-receber")).toBeTruthy(); expect(um("caixa-novo-venda")).toBeTruthy();
    // Etapa 3: a lista fica, apagada, e ninguém chega à busca por ela.
    expect(busca().closest("[inert]")).toBeTruthy(); expect(naBusca()).toBe(false); expect(um("pdv-receber").closest("[inert]")).toBeNull();
    await espera(350); await tecla("2"); await enter(); expect(mockVendas.map((v) => v.corpo.payment_method)).toEqual(["pix"]); expect(um("venda-concluida")).toBeTruthy();
  });
  test("3* vira o selo dentro da busca e o próximo código leva as três; Esc limpa", async () => {
    await montar(); await digitar("3*"); await espera(); expect(selo()).toContain("3"); expect(busca().placeholder).toBe("Agora o código ou o nome");
    await lancar("4681"); expect(carrinho()).toEqual({ p2: 3 }); expect(selo()).toBeNull();
    await digitar("2*"); await espera(); await tecla("Escape"); expect(selo()).toBeNull(); expect(naBusca()).toBe(true);
  });
  test("↑ muda o item dentro da busca; + e − mexem; Del duas vezes tira", async () => {
    await montar(); await lancar("4680"); await lancar("4681"); await tecla("ArrowUp");
    expect(um("pdv-selo-item").textContent).toContain("Interruptor simples"); expect(busca().placeholder).toBe("Agora 1. Digite a nova quantidade");
    await lancar("4"); expect(carrinho()).toEqual({ p1: 1, p2: 4 });
    await tecla("+", { code: "NumpadAdd" }); expect(carrinho().p2).toBe(5); await tecla("-", { code: "NumpadSubtract" }); expect(carrinho().p2).toBe(4);
    await tecla("ArrowUp"); await tecla("Delete"); expect(carrinho().p2).toBe(4); await tecla("Delete"); expect(carrinho()).toEqual({ p1: 1 });
  });
  test("F1, F2, F3, F5 e Alt+A abrem o mesmo de hoje; Esc fecha", async () => {
    await montar();
    await f(1); expect(texto()).toContain("Use este campo só pra digitar um código à mão"); await tecla("Escape"); expect(texto()).not.toContain("Use este campo só");
    await f(2); expect(texto()).toContain("Selecionar vendedora"); await tecla("Escape"); expect(texto()).not.toContain("Selecionar vendedora");
    await f(3); expect(texto()).toContain("Buscar cliente"); await tecla("Escape"); expect(texto()).not.toContain("Buscar cliente");
    await tecla("a", { altKey: true, code: "KeyA" }); expect(um("pdv-botao-atalhos").getAttribute("aria-expanded")).toBe("true"); await tecla("Escape");
    await f(5); expect(um("janela-da-troca")).toBeTruthy();
  });
  test("Alt+1 a 4 marcam a forma; F7 e F4 abrem o campo já com o cursor", async () => {
    await comItem();
    for (const [n, k] of [[1, "dinheiro"], [2, "pix"], [3, "debito"], [4, "cartao"]] as const) { await tecla(String(n), { altKey: true }); expect(marcada()).toBe(k); }
    await f(7); expect((document.activeElement as any).dataset.testid).toBe("desconto-campo");
    await digitar("10"); await enter(); await espera(500); expect(total()).toContain("R$ 10,80"); expect(naBusca()).toBe(true); expect(um("desconto-campo")).toBeNull();
    await f(4); expect((document.activeElement as any).dataset.testid).toBe("cupom-campo"); await tecla("Escape"); expect(um("cupom-campo")).toBeNull();
  });
  test("Enter e Finalizar sem item não fazem nada", async () => {
    await montar(); await enter(); await f(9); expect(um("pdv-receber")).toBeNull(); expect(mockVendas).toHaveLength(0);
  });
});

describe("o leitor", () => {
  test("quatro bipes com 40 ms entre eles: todos entram, a soma é certa, a busca fica limpa", async () => {
    await montar();
    for (const c of ["4680", "4681", "4680", "4681"]) await bipar(c, true, 40);
    await espera(500); expect(carrinho()).toEqual({ p1: 2, p2: 2 }); expect(busca().value).toBe(""); expect(naBusca()).toBe(true); expect(total()).toContain("R$ 43,00");
  });
  test("com o cursor no desconto ou no frete, o bipe vai para a venda e o campo fica como estava", async () => {
    mockConfig = { ...BASE, frete_enabled: true }; await comItem();
    await tocar("ajuste-desconto"); await digitar("10"); await bipar(FITA.barcode); expect(carrinho()).toEqual({ p1: 1, p6: 1 }); expect(mockCarrinho.discountValue).toBe("10");
    await tocar("cta-frete"); await bipar(FITA.barcode); expect(carrinho()).toEqual({ p1: 1, p6: 2 }); expect(um("frete-valor").value).toBe("");
  });
  test("com um menu aberto, o bipe entra na venda ou espera, mas nunca vira texto na busca", async () => {
    await montar(); await tocar("caixa-novo-mais"); await bipar("4680"); await espera(300); expect(busca().value).toBe("");
  });
});

describe("cada botão tem lugar", () => {
  test("Mais: Vale-presente, Digitar código, Fechar caixa e a tela de antes; o clique fora fecha", async () => {
    mockConfig = { ...BASE, caixa_enabled: true }; await montar(); await tocar("caixa-novo-mais");
    expect(um("caixa-novo-menu").textContent).toContain("Vale-presente");
    for (const id of ["mais-digitar-codigo", "mais-caixa", "mais-tela-de-antes"]) expect(um(id)).toBeTruthy();
    await mexer(() => document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }))); expect(um("caixa-novo-menu")).toBeNull();
    await tocar("caixa-novo-mais"); await tocar("mais-caixa"); expect(um("janela-do-caixa")).toBeTruthy();
  });
  test("Venda sem cadastro só com a opção ligada; abre a linha embaixo da busca", async () => {
    await montar(); await tocar("caixa-novo-mais"); expect(um("pdv-vender-sem-cadastro")).toBeNull(); await desmontar();
    mockConfig = { ...BASE, venda_sem_cadastro: true }; await montar(); await tocar("caixa-novo-mais"); await tocar("pdv-vender-sem-cadastro");
    expect(um("linha-sem-cadastro")).toBeTruthy(); expect(um("caixa-novo-menu")).toBeNull();
  });
  test("Limpar pede o segundo clique e desarma sozinho", async () => {
    await comItem(); await tocar("caixa-novo-limpar"); expect(um("caixa-novo-limpar").textContent).toBe("Limpar mesmo?"); expect(carrinho()).toEqual({ p1: 1 });
    await espera(3100); expect(um("caixa-novo-limpar").textContent).toBe("Limpar"); expect(carrinho()).toEqual({ p1: 1 });
    await tocar("caixa-novo-limpar"); await tocar("caixa-novo-limpar", 500); expect(carrinho()).toEqual({}); expect(naBusca()).toBe(true);
  });
  test("CPF na nota: abre com o cursor, confere os números e fica na venda", async () => {
    await comItem(); await tocar("ajuste-cpf"); expect((document.activeElement as any).dataset.testid).toBe("cpf-campo");
    await digitar("11111111111"); expect(texto()).toContain("CPF inválido"); await mexer(() => mockCarrinho.setCpfNaNota("")); await digitar("52998224725"); expect(um("cpf-campo").value).toBe("529.982.247-25"); expect(texto()).not.toContain("CPF inválido");
    await enter(); await espera(500); expect(naBusca()).toBe(true); expect(mockCarrinho.cpfNaNota).toBe("529.982.247-25"); expect(um("cpf-campo")).toBeNull();
  });
  test("Subtotal e desconto só quando existe desconto; o X tira", async () => {
    await comItem(); expect(um("resumo-subtotal")).toBeNull(); await mexer(() => { mockCarrinho.setDiscountType("R$"); mockCarrinho.setDiscountValue("2"); });
    expect(um("resumo-subtotal").textContent).toContain("12,00"); expect(um("resumo-desconto").textContent).toContain("2,00"); expect(total()).toContain("R$ 10,00");
    await tocar("desconto-tirar"); expect(um("resumo-subtotal")).toBeNull(); expect(total()).toContain("R$ 12,00");
  });
  test("Dividir troca as formas e Cancelar divisão volta", async () => {
    await comItem(); await tocar("pagamento-dividir"); expect(um("caixa-novo-dividido")).toBeTruthy(); expect(um("caixa-novo-formas")).toBeNull();
    await tocar("dividido-adicionar"); expect(mockCarrinho.splitPayments).toHaveLength(2); await tocar("dividido-cancelar"); expect(um("caixa-novo-formas")).toBeTruthy();
  });
  test("vendedora obrigatória: o botão pergunta; cliente escolhida aparece no botão", async () => {
    mockConfig = { ...BASE, require_seller: true }; await comItem(); expect(um("caixa-novo-vendedora").textContent).toContain("Quem vendeu?");
    await tocar("caixa-novo-cliente"); await clicar(porTexto("Ana Exemplo")); expect(um("caixa-novo-cliente").textContent).toContain("Ana Exemplo"); expect(naBusca()).toBe(true);
  });
  test("caixa fechado: o botão cheio abre o caixa e nada registra", async () => {
    mockConfig = { ...BASE, caixa_enabled: true }; mockAberto = false; await comItem();
    expect(um("caixa-novo-finalizar")).toBeNull(); expect(um("caixa-novo-estado").textContent).toBe("Caixa fechado"); await tocar("caixa-novo-abrir"); expect(um("janela-do-caixa")).toBeTruthy(); expect(mockVendas).toHaveLength(0);
  });
  test("sem internet: Troca, Vale e Cupom desligados, e a barra diz", async () => {
    mockConexao = { tipo: "offline", vendasGuardadas: 0, operacoesGuardadas: 0, desde: null, enviadas: 0, total: 0, voltou: false }; await comItem();
    expect(um("caixa-novo-estado").textContent).toBe("Sem internet, pode vender");
    for (const id of ["caixa-acao-troca", "caixa-acao-cupom"]) expect(um(id).getAttribute("aria-disabled")).toBe("true");
    await tocar("caixa-novo-mais"); expect(um("mais-vale-presente").getAttribute("aria-disabled")).toBe("true");
  });
  test("comandas: o botão ao lado da busca com a contagem, e Adicionar à comanda na venda", async () => {
    const abrir = jest.fn(), lancarNela = jest.fn(); mockComandas = { abrirPainel: abrir, abrirAdicionar: lancarNela, abertas: [{ id: "k1" }, { id: "k2" }, { id: "k3" }] }; mockConfig = { ...BASE, comanda_enabled: true }; await comItem();
    expect(um("cta-comandas").textContent).toBe("Comandas3"); await tocar("cta-comandas"); expect(abrir).toHaveBeenCalled(); await tocar("cta-adicionar-comanda"); expect(lancarNela).toHaveBeenCalled();
  });
  test("venda recuperada: o aviso entre o cliente e os itens; dispensar mantém a venda", async () => {
    await comItem(); await espera(600); await desmontar(); await montar(); expect(carrinho()).toEqual({ p1: 1 });
    expect(um("caixa-novo-avisos").contains(um("caixa-venda-recuperada"))).toBe(true); await tocar("caixa-venda-recuperada-dispensar"); expect(um("caixa-venda-recuperada")).toBeNull(); expect(carrinho()).toEqual({ p1: 1 });
  });
  test("reserva na venda; faixa da manhã e operador na lista", async () => {
    await montar(); expect(um("caixa-novo-avisos").contains(um("cartao-da-reserva"))).toBe(true);
    for (const id of ["faixa-da-manha", "operador-do-caixa"]) expect(um("caixa-novo-lista").contains(um(id))).toBe(true);
  });
  test("tela larga de toque: PIX marcado, nada recebe o cursor e só o estado na barra", async () => {
    comMouse(false); await montar(); expect(nova()).toBe(true); expect(naBusca()).toBe(false);
    await mexer(() => mockCarrinho.addToCart(TOMADA), 500); expect(marcada()).toBe("pix"); expect(naBusca()).toBe(false); expect(um("pdv-botao-atalhos")).toBeNull(); expect(um("caixa-novo-estado")).toBeTruthy();
  });
});

describe("etapa 2: fotos e cartões", () => {
  const foto = (n: number) => `https://exemplo.invalid/${n}.jpg`;
  const carregar = (id: string, w: number, h: number) => mexer(() => { const i = um("produto-foto-" + id).querySelector("img"); Object.defineProperties(i, { naturalWidth: { value: w }, naturalHeight: { value: h } }); i.dispatchEvent(new Event("load")); });
  const img = (id: string) => um("produto-foto-" + id).querySelector("img") as HTMLImageElement;

  test("o cartão inteiro coloca na venda; a quantidade aparece só com o número, e a linha ganha a miniatura", async () => {
    mockProdutos = [{ ...TOMADA, image_url: foto(1) }, INTERRUPTOR]; await montar();
    await tocar("produto-foto-p1"); await tocar("produto-foto-p1"); expect(carrinho()).toEqual({ p1: 2 }); expect(um("produto-na-venda-p1").textContent).toBe("2"); expect(um("produto-na-venda-p2")).toBeNull();
    expect(um("carrinho-miniatura").querySelector("img").getAttribute("src")).toBe(foto(1)); expect(naBusca()).toBe(true);
    await tocar("produto-p2"); expect(document.querySelectorAll('[data-testid="carrinho-miniatura"]')).toHaveLength(2);
  });
  test("vertical preenche com 14% em cima; deitada fica inteira; quadrada também; quebrada vira a inicial", async () => {
    mockProdutos = [1, 2, 3, 4].map((n) => prod("f" + n, "Peça " + n, 10, { image_url: foto(n + 10) })); await montar();
    expect(img("f1").getAttribute("loading")).toBe("lazy"); expect(img("f1").style.opacity).toBe("0");
    await carregar("f1", 1080, 1440); await carregar("f2", 1600, 1000); await carregar("f3", 1000, 1000);
    expect([img("f1").style.objectFit, img("f1").style.objectPosition, img("f1").style.opacity]).toEqual(["cover", "50% 14%", "1"]);
    expect([img("f2").style.objectFit, img("f2").style.objectPosition, img("f2").style.backgroundColor]).toEqual(["contain", "50% 50%", "rgb(255, 255, 255)"]); expect(img("f3").style.objectFit).toBe("cover");
    await mexer(() => { img("f4").dispatchEvent(new Event("error")); }); expect(img("f4")).toBeNull(); expect(um("produto-foto-f4").textContent).toBe("P");
    // A venda muda e a foto continua no lugar certo.
    await tocar("produto-f2"); expect(img("f2").style.objectFit).toBe("contain"); expect(img("f2").style.opacity).toBe("1");
  });
  test("loja sem foto nenhuma: cartão sem quadro e linha sem miniatura", async () => {
    await montar(); await tocar("produto-p1"); expect(carrinho()).toEqual({ p1: 1 });
    expect(document.querySelector('[data-testid^="produto-foto-"]')).toBeNull(); expect(um("carrinho-miniatura")).toBeNull();
  });
  test("Restam N, Sem estoque, preço riscado, no cartão, reservado e tamanhos continuam", async () => {
    mockConfig = { ...BASE, matcon_enabled: true, card_price_enabled: true, card_price_pct: 10 };
    mockProdutos = [prod("a", "Pouca", 20, { stock: 3 }), prod("b", "Uma", 20, { stock: 1 }), prod("c", "Muita", 20, { stock: 40, linkReservedQty: 2 }), prod("d", "Promoção", 20, { emPromocao: true, precoEfetivo: 15 }), prod("e", "Zerada", 20, { stock: 0 }), LUVA]; await montar();
    expect(um("produto-estoque-a").textContent).toBe("Restam 3"); expect(um("produto-estoque-b").textContent).toBe("Resta 1"); expect(um("produto-estoque-c").textContent).toBe("40 un");
    expect(um("grid-reservado-c").textContent).toBe("2 reservados"); expect(um("grid-de-d").textContent).toContain("20,00"); expect(um("grid-por-d").textContent).toContain("15,00"); expect(um("grid-cartao-c").textContent).toMatch(/^cartão R\$/);
    expect(um("produto-e")).toBeNull(); await tocar("caixa-novo-zerados"); expect(um("produto-estoque-e").textContent).toBe("Sem estoque");
    await tocar("produto-p3", 600); expect(texto()).toContain("Luva de proteção"); expect(carrinho()).toEqual({}); await fecharTamanho();
  });
  test("Anterior e Próxima, com acento; a busca destaca o que o Enter coloca", async () => {
    mockProdutos = Array.from({ length: 30 }, (_, i) => prod("x" + i, "Item " + String(i).padStart(2, "0"), 5)); await montar();
    expect(um("caixa-novo-paginas").textContent).toBe("Anterior1-12 de 30Próxima"); expect(texto()).not.toContain("Proxima"); await tocar("pagina-proxima"); expect(um("caixa-novo-paginas").textContent).toContain("13-24 de 30"); await tocar("pagina-anterior");
    await digitar("item 05"); await espera(400); expect(um("produto-x5").style.outlineWidth).toBe("2px"); expect(um("grade-enter-adiciona")).toBeNull(); await enter(); expect(carrinho()).toEqual({ x5: 1 });
  });
});

describe("etapa 2: a venda", () => {
  const comDesconto = async () => { await comItem(); await tocar("ajuste-desconto"); await digitar("10"); await espera(); };
  test("desconto: vale enquanto se digita, sem aparecer duas vezes; Aplicar fecha, devolve o cursor e mostra a linha", async () => {
    await comDesconto(); expect(total()).toContain("R$ 10,80"); expect(um("desconto-valor")).toBeTruthy(); expect(um("resumo-desconto")).toBeNull(); expect(um("resumo-subtotal")).toBeNull();
    await tocar("ajuste-aplicar"); expect(um("desconto-campo")).toBeNull(); expect(naBusca()).toBe(true); expect(um("resumo-desconto").textContent).toContain("1,20"); expect(um("resumo-subtotal").textContent).toContain("12,00"); expect(total()).toContain("R$ 10,80");
  });
  test("Aplicar também fecha CPF, frete e cupom", async () => {
    mockConfig = { ...BASE, frete_enabled: true }; await comItem();
    for (const [abre, campo, t] of [["ajuste-cpf", "cpf-campo", "52998224725"], ["cta-frete", "frete-valor", "15"]]) { await tocar(abre); await digitar(t); await tocar("ajuste-aplicar"); expect(um(campo)).toBeNull(); expect(naBusca()).toBe(true); }
    expect(total()).toContain("R$ 27,00");
  });
  test("tela baixa: itens, ajustes, conta e partes do pagamento na mesma área; total, aviso da soma e botões fora dela", async () => {
    const antes = window.innerHeight; Object.defineProperty(window, "innerHeight", { value: 650, configurable: true });
    try {
      await montar(); await mexer(() => { window.dispatchEvent(new Event("resize")); }); await lancar("4680"); await espera(400); await tocar("ajuste-desconto"); await digitar("10"); await espera();
      const corpo = () => um("caixa-novo-corpo"); expect(corpo().contains(um("desconto-campo"))).toBe(true); expect(corpo().contains(um("carrinho-item-escolhido"))).toBe(true);
      await tocar("ajuste-aplicar"); await tocar("pagamento-dividir"); await tocar("dividido-adicionar");
      for (const id of ["resumo-desconto", "dividido-partes", "ajuste-desconto"]) expect(corpo().contains(um(id))).toBe(true);
      for (const id of ["caixa-novo-total", "carrinho-dividido-estado", "dividido-adicionar", "dividido-cancelar", "caixa-novo-finalizar", "caixa-novo-cliente"]) { expect(um(id)).toBeTruthy(); expect(corpo().contains(um(id))).toBe(false); }
      await tocar("dividido-cancelar"); expect(um("caixa-novo-formas")).toBeTruthy();
    } finally { Object.defineProperty(window, "innerHeight", { value: antes, configurable: true }); window.dispatchEvent(new Event("resize")); }
  });
  test("Dividir ocupa o resto da linha dele", async () => {
    await comItem(); const n = document.querySelectorAll('[data-testid^="pagamento-"]').length - 1; expect(um("pagamento-dividir").style.gridColumn || um("pagamento-dividir").getAttribute("style") || "").toContain("span " + (3 - (n % 3)));
  });
  test("seletor aberto: o destaque do item some e volta; o campo do cliente não grita", async () => {
    await comItem(); expect(um("carrinho-item-escolhido")).toBeTruthy(); await f(3); expect(um("carrinho-item-escolhido")).toBeNull();
    const campo = document.querySelector('input[placeholder="Nome ou telefone…"]') as HTMLElement; expect(getComputedStyle(campo).textTransform).toBe("none");
    await tecla("Escape"); expect(um("carrinho-item-escolhido")).toBeTruthy(); await tecla("+", { code: "NumpadAdd" }); expect(carrinho()).toEqual({ p1: 2 });
  });
  test("reserva: o cartão cheio só com a venda vazia e o caixa aberto; com itens, uma linha com Ver", async () => {
    await montar(); expect(um("cartao-da-reserva")).toBeTruthy(); await lancar("4680"); await espera(400);
    expect(um("cartao-da-reserva")).toBeNull(); expect(um("reserva-em-linha").textContent).toContain("uma peça está reservada até"); await tocar("reserva-ver"); expect(mockVer).toHaveBeenCalled(); await desmontar(); window.localStorage.clear(); __zerarParaTestes();
    mockConfig = { ...BASE, caixa_enabled: true }; mockAberto = false; await montar(); expect(um("caixa-novo-abrir")).toBeTruthy(); expect(um("cartao-da-reserva")).toBeNull(); expect(um("reserva-em-linha")).toBeTruthy();
  });
});

describe("etapa 2: a barra e as categorias", () => {
  const barra = () => um("pdv-barra-de-teclas").textContent as string;
  test("vazia: quantidade do próximo; com itens: quantidade, receber, mexer num item, e a tecla + continua", async () => {
    await montar(); expect(barra()).toContain("quantidade do próximo"); await lancar("4680"); await espera(400);
    expect(barra()).toContain("quantidade"); expect(barra()).not.toContain("do próximo"); expect(barra()).toContain("mexer num item"); expect(barra()).not.toContain("um a mais"); await tecla("+", { code: "NumpadAdd" }); expect(carrinho()).toEqual({ p1: 2 });
    await tecla("a", { altKey: true, code: "KeyA" }); expect(texto()).toContain("Mais um do item escolhido");
  });
  test.each([[0, "Sem internet, pode vender"], [1, "Sem internet, 1 venda guardada"], [3, "Sem internet, 3 vendas guardadas"]])("sem internet com %s: o selo diz a verdade, sem faixa, e o toque abre o detalhe", async (n, t) => {
    mockConfig = { ...BASE, caixa_enabled: true }; mockConexao = { tipo: "offline", vendasGuardadas: n, operacoesGuardadas: n, desde: null, enviadas: 0, total: 0, voltou: false }; await montar();
    expect(um("caixa-novo-estado").textContent).toBe(t); expect(um("faixa-de-conexao")).toBeNull(); expect(um("detalhe-da-conexao")).toBeNull();
    await tocar("caixa-novo-estado"); expect(um("detalhe-da-conexao").textContent).toBe("offline"); expect(um("janela-do-caixa")).toBeNull(); await tecla("Escape"); expect(um("detalhe-da-conexao")).toBeNull();
  });
  test("categorias: sem contagem, só a escolhida marcada", async () => {
    mockProdutos = [TOMADA, prod("z", "Vaso", 9, { category: "Casa" })]; await montar(); const cats = Array.from(um("caixa-novo-categorias").querySelectorAll('[role="button"]')) as HTMLElement[];
    expect(cats.map((c) => c.textContent)).toEqual(["Todos", "Casa", "Elétrica"]); expect(cats.map((c) => c.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
    await clicar(cats[1]); expect(um("produto-z")).toBeTruthy(); expect(um("produto-p1")).toBeNull();
  });
});
