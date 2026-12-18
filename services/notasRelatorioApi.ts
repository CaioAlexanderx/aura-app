// ============================================================
// AURA. — Relatório de notas fiscais (18/12/2026)
//
//   GET /companies/:id/notas/relatorio/resumo?de&ate&tipos&status
//   GET /companies/:id/notas/relatorio?<mesmos filtros>&formato=pdf|xml
//
// O resumo vai pelo request() de sempre. O arquivo pede o Bearer, então é
// fetch + blob (mesmo jeito do DANFE/XML da NF-e 55 em
// components/nfe55/nfe55Acoes.ts), com uma renovação de token se vier 401.
// Erro sai como ApiError com o texto do backend (RELATORIO_GRANDE,
// PERIODO_INVALIDO...).
// ============================================================
import { request, BASE_URL, ApiError, renovarToken, valorDoXAuraApp } from "./api";
import {
  montarQuery, nomeDoContentDisposition, nomePadraoDoArquivo, MSG_RELATORIO_GRANDE, MSG_SEM_XML, LIMITE_PDF_PADRAO,
  type FiltrosRelatorio, type FormatoRelatorio, type TipoNota, type StatusNota,
} from "@/utils/relatorioNotas";
import { MSG_SEM_CONEXAO, MSG_ERRO_NOSSO, MSG_ERRO_SEM_EXPLICACAO } from "@/utils/mensagensDoApp";

export type ParcelaDoResumo = { quantidade: number; valor: number };

export type ResumoRelatorio = {
  periodo: { de: string; ate: string };
  total: ParcelaDoResumo;
  por_tipo: Record<TipoNota, ParcelaDoResumo>;
  por_status: Record<StatusNota, ParcelaDoResumo>;
  /** Notas do filtro sem XML autorizado guardado (vão no LEIA-ME do .zip). */
  sem_xml: number;
  /** Teto de notas do PDF (acima disso, 422 RELATORIO_GRANDE). 5000 quando não vem. */
  limite_pdf: number;
};

export type ArquivoDoRelatorio = { blob: Blob; nome: string };

const base = (companyId: string) => `/companies/${companyId}/notas/relatorio`;

function parcela(p: any): ParcelaDoResumo {
  return { quantidade: Number(p?.quantidade) || 0, valor: Number(p?.valor) || 0 };
}

/** Normaliza o corpo do /resumo (campos faltando viram zero). */
export function lerResumo(res: any): ResumoRelatorio {
  const pt = res?.por_tipo || {};
  const ps = res?.por_status || {};
  return {
    periodo: { de: String(res?.periodo?.de || ""), ate: String(res?.periodo?.ate || "") },
    total: parcela(res?.total),
    por_tipo: { nfce: parcela(pt.nfce), nfe: parcela(pt.nfe), nfse: parcela(pt.nfse) },
    por_status: {
      autorizada: parcela(ps.autorizada), cancelada: parcela(ps.cancelada),
      rejeitada: parcela(ps.rejeitada), pendente: parcela(ps.pendente),
    },
    sem_xml: Number(res?.sem_xml ?? res?.total?.sem_xml) || 0,
    limite_pdf: Number(res?.limite_pdf) > 0 ? Number(res.limite_pdf) : LIMITE_PDF_PADRAO,
  };
}

async function erroDaResposta(res: Response): Promise<ApiError> {
  let data: any = null;
  try { data = await res.json(); } catch { data = null; }
  const code = (data && data.code) || null;
  let msg = data && data.error ? String(data.error) : "";
  if (!msg && code === "RELATORIO_GRANDE") msg = MSG_RELATORIO_GRANDE;
  if (!msg && code === "SEM_XML") msg = MSG_SEM_XML;
  if (!msg) msg = res.status >= 500 ? MSG_ERRO_NOSSO : MSG_ERRO_SEM_EXPLICACAO;
  return new ApiError(msg, res.status, data, false, code);
}

export const notasRelatorioApi = {
  resumoPath: (companyId: string, f: FiltrosRelatorio) => `${base(companyId)}/resumo?${montarQuery(f)}`,
  arquivoPath: (companyId: string, f: FiltrosRelatorio, formato: FormatoRelatorio) =>
    `${base(companyId)}?${montarQuery(f, formato)}`,

  resumo: async (companyId: string, f: FiltrosRelatorio, signal?: AbortSignal): Promise<ResumoRelatorio> => {
    const res = await request<any>(notasRelatorioApi.resumoPath(companyId, f), { signal, timeout: 20000 });
    return lerResumo(res);
  },

  /**
   * Baixa o arquivo (PDF, ou .zip com os XML). `token` = o da sessão (quem
   * chama lê do store, como em nfe55Acoes). Lança ApiError com o texto do backend.
   */
  baixar: async (
    companyId: string, f: FiltrosRelatorio, formato: FormatoRelatorio, token: string | null,
  ): Promise<ArquivoDoRelatorio> => {
    const url = BASE_URL + notasRelatorioApi.arquivoPath(companyId, f, formato);
    async function pedir(t: string | null): Promise<Response> {
      const headers: Record<string, string> = {};
      if (t) headers.Authorization = "Bearer " + t;
      const app = valorDoXAuraApp();
      if (app) headers["X-Aura-App"] = app;
      try {
        return await fetch(url, { headers });
      } catch {
        throw new ApiError(MSG_SEM_CONEXAO, 0, null, true, "network");
      }
    }
    let res = await pedir(token);
    if (res.status === 401) {
      const r = await renovarToken();
      if (r.status === "ok") res = await pedir(r.token);
    }
    if (!res.ok) throw await erroDaResposta(res);
    const nome = nomeDoContentDisposition(res.headers.get("Content-Disposition")) || nomePadraoDoArquivo(f, formato);
    return { blob: await res.blob(), nome };
  },
};
