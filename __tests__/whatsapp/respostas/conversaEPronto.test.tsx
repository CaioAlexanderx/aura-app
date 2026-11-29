// ============================================================
// E4 nas Conversas e no Pronto da conexão:
//   - a bolha enviada com metadata.resposta_aura=true leva "Resposta da Aura" (e só ela);
//   - a lista de conversas marca "Para responder" quando `para_responder` (campo ausente = sem marca);
//   - o Pronto da conexão oferece "Ligar as respostas da Aura" só quando a aba existe, e leva a ela.
// ============================================================
import React from "react";
import { render, screen, fireEvent, waitFor, act, configure } from "@testing-library/react-native";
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
jest.mock("@/services/companiesApi", () => ({ companiesApi: { getProfile: () => Promise.resolve({ trade_name: "Lume Moda" }) } }));
const mockProgresso = { itens: ["numero", "eventos", "perfil"].map((item) => ({ item, estado: "ok" })), concluido: true, pronto: true };
jest.mock("@/services/waApi", () => {
  const actual = jest.requireActual("@/services/waApi");
  return { ...actual, waApi: { connect: jest.fn(() => Promise.resolve({ connected: true })), disconnect: jest.fn(), conexaoProgresso: () => Promise.resolve(mockProgresso), conexaoFunil: () => Promise.resolve({ ok: true }), conexaoLinkPorEmail: jest.fn() } };
});

import { HubView } from "@/components/screens/hub/HubView";
import { ConexaoCard } from "@/components/whatsapp/ConexaoCard";
import { useWaRespostasStore } from "@/stores/waRespostas";

const h = (n: number) => new Date(Date.now() - n * 3600000).toISOString();
const conv = (id: string, nome: string, fone: string, extra: any = {}) => ({
  id, channel: "whatsapp", external_id: fone, customer_id: null, customer_name: nome, status: "humano", category: null, handoff_reason: null,
  last_inbound_at: h(1), last_message_at: h(1), last_message_preview: "vcs tem aquela saia em G ainda?", pending_approvals: 0, labels: [], ...extra,
});
const CONVS = [
  conv("cv-joao", "João Pedro", "5511900000001", { para_responder: true }),
  conv("cv-cris", "Cris Alves", "5511900000002", { para_responder: false }),
  conv("cv-bia", "Bia Torres", "5511900000003"), // campo ausente
];
const MSGS: any[] = [
  { id: "m1", direction: "inbound", content: "boa tarde, quanto falta do meu crediário?", author: "cliente", source_type: null, created_at: h(1) },
  { id: "m2", direction: "outbound", content: "Oi, João. No seu crediário da Lume Moda estão em aberto:", author: "humano", source_type: "humano", status: "lida", created_at: h(1), metadata: { resposta_aura: true } },
  { id: "m3", direction: "outbound", content: "Oi, passei aqui para dizer que já separei.", author: "humano", source_type: "humano", status: "lida", created_at: h(1) },
  { id: "m5", direction: "outbound", content: "Pix copia e cola da parcela 3 de 5 · R$ 89,90\n00020126580014BR.GOV.BCB.PIX0136aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee5204000053039865406089.905802BR5909LUME MODA6009SAO PAULO62070503***6304ABCD", author: "humano", source_type: "humano", status: "lida", created_at: h(1), metadata: { resposta_aura: true } },
  { id: "m4", direction: "outbound", content: "Resposta falsa de cliente", author: "humano", source_type: "humano", created_at: h(1), metadata: { resposta_aura: false } },
];

const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const tudo = () => JSON.stringify(screen.toJSON());

describe("Conversas", () => {
  beforeEach(() => {
    mockRequest.mockReset();
    mockRequest.mockImplementation((path: string) => {
      if (/\/hub\/conversations$/.test(path)) return Promise.resolve({ conversations: CONVS, counts: [] });
      const m = /\/hub\/conversations\/([^/]+)\/messages$/.exec(path);
      if (m) return Promise.resolve({ conversation: CONVS.find((c) => c.id === m[1])!, messages: MSGS, pending_approvals: [] });
      if (/\/cliente$/.test(path)) return Promise.resolve({ cliente: null, sugestao: null });
      if (path.endsWith("/hub/settings")) return Promise.resolve({ enabled: false, approval_mode: true, model: null, extra_instructions: null });
      if (path.endsWith("/hub/etiquetas")) return Promise.resolve({ labels: [] });
      return Promise.resolve({});
    });
    while (useWaRespostasStore.getState().usos > 0) useWaRespostasStore.getState().desativar();
  });
  const montar = async () => {
    useWaRespostasStore.getState().ativar("loja-1");
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={qc}><HubView /></QueryClientProvider>);
    await waitFor(() => expect(tem("hub-conv-cv-joao")).toBe(true));
  };

  it("lista: 'Para responder' só na conversa com para_responder=true (false e campo ausente = sem marca)", async () => {
    await montar();
    expect(tem("hub-conv-para-responder-cv-joao")).toBe(true);
    expect(tudo().split("Para responder").length - 1).toBe(1);
    expect(tem("hub-conv-para-responder-cv-cris")).toBe(false);
    expect(tem("hub-conv-para-responder-cv-bia")).toBe(false);
  });

  it("bolha: 'Resposta da Aura' só na mensagem enviada com resposta_aura=true", async () => {
    await montar();
    fireEvent.press(ids("hub-conv-cv-joao").find((a: any) => typeof a.props.onPress === "function")!);
    await waitFor(() => expect(tem("hub-msg-m2")).toBe(true));
    expect(tem("hub-msg-resposta-aura-m2")).toBe(true);
    expect(ids("hub-msg-resposta-aura-m2")[0].props.children).toBe("Resposta da Aura");
    expect(tem("hub-msg-resposta-aura-m3")).toBe(false);
    expect(tem("hub-msg-resposta-aura-m4")).toBe(false);
    expect(tem("hub-msg-resposta-aura-m1")).toBe(false);
    // O Pix inteiro vem na mensagem: só o começo do código aparece, numa linha; o resto fica guardado.
    await waitFor(() => expect(tem("hub-msg-codigo-pix")).toBe(true));
    const cod = ids("hub-msg-codigo-pix")[0].props.children;
    expect(cod).toBe("00020126580014BR.GOV.BCB.PIX0136…");
    expect(tudo()).not.toContain("5204000053039865406");
    expect(tudo()).toContain("Pix copia e cola da parcela 3 de 5");
    // a resposta da Aura não leva o autor "EQUIPE" no rodapé; as demais seguem com ele.
    expect(tem("hub-msg-autor-m2")).toBe(false);
    expect(tem("hub-msg-autor-m3")).toBe(true);
  });
});

describe("Pronto da conexão", () => {
  const STATUS: any = { connected: false, phone_display: null, waba_id: null, queue: {}, schema_pending: false, embedded_signup: { app_id: "1", config_id: "cfg-1", graph_version: "v21.0" } };
  const flush = () => act(async () => { for (let i = 0; i < 6; i++) await Promise.resolve(); });
  async function pronto(extra: any) {
    (window as any).FB = { init: jest.fn(), login: (cb: any) => { (window as any).__cb = cb; } };
    render(<ConexaoCard vidro companyId="loja-1" status={STATUS} onChanged={() => {}} lojaNome="Lume Moda" {...extra} />);
    await flush();
    fireEvent.press(ids("wa-varejo-conectar").find((a: any) => typeof a.props.onPress === "function")!);
    await flush();
    await act(async () => {
      window.dispatchEvent(new MessageEvent("message", { data: JSON.stringify({ type: "WA_EMBEDDED_SIGNUP", event: "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING", data: { waba_id: "w", phone_number_id: "p" } }), origin: "https://www.facebook.com" }));
    });
    await act(async () => { (window as any).__cb({ authResponse: { code: "c" } }); });
    await flush();
    await waitFor(() => expect(tem("wa-conexao-pronto")).toBe(true));
  }

  it("com a aba: o cartão 'Ligar as respostas da Aura' aparece e leva a ela", async () => {
    const onProximo = jest.fn();
    await pronto({ onProximo, respostasDaAura: true });
    expect(tudo()).toContain("Ligar as respostas da Aura");
    expect(tudo()).toContain("Parcelas, Pix e comprovante quando a cliente pergunta.");
    expect(tem("wa-conexao-proximo-conversas")).toBe(true);
    fireEvent.press(ids("wa-conexao-proximo-respostas").find((a: any) => typeof a.props.onPress === "function")!);
    expect(onProximo).toHaveBeenCalledWith("respostas");
  });

  it("sem a aba (404, consolidado, loja real): nenhum cartão, só 'Ver as conversas'", async () => {
    await pronto({ onProximo: jest.fn() });
    expect(tem("wa-conexao-proximo-respostas")).toBe(false);
    expect(tudo()).not.toContain("Ligar as respostas da Aura");
    expect(tem("wa-conexao-proximo-conversas")).toBe(true);
  });
});
