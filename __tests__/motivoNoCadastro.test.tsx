// ============================================================
// Cadastro do produto (histórico do produto, entrega 3): mudou o estoque à mão,
// a Aura pergunta o motivo e nunca trava o Salvar. Dados inventados.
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
import { ESPERA_DA_PERGUNTA_MS } from "@/components/historico-produto/MotivoNoCadastro";
import { motivoParaGravar, mudouNaGrade, perguntasDoEstoque } from "@/components/historico-produto/regras/motivoNoCadastro";
import { ItemFormModal } from "@/components/screens/estoque/ItemFormModal";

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

const comHistorico = { historicoDe: (id: string) => "/estoque/historico?produto=" + id };
const SIMPLES: any = { ...PRODUTO, id: "p-2", name: "Cinto", stock: 4, has_variants: false };
const espera = () => act(async () => { await new Promise((r) => setTimeout(r, ESPERA_DA_PERGUNTA_MS + 50)); });
const estoque = (tree: any, v: string) => {
  const campo = tree.root.findAll((n: any) => n.props && n.props.value === "4" && typeof n.props.onChangeText === "function")[0];
  act(() => { campo.props.onChangeText(v); });
  return (novo: string) => act(() => { tree.root.findAll((n: any) => n.props && n.props.value === v && typeof n.props.onChangeText === "function")[0].props.onChangeText(novo); });
};
const doProduto = () => mockUpdateProduct.mock.calls[0][0];

describe("regras", () => {
  const nome = (k: string) => ({ a: "Azul · M", b: "Azul · G", c: "Rosa · M" } as any)[k];
  test("só o que mudou de número; cor nova e cor que saiu não perguntam", () => {
    expect(mudouNaGrade({ a: 4, b: 1, c: 2 }, { a: 2, b: 1, novo: 5 }, nome)).toEqual([{ chave: "a", rotulo: "Azul · M", de: 4, para: 2 }]);
    expect(mudouNaGrade(null, { a: 2 }, nome)).toEqual([]);
  });
  test("a frase do mockup, uma pergunta para cada sentido e o que vai no Salvar", () => {
    const p = perguntasDoEstoque([{ chave: "a", rotulo: "Azul · M", de: 4, para: 2 }, { chave: "b", rotulo: "Azul · G", de: 1, para: 3 }, { chave: "c", rotulo: "Rosa · M", de: 2, para: 5 }]);
    expect(p.map((x) => x.texto)).toEqual(["O estoque do Azul · M mudou de 4 para 2. O que houve?", "O estoque de 2 cores e tamanhos aumentou. De onde veio?"]);
    expect(p[0].motivos.map((m) => m.texto)).toEqual(["Perda ou quebra", "Peça com defeito", "Uso da loja", "Erro de contagem", "Outro"]);
    expect(motivoParaGravar(p, { falta: "perda" })).toEqual({ a: "perda" });
    expect(motivoParaGravar(p, { falta: "perda", sobra: "entrada_nao_lancada" })).toEqual({ a: "perda", b: "entrada_nao_lancada", c: "entrada_nao_lancada" });
    expect(motivoParaGravar(p, {})).toBeUndefined();
    expect(perguntasDoEstoque([])).toEqual([]);
  });
});

describe("produto simples", () => {
  beforeEach(() => { mockVariacoes = null; });
  test("pergunta ali mesmo e manda o motivo no próprio Salvar", async () => {
    const tree = await montar({ editProduct: SIMPLES, ...comHistorico });
    estoque(tree, "2");
    expect(tem(tree, "cadastro-motivo-falta")).toBe(false);
    await espera();
    expect(textoDe(porId(tree, "cadastro-motivo-falta")[0])).toContain("O estoque mudou de 4 para 2. O que houve?");
    tocar(tree, "cadastro-motivo-falta-perda");
    await salvar(tree, "Salvar alterações");
    expect(doProduto()).toMatchObject({ stock: 2, motivoEstoque: "perda" });
    tree.unmount();
  });
  test("salvar sem responder, ou antes de a pergunta aparecer, grava igual e sem motivo", async () => {
    const onClose = jest.fn();
    const tree = await montar({ editProduct: SIMPLES, ...comHistorico, onClose });
    estoque(tree, "2");
    await salvar(tree, "Salvar alterações");
    expect(doProduto().stock).toBe(2);
    expect("motivoEstoque" in doProduto()).toBe(false);
    expect(onClose).toHaveBeenCalled();
    tree.unmount();
  });
  test("Pular some com a pergunta; voltar ao número de antes também", async () => {
    const tree = await montar({ editProduct: SIMPLES, ...comHistorico });
    const muda = estoque(tree, "2");
    await espera();
    tocar(tree, "cadastro-motivo-falta-perda");
    muda("4"); await espera();
    expect(tem(tree, "cadastro-motivo-falta")).toBe(false);
    await salvar(tree, "Salvar alterações");
    expect("motivoEstoque" in doProduto()).toBe(false);
    tree.unmount();
    const outra = await montar({ editProduct: SIMPLES, ...comHistorico });
    estoque(outra, "9"); await espera();
    expect(textoDe(porId(outra, "cadastro-motivo-sobra")[0])).toContain("De onde veio?");
    tocar(outra, "cadastro-motivo-sobra-pular");
    expect(tem(outra, "cadastro-motivo-sobra")).toBe(false);
    outra.unmount();
  });
  test("produto novo, número igual ou sem o histórico no ar: nada pergunta", async () => {
    const novo = await montar(comHistorico);
    await espera();
    expect(JSON.stringify(novo.toJSON())).not.toContain("cadastro-motivo");
    novo.unmount();
    const antigo = await montar({ editProduct: SIMPLES });
    estoque(antigo, "2"); await espera();
    expect(tem(antigo, "cadastro-motivo-falta")).toBe(false);
    antigo.unmount();
  });
});

describe("com cor e tamanho", () => {
  test("a pergunta diz a cor e o tamanho; o motivo vai no PUT, só daquela combinação", async () => {
    const tree = await montar({ editProduct: PRODUTO, ...comHistorico });
    escrever(tree, "celula-cadastro-" + ROSA + "-M", "1");
    await espera();
    expect(textoDe(porId(tree, "cadastro-motivo-falta")[0])).toContain("O estoque do Rosa · M mudou de 3 para 1. O que houve?");
    tocar(tree, "cadastro-motivo-falta-defeito");
    await salvar(tree, "Salvar alterações");
    expect("motivoEstoque" in doProduto()).toBe(false);
    expect(corpo().motivo_estoque).toEqual({ [ROSA + "|M"]: "defeito" });
    tree.unmount();
  });
  test("sem resposta, o PUT é o de sempre", async () => {
    const tree = await montar({ editProduct: PRODUTO, ...comHistorico });
    escrever(tree, "celula-cadastro-" + ROSA + "-M", "1");
    await salvar(tree, "Salvar alterações");
    expect("motivo_estoque" in corpo()).toBe(false);
    tree.unmount();
  });
  test("tamanho renomeado continua sendo a mesma peça: não pergunta", async () => {
    const tree = await montar({ editProduct: PRODUTO, ...comHistorico });
    escrever(tree, "modelo-cadastro-tamanho-P", "PP");
    await espera();
    expect(tem(tree, "cadastro-motivo-falta") || tem(tree, "cadastro-motivo-sobra")).toBe(false);
    tree.unmount();
  });
});
