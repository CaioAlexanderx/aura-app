// ============================================================
// Código interno (SKU) do produto novo que entra pela nota (30/12/2026).
// As regras sem tela: limpar, comparar, repetido na nota e na loja, e o
// corpo que vai para o servidor nas três conferências (por modelo, a de
// sempre e a de material de construção). Dados inventados.
// ============================================================
jest.mock("@/services/api", () => ({ request: jest.fn() }));

import { chaveDoCodigo, conflitosDeCodigo, limparCodigoInterno, TEXTOS_CODIGO } from "@/utils/codigoInterno";
import { agruparNota } from "@/components/screens/estoque/chegou/modelos/agrupar";
import { editar } from "@/components/screens/estoque/chegou/modelos/editar";
import { itensDosModelos } from "@/components/screens/estoque/chegou/modelos/gravarModelos";
import { errosDeCodigoInterno } from "@/components/screens/estoque/chegou/modelos/codigosInternos";
import { travaDosModelos } from "@/components/screens/estoque/chegou/modelos/RodapeDosModelos";
import { semOsErrosDaAcao } from "@/components/screens/estoque/chegou/modelos/vistaModelos";
import type { AcaoDoModelo, ConferenciaPorModelo } from "@/components/screens/estoque/chegou/modelos/tipos";
import { conferirLinha, indexarProdutos, itensParaLigar, type ItemParaConferir } from "@/components/screens/estoque/chegou/chegouRegras";
import { itensDaConferencia } from "@/components/screens/estoque/chegou/gravarEntrada";
import { corpoDoNovo, montarLinha } from "@/components/screens/estoque/conversao/notaMatcon";
import { nota, porNome, produto } from "./fixtures/notaComGrade";

const fazer = (c: ConferenciaPorModelo, ...as: AcaoDoModelo[]) => as.reduce(editar, c);

describe("o código em si", () => {
  test("limpa as pontas, junta espaços e corta em 60; vazio vira null", () => {
    expect(limparCodigoInterno("  BL 01  ")).toBe("BL 01");
    expect(limparCodigoInterno("BL    01")).toBe("BL 01");
    expect(limparCodigoInterno("   ")).toBeNull();
    expect(limparCodigoInterno(null)).toBeNull();
    expect(limparCodigoInterno("x".repeat(80))).toHaveLength(60);
  });

  test("maiúscula e minúscula são o mesmo código", () => {
    expect(chaveDoCodigo("bl-01")).toBe(chaveDoCodigo(" BL-01 "));
  });

  test("repetido na loja e na nota; '---' e vazio não contam", () => {
    const loja = [{ name: "Blusa antiga", code: "BL-01" }, { name: "Sem código", code: "---" }, { name: "Vazio", code: "" }];
    const r = conflitosDeCodigo([
      { id: "1", codigo: "bl-01", nome: "Blusa nova" },
      { id: "2", codigo: "CJ-9", nome: "Conjunto" },
      { id: "3", codigo: "cj-9 ", nome: "Conjunto 2" },
      { id: "4", codigo: "---", nome: "Traços" },
      { id: "5", codigo: "", nome: "Sem" },
      { id: "6", codigo: null, nome: "Sem 2" },
    ], loja);
    expect(r.get("1")).toBe(TEXTOS_CODIGO.jaNaLoja("bl-01", "Blusa antiga"));
    expect(r.get("2")).toBe(TEXTOS_CODIGO.naNota("CJ-9", "Conjunto 2"));
    expect(r.get("3")).toBe(TEXTOS_CODIGO.naNota("cj-9", "Conjunto"));
    expect(r.has("4")).toBe(false);
    expect(r.has("5") || r.has("6")).toBe(false);
    expect(r.size).toBe(3);
  });
});

describe("nota por modelo (cores e tamanhos)", () => {
  const LOJA = [produto("s1", "Sacola kraft", { barcode: "7890000000006", code: "SAC-1" })];
  const conf = () => agruparNota(nota(["BODY LISO BRANCO RN", "BODY LISO BRANCO P", "CONJUNTO MOLETOM CINZA 1T", "SACOLA KRAFT", "PORTA RETRATO MADEIRA"]), LOJA, null);

  test("o produto novo com grade leva o código; o da loja não leva", () => {
    let c = conf();
    const body = porNome(c, "Body liso"), sacola = c.modelos.find((m) => m.produtoId === "s1")!;
    c = fazer(c,
      { tipo: "mudarCodigoInterno", modeloId: body.id, codigo: "  BD-10 " },
      { tipo: "mudarCodigoInterno", modeloId: sacola.id, codigo: "NAO-VAI" });
    expect(porNome(c, "Body liso").codigoInterno).toBe("BD-10");
    const itens = itensDosModelos(c, false);
    const doBody = itens.find((i) => i.modeloId === body.id)!;
    expect(doBody.corpo.new_product).toMatchObject({ name: "Body liso", sku: "BD-10" });
    const daSacola = itens.find((i) => i.modeloId === sacola.id)!;
    expect(JSON.stringify(daSacola.corpo)).not.toContain("NAO-VAI");
    // Sem código, o corpo segue como era.
    const semCodigo = itensDosModelos(conf(), false).find((i) => i.modeloId === body.id)!;
    expect(semCodigo.corpo.new_product).not.toHaveProperty("sku");
  });

  test("a linha única nova leva o código do modelo", () => {
    let c = conf();
    const unico = c.modelos.find((m) => m.tipo === "unico" && !m.produtoId);
    expect(unico).toBeTruthy();
    c = fazer(c, { tipo: "mudarCodigoInterno", modeloId: unico!.id, codigo: "PR-7" });
    const it = itensDosModelos(c, false).find((i) => i.modeloId === unico!.id)!;
    expect(it.corpo.new_product).toMatchObject({ sku: "PR-7" });
  });

  test("'Não agrupar': cada peça é um produto e leva o código dela", () => {
    let c = conf();
    const body = porNome(c, "Body liso");
    const [rn, p] = [body.celulas.find((x) => x.tamanho === "RN")!, body.celulas.find((x) => x.tamanho === "P")!];
    c = fazer(c,
      { tipo: "mudarCodigoInterno", modeloId: body.id, codigo: "DO-MODELO" },
      { tipo: "naoAgrupar", modeloId: body.id },
      { tipo: "mudarCodigoInterno", modeloId: body.id, corId: rn.corId, tamanho: "RN", codigo: "BD-RN" },
      { tipo: "mudarCodigoInterno", modeloId: body.id, corId: p.corId, tamanho: "P", codigo: "BD-P" });
    const doBody = itensDosModelos(c, false).filter((i) => i.modeloId === body.id);
    expect(doBody.map((i) => (i.corpo.new_product as any).sku)).toEqual(["BD-RN", "BD-P"]);
    expect(JSON.stringify(doBody)).not.toContain("DO-MODELO");
  });

  test("repetido na nota ou na loja: aviso no lugar certo e o 'Dar entrada' trava", () => {
    let c = conf();
    const body = porNome(c, "Body liso"), conjunto = porNome(c, "CONJUNTO MOLETOM CINZA 1T");
    c = fazer(c,
      { tipo: "mudarCodigoInterno", modeloId: body.id, codigo: "X-1" },
      { tipo: "mudarCodigoInterno", modeloId: conjunto.id, codigo: "x-1" });
    const erros = errosDeCodigoInterno(c, LOJA);
    expect(erros).toEqual([
      { modeloId: body.id, texto: TEXTOS_CODIGO.naNota("X-1", "CONJUNTO MOLETOM CINZA 1T"), codigoInterno: true },
      { modeloId: conjunto.id, texto: TEXTOS_CODIGO.naNota("x-1", "Body liso"), codigoInterno: true },
    ]);
    expect(travaDosModelos({ ...c, resumo: { ...c.resumo, faltamPrecos: 0, faltamRespostas: 0 } }, false, LOJA)).toBe(TEXTOS_CODIGO.trava(2));

    c = fazer(c, { tipo: "mudarCodigoInterno", modeloId: conjunto.id, codigo: "sac-1" });
    expect(errosDeCodigoInterno(c, LOJA)).toEqual([{ modeloId: conjunto.id, texto: TEXTOS_CODIGO.jaNaLoja("sac-1", "Sacola kraft"), codigoInterno: true }]);

    // Apagar resolve; o modelo deixado de fora também não conta.
    expect(errosDeCodigoInterno(fazer(c, { tipo: "mudarCodigoInterno", modeloId: conjunto.id, codigo: null }), LOJA)).toEqual([]);
    expect(errosDeCodigoInterno(fazer(c, { tipo: "deixarDeFora", modeloId: conjunto.id }), LOJA)).toEqual([]);
  });

  test("separar não copia o código para o modelo que nasce", () => {
    let c = agruparNota(nota(["BODY LISO BRANCO RN", "BODY LISO BRANCO P"]), [], null);
    const body = porNome(c, "Body liso");
    c = fazer(c, { tipo: "mudarCodigoInterno", modeloId: body.id, codigo: "BD-10" }, { tipo: "separar", modeloId: body.id, tamanhos: ["P"] });
    expect(c.modelos.map((m) => m.codigoInterno || null)).toEqual(["BD-10", null]);
  });

  test("desfazer volta o código; mexer na peça tira só o aviso dela", () => {
    let c = conf();
    const body = porNome(c, "Body liso");
    c = fazer(c, { tipo: "mudarCodigoInterno", modeloId: body.id, codigo: "BD-10" });
    expect(fazer(c, { tipo: "desfazer" }).modelos.find((m) => m.id === body.id)!.codigoInterno ?? null).toBeNull();
    const erros = [{ modeloId: body.id, corId: null, tamanho: "RN", texto: "a" }, { modeloId: body.id, corId: null, tamanho: "P", texto: "b" }];
    expect(semOsErrosDaAcao(erros, { tipo: "mudarCodigoInterno", modeloId: body.id, corId: null, tamanho: "RN", codigo: "z" })).toEqual([erros[1]]);
  });
});

describe("conferência de sempre (ótica, planilha e lista)", () => {
  const item = (n: number, extra: Partial<ItemParaConferir> = {}): ItemParaConferir => ({
    n, descricao: "ITEM " + n, codigoFornecedor: "F" + n, codigoBarras: null, ncm: null, quantidade: 2, custoUnitario: 10, total: 20, ...extra,
  });
  const ctx = { indice: indexarProdutos([]), codigos: null, semCusto: false, soLigar: false } as any;

  test("o produto novo leva o código; o código do fornecedor continua à parte", () => {
    const l = conferirLinha(item(1), { ...ctx, decisao: { tipo: "novo", nome: "Armação redonda", preco: 120, codigoInterno: " AR-55 " } });
    const [it] = itensDaConferencia([l], false, false);
    expect(it.novo).toMatchObject({ name: "Armação redonda", sku: "AR-55" });
    expect(it.codigoFornecedor).toBe("F1");
    const ligar = itensParaLigar([l], false).novos[0];
    expect(ligar).toMatchObject({ sku: "AR-55", supplier_code: "F1" });
    const sem = conferirLinha(item(2), { ...ctx, decisao: { tipo: "novo", nome: "Lente", preco: 50 } });
    expect(itensDaConferencia([sem], false, false)[0].novo).not.toHaveProperty("sku");
  });
});

describe("material de construção", () => {
  const item = { n: 1, descricao: "MANGUEIRA 1/2", codigoFornecedor: "F1", codigoBarras: null, ncm: "39173300", quantidade: 1, custoUnitario: 70, total: 70, unidade: "UN" } as any;

  test("o produto novo leva o código; sem código, o corpo é o de antes", () => {
    const com = montarLinha(item, null, { preco: 90, codigo: "  MG-12 " });
    expect(corpoDoNovo(com)).toMatchObject({ sku: "MG-12" });
    const sem = montarLinha(item, null, { preco: 90 });
    expect(corpoDoNovo(sem)).not.toHaveProperty("sku");
  });
});
