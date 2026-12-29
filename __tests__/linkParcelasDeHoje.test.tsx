// /crediario?parcelas=hoje: a janela de parcelas do Calendário, no dia de hoje (28/12/2026).
import { act } from "react-test-renderer";
import { abrirTela, irPara, mockMundo, passar, porId, prepararOsTestes, provarOLink, textos, type Tela } from "./__fixtures__/linksDosAtalhos/base";
import { CrediarioDeTeste } from "./__fixtures__/linksDosAtalhos/crediario";

const HOJE = "2027-01-12";
const mockCal: { resposta: any; hojeDoServidor: string } = { resposta: null, hojeDoServidor: "2027-01-12" };
const mockPediu = jest.fn();
jest.mock("@/hooks/useCalendarioFinanceiro", () => ({
  useCalendarioFinanceiro: (a: any) => {
    const { company, consolidatedView } = jest.requireMock("@/stores/auth").useAuthStore();
    if (a.enabled === false) return { refetch: jest.fn() };
    mockPediu(a.start, a.end);
    const r = mockCal.resposta;
    const data = r && r.crediario !== undefined ? { hoje: mockCal.hojeDoServidor, periodo: { start: a.start, end: a.end }, contas: [], atrasadas: { parcelas: [] }, crediario: r.crediario } : undefined;
    return { data, isError: !!r?.erro, refetch: jest.fn(), consolidado: consolidatedView, companyId: company?.id || null };
  },
}));
const parcela = (id: string, nome: string, restante: number, loja?: string) => ({ id, customer_id: "11111111-1111-4111-8111-111111111111", customer_name: nome, numero: 1, de: 3, valor: restante, restante, situacao: "aberta", due_date: HOJE, company_name: loja });
const crediario = (loja?: string) => ({ dias: [{ data: HOJE, n: 2, total: 330, parcelas: [parcela("p1", "Ana Exemplo", 170, loja), parcela("p2", "Bia Exemplo", 160, loja)] }] });

prepararOsTestes(["crediario", "vendas"]);
beforeEach(() => { jest.setSystemTime(new Date(HOJE + "T15:00:00Z")); mockCal.resposta = { crediario: crediario() }; mockCal.hojeDoServidor = HOJE; });
const aberta = (t: Tela) => porId(t, "cal-parcela-p1").length > 0;
const fechar = (t: Tela) => { porId(t, "cal-fechar")[0].props.onPress(); };

describe("numa loja", () => {
  provarOLink({ tela: () => CrediarioDeTeste, link: { parcelas: "hoje" }, mod: "crediario", aberta, fechar, noConsolidado: true });
});

test("mostra as parcelas de hoje, e cada uma abre o recebimento de sempre", async () => {
  const t = await abrirTela(CrediarioDeTeste, { parcelas: "hoje" });
  expect(mockPediu).toHaveBeenCalledWith(HOJE, HOJE);
  expect(textos(t)).toContain("2 parcelas em aberto");
  expect(aberta(t)).toBe(true);
  await act(async () => { porId(t, "cal-receber-p2")[0].props.onPress(); });
  await passar();
  expect(porId(t, "stub-receber")[0].props.dados).toMatchObject({ customerName: "Bia Exemplo", valorInicial: 160, balance: 340 });
});

test('"Todas as lojas": a loja em cada parcela, sem Receber', async () => {
  mockCal.resposta = { crediario: crediario("Loja Dois") };
  mockMundo.sessao = { ...mockMundo.sessao, consolidado: true, company: null, mods: ["vendas"] };
  const t = await abrirTela(CrediarioDeTeste, { parcelas: "hoje" });
  expect(textos(t)).toContain("Loja Dois");
  expect(porId(t, "cal-receber-p1")).toHaveLength(0);
});

test('"Todas as lojas": a janela da loja não passa por cima das parcelas; fechou, fica o pedido da loja', async () => {
  mockCal.resposta = { crediario: crediario("Loja Dois") };
  mockMundo.sessao = { ...mockMundo.sessao, consolidado: true, company: null };
  const t = await abrirTela(CrediarioDeTeste, { parcelas: "hoje" });
  await passar(3000);
  expect(aberta(t)).toBe(true);
  expect(textos(t)).not.toContain("Selecionar empresa");
  await act(async () => { fechar(t); });
  expect(aberta(t)).toBe(false);
  expect(textos(t)).toContain("O Crediário mostra uma loja por vez.");
});

test("não abre vazia: espera os dados chegarem", async () => {
  mockCal.resposta = null;
  const t = await abrirTela(CrediarioDeTeste, { parcelas: "hoje" });
  expect(porId(t, "cal-fechar")).toHaveLength(0);
  mockCal.resposta = { crediario: crediario() };
  await irPara({ parcelas: "undefined" });
  expect(aberta(t)).toBe(true);
});

test("relógio do aparelho errado: vale o dia do servidor", async () => {
  mockCal.hojeDoServidor = "2027-01-13";
  await abrirTela(CrediarioDeTeste, { parcelas: "hoje" });
  expect(mockPediu).toHaveBeenLastCalledWith("2027-01-13", "2027-01-13");
});

test("loja sem crediário: nada aparece; servidor fora: um aviso só", async () => {
  const { toast } = jest.requireMock("@/components/Toast");
  mockCal.resposta = { crediario: null };
  let t = await abrirTela(CrediarioDeTeste, { parcelas: "hoje" });
  expect(porId(t, "cal-fechar")).toHaveLength(0);
  expect(toast.error).not.toHaveBeenCalled();
  mockCal.resposta = { erro: true };
  t = await abrirTela(CrediarioDeTeste, { parcelas: "hoje" });
  expect(porId(t, "cal-fechar")).toHaveLength(0);
  expect(toast.error).toHaveBeenCalledTimes(1);
});
