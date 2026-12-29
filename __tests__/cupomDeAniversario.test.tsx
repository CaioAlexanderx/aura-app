// Cupons › Cupom de aniversário (28/12/2026): a entrada que saiu do Painel antigo.
let mockAuth: any = {};
jest.mock("@/stores/auth", () => ({ useAuthStore: () => mockAuth }));
let mockModulos = new Set<string>();
jest.mock("@/hooks/useVisibleModules", () => ({ useVisibleModules: () => mockModulos }));
const mockAbrir = jest.fn();
jest.mock("@/hooks/useAbrirNaLoja", () => ({ useAbrirNaLoja: () => ({ abrir: mockAbrir, abrindo: null }) }));
const mockAniversarios = jest.fn(); const mockEnviados = jest.fn(); const mockClientes = jest.fn();
jest.mock("@/services/api", () => ({ companiesApi: { birthdays: (...a: any[]) => mockAniversarios(...a) }, birthdayApi: { sentThisYear: () => mockEnviados() } }));
jest.mock("@/services/meAggregates", () => ({ meAggregatesApi: { customers: () => mockClientes() } }));
jest.mock("@/services/messaging", () => ({ normalizeBrPhone: (t: string) => (t && t.length >= 10 ? t : null) }));
jest.mock("@/components/BirthdayCouponModal", () => ({ BirthdayCouponModal: "JanelaDoCupom" }));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CupomDeAniversario } from "@/components/screens/cupons/CupomDeAniversario";

const ANA = { id: "c1", name: "Ana Teste", phone: "11999990000", days_until: 0, is_today: true };
const BIA = { id: "c2", name: "Bia Teste", phone: null, days_until: 3, is_today: false, marketing_opt_out: true };
const flush = async () => { for (let i = 0; i < 6; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); }); };
const porId = (t: any, id: string) => t.root.findAll((n: any) => n.props && n.props.testID === id)[0];
const texto = (t: any) => JSON.stringify(t.toJSON());
const janela = (t: any) => t.root.findAll((n: any) => n.type === "JanelaDoCupom")[0].props;
let montada: any;
async function montar() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => { montada = renderer.create(<QueryClientProvider client={qc}><CupomDeAniversario /></QueryClientProvider>); });
  return montada;
}
const abrir = async (t: any) => { await act(async () => { porId(t, "cupom-aniversario").props.onPress(); }); await flush(); };

beforeEach(() => {
  jest.clearAllMocks();
  mockAuth = { company: { id: "A", plan: "negocio" }, consolidatedView: false, availableCompanies: [], isDemo: false };
  mockModulos = new Set(["cupons", "clientes"]);
  mockAniversarios.mockResolvedValue({ customers: [ANA, BIA] });
  mockEnviados.mockResolvedValue({ sent: [{ customer_id: "c2" }] });
});
afterEach(() => { act(() => montada.unmount()); });

test("a linha abre a lista e a pessoa abre a mesma janela do cupom", async () => {
  const t = await montar();
  expect(texto(t)).toContain("Cupom de aniversário");
  expect(mockAniversarios).not.toHaveBeenCalled();
  await abrir(t);
  expect(mockAniversarios).toHaveBeenCalledWith("A", 7);
  expect(texto(t)).toContain("Faz aniversário hoje");
  expect(texto(t)).toContain("sem fone · não quer receber mensagem · Enviado");
  expect(janela(t).visible).toBe(false);
  await act(async () => { porId(t, "cupom-para-c1").props.onPress(); });
  expect(janela(t)).toMatchObject({ visible: true, customer: ANA });
});
test("semana sem aniversário", async () => {
  mockAniversarios.mockResolvedValue({ customers: [] });
  const t = await montar(); await abrir(t);
  expect(texto(t)).toContain("Ninguém faz aniversário nos próximos 7 dias.");
});
test("quem não vê Clientes, ou plano sem aniversários, não tem a linha", async () => {
  mockModulos = new Set(["cupons"]);
  expect((await montar()).toJSON()).toBeNull();
  act(() => montada.unmount());
  mockModulos = new Set(["cupons", "clientes"]); mockAuth.company.plan = "essencial";
  expect((await montar()).toJSON()).toBeNull();
});
test("Todas as lojas: o botão leva à loja da pessoa", async () => {
  mockAuth = { company: null, consolidatedView: true, availableCompanies: [{ id: "A", plan: "negocio" }], isDemo: false };
  const d = new Date();
  mockClientes.mockResolvedValue({ customers: [{ id: "c9", name: "Cris Teste", birth_date: "1990-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"), company_id: "A", company_name: "Loja Centro" }] });
  const t = await montar(); await abrir(t);
  await act(async () => { porId(t, "cupom-para-c9").props.onPress(); });
  expect(mockAbrir).toHaveBeenCalledWith("A", "/cupons", "c9");
});
