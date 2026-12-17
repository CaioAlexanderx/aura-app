// ============================================================
// AURA. — Bar e cozinha (Adegas e Bares, fase 2, 17/12/2026): as contas puras
//
// Contrato: fase2-contrato.md (Aura-backend, migration 513). Cada item
// lançado cujo produto está numa categoria de preparo `bar` ou `cozinha`
// vira uma linha de preparo; o CARTÃO é comanda + rodada + setor, com o
// status vindo dos itens (novo, pronto, entregue).
//
// Aqui fica tudo que não precisa de tela nem de rede — e por isso tem teste
// (__tests__/preparo.test.ts):
//   · quadroDoPreparo     — os cartões nas colunas Bar · N, Cozinha · N e
//                           "Para o garçom levar", com minutos e atraso;
//   · cartaoAtrasado      — novo há mais de 10 min no bar / 20 na cozinha;
//   · comMarca            — a marca otimista (pronto, entregue, desfazer);
//   · chavesParaImprimir  — os cartões novos ainda não impressos dos setores
//                           com "Imprimir os pedidos" ligado;
//   · htmlDoPreparo       — o papel de 80 mm do pedido (molde do consumo);
//   · estadoDaRodada /
//     estadoDaMesa        — o que o Salão mostra (Preparando, Pronto,
//                           Entregue, Pronto para levar, Atrasado...);
//   · obsDoItem           — a observação do item como o backend grava.
// Visual: index.html da pasta adegas-bares-16-12, tela 3 e os estados das
// telas 1 e 2.
// ============================================================
import { CSS_DO_PAPEL_80MM, esc, obsDoItem, MAX_OBS_DO_ITEM, type ItemDaComanda } from "@/utils/comanda";
import { numeroDaMesa, tempoNaMesa } from "@/utils/salao";

export type SetorDePreparo = "bar" | "cozinha";
/** O setor da categoria: `direto` (padrão) não aparece na tela. */
export type SetorDaCategoria = SetorDePreparo | "direto";
export type StatusDoCartao = "novo" | "pronto" | "entregue";
export type FiltroDeSetor = "todos" | SetorDePreparo;

export type ItemDoCartao = { item_id: string; nome: string; quantidade: number; obs?: string | null; pronto?: boolean };

/** Cartão do GET /preparo (contrato da fase 2). */
export type Cartao = {
  chave: string;
  comanda_id: string;
  comanda_number: number;
  comanda_name?: string | null;
  mesa?: { numero: number; nome?: string | null } | null;
  rodada: number;
  setor: SetorDePreparo;
  status: StatusDoCartao;
  desde: string;
  minutos?: number | null;
  atrasado?: boolean;
  impresso?: boolean;
  itens: ItemDoCartao[];
};

export type AtrasoPorSetor = { bar: number; cozinha: number };

export type RespostaDoPreparo = { cartoes: Cartao[]; atraso_min?: Partial<AtrasoPorSetor> | null; agora?: string | null };

/** Os limites do contrato, caso a resposta não traga os dela. */
export const ATRASO_PADRAO: AtrasoPorSetor = { bar: 10, cozinha: 20 };

/** A tela do bar e o Salão se atualizam neste intervalo (contrato). */
export const ATUALIZA_PREPARO_MS = 15000;

/** Por quanto tempo o "Desfazer" fica à vista depois de marcar. */
export const DESFAZER_MS = 8000;

// A observação do item mora em utils/comanda (o lançamento é da comanda).
export { obsDoItem, MAX_OBS_DO_ITEM };

const SETORES: SetorDePreparo[] = ["bar", "cozinha"];

// ── Textos ───────────────────────────────────────────────────

/** "Bar" / "Cozinha" (o título da coluna e a linha do cartão pronto). */
export function nomeDoSetor(setor: SetorDePreparo): string {
  return setor === "bar" ? "Bar" : "Cozinha";
}

/** "Mesa 07" ou, sem mesa, "Balcão 14" (o número da comanda). */
export function rotuloDoCartao(c: Pick<Cartao, "mesa" | "comanda_number">): string {
  return c.mesa ? "Mesa " + numeroDaMesa(c.mesa.numero) : "Balcão " + c.comanda_number;
}

function quantidade(n: number): string {
  return String(Math.round((Number(n) || 0) * 1000) / 1000).replace(".", ",");
}

/** "2× Caipirinha" */
export function textoDoItem(it: Pick<ItemDoCartao, "quantidade" | "nome">): string {
  return quantidade(it.quantidade) + "× " + String(it.nome || "").trim();
}

/** "7 min", "1h12" (o tempo no canto do cartão). */
export function tempoDoCartao(min: number): string {
  return tempoNaMesa(Math.max(0, Math.floor(Number(min) || 0)));
}

/** "Cozinha · há 2 min" (o cartão na coluna "Para o garçom levar"). */
export function linhaDoPronto(c: Pick<Cartao, "setor">, min: number): string {
  const m = Math.max(0, Math.floor(Number(min) || 0));
  const quando = m < 1 ? "agora" : "há " + tempoNaMesa(m);
  return nomeDoSetor(c.setor) + " · " + quando;
}

/** O relógio do topo: "21:12" no fuso da loja. */
export function relogio(agora: number): string {
  const partes = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(new Date(agora));
  const h = (partes.find(function (p) { return p.type === "hour"; }) || { value: "" }).value;
  const m = (partes.find(function (p) { return p.type === "minute"; }) || { value: "" }).value;
  return h && m ? h + ":" + m : "";
}

// ── O quadro (tela 3) ────────────────────────────────────────

/** Os limites da resposta, com o padrão do contrato no que faltar. */
export function atrasoDaResposta(r: RespostaDoPreparo | null | undefined): AtrasoPorSetor {
  const a = (r && r.atraso_min) || {};
  const bar = Number((a as any).bar), cozinha = Number((a as any).cozinha);
  return {
    bar: isFinite(bar) && bar > 0 ? bar : ATRASO_PADRAO.bar,
    cozinha: isFinite(cozinha) && cozinha > 0 ? cozinha : ATRASO_PADRAO.cozinha,
  };
}

/** Diferença entre o relógio do servidor e o deste aparelho (ms), medida
 *  quando a resposta chegou. Sem `agora` → 0. */
export function desvioDoRelogio(agoraDoServidor: string | null | undefined, chegouEm: number): number {
  const t = agoraDoServidor ? Date.parse(agoraDoServidor) : NaN;
  return isFinite(t) && isFinite(chegouEm) ? t - chegouEm : 0;
}

/** Minutos do cartão no relógio do servidor; `desde` inválido → `minutos`
 *  da resposta. Nunca negativo. */
export function minutosDoCartao(c: Pick<Cartao, "desde" | "minutos">, agoraDoServidor: number): number {
  const t = c.desde ? Date.parse(c.desde) : NaN;
  if (isFinite(t)) return Math.max(0, Math.floor((agoraDoServidor - t) / 60000));
  return Math.max(0, Math.floor(Number(c.minutos) || 0));
}

/** Cartão novo há MAIS de 10 min no bar ou 20 na cozinha. O servidor diz
 *  na hora da resposta; entre uma resposta e outra o relógio daqui decide. */
export function cartaoAtrasado(c: Pick<Cartao, "status" | "setor" | "atrasado">, min: number, atraso: AtrasoPorSetor): boolean {
  if (c.status !== "novo") return false;
  return c.atrasado === true || min > atraso[c.setor];
}

export type CartaoNaTela = Cartao & { min: number; atrasadoAgora: boolean };

export type QuadroDoPreparo = {
  bar: CartaoNaTela[];
  cozinha: CartaoNaTela[];
  /** "Para o garçom levar": os prontos ainda não entregues. */
  levar: CartaoNaTela[];
  /** O número ao lado de "Bar" e "Cozinha": os cartões novos. */
  contagem: AtrasoPorSetor;
};

function antigoPrimeiro(a: CartaoNaTela, b: CartaoNaTela): number {
  if (a.min !== b.min) return b.min - a.min;
  return a.chave < b.chave ? -1 : a.chave > b.chave ? 1 : 0;
}

/** Os cartões nas colunas. Entregues ficam fora (só o "Desfazer" os
 *  mostra); setor fora do filtro também. Mais antigo primeiro. */
export function quadroDoPreparo(
  cartoes: Cartao[] | null | undefined, filtro: FiltroDeSetor, agoraDoServidor: number, atraso: AtrasoPorSetor,
): QuadroDoPreparo {
  const q: QuadroDoPreparo = { bar: [], cozinha: [], levar: [], contagem: { bar: 0, cozinha: 0 } };
  (cartoes || []).forEach(function (c) {
    if (!c || SETORES.indexOf(c.setor) < 0) return;
    if (filtro !== "todos" && c.setor !== filtro) return;
    if (c.status === "entregue") return;
    const min = minutosDoCartao(c, agoraDoServidor);
    const n: CartaoNaTela = { ...c, min: min, atrasadoAgora: cartaoAtrasado(c, min, atraso) };
    if (c.status === "pronto") { q.levar.push(n); return; }
    q[c.setor].push(n);
    q.contagem[c.setor]++;
  });
  q.bar.sort(antigoPrimeiro);
  q.cozinha.sort(antigoPrimeiro);
  q.levar.sort(antigoPrimeiro);
  return q;
}

export type MarcaDoPreparo = "pronto" | "entregue" | "desfazer";

/** A resposta com a marca aplicada em um cartão (atualização otimista):
 *  pronto → todos os itens prontos; entregue; desfazer → volta para novo. */
export function comMarca(r: RespostaDoPreparo | null | undefined, chave: string, marca: MarcaDoPreparo): RespostaDoPreparo | null | undefined {
  if (!r || !Array.isArray(r.cartoes)) return r;
  return {
    ...r,
    cartoes: r.cartoes.map(function (c) {
      if (c.chave !== chave) return c;
      if (marca === "desfazer") return { ...c, status: "novo" as StatusDoCartao, itens: c.itens.map(function (it) { return { ...it, pronto: false }; }) };
      if (marca === "pronto") return { ...c, status: "pronto" as StatusDoCartao, atrasado: false, itens: c.itens.map(function (it) { return { ...it, pronto: true }; }) };
      return { ...c, status: "entregue" as StatusDoCartao, atrasado: false };
    }),
  };
}

// ── Impressão por setor ──────────────────────────────────────

export type ImpressaoLigada = { bar: boolean; cozinha: boolean };

/** Os cartões novos, ainda não impressos, dos setores com a impressão
 *  ligada neste aparelho, que este aparelho ainda não pediu. */
export function chavesParaImprimir(cartoes: Cartao[] | null | undefined, ligada: ImpressaoLigada, jaPedidas: Set<string>): string[] {
  return (cartoes || []).filter(function (c) {
    return !!c && ligada[c.setor] === true && c.status === "novo" && c.impresso !== true && !jaPedidas.has(c.chave);
  }).map(function (c) { return c.chave; });
}

/** As chaves que o POST /preparo/impresso devolveu como marcadas POR ESTE
 *  pedido (as que outro aparelho já imprimiu ficam fora). Aceita `{ chaves }`
 *  ou a lista pura; só vale o que foi pedido. */
export function chavesMarcadas(resposta: any, pedidas: string[]): string[] {
  const lista: any[] = Array.isArray(resposta) ? resposta
    : resposta && Array.isArray(resposta.chaves) ? resposta.chaves
    : resposta && Array.isArray(resposta.marcadas) ? resposta.marcadas
    : [];
  const pedidasSet = new Set(pedidas);
  const vistas = new Set<string>();
  return lista.map(String).filter(function (k) {
    if (!pedidasSet.has(k) || vistas.has(k)) return false;
    vistas.add(k);
    return true;
  });
}

function dataEHora(iso: string): string {
  const t = Date.parse(iso);
  if (!isFinite(t)) return "";
  return new Date(t).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/**
 * O papel do pedido (80 mm, mesmo molde do cupom de consumo): o setor, a
 * mesa ou o balcão em letra grande, a comanda e a rodada, a hora do pedido,
 * os itens com a quantidade e, embaixo de cada um, a observação.
 */
export function htmlDoPreparo(opts: { cartao: Cartao; loja: string }): string {
  const c = opts.cartao;
  const comanda = "Comanda " + c.comanda_number + (String(c.comanda_name || "").trim() ? " · " + String(c.comanda_name).trim() : "") + " · Rodada " + c.rodada;
  const quando = dataEHora(c.desde);
  const linhas = (c.itens || []).map(function (it) {
    const obs = obsDoItem(it.obs);
    return "<tr class=\"t\"><td>" + esc(quantidade(it.quantidade) + "x " + String(it.nome || "").trim()) + "</td></tr>" +
      (obs ? "<tr><td class=\"o\">&gt; " + esc(obs) + "</td></tr>" : "");
  }).join("");
  return "<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\"><title>" + esc(nomeDoSetor(c.setor) + " · " + rotuloDoCartao(c)) + "</title>" +
    "<style>" + CSS_DO_PAPEL_80MM + ".g{font-size:22px;font-weight:700;text-align:center;margin:2px 0}.o{padding-left:12px;font-size:13px}</style></head><body>" +
    "<h1>" + esc(nomeDoSetor(c.setor).toUpperCase()) + "</h1>" +
    "<div class=\"g\">" + esc(rotuloDoCartao(c).toUpperCase()) + "</div>" +
    "<div class=\"c\">" + esc(comanda) + "</div>" +
    (quando ? "<div class=\"c\">Pedido às " + esc(quando) + "</div>" : "") +
    "<div class=\"l\"></div><table>" + linhas + "</table><div class=\"l\"></div>" +
    (String(opts.loja || "").trim() ? "<div class=\"n\">" + esc(String(opts.loja).trim()) + "</div>" : "") +
    "<script>window.onload=function(){window.print();}</script></body></html>";
}

// ── O Salão (telas 1 e 2) ────────────────────────────────────

export type EstadoDaRodada = "preparando" | "pronto" | "entregue";

/** O estado da rodada na conta da mesa, pelos itens que vão para o bar ou a
 *  cozinha: algum novo → "preparando"; todos prontos e algum não entregue →
 *  "pronto"; todos entregues → "entregue". Rodada só com itens diretos (ou
 *  backend sem a fase 2) → null, sem selo. */
export function estadoDaRodada(itens: Pick<ItemDaComanda, "preparo">[] | null | undefined): EstadoDaRodada | null {
  const com = (itens || []).filter(function (it) { return !!it && !!it.preparo; });
  if (com.length === 0) return null;
  if (com.some(function (it) { return it.preparo!.status === "novo"; })) return "preparando";
  if (com.some(function (it) { return it.preparo!.status !== "entregue"; })) return "pronto";
  return "entregue";
}

/** "Preparando" / "Pronto" / "Entregue" (o selo da rodada, tela 2). */
export function textoDoEstadoDaRodada(e: EstadoDaRodada): string {
  return e === "preparando" ? "Preparando" : e === "pronto" ? "Pronto" : "Entregue";
}

export type EstadoDaMesa = { tipo: "pronto" | "atrasado"; texto: string };

/** O selo da mesa no salão (tela 1): "Pronto para levar" quando algum
 *  cartão da mesa está pronto (o garçom pode agir), senão "Atrasado na
 *  cozinha" / "Atrasado no bar". Sem nada (ou backend sem a fase 2) → null. */
export function estadoDaMesa(m: { pronto_para_levar?: boolean | null; atrasado?: string | null } | null | undefined): EstadoDaMesa | null {
  if (!m) return null;
  if (m.pronto_para_levar === true) return { tipo: "pronto", texto: "Pronto para levar" };
  if (m.atrasado === "cozinha") return { tipo: "atrasado", texto: "Atrasado na cozinha" };
  if (m.atrasado === "bar") return { tipo: "atrasado", texto: "Atrasado no bar" };
  return null;
}

// ── O que fica no aparelho ───────────────────────────────────

export type PreferenciasDoAparelho = { filtro: FiltroDeSetor; imprimir: ImpressaoLigada };

export const PREFERENCIAS_PADRAO: PreferenciasDoAparelho = { filtro: "todos", imprimir: { bar: false, cozinha: false } };

function armazenamento(): Storage | null {
  try {
    if (typeof window === "undefined" || !window.localStorage) return null;
    return window.localStorage;
  } catch {
    return null;
  }
}

export function chaveDasPreferencias(companyId: string): string {
  return "aura_bar_cozinha:" + companyId;
}

/** O filtro e a impressão lembrados NESTE aparelho para a loja (a TV do bar
 *  volta só com o bar depois de recarregar). Sem armazenamento → padrão. */
export function lerPreferencias(companyId: string): PreferenciasDoAparelho {
  const st = armazenamento();
  if (!st || !companyId) return PREFERENCIAS_PADRAO;
  try {
    const raw = st.getItem(chaveDasPreferencias(companyId));
    if (!raw) return PREFERENCIAS_PADRAO;
    const p = JSON.parse(raw) || {};
    const filtro: FiltroDeSetor = p.filtro === "bar" || p.filtro === "cozinha" ? p.filtro : "todos";
    return { filtro: filtro, imprimir: { bar: !!(p.imprimir && p.imprimir.bar === true), cozinha: !!(p.imprimir && p.imprimir.cozinha === true) } };
  } catch {
    return PREFERENCIAS_PADRAO;
  }
}

export function gravarPreferencias(companyId: string, p: PreferenciasDoAparelho): void {
  const st = armazenamento();
  if (!st || !companyId) return;
  try { st.setItem(chaveDasPreferencias(companyId), JSON.stringify(p)); } catch { /* aba anônima cheia: só não lembra */ }
}
