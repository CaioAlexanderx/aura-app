// ============================================================
// Etiquetas — Joias (29/12/2026): "Imprimir etiquetas" da ficha da peça e
// "Aro 18" na etiqueta.
//   1. a peça pedida vem no topo, aberta e marcada, mesmo sem estoque
//   2. variação sem código não sai marcada; ao ganhar o código aqui, marca
//   3. "Aro 16, 18, 20" em ordem, no nome e no que vai para a impressão
//   4. outra frente: o tamanho e a ordem de sempre
// ============================================================
import React, { useState } from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("expo-font", () => ({ useFonts: () => [true], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: (p: any) => (p.active ? p.children : null) }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
const mockLoja = { valor: { id: "empresa-1", name: "Loja", segment: "joias" } as any };
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: mockLoja.valor, token: "t" }) }));
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({
  request: (...a: any[]) => mockRequest(...a),
  companiesApi: { variants: jest.fn() },
  pdvSettingsApi: { get: jest.fn(() => Promise.resolve({})), save: jest.fn(() => Promise.resolve({})), saveLabelConfig: jest.fn(() => Promise.resolve({})) },
}));
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: {}, isLoading: false, error: null, invalidate: jest.fn() }) }));
jest.mock("@/components/screens/estoque/labels/LabelPreviewModal", () => ({ LabelPreviewModal: () => null }));
jest.mock("@/services/instalarApp", () => ({ ehIphoneInstalado: () => false }));
jest.mock("@/components/ImpressaoNoIphone", () => ({ avisarImpressaoNoIphone: jest.fn() }));
const mockPreview = jest.fn();
jest.mock("@/components/screens/estoque/labels/buildLabelHtml", () => {
  const real = jest.requireActual("@/components/screens/estoque/labels/buildLabelHtml");
  return { ...real, buildLabelPreviewHtml: (...a: any[]) => { mockPreview(...a); return real.buildLabelPreviewHtml(...a); } };
});

import { PrintLabels } from "@/components/PrintLabels";

function flatten(node: any): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(flatten).join("");
  return flatten(node.children);
}
const EAN = "7891033948208";
const prod = (id: string, over: any = {}): any => ({ id, name: "Produto " + id, code: "C" + id, barcode: EAN, category: "Anéis", price: 50, stock: 4, unit: "un", size: "", color: "", has_variants: false, ...over });
let variantes: any[] = [];
const v = (tam: string, estoque: string, barcode = EAN) => ({ id: "v" + tam, product_id: "anel", stock_qty: estoque, barcode, is_active: true, attributes: [{ attribute: "Tamanho", value: tam }] });

function Tela({ products, pedida }: { products: any[]; pedida?: string }) {
  const [sel, setSel] = useState<string[]>(pedida ? [pedida] : []);
  const [marcar] = useState(() => (pedida ? [pedida] : undefined));
  return <PrintLabels products={products} selectedIds={sel} onSelectionChange={setSel} marcarAoAbrir={marcar} pecaPedida={pedida} />;
}
const acha = (t: renderer.ReactTestRenderer, id: string) => t.root.findAll((n) => n.props && n.props.testID === id, { deep: false });
const total = (t: renderer.ReactTestRenderer) => parseInt(flatten(acha(t, "etiquetas-total")[0]), 10);
const marcada = (t: renderer.ReactTestRenderer, id: string) => acha(t, "etiquetas-variante-" + id)[0].props.accessibilityState.checked;
async function flush() { for (let i = 0; i < 8; i++) await act(async () => { await Promise.resolve(); }); }
async function abrir(products: any[], pedida?: string) {
  let t!: renderer.ReactTestRenderer;
  act(() => { t = renderer.create(<Tela products={products} pedida={pedida} />); });
  await flush();
  return t;
}
const ordemNaTela = (t: renderer.ReactTestRenderer) => {
  const txt = JSON.stringify(t.toJSON());
  return ["v16", "v18", "v20"].map((id) => ({ id, i: txt.indexOf('"etiquetas-variante-' + id + '"') })).sort((a, b) => a.i - b.i).map((x) => x.id);
};

beforeEach(() => {
  window.localStorage.clear();
  mockLoja.valor = { id: "empresa-1", name: "Loja", segment: "joias" };
  mockPreview.mockClear();
  variantes = [v("20", "1"), v("16", "2"), v("18", "3")];
  mockRequest.mockReset();
  mockRequest.mockImplementation((path: string, o: any) => {
    if (path.indexOf("product_ids=") >= 0) return Promise.resolve({ variants_by_product: { anel: variantes } });
    const itens = (o && o.body && (o.body.items || o.body.targets)) || [{ product_id: "anel", variant_id: "v16" }];
    return Promise.resolve({ items: itens.map((i: any) => ({ ...i, barcode: "2000000000015" })) });
  });
});

const ANEL = prod("anel", { name: "Anel Aurora", has_variants: true, stock: 6 });

test("a peça pedida abre no topo, aberta e com os aros marcados", async () => {
  const t = await abrir([prod("a"), prod("b"), ANEL], "anel");
  expect(total(t)).toBe(6);
  const txt = JSON.stringify(t.toJSON());
  expect(txt.indexOf('"etiquetas-marcar-anel"')).toBeLessThan(txt.indexOf('"etiquetas-marcar-a"'));
  expect(["v16", "v18", "v20"].map((id) => marcada(t, id))).toEqual([true, true, true]);
  t.unmount();
});

test("peça sem estoque nenhum também chega marcada e à vista", async () => {
  variantes = [v("16", "0"), v("18", "0")];
  const t = await abrir([prod("a"), { ...ANEL, stock: 0 }], "anel");
  expect(acha(t, "etiquetas-produto-anel")).not.toHaveLength(0);
  expect(marcada(t, "v16")).toBe(true);
  expect(marcada(t, "v18")).toBe(true);
  t.unmount();
});

test("'Aro 16, 18, 20' em ordem na lista e no que vai para a impressão, sem 'PAI'", async () => {
  const t = await abrir([ANEL], "anel");
  expect(ordemNaTela(t)).toEqual(["v16", "v18", "v20"]);
  expect(flatten(t.toJSON())).toContain("Anel Aurora - Aro 18");
  expect(flatten(t.toJSON())).not.toMatch(/PAI|etiqueta do pai/);
  await act(async () => { acha(t, "etiquetas-ver-tamanho-real")[0].props.onPress(); });
  const itens = mockPreview.mock.calls[0][0];
  expect(itens.map((i: any) => i.size)).toEqual(["Aro 16", "Aro 18", "Aro 20"]);
  expect(itens.every((i: any) => i.tamanhoEscrito === true)).toBe(true);
  t.unmount();
});

test("a lista mostra o nome inteiro; o que vai para a impressão é o de sempre", async () => {
  const t = await abrir([{ ...ANEL, name: "Anel Solitário Quadrado" }], "anel");
  expect(flatten(t.toJSON())).toContain("Anel Solitário Quadrado - Aro 16");
  expect(flatten(t.toJSON())).not.toContain("...");
  await act(async () => { acha(t, "etiquetas-ver-tamanho-real")[0].props.onPress(); });
  expect(mockPreview.mock.calls[0][0][0]).toMatchObject({ name: "Anel Solitário Quadrado", size: "Aro 16" });
  t.unmount();
});

test("aro sem código não sai marcado; ganhou o código aqui, fica marcado", async () => {
  variantes = [v("16", "2", ""), v("18", "3", "")];
  const semCodigo = { ...ANEL, barcode: "", code: "---" };
  const t = await abrir([semCodigo], "anel");
  expect([marcada(t, "v16"), marcada(t, "v18")]).toEqual([false, false]);
  await act(async () => { acha(t, "etiquetas-gerar-v16")[0].props.onPress(); });
  await flush();
  await act(async () => { acha(t, "etiquetas-gerar-guardar")[0].props.onPress(); });
  await flush();
  expect([marcada(t, "v16"), marcada(t, "v18")]).toEqual([true, false]);
  t.unmount();
});

test("outra frente: tamanho e ordem de sempre", async () => {
  mockLoja.valor = { id: "empresa-1", name: "Loja", segment: "varejo" };
  const t = await abrir([ANEL], "anel");
  expect(ordemNaTela(t)).toEqual(["v20", "v16", "v18"]);
  await act(async () => { acha(t, "etiquetas-ver-tamanho-real")[0].props.onPress(); });
  const itens = mockPreview.mock.calls[0][0];
  expect(itens.map((i: any) => i.size)).toEqual(["20", "16", "18"]);
  expect(itens.some((i: any) => "tamanhoEscrito" in i)).toBe(false);
  t.unmount();
});
