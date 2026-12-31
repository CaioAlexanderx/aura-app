// A situação do caderno de fiado por foto de uma loja (30/12/2026).
import { useQuery } from "@tanstack/react-query";
import { cadernoApi, type SituacaoDoCaderno } from "@/services/cadernoApi";

export const chaveDoCaderno = (companyId: string | null | undefined) => ["caderno-foto", companyId];

/** Servidor antigo, sem acesso ou sem resposta: `data` vazio, e nada aparece. */
export function useCaderno(companyId: string | null | undefined, ligado = true, intervaloMs: number | false = false) {
  return useQuery<SituacaoDoCaderno>({
    queryKey: chaveDoCaderno(companyId),
    queryFn: () => cadernoApi.situacao(companyId!),
    enabled: ligado && !!companyId,
    retry: false,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchInterval: intervaloMs,
    refetchIntervalInBackground: false,
  });
}
