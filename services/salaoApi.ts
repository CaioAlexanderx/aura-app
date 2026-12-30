// ============================================================
// AURA. — Salão (Adegas e Bares, fase 1, 16/12/2026): API client
//
// Rotas /companies/:id/... do contrato da fase 1 (Aura-backend, migration
// 512). Tudo por company_id da rota: a mesa de uma loja nunca aparece em
// outra (multi-CNPJ). As rotas novas exigem o plano Negócio e
// `comanda_enabled`; as antigas da comanda (comandaApi) não mudam.
//
// Backend sem as rotas novas: o GET /mesas devolve 404 e a tela do Salão
// mostra um aviso curto, sem quebrar (components/screens/salao).
// ============================================================
import { request } from "./api";
import type { Comanda, ItemParaAComanda } from "@/utils/comanda";
import type { DadosDoSalao } from "@/utils/salao";

export type Mesa = { id: string; numero: number; nome?: string | null; lugares?: number | null; ativa?: boolean };

export type DadosDaMesa = { numero?: number; nome?: string | null; lugares?: number | null };

/** O que a rodada leva além dos itens (só na abertura, ou para atualizar).
 *  `comanda_id`: a comanda que a tela mostrava — se ela fechou ou virou
 *  outra, o servidor responde 409 COMANDA_MUDOU em vez de lançar nela.
 *  `abrir`: a rodada abre comanda nova — se o número já estiver aberto, o
 *  servidor responde 409 COMANDA_JA_ABERTA em vez de juntar na de outro. */
export type ExtrasDaRodada = {
  mesa_id?: string | null; pessoas?: number | null; name?: string | null;
  comanda_id?: string | null; abrir?: boolean;
};

const base = (companyId: string) => "/companies/" + companyId;

export const salaoApi = {
  /** Mesas com as comandas abertas de cada uma, e as do balcão. */
  listar: function (companyId: string) {
    return request<DadosDoSalao>(base(companyId) + "/mesas", { retry: 1 });
  },
  criarMesa: function (companyId: string, dados: { numero: number; nome?: string | null; lugares?: number | null }) {
    return request<{ mesa: Mesa }>(base(companyId) + "/mesas", { method: "POST", body: dados, retry: 0 });
  },
  editarMesa: function (companyId: string, mesaId: string, dados: DadosDaMesa) {
    return request<{ mesa: Mesa }>(base(companyId) + "/mesas/" + mesaId, { method: "PATCH", body: dados, retry: 0 });
  },
  /** Desativa a mesa. Com comanda aberta: 409 MESA_COM_COMANDA. */
  tirarMesa: function (companyId: string, mesaId: string) {
    return request<{ ok?: boolean }>(base(companyId) + "/mesas/" + mesaId, { method: "DELETE", retry: 0 });
  },
  /** Lança uma rodada (abre a comanda se o número não estiver aberto). Mesma
   *  rota e mesma chave de idempotência do addItems do Caixa: a nova
   *  tentativa do mesmo envio não cria rodada. */
  lancarRodada: function (companyId: string, number: number, items: ItemParaAComanda[], extras: ExtrasDaRodada, chave: string) {
    const body: Record<string, unknown> = { items: items };
    if (extras.mesa_id) body.mesa_id = extras.mesa_id;
    if (extras.pessoas) body.pessoas = extras.pessoas;
    if (extras.name) body.name = extras.name;
    if (extras.comanda_id) body.comanda_id = extras.comanda_id;
    if (extras.abrir === true) body.abrir = true;
    return request<{ comanda: Comanda; opened: boolean; added: number; repeated?: boolean }>(
      base(companyId) + "/comandas/" + number + "/items",
      { method: "POST", body: body, retry: 0, headers: { "Idempotency-Key": chave } }
    );
  },
  /** Transferir de mesa (mesa_id null = balcão), mudar pessoas ou nome. */
  mudarComanda: function (companyId: string, number: number, dados: { mesa_id?: string | null; pessoas?: number; name?: string }) {
    return request<{ comanda: Comanda }>(base(companyId) + "/comandas/" + number, { method: "PATCH", body: dados, retry: 0 });
  },
  /** Junta a comanda `origem` na `destino` (devolve a de destino). */
  juntar: function (companyId: string, origem: number, destino: number) {
    return request<{ comanda: Comanda }>(base(companyId) + "/comandas/" + origem + "/juntar", { method: "POST", body: { destino: destino }, retry: 0 });
  },
  /** Couvert da comanda. `unit` 0 tira. Mudar um que já existia exige motivo.
   *  `comanda_id` (29/12/2026): a comanda que o Caixa cobra; se o número já for
   *  de outra, o servidor recusa. O servidor antigo ignora. */
  couvert: function (companyId: string, number: number, dados: { unit: number; pessoas?: number; motivo?: string; comanda_id?: string }) {
    return request<{ comanda: Comanda }>(base(companyId) + "/comandas/" + number + "/couvert", { method: "PUT", body: dados, retry: 0 });
  },
};

/** Chave do react-query do salão de uma loja. */
export function chaveDoSalao(companyId: string) {
  return ["salao", companyId] as const;
}

/** Chave da comanda aberta na conta da mesa. */
export function chaveDaComandaNoSalao(companyId: string, number: number) {
  return ["salao-comanda", companyId, number] as const;
}

/** O backend ainda não tem o Salão (rota nova inexistente) ou o desligou
 *  nesta loja (503 SALAO_UNAVAILABLE)? A tela mostra o aviso de "ainda não
 *  está disponível", não o erro de carregar. */
export function salaoIndisponivel(e: any): boolean {
  if (!e) return false;
  const code = e?.data?.code;
  if (code === "SALAO_UNAVAILABLE") return true;
  return (e.status === 404 || code === "NOT_FOUND") && !code?.startsWith?.("COMANDA");
}
