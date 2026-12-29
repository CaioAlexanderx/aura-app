// ============================================================
// AURA. — Salão (Adegas e Bares, fase 1, 16/12/2026): as contas puras
//
// A comanda do Caixa ganhou mesa, pessoas, rodadas e couvert (Aura-backend,
// migration 512; contrato em fase1-contrato.md). Aqui fica tudo que não
// precisa de tela nem de rede — e por isso tem teste (__tests__/salao.test.ts):
//   · contaDaComanda       — consumo, 10% (opcional, SÓ sobre o consumo),
//                            couvert, total e por pessoa;
//   · resumoDoSalao        — os indicadores e a grade de mesas da tela 1;
//   · rodadasDaComanda     — os itens agrupados por rodada, com a hora;
//   · rodada em montagem   — o que o garçom está escolhendo no celular,
//                            virando os itens do lançamento;
//   · proximoNumeroLivre   — o número sugerido para a comanda nova;
//   · avisoDeEstoque       — o aviso depois da venda que deixou saldo
//                            negativo (a venda da comanda nunca trava).
// Visual: index.html da pasta adegas-bares-16-12, telas 1, 2 e 4.
// ============================================================
import {
  taxaDeServico, valorDoCouvert, totalACobrar, TAXA_DE_SERVICO_PCT, ehIdDeCatalogo, obsDoItem,
  type Comanda, type CouvertDaComanda, type ItemDaComanda, type ItemCancelado, type ItemParaAComanda,
} from "@/utils/comanda";
import { promoDoItem } from "@/utils/precoEfetivo";

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

// ── Formatos ─────────────────────────────────────────────────

/** "R$ 277,80" */
export function reais(v: number): string {
  return "R$ " + (Number(v) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/** Valor redondo sem centavos ("R$ 164", "R$ 1.230"); com centavos, completo.
 *  É o do cartão da mesa e dos indicadores (mockup, tela 1). */
export function reaisCurto(v: number): string {
  const n = round2(v);
  if (Number.isInteger(n)) return "R$ " + n.toLocaleString("pt-BR");
  return reais(n);
}

/** 7 → "07" (como a mesa aparece no salão). */
export function numeroDaMesa(numero: number): string {
  return String(Math.max(0, Math.floor(Number(numero) || 0))).padStart(2, "0");
}

/** "Mesa 07" */
export function rotuloDaMesa(numero: number): string {
  return "Mesa " + numeroDaMesa(numero);
}

/** "4 pessoas", "1 pessoa". */
export function textoDePessoas(n: number | null | undefined): string {
  const p = Math.floor(Number(n) || 0);
  return p + (p === 1 ? " pessoa" : " pessoas");
}

/** Hora curta no fuso da loja: "20h14". Data inválida → "". */
export function horaCurta(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  if (!isFinite(t)) return "";
  const partes = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit", hour12: false })
    .formatToParts(new Date(t));
  const h = (partes.find(function (p) { return p.type === "hour"; }) || { value: "" }).value;
  const m = (partes.find(function (p) { return p.type === "minute"; }) || { value: "" }).value;
  return h && m ? h + "h" + m : "";
}

/** Tempo na mesa como no cartão: "9 min", "48 min", "1h12", "2h". */
export function tempoNaMesa(min: number | null): string {
  if (min == null) return "";
  if (min < 60) return Math.max(0, min) + " min";
  const h = Math.floor(min / 60), m = min % 60;
  return h + "h" + (m ? String(m).padStart(2, "0") : "");
}

/** Minutos desde `desde`. Data inválida → null; relógio atrasado não dá negativo. */
export function minutosDesde(desde: string | null | undefined, agora: number): number | null {
  if (!desde) return null;
  const t = Date.parse(desde);
  if (!isFinite(t)) return null;
  return Math.max(0, Math.floor((agora - t) / 60000));
}

/** Couvert no resumo da conta: "4 × R$ 15" (mockup, tela 2). */
export function textoDoCouvert(cv: CouvertDaComanda): string {
  return (Number(cv.pessoas) || 0) + " × " + reaisCurto(Number(cv.unit) || 0);
}

// ── A conta da mesa (tela 2) ─────────────────────────────────

export type ContaDaComanda = {
  consumo: number;
  /** 10% sobre o consumo; 0 quando tirado. */
  servico: number;
  couvert: number;
  total: number;
  /** Total ÷ pessoas da comanda (ou do couvert). null = não se sabe quantas. */
  porPessoa: number | null;
  pessoas: number | null;
};

/** As contas da tela 2. O 10% é fixo, opcional e sai SÓ do consumo — nunca
 *  do couvert (decisão do Caio, 16/12). */
export function contaDaComanda(c: Pick<Comanda, "subtotal" | "pessoas" | "couvert">, comServico: boolean): ContaDaComanda {
  const consumo = round2(c.subtotal);
  const servico = comServico ? taxaDeServico(consumo, TAXA_DE_SERVICO_PCT) : 0;
  const couvert = valorDoCouvert(c.couvert);
  const total = round2(consumo + servico + couvert);
  const p = Math.floor(Number(c.pessoas) || 0) || Math.floor(Number(c.couvert?.pessoas) || 0);
  const pessoas = p > 0 ? p : null;
  return { consumo, servico, couvert, total, pessoas, porPessoa: pessoas ? round2(total / pessoas) : null };
}

// ── Rodadas (tela 2) ─────────────────────────────────────────

export type RodadaDaConta = {
  /** null = itens lançados antes das rodadas existirem. */
  rodada: number | null;
  /** "20h14": o primeiro lançamento da rodada. */
  hora: string;
  itens: ItemDaComanda[];
  /** Os cancelados da rodada (qa-ad-05): riscados no fim dela, fora da conta. */
  cancelados: ItemCancelado[];
};

/** Os itens agrupados por rodada, na ordem em que foram lançadas. Os sem
 *  rodada (backend antigo) vêm primeiro, juntos. */
export function rodadasDaComanda(items: ItemDaComanda[] | null | undefined, cancelados?: ItemCancelado[] | null): RodadaDaConta[] {
  const grupos = new Map<string, RodadaDaConta>();
  const grupoDe = function (it: ItemDaComanda): RodadaDaConta {
    const r = it.rodada == null ? null : Number(it.rodada);
    const k = r == null || !isFinite(r) ? "sem" : String(r);
    let g = grupos.get(k);
    if (!g) { g = { rodada: k === "sem" ? null : (r as number), hora: "", itens: [], cancelados: [] }; grupos.set(k, g); }
    return g;
  };
  for (const it of items || []) grupoDe(it).itens.push(it);
  for (const it of cancelados || []) grupoDe(it).cancelados.push(it);
  const lista = Array.from(grupos.values());
  lista.forEach(function (g) {
    const datas = [...g.itens, ...g.cancelados].map(function (it) { return it.created_at ? Date.parse(it.created_at) : NaN; }).filter(isFinite);
    g.hora = datas.length ? horaCurta(new Date(Math.min.apply(null, datas)).toISOString()) : "";
  });
  return lista.sort(function (a, b) {
    if (a.rodada == null) return -1;
    if (b.rodada == null) return 1;
    return a.rodada - b.rodada;
  });
}

// ── O salão (tela 1) ─────────────────────────────────────────

/** ComandaResumo do GET /mesas (contrato da fase 1). */
export type ComandaNoSalao = {
  id: string;
  number: number;
  name?: string | null;
  pessoas?: number | null;
  subtotal: number;
  items_count: number;
  opened_at: string;
  couvert_total?: number | null;
  /** Couvert já cobrado numa venda: fica fora do indicador "Couvert nas mesas". */
  couvert_pago?: boolean | null;
  couvert?: { pago?: boolean | null } | null;
};

export type MesaDoSalao = {
  id: string;
  numero: number;
  nome?: string | null;
  lugares?: number | null;
  comandas: ComandaNoSalao[];
  pessoas?: number | null;
  total?: number | null;
  aberta_desde?: string | null;
  /** 17/12/2026 (Bar e cozinha, fase 2): algum cartão da mesa está pronto
   *  para o garçom levar; algum está atrasado (e em qual setor). Ausentes =
   *  backend sem a fase 2 (a mesa fica como na fase 1). */
  pronto_para_levar?: boolean | null;
  atrasado?: "bar" | "cozinha" | null;
};

/** `pedidos_saindo` (fase 2): cartões ainda não entregues. Ausente = backend
 *  sem a fase 2 (o indicador não aparece).
 *  `noite_agora` (fase 3, Noites): a noite com música ao vivo cuja janela
 *  cobre agora. Ausente ou null = sem selo "Ao vivo" (a tela fica como antes). */
export type DadosDoSalao = {
  mesas: MesaDoSalao[]; balcao: ComandaNoSalao[]; pedidos_saindo?: number | null;
  noite_agora?: NoiteAgora | null;
};

/** A noite de agora no GET /mesas (fase 3). Numeric pode vir como texto. */
export type NoiteAgora = { id: string; atracao: string; hora: string; couvert?: number | string | null };

export type CartaoDaMesa = {
  mesa: MesaDoSalao;
  ocupada: boolean;
  /** "4 pessoas · 48 min" (ocupada) ou "Livre · 2 lugares". */
  linha: string;
  /** Total da mesa (só ocupada), com os 10%: o mesmo da conta e da lista de Comandas. */
  total: number;
};

export type ResumoDoSalao = {
  ocupadas: number;
  totalDeMesas: number;
  pessoas: number;
  couvert: number;
  cartoes: CartaoDaMesa[];
  balcao: ComandaNoSalao[];
};

function somaDasComandas(cs: ComandaNoSalao[], campo: "subtotal" | "couvert_total" | "pessoas"): number {
  return round2((cs || []).reduce(function (s, c) { return s + (Number((c as any)[campo]) || 0); }, 0));
}

/** Indicadores e cartões da tela 1. Mesa sem comanda aberta = livre. */
export function resumoDoSalao(dados: DadosDoSalao | null | undefined, agora: number): ResumoDoSalao {
  const mesas = (dados?.mesas || []).slice().sort(function (a, b) { return a.numero - b.numero; });
  let ocupadas = 0, pessoas = 0, couvert = 0;
  const cartoes = mesas.map(function (m): CartaoDaMesa {
    const cs = m.comandas || [];
    const ocupada = cs.length > 0;
    if (!ocupada) {
      const lug = Math.floor(Number(m.lugares) || 0);
      return { mesa: m, ocupada, total: 0, linha: lug > 0 ? "Livre · " + lug + (lug === 1 ? " lugar" : " lugares") : "Livre" };
    }
    ocupadas++;
    const p = m.pessoas != null ? Math.floor(Number(m.pessoas) || 0) : somaDasComandas(cs, "pessoas");
    pessoas += p;
    const couvertDaMesa = somaDasComandas(cs.filter(couvertPendente), "couvert_total");
    couvert += couvertDaMesa;
    const desde = m.aberta_desde || cs.reduce(function (a: string | null, c) {
      return !a || Date.parse(c.opened_at) < Date.parse(a) ? c.opened_at : a;
    }, null);
    const partes: string[] = [];
    if (p > 0) partes.push(textoDePessoas(p));
    const t = tempoNaMesa(minutosDesde(desde, agora));
    if (t) partes.push(t);
    if (cs.length > 1) partes.push(cs.length + " comandas");
    // O servidor manda consumo + couvert a cobrar; os 10% entram por comanda, só
    // sobre o consumo, como na conta da mesa.
    const semServico = m.total != null && isFinite(Number(m.total)) ? Number(m.total) : somaDasComandas(cs, "subtotal") + couvertDaMesa;
    const total = round2(semServico + cs.reduce(function (s, c) { return s + taxaDeServico(c.subtotal, TAXA_DE_SERVICO_PCT); }, 0));
    return { mesa: m, ocupada, total, linha: partes.join(" · ") };
  });
  return {
    ocupadas, totalDeMesas: mesas.length, pessoas, couvert: round2(couvert), cartoes,
    balcao: (dados?.balcao || []).slice().sort(function (a, b) { return a.number - b.number; }),
  };
}

/** O couvert desta comanda ainda não foi cobrado numa venda. */
function couvertPendente(c: Pick<ComandaNoSalao, "couvert_pago" | "couvert">): boolean {
  return c.couvert_pago !== true && c.couvert?.pago !== true;
}

/** "Nº 14 · João · R$ 32" (a comanda do balcão, tela 1). O valor é o que ela
 *  vai cobrar, o mesmo da lista de comandas e da conta: consumo e couvert, sem
 *  os 10%, que só a mesa traz marcados. */
export function rotuloDoBalcao(c: Pick<ComandaNoSalao, "number" | "name" | "subtotal" | "couvert_total" | "couvert_pago" | "couvert">): string {
  const nome = String(c.name || "").trim();
  return "Nº " + c.number + (nome ? " · " + nome : "") + " · " + reaisCurto(totalACobrar({ subtotal: c.subtotal, couvert: { unit: 0, pessoas: 0, total: Number(c.couvert_total) || 0, pago: !couvertPendente(c) } }));
}

/** Barra de baixo do celular: na frente Adega e bar o Salão fica no lugar do
 *  Financeiro, que passa para o "Mais" (qa-ad-09; escolha da Nina, 29/12). `noMenu` = o item Salão está no menu desta pessoa
 *  (comandas ligadas, plano, permissão e não escondido por ela). */
export function abasComSalao<T extends { r: string }>(abas: T[], salao: T, segment: string | null | undefined, noMenu: boolean): T[] {
  if (segment !== "adega" || !noMenu) return abas;
  return abas.map(function (a) { return a.r === "/financeiro" ? salao : a; });
}

/** Todos os números de comanda abertos no salão (mesas e balcão). */
export function numerosAbertos(dados: DadosDoSalao | null | undefined): number[] {
  const ns: number[] = [];
  (dados?.mesas || []).forEach(function (m) { (m.comandas || []).forEach(function (c) { ns.push(c.number); }); });
  (dados?.balcao || []).forEach(function (c) { ns.push(c.number); });
  return ns;
}

/** O menor número de 1 a 9999 que não está aberto. */
export function proximoNumeroLivre(abertos: number[]): number {
  const usados = new Set(abertos);
  for (let n = 1; n <= 9999; n++) if (!usados.has(n)) return n;
  return 1;
}

/** "12" → 12; vazio, zero, letra ou acima de 999 → null (contrato: 1..999). */
export function numeroDeMesaDigitado(texto: string | number | null | undefined): number | null {
  const s = String(texto == null ? "" : texto).trim();
  if (!/^\d{1,3}$/.test(s)) return null;
  const n = parseInt(s, 10);
  return n >= 1 && n <= 999 ? n : null;
}

/** Lugares/pessoas digitados: 1..99, vazio → null. */
export function quantidadeDePessoas(texto: string | number | null | undefined): number | null {
  const s = String(texto == null ? "" : texto).trim();
  if (!/^\d{1,2}$/.test(s)) return null;
  const n = parseInt(s, 10);
  return n >= 1 && n <= 99 ? n : null;
}

// ── A rodada em montagem (tela 4) ────────────────────────────

/** id do produto → quantidade escolhida. */
export type RodadaEmMontagem = Record<string, number>;

export type ProdutoDaRodada = { id: string; name: string; price: number; unit?: string | null; category?: string | null };

/** O catálogo (useProducts) → os produtos da rodada, pela mesma regra de
 *  preço do Caixa (useCart.addToCart): produto em promoção (De/Por) vale o
 *  "Por"; senão, o preço normal. Sem variação (escolher a variação é do
 *  Caixa). Em ordem alfabética. */
export function produtosDaRodada(products: any[] | null | undefined): ProdutoDaRodada[] {
  return (products || [])
    .filter(function (p) { return p && p.id && !p.has_variants; })
    .map(function (p) {
      const promo = promoDoItem(p);
      return { id: String(p.id), name: String(p.name || ""), price: promo ? promo.por : (Number(p.price) || 0), unit: p.unit || null, category: p.category || null };
    })
    .sort(function (a, b) { return a.name.localeCompare(b.name, "pt-BR"); });
}

/** Soma `d` (±1) ao produto; chegando a zero, ele sai da rodada. */
export function mudarNaRodada(r: RodadaEmMontagem, id: string, d: number): RodadaEmMontagem {
  const novo = { ...r };
  const q = Math.max(0, Math.min(999, (Number(r[id]) || 0) + d));
  if (q > 0) novo[id] = q; else delete novo[id];
  return novo;
}

/** id do produto → observação digitada (17/12/2026, fase 2). */
export type ObsDaRodada = Record<string, string>;

/** A rodada → itens do POST /comandas/:n/items (preço do dinheiro, como o
 *  Caixa manda). Produto que sumiu do catálogo não vai. A observação vai
 *  como `obs` só quando preenchida (fase 2: "1 sem açúcar"). */
export function itensDaRodada(r: RodadaEmMontagem, produtos: ProdutoDaRodada[], obs?: ObsDaRodada): ItemParaAComanda[] {
  const porId = new Map(produtos.map(function (p) { return [p.id, p] as const; }));
  const itens: ItemParaAComanda[] = [];
  Object.keys(r).forEach(function (id) {
    const q = Number(r[id]) || 0;
    const p = porId.get(id);
    if (!p || q <= 0) return;
    const o = obsDoItem(obs ? obs[id] : "");
    itens.push({
      product_id: ehIdDeCatalogo(p.id) ? p.id : null,
      variant_id: null,
      name: p.name,
      unit: p.unit || null,
      quantity: q,
      unit_price: round2(p.price),
      ...(o ? { obs: o } : {}),
    });
  });
  return itens;
}

/** "5 itens · R$ 53,00" — unidades e total da rodada. */
export function resumoDaRodada(r: RodadaEmMontagem, produtos: ProdutoDaRodada[]): { unidades: number; total: number } {
  const itens = itensDaRodada(r, produtos);
  return {
    unidades: itens.reduce(function (s, i) { return s + i.quantity; }, 0),
    total: round2(itens.reduce(function (s, i) { return s + i.quantity * i.unit_price; }, 0)),
  };
}

export function textoDeItens(n: number): string {
  return n + (n === 1 ? " item" : " itens");
}

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

/** Busca do garçom: o nome contém o texto, sem acento nem maiúscula. */
export function filtrarProdutosDaRodada<T extends { name: string }>(lista: T[], busca: string): T[] {
  const q = semAcento(String(busca || "").trim());
  if (!q) return lista;
  return lista.filter(function (p) { return semAcento(String(p.name || "")).includes(q); });
}

// ── As categorias da Nova rodada (29/12/2026, qa-ad-06) ──────

export const SEM_CATEGORIA = "Outros";
/** O que o catálogo escreve em produto sem categoria (useProducts). */
const PADRAO_DO_CATALOGO = "Produtos";

export type GrupoDaRodada<T> = { nome: string; produtos: T[] };

/** Os produtos por categoria, na ordem do cadastro da loja (`ordem`: os nomes,
 *  como em Organizar categorias). Categoria sem produto não aparece; a que não
 *  está no cadastro vem depois, em ordem alfabética; sem categoria → "Outros",
 *  no fim. Dentro do grupo, a ordem que os produtos já trazem (alfabética). */
export function agruparPorCategoria<T extends { category?: string | null }>(produtos: T[], ordem: string[]): GrupoDaRodada<T>[] {
  const chave = function (n: string) { return semAcento(n.trim()); };
  const posicao = new Map<string, number>();
  ordem.forEach(function (n, i) { if (!posicao.has(chave(n))) posicao.set(chave(n), i); });
  const grupos = new Map<string, GrupoDaRodada<T>>();
  for (const p of produtos) {
    const c = String(p.category || "").trim();
    const semCategoria = !c || (c === PADRAO_DO_CATALOGO && !posicao.has(chave(c)));
    const nome = semCategoria ? SEM_CATEGORIA : c;
    let g = grupos.get(chave(nome));
    if (!g) { g = { nome, produtos: [] }; grupos.set(chave(nome), g); }
    g.produtos.push(p);
  }
  const peso = function (g: GrupoDaRodada<T>): number {
    const i = posicao.get(chave(g.nome));
    if (i !== undefined) return i;
    return chave(g.nome) === chave(SEM_CATEGORIA) ? Infinity : ordem.length;
  };
  return Array.from(grupos.values()).sort(function (a, b) {
    const x = peso(a), y = peso(b);
    return x === y ? a.nome.localeCompare(b.nome, "pt-BR") : x - y;
  });
}

// ── Depois da venda ──────────────────────────────────────────

export type AvisoDeEstoque = { product_id?: string | null; nome?: string | null; faltou?: number | null };

/** A venda da comanda passou e a baixa deixou saldo negativo: um aviso curto.
 *  Sem aviso → null. */
export function avisoDeEstoque(avisos: AvisoDeEstoque[] | null | undefined): string | null {
  const lista = (avisos || []).filter(function (a) { return a && String(a.nome || "").trim(); });
  if (lista.length === 0) return null;
  const nomes = lista.slice(0, 3).map(function (a) {
    const f = Math.round((Number(a.faltou) || 0) * 1000) / 1000;
    return String(a.nome).trim() + (f > 0 ? " (faltou " + String(f).replace(".", ",") + ")" : "");
  });
  const resto = lista.length - nomes.length;
  return "Venda feita. O estoque ficou negativo em " + nomes.join(", ") + (resto > 0 ? " e mais " + resto : "") + ".";
}
