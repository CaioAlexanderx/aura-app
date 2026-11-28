// ============================================================
// AURA. — A aba Condicionais existe? (C4, 25/11/2026)
//
// Trava CONDICIONAL_LIBERADA + módulo vendas.condicionais (plano, override e
// permissão do membro), no mesmo desenho de useAbaPedidos (hooks/usePedidos).
// Com a trava desligada, nenhuma consulta sai daqui e o /auth/me não é
// chamado a mais: a tela de Vendas fica a de hoje. Ligada, o /auth/me é
// revalidado ao montar (plano stale no JWT, armadilha 1 do CLAUDE.md).
// ============================================================
import { useEffect, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { request } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { computeVisibleModules } from "@/hooks/useVisibleModules";
import { permissionsQueryKey } from "@/utils/permissionsQueryKey";
import { MODULO_CONDICIONAIS } from "@/utils/condicionalLiberada";
import { useCondicionalLiberada } from "@/hooks/useCondicionalLiberada";
import { pdvSettingsApi } from "@/services/api";
import { useCondicionais } from "@/hooks/useCondicionais";
import { lerCondicionalEnabled } from "@/utils/condicionalDoCaixa";

/**
 * Trava + módulo (plano e permissão): a loja PODE usar a condicional. Não olha o
 * interruptor da loja. É o que as Políticas do Caixa e o menu Opções do Caixa usam.
 */
export function useCondicionalAcesso(): { visivel: boolean } {
  const { company, token, consolidatedView, isHydrated, refreshMe } = useAuthStore() as any;
  const liberada = useCondicionalLiberada();

  // A mesma consulta (e a mesma chave) de useVisibleModules, só LIGADA com a
  // trava liberada.
  const permissoes = useQuery({
    queryKey: permissionsQueryKey(company?.id, consolidatedView),
    queryFn: function() { return request<any>("/auth/my-permissions"); },
    enabled: liberada && !!token,
    staleTime: 5 * 60000,
    retry: 1,
  });

  useEffect(() => {
    if (!liberada) return;
    if (typeof refreshMe === "function") refreshMe().catch(() => {});
  }, [liberada, refreshMe]);

  const visivel = useMemo(() => {
    if (!liberada || !isHydrated || !token || permissoes.isPending) return false;
    return computeVisibleModules(company?.plan, company?.module_overrides, permissoes.data).has(MODULO_CONDICIONAIS);
  }, [liberada, isHydrated, token, permissoes.isPending, permissoes.data, company?.plan, company?.module_overrides]);
  return { visivel };
}

/**
 * A aba Vendas › Condicionais existe? (29/11/2026, canvas "Condicional no Caixa", regra 5)
 * Com o interruptor da loja ligado, como sempre (trava + módulo). Desligado, a aba
 * continua enquanto houver condicional em aberto (nada pode ficar sem saída); sem
 * nenhuma aberta, a aba some. Enquanto a contagem não chega, não aparece.
 */
export function useAbaCondicionais(): { visivel: boolean } {
  const { company, token } = useAuthStore() as any;
  const acesso = useCondicionalAcesso();
  // A mesma consulta (e a mesma chave) de usePdvSettings, só LIGADA para quem pode usar a
  // condicional: com a trava desligada nenhuma ida a mais sai daqui.
  const config = useQuery({
    queryKey: ["pdv-settings", company?.id],
    queryFn: function() { return pdvSettingsApi.get(company!.id); },
    enabled: acesso.visivel && !!token && !!company?.id,
    staleTime: Infinity,
    retry: 1,
  });
  const ligadoPelaLoja = lerCondicionalEnabled(config.data?.settings as any);
  // Só pergunta quantas estão abertas quando precisa: pode usar e a loja não ligou.
  const abertas = useCondicionais("em_aberto", "", { enabled: acesso.visivel && config.isSuccess && !ligadoPelaLoja });
  if (!acesso.visivel || config.isPending) return { visivel: false };
  if (ligadoPelaLoja) return { visivel: true };
  const n = abertas.contagem?.em_aberto ?? 0;
  return { visivel: abertas.carregou && n > 0 };
}
