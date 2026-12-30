// ============================================================
// AURA. — utils/lerOrdensDeNovo.ts
//
// 29/12/2026: cancelar, devolver ou trocar uma venda inteira solta a ordem de
// serviço dela no servidor (carro, conserto ou óculos). Quem faz isso no app
// chama aqui, para a ficha da ordem e a faixa do cliente no Caixa lerem de
// novo e oferecerem a ordem para cobrar. Sem ordem na tela, nada é buscado.
// ============================================================
import type { QueryClient } from "@tanstack/react-query";

export const CHAVES_DAS_ORDENS = ["service-order", "service-orders", "carros-no-caixa", "otica-no-caixa"];

export function lerOrdensDeNovo(qc: Pick<QueryClient, "invalidateQueries">): void {
  for (const chave of CHAVES_DAS_ORDENS) qc.invalidateQueries({ queryKey: [chave] });
}
