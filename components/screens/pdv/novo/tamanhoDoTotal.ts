/** O número grande encolhe só quando não cabe (a partir de cinco algarismos). */
export function tamanhoDoTotal(texto: string, estreito: boolean, baixo: boolean = false): number {
  const n = texto.length + (estreito ? 1 : 0);
  const cabe = n <= 8 ? 46 : n === 9 ? 42 : n === 10 ? 38 : n <= 12 ? 33 : 27;
  // Janela baixa: a altura vai para os itens.
  return baixo ? Math.min(cabe, 36) : cabe;
}
