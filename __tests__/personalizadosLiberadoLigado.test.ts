// ============================================================
// Personalizados — trava geral LIGADA (30/11/2026)
//
// Com PERSONALIZADOS_LIBERADO em true (valor real do código):
//   1. loja sem studio_enabled: nada de Personalizados;
//   2. studio_enabled + vertical_active 'studio' sem casa: segue no /studio;
//   3. casa_negocio true: abre no shell Negócio.
// E a trava desligada (simulada) continua sem mudar nada.
// ============================================================
import {
  PERSONALIZADOS_LIBERADO,
  personalizadosAtivo,
  casaNoNegocio,
  vaiParaOStudio,
} from "@/utils/personalizados";

describe("trava geral ligada", () => {
  test("a constante está ligada", () => {
    expect(PERSONALIZADOS_LIBERADO).toBe(true);
  });

  test("loja sem studio_enabled: nada de Personalizados", () => {
    for (const s of [null, undefined, {}, { studio_enabled: false }, { studio_enabled: "true" }, { studio_enabled: null }]) {
      expect(personalizadosAtivo(s as any, null)).toBe(false);
      expect(personalizadosAtivo(s as any, "")).toBe(false);
    }
  });

  test("studio_enabled sem vertical: a frente aparece; com vertical_active, não", () => {
    expect(personalizadosAtivo({ studio_enabled: true }, null)).toBe(true);
    expect(personalizadosAtivo({ studio_enabled: true }, "studio")).toBe(false);
    expect(personalizadosAtivo({ studio_enabled: true }, "food")).toBe(false);
  });

  test("studio_enabled + vertical 'studio' sem casa: continua no /studio", () => {
    expect(vaiParaOStudio({ vertical_active: "studio" })).toBe(true);
    expect(vaiParaOStudio({ vertical_active: "studio", casa_negocio: false })).toBe(true);
    expect(casaNoNegocio({ vertical_active: "studio" })).toBe(false);
  });

  test("casa_negocio true: shell Negócio", () => {
    expect(casaNoNegocio({ casa_negocio: true })).toBe(true);
    expect(vaiParaOStudio({ vertical_active: "studio", casa_negocio: true })).toBe(false);
  });

  test("trava desligada (simulada): nada de Personalizados, casa não conta", () => {
    expect(personalizadosAtivo({ studio_enabled: true }, null, false)).toBe(false);
    expect(casaNoNegocio({ casa_negocio: true }, false)).toBe(false);
    expect(vaiParaOStudio({ vertical_active: "studio", casa_negocio: true }, false)).toBe(true);
  });
});
