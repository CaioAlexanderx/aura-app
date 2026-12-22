// ============================================================================
// AURA. — Tabela de paridade das Configurações (29/11/2026)
//
// Uma linha por ajuste gravável da tela de HOJE, medida contra o código de
// hoje (antes da reorganização em grupos). A reorganização não pode mudar
// nenhuma destas linhas: mesmo campo, mesmo valor, mesma regra de quem vê.
// Só o adaptador (telaDeHoje.tsx) muda de PR em PR; esta tabela fica.
//
// Fixture: não roda como teste (o testMatch do jest só pega *.test.ts[x]).
// Repositório público: nada de cliente real; ids e e-mails são fictícios.
// ============================================================================

export type Grupo = "loja" | "caixa" | "funcoes" | "impressao" | "equipe" | "avisos" | "conta";
export type Via = "pdv" | "perfil" | "emails" | "aparelho" | "segmento";
export type Tipo = "interruptor" | "opcao" | "texto" | "numero";

export type PerfilId =
  | "dono"            // dono do plano Negócio, loja em geral
  | "funcionario"     // membro sem ser dono/admin
  | "equipeAura"      // is_staff (suporte da Aura)
  | "food"            // vertical_active "food"
  | "otica"           // frente Ótica já ligada (dono)
  | "materiais"       // Materiais de construção ligado (dono)
  | "semCondicional"  // sem acesso à venda condicional
  | "semLojaOnline";  // sem loja online publicada

export const TODOS_OS_PERFIS: PerfilId[] = [
  "dono", "funcionario", "equipeAura", "food", "otica", "materiais", "semCondicional", "semLojaOnline",
];

export type Ajuste = {
  id: string;
  grupo: Grupo;
  /** Campo gravado. Em e-mails, caminho pontuado dentro do corpo do PUT. */
  campo: string;
  via: Via;
  tipo: Tipo;
  /** Valor com que a tela abre. */
  de: unknown;
  /** Valor gravado esperado depois de mexer. */
  para: unknown;
  /** Quando a linha aparece (texto, para quem lê a tabela). */
  condicao: string;
  /** Perfis que veem a linha, com o `pre` aplicado. */
  quem: PerfilId[];
  /** Estado de pdv_settings que a linha pede para aparecer (ex.: pai ligado). */
  pre?: Record<string, unknown>;
};

const sem = (...fora: PerfilId[]) => TODOS_OS_PERFIS.filter((p) => fora.indexOf(p) < 0);
const SO_EQUIPE: PerfilId[] = ["equipeAura"];
const DONOS_E_EQUIPE = sem("funcionario"); // e-mails: dono ou equipe Aura

export const AJUSTES: Ajuste[] = [
  // ── Sua loja (PUT /profile) ──────────────────────────────────────────────
  { id: "loja.logo", grupo: "loja", campo: "logo_url", via: "perfil", tipo: "texto", de: "", para: "https://exemplo.test/logo.png", condicao: "sempre", quem: TODOS_OS_PERFIS },
  { id: "loja.nome", grupo: "loja", campo: "trade_name", via: "perfil", tipo: "texto", de: "Loja Exemplo", para: "Loja Exemplo Nova", condicao: "sempre", quem: TODOS_OS_PERFIS },
  { id: "loja.endereco", grupo: "loja", campo: "address", via: "perfil", tipo: "texto", de: "Rua Exemplo, 100", para: "Rua Nova, 200", condicao: "sempre", quem: TODOS_OS_PERFIS },
  { id: "loja.email", grupo: "loja", campo: "email", via: "perfil", tipo: "texto", de: "dona@exemplo.com.br", para: "contato@exemplo.com.br", condicao: "sempre", quem: TODOS_OS_PERFIS },
  { id: "loja.telefone", grupo: "loja", campo: "phone", via: "perfil", tipo: "texto", de: "(11) 99999-0000", para: "(11) 98888-7777", condicao: "sempre", quem: TODOS_OS_PERFIS },
  // PATCH /segment: só dono/admin (company.member_role) ou equipe Aura.
  { id: "loja.frente", grupo: "loja", campo: "segment", via: "segmento", tipo: "opcao", de: "varejo", para: "otica", condicao: "dono, admin ou equipe Aura", quem: sem("funcionario") },

  // ── Caixa e vendas (pdv_settings) ────────────────────────────────────────
  { id: "caixa.exigir_cliente", grupo: "caixa", campo: "require_customer", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "sempre", quem: TODOS_OS_PERFIS },
  { id: "caixa.exigir_vendedor", grupo: "caixa", campo: "require_seller", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "sempre", quem: TODOS_OS_PERFIS },
  { id: "caixa.modulo_caixa", grupo: "caixa", campo: "caixa_enabled", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "sempre", quem: TODOS_OS_PERFIS },
  { id: "caixa.troco", grupo: "caixa", campo: "cash_tender_modal_enabled", via: "pdv", tipo: "interruptor", de: true, para: false, condicao: "sempre", quem: TODOS_OS_PERFIS },
  { id: "caixa.vender_sem_estoque", grupo: "caixa", campo: "allow_sale_without_stock", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "sempre", quem: TODOS_OS_PERFIS },
  { id: "caixa.vale_troca", grupo: "caixa", campo: "vale_troca_enabled", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "sempre", quem: TODOS_OS_PERFIS },
  { id: "caixa.vale_troca_prazo", grupo: "caixa", campo: "vale_troca_prazo_dias", via: "pdv", tipo: "opcao", de: 30, para: 15, condicao: "com o vale-troca ligado (atalhos 7/15/30/60/90)", quem: TODOS_OS_PERFIS, pre: { vale_troca_enabled: true } },
  { id: "caixa.vale_troca_prazo_livre", grupo: "caixa", campo: "vale_troca_prazo_dias", via: "pdv", tipo: "numero", de: 30, para: 45, condicao: "com o vale-troca ligado (campo \"outro\", 1 a 365)", quem: TODOS_OS_PERFIS, pre: { vale_troca_enabled: true } },
  { id: "caixa.vale_presente", grupo: "caixa", campo: "vale_presente_enabled", via: "pdv", tipo: "interruptor", de: true, para: false, condicao: "sempre", quem: TODOS_OS_PERFIS },
  { id: "caixa.vale_presente_validade", grupo: "caixa", campo: "vale_presente_validade_meses", via: "pdv", tipo: "opcao", de: 12, para: 24, condicao: "com o vale-presente ligado (atalhos 6/12/24)", quem: TODOS_OS_PERFIS, pre: { vale_presente_enabled: true } },
  { id: "caixa.vale_presente_validade_livre", grupo: "caixa", campo: "vale_presente_validade_meses", via: "pdv", tipo: "numero", de: 12, para: 18, condicao: "com o vale-presente ligado (campo \"Outro\", 1 a 60)", quem: TODOS_OS_PERFIS, pre: { vale_presente_enabled: true } },
  { id: "caixa.food_nfce", grupo: "caixa", campo: "food_nfce_manual_enabled", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "só vertical Food", quem: ["food"] },
  { id: "caixa.food_comanda_print", grupo: "caixa", campo: "food_comanda_print_enabled", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "só vertical Food", quem: ["food"] },
  { id: "caixa.food_taxa_servico", grupo: "caixa", campo: "food_service_fee_pct", via: "pdv", tipo: "numero", de: 0, para: 10, condicao: "só vertical Food (0 a 30)", quem: ["food"] },
  { id: "caixa.taxa_maquininha", grupo: "caixa", campo: "card_fee_enabled", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "sempre", quem: TODOS_OS_PERFIS },
  { id: "caixa.taxa_credito", grupo: "caixa", campo: "card_fee_credit_pct", via: "pdv", tipo: "numero", de: 0, para: 3.5, condicao: "com a taxa da maquininha ligada", quem: TODOS_OS_PERFIS, pre: { card_fee_enabled: true } },
  { id: "caixa.taxa_debito", grupo: "caixa", campo: "card_fee_debit_pct", via: "pdv", tipo: "numero", de: 0, para: 1.8, condicao: "com a taxa da maquininha ligada", quem: TODOS_OS_PERFIS, pre: { card_fee_enabled: true } },
  { id: "caixa.taxa_pix", grupo: "caixa", campo: "card_fee_pix_pct", via: "pdv", tipo: "numero", de: 0, para: 0.99, condicao: "com a taxa da maquininha ligada", quem: TODOS_OS_PERFIS, pre: { card_fee_enabled: true } },
  { id: "caixa.cobro_cartao", grupo: "caixa", campo: "card_price_enabled", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "só com Materiais de construção ligado (matcon_enabled)", quem: ["materiais"] },
  { id: "caixa.cobro_cartao_pct", grupo: "caixa", campo: "card_price_pct", via: "pdv", tipo: "numero", de: null, para: 12, condicao: "Materiais ligado e \"Cobro mais no cartão\" ligado", quem: ["materiais"], pre: { card_price_enabled: true } },

  // ── Funções (pdv_settings) ───────────────────────────────────────────────
  { id: "funcoes.crediario", grupo: "funcoes", campo: "crediario_enabled", via: "pdv", tipo: "interruptor", de: true, para: false, condicao: "sempre", quem: TODOS_OS_PERFIS },
  { id: "funcoes.condicional", grupo: "funcoes", campo: "condicional_enabled", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "só quem tem acesso à venda condicional", quem: sem("semCondicional") },
  { id: "funcoes.condicional_termos", grupo: "funcoes", campo: "condicional_termos", via: "pdv", tipo: "texto", de: "", para: "Troca em até 3 dias.", condicao: "condicional ligada e com acesso; botão próprio (Salvar texto)", quem: sem("semCondicional"), pre: { condicional_enabled: true } },
  { id: "funcoes.frete", grupo: "funcoes", campo: "frete_enabled", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "sempre", quem: TODOS_OS_PERFIS },
  { id: "funcoes.comanda", grupo: "funcoes", campo: "comanda_enabled", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "sempre", quem: TODOS_OS_PERFIS },
  { id: "funcoes.os", grupo: "funcoes", campo: "os_enabled", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "só equipe Aura (o dono liga pela Frente)", quem: SO_EQUIPE },
  { id: "funcoes.garantia", grupo: "funcoes", campo: "warranty_terms", via: "pdv", tipo: "texto", de: null, para: "Garantia de 90 dias para o produto.", condicao: "OS ligada; gaveta própria (Termos da garantia), PUT fora da fila", quem: TODOS_OS_PERFIS, pre: { os_enabled: true } },
  { id: "funcoes.otica", grupo: "funcoes", campo: "otica_enabled", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "só equipe Aura", quem: SO_EQUIPE },
  { id: "funcoes.matcon", grupo: "funcoes", campo: "matcon_enabled", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "só equipe Aura", quem: SO_EQUIPE },

  // ── Impressão e etiquetas ────────────────────────────────────────────────
  { id: "impressao.cupom_automatico", grupo: "impressao", campo: "auto_print_receipt", via: "pdv", tipo: "interruptor", de: false, para: true, condicao: "sempre", quem: TODOS_OS_PERFIS },
  // Escolha do aparelho: localStorage aura:cupom-automatico:<id>.
  { id: "impressao.neste_aparelho", grupo: "impressao", campo: "aura:cupom-automatico:loja-teste-1", via: "aparelho", tipo: "opcao", de: "imprimir", para: "nao", condicao: "com o cupom automático ligado", quem: TODOS_OS_PERFIS, pre: { auto_print_receipt: true } },
  { id: "impressao.desenho_editorial", grupo: "impressao", campo: "label_design", via: "pdv", tipo: "opcao", de: null, para: "editorial", condicao: "sempre (sem escolha = padrão do modelo)", quem: TODOS_OS_PERFIS },
  { id: "impressao.desenho_classico", grupo: "impressao", campo: "label_design", via: "pdv", tipo: "opcao", de: "editorial", para: "classico", condicao: "sempre", quem: TODOS_OS_PERFIS },

  // ── E-mails e avisos (PUT /companies/:id/emails) ─────────────────────────
  { id: "avisos.relatorio_ligado", grupo: "avisos", campo: "relatorio.ligado", via: "emails", tipo: "interruptor", de: true, para: false, condicao: "dono ou equipe Aura", quem: DONOS_E_EQUIPE },
  { id: "avisos.relatorio_dia", grupo: "avisos", campo: "relatorio.dia", via: "emails", tipo: "opcao", de: 1, para: 5, condicao: "dono ou equipe Aura, relatório ligado", quem: DONOS_E_EQUIPE },
  { id: "avisos.relatorio_hora", grupo: "avisos", campo: "relatorio.hora", via: "emails", tipo: "opcao", de: 8, para: 9, condicao: "dono ou equipe Aura, relatório ligado", quem: DONOS_E_EQUIPE },
  { id: "avisos.relatorio_destinatarios", grupo: "avisos", campo: "relatorio.destinatarios", via: "emails", tipo: "opcao", de: null, para: ["dona@exemplo.com.br"], condicao: "dono ou equipe Aura, relatório ligado, 2 e-mails confirmados", quem: DONOS_E_EQUIPE },
  { id: "avisos.relatorio_blocos", grupo: "avisos", campo: "relatorio.blocos", via: "emails", tipo: "opcao", de: ["vendas", "mais_vendidos", "equipe_margem"], para: ["vendas", "mais_vendidos"], condicao: "dono ou equipe Aura, relatório ligado", quem: DONOS_E_EQUIPE },
  { id: "avisos.fechamento_mes", grupo: "avisos", campo: "fechamento_mes.ligado", via: "emails", tipo: "interruptor", de: true, para: false, condicao: "dono ou equipe Aura", quem: DONOS_E_EQUIPE },
  { id: "avisos.ajuda", grupo: "avisos", campo: "ajuda.ligado", via: "emails", tipo: "interruptor", de: true, para: false, condicao: "dono ou equipe Aura", quem: DONOS_E_EQUIPE },
  { id: "avisos.acompanhamento", grupo: "avisos", campo: "acompanhamento.ligado", via: "emails", tipo: "interruptor", de: true, para: false, condicao: "dono ou equipe Aura", quem: DONOS_E_EQUIPE },
  { id: "avisos.novidades", grupo: "avisos", campo: "novidades.ligado", via: "emails", tipo: "interruptor", de: true, para: false, condicao: "dono ou equipe Aura", quem: DONOS_E_EQUIPE },
  { id: "avisos.pedido_ligado", grupo: "avisos", campo: "pedido_loja.ligado", via: "emails", tipo: "interruptor", de: true, para: false, condicao: "dono ou equipe Aura, com loja online publicada", quem: DONOS_E_EQUIPE.filter((p) => p !== "semLojaOnline") },
  { id: "avisos.pedido_destino", grupo: "avisos", campo: "pedido_loja.pedido_destino", via: "emails", tipo: "opcao", de: "equipe", para: "enderecos", condicao: "dono ou equipe Aura, loja online e pedido novo ligado", quem: DONOS_E_EQUIPE.filter((p) => p !== "semLojaOnline") },
];

// Grupos sem ajuste gravável coberto aqui (ver o relatório do teste):
//  - equipe: MembersSection (convite, papel) não é "ajuste".
//  - conta: tema (local), aplicativo/versão, Avisos no celular (LinhaDoAviso),
//    plano e Indique e ganhe: não gravam em pdv_settings/perfil/e-mails.
//  - loja: CnpjSection (CNPJ/CPF/regime, com busca na Receita) tem fluxo próprio.
