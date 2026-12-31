import { request } from "./api";
import type { LeadBody } from "@/utils/leadDoCadastro";
import type { OrigemDoCadastro } from "@/utils/origemDoCadastro";

export type VerticalKey = "odonto" | "barber" | "food" | "studio" | "estetica" | "pet" | "academia" | "karate_federation" | "karate_dojo";

export type LoginResponse = {
  token: string;
  // 18/11/2026: email_devolvido vem só no /auth/me de quem não confirmou e
  // cujo e-mail de confirmação voltou (utils/emailDevolvido).
  user: { id: string; name: string; email: string; role: string; is_staff?: boolean; email_verified?: boolean; email_devolvido?: { tipo: "permanente" | "temporaria"; em?: string | null } };
  company: {
    id: string;
    name: string;
    /**
     * 24/10/2026: nome fantasia e razão social separados (o `name` segue a
     * razão social primeiro). Ausentes em backend anterior: a etiqueta cai
     * em `name` (components/screens/estoque/labels/nomeDaLoja.ts).
     */
    trade_name?: string | null;
    legal_name?: string | null;
    plan: string;
    onboarding_step: string;
    module_overrides?: Record<string, boolean>;
    trial_active?: boolean;
    trial_ends_at?: string;
    /**
     * 13/10/2026 (backend#817): regra do trial (modo, data da 1ª venda, teto,
     * dias restantes). Ausente em backend anterior; leia com lerTrial()
     * (utils/trialAviso.ts), nunca recalcule as datas no cliente.
     */
    trial?: {
      mode: "fixo" | "primeira_venda";
      ends_at: string | null;
      started_by_sale_at: string | null;
      dias_restantes: number | null;
      teto_em: string | null;
      aguardando_primeira_venda: boolean;
      dias_apos_primeira_venda: number;
    } | null;
    vertical_active?: VerticalKey | null;
    // Identidade permanente da empresa (canônica). vertical_active reflete o
    // módulo ligado; as duas nascem iguais no cadastro de dojô (F11).
    vertical?: VerticalKey | null;
    member_role?: string;
    billing_status?: string | null;
    /** tq-86 (24/10/2026): datas do atraso (YYYY-MM-DD ou null). Ausentes em backend anterior. */
    billing_overdue_since?: string | null;
    billing_pause_screens_on?: string | null;
    billing_pause_caixa_on?: string | null;
    access_code_used?: boolean;
    // Track G (acesso real): federação resolvida + papel karatê. federation_id =
    // company.id (federação) ou federation_id do pai (dojô); null fora de karatê.
    federation_id?: string | null;
    karate_role?: string | null;
    // Fase 0 Dojô: id do próprio dojô (null quando a company é a federação).
    dojo_id?: string | null;
    // F11: sempre null na resposta de /auth/register. Existe no contrato para
    // o front NUNCA inferir filiação a partir de federation_id — quem preenche
    // é o ACEITE da federação, nunca o cadastro.
    karate_dojo_linked_at?: string | null;
    /**
     * 18/11/2026 (p-188): frente Personalizados ligada só nesta empresa, antes
     * da virada (utils/personalizados.ts, travaGeral). Vem só no /auth/me e
     * só quando true; ausente para todas as outras empresas.
     */
    personalizados_teste?: boolean;
    /**
     * 28/11/2026 (backend#1162): liberação do WhatsApp por loja, decidida pelo
     * servidor. Ausente em backend anterior: o app segue só pelo plano.
     */
    whatsapp_loja?: { liberado: boolean; fase: "plano" | "teste" | "bonus" | "fechado" | "encerrado" | (string & {}); teste_ate?: string | null; bonus_ate?: string | null; coexistencia?: boolean | null; pago_liberado?: boolean | null } | null;
  } | null;
  code_applied?: { type: string; plan: string; discount_pct: number; trial_days: number } | null;
};
// feat/terms-acceptance: terms_accepted e terms_version adicionados para registro de aceite
export type RegisterBody = {
  name: string;
  email: string;
  password: string;
  company_name?: string;
  phone?: string;
  cnpj?: string;
  /** 20/10/2026: conta sem CNPJ ("Não tenho CNPJ"). Só vai quando não há cnpj; o backend valida os dígitos e recusa CPF de outra conta (409 CPF_ALREADY_REGISTERED). */
  cpf?: string;
  /** 12/10/2026: regime detectado pela Receita no cadastro; o backend grava na empresa nova. */
  tax_regime?: string;
  access_code?: string;
  self_serve?: boolean;
  terms_accepted?: boolean;
  terms_version?: string;
  // ── F11 (autocadastro de dojô) ────────────────────────────
  // Lista FECHADA no backend: hoje só 'karate_dojo'. Sem este campo o
  // cadastro segue exatamente o caminho de varejo de sempre.
  vertical?: "karate_dojo";
  // Obrigatório quando vertical==='karate_dojo' (senão 400 FEDERATION_REQUIRED).
  // É DECLARAÇÃO DE INTENÇÃO — define o roteamento técnico, não filia: a
  // filiação vem do aceite da federação, depois do cadastro.
  federation_id?: string;
  /** 21/10/2026 (tq-68): token do lead das etapas (POST /auth/signup-lead); o backend liga o lead à conta. */
  lead_token?: string;
  /** Origem do cadastro (utm, referrer, ref do link). O backend sanitiza; inválida vira null e nunca bloqueia. */
  origem?: OrigemDoCadastro;
  /** 26/10/2026 (tq-69): WhatsApp da pessoa (backend#886). Celular válido ganha o handshake AURA-XXXX. */
  whatsapp?: string;
  /** Telefone da loja que veio da Receita (companies.phone). Opcional. */
  company_phone?: string;
};
export type CodeValidation = { valid: boolean; type?: string; plan?: string; discount_pct?: number; trial_days?: number; error?: string };
export type VerificationResponse = { sent?: boolean; destination?: string; expires_in?: number; already_verified?: boolean; valid?: boolean; email_verified?: boolean; phone_verified?: boolean; error?: string; reason?: string; retry_after?: number; deduped?: boolean; otp_available?: boolean; attempts_left?: number; already_used?: boolean; email_devolvido?: { tipo: "permanente" | "temporaria"; em?: string | null } };

// 26/10/2026: POST /auth/corrigir-email (Aura-backend). Usuario com o e-mail
// novo (o JWT nao carrega e-mail; nao ha token novo) + o resultado do envio
// do link novo, no mesmo formato do /auth/send-verification.
export type CorrigirEmailResponse = VerificationResponse & {
  ok?: boolean;
  user?: { id: string; name: string; email: string; role?: string; is_staff?: boolean; email_verified?: boolean };
};

export type SidebarLayoutItem = {
  key: string;
  section: string;
  hidden: boolean;
};
export type SidebarLayout = {
  version: number;
  items: SidebarLayoutItem[];
};

export type PdvSettings = {
  require_customer: boolean;
  require_seller: boolean;
  caixa_enabled: boolean;
  // 09/05/2026: toggle por funcionalidade — ligavel/desligavel em
  // Configuracoes > PDV > Politicas do Caixa.
  crediario_enabled: boolean;
  // 12/05/2026: controla se o modal de troco abre quando o pagamento
  // e em dinheiro (single ou parcela dinheiro em split-mode). Default
  // true em DEFAULT_SETTINGS — operador batuto/fila grande pode desligar.
  cash_tender_modal_enabled: boolean;
  // 06/10/2026 (vender sem estoque): loja que não controla saldo vende
  // mesmo com o produto zerado. Desligado por padrão; ligado, o saldo para
  // em zero (o backend não deixa negativo). Leitura só por
  // utils/vendaSemEstoque.lerVendaSemEstoque.
  allow_sale_without_stock?: boolean;
  // 09/10/2026 (Comandas do Caixa, migration 368): liga "Adicionar à comanda"
  // e "Fechar comanda" no Caixa. Leitura só por utils/comanda.lerComandaEnabled.
  comanda_enabled?: boolean;
  // 18/12/2026 (Perfumaria, fase 2, migration 517): "Vender kits". Ausente =
  // ligado só na frente perfumaria. Leitura só por utils/kits.lerKitsEnabled.
  kits?: boolean;
  // 30/10/2026 (Frete no Caixa): liga o atalho "Frete" no carrinho — a loja
  // cobra a entrega na própria venda. Leitura só por utils/frete.lerFreteEnabled.
  frete_enabled?: boolean;
  // 29/11/2026 (Condicional no Caixa, Aura-backend feat/condicional-enabled): interruptor
  // "Venda condicional" das Políticas do Caixa. Desligado por padrão; ligado, o Caixa ganha
  // Opções › Condicional. condicional_termos é o texto da loja no comprovante (já existia).
  // Leitura só por utils/condicionalDoCaixa.lerCondicionalEnabled.
  condicional_enabled?: boolean;
  condicional_termos?: string | null;
  condicional_prazo_padrao?: number;
  // 13/10/2026 (Aura-backend#813): vale-troca (QR) no cupom — desde 12/11/2026
  // em qualquer venda, o ano todo. Default false (08/11/2026). Leitura só por utils/valeTroca.lerValeTrocaLigado.
  vale_troca_enabled?: boolean;
  // 12/11/2026: prazo para troca do vale, em dias (1-365; ausente = 30). O cupom
  // imprime "Troca até" = dia da venda + N. Leitura só por
  // utils/valeTroca.lerPrazoDoValeEmDias.
  vale_troca_prazo_dias?: number;
  // 22/12/2026 (Aura-backend, migration 532): vender vale-presente no Caixa (nasce
  // ligado) e a validade em meses (1-60; ausente = 12). Leitura só por
  // utils/valePresente.lerValePresenteLigado e lerValidadeEmMeses.
  vale_presente_enabled?: boolean;
  vale_presente_validade_meses?: number;
  // 30/12/2026 (Aura-backend, migration 548): vender só com o valor. Só leitura,
  // quem liga é a Aura. Leitura só por utils/vendaSemCadastro.vendaSemCadastroLigada.
  venda_sem_cadastro?: boolean;
  // 30/12/2026 (Aura-backend, migration 552): comprovante de compra pelo WhatsApp. Só leitura,
  // quem liga é a Aura. Leitura só por utils/comprovanteDaVenda.comprovanteLigado.
  comprovante?: boolean;
  // 31/12/2026 (Aura-backend, migration 557): cartão fidelidade. Só leitura, quem liga
  // é a Aura. Leitura só por utils/fidelidade.fidelidadeLigada.
  fidelidade?: boolean;
  // 17/11/2026 (p-158/p-159): imprime o cupom não fiscal ao registrar a venda.
  // Default false. Leitura só por utils/impressaoAutomatica.
  auto_print_receipt?: boolean;
  // 18/05/2026 (Fase 0 Aura Food, migration 118)
  food_mode_enabled?: boolean;
  service_fee_pct?: number;
  food_service_fee_pct?: number;
  food_nfce_manual_enabled?: boolean;
  food_comanda_print_enabled?: boolean;
  // 24-25/05/2026 (Aura Studio): liga shell /studio + features personalizados.
  studio_enabled?: boolean;
  studio_kds_enabled?: boolean;
  studio_gallery_enabled?: boolean;
  studio_approval_enabled?: boolean;
  studio_approval_mode?: "wa_me" | "whatsapp_business";
  // 17/08/2026 (taxa da maquininha, migration 283): vale pro shell Negocio
  // E pro Studio. Ligado, toda venda no cartao gera a despesa sozinha.
  // Credito ("cartao") e debito tem aliquotas SEPARADAS — a adquirente
  // cobra diferente em cada um. Percentuais 0..100.
  card_fee_enabled?: boolean;
  card_fee_credit_pct?: number;
  card_fee_debit_pct?: number;
  // 09/11/2026: Pix pela maquininha. 0/ausente = Pix sem taxa (o de sempre);
  // > 0 = toda venda Pix paga a taxa, so sobre a parte no Pix.
  card_fee_pix_pct?: number;
  // 22/09/2026 (preco no cartao, backend #738 / migration 351): a loja
  // cobra mais no debito/credito. Todos os planos, desligado por padrao —
  // desligado, nenhuma tela mostra nada novo. card_price_pct e o % padrao
  // (0..100; null = ainda nao definido); o preco por produto mora em
  // products.card_price. Leitura so por utils/precoNoCartao.lerConfigDoCartao.
  card_price_enabled?: boolean;
  card_price_pct?: number | null;
  // 26/08/2026: calibracao da impressao de etiquetas por loja. O offset
  // compensa a margem fisica do driver da impressora (pode ser negativo,
  // faixa -8..5). 0 = neutro (comportamento historico). O PUT do backend
  // faz merge, entao pode salvar so { label_offset_mm } sem resetar o resto.
  // 01/10/2026: modelo dos termos da garantia de produto (null = padrão da Aura).
  warranty_terms?: string | null;
  label_offset_mm?: number;
  label_cols?: number;
  // 18/10/2026 (card f1-16, Aura-backend#862): desenho da etiqueta.
  // null/ausente = padrão do modelo (105x21 e 40x25 editoriais, os outros
  // clássicos). Leitura só por buildLabelHtml.labelDesignEfetivo.
  label_design?: "classico" | "editorial" | null;
  // 15/10/2026 (Aura-backend, feat/pdv-settings-etiquetas-na-conta): medidas
  // próprias e calibração da impressora salvas na CONTA. null = a loja nunca
  // salvou; ausente = backend antigo. Leitura e escrita só por
  // components/screens/estoque/labels/labelAccountSync.ts.
  label_custom_specs?: any[] | null;
  label_printer_prefs?: Record<string, any> | null;
  // 31/08/2026 (Ordem de Servico, migration 313): opt-in — nem toda loja
  // emite OS. Desligado, o modulo inteiro some (menu, tela, botao no PDV).
  // O backend bloqueia so a ESCRITA quando desligado; leitura e impressao
  // continuam, pra loja nao perder de vista os aparelhos ja no balcao.
  os_enabled?: boolean;
  // 15/09/2026, migration 334 — semi-vertical Otica (receituario, OS de
  // laboratorio, sinal na abertura). Mesmo modelo de opt-in da OS.
  otica_enabled?: boolean;
  // 22/09/2026 — semi-vertical Matcon (materiais de construcao). Mesmo
  // modelo de opt-in da OS/Otica: desligado, o modulo inteiro (menu, telas,
  // campos no carrinho) fica invisivel. Migration do backend ainda a
  // definir -- ver docs/CONTRACT_MATCON.md (M0 depende dela antes do PR
  // de front poder ser fechado; ate la o campo so existe no tipo).
  matcon_enabled?: boolean;
  // 22/09/2026 -- demais chaves do Matcon (docs/CONTRACT_MATCON.md §1).
  // Defaults e leitura com fallback em constants/matcon.ts
  // (readMatconSettings); nenhuma tela le estas chaves cruas.
  matcon_units?: string[];
  matcon_default_waste_pct?: number;
  matcon_round_to_package?: boolean;
  matcon_default_delivery_days?: number;
  matcon_quote_valid_days?: number;
  matcon_quote_warn_days?: number;
  matcon_club_enabled?: boolean;
  matcon_lots_enabled?: boolean;
  matcon_points_per_100?: number;
  matcon_points_to_coupon?: number;
  matcon_coupon_value?: number;
  // 18/12/2026 (perfumaria, fase 1, migration 516 do backend): lote e validade.
  // Ausente = ligado só na frente perfumaria. vencido_no_caixa: 'avisa'
  // (padrão) ou 'trava'. Leitura só por utils/loteValidade.
  lote_validade?: boolean;
  vencido_no_caixa?: "avisa" | "trava";
};

export var authApi = {
  login: function(email: string, password: string) { return request<LoginResponse>("/auth/login", { method: "POST", body: { email: email, password: password }, retry: 1 }); },
  register: function(body: RegisterBody) { return request<LoginResponse>("/auth/register", { method: "POST", body: body, retry: 1 }); },
  me: function(token: string) { return request<Omit<LoginResponse, "token">>("/auth/me", { method: "POST", token: token, retry: 1 }); },
  // Task Sign Up 03/08: variante SEM token explícito — usa o token do store e,
  // portanto, participa do refresh automático de JWT do request(). O polling da
  // verify-email usava me(token!) e ficava preso em 401 silencioso quando o
  // access token (1h) expirava durante a espera.
  meSession: function() { return request<Omit<LoginResponse, "token">>("/auth/me", { method: "POST", retry: 0 }); },
  // 21/10/2026 (tq-68): lead do cadastro por etapa. Sem token (rota pública),
  // sem refresh e sem nova tentativa: quem chama nunca espera nem trava nisso.
  signupLead: function(body: LeadBody) { return request<{ lead_token: string | null; etapa: number; whatsapp_confirmado: boolean }>("/auth/signup-lead", { method: "POST", body: body, token: null, retry: 0, timeout: 8000 }); },
  validateCode: function(code: string) { return request<CodeValidation>("/auth/validate-code", { method: "POST", body: { code: code }, retry: 0 }); },
  forgotPassword: function(email: string) { return request<{ message: string }>("/auth/forgot-password", { method: "POST", body: { email: email }, retry: 0 }); },
  resetPassword: function(token: string, password: string) { return request<{ message: string }>("/auth/reset-password", { method: "POST", body: { token: token, password: password }, retry: 0 }); },
  sendEmailVerification: function() { return request<VerificationResponse>("/auth/send-verification", { method: "POST", retry: 0 }); },
  verifyEmail: function(code: string) { return request<VerificationResponse>("/auth/verify-email", { method: "POST", body: { code: code }, retry: 0 }); },
  // 26/10/2026: quem ainda nao confirmou corrige o e-mail digitado errado.
  // Sem nova tentativa automatica: o backend limita 5 por hora.
  corrigirEmail: function(email: string) { return request<CorrigirEmailResponse>("/auth/corrigir-email", { method: "POST", body: { email: email }, retry: 0 }); },
  sendPhoneVerification: function() { return request<VerificationResponse>("/auth/send-phone-verification", { method: "POST", retry: 0 }); },
  verifyPhone: function(code: string) { return request<VerificationResponse>("/auth/verify-phone", { method: "POST", body: { code: code }, retry: 0 }); },
};

/** As lojas MEI da pessoa e em quais ela escolheu o menu curto. */
export type MenuCurtoGravado = { lojas_mei: string[]; ligado: string[] };

export var sidebarLayoutApi = {
  // 30/12/2026: `menu_curto` (loja MEI) vem junto. Servidor de antes não manda.
  get: function() { return request<{ layout: SidebarLayout | null; menu_curto?: MenuCurtoGravado | null }>("/auth/sidebar-layout", { retry: 1 }); },
  saveMenuCurto: function(companyId: string, ligado: boolean) {
    return request<{ menu_curto: MenuCurtoGravado | null }>("/auth/menu-curto", { method: "PUT", body: { company_id: companyId, ligado: ligado }, retry: 0 });
  },
  save: function(layout: SidebarLayout | null) {
    return request<{ layout: SidebarLayout | null }>("/auth/sidebar-layout", { method: "PUT", body: { layout: layout }, retry: 0 });
  },
};

export var pdvSettingsApi = {
  get: function(companyId: string) { return request<{ settings: PdvSettings }>("/companies/" + companyId + "/pdv-settings", { retry: 1 }); },
  // 26/08/2026: o PUT do backend faz MERGE com o salvo (nao replace), entao
  // o contrato real e um parcial — pode enviar so a chave que mudou.
  // 15/10/2026: várias telas gravam o objeto INTEIRO que carregaram (cartão
  // do PDV, Studio, vale-troca). Uma cópia velha levaria junto medidas e
  // calibração de etiqueta antigas e apagaria o que outro computador acabou
  // de salvar. Por isso o save genérico nunca envia essas chaves; só o
  // saveLabelConfig, chamado pela tela de Etiquetas, grava.
  save: function(companyId: string, settings: Partial<PdvSettings>) {
    var body: any = settings;
    if (settings && typeof settings === "object" && ("label_custom_specs" in settings || "label_printer_prefs" in settings)) {
      body = Object.assign({}, settings);
      delete body.label_custom_specs;
      delete body.label_printer_prefs;
    }
    return request<{ settings: PdvSettings }>("/companies/" + companyId + "/pdv-settings", { method: "PUT", body: { settings: body }, retry: 0 });
  },
  saveLabelConfig: function(companyId: string, patch: { label_custom_specs?: any[]; label_printer_prefs?: Record<string, any> }) {
    var body: any = {};
    if (patch && "label_custom_specs" in patch) body.label_custom_specs = patch.label_custom_specs;
    if (patch && "label_printer_prefs" in patch) body.label_printer_prefs = patch.label_printer_prefs;
    return request<{ settings: PdvSettings }>("/companies/" + companyId + "/pdv-settings", { method: "PUT", body: { settings: body }, retry: 0 });
  },
};
