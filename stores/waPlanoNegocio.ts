import { create } from "zustand";
import { companyAtual } from "@/utils/companyAtual";
import { setOnPlanoNegocio } from "@/services/api";
import { envioPagoBloqueado } from "@/utils/waTeste";

// ============================================================
// Aviso único "Disponível no plano Negócio" (teste do WhatsApp sem envio pago).
// Um ponto central: quem tenta enviar chama `bloqueiaEnvioPago()` (abre o aviso e
// devolve true, e a chamada ao servidor NÃO acontece); o api.ts chama `abrirAvisoPlano`
// quando o servidor responde 403 PLANO_NEGOCIO por qualquer caminho.
// ============================================================
interface AvisoPlanoState { aberto: boolean; abrir: () => void; fechar: () => void }

export const useAvisoPlano = create<AvisoPlanoState>((set) => ({
  aberto: false,
  abrir: () => set({ aberto: true }),
  fechar: () => set({ aberto: false }),
}));

export function abrirAvisoPlano(): void { useAvisoPlano.getState().abrir(); }

/** Chame antes de qualquer envio pago/automático. true = bloqueado (o aviso já abriu): não chame o servidor. */
export function bloqueiaEnvioPago(): boolean {
  if (!envioPagoBloqueado(companyAtual())) return false;
  abrirAvisoPlano();
  return true;
}

// Servidor respondeu PLANO_NEGOCIO por qualquer caminho: o mesmo aviso, em vez de erro cru.
// (defensivo: testes que trocam o services/api por um mock parcial não têm este registro)
if (typeof setOnPlanoNegocio === "function") setOnPlanoNegocio(abrirAvisoPlano);
