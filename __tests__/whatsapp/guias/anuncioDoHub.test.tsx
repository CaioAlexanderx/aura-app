// Anúncio do WhatsApp no Painel (29/11/2026): o hub chegou. Uma vez por pessoa, só para a tela nova,
// sem automáticas, sem saldos e sem "primeira venda": ensina a conectar e conversar.
import React from "react";
import { act } from "react";
import { createRoot } from "react-dom/client";
type Root = ReturnType<typeof createRoot>;

const mockPush = jest.fn();
let mockState: any;
let mockPath = "/";
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-router", () => ({ usePathname: () => mockPath, useRouter: () => ({ push: mockPush }), router: { push: mockPush } }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => mockState }));
jest.mock("@/hooks/useVisibleModules", () => {
  const actual = jest.requireActual("@/hooks/useVisibleModules");
  return {
    ...actual,
    useVisibleModules: () => actual.computeVisibleModules(mockState.company.plan, null, null, mockState.company.whatsapp_loja),
  };
});

import { GuiaAnuncio, seloNovoWhatsapp } from "@/components/whatsapp/guias/GuiaAnuncio";
import { usePainelDeEstreia } from "@/stores/painelDeEstreia";
import { useWaGuias } from "@/stores/waGuias";
import { lerVistos } from "@/utils/waGuiasVistos";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const montados: Root[] = [];
function monta(el: React.ReactElement) {
  const host = document.createElement("div");
  document.body.appendChild(host);
  const root = createRoot(host);
  montados.push(root);
  act(() => { root.render(el); });
}
function alvo(chave: string) {
  const d = document.createElement("div");
  d.setAttribute("data-tour", chave);
  (d as any).getBoundingClientRect = () => ({ left: 20, top: 300, width: 200, height: 40, right: 220, bottom: 340, x: 20, y: 300 });
  (d as any).scrollIntoView = jest.fn();
  d.addEventListener("click", () => mockPush("/whatsapp"));
  document.body.appendChild(d);
  return d;
}
const loja = (plan: string, whatsapp_loja: any, extra: any = {}) => ({
  user: { id: "u1", is_staff: false }, isDemo: false, consolidatedView: false,
  company: { id: "c1", plan, is_sandbox: true, whatsapp_loja, ...extra },
});
async function espera() { await act(async () => { jest.advanceTimersByTime(2000); }); }
const balao = () => document.querySelector("[data-testid='wa-guia-anuncio']") as HTMLElement | null;

beforeEach(() => {
  jest.useFakeTimers();
  mockPush.mockClear();
  mockPath = "/";
  useWaGuias.setState({ aberto: null, userId: null, vistos: {} });
  try { localStorage.clear(); } catch { /* ok */ }
});
afterEach(() => { montados.splice(0).forEach((r) => { try { act(() => { r.unmount(); }); } catch { /* ok */ } }); document.body.innerHTML = ""; jest.useRealTimers(); });

describe("anúncio do hub", () => {
  it("loja em teste (qualquer plano): abre com o texto novo, sem automáticas, saldo nem bastidor, e só uma vez", async () => {
    mockState = loja("essencial", { liberado: true, fase: "teste" });
    alvo("nav.whatsapp");
    monta(<GuiaAnuncio />);
    await espera();
    expect(balao()).not.toBeNull();
    expect(document.querySelector("[data-testid='anuncio-titulo']")?.textContent).toBe("O WhatsApp da loja chegou.");
    const txt = document.querySelector("[data-testid='anuncio-texto']")?.textContent || "";
    expect(txt).toBe("Traga o número que a loja já usa e converse com as clientes daqui, com a ficha de cada uma ao lado. Produto, orçamento e Pix saem em um toque.");
    expect(txt).not.toMatch(/automátic|sozinho|saldo|avisos|novidades|20|primeira venda|meta|template|modelo|janela/i);
    expect(document.body.textContent).not.toContain("Sua primeira venda saiu");
    expect(lerVistos("u1").anuncio).toBeTruthy();
    // fechou e voltou: não repete
    act(() => { (document.querySelector("[data-testid='anuncio-agora-nao']") as HTMLElement).click(); });
    expect(balao()).toBeNull();
    montados.splice(0).forEach((r) => act(() => r.unmount())); document.body.innerHTML = "";
    alvo("nav.whatsapp");
    monta(<GuiaAnuncio />);
    await espera();
    expect(balao()).toBeNull();
  });

  it("no Painel de estreia espera, sem gastar a vez; anuncia quando o Painel de sempre volta", async () => {
    mockState = loja("essencial", { liberado: true, fase: "teste" });
    usePainelDeEstreia.setState({ naTela: true });
    alvo("nav.whatsapp");
    monta(<GuiaAnuncio />);
    await espera();
    expect(balao()).toBeNull();
    expect(lerVistos("u1").anuncio).toBeFalsy();
    act(() => { usePainelDeEstreia.setState({ naTela: false }); });
    await espera();
    expect(balao()).not.toBeNull();
  });

  it("conta nova, ainda no teste: não é novidade, e não aparece quando ela assina", async () => {
    mockState = { ...loja("essencial", { liberado: true, fase: "teste" }), trialActive: true };
    alvo("nav.whatsapp");
    monta(<GuiaAnuncio />);
    await espera();
    expect(balao()).toBeNull();
    expect(lerVistos("u1").anuncio).toBeTruthy();
    montados.splice(0).forEach((r) => act(() => r.unmount()));
    mockState = { ...loja("essencial", { liberado: true, fase: "plano" }), trialActive: false };
    monta(<GuiaAnuncio />);
    await espera();
    expect(balao()).toBeNull();
  });

  it("teste vencido ou Essencial sem os 15 dias (liberado false): não anuncia", async () => {
    for (const fase of ["encerrado", "fechado"]) {
      mockState = loja("essencial", { liberado: false, fase });
      alvo("nav.whatsapp");
      monta(<GuiaAnuncio />);
      await espera();
      expect(balao()).toBeNull();
      montados.splice(0).forEach((r) => act(() => r.unmount())); document.body.innerHTML = "";
    }
  });

  it("'Mostrar o WhatsApp' leva à tela do WhatsApp (sem abrir guia nenhum)", async () => {
    mockState = loja("negocio", { liberado: true, fase: "plano" });
    alvo("nav.whatsapp");
    monta(<GuiaAnuncio />);
    await espera();
    act(() => { (document.querySelector("[data-testid='anuncio-mostrar']") as HTMLElement).click(); });
    expect(mockPush).toHaveBeenCalledWith("/whatsapp");
    expect(useWaGuias.getState().aberto === 1).toBe(false);
  });

  it("o selo 'novo' do item segue ligado", () => {
    expect(seloNovoWhatsapp({ whatsapp_loja: { fase: "teste", liberado: true } }, {})).toBe(true);
    expect(seloNovoWhatsapp(null, {})).toBe(true);
  });
});
