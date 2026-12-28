// ============================================================
// AURA. — "Compro por rolo, vendo por metro": TEXTOS DA TELA (28/12/2026)
//
// Arquivo separado para a revisão do Caio. Origem: o mockup aprovado em
// 28/12 (telas Matcon, Celular-Matcon e as duas do cadastro). Quando um
// texto NÃO está no mockup, o comentário da linha diz "NOVO (fora do mockup)".
// ============================================================
import {
  comArtigo, comDe, ehFeminina, nomeDaMedida, nomesDaMedida, palavraPara, qtdNaMedida, qtdPorExtenso, siglaDaCompra, textoDoCustoUnitario, unidadeDoCampo,
  type Sugestao,
} from "./conversao";
import { fmtQty } from "@/utils/matconUnits";

const pl = (n: number, um: string, varios: string) => n + " " + (n === 1 ? um : varios);
const entra = (n: number) => (n > 0 && n < 2 ? "Entra " : "Entram ");
const fechado = (compra: string) => (ehFeminina(compra) ? "fechada" : "fechado");
/** "2,32 metros quadrados", "100 metros". */
const tantos = (n: number, sigla: string) => fmtQty(n) + " " + (n > 0 && n < 2 ? nomeDaMedida(sigla) : nomesDaMedida(sigla));

export const TC = {
  // ── A frase ────────────────────────────────────────────────
  comproPor: "Compro por",
  chegaram: "· chegaram",
  // Quando a frase quebra em duas linhas (celular).
  chegaramAbaixo: "Chegaram",
  rs: "· R$",
  cada: "cada",
  campoCompra: "Como você compra",
  campoQuantidade: "Quantidade que chegou",
  campoValor: "Valor de cada",

  // ── A pergunta ─────────────────────────────────────────────
  perguntaTitulo: (s: Sugestao, compra: string) => s.fechado
    ? "Você vende " + (ehFeminina(compra) ? "a " : "o ") + compra + " " + fechado(compra) + "?"
    : "Cada " + compra + " tem " + tantos(s.fator, s.medida) + "?",
  perguntaTexto: (s: Sugestao, compra: string, quantidade: number, noCadastro?: boolean) => {
    // NOVO (fora do mockup): no cadastro não há nota, o número saiu do nome.
    if (s.de === "cadastro") {
      // NOVO (fora do mockup): a nota veio em outra embalagem.
      return "No cadastro deste produto, cada " + (s.compraGuardada || compra) + " tem " + tantos(s.fator, s.medida) + ".";
    }
    if (s.fechado) {
      const oQue = "O " + qtdNaMedida(s.fator, s.medida) + (noCadastro ? " do nome" : " da nota") + " parece ser ";
      // NOVO (fora do mockup): barra, em que o número é o tamanho dela.
      return oQue + (s.medida === "kg" ? "o peso " : "o tamanho ") + (ehFeminina(compra) ? "da " : "do ") + compra + ".";
    }
    // NOVO (fora do mockup): a nota traz a segunda medida num campo próprio.
    if (s.de === "nota") return "A nota diz " + tantos(Math.round(s.fator * quantidade * 1000) / 1000, s.medida) + " em " + qtdPorExtenso(quantidade, compra) + ".";
    return noCadastro ? "O nome traz \"" + (s.trecho || "") + "\"." : "A nota traz \"" + (s.trecho || "") + "\" no nome.";
  },
  // NOVO (fora do mockup): no cadastro, antes de dizer quanto chegou.
  simSemQuantidade: (fator: number, sigla: string) => "Sim: " + tantos(fator, sigla),
  simFechadoSemQuantidade: (compra: string) => "Sim: vendo " + (ehFeminina(compra) ? "a " : "o ") + compra + " " + fechado(compra),
  simEntram: (n: number, sigla: string) => "Sim: " + entra(n).toLowerCase() + qtdNaMedida(n, sigla),
  simFechado: (n: number, compra: string) => "Sim: " + entra(n).toLowerCase() + qtdPorExtenso(n, compra),
  naoFechada: "Não: vendo a embalagem fechada",
  naoPorMedida: (sigla: string) => "Não: vendo por " + nomeDaMedida(sigla),
  outroNumero: "É outro número",

  // ── A conversão ────────────────────────────────────────────
  cadaTem: (compra: string) => "Cada " + compra + " tem",
  campoFator: "Quanto vem em cada",
  medida: (sigla: string) => nomesDaMedida(sigla),
  trocarMedida: (sigla: string) => "Trocar a medida de venda, hoje " + nomesDaMedida(sigla),
  digaQuanto: (compra: string) => "Diga quanto vem em cada " + compra + ".",
  resultado: ({ entram, sigla, custo, estoque }: { entram: number; sigla: string; custo: number | null; estoque: number | null }) =>
    entra(entram) + qtdNaMedida(entram, sigla) + " no estoque"
    + (custo !== null ? " · custo R$ " + textoDoCustoUnitario(custo) + " " + comArtigo(sigla) : "")
    + (estoque !== null ? " · estoque de " + fmtQty(estoque) + " para " + qtdNaMedida(Math.round((estoque + entram) * 1000) / 1000, sigla) : ""),
  // NOVO (fora do mockup): no cadastro, sem dizer quanto chegou.
  resultadoSemQuantidade: (compra: string, fator: number, sigla: string) => "Cada " + compra + " entra como " + qtdNaMedida(fator, sigla) + " no estoque.",
  // NOVO (fora do mockup): o servidor não guarda a data da confirmação ("na nota de 14/11").
  jaGuardada: "Esta conversão já está no cadastro do produto.",
  venderFechada: "Vendo a embalagem fechada, sem conversão",
  // NOVO (fora do mockup; texto da Nina, 28/12): a unidade de venda mudou num
  // produto que já existe. A Aura não refaz estoque nem preço: só avisa.
  mesmosNumeros: ({ estoque, preco, sigla }: { estoque: number | null; preco: string | null; sigla: string }): string | null => {
    const partes = [estoque ? "O estoque (" + fmtQty(estoque) + ")" : "", preco ? (estoque ? "o" : "O") + " preço (R$ " + preco + ")" : ""].filter(Boolean);
    if (!partes.length) return null;
    const dois = partes.length === 2;
    return partes.join(" e ") + (dois ? " continuam com os mesmos números" : " continua com o mesmo número")
      + ", agora por " + nomeDaMedida(sigla) + ". Confira" + (dois ? " os dois" : "") + " antes de salvar.";
  },

  // ── Fechada ────────────────────────────────────────────────
  fechada: ({ quantidade, compra, custo, estoque, unidadeDoEstoque }: { quantidade: number; compra: string; custo: number | null; estoque: number | null; unidadeDoEstoque: string }) =>
    entra(quantidade) + qtdPorExtenso(quantidade, compra) + " no estoque"
    + (custo !== null ? " · custo R$ " + textoDoCustoUnitario(custo) + " cada" : "")
    + (estoque !== null ? " · estoque de " + fmtQty(estoque) + " para " + qtdNaMedida(Math.round((estoque + quantidade) * 1000) / 1000, unidadeDoEstoque) : "") + ".",
  // NOVO (fora do mockup): no cadastro, sem dizer quanto chegou.
  fechadaSemQuantidade: "Você vende do mesmo jeito que compra.",
  abrirConversao: "Compro de um jeito e vendo de outro",

  // ── Cartão da nota ─────────────────────────────────────────
  nome: "Nome na sua loja",
  nomeVazio: "Nome do produto",
  naNota: (linha: string) => "Na nota: " + linha,
  produtoNovo: "Produto novo",
  jaNaLoja: "Já está na sua loja",
  situacao: {
    pergunta: "1 pergunta", numero: "Falta o número", preco: "Falta o preço", ok: "Pronto",
    // NOVO (fora do mockup)
    quantidade: "Falta a quantidade", fora: "Fica de fora",
  },
  precoDaMedida: (sigla: string) => "Preço de venda " + comDe(sigla) + " R$",
  precoDeCada: (compra: string) => "Preço de venda de cada " + compra + " R$",
  voceVende: (preco: string, sigla: string) => "Você vende a R$ " + preco + " " + comArtigo(sigla) + ".",
  // O mockup diz "Avisar quando restar"; o aviso ainda não existe.
  minimo: "Estoque mínimo",
  // NOVO (fora do mockup): o que a conferência já deixava mudar.
  maisDetalhes: "Categoria, cor e NCM",
  menosDetalhes: "Fechar os detalhes",
  ncm: "Código do produto na nota (NCM)",
  categoria: "Categoria",
  semCategoria: "Sem categoria",
  cor: "Cor",
  lote: "Lote e tonalidade",
  bitola: "Bitola",
  deixarDeFora: "Deixar de fora",
  ficaDeFora: "Este item não entra no estoque.",
  trazerDeVolta: "Trazer de volta",
  eOutroProduto: "Não é este produto: cadastrar um novo",
  eEsteProduto: "É o produto que já está na loja",

  // ── Janela ─────────────────────────────────────────────────
  titulo: "Chegou mercadoria",
  subtitulo: (loja: string) => "Entrada na loja " + loja,
  // NOVO (fora do mockup): sem o nome da loja à mão.
  subtituloSemLoja: "Entrada no estoque",
  faixa: (passo: 3 | 4, fornecedor: string, numero: string) =>
    "Passo " + passo + " de 4 · " + (passo === 3 ? "Conferir" : "Pronto")
    + (fornecedor || numero ? " · " + [fornecedor, numero ? "nota " + numero : ""].filter(Boolean).join(", ") : ""),
  fechar: "Fechar",
  resumo: (itens: number, conv: number) => "A nota tem " + pl(itens, "item", "itens") + "."
    + (conv ? " Em " + conv + (itens === 1 ? "" : " deles") + " você compra de um jeito e vende de outro." : ""),
  tiles: { itens: "Itens na nota", conv: "Com conversão", falta: "Falta decidir", total: "Total da compra" },
  apoio: "A Aura guarda a conversão de cada produto. Na próxima nota ele já chega convertido.",
  // NOVO (fora do mockup): quando a próxima nota pode não reconhecer o produto.
  apoioSemPromessa: "A Aura guarda a conversão no cadastro de cada produto.",
  // NOVO (fora do mockup)
  carregando: "Abrindo os produtos da sua loja…",
  semProdutos: "Não conseguimos abrir os produtos da sua loja. Sem eles, a nota pode cadastrar de novo o que você já tem.",
  tentarDeNovo: "Tentar de novo",
  categoriaDosNovos: "Categoria dos produtos novos",
  escolher: "Escolher",

  // ── Rodapé ─────────────────────────────────────────────────
  falta: (respostas: number, precos: number) => {
    const partes: string[] = [];
    if (respostas) partes.push(pl(respostas, "resposta", "respostas"));
    if (precos) partes.push(pl(precos, "preço", "preços"));
    return (respostas + precos === 1 ? "Falta " : "Faltam ") + partes.join(" e ");
  },
  conferido: "Tudo conferido.",
  darEntrada: (n: number) => "Dar entrada em " + pl(n, "item", "itens"),
  // NOVO (fora do mockup)
  nadaEntra: "Nenhum item vai entrar.",
  gravando: (feitos: number, total: number) => "Dando entrada: " + feitos + " de " + total,
  sairPergunta: "Sair sem dar entrada? O que você respondeu se perde.",
  sair: "Sair",
  continuar: "Continuar aqui",

  // ── Pronto ─────────────────────────────────────────────────
  entrou: "Entrou no estoque",
  // NOVO (fora do mockup)
  nadaEntrou: "Nada entrou no estoque",
  naoEntraram: (nomes: string[]) => (nomes.length === 1 ? "Não entrou: " : "Não entraram: ") + nomes.join(", ")
    + ". Confira o estoque antes de importar de novo, para não somar duas vezes.",
  loteNaoGravou: (nomes: string[]) => "O estoque entrou, mas o lote não foi guardado em: " + nomes.join(", ") + ".",
  proximaNota: "Na próxima nota destes produtos, a conversão já vem pronta. Você continua podendo mudar.",
  // NOVO (fora do mockup): sem o código do fornecedor ligado e com o nome mudado, a próxima nota não acha o produto.
  conversaoGuardada: "A conversão ficou guardada no cadastro de cada produto. Você continua podendo mudar.",
};

/** O que acompanha o campo do mínimo: "m", "rolos". */
export const unidadeDoMinimo = (compra: string, sigla: string, convertida: boolean) =>
  convertida ? unidadeDoCampo(sigla) : siglaDaCompra(compra) === "un" ? "un" : palavraPara(2, compra);
