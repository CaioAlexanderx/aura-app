// "Comparar" como a tela o usa. Quem traduz a resposta do servidor para estes
// tipos é services/historicoProdutoApi.ts.
export type Medida = "pecas" | "faturamento" | "lucro" | "margem" | "ultima_venda" | "sem_venda";
export type Ambito = "categoria" | "loja";

/** null = o produto não entra nesta fila (lucro e margem de quem não vendeu ou não tem custo) ou nunca vendeu. */
export type MedidaComparada = { chave: Medida; este: number | null; media: number | null; posicao: number | null; de: number };
export type LinhaDaFila = {
  /** `lugar` é a linha na fila; `posicao` é a do selo: quem empata divide a melhor. */
  lugar: number; posicao: number; id: string; nome: string; categoria: string | null; unidade: string | null; valor: number | null; este: boolean; loja: string | null;
  /** Só em "Todas as lojas" e quando somou mais de uma. */
  porLoja: Array<{ nome: string; valor: number }> | null;
};
export type ProdutoCurto = { id: string; nome: string };

export type Comparacao = {
  todas: boolean;
  periodo: { de: string; ate: string };
  ambito: Ambito;
  /** `filtro`: o que o Relatório de produtos entende em ?categoria=. null = produto sem categoria. */
  categoria: { nome: string; filtro: string } | null;
  produtos: number;
  faturamentoTotal: number;
  /** Em %; null = ninguém vendeu no âmbito. */
  fatia: number | null;
  /** Metro com peça no mesmo âmbito: quantidade não tem média, posição nem fila. */
  unidadesMisturadas: boolean;
  medida: Medida;
  medidas: MedidaComparada[];
  fila: LinhaDaFila[];
  vizinhos: ProdutoCurto[];
};

export type LadoDoPar = {
  id: string; nome: string; unidade: string | null; loja: string | null;
  pecas: number; faturamento: number; lucro: number | null; margem: number | null; porSemana: number;
  /** Em dias; null = sem venda. */
  ultimaVenda: number | null;
  semVenda: number; preco: number | null; precoMaior: number | null; estoque: number | null;
};
export type Par = {
  custo: boolean; este: LadoDoPar; outro: LadoDoPar;
  barrasPor: "semana" | "mes";
  barras: Array<{ de: string; ate: string; este: number; outro: number }>;
};
export type Achado = ProdutoCurto & { categoria: string | null; unidade: string | null; vendidas: number };
