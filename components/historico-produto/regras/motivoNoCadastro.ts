// Cadastro do produto: "O estoque do Azul · M mudou de 4 para 2. O que houve?"
// O motivo vai junto do próprio Salvar (`motivo_estoque`) e nunca o segura.
import type { SentidoDaMudanca } from "../tipos";
import { MOTIVOS_DE_FALTA, MOTIVOS_DE_SOBRA, type Motivo } from "./acoes";
import { num } from "./textos";

/** `chave` = a da grade ("#hex|tamanho"); vazia no produto simples. */
export type Mudou = { chave: string; rotulo: string; de: number; para: number };
export type Pergunta = { sentido: SentidoDaMudanca; texto: string; motivos: Motivo[]; chaves: string[] };
export type Escolhas = Partial<Record<SentidoDaMudanca, string>>;

const NO_CADASTRO = ["perda", "defeito", "uso_da_loja", "erro_de_contagem", "outro"];
const DE_FALTA = MOTIVOS_DE_FALTA.filter((m) => NO_CADASTRO.includes(m.chave));

/**
 * Só o que ela mudou à mão: cor e tamanho novos (ainda sem estoque lido) e os
 * que saíram da grade não entram.
 */
export function mudouNaGrade(lida: Record<string, number> | null, vai: Record<string, number>, nome: (chave: string) => string): Mudou[] {
  if (!lida) return [];
  return Object.keys(vai).filter((k) => k in lida && Number(vai[k]) !== Number(lida[k]))
    .map((k) => ({ chave: k, rotulo: nome(k), de: Number(lida[k]) || 0, para: Number(vai[k]) || 0 }));
}

function texto(l: Mudou[], sentido: SentidoDaMudanca): string {
  const fim = sentido === "falta" ? " O que houve?" : " De onde veio?";
  if (l.length === 1) return "O estoque" + (l[0].rotulo ? " do " + l[0].rotulo : "") + " mudou de " + num(l[0].de) + " para " + num(l[0].para) + "." + fim;
  return "O estoque de " + l.length + " cores e tamanhos " + (sentido === "falta" ? "diminuiu" : "aumentou") + "." + fim;
}

/** Uma pergunta para o que diminuiu e outra para o que aumentou. */
export function perguntasDoEstoque(mudou: Mudou[]): Pergunta[] {
  return (["falta", "sobra"] as SentidoDaMudanca[]).map((sentido) => {
    const l = mudou.filter((m) => (sentido === "falta" ? m.para < m.de : m.para > m.de));
    return { sentido, texto: l.length ? texto(l, sentido) : "", motivos: sentido === "falta" ? DE_FALTA : MOTIVOS_DE_SOBRA, chaves: l.map((m) => m.chave) };
  }).filter((p) => p.chaves.length > 0);
}

/** O que vai no Salvar: uma chave (simples), um mapa por cor e tamanho, ou nada. */
export function motivoParaGravar(perguntas: Pergunta[], escolhas: Escolhas): string | Record<string, string> | undefined {
  const mapa: Record<string, string> = {};
  for (const p of perguntas) {
    const m = escolhas[p.sentido];
    if (!m) continue;
    if (p.chaves[0] === "") return m;
    p.chaves.forEach((k) => { mapa[k] = m; });
  }
  return Object.keys(mapa).length ? mapa : undefined;
}
