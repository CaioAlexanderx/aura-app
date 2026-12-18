// 18/12/2026 (Perfumaria, fase 5): a chave recomendador_perfumaria do app é
// a mesma do servidor (services/modules.js): Negócio, override por empresa,
// acompanha o Caixa (pdv) e some para "estoque só consulta".
jest.mock("@/stores/auth", () => {
  const useAuthStore: any = (sel?: any) => (typeof sel === "function" ? sel({}) : {});
  useAuthStore.getState = () => ({});
  return { useAuthStore };
});
import { computeVisibleModules, MODULE_PLAN_MAP, PERM_TO_MODULES } from "@/hooks/useVisibleModules";
describe("módulo", () => {
  test("recomendador_perfumaria no Negócio, como no servidor; acompanha o Caixa", () => {
    expect(MODULE_PLAN_MAP.recomendador_perfumaria).toBe("negocio");
    expect(PERM_TO_MODULES.pdv).toContain("recomendador_perfumaria");
    expect(computeVisibleModules("essencial", {}, null).has("recomendador_perfumaria")).toBe(false);
    expect(computeVisibleModules("negocio", {}, null).has("recomendador_perfumaria")).toBe(true);
    expect(computeVisibleModules("essencial", { recomendador_perfumaria: true }, null).has("recomendador_perfumaria")).toBe(true);
    expect(computeVisibleModules("negocio", { pdv: false }, null).has("recomendador_perfumaria")).toBe(false);
    expect(computeVisibleModules("negocio", {}, { is_owner: false, permissions: { pdv: true } }).has("recomendador_perfumaria")).toBe(true);
    expect(computeVisibleModules("negocio", {}, { is_owner: false, permissions: { pdv: true, estoque: true, estoque_consulta: true } }).has("recomendador_perfumaria")).toBe(false);
  });
});
