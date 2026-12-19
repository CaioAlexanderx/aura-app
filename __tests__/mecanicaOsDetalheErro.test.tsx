// ============================================================
// Revisão do app#1592: a ordem aberta pela ficha do veículo.
//
// O histórico da ficha abre /os/<id>. Na visão "Todas as lojas" não há
// loja ativa (a leitura nem sai) e, com outra loja ativa, o servidor
// responde 404: a tela girava para sempre. Agora diz o que fazer.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), info: jest.fn(), error: jest.fn() } }));
jest.mock("@/components/nfse/NfseDaOrigem", () => ({ NfseDaOrigem: () => null }));
jest.mock("@/components/screens/os/veiculo/FichaDaOs", () => ({ FichaDaOs: () => null }));
jest.mock("expo-router", () => ({ router: { push: jest.fn(), back: jest.fn() }, useLocalSearchParams: () => ({ id: "os-9" }) }));
var mockAuth: any = { company: null, consolidatedView: true };
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign((sel?: any) => (typeof sel === "function" ? sel(mockAuth) : mockAuth), { getState: () => mockAuth }) }));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: { os_enabled: true } }) }));
var mockQuery: any = {};
const mockRefetch = jest.fn();
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => ({ data: undefined, isLoading: !!o.enabled && !mockQuery.isError, isError: !!o.enabled && !!mockQuery.isError, refetch: mockRefetch }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock("@/services/serviceOrdersApi", () => ({ serviceOrdersApi: { get: jest.fn() }, printOs: jest.fn(), OS_STATUS_LABEL: {} }));

import OsDetalhe from "@/app/(tabs)/os/[id]";

function texto(node: any): string {
  if (node == null) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(texto).join("");
  return texto(node.children);
}

test("Todas as lojas: pede para escolher a loja, sem girar", () => {
  mockAuth = { company: null, consolidatedView: true };
  mockQuery = {};
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<OsDetalhe />); });
  expect(texto(t.toJSON())).toContain("Escolha a loja da ordem de serviço no seletor de lojas para abrir esta ordem.");
});

test("erro na leitura (ordem de outra loja): texto e Tentar de novo", () => {
  mockAuth = { company: { id: "loja-2" }, consolidatedView: false };
  mockQuery = { isError: true };
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<OsDetalhe />); });
  expect(texto(t.toJSON())).toContain("Não foi possível abrir esta ordem de serviço. Se ela for de outra loja, troque a loja no seletor.");
  const tentar = t.root.findAll((n: any) => n.props?.testID === "os-tentar-de-novo" && n.props.onPress)[0];
  act(() => { tentar.props.onPress(); });
  expect(mockRefetch).toHaveBeenCalled();
});
