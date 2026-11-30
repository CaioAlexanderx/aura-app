// Link antigo aberto direto (/configuracoes?foco=...): router.replace antes da
// navegação raiz montar derruba o app ("Attempted to navigate before mounting
// the Root Layout"). Só redireciona com a chave da navegação raiz.
import React from "react";
import renderer, { act } from "react-test-renderer";

const mockReplace = jest.fn();
let mockNav: any = undefined;
let mockParams: any = {};
const mockRouter = { replace: (...a: any[]) => mockReplace(...a) };
jest.mock("expo-router", () => ({
  useLocalSearchParams: () => mockParams,
  useRootNavigationState: () => mockNav,
  useRouter: () => mockRouter,
}));
jest.mock("@/components/screens/configuracoes/casca/Inicio", () => ({ Inicio: () => null }));
jest.mock("@/components/screens/configuracoes/casca/PaginaDoGrupo", () => ({ PaginaDoGrupo: () => null }));
jest.mock("@/components/screens/configuracoes/casca/cascaContext", () => ({ useCasca: () => ({ ctx: {} }) }));
jest.mock("@/components/screens/configuracoes/casca/busca", () => ({ grupoVisivel: () => true }));

const Inicio = require("../../app/(tabs)/configuracoes/index").default;
const Grupo = require("../../app/(tabs)/configuracoes/[grupo]").default;

beforeEach(() => { mockReplace.mockClear(); mockNav = undefined; mockParams = {}; });

test.each([
  ["início com ?foco=", () => <Inicio />, { foco: "emails", empresa: "e1" }, "/configuracoes/avisos?foco=emails&empresa=e1"],
  ["grupo desconhecido", () => <Grupo />, { grupo: "naoexiste" }, "/configuracoes"],
])("%s espera a navegação raiz", (_n, tela: any, params, destino) => {
  mockParams = params;
  let t: any;
  act(() => { t = renderer.create(tela()); });
  expect(mockReplace).not.toHaveBeenCalled();
  mockNav = { key: "raiz" };
  act(() => { t.update(tela()); });
  expect(mockReplace).toHaveBeenCalledWith(destino);
  act(() => { t.unmount(); });
});
