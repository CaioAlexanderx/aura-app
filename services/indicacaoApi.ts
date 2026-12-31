// GET /referrals/andamento (6.2, 30/12/2026). Só leitura: o convite e os passos.
import { request } from "@/services/api";

export type IdDoPasso = "abriu_convite" | "criou_conta" | "primeira_mensalidade" | "primeiro_mes" | "terceira_mensalidade" | "segundo_mes";
export type IndicacaoFeita = { loja: string; passos: { id: IdDoPasso; feito: boolean }[] };
export type Convite = { codigo: string; link: string; esgotado: boolean; limite: number };
export type AndamentoDaIndicacao = {
  promocao: { ate: string; ativa: boolean };
  /** Nulo: sem código, vencido ou promoção encerrada. */
  convite: Convite | null;
  /** Nulo enquanto ninguém mede a abertura do link. */
  convites_abertos: number | null;
  indicacoes: IndicacaoFeita[];
};

export const indicacaoApi = {
  andamento: () => request<AndamentoDaIndicacao>("/referrals/andamento"),
};
