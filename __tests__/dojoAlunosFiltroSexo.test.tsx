// #1483 — filtro por sexo na lista de alunos: Todos / Feminino / Masculino,
// combina com busca/ordenação, e quem não tem sexo cadastrado não some sem aviso.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { Text, TouchableOpacity } from "react-native";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/karate/KarateButton", () => ({ KarateButton: "KarateButton" }));

import { AlunosList } from "@/components/karate/dojoAlunos/AlunosList";
import {
  ALUNOS_SORT_DEFAULT, matchesSexFilter, contarPorSexo, beltRowsFromStudents,
} from "@/components/karate/dojoAlunos/helpers";

const aluno = (id: string, full_name: string, sex: string | null, belt_label = "Branca", status = "active") => ({
  id, full_name, belt_label, belt_order: null, birth_date: null, age: null, cpf: null, sex,
  status, federated: false, guardian: null,
}) as any;

const students = [
  aluno("1", "Bruna", "F", "Preta"),
  aluno("2", "Ana", "F"),
  aluno("3", "Caio", "M"),
  aluno("4", "Davi", null),
  aluno("5", "Eva", "F", "Branca", "inactive"),
];

const summary = { total: 5, active: 4, inactive: 1, by_belt: [{ belt_label: "Branca", belt_order: null, count: 3 }, { belt_label: "Preta", belt_order: null, count: 1 }] } as any;

function montar() {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <AlunosList
        students={students} count={5} summary={summary} loading={false} error={false} schemaPending={false}
        onRetry={jest.fn()} onOpenStudent={jest.fn()} onNew={jest.fn()} onImport={jest.fn()}
        tags={[]} tagFilter={null} onTagFilterChange={jest.fn()}
        sort={ALUNOS_SORT_DEFAULT} onSortChange={jest.fn()}
      />
    );
  });
  return tree;
}

const nomes = (tree: renderer.ReactTestRenderer) =>
  tree.root.findAll((n) => n.type === TouchableOpacity && /^Abrir ficha de /.test(n.props.accessibilityLabel ?? ""))
    .map((n) => n.props.accessibilityLabel.replace("Abrir ficha de ", ""));

const btn = (tree: renderer.ReactTestRenderer, label: string) =>
  tree.root.find((n) => n.type === TouchableOpacity && n.props.accessibilityLabel === label);

const textos = (tree: renderer.ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).flat().join(""));

test("Todos (default) mostra também quem não tem sexo cadastrado", () => {
  const tree = montar();
  expect(nomes(tree)).toEqual(["Ana", "Bruna", "Caio", "Davi"]);
  // "Não informado" aparece como opção porque existe aluno sem sexo
  expect(textos(tree)).toContain("Não informado (1)");
});

test("Feminino filtra, combina com status (só ativas) e avisa quem ficou de fora", () => {
  const tree = montar();
  act(() => btn(tree, "Filtrar sexo: Feminino").props.onPress());
  expect(nomes(tree)).toEqual(["Ana", "Bruna"]);
  const t = textos(tree);
  expect(t.some((x) => /1 aluno sem sexo cadastrado não entra neste filtro/.test(x))).toBe(true);
  expect(t.some((x) => /Faixas dos alunos · Feminino/.test(x))).toBe(true);
  expect(t.some((x) => /Mostrando 2 de 5 alunos · Feminino/.test(x))).toBe(true);
  // aviso leva pros alunos sem sexo
  act(() => btn(tree, "Ver alunos sem sexo cadastrado").props.onPress());
  expect(nomes(tree)).toEqual(["Davi"]);
});

test("tocar no chip ativo volta pra Todos", () => {
  const tree = montar();
  act(() => btn(tree, "Filtrar sexo: Masculino").props.onPress());
  expect(nomes(tree)).toEqual(["Caio"]);
  act(() => btn(tree, "Filtrar sexo: Masculino").props.onPress());
  expect(nomes(tree)).toEqual(["Ana", "Bruna", "Caio", "Davi"]);
});

test("helpers", () => {
  expect(matchesSexFilter(null, "all")).toBe(true);
  expect(matchesSexFilter(null, "F")).toBe(false);
  expect(matchesSexFilter(null, "none")).toBe(true);
  expect(matchesSexFilter("other", "other")).toBe(true);
  expect(contarPorSexo(students)).toEqual({ F: 3, M: 1, other: 0, none: 1 });
  const rows = beltRowsFromStudents(students.filter((s) => s.sex === "F"));
  expect(rows).toEqual([{ belt_label: "Preta", belt_order: null, count: 1 }, { belt_label: "Branca", belt_order: null, count: 1 }]);
});
