// ============================================================
// AURA. — Kits e presentes: as contas (Perfumaria, fase 2, 18/12/2026)
//
// Contrato perfumaria-fase2-contrato.md; visual perfumaria.html, tela 4.
// Um kit é um produto da loja feito de componentes (produto ou apresentação,
// com a quantidade que vai no kit). Dois jeitos de vender:
//   · "na_hora" (padrão): o kit não tem estoque; na venda saem os componentes.
//     "Dá para montar N" = o menor de (estoque ÷ quantidade), para baixo.
//   · "pronto": a loja monta antes ("Montar kits" / "Desmontar") e o kit tem
//     estoque próprio, como um produto comum.
//
// Preço é sempre da lojista (regra fixa): nada aqui sugere preço nem
// desconto. Sem preço o kit não salva. Margem = (preço − custo) / preço.
//
// Dado puro: sem React, sem rede.
// ============================================================

export type KitModo = "na_hora" | "pronto";

/** Uma linha de GET /kits. */
export type KitResumo = {
  id: string;
  nome: string;
  kit_modo: KitModo;
  preco: number | string | null;
  custo: number | string | null;
  soma_separados?: number | string | null;
  margem?: number | string | null;
  da_para_montar?: number | string | null;
  estoque?: number | string | null;
};

/** O kit de GET /kits/:kitId. */
export type KitDetalhe = KitResumo & { barcode?: string | null };

/** Um item de GET /kits/:kitId. */
export type ItemDoKitApi = {
  product_id: string;
  variant_id?: string | null;
  nome: string;
  apresentacao?: string | null;
  quantidade: number | string;
  estoque?: number | string | null;
  custo?: number | string | null;
  preco_sozinho?: number | string | null;
  /** Arquivado ou virou tester depois de entrar no kit (o servidor manda só nesse caso). */
  fora_de_venda?: ForaDeVenda | null;
};

export type ForaDeVenda = "arquivado" | "tester";

/** Um componente no editor (números já lidos). */
export type ItemNoEditor = {
  product_id: string;
  variant_id: string | null;
  nome: string;
  apresentacao: string | null;
  quantidade: number;
  estoque: number;
  custo: number;
  preco_sozinho: number;
  fora_de_venda?: ForaDeVenda | null;
};

/** O corpo de POST /kits e PUT /kits/:kitId. */
export type KitParaGravar = {
  nome: string;
  preco: number;
  kit_modo: KitModo;
  barcode?: string;
  itens: Array<{ product_id: string; variant_id?: string; quantidade: number }>;
};

export type CamposDoKit = {
  nome: string;
  /** O texto que a lojista digitou. Kit novo começa vazio. */
  preco: string;
  kit_modo: KitModo;
  barcode: string;
  itens: ItemNoEditor[];
};

// ── textos ───────────────────────────────────────────────────────────
export const MSG_SEM_PRECO = "Digite o preço do kit.";
export const MSG_SEM_NOME = "Dê um nome ao kit.";
export const MSG_SEM_ITENS = "Ponha ao menos um item no kit.";
export const MSG_QUANTIDADE = "Digite quantos kits.";

// ── números ──────────────────────────────────────────────────────────

/** Número do servidor ("62.00", 62, null) → 62; lixo → 0. */
export function num(v: unknown): number {
  if (typeof v === "number") return Number.isFinite(v) ? v : 0;
  if (v == null || v === "") return 0;
  const n = Number(String(v).trim());
  return Number.isFinite(n) ? n : 0;
}

const centavos = (n: number) => Math.round(n * 100) / 100;

function milhar(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** "R$ 1.230,00". Negativo com o sinal tipográfico. */
export function brl(v: unknown): string {
  const n = num(v);
  const c = Math.round(Math.abs(n) * 100);
  const s = "R$ " + milhar(Math.floor(c / 100)) + "," + String(c % 100).padStart(2, "0");
  return n < 0 && c > 0 ? "−" + s : s;
}

/** 0.4615 → "46,2%"; null → "—". */
export function pct(fracao: number | null | undefined): string {
  if (fracao == null || !Number.isFinite(fracao)) return "—";
  const a = Math.round(Math.abs(fracao) * 1000) / 10;
  const s = (a % 1 === 0 ? a.toFixed(0) : a.toFixed(1)).replace(".", ",") + "%";
  return fracao < 0 && a > 0 ? "−" + s : s;
}

/** Quantidade: 1 → "1", 2.5 → "2,5". */
export function qtd(n: number): string {
  const v = Math.round(num(n) * 1000) / 1000;
  return Number.isInteger(v) ? String(v) : String(v).replace(".", ",");
}

/** "169", "169,90", "1.169,90", "R$ 169,00" → número; vazio ou inválido → null. Nunca inventa valor. */
export function lerPreco(texto: string | null | undefined): number | null {
  let s = String(texto == null ? "" : texto).replace(/R\$/i, "").replace(/\s/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Number(s);
}

/** Preço salvo no campo: 169 → "169,00". Só para kit que já tem preço gravado pela lojista. */
export function precoNoCampo(v: unknown): string {
  const n = num(v);
  if (n <= 0) return "";
  return n.toFixed(2).replace(".", ",");
}

/** Quantidade digitada: "2", "1,5" → número > 0 (até 3 casas); senão null. */
export function lerQuantidade(texto: string | number | null | undefined): number | null {
  const s = String(texto == null ? "" : texto).trim().replace(",", ".");
  if (!/^\d+(\.\d{1,3})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

/** Quantos kits montar/desmontar: inteiro > 0; senão null. */
export function lerQuantosKits(texto: string | null | undefined): number | null {
  const s = String(texto == null ? "" : texto).trim();
  if (!/^\d+$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

// ── as contas ────────────────────────────────────────────────────────

/** Custo total dos componentes: soma de custo × quantidade. */
export function custoDoKit(itens: ItemNoEditor[]): number {
  return centavos(itens.reduce((t, i) => t + num(i.custo) * num(i.quantidade), 0));
}

/** Quanto somam vendidos separados: soma de preço sozinho × quantidade. */
export function somaSeparados(itens: ItemNoEditor[]): number {
  return centavos(itens.reduce((t, i) => t + num(i.preco_sozinho) * num(i.quantidade), 0));
}

/** "Dá para montar N": o menor de (estoque ÷ quantidade), para baixo. Sem itens, 0. */
export function daParaMontar(itens: ItemNoEditor[]): number {
  if (!itens.length) return 0;
  let menor = Infinity;
  for (const i of itens) {
    const q = num(i.quantidade);
    if (q <= 0) continue;
    const e = Math.max(0, num(i.estoque));
    menor = Math.min(menor, Math.floor(e / q + 1e-9));
  }
  return menor === Infinity ? 0 : menor;
}

/** Margem com este preço = (preço − custo) / preço. Sem preço (ou ≤ 0): null. */
export function margemDoKit(preco: number | null | undefined, custo: number): number | null {
  if (preco == null || !(preco > 0)) return null;
  return (preco - num(custo)) / preco;
}

/** "Ao vender, baixa do estoque": "1 de cada item", ou a quantidade de cada um quando muda. */
export function textoDaBaixa(itens: ItemNoEditor[]): string {
  if (!itens.length) return "—";
  const q0 = num(itens[0].quantidade);
  if (itens.every((i) => num(i.quantidade) === q0)) return qtd(q0) + " de cada item";
  return itens.map((i) => qtd(i.quantidade) + " " + nomeDoItem(i)).join(", ");
}

export function nomeDoItem(i: Pick<ItemNoEditor, "nome" | "apresentacao">): string {
  return i.apresentacao ? i.nome + " " + i.apresentacao : i.nome;
}

/** O estoque que a lista mostra: "Dá para montar N" no na_hora, "N em estoque" no pronto. */
export function estoqueNaLista(k: Pick<KitResumo, "kit_modo" | "da_para_montar" | "estoque">): string {
  if (k.kit_modo === "pronto") return qtd(num(k.estoque)) + " em estoque";
  return "Dá para montar " + qtd(num(k.da_para_montar));
}

/** O servidor tirou o custo (quem não vê custo: semCustoEmConsulta)? */
export function custoAusente(v: unknown): boolean {
  return v === undefined || v === null || v === "";
}

/** Margem da lista: a do servidor; sem ela, a conta com preço e custo. Sem custo, nada (nunca 100%). */
export function margemNaLista(k: Pick<KitResumo, "preco" | "custo" | "margem">): number | null {
  if (k.margem != null && k.margem !== "") {
    // O servidor manda fração com 4 casas (0,4615 = 46,15%), inclusive
    // negativa quando o kit sai abaixo do custo (-2 = -200%).
    return num(k.margem);
  }
  if (custoAusente(k.custo)) return null;
  return margemDoKit(num(k.preco), num(k.custo));
}

// ── a configuração ───────────────────────────────────────────────────

/**
 * "Vender kits" efetivo (pdv_settings.kits). Gravado, vale o gravado; ausente,
 * liga só na frente perfumaria (company.segment). Desligado tira o menu Kits;
 * os kits já criados continuam vendendo.
 */
export function lerKitsEnabled(settings: { kits?: boolean | null } | null | undefined, segment: string | null | undefined): boolean {
  const v = settings ? (settings as any).kits : undefined;
  if (v === true) return true;
  if (v === false) return false;
  return segment === "perfumaria";
}

// ── editor ───────────────────────────────────────────────────────────

export function camposVazios(): CamposDoKit {
  return { nome: "", preco: "", kit_modo: "na_hora", barcode: "", itens: [] };
}

export function itemDaApi(i: ItemDoKitApi): ItemNoEditor {
  return {
    product_id: String(i.product_id),
    variant_id: i.variant_id ? String(i.variant_id) : null,
    nome: String(i.nome || ""),
    apresentacao: i.apresentacao ? String(i.apresentacao) : null,
    quantidade: num(i.quantidade) || 1,
    estoque: num(i.estoque),
    custo: num(i.custo),
    preco_sozinho: num(i.preco_sozinho),
    ...(i.fora_de_venda === "arquivado" || i.fora_de_venda === "tester" ? { fora_de_venda: i.fora_de_venda } : {}),
  };
}

/**
 * Item que foi arquivado ou virou tester depois de entrar no kit: o kit
 * montado na hora não vende assim (409 KIT_COMPONENTE_FORA_DE_VENDA) e o
 * kit não salva com ele. null = item normal.
 */
export function avisoDoComponente(i: Pick<ItemNoEditor, "fora_de_venda">): string | null {
  if (i.fora_de_venda === "arquivado") return "Está arquivado e não entra mais no kit. Tire este item.";
  if (i.fora_de_venda === "tester") return "Virou tester e não entra mais no kit. Tire este item.";
  return null;
}

export function camposDoKit(kit: KitDetalhe, itens: ItemDoKitApi[]): CamposDoKit {
  return {
    nome: String(kit.nome || ""),
    preco: precoNoCampo(kit.preco),
    kit_modo: kit.kit_modo === "pronto" ? "pronto" : "na_hora",
    barcode: kit.barcode ? String(kit.barcode) : "",
    itens: (itens || []).map(itemDaApi),
  };
}

const chaveDoItem = (i: Pick<ItemNoEditor, "product_id" | "variant_id">) => i.product_id + "__" + (i.variant_id || "");

/** Põe o componente no kit; o mesmo produto/apresentação de novo soma a quantidade. */
export function juntarItem(itens: ItemNoEditor[], novo: ItemNoEditor): ItemNoEditor[] {
  const k = chaveDoItem(novo);
  if (itens.some((i) => chaveDoItem(i) === k)) {
    return itens.map((i) => (chaveDoItem(i) === k ? { ...i, quantidade: Math.round((num(i.quantidade) + num(novo.quantidade)) * 1000) / 1000 } : i));
  }
  return [...itens, novo];
}

/**
 * O componente a partir do produto do catálogo (useProducts) e, se houver,
 * da apresentação (GET /products/:id/variants). Custo: cost_override da
 * apresentação ou o do produto. Preço sozinho: price_override ou o do produto.
 */
export function itemDoProduto(
  produto: { id: string; name: string; stock: number; cost: number; price: number },
  variante: { id: string; stock_qty?: any; cost_override?: any; price_override?: any } | null,
  apresentacao: string | null,
  quantidade: number,
): ItemNoEditor {
  const temCusto = variante && variante.cost_override != null && variante.cost_override !== "";
  const temPreco = variante && num(variante.price_override) > 0;
  return {
    product_id: String(produto.id),
    variant_id: variante ? String(variante.id) : null,
    nome: produto.name,
    apresentacao: variante ? apresentacao : null,
    quantidade,
    estoque: variante ? num(variante.stock_qty) : num(produto.stock),
    custo: temCusto ? num(variante!.cost_override) : num(produto.cost),
    preco_sozinho: temPreco ? num(variante!.price_override) : num(produto.price),
  };
}

/**
 * O produto pode entrar no kit? Fora da fase 2: kit dentro de kit, o próprio
 * kit, produto de outra loja do grupo. Serviço não tem estoque para baixar.
 */
export function podeSerComponente(
  p: { id: string; unit?: string; kitModo?: string | null; lojaDonaId?: string | null; ownerCompanyId?: string | null },
  companyId: string | null | undefined,
  kitId: string | null | undefined,
): boolean {
  if (kitId && p.id === kitId) return false;
  if (p.kitModo) return false;
  if (p.unit === "srv") return false;
  const dona = p.lojaDonaId || p.ownerCompanyId || null;
  if (dona && companyId && dona !== companyId) return false;
  return true;
}

export type LeituraDoKit = { ok: true; corpo: KitParaGravar } | { ok: false; erro: string };

/** Confere o editor e monta o corpo. Sem preço (ou ≤ 0), não salva. */
export function lerFormularioDoKit(c: CamposDoKit): LeituraDoKit {
  const nome = c.nome.trim();
  if (!nome) return { ok: false, erro: MSG_SEM_NOME };
  if (!c.itens.length) return { ok: false, erro: MSG_SEM_ITENS };
  const preco = lerPreco(c.preco);
  if (preco == null || !(preco > 0)) return { ok: false, erro: MSG_SEM_PRECO };
  const barcode = c.barcode.trim();
  return {
    ok: true,
    corpo: {
      nome,
      preco,
      kit_modo: c.kit_modo,
      ...(barcode ? { barcode } : {}),
      itens: c.itens.map((i) => ({
        product_id: i.product_id,
        ...(i.variant_id ? { variant_id: i.variant_id } : {}),
        quantidade: num(i.quantidade),
      })),
    },
  };
}

/** A frase do servidor ({ error | message }); sem ela, a de reserva. */
export function mensagemDoErro(e: unknown, padrao: string): string {
  const d = e && (e as any).data;
  const doServidor = (d && (d.error || d.message)) || (e && (e as any).message);
  return typeof doServidor === "string" && doServidor.trim() ? doServidor.trim() : padrao;
}

export function codigoDoErro(e: unknown): string | null {
  const c = e && (((e as any).data && (e as any).data.code) || null);
  return typeof c === "string" ? c : null;
}
