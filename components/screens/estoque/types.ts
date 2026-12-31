import type { NotaFiscal } from "@/utils/notaDoItem";
import type { ValorDasVariacoes } from "@/utils/valorEstoque";

export type Product = {
  id: string;
  name: string;
  code: string;
  barcode: string;
  category: string;
  price: number;
  // 22/09/2026 (preço no cartão, products.card_price): preço no débito e no
  // crédito ajustado à mão. null = segue o % da loja (automático). Só o
  // cadastro com a opção ligada escreve aqui; undefined some do PATCH.
  cardPrice?: number | null;
  cost: number;
  stock: number;
  minStock: number;
  unit: string;
  // 22/09/2026 (Matcon M0, docs/CONTRACT_MATCON.md §2): unidade em que a
  // loja COMPRA e quantas unidades de venda cabem em 1 unidade de compra
  // (caixa de 2,32 m²). null = compra na mesma unidade que vende. Só o
  // cadastro com matcon_enabled escreve aqui; todo mundo mais ignora.
  purchaseUnit?: string | null;
  purchaseFactor?: number | null;
  weightKg?: number | null;
  // 22/09/2026 (Matcon M2, docs/CONTRACT_MATCON.md §M2): fiscal do Simples.
  // cest: 7 dígitos, obrigatório na NFC-e de item com ST. origem: 0–8 (tabela
  // SEFAZ; 0 = nacional). icmsStPaid: "o imposto já veio recolhido na nota
  // do fornecedor?" -> CSOSN 500 na emissão (senão 102). Só o cadastro com
  // matcon_enabled escreve aqui.
  cest?: string | null;
  origem?: number | null;
  icmsStPaid?: boolean | null;
  // 22/09/2026 (Matcon M4, docs/CONTRACT_MATCON.md §M4): saldo por lote,
  // devolvido pelo GET /products só quando `matcon_lots_enabled` está
  // ligado. Com ele a lista mostra "148,48 m² em 2 lotes"; sem ele (todo
  // mundo hoje) o estoque é o número de sempre.
  lotsSummary?: { count: number; lots: Array<{ id: string; lot_code: string; qty: number }> } | null;
  brand: string;
  notes: string;
  // Migration 305 — ficha tecnica. Opcionais: a maioria dos catalogos
  // hoje nao tem nenhum dos tres, e a loja simplesmente nao mostra a
  // secao quando estao vazios.
  material?: string;
  medidas?: string;
  cuidados?: string;
  color: string;
  size: string;
  // Migration 323 — duração do SERVIÇO, em minutos. null = não informada.
  // undefined em produto (a coluna nem vai no corpo do PATCH). Antes disso
  // a duração era texto colado no fim da descrição ("| Duração: 45 min");
  // item-form/types.lerDuracaoDoServico ainda lê o formato antigo.
  durationMinutes?: number | null;
  image_url?: string;
  has_variants?: boolean;
  // 29/12/2026 (qa-pf-03): só no produto com variações, quando o servidor manda.
  valorDasVariacoes?: ValorDasVariacoes | null;
  // 19/05/2026: barcodes das variantes ativas vinculadas a este pai.
  // Backend GET /products devolve via ARRAY_AGG; usado pelo scanner local
  // do Estoque pra achar o pai bipando barcode de uma variante.
  variant_barcodes?: string[];
  // 14/11/2026 (CP6 da revisão de cores): os nomes de cor das variantes
  // ativas (o nome que a tela mostra e o gravado), para a busca.
  variant_color_names?: string[];
  ncm?: string;
  // 23/09/2026 (QA producao, item 10 — "Ultimos adicionados" ordenava
  // alfabetico): GET /products ja devolvia created_at, mas mapApiProduct
  // nunca mapeava pro Product — o sort "recent" em estoque.tsx sempre via
  // undefined dos dois lados e caia na ordem do backend (ORDER BY name).
  created_at?: string | null;
  // 08/11/2026 (De/Por, p-86): promoção com data. Backend antigo não manda
  // nada -> null. `price` continua sendo o preço normal (o "De").
  promoPrice?: number | null;
  promoStartsAt?: string | null;
  promoEndsAt?: string | null;
  emPromocao?: boolean;
  /** Preço que vale agora (promoção no ar = promoPrice; senão = price). */
  precoEfetivo?: number | null;
  // 10/11/2026 (NFS-e do serviço, migration 437 do backend): null = segue
  // o padrão da empresa (nfse_config). Só dígitos. Backend sem a 437 não
  // manda nada -> null. Só o cadastro de SERVIÇO escreve aqui; em produto
  // as chaves ficam undefined e não vão no POST/PATCH.
  nfseCtribnac?: string | null;
  nfseCnbs?: string | null;
  nfseCtribmun?: string | null;
  nfseAliquotaIss?: number | null;
  nfseDescricao?: string | null;
  ibscbsCst?: string | null;
  ibscbsCclasstrib?: string | null;
  ibscbsCindop?: string | null;
  // 10/11/2026 (migration 442): "Sai em" — em que nota o item sai. null =
  // segue o tipo (produto na NFC-e, serviço na NFS-e); backend sem a 442
  // não manda nada -> null. undefined no Product do formulário = não mexe
  // (não vai no POST/PATCH). Regra em utils/notaDoItem.
  notaFiscal?: NotaFiscal | null;
  // Multi-CNPJ: item do dono do grupo visível nas outras lojas.
  isGroupShared?: boolean;
  // 17/11/2026 (p-173): products.company_id, a loja dona do item. A ficha de
  // personalização só grava no produto da própria empresa. null = backend
  // não mandou.
  ownerCompanyId?: string | null;
  // 18/11/2026 (INC-2026-11-18-01): a loja dona do item no grupo, para o
  // filtro e o selo "Loja" do Estoque e das Etiquetas (utils/lojaDona).
  // O GET /products manda `stock_company_id`; null = backend não mandou.
  lojaDonaId?: string | null;
  // 18/12/2026 (Perfumaria, fase 2, migration 517): products.kit_modo. Só
  // existe no kit ("na_hora" ou "pronto"); produto comum não tem a chave.
  kitModo?: "na_hora" | "pronto";
  // 17/11/2026 (Pedido, A4): peças separadas em pedido do balcão (GET /products,
  // Aura-backend#1072). Ausentes = backend sem a trava: nada muda.
  reservedQty?: number;
  reservedByVariant?: Record<string, number>;
  /** 31/12/2026: reservas do link "Quero essa". Ausentes com a função desligada. */
  linkReservedQty?: number;
  linkReservedByVariant?: Record<string, number>;
  /** C13 (Venda condicional): peças com clientes (GET /products, só com a trava ligada). */
  outQty?: number;
  outByVariant?: Record<string, number>;
  /** C16: peças para resolver (voltaram com defeito ou sem etiqueta; GET /products, só com a trava). */
  resolverQty?: number;
  resolverByVariant?: Record<string, number>;
};

export const UNITS = ["un", "pct", "cx", "kg", "g", "ml", "L", "par", "kit"];
export const DEFAULT_CATEGORIES: string[] = [];
// Curva ABC migrou pro Financeiro/Receitas (calculada a partir de vendas reais).
// As 3 abas restantes do estoque: Produtos / Alertas / Etiquetas.
export const TABS = ["Produtos", "Alertas", "Etiquetas"];

export const fmt = (n: number) => `R$ ${n.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`;
