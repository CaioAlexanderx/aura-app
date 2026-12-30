// ============================================================
// AURA. — Nota com cores e tamanhos: os tipos (28/12/2026)
//
// A fronteira entre as regras (lerLinha, agrupar, editar, gravarModelos,
// leituraDoFornecedor) e a tela do passo 3 (PassoModelos). A tela só lê o que
// está aqui e muda tudo por `editar(conferencia, acao)`.
//
// Como a tela usa, do começo ao fim:
//   1. regras = await buscarLeitura(companyId, cnpj)            (falhou = null)
//   2. conf = agruparNota(nota.itens, produtos, regras, { codigos, totalDosProdutos })
//   3. ids = produtosSemGradeLida(conf); se houver, busca as variantes e refaz
//      o passo 2 com comAsGrades(produtos, { [id]: gradeDaResposta(variants) })
//   4. cada toque: conf = editar(conf, acao). Ligou a um produto cuja grade
//      ainda não veio (produtosSemGradeLida de novo)? conf = receberGrades(conf, grades)
//   5. itens = itensDosModelos(conf, semCusto); partes = partesDosModelos(itens, cab)
//      gravarEntrada(partes, …) de sempre; no 400, errosDosModelos(erro, parte)
//   6. deu certo: guardarLeitura(companyId, { cnpj, supplier_id, regras: regrasParaGuardar(conf) })
//
// Nada aqui muda no lugar: toda função devolve um objeto novo. `editar`
// devolve o MESMO objeto quando a ação não muda nada.
// ============================================================
import type { Product } from "@/components/screens/estoque/types";
import type { LoteDigitado } from "@/utils/loteValidade";
import type { ComoAchou, IndiceDosProdutos, ItemParaConferir, ProdutoDaLoja } from "../chegouRegras";
import type { ItemDaEntrada, ParteDaEntrada } from "../gravarEntrada";

// ── Entrada ──────────────────────────────────────────────────

/** Uma linha da nota (ItemDaNota serve). `cest` só quando a leitura trouxer. */
export type ItemDoModeloNaNota = ItemParaConferir & { cest?: string | null };

/** Uma cor e tamanho que a loja já tem. */
export type VarianteDaLoja = {
  id: string;
  /** Nome da cor como a tela mostra; null = a grade não tem cor. */
  cor: string | null;
  hex: string | null;
  tamanho: string | null;
  estoque: number;
  barras: string | null;
  /** Preço só deste tamanho; null = o do modelo. */
  preco: number | null;
  minimo: number | null;
  ncm: string | null;
  cest: string | null;
  ncmOrigem: OrigemDoNcm | null;
};

/** Produto da loja. `grade` ausente num produto com cores e tamanhos = ainda não buscada. */
export type ProdutoComGrade = ProdutoDaLoja &
  Partial<Pick<Product, "category" | "ncm" | "cest" | "minStock">> & { grade?: VarianteDaLoja[] | null };

export type OpcoesDeAgrupar = {
  /** GET /suppliers/:sid/codes → map (código do fornecedor → produto). */
  codigos?: Record<string, string> | null;
  /** Total dos produtos escrito na nota (NotaLida.totalDosProdutos). */
  totalDosProdutos?: number | null;
};

// ── Leitura de uma linha ─────────────────────────────────────

export type Papel = "nome" | "cor" | "tamanho" | "codigo" | "ignorar";
export type Pedaco = { texto: string; papel: Papel };

// ── Modelo ───────────────────────────────────────────────────

export type OrigemDoNcm = "nota" | "herdado" | "manual";

export type Celula = {
  corId: string | null;
  tamanho: string | null;
  quantidade: number;
  quantidadeDaNota: number;
  /** Custo de cada peça. Com semCusto a tela não mostra e o corpo não leva. */
  custo: number | null;
  custoDaNota: number | null;
  barras: string | null;
  codigoFornecedor: string | null;
  /** null = pendente (a venda não trava; a nota espera, como hoje). */
  ncm: string | null;
  cest: string | null;
  ncmOrigem: OrigemDoNcm | null;
  /** Preço só deste tamanho; null = o do modelo. */
  preco: number | null;
  /** Mínimo só deste tamanho; null = o do modelo. */
  minimo: number | null;
  variantId: string | null;
  /** Estoque antes da entrada; null em produto novo. */
  estoqueAtual: number | null;
  /** `n` das linhas da nota somadas aqui; vazio = acrescentada pela lojista. */
  linhasDaNota: number[];

  // Além do contrato:
  /** Produto solto da loja que recebe esta célula (só em modelo "soltos"). */
  produtoId: string | null;
  /** A descrição como veio na nota. */
  descricao: string | null;
  /** Soma do total das linhas, como veio na nota (não multiplica o custo arredondado). */
  totalDaNota: number;
  /** Lote e validade: os da nota, ou os digitados. */
  lote: LoteDigitado | null;
  /**
   * 30/12/2026: código interno (SKU) da loja, só quando esta célula vira um
   * produto novo sozinha ("Não agrupar"). Não é o código do fornecedor.
   */
  codigoInterno?: string | null;
  /** Uso das regras: o que a nota trazia antes de a célula casar com a grade da loja. */
  antesDaLoja?: Pick<Celula, "barras" | "ncm" | "cest" | "ncmOrigem">;
};

export type CorDoModelo = {
  id: string;
  nome: string;
  hex: string | null;
  /** Uso das regras: como o fornecedor escreveu, e o nome que a Aura leu. */
  lida?: string;
  nomeLido?: string;
};

/**
 * A dúvida que se resolve num toque.
 *   "estampa": o número faz parte do nome da estampa?      opções "sim" | "nao"
 *   "tamanho": o tamanho 2 da nota é o 2T da sua loja?      opções "mesmo" | "outro"
 *   "tamanho_nota": 2 e 2T vieram na mesma nota             opções "mesmo" | "outro"
 *   "variante": a linha não diz a cor nem o tamanho         opções = id da variante, OPCAO_NOVA e OPCAO_VARIOS
 *
 * "variante" não trava a nota: enquanto está aberta (perguntaAberta), a linha
 * inteira espera e o resto entra. Os três caminhos:
 *   - o id de uma variante: chegou aquela;
 *   - OPCAO_NOVA: uma cor ou tamanho que a loja ainda não tem. Mande
 *     `responderNova` com o que `eixos` pede (de uma vez ou um por vez), ou
 *     `responder` com OPCAO_NOVA e depois `acrescentarCor` / `acrescentarTamanho`;
 *   - OPCAO_VARIOS (só com quantidade maior que 1): a grade da loja aparece
 *     inteira em `celulas`, com 0. `mudarQuantidade` distribui e nunca passa do
 *     que a linha trouxe; `acrescentarCor` e `acrescentarTamanho` abrem mais
 *     lugares. O quanto falta está em `modelo.distribuicao` e em `pergunta.falta`.
 */
export type TipoDePergunta = "estampa" | "tamanho" | "tamanho_nota" | "variante";

/** "Outra cor ou tamanho": vem depois das variantes em `opcoes`. */
export const OPCAO_NOVA = "nova";
/** "Chegou mais de um": a última de `opcoes`, só com quantidade maior que 1. */
export const OPCAO_VARIOS = "varios";

export type Pergunta = {
  id: string;
  tipo: TipoDePergunta | string;
  /** O título: "O tamanho 2 da nota é o 2T da sua loja?" */
  texto: string;
  /** A linha de apoio: "Este modelo já tem 1T, 2T e 3T na sua loja. Na nota veio 2." */
  apoio: string | null;
  opcoes: { id: string; rotulo: string }[];
  resposta: string | null;
  /** Frase depois de responder, por opção: { mesmo: "O 2 da nota soma no 2T." } */
  dito: Record<string, string>;
  /** Só em "variante": o que o produto da loja tem (cor, tamanho ou os dois). */
  eixos?: { cor: boolean; tamanho: boolean };
  /** Já respondida, mas ainda falta algo: "Faltam 4 de 6", "Falta o tamanho". */
  falta?: string | null;
  /** Uso das regras: o que é preciso para aplicar a resposta e para voltar atrás. */
  guardado?: {
    cores?: Record<string, { com: string; sem: string }>;
    de?: string;
    para?: string;
    antes?: Celula[];
    depois?: string[];
  };
};

export type Distribuicao = {
  /** Quantas peças a linha trouxe. */
  total: number;
  distribuido: number;
  /** total − distribuido; maior que zero = a linha inteira espera. */
  faltam: number;
  /** "Faltam 4 de 6"; null quando está tudo distribuído. */
  texto: string | null;
  /** Uso das regras: a linha antes de dividir. */
  linha: Celula;
};

/**
 *   "novo":   produto novo com cores e tamanhos (ou só um dos dois)
 *   "grade":  já está na loja, com cores e tamanhos (produtoId)
 *   "soltos": já estão na loja, um produto para cada (produtoId em cada célula)
 *   "unico":  linha sem cor e tamanho: um produto, novo (produtoId null) ou da loja
 */
export type TipoDeModelo = "novo" | "grade" | "soltos" | "unico";

export type SituacaoDoModelo = "pronto" | "pergunta" | "falta_preco" | "fora";

export type Modelo = {
  id: string;
  nome: string;
  produtoId: string | null;
  categoria: string | null;
  preco: number | null;
  /** Mínimo de cada cor e tamanho. */
  minimo: number | null;
  /** Vazio = modelo sem cor. */
  cores: CorDoModelo[];
  /** Já em ordem (RN, P, M, G, GG, 1, 1T, 2, 2T, 3…). Vazio = modelo sem tamanho. */
  tamanhos: string[];
  /** Só as combinações que existem: use celulaDe(modelo, corId, tamanho). */
  celulas: Celula[];
  perguntas: Pergunta[];
  /** Como a Aura leu a primeira linha do modelo. */
  leitura: Pedaco[];
  foraDaEntrada: boolean;
  situacao: SituacaoDoModelo;

  // Além do contrato:
  tipo: TipoDeModelo;
  /** Como a Aura achou o produto da loja; null em produto novo. */
  achadoPor: ComoAchou | null;
  /** Modelo que já existe: os tamanhos que ele ainda não tinha. */
  tamanhosNovos: string[];
  /** Modelo que já existe: a grade inteira da loja (null = não buscada). */
  grade: VarianteDaLoja[] | null;
  /** "Não agrupar": cada célula vira um produto. Só em "novo". */
  naoAgrupado: boolean;
  /** "2T e 3T saiu deste modelo": os valores e o modelo que nasceu. */
  separado: { valores: string[]; filhoId: string } | null;
  /** "Chegou mais de um": a quantidade da linha dividida entre as cores e os tamanhos. */
  distribuicao?: Distribuicao | null;
  /** "Juntado com …": o nome do outro. */
  juntado: { nome: string } | null;
  /** O nome lido da nota, ou o do produto da loja (para saber se mudou). */
  nomeOriginal: string;
  /** Produto da loja: o que está gravado (para mandar só o que mudou). */
  original: { nome: string; preco: number | null; minimo: number | null } | null;
  /**
   * 30/12/2026: código interno (SKU) da loja para o produto novo (o modelo com
   * grade, ou a linha única). Opcional; não é o código do fornecedor.
   */
  codigoInterno?: string | null;
  /**
   * 30/12/2026: o markup (em %, sobre o maior custo) que deu o preço do modelo
   * no "Aplicar". null ou ausente = preço digitado pela lojista, ou sem preço.
   * Enquanto houver, o preço acompanha o custo e o próximo "Aplicar".
   */
  markup?: number | null;
  /** Uso das regras: o nome lido da nota, sem acento, para a próxima nota achar o modelo. */
  chaveDoNome?: string;
  /** Uso das regras: os dois modelos antes de juntar. */
  partes?: Modelo[];
};

// ── Conferência ──────────────────────────────────────────────

export type ResumoDosModelos = {
  /** Linhas da nota. */
  itens: number;
  /** Linhas dentro de um modelo com cor ou tamanho (não conta "fora" nem "não agrupar"). */
  itensAgrupados: number;
  /** Modelos com cor ou tamanho que entram. */
  modelos: number;
  /** Produtos sem cor e tamanho que entram (linhas únicas e não agrupadas). */
  semCorETamanho: number;
  faltamRespostas: number;
  faltamPrecos: number;
  /** Respostas + preços: "Falta decidir". */
  faltaDecidir: number;
  /** Modelos (e linhas únicas) prontos. */
  prontos: number;
  /** Linhas da nota que a lojista deixou de fora. */
  itensFora: number;
  /**
   * Linhas que esperam a resposta de "Qual cor e tamanho chegou?" (ou o resto da
   * distribuição). Não entram e não travam: contam em faltamRespostas e em
   * faltaDecidir, mas não em podeDarEntrada.
   */
  itensEsperando: number;
  pecasEsperando: number;
  totalEsperando: number;
  /** O que fica fora do estoque: deixado de fora + esperando. */
  itensQueNaoEntram: number;
  pecasQueNaoEntram: number;
  totalQueNaoEntra: number;
  /** "Dar entrada em N itens". */
  itensQueEntram: number;
  /** Peças que entram. */
  pecas: number;
  /** Peças da nota inteira. */
  pecasDaNota: number;
  /** Soma como está na tela, com o que ficou de fora (compara com a nota). */
  total: number;
  /** Só o que entra. */
  totalQueEntra: number;
  /** O total escrito na nota; sem ele, a soma das linhas. */
  totalDaNota: number;
  /** total − totalDaNota. */
  diferenca: number;
  /** A diferença é zero (até 1 centavo)? */
  bate: boolean;
  /** A lojista mudou alguma quantidade ou custo. */
  mudouQuantidadeOuCusto: boolean;
  /** Nada que trave falta decidir (a linha que espera não trava) e há o que entrar. */
  podeDarEntrada: boolean;
};

/** Um passo que se desfaz. Mudanças seguidas no mesmo campo contam como um só. */
export type PassoDoHistorico = {
  acao: AcaoDoModelo["tipo"];
  modeloId: string | null;
  chave: string | null;
  antes: { modelos: Modelo[]; semAgrupar: boolean; fonte: FonteDaConferencia };
};
export type Historico = { passos: PassoDoHistorico[] };

/** O que o agrupamento leu, para refazer quando a leitura é ajustada. A tela não usa. */
export type FonteDaConferencia = {
  itens: ItemDoModeloNaNota[];
  indice: IndiceDosProdutos;
  regras: RegrasDoFornecedor;
  opcoes: OpcoesDeAgrupar;
};

export type ConferenciaPorModelo = {
  /** Na ordem da nota (pela primeira linha de cada um). */
  modelos: Modelo[];
  resumo: ResumoDosModelos;
  historico: Historico;
  /** "Não agrupar nada desta nota". */
  semAgrupar: boolean;
  fonte: FonteDaConferencia;
};

// ── Ações ────────────────────────────────────────────────────

/** Onde a edição cai. Campo ausente = todos; null = a célula sem cor (ou sem tamanho). */
type Onde = { modeloId: string; corId?: string | null; tamanho?: string | null };

/**
 * Campos de texto: mande ao sair do campo ou no Enter, não a cada letra.
 * Trocar o nome de uma cor ou de um tamanho para um que já existe no modelo
 * JUNTA os dois (soma as quantidades), e "1" no caminho de "12" juntaria.
 */
export type AcaoDoModelo =
  | { tipo: "mudarNome"; modeloId: string; nome: string }
  | { tipo: "mudarCategoria"; modeloId: string; categoria: string | null }
  | { tipo: "mudarCor"; modeloId: string; corId: string; nome: string; hex?: string | null }
  | { tipo: "mudarTamanho"; modeloId: string; tamanho: string; para: string }
  /**
   * Cria a célula quando ela ainda não existe na grade. Em "Chegou mais de um",
   * o que passar do que a linha trouxe é cortado (veja maximoNaCelula).
   */
  | { tipo: "mudarQuantidade"; modeloId: string; corId: string | null; tamanho: string | null; quantidade: number }
  | ({ tipo: "mudarCusto"; custo: number | null } & Onde)
  /** `tamanhos` ausente = todos. */
  | { tipo: "mudarNcm"; modeloId: string; tamanhos?: Array<string | null>; ncm: string | null; cest?: string | null }
  | { tipo: "mudarBarras"; modeloId: string; corId: string | null; tamanho: string | null; barras: string | null }
  | { tipo: "mudarLote"; modeloId: string; corId: string | null; tamanho: string | null; lote: LoteDigitado | null }
  | { tipo: "mudarPreco"; modeloId: string; preco: number | null }
  /**
   * Código interno do produto novo. Sem corId e tamanho, é o do modelo; com
   * eles, o da célula que vira produto sozinha ("Não agrupar").
   */
  | { tipo: "mudarCodigoInterno"; modeloId: string; corId?: string | null; tamanho?: string | null; codigo: string | null }
  /** Preço só destes tamanhos; null volta ao do modelo. */
  | { tipo: "mudarPrecoDosTamanhos"; modeloId: string; tamanhos: Array<string | null>; preco: number | null }
  /**
   * "Markup" dos produtos novos, sobre o maior custo do modelo: preenche os que
   * estão sem preço e refaz os que vieram de um markup. O preço digitado pela
   * lojista (no modelo ou nos tamanhos) e o dos produtos da loja ficam.
   */
  | { tipo: "aplicarMargem"; margem: number }
  | { tipo: "mudarMinimo"; modeloId: string; minimo: number | null }
  | { tipo: "mudarMinimoDosTamanhos"; modeloId: string; tamanhos: Array<string | null>; minimo: number | null }
  /** "Aplicar a todos": todo modelo que entra. */
  | { tipo: "minimoParaTodos"; minimo: number | null }
  | { tipo: "acrescentarCor"; modeloId: string; nome: string; hex?: string | null }
  | { tipo: "acrescentarTamanho"; modeloId: string; tamanho: string }
  /** Os pedaços de `modelo.leitura`, com outro papel. Vale para a nota inteira. */
  | { tipo: "ajustarLeitura"; modeloId: string; leitura: Pedaco[] }
  /** O que sai vira outro produto. Um dos dois, sem levar tudo. */
  | { tipo: "separar"; modeloId: string; tamanhos?: string[]; cores?: string[] }
  | { tipo: "juntarDeVolta"; modeloId: string }
  /** O modelo `comModeloId` entra neste. */
  | { tipo: "juntar"; modeloId: string; comModeloId: string }
  | { tipo: "separarDeNovo"; modeloId: string }
  | { tipo: "naoAgrupar"; modeloId: string }
  | { tipo: "agruparDeNovo"; modeloId: string }
  | { tipo: "naoAgruparNada" }
  | { tipo: "agruparTudo" }
  | { tipo: "deixarDeFora"; modeloId: string }
  | { tipo: "trazerDeVolta"; modeloId: string }
  /** resposta null = "Mudar": a pergunta volta. */
  | { tipo: "responder"; modeloId: string; perguntaId: string; resposta: string | null }
  /**
   * "Outra cor ou tamanho", numa ação só (serve com a pergunta sem resposta ou já
   * em OPCAO_NOVA). Campo ausente fica como está; falta algo = pergunta.falta diz.
   */
  | { tipo: "responderNova"; modeloId: string; cor?: string | null; hex?: string | null; tamanho?: string | null }
  /** Trocar o produto da loja deste modelo; null = "é produto novo". */
  | { tipo: "ligarAoProduto"; modeloId: string; produtoId: string | null }
  /**
   * Item solto (sem cor e tamanho lidos) que a lojista diz qual cor e tamanho
   * é: vira um modelo de uma peça, que pode ser juntado a outro (30/12/2026).
   */
  | { tipo: "darCorETamanho"; modeloId: string; cor: string | null; tamanho: string | null }
  | { tipo: "desfazer" };

// ── Regras guardadas do fornecedor ───────────────────────────

/** Onde o pedaço está na linha, para a regra valer nas outras. */
export type LugarNaLinha = "comeco" | "fim" | "antes_codigo" | "depois_codigo" | "meio";

/** `regras` da seção 3 do contrato. O servidor guarda sem interpretar. */
export type RegrasDoFornecedor = {
  versao: 1;
  /** Palavra (sem acento, maiúscula) → papel. "SUEDINE": "nome". */
  palavras?: Record<string, Papel>;
  /** Pedaço com número ou letra de tamanho: a forma ("AA9999") e o lugar → papel. */
  formas?: Array<{ forma: string; lugar: LugarNaLinha; papel: Papel }>;
  /** Onde este fornecedor escreve o tamanho. */
  lugarDoTamanho?: LugarNaLinha;
  /** O número faz parte do nome da estampa? */
  numeroNaEstampa?: "sim" | "nao";
  /** Tamanho da nota → tamanho da loja ("2": "2T"); igual a si mesmo = é outro tamanho. */
  tamanhos?: Record<string, string>;
  /** Cor como o fornecedor escreve → nome que a lojista escolheu. */
  cores?: Record<string, string>;
  /** Nome lido da nota → nome que a lojista escolheu. */
  nomes?: Record<string, string>;
};

// ── Gravar ───────────────────────────────────────────────────

/** A célula de volta, para pintar o erro no lugar certo. */
export type RefDaCelula = { modeloId: string; corId: string | null; tamanho: string | null };

/** Um item da seção 2, ainda sem o fornecedor. É um ItemDaEntrada: serve no gravarEntrada e no csvDosQueFaltam. */
export type ItemDosModelos = ItemDaEntrada & {
  modeloId: string;
  /** O item como vai no corpo. */
  corpo: Record<string, unknown>;
  /** Células de `corpo.variants`, na ordem. */
  refsDasVariantes: RefDaCelula[];
  /** Células de `corpo.new_variants`, na ordem. */
  refsDasNovas: RefDaCelula[];
  /** A célula do item sem grade; null quando há grade. */
  ref: RefDaCelula | null;
};

export type ParteDosModelos = ParteDaEntrada & { itens: ItemDosModelos[] };

/** Erro do servidor na célula; corId e tamanho undefined = é do modelo todo. */
export type ErroNoModelo = {
  modeloId: string; corId?: string | null; tamanho?: string | null; texto: string;
  /** 30/12/2026: o aviso é do código interno repetido (a tela pinta o campo). */
  codigoInterno?: boolean;
};

// ── Leitura guardada (serviço) ───────────────────────────────
export type LeituraParaGuardar = { cnpj: string; supplier_id?: string | null; regras: RegrasDoFornecedor };

/** A célula desta cor e tamanho, ou null (a grade mostra "·"). */
export function celulaDe(modelo: Pick<Modelo, "celulas">, corId: string | null, tamanho: string | null): Celula | null {
  return modelo.celulas.find((c) => c.corId === corId && c.tamanho === tamanho) || null;
}

/** Há algo para "Desfazer"? O último passo, ou null. */
export function ultimoPasso(c: Pick<ConferenciaPorModelo, "historico">): PassoDoHistorico | null {
  const p = c.historico.passos;
  return p.length ? p[p.length - 1] : null;
}

/** A pergunta ainda precisa de alguma coisa da lojista? */
export function perguntaAberta(p: Pick<Pergunta, "resposta" | "falta">): boolean {
  return p.resposta === null || !!p.falta;
}

/** Em "Chegou mais de um": até quanto cabe nesta célula. null = sem limite. */
export function maximoNaCelula(modelo: Pick<Modelo, "celulas" | "distribuicao">, corId: string | null, tamanho: string | null): number | null {
  const d = modelo.distribuicao;
  if (!d) return null;
  const c = celulaDe(modelo, corId, tamanho);
  return Math.max(0, Math.round((d.faltam + (c ? c.quantidade : 0)) * 1000) / 1000);
}

/** Produto novo que entra: o único que o "Aplicar" do markup alcança. */
export function recebeMarkup(m: Pick<Modelo, "foraDaEntrada" | "produtoId" | "tipo">): boolean {
  return !m.foraDaEntrada && !m.produtoId && m.tipo !== "soltos";
}

/** Tem preço que a lojista digitou (não veio do markup). */
export function precoDigitado(m: Pick<Modelo, "preco" | "markup">): boolean {
  return !!m.preco && (m.markup ?? null) === null;
}
