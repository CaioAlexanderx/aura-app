// ============================================================
// AURA. — Manda foto: as regras e os textos (Fase 1, 30/12/2026)
//
// Mockups aprovados: F1-Estoque-vazio, F1-Fotos-recebidas, F1-Conferir-pecas e
// F1-Falta-o-preco. A quantidade em branco não é zero, e só o preço em branco
// segura a peça ("0,00" digitado é preço).
// ============================================================
import type { LoteMandaFoto, OrigemDoLote, PecaMandaFoto, SituacaoMandaFoto } from "@/services/mandaFotoApi";

/**
 * Como vem a chave "Vender sem contar o estoque" para quem nunca escolheu
 * (Caio, 30/12/2026). Quem já escolheu vê a chave como gravou.
 */
export const VENDER_SEM_CONTAR_VEM_LIGADO = true;

const FUSO = "America/Sao_Paulo";
const n = (qtd: number, um: string, varios: string) => qtd + " " + (qtd === 1 ? um : varios);
const pecas = (qtd: number) => n(qtd, "peça", "peças");

// ─── Prazo ────────────────────────────────────────────────

function diaEHora(d: Date): { dia: string; mes: string; ano: string; hora: string; minuto: string } {
  const p: Record<string, string> = {};
  new Intl.DateTimeFormat("pt-BR", {
    timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).formatToParts(d).forEach((x) => { p[x.type] = x.value; });
  return { dia: p.day, mes: p.month, ano: p.year, hora: p.hour, minuto: p.minute };
}
const soDia = (d: Date) => { const x = diaEHora(d); return x.ano + x.mes + x.dia; };

/** "amanhã, 10h". null = sem prazo ou o prazo já passou: ninguém promete hora que foi. */
export function prazoEmPalavras(prazo: string | null | undefined, agora: Date = new Date()): string | null {
  if (!prazo) return null;
  const quando = new Date(prazo);
  if (isNaN(quando.getTime()) || quando.getTime() <= agora.getTime()) return null;
  const q = diaEHora(quando);
  const hora = Number(q.hora) + "h" + (q.minuto === "00" ? "" : q.minuto);
  const hoje = soDia(agora);
  const amanha = soDia(new Date(agora.getTime() + 24 * 3600_000));
  const dia = soDia(quando);
  return (dia === hoje ? "hoje" : dia === amanha ? "amanhã" : q.dia + "/" + q.mes) + ", " + hora;
}

// ─── Lotes ────────────────────────────────────────────────

export function lotesAbertos(s: SituacaoMandaFoto | null | undefined): LoteMandaFoto[] {
  if (!s) return [];
  const todos = Array.isArray(s.lotes) && s.lotes.length ? s.lotes : s.lote ? [s.lote] : [];
  return todos.filter((l) => l && typeof l === "object" && l.status !== "guardado" && l.status !== "cancelado");
}
/** A equipe ainda vai montar (ou está montando). */
export const emMontagem = (l: LoteMandaFoto) => l.status === "recebido" || l.status === "montando";
/** Prontas para a loja conferir, com alguma peça esperando. */
export const esperaALoja = (l: LoteMandaFoto) => l.status === "pronto" && l.pecas_prontas > 0;

/** "Recebemos 14 fotos". */
export function textoRecebemos(l: Pick<LoteMandaFoto, "origem" | "fotos">): string {
  if (l.origem === "lista") return "Recebemos sua lista" + (l.fotos > 0 ? " e " + n(l.fotos, "foto", "fotos") : "");
  return "Recebemos " + n(l.fotos, "foto", "fotos");
}
export function textoFicamProntos(l: Pick<LoteMandaFoto, "prazo">, agora?: Date): string {
  const p = prazoEmPalavras(l.prazo, agora);
  return p ? "Seus produtos ficam prontos até " + p + "." : "A gente avisa quando seus produtos ficarem prontos.";
}

/** A linha do Estoque: só o preço segura o que já foi conferido; o resto ainda não foi visto. */
export function textoDaEspera(l: LoteMandaFoto): string {
  return l.faltam_preco >= l.pecas_prontas ? pecas(l.pecas_prontas) + " esperando o preço" : tituloProntas(l.pecas_prontas);
}
export const tituloProntas = (qtd: number) => n(qtd, "peça pronta", "peças prontas") + " para conferir";

// ─── Conferir as peças (1.4 e 1.4b) ───────────────────────

type Peca = Pick<PecaMandaFoto, "preco" | "tamanhos" | "quantidade">;
export const semPreco = (p: Peca) => p.preco === null || p.preco === undefined;
export function semQuantidade(p: Peca): boolean {
  if (p.tamanhos && p.tamanhos.length) return p.tamanhos.some((t) => t.quantidade === null || t.quantidade === undefined);
  return p.quantidade === null || p.quantidade === undefined;
}
/** Peça toda zerada não aparece no Caixa. */
export function temEstoque(p: Peca): boolean {
  if (p.tamanhos && p.tamanhos.length) return p.tamanhos.some((t) => Number(t.quantidade) > 0);
  return Number(p.quantidade) > 0;
}

/**
 * O que o botão diz. Sem nenhum preço ainda, ele fala de todas e o toque leva
 * ao primeiro preço em branco (nada é guardado).
 */
export function textoDoGuardar(comPreco: number, total: number): string {
  if (comPreco > 0 && comPreco < total) return "Guardar " + pecas(comPreco);
  return total === 1 ? "Guardar a peça" : "Guardar as " + total + " peças";
}
/** null com todas preenchidas. */
export function textoFicamAqui(faltam: number): string | null {
  if (faltam <= 0) return null;
  return faltam === 1
    ? "1 peça sem preço fica aqui até você preencher."
    : faltam + " peças sem preço ficam aqui até você preencher.";
}
export const tituloFalta = (faltam: number) => "Falta o preço de " + pecas(faltam);

/** "No Caixa" só quando é verdade: tudo com quantidade, ou a loja vende sem estoque. */
export function textoDasOutras(guardadas: number, noCaixa: boolean): string | null {
  if (guardadas <= 0) return null;
  const onde = noCaixa ? "no Caixa" : "no Estoque";
  return guardadas === 1 ? "A outra já está " + onde + "." : "As outras " + guardadas + " já estão " + onde + ".";
}

const DA: Record<OrigemDoLote, string> = { foto: "na foto", lista: "na lista" };
export const TEXTOS_CONFERIR = {
  barra: (o: OrigemDoLote) => (o === "lista" ? "Da sua lista" : "Das suas fotos"),
  emBranco: (o: OrigemDoLote) => "Onde o preço ou a quantidade não estavam " + DA[o] + ", o campo ficou em branco.",
  semPreco: (o: OrigemDoLote) => "sem preço " + DA[o],
  naLista: (qtd: number) => fmtQuantidade(qtd) + " na lista",
  /** Depois da terceira peça, para ninguém achar que a lista acabou. */
  maisAbaixo: (qtd: number) => (qtd > 0 ? "Mais " + pecas(qtd) + " abaixo. " : "") + "Dá para mudar tudo depois.",
  chave: "Vender sem contar o estoque",
  chaveApoio: "Peça sem quantidade aparece no Caixa do mesmo jeito.",
} as const;

// ─── Preço e quantidade digitados ─────────────────────────

const reais = (centavos: number) =>
  "R$ " + (centavos / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const precoParaTexto = (preco: number | null | undefined): string =>
  (preco === null || preco === undefined ? "" : reais(Math.round(Number(preco) * 100)));

/**
 * Digita da direita para a esquerda, como nos outros campos de dinheiro.
 * Apagar até zerar deixa o campo em branco; digitar zero é preço zero.
 */
export function lerPreco(digitado: string, antes: string): number | null {
  const so = (s: string) => s.replace(/\D/g, "");
  const digitos = so(digitado).slice(-9);
  if (!digitos) return null;
  const centavos = parseInt(digitos, 10) || 0;
  if (centavos === 0 && digitado.length < antes.length) return null;
  return centavos / 100;
}

export const fmtQuantidade = (q: number) => Number(q).toLocaleString("pt-BR", { maximumFractionDigits: 3 });
export const quantidadeParaTexto = (q: number | null | undefined) => (q === null || q === undefined ? "" : fmtQuantidade(q));
/** "" = não informada (null), nunca zero. */
export function lerQuantidade(digitado: string): number | null {
  const d = digitado.replace(/\D/g, "").slice(0, 5);
  return d ? parseInt(d, 10) : null;
}

// ─── Envio ────────────────────────────────────────────────

export const FOTOS_POR_VEZ = 60;
export const TEXTOS_ENVIO = {
  enviando: (feitas: number, total: number) => (total === 1 ? "Enviando a foto" : "Enviando " + Math.min(feitas + 1, total) + " de " + total),
  falharam: (qtd: number) => (qtd === 1 ? "1 foto não foi." : qtd + " fotos não foram."),
  foram: (qtd: number) => (qtd === 1 ? "1 foto enviada" : qtd + " fotos enviadas"),
  foramDe: (qtd: number, total: number) => qtd + " de " + total + (total === 1 ? " foto enviada" : " fotos enviadas"),
  semConexao: "A internet caiu no meio do envio. As que já foram estão com a gente.",
  naoAbre: "Este aparelho não abre esse tipo de foto. Faça um print da foto e mande o print, ou mande pelo celular em que ela foi tirada.",
  naoEFoto: "Este arquivo não é uma foto.",
  cheio: "Cabem " + FOTOS_POR_VEZ + " fotos de cada vez. As que já foram estão com a gente.",
  desligado: "Não dá para mandar fotos agora. Tente daqui a pouco.",
  vencido: "Este código venceu. Abra a tela de novo no computador e aponte a câmera outra vez.",
} as const;

/** O que dizer quando uma foto não vai, e se adianta tentar de novo. */
export function falhaDoEnvio(e: any): { texto: string; repete: boolean; paraTudo: boolean } {
  const codigo = String(e?.data?.code || e?.code || "");
  if (e?.isNetworkError || codigo === "network" || codigo === "timeout") return { texto: TEXTOS_ENVIO.semConexao, repete: true, paraTudo: false };
  if (codigo === "LOTE_CHEIO") return { texto: TEXTOS_ENVIO.cheio, repete: false, paraTudo: true };
  if (codigo === "MANDA_FOTO_DESLIGADO") return { texto: TEXTOS_ENVIO.desligado, repete: false, paraTudo: true };
  if (e?.status === 410 || codigo === "LINK_VENCIDO" || codigo === "LINK_NAO_ENCONTRADO") return { texto: TEXTOS_ENVIO.vencido, repete: false, paraTudo: true };
  if (codigo === "FOTO_FORMATO" || codigo === "FOTO_GRANDE" || codigo === "NAO_ABRE") return { texto: TEXTOS_ENVIO.naoAbre, repete: false, paraTudo: false };
  if (codigo === "NAO_E_FOTO") return { texto: TEXTOS_ENVIO.naoEFoto, repete: false, paraTudo: false };
  if (e?.status === 401 || e?.status === 403) return { texto: e?.message || "", repete: false, paraTudo: true };
  // Sem causa conhecida, só o botão.
  return { texto: "", repete: true, paraTudo: false };
}
