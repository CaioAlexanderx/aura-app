// ============================================================
// AURA. — Modelo dos eventos da loja (sino)
// Criado: 01/09/2026
//
// Camada de adaptação entre o feed do backend e a gaveta. Existe para que
// a chegada do contrato final de `app_notifications` (tipos `loja_*`) seja
// uma mudança LOCALIZADA neste arquivo, e não um redesenho da UI.
//
// Três responsabilidades, todas puras (sem React, sem cor literal):
//   1. CATÁLOGO  — `type` → rótulo, severidade padrão, ícone, se exige ação.
//   2. ADAPTAÇÃO — pedido do feed antigo (24h) vira evento `loja_pedido_novo`,
//      então a gaveta tem UM pipeline só e já funciona antes do backend subir.
//   3. AGRUPAMENTO — o corte "precisa de você" x informativo, o recorte por
//      dia e o colapso de vários eventos do mesmo pedido num card só.
//
// Cores saem como TOKEN ('red' | 'amber' | ...), nunca hex: quem resolve é
// o componente via useColors(), senão o modo claro quebra.
// ============================================================
// O shape do fio (StoreEvent, severidade) mora em services/notificationsApi.ts
// — este arquivo é a leitura da UI sobre ele. Import type-only, sem ciclo.
import type {
  OrderNotification, StoreEvent, NotificationSeverity,
} from '@/services/notificationsApi';

export type { StoreEvent, NotificationSeverity };

export type AccentToken = 'red' | 'amber' | 'green' | 'violet' | 'ink3';
export type EventIcon =
  | 'alerta' | 'comprovante' | 'dinheiro' | 'check' | 'sacola'
  | 'caminhao' | 'relogio' | 'caixa' | 'x' | 'sino' | 'pincel';

export interface EventVisual {
  label:          string;             // rótulo canônico do tipo
  severity:       NotificationSeverity;
  requiresAction: boolean;
  accent:         AccentToken;
  icon:           EventIcon;
  glyph:          string;             // fallback nativo (sem SVG)
  ctaLabel?:      string;
  fallbackRoute?: string;
}

/** Aba Calendário do Financeiro (28/12/2026). */
const ROTA_DO_CALENDARIO = '/financeiro?tab=calendario';

type CatalogEntry = Omit<EventVisual, 'severity'> & {
  severity: NotificationSeverity;
  /** A cor do tipo vale também em 'atencao' (senão, âmbar). Crítico é sempre vermelho. */
  corPropria?: boolean;
};

// ── Catálogo ───────────────────────────────────────────────────────────────
// `requiresAction` é o que decide o corte no topo da gaveta. Só entra aqui o
// que trava dinheiro ou pedido esperando mão humana. "Pedido entregue" é
// informação; "comprovante enviado" é trabalho parado.
const CATALOG: Record<string, CatalogEntry> = {
  loja_sem_pagamento_configurado: {
    label: 'Loja sem meio de pagamento', severity: 'critico', requiresAction: true,
    accent: 'red', icon: 'alerta', glyph: '⚠️',
    ctaLabel: 'Configurar pagamento', fallbackRoute: '/canal',
  },
  loja_comprovante_enviado: {
    label: 'Comprovante para conferir', severity: 'atencao', requiresAction: true,
    accent: 'amber', icon: 'comprovante', glyph: '🧾',
    ctaLabel: 'Conferir comprovante', fallbackRoute: '/canal',
  },
  // 28/09/2026 (QA rodada 2, achado LJ-29/LJ-33: "Já paguei" sem
  // comprovante não avisava a lojista — nada entrava em "Precisa de
  // você", só "Pedido novo"). Backend novo (aura-backend #762) emite
  // este evento quando a cliente diz que pagou (com ou sem anexar
  // comprovante), pra ela sempre ter onde conferir.
  loja_pagamento_a_conferir: {
    label: 'Pagamento a conferir', severity: 'atencao', requiresAction: true,
    accent: 'amber', icon: 'dinheiro', glyph: '💰',
    ctaLabel: 'Conferir pagamento', fallbackRoute: '/canal',
  },
  loja_pix_expirado: {
    label: 'PIX expirou sem pagamento', severity: 'atencao', requiresAction: true,
    accent: 'amber', icon: 'relogio', glyph: '⏰',
    ctaLabel: 'Ver pedido', fallbackRoute: '/canal',
  },
  loja_estoque_baixo: {
    label: 'Chegou ao mínimo', severity: 'atencao', requiresAction: true,
    accent: 'amber', icon: 'caixa', glyph: '📦',
    ctaLabel: 'Ver pedido', fallbackRoute: '/estoque?repor=1',
  },
  // 28/12/2026: os dois abrem o pedido pronto (cta_route do servidor traz o
  // aviso); a queda daqui abre o Repor estoque, nunca a tela geral.
  loja_estoque_zerado: {
    label: 'Acabou no estoque', severity: 'atencao', requiresAction: true,
    accent: 'amber', icon: 'caixa', glyph: '📦',
    ctaLabel: 'Ver pedido', fallbackRoute: '/estoque?repor=1',
  },
  // 30/12/2026: entrou no estoque uma peça que alguém pediu para avisar. O
  // servidor manda o link daquele aviso; a queda abre todos por chamar.
  loja_chegou_o_que_esperavam: {
    label: 'Chegou o que clientes esperavam', severity: 'atencao', requiresAction: true,
    accent: 'amber', icon: 'caixa', glyph: '📦',
    ctaLabel: 'Ver quem esperava', fallbackRoute: '/estoque/quem-esperava',
  },
  // 25/09/2026: lembretes do Financeiro (backend jobs/expenseDueReminderJob).
  // Somem depois de vistos — ver SOME_AO_VER.
  // 28/12/2026 (Calendário do Financeiro): mais três tipos, e o link passa a
  // abrir o dia, a conta ou as parcelas, nunca a página geral. Quem manda o
  // link é o servidor (cta_route); a queda daqui é a aba Calendário.
  loja_conta_vencendo: {
    label: 'Conta a pagar vencendo', severity: 'atencao', requiresAction: true,
    accent: 'amber', icon: 'dinheiro', glyph: '💸',
    ctaLabel: 'Ver contas a pagar', fallbackRoute: ROTA_DO_CALENDARIO,
  },
  loja_conta_a_receber_vencendo: {
    label: 'Conta a receber vencendo', severity: 'atencao', requiresAction: true,
    accent: 'amber', icon: 'dinheiro', glyph: '💰',
    ctaLabel: 'Ver contas a receber', fallbackRoute: ROTA_DO_CALENDARIO,
  },
  loja_parcelas_vencendo: {
    label: 'Parcelas do crediário vencendo', severity: 'atencao', requiresAction: true,
    accent: 'amber', icon: 'dinheiro', glyph: '💳',
    ctaLabel: 'Ver parcelas', fallbackRoute: ROTA_DO_CALENDARIO,
  },
  loja_conta_atrasada: {
    label: 'Conta atrasada', severity: 'atencao', requiresAction: true,
    accent: 'amber', icon: 'alerta', glyph: '⚠️',
    ctaLabel: 'Ver atrasadas', fallbackRoute: ROTA_DO_CALENDARIO + '&ver=atrasadas',
  },
  // 26/09/2026 (achado A4 do QA da vitrine): a cliente respondeu a arte
  // pelo link de aprovação. O ajuste é trabalho parado — ela espera a arte
  // nova; a aprovação é informativa (o pedido já foi para "Aprovado"). O
  // backend manda cta_route /studio/pedidos/<id>, que abre o pedido com o
  // histórico de aprovação; a produção é só a queda se ele faltar.
  loja_ajuste_pedido: {
    label: 'Ajuste pedido na arte', severity: 'atencao', requiresAction: true,
    accent: 'amber', icon: 'pincel', glyph: '✎',
    ctaLabel: 'Ver ajuste', fallbackRoute: '/studio/producao',
  },
  loja_arte_aprovada: {
    label: 'Arte aprovada', severity: 'info', requiresAction: false,
    accent: 'green', icon: 'check', glyph: '✓',
    ctaLabel: 'Ver pedido', fallbackRoute: '/studio/producao',
  },
  loja_pedido_novo: {
    label: 'Pedido novo', severity: 'info', requiresAction: false,
    accent: 'violet', icon: 'sacola', glyph: '🛍️',
    ctaLabel: 'Ver pedido', fallbackRoute: '/canal',
  },
  loja_pedido_pago: {
    label: 'Pagamento confirmado', severity: 'info', requiresAction: false,
    accent: 'green', icon: 'check', glyph: '✅',
    ctaLabel: 'Ver pedido', fallbackRoute: '/canal',
  },
  loja_sinal_pago: {
    label: 'Sinal pago', severity: 'info', requiresAction: false,
    accent: 'green', icon: 'dinheiro', glyph: '💰',
    ctaLabel: 'Ver encomenda', fallbackRoute: '/canal',
  },
  loja_pedido_saiu_entrega: {
    label: 'Saiu para entrega', severity: 'info', requiresAction: false,
    accent: 'violet', icon: 'caminhao', glyph: '🚚',
    ctaLabel: 'Ver pedido', fallbackRoute: '/canal',
  },
  loja_pedido_entregue: {
    label: 'Pedido entregue', severity: 'info', requiresAction: false,
    accent: 'green', icon: 'check', glyph: '✅',
    ctaLabel: 'Ver pedido', fallbackRoute: '/canal',
  },
  loja_pedido_cancelado: {
    label: 'Pedido cancelado', severity: 'info', requiresAction: false,
    accent: 'ink3', icon: 'x', glyph: '✖️',
    ctaLabel: 'Ver pedido', fallbackRoute: '/canal',
  },
  // 04/11/2026 (Aura-backend #953): avisos do Caixa no celular. Crediário e
  // orçamento também entram no sino; venda realizada é SÓ push (o backend
  // não cria a linha), o catálogo tem a entrada só para um card antigo ou
  // um ajuste futuro não cair no genérico.
  loja_crediario_recebido: {
    label: 'Recebido no crediário', severity: 'info', requiresAction: false,
    accent: 'green', icon: 'dinheiro', glyph: '💳',
    ctaLabel: 'Ver carnê', fallbackRoute: '/crediario',
  },
  loja_orcamento_aprovado: {
    label: 'Orçamento aprovado', severity: 'info', requiresAction: false,
    accent: 'violet', icon: 'check', glyph: '📋',
    ctaLabel: 'Ver orçamento', fallbackRoute: '/matcon/orcamentos',
  },
  // 31/12/2026 (Quero essa): alguém reservou pelo link da peça. A sacola e o
  // violeta são os do cartão da reserva no Caixa. O servidor manda
  // /pdv?empresa=<id>, que troca de loja antes da tela (useEmpresaPeloLink).
  loja_reserva_nova: {
    label: 'Reserva nova', severity: 'atencao', requiresAction: true,
    accent: 'violet', corPropria: true, icon: 'sacola', glyph: '🛍️',
    ctaLabel: 'Abrir o Caixa', fallbackRoute: '/pdv',
  },
  loja_venda_realizada: {
    label: 'Venda realizada', severity: 'info', requiresAction: false,
    accent: 'violet', icon: 'sacola', glyph: '🛒',
    ctaLabel: 'Ver venda', fallbackRoute: '/vendas',
  },
};

const FALLBACK: CatalogEntry = {
  label: 'Aviso da loja', severity: 'info', requiresAction: false,
  accent: 'violet', icon: 'sino', glyph: '🔔',
};

const ACCENT_BY_SEVERITY: Record<NotificationSeverity, AccentToken> = {
  critico: 'red',
  atencao: 'amber',
  info:    'violet',
};

/**
 * Resolve a aparência de um evento. A severidade do servidor VENCE a do
 * catálogo (o backend é a autoridade e pode escalar um tipo conhecido); tipo
 * desconhecido não some da gaveta — cai no fallback genérico.
 */
export function visualForEvent(ev: Pick<StoreEvent, 'type' | 'severity'>): EventVisual {
  const base     = CATALOG[ev.type] || FALLBACK;
  const severity = ev.severity || base.severity;
  const known    = !!CATALOG[ev.type];
  return {
    ...base,
    severity,
    // Crítico sempre pede mão humana, mesmo em tipo que o front ainda não
    // conhece — é o único jeito de um evento novo do backend não passar batido.
    requiresAction: severity === 'critico' ? true : (known ? base.requiresAction : severity !== 'info'),
    accent:         severity === 'info' || (severity === 'atencao' && base.corPropria) ? base.accent : ACCENT_BY_SEVERITY[severity],
  };
}

/**
 * Para onde o toque no card leva: o link do servidor, com os parâmetros dele;
 * sem link, a queda do catálogo. Lembrete de conta gravado antes do calendário
 * traz só '/financeiro' (a página geral) e abre o calendário.
 */
export function rotaDoEvento(ev: Pick<StoreEvent, 'type' | 'severity' | 'cta_route'>): string | undefined {
  const queda = visualForEvent(ev).fallbackRoute;
  if (ev.cta_route === '/financeiro' && SOME_AO_VER.has(ev.type)) return queda;
  return ev.cta_route || queda;
}

export function severityLabel(s: NotificationSeverity): string | null {
  if (s === 'critico') return 'Crítico';
  if (s === 'atencao') return 'Ação';
  return null;   // info não ganha selo — senão todo card vira etiqueta
}

/**
 * Selo do card. Grupo do pedido (QA final 28/09/2026, LJ-29): o card do
 * grupo usava a severidade do evento mais recente e ficava com "AÇÃO"
 * mesmo quando nada ali pedia mais nada (o pagamento a conferir de um
 * pedido que a própria lojista já recusou). Agora o grupo só tem selo se
 * algum evento dele ainda pede ação; evento resolvido não ganha selo.
 */
export function seloDoCard(item: Pick<FeedItem, 'event' | 'events' | 'grouped'>): string | null {
  const lista = item.grouped ? item.events : [item.event];
  const abertos = lista.filter((e) => !e.resolved);
  if (!abertos.length) return null;
  const pior = abertos
    .map((e) => visualForEvent(e).severity)
    .sort((a, b) => SEVERITY_RANK[a] - SEVERITY_RANK[b])[0];
  return severityLabel(pior);
}

// ── Adaptação do feed antigo ───────────────────────────────────────────────
const SOURCE_LABEL: Record<string, string> = {
  canal_digital: 'Canal Digital',
  studio:        'Studio',
  pdv:           'Caixa',
};
const SOURCE_ROUTE: Record<string, string> = {
  canal_digital: '/canal',
  studio:        '/canal',
  pdv:           '/vendas',
};

export function sourceLabel(s: string): string {
  return SOURCE_LABEL[s] || 'Pedido';
}

export function fmtMoney(v?: number | null): string {
  if (v == null || Number.isNaN(Number(v))) return '';
  return 'R$ ' + Number(v).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Pedido do endpoint antigo (janela de 24h) vira evento `loja_pedido_novo`.
 * Enquanto o backend não emitir os `loja_*`, a gaveta nova já roda com isto.
 * Quando emitir, o dedupe por `entity_id` evita pedido duplicado no feed.
 */
export function ordersToEvents(orders: OrderNotification[]): StoreEvent[] {
  return (orders || []).map(o => ({
    id:           'pedido:' + o.id,
    type:         'loja_pedido_novo',
    title:        sourceLabel(o.source) + ' — Pedido #' + o.order_number,
    body:         [o.customer_name, fmtMoney(o.total)].filter(Boolean).join(' · '),
    severity:     'info' as NotificationSeverity,
    entity_id:    'pedido:' + o.id,
    entity_label: 'Pedido #' + o.order_number,
    // p-194: o servidor manda a rota própria só para a frente Personalizados
    cta_route:    (typeof o.cta_route === 'string' && o.cta_route.startsWith('/') ? o.cta_route : '') || SOURCE_ROUTE[o.source] || '/canal',
    created_at:   o.created_at,
    read_at:      null,
  }));
}

// ── Agrupamento ────────────────────────────────────────────────────────────
export interface FeedItem {
  key:      string;
  event:    StoreEvent;      // representante (o mais recente do grupo)
  events:   StoreEvent[];    // 1 quando não é grupo
  unread:   number;
  grouped:  boolean;
  label:    string;          // título do card
}

export interface FeedSection {
  key:   string;             // 'acoes' | '2026-09-01'
  kind:  'acao' | 'dia';
  label: string;             // 'Precisa de você' | 'Hoje' | 'Ontem' | '28/08'
  items: FeedItem[];
}

export interface Feed {
  acoes:       FeedItem[];
  dias:        FeedSection[];
  unreadCount: number;       // eventos não lidos
  actionCount: number;       // pendências abertas (dirige o selo do topo)
  total:       number;
}

function ts(iso: string): number {
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? 0 : t;
}

function dayKey(d: Date): string {
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return d.getFullYear() + '-' + mm + '-' + dd;
}

export function dayLabel(iso: string, now: number = Date.now()): string {
  const d     = new Date(iso);
  const hoje  = new Date(now);
  const ontem = new Date(now - 86400000);
  if (dayKey(d) === dayKey(hoje))  return 'Hoje';
  if (dayKey(d) === dayKey(ontem)) return 'Ontem';
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return dd + '/' + mm;
}

export function relTime(iso: string, now: number = Date.now()): string {
  const diff = (now - ts(iso)) / 1000;
  if (diff < 60)    return 'agora';
  if (diff < 3600)  return Math.floor(diff / 60) + 'min';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h';
  return Math.floor(diff / 86400) + 'd';
}

const SEVERITY_RANK: Record<NotificationSeverity, number> = { critico: 0, atencao: 1, info: 2 };

function mkItem(events: StoreEvent[]): FeedItem {
  const rep     = events[0];
  const grouped = events.length > 1;
  return {
    key:     grouped ? 'g:' + (rep.entity_id || rep.id) : 'e:' + rep.id,
    event:   rep,
    events,
    unread:  events.filter(e => !e.read_at).length,
    grouped,
    label:   grouped ? (rep.entity_label || visualForEvent(rep).label) : visualForEvent(rep).label,
  };
}

/**
 * Monta o feed da gaveta.
 *
 * Regras (as três que o mockup de 01/09/2026 validou):
 *  1. Pendência ABERTA (exige ação e ainda não lida) sobe para "Precisa de
 *     você", ordenada por severidade e depois por recência. Quando é lida,
 *     desce para o dia — senão a seção só cresce e vira paredão também.
 *  2. O resto é fatiado por dia (Hoje / Ontem / dd/mm).
 *  3. Dentro do dia, 2+ eventos do MESMO `entity_id` colapsam num card só.
 *     É isso que faz uma loja de 200 pedidos/dia caber na tela.
 */
// Um evento destes tipos RESOLVE a pendência do tipo indicado, do MESMO
// `entity_id` — achado do QA (28/09/2026): "Ajuste pedido #N" continuava
// em "Precisa de você" mesmo depois de a arte já ter sido aprovada
// (loja_arte_aprovada chega DEPOIS do ajuste, no mesmo pedido).
//
// QA final (28/09/2026, LJ-29): depois de "Recusar pagamento", o
// "Pagamento a conferir" do pedido seguia pedindo ação. Pagou ou cancelou,
// não há mais o que conferir. O Pix expirado só sai quando o pedido é pago
// — o cancelamento automático é justamente o que o aviso conta. O backend
// novo também manda `resolved` (aura-backend, services/eventoResolvido),
// lendo o estado atual do pedido; esta regra cobre o backend antigo.
const RESOLVE: Partial<Record<string, string[]>> = {
  loja_ajuste_pedido:        ["loja_arte_aprovada"],
  loja_pagamento_a_conferir: ["loja_pedido_pago", "loja_pedido_cancelado"],
  loja_comprovante_enviado:  ["loja_pedido_pago", "loja_pedido_cancelado"],
  loja_pix_expirado:         ["loja_pedido_pago"],
};

/** O aviso já foi resolvido pelo que aconteceu depois no mesmo pedido? */
function foiResolvido(ev: StoreEvent, resolvidoEm: Map<string, number>): boolean {
  if (ev.resolved) return true;
  const tipos = RESOLVE[ev.type];
  if (!tipos || !ev.entity_id) return false;
  const quando = ts(ev.created_at);
  return tipos.some((tipo) => (resolvidoEm.get(`${ev.entity_id}:${tipo}`) ?? -Infinity) >= quando);
}

export function buildFeed(events: StoreEvent[], now: number = Date.now()): Feed {
  const lista = [...(events || [])].sort((a, b) => ts(b.created_at) - ts(a.created_at));

  // O timestamp mais recente de cada tipo "resolvedor", por entidade —
  // para saber se ele aconteceu DEPOIS da pendência que resolve.
  const resolvidoEm = new Map<string, number>(); // `${entity_id}:${tipo}` -> ts
  for (const ev of lista) {
    if (!ev.entity_id) continue;
    const chave = `${ev.entity_id}:${ev.type}`;
    const t = ts(ev.created_at);
    const atual = resolvidoEm.get(chave);
    if (atual == null || t > atual) resolvidoEm.set(chave, t);
  }

  const pendentes: StoreEvent[] = [];
  const resto:     StoreEvent[] = [];
  for (const original of lista) {
    const resolvido = foiResolvido(original, resolvidoEm);
    // Resolvido vira informativo: sem selo "Ação" nem fundo âmbar, também
    // dentro do grupo do pedido (seloDoCard).
    const ev = resolvido && !original.resolved
      ? { ...original, resolved: true, severity: 'info' as NotificationSeverity }
      : original;
    const v = visualForEvent(ev);
    if (v.requiresAction && !ev.read_at && !resolvido) pendentes.push(ev);
    else resto.push(ev);
  }

  pendentes.sort((a, b) => {
    const ra = SEVERITY_RANK[visualForEvent(a).severity];
    const rb = SEVERITY_RANK[visualForEvent(b).severity];
    if (ra !== rb) return ra - rb;
    return ts(b.created_at) - ts(a.created_at);
  });

  // Agrupa o informativo por dia, preservando a ordem (lista já é desc).
  const porDia = new Map<string, StoreEvent[]>();
  for (const ev of resto) {
    const k = dayKey(new Date(ev.created_at));
    const arr = porDia.get(k);
    if (arr) arr.push(ev);
    else porDia.set(k, [ev]);
  }

  const dias: FeedSection[] = [];
  porDia.forEach((doDia, k) => {
    const porEntidade = new Map<string, StoreEvent[]>();
    const itens: FeedItem[] = [];
    for (const ev of doDia) {
      if (!ev.entity_id) { itens.push(mkItem([ev])); continue; }
      const arr = porEntidade.get(ev.entity_id);
      if (arr) { arr.push(ev); continue; }
      const novo: StoreEvent[] = [ev];
      porEntidade.set(ev.entity_id, novo);
      itens.push(mkItem(novo));      // placeholder — recalculado abaixo
    }
    // Recalcula os cards que viraram grupo (o array cresceu depois do push).
    const finais = itens.map(it => (it.events.length > 1 ? mkItem(it.events) : it));
    dias.push({ key: k, kind: 'dia', label: dayLabel(doDia[0].created_at, now), items: finais });
  });

  return {
    acoes:       pendentes.map(ev => mkItem([ev])),
    dias,
    unreadCount: lista.filter(e => !e.read_at).length,
    actionCount: pendentes.length,
    total:       lista.length,
  };
}

// ── Preferências ───────────────────────────────────────────────────────────
export interface PrefRow {
  type:     string;
  nome:     string;
  desc:     string;
  fixo?:    boolean;   // não desligável — trava dinheiro/pedido
  padrao:   boolean;
  /** Só existe para a loja que tem o crediário; sem ele a linha some. */
  soComCrediario?: boolean;
  /** Só existe com "Avisar quando chegar" no ar nesta loja (o servidor responde). */
  soComAvisarChegada?: boolean;
  /** Só existe com a função ligada no servidor: o `catalog` das preferências traz o tipo. */
  soNoCatalogo?: boolean;
}
export interface PrefSection { titulo: string; nota?: string; linhas: PrefRow[] }

// Defaults sensatos: o que pede decisão vem ligado e travado; o que a lojista
// mesmo dispara (saiu para entrega, entregue) vem desligado, senão ela recebe
// sino do próprio clique.
export const PREF_SECTIONS: PrefSection[] = [
  {
    titulo: 'Sempre ligado',
    linhas: [
      { type: 'loja_sem_pagamento_configurado', nome: 'Loja sem meio de pagamento', desc: 'A vitrine no ar sem ninguém conseguir pagar.', fixo: true, padrao: true },
      { type: 'loja_comprovante_enviado',       nome: 'Comprovante para conferir',  desc: 'O pedido trava até você olhar o comprovante.', fixo: true, padrao: true },
    ],
  },
  // 04/11/2026: os avisos do Caixa no celular (Aura-backend #953). A
  // preferência é da empresa, como as outras: desligar aqui desliga para
  // todo mundo, no celular e no sino. Quem recebe cada um é regra do
  // backend (dona, acesso total, Financeiro; nunca quem causou o evento).
  {
    titulo: 'Caixa e crediário',
    linhas: [
      { type: 'loja_venda_realizada',    nome: 'Venda realizada',        desc: 'Cada venda fechada no Caixa. Só no celular, não entra no sino. Quem vendeu não recebe.', padrao: true },
      { type: 'loja_crediario_recebido', nome: 'Recebido no crediário',  desc: 'Cliente pagou parcela ou abateu o carnê.', padrao: true },
      { type: 'loja_orcamento_aprovado', nome: 'Orçamento aprovado',     desc: 'O cliente aceitou pelo link ou o orçamento virou venda.', padrao: true },
    ],
  },
  {
    titulo: 'Dinheiro',
    linhas: [
      { type: 'loja_pedido_pago',  nome: 'Pagamento confirmado', desc: 'PIX, cartão ou boleto que caiu.', padrao: true },
      { type: 'loja_sinal_pago',   nome: 'Sinal pago',           desc: 'Entrada de encomenda do Studio.', padrao: true },
      { type: 'loja_pix_expirado', nome: 'PIX expirou',          desc: 'A cobrança venceu antes de o cliente pagar.', padrao: true },
      { type: 'loja_pagamento_a_conferir', nome: 'Pagamento a conferir', desc: 'A cliente disse que pagou — confira antes de aprovar.', fixo: true, padrao: true },
    ],
  },
  {
    titulo: 'Pedidos',
    linhas: [
      { type: 'loja_pedido_novo',       nome: 'Pedido novo',       desc: 'Chegou pedido na vitrine.', padrao: true },
      { type: 'loja_reserva_nova',      nome: 'Reserva nova',      desc: 'Quando alguém reserva pelo link Quero essa.', padrao: true, soNoCatalogo: true },
      { type: 'loja_pedido_saiu_entrega', nome: 'Saiu para entrega', desc: 'Em geral quem marca é você — vem desligado.', padrao: false },
      { type: 'loja_pedido_entregue',   nome: 'Pedido entregue',   desc: 'Fecha o ciclo do pedido.', padrao: false },
      { type: 'loja_pedido_cancelado',  nome: 'Pedido cancelado',  desc: 'Cliente ou você desfez a venda.', padrao: true },
    ],
  },
  {
    titulo: 'Aprovação de arte (Studio)',
    linhas: [
      { type: 'loja_ajuste_pedido', nome: 'Ajuste pedido', desc: 'A cliente pediu ajuste na arte e espera a versão nova.', padrao: true },
      { type: 'loja_arte_aprovada', nome: 'Arte aprovada', desc: 'A cliente aprovou a arte pelo link. O pedido segue para a produção.', padrao: true },
    ],
  },
  {
    titulo: 'Financeiro',
    nota: 'Recebe quem tem acesso ao Financeiro. Tocar no aviso abre direto a conta ou as parcelas daquele dia.',
    linhas: [
      { type: 'loja_conta_vencendo',           nome: 'Conta a pagar vencendo',         desc: '2 dias antes e no dia do vencimento, às 8h.', padrao: true },
      { type: 'loja_conta_a_receber_vencendo', nome: 'Conta a receber vencendo',       desc: 'No dia do vencimento, às 8h.', padrao: true },
      { type: 'loja_parcelas_vencendo',        nome: 'Parcelas do crediário vencendo', desc: 'Um aviso por dia, com as parcelas que vencem.', padrao: true, soComCrediario: true },
      { type: 'loja_conta_atrasada',           nome: 'Conta atrasada',                 desc: 'No dia seguinte, se continuar em aberto.', padrao: true },
    ],
  },
  {
    titulo: 'Estoque e loja',
    linhas: [
      { type: 'loja_estoque_baixo',  nome: 'Produto chegou ao mínimo', desc: 'Na hora em que chega ao mínimo. Mais um aviso às 8h do dia seguinte, se ainda estiver no mínimo e sem pedido enviado.', padrao: true },
      { type: 'loja_estoque_zerado', nome: 'Produto acabou',           desc: 'Na hora em que zera um produto que tem mínimo.', padrao: true },
      { type: 'loja_chegou_o_que_esperavam', nome: 'Chegou o que clientes esperavam', desc: 'Quando entra no estoque uma peça que alguém pediu para avisar.', padrao: true, soComAvisarChegada: true },
      { type: 'app_banner',         nome: 'Novidades da Aura',        desc: 'Recursos novos e avisos do time.', padrao: true },
    ],
  },
];

// ── "Visualizou, sumiu" (25/09/2026) ──────────────────────────────────────
// Lembrete não é trabalho parado: depois que a lojista viu, ele não tem por
// que continuar no sino. Os tipos abaixo viram LIDOS quando a gaveta que os
// mostrou FECHA (e não ao abrir: o poll de 30s tiraria o card da frente dela
// no meio da leitura). O que chegou com a gaveta aberta não foi visto e fica
// para a próxima abertura.
export const SOME_AO_VER: ReadonlySet<string> = new Set([
  'loja_conta_vencendo',
  'loja_conta_a_receber_vencendo',
  'loja_parcelas_vencendo',
  'loja_conta_atrasada',
]);

/** Ids dos eventos que somem depois de vistos, entre os que estão na tela agora. */
export function idsQueSomemAoVer(events: StoreEvent[]): string[] {
  return (events || []).filter((e) => SOME_AO_VER.has(e.type) && !e.read_at).map((e) => e.id);
}

/** As seções que esta loja vê: sem crediário, o aviso das parcelas não existe. */
export function secoesDePreferencia(temCrediario: boolean): PrefSection[] {
  if (temCrediario) return PREF_SECTIONS;
  return PREF_SECTIONS.map(s => ({ ...s, linhas: s.linhas.filter(r => !r.soComCrediario) }));
}

export const PREF_ROWS: PrefRow[] = PREF_SECTIONS.reduce<PrefRow[]>(
  (acc, s) => acc.concat(s.linhas), []
);

export function defaultPrefs(): Record<string, boolean> {
  const out: Record<string, boolean> = {};
  // O que só existe com a função ligada fica de fora: mandar um tipo que o
  // servidor não conhece faz ele recusar a gravação inteira.
  PREF_ROWS.forEach(r => { if (!r.soNoCatalogo) out[r.type] = r.padrao; });
  return out;
}

/** Mescla o que veio do servidor sobre os defaults; tipo fixo nunca fica off. */
export function mergePrefs(remote?: Record<string, boolean> | null): Record<string, boolean> {
  const out = defaultPrefs();
  if (remote) {
    Object.keys(remote).forEach(k => { out[k] = !!remote[k]; });
  }
  PREF_ROWS.forEach(r => { if (r.fixo) out[r.type] = true; });
  return out;
}

/**
 * A resposta do GET das preferências. `preferences` traz até o tipo de uma
 * função desligada no servidor; quem diz o que existe é o `catalog`. A linha que
 * não existe sai do resultado, e a tela não a mostra (prefVisivel).
 */
export function prefsDoServidor(res?: { preferences?: Record<string, boolean>; catalog?: Array<{ type: string }> } | null): Record<string, boolean> {
  const out = mergePrefs(res?.preferences);
  const existe = new Set((res?.catalog || []).map(c => c.type));
  PREF_ROWS.forEach(r => { if (r.soNoCatalogo && !existe.has(r.type)) delete out[r.type]; });
  return out;
}
export const prefVisivel = (r: PrefRow, prefs: Record<string, boolean>): boolean => !r.soNoCatalogo || r.type in prefs;

/** Todos os avisos desligáveis estão off? (dirige o texto do estado vazio.)
 *  Sem crediário, a linha das parcelas não conta: a loja não a vê e não teria
 *  como desligar. */
export function allMuted(prefs: Record<string, boolean>, temCrediario = true): boolean {
  const opcionais = PREF_ROWS.filter(r => !r.fixo && !r.soComAvisarChegada && prefVisivel(r, prefs) && (temCrediario || !r.soComCrediario));
  return opcionais.length > 0 && opcionais.every(r => !prefs[r.type]);
}
