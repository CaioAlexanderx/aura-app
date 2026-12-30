// Material de construção: o código interno do produto novo na nota do
// fornecedor (30/12/2026). O campo, o repetido na loja e na nota, e o corpo.
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("react-native", () => ({
  View: "View", Text: "Text", TextInput: "TextInput", Pressable: "Pressable", ScrollView: "ScrollView", ActivityIndicator: "ActivityIndicator",
  StyleSheet: { create: (s: any) => s, absoluteFillObject: {} },
  Platform: { OS: "web", select: (o: any) => o.web ?? o.default },
}));
jest.mock("@/constants/colors", () => ({ Colors: { ink: "#111", ink3: "#666", violet: "#7c3aed", violet3: "#a78bfa" }, IS_DARK_MODE: false }));

let mockPdvSettings: any = { matcon_enabled: true };
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: mockPdvSettings, isLoading: false, error: null, invalidate: jest.fn() }) }));

let mockProdutos: any[] = [];
let mockFornecedores: any[] = [];
let mockCodigos: Record<string, string> = {};
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => ({
    data: !o.enabled ? undefined
      : o.queryKey[0] === "danfe-import-catalogo" ? { products: mockProdutos }
        : o.queryKey[0] === "suppliers" ? { suppliers: mockFornecedores }
          : o.queryKey[0] === "supplier-codes" ? { map: mockCodigos } : undefined,
  }),
}));
const mockCreate = jest.fn((..._a: any[]): Promise<any> => Promise.resolve({ id: "novo" }));
const mockUpdate = jest.fn((..._a: any[]): Promise<any> => Promise.resolve({}));
jest.mock("@/services/api", () => ({
  request: jest.fn(),
  companiesApi: { products: jest.fn(() => Promise.resolve(undefined)), createProduct: (...a: any[]) => mockCreate(...a), updateProduct: (...a: any[]) => mockUpdate(...a) },
}));
const mockRegister = jest.fn((..._a: any[]) => Promise.resolve({ orders: [] }));
const mockLote = jest.fn((..._a: any[]) => Promise.resolve({}));
jest.mock("@/services/matconApi", () => ({ matconApi: { registerPurchaseReceipt: (...a: any[]) => mockRegister(...a), createLot: (...a: any[]) => mockLote(...a) } }));
const mockLigar = jest.fn((..._a: any[]) => Promise.resolve({}));
jest.mock("@/services/suppliersApi", () => ({ suppliersApi: { list: jest.fn(), linkItems: (...a: any[]) => mockLigar(...a) } }));

import { DanfeImportModal } from "@/components/screens/estoque/DanfeImportModal";

const det = (n: number, nome: string, u: string, q: number, v: string, total: string, extra = "") =>
  `<det nItem="${n}"><prod><cProd>F${n}</cProd><cEAN>SEM GTIN</cEAN><xProd>${nome}</xProd><NCM>39173300</NCM><uCom>${u}</uCom><qCom>${q}</qCom><vUnCom>${v}</vUnCom><vProd>${total}</vProd>${extra}</prod></det>`;
const nota = (...itens: string[]) => `<nfeProc><NFe><infNFe><ide><nNF>77</nNF></ide><emit><CNPJ>11111111000111</CNPJ><xNome>Distribuidora Teste</xNome></emit>${itens.join("")}</infNFe></NFe></nfeProc>`;

const texto = (n: any): string => (n == null || n === false ? "" : typeof n === "string" ? n : Array.isArray(n) ? n.map(texto).join("") : texto(n.children));
const um = (t: any, testID: string) => t.root.findAll((n: any) => typeof n.type === "string" && n.props.testID === testID)[0];
const flush = (fn: () => void) => act(async () => { fn(); for (let i = 0; i < 12; i++) await Promise.resolve(); });
const tocar = (t: any, id: string) => flush(() => um(t, id).props.onPress());
const escrever = (t: any, id: string, v: string) => flush(() => um(t, id).props.onChangeText(v));
const ler = (t: any, id: string) => texto(um(t, id));

async function abrir(xml: string, onClose = jest.fn()) {
  let t: any;
  await act(async () => { t = renderer.create(<DanfeImportModal visible companyId="loja-2" lojaNome="Loja Teste" onClose={onClose} onSuccess={jest.fn()} />); });
  await act(async () => {
    t.root.findByType("input" as any).props.onChange({ target: { files: [new File([xml], "nota.xml", { type: "text/xml" })] } });
    await new Promise((r) => setTimeout(r, 30));
  });
  return t;
}

import { TEXTOS_CODIGO } from "@/utils/codigoInterno";

beforeEach(() => {
  mockPdvSettings = { matcon_enabled: true };
  mockProdutos = []; mockFornecedores = []; mockCodigos = {};
  [mockCreate, mockUpdate, mockRegister, mockLote, mockLigar].forEach((m) => m.mockClear());
});

const LUVA = det(1, "LUVA DE RASPA CANO CURTO", "UN", 2, "10.00", "20.00");
const FITA = det(2, "FITA VEDA ROSCA 18MM", "UN", 3, "4.00", "12.00");

test("o produto novo leva o código interno; repetido na loja trava até trocar", async () => {
  mockProdutos = [{ id: "p9", name: "Luva antiga", sku: "LV-1", price: 20, stock_qty: 1, unit: "un" }];
  const t = await abrir(nota(LUVA));
  await escrever(t, "matcon-1-preco", "1990");
  expect(ler(t, "matcon-falta")).toBe("Tudo conferido.");
  expect(um(t, "matcon-1-codigo-interno").props.value).toBe("");

  await escrever(t, "matcon-1-codigo-interno", "lv-1");
  expect(ler(t, "matcon-1-codigo-repetido")).toBe(TEXTOS_CODIGO.jaNaLoja("lv-1", "Luva antiga"));
  expect(ler(t, "matcon-falta")).toBe(TEXTOS_CODIGO.trava(1));
  await tocar(t, "danfe-importar");
  expect(mockCreate).not.toHaveBeenCalled();

  await escrever(t, "matcon-1-codigo-interno", "LV-2 ");
  expect(um(t, "matcon-1-codigo-repetido")).toBeUndefined();
  await tocar(t, "danfe-importar");
  expect(mockCreate).toHaveBeenCalledWith("loja-2", expect.objectContaining({ name: "LUVA DE RASPA CANO CURTO", sku: "LV-2" }));
});

test("o mesmo código em dois itens da nota trava; sem código o corpo é o de antes", async () => {
  const t = await abrir(nota(LUVA, FITA));
  await escrever(t, "matcon-1-preco", "1990");
  await escrever(t, "matcon-2-preco", "800");
  await escrever(t, "matcon-1-codigo-interno", "X1");
  await escrever(t, "matcon-2-codigo-interno", "x1");
  expect(ler(t, "matcon-falta")).toBe(TEXTOS_CODIGO.trava(2));
  await tocar(t, "danfe-importar");
  expect(mockCreate).not.toHaveBeenCalled();
  await escrever(t, "matcon-2-codigo-interno", "");
  await tocar(t, "danfe-importar");
  expect(mockCreate.mock.calls[0][1]).toMatchObject({ sku: "X1" });
  expect(mockCreate.mock.calls[1][1]).not.toHaveProperty("sku");
});
