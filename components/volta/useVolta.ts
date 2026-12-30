// ============================================================
// AURA. — Volta combinada: a pergunta ao servidor (30/12/2026)
//
// Quem decide se oferece é o servidor. Em "Todas as lojas" e no demo ninguém
// pergunta; servidor antigo, sem internet ou chave desligada: nada aparece.
// ============================================================
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { voltaApi, type Volta } from "@/services/voltaApi";
import { useAuthStore } from "@/stores/auth";

export const CHAVE_DA_VOLTA = "volta-combinada";

export function useVolta(ligado = true) {
  const company = useAuthStore((s) => s.company);
  const pessoa = useAuthStore((s) => s.user?.id);
  const fora = useAuthStore((s) => s.isDemo || s.consolidatedView || !s.token);
  const loja = !fora && company?.id ? company.id : null;
  const cache = useQueryClient();
  const chave = [CHAVE_DA_VOLTA, loja, pessoa];
  const { data } = useQuery({
    queryKey: chave,
    queryFn: () => voltaApi.ler(loja!),
    enabled: ligado && !!loja,
    staleTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  return { loja, volta: loja ? data : undefined, guardar: (v: Volta) => cache.setQueryData<Volta>(chave, v) };
}

/** Oferecer agora? Pergunta só com `quando` (depois das fotos, depois da primeira venda). */
export function useOfertaDaVolta(quando: boolean): boolean {
  const { volta } = useVolta(quando);
  return quando && !!volta?.ligado && volta.oferecer;
}
