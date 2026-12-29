// ============================================================
// Cadastro de um produto · quadro de cores e tamanhos no formulário
// (28/12/2026): o que aparece, o que se muda no lugar e o que o Salvar envia.
// Dados inventados.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { Pressable, Text } from "react-native";

jest.mock("@/components/WebPortal", () => ({ WebPortal: (p: any) => (p.active ? p.children : null) }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() } }));
jest.mock("@/components/BarcodeQRSection", () => ({ BarcodeQRSection: () => null }));
jest.mock("@/components/catalog/CategoryTreePicker", () => ({ CategoryTreePicker: () => null }));
jest.mock("@/components/ProductImageUpload", () => ({ ProductImageUpload: () => null }));
let mockLargura = 1280;
jest.mock("react-native", () => {
  const rn = jest.requireActual("react-native");
  return new Proxy(rn, {
    get(alvo: any, k: string) {
      if (k === "useWindowDimensions") return () => ({ width: mockLargura, height: 800, scale: 1, fontScale: 1 });
      return alvo[k];
    },
  });
});

let mockVariacoes: any = null;
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => ({ data: o.queryKey && o.queryKey[0] === "productVariations" && o.enabled ? mockVariacoes : undefined, isLoading: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
let mockCompany: any = { id: "empresa-1", segment: null };
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: mockCompany, token: "t" }) }));
jest.mock("@/services/webPush", () => ({ estadoDoAviso: async () => "inativo", ativarAviso: jest.fn() }));
let mockPdv: any = {};
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: mockPdv, isLoading: false, error: null, invalidate: jest.fn() }) }));
const mockUpdateProduct = jest.fn();
const mockAddProduct = jest.fn();
jest.mock("@/hooks/useProducts", () => ({
  camposNfseDoCorpo: jest.requireActual("@/hooks/useProducts").camposNfseDoCorpo,
  useProducts: () => ({ products: [], addProduct: mockAddProduct, updateProduct: mockUpdateProduct }),
}));
jest.mock("@/hooks/useCategories", () => ({ useCategories: () => ({ byId: {}, assignProductCategories: jest.fn(), flattened: [], tree: [] }) }));
jest.mock("@/hooks/useProductCategories", () => ({ useProductCategories: () => ({ categories: [] }) }));
jest.mock("@/hooks/useEmiteNfse", () => ({ useEmiteNfse: () => false }));
const mockVariants = jest.fn();
const mockUpdateVariant = jest.fn();
jest.mock("@/services/api", () => ({
  companiesApi: {
    checkDuplicate: jest.fn().mockResolvedValue({ duplicates: [] }),
    variants: (...a: any[]) => mockVariants(...a),
    updateVariant: (...a: any[]) => mockUpdateVariant(...a),
  },
  request: jest.fn(),
}));
jest.mock("@/services/nfceApi", () => ({ nfceApi: { getConfig: jest.fn() } }));
jest.mock("@/services/productImagesApi", () => ({ productImagesApi: { upload: jest.fn(), list: jest.fn() } }));
const mockSave = jest.fn();
jest.mock("@/services/productsVariationsApi", () => ({
  matrixKey: (hex: string | null, size: string | null) => (hex || "") + "|" + (size || ""),
  productsVariationsApi: { get: jest.fn(), save: (...a: any[]) => mockSave(...a) },
}));
jest.mock("@/services/matconApi", () => ({ matconApi: { createLot: jest.fn() } }));

import { toast } from "@/components/Toast";
import { ItemFormModal } from "@/components/screens/estoque/ItemFormModal";
import { TM } from "@/components/screens/estoque/chegou/modelos/textosModelos";
import { GRADES_PRONTAS, TQ } from "@/components/screens/estoque/item-form/textosDoQuadro";

const ROSA = "#F472B6", AZUL = "#3B82F6";
const VARIACOES = {
  product_id: "p-1", product_name: "Vestido",
  // O Azul nunca teve nome gravado: o que a tela mostra não pode ir de volta.
  colors: [{ hex: ROSA, name: "Rosa" }, { hex: AZUL, name: null, name_sugerido: "AZUL ESCUR" }],
  sizes: ["M", "P"],
  matrix: { [ROSA + "|P"]: 2, [ROSA + "|M"]: 3, [AZUL + "|P"]: 0, [AZUL + "|M"]: 1 },
  barcodes: { [ROSA + "|P"]: "7890000000017", [ROSA + "|M"]: "7890000000024" },
  images: {}, prices: {}, costs: {}, nao_vende: {}, mode: "matrix", total_variants: 4,
};
const linha = (id: string, hex: string, tam: string) => ({ id, is_active: true, attributes: [{ attribute: "Cor", value: hex }, { attribute: "Tamanho", value: tam }] });
const LINHAS = { variants: [linha("v1", ROSA, "P"), linha("v2", ROSA, "M"), linha("v3", AZUL, "P"), linha("v4", AZUL, "M")] };
const PRODUTO: any = {
  id: "p-1", name: "Vestido", code: "VES-1", barcode: "", category: "Vestidos", price: 50, cost: 20, stock: 6, minStock: 2, unit: "un",
  brand: "", notes: "", color: "", size: "", ncm: "61112000", has_variants: true, isGroupShared: false,
};

const porId = (tree: any, id: string): any[] => tree.root.findAll((n: any) => n.props && n.props.testID === id, { deep: false });
const tem = (tree: any, id: string) => porId(tree, id).length > 0;
function textoDe(node: any): string {
  return node.findAllByType(Text).map((x: any) => { const c = x.props.children; return Array.isArray(c) ? c.join("") : String(c ?? ""); }).join(" ");
}
async function montar(props: any = {}) {
  let tree: any;
  await act(async () => { tree = renderer.create(<ItemFormModal visible onClose={jest.fn()} {...props} />); });
  await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
  return tree;
}
/** Digita e sai do campo (a mudança vale ao sair, como na importação). */
function escrever(tree: any, id: string, v: string) {
  const campo = () => porId(tree, id)[0].findAll((n: any) => typeof n.props.onChangeText === "function" && typeof n.props.onBlur === "function")[0];
  act(() => { campo().props.onChangeText(v); });
  act(() => { campo().props.onBlur(); });
}
const tocar = (tree: any, id: string) => act(() => { porId(tree, id)[0].findAll((n: any) => typeof n.props.onPress === "function")[0].props.onPress(); });
const tocarRotulo = (tree: any, rotulo: string) => act(() => { tree.root.findAll((n: any) => n.props && n.props.accessibilityLabel === rotulo && typeof n.props.onPress === "function")[0].props.onPress(); });
const botao = (tree: any, rotulo: string) => tree.root.findAll((n: any) => n.type === Pressable && textoDe(n).indexOf(rotulo) >= 0)[0];
const salvar = (tree: any, rotulo: string) => act(async () => { await botao(tree, rotulo).props.onPress(); await new Promise((x) => setTimeout(x, 0)); });
const corpo = () => mockSave.mock.calls[mockSave.mock.calls.length - 1][2];

beforeEach(() => {
  mockLargura = 1280; mockVariacoes = VARIACOES; mockPdv = {}; mockCompany = { id: "empresa-1", segment: null };
  mockAddProduct.mockReset().mockResolvedValue({ id: "p-novo" });
  mockUpdateProduct.mockReset().mockResolvedValue(true);
  mockSave.mockReset().mockResolvedValue({});
  mockVariants.mockReset().mockResolvedValue(LINHAS);
  mockUpdateVariant.mockReset().mockResolvedValue({});
  (toast.error as jest.Mock).mockReset();
});

test("produto novo: grade pronta, cor, quantidades, código, NCM e mínimo num Salvar só", async () => {
  mockVariacoes = null;
  const tree = await montar();
  act(() => { tree.root.findAll((n: any) => n.props && n.props.placeholder === "0,00" && typeof n.props.onChangeText === "function")[0].props.onChangeText("5990"); });
  act(() => { tree.root.findAll((n: any) => /^Ex\.:/.test(n.props?.placeholder || "") && typeof n.props.onChangeText === "function")[0].props.onChangeText("Vestido floral"); });
  act(() => { tree.root.findAll((n: any) => n.props?.accessibilityLabel === "Por cor e tamanho" && typeof n.props.onPress === "function")[0].props.onPress(); });
  expect(textoDe(porId(tree, "quadro-cores-tamanhos")[0])).toContain("Começar por uma grade pronta");
  expect(tem(tree, "estoque-sem-grade")).toBe(true);

  tocar(tree, "quadro-grade-bebe");
  tocar(tree, "modelo-cadastro-mais-cor");
  escrever(tree, "modelo-cadastro-novo-cor", "Preto");
  const hex = porId(tree, "quadro-cores-tamanhos")[0].findAll((n: any) => /^modelo-cadastro-cor-/.test(n.props?.testID || ""))[0].props.testID.replace("modelo-cadastro-cor-", "");
  escrever(tree, "celula-cadastro-" + hex + "-RN", "4");
  escrever(tree, "celula-cadastro-" + hex + "-GG", "1");
  tocar(tree, "modelo-cadastro-modo-barras");
  escrever(tree, "celula-cadastro-" + hex + "-RN-barras", "7890000000031");
  escrever(tree, "modelo-cadastro-ncm-0", "6111.20.00");
  escrever(tree, "modelo-cadastro-minimo", "3");
  expect(textoDe(porId(tree, "quadro-subtitulo")[0])).toBe("1 cor · 5 tamanhos · 5 peças");

  await salvar(tree, "Salvar produto");
  expect(mockAddProduct.mock.calls[0][0]).toMatchObject({ name: "Vestido floral", stock: 5, minStock: 3, ncm: "61112000" });
  expect(corpo()).toEqual({
    colors: [{ hex, name: "Preto", name_confirmado: true }],
    sizes: ["RN", "P", "M", "G", "GG"],
    matrix: { [hex + "|RN"]: 4, [hex + "|P"]: 0, [hex + "|M"]: 0, [hex + "|G"]: 0, [hex + "|GG"]: 1 },
    barcodes: { [hex + "|RN"]: "7890000000031" },
  });
  expect(mockVariants).not.toHaveBeenCalled();
  tree.unmount();
});

test("edição: mudar uma quantidade manda a mesma grade, a matriz lida e nenhum mapa a mais", async () => {
  const tree = await montar({ editProduct: PRODUTO });
  escrever(tree, "celula-cadastro-" + ROSA + "-P", "9");
  await salvar(tree, "Salvar alterações");
  expect(corpo()).toEqual({
    // Cor sem nome gravado: vai null, nunca o nome que só a tela mostra.
    colors: [{ hex: ROSA, name: "Rosa" }, { hex: AZUL, name: null }],
    sizes: ["P", "M"],
    matrix: { [ROSA + "|P"]: 9, [ROSA + "|M"]: 3, [AZUL + "|P"]: 0, [AZUL + "|M"]: 1 },
    barcodes: VARIACOES.barcodes,
    matrix_lida: VARIACOES.matrix,
  });
  expect(mockUpdateVariant).not.toHaveBeenCalled();
  tree.unmount();
});

test("mudar o nome do tamanho renomeia as mesmas linhas antes do PUT e não pergunta por estoque", async () => {
  const tree = await montar({ editProduct: PRODUTO });
  escrever(tree, "modelo-cadastro-tamanho-P", "PP");
  await salvar(tree, "Salvar alterações");
  expect(mockUpdateVariant.mock.calls).toEqual([
    ["empresa-1", "p-1", "v1", { attributes: [{ attribute: "Tamanho", value: "PP" }] }],
    ["empresa-1", "p-1", "v3", { attributes: [{ attribute: "Tamanho", value: "PP" }] }],
  ]);
  expect(mockUpdateVariant.mock.invocationCallOrder[1]).toBeLessThan(mockSave.mock.invocationCallOrder[0]);
  expect(corpo().sizes).toEqual(["PP", "M"]);
  expect(corpo().matrix[ROSA + "|PP"]).toBe(2);
  expect(corpo().matrix_lida).toEqual({ [ROSA + "|PP"]: 2, [ROSA + "|M"]: 3, [AZUL + "|PP"]: 0, [AZUL + "|M"]: 1 });
  expect(corpo().barcodes[ROSA + "|PP"]).toBe("7890000000017");
  expect("confirmar_remocao_com_estoque" in corpo()).toBe(false);
  tree.unmount();
});

test("se o nome não puder mudar, o quadro não é enviado (a linha antiga sairia)", async () => {
  mockUpdateVariant.mockRejectedValue(new Error("fora do ar"));
  const tree = await montar({ editProduct: PRODUTO });
  escrever(tree, "modelo-cadastro-tamanho-P", "PP");
  await salvar(tree, "Salvar alterações");
  expect(mockSave).not.toHaveBeenCalled();
  expect(toast.error).toHaveBeenCalledWith(TQ.nomeNaoMudou);
  tree.unmount();
});

test("mudar o nome da cor mantém a identidade dela; nome repetido avisa e não junta", async () => {
  const tree = await montar({ editProduct: PRODUTO });
  escrever(tree, "modelo-cadastro-cor-" + AZUL, "rosa");
  expect(textoDe(porId(tree, "quadro-aviso")[0])).toBe(TQ.jaTem("rosa"));
  escrever(tree, "modelo-cadastro-cor-" + AZUL, "Azul royal");
  await salvar(tree, "Salvar alterações");
  expect(corpo().colors).toEqual([{ hex: ROSA, name: "Rosa" }, { hex: AZUL, name: "Azul royal", name_confirmado: true }]);
  expect(Object.keys(corpo().matrix)).toEqual(Object.keys({ [ROSA + "|P"]: 0, [ROSA + "|M"]: 0, [AZUL + "|P"]: 0, [AZUL + "|M"]: 0 }));
  expect(mockUpdateVariant).not.toHaveBeenCalled();
  tree.unmount();
});

test("outro preço para alguns tamanhos: vale em todas as cores e só então o mapa vai", async () => {
  const tree = await montar({ editProduct: PRODUTO });
  expect(textoDe(porId(tree, "quadro-margem")[0])).toBe("Margem de 150% sobre o custo");
  tocar(tree, "modelo-cadastro-outro-preco");
  tocar(tree, "modelo-cadastro-preco-de-M");
  escrever(tree, "modelo-cadastro-preco-destes", "6500");
  await salvar(tree, "Salvar alterações");
  expect(corpo().prices).toEqual({ [ROSA + "|P"]: null, [ROSA + "|M"]: 65, [AZUL + "|P"]: null, [AZUL + "|M"]: 65 });
  expect("costs" in corpo()).toBe(false);
  tree.unmount();
});

test("outro preço digitado sem escolher o tamanho: avisa, e some quando escolhe", async () => {
  const tree = await montar({ editProduct: PRODUTO });
  tocar(tree, "modelo-cadastro-outro-preco");
  expect(porId(tree, "modelo-cadastro-preco-sem-tamanho")).toHaveLength(0);
  escrever(tree, "modelo-cadastro-preco-destes", "6500");
  expect(textoDe(porId(tree, "modelo-cadastro-preco-sem-tamanho")[0])).toBe(TM.precoSemTamanho);
  tocar(tree, "modelo-cadastro-preco-de-M");
  expect(porId(tree, "modelo-cadastro-preco-sem-tamanho")).toHaveLength(0);
  tree.unmount();
});

test("quadro estreito no computador: um bloco por cor, sem rolar para o lado", async () => {
  const tree = await montar({ editProduct: PRODUTO });
  const medir = (width: number) => act(() => { porId(tree, "quadro-cores-tamanhos")[0].props.onLayout({ nativeEvent: { layout: { width } } }); });
  medir(540);
  expect(porId(tree, "grade-rolagem").length).toBeGreaterThan(0);
  medir(335);
  expect(porId(tree, "grade-rolagem")).toHaveLength(0);
  expect(porId(tree, "celula-cadastro-" + ROSA + "-P").length).toBeGreaterThan(0);
  tree.unmount();
});

test("apagar o código de barras apaga mesmo; o dos outros fica", async () => {
  const tree = await montar({ editProduct: PRODUTO });
  tocar(tree, "modelo-cadastro-modo-barras");
  escrever(tree, "celula-cadastro-" + ROSA + "-P-barras", "");
  await salvar(tree, "Salvar alterações");
  expect(corpo().barcodes).toEqual({ [ROSA + "|M"]: "7890000000024" });
  tree.unmount();
});

test("tirar um tamanho com peças pergunta antes de gravar", async () => {
  const tree = await montar({ editProduct: PRODUTO });
  tocar(tree, "quadro-tirar");
  tocarRotulo(tree, TQ.tirarTamanho("M"));
  await salvar(tree, "Salvar alterações");
  expect(mockUpdateProduct).not.toHaveBeenCalled();
  expect(mockSave).not.toHaveBeenCalled();
  tree.unmount();
});

test("desfazer devolve o tamanho tirado com o que ele tinha, e some depois de outra mudança", async () => {
  const tree = await montar({ editProduct: PRODUTO });
  tocar(tree, "quadro-tirar");
  tocarRotulo(tree, TQ.tirarTamanho("M"));
  expect(textoDe(porId(tree, "quadro-tirado")[0])).toContain("Tamanho M tirado.");
  tocar(tree, "quadro-desfazer");
  expect(porId(tree, "quadro-tirado")).toHaveLength(0);
  await salvar(tree, "Salvar alterações");
  expect(corpo().sizes).toEqual(["P", "M"]);
  expect(corpo().barcodes[ROSA + "|M"]).toBe("7890000000024");
  tree.unmount();
});

test("mexer no quadro depois de tirar esconde o Desfazer", async () => {
  const tree = await montar({ editProduct: PRODUTO });
  tocar(tree, "quadro-tirar");
  tocarRotulo(tree, TQ.tirarTamanho("M"));
  tocar(tree, "quadro-grade-" + GRADES_PRONTAS[0].id);
  expect(porId(tree, "quadro-tirado")).toHaveLength(0);
  tree.unmount();
});

describe("mínimo de cada tamanho (PUT com stock_min)", () => {
  test("outro mínimo para o M: o mapa vai inteiro, null onde vale o do produto", async () => {
    const tree = await montar({ editProduct: PRODUTO });
    const q = () => textoDe(porId(tree, "quadro-cores-tamanhos")[0]);
    expect(q()).toContain("Avisar quando um tamanho chegar a");
    tocar(tree, "modelo-cadastro-outro-minimo");
    tocar(tree, "modelo-cadastro-minimo-de-M");
    expect(tem(tree, "convite-do-minimo")).toBe(false);
    escrever(tree, "modelo-cadastro-minimo-destes", "4");
    await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
    expect(tem(tree, "convite-do-minimo")).toBe(true);
    await salvar(tree, "Salvar alterações");
    expect(corpo().stock_min).toEqual({ [ROSA + "|P"]: null, [ROSA + "|M"]: 4, [AZUL + "|P"]: null, [AZUL + "|M"]: 4 });
    expect(corpo().prices).toBeUndefined();
    tree.unmount();
  });

  test("0 gravado (tamanho sem mínimo) aparece e não vira null; dá para digitar 0 e para voltar ao do produto", async () => {
    mockVariacoes = { ...VARIACOES, stock_min: { [ROSA + "|P"]: 0, [AZUL + "|P"]: 0, [ROSA + "|M"]: 3, [AZUL + "|M"]: 3 } };
    let tree = await montar({ editProduct: PRODUTO });
    // Mexeu em outra coisa: o mínimo gravado nem vai.
    escrever(tree, "celula-cadastro-" + ROSA + "-P", "9");
    await salvar(tree, "Salvar alterações");
    expect(corpo()).not.toHaveProperty("stock_min");
    tree.unmount();

    // O primeiro grupo é o do P, com 0: tocar no M põe o M nele.
    tree = await montar({ editProduct: PRODUTO });
    expect(porId(tree, "modelo-cadastro-minimo-destes")[0].props.valor).toBe(0);
    tocar(tree, "modelo-cadastro-minimo-de-M");
    await salvar(tree, "Salvar alterações");
    expect(corpo().stock_min).toEqual({ [ROSA + "|P"]: 0, [ROSA + "|M"]: 0, [AZUL + "|P"]: 0, [AZUL + "|M"]: 0 });
    tree.unmount();

    tree = await montar({ editProduct: PRODUTO });
    escrever(tree, "modelo-cadastro-minimo-destes", "");
    await salvar(tree, "Salvar alterações");
    expect(corpo().stock_min).toEqual({ [ROSA + "|P"]: null, [ROSA + "|M"]: 3, [AZUL + "|P"]: null, [AZUL + "|M"]: 3 });
    tree.unmount();
  });
});

test("grade gravada ainda chegando: nada se mexe", async () => {
  mockVariacoes = null;
  const tree = await montar({ editProduct: PRODUTO });
  tocar(tree, "modelo-cadastro-mais-tamanho");
  escrever(tree, "modelo-cadastro-novo-tamanho", "G");
  expect(textoDe(porId(tree, "quadro-aviso")[0])).toBe(TQ.carregando);
  tree.unmount();
});

test("celular: um bloco por cor, com alvos de 44", async () => {
  mockLargura = 390;
  const tree = await montar({ editProduct: PRODUTO });
  expect(tem(tree, "modelo-cadastro-bloco-" + ROSA)).toBe(true);
  expect(tem(tree, "modelo-cadastro-grade")).toBe(false);
  escrever(tree, "celula-cadastro-" + AZUL + "-M", "5");
  await salvar(tree, "Salvar alterações");
  expect(corpo().matrix[AZUL + "|M"]).toBe(5);
  tree.unmount();
});

test.each([
  ["ótica", {}, { otica_enabled: true }],
  ["perfumaria", { segment: "perfumaria" }, {}],
  ["food", { vertical_active: "food" }, {}],
])("%s segue com a seção de sempre", async (_n, company, pdv) => {
  mockCompany = { ...mockCompany, ...company }; mockPdv = pdv;
  const tree = await montar({ editProduct: PRODUTO });
  expect(tem(tree, "quadro-cores-tamanhos")).toBe(false);
  expect(tem(tree, "grade-rolagem")).toBe(true);
  tree.unmount();
});
