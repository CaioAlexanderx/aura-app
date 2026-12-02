// ============================================================
// Etiquetas — "Minha medida" em folha A4, na tela (15/10/2026, mockup aprovado
// docs/mockups/etiqueta-self-service.html).
//
// Trava: "+ Minha medida" sempre no seletor; wizard de 4 passos (medida,
// teste, ajuste, pronto) com os textos do mockup; a medida salva vira
// "Minha etiqueta L x A mm" com lápis e lixeira (com confirmação), por
// empresa, neste computador; a impressão usa a medida e o ajuste; voltar a
// um modelo fixo imprime exatamente o HTML de sempre.
// ============================================================
import React from "react";
import fs from "fs";
import path from "path";
import renderer, { act } from "react-test-renderer";
import { StyleSheet } from "react-native";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "empresa-1", name: "Loja", trade_name: "Toda Linda" }, token: "t" }) }));
jest.mock("@/services/api", () => ({ companiesApi: {}, pdvSettingsApi: { get: jest.fn(() => Promise.resolve({})), save: jest.fn(() => Promise.resolve({})) } }));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: {}, isLoading: false, error: null, invalidate: jest.fn() }) }));
jest.mock("@/services/instalarApp", () => ({ ehIphoneInstalado: () => false }));
jest.mock("@/components/ImpressaoNoIphone", () => ({ avisarImpressaoNoIphone: jest.fn() }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ children, active }: any) => (active ? children : null) }));

import { PrintLabels } from "@/components/PrintLabels";
import { buildLabelHtml, LABEL_SIZE_KEYS, LABEL_SIZE_PRESETS } from "@/components/screens/estoque/labels/buildLabelHtml";
import { pdvSettingsApi } from "@/services/api";

const PRODUTOS: any[] = [
  { id: "p1", name: "Blusa Canelada", code: "001", barcode: "7891033948208", category: "Blusas", price: 59.9, stock: 2, unit: "un", size: "", color: "" },
];

function flatten(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(flatten).join("");
  return flatten(node.children);
}
const acha = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props && n.props.testID === id, { deep: false });
const aperta = (t: renderer.ReactTestRenderer, id: string) => act(() => { acha(t, id)[0].props.onPress(); });
const digita = (t: renderer.ReactTestRenderer, id: string, v: string) => act(() => { acha(t, id)[0].props.onChangeText(v); });
const texto = (t: renderer.ReactTestRenderer) => flatten(t.toJSON());
const abreMenu = (t: renderer.ReactTestRenderer) => act(() => {
  t.root.findAll((n) => n.props && typeof n.props.accessibilityLabel === "string" && n.props.accessibilityLabel.startsWith("Modelo de etiqueta:"), { deep: false })[0].props.onPress();
});

let htmls: string[] = [];
const BlobDeVerdade = global.Blob;
beforeEach(() => {
  window.localStorage.clear();
  htmls = [];
  (global as any).Blob = function (partes: any[]) { htmls.push(String(partes[0])); return {}; };
  (URL as any).createObjectURL = jest.fn(() => "blob:teste");
  window.open = jest.fn(() => ({} as any));
  (pdvSettingsApi.save as jest.Mock).mockClear();
});
afterAll(() => { (global as any).Blob = BlobDeVerdade; });

function monta(selecionados: string[] = []) {
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<PrintLabels products={PRODUTOS} selectedIds={selecionados} onSelectionChange={() => {}} />); });
  return t;
}

function criaMedida40x25(t: renderer.ReactTestRenderer) {
  abreMenu(t);
  aperta(t, "etiquetas-minha-medida");
  aperta(t, "medida-atalho-40x25");
  aperta(t, "medida-continuar");
  aperta(t, "medida-ja-imprimi");
  aperta(t, "medida-dir-esquerda");
  aperta(t, "medida-dir-esquerda");
  aperta(t, "medida-dir-cima");
  aperta(t, "medida-ficou-certo");
}

test("folha A4: atalho de 65 preenche 5 x 13, recusa o que não cabe e a impressão tem 'Começar na etiqueta nº'", () => {
  const t = monta(["p1"]);
  abreMenu(t);
  aperta(t, "etiquetas-minha-medida");
  expect(acha(t, "medida-linhas")).toHaveLength(0); // folha desligada: sem os campos
  aperta(t, "medida-atalho-folha-65");
  expect(acha(t, "medida-linhas")[0].props.value).toBe("13");
  expect(acha(t, "medida-margemEsquerda")[0].props.value).toBe("9,5");
  expect(acha(t, "medida-margemTopo")[0].props.value).toBe("10,7");
  expect(acha(t, "medida-largura")[0].props.value).toBe("38,2");
  expect(flatten(acha(t, "medida-folha-colunas")[0])).toBe("5");
  expect(flatten(acha(t, "medida-folha-total")[0])).toContain("65 etiquetas por folha");
  // não cabe: bloqueia o Continuar e explica
  digita(t, "medida-margemEsquerda", "30");
  expect(flatten(acha(t, "medida-erro-folha")[0])).toContain("Não cabe na largura da folha A4");
  expect(acha(t, "medida-continuar")[0].props.accessibilityState.disabled).toBe(true);
  digita(t, "medida-margemEsquerda", "9,5");
  expect(acha(t, "medida-erro-folha")).toHaveLength(0);
  // desligar volta ao rolo (colunas voltam a 3 no máximo)
  aperta(t, "medida-folha-a4");
  expect(acha(t, "medida-linhas")).toHaveLength(0);
  aperta(t, "medida-atalho-folha-65");
  aperta(t, "medida-continuar");
  aperta(t, "medida-ja-imprimi");
  aperta(t, "medida-ficou-certo");
  expect(texto(t)).toContain("Folha A4");
  expect(texto(t)).toContain("5 x 13 = 65 etiquetas");
  aperta(t, "medida-fechar");
  // com a medida folha ativa, o campo de início aparece e o toque tem 44 px
  expect(acha(t, "etiquetas-comecar-na")).toHaveLength(1);
  const campo = acha(t, "etiquetas-comecar-na-input")[0];
  expect(StyleSheet.flatten(campo.props.style).minHeight).toBeGreaterThanOrEqual(44);
  digita(t, "etiquetas-comecar-na-input", "10");
  expect(acha(t, "etiquetas-comecar-na-input")[0].props.value).toBe("10");
});
