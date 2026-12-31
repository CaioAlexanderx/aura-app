// ============================================================
// AURA. — Os dados da Indicação (6.2, 30/12/2026)
//
// A indicação é da pessoa dona da conta, não da loja: a chave da consulta é a
// pessoa, e nada muda em Todas as lojas. Desligada no servidor (404), servidor
// antigo (404) e quem não é dono (403) dão o mesmo: `indisponivel`.
// ============================================================
import { useQuery } from "@tanstack/react-query";
import { useVisibleModules } from "@/hooks/useVisibleModules";
import { referralsApi } from "@/services/api";
import { indicacaoApi, type AndamentoDaIndicacao } from "@/services/indicacaoApi";
import { useAuthStore } from "@/stores/auth";
import { linkDeIndicacao } from "@/utils/indicacaoCampanha";
import { MOD_INDICACAO } from "@/utils/indicacao";

export function useIndicacao(ligar = true) {
  const pessoa = (useAuthStore((s) => s.user) as any)?.id as string | undefined;
  const temSessao = useAuthStore((s) => !!s.token && !s.isDemo);
  const pode = useVisibleModules().has(MOD_INDICACAO) && temSessao;
  const consulta = useQuery<AndamentoDaIndicacao | null>({
    queryKey: ["indicacao", pessoa],
    queryFn: async () => {
      try { return await indicacaoApi.andamento(); } catch (e: any) {
        if (e?.status === 404 || e?.status === 403) return null;
        throw e;
      }
    },
    enabled: ligar && pode,
    staleTime: 60_000,
    retry: false,
  });
  return { ...consulta, indisponivel: !pode || consulta.data === null };
}

/** Sem código, ou com ele vencido, pede um: a mesma rota do cartão de Configurações. */
export function useConvite(a: AndamentoDaIndicacao) {
  const user = useAuthStore((s) => s.user) as any;
  const verificado = !!user?.email_verified;
  const falta = a.promocao.ativa && !a.convite;
  const novo = useQuery({
    queryKey: ["indicacao-convite", user?.id],
    queryFn: () => referralsApi.generate(),
    enabled: falta && verificado,
    staleTime: Infinity,
    retry: false,
  });
  const link = a.convite?.link || (falta && novo.data?.code ? linkDeIndicacao(novo.data.code) : null);
  return { link, esgotado: a.convite?.esgotado ? a.convite.limite : 0, faltaVerificar: falta && !verificado, falhou: novo.isError, tentar: novo.refetch };
}
