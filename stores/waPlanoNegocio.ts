import { create } from "zustand";
import { companyAtual } from "@/utils/companyAtual";
import { setOnPlanoNegocio, setOnEnvioEmBreve } from "@/services/api";
import { motivoEnvioPago, type MotivoEnvioPago } from "@/utils/waTeste";

// ============================================================
// Aviso único "Disponível no plano Negócio" (teste do WhatsApp sem envio pago).
// Um ponto central: quem tenta enviar chama `bloqueiaEnvioPago()` (abre o aviso e
// devolve true, e a chamada ao servidor NÃO acontece); o api.ts chama `abrirAvisoPlano`
// quando o servidor responde 403 PLANO_NEGOCIO por qualquer caminho.
// ============================================================
interface AvisoPlanoState { aberto: boolean; variante: MotivoEnvioPago; abrir: (v?: MotivoEnvioPago) => void; fechar: () => void }

export const useAvisoPlano = create<AvisoPlanoState>((set) => ({
  aberto: false,
  variante: "plano_negocio",
  abrir: (v) => set({ aberto: true, variante: v || "plano_negocio" }),
  fechar: () => set({ aberto: false }),
}));

export function abrirAvisoPlano(): void { useAvisoPlano.getState().abrir("plano_negocio"); }
export function abrirAvisoEmBreve(): void { useAvisoPlano.getState().abrir("em_breve"); }

/** Chame antes de qualquer envio pago/automático. true = bloqueado (o aviso já abriu): não chame o servidor. */
export function bloqueiaEnvioPago(): boolean {
  const motivo = motivoEnvioPago(companyAtual());
  if (!motivo) return false;
  useAvisoPlano.getState().abrir(motivo);
  return true;
}

// Servidor respondeu PLANO_NEGOCIO por qualquer caminho: o mesmo aviso, em vez de erro cru.
// (defensivo: testes que trocam o services/api por um mock parcial não têm este registro)
if (typeof setOnPlanoNegocio === "function") setOnPlanoNegocio(abrirAvisoPlano);
if (typeof setOnEnvioEmBreve === "function") setOnEnvioEmBreve(abrirAvisoEmBreve);
