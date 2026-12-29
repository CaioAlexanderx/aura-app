// /crediario?receber=1: chega na busca de cliente, com a carteira inteira (28/12/2026).
import { act } from "react-test-renderer";
import { abrirTela, irPara, mockFoco, passar, prepararOsTestes, provarOLink, textos, type Tela } from "./__fixtures__/linksDosAtalhos/base";
import { CrediarioDeTeste, mockCarteira } from "./__fixtures__/linksDosAtalhos/crediario";

prepararOsTestes(["crediario", "vendas"]);
beforeEach(() => { mockCarteira.atraso = 0; });
const busca = (t: Tela) => t.root.findAll((n: any) => n.props?.placeholder === "Buscar cliente…")[0]?.props;

// Aberta = a busca pegou o foco desde a última vez que a pessoa saiu dela.
provarOLink({
  tela: () => CrediarioDeTeste, link: { receber: "1" }, mod: "crediario",
  aberta: () => mockFoco.mock.calls.length > 0, fechar: () => { mockFoco.mockClear(); }, pedeALoja: true,
});

test("espera a carteira carregar: a busca não existe antes", async () => {
  mockCarteira.atraso = 2000;
  const t = await abrirTela(CrediarioDeTeste, { receber: "1" });
  await passar(1000);
  expect(busca(t)).toBeUndefined();
  expect(mockFoco).not.toHaveBeenCalled();
  await passar(1500);
  expect(mockFoco).toHaveBeenCalledTimes(1);
});

test("a busca e o filtro de antes saem: aparece a carteira inteira", async () => {
  const t = await abrirTela(CrediarioDeTeste, { filtro: "atraso" });
  act(() => { busca(t).onChangeText("bia"); });
  expect(textos(t)).toContain("em atraso");
  await irPara({ receber: "1" });
  await passar(400);
  expect(busca(t).value).toBe("");
  expect(textos(t)).toContain("Ana Exemplo");
});
