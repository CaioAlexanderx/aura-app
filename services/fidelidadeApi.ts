import { request } from "./api";

// ============================================================
// Cartão fidelidade de qualquer loja (Aura-backend: routes/fidelidade.js).
// Sempre de uma loja só. Chave desligada responde 404. O cartão da Barbearia é
// outro e não passa por aqui.
// ============================================================
export type RegraDoCartao = { ligada: boolean; compras: number | null; premio: string | null; desde: string | null };
export type CartaoDoCliente = { compras: number; de: number; faltam: number; completou: boolean; texto: string };
export type EntregaDoMimo = { id: string; premio: string; entregue_em: string; entregue_por: { id: string; nome: string | null } };
export type SituacaoDoCartao = {
  ligada: boolean; customer_id: string; cartao: CartaoDoCliente | null; premio: string | null; ultima_entrega: EntregaDoMimo | null;
};
export type NaListaDoCartao = CartaoDoCliente & { customer_id: string; nome: string; ultima_compra_em: string | null };
export type ListaDoCartao = {
  ligada: boolean; de: number | null; premio: string | null; completaram: number; perto: number; clientes: NaListaDoCartao[];
};

const base = (loja: string) => `/companies/${loja}/fidelidade`;

export const fidelidadeApi = {
  regra: (loja: string) => request<{ regra: RegraDoCartao }>(`${base(loja)}/regra`, { retry: 0 }).then((r) => r.regra),
  /** Campo ausente fica como estava. */
  guardar: (loja: string, corpo: { ligada?: boolean; compras?: number; premio?: string }) =>
    request<{ regra: RegraDoCartao }>(`${base(loja)}/regra`, { method: "PUT", body: corpo, retry: 0 }).then((r) => r.regra),
  lista: (loja: string) => request<ListaDoCartao>(`${base(loja)}/clientes`, { retry: 0 }),
  cliente: (loja: string, cliente: string) => request<SituacaoDoCartao>(`${base(loja)}/clientes/${cliente}`, { retry: 0 }),
  /** Repetir em até 10 minutos devolve a entrega já feita: tentar de novo não entrega duas vezes. */
  entregar: (loja: string, cliente: string) =>
    request<{ repetido: boolean; entrega: EntregaDoMimo; cartao: CartaoDoCliente }>(`${base(loja)}/clientes/${cliente}/entregar`, { method: "POST", body: {}, retry: 0 }),
};
