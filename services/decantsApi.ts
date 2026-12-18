// ============================================================
// AURA. — Decants: API client (Perfumaria, fase 3, 18/12/2026)
//
// Rotas /companies/:id/decants/* e /companies/:id/testers/abrir
// (Aura-backend, migration 519; contrato perfumaria-fase3-contrato.md).
// Aceite e liga/desliga: só a dona (403 DECANTS_SO_DONO). Antes de
// 01/01/2027 o servidor recusa ligar e fracionar (409 DECANTS_ANTES_DE_2027).
// Erros chegam como { error, code } e a tela mostra a frase do servidor.
// ============================================================
import { request } from "./api";
import type { DecantResumo, EstadoDecants, Fracionamento, FrascoAberto, ItemDoCaixa, LotesDoFrasco } from "@/utils/decants";

const base = (companyId: string) => "/companies/" + companyId + "/decants";

export type DecantParaGravar = {
  origem_product_id: string;
  origem_variant_id: string | null;
  ml: number;
  preco: number;
  nome?: string;
  embalagem_product_id?: string | null;
  embalagem_variant_id?: string | null;
};

export type AberturaDoFrasco = {
  product_id: string;
  variant_id: string | null;
  ml_total: number;
  perda_ml: number;
  lote_id?: string | null;
  lote?: string;
  validade?: string;
};

export const decantsApi = {
  estado: (companyId: string) => request<EstadoDecants>(base(companyId), { retry: 1 }),
  aceitar: (companyId: string, versao: string) =>
    request<EstadoDecants>(base(companyId) + "/aceite", { method: "PUT", body: { versao, entendi: true }, retry: 0 }),
  ligar: (companyId: string, ligado: boolean) =>
    request<EstadoDecants>(base(companyId) + "/ligado", { method: "PUT", body: { ligado }, retry: 0 }),
  lista: (companyId: string) => request<{ decants: DecantResumo[]; frascos: FrascoAberto[] }>(base(companyId) + "/lista", { retry: 1 }),
  caixa: (companyId: string) => request<{ itens: ItemDoCaixa[] }>(base(companyId) + "/caixa", { retry: 1 }),
  registro: (companyId: string) => request<{ fracionamentos: Fracionamento[] }>(base(companyId) + "/registro", { retry: 1 }),
  lotes: (companyId: string, productId: string, variantId: string | null) =>
    request<LotesDoFrasco>(base(companyId) + "/lotes?product_id=" + encodeURIComponent(productId) + (variantId ? "&variant_id=" + encodeURIComponent(variantId) : ""), { retry: 1 }),
  criar: (companyId: string, corpo: DecantParaGravar) =>
    request<{ decant: DecantResumo }>(base(companyId), { method: "POST", body: corpo, retry: 0 }),
  editar: (companyId: string, productId: string, corpo: Partial<DecantParaGravar>) =>
    request<{ decant: DecantResumo }>(base(companyId) + "/" + productId, { method: "PUT", body: corpo, retry: 0 }),
  abrirFrasco: (companyId: string, corpo: AberturaDoFrasco) =>
    request<{ frasco: FrascoAberto }>(base(companyId) + "/frascos", { method: "POST", body: corpo, retry: 0 }),
  encerrarFrasco: (companyId: string, frascoId: string, motivo: string) =>
    request<{ frasco: any }>(base(companyId) + "/frascos/" + frascoId + "/encerrar", { method: "POST", body: { motivo }, retry: 0 }),
  abrirTester: (companyId: string, corpo: { product_id: string; variant_id: string; tester_variant_id: string }) =>
    request<{ lembrete: string; custo: number }>("/companies/" + companyId + "/testers/abrir", { method: "POST", body: corpo, retry: 0 }),
};
