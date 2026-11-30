// ============================================================
// Configurações em grupos (PR A, 29/11/2026): PdvSettingsCard por partes.
//
// A prop `partes` mostra só as linhas de um grupo da tela nova. Sem a prop o
// cartão é exatamente o de hoje (os testes atuais passam intactos). Somando as
// quatro partes se tem o cartão de hoje sem o cabeçalho "Políticas do Caixa":
// nenhuma linha some e nenhuma aparece em dobro.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useRouter: () => ({ push: jest.fn() }) }));
jest.mock("@/stores/auth", () => ({
  useAuthStore: Object.assign(
    () => ({ company: { id: "loja-1", vertical_active: "food" }, token: "t", isStaff: true, isDemo: false }),
    { getState: () => ({ token: "t", company: { id: "loja-1" } }) },
  ),
}));
jest.mock("@/services/api", () => ({
  pdvSettingsApi: { get: jest.fn(), save: jest.fn() },
  companiesApi: { products: jest.fn() },
}));
const marca = (nome: string) => () => require("react").createElement("View", { testID: "marca-" + nome });
jest.mock("@/components/screens/configuracoes/WarrantyTermsEditor", () => ({ WarrantyTermsEditor: marca("garantia") }));
jest.mock("@/components/screens/configuracoes/CardFeeSection", () => ({ CardFeeSection: marca("taxa") }));
jest.mock("@/components/screens/configuracoes/CardPriceSection", () => ({ CardPriceSection: marca("preco-cartao") }));
jest.mock("@/components/screens/configuracoes/FrenteDaLoja", () => ({ FrenteDaLoja: marca("frente"), nomeDaFrente: () => "" }));
jest.mock("@/components/screens/configuracoes/CondicionalNasPoliticas", () => ({ CondicionalNasPoliticas: marca("condicional") }));
jest.mock("@/components/screens/configuracoes/ImpressaoNesteAparelho", () => ({ ImpressaoNesteAparelho: marca("neste-aparelho") }));
jest.mock("@/components/screens/configuracoes/MiniaturaDesenhoEtiqueta", () => ({ MiniaturaDesenhoEtiqueta: marca("miniatura") }));
jest.mock("@/components/screens/configuracoes/ValeTrocaPrazoCampo", () => ({ ValeTrocaPrazoCampo: marca("prazo-vale") }));

import { PdvSettingsCard, type ParteDoCaixa } from "@/components/screens/configuracoes/PdvSettingsCard";
import { pdvSettingsApi } from "@/services/api";

const api = pdvSettingsApi as unknown as Record<string, jest.Mock>;
jest.setTimeout(30000);

// Tudo ligado, para todas as linhas existirem.
const TUDO = {
  require_customer: true, require_seller: true, caixa_enabled: true, crediario_enabled: true, cash_tender_modal_enabled: true,
  auto_print_receipt: true, allow_sale_without_stock: true, vale_troca_enabled: true, comanda_enabled: true, frete_enabled: true,
  os_enabled: true, otica_enabled: true, matcon_enabled: true, card_price_enabled: true, food_comanda_print_enabled: true,
};

async function flush(vezes = 5) {
  for (let i = 0; i < vezes; i++) await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}

async function montar(partes?: ParteDoCaixa[]) {
  api.get.mockResolvedValue({ settings: TUDO });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  let tree!: renderer.ReactTestRenderer;
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}><PdvSettingsCard {...(partes ? { partes } : {})} /></QueryClientProvider>); });
  await flush();
  return tree;
}

function textos(no: any, out: string[] = []): string[] {
  if (no == null) return out;
  if (typeof no === "string") { out.push(no); return out; }
  if (Array.isArray(no)) { no.forEach((n) => textos(n, out)); return out; }
  textos(no.children, out);
  return out;
}
// No react-native-web o testID vira data-testid no nó de verdade; os marcadores deste teste são nós crus com testID.
const idDe = (n: any) => (n.props.testID || n.props["data-testid"]) as string;
const ids = (t: renderer.ReactTestRenderer) => t.root.findAll((n) => typeof n.type === "string" && !!idDe(n)).map(idDe);
const tem = (t: renderer.ReactTestRenderer, id: string) => ids(t).indexOf(id) >= 0;

const CABECALHO = ["Políticas do Caixa", "Defina o que é obrigatório em cada venda e quais funcionalidades sua loja usa"];

beforeEach(() => { jest.clearAllMocks(); window.localStorage.clear(); });

describe("PdvSettingsCard sem a prop partes: o cartão de hoje", () => {
  it("mostra o cabeçalho e as linhas de todos os grupos", async () => {
    const tree = await montar();
    const t = textos(tree.toJSON());
    expect(t).toEqual(expect.arrayContaining(CABECALHO));
    ["toggle-vale-troca", "toggle-vender-sem-estoque", "toggle-comandas", "toggle-frete", "pdv-settings-os", "toggle-imprimir-cupom-auto", "marca-frente", "marca-taxa", "marca-garantia"].forEach((id) => expect(tem(tree, id)).toBe(true));
    tree.unmount();
  });
});

describe("PdvSettingsCard por partes", () => {
  it("caixa: venda, fechamento, turno, cartão e restaurante; sem cabeçalho nem linhas dos outros grupos", async () => {
    const tree = await montar(["caixa"]);
    const t = textos(tree.toJSON());
    expect(t).toEqual(expect.arrayContaining(["Identificar cliente", "Identificar vendedora", "Módulo de caixa", "Calculadora de troco", "Vender sem estoque", "Vale-troca no cupom", "Cartão"]));
    expect(t).not.toContain(CABECALHO[0]);
    expect(tem(tree, "toggle-vale-troca")).toBe(true);
    expect(tem(tree, "marca-taxa")).toBe(true);
    expect(tem(tree, "marca-preco-cartao")).toBe(true);
    expect(t.join(" ")).toContain("RESTAURANTE");
    ["toggle-comandas", "toggle-frete", "pdv-settings-os", "toggle-imprimir-cupom-auto", "marca-frente", "marca-condicional", "marca-garantia"].forEach((id) => expect(tem(tree, id)).toBe(false));
    expect(t).not.toContain("Desenho da etiqueta");
    tree.unmount();
  });

  it("funcoes: comandas, frete, condicional, crediário, OS, ótica e materiais", async () => {
    const tree = await montar(["funcoes"]);
    const t = textos(tree.toJSON());
    ["toggle-comandas", "toggle-frete", "marca-condicional", "pdv-settings-os", "pdv-settings-otica", "pdv-settings-matcon", "marca-garantia"].forEach((id) => expect(tem(tree, id)).toBe(true));
    expect(t).toEqual(expect.arrayContaining(["Crediário (fiado)", "Ver ordens de serviço"]));
    ["toggle-vale-troca", "toggle-vender-sem-estoque", "toggle-imprimir-cupom-auto", "marca-frente", "marca-taxa"].forEach((id) => expect(tem(tree, id)).toBe(false));
    expect(t).not.toContain(CABECALHO[0]);
    tree.unmount();
  });

  it("impressao: cupom automático (com a escolha do aparelho) e o desenho da etiqueta", async () => {
    const tree = await montar(["impressao"]);
    const t = textos(tree.toJSON());
    ["toggle-imprimir-cupom-auto", "marca-neste-aparelho", "desenho-etiqueta-classico", "desenho-etiqueta-editorial"].forEach((id) => expect(tem(tree, id)).toBe(true));
    expect(t).toEqual(expect.arrayContaining(["Desenho da etiqueta", "Etiquetas"]));
    ["toggle-vale-troca", "toggle-comandas", "marca-frente", "marca-taxa"].forEach((id) => expect(tem(tree, id)).toBe(false));
    tree.unmount();
  });

  it("frente: só a FrenteDaLoja", async () => {
    const tree = await montar(["frente"]);
    expect(tem(tree, "marca-frente")).toBe(true);
    expect(ids(tree).filter((i) => i !== "marca-frente")).toEqual([]);
    const t = textos(tree.toJSON());
    expect(t).not.toContain(CABECALHO[0]);
    expect(t.filter((x) => x.trim() !== "")).toEqual([]);
    tree.unmount();
  });

  it("as quatro partes juntas são o cartão de hoje, sem o cabeçalho e sem nada em dobro", async () => {
    const todo = await montar();
    const partes = await montar(["caixa", "funcoes", "impressao", "frente"]);
    const tTodo = textos(todo.toJSON()).filter((x) => CABECALHO.indexOf(x) < 0);
    const tPartes = textos(partes.toJSON());
    expect(tPartes).toEqual(tTodo);
    expect(ids(partes)).toEqual(ids(todo));
    todo.unmount(); partes.unmount();
  });

  it("os interruptores das partes gravam o mesmo campo de hoje", async () => {
    api.save.mockImplementation(async (_id: string, s: any) => ({ settings: s }));
    const tree = await montar(["caixa"]);
    const sw = tree.root.findAllByProps({ testID: "toggle-vender-sem-estoque" }, { deep: false })[0];
    await act(async () => { sw.props.onValueChange(false); });
    await flush();
    expect(api.save).toHaveBeenCalledTimes(1);
    expect(api.save.mock.calls[0][0]).toBe("loja-1");
    expect(api.save.mock.calls[0][1]).toMatchObject({ allow_sale_without_stock: false, vale_troca_enabled: true });
    tree.unmount();
  });
});
