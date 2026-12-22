import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { request } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { fechamentoDoServidor, type FechamentoDoAno } from "@/utils/fechamentoMei";

/**
 * Fechamento do mês do MEI (F1-5): mês a mês de um ano, da empresa ativa
 * (GET /companies/:id/mei/fechamento?ano=AAAA). O servidor calcula tudo em
 * centavos; o app só desenha. Multi-CNPJ: uma empresa por vez — no
 * consolidado ("Todas as lojas") não busca nada e devolve null.
 *
 * `ano` null = ano corrente (o servidor decide pelo dia de São Paulo).
 * Fora do MEI, backend antigo, erro ou demo: null (o cartão não aparece).
 */
export function useFechamentoMei(ano: number | null, ativo: boolean = true): { data: FechamentoDoAno | null; isLoading: boolean } {
  const { company, token, isDemo, consolidatedView } = useAuthStore() as any;
  const companyId = company?.id;
  const ligado = !!companyId && !!token && !isDemo && !consolidatedView && ativo;

  const { data, isLoading } = useQuery<any>({
    queryKey: ["mei-fechamento", companyId, ano == null ? "atual" : ano],
    queryFn: () => request<any>("/companies/" + companyId + "/mei/fechamento" + (ano == null ? "" : "?ano=" + ano)),
    enabled: ligado,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  return useMemo(function() {
    return { data: ligado ? fechamentoDoServidor(data) : null, isLoading: ligado && isLoading };
  }, [data, ligado, isLoading]);
}
