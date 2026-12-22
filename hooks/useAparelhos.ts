// ============================================================
// AURA. — Aparelhos das lojas (ap-35, tela Configurações › Aparelhos)
//
// Uma consulta por loja (GET /companies/:id/sync/devices). Numa loja só, é
// uma; no consolidado multi-CNPJ, uma por loja da lista que o app já tem
// (availableCompanies), e a tela mostra uma seção por loja: o aparelho é de
// UMA empresa (a licença leva só o company_id dela).
//
// 404 vira lista vazia: antes do Aura-backend#1224 entrar a rota não existe
// ("Rota nao encontrada"), e a tela mostra o vazio, não um erro vermelho.
//
// Bloquear (DELETE) atualiza o cache na hora: o computador desce para o fim,
// esmaecido, sem esperar a lista voltar.
// ============================================================
import { useMutation, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/services/api";
import { useEffect, useState } from "react";
import { aparelhosApi, type Aparelho, type EstadoDoCofreFiscal, type GuiaRudfto, type RespostaDoBloqueio } from "@/services/aparelhosApi";
import { estadoDoCofreLocal, type EstadoDoCofreLocal } from "@/lib/offline/cofreFiscal";

export const APARELHOS_QUERY_KEY = "sync-devices";

export type LojaDosAparelhos = { id: string; nome: string; papel: string | null };

export type AparelhosDaLoja = {
  loja: LojaDosAparelhos;
  estado: "carregando" | "ok" | "erro";
  aparelhos: Aparelho[];
  tentarDeNovo: () => void;
};

/** A rota ainda não existe no servidor (backend antes do ap-07): conta como "nenhum aparelho". */
export function rotaAusente(err: unknown): boolean {
  return err instanceof ApiError && err.status === 404;
}

export async function listarOuVazio(companyId: string): Promise<Aparelho[]> {
  try {
    return await aparelhosApi.listar(companyId);
  } catch (e) {
    if (rotaAusente(e)) return [];
    throw e;
  }
}

export function useAparelhosDasLojas(lojas: LojaDosAparelhos[], ligado = true): AparelhosDaLoja[] {
  const resultados = useQueries({
    queries: lojas.map((l) => ({
      queryKey: [APARELHOS_QUERY_KEY, l.id],
      queryFn: () => listarOuVazio(l.id),
      enabled: ligado && !!l.id,
      staleTime: 30_000,
      retry: false,
    })),
  });
  return lojas.map((loja, i) => {
    const r: any = resultados[i] || {};
    const estado: AparelhosDaLoja["estado"] = r.isError ? "erro" : r.data ? "ok" : "carregando";
    return {
      loja,
      estado,
      aparelhos: Array.isArray(r.data) ? r.data : [],
      tentarDeNovo: () => { if (typeof r.refetch === "function") void r.refetch(); },
    };
  });
}

export function useBloquearAparelho() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { companyId: string; deviceId: string }): Promise<RespostaDoBloqueio> =>
      aparelhosApi.bloquear(v.companyId, v.deviceId),
    onSuccess: (r, v) => {
      qc.setQueryData([APARELHOS_QUERY_KEY, v.companyId], (antes: Aparelho[] | undefined) =>
        (antes || []).map((a) =>
          a.device_id === v.deviceId
            ? { ...a, bloqueado: true, bloqueado_em: (r && r.bloqueado_em) || a.bloqueado_em || new Date().toISOString() }
            : a));
    },
  });
}

/** ap-54a: guia do termo no RUDFTO de uma loja. Só busca quando a pessoa abre o guia. */
export function useGuiaRudfto(companyId: string, ligado: boolean) {
  return useQuery<GuiaRudfto>({
    queryKey: [APARELHOS_QUERY_KEY, companyId, "guia-rudfto"],
    queryFn: () => aparelhosApi.guiaRudfto(companyId),
    enabled: ligado && !!companyId,
    staleTime: 60_000,
    retry: false,
  });
}

/** ap-54a: a loja emite NFC-e quando algum computador dela tem série. */
export function lojaComSerieNfce(aparelhos: Aparelho[]): boolean {
  return (aparelhos || []).some((a) => a && a.nfce_serie != null);
}

/**
 * ap-54b: dono/admin liga ou desliga "este computador emite em contingência".
 * Atualiza o cache na hora (desligar também limpa a chave no servidor).
 */
export function usePermitirContingencia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { companyId: string; deviceId: string; permitir: boolean; chaveImpressao?: string | null }): Promise<EstadoDoCofreFiscal> =>
      aparelhosApi.permitirContingencia(v.companyId, v.deviceId, v.permitir, v.chaveImpressao),
    onSuccess: (r, v) => {
      qc.setQueryData([APARELHOS_QUERY_KEY, v.companyId], (antes: Aparelho[] | undefined) =>
        (antes || []).map((a) =>
          a.device_id === v.deviceId
            ? {
              ...a,
              cofre_fiscal: {
                permitido: !!(r && r.permitido),
                permitido_em: (r && r.permitido_em) || null,
                chave_registrada: !!(r && r.chave_registrada),
                ultima_entrega_em: (r && r.ultima_entrega_em) || null,
              },
            }
            : a));
    },
  });
}

/**
 * ap-54b: o que ESTE computador tem no cofre fiscal (só o estado, vindo do
 * processo principal). null fora do app para PC ou em casca antiga.
 */
export function useCofreFiscalLocal(ligado: boolean): EstadoDoCofreLocal | null {
  const [estado, setEstado] = useState<EstadoDoCofreLocal | null>(null);
  useEffect(() => {
    if (!ligado) return;
    let vivo = true;
    void estadoDoCofreLocal().then((e) => { if (vivo) setEstado(e); });
    return () => { vivo = false; };
  }, [ligado]);
  return estado;
}
