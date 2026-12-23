// ============================================================
// AURA. — caixaApi.ts
// Tipos e funções de API do módulo de Abertura/Fechamento de Caixa
//
// 07/05/2026: abrir() ganha parâmetro opcional responsavel_employee_id
// (registra qual funcionário operacional está abrindo, separado do
// req.user que continua sendo gravado em opened_by). fechar() agora
// retorna métricas adicionais (sales_count, new_customers_count,
// sessao_label) usadas pelo PDF de fechamento.
// ============================================================

import { request } from "@/services/api";
import type { MovimentoDoCaixa, TipoDeMovimento } from "@/utils/caixaMovimentos";

// ── Tipos ────────────────────────────────────────────────────────

export type CaixaTotais = {
  pix:            number;
  cartao_debito:  number;
  cartao_credito: number;
  dinheiro:       number;
  fiado:          number;
  outros:         number;
  geral:          number;
  /** 22/12/2026: vales-presente vendidos na sessão. JÁ está na forma em que
   *  foi pago e em geral: só explica a diferença. Ausente = não houve. */
  vale_presente_vendido?: number;
  /** 22/12/2026: compras pagas com vale-presente (em total_vendas, fora das
   *  formas), sem a diferença das trocas. Ausente = não houve. */
  vale_presente_usado?: number;
};

export type CaixaSessaoAtiva = {
  id:            string;
  opened_at:     string;
  troco_inicial: number;
  opened_by: {
    id:   string;
    name: string;
  };
  totais_ao_vivo: CaixaTotais;
  /** 30/10/2026 (Aura-backend#944, migration 422): retiradas e reforços da
   *  sessão e o que deve estar na gaveta agora. Ausentes = backend antigo. */
  sangrias?: number;
  suprimentos?: number;
  dinheiro_em_caixa?: number;
};

export type CaixaStatus = {
  sessao_ativa: CaixaSessaoAtiva | null;
};

/**
 * Snapshot completo retornado pelo /fechar.
 * Inclui as métricas extras necessárias pro PDF de fechamento
 * (sales_count, new_customers_count, sessao_label, closed_at).
 */
export type CaixaFechamentoFull = {
  id:                   string;
  sessao_id:            string;
  closed_at?:           string | null;
  sessao_label?:        string | null;

  // Confronto
  dinheiro_esperado:    number;
  dinheiro_contado:     number;
  diferenca:            number;

  // Totais por forma de pagamento
  total_pix:            number;
  total_cartao_debito:  number;
  total_cartao_credito: number;
  total_fiado:          number;
  total_dinheiro:       number;
  total_outros:         number;
  total_geral:          number;

  observacao:           string | null;

  // Métricas adicionais (preenchidas pelo backend ao fechar)
  sales_count?:         number;
  new_customers_count?: number;
  /**
   * 12/08/2026 — Vendas do período (SUM sales.total_amount, fonte única de
   * "vendas", regime competência). Deliberadamente DIFERENTE de total_geral
   * (entradas no caixa por método): num dia com troca/crediário os dois
   * divergem por design. Opcional: backend antigo não envia.
   */
  total_vendas?:        number;
  /** 16/12/2026 (Adegas e Bares): soma da linha "Taxa de serviço (10%)" das
   *  vendas do período. Já está dentro de total_vendas. Ausente = backend antigo. */
  total_taxa_servico?:  number;
  /** 22/12/2026: vales-presente vendidos. Fora de total_vendas e já dentro das
   *  formas de pagamento e do dinheiro esperado. Ausente = não houve. */
  vale_presente_vendido?: number;
  /** 22/12/2026: compras pagas com vale-presente (em total_vendas, fora das
   *  formas), sem a diferença das trocas. Ausente = não houve. */
  vale_presente_usado?: number;
  /** Reembolsos de troca pagos ao cliente que saíram do caixa na sessão. */
  total_devolucoes?:    number;
  /** 30/10/2026 (422): retiradas e reforços da sessão. dinheiro_esperado já
   *  os considera. Ausentes = backend antigo. */
  total_sangrias?:      number;
  total_suprimentos?:   number;
  /** 16/11/2026: trocas e devoluções da sessão, para o relatório e a tela
   *  explicarem a diferença entre Vendas e Entradas. Vazio sem troca;
   *  ausente = backend antigo. Não fazem parte do snapshot. */
  trocas?:              CaixaTrocaDaSessao[];
  trocas_resumo?:       CaixaTrocasResumo;
  /** 01/12/2026: o que entrou nesta sessão de vendas com outra data, por dia.
   *  Só informa (já está em total_geral). Ausente = backend antigo. */
  vendas_outras_datas?: CaixaVendasDeOutraData[];
};

export type CaixaVendasDeOutraData = {
  /** "AAAA-MM-DD": a data da venda, a que a DRE usa. */
  data:       string;
  quantidade: number;
  total:      number;
};

/** Valor por forma de pagamento (method cru do backend: pix, debito,
 *  cartao, dinheiro, cartao_estorno, vale...). */
export type CaixaValorPorMetodo = {
  total:   number;
  metodos: { method: string; amount: number }[];
};

export type CaixaTrocaDaSessao = {
  id:         string;
  created_at: string;
  /** 'troca' levou alguma peça; 'devolucao' não levou nada. */
  tipo:       "troca" | "devolucao";
  devolvidos: { product_name_snapshot: string; quantity: number; unit_price: number }[];
  /** product_name já vem com a variante, como no cupom ("Blusa (Azul · M)"). */
  levados:    { product_name: string; quantity: number; unit_price: number; total_price: number }[];
  /** O que o cliente pagou de diferença (entrou no caixa). */
  recebido:          CaixaValorPorMetodo;
  /** O que voltou ao cliente e saiu do caixa (sem o crédito na carteira). */
  devolvido_cliente: CaixaValorPorMetodo;
  /** Crédito na carteira do cliente: não saiu da gaveta. */
  credito_carteira:  number;
  /** 22/12/2026: a parte no vale-presente (fora de recebido e de
   *  devolvido_cliente: não mexe na gaveta). Ausente = sem vale na troca. */
  pago_com_vale?:     number;
  devolvido_ao_vale?: number;
};

export type CaixaTrocasResumo = {
  quantidade:         number;
  /** Em R$, como os totais do relatório. */
  pecas_devolvidas:   number;
  pecas_levadas:      number;
  diferenca_recebida: number;
  devolvido_cliente:  number;
};

/** GET /caixa/movimentos — sem caixa aberto, sessao_id vem null. */
export type CaixaMovimentosResponse = {
  sessao_id: string | null;
  movimentos: MovimentoDoCaixa[];
  sangrias: number;
  suprimentos: number;
  dinheiro_em_caixa: number;
};

export type CaixaSessaoHistorico = {
  id:               string;
  opened_at:        string;
  closed_at:        string | null;
  troco_inicial:    number;
  status:           "aberta" | "fechada";
  obs_sessao:       string | null;
  opened_by_name:   string;
  closed_by_name:   string | null;
  // campos do fechamento (null se sessão ainda aberta)
  dinheiro_esperado:    number | null;
  dinheiro_contado:     number | null;
  diferenca:            number | null;
  total_pix:            number | null;
  total_cartao_debito:  number | null;
  total_cartao_credito: number | null;
  total_fiado:          number | null;
  total_dinheiro:       number | null;
  total_outros:         number | null;
  total_geral:          number | null;
  obs_fechamento:       string | null;
  /** Retiradas e reforços da sessão (migration 422); ausentes em backend antigo. */
  total_sangrias?:      number | null;
  total_suprimentos?:   number | null;
};

/** 23/11/2026: GET /caixa/sessao/:id de sessão fechada traz também os
 *  campos do relatório que não ficam no snapshot (o backend recalcula com a
 *  mesma conta do /fechar). Ausentes = backend antigo. */
export type CaixaSessaoDetalhe = CaixaSessaoHistorico & {
  sessao_label?:        string | null;
  sales_count?:         number;
  new_customers_count?: number;
  total_vendas?:        number;
  total_taxa_servico?:  number;
  vale_presente_vendido?: number;
  /** 22/12/2026: compras pagas com vale-presente (em total_vendas, fora das
   *  formas), sem a diferença das trocas. Ausente = não houve. */
  vale_presente_usado?: number;
  total_devolucoes?:    number;
  trocas?:              CaixaTrocaDaSessao[];
  trocas_resumo?:       CaixaTrocasResumo;
  vendas_outras_datas?: CaixaVendasDeOutraData[];
};

export type CaixaHistoricoResponse = {
  sessoes: CaixaSessaoHistorico[];
  total:   number;
};

export type CaixaHistoricoParams = {
  limit?:  number;
  offset?: number;
  de?:     string;
  ate?:    string;
};

// ── API ────────────────────────────────────────────────────────────

export var caixaApi = {
  /** Status ao vivo — sessão aberta com totais em tempo real, ou null */
  status: function(companyId: string) {
    return request<CaixaStatus>(
      "/companies/" + companyId + "/caixa/status",
      { retry: 1 }
    );
  },

  /**
   * Abre nova sessão de caixa.
   * @param responsavelEmployeeId Funcionário operacional responsável pelo caixa.
   *                              Opcional — quando omitido, o backend grava só
   *                              o req.user. Quando presente, vira o "operador"
   *                              exibido no header e no PDF.
   */
  abrir: function(
    companyId: string,
    troco_inicial: number,
    responsavelEmployeeId?: string | null
  ) {
    const body: { troco_inicial: number; responsavel_employee_id?: string } = {
      troco_inicial: troco_inicial,
    };
    if (responsavelEmployeeId) body.responsavel_employee_id = responsavelEmployeeId;
    return request<{ sessao: any }>(
      "/companies/" + companyId + "/caixa/abrir",
      { method: "POST", body, retry: 0 }
    );
  },

  /** Fecha a sessão ativa — cria snapshot + retorna métricas pro PDF */
  fechar: function(companyId: string, dinheiro_contado: number, observacao?: string) {
    return request<{ fechamento: CaixaFechamentoFull }>(
      "/companies/" + companyId + "/caixa/fechar",
      {
        method: "POST",
        body: { dinheiro_contado: dinheiro_contado, observacao: observacao || null },
        retry: 0,
        timeout: 15000,
      }
    );
  },

  /** Histórico de sessões fechadas com paginação */
  historico: function(companyId: string, params?: CaixaHistoricoParams) {
    var qs: string[] = [];
    if (params?.limit)  qs.push("limit="  + params.limit);
    if (params?.offset) qs.push("offset=" + params.offset);
    if (params?.de)     qs.push("de="     + encodeURIComponent(params.de));
    if (params?.ate)    qs.push("ate="    + encodeURIComponent(params.ate));
    var suffix = qs.length ? "?" + qs.join("&") : "";
    return request<CaixaHistoricoResponse>(
      "/companies/" + companyId + "/caixa/historico" + suffix,
      { retry: 1 }
    );
  },

  /** Detalhe de uma sessão específica */
  sessao: function(companyId: string, sessaoId: string) {
    return request<{ sessao: CaixaSessaoDetalhe }>(
      "/companies/" + companyId + "/caixa/sessao/" + sessaoId,
      { retry: 1 }
    );
  },

  // 30/10/2026 — retirada (sangria) e reforço (suprimento) com o caixa
  // aberto (Aura-backend#944). 404 sem caixa aberto; 422 retirada maior que
  // o dinheiro em caixa (a mensagem já vem pronta para o toast).
  movimentos: {
    list: function(companyId: string) {
      return request<CaixaMovimentosResponse>("/companies/" + companyId + "/caixa/movimentos", { retry: 1 });
    },
    // ap-36b: `chave` (UUID) vai como Idempotency-Key: a mesma tentativa de
    // novo (ou a cópia dela na fila do PC) não conta duas vezes.
    registrar: function(companyId: string, body: { tipo: TipoDeMovimento; valor: number; motivo?: string | null }, chave?: string | null) {
      return request<{ movimento: MovimentoDoCaixa; sangrias: number; suprimentos: number; dinheiro_em_caixa: number; idempotent_replay?: boolean }>(
        "/companies/" + companyId + "/caixa/movimentos",
        { method: "POST", body: { tipo: body.tipo, valor: body.valor, motivo: body.motivo || null }, retry: 0, ...(chave ? { headers: { "Idempotency-Key": chave } } : {}) }
      );
    },
    remover: function(companyId: string, movimentoId: string) {
      return request<CaixaMovimentosResponse>(
        "/companies/" + companyId + "/caixa/movimentos/" + movimentoId,
        { method: "DELETE", retry: 0 }
      );
    },
  },
};
