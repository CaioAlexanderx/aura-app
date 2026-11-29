// Conversas no teste do WhatsApp: o servidor recusa a resposta (LIMITE_RESPOSTAS_TESTE). A frase dele aparece
// junto ao campo, de forma clara e fixa (não é toast), e o texto digitado fica (29/11/2026).
import React from "react";
import renderer, { act } from "react-test-renderer";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: "FpktLogo" }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/constants/helpers", () => ({ ...jest.requireActual("@/constants/helpers"), IS_WIDE: true }));
let mockAuth: any;
jest.mock("@/stores/auth", () => ({ useAuthStore: () => mockAuth }));

const mockHub: Record<string, jest.Mock> = {
  settings: jest.fn(), conversations: jest.fn(), messages: jest.fn(), send: jest.fn(),
  catalogo: jest.fn(), orcamentos: jest.fn(), etiquetas: jest.fn(), clienteDaConversa: jest.fn(), reply: jest.fn(), assume: jest.fn(),
};
jest.mock("@/services/hubApi", () => ({ hubApi: new Proxy({}, { get: (_t, k: string) => (...a: any[]) => (mockHub as any)[k](...a) }) }));
jest.mock("@/services/hubProdutoGradeApi", () => ({
  ...jest.requireActual("@/services/hubProdutoGradeApi"),
  hubProdutoGradeApi: new Proxy({}, { get: () => () => Promise.resolve({}) }),
}));

import { HubView } from "@/components/screens/hub/HubView";

const FRASE = "No teste, você já respondeu o máximo de mensagens. As respostas continuam no plano Negócio.";
const agora = new Date(Date.now() - 2 * 3600000).toISOString();
const conv = { id: "conv-1", channel: "whatsapp", external_id: "5511988887777", customer_id: null, customer_name: "Ana Paula", status: "humano", category: null, handoff_reason: null, last_inbound_at: agora, last_message_at: agora, last_message_preview: "Oi", pending_approvals: 0 };
let qc: QueryClient;
let tree: renderer.ReactTestRenderer | null = null;
const flush = async (n = 4) => { for (let i = 0; i < n; i++) await act(async () => { await new Promise((x) => setTimeout(x, 0)); }); };
const porId = (id: string) => tree!.root.findAllByProps({ testID: id });
const textoDe = (n: any): string => (typeof n === "string" ? n : Array.isArray(n?.children) ? n.children.map(textoDe).join("") : n?.children ? textoDe(n.children) : "");

beforeEach(() => {
  Object.values(mockHub).forEach((f) => f.mockReset());
  mockAuth = { company: { id: "c-1", member_role: "owner" }, isStaff: false };
  mockHub.conversations.mockResolvedValue({ conversations: [conv], counts: [] });
  mockHub.messages.mockResolvedValue({ conversation: conv, messages: [], pending_approvals: [] });
  mockHub.etiquetas.mockResolvedValue({ labels: [] });
  mockHub.clienteDaConversa.mockResolvedValue({ cliente: null, sugestao: null });
  mockHub.settings.mockResolvedValue({ enabled: false, approval_mode: true, model: null, extra_instructions: null });
  mockHub.catalogo.mockResolvedValue({ products: [] });
  mockHub.orcamentos.mockResolvedValue({ quotes: [] });
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => { if (tree) act(() => { tree!.unmount(); }); tree = null; qc.clear(); });

async function abrir() {
  await act(async () => { tree = renderer.create(<QueryClientProvider client={qc}><HubView /></QueryClientProvider>); });
  await flush();
  await act(async () => { tree!.root.findAllByProps({ testID: "hub-conv-conv-1" }, { deep: false })[0].props.onPress(); });
  await flush();
}

describe("LIMITE_RESPOSTAS_TESTE", () => {
  it("mostra a frase do servidor junto ao campo e mantém o texto digitado", async () => {
    mockHub.reply.mockRejectedValue(Object.assign(new Error(FRASE), { status: 403, data: { code: "LIMITE_RESPOSTAS_TESTE", error: FRASE } }));
    await abrir();
    const campo = () => porId("hub-campo-mensagem")[0];
    await act(async () => { campo().props.onChangeText("Oi, tem sim!"); });
    await act(async () => { campo().props.onSubmitEditing(); });
    await flush();
    expect(mockHub.reply).toHaveBeenCalledTimes(1);
    const aviso = porId("hub-limite-respostas-teste");
    expect(aviso.length).toBeGreaterThan(0);
    expect(textoDe(aviso[0])).toBe(FRASE);
    expect(aviso[0].props.accessibilityRole).toBe("alert");
    expect(campo().props.value).toBe("Oi, tem sim!"); // não perde o que digitou
    // continua lá depois de mais um tempo (não é toast que some)
    await flush(8);
    expect(porId("hub-limite-respostas-teste").length).toBeGreaterThan(0);
  });

  it("uma resposta aceita limpa o aviso e o campo", async () => {
    mockHub.reply.mockRejectedValueOnce(Object.assign(new Error(FRASE), { status: 403, data: { code: "LIMITE_RESPOSTAS_TESTE", error: FRASE } }));
    mockHub.reply.mockResolvedValueOnce({ ok: true });
    await abrir();
    const campo = () => porId("hub-campo-mensagem")[0];
    await act(async () => { campo().props.onChangeText("Oi"); });
    await act(async () => { campo().props.onSubmitEditing(); });
    await flush();
    expect(porId("hub-limite-respostas-teste").length).toBeGreaterThan(0);
    await act(async () => { campo().props.onSubmitEditing(); });
    await flush();
    expect(porId("hub-limite-respostas-teste").length).toBe(0);
    expect(campo().props.value).toBe("");
  });

  it("outro erro segue pelo caminho de sempre (sem o aviso do limite)", async () => {
    mockHub.reply.mockRejectedValue(Object.assign(new Error("Falhou"), { data: { code: "OUTRO" } }));
    await abrir();
    await act(async () => { porId("hub-campo-mensagem")[0].props.onChangeText("Oi"); });
    await act(async () => { porId("hub-campo-mensagem")[0].props.onSubmitEditing(); });
    await flush();
    expect(porId("hub-limite-respostas-teste").length).toBe(0);
  });
});
