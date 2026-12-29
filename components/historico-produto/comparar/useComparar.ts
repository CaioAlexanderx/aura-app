// As buscas de "Comparar". A seção é a última da tela e nunca atrasa o resto:
// espera o resumo e a lista, e busca quando chega perto da vista ou quando a
// pessoa toca na pílula. Servidor sem a rota: nem a seção nem a pílula existem.
// Para saber isso, a primeira vez não espera a rolagem.
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { WEB, SEM_MOVIMENTO_CFG } from "@/components/screens/configuracoes/casca/cfgVisual";
import { historicoProdutoApi, type AlvoDoHistorico } from "@/services/historicoProdutoApi";
import { CHAVE, dono, mantem, periodo } from "../useHistoricoDoProduto";
import type { Ambito, Medida } from "./tipos";

const NO_AR = [CHAVE, "comparar-no-ar"];
const FRESCO_MS = 60_000;
const semARota = (e: any): boolean => (e?.status === 404 && !e?.data?.code) || e?.status === 503;

export function useComparar(alvo: AlvoDoHistorico | null, pronto: boolean) {
  const qc = useQueryClient();
  const [ambito, setAmbito] = useState<Ambito>("categoria");
  const [medida, setMedida] = useState<Medida>("pecas");
  const [perto, setPerto] = useState(false);
  /** O que vem logo antes da seção: aparecendo, ela já busca. */
  const antes = useRef<any>(null);
  const secao = useRef<any>(null);
  const noAr = useQuery<boolean>({ queryKey: NO_AR, queryFn: () => false, enabled: false, staleTime: Infinity }).data;

  useEffect(() => {
    if (!pronto || perto) return;
    if (!WEB || typeof IntersectionObserver === "undefined" || !antes.current) { setPerto(true); return; }
    const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) setPerto(true); });
    io.observe(antes.current);
    // Quem pula direto para o fim da página não passa pelo que vem antes.
    if (secao.current) io.observe(secao.current);
    return () => io.disconnect();
  }, [pronto, perto, noAr]);

  const dados = useQuery({
    queryKey: [CHAVE, "comparar", dono(alvo), periodo(alvo), ambito, medida],
    queryFn: async () => {
      try {
        const r = await historicoProdutoApi.comparar(alvo as AlvoDoHistorico, { ambito, medida });
        qc.setQueryData(NO_AR, true);
        return r;
      } catch (e) {
        if (qc.getQueryData(NO_AR) !== true) qc.setQueryData(NO_AR, !semARota(e));
        throw e;
      }
    },
    enabled: !!alvo && pronto && noAr !== false && (perto || noAr === undefined),
    staleTime: FRESCO_MS,
    retry: 0,
    placeholderData: mantem(dono(alvo)),
  });

  /** A pílula do cabeçalho: busca, desce até a seção e leva o foco junto. */
  function ir() {
    setPerto(true);
    try {
      secao.current?.focus?.({ preventScroll: true });
      secao.current?.scrollIntoView?.({ behavior: SEM_MOVIMENTO_CFG ? "auto" : "smooth", block: "start" });
    } catch { /* sem rolagem */ }
  }
  return { visivel: noAr === true, dados, ambito, setAmbito, medida, setMedida, antes, secao, ir };
}
export type EstadoDeComparar = ReturnType<typeof useComparar>;

export function useLadoALado(alvo: AlvoDoHistorico, outro: string | null) {
  return useQuery({
    queryKey: [CHAVE, "comparar-par", dono(alvo), periodo(alvo), outro],
    queryFn: () => historicoProdutoApi.compararCom(alvo, outro as string),
    enabled: !!outro,
    staleTime: FRESCO_MS,
    retry: 0,
    placeholderData: mantem(dono(alvo)),
  });
}

const ESPERA_DA_DIGITACAO_MS = 250;
export function useBuscaDeProduto(alvo: AlvoDoHistorico, texto: string) {
  const [q, setQ] = useState("");
  useEffect(() => {
    const espera = setTimeout(() => setQ(texto.trim()), ESPERA_DA_DIGITACAO_MS);
    return () => clearTimeout(espera);
  }, [texto]);
  return useQuery({
    queryKey: [CHAVE, "comparar-busca", dono(alvo), periodo(alvo), q],
    queryFn: () => historicoProdutoApi.buscar(alvo, q),
    staleTime: FRESCO_MS,
    retry: 0,
    placeholderData: mantem(dono(alvo)),
  });
}
