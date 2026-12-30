// Dados das artes: quem assina (a loja do produto) e a sugestão do dia.
import { useQuery } from "@tanstack/react-query";
import { request } from "@/services/api";
import { artesApi, type SugestoesDeArte } from "@/services/artesApi";
import { companiesApi } from "@/services/companiesApi";
import { useAuthStore } from "@/stores/auth";
import { enderecoDaFoto } from "@/utils/arte/imagens";
import { montarLojaDaArte } from "@/utils/arte/lojaDaArte";
import type { LojaDaArte } from "@/utils/arte/tipos";

/** A loja que assina. Vale para qualquer loja da pessoa, não só a que está aberta. */
export function useLojaDaArte(id?: string | null): { loja: LojaDaArte | null; pronta: boolean } {
  const { company, availableCompanies, isDemo } = useAuthStore();
  const ligado = !!id && !isDemo;
  const base: any = (availableCompanies || []).find((l) => String(l.id) === id) || (company && String(company.id) === id ? company : null);
  const perfil = useQuery({
    queryKey: ["company-profile", id],
    queryFn: () => companiesApi.getProfile(id as string),
    enabled: ligado,
    staleTime: 60_000,
    retry: 1,
  });
  const plano = String(perfil.data?.plan || base?.plan || "").toLowerCase();
  // O Canal Digital é do Negócio para cima: no Essencial não há o que perguntar.
  const temCanal = ligado && !perfil.isLoading && !!plano && plano !== "essencial";
  const canal = useQuery({
    queryKey: ["digitalChannel", id],
    queryFn: () => request<any>(`/companies/${id}/digital-channel`),
    enabled: temCanal,
    staleTime: 60_000,
    retry: 0,
  });
  if (!id) return { loja: null, pronta: false };
  return {
    loja: montarLojaDaArte({ ...(base || {}), id }, perfil.data, canal.data),
    pronta: !ligado || (!perfil.isLoading && (!temCanal || !canal.isLoading)),
  };
}

export const CHAVE_DAS_SUGESTOES = "artes-sugestoes";

/** Peça sem foto não vira arte: não entra no aviso do Painel nem em Avisar clientes. */
const soComFoto = (r: SugestoesDeArte): SugestoesDeArte => ({ ...r, itens: (r.itens || []).filter((i) => enderecoDaFoto(i.imagem)) });

/** A sugestão do dia. O servidor monta uma por dia: não precisa perguntar toda hora. */
export function useSugestoesDeArte(ligado = true) {
  const { company, consolidatedView, availableCompanies, isDemo } = useAuthStore();
  const todas = !!consolidatedView;
  // Em "Todas as lojas" não há loja aberta: pergunta pela principal, com o escopo do grupo.
  const lojas = availableCompanies || [];
  const loja = String((todas ? (lojas.find((l) => l.is_primary) || lojas[0])?.id : company?.id) || "");
  const consulta = useQuery({
    queryKey: [CHAVE_DAS_SUGESTOES, loja, todas],
    queryFn: () => artesApi.sugestoes(loja, todas),
    select: soComFoto,
    enabled: ligado && !!loja && !isDemo,
    staleTime: 10 * 60_000,
    retry: 0,
    refetchOnWindowFocus: false,
  });
  return { ...consulta, loja, todas, quem: todas ? "todas" : loja };
}
