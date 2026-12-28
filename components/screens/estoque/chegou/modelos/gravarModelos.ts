// ============================================================
// AURA. — Nota com cores e tamanhos: o corpo da entrada (28/12/2026)
// ============================================================
import type { CabecalhoDaEntrada } from "../gravarEntrada";
import type { ConferenciaPorModelo, ErroNoModelo, ItemDosModelos, ParteDosModelos } from "./tipos";

/** Os itens da seção 2 do contrato. semCusto: `unit_cost` não vai em nenhum nível. */
export function itensDosModelos(_c: ConferenciaPorModelo, _semCusto: boolean, _comLote = false): ItemDosModelos[] {
  return [];
}

/** Partes de até 300 itens e 1.500 variações, sem quebrar um modelo, cada uma com a sua chave. */
export function partesDosModelos(_itens: ItemDosModelos[], _cab: CabecalhoDaEntrada): ParteDosModelos[] {
  return [];
}

/** Os erros do 400 LINHAS_COM_ERRO, cada um na célula (ou no modelo) dele. */
export function errosDosModelos(_erro: any, _parte: ParteDosModelos): ErroNoModelo[] {
  return [];
}
