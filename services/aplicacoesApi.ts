// ============================================================
// AURA. — Em que carro a peça serve: API client (Mecânica e Autopeças, fase 2, 18/12/2026)
//
// Rotas /companies/:id/aplicacoes/* e /me/aplicacoes/indice (Aura-backend,
// migrations 523 e 524; contrato mecanica-fase2-contrato.md). Ler = quem vê
// o Estoque; gravar = quem mexe no Estoque (403 APLICACAO_SEM_PERMISSAO).
// Erros: { error, code } e a tela mostra a frase do servidor.
// ============================================================
import { request } from "./api";
import { corpoDoPutDaPeca, type FichaDaPeca, type IndiceBruto } from "@/utils/aplicacoes";

const base = (companyId: string) => "/companies/" + companyId + "/aplicacoes";

export type MontadoraDoCatalogo = { id: string; nome: string; chave: string; apelidos: string[]; da_loja?: boolean };
export type ModeloDoCatalogo = { id: string; montadora_id: string; nome: string; chave: string };
export type Catalogo = { montadoras: MontadoraDoCatalogo[]; modelos: ModeloDoCatalogo[] };

export type LinhaDaPlanilhaDeVeiculos = {
  linha: number; codigo: string; montadora: string; modelo: string; ano_de: string; ano_ate: string; motor: string;
};
export type ResultadoDaImportacao = {
  batch_id: string; gravadas: number; pecas: number; ja_tinha: number; puladas: { linha: number; motivo: string }[];
};

// O índice inteiro de uma loja grande passa de 1 MB (gzip): mais tempo que o padrão.
const TEMPO_DO_INDICE = 30000;

export const aplicacoesApi = {
  catalogo: function (companyId: string) {
    return request<Catalogo>(base(companyId) + "/catalogo", { retry: 1 });
  },
  /** "Outra montadora": acha pelo nome ou apelido, ou cria na loja. */
  criarMontadora: function (companyId: string, nome: string) {
    return request<{ criada: boolean; montadora: MontadoraDoCatalogo }>(base(companyId) + "/montadoras", { method: "POST", body: { nome }, retry: 0 });
  },
  /** Índice compacto de todas as peças; `montadoraId` = só uma montadora (loja acima do teto). */
  indice: function (companyId: string, montadoraId?: string | null) {
    const qs = montadoraId ? "?montadora_id=" + encodeURIComponent(montadoraId) : "";
    return request<IndiceBruto>(base(companyId) + "/indice" + qs, { retry: 1, timeout: TEMPO_DO_INDICE });
  },
  /** Visão "Todas as lojas": o índice de cada loja que o usuário vê, junto. */
  indiceConsolidado: function (montadoraId?: string | null) {
    const qs = montadoraId ? "?montadora_id=" + encodeURIComponent(montadoraId) : "";
    return request<IndiceBruto>("/me/aplicacoes/indice" + qs, { retry: 1, timeout: TEMPO_DO_INDICE });
  },
  ficha: function (companyId: string, productId: string) {
    return request<FichaDaPeca>(base(companyId) + "/produtos/" + productId, { retry: 1 });
  },
  gravarFicha: function (companyId: string, productId: string, ficha: FichaDaPeca) {
    return request<FichaDaPeca>(base(companyId) + "/produtos/" + productId, { method: "PUT", body: corpoDoPutDaPeca(ficha), retry: 0 });
  },
  importar: function (companyId: string, linhas: LinhaDaPlanilhaDeVeiculos[]) {
    return request<ResultadoDaImportacao>(base(companyId) + "/importar", { method: "POST", body: { linhas }, retry: 0, timeout: 60000 });
  },
  desfazerImportacao: function (companyId: string, batchId: string) {
    return request<{ apagadas: number }>(base(companyId) + "/importacoes/" + encodeURIComponent(batchId), { method: "DELETE", retry: 0 });
  },
};
