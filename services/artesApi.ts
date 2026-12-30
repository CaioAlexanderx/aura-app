// GET/PUT /companies/:id/artes/sugestoes: a sugestão de arte do dia (o que
// acabou e o que voltou). Servidor sem a rota: quem chama trata como "nada".
import { request } from "@/services/api";

export type SugestaoDeArte = {
  chave: string;
  motivo: "grade" | "voltou";
  product_id: string;
  nome: string;
  imagem: string | null;
  tamanhos: string[];
  selo: string;
  marca: string;
  preco: number | null;
  preco_de: number | null;
  loja: { company_id: string; nome: string };
};
export type SugestoesDeArte = { ativo: boolean; pode_mudar: boolean; dia: string; itens: SugestaoDeArte[] };

const rota = (loja: string, todas: boolean) => `/companies/${loja}/artes/sugestoes${todas ? "?escopo=grupo" : ""}`;

export const artesApi = {
  sugestoes: (loja: string, todas = false) => request<SugestoesDeArte>(rota(loja, todas), { retry: 0 }),
  querSugestoes: (loja: string, ativo: boolean, todas = false) => request<{ ativo: boolean }>(rota(loja, todas), { method: "PUT", body: { ativo } }),
};
