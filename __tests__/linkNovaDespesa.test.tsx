// /financeiro?novo=despesa: o lançamento aberto já como despesa (28/12/2026).
import { abrirTela, porId, prepararOsTestes, provarOLink, passar, type Tela } from "./__fixtures__/linksDosAtalhos/base";

jest.mock("@/hooks/useTransactions", () => ({ invalidateFinanceiroQueries: jest.fn(), useTransactionsApi: () => ({
  transactions: [], summary: {}, isLoading: false, isError: true, refetch: jest.fn(), isDemo: false, consolidatedBreakdown: [], consolidatedView: jest.requireMock("@/stores/auth").useAuthStore.getState().consolidatedView,
}) }));
jest.mock("@/hooks/useResultadoDoPeriodo", () => ({ useResultadoDoPeriodo: () => ({ data: null }) }));
jest.mock("@/hooks/useEstoqueConsulta", () => ({ useEstoqueConsulta: () => ({ consulta: false }) }));
jest.mock("@/hooks/useFinanceCategories", () => ({ useFinanceCategories: () => ({ lista: null }) }));
jest.mock("@/services/api", () => ({ BASE_URL: "", request: jest.fn(async () => ({})), companiesApi: {}, employeesApi: { list: jest.fn(async () => ({ employees: [] })) }, pdvApi: {} }));
jest.mock("@/services/creditApi", () => ({ creditApi: {} }));
jest.mock("@/components/EmptyState", () => ({ EmptyState: () => null }));
jest.mock("@/components/AgentBanner", () => ({ AgentBanner: () => null }));
jest.mock("@/components/FinanceiroToolbar", () => ({ FinanceiroToolbar: () => null }));
jest.mock("@/components/screens/financeiro/TabVisaoGeral", () => ({ TabVisaoGeral: () => null }));
jest.mock("@/components/screens/financeiro/TabLancamentos", () => ({ TabLancamentos: () => null }));
jest.mock("@/components/screens/financeiro/quadro/ListaOuQuadro", () => ({ ListaOuQuadro: () => null }));
jest.mock("@/components/screens/financeiro/relatorios/TabRelatorios", () => ({ TabRelatorios: () => null }));
jest.mock("@/components/screens/financeiro/v2", () => ({ FinanceiroTopbar: (p: any) => { const { View } = jest.requireActual("react-native"); return <View testID="stub-topbar" {...{ dados: p }} />; }, TabReceitas: () => null, TabDespesas: () => null }));
jest.mock("@/components/screens/dashboard/ConsolidatedBreakdownCard", () => ({ ConsolidatedBreakdownCard: () => null }));
jest.mock("@/components/calendario-financeiro/AbaCalendario", () => ({ AbaCalendario: () => null, BotaoNovaConta: () => null, LARGURA_DO_CELULAR: 768 }));
import React from "react";
import { act } from "react-test-renderer";
import FinanceiroScreen from "@/app/(tabs)/financeiro";
import { TransactionModal } from "@/components/screens/financeiro/TransactionModal";

prepararOsTestes(["financeiro"]);
const janela = (t: Tela) => t.root.findAllByType(TransactionModal as any)[0]?.props;

provarOLink({
  tela: () => FinanceiroScreen, link: { novo: "despesa" }, mod: "financeiro",
  aberta: (t) => !!janela(t)?.visible, fechar: (t) => janela(t).onClose(),
});

const marcada = (t: Tela, tipo: string) => JSON.stringify(porId(t, "tx-tipo-" + tipo)[0].props.style).includes("backgroundColor");

test("a janela de verdade abre em Despesa, já paga como no botão, e o próximo lançamento volta a Receita", async () => {
  const t = await abrirTela(FinanceiroScreen, { novo: "despesa" });
  expect(marcada(t, "despesa")).toBe(true);
  expect(marcada(t, "receita")).toBe(false);
  expect(janela(t).valoresIniciais).toBeUndefined();
  await passar(1000);
  act(() => { janela(t).onClose(); });
  act(() => { porId(t, "stub-topbar")[0].props.dados.onNew(); });
  expect(marcada(t, "receita")).toBe(true);
  expect(marcada(t, "despesa")).toBe(false);
});
