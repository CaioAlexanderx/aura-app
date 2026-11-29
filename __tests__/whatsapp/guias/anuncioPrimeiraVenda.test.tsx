// Anúncio da 1ª venda do teste (28/11/2026, artboard EssencialTeste, painel 1):
// a loja em teste só ganha o WhatsApp depois da 1ª venda; nessa hora o item aparece com o "novo"
// e o anúncio abre no Painel UMA vez, por loja. Variante do GuiaAnuncio.
import React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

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

import { GuiaAnuncio, anuncioDe, seloNovoWhatsapp } from "@/components/whatsapp/guias/GuiaAnuncio";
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
  return { atualiza: () => act(() => { root.render(<GuiaAnuncio />); }) };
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
const TESTE_LIBERADO = { liberado: true, fase: "teste" };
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

describe("variante e selo", () => {
  it("só o teste liberado (fase teste) é a variante da 1ª venda", () => {
    expect(anuncioDe({ whatsapp_loja: TESTE_LIBERADO })).toBe("primeira_venda");
    expect(anuncioDe({ whatsapp_loja: { liberado: false, fase: "teste_aguardando_venda" } })).toBe("geral");
    expect(anuncioDe({ whatsapp_loja: { liberado: true, fase: "plano" } })).toBe("geral");
    expect(anuncioDe({ plan: "essencial" })).toBe("geral");
  });
  it("selo novo no teste some depois de visto; fora do teste segue como era", () => {
    const co = { id: "c1", whatsapp_loja: TESTE_LIBERADO };
    expect(seloNovoWhatsapp(co, {})).toBe(true);
    expect(seloNovoWhatsapp(co, { "venda:c1": 1 })).toBe(false);
    expect(seloNovoWhatsapp({ id: "c1", whatsapp_loja: { liberado: true, fase: "plano" } }, { "venda:c1": 1 })).toBe(true);
  });
});

describe("anúncio da 1ª venda no Painel", () => {
  it("antes da 1ª venda (aguardando): não aparece", async () => {
    mockState = loja("essencial", { liberado: false, fase: "teste_aguardando_venda" });
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()).toBeNull();
  });

  it("a fase passa a teste/liberado: abre com o texto do artboard, sem bastidor, e só uma vez", async () => {
    mockState = loja("essencial", { liberado: false, fase: "teste_aguardando_venda" });
    alvo("nav.whatsapp"); const m = monta(<GuiaAnuncio />); await espera();
    expect(balao()).toBeNull();

    mockState = loja("essencial", TESTE_LIBERADO);
    m.atualiza(); await espera();
    const bal = balao() as HTMLElement;
    expect(bal).not.toBeNull();
    expect(bal.textContent).toContain("Sua primeira venda saiu");
    expect(bal.textContent).toContain("Agora traga o WhatsApp da loja para a Aura");
    expect(bal.textContent).toContain("No teste, você tem 20 avisos e 5 novidades. Responder quem te chamou não gasta do saldo.");
    expect(bal.textContent).toContain("Agora não");
    expect(bal.textContent).toContain("Mostrar o WhatsApp");
    expect(bal.textContent).not.toMatch(/meta|template|aprova|24 ?h|janela/i);
    expect((lerVistos("u1") as any)["venda:c1"]).toBeGreaterThan(0);

    // recarregar a página: o visto sobrevive e não abre de novo
    document.body.innerHTML = "";
    useWaGuias.setState({ aberto: null, userId: null, vistos: {} });
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()).toBeNull();
  });

  it("Agora não fecha e não volta", async () => {
    mockState = loja("essencial", TESTE_LIBERADO);
    alvo("nav.whatsapp"); const m = monta(<GuiaAnuncio />); await espera();
    act(() => { (document.querySelector("[data-testid='anuncio-agora-nao']") as HTMLElement).click(); });
    expect(balao()).toBeNull();
    m.atualiza(); await espera();
    expect(balao()).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("Mostrar o WhatsApp leva à tela do WhatsApp, no guia de conectar", async () => {
    mockState = loja("essencial", TESTE_LIBERADO);
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    act(() => { (document.querySelector("[data-testid='anuncio-mostrar']") as HTMLElement).click(); });
    expect(mockPush).toHaveBeenCalledWith("/whatsapp");
    expect(useWaGuias.getState().aberto).toBe(1);
    expect(balao()).toBeNull();
  });

  it("outra loja do mesmo usuário (outro company_id) ainda vê o seu", async () => {
    mockState = loja("essencial", TESTE_LIBERADO);
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()).not.toBeNull();
    document.body.innerHTML = "";
    useWaGuias.setState({ aberto: null, userId: null, vistos: {} });
    mockState = loja("essencial", TESTE_LIBERADO, { id: "c2" });
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()).not.toBeNull();
  });

  it("abrir o WhatsApp por conta própria conta como visto (o selo some)", async () => {
    mockState = loja("essencial", TESTE_LIBERADO);
    mockPath = "/whatsapp";
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect((useWaGuias.getState().vistos as any)["venda:c1"]).toBeGreaterThan(0);
  });

  it("no consolidado não abre", async () => {
    mockState = { ...loja("essencial", TESTE_LIBERADO), consolidatedView: true };
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()).toBeNull();
  });

  it("Essencial fechado: sem o item, sem anúncio", async () => {
    mockState = loja("essencial", { liberado: false, fase: "fechado" });
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()).toBeNull();
  });

  it("Negócio pago (fase plano): não é o anúncio da 1ª venda", async () => {
    mockState = loja("negocio", { liberado: true, fase: "plano" });
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()?.textContent || "").not.toContain("Sua primeira venda saiu");
  });
});
