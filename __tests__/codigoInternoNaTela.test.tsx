// ============================================================
// Código interno do produto novo na nota em XML, na tela (30/12/2026).
// Nota por modelo: o campo, o aviso de repetido, a trava e o corpo enviado.
// Dados inventados.
// ============================================================
import React from "react";
import renderer, { act } from "react-test-renderer";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("expo-secure-store", () => ({ getItemAsync: jest.fn(), setItemAsync: jest.fn(), deleteItemAsync: jest.fn() }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn(), info: jest.fn() } }));
jest.mock("@/components/WebPortal", () => ({ WebPortal: ({ children, active }: any) => (active ? children : null) }));
jest.mock("@/components/ResponsiveSheet", () => ({ ResponsiveSheet: ({ children, visible }: any) => (visible ? children : null) }));
jest.mock("@/services/webPush", () => ({ estadoDoAviso: async () => "inativo", ativarAviso: jest.fn() }));
jest.mock("@/hooks/useAtalhosDoCaixa", () => ({ dialogoAbertoNaTela: () => false }));
let mockPdv: any = {};
jest.mock("@/hooks/usePdvSettings", () => ({ usePdvSettings: () => ({ settings: mockPdv, isLoading: false, error: null, invalidate: jest.fn() }) }));
let mockLote = false;
jest.mock("@/hooks/useLoteValidade", () => ({ useLoteValidade: () => ({ ligado: mockLote }) }));
const mockDarEntrada = jest.fn();
jest.mock("@/services/estoqueEntradasApi", () => ({
  estoqueEntradasApi: { darEntrada: (...a: any[]) => mockDarEntrada(...a), notaJaLancada: jest.fn(), codigosDoFornecedor: jest.fn() },
}));
const mockRequest = jest.fn();
const mockVariants = jest.fn();
jest.mock("@/services/api", () => ({
  request: (...a: any[]) => mockRequest(...a),
  companiesApi: { variants: (...a: any[]) => mockVariants(...a) },
  ApiError: class extends Error {},
}));
jest.mock("@/stores/auth", () => {
  const estado = { company: { id: "c1" }, companies: [], token: "t", isDemo: false, consolidatedView: false };
  const useAuthStore: any = (f?: any) => (f ? f(estado) : estado);
  useAuthStore.getState = () => estado;
  return { useAuthStore };
});
let mockQueries: Record<string, any> = {};
jest.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey, enabled }: any) =>
    enabled === false ? { data: undefined, isLoading: false, isError: false } : (mockQueries[queryKey[0]] || { data: undefined, isLoading: false, isError: false }),
  useQueryClient: () => ({ invalidateQueries: jest.fn() }),
}));
jest.mock("@/services/suppliersApi", () => ({ suppliersApi: { list: jest.fn(), lookupCnpj: jest.fn(), create: jest.fn() } }));
let mockXml = "";
jest.mock("@/components/screens/estoque/chegou/escolherArquivo", () => ({
  ACEITA_NOTA: ".xml", escolherArquivo: jest.fn(async () => ({ name: "nota.xml" })), lerTextoDoArquivo: jest.fn(async () => mockXml),
}));

import { ChegouMercadoriaModal } from "@/components/screens/estoque/chegou/ChegouMercadoriaModal";
import { esquecerServidor } from "@/components/screens/estoque/chegou/modelos/gradeNoServidor";
import { TM } from "@/components/screens/estoque/chegou/modelos/textosModelos";
import { TEXTOS_CODIGO } from "@/utils/codigoInterno";

const PECA = (id: string, name: string, barcode: string) => ({ id, name, barcode, code: "", stock: 4, cost: 5, price: 50, unit: "un", has_variants: false, category: "Roupas" });
type L = [string, number, number];
const xml = (linhas: L[]) => `<?xml version="1.0"?><nfeProc xmlns="http://www.portalfiscal.inf.br/nfe"><NFe><infNFe Id="NFe35261211222333000181550010000004511000004510">
<ide><nNF>451</nNF><dhEmi>2026-12-22T10:20:00-03:00</dhEmi></ide><emit><CNPJ>11222333000181</CNPJ><xNome>Malharia Girassol</xNome></emit>
${linhas.map(([d, q, c], i) => `<det nItem="${i + 1}"><prod><cProd>G${i + 1}</cProd><cEAN>${7890000000100 + i}</cEAN><xProd>${d}</xProd><NCM>61091000</NCM><qCom>${q}</qCom><vUnCom>${c}</vUnCom><vProd>${q * c}</vProd></prod></det>`).join("")}
<total><ICMSTot><vProd>${linhas.reduce((s, [, q, c]) => s + q * c, 0)}</vProd></ICMSTot></total></infNFe></NFe></nfeProc>`;
const BLUSA: L[] = [["BLUSA CANELADA AZUL P", 2, 10], ["BLUSA CANELADA AZUL M", 2, 10], ["BLUSA CANELADA PRETO P", 2, 10], ["SACOLA KRAFT", 5, 2]];
const GIRASSOL = { id: "f-1", company_id: "c1", name: "Malharia Girassol", cnpj: "11222333000181", is_active: true, product_count: 0 };

const porId = (tree: any, id: string): any[] => tree.root.findAll((n: any) => n.props && n.props.testID === id, { deep: false });
const tem = (tree: any, id: string) => porId(tree, id).length > 0;
const texto = (tree: any) => JSON.stringify(tree.toJSON());
const espera = () => act(async () => { await new Promise((x) => setTimeout(x, 5)); });
async function tocar(tree: any, id: string) {
  const no = tree.root.findAll((n: any) => n.props && n.props.testID === id && typeof n.props.onPress === "function")[0];
  if (!no) throw new Error("não achei " + id);
  await act(async () => { no.props.onPress(); });
  await espera();
}
async function escrever(tree: any, id: string, v: string) {
  const acha = () => tree.root.findAll((n: any) => n.props && n.props.testID === id && n.props.onChangeText)[0];
  if (!acha()) throw new Error("não achei o campo " + id);
  await act(async () => { acha().props.onChangeText(v); });
  await act(async () => { acha().props.onBlur?.(); });
  await espera();
}
const valor = (tree: any, id: string) => tree.root.findAll((n: any) => n.props && n.props.testID === id && n.props.onChangeText)[0].props.value;
async function abrir(linhas: L[] = BLUSA, props: Record<string, unknown> = {}) {
  mockXml = xml(linhas);
  let tree: any;
  await act(async () => { tree = renderer.create(<ChegouMercadoriaModal visible companyId="c1" lojaNome="Centro" products={[]} semCusto={false} onClose={jest.fn()} {...props} />); });
  await espera();
  await tocar(tree, "chegou-cartao-nota-botao");
  await tocar(tree, "chegou-continuar");
  await espera();
  return tree;
}
const FEITO = { receipt: { id: "r" }, supplier: { id: "f-1", name: "Malharia Girassol" }, lines: [{ index: 0, product_id: "n1", quantity: 6, created: true }, { index: 1, product_id: "n2", quantity: 5, created: true }], totals: { total_cost: 70 } };
const idDo = (tree: any, nome: string) => {
  const n = tree.root.findAll((x: any) => x.props && /^modelo-.*-nome$/.test(x.props.testID || "") && x.props.onChangeText && x.props.value === nome)[0];
  if (!n) throw new Error("sem o modelo " + nome);
  return n.props.testID.replace(/^modelo-|-nome$/g, "");
};

beforeEach(() => {
  mockQueries = { suppliers: { data: { suppliers: [GIRASSOL] }, isLoading: false }, "supplier-codes": { data: { map: {} }, isLoading: false } };
  mockPdv = {};
  mockLote = false;
  mockDarEntrada.mockReset().mockResolvedValue(FEITO);
  mockVariants.mockReset();
  mockRequest.mockReset().mockResolvedValue({ regras: null });
  esquecerServidor();
  (global as any).innerWidth = 1280;
});

test("o código interno do produto novo vai no corpo; repetido na loja, a entrada trava", async () => {
  const LOJA = [PECA("x1", "Blusa antiga", "7899999999999")].map((p) => ({ ...p, code: "BL-01" }));
  const tree = await abrir(BLUSA, { products: LOJA });
  const blusa = idDo(tree, "Blusa canelada"), sacola = idDo(tree, "SACOLA KRAFT");
  await escrever(tree, "modelo-" + blusa + "-preco", "2990");
  await escrever(tree, "modelo-" + sacola + "-preco", "500");
  expect(texto(tree)).toContain(TM.tudoConferido);

  // O campo existe no produto novo, nasce vazio e é opcional.
  expect(valor(tree, "modelo-" + blusa + "-codigo-interno")).toBe("");
  await escrever(tree, "modelo-" + blusa + "-codigo-interno", "bl-01");
  expect(valor(tree, "modelo-" + blusa + "-codigo-interno")).toBe("bl-01");
  expect(texto(tree)).toContain(TM.mudou.codigoInterno);
  expect(texto(tree)).toContain(JSON.stringify(TEXTOS_CODIGO.jaNaLoja("bl-01", "Blusa antiga")).slice(1, -1));
  expect(texto(tree)).toContain(TEXTOS_CODIGO.trava(1));
  await tocar(tree, "chegou-dar-entrada");
  expect(mockDarEntrada).not.toHaveBeenCalled();

  await escrever(tree, "modelo-" + blusa + "-codigo-interno", "BL-02");
  expect(texto(tree)).not.toContain(TEXTOS_CODIGO.trava(1));
  await tocar(tree, "chegou-dar-entrada");
  const [, corpo] = mockDarEntrada.mock.calls[0];
  expect(corpo.items[0]).toMatchObject({ new_product: { name: "Blusa canelada", price: 29.9, sku: "BL-02" } });
  // O código do fornecedor (G1, G2...) continua à parte.
  expect(corpo.items[0].new_variants[0]).toMatchObject({ supplier_code: "G1" });
  expect(corpo.items[0].new_product).not.toHaveProperty("supplier_code");
});

test("o mesmo código em dois produtos novos da nota trava; apagar destrava", async () => {
  const tree = await abrir([["BLUSA CANELADA AZUL P", 2, 10], ["BLUSA CANELADA AZUL M", 2, 10], ["CALCA JEANS AZUL 38", 2, 30], ["CALCA JEANS AZUL 40", 2, 30], ["SACOLA KRAFT", 5, 2]]);
  const blusa = idDo(tree, "Blusa canelada"), calca = idDo(tree, "Calça jeans");
  for (const id of [blusa, calca, idDo(tree, "SACOLA KRAFT")]) await escrever(tree, "modelo-" + id + "-preco", "5000");
  for (const id of [blusa, calca]) if (!tem(tree, "modelo-" + id + "-codigo-interno")) await tocar(tree, "modelo-" + id + "-abrir");
  await escrever(tree, "modelo-" + blusa + "-codigo-interno", "AZ-1");
  await escrever(tree, "modelo-" + calca + "-codigo-interno", "az-1");
  expect(texto(tree)).toContain(TEXTOS_CODIGO.trava(2));
  await tocar(tree, "chegou-dar-entrada");
  expect(mockDarEntrada).not.toHaveBeenCalled();
  await escrever(tree, "modelo-" + calca + "-codigo-interno", "");
  expect(texto(tree)).not.toContain(TEXTOS_CODIGO.trava(1));
  await tocar(tree, "chegou-dar-entrada");
  const [, corpo] = mockDarEntrada.mock.calls[0];
  const novos = corpo.items.filter((i: any) => i.new_product).map((i: any) => i.new_product.sku ?? null);
  expect(novos.filter(Boolean)).toEqual(["AZ-1"]);
});
