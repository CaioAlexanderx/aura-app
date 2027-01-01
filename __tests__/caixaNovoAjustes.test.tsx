// ============================================================
// Caixa novo no computador, ajustes do desenho (31/12/2026): a página cheia em
// qualquer largura, o destaque que não troca de produto quando ela muda, e a
// venda recuperada que abre no topo. O mesmo molde de caixaNovoTela: a tela e o
// carrinho de verdade, de mentira só a rede. Nomes e valores inventados.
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
let mockReserva: { quantas: number } | null = null; let mockAvisar: any = () => {};
jest.mock("@/components/reservas/CartaoDaReserva", () => { const R = jest.requireActual("react"); return { CartaoDaReserva: (p: any) => { const [, x] = R.useState(0); R.useEffect(() => { mockAvisar = () => x((n: number) => n + 1); }); return !mockReserva ? null : p.emLinha ? p.emLinha({ texto: "Vestido M: peça reservada até hoje, 14h30.", mais: mockReserva.quantas > 1 ? mockReserva.quantas + " reservas" : null, quantas: mockReserva.quantas, ver: mockVer }) : R.createElement("div", { "data-testid": "cartao-da-reserva" }); } }; });
let mockConexao: any = null; const mockVer = jest.fn();
jest.mock("@/components/desktop/FaixaDeConexao", () => ({ FaixaDeConexao: () => jest.requireActual("react").createElement("div", { "data-testid": "faixa-de-conexao" }), FaixaDeConexaoVisual: (p: any) => jest.requireActual("react").createElement("div", { "data-testid": "detalhe-da-conexao" }, p.estado.tipo), useConexaoDoCaixa: () => mockConexao }));
jest.mock("@/components/desktop/OperadorDoCaixa", () => ({ OperadorDoCaixa: () => jest.requireActual("react").createElement("div", { "data-testid": "operador-do-caixa" }), useEscolhaComPin: () => ({ teclado: null, escolher: jest.fn() }) }));
jest.mock("@/components/screens/pdv/CaixaBackdrop", () => ({ CaixaBackdrop: () => null }));
jest.mock("@/components/painel-vidro/FundoDoPainel", () => ({ FundoDoPainel: () => null }));
jest.mock("@/components/screens/pdv/MerchantLogo", () => ({ MerchantLogo: () => null, useMerchantBrand: () => ({}) }));
jest.mock("@/components/screens/pdv/CaixaButton", () => ({ CaixaButton: () => null, fmtSince: () => "há 1h" }));
jest.mock("@/components/nfe55/NotaDeProdutosDaVenda", () => ({ NotaDeProdutosDaVenda: () => jest.requireActual("react").createElement("div", { "data-testid": "nota-de-produtos" }) }));
jest.mock("@/components/screens/pdv/OsActions", () => ({ OsActions: () => null }));
let mockNoPc = false; const mockPelaFila = jest.fn();
jest.mock("@/lib/desktop", () => ({ ...jest.requireActual("@/lib/desktop"), ehDesktop: () => mockNoPc }));
jest.mock("@/lib/offline/caixaPelaFila", () => ({ ...jest.requireActual("@/lib/offline/caixaPelaFila"), finalizarPelaFila: (...a: any[]) => mockPelaFila(...a) }));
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
import { colunasDaLista, produtosPorPagina } from "@/utils/caixaNovo";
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

// ── A largura da lista, simulada (o jsdom não mede nada). ──
let largura = 0; let observadores: (() => void)[] = [];
const comLargura = (w: number) => {
  largura = w; observadores = [];
  (globalThis as any).ResizeObserver = class { f: () => void; constructor(fn: () => void) { this.f = fn; } observe(el: any) { if (el?.getAttribute?.("data-testid") === "caixa-novo-produtos") observadores.push(this.f); } unobserve() {} disconnect() { observadores = observadores.filter((x) => x !== this.f); } };
  jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(() => ({ left: 0, top: 0, width: largura, height: 40, right: 0, bottom: 0, x: 0, y: 0, toJSON: () => ({}) }) as any);
};
const mudarLargura = async (w: number) => { largura = w; await act(async () => { observadores.forEach((g) => g()); }); await espera(50); };
afterEach(() => { delete (globalThis as any).ResizeObserver; mockReserva = null; delete (Element.prototype as any).scrollIntoView; });
const loja = (quantos: number, foto: boolean) => Array.from({ length: quantos }, (_, i) => prod("x" + i, "Item " + String(i).padStart(2, "0"), 10 + i, { barcode: "99" + i, ...(foto ? { image_url: "/foto.jpg" } : null) }));
const naPagina = () => Array.from(document.querySelectorAll('[data-testid="caixa-novo-produtos"] > *')).map((e) => e.getAttribute("data-testid")!.replace("produto-", ""));
const destacado = () => (Array.from(document.querySelectorAll('[data-testid="caixa-novo-produtos"] > *')) as any[]).find((e) => e.style.outlineWidth === "2px")?.getAttribute("data-testid").replace("produto-", "") ?? null;

describe("a página", () => {
  test("as contas: no máximo 6 colunas e sempre linhas completas", () => {
    expect([300, 690, 1180, 1500, 3000].map((w) => colunasDaLista(w, true, 10))).toEqual([2, 5, 6, 6, 6]); expect(colunasDaLista(700, false, 12)).toBe(4);
    expect([1, 2, 3, 4, 5, 6].map((c) => produtosPorPagina(c, true))).toEqual([12, 12, 12, 12, 15, 18]);
    expect([2, 3, 4, 5, 6].map((c) => produtosPorPagina(c, false))).toEqual([12, 18, 24, 30, 36]);
  });
  test("loja com foto: 15 em 5 colunas, 18 em 6; sem nenhuma foto: 6 linhas", async () => {
    mockProdutos = loja(60, true); comLargura(690); await montar(); expect(naPagina()).toHaveLength(15); expect(um("caixa-novo-paginas").textContent).toContain("1-15 de 60");
    await mudarLargura(1180); expect(naPagina()).toHaveLength(18); expect(um("caixa-novo-paginas").textContent).toContain("1-18 de 60"); await desmontar();
    mockProdutos = loja(60, false); await montar(); expect(naPagina()).toHaveLength(36); await mudarLargura(700); expect(naPagina()).toHaveLength(24);
  });
  test("a largura muda: o primeiro produto da página continua à vista, e voltar a largura volta à mesma página", async () => {
    mockProdutos = loja(60, true); comLargura(690); await montar(); await tocar("pagina-proxima"); await tocar("pagina-proxima"); expect(naPagina()[0]).toBe("x30");
    for (const w of [1180, 560, 430]) { await mudarLargura(w); expect([w, naPagina().includes("x30")]).toEqual([w, true]); }
    await mudarLargura(690); expect(naPagina()[0]).toBe("x30"); await tocar("pagina-anterior"); expect(naPagina()[0]).toBe("x15");
  });
  test("a tela de hoje continua com 12, também depois de trocar de tela", async () => {
    mockProdutos = loja(60, true); comLargura(1180); await montar(); expect(naPagina()).toHaveLength(18);
    await tocar("caixa-novo-mais"); await tocar("mais-tela-de-antes"); expect(nova()).toBe(false); expect(texto()).toContain("Item 11"); expect(texto()).not.toContain("Item 12");
  });
  test("o destaque segue no mesmo produto quando a página muda de tamanho, e o Enter coloca ele", async () => {
    mockProdutos = loja(60, true); comLargura(1180); await montar(); await digitar("item"); await espera(400); expect(destacado()).toBe("x0");
    for (let k = 0; k < 16; k++) await tecla("ArrowDown", {}, 20); expect(destacado()).toBe("x16");
    await mudarLargura(560); expect(naPagina()).toHaveLength(12); expect(destacado()).toBe("x16"); // só cabe na segunda página: ela vem
    await mudarLargura(1180); expect(destacado()).toBe("x16"); await tecla("ArrowDown"); expect(destacado()).toBe("x17"); await tecla("ArrowUp"); expect(destacado()).toBe("x16");
    await mudarLargura(690); expect(destacado()).toBe("x16"); await enter(); expect(carrinho()).toEqual({ x16: 1 });
  });
  test("nome novo na busca, depois de mudar a largura: o destaque recomeça no primeiro", async () => {
    mockProdutos = loja(60, true); comLargura(1180); await montar(); await digitar("item"); await espera(400); for (let k = 0; k < 3; k++) await tecla("ArrowDown", {}, 20);
    await mudarLargura(690); expect(destacado()).toBe("x3"); await digitar(" 4"); await espera(400); expect(destacado()).toBe("x4");
  });
});

describe("o que se lê", () => {
  test("produto com tamanho na busca: a barra diz 'abrir a escolha'; sem tamanho, 'colocar na venda'", async () => {
    await montar(); await digitar("luva"); await espera(400); expect(texto()).toContain("Enter abre a escolha");
    expect(um("pdv-barra-de-teclas").textContent).toContain("abrir a escolha"); expect(um("pdv-barra-de-teclas").textContent).not.toContain("colocar na venda"); expect(um("grade-enter-adiciona")).toBeNull();
    await tecla("Escape"); await digitar("tomada"); await espera(400); expect(um("pdv-barra-de-teclas").textContent).toContain("colocar na venda");
  });
});

describe("a lista atrás da venda registrada", () => {
  test("fica parada e escondida; na venda nova volta em dia, sem a marca da venda que acabou", async () => {
    await montar(); await bipar("4680"); await espera(400); expect(um("produto-p1").textContent).toContain("1"); const antes = um("produto-p1").outerHTML;
    await tecla("F9"); await espera(400); await tecla("2"); await espera(100); await enter(); await espera(500); expect(um("caixa-novo-registrada")).toBeTruthy();
    expect(um("produto-p1").outerHTML).toBe(antes); // ninguém vê: não se redesenha
    await bipar("4681"); await espera(500); expect(um("caixa-novo-registrada")).toBeNull(); expect(carrinho()).toEqual({ p2: 1 }); expect(um("produto-p1").outerHTML).not.toBe(antes);
  });
});

describe("a rolagem da venda", () => {
  const corpoDaVenda = () => um("caixa-novo-corpo") as HTMLElement;
  let rolou: string[] = [];
  const anotarRolagem = () => { rolou = []; (Element.prototype as any).scrollIntoView = function (this: Element) { if (corpoDaVenda()?.contains(this)) rolou.push(this.getAttribute("data-item") || this.getAttribute("data-testid") || "?"); }; };
  const recuperar = async () => { await montar(); for (const c of ["4680", "4681", "7891234100258"]) await bipar(c); await espera(1200); await desmontar(); __zerarParaTestes(); anotarRolagem(); await montar(900); expect(um("caixa-venda-recuperada")).toBeTruthy(); expect(Object.keys(carrinho())).toHaveLength(3); };

  test("venda recuperada abre no topo; só rola quando um item novo entra ou pelas setas", async () => {
    await recuperar(); expect(rolou).toEqual([]); expect(corpoDaVenda().scrollTop).toBe(0);
    await bipar("4710"); rolou = rolou.filter((x) => x !== "p6"); expect(rolou).toContain("p5"); rolou = [];
    await tocar("caixa-venda-recuperada-dispensar"); expect(rolou).toEqual([]);
    await tecla("ArrowUp"); await tecla("ArrowUp"); expect(rolou.length).toBeGreaterThan(0);
  });
  test("tirar um item não rola; bipar de novo o que já está na venda mostra ele", async () => {
    await montar(); for (const c of ["4680", "4681", "7891234100258"]) await bipar(c); anotarRolagem();
    await tocar("carrinho-dec-p2"); expect(mockCarrinho.cart.length).toBeLessThanOrEqual(3); rolou = []; await mexer(() => mockCarrinho.removeItem("p6")); expect(rolou).toEqual([]);
    await bipar("4680"); expect(rolou).toContain("p1");
  });
  const chega = async (quantas: number) => { mockReserva = { quantas }; await act(async () => { mockAvisar(); }); };
  const rolada = (px: number) => { const c = corpoDaVenda(); c.scrollTop = px; jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) { return { left: 0, top: this === c ? 100 : 110 - c.scrollTop, width: 100, height: 40, right: 100, bottom: 0, x: 0, y: 0, toJSON: () => ({}) } as any; }); };
  test("a reserva que chega com a lista rolada aparece", async () => {
    await montar(); for (const c of ["4680", "4681", "7891234100258"]) await bipar(c); await espera(1600); rolada(90);
    await chega(1); await espera(100); expect(um("reserva-em-linha").textContent).toContain("peça reservada até hoje, 14h30."); expect(corpoDaVenda().scrollTop).toBe(0);
    rolada(60); await chega(3); await espera(100); expect(um("reserva-em-linha").textContent).toContain("3 reservas"); expect(corpoDaVenda().scrollTop).toBe(0);
    rolada(60); await chega(2); await espera(100); expect(corpoDaVenda().scrollTop).toBe(60); // uma a menos não é chegada
  });
  test("com um campo em uso, a reserva espera: não entra nem rola; quando a pessoa termina, aparece", async () => {
    await montar(); for (const c of ["4680", "4681", "7891234100258"]) await bipar(c); await espera(1600); rolada(90);
    await act(async () => { um("carrinho-qty-p6").focus(); }); await chega(1); await espera(900);
    expect(um("reserva-em-linha")).toBeNull(); expect(corpoDaVenda().scrollTop).toBe(90); expect(document.activeElement).toBe(um("carrinho-qty-p6"));
    await act(async () => { um("carrinho-qty-p6").blur(); }); await espera(500); expect(um("reserva-em-linha")).toBeTruthy(); expect(corpoDaVenda().scrollTop).toBe(0);
  });
  test("mudando um item pela busca (↑), a reserva também espera; Esc solta", async () => {
    await montar(); for (const c of ["4680", "4681"]) await bipar(c); await espera(1600); await tecla("ArrowUp"); await chega(1); await espera(700); expect(um("reserva-em-linha")).toBeNull();
    await tecla("Escape"); await espera(500); expect(um("reserva-em-linha")).toBeTruthy();
  });
});
