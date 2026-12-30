// A mudança de uma loja: uma leitura leve, compartilhada pelo aviso do Painel e
// pelas telas. Servidor antigo (404), chave desligada ou sem mudança: nada
// aparece, e ninguém pergunta de novo sozinho.
import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { mudancaApi, type Mudanca, type RespostaDaMudanca } from "@/services/mudancaApi";

export const chaveDaMudanca = (companyId: string | null | undefined) => ["mudanca", companyId];

export function useMudanca(companyId: string | null | undefined, ligado: boolean, naTela = false) {
  return useQuery<RespostaDaMudanca>({
    queryKey: chaveDaMudanca(companyId),
    queryFn: () => mudancaApi.situacao(companyId!),
    enabled: ligado && !!companyId,
    retry: false,
    // Fora das telas, uma pergunta a cada 5 minutos no máximo.
    staleTime: naTela ? 0 : 5 * 60_000,
    refetchOnMount: naTela ? "always" : true,
    refetchOnWindowFocus: naTela,
  });
}

// O que a mudança põe na loja: relido depois de cada confirmação.
const NA_LOJA = ["customers", "products", "tem-produto", "dashboard"];

export function useDepoisDeMudar(companyId: string) {
  const qc = useQueryClient();
  /** Com a mudança que o servidor devolveu, a contagem troca na hora. */
  return useCallback((nova?: Mudanca) => {
    if (nova) qc.setQueryData<RespostaDaMudanca>(chaveDaMudanca(companyId), (a) => (a ? { ...a, mudanca: nova } : a));
    qc.invalidateQueries({ queryKey: chaveDaMudanca(companyId) });
    qc.invalidateQueries({ predicate: (q) => { const k = String(q.queryKey[0]); return NA_LOJA.includes(k) || k.startsWith("credit-"); } });
  }, [qc, companyId]);
}
