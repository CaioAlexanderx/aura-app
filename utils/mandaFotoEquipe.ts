// ============================================================
// AURA. — Manda foto: a montagem das peças pela equipe (30/12/2026)
//
// O que não dá para ler na foto fica em branco. Quantidade em branco não é
// zero, e o total da lista não se reparte por tamanho.
// ============================================================
import type { FotoDoLote, PecaDoRascunho, TamanhoDaPeca } from "@/services/mandaFotoApi";
import { lerPreco, lerQuantidade, precoParaTexto, quantidadeParaTexto } from "@/utils/mandaFoto";

/** A peça enquanto é digitada: tudo texto. */
export type PecaEmMontagem = {
  chave: string;
  id?: string;
  nome: string;
  tamanhos: string;
  quantidade: string;
  naLista: string;
  cor: string;
  corReconhecida: boolean;
  preco: string;
  semPrecoNaFoto: boolean;
  confira: boolean;
  fotoId: string | null;
  fotoDaPeca: boolean;
};

let proxima = 1;
export const novaChave = () => "m" + Date.now().toString(36) + (proxima++).toString(36);

export function pecaNova(fotoId: string | null): PecaEmMontagem {
  return { chave: novaChave(), nome: "", tamanhos: "", quantidade: "", naLista: "", cor: "", corReconhecida: true, preco: "", semPrecoNaFoto: false, confira: false, fotoId, fotoDaPeca: false };
}
export const copiaDaPeca = (p: PecaEmMontagem): PecaEmMontagem => ({ ...p, chave: novaChave(), id: undefined });

/**
 * "P:2 M:2 G" → P com 2, M com 2 e G sem quantidade. Com vírgula, o tamanho
 * pode ter espaço ("Tamanho único:3, Plus size").
 */
export function lerTamanhos(texto: string): { tamanhos: TamanhoDaPeca[]; erro: string | null } {
  const partes = (texto.includes(",") ? texto.split(",") : texto.split(/\s+/)).map((x) => x.trim()).filter(Boolean);
  const tamanhos: TamanhoDaPeca[] = [];
  const vistos = new Set<string>();
  let erro: string | null = null;
  for (const parte of partes) {
    const m = parte.match(/^(.*?)\s*[:=]\s*(\S*)$/);
    const tamanho = (m ? m[1] : parte).trim();
    const qtd = m ? m[2] : "";
    if (!tamanho || (qtd && !/^\d{1,5}$/.test(qtd))) { erro = erro || "Escreva assim: P:2 M:2 G"; continue; }
    const igual = tamanho.toLowerCase();
    if (vistos.has(igual)) { erro = erro || "O tamanho " + tamanho + " está repetido."; continue; }
    vistos.add(igual);
    tamanhos.push({ tamanho, quantidade: qtd ? parseInt(qtd, 10) : null });
  }
  if (tamanhos.length > 30) erro = erro || "Cabem 30 tamanhos por peça.";
  return { tamanhos, erro };
}
export function tamanhosParaTexto(ts: TamanhoDaPeca[] | null | undefined): string {
  const lista = ts || [];
  const comVirgula = lista.some((t) => /\s/.test(t.tamanho));
  const partes = lista.map((t) => t.tamanho + (t.quantidade === null || t.quantidade === undefined ? "" : ":" + t.quantidade));
  // Um tamanho só, com espaço no nome: a vírgula no fim guarda o sentido.
  return comVirgula ? partes.join(", ") + (partes.length === 1 ? "," : "") : partes.join(" ");
}

export function doServidor(p: PecaDoRascunho): PecaEmMontagem {
  return {
    chave: novaChave(), id: p.id, nome: p.nome || "", tamanhos: tamanhosParaTexto(p.tamanhos),
    quantidade: quantidadeParaTexto(p.quantidade), naLista: quantidadeParaTexto(p.quantidade_na_lista),
    cor: p.cor || "", corReconhecida: p.cor_reconhecida !== false, preco: precoParaTexto(p.preco),
    semPrecoNaFoto: p.preco === null || p.preco === undefined, confira: !!p.confira, fotoId: p.foto_id, fotoDaPeca: !!p.foto_da_peca,
  };
}

export const precoDe = (p: PecaEmMontagem): number | null => (p.preco ? lerPreco(p.preco, "") : null);
export const emBranco = (p: PecaEmMontagem) => !p.nome.trim() && !p.tamanhos.trim() && !p.quantidade && !p.naLista && !p.cor.trim() && !p.preco;

export function paraServidor(p: PecaEmMontagem): PecaDoRascunho {
  const { tamanhos } = lerTamanhos(p.tamanhos);
  return {
    ...(p.id ? { id: p.id } : {}),
    nome: p.nome.trim(), tamanhos, cor: p.cor.trim() || null,
    quantidade: tamanhos.length ? null : lerQuantidade(p.quantidade),
    quantidade_na_lista: lerQuantidade(p.naLista),
    preco: precoDe(p), confira: p.confira, foto_id: p.fotoId, foto_da_peca: p.fotoDaPeca && !!p.fotoId,
  };
}

export type Pendencia = { chave: string; campo: "nome" | "tamanhos" | "preco"; texto: string };

/** O que impede de salvar; `paraLiberar` pede também a decisão sobre o preço. */
export function pendencias(pecas: PecaEmMontagem[], paraLiberar: boolean): Pendencia[] {
  const saida: Pendencia[] = [];
  pecas.forEach((p, i) => {
    if (emBranco(p)) return;
    const quem = "Peça " + (i + 1) + ": ";
    const { erro } = lerTamanhos(p.tamanhos);
    if (!p.nome.trim()) saida.push({ chave: p.chave, campo: "nome", texto: quem + "falta o nome." });
    if (erro) saida.push({ chave: p.chave, campo: "tamanhos", texto: quem + erro });
    if (paraLiberar && precoDe(p) === null && !p.semPrecoNaFoto) saida.push({ chave: p.chave, campo: "preco", texto: quem + "escreva o preço ou marque que ele não estava na foto." });
  });
  return saida;
}

const qtd = (n: number, um: string, varios: string) => n + " " + (n === 1 ? um : varios);

/** O resumo que a equipe lê antes de liberar. */
export function resumoParaLiberar(pecas: PecaEmMontagem[]): string {
  const vao = pecas.filter((p) => !emBranco(p)).map(paraServidor);
  const semPreco = vao.filter((p) => p.preco === null).length;
  const semQtd = vao.filter((p) => (p.tamanhos.length ? p.tamanhos.some((t) => t.quantidade === null) : p.quantidade === null)).length;
  return [
    qtd(vao.length, "peça", "peças"),
    semPreco ? semPreco + " sem preço" : null,
    semQtd ? semQtd + " sem quantidade" : null,
  ].filter(Boolean).join(", ") + ". A loja recebe o aviso para conferir. Depois disso, não dá mais para mudar por aqui.";
}

/** "faltam 3h20" · "faltam 45 min" · "passou 1h10". */
export function tempoAteOPrazo(prazo: string | null, agora: Date): { texto: string; tom: "neutro" | "atenc" | "ruim" } {
  const ate = prazo ? new Date(prazo).getTime() : NaN;
  if (isNaN(ate)) return { texto: "sem prazo", tom: "neutro" };
  const min = Math.floor((ate - agora.getTime()) / 60000);
  const m = Math.abs(min);
  const h = Math.floor(m / 60);
  const quanto = h ? h + "h" + (m % 60 ? String(m % 60).padStart(2, "0") : "") : m + " min";
  if (min < 0) return { texto: "passou " + quanto, tom: "ruim" };
  return { texto: "faltam " + quanto, tom: min < 180 ? "atenc" : "neutro" };
}

export const rotuloDaFoto = (fotos: FotoDoLote[], id: string | null) => {
  const i = fotos.findIndex((f) => f.id === id);
  return i < 0 ? "sem foto" : "foto " + (i + 1);
};
