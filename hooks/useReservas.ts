// ============================================================
// AURA. — As reservas do "Quero essa" de uma loja (31/12/2026)
//
// Uma consulta só, para o Caixa, as Configurações e a folha da arte. Função
// desligada (404), sem Vendas (403) ou servidor ainda sem a tabela: `dados` é
// null e ninguém pergunta de novo nesta visita, nem trocando de tela.
// Fora disso: de minuto em minuto, só com o Caixa na tela (`acompanhar`).
//
// Entrou ou saiu reserva desde a leitura anterior (chegou outra, venceu, foi
// resolvida em outro aparelho): os produtos são lidos de novo, para o selo e o
// aviso do Caixa acompanharem o cartão. O que esta tela tirou da lista não conta.
// ============================================================
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { reservasApi, type ReservasDaLoja } from "@/services/reservasApi";
import { useAuthStore } from "@/stores/auth";

export const CHAVE_DAS_RESERVAS = "reservas-quero-essa";
export const chaveDasReservas = (loja: string | null | undefined) => [CHAVE_DAS_RESERVAS, loja];

/** Pessoa e loja que já ouviram "não" nesta visita. Recarregar a página zera. */
const semFuncao = new Set<string>();
/** Função ligada, pessoa sem Vendas nem Caixa: não vê as reservas, mas pode ter o Estoque e fazer artes. */
const semVendas = new Set<string>();
export const esquecerReservasDesligadas = () => { semFuncao.clear(); semVendas.clear(); };

const NAO_VOLTA = (e: any) => e?.status === 404 || e?.status === 403 || (e?.status === 503 && (e?.code || e?.data?.code) === "SCHEMA_PENDENTE");

export function useReservas(loja: string | null | undefined, { ligado = true, acompanhar = false }: { ligado?: boolean; acompanhar?: boolean } = {}): {
  /** null: nada a mostrar. */
  dados: ReservasDaLoja | null;
  /** A função está no ar nesta loja, mesmo para quem não vê as reservas. */
  noAr: boolean;
} {
  const { isDemo, user } = useAuthStore() as any;
  const qc = useQueryClient();
  const quem = `${user?.id || ""}:${loja || ""}`;
  const pergunta = ligado && !!loja && !isDemo && !semFuncao.has(quem);
  const q = useQuery<ReservasDaLoja | null>({
    queryKey: chaveDasReservas(loja),
    queryFn: async () => {
      try {
        const r = await reservasApi.listar(loja as string);
        if (!r || !Array.isArray(r.itens)) return null;
        const antes = qc.getQueryData<ReservasDaLoja | null>(chaveDasReservas(loja));
        if (antes && ids(antes) !== ids(r)) qc.invalidateQueries({ queryKey: ["products", loja] });
        return r;
      } catch (e) {
        if (!NAO_VOLTA(e)) throw e;
        semFuncao.add(quem);
        if ((e as any)?.status === 403 && ((e as any).code || (e as any).data?.code) === "SEM_VENDAS") semVendas.add(quem);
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
  const dados = pergunta && !semResposta ? q.data ?? null : null;
  return { dados, noAr: !!dados || (ligado && !isDemo && semVendas.has(quem)) };
}
const ids = (d: ReservasDaLoja) => d.itens.map((r) => r.id).sort().join();

/**
 * O link que separa esta peça abre? O servidor responde pela mesma regra da
 * página (loja publicada, peça que a loja online mostra). Enquanto não
 * responde, se der erro ou com a função desligada: false. Cada abertura
 * pergunta de novo.
 */
export function useLinkDeReservaAbre(loja: string | null | undefined, produtoId: string | null | undefined): boolean {
  const { noAr } = useReservas(loja, { ligado: !!produtoId });
  const q = useQuery<boolean>({
    queryKey: ["link-de-reserva", loja, produtoId],
    queryFn: async () => (await reservasApi.link(loja as string, produtoId as string))?.abre === true,
    enabled: noAr && !!loja && !!produtoId,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
  });
  return noAr && !q.isError && q.data === true;
}
