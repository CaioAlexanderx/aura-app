// "Fotografar a primeira peça" (Painel de estreia, 30/12/2026): a foto tirada no
// toque do botão entra no cadastro novo, e só nele. E a foto grande de celular é
// reduzida em vez de recusada. Dados inventados.
import React from "react";
import renderer, { act } from "react-test-renderer";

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
const mockUpload = jest.fn();
jest.mock("@/services/productImagesApi", () => ({ productImagesApi: { upload: (...a: any[]) => mockUpload(...a), list: jest.fn() } }));
const mockSave = jest.fn();
jest.mock("@/services/productsVariationsApi", () => ({
  matrixKey: (hex: string | null, size: string | null) => (hex || "") + "|" + (size || ""),
  productsVariationsApi: { get: jest.fn(), save: (...a: any[]) => mockSave(...a) },
}));
jest.mock("@/services/matconApi", () => ({ matconApi: { createLot: jest.fn() } }));

const mockPreparar = jest.fn();
jest.mock("@/components/screens/hub/midiaWeb", () => ({ ...jest.requireActual("@/components/screens/hub/midiaWeb"), prepararFoto: (...a: any[]) => mockPreparar(...a) }));

import { toast } from "@/components/Toast";
import { ItemFormModal } from "@/components/screens/estoque/ItemFormModal";
import { escolherFoto } from "@/components/screens/estoque/item-form/GaleriaDeFotos";
import { usePecaNova } from "@/stores/pecaNova";
import { FOTO_VALE_MS, useFotoDaPrimeiraPeca } from "@/stores/fotoDaPrimeiraPeca";

const espera = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });
const fotos = (t: any) => new Set(t.root.findAll((n: any) => String(n.props?.source?.uri || "").startsWith("data:image/")).map((n: any) => n.props.source.uri));
const guardar = (b: string) => act(async () => { useFotoDaPrimeiraPeca.getState().guardar(b, "image/jpeg"); });
const abertas: any[] = [];
async function montar(props: any = {}) {
  let tree: any;
  await act(async () => { tree = renderer.create(<ItemFormModal visible onClose={jest.fn()} {...props} />); });
  await espera();
  abertas.push(tree);
  return tree;
}
afterEach(() => { act(() => { abertas.splice(0).forEach((t) => t.unmount()); }); });
beforeEach(() => { useFotoDaPrimeiraPeca.getState().limpar(); jest.clearAllMocks(); mockVariacoes = null; });

describe("a foto entra no cadastro da primeira peça", () => {
  it("tirada depois de o cadastro abrir", async () => {
    const t = await montar();
    expect(fotos(t).size).toBe(0);
    await guardar("AAA");
    expect([...fotos(t)]).toEqual(["data:image/jpeg;base64,AAA"]);
    expect(useFotoDaPrimeiraPeca.getState().foto).toBeNull();
  });
  it("a foto aparece no alto, e o convite para cadastrar vários sai", async () => {
    const varios = { onPlanilha: jest.fn(), onLista: jest.fn(), planilhaOcupada: false };
    const tem = (t: any, id: string) => t.root.findAll((n: any) => n.props?.testID === id).length > 0;
    const texto = (t: any) => JSON.stringify(t.toJSON());
    const t = await montar({ cadastrarVarios: varios });
    expect(tem(t, "item-form-primeira-foto")).toBe(false);
    expect(texto(t)).toContain("Cadastrar vários");
    await guardar("AAA");
    expect(tem(t, "item-form-primeira-foto")).toBe(true);
    expect(texto(t)).not.toContain("Cadastrar vários");
  });
  it("a quantidade começa em 1, para a peça aparecer no Caixa; sem foto, segue vazia", async () => {
    const quantidades = (t: any) => t.root.findAll((n: any) => typeof n.props?.onEstoque === "function").map((n: any) => n.props.estoque);
    const t = await montar();
    expect(quantidades(t)[0]).toBe("");
    await guardar("AAA");
    expect(quantidades(t)[0]).toBe("1");
  });
  it("tirada antes de o cadastro abrir", async () => {
    await guardar("BBB");
    expect([...fotos(await montar())]).toEqual(["data:image/jpeg;base64,BBB"]);
  });
  it("não entra em produto que já existe, em serviço nem com o cadastro fechado", async () => {
    await guardar("CCC");
    await montar({ editProduct: { id: "p-1", name: "Cinto", price: 10, cost: 5, stock: 1, minStock: 0, unit: "un" } });
    await montar({ initialType: "service" });
    await montar({ visible: false });
    expect(useFotoDaPrimeiraPeca.getState().foto).not.toBeNull();
  });
  it("foto velha não entra na peça seguinte", async () => {
    await guardar("DDD");
    const agora = Date.now();
    const relogio = jest.spyOn(Date, "now").mockReturnValue(agora + FOTO_VALE_MS + 1);
    const t = await montar();
    relogio.mockRestore();
    expect(fotos(t).size).toBe(0);
  });
});

describe("salvar com foto abre a arte, e o aviso de cadastro não aparece", () => {
  const salvar = async (comFoto: boolean) => {
    mockAddProduct.mockResolvedValue({ id: "p-novo" });
    usePecaNova.getState().limpar();
    const t = await montar();
    if (comFoto) await guardar("AAA");
    const digitar = (acha: (n: any) => boolean, v: string) => act(() => { t.root.findAll((n: any) => typeof n.props?.onChangeText === "function" && acha(n))[0].props.onChangeText(v); });
    digitar((n) => n.props.placeholder === "0,00", "5990");
    digitar((n) => /^Ex\.:/.test(n.props.placeholder || ""), "Vestido floral");
    act(() => { t.root.findAll((n: any) => typeof n.props?.onEstoque === "function")[0].props.onEstoque("2"); });
    const texto = (n: any): string => (typeof n === "string" ? n : (n.children || []).map(texto).join(""));
    await act(async () => { await t.root.findAll((n: any) => typeof n.props?.onPress === "function" && texto(n) === "Salvar produto")[0].props.onPress(); });
    await espera();
  };
  it("com foto: sem o aviso, e a peça vai para a folha", async () => {
    await salvar(true);
    expect(mockAddProduct.mock.calls[0][1]).toEqual({ silent: true });
    expect(usePecaNova.getState().peca).toMatchObject({ loja: "empresa-1", nome: "Vestido floral", foto: "data:image/jpeg;base64,AAA" });
  });
  it("sem foto: o aviso de sempre, e nenhuma folha", async () => {
    await salvar(false);
    expect(mockAddProduct.mock.calls[0][1]).toEqual({ silent: false });
    expect(usePecaNova.getState().peca).toBeNull();
  });
});

describe("escolher a foto", () => {
  const escolher = async (tamanho: number) => {
    let campo: any;
    const criar = document.createElement.bind(document);
    const espia = jest.spyOn(document, "createElement").mockImplementation(((tag: string) => {
      const el: any = criar(tag); if (tag === "input") { campo = el; el.click = jest.fn(); } return el;
    }) as any);
    const cb = jest.fn();
    escolherFoto(cb);
    espia.mockRestore();
    const arquivo = new File(["foto"], "f.jpg", { type: "image/jpeg" });
    Object.defineProperty(arquivo, "size", { value: tamanho });
    Object.defineProperty(campo, "files", { value: [arquivo] });
    campo.onchange();
    await new Promise((r) => setTimeout(r, 50));
    return cb;
  };
  const MB = 1024 * 1024;
  it("pequena vai como veio", async () => {
    expect(await escolher(2 * MB)).toHaveBeenCalledWith("Zm90bw==", "image/jpeg");
    expect(mockPreparar).not.toHaveBeenCalled();
  });
  it("grande vai reduzida", async () => {
    mockPreparar.mockResolvedValue({ base64: "menor", mime: "image/jpeg" });
    expect(await escolher(8 * MB)).toHaveBeenCalledWith("menor", "image/jpeg");
  });
  it("não deu para reduzir: até 5 MB segue como antes, acima avisa", async () => {
    mockPreparar.mockRejectedValue(new Error("x"));
    expect(await escolher(4 * MB)).toHaveBeenCalledWith("Zm90bw==", "image/jpeg");
    expect(await escolher(8 * MB)).not.toHaveBeenCalled();
    expect(toast.error).toHaveBeenCalledWith("Imagem deve ter no máximo 5MB");
  });
});
