// ============================================================
// AURA. — Veículos do cliente: API client (Mecânica e Autopeças, fase 1, 19/12/2026)
//
// Rotas /companies/:id/veiculos e /me/veiculos (Aura-backend, migration 521;
// contrato mecanica-fase1-contrato.md). O veículo é do cliente e o cliente é
// do dono: todas as lojas do dono veem e editam.
//
// PRIVACIDADE: a placa NUNCA vai na URL. Busca por placa vai no `q` só desta
// rota (o servidor não grava o q em log), a ficha é aberta pelo id. RENAVAM e
// chassi só existem na ficha (GET /:vid) e no formulário: a lista não traz.
// ============================================================
import { request } from "./api";

export type TipoVeiculo = "carro" | "moto" | "utilitario" | "caminhao" | "outro";
export type Combustivel = "flex" | "gasolina" | "etanol" | "diesel" | "gnv" | "eletrico" | "hibrido" | "outro";

/** Linha da lista (sem RENAVAM e chassi). */
export type VeiculoDaLista = {
  id: string;
  customer_id: string;
  cliente: string | null;
  company_id: string;
  tipo: TipoVeiculo;
  placa: string | null;
  montadora_id: string | null;
  montadora: string | null;
  modelo_id: string | null;
  modelo: string | null;
  versao: string | null;
  ano_fabricacao: number | null;
  ano_modelo: number | null;
  motor: string | null;
  combustivel: Combustivel | null;
  km_atual: number | null;
  atualizado_em?: string | null;
  ultima_visita: string | null;
  visitas: number;
  /** Só no consolidado (/me/veiculos). */
  loja?: string | null;
};

export type VeiculoCompleto = VeiculoDaLista & {
  renavam: string | null;
  chassi: string | null;
  observacoes: string | null;
  criado_em?: string | null;
};

export type OrdemNoHistorico = {
  id: string;
  os_number: number | null;
  loja?: string | null;
  criado_em: string;
  entregue_em: string | null;
  status: string;
  etapa_veiculo: string | null;
  km_entrada: number | null;
  tecnico: string | null;
  reported_issue: string | null;
  diagnosis: string | null;
  servicos: { titulo: string; mecanico: string | null }[];
  pecas: string[];
  pecas_do_cliente: string[];
  feito_fora: { descricao: string; terceiro: string | null }[];
  total: number | string;
  garantia_ate: string | null;
  dono_na_epoca: { id: string; nome: string } | null;
};

export type FichaDoVeiculo = {
  veiculo: VeiculoCompleto;
  cliente: { id: string; nome: string; telefone: string | null; desde: string | null };
  garagem: VeiculoDaLista[];
  historico: OrdemNoHistorico[];
  resumo: { visitas: number; total: number | string; primeira_visita: { em: string; km: number | null } | null };
  transferencias: { id: string; em: string; de: { id: string; nome: string } | null; para: { id: string; nome: string } | null; feita_por: string | null }[];
};

export type CorpoDoVeiculo = {
  customer_id?: string;
  tipo?: TipoVeiculo;
  placa?: string | null;
  renavam?: string | null;
  chassi?: string | null;
  montadora_id?: string | null;
  montadora_nome?: string | null;
  modelo_id?: string | null;
  modelo_nome?: string | null;
  versao?: string | null;
  ano_fabricacao?: number | null;
  ano_modelo?: number | null;
  motor?: string | null;
  combustivel?: Combustivel | null;
  km_atual?: number | null;
  observacoes?: string | null;
};

export type FiltrosDaLista = { q?: string; customer_id?: string; sem_voltar_meses?: number; limit?: number };

export type MontadoraDoCatalogo = { id: string; nome: string; chave: string; apelidos: string[]; da_loja?: boolean };
export type ModeloDoCatalogo = { id: string; montadora_id: string; nome: string; chave: string };

function qs(f: FiltrosDaLista): string {
  const p: string[] = [];
  if (f.q && f.q.trim()) p.push("q=" + encodeURIComponent(f.q.trim()));
  if (f.customer_id) p.push("customer_id=" + encodeURIComponent(f.customer_id));
  if (f.sem_voltar_meses) p.push("sem_voltar_meses=" + f.sem_voltar_meses);
  if (f.limit) p.push("limit=" + f.limit);
  return p.length ? "?" + p.join("&") : "";
}

const base = (companyId: string) => "/companies/" + companyId + "/veiculos";

export const veiculosApi = {
  listar: function (companyId: string, filtros: FiltrosDaLista = {}) {
    return request<{ veiculos: VeiculoDaLista[] }>(base(companyId) + qs(filtros), { retry: 1 });
  },
  /** Visão "Todas as lojas": os veículos de todas as lojas que o usuário vê. */
  listarConsolidado: function (filtros: FiltrosDaLista = {}) {
    return request<{ veiculos: VeiculoDaLista[]; company_count?: number }>("/me/veiculos" + qs(filtros), { retry: 1 });
  },
  catalogo: function (companyId: string) {
    return request<{ montadoras: MontadoraDoCatalogo[]; modelos: ModeloDoCatalogo[] }>(base(companyId) + "/catalogo", { retry: 1 });
  },
  ficha: function (companyId: string, veiculoId: string) {
    return request<FichaDoVeiculo>(base(companyId) + "/" + veiculoId, { retry: 1 });
  },
  criar: function (companyId: string, corpo: CorpoDoVeiculo) {
    return request<FichaDoVeiculo>(base(companyId), { method: "POST", body: corpo, retry: 0 });
  },
  editar: function (companyId: string, veiculoId: string, corpo: CorpoDoVeiculo) {
    return request<FichaDoVeiculo>(base(companyId) + "/" + veiculoId, { method: "PATCH", body: corpo, retry: 0 });
  },
  /** "Passar para este cliente": o histórico vai junto (é do carro). */
  transferir: function (companyId: string, veiculoId: string, customerId: string) {
    return request<FichaDoVeiculo>(base(companyId) + "/" + veiculoId + "/transferir", { method: "POST", body: { customer_id: customerId }, retry: 0 });
  },
  /** "Tirar da garagem": arquiva; o histórico continua guardado. */
  arquivar: function (companyId: string, veiculoId: string) {
    return request<{ ok?: boolean }>(base(companyId) + "/" + veiculoId, { method: "DELETE", retry: 0 });
  },
};
