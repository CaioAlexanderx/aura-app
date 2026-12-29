// /clientes?novo=cliente: o cadastro de cliente aberto (28/12/2026).
import { abrirTela, passar, porId, prepararOsTestes, provarOLink, irPara, type Tela } from "./__fixtures__/linksDosAtalhos/base";

const mockPdv = { settings: { otica_enabled: false }, isLoading: false };
const mockLista = { isLoading: false };
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ ...mockPdv }) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: [], isLoading: mockLista.isLoading, isError: false, refetch: jest.fn(), isDemo: false, planBlocked: false, plan: "negocio", companyCount: 1 }) }));
jest.mock("@/components/screens/clientes/AddCustomerForm", () => ({ AddCustomerForm: (p: any) => { const { View } = jest.requireActual("react-native"); return <View testID="stub-form" {...{ dados: p }} />; } }));
jest.mock("@/components/ConfirmDialog", () => ({ ConfirmDialog: () => null }));
jest.mock("@/components/RetentionCard", () => ({ RetentionCard: () => null }));
jest.mock("@/components/ReviewsList", () => ({ ReviewsList: () => null }));
jest.mock("@/components/ServerImport", () => ({ ServerImport: () => null }));
jest.mock("@/components/EmptyState", () => ({ EmptyState: () => null }));
jest.mock("@/components/screens/clientes/RankingTab", () => ({ RankingTab: () => null }));
jest.mock("@/components/screens/clientes/RetentionTab", () => ({ RetentionTab: () => null }));
jest.mock("@/components/screens/clientes/CustomerRow", () => ({ CustomerRow: () => null }));
import React from "react";
import ClientesScreen from "@/app/(tabs)/clientes";

prepararOsTestes(["clientes"]);
beforeEach(() => { mockPdv.isLoading = false; mockPdv.settings.otica_enabled = false; mockLista.isLoading = false; });
const form = (t: Tela) => porId(t, "stub-form")[0]?.props.dados;

provarOLink({
  tela: () => ClientesScreen, link: { novo: "cliente" }, mod: "clientes",
  aberta: (t) => !!form(t), fechar: (t) => form(t).onCancel(),
});

test("cliente novo, sem dados de outro", async () => {
  expect(form(await abrirTela(ClientesScreen, { novo: "cliente" })).initialData).toBeUndefined();
});

test("espera as configurações da loja: não abre com a roda girando", async () => {
  mockPdv.isLoading = true;
  const t = await abrirTela(ClientesScreen, { novo: "cliente" });
  await passar(1000);
  expect(porId(t, "clientes-form-carregando")).toHaveLength(0);
  mockPdv.isLoading = false;
  await irPara({ novo: "cliente" });
  expect(!!form(t)).toBe(true);
});

test("com a ótica, espera também a lista, que diz os campos do cadastro", async () => {
  mockPdv.settings.otica_enabled = true; mockLista.isLoading = true;
  const t = await abrirTela(ClientesScreen, { novo: "cliente" });
  expect(!!form(t)).toBe(false);
  mockLista.isLoading = false;
  await irPara({ novo: "cliente" });
  expect(form(t).dadosCompletos).toBe(true);
});
