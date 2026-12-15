// 14/12/2026 — período da aba Comissões (Folha): Semana, Quinzena, Mês,
// Mês anterior e Personalizado, sempre em datas de São Paulo.
import {
  faixaDoPreset, andarAncora, podeAvancar, rotuloDaFaixa, hojeSP, bimestreDe,
} from "@/utils/comissaoPeriodo";

// 14/12/2026 (segunda-feira) ao meio-dia de SP
const AGORA = Date.parse("2026-12-14T15:00:00Z");

describe("hojeSP", () => {
  test("usa o fuso de SP, não UTC", () => {
    expect(hojeSP(Date.parse("2027-01-01T01:00:00Z"))).toBe("2026-12-31");
    expect(hojeSP(AGORA)).toBe("2026-12-14");
  });
});

describe("faixaDoPreset", () => {
  test("semana = segunda a domingo", () => {
    expect(faixaDoPreset("semana", "2026-12-14")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    expect(faixaDoPreset("semana", "2026-12-20")).toEqual({ from: "2026-12-14", to: "2026-12-20" });
    // atravessa o ano
    expect(faixaDoPreset("semana", "2027-01-01")).toEqual({ from: "2026-12-28", to: "2027-01-03" });
  });
  test("quinzena = 1 a 15 ou 16 ao fim", () => {
    expect(faixaDoPreset("quinzena", "2026-12-14")).toEqual({ from: "2026-12-01", to: "2026-12-15" });
    expect(faixaDoPreset("quinzena", "2026-02-20")).toEqual({ from: "2026-02-16", to: "2026-02-28" });
  });
  test("mês e mês anterior", () => {
    expect(faixaDoPreset("mes", "2026-12-14")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(faixaDoPreset("mes_anterior", "2026-12-14", undefined, AGORA)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
    expect(faixaDoPreset("mes_anterior", "x", undefined, Date.parse("2027-01-10T15:00:00Z"))).toEqual({ from: "2026-12-01", to: "2026-12-31" });
  });
  test("personalizado precisa das duas datas e na ordem", () => {
    expect(faixaDoPreset("personalizado", "2026-12-14", { from: "2026-11-01", to: "2026-12-31" })).toEqual({ from: "2026-11-01", to: "2026-12-31" });
    expect(faixaDoPreset("personalizado", "2026-12-14", { from: "2026-11-01", to: null })).toBeNull();
    expect(faixaDoPreset("personalizado", "2026-12-14", { from: "2026-12-10", to: "2026-12-01" })).toBeNull();
  });
});

describe("andarAncora / podeAvancar", () => {
  test("quinzenas em sequência, atravessando o ano", () => {
    expect(andarAncora("quinzena", "2026-12-20", 1)).toBe("2027-01-01");
    expect(andarAncora("quinzena", "2027-01-01", -1)).toBe("2026-12-16");
    expect(andarAncora("quinzena", "2026-12-05", -1)).toBe("2026-11-16");
    expect(andarAncora("quinzena", "2026-12-05", 1)).toBe("2026-12-16");
  });
  test("semana e mês", () => {
    expect(andarAncora("semana", "2026-12-14", -1)).toBe("2026-12-07");
    expect(andarAncora("mes", "2026-01-31", -1)).toBe("2025-12-01");
  });
  test("não avança para período que ainda não começou", () => {
    expect(podeAvancar("mes", "2026-12-14", AGORA)).toBe(false);
    expect(podeAvancar("mes", "2026-11-14", AGORA)).toBe(true);
    expect(podeAvancar("quinzena", "2026-12-14", AGORA)).toBe(false);
    expect(podeAvancar("semana", "2026-12-07", AGORA)).toBe(true);
  });
});

describe("rótulos e atalhos", () => {
  test("rotuloDaFaixa", () => {
    expect(rotuloDaFaixa("mes", { from: "2026-12-01", to: "2026-12-31" })).toBe("Dezembro de 2026");
    expect(rotuloDaFaixa("quinzena", { from: "2026-12-16", to: "2026-12-31" })).toBe("2ª quinzena de dezembro de 2026");
    expect(rotuloDaFaixa("semana", { from: "2026-12-14", to: "2026-12-20" })).toBe("Semana de 14/12 a 20/12/2026");
    expect(rotuloDaFaixa("personalizado", { from: "2026-11-01", to: "2026-12-31" })).toBe("01/11/2026 a 31/12/2026");
  });
  test("bimestre", () => {
    expect(bimestreDe("2026-12-14")).toEqual({ from: "2026-11-01", to: "2026-12-31" });
    expect(bimestreDe("2026-01-05")).toEqual({ from: "2026-01-01", to: "2026-02-28" });
  });
});
