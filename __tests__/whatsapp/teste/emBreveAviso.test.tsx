// Envio pago "em breve": aviso, ENVIO_EM_BREVE e anúncio. Base: anuncioPorLoja.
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

import { GuiaAnuncio, anuncioDe } from "@/components/whatsapp/guias/GuiaAnuncio";
import { useWaGuias } from "@/stores/waGuias";
import { AvisoPlanoNegocio } from "@/components/whatsapp/AvisoPlanoNegocio";
import { useAvisoPlano } from "@/stores/waPlanoNegocio";
import { request } from "@/services/api";
import { envioPagoBloqueado, motivoEnvioPago, TEXTO_AVISO_EM_BREVE, TEXTO_AVISO_PLANO_NEGOCIO } from "@/utils/waTeste";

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
const loja = (plan: string, whatsapp_loja: any) => ({
  user: { id: "u1", is_staff: false }, isDemo: false, consolidatedView: false,
  company: { id: "c1", plan, is_sandbox: true, whatsapp_loja },
});
const EB = { envio_pago: false, envio_pago_motivo: "em_breve" };
const q = (id: string) => document.querySelector(`[data-testid='${id}']`) as HTMLElement | null;
async function espera() { await act(async () => { jest.advanceTimersByTime(2000); }); }
beforeEach(() => {
  jest.useFakeTimers(); mockPush.mockClear(); mockPath = "/";
  useWaGuias.setState({ aberto: null, userId: null, vistos: {} });
  useAvisoPlano.setState({ aberto: false, variante: "plano_negocio" });
  try { localStorage.clear(); } catch { /* ok */ }
});
afterEach(() => { montados.splice(0).forEach((r) => { try { act(() => { r.unmount(); }); } catch { /* ok */ } }); document.body.innerHTML = ""; jest.useRealTimers(); });

describe("regra", () => {
  it("bloqueia qualquer fase com envio_pago false; motivo vem do servidor; ausente/true não bloqueiam", () => {
    for (const fase of ["plano", "bonus", "teste", "teste_conexao"]) {
      const c = { whatsapp_loja: { liberado: true, fase, ...EB } };
      expect(envioPagoBloqueado(c)).toBe(true);
      expect(motivoEnvioPago(c)).toBe("em_breve");
    }
    expect(motivoEnvioPago({ whatsapp_loja: { liberado: true, fase: "teste", envio_pago: false } })).toBe("plano_negocio");
    expect(motivoEnvioPago({ whatsapp_loja: { liberado: true, fase: "plano", envio_pago: true } })).toBeNull();
    expect(motivoEnvioPago({ whatsapp_loja: { liberado: true, fase: "plano" } })).toBeNull();
    expect(motivoEnvioPago({ whatsapp_loja: { liberado: true, fase: "teste_conexao" } })).toBe("plano_negocio");
  });
});

describe("aviso", () => {
  it("em breve: título, frase, só Entendi; plano_negocio segue com Ver os planos", () => {
    useAvisoPlano.setState({ aberto: true, variante: "em_breve" });
    const h = document.createElement("div"); document.body.appendChild(h);
    const root = createRoot(h); montados.push(root);
    act(() => { root.render(<AvisoPlanoNegocio />); });
    expect(q("aviso-plano-titulo")!.textContent).toContain("Em breve");
    expect(q("aviso-plano-texto")!.textContent).toBe(TEXTO_AVISO_EM_BREVE);
    expect(q("aviso-plano-planos")).toBeNull();
    act(() => { useAvisoPlano.setState({ aberto: true, variante: "plano_negocio" }); });
    expect(q("aviso-plano-texto")!.textContent).toBe(TEXTO_AVISO_PLANO_NEGOCIO);
    expect(q("aviso-plano-planos")).not.toBeNull();
    act(() => { useAvisoPlano.setState({ aberto: true, variante: "em_breve" }); });
    act(() => { q("aviso-plano-entendi-principal")!.click(); });
    expect(useAvisoPlano.getState().aberto).toBe(false);
  });
  for (const status of [403, 409]) {
    it(`servidor ${status} ENVIO_EM_BREVE abre a variante em breve`, async () => {
      jest.useRealTimers();
      const real = (global as any).fetch;
      (global as any).fetch = jest.fn(() => Promise.resolve({ ok: false, status, json: () => Promise.resolve({ code: "ENVIO_EM_BREVE", error: "x" }) }));
      await expect(request("/rota", { method: "POST", body: {}, retry: 0 } as any)).rejects.toMatchObject({ code: "ENVIO_EM_BREVE" });
      expect(useAvisoPlano.getState()).toMatchObject({ aberto: true, variante: "em_breve" });
      (global as any).fetch = real;
    });
  }
});

describe("anúncio com em_breve", () => {
  const TXT_BASE = "Conecte o número de hoje e converse com as clientes daqui, vendo as compras de cada uma ao lado.";
  for (const fase of ["plano", "bonus", "teste", "teste_conexao"]) {
    it(`fase ${fase}: abre a variante de conexão sem a frase das automáticas`, async () => {
      mockState = loja("negocio", { liberado: true, fase, ...EB });
      expect(anuncioDe(mockState.company)).toBe("conexao");
      alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
      expect(q("anuncio-texto")!.textContent).toBe(TXT_BASE);
      expect(q("anuncio-titulo")!.textContent).toContain("Traga o WhatsApp da loja para a Aura");
      expect(q("wa-guia-anuncio")!.textContent).not.toMatch(/automáticas|50 avisos|20 avisos|novidades/);
    });
  }
  it("controle: envio_pago true e ausente seguem como hoje; plano_negocio mantém a frase", async () => {
    expect(anuncioDe({ whatsapp_loja: { liberado: true, fase: "bonus", envio_pago: true } })).toBe("bonus");
    expect(anuncioDe({ whatsapp_loja: { liberado: true, fase: "plano" } })).toBe("geral");
    mockState = loja("negocio", { liberado: true, fase: "teste_conexao", envio_pago: false, envio_pago_motivo: "plano_negocio" });
    alvo("nav.whatsapp"); monta(<GuiaAnuncio />); await espera();
    expect(q("anuncio-texto")!.textContent).toContain("As mensagens automáticas entram no plano Negócio.");
  });
});
