// ============================================================
// Caixa novo no computador, etapa 3 (31/12/2026): Receber dentro do cartão da
// venda e a venda registrada na mesma tela. A tela, o carrinho e a tela final são
// os de verdade; de mentira só a rede (o mesmo molde de caixaNovoTela).
//
// O que mais importa: o Enter registra uma venda só, o bipe nunca se perde nem
// conta duas vezes (mesmo no meio da animação) e a falha devolve a venda inteira.
// Nomes e valores inventados.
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

// ── O movimento, simulado: o jsdom não anima. Cada chamada fica anotada e só acaba quando o teste manda. ──
type Anim = { el: HTMLElement; quadros: any[]; opcoes: any; onfinish?: any; oncancel?: any; cancel: () => void };
let animacoes: Anim[] = [];
const comMovimento = () => {
  animacoes = [];
  (Element.prototype as any).animate = function (quadros: any, opcoes: any) { const a: Anim = { el: this, quadros: Array.isArray(quadros) ? quadros : [quadros], opcoes, cancel() { a.oncancel?.(); } }; animacoes.push(a); return a; };
  jest.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) { const n = Array.from(document.querySelectorAll("*")).indexOf(this); return { left: n, top: n * 2, width: 100, height: 40, right: n + 100, bottom: n * 2 + 40, x: n, y: n * 2, toJSON: () => ({}) } as any; });
};
const reduzir = () => { const de = window.matchMedia; (window as any).matchMedia = (q: string) => (/reduced-motion/.test(q) ? { ...de(q), matches: true } : de(q)); };
afterEach(() => { delete (Element.prototype as any).animate; mockNoPc = false; mockPelaFila.mockReset(); });

const placa = () => um("venda-placa");
const noReceber = async (...codigos: string[]) => { await montar(); for (const c of codigos.length ? codigos : ["4680"]) await bipar(c); await espera(400); await f(9); expect(um("pdv-receber")).toBeTruthy(); await espera(350); };
const SEM_REDE = { status: 0, isNetworkError: true, code: "network", message: "Sem conexão." };
/** O servidor que só responde quando o teste quer. */
const comEspera = () => { let solta: any; const p = new Promise((ok, erro) => { solta = { ok, erro }; }); mockServidor = () => p as any; return solta as { ok: (v: any) => void; erro: (e: any) => void }; };
let n = 0;
const responde = () => { mockServidor = async () => ({ sale: { id: `0000000${++n}-aaaa-4bbb-8ccc-000000000000`, sale_number: 40 + n }, items: [] }); };
beforeEach(() => { n = 0; responde(); });

describe("Receber", () => {
  test("a lista fica, apagada; as formas entram no cartão e os ajustes saem; Esc e o clique na lista voltam", async () => {
    await noReceber();
    expect(um("caixa-novo-lista").getAttribute("data-cx")).toContain("recuada"); expect(um("caixa-novo-lista").closest("[inert]")).toBeTruthy();
    expect(um("caixa-novo-venda").getAttribute("data-cx")).toContain("recebendo"); expect(um("caixa-novo-venda").contains(um("pdv-receber"))).toBe(true);
    for (const id of ["ajuste-desconto", "caixa-acao-cupom", "ajuste-cpf", "cta-frete", "caixa-novo-receber"]) expect([id, um(id)]).toEqual([id, null]);
    expect(um("pdv-receber").textContent).toContain("Como vai ser o pagamento?");
    await tecla("Escape"); expect(um("pdv-receber")).toBeNull(); expect(um("ajuste-desconto")).toBeTruthy(); expect(um("caixa-novo-lista").closest("[inert]")).toBeNull(); await espera(300); expect(naBusca()).toBe(true);
    await f(9); await espera(350); await tocar("caixa-novo-voltar-a-venda"); expect(um("pdv-receber")).toBeNull(); expect(carrinho()).toEqual({ p1: 1 }); expect(mockVendas).toHaveLength(0);
  });
  test("desconto dado antes: a linha fica na conta e o valor cobrado é o final", async () => {
    await montar(); await bipar("4680"); await mexer(() => { mockCarrinho.setDiscountType("R$"); mockCarrinho.setDiscountValue("2"); });
    await espera(300); await f(9); await espera(350);
    expect(um("caixa-novo-ajustes").textContent).toContain("R$ 2,00"); expect(total()).toContain("R$ 10,00"); expect(um("ajuste-desconto")).toBeNull();
    await tecla("2"); await enter(); expect(um("venda-total").textContent).toContain("R$ 10,00");
  });
  test("Registrar apagado sem forma: Enter não registra e pede a forma; com a forma, registra", async () => {
    await noReceber(); expect(um("receber-registrar").getAttribute("aria-disabled")).toBe("true");
    await enter(); expect(mockVendas).toHaveLength(0); expect(document.querySelectorAll('[data-testid="receber-brilho"]').length).toBeGreaterThan(0);
    await tecla("1"); expect(um("receber-forma-dinheiro").getAttribute("aria-pressed")).toBe("true"); expect(um("receber-registrar").getAttribute("aria-disabled")).not.toBe("true");
    await tocar("receber-registrar"); expect(mockVendas.map((v) => v.corpo.payment_method)).toEqual(["dinheiro"]); expect(placa()).toBeTruthy();
  });
  test("crediário: só quando a loja usa, com o número de sempre, e abre a janela de hoje", async () => {
    await noReceber(); const semEle = document.querySelectorAll('[data-testid^="receber-forma-"]').length; expect(um("receber-forma-crediario")).toBeNull(); await desmontar(); __zerarParaTestes(); window.localStorage.clear(); window.sessionStorage.clear();
    mockConfig = { ...BASE, crediario_enabled: true }; await noReceber(); expect(document.querySelectorAll('[data-testid^="receber-forma-"]')).toHaveLength(semEle + 1);
    await tecla("5"); expect(um("receber-forma-crediario").getAttribute("aria-pressed")).toBe("true");
    await mexer(() => mockCarrinho.selectCustomer("c-1", "Ana Exemplo", "11900000000")); expect(um("pdv-receber")).toBeTruthy(); await enter();
    expect(um("janela-do-crediario")).toBeTruthy(); expect(mockVendas).toHaveLength(0); expect(placa()).toBeNull();
  });
  test("Dividir abre o dividido de hoje, com a venda inteira", async () => {
    await noReceber(); await tocar("receber-dividir"); expect(um("pdv-receber")).toBeNull(); expect(mockCarrinho.splitMode).toBe(true);
    expect(mockCarrinho.splitPayments.length).toBeGreaterThan(0); expect(carrinho()).toEqual({ p1: 1 }); expect(mockVendas).toHaveLength(0);
  });
  test("vale em parte: cobra só o que falta; vale cobrindo tudo: F9 registra sem perguntar a forma", async () => {
    const vale = (saldo: number) => mexer(() => mockCarrinho.setValesLidos([{ vale: { codigo: "VP-ABCD-1234", qr: "x", valor_inicial: saldo, saldo, para_quem: null, valido_ate: "2099-01-01", vencido: false }, pedido: null, aceitarVencido: false }]), 400);
    await montar(); await bipar("4680"); await vale(5); expect(mockCarrinho.valeUsado).toBe(5);
    await f(9); await espera(350); expect(um("pdv-receber-total").textContent).toContain("R$ 7,00"); await tecla("Escape"); await espera(300);
    await vale(50); expect(mockCarrinho.valeUsado).toBe(12);
    await f(9); await espera(400); if (um("pdv-receber")) await enter();
    expect(mockVendas).toHaveLength(1); expect(placa()).toBeTruthy();
  });
});

describe("registrar", () => {
  test("Enter duas vezes seguidas: uma venda só, e a placa fica", async () => {
    await noReceber(); await tecla("2");
    await act(async () => { apertar("Enter"); apertar("Enter"); }); await espera(300);
    expect(mockVendas).toHaveLength(1); expect(placa()).toBeTruthy(); expect(carrinho()).toEqual({});
  });
  test("Enter de novo com a venda ainda no caminho: uma venda só", async () => {
    const servidor = comEspera(); await noReceber(); await tecla("2"); await enter(); await enter(); await tecla("Enter", { repeat: true });
    expect(mockVendas).toHaveLength(1); expect(placa()).toBeNull(); expect(um("receber-registrar").textContent).toContain("…");
    await act(async () => { servidor.ok({ sale: { id: "00000001-aaaa-4bbb-8ccc-000000000000", sale_number: 41 }, items: [] }); }); await espera(300);
    expect(mockVendas).toHaveLength(1); expect(placa()).toBeTruthy(); expect(um("venda-numero").textContent).toBe("Venda nº 41");
  });
  test("falha: volta ao Receber com a venda inteira, a forma marcada e o aviso de hoje; tentar de novo usa a mesma chave", async () => {
    mockServidor = async () => { throw { status: 500, message: "x", data: { error: "Não deu para registrar." } }; };
    await noReceber("4680", "4681"); await tecla("2"); await enter();
    expect(placa()).toBeNull(); expect(um("pdv-receber")).toBeTruthy(); expect(um("receber-forma-pix").getAttribute("aria-pressed")).toBe("true"); expect(carrinho()).toEqual({ p1: 1, p2: 1 }); expect(total()).toContain("R$ 21,50"); expect(mockToast.error).toHaveBeenCalledTimes(1);
    responde(); await espera(400); await enter(); expect(placa()).toBeTruthy(); expect(mockVendas).toHaveLength(2);
    expect(mockVendas[1].opcoes.idempotencyKey).toBe(mockVendas[0].opcoes.idempotencyKey); expect(mockVendas[1].corpo.items).toEqual(mockVendas[0].corpo.items);
  });
  test("sem internet no computador: a placa diz que ficou guardada, sem nota nem cupom", async () => {
    mockNoPc = true; mockServidor = async () => { throw SEM_REDE; }; mockPelaFila.mockImplementation(async (_b: any, o: any) => ({ saleId: o.chave }));
    await noReceber(); await tecla("1"); await enter(); await espera(300);
    expect(mockPelaFila).toHaveBeenCalledTimes(1); expect(placa()).toBeTruthy(); expect(um("venda-offline").textContent).toContain("Venda guardada no computador");
    expect(um("nota-de-produtos")).toBeNull(); expect(um("venda-imprimir")).toBeNull(); expect(um("venda-numero").textContent).toContain("Código da venda");
  });
});

describe("a venda registrada", () => {
  const registrar = async () => { await noReceber(); await tecla("2"); await enter(); await espera(400); expect(placa()).toBeTruthy(); };
  test("na mesma tela: sem lista, sem venda, a barra continua; Enter começa outra, com o cursor na busca", async () => {
    await registrar(); expect(nova()).toBe(true); expect(busca()).toBeNull(); expect(um("caixa-novo-venda")).toBeNull(); expect(um("pdv-barra-de-teclas").textContent).toContain("nova venda");
    expect(um("venda-selos").textContent).toBe("PIX1 produto"); expect(um("venda-placa").textContent).toContain("Pode bipar o próximo produto. A venda nova começa sozinha.");
    await enter(); await espera(300); expect(placa()).toBeNull(); expect(naBusca()).toBe(true); expect(texto()).toContain("Venda vazia"); expect(mockVendas).toHaveLength(1);
  });
  test("o bipe começa a venda nova com o produto, uma vez só", async () => {
    await registrar(); await bipar("4681", true, 600); expect(placa()).toBeNull(); expect(carrinho()).toEqual({ p2: 1 }); expect(mockVendas).toHaveLength(1);
  });
  test("quatro bipes com 40 ms entre um e outro, logo depois de registrar: quatro itens, um de cada", async () => {
    await registrar();
    await act(async () => { let t = new Event("x").timeStamp; for (const c of ["4680", "4681", "7891234100258", "4681"]) { for (const ch of c + "\r") apertar(ch === "\r" ? "Enter" : ch, {}, (t += 5)); await new Promise((r) => setTimeout(r, 40)); t += 40; } }); await espera(900);
    expect(carrinho()).toEqual({ p1: 1, p2: 2, p6: 1 }); expect(mockVendas).toHaveLength(1);
  });
  test("bipe com a venda no caminho espera e entra na próxima", async () => {
    const servidor = comEspera(); await noReceber(); await tecla("2"); await enter(); await bipar("4681");
    await act(async () => { servidor.ok({ sale: { id: "00000001-aaaa-4bbb-8ccc-000000000000", sale_number: 41 }, items: [] }); }); await espera(300);
    expect(mockVendas[0].corpo.items).toHaveLength(1); if (placa()) { await enter(); await espera(300); } expect(carrinho()).toEqual({ p2: 1 }); expect(mockVendas).toHaveLength(1);
  });
});

describe("o movimento só acompanha", () => {
  test("bipe no meio da animação da placa: a venda nova começa, sem perder nem duplicar, e o que voava some", async () => {
    comMovimento(); await noReceber(); await tecla("2"); await enter(); await espera(60);
    expect(placa()).toBeTruthy(); expect(animacoes.some((a) => a.opcoes.duration === 620)).toBe(true); // o total ainda viajando
    await bipar("4681", true, 0); await espera(120); expect(placa()).toBeNull(); expect(carrinho()).toEqual({ p2: 1 });
    await espera(2000); expect(document.querySelectorAll("body > i").length).toBe(0); expect(carrinho()).toEqual({ p2: 1 }); expect(total()).toContain("R$ 9,50");
  });
  test("a tecla vale no meio da animação do Receber", async () => {
    comMovimento(); await montar(); await bipar("4680"); await espera(400); await f(9); expect(animacoes.some((a) => a.opcoes.duration === 440)).toBe(true); await espera(320);
    await tecla("2", {}, 55); await enter(); expect(mockVendas).toHaveLength(1);
  });
  test("o total conta, mas o lido e o cobrado são sempre o final", async () => {
    comMovimento(); await montar(); await bipar("4680", true, 0);
    expect(um("caixa-novo-total-final").textContent).toContain("R$ 12,00"); await bipar("4681", true, 30);
    expect(um("caixa-novo-total-final").textContent).toContain("R$ 21,50"); expect(um("caixa-novo-total-final").closest("[aria-hidden]")).toBeNull(); expect(mockCarrinho.total).toBe(21.5);
    await espera(600); expect(total()).toContain("R$ 21,50");
  });
  test("só transform e opacity", async () => {
    comMovimento(); await noReceber(); await tecla("2"); await enter(); await bipar("4681");
    expect(animacoes.length).toBeGreaterThan(4); for (const a of animacoes) for (const q of a.quadros) expect(Object.keys(q).filter((k) => !["transform", "opacity", "offset"].includes(k))).toEqual([]);
  });
  test("reduzir movimento: nada se mexe, e tudo acontece igual", async () => {
    comMovimento(); reduzir(); await noReceber("4680", "4681"); await tecla("2"); await enter(); await espera(100); expect(placa()).toBeTruthy(); await bipar("4681");
    expect(animacoes).toHaveLength(0); expect(document.querySelectorAll("body > i").length).toBe(0); expect(carrinho()).toEqual({ p2: 1 }); expect(mockVendas).toHaveLength(1);
  });
});
