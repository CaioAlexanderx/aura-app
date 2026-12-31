// ============================================================
// AURA. — As reservas do "Quero essa" de uma loja (31/12/2026)
//
// Uma consulta só, para o Caixa, as Configurações e a folha da arte. Função
// desligada (404), sem Vendas (403) ou servidor ainda sem a tabela: `dados` é
// null e ninguém pergunta de novo nesta visita, nem trocando de tela.
// Fora disso: de minuto em minuto, só com o Caixa na tela (`acompanhar`).
// ============================================================
import { useQuery } from "@tanstack/react-query";
import { reservasApi, type ReservasDaLoja } from "@/services/reservasApi";
import { useAuthStore } from "@/stores/auth";

export const CHAVE_DAS_RESERVAS = "reservas-quero-essa";
export const chaveDasReservas = (loja: string | null | undefined) => [CHAVE_DAS_RESERVAS, loja];

/** Pessoa e loja que já ouviram "não" nesta visita. Recarregar a página zera. */
const semFuncao = new Set<string>();
export const esquecerReservasDesligadas = () => semFuncao.clear();

const NAO_VOLTA = (e: any) => e?.status === 404 || e?.status === 403 || (e?.status === 503 && (e?.code || e?.data?.code) === "SCHEMA_PENDENTE");

export function useReservas(loja: string | null | undefined, { ligado = true, acompanhar = false }: { ligado?: boolean; acompanhar?: boolean } = {}): {
  /** null: nada a mostrar. */
  dados: ReservasDaLoja | null;
} {
  const { isDemo, user } = useAuthStore() as any;
  const quem = `${user?.id || ""}:${loja || ""}`;
  const pergunta = ligado && !!loja && !isDemo && !semFuncao.has(quem);
  const q = useQuery<ReservasDaLoja | null>({
    queryKey: chaveDasReservas(loja),
    queryFn: async () => {
      try {
        const r = await reservasApi.listar(loja as string);
        return r && Array.isArray(r.itens) ? r : null;
      } catch (e) {
        if (!NAO_VOLTA(e)) throw e;
        semFuncao.add(quem);
        return null;
      }
    },
    enabled: pergunta,
    staleTime: 30_000,
    retry: false,
    refetchInterval: acompanhar ? () => (semFuncao.has(quem) ? false : 60_000) : false,
    refetchOnWindowFocus: acompanhar,
  });
  // Sem resposta do servidor (caiu a internet), o cartão sai em vez de mostrar o que pode já não valer.
  const semResposta = !!(q.error as any)?.isNetworkError;
  return { dados: pergunta && !semResposta ? q.data ?? null : null };
}
