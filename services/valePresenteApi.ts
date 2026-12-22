// ============================================================
// AURA. — Vale-presente: chamadas do servidor (22/12/2026)
//
// O vale vale só na loja que vendeu: toda chamada é da loja aberta (não existe
// rota /me/* de vale). Vender e usar vão no POST /pdv/sale (services/pdvApi,
// `valesNoCorpo` e `pagamentosDosVales` de utils/valePresente.ts) e, na troca,
// no POST /pdv/troca (services/trocaApi, `linhaDoValeNaTroca` abaixo). As
// configurações são duas chaves do pdv_settings (vale_presente_enabled e
// vale_presente_validade_meses): pdvSettingsApi.get/save, que já é parcial.
// ============================================================
import { request, BASE_URL } from "./api";
import { METODO_VALE, type ValeDevolvido, type ValePresente, type ValeUsado, type ValesDaVenda } from "@/utils/valePresente";

/** `vale_presente` do GET /sales/:id (ausente quando a venda não tem vale). */
export type ValePresenteNoDetalhe = {
  vendidos: (ValePresente & { cancelado?: boolean })[];
  usados: (ValeUsado & { cancelado?: boolean })[];
  devolvidos: (ValeDevolvido & { cancelado?: boolean })[];
  /** Como o vale vendido foi pago (não está em `payments` da venda). */
  pagamentos: { method: string; amount: number }[];
  comprador?: { id: string; name: string | null };
};

/** `vale_presente` da resposta do POST /pdv/troca (ausente sem vale). */
export type ValePresenteNaTroca = {
  usados: ValeUsado[];
  devolvidos: ValeDevolvido[];
  /** A devolução cobriu tudo: "O vale-presente não foi usado". */
  nao_usado: boolean;
};

/** `vale_presente_devolve` de uma venda da busca da troca: a parte que volta
 *  para o mesmo vale, sem opção de dinheiro ou Pix. */
export type ValePresenteDevolve = { valor: number; codigo: string };

/** `vale_presente` da resposta do cancelamento da venda. */
export type ValePresenteNoEstorno = { vales_cancelados: number; saldo_devolvido: number; devolucao_desfeita: number };

/** Linha de payment_splits da troca (lá o campo é `amount`). */
export type LinhaDoValeNaTroca = { method: typeof METODO_VALE; amount: number; codigo: string; aceitar_vencido: boolean };

export function linhaDoValeNaTroca(vale: Pick<ValePresente, "codigo">, valor: number, aceitarVencido = false): LinhaDoValeNaTroca {
  return { method: METODO_VALE, amount: Math.round(valor * 100) / 100, codigo: vale.codigo, aceitar_vencido: aceitarVencido };
}

export type HtmlDoVale = { ok: true; html: string } | { ok: false; status: number };

/** Caminhos do papel (HTML, com Bearer — como o /print/receipt). */
export const caminhosDoVale = {
  /** Só o papel dos vales vendidos na venda: "Imprimir vale-presente" e a 2ª via. */
  papel: (companyId: string, saleId: string, opts?: { format?: "80" | "58"; autoprint?: boolean }) =>
    "/companies/" + companyId + "/print/vale-presente/" + saleId +
    "?format=" + (opts?.format || "80") + (opts?.autoprint ? "&autoprint=1" : ""),
};

/** Acrescenta ?vale=1 à URL do cupom: o cupom e, depois do corte, o papel de
 *  cada vale. Sem vale na venda não muda nada. */
export function comValeNoCupom(url: string): string {
  return url + (url.includes("?") ? "&" : "?") + "vale=1";
}

export const valePresenteApi = {
  /** Consulta antes de usar. Aceita o código como foi digitado ou bipado.
   *  Vencido volta com `vencido: true`; as recusas viram ApiError com
   *  `data.code` (utils/valePresente.avisoDoErro). Não reserva saldo. */
  consultar: async function(companyId: string, codigo: string): Promise<ValePresente> {
    const r = await request<{ vale_presente: ValePresente }>(
      "/companies/" + companyId + "/pdv/vale-presente/" + encodeURIComponent(String(codigo || "").trim()),
      { retry: 0, timeout: 8000 },
    );
    return r.vale_presente;
  },

  /** O papel do vale (1ª e 2ª via). 404 = a venda não tem vale vivo. */
  papelHtml: async function(companyId: string, saleId: string, token: string | null, opts?: { format?: "80" | "58"; autoprint?: boolean }): Promise<HtmlDoVale> {
    const resp = await fetch(BASE_URL + caminhosDoVale.papel(companyId, saleId, opts), {
      headers: token ? { Authorization: "Bearer " + token } : {},
    });
    return resp.ok ? { ok: true, html: await resp.text() } : { ok: false, status: resp.status };
  },
};

/** O bloco `vale_presente` da resposta do POST /pdv/sale (null = sem vale). */
export function valesDaResposta(resposta: any): ValesDaVenda | null {
  const v = resposta?.vale_presente;
  if (!v || typeof v !== "object") return null;
  const vendidos = Array.isArray(v.vendidos) ? v.vendidos : [];
  const usados = Array.isArray(v.usados) ? v.usados : [];
  return vendidos.length || usados.length ? { vendidos, usados } : null;
}
