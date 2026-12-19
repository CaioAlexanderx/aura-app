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
// ============================================================
import type { NotaFiscal } from "@/utils/notaDoItem";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O id do carrinho é de um produto do catálogo (uuid, com ou sem "__variação")? */
export function ehProdutoDoCatalogo(productId: string | null | undefined): boolean {
  if (!productId) return false;
  return UUID_RE.test(String(productId).split("__")[0]);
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
