// ============================================================
// AURA. — Decants (Perfumaria, fase 3): consultas e gravações
//
// A tela segue a loja ativa (company.id). No consolidado multi-CNPJ a rota
// pede a loja antes (RequireCompanyScope): o frasco e o decant são de UMA
// loja. Depois de cada gravação: estado, lista, registro, o "dá para fazer"
// do Caixa e o catálogo (o frasco aberto sai do estoque) são lidos de novo.
// ============================================================
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { decantsApi, type AberturaDoFrasco, type DecantParaGravar } from "@/services/decantsApi";
import type { EstadoDecants } from "@/utils/decants";

export const DECANTS_ESTADO_KEY = "decants-estado";
export const DECANTS_LISTA_KEY = "decants-lista";
export const DECANTS_REGISTRO_KEY = "decants-registro";
export const DECANTS_CAIXA_KEY = "decants-caixa";

export function useEstadoDecants(companyId: string | null | undefined, ativo = true) {
  return useQuery<EstadoDecants>({
    queryKey: [DECANTS_ESTADO_KEY, companyId],
    queryFn: () => decantsApi.estado(String(companyId)),
    enabled: !!companyId && ativo,
    staleTime: 30_000,
    retry: false,
  });
}

export function useListaDeDecants(companyId: string | null | undefined) {
  return useQuery({
    queryKey: [DECANTS_LISTA_KEY, companyId],
    queryFn: () => decantsApi.lista(String(companyId)),
    enabled: !!companyId,
    staleTime: 15_000,
    retry: false,
  });
}

export function useRegistroDeDecants(companyId: string | null | undefined, ativo: boolean) {
  return useQuery({
    queryKey: [DECANTS_REGISTRO_KEY, companyId],
    queryFn: () => decantsApi.registro(String(companyId)),
    enabled: !!companyId && ativo,
    staleTime: 15_000,
    retry: false,
  });
}

export function useLotesDoFrasco(companyId: string | null | undefined, productId: string | null, variantId: string | null) {
  return useQuery({
    queryKey: ["decants-lotes", companyId, productId, variantId],
    queryFn: () => decantsApi.lotes(String(companyId), String(productId), variantId),
    enabled: !!companyId && !!productId,
    staleTime: 0,
    retry: false,
  });
}

export function useGravarDecants(companyId: string | null | undefined) {
  const qc = useQueryClient();
  const recarregar = () => {
    void qc.invalidateQueries({ queryKey: [DECANTS_ESTADO_KEY, companyId] });
    void qc.invalidateQueries({ queryKey: [DECANTS_LISTA_KEY, companyId] });
    void qc.invalidateQueries({ queryKey: [DECANTS_REGISTRO_KEY, companyId] });
    void qc.invalidateQueries({ queryKey: [DECANTS_CAIXA_KEY, companyId] });
    void qc.invalidateQueries({ queryKey: ["decants-lotes", companyId] });
    void qc.invalidateQueries({ queryKey: ["products", companyId] });
    void qc.invalidateQueries({ queryKey: ["pdv-settings"] });
  };
  const cid = String(companyId);
  return {
    aceitar: useMutation({ mutationFn: (versao: string) => decantsApi.aceitar(cid, versao), onSuccess: recarregar }),
    ligar: useMutation({ mutationFn: (ligado: boolean) => decantsApi.ligar(cid, ligado), onSuccess: recarregar }),
    criar: useMutation({ mutationFn: (corpo: DecantParaGravar) => decantsApi.criar(cid, corpo), onSuccess: recarregar }),
    editar: useMutation({
      mutationFn: (v: { productId: string; corpo: Partial<DecantParaGravar> }) => decantsApi.editar(cid, v.productId, v.corpo),
      onSuccess: recarregar,
    }),
    abrirFrasco: useMutation({ mutationFn: (corpo: AberturaDoFrasco) => decantsApi.abrirFrasco(cid, corpo), onSuccess: recarregar }),
    encerrarFrasco: useMutation({
      mutationFn: (v: { frascoId: string; motivo: string }) => decantsApi.encerrarFrasco(cid, v.frascoId, v.motivo),
      onSuccess: recarregar,
    }),
    abrirTester: useMutation({
      mutationFn: (corpo: { product_id: string; variant_id: string; tester_variant_id: string }) => decantsApi.abrirTester(cid, corpo),
      onSuccess: recarregar,
    }),
  };
}
