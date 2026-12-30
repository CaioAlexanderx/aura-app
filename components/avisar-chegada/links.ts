// Avisar quando chegar: o módulo próprio e o endereço da tela "Quem esperava".
import { valorDoLink } from "@/hooks/useLimparEndereco";

export const MOD_AVISAR_CHEGADA = "estoque.avisar_chegada";
export const ROTA_QUEM_ESPERAVA = "/estoque/quem-esperava";

/** O aviso do servidor abre /estoque/quem-esperava?aviso=<id>&loja=<id>; sem nada, todos por chamar. */
export function lerPedidoDaTela(params: Record<string, unknown>): { aviso: string | null; loja: string | null } {
  return { aviso: valorDoLink(params.aviso) || null, loja: valorDoLink(params.loja) || null };
}
