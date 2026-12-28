// /estoque?novo=varios: o cadastro aberto já em "Cadastrar vários" (28/12/2026).
import { act } from "react-test-renderer";
import { abrirTela, irPara, passar, porId, prepararOsTestes, provarOLink, type Tela } from "./__fixtures__/linksDosAtalhos/base";
import { EstoqueDeTeste, mockEstoque } from "./__fixtures__/linksDosAtalhos/estoque";

prepararOsTestes(["estoque"]);
beforeEach(() => { mockEstoque.consulta = false; });
const janela = (t: Tela) => porId(t, "stub-item-form")[0]?.props.dados;

provarOLink({
  tela: () => EstoqueDeTeste, link: { novo: "varios" }, mod: "estoque",
  aberta: (t) => !!janela(t)?.visible, fechar: (t) => janela(t).onClose(),
});

test("abre na escolha de planilha, lista ou nota", async () => {
  const t = await abrirTela(EstoqueDeTeste, { novo: "varios" });
  expect(janela(t).cadastrarVarios.abrirNaEscolha).toBe(true);
  expect(janela(t).editProduct).toBeNull();
});

test("?novo=produto continua abrindo o cadastro de um, fora da escolha", async () => {
  const t = await abrirTela(EstoqueDeTeste);
  await irPara({ novo: "produto" });
  expect(janela(t).visible).toBe(true);
  expect(janela(t).cadastrarVarios.abrirNaEscolha).toBe(false);
  act(() => { janela(t).onClose(); });
  await irPara({ novo: "varios" });
  expect(janela(t).cadastrarVarios.abrirNaEscolha).toBe(true);
});

test("Estoque só consulta: não abre", async () => {
  mockEstoque.consulta = true;
  const t = await abrirTela(EstoqueDeTeste, { novo: "varios" });
  await passar(1000);
  expect(!!janela(t)?.visible).toBe(false);
});
