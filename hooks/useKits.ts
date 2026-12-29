// ============================================================
// AURA. — Kits e presentes (Perfumaria, fase 2): consultas e gravações
//
// A tela segue a loja ativa (company.id). No consolidado multi-CNPJ a rota
// pede a loja antes (RequireCompanyScope): o kit é de UMA loja, com os
// componentes dela.
//
// Sem a rota no ar (404 sem código, backend antigo): `semRota`, aviso curto.
// Depois de qualquer gravação, a lista, o kit e o catálogo (o kit é um
// produto do Caixa e o estoque muda) são lidos de novo.
// ============================================================
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/services/api";
import { kitsApi } from "@/services/kitsApi";
import { codigoDoErro, type ItemDoKitApi, type KitDetalhe, type KitParaGravar, type KitResumo } from "@/utils/kits";

export const KITS_QUERY_KEY = "kits";
export const KIT_QUERY_KEY = "kit";

/** Rota ainda inexistente: 404 sem código. */
export function rotaDosKitsAusente(e: unknown): boolean {
  if (!(e instanceof ApiError) || e.status !== 404) return false;
  const c = codigoDoErro(e);
  return !c || c === "NOT_FOUND";
}

export type ListaDeKits = { kits: KitResumo[]; semRota: boolean };

export function useListaDeKits(companyId: string | null | undefined) {
  return useQuery<ListaDeKits>({
    queryKey: [KITS_QUERY_KEY, companyId],
    queryFn: async () => {
      try {
        const r = await kitsApi.listar(String(companyId));
        return { kits: Array.isArray(r && r.kits) ? r.kits : [], semRota: false };
      } catch (e) {
        if (rotaDosKitsAusente(e)) return { kits: [], semRota: true };
        throw e;
      }
    },
    enabled: !!companyId,
    staleTime: 30_000,
    retry: false,
  });
}

export function useKit(companyId: string | null | undefined, kitId: string | null | undefined) {
  return useQuery<{ kit: KitDetalhe & { itens?: ItemDoKitApi[] }; itens?: ItemDoKitApi[] }>({
    queryKey: [KIT_QUERY_KEY, companyId, kitId],
    queryFn: () => kitsApi.abrir(String(companyId), String(kitId)),
    enabled: !!companyId && !!kitId,
    staleTime: 0,
    retry: false,
  });
}

export function useGravarKit(companyId: string | null | undefined) {
  const qc = useQueryClient();
  const recarregar = () => {
    void qc.invalidateQueries({ queryKey: [KITS_QUERY_KEY, companyId] });
    void qc.invalidateQueries({ queryKey: [KIT_QUERY_KEY, companyId] });
    void qc.invalidateQueries({ queryKey: ["products", companyId] });
    // Montar e desmontar mexem nos lotes: o "Dá para montar" lê os vencidos de novo.
    void qc.invalidateQueries({ queryKey: ["validades-caixa", companyId] });
  };
  const salvar = useMutation({
    mutationFn: (v: { id?: string | null; corpo: KitParaGravar }) =>
      v.id ? kitsApi.editar(String(companyId), v.id, v.corpo) : kitsApi.criar(String(companyId), v.corpo),
    onSuccess: recarregar,
  });
  const apagar = useMutation({
    mutationFn: (id: string) => kitsApi.apagar(String(companyId), id),
    onSuccess: recarregar,
  });
  const montar = useMutation({
    mutationFn: (v: { id: string; quantidade: number; desmontar?: boolean }) =>
      v.desmontar ? kitsApi.desmontar(String(companyId), v.id, v.quantidade) : kitsApi.montar(String(companyId), v.id, v.quantidade),
    onSuccess: recarregar,
  });
  return { salvar, apagar, montar };
}
