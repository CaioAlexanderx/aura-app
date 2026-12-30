// ============================================================
// AURA. — Comandas do Caixa: as contas puras (09/10/2026)
//
// A adega do Luis Henrique vende para quem fica no balcão e paga no fim. O
// Caixa ganhou a comanda leve: o operador digita os produtos, manda para a
// comanda N, e no fim "Fechar comanda" traz o consumo de volta para o
// carrinho e cobra como uma venda qualquer.
//
// Aqui fica tudo que não precisa de tela nem de rede — e por isso tem teste
// (__tests__/comanda.test.ts):
//   · numeroDaComanda        — o que o operador digitou vira 1..9999 ou null;
//   · itensParaAComanda      — carrinho → itens do POST (chave "prod__var");
//   · linhasParaOCarrinho    — comanda → linhas do carrinho, com a taxa de
//                              serviço como uma linha própria;
//   · taxaDeServico          — 10% do consumo, em centavos certos;
//   · nomeDaComanda /
//     rotuloDaComanda        — o nome opcional (17/10, tc-01) e o "12 · João";
//   · htmlDoConsumo          — o cupom de conferência (não é venda);
//   · motivoDoCancelamento /
//     textoDoCancelado       — o motivo de cancelar item/comanda como o
//                              backend grava, e a linha do item cancelado
//                              (16/12, migration 511).
//   · valorDoCouvert /
//     nomeDaLinhaDoCouvert   — o couvert artístico da comanda (Salão, fase 1,
//                              migration 512): entra no carrinho como uma
//                              linha sem produto, igual à taxa de serviço, e
//                              nunca entra na base dos 10%.
// ============================================================

/** Taxa de serviço oferecida no fechamento. */
export const TAXA_DE_SERVICO_PCT = 10;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** O id é de produto do cadastro? (chaves sintéticas do carrinho não são.) */
export function ehIdDeCatalogo(id: string | null | undefined): boolean {
  return !!id && UUID_RE.test(String(id));
}

type ComAChave = { comanda_enabled?: unknown } | null | undefined;

/** A loja usa comanda? Só `true` liga (undefined = backend antigo). */
export function lerComandaEnabled(settings: ComAChave): boolean {
  return !!settings && (settings as any).comanda_enabled === true;
}

/** "12", " 012 " → 12. Vazio, zero, letra ou acima de 9999 → null. */
export function numeroDaComanda(texto: string | number | null | undefined): number | null {
  const s = String(texto == null ? "" : texto).trim();
  if (!/^\d{1,4}$/.test(s)) return null;
  const n = parseInt(s, 10);
  return n >= 1 && n <= 9999 ? n : null;
}

/** Até quantos caracteres vai o nome da comanda (o backend corta igual). */
export const MAX_NOME_DA_COMANDA = 40;

/** O nome digitado como o backend grava: aparado, espaços colapsados, até
 *  40 caracteres. Vazio → "" (não manda nome). */
export function nomeDaComanda(texto: string | null | undefined): string {
  const s = String(texto == null ? "" : texto).replace(/\s+/g, " ").trim();
  return Array.from(s).slice(0, MAX_NOME_DA_COMANDA).join("").trim();
}

/** "12" ou "12 · João" — como a comanda aparece nas fichas e nos avisos. */
export function rotuloDaComanda(number: number, name?: string | null): string {
  const n = nomeDaComanda(name);
  return n ? number + " · " + n : String(number);
}

const round2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/** `cashPrice` só existe com o preço no cartão ligado: aí `price` é o do
 *  chip escolhido, e o que vai para a comanda é sempre o do dinheiro — a
 *  forma de pagamento só se decide no fechamento. */
export type ItemDoCarrinho = { productId: string; name: string; price: number; qty: number; unit?: string | null; cashPrice?: number };

export type ItemParaAComanda = {
  product_id: string | null;
  variant_id: string | null;
  name: string;
  unit: string | null;
  quantity: number;
  unit_price: number;
  /** 17/12/2026 (Bar e cozinha, fase 2, migration 513): observação do item
   *  ("1 sem açúcar"), até 80 caracteres. Vai só quando preenchida. */
  obs?: string;
};

/** Até quantos caracteres vai a observação do item (17/12/2026, fase 2;
 *  o backend corta igual). */
export const MAX_OBS_DO_ITEM = 80;

/** A observação digitada como o backend grava: aparada, espaços colapsados,
 *  até 80 caracteres. Vazia → "" (não manda `obs`). */
export function obsDoItem(texto: string | null | undefined): string {
  const s = String(texto == null ? "" : texto).replace(/\s+/g, " ").trim();
  return Array.from(s).slice(0, MAX_OBS_DO_ITEM).join("").trim();
}

/** Carrinho → corpo do lançamento. A chave do carrinho é "produto__variação". */
export function itensParaAComanda(cart: ItemDoCarrinho[]): ItemParaAComanda[] {
  return (cart || []).filter((i) => i.qty > 0).map((i) => {
    const idx = i.productId.indexOf("__");
    const pid = idx < 0 ? i.productId : i.productId.slice(0, idx);
    const vid = idx < 0 ? null : i.productId.slice(idx + 2);
    return {
      product_id: ehIdDeCatalogo(pid) ? pid : null,
      variant_id: ehIdDeCatalogo(vid) ? vid : null,
      name: i.name,
      unit: i.unit || null,
      quantity: i.qty,
      unit_price: round2(i.cashPrice != null ? i.cashPrice : i.price),
    };
  });
}

export type ItemDaComanda = {
  id: string;
  product_id: string | null;
  variant_id: string | null;
  name: string;
  unit: string | null;
  quantity: number;
  unit_price: number;
  total: number;
  /** 16/12/2026 (Salão, migration 512): cada lançamento é uma rodada.
   *  null/ausente = item lançado antes das rodadas (backend antigo). */
  rodada?: number | null;
  created_at?: string | null;
  /** 17/12/2026 (Bar e cozinha, fase 2, migration 513): a observação do
   *  item e o estado de preparo. `preparo` null = vai direto (sem bar nem
   *  cozinha); ausente = backend sem a fase 2. */
  obs?: string | null;
  preparo?: {
    setor: "bar" | "cozinha"; status: "novo" | "pronto" | "entregue";
    /** 29/12/2026 (qa-ad-05): a hora da entrega (null = não entregue). Ausente
     *  = backend que ainda não marca a entrega de um item só. */
    entregue_em?: string | null;
  } | null;
};

/** A mesa da comanda (Salão, migration 512). */
export type MesaDaComanda = { id: string; numero: number; nome?: string | null };

/** O couvert artístico da comanda: valor por pessoa × pessoas (migration
 *  512). Não é produto nem estoque. `total` vem do servidor. */
export type CouvertDaComanda = {
  unit: number; pessoas: number; total?: number | null; motivo?: string | null;
  /** true = o couvert já foi cobrado numa venda (cobrança parcial que
   *  levou a comanda inteira de couvert). Aí ele não entra mais em total,
   *  divisão nem carrinho — a conta mostra "Couvert pago". */
  pago?: boolean | null;
};

/** Item cancelado na comanda (16/12/2026, backend migration 511): fica
 *  registrado, fora do total e da cobrança. */
export type ItemCancelado = ItemDaComanda & {
  cancelled_at: string;
  /** null = cancelado pelo app antigo, sem motivo. */
  cancel_reason: string | null;
  cancelled_by_name: string | null;
};

export type Comanda = {
  id: string;
  number: number;
  /** Nome opcional (17/10, tc-01; backend migration 389). Ausente/null =
   *  só o número (backend antigo ou comanda aberta sem nome). */
  name?: string | null;
  status: string;
  opened_at: string;
  items: ItemDaComanda[];
  items_count: number;
  subtotal: number;
  /** 17/10/2026 (tc-04, backend migration 392): algum item já foi cobrado
   *  numa venda parcial. `items`/`subtotal` são só o que falta cobrar.
   *  Ausente = backend sem cobrança parcial (aí "Alguns itens" não aparece). */
  parcial?: boolean;
  /** Consumo já cobrado (backend 392). */
  paid_subtotal?: number;
  /** 16/12/2026 (backend 511): os itens cancelados, com motivo e quem
   *  cancelou. Fora de `items` e do `subtotal`. Ausente = backend antigo. */
  cancelled_items?: ItemCancelado[];
  /** 16/12/2026 (Salão, migration 512). Ausentes = backend sem o Salão
   *  (a comanda continua do jeito de antes). null = balcão / sem couvert. */
  mesa?: MesaDaComanda | null;
  pessoas?: number | null;
  couvert?: CouvertDaComanda | null;
};

/** Até quantos caracteres vai o motivo do cancelamento (o backend corta igual). */
export const MAX_MOTIVO_DO_CANCELAMENTO = 200;

/** O motivo digitado como o backend grava: aparado, espaços colapsados, até
 *  200 caracteres. Vazio → "" (o app não deixa cancelar sem motivo). */
export function motivoDoCancelamento(texto: string | null | undefined): string {
  const s = String(texto == null ? "" : texto).replace(/\s+/g, " ").trim();
  return Array.from(s).slice(0, MAX_MOTIVO_DO_CANCELAMENTO).join("").trim();
}

/** A linha de baixo do item cancelado: "Cancelado: Lançado por engano ·
 *  Ana". Sem motivo (app antigo) fica só "Cancelado", com quem cancelou. */
export function textoDoCancelado(it: Pick<ItemCancelado, "cancel_reason" | "cancelled_by_name">): string {
  const motivo = motivoDoCancelamento(it.cancel_reason);
  const quem = String(it.cancelled_by_name || "").trim();
  return (motivo ? "Cancelado: " + motivo : "Cancelado") + (quem ? " · " + quem : "");
}

/** Valor da taxa de serviço sobre o consumo. */
export function taxaDeServico(subtotal: number, pct: number): number {
  if (!(pct > 0)) return 0;
  return round2((Number(subtotal) || 0) * pct / 100);
}

export type LinhaDoCarrinho = { key: string; name: string; price: number; qty: number; unit?: string };

/** Quanto vale o couvert da comanda (0 sem couvert). Vale o `total` do
 *  servidor; sem ele, valor por pessoa × pessoas, em centavos certos. */
export function valorDoCouvert(cv: CouvertDaComanda | null | undefined): number {
  // Couvert já cobrado vale 0 daqui em diante: nada de cobrar duas vezes.
  if (!cv || cv.pago === true) return 0;
  const doServidor = Number(cv.total);
  const v = cv.total != null && isFinite(doServidor)
    ? round2(doServidor)
    : round2((Number(cv.unit) || 0) * (Number(cv.pessoas) || 0));
  return v > 0 ? v : 0;
}

/** A comanda de mesa nasce com os 10% marcados, como na conta da mesa; a do
 *  balcão, não. É só o começo: quem cobra marca ou desmarca. */
export function servicoVemMarcado(c: { mesa?: MesaDaComanda | null } | null | undefined): boolean {
  return !!c && !!c.mesa;
}

/** Quanto a comanda vai cobrar do jeito que ela abre: consumo, os 10% da
 *  mesa e o couvert ainda não pago. É o total da conta da mesa, da lista de
 *  comandas e do carrinho (QA 21/12, qa-ad-02). */
export function totalACobrar(c: { subtotal: number; mesa?: MesaDaComanda | null; couvert?: CouvertDaComanda | null }): number {
  const servico = servicoVemMarcado(c) ? taxaDeServico(c.subtotal, TAXA_DE_SERVICO_PCT) : 0;
  return round2((Number(c.subtotal) || 0) + servico + valorDoCouvert(c.couvert));
}

/** "Mesa 01 · João", "Mesa 01", "João" ou "" (balcão sem nome). */
export function mesaENome(c: { name?: string | null; mesa?: MesaDaComanda | null }): string {
  const mesa = c.mesa ? "Mesa " + String(c.mesa.numero).padStart(2, "0") : "";
  return [mesa, nomeDaComanda(c.name)].filter(Boolean).join(" · ");
}

/** "Couvert artístico (3 × R$ 15,00)" em duas partes, para a tela não quebrar
 *  a linha entre "R$" e o valor. O nome inteiro é o que vai na venda. */
export function nomeEConta(nome: string): [string, string] {
  const i = nome.lastIndexOf(" (");
  return i < 0 ? [nome, ""] : [nome.slice(0, i + 1), nome.slice(i + 1)];
}

/** O couvert desta comanda já foi cobrado numa venda. */
export function couvertPago(cv: CouvertDaComanda | null | undefined): boolean {
  return !!cv && cv.pago === true;
}

/** Chave do react-query das comandas abertas. */
export function chaveDasComandas(companyId: string) {
  return ["comandas-abertas", companyId] as const;
}

/** A linha do couvert no carrinho e no cupom: "Couvert artístico (4 × R$ 15,00)". */
export function nomeDaLinhaDoCouvert(cv: CouvertDaComanda): string {
  return "Couvert artístico (" + (Number(cv.pessoas) || 0) + " × " + brl(Number(cv.unit) || 0) + ")";
}

export function chaveDoCouvert(comandaId: string): string {
  return "comanda-couvert-" + comandaId;
}

/**
 * Comanda → linhas do carrinho. O mesmo produto lançado três vezes ao longo
 * da noite vira UMA linha com a quantidade somada — desde que o preço seja o
 * mesmo; preço diferente (promoção que acabou) fica em linha própria, senão
 * o carrinho cobraria tudo pelo último preço.
 * Com `taxaPct`, a taxa de serviço entra como uma linha sem produto.
 */
export function linhasParaOCarrinho(comanda: Comanda, taxaPct: number = 0): LinhaDoCarrinho[] {
  const linhas: LinhaDoCarrinho[] = [];
  const porChave = new Map<string, LinhaDoCarrinho>();
  for (const it of comanda.items || []) {
    const base = it.product_id
      ? it.product_id + (it.variant_id ? "__" + it.variant_id : "")
      : "comanda-" + comanda.id + "-" + it.id;
    const preco = round2(it.unit_price);
    // Mesmo produto com outro preço: chave própria (sufixo fora do padrão
    // "__variação", para não ser lido como variação na hora da venda).
    const repetido = porChave.get(base);
    const chave = repetido && repetido.price !== preco ? "comanda-" + comanda.id + "-" + it.id : base;
    const existente = porChave.get(chave);
    if (existente) {
      existente.qty = Math.round((existente.qty + it.quantity) * 1000) / 1000;
      continue;
    }
    const linha: LinhaDoCarrinho = { key: chave, name: it.name, price: preco, qty: it.quantity, ...(it.unit ? { unit: it.unit } : {}) };
    porChave.set(chave, linha);
    linhas.push(linha);
  }
  const taxa = taxaDeServico(comanda.subtotal, taxaPct);
  if (taxa > 0) {
    linhas.push({ key: chaveDaTaxa(comanda.id), name: `Taxa de serviço (${taxaPct}%)`, price: taxa, qty: 1 });
  }
  // Salão (16/12/2026): o couvert entra como linha sem produto, pelo mesmo
  // caminho da taxa. A taxa acima sai só do consumo, nunca do couvert.
  const couvert = valorDoCouvert(comanda.couvert);
  if (couvert > 0 && comanda.couvert) {
    linhas.push({ key: chaveDoCouvert(comanda.id), name: nomeDaLinhaDoCouvert(comanda.couvert), price: couvert, qty: 1 });
  }
  return linhas;
}

export function chaveDaTaxa(comandaId: string): string {
  return "comanda-taxa-" + comandaId;
}

/** Linha do carrinho que é a taxa de serviço ou o couvert de uma comanda.
 *  Vai na venda e na nota como sempre foi; só na tela do Caixa ela não é
 *  produto (sem quantidade, sem preço editável, fora da contagem). */
export function ehTaxaOuCouvert(chave: string | null | undefined): boolean {
  return /^comanda-(taxa|couvert)-/.test(String(chave || ""));
}

function esc(s: string): string {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function brl(n: number): string {
  return "R$ " + (Number(n) || 0).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function qtd(n: number): string {
  return String(Math.round((Number(n) || 0) * 1000) / 1000).replace(".", ",");
}

/**
 * Cupom de conferência do consumo (80 mm). NÃO é a venda: é o papel que o
 * cliente confere antes de pagar. Fonte de sistema e traço cheio — fonte fina
 * some na térmica.
 */
export function htmlDoConsumo(opts: { comanda: Comanda; loja: string; taxaPct: number; agora?: Date }): string {
  const { comanda, loja, taxaPct } = opts;
  const taxa = taxaDeServico(comanda.subtotal, taxaPct);
  const couvert = valorDoCouvert(comanda.couvert);
  const total = round2(comanda.subtotal + taxa + couvert);
  const quando = (opts.agora || new Date()).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  const linhas = (comanda.items || []).map((it) =>
    "<tr><td>" + qtd(it.quantity) + "x " + esc(it.name) + "</td><td class=\"v\">" + brl(it.total) + "</td></tr>"
  ).join("");
  return "<!doctype html><html lang=\"pt-BR\"><head><meta charset=\"utf-8\"><title>Comanda " + comanda.number + "</title>" +
    "<style>@page{size:80mm auto;margin:4mm}body{font-family:Consolas,'Lucida Console',monospace;font-size:12px;color:#000;margin:0;width:72mm}" +
    "h1{font-size:15px;margin:0 0 2px;text-align:center}.c{text-align:center}.l{border-top:1px solid #000;margin:6px 0}" +
    "table{width:100%;border-collapse:collapse}td{padding:2px 0;vertical-align:top}.v{text-align:right;white-space:nowrap;padding-left:6px}" +
    ".t td{font-weight:700;font-size:14px;padding-top:4px}.n{font-size:10px;text-align:center;margin-top:8px}</style></head><body>" +
    "<h1>" + esc(loja) + "</h1><div class=\"c\">COMANDA " + esc(rotuloDaComanda(comanda.number, comanda.name)) + "</div>" +
    (comanda.mesa ? "<div class=\"c\">MESA " + esc(String(comanda.mesa.numero).padStart(2, "0")) + "</div>" : "") +
    "<div class=\"c\">" + esc(quando) + "</div>" +
    "<div class=\"l\"></div><table>" + linhas + "</table><div class=\"l\"></div><table>" +
    "<tr><td>Consumo</td><td class=\"v\">" + brl(comanda.subtotal) + "</td></tr>" +
    (taxa > 0 ? "<tr><td>Taxa de serviço (" + taxaPct + "%)</td><td class=\"v\">" + brl(taxa) + "</td></tr>" : "") +
    (couvert > 0 && comanda.couvert ? "<tr><td>" + esc(nomeDaLinhaDoCouvert(comanda.couvert)) + "</td><td class=\"v\">" + brl(couvert) + "</td></tr>" : "") +
    (couvertPago(comanda.couvert) ? "<tr><td>Couvert pago</td><td class=\"v\"></td></tr>" : "") +
    "<tr class=\"t\"><td>TOTAL</td><td class=\"v\">" + brl(total) + "</td></tr></table>" +
    "<div class=\"n\">Conferência de consumo. Não é documento fiscal.</div>" +
    "<script>window.onload=function(){window.print();}</script></body></html>";
}

// ── Painel das abertas (17/10/2026, tc-02) ───────────────────
// O painel "Comandas" do Caixa lista todas as abertas com há quanto tempo
// cada uma está aberta. As contas ficam aqui (testadas em
// __tests__/comandasAbertasPainel.test.tsx).

/** Daqui (minutos) em diante o tempo fica âmbar: quem ainda não pagou. Fixo
 *  por decisão do Caio (17/10); vira configuração só se alguma loja pedir. */
export const ALERTA_DA_COMANDA_MIN = 180;

/** Minutos desde `opened_at`. Data inválida → null (o painel não mostra
 *  tempo nem alerta). Relógio da máquina atrasado não dá tempo negativo. */
export function minutosAberta(openedAt: string | null | undefined, agora: number): number | null {
  if (!openedAt) return null;
  const t = Date.parse(openedAt);
  if (!isFinite(t)) return null;
  return Math.max(0, Math.floor((agora - t) / 60000));
}

/** "agora", "há 18 min", "há 2h14", "há 3h", "há 2 dias". */
export function tempoDaComanda(min: number | null): string {
  if (min == null) return "";
  if (min < 1) return "agora";
  if (min < 60) return "há " + min + " min";
  if (min >= 48 * 60) return "há " + Math.floor(min / 1440) + " dias";
  const h = Math.floor(min / 60), m = min % 60;
  return "há " + h + "h" + (m ? String(m).padStart(2, "0") : "");
}

export function comandaVelha(min: number | null): boolean {
  return min != null && min >= ALERTA_DA_COMANDA_MIN;
}

export type OrdemDasComandas = "antigas" | "numero";

type ParaOrdenar = { number: number; opened_at?: string | null };

/** "antigas" (padrão): a aberta há mais tempo primeiro; sem data vai para o
 *  fim. "numero": crescente. Não muda a lista recebida. */
export function ordenarComandas<T extends ParaOrdenar>(lista: T[], ordem: OrdemDasComandas): T[] {
  const copia = (lista || []).slice();
  if (ordem === "numero") return copia.sort(function (a, b) { return a.number - b.number; });
  return copia.sort(function (a, b) {
    const ta = a.opened_at ? Date.parse(a.opened_at) : NaN;
    const tb = b.opened_at ? Date.parse(b.opened_at) : NaN;
    const va = isFinite(ta), vb = isFinite(tb);
    if (va && vb && ta !== tb) return ta - tb;
    if (va !== vb) return va ? -1 : 1;
    return a.number - b.number;
  });
}

function semAcento(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

/** Busca do painel: número que começa com o digitado, ou mesa e nome que
 *  contêm o texto (sem diferença de acento nem de maiúscula). */
export function filtrarComandas<T extends { number: number; name?: string | null; mesa?: MesaDaComanda | null }>(lista: T[], busca: string): T[] {
  const q = semAcento(String(busca || "").trim());
  if (!q) return lista;
  return lista.filter(function (c) {
    if (/^\d+$/.test(q) && String(c.number).startsWith(q)) return true;
    // Só número: é o da comanda. A mesa se acha por "mesa 1".
    return semAcento(/^\d+$/.test(q) ? nomeDaComanda(c.name) : mesaENome(c)).includes(q);
  });
}

// ── Dividir a conta (17/10/2026, tc-04) ──────────────────────
// Mockup aprovado pelo Caio em 17/10 (Nina): "Cobrar comanda" ganha o modo
// "Dividir a conta". É UMA venda com um pagamento por pessoa — o pagamento
// misto que o Caixa já faz (POST /pdv/sale com payments[]). A nota fiscal sai
// uma vez, com as formas de cada um. O botão só libera quando a soma das
// partes bate com o total da comanda (taxa incluída, se marcada).

/** Quantas pessoas dá para escolher. */
export const PESSOAS_NA_DIVISAO = [2, 3, 4, 5, 6];

/** As formas de cada parte (chaves do Caixa, as mesmas de PAYMENTS no
 *  useCart). Débito e crediário continuam no dividido do carrinho. */
export const FORMAS_NA_DIVISAO = [
  { key: "pix", label: "Pix" },
  { key: "cartao", label: "Cartão" },
  { key: "dinheiro", label: "Dinheiro" },
] as const;

export type ParteDaConta = { method: string; value: number };

/** O que o modal de cobrar manda ao Caixa além da comanda e da taxa. */
export type OpcoesDaCobranca = {
  /** "Dividir a conta": uma parte por pessoa, somando o total. */
  partes?: ParteDaConta[];
  /** "Alguns itens": id do item da comanda → quantidade cobrada agora. */
  itens?: SelecaoDeItens;
};

// ── Cobrar alguns itens (17/10/2026, tc-04) ──────────────────
// Quem vai embora antes paga o que consumiu: a venda leva só os itens
// marcados (comanda_item_ids; comanda_item_qty para parte de uma linha, como
// 2 das 4 cervejas) e a comanda continua aberta com o resto até não sobrar
// item. Só com o backend da migration 392 — é ele que devolve `parcial`.

/** id do item da comanda → quantidade a cobrar agora (0 = não cobra). */
export type SelecaoDeItens = Record<string, number>;

/** O backend sabe cobrar parte da comanda? (devolve `parcial`). */
export function cobraEmPartes(c: Pick<Comanda, "parcial"> | null | undefined): boolean {
  return !!c && typeof c.parcial === "boolean";
}

/** Linha com mais de uma unidade inteira ganha o − / +; o resto (kg,
 *  fração) só marca ou desmarca a linha inteira. */
export function temPasso(quantidade: number): boolean {
  const q = Number(quantidade) || 0;
  return q > 1 && Number.isInteger(q);
}

function qtdNaSelecao(it: ItemDaComanda, sel: SelecaoDeItens): number {
  const q = Number(sel[it.id]) || 0;
  if (q <= 0) return 0;
  return Math.min(q, Number(it.quantity) || 0);
}

/** Quanto vale o que está marcado. */
export function totalDaSelecao(c: Comanda, sel: SelecaoDeItens): number {
  return round2((c.items || []).reduce(function (s, it) { return s + qtdNaSelecao(it, sel) * (Number(it.unit_price) || 0); }, 0));
}

/** A comanda só com o que está marcado (quantidade e total da parte): é ela
 *  que vira o carrinho, e a taxa de serviço sai sobre esse subtotal. */
export function comandaSoComOsItens(c: Comanda, sel: SelecaoDeItens): Comanda {
  const items = (c.items || []).filter(function (it) { return qtdNaSelecao(it, sel) > 0; }).map(function (it) {
    const q = qtdNaSelecao(it, sel);
    return { ...it, quantity: q, total: round2(q * (Number(it.unit_price) || 0)) };
  });
  // O couvert vai com a cobrança da comanda inteira, nunca com uma parte.
  return {
    ...c, items: items, items_count: items.length, subtotal: round2(items.reduce(function (s, it) { return s + it.total; }, 0)),
    ...(c.couvert ? { couvert: null } : {}),
  };
}

/** O que vai no POST da venda: os ids cobrados e, só para a linha cobrada
 *  em parte, a quantidade. Sem nada marcado → ids vazio. */
export function itensCobrados(c: Comanda, sel: SelecaoDeItens): { ids: string[]; qtd: Record<string, number> } {
  const ids: string[] = [];
  const qtd: Record<string, number> = {};
  for (const it of c.items || []) {
    const q = qtdNaSelecao(it, sel);
    if (q <= 0) continue;
    ids.push(it.id);
    if (q < (Number(it.quantity) || 0)) qtd[it.id] = q;
  }
  return { ids: ids, qtd: qtd };
}

/** Os itens da comanda por trás de cada linha do carrinho, quando a venda
 *  cobra só uma parte. `fora` = itens sem linha no carrinho; `couvert` = a
 *  linha do couvert por cobrar, que só entra se a parte virar a comanda toda. */
export type ItensPorLinha = {
  linhas: Record<string, { id: string; q: number }[]>; fora: number;
  couvert?: { key: string; name: string; price: number };
};

/** Liga cada linha do carrinho aos itens da comanda que ela pode cobrar: os
 *  marcados primeiro e, depois, os do mesmo produto e preço que ficaram. */
export function itensPorLinha(c: Comanda, sel: SelecaoDeItens): ItensPorLinha {
  const linhas = linhasParaOCarrinho(comandaSoComOsItens(c, sel));
  const out: ItensPorLinha = { linhas: {}, fora: 0 };
  const couvert = linhasParaOCarrinho(c).find(function (l) { return l.key === chaveDoCouvert(c.id); });
  if (couvert) out.couvert = { key: couvert.key, name: couvert.name, price: couvert.price };
  const itens = c.items || [];
  const marcado = function (it: ItemDaComanda) { return qtdNaSelecao(it, sel) > 0; };
  for (const it of itens.filter(marcado).concat(itens.filter(function (i) { return !marcado(i); }))) {
    const propria = "comanda-" + c.id + "-" + it.id;
    const base = it.product_id ? it.product_id + (it.variant_id ? "__" + it.variant_id : "") : propria;
    const linha = linhas.find(function (l) { return l.key === propria || (l.key === base && l.price === round2(it.unit_price)); });
    if (!linha) { out.fora++; continue; }
    (out.linhas[linha.key] = out.linhas[linha.key] || []).push({ id: it.id, q: Number(it.quantity) || 0 });
  }
  return out;
}

/** 29/12/2026: a quantidade pode mudar no carrinho depois de "Alguns itens".
 *  O que a venda cobra da comanda é o que está no carrinho AGORA: se a venda
 *  leva 3 e a comanda só soubesse de 1, os outros 2 seriam cobrados de novo.
 *  `sobra` = fica alguma coisa na comanda depois desta venda. */
export function cobradoNoCarrinho(
  por: ItensPorLinha, cart: { productId: string; qty: number }[],
): { ids: string[]; qtd: Record<string, number>; sobra: boolean } {
  const ids: string[] = [];
  const qtd: Record<string, number> = {};
  let sobra = por.fora > 0;
  for (const chave of Object.keys(por.linhas)) {
    let resta = cart
      .filter(function (i) { return i.productId.replace(/~c[0-9]+$/, "") === chave; })
      .reduce(function (s, i) { return s + (Number(i.qty) || 0); }, 0);
    for (const it of por.linhas[chave]) {
      const q = Math.round(Math.min(resta, it.q) * 1000) / 1000;
      if (q < it.q) sobra = true;
      if (q <= 0) continue;
      ids.push(it.id);
      if (q < it.q) qtd[it.id] = q;
      resta -= q;
    }
  }
  return { ids: ids, qtd: qtd, sobra: sobra };
}

/** A linha do couvert que a comanda ainda tem por cobrar, pelo servidor.
 *  null = sem couvert, tirado ou já pago; undefined = servidor antigo, que não
 *  fala de couvert (aí o carrinho fica como está). */
export function linhaDoCouvert(c: Comanda): { key: string; name: string; price: number } | null | undefined {
  if (c.couvert === undefined) return undefined;
  const valor = valorDoCouvert(c.couvert);
  if (!(valor > 0) || !c.couvert) return null;
  return { key: chaveDoCouvert(c.id), name: nomeDaLinhaDoCouvert(c.couvert), price: valor };
}

/** A seleção cobre a comanda inteira (todos os itens, cada um na quantidade
 *  toda)? Aí "Alguns itens" é a comanda toda e leva o couvert — o total do
 *  botão e o carrinho usam esta mesma regra. */
export function selecaoEhAComandaToda(c: Comanda, sel: SelecaoDeItens): boolean {
  const r = itensCobrados(c, sel);
  return r.ids.length > 0 && r.ids.length === (c.items || []).length && Object.keys(r.qtd).length === 0;
}

/** O total em `n` partes iguais, em centavos certos. Os centavos que sobram
 *  vão para a primeira pessoa (160 / 3 → 53,34 + 53,33 + 53,33). */
export function partesIguais(total: number, n: number): number[] {
  const pessoas = Math.floor(Number(n) || 0);
  if (pessoas < 1) return [];
  const centavos = Math.max(0, Math.round((Number(total) || 0) * 100));
  const base = Math.floor(centavos / pessoas);
  const partes = new Array(pessoas).fill(base);
  partes[0] += centavos - base * pessoas;
  return partes.map(function (c) { return c / 100; });
}

/** Soma das partes, em centavos certos. */
export function somaDasPartes(valores: number[]): number {
  const c = (valores || []).reduce(function (s, v) { return s + Math.round((Number(v) || 0) * 100); }, 0);
  return c / 100;
}

/** Quanto falta (positivo) ou sobra (negativo) para as partes fecharem com
 *  o total. 0 = confere. */
export function diferencaDaDivisao(valores: number[], total: number): number {
  return (Math.round((Number(total) || 0) * 100) - Math.round(somaDasPartes(valores) * 100)) / 100;
}

/** As partes fecham com o total (ao centavo) e nenhuma é zero ou negativa? */
export function divisaoConfere(valores: number[], total: number): boolean {
  if (!valores || valores.length === 0) return false;
  if (valores.some(function (v) { return !(Number(v) > 0); })) return false;
  return diferencaDaDivisao(valores, total) === 0;
}

/** "53,33", "R$ 1.234,50", "53.33" → número. Vazio ou inválido → null. */
export function valorDigitado(texto: string | null | undefined): number | null {
  let s = String(texto == null ? "" : texto).replace(/[R$\s]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  return Math.round(parseFloat(s) * 100) / 100;
}

/** 53.3 → "53,30" (o que vai no campo de valor). */
export function valorNoCampo(v: number): string {
  return (Number(v) || 0).toFixed(2).replace(".", ",");
}
