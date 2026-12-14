// ============================================================
// AURA. — Busca e bipe no banco local (card ap-21, 14/12/2026)
//
// Plano Apps Aura, núcleo offline. O Caixa offline acha o produto sem
// servidor, na cópia que a descida (ap-19, descida.ts) gravou. Mesma ordem do
// bipe do servidor (Aura-backend src/routes/scanner.js):
//   1. código de barras do produto;
//   2. código de barras da variante;
//   3. SKU exato;
//   4. sugestões por nome/SKU/marca/categoria (até 8).
// UPC-A (12 dígitos) e EAN-13 com zero na frente valem pelo mesmo código.
//
// Busca por texto: sem acento e sem maiúscula ("calcado" acha "Calçado"),
// na coluna produtos.busca (migração 2 do esquema). Meta do card: filtrar
// 20.000 itens por tecla em até 30 ms.
// ============================================================

import type { AdaptadorDoBanco } from './adaptador';

/** Texto sem acento, minúsculo e com espaço simples. */
export function normalizar(v: unknown): string {
  if (v === null || v === undefined) return '';
  return String(v)
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Texto que vai em produtos.busca. */
export function textoDeBusca(...partes: unknown[]): string {
  return partes.map(normalizar).filter(Boolean).join(' ');
}

/** O mesmo código em UPC-A e EAN-13. */
export function variacoesDoCodigo(codigo: string): string[] {
  const alts = new Set([codigo]);
  if (/^\d{12}$/.test(codigo)) alts.add('0' + codigo);
  if (/^\d{13}$/.test(codigo) && codigo.startsWith('0')) alts.add(codigo.slice(1));
  return [...alts];
}

export interface ProdutoLocal {
  id: string;
  /** O JSON do produto como desceu do servidor (name, price, promo_*, unit...). */
  dados: Record<string, any>;
  /** Saldo que desceu do servidor (sem a fila; o ap-20 soma a fila). */
  saldo: number | null;
}

export interface VarianteLocal {
  id: string;
  dados: Record<string, any>;
  saldo: number | null;
}

export type ResultadoDoBipe =
  | { tipo: 'exato'; origem: 'codigo_produto' | 'codigo_variante' | 'sku'; produto: ProdutoLocal; variante: VarianteLocal | null }
  | { tipo: 'sugestoes'; sugestoes: ProdutoLocal[] }
  | { tipo: 'nada' };

interface LinhaProduto { id: string; dados: string; saldo: number | null }
interface LinhaVariante extends LinhaProduto { produto_id: string; pdados: string; psaldo: number | null }

const lerJson = (s: string): Record<string, any> => {
  try { return JSON.parse(s) || {}; } catch { return {}; }
};
const produtoDaLinha = (r: LinhaProduto): ProdutoLocal => ({ id: r.id, dados: lerJson(r.dados), saldo: r.saldo ?? null });

const SELECT_PRODUTO = `SELECT p.id, p.dados, s.stock_qty AS saldo
  FROM produtos p LEFT JOIN saldos s ON s.produto_id = p.id AND s.variante_id = ''`;

const marcadores = (n: number) => Array.from({ length: n }, () => '?').join(', ');

/** Variantes ativas de um produto, com saldo. */
export async function variantesDoProduto(db: AdaptadorDoBanco, produtoId: string): Promise<VarianteLocal[]> {
  const linhas = await db.todos<LinhaProduto>(
    `SELECT v.id, v.dados, s.stock_qty AS saldo FROM variantes v
       LEFT JOIN saldos s ON s.produto_id = v.produto_id AND s.variante_id = v.id
      WHERE v.produto_id = ? AND v.ativo = 1 ORDER BY v.rowid`,
    [produtoId],
  );
  return linhas.map((r) => ({ id: r.id, dados: lerJson(r.dados), saldo: r.saldo ?? null }));
}

/** Produto por id (com saldo), ou null. */
export async function produtoPorId(db: AdaptadorDoBanco, id: string): Promise<ProdutoLocal | null> {
  const r = await db.um<LinhaProduto>(`${SELECT_PRODUTO} WHERE p.id = ? AND p.ativo = 1`, [id]);
  return r ? produtoDaLinha(r) : null;
}

/**
 * Sugestões por texto. Cada palavra digitada precisa aparecer (em qualquer
 * ordem) no nome, SKU, marca ou categoria. Quem começa com a 1ª palavra vem
 * antes; depois, ordem alfabética.
 */
export async function buscarPorTexto(db: AdaptadorDoBanco, termo: string, limite = 8): Promise<ProdutoLocal[]> {
  const palavras = normalizar(termo).split(' ').filter(Boolean).slice(0, 6);
  if (!palavras.length) return [];
  // % e _ digitados são letras, não curinga.
  const escapar = (p: string) => p.replace(/[\\%_]/g, (c) => '\\' + c);
  const filtros = palavras.map(() => `p.busca LIKE ? ESCAPE '\\'`).join(' AND ');
  const params: (string | number)[] = palavras.map((p) => `%${escapar(p)}%`);
  params.push(`${escapar(palavras[0])}%`, Math.max(1, Math.min(200, Math.trunc(limite))));
  const linhas = await db.todos<LinhaProduto>(
    `${SELECT_PRODUTO} WHERE p.ativo = 1 AND ${filtros}
      ORDER BY (p.busca LIKE ? ESCAPE '\\') DESC, p.nome COLLATE NOCASE LIMIT ?`,
    params,
  );
  return linhas.map(produtoDaLinha);
}

/** O bipe do Caixa sem servidor. */
export async function bipar(db: AdaptadorDoBanco, codigoLido: string): Promise<ResultadoDoBipe> {
  const codigo = String(codigoLido ?? '').trim();
  if (!codigo) return { tipo: 'nada' };
  const alts = variacoesDoCodigo(codigo);

  // 1. Código de barras do produto.
  const p = await db.um<LinhaProduto>(
    `${SELECT_PRODUTO} WHERE p.ativo = 1 AND p.codigo_barras IN (${marcadores(alts.length)}) LIMIT 1`,
    alts,
  );
  if (p) return { tipo: 'exato', origem: 'codigo_produto', produto: produtoDaLinha(p), variante: null };

  // 2. Código de barras da variante.
  const v = await db.um<LinhaVariante>(
    `SELECT v.id, v.dados, sv.stock_qty AS saldo, p.id AS produto_id, p.dados AS pdados, sp.stock_qty AS psaldo
       FROM variantes v
       JOIN produtos p ON p.id = v.produto_id AND p.ativo = 1
       LEFT JOIN saldos sv ON sv.produto_id = v.produto_id AND sv.variante_id = v.id
       LEFT JOIN saldos sp ON sp.produto_id = p.id AND sp.variante_id = ''
      WHERE v.ativo = 1 AND v.codigo_barras IN (${marcadores(alts.length)}) LIMIT 1`,
    alts,
  );
  if (v) {
    return {
      tipo: 'exato',
      origem: 'codigo_variante',
      produto: { id: v.produto_id, dados: lerJson(v.pdados), saldo: v.psaldo ?? null },
      variante: { id: v.id, dados: lerJson(v.dados), saldo: v.saldo ?? null },
    };
  }

  // 3. SKU exato.
  const s = await db.um<LinhaProduto>(`${SELECT_PRODUTO} WHERE p.ativo = 1 AND p.sku = ? LIMIT 1`, [codigo]);
  if (s) return { tipo: 'exato', origem: 'sku', produto: produtoDaLinha(s), variante: null };

  // 4. Sugestões.
  const sugestoes = await buscarPorTexto(db, codigo, 8);
  return sugestoes.length ? { tipo: 'sugestoes', sugestoes } : { tipo: 'nada' };
}
