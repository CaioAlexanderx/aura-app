// ============================================================
// useCondicionalLiberada — a trava da Venda condicional com a empresa de
// teste (28/11/2026). Trava ligada, equipe Aura OU empresa atual is_sandbox
// (nunca no consolidado multi-CNPJ). Mesmo desenho do WhatsApp (#1400).
// ============================================================
import { useAuthStore } from "@/stores/auth";
import { condicionalLiberada } from "@/utils/condicionalLiberada";
import { empresaSandbox } from "@/utils/whatsappOficialLiberado";

export function useCondicionalLiberada(): boolean {
  const user = useAuthStore((s) => (s as any).user);
  const company = useAuthStore((s) => (s as any).company);
  const consolidado = useAuthStore((s) => (s as any).consolidatedView) === true;
  return condicionalLiberada(user, undefined, empresaSandbox(company, consolidado));
}
