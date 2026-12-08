// #1482 — a barra "Ordenar por" da lista de alunos: 3 chips, tocar no
// ativo inverte o sentido, e a ordem convive com a busca/filtros.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { Text, TouchableOpacity } from "react-native";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/karate/KarateButton", () => ({ KarateButton: "KarateButton" }));

import { AlunosList } from "@/components/karate/dojoAlunos/AlunosList";
import { AlunosSort, ALUNOS_SORT_DEFAULT } from "@/components/karate/dojoAlunos/helpers";

const aluno = (id: string, full_name: string, belt_label: string | null, birth_date: string | null) => ({
  id, full_name, belt_label, belt_order: null, birth_date, age: null, cpf: null, sex: null,
  status: "active", federated: false, guardian: null,
}) as any;

const students = [
  aluno("1", "Bruna", "Preta", "1990-01-01"),
  aluno("2", "Ana", "Branca", "2016-01-01"),
  aluno("3", "Caio", "Laranja", null),
];

function montar(sort: AlunosSort, onSortChange = jest.fn()) {
  let tree!: renderer.ReactTestRenderer;
  act(() => {
    tree = renderer.create(
      <AlunosList
        students={students} count={3} summary={null} loading={false} error={false} schemaPending={false}
        onRetry={jest.fn()} onOpenStudent={jest.fn()} onNew={jest.fn()} onImport={jest.fn()}
        tags={[]} tagFilter={null} onTagFilterChange={jest.fn()}
        sort={sort} onSortChange={onSortChange}
      />
    );
  });
  return tree;
}

const nomesNaTela = (tree: renderer.ReactTestRenderer) =>
  tree.root.findAll((n) => n.type === TouchableOpacity && /^Abrir ficha de /.test(n.props.accessibilityLabel ?? ""))
    .map((n) => n.props.accessibilityLabel.replace("Abrir ficha de ", ""));

const chip = (tree: renderer.ReactTestRenderer, re: RegExp) =>
  tree.root.find((n) => n.type === TouchableOpacity && re.test(n.props.accessibilityLabel ?? ""));

test("default: nome A→Z, chip ativo diz o sentido", () => {
  const tree = montar(ALUNOS_SORT_DEFAULT);
  expect(nomesNaTela(tree)).toEqual(["Ana", "Bruna", "Caio"]);
  const textos = tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(""));
  expect(textos).toContain("⇅ Nome A→Z");
});

test("faixa da mais alta pra mais baixa (escala única)", () => {
  const tree = montar({ key: "belt", dir: "desc" });
  expect(nomesNaTela(tree)).toEqual(["Bruna", "Caio", "Ana"]);
});

test("idade: mais novos primeiro, sem nascimento no fim", () => {
  const tree = montar({ key: "age", dir: "asc" });
  expect(nomesNaTela(tree)).toEqual(["Ana", "Bruna", "Caio"]);
});

test("chip inativo escolhe o critério; chip ativo inverte", () => {
  const onSortChange = jest.fn();
  const tree = montar(ALUNOS_SORT_DEFAULT, onSortChange);
  act(() => chip(tree, /^Ordenar por Faixa$/).props.onPress());
  expect(onSortChange).toHaveBeenLastCalledWith({ key: "belt", dir: "desc" });
  act(() => chip(tree, /^Ordenado por Nome A→Z/).props.onPress());
  expect(onSortChange).toHaveBeenLastCalledWith({ key: "name", dir: "desc" });
});
