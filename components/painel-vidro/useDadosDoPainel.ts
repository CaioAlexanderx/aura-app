// ============================================================
// AURA. — Os dados de apoio do Painel (28/12/2026)
//
// Os números principais continuam vindo de /dashboard, no próprio Painel. Aqui
// ficam o que o complementa: análise do período, vendas e notas sem NCM. Tudo
// se atualiza junto, de minuto em minuto, e para com a aba escondida (o
// react-query não repete em segundo plano).
// ============================================================
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { companiesApi } from "@/services/api";
import { meAggregatesApi } from "@/services/meAggregates";
import { nfceApi } from "@/services/nfceApi";
import { salesApi } from "@/services/salesApi";
import { useAuthStore } from "@/stores/auth";
import { esperaNcm } from "@/utils/notaSemNcm";
import { PERIODO_DA_ANALISE, type AnaliseDeVendas, type PeriodoDoPainel } from "./regras/resultado";
import type { NotaSemNcm } from "./regras/precisaDeVoce";
import type { VendaDoPainel } from "./regras/vendas";

/** De quanto em quanto tempo o Painel pede números novos ao servidor. */
export const ATUALIZA_A_CADA_MS = 60_000;
export const AO_VIVO = { refetchInterval: ATUALIZA_A_CADA_MS, refetchIntervalInBackground: false } as const;
// Quem acabou de vender e volta ao Painel vê a venda: o Caixa limpa a chave
// "dashboard", estas duas consultas se refazem sempre que a tela abre.
const AO_ABRIR = { ...AO_VIVO, refetchOnMount: "always" } as const;
export const CHAVE_DAS_VENDAS_DO_PAINEL = "painel-vendas";
export const QUANTAS_VENDAS = 7;
const TETO_DA_LISTA = 200;

/** A hora de agora, para "há 12 minutos" andar e o dia virar sozinho. Parada com a aba escondida. */
export function useAgora(): Date {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    const doc = typeof document !== "undefined" ? document : null;
    const anda = () => { if (!doc || doc.visibilityState !== "hidden") setAgora(new Date()); };
    const t = setInterval(anda, ATUALIZA_A_CADA_MS);
    doc?.addEventListener("visibilitychange", anda);
    return () => { clearInterval(t); doc?.removeEventListener("visibilitychange", anda); };
  }, []);
  return agora;
}

function useEscopo() {
  const { company, consolidatedView, token, isDemo } = useAuthStore();
  const consolidado = !!consolidatedView;
  const cid = company?.id as string | undefined;
  return { consolidado, cid, escopo: consolidado ? "me" : cid, pronto: !!token && !isDemo && (consolidado || !!cid) };
}

/** Hoje se compara pelo /dashboard (salesTodayPrev); 7 dias e Mês, por aqui. */
export function useAnalise(periodo: PeriodoDoPainel, ligado: boolean) {
  const { consolidado, cid, escopo, pronto } = useEscopo();
  const p = PERIODO_DA_ANALISE[periodo];
  return useQuery<AnaliseDeVendas>({
    queryKey: ["salesAnalytics", escopo, p, "day", "painel"],
    queryFn: () => (consolidado
      ? meAggregatesApi.salesAnalytics({ period: p, group_by: "day", comparar: periodo !== "hoje" }) as Promise<AnaliseDeVendas>
      : companiesApi.salesAnalytics(cid as string, p, "day", periodo !== "hoje")),
    enabled: pronto && ligado,
    staleTime: 15_000,
    retry: 1,
    ...AO_ABRIR,
  });
}

/** `desde`: "2026-01-12" (só as desse dia em diante, para as barras por hora). */
export function useVendasDoPainel(ligado: boolean, desde?: string) {
  const { consolidado, cid, escopo, pronto } = useEscopo();
  return useQuery<{ sales: VendaDoPainel[]; total: number }>({
    queryKey: [CHAVE_DAS_VENDAS_DO_PAINEL, escopo, desde || "ultimas"],
    queryFn: async () => {
      const filtro = { status: "active" as const, limit: desde ? TETO_DA_LISTA : QUANTAS_VENDAS, ...(desde ? { date_from: desde + "T00:00:00-03:00" } : {}) };
      const r = consolidado ? await meAggregatesApi.sales(filtro) : await salesApi.list(cid as string, filtro);
      const sales = (r?.sales || []) as VendaDoPainel[];
      return { sales, total: Number(r?.total) || sales.length };
    },
    enabled: pronto && ligado,
    staleTime: 15_000,
    retry: 1,
    ...AO_ABRIR,
  });
}

/** Notas paradas à espera do NCM. Só de uma loja: não há lista somada no servidor. */
export function useNotasSemNcm(ligado: boolean) {
  const { consolidado, cid, pronto } = useEscopo();
  return useQuery<NotaSemNcm[]>({
    queryKey: ["nfce-emissions", cid, "pendentes"],
    queryFn: async () => ((await nfceApi.list(cid as string, { status: "pendente" }))?.emissions || []).filter(esperaNcm) as NotaSemNcm[],
    enabled: pronto && ligado && !consolidado,
    staleTime: 60_000,
    retry: false,
  });
}
