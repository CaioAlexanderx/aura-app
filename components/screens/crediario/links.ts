// Endereços e módulos das telas de fiado (30/12/2026). Sem item no menu: abrem
// pelo Crediário e pelo "Precisa de você" do Painel.
import { dataValida } from "@/components/calendario-financeiro/regras";
import { valorDoLink } from "@/hooks/useLimparEndereco";

export const MOD_ANOTAR = "crediario.anotar";
export const MOD_VENCEM = "crediario.vencem";
export const ROTA_ANOTAR = "/crediario/anotar";
export const MOD_CADERNO = "crediario.caderno";
export const MOD_CONFERIR_CADERNO = "crediario.conferir_caderno";
export const ROTA_CADERNO = "/crediario/caderno";
export const rotaDeConferirCaderno = (lote: string) => "/crediario/conferir-caderno?lote=" + encodeURIComponent(lote);

/** A lista daquele dia. Em "Todas as lojas", a linha do Painel é de uma loja. */
export function rotaDosQueVencem(dia: string, loja?: string | null): string {
  return "/crediario/vencem?dia=" + dia + (loja ? "&loja=" + encodeURIComponent(loja) : "");
}

/** Sem dia, ou com um dia que não existe: amanhã. */
export function lerPedidoDeVencem(params: Record<string, unknown>): { dia: string; loja: string | null } {
  const dia = valorDoLink(params.dia);
  return { dia: dataValida(dia) ? dia : "amanha", loja: valorDoLink(params.loja) || null };
}
