import { useQuery } from "@tanstack/react-query";
import { reporApi, type ListaDoRepor } from "@/services/reporApi";

// Repor estoque (28/12/2026). A mesma lista serve à entrada no Estoque (o
// número de "Estoque baixo") e ao painel. Servidor antigo (404), banco ainda
// sem a migration (503) ou "só consulta" (403): sem entrada e sem barulho;
// o Estoque segue com a conta do próprio cadastro.
//
// A chave NÃO começa com "products": o Caixa mexe em tudo o que começa assim
// (setQueriesData do useCart) e a forma daqui é outra.
export const REPOR_KEY = "repor-estoque";
export const reporQueryKey = (companyId: string | null | undefined, grupo: boolean, aviso?: string | null) =>
  [REPOR_KEY, companyId, grupo ? "grupo" : "loja", aviso || null] as const;

export function useRepor(companyId: string | null | undefined, o: { grupo?: boolean; aviso?: string | null; ligado?: boolean } = {}) {
  const ligado = !!companyId && o.ligado !== false;
  const q = useQuery({
    queryKey: reporQueryKey(companyId, !!o.grupo, o.aviso),
    queryFn: () => reporApi.lista(companyId as string, { grupo: o.grupo, aviso: o.aviso }),
    enabled: ligado,
    staleTime: 60000,
    retry: 0,
  });
  const lista: ListaDoRepor | null = ligado && q.data && q.data.totais && Array.isArray(q.data.grupos) ? q.data : null;
  return { lista, carregando: ligado && q.isLoading, comErro: ligado && q.isError && !lista, buscarDeNovo: q.refetch };
}
