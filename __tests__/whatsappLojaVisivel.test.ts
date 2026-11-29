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

  it("teste sem liberação da equipe: o item não existe", () => {
    const v = computeVisibleModules("negocio", null, null, teste("teste_fechado", false));
    expect(v.has("whatsapp")).toBe(false);
  });

  it("teste liberado pela equipe: abre, com as Conversas", () => {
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

  it("com o servidor presente ele decide: override false fecha; override true não reabre liberado:false", () => {
    expect(computeVisibleModules("negocio", { whatsapp: false }, null, teste("teste", true)).has("whatsapp")).toBe(false);
    expect(computeVisibleModules("negocio", { whatsapp: false }, null, teste("bonus", true)).has("whatsapp")).toBe(false);
    expect(computeVisibleModules("negocio", { whatsapp: true }, null, teste("teste_fechado", false)).has("whatsapp")).toBe(false);
    expect(computeVisibleModules("essencial", { whatsapp: true }, null, teste("teste_fechado", false)).has("whatsapp")).toBe(false);
    expect(computeVisibleModules("essencial", { whatsapp: true }, null, teste("encerrado", false)).has("whatsapp")).toBe(false);
  });

  it("sem o campo do servidor, o override true segue abrindo (backend antigo)", () => {
    expect(computeVisibleModules("essencial", { whatsapp: true }, null).has("whatsapp")).toBe(true);
  });

  it("fase desconhecida: vale o liberado", () => {
    expect(computeVisibleModules("essencial", null, null, teste("fase_nova", true)).has("whatsapp")).toBe(true);
    expect(computeVisibleModules("negocio", null, null, teste("fase_nova", false)).has("whatsapp")).toBe(false);
  });

  it("membro sem a permissão de clientes não ganha o item", () => {
    const perm = { is_owner: false, permissions: { painel: true } };
    expect(computeVisibleModules("negocio", null, perm, teste("teste", true)).has("whatsapp")).toBe(false);
  });
});

describe("fases dos 15 dias do Essencial", () => {
  it("bonus abre o item e as Conversas; encerrado e fechado fazem o item sumir", () => {
    const aberto = computeVisibleModules("essencial", null, null, { liberado: true, fase: "bonus" });
    expect(aberto.has("whatsapp")).toBe(true);
    expect(aberto.has("hub_social")).toBe(true);
    expect(computeVisibleModules("negocio", null, null, { liberado: false, fase: "encerrado" }).has("whatsapp")).toBe(false);
    expect(computeVisibleModules("essencial", null, null, { liberado: false, fase: "encerrado" }).has("whatsapp")).toBe(false);
  });
});
