// ============================================================
// AURA. — O cartão fidelidade da loja aberta (31/12/2026)
//
// Nada pergunta ao servidor sem `settings.fidelidade === true`, no demo ou em
// "Todas as lojas": o cartão é de cada loja.
//
// O cartão de um cliente (Caixa e ficha) é consulta à parte: a venda não espera
// por ela, erro não aparece e sem internet ela nem sai. Nada fica guardado de
// uma vez para outra: o número antigo não pisca antes do novo.
// ============================================================
import { useQuery } from "@tanstack/react-query";
import { useConexaoDoCaixa } from "@/components/desktop/FaixaDeConexao";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import { usePdvSettings } from "@/hooks/usePdvSettings";
import { precisaDeInternet } from "@/lib/offline/conexaoDoCaixa";
import { fidelidadeApi } from "@/services/fidelidadeApi";
import { useAuthStore } from "@/stores/auth";
import { fidelidadeLigada } from "@/utils/fidelidade";

export const CHAVE_DA_REGRA = "fidelidade-regra";
export const CHAVE_DA_LISTA = "fidelidade-lista";
export const CHAVE_DO_CARTAO = "fidelidade-cartao";

/** A função está no ar na loja aberta? `loja` null = nada do cartão aparece. */
export function useFidelidadeNaLoja(): { loja: string | null; carregando: boolean } {
  const { company, consolidatedView, isDemo } = useAuthStore();
  const { settings, isLoading } = usePdvSettings();
  const id = company?.id && !consolidatedView && !isDemo ? String(company.id) : null;
  return { loja: id && fidelidadeLigada(settings) ? id : null, carregando: !!id && isLoading };
}

export function useRegraDoCartao(loja: string | null) {
  return useQuery({ queryKey: [CHAVE_DA_REGRA, loja], queryFn: () => fidelidadeApi.regra(loja!), enabled: !!loja, staleTime: 0, retry: false, refetchOnWindowFocus: false });
}

export function useListaDoCartao(loja: string | null) {
  return useQuery({ queryKey: [CHAVE_DA_LISTA, loja], queryFn: () => fidelidadeApi.lista(loja!), enabled: !!loja, staleTime: 0, retry: false, refetchOnWindowFocus: false });
}

/** `venda`: a venda que acabou de ser registrada. Com ela, a conta é lida de novo. */
export const chaveDoCartao = (loja: string, cliente: string, venda?: string | null) => [CHAVE_DO_CARTAO, loja, cliente, venda || null];

export function useCartaoDoCliente(loja: string, cliente: string, venda?: string | null) {
  const comInternet = useNetworkStatus().isOnline;
  const semInternetNoPc = precisaDeInternet(useConexaoDoCaixa());
  const ligado = !!loja && !!cliente && comInternet && !semInternetNoPc;
  const { data } = useQuery({
    queryKey: chaveDoCartao(loja, cliente, venda),
    queryFn: () => fidelidadeApi.cliente(loja, cliente),
    enabled: ligado,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  return ligado && data?.ligada && data.cartao ? { ...data, cartao: data.cartao } : null;
}
