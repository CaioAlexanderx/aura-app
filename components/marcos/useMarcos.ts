// ============================================================
// AURA. — Marcos da loja: quando perguntar (30/12/2026)
//
// Uma pergunta por visita ao Painel ou ao Estoque, nunca por venda. Não
// pergunta em "Todas as lojas", no demo, sem internet, com a mensalidade em
// aberto (o marco espera) nem depois que todos já passaram. Servidor que ainda
// não conhece "Cem vendas" e "Um ano de loja" só cala por um dia.
//
// O cartão que apareceu fica até a pessoa sair da tela: a resposta só muda com
// a visita seguinte. Falha é silêncio.
// ============================================================
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { marcosApi, type Marco, type MarcosDaLoja } from "@/services/marcosApi";
import { hojeEmSaoPaulo } from "@/components/calendario-financeiro/regras";
import { useAuthStore } from "@/stores/auth";
import { avisoDeAtraso, estadoDaLoja } from "@/utils/muroDeAssinatura";
import { arteDoMarco } from "./arteDoMarco";

const CHAVE = (companyId: string) => "aura_marcos_todos_" + companyId;
const jaPassaram = (id: string): boolean => { try { return ["1", hojeEmSaoPaulo(new Date())].includes(localStorage.getItem(CHAVE(id)) || ""); } catch { return false; } };
const guardarQuePassaram = (id: string, deVez: boolean) => { try { localStorage.setItem(CHAVE(id), deVez ? "1" : hojeEmSaoPaulo(new Date())); } catch { /* pergunta de novo */ } };

/** A loja aberta, quando ela pode ter marco agora. */
export function useLojaDosMarcos(): string | null {
  const company = useAuthStore((s) => s.company);
  const user = useAuthStore((s) => s.user);
  const trialActive = useAuthStore((s) => s.trialActive);
  const isDemo = useAuthStore((s) => s.isDemo);
  const isStaff = useAuthStore((s) => s.isStaff);
  const consolidado = useAuthStore((s) => s.consolidatedView);
  if (!company?.id || isDemo || consolidado) return null;
  return avisoDeAtraso(estadoDaLoja({ company, user, trialActive, isDemo, isStaff })) ? null : company.id;
}

/** `quais`: os marcos desta tela. `muda`: o que faz perguntar de novo na mesma visita. */
export function useMarcos({ ligado, quais, muda }: { ligado: boolean; quais: readonly Marco[]; muda: string }) {
  const loja = useLojaDosMarcos();
  const [guardado, setGuardado] = useState<string | null>(null);
  const { data } = useQuery({
    queryKey: ["marcos-da-loja", loja, quais.join(), muda],
    queryFn: () => marcosApi.ler(loja!),
    enabled: ligado && !!loja && !jaPassaram(loja),
    staleTime: Infinity,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  // Quem não é dono só recebe a primeira venda, e no Caixa (MarcoDaVenda).
  const marco = data?.mostrar && data.pode_mudar !== false && quais.includes(data.mostrar) && guardado !== loja + data.mostrar ? data.mostrar : null;

  useEffect(() => { if (loja && data?.completo && !data.tem_mais) guardarQuePassaram(loja, data.tem_mais === false); }, [loja, data?.completo, data?.tem_mais]);
  useEffect(() => { if (loja && marco) marcosApi.visto(loja, marco).catch(() => {}); }, [loja, marco]);

  if (!loja || !marco || !data) return null;
  return {
    loja,
    m: data as MarcosDaLoja,
    guardar: arteDoMarco ? async (nome: string) => {
      if (!(await arteDoMarco!(data, { id: loja, nome }))) return;
      setGuardado(loja + marco);
      marcosApi.visto(loja, marco, true).catch(() => {});
    } : undefined,
  };
}
