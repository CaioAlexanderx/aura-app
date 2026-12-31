// O que fica lembrado neste aparelho, por loja: o preço na arte, o formato, o
// nome que assina e se a arte aparece depois de guardar a peça. Mais as
// sugestões já mostradas: cada uma aparece em um dia só.
import type { Arte, FormatoDaArte, LojaDaArte } from "./tipos";

export type PreferenciasDaArte = {
  preco: boolean;
  formato: FormatoDaArte;
  /** Como a loja assina, quando não é o nome do cadastro. */
  assina: string;
  /** O contato escrito pela loja. null: o da loja online ou o WhatsApp; vazio: nada. */
  contato: string | null;
  aoGuardar: boolean;
};
export const PADRAO_DA_ARTE: PreferenciasDaArte = { preco: true, formato: "stories", assina: "", contato: null, aoGuardar: true };

const chave = (loja: string) => `aura:artes:${loja}`;
const chaveDasSugestoes = (loja: string) => `aura:artes:sugestoes:${loja}`;

function ler(k: string): any {
  try { return JSON.parse(localStorage.getItem(k) || "null") || {}; } catch { return {}; }
}
function gravar(k: string, v: unknown) {
  try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* vale só enquanto a tela está aberta */ }
}

export function lerPreferencias(loja: string): PreferenciasDaArte {
  const v = ler(chave(loja));
  return {
    preco: v.preco !== false,
    formato: v.formato === "quadrada" ? "quadrada" : "stories",
    assina: typeof v.assina === "string" ? v.assina : "",
    contato: typeof v.contato === "string" ? v.contato : null,
    aoGuardar: v.aoGuardar !== false,
  };
}

export function guardarPreferencias(loja: string, mudou: Partial<PreferenciasDaArte>): PreferenciasDaArte {
  const novo = { ...lerPreferencias(loja), ...mudou };
  gravar(chave(loja), novo);
  return novo;
}

/** A loja como ela assina neste aparelho. */
export function comoAssina(loja: LojaDaArte, p: PreferenciasDaArte): LojaDaArte {
  const contato = p.contato == null ? loja.contato : p.contato.trim() || null;
  return { ...loja, nome: p.assina.trim() || loja.nome, contato, link: contato === loja.contato ? loja.link : null };
}

/**
 * Frase e lista contam algo da própria loja ("212 vendas em janeiro", "Um ano de
 * loja."): quem assina é ela, com o nome do cadastro. Só a arte de produto troca.
 */
export const podeTrocarQuemAssina = (arte: Pick<Arte, "tipo">): boolean => arte.tipo === "produto";

/** Quem assina esta arte. O nome escrito numa arte de produto não passa para as outras. */
export const quemAssina = (arte: Pick<Arte, "tipo">, loja: LojaDaArte, p: PreferenciasDaArte): LojaDaArte =>
  podeTrocarQuemAssina(arte) ? comoAssina(loja, p) : loja;

type Memoria = { dia: string; hoje: string[]; antes: string[]; dispensou: string };

/**
 * As sugestões novas de hoje. O que já apareceu num dia anterior não volta, e
 * "Agora não" esconde até o dia seguinte. `quem`: a loja, ou "todas".
 */
export function sugestoesDeHoje(quem: string, dia: string, chaves: string[]): string[] {
  const m = { hoje: [], antes: [], ...ler(chaveDasSugestoes(quem)) } as Memoria;
  if (m.dispensou === dia) return [];
  const antes = m.dia && m.dia !== dia ? [...m.antes, ...m.hoje].slice(-60) : m.antes;
  const novas = chaves.filter((c) => !antes.includes(c));
  if (novas.length) gravar(chaveDasSugestoes(quem), { dia, hoje: novas, antes, dispensou: m.dispensou || "" });
  return novas;
}

export function dispensarHoje(quem: string, dia: string): void {
  gravar(chaveDasSugestoes(quem), { hoje: [], antes: [], dia, ...ler(chaveDasSugestoes(quem)), dispensou: dia });
}
