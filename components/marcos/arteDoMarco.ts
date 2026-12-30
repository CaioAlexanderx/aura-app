// Ponto de encaixe do "Guardar" (30/12/2026): a imagem do marco é das artes
// (components/artes). Enquanto isto for null, o botão não existe. Quando houver
// a imagem, troque pelo que a gera e devolva `true` se a pessoa ficou com ela:
// só então o marco fica guardado e o cartão se despede.
import type { MarcosDaLoja } from "@/services/marcosApi";

export type ArteDoMarco = (m: MarcosDaLoja, loja: { id: string; nome: string }) => Promise<boolean>;

export const arteDoMarco: ArteDoMarco | null = null;
