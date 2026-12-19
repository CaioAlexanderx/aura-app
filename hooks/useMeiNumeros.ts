import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { request } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { meiDoServidor, type MeiResumo } from "@/utils/meiNumeros";

/**
 * Limite e boleto do MEI da empresa ativa, lidos do servidor
 * (GET /companies/:id/obligations/mei). Multi-CNPJ: cada empresa tem os seus
 * números, então a chave do cache é o id da empresa.
 *
 * `ativo` = só busca quando a tela é de MEI. Sem resposta (backend antigo,
 * erro, demo), devolve o comportamento de antes (utils/meiNumeros.ts).
 */
export function useMeiNumeros(ativo: boolean = true): MeiResumo {
  const { company, token, isDemo } = useAuthStore();
  const companyId = company?.id;

  const { data } = useQuery<any>({
    queryKey: ["mei-numeros", companyId],
    queryFn: () => request<any>("/companies/" + companyId + "/obligations/mei"),
    enabled: !!companyId && !!token && !isDemo && ativo,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  return useMemo(() => meiDoServidor(ativo ? data : null), [data, ativo]);
}
