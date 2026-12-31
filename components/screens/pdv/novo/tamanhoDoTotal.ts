/** O número grande encolhe só quando não cabe (a partir de cinco algarismos). */
export function tamanhoDoTotal(texto: string, estreito: boolean): number {
  const n = texto.length + (estreito ? 1 : 0);
  return n <= 8 ? 46 : n === 9 ? 42 : n === 10 ? 38 : n <= 12 ? 33 : 27;
}
