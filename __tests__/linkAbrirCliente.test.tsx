// /clientes?cliente=<id>: a ficha da cliente aberta (28/12/2026), vindo do histórico do produto.
import { abrirTela, irPara, porId, prepararOsTestes, provarOLink, type Tela } from "./__fixtures__/linksDosAtalhos/base";

const mockPdv = { settings: { otica_enabled: false }, isLoading: false };
const mockLista = { isLoading: false, clientes: [] as any[], empresas: 1 };
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ ...mockPdv }) }));
jest.mock("@/hooks/useCustomers", () => ({ useCustomers: () => ({ customers: mockLista.clientes, isLoading: mockLista.isLoading, isError: false, refetch: jest.fn(), isDemo: false, planBlocked: false, plan: "negocio", companyCount: mockLista.empresas }) }));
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
beforeEach(() => { mockLista.isLoading = false; mockLista.empresas = 1; mockLista.clientes = [...Array.from({ length: 25 }, (_, i) => c("x" + i, "Cliente " + i)), c("C1", "Marina Alves")]; });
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

describe("o aviso da lista compartilhada entre as empresas", () => {
  const { DarkPalette, LightPalette, Colors } = require("@/constants/colors");
  const { StyleSheet } = require("react-native");
  const canal = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const luz = (c: number[]) => 0.2126 * canal(c[0]) + 0.7152 * canal(c[1]) + 0.0722 * canal(c[2]);
  /** O fundo do aviso: violeta a 10% por cima da página. */
  const sobre = (fundo: string) => rgb(fundo).map((v, i) => v * 0.9 + [124, 58, 237][i] * 0.1);
  const contraste = (cor: string, fundo: number[]) => { const [a, b] = [luz(rgb(cor)), luz(fundo)].sort((x, y) => y - x); return (a + 0.05) / (b + 0.05); };

  test("o texto novo, e só com mais de uma empresa", async () => {
    let t = await abrirTela(ClientesScreen, {});
    expect(JSON.stringify(t.toJSON())).not.toContain("Lista compartilhada");
    mockLista.empresas = 2;
    t = await abrirTela(ClientesScreen, {});
    const tudo = JSON.stringify(t.toJSON());
    expect(tudo).toContain("Lista compartilhada entre suas 2 empresas");
    expect(tudo).toContain("Cada cliente aparece uma vez só, mesmo comprando em mais de uma das suas empresas.");
    expect(tudo).not.toContain("do dono");
    const titulo = t.root.findAll((n: any) => n.props.style && n.props.children === "Lista compartilhada entre suas 2 empresas")[0];
    expect(StyleSheet.flatten(titulo.props.style).color).toBe(Colors.violet4);
  });
  test("o título se lê no claro e no escuro", () => {
    expect(contraste(LightPalette.violet4, sobre(LightPalette.bg))).toBeGreaterThan(4.5);
    expect(contraste(DarkPalette.violet4, sobre(DarkPalette.bg))).toBeGreaterThan(4.5);
    // Como era: o violeta do escuro no fundo claro.
    expect(contraste("#c4b5fd", sobre(LightPalette.bg))).toBeLessThan(2);
  });
});
