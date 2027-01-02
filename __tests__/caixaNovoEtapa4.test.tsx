// ============================================================
// Caixa novo, etapa 4 (02/01/2027): os ajustes da venda registrada e o Caixa novo no
// celular e no tablet. A tela, o carrinho, os avisos e a tela final são os de verdade;
// de mentira só a rede (o mesmo molde de caixaNovoEtapa3). Nomes e valores inventados.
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
let mockIndicacao = false;
jest.mock("@/hooks/useMatconReferral", () => ({ useMatconReferral: () => ({ clear: jest.fn(), search: jest.fn(), results: [], active: mockIndicacao }) }));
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

let mockCopia: () => Promise<any> = async () => null;
jest.mock("@/lib/offline/respostasLocais", () => ({ ...jest.requireActual("@/lib/offline/respostasLocais"), bancoLocalPronto: () => mockCopia() }));
let mockLigada = true;
jest.mock("@/utils/receberNoCaixa", () => { const real = jest.requireActual("@/utils/receberNoCaixa"); return Object.defineProperty({ ...real }, "PAGAMENTO_PELO_TECLADO", { enumerable: true, get: () => mockLigada }); });
jest.mock("@/hooks/useCondicionalLiberada", () => ({ useCondicionalLiberada: () => true }));

import { corpoDoValor } from "@/components/screens/pdv/novo/Registrada";
import { useAlturaSemTeclado, useAreaVisivel } from "@/hooks/useAreaVisivel";
import { useCascaDoCaixaNovo } from "@/hooks/useCaixaNovo";
import CaixaScreen from "@/app/(tabs)/pdv";
import { __zerarParaTestes } from "@/utils/vendaGuardada";
import { esquecerVariacoes } from "@/utils/cacheDeVariacoes";
import { useToast } from "@/components/Toast";
import { ConviteNotaFiscal, DesenhoDoConvite, PASSOS_DA_NOTA, TEXTOS_DO_CONVITE } from "@/components/nfe55/ConviteNotaFiscal";
import { ConviteDaNota } from "@/components/screens/pdv/novo/ConviteDaNota";
import { avisoNaTelaNova } from "@/components/screens/pdv/novo/avisosDoApp";
import { rotuloDaVendaAnterior, __zerarParaTestes as zerarFaixasEscondidas } from "@/components/screens/pdv/novo/VendaAnterior";
import { __zerarFaixasParaTestes } from "@/stores/vendaAnterior";
import { mensagemDaFilaRecusada, mensagemDaVendaSemConexao } from "@/components/screens/pdv/vendaSemInternet";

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

const avisos = () => useToast.getState().toasts.map((t) => t.message);
const rede = (ligada: boolean) => mexer(() => { Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => ligada }); window.dispatchEvent(new Event(ligada ? "online" : "offline")); });
beforeEach(() => { useToast.setState({ toasts: [] }); zerarFaixasEscondidas(); __zerarFaixasParaTestes(); mockIndicacao = false; mockCopia = async () => null; });
afterEach(() => { delete (window.navigator as any).onLine; });
const registrar = async (...codigos: string[]) => { await noReceber(...codigos); await tecla("2"); await enter(); expect(placa()).toBeTruthy(); };
const SEM = "Sem internet, não registra vendas";

describe("ajustes da etapa 3", () => {
  test("a venda registrada não solta mais o aviso flutuante; os outros avisos continuam", async () => {
    await registrar(); expect(avisos()).toEqual([]); expect(placa().textContent).toContain("Venda registrada.");
    await mexer(() => useToast.getState().show("Outro aviso", "success")); expect(avisos()).toEqual(["Outro aviso"]);
  });
  test("na tela de antes o aviso continua", async () => {
    mockSandbox = false; await noReceber(); await tecla("2"); await enter(); expect(avisos()).toEqual(["Venda registrada!"]);
  });
  test("nome cortado: a dica do mouse traz o nome inteiro; nome que cabe não ganha dica", async () => {
    await montar(); const nome = um("produto-nome-p1"); expect(nome.textContent).toBe("Tomada dupla");
    const passar = () => mexer(() => { nome.dispatchEvent(new MouseEvent("mouseover", { bubbles: true })); });
    await passar(); expect(nome.title).toBe("");
    Object.defineProperty(nome, "scrollHeight", { configurable: true, value: 90 }); Object.defineProperty(nome, "clientHeight", { configurable: true, value: 52 });
    await mexer(() => { nome.dispatchEvent(new MouseEvent("mouseout", { bubbles: true, relatedTarget: document.body })); }); await passar(); expect(nome.title).toBe("Tomada dupla");
  });
  test("sem internet e sem a cópia da loja: o selo avisa antes de tentar, explica no toque, e some quando a internet volta", async () => {
    await comItem(); expect(um("caixa-novo-estado").textContent).not.toBe(SEM);
    await rede(false); expect(um("caixa-novo-estado").textContent).toBe(SEM); expect(mockVendas).toHaveLength(0);
    await tocar("caixa-novo-estado"); expect(um("caixa-novo-conexao").textContent).toBe("Este computador ainda não tem os dados da loja guardados, por isso não registra vendas sem internet. Os itens continuam aqui. Quando a internet voltar, é só finalizar.");
    await rede(true); expect(um("caixa-novo-estado").textContent).not.toBe(SEM); expect(carrinho()).toEqual({ p1: 1 });
  });
  test("no app para PC quem responde é a cópia da loja: com ela, o selo de hoje; sem ela ou sem resposta, o novo", async () => {
    mockNoPc = true; mockConexao = { tipo: "offline", vendasGuardadas: 0, operacoesGuardadas: 0, desde: null, enviadas: 0, total: 0, voltou: false };
    mockCopia = async () => ({}); await montar(); expect(um("caixa-novo-estado").textContent).toBe("Sem internet, pode vender"); await desmontar();
    mockCopia = async () => null; await montar(); expect(um("caixa-novo-estado").textContent).toBe(SEM); await desmontar();
    mockCopia = () => new Promise(() => {}); await montar(3600); expect(um("caixa-novo-estado").textContent).toBe(SEM);
  });
  test("tentou registrar sem internet: o aviso curto, e a venda inteira continua", async () => {
    mockServidor = async () => { throw SEM_REDE; }; await noReceber("4680", "4681"); await tecla("2"); await enter();
    expect(avisos()).toEqual(["Sem internet, a venda não foi registrada. Os itens continuam aqui."]); expect(carrinho()).toEqual({ p1: 1, p2: 1 }); expect(placa()).toBeNull();
  });
  test("prazo vencido não vira 'não foi registrada': a venda pode ter chegado", () => {
    const vencido = { isNetworkError: true, code: "timeout" };
    for (const m of [mensagemDaVendaSemConexao(vencido)!, mensagemDaFilaRecusada("SEM_COPIA", vencido), mensagemDaFilaRecusada("CONTA_DIFERENTE", SEM_REDE)]) expect(avisoNaTelaNova(m, "error")).toBe(m);
  });
  test("o aviso 'Finalizando a venda…' só empurra os itens depois de 1 segundo", async () => {
    const servidor = comEspera(); await noReceber(); await tecla("2"); await enter(); await espera(300);
    expect(um("carrinho-finalizando")).toBeNull(); expect(um("receber-registrar").textContent).toContain("…");
    await espera(900); expect(um("carrinho-finalizando")).toBeTruthy();
    await act(async () => { servidor.ok({ sale: { id: "00000001-aaaa-4bbb-8ccc-000000000000", sale_number: 41 }, items: [] }); }); await espera(300); expect(placa()).toBeTruthy();
  });
  test("'+ Quem indicou' é a pílula da casa, e abre a busca de hoje", async () => {
    mockIndicacao = true; await montar(); expect(um("indicadopor-abrir").textContent).toBe("+ Quem indicou"); await tocar("indicadopor-abrir"); expect(um("indicadopor-busca")).toBeTruthy();
  });
  test("faixa da venda anterior: número com ponto, sem o valor; sai com o primeiro item e não volta", async () => {
    mockServidor = async () => ({ sale: { id: "0000000a-aaaa-4bbb-8ccc-000000000000", sale_number: 23112 }, items: [] });
    await registrar(); await espera(300); await enter(); await espera(300);
    expect(um("faixa-venda-anterior").textContent).toContain("Venda nº 23.112 registrada"); expect(um("faixa-venda-anterior").textContent).not.toContain("R$"); expect(um("faixa-imprimir").textContent).toBe("Imprimir cupom");
    await lancar("4681"); await espera(300); expect(um("faixa-venda-anterior")).toBeNull();
    await mexer(() => mockCarrinho.removeItem("p2"), 400); expect(um("faixa-venda-anterior")).toBeNull();
  });
  test("o bipe na placa: a venda nova já nasce com um item, e a faixa fica", async () => {
    await registrar(); await espera(300); await bipar("4681"); await espera(400);
    expect(placa()).toBeNull(); expect(carrinho()).toEqual({ p2: 1 }); expect(um("faixa-venda-anterior")).toBeTruthy();
    await bipar("4680"); await espera(300); expect(um("faixa-venda-anterior")).toBeTruthy();
  });
  test("o rótulo: com número, nº e ponto de milhar; sem número, o código", () => { expect(["#23112", "#41", "#ABCD1234"].map(rotuloDaVendaAnterior)).toEqual(["nº 23.112", "nº 41", "#ABCD1234"]); });
});

describe("convite da nota fiscal na placa", () => {
  const por = (Desenho: any) => mexer(() => root.render(<DesenhoDoConvite.Provider value={Desenho}><ConviteNotaFiscal /></DesenhoDoConvite.Provider>));
  const ID = "convite-nota-fiscal";
  test("começa numa linha; 'Ver como' abre o bloco com os mesmos textos", async () => {
    await por(null); const deHoje = um(ID).textContent; await por(ConviteDaNota);
    expect(um(ID)).toBeNull(); expect(um(ID + "-fechado").textContent).toBe(TEXTOS_DO_CONVITE.titulo + "Ver como");
    await tocar(ID + "-ver"); expect(um(ID).textContent).toBe(deHoje); expect(deHoje).toContain(PASSOS_DA_NOTA[1][0]);
  });
  test("o x e 'Agora não' fazem o mesmo: o convite sai; 'Ligar' leva às Notas", async () => {
    await por(ConviteDaNota); expect(um(ID + "-fechar").getAttribute("aria-label")).toBe("Agora não"); await tocar(ID + "-fechar"); expect(host.textContent).toBe("");
    await desmontar(); await por(ConviteDaNota); await tocar(ID + "-ver"); await tocar(ID + "-ligar"); expect(require("expo-router").router.push).toHaveBeenCalledWith("/nfe?tab=nfce");
    await tocar(ID + "-agora-nao"); expect(host.textContent).toBe("");
  });
});

// ── Celular e tablet ──
describe("Caixa novo no celular", () => {
  const folha = () => um("caixa-novo-folha"); const aberta = () => folha().getAttribute("data-aberta") === "1";
  const resumo = () => um("caixa-novo-ver-venda").getAttribute("aria-label");
  const noCelular = async (mouse = false) => { mockLargo = false; comMouse(mouse); await montar(); };
  const produto = (nome: string) => clicar(Array.from(um("caixa-novo-produtos").querySelectorAll('[role="button"]')).find((e: any) => e.textContent.includes(nome)));
  const comVenda = async () => { await noCelular(); await produto("Tomada dupla"); await produto("Interruptor simples"); };
  const ponteiro = (tipo: string, alvo: EventTarget, y: number) => { const e: any = new MouseEvent(tipo, { bubbles: true, clientY: y }); e.pointerId = 1; alvo.dispatchEvent(e); };
  const arrastar = (alvo: Element, ate: number) => mexer(() => { ponteiro("pointerdown", alvo, 100); ponteiro("pointermove", window, 100 + ate / 2); ponteiro("pointermove", window, 100 + ate); ponteiro("pointerup", window, 100 + ate); }, 200);

  test("uma coluna: a venda fica embaixo, e tocar num produto só soma", async () => {
    await noCelular(); expect(nova()).toBe(true); expect(aberta()).toBe(false); expect(resumo()).toBe("R$ 0,00, Venda vazia"); expect(um("caixa-novo-receber").getAttribute("aria-disabled")).toBe("true");
    expect(um("caixa-novo-colunas").style.gridTemplateColumns).toBe("minmax(0,1fr)"); expect(naBusca()).toBe(false);
    await produto("Tomada dupla"); await produto("Tomada dupla"); await produto("Interruptor simples");
    expect(carrinho()).toEqual({ p1: 2, p2: 1 }); expect(aberta()).toBe(false); expect(resumo()).toBe("R$ 33,50, 3 itens, ver a venda");
  });
  test("Receber sobe a venda com o PIX marcado; Finalizar registra uma venda só", async () => {
    await comVenda(); await tocar("caixa-novo-receber"); expect(aberta()).toBe(true); expect(marcada()).toBe("pix"); expect(um("pdv-receber")).toBeNull();
    await act(async () => { um("caixa-novo-finalizar").click(); um("caixa-novo-finalizar").click(); }); await espera(900);
    expect(mockVendas.length).toBe(1); expect(placa()).toBeTruthy(); expect(folha()).toBeNull(); expect(placa().textContent).not.toContain("Enter"); expect(placa().querySelector("svg,Svg")).toBeTruthy();
  });
  test("a folha fecha com toque fora, com a alça e com o voltar, e a venda continua", async () => {
    await comVenda(); const endereco = window.location.href;
    for (const fechar of [() => tocar("caixa-novo-veu"), () => tocar("caixa-novo-alca"), () => mexer(() => window.history.back(), 300)]) {
      await tocar("caixa-novo-ver-venda", 300); expect(aberta()).toBe(true); await fechar(); await espera(200);
      expect(aberta()).toBe(false); expect(carrinho()).toEqual({ p1: 1, p2: 1 }); expect(window.location.href).toBe(endereco); expect(JSON.stringify(window.history.state)).not.toContain("venda-do-caixa");
    }
  });
  test("arrastar para baixo fecha; pouco, ou pelos itens, não; e quem arrasta no Limpar não limpa", async () => {
    await comVenda(); await tocar("caixa-novo-ver-venda", 300); const titulo = um("caixa-novo-venda").querySelector('[data-cx~="arrasta"]');
    await arrastar(um("caixa-novo-corpo"), 300); expect(aberta()).toBe(true);
    await arrastar(titulo, 8); expect(aberta()).toBe(true); expect(folha().style.transform).toBe("");
    await arrastar(um("caixa-novo-limpar"), 180); expect(aberta()).toBe(false); expect(carrinho()).toEqual({ p1: 1, p2: 1 });
  });
  test("limpar a venda baixa a folha", async () => {
    await comVenda(); await tocar("caixa-novo-ver-venda"); await tocar("caixa-novo-limpar"); if (mockCarrinho.cart.length) await tocar("caixa-novo-limpar");
    await espera(300); expect(carrinho()).toEqual({}); expect(aberta()).toBe(false);
  });
  test("com teclado de verdade: bipe, F9 e Esc fazem o mesmo de sempre, na folha", async () => {
    await noCelular(true); await bipar("4680"); await espera(300); expect(carrinho()).toEqual({ p1: 1 }); expect(aberta()).toBe(false);
    await f(9); await espera(300); expect(um("pdv-receber")).toBeTruthy(); expect(aberta()).toBe(true);
    await tecla("Escape"); await espera(300); expect(um("pdv-receber")).toBeNull(); expect(aberta()).toBe(false); expect(carrinho()).toEqual({ p1: 1 });
    await tocar("caixa-novo-receber", 400); expect(um("pdv-receber")).toBeTruthy(); await tecla("1"); await enter(); await espera(500); expect(mockVendas.length).toBe(1);
  });
  test("cliente chamado pela tecla sobe a folha", async () => {
    await noCelular(true); await bipar("4680"); await espera(300); await f(3); await espera(300); expect(aberta()).toBe(true);
  });
  test("nada some: câmera na busca, e no Mais a Troca, o Caixa de uma mão, o caixa e a tela de antes", async () => {
    mockConfig = { ...BASE, caixa_enabled: true, discount_enabled: true, coupons_enabled: true }; Object.defineProperty(window.navigator, "mediaDevices", { configurable: true, value: { getUserMedia: jest.fn() } }); await comVenda(); delete (window.navigator as any).mediaDevices;
    expect(um("caixa-camera-botao")).toBeTruthy(); expect(um("caixa-novo-no-topo").textContent).toBe("Caixa aberto");
    await tocar("caixa-novo-mais"); for (const id of ["mais-troca", "chave-uma-mao", "mais-tela-de-antes"]) expect(um(id)).toBeTruthy();
    expect(texto()).toContain("Troca ou devolução"); expect(texto()).toContain("Fechar caixa"); expect(texto()).toContain("Digitar código");
    await tocar("mais-troca"); expect(um("janela-da-troca")).toBeTruthy();
  });
  test("o Caixa de uma mão abre a tela dele, com a mesma venda", async () => {
    await comVenda(); await tocar("caixa-novo-mais"); await tocar("chave-uma-mao", 500); expect(folha()).toBeNull(); expect(nova()).toBe(false); expect(carrinho()).toEqual({ p1: 1, p2: 1 });
  });
  test("loja comum: no celular, a tela de hoje", async () => { mockSandbox = false; await noCelular(); expect(nova()).toBe(false); expect(um("caixa-usar-tela-nova")).toBeNull(); expect(folha()).toBeNull(); });
  test("volta à tela de antes e à nova sem perder a venda", async () => {
    await comVenda(); await tocar("caixa-novo-mais"); await tocar("mais-tela-de-antes"); expect(nova()).toBe(false);
    await tocar("caixa-usar-tela-nova"); expect(nova()).toBe(true); expect(carrinho()).toEqual({ p1: 1, p2: 1 });
  });
});

describe("o teclado da tela e a casca do tablet", () => {
  const Ver = ({ ver, usar }: { ver: (x: any) => void; usar: () => any }) => { ver(usar()); return null; };
  test("teclado aberto só conta com um campo em uso, e a altura da tela não encolhe no meio da digitação", async () => {
    const vv: any = new EventTarget(); Object.assign(vv, { height: window.innerHeight, offsetTop: 0, scale: 1 }); Object.defineProperty(window, "visualViewport", { configurable: true, value: vv });
    let visto: any; let altura = window.innerHeight; const desenhar = () => mexer(() => root.render(<><input data-testid="campo" /><Ver ver={(x) => { visto = x; }} usar={() => ({ ...useAreaVisivel(true), sem: useAlturaSemTeclado(true, 390, altura) })} /></>));
    const mudar = (h: number) => mexer(() => { vv.height = h; vv.dispatchEvent(new Event("resize")); });
    await desenhar(); await mudar(altura - 300); expect(visto.teclado).toBe(false);
    um("campo").focus(); await mudar(window.innerHeight - 301); expect(visto).toMatchObject({ teclado: true, topo: 0, altura: window.innerHeight - 301 });
    const cheia = altura; altura -= 301; await desenhar(); expect(visto.sem).toBe(cheia);
    await mudar(window.innerHeight - 60); expect(visto.teclado).toBe(false);
    vv.scale = 2; await mudar(window.innerHeight / 2); expect(visto.teclado).toBe(false);
    um("campo").blur(); await desenhar(); expect(visto.sem).toBe(altura); delete (window as any).visualViewport;
  });
  test("de 721 a 768 o Caixa novo usa o menu recolhido; fora dele, a casca de hoje", async () => {
    let visto: any; const ver = async (rota: string, largura: number) => { await mexer(() => root.render(<Ver ver={(x) => { visto = x; }} usar={() => useCascaDoCaixaNovo(rota, largura)} />), 20); return visto; };
    expect([await ver("/pdv", 720), await ver("/pdv", 721), await ver("/pdv", 768), await ver("/pdv", 769), await ver("/estoque", 768)]).toEqual([false, true, true, false, false]);
    mockSandbox = false; expect(await ver("/pdv", 768)).toBe(false); mockSandbox = true; window.localStorage.setItem("aura:caixa-tela-de-antes", "1"); await desmontar(); expect(await ver("/pdv", 768)).toBe(false);
  });
  test("o total da placa no celular: 50 px no comum, menor só quando não cabe", () => { expect(["R$ 89,00", "R$ 1.250,00", "R$ 12.250,00", "R$ 112.250,00"].map((t) => corpoDoValor(t, false, true))).toEqual([50, 42, 42, 36]); });
});
