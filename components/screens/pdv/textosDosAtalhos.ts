// ============================================================
// Textos do p-155 (17/11/2026): etiquetas de tecla, botão "Atalhos", dica
// da busca e a legenda. Todos aqui, para trocar fácil: as palavras ainda são
// proposta do Caio (mockup "Caixa e Troca", seção 2, tabela "Caixa
// (Parte 1)"). As TECLAS não moram aqui: vêm de utils/atalhosDoCaixa.
//
// Fora da legenda, de propósito: "Dividir o pagamento" (Alt+P) está no
// mockup, mas a tecla ainda não existe no Caixa. Entra aqui quando entrar em
// ATALHOS_DO_CAIXA.
// 30/12/2026: a quantidade pelo teclado entrou (↑ ↓ escolhem o item; + e −
// do numérico, ou Alt+↑ ↓, mudam a quantidade dele; Alt+Q abre o campo para
// digitar a quantidade).
// 31/12/2026: "3*" é a quantidade do próximo produto; o * não mexe mais em
// item que já entrou. ↑ com a busca vazia muda um item.
// ============================================================
import type { AcaoDoCaixa, TeclaDeCampo } from "@/utils/atalhosDoCaixa";
import { CTRL_P_IMPRIME_VENDA_ANTERIOR } from "@/utils/atalhosDoCaixa";
import { PAGAMENTO_PELO_TECLADO } from "@/utils/receberNoCaixa";

export type LinhaDaLegenda = {
  texto: string;
  /** Ações do mapa: todas as teclas de cada uma, separadas por "ou". */
  acoes?: AcaoDoCaixa[];
  /** Faixa de ações (Alt+1 a Alt+5): só a primeira e a última, com "a". */
  faixa?: [AcaoDoCaixa, AcaoDoCaixa];
  /** Tecla que o campo trata sozinho. */
  campo?: TeclaDeCampo;
  /** As teclas do campo vão juntas (↑ ↓), sem "ou". */
  juntas?: boolean;
};

export type GrupoDaLegenda = { numero: string; titulo: string; linhas: LinhaDaLegenda[] };

export const TEXTOS_DOS_ATALHOS = {
  botao: "Atalhos",
  botaoA11y: "Ver os atalhos de teclado do Caixa",
  // Dica embaixo da busca, com texto digitado.
  dicaEnter: "coloca na venda",
  dicaSetas: "trocam o destaque",
  dicaEsc: "limpa a busca",
  // A mesma linha, enquanto a quantidade de um item é mudada (↑).
  dicaItemEnter: "confirma",
  dicaItemSetas: "trocam de item",
  dicaItemDel: "tira",
  dicaItemEsc: "volta",
  // Canto do produto destacado.
  adiciona: "adiciona",
  // Legenda.
  titulo: "Atalhos do Caixa",
  subtitulo: "na ordem da venda",
  fechar: "Fechar os atalhos",
  ou: "ou",
  a: "a",
  rodape: PAGAMENTO_PELO_TECLADO
    ? "O Enter sozinho nunca finaliza a venda: com a busca vazia ele abre o pagamento, e só registra depois que alguém escolhe a forma. O Enter do leitor de código de barras não conta. Bipar um produto na tela final também começa a próxima venda."
    : "O Enter sozinho nunca finaliza a venda: é a tecla que o leitor de código de barras manda. Bipar um produto na tela final também começa a próxima venda.",
};

/** A barra embaixo do Caixa (BarraDeTeclas): só o que vale agora. */
export const TEXTOS_DA_BARRA = {
  quantidade: "quantidade do próximo",
  finalizar: "finalizar",
  mexer: "mexer num item",
  maisEMenos: "um a mais, um a menos",
  cliente: "cliente",
  desconto: "desconto",
  colocar: "colocar na venda",
  naLista: "escolher na lista",
  limpar: "limpar",
  itemConfirma: "confirma",
  itemTrocam: "trocam de item",
  itemTira: "tira",
  itemVolta: "volta",
  a: "a",
  forma: "forma de pagamento",
  confirmar: "confirmar",
  voltarAVenda: "voltar à venda",
  novaVenda: "nova venda",
  imprimir: "imprimir",
};

export const LEGENDA_DOS_ATALHOS: GrupoDaLegenda[] = [
  {
    numero: "1", titulo: "Achar o produto", linhas: [
      { texto: "Buscar produto", acoes: ["busca"] },
      { texto: "Quantidade do próximo produto", campo: "quantidadeDoProximo" },
      { texto: "Colocar na venda o produto destacado", campo: "adicionarDestacado" },
      { texto: "Trocar o destaque", campo: "trocarDestaque", juntas: true },
      { texto: "Digitar um código à mão", acoes: ["codigoManual"] },
      { texto: "Limpar a busca", campo: "limparBusca" },
    ],
  },
  {
    numero: "2", titulo: "Ajustar a venda", linhas: [
      { texto: "Mudar um item", acoes: ["itemAcima"] },
      { texto: "Escolher o item no carrinho", acoes: ["itemAcima", "itemAbaixo"] },
      { texto: "Mais um do item escolhido (+ do numérico)", acoes: ["maisUm"] },
      { texto: "Menos um do item escolhido (− do numérico)", acoes: ["menosUm"] },
      { texto: "Digitar a quantidade do item escolhido", acoes: ["digitarQuantidade"] },
      { texto: "Tirar o item que está sendo mudado (duas vezes)", campo: "tirarItem" },
      { texto: "Tirar o último item (duas vezes)", acoes: ["removerUltimo"] },
      { texto: "Desconto", acoes: ["desconto"] },
      { texto: "Cliente", acoes: ["cliente"] },
      { texto: "Vendedora", acoes: ["vendedora"] },
      { texto: "Cupom de desconto", acoes: ["cupom"] },
      { texto: "Troca ou devolução", acoes: ["troca"] },
    ],
  },
  {
    numero: "3", titulo: "Receber", linhas: [
      ...(PAGAMENTO_PELO_TECLADO ? [
        { texto: "Abrir o pagamento (busca vazia)", campo: "abrirReceber" as const },
        { texto: "Escolher a forma, no pagamento", campo: "escolherForma" as const },
        { texto: "Registrar, com a forma escolhida", campo: "confirmarForma" as const },
      ] : []),
      { texto: "Dinheiro, Pix, Débito, Crédito, Crediário", faixa: ["pagamento1", "pagamento5"] },
      { texto: "Finalizar a venda", acoes: ["finalizar"] },
      { texto: "Confirmar o troco", campo: "confirmarTroco" },
    ],
  },
  {
    numero: "4", titulo: "Depois da venda", linhas: [
      { texto: "Começar a próxima venda", acoes: ["novaVenda"] },
      { texto: "Imprimir o cupom", acoes: ["imprimir"] },
      // p-147: Ctrl/⌘+P com a faixa da venda anterior na tela (só com a
      // constante CTRL_P_IMPRIME_VENDA_ANTERIOR ligada).
      ...(CTRL_P_IMPRIME_VENDA_ANTERIOR ? [{ texto: "Imprimir o cupom da venda anterior", acoes: ["imprimirAnterior" as AcaoDoCaixa] }] : []),
      { texto: "Abrir e fechar esta legenda", acoes: ["legenda"] },
    ],
  },
];
