// #1496 — tela Assiduidade: carrega o período padrão (30 dias), troca de
// período refaz a busca, filtro por turma e ordenação por faixa.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { Text, TouchableOpacity } from "react-native";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/karate/KarateButton", () => ({ KarateButton: "KarateButton" }));
const mockGetStats = jest.fn();
jest.mock("@/services/karateDojoClassesApi", () => ({
  karateDojoClassesApi: { getAttendanceStats: (...a: any[]) => mockGetStats(...a) },
}));

import { AssiduidadeView } from "@/components/karate/dojoAssiduidade/AssiduidadeView";

const aluno = (id: string, full_name: string, belt_label: string, pct: number, by_class: any[], extra: any = {}) => ({
  student_id: id, full_name, belt_label, belt_order: null, marked: 4, present: Math.round(pct / 25), absent: 0, pct,
  last_present_date: null, absence_streak: 0, alert: false, alert_reasons: [], by_class, ...extra,
});
const bc = (class_id: string, class_name: string, pct: number) =>
  ({ class_id, class_name, enrolled: true, marked: 2, present: pct / 50, absent: 0, pct });

const STATS = {
  period: { from: "2026-11-09", to: "2026-12-08", days: 30 },
  thresholds: { low_pct: 60, low_pct_min_marked: 4, absence_streak: 3 },
  overall: { marked: 12, present: 8, pct: 66.7, alerts: 1, students: 3 },
  classes: [
    { class_id: "ini", class_name: "Iniciante", sessions: 4, students: 2, marked: 6, present: 4, pct: 66.7, alerts: 1 },
    { class_id: "ger", class_name: "Geral", sessions: 3, students: 2, marked: 6, present: 4, pct: 66.7, alerts: 0 },
  ],
  students: [
    aluno("a", "Ana", "Branca", 25, [bc("ini", "Iniciante", 0), bc("ger", "Geral", 50)], { alert: true, alert_reasons: ["low_pct"] }),
    aluno("b", "Bruno", "Preta 1º Dan", 100, [bc("ger", "Geral", 100)]),
    aluno("c", "Caio", "Laranja", 75, [bc("ini", "Iniciante", 100)]),
  ],
};

beforeEach(() => { mockGetStats.mockReset(); mockGetStats.mockResolvedValue(STATS); });

async function montar() {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => { tree = renderer.create(<AssiduidadeView federationId="fed1" />); });
  return tree;
}
const nomes = (tree: renderer.ReactTestRenderer) =>
  tree.root.findAll((n) => n.type === TouchableOpacity && /Toque para ver por turma$/.test(n.props.accessibilityLabel ?? ""))
    .map((n) => n.props.accessibilityLabel.split(",")[0]);
const tocar = async (tree: renderer.ReactTestRenderer, label: string) => {
  const b = tree.root.find((n) => n.type === TouchableOpacity && n.props.accessibilityLabel === label);
  await act(async () => { b.props.onPress(); });
};
const textos = (tree: renderer.ReactTestRenderer) =>
  tree.root.findAllByType(Text).map((t) => [].concat(t.props.children).join(""));

test("abre em 30 dias, mostra % do dojô, turmas e quem está em alerta", async () => {
  const tree = await montar();
  const [, params] = mockGetStats.mock.calls[0];
  expect(params.to).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  expect(textos(tree)).toEqual(expect.arrayContaining(["67%", "Iniciante", "Geral", "Precisam de atenção"]));
  expect(nomes(tree)).toEqual(["Ana", "Caio", "Bruno"]);
});

test("trocar para 6 meses refaz a busca", async () => {
  const tree = await montar();
  await tocar(tree, "6 meses");
  expect(mockGetStats).toHaveBeenCalledTimes(2);
});

test("ordenar por faixa: da mais alta para a mais baixa", async () => {
  const tree = await montar();
  await tocar(tree, "Faixa");
  expect(nomes(tree)).toEqual(["Bruno", "Caio", "Ana"]);
});

test("filtro por turma mostra só quem tem marcação nela, com o % daquela turma", async () => {
  const tree = await montar();
  await tocar(tree, "Geral");
  expect(nomes(tree)).toEqual(["Ana", "Bruno"]);
  const labels = tree.root.findAll((n) => n.type === TouchableOpacity && /Toque para ver/.test(n.props.accessibilityLabel ?? ""))
    .map((n) => n.props.accessibilityLabel);
  expect(labels[0]).toBe("Ana, 50%. Toque para ver por turma");
});

// #1527 — bloco "Por faixa"
const faixaLabels = (tree: renderer.ReactTestRenderer) =>
  tree.root.findAll((n) => n.type === TouchableOpacity && /^Faixa /.test(n.props.accessibilityLabel ?? ""))
    .map((n) => n.props.accessibilityLabel);

test("mostra a assiduidade por faixa, da Branca para a Preta", async () => {
  const tree = await montar();
  expect(textos(tree)).toEqual(expect.arrayContaining(["Por faixa"]));
  expect(faixaLabels(tree)).toEqual([
    "Faixa Branca, 25%. Toque para filtrar a lista",
    "Faixa Laranja, 75%. Toque para filtrar a lista",
    "Faixa Preta 1º Dan, 100%. Toque para filtrar a lista",
  ]);
});

test("tocar numa faixa filtra a lista; tocar de novo volta a todas", async () => {
  const tree = await montar();
  await tocar(tree, "Faixa Laranja, 75%. Toque para filtrar a lista");
  expect(nomes(tree)).toEqual(["Caio"]);
  await tocar(tree, "Faixa Laranja, 75%. Toque para ver todas as faixas");
  expect(nomes(tree)).toEqual(["Ana", "Caio", "Bruno"]);
});

test("o chip da faixa na lista tira o filtro", async () => {
  const tree = await montar();
  await tocar(tree, "Faixa Branca, 25%. Toque para filtrar a lista");
  expect(nomes(tree)).toEqual(["Ana"]);
  await tocar(tree, "Tirar filtro da faixa Branca");
  expect(nomes(tree)).toHaveLength(3);
});

test("com turma filtrada, o bloco de faixas mostra só aquela turma", async () => {
  const tree = await montar();
  await tocar(tree, "Geral");
  expect(textos(tree)).toEqual(expect.arrayContaining(["Só a turma Geral."]));
  expect(faixaLabels(tree)).toEqual([
    "Faixa Branca, 50%. Toque para filtrar a lista",
    "Faixa Preta 1º Dan, 100%. Toque para filtrar a lista",
  ]);
});
