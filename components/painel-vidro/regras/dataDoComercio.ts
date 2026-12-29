// A próxima data que movimenta o comércio, só quando está perto.
import { diaEMes } from "@/components/calendario-financeiro/regras";
import type { CommercialDateRow } from "@/services/companiesApi";

export const PERTO_DA_DATA_DIAS = 30;

export function proximaData(datas: CommercialDateRow[], adiada: (chave: string) => boolean): CommercialDateRow | null {
  return datas
    .filter((d) => d.days_until >= 0 && d.days_until <= PERTO_DA_DATA_DIAS && !adiada(chaveDaData(d)))
    .sort((a, b) => a.days_until - b.days_until)[0] || null;
}
export const chaveDaData = (d: CommercialDateRow): string => "data." + d.slug + "." + d.date;

/** "O Carnaval", "A Páscoa", "As Festas Juninas". Data criada pela loja fica sem artigo. */
export function comArtigo(d: { name: string; is_custom?: boolean }): { nome: string; plural: boolean } {
  const n = d.name.trim();
  if (d.is_custom) return { nome: n, plural: false };
  if (/^Festas\b/i.test(n)) return { nome: "As " + n, plural: true };
  if (/^(Dia|Natal|Carnaval|Halloween|R[ée]veillon|Corpus)\b/i.test(n)) return { nome: "O " + n, plural: false };
  if (/^(P[áa]scoa|Black|Cyber|Semana|Sexta|Volta|Liquida)/i.test(n)) return { nome: "A " + n.charAt(0).toUpperCase() + n.slice(1), plural: false };
  return { nome: n, plural: false };
}

export function tituloDaData(d: CommercialDateRow): string {
  const a = comArtigo(d);
  const verbo = a.plural ? " são " : " é ";
  if (d.days_until <= 0) return a.nome + verbo + "hoje"; // NOVO (fora do mockup)
  if (d.days_until === 1) return a.nome + verbo + "amanhã"; // NOVO (fora do mockup)
  return a.nome + verbo + "em " + d.days_until + " dias";
}

/** Sem a ferramenta de promoção, a pergunta não aparece (nem o botão). */
export function textoDaData(d: CommercialDateRow, podePromocao: boolean): string {
  const cai = (comArtigo(d).plural ? "Caem" : "Cai") + " em " + diaEMes(d.date) + ".";
  return podePromocao ? cai + " Quer preparar uma promoção? Você escolhe os produtos e os preços." : cai;
}
