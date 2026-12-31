// ============================================================
// Receber pelo teclado (31/12/2026): a tela do Caixa de verdade, com o
// usePdvState, o carrinho e o passo Receber de verdade, no DOM. De mentira só
// a rede, a lista de produtos e o que não faz parte da venda.
//
// O que mais importa: nenhuma venda registra sem uma forma que alguém
// escolheu, e o leitor nunca abre o passo nem confirma. Nomes e valores
// inventados.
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
jest.mock("@/components/screens/pdv/CreditInstallmentModal", () => { const R = jest.requireActual("react"); return { CreditInstallmentModal: (p: any) => (p.visible ? R.createElement("div", { "data-testid": "janela-do-crediario" }) : null) }; });
jest.mock("@/components/screens/pdv/ComandaModals", () => ({ AdicionarAComandaModal: () => null, FecharComandaModal: () => null }));
jest.mock("@/components/screens/pdv/pedido/PedidoModal", () => ({ PedidoModal: () => null }));
jest.mock("@/components/screens/pdv/EntregaModal", () => { const R = jest.requireActual("react"); return { EntregaModal: (p: any) => (p.pedido ? R.createElement("div", { "data-testid": "janela-da-entrega" }) : null) }; });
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

let mockLigada = true;
jest.mock("@/utils/receberNoCaixa", () => { const real = jest.requireActual("@/utils/receberNoCaixa"); return Object.defineProperty({ ...real }, "PAGAMENTO_PELO_TECLADO", { enumerable: true, get: () => mockLigada }); });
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

jest.setTimeout(60000);
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  __zerarParaTestes(); esquecerVariacoes(); window.localStorage.clear(); window.sessionStorage.clear();
  jest.clearAllMocks(); mockVendas.length = 0; mockLigada = true;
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

const mexer = async (fn: () => void, ms = 100) => { await act(async () => { fn(); }); await espera(ms); };
/** O jsdom não anima: a janela só sai da página depois do fim da animação. */
const fimDaAnimacao = () => mexer(() => document.querySelectorAll("div").forEach((e) => e.dispatchEvent(new Event("animationend", { bubbles: true }))), 600);
const passo = () => um("pdv-receber");
const recado = () => um("pdv-receber-recado")?.textContent ?? null;
const total = () => um("pdv-receber-total")?.textContent ?? null;
const marcada = () => (document.querySelector('[data-testid^="receber-forma-"][aria-pressed="true"]') as any)?.getAttribute("data-testid").replace("receber-forma-", "") ?? null;
const nomesDasFormas = () => Array.from(document.querySelectorAll('[data-testid^="receber-forma-"]')).map((e) => e.textContent);
const barra = () => um("pdv-barra-de-teclas")?.textContent ?? null;
const noCarrinho = () => um("carrinho-pagamento")?.textContent ?? null;
const f9 = (ms?: number) => tecla("F9", { code: "F9" }, ms);
const alt = (n: number) => tecla(String(n), { altKey: true });
const forma = () => mockVendas.map((v) => v.corpo.payment_method);
/** Um item na venda e o respiro de quem está na frente da tela. */
const comItem = async (code = "4680") => { await montar(); await lancar(code); await espera(400); };
const noPasso = async () => { await comItem(); await enter(); await espera(350); expect(passo()).toBeTruthy(); };
const semRegistro = () => { expect(mockVendas).toHaveLength(0); expect(um("venda-concluida")).toBeNull(); };
const VALE = (saldo: number) => ({ vale: { id: "vale-1", codigo: "ABCD EFGH JKMN", situacao: "valendo", saldo, valor_inicial: saldo, vendido_em: "2026-11-02", vence_em: null, para_quem: null, exige_documento: false, pode_aceitar_vencido: true, avisos: { saldo_acaba_em_5s: false } }, pedido: null, aceitarVencido: false } as any);
const FORMAS = ["1Dinheiro", "2PIX", "3Débito", "4Crédito"];
const PASSO_BARRA = "1a4forma de pagamento·Enterconfirmar·Escvoltar à venda";

describe("A. o passo Receber", () => {
  test("Enter na busca vazia abre, sem nada marcado; número escolhe; Enter registra uma vez", async () => {
    await comItem(); expect(noCarrinho()).toBe("—"); await enter();
    expect(total()).toBe("Receber R$ 12,00"); expect(texto()).toContain("Como vai ser o pagamento?");
    expect(nomesDasFormas()).toEqual(FORMAS); expect(marcada()).toBeNull();
    expect(recado()).toBe("Aperte o número da forma de pagamento."); expect(busca()).toBeNull(); expect(barra()).toBe(PASSO_BARRA);
    expect(um("carrinho-qty-p1")).toBeTruthy(); // o carrinho continua ao lado
    await espera(350); await tecla("3");
    expect(marcada()).toBe("debito"); expect(recado()).toBe("Débito escolhido. Aperte Enter para registrar."); expect(noCarrinho()).toBe("Débito"); semRegistro();
    await enter(); expect(forma()).toEqual(["debito"]); expect(um("venda-concluida")).toBeTruthy(); expect(passo()).toBeNull();
  });
  test("F9, Ctrl+Enter e o botão abrem quando ninguém escolheu", async () => {
    await comItem();
    for (const abrir of [() => f9(), () => tecla("Enter", { ctrlKey: true, code: "Enter" }), () => clicar(porTexto("Finalizar venda") || porTexto("Finalizar vendaF9"))]) {
      await abrir(); expect(passo()).toBeTruthy(); expect(marcada()).toBeNull(); semRegistro();
      await tecla("Escape"); expect(passo()).toBeNull();
    }
  });
  test("já escolheu: Enter abre com ela marcada; F9, Ctrl+Enter e o botão registram direto", async () => {
    await comItem(); await alt(4); expect(noCarrinho()).toBe("Crédito");
    await enter(); expect(marcada()).toBe("cartao"); expect(recado()).toBe("Crédito escolhido. Aperte Enter para registrar.");
    await tecla("Escape"); expect(noCarrinho()).toBe("Crédito"); semRegistro();
    await f9(); expect(forma()).toEqual(["cartao"]);
    await enter(); await espera(600); await lancar("4680"); await espera(400); // a próxima venda
    expect(noCarrinho()).toBe("—"); await alt(1); await tecla("Enter", { ctrlKey: true, code: "Enter" }); expect(forma()).toEqual(["cartao", "dinheiro"]);
    await espera(300); await enter(); await espera(600); await lancar("4680"); await espera(400);
    await clicar(porTexto("PIXAlt+2") || porTexto("PIX")); expect(noCarrinho()).toBe("PIX");
    await clicar(porTexto("Finalizar venda") || porTexto("Finalizar vendaF9")); expect(forma()).toEqual(["cartao", "dinheiro", "pix"]);
  });
  test("Esc volta com tudo como estava", async () => {
    await comItem(); await alt(1); await enter(); await tecla("2"); expect(noCarrinho()).toBe("PIX");
    await tecla("Escape"); expect(noCarrinho()).toBe("Dinheiro"); expect(carrinho()).toEqual({ p1: 1 }); expect(naBusca()).toBe(true);
    await tecla("Escape"); await f9(); expect(forma()).toEqual(["dinheiro"]);
  });
  test("Esc sem escolha anterior volta sem nada marcado; o F9 pergunta de novo", async () => {
    await noPasso(); await tecla("2"); await tecla("Escape"); expect(noCarrinho()).toBe("—");
    await f9(); expect(passo()).toBeTruthy(); expect(marcada()).toBeNull(); semRegistro();
  });
  test("o clique também vale: a forma, voltar e, depois do clique, o Enter registra", async () => {
    await noPasso(); await tocar("pdv-receber-voltar"); expect(passo()).toBeNull();
    await espera(400); await enter(); await tocar("receber-forma-cartao"); expect(marcada()).toBe("cartao"); await espera(300);
    await enter(); expect(forma()).toEqual(["cartao"]);
  });
  test("Enter com o foco no botão da forma marcada registra; numa não marcada, é do botão", async () => {
    await noPasso(); await tecla("2"); um("receber-forma-debito").focus(); await enter(); semRegistro();
    um("receber-forma-pix").focus(); await enter(); expect(forma()).toEqual(["pix"]);
  });
  test("Enter sem forma: não registra, brilha em violeta e diz os números; o segundo brilha de novo", async () => {
    await noPasso(); await enter(); semRegistro();
    expect(recado()).toBe("Escolha a forma de pagamento: 1 a 4."); const luz = document.querySelectorAll('[data-testid="receber-brilho"]');
    expect(luz).toHaveLength(4); expect(luz[0].getAttribute("data-pv")).toBe("brilho");
    await enter(); expect(um("receber-brilho")).not.toBe(luz[0]); semRegistro();
    await tecla("2"); expect(um("receber-brilho")).toBeNull(); await enter(); expect(forma()).toEqual(["pix"]);
  });
  test("com crediário são cinco; com vale à venda ele sai da lista", async () => {
    mockConfig = { ...BASE, crediario_enabled: true }; await noPasso();
    expect(nomesDasFormas()).toEqual([...FORMAS, "5Crediário"]); expect(barra()).toContain("1a5"); await enter(); expect(recado()).toContain("1 a 5.");
    await tecla("6"); expect(marcada()).toBeNull(); await tecla("Escape");
    await mexer(() => mockCarrinho.adicionarVale({ valor: 50, paraQuem: null }), 500); await enter(); expect(nomesDasFormas()).toEqual(FORMAS);
  });
  test("Alt+número também escolhe; F6 volta para a busca; ↑ + e − não mexem no carrinho", async () => {
    await noPasso(); await alt(3); expect(marcada()).toBe("debito");
    await tecla("ArrowUp"); await tecla("+", { code: "NumpadAdd" }); await tecla("-", { code: "NumpadSubtract" }); await espera();
    expect(carrinho()).toEqual({ p1: 1 }); expect(passo()).toBeTruthy();
    await tecla("F6", { code: "F6" }); expect(passo()).toBeNull(); expect(naBusca()).toBe(true); expect(noCarrinho()).toBe("—");
  });
});

describe("A. o que já valia no Finalizar continua, na mesma ordem", () => {
  test("caixa fechado: escolhe, Enter abre a janela do caixa e nada registra", async () => {
    mockConfig = { ...BASE, caixa_enabled: true }; mockAberto = false; await noPasso(); await tecla("2"); await enter();
    expect(mockToast.error).toHaveBeenCalledWith("Abra o caixa antes de finalizar a venda"); expect(um("janela-do-caixa")).toBeTruthy(); semRegistro();
  });
  test("cliente obrigatório e crediário sem cliente: avisa, fica no passo, nada registra", async () => {
    mockConfig = { ...BASE, crediario_enabled: true }; await noPasso(); await tecla("5"); await enter();
    expect(mockToast.error).toHaveBeenCalledWith("Selecione um cliente para usar o crediário parcelado"); expect(marcada()).toBe("crediario"); semRegistro();
    await mexer(() => mockCarrinho.selectCustomer("c1", "Cliente Exemplo"), 400); await enter(); expect(um("janela-do-crediario")).toBeTruthy(); semRegistro();
  });
  test("cliente obrigatório: a frase de sempre", async () => {
    mockConfig = { ...BASE, require_customer: true }; await noPasso(); await tecla("2"); await enter();
    expect(mockToast.error).toHaveBeenCalledWith(expect.stringMatching(/^Selecione .*cliente.* antes de finalizar a venda$/i)); semRegistro();
  });
  test("dinheiro com troco: abre a janela; o mesmo Enter não passa dela; cancelar volta ao passo", async () => {
    mockConfig = { ...BASE, cash_tender_modal_enabled: true }; await noPasso(); await tecla("1"); await enter();
    expect(texto()).toContain("Troco a devolver"); semRegistro();
    await clicar(porTexto("Cancelar"), 300); await fimDaAnimacao(); expect(texto()).not.toContain("Troco a devolver"); expect(marcada()).toBe("dinheiro"); semRegistro();
    await enter(); await espera(300); const campo = Array.from(document.querySelectorAll("input")).pop() as HTMLInputElement;
    await act(async () => { campo.focus(); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(campo, "20,00"); campo.dispatchEvent(new Event("input", { bubbles: true })); }); await espera(300);
    await enter(); expect(forma()).toEqual(["dinheiro"]);
  });
  test("desconto acima de 50%: pergunta antes, sem registrar", async () => {
    await noPasso(); await tecla("Escape"); await mexer(() => { mockCarrinho.setDiscountType("%"); mockCarrinho.setDiscountValue("60"); }, 500);
    await alt(2); await enter(); await espera(350); await enter(); expect(mockCarrinho.confirmacaoDoDesconto.aberta).toBe(true); semRegistro();
  });
  test("frete sem endereço: pergunta a entrega antes", async () => {
    await noPasso(); await tecla("Escape"); await mexer(() => mockCarrinho.setFreteValor("10,00"), 500);
    await enter(); expect(total()).toBe("Receber R$ 22,00"); await espera(350); await tecla("2"); await enter(); expect(um("janela-da-entrega")).toBeTruthy(); semRegistro();
  });
  test("dividido: Enter não abre o passo; com uma parte mexida o F9 registra, como hoje", async () => {
    await comItem(); await alt(1); await clicar(porTexto("Dividir pagamento")); expect(mockCarrinho.splitMode).toBe(true);
    await enter(); expect(passo()).toBeNull(); semRegistro(); await f9(); expect(mockVendas).toHaveLength(1); expect(forma()).toEqual(["dinheiro"]);
  });
  test("dividido sem ninguém escolher forma: o F9 pergunta em vez de usar o PIX", async () => {
    await comItem(); await clicar(porTexto("Dividir pagamento")); await f9(); expect(passo()).toBeTruthy(); expect(mockCarrinho.splitMode).toBe(false); semRegistro();
  });
  test("dividir continua ao alcance de dentro do passo", async () => {
    await noPasso(); await clicar(porTexto("Dividir pagamento")); expect(passo()).toBeNull(); expect(mockCarrinho.splitMode).toBe(true); semRegistro();
  });
  test("vale em parte: cobra o que falta; vale que cobre tudo: não há forma, o F9 registra", async () => {
    await comItem(); await mexer(() => mockCarrinho.setValesLidos([VALE(5)]), 500); await enter(); expect(total()).toBe("Receber R$ 7,00"); await tecla("Escape");
    await mexer(() => mockCarrinho.setValesLidos([VALE(500)]), 500); await enter(); expect(passo()).toBeNull(); expect(barra()).toContain("F9finalizar"); semRegistro();
    await f9(); expect(mockVendas).toHaveLength(1);
  });
  test("o vale cobre tudo com o passo aberto: ele fecha", async () => {
    await noPasso(); await mexer(() => mockCarrinho.setValesLidos([VALE(500)]), 300); expect(passo()).toBeNull(); semRegistro();
  });
  test("erro do servidor e sem internet: uma chamada por Enter, com a forma escolhida; o passo fica", async () => {
    mockServidor = async () => { throw Object.assign(new Error("recusada"), { status: 400 }); };
    await noPasso(); await tecla("2"); await enter(); await espera(400); expect(mockVendas).toHaveLength(1);
    expect(um("venda-concluida")).toBeNull(); expect(marcada()).toBe("pix"); expect(carrinho()).toEqual({ p1: 1 });
    mockServidor = async () => { throw Object.assign(new Error("rede"), { isNetworkError: true, code: "network" }); };
    await enter(); await espera(400); expect(mockVendas).toHaveLength(2); expect(forma()).toEqual(["pix", "pix"]);
    expect(um("venda-concluida")).toBeNull(); expect(marcada()).toBe("pix"); expect(carrinho()).toEqual({ p1: 1 });
  });
});

describe("B. o Enter e a tecla segurada", () => {
  test("logo depois do lançamento não abre; depois do respiro, abre", async () => {
    await montar(); await digitar("4680"); await tecla("Enter", {}, 60); await tecla("Enter", {}, 60); expect(passo()).toBeNull();
    await espera(400); await enter(); expect(passo()).toBeTruthy();
  });
  test("clique na grade também conta como lançamento", async () => {
    await montar(); await clicar(Array.from(document.querySelectorAll('[aria-label],[role="button"],[tabindex="0"]')).filter((e) => (e.textContent || "").includes("Tomada dupla")).pop(), 30);
    await act(async () => { busca().focus(); }); await tecla("Enter", {}, 60); expect(passo()).toBeNull(); expect(carrinho()).toEqual({ p1: 1 });
  });
  test("no fim de uma rajada não abre, mesmo com o campo vazio", async () => {
    await comItem(); await act(async () => { apertar("9"); }); await tecla("Backspace", {}, 20); await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(busca(), ""); busca().dispatchEvent(new Event("input", { bubbles: true })); });
    await enter(); expect(passo()).toBeNull(); await espera(300); await enter(); expect(passo()).toBeTruthy();
  });
  test("segurado não abre nem confirma", async () => {
    await comItem(); await tecla("Enter", { repeat: true }); expect(passo()).toBeNull();
    await enter(); await espera(350); await tecla("2"); await tecla("Enter", { repeat: true }); semRegistro();
    await enter(); expect(mockVendas).toHaveLength(1);
  });
  test("número segurado não escolhe", async () => {
    await noPasso(); await act(async () => { apertar("2"); apertar("2", { repeat: true }); apertar("2", { repeat: true }); }); await espera(); expect(marcada()).toBeNull(); semRegistro();
  });
  test("nos primeiros 300 ms de aberto o Enter não confirma, mesmo com forma marcada", async () => {
    await comItem(); await alt(2); await tecla("Enter", {}, 50); expect(passo()).toBeTruthy(); await tecla("Enter", {}, 50); semRegistro();
    await espera(350); await enter(); expect(mockVendas).toHaveLength(1);
  });
  test("dois Enter rápidos: uma venda só", async () => {
    let soltar: any; mockServidor = () => new Promise((ok) => { soltar = () => ok({ sale: { id: "venda-1", items: [] } }); });
    await noPasso(); await tecla("2"); await act(async () => { apertar("Enter"); apertar("Enter"); }); await tecla("Enter", {}, 400); await enter();
    expect(mockVendas).toHaveLength(1); expect(barra()).toBe("");
    // Com a venda em voo, nada responde.
    await tecla("1"); await tecla("Escape"); await f9(); await alt(3); expect(marcada()).toBe("pix"); expect(passo()).toBeTruthy(); expect(mockVendas).toHaveLength(1);
    await act(async () => { soltar(); }); await espera(); expect(um("venda-concluida")).toBeTruthy(); expect(mockVendas).toHaveLength(1);
  });
  test("duas chamadas do Finalizar no mesmo instante: uma venda só", async () => {
    await comItem(); await alt(2); await act(async () => { mockCarrinho.finalizeSale(); mockCarrinho.finalizeSale(); }); await espera(400); expect(mockVendas).toHaveLength(1);
  });
  test("número e Enter quase juntos registram com a forma do número", async () => {
    await noPasso(); await tecla("4", {}, 60); await enter(); expect(forma()).toEqual(["cartao"]);
  });
  test("sem item, com texto ou com o selo, o Enter não abre", async () => {
    await montar(); await espera(400); await enter(); expect(passo()).toBeNull();
    await lancar("4680"); await digitar("xyz"); await espera(400); await enter(); expect(passo()).toBeNull(); await tecla("Escape");
    await digitar("3*"); await espera(500); await enter(); expect(passo()).toBeNull(); expect(selo()).toBe("3 ×"); expect(mensagem()).toBe("Falta o produto. Digite o código ou o nome.");
  });
  test("mudando um item, o Enter confirma o item e não abre", async () => {
    await comItem(); await tecla("ArrowUp"); await digitar("5"); await enter(); expect(carrinho()).toEqual({ p1: 5 }); expect(passo()).toBeNull();
    await espera(400); await enter(); expect(passo()).toBeTruthy(); expect(total()).toBe("Receber R$ 60,00");
  });
});

describe("B. o leitor", () => {
  const AVISO = "Bipou um produto na hora de receber: ele entrou na venda.";
  test("bipe com e sem Enter na venda: lança, não abre o passo", async () => {
    await montar(); for (const [c, e] of [["4680", true], ["4681", false], ["4680", true]] as const) { await bipar(c, e); expect(passo()).toBeNull(); }
    expect(carrinho()).toEqual({ p1: 2, p2: 1 }); semRegistro();
  });
  test("bipe com e sem Enter no passo: volta à venda, lança e avisa; número nenhum vira forma", async () => {
    for (const comEnter of [true, false]) {
      await noPasso(); await bipar("4681", comEnter);
      expect(passo()).toBeNull(); expect(carrinho()).toEqual({ p1: 1, p2: 1 }); expect(noCarrinho()).toBe("—"); expect(mockToast.info).toHaveBeenCalledWith(AVISO); expect(mockToast.info).toHaveBeenCalledTimes(1); semRegistro();
      await bipar("4681", comEnter); expect(mockToast.info).toHaveBeenCalledTimes(1); // o seguinte é um bipe comum
      await desmontar(); window.localStorage.clear(); __zerarParaTestes(); mockToast.info.mockClear();
    }
  });
  test("bipe com a forma já marcada no passo: não registra e a escolha feita ali não fica", async () => {
    await noPasso(); await tecla("2"); await bipar("4681"); expect(carrinho()).toEqual({ p1: 1, p2: 1 }); expect(noCarrinho()).toBe("—"); semRegistro();
  });
  test("código longo e código que a loja não tem: nada registra, nada vira forma", async () => {
    await noPasso(); await bipar("7891234567895"); expect(marcada()).toBeNull(); expect(mockToast.info).not.toHaveBeenCalledWith(AVISO); expect(mockToast.error).toHaveBeenCalled(); expect(carrinho()).toEqual({ p1: 1 }); semRegistro();
    await lancar("4681"); expect(mockToast.info).not.toHaveBeenCalledWith(AVISO);
  });
  test("bipe de produto com tamanho: abre a escolha, e o aviso só vem quando ele entra", async () => {
    await noPasso(); await bipar("4690"); await espera(); expect(passo()).toBeNull(); expect(um("variante-v2")).toBeTruthy(); expect(mockToast.info).not.toHaveBeenCalledWith(AVISO);
    await tocar("variante-v2"); expect(carrinho()).toEqual({ p1: 1, p3__v2: 1 }); expect(mockToast.info).toHaveBeenCalledWith(AVISO); semRegistro();
  });
  test("rajada de um a três números com Enter colado nunca escolhe nem registra", async () => {
    for (const c of ["2", "12", "123"]) {
      await noPasso(); await tecla("1"); await bipar(c); semRegistro(); expect(["dinheiro", null]).toContain(marcada());
      await desmontar(); window.localStorage.clear(); __zerarParaTestes();
    }
  });
  test("bipe com a venda em voo não registra de novo", async () => {
    mockServidor = () => new Promise(() => {}); await noPasso(); await tecla("2"); await enter(); await bipar("4681"); expect(mockVendas).toHaveLength(1); expect(mockToast.info).not.toHaveBeenCalledWith(AVISO);
  });
  test("bipe na venda concluída começa a próxima sem forma escolhida", async () => {
    await noPasso(); await tecla("2"); await enter(); expect(um("venda-concluida")).toBeTruthy(); await espera(300); await bipar("4681"); await espera(400);
    expect(carrinho()).toEqual({ p2: 1 }); expect(noCarrinho()).toBe("—"); expect(mockVendas).toHaveLength(1);
  });
});

describe("B. a escolha não passa para a venda seguinte", () => {
  test("venda nova, carrinho esvaziado e outra loja zeram", async () => {
    await comItem(); await alt(2); await enter(); await espera(350); await enter(); await espera(300); await enter(); await espera(600);
    await lancar("4680"); await espera(400); expect(noCarrinho()).toBe("—"); await f9(); expect(passo()).toBeTruthy(); expect(mockVendas).toHaveLength(1); await tecla("Escape");
    await alt(3); expect(noCarrinho()).toBe("Débito"); await mexer(() => mockCarrinho.removeItem("p1"), 700); await lancar("4681"); expect(noCarrinho()).toBe("—");
    await alt(3); mockLoja = "co-2"; await montar(); await lancar("4681"); expect(noCarrinho()).toBe("—");
  });
  test("produto a mais: a escolha do carrinho fica; a feita no passo cai", async () => {
    await comItem(); await alt(3); await lancar("4681"); expect(noCarrinho()).toBe("Débito");
    await desmontar(); window.localStorage.clear(); __zerarParaTestes();
    await noPasso(); await tecla("3"); await mexer(() => mockCarrinho.setQty("p1", 2), 300); expect(marcada()).toBeNull(); expect(total()).toBe("Receber R$ 24,00"); semRegistro();
  });
  test("a venda recuperada ao reabrir o Caixa pergunta a forma", async () => {
    await comItem(); await alt(3); await espera(600); await desmontar(); await montar(); expect(carrinho()).toEqual({ p1: 1 }); expect(noCarrinho()).toBe("—"); await f9(); expect(passo()).toBeTruthy(); semRegistro();
  });
});

describe("C. a barra de teclas", () => {
  test("cada momento mostra só o que vale", async () => {
    await montar(); expect(barra()).toMatch(/^3\*quantidade do próximo(·F3cliente)?$/);
    await digitar("tomada"); await espera(); expect(barra()).toBe("Entercolocar na venda·↑↓escolher na lista·Esclimpar"); expect(document.querySelectorAll('[data-testid="pdv-dica-da-busca"]')).toHaveLength(1);
    await enter(); await espera(400);
    expect(barra()).toMatch(/^3\*quantidade do próximo·Enterfinalizar·↑mexer num item·\+−um a mais, um a menos(·F3cliente)?·F7desconto$/);
    await tecla("ArrowUp"); expect(barra()).toBe("Enterconfirma·↑↓trocam de item·Deltira·Escvolta"); await tecla("Escape");
    await digitar("3*"); await espera(); expect(barra()).toMatch(/^Esclimpar/); expect(barra()).not.toContain("Enter"); await tecla("Escape");
    await espera(300); await enter(); expect(barra()).toBe(PASSO_BARRA); await espera(300); await tecla("2"); await enter();
    expect(barra()).toBe("Enternova venda·Ctrl+Pimprimir");
  });
  test("texto que não acha nada: sem as setas da lista", async () => {
    await montar(); await digitar("zzz"); await espera(); expect(barra()).toBe("Entercolocar na venda·Esclimpar");
  });
});

describe("sem mudança", () => {
  test("constante desligada: o Caixa de antes", async () => {
    mockLigada = false; await comItem(); expect(barra()).toBeNull(); expect(noCarrinho()).toBe("PIX");
    await enter(); expect(passo()).toBeNull(); semRegistro();
    await digitar("tom"); expect(um("pdv-dica-da-busca")).toBeTruthy(); await tecla("Escape");
    await f9(); expect(forma()).toEqual(["pix"]); expect(barra()).toBeNull();
  });
  test("no toque: PIX já marcado, sem barra, o botão registra direto", async () => {
    comMouse(false); mockLargo = false; await montar(); await mexer(() => mockCarrinho.addToCart(TOMADA), 500);
    expect(barra()).toBeNull(); expect(noCarrinho()).toBe("PIX");
    await act(async () => { busca().focus(); }); await enter(); expect(passo()).toBeNull();
    await clicar(porTexto("Finalizar venda")); expect(forma()).toEqual(["pix"]); expect(barra()).toBeNull();
  });
});
