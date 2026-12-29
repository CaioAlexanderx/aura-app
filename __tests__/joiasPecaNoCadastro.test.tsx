// ============================================================
// Joias e semijoias, fase 0: card "Peça", garantia do banho e a grade de aro
// no cadastro do produto (ItemFormModal). Mockup joias.html, tela 1;
// contrato joias-fase0-contrato.md.
//   1. frente joias: o card abre com a ficha do servidor; mexer e salvar
//      grava o produto (material) e depois a ficha (PUT /joia/produtos/:pid)
//   2. grade de aro: rótulos, ordem, "Em falta" e "Último"; o eixo vai no PUT
//   3. GET lento/erro, falha do PUT, Imprimir etiquetas
//   4. "Todas as lojas" e outras frentes: sem card e sem leitura
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";
import { Pressable, Text } from "react-native";

jest.mock("@/components/WebPortal", () => ({ WebPortal: (p: any) => (p.active ? p.children : null) }));
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({
  toast: { success: jest.fn(), error: jest.fn(), info: jest.fn(), warning: jest.fn() },
}));
jest.mock("@/components/BarcodeQRSection", () => ({ BarcodeQRSection: () => null }));
jest.mock("@/components/catalog/CategoryTreePicker", () => ({ CategoryTreePicker: () => null }));
jest.mock("@/components/ProductImageUpload", () => ({ ProductImageUpload: () => null }));

const mockSegmento = { valor: "joias" as string | null };
const mockConsolidado = { valor: false };
const mockLeiturasDaFicha: boolean[] = [];
const mockFichaDoServidor = {
  tipo: "semijoia", banho: "Ouro 18k", pedra: "Zircônia, sintética", acabamento: "Dourado, polido", peso_g: 3.2,
  modelo: "Solitário", fecho: null, colecao: "Aurora, verão 26", garantia_banho_meses: 12, grade_eixo: "aro",
};
const mockRespostaDaFicha = { ficha: mockFichaDoServidor };
const mockModoDaFicha = { valor: "ok" as "ok" | "lento" | "erro" };
const mockRecarregar = jest.fn();
const mockGravarFicha = jest.fn();
const mockLerFicha = jest.fn();
jest.mock("@/services/joiaApi", () => ({
  joiaApi: { ficha: (...a: any[]) => mockLerFicha(...a), gravarFicha: (...a: any[]) => mockGravarFicha(...a) },
}));
jest.mock("@/services/olfativoApi", () => ({ olfativoApi: { ficha: jest.fn(), gravarFicha: jest.fn() } }));

// Anel com grade de aro 14 a 18: 2, 3, 0, 1, 4.
const mockVariacoes = {
  product_id: "p-7",
  product_name: "Anel Solitário Aurora",
  colors: [],
  sizes: ["16", "14", "18", "15", "17"],
  matrix: { "|14": 2, "|15": 3, "|16": 0, "|17": 1, "|18": 4 },
  barcodes: {},
  images: {},
  mode: "size",
  total_variants: 5,
};
jest.mock("@tanstack/react-query", () => ({
  useQuery: (o: any) => {
    if (o.queryKey && o.queryKey[0] === "productVariations" && o.enabled) {
      return { data: mockVariacoes, isLoading: false };
    }
    if (o.queryKey && o.queryKey[0] === "joia-ficha") {
      mockLeiturasDaFicha.push(!!o.enabled);
      if (!o.enabled) return { data: undefined, isLoading: false, isError: false, refetch: mockRecarregar };
      if (mockModoDaFicha.valor === "lento") return { data: undefined, isLoading: false, isError: false, refetch: mockRecarregar };
      if (mockModoDaFicha.valor === "erro") return { data: undefined, isLoading: false, isError: true, refetch: mockRecarregar };
      return { data: mockRespostaDaFicha, isLoading: false, isError: false, refetch: mockRecarregar };
    }
    return { data: undefined, isLoading: false };
  },
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock("@/stores/auth", () => ({
  useAuthStore: () => ({ company: { id: "empresa-1", segment: mockSegmento.valor }, token: "t", consolidatedView: mockConsolidado.valor }),
}));
jest.mock("@/hooks/usePdvSettings", () => ({
  usePdvSettings: () => ({ settings: {}, isLoading: false, error: null, invalidate: jest.fn() }),
}));
const mockUpdateProduct = jest.fn();
jest.mock("@/hooks/useProducts", () => {
  const real = jest.requireActual("@/hooks/useProducts");
  return {
    camposNfseDoCorpo: real.camposNfseDoCorpo,
    useProducts: () => ({ products: [], addProduct: jest.fn(), updateProduct: mockUpdateProduct }),
  };
});
jest.mock("@/hooks/useCategories", () => ({
  useCategories: () => ({ byId: {}, assignProductCategories: jest.fn(), flattened: [], tree: [] }),
}));
jest.mock("@/hooks/useProductCategories", () => ({ useProductCategories: () => ({ categories: [] }) }));
jest.mock("@/hooks/useEmiteNfse", () => ({ useEmiteNfse: () => false }));
jest.mock("@/services/api", () => ({
  companiesApi: { checkDuplicate: jest.fn().mockResolvedValue({ duplicates: [] }) },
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

import { ItemFormModal } from "@/components/screens/estoque/ItemFormModal";
import { SecaoPeca, BlocoGarantiaDoBanho } from "@/components/screens/estoque/item-form/SecaoPeca";
import { SecaoEstoque } from "@/components/screens/estoque/item-form/SecaoEstoque";
import { SecaoDescricao } from "@/components/screens/estoque/item-form/SecaoDescricao";
import { toast } from "@/components/Toast";

function textoDe(node: any): string {
  return node.findAllByType(Text).map((t: any) => {
    const c = t.props.children;
    return Array.isArray(c) ? c.join("") : String(c ?? "");
  }).join(" ");
}
function botao(tree: any, rotulo: string): any {
  return tree.root.findAll((n: any) => n.type === Pressable && textoDe(n).indexOf(rotulo) >= 0)[0];
}
function porId(tree: any, id: string): any[] {
  return tree.root.findAll((n: any) => n.props && n.props.testID === id, { deep: false });
}
async function montar(el: React.ReactElement) {
  let tree: any;
  await act(async () => { tree = renderer.create(el); });
  await act(async () => { await new Promise((x) => setTimeout(x, 0)); });
  return tree;
}
// O card "Peça" abre recolhido.
function abrirPeca(tree: any) {
  act(() => { porId(tree, "peca-abrir")[0].props.onPress(); });
}
async function salvar(tree: any) {
  await act(async () => { await botao(tree, "Salvar alterações").props.onPress(); await new Promise((x) => setTimeout(x, 0)); });
}

const PRODUTO: any = {
  id: "p-7", name: "Anel Solitário Aurora", code: "AN-1", barcode: "", category: "Anéis",
  price: 119, cost: 31, stock: 10, minStock: 0, unit: "un", brand: "", notes: "", color: "", size: "",
  material: "Latão", medidas: "Pedra de 6 mm, aro de 2 mm",
  has_variants: true, isGroupShared: false,
};

beforeEach(() => {
  mockSegmento.valor = "joias";
  mockConsolidado.valor = false;
  mockModoDaFicha.valor = "ok";
  mockRecarregar.mockReset();
  mockLeiturasDaFicha.length = 0;
  mockUpdateProduct.mockReset().mockResolvedValue(true);
  mockSave.mockReset().mockResolvedValue({});
  mockGravarFicha.mockReset().mockResolvedValue({ ficha: null });
  (toast.info as jest.Mock).mockReset();
  (toast.error as jest.Mock).mockReset();
});

test("joias: o card Peça abre com a ficha e os textos do mockup", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  const card = tree.root.findByType(SecaoPeca);
  expect(card.props.ficha).toMatchObject({ tipo: "semijoia", banho: "Ouro 18k", peso: "3,2", garantia: "12", eixo: "aro" });
  expect(card.props.material).toBe("Latão");
  // recolhido: só o resumo; os campos aparecem ao abrir
  expect(textoDe(porId(tree, "peca-resumo")[0])).toBe("Semijoia · Latão · Ouro 18k · Zircônia, sintética · Dourado, polido · 3,2 g · Pedra de 6 mm, aro de 2 mm · Solitário · Aurora, verão 26");
  expect(porId(tree, "peca-tipo")).toHaveLength(0);
  abrirPeca(tree);
  const txt = textoDe(card);
  for (const t of ["Peça", "Tipo", "Semijoia", "Material", "Latão", "Prata 925", "Aço inox", "Ouro", "Banho", "Ouro 18k", "Ródio",
    "Prata", "Sem banho", "Pedra", "Cor e acabamento", "Peso", "Dimensões", "Modelo", "Fecho", "Não se aplica a anel", "Coleção"]) {
    expect(txt).toContain(t);
  }
  // garantia do banho, abaixo da grade
  expect(textoDe(tree.root.findByType(BlocoGarantiaDoBanho))).toContain("Prazo desta peça");
  // etiqueta do título = o tipo
  expect(textoDe(porId(tree, "item-form-etiqueta")[0])).toBe("Semijoia");
  // Descrição só com "Como cuidar"
  expect(textoDe(tree.root.findByType(SecaoDescricao))).toContain("Como cuidar");
  tree.unmount();
});

test("grade de aro: 'Grade · numeração do aro', Aro 14 a 18 em ordem, Em falta e Último", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  const est = tree.root.findByType(SecaoEstoque);
  expect(est.props.joia.eixo).toBe("aro");
  expect(est.props.tamanhos).toEqual(["14", "15", "16", "17", "18"]);
  const txt = textoDe(est);
  expect(txt).toContain("Grade · numeração do aro");
  for (const t of ["Aro 14", "Aro 15", "Aro 16", "Aro 17", "Aro 18", "Numeração do aro", "Comprimento", "Tamanho", "Aros"]) {
    expect(txt).toContain(t);
  }
  expect(txt).toContain("5 aros");
  expect(txt).not.toContain("0 cores");
  expect(porId(tree, "selo-linha-falta")).toHaveLength(1);
  expect(porId(tree, "selo-linha-ultimo")).toHaveLength(1);
  // trocar para Comprimento muda os textos e o eixo vai junto no Salvar
  act(() => { botao({ root: est }, "Comprimento").props.onPress(); });
  expect(textoDe(tree.root.findByType(SecaoEstoque))).toContain("Grade · comprimento");
  // o fecho volta a ser editável fora do aro
  abrirPeca(tree);
  expect(porId(tree, "peca-fecho")).not.toHaveLength(0);
  expect(porId(tree, "peca-fecho-desligado")).toHaveLength(0);
  await salvar(tree);
  expect(mockGravarFicha).toHaveBeenCalledTimes(1);
  expect(mockGravarFicha.mock.calls[0][2]).toMatchObject({ eixo: "comprimento", tipo: "semijoia", banho: "Ouro 18k" });
  tree.unmount();
});

test("mexer na peça e salvar: o produto (com o material) e depois a ficha", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  abrirPeca(tree);
  act(() => { botao({ root: tree.root.findByType(SecaoPeca) }, "Prata 925").props.onPress(); });
  act(() => { botao({ root: tree.root.findByType(SecaoPeca) }, "Ródio").props.onPress(); });
  await salvar(tree);
  expect(mockUpdateProduct).toHaveBeenCalledTimes(1);
  expect(mockUpdateProduct.mock.calls[0][0]).toMatchObject({ material: "Prata 925" });
  expect(mockGravarFicha).toHaveBeenCalledTimes(1);
  const [empresa, pid, ficha] = mockGravarFicha.mock.calls[0];
  expect([empresa, pid]).toEqual(["empresa-1", "p-7"]);
  expect(ficha).toMatchObject({ banho: "Ródio", pedra: "Zircônia, sintética", peso: "3,2", garantia: "12" });
  tree.unmount();
});

test("material fora dos chips aparece em 'Outro', com o texto", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={{ ...PRODUTO, material: "Prata 950" }} />);
  abrirPeca(tree);
  const outro = porId(tree, "peca-material-outro")[0];
  expect(outro.props.value).toBe("Prata 950");
  tree.unmount();
});

test("salvar sem mexer na peça: nenhum PUT da ficha", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  await salvar(tree);
  expect(mockUpdateProduct).toHaveBeenCalledTimes(1);
  expect(mockGravarFicha).not.toHaveBeenCalled();
  tree.unmount();
});

test("GET lento: os campos da ficha somem e nada é gravado; Material continua", async () => {
  mockModoDaFicha.valor = "lento";
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  const card = tree.root.findByType(SecaoPeca);
  expect(card.props.estado).toBe("carregando");
  expect(textoDe(porId(tree, "peca-resumo")[0])).toBe("Carregando a ficha da peça…");
  abrirPeca(tree);
  expect(textoDe(card)).toContain("Carregando a ficha da peça…");
  expect(textoDe(card)).toContain("Material");
  expect(textoDe(card)).not.toContain("Banho");
  expect(tree.root.findByType(SecaoEstoque).props.joia).toBeNull();
  act(() => { card.props.onFicha({ ...card.props.ficha, banho: "Ródio" }); });
  await salvar(tree);
  expect(mockGravarFicha).not.toHaveBeenCalled();
  tree.unmount();
});

test("GET com erro: aviso e Tentar de novo relê", async () => {
  mockModoDaFicha.valor = "erro";
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  expect(textoDe(porId(tree, "peca-erro")[0])).toBe("Não deu para abrir a ficha da peça agora. O resto do produto salva normalmente.");
  act(() => { porId(tree, "peca-tentar-de-novo")[0].props.onPress(); });
  expect(mockRecarregar).toHaveBeenCalledTimes(1);
  tree.unmount();
});

test("falha do PUT: toast e o produto continua salvo", async () => {
  mockGravarFicha.mockRejectedValue(new Error(""));
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  abrirPeca(tree);
  act(() => { botao({ root: tree.root.findByType(SecaoPeca) }, "Joia").props.onPress(); });
  await salvar(tree);
  expect(mockUpdateProduct).toHaveBeenCalledTimes(1);
  expect(toast.error).toHaveBeenCalledWith("O produto foi salvo, mas a ficha da peça não. Salve de novo.");
  tree.unmount();
});

test("Imprimir etiquetas: abre com o produto; com alteração sem salvar, pede para salvar", async () => {
  const onImprimir = jest.fn();
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} onImprimirEtiquetas={onImprimir} />);
  act(() => { porId(tree, "peca-imprimir-etiquetas")[0].props.onPress(); });
  expect(onImprimir).toHaveBeenCalledWith("p-7");
  abrirPeca(tree);
  act(() => { botao({ root: tree.root.findByType(SecaoPeca) }, "Joia").props.onPress(); });
  act(() => { porId(tree, "peca-imprimir-etiquetas")[0].props.onPress(); });
  expect(onImprimir).toHaveBeenCalledTimes(1);
  expect(toast.info).toHaveBeenCalledWith("Salve antes de imprimir as etiquetas.");
  tree.unmount();
});

test("'Todas as lojas': sem card, sem garantia e sem leitura", async () => {
  mockConsolidado.valor = true;
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  expect(tree.root.findAllByType(SecaoPeca)).toHaveLength(0);
  expect(tree.root.findAllByType(BlocoGarantiaDoBanho)).toHaveLength(0);
  expect(mockLeiturasDaFicha.some(Boolean)).toBe(false);
  tree.unmount();
});

test("outras frentes: sem card, sem eixo, sem leitura e sem PUT", async () => {
  for (const seg of ["varejo", "perfumaria"]) {
    mockSegmento.valor = seg;
    mockLeiturasDaFicha.length = 0;
    const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
    expect(tree.root.findAllByType(SecaoPeca)).toHaveLength(0);
    expect(tree.root.findByType(SecaoEstoque).props.joia).toBeNull();
    expect(porId(tree, "selo-linha-falta")).toHaveLength(0);
    expect(textoDe(tree.root.findByType(SecaoEstoque))).not.toContain("Aro 14");
    expect(mockLeiturasDaFicha.some(Boolean)).toBe(false);
    await salvar(tree);
    expect(mockGravarFicha).not.toHaveBeenCalled();
    tree.unmount();
  }
});

// ── 29/12/2026: ajustes do QA ────────────────────────────────

const NOVO = { visible: true, onClose: jest.fn() } as any;

test("garantia do banho: em branco é em branco, e só aparece quando a peça tem banho", async () => {
  const tree = await montar(<ItemFormModal {...NOVO} />);
  const garantia = () => porId(tree, "peca-garantia-meses");
  expect(garantia()).toHaveLength(0); // sem banho escolhido
  abrirPeca(tree);
  const peca = () => ({ root: tree.root.findByType(SecaoPeca) });
  act(() => { botao(peca(), "Ouro 18k").props.onPress(); });
  expect(garantia()[0].props.value).toBe("");
  expect(garantia()[0].props.placeholder).toBeUndefined();
  expect(textoDe(porId(tree, "peca-garantia-em-branco")[0])).toBe("Em branco, a peça fica sem prazo de garantia.");
  act(() => { garantia()[0].props.onChangeText("12"); });
  expect(porId(tree, "peca-garantia-em-branco")).toHaveLength(0);
  // ouro maciço: "Sem banho" tira o bloco e o prazo
  act(() => { botao(peca(), "Sem banho").props.onPress(); });
  expect(garantia()).toHaveLength(0);
  expect(tree.root.findByType(SecaoPeca).props.ficha).toMatchObject({ banho: "Sem banho", garantia: "" });
  tree.unmount();
});

test("prazo já gravado sem banho continua à vista", async () => {
  mockRespostaDaFicha.ficha = { ...mockFichaDoServidor, banho: null } as any;
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  expect(porId(tree, "peca-garantia-meses")[0].props.value).toBe("12");
  tree.unmount();
  mockRespostaDaFicha.ficha = mockFichaDoServidor;
});

test("a grade começa no aro, sem atalhos de roupa, e o rodapé diz '3 aros'", async () => {
  const tree = await montar(<ItemFormModal {...NOVO} />);
  act(() => { tree.root.findByType(SecaoEstoque).props.onStockMode("variants"); });
  const est = () => tree.root.findByType(SecaoEstoque);
  expect(est().props.joia.eixo).toBe("aro");
  // Sem aro marcado ainda, o fecho segue livre.
  abrirPeca(tree);
  expect(porId(tree, "peca-fecho-desligado")).toHaveLength(0);
  act(() => { est().props.onTamanhos(["16", "18", "20"]); });
  expect(porId(tree, "peca-fecho-desligado")).not.toHaveLength(0);
  expect(textoDe(tree.root)).toContain("3 aros");
  expect(textoDe(tree.root)).not.toContain("3 aro ");
  // nem no eixo "Tamanho" aparecem P M G e a numeração de roupa
  act(() => { botao({ root: est() }, "Tamanho").props.onPress(); });
  expect(est().props.joia.eixo).toBeNull();
  expect(textoDe(est())).not.toMatch(/P M G|34 a 44/);
  tree.unmount();
});

test("grade gravada em 'Tamanho' continua em 'Tamanho'", async () => {
  mockRespostaDaFicha.ficha = { ...mockFichaDoServidor, grade_eixo: null } as any;
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  act(() => { tree.root.findByType(SecaoEstoque).props.onStockMode("variants"); });
  expect(tree.root.findByType(SecaoEstoque).props.joia.eixo).toBeNull();
  tree.unmount();
  mockRespostaDaFicha.ficha = mockFichaDoServidor;
});

test("tabela da grade: o botão de gerar fica dentro da coluna do código", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  const cab = porId(tree, "grade-cab-codigo")[0];
  expect(textoDe(cab)).toContain("Gerar");
  tree.unmount();
});

test("o preço vem logo depois do nome; a ficha da peça, depois do preço", async () => {
  const tree = await montar(<ItemFormModal visible onClose={jest.fn()} editProduct={PRODUTO} />);
  const txt = JSON.stringify(tree.toJSON());
  const preco = txt.search(/"Preço de venda"|"Preço"/);
  expect(preco).toBeGreaterThan(0);
  expect(preco).toBeLessThan(txt.indexOf('"peca-abrir"'));
  tree.unmount();
});
