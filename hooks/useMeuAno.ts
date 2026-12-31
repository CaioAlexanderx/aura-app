// Os números de "Meu ano" (loja MEI): o ano contra o limite e o mês corrente.
// A chave começa por "mei-numeros", como a do Painel, e leva o id da loja:
// cada CNPJ tem o seu limite.
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { request } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { meiDoServidor, type MeiResumo } from "@/utils/meiNumeros";

export function useMeuAno(): { mei: MeiResumo; carregando: boolean; tentarDeNovo: () => void } {
  const { company, token, isDemo } = useAuthStore() as any;
  const loja = company?.id;
  const { data, isLoading, isFetching, refetch } = useQuery<any>({
    queryKey: ["mei-numeros", loja, "mes"],
    queryFn: () => request<any>("/companies/" + loja + "/obligations/mei?mes=atual"),
    enabled: !!loja && !!token && !isDemo,
    // A venda que acabou de sair do Caixa precisa aparecer ao abrir a tela.
    staleTime: 0,
    retry: 1,
  });
  const mei = useMemo(() => meiDoServidor(data), [data]);
  return { mei, carregando: isLoading || (!data && isFetching), tentarDeNovo: () => { refetch(); } };
}
