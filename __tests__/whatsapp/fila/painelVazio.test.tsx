// ============================================================
// QA da E1b (tela nova): sem número e sem conversa, o painel da direita só diz
// "As conversas das clientes aparecem aqui." (nada de "Selecione uma conversa"), e o cartão de conectar
// fala "das clientes".
// ============================================================
import React from "react";
import { render, screen, waitFor, configure } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: "FpktLogo" }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/constants/helpers", () => ({ ...jest.requireActual("@/constants/helpers"), IS_WIDE: true }));
const mockAuth: any = { company: { id: "loja-1", member_role: "owner" }, isStaff: false };
jest.mock("@/stores/auth", () => ({ useAuthStore: () => mockAuth }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));

import { HubView } from "@/components/screens/hub/HubView";
import { useWaRespostasStore } from "@/stores/waRespostas";

const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const tudo = () => JSON.stringify(screen.toJSON());

beforeEach(() => {
  mockRequest.mockReset();
  mockRequest.mockImplementation((path: string) => {
    if (/\/hub\/conversations$/.test(path)) return Promise.resolve({ conversations: [], counts: [] });
    if (path.endsWith("/hub/settings")) return Promise.resolve({ enabled: false, approval_mode: true, model: null, extra_instructions: null });
    if (path.endsWith("/hub/etiquetas")) return Promise.resolve({ labels: [] });
    return Promise.resolve({});
  });
  while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar();
});

describe("Conversas vazias na tela nova", () => {
  it("painel da direita sem 'Selecione uma conversa'; card sem número diz 'das clientes'", async () => {
    useWaRespostasStore.getState().ativar("loja-1");
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><HubView numeroConectado={false} aoConectarNumero={jest.fn()} /></QueryClientProvider>);
    await waitFor(() => expect(tem("hub-painel-vazio")).toBe(true));
    expect(tudo().includes("As conversas das clientes aparecem aqui.")).toBe(true);
    expect(tudo().includes("Selecione uma conversa")).toBe(false);
    expect(tudo().includes("Escolha uma conversa na lista para abrir.")).toBe(false);
    expect(tudo().includes("conversas dos clientes")).toBe(false);
    expect(tudo().includes("Quando o número estiver conectado, as conversas das clientes aparecem aqui.")).toBe(true);
  });
});
