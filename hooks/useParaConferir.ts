// ============================================================
// AURA. — Para conferir (ap-34): consultas e o "Conferido"
//
// Uma consulta por loja (GET /companies/:id/sync/pendencias). Numa loja só, é
// uma; no consolidado multi-CNPJ, uma por loja da lista que o app já tem
// (availableCompanies), e a tela junta tudo numa lista só, com o nome da loja
// em cada cartão: a venda offline é de UMA empresa.
//
// 404 (backend antes do Aura-backend#1250) e 403 (sem permissão nesta loja do
// grupo) viram lista vazia: a tela mostra o vazio, não um erro vermelho.
//
// Conferir tira o cartão da lista das abertas na hora (cache) e manda buscar
// de novo as conferidas e o número do menu.
// ============================================================
import { useMemo } from "react";
import { useMutation, useQueries, useQueryClient } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth";
import { ApiError } from "@/services/api";
import { paraConferirApi, type RespostaDaLista, type RespostaDoConferir, type Situacao } from "@/services/paraConferirApi";

export const PARA_CONFERIR_QUERY_KEY = "sync-pendencias";
export const PARA_CONFERIR_RESUMO_KEY = "sync-pendencias-resumo";
/** Até quantas por loja a tela mostra de uma vez. */
export const LIMITE_DA_LISTA = 100;

export type LojaParaConferir = { id: string; nome: string };

export type ListaDaLoja = {
  loja: LojaParaConferir;
  estado: "carregando" | "ok" | "erro";
  dados: RespostaDaLista;
  tentarDeNovo: () => void;
};

export const LISTA_VAZIA: RespostaDaLista = { pronto: true, itens: [], abertas: 0, contagem: {}, aparelhos: [], proximo: null, pode_conferir: false };

/** Rota ausente (backend antigo) ou sem acesso nesta loja: conta como "nada para conferir". */
export function semNadaParaMostrar(err: unknown): boolean {
  return err instanceof ApiError && (err.status === 404 || err.status === 403);
}

export async function listarOuVazio(companyId: string, situacao: Situacao, deviceId: string | null): Promise<RespostaDaLista> {
  try {
    const r = await paraConferirApi.listar(companyId, { situacao, deviceId, limit: LIMITE_DA_LISTA });
    return { ...LISTA_VAZIA, ...(r || {}), itens: Array.isArray(r && r.itens) ? r.itens : [] };
  } catch (e) {
    if (semNadaParaMostrar(e)) return LISTA_VAZIA;
    throw e;
  }
}

export function useListasParaConferir(lojas: LojaParaConferir[], situacao: Situacao, deviceId: string | null, ligado = true): ListaDaLoja[] {
  const resultados = useQueries({
    queries: lojas.map((l) => ({
      queryKey: [PARA_CONFERIR_QUERY_KEY, l.id, situacao, deviceId || ""],
      queryFn: () => listarOuVazio(l.id, situacao, deviceId),
      enabled: ligado && !!l.id,
      staleTime: 30_000,
      retry: false,
    })),
  });
  return lojas.map((loja, i) => {
    const r: any = resultados[i] || {};
    const estado: ListaDaLoja["estado"] = r.isError ? "erro" : r.data ? "ok" : "carregando";
    return {
      loja,
      estado,
      dados: r.data || LISTA_VAZIA,
      tentarDeNovo: () => { if (typeof r.refetch === "function") void r.refetch(); },
    };
  });
}

/** Número de abertas somado das lojas (o número do item do menu). Falha ou rota ausente = 0. */
export function useContagemParaConferir(lojaIds: string[], ligado = true): number {
  const resultados = useQueries({
    queries: lojaIds.map((id) => ({
      queryKey: [PARA_CONFERIR_RESUMO_KEY, id],
      queryFn: async () => {
        try { const r = await paraConferirApi.resumo(id); return Number(r && r.abertas) || 0; } catch { return 0; }
      },
      enabled: ligado && !!id,
      staleTime: 60_000,
      refetchInterval: 5 * 60_000,
      retry: false,
    })),
  });
  return resultados.reduce((n, r: any) => n + (Number(r && r.data) || 0), 0);
}

export function useConferir() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { companyId: string; opId: string }): Promise<RespostaDoConferir> =>
      paraConferirApi.conferir(v.companyId, v.opId),
    onSuccess: (_r, v) => {
      // Sai das abertas na hora (todas as variações de filtro desta loja).
      qc.setQueriesData({ queryKey: [PARA_CONFERIR_QUERY_KEY, v.companyId, "aberta"] }, (antes: RespostaDaLista | undefined) => {
        if (!antes) return antes;
        const saiu = antes.itens.find((i) => i.op_id === v.opId);
        if (!saiu) return antes;
        const contagem = { ...(antes.contagem || {}) };
        const tipos = new Set(saiu.status === "rejeitada" ? ["REJEITADA"] : saiu.pendencias.map((p) => p.tipo));
        tipos.forEach((t) => { if (contagem[t]) contagem[t] = Math.max(0, contagem[t] - 1); });
        return {
          ...antes,
          itens: antes.itens.filter((i) => i.op_id !== v.opId),
          abertas: antes.abertas == null ? antes.abertas : Math.max(0, antes.abertas - 1),
          contagem,
        };
      });
      void qc.invalidateQueries({ queryKey: [PARA_CONFERIR_QUERY_KEY, v.companyId, "conferida"] });
      void qc.invalidateQueries({ queryKey: [PARA_CONFERIR_RESUMO_KEY, v.companyId] });
    },
  });
}

/**
 * Número do item "Para conferir" do menu: abertas da loja atual, ou de todas
 * no consolidado. Só consulta quem tem o módulo. O item só aparece no menu
 * com algo aberto (loja que não vende sem internet não ganha item vazio).
 */
export function useAbertasNoMenu(temModulo: boolean): number {
  const token = useAuthStore((s: any) => s.token);
  const company = useAuthStore((s: any) => s.company);
  const disponiveis = useAuthStore((s: any) => s.availableCompanies);
  const consolidado = !!useAuthStore((s: any) => s.consolidatedView);
  const ids = useMemo(() => {
    if (consolidado) return (disponiveis || []).filter((c: any) => c && c.id).map((c: any) => String(c.id));
    return company && company.id ? [String(company.id)] : [];
  }, [consolidado, company && company.id, disponiveis]);
  return useContagemParaConferir(ids, !!token && temModulo);
}
