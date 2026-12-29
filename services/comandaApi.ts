// ============================================================
// AURA. — Comandas do Caixa: API client (09/10/2026)
//
// Rotas /companies/:id/comandas/* (Aura-backend, migration 368). A comanda é
// identificada pelo NÚMERO que a loja usa no cartão. Fechar não tem rota: o
// Caixa cobra o consumo como uma venda e manda `comanda_id` no POST da venda
// (hooks/useCart.ts) — o backend fecha a comanda junto.
//
// 17/10/2026 (tc-04, Aura-backend migration 392): a venda pode levar só
// alguns itens (comanda_item_ids / comanda_item_qty); a comanda fecha quando
// não sobra item. As leituras passam a trazer só o que falta cobrar, com
// `parcial` e `paid_subtotal`.
//
// 16/12/2026 (Adegas e Bares fase 0, Aura-backend migration 511):
//   · cancelar item e comanda levam o motivo (`reason`) e o servidor grava
//     quem cancelou. O item cancelado não some: vem em `cancelled_items`.
//     Sem motivo, as rotas de antes (o app antigo continua funcionando).
//   · addItems leva uma chave de idempotência (cabeçalho Idempotency-Key),
//     gerada uma vez por envio e reaproveitada nas novas tentativas do
//     mesmo envio: o servidor devolve o primeiro envio (`repeated: true`)
//     em vez de lançar de novo.
// ============================================================
import { request } from "./api";
import type { Comanda, CouvertDaComanda, ItemParaAComanda, MesaDaComanda } from "@/utils/comanda";

export type ComandaResumo = {
  id: string;
  number: number;
  /** Nome opcional (17/10, tc-01). Ausente/null = só o número. */
  name?: string | null;
  status: string;
  opened_at: string;
  /** Itens e total do que FALTA cobrar (com o backend da 392). */
  items_count: number;
  subtotal: number;
  /** 17/10/2026 (tc-04): parte já cobrada numa venda parcial. Ausente =
   *  backend sem cobrança parcial. */
  parcial?: boolean;
  /** Consumo já cobrado (o "já pago" do painel). */
  paid_subtotal?: number;
  /** Salão (migration 512): a mesa e o couvert, para a lista dizer onde a
   *  comanda está e quanto ela vai cobrar. Ausentes = backend sem o Salão. */
  mesa?: MesaDaComanda | null;
  pessoas?: number | null;
  couvert?: CouvertDaComanda | null;
};

const base = (companyId: string) => "/companies/" + companyId + "/comandas";

export const comandaApi = {
  /** Comandas abertas, com quanto cada uma já consumiu. */
  listOpen: function (companyId: string) {
    return request<{ comandas: ComandaResumo[] }>(base(companyId), { retry: 1 });
  },
  /** A comanda ABERTA com este número (404 se não houver). */
  get: function (companyId: string, number: number) {
    return request<{ comanda: Comanda }>(base(companyId) + "/" + number);
  },
  /** Lança consumo. Abre a comanda se o número ainda não estiver aberto.
   *  `name` (opcional, 17/10): grava na abertura; com a comanda já aberta,
   *  troca o nome. Sem `name` o corpo é o de sempre e o nome fica como está.
   *  `chave` (16/12): a mesma em toda nova tentativa deste envio. */
  addItems: function (companyId: string, number: number, items: ItemParaAComanda[], name?: string, chave?: string) {
    return request<{ comanda: Comanda; opened: boolean; added: number; repeated?: boolean }>(
      base(companyId) + "/" + number + "/items",
      {
        method: "POST",
        body: name ? { items: items, name: name } : { items: items },
        retry: 0,
        ...(chave ? { headers: { "Idempotency-Key": chave } } : {}),
      }
    );
  },
  /** Cancela um item (16/12: com motivo; o item fica registrado como
   *  cancelado). Sem motivo, o DELETE de antes. */
  removeItem: function (companyId: string, number: number, itemId: string, motivo?: string) {
    const url = base(companyId) + "/" + number + "/items/" + itemId;
    return motivo
      ? request<{ comanda: Comanda }>(url + "/cancel", { method: "POST", body: { reason: motivo }, retry: 0 })
      : request<{ comanda: Comanda }>(url, { method: "DELETE", retry: 0 });
  },
  cancel: function (companyId: string, number: number, motivo?: string) {
    return request<{ ok: boolean; number: number }>(
      base(companyId) + "/" + number + "/cancel",
      { method: "POST", retry: 0, ...(motivo ? { body: { reason: motivo } } : {}) }
    );
  },
};
