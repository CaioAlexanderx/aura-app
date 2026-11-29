// Aviso "Disponível no plano Negócio": o componente, o 403 PLANO_NEGOCIO vindo do servidor por qualquer
// caminho, a central de guias e a tela da equipe (teste do WhatsApp só com conexão, 29/11/2026).
import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const mockPush = jest.fn();
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-router", () => ({ usePathname: () => "/", useRouter: () => ({ push: mockPush }), router: { push: mockPush } }));
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign(() => ({}), { getState: () => ({}) }) }));
jest.mock("@/utils/companyAtual", () => ({ useCompanyAtual: () => null, companyAtual: () => null }));

import { AvisoPlanoNegocio } from "@/components/whatsapp/AvisoPlanoNegocio";
import { useAvisoPlano } from "@/stores/waPlanoNegocio";
import { TEXTO_AVISO_PLANO_NEGOCIO } from "@/utils/waTeste";
import { request } from "@/services/api";
import { GuiaMenu } from "@/components/whatsapp/guias/GuiaMenu";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const roots: Root[] = [];
function monta(el: React.ReactElement) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  roots.push(root);
  act(() => { root.render(el); });
}
const q = (id: string) => document.querySelector(`[data-testid='${id}']`) as HTMLElement | null;
afterEach(() => { roots.splice(0).forEach((r) => { try { act(() => { r.unmount(); }); } catch { /* ok */ } }); document.body.innerHTML = ""; useAvisoPlano.setState({ aberto: false }); mockPush.mockClear(); });

describe("AvisoPlanoNegocio", () => {
  it("fechado por padrão: nenhum cartão fixo", () => {
    monta(<AvisoPlanoNegocio />);
    expect(q("wa-aviso-plano")).toBeNull();
  });
  it("aberto: título, frase aprovada e os dois botões; sem bastidor", () => {
    useAvisoPlano.setState({ aberto: true });
    monta(<AvisoPlanoNegocio />);
    const el = q("wa-aviso-plano") as HTMLElement;
    expect(el).not.toBeNull();
    expect(q("aviso-plano-titulo")!.textContent).toContain("Disponível no plano Negócio");
    expect(q("aviso-plano-texto")!.textContent).toBe(TEXTO_AVISO_PLANO_NEGOCIO);
    expect(el.textContent).toContain("Ver os planos");
    expect(el.textContent).toContain("Entendi");
    expect(el.textContent).not.toMatch(/meta|template|aprova|janela|à vontade/i);
  });
  it("Entendi fecha; Ver os planos fecha e vai para a página de Planos", () => {
    useAvisoPlano.setState({ aberto: true });
    monta(<AvisoPlanoNegocio />);
    act(() => { q("aviso-plano-entendi")!.click(); });
    expect(q("wa-aviso-plano")).toBeNull();
    act(() => { useAvisoPlano.setState({ aberto: true }); });
    act(() => { q("aviso-plano-planos")!.click(); });
    expect(mockPush).toHaveBeenCalledWith("/(tabs)/planos");
    expect(useAvisoPlano.getState().aberto).toBe(false);
  });
});

describe("servidor responde 403 PLANO_NEGOCIO por qualquer caminho", () => {
  const realFetch = (global as any).fetch;
  afterEach(() => { (global as any).fetch = realFetch; });
  it("abre o mesmo aviso em vez de só mostrar erro cru", async () => {
    (global as any).fetch = jest.fn(() => Promise.resolve({ ok: false, status: 403, json: () => Promise.resolve({ code: "PLANO_NEGOCIO", error: "Disponível no plano Negócio." }) }));
    await expect(request("/qualquer/rota", { method: "POST", body: {}, retry: 0 } as any)).rejects.toMatchObject({ status: 403, code: "PLANO_NEGOCIO" });
    expect(useAvisoPlano.getState().aberto).toBe(true);
  });
  it("outro 403 não abre o aviso", async () => {
    (global as any).fetch = jest.fn(() => Promise.resolve({ ok: false, status: 403, json: () => Promise.resolve({ code: "ADDON_REQUIRED", error: "x" }) }));
    await expect(request("/qualquer/rota", { method: "POST", body: {}, retry: 0 } as any)).rejects.toBeTruthy();
    expect(useAvisoPlano.getState().aberto).toBe(false);
  });
});

describe("central de guias no teste só com conexão", () => {
  const props = { conectado: false, vistos: {}, hubVisible: true, celular: false, onEscolher: jest.fn(), onFechar: jest.fn() };
  it("mostra só o guia de conectar; 2 e 3 escondidos", () => {
    monta(<GuiaMenu {...props} soConexao />);
    const txt = document.body.textContent || "";
    expect(txt).toContain("Conectar o número da loja");
    expect(txt).not.toContain("Ligar as mensagens automáticas");
    expect(txt).not.toContain("Como usar a conversa");
  });
  it("fora do teste só com conexão, os três", () => {
    monta(<GuiaMenu {...props} />);
    const txt = document.body.textContent || "";
    expect(txt).toContain("Ligar as mensagens automáticas");
    expect(txt).toContain("Como usar a conversa");
  });
});
