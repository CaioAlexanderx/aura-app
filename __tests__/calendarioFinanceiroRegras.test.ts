// Calendário do Financeiro (28/12/2026): regras puras e leitura da resposta.
jest.mock("@/services/api", () => ({ request: jest.fn(async () => ({})) }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({}) }));
import { request } from "@/services/api";
import { calendarioFinanceiroApi, lerCalendario, type ContaDoCalendario, type ParcelaDoCalendario } from "@/services/calendarioFinanceiroApi";
import {
  MOD_CALENDARIO, acharConta, cortarDia, dataLonga, dataValida, dinheiro, gradeDoMes, hojeEmSaoPaulo, itensAtrasados, itensDoDia, mudarConta,
  parcelasDoDia, periodoDaGrade, resumoDoMes, rotuloDoCrediario, seloDaConta, semanaDe, situacaoDaParcela, somarDias, somarMeses, textoDoAtraso, totaisDoDia,
} from "@/components/calendario-financeiro/regras";
import { pontosDoDia } from "@/components/calendario-financeiro/MesNoCelular";
import { lugarDoBalao } from "@/components/calendario-financeiro/pecas";
import { MODULE_PLAN_MAP, PERM_TO_MODULES, computeVisibleModules } from "@/hooks/useVisibleModules";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));

const HOJE = "2027-01-12";
const conta = (o: Partial<ContaDoCalendario>): ContaDoCalendario => ({
  id: "c1", company_id: "e1", company_name: null, type: "expense", description: "Internet", category: "Fixas", amount: 129.9, due_date: HOJE, status: "pending",
  paid_at: null, payment_method: null, atrasada: false, recurrence_type: null, recurrence_group_id: null, editavel: true, ...o,
});
const parcela = (o: Partial<ParcelaDoCalendario>): ParcelaDoCalendario => ({
  id: "p1", company_id: "e1", company_name: null, customer_id: "k1", customer_name: "Cliente Um", numero: 1, de: 3, valor: 200, restante: 200, due_date: "2027-01-15", situacao: "aberta", ...o,
});
const dados = lerCalendario({
  periodo: { start: "2026-12-27", end: "2027-02-06" }, hoje: HOJE,
  contas: [
    conta({ id: "paga", due_date: "2027-01-05", description: "Aluguel", amount: 2800, status: "confirmed" }),
    conta({ id: "atr", due_date: "2027-01-08", description: "Fornecedor A", amount: 1460, atrasada: true }),
    conta({ id: "hoje1" }), conta({ id: "hojepaga", status: "confirmed", amount: 10 }),
    conta({ id: "rec", type: "income", description: "Boutique", amount: 1240, due_date: "2027-01-14" }),
    conta({ id: "fev", due_date: "2027-02-05", amount: 999 }),
  ],
  crediario: { dias: [
    { data: "2027-01-05", n: 2, total: 330, n_atrasadas: 2, total_atrasado: 330, n_pagas: 4, parcelas: [parcela({ id: "a", due_date: "2027-01-05", situacao: "atrasada", restante: 165 })] },
    { data: "2027-01-15", n: 2, total: 350, n_atrasadas: 0, total_atrasado: 0, n_pagas: 1, parcelas: [parcela({ id: "x", situacao: "paga", restante: 0 }), parcela({ id: "y" }), parcela({ id: "z", restante: 150 })] },
    { data: "2027-02-05", n: 1, total: 77, n_atrasadas: 0, total_atrasado: 0, n_pagas: 0, parcelas: [] },
  ] },
  atrasadas: { contas: [conta({ id: "velha", due_date: "2026-11-03", amount: 50 }), conta({ id: "atr", due_date: "2027-01-08", amount: 1460 })], parcelas: [parcela({ id: "a", due_date: "2027-01-05", situacao: "atrasada", restante: 165 }), parcela({ id: "b", due_date: "2027-01-05", situacao: "atrasada", restante: 165 })], n_contas: 2, n_parcelas: 2, total: 1840 },
}, "2026-12-27", "2027-02-06");

describe("datas", () => {
  it("grade de 42 dias a partir do domingo, dentro do limite de 62 do servidor", () => {
    const g = gradeDoMes("2027-01");
    expect([g.length, g[0], g[5], g[41]]).toEqual([42, "2026-12-27", "2027-01-01", "2027-02-06"]);
    expect(periodoDaGrade("2027-01")).toEqual({ start: "2026-12-27", end: "2027-02-06" });
    expect(semanaDe(HOJE)).toEqual(["2027-01-10", "2027-01-11", "2027-01-12", "2027-01-13", "2027-01-14", "2027-01-15", "2027-01-16"]);
  });
  it("texto do dia e contas não dependem do fuso do aparelho", () => {
    expect(dataLonga(HOJE)).toBe("terça, 12 de janeiro");
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect([somarMeses("2027-01", -1), somarMeses("2026-12", 1)]).toEqual(["2026-12", "2027-01"]);
    expect(hojeEmSaoPaulo(new Date("2027-01-13T02:30:00Z"))).toBe(HOJE);
    expect([dataValida("2027-02-30"), dataValida("2027-02-28"), dataValida("x")]).toEqual([false, true, false]);
  });
});

describe("contas e parcelas", () => {
  it("selo do prazo", () => {
    const t = (due_date: string, o = {}) => seloDaConta(conta({ due_date, ...o }), HOJE).texto;
    expect([t("2027-01-11"), t("2027-01-08"), t(HOJE), t("2027-01-13"), t("2027-01-15"), t("2027-01-20")])
      .toEqual(["Venceu ontem", "Venceu há 4 dias", "Vence hoje", "Vence amanhã", "Vence em 3 dias", "Vence 20/01"]);
    expect([t(HOJE, { status: "confirmed" }), t(HOJE, { status: "confirmed", type: "income" })]).toEqual(["Pago", "Recebido"]);
  });
  it("parcela atrasa pela situação do servidor (carência), não pela data", () => {
    expect(situacaoDaParcela(parcela({ due_date: "2027-01-10" }), HOJE)).toEqual({ texto: "Venceu 10/01", tom: "breve" });
    expect(situacaoDaParcela(parcela({ due_date: "2027-01-05", situacao: "atrasada" }), HOJE)).toEqual({ texto: "Atrasada há 7 dias", tom: "atraso" });
  });
  it("ordem do dia: em aberto, crediário e pagas; filtro separa", () => {
    expect(itensDoDia(dados, HOJE).map((i) => i.chave)).toEqual(["c-hoje1", "c-hojepaga"]);
    expect(itensDoDia(dados, "2027-01-05").map((i) => i.tom)).toEqual(["atraso", "feito"]);
    expect(itensDoDia(dados, "2027-01-05", "pagar").map((i) => i.chave)).toEqual(["c-paga"]);
    expect(itensDoDia(dados, "2027-01-05", "crediario").map((i) => i.chave)).toEqual(["p-2027-01-05"]);
    expect(totaisDoDia(dados, "2027-01-15")).toEqual({ sai: 0, entra: 350 });
    expect(rotuloDoCrediario({ data: "", n: 0, total: 0, n_atrasadas: 0, total_atrasado: 0, n_pagas: 4, parcelas: [] })).toBe("4 recebidas");
  });
  it("3 linhas cabem; a partir de 4 mostra 2 e o resto", () => {
    expect(cortarDia([1, 2, 3])).toEqual({ visiveis: [1, 2, 3], resto: 0 });
    expect(cortarDia([1, 2, 3, 4])).toEqual({ visiveis: [1, 2], resto: 2 });
  });
  it("pontos do celular", () => {
    expect(pontosDoDia(itensDoDia(dados, "2027-01-05"))).toEqual(["atraso"]);
    expect(pontosDoDia(itensDoDia(dados, HOJE))).toEqual(["pagar"]);
    expect(pontosDoDia([])).toEqual([]);
  });
});

describe("números do mês", () => {
  it("só o mês entra; o atrasado é de qualquer data", () => {
    expect(resumoDoMes(dados, "2027-01")).toEqual({
      pagar: 1589.9, nPagar: 2, pago: 2810, receber: 1920, nReceber: 1, crediario: 680, atrasado: 1840, nContasAtrasadas: 2, nParcelasAtrasadas: 2, previsao: 330.1,
    });
    expect([textoDoAtraso(1, 2), textoDoAtraso(0, 0), dinheiro(1234567.5), dinheiro(0)]).toEqual(["1 conta e 2 parcelas", "Nada atrasado", "1.234.567,50", "0,00"]);
  });
  it("atrasadas em ordem de data, com as parcelas juntas por dia", () => {
    expect(itensAtrasados(dados).map((x) => [x.data, x.item.nome, x.item.valor])).toEqual([["2026-11-03", "Internet", 50], ["2027-01-05", "2 atrasadas", 330], ["2027-01-08", "Internet", 1460]]);
    expect(acharConta(dados, "velha")?.due_date).toBe("2026-11-03");
    expect(parcelasDoDia(dados, "2027-01-15").map((p) => p.id)).toEqual(["y", "z", "x"]);
  });
  it("mudar a data na tela recalcula o atraso", () => {
    const m = mudarConta(dados, "atr", { due_date: "2027-01-20" });
    expect(m.contas.find((c) => c.id === "atr")).toMatchObject({ due_date: "2027-01-20", atrasada: false });
    expect(mudarConta(dados, "nada", {})).toBe(dados);
  });
});

it("resposta incompleta não quebra; crediário null continua null", () => {
  const d = lerCalendario({ hoje: HOJE, contas: [{ id: 1, type: "expense", amount: "10.5", due_date: "2027-01-12T00:00:00Z" }], crediario: null }, "a", "b");
  expect(d.contas[0]).toMatchObject({ id: "1", amount: 10.5, due_date: HOJE, status: "pending", editavel: true });
  expect([d.crediario, d.atrasadas.total, d.periodo.start]).toEqual([null, 0, "a"]);
});

it("rotas do contrato", async () => {
  await calendarioFinanceiroApi.daEmpresa("e1", "2027-01-01", "2027-01-31");
  await calendarioFinanceiroApi.consolidado("2027-01-01", "2027-01-31");
  expect((request as jest.Mock).mock.calls.map((c) => c[0])).toEqual([
    "/companies/e1/financeiro/calendario?start=2027-01-01&end=2027-01-31", "/me/financeiro/calendario?start=2027-01-01&end=2027-01-31",
  ]);
});

it("o balão nasce dentro do dia e nunca sai da tela", () => {
  const tela = { w: 1440, h: 900 }, b = { w: 316, h: 360 };
  expect(lugarDoBalao({ left: 300, right: 460, top: 200 }, tela, b)).toEqual({ left: 308, top: 232 });
  expect(lugarDoBalao({ left: 1250, right: 1410, top: 200 }, tela, b)).toEqual({ left: 1086, top: 232 });
  expect(lugarDoBalao({ left: 300, right: 460, top: 700 }, tela, b)).toEqual({ left: 308, top: 368 });
  expect(lugarDoBalao({ left: 300, right: 460, top: 300 }, { w: 1440, h: 600 }, b).top).toBe(228);
});

it("financeiro.calendario: Essencial, pela permissão do Financeiro", () => {
  expect(MODULE_PLAN_MAP[MOD_CALENDARIO]).toBe("essencial");
  expect(PERM_TO_MODULES.financeiro).toContain(MOD_CALENDARIO);
  expect(computeVisibleModules("essencial", null, null).has(MOD_CALENDARIO)).toBe(true);
  expect(computeVisibleModules("negocio", null, { is_owner: false, permissions: { pdv: true } } as any).has(MOD_CALENDARIO)).toBe(false);
});
