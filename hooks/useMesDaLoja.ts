// O mês fechado da loja aberta. Um mês fechado quase não muda: uma pergunta por
// visita basta. Sem loja aberta ("Todas as lojas") ou no demo, não pergunta.
import { useQuery } from "@tanstack/react-query";
import { mesDaLojaApi } from "@/services/mesDaLojaApi";
import { useAuthStore } from "@/stores/auth";

export function useMesDaLoja(mes: string, ligado = true) {
  const { company, consolidatedView, isDemo } = useAuthStore();
  const loja = company?.id ? String(company.id) : null;
  return useQuery({
    queryKey: ["mes-da-loja", loja, mes],
    queryFn: () => mesDaLojaApi.ler(loja!, mes),
    enabled: ligado && !!loja && !consolidatedView && !isDemo,
    staleTime: 30 * 60_000,
    retry: false,
    refetchOnWindowFocus: false,
  });
}
