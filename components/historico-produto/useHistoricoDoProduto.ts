// ============================================================
// AURA. — Histórico do produto: buscas e a porta dos links (28/12/2026)
//
// Um link só aparece quando a pessoa pode ver a tela (módulo e permissão de
// Estoque) E o servidor já tem as rotas. Servidor antigo, sem resposta ou sem
// permissão: nada aparece, e a tela de onde o link sairia segue igual.
// ============================================================
import { useMemo } from "react";
import { keepPreviousData, useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth";
import { useVisibleModules, useVisibleModulesProntos } from "@/hooks/useVisibleModules";
import { historicoProdutoApi, type AlvoDoHistorico, type FiltroDaLista, type NaoFecham } from "@/services/historicoProdutoApi";
import type { FiltroDasLinhas } from "./tipos";
import { MOD_HISTORICO, rotaDoHistorico, type PedidoDoHistorico } from "./links";
import type { HistoricoDaLista } from "./Encaixes";

export const CHAVE = "historico-produto";
/** "Ver todas" as vendas de um cliente ou de quem vendeu. */
export type PessoaDaLista = { tipo: "cliente" | "vendedor"; chave: string; texto: string };

/** A pessoa pode ver a tela? Enquanto a permissão carrega, não (nada pisca). */
export function usePodeVerHistorico(): boolean {
  const { isDemo } = useAuthStore();
  const visiveis = useVisibleModules();
  const prontos = useVisibleModulesProntos();
  return prontos && !isDemo && visiveis.has(MOD_HISTORICO);
}

/** Pergunta uma vez por loja se o servidor já responde, com um produto qualquer dela. */
export function useHistoricoNoAr(companyId: string | null | undefined, produto: string | null | undefined): boolean {
  const pode = usePodeVerHistorico();
  const { data } = useQuery({
    queryKey: [CHAVE, "no-ar", companyId],
    queryFn: () => historicoProdutoApi.diferencas(companyId as string, [produto as string]).then(() => true),
    enabled: pode && !!companyId && !!produto,
    staleTime: 10 * 60_000,
    retry: 0,
  });
  return pode && data === true;
}

/**
 * O endereço do histórico de cada produto, ou null se a porta não existe.
 * Produto de outra loja, ou app em "Todas as lojas": o endereço diz a loja.
 */
export function useLinkDoHistorico(companyId: string | null | undefined, amostra: string | null | undefined): ((p: PedidoDoHistorico) => string) | null {
  const { company, consolidatedView } = useAuthStore();
  const noAr = useHistoricoNoAr(companyId, amostra);
  return noAr ? (p) => {
    const loja = p.loja || companyId;
    return rotaDoHistorico({ ...p, loja: !consolidatedView && loja === company?.id ? null : loja });
  } : null;
}

/**
 * As portas dos produtos à vista na lista do Estoque, com "Faltam N". Vem
 * depois da lista e à parte: falhou, a lista segue igual, sem porta e sem aviso.
 */
export function useHistoricoDaLista(companyId: string | null | undefined, ids: string[], ligado: boolean): HistoricoDaLista | undefined {
  const pode = usePodeVerHistorico();
  const { data } = useQuery({
    queryKey: [CHAVE, "diferencas", companyId, ids.join(",")],
    queryFn: () => historicoProdutoApi.diferencas(companyId as string, ids),
    enabled: pode && ligado && !!companyId && ids.length > 0,
    staleTime: 60_000,
    retry: 0,
    placeholderData: mantem(companyId || ""),
  });
  return useMemo(
    () => (pode && ligado && data ? { rota: (produto: string) => rotaDoHistorico({ produto }), diferencas: data } : undefined),
    [pode, ligado, data],
  );
}

/**
 * Quem não fecha, com nome e total, para os Alertas e o Painel. À parte de tudo:
 * servidor antigo, sem permissão ou sem resposta devolve null, sem aviso, e
 * ninguém espera por ela.
 */
export function useNaoFecham({ limite, ligado }: { limite: number; ligado: boolean }): { dados: NaoFecham | null; carregando: boolean } {
  const { company, consolidatedView, availableCompanies } = useAuthStore();
  const pode = usePodeVerHistorico();
  const todas = !!consolidatedView;
  const loja = todas ? (availableCompanies || [])[0]?.id || company?.id : company?.id;
  const q = useQuery({
    queryKey: [CHAVE, "nao-fecham", todas ? "todas" : loja, limite],
    queryFn: () => historicoProdutoApi.naoFecham(loja as string, { todas, limite }),
    enabled: pode && ligado && !!loja,
    staleTime: 60_000,
    retry: 0,
  });
  return { dados: pode && ligado && !q.isError ? q.data || null : null, carregando: q.isLoading };
}

export const dono = (a: AlvoDoHistorico | null): string => (a ? [a.companyId, a.produto, a.todas ? "todas" : "loja"].join("|") : "");
export const periodo = (a: AlvoDoHistorico | null): string => (!a ? "" : a.periodo.tipo === "faixa" ? a.periodo.de + "_" + a.periodo.ate : a.periodo.tipo);
/** Trocar de período ou de filtro mantém a tela de pé; de loja ou de produto, não. */
export function mantem<T>(d: string) {
  return (antes: T | undefined, consulta: any): T | undefined => (consulta && consulta.queryKey[2] === d ? keepPreviousData(antes) : undefined);
}

export function useResumoDoHistorico(alvo: AlvoDoHistorico | null, ligado: boolean) {
  return useQuery({
    queryKey: [CHAVE, "resumo", dono(alvo), periodo(alvo)],
    queryFn: () => historicoProdutoApi.resumo(alvo as AlvoDoHistorico),
    enabled: ligado && !!alvo,
    staleTime: 15_000,
    retry: 0,
    placeholderData: mantem(dono(alvo)),
  });
}

export function filtroDaLista(tipo: FiltroDasLinhas, pessoa: PessoaDaLista | null): FiltroDaLista {
  if (!pessoa) return { tipo };
  return pessoa.tipo === "cliente" ? { tipo: "tudo", cliente: pessoa.chave } : { tipo: "tudo", vendedor: pessoa.chave };
}

export function useLinhasDoHistorico(alvo: AlvoDoHistorico | null, filtro: FiltroDaLista, limite: number, ligado: boolean) {
  return useInfiniteQuery({
    queryKey: [CHAVE, "linhas", dono(alvo), periodo(alvo), filtro.tipo, filtro.cliente || "", filtro.vendedor || "", limite],
    queryFn: ({ pageParam }) => historicoProdutoApi.linhas(alvo as AlvoDoHistorico, filtro, { limite, cursor: pageParam }),
    initialPageParam: null as string | null,
    getNextPageParam: (ultima) => ultima.proximo,
    enabled: ligado && !!alvo,
    staleTime: 15_000,
    retry: 0,
    placeholderData: mantem(dono(alvo)),
  });
}
