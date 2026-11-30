// ============================================================
// E5 · QR nos papéis: o app só pede `wa_qr=1` quando a tela nova do WhatsApp está liberada para a sessão
// (equipe Aura, empresa sandbox ou trava aberta) e fora do consolidado. Sem isso a URL é IDÊNTICA à de hoje.
// Um teste por ponto de chamada: cupom no fim da venda (botão, impressão automática, faixa da venda anterior,
// entrega em bobina), 2ª via no detalhe da venda, Studio (fim da venda e detalhe) e carnê.
// E o gesto: a janela de impressão abre ANTES de qualquer espera, sem chamada extra.
// ============================================================
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/services/api", () => ({ BASE_URL: "http://api.test", request: jest.fn(), employeesApi: { list: jest.fn() } }));
jest.mock("@/services/instalarApp", () => ({ ehIphoneInstalado: () => false }));
jest.mock("@/components/ImpressaoNoIphone", () => ({ avisarImpressaoNoIphone: jest.fn() }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() } }));
jest.mock("@/hooks/useNfseAutomatica", () => ({ useNfseAutomaticaConfig: () => ({ ativa: false, config: null, carregando: false }), useSituacaoNfse: () => ({ situacao: null }) }));
jest.mock("@/components/screens/pdv/NfceActions", () => ({ NfceActions: () => null }));
jest.mock("@/components/screens/pdv/OsActions", () => ({ OsActions: () => null }));
jest.mock("@/components/screens/pdv/WarrantySaleActions", () => ({ WarrantySaleActions: () => null }));
jest.mock("@/utils/clipboard", () => ({ copyText: jest.fn() }));
jest.mock("@/utils/valeTrocaCupom", () => ({ cupomComVale: (html: string) => html }));
jest.mock("@/utils/entregarTomador", () => ({ entregarTomadorDaVenda: jest.fn(() => Promise.resolve(null)) }));
jest.mock("@/services/nfseAutomaticaApi", () => ({ nfseAutomaticaApi: { situacao: jest.fn(), emitir: jest.fn(), tentarDeNovo: jest.fn(), completar: jest.fn(), config: jest.fn(), pdfPath: () => "/x.pdf" } }));
jest.mock("@/services/nfceApi", () => ({ nfceApi: { emit: jest.fn(), get: jest.fn(), getConfig: jest.fn(() => Promise.resolve({ config: { is_active: true } })) } }));
// O detalhe da venda (Negócio)
jest.mock("@/components/ResponsiveSheet", () => ({ ResponsiveSheet: ({ visible, children }: any) => (visible ? children : null), SHEET_NARROW_BP: 500 }));
jest.mock("@/components/screens/vendas/EditarVendaModal", () => ({ EditarVendaModal: () => null }));
jest.mock("@/components/crediario/DevolucaoModal", () => ({ DevolucaoModal: () => null }));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: { matcon_enabled: false }, isLoading: false, error: null, invalidate: jest.fn() }) }));
let mockDetail: any = null;
jest.mock("@/hooks/useSales", () => ({
  useSaleDetail: () => ({ detail: mockDetail, isLoading: false, error: null }),
  useCancelSale: () => ({ cancelSale: jest.fn(), isCancelling: false }),
  useEmitNfce: () => ({ emitNfce: jest.fn(), isEmitting: false }),
  useReemitTrocaFiscal: () => ({ reemitTrocaFiscal: jest.fn(), isReemitting: false }),
}));
jest.mock("@/services/matconApi", () => ({ matconApi: { createDelivery: jest.fn() } }));
// Studio
jest.mock("@/contexts/StudioThemeMode", () => ({ useStudioTokens: () => new Proxy({}, { get: () => "#000" }) }));
jest.mock("@/components/studio/modalNoCelular", () => ({ respiroInferior: () => ({}), telaCheia: () => ({ fundo: {}, caixa: {} }), useModalNoCelular: () => false }));
jest.mock("@/components/studio/pdv/icons", () => ({ Ic: () => null }));
const mockSalesGet = jest.fn();
jest.mock("@/services/salesApi", () => ({ salesApi: { get: (...a: any[]) => mockSalesGet(...a), cancel: jest.fn() } }));
jest.mock("@/services/printWindow", () => ({
  // Igual ao de verdade no que importa aqui: abre SÍNCRONO e só depois busca o conteúdo.
  openPrintWindow: jest.fn(async (fetchContent: () => Promise<any>) => { const r = await fetchContent(); return r && r.ok ? "ok" : "error"; }),
}));

// O Modal do RN-web é um portal (não renderiza no react-test-renderer): aqui é só o conteúdo.
jest.mock("react-native", () => {
  const rn = jest.requireActual("react-native");
  const React = jest.requireActual("react");
  return new Proxy(rn, {
    get(alvo: any, k: string) {
      if (k === "Modal") return ({ visible, children }: any) => (visible === false ? null : React.createElement(React.Fragment, null, children));
      return alvo[k];
    },
  });
});
jest.mock("@tanstack/react-query", () => ({ ...jest.requireActual("@tanstack/react-query"), useQuery: () => ({ data: undefined, isLoading: false }) }));

let mockSessao: any;
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel(mockSessao) : mockSessao);
  useAuthStore.getState = () => mockSessao;
  return { useAuthStore };
});

// A trava simulada FECHADA por padrão (desde a virada a constante é true): estes testes cobrem o caso "trava fechada".
jest.mock("@/utils/whatsappOficialLiberado", () => require("../../helpers/travaSimulada").moduloComTrava(jest.requireActual("@/utils/whatsappOficialLiberado")));
import { setTrava } from "../../helpers/travaSimulada";
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { openPrintWindow } from "@/services/printWindow";
import { SaleComplete, imprimirCupomDaVenda } from "@/components/screens/pdv/SaleComplete";
import { SaleDetailModal } from "@/components/screens/vendas/SaleDetailModal";
import { StageDone } from "@/components/studio/pdv/StageDone";
import { StudioSaleDetailModal } from "@/components/studio/vendas/StudioSaleDetailModal";
import { printCarne } from "@/services/creditApi";
import { __zerarImpressoesParaTestes } from "@/services/impressaoNoQuadro";
import { CHAVE_DO_FORMATO } from "@/utils/entregaDaVenda";

const VENDA = "3f2b9c1e-0a4d-4c7e-9b1a-2d5e8f7a6b01";
const CLIENTE = "c1111111-0a4d-4c7e-9b1a-2d5e8f7a6b02";
const BASE_CUPOM = `http://api.test/companies/loja-1/print/receipt/${VENDA}/preview`;
const BASE_CARNE = `http://api.test/companies/loja-1/print/credit/${CLIENTE}/carne`;

// Quem vê a tela nova: equipe Aura, empresa sandbox. A trava (WHATSAPP_OFICIAL_LIBERADO=false) segue fechada.
const SESSOES: Record<string, any> = {
  loja: { user: { id: "u1", is_staff: false }, company: { id: "loja-1", name: "Loja Centro" }, consolidatedView: false },
  equipe: { user: { id: "u2", is_staff: true }, company: { id: "loja-1", name: "Loja Centro" }, consolidatedView: false },
  sandbox: { user: { id: "u3", is_staff: false }, company: { id: "loja-1", name: "Loja Centro", is_sandbox: true }, consolidatedView: false },
  consolidadoEquipe: { user: { id: "u2", is_staff: true }, company: null, consolidatedView: true },
  consolidadoSandbox: { user: { id: "u3", is_staff: false }, company: { id: "loja-1", is_sandbox: true }, consolidatedView: true },
};
const sessao = (k: keyof typeof SESSOES) => { mockSessao = { token: "tk", isDemo: false, companyCount: 1, ...SESSOES[k] }; };

const mockFetch = jest.fn();
const urls = () => mockFetch.mock.calls.map((c) => String(c[0]));
let trees: renderer.ReactTestRenderer[] = [];
beforeEach(() => {
  setTrava(false);
  jest.clearAllMocks();
  sessao("loja");
  __zerarImpressoesParaTestes();
  try { localStorage.clear(); } catch {}
  document.body.innerHTML = "";
  mockFetch.mockReset();
  mockFetch.mockResolvedValue({ ok: true, status: 200, text: () => Promise.resolve("<html><body>papel</body></html>"), json: () => Promise.resolve({}) });
  (global as any).fetch = mockFetch;
  (URL as any).createObjectURL = jest.fn(() => "blob:papel");
  (URL as any).revokeObjectURL = jest.fn();
  mockSalesGet.mockResolvedValue({
    sale: { id: VENDA, sale_number: 7, total_amount: 50, discount_amount: 0, payment_method: "pix", status: "completed", type: "sale", created_at: "2026-11-20T10:00:00Z" },
    customer: null, seller: { id: null, name: null }, items: [{ product_id: "p1", product_name: "Caneca", quantity: 1, unit_price: 50, total_price: 50 }], fiscal: [], returns: [],
  });
});
afterEach(() => { trees.forEach((t) => { try { t.unmount(); } catch {} }); trees = []; });

const flush = async () => { await act(async () => { await Promise.resolve(); await Promise.resolve(); await Promise.resolve(); await new Promise((r) => setTimeout(r, 0)); }); };
const textoDe = (n: any): string => (n == null || n === false ? "" : typeof n === "string" ? n : typeof n === "number" ? String(n) : Array.isArray(n) ? n.map(textoDe).join("") : textoDe(n.children));
/** O toque (Pressable) cujo texto contém `texto`: o mais interno com onPress. */
const toqueCom = (t: renderer.ReactTestRenderer, texto: string) => {
  const achados = t.root.findAll((n) => typeof n.props?.onPress === "function" && textoDe(n.children).includes(texto));
  return achados[achados.length - 1];
};
const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props && n.props.testID === id && typeof n.props.onPress === "function", { deep: false });

// ── 1 · A regra e a URL ────────────────────────────────────────────
describe("a regra do pedido", () => {
  const { waQrLiberado, waQrDaSessao, comWaQr } = jest.requireActual("@/utils/waQrPapeis");
  it("trava aberta (a virada): a loja comum manda wa_qr=1 (o servidor decide se o papel leva QR); consolidado, nunca", () => {
    setTrava(null);
    expect(waQrLiberado(SESSOES.loja.user, SESSOES.loja.company, false)).toBe(true);
    expect(waQrLiberado(SESSOES.loja.user, null, true)).toBe(false);
    expect(comWaQr("/x?a=1", true)).toBe("/x?a=1&wa_qr=1");
  });
  it("liberada para equipe e sandbox, nunca no consolidado e nunca para a loja real (trava fechada)", () => {
    expect(waQrLiberado(SESSOES.loja.user, SESSOES.loja.company, false)).toBe(false);
    expect(waQrLiberado(SESSOES.equipe.user, SESSOES.equipe.company, false)).toBe(true);
    expect(waQrLiberado(SESSOES.sandbox.user, SESSOES.sandbox.company, false)).toBe(true);
    expect(waQrLiberado(SESSOES.equipe.user, null, true)).toBe(false);
    expect(waQrLiberado(SESSOES.sandbox.user, SESSOES.sandbox.company, true)).toBe(false);
  });
  it("lê a sessão de agora; erro na leitura = sem QR", () => {
    sessao("equipe"); expect(waQrDaSessao()).toBe(true);
    sessao("consolidadoEquipe"); expect(waQrDaSessao()).toBe(false);
    mockSessao = undefined; expect(waQrDaSessao()).toBe(false);
  });
  it("comWaQr: sem ativo a string é a MESMA; com ativo põe ? ou &, uma vez só", () => {
    expect(comWaQr("http://x/a", false)).toBe("http://x/a");
    expect(comWaQr("http://x/a?entrega=1", false)).toBe("http://x/a?entrega=1");
    expect(comWaQr("http://x/a", true)).toBe("http://x/a?wa_qr=1");
    expect(comWaQr("http://x/a?format=a4", true)).toBe("http://x/a?format=a4&wa_qr=1");
    expect(comWaQr("http://x/a?wa_qr=1", true)).toBe("http://x/a?wa_qr=1");
    expect(comWaQr("", true)).toBe("");
  });
});

// ── 2 · Cupom no Caixa ─────────────────────────────────────────────
describe("cupom: faixa da venda anterior e Ctrl+P (imprimirCupomDaVenda)", () => {
  it("loja real: a URL é a de sempre", async () => {
    await act(async () => { await imprimirCupomDaVenda("loja-1", VENDA, "tk", new Date()); });
    expect(urls()).toEqual([BASE_CUPOM]);
  });
  it.each(["equipe", "sandbox"] as const)("%s: leva wa_qr=1", async (k) => {
    sessao(k);
    await act(async () => { await imprimirCupomDaVenda("loja-1", VENDA, "tk", new Date()); });
    expect(urls()).toEqual([BASE_CUPOM + "?wa_qr=1"]);
  });
  it.each(["consolidadoEquipe", "consolidadoSandbox"] as const)("%s: sem wa_qr", async (k) => {
    sessao(k);
    await act(async () => { await imprimirCupomDaVenda("loja-1", VENDA, "tk", new Date()); });
    expect(urls()).toEqual([BASE_CUPOM]);
  });
  it("o gesto não espera: a janela abre sincronamente e há uma única chamada de rede", () => {
    sessao("equipe");
    imprimirCupomDaVenda("loja-1", VENDA, "tk", new Date());
    expect(openPrintWindow).toHaveBeenCalledTimes(1); // antes de qualquer await do teste
    expect(mockFetch).toHaveBeenCalledTimes(1); // o cupom, e só ele
  });
});

const sale: any = {
  id: VENDA, saleNumber: 77, total: 49.9, payment: "pix", date: "", subtotal: 49.9, discount: 0,
  items: [{ productId: "p1", name: "Blusa", price: 49.9, qty: 1, unit: "un" }],
};
async function abrirFim(props: any = {}) {
  let t!: renderer.ReactTestRenderer;
  await act(async () => { t = renderer.create(<QueryClientProvider client={new QueryClient()}><SaleComplete sale={sale} onNewSale={() => {}} {...props} /></QueryClientProvider>); });
  await flush();
  trees.push(t);
  return t;
}

describe("cupom: tela final da venda", () => {
  it("botão 'Imprimir cupom': loja real igual a hoje; equipe com wa_qr=1", async () => {
    let t = await abrirFim();
    await act(async () => { porId(t, "venda-imprimir")[0].props.onPress(); });
    expect(urls()).toEqual([BASE_CUPOM]);
    mockFetch.mockClear(); t.unmount(); __zerarImpressoesParaTestes();
    sessao("equipe");
    t = await abrirFim();
    await act(async () => { porId(t, "venda-imprimir")[0].props.onPress(); });
    expect(urls()).toEqual([BASE_CUPOM + "?wa_qr=1"]);
  });

  it("impressão automática: loja real igual a hoje; sandbox com wa_qr=1; consolidado sem", async () => {
    await abrirFim({ pdvSettings: { auto_print_receipt: true } });
    expect(urls()).toEqual([BASE_CUPOM]);
    mockFetch.mockClear(); __zerarImpressoesParaTestes(); document.body.innerHTML = "";
    sessao("sandbox");
    await abrirFim({ pdvSettings: { auto_print_receipt: true } });
    expect(urls()).toEqual([BASE_CUPOM + "?wa_qr=1"]);
    mockFetch.mockClear(); __zerarImpressoesParaTestes(); document.body.innerHTML = "";
    sessao("consolidadoSandbox");
    await abrirFim({ pdvSettings: { auto_print_receipt: true } });
    // (no consolidado a tela final nem tem empresa para imprimir: nada é pedido, e nada leva wa_qr)
    expect(urls().every((u) => !u.includes("wa_qr"))).toBe(true);
  });

  it("entrega em bobina (cupom + papel): ?entrega=1&wa_qr=1 só na sessão liberada", async () => {
    const venda: any = { ...sale, deliveryAddress: undefined };
    const quando = async (k: any) => {
      sessao(k); mockFetch.mockClear(); __zerarImpressoesParaTestes();
      try { localStorage.setItem(CHAVE_DO_FORMATO, "bobina"); } catch {}
      const t = await abrirFim({ sale: venda, pdvSettings: { auto_print_receipt: true } });
      return t;
    };
    await quando("loja");
    expect(urls().every((u) => !u.includes("wa_qr"))).toBe(true);
    await quando("equipe");
    expect(urls().every((u) => u === BASE_CUPOM || u === BASE_CUPOM + "?wa_qr=1" || u === BASE_CUPOM + "?entrega=1&wa_qr=1")).toBe(true);
    expect(urls().some((u) => u.includes("wa_qr=1"))).toBe(true);
  });
});

// ── 3 · 2ª via no detalhe da venda ─────────────────────────────────
describe("cupom: 2ª via no detalhe da venda", () => {
  const detalhe = () => ({
    sale: { id: VENDA, sale_number: 1204, total_amount: 380, discount_amount: 0, payment_method: "pix", status: "completed", type: "sale", created_at: "2026-09-23T10:00:00Z", notes: null, cash_tendered: null, coupon_code: null, transaction_id: null },
    customer: null, seller: { id: null, name: null }, items: [{ product_id: "p1", product_name: "Camiseta", quantity: 1, unit_price: 380, total: 380 }], fiscal: [], returns: [],
  });
  const abrir = async () => {
    mockDetail = detalhe();
    let t!: renderer.ReactTestRenderer;
    await act(async () => { t = renderer.create(<SaleDetailModal visible saleId={VENDA} onClose={jest.fn()} companyId="loja-1" />); });
    trees.push(t);
    return t;
  };
  it("loja real: URL de sempre", async () => {
    const t = await abrir();
    await act(async () => { await porId(t, "venda-imprimir-cupom")[0].props.onPress(); });
    expect(urls()).toEqual([BASE_CUPOM]);
  });
  it("equipe: wa_qr=1; consolidado: não", async () => {
    sessao("equipe");
    let t = await abrir();
    await act(async () => { await porId(t, "venda-imprimir-cupom")[0].props.onPress(); });
    expect(urls()).toEqual([BASE_CUPOM + "?wa_qr=1"]);
    mockFetch.mockClear(); t.unmount();
    sessao("consolidadoEquipe");
    t = await abrir();
    await act(async () => { await porId(t, "venda-imprimir-cupom")[0].props.onPress(); });
    expect(urls()).toEqual([BASE_CUPOM]);
  });
});

// ── 4 · Studio ─────────────────────────────────────────────────────
describe("cupom: Studio (fim da venda e detalhe)", () => {
  it("fim da venda: igual a hoje na loja real, wa_qr=1 na equipe", async () => {
    const done: any = { sale_id: VENDA, total: 50, items: [], fiscal_enabled: false };
    const abrir = async () => {
      let t!: renderer.ReactTestRenderer;
      await act(async () => { t = renderer.create(<StageDone t={new Proxy({}, { get: () => "#000" }) as any} done={done} onNewSale={() => {}} />); });
      trees.push(t);
      return t;
    };
    let t = await abrir();
    await act(async () => { toqueCom(t, "Imprimir cupom").props.onPress(); });
    expect(urls()).toEqual([BASE_CUPOM]);
    mockFetch.mockClear(); t.unmount();
    sessao("equipe");
    t = await abrir();
    await act(async () => { toqueCom(t, "Imprimir cupom").props.onPress(); });
    expect(urls()).toEqual([BASE_CUPOM + "?wa_qr=1"]);
  });

  it("detalhe da venda do Studio: igual a hoje na loja real, wa_qr=1 na sessão liberada", async () => {
    const abrir = async () => {
      let t!: renderer.ReactTestRenderer;
      await act(async () => { t = renderer.create(<StudioSaleDetailModal visible saleId={VENDA} companyId="loja-1" onClose={() => {}} />); });
      await flush();
      trees.push(t);
      return t;
    };
    let t = await abrir();
    await act(async () => { toqueCom(t, "Imprimir cupom").props.onPress(); });
    expect(urls().filter((u) => u.includes("/print/receipt/"))).toEqual([BASE_CUPOM]);
    mockFetch.mockClear(); t.unmount();
    sessao("sandbox");
    t = await abrir();
    await act(async () => { toqueCom(t, "Imprimir cupom").props.onPress(); });
    expect(urls().filter((u) => u.includes("/print/receipt/"))).toEqual([BASE_CUPOM + "?wa_qr=1"]);
  });
});

// ── 5 · Carnê ──────────────────────────────────────────────────────
describe("carnê (printCarne: ficha do crediário, lançamento, painel de impressão)", () => {
  const casos: [string, any, string][] = [
    ["bobina, todos os carnês", undefined, ""],
    ["A4", { format: "a4" }, "?format=a4"],
    ["um carnê (bobina)", { accountId: "acc-9" }, "?account=acc-9"],
    ["A4 de um carnê", { format: "a4", accountId: "acc-9" }, "?format=a4&account=acc-9"],
    ["grupo sem carnê", { accountId: null }, "?account=none"],
  ];
  it.each(casos)("%s: loja real = URL de sempre", async (_n, opts, qs) => {
    await act(async () => { await printCarne("loja-1", CLIENTE, opts); });
    expect(urls()).toEqual([BASE_CARNE + qs]);
  });
  it.each(casos)("%s: equipe leva wa_qr=1 no fim", async (_n, opts, qs) => {
    sessao("equipe");
    await act(async () => { await printCarne("loja-1", CLIENTE, opts); });
    expect(urls()).toEqual([BASE_CARNE + qs + (qs ? "&" : "?") + "wa_qr=1"]);
  });
  it("consolidado: sem wa_qr", async () => {
    sessao("consolidadoEquipe");
    await act(async () => { await printCarne("loja-1", CLIENTE, { format: "a4" }); });
    expect(urls()).toEqual([BASE_CARNE + "?format=a4"]);
  });
  it("o gesto não espera: a janela abre sincronamente e há uma única chamada de rede", () => {
    sessao("equipe");
    printCarne("loja-1", CLIENTE);
    expect(openPrintWindow).toHaveBeenCalledTimes(1);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
