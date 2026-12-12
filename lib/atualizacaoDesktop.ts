// ============================================================
// AURA. — atualização do app para PC, do lado do painel (ap-26).
//
// Criado: 12/12/2026 (ap-26)
//
// A casca (desktop/src/atualizacao.js) baixa a versão nova sozinha, mas
// nunca reinicia no meio de uma venda. Para isso o painel conta:
//   - marcarOcupado(true/false): venda em andamento no Caixa (o
//     usePdvState marca enquanto o carrinho tem item). A casca esquece a
//     marca em 30 min, se o "false" se perder.
//   - avisarSaudavel(): o painel subiu. Sem isso, em dois inícios
//     seguidos, a casca volta para a versão anterior.
// E ouve "Nova versão pronta" pelo useAtualizacaoDesktop().
//
// Fora do app para PC (navegador, celular) tudo aqui não faz nada.
// ============================================================
import { useEffect, useState } from "react";

export type FaseDaAtualizacao = "nenhuma" | "pronta" | "esperando-venda" | "voltando";
export type VistaDaAtualizacao = { fase: FaseDaAtualizacao; versao: string | null };
export type ResultadoDoReinicio = "instalar" | "ocupado" | "avisar" | "esperar" | "nada" | "recusado" | "indisponivel";

type PonteDaAtualizacao = {
  marcarOcupado: (sim: boolean) => void;
  avisarSaudavel: () => void;
  reiniciarAgora: () => Promise<ResultadoDoReinicio>;
  consultar: () => Promise<VistaDaAtualizacao | null>;
  aoMudar: (fn: (v: VistaDaAtualizacao) => void) => () => void;
};

const NENHUMA: VistaDaAtualizacao = { fase: "nenhuma", versao: null };
const FASES: FaseDaAtualizacao[] = ["nenhuma", "pronta", "esperando-venda", "voltando"];

function ponte(w?: any): PonteDaAtualizacao | null {
  const janela = w !== undefined ? w : typeof window !== "undefined" ? window : undefined;
  try {
    const d = janela && janela.auraDesktop;
    const a = d && d.ehDesktop === true ? d.atualizacao : null;
    return a && typeof a.marcarOcupado === "function" ? (a as PonteDaAtualizacao) : null;
  } catch {
    return null;
  }
}

/** Só aceita o formato esperado; o resto vira "nenhuma". */
export function lerVista(v: any): VistaDaAtualizacao {
  if (!v || typeof v !== "object" || !FASES.includes(v.fase)) return NENHUMA;
  const versao = typeof v.versao === "string" && /^[0-9A-Za-z.+-]{1,32}$/.test(v.versao) ? v.versao : null;
  return { fase: v.fase, versao };
}

let ultimoOcupado: boolean | null = null;

/** Venda em andamento (true) ou não (false). Só manda quando muda. */
export function marcarOcupado(sim: boolean, w?: any): void {
  const p = ponte(w);
  if (!p) return;
  const valor = sim === true;
  if (w === undefined && ultimoOcupado === valor) return;
  ultimoOcupado = valor;
  try { p.marcarOcupado(valor); } catch { /* casca antiga: nada */ }
}

/** O painel subiu (raiz montada). */
export function avisarSaudavel(w?: any): void {
  const p = ponte(w);
  if (!p) return;
  try { p.avisarSaudavel(); } catch { /* nada */ }
}

/** Clique em "Reiniciar agora". "ocupado" se ainda houver venda aberta. */
export async function reiniciarAgora(w?: any): Promise<ResultadoDoReinicio> {
  const p = ponte(w);
  if (!p) return "indisponivel";
  try { return await p.reiniciarAgora(); } catch { return "indisponivel"; }
}

/** Assina as mudanças; devolve a função de cancelar. Já consulta o estado atual. */
export function assinarAtualizacao(fn: (v: VistaDaAtualizacao) => void, w?: any): () => void {
  const p = ponte(w);
  if (!p) return () => {};
  let vivo = true;
  let cancelar = () => {};
  try { cancelar = p.aoMudar((v) => { if (vivo) fn(lerVista(v)); }); } catch { /* nada */ }
  p.consultar().then((v) => { if (vivo && v) fn(lerVista(v)); }).catch(() => {});
  return () => { vivo = false; cancelar(); };
}

/** Estado da atualização do app para PC ("nenhuma" fora dele). */
export function useAtualizacaoDesktop(): VistaDaAtualizacao {
  const [vista, setVista] = useState<VistaDaAtualizacao>(NENHUMA);
  useEffect(() => assinarAtualizacao(setVista), []);
  return vista;
}
