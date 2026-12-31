// ============================================================
// AURA. — Artes que a loja posta: os tipos (30/12/2026)
//
// Quem chama monta uma `Arte` e escolhe o formato. O desenho é feito no
// aparelho (canvas), sem serviço de fora. Três tipos:
//   produto  a peça: foto, nome, tamanhos, preço e o selo ("Chegou novidade")
//   lista    as mais vendidas: um título e, se vierem, os nomes das peças
//   frase    o marco: "Um ano de loja." (nunca leva valor em reais)
// ============================================================

export type FormatoDaArte = "stories" | "quadrada";

/** Stories 1080 × 1920; quadrada 1080 × 1080. */
export const TAMANHO_DA_ARTE: Record<FormatoDaArte, { largura: number; altura: number }> = {
  stories: { largura: 1080, altura: 1920 },
  quadrada: { largura: 1080, altura: 1080 },
};

/** Quem assina a arte: a loja do produto (ver lojaDaArte.ts). */
export type LojaDaArte = {
  id: string;
  nome: string;
  logo?: string | null;
  /** O endereço da loja online ou o WhatsApp, já do jeito que aparece. Vazio: não sai nada. */
  contato?: string | null;
  /** Endereço completo da loja online, para a legenda. */
  link?: string | null;
  /** A cor que a loja escolheu. Sem ela, as cores neutras. */
  cor?: string | null;
};

export type ArteDeProduto = {
  tipo: "produto";
  loja: LojaDaArte;
  nome: string;
  /** Endereço da foto ou a própria foto (data:). Sem ela, a arte é só de texto. */
  foto?: string | null;
  tamanhos?: string[];
  /** Vazio: a arte sai sem preço. */
  preco?: number | null;
  /** O preço normal, quando a peça está em promoção ("De"). */
  precoDe?: number | null;
  selo?: string | null;
  /** O produto na loja que abriu a arte: é dele o link de reserva da legenda. */
  produtoId?: string;
};

export type ArteDeLista = {
  tipo: "lista";
  loja: LojaDaArte;
  titulo: string;
  itens?: string[];
};

export type ArteDeFrase = {
  tipo: "frase";
  loja: LojaDaArte;
  frase: string;
  apoio?: string | null;
  /** Tamanho da letra no mockup (54, 44 ou 36). Sem ele, sai pelo comprimento. */
  letra?: 54 | 44 | 36;
};

export type Arte = ArteDeProduto | ArteDeLista | ArteDeFrase;

export type ArtePronta = {
  arquivo: Blob;
  nomeDoArquivo: string;
  largura: number;
  altura: number;
  /** A peça tem foto, mas ela não abriu: a arte saiu só com texto. */
  fotoFalhou: boolean;
};
