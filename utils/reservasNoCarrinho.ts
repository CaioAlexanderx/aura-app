// ============================================================
// AURA. — As reservas do "Quero essa" que estão no carrinho (31/12/2026)
//
// Cada reserva guarda a linha que lançou. A primeira vai como `reserva_id` no
// POST da venda, que encerra a reserva junto; as outras (a mesma pessoa pode
// ter separado mais de uma peça) apontam para a venda depois que ela saiu.
// Tirou a peça do carrinho: a reserva sai junto (`soComPeca`), e lançar a mesma
// peça de novo à mão não a traz de volta.
// ============================================================

/** id da reserva -> a linha (productId do carrinho) que ela lançou. */
export type ReservasNoCarrinho = Record<string, string>;
type Linha = { productId: string; qty?: number };

/** Só as reservas com unidade no carrinho: duas da mesma peça pedem duas unidades. */
export function soComPeca(reservas: ReservasNoCarrinho, cart: Linha[]): ReservasNoCarrinho {
  const livres = new Map<string, number>();
  for (const i of cart) livres.set(i.productId, (livres.get(i.productId) || 0) + (i.qty == null ? 1 : Number(i.qty) || 0));
  const ids = Object.keys(reservas).filter((id) => {
    const n = livres.get(reservas[id]) || 0;
    if (n < 1) return false;
    livres.set(reservas[id], n - 1);
    return true;
  });
  // A mesma referência quando nada mudou: quem guarda no estado não redesenha.
  return ids.length === Object.keys(reservas).length ? reservas : Object.fromEntries(ids.map((id) => [id, reservas[id]]));
}

export function semReserva(reservas: ReservasNoCarrinho, id: string): ReservasNoCarrinho {
  if (!(id in reservas)) return reservas;
  const { [id]: _fora, ...resto } = reservas;
  return resto;
}

/** O que voltou do armazenamento do navegador, limpo (venda recuperada). */
export function reservasValidas(v: unknown): ReservasNoCarrinho {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  return Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([id, linha]) => id && typeof linha === "string" && linha)) as ReservasNoCarrinho;
}

/** A venda foi feita: `reserva_aviso` nunca é erro. Uma linha, ou nada. */
export function avisoDaReserva(codigo: unknown): string | null {
  if (!codigo) return null;
  if (codigo === "RESERVA_RESOLVIDA") return "Venda feita. A reserva já tinha sido cancelada ou virado condicional.";
  if (codigo === "RESERVA_NAO_ENCONTRADA") return "Venda feita. A reserva não existe mais.";
  if (codigo === "VENDA_SEM_A_PECA") return "Venda feita. A reserva continua aberta, porque a venda não tem a peça reservada.";
  return "Venda feita. A reserva não foi encerrada: confira no Caixa.";
}
export const RESERVA_JA_VENDIDA = "Esta reserva já virou outra venda. Confira antes de vender de novo.";
/** O servidor ainda não encerra a reserva da venda que sobe da fila do computador. */
export const RESERVA_SEM_INTERNET = "Quando a internet voltar, confira se a reserva saiu do Caixa.";
