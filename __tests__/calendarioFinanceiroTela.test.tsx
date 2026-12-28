// Calendário do Financeiro (28/12/2026): a aba e as janelas de verdade, no DOM,
// contra respostas no formato do contrato. Confere o que cada gesto GRAVA e que
// o Financeiro e o Painel são avisados para reler.
import React from "react";
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("@/components/Icon", () => ({ Icon: () => null }));
jest.mock("react-native-svg", () => { const S = () => null; return { __esModule: true, default: S, Svg: S, Path: S, Circle: S, Rect: S, Line: S, G: S }; });
jest.mock("@/components/EmptyState", () => ({ EmptyState: ({ title }: any) => title }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), warning: jest.fn() } }));
jest.mock("@/services/webPush", () => ({ estadoDoAviso: jest.fn(async () => "inativo"), ativarAviso: jest.fn(async () => "ativo"), desativarAviso: jest.fn(async () => "inativo") }));
const mockPush = jest.fn();
let mockPath = "/financeiro";
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }), usePathname: () => mockPath }));

let mockTxProps: any = null;
jest.mock("@/components/screens/financeiro/TransactionModal", () => ({ TransactionModal: (p: any) => { mockTxProps = p; return null; } }));
let mockRecProps: any = null;
jest.mock("@/components/screens/clientes/ReceberPagamentoModal", () => ({ ReceberPagamentoModal: (p: any) => { mockRecProps = p; return null; } }));
jest.mock("@/services/creditApi", () => ({ creditApi: { getCustomerHistory: jest.fn(async () => ({ balance: 540 })) } }));

let mockLargura = 1300;
jest.mock("react-native", () => Object.assign({}, jest.requireActual("react-native"), { useWindowDimensions: () => ({ width: mockLargura, height: 900, scale: 1, fontScale: 1 }) }));

let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: (sel: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth) }));

let mockResposta: any;
const mockUrls: string[] = [];
jest.mock("@/services/api", () => {
  class ApiError extends Error { status = 0; }
  return {
    ApiError,
    request: jest.fn(async (url: string, o: any) => {
      mockUrls.push((o?.method || "GET") + " " + url);
      if (url.includes("/financeiro/calendario")) {
        const q = new URLSearchParams(url.split("?")[1]);
        return { ...mockResposta, periodo: { start: q.get("start"), end: q.get("end") } };
      }
      if (url.endsWith("/preferences")) return { preferences: { loja_conta_atrasada: false } };
      if (/categor/i.test(url)) return { categories: [{ id: "k-mkt", kind: "expense", name: "Marketing", color: null, is_system: false, manual: true, archived_at: null, subcategories: [] }] };
      return {};
    }),
    companiesApi: { updateTransaction: jest.fn(async () => ({})), createTransaction: jest.fn(async () => ({})) },
  };
});

import { companiesApi, request } from "@/services/api";
import { creditApi } from "@/services/creditApi";
import { toast } from "@/components/Toast";
import { ativarAviso } from "@/services/webPush";
import { AbaCalendario, type LinkDoCalendario } from "@/components/calendario-financeiro/AbaCalendario";
import { useValoresOcultosStore } from "@/stores/valoresOcultos";

const act = (React as any).act || require("react-dom/test-utils").act;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const conta = (o: any) => ({
  id: "c1", company_id: "e1", company_name: null, type: "expense", description: "Internet", category: "Fixas", amount: 129.9, due_date: "2027-01-12", status: "pending",
  paid_at: null, payment_method: null, atrasada: false, recurrence_type: null, recurrence_group_id: null, editavel: true, ...o,
});
const parc = (o: any) => ({ id: "p1", company_id: "e1", company_name: null, customer_id: "k1", customer_name: "Cliente Um", numero: 1, de: 3, valor: 200, restante: 150, due_date: "2027-01-15", situacao: "aberta", ...o });
const RESPOSTA = () => ({
  hoje: "2027-01-12",
  contas: [
    conta({ recurrence_type: "monthly" }), conta({ id: "c2", description: "Fornecedor B", amount: 2150 }),
    conta({ id: "c3", description: "Aluguel", amount: 2800, due_date: "2027-01-05", status: "confirmed", paid_at: "2027-01-05" }),
    conta({ id: "c4", description: "Fornecedor A", amount: 1460, due_date: "2027-01-08", atrasada: true }),
    conta({ id: "c5", description: "Pedido 10", type: "income", amount: 90, due_date: "2027-01-20", editavel: false }),
    ...[1, 2, 3, 4].map((n) => conta({ id: "m" + n, description: "Cheio " + n, due_date: "2027-01-22", amount: n })),
  ],
  crediario: { dias: [{ data: "2027-01-15", n: 1, total: 150, n_atrasadas: 0, total_atrasado: 0, n_pagas: 1, parcelas: [parc({}), parc({ id: "p2", customer_id: "k2", customer_name: "Cliente Dois", situacao: "paga", restante: 0 })] }] },
  atrasadas: { contas: [conta({ id: "c4", description: "Fornecedor A", amount: 1460, due_date: "2027-01-08", atrasada: true })], parcelas: [], n_contas: 1, n_parcelas: 0, total: 1460 },
});

let root: any, host: HTMLElement, qc: QueryClient;
const espera = async (n = 6) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
async function montar(link: LinkDoCalendario | null = { dia: "2027-01-12" }, props: any = {}) {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  const Tela = (p: any) => <QueryClientProvider client={qc}><AbaCalendario link={link} {...props} {...p} /></QueryClientProvider>;
  await act(async () => { root.render(<Tela />); });
  await espera();
  return { render: async (p: any) => { await act(async () => { root.render(<Tela {...p} />); }); await espera(); } };
}
const id = (t: string) => document.querySelector('[data-testid="' + t + '"]') as HTMLElement | null;
const texto = () => document.body.textContent || "";
async function toca(el: HTMLElement | null) {
  if (!el) throw new Error("elemento ausente");
  await act(async () => { el.click(); });
  await espera(3);
}
const porNome = (nome: string) => Array.from(document.querySelectorAll("button,[role=button],[role=switch]")).find((e) => e.getAttribute("aria-label") === nome || e.textContent === nome) as HTMLElement | null;
async function digita(el: any, v: string) {
  const proto = el.tagName === "SELECT" ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  await act(async () => {
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, v);
    el.dispatchEvent(new Event(el.tagName === "SELECT" ? "change" : "input", { bubbles: true }));
  });
  await espera(1);
}

beforeEach(() => {
  jest.clearAllMocks();
  mockUrls.length = 0; mockLargura = 1300; mockPath = "/financeiro"; mockTxProps = null; mockRecProps = null;
  mockResposta = RESPOSTA();
  mockAuth = { company: { id: "e1", member_role: "owner" }, token: "t", isDemo: false, consolidatedView: false, companyCount: 2, refreshMe: jest.fn(async () => {}) };
  window.localStorage.clear();
  useValoresOcultosStore.setState({ ocultos: false });
});
afterEach(async () => { await act(async () => { root.unmount(); }); host.remove(); });

describe("computador", () => {
  it("pede as 6 semanas do mês do link, mostra números, linhas e '+N mais'; revalida o plano", async () => {
    await montar();
    expect(mockUrls).toContain("GET /companies/e1/financeiro/calendario?start=2026-12-27&end=2027-02-06");
    expect(texto()).toContain("Janeiro 2027");
    expect(texto()).toContain("A pagar em janeiro");
    expect(texto()).toContain("R$ 3.749,90");
    expect(texto()).toContain("1 conta");
    expect(texto()).toContain("Faltam R$ 3.509,90");
    expect(id("cal-item-c-c4")!.getAttribute("aria-label")).toBe("Conta a pagar: Fornecedor A, R$ 1.460,00, atrasado");
    expect(id("cal-mais-2027-01-22")!.textContent).toBe("+2 mais");
    expect(document.querySelectorAll("[data-cal-dia]").length).toBe(42);
    expect(mockAuth.refreshMe).toHaveBeenCalled();
  });

  it("Paguei grava o mesmo PATCH do Financeiro e manda reler Financeiro, Painel e calendário", async () => {
    await montar();
    const inv = jest.spyOn(qc, "invalidateQueries");
    await toca(id("cal-item-c-c2"));
    expect(texto()).toContain("Vence hoje");
    await toca(id("cal-paguei"));
    expect(texto()).toContain("Pago?");
    await toca(porNome("Dinheiro"));
    await toca(id("cal-confirmar"));
    expect(companiesApi.updateTransaction).toHaveBeenCalledWith("e1", "c2", { status: "confirmed", paid_at: "2027-01-12", payment_method: "cash", paid_amount: 2150 });
    expect(toast.success).toHaveBeenCalledWith("Marcado como pago.");
    const chaves = inv.mock.calls.map((c: any) => c[0].queryKey[0]);
    expect(chaves).toEqual(expect.arrayContaining(["transactions", "transactions-board", "dashboard", "calendario-financeiro", "me-transactions"]));
    expect(id("cal-balao")).toBeNull();
  });

  it("nova data, desfazer, nome e valor corrigidos na própria janela", async () => {
    await montar();
    await toca(id("cal-item-c-c4"));
    await digita(id("cal-nome"), "Fornecedor AA");
    await act(async () => { id("cal-nome")!.focus(); id("cal-nome")!.blur(); });
    await espera(3);
    expect(companiesApi.updateTransaction).toHaveBeenLastCalledWith("e1", "c4", { description: "Fornecedor AA" });
    await digita(id("cal-valor"), "150000");
    await act(async () => { id("cal-valor")!.focus(); id("cal-valor")!.blur(); });
    await espera(3);
    expect(companiesApi.updateTransaction).toHaveBeenLastCalledWith("e1", "c4", { amount: 1500 });
    await toca(id("cal-nova-data"));
    await digita(id("cal-data"), "2027-01-20");
    await toca(id("cal-salvar-data"));
    expect(companiesApi.updateTransaction).toHaveBeenLastCalledWith("e1", "c4", { due_date: "2027-01-20" });
    expect(toast.success).toHaveBeenLastCalledWith("Vencimento mudou para 20/01.");
    await toca(id("cal-item-c-c3"));
    await toca(id("cal-desfazer"));
    expect(companiesApi.updateTransaction).toHaveBeenLastCalledWith("e1", "c3", { status: "pending" });
    expect(toast.success).toHaveBeenLastCalledWith("Baixa desfeita.");
  });

  it("servidor recusou: avisa, mantém a janela e relê", async () => {
    (companiesApi.updateTransaction as jest.Mock).mockRejectedValueOnce(new Error("Não pode."));
    await montar();
    await toca(id("cal-item-c-c2")); await toca(id("cal-paguei")); await toca(id("cal-confirmar"));
    expect(toast.error).toHaveBeenCalledWith("Não pode.");
    expect(id("cal-balao")).not.toBeNull();
  });

  it("clicar no vazio lança a conta em aberto naquele dia", async () => {
    await montar();
    await toca(id("cal-vazio-2027-01-14"));
    expect(texto()).toContain("quinta, 14 de janeiro");
    await toca(id("cal-salvar"));
    expect(toast.error).toHaveBeenCalledWith("Informe um valor válido");
    await digita(id("cal-campo-Valor (R$)"), "12345");
    await toca(porNome("Repete: Todo mês"));
    await toca(id("cal-salvar"));
    expect(companiesApi.createTransaction).toHaveBeenCalledWith("e1", expect.objectContaining({
      type: "expense", amount: 123.45, description: "Conta a pagar", due_date: "2027-01-14", status: "pending", recurrence_type: "monthly",
    }));
    expect(toast.success).toHaveBeenCalledWith("Conta lançada para 14/01.");
  });

  it("Mais opções leva o que já foi preenchido; na conta, abre a edição", async () => {
    await montar();
    await toca(id("cal-vazio-2027-01-14"));
    await digita(id("cal-campo-Descrição"), "Água");
    await toca(id("cal-mais-opcoes"));
    expect(mockTxProps.valoresIniciais).toMatchObject({ type: "expense", description: "Água", due_date: "2027-01-14" });
    await act(async () => { mockTxProps.onClose(); });
    await espera(2);
    await toca(id("cal-item-c-c1"));
    await toca(id("cal-mais-opcoes"));
    expect(mockTxProps.editTransaction).toMatchObject({ id: "c1", desc: "Internet", amount: 129.9, employee_id: null });
  });

  it("arrastar muda o vencimento; conta de pedido e conta paga não arrastam", async () => {
    await montar();
    expect(id("cal-item-c-c2")!.getAttribute("draggable")).toBe("true");
    expect(id("cal-item-c-c5")!.getAttribute("draggable")).toBeNull();
    expect(id("cal-item-c-c3")!.getAttribute("draggable")).toBeNull();
    const soltar: any = new Event("drop", { bubbles: true });
    soltar.dataTransfer = { getData: () => "c2" };
    await act(async () => { id("cal-dia-2027-01-18")!.dispatchEvent(soltar); });
    await espera(3);
    expect(companiesApi.updateTransaction).toHaveBeenCalledWith("e1", "c2", { due_date: "2027-01-18" });
  });

  it("parcelas: Receber abre o recebimento do cliente com o que falta; links para o Crediário", async () => {
    await montar();
    await toca(id("cal-item-p-2027-01-15"));
    expect(texto()).toContain("1 parcela em aberto");
    expect(texto()).toContain("Parcela 1 de 3");
    await toca(id("cal-receber-p1"));
    expect(creditApi.getCustomerHistory).toHaveBeenCalledWith("e1", "k1");
    expect(mockRecProps).toMatchObject({ customerId: "k1", balance: 540, valorInicial: 150 });
    await act(async () => { mockRecProps.onSuccess(390); mockRecProps.onClose(); });
    await espera(2);
    await toca(porNome("Abrir a ficha de Cliente Um"));
    expect(mockPush).toHaveBeenCalledWith("/crediario?cliente=k1&parcela=p1");
    await toca(id("cal-item-p-2027-01-15"));
    await toca(porNome("Ver as parcelas de 15/01 no Crediário ›"));
    expect(mockPush).toHaveBeenLastCalledWith("/crediario?vencimento=2027-01-15");
  });

  it("no Studio não há link para o Crediário do varejo", async () => {
    mockPath = "/studio/gestao/financeiro";
    await montar();
    await toca(id("cal-item-p-2027-01-15"));
    expect(porNome("Abrir a ficha de Cliente Um")).toBeUndefined();
    expect(texto()).not.toContain("no Crediário");
  });

  it("+N mais abre o dia inteiro; conta de pedido não oferece ações", async () => {
    await montar();
    await toca(id("cal-mais-2027-01-22"));
    expect(id("cal-balao")!.textContent).toContain("Cheio 4");
    await toca(id("cal-fechar"));
    await toca(id("cal-item-c-c5"));
    expect(id("cal-paguei")).toBeNull();
    expect(id("cal-balao")!.textContent).toContain("muda pelo próprio pedido");
  });

  it("filtros, legenda e tudo de crediário somem sem crediário", async () => {
    mockResposta.crediario = null;
    await montar();
    expect(id("cal-filtro-crediario")).toBeNull();
    expect(texto()).not.toMatch(/credi/i);
    expect(texto()).toContain("1 conta em aberto");
    await toca(id("cal-filtro-receber"));
    expect(id("cal-item-c-c1")).toBeNull();
    expect(id("cal-item-c-c5")).not.toBeNull();
  });

  it("consolidado: só leitura, com a loja", async () => {
    mockAuth.consolidatedView = true;
    mockResposta.contas = mockResposta.contas.map((c: any) => ({ ...c, company_name: "Loja Centro" }));
    await montar();
    expect(mockUrls.some((u) => u.startsWith("GET /me/financeiro/calendario?start=2026-12-27"))).toBe(true);
    expect(texto()).toContain("Visão consolidada · 2 empresas");
    expect(id("cal-nova-conta")).toBeNull();
    expect(id("cal-vazio-2027-01-14")).toBeNull();
    expect(id("cal-item-c-c2")!.getAttribute("draggable")).toBeNull();
    await toca(id("cal-item-c-c2"));
    expect(id("cal-balao")!.textContent).toContain("Loja Centro");
    expect(id("cal-paguei")).toBeNull();
    expect(id("cal-mais-opcoes")).toBeNull();
  });

  it("valores ocultos: nem na grade, nem nos números, nem na leitura de tela", async () => {
    useValoresOcultosStore.setState({ ocultos: true });
    await montar();
    await toca(id("cal-item-c-c2"));
    expect(document.body.innerHTML).not.toMatch(/2\.150|1\.460|3\.749/);
    expect(texto()).toContain("R$ ••••");
  });

  it("links: conta, parcelas e atrasadas; o endereço é limpo uma vez", async () => {
    const limpar = jest.fn();
    await montar({ dia: "2027-01-08", conta: "c4" }, { onLinkAtendido: limpar });
    expect(id("cal-balao")!.textContent).toContain("Venceu há 4 dias");
    expect(limpar).toHaveBeenCalledTimes(1);
    await act(async () => { root.unmount(); }); host.remove();
    await montar({ dia: "2027-01-15", parcelas: true });
    expect(id("cal-balao")!.textContent).toContain("Crediário · 15 de janeiro");
    await act(async () => { root.unmount(); }); host.remove();
    await montar({ atrasadas: true });
    expect(id("cal-atrasadas")!.textContent).toContain("1 conta · R$ 1.460,00 em aberto");
    await toca(id("cal-voltar-ao-mes"));
    expect(id("cal-atrasadas")).toBeNull();
  });

  it("avisos: convite liga o aparelho; o painel muda um tipo por vez", async () => {
    await montar();
    expect(texto()).toContain("Saiba antes de cada conta vencer");
    await toca(porNome("Ligar avisos"));
    expect(ativarAviso).toHaveBeenCalledWith("e1");
    expect(id("cal-convite")).toBeNull();
    await toca(id("cal-abrir-avisos"));
    expect(id("cal-avisos")!.textContent).toContain("O que me avisa");
    expect(porNome("Conta atrasada")!.getAttribute("aria-checked")).toBe("false");
    await toca(porNome("Conta a pagar vencendo"));
    expect(request).toHaveBeenCalledWith("/companies/e1/notifications/preferences", { method: "PUT", body: { preferences: { loja_conta_vencendo: false } } });
  });

  it("mês vazio convida a clicar num dia; trocar de mês pede o mês novo", async () => {
    mockResposta.contas = []; mockResposta.crediario = { dias: [] };
    await montar();
    expect(texto()).toContain("Nenhuma conta em janeiro. Clique num dia para lançar a primeira.");
    await toca(id("cal-mes-seguinte"));
    expect(texto()).toContain("Fevereiro 2027");
    expect(mockUrls).toContain("GET /companies/e1/financeiro/calendario?start=2027-01-31&end=2027-03-13");
  });
});

describe("celular", () => {
  beforeEach(() => { mockLargura = 390; });

  it("grade com pontos, lista do dia e botão Nova conta", async () => {
    const t = await montar();
    expect(texto()).toContain("Hoje · terça, 12 de janeiro");
    expect(texto()).toContain("Sai R$ 2.279,90");
    expect(texto()).toContain("Fixas · Recorrente · Vence hoje");
    expect(id("cal-dia-2027-01-08")!.getAttribute("aria-label")).toBe("sexta, 8 de janeiro: atrasado");
    await toca(id("cal-dia-2027-01-15"));
    expect(texto()).toContain("Crediário · 1 parcela");
    expect(texto()).toContain("1 já recebida");
    await toca(id("cal-dia-2027-01-19"));
    expect(texto()).toContain("Nada vence neste dia.");
    await t.render({ pedirNova: 1 });
    expect(texto()).toContain("terça, 19 de janeiro");
    expect(id("cal-salvar")).not.toBeNull();
  });

  it("tocar numa linha da conta altera e salva sozinho", async () => {
    await montar();
    await toca(id("cal-item-c-c1"));
    expect(texto()).toContain("Toque em uma linha para alterar. Salva sozinho.");
    expect(texto()).toContain("Todo mês");
    await toca(id("cal-linha-descricao"));
    await digita(id("cal-nome"), "Internet nova");
    await act(async () => { id("cal-nome")!.focus(); id("cal-nome")!.blur(); });
    await espera(3);
    expect(companiesApi.updateTransaction).toHaveBeenCalledWith("e1", "c1", { description: "Internet nova" });
    await toca(id("cal-linha-categoria"));
    await digita(id("cal-categoria"), "Marketing");
    expect(companiesApi.updateTransaction).toHaveBeenLastCalledWith("e1", "c1", expect.objectContaining({ category: "Marketing", category_id: "k-mkt" }));
  });

  it("avisos abrem em tela própria", async () => {
    await montar();
    await toca(id("cal-abrir-avisos"));
    expect(texto()).toContain("Como chega no celular");
    await toca(porNome("Voltar ao Calendário"));
    expect(id("aba-calendario")).not.toBeNull();
  });
});
