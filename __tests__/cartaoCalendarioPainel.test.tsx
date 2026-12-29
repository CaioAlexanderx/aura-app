// ============================================================
// Cartão "Calendário de contas" do Painel (28/12/2026)
// As regras da semana e o cartão nos dois desenhos (computador e celular),
// no consolidado, sem crediário e com a rota fora do ar. Dados inventados,
// os mesmos do mockup (hoje = terça, 12/01/2027).
// ============================================================
import React from "react";
import fs from "fs";
import path from "path";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { CalendarioFinanceiro } from "@/services/calendarioFinanceiroApi";
import {
  casaDoDia, diaInicial, diasDaSemana, linhasAtrasadas, linhasDoDia, rotaNoCalendario, rotuloDaCasa, textoDaFaixa, textoDaSemana,
} from "@/components/calendario-financeiro/semanaDoPainel";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
const mockPush = jest.fn();
jest.mock("expo-router", () => ({ useRouter: () => ({ push: mockPush }) }));
const mockErro = jest.fn();
jest.mock("@/components/Toast", () => ({ toast: { error: (...a: any[]) => mockErro(...a), success: jest.fn() } }));
let mockOcultos = false;
jest.mock("@/stores/valoresOcultos", () => ({
  useValoresOcultos: () => ({ ocultos: mockOcultos, m: (v: string) => (mockOcultos ? "R$ ••••" : v) }),
}));
let mockResposta: (a: { start: string; end: string }) => any = () => ({});
const mockRefetch = jest.fn();
jest.mock("@/hooks/useCalendarioFinanceiro", () => ({
  CHAVE_DO_CALENDARIO: "calendario-financeiro",
  useCalendarioFinanceiro: (a: any) => ({ consolidado: false, companyId: "loja-1", isError: false, refetch: mockRefetch, ...mockResposta(a) }),
}));
let mockJanelas: any = null;
jest.mock("@/components/calendario-financeiro/JanelasDoCalendario", () => ({ JanelasDoCalendario: (p: any) => { mockJanelas = p; return null; } }));
let mockLargura = 1200;
jest.mock("react-native", () => ({ ...jest.requireActual("react-native"), useWindowDimensions: () => ({ width: mockLargura, height: 800 }) }));

import { CartaoCalendarioPainel } from "@/components/calendario-financeiro/CartaoCalendarioPainel";

const HOJE = "2027-01-12";
const conta = (id: string, due_date: string, type: "expense" | "income", description: string, amount: number, over: any = {}) => ({
  id, company_id: "loja-1", company_name: "Loja Centro", type, description, category: "Fornecedores", amount, due_date,
  status: "pending", paid_at: null, payment_method: null, atrasada: due_date < HOJE, recurrence_type: null, recurrence_group_id: null, editavel: true, ...over,
});
const parcela = (id: string, due_date: string, restante: number, situacao: string, over: any = {}) => ({
  id, company_id: "loja-1", company_name: "Loja Centro", customer_id: "cli-" + id, customer_name: "Cliente " + id, numero: 1, de: 3,
  valor: restante, restante, due_date, situacao, ...over,
});
const dia = (data: string, parcelas: any[]) => {
  const abertas = parcelas.filter((p) => p.situacao !== "paga"); const atr = parcelas.filter((p) => p.situacao === "atrasada");
  const soma = (ps: any[]) => ps.reduce((a, p) => a + p.restante, 0);
  return { data, n: abertas.length, total: soma(abertas), n_atrasadas: atr.length, total_atrasado: soma(atr), n_pagas: parcelas.length - abertas.length, parcelas };
};
const malhas = conta("m", "2027-01-08", "expense", "Malhas Sul", 1460);
const atrasadas = [parcela("p1", "2027-01-05", 180, "atrasada"), parcela("p2", "2027-01-05", 150, "atrasada")];
function calendario(over: any = {}): CalendarioFinanceiro {
  return {
    periodo: { start: "2027-01-10", end: "2027-01-16" }, hoje: HOJE,
    contas: [
      conta("e", "2027-01-10", "expense", "Energia", 412.6, { status: "confirmed" }),
      conta("i", HOJE, "expense", "Internet", 129.9, { category: "Fixas", recurrence_type: "monthly" }),
      conta("j", HOJE, "expense", "Contador", 350, { status: "confirmed" }),
      conta("b", "2027-01-14", "income", "Boutique Lis", 1240),
    ],
    crediario: { dias: [
      // dia 10 ainda na carência: aberta, não atrasada.
      dia("2027-01-10", [parcela("c1", "2027-01-10", 470, "aberta")]),
      dia(HOJE, [parcela("h1", HOJE, 300, "aberta"), parcela("h2", HOJE, 250, "aberta"), parcela("h3", HOJE, 90, "paga")]),
      dia("2027-01-15", [parcela("f1", "2027-01-15", 200, "paga")]),
    ] },
    atrasadas: { contas: [malhas], parcelas: atrasadas, n_contas: 1, n_parcelas: 2, total: 1790 },
    ...over,
  } as any;
}

describe("a semana", () => {
  test("começa no domingo e diz o período como no mockup", () => {
    expect(diasDaSemana(HOJE, 0)[0]).toBe("2027-01-10");
    expect(textoDaSemana(diasDaSemana(HOJE, 0))).toBe("10 a 16 de janeiro");
    expect(textoDaSemana(diasDaSemana(HOJE, 3))).toBe("31 de jan a 6 de fev");
    expect(diaInicial(HOJE, 0)).toBe(HOJE);
    expect(diaInicial(HOJE, -1)).toBe("2027-01-03");
  });
  test("o que cada casa mostra", () => {
    const d = calendario();
    expect(casaDoDia(d, HOJE)).toMatchObject({ hoje: true, linhas: [{ icone: "sai", valor: 129.9 }, { icone: "entra", valor: 550 }], pontos: ["pagar", "crediario"] });
    // na carência não é atraso; a conta já paga não pesa
    expect(casaDoDia(d, "2027-01-10")).toMatchObject({ linhas: [{ icone: "entra", valor: 470 }], pontos: ["crediario"] });
    expect(casaDoDia(d, "2027-01-15")).toMatchObject({ linhas: [{ icone: "ok", valor: null }], pontos: ["feito"] });
    expect(casaDoDia(d, "2027-01-13")).toMatchObject({ linhas: [], pontos: [] });
    const vencido = calendario({ contas: [malhas], crediario: { dias: [dia("2027-01-08", [parcela("x", "2027-01-08", 40, "atrasada")])] } });
    expect(casaDoDia(vencido, "2027-01-08")).toMatchObject({ linhas: [{ icone: "alerta", valor: 1500 }], pontos: ["atraso"] });
    expect(rotuloDaCasa(casaDoDia(d, HOJE), (n) => "R$ " + n)).toBe("Hoje, terça, 12 de janeiro, sai R$ 129.9, entra R$ 550");
  });
  test("linhas do dia: em aberto, crediário e pagas", () => {
    const ls = linhasDoDia(calendario(), HOJE, false);
    expect(ls.map((l) => l.nome)).toEqual(["Internet", "Crediário · 2 parcelas", "Contador"]);
    expect(ls[0]).toMatchObject({ situacao: "Vence hoje", acao: "Paguei", cor: "breve" });
    expect(ls[0].meta).toContain("Recorrente");
    expect(ls[1]).toMatchObject({ meta: "1 já recebida", situacao: "Vencem hoje", acao: "Ver parcelas", valor: 550 });
    expect(ls[2]).toMatchObject({ situacao: "Pago", acao: null, resolvida: true });
  });
  test("textos da situação, inclusive no singular", () => {
    const d = calendario({ contas: [conta("o", "2027-01-11", "income", "", 10), conta("a", "2027-01-13", "expense", "Água", 10)] });
    expect(linhasDoDia(d, "2027-01-11", false)[0]).toMatchObject({ nome: "Conta a receber", situacao: "Venceu ontem", acao: "Recebi" });
    expect(linhasDoDia(d, "2027-01-13", false)[0]).toMatchObject({ situacao: "Vence amanhã", situacaoCurta: "A pagar" });
    expect(linhasDoDia(calendario({ contas: [] }), "2027-01-10", false)[0]).toMatchObject({ nome: "Crediário · 1 parcela", situacao: "Venceu 10/01", cor: "breve" });
  });
  test("lançamento de pedido abre, mas não dá baixa por aqui", () => {
    expect(linhasDoDia(calendario({ contas: [conta("x", HOJE, "income", "Pedido", 10, { editavel: false })], crediario: null }), HOJE, false)[0].acao).toBeNull();
  });
  test("atrasadas de qualquer data, com as parcelas juntas por dia", () => {
    const ls = linhasAtrasadas(calendario(), false);
    expect(ls.map((l) => l.nome)).toEqual(["Malhas Sul", "Crediário · 2 parcelas"]);
    expect(ls[0].situacao).toBe("Venceu 08/01, há 4 dias");
    expect(ls[1]).toMatchObject({ situacao: "Atrasadas desde 05/01", valor: 330, alvo: { tipo: "parcelas", data: "2027-01-05" } });
    expect(textoDaFaixa(calendario())).toBe("1 conta e 2 parcelas atrasadas");
    expect(textoDaFaixa(calendario({ atrasadas: { contas: [], parcelas: [], n_contas: 0, n_parcelas: 0, total: 0 } }))).toBeNull();
  });
  test("links da aba", () => {
    expect(rotaNoCalendario(HOJE, false)).toBe("/financeiro?tab=calendario&dia=2027-01-12");
    expect(rotaNoCalendario(HOJE, true)).toBe("/financeiro?tab=calendario&ver=atrasadas");
  });
});

describe("o cartão", () => {
  const textos = (t: renderer.ReactTestRenderer) => {
    const junta = (n: any): string => (typeof n === "string" ? n : (n?.children || []).map(junta).join(""));
    const raiz = t.toJSON() as any;
    const folhas: string[] = [];
    const anda = (n: any) => { if (!n || typeof n === "string") return; if ((n.children || []).some((c: any) => typeof c === "string")) folhas.push(junta(n)); else (n.children || []).forEach(anda); };
    anda(raiz);
    return folhas.join(" | ");
  };
  const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n: any) => n.props?.testID === id, { deep: false } as any);
  const tocar = (t: renderer.ReactTestRenderer, id: string) => act(() => { porId(t, id)[0].props.onPress(); });
  const montar = () => {
    const qc = new QueryClient();
    let t!: renderer.ReactTestRenderer;
    act(() => { t = renderer.create(<QueryClientProvider client={qc}><CartaoCalendarioPainel /></QueryClientProvider>); });
    return { t, qc };
  };
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date("2027-01-12T15:00:00Z"));
    mockLargura = 1200; mockOcultos = false; mockJanelas = null; mockPush.mockClear(); mockErro.mockClear();
    mockResposta = () => ({ data: calendario() });
  });
  afterEach(() => jest.useRealTimers());

  test("computador: textos do mockup", () => {
    const { t } = montar();
    const txt = textos(t);
    for (const x of ["Calendário de contas", "O que vence nesta semana", "10 a 16 de janeiro", "Nova conta", "1 conta e 2 parcelas atrasadas · R$ 1.790,00",
      "Ver atrasadas", "Ter · hoje", "Hoje · terça, 12 de janeiro", "Sai R$ 129,90 · Entra R$ 550,00", "Paguei", "Ver parcelas",
      "Clique numa conta para abrir e alterar, sem sair do Painel.", "Abrir 12/01 no calendário ›"]) expect(txt).toContain(x);
  });

  test("escolher outro dia, ver atrasadas e voltar", () => {
    const { t } = montar();
    tocar(t, "painel-dia-2027-01-13");
    expect(textos(t)).toContain("quarta, 13 de janeiro | Dia livre. | Nada vence neste dia.");
    tocar(t, "painel-calendario-atrasadas");
    expect(textos(t)).toContain("R$ 1.790,00 em aberto");
    expect(textos(t)).toContain("Malhas Sul");
    tocar(t, "painel-calendario-abrir");
    expect(mockPush).toHaveBeenCalledWith("/financeiro?tab=calendario&ver=atrasadas");
    tocar(t, "painel-calendario-atrasadas");
    expect(textos(t)).toContain("quarta, 13 de janeiro");
  });

  test("abre a conta, as parcelas e a nova conta nas janelas da aba", () => {
    const { t } = montar();
    tocar(t, "painel-linha-c-i");
    expect(mockJanelas).toMatchObject({ somenteLeitura: false, companyId: "loja-1", janela: { tipo: "conta", conta: { id: "i" } } });
    expect(mockJanelas.janela.passo).toBeUndefined();
    tocar(t, "painel-acao-c-i"); // "Paguei" vai direto para a confirmação
    expect(mockJanelas.janela).toMatchObject({ tipo: "conta", conta: { id: "i" }, passo: "confirma" });
    tocar(t, "painel-acao-p-2027-01-12");
    expect(mockJanelas.janela).toEqual({ tipo: "parcelas", data: HOJE });
    tocar(t, "painel-dia-2027-01-15");
    expect(mockJanelas.janela).toBeNull();
    tocar(t, "painel-calendario-nova");
    expect(mockJanelas.janela).toEqual({ tipo: "nova", data: "2027-01-15" });
  });

  test("outra semana: pede o período, não mostra dado da anterior e volta com Hoje", () => {
    const pedidos: string[] = [];
    mockResposta = (a) => { pedidos.push(a.start); return { data: calendario() }; };
    const { t } = montar();
    act(() => { t.root.findAll((n: any) => n.props?.accessibilityLabel === "Próxima semana", { deep: false } as any)[0].props.onPress(); });
    expect(pedidos).toContain("2027-01-17");
    expect(textos(t)).toContain("17 a 23 de janeiro");
    expect(textos(t)).toContain("Carregando…");
    expect(textos(t)).not.toContain("Nada vence neste dia.");
    tocar(t, "painel-calendario-hoje");
    expect(textos(t)).toContain("Hoje · terça, 12 de janeiro");
  });

  test("outra semana que não responde volta para a de hoje", () => {
    mockResposta = (a) => (a.start === "2027-01-10" ? { data: calendario() } : { data: undefined, isError: true });
    const { t } = montar();
    act(() => { t.root.findAll((n: any) => n.props?.accessibilityLabel === "Próxima semana", { deep: false } as any)[0].props.onPress(); });
    expect(textos(t)).toContain("10 a 16 de janeiro");
    expect(mockErro).toHaveBeenCalledTimes(1);
  });

  test("sem dados ou com a rota fora do ar: nada na tela e nenhuma mensagem", () => {
    for (const r of [{ data: undefined, isLoading: true }, { data: undefined, isError: true }]) {
      mockResposta = () => r;
      expect(montar().t.toJSON()).toBeNull();
    }
    expect(mockErro).not.toHaveBeenCalled();
  });

  test("defeito dentro do cartão não derruba o Painel", () => {
    const quieto = jest.spyOn(console, "error").mockImplementation(() => {});
    mockResposta = () => ({ data: { hoje: HOJE } });
    expect(montar().t.toJSON()).toBeNull();
    quieto.mockRestore();
  });

  test("sem crediário, tudo de crediário some", () => {
    mockResposta = () => ({ data: calendario({ crediario: null, atrasadas: { contas: [malhas], parcelas: [], n_contas: 1, n_parcelas: 0, total: 1460 } }) });
    const txt = textos(montar().t);
    expect(txt).not.toMatch(/Credi[áa]rio|parcela/);
    expect(txt).toContain("1 conta atrasada · R$ 1.460,00");
  });

  test("consolidado: a loja na linha, sem Nova conta nem Paguei", () => {
    mockResposta = () => ({ data: calendario(), consolidado: true, companyId: null });
    const { t } = montar();
    const txt = textos(t);
    expect(txt).toContain("Loja Centro · ");
    expect(txt).not.toContain("Nova conta");
    expect(txt).not.toContain("Paguei");
    expect(txt).not.toContain("alterar");
    tocar(t, "painel-linha-c-i");
    expect(mockJanelas.somenteLeitura).toBe(true);
  });

  test("celular: desenho próprio", () => {
    mockLargura = 390;
    const { t } = montar();
    const txt = textos(t);
    expect(txt).toContain("10 a 16 de janeiro");
    expect(txt).not.toContain("O que vence nesta semana");
    expect(txt).not.toContain("Paguei");
    expect(txt).toContain("Nova conta em 12/01");
    expect(txt).toContain("R$ 1.790,00 em aberto | Ver");
    expect(porId(t, "painel-ponto-pagar").length).toBeGreaterThan(0);
    tocar(t, "painel-calendario-atrasadas");
    expect(textos(t)).toContain("Toque numa para abrir.");
    expect(textos(t)).toContain("Voltar");
  });

  test("com os valores escondidos, nenhum número aparece", () => {
    mockOcultos = true;
    expect(textos(montar().t)).not.toMatch(/\d,\d\d/);
  });
});

describe("no Painel", () => {
  const fonte = fs.readFileSync(path.join(__dirname, "..", "app", "(tabs)", "index.tsx"), "utf8");
  const corpo = fs.readFileSync(path.join(__dirname, "..", "components", "painel-vidro", "PainelVidro.tsx"), "utf8");
  test("só com o módulo próprio, fora do demo, logo depois do Resultado", () => {
    expect(fonte).toContain("var verCalendarioDeContas = !isDemo && visibleMods.has(MOD_CALENDARIO);");
    expect(fonte).toContain("{verCalendarioDeContas && <CartaoCalendarioPainel />}");
    expect(corpo).toContain("{p.verCalendario ? <CartaoCalendarioPainel /> : null}");
    const resultado = corpo.indexOf("<Resultado "); const cartao = corpo.indexOf("<CartaoCalendarioPainel />"); const vendas = corpo.indexOf("<UltimasVendas ");
    expect(resultado).toBeGreaterThan(-1);
    expect(resultado).toBeLessThan(cartao);
    expect(cartao).toBeLessThan(vendas);
  });
  test("puxar para atualizar também atualiza o calendário", () => {
    expect(fonte).toContain('queryKey: ["calendario-financeiro"]');
  });
});
