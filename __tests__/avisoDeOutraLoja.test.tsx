// Aviso do calendário que é de outra loja (28/12/2026): a linha no topo, o
// botão que troca e o que abre depois. A aba é a de verdade, no DOM; o
// servidor devolve contas diferentes por loja, para pegar item da loja errada.
import React from "react";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("react-native-svg", () => { const S = () => null; return { __esModule: true, default: S, Svg: S, Path: S, Circle: S, Rect: S, Line: S, G: S }; });
jest.mock("@/components/EmptyState", () => ({ EmptyState: ({ title }: any) => title }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), warning: jest.fn() } }));
jest.mock("@/services/webPush", () => ({ estadoDoAviso: jest.fn(async () => "inativo"), ativarAviso: jest.fn(), desativarAviso: jest.fn() }));
jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }), usePathname: () => "/financeiro" }));
jest.mock("@/components/screens/financeiro/TransactionModal", () => ({ TransactionModal: () => null }));
jest.mock("@/components/screens/clientes/ReceberPagamentoModal", () => ({ ReceberPagamentoModal: () => null }));
jest.mock("@/services/creditApi", () => ({ creditApi: {} }));

let mockLargura = 1300;
jest.mock("react-native", () => Object.assign({}, jest.requireActual("react-native"), { useWindowDimensions: () => ({ width: mockLargura, height: 900, scale: 1, fontScale: 1 }) }));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth) }));

const mockUrls: string[] = [];
const mockConta = (loja: string, id: string, description: string) => ({
  id, company_id: loja, company_name: null, type: "expense", description, category: "Fixas", amount: 100, due_date: "2027-02-10", status: "pending",
  paid_at: null, payment_method: null, atrasada: false, recurrence_type: null, recurrence_group_id: null, editavel: true,
});
const mockParcela = (loja: string, nome: string) => ({ data: "2027-02-10", n: 1, total: 50, n_atrasadas: 0, total_atrasado: 0, n_pagas: 0, parcelas: [
  { id: "p-" + loja, company_id: loja, company_name: null, customer_id: "k", customer_name: nome, numero: 1, de: 2, valor: 50, restante: 50, due_date: "2027-02-10", situacao: "aberta" }] });
jest.mock("@/services/api", () => ({
  ApiError: class extends Error {},
  request: jest.fn(async (url: string) => {
    mockUrls.push(url);
    if (!url.includes("/financeiro/calendario")) return url.endsWith("/preferences") ? { preferences: {} } : {};
    const q = new URLSearchParams(url.split("?")[1]);
    const base = { periodo: { start: q.get("start"), end: q.get("end") }, hoje: "2027-01-12", atrasadas: { contas: [], parcelas: [], n_contas: 0, n_parcelas: 0, total: 0 } };
    const e1 = mockConta("e1", "c-e1", "Internet da Lua"), e2 = mockConta("e2", "c-e2", "Internet da Sol");
    if (url.startsWith("/me/")) return { ...base, contas: [e1, e2], crediario: { dias: [] } };
    return url.includes("/e2/")
      ? { ...base, contas: [e2], crediario: { dias: [mockParcela("e2", "Cliente da Sol")] } }
      : { ...base, contas: [e1], crediario: { dias: [mockParcela("e1", "Cliente da Lua")] } };
  }),
  companiesApi: {},
}));

import { toast } from "@/components/Toast";
import { AbaCalendario, type LinkDoCalendario } from "@/components/calendario-financeiro/AbaCalendario";
import { destinoDoLink, fraseDaOutraLoja, rotaDoLink } from "@/components/calendario-financeiro/avisoDeOutraLoja";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const LOJAS = [{ id: "e1", trade_name: "Loja Lua" }, { id: "e2", trade_name: "Loja Sol", legal_name: "Razao Social Dois" }];
const CHAVE = "aura_post_switch_redirect";
const DA_SOL: LinkDoCalendario = { dia: "2027-02-10", conta: "c-e2", loja: "e2" };

let root: any, host: HTMLElement, definirLink: (l: LinkDoCalendario | null) => void, limpezas: number;
const espera = async (n = 6) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
/** Como o Financeiro: o link chega pelo endereço e, atendido, sai dele. */
function Tela({ inicial }: { inicial: LinkDoCalendario | null }) {
  const [link, setLink] = React.useState(inicial);
  definirLink = setLink;
  const limpar = React.useCallback(() => { limpezas++; setLink(null); }, []);
  return <AbaCalendario link={link} onLinkAtendido={limpar} />;
}
let redesenhar: () => Promise<void>;
async function abrir(inicial: LinkDoCalendario | null) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  let n = 0;
  const el = () => <QueryClientProvider client={qc}><Tela inicial={inicial} {...{ n: n++ }} /></QueryClientProvider>;
  redesenhar = async () => { await act(async () => { root.render(el()); }); await espera(); };
  await redesenhar();
}
async function fecharApp() { await act(async () => { root.unmount(); }); host.remove(); }
async function chega(l: LinkDoCalendario) { await act(async () => { definirLink({ ...l }); }); await espera(); }
const id = (t: string) => document.querySelector('[data-testid="' + t + '"]') as HTMLElement | null;
const linha = () => id("cal-outra-loja");
const texto = () => document.body.textContent || "";
async function toca(el: HTMLElement | null) {
  if (!el) throw new Error("elemento ausente");
  await act(async () => { el.click(); });
  await espera(3);
}
const fechar = () => linha()!.querySelector('[data-testid="cal-fechar"]') as HTMLElement;
/** O endereço do redirect lido como o Financeiro lê. */
function lerRota(rota: string): LinkDoCalendario {
  const u = new URL(rota, "http://x");
  expect([u.pathname, u.searchParams.get("tab")]).toEqual(["/financeiro", "calendario"]);
  const v = (k: string) => u.searchParams.get(k) || undefined;
  return { dia: v("dia"), conta: v("conta"), parcelas: v("parcelas") === "1", atrasadas: v("ver") === "atrasadas", loja: v("loja") };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUrls.length = 0; mockLargura = 1300; limpezas = 0;
  window.sessionStorage.clear(); window.localStorage.clear();
  mockAuth = {
    company: { id: "e1", member_role: "owner" }, token: "t", isDemo: false, consolidatedView: false, companyCount: 2, availableCompanies: LOJAS, companiesLoading: false,
    refreshMe: jest.fn(async () => {}), loadCompanies: jest.fn(async () => {}),
    switchCompany: jest.fn(async (novo: string) => { mockAuth = { ...mockAuth, company: { id: novo, member_role: "owner" } }; }),
  };
});
afterEach(fecharApp);

describe("outra loja", () => {
  it("mostra a linha, limpa o endereço e não abre nem muda nada da loja aberta", async () => {
    await abrir(DA_SOL);
    expect(linha()!.textContent).toContain("Esta conta é da Loja Sol.");
    expect(id("cal-ir-para-a-loja")!.textContent).toBe("Ir para a Loja Sol");
    expect(id("cal-balao")).toBeNull();
    expect(texto()).not.toContain("Fevereiro 2027");
    expect(limpezas).toBe(1);
    expect(mockAuth.switchCompany).not.toHaveBeenCalled();
    expect(mockUrls.some((u) => u.includes("/e2/"))).toBe(false);
  });

  it("vários itens e parcelas têm a frase deles; as parcelas da loja aberta não abrem", async () => {
    await abrir({ dia: "2027-02-10", loja: "e2" });
    expect(linha()!.textContent).toContain("Estas contas são da Loja Sol.");
    await chega({ dia: "2027-02-10", parcelas: true, loja: "e2" });
    expect(linha()!.textContent).toContain("Este aviso de parcelas é da Loja Sol.");
    expect(texto()).not.toContain("Cliente da Lua");
  });

  it.each([
    ["conta", DA_SOL, "Internet da Sol"],
    ["parcelas", { dia: "2027-02-10", parcelas: true, loja: "e2" }, "Cliente da Sol"],
  ])("ir para a loja troca e, com a página recarregada, abre o item de lá: %s", async (_n, link, esperado) => {
    await abrir(link as LinkDoCalendario);
    await toca(id("cal-ir-para-a-loja"));
    expect(mockAuth.switchCompany).toHaveBeenCalledWith("e2");
    const rota = window.sessionStorage.getItem(CHAVE)!;
    await fecharApp();
    mockUrls.length = 0;
    await abrir(lerRota(rota));
    expect(linha()).toBeNull();
    expect(texto()).toContain("Fevereiro 2027");
    expect(id("cal-balao")!.textContent).toContain(link === DA_SOL ? "10 de fevereiro" : esperado);
    expect(document.body.innerHTML).toContain(esperado);
    expect(document.body.innerHTML).not.toContain("da Lua");
    expect(mockUrls.filter((u) => u.includes("calendario")).every((u) => u.startsWith("/companies/e2/"))).toBe(true);
  });

  it("a troca falhou: avisa, a linha continua e nada fica guardado para depois", async () => {
    mockAuth.switchCompany = jest.fn(async () => { throw new Error("x"); });
    await abrir(DA_SOL);
    await toca(id("cal-ir-para-a-loja"));
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(linha()).not.toBeNull();
    expect(window.sessionStorage.getItem(CHAVE)).toBeNull();
  });

  it("some ao fechar e ao mudar de mês; o mesmo link, de novo, mostra de novo", async () => {
    await abrir(DA_SOL);
    await toca(fechar());
    expect(linha()).toBeNull();
    await chega(DA_SOL);
    expect(linha()).not.toBeNull();
    await toca(id("cal-mes-seguinte"));
    expect(linha()).toBeNull();
    await chega(DA_SOL);
    expect(linha()).not.toBeNull();
    // Um link da própria loja também tira a linha.
    await chega({ dia: "2027-02-10", conta: "c-e1", loja: "e1" });
    expect(linha()).toBeNull();
    expect(id("cal-balao")).not.toBeNull();
    expect(limpezas).toBe(4);
  });

  it("some se a pessoa troca de loja pelo seletor", async () => {
    await abrir(DA_SOL);
    mockAuth = { ...mockAuth, company: { id: "e3" } };
    await redesenhar();
    expect(linha()).toBeNull();
  });

  it("celular: acima do mês, com os dois alvos de 44, e sai da tela de avisos", async () => {
    mockLargura = 390;
    await abrir(null);
    await toca(id("cal-abrir-avisos"));
    expect(id("aba-calendario")).toBeNull();
    await chega(DA_SOL);
    expect(id("aba-calendario")!.firstElementChild).toBe(linha());
    expect(getComputedStyle(id("cal-ir-para-a-loja")!).minHeight).toBe("44px");
    expect(getComputedStyle(fechar()).height).toBe("44px");
  });
});

describe("abre direto, sem a linha", () => {
  it.each([
    ["mesma loja", { dia: "2027-02-10", conta: "c-e1", loja: "e1" }, false],
    ["link antigo, sem a loja", { dia: "2027-02-10", conta: "c-e1" }, false],
    ["Todas as lojas", DA_SOL, true],
  ])("%s", async (_n, link, consolidado) => {
    if (consolidado) mockAuth = { ...mockAuth, company: null, consolidatedView: true };
    await abrir(link as LinkDoCalendario);
    expect(linha()).toBeNull();
    expect(id("cal-balao")).not.toBeNull();
    expect(texto()).toContain("Fevereiro 2027");
    expect(limpezas).toBe(1);
  });

  it("link antigo de uma conta que não é desta loja: vai ao dia e não quebra", async () => {
    await abrir({ dia: "2027-02-10", conta: "c-e2" });
    expect([linha(), id("cal-balao")]).toEqual([null, null]);
    expect(texto()).toContain("Fevereiro 2027");
  });
});

describe("a lista de lojas", () => {
  it("sem acesso à loja: nem linha, nem janela, e o endereço fica limpo", async () => {
    await abrir({ dia: "2027-02-10", conta: "c-e2", loja: "e9" });
    expect([linha(), id("cal-balao")]).toEqual([null, null]);
    expect(limpezas).toBe(1);
  });

  it("app abrindo pelo aviso: espera a lista chegar", async () => {
    mockAuth = { ...mockAuth, availableCompanies: [], companiesLoading: true };
    await abrir(DA_SOL);
    expect([linha(), limpezas]).toEqual([null, 0]);
    mockAuth = { ...mockAuth, availableCompanies: LOJAS, companiesLoading: false };
    await redesenhar();
    expect(linha()).not.toBeNull();
    expect(limpezas).toBe(1);
  });

  it("a lista não veio: pede uma vez e, sem ela, segue sem a linha", async () => {
    mockAuth = { ...mockAuth, availableCompanies: [] };
    await abrir(DA_SOL);
    await act(async () => { await new Promise((r) => setTimeout(r, 1600)); });
    await espera();
    expect(mockAuth.loadCompanies).toHaveBeenCalledTimes(1);
    expect([linha(), limpezas]).toEqual([null, 1]);
  });
});

describe("regras", () => {
  const sessao = { companyId: "e1", consolidado: false, empresas: LOJAS, listaPronta: false };
  it("de quem é o link", () => {
    expect(destinoDoLink("e2", sessao)).toEqual({ caso: "outra", id: "e2", nome: "Loja Sol" });
    expect(destinoDoLink("e2", { ...sessao, companyId: null })).toEqual({ caso: "esperar" });
    expect(destinoDoLink("e2", { ...sessao, empresas: [], listaPronta: true })).toEqual({ caso: "ignorar" });
  });
  it("a frase não repete o ponto; a rota leva tudo, com a loja", () => {
    expect(fraseDaOutraLoja({ conta: "x" }, "Loja Sol Ltda.")).toBe("Esta conta é da Loja Sol Ltda.");
    expect(rotaDoLink(DA_SOL)).toBe("/financeiro?tab=calendario&dia=2027-02-10&conta=c-e2&loja=e2");
    expect(rotaDoLink({ atrasadas: true, loja: "e2" })).toBe("/financeiro?tab=calendario&ver=atrasadas&loja=e2");
  });
});
