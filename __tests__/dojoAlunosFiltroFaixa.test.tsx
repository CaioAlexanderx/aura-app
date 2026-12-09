// #1529 — filtro por faixa em Meus alunos: lista FIXA, em ordem (Branca →
// Preta), sem chip repetido quando o mesmo grau vem com grafias diferentes.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { TouchableOpacity } from "react-native";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/karate/KarateButton", () => ({ KarateButton: "KarateButton" }));

import { AlunosList } from "@/components/karate/dojoAlunos/AlunosList";
import {
  ALUNOS_SORT_DEFAULT, beltFilterKey, beltFilterOptions, canonicalBeltLabel, BELT_FILTER_OPTIONS,
} from "@/components/karate/dojoAlunos/helpers";
import { assiduidadePorFaixa } from "@/components/karate/dojoAssiduidade/helpers";

const aluno = (id: string, full_name: string, belt_label: string | null) => ({
  id, full_name, belt_label, belt_order: null, birth_date: null, age: null, cpf: null, sex: "F",
  status: "active", federated: false, guardian: null,
}) as any;

const FIXOS = [
  "Branca", "Amarela", "Laranja", "Verde", "Azul Claro", "Roxa", "Azul Escuro",
  "Marrom 3º kyu", "Marrom 2º kyu", "Marrom 1º kyu",
  ...Array.from({ length: 10 }, (_, i) => `Preta ${i + 1}º dan`),
];

test("lista fixa em ordem, começando pela Branca", () => {
  expect(BELT_FILTER_OPTIONS.map((o) => o.label)).toEqual(FIXOS);
  // mesmo sem nenhum aluno, os chips fixos aparecem
  expect(beltFilterOptions([]).map((o) => o.label)).toEqual(FIXOS);
});

test("grafias diferentes do mesmo grau caem no MESMO chip (dados reais de prod)", () => {
  expect(beltFilterKey("Marrom 1°kyu")).toBe(beltFilterKey("Marrom 1º kyu"));
  expect(beltFilterKey("Marrom 2°kyu")).toBe(beltFilterKey("Marrom 2º kyu"));
  expect(beltFilterKey("Marrom 3°kyu")).toBe(beltFilterKey("Marrom 3º kyu"));
  expect(beltFilterKey("Marrom 1º kyu")).not.toBe(beltFilterKey("Marrom 2º kyu"));
  expect(beltFilterKey("Preta 1°")).toBe(beltFilterKey("Preta 1º dan"));
  expect(beltFilterKey("Preta 5°")).toBe(beltFilterKey("Preta 5º dan"));
  expect(beltFilterKey("Preta 1º dan")).not.toBe(beltFilterKey("Preta 3º dan"));
  const opts = beltFilterOptions([aluno("1", "A", "Marrom 1°kyu"), aluno("2", "B", "Marrom 1º kyu")]);
  expect(opts.map((o) => o.label)).toEqual(FIXOS);
});

test("Sem faixa / Outras só aparecem quando existem", () => {
  const opts = beltFilterOptions([aluno("1", "A", null), aluno("2", "B", "Faixa inventada")]);
  expect(opts.map((o) => o.label)).toEqual([...FIXOS, "Sem faixa", "Outras"]);
});

test("rótulo canônico junta grafias", () => {
  expect(canonicalBeltLabel("Marrom 1°kyu")).toBe("Marrom 1º kyu");
  expect(canonicalBeltLabel("Preta 1°")).toBe("Preta 1º dan");
  expect(canonicalBeltLabel("Marrom")).toBe("Marrom");
  expect(canonicalBeltLabel("  ")).toBeNull();
});

test("tela: filtrar Marrom 1º kyu traz as duas grafias, sem chip repetido", () => {
  const students = [
    aluno("1", "Ana", "Marrom 1°kyu"),
    aluno("2", "Bia", "Marrom 1º kyu"),
    aluno("3", "Caio", "Branca"),
  ];
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <AlunosList
        students={students} count={3} summary={null as any} loading={false} error={false} schemaPending={false}
        onRetry={jest.fn()} onOpenStudent={jest.fn()} onNew={jest.fn()} onImport={jest.fn()}
        tags={[]} tagFilter={null} onTagFilterChange={jest.fn()}
        sort={ALUNOS_SORT_DEFAULT} onSortChange={jest.fn()}
      />
    );
  });
  const chips = tree.root.findAll((n) => n.type === TouchableOpacity && /^Filtrar faixa: /.test(n.props.accessibilityLabel ?? ""))
    .map((n) => n.props.accessibilityLabel.replace("Filtrar faixa: ", ""));
  expect(chips).toEqual(FIXOS);
  const chip = tree.root.find((n) => n.type === TouchableOpacity && n.props.accessibilityLabel === "Filtrar faixa: Marrom 1º kyu");
  act(() => chip.props.onPress());
  const nomes = tree.root.findAll((n) => n.type === TouchableOpacity && /^Abrir ficha de /.test(n.props.accessibilityLabel ?? ""))
    .map((n) => n.props.accessibilityLabel.replace("Abrir ficha de ", ""));
  expect(nomes).toEqual(["Ana", "Bia"]);
});

test("Assiduidade por faixa: grafias do mesmo grau viram uma linha só", () => {
  const st = (belt_label: string) => ({ belt_label, belt_order: null, marked: 4, present: 2, pct: 50, alert: false, by_class: [] }) as any;
  const r = assiduidadePorFaixa([st("Marrom 1°kyu"), st("Marrom 1º kyu"), st("Branca")]);
  expect(r.map((g) => [g.faixa, g.students])).toEqual([["Branca", 1], ["Marrom 1º kyu", 2]]);
});
