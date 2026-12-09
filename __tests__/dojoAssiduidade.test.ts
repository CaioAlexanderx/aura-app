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

// #1527 — assiduidade por faixa (cada faixa separada, segue a turma)
import { assiduidadePorFaixa } from "@/components/karate/dojoAssiduidade/helpers";

describe("assiduidade por faixa", () => {
  const bcl = (class_id: string, marked: number, present: number) =>
    ({ class_id, class_name: class_id, enrolled: true, marked, present, absent: marked - present, pct: marked ? (present / marked) * 100 : null });
  const lista = [
    st({ student_id: "1", full_name: "Ana", belt_label: "Branca", marked: 4, present: 1, pct: 25, alert: true, by_class: [bcl("ini", 4, 1)] }),
    st({ student_id: "2", full_name: "Bia", belt_label: "Branca", marked: 4, present: 4, pct: 100, by_class: [bcl("ini", 2, 2), bcl("ger", 2, 2)] }),
    st({ student_id: "3", full_name: "Rui", belt_label: "Preta 1º Dan", marked: 2, present: 2, pct: 100, by_class: [bcl("ger", 2, 2)] }),
    st({ student_id: "4", full_name: "Leo", belt_label: "Laranja", marked: 3, present: 2, pct: 66.7, by_class: [bcl("ger", 3, 2)] }),
    st({ student_id: "5", full_name: "Zé", belt_label: null, marked: 1, present: 0, pct: 0, by_class: [bcl("ini", 1, 0)] }),
    st({ student_id: "6", full_name: "Sem aula", belt_label: "Amarela", marked: 0, present: 0, pct: null }),
  ];

  test("soma presenças ÷ marcações por faixa, Branca → Preta, sem faixa no fim", () => {
    const r = assiduidadePorFaixa(lista);
    expect(r.map((f) => f.faixa)).toEqual(["Branca", "Laranja", "Preta 1º Dan", "Sem faixa"]);
    expect(r[0]).toEqual({ faixa: "Branca", students: 2, marked: 8, present: 5, pct: 62.5, alerts: 1 });
  });

  test("faixa sem marcação no período não aparece", () => {
    expect(assiduidadePorFaixa(lista).some((f) => f.faixa === "Amarela")).toBe(false);
  });

  test("com turma filtrada, só as marcações daquela turma", () => {
    const r = assiduidadePorFaixa(lista, "ger");
    expect(r.map((f) => f.faixa)).toEqual(["Branca", "Laranja", "Preta 1º Dan"]);
    expect(r[0]).toMatchObject({ students: 1, marked: 2, present: 2, pct: 100 });
  });
});

// #1527 QA: o mesmo grau digitado de jeitos diferentes vira uma faixa só
import { faixaCanonica } from "@/components/karate/dojoAssiduidade/helpers";

describe("faixa canônica", () => {
  test("junta °/º, espaço e caixa", () => {
    for (const l of ["Marrom 3°kyu", "Marrom 3º kyu", "marrom 3 kyu", " Marrom  3ºKyu "]) {
      expect(faixaCanonica(l).label).toBe("Marrom 3º kyu");
    }
    expect(faixaCanonica("Preta 1°").label).toBe("Preta 1º Dan");
    expect(faixaCanonica("Preta 1º Dan").label).toBe("Preta 1º Dan");
    expect(faixaCanonica("Azul escuro").label).toBe("Azul Escuro");
    expect(faixaCanonica(null).label).toBe("Sem faixa");
  });

  test("agrupa as variações e mantém a ordem Marrom 3º → 1º kyu → Preta", () => {
    const r = assiduidadePorFaixa([
      st({ student_id: "a", full_name: "A", belt_label: "Marrom 1°kyu", marked: 2, present: 1, pct: 50 }),
      st({ student_id: "b", full_name: "B", belt_label: "Marrom 3º kyu", marked: 2, present: 2, pct: 100 }),
      st({ student_id: "c", full_name: "C", belt_label: "Marrom 3°kyu", marked: 2, present: 0, pct: 0 }),
      st({ student_id: "d", full_name: "D", belt_label: "Preta 1°", marked: 1, present: 1, pct: 100 }),
      st({ student_id: "e", full_name: "E", belt_label: "Marrom 1º kyu", marked: 2, present: 2, pct: 100 }),
    ]);
    expect(r.map((f) => [f.faixa, f.students, f.pct])).toEqual([
      ["Marrom 3º kyu", 2, 50],
      ["Marrom 1º kyu", 2, 75],
      ["Preta 1º Dan", 1, 100],
    ]);
  });
});
