import { request } from "@/services/api";

// ============================================================
// AURA. -- Products Variations API (v2 reformulado)
//
// Sistema novo de variantes: listas simples de cores + tamanhos,
// matriz de estoque por combinacao, preco unico do pai.
//
// 21/05/2026: barcodes adicionado ao GET response e ao SaveVariationsBody.
// Chave identica ao matrix (ex: "|38" para tamanho-38 sem cor).
//
// 23/05/2026: images por combinacao (foto especifica por variante).
// GET retorna `images: { "hex|size": url }`. Upload/delete em rota
// separada (/variant-image) que identifica variante por combinacao
// pra sobreviver ao soft-delete+INSERT do PUT.
//
// 27/06/2026 (frente 1 fix Davi): foto POR COR.
// uploadColorImage/deleteColorImage acionam POST/DELETE /color-image,
// que aplica imagem em TODAS variantes ativas da cor (independente de
// tamanho). Evita a janela de race entre PUT /variations e upload por
// combo (cor,tamanho). A UX que consumia isso vivia em
// ProductVariationsSection, removido em 09/09/2026 junto com
// ColorImageButton/VariantImageButton quando o cadastro de item virou
// tela unica (#859); a grade hoje e desenhada por
// components/screens/estoque/item-form/SecaoEstoque.tsx, que grava tudo
// no PUT /variations do Salvar.
// ============================================================

export type ColorEntry = {
  hex: string;         // "#FF0000"
  // No GET: só o color_name gravado (14/11/2026), ou null. No PUT: o nome que
  // a lojista tem ou escolheu; null mantém o que está gravado.
  name: string | null;
  // Só no GET (14/11/2026): o pedaço da cor no sku_suffix ("AZUL ESCUR"),
  // quando name é null. Sugestão para mostrar; nunca vai de volta no PUT.
  name_sugerido?: string | null;
  // Só no PUT (14/11/2026, CP4a): o nome foi escrito ou trocado pela lojista
  // no editor. O backend grava mesmo que seja o nome da paleta numa cor antiga.
  name_confirmado?: boolean;
};

// matrix eh objeto { "hex|size": stock }.
// Se so tem cor: "hex|" (size vazio)
// Se so tem tamanho: "|size" (hex vazio)
// Se matriz completa: "hex|size"
export type MatrixMap = Record<string, number>;

// barcodes usa a mesma chave do matrix: { "hex|size": "7891234567890" }
export type BarcodesMap = Record<string, string>;

// 23/05/2026: images usa a mesma chave: { "hex|size": "https://r2..." }
export type ImagesMap = Record<string, string>;

// 17/12/2026 (perfumaria, fase 0, migration 515 do backend): preço
// (price_override), custo (cost_override) e "Não vende" (tester) por
// combinação, com a mesma chave do matrix. null = usa o do produto.
export type ValoresMap = Record<string, number | null>;
export type NaoVendeMap = Record<string, boolean>;

export type VariationsMode = 'none' | 'color' | 'size' | 'matrix';

export type GetVariationsResponse = {
  product_id: string;
  product_name: string;
  colors: ColorEntry[];
  sizes: string[];
  matrix: MatrixMap;
  barcodes: BarcodesMap;   // 21/05/2026: barcode por combinacao
  images: ImagesMap;        // 23/05/2026: foto por combinacao (URL R2)
  // 17/12/2026: backend antigo nao manda (o app trata como vazio).
  prices?: ValoresMap;
  costs?: ValoresMap;
  nao_vende?: NaoVendeMap;
  // 28/12/2026 (migration 534): esparsos; ausente = vale o do produto.
  ncm?: Record<string, string>;
  cest?: Record<string, string>;
  ncm_origem?: Record<string, string>;
  stock_min?: ValoresMap;
  mode: VariationsMode;
  total_variants: number;
};

export type SaveVariationsBody = {
  colors: ColorEntry[];
  sizes: string[];
  matrix: MatrixMap;
  barcodes?: BarcodesMap;   // 21/05/2026: opcional (omitir = nao altera barcodes existentes nao)
  // 17/12/2026 (perfumaria): so o perfil perfumaria manda. Mapa ausente =
  // o servidor mantem o que esta gravado (as outras frentes nao mandam).
  prices?: ValoresMap;
  costs?: ValoresMap;
  nao_vende?: NaoVendeMap;
  // 28/12/2026: estoque mínimo de cada cor e tamanho. null = vale o do
  // produto; 0 = sem mínimo; mapa ausente = fica o gravado.
  stock_min?: ValoresMap;
  // 10/11/2026 (fix estoque preso): a matriz que o editor leu ao abrir.
  // Celula com o mesmo valor dela nao foi mexida e o backend mantem o
  // estoque do banco (venda feita com o editor aberto nao volta).
  matrix_lida?: MatrixMap;
  // 10/11/2026: sem isto, tirar da grade cor/tamanho com estoque responde
  // 409 GRADE_REMOCAO_COM_ESTOQUE.
  confirmar_remocao_com_estoque?: boolean;
  // 28/12/2026 (histórico do produto): por que o estoque mudou à mão, uma
  // chave ou uma por combinação (as do matrix). Ausente = "sem motivo".
  motivo_estoque?: string | Record<string, string>;
  // images NAO entra no PUT — sao gerenciadas via POST/DELETE /variant-image
  // separado e preservadas server-side no rewrite via lookup por (color, size).
};

export type SaveVariationsResponse = {
  product_id: string;
  created_count: number;
  total_stock: number;
  mode: VariationsMode;
};

export type UploadVariantImageBody = {
  color_hex?: string | null;   // ao menos um de color_hex / size_value
  size_value?: string | null;
  content: string;             // base64 (sem prefix data:)
  content_type: string;        // ex: "image/jpeg"
};

export type UploadVariantImageResponse = {
  image_url: string;
  variant_id: string;
  color_hex: string | null;
  size_value: string | null;
};

// 27/06/2026: foto por COR (aplica em TODAS variantes da cor)
export type UploadColorImageBody = {
  color_hex: string;
  content: string;
  content_type: string;
};
export type UploadColorImageResponse = {
  image_url: string;
  color_hex: string;
  variants_affected: number;
};

// Helper: monta a chave da matrix (usada em ambos os lados)
export function matrixKey(hex: string | null, size: string | null): string {
  return (hex || '') + '|' + (size || '');
}

export var productsVariationsApi = {
  get: function(companyId: string, productId: string) {
    return request<GetVariationsResponse>(
      "/companies/" + companyId + "/products/" + productId + "/variations",
      { retry: 1 }
    );
  },
  save: function(companyId: string, productId: string, body: SaveVariationsBody) {
    return request<SaveVariationsResponse>(
      "/companies/" + companyId + "/products/" + productId + "/variations",
      { method: "PUT", body: body, retry: 0 }
    );
  },
  // 23/05/2026: upload de foto por variante (legado; mantido pra back-compat).
  uploadImage: function(companyId: string, productId: string, body: UploadVariantImageBody) {
    return request<UploadVariantImageResponse>(
      "/companies/" + companyId + "/products/" + productId + "/variant-image",
      { method: "POST", body: body, retry: 0 }
    );
  },
  deleteImage: function(companyId: string, productId: string, args: { color_hex?: string | null; size_value?: string | null }) {
    return request<{ deleted: boolean; variant_id: string }>(
      "/companies/" + companyId + "/products/" + productId + "/variant-image",
      { method: "DELETE", body: args, retry: 0 }
    );
  },
  // 27/06/2026: foto POR COR (aplica em TODAS variantes ativas com Cor=hex,
  // independente de tamanho). Sem chamador desde a remocao do
  // ColorImageButton em 09/09/2026 — mantido porque a rota /color-image
  // segue existindo no backend.
  uploadColorImage: function(companyId: string, productId: string, body: UploadColorImageBody) {
    return request<UploadColorImageResponse>(
      "/companies/" + companyId + "/products/" + productId + "/color-image",
      { method: "POST", body: body, retry: 0 }
    );
  },
  deleteColorImage: function(companyId: string, productId: string, args: { color_hex: string }) {
    return request<{ deleted: boolean; color_hex: string; variants_affected: number }>(
      "/companies/" + companyId + "/products/" + productId + "/color-image",
      { method: "DELETE", body: args, retry: 0 }
    );
  },
};

export default productsVariationsApi;
