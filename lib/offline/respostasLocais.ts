// ============================================================
// AURA. — Caixa lendo do banco local (card ap-29a, 14/12/2026)
//
// Plano Apps Aura, Caixa offline. O Caixa de hoje pede ao servidor a lista
// de produtos, as variantes de um produto e o bipe. No app para PC, quando o
// servidor não responde (sem internet, ou erro 5xx), estas funções dão a
// MESMA resposta a partir da cópia local (descida do ap-19), no formato que
// as telas já entendem. Assim o Caixa funciona offline sem mudar tela.
//
//   GET /companies/:id/products?limit=20000   → produtosNoFormatoDaApi
//   GET /companies/:id/products/:pid/variants → variantesNoFormatoDaApi
//   GET /companies/:id/pdv/scan/:code         → bipeNoFormatoDaApi
//
// REGRAS
//   - Online, nada muda: a resposta local só entra quando a chamada ao
//     servidor falhou por conexão (falhaDeConexao) E a cópia local está
//     pronta (carga completa). Fora do app para PC, nunca.
//   - Preço e promoção pelo relógio do PC (vendaLocal.ts, regra do servidor);
//     saldo = servidor − vendas ainda na fila (D5: pode ser negativo).
//   - Só produto da própria loja vai para o PC (contrato §4): compartilhado
//     de outra loja do grupo não aparece offline.
//   - Kit montado na hora (517): o estoque que a tela mostra é o "dá para
//     montar" pelos saldos dos componentes (com a fila), como no servidor.
// ============================================================

import type { AdaptadorDoBanco } from './adaptador';
import { abrirBancoDoDesktop } from './bancoDoDesktop';
import { bipar, buscarPorTexto, ProdutoLocal, VarianteLocal } from './buscaLocal';
import { descidaPronta } from './descida';
import {
  baixasNaFila, chaveDoSaldo, componentesDoKitNaHora, daParaMontarLocal, precoDaVariante, precoDoProduto, saldoComFila,
} from './vendaLocal';

// ------------------------------------------------------------
// Formatos
// ------------------------------------------------------------

const lerJson = (s: string): Record<string, any> => {
  try { return JSON.parse(s) || {}; } catch { return {}; }
};

function produtoNaApi(id: string, dados: Record<string, any>, extra: Record<string, unknown>, agora: Date) {
  const preco = precoDoProduto(dados, agora);
  return {
    ...dados,
    id,
    image_url: dados.image_url || dados.image_thumb_url || '',
    em_promocao: preco.em_promocao,
    preco_efetivo: preco.preco_efetivo,
    stock_company_id: dados.company_id ?? null,
    ...extra,
  };
}

function varianteNaApi(v: VarianteLocal, produtoDados: Record<string, any>, saldo: number | null, agora: Date) {
  const d = v.dados || {};
  const preco = precoDaVariante(d, produtoDados, agora);
  // A lista do servidor traz os atributos (cor, tamanho); a cópia local tem
  // a cor e o sufixo, que viram os atributos para o rótulo do seletor.
  const attributes = [d.color_name, d.sku_suffix].filter(Boolean).map((value) => ({ value: String(value) }));
  return {
    ...d,
    id: v.id,
    product_id: d.product_id,
    attributes,
    em_promocao: preco.em_promocao,
    preco_efetivo: preco.preco_efetivo,
    stock_qty: saldo ?? 0,
    is_active: true,
  };
}

// ------------------------------------------------------------
// As três respostas
// ------------------------------------------------------------

interface LinhaProduto { id: string; dados: string; saldo: number | null }
interface LinhaVariante { id: string; produto_id: string; codigo_barras: string | null; dados: string; saldo: number | null }

/** A lista de produtos do Caixa, no formato do GET /products. */
export async function produtosNoFormatoDaApi(db: AdaptadorDoBanco, agora: Date = new Date()) {
  const [produtos, variantes, baixas] = await Promise.all([
    db.todos<LinhaProduto>(
      `SELECT p.id, p.dados, s.stock_qty AS saldo FROM produtos p
         LEFT JOIN saldos s ON s.produto_id = p.id AND s.variante_id = ''
        WHERE p.ativo = 1 ORDER BY p.nome COLLATE NOCASE`,
    ),
    db.todos<LinhaVariante>(
      `SELECT v.id, v.produto_id, v.codigo_barras, v.dados, s.stock_qty AS saldo FROM variantes v
         LEFT JOIN saldos s ON s.produto_id = v.produto_id AND s.variante_id = v.id
        WHERE v.ativo = 1`,
    ),
    baixasNaFila(db),
  ]);
  const porProduto = new Map<string, { total: number; codigos: string[]; cores: string[] }>();
  // Saldo de cada produto/variante com a fila: o "dá para montar" do kit.
  const saldos = new Map<string, number | null>();
  for (const p of produtos) saldos.set(chaveDoSaldo(p.id, null), saldoComFila(p.saldo, baixas, p.id));
  for (const v of variantes) saldos.set(chaveDoSaldo(v.produto_id, v.id), saldoComFila(v.saldo, baixas, v.produto_id, v.id));
  const saldoDe = (pid: string, vid: string | null) => saldos.get(chaveDoSaldo(pid, vid)) ?? null;
  for (const v of variantes) {
    const g = porProduto.get(v.produto_id) ?? { total: 0, codigos: [], cores: [] };
    g.total += saldoComFila(v.saldo, baixas, v.produto_id, v.id) ?? 0;
    if (v.codigo_barras) g.codigos.push(v.codigo_barras);
    const cor = lerJson(v.dados).color_name;
    if (cor && !g.cores.includes(cor)) g.cores.push(String(cor));
    porProduto.set(v.produto_id, g);
  }
  return {
    products: produtos.map((p) => {
      const g = porProduto.get(p.id);
      const dados = lerJson(p.dados);
      const kit = componentesDoKitNaHora(dados);
      return produtoNaApi(p.id, dados, {
        stock_qty: kit ? daParaMontarLocal(kit, saldoDe) : (saldoComFila(p.saldo, baixas, p.id) ?? 0),
        has_variants: !!g,
        variants_stock_total: g ? Math.round(g.total * 1000) / 1000 : 0,
        variant_barcodes: g ? g.codigos : [],
        variant_color_names: g ? g.cores : [],
      }, agora);
    }),
    offline: true,
  };
}

/** As variantes de um produto, no formato do GET /products/:pid/variants. */
export async function variantesNoFormatoDaApi(db: AdaptadorDoBanco, produtoId: string, agora: Date = new Date()) {
  const [p, linhas, baixas] = await Promise.all([
    db.um<{ dados: string }>('SELECT dados FROM produtos WHERE id = ? AND ativo = 1', [produtoId]),
    db.todos<LinhaVariante>(
      `SELECT v.id, v.produto_id, v.codigo_barras, v.dados, s.stock_qty AS saldo FROM variantes v
         LEFT JOIN saldos s ON s.produto_id = v.produto_id AND s.variante_id = v.id
        WHERE v.produto_id = ? AND v.ativo = 1 ORDER BY v.rowid`,
      [produtoId],
    ),
    baixasNaFila(db),
  ]);
  if (!p) return { variants: [], offline: true };
  const pd = lerJson(p.dados);
  return {
    variants: linhas.map((l) => varianteNaApi(
      { id: l.id, dados: lerJson(l.dados), saldo: l.saldo }, pd, saldoComFila(l.saldo, baixas, produtoId, l.id), agora,
    )),
    offline: true,
  };
}

/**
 * "Dá para montar" dos kits montados na hora entre `produtos`, pelos saldos
 * dos componentes no aparelho (com a fila). Sem kit: nenhuma consulta.
 */
async function estoqueDosKits(db: AdaptadorDoBanco, produtos: ProdutoLocal[], baixas: Map<string, number>): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  const kits = produtos.map((p) => ({ p, comps: componentesDoKitNaHora(p.dados) })).filter((k) => k.comps);
  if (!kits.length) return out;
  const ids = Array.from(new Set(kits.flatMap((k) => k.comps!.map((c) => c.product_id))));
  const linhas = await db.todos<{ produto_id: string; variante_id: string; stock_qty: number | null }>(
    `SELECT produto_id, variante_id, stock_qty FROM saldos WHERE produto_id IN (${ids.map(() => '?').join(', ')})`,
    ids,
  );
  const saldos = new Map<string, number | null>();
  for (const l of linhas) saldos.set(chaveDoSaldo(l.produto_id, l.variante_id), saldoComFila(l.stock_qty, baixas, l.produto_id, l.variante_id));
  const saldoDe = (pid: string, vid: string | null) => saldos.get(chaveDoSaldo(pid, vid)) ?? null;
  for (const k of kits) out.set(k.p.id, daParaMontarLocal(k.comps!, saldoDe));
  return out;
}

/** O bipe do Caixa, no formato do GET /pdv/scan/:code (PdvScanResult). */
export async function bipeNoFormatoDaApi(db: AdaptadorDoBanco, codigo: string, agora: Date = new Date()) {
  const r = await bipar(db, codigo);
  const baixas = await baixasNaFila(db);
  const kits = await estoqueDosKits(db, r.tipo === 'exato' ? [r.produto] : r.tipo === 'sugestoes' ? r.sugestoes : [], baixas);
  const comoProduto = (p: ProdutoLocal) =>
    produtoNaApi(p.id, p.dados, { stock_qty: kits.get(p.id) ?? saldoComFila(p.saldo, baixas, p.id) ?? 0 }, agora);
  if (r.tipo === 'exato' && r.variante) {
    const preco = precoDaVariante(r.variante.dados, r.produto.dados, agora);
    return {
      match: 'exact' as const,
      source: 'variant_barcode' as const,
      product: { ...comoProduto(r.produto), sku_suffix: r.variante.dados.sku_suffix ?? null },
      variant_id: r.variante.id,
      // Como o servidor: effective_price é o preço NORMAL da variante.
      effective_price: preco.preco_normal,
      preco_efetivo: preco.preco_efetivo,
      em_promocao: preco.em_promocao,
      offline: true,
    };
  }
  if (r.tipo === 'exato') {
    return {
      match: 'exact' as const,
      source: (r.origem === 'sku' ? 'sku' : 'barcode') as 'sku' | 'barcode',
      product: comoProduto(r.produto),
      offline: true,
    };
  }
  if (r.tipo === 'sugestoes') {
    return {
      match: 'partial' as const,
      message: 'Nenhum código exato encontrado. Sugestões:',
      suggestions: r.sugestoes.map(comoProduto),
      offline: true,
    };
  }
  return { match: 'none' as const, error: 'Produto não encontrado', offline: true };
}

export { buscarPorTexto };

// ------------------------------------------------------------
// Ligação com os serviços (services/*Api.ts)
// ------------------------------------------------------------

/** Mesma regra de utils/leituraRapida.falhaDeConexao: sem resposta, 0 ou 5xx. */
export function semServidor(err: any): boolean {
  if (!err || err.isNetworkError) return true;
  const status = Number(err.status) || 0;
  return status === 0 || status >= 500;
}

type AbrirBanco = () => AdaptadorDoBanco | null;
let abrirBanco: AbrirBanco = () => abrirBancoDoDesktop();
/** Para os testes (e para o celular, depois): de onde vem o banco local. */
export function definirBancoLocal(f: AbrirBanco) { abrirBanco = f; }

let bancoAberto: AdaptadorDoBanco | null | undefined;
function banco(): AdaptadorDoBanco | null {
  if (bancoAberto === undefined) bancoAberto = abrirBanco();
  return bancoAberto;
}
/** Esquece o banco aberto (testes; troca de loja). */
export function esquecerBancoLocal() { bancoAberto = undefined; }

/** O banco local, só se a cópia está completa (carga terminada). Senão null. */
export async function bancoLocalPronto(): Promise<AdaptadorDoBanco | null> {
  const db = banco();
  if (!db) return null;
  try { return (await descidaPronta(db)) ? db : null; } catch { return null; }
}

/**
 * Tenta o servidor; se ele não respondeu e o PC tem a cópia local pronta,
 * responde com ela. Qualquer outro erro (403, 404, 400...) sobe como sempre.
 */
export async function comRespostaLocal<T>(doServidor: () => Promise<T>, local: (db: AdaptadorDoBanco) => Promise<any>): Promise<T> {
  try {
    return await doServidor();
  } catch (e) {
    if (!semServidor(e)) throw e;
    const db = banco();
    if (!db) throw e;
    let pronta = false;
    try { pronta = await descidaPronta(db); } catch { pronta = false; }
    if (!pronta) throw e;
    return (await local(db)) as T;
  }
}

// ------------------------------------------------------------
// Pessoas (ap-29b): vendedores e clientes
// ------------------------------------------------------------

/** GET /employees: as vendedoras que desceram. */
export async function vendedoresNoFormatoDaApi(db: AdaptadorDoBanco) {
  const linhas = await db.todos<{ id: string; dados: string }>('SELECT id, dados FROM vendedores');
  const employees = linhas
    .map((l) => ({ ...lerJson(l.dados), id: l.id }))
    // ap-33: o verificador do PIN fica no banco local, fora das telas.
    .map(({ pin: _pin, ...e }: any) => ({ ...e, role: e.role ?? e.role_title ?? null, is_active: true }))
    .sort((a: any, b: any) => String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR'));
  return { total: employees.length, employees, offline: true };
}

/**
 * GET /customers: os clientes que desceram (e os criados no aparelho, marcados).
 * ap-13a: a criada aqui que o servidor juntou com uma que já desceu (server_id
 * de outra linha) sai da lista: a cliente é a do servidor. A juntada com
 * cliente de outra loja (que nunca desce) continua, para o Caixa achar.
 */
export async function clientesNoFormatoDaApi(db: AdaptadorDoBanco) {
  const linhas = await db.todos<{ id: string; dados: string; local: number }>(
    `SELECT c.id, c.dados, c.local FROM clientes c
      WHERE NOT (c.local = 1 AND EXISTS (
        SELECT 1 FROM clientes s WHERE s.local = 0 AND s.id <> c.id AND s.id = json_extract(c.dados, '$.server_id')))
      ORDER BY c.nome COLLATE NOCASE`,
  );
  const customers = linhas.map((l) => ({ ...lerJson(l.dados), id: l.id, ...(l.local ? { criado_offline: true } : {}) }));
  return { customers, total: customers.length, offline: true };
}
