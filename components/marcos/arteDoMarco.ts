// O "Guardar" do marco (30/12/2026): abre a arte para postar ou baixar (ver
// FolhaDoMarco) e devolve `true` se a pessoa ficou com ela. Só então o marco
// fica guardado e o cartão se despede. A frase é o título já aprovado do marco,
// e nunca leva valor em reais.
import type { Marco, MarcosDaLoja } from "@/services/marcosApi";
import { useArteDoMarco } from "@/stores/arteDoMarco";
import { TEXTOS_MARCOS as T } from "./regras";

export type ArteDoMarco = (m: MarcosDaLoja, loja: { id: string; nome: string }) => Promise<boolean>;

/** Dez produtos não tem "Guardar": o cartão dele leva à loja online e às etiquetas. */
const FRASES: Partial<Record<Marco, string>> = { primeira_venda: T.primeiraVenda + ".", terceiro_dia: T.terceiroDia + "." };

export const arteDoMarco: ArteDoMarco | null = (m, loja) => {
  const frase = m.mostrar ? FRASES[m.mostrar] : undefined;
  return frase ? useArteDoMarco.getState().pedir({ loja: loja.id, arte: { tipo: "frase", frase } }) : Promise.resolve(false);
};
