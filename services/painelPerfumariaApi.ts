// ============================================================
// AURA. — Painel da perfumaria (Perfumaria fase 6, 18/12/2026)
//
// Contrato perfumaria-fase6-contrato.md (backend: sem migration,
// src/services/painelPerfumaria.js). Rota:
//   GET /companies/:id/perfumaria/painel?periodo=mes|30|90|365&escopo=loja|grupo
// Quem não vê custo recebe margem e valores a custo em null
// (pode_ver_custo: false) e marcas_margem vazia.
// ============================================================
import { request } from "@/services/api";

export type PeriodoDoPainel = "mes" | "30" | "90" | "365";

export type MarcaVendas = { marca: string | null; faturamento: number; parte: number; outras?: boolean };
export type MarcaMargem = { marca: string; margem: number; faturamento: number };
export type ItemVendido = { nome: string; vendidos: number; faturamento: number; loja?: string };
export type ItemVaiFaltar = { nome: string; dias: number; estoque: number; loja?: string };
export type ItemParado = { nome: string; estoque: number; dias_sem_vender: number | null; valor_custo: number | null; loja?: string };
// valor_custo null: quem não vê custo, ou tudo sem custo (nunca R$ 0).
// sem_custo: unidades sem custo cadastrado (null para quem não vê custo).
export type UnidadesEValor = { unidades: number; valor_custo: number | null; sem_custo?: number | null };

export type RespostaPainelPerfumaria = {
  periodo: { chave: PeriodoDoPainel; de: string; ate: string; dias: number };
  escopo: "loja" | "grupo";
  pode_ver_custo: boolean;
  marcas_vendas: MarcaVendas[];
  marcas_margem: MarcaMargem[];
  mais_vendidos: ItemVendido[];
  vai_faltar: ItemVaiFaltar[];
  parados: { dias: number; produtos: number; itens: number; valor_custo: number | null; sem_custo: number | null; lista: ItemParado[] };
  validade: { controle: boolean; vencidos: UnidadesEValor; ate_60: UnidadesEValor };
  testers: UnidadesEValor;
  kits: { vendidos: number; faturamento: number; margem: number | null; top: ItemVendido[] };
};

export const painelPerfumariaApi = {
  doPainel: (cid: string, periodo: PeriodoDoPainel, grupo: boolean) =>
    request<RespostaPainelPerfumaria>(
      "/companies/" + cid + "/perfumaria/painel?periodo=" + periodo + "&escopo=" + (grupo ? "grupo" : "loja"),
      { retry: 1 }
    ),
};
