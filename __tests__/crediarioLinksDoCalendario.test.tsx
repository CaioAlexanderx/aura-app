// ============================================================
// Crediário aberto pelo Calendário do Financeiro (28/12/2026)
//
//   · ?vencimento=AAAA-MM-DD filtra a carteira por quem tem parcela a
//     receber naquele dia, com a pílula à vista que tira o filtro;
//   · ?cliente=<id>&parcela=<iid> abre a ficha naquela parcela.
// Nomes e valores inventados.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  clientesDoVencimento, detalheDoVencimento, parcelaDaRota, vencimentoDaRota,
} from "@/utils/crediarioLinks";

const C1 = "11111111-1111-4111-8111-111111111111";
const C2 = "22222222-2222-4222-8222-222222222222";
const C3 = "33333333-3333-4333-8333-333333333333";
const P1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1";
const P2 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2";

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
let mockParams: any = {};
const mockSetParams = jest.fn();
jest.mock("expo-router", () => ({
  router: { setParams: (...a: any[]) => mockSetParams(...a), push: jest.fn() },
  useLocalSearchParams: () => mockParams,
}));
const mockAuth: any = {
  company: { id: "loja-1", name: "Loja Exemplo" }, refreshMe: () => Promise.resolve(), consolidatedView: false,
  availableCompanies: [{ id: "loja-1" }], companiesLoading: false, loadCompanies: () => Promise.resolve(),
  switchCompany: jest.fn(), switching: false,
};
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel?: any) => (sel ? sel(mockAuth) : mockAuth) }));
jest.mock("@/stores/valoresOcultos", () => ({ useValoresOcultos: () => ({ m: (v: string) => v }) }));
jest.mock("@/components/OlhoValores", () => ({ OlhoValores: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock("@/services/api", () => ({ request: jest.fn(() => Promise.resolve({})) }));
jest.mock("@/services/waApi", () => ({ waApi: { getStatus: () => Promise.resolve(null) }, WA_CREDIARIO_TEMPLATES: [] }));
jest.mock("@/components/whatsapp/waGuards", () => ({ isWaErrorCode: () => false, mapWaError: jest.fn(), waAutoBlockers: () => ["x"] }));
jest.mock("@/hooks/useModelosDeMensagem", () => ({ useModelosDeMensagem: () => ({ modelos: [] }), salvarSobre: jest.fn() }));
jest.mock("@/components/crediario/CriarLancamentoModal", () => ({ CriarLancamentoModal: () => null }));
jest.mock("@/components/crediario/CobrancaPreviewModal", () => ({ CobrancaPreviewModal: () => null }));
jest.mock("@/components/crediario/CreditoLivreTab", () => ({ CreditoLivreTab: () => null }));
jest.mock("@/components/ScreenHero", () => ({ ScreenHero: () => null, ScreenTabs: () => null }));
let mockFicha: any = null;
jest.mock("@/components/crediario/ClienteCrediarioModal", () => ({ ClienteCrediarioModal: (p: any) => { mockFicha = p; return null; } }));
jest.mock("@/services/creditApi", () => ({
  valorAPagarParcela: () => 0,
  creditApi: {
    getDashboard: () => Promise.resolve({ kpis: {} }),
    getAging: () => Promise.resolve([]),
    getCollectionRules: () => Promise.resolve({}),
    listBalances: () => Promise.resolve({ customers: [
      { id: "11111111-1111-4111-8111-111111111111", name: "Ana Exemplo", phone: null, balance: 200, next_due_date: "2099-01-15" },
      { id: "22222222-2222-4222-8222-222222222222", name: "Bia Exemplo", phone: null, balance: 90, next_due_date: "2099-02-01" },
    ] }),
  },
}));
const mockRefetch = jest.fn();
let mockCalendario: any = {};
const mockUsaCalendario = jest.fn();
jest.mock("@/hooks/useCalendarioFinanceiro", () => ({
  useCalendarioFinanceiro: (a: any) => { mockUsaCalendario(a); return a.enabled ? { ...mockCalendario, refetch: mockRefetch } : { refetch: mockRefetch }; },
}));

import CrediarioScreen from "@/app/(tabs)/crediario";
import { TabParcelas } from "@/components/crediario/ficha/TabParcelas";

const parcela = (over: any) => ({ id: P1, customer_id: C1, numero: 1, de: 3, restante: 200, situacao: "aberta", ...over });

describe("regras puras", () => {
  test("vencimentoDaRota só aceita data que existe", () => {
    expect(vencimentoDaRota("2027-01-15")).toBe("2027-01-15");
    expect(vencimentoDaRota(["2028-02-29"])).toBe("2028-02-29");
    for (const ruim of ["2027-02-29", "2027-13-01", "2027-00-10", "15/01/2027", "2027-1-5", "", undefined]) {
      expect(vencimentoDaRota(ruim as any)).toBeNull();
    }
  });
  test("parcelaDaRota só vale com a cliente", () => {
    expect(parcelaDaRota(C1, P1)).toBe(P1);
    expect(parcelaDaRota(undefined, P1)).toBeNull();
    expect(parcelaDaRota(C1, "lixo")).toBeNull();
  });
  test("clientesDoVencimento soma por cliente e deixa as pagas fora", () => {
    const mapa = clientesDoVencimento([
      parcela({}), parcela({ id: P2, restante: 50, situacao: "atrasada" }), parcela({ id: "x", customer_id: C2, situacao: "paga" }),
    ]);
    expect([...mapa.keys()]).toEqual([C1]);
    expect(mapa.get(C1)).toMatchObject({ n: 2, total: 250, parcelaId: P1 });
    expect(detalheDoVencimento(mapa.get(C1)!, "R$ 250,00")).toBe("2 parcelas · R$ 250,00");
    expect(detalheDoVencimento({ n: 1, total: 200, parcelaId: P1, numero: 1, de: 3 }, "R$ 200,00")).toBe("Parcela 1 de 3 · R$ 200,00");
  });
});

describe("a tela do Crediário", () => {
  const textos = (t: renderer.ReactTestRenderer) =>
    t.root.findAll((n: any) => typeof n.type === "string").flatMap((n: any) => n.children.filter((c: any) => typeof c === "string")).join(" | ");
  async function montar(params: any) {
    mockParams = params;
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
    let t!: renderer.ReactTestRenderer;
    await act(async () => { t = renderer.create(<QueryClientProvider client={qc}><CrediarioScreen /></QueryClientProvider>); });
    await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
    return t;
  }
  const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n: any) => n.props?.testID === id, { deep: false } as any);
  beforeEach(() => {
    mockSetParams.mockClear(); mockRefetch.mockClear(); mockUsaCalendario.mockClear(); mockFicha = null;
    mockCalendario = { data: { periodo: { start: "2099-01-15" }, crediario: { dias: [{ data: "2099-01-15", n: 2, total: 260, parcelas: [parcela({}), parcela({ id: P2, customer_id: C3, restante: 60 })] }] } } };
  });

  test("sem o parâmetro, nada muda: carteira inteira e nenhuma consulta ao calendário", async () => {
    const t = await montar({});
    expect(textos(t)).toContain("Ana Exemplo");
    expect(textos(t)).toContain("Bia Exemplo");
    expect(porId(t, "crediario-filtro-vencimento")).toHaveLength(0);
    expect(mockUsaCalendario.mock.calls.every(([a]) => a.enabled === false)).toBe(true);
  });

  test("?vencimento= mostra só quem vence no dia, com a parcela na linha e a pílula à vista", async () => {
    const t = await montar({ vencimento: "2099-01-15" });
    const txt = textos(t);
    expect(txt).toContain("Ana Exemplo");
    expect(txt).not.toContain("Bia Exemplo");
    expect(txt).toContain("Parcela 1 de 3 · R$ 200,00");
    expect(txt).toContain("Vencimento 15/01");
    expect(txt).toContain("2 parcelas · R$ 260,00");
    act(() => { porId(t, "crediario-filtro-vencimento")[0].props.onPress(); });
    expect(mockSetParams).toHaveBeenCalledWith({ vencimento: undefined });
  });

  test("tocar na cliente abre a ficha na parcela daquele dia", async () => {
    const t = await montar({ vencimento: "2099-01-15" });
    act(() => { t.root.findAll((n: any) => /^Abrir ficha de Ana Exemplo/.test(n.props?.accessibilityLabel || ""), { deep: false } as any)[0].props.onPress(); });
    expect(mockSetParams).toHaveBeenCalledWith({ cliente: C1, parcela: P1 });
  });

  test("dia sem parcela, e servidor que não respondeu", async () => {
    mockCalendario = { data: { periodo: { start: "2099-01-20" }, crediario: { dias: [] } } };
    expect(textos(await montar({ vencimento: "2099-01-20" }))).toContain("Nenhuma parcela a receber com vencimento em 20/01.");
    mockCalendario = { isError: true };
    const t = await montar({ vencimento: "2099-01-15" });
    expect(textos(t)).toContain("Não foi possível buscar as parcelas deste vencimento agora.");
    expect(textos(t)).not.toContain("Ana Exemplo");
  });

  test("?cliente=&parcela= abre a ficha com a parcela; sem parcela, sem alvo", async () => {
    await montar({ cliente: C1, parcela: P2 });
    expect(mockFicha).toMatchObject({ visible: true, customerId: C1, parcelaAlvo: P2 });
    await montar({ cliente: C1 });
    expect(mockFicha).toMatchObject({ visible: true, customerId: C1, parcelaAlvo: null });
  });
});

describe("a ficha na parcela do link", () => {
  const aberta = (id: string, n: number) => ({
    id, customer_id: C1, company_id: "loja-1", installment_number: n, total_installments: 3, amount_due: 50, amount_paid: 0,
    covered_amount: 0, due_date: `2099-0${n}-10`, status: "pending", account_id: "k1", is_overdue: false, needs_review: false,
  });
  const montar = (parcelaAlvo: string | null, over: any = {}) => {
    const props: any = {
      accounts: [{ id: "k1", name: "Carnê", status: "open", balance: 100, remaining: 100, total_count: 3, paid_count: 1, purchases: [],
        paid_installments: [{ id: "paga1", installment_number: 1, total_installments: 3, due_date: "2099-01-10", paid_at: "2099-01-09", amount: 50 }] }],
      openInst: [aberta("i2", 2), aberta("i3", 3)], instByAccount: new Map(), useCarneLayout: true,
      handleCreateAccount: jest.fn(), showNewAccount: false, setShowNewAccount: jest.fn(), newAccountName: "", setNewAccountName: jest.fn(),
      creatingAccount: false, expandedAccountId: undefined, setExpandedAccountId: jest.fn(), handleEditDueDateOpen: jest.fn(),
      onRenegociar: jest.fn(), openInstallmentPix: jest.fn(), onImprimir: jest.fn(), prefill: jest.fn(), openBalance: 100,
      companyId: "loja-1", customerId: C1, phone: null, onCobrar: undefined, name: "Ana Exemplo", parcelaAlvo, ...over,
    };
    const rolar = jest.fn(); const focar = jest.fn();
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<TabParcelas {...props} />, { createNodeMock: () => ({ scrollIntoView: rolar, focus: focar, addEventListener() {}, removeEventListener() {} }) }); });
    return { t, rolar, focar };
  };
  const alvo = (t: renderer.ReactTestRenderer) => t.root.findAll((n: any) => n.props?.testID === "parcela-alvo", { deep: false } as any);
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  test("a linha certa ganha a moldura; a rolagem vai até ela uma vez", () => {
    const { t, rolar, focar } = montar("i3");
    expect(alvo(t)).toHaveLength(1);
    expect(alvo(t)[0].findAll((n: any) => n.props?.testID === "parcela-3 de 3", { deep: false } as any)).toHaveLength(1);
    act(() => { jest.advanceTimersByTime(400); });
    expect(rolar).toHaveBeenCalledTimes(1);
    expect(focar).toHaveBeenCalledTimes(1);
  });
  test("parcela já paga: o carnê abre com as pagas à vista", () => {
    const { t } = montar("paga1");
    expect(alvo(t)).toHaveLength(1);
    expect(alvo(t)[0].findAll((n: any) => n.props?.testID === "carne-k1-paga", { deep: false } as any)).toHaveLength(1);
  });
  test("sem link, ou parcela que não está na ficha: nada de moldura", () => {
    expect(alvo(montar(null).t)).toHaveLength(0);
    expect(alvo(montar("outra").t)).toHaveLength(0);
  });
});
