// ============================================================
// Caixa de uma mão (31/12/2026): a tela do Caixa de verdade, com o usePdvState,
// o carrinho e as janelas de verdade. De mentira só a rede, a lista de produtos,
// a câmera e o que não faz parte da venda. Nomes e valores inventados.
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
let mockSegmento = "moda"; let mockSandbox: any = true; let mockConsolidado = false;
jest.mock("@/stores/auth", () => {
  const estado = () => ({ company: { id: "co-1", plan: "negocio", segment: mockSegmento, name: "Loja Exemplo", is_sandbox: mockSandbox }, consolidatedView: mockConsolidado, availableCompanies: [], user: { id: "u-1" }, token: "t", isDemo: false, companyLogo: null, trialEndsAt: null });
  const useAuthStore = Object.assign((sel?: (s: any) => any) => (typeof sel === "function" ? sel(estado()) : estado()), { getState: estado, setState: () => {}, subscribe: () => () => {} });
  return { useAuthStore };
});
const mockToast = { error: jest.fn(), success: jest.fn(), info: jest.fn(), warning: jest.fn() };
jest.mock("@/components/Toast", () => ({ toast: { error: (...a: any[]) => mockToast.error(...a), success: (...a: any[]) => mockToast.success(...a), info: (...a: any[]) => mockToast.info(...a), warning: jest.fn() } }));
// O carrinho de verdade, com a porta aberta para o teste pôr desconto, frete, crédito e vale.
let mockCarrinho: any; let mockSaldo = 0;
jest.mock("@/hooks/useCreditoDaCliente", () => ({ ...jest.requireActual("@/hooks/useCreditoDaCliente"), useCreditoDaCliente: () => ({ saldo: mockSaldo }) }));
jest.mock("@/hooks/useCart", () => { const real = jest.requireActual("@/hooks/useCart"); return { ...real, useCart: (...a: any[]) => (mockCarrinho = real.useCart(...a)) }; });
let mockConfig: any;
const mockVendas: { corpo: any; opcoes: any }[] = [];
let mockServidor: () => Promise<any>;
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => (o?.queryKey?.[0] === "pdv-settings" ? { data: { settings: mockConfig }, isLoading: false, error: null } : { data: undefined, isLoading: false }),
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
let mockLargo = false; let mockLargura = 390;
jest.mock("@/hooks/useViewport", () => ({ ...jest.requireActual("@/hooks/useViewport"), useViewport: () => ({ ...jest.requireActual("@/hooks/useViewport").computeViewport?.(mockLargo ? 1440 : 390), w: mockLargo ? 1440 : 390, width: mockLargo ? 1440 : mockLargura, wide: mockLargo, compact: !mockLargo, sm: !mockLargo, xxl: false }) }));
jest.mock("@/hooks/useCompanyProfile", () => ({ useCompanyProfile: () => ({}) }));
jest.mock("@/hooks/useMatconQuote", () => ({ useMatconQuote: () => ({}) }));
jest.mock("@/hooks/useMatconReferral", () => ({ useMatconReferral: () => ({ clear: jest.fn(), active: false }) }));
jest.mock("@/hooks/useOrcamentoNoCaixa", () => ({ useOrcamentoNoCaixa: () => {}, chaveDoOrcamento: () => null }));
jest.mock("@/hooks/useComandaNoCaixa", () => ({ useComandaNoCaixa: () => ({}) }));
jest.mock("@/components/screens/pdv/ComandasAbertasPanel", () => ({ useComandasAbertas: () => ({ comandas: [] }), ComandasAbertasPanel: () => null }));
jest.mock("@/components/screens/pdv/flyToCart", () => ({ flyToCart: jest.fn() }));
jest.mock("@/components/avisar-chegada/useFolhaAvisar", () => ({ useFolhaAvisar: () => ({ folha: null, abrir: null }) }));
jest.mock("@/components/QuickCustomerModal", () => ({ QuickCustomerModal: () => null }));
jest.mock("@/components/screens/pdv/TrocaModal", () => ({ TrocaModal: () => null }));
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

import CaixaScreen from "@/app/(tabs)/pdv";
import { __zerarParaTestes } from "@/utils/vendaGuardada";
import { esquecerVariacoes } from "@/utils/cacheDeVariacoes";
import { ehTamanhoConhecido } from "@/utils/ordemDeTamanhos";
import { UMA_MAO_LIBERADO, fotoDaPeca, umaMaoLiberada, partesDaPeca, precoDaLinha, problemaDaCamera, quantas } from "@/utils/caixaDeUmaMao";

const VALE = (saldo: number): any => ({ vale: { id: "vale-1", codigo: "ABCD", saldo }, pedido: null, aceitarVencido: false });
const TOQUE = "(hover: none) and (pointer: coarse)";
const CHAVE = "aura:caixa-de-uma-mao";
const prod = (id: string, name: string, price: number, extra: any = {}) => ({ id, name, price, stock: 5, unit: "un", barcode: "", category: "Roupas", code: "", cost: 0, minStock: 0, ...extra });
const VESTIDO = prod("p1", "Vestido midi linho", 189.9, { has_variants: true, variantBarcodes: ["789000000101"], variant_barcodes: ["789000000101"] });
const BOLSA = prod("p2", "Bolsa pequena", 99.9, { barcode: "789000000202" });
const SAIA = prod("p3", "Saia plissada", 129.9, { has_variants: true, barcode: "789000000303" });
const V = (id: string, tam: string, barcode: string | null, extra: any = {}) => ({ id, attributes: [{ attribute: "Tamanho", value: tam }], stock_qty: 3, price_override: null, is_active: true, barcode, ...extra });

// ── Câmera de mentira ──────────────────────────────────────────
let naFrente: string | null; let ligou: jest.Mock; let desligou: jest.Mock; let erroDaCamera: string | null;
function comCamera(tem = true) {
  (window as any).matchMedia = (q: string) => ({ matches: q === TOQUE, media: q, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {} });
  ligou = jest.fn(); desligou = jest.fn(); naFrente = null; erroDaCamera = null;
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, writable: true, value: tem ? { getUserMedia: async () => { if (erroDaCamera) throw Object.assign(new Error("x"), { name: erroDaCamera }); ligou(); return { getTracks: () => [{ stop: desligou }] }; } } : undefined });
  (window as any).BarcodeDetector = class { static async getSupportedFormats() { return ["qr_code", "ean_13", "code_128"]; } async detect() { return naFrente ? [{ rawValue: naFrente }] : []; } };
  const P = HTMLVideoElement.prototype as any;
  P.play = async () => {};
  for (const [k, v] of [["readyState", 4], ["videoWidth", 640], ["videoHeight", 480]] as const) Object.defineProperty(P, k, { configurable: true, get: () => v });
  (HTMLCanvasElement.prototype as any).getContext = () => ({ drawImage: () => {} });
}
const acesa = () => ligou.mock.calls.length - desligou.mock.calls.length;

let host: HTMLDivElement; let root: any;
const um = (id: string) => document.querySelector(`[data-testid="${id}"]`) as any;
const espera = (ms = 60) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const tocar = async (id: string, ms?: number) => { if (!um(id)) throw new Error("não está na tela: " + id); await act(async () => { um(id).click(); }); await espera(ms); };
const texto = () => document.body.textContent || "";
async function abrir({ ligada = true }: { ligada?: boolean } = {}) {
  if (ligada) window.localStorage.setItem(CHAVE, "1");
  await act(async () => { root.render(<CaixaScreen />); });
  await espera();
}
const ler = async (code: string) => { naFrente = code; await espera(120); naFrente = null; };
const escrever = (id: string, v: string) => act(async () => { const e = um(id); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(e, v); e.dispatchEvent(new Event("input", { bubbles: true })); });
const porTexto = (t: string) => Array.from(document.querySelectorAll("div")).filter((e) => e.textContent === t).pop() as any;
const clicarTexto = async (t: string) => { const e = porTexto(t); if (!e) throw new Error("não está na tela: " + t); await act(async () => { e.click(); }); await espera(); };
/** Confirma depois do tempo de um toque duplo. */
const confirmar = async () => { await espera(400); await tocar("uma-mao-confirmar", 120); };
const esconder = (v: boolean) => { Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (v ? "hidden" : "visible") }); document.dispatchEvent(new Event("visibilitychange")); };

const BASE = { caixa_enabled: false, require_customer: false, require_seller: false, cash_tender_modal_enabled: false };
beforeEach(() => {
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  __zerarParaTestes(); esquecerVariacoes(); window.localStorage.clear(); window.sessionStorage.clear();
  jest.clearAllMocks(); mockVendas.length = 0;
  mockSaldo = 0; mockSandbox = true; mockConsolidado = false; mockSegmento = "moda"; mockConfig = { ...BASE }; mockAberto = true; mockLargo = false; mockLargura = 390; mockProdutos = [VESTIDO, BOLSA, SAIA];
  mockServidor = async () => ({ sale: { id: "venda-1", items: [] } });
  mockVariantes.mockImplementation(async (_c: string, p: string) => ({ variants: p === "p1" ? [V("v1", "P", "789000000100"), V("v2", "M", "789000000101")] : [V("v3", "P", null), V("v4", "M", null)] }));
  mockScan.mockResolvedValue({ match: "none" });
  comCamera(); esconder(false);
  jest.spyOn(console, "warn").mockImplementation(() => {});
  host = document.createElement("div"); document.body.appendChild(host); root = createRoot(host);
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); delete (window as any).matchMedia; delete (window as any).BarcodeDetector; jest.restoreAllMocks(); });

describe("1. a chave", () => {
  test("nasce no Caixa de hoje; liga e desliga dentro do Caixa, e a escolha fica no aparelho", async () => {
    await abrir({ ligada: false });
    expect(um("caixa-de-uma-mao")).toBeNull();
    expect(um("chave-uma-mao").getAttribute("aria-checked")).toBe("false");
    await tocar("chave-uma-mao");
    expect(um("caixa-de-uma-mao")).toBeTruthy();
    expect(window.localStorage.getItem(CHAVE)).toBe("1");
    await act(async () => { root.unmount(); }); root = createRoot(host);
    await abrir({ ligada: false });
    expect(um("caixa-de-uma-mao")).toBeTruthy();
    await tocar("chave-uma-mao");
    expect(um("caixa-de-uma-mao")).toBeNull();
    expect(window.localStorage.getItem(CHAVE)).toBeNull();
  });
  test("no computador não aparece nada, nem com a escolha guardada, nem com a janela estreita", async () => {
    mockLargo = true; await abrir();
    expect(um("caixa-de-uma-mao")).toBeNull(); expect(um("chave-uma-mao")).toBeNull();
    await act(async () => { root.unmount(); }); root = createRoot(host);
    mockLargo = false; (window as any).matchMedia = () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} });
    await abrir();
    expect(um("caixa-de-uma-mao")).toBeNull(); expect(um("chave-uma-mao")).toBeNull();
    expect(ligou).not.toHaveBeenCalled();
  });
  test("sem onde guardar (aba anônima), funciona até fechar", async () => {
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("cheio"); });
    await abrir({ ligada: false }); await tocar("chave-uma-mao");
    expect(um("caixa-de-uma-mao")).toBeTruthy();
  });
});

describe("1b. a trava", () => {
  test("loja comum com a escolha guardada: nem o modo, nem a chave; o Caixa fica o de hoje", async () => {
    for (const v of [false, undefined, "true", 1]) {
      mockSandbox = v; await abrir();
      expect(um("caixa-de-uma-mao")).toBeNull(); expect(um("chave-uma-mao")).toBeNull(); expect(texto()).not.toContain("Uma mão");
      expect(um("pdv-busca")).toBeTruthy(); expect(ligou).not.toHaveBeenCalled();
      expect(window.localStorage.getItem(CHAVE)).toBe("1");
      await act(async () => { root.unmount(); }); root = createRoot(host);
    }
  });
  test("a trava nasce fechada; só a empresa de teste passa, e nunca no consolidado", () => {
    expect(UMA_MAO_LIBERADO).toBe(false);
    expect([umaMaoLiberada({ is_sandbox: true }), umaMaoLiberada({ is_sandbox: true }, true), umaMaoLiberada({}), umaMaoLiberada(null), umaMaoLiberada({}, false, true)]).toEqual([true, false, false, false, true]);
  });
  test("a chave é o botão 'Uma mão', ao lado de 'Vendedora', com nome inteiro e 48 px", async () => {
    await abrir({ ligada: false });
    const b = um("chave-uma-mao"); expect(b.textContent).toBe("Uma mão"); expect(b.getAttribute("aria-label")).toBe("Caixa de uma mão"); expect(b.getAttribute("role")).toBe("switch");
    expect(getComputedStyle(b).minHeight).toBe("48px");
    expect(b.previousElementSibling.textContent).toContain("Vendedora");
    // Em 360 px desce para depois do "Mais…", que não sai do lugar.
    await act(async () => { root.unmount(); }); root = createRoot(host); mockLargura = 360; await abrir({ ligada: false });
    expect(um("chave-uma-mao").previousElementSibling.textContent).toContain("Mais"); await tocar("chave-uma-mao"); expect(um("caixa-de-uma-mao")).toBeTruthy();
  });
});

describe("2. a tela", () => {
  test("lê a etiqueta do tamanho: a peça aparece com o tamanho e o preço, na ordem do desenho", async () => {
    await abrir();
    expect(um("uma-mao-camera-texto").textContent).toBe("Aponte para a etiqueta");
    expect(um("uma-mao-pix").getAttribute("aria-disabled")).toBe("true");
    await ler("789000000101");
    expect(um("uma-mao-peca").textContent).toBe("Vestido midi linhotamanho M · lido da etiquetaR$ 189,901 peçaVer e tirar");
    const tudo = um("caixa-de-uma-mao").textContent;
    const ordem = ["Caixa de uma mão", "Vestido midi linho", "Forma de pagamento", "Pix", "Cartão", "Dinheiro", "Mais uma peça", "Procurar pelo nome", "Abrir o Caixa completo"].map((t) => tudo.indexOf(t));
    expect(ordem.every((n) => n >= 0)).toBe(true); expect([...ordem].sort((a, b) => a - b)).toEqual(ordem);
    expect(mockToast.error).not.toHaveBeenCalled();
  });
});

describe("3. a venda é a mesma do Caixa", () => {
  async function noCaixaDeHoje(forma: string) {
    await abrir({ ligada: false });
    await act(async () => { um("pdv-busca").focus(); }); await escrever("pdv-busca", "789000000101");
    await act(async () => { um("pdv-busca").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); }); await espera(120);
    if (um("variante-v2")) await tocar("variante-v2");
    await escrever("pdv-busca", "789000000202");
    await act(async () => { um("pdv-busca").dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })); }); await espera(120);
    await clicarTexto(forma);
    await clicarTexto("Finalizar venda"); await espera(120);
  }
  async function deUmaMao(botoes: string[]) {
    await abrir();
    await ler("789000000101"); await tocar("uma-mao-mais"); await ler("789000000202");
    for (const b of botoes) await tocar(b);
    await confirmar();
  }
  for (const [forma, botoes] of [["PIX", ["uma-mao-pix"]], ["Dinheiro", ["uma-mao-dinheiro"]], ["Débito", ["uma-mao-cartao", "uma-mao-debito"]], ["Crédito", ["uma-mao-cartao", "uma-mao-credito"]]] as [string, string[]][]) {
    test(`${forma}: o mesmo corpo do Caixa de hoje, e a mesma tela no fim`, async () => {
      await noCaixaDeHoje(forma);
      expect(mockVendas).toHaveLength(1);
      expect(um("venda-concluida")).toBeTruthy(); expect(um("venda-concluida").getAttribute("data-camera")).toBe("false");
      await act(async () => { root.unmount(); }); root = createRoot(host);
      __zerarParaTestes(); window.sessionStorage.clear(); window.localStorage.clear();
      await deUmaMao(botoes);
      expect(mockVendas).toHaveLength(2);
      const [hoje, uma] = mockVendas;
      expect(uma.corpo.items).toHaveLength(2);
      expect(uma.corpo).toEqual(hoje.corpo);
      expect(Object.keys(uma.opcoes)).toEqual(Object.keys(hoje.opcoes));
      expect(uma.opcoes.idempotencyKey).not.toBe(hoje.opcoes.idempotencyKey);
      expect(um("venda-concluida").textContent).toBe("total 289.8"); expect(um("venda-concluida").getAttribute("data-camera")).toBe("true");
      // A próxima venda volta para o Caixa de uma mão, com a câmera ligada.
      await tocar("venda-concluida");
      expect(um("caixa-de-uma-mao")).toBeTruthy(); expect(acesa()).toBe(1);
    });
  }
  test("caixa fechado: diz, abre a janela de sempre e não vende", async () => {
    mockConfig = { ...BASE, caixa_enabled: true }; mockAberto = false;
    await abrir(); await ler("789000000202");
    expect(um("uma-mao-caixa-fechado").textContent).toContain("O caixa está fechado. Abra para vender.");
    await tocar("uma-mao-pix");
    expect(um("janela-do-caixa")).toBeTruthy(); expect(um("uma-mao-folha-pagar")).toBeNull();
    expect(mockVendas).toHaveLength(0);
  });
  test("a venda não foi aceita: o recado de sempre e a peça continua", async () => {
    mockServidor = async () => { throw Object.assign(new Error("Sem saldo"), { status: 409, data: { error: "Sem saldo" } }); };
    await abrir(); await ler("789000000202"); await tocar("uma-mao-pix"); await confirmar();
    expect(mockToast.error).toHaveBeenCalled(); expect(um("venda-concluida")).toBeNull();
    expect(um("uma-mao-peca").textContent).toContain("Bolsa pequena");
  });
  test("sem internet: a peça fica, e tentar de novo manda a mesma venda com a mesma chave", async () => {
    mockServidor = async () => { throw { status: 0, isNetworkError: true, code: "network", message: "Sem conexão." }; };
    await abrir(); await ler("789000000202"); await tocar("uma-mao-pix"); await confirmar();
    expect(um("venda-concluida")).toBeNull(); expect(mockToast.error).toHaveBeenCalled();
    expect(um("uma-mao-peca").textContent).toContain("Bolsa pequena");
    mockServidor = async () => ({ sale: { id: "venda-1", items: [] } });
    await tocar("uma-mao-pix"); await confirmar();
    expect(um("venda-concluida")).toBeTruthy();
    const [primeira, ultima] = [mockVendas[0], mockVendas[mockVendas.length - 1]];
    expect(ultima.corpo).toEqual(primeira.corpo); expect(ultima.opcoes.idempotencyKey).toBe(primeira.opcoes.idempotencyKey);
  });
  test("peça reservada: a pergunta é a do Caixa", async () => {
    mockProdutos = [prod("p2", "Bolsa pequena", 99.9, { barcode: "789000000202", stock: 1, linkReservedQty: 1 })];
    await abrir(); await ler("789000000202");
    expect(um("aviso-reserva")).toBeTruthy(); expect(um("uma-mao-ver")).toBeNull();
    await tocar("aviso-reserva-vender");
    expect(um("uma-mao-peca").textContent).toContain("Bolsa pequenalido da etiqueta");
  });
});

describe("4. nada é vendido com um toque", () => {
  test("Pix mostra o total e espera a confirmação; toque duplo não confirma", async () => {
    await abrir(); await ler("789000000202");
    await tocar("uma-mao-pix", 10);
    expect(um("uma-mao-folha-pagar").textContent).toContain("Receber no Pix"); expect(um("uma-mao-a-receber").textContent).toBe("R$ 99,90");
    await tocar("uma-mao-confirmar");
    expect(mockVendas).toHaveLength(0); expect(um("uma-mao-folha-pagar")).toBeTruthy();
    await espera(400);
    // Dois toques juntos em Confirmar: uma venda só.
    await act(async () => { const b = um("uma-mao-confirmar"); b.click(); b.click(); }); await espera(120);
    expect(mockVendas).toHaveLength(1);
  });
  test("Cartão pergunta débito ou crédito; Voltar não vende e devolve a forma de antes", async () => {
    await abrir(); await ler("789000000202");
    await tocar("uma-mao-cartao");
    expect(um("uma-mao-folha-cartao").textContent).toBe("Débito ou crédito?DébitoCréditoVoltar");
    await tocar("uma-mao-credito"); expect(texto()).toContain("Receber no crédito");
    await tocar("uma-mao-pagar-voltar");
    expect(um("uma-mao-folha-pagar")).toBeNull(); expect(mockVendas).toHaveLength(0);
    await tocar("uma-mao-dinheiro"); expect(texto()).toContain("Receber em dinheiro"); await confirmar();
    expect(mockVendas[0].corpo.payment_method).toBe("dinheiro");
  });
  test("dinheiro com troco: a janela do troco do Caixa é a confirmação", async () => {
    mockConfig = { ...BASE, cash_tender_modal_enabled: true };
    await abrir(); await ler("789000000202"); await tocar("uma-mao-dinheiro", 450);
    expect(texto()).toContain("Troco · Pagamento em Dinheiro"); expect(um("uma-mao-folha-pagar")).toBeNull();
    expect(mockVendas).toHaveLength(0);
    await clicarTexto("Confirmar venda"); await espera(120);
    expect(mockVendas).toHaveLength(1); expect(um("venda-concluida")).toBeTruthy();
  });
});

describe("5. várias peças", () => {
  test("mostra a última, quantas são e o total; dá para ver e tirar", async () => {
    await abrir(); await ler("789000000101"); await tocar("uma-mao-mais"); await ler("789000000202"); await tocar("uma-mao-mais"); await ler("789000000202");
    expect(um("uma-mao-ultima").textContent).toBe("Bolsa pequenalido da etiqueta · 2 × R$ 99,90");
    expect(um("uma-mao-total").textContent).toBe("Total de 3 peças"); expect(um("uma-mao-grande").textContent).toBe("R$ 389,70");
    await tocar("uma-mao-ver");
    expect(um("uma-mao-folha-pecas").textContent).toContain("Vestido midi linhotamanho M · R$ 189,90Tirar");
    await tocar("uma-mao-tirar-p2"); expect(um("uma-mao-linha-p2").textContent).toBe("Bolsa pequenaR$ 99,90Tirar");
    await tocar("uma-mao-tirar-p2"); expect(um("uma-mao-linha-p2")).toBeNull();
    await tocar("uma-mao-pecas-voltar");
    expect(um("uma-mao-peca").textContent).toContain("Vestido midi linho"); expect(um("uma-mao-total").textContent).toBe("1 peça");
  });
});

describe("5b. o número grande é o que se cobra", () => {
  const dinheiro = (t: string) => Number(t.replace(/[^\d,]/g, "").replace(",", "."));
  const mexer = async (fn: () => void) => { await act(async () => { fn(); }); await espera(); };
  /** O grande = o da folha = o que o carrinho cobra = o que o corpo da venda soma. */
  async function confere(esperado: number, abatido = 0) {
    expect(dinheiro(um("uma-mao-grande").textContent)).toBeCloseTo(esperado, 2);
    await tocar("uma-mao-pix"); expect(um("uma-mao-a-receber").textContent).toBe(um("uma-mao-grande").textContent);
    expect(mockCarrinho.aPagar).toBeCloseTo(esperado, 2);
    await confirmar();
    const c = mockVendas[0].corpo;
    const soma = c.items.reduce((t: number, i: any) => t + i.unit_price * i.quantity, 0) + (c.delivery_fee || c.frete || 0);
    return { c, soma: Math.round((soma - abatido) * 100) / 100 };
  }
  test("uma peça: o preço dela", async () => {
    await abrir(); await ler("789000000202"); expect(um("uma-mao-extras")).toBeNull();
    expect((await confere(99.9)).soma).toBe(99.9);
  });
  test("várias: o total, com a última peça e o preço dela em linha pequena", async () => {
    await abrir(); await ler("789000000101"); await tocar("uma-mao-mais"); await ler("789000000202");
    expect(um("uma-mao-ultima").textContent).toBe("Bolsa pequenalido da etiqueta · R$ 99,90");
    expect((await confere(289.8)).soma).toBe(289.8);
  });
  test("desconto: o grande já vem com ele, e o texto diz o que mudou", async () => {
    await abrir(); await ler("789000000202"); await mexer(() => { mockCarrinho.setDiscountType("R$"); mockCarrinho.setDiscountValue("10"); });
    expect(um("uma-mao-extras").textContent).toBe("Preço de R$ 99,90 · Desconto de R$ 10,00");
    const { c, soma } = await confere(89.9, 10); expect(soma).toBe(89.9); expect(c).toMatchObject({ discount_type: "fixed", discount_value: 10 });
  });
  test("vale: o grande é o que falta; o vale inteiro deixa zero, sem janela de troco", async () => {
    mockConfig = { ...BASE, cash_tender_modal_enabled: true };
    await abrir(); await ler("789000000101"); await tocar("uma-mao-mais"); await ler("789000000202");
    await mexer(() => mockCarrinho.setValesLidos([VALE(50)]));
    expect(um("uma-mao-grande").textContent).toBe("R$ 239,80"); expect(um("uma-mao-extras").textContent).toBe("Pago com vale: R$ 50,00");
    await tocar("uma-mao-ver"); expect(um("uma-mao-pecas-total").textContent).toBe("2 peças · R$ 239,80"); await tocar("uma-mao-pecas-voltar");
    await tocar("uma-mao-pix"); expect(um("uma-mao-a-receber").textContent).toBe("R$ 239,80"); await tocar("uma-mao-pagar-voltar");
    await mexer(() => mockCarrinho.setValesLidos([VALE(500)]));
    expect(um("uma-mao-grande").textContent).toBe("R$ 0,00");
    await tocar("uma-mao-dinheiro"); expect(um("uma-mao-a-receber").textContent).toBe("R$ 0,00"); expect(texto()).not.toContain("Troco ·");
  });
  test("crédito e frete", async () => {
    mockSaldo = 20;
    await abrir(); await ler("789000000202");
    await mexer(() => mockCarrinho.selectCustomer("c1", "Lívia Exemplo")); await mexer(() => { mockCarrinho.setCreditoPedido(20); mockCarrinho.setFreteValor("15"); });
    expect(um("uma-mao-grande").textContent).toBe("R$ 94,90");
    expect(um("uma-mao-extras").textContent).toContain("Crédito de R$ 20,00"); expect(um("uma-mao-extras").textContent).toContain("Cliente: Lívia Exemplo");
    await tocar("uma-mao-pix"); expect(um("uma-mao-a-receber").textContent).toBe("R$ 94,90");
  });
  describe("dois preços", () => {
    beforeEach(() => { mockConfig = { ...BASE, matcon_enabled: true, card_price_enabled: true, card_price_pct: 10 }; });
    const cobraIgual = async () => {
      const [aVista, cartao] = um("uma-mao-dois-precos").textContent.match(/R\$\s[\d.,]+/g);
      await tocar("uma-mao-dinheiro"); expect(um("uma-mao-a-receber").textContent).toBe(aVista); await tocar("uma-mao-pagar-voltar");
      await tocar("uma-mao-pix"); expect(um("uma-mao-a-receber").textContent).toBe(aVista); await tocar("uma-mao-pagar-voltar");
      for (const f of ["uma-mao-debito", "uma-mao-credito"]) { await tocar("uma-mao-cartao"); await tocar(f); expect(um("uma-mao-a-receber").textContent).toBe(cartao); await tocar("uma-mao-pagar-voltar"); }
      return [aVista, cartao];
    };
    test("mostra os dois, sem um número único, e cada forma cobra o seu", async () => {
      await abrir(); await ler("789000000202"); expect(um("uma-mao-grande")).toBeNull();
      expect(await cobraIgual()).toEqual(["R$ 99,90", "R$ 109,90"]);
      await tocar("uma-mao-mais"); await ler("789000000202"); expect(um("uma-mao-grande")).toBeNull();
      expect(um("uma-mao-ultima").textContent.replace(/\u00a0/g, " ")).toContain("2 × R$ 99,90 · cartão R$ 109,90"); await cobraIgual();
    });
    test("com desconto em %, vale e crédito, continuam certos", async () => {
      mockSaldo = 20;
      await abrir(); await ler("789000000202");
      await mexer(() => { mockCarrinho.setDiscountType("%"); mockCarrinho.setDiscountValue("10"); });
      expect(await cobraIgual()).toEqual(["R$ 89,91", "R$ 98,91"]); expect(um("uma-mao-extras").textContent).toContain("Com desconto");
      await mexer(() => mockCarrinho.selectCustomer("c1", "Lívia Exemplo")); await mexer(() => { mockCarrinho.setCreditoPedido(20); mockCarrinho.setValesLidos([VALE(72)]); });
      expect(await cobraIgual()).toEqual(["R$ 0,00", "R$ 6,91"]);
    });
  });
});

describe("5c. foto e ícones", () => {
  test("foto do produto; que não carrega some; sem foto, nada no lugar", async () => {
    mockProdutos = [{ ...BOLSA, image_url: "https://exemplo.invalid/bolsa.jpg" }, VESTIDO];
    await abrir(); await ler("789000000202");
    expect(um("uma-mao-foto").getAttribute("src")).toBe("https://exemplo.invalid/bolsa.jpg"); expect(um("uma-mao-foto").getAttribute("alt")).toBe("");
    await act(async () => { um("uma-mao-foto").dispatchEvent(new Event("error")); }); expect(um("uma-mao-foto")).toBeNull();
    await tocar("uma-mao-mais"); await ler("789000000101"); expect(um("uma-mao-foto")).toBeNull();
  });
  test("a do tamanho ou da cor vem antes da do produto", async () => {
    mockProdutos = [{ ...VESTIDO, image_url: "https://exemplo.invalid/pai.jpg" }];
    mockVariantes.mockResolvedValue({ variants: [V("v1", "P", "789000000100"), V("v2", "M", "789000000101", { image_url: "https://exemplo.invalid/azul.jpg" })] });
    await abrir(); await ler("789000000101"); expect(um("uma-mao-foto").getAttribute("src")).toBe("https://exemplo.invalid/azul.jpg");
    expect(fotoDaPeca("p1__v1", mockProdutos, "co-1")).toBe("https://exemplo.invalid/pai.jpg");
    expect(fotoDaPeca("p1__v2~c2", mockProdutos, "co-1")).toBe("https://exemplo.invalid/azul.jpg");
    expect(fotoDaPeca("sem-cadastro-1", mockProdutos, "co-1")).toBeNull();
  });
  test("Pix, Cartão e Dinheiro com os ícones do Caixa", async () => {
    await abrir();
    expect(["pix", "cartao", "dinheiro"].map((f) => um("uma-mao-" + f).querySelector("[data-icone]").getAttribute("data-icone"))).toEqual(["dollar", "receipt", "wallet"]);
  });
});

describe("6. digitar o valor", () => {
  test("só com a chave da loja em `true`", async () => {
    for (const v of [undefined, false, "true"]) { mockConfig = { ...BASE, venda_sem_cadastro: v }; await abrir(); expect(um("uma-mao-digitar")).toBeNull(); await act(async () => { root.unmount(); }); root = createRoot(host); }
    mockConfig = { ...BASE, venda_sem_cadastro: true }; await abrir();
    await tocar("uma-mao-digitar"); await escrever("sem-cadastro-valor", "45,5"); await tocar("sem-cadastro-adicionar");
    expect(um("uma-mao-peca").textContent).toContain("Sem descriçãovalor digitadoR$ 45,50");
    await tocar("uma-mao-pix"); await confirmar();
    expect(mockVendas[0].corpo.items).toEqual([{ sem_cadastro: true, name: null, quantity: 1, unit_price: 45.5 }]);
  });
});

describe("7. quando a leitura não resolve", () => {
  test("etiqueta que não existe: uma frase, a busca pelo nome, e nenhum aviso repetido", async () => {
    await abrir(); await ler("000111222333");
    expect(um("uma-mao-problema").textContent).toBe("Não achei esta etiqueta: procure pelo nome.Procurar pelo nomeTentar de novo");
    expect(mockToast.error).not.toHaveBeenCalled(); expect(acesa()).toBe(0);
    await tocar("uma-mao-problema-procurar"); await escrever("uma-mao-busca-campo", "bolsa"); await espera(400);
    await tocar("uma-mao-achado-p2");
    expect(um("uma-mao-busca")).toBeNull(); expect(um("uma-mao-problema")).toBeNull();
    expect(um("uma-mao-peca").textContent).toBe("Bolsa pequenaR$ 99,901 peçaVer e tirar");
  });
  test("sem conexão: o recado é outro", async () => {
    mockScan.mockRejectedValue({ status: 0, isNetworkError: true, code: "network", message: "x" });
    await abrir(); await ler("000111222333");
    expect(um("uma-mao-problema").textContent).toContain("Sem conexão para consultar esta etiqueta");
  });
  test("câmera negada: diz o que fazer; tentar de novo religa", async () => {
    erroDaCamera = "NotAllowedError"; await abrir();
    expect(um("uma-mao-problema").textContent).toContain("A câmera está bloqueada: libere nas configurações do navegador ou procure pelo nome.");
    erroDaCamera = null; await tocar("uma-mao-tentar"); expect(acesa()).toBe(1); expect(um("uma-mao-problema")).toBeNull();
  });
  test("aparelho sem câmera: sem o quadro preto, e 'Mais uma peça' abre a busca", async () => {
    comCamera(false); await abrir();
    expect(um("uma-mao-camera")).toBeNull(); expect(um("uma-mao-problema").textContent).toBe("Este aparelho está sem câmera: procure pelo nome.Procurar pelo nome");
    await tocar("uma-mao-mais"); expect(um("uma-mao-busca")).toBeTruthy();
  });
  test("tamanhos sem etiqueta própria: abre a escolha de tamanho de sempre", async () => {
    await abrir(); await ler("789000000303");
    expect(um("variante-v4")).toBeTruthy(); expect(um("uma-mao-ver")).toBeNull();
    await tocar("variante-v4");
    expect(um("uma-mao-peca").textContent).toContain("Saia plissadatamanho M · lido da etiqueta");
  });
  test("a mesma etiqueta em dois tamanhos: ninguém escolhe pela pessoa", async () => {
    mockVariantes.mockResolvedValue({ variants: [V("v1", "P", "789000000101"), V("v2", "M", "789000000101")] });
    await abrir(); await ler("789000000101");
    expect(um("variante-v1")).toBeTruthy(); expect(um("uma-mao-ver")).toBeNull();
  });
});

describe("8. o que o modo não tem", () => {
  test("Abrir o Caixa completo leva o carrinho; depois da venda, volta o modo escolhido", async () => {
    await abrir(); await ler("789000000202"); await tocar("uma-mao-completo");
    expect(um("caixa-de-uma-mao")).toBeNull(); expect(texto()).toContain("Bolsa pequena"); expect(texto()).toContain("Finalizar venda");
    expect(window.localStorage.getItem(CHAVE)).toBe("1");
    await clicarTexto("PIX"); await clicarTexto("Finalizar venda"); await espera(120);
    expect(mockVendas).toHaveLength(1);
    await tocar("venda-concluida"); expect(um("caixa-de-uma-mao")).toBeTruthy();
  });
  test("a chave traz de volta, com o carrinho", async () => {
    await abrir(); await ler("789000000202"); await tocar("uma-mao-completo"); await tocar("chave-uma-mao");
    expect(um("uma-mao-peca").textContent).toContain("Bolsa pequena");
  });
  test("pagamento dividido: fica no Caixa completo, sem a chave", async () => {
    await abrir(); await ler("789000000202"); await tocar("uma-mao-completo");
    await clicarTexto("Dividir pagamento");
    expect(um("chave-uma-mao")).toBeNull(); expect(um("caixa-de-uma-mao")).toBeNull();
  });
  test("a loja exige cliente: diz o que falta e leva ao Caixa completo", async () => {
    mockConfig = { ...BASE, require_customer: true };
    await abrir(); await ler("789000000202"); await tocar("uma-mao-pix");
    expect(um("uma-mao-folha-pagar")).toBeNull(); expect(mockToast.error).toHaveBeenCalledWith("Cliente obrigatório. Resolva no Caixa completo.");
    await tocar("uma-mao-pendencia-completo"); expect(um("caixa-de-uma-mao")).toBeNull();
  });
});

describe("9 e 10. a câmera", () => {
  test("a mesma etiqueta parada na frente entra uma vez só", async () => {
    await abrir(); naFrente = "789000000202"; await espera(600);
    expect(um("uma-mao-total").textContent).toBe("1 peça"); expect(acesa()).toBe(0);
  });
  test("desliga ao bloquear o celular e volta sozinha; desliga ao sair da tela", async () => {
    await abrir(); expect(acesa()).toBe(1);
    // Na hora, sem esperar a tela se redesenhar.
    act(() => { esconder(true); expect(acesa()).toBe(0); });
    await espera(); expect(acesa()).toBe(0);
    await act(async () => { esconder(false); }); await espera(); expect(acesa()).toBe(1);
    await act(async () => { root.unmount(); }); root = createRoot(host);
    expect(acesa()).toBe(0);
  });
  test("desliga durante o pagamento e com qualquer janela, e volta se era para ler", async () => {
    mockConfig = { ...BASE, venda_sem_cadastro: true };
    await abrir(); await ler("789000000202"); await tocar("uma-mao-mais"); expect(acesa()).toBe(1);
    for (const [abre, fecha] of [["uma-mao-pix", "uma-mao-pagar-voltar"], ["uma-mao-cartao", "uma-mao-cartao-voltar"], ["uma-mao-ver", "uma-mao-pecas-voltar"], ["uma-mao-digitar", "sem-cadastro-fechar"], ["uma-mao-procurar", "uma-mao-busca-voltar"]]) {
      await tocar(abre); expect([abre, acesa()]).toEqual([abre, 0]);
      await tocar(fecha); expect([abre, acesa()]).toEqual([abre, 1]);
    }
  });
  test("com a folha aberta, o leitor Bluetooth e os atalhos esperam", async () => {
    const bipar = async (code: string) => { await act(async () => { for (const k of [...code, "Enter"]) document.body.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true })); }); await espera(120); };
    await abrir(); await bipar("789000000202");
    expect(um("uma-mao-peca").textContent).toContain("Bolsa pequenalido da etiqueta");
    await tocar("uma-mao-pix"); await bipar("789000000202"); await espera(400);
    await act(async () => { window.dispatchEvent(new KeyboardEvent("keydown", { key: "F9", bubbles: true, cancelable: true })); }); await espera();
    expect(mockVendas).toHaveLength(0); await tocar("uma-mao-pagar-voltar");
    expect(um("uma-mao-total").textContent).toBe("1 peça");
    await bipar("789000000202"); expect(um("uma-mao-total").textContent).toBe("Total de 2 peças"); expect(um("uma-mao-grande").textContent).toBe("R$ 199,80");
  });
});

describe("11. textos", () => {
  test("fora de moda, 'produto' no lugar de 'peça'", async () => {
    mockSegmento = "matcon"; mockProdutos = [prod("p2", "Furadeira", 99.9, { barcode: "789000000202" })];
    await abrir(); expect(texto()).toContain("O produto lido aparece aqui.");
    await ler("789000000202"); await tocar("uma-mao-ver");
    const t = texto(); expect(t).toContain("Mais um produto"); expect(t).toContain("1 produto"); expect(t.toLowerCase()).not.toContain("peça");
  });
  test("as contas da tela", () => {
    const l = (productId: string, name: string, price = 10, qty = 1) => ({ productId, name, price, qty });
    expect(partesDaPeca(l("a__b", "Vestido (Azul · M)"), "etiqueta")).toEqual({ nome: "Vestido", detalhe: "Azul · tamanho M · lido da etiqueta" });
    expect(partesDaPeca(l("a__b", "Anel (Aro 18)"), "nome")).toEqual({ nome: "Anel", detalhe: "Aro 18" });
    expect(partesDaPeca(l("a", "Kit (3)"))).toEqual({ nome: "Kit (3)", detalhe: "" });
    expect(["PP", "38", "Único", "Azul", "500ml"].map(ehTamanhoConhecido)).toEqual([true, true, true, false, false]);
    expect(quantas([l("a", "a", 1, 2), l("b", "b")], true)).toBe("3 peças"); expect(quantas([l("a", "a", 1, 12.5)], false)).toBe("1 produto");
    expect(precoDaLinha(l("a", "a", 1290, 12.5))).toBe("12,5 × R$ 1.290,00");
    expect(precoDaLinha({ ...l("a", "a", 10), otherPrice: 11, otherLabel: "cartão" }).replace(/\u00a0/g, " ")).toBe("R$ 10,00 · cartão R$ 11,00");
    expect(["NotAllowedError", "NotFoundError", "NotReadableError", "X"].map((name) => problemaDaCamera({ name }))).toEqual(["negada", "semCamera", "emUso", "falhou"]);
  });
});
