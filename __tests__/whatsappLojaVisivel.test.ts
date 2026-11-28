// WhatsApp liberado por loja (28/11/2026, backend#1162): o servidor decide
// pelo company.whatsapp_loja; o Negocio segue por plano.
jest.mock("@/stores/auth", () => ({ useAuthStore: Object.assign(() => ({}), { getState: () => ({}) }) }));

import { computeVisibleModules } from "@/hooks/useVisibleModules";

const teste = (fase: string, liberado: boolean) => ({ liberado, fase });

describe("computeVisibleModules + whatsapp_loja", () => {
  it("sem o campo (backend antigo, consolidado): só o plano, como antes", () => {
    expect(computeVisibleModules("negocio", null, null).has("whatsapp")).toBe(true);
    expect(computeVisibleModules("essencial", null, null).has("whatsapp")).toBe(false);
    expect(computeVisibleModules("essencial", null, null, null).has("whatsapp")).toBe(false);
  });

  it("Negócio em teste antes da 1ª venda: o item não existe", () => {
    const v = computeVisibleModules("negocio", null, null, teste("teste_aguardando_venda", false));
    expect(v.has("whatsapp")).toBe(false);
  });

  it("depois da 1ª venda: abre, com as Conversas", () => {
    const v = computeVisibleModules("negocio", null, null, teste("teste", true));
    expect(v.has("whatsapp")).toBe(true);
    expect(v.has("hub_social")).toBe(true);
  });

  it("loja Essencial liberada pelo servidor abre por loja, não por plano", () => {
    expect(computeVisibleModules("essencial", null, null, teste("teste", true)).has("whatsapp")).toBe(true);
    expect(computeVisibleModules("essencial", null, null, teste("fechado", false)).has("whatsapp")).toBe(false);
  });

  it("Negócio pago (fase plano) segue o plano", () => {
    expect(computeVisibleModules("negocio", null, null, teste("plano", true)).has("whatsapp")).toBe(true);
    expect(computeVisibleModules("essencial", null, null, teste("plano", true)).has("whatsapp")).toBe(false);
  });

  it("override explícito vence o servidor", () => {
    expect(computeVisibleModules("negocio", { whatsapp: false }, null, teste("teste", true)).has("whatsapp")).toBe(false);
    expect(computeVisibleModules("negocio", { whatsapp: true }, null, teste("teste_aguardando_venda", false)).has("whatsapp")).toBe(true);
  });

  it("membro sem a permissão de clientes não ganha o item", () => {
    const perm = { is_owner: false, permissions: { painel: true } };
    expect(computeVisibleModules("negocio", null, perm, teste("teste", true)).has("whatsapp")).toBe(false);
  });
});

describe("fases dos 14 dias do Essencial", () => {
  it("bonus abre o item e as Conversas; encerrado e fechado fazem o item sumir", () => {
    const aberto = computeVisibleModules("essencial", null, null, { liberado: true, fase: "bonus" });
    expect(aberto.has("whatsapp")).toBe(true);
    expect(aberto.has("hub_social")).toBe(true);
    expect(computeVisibleModules("negocio", null, null, { liberado: false, fase: "encerrado" }).has("whatsapp")).toBe(false);
    expect(computeVisibleModules("essencial", null, null, { liberado: false, fase: "encerrado" }).has("whatsapp")).toBe(false);
  });
});
