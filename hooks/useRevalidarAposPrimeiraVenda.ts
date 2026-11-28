// ============================================================
// Depois da 1ª venda no Caixa, a loja em teste que ainda aguarda a venda
// (company.whatsapp_loja.fase === "teste_aguardando_venda") refaz o /auth/me
// para o item WhatsApp e o anúncio aparecerem na hora (28/11/2026).
// Só nesse caso: para qualquer outra loja o hook não chama nada.
// ============================================================
import { useEffect, useRef } from "react";
import { useAuthStore } from "@/stores/auth";

/** A loja ainda espera a 1ª venda para liberar o WhatsApp? */
export function aguardaPrimeiraVenda(company: unknown): boolean {
  const w = (company as any)?.whatsapp_loja;
  return !!w && w.fase === "teste_aguardando_venda";
}

export function useRevalidarAposPrimeiraVenda(lastSale: { id?: string | null } | null | undefined): void {
  const company = useAuthStore((s: any) => s.company);
  const refreshMe = useAuthStore((s: any) => s.refreshMe);
  const feito = useRef<string | null>(null);
  const id = lastSale?.id ?? null;
  const aguarda = aguardaPrimeiraVenda(company);
  useEffect(() => {
    if (!id || !aguarda || feito.current === id) return;
    feito.current = id;
    if (typeof refreshMe === "function") // forcar: um /me que terminou nos 3 s antes da venda não traz o flag novo.
    Promise.resolve(refreshMe({ forcar: true })).catch(() => {});
  }, [id, aguarda, refreshMe]);
}
