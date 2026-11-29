// ============================================================
// E5 no Pronto da conexão: o cartão "Baixar o cartaz da vitrine" aparece só quando o cartaz está disponível (tem
// número), ao lado dos que já existem, e o toque o entrega ao pai (que abre a janela de impressão no mesmo gesto).
// ============================================================
import React from "react";
import { render, screen, fireEvent, waitFor, act, configure } from "@testing-library/react-native";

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

import { ConexaoCard } from "@/components/whatsapp/ConexaoCard";

const ids = (id: string) => screen.UNSAFE_queryAllByProps({ testID: id });
const tem = (id: string) => ids(id).length > 0;
const tudo = () => JSON.stringify(screen.toJSON());

describe("Pronto da conexão · cartaz", () => {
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

  it("com o cartaz disponível: o cartão aparece ao lado dos outros e o toque o entrega ao pai, sem sair do Pronto", async () => {
    const onProximo = jest.fn();
    await pronto({ onProximo, respostasDaAura: true, cartazDaLoja: true });
    expect(tudo()).toContain("Baixar o cartaz da vitrine");
    expect(tudo()).toContain("Um QR para a cliente chamar a loja no WhatsApp.");
    expect(tem("wa-conexao-proximo-conversas")).toBe(true);
    expect(tem("wa-conexao-proximo-respostas")).toBe(true);
    fireEvent.press(ids("wa-conexao-proximo-cartaz").find((a: any) => typeof a.props.onPress === "function")!);
    expect(onProximo).toHaveBeenCalledWith("cartaz");
    expect(tem("wa-conexao-pronto")).toBe(true); // o Pronto continua na tela
  });

  it("papéis lidos: o cartão 'Pôr o QR no cupom e no carnê' leva a Papéis da loja e não liga nada", async () => {
    const onProximo = jest.fn();
    await pronto({ onProximo, respostasDaAura: true, cartazDaLoja: true, papeisDaLoja: true });
    expect(tudo()).toContain("Pôr o QR no cupom e no carnê");
    fireEvent.press(ids("wa-conexao-proximo-papeis").find((a: any) => typeof a.props.onPress === "function")!);
    expect(onProximo).toHaveBeenCalledWith("papeis");
    expect(mockRequest.mock.calls.some((c: any[]) => c[1]?.method === "PUT")).toBe(false);
  });

  it("sem cartaz (404, sem número, consolidado, loja real): nenhum cartão do cartaz", async () => {
    await pronto({ onProximo: jest.fn(), respostasDaAura: true });
    expect(tem("wa-conexao-proximo-cartaz")).toBe(false);
    expect(tudo()).not.toContain("Baixar o cartaz");
    expect(tem("wa-conexao-proximo-conversas")).toBe(true);
    expect(tem("wa-conexao-proximo-papeis")).toBe(false);
  });
});
