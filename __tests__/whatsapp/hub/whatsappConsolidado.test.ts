jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({}) }));
import { lojaTemWhatsapp, lojasComWhatsapp } from "@/utils/whatsappConsolidado";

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

  it("nenhuma loja do Negócio para cima, ou lista vazia: nenhuma", () => {
    expect(lojasComWhatsapp([{ id: "x", plan: "essencial" }, { id: "y", plan: "essencial" }])).toEqual([]);
    expect(lojasComWhatsapp(undefined)).toEqual([]);
  });
  // O item do menu no consolidado: __tests__/todasAsLojasModulos.test.tsx.
});
