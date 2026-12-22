// ============================================================
// AURA. — Vale-presente: regras puras (22/12/2026)
//
// A loja vende um valor em reais, ao portador, e recebe de volta como forma de
// pagamento. NÃO é o vale-troca (utils/valeTroca.ts, QR AURA-TROCA) nem o
// crédito da cliente (components/screens/pdv/creditoDaCliente.ts).
//
//   Código:  8 caracteres sem O, 0, I e 1. Na tela, "VP-7K4M-92QX".
//   QR:      AURA-VALE:7K4M92QX
//
// Espelha Aura-backend src/utils/valePresenteTexto.js. Sem React, sem store e
// sem rede: é o que os testes cobrem.
// ============================================================
import { fmtReais } from "@/utils/precoNoCartao";
import { diaEmBrasilia, formatarDiaBR, formatarDiaCurto } from "@/utils/valeTroca";

/** A forma de pagamento da compra paga com o vale. */
export const METODO_VALE = "vale_presente";
/** sales.type da venda que só tem vale-presente. */
export const TIPO_VENDA_DE_VALE = "vale_presente";
export const NOME_DO_VALE = "Vale-presente";

/** O vale como a API devolve (o mesmo objeto em todas as respostas). */
export type ValePresente = {
  /** Pronto para mostrar: "VP-7K4M-92QX". */
  codigo: string;
  /** Conteúdo do QR: "AURA-VALE:7K4M92QX". */
  qr: string;
  valor_inicial: number;
  saldo: number;
  para_quem: string | null;
  /** AAAA-MM-DD. O próprio dia ainda vale. */
  valido_ate: string;
  vencido: boolean;
};
export type ValeUsado = ValePresente & { usado: number };
export type ValeDevolvido = ValePresente & { devolvido: number };

/** O bloco `vale_presente` da resposta da venda. */
export type ValesDaVenda = { vendidos: ValePresente[]; usados: ValeUsado[] };

function r2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

// ─── Código ──────────────────────────────────────────────────

const CODIGO_RE = /^[A-HJ-NP-Z2-9]{8}$/;

/**
 * O código como está no banco ("7K4M92QX"), do que foi digitado ou bipado:
 * com ou sem "VP-", hífen, espaço, minúsculas ou "AURA-VALE:". O leitor com o
 * layout do teclado trocado só muda os sinais (":" vira "Ç", "-" vira "/"):
 * todo sinal é descartado. null = não pode ser um código.
 */
export function normalizarCodigoDoVale(texto: string | null | undefined): string | null {
  let s = String(texto || "").slice(0, 80).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.startsWith("AURAVALE")) s = s.slice(8);
  if (s.length === 10 && s.startsWith("VP")) s = s.slice(2);
  return CODIGO_RE.test(s) ? s : null;
}

/** "7K4M92QX" (ou qualquer jeito de digitar) → "VP-7K4M-92QX". */
export function formatarCodigoDoVale(texto: string | null | undefined): string {
  const c = normalizarCodigoDoVale(texto);
  return c ? "VP-" + c.slice(0, 4) + "-" + c.slice(4) : String(texto || "");
}

/** Conteúdo do QR do papel. */
export function montarQrDoVale(codigo: string): string {
  return "AURA-VALE:" + (normalizarCodigoDoVale(codigo) || "");
}

const SEP = "[^0-9A-Za-z]";
const RE_QR = new RegExp("^\\s*AURA" + SEP + "?VALE" + SEP + "{0,3}([0-9A-Za-z][^]*)$", "i");
const RE_VP = new RegExp("^\\s*VP" + SEP + "?[0-9a-z]{4}" + SEP + "?[0-9a-z]{4}\\s*$", "i");

/** O QR do vale-presente foi lido? Devolve o código ("7K4M92QX") ou null.
 *  "AURA-TROCA:…" nunca é vale-presente. */
export function lerQrDoVale(texto: string | null | undefined): string | null {
  const t = String(texto || "");
  return RE_QR.test(t) ? normalizarCodigoDoVale(t) : null;
}

/** Texto que começa com AURA-VALE, mesmo com o código estragado: nunca é
 *  produto nem busca. */
export function ehQrDoVale(texto: string | null | undefined): boolean {
  return RE_QR.test(String(texto || ""));
}

/**
 * O que o Caixa entende de um texto bipado ou digitado fora do campo do vale:
 *   "certo"   → QR, ou "VP-" escrito: vai direto para o vale;
 *   "talvez"  → 8 caracteres soltos, letra e número juntos (ou "VP" colado):
 *               só depois de não achar produto com esse código.
 */
export function codigoDeValeNoBipe(texto: string | null | undefined): { codigo: string; certeza: "certo" | "talvez" } | null {
  const t = String(texto || "").trim();
  const doQr = lerQrDoVale(t);
  if (doQr) return { codigo: doQr, certeza: "certo" };
  const codigo = normalizarCodigoDoVale(t);
  if (!codigo) return null;
  if (RE_VP.test(t)) return { codigo, certeza: /^\s*vp[^0-9a-z]/i.test(t) ? "certo" : "talvez" };
  // Uma palavra da busca ("CAMISETA") e um EAN-8 não são código de vale.
  return /[A-Z]/.test(codigo) && /[2-9]/.test(codigo) ? { codigo, certeza: "talvez" } : null;
}

// ─── Datas ───────────────────────────────────────────────────

/** "2027-12-22" → "22/12/2027". */
export function dataDoVale(dia: string | null | undefined): string {
  return formatarDiaBR(String(dia || ""));
}

/** "2026-12-10" → "10/12" no mesmo ano; com o ano quando é outro. */
export function dataCurtaDoVale(dia: string | null | undefined, hoje: Date | string | number = new Date()): string {
  return formatarDiaCurto(String(dia || ""), hoje);
}

/** Venceu? O próprio dia da validade ainda vale. A API já manda `vencido`. */
export function valePresenteVencido(vale: { valido_ate?: string | null; vencido?: boolean } | null | undefined, hoje: Date | string | number = new Date()): boolean {
  if (!vale) return false;
  if (vale.vencido === true) return true;
  const dia = diaEmBrasilia(hoje);
  return !!dia && !!vale.valido_ate && dia > vale.valido_ate;
}

/** AAAA-MM-DD + meses. 31/01 + 1 mês = último dia de fevereiro, como o Postgres. */
export function somarMeses(dia: string, meses: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia);
  if (!m) return dia;
  const alvo = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1 + meses, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(Number(m[3]), ultimo));
  return alvo.toISOString().slice(0, 10);
}

/** A validade de um vale vendido hoje nesta loja. Quem grava é o servidor. */
export function validadeDoValeNovo(meses: number, hoje: Date | string | number = new Date()): string {
  return somarMeses(diaEmBrasilia(hoje) || "", meses);
}

// ─── Configuração da loja (pdv_settings) ─────────────────────

export const VALE_VALIDADE_PADRAO_MESES = 12;
export const VALE_VALIDADE_MIN_MESES = 1;
export const VALE_VALIDADE_MAX_MESES = 60;
/** Atalhos do campo em Configurações › Caixa › No fechamento. */
export const VALE_VALIDADE_ATALHOS_MESES = [6, 12, 24] as const;

export type ConfigDoValePresente = {
  /** Ausente = ligado (nasce ligado). Desligado só para de VENDER. */
  vale_presente_enabled?: boolean | null;
  vale_presente_validade_meses?: number | null;
} | null | undefined;

/** A loja vende vale-presente? */
export function lerValePresenteLigado(config?: ConfigDoValePresente): boolean {
  return !config || config.vale_presente_enabled !== false;
}

export function lerValidadeEmMeses(config?: ConfigDoValePresente): number {
  const bruto = config ? config.vale_presente_validade_meses : null;
  const n = typeof bruto === "number" ? bruto : Number(String(bruto ?? "").trim() || NaN);
  return Number.isInteger(n) && n >= VALE_VALIDADE_MIN_MESES && n <= VALE_VALIDADE_MAX_MESES ? n : VALE_VALIDADE_PADRAO_MESES;
}

// ─── Vender ──────────────────────────────────────────────────

/** Atalhos de valor; "Outro" aceita qualquer valor. */
export const VALE_ATALHOS_REAIS = [50, 100, 200] as const;
export const VALE_VALOR_MAXIMO = 100000;
export const VALES_POR_VENDA = 20;
export const VALE_PARA_QUEM_MAX = 80;

/** Um vale no carrinho, ainda não vendido (o código nasce na venda). Mora
 *  FORA dos itens do carrinho: sem quantidade, preço, desconto ou cupom. */
export type ValeNoCarrinho = { id: string; valor: number; paraQuem: string | null };

/** "150", "150,00", "1.234,5", "R$ 50" → 150 (null = não vale como valor). */
export function lerValorDoVale(texto: string): number | null {
  const t = String(texto || "").replace(/[R$\s]/gi, "");
  if (!/^\d[\d.,]*$/.test(t)) return null;
  // Com vírgula o ponto é de milhar; sem ela, "1.500" é milhar e "12.5" não.
  const limpo = t.includes(",") ? t.replace(/\./g, "").replace(",", ".")
    : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, "") : t;
  const n = r2(Number(limpo));
  return Number.isFinite(Number(limpo)) && n >= 0.01 && n <= VALE_VALOR_MAXIMO ? n : null;
}

/** "  Marina   Souza " → "Marina Souza"; vazio → null. */
export function limparParaQuem(nome: string | null | undefined): string | null {
  const n = String(nome || "").replace(/\s+/g, " ").trim().slice(0, VALE_PARA_QUEM_MAX).trim();
  return n || null;
}

export function somaDosVales(vales: { valor: number }[] | null | undefined): number {
  return r2((vales || []).reduce((s, v) => s + (Number(v.valor) || 0), 0));
}

/** vales_presente[] do POST da venda (undefined = nenhum, o campo nem vai). */
export function valesNoCorpo(vales: ValeNoCarrinho[]): { valor: number; para_quem?: string }[] | undefined {
  if (!vales.length) return undefined;
  return vales.map((v) => ({ valor: r2(v.valor), ...(v.paraQuem ? { para_quem: v.paraQuem } : {}) }));
}

/** Só o que é válido, para a venda guardada no navegador. */
export function valesValidos(crus: unknown): ValeNoCarrinho[] {
  if (!Array.isArray(crus)) return [];
  return crus
    .filter((v: any) => !!v && typeof v.id === "string" && Number(v.valor) >= 0.01 && Number(v.valor) <= VALE_VALOR_MAXIMO)
    .slice(0, VALES_POR_VENDA)
    .map((v: any) => ({ id: v.id, valor: r2(v.valor), paraQuem: limparParaQuem(v.paraQuem) }));
}

// ─── Usar ────────────────────────────────────────────────────

/** Um vale lido. `pedido` null = o máximo possível, acompanhando o carrinho. */
export type ValeEmUso = { vale: ValePresente; pedido: number | null; aceitarVencido: boolean };

/** Quanto deste vale entra: o pedido, com teto no saldo e no que falta pagar. */
export function quantoUsar(saldo: number, faltaPagar: number, pedido: number | null = null): number {
  const teto = Math.min(Math.max(0, Number(saldo) || 0), Math.max(0, Number(faltaPagar) || 0));
  if (pedido === null || pedido === undefined) return r2(teto);
  return r2(Math.min(Math.max(0, Number(pedido) || 0), teto));
}

/** Reparte o que falta pagar entre os vales lidos, na ordem em que entraram. */
export function repartirVales(vales: ValeEmUso[], faltaPagar: number): number[] {
  let resto = Math.max(0, r2(faltaPagar));
  return vales.map((v) => {
    const usado = quantoUsar(v.vale.saldo, resto, v.pedido);
    resto = r2(resto - usado);
    return usado;
  });
}

/** As linhas do vale nos pagamentos (`campo` "amount" na troca). */
export function pagamentosDosVales(vales: ValeEmUso[], usados: number[]): { method: string; value: number; codigo: string; aceitar_vencido: boolean }[] {
  return vales
    .map((v, i) => ({ method: METODO_VALE, value: r2(usados[i] || 0), codigo: v.vale.codigo, aceitar_vencido: v.aceitarVencido }))
    .filter((p) => p.value > 0);
}

// ─── Quando o vale não está em ordem ─────────────────────────

/** O que a caixa do vale conta quando ele não pode (ou não deve) ser usado. */
export type AvisoDoVale =
  | { tipo: "vencido"; vale: ValePresente }
  | { tipo: "sem_saldo"; usadoEm: string | null }
  | { tipo: "outra_loja"; loja: string }
  | { tipo: "nao_encontrado" }
  | { tipo: "sem_internet" }
  /** Muitas tentativas, servidor fora do ar: a frase do servidor. */
  | { tipo: "erro"; mensagem: string | null };

/** A recusa da API (consulta ou venda) vira o aviso. */
export function avisoDoErro(err: any): AvisoDoVale {
  const code = String(err?.data?.code || err?.code || "");
  if (code === "VALE_VENCIDO" && err?.data?.vale_presente) return { tipo: "vencido", vale: err.data.vale_presente };
  if (code === "VALE_SEM_SALDO") return { tipo: "sem_saldo", usadoEm: err?.data?.usado_em || null };
  if (code === "VALE_DE_OUTRA_LOJA") return { tipo: "outra_loja", loja: String(err?.data?.loja || "") };
  if (code === "VALE_NAO_ENCONTRADO") return { tipo: "nao_encontrado" };
  if (err?.isNetworkError === true && code !== "timeout") return { tipo: "sem_internet" };
  return { tipo: "erro", mensagem: code.startsWith("VALE_") ? String(err?.data?.error || "") || null : null };
}

/** Erro da venda que fala do vale-presente. */
export function ehErroDoVale(err: any): boolean {
  return String(err?.data?.code || err?.code || "").startsWith("VALE_");
}

// ─── Textos (mockup v3 aprovado em 22/12/2026, seção 7) ──────

export const TEXTOS_DO_VALE = {
  nome: NOME_DO_VALE,
  acao: "Vender ou usar um vale",
  vender: "Vender um vale",
  usar: "Usar um vale",
  valor: "Valor",
  outro: "Outro",
  paraQuem: "Para quem",
  opcional: "opcional",
  nomeDeQuem: "Nome de quem vai ganhar",
  regraDoSaldo: (validoAte: string) => "Válido até " + dataDoVale(validoAte) + ". O saldo não volta em dinheiro.",
  colocar: "Colocar no carrinho",
  naoEProduto: "não é produto",
  linhaDoCarrinho: (paraQuem: string | null, validoAte: string) =>
    (paraQuem ? "Para " + paraQuem + " · válido" : "Válido") + " até " + dataDoVale(validoAte),
  bipeOuDigite: "Bipe ou digite o código",
  lido: "Vale-presente lido",
  saldo: (saldo: number, paraQuem?: string | null) => fmtReais(saldo) + " de saldo" + (paraQuem ? " · Para " + paraQuem : ""),
  saldoEValidade: (saldo: number, validoAte: string) => fmtReais(saldo) + " de saldo · válido até " + dataDoVale(validoAte),
  tirar: "Tirar",
  passeOsProdutos: "Passe os produtos. O vale é aplicado sozinho quando o primeiro item entrar.",
  naoUsar: "Não usar",
  quantoUsar: "Quanto usar",
  faltaPagar: (v: number) => "Falta pagar " + fmtReais(v),
  fica: (v: number) => "Fica " + fmtReais(v) + " no vale-presente",
  todaNoVale: "A venda fica toda no vale-presente",
  venceuEm: (validoAte: string) => "Este vale-presente venceu em " + dataCurtaDoVale(validoAte),
  podeAceitar: (saldo: number) => fmtReais(saldo) + " de saldo. Você pode aceitar mesmo assim.",
  aceitar: "Aceitar mesmo assim",
  naoAceitar: "Não aceitar",
  jaUsado: "Este vale-presente já foi usado",
  semSaldo: (usadoEm: string | null) => "Não há saldo." + (usadoEm ? " Usado por inteiro em " + dataDoVale(usadoEm) + "." : ""),
  deOutraLoja: (loja: string) => "Este vale-presente é da loja " + loja,
  soLa: "Ele só pode ser usado lá.",
  naoAchamos: "Não achamos este vale-presente",
  confira: "Confira as letras e os números e tente de novo.",
  precisaDeInternet: "Vale-presente precisa de internet",
  porqueInternet: "Para não usar o mesmo saldo duas vezes.",
  /** A mesma frase da recusa do servidor (VALE_PAGO_EM_DINHEIRO). */
  pagoEmDinheiro: "O vale-presente é pago em dinheiro, Pix ou cartão.",
};

/** Título e explicação de cada recusa (a do vencido tem os dois botões). */
export function textosDoAviso(aviso: AvisoDoVale, hoje?: Date | string | number): { titulo: string; detalhe: string | null } {
  const T = TEXTOS_DO_VALE;
  switch (aviso.tipo) {
    case "vencido": return { titulo: "Este vale-presente venceu em " + dataCurtaDoVale(aviso.vale.valido_ate, hoje), detalhe: T.podeAceitar(aviso.vale.saldo) };
    case "sem_saldo": return { titulo: T.jaUsado, detalhe: T.semSaldo(aviso.usadoEm) };
    case "outra_loja": return { titulo: T.deOutraLoja(aviso.loja), detalhe: T.soLa };
    case "nao_encontrado": return { titulo: T.naoAchamos, detalhe: T.confira };
    case "sem_internet": return { titulo: T.precisaDeInternet, detalhe: T.porqueInternet };
    case "erro": return { titulo: aviso.mensagem || "Não deu para conferir o vale-presente agora. Tente de novo.", detalhe: null };
  }
}
