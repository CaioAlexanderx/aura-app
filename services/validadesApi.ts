// ============================================================
// AURA. — Validades (perfumaria, fase 1, 18/12/2026)
//
// Contrato perfumaria-fase1-contrato.md (backend: migration 516,
// src/services/lotes.js). Rotas:
//   GET  /companies/:id/validades?dias=60            tela Validades (uma loja)
//   GET  /me/validades                               "Todas as lojas" (loja em cada lote)
//   POST /companies/:id/validades/:loteId/baixa      "Tirar do estoque" (409 se passa do que resta)
//   GET  /companies/:id/validades/caixa              aviso de vencido no Caixa
// ============================================================
import { request } from "@/services/api";
import type { ModoVencidoNoCaixa } from "@/utils/loteValidade";

export type SituacaoDoLote = "vencido" | "ate_30" | "ate_60";

export type LoteDaLista = {
  id: string;
  product_id: string;
  variant_id: string | null;
  produto: string;
  apresentacao: string | null;
  lote: string | null;
  validade: string | null;
  quantidade: number | string;
  situacao: SituacaoDoLote;
  /** Só em /me/validades (visão "Todas as lojas"). */
  loja?: { id: string; nome: string } | null;
};

export type ContagemDoResumo = { unidades: number | string; lotes: number | string };

export type RespostaValidades = {
  controle: boolean;
  vencido_no_caixa: ModoVencidoNoCaixa;
  resumo: {
    vencidos: ContagemDoResumo;
    ate_30: ContagemDoResumo;
    ate_60: ContagemDoResumo;
    testers: number | string;
  };
  lotes: LoteDaLista[];
};

export type MotivoDaBaixa = "vencido" | "avariado" | "tester" | "outro";

export type ItemVencidoNoCaixa = {
  product_id: string;
  variant_id: string | null;
  /** Unidades "sem lote": as que saem antes do lote vencido. */
  antes_do_vencido: number | string;
  lote: string | null;
  validade: string | null;
  vencidas: number | string;
  /** Kit montado na hora com item vencido: `antes_do_vencido` conta kits. */
  kit?: boolean;
};

export type RespostaDoCaixa = {
  controle: boolean;
  vencido_no_caixa: ModoVencidoNoCaixa;
  itens: ItemVencidoNoCaixa[];
};

export const validadesApi = {
  daLoja: (cid: string, dias = 60) =>
    request<RespostaValidades>("/companies/" + cid + "/validades?dias=" + dias, { retry: 1 }),
  doGrupo: () => request<RespostaValidades>("/me/validades", { retry: 1 }),
  baixa: (cid: string, loteId: string, body: { quantidade: number; motivo: MotivoDaBaixa; observacao?: string }) =>
    request<{ lote: any }>("/companies/" + cid + "/validades/" + loteId + "/baixa", { method: "POST", body, retry: 0 }),
  doCaixa: (cid: string) => request<RespostaDoCaixa>("/companies/" + cid + "/validades/caixa", { retry: 1 }),
};
