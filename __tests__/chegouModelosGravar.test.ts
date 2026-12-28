/** Nota com cores e tamanhos: o corpo da entrada, as partes, os erros e a leitura guardada. */
const mockRequest = jest.fn();
jest.mock("@/services/api", () => ({ request: (...a: unknown[]) => mockRequest(...a) }));

import { agruparNota } from "@/components/screens/estoque/chegou/modelos/agrupar";
import { editar } from "@/components/screens/estoque/chegou/modelos/editar";
import { errosDosModelos, itensDosModelos, partesDosModelos } from "@/components/screens/estoque/chegou/modelos/gravarModelos";
import { buscarLeitura, guardarLeitura } from "@/components/screens/estoque/chegou/modelos/leituraDoFornecedor";
import type { AcaoDoModelo, ConferenciaPorModelo } from "@/components/screens/estoque/chegou/modelos/tipos";
import type { CabecalhoDaEntrada } from "@/components/screens/estoque/chegou/gravarEntrada";
import { lerNota, type NotaLida } from "@/components/screens/estoque/chegou/lerNota";
import { nota, porNome, produto, variante } from "./fixtures/notaComGrade";

const cab: CabecalhoDaEntrada = { chave: "chave-de-teste-1", origem: "nota", fornecedorId: "forn-1", numeroDaNota: "123", chaveDaNota: null, usarMedio: true };
const fazer = (c: ConferenciaPorModelo, ...as: AcaoDoModelo[]) => as.reduce(editar, c);

const LOJA = [produto("p1", "Conjunto moletom", { has_variants: true, price: 80, grade: [
  variante("v1", "Cinza", "1T", { barras: "111", ncm: "61112000", ncmOrigem: "nota" }), variante("v2", "Cinza", "2T"),
] }), produto("s1", "Sacola kraft", { barcode: "7890000000006" })];
const conf = () => {
  const c = agruparNota(nota([
    "BODY LISO BRANCO RN", "BODY LISO BRANCO P", { d: "BODY LISO BRANCO 4", ncm: null, c: 12.5 }, "CONJUNTO MOLETOM CINZA 1T", "CONJUNTO MOLETOM CINZA 8", "SACOLA KRAFT",
  ]), LOJA, null);
  const id = porNome(c, "Body liso").id;
  return fazer(c, { tipo: "mudarPreco", modeloId: id, preco: 49.9 }, { tipo: "mudarMinimo", modeloId: id, minimo: 3 }, { tipo: "mudarPrecoDosTamanhos", modeloId: id, tamanhos: ["4"], preco: 55 });
};

describe("o corpo", () => {
  test("produto novo com grade; com tamanho sem NCM, o produto vai sem", () => {
    const [body] = itensDosModelos(conf(), false);
    expect(body.corpo).toEqual({
      new_product: { name: "Body liso", price: 49.9, stock_min: 3 },
      new_variants: [
        { color_name: "Branco", color_hex: "#FFFFFF", size: "RN", quantity: 2, unit_cost: 10, barcode: "7890000000001", supplier_code: "F1", ncm: "61112000", ncm_origem: "nota" },
        { color_name: "Branco", color_hex: "#FFFFFF", size: "P", quantity: 2, unit_cost: 10, barcode: "7890000000002", supplier_code: "F2", ncm: "61112000", ncm_origem: "nota" },
        { color_name: "Branco", color_hex: "#FFFFFF", size: "4", quantity: 2, unit_cost: 12.5, barcode: "7890000000003", supplier_code: "F3", price: 55 },
      ],
    });
    const c = conf();
    const cheio = fazer(c, { tipo: "mudarNcm", modeloId: porNome(c, "Body liso").id, tamanhos: ["4"], ncm: "61091000" });
    expect(itensDosModelos(cheio, false)[0].corpo.new_product).toMatchObject({ ncm: "61112000" });
  });

  test("produto da loja: só o que mudou; sem mudança, sem changes", () => {
    let c = conf();
    const m = porNome(c, "Conjunto moletom");
    expect(itensDosModelos(c, false)[1].corpo).toEqual({
      product_id: "p1", supplier_code: "F4", variants: [{ variant_id: "v1", quantity: 2, unit_cost: 10 }],
      new_variants: [expect.objectContaining({ color_name: "Cinza", size: "8", quantity: 2 })],
    });
    c = fazer(c, { tipo: "mudarNome", modeloId: m.id, nome: "Conjunto moletom flanelado" }, { tipo: "mudarPreco", modeloId: m.id, preco: 89.9 },
      { tipo: "mudarCor", modeloId: m.id, corId: m.cores[0].id, nome: "Cinza mescla" }, { tipo: "mudarNcm", modeloId: m.id, tamanhos: ["1T"], ncm: "61091000" },
      { tipo: "mudarBarras", modeloId: m.id, corId: m.cores[0].id, tamanho: "1T", barras: null }, { tipo: "mudarQuantidade", modeloId: m.id, corId: m.cores[0].id, tamanho: "1T", quantidade: 0 });
    const corpo = itensDosModelos(c, false)[1].corpo as any;
    expect(corpo.product_changes).toEqual({ name: "Conjunto moletom flanelado", price: 89.9 });
    expect(corpo.variants).toEqual([{ variant_id: "v1", quantity: 0, unit_cost: 10, changes: { color_name: "Cinza mescla", barcode: null, ncm: "61091000", cest: null, ncm_origem: "manual" } }]);
  });

  test("linha sem cor e tamanho vai como hoje", () => {
    expect(itensDosModelos(conf(), false)[2].corpo).toEqual({ product_id: "s1", quantity: 2, unit_cost: 10, supplier_code: "F6" });
  });

  test("não agrupar: um produto por linha, com a descrição da nota", () => {
    const c = fazer(conf(), { tipo: "naoAgruparNada" });
    const itens = itensDosModelos(c, false);
    expect(itens.slice(0, 3).map((i) => i.novo)).toEqual([
      { name: "BODY LISO BRANCO RN", price: 49.9, ncm: "61112000", barcode: "7890000000001" }, { name: "BODY LISO BRANCO P", price: 49.9, ncm: "61112000", barcode: "7890000000002" },
      { name: "BODY LISO BRANCO 4", price: 55, barcode: "7890000000003" },
    ]);
    expect(itens).toHaveLength(5);
  });

  test("quem não vê custo: unit_cost não aparece em nenhum nível", () => {
    const itens = itensDosModelos(conf(), true);
    expect(JSON.stringify(partesDosModelos(itens, cab).map((p) => p.corpo))).not.toContain("unit_cost");
    expect(itens.every((i) => i.custo === null)).toBe(true);
  });

  test("lote e validade só com o controle ligado", () => {
    const c0 = conf();
    const m = porNome(c0, "Body liso");
    const c = fazer(c0, { tipo: "mudarLote", modeloId: m.id, corId: m.cores[0].id, tamanho: "RN", lote: { lote: "L1", validade: "10/12/2028" } });
    expect((itensDosModelos(c, false, true)[0].corpo.new_variants as any[])[0]).toMatchObject({ lote: "L1", validade: "2028-12-10" });
    expect(JSON.stringify(itensDosModelos(c, false)[0].corpo)).not.toContain("L1");
  });

  test("o que ficou de fora não vai", () => {
    const c = conf();
    expect(itensDosModelos(fazer(c, { tipo: "deixarDeFora", modeloId: porNome(c, "Body liso").id }), false)).toHaveLength(2);
  });
});

describe("CEST: vem sempre de onde veio o NCM", () => {
  const xml = (dets: string[]) => '<?xml version="1.0"?><nfeProc><NFe><infNFe Id="NFe' + "1".repeat(44) + '"><ide><nNF>77</nNF></ide><emit><CNPJ>11222333000144</CNPJ><xNome>MALHARIA GIRASSOL</xNome></emit>'
    + dets.map((d, i) => '<det nItem="' + (i + 1) + '"><prod>' + d + "<uCom>UN</uCom><qCom>2</qCom><vUnCom>10</vUnCom><vProd>20.00</vProd></prod></det>").join("")
    + "<total><ICMSTot><vProd>" + dets.length * 20 + ".00</vProd></ICMSTot></total></infNFe></NFe></nfeProc>";
  const det = (cod: string, nome: string, ncm: string, cest?: string) =>
    "<cProd>" + cod + "</cProd><cEAN>SEM GTIN</cEAN><xProd>" + nome + "</xProd><NCM>" + ncm + "</NCM>" + (cest === undefined ? "" : "<CEST>" + cest + "</CEST>");
  const ler = (dets: string[]) => (lerNota(xml(dets)) as { ok: true; nota: NotaLida }).nota.itens;

  test("lerNota: 7 números ou null", () => {
    expect(ler([det("1", "A", "61112000", "28.038.00"), det("2", "B", "61112000", "123"), det("3", "C", "61112000")]).map((i) => i.cest)).toEqual(["2803800", null, null]);
  });

  test("cada tamanho sai com o seu, e o sem CEST fica sem", () => {
    const c = agruparNota(ler([det("1", "BODY LISO BRANCO P", "61112000", "2803800"), det("2", "BODY LISO BRANCO 8", "61091000")]), [], null);
    const novas = itensDosModelos(c, false)[0].corpo.new_variants as any[];
    expect(novas.map((v) => [v.size, v.ncm, v.cest])).toEqual([["P", "61112000", "2803800"], ["8", "61091000", undefined]]);
  });

  test("duas linhas na mesma célula: o CEST do outro só com o NCM igual", () => {
    const juntas = (ncm2: string) => agruparNota(ler([det("1", "BODY LISO BRANCO P", "61112000"), det("1", "BODY LISO BRANCO P", ncm2, "2803800"), det("2", "BODY LISO BRANCO M", "61112000", "1111111")]), [], null)
      .modelos[0].celulas.find((x) => x.tamanho === "P")!;
    expect([juntas("61091000").linhasDaNota, juntas("61091000").ncm, juntas("61091000").cest]).toEqual([[1, 2], "61112000", null]);
    expect([juntas("61112000").ncm, juntas("61112000").cest]).toEqual(["61112000", "2803800"]);
  });

  test("grade da loja: só completa o CEST quando o NCM é o mesmo", () => {
    const g = (ncm: string | null, cest: string | null, ncmOrigem: "herdado" | "manual") => [produto("p", "Body liso", { has_variants: true, grade: [variante("v", "Branco", "P", { ncm, cest, ncmOrigem })] })];
    const daNota = (cest?: string) => ler([det("1", "BODY LISO BRANCO P", "61112000", cest)]);
    const cel = (i: ReturnType<typeof ler>, l: ReturnType<typeof g>) => { const c = agruparNota(i, l, null).modelos[0].celulas[0]; return [c.ncm, c.cest]; };
    expect(cel(daNota(), g("61091000", "2803800", "herdado"))).toEqual(["61112000", null]);
    expect(cel(daNota(), g("61112000", "2803800", "herdado"))).toEqual(["61112000", "2803800"]);
    expect(cel(daNota("2803800"), g("61091000", null, "manual"))).toEqual(["61091000", null]);
    const c = agruparNota(daNota(), g("61091000", "2803800", "herdado"), null);
    expect((itensDosModelos(c, false)[0].corpo.variants as any[])[0].changes).toEqual({ ncm: "61112000", cest: null, ncm_origem: "nota" });
  });
});

describe("partes e erros", () => {
  test("uma parte: a chave como veio; sem fornecedor, sem código", () => {
    const [p] = partesDosModelos(itensDosModelos(conf(), false), cab);
    expect(p.corpo).toMatchObject({ idempotency_key: "chave-de-teste-1", origin: "nota", supplier_id: "forn-1", invoice_number: "123", update_cost: true });
    expect(p.corpo.items).toHaveLength(3);
    expect(JSON.stringify(partesDosModelos(itensDosModelos(conf(), false), { ...cab, fornecedorId: null })[0].corpo)).not.toContain("supplier_code");
  });

  test("divide por itens e por variações sem quebrar modelo, com a mesma chave a cada vez", () => {
    const itens = itensDosModelos(conf(), false);
    expect(partesDosModelos(itens, cab, 2).map((p) => [p.corpo.idempotency_key, p.itens.length])).toEqual([["chave-de-teste-1-p1", 2], ["chave-de-teste-1-p2", 1]]);
    expect(partesDosModelos(itens, cab, 300, 3).map((p) => p.itens.length)).toEqual([1, 2]);
    expect(partesDosModelos(itens, cab, 2)).toEqual(partesDosModelos(itens, cab, 2));
  });

  test("o erro do servidor volta para a célula", () => {
    const [parte] = partesDosModelos(itensDosModelos(conf(), false), cab);
    const erro = { status: 400, data: { code: "LINHAS_COM_ERRO", lines: [
      { index: 0, new_variant: 1, error: "Código de barras já é de outro produto" }, { index: 1, variant_id: "V1", error: "Quantidade inválida" },
      { index: 0, error: "Informe o nome" }, { index: 2, error: "Produto não encontrado" }, { index: 99, error: "x" },
    ] } };
    const cor = conf().modelos[0].cores[0].id;
    expect(errosDosModelos(erro, parte)).toEqual([
      { modeloId: "n:BODY-LISO", corId: cor, tamanho: "P", texto: "Código de barras já é de outro produto" },
      { modeloId: "g:p1", corId: conf().modelos[1].cores[0].id, tamanho: "1T", texto: "Quantidade inválida" },
      { modeloId: "n:BODY-LISO", texto: "Informe o nome" }, { modeloId: "u:6", corId: null, tamanho: null, texto: "Produto não encontrado" },
    ]);
    expect(errosDosModelos(new Error("rede"), parte)).toEqual([]);
  });
});

describe("leitura guardada do fornecedor", () => {
  beforeEach(() => mockRequest.mockReset());
  test("busca e guarda pelo CNPJ só com números", async () => {
    mockRequest.mockResolvedValueOnce({ regras: { versao: 1 } }).mockResolvedValueOnce({});
    expect(await buscarLeitura("c1", "11.222.333/0001-44")).toEqual({ versao: 1 });
    expect(mockRequest.mock.calls[0][0]).toBe("/companies/c1/products/supplier-reading?cnpj=11222333000144");
    expect(await guardarLeitura("c1", { cnpj: "11.222.333/0001-44", supplier_id: null, regras: { versao: 1 } })).toBe(true);
    expect(mockRequest.mock.calls[1][1]).toMatchObject({ method: "PUT", body: { cnpj: "11222333000144", regras: { versao: 1 } } });
  });
  test("404, rede ou resposta estranha não atrapalham", async () => {
    mockRequest.mockRejectedValue({ status: 404 });
    expect(await buscarLeitura("c1", "11222333000144")).toBeNull();
    expect(await guardarLeitura("c1", { cnpj: "11222333000144", regras: { versao: 1 } })).toBe(false);
    mockRequest.mockResolvedValue("<html>");
    expect(await buscarLeitura("c1", "11222333000144")).toBeNull();
    mockRequest.mockClear();
    expect(await buscarLeitura("c1", null)).toBeNull();
    expect(mockRequest).not.toHaveBeenCalled();
  });
});
