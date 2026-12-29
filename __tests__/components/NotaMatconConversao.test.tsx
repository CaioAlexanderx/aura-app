// "Compro por rolo, vendo por metro" na nota do fornecedor: pergunta, preço
// vazio, e o corpo que vai para o servidor (produto novo e produto da loja).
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
const escreverESair = async (t: any, id: string, v: string) => { await escrever(t, id, v); await flush(() => um(t, id).props.onBlur()); };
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

beforeEach(() => {
  mockPdvSettings = { matcon_enabled: true };
  mockProdutos = []; mockFornecedores = []; mockCodigos = {};
  [mockCreate, mockUpdate, mockRegister, mockLote, mockLigar].forEach((m) => m.mockClear());
});

const ROLO = det(1, "MANGUEIRA CRISTAL 1/2 RL C/50M", "RL", 1, "70.00", "70.00");

test("rolo de 50 m por R$ 70, produto NOVO: pergunta, confirma, entra como 50 m a R$ 1,40", async () => {
  const t = await abrir(nota(ROLO));
  const tudo = texto(t.toJSON());
  expect(tudo).toContain("Entrada na loja Loja Teste");
  expect(tudo).toContain("Cada rolo tem 50 metros?");
  expect(tudo).toContain("A nota traz \"C/50M\" no nome.");
  expect(ler(t, "matcon-falta")).toBe("Falta 1 resposta");

  // Sem resposta, nada vai para o servidor.
  await tocar(t, "danfe-importar");
  expect(mockCreate).not.toHaveBeenCalled();

  await tocar(t, "matcon-1-sim");
  expect(ler(t, "matcon-1-resultado")).toBe("Entram 50 m no estoque · custo R$ 1,40 o metro");
  // O preço do metro nasce vazio e trava a entrada.
  expect(um(t, "matcon-1-preco").props.value).toBe("");
  expect(um(t, "matcon-1-preco").props.accessibilityLabel).toBe("Preço de venda do metro R$");
  expect(ler(t, "matcon-falta")).toBe("Falta 1 preço");
  await tocar(t, "danfe-importar");
  expect(mockCreate).not.toHaveBeenCalled();

  await escrever(t, "matcon-1-preco", "290");
  await escrever(t, "matcon-1-minimo", "20");
  expect(ler(t, "matcon-falta")).toBe("Tudo conferido.");
  await tocar(t, "danfe-importar");
  expect(mockCreate).toHaveBeenCalledWith("loja-2", {
    name: "MANGUEIRA CRISTAL 1/2 RL C/50M", price: 2.9, cost_price: 1.4, ncm: "39173300", color: null, category: null,
    stock_qty: 50, unit: "m", min_stock: 20, purchase_unit: "rolo", purchase_factor: 50,
  });
  // A compra vai como está na nota: 1 rolo a R$ 70.
  expect(mockRegister).toHaveBeenCalledWith("loja-2", expect.objectContaining({ items: [{ product_id: "novo", quantity: 1, unit_cost: 70 }] }));
  expect(ler(t, "matcon-entrou-1")).toContain("50 m");
  expect(ler(t, "matcon-proxima")).toContain("Na próxima nota destes produtos");
});

test("a escolha do bipe não aparece, nem promessa de aviso", async () => {
  const t = await abrir(nota(ROLO));
  await tocar(t, "matcon-1-sim");
  const tudo = texto(t.toJSON());
  expect(tudo).not.toContain("Bipar");
  expect(tudo).not.toContain("Avisar");
  expect(tudo).toContain("Estoque mínimo");
});

test("não: vendo a embalagem fechada", async () => {
  const t = await abrir(nota(ROLO));
  await tocar(t, "matcon-1-nao");
  expect(ler(t, "matcon-1-resultado")).toBe("Entra 1 rolo no estoque · custo R$ 70,00 cada.");
  expect(um(t, "matcon-1-preco").props.accessibilityLabel).toBe("Preço de venda de cada rolo R$");
  await escrever(t, "matcon-1-preco", "9900");
  await tocar(t, "danfe-importar");
  const corpo = mockCreate.mock.calls[0][1];
  expect(corpo).toMatchObject({ unit: "rolo", stock_qty: 1, cost_price: 70, price: 99 });
  expect(corpo).not.toHaveProperty("purchase_factor");
});

test("é outro número: falta o número até digitar; a medida troca no toque", async () => {
  const t = await abrir(nota(ROLO));
  await tocar(t, "matcon-1-outro");
  expect(texto(t.toJSON())).toContain("Falta o número");
  expect(ler(t, "matcon-1-resultado")).toBe("Diga quanto vem em cada rolo.");
  await escrever(t, "matcon-1-fator", "33,3");
  expect(ler(t, "matcon-1-resultado")).toBe("Entram 33,3 m no estoque · custo R$ 2,10 o metro");
  await tocar(t, "matcon-1-medida");
  expect(ler(t, "matcon-1-resultado")).toContain("a unidade");
});

test("caixa de 500: três casas, e o total continua o da nota", async () => {
  const t = await abrir(nota(det(1, "PARAFUSO 4,0X40 CX C/500", "CX", 7, "33.3333", "233.33")));
  await tocar(t, "matcon-1-sim");
  expect(ler(t, "matcon-1-resultado")).toBe("Entram 3.500 un no estoque · custo R$ 0,067 a unidade");
  expect(ler(t, "matcon-resumo")).toContain("R$ 233,33");
  expect(um(t, "matcon-total-mudou")).toBeUndefined();
  // Mudou a quantidade: a tela mostra as duas somas.
  await escrever(t, "matcon-1-quantidade", "6");
  expect(ler(t, "matcon-total-mudou")).toContain("na nota R$ 233,33");
});

test("cimento 50 kg não é conversão: pergunta se vende o saco fechado", async () => {
  const t = await abrir(nota(det(1, "CIMENTO CP II 50KG", "SC", 20, "34.50", "690.00")));
  const tudo = texto(t.toJSON());
  expect(tudo).toContain("Você vende o saco fechado?");
  expect(tudo).toContain("O 50 kg da nota parece ser o peso do saco.");
  await tocar(t, "matcon-1-sim");
  expect(ler(t, "matcon-1-resultado")).toBe("Entram 20 sacos no estoque · custo R$ 34,50 cada.");
  await escrever(t, "matcon-1-preco", "4200");
  await tocar(t, "danfe-importar");
  expect(mockCreate.mock.calls[0][1]).toMatchObject({ unit: "sc", stock_qty: 20, cost_price: 34.5 });
});

test("a segunda medida da nota: 160 MT em 2 RL", async () => {
  const t = await abrir(nota(det(1, "CABO FLEX AZUL", "RL", 2, "80.00", "160.00", "<uTrib>MT</uTrib><qTrib>160</qTrib>")));
  const tudo = texto(t.toJSON());
  expect(tudo).toContain("Cada rolo tem 80 metros?");
  expect(tudo).toContain("A nota diz 160 metros em 2 rolos.");
});

test("produto da loja com conversão guardada: entra direto, soma no estoque e não regrava a conversão", async () => {
  mockProdutos = [{ id: "p1", name: "Mangueira 1/2", unit: "m", purchase_unit: "rolo", purchase_factor: "50", stock_qty: "120", price: "3.90", stock_min: "0" }];
  mockFornecedores = [{ id: "forn-1", name: "Distribuidora Teste", cnpj: "11.111.111/0001-11", is_active: true }];
  mockCodigos = { F1: "p1" };
  const t = await abrir(nota(ROLO));
  expect(ler(t, "matcon-1-resultado")).toBe("Entram 50 m no estoque · custo R$ 1,40 o metro · estoque de 120 para 170 m");
  expect(texto(t.toJSON())).toContain("Você vende a R$ 3,90 o metro.");
  await tocar(t, "danfe-importar");
  expect(mockUpdate).toHaveBeenCalledWith("loja-2", "p1", { stock_qty: 170, entrada_da_nota: true, cost_price: 1.4 });
  expect(mockCreate).not.toHaveBeenCalled();
  expect(mockLigar).toHaveBeenCalledWith("loja-2", "forn-1", [{ product_id: "p1", supplier_code: "F1" }], false);
});

test("duas linhas do mesmo produto somam uma na outra", async () => {
  mockProdutos = [{ id: "p1", name: "Cabo", unit: "m", purchase_unit: "rolo", purchase_factor: "100", stock_qty: "10", price: "3" }];
  const t = await abrir(nota(det(1, "CABO", "RL", 1, "100.00", "100.00"), det(2, "CABO", "RL", 2, "100.00", "200.00")));
  await tocar(t, "danfe-importar");
  expect(mockUpdate.mock.calls.map((c) => c[2].stock_qty)).toEqual([110, 310]);
});

test("produto da loja vendido por metro nunca recebe rolo: falta o número, e ele fica guardado", async () => {
  mockProdutos = [{ id: "p1", name: "Cabo", unit: "m", stock_qty: "10", price: "3" }];
  const t = await abrir(nota(det(1, "CABO", "RL", 2, "100.00", "200.00")));
  expect(ler(t, "matcon-falta")).toBe("Falta 1 resposta");
  expect(um(t, "matcon-1-fechar")).toBeUndefined();
  await escrever(t, "matcon-1-fator", "100");
  await tocar(t, "danfe-importar");
  expect(mockUpdate).toHaveBeenCalledWith("loja-2", "p1", { stock_qty: 210, entrada_da_nota: true, cost_price: 1, purchase_unit: "rolo", purchase_factor: 100 });
});

test("nota já em metro num produto com conversão: a compra registrada dá a mesma quantidade no servidor", async () => {
  mockProdutos = [{ id: "p1", name: "Cabo", unit: "m", purchase_unit: "rolo", purchase_factor: "100", stock_qty: "0", price: "3" }];
  const t = await abrir(nota(det(1, "CABO", "MT", 50, "1.00", "50.00")));
  await tocar(t, "danfe-importar");
  expect(mockUpdate.mock.calls[0][2]).toEqual({ stock_qty: 50, entrada_da_nota: true, cost_price: 1 });
  // O servidor multiplica pelo fator guardado (100): 0,5 rolo a R$ 100 = 50 m a R$ 1.
  expect((mockRegister.mock.calls[0] as any)[1].items).toEqual([{ product_id: "p1", quantity: 0.5, unit_cost: 100 }]);
});

test("nome mudado e sem fornecedor cadastrado: não promete a próxima nota", async () => {
  const t = await abrir(nota(ROLO));
  await tocar(t, "matcon-1-sim");
  await escrever(t, "matcon-1-preco", "290");
  await escreverESair(t, "matcon-1-nome", "Mangueira do jardim");
  await tocar(t, "danfe-importar");
  expect(mockCreate.mock.calls[0][1].name).toBe("Mangueira do jardim");
  expect(ler(t, "matcon-proxima")).toBe("A conversão ficou guardada no cadastro de cada produto. Você continua podendo mudar.");
  expect(mockLigar).not.toHaveBeenCalled();
});

test("escrever 'rolo' onde a nota diz UN faz a pergunta aparecer", async () => {
  const t = await abrir(nota(det(1, "FITA VEDA C/25M", "UN", 4, "10.00", "40.00")));
  expect(ler(t, "matcon-falta")).toBe("Falta 1 preço");
  await escreverESair(t, "matcon-1-compra", "Rolo");
  expect(texto(t.toJSON())).toContain("Cada rolo tem 25 metros?");
});

test("lote em produto novo vendido por m², com o controle ligado", async () => {
  mockPdvSettings = { matcon_enabled: true, matcon_lots_enabled: true };
  const t = await abrir(nota(det(1, "PISO 60X60 CX 2,32M2", "CX", 10, "89.90", "899.00")));
  await tocar(t, "matcon-1-sim");
  await escrever(t, "danfe-lote-1", "27B");
  await escrever(t, "matcon-1-preco", "5990");
  await tocar(t, "danfe-importar");
  expect(mockCreate.mock.calls[0][1]).toMatchObject({ unit: "m²", stock_qty: 23.2, cost_price: 38.75, purchase_unit: "cx", purchase_factor: 2.32 });
  expect(mockLote).toHaveBeenCalledWith("loja-2", "novo", { lot_code: "27B", caliber: null, qty: 23.2, source_invoice: "77" });
});

test("item que o servidor recusa aparece pelo nome; os outros entram", async () => {
  mockCreate.mockImplementationOnce(() => Promise.reject(new Error("500")));
  const t = await abrir(nota(det(1, "LIXA", "UN", 5, "2.00", "10.00"), det(2, "TRENA", "UN", 1, "9.00", "9.00")));
  await escrever(t, "matcon-1-preco", "400");
  await escrever(t, "matcon-2-preco", "1900");
  await tocar(t, "danfe-importar");
  expect(texto(t.toJSON())).toContain("Não entrou: LIXA");
  expect(ler(t, "matcon-entrou-2")).toContain("1 unidade");
});

test("margem preenche só o que está sem preço, sobre o custo da medida de venda", async () => {
  const t = await abrir(nota(ROLO, det(2, "TRENA", "UN", 1, "10.00", "10.00")));
  await tocar(t, "matcon-1-sim");
  await escrever(t, "matcon-2-preco", "5000");
  await escrever(t, "matcon-margem", "100");
  await tocar(t, "matcon-aplicar-margem");
  expect(um(t, "matcon-1-preco").props.value).toBe("2,80");
  expect(um(t, "matcon-2-preco").props.value).toBe("50,00");
});

test("fechar no meio pergunta antes de perder as respostas", async () => {
  const fechar = jest.fn();
  const t = await abrir(nota(ROLO), fechar);
  await tocar(t, "matcon-1-sim");
  await tocar(t, "matcon-fechar");
  expect(fechar).not.toHaveBeenCalled();
  await tocar(t, "matcon-sair-sim");
  expect(fechar).toHaveBeenCalledTimes(1);
});

test("loja sem Matcon: a tabela de sempre, sem nada da conversão", async () => {
  mockPdvSettings = { matcon_enabled: false };
  const t = await abrir(nota(ROLO));
  const tudo = texto(t.toJSON());
  expect(tudo).toContain("Revisar produtos da NF-e");
  ["Compro por", "Cada rolo", "Estoque mínimo", "vendo de outro"].forEach((x) => expect(tudo).not.toContain(x));
});
