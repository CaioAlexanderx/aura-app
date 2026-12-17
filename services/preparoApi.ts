// ============================================================
// AURA. — Bar e cozinha (Adegas e Bares, fase 2, 17/12/2026): API client
//
// Rotas /companies/:id/preparo... do contrato da fase 2 (Aura-backend,
// migration 513). Tudo por company_id da rota (multi-CNPJ: o cartão de uma
// loja nunca aparece em outra). Plano Negócio e `comanda_enabled`, como o
// Salão.
//
// Backend sem a fase 2: o GET /preparo devolve 404 (ou 503) e a tela mostra
// um aviso curto, sem quebrar; o Salão segue como na fase 1.
// ============================================================
import { request } from "./api";
import type { RespostaDoPreparo, FiltroDeSetor, SetorDePreparo } from "@/utils/preparo";

/** O cartão é comanda + rodada + setor. */
export type AlvoDoCartao = { comanda_id: string; rodada: number; setor: SetorDePreparo };

const base = (companyId: string) => "/companies/" + companyId + "/preparo";

export const preparoApi = {
  /** Os cartões não entregues e os entregues nos últimos 10 min. */
  listar: function (companyId: string, setor: FiltroDeSetor) {
    return request<RespostaDoPreparo>(base(companyId) + "?setor=" + setor, { retry: 1 });
  },
  /** Marca todos os itens do cartão prontos (idempotente). */
  pronto: function (companyId: string, alvo: AlvoDoCartao) {
    return request<{ ok?: boolean }>(base(companyId) + "/pronto", { method: "POST", body: alvo, retry: 0 });
  },
  /** Volta o cartão para novo (engano). */
  desfazer: function (companyId: string, alvo: AlvoDoCartao) {
    return request<{ ok?: boolean }>(base(companyId) + "/desfazer", { method: "POST", body: alvo, retry: 0 });
  },
  /** O garçom levou (idempotente). */
  entregue: function (companyId: string, alvo: AlvoDoCartao) {
    return request<{ ok?: boolean }>(base(companyId) + "/entregue", { method: "POST", body: alvo, retry: 0 });
  },
  /** Marca os cartões como impressos e devolve só os que ESTE pedido marcou
   *  (dois aparelhos nunca imprimem o mesmo). */
  impresso: function (companyId: string, chaves: string[]) {
    return request<{ chaves: string[] }>(base(companyId) + "/impresso", { method: "POST", body: { chaves: chaves }, retry: 0 });
  },
};

/** Chave do react-query dos cartões de uma loja, por filtro. */
export function chaveDoPreparo(companyId: string, setor: FiltroDeSetor) {
  return ["preparo", companyId, setor] as const;
}

/** O backend ainda não tem o bar e a cozinha (rota inexistente ou fora do ar)? */
export function preparoIndisponivel(e: any): boolean {
  return !!e && (e.status === 404 || e.status === 503 || e?.data?.code === "NOT_FOUND");
}
