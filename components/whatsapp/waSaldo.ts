// ============================================================
// waSaldo — leitura pura dos três saldos do WhatsApp da loja
//
// O servidor é quem decide; esta função só LÊ o que ele mandou e escolhe
// as palavras da tela. Duas regras:
//
// 1. Número ausente, negativo ou torto = saldo desconhecido = null. Quem
//    recebe null trava (nenhum botão de envio ativo) e diz que não
//    conseguiu ler. Nunca completa com zero nem com "ilimitado".
// 2. Os textos são os de Limites.dc.html, sem inventar.
// ============================================================
import type { WaSaldoBaldeRaw, WaSaldoRaw } from "@/services/waConfigApi";
import type { WaStatus } from "@/services/waApi";

export type BaldeKey = "novidades" | "avisos" | "aurinha";

export interface Balde {
  key: BaldeKey;
  rotulo: string;
  total: number;
  usado: number;
  restante: number;
  /** 0..1 do que JÁ foi gasto (para a barra). */
  gasto: number;
  esgotado: boolean;
  /** Restam 20% do total ou menos (e ainda sobra algum). */
  acabando: boolean;
  /** "Faltam N" quando acabando; null fora disso. */
  faltam: string | null;
  /** "72 de 100 livres". */
  livres: string;
  /** Frase de esgotado; null enquanto sobra. */
  textoEsgotado: string | null;
  /** Chave do aviso de 20% (uma vez por chave); null se o servidor não mandou. */
  avisoChave: string | null;
  /** ISO "AAAA-MM-DD" de quando volta; null = não volta sozinho (Essencial sem add-on). */
  renovaEm: string | null;
  /** O pacote que a tela oferece comprar (preço e quantidade vêm do servidor). */
  pacote: { qty: number; precoCentavos: number; precoTxt: string; rotulo: string } | null;
}

export interface SaldoInfo {
  baldes: Balde[];
  novidades: Balde;
  avisos: Balde;
  aurinha: Balde;
  mesNome: string;
  proximoMesNome: string;
  /** Saldo que não renova (teste, ou Essencial sem franquia). */
  presente: boolean;
  /** Loja no teste (trial): saldo de 20 avisos e 5 novidades, uma vez só. */
  teste: boolean;
  /** Fim do teste (ISO), quando o servidor mandou. */
  testeAte: string | null;
  /** Os 15 dias de WhatsApp do assinante do Essencial (fase "bonus"). */
  bonus: boolean;
  /** Fim dos 15 dias (ISO). */
  bonusAte: string | null;
  /** Número de hoje (coexistência: continua no celular). false = número novo, só na Aura. */
  coexistencia: boolean;
  /** Frase do saldo do teste ("No teste: 20 avisos e 5 novidades..."); null fora do teste. */
  textoPresente: string | null;
  /** Saldo que não renova e algum esgotado. A oferta "+ R$ 29" saiu (28/11): quem decide o texto é a tela. */
  mostrarOferta: boolean;
  /** O número está em atenção (qualidade/pausa): pausa as novidades. */
  numeroEmAtencao: boolean;
  /** Trava WA_SALDO_ATIVO ligada no servidor (desligada: as guardas antigas valem). */
  ativo: boolean;
}

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
];

const ROTULOS: Record<BaldeKey, string> = {
  novidades: "Novidades",
  avisos: "Avisos e cobranças",
  aurinha: "Conversas da Aurinha",
};

function inteiro(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null;
}

/** Mês de referência: "AAAA-MM" do servidor; sem ele, o mês de hoje. */
export function waMesDoSaldo(mesRef: string | null | undefined, hoje: Date = new Date()): { nome: string; proximo: string } {
  let idx = hoje.getMonth();
  const m = /^(\d{4})-(\d{2})$/.exec(String(mesRef || ""));
  if (m) {
    const n = Number(m[2]) - 1;
    if (n >= 0 && n <= 11) idx = n;
  }
  return { nome: MESES[idx], proximo: MESES[(idx + 1) % 12] };
}

const ROTULO_PACOTE: Record<BaldeKey, string> = {
  novidades: "novidades",
  avisos: "avisos",
  aurinha: "conversas da Aurinha",
};

/** 6900 -> "R$ 69"; 1990 -> "R$ 19,90". */
export function precoPacote(centavos: number): string {
  const reais = Math.floor(centavos / 100);
  const cent = centavos % 100;
  return cent === 0 ? `R$ ${reais}` : `R$ ${reais},${String(cent).padStart(2, "0")}`;
}

/** Mês (nome) de um ISO "AAAA-MM-DD"; torto = null. */
function mesDoIso(iso: string | null | undefined): string | null {
  const m = /^\d{4}-(\d{2})-\d{2}/.exec(String(iso || ""));
  if (!m) return null;
  const i = Number(m[1]) - 1;
  return i >= 0 && i <= 11 ? MESES[i] : null;
}

function lerBalde(key: BaldeKey, raw: WaSaldoBaldeRaw | null | undefined, mes: { nome: string; proximo: string }, semCobrancas: boolean = false): Balde | null {
  if (!raw || typeof raw !== "object") return null;
  const total = inteiro(raw.total);
  if (total == null) return null;
  const usado = inteiro(raw.usado);
  let restante = inteiro(raw.restante);
  if (restante == null && usado != null) restante = Math.max(0, total - usado);
  if (restante == null) return null;
  restante = Math.min(restante, total);
  const gastoN = usado != null ? usado : total - restante;
  // Na dúvida, o mais cauteloso: esgotado se o número OU a flag disserem.
  const esgotado = restante <= 0 || raw.esgotado === true;
  const acabando = !esgotado && ((total > 0 && restante <= total * 0.2) || raw.baixo === true);
  const renovaEm = typeof raw.renova_em === "string" && raw.renova_em ? raw.renova_em : null;
  const mesVolta = mesDoIso(renovaEm) || mes.proximo;

  let textoEsgotado: string | null = null;
  if (esgotado) {
    if (key === "novidades") {
      textoEsgotado = renovaEm
        ? `As ${total} novidades de ${mes.nome} acabaram. Voltam em 1º de ${mesVolta}.`
        : `As ${total} novidades acabaram.`;
    } else if (key === "avisos") {
      textoEsgotado = renovaEm ? `Os ${total} avisos de ${mes.nome} acabaram.` : `Os ${total} avisos acabaram.`;
    } else {
      textoEsgotado = `A Aurinha atendeu as ${total} conversas${renovaEm ? " do mês" : ""}. As novas ficam com você.`;
    }
  }

  const qty = inteiro(raw.pacote?.qty);
  const preco = inteiro(raw.pacote?.preco_centavos);
  const pacote = qty != null && qty > 0 && preco != null && preco > 0
    ? { qty, precoCentavos: preco, precoTxt: precoPacote(preco), rotulo: `Adicionar ${qty} ${ROTULO_PACOTE[key]} por ${precoPacote(preco)}` }
    : null;

  return {
    key,
    // Teste e Essencial: o plano não tem crediário, então nunca "cobranças".
    rotulo: semCobrancas && key === "avisos" ? "Avisos" : ROTULOS[key],
    total,
    usado: gastoN,
    restante,
    gasto: total > 0 ? Math.min(1, Math.max(0, gastoN / total)) : 1,
    esgotado,
    acabando,
    faltam: acabando ? `Faltam ${restante}` : null,
    livres: `${restante} de ${total} livres`,
    textoEsgotado,
    avisoChave: typeof raw.aviso_chave === "string" ? raw.aviso_chave : null,
    renovaEm,
    pacote,
  };
}

/**
 * Lê o saldo do servidor. Qualquer um dos três baldes ilegível derruba a
 * leitura inteira (null): metade do saldo é pior que nenhum, porque a
 * tela poderia liberar um botão com base no balde que sobrou.
 */
export function waSaldoInfo(raw: WaSaldoRaw | null | undefined, hoje: Date = new Date(), comAurinha: boolean = true): SaldoInfo | null {
  if (!raw || typeof raw !== "object") return null;
  const mes = waMesDoSaldo(raw.mes, hoje);
  const s = raw.saldos;
  if (!s || typeof s !== "object") return null;
  const origem = String(raw.plano?.origem || "");
  const teste = origem === "teste";
  const semCobrancas = teste || origem === "essencial" || origem === "bonus";
  const novidades = lerBalde("novidades", s.novidades, mes, semCobrancas);
  const avisos = lerBalde("avisos", s.avisos, mes, semCobrancas);
  // Aurinha oculta (utils/aurinhaLiberada): o balde dela nem é lido; ficam só os dois.
  const aurinha = lerBalde("aurinha", s.aurinha, mes, semCobrancas);
  if (!novidades || !avisos || (comAurinha && !aurinha)) return null;

  // Sem a informação do plano, não afirma que o saldo "não renova".
  const renova = raw.plano?.renova;
  const presente = renova === false;
  const baldes = comAurinha && aurinha ? [novidades, avisos, aurinha] : [novidades, avisos];
  const textoPresente = teste
    ? `No teste: ${avisos.total} avisos e ${novidades.total} novidades para o teste inteiro. Responder quem te chamou não gasta do saldo. Acabou, parou: nada sai além disso, e nada é cobrado.`
    : null;

  // Plano que não renova e algum saldo esgotado (a oferta dos R$ 29 saiu em 28/11).
  const mostrarOferta = presente && baldes.some((b) => b.esgotado);

  const numeroEmAtencao = raw.numero?.em_atencao === true;

  return {
    baldes,
    novidades, avisos, aurinha: aurinha as Balde,
    mesNome: mes.nome,
    proximoMesNome: mes.proximo,
    presente,
    teste,
    testeAte: typeof raw.liberacao?.teste_ate === "string" ? raw.liberacao.teste_ate : null,
    coexistencia: raw.liberacao?.coexistencia !== false,
    bonus: raw.liberacao?.fase === "bonus",
    bonusAte: raw.liberacao?.fase === "bonus" && typeof raw.liberacao?.bonus_ate === "string" ? raw.liberacao.bonus_ate : null,
    textoPresente,
    mostrarOferta,
    numeroEmAtencao,
    ativo: raw.ativo === true,
  };
}

/**
 * Número em atenção: a Meta rebaixou a qualidade (amarelo ou vermelho) ou
 * a fila está pausada por qualidade/restrição. Pausa as NOVIDADES; avisos
 * e cobranças continuam. Status ausente = não afirma nada (o bloqueio de
 * quem não leu o status é do waGuards, não deste aviso).
 */
export function waNumeroEmAtencao(status: WaStatus | null | undefined): boolean {
  if (!status) return false;
  const q = String(status.quality_rating || "").toUpperCase();
  if (q === "YELLOW" || q === "RED") return true;
  const p = String(status.paused_reason || "").toUpperCase();
  return p === "QUALIDADE_BAIXA" || p === "CONTA_RESTRITA";
}

export const TEXTO_NUMERO_EM_ATENCAO =
  "O WhatsApp pediu uma pausa nas novidades. Avisos e cobranças continuam.";

/** Mesmo aviso para teste e Essencial: o plano não tem crediário, então sem "cobranças". */
export const TEXTO_NUMERO_EM_ATENCAO_SEM_COBRANCAS =
  "O WhatsApp pediu uma pausa nas novidades. Os avisos continuam.";

/** Número do dia de calendário em São Paulo (UTC-3, sem horário de verão) de um instante. */
function diaSP(ms: number): number {
  return Math.floor((ms - 3 * 3600000) / 86400000);
}

/** "12/12" de um ISO, no fuso de São Paulo (UTC-3, sem horário de verão). */
function diaMes(iso: string): string {
  const d = new Date(new Date(iso).getTime() - 3 * 3600000);
  return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

export interface FaixaDos14Dias {
  titulo: string;
  saldo: string;
  faltam: string;
  depoisTitulo: string;
  depoisTexto: string;
}

/**
 * A faixa dos 15 dias, dentro da tela do WhatsApp (artboard EssencialTeste):
 * data, saldo e o que acontece no fim. Só informativa, sem botão de oferta.
 * Sem "cobranças" (o Essencial não tem crediário). Null fora da fase do bônus
 * ou sem a data (na dúvida, não afirma nada). A data vem sempre do servidor:
 * do saldo ou, enquanto ele não chega (ou sem número conectado), do
 * company.whatsapp_loja.bonus_ate (`bonusAteLoja`, só vale na fase "bonus").
 * `conectado`: dado real do status do número. Só `false` (status lido, sem número)
 * pede para conectar; `true`, `null` ou `undefined` (carregando, erro) não afirmam nada.
 */
export function faixaDos14Dias(info: SaldoInfo | null | undefined, hoje: Date = new Date(), bonusAteLoja?: string | null, conectado?: boolean | null): FaixaDos14Dias | null {
  if (info && !info.bonus) return null;
  const bonusAte = info?.bonusAte || bonusAteLoja || null;
  if (!bonusAte) return null;
  const fim = new Date(bonusAte);
  if (!Number.isFinite(fim.getTime())) return null;
  // Dias de calendário em America/Sao_Paulo (UTC-3), não milissegundos: o fim é 23:59:59 do dia D+15
  // e o fuso do navegador não conta.
  const dias = Math.max(0, diaSP(fim.getTime()) - diaSP(hoje.getTime()));
  const dia = diaMes(bonusAte);
  const faltam = dias === 0 ? "Termina hoje" : dias === 1 ? "Falta 1 dia" : `Faltam ${dias} dias`;
  return {
    titulo: `WhatsApp da loja na Aura até ${dia}`,
    saldo: conectado === false
      ? "Conecte o número da loja para começar: são 50 avisos e 5 novidades nesses 15 dias. Responder quem te chamou não gasta do saldo."
      : info
      ? `Restam ${info.avisos.restante} de ${info.avisos.total} avisos e ${info.novidades.restante} de ${info.novidades.total} novidades nesses 15 dias.`
      : "Você tem 50 avisos e 5 novidades nesses 15 dias. Responder quem te chamou não gasta do saldo.",
    faltam,
    // Sem "com todas as conversas" até a prova ao vivo do adormecimento (Nina, 28/11).
    depoisTitulo: `E depois de ${dia}?`,
    // O tipo do número só vale com a conexão confirmada (conectado === true). Sem número (o servidor
    // devolve o saldo 50/5 mesmo assim), sem saldo, ou com o status ainda carregando/em erro, o texto
    // é neutro e não afirma tipo de número. Conectada: número novo (só API) perde as mensagens;
    // número de hoje continua no celular.
    depoisTexto: conectado !== true || !info
      ? `Depois de ${dia}, o WhatsApp da loja deixa de aparecer aqui na Aura, a não ser que a loja passe para o plano Negócio.`
      : info.coexistencia
      ? "O WhatsApp da loja continua no seu celular, como sempre. Só deixa de aparecer aqui na Aura."
      : `Esse número só funciona dentro da Aura. Depois de ${dia}, as mensagens das clientes deixam de chegar até você, a não ser que a loja passe para o plano Negócio.`,
  };
}
