// A mudança aberta desta loja, ou o que a tela mostra no lugar dela.
import type { ReactNode } from "react";
import { Redirect } from "expo-router";
import type { Mudanca, SituacaoDoCrediario } from "@/services/mudancaApi";
import { lerErro } from "@/utils/mudanca";
import { Parou, TelaEsperando } from "./pecas";
import { useMudanca } from "./useMudanca";

export function ComMudanca({ companyId, children }: { companyId: string; children: (m: Mudanca, crediario: SituacaoDoCrediario | null) => ReactNode }) {
  const q = useMudanca(companyId, true, true);
  if (!q.data) {
    if (q.isLoading) return <TelaEsperando />;
    const erro = lerErro(q.error);
    // Servidor antigo ou chave desligada: esta tela não existe.
    if (erro.status === 404 || erro.code === "MUDANCA_DESLIGADA") return <Redirect href={"/" as any} />;
    return <Parou erro={erro} onTentar={() => q.refetch()} />;
  }
  if (!q.data.ligada) return <Redirect href={"/" as any} />;
  if (!q.data.mudanca) return <Parou erro={{ texto: "Não há importação para conferir.", fim: true, code: "" }} />;
  return <>{children(q.data.mudanca, q.data.crediario || null)}</>;
}
