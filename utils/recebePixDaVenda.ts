// ============================================================
// Recebe na Aura — Pix do Caixa: regras puras da tela (RA-10, 11/12/2026)
//
// O servidor (Aura-backend, services/recebeVendaPix.js) já cria a cobrança
// Pix na subconta da loja e confirma a venda pelo aviso da Asaas. Aqui fica
// só o que a tela final do Caixa precisa decidir, sem rede, para testar.
// ============================================================
import type { RecebePixDaVenda, RecebePixStatus } from "@/services/recebeApi";

type VendaComPagamento = {
  total: number;
  payment: string;
  payments?: { method: string; value: number }[];
};

/** Parte da venda paga em Pix. Venda dividida: soma das linhas "pix". */
export function valorPixDaVenda(sale: VendaComPagamento): number {
  if (sale.payments && sale.payments.length > 0) {
    const soma = sale.payments
      .filter((p) => p.method === "pix")
      .reduce((t, p) => t + (Number(p.value) || 0), 0);
    return Math.round(soma * 100) / 100;
  }
  return sale.payment === "pix" ? Math.round((Number(sale.total) || 0) * 100) / 100 : 0;
}

/** Enquanto o Pix está vivo, a tela pergunta ao servidor de tempos em tempos. */
export function esperandoPagamento(status: RecebePixStatus | null | undefined): boolean {
  return status === "criando" || status === "aguardando";
}

/** Estados em que dá para gerar (de novo) o QR. */
export function podeGerar(status: RecebePixStatus | null | undefined): boolean {
  return !status || status === "nenhum" || status === "cancelado" || status === "expirado";
}

export const INTERVALO_DA_CONFERENCIA_MS = 3000;

/** Códigos que pedem uma ação da lojista na própria tela. */
export const PEDE_DOCUMENTO = "RECEBE_PIX_PEDE_CPF";

const TEXTO_DO_ERRO: Record<string, string> = {
  RECEBE_PIX_PEDE_CPF: "Para gerar o Pix, informe o CPF ou CNPJ de quem está pagando.",
  RECEBE_PIX_EM_CRIACAO: "O Pix desta venda está sendo gerado. Um instante e tente de novo.",
  RECEBE_PIX_VALOR_MUDOU: "O valor em Pix desta venda mudou. Cancele o Pix gerado e gere de novo.",
  RECEBE_PIX_JA_PAGO: "Este Pix já foi pago. Nada foi cancelado.",
  VENDA_CANCELADA: "Esta venda foi cancelada.",
  VENDA_SEM_PIX: "Esta venda não tem parte em Pix.",
  RECEBE_INDISPONIVEL: "O Recebe na Aura não está disponível agora. Use o Pix de sempre.",
};

/** Mensagem curta para a lojista. Erro sem código conhecido: a do servidor, ou uma neutra. */
export function textoDoErro(e: any): string {
  const code = e?.data?.code || e?.code;
  if (code && TEXTO_DO_ERRO[code]) return TEXTO_DO_ERRO[code];
  if (e?.isNetworkError) return "Sem conexão com a Aura. Confira a internet e tente de novo.";
  return "Não deu para gerar o Pix pelo Recebe agora. Use o Pix de sempre.";
}

export function codigoDoErro(e: any): string | null {
  return e?.data?.code || null;
}

/** Algumas recusas trazem a situação atual do Pix junto (ex.: já pago). */
export function pixQueVeioNoErro(e: any): RecebePixDaVenda | null {
  const r = e?.data?.recebe_pix;
  return r && typeof r === "object" && typeof r.status === "string" ? (r as RecebePixDaVenda) : null;
}

/** Só dígitos; CPF (11) ou CNPJ (14). */
export function documentoValido(doc: string): boolean {
  const d = String(doc || "").replace(/\D/g, "");
  return d.length === 11 || d.length === 14;
}
