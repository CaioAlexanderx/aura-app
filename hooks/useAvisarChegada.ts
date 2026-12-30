import { useQuery } from "@tanstack/react-query";
import { avisarChegadaApi } from "@/services/avisarChegadaApi";

// Avisar quando chegar (30/12/2026). Servidor antigo, chave desligada (404) ou
// falha: "não pode", sem barulho, e a entrada não aparece.
export const AVISAR_CHEGADA_KEY = "avisar-chegada";

/** O que a pessoa pode nesta loja. */
export function usePodeAvisarChegada(companyId: string | null | undefined, ligado = true): { ver: boolean; anotar: boolean } {
  const q = useQuery({
    queryKey: [AVISAR_CHEGADA_KEY, "situacao", companyId],
    queryFn: () => avisarChegadaApi.situacao(companyId as string),
    enabled: !!companyId && ligado, staleTime: 5 * 60000, retry: 0,
  });
  const d = !!companyId && ligado && q.data?.ligado === true ? q.data : null;
  return { ver: !!d?.ver, anotar: !!d?.anotar };
}

export function useFolhaDoProduto(companyId: string, produtoId: string) {
  return useQuery({
    queryKey: [AVISAR_CHEGADA_KEY, "produto", companyId, produtoId],
    queryFn: () => avisarChegadaApi.produto(companyId, produtoId),
    staleTime: 0, retry: 0,
  });
}

export function useQuemEsperava(companyId: string | null, o: { aviso: string | null; grupo: boolean }) {
  return useQuery({
    queryKey: [AVISAR_CHEGADA_KEY, "lista", companyId, o.aviso, o.grupo],
    queryFn: () => avisarChegadaApi.lista(companyId as string, o),
    enabled: !!companyId, staleTime: 15000,
    // Sem acesso ou aviso que não existe: a resposta é a mesma, não insiste.
    retry: (n, e: any) => n < 1 && !(e?.status >= 400 && e.status < 500),
  });
}
