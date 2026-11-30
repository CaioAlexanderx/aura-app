// ============================================================
// AURA. — services/studioApi.ts
// Vertical Aura Studio (personalizados) — Fase 0/1/2/3/4/5 + Nivel 1 + Marketplaces S-0/S-1/S-2 + OAuth Core + Camada 1
//
// 30/05/2026 (Camada 1 — Fase 0 Gate): tipos + stubs completos
// 30/05/2026 (P1): updateProductionStatus ganha force?: boolean
// 05/06/2026 (#4): product category CRUD (listProductCategories, createProductCategory, updateProductCategory, deleteProductCategory)
// ============================================================
import { request } from "./api";
import type { MockupFoto } from "./studioVisualApi";

// ─── F0 Health ────────────────────────────────────────────────────────
export type StudioHealth = {
  vertical: "studio";
  version: number;
  enabled: boolean;
  kds_enabled: boolean;
  gallery_enabled: boolean;
  approval_enabled: boolean;
  approval_mode: "wa_me" | "whatsapp_business";
  settings: Record<string, any>;
  timestamp: string;
};

// ─── F1 Customization ──────────────────────────────────────────────────────────
export type CustomizationFieldType = "text" | "image" | "template" | "color" | "option";
// "middle" (19/08/2026): faixa central / wrap 360 — o caso de caneca e
// copo, onde a arte da a volta e nao e nem frente nem verso.
export type CustomizationFieldSide = "front" | "back" | "middle";
export type CustomizationField = {
  id: string; type: CustomizationFieldType; label: string; required: boolean;
  side?: CustomizationFieldSide;
  config: {
    max_chars?: number; fonts?: string[]; colors?: string[];
    formats?: string[]; max_mb?: number; min_dpi?: number;
    category_ids?: string[];
    choices?: Array<{ value: string; label: string; price_delta?: number }>;
  };
};
export type CustomizationConfig = {
  print_area: { width_cm: number; height_cm: number; position?: "center" | "left" | "right" };
  fields: CustomizationField[];
  has_back?: boolean;
  back_print_area?: { width_cm: number; height_cm: number; position?: "center" | "left" | "right" };
  // Meio: espelha o verso em tudo (area propria + cobranca opcional).
  has_middle?: boolean;
  middle_print_area?: { width_cm: number; height_cm: number; position?: "center" | "left" | "right" };
  back_charge_enabled?: boolean;
  back_price_delta?: number;
  middle_charge_enabled?: boolean;
  middle_price_delta?: number;
  // Mockup na foto real da peça (27/09/2026): onde a arte cai na foto
  // do produto, por lado. O backend grava o objeto inteiro (studio.js).
  mockup_foto?: MockupFoto | null;
  // Técnica de impressão (28/09/2026): muda como a arte se mistura à
  // peça na prévia (sublimação = a arte pega a cor da peça; DTF = opaca,
  // o branco é impresso). Sem valor: o padrão da peça (layoutDaArte).
  tecnica?: "sublimacao" | "dtf" | "outra" | null;
  // Serviço de arte (29/09/2026): true = os preços de ajuste/criação
  // seguem `studio_settings.art_service_defaults`; o backend propaga o
  // padrão da loja a quem segue. false/ausente = preços próprios.
  art_service_use_store_default?: boolean;
};
export type CustomizationConfigResponse = {
  product_id: string; name: string; is_personalizable: boolean; config: CustomizationConfig | null;
};

// ─── F2 Gallery ──────────────────────────────────────────────────────────────────────
export type TemplateCategory = {
  id: string; name: string; slug: string;
  icon: string | null; color: string | null;
  sort_order: number; is_active: boolean; template_count?: number;
};
export type Template = {
  id: string; company_id: string;
  category_id: string | null; category_name?: string | null; category_color?: string | null;
  name: string; description: string | null;
  image_url: string; thumb_url: string | null;
  tags: string[]; is_active: boolean; use_count: number;
  created_at: string; specifically_linked?: boolean;
  /** Produtos vinculados diretamente (GET /gallery/templates, 19/08/2026) */
  linked_products?: Array<{ id: string; name: string; image_url: string | null }>;
};

// ─── F3 Inputs + Compositions ───────────────────────────────────────────────────────
export type StudioInput = {
  id: string; name: string; unit: string;
  unit_cost: number; stock_qty: number; stock_min: number | null;
  supplier_name: string | null; supplier_phone: string | null; notes: string | null;
  is_active: boolean; is_low_stock?: boolean;
};
export type CompositionItem = {
  id?: string; input_id: string;
  input_name?: string; input_unit?: string; input_unit_cost?: number;
  qty_per_unit: number; notes?: string | null; sort_order?: number;
};
export type CompositionResponse = {
  composition: { id: string; product_id: string; notes: string | null; is_active: boolean } | null;
  items: CompositionItem[];
  summary: { total_cost: number; margin_pct: number | null; product_price: number; product_name: string } | null;
};
export type CompositionSummary = {
  composition_id: string; product_id: string; product_name: string; product_price: number;
  total_cost: number; margin_pct: number | null; item_count: number;
  /** 19/08/2026 (QA) — foto do produto na aba Fichas Técnicas */
  image_url?: string | null;
};

// ─── Folha "Recolher a arte e o texto" (p-176, backend#1051) ───────────────
export type ItemDaPersonalizacao = {
  id: string;
  product_id: string | null;
  product_name: string | null;
  quantity: number | null;
  is_personalizable: boolean;
  customization_config: CustomizationConfig | null;
  customization: Record<string, any> | null;
  tem_personalizacao: boolean;
};
export type PersonalizacaoDoPedido = {
  order: {
    id: string;
    source: StudioOrderSource;
    studio_production_status: StudioProductionStatus | null;
    customer_name: string | null;
    display_name: string | null;
  };
  itens: ItemDaPersonalizacao[];
  /** ids dos itens personalizáveis ainda sem arte nem texto. */
  faltam: string[];
};
export type PersonalizacaoSalva = {
  ok: boolean;
  order_id: string;
  source: StudioOrderSource;
  studio_production_status: StudioProductionStatus | null;
  avancou: boolean;
  itens: ItemDaPersonalizacao[];
  faltam: string[];
};

// ─── F4 KDS Orders ──────────────────────────────────────────────────────────────────
export type StudioProductionStatus =
  | "awaiting_customization"
  | "pending_art"
  | "approved"
  | "in_production"
  | "ready"
  | "delivered"
  | "cancelled";

export type StudioOrderSource = "digital" | "pdv" | "marketplace";

export type StudioOrder = {
  id: string;
  created_at: string;
  total_amount: number;
  status: string;
  studio_production_status: StudioProductionStatus | null;
  customer_name: string | null;
  customer_phone: string | null;
  display_name: string;
  item_count: number;
  pending_approval_url: string | null;
  approval_count: number;
  source?: StudioOrderSource;
  digital_order_id?: string | null;
  pdv_sale_id?: string | null;
  // 19/08/2026 (QA): id do pedido no marketplace — é DIFERENTE do `id`
  // desta linha (que é da lista unificada e cobre digital/PDV também).
  // Quem for casar com marketplace_orders precisa deste campo.
  marketplace_order_id?: string | null;
  marketplace_platform?: "mercado_livre" | "shopee" | null;
  customization_collected_at?: string | null;
  // Camada 1: gate de produção por sinal
  deposit_required?: number | null;
  deposit_paid?: boolean;
  // 17/08/2026 — saldo a receber da encomenda (venda com sinal / F2).
  // Só vem preenchido em source='pdv'; nos demais canais fica null.
  // NÃO confundir com deposit_required/deposit_paid acima, que é o
  // depósito da Loja Digital — outro mecanismo, sem parcela e sem id
  // que os endpoints de cobrança aceitem.
  balance_installment_id?: string | null;
  balance_amount?: number | string | null;
  balance_due_date?: string | null;
  balance_status?: "pending" | "overdue" | null;
  // 18/08/2026 (K1) — a cara do card.
  // card_image_url sai de uma cascata no backend (mockup da aprovação →
  // render do Visual Engine → foto do produto). Vem null quando nada foi
  // encontrado, e aí o card mostra o monograma. Sem configuração nenhuma.
  card_image_url?: string | null;
  // 27/09/2026 (achado 4c do QA): de qual degrau da cascata saiu
  // card_image_url. "product" é a foto do catálogo, que traz a arte de
  // EXEMPLO do produto (ex.: "CACHORRO"), não o que a cliente digitou.
  // Ausente em backend antigo — aí o cartão se comporta como antes.
  card_image_source?: "mockup" | "render" | "product" | null;
  // QA final 28/09/2026 (LJ-34): por que um Pix vencido não cancelou
  // sozinho — a mesma leitura do job (aura-backend, situacaoDoPixVencido).
  pix_cancelamento?: { vencido: boolean; motivo: string | null } | null;
  // Personalização (valores digitados) e customization_config do produto
  // do primeiro item personalizado do pedido. Com ela o cartão desenha a
  // arte real quando a capa seria só a foto do catálogo. `values` pode
  // vir `{}` (venda de PDV sem nada preenchido).
  card_customization?: { values: Record<string, any>; config: CustomizationConfig | null } | null;
  // Data prometida de entrega. Opcional: sem ela o card usa a idade do
  // pedido, como sempre fez.
  promised_date?: string | null;
  // 26/09/2026 (A1 do QA da lojista): situação do pagamento do pedido da
  // vitrine (source='digital'), para o selo "Pagamento a conferir". Ausentes
  // no backend de antes e nos outros canais.
  payment_method?: "pix" | "card" | "on_delivery" | string | null;
  payment_status?: string | null;
  has_payment_proof?: boolean;
  // 26/11/2026 (C1, backend#1125): o pedido já tem dinheiro recebido (sinal,
  // saldo ou Pix da loja confirmado); "Tirar da fila" seria recusado.
  fila_tem_recebimento?: boolean;
  fila_recebido?: number;
  // 17/11/2026 (p-177, backend#1051): o item que o cartão da Fila mostra
  // ("2 × Caneca com nome") e de onde o pedido veio. Só somados; ausentes
  // no backend de antes, e null quando a consulta não achou.
  item_name?: string | null;
  item_quantity?: number | null;
  origin?: "caixa" | "orcamento" | "loja_online" | "lote" | "marketplace" | null;
  origin_label?: string | null;
  // 25/11/2026 (p-185, Aura-backend#1106): o dinheiro do pedido que saiu de
  // orçamento aprovado. Só vêm no pedido de orçamento com a trava do
  // financeiro ligada no backend (empresa de teste até a virada); nos outros
  // pedidos, null ou ausentes. NÃO confundir com balance_* acima (saldo do
  // crediário da venda do Caixa). O `id` de cada pendente é o do mark-paid.
  orcamento_recebido?: number | null;
  orcamento_falta_receber?: number | null;
  orcamento_pagamentos_pendentes?: Array<{ id: string; kind: StudioPaymentKind; amount: number }> | null;
};

// K3 — o que a página pública recebe. Espelha exatamente o que a rota
// devolve: nada de CPF, telefone, endereço, sobrenome ou dado comercial.
export type PublicTrack = {
  cancelado: boolean;
  // QA final 28/09/2026 (LJ-33/CL-46): tipo e motivo do cancelamento do
  // pedido da vitrine (aura-backend, studioTrackPublic). Ausente antes.
  cancelamento?: { tipo: string; motivo: string | null } | null;
  loja: string | null;
  cliente: string;
  pedido: string;
  criado_em?: string;
  entrega_combinada?: string | null;
  imagem?: string | null;
  // 22/09/2026 (Matcon M1, docs/CONTRACT_MATCON.md §M1): "entrega" ao lado
  // de "oculos" — textos por tipo/etapa em utils/acompanharTextos.ts.
  // Opcional/ausente = encomenda, comportamento de hoje.
  tipo?: "oculos" | "entrega" | string;
  itens?: {
    nome: string;
    qtd: number;
    // 22/09/2026 (Matcon M1): entrega parcial — "6 de 10 sc". Ausentes =
    // item comum de encomenda/óculos, mostra só nome × qtd de sempre.
    entregue?: number | null;
    total?: number | null;
    unidade?: string | null;
    // Fase 4 (pedido da vitrine): foto do produto e o resumo da
    // personalização ("Frente e verso", "Nome: Mãe").
    imagem?: string | null;
    resumo?: string[];
  }[];
  total?: number;
  etapa_atual?: number;
  etapas?: { key: string; label: string }[];
  saldo?: { valor: number; vencimento: string; pix: string | null } | null;
  // 22/09/2026 (Matcon M1): data (YYYY-MM-DD) da próxima entrega quando há
  // saldo a entregar. Nullable/ausente = sem viagem seguinte agendada.
  proxima_entrega?: string | null;
  // 22/09/2026 (Matcon M2): link do DANFE quando a entrega tem NF-e autorizada.
  danfe_url?: string | null;
  // Fase 4 da vitrine Studio (25/09/2026) — ausentes no backend de antes e
  // nos caminhos de OS/Matcon. Ver Aura-backend studioTrackPublic.js.
  /** A marca da loja (encomenda do Studio: vitrine e balcão). */
  marca?: MarcaDaLoja | null;
  /** "vitrine" só no pedido da loja online — o que pode ser repetido. */
  origem?: "vitrine";
  /** "Pronto" e "Entregue" são a mesma etapa; isto separa os dois. */
  entregue?: boolean;
  /** Aprovação de arte em aberto: o token do link, para o botão "Aprovar a arte". */
  aprovacao?: { token: string } | null;
  /** Endereço DA LOJA para retirar (null na entrega em casa). */
  retirada_endereco?: string | null;
  /**
   * QA 28/09: "courier" é a retirada por app (Uber, 99) — o texto do
   * "Pronto" diz "Quem for buscar leva o número do pedido". O backend
   * (studioTrackPublic.js) ainda não publica o campo: sem ele, vale o
   * texto da retirada comum.
   */
  tipo_de_entrega?: "pickup" | "courier" | "delivery" | string | null;
};

/**
 * A marca da loja nas páginas públicas do pós-compra (Fase 4). Só dado
 * da loja — o mesmo que a vitrine já mostra.
 */
export type MarcaDaLoja = {
  slug: string;
  nome: string | null;
  logo_url: string | null;
  primary_color: string | null;
  font_family: string | null;
  whatsapp: string | null;
  /** Endereço público da loja (domínio próprio quando ativo). */
  url?: string | null;
  /** A chave da vitrine nova ligada nesta loja. */
  vitrine_v2?: boolean;
};

export type StudioOrderItem = {
  id: string;
  product_id: string;
  product_name: string;
  quantity: number;
  unit_price: number;
  customization: any | null;
};

/** Tipo e motivo do cancelamento (aura-backend, services/cancelamentoDoPedido). */
export type CancelamentoDoPedido = {
  tipo: "pix_expirado" | "pagamento_recusado" | "cancelado_pela_loja" | string;
  motivo: string | null;
};

export type StudioOrderDetail = {
  order: StudioOrder & {
    vertical?: string;
    updated_at: string;
    company_id?: string;
    // 26/09/2026 (A1): pagamento do pedido da vitrine, vindo fresco de
    // digital_orders (bloco "Pagamento" do detalhe). Só em source='digital'.
    payment_proof_url?: string | null;
    payment_proof_uploaded_at?: string | null;
    total?: number | null;
    order_number?: string | number | null;
    confirmed_at?: string | null;
    cancelled_at?: string | null;
    // 28/09/2026 (LJ-32/LJ-34 do QA pós-deploy): CPF/CNPJ da nota,
    // entrega/retirada, frete, desconto do Pix e o motivo do Pix vencido
    // não cancelado — aura-backend, services/pagamentoDoPedidoStudio.js
    // (camposDeEntregaENota). Ausentes em backend antigo.
    customer_cpf_cnpj?: string | null;
    request_nfce?: boolean;
    delivery_type?: "pickup" | "delivery" | "courier" | null;
    delivery_address?: string | null;
    address_neighborhood?: string | null;
    address_city?: string | null;
    retirada_endereco?: string | null;
    courier_name?: string | null;
    courier_plate?: string | null;
    courier_a_informar?: boolean;
    shipping_fee?: number | null;
    pix_discount?: number | null;
    pix_cancelamento?: { vencido: boolean; motivo: string | null } | null;
    // QA final 28/09/2026 (LJ-33): quem cancelou e o motivo que a lojista
    // escreveu (aura-backend, services/cancelamentoDoPedido). null quando
    // não cancelado; ausente em backend antigo.
    cancelamento?: CancelamentoDoPedido | null;
  };
  items: StudioOrderItem[];
  approvals: StudioApproval[];
};

// ─── F5 Approval ──────────────────────────────────────────────────────────────────────────────
export type StudioApprovalStatus = "pending" | "approved" | "changes_requested" | "expired";

export type StudioApproval = {
  id: string;
  token: string;
  status: StudioApprovalStatus;
  mockup_url: string | null;
  message_text: string | null;
  customer_phone: string | null;
  expires_at: string;
  responded_at: string | null;
  response_note: string | null;
  created_at: string;
};

export type StudioApprovalCreated = StudioApproval & {
  approval_url: string;
  wa_me_link: string | null;
};

export type StudioApprovalRevision = {
  revision_number: number;
  mockup_url: string | null;
  note: string | null;
  created_by_type: "shop" | "customer";
  created_at: string;
};

export type PublicApproval = {
  token: string;
  mockup_url: string;
  status: StudioApprovalStatus;
  response_note: string | null;
  responded_at: string | null;
  expires_at: string;
  shop: { name: string };
  order: {
    id: string;
    /** Fase 4: o número que a cliente conhece ("#00123"). */
    numero?: string | null;
    customer_name: string;
    total_amount: number;
    /** 26/11/2026 (QA Personalizados): opcionais; ausentes no backend de antes. */
    discount?: number | null;
    /** Total no Pix (já com o desconto do Pix). */
    pix_total?: number | null;
    /** Sinal combinado (valor). */
    deposit_amount?: number | null;
    items: Array<{
      product_id?: string | null;
      product_name: string;
      product_image?: string | null;
      quantity: number;
      unit_price: number;
      customization: any;
    }>;
  };
  revisions: StudioApprovalRevision[];
  // Fase 4 da vitrine Studio (25/09/2026) — ausentes no backend de antes.
  marca?: MarcaDaLoja | null;
  /**
   * Revisões inclusas na política da loja, já pedidas e o preço da extra.
   * `ilimitadas` (26/09/2026, achado A3): a loja em 0 ou sem limite — aí
   * `inclusas` vem null e `valor_extra` 0. Ausente no backend de antes.
   */
  revisoes?: { inclusas: number | null; usadas: number; valor_extra: number; ilimitadas?: boolean };
  prazo_dias_uteis?: number | null;
  /** Token do acompanhamento do pedido (o mesmo da confirmação). */
  acompanhar_token?: string | null;
};

// ─── Nivel 1 (25/05) — Settings + Metrics + SLA ──────────────
export type StudioSettings = {
  default_sla_days?: number;
  production_capacity_per_day?: number;
  approval_wa_phone?: string;
  approval_template_message?: string;
  ncm_defaults?: Record<string, string>;
  marketplace_handling_days?: number;
  max_revisions_included?: number;
  extra_revision_price?: number;
  revision_policy_text?: string;
  // Camada 1 P1: gate de produção opt-in
  require_deposit_for_production?: boolean;
  // Serviço de arte (29/09/2026): o padrão da loja para "ajustar a arte da
  // cliente" e "criar do zero". Os produtos com
  // `customization_config.art_service_use_store_default` seguem este valor.
  art_service_defaults?: { adjust_price: number; design_price: number } | null;
  [key: string]: any;
};

export type StudioMetrics = {
  em_producao: number;
  aguardando_arte: number;
  aprovados: number;
  ready_total: number;
  prontos_hoje: number;
  vendas_periodo: number;
  pedidos_periodo: number;
  revenue_today: number;
  revenue_7d: number;
  orders_7d: number;
  orders_today: number;
  delivered_7d: number;
  overdue_count: number;
  total_orders: number;
  margem_media_pct: number | null;
  tempo_medio_dias: number | null;
  period_days: number;
  computed_at: string;
};

export type StudioSlaEstimate = {
  sla_base_days: number;
  queue_qty: number;
  capacity_per_day: number;
  queue_added_days: number;
  total_estimate_days: number;
  requested_products: number;
};

// ─── Painel (26/05) — Home dashboard ──────────────────────────
export type PainelKpi = {
  value: number;
  delta_pct: number | null;
  sub_label: string | null;
};

export type PainelLucroLiquidoKpi = {
  value: number;
  receita_mes: number;
  despesa_mes: number;
  margem_pct: number | null;
  delta_pct: number | null;
};

export type PainelSeriePoint = {
  label: string;
  value: number;
  is_today?: boolean;
};

export type PainelTopProduto = {
  product_id: string | null;
  name: string;
  /** 19/08/2026 (QA) — thumb no Top 5 (nome truncado não identificava nada) */
  image_url?: string | null;
  revenue: number;
  qty: number;
};

export type PainelFunilStage = {
  count: number;
  pct: number;
};

export type PainelData = {
  period_days: number;
  computed_at: string;
  kpis: {
    vendas_dia: PainelKpi;
    ticket_medio: PainelKpi;
    lucro_liquido_mes: PainelLucroLiquidoKpi;
  };
  faturamento_serie: PainelSeriePoint[];
  faturamento_total: number;
  top_produtos: PainelTopProduto[];
  /**
   * "Precisa de você" (04/09/2026): o que está esperando a lojista AGORA,
   * independentemente do período. Faixa fina acima dos KPIs — o painel de
   * métricas fica, mas a ação urgente não se esconde atrás do gráfico.
   */
  precisa_de_voce?: {
    artes_aguardando_cliente: number;
    pedidos_nao_pagos: number;
    orcamentos_novos: number;
  };
  funil_aprovacao: {
    pendentes: PainelFunilStage;
    aprovados: PainelFunilStage;
    alteracoes: PainelFunilStage;
    expirados: PainelFunilStage;
    total_enviados: number;
    aprovacao_primeira_pct: number | null;
    tempo_medio_resposta_min: number | null;
  };
};

// ─── Marketplaces S-1 (25/05) — Listing Preview ──────────────
export type MarketplacePlatform = "mercado_livre" | "shopee";

export type MarketplaceListingPreview = {
  platform: MarketplacePlatform;
  product_id: string;
  product_name: string;
  handling_time_days: number;
  payload: Record<string, any>;
  core_adapter_status: "pending" | "ready";
  note: string;
};

// ─── Marketplaces OAuth Core (25/05) — Conexões ────────────
export type MarketplaceConnection = {
  id: string;
  platform: MarketplacePlatform;
  store_id: string | null;
  store_name: string | null;
  status: "ativo" | "revogado" | "expirado";
  scope: string | null;
  token_expires: string | null;
  created_at: string;
  updated_at: string;
  token_state: "fresh" | "expiring" | "expired" | null;
};

export type MarketplaceConnectionsResponse = {
  connections: MarketplaceConnection[];
  by_platform: Record<MarketplacePlatform, MarketplaceConnection | null>;
  supported_platforms: MarketplacePlatform[];
};

export type MarketplaceAuthUrlResponse = {
  auth_url: string;
  state: string;
  platform: MarketplacePlatform;
};

export type MarketplaceAuthorizeResponse = {
  ok: true;
  platform: MarketplacePlatform;
  connection: {
    id: string;
    store_id: string | null;
    store_name: string | null;
    status: string;
    scope: string | null;
    token_expires: string | null;
  };
};

// ─── Marketplaces S-2 (25/05) — Marketplace Orders ───────────
export type MarketplaceOrderStudio = {
  id: string;
  platform: MarketplacePlatform;
  external_id: string;
  status: string;
  customer_name: string | null;
  customer_doc: string | null;
  shipping_address: any | null;
  items: Array<{
    product_id?: string;
    product_name?: string;
    quantity: number;
    unit_price: number;
    [key: string]: any;
  }>;
  subtotal: number;
  total: number;
  marketplace_fee: number | null;
  tracking_code: string | null;
  customization_collected_at: string | null;
  customization_data: Record<string, any> | null;
  created_at: string;
  updated_at: string;
};

export type MarketplaceOrdersListResponse = {
  orders: MarketplaceOrderStudio[];
  count: number;
  pending_only: boolean;
  platform: MarketplacePlatform | null;
};

export type CollectMarketplaceCustomizationResponse = {
  ok: true;
  order_id: string;
  customization_collected_at: string;
  customization_data: Record<string, any>;
  next_step: "pending_art";
  message: string;
};

// ─── Camada 1 (30/05/2026) — Orçamento, Precificação, Pagamentos ──────────────
export type StudioQuoteStatus =
  | "draft" | "sent" | "accepted" | "rejected" | "expired" | "converted"
  // 28/09/2026 (migration 360): a loja encerrou sem venda ("Fechar").
  | "closed";

export type StudioQuoteItem = {
  id?: string;
  product_id: string | null;
  description: string;
  quantity: number;
  unit_price: number;
  unit_cost?: number | null;
  pricing_meta?: any | null;
  customization?: any | null;
  sort_order?: number;
  /** Modelo de mockup só deste orçamento (backend 364). null = herda do
   *  produto; "sem-mockup" = tirado só aqui. Ausente no backend de antes. */
  visual_template_key?: string | null;
};

/** "Mais usados" e "Recentes" do catálogo do orçamento, por CNPJ (backend 364). */
export type ProdutoFrequenteDoOrcamento = { product_id: string; usos: number; ultima_vez: string | null };
export type ProdutosFrequentesDoOrcamento = {
  days: number;
  mais_usados: ProdutoFrequenteDoOrcamento[];
  recentes: ProdutoFrequenteDoOrcamento[];
};

export type StudioQuote = {
  id: string;
  company_id: string;
  customer_id?: string | null;
  customer_name: string | null;
  customer_phone: string | null;
  status: StudioQuoteStatus;
  token?: string | null;
  subtotal: number;
  discount: number;
  total: number;
  estimated_cost: number | null;
  validity_days: number;
  expires_at: string | null;
  sent_at: string | null;
  /** Primeira abertura do link publico pelo cliente (migration 292). */
  viewed_at?: string | null;
  responded_at: string | null;
  response_note?: string | null;
  order_id: string | null;
  deposit_pct: number | null;
  deposit_amount: number | null;
  notes?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at?: string;
  // ── Orçamento em vídeo 3D (28/09/2026, migration 360). Ausentes no
  // backend de antes. `tem_video` vem na lista; o detalhe traz as colunas.
  condicoes?: CondicoesDoOrcamentoApi | null;
  tem_video?: boolean;
  video_key?: string | null;
  video_content_type?: string | null;
  video_bytes?: number | null;
  video_expira_em?: string | null;
  canal_envio?: CanalDeEnvioDoOrcamento | null;
  // ── "Cliente pediu ajuste" (28/09/2026, migration 362). Ausentes no
  // backend de antes. `versao` é a versão que o cliente recebeu (1, 2...);
  // `ajuste_pedido_em` acende o selo até o reenvio.
  versao?: number | null;
  ajuste_pedido_em?: string | null;
};

/** Pedido de ajuste registrado pela lojista (interno, nada vai ao cliente). */
export type AjusteDoOrcamento = {
  id: string;
  texto: string;
  /** A versão do orçamento que o cliente tinha visto. */
  versao: number;
  created_at: string;
};

export type CondicoesDoOrcamentoApi = {
  pix_desconto_pct: number | null;
  parcelas: number | null;
  prazo_dias_uteis: number | null;
  observacao: string | null;
};

/** "conversa" só o servidor grava: saiu pela conversa do WhatsApp na Aura. */
export type CanalDeEnvioDoOrcamento = "compartilhar" | "whatsapp" | "baixar" | "copiar" | "conversa";

export type VideoDoOrcamento = {
  content_type: string;
  bytes: number | null;
  formato: string | null;
  gerado_em: string | null;
  expira_em: string | null;
};

export type StudioQuoteDetail = {
  quote: StudioQuote;
  items: StudioQuoteItem[];
  /** Histórico de ajustes, do mais novo ao mais antigo (362). */
  ajustes?: AjusteDoOrcamento[];
};

export type StudioQuoteCreated = StudioQuote & {
  quote_url: string;
  wa_me_link: string | null;
};

export type PublicQuote = {
  token: string;
  status: StudioQuoteStatus;
  expires_at: string;
  // 22/09/2026 (Matcon M1, docs/CONTRACT_MATCON.md §M1 "GET /orcamento/:token"):
  // o mesmo endpoint devolve orçamentos do Matcon com `kind: "matcon"`.
  // Opcional — AUSENTE = Studio, comportamento de hoje. Ver app/orcamento/
  // [token].tsx para o que muda por kind.
  kind?: "studio" | "matcon";
  // 19/08/2026 — marca do lojista (digital_channel_config) no orçamento público
  shop: {
    name: string;
    logo_url?: string | null;
    primary_color?: string | null;
    secondary_color?: string | null;
    whatsapp?: string | null;
    instagram?: string | null;
  };
  customer_name: string | null;
  subtotal: number;
  discount: number;
  total: number;
  items: Array<{
    description: string;
    quantity: number;
    unit_price: number;
    customization: any;
    // 25/11/2026: campos da personalização do produto (rótulo de cada id).
    // Opcional — ausente no backend antigo e null em item livre.
    customization_fields?: Array<{ id: string; label?: string | null; type?: string | null }> | null;
    // 22/09/2026 (Matcon M1): unidade de venda do item ("m²", "sc"...).
    // Opcional — ausente/null em orçamento do Studio, que não tem unidade.
    unit?: string | null;
  }>;
  deposit_pct?: number | null;
  deposit_amount?: number | null;
};

export type PricingBreakdown = {
  unit_price: number;
  breakdown: {
    base_cost: number;
    labor: number;
    setup: number;
    tier_multiplier: number;
    margin_pct: number | null;
    urgency: number;
  };
};

export type StudioPricingTier = {
  min_qty: number;
  max_qty: number | null;
  unit_multiplier?: number;
  unit_price?: number;
  /**
   * Prazo por faixa (04/09/2026): dias úteis que a lojista leva para
   * produzir esta tiragem. Cinquenta canecas não ficam prontas no prazo
   * de uma. Sem o campo, a cotação do lote diz "a loja informa".
   */
  lead_days?: number | null;
};

export type StudioPricingRule = {
  id?: string;
  company_id?: string;
  product_id: string | null;
  setup_fee: number;
  labor_cost: number;
  default_margin_pct: number | null;
  urgency_pct: number;
  qty_tiers: StudioPricingTier[] | null;
  is_active?: boolean;
  created_at?: string;
  updated_at?: string;
};

export type StudioPaymentKind = "deposit" | "balance" | "full";
export type StudioPaymentStatus = "pending" | "paid" | "cancelled";

export type StudioPayment = {
  id: string;
  company_id: string;
  order_id: string;
  kind: StudioPaymentKind;
  amount: number;
  status: StudioPaymentStatus;
  method: "pix" | "card" | "cash" | "other" | null;
  asaas_charge_id: string | null;
  due_at: string | null;
  paid_at: string | null;
  created_at: string;
  updated_at?: string;
};

// ─── Product Categories (#4, 05/06/2026) ──────────────────────
export type ProductCategory = {
  id: string;
  name: string;
  color: string | null;
  sort_order: number;
  type: string;
  product_count: number;
};

// ════════════════════════════════════════════════════════
// API
// ════════════════════════════════════════════════════════
const base = (cid: string) => "/companies/" + cid + "/studio";
const mkt  = (cid: string) => "/companies/" + cid + "/marketplaces";

export const studioApi = {
  // ── F0/F1 ──
  health: (cid: string) =>
    request<StudioHealth>(base(cid) + "/health", { method: "GET", retry: 1, timeout: 8000 }),
  getCustomizationConfig: (cid: string, pid: string) =>
    request<CustomizationConfigResponse>(base(cid) + "/products/" + pid + "/customization-config", { method: "GET", retry: 1, timeout: 8000 }),
  saveCustomizationConfig: (cid: string, pid: string, cfg: CustomizationConfig) =>
    request<CustomizationConfigResponse>(base(cid) + "/products/" + pid + "/customization-config", { method: "PUT", body: cfg, retry: 0, timeout: 10000 }),
  togglePersonalizable: (cid: string, pid: string, enabled: boolean) =>
    request<{ id: string; is_personalizable: boolean }>(base(cid) + "/products/" + pid + "/personalize", { method: "POST", body: { enabled }, retry: 0, timeout: 5000 }),

  suggestTemplates: (cid: string, pid: string) =>
    request<{
      suggestions: Array<{ template_id: string; reason: string; score: number }>;
      fallback?: boolean;
      ai_powered?: boolean;
      message?: string;
    }>(
      base(cid) + "/products/" + pid + "/suggest-templates",
      { method: "POST", retry: 0, timeout: 20000 }
    ),

  // ── Nivel 1: Settings ───────────────────────────────────────────
  getSettings: (cid: string) =>
    request<{ settings: StudioSettings }>(base(cid) + "/settings", { method: "GET", retry: 1, timeout: 5000 }),
  saveSettings: (cid: string, patch: Partial<StudioSettings>) =>
    request<{ settings: StudioSettings }>(base(cid) + "/settings", { method: "PATCH", body: patch, retry: 0, timeout: 8000 }),

  // ── Nivel 1: Metrics + SLA ────────────────────────────────────────────
  getMetrics: (cid: string, days = 7) =>
    request<StudioMetrics>(base(cid) + "/metrics?days=" + days, { method: "GET", retry: 1, timeout: 8000 }),
  getSlaEstimate: (cid: string, productIds?: string[]) => {
    const qs = productIds && productIds.length ? "?products=" + productIds.join(",") : "";
    return request<StudioSlaEstimate>(base(cid) + "/sla/estimate" + qs, { method: "GET", retry: 1, timeout: 5000 });
  },

  getPainel: (cid: string, days = 7) =>
    request<PainelData>(base(cid) + "/painel?days=" + days, { method: "GET", retry: 1, timeout: 10000 }),

  // ── Marketplaces S-1 ──
  getMarketplaceListingPreview: (cid: string, pid: string, platform: MarketplacePlatform = "mercado_livre") =>
    request<MarketplaceListingPreview>(
      base(cid) + "/marketplace-listings/preview/" + pid + "?platform=" + platform,
      { method: "GET", retry: 1, timeout: 8000 }
    ),
  saveMarketplaceHandlingDays: (cid: string, days: number) =>
    request<{ marketplace_handling_days: number; settings: StudioSettings }>(
      base(cid) + "/marketplace-settings",
      { method: "PATCH", body: { marketplace_handling_days: days }, retry: 0, timeout: 5000 }
    ),

  // ── Marketplaces OAuth Core ──
  listMarketplaceConnections: (cid: string) =>
    request<MarketplaceConnectionsResponse>(mkt(cid) + "/connections", { method: "GET", retry: 1, timeout: 8000 }),
  getMarketplaceAuthUrl: (cid: string, platform: MarketplacePlatform) =>
    request<MarketplaceAuthUrlResponse>(mkt(cid) + "/" + platform + "/auth-url", { method: "GET", retry: 0, timeout: 8000 }),
  authorizeMarketplace: (cid: string, platform: MarketplacePlatform, body: { code: string; shop_id?: string }) =>
    request<MarketplaceAuthorizeResponse>(mkt(cid) + "/" + platform + "/authorize", { method: "POST", body, retry: 0, timeout: 15000 }),
  refreshMarketplaceConnection: (cid: string, platform: MarketplacePlatform) =>
    request<{ ok: true; token_expires: string | null }>(mkt(cid) + "/" + platform + "/refresh", { method: "POST", retry: 0, timeout: 10000 }),
  revokeMarketplaceConnection: (cid: string, platform: MarketplacePlatform) =>
    request<{ ok: true; message: string }>(mkt(cid) + "/" + platform + "/revoke", { method: "POST", retry: 0, timeout: 8000 }),

  // ── Marketplaces S-2 ──
  listMarketplaceOrders: (cid: string, opts?: { pending_only?: boolean; platform?: MarketplacePlatform; limit?: number }) => {
    const qs = new URLSearchParams();
    if (opts?.pending_only !== undefined) qs.set("pending_only", String(opts.pending_only));
    if (opts?.platform) qs.set("platform", opts.platform);
    if (opts?.limit) qs.set("limit", String(opts.limit));
    const suffix = qs.toString() ? "?" + qs.toString() : "";
    return request<MarketplaceOrdersListResponse>(base(cid) + "/marketplace-orders" + suffix, { method: "GET", retry: 1, timeout: 8000 });
  },
  collectMarketplaceCustomization: (cid: string, oid: string, customization: Record<string, any>) =>
    request<CollectMarketplaceCustomizationResponse>(
      base(cid) + "/marketplace-orders/" + oid + "/customization",
      { method: "PATCH", body: { customization }, retry: 0, timeout: 8000 }
    ),
  stubCreateMarketplaceOrder: (cid: string, body: {
    platform: MarketplacePlatform; external_id?: string; customer_name?: string; customer_doc?: string;
    items: Array<{ product_id?: string; product_name?: string; quantity: number; unit_price: number }>;
    total?: number; connection_id?: string;
  }) =>
    request<{ order: MarketplaceOrderStudio; stub: true }>(
      base(cid) + "/marketplace-orders/_stub_create",
      { method: "POST", body, retry: 0, timeout: 10000 }
    ),

  // ── F2 Gallery ──
  listCategories: (cid: string) =>
    request<{ categories: TemplateCategory[] }>(base(cid) + "/gallery/categories", { method: "GET", retry: 1, timeout: 8000 }),
  createCategory: (cid: string, body: Partial<TemplateCategory>) =>
    request<TemplateCategory>(base(cid) + "/gallery/categories", { method: "POST", body, retry: 0, timeout: 8000 }),
  updateCategory: (cid: string, catId: string, body: Partial<TemplateCategory>) =>
    request<TemplateCategory>(base(cid) + "/gallery/categories/" + catId, { method: "PATCH", body, retry: 0, timeout: 8000 }),
  deleteCategory: (cid: string, catId: string) =>
    request<{ deleted: true; id: string }>(base(cid) + "/gallery/categories/" + catId, { method: "DELETE", retry: 0, timeout: 8000 }),
  listTemplates: (cid: string, q?: { category_id?: string; tag?: string; limit?: number }) => {
    const qs = new URLSearchParams();
    if (q?.category_id) qs.set("category_id", q.category_id);
    if (q?.tag)         qs.set("tag", q.tag);
    if (q?.limit)       qs.set("limit", String(q.limit));
    const suffix = qs.toString() ? "?" + qs.toString() : "";
    return request<{ templates: Template[] }>(base(cid) + "/gallery/templates" + suffix, { method: "GET", retry: 1, timeout: 8000 });
  },
  createTemplate: (cid: string, body: { category_id?: string | null; name: string; description?: string | null; image_url: string; thumb_url?: string | null; tags?: string[] }) =>
    request<Template>(base(cid) + "/gallery/templates", { method: "POST", body, retry: 0, timeout: 10000 }),
  updateTemplate: (cid: string, tplId: string, body: Partial<Template>) =>
    request<Template>(base(cid) + "/gallery/templates/" + tplId, { method: "PATCH", body, retry: 0, timeout: 8000 }),
  deleteTemplate: (cid: string, tplId: string) =>
    request<{ deleted: true; id: string }>(base(cid) + "/gallery/templates/" + tplId, { method: "DELETE", retry: 0, timeout: 8000 }),
  templatesByProduct: (cid: string, pid: string) =>
    request<{ templates: Template[] }>(base(cid) + "/gallery/by-product/" + pid, { method: "GET", retry: 1, timeout: 8000 }),
  linkTemplate: (cid: string, pid: string, templateId: string, sortOrder = 0) =>
    request<any>(base(cid) + "/gallery/products/" + pid + "/templates", { method: "POST", body: { template_id: templateId, sort_order: sortOrder }, retry: 0, timeout: 5000 }),
  unlinkTemplate: (cid: string, pid: string, templateId: string) =>
    request<{ unlinked: true }>(base(cid) + "/gallery/products/" + pid + "/templates/" + templateId, { method: "DELETE", retry: 0, timeout: 5000 }),

  // ── F3 Inputs + Compositions ──
  listInputs: (cid: string) =>
    request<{ inputs: StudioInput[] }>(base(cid) + "/inputs", { method: "GET", retry: 1, timeout: 8000 }),
  listLowStock: (cid: string) =>
    request<{ inputs: StudioInput[]; count: number }>(base(cid) + "/inputs/low-stock", { method: "GET", retry: 1, timeout: 5000 }),
  createInput: (cid: string, body: Partial<StudioInput>) =>
    request<StudioInput>(base(cid) + "/inputs", { method: "POST", body, retry: 0, timeout: 8000 }),
  updateInput: (cid: string, iid: string, body: Partial<StudioInput>) =>
    request<StudioInput>(base(cid) + "/inputs/" + iid, { method: "PATCH", body, retry: 0, timeout: 8000 }),
  deleteInput: (cid: string, iid: string) =>
    request<{ deleted: true; id: string }>(base(cid) + "/inputs/" + iid, { method: "DELETE", retry: 0, timeout: 5000 }),
  getComposition: (cid: string, pid: string) =>
    request<CompositionResponse>(base(cid) + "/compositions/by-product/" + pid, { method: "GET", retry: 1, timeout: 8000 }),
  saveComposition: (cid: string, pid: string, body: { notes?: string; items: CompositionItem[] }) =>
    request<{ composition_id: string; item_count: number; summary: any }>(
      base(cid) + "/compositions/by-product/" + pid,
      { method: "PUT", body, retry: 0, timeout: 10000 }
    ),
  listCompositionsSummary: (cid: string) =>
    request<{ compositions: CompositionSummary[]; count: number }>(base(cid) + "/compositions/summary", { method: "GET", retry: 1, timeout: 8000 }),

  // ── F4 KDS Orders ──
  listOrders: (cid: string, q?: { status?: StudioProductionStatus; days?: number; limit?: number; withBalance?: boolean }) => {
    const qs = new URLSearchParams();
    if (q?.status) qs.set("status", q.status);
    if (q?.days)   qs.set("days", String(q.days));
    if (q?.limit)  qs.set("limit", String(q.limit));
    // Aba "A receber": só encomendas com saldo em aberto.
    if (q?.withBalance) qs.set("with_balance", "true");
    const suffix = qs.toString() ? "?" + qs.toString() : "";
    return request<{ orders: StudioOrder[] }>(base(cid) + "/orders" + suffix, { method: "GET", retry: 1, timeout: 10000 });
  },
  getOrder: (cid: string, oid: string) =>
    request<StudioOrderDetail>(base(cid) + "/orders/" + oid, { method: "GET", retry: 1, timeout: 8000 }),
  // 17/11/2026 (p-176, backend#1051): a folha "Recolher a arte e o texto"
  // da Fila do Negócio. O GET traz os itens com os campos do produto; o
  // POST grava a arte e o texto de cada item e, com avancar, leva o pedido
  // para "Aguardando arte" numa transação só. 422 FALTA_PERSONALIZACAO
  // devolve em `faltam` os itens sem nada e não grava nada.
  // retry: 0 no POST: grava dado da cliente.
  getPersonalizacaoDoPedido: (cid: string, oid: string) =>
    request<PersonalizacaoDoPedido>(base(cid) + "/orders/" + oid + "/personalizacao", { method: "GET", retry: 1, timeout: 8000 }),
  salvarPersonalizacaoDoPedido: (cid: string, oid: string, body: { itens: Array<{ id: string; customization: Record<string, any> }>; avancar?: boolean }) =>
    request<PersonalizacaoSalva>(base(cid) + "/orders/" + oid + "/personalizacao", { method: "POST", body, retry: 0, timeout: 12000 }),
  // 17/08/2026 — cobrança do saldo da encomenda. Endpoint do próprio Studio,
  // fora do gate de crediário: o mercado de personalizados não tem fiado, e
  // exigir o toggle deixaria a lojista sem como receber o que já vendeu.
  cobrarSaldo: (cid: string, oid: string) =>
    request<{
      success: boolean;
      installment_id: string;
      message: string;
      pix_copia_cola: string | null;
      phone: string | null;
      days_late: number;
    }>(base(cid) + "/orders/" + oid + "/cobrar-saldo", { method: "POST", body: {}, retry: 0, timeout: 12000 }),
  // 27/08/2026 — a OUTRA metade do cobrarSaldo: registrar que o dinheiro
  // entrou. Até aqui a encomenda tinha cobrança e não tinha quitação — a única
  // baixa do saldo era a de crediário, atrás do gate que o Studio não liga.
  //
  // `amount` omitido = baixa o saldo INTEIRO (o caso de 9 em 10 cliques).
  // Informado = pagamento parcial, e a encomenda segue em "A receber" com o
  // que falta.
  //
  // retry: 0 é obrigatório aqui — é dinheiro. Um retry automático em cima de
  // um timeout de rede (com a baixa já efetivada no servidor) lançaria o
  // recebimento duas vezes no caixa.
  registrarPagamentoSaldo: (cid: string, oid: string, body: { method: string; amount?: number }) =>
    request<{
      success: boolean;
      installment_id: string;
      paid: number;
      method: string;
      remaining: number;
      settled: boolean;
    }>(base(cid) + "/orders/" + oid + "/registrar-pagamento", { method: "POST", body, retry: 0, timeout: 12000 }),
  // P1 (30/05): force?: boolean — bypassa gate require_deposit_for_production no backend
  updateProductionStatus: (cid: string, oid: string, status: StudioProductionStatus, force?: boolean) =>
    request<{ id: string; studio_production_status: StudioProductionStatus }>(
      base(cid) + "/orders/" + oid + "/production-status",
      { method: "PATCH", body: force ? { status, force: true } : { status }, retry: 0, timeout: 5000 }
    ),

  // ── F5 Approval (autenticado) ──
  requestApproval: (cid: string, oid: string, body: { mockup_url: string; customer_phone?: string; custom_message?: string; expires_in_days?: number }) =>
    request<StudioApprovalCreated>(base(cid) + "/orders/" + oid + "/approval", { method: "POST", body, retry: 0, timeout: 10000 }),
  listApprovals: (cid: string, oid: string) =>
    request<{ approvals: Array<StudioApproval & { revisions: StudioApprovalRevision[] }> }>(
      base(cid) + "/orders/" + oid + "/approval", { method: "GET", retry: 1, timeout: 8000 }
    ),
  cancelApproval: (cid: string, approvalId: string) =>
    request<{ cancelled: true }>(base(cid) + "/approval/" + approvalId + "/cancel", { method: "POST", retry: 0, timeout: 5000 }),

  // ── F5 Approval pública (sem auth) ──
  // K3 — acompanhamento público da encomenda. skipAuth: quem abre é o
  // cliente final, que não tem conta. O token é a credencial.
  getPublicTrack: (token: string) =>
    request<PublicTrack>("/acompanhar/" + token, { method: "GET", retry: 1, timeout: 8000, skipAuth: true } as any),
  getPublicApproval: (token: string) =>
    request<PublicApproval>("/aprovacao/" + token, { method: "GET", retry: 1, timeout: 8000, skipAuth: true } as any),
  respondPublicApproval: (token: string, body: { action: "approve" | "request_changes"; note?: string; referencia_url?: string }) =>
    request<{ ok: true; action: string; new_status: StudioApprovalStatus; message: string }>(
      "/aprovacao/" + token + "/respond",
      { method: "POST", body, retry: 0, timeout: 10000, skipAuth: true } as any
    ),

  // ── Camada 1 — Orçamentos (Fase A) ─────────────────────────────────────────
  listQuotes: (cid: string, q?: { status?: StudioQuoteStatus; days?: number; limit?: number }) => {
    const qs = new URLSearchParams();
    if (q?.status) qs.set("status", q.status);
    if (q?.days)   qs.set("days", String(q.days));
    if (q?.limit)  qs.set("limit", String(q.limit));
    const suffix = qs.toString() ? "?" + qs.toString() : "";
    return request<{ quotes: StudioQuote[] }>(base(cid) + "/quotes" + suffix, { method: "GET", retry: 1, timeout: 8000 });
  },
  createQuote: (cid: string, body: { customer_id?: string | null; customer_name?: string; customer_phone?: string; items: StudioQuoteItem[]; discount?: number; validity_days?: number; deposit_pct?: number | null; deposit_amount?: number | null; notes?: string }) =>
    request<StudioQuote>(base(cid) + "/quotes", { method: "POST", body, retry: 0, timeout: 10000 }),
  getQuote: (cid: string, qid: string) =>
    request<StudioQuoteDetail>(base(cid) + "/quotes/" + qid, { method: "GET", retry: 1, timeout: 8000 }),
  updateQuote: (cid: string, qid: string, body: Partial<{ customer_name: string; customer_phone: string; items: StudioQuoteItem[]; discount: number; validity_days: number; deposit_pct: number | null; deposit_amount: number | null; notes: string }>) =>
    request<StudioQuote>(base(cid) + "/quotes/" + qid, { method: "PATCH", body, retry: 0, timeout: 10000 }),
  produtosFrequentesDoOrcamento: (cid: string, q?: { days?: number; limit?: number }) =>
    request<ProdutosFrequentesDoOrcamento>(
      base(cid) + "/quotes/produtos-frequentes?days=" + (q?.days ?? 90) + "&limit=" + (q?.limit ?? 8),
      { method: "GET", retry: 1, timeout: 8000 },
    ),
  deleteQuote: (cid: string, qid: string) =>
    request<{ deleted: true; id: string }>(base(cid) + "/quotes/" + qid, { method: "DELETE", retry: 0, timeout: 5000 }),
  sendQuote: (cid: string, qid: string) =>
    request<StudioQuoteCreated>(base(cid) + "/quotes/" + qid + "/send", { method: "POST", retry: 0, timeout: 10000 }),
  convertQuote: (cid: string, qid: string) =>
    request<{ order_id: string; quote: StudioQuote }>(base(cid) + "/quotes/" + qid + "/convert", { method: "POST", retry: 0, timeout: 10000 }),

  // ── Orçamento em vídeo 3D pelo WhatsApp (28/09/2026, migration 360) ───────
  // Sem página pública e sem token: o envio é no WhatsApp da lojista.
  salvarCondicoesDoOrcamento: (cid: string, qid: string, body: CondicoesDoOrcamentoApi & { deposit_pct?: number | null; validity_days?: number | null }) =>
    request<{ quote: StudioQuote; valores: any }>(base(cid) + "/quotes/" + qid + "/condicoes", { method: "PUT", body, retry: 0, timeout: 10000 }),
  manterVideoDoOrcamento: (cid: string, qid: string) =>
    request<{ video: VideoDoOrcamento }>(base(cid) + "/quotes/" + qid + "/video/manter", { method: "POST", retry: 0, timeout: 10000 }),
  marcarOrcamentoEnviado: (cid: string, qid: string, canal: CanalDeEnvioDoOrcamento) =>
    request<{ quote: StudioQuote }>(base(cid) + "/quotes/" + qid + "/marcar-enviado", { method: "POST", body: { canal }, retry: 0, timeout: 10000 }),
  fecharOrcamento: (cid: string, qid: string, motivo?: string) =>
    request<{ quote: StudioQuote }>(base(cid) + "/quotes/" + qid + "/fechar", { method: "POST", body: motivo ? { motivo } : {}, retry: 0, timeout: 10000 }),
  registrarAjusteDoOrcamento: (cid: string, qid: string, texto: string) =>
    request<{ quote: StudioQuote; ajuste: AjusteDoOrcamento }>(base(cid) + "/quotes/" + qid + "/ajuste", { method: "POST", body: { texto }, retry: 0, timeout: 10000 }),
  /** Renova a validade do orçamento enviado/vencido (PATCH /quotes/:qid/validade; validity_days = dias a partir de hoje). */
  renovarOrcamento: (cid: string, qid: string, validityDays: number) =>
    request<{ quote: StudioQuote }>(base(cid) + "/quotes/" + qid + "/validade", { method: "PATCH", body: { validity_days: validityDays }, retry: 0, timeout: 10000 }),
  aprovarOrcamento: (cid: string, qid: string) =>
    request<{ order_id: string; quote: StudioQuote }>(base(cid) + "/quotes/" + qid + "/aprovar", { method: "POST", retry: 0, timeout: 15000 }),

  // ── Camada 1 — Aceite público do orçamento (Fase A, sem auth) ────────────────
  getPublicQuote: (token: string) =>
    request<PublicQuote>("/orcamento/" + token, { method: "GET", retry: 1, timeout: 8000, skipAuth: true } as any),
  respondPublicQuote: (token: string, body: { action: "accept" | "reject"; note?: string }) =>
    request<{ ok: true; action: string; new_status: StudioQuoteStatus; message: string }>(
      "/orcamento/" + token + "/respond",
      { method: "POST", body, retry: 0, timeout: 10000, skipAuth: true } as any
    ),

  // ── Camada 1 — Motor de Precificação (Fase B) ──────────────────────────────
  listPricingRules: (cid: string) =>
    request<{ rules: StudioPricingRule[] }>(base(cid) + "/pricing/rules", { method: "GET", retry: 1, timeout: 8000 }),
  savePricingRule: (cid: string, productId: string | "global", rule: Partial<StudioPricingRule>) =>
    request<StudioPricingRule>(base(cid) + "/pricing/rules/" + productId, { method: "PUT", body: rule, retry: 0, timeout: 8000 }),
  // 19/08/2026 (QA) — a UI de excluir regra só apagava do estado local:
  // o card sumia e a regra seguia sendo aplicada nos orçamentos.
  deletePricingRule: (cid: string, productId: string | "global") =>
    request<{ deleted: true; product_id: string | null }>(base(cid) + "/pricing/rules/" + productId, { method: "DELETE", retry: 0, timeout: 8000 }),
  calculateQuoteLine: (cid: string, body: { product_id?: string | null; quantity: number; urgency?: boolean; overrides?: Partial<{ unit_price: number; unit_cost: number }> }) =>
    request<PricingBreakdown>(base(cid) + "/pricing/quote-line", { method: "POST", body, retry: 0, timeout: 8000 }),

  // ── Camada 1 — Pagamentos / Sinal (Fase C) ──────────────────────────────────
  listOrderPayments: (cid: string, oid: string) =>
    request<{ payments: StudioPayment[] }>(base(cid) + "/orders/" + oid + "/payments", { method: "GET", retry: 1, timeout: 8000 }),
  createOrderPayment: (cid: string, oid: string, body: { kind: StudioPaymentKind; amount: number; due_at?: string | null; method?: StudioPayment["method"] }) =>
    request<StudioPayment>(base(cid) + "/orders/" + oid + "/payments", { method: "POST", body, retry: 0, timeout: 8000 }),
  // p-185: `forma` (pix | dinheiro | cartao = crédito | debito) e a
  // Idempotency-Key no cabeçalho, a MESMA em toda nova tentativa do mesmo
  // marco. No pedido de orçamento a resposta traz lancamento/taxa/
  // falta_receber (ou ja_pago no replay); erros com `code` em e.data.code.
  markPaymentPaid: (
    cid: string,
    pid: string,
    body?: { method?: StudioPayment["method"]; forma?: "pix" | "dinheiro" | "cartao" | "debito" },
    opts?: { idempotencyKey?: string },
  ) =>
    request<{
      ok: true; payment: StudioPayment; deposit_released: boolean;
      lancamento?: "sinal" | "saldo"; taxa?: number; falta_receber?: number | null; ja_pago?: boolean;
    }>(
      base(cid) + "/payments/" + pid + "/mark-paid",
      {
        method: "POST", body: body || {}, retry: 0, timeout: 8000,
        ...(opts?.idempotencyKey ? { headers: { "Idempotency-Key": opts.idempotencyKey } } : {}),
      }
    ),
  createChargeLink: (cid: string, pid: string) =>
    request<{ ok: true; payment_url: string | null; pix_code: string | null; method: string }>(
      base(cid) + "/payments/" + pid + "/charge-link",
      { method: "POST", retry: 0, timeout: 10000 }
    ),

  // ── Product Categories (#4) ──
  listProductCategories: (cid: string, type: "product" | "service" = "product") =>
    request<{ categories: ProductCategory[]; total: number; type: string }>(
      "/companies/" + cid + "/product-categories?type=" + type,
      { method: "GET", retry: 1, timeout: 8000 }
    ),
  createProductCategory: (cid: string, body: { name: string; color?: string; sort_order?: number; type?: "product" | "service" }) =>
    request<any>("/companies/" + cid + "/product-categories", { method: "POST", body, retry: 0, timeout: 8000 }),
  updateProductCategory: (cid: string, catId: string, body: { name?: string; color?: string; sort_order?: number }) =>
    request<any>("/companies/" + cid + "/product-categories/" + catId, { method: "PATCH", body, retry: 0, timeout: 8000 }),
  deleteProductCategory: (cid: string, catId: string, moveTo?: string) =>
    request<any>("/companies/" + cid + "/product-categories/" + catId + (moveTo ? "?move_to=" + encodeURIComponent(moveTo) : ""), { method: "DELETE", retry: 0, timeout: 8000 }),
};

export default studioApi;
