// /clientes?cliente=<id>: a ficha da cliente aberta (28/12/2026), vindo do histórico do produto.
import { abrirTela, irPara, porId, prepararOsTestes, provarOLink, type Tela } from "./__fixtures__/linksDosAtalhos/base";

const mockPdv = { settings: { otica_enabled: false }, isLoading: false };
const mockLista = { isLoading: false, clientes: [] as any[] };
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ ...mockPdv }) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: mockLista.clientes, isLoading: mockLista.isLoading, isError: false, refetch: jest.fn(), isDemo: false, planBlocked: false, plan: "negocio", companyCount: 1 }) }));
jest.mock("@/components/screens/clientes/AddCustomerForm", () => ({ AddCustomerForm: (p: any) => { const { View } = jest.requireActual("react-native"); return <View testID="stub-form" {...{ dados: p }} />; } }));
jest.mock("@/components/ConfirmDialog", () => ({ ConfirmDialog: () => null }));
jest.mock("@/components/RetentionCard", () => ({ RetentionCard: () => null }));
jest.mock("@/components/ReviewsList", () => ({ ReviewsList: () => null }));
jest.mock("@/components/ServerImport", () => ({ ServerImport: () => null }));
jest.mock("@/components/EmptyState", () => ({ EmptyState: () => null }));
jest.mock("@/components/screens/clientes/RankingTab", () => ({ RankingTab: () => null }));
jest.mock("@/components/screens/clientes/RetentionTab", () => ({ RetentionTab: () => null }));
jest.mock("@/components/screens/clientes/CustomerRow", () => ({ CustomerRow: (p: any) => { const { View } = jest.requireActual("react-native"); return <View testID={"linha-" + p.c.id} {...{ dados: p }} />; } }));
import React from "react";
import ClientesScreen from "@/app/(tabs)/clientes";

prepararOsTestes(["clientes"]);
const c = (id: string, name: string) => ({ id, name, phone: "", email: "", instagram: "", totalSpent: 0, visits: 0, lastPurchase: null, creditBalance: 0 });
beforeEach(() => { mockLista.isLoading = false; mockLista.clientes = [...Array.from({ length: 25 }, (_, i) => c("x" + i, "Cliente " + i)), c("C1", "Marina Alves")]; });
const aberta = (t: Tela) => !!porId(t, "linha-C1")[0]?.props.dados.expanded;

provarOLink({
  tela: () => ClientesScreen, link: { cliente: "C1" }, mod: "clientes", noConsolidado: true,
  aberta, fechar: (t) => porId(t, "linha-C1")[0].props.dados.onToggle(),
});

test("estava na segunda página: a busca traz só ela, já aberta", async () => {
  const t = await abrirTela(ClientesScreen, { cliente: "C1" });
  expect(aberta(t)).toBe(true);
  expect(porId(t, "linha-x0")).toHaveLength(0);
});
test("espera a lista chegar", async () => {
  mockLista.isLoading = true;
  const t = await abrirTela(ClientesScreen, { cliente: "C1" });
  expect(aberta(t)).toBe(false);
  mockLista.isLoading = false;
  await irPara({ cliente: "C1" });
  expect(aberta(t)).toBe(true);
});
