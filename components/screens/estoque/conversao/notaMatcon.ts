// ============================================================
// AURA. — Nota de material de construção: linhas, contas e gravação
//
// Do arquivo lido às linhas da tela, e das linhas ao que vai para o
// servidor. Sem React. O que a pessoa muda fica em `EdicaoDaLinha`; o resto
// é sempre recalculado (o catálogo pode chegar depois do arquivo).
//
// Gravação: POST/PATCH /products (guardam purchase_unit e purchase_factor),
// o lote, uma chamada a /matcon/purchase-receipts com a compra do jeito da
// nota e, com o fornecedor já cadastrado, o código dele em cada produto,
// para a próxima nota achar o produto mesmo com outro nome.
// ============================================================
import { limparCodigoInterno } from "@/utils/codigoInterno";
import type { ItemDaNota } from "../chegou/lerNota";
import { acharProduto, indexarProdutos, normalizarNome, type ProdutoDaLoja } from "../chegou/chegouRegras";
import type { EntradaDeItem } from "@/utils/matconPurchaseReceipt";
import {
  compraDaLinha, contaDaCompra, conversaoInicial, dinheiro2, siglaDaCompra, unidadeFechada, palavraDaSigla, mesmaUnidade, qtdNaMedida, qtdPorExtenso,
  type ContaDaCompra, type Conversao, type Sugestao,
} from "./conversao";

// ── Produtos da loja ─────────────────────────────────────────
export type ProdutoMatcon = ProdutoDaLoja & {
  unidade: string;
  compraGuardada: string | null;
  fatorGuardado: number | null;
  minimo: number;
};

const n0 = (v: any) => parseFloat(v) || 0;

/** Linha crua do GET /products. Kit e produto com cores e tamanhos ficam de fora: a entrada deles é outra. */
export function produtosDoCatalogo(brutos: any[]): ProdutoMatcon[] {
  return (brutos || []).filter((p) => p && (p.id || p.product_id) && !p.kit_modo && !p.has_variants && p.unit !== "srv").map((p) => ({
    id: p.id || p.product_id,
    name: p.name || "",
    barcode: p.barcode || p.ean || "",
    code: p.sku || p.code || "",
    stock: n0(p.stock_qty ?? p.stock),
    cost: n0(p.cost_price ?? p.cost),
    price: n0(p.price ?? p.sale_price),
    unit: p.unit || "un",
    unidade: p.unit || "un",
    compraGuardada: p.purchase_unit || null,
    fatorGuardado: n0(p.purchase_factor) > 0 ? n0(p.purchase_factor) : null,
    minimo: n0(p.stock_min ?? p.min_stock),
  }));
}

// ── Linhas ───────────────────────────────────────────────────
export type EdicaoDaLinha = {
  nome?: string;
  compra?: string;
  quantidade?: number | null;
  valor?: number | null;
  conv?: Conversao;
  preco?: number | null;
  minimo?: number | null;
  ncm?: string;
  categoria?: string;
  /** 30/12/2026: código interno da loja (SKU) do produto novo. Não é o do fornecedor. */
  codigo?: string;
  cor?: string;
  lote?: string;
  bitola?: string;
  fora?: boolean;
  /** "Não é este produto: cadastrar um novo". */
  novo?: boolean;
};

export type Situacao = "fora" | "quantidade" | "pergunta" | "numero" | "preco" | "ok";

export type LinhaMatcon = {
  n: number;
  item: ItemDaNota;
  nome: string;
  compra: string;
  quantidade: number | null;
  valor: number | null;
  /** O valor da linha na nota; null quando a pessoa mudou quantidade ou valor. */
  totalDaNota: number | null;
  conv: Conversao;
  sugestao: Sugestao | null;
  conta: ContaDaCompra;
  /** Unidade em que o estoque conta. */
  unidade: string;
  produto: ProdutoMatcon | null;
  /** Havia um produto parecido, e a pessoa disse que é outro. */
  recusado: ProdutoMatcon | null;
  preco: number | null;
  minimo: number | null;
  ncm: string;
  categoria: string;
  /** Código interno do produto novo ("" = sem). */
  codigo: string;
  cor: string;
  lote: string;
  bitola: string;
  situacao: Situacao;
};

/** O produto da loja que cada linha da nota já é (código do fornecedor, código de barras, nome). */
export function acharNaLoja(itens: ItemDaNota[], produtos: ProdutoMatcon[], codigos: Record<string, string> | null): Record<number, ProdutoMatcon> {
  const indice = indexarProdutos(produtos);
  const porId = new Map(produtos.map((p) => [p.id, p] as const));
  const achados: Record<number, ProdutoMatcon> = {};
  itens.forEach((item) => {
    const par = acharProduto(item, indice, codigos);
    const p = par ? porId.get(par.produto.id) : null;
    if (p) achados[item.n] = p;
  });
  return achados;
}

/** `linhas` de uma nota inteira. Para uma linha só, montarLinha. */
export const montarLinhas = (itens: ItemDaNota[], achados: Record<number, ProdutoMatcon>, edicoes: Record<number, EdicaoDaLinha>): LinhaMatcon[] =>
  itens.map((item) => montarLinha(item, achados[item.n] || null, edicoes[item.n]));

export function montarLinha(item: ItemDaNota, achado: ProdutoMatcon | null, e: EdicaoDaLinha = {}): LinhaMatcon {
  const produto = e.novo ? null : achado;
  // Sem unidade na nota, a compra é a que o cadastro já conhece.
  const compra = e.compra !== undefined ? e.compra
    : !item.unidade && produto && produto.compraGuardada ? palavraDaSigla(produto.compraGuardada)
      : compraDaLinha(item.unidade, item.descricao);
  const quantidade = e.quantidade !== undefined ? e.quantidade : item.quantidade > 0 ? item.quantidade : null;
  const valor = e.valor !== undefined ? e.valor : item.custoUnitario > 0 ? item.custoUnitario : null;
  const inicial = conversaoInicial({
    descricao: item.descricao, compra, quantidade: item.quantidade, unidadeDaNota: e.compra !== undefined ? e.compra : item.unidade,
    unidadeTributavel: item.unidadeTributavel, quantidadeTributavel: item.quantidadeTributavel,
  }, produto && { unidade: produto.unidade, compraGuardada: produto.compraGuardada, fatorGuardado: produto.fatorGuardado });
  const conv = e.conv || inicial.conv;
  const intocada = quantidade === item.quantidade && valor === item.custoUnitario && item.total > 0;
  const totalDaNota = intocada ? item.total : null;
  const convertida = conv.modo === "convertida";
  const conta = contaDaCompra({ quantidade, custo: valor, fator: convertida ? conv.fator : 1, total: totalDaNota });
  const preco = produto ? produto.price || null : e.preco ?? null;
  const situacao: Situacao = e.fora ? "fora"
    : conv.modo === "pergunta" ? "pergunta"
      : convertida && !(conv.fator && conv.fator > 0) ? "numero"
        : !(quantidade && quantidade > 0) ? "quantidade"
          : !produto && !(preco && preco > 0) ? "preco" : "ok";
  return {
    n: item.n, item, compra, quantidade, valor, totalDaNota, conv, sugestao: inicial.sugestao, conta, produto, preco, situacao,
    recusado: e.novo ? achado : null,
    nome: e.nome !== undefined ? e.nome : produto ? produto.name : item.descricao,
    unidade: produto ? produto.unidade : convertida ? conv.medida : unidadeFechada(compra),
    minimo: e.minimo !== undefined ? e.minimo : produto && produto.minimo > 0 ? produto.minimo : null,
    ncm: e.ncm !== undefined ? e.ncm : item.ncm || "",
    categoria: e.categoria || "", codigo: e.codigo || "", cor: e.cor || "", lote: e.lote !== undefined ? e.lote : item.lote || "", bitola: e.bitola || "",
  };
}

export type ResumoDaNota = { itens: number; entram: number; conv: number; respostas: number; precos: number; total: number; totalDaNota: number };

export function resumirNota(linhas: LinhaMatcon[]): ResumoDaNota {
  const vivas = linhas.filter((l) => l.situacao !== "fora");
  return {
    itens: linhas.length,
    entram: vivas.length,
    conv: vivas.filter((l) => l.conv.modo === "convertida" && !!l.conv.fator).length,
    respostas: vivas.filter((l) => ["pergunta", "numero", "quantidade"].indexOf(l.situacao) >= 0).length,
    precos: vivas.filter((l) => l.situacao === "preco").length,
    total: dinheiro2(vivas.reduce((s, l) => s + (l.conta.total || 0), 0)),
    totalDaNota: dinheiro2(linhas.reduce((s, l) => s + l.item.total, 0)),
  };
}

/** O preço pela margem, só nos produtos novos que ainda não têm preço. */
export function precoPelaMargem(l: LinhaMatcon, margem: number): number | null {
  if (l.situacao !== "preco" || !(margem > 0) || l.conta.custo === null) return null;
  return Math.max(0.01, dinheiro2(l.conta.custo * (1 + margem / 100)));
}

// ── O que vai para o servidor ────────────────────────────────
const convertida = (l: LinhaMatcon) => l.conv.modo === "convertida" && !!l.conv.fator;
const compraGravada = (l: LinhaMatcon) => convertida(l) ? { purchase_unit: siglaDaCompra(l.compra), purchase_factor: l.conv.fator } : {};

export function corpoDoNovo(l: LinhaMatcon) {
  return {
    name: l.nome.trim() || l.item.descricao,
    price: l.preco || 0,
    cost_price: l.conta.custo || 0,
    ncm: l.ncm || null,
    color: l.cor || null,
    category: l.categoria || null,
    ...(limparCodigoInterno(l.codigo) ? { sku: limparCodigoInterno(l.codigo) } : {}),
    stock_qty: l.conta.entram || 0,
    unit: l.unidade,
    ...(l.minimo ? { min_stock: l.minimo } : {}),
    ...compraGravada(l),
  };
}

export function corpoDoExistente(l: LinhaMatcon, estoqueAtual: number) {
  const p = l.produto as ProdutoMatcon;
  const nome = l.nome.trim();
  const mudouAConversao = convertida(l) && (l.conv.fator !== p.fatorGuardado || !p.compraGuardada || (!l.conv.guardada && !mesmaUnidade(l.compra, p.compraGuardada)));
  return {
    stock_qty: Math.round((estoqueAtual + (l.conta.entram || 0)) * 1000) / 1000,
    // No histórico do produto, é entrada de mercadoria e não mudança à mão.
    entrada_da_nota: true,
    ...(l.conta.custo ? { cost_price: l.conta.custo } : {}),
    ...(nome && nome !== p.name ? { name: nome } : {}),
    ...(l.minimo !== null && l.minimo !== p.minimo ? { min_stock: l.minimo } : {}),
    ...(mudouAConversao ? compraGravada(l) : {}),
  };
}

/**
 * A compra, como está na nota. O servidor multiplica a quantidade pelo fator
 * guardado no produto: quando a nota já chegou na medida de venda, a
 * quantidade vai dividida por ele, para a conta de lá dar o que entrou.
 */
export function compraParaRegistrar(l: LinhaMatcon, productId: string | null | undefined): EntradaDeItem {
  const q = l.quantidade || 0, v = l.valor || 0;
  const guardado = !convertida(l) && l.produto ? l.produto.fatorGuardado : null;
  return guardado ? { product_id: productId, quantity: q / guardado, unit_cost: Math.round(v * guardado * 10000) / 10000 } : { product_id: productId, quantity: q, unit_cost: v };
}

export type ApiDaNota = {
  criar: (corpo: any) => Promise<any>;
  mudar: (id: string, corpo: any) => Promise<any>;
  lote: (id: string, corpo: { lot_code: string; caliber: string | null; qty: number; source_invoice?: string }) => Promise<any>;
  registrar: (entradas: EntradaDeItem[]) => Promise<{ orders: any[]; aviso: string | null }>;
  /** null quando o fornecedor da nota não está cadastrado. */
  ligar: ((itens: Array<{ product_id: string; supplier_code: string }>) => Promise<any>) | null;
};

export type ResultadoDaNota = {
  feitas: LinhaMatcon[];
  falhas: LinhaMatcon[];
  semLote: LinhaMatcon[];
  pedidos: any[];
  aviso: string | null;
  /** A próxima nota acha todos os produtos convertidos desta. */
  voltaPronta: boolean;
};

const nomeDaNota = (l: LinhaMatcon) => normalizarNome(l.nome) === normalizarNome(l.item.descricao);

/** Vai ser achado na próxima nota: pelo código do fornecedor, pelo nome igual ao da nota, ou porque já foi achado nesta e nada mudou. */
export const seraAchado = (l: LinhaMatcon, comFornecedor: boolean) =>
  (comFornecedor && !!l.item.codigoFornecedor) || nomeDaNota(l) || (!!l.produto && l.nome === l.produto.name);

export async function gravarNota(
  linhas: LinhaMatcon[], api: ApiDaNota,
  { comLote, numero, aoAndar }: { comLote: (unidade: string) => boolean; numero: string | null; aoAndar?: (feitos: number) => void },
): Promise<ResultadoDaNota> {
  const vivas = linhas.filter((l) => l.situacao === "ok");
  const feitas: LinhaMatcon[] = [], falhas: LinhaMatcon[] = [], semLote: LinhaMatcon[] = [];
  const entradas: EntradaDeItem[] = [];
  const ligacoes: Array<{ product_id: string; supplier_code: string }> = [];
  // Duas linhas do mesmo produto: a segunda soma no que a primeira deixou.
  const estoque = new Map<string, number>();
  for (const l of vivas) {
    try {
      let id: string | null = null;
      if (l.produto) {
        id = l.produto.id;
        const corpo = corpoDoExistente(l, estoque.has(id) ? (estoque.get(id) as number) : Number(l.produto.stock) || 0);
        await api.mudar(id, corpo);
        estoque.set(id, corpo.stock_qty);
      } else {
        const criado = await api.criar(corpoDoNovo(l));
        id = (criado && (criado.id || (criado.product && criado.product.id))) || null;
      }
      if (id && comLote(l.unidade) && l.lote.trim()) {
        try {
          await api.lote(id, { lot_code: l.lote.trim(), caliber: l.bitola.trim() || null, qty: l.conta.entram || 0, source_invoice: numero || undefined });
        } catch { semLote.push(l); }
      }
      entradas.push(compraParaRegistrar(l, id));
      if (id && l.item.codigoFornecedor) ligacoes.push({ product_id: id, supplier_code: l.item.codigoFornecedor });
      feitas.push(l);
      aoAndar?.(feitas.length + falhas.length);
    } catch {
      falhas.push(l);
      aoAndar?.(feitas.length + falhas.length);
    }
  }
  const registro = await api.registrar(entradas);
  let ligou = false;
  if (api.ligar && ligacoes.length) {
    try { await api.ligar(ligacoes); ligou = true; } catch { /* o estoque já entrou; só a próxima nota perde o atalho */ }
  }
  return {
    feitas, falhas, semLote, pedidos: registro.orders, aviso: registro.aviso,
    voltaPronta: feitas.filter(convertida).every((l) => seraAchado(l, ligou)),
  };
}

/** "200 m", "20 sacos", "50 unidades": o que esta linha pôs no estoque. */
export function oQueEntrou(l: LinhaMatcon): string {
  const n = l.conta.entram || 0;
  if (l.produto || convertida(l) || l.unidade !== "un") return qtdNaMedida(n, l.unidade);
  return qtdPorExtenso(n, l.compra);
}
