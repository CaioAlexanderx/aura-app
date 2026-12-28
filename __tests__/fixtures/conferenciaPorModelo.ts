// Exemplo de ConferenciaPorModelo para os testes de tela (dados inventados).
// Uma nota da "Malharia Girassol" com: modelo novo com pergunta de estampa,
// modelo da loja com pergunta de tamanho, modelo novo com NCM por tamanho,
// produtos soltos da loja e uma linha sem cor e tamanho.
import { indexarProdutos } from "@/components/screens/estoque/chegou/chegouRegras";
import { montarConferencia } from "@/components/screens/estoque/chegou/modelos/resumir";
import type { Celula, ConferenciaPorModelo, ItemDoModeloNaNota, Modelo, VarianteDaLoja } from "@/components/screens/estoque/chegou/modelos/tipos";

export function conferenciaDeExemplo(): ConferenciaPorModelo {
  let n = 0;
  const itens: ItemDoModeloNaNota[] = [];
  const cel = (descricao: string, corId: string | null, tamanho: string | null, quantidade: number, custo: number, ncm: string | null, mais: Partial<Celula> = {}): Celula => {
    n++;
    const total = Math.round(quantidade * custo * 100) / 100;
    itens.push({ n, descricao, codigoFornecedor: "F" + n, codigoBarras: String(7890000000000 + n), ncm, quantidade, custoUnitario: custo, total });
    return {
      corId, tamanho, quantidade, quantidadeDaNota: quantidade, custo, custoDaNota: custo, barras: String(7890000000000 + n), codigoFornecedor: "F" + n,
      ncm, cest: null, ncmOrigem: ncm ? "nota" : null, preco: null, minimo: null, variantId: null, estoqueAtual: null, linhasDaNota: [n],
      produtoId: null, descricao, totalDaNota: total, lote: null, ...mais,
    };
  };
  const modelo = (m: Partial<Modelo> & Pick<Modelo, "id" | "nome" | "celulas">): Modelo => ({
    produtoId: null, categoria: null, preco: null, minimo: null, cores: [], tamanhos: [], perguntas: [], leitura: [], foraDaEntrada: false,
    situacao: "pronto", tipo: "novo", achadoPor: null, tamanhosNovos: [], grade: null, naoAgrupado: false, separado: null, juntado: null,
    nomeOriginal: m.nome, original: null, ...m,
  });

  const regata = modelo({
    id: "regata", nome: "Macaquinho regata estampado",
    cores: [{ id: "abstrato", nome: "Abstrato 2611", hex: null }, { id: "floral", nome: "Floral 3307", hex: null }],
    tamanhos: ["P", "M", "G"],
    celulas: [["abstrato", "AB2611 ABSTRATO 2611"], ["floral", "FL3307 FLORAL 3307"]].flatMap(([c, t]) =>
      ["P", "M", "G"].map((tam) => cel("MACAQUINHO REGATA ESTAMPADO " + tam + " " + t, c, tam, 2, 23.5, "61112000"))),
    leitura: [
      { texto: "MACAQUINHO REGATA ESTAMPADO", papel: "nome" }, { texto: "P", papel: "tamanho" },
      { texto: "AB2611", papel: "codigo" }, { texto: "ABSTRATO 2611", papel: "cor" },
    ],
    perguntas: [{
      id: "estampa", tipo: "estampa", texto: "O número faz parte do nome da estampa?", apoio: 'A nota traz "ABSTRATO 2611" e "FLORAL 3307".',
      opcoes: [{ id: "sim", rotulo: "Sim: Abstrato 2611" }, { id: "nao", rotulo: "Não: só Abstrato" }], resposta: null,
      dito: { sim: "O número faz parte do nome da estampa.", nao: "O número ficou de fora do nome da estampa." },
    }],
  });

  const grade: VarianteDaLoja[] = ["1T", "2T", "3T"].map((tamanho) => ({
    id: "v-branco-" + tamanho, cor: "Branco", hex: "#FFFFFF", tamanho, estoque: 3, barras: null, preco: null, minimo: null, ncm: null, cest: null, ncmOrigem: null,
  }));
  const conjunto = modelo({
    id: "conjunto", nome: "Conjunto masculino 31476", produtoId: "prod-31476", tipo: "grade", achadoPor: "codigo_fornecedor", preco: 79.9, grade,
    original: { nome: "Conjunto masculino 31476", preco: 79.9, minimo: null },
    cores: [{ id: "branco", nome: "Branco", hex: "#FFFFFF" }], tamanhos: ["1T", "2", "3T"], tamanhosNovos: [],
    celulas: ["1T", "2", "3T"].map((tam) => {
      const v = grade.find((x) => x.tamanho === tam);
      return cel("CONJUNTO MASCULINO 31476 BC BRANCO " + tam, "branco", tam, 2, 29.9, "61112000", { variantId: v ? v.id : null, estoqueAtual: v ? v.estoque : 0 });
    }),
    leitura: [
      { texto: "CONJUNTO MASCULINO 31476", papel: "nome" }, { texto: "BC", papel: "codigo" }, { texto: "BRANCO", papel: "cor" }, { texto: "1T", papel: "tamanho" },
    ],
    perguntas: [{
      id: "tamanho:2", tipo: "tamanho", texto: "O tamanho 2 da nota é o 2T da sua loja?", apoio: "Este modelo já tem 1T, 2T e 3T na sua loja. Na nota veio 2.",
      opcoes: [{ id: "mesmo", rotulo: "É o mesmo: somar no 2T" }, { id: "outro", rotulo: "É outro: criar o tamanho 2" }], resposta: null,
      dito: { mesmo: "O 2 da nota soma no 2T.", outro: "O 2 entra como tamanho novo." },
    }],
  });

  const body = modelo({
    id: "body", nome: "Body manga longa canelado",
    cores: [{ id: "branco", nome: "Branco", hex: "#FFFFFF" }, { id: "mescla", nome: "Cinza mescla", hex: null }],
    tamanhos: ["RN", "P", "1", "2", "8"],
    celulas: [["branco", "101100 BRANCO"], ["mescla", "101200 CINZA MESCLA"]].flatMap(([c, t]) =>
      ["RN", "P", "1", "2", "8"].filter((tam) => !(c === "mescla" && tam === "RN")).map((tam) =>
        cel("BODY MANGA LONGA CANELADO " + tam + " " + t, c, tam, 3, tam === "8" ? 19.9 : 16.9, tam === "2" || tam === "8" ? "61091000" : "61112000"))),
    leitura: [
      { texto: "BODY MANGA LONGA CANELADO", papel: "nome" }, { texto: "RN", papel: "tamanho" }, { texto: "101100", papel: "codigo" }, { texto: "BRANCO", papel: "cor" },
    ],
  });

  const calca = modelo({
    id: "calca", nome: "Calça moletom básica", tipo: "soltos", achadoPor: "codigo_barras",
    cores: [{ id: "cinza", nome: "Cinza", hex: "#9AA0A6" }], tamanhos: ["4", "6"],
    celulas: ["4", "6"].map((tam) => cel("CALCA MOLETOM BASICA " + tam + " 330201 CINZA", "cinza", tam, 3, 34.9, "61034200", { produtoId: "calca-" + tam, estoqueAtual: 2 })),
    leitura: [
      { texto: "CALCA MOLETOM BASICA", papel: "nome" }, { texto: "4", papel: "tamanho" }, { texto: "330201", papel: "codigo" }, { texto: "CINZA", papel: "cor" },
    ],
  });

  const laco = modelo({
    id: "laco", nome: "LACO DE GORGURAO SORTIDO", tipo: "unico",
    celulas: [cel("LACO DE GORGURAO SORTIDO", null, null, 12, 3.2, "62171000")],
    leitura: [{ texto: "LACO DE GORGURAO SORTIDO", papel: "nome" }],
  });

  return montarConferencia(
    [regata, conjunto, body, calca, laco],
    { itens, indice: indexarProdutos([]), regras: { versao: 1 }, opcoes: {} },
    false,
    { passos: [] },
  );
}
