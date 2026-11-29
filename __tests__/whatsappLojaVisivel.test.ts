// WhatsApp liberado por loja (contrato E1, 29/11/2026): o servidor decide pelo
// company.whatsapp_loja; sem o campo (backend antigo, consolidado) o app segue só pelo plano.
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign(() => ({}), { getState: () => ({}) }) }));

import { computeVisibleModules } from "@/hooks/useVisibleModules";

const wa = (fase: string, liberado: boolean) => ({ liberado, fase });

describe("computeVisibleModules + whatsapp_loja", () => {
  it("sem o campo (backend antigo, consolidado): só o plano, como antes", () => {
    expect(computeVisibleModules("negocio", null, null).has("whatsapp")).toBe(true);
    expect(computeVisibleModules("essencial", null, null).has("whatsapp")).toBe(false);
    expect(computeVisibleModules("essencial", null, null, null).has("whatsapp")).toBe(false);
    expect(computeVisibleModules("essencial", null, null).has("hub_social")).toBe(false);
  });

  it("teste de qualquer plano: o item e as Conversas abrem", () => {
    for (const plano of ["essencial", "negocio"]) {
      const v = computeVisibleModules(plano, null, null, wa("teste", true));
      expect(v.has("whatsapp")).toBe(true);
      expect(v.has("hub_social")).toBe(true);
    }
  });

  it("fase plano com liberado: as Conversas (hub_social) acompanham o WhatsApp, até no Negócio", () => {
    const v = computeVisibleModules("negocio", null, null, wa("plano", true));
    expect(v.has("whatsapp")).toBe(true);
    expect(v.has("hub_social")).toBe(true);
    // add-on pago no Essencial: liberado pelo servidor, o item abre
    expect(computeVisibleModules("essencial", null, null, wa("plano", true)).has("whatsapp")).toBe(true);
  });

  it("os 15 dias (bonus) abrem; fechado e encerrado fecham, no Essencial e no Negócio", () => {
    const aberto = computeVisibleModules("essencial", null, null, wa("bonus", true));
    expect(aberto.has("whatsapp")).toBe(true);
    expect(aberto.has("hub_social")).toBe(true);
    for (const fase of ["fechado", "encerrado"]) {
      expect(computeVisibleModules("essencial", null, null, wa(fase, false)).has("whatsapp")).toBe(false);
      expect(computeVisibleModules("negocio", null, null, wa(fase, false)).has("whatsapp")).toBe(false);
    }
  });

  it("fase desconhecida vale pelo `liberado`", () => {
    expect(computeVisibleModules("essencial", null, null, wa("nova_fase", true)).has("whatsapp")).toBe(true);
    expect(computeVisibleModules("negocio", null, null, wa("nova_fase", false)).has("whatsapp")).toBe(false);
  });

  it("o servidor decide: override `true` não reabre o que ele fechou; `false` fecha o que ele abriu", () => {
    expect(computeVisibleModules("negocio", { whatsapp: true }, null, wa("encerrado", false)).has("whatsapp")).toBe(false);
    expect(computeVisibleModules("essencial", { whatsapp: true }, null, wa("fechado", false)).has("whatsapp")).toBe(false);
    expect(computeVisibleModules("negocio", { whatsapp: false }, null, wa("teste", true)).has("whatsapp")).toBe(false);
    expect(computeVisibleModules("negocio", { whatsapp: false }, null, wa("plano", true)).has("whatsapp")).toBe(false);
  });

  it("hub_social acompanha o whatsapp, salvo override false", () => {
    expect(computeVisibleModules("essencial", { hub_social: false }, null, wa("teste", true)).has("hub_social")).toBe(false);
    expect(computeVisibleModules("essencial", { hub_social: false }, null, wa("teste", true)).has("whatsapp")).toBe(true);
  });

  it("membro sem a permissão de clientes não ganha o item", () => {
    const perm = { is_owner: false, permissions: { painel: true } };
    expect(computeVisibleModules("negocio", null, perm, wa("teste", true)).has("whatsapp")).toBe(false);
  });
});
