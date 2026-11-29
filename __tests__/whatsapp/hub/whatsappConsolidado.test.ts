jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({}) }));
import { lojaTemWhatsapp, lojasComWhatsapp, modulosDoMenu } from "@/utils/whatsappConsolidado";

const lojas = [
  { id: "a", plan: "essencial" },
  { id: "b", plan: "negocio" },
  { id: "c", plan: "essencial", whatsapp_loja: { liberado: true } },
  { id: "d", plan: "negocio", whatsapp_loja: { liberado: false } },
];

describe("WhatsApp no consolidado", () => {
  it("a loja decide pelo plano; whatsapp_loja, quando vem, manda", () => {
    expect(lojasComWhatsapp(lojas).map((l) => l.id)).toEqual(["b", "c"]);
    expect(lojaTemWhatsapp(null)).toBe(false);
  });

  it("o menu ganha o item só no consolidado com ao menos uma loja liberada", () => {
    const base = new Set(["painel"]);
    expect(modulosDoMenu(base, true, lojas).has("whatsapp")).toBe(true);
    expect(modulosDoMenu(base, true, [lojas[0]]).has("whatsapp")).toBe(false);
    expect(modulosDoMenu(base, true, []).has("whatsapp")).toBe(false);
    expect(modulosDoMenu(base, false, lojas)).toBe(base);
    expect(base.has("whatsapp")).toBe(false);
  });
});

describe("lista vazia", () => {
  it("nenhuma loja do Negócio para cima: o item do menu não aparece no consolidado", () => {
    const base = new Set(["painel"]);
    const so = [{ id: "x", plan: "essencial" }, { id: "y", plan: "essencial" }];
    expect(modulosDoMenu(base, true, so).has("whatsapp")).toBe(false);
    expect(modulosDoMenu(base, true, undefined).has("whatsapp")).toBe(false);
  });
});
