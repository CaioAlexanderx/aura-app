// Anúncio do WhatsApp por loja (28/11/2026, artboard EssencialTeste, painel 1):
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

import { GuiaAnuncio, anuncioDe, seloNovoWhatsapp, chaveAnuncio } from "@/components/whatsapp/guias/GuiaAnuncio";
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
const CONEXAO = { liberado: true, fase: "teste_conexao", envio_pago: false };
const BONUS = { liberado: true, fase: "bonus", bonus_ate: "2026-12-14T15:00:00.000Z" };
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
  it("escolhe pela fase do servidor; fase desconhecida decide pelo liberado", () => {
    expect(anuncioDe({ whatsapp_loja: TESTE_LIBERADO })).toBe("liberado");
    expect(anuncioDe({ whatsapp_loja: BONUS })).toBe("bonus");
    expect(anuncioDe({ whatsapp_loja: CONEXAO })).toBe("conexao");
    expect(anuncioDe({ whatsapp_loja: { liberado: true, fase: "teste", envio_pago: false } })).toBe("conexao");
    expect(anuncioDe({ whatsapp_loja: { liberado: true, fase: "teste", envio_pago: true } })).toBe("liberado");
    expect(anuncioDe({ whatsapp_loja: { liberado: false, fase: "teste_fechado" } })).toBe("geral");
    expect(anuncioDe({ whatsapp_loja: { liberado: true, fase: "plano" } })).toBe("geral");
    expect(anuncioDe({ plan: "essencial" })).toBe("geral");
  });
  it("selo novo nas variantes por loja some depois de visto; chaves separadas", () => {
    const co = { id: "c1", whatsapp_loja: TESTE_LIBERADO };
    expect(seloNovoWhatsapp(co, {})).toBe(true);
    expect(seloNovoWhatsapp(co, { "venda:c1": 1 })).toBe(false);
    const cb = { id: "c1", whatsapp_loja: BONUS };
    expect(chaveAnuncio(cb)).toBe("bonus:c1");
    expect(seloNovoWhatsapp(cb, { "venda:c1": 1 })).toBe(true);
    expect(seloNovoWhatsapp(cb, { "bonus:c1": 1 })).toBe(false);
    expect(seloNovoWhatsapp({ id: "c1", whatsapp_loja: { liberado: true, fase: "plano" } }, { "venda:c1": 1 })).toBe(true);
  });
});

describe("anúncio no Painel", () => {
  it("teste só com conexão: NOVO NA AURA, uma vez por loja e usuário, sem bastidor", async () => {
    mockState = loja("negocio", CONEXAO);
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    const bal = balao() as HTMLElement;
    expect(bal).not.toBeNull();
    expect(bal.textContent).toContain("NOVO NA AURA");
    expect(bal.textContent).toContain("Traga o WhatsApp da loja para a Aura");
    expect(bal.textContent).toContain("Conecte o número de hoje e converse com as clientes daqui, vendo as compras de cada uma ao lado. As mensagens automáticas entram no plano Negócio.");
    expect(bal.textContent).toContain("Agora não");
    expect(bal.textContent).toContain("Mostrar o WhatsApp");
    expect(bal.textContent).not.toMatch(/meta|template|aprova|24 ?h|janela|O WhatsApp da loja chegou/i);
    expect((lerVistos("u1") as any)["conexao:c1"]).toBeGreaterThan(0);
    expect(seloNovoWhatsapp({ id: "c1", whatsapp_loja: CONEXAO }, { "conexao:c1": 1 })).toBe(false);
    document.body.innerHTML = "";
    useWaGuias.setState({ aberto: null, userId: null, vistos: {} });
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()).toBeNull(); // recarregar não reabre
  });

  it("ter visto o da conexão não esconde o da equipe nem o da assinatura", async () => {
    mockState = loja("negocio", CONEXAO);
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()).not.toBeNull();
    for (const [w, texto] of [[TESTE_LIBERADO, "WHATSAPP LIBERADO"], [BONUS, "SUA ASSINATURA ESTÁ ATIVA"]] as const) {
      document.body.innerHTML = "";
      useWaGuias.setState({ aberto: null, userId: null, vistos: {} });
      mockState = loja("negocio", w);
      alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
      expect(balao()?.textContent).toContain(texto);
    }
  });

  it("teste_fechado, encerrado e fechado: sem item e sem anúncio", async () => {
    for (const fase of ["teste_fechado", "encerrado", "fechado"]) {
      document.body.innerHTML = "";
      mockState = loja("essencial", { liberado: false, fase });
      alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
      expect(balao()).toBeNull();
    }
  });

  it("teste liberado pela equipe: variante b, sem bastidor, uma vez só", async () => {
    mockState = loja("essencial", { liberado: false, fase: "teste_fechado" });
    alvo("nav.whatsapp"); const m = monta(<GuiaAnuncio />); await espera();
    expect(balao()).toBeNull();
    mockState = loja("essencial", TESTE_LIBERADO);
    m.atualiza(); await espera();
    const bal = balao() as HTMLElement;
    expect(bal).not.toBeNull();
    expect(bal.textContent).toContain("WHATSAPP LIBERADO");
    expect(bal.textContent).toContain("Agora traga o WhatsApp da loja para a Aura");
    expect(bal.textContent).toContain("No teste, você tem 20 avisos e 5 novidades. Responder quem te chamou não gasta do saldo.");
    expect(bal.textContent).toContain("Agora não");
    expect(bal.textContent).toContain("Mostrar o WhatsApp");
    expect(bal.textContent).not.toMatch(/meta|template|aprova|24 ?h|janela|primeira venda/i);
    expect((lerVistos("u1") as any)["venda:c1"]).toBeGreaterThan(0);
    document.body.innerHTML = "";
    useWaGuias.setState({ aberto: null, userId: null, vistos: {} });
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()).toBeNull();
  });

  it("assinou o Essencial (bonus): variante a, também para quem já assinava, uma vez só", async () => {
    mockState = loja("essencial", BONUS);
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    const bal = balao() as HTMLElement;
    expect(bal).not.toBeNull();
    expect(bal.textContent).toContain("SUA ASSINATURA ESTÁ ATIVA");
    expect(bal.textContent).toContain("15 dias de WhatsApp da loja na Aura");
    expect(bal.textContent).toContain("Nesses 15 dias, você tem 50 avisos e 5 novidades. Responder quem te chamou não gasta do saldo.");
    expect(bal.textContent).not.toMatch(/meta|template|aprova|24 ?h|janela|14/i);
    expect((lerVistos("u1") as any)["bonus:c1"]).toBeGreaterThan(0);
    document.body.innerHTML = "";
    useWaGuias.setState({ aberto: null, userId: null, vistos: {} });
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()).toBeNull();
  });

  it("ter visto uma variante não esconde a outra", async () => {
    mockState = loja("essencial", TESTE_LIBERADO);
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()).not.toBeNull();
    document.body.innerHTML = "";
    useWaGuias.setState({ aberto: null, userId: null, vistos: {} });
    mockState = loja("essencial", BONUS);
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()?.textContent).toContain("15 dias de WhatsApp da loja na Aura");
  });

  it("plano pago: só o anúncio geral", async () => {
    mockState = loja("negocio", { liberado: true, fase: "plano" });
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()?.textContent).toContain("O WhatsApp da loja chegou");
    expect(balao()?.textContent).not.toMatch(/15 dias|20 avisos/);
  });

  it("Agora não fecha e não volta", async () => {
    mockState = loja("essencial", BONUS);
    alvo("nav.whatsapp"); const m = monta(<GuiaAnuncio />); await espera();
    act(() => { (document.querySelector("[data-testid='anuncio-agora-nao']") as HTMLElement).click(); });
    expect(balao()).toBeNull();
    m.atualiza(); await espera();
    expect(balao()).toBeNull();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("Mostrar o WhatsApp leva à tela do WhatsApp, no guia de conectar", async () => {
    mockState = loja("essencial", BONUS);
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    act(() => { (document.querySelector("[data-testid='anuncio-mostrar']") as HTMLElement).click(); });
    expect(mockPush).toHaveBeenCalledWith("/whatsapp");
    expect(useWaGuias.getState().aberto).toBe(1);
    expect(balao()).toBeNull();
  });

  it("outra loja do mesmo usuário ainda vê o seu", async () => {
    mockState = loja("essencial", BONUS);
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()).not.toBeNull();
    document.body.innerHTML = "";
    useWaGuias.setState({ aberto: null, userId: null, vistos: {} });
    mockState = loja("essencial", BONUS, { id: "c2" });
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(balao()).not.toBeNull();
  });

  it("abrir o WhatsApp por conta própria conta como visto (o selo some)", async () => {
    mockState = loja("essencial", BONUS);
    mockPath = "/whatsapp";
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect((useWaGuias.getState().vistos as any)["bonus:c1"]).toBeGreaterThan(0);
  });

  it("no consolidado não abre", async () => {
    for (const w of [BONUS, TESTE_LIBERADO, CONEXAO]) {
      document.body.innerHTML = "";
      mockState = { ...loja("essencial", w), consolidatedView: true };
      alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
      expect(balao()).toBeNull();
    }
  });
});
