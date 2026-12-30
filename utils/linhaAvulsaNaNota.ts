// ============================================================
// AURA. — Campos fiscais da linha avulsa no corpo da NFC-e (19/12/2026)
//
// A mão de obra e o serviço feito fora, lançados da OS do carro, entram no
// carrinho sem produto do catálogo (chave "os-<id>-<n>"). Eles levam
// unit 'srv' e nota_fiscal 'nfse' no corpo para o servidor tirá-los da
// NFC-e (separarServicos).
//
// Produto do catálogo NUNCA leva estes campos: o servidor lê a unidade e a
// nota do cadastro, e um unit vindo do corpo iria para uCom/uTrib de uma
// nota real. A regra fica num lugar só (NfceActions e SaleComplete).
//
// 30/12/2026: o vendido sem cadastro também não tem produto, mas a nota espera
// o nome e o NCM dele. Vai com a marca, a linha da venda e o que foi digitado
// (vazio = null, nunca "sem descrição").
// ============================================================
import type { NotaFiscal } from "@/utils/notaDoItem";
import { SEM_DESCRICAO } from "@/utils/vendaSemCadastro";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O id do carrinho é de um produto do catálogo (uuid, com ou sem "__variação")? */
export function ehProdutoDoCatalogo(productId: string | null | undefined): boolean {
  if (!productId) return false;
  return UUID_RE.test(String(productId).split("__")[0]);
}

/** O item da nota de uma linha vendida sem cadastro; `null` em qualquer outra linha. */
export function semCadastroNaNota(i: { sem_cadastro?: boolean; item_id?: string | null; product_name?: string | null }) {
  if (i.sem_cadastro !== true) return null;
  return {
    sem_cadastro: true as const,
    ...(i.item_id ? { item_id: i.item_id } : {}),
    product_id: null,
    product_name: i.product_name === SEM_DESCRICAO ? null : i.product_name || null,
  };
}

export function camposFiscaisDaLinhaAvulsa(
  productId: string | null | undefined,
  unit: string | null | undefined,
  notaFiscal: NotaFiscal | string | null | undefined,
): { unit?: "srv"; nota_fiscal?: NotaFiscal } {
  if (ehProdutoDoCatalogo(productId)) return {};
  const out: { unit?: "srv"; nota_fiscal?: NotaFiscal } = {};
  if (unit === "srv") out.unit = "srv";
  if (notaFiscal) out.nota_fiscal = notaFiscal as NotaFiscal;
  return out;
}
