// /companies/:id/reservas: o "Quero essa" do lado da loja. A Aura não envia
// nada a ninguém: `mensagem` é o texto pronto para a loja mandar.
import { request } from "@/services/api";

export type Reserva = {
  id: string;
  nome: string;
  /** Com o 55 na frente. */
  telefone: string;
  criado_em: string;
  vence_em: string;
  origem: string | null;
  produto: { id: string; nome: string; foto: string | null };
  variant_id: string | null;
  tamanho: string | null;
  cor: string | null;
  rotulo: string | null;
  /** Nome da loja onde a peça está, quando não é a que recebeu a reserva. */
  peca_em: string | null;
  /** Por ordem de chegada: com 1 no estoque e 2 reservas, a segunda é false. */
  tem_no_estoque?: boolean;
  mensagem: string;
};
/** Em ordem de vencimento. `pode_mudar_prazo`: quem tem Estoque. */
export type ReservasDaLoja = { prazo_horas: number; pode_mudar_prazo: boolean; itens: Reserva[] };
type Mudou = { id: string; situacao: string; vence_em: string };

const rota = (loja: string, resto = "") => `/companies/${loja}/reservas${resto}`;
const post = (loja: string, resto: string, body: object = {}) => request<Mudou>(rota(loja, resto), { method: "POST", body, retry: 0 });

export const reservasApi = {
  listar: (loja: string) => request<ReservasDaLoja>(rota(loja), { retry: 0 }),
  /** O link desta peça abre? Vale para quem tem Vendas, Caixa ou Estoque. */
  link: (loja: string, produtoId: string) => request<{ abre: boolean }>(rota(loja, `/link/${encodeURIComponent(produtoId)}`), { retry: 0 }),
  cancelar: (loja: string, id: string) => post(loja, `/${id}/cancelar`),
  condicional: (loja: string, id: string) => post(loja, `/${id}/condicional`),
  /** A venda já feita. O caminho comum é `reserva_id` no POST da venda. */
  venda: (loja: string, id: string, venda: string) => post(loja, `/${id}/venda`, { sale_id: venda }),
  estender: (loja: string, id: string, horas: number) => post(loja, `/${id}/estender`, { horas }),
  mudarPrazo: (loja: string, horas: number) => request<{ prazo_horas: number }>(rota(loja, "/prazo"), { method: "PUT", body: { horas }, retry: 0 }),
};
