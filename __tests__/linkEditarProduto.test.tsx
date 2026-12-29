// /estoque?editar=<id> (o "Editar produto" do histórico) e as portas do
// histórico na tela do Estoque inteira (28/12/2026).
import { abrirTela, passar, porId, prepararOsTestes, provarOLink, mockMundo, type Tela } from "./__fixtures__/linksDosAtalhos/base";
import { EstoqueDeTeste, mockEstoque } from "./__fixtures__/linksDosAtalhos/estoque";

const mockDiferencas = jest.fn();
jest.mock("@/services/historicoProdutoApi", () => ({ historicoProdutoApi: { diferencas: (...a: any[]) => mockDiferencas(...a) } }));
jest.mock("@/components/screens/estoque/ProductRow", () => ({ ProductRow: (p: any) => { const { View } = jest.requireActual("react-native"); return <View testID="stub-linha" {...{ dados: p }} />; } }));
jest.mock("@/components/screens/estoque/ProductTableWeb", () => ({ ProductTableWeb: (p: any) => { const { View } = jest.requireActual("react-native"); return <View testID="stub-linha" {...{ dados: p }} />; } }));
import React from "react";
import { act } from "react-test-renderer";

const P = { id: "P1", name: "Vestido midi floral", price: 100, cost: 50, stock: 6, minStock: 0, category: "Vestidos", unit: "un", barcode: "", sku: "", code: "", created_at: "2026-11-01T10:00:00Z" };
prepararOsTestes(["estoque", "estoque.historico_produto"]);
beforeEach(() => { mockEstoque.consulta = false; mockEstoque.produtos = [P, { ...P, id: "S1", name: "Conserto", unit: "srv" }]; mockDiferencas.mockReset().mockResolvedValue({ P1: -2 }); });
const form = (t: Tela) => porId(t, "stub-item-form")[0].props.dados;
const linha = (t: Tela) => porId(t, "stub-linha")[0].props.dados;

provarOLink({
  tela: () => EstoqueDeTeste, link: { editar: "P1" }, mod: "estoque",
  aberta: (t) => porId(t, "stub-item-form").length > 0 && form(t).visible, fechar: (t) => form(t).onClose(),
});

test("abre o cadastro daquele produto", async () => {
  const t = await abrirTela(EstoqueDeTeste, { editar: "P1" });
  expect(form(t).editProduct).toMatchObject({ id: "P1" });
  expect(form(t).initialType).toBe("product");
});
test("com campo=categoria, já na escolha da categoria; o próximo cadastro abre normal", async () => {
  const t = await abrirTela(EstoqueDeTeste, { editar: "P1", campo: "categoria" });
  expect(form(t)).toMatchObject({ visible: true, abrirNaCategoria: true });
  await passar(1000);
  expect(mockMundo.endereco).toMatchObject({ editar: "undefined", campo: "undefined" });
  await act(async () => { form(t).onClose(); });
  await act(async () => { linha(t).onEdit(P); });
  expect(form(t)).toMatchObject({ visible: true, abrirNaCategoria: false });
});
test("produto que não está nesta loja: não abre nada e o endereço fica limpo", async () => {
  const t = await abrirTela(EstoqueDeTeste, { editar: "outro" });
  await passar(1000);
  expect(form(t).visible).toBe(false);
  expect(mockMundo.endereco.editar).toBe("undefined");
});
test("a lista ganha Histórico e Faltam N, e o cadastro o Ver histórico; serviço fica de fora da busca", async () => {
  const t = await abrirTela(EstoqueDeTeste);
  await passar(50);
  expect(mockDiferencas).toHaveBeenCalledWith("c1", ["P1"]);
  expect(linha(t).historico.diferencas).toEqual({ P1: -2 });
  expect(form(t).historicoDe("P1")).toBe("/estoque/historico?produto=P1");
});
test.each([["servidor antigo", true], ["só consulta", false]])("%s: a lista de sempre", async (_n, chama) => {
  if (chama) mockDiferencas.mockRejectedValue(new Error("404")); else mockEstoque.consulta = true;
  const t = await abrirTela(EstoqueDeTeste);
  await passar(50);
  expect(mockDiferencas).toHaveBeenCalledTimes(chama ? 1 : 0);
  expect(linha(t).historico).toBeUndefined();
  expect(form(t).historicoDe).toBeUndefined();
});
