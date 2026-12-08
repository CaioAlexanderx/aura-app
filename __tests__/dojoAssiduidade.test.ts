// #1496 — assiduidade: períodos, validação, ordenação (inclui por faixa)
import {
  periodoRange, validarPeriodo, ordenarAssiduidade, recorteTurma, motivoAlerta, fmtPct, mesCurto, addDaysISO,
} from "@/components/karate/dojoAssiduidade/helpers";
import type { DojoAssiduidadeStudent } from "@/services/karateDojoClassesApi";

const st = (p: Partial<DojoAssiduidadeStudent> & { student_id: string; full_name: string }): DojoAssiduidadeStudent => ({
  belt_label: null, belt_order: null, marked: 0, present: 0, absent: 0, pct: null,
  last_present_date: null, absence_streak: 0, alert: false, alert_reasons: [], by_class: [], ...p,
});

describe("períodos", () => {
  test("30 dias, 3, 6 e 12 meses terminam hoje", () => {
    expect(periodoRange("30d", "2026-12-08")).toEqual({ from: "2026-11-09", to: "2026-12-08" });
    expect(periodoRange("3m", "2026-12-08").from).toBe(addDaysISO("2026-12-08", -89));
    expect(periodoRange("6m", "2026-12-08").from).toBe(addDaysISO("2026-12-08", -179));
    expect(periodoRange("12m", "2026-12-08")).toEqual({ from: "2025-12-09", to: "2026-12-08" });
  });
  test("datas personalizadas: invertidas, faltando ou longas demais", () => {
    expect(validarPeriodo("2026-08-01", "2026-12-08")).toBeNull();
    expect(validarPeriodo(null, "2026-12-08")).toMatch(/duas datas/);
    expect(validarPeriodo("2026-12-09", "2026-12-08")).toMatch(/antes/);
    expect(validarPeriodo("2024-01-01", "2026-12-08")).toMatch(/400/);
  });
});

describe("ordenação", () => {
  const lista = [
    st({ student_id: "1", full_name: "Bruno", belt_label: "Amarela", belt_order: 20, pct: 90, absence_streak: 0 }),
    st({ student_id: "2", full_name: "Ana", belt_label: "Preta 1º Dan", belt_order: 91, pct: 40, alert: true, alert_reasons: ["low_pct"], absence_streak: 1 }),
    st({ student_id: "3", full_name: "Carla", belt_label: "Verde", pct: null, absence_streak: 4 }),
    st({ student_id: "4", full_name: "Davi", belt_label: null, pct: 70 }),
  ];
  test("% padrão: alerta primeiro, menor %, sem marcação no fim", () => {
    expect(ordenarAssiduidade(lista, "pct").map((s) => s.full_name)).toEqual(["Ana", "Davi", "Bruno", "Carla"]);
  });
  test("faixa: da mais alta para a mais baixa, sem faixa no fim (usa o rótulo se faltar belt_order)", () => {
    expect(ordenarAssiduidade(lista, "belt").map((s) => s.full_name)).toEqual(["Ana", "Carla", "Bruno", "Davi"]);
  });
  test("nome e faltas seguidas", () => {
    expect(ordenarAssiduidade(lista, "name").map((s) => s.full_name)).toEqual(["Ana", "Bruno", "Carla", "Davi"]);
    expect(ordenarAssiduidade(lista, "streak")[0].full_name).toBe("Carla");
  });
});

test("recorte por turma e motivo do alerta", () => {
  const s = st({
    student_id: "x", full_name: "X", marked: 4, present: 3, pct: 75, absence_streak: 3,
    alert_reasons: ["absence_streak", "low_pct"],
    by_class: [{ class_id: "c1", class_name: "Geral", enrolled: true, marked: 2, present: 1, absent: 1, pct: 50 }],
  });
  expect(recorteTurma(s, null)).toEqual({ marked: 4, present: 3, pct: 75 });
  expect(recorteTurma(s, "c1")).toEqual({ marked: 2, present: 1, pct: 50 });
  expect(recorteTurma(s, "zz")).toEqual({ marked: 0, present: 0, pct: null });
  expect(motivoAlerta(s, 60)).toBe("3 faltas seguidas · abaixo de 60%");
  expect(fmtPct(66.7)).toBe("67%");
  expect(fmtPct(null)).toBe("—");
  expect(mesCurto("2026-12")).toBe("dez");
});
