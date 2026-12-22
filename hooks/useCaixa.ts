import { useQuery, useQueryClient, keepPreviousData } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth";
import { caixaApi, type CaixaSessaoAtiva, type CaixaStatus } from "@/services/caixaApi";
import { ehDesktop } from "@/lib/desktop";
import { conciliarCaixaDoComputador, lerCaixaDoComputador } from "@/lib/offline/caixaPelaFila";
import { GUARDADOS_VAZIOS, sessaoComOComputador, type CaixaDoComputador } from "@/lib/offline/caixaLocal";

// ============================================================
// AURA. — useCaixa
//
// Hook central do módulo de caixa.
// Busca o status ao vivo (sessão aberta + totais) com refresh
// automático a cada 60s enquanto o componente está montado.
//
// Expõe `invalidate()` para forçar re-fetch imediato após
// operações de abrir/fechar.
//
// 08/05/2026: ajustes pra evitar "flash" de caixa fechado ao
// trocar de aba do navegador. Uso `placeholderData: keepPreviousData`
// pra manter o ultimo `sessaoAtiva` enquanto o refetch acontece +
// `refetchOnWindowFocus: false` pra nao disparar refetch agressivo.
// gcTime grande pra cache nao ser coletado em sessoes longas.
//
// 22/12/2026 (ap-37, só no app para PC): o caixa aberto neste computador
// sem internet (lib/offline/caixaLocal.ts) conta como aberto, e as vendas
// que ainda não subiram entram nos totais. Cada status lido do servidor
// encerra a sessão local que já fechou em outro lugar. No navegador e no
// celular nada muda (a consulta local nem liga).
// ============================================================

export const QUERY_KEY = "caixa-status";
/** ap-37: o caixa deste computador (sessão aberta sem internet e o que não subiu). */
export const QUERY_KEY_COMPUTADOR = "caixa-do-computador";

/**
 * ap-37: o caixa deste computador para a empresa logada. Fora do app para PC:
 * null. Lê a sessão online do cache do status (a mesma chave do useCaixa).
 */
export function useCaixaDoComputador(): CaixaDoComputador | null {
  const { token, company } = useAuthStore();
  const qc = useQueryClient();
  const desktop = ehDesktop();
  const { data } = useQuery({
    queryKey: [QUERY_KEY_COMPUTADOR, company?.id],
    queryFn: function() {
      const st = qc.getQueryData([QUERY_KEY, company?.id]) as CaixaStatus | undefined;
      return lerCaixaDoComputador(company!.id, st?.sessao_ativa?.id ?? null);
    },
    enabled: desktop && !!token && !!company?.id,
    staleTime: 5_000,
    refetchInterval: 15_000,
    refetchOnWindowFocus: false,
    placeholderData: keepPreviousData,
    retry: 0,
  });
  return desktop ? (data ?? null) : null;
}

export function useCaixa() {
  const { token, company } = useAuthStore();
  const qc = useQueryClient();

  const { data, isLoading, error, isFetching } = useQuery({
    queryKey: [QUERY_KEY, company?.id],
    queryFn: async function() {
      if (!company?.id) throw new Error("no company");
      const pedidoEm = new Date();
      const st = await caixaApi.status(company.id);
      // ap-37: o caixa aberto aqui que fechou em outro lugar acaba junto.
      if (ehDesktop()) {
        await conciliarCaixaDoComputador(company.id, st?.sessao_ativa ?? null, pedidoEm);
        qc.invalidateQueries({ queryKey: [QUERY_KEY_COMPUTADOR, company.id] });
      }
      return st;
    },
    enabled: !!token && !!company?.id,
    staleTime: 30_000,                      // considera fresco por 30s
    gcTime: 30 * 60_000,                    // cache vive 30min em memoria
    refetchInterval: 60_000,                // re-fetch automatico a cada 60s
    refetchOnWindowFocus: false,            // trocar de aba NAO refetcha
    refetchOnReconnect: false,              // reconectar rede NAO refetcha
    placeholderData: keepPreviousData,      // mantem dados anteriores durante refetch
    retry: 1,
  });

  const doComputador = useCaixaDoComputador();
  const sessaoAtiva = (doComputador
    ? sessaoComOComputador(data?.sessao_ativa || null, doComputador)
    : data?.sessao_ativa || null) as (CaixaSessaoAtiva & { guardada_no_computador?: boolean }) | null;

  return {
    sessaoAtiva,
    isAberto:  !!sessaoAtiva,
    isFechado: !sessaoAtiva,
    isLoading,
    isFetching,
    error: error as Error | null,
    /** ap-37: o que está no computador e ainda não subiu (vazio fora do PC). */
    guardados: doComputador ? doComputador.guardados : GUARDADOS_VAZIOS,
    invalidate: function() {
      qc.invalidateQueries({ queryKey: [QUERY_KEY, company?.id] });
      qc.invalidateQueries({ queryKey: [QUERY_KEY_COMPUTADOR, company?.id] });
    },
  };
}
