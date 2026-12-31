// ============================================================
// Quantidade antes do produto e cursor na busca (31/12/2026): a tela do Caixa
// de verdade, com o usePdvState, o carrinho e a busca de verdade, no DOM. De
// mentira só a rede, a lista de produtos e o que não faz parte da venda.
//
// O caso: uma loja lançou o 4680, quis três do 4681, apertou * e 3, e as três
// foram para o 4680. Nomes e valores inventados.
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
let mockLoja = "co-1"; let mockSandbox: any = false;
jest.mock("@/stores/auth", () => {
  const estado = () => ({ company: { id: mockLoja, plan: "negocio", segment: "varejo", name: "Loja Exemplo", is_sandbox: mockSandbox }, consolidatedView: false, availableCompanies: [], user: { id: "u-1" }, token: "t", isDemo: false, companyLogo: null, trialEndsAt: null });
  const useAuthStore = Object.assign((sel?: (s: any) => any) => (typeof sel === "function" ? sel(estado()) : estado()), { getState: estado, setState: () => {}, subscribe: () => () => {} });
  return { useAuthStore };
});
const mockToast = { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() };
jest.mock("@/components/Toast", () => ({ toast: { error: (...a: any[]) => mockToast.error(...a), success: (...a: any[]) => mockToast.success(...a), info: (...a: any[]) => mockToast.info(...a), warning: jest.fn() } }));
// O carrinho de verdade, com a porta aberta para o teste pôr desconto, frete, crédito e vale.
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
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: [] }) }));
jest.mock("@/hooks/useCategories", () => ({ useCategories: () => ({ flattened: [] }) }));
let mockAberto = true;
jest.mock("@/hooks/useCaixa", () => ({ useCaixa: () => ({ sessaoAtiva: mockAberto ? { id: "s1" } : null, isAberto: mockAberto, isLoading: false, invalidate: jest.fn() }) }));
let mockLargo = true;
jest.mock("@/hooks/useViewport", () => ({ ...jest.requireActual("@/hooks/useViewport"), useViewport: () => ({ ...jest.requireActual("@/hooks/useViewport").computeViewport?.(mockLargo ? 1440 : 390), w: mockLargo ? 1440 : 390, width: mockLargo ? 1440 : 390, wide: mockLargo, compact: !mockLargo, sm: !mockLargo, xxl: false }) }));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => ({}) }));
jest.mock("@/hooks/useMatconQuote", () => ({ useMatconQuote: () => ({}) }));
jest.mock("@/hooks/useMatconReferral", () => ({ useMatconReferral: () => ({ clear: jest.fn(), active: false }) }));
jest.mock("@/hooks/useOrcamentoNoCaixa", () => ({ useOrcamentoNoCaixa: () => {}, chaveDoOrcamento: () => null }));
jest.mock("@/hooks/useComandaNoCaixa", () => ({ useComandaNoCaixa: () => ({}) }));
jest.mock("@/components/screens/pdv/ComandasAbertasPanel", () => ({ useComandasAbertas: () => ({ comandas: [] }), ComandasAbertasPanel: () => null }));
jest.mock("@/components/screens/pdv/flyToCart", () => ({ flyToCart: jest.fn() }));
jest.mock("@/components/avisar-chegada/useFolhaAvisar", () => ({ useFolhaAvisar: () => ({ folha: null, abrir: null }) }));
jest.mock("@/components/QuickCustomerModal", () => ({ QuickCustomerModal: () => null }));
jest.mock("@/components/screens/pdv/TrocaModal", () => { const R = jest.requireActual("react"); return { TrocaModal: (p: any) => (p.visible ? R.createElement("button", { "data-testid": "janela-da-troca", onClick: p.onClose }) : null) }; });
jest.mock("@/components/screens/pdv/OpenCloseCashModal", () => { const R = jest.requireActual("react"); return { OpenCloseCashModal: (p: any) => (p.visible ? R.createElement("div", { "data-testid": "janela-do-caixa" }) : null) }; });
jest.mock("@/components/screens/pdv/CreditInstallmentModal", () => ({ CreditInstallmentModal: () => null }));
jest.mock("@/components/screens/pdv/ComandaModals", () => ({ AdicionarAComandaModal: () => null, FecharComandaModal: () => null }));
jest.mock("@/components/screens/pdv/pedido/PedidoModal", () => ({ PedidoModal: () => null }));
jest.mock("@/components/screens/pdv/EntregaModal", () => ({ EntregaModal: () => null }));
jest.mock("@/components/screens/pdv/NovaVendedoraModal", () => ({ NovaVendedoraModal: () => null }));
jest.mock("@/components/volta/FaixaDaManha", () => ({ FaixaDaManha: () => null }));
jest.mock("@/components/reservas/CartaoDaReserva", () => ({ CartaoDaReserva: () => null }));
jest.mock("@/components/desktop/FaixaDeConexao", () => ({ FaixaDeConexao: () => null, useConexaoDoCaixa: () => null }));
jest.mock("@/components/desktop/OperadorDoCaixa", () => ({ OperadorDoCaixa: () => null, useEscolhaComPin: () => ({ teclado: null, escolher: jest.fn() }) }));
jest.mock("@/components/screens/pdv/CaixaBackdrop", () => ({ CaixaBackdrop: () => null }));
jest.mock("@/components/painel-vidro/FundoDoPainel", () => ({ FundoDoPainel: () => null }));
jest.mock("@/components/screens/pdv/MerchantLogo", () => ({ MerchantLogo: () => null, useMerchantBrand: () => ({}) }));
jest.mock("@/components/screens/pdv/CaixaButton", () => ({ CaixaButton: () => null }));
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

jest.mock("@/hooks/useCondicionalLiberada", () => ({ useCondicionalLiberada: () => true }));

import CaixaScreen from "@/app/(tabs)/pdv";
import { __zerarParaTestes } from "@/utils/vendaGuardada";
import { esquecerVariacoes } from "@/utils/cacheDeVariacoes";

const prod = (id: string, name: string, price: number, extra: any = {}) => ({ id, name, price, stock: 500, unit: "un", barcode: "", category: "Elétrica", code: "", cost: 0, minStock: 0, ...extra });
const TOMADA = prod("p1", "Tomada dupla", 12, { barcode: "4680" });
const INTERRUPTOR = prod("p2", "Interruptor simples", 9.5, { barcode: "4681" });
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
const mensagem = () => (um("pdv-previa-regiao")?.textContent || "");
const selo = () => um("pdv-selo-quantidade")?.textContent ?? null;
const rotulo = () => um("pdv-rotulo-da-busca")?.textContent ?? null;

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
const bipar = async (code: string, comEnter = true) => { await act(async () => { let t = new Event("x").timeStamp; for (const ch of code) apertar(ch, {}, (t += 5)); if (comEnter) apertar("Enter", {}, (t += 5)); }); await espera(350); };

const fecharTamanho = () => clicar(porTexto("x").parentElement, 600);
const montar = async (ms = 600) => { await act(async () => { root.render(<CaixaScreen />); }); await espera(ms); };
const desmontar = async () => { await act(async () => { root.unmount(); }); root = createRoot(host); };
const comMouse = (sim: boolean) => { (window as any).matchMedia = (q: string) => ({ matches: sim ? /hover: hover|pointer: fine/.test(q) : /hover: none|pointer: coarse/.test(q), media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} }); };

jest.setTimeout(30000);
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  __zerarParaTestes(); esquecerVariacoes(); window.localStorage.clear(); window.sessionStorage.clear();
  jest.clearAllMocks(); mockVendas.length = 0;
  mockLoja = "co-1"; mockSandbox = false; mockValidades = undefined; mockConfig = { ...BASE }; mockAberto = true; mockLargo = true;
  mockProdutos = [TOMADA, INTERRUPTOR, LUVA, CABO, TIJOLO];
  mockServidor = async () => ({ sale: { id: "venda-1", items: [] } });
  mockVariantes.mockImplementation(async () => ({ variants: [V("v1", "P"), V("v2", "M")] }));
  mockScan.mockResolvedValue({ match: "none" });
  comMouse(true);
  jest.spyOn(console, "warn").mockImplementation(() => {});
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); delete (window as any).matchMedia; jest.restoreAllMocks(); });

describe("1. o caso da loja: 4680, três do 4681", () => {
  const CERTO = { p1: 1, p2: 3 };
  test("3* vira o selo, o campo limpa, e o próximo código leva as três", async () => {
    await montar(); expect(naBusca()).toBe(true);
    await lancar("4680"); expect(carrinho()).toEqual({ p1: 1 });
    await digitar("3*"); await espera();
    expect(selo()).toBe("3 ×"); expect(busca().value).toBe(""); expect(carrinho()).toEqual({ p1: 1 });
    await digitar("4681"); await espera(); expect(mensagem()).toBe("3 × Interruptor simples · R$ 28,50Enter coloca");
    await enter();
    expect(carrinho()).toEqual(CERTO); expect(selo()).toBeNull(); expect(naBusca()).toBe(true);
    // O selo não vale para o seguinte.
    await lancar("4681"); expect(carrinho()).toEqual({ p1: 1, p2: 4 });
  });
  test("*3 + Enter faz o mesmo; na ordem do caso (* e 3), o 4680 não muda", async () => {
    await montar(); await lancar("4680"); await digitar("*3"); await espera();
    expect(carrinho()).toEqual({ p1: 1 }); expect(selo()).toBeNull(); expect(mensagem()).toContain("3 do próximo produto");
    await enter(); expect(selo()).toBe("3 ×"); expect(carrinho()).toEqual({ p1: 1 });
    await lancar("4681"); expect(carrinho()).toEqual(CERTO);
  });
  test("3*4681, 3*nome e 4681*3 entram direto", async () => {
    for (const t of ["3*4681", "3*interruptor", "4681*3"]) {
      await montar(); await lancar("4680"); await lancar(t);
      expect(carrinho()).toEqual(CERTO); expect(busca().value).toBe(""); expect(selo()).toBeNull();
      await desmontar(); window.localStorage.clear(); __zerarParaTestes();
    }
  });
  test("bipe, nome e clique na grade levam o selo", async () => {
    for (const como of [() => bipar("4681"), () => lancar("interruptor"), () => naGrade("Interruptor simples")]) {
      await montar(); await bipar("4680"); await digitar("3*"); await espera(); await como();
      expect(carrinho()).toEqual(CERTO); expect(selo()).toBeNull(); expect(naBusca()).toBe(true);
      await desmontar(); window.localStorage.clear(); __zerarParaTestes();
    }
  });
  test("se o produto já está no carrinho, soma", async () => {
    await montar(); await lancar("2*4681"); await lancar("3*4681"); expect(carrinho()).toEqual({ p2: 5 });
  });
});

describe("2. as mensagens", () => {
  test("4681* sem número pergunta quantas; o número e Enter colocam", async () => {
    await montar(); await digitar("4681*"); await espera();
    expect(mensagem()).toBe("Quantas unidades de Interruptor simples? Digite e aperte Enter."); expect(selo()).toBeNull();
    await enter(); expect(carrinho()).toEqual({}); expect(busca().value).toBe("4681*");
    await lancar("3"); expect(carrinho()).toEqual({ p2: 3 });
  });
  test("acima de 999 não entra", async () => {
    await montar(); await digitar("1000*"); await espera(); expect(selo()).toBeNull();
    expect(mensagem()).toBe("Confira a quantidade: 1000. Ela vem antes do asterisco.");
    await lancar("4681"); expect(carrinho()).toEqual({}); expect(busca().value).toBe("1000*4681");
    await tecla("Escape"); await lancar("999*4681"); expect(carrinho()).toEqual({ p2: 999 });
  });
  test("decimal em produto por unidade: diz, não entra e o selo fica", async () => {
    await montar(); await digitar("2,5*"); await espera(); expect(selo()).toBe("2,5 ×");
    await lancar("4681"); expect(mensagem()).toBe("Interruptor simples é vendido por unidade."); expect(carrinho()).toEqual({}); expect(selo()).toBe("2,5 ×");
    await tecla("Escape"); await naGrade("Interruptor simples");
    expect(mensagem()).toBe("Interruptor simples é vendido por unidade."); expect(carrinho()).toEqual({});
  });
  test("Enter vazio: com o selo diz que falta o produto; sem o selo, nada", async () => {
    await montar(); await enter(); expect(mensagem()).toBe(""); expect(carrinho()).toEqual({});
    await digitar("3*"); await espera(); await enter();
    expect(mensagem()).toBe("Falta o produto. Digite o código ou o nome."); expect(selo()).toBe("3 ×");
    await digitar("4"); expect(mensagem()).not.toContain("Falta o produto");
  });
  test("Esc: primeiro limpa o texto, depois tira o selo", async () => {
    await montar(); await digitar("3*"); await espera(); await digitar("468");
    await tecla("Escape"); expect(busca().value).toBe(""); expect(selo()).toBe("3 ×");
    await tecla("Escape"); expect(selo()).toBeNull();
  });
  test("o erro brilha uma vez, em violeta; pergunta e prévia não brilham", async () => {
    await montar(); await digitar("4681"); expect(um("pdv-previa-brilho")).toBeNull(); await tecla("Escape");
    await lancar("1000*4681"); const caixa = um("pdv-previa-erro"); const luz = um("pdv-previa-brilho");
    expect(caixa).toBeTruthy(); expect(luz.getAttribute("data-pv")).toBe("brilho"); expect(getComputedStyle(luz).opacity).toBe("0");
    await enter(); expect(um("pdv-previa-brilho")).toBe(luz); // a mesma mensagem não repete
  });
  test("código que não existe: a quantidade espera o código certo", async () => {
    await montar(); await digitar("3*"); await espera(); await lancar("9999"); await espera();
    expect(carrinho()).toEqual({}); expect(selo()).toBe("3 ×");
  });
});

describe("3. o leitor nunca vira quantidade", () => {
  test("código com * no meio, com e sem Enter, com e sem selo", async () => {
    mockProdutos = [...mockProdutos, prod("p9", "Peça da etiqueta", 7, { barcode: "3*4681" }), prod("p8", "Outra etiqueta", 7, { barcode: "2*46" })];
    await montar();
    await bipar("3*4681"); expect(carrinho()).toEqual({ p9: 1 });
    await bipar("2*46", false); expect(carrinho()).toEqual({ p9: 1, p8: 1 });
    await digitar("5*"); await espera(); await bipar("2*46"); expect(carrinho()).toEqual({ p9: 1, p8: 6 }); expect(selo()).toBeNull();
  });
  test("rajada com * que a loja não tem: nada entra e o selo de antes continua", async () => {
    await montar(); await digitar("3*"); await espera(); await bipar("9*4681"); await espera();
    expect(carrinho()).toEqual({}); expect(selo()).toBe("3 ×"); expect(mockToast.error).toHaveBeenCalled();
  });
  test("código curto lido com o cursor na busca entra, com e sem o Enter do leitor", async () => {
    await montar(); await bipar("4680"); await bipar("4681", false); expect(carrinho()).toEqual({ p1: 1, p2: 1 }); expect(busca().value).toBe("");
  });
  test("bipe com o foco solto chega inteiro", async () => {
    await montar(); await act(async () => { busca().blur(); }); expect(document.activeElement).toBe(document.body);
    await bipar("4681"); expect(carrinho()).toEqual({ p2: 1 }); expect(busca().value).toBe("");
  });
  test("dois bipes seguidos, com o servidor demorando: só o primeiro leva as três", async () => {
    mockScan.mockImplementation(async (_c: string, code: string) => { await new Promise((r) => setTimeout(r, 300)); return { match: "exact", product: { id: "s" + code, name: "Do servidor " + code, price: 5, stock_qty: 50, unit: "un" } }; });
    mockVariantes.mockResolvedValue({ variants: [] });
    await montar(); await digitar("3*"); await espera(); await bipar("700001"); await bipar("4681"); await espera(500);
    expect(carrinho()).toEqual({ s700001: 3, p2: 1 });
  });
});

describe("4. cada tipo de produto", () => {
  test("com tamanho: abre a escolha e entra com a quantidade; fechar devolve o selo", async () => {
    await montar(); await digitar("3*"); await espera(); await digitar("4690"); await espera(); expect(mensagem()).toContain("Enter abre a escolha");
    await enter(); await espera(); await tocar("variante-v2"); expect(carrinho()).toEqual({ p3__v2: 3 });
    await digitar("4*"); await espera(); await lancar("4690"); await espera(); expect(um("variante-v1")).toBeTruthy();
    await fecharTamanho(); expect(um("variante-v1")).toBeNull();
    expect(selo()).toBe("4 ×"); expect(busca().value).toBe(""); expect(carrinho()).toEqual({ p3__v2: 3 });
    await lancar("4681"); expect(carrinho()).toEqual({ p3__v2: 3, p2: 4 }); expect(selo()).toBeNull();
    // Escrita junto do código volta igual, como selo; e o Esc tira.
    await lancar("5*4690"); await espera(); await fecharTamanho(); expect(selo()).toBe("5 ×"); expect(busca().value).toBe("");
    await tecla("Escape"); expect(selo()).toBeNull();
    await lancar("4681"); expect(carrinho()).toEqual({ p3__v2: 3, p2: 5 });
  });
  test("dois bipes com a escolha fechada no meio: as três entram uma vez só", async () => {
    await montar(); await digitar("3*"); await espera(); await bipar("4690"); await fecharTamanho(); expect(selo()).toBe("3 ×");
    await bipar("4681"); expect(carrinho()).toEqual({ p2: 3 }); expect(selo()).toBeNull();
    await bipar("4681"); expect(carrinho()).toEqual({ p2: 4 });
  });
  test("código em dois produtos: fechar devolve o selo; escolher leva a quantidade", async () => {
    mockProdutos = [TOMADA, INTERRUPTOR, prod("p6", "Interruptor paralelo", 11, { barcode: "4681" })];
    await montar(); await lancar("3*4681"); expect(um("escolha-do-codigo")).toBeTruthy();
    await tocar("escolha-do-codigo-fechar", 600); expect(selo()).toBe("3 ×"); expect(busca().value).toBe(""); expect(naBusca()).toBe(true);
    await lancar("4680"); expect(carrinho()).toEqual({ p1: 3 });
    await digitar("2*"); await espera(); await lancar("4681"); await tocar("escolha-do-codigo-p6"); expect(carrinho()).toEqual({ p1: 3, p6: 2 }); expect(selo()).toBeNull();
  });
  test("a quantidade não volta se outra coisa aconteceu no meio (outra loja)", async () => {
    await montar(); await digitar("3*"); await espera(); await lancar("4690"); await espera(); expect(um("variante-v1")).toBeTruthy();
    mockLoja = "co-2"; await montar(); if (um("variante-v1")) await fecharTamanho(); expect(selo()).toBeNull();
  });
  test("3*cabo escrito e clique no cartão: entram três, como a prévia diz", async () => {
    await montar(); for (const ch of "3*cabo") await tecla(ch, {}, 45); await naGrade("Cabo flexível");
    expect(carrinho()).toEqual({ p4: 3 }); expect(busca().value).toBe(""); expect(selo()).toBeNull();
  });
  test("por metro em loja que só vende inteiro: pede sem vírgula, também no item", async () => {
    await montar(); await lancar("2,5*4700"); expect(mensagem()).toBe("Digite a quantidade sem vírgula."); expect(carrinho()).toEqual({});
    await tecla("Escape"); await lancar("4700"); await tecla("ArrowUp"); await lancar("2,5"); expect(mensagem()).toBe("Digite a quantidade sem vírgula."); expect(carrinho()).toEqual({ p4: 1 });
    await tecla("Escape"); await lancar("4680"); await tecla("ArrowUp"); await lancar("2,5"); expect(mensagem()).toBe("Tomada dupla é vendido por unidade.");
  });
  test("por metro e no milheiro (loja de material de construção)", async () => {
    mockConfig = { ...BASE, matcon_enabled: true };
    await montar(); await digitar("2,5*4700"); await espera(); expect(mensagem()).toBe("2,5 m × Cabo flexível · R$ 10,00Enter coloca");
    await enter(); await lancar("1500*4710"); await lancar("2,5*4681");
    expect(carrinho()).toEqual({ p4: 2.5, p5: 1.5 }); expect(mensagem()).toBe("Interruptor simples é vendido por unidade.");
    await tecla("Escape"); await lancar("1500*4700"); expect(mensagem()).toBe("Confira a quantidade: 1500. Ela vem antes do asterisco."); expect(carrinho()).toEqual({ p4: 2.5, p5: 1.5 });
  });
  test("reservado e com clientes: o aviso conta as três e preserva a quantidade; Não vender descarta", async () => {
    mockProdutos = [TOMADA, { ...INTERRUPTOR, stock: 4, linkReservedQty: 2 }, prod("p7", "Lustre", 90, { barcode: "4720", stock: 4, outQty: 2 })];
    await montar(); await lancar("4681"); expect(um("aviso-reserva")).toBeNull(); expect(carrinho()).toEqual({ p2: 1 });
    await lancar("3*4681"); expect(um("aviso-reserva")).toBeTruthy(); await tocar("aviso-reserva-nao", 600);
    expect(carrinho()).toEqual({ p2: 1 }); expect(selo()).toBeNull(); expect(naBusca()).toBe(true);
    await lancar("3*4681"); await tocar("aviso-reserva-vender"); expect(carrinho()).toEqual({ p2: 4 });
    await lancar("3*4720"); expect(um("aviso-com-clientes")).toBeTruthy(); await tocar("aviso-com-clientes-vender"); expect(carrinho()).toEqual({ p2: 4, p7: 3 });
  });
  test("vencido: três alcançam o lote vencido; a quantidade segue depois do aviso", async () => {
    mockConfig = { ...BASE, lote_validade: true };
    mockValidades = { controle: true, vencido_no_caixa: "avisa", itens: [{ product_id: "p2", variant_id: null, antes_do_vencido: 2, lote: "L1", validade: "2026-11-30", vencidas: 4 }] };
    await montar(); await digitar("3*"); await espera(); await lancar("4681"); expect(um("aviso-vencido")).toBeTruthy(); expect(carrinho()).toEqual({});
    await tocar("aviso-vencido-no-prazo"); expect(carrinho()).toEqual({ p2: 3 });
  });
  test("sem internet: o que está na lista entra; o que não está avisa e guarda a quantidade", async () => {
    mockScan.mockRejectedValue({ status: 0, isNetworkError: true });
    await montar(); await digitar("3*"); await espera(); await bipar("700009"); expect(carrinho()).toEqual({}); expect(selo()).toBe("3 ×");
    await lancar("4681"); expect(carrinho()).toEqual({ p2: 3 });
  });
});

describe("5. a quantidade não vaza", () => {
  async function vender() { await tecla("F9", { code: "F9" }, 400); expect(um("venda-concluida")).toBeTruthy(); }
  test("selo ou 3* no campo não passam para a venda seguinte, e o cursor volta em Nova venda", async () => {
    await montar(); await lancar("4680"); await clicar(porTexto("PIX")); await digitar("3*"); await espera(); await vender();
    await tocar("venda-concluida", 600); expect(selo()).toBeNull(); expect(naBusca()).toBe(true);
    await lancar("4681"); expect(carrinho()).toEqual({ p2: 1 });
    await clicar(porTexto("PIX")); await digitar("4*x"); await vender(); await tocar("venda-concluida", 600);
    expect(busca().value).toBe(""); expect(selo()).toBeNull();
  });
  test("outra loja: o selo sai", async () => {
    await montar(); await digitar("3*"); await espera(); expect(selo()).toBe("3 ×");
    mockLoja = "co-2"; await montar(); expect(selo()).toBeNull();
    await lancar("4681"); expect(carrinho().p2).toBe(1);
  });
  test("sair e voltar (venda recuperada): os itens voltam com a quantidade certa, o selo não", async () => {
    await montar(); await lancar("3*4681"); await digitar("5*"); await espera(700); expect(selo()).toBe("5 ×");
    await desmontar(); await montar(); expect(carrinho()).toEqual({ p2: 3 }); expect(selo()).toBeNull(); expect(naBusca()).toBe(true);
  });
});

describe("6. ↑ muda um item", () => {
  test("diz qual é, número e Enter mudam; ↑ ↓ trocam; ↓ no último volta", async () => {
    await montar(); await lancar("4680"); await lancar("3*4681"); await tecla("ArrowUp");
    expect(rotulo()).toBe("Mudando a quantidade de Interruptor simples"); expect(busca().placeholder).toBe("Agora 3. Digite a nova."); expect(um("carrinho-item-escolhido").textContent).toContain("Interruptor");
    await tecla("ArrowUp"); expect(rotulo()).toBe("Mudando a quantidade de Tomada dupla");
    await digitar("7"); await tecla("ArrowDown"); expect(busca().value).toBe(""); expect(rotulo()).toContain("Interruptor");
    await lancar("5"); expect(carrinho()).toEqual({ p1: 1, p2: 5 }); expect(rotulo()).toBe("Próximo produto"); expect(naBusca()).toBe(true);
    await tecla("ArrowUp"); await tecla("ArrowDown"); expect(rotulo()).toBe("Próximo produto");
  });
  test("Del duas vezes tira; Esc volta sem mudar; número ruim fica no campo com o motivo", async () => {
    await montar(); await lancar("4680"); await lancar("4681");
    await tecla("ArrowUp"); await lancar("1500"); expect(mensagem()).toBe("Digite a quantidade em número, de 1 a 999."); expect(busca().value).toBe("1500"); expect(carrinho()).toEqual({ p1: 1, p2: 1 });
    await tecla("Escape"); expect(rotulo()).toBe("Próximo produto"); expect(carrinho()).toEqual({ p1: 1, p2: 1 });
    await tecla("ArrowUp"); await tecla("Delete"); expect(mensagem()).toBe("Aperte Del de novo para tirar Interruptor simples."); expect(carrinho()).toEqual({ p1: 1, p2: 1 });
    await tecla("Delete"); expect(carrinho()).toEqual({ p1: 1 }); expect(rotulo()).toBe("Próximo produto");
  });
  test("a linha de teclas do item; o cartão só com número digitado", async () => {
    await montar(); await lancar("4680"); expect(um("pdv-dica-do-item")).toBeNull();
    await tecla("ArrowUp"); expect(um("pdv-dica-do-item").textContent).toBe("Enterconfirma·↑↓trocam de item·Deltira·Escvolta"); expect(um("pdv-dica-da-busca")).toBeNull(); expect(mensagem()).toBe("");
    await digitar("5"); expect(mensagem()).toBe("Tomada dupla: fica com 5Enter confirma"); expect(um("pdv-dica-do-item")).toBeTruthy();
    await tecla("Escape"); expect(um("pdv-dica-do-item")).toBeNull();
  });
  test("um bipe no meio é produto, nunca a quantidade do item", async () => {
    await montar(); await lancar("4680"); await tecla("ArrowUp"); await bipar("4681");
    expect(carrinho()).toEqual({ p1: 1, p2: 1 }); expect(rotulo()).toBe("Próximo produto"); expect(busca().value).toBe("");
  });
  test("com texto, as setas são da lista; com o selo, ↑ + e − não mexem no que entrou", async () => {
    await montar(); await lancar("4680"); await digitar("l"); await tecla("ArrowUp"); expect(rotulo()).toBe("Próximo produto"); await tecla("Escape");
    await digitar("3*"); await espera(); await tecla("ArrowUp"); await tecla("+", { code: "NumpadAdd" }); await tecla("-", { code: "NumpadSubtract" });
    expect(rotulo()).toBe("Próximo produto"); expect(selo()).toBe("3 ×"); expect(carrinho()).toEqual({ p1: 1 });
  });
  test("carrinho vazio: ↑ não faz nada; + e − continuam no item que entrou", async () => {
    await montar(); await tecla("ArrowUp"); expect(rotulo()).toBe("Próximo produto");
    await lancar("4680"); await tecla("+", { code: "NumpadAdd" }); expect(carrinho()).toEqual({ p1: 2 }); expect(busca().value).toBe("");
  });
});

describe("7. o cursor", () => {
  test("volta depois de + na tela, da grade, da quantidade e do desconto com Enter", async () => {
    await montar(); await naGrade("Tomada dupla"); expect(naBusca()).toBe(true);
    await act(async () => { um("carrinho-inc-p1").focus(); }); await tocar("carrinho-inc-p1", 600); expect(carrinho()).toEqual({ p1: 2 }); expect(naBusca()).toBe(true);
    await tecla("q", { code: "KeyQ", altKey: true }); expect(document.activeElement).toBe(um("carrinho-qty-p1"));
    await act(async () => { const e = um("carrinho-qty-p1"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(e, "6"); e.dispatchEvent(new Event("input", { bubbles: true })); });
    await tecla("Enter", {}, 600); expect(carrinho()).toEqual({ p1: 6 }); expect(naBusca()).toBe(true);
    await act(async () => { um("desconto-campo").focus(); }); await tecla("Enter", {}, 700); expect(naBusca()).toBe(true);
  });
  test("outro campo em uso não perde o cursor, nem quando o carrinho muda", async () => {
    await montar(); await lancar("4680"); await act(async () => { um("carrinho-qty-p1").focus(); });
    await act(async () => { mockCarrinho.addToCart(INTERRUPTOR); }); await espera(600); expect(document.activeElement).toBe(um("carrinho-qty-p1"));
  });
  test("letra ou número com o foco solto vai para a busca, com o primeiro caractere", async () => {
    await montar(); await act(async () => { busca().blur(); }); await digitar("tom"); expect(naBusca()).toBe(true); expect(busca().value).toBe("tom");
    await tecla("Escape"); await act(async () => { busca().blur(); }); await digitar("3*"); await espera(); expect(selo()).toBe("3 ×");
  });
  test("janela aberta: o cursor não vem; ao fechar, vem", async () => {
    await montar(); const d = document.createElement("div"); d.setAttribute("role", "dialog"); d.innerHTML = '<button id="b">x</button>'; document.body.appendChild(d);
    await espera(); await act(async () => { (d.firstChild as any).focus(); }); await digitar("a"); expect(naBusca()).toBe(false); expect(busca().value).toBe("");
    await act(async () => { d.remove(); }); await espera(600); expect(naBusca()).toBe(true);
  });
  test("aviso aberto: a busca solta o cursor, o Esc fecha e um bipe não lança por baixo", async () => {
    mockProdutos = [TOMADA, { ...INTERRUPTOR, stock: 4, linkReservedQty: 2 }];
    await montar(); await lancar("3*4681"); expect(um("aviso-reserva")).toBeTruthy(); expect(naBusca()).toBe(false);
    await bipar("4680"); expect(carrinho()).toEqual({}); expect(um("aviso-reserva")).toBeTruthy();
    await tecla("Escape", {}, 600); expect(um("aviso-reserva")).toBeNull(); expect(naBusca()).toBe(true); expect(selo()).toBeNull();
  });
  test("aparelho de toque: nada muda e nada recebe foco sozinho", async () => {
    comMouse(false); await montar(); expect(naBusca()).toBe(false); expect(rotulo()).toBeNull(); expect(um("pdv-previa-regiao")).toBeNull(); expect(busca().placeholder).toBe("Buscar produto ou código…");
    await naGrade("Tomada dupla"); expect(naBusca()).toBe(false); await digitar("a"); expect(naBusca()).toBe(false); expect(busca().value).toBe("");
    await act(async () => { busca().focus(); }); await digitar("3*"); await espera(); expect(selo()).toBeNull(); expect(busca().value).toBe("3*");
  });
});
