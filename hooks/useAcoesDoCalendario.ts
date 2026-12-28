// ============================================================
// AURA. — Calendário do Financeiro: o que ele grava (28/12/2026)
//
// Não existe rota própria: a baixa, a nova data, o desfazer e a edição vão
// pelo MESMO PATCH do lançamento que o Financeiro usa, com o corpo montado por
// corpoDoMovimento (utils/quadroFinanceiro). Criar é o mesmo POST do "Novo
// lançamento". Depois de gravar, invalidateFinanceiroQueries atualiza o
// Financeiro, o Painel e o próprio calendário.
//
// As gravações entram numa fila: o nome corrigido e o "Paguei" logo em seguida
// chegam ao servidor na ordem em que a pessoa fez.
// ============================================================
import { useCallback, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { companiesApi } from "@/services/api";
import { toast } from "@/components/Toast";
import { invalidateFinanceiroQueries } from "@/hooks/useTransactions";
import { corpoDoMovimento, type PedidoDeMovimento } from "@/utils/quadroFinanceiro";
import { CHAVE_DO_CALENDARIO } from "@/hooks/useCalendarioFinanceiro";
import type { CalendarioFinanceiro, ContaDoCalendario } from "@/services/calendarioFinanceiroApi";
import { ddmm, mudarConta } from "@/components/calendario-financeiro/regras";

export function useAcoesDoCalendario(companyId: string | null, onMudou?: () => void) {
  const qc = useQueryClient();
  const fila = useRef<Promise<any>>(Promise.resolve());
  const [salvando, setSalvando] = useState(0);

  const gravar = useCallback(async (fazer: () => Promise<any>, aviso: string | null, naHora?: { id: string; muda: Partial<ContaDoCalendario> }): Promise<boolean> => {
    if (!companyId) return false;
    setSalvando((n) => n + 1);
    if (naHora) {
      await qc.cancelQueries({ queryKey: [CHAVE_DO_CALENDARIO] });
      qc.setQueriesData<CalendarioFinanceiro>({ queryKey: [CHAVE_DO_CALENDARIO] }, (d) => (d ? mudarConta(d, naHora.id, naHora.muda) : d));
    }
    const vez = fila.current.then(fazer);
    fila.current = vez.catch(() => {});
    try {
      await vez;
      if (aviso) toast.success(aviso);
      onMudou?.();
      return true;
    } catch (e: any) {
      toast.error(e?.message || "Não deu para salvar. Confira a conexão e tente de novo.");
      return false;
    } finally {
      // Com erro também: a releitura desfaz o que apareceu antes da resposta.
      invalidateFinanceiroQueries(qc, companyId);
      setSalvando((n) => n - 1);
    }
  }, [companyId, onMudou, qc]);

  const mover = useCallback((conta: ContaDoCalendario, p: Omit<PedidoDeMovimento, "id">) => {
    const aviso = p.mov === "baixa" ? (conta.type === "expense" ? "Marcado como pago." : "Marcado como recebido.")
      : p.mov === "nova_data" ? "Vencimento mudou para " + ddmm(p.data || conta.due_date) + "." : "Baixa desfeita.";
    const muda: Partial<ContaDoCalendario> | null = p.mov === "nova_data" ? { due_date: p.data } : p.mov === "baixa" ? { status: "confirmed" } : { status: "pending" };
    return gravar(() => companiesApi.updateTransaction(companyId as string, conta.id, corpoDoMovimento({ ...p, id: conta.id })), aviso, { id: conta.id, muda });
  }, [companyId, gravar]);

  const editar = useCallback((conta: ContaDoCalendario, corpo: Record<string, any>) =>
    gravar(() => companiesApi.updateTransaction(companyId as string, conta.id, corpo), null), [companyId, gravar]);

  const criar = useCallback((corpo: Record<string, any>, aviso: string) =>
    gravar(() => companiesApi.createTransaction(companyId as string, corpo as any), aviso), [companyId, gravar]);

  return { mover, editar, criar, salvando: salvando > 0 };
}
