// A empresa de teste (is_sandbox) vê a Venda condicional; a real, sem ser
// equipe, não. No consolidado a flag não conta. Mesmo desenho do WhatsApp (#1400).
let mockState: any = {};
// 30/11/2026: a constante está ligada no código; aqui a trava vem desligada por padrão para provar o mecanismo.
jest.mock("@/utils/condicionalLiberada", () => {
  const real = jest.requireActual("@/utils/condicionalLiberada");
  return { ...real, condicionalLiberada: (u: unknown, l: boolean = false, s: boolean = false) => real.condicionalLiberada(u, l, s) };
});
jest.mock("@/stores/auth", () => ({
  useAuthStore: (sel?: any) => (typeof sel === "function" ? sel(mockState) : mockState),
}));

import { condicionalLiberada } from "@/utils/condicionalLiberada";
import { useCondicionalLiberada } from "@/hooks/useCondicionalLiberada";

function com(user: any, company: any, consolidatedView = false) {
  mockState = { user, company, consolidatedView };
  return useCondicionalLiberada();
}

describe("Condicional: empresa sandbox", () => {
  it("função: sandbox libera, real não, staff sim", () => {
    expect(condicionalLiberada({ is_staff: false }, false, true)).toBe(true);
    expect(condicionalLiberada({ is_staff: false }, false, false)).toBe(false);
    expect(condicionalLiberada({ is_staff: true }, false, false)).toBe(true);
  });

  it("empresa real sem staff não vê", () => {
    expect(com({ is_staff: false }, { id: "c", is_sandbox: false })).toBe(false);
    expect(com({ is_staff: false }, { id: "c" })).toBe(false);
  });

  it("sandbox vê", () => {
    expect(com({ is_staff: false }, { id: "c", is_sandbox: true })).toBe(true);
  });

  it("sandbox no consolidado não vê", () => {
    expect(com({ is_staff: false }, { id: "c", is_sandbox: true }, true)).toBe(false);
  });

  it("staff vê", () => {
    expect(com({ is_staff: true }, { id: "c", is_sandbox: false })).toBe(true);
  });
});
