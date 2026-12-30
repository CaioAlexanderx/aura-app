// ============================================================
// "Chegou mercadoria": a nota em XML por modelo, na tela (28/12/2026).
// Do arquivo ao Pronto: resumo, edição no lugar, desfazer, corpo enviado,
// recusa na célula, servidor antigo, sem custo, lote, celular e nota grande.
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
import { PassoModelos } from "@/components/screens/estoque/chegou/modelos/PassoModelos";
import { esquecerServidor } from "@/components/screens/estoque/chegou/modelos/gradeNoServidor";
import { TM } from "@/components/screens/estoque/chegou/modelos/textosModelos";
import { conferenciaDeExemplo } from "./fixtures/conferenciaPorModelo";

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
  const el = (p: any = {}) => <ChegouMercadoriaModal visible companyId="c1" lojaNome="Centro" products={[]} semCusto={false} onClose={jest.fn()} {...props} {...p} />;
  await act(async () => { tree = renderer.create(el()); });
  await espera();
  await tocar(tree, "chegou-cartao-nota-botao");
  await tocar(tree, "chegou-continuar");
  await espera();
  return { tree, el };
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

describe("da nota ao Pronto", () => {
  test("junta em modelos, cobra o preço, manda a grade e guarda o jeito do fornecedor", async () => {
    const onVerNovos = jest.fn();
    const { tree } = await abrir(BLUSA, { onVerNovos });
    expect(tem(tree, "chegou-passo-3")).toBe(false);
    expect(texto(tree)).toContain(TM.resumoTitulo(4, 3, 1));
    expect(texto(tree)).toContain(TM.totalBate("70,00"));
    expect(texto(tree)).toContain(TM.faltam(0, 2));
    await tocar(tree, "chegou-dar-entrada");
    expect(mockDarEntrada).not.toHaveBeenCalled();

    const blusa = idDo(tree, "Blusa canelada"), sacola = idDo(tree, "SACOLA KRAFT");
    await escrever(tree, "modelo-" + blusa + "-preco", "2990");
    expect(valor(tree, "modelo-" + blusa + "-preco")).toBe("29,90");
    expect(texto(tree)).toContain(TM.mudou.preco);
    await escrever(tree, "modelo-" + sacola + "-preco", "500");
    expect(texto(tree)).toContain(TM.tudoConferido);
    await tocar(tree, "chegou-dar-entrada");

    const [loja, corpo] = mockDarEntrada.mock.calls[0];
    expect(loja).toBe("c1");
    expect(corpo).toMatchObject({ origin: "nota", supplier_id: "f-1", invoice_number: "451", update_cost: true });
    expect(corpo.idempotency_key).toBeTruthy();
    expect(corpo.items).toHaveLength(2);
    expect(corpo.items[0]).toMatchObject({ new_product: { name: "Blusa canelada", price: 29.9 } });
    expect(corpo.items[0].new_variants.map((v: any) => [v.color_name, v.size, v.quantity, v.unit_cost])).toEqual([["Azul", "P", 2, 10], ["Azul", "M", 2, 10], ["Preto", "P", 2, 10]]);

    const t = texto(tree);
    expect(t).toContain(TM.prontoTitulo);
    expect(t).toContain(TM.prontoNovos(1));
    expect(t).toContain(TM.prontoSemGrade(1));
    const put = mockRequest.mock.calls.find((c) => c[1] && c[1].method === "PUT")!;
    expect(put[0]).toContain("/products/supplier-reading");
    expect(put[1].body).toMatchObject({ cnpj: "11222333000181", supplier_id: "f-1" });
    await tocar(tree, "chegou-ver-novos");
    expect(onVerNovos).toHaveBeenCalledWith(["n1", "n2"]);
  });

  test("tudo muda no lugar e se desfaz no rodapé; voltar e avançar guarda o que mudou", async () => {
    const { tree } = await abrir();
    const b = idDo(tree, "Blusa canelada");
    await escrever(tree, "modelo-" + b + "-nome", "Blusa canelada premium");
    expect(valor(tree, "modelo-" + b + "-nome")).toBe("Blusa canelada premium");
    await tocar(tree, "modelos-desfazer");
    expect(valor(tree, "modelo-" + b + "-nome")).toBe("Blusa canelada");
    expect(tem(tree, "modelos-desfazer")).toBe(false);
    await escrever(tree, "modelo-" + b + "-tamanho-M", "G");
    expect(tem(tree, "modelo-" + b + "-tamanho-G")).toBe(true);
    await tocar(tree, "modelo-" + b + "-mais-cor");
    await escrever(tree, "modelo-" + b + "-novo-cor", "Verde");
    expect(texto(tree)).toContain(TM.mudou.maisCor("Verde"));
    await tocar(tree, "chegou-voltar");
    await tocar(tree, "chegou-continuar");
    expect(tem(tree, "modelo-" + b + "-tamanho-G")).toBe(true);
  });

  test("produtos recarregados não apagam o que a pessoa mudou", async () => {
    const { tree, el } = await abrir();
    const b = idDo(tree, "Blusa canelada");
    await escrever(tree, "modelo-" + b + "-preco", "2990");
    await act(async () => { tree.update(el({ products: [{ id: "x", name: "Outro", stock: 1 }] })); });
    await espera();
    expect(valor(tree, "modelo-" + b + "-preco")).toBe("29,90");
  });
});

describe("recusas", () => {
  async function comPreco(linhas: L[] = BLUSA.slice(0, 3), props = {}) {
    const r = await abrir(linhas, props);
    const b = idDo(r.tree, "Blusa canelada");
    await escrever(r.tree, "modelo-" + b + "-preco", "2990");
    return { ...r, b };
  }
  test("o erro cai na célula, nada se perde, e mexer nela o apaga", async () => {
    mockDarEntrada.mockRejectedValueOnce({ status: 400, data: { code: "LINHAS_COM_ERRO", lines: [{ index: 0, new_variant: 1, error: "Este código de barras já é de outro produto." }] } });
    const { tree, b } = await comPreco();
    await tocar(tree, "chegou-dar-entrada");
    expect(texto(tree)).toContain(TM.erroModelos);
    expect(texto(tree)).toContain(TM.oErroEm("Azul · M", "Este código de barras já é de outro produto."));
    expect(valor(tree, "modelo-" + b + "-preco")).toBe("29,90");
    expect(mockRequest.mock.calls.some((c) => c[1] && c[1].method === "PUT")).toBe(false);
    const celula = tree.root.findAll((n: any) => n.props && n.props.rotulo === TM.quantidadeDe("Azul · M") && n.props.testID)[0].props.testID;
    await escrever(tree, celula, "3");
    expect(tem(tree, "modelos-recado")).toBe(false);
    const chave = mockDarEntrada.mock.calls[0][1].idempotency_key;
    await tocar(tree, "chegou-dar-entrada");
    expect(mockDarEntrada.mock.calls[1][1].idempotency_key).toBe(chave);
  });

  test("servidor antigo: nada é enviado, a frase explica e as mudanças ficam", async () => {
    mockRequest.mockRejectedValue({ status: 404 });
    const { tree, b } = await comPreco();
    await tocar(tree, "chegou-dar-entrada");
    expect(mockDarEntrada).not.toHaveBeenCalled();
    expect(texto(tree)).toContain("Nada foi gravado e o que você mudou continua aqui");
    expect(valor(tree, "modelo-" + b + "-preco")).toBe("29,90");
    // Sem agrupar não precisa da grade: entra.
    await tocar(tree, "modelos-agrupar-tudo");
    await tocar(tree, "chegou-dar-entrada");
    expect(mockDarEntrada.mock.calls[0][1].items).toHaveLength(3);
    expect(mockDarEntrada.mock.calls[0][1].items[0].new_variants).toBeUndefined();
  });

  test("servidor antigo que só recusa na entrada é reconhecido", async () => {
    mockRequest.mockRejectedValue({ status: 0 }); // a pergunta não teve resposta (rede)
    mockDarEntrada.mockRejectedValueOnce({ status: 400, data: { code: "LINHAS_COM_ERRO", lines: [{ index: 0, error: "Informe a quantidade que chegou" }] } });
    const { tree } = await comPreco();
    await tocar(tree, "chegou-dar-entrada");
    expect(texto(tree)).toContain("Nada foi gravado e o que você mudou continua aqui");
  });
});

describe("produto que já está na loja", () => {
  const PRODUTO = { id: "p-blusa", name: "Blusa canelada", stock: 6, cost: 9, price: 30, unit: "un", has_variants: true, variant_barcodes: [] };
  const LINHAS: L[] = [["BLUSA CANELADA AZUL P", 2, 10], ["BLUSA CANELADA AZUL M", 2, 10]];
  const codigos = { data: { map: { G1: "p-blusa", G2: "p-blusa" } }, isLoading: false };
  const VARIANTES = [{ id: "v-p", attributes: [{ attribute: "Cor", value: "Azul" }, { attribute: "Tamanho", value: "P" }], stock_qty: 3, is_active: true }];

  test("busca a grade; sem ela, 'Tentar de novo'", async () => {
    mockQueries["supplier-codes"] = codigos;
    mockVariants.mockRejectedValueOnce(new Error("rede")).mockResolvedValue({ variants: VARIANTES });
    const { tree } = await abrir(LINHAS, { products: [PRODUTO] });
    expect(texto(tree)).toContain(TM.gradeNaoVeio);
    await tocar(tree, "modelos-tentar");
    expect(texto(tree)).toContain(TM.jaNaLoja);
    expect(texto(tree)).toContain("Usar o custo médio");
  });
});

describe("só é campo o que a entrada grava", () => {
  const campo = (tree: any, id: string) => tree.root.findAll((n: any) => n.props && n.props.testID === id && n.props.onChangeText).length > 0;

  test("produtos soltos da loja: nome, cor, tamanho e código só para ler; quantidade e preço vão no corpo", async () => {
    const soltos = [PECA("s-p", "Blusa canelada azul P", "7890000000100"), PECA("s-m", "Blusa canelada azul M", "7890000000101")];
    const { tree } = await abrir([["BLUSA CANELADA AZUL P", 2, 10], ["BLUSA CANELADA AZUL M", 2, 10]], { products: soltos });
    const id = tree.root.findAll((n: any) => /^modelo-.*-nome-lido$/.test((n.props && n.props.testID) || ""))[0].props.testID.replace(/^modelo-|-nome-lido$/g, "");
    if (!tem(tree, "modelo-" + id + "-corpo")) await tocar(tree, "modelo-" + id + "-abrir");
    expect(texto(tree)).toContain(TM.mudaNosSoltos);
    for (const x of ["-nome", "-mais-cor", "-mais-tamanho", "-tamanho-P", "-categoria"]) expect(tem(tree, "modelo-" + id + x)).toBe(false);
    await tocar(tree, "modelo-" + id + "-modo-barras");
    const cod = tree.root.findAll((n: any) => /^celula-.*-barras$/.test((n.props && n.props.testID) || ""))[0].props.testID;
    expect(campo(tree, cod)).toBe(false);
    await escrever(tree, "modelo-" + id + "-preco", "5500");
    await tocar(tree, "chegou-dar-entrada");
    const itens = mockDarEntrada.mock.calls[0][1].items;
    expect(itens.map((x: any) => [x.product_id, x.quantity, x.product_changes.price])).toEqual([["s-p", 2, 55], ["s-m", 2, 55]]);
  });

  test("sem agrupar: cor e tamanho só para ler; o código continua editável", async () => {
    const { tree } = await abrir(BLUSA.slice(0, 3));
    const b = idDo(tree, "Blusa canelada");
    await tocar(tree, "modelo-" + b + "-acao-nao-agrupar");
    expect(texto(tree)).toContain(TM.mudaSemAgrupar);
    expect(tem(tree, "modelo-" + b + "-mais-cor")).toBe(false);
    expect(campo(tree, "modelo-" + b + "-tamanho-P")).toBe(false);
  });

  test("item único que já é da loja: o código de barras é só leitura e não há categoria", async () => {
    const { tree } = await abrir([["SACOLA KRAFT", 5, 2]], { products: [PECA("p-sacola", "Sacola kraft", "7890000000100")] });
    const id = idDo(tree, "Sacola kraft");
    await tocar(tree, "modelo-" + id + "-mais");
    expect(campo(tree, "modelo-" + id + "-barras")).toBe(false);
    expect(tem(tree, "modelo-" + id + "-categoria")).toBe(false);
    await escrever(tree, "modelo-" + id + "-nome", "Sacola kraft grande");
    await tocar(tree, "chegou-dar-entrada");
    expect(mockDarEntrada.mock.calls[0][1].items[0].product_changes).toEqual({ name: "Sacola kraft grande" });
  });

  test("a recusa do modelo inteiro aparece no cartão dele", async () => {
    const frase = "Este produto tem 4 em estoque sem cor e tamanho. Separe por cor e tamanho no cadastro antes de dar esta entrada.";
    mockDarEntrada.mockRejectedValueOnce({ status: 400, data: { code: "LINHAS_COM_ERRO", lines: [{ index: 0, product_id: "p", error: frase }] } });
    const { tree } = await abrir(BLUSA.slice(0, 3));
    const b = idDo(tree, "Blusa canelada");
    await escrever(tree, "modelo-" + b + "-preco", "2990");
    await tocar(tree, "chegou-dar-entrada");
    const erro = porId(tree, "modelo-" + b)[0].findAll((n: any) => n.props && n.props.testID === "modelo-" + b + "-erro")[0];
    expect(erro.findAll((n: any) => n.props && n.props.children === frase).length).toBeGreaterThan(0);
  });

  test("cor repetida responde em vez de parecer que o toque falhou", async () => {
    const { tree } = await abrir(BLUSA.slice(0, 3));
    const b = idDo(tree, "Blusa canelada");
    await tocar(tree, "modelo-" + b + "-mais-cor");
    await escrever(tree, "modelo-" + b + "-novo-cor", "azul");
    expect(texto(tree)).toContain(TM.jaTemEste("azul"));
  });

  test("ligar só oferece o que o modelo pode receber", async () => {
    const { tree } = await abrir(BLUSA.slice(0, 3), { products: [PECA("p-simples", "Meia lisa", "111")] });
    const b = idDo(tree, "Blusa canelada");
    await tocar(tree, "modelo-" + b + "-acao-ligar");
    await escrever(tree, "modelo-" + b + "-ligar-busca", "meia");
    expect(tem(tree, "modelo-" + b + "-ligar-p-simples")).toBe(false);
    expect(texto(tree)).toContain(TM.ligarNenhumServe);
  });
});

describe("qual cor e tamanho chegou?", () => {
  // Só a primeira linha não diz qual chegou; a segunda entra sem depender dela.
  const vestido = async (qtd = 6, cores = ["Azul"], tamanhos = ["P", "M"], mais: Record<string, unknown> = {}) => {
    mockQueries["supplier-codes"] = { data: { map: { G1: "p-g" } }, isLoading: false };
    mockVariants.mockResolvedValue({
      variants: cores.flatMap((c) => tamanhos.map((x) => ({ id: "v" + c + x, attributes: [{ attribute: "Cor", value: c }, { attribute: "Tamanho", value: x }], stock_qty: 3, is_active: true }))),
    });
    const { tree } = await abrir([["VESTIDO LONGO", qtd, 10], ["SACOLA KRAFT", 5, 2]], { products: [{ ...PECA("p-g", "Vestido longo", ""), has_variants: true }], ...mais });
    if ((global as any).innerWidth < 640) return { tree, id: "g:p-g" };
    await escrever(tree, "modelo-" + idDo(tree, "SACOLA KRAFT") + "-preco", "500");
    return { tree, id: idDo(tree, "Vestido longo") };
  };
  const corpo = () => mockDarEntrada.mock.calls[0][1];
  const rodape = (tree: any) => JSON.stringify(porId(tree, "chegou-rodape-info").map((n) => n.props.children));

  test("sem resposta: não trava, o resto entra, e o que ficou não conta no Pronto", async () => {
    const { tree, id } = await vestido();
    expect(texto(tree)).toContain("Qual cor e tamanho chegou?");
    expect(tem(tree, "modelo-" + id + "-ver-todas")).toBe(false);
    expect(tem(tree, "modelos-esperam")).toBe(true);
    expect(rodape(tree)).toContain(TM.esperandoCurto(1));
    await tocar(tree, "chegou-dar-entrada");
    expect(corpo().items).toHaveLength(1);
    expect(JSON.stringify(corpo())).not.toContain("p-g");
    expect(texto(tree)).toContain(TM.prontoFora(1));
    expect(texto(tree)).not.toContain("Vestido longo");
  });

  test("um toque na pílula responde, e 'Mudar' traz a pergunta de volta", async () => {
    const { tree, id } = await vestido();
    await tocar(tree, "modelo-" + id + "-responde-vAzulM");
    expect(tem(tree, "modelo-" + id + "-qual")).toBe(false);
    expect(tem(tree, "modelos-esperam")).toBe(false);
    await tocar(tree, "modelo-" + id + "-mudar-variante");
    expect(tem(tree, "modelo-" + id + "-qual")).toBe(true);
    await tocar(tree, "modelo-" + id + "-responde-vAzulM");
    await tocar(tree, "chegou-dar-entrada");
    expect(JSON.stringify(corpo())).toContain("vAzulM");
  });

  test("mais de 8: as 8 primeiras e 'Ver todas', que abre a grade para escolher", async () => {
    const { tree, id } = await vestido(1, ["Azul", "Rosa"], ["PP", "P", "M", "G", "GG"]);
    const pilulas = tree.root.findAll((n: any) => /-responde-v(Azul|Rosa)/.test((n.props && n.props.testID) || "")).map((n: any) => n.props.testID);
    expect(new Set(pilulas).size).toBe(8);
    expect(texto(tree)).toContain(TM.verTodas(10));
    expect(tem(tree, "modelo-" + id + "-responde-varios")).toBe(false); // veio 1 peça só
    await tocar(tree, "modelo-" + id + "-ver-todas");
    await tocar(tree, "modelo-" + id + "-todas-vRosaGG");
    expect(tem(tree, "modelo-" + id + "-qual")).toBe(false);
    await tocar(tree, "chegou-dar-entrada");
    expect(JSON.stringify(corpo())).toContain("vRosaGG");
  });

  test("'Outra cor ou tamanho': diz a cor da loja e o tamanho novo", async () => {
    const { tree, id } = await vestido();
    await tocar(tree, "modelo-" + id + "-responde-nova");
    expect(tem(tree, "modelo-" + id + "-outra")).toBe(true);
    await tocar(tree, "modelo-" + id + "-outra-cor-Azul");
    expect(texto(tree)).toContain("Falta o tamanho");
    expect(rodape(tree)).toContain(TM.esperandoCurto(1));
    await escrever(tree, "modelo-" + id + "-outra-tamanho", "GG");
    expect(tem(tree, "modelo-" + id + "-outra")).toBe(false);
    expect(tem(tree, "modelo-" + id + "-grade")).toBe(true);
    await tocar(tree, "chegou-dar-entrada");
    expect(JSON.stringify(corpo())).toContain("GG");
  });

  test("'Chegou mais de um': divide na grade, mostra o que falta e nunca passa da nota", async () => {
    const { tree, id } = await vestido();
    await tocar(tree, "modelo-" + id + "-responde-varios");
    const celula = (t: string) => "celula-" + id + "-c:azul-" + t;
    await escrever(tree, celula("P"), "2");
    expect(texto(tree)).toContain("Faltam 4 de 6");
    expect(tem(tree, "modelos-esperam")).toBe(true);
    await escrever(tree, celula("M"), "9");
    expect(valor(tree, celula("M"))).toBe("4");
    expect(texto(tree)).toContain(TM.soTrouxe(6, "6"));
    expect(tem(tree, "modelo-" + id + "-faltam")).toBe(false);
    expect(tem(tree, "modelos-esperam")).toBe(false);
    await tocar(tree, "chegou-dar-entrada");
    const linha = corpo().items.find((l: any) => l.product_id === "p-g");
    expect(JSON.stringify(linha)).toContain("vAzulP");
    expect(JSON.stringify(linha)).toContain("vAzulM");
  });

  test("no celular, 'Chegou mais de um' abre a tela do modelo na grade", async () => {
    (global as any).innerWidth = 390;
    const { tree, id } = await vestido();
    await tocar(tree, "modelo-" + id + "-responde-varios");
    expect(tem(tree, "modelo-" + id + "-tela")).toBe(true);
    expect(texto(tree)).toContain("Faltam 6 de 6");
  });
});

describe("2 e 2T na mesma nota", () => {
  test("pergunta uma vez, trava até responder e mostra a resposta com 'Mudar'", async () => {
    const { tree } = await abrir([["CONJUNTO MOLETOM AZUL 1", 1, 20], ["CONJUNTO MOLETOM AZUL 2", 1, 20], ["CONJUNTO MOLETOM ROSA 1", 1, 20], ["CONJUNTO MOLETOM ROSA 2T", 1, 20]]);
    const id = idDo(tree, "Conjunto moletom");
    expect(texto(tree)).toContain("O tamanho 2 e o 2T da nota são o mesmo tamanho?");
    await escrever(tree, "modelo-" + id + "-preco", "5000");
    await tocar(tree, "chegou-dar-entrada");
    expect(mockDarEntrada).not.toHaveBeenCalled();
    await tocar(tree, "modelo-" + id + "-responde-mesmo");
    expect(texto(tree)).toContain("O 2 da nota entra como 2T.");
    expect(tem(tree, "modelo-" + id + "-mudar-tamanho_nota:2:2T")).toBe(true);
    await tocar(tree, "chegou-dar-entrada");
    expect(mockDarEntrada).toHaveBeenCalledTimes(1);
  });
});

describe("sem custo, lote e celular", () => {
  test("quem não vê custo não vê custo, margem nem total, e o corpo vai sem custo", async () => {
    const { tree } = await abrir(BLUSA.slice(0, 3), { semCusto: true });
    const t = texto(tree);
    for (const x of [TM.tileTotal, TM.custoLinha, TM.margemTitulo, "O total bate", "R$ 10,00", "10,00"]) expect(t).not.toContain(x);
    expect(t).toContain(TM.tudoMudaSemCusto);
    await escrever(tree, "modelo-" + idDo(tree, "Blusa canelada") + "-preco", "2990");
    expect(texto(tree)).not.toContain("sobre o custo");
    await tocar(tree, "chegou-dar-entrada");
    expect(JSON.stringify(mockDarEntrada.mock.calls[0][1])).not.toContain("unit_cost");
  });

  test("lote e validade por célula; validade errada trava", async () => {
    mockLote = true;
    const { tree } = await abrir(BLUSA.slice(0, 3));
    const b = idDo(tree, "Blusa canelada");
    await escrever(tree, "modelo-" + b + "-preco", "2990");
    await tocar(tree, "modelo-" + b + "-modo-lote");
    const val = tree.root.findAll((n: any) => n.props && /^celula-.*-validade$/.test(n.props.testID || "") && n.props.onChangeText)[0].props.testID;
    await escrever(tree, val, "99/2027");
    expect(texto(tree)).toContain(TM.loteErrado("Blusa canelada"));
    await tocar(tree, "chegou-dar-entrada");
    expect(mockDarEntrada).not.toHaveBeenCalled();
    await escrever(tree, val, "10/2027");
    await tocar(tree, "chegou-dar-entrada");
    expect(JSON.stringify(mockDarEntrada.mock.calls[0][1])).toContain("2027-10-31");
  });

  test("celular: lista, modelo em tela própria e volta", async () => {
    (global as any).innerWidth = 390;
    const { tree } = await abrir();
    expect(tem(tree, "modelos-resumo")).toBe(true);
    const id = porId(tree, "modelos")[0].findAll((n: any) => /^modelo-.*-abrir$/.test(n.props.testID || ""))[0].props.testID.replace(/^modelo-|-abrir$/g, "");
    await tocar(tree, "modelo-" + id + "-abrir");
    expect(tem(tree, "modelo-" + id + "-tela")).toBe(true);
    await tocar(tree, "modelo-" + id + "-ajustar");
    expect(texto(tree)).toContain(TM.ajustarTituloCelular);
    await tocar(tree, "modelo-" + id + "-ler-cancelar");
    await tocar(tree, "modelos-voltar-para-nota");
    expect(tem(tree, "modelo-" + id + "-tela")).toBe(false);
  });
});

describe("cartões e painéis (exemplo)", () => {
  const montar = async (conf = conferenciaDeExemplo(), mais: any = {}) => {
    const aoMudar = jest.fn();
    let tree: any;
    await act(async () => {
      tree = renderer.create(
        <PassoModelos conf={conf} falhou={false} aoTentar={jest.fn()} estreito={false} semCusto={false} comLote={false} nota={{ numero: "451", emitidaEm: "2026-12-22" }}
          fornecedor="Malharia Girassol" guardaOJeito produtos={[]} erros={[]} aoMudar={aoMudar} {...mais} />,
      );
    });
    return { tree, aoMudar };
  };

  test("mínimo definido: convida a ligar os avisos; sem mínimo, não", async () => {
    window.localStorage.clear();
    const conf = conferenciaDeExemplo();
    const com = (minimo: number | null) => ({ ...conf, modelos: conf.modelos.map((m, i) => ({ ...m, minimo: i ? null : minimo, celulas: m.celulas.map((c) => ({ ...c, minimo: null })) })) });
    const sem = await montar(com(null), { companyId: "c1" });
    expect(porId(sem.tree, "convite-do-minimo")).toHaveLength(0);
    const { tree } = await montar(com(3), { companyId: "c1" });
    expect(texto(tree)).toContain("A Aura avisa no celular quando um tamanho chegar ao mínimo.");
    await tocar(tree, "convite-do-minimo-nao");
    expect(porId(tree, "convite-do-minimo")).toHaveLength(0);
    window.localStorage.clear();
  });

  test("pergunta em um toque", async () => {
    const { tree, aoMudar } = await montar();
    await tocar(tree, "modelo-conjunto-responde-mesmo");
    expect(aoMudar).toHaveBeenCalledWith({ tipo: "responder", modeloId: "conjunto", perguntaId: "tamanho:2", resposta: "mesmo" });
  });

  test("ajustar a leitura, separar, juntar e deixar de fora mandam a ação certa", async () => {
    const { tree, aoMudar } = await montar();
    await tocar(tree, "modelo-regata-ajustar");
    await tocar(tree, "modelo-regata-pedaco-2");
    await tocar(tree, "modelo-regata-papel-cor");
    await tocar(tree, "modelo-regata-ler-ok");
    expect(aoMudar.mock.calls[0][0]).toMatchObject({ tipo: "ajustarLeitura", modeloId: "regata" });
    expect(aoMudar.mock.calls[0][0].leitura[2]).toEqual({ texto: "AB2611", papel: "cor" });
    await tocar(tree, "modelo-regata-acao-separar");
    await tocar(tree, "modelo-regata-sai-G");
    await tocar(tree, "modelo-regata-sai-P");
    await tocar(tree, "modelo-regata-separar-ok");
    expect(aoMudar).toHaveBeenLastCalledWith({ tipo: "separar", modeloId: "regata", tamanhos: ["P", "G"] });
    await tocar(tree, "modelo-regata-acao-juntar");
    await tocar(tree, "modelo-regata-com-body");
    await tocar(tree, "modelo-regata-juntar-ok");
    expect(aoMudar).toHaveBeenLastCalledWith({ tipo: "juntar", modeloId: "regata", comModeloId: "body" });
    await tocar(tree, "modelo-regata-acao-fora");
    expect(aoMudar).toHaveBeenLastCalledWith({ tipo: "deixarDeFora", modeloId: "regata" });
  });

  test("outro preço para alguns tamanhos", async () => {
    const { tree, aoMudar } = await montar();
    await tocar(tree, "modelo-regata-outro-preco");
    await tocar(tree, "modelo-regata-preco-de-G");
    await escrever(tree, "modelo-regata-preco-destes", "5990");
    expect(aoMudar).toHaveBeenCalledWith({ tipo: "mudarPrecoDosTamanhos", modeloId: "regata", tamanhos: ["G"], preco: 59.9 });
  });

  test("filtro e nota grande: os prontos ficam recolhidos", async () => {
    const c = conferenciaDeExemplo();
    const pronto = { ...c.modelos.find((m) => m.id === "calca")! };
    const muitos = Array.from({ length: 14 }, (_, i) => ({ ...pronto, id: "p" + i, nome: "Peça " + i }));
    const { tree } = await montar({ ...c, modelos: c.modelos.concat(muitos) });
    expect(tem(tree, "modelo-p13")).toBe(false);
    await tocar(tree, "modelos-mostrar-outros");
    expect(tem(tree, "modelo-p13")).toBe(true);
    await tocar(tree, "modelos-filtro-falta");
    expect(tem(tree, "modelo-p13")).toBe(false);
    expect(tem(tree, "modelo-conjunto")).toBe(true);
  });
});

describe("item solto: dar cor e tamanho (30/12/2026)", () => {
  test("a lojista diz a cor e o tamanho, o item vira modelo e entra com a grade", async () => {
    const { tree } = await abrir([...BLUSA.slice(0, 3), ["JAQUETA SARJA ESTONADA", 1, 50]]);
    const solto = idDo(tree, "JAQUETA SARJA ESTONADA");
    await tocar(tree, "modelo-" + solto + "-dar-cor");
    expect(tem(tree, "modelo-" + solto + "-cor-e-tamanho")).toBe(true);
    await escrever(tree, "modelo-" + solto + "-cor-e-tamanho-cor", "cinza");
    await escrever(tree, "modelo-" + solto + "-cor-e-tamanho-tamanho", "42");
    await tocar(tree, "modelo-" + solto + "-cor-e-tamanho-ok");
    expect(texto(tree)).toContain("agora tem cor e tamanho");
    expect(tem(tree, "modelo-" + solto + "-dar-cor")).toBe(false);

    const blusa = idDo(tree, "Blusa canelada"), jaqueta = idDo(tree, "Jaqueta sarja estonada");
    expect(jaqueta).toBe(solto);
    await escrever(tree, "modelo-" + blusa + "-preco", "2990");
    await escrever(tree, "modelo-" + jaqueta + "-preco", "9990");
    await tocar(tree, "chegou-dar-entrada");
    const [, corpo] = mockDarEntrada.mock.calls[0];
    const item = corpo.items.find((i: any) => i.new_product && i.new_product.name === "Jaqueta sarja estonada");
    expect(item.new_variants.map((v: any) => [v.color_name, v.size, v.quantity])).toEqual([["Cinza", "42", 1]]);
  });
});
