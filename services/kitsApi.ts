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

/** O que um kit montado na hora tira do estoque, por id do kit. */
export type ItensDosKits = Record<string, Array<{ product_id: string; variant_id: string | null; quantidade: number; nome: string }>>;

/**
 * 29/12/2026 (qa-pf-01): os itens de cada kit, para o aviso de vencido somar
 * o que sai avulso e dentro de kit. Kit que não abriu fica de fora: vale a
 * conta do próprio kit, que o servidor já manda.
 */
export async function lerItensDosKits(companyId: string, kitIds: string[]): Promise<ItensDosKits> {
  const saida: ItensDosKits = {};
  await Promise.all(kitIds.map(async function (id) {
    try {
      const r = await kitsApi.abrir(companyId, id);
      const itens = (r && (r.itens || (r.kit && r.kit.itens))) || [];
      saida[id] = itens.map((i) => ({
        product_id: String(i.product_id),
        variant_id: i.variant_id ? String(i.variant_id) : null,
        quantidade: Number(i.quantidade) || 0,
        nome: [i.nome, i.apresentacao].filter(Boolean).join(" · "),
      }));
    } catch { /* segue com a conta do próprio kit */ }
  }));
  return saida;
}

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
