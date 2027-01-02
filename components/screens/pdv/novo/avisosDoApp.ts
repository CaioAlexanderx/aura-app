// Caixa novo: os avisos flutuantes que a própria tela já diz. O envio da venda
// (useCart) não muda: a tela nova só tira ou reescreve o aviso antes de ele aparecer.
import { useEffect } from "react";
import { useToast } from "@/components/Toast";
import { TEXTOS_DO_CAIXA_NOVO as T } from "@/utils/caixaNovo";
import { mensagemDaFilaRecusada, mensagemDaVendaSemConexao } from "../vendaSemInternet";

/** A placa já diz "Venda registrada." */
const DISPENSAVEL = "Venda registrada!";
/** A venda não saiu por falta de internet. As frases de prazo vencido ("pode não ter sido concluída") ficam como são. */
const SEM_REDE = { isNetworkError: true };
const NAO_REGISTROU = [mensagemDaVendaSemConexao(SEM_REDE), mensagemDaFilaRecusada("SEM_COPIA", SEM_REDE)];

/** null = não mostra; outro texto = mostra este no lugar. */
export function avisoNaTelaNova(mensagem: string, tipo: string): string | null {
  if (tipo === "success" && mensagem === DISPENSAVEL) return null;
  if (tipo === "error" && NAO_REGISTROU.indexOf(mensagem) >= 0) return T.naoRegistrou;
  return mensagem;
}

export function useAvisosDaTelaNova(ligado: boolean) {
  useEffect(() => {
    if (!ligado || typeof useToast?.subscribe !== "function") return;
    return useToast.subscribe((s) => {
      const novos = s.toasts.map((t) => { const m = avisoNaTelaNova(t.message, t.type); return m === null ? null : m === t.message ? t : { ...t, message: m }; }).filter(Boolean) as typeof s.toasts;
      if (novos.length !== s.toasts.length || novos.some((t, i) => t !== s.toasts[i])) useToast.setState({ toasts: novos });
    });
  }, [ligado]);
}
