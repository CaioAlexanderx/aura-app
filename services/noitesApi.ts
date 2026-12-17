// ============================================================
// AURA. — Noites com música ao vivo: API client (Adegas e Bares, fase 3)
//
// Rotas /companies/:id/noites/* (Aura-backend, migration 514; contrato
// fase3-contrato.md, 16/12/2026). Plano Negócio e comanda ligada: o backend
// confere o gate; a tela também.
//
// Cancelar é o DELETE: o servidor grava `cancelada_em` e a noite sai da
// lista (resposta `{ ok: true, noite }`). Sem as rotas no ar (backend
// antigo) as leituras dão 404, e sem a migration 503 NOITES_UNAVAILABLE: a
// tela mostra um aviso curto e não quebra (hooks/useNoites.ts).
// ============================================================
import { request } from "./api";
import type { Noite, NoiteParaGravar, ResultadoDaNoite } from "@/utils/noites";

const base = (companyId: string) => "/companies/" + companyId + "/noites";

export const noitesApi = {
  /** Noites entre `de` e `ate` (YYYY-MM-DD), sem as canceladas. */
  listar: function (companyId: string, de: string, ate: string) {
    return request<{ noites: Noite[] }>(base(companyId) + "?de=" + de + "&ate=" + ate, { retry: 1 });
  },
  criar: function (companyId: string, corpo: NoiteParaGravar) {
    return request<{ noite: Noite }>(base(companyId), { method: "POST", body: corpo, retry: 0 });
  },
  editar: function (companyId: string, noiteId: string, corpo: Partial<NoiteParaGravar>) {
    return request<{ noite: Noite }>(base(companyId) + "/" + noiteId, { method: "PATCH", body: corpo, retry: 0 });
  },
  cancelar: function (companyId: string, noiteId: string) {
    // comandas_sem_couvert: quantas comandas abertas perderam o couvert da noite (ausente = backend de antes).
    return request<{ ok: boolean; noite: Noite; comandas_sem_couvert?: number }>(base(companyId) + "/" + noiteId, { method: "DELETE", retry: 0 });
  },
  resultado: function (companyId: string, noiteId: string) {
    return request<ResultadoDaNoite>(base(companyId) + "/" + noiteId + "/resultado", { retry: 1 });
  },
};
