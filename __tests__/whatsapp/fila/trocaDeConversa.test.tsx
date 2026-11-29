// ============================================================
// Trocar de conversa (aberta -> fechada -> outra): o cabeçalho, as mensagens e o painel CLIENTE são sempre
// os da conversa escolhida, nunca os da anterior. (QA da E2b: a captura mostrava a Bia com o painel da Ana;
// era o servidor de mentira, que devolvia o mesmo cliente para toda conversa. Este teste segura o app.)
// ============================================================
import React from "react";
import { render, screen, fireEvent, waitFor, configure } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

configure({ hostComponentNames: { text: "div", textInput: "input", image: "img", switch: "input", scrollView: "div", modal: "div" } } as any);

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: "FpktLogo" }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/QrCode", () => ({ QrCode: () => null }));
jest.mock("@/constants/helpers", () => ({ ...jest.requireActual("@/constants/helpers"), IS_WIDE: true }));
const mockAuth: any = { company: { id: "loja-1", member_role: "owner" }, isStaff: false };
jest.mock("@/stores/auth", () => ({ useAuthStore: () => mockAuth }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: any[]) => mockRequest(...a), ApiError: class extends Error {} }));

import { HubView } from "@/components/screens/hub/HubView";
import { useWaRespostasStore } from "@/stores/waRespostas";

const h = (n: number) => new Date(Date.now() - n * 3600000).toISOString();
const conv = (id: string, nome: string, fone: string, horas: number) => ({
  id, channel: "whatsapp", external_id: fone, customer_id: null, customer_name: nome, status: "humano", category: null, handoff_reason: null,
  last_inbound_at: h(horas), last_message_at: h(horas), last_message_preview: "oi", pending_approvals: 0, labels: [],
});
const CONVS = [conv("cv-ana", "Ana Paula", "5511900000001", 2), conv("cv-bia", "Bia Torres", "5511900000002", 50), conv("cv-cris", "Cris Alves", "5511900000003", 3)];
const CLIENTES: Record<string, any> = {
  "cv-ana": { id: "c1", name: "Ana Paula Ribeiro", phone: "(11) 90000-0001", email: null, birth_date: null, since: "2025-03-10", last_purchase_at: null, total_spent: null },
  "cv-cris": { id: "c3", name: "Cris Alves Souza", phone: "(11) 90000-0003", email: null, birth_date: null, since: "2024-01-10", last_purchase_at: null, total_spent: null },
};

const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const tocar = (id: string) => {
  const el = ids(id).find((a: any) => typeof a.props.onPress === "function");
  if (!el) throw new Error("sem elemento tocável com testID " + id);
  fireEvent.press(el);
};
const tudo = () => JSON.stringify(screen.toJSON());

beforeEach(() => {
  mockRequest.mockReset();
  mockRequest.mockImplementation((path: string) => {
    if (/\/hub\/conversations$/.test(path)) return Promise.resolve({ conversations: CONVS, counts: [] });
    let m = /\/hub\/conversations\/([^/]+)\/messages$/.exec(path);
    if (m) {
      const c = CONVS.find((x) => x.id === m![1])!;
      return Promise.resolve({ conversation: c, messages: [{ id: "m" + c.id, direction: "inbound", content: "Mensagem de " + c.customer_name, author: "cliente", source_type: null, created_at: c.last_inbound_at }], pending_approvals: [] });
    }
    m = /\/hub\/conversations\/([^/]+)\/cliente$/.exec(path);
    if (m) return Promise.resolve({ cliente: CLIENTES[m[1]] || null, sugestao: null });
    if (path.endsWith("/textos")) return Promise.resolve({ textos: [] });
    if (path.endsWith("/hub/settings")) return Promise.resolve({ enabled: false, approval_mode: true, model: null, extra_instructions: null });
    if (path.endsWith("/hub/etiquetas")) return Promise.resolve({ labels: [] });
    return Promise.resolve({});
  });
  while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar();
});

it("aberta -> fechada -> outra aberta: o painel CLIENTE acompanha a conversa", async () => {
  useWaRespostasStore.getState().ativar("loja-1");
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={qc}><HubView /></QueryClientProvider>);
  await waitFor(() => expect(tem("hub-conv-cv-ana")).toBe(true));

  tocar("hub-conv-cv-ana");
  await waitFor(() => expect(tudo().includes("Ana Paula Ribeiro")).toBe(true));

  tocar("hub-conv-cv-bia");
  await waitFor(() => expect(tem("hub-fechada-nova") || tem("hub-abrir-no-celular")).toBe(true));
  await waitFor(() => expect(tudo().includes("Ana Paula Ribeiro")).toBe(false));
  expect(tudo().includes("Bia Torres")).toBe(true);

  tocar("hub-conv-cv-cris");
  await waitFor(() => expect(tudo().includes("Cris Alves Souza")).toBe(true));
  expect(tudo().includes("Ana Paula Ribeiro")).toBe(false);
  expect(tem("hub-fechada-nova")).toBe(false);
  qc.clear();
});
