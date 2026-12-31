// ============================================================
// AURA. — Caderno de fiado por foto: as regras e os textos (30/12/2026)
// Mockups aprovados: F3-Foto-do-caderno e F5-Conferir-caderno. Sem tela.
// ============================================================
import { ddmm, reais } from "@/components/calendario-financeiro/regras";
import { lerVencimento } from "@/components/screens/crediario/regras";
import type { FaltaNaLinha, FiadoDoRascunho, LinhaDoCaderno, LoteDoCaderno, MudancaNaLinha, SituacaoDoCaderno } from "@/services/cadernoApi";
import { prazoEmPalavras } from "@/utils/mandaFoto";
import { maskCurrency } from "@/utils/masks";

const n = (qtd: number, um: string, varios: string) => qtd + " " + (qtd === 1 ? um : varios);
const fiados = (qtd: number) => n(qtd, "fiado", "fiados");

// ─── Lotes ────────────────────────────────────────────────

export const lendo = (l: LoteDoCaderno) => l.status === "recebido" || l.status === "montando";
export const paraConferir = (l: LoteDoCaderno) => l.status === "pronto";
/** O link em "Anotar fiado": null = a novidade não aparece (chave desligada ou servidor antigo). */
export function textoDoLink(s: SituacaoDoCaderno | null | undefined): string | null {
  if (!s || !Array.isArray(s.lotes)) return null;
  if (s.lotes.some(paraConferir)) return "Conferir o que foi lido no meu caderno";
  return s.ligado === true ? "Mandar foto do meu caderno de fiado" : null;
}
export const textoRecebemosCaderno = (fotos: number) => "Recebemos " + n(fotos, "foto", "fotos") + " do seu caderno";
export function textoFicaPronto(l: Pick<LoteDoCaderno, "prazo">, agora?: Date): string {
  const p = prazoEmPalavras(l.prazo, agora);
  return p ? "Fica pronto para você conferir até " + p + "." : "A gente avisa quando estiver pronto para você conferir.";
}
export const textoLinhas = (qtd: number) => n(qtd, "linha", "linhas") + " para conferir";

// ─── Valor e dia digitados ────────────────────────────────

const centavosDe = (t: string) => Number(String(t).replace(/\D/g, "").slice(0, 9) || 0);
/** "60,00", sem o "R$": a coluna já diz. Digita da direita para a esquerda. */
export const mascararValor = (t: string): string => (centavosDe(t) ? maskCurrency(String(centavosDe(t))) : "");
export const lerValor = (t: string): number | null => (centavosDe(t) ? centavosDe(t) / 100 : null);
export const valorParaTexto = (v: number | null | undefined): string => (v ? mascararValor(String(Math.round(v * 100))) : "");

/** "10/02" quando é o próximo 10 de fevereiro; com o ano quando não é. */
export function venceParaTexto(iso: string | null | undefined, hoje: string): string {
  if (!iso) return "";
  return lerVencimento(ddmm(iso), hoje) === iso ? ddmm(iso) : ddmm(iso) + "/" + iso.slice(2, 4);
}

// ─── Conferir ─────────────────────────────────────────────

/** A linha na tela: o que foi digitado, em texto, e o que o servidor sabe de quem é. */
export type LinhaNaTela = Omit<LinhaDoCaderno, "nome" | "valor" | "vence"> & { nome: string; valor: string; vence: string; tirada?: boolean };

export const paraTela = (l: LinhaDoCaderno, hoje: string): LinhaNaTela => ({
  ...l, nome: l.nome || "", valor: valorParaTexto(l.valor), vence: venceParaTexto(l.vence, hoje),
});
const limpo = (t: string) => t.trim().replace(/\s+/g, " ");
export const paraServidor = (l: LinhaNaTela, hoje: string): MudancaNaLinha => ({
  id: l.id, nome: limpo(l.nome) || null, valor: lerValor(l.valor), vence: lerVencimento(l.vence, hoje),
  customer_id: l.customer_id, mesma_da_linha: l.mesma_da_linha, outra_pessoa: l.outra_pessoa,
});

/** O que falta na linha, com o texto que aparece embaixo dela. null = pronta. */
export function faltaNaLinha(l: LinhaNaTela, hoje: string): Pick<FaltaNaLinha, "campo" | "mensagem"> | null {
  if (!limpo(l.nome)) return { campo: "nome", mensagem: "Diga de quem é o fiado." };
  if (!lerValor(l.valor)) return { campo: "valor", mensagem: "Diga quanto é o fiado." };
  if (!lerVencimento(l.vence, hoje)) return { campo: "vence", mensagem: "Diga o dia e o mês em que vence, como 10/02." };
  if (l.escolher) return { campo: "pessoa", mensagem: "Diga se é a mesma pessoa." };
  return null;
}
export const textoDoSalvar = (qtd: number) => (qtd === 0 ? "Fechar sem salvar" : qtd === 1 ? "Salvar o fiado" : "Salvar os " + qtd + " fiados");
export const textoFalta = (qtd: number) => "Falta conferir " + n(qtd, "linha", "linhas") + ". Nada foi salvo ainda.";
export const textoSalvos = (qtd: number, total: number) =>
  (qtd === 0 ? "Caderno fechado. Nenhum fiado foi salvo." : fiados(qtd) + " no Crediário, " + reais(total) + " no total.");

// ─── Equipe ───────────────────────────────────────────────

/** A linha enquanto a equipe digita. */
export type FiadoEmMontagem = { chave: string; id?: string; nome: string; valor: string; vence: string; confira: boolean };
let proxima = 1;
export const fiadoNovo = (): FiadoEmMontagem => ({ chave: "c" + proxima++, nome: "", valor: "", vence: "", confira: false });
export const fiadoDoServidor = (f: FiadoDoRascunho, hoje: string): FiadoEmMontagem => ({
  chave: "c" + proxima++, id: f.id, nome: f.nome || "", valor: valorParaTexto(f.valor), vence: venceParaTexto(f.vence, hoje), confira: f.confira,
});
export const fiadoEmBranco = (f: FiadoEmMontagem) => !f.nome.trim() && !f.valor && !f.vence.trim();
export const fiadoParaServidor = (f: FiadoEmMontagem, hoje: string): FiadoDoRascunho => ({
  ...(f.id ? { id: f.id } : {}), nome: limpo(f.nome) || null, valor: lerValor(f.valor), vence: lerVencimento(f.vence, hoje), confira: f.confira,
});
/** Dia escrito que não existe ("31/02"): não pode ir como se estivesse em branco. */
export const diaErrado = (f: Pick<FiadoEmMontagem, "vence">, hoje: string) => !!f.vence.trim() && !lerVencimento(f.vence, hoje);

/** O que a equipe lê antes de liberar. */
export function resumoDoCaderno(linhas: FiadoEmMontagem[], hoje: string): string {
  const vao = linhas.filter((f) => !fiadoEmBranco(f)).map((f) => fiadoParaServidor(f, hoje));
  const duvida = vao.filter((f) => f.confira || f.nome === null || f.valor === null || f.vence === null).length;
  return n(vao.length, "linha", "linhas") + (duvida ? ", " + duvida + " com dúvida" : "")
    + ". A loja recebe o aviso para conferir. Depois disso, não dá mais para mudar por aqui.";
}
