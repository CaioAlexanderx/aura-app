// A legenda da peça, com o que a arte mostra e mais nada: o preço só entra
// quando está na arte.
import { fmtReais } from "@/utils/precoNoCartao";
import type { ArteDeProduto } from "./tipos";

/** ["P","M","G"] → "P, M e G" */
export const juntarComE = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);

export function legendaDaPeca(a: ArteDeProduto): string {
  const nome = a.nome.trim().replace(/[.\s]+$/, "");
  const selo = (a.selo || "").trim();
  const tams = (a.tamanhos || []).filter(Boolean);
  const preco = a.preco != null && a.preco > 0 ? a.preco : null;
  return [
    selo && !/^só /i.test(selo) ? `${selo}: ${nome}.` : `${nome}.`,
    tams.length === 1 ? `Tamanho ${tams[0]}.` : tams.length ? `Tamanhos ${juntarComE(tams)}.` : "",
    preco ? (a.precoDe != null && a.precoDe > preco ? `De ${fmtReais(a.precoDe)} por ${fmtReais(preco)}.` : `${fmtReais(preco)}.`) : "",
    a.loja.link || a.loja.contato || "",
  ].filter(Boolean).join("\n");
}
