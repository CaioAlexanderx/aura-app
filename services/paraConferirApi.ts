// ============================================================
// AURA. — Para conferir (ap-34): as rotas do Aura-backend#1250
//
// Sempre em /companies/:id (multi-CNPJ: o consolidado chama uma vez por loja):
//   GET  /sync/pendencias                 lista (situacao=aberta|conferida, device_id, limit, antes)
//   GET  /sync/pendencias/resumo          { abertas } para o número do menu
//   POST /sync/pendencias/:opId/conferir  marca como conferida (dono, admin ou Estoque; idempotente)
//
// Antes do backend entrar, as rotas voltam 404 "Rota nao encontrada": a tela
// trata como lista vazia (hooks/useParaConferir), nunca como erro vermelho.
// ============================================================
import { request } from "./api";

export type Pendencia = { tipo: string; [campo: string]: any };

export type ItemParaConferir = {
  op_id: string;
  tipo: string;
  status: "pendente" | "rejeitada" | string;
  recebido_em: string | null;
  feito_em: string | null;
  aparelho: { device_id: string; nome: string | null } | null;
  enviado_por_nome: string | null;
  venda: { id: string; numero: number | null; total: number | null; status: string | null; cliente_nome: string | null } | null;
  pendencias: Pendencia[];
  /** Só na rejeitada: o total pago e os itens que o aparelho mandou. */
  resumo: { total: number | null; itens: { nome: string | null; product_id: string | null; quantidade: number | null }[] } | null;
  conferido_em: string | null;
  conferido_por_nome: string | null;
};

export type RespostaDaLista = {
  pronto: boolean | "sem_conferencia";
  itens: ItemParaConferir[];
  /** Só na 1ª página das abertas. */
  abertas: number | null;
  contagem: Record<string, number>;
  aparelhos: { device_id: string; nome: string }[];
  proximo: string | null;
  pode_conferir: boolean;
};

export type RespostaDoConferir = { op_id: string; conferido_em: string; conferido_por_nome: string | null; ja_estava: boolean };

export type Situacao = "aberta" | "conferida";

function rota(companyId: string, resto = ""): string {
  return "/companies/" + encodeURIComponent(companyId) + "/sync/pendencias" + resto;
}

export const paraConferirApi = {
  listar: (companyId: string, f: { situacao?: Situacao; deviceId?: string | null; antes?: string | null; limit?: number } = {}): Promise<RespostaDaLista> => {
    const q: string[] = [];
    if (f.situacao) q.push("situacao=" + f.situacao);
    if (f.deviceId) q.push("device_id=" + encodeURIComponent(f.deviceId));
    if (f.antes) q.push("antes=" + encodeURIComponent(f.antes));
    if (f.limit) q.push("limit=" + f.limit);
    return request<RespostaDaLista>(rota(companyId, q.length ? "?" + q.join("&") : ""), { retry: 1 });
  },
  resumo: (companyId: string): Promise<{ abertas: number; pode_conferir: boolean }> =>
    request(rota(companyId, "/resumo"), { retry: 1 }),
  /** Uma tentativa: a pessoa vê o erro no cartão e decide. */
  conferir: (companyId: string, opId: string): Promise<RespostaDoConferir> =>
    request<RespostaDoConferir>(rota(companyId, "/" + encodeURIComponent(opId) + "/conferir"), { method: "POST", retry: 0 }),
};
