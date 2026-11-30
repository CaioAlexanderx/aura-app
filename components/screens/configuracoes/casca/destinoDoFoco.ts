// ============================================================
// Link antigo de Configurações → grupo novo (29/11/2026)
//
// /configuracoes?foco=<chave> continua sendo a forma pública do link (e-mails
// já enviados, banner do sino, guias). Quando a chave mora num grupo, o início
// manda para /configuracoes/<grupo>?foco=<chave> e preserva os outros
// parâmetros (por exemplo ?empresa=<id>). Função pura, sem React.
// ============================================================
import { focoDoParametro, secaoRegistrada } from "@/utils/focoNaSecao";
import { chaveDoParametro, rotaDoGrupo } from "./grupos";

/** /configuracoes/<grupo>?<parâmetros que vieram>, ou null quando o foco não aponta para um grupo. */
export function destinoDoFocoAntigo(params: Record<string, unknown> | null | undefined): string | null {
  const foco = focoDoParametro(params ? params.foco : null);
  const secao = foco ? secaoRegistrada(foco) : null;
  const grupo = secao && secao.grupo ? chaveDoParametro(secao.grupo) : null;
  if (!grupo) return null;
  const q: string[] = [];
  Object.keys(params || {}).forEach((k) => {
    if (k === "grupo") return;
    const v = (params as any)[k];
    (Array.isArray(v) ? v : [v]).forEach((x) => {
      if (typeof x === "string" && x !== "undefined") q.push(encodeURIComponent(k) + "=" + encodeURIComponent(x));
    });
  });
  return rotaDoGrupo(grupo) + (q.length ? "?" + q.join("&") : "");
}
