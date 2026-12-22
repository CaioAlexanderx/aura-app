// ============================================================
// AURA. — Estoque sem internet no app para PC (card ap-36, 22/12/2026)
//
// O que a tela de Estoque precisa para funcionar offline, só no app para PC
// (ehDesktop); no navegador e no celular tudo fica desligado e nada muda.
//
//   - permissão: a mesma resposta de /auth/my-permissions da tela (mesma
//     query e chave de useEstoqueConsulta). Com resposta, ela é guardada no
//     PC; sem servidor, vale a guardada. Sem nenhuma das duas, o acesso não
//     é sabido e a entrada/conferência offline não aparecem.
//   - podeGravar: quem mexe no estoque online (podeMexerNoEstoque, a regra do
//     servidor), loja escolhida (nunca no consolidado: o ajuste é só da loja
//     dona) e fora da demonstração.
//   - guardadas: entradas e conferências que esperam subir. Relida quando a
//     faixa de conexão muda (o motor terminou uma rodada) e depois de gravar.
// ============================================================
import { useCallback, useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { request } from "@/services/api";
import { useAuthStore } from "@/stores/auth";
import { permissionsQueryKey } from "@/utils/permissionsQueryKey";
import { estaEmConsulta, podeMexerNoEstoque, podeVerCusto } from "@/utils/estoqueConsulta";
import { ehDesktop } from "@/lib/desktop";
import { conexaoDoCaixa } from "@/lib/offline/conexaoDoCaixa";
import { estoqueGuardadoNoPc, guardarPermissoesNoPc, permissoesDoPc } from "@/lib/offline/estoquePelaFila";

export type EstoqueOffline = {
  /** App para PC (o resto vale só nele). */
  noPc: boolean;
  /** A permissão que vale agora (servidor, ou guardada no PC), ou null. */
  permissoes: any | null;
  /** Pode dar entrada e conferir sem internet. */
  podeGravar: boolean;
  /** Pela permissão guardada: só consulta (para a tela offline esconder o que grava). */
  consulta: boolean;
  /** Pela permissão sabida: não vê custo (sem permissão sabida, também não). */
  semCusto: boolean;
  /** Entradas e conferências guardadas no PC, esperando subir. */
  guardadas: number;
  /** Relê `guardadas` (depois de gravar). */
  recontar: () => void;
};

export function useEstoqueOffline(): EstoqueOffline {
  const { company, token, consolidatedView, isDemo, user } = useAuthStore() as any;
  const noPc = ehDesktop();
  const companyId: string | null = company?.id || null;
  const userId: string | null = user?.id || null;
  const qc = useQueryClient();

  const { data } = useQuery({
    queryKey: permissionsQueryKey(companyId, !!consolidatedView),
    queryFn: () => request<any>("/auth/my-permissions"),
    enabled: !!token,
    staleTime: 5 * 60000,
    retry: 1,
  });

  // Com resposta do servidor: guarda no PC (só a loja escolhida).
  useEffect(() => {
    if (!noPc || !data || consolidatedView || !companyId || !userId) return;
    guardarPermissoesNoPc(companyId, userId, data).catch(() => undefined);
  }, [noPc, data, consolidatedView, companyId, userId]);

  // Sem resposta: a guardada.
  const [guardada, setGuardada] = useState<any | null>(null);
  useEffect(() => {
    let vivo = true;
    setGuardada(null);
    if (!noPc || consolidatedView || !companyId || !userId) return;
    permissoesDoPc(companyId, userId).then((p) => { if (vivo) setGuardada(p); }).catch(() => undefined);
    return () => { vivo = false; };
  }, [noPc, consolidatedView, companyId, userId]);

  const [guardadas, setGuardadas] = useState(0);
  const recontar = useCallback(() => {
    if (!noPc) return;
    estoqueGuardadoNoPc().then(setGuardadas).catch(() => undefined);
  }, [noPc]);

  // O motor terminou uma rodada (subiu, ou caiu a conexão): reconta e, se
  // algo subiu, a lista busca o saldo de novo.
  useEffect(() => {
    if (!noPc) return;
    recontar();
    let antes = conexaoDoCaixa.ler()?.operacoesGuardadas ?? null;
    return conexaoDoCaixa.assinar(() => {
      const agora = conexaoDoCaixa.ler()?.operacoesGuardadas ?? null;
      recontar();
      if (antes !== null && agora !== null && agora < antes && companyId) {
        qc.invalidateQueries({ queryKey: ["products", companyId] });
      }
      antes = agora;
    });
  }, [noPc, recontar, companyId, qc]);

  const permissoes = noPc ? (data ?? guardada ?? null) : (data ?? null);
  const podeGravar = noPc && !isDemo && !consolidatedView && !!companyId && podeMexerNoEstoque(permissoes);
  return {
    noPc,
    permissoes,
    podeGravar,
    consulta: estaEmConsulta(permissoes),
    semCusto: !permissoes || estaEmConsulta(permissoes) || !podeVerCusto(permissoes),
    guardadas,
    recontar,
  };
}
