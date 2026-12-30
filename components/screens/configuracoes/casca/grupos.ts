// ============================================================
// Configurações: registro dos 7 grupos (PR A, 29/11/2026)
//
// Canvas "Configurações em grupos" (Nina, aprovado pelo Caio em 29/11):
// Sua loja, Caixa e vendas, Funções da loja, Impressão e etiquetas, Equipe,
// E-mails e avisos (todos "Da loja") e Plano e conta ("Seus").
//
// Dado puro, sem React: nome, ícone, textos do início e do cabeçalho, e o
// índice "Nesta página" de cada grupo. As seções do índice são os blocos que
// existem na tela (cada uma ganha id/âncora e entra no foco). No PR A os
// blocos são os cartões de hoje; B e C refinam as seções sem mudar a rota.
// ============================================================

// 12/12/2026 (ap-35): "aparelhos", os computadores com o app para PC. Grupo
// "Da loja" com módulo PRÓPRIO ("aparelhos", regra 3): é o único grupo que
// some por módulo, e o único que, no consolidado, abre com todas as lojas
// (uma seção por loja) em vez de "Escolha a loja".
export type ChaveGrupo = "loja" | "caixa" | "funcoes" | "impressao" | "aparelhos" | "equipe" | "avisos" | "conta";

/** Primitiva de SVG do ícone (traço, viewBox 24, os mesmos desenhos do quadro). */
export type PrimitivaDeIcone =
  | { t: "path"; d: string }
  | { t: "rect"; x: number; y: number; w: number; h: number; rx?: number }
  | { t: "circle"; cx: number; cy: number; r: number };

export type SecaoDoGrupo = {
  /** id do bloco na tela (âncora do índice e alvo do foco). */
  id: string;
  /** Nome no índice "Nesta página" e no título do bloco. */
  nome: string;
  /** Seção sem ajuste próprio: aparece quando a seção `junto` aparece (Outros e-mails vai com Para onde vão). */
  junto?: string;
};

export type AlcanceDoGrupo =
  /** "Vale para {loja}" */
  | "loja"
  /** Sem etiqueta no cabeçalho (cada bloco diz o seu). */
  | "nenhum";

export type GrupoDef = {
  chave: ChaveGrupo;
  nome: string;
  secao: "Da loja" | "Seus";
  icone: PrimitivaDeIcone[];
  /** Legenda curta no trilho (sem dado carregado). */
  resumo: string;
  /** Linha pequena acima do nome no cartão do início. */
  metaDoCartao: string;
  /** Frase do cartão do início. */
  descricao: string;
  /** Frase do cabeçalho do grupo. */
  frase: string;
  alcance: AlcanceDoGrupo;
  secoes: SecaoDoGrupo[];
};

const I = {
  loja: [{ t: "path", d: "M4 9l1.5-5h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6" }],
  caixa: [
    { t: "rect", x: 3, y: 11, w: 18, h: 9, rx: 2 },
    { t: "path", d: "M7 11V5h10v6M10 8h4M7 15h2M11 15h2M15 15h2" },
  ],
  funcoes: [
    { t: "rect", x: 3, y: 3, w: 7, h: 7, rx: 2 },
    { t: "rect", x: 14, y: 3, w: 7, h: 7, rx: 2 },
    { t: "rect", x: 3, y: 14, w: 7, h: 7, rx: 2 },
    { t: "path", d: "M17.5 14v7M14 17.5h7" },
  ],
  impressao: [
    { t: "path", d: "M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2" },
    { t: "rect", x: 7, y: 14, w: 10, h: 7, rx: 1 },
  ],
  aparelhos: [
    { t: "rect", x: 2, y: 4, w: 20, h: 13, rx: 2 },
    { t: "path", d: "M8 21h8M12 17v4" },
  ],
  equipe: [
    { t: "circle", cx: 9, cy: 8, r: 3.5 },
    { t: "path", d: "M2.5 20c.8-3.6 3.4-5.5 6.5-5.5s5.7 1.9 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c1.8.7 3 2.4 3.5 5.2" },
  ],
  avisos: [
    { t: "rect", x: 3, y: 5, w: 18, h: 14, rx: 2 },
    { t: "path", d: "M3 7l9 6 9-6" },
  ],
  conta: [
    { t: "circle", cx: 12, cy: 8, r: 4 },
    { t: "path", d: "M4 21c1-4 4-6 8-6s7 2 8 6" },
  ],
} as const;

export const ICONES_EXTRAS = {
  busca: [{ t: "circle", cx: 11, cy: 11, r: 7 }, { t: "path", d: "M20 20l-4-4" }] as PrimitivaDeIcone[],
  seta: [{ t: "path", d: "M9 6l6 6-6 6" }] as PrimitivaDeIcone[],
  voltar: [{ t: "path", d: "M15 6l-6 6 6 6" }] as PrimitivaDeIcone[],
  baixo: [{ t: "path", d: "M7 10l5 5 5-5" }] as PrimitivaDeIcone[],
  loja: I.loja as unknown as PrimitivaDeIcone[],
};

export const GRUPOS: GrupoDef[] = [
  {
    chave: "loja",
    nome: "Sua loja",
    secao: "Da loja",
    icone: I.loja as unknown as PrimitivaDeIcone[],
    resumo: "Nome, endereço e CNPJ",
    metaDoCartao: "Da loja",
    descricao: "Logo, nome, endereço, contato, CNPJ e a frente da loja.",
    frase: "Como a loja aparece no cupom, na vitrine e nos e-mails.",
    alcance: "loja",
    secoes: [
      { id: "logo", nome: "Logo e nome" },
      { id: "contato", nome: "Endereço e contato" },
      { id: "documento", nome: "Documento" },
      { id: "frente", nome: "Frente da loja" },
      { id: "marcos", nome: "Marcos da loja" },
    ],
  },
  {
    chave: "caixa",
    nome: "Caixa e vendas",
    secao: "Da loja",
    icone: I.caixa as unknown as PrimitivaDeIcone[],
    resumo: "O que vale em toda venda",
    metaDoCartao: "Da loja",
    descricao: "O que vale em toda venda: cliente, vendedora, troco, estoque, vale-troca e cartão.",
    frase: "O interruptor vale na hora, no Caixa de todo mundo da loja.",
    alcance: "loja",
    secoes: [
      { id: "venda", nome: "Em toda venda" },
      { id: "fechamento", nome: "No fechamento" },
      { id: "turno", nome: "Caixa por turno" },
      { id: "cartao", nome: "Cartão" },
      { id: "cupons", nome: "Cupons" },
    ],
  },
  {
    chave: "funcoes",
    nome: "Funções da loja",
    secao: "Da loja",
    icone: I.funcoes as unknown as PrimitivaDeIcone[],
    resumo: "O que a loja usa",
    metaDoCartao: "Da loja",
    descricao: "Liga e desliga crediário, condicional, frete, comandas e ordem de serviço.",
    frase: "Ligue o que a loja usa. Cada função tem os ajustes dela em \"Ajustar\".",
    alcance: "loja",
    secoes: [{ id: "funcoes", nome: "Funções" }],
  },
  {
    chave: "impressao",
    nome: "Impressão e etiquetas",
    secao: "Da loja",
    icone: I.impressao as unknown as PrimitivaDeIcone[],
    resumo: "Cupom e etiqueta",
    metaDoCartao: "Da loja e deste computador",
    descricao: "Cupom ao finalizar a venda e o desenho da etiqueta.",
    frase: "Um ajuste é deste computador, o outro vale para a loja toda. Cada bloco diz qual.",
    alcance: "nenhum",
    secoes: [
      // ap-24 (12/12/2026): só no app para PC (ajuste impressoras-deste-computador).
      { id: "computador", nome: "Neste computador" },
      { id: "cupom", nome: "Cupom" },
      { id: "etiqueta", nome: "Desenho da etiqueta" },
    ],
  },
  {
    chave: "aparelhos",
    nome: "Aparelhos",
    secao: "Da loja",
    icone: I.aparelhos as unknown as PrimitivaDeIcone[],
    resumo: "Computadores do caixa",
    metaDoCartao: "Da loja",
    descricao: "Os computadores com o app da Aura para PC: licença, último contato e bloqueio.",
    frase: "Só o dono (ou um admin) bloqueia um computador.",
    alcance: "loja",
    // ap-33: "PIN do Caixa" só no app para PC (a seção some sem o ajuste visível).
    secoes: [{ id: "computadores", nome: "Computadores com o app" }, { id: "pin-do-caixa", nome: "PIN do Caixa" }],
  },
  {
    chave: "equipe",
    nome: "Equipe",
    secao: "Da loja",
    icone: I.equipe as unknown as PrimitivaDeIcone[],
    resumo: "Quem usa a Aura",
    metaDoCartao: "Da loja",
    descricao: "Quem usa a Aura na loja e o que cada pessoa pode ver e fazer.",
    frase: "Quem usa a Aura na loja e o que cada pessoa pode ver e fazer.",
    alcance: "loja",
    secoes: [{ id: "equipe", nome: "Pessoas da equipe" }],
  },
  {
    chave: "avisos",
    nome: "E-mails e avisos",
    secao: "Da loja",
    icone: I.avisos as unknown as PrimitivaDeIcone[],
    resumo: "Relatório e avisos",
    metaDoCartao: "Da loja e deste celular",
    descricao: "Para onde vão os e-mails da Aura, o relatório da semana e os avisos no celular.",
    frase: "",
    alcance: "loja",
    secoes: [
      { id: "destinos", nome: "Para onde vão" },
      { id: "relatorio", nome: "Relatório da semana" },
      { id: "outros", nome: "Outros e-mails", junto: "destinos" },
      { id: "manha", nome: "Aviso da manhã" },
      { id: "celular", nome: "Avisos no celular" },
    ],
  },
  {
    chave: "conta",
    nome: "Plano e conta",
    secao: "Seus",
    icone: I.conta as unknown as PrimitivaDeIcone[],
    resumo: "Seu plano e seu acesso",
    metaDoCartao: "Seus",
    descricao: "Seu plano, suas lojas, seu acesso, o tema e o aplicativo.",
    frase: "O que é seu, e não de uma loja: o plano, as lojas, o seu acesso e este aparelho.",
    alcance: "nenhum",
    secoes: [
      { id: "plano", nome: "Plano" },
      { id: "indique", nome: "Indique e ganhe" },
      { id: "lojas", nome: "Minhas lojas" },
      // 07/12/2026: a conexão com o ChatGPT (só leitura), entre as lojas e o acesso.
      { id: "conexoes", nome: "Conexões com IA" },
      { id: "acesso", nome: "Seu acesso" },
      { id: "aparelho", nome: "Este aparelho" },
    ],
  },
];

export const CHAVES_DOS_GRUPOS: ChaveGrupo[] = GRUPOS.map((g) => g.chave);

export function grupoDaChave(chave: unknown): GrupoDef | null {
  if (typeof chave !== "string") return null;
  return GRUPOS.find((g) => g.chave === chave) || null;
}

/** expo-router entrega o parâmetro como string ou array. */
export function chaveDoParametro(raw: unknown): ChaveGrupo | null {
  const v = Array.isArray(raw) ? raw[0] : raw;
  const g = grupoDaChave(typeof v === "string" ? v.trim().toLowerCase() : v);
  return g ? g.chave : null;
}

export const ROTA_BASE = "/configuracoes";
export function rotaDoGrupo(chave: ChaveGrupo): string {
  return ROTA_BASE + "/" + chave;
}

/** Grupo da rota atual (/configuracoes/loja → loja), ou null no início. */
export function grupoDoPathname(pathname: string | null | undefined): ChaveGrupo | null {
  const p = String(pathname || "").replace(/^\/\(tabs\)(?=\/)/, "").replace(/\/+$/, "");
  if (!p.startsWith(ROTA_BASE + "/")) return null;
  return chaveDoParametro(p.slice(ROTA_BASE.length + 1).split("/")[0]);
}
