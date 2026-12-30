// ============================================================
// "Chegou mercadoria": custo real do item da nota (30/12/2026).
//   - o leitor soma IPI, ICMS-ST, FCP-ST, frete, seguro e outras despesas
//     ao custo de cada item e guarda o valor do produto (custoDaNota);
//   - ICMS, PIS, Cofins, IBS e CBS ficam só como informação;
//   - a soma das linhas bate com o vNF;
//   - nota sem nada disso (a de roupas da Atemporal, a de cosméticos):
//     nada muda;
//   - o corpo da entrada leva cost_detail só com o custo da nota;
//   - o aviso aparece só quando a nota cobra algo além dos produtos;
//   - a ficha mostra a conta nos totais do DANFE.
// ============================================================
import React from "react";
import renderer from "react-test-renderer";
import { Text } from "react-native";
import { lerNota } from "@/components/screens/estoque/chegou/lerNota";
import {
  acrescimosDaNota, detalheDasLinhas, oQueSomouAoCusto, textoDoDetalhe,
} from "@/components/screens/estoque/chegou/custoReal";
import { itensDaConferencia, montarCorpos } from "@/components/screens/estoque/chegou/gravarEntrada";
import { indexarProdutos, conferirLinha, decisaoDeNovo, aplicarMargemAosNovos } from "@/components/screens/estoque/chegou/chegouRegras";
import { XML_COM_IMPOSTOS } from "./fixtures/notaComImpostos";
import { XML_ALFA } from "./fixtures/chegouNotas";

jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
// eslint-disable-next-line import/first
import { AvisoDoCustoReal } from "@/components/screens/estoque/chegou/AvisoDoCustoReal";

const brl = (n: number) => "R$ " + n.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

function nota(xml = XML_COM_IMPOSTOS) {
  const r = lerNota(xml);
  if (!r.ok) throw new Error("fixture");
  return r.nota;
}

describe("lerNota: custo real", () => {
  test("cada item com IPI, ST, FCP-ST, frete e seguro; o custo da nota fica ao lado", () => {
    const [registro, torneira, fita] = nota().itens;
    expect(registro).toMatchObject({ quantidade: 10, custoUnitario: 33.162, total: 331.62, custoDaNota: 27.93 });
    expect(torneira).toMatchObject({ quantidade: 4, custoUnitario: 52.645, total: 210.58, custoDaNota: 45 });
    expect(fita).toMatchObject({ quantidade: 20, custoUnitario: 3.345, total: 66.9, custoDaNota: 3.2 });
    expect(registro.impostos).toEqual({
      produtos: 279.3, desconto: 5.7, frete: 12, seguro: 0, outras: 0, ipi: 14.25, icmsSt: 26.07, fcpSt: 0, ii: 0,
      icms: 52.43, pis: 4.61, cofins: 21.23, ibs: 0.28, cbs: 2.51,
    });
    expect(torneira.impostos).toMatchObject({ icmsSt: 19.15, fcpSt: 3.83, ipi: 0, frete: 7.6 });
  });

  test("o total esperado é o custo real e bate com o vNF e com a soma das linhas", () => {
    const n = nota();
    expect(n.totalDosProdutos).toBe(609.1);
    expect(n.totalDaNota).toBe(609.1);
    expect(n.totalSoDosProdutos).toBe(523.3);
    expect(Math.round(n.itens.reduce((s, i) => s + i.total, 0) * 100) / 100).toBe(609.1);
  });

  test("nota sem imposto nem despesa: o item fica exatamente como antes", () => {
    const n = nota(XML_ALFA);
    expect(n.totalDosProdutos).toBe(182.4);
    expect(n).not.toHaveProperty("totalSoDosProdutos");
    for (const it of n.itens) {
      expect(it).not.toHaveProperty("custoDaNota");
      expect(it).not.toHaveProperty("impostos");
    }
  });

  test("Simples com CSOSN 102 (como a nota de roupas da Atemporal): nada muda", () => {
    const xml = XML_ALFA.replace(
      "<vProd>144.00</vProd></prod>",
      "<vProd>144.00</vProd></prod><imposto><ICMS><ICMSSN102><orig>0</orig><CSOSN>102</CSOSN></ICMSSN102></ICMS><PIS><PISNT><CST>07</CST></PISNT></PIS></imposto>",
    );
    const it = nota(xml).itens[0];
    expect(it).toMatchObject({ custoUnitario: 6, total: 144 });
    expect(it).not.toHaveProperty("impostos");
  });

  test("ST retido antes (CST 60) já está no preço: não soma de novo; ICMS só informa", () => {
    const xml = XML_ALFA.replace(
      "<vProd>144.00</vProd></prod>",
      "<vProd>144.00</vProd></prod><imposto><ICMS><ICMS60><orig>0</orig><CST>60</CST><vBCSTRet>150.00</vBCSTRet><vICMSSTRet>9.00</vICMSSTRet></ICMS60></ICMS><PIS><PISAliq><vPIS>2.38</vPIS></PISAliq></PIS></imposto>",
    );
    const it = nota(xml).itens[0];
    expect(it).toMatchObject({ custoUnitario: 6, total: 144 });
    expect(it).not.toHaveProperty("custoDaNota");
    expect(it.impostos).toMatchObject({ icmsSt: 0, pis: 2.38 });
  });
});

describe("acréscimos e detalhe", () => {
  test("o que a nota cobra além dos produtos, por tipo", () => {
    const a = acrescimosDaNota(nota().itens);
    expect(a).toEqual({ ipi: 14.25, icmsSt: 45.22, fcpSt: 3.83, frete: 22, seguro: 0.5, outras: 0, ii: 0, total: 85.8 });
    expect(oQueSomouAoCusto(a, brl)).toBe("IPI R$ 14,25, ICMS-ST R$ 45,22, FCP-ST R$ 3,83, frete R$ 22,00 e seguro R$ 0,50");
  });

  test("detalhe por unidade, só os valores que vieram", () => {
    const [registro] = nota().itens;
    expect(detalheDasLinhas([registro], registro.custoUnitario)).toEqual({
      produto: 27.93, desconto: 0.57, ipi: 1.425, icms_st: 2.607, frete: 1.2,
      icms: 5.243, pis: 0.461, cofins: 2.123, ibs: 0.028, cbs: 0.251, custo_real: 33.162,
    });
  });

  test("sem detalhe quando o custo foi corrigido, não vai custo, ou a nota não traz nada", () => {
    const [registro] = nota().itens;
    expect(detalheDasLinhas([registro], 30)).toBeNull();
    expect(detalheDasLinhas([registro], null)).toBeNull();
    expect(detalheDasLinhas([nota(XML_ALFA).itens[0]], 6)).toBeNull();
  });

  test("várias linhas da nota num item: soma e divide pela quantidade", () => {
    const [, torneira] = nota().itens;
    const d = detalheDasLinhas([torneira, torneira], torneira.custoUnitario);
    expect(d).toMatchObject({ produto: 45, icms_st: 4.7875, fcp_st: 0.9575, frete: 1.9, custo_real: 52.645 });
  });

  test("na ficha, a conta nos totais do DANFE", () => {
    const [registro] = nota().itens;
    const d = detalheDasLinhas([registro], registro.custoUnitario);
    expect(textoDoDetalhe(d, 10, brl)).toEqual({
      custo: "Nota R$ 279,30 + IPI R$ 14,25 + ICMS-ST R$ 26,07 + frete R$ 12,00 = R$ 331,62 (R$ 33,16 cada)",
      informativo: "Também na nota, fora do custo: ICMS R$ 52,43, PIS R$ 4,61, Cofins R$ 21,23, IBS R$ 0,28 e CBS R$ 2,51",
    });
    expect(textoDoDetalhe(null, 10, brl)).toEqual({ custo: null, informativo: null });
    expect(textoDoDetalhe({ produto: 6, pis: 0.1, custo_real: 6 }, 2, brl)).toEqual({ custo: null, informativo: "Também na nota, fora do custo: PIS R$ 0,20" });
  });
});

describe("conferência e corpo da entrada", () => {
  const conferir = (decisoes: Record<number, any> = {}, ajustes: Record<number, any> = {}) => {
    const n = nota();
    const indice = indexarProdutos([{ id: "p-fita", name: "FITA VEDA ROSCA 18MM X 10M", barcode: null, stock: 3, cost: 3.1, price: 7 } as any]);
    return n.itens.map((it) => conferirLinha(it, {
      indice, codigos: { "FV-18": "p-fita" }, decisao: decisoes[it.n], ajuste: ajustes[it.n], semCusto: false,
    }));
  };

  test("o custo da linha é o real, e o markup dos novos é sobre ele", () => {
    const n = nota();
    const d = decisaoDeNovo(n.itens[0], false, 100);
    expect(d && d.tipo === "novo" && d.preco).toBe(66.32);
    const linhas = conferir({ 1: d });
    expect(linhas[0].custo).toBe(33.162);
    expect(linhas[2].custo).toBe(3.345);
    const refeitas = aplicarMargemAosNovos({ 1: d } as any, { 1: 33.162 }, 120);
    expect((refeitas as any)[1].preco).toBe(72.96);
  });

  test("cost_detail vai com o custo da nota; custo corrigido vai sem; quem não vê custo não manda", () => {
    const n = nota();
    const linhas = conferir({ 1: decisaoDeNovo(n.itens[0], false, 100) }, { 3: { custo: 3.5, custoConferido: true } });
    const itens = itensDaConferencia(linhas, false);
    const novo = itens.find((i) => i.n === 1)!;
    const fita = itens.find((i) => i.n === 3)!;
    expect(novo.detalheDoCusto).toMatchObject({ produto: 27.93, ipi: 1.425, custo_real: 33.162 });
    expect(fita.detalheDoCusto).toBeUndefined();
    const [parte] = montarCorpos(itens, { chave: "k", origem: "nota", fornecedorId: null, numeroDaNota: "12345", chaveDaNota: null, usarMedio: true });
    const corpos = parte.corpo.items as any[];
    expect(corpos[parte.itens.findIndex((i) => i.n === 1)]).toMatchObject({ unit_cost: 33.162, cost_detail: { custo_real: 33.162 } });
    expect(corpos[parte.itens.findIndex((i) => i.n === 3)]).not.toHaveProperty("cost_detail");

    const semCusto = itensDaConferencia(linhas, true);
    for (const i of semCusto) expect(i.detalheDoCusto).toBeUndefined();
  });
});

describe("aviso do custo real", () => {
  const texto = (el: renderer.ReactTestRenderer) => el.root.findAllByType(Text).map((t) => [].concat(t.props.children).join("")).join(" | ");

  test("diz quanto e o quê; some sem acréscimo e para quem não vê custo", () => {
    const n = nota();
    let el!: renderer.ReactTestRenderer;
    renderer.act(() => { el = renderer.create(<AvisoDoCustoReal itens={n.itens} semCusto={false} />); });
    expect(texto(el)).toBe(
      "Esta nota cobra R$ 85,80 além do valor dos produtos | IPI R$ 14,25, ICMS-ST R$ 45,22, FCP-ST R$ 3,83, frete R$ 22,00 e seguro R$ 0,50 já entram no custo de cada item, rateados como vieram na nota. O markup é calculado sobre esse custo real.",
    );
    renderer.act(() => { el.update(<AvisoDoCustoReal itens={n.itens} semCusto />); });
    expect(el.toJSON()).toBeNull();
    renderer.act(() => { el.update(<AvisoDoCustoReal itens={nota(XML_ALFA).itens} semCusto={false} />); });
    expect(el.toJSON()).toBeNull();
  });
});
