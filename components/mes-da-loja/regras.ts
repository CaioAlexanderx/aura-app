// ============================================================
// AURA. — O mês da loja: contas e textos (30/12/2026)
// Mockup aprovado: F6-O-mes-da-loja.
//
// O que vira arte nunca leva valor em reais, nem o que alguém escreveu no nome
// do produto.
// ============================================================
import { DIAS_CURTOS, NOMES_DOS_MESES, diaDaSemana } from "@/components/calendario-financeiro/regras";
import { faixaDaHora } from "@/components/marcos/regras";
import type { MesDaLoja } from "@/services/mesDaLojaApi";
import type { ArteDeFrase, ArteDeLista } from "@/utils/arte/tipos";

export const MOD_MES_DA_LOJA = "painel.mes_da_loja";
export const ROTA_MES_DA_LOJA = "/mes-da-loja";
/** O aviso fica no Painel do dia 1º ao dia 7. */
export const DIAS_NO_PAINEL = 7;
/** Com menos nomes que isso, não há lista das mais vendidas. */
const MINIMO_NA_LISTA = 3;
/** Abaixo disso, a loja não posta quantas vendas fez: não há arte com o número. */
export const MINIMO_PARA_O_NUMERO = 50;

export type ArteDoMes = Omit<ArteDeLista, "loja"> | Omit<ArteDeFrase, "loja">;

/** "2027-01-15" → "2026-12". */
export function mesAnterior(hoje: string): string {
  const [ano, mes] = hoje.split("-").map(Number);
  return mes === 1 ? `${ano - 1}-12` : `${ano}-${String(mes - 1).padStart(2, "0")}`;
}
export const naJanelaDoPainel = (hoje: string): boolean => Number(hoje.slice(8, 10)) <= DIAS_NO_PAINEL;
export const nomeDoMes = (mes: string): string => NOMES_DOS_MESES[Number(mes.slice(5, 7)) - 1];

/** "Seg, 1º de fev · Ateliê Marê" */
export function metaDoMes(hoje: string, loja: string): string {
  const dia = Number(hoje.slice(8, 10));
  return [`${DIAS_CURTOS[diaDaSemana(hoje)]}, ${dia === 1 ? "1º" : dia} de ${nomeDoMes(hoje).slice(0, 3)}`, loja].filter(Boolean).join(" · ");
}

/** Depois do número: medida, porcentagem ou "x" ("1,38 x 1,88"). Aí não é preço. */
const E_MEDIDA = /^\s*(?:%|"|(?:m|m²|m2|cm|mm|mt|mts|metros?|l|lt|lts|litros?|ml|kg|g|gr|mg|pol|polegadas?|x|×)(?![a-zà-ú]))/i;

/**
 * Tira do nome o que é dinheiro: "Blusa R$ 59,90", "Blusa 59.90" e "Blusa 59
 * reais" viram "Blusa". Medida fica ("Toalha 1,40 m").
 */
export function semReais(nome: string): string {
  return nome
    .replace(/(?:R\s?|US)?\$\s*\d[\d.,]*|R\$/gi, " ")
    .replace(/\d[\d.,]*\s*reais(?![a-zà-ú])/gi, " ")
    .replace(/(^|[\s(])\d{1,3}(?:[.,]?\d{3})*[.,]\d{2}(?![\d]|[.,]\d)/g, (achado, antes: string, onde: number, tudo: string) =>
      E_MEDIDA.test(tudo.slice(onde + achado.length)) || /\d\s*[x×]\s*$/i.test(tudo.slice(0, onde + antes.length)) ? achado : antes)
    .replace(/\(\s*\)/g, " ")
    .replace(/\s+/g, " ")
    .replace(/^[\s,;:·-]+|[\s,;:·-]+$/g, "");
}

export const nomesDasMaisVendidas = (m: MesDaLoja): string[] => {
  const nomes = m.mais_vendidas.map((p) => semReais(p.nome)).filter(Boolean).slice(0, 5);
  return nomes.length >= MINIMO_NA_LISTA ? nomes : [];
};
/** Dos produtos, em qualquer loja: "as mais vendidas" seria das peças de roupa. */
export const tituloDaLista = (quantas: number): string => `Os ${quantas} mais vendidos`;

/** As artes de "Para postar", na ordem do mockup. "A gente agradece" sempre existe. */
export function artesDoMes(m: MesDaLoja): ArteDoMes[] {
  const mes = nomeDoMes(m.mes);
  const nomes = nomesDasMaisVendidas(m);
  return [
    ...(nomes.length ? [{ tipo: "lista" as const, titulo: `${tituloDaLista(nomes.length)} de ${mes}`, itens: nomes }] : []),
    ...(m.vendas >= MINIMO_PARA_O_NUMERO ? [{ tipo: "frase" as const, frase: `${m.vendas.toLocaleString("pt-BR")} vendas em ${mes}` }] : []),
    { tipo: "frase", frase: "A gente agradece", letra: 44 },
  ];
}

/** "das 10h às 11h" */
export const fraseDaHoraCheia = (m: MesDaLoja): string => (m.hora_cheia ? faixaDaHora(m.hora_cheia.hora) : "");
export function arteDaHora(m: MesDaLoja): ArteDoMes {
  const f = fraseDaHoraCheia(m);
  return { tipo: "frase", frase: f.charAt(0).toUpperCase() + f.slice(1), apoio: `A hora mais cheia de ${nomeDoMes(m.mes)}.` };
}

export type BarraDaHora = { hora: number; vendas: number; altura: number; cheia: boolean; rotulo: string };
/** Da primeira à última hora com venda. Com muitas horas, só parte dos rótulos aparece, e o da mais cheia sempre. */
export function barrasDaHora(m: MesDaLoja): BarraDaHora[] {
  const h = m.hora_cheia;
  if (!h) return [];
  const vendas = new Map(h.por_hora.map((x) => [x.hora, x.vendas]));
  const horas = [...vendas.keys()];
  const de = Math.min(...horas);
  const n = Math.max(...horas) - de + 1;
  const pico = vendas.get(h.hora) || 1;
  const passo = Math.ceil(n / 7);
  return Array.from({ length: n }, (_, i) => {
    const hora = de + i;
    const v = vendas.get(hora) || 0;
    return { hora, vendas: v, altura: v / pico, cheia: hora === h.hora, rotulo: (hora - h.hora) % passo === 0 ? `${hora}h` : "" };
  });
}

export const TEXTOS_DO_MES = {
  hora: "Hora mais cheia",
  novidade: "Novidade mais vendida",
  verArte: "Ver a arte",
  paraPostar: "Para postar",
  postar: "Postar",
  artePronta: "A arte para postar já está pronta.",
  outras: "Outras artes do mês",
  nunca: "A arte nunca mostra valores em reais.",
  verMes: "Ver o mês",
  falhou: "Não deu para abrir o mês. Tente de novo",
  tentar: "Tentar de novo",
  umaLoja: "Escolha uma loja",
  umaLojaPorQue: "O mês é de uma loja por vez.",
  aviso: (mes: string) => `O mês de ${nomeDoMes(mes)} está pronto, com artes para postar.`,
} as const;
