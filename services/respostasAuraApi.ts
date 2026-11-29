// ============================================================
// respostasAuraApi — "Respostas da Aura" do WhatsApp (contrato E4)
//
// GET/PUT /companies/:id/whatsapp/respostas-aura. Quatro opções, todas nascem desligadas:
//   parcelas, pix, comprovante e horario ({ ligada, disponivel, motivo }; o horário traz `detalhe`: o texto
//   exato que a cliente vai ler). Ligar uma opção indisponível volta 422 com a frase pronta em `error`.
// 403 = dojô ou sem WhatsApp; 409 = schema ainda não aplicado; 404 = servidor sem a rota (a aba não aparece).
// ============================================================
import { request } from "@/services/api";

export type ChaveResposta = "parcelas" | "pix" | "comprovante" | "horario";
export const CHAVES_RESPOSTA: readonly ChaveResposta[] = ["parcelas", "pix", "comprovante", "horario"];

export interface OpcaoResposta {
  ligada: boolean;
  disponivel: boolean;
  /** Por que não dá para ligar ("Cadastre a chave Pix em Canal digital."). */
  motivo?: string | null;
  /** Só no horário: o texto que a cliente vai ler. */
  detalhe?: string | null;
}

export interface RespostasAura {
  opcoes: Partial<Record<ChaveResposta, OpcaoResposta>>;
}

const base = (id: string) => `/companies/${id}/whatsapp/respostas-aura`;

export const respostasAuraApi = {
  ler: (companyId: string) => request<RespostasAura>(base(companyId), { retry: 0 }),
  salvar: (companyId: string, body: Partial<Record<ChaveResposta, boolean>>) =>
    request<RespostasAura>(base(companyId), { method: "PUT", body, retry: 0 }),
};
