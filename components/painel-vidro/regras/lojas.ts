// As lojas no Painel: as pílulas do cabeçalho e as opções de "Em qual loja?".
import { nomeDaLojaDe } from "@/utils/nomeDaLoja";
import type { OpcaoDeLoja } from "../Cabecalho";

type Loja = { id: string; is_primary?: boolean; trade_name?: string | null; legal_name?: string | null; name?: string | null };

/** [a loja | Todas as lojas]. Com uma loja só, nada. */
export function pilulasDeLoja(p: { consolidado: boolean; atual: Loja | null; nomeAtual: string; lojas: Loja[] }): OpcaoDeLoja[] {
  if (p.lojas.length < 2) return [];
  const loja = p.consolidado ? p.lojas.find((l) => l.is_primary) || p.lojas[0] : p.atual;
  if (!loja) return [];
  return [
    { id: loja.id, nome: (p.consolidado ? "" : p.nomeAtual) || nomeDaLojaDe(loja) || "Loja", ativa: !p.consolidado },
    { id: "all", nome: "Todas as lojas", ativa: p.consolidado },
  ];
}
type ModulosDaLoja = { id: string; modulos: Set<string> };
/** As lojas em que a pessoa pode fazer aquilo. */
export const lojasParaAbrir = (lojas: Loja[], porLoja: ModulosDaLoja[], mod: string) => lojas
  .filter((l) => porLoja.some((x) => x.id === l.id && x.modulos.has(mod)))
  .map((l) => ({ id: l.id, nome: nomeDaLojaDe(l) || "Loja" }));
/** O que existe em pelo menos uma loja. */
export const modulosDeAlgumaLoja = (porLoja: ModulosDaLoja[]): Set<string> => new Set(porLoja.flatMap((x) => [...x.modulos]));
