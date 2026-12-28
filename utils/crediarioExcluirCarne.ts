// ============================================================
// Excluir carnê — Aura · Crediário
//
// 28/12/2026 (Caio): a exclusão nunca é negada. Com valor em aberto a ficha dá
// duas opções: registrar o recebimento ou excluir permanentemente (DELETE com
// ?permanente=1, Aura-backend#1313). Até aqui, carnê com recebimento ou vindo
// de venda era recusado.
// ============================================================

/** Lugar do id no endereço do grupo "Compras sem carnê". */
export const ID_SEM_CARNE = "sem-carne";

export type CarneParaExcluir = {
  /** null = o grupo "Compras sem carnê". */
  id: string | null;
  nome: string;
  falta: number;
  /** Tem compra do Caixa: o texto diz que a venda não muda. */
  deVenda?: boolean;
  /** Já houve pagamento: o texto diz que ele continua registrado. */
  temPagamento?: boolean;
};

export type TextosDaExclusao = {
  titulo: string;
  texto: string;
  /** null = nada em aberto, sem a opção de receber. */
  apoioReceber: string | null;
  rotuloExcluir: string;
  apoioExcluir: string | null;
};

export function textosDaExclusao(c: CarneParaExcluir, fmt: (n: number) => string): TextosDaExclusao {
  const titulo = c.id ? `Excluir o carnê "${c.nome}"?` : "Excluir as compras sem carnê?";
  if (!(c.falta > 0.009)) {
    return {
      titulo,
      texto: "Ele sai da ficha. Os pagamentos continuam em Movimentações.",
      apoioReceber: null,
      rotuloExcluir: "Excluir",
      apoioExcluir: null,
    };
  }
  const um = c.falta < 1.995;
  return {
    titulo,
    texto: `Ainda ${um ? "falta" : "faltam"} ${fmt(c.falta)}${c.id ? " neste carnê" : ""}.`,
    apoioReceber: "Use se o valor já foi pago. Ele entra no Financeiro e " + (c.id ? "o carnê fica quitado." : "as compras ficam quitadas."),
    rotuloExcluir: "Excluir permanentemente",
    apoioExcluir:
      (um ? `O valor de ${fmt(c.falta)} deixa` : `Os ${fmt(c.falta)} deixam`) + " de ser cobrado" + (um ? "" : "s") + " e não dá para desfazer."
      + (c.temPagamento ? " O que já foi pago continua em Movimentações." : "")
      + (c.deVenda ? " A venda e o estoque não mudam." : ""),
  };
}

export type ErroDaExclusao =
  /** O carnê já não está na ficha (excluído ou juntado): recarregar. */
  | { tipo: "sumiu"; mensagem: string }
  | { tipo: "erro"; mensagem: string };

/** Lê o erro do DELETE e diz o que a tela faz. */
export function lerErroDaExclusao(err: any): ErroDaExclusao {
  const code = err?.data?.code;
  if (code === "CARNE_JA_EXCLUIDO") return { tipo: "sumiu", mensagem: "Este carnê já tinha sido excluído." };
  if (code === "CARNE_JUNTADO") return { tipo: "sumiu", mensagem: "Este carnê foi juntado a outro. Exclua o carnê que ficou com as parcelas." };
  if (code === "CARNE_NAO_ENCONTRADO") return { tipo: "sumiu", mensagem: "Não achamos este carnê. A ficha foi atualizada." };
  // NOVO (fora do mockup): a dona desligou o acesso com a tela aberta.
  if (code === "SEM_ACESSO_AO_CREDIARIO") return { tipo: "erro", mensagem: "Seu acesso não inclui o Crediário. Nada foi excluído." };
  return { tipo: "erro", mensagem: "Não foi possível excluir o carnê. Tente novamente." };
}
