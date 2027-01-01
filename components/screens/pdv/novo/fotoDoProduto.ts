// Caixa novo: como a foto do produto ocupa o quadro quadrado. A proporção só se
// sabe depois de carregar; aqui ela fica guardada por endereço, para a foto que já
// apareceu voltar no lugar certo sem esperar.

export type JeitoDaFoto = "preenche" | "inteira";

/** Deitada (largura maior que 1,15 da altura) aparece inteira, com branco em volta. Quadrada e vertical preenchem o quadro. */
export function jeitoDaFoto(largura: number, altura: number): JeitoDaFoto {
  return largura > 0 && altura > 0 && largura > altura * 1.15 ? "inteira" : "preenche";
}

/** Vertical: o corte deixa 14% do que sobra em cima, onde fica a gola da peça. */
const POSICAO: Record<JeitoDaFoto, string> = { preenche: "50% 14%", inteira: "50% 50%" };
const ENCAIXE: Record<JeitoDaFoto, "cover" | "contain"> = { preenche: "cover", inteira: "contain" };

const vistas = new Map<string, JeitoDaFoto | "falhou">();
export const fotoVista = (uri: string) => vistas.get(uri) ?? null;
export const fotoFalhou = (uri: string) => { vistas.set(uri, "falhou"); };

export function estiloDaFoto(uri: string): { objectFit: "cover" | "contain"; objectPosition: string; opacity: number } {
  const v = vistas.get(uri);
  const jeito = v === "inteira" ? "inteira" : "preenche";
  // Antes de carregar não aparece: a deitada não pisca cortada.
  return { objectFit: ENCAIXE[jeito], objectPosition: POSICAO[jeito], opacity: v ? 1 : 0 };
}

/** Carregou: guarda a proporção e acerta a imagem na hora, sem redesenhar o cartão. */
export function fotoCarregou(img: { naturalWidth: number; naturalHeight: number; style: any }, uri: string): void {
  vistas.set(uri, jeitoDaFoto(img.naturalWidth, img.naturalHeight));
  Object.assign(img.style, estiloDaFoto(uri), { opacity: "1" });
}

/** Só para testes. */
export const __esquecerFotos = () => vistas.clear();
