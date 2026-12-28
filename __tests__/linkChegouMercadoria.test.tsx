// /estoque?chegou=mercadoria: a entrada de mercadoria no primeiro passo (28/12/2026).
import { abrirTela, passar, porId, prepararOsTestes, provarOLink, type Tela } from "./__fixtures__/linksDosAtalhos/base";
import { EstoqueDeTeste, mockEstoque } from "./__fixtures__/linksDosAtalhos/estoque";

prepararOsTestes(["estoque"]);
beforeEach(() => { mockEstoque.consulta = false; });
const janela = (t: Tela) => porId(t, "stub-chegou")[0]?.props.dados;

provarOLink({
  tela: () => EstoqueDeTeste, link: { chegou: "mercadoria" }, mod: "estoque",
  aberta: (t) => !!janela(t), fechar: (t) => janela(t).onClose(),
});

test("abre a janela do botão, na loja escolhida e sem mandar passo", async () => {
  const t = await abrirTela(EstoqueDeTeste, { chegou: "mercadoria" });
  expect(janela(t)).toMatchObject({ visible: true, companyId: "c1" });
  expect(janela(t).inicio).toBeUndefined();
  expect(porId(t, "stub-item-form")[0].props.dados.visible).toBe(false);
});

test("Estoque só consulta: não abre", async () => {
  mockEstoque.consulta = true;
  const t = await abrirTela(EstoqueDeTeste, { chegou: "mercadoria" });
  await passar(1000);
  expect(janela(t)).toBeUndefined();
});
