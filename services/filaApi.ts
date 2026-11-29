// ============================================================
// filaApi — a fila do dia do WhatsApp (contrato E2, seção 4)
//
// Cliente tipado das rotas /companies/:id/whatsapp/fila… e dos textos da conversa fechada.
// Nada sai pela API do WhatsApp: a lojista envia pelo WhatsApp dela e a Aura só carimba o toque.
// Erros do servidor chegam com `error` (a frase pronta para a tela) e `code`; o 422 dos textos traz `campo`.
// ============================================================
import { request } from "@/services/api";

export type FilaTipo = "parcela" | "aniversario" | "faz_tempo" | "avulso";
export type FilaEstado = "pronta" | "tocada" | "enviada" | "respondeu" | "paga" | "comprou";

export interface FilaItem {
  id: string;
  tipo: FilaTipo;
  estado: FilaEstado;
  nome: string;
  iniciais: string;
  customer_id: string | null;
  telefone: string;
  detalhe: string;
  selo: string;
  texto: string;
  /** false = aniversário com presente sem cupom ainda: o texto de verdade só vem no `abrir`. */
  texto_pronto: boolean;
  tocada_em: string | null;
  enviada_em: string | null;
  enviada_por: "eco" | "manual" | null;
  resposta: { texto: string; em: string } | null;
  resolvida_em: string | null;
}

export interface Presente { tipo: "percent" | "fixed"; valor: number; validade_dias: number }

export interface Fila {
  dia: string;
  montada: boolean;
  proxima_em: string | null;
  conectado: boolean;
  itens: FilaItem[];
  totais: { tudo: number; parcela: number; aniversario: number; faz_tempo: number; avulso: number; prontas: number; feitas: number };
  excedente: { parcela: number; aniversario: number; faz_tempo: number };
  config: { aniversario_quando: "dia" | "semana"; presente: Presente | null; tem_pix: boolean };
}

export interface FilaTexto { chave: string; titulo: string; texto: string; padrao: string; campos: string[]; personalizado?: boolean }

export interface FilaTextos {
  textos: FilaTexto[];
  aniversario_quando: "dia" | "semana";
  presente: Presente | null;
  tem_pix: boolean;
}

export interface TextoDaConversaCampo { key: string; rotulo: string; auto: boolean; valor?: string; exemplo?: string }
export interface TextoDaConversa { key: string; titulo: string; partes: (string | { campo: string })[]; campos: TextoDaConversaCampo[] }

const base = (id: string) => `/companies/${id}/whatsapp/fila`;

export const filaApi = {
  fila: (companyId: string) => request<Fila>(base(companyId), { retry: 0 }),

  /** Carimba o toque (cria o cupom do aniversário, se preciso). Repetível. */
  abrir: (companyId: string, itemId: string) =>
    request<{ item: FilaItem; texto: string; telefone: string }>(`${base(companyId)}/itens/${itemId}/abrir`, { method: "POST", body: {}, retry: 0 }),

  /** "Já enviei". Repetível. */
  enviada: (companyId: string, itemId: string) =>
    request<{ item: FilaItem }>(`${base(companyId)}/itens/${itemId}/enviada`, { method: "POST", body: {}, retry: 0 }),

  /** "Pôr na fila do dia": item avulso de uma conversa. */
  porNaFila: (companyId: string, body: { conversation_id: string; texto: string }) =>
    request<{ item: FilaItem }>(`${base(companyId)}/itens`, { method: "POST", body, retry: 0 }),

  textos: (companyId: string) => request<FilaTextos>(`${base(companyId)}/textos`, { retry: 0 }),

  /** `null` em um texto restaura o padrão. Devolve o mesmo retrato do GET. */
  salvarTextos: (companyId: string, body: { textos?: Record<string, string | null>; aniversario_quando?: "dia" | "semana"; presente?: Presente | null }) =>
    request<FilaTextos>(`${base(companyId)}/textos`, { method: "PUT", body, retry: 0 }),

  /** Os 4 textos para chamar quem está com a conversa fechada. */
  textosDaConversa: (companyId: string, convId: string) =>
    request<{ textos: TextoDaConversa[] }>(`/companies/${companyId}/hub/conversations/${convId}/textos`, { retry: 0 }),
};

/** A frase do servidor (`error`), com um texto humano de reserva. */
export function fraseDoErro(e: any, reserva = "Não consegui falar com o servidor agora. Tente de novo."): string {
  const d = e?.data && typeof e.data === "object" ? e.data : {};
  if (typeof d.error === "string" && d.error.trim()) return d.error.trim();
  return reserva;
}

export function codigoDoErro(e: any): string | null {
  const d = e?.data && typeof e.data === "object" ? e.data : {};
  return d.code || e?.code || null;
}

/** Normaliza os campos do texto: aceita lista de nomes ou de objetos ({ key | nome | rotulo }). */
export function nomesDosCampos(campos: any): string[] {
  if (!Array.isArray(campos)) return [];
  return campos.map((c) => (typeof c === "string" ? c : String(c?.key || c?.nome || c?.rotulo || ""))).filter(Boolean);
}
