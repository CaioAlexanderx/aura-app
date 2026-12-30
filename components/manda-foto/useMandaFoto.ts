// A situação do Manda foto de uma loja e o código para o celular (30/12/2026).
import { useQuery } from "@tanstack/react-query";
import { mandaFotoApi, type SituacaoMandaFoto } from "@/services/mandaFotoApi";

export const chaveMandaFoto = (companyId: string | null | undefined) => ["manda-foto", companyId];

/** Com o código na tela, o computador espera as fotos do celular. */
export const OLHA_O_CELULAR_MS = 5_000;
/** Fotos recebidas: a tela muda sozinha quando as peças ficam prontas. */
export const OLHA_O_LOTE_MS = 60_000;

/**
 * Servidor antigo, sem permissão ou sem resposta: `data` vazio, e a tela fica
 * como era. O intervalo para com a aba escondida.
 */
export function useMandaFoto(companyId: string | null | undefined, ligado: boolean, intervaloMs: number | false = false) {
  return useQuery<SituacaoMandaFoto>({
    queryKey: chaveMandaFoto(companyId),
    queryFn: () => mandaFotoApi.situacao(companyId!),
    enabled: ligado && !!companyId,
    retry: false,
    staleTime: 15_000,
    refetchOnWindowFocus: true,
    refetchInterval: ligado ? intervaloMs : false,
    refetchIntervalInBackground: false,
  });
}

/** O link vale 24 horas; aqui ele se renova antes. Compartilhado por quem mostra o código. */
export function useLinkDoCelular(companyId: string | null | undefined, ligado: boolean) {
  return useQuery({
    queryKey: ["manda-foto-link", companyId],
    queryFn: () => mandaFotoApi.link(companyId!),
    enabled: ligado && !!companyId,
    retry: 1,
    staleTime: 12 * 3600_000,
    gcTime: 12 * 3600_000,
    refetchOnWindowFocus: false,
  });
}
