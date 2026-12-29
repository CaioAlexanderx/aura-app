// A janela do Caixa em Joias: "Qual aro?", "Aro 18", e o que vai para a venda
// continua "18" (29/12/2026). Outras frentes: a pergunta da frente.
import React from "react";
import renderer, { act } from "react-test-renderer";
import { Text } from "react-native";

jest.mock("react-native", () => {
  const RN = jest.requireActual("react-native");
  return new Proxy(RN, { get: (t: any, k: string) => (k === "Modal" ? (p: any) => (p.visible ? p.children : null) : t[k]) });
});
jest.mock("@/components/Toast", () => ({ toast: { error: jest.fn(), success: jest.fn(), info: jest.fn() } }));
const mockLoja = { segment: "joias" as string | null };
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({
    company: { id: "co-1", segment: mockLoja.segment },
    availableCompanies: [{ id: "co-1", segment: mockLoja.segment }, { id: "co-2", segment: "varejo" }],
  }),
}));
const mockVariants = jest.fn();
jest.mock("@/services/api", () => ({ companiesApi: { variants: (...a: any[]) => mockVariants(...a) } }));

import { VariantPickerModal } from "@/components/VariantPickerModal";

const v = (tam: string) => ({ id: "v" + tam, stock_qty: "2", is_active: true, attributes: [{ attribute: "Tamanho", value: tam }] });
let n = 0;
async function abrir(tamanhos: string[], over: any = {}) {
  mockVariants.mockResolvedValue({ variants: tamanhos.map(v) });
  const onSelect = jest.fn();
  let t: any;
  await act(async () => {
    t = renderer.create(<VariantPickerModal visible product={{ id: "p" + ++n, name: "Anel", price: 10, ...over }} onSelect={onSelect} onClose={jest.fn()} />);
  });
  await act(async () => { await Promise.resolve(); await Promise.resolve(); });
  const textos = t.root.findAllByType(Text).map((x: any) => [x.props.children].flat().join(""));
  return { t, textos, onSelect };
}

test("joias: 'Qual aro?', aros em ordem, e a venda recebe o tamanho gravado", async () => {
  mockLoja.segment = "joias";
  const { t, textos, onSelect } = await abrir(["20", "16", "18"]);
  expect(textos).toContain("Qual aro?");
  expect(textos.filter((x: string) => /^Aro/.test(x))).toEqual(["Aro 16", "Aro 18", "Aro 20"]);
  act(() => { t.root.findAll((x: any) => x.props.testID === "variante-v18" && x.props.onPress)[0].props.onPress(); });
  expect(onSelect.mock.calls[0][0]).toMatchObject({ id: "v18", label: "18" });
  t.unmount();
});

test("joias: colar pergunta o tamanho; produto de outra loja do grupo segue a frente dela", async () => {
  mockLoja.segment = "joias";
  const colar = await abrir(["45 cm", "50 cm"]);
  expect(colar.textos).toContain("Qual tamanho?");
  expect(colar.textos).toContain("45 cm");
  colar.t.unmount();
  const roupa = await abrir(["34"], { lojaDonaId: "co-2" });
  expect(roupa.textos).toContain("Qual variante?");
  expect(roupa.textos).toContain("34");
  roupa.t.unmount();
});

test("varejo: como sempre", async () => {
  mockLoja.segment = "varejo";
  const { t, textos } = await abrir(["18"]);
  expect(textos).toContain("Qual variante?");
  expect(textos).toContain("18");
  t.unmount();
});
