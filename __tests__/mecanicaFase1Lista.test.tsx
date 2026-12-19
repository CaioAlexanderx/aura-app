// ============================================================
// Mecânica e Autopeças, fase 1 (revisão do app#1592): a lista de OS do carro.
//
// Os chips de etapa e o "Todas" pediam sem status e filtravam a etapa na
// tela; o servidor devolve as 100 ordens mais novas dos últimos 180 dias,
// então um carro antigo em "Aguardando peças" sumia. Agora cada etapa pede
// o status do grupo (aberta / em_execucao / pronta), com o maior prazo e o
// maior limite que o servidor aceita.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("jsqr", () => jest.fn(), { virtual: true });
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), info: jest.fn(), error: jest.fn() } }));
jest.mock("@/components/screens/os/GarantiasPanel", () => ({ GarantiasPanel: () => null }));
jest.mock("expo-router", () => ({ router: { push: jest.fn() }, useLocalSearchParams: () => ({}) }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "loja-1", segment: "mecanica" } }) }));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: { os_enabled: true } }) }));
var mockUltimaQuery: any = null;
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => { mockUltimaQuery = o; return { data: { orders: [] }, isLoading: false, isFetching: false, refetch: jest.fn() }; },
}));
const mockList = jest.fn().mockResolvedValue({ orders: [] });
jest.mock("@/services/serviceOrdersApi", () => ({
  serviceOrdersApi: { list: (...a: any[]) => mockList(...a) },
  OS_STATUS_LABEL: { aberta: "Aberta", em_execucao: "Em execução", pronta: "Pronta", entregue: "Entregue", cancelada: "Cancelada" },
}));

import OsIndex from "@/app/(tabs)/os/index";
import { filtroDaListaDoCarro, STATUS_DA_ETAPA } from "@/utils/veiculos";

const porId = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n: any) => n.props?.testID === id && n.props.onPress)[0];

test("o status de cada etapa é o do servidor", () => {
  expect(STATUS_DA_ETAPA).toEqual({
    recebido: "aberta", em_diagnostico: "aberta", aguardando_aprovacao: "aberta",
    em_execucao: "em_execucao", aguardando_pecas: "em_execucao", finalizado: "em_execucao",
    pronto_retirada: "pronta",
  });
  expect(filtroDaListaDoCarro("aguardando_pecas")).toEqual({ status: "em_execucao", days: 730, limit: 500 });
  expect(filtroDaListaDoCarro("todas")).toEqual({ status: undefined, days: 730, limit: 500 });
  expect(filtroDaListaDoCarro("entregue")).toEqual({ status: "entregue", days: 180, limit: 100 });
});

test("o chip Aguardando peças pede em_execucao com o prazo longo", async () => {
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<OsIndex />); });
  act(() => { porId(t, "os-chip-aguardando_pecas").props.onPress(); });
  await mockUltimaQuery.queryFn();
  expect(mockList).toHaveBeenLastCalledWith("loja-1", expect.objectContaining({ kind: "veiculo", status: "em_execucao", days: 730, limit: 500 }));
  act(() => { porId(t, "os-chip-todas").props.onPress(); });
  await mockUltimaQuery.queryFn();
  expect(mockList).toHaveBeenLastCalledWith("loja-1", expect.objectContaining({ kind: "veiculo", status: undefined, days: 730, limit: 500 }));
});
