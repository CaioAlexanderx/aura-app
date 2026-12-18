// ============================================================
// AURA. — Decants (Perfumaria, fase 3, 18/12/2026): regras puras do app
//
// Contrato: perfumaria-fase3-contrato.md (Aura-backend, migration 519).
// O servidor decide tudo (frente, plano, data, aceite, chave ligada); o app
// só lê o estado e mostra. Ligado só com pdv_settings.decants === true:
// ausente = DESLIGADO em qualquer frente (diferente dos kits).
//
// O decant não tem estoque próprio. No Caixa o "estoque" dele é o "dá para
// fazer" que vem de GET /decants/caixa (frascos abertos e no prazo).
// ============================================================
import { brl, num, pct } from "@/utils/kits";

export { brl, num, pct };

export const MOD_DECANTS = "decants";

export type MotivoDecants =
  | "DECANTS_PLANO"
  | "DECANTS_SO_PERFUMARIA"
  | "DECANTS_ANTES_DE_2027"
  | "DECANTS_SEM_ACEITE"
  | "DECANTS_DESLIGADO"
  | null;

export type TextoDoAceite = { versao: string; titulo: string; blocos: string[]; caixa: string; botao: string };
export type Rodape = { texto: string; link: string };

export type EstadoDecants = {
  liberado: boolean;
  liberado_em: string;
  plano: boolean;
  frente: boolean;
  ligado: boolean;
  aceite_vigente: boolean;
  aceite: { versao: string; aceito_em: string; aceito_por_nome?: string | null } | null;
  pode_fracionar: boolean;
  motivo: MotivoDecants;
  texto_aceite?: TextoDoAceite;
  rodape?: Rodape;
  sou_dono?: boolean;
};

export type DecantResumo = {
  product_id: string;
  nome: string;
  preco: number;
  ml: number;
  origem: { product_id: string; variant_id: string | null; nome?: string | null };
  embalagem: { product_id: string; variant_id?: string | null; nome?: string | null; custo: number } | null;
  custo: number | null;
  margem: number | null;
  da_para_fazer: number;
  loja_online: boolean;
};

export type FrascoAberto = {
  id: string;
  product_id: string;
  variant_id: string | null;
  /** "Noite de Âmbar · Eau de Parfum · 100 ml" */
  origem: string | null;
  lote: string;
  validade: string;
  ml_total: number;
  perda_ml: number;
  ml_restante: number;
  custo: number | null;
  custo_por_ml?: number | null;
  vencido: boolean;
  aberto_em: string;
};

export type Etiqueta = {
  nome: string;
  volume: string;
  lote: string;
  validade: string;
  fracionado_em: string;
  razao_social: string;
  cnpj: string;
};

export type Fracionamento = {
  id: string;
  decant_product_id: string;
  decant: string;
  origem?: string | null;
  lote: string | null;
  validade: string | null;
  ml: number;
  quantidade: number;
  situacao: "feito" | "sem_frasco";
  feito_em: string;
  feito_por_nome?: string | null;
  sale_id: string | null;
  venda_cancelada: boolean;
  etiqueta: Etiqueta | null;
};

export type ItemDoCaixa = { product_id: string; ml: number; da_para_fazer: number };

export type LotesDoFrasco = {
  saldo: number;
  lotes: { id: string; lote: string; validade: string | null; quantidade: number; vencido: boolean }[];
  sem_lote: number;
};

/** A chave da loja. Só `true` liga; ausente, `false` ou lixo = desligado. */
export function lerDecantsLigados(settings: { decants?: unknown } | null | undefined): boolean {
  return !!settings && (settings as any).decants === true;
}

/** "2027-01-01" → "01/01/2027". */
export function dataBr(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ""));
  return m ? m[3] + "/" + m[2] + "/" + m[1] : "";
}

/** A frase de por que não dá para fracionar agora (null = pode). */
export function fraseDoMotivo(e: Pick<EstadoDecants, "motivo" | "liberado_em"> | null | undefined): string | null {
  if (!e || !e.motivo) return null;
  switch (e.motivo) {
    case "DECANTS_PLANO": return "Decants fazem parte do plano Negócio.";
    case "DECANTS_SO_PERFUMARIA": return "Decants são da frente Perfumaria.";
    case "DECANTS_ANTES_DE_2027": return "Decants ficam disponíveis a partir de " + (dataBr(e.liberado_em) || "01/01/2027") + ".";
    case "DECANTS_SEM_ACEITE": return "Leia e aceite o texto antes de fracionar.";
    case "DECANTS_DESLIGADO": return "Decants estão desligados nesta loja.";
    default: return null;
  }
}

/** "10 ml", "2,5 ml". */
export function ml(v: unknown): string {
  const n = num(v);
  const s = Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(".", ",");
  return s + " ml";
}

/** O que a lojista digita no preço ("89", "89,90", "1.234,50") → número; vazio ou ≤ 0 = null. */
export function lerPreco(texto: string): number | null {
  const t = String(texto || "").trim().replace(/\s|R\$/g, "");
  if (!t) return null;
  const normal = t.includes(",") ? t.replace(/\./g, "").replace(",", ".") : t;
  const n = Number(normal);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

/** ml inteiro ou com vírgula, entre 0 e 1000; fora disso null. */
export function lerMl(texto: string): number | null {
  const n = Number(String(texto || "").trim().replace(",", "."));
  return Number.isFinite(n) && n > 0 && n <= 1000 ? Math.round(n * 100) / 100 : null;
}

/** Validade digitada "DD/MM/AAAA" → "AAAA-MM-DD" (null se inválida). */
export function lerValidade(texto: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(texto || "").trim());
  if (!m) return null;
  const iso = m[3] + "-" + m[2] + "-" + m[1];
  const d = new Date(iso + "T12:00:00Z");
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? iso : null;
}

/** "Dá para fazer N" da lista. */
export function textoDaParaFazer(n: number): string {
  return n > 0 ? "Dá para fazer " + n : "Sem frasco aberto";
}

/**
 * O catálogo do Caixa com o "estoque" dos decants: o "dá para fazer" de
 * cada um. Sem a lista (desligado, demo, consolidado), o catálogo volta
 * igual, sem cópia.
 */
export function comEstoqueDosDecants<T extends { id: string }>(produtos: T[], itens: ItemDoCaixa[] | null | undefined): T[] {
  if (!itens || !itens.length) return produtos;
  const mapa = new Map(itens.map((i) => [String(i.product_id), num(i.da_para_fazer)]));
  return produtos.map((p) => {
    const n = mapa.get(String(p.id));
    return n === undefined ? p : ({ ...p, stock: n, stock_qty: n, decant: true } as T);
  });
}

/** O texto que vai na etiqueta impressa, linha por linha. */
export function linhasDaEtiqueta(e: Etiqueta): string[] {
  return [e.nome, e.volume, "Lote " + e.lote, "Validade " + e.validade, e.fracionado_em, e.razao_social, "CNPJ " + e.cnpj].filter((l) => !!l && !/undefined|null/.test(l));
}

/** Escapa texto para HTML. */
function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}

/** Página de impressão das etiquetas (uma por decant da linha). */
export function htmlDasEtiquetas(itens: { etiqueta: Etiqueta; quantidade: number }[]): string {
  const blocos: string[] = [];
  for (const it of itens) {
    const n = Math.max(1, Math.min(50, Math.floor(num(it.quantidade)) || 1));
    const corpo = linhasDaEtiqueta(it.etiqueta).map((l, i) => (i === 0 ? "<b>" + esc(l) + "</b>" : esc(l))).join("<br>");
    for (let i = 0; i < n; i += 1) blocos.push('<div class="e">' + corpo + "</div>");
  }
  return "<!DOCTYPE html><html><head><meta charset=\"utf-8\"><title>Etiquetas</title><style>"
    + "body{font-family:Arial,sans-serif;margin:8px}.e{display:inline-block;width:62mm;padding:3mm;margin:2mm;border:1px dashed #999;font-size:9pt;line-height:1.3;vertical-align:top;break-inside:avoid}"
    + "@media print{.e{border:none}}</style></head><body>" + blocos.join("")
    + "<script>window.onload=function(){setTimeout(function(){window.print();},300);};</script></body></html>";
}
