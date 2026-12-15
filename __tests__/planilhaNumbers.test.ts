// ============================================================
// Importação aceita planilha do Numbers (.numbers) — 14/12/2026.
//
// Caso real: a Lulume mandou a lista de produtos feita no Numbers (Mac),
// e o arquivo chegou SEM extensão. Antes, lerArquivoPlanilha decidia pelo
// nome: só .xlsx/.xls iam para o SheetJS; o resto era lido como texto
// (CSV) e o zip virava lixo. Agora decide pelo conteúdo (ehPlanilhaBinaria)
// e o SheetJS que já está no app abre o .numbers.
//
// O arquivo de teste é sintético (gerado com numbers-parser), com o
// cabeçalho do modelo de entrada de mercadoria.
// ============================================================
import fs from "fs";
import path from "path";
import * as XLSX from "xlsx";
import { ACEITA_PLANILHA, PLANILHA_ILEGIVEL, ehPlanilhaBinaria, escolherAba, lerLinhasDaMatriz, limparNumerosDaMatriz } from "@/utils/importPlanilha";
import { itensDaPlanilha } from "@/components/screens/estoque/chegou/origemPlanilha";

const ARQUIVO = path.join(__dirname, "fixtures", "planilha-numbers.numbers");
const bytes = (...b: number[]) => new Uint8Array(b);

describe("ehPlanilhaBinaria", () => {
  test("pela extensão: xlsx, xls e numbers", () => {
    expect(ehPlanilhaBinaria("produtos.xlsx", bytes())).toBe(true);
    expect(ehPlanilhaBinaria("PRODUTOS.XLS", bytes())).toBe(true);
    expect(ehPlanilhaBinaria("lista.numbers", bytes())).toBe(true);
  });

  test("pelo conteúdo quando o nome não diz: zip (xlsx/numbers) e OLE2 (xls)", () => {
    expect(ehPlanilhaBinaria("Documento_de_Atendimento_Aura", bytes(0x50, 0x4b, 0x03, 0x04))).toBe(true);
    expect(ehPlanilhaBinaria("planilha", bytes(0xd0, 0xcf, 0x11, 0xe0))).toBe(true);
  });

  test("CSV e texto continuam indo pelo caminho de texto", () => {
    expect(ehPlanilhaBinaria("produtos.csv", new Uint8Array(Buffer.from("nome;preco")))).toBe(false);
    // .txt que por acaso começa com "PK" é zip mesmo? Não: só os bytes 50 4B contam, e "PK" em texto É 50 4B —
    // arquivo de texto que começa com as letras PK seria tentado como planilha; o SheetJS falha e o
    // lojista vê a mensagem de arquivo ilegível. Aceito: CSV de produtos começa pelo cabeçalho.
    expect(ehPlanilhaBinaria("lista.txt", new Uint8Array(Buffer.from("nome")))).toBe(false);
    expect(ehPlanilhaBinaria("vazio.csv", bytes())).toBe(false);
  });
});

describe("limparNumerosDaMatriz", () => {
  test("tira o ruído de ponto flutuante e não mexe em texto nem em número limpo", () => {
    expect(limparNumerosDaMatriz([[12.000000000000002, 0.1 + 0.2, 7.44, "7,44", "", 1234567.89, 0.0333]]))
      .toEqual([[12, 0.3, 7.44, "7,44", "", 1234567.89, 0.0333]]);
  });
});

describe("arquivo .numbers de verdade", () => {
  test("o seletor mostra .numbers e a mensagem de erro cita o Numbers", () => {
    expect(ACEITA_PLANILHA.split(",")).toEqual(expect.arrayContaining([".numbers", ".xlsx", ".xls", ".csv"]));
    expect(PLANILHA_ILEGIVEL).toContain("Numbers");
  });

  test("começa com PK e passa pelo mesmo caminho do .xlsx até virar itens", () => {
    const buf = fs.readFileSync(ARQUIVO);
    expect(ehPlanilhaBinaria("sem-extensao", new Uint8Array(buf.subarray(0, 4)))).toBe(true);

    // mesmos passos de lerArquivoPlanilha (ver modeloProdutos.test.tsx sobre o import dinâmico)
    const wb = XLSX.read(buf, { type: "buffer" });
    const abas = wb.SheetNames.map(nome => ({
      nome,
      matriz: limparNumerosDaMatriz(XLSX.utils.sheet_to_json(wb.Sheets[nome], { header: 1, raw: true, defval: "" }) as unknown[][]),
    }));
    const escolhida = escolherAba(abas)!;
    const lidas = lerLinhasDaMatriz(escolhida.matriz);
    expect(lidas.cabecalho.filter(Boolean)).toEqual(["nome", "codigo", "codigo de barras", "quantidade", "custo"]);
    expect(lidas.rows).toHaveLength(2);

    const r = itensDaPlanilha(escolhida.matriz);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.semQuantidade).toBe(false);
    expect(r.itens.map(i => [i.descricao, i.codigoFornecedor, i.codigoBarras, i.quantidade, i.custoUnitario])).toEqual([
      ["Body manga curta (teste) M", "REF-1", "7890000000017", 3, 12],
      ["Conjunto body e short (teste) G", "REF-2", null, 2, 20],
    ]);
  });
});
