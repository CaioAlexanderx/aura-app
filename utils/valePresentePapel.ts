// ============================================================
// AURA. — Vale-presente: papel, tela final, 2ª via, troca e fechamento
// (22/12/2026)
//
// Regras puras do que vem DEPOIS de vender ou usar o vale. As do Caixa
// (código, saldo, textos) moram em utils/valePresente.ts e as chamadas em
// services/valePresenteApi.ts.
//
// O vale-presente não é documento fiscal, e o vale-troca (AURA-TROCA,
// utils/valeTroca.ts) é outra coisa: a venda só de vale não imprime o QR de
// troca, senão o vale poderia ser "devolvido" em dinheiro.
// ============================================================
import { fmtReais } from "@/utils/precoNoCartao";
import {
  TIPO_VENDA_DE_VALE, VALE_VALIDADE_MAX_MESES, VALE_VALIDADE_MIN_MESES, dataDoVale,
  type ValeDevolvido, type ValePresente, type ValeUsado,
} from "@/utils/valePresente";

/** Os vales de uma venda, na resposta do POST ou no detalhe. */
export type ValesDeUmaVenda = {
  vendidos?: (ValePresente & { cancelado?: boolean })[] | null;
  usados?: ValeUsado[] | null;
  devolvidos?: ValeDevolvido[] | null;
} | null | undefined;

function r2(n: unknown): number {
  const v = typeof n === "number" ? n : parseFloat(String(n == null ? 0 : n));
  return isFinite(v) ? Math.round(v * 100) / 100 : 0;
}

// ── Configurações: a validade ────────────────────────────────
/** O número digitado em "Outro"; null = fora de 1 a 60. */
export function validadeDigitada(texto: string): number | null {
  if (!/^\d{1,3}$/.test(texto.trim())) return null;
  const n = parseInt(texto, 10);
  return n >= VALE_VALIDADE_MIN_MESES && n <= VALE_VALIDADE_MAX_MESES ? n : null;
}
export const mesesEmPalavras = (n: number) => n + (n === 1 ? " mês" : " meses");
export const textoDaValidade = (meses: number) => "O vale-presente pode ser usado por " + mesesEmPalavras(meses) + " depois da venda. Salva sozinho.";
export const TEXTO_DO_VALE_DESLIGADO = "A loja para de vender. Quem já tem vale-presente continua usando.";
export const ERRO_DA_VALIDADE = `Escolha de ${VALE_VALIDADE_MIN_MESES} a ${VALE_VALIDADE_MAX_MESES} meses.`;

// ── A venda ──────────────────────────────────────────────────
/** Os vales vendidos que ainda existem (cancelado sai da 2ª via). */
export function valesVendidos(v: ValesDeUmaVenda): ValePresente[] {
  return ((v && v.vendidos) || []).filter((x) => !!x && !x.cancelado);
}
export function valesUsados(v: ValesDeUmaVenda): ValeUsado[] {
  return ((v && v.usados) || []).filter((x) => !!x && r2(x.usado) > 0);
}
export function valesDevolvidos(v: ValesDeUmaVenda): ValeDevolvido[] {
  return ((v && v.devolvidos) || []).filter((x) => !!x && r2(x.devolvido) > 0);
}

/** Venda que só tem vale: sem nota e sem o QR de vale-troca. */
export function vendaSoDeVale(p: { tipo?: string | null; vales?: ValesDeUmaVenda; produtos: number }): boolean {
  if (p.tipo === TIPO_VENDA_DE_VALE) return true;
  return p.produtos === 0 && ((p.vales && p.vales.vendidos) || []).length > 0;
}

/** O estorno da venda do vale só existe com o saldo inteiro. */
export function valeJaUsado(v: ValesDeUmaVenda): boolean {
  return valesVendidos(v).some((x) => r2(x.saldo) < r2(x.valor_inicial) - 0.004);
}

/** O que a cliente pagou: o total gravado (sem o vale) + o vale vendido. */
export function valorPagoNaVenda(total: unknown, valeVendido: unknown): number {
  return r2(r2(total) + r2(valeVendido));
}

const ORDEM_DO_ABATE = ["dinheiro", "pix", "debito", "cartao_debito", "cartao", "credito", "cartao_credito"];

/**
 * As formas de pagamento só dos produtos, para a nota do carrinho misto: tira
 * o que pagou o vale vendido, na ordem do servidor (dinheiro, Pix, cartão).
 * Sem vale vendido devolve a mesma lista.
 */
export function pagamentosDosProdutos<T extends { method: string; value: number }>(pagamentos: T[] | undefined, valeVendido: number): T[] | undefined {
  let tirar = r2(valeVendido);
  if (!pagamentos || !(tirar > 0)) return pagamentos;
  const valores = pagamentos.map((p) => r2(p.value));
  ORDEM_DO_ABATE.forEach((forma) => {
    pagamentos.forEach((p, i) => {
      if (tirar <= 0 || String(p.method || "").toLowerCase() !== forma) return;
      const v = Math.min(tirar, valores[i]);
      valores[i] = r2(valores[i] - v);
      tirar = r2(tirar - v);
    });
  });
  return pagamentos.map((p, i) => ({ ...p, value: valores[i] })).filter((p) => p.value > 0);
}

/** Compra paga com vale: a nota pedida depois leva as formas da venda (o vale
 *  tem forma própria). Sem vale usado, nada a mais no pedido. */
export function formasDaVendaNaNota(v: ValesDeUmaVenda, pagamentos: { method: string; amount: number }[] | null | undefined): { payments?: { method: string; value: number }[] } {
  if (!valesUsados(v).length || !pagamentos || !pagamentos.length) return {};
  return { payments: pagamentos.map((p) => ({ method: p.method, value: r2(p.amount) })) };
}

// ── WhatsApp (sai do número da loja; a Aura não manda nada) ──
export function mensagemDoVale(v: ValePresente, loja: string | null | undefined): string {
  const nome = String(v.para_quem || "").trim();
  const daLoja = String(loja || "").trim();
  return (nome ? `Oi, ${nome}!` : "Oi!")
    + ` Você ganhou um vale-presente de ${fmtReais(r2(v.valor_inicial))}` + (daLoja ? ` da ${daLoja}.` : ".")
    + ` Código ${v.codigo}, válido até ${dataDoVale(v.valido_ate)}.`;
}

/** Sem telefone: quem ganha não é quem comprou, então a loja escolhe a conversa. */
export function linkDoWhatsAppDoVale(v: ValePresente, loja: string | null | undefined): string {
  return "https://wa.me/?text=" + encodeURIComponent(mensagemDoVale(v, loja));
}

// ── Troca: o que volta para o vale ───────────────────────────
export type ParteDevolvida = { devolvido: number; vale?: { valor: number; codigo: string } | null };

/**
 * Quanto do valor a devolver volta para o vale que pagou a compra. Vale
 * primeiro, no máximo o que ele pagou naquela venda e o que volta dela; o
 * resto segue as formas de sempre. Mesma conta do servidor (trocaV2).
 */
export function parteQueVoltaParaOVale(aDevolver: number, partes: ParteDevolvida[]): { total: number; codigos: string[] } {
  let falta = r2(aDevolver);
  let total = 0;
  const codigos: string[] = [];
  for (const p of partes) {
    if (falta <= 0 || !p.vale) continue;
    const v = Math.min(falta, r2(p.vale.valor), r2(p.devolvido));
    if (v <= 0) continue;
    total = r2(total + v);
    falta = r2(falta - v);
    if (codigos.indexOf(p.vale.codigo) < 0) codigos.push(p.vale.codigo);
  }
  return { total, codigos };
}

// ── Fechamento do caixa e Financeiro ─────────────────────────
export const ROTULO_VALE_VENDIDO = "Vale-presente vendido";
/** Na prévia do fechamento, logo abaixo do total de entradas. */
export const ROTULO_VALE_NO_TOTAL = "Desse total, vale-presente vendido";
/** No Financeiro, no lugar da categoria: por que a linha não soma no total. */
export const TEXTO_VALE_NO_FINANCEIRO = "vira faturamento quando for usado";

/** Fechamento: o vale-presente usado (textos da Nina, 22/12/2026). Nenhum dos
 *  três entra no "Total de entradas" nem mexe na gaveta. */
export const TEXTOS_DO_VALE_NO_FECHAMENTO = {
  pagoComVale: "Pago com vale-presente",
  /** Logo abaixo do "Total de entradas" (prévia e PDF). */
  foraDoTotal: "Fora do total, pago com vale-presente",
  diferencaPaga: "Diferença paga com vale-presente",
  devolvido: "De volta ao vale-presente",
};

/** O valor da linha do fechamento; 0 = não mostra. Já está nas formas de
 *  pagamento e no dinheiro esperado: a linha só explica a diferença. */
export function valeVendidoNoFechamento(v: unknown): number {
  const n = r2(v);
  return n > 0 ? n : 0;
}

/** Lançamento da venda do vale no Financeiro: não é receita. */
export function ehLancamentoDeValeVendido(t: { idempotency_key?: string | null } | null | undefined): boolean {
  return String((t && t.idempotency_key) || "").indexOf("pdv-vale-presente-") === 0;
}

/** Entra nas somas de receita feitas no app: a entrada do vale vendido aparece
 *  na lista, mas não é receita (o servidor também a deixa fora). */
export function contaNaReceita(t: { type?: string | null; idempotency_key?: string | null }): boolean {
  return t.type === "income" && !ehLancamentoDeValeVendido(t);
}

// ── Textos (mockup v3, seção 7 e telas 1d, 3 e 4a) ───────────
export const TEXTOS_DO_VALE_DEPOIS = {
  criado: "Vale-presente criado",
  valorECodigo: (v: ValePresente) => fmtReais(r2(v.valor_inicial)) + " · código ",
  imprimir: "Imprimir vale-presente",
  whatsapp: "Enviar por WhatsApp",
  usadoAgora: "Usado agora",
  saldoQueSobra: "Saldo que sobra",
  validoAte: (v: ValePresente) => "Válido até " + dataDoVale(v.valido_ate),
  temVale: "Tem vale-presente? Bipe ou digite o código",
  naoUsado: "O vale-presente não foi usado",
  clientePaga: "Cliente paga",
  /** Devolução de compra paga com vale: volta para o mesmo vale. */
  deVolta: "De volta ao vale-presente",
  /** A mesma frase da recusa do servidor (409 VALE_JA_USADO). */
  naoCancela: "O vale-presente já foi usado. Por isso a venda não pode ser cancelada.",
  /** A mesma frase da recusa do servidor (409 GIFT_CARD_SALE). */
  naoEdita: "Esta venda tem vale-presente, então os produtos, a forma de pagamento e o cliente ficam como estão. Para corrigir, cancele a venda e faça de novo.",
  /** Vendeu um vale que já foi usado: cancelar também não dá. */
  naoEditaJaUsado: "O vale-presente desta venda já foi usado, então ela fica como está.",
};
