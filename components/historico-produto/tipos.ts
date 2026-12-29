// O histórico do produto como a tela o usa. Quem traduz a resposta do servidor
// para estes tipos é services/historicoProdutoApi.ts, e só ele.
export type GrupoDaLinha = "vendas" | "entradas" | "devolucoes" | "saidas" | "mao" | "canceladas";
export type FiltroDasLinhas = "tudo" | GrupoDaLinha;

/** De quem é a venda, na loja em que ela aconteceu. */
/** `pedido`: é um pedido da loja online, e o `id` é o dele. */
export type VendaCurta = { id: string; numero: number | null; quando: string; loja: string | null; pedido?: { numero: string | null } };
export type Pessoa = { id: string | null; nome: string };
export type VariacaoDaLinha = { id: string | null; rotulo: string; pecas: number; de: number | null; para: number | null };

/** Falta: saiu do estoque. Sobra: entrou. */
export type SentidoDaMudanca = "falta" | "sobra";

export type LinhaDoHistorico = {
  id: string;
  quando: string;
  tipo: string;
  grupo: GrupoDaLinha | null;
  /** Com sinal: +2 entrou, −1 saiu, 0 não mudou. */
  pecas: number;
  /** Quanto o produto ficou tendo depois da linha; null = não dá para saber. */
  ficou: number | null;
  variacoes: VariacaoDaLinha[];
  /** O saldo antes e depois, na mudança de um produto simples. */
  de: number | null;
  para: number | null;
  venda: { id: string; numero: number | null; vendedor: string | null } | null;
  /** A devolução ou a troca, que também abre em Vendas. */
  devolucao: { id: string; numero: number | null } | null;
  pedido: { id: string; numero: string | null } | null;
  loja: string | null;
  /** undefined = quem vê não pode ver clientes; null = venda sem cliente identificado. */
  cliente: Pessoa | null | undefined;
  quem: string | null;
  notaFiscal: string | null;
  fornecedor: string | null;
  outraLoja: string | null;
  kit: string | null;
  /** O que a Aura anotou sozinha no movimento. */
  observacao: string | null;
  motivo: string | null;
  motivoChave: string | null;
  /** O que a pessoa escreveu ao dizer o motivo. */
  recado: string | null;
  semMotivo: boolean;
  /** Mudança que aceita motivo; null = não aceita. */
  historicoId: string | null;
  podeLancarVenda: boolean;
  /** Venda lançada depois, no lugar de uma mudança à mão. `pecas`: quantas da venda são da mudança; null = o servidor não disse. */
  noLugar: { historicoId: string; lancadaEm: string; pecas: number | null } | null;
  /** A venda foi cancelada depois. */
  cancelada: boolean;
  /** A contagem ou a saída foi desfeita. */
  desfeita: boolean;
  /** Aconteceu numa loja que a pessoa não abre: só peças e dia. */
  restrita: boolean;
  /** Vendido sem mexer no estoque (kit montado na hora, venda importada). */
  semEstoque: boolean;
  valor: number | null;
  /** Só quando o servidor manda (quem vê custo). */
  custo: number | null;
  lucro: number | null;
  custoUnitario: number | null;
};

export type ContaDoEstoque = {
  /** Primeiro dia da conta: o do período, ou o do começo do registro. */
  desde: string;
  /** O período começa antes de o registro existir. */
  limitada: boolean;
  doCadastro: boolean;
  tinhaEm: string;
  tinha: number;
  entrou: number;
  vendeu: number;
  voltou: number;
  outras: number;
  esperado: number;
  tem: number;
  /** tem − esperado. */
  diferenca: number;
};

export type ResultadoDoProduto = {
  pecas: number;
  voltaram: number;
  vendas: number;
  faturamento: number;
  precoMedio: number | null;
  ultima: { dia: string; diasSemVender: number; venda: VendaCurta | null; vendedor: string | null } | null;
  /** null = quem vê não pode ver custo. */
  custo: { total: number | null; medio: number | null; lucro: number | null; margem: number | null; tem: boolean } | null;
  barras: Array<{ de: string; ate: string; pecas: number }>;
  barrasPor: "semana" | "mes";
  ritmo: { porSemana: number } | null;
};

/** `variantes`: em "Todas as lojas", a mesma cor e tamanho de cada loja vem junta. */
export type CelulaDaGrade = { id: string; variantes: string[]; ativa: boolean; cor: string | null; corHex: string | null; tamanho: string | null; rotulo: string; vendidas: number; tem: number };
export type QuemComprou = { id: string; nome: string; pecas: number; vendas: VendaCurta[]; total: number };
export type SemCliente = { pecas: number; vendas: VendaCurta[]; total: number };
export type QuemVendeu = { chave: string; nome: string | null; pecas: number; faturamento: number; vendas: VendaCurta[]; total: number };

/** O que dá para fazer nesta tela. Servidor antigo não manda: null, e nenhum botão existe. */
export type AcoesDoHistorico = {
  dizerMotivo: boolean; registrarSaida: boolean; contar: boolean; lancarVenda: boolean;
  /** Peças em condicional, que contam no estoque mas não estão na loja: id da variação ("" no produto simples) → peças. */
  comClientes: Record<string, number>;
};

export type LojaDoProduto = { id: string; nome: string; produto: string; atual: boolean; estoque: number | null };

export type HistoricoDoProduto = {
  produto: {
    id: string; nome: string; categoria: string | null; codigo: string | null; unidade: string | null;
    etiqueta: { menor: number; maior: number } | null;
    estoque: number;
    /** Um estoque só para as lojas do grupo. */
    compartilhado: boolean;
  };
  /** Todas as lojas somadas. */
  todas: boolean;
  loja: { id: string; nome: string } | null;
  lojas: LojaDoProduto[];
  permissoes: { custo: boolean; clientes: boolean; vendas: boolean };
  acoes: AcoesDoHistorico | null;
  periodo: { de: string; ate: string; hoje: string };
  /** null = o produto não tem estoque próprio (`semConta` diz por quê). */
  conta: ContaDoEstoque | null;
  semConta: string | null;
  semMotivo: { total: number; itens: LinhaDoHistorico[] };
  resultado: ResultadoDoProduto;
  grade: CelulaDaGrade[] | null;
  /** Peças vendidas sem dizer a cor e o tamanho. */
  semVariacao: number;
  /** null = quem vê não pode ver clientes. */
  compraram: { lista: QuemComprou[]; semCliente: SemCliente | null } | null;
  venderam: QuemVendeu[];
};

export type PaginaDeLinhas = {
  linhas: LinhaDoHistorico[];
  contagem: Partial<Record<FiltroDasLinhas, number>>;
  total: number;
  proximo: string | null;
  truncada: boolean;
};
