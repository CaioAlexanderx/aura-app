// ============================================================
// AURA. — Importar planilha: variações escondidas no nome (15/12/2026)
//
// Fluxo inteiro do hook + modal, com o backend de mentira:
//   1. a 1ª prévia (dry_run) vem como sempre; o bloco "Encontramos N
//      produtos…" aparece, com tudo DESMARCADO, e o Importar manda as
//      linhas como vieram (nada muda sem a lojista marcar);
//   2. marcou: Importar trava até "Juntar"; "Juntar" refaz a prévia com
//      Nome do modelo + Cor + Tamanho nas linhas marcadas (column_map com
//      as colunas novas) e o Importar grava exatamente essas linhas;
//   3. a correção da lojista (nome do modelo, tamanho) vai junto;
//   4. linha que já existe na loja (duplicata 'banco') nunca entra num grupo;
//   5. planilha sem nada disso: sem bloco, modal de hoje.
// ============================================================
jest.mock("@/components/Icon", () => ({ Icon: "Icon" }));
jest.mock("expo-font", () => ({ useFonts: () => [true, null], loadAsync: jest.fn(), isLoaded: () => true }));
jest.mock("@/components/karate/FpktLogo", () => ({ FpktLogo: () => null, default: () => null }));
jest.mock("@/components/Toast", () => ({ toast: { success: jest.fn(), error: jest.fn() } }));
jest.mock("@/services/api", () => ({ BASE_URL: "http://api" }));
jest.mock("@/stores/auth", () => ({ useAuthStore: () => ({ company: { id: "c1" }, token: "t" }) }));
jest.mock("@/hooks/useLojasDoLote", () => ({
  useLojasDoLote: () => ({ campo: { modo: "uma" }, escolhidas: [], estoqueEm: null, corpo: () => null }),
}));
jest.mock("./../components/screens/estoque/LojasDoLote", () => ({ EscolhaDeLojasDoLote: () => null }));
jest.mock("./../components/screens/estoque/BaixarModelo", () => ({ BaixarModelo: () => null }));
const mockLer = jest.fn();
jest.mock("@/hooks/useServerImport", () => ({
  lerArquivoPlanilha: (...a: any[]) => mockLer(...a),
  MAX_FILE_SIZE: 5 * 1024 * 1024,
  MAX_ROWS: 6000,
  ACEITA_PLANILHA: ".xlsx,.xls,.numbers,.csv,.tsv,.txt",
  PLANILHA_ILEGIVEL: "Não conseguimos ler essa planilha.",
}));

import React from "react";
import renderer, { act } from "react-test-renderer";
import { useImportProdutos } from "@/hooks/useImportProdutos";
import { ImportPlanilhaModal } from "@/components/screens/estoque/ImportPlanilhaModal";

function texto(node: any): string {
  if (node == null || node === false) return "";
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(texto).join("");
  return texto(node.children);
}
const porId = (tree: any, id: string) => tree.root.findAll((n: any) => n.props && n.props.testID === id && typeof n.type !== "string")[0]
  || tree.root.findAll((n: any) => n.props && n.props.testID === id)[0];
const temId = (tree: any, id: string) => tree.root.findAll((n: any) => n.props && n.props.testID === id).length > 0;

const CAB = ["NOME", "PREÇO", "ESTOQUE"];
const LINHAS = [
  ["BODY MANGA CURTA EM SUEDINE M 120722 BAUNILHA", "39,90", "2"],
  ["BODY MANGA CURTA EM SUEDINE P 120722 BAUNILHA", "39,90", "1"],
  ["BODY MANGA CURTA EM SUEDINE G 000101 BRANCO ESPECIAL", "39,90", "3"],
  ["BODY MANGA CURTA EM SUEDINE M 000101 BRANCO ESPECIAL", "39,90", "1"],
  ["CONJ CAMISETA SUEDINE E BERMUDA 000101 2 BRANCO ESPECIAL", "59,90", "1"],
  ["CONJ CAMISETA SUEDINE E BERMUDA 000101 4 BRANCO ESPECIAL", "59,90", "1"],
  ["CANECA DE PORCELANA", "20", "5"],
];
const MAPA = { NOME: "name", "PREÇO": "price", ESTOQUE: "stock_qty" };

let corpos: any[] = [];
let respostaExtra: (corpo: any) => Record<string, unknown> = () => ({});

beforeEach(() => {
  corpos = [];
  respostaExtra = () => ({});
  mockLer.mockReset().mockImplementation(async () => ({
    matrix: [CAB, ...LINHAS], linhaDoArquivo: (i: number) => i + 1, nomeAba: "Produtos", primeiraAba: true,
  }));
  (global as any).fetch = jest.fn(async (_url: string, init: any) => {
    const corpo = JSON.parse(init.body);
    corpos.push(corpo);
    const n = corpo.rows.length;
    return {
      ok: true,
      json: async () => ({
        total: n, valid: n, error_count: 0, errors: [], duplicatas: [],
        suggested_map: corpo.column_map || MAPA, preview: [], a_importar: n,
        ...(corpo.dry_run ? {} : { saved: n }),
        ...respostaExtra(corpo),
      }),
    };
  });
});

let ctl: ReturnType<typeof useImportProdutos>;
function Tela() {
  ctl = useImportProdutos();
  return (
    <ImportPlanilhaModal
      fase={ctl.fase} resumo={ctl.resumo} resultado={ctl.resultado} erro={ctl.erro} nomeArquivo={ctl.nomeArquivo}
      onImportar={ctl.importar} onFechar={ctl.fechar} onBaixarProblemas={ctl.baixarProblemas}
      variacoes={ctl.variacoes}
    />
  );
}

async function abrirPlanilha(): Promise<renderer.ReactTestRenderer> {
  let tree!: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<Tela />); });
  const input: any = { click: jest.fn(), files: [{ name: "lulume.xlsx", size: 100 }] };
  const criar = jest.spyOn(document, "createElement").mockImplementation(() => input);
  act(() => { ctl.escolherArquivo(); });
  criar.mockRestore();
  await act(async () => { input.onchange(); await new Promise((r) => setTimeout(r, 60)); });
  return tree;
}

async function tocar(tree: any, id: string) {
  await act(async () => { porId(tree, id).props.onPress(); await new Promise((r) => setTimeout(r, 0)); });
}

test("sugere os grupos, tudo desmarcado; sem marcar, importa as linhas como vieram", async () => {
  const tree = await abrirPlanilha();
  expect(ctl.fase).toBe("conferindo");
  expect(corpos[0]).toMatchObject({ dry_run: true });
  expect(corpos[0].column_map).toBeUndefined();

  const bloco = texto(porId(tree, "import-variacoes").children);
  expect(bloco).toContain("Encontramos 6 produtos que parecem 2 modelos em cores e tamanhos diferentes");
  expect(bloco).toContain("BODY MANGA CURTA EM SUEDINE");
  expect(bloco).toContain("2 cores × 3 tamanhos = 6 variações");
  expect(bloco).toContain("CONJ CAMISETA SUEDINE E BERMUDA 000101 BRANCO ESPECIAL");
  expect(ctl.variacoes!.marcados).toEqual([]);
  expect(ctl.variacoes!.pendentes).toBe(false);
  expect(porId(tree, "import-confirmar").props.disabled).toBe(false);

  await tocar(tree, "import-confirmar");
  const gravou = corpos[corpos.length - 1];
  expect(gravou.dry_run).toBeUndefined();
  expect(gravou.rows[0].NOME).toBe("BODY MANGA CURTA EM SUEDINE M 120722 BAUNILHA");
  expect(Object.keys(gravou.rows[0])).toEqual(CAB);
});

test("marcou: Importar espera; Juntar refaz a prévia e Importar grava as linhas juntadas", async () => {
  const tree = await abrirPlanilha();
  await tocar(tree, "variacoes-marcar-g1");
  expect(ctl.variacoes!.pendentes).toBe(true);
  expect(porId(tree, "import-confirmar").props.disabled).toBe(true);
  expect(texto(porId(tree, "import-rodape").children)).toContain("Juntar");

  respostaExtra = (c) => (c.dry_run && c.column_map ? {
    grade: { modelos: 1, variacoes: 6, linhas: 4, itens: [{ nome: "BODY MANGA CURTA EM SUEDINE", variacoes: 6, cores: ["BAUNILHA", "BRANCO ESPECIAL"], tamanhos: ["P", "M", "G"], linhas: [0, 1, 2, 3] }] },
    a_importar: 4,
  } : {});
  await tocar(tree, "variacoes-juntar");
  const previa = corpos[corpos.length - 1];
  expect(previa.dry_run).toBe(true);
  expect(previa.column_map).toEqual({ ...MAPA, "Cor (do nome)": "color", "Tamanho (do nome)": "size" });
  expect(previa.rows[0]).toEqual({ NOME: "BODY MANGA CURTA EM SUEDINE", "PREÇO": "39,90", ESTOQUE: "2", "Cor (do nome)": "BAUNILHA", "Tamanho (do nome)": "M" });
  expect(previa.rows[2]).toMatchObject({ NOME: "BODY MANGA CURTA EM SUEDINE", "Cor (do nome)": "BRANCO ESPECIAL", "Tamanho (do nome)": "G" });
  // as outras linhas não mudam
  expect(previa.rows[4]).toEqual({ NOME: "CONJ CAMISETA SUEDINE E BERMUDA 000101 2 BRANCO ESPECIAL", "PREÇO": "59,90", ESTOQUE: "1" });
  expect(previa.rows[6].NOME).toBe("CANECA DE PORCELANA");

  expect(ctl.variacoes!.pendentes).toBe(false);
  expect(ctl.variacoes!.juntados).toBe(1);
  expect(texto(porId(tree, "import-grade").children)).toContain("1 modelo com 6 variações");
  expect(porId(tree, "import-confirmar").props.disabled).toBe(false);

  await tocar(tree, "import-confirmar");
  const gravou = corpos[corpos.length - 1];
  expect(gravou.dry_run).toBeUndefined();
  expect(gravou.rows).toEqual(previa.rows);
  expect(gravou.column_map).toEqual(previa.column_map);
});

test("a correção da lojista (nome do modelo, tamanho) vai para a prévia", async () => {
  const tree = await abrirPlanilha();
  await tocar(tree, "variacoes-marcar-g2");
  await tocar(tree, "variacoes-abrir-g2");
  act(() => { porId(tree, "variacoes-modelo-g2").props.onChangeText("CONJUNTO CAMISETA E BERMUDA SUEDINE"); });
  act(() => { ctl.variacoes!.editarLinha("g2", 5, "tamanho", "4T"); });
  await tocar(tree, "variacoes-juntar");
  const previa = corpos[corpos.length - 1];
  expect(previa.rows[4]).toMatchObject({ NOME: "CONJUNTO CAMISETA E BERMUDA SUEDINE", "Tamanho (do nome)": "2" });
  expect(previa.rows[5]).toMatchObject({ NOME: "CONJUNTO CAMISETA E BERMUDA SUEDINE", "Tamanho (do nome)": "4T" });
  // uma cor só no grupo: nenhuma coluna de cor nova
  expect(previa.column_map["Cor (do nome)"]).toBeUndefined();

  // desmarcar tudo depois de juntar: "Desfazer junção" volta às linhas da planilha
  await tocar(tree, "variacoes-marcar-g2");
  expect(texto(porId(tree, "variacoes-juntar").children)).toContain("Desfazer junção");
  await tocar(tree, "variacoes-juntar");
  const volta = corpos[corpos.length - 1];
  expect(volta.rows[4].NOME).toBe("CONJ CAMISETA SUEDINE E BERMUDA 000101 2 BRANCO ESPECIAL");
  expect(ctl.variacoes!.pendentes).toBe(false);
  expect(ctl.variacoes!.juntados).toBe(0);
});

test("linha que já existe na loja não entra em grupo nenhum", async () => {
  respostaExtra = (c) => (c.dry_run && !c.column_map ? {
    duplicatas: [{ index: 0, origem: "banco", criterio: "nome_unidade_marca", name: LINHAS[0][0] }],
    a_importar: 6,
  } : {});
  await abrirPlanilha();
  const body = ctl.variacoes!.grupos.find((g) => g.modelo === "BODY MANGA CURTA EM SUEDINE")!;
  expect(body.linhas.map((l) => l.index)).toEqual([1, 2, 3]);
});

test("planilha sem cor/tamanho no nome: sem bloco, modal de hoje", async () => {
  mockLer.mockImplementation(async () => ({
    matrix: [CAB, ["CIMENTO CP II 50KG", "39", "10"], ["AREIA MEDIA", "120", "3"]], linhaDoArquivo: (i: number) => i + 1, nomeAba: null, primeiraAba: true,
  }));
  const tree = await abrirPlanilha();
  expect(ctl.variacoes).toBeNull();
  expect(temId(tree, "import-variacoes")).toBe(false);
  expect(porId(tree, "import-confirmar").props.disabled).toBe(false);
});
