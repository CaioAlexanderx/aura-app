// A legenda da peça acompanha a etiqueta e as chaves: o preço só entra quando
// está na arte. O endereço da loja vai na linha de baixo; com o "Quero essa"
// ligado, o lugar dele é do link que separa a peça.
import { fmtReais } from "@/utils/precoNoCartao";
import type { ArteDeProduto } from "./tipos";

/** ["P","M","G"] → "P, M e G" */
export const juntarComE = (l: string[]) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} e ${l[l.length - 1]}`);

/** O link do "Quero essa" de um produto. `de=status`: a loja vê de onde a reserva veio. */
export const linkDaReserva = (loja: string, produtoId: string) => `${loja.replace(/\/+$/, "")}/quero/${encodeURIComponent(produtoId)}?de=status`;

export function legendaDaPeca(a: ArteDeProduto, reserva?: string | null): string {
  const nome = a.nome.trim().replace(/[.\s]+$/, "");
  const selo = (a.selo || "").trim();
  const tams = (a.tamanhos || []).filter(Boolean);
  const preco = a.preco != null && a.preco > 0 ? a.preco : null;
  // "Só 38" e "Só P e M" já dizem os tamanhos.
  const ultimos = /^só /i.test(selo);
  const texto = [
    ultimos ? `Últimos tamanhos: ${nome}.` : selo ? `${selo}: ${nome}.` : `${nome}.`,
    ultimos ? `${selo}.` : tams.length === 1 ? `Tamanho ${tams[0]}.` : tams.length ? `Tamanhos ${juntarComE(tams)}.` : "",
    preco ? (a.precoDe != null && a.precoDe > preco ? `De ${fmtReais(a.precoDe)} por ${fmtReais(preco)}.` : `${fmtReais(preco)}.`) : "",
  ].filter(Boolean).join(" ");
  // Contato escrito à mão (loja sem link) fica: foi a loja que pediu.
  if (reserva) return [texto, `Para reservar: ${reserva}`, a.loja.link ? "" : a.loja.contato || ""].filter(Boolean).join("\n");
  return [texto, a.loja.link || a.loja.contato || ""].filter(Boolean).join("\n");
}
