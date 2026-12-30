// Em que linha do Estoque aparece "Avisar quando chegar".
type Produto = { unit?: string; kitModo?: string | null; stock: number; has_variants?: boolean };

/** Produto sem peça, ou com cor e tamanho (um deles pode ter acabado: a folha mostra qual). */
export const podeAvisarChegada = (p: Produto): boolean => p.unit !== "srv" && p.kitModo !== "na_hora" && (!!p.has_variants || !(p.stock > 0));
