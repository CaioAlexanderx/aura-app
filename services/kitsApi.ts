// ============================================================
// AURA. — Kits e presentes: API client (Perfumaria, fase 2, 18/12/2026)
//
// Rotas /companies/:id/kits/* (Aura-backend, migration 517; contrato
// perfumaria-fase2-contrato.md). Escrever pede a permissão do Estoque; ler,
// a de consulta. Erros chegam como { error | message, code? } e a tela
// mostra a frase do servidor (utils/kits.mensagemDoErro). Montar sem
// componente suficiente: 409 KIT_SEM_COMPONENTES.
// ============================================================
import { request } from "./api";
import type { ItemDoKitApi, KitDetalhe, KitParaGravar, KitResumo } from "@/utils/kits";

const base = (companyId: string) => "/companies/" + companyId + "/kits";

export const kitsApi = {
  listar: function (companyId: string) {
    return request<{ kits: KitResumo[] }>(base(companyId), { retry: 1 });
  },
  abrir: function (companyId: string, kitId: string) {
    return request<{ kit: KitDetalhe & { itens?: ItemDoKitApi[] }; itens?: ItemDoKitApi[] }>(base(companyId) + "/" + kitId, { retry: 1 });
  },
  criar: function (companyId: string, corpo: KitParaGravar) {
    return request<{ kit: KitDetalhe }>(base(companyId), { method: "POST", body: corpo, retry: 0 });
  },
  editar: function (companyId: string, kitId: string, corpo: KitParaGravar) {
    return request<{ kit: KitDetalhe }>(base(companyId) + "/" + kitId, { method: "PUT", body: corpo, retry: 0 });
  },
  apagar: function (companyId: string, kitId: string) {
    return request<any>(base(companyId) + "/" + kitId, { method: "DELETE", retry: 0 });
  },
  montar: function (companyId: string, kitId: string, quantidade: number) {
    return request<any>(base(companyId) + "/" + kitId + "/montar", { method: "POST", body: { quantidade }, retry: 0 });
  },
  desmontar: function (companyId: string, kitId: string, quantidade: number) {
    return request<any>(base(companyId) + "/" + kitId + "/desmontar", { method: "POST", body: { quantidade }, retry: 0 });
  },
};
