// ============================================================
// AURA. — O índice "em que carro a peça serve" (Mecânica e Autopeças, fase 2, 18/12/2026)
//
// Uma leitura por loja (GET /aplicacoes/indice, ou /me/aplicacoes/indice na
// visão "Todas as lojas"), lida uma vez para um Map por peça. Estoque e
// Caixa consultam o Map; nada roda a cada tecla além do filtro.
//
// Liga só na frente 'mecanica' (company.segment), fora da conta demo. Outras
// frentes: a query nem existe (regra do caminho quente).
//
// Loja grande (acima de 250 mil aplicações, TETO_APLICACOES_NO_INDICE no
// servidor): o índice vem sem peças e com a contagem por montadora. A base
// vem do catálogo, e as peças de uma montadora chegam quando a tela pede
// (montadora escolhida na vista "Por veículo" ou citada na busca). Assim o
// aparelho do balcão nunca lê mais que uma montadora de cada vez.
// ============================================================
import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuthStore } from "@/stores/auth";
import { aplicacoesApi } from "@/services/aplicacoesApi";
import {
  INDICE_VAZIO, indiceDoCatalogo, juntarIndices, lerIndice, montadorasDaBusca, pecasPorVeiculoLigado,
  type IndiceDePecas,
} from "@/utils/aplicacoes";

export const CHAVE_DO_INDICE = "aplicacoes-indice";

/** Cinco minutos: o índice muda quando alguém grava a ficha (aí invalida). */
const VALIDADE = 5 * 60 * 1000;

export function usePecasPorVeiculoLigado(): boolean {
  const { company, isDemo } = useAuthStore();
  return pecasPorVeiculoLigado((company as any)?.segment ?? null) && !isDemo && !!company?.id;
}

/**
 * `query`: a busca da tela (pede as montadoras citadas quando o índice vem
 * por montadora). `montadoraEscolhida`: idem, na vista "Por veículo".
 */
export function useIndiceDePecas(o: { query?: string; montadoraEscolhida?: string | null } = {}) {
  const { company, consolidatedView } = useAuthStore();
  const ligado = usePecasPorVeiculoLigado();
  const escopo = consolidatedView ? "me" : String(company?.id || "");
  const principal = useQuery({
    queryKey: [CHAVE_DO_INDICE, escopo],
    queryFn: () => (consolidatedView ? aplicacoesApi.indiceConsolidado() : aplicacoesApi.indice(company!.id)),
    enabled: ligado,
    staleTime: VALIDADE,
    retry: 1,
  });
  const porMontadoraNoServidor = principal.data && principal.data.completo === false;
  const catalogo = useQuery({
    queryKey: ["aplicacoes-catalogo", company?.id],
    queryFn: () => aplicacoesApi.catalogo(company!.id),
    enabled: ligado && !!porMontadoraNoServidor,
    staleTime: VALIDADE,
    retry: 1,
  });

  const base: IndiceDePecas = useMemo(() => {
    if (!ligado || !principal.data) return INDICE_VAZIO;
    const lido = lerIndice(principal.data);
    if (lido.completo) return lido;
    return indiceDoCatalogo(catalogo.data, lido.porMontadora, lido.total);
  }, [ligado, principal.data, catalogo.data]);

  // Acima do teto: as montadoras pedidas até aqui (cada uma, uma leitura).
  const [pedidas, setPedidas] = useState<string[]>([]);
  useEffect(() => { setPedidas([]); }, [escopo]);
  const querem = useMemo(() => {
    if (base.completo) return [] as string[];
    const ids = montadorasDaBusca(base, o.query || "");
    if (o.montadoraEscolhida && base.porMontadora.has(o.montadoraEscolhida)) ids.push(o.montadoraEscolhida);
    return ids.filter((id) => base.porMontadora.has(id));
  }, [base, o.query, o.montadoraEscolhida]);
  useEffect(() => {
    const novas = querem.filter((id) => !pedidas.includes(id));
    if (novas.length) setPedidas((atual) => [...atual, ...novas.filter((id) => !atual.includes(id))]);
  }, [querem]); // eslint-disable-line react-hooks/exhaustive-deps

  // Uma query só para as montadoras pedidas (sem useQueries: as telas que
  // usam isto são testadas com o react-query simulado só com useQuery).
  const partes = useQuery({
    queryKey: [CHAVE_DO_INDICE, escopo, "montadoras", pedidas.join(",")],
    queryFn: () => Promise.all(pedidas.map((mid) => (consolidatedView ? aplicacoesApi.indiceConsolidado(mid) : aplicacoesApi.indice(company!.id, mid)))),
    enabled: ligado && !base.completo && pedidas.length > 0,
    staleTime: VALIDADE,
    retry: 1,
    placeholderData: (anterior: any) => anterior,
  });
  const indice = useMemo(() => {
    if (base.completo || !partes.data) return base;
    let junto = base;
    for (const d of partes.data) if (d) junto = juntarIndices(junto, lerIndice(d));
    return junto;
  }, [base, partes.data]);

  return {
    ligado,
    indice,
    carregando: ligado && (principal.isLoading || partes.isFetching),
    erro: ligado && principal.isError,
  };
}
