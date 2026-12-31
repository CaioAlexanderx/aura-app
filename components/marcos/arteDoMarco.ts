// O "Ver a arte" do marco (30/12/2026): abre a arte para postar ou baixar (ver
// FolhaDoMarco) e devolve `true` se a pessoa ficou com ela. Só então o marco
// fica guardado e o cartão se despede. A frase é o título já aprovado do marco,
// e nunca leva valor em reais.
import type { Marco, MarcosDaLoja, OutraArteDeMarco } from "@/services/marcosApi";
import type { ArteDeFrase } from "@/utils/arte/tipos";
import { useArteDoMarco } from "@/stores/arteDoMarco";
import { TEXTOS_MARCOS as T } from "./regras";

export type ArteDoMarco = (m: MarcosDaLoja, loja: { id: string; nome: string }) => Promise<boolean>;

/** Dez produtos não tem "Ver a arte": o cartão dele leva à loja online e às etiquetas. */
export const ARTES_DE_MARCO: Partial<Record<Marco | OutraArteDeMarco, Omit<ArteDeFrase, "loja">>> = {
  primeira_venda: { tipo: "frase", frase: T.primeiraVenda + "." },
  terceiro_dia: { tipo: "frase", frase: T.terceiroDia + "." },
  um_ano_de_loja: { tipo: "frase", frase: T.umAnoDeLoja + ".", apoio: "A gente agradece cada visita.", letra: 54 },
  centesima_venda: { tipo: "frase", frase: "Cem vendas. A gente agradece.", letra: 36 },
  loja_online: { tipo: "frase", frase: "Agora também pelo site.", letra: 36 },
};

export const arteDoMarco: ArteDoMarco | null = (m, loja) => {
  const arte = m.mostrar ? ARTES_DE_MARCO[m.mostrar] : undefined;
  const outras = (m.outras || []).flatMap((o) => ARTES_DE_MARCO[o] || []);
  return arte ? useArteDoMarco.getState().pedir({ loja: loja.id, arte, outras }) : Promise.resolve(false);
};
