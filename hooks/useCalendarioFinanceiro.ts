// ============================================================
// AURA. — Calendário do Financeiro: os dados de um período (28/12/2026)
//
// Uma empresa ou todas (consolidado), conforme o seletor. A aba Calendário
// pede as 6 semanas da grade; o cartão do Painel pede a semana. A chave
// começa por "calendario-financeiro", que invalidateFinanceiroQueries limpa:
// qualquer escrita do Financeiro atualiza o calendário e vice-versa.
// ============================================================
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth";
import { calendarioFinanceiroApi, type CalendarioFinanceiro } from "@/services/calendarioFinanceiroApi";

export const CHAVE_DO_CALENDARIO = "calendario-financeiro";

export function useCalendarioFinanceiro({ start, end, enabled }: { start: string; end: string; enabled?: boolean }) {
  const { company, token, isDemo, consolidatedView } = useAuthStore();
  const companyId: string | null = company?.id || null;
  const consolidado = !!consolidatedView;
  const escopo = consolidado ? "all" : companyId;

  const q = useQuery<CalendarioFinanceiro>({
    queryKey: [CHAVE_DO_CALENDARIO, escopo, start, end],
    queryFn: () => (consolidado
      ? calendarioFinanceiroApi.consolidado(start, end)
      : calendarioFinanceiroApi.daEmpresa(companyId as string, start, end)),
    enabled: enabled !== false && !!token && !isDemo && (consolidado || !!companyId) && !!start && !!end,
    staleTime: 30_000,
    // Trocar de mês mantém a grade de pé até o mês novo chegar; trocar de
    // empresa não: a conta de uma loja nunca aparece na outra.
    placeholderData: (antes, consulta) =>
      (consulta && consulta.queryKey[1] === escopo ? keepPreviousData(antes) : undefined),
  });

  return { data: q.data, isLoading: q.isLoading, isError: q.isError, refetch: q.refetch, consolidado, companyId };
}
