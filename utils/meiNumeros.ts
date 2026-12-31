// ============================================================
// AURA. — Números do MEI por ano (reforma 2027, F1-1, 19/12/2026)
//
// O limite do MEI e o boleto (DAS-MEI) vêm do servidor:
//   GET /companies/:id/obligations/mei   (backend: services/meiAnual.js)
// Antes ficavam fixos no app (R$ 81.000 e R$ 75,90, o INSS de 2025).
//
// Este arquivo só lê a resposta e devolve um resumo pronto para a tela.
// Sem resposta (backend antigo, erro, demo): limite de R$ 81.000 e o boleto
// de 2026 do serviço (o padrão do backend), R$ 86,05: INSS de R$ 81,05 (5%
// do salário mínimo de R$ 1.621, Decreto 12.797/2025) + ISS de R$ 5,00.
//
// INSS desconhecido no ano (2027 até sair o salário mínimo): o servidor
// manda `inss: null` e `boleto_confirmado: false`. A tela mostra "a
// confirmar" e nunca inventa o valor; nas contas entra só a parte conhecida
// (ICMS, ISS, CBS + IBS).
// ============================================================

export type MeiAtividade = "comercio" | "servico" | "ambos";

export type MeiResumo = {
  /** true quando os números vieram do servidor. */
  doServidor: boolean;
  ano: number | null;
  /** Ano do boleto do mês: o da COMPETÊNCIA (o de 20/01/2027 é de dez/2026). */
  boletoAno: number | null;
  /** Limite do ano (proporcional no ano da abertura). */
  limite: number;
  /** Limite cheio do ano, para a conta por mês. */
  limiteAnual: number;
  proporcional: boolean;
  atividade: MeiAtividade | null;
  inss: number | null;
  icms: number | null;
  iss: number | null;
  cbsIbs: number;
  /** Total do boleto; null quando o INSS do ano ainda não saiu. */
  boletoTotal: number | null;
  boletoConfirmado: boolean;
  /** false quando o servidor não sabe se a loja paga ICMS, ISS ou os dois
   *  (CNAE de indústria, 45, 49, 56 ou sem CNAE): a tela avisa. */
  atividadeConfirmada: boolean;
  /** O que já se sabe do boleto (sem o INSS). */
  parteConhecida: number;
  /** Vendas do ano até hoje (null sem servidor). */
  faturamentoDoAno: number | null;
  usadoPct: number | null;
  mensagem: string | null;
  /** F1-3 (Painel do MEI): o servidor diz se a loja é MEI (regime do
   *  cadastro, lido do banco). null sem servidor. */
  eMei: boolean | null;
  /** F1-3: total de cada mês do ano (jan..dez, meses futuros 0), somando
   *  faturamentoDoAno. null sem servidor ou backend sem o campo. */
  porMes: number[] | null;
  /** F1-3: nível do limite: null (até 59%), "info" (60%), "warning" (80%),
   *  "critical" (100% em diante). */
  alertLevel: MeiAlerta | null;
  /** 'AAAA-MM-DD' de hoje no servidor (horário de Brasília). */
  hoje: string | null;
  /** Meses de atividade no ano (12, ou menos no ano da abertura). */
  mesesDeAtividade: number;
  /** Onde as vendas do ano estão contra o limite (e a margem de 20%). null
   *  sem servidor. */
  faixa: MeiFaixa | null;
  /** Vendas e notas do mês corrente (?mes=atual, tela Meu ano). null quando
   *  não foi pedido, não veio ou o servidor é o de antes. */
  mesAtual: MeiMes | null;
};

export type MeiFaixa = "dentro_do_limite" | "paga_diferenca_em_janeiro" | "sai_do_mei";
export type MeiMes = { faturamento: number; vendas: number; notas: number; pendentes: number };

export type MeiAlerta = "info" | "warning" | "critical";

// Quando o servidor não responde: limite e boleto de 2026 (serviço).
export const MEI_PADRAO: MeiResumo = {
  doServidor: false,
  ano: null,
  boletoAno: null,
  limite: 81000,
  limiteAnual: 81000,
  proporcional: false,
  atividade: null,
  inss: 81.05,
  icms: null,
  iss: null,
  cbsIbs: 0,
  boletoTotal: 86.05,
  boletoConfirmado: true,
  atividadeConfirmada: true,
  parteConhecida: 5,
  faturamentoDoAno: null,
  usadoPct: null,
  mensagem: null,
  eMei: null,
  porMes: null,
  alertLevel: null,
  hoje: null,
  mesesDeAtividade: 12,
  faixa: null,
  mesAtual: null,
};

function numero(v: unknown): number | null {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : NaN;
  return Number.isFinite(n) ? n : null;
}

/** Os 12 meses do servidor; qualquer coisa diferente de 12 números vira null
 *  (nunca desenhar zero no lugar de número que não chegou). */
function doze(v: unknown): number[] | null {
  if (!Array.isArray(v) || v.length !== 12) return null;
  const out = v.map(numero);
  return out.every((n) => n !== null) ? (out as number[]) : null;
}

function alerta(v: unknown): MeiAlerta | null {
  return v === "info" || v === "warning" || v === "critical" ? v : null;
}

function faixaDe(v: unknown): MeiFaixa | null {
  return v === "dentro_do_limite" || v === "paga_diferenca_em_janeiro" || v === "sai_do_mei" ? v : null;
}

/** Só com os quatro números do servidor: nenhum zero inventado. */
function mesDe(v: any): MeiMes | null {
  if (!v || typeof v !== "object") return null;
  const faturamento = numero(v.faturamento);
  const vendas = numero(v.vendas);
  const notas = numero(v.notas_autorizadas);
  const pendentes = numero(v.notas_pendentes);
  if (faturamento === null || vendas === null || notas === null || pendentes === null) return null;
  return { faturamento, vendas, notas, pendentes };
}

/** Resumo a partir da resposta do servidor; sem ela, MEI_PADRAO. */
export function meiDoServidor(raw: any): MeiResumo {
  if (!raw || typeof raw !== "object") return MEI_PADRAO;
  const boleto = raw.boleto && typeof raw.boleto === "object" ? raw.boleto : null;
  const lim = raw.limite && typeof raw.limite === "object" ? raw.limite : null;
  const limite = numero(lim?.valor) ?? numero(raw.numeros?.limite);
  if (!boleto || limite === null || limite <= 0) return MEI_PADRAO;

  const inss = numero(boleto.inss);
  const total = numero(boleto.total);
  const confirmado = boleto.boleto_confirmado === false ? false : inss !== null && total !== null;
  const cbsIbs = numero(boleto.cbs_ibs) ?? 0;
  const icms = numero(boleto.icms);
  const iss = numero(boleto.iss);
  const parte = numero(boleto.parte_conhecida) ?? (icms ?? 0) + (iss ?? 0) + cbsIbs;
  const atv = boleto.atividade ?? raw.atividade;
  const situacao = raw.situacao && typeof raw.situacao === "object" ? raw.situacao : null;

  return {
    doServidor: true,
    ano: numero(raw.ano),
    boletoAno: numero(boleto.ano) ?? numero(raw.ano),
    limite,
    limiteAnual: numero(lim?.anual) ?? limite,
    proporcional: lim?.proporcional === true,
    atividade: atv === "comercio" || atv === "servico" || atv === "ambos" ? atv : null,
    inss: confirmado ? inss : null,
    icms,
    iss,
    cbsIbs,
    boletoTotal: confirmado ? total : null,
    boletoConfirmado: confirmado,
    // Backend antigo, sem o campo: como antes (sem aviso).
    atividadeConfirmada: raw.atividade_confirmada !== false && boleto.atividade_confirmada !== false,
    parteConhecida: Math.round(parte * 100) / 100,
    faturamentoDoAno: numero(raw.faturamento_do_ano),
    usadoPct: numero(situacao?.used_pct),
    mensagem: typeof situacao?.mensagem === "string" && situacao.mensagem ? situacao.mensagem : null,
    eMei: typeof raw.e_mei === "boolean" ? raw.e_mei : null,
    porMes: doze(raw.faturamento_por_mes),
    alertLevel: alerta(situacao?.alert_level),
    hoje: typeof raw.hoje === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.hoje) ? raw.hoje : null,
    mesesDeAtividade: Math.min(12, Math.max(1, numero(lim?.meses_de_atividade) ?? 12)),
    faixa: faixaDe(situacao?.faixa),
    mesAtual: mesDe(raw.mes_atual),
  };
}

/** Valor que entra nas contas: o total, ou só a parte conhecida sem o INSS. */
export function dasParaConta(m: MeiResumo): number {
  return m.boletoTotal !== null ? m.boletoTotal : m.parteConhecida;
}

/** Partes do boleto em texto: "INSS + ICMS + CBS + IBS". */
export function partesDoBoleto(m: MeiResumo, { comInss = true }: { comInss?: boolean } = {}): string {
  if (!m.doServidor || !m.atividade) return comInss ? "INSS + ISS/ICMS" : "ISS/ICMS";
  const p: string[] = [];
  if (comInss) p.push("INSS");
  if (m.atividade !== "servico") p.push("ICMS");
  if (m.atividade !== "comercio") p.push("ISS");
  if (m.cbsIbs > 0) p.push("CBS + IBS");
  return p.join(" + ");
}

/** "R$ 110 mil". */
export function limiteEmMil(n: number): string {
  const mil = n / 1000;
  const txt = Number.isInteger(mil) ? String(mil) : mil.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  return "R$ " + txt + " mil";
}

/** Texto do monitor de faturamento (Contabilidade, "A Aura faz por você"). */
export function textoMonitorMei(m: MeiResumo): string {
  if (!m.doServidor) return "Acompanha seu faturamento vs limite de R$ 81 mil/ano e alerta se ultrapassar 80%.";
  const doAno = m.ano ? " de " + m.ano : "";
  // Texto da Célia (MEI_LIMIT, migration 525), com o limite do ano.
  return "Acompanha as vendas do ano e compara com o limite" + doAno + " (" + limiteEmMil(m.limite) + ").";
}

/** Aviso quando a atividade da loja (ICMS ou ISS) não está confirmada. */
export const AVISO_ATIVIDADE = "O valor de ICMS ou ISS depende da atividade da loja. Confira no portal do MEI antes de pagar.";

/**
 * Nota do boleto: INSS sem valor no ano e/ou atividade não confirmada.
 * Com os dois, uma frase só. Sem nenhum, undefined.
 */
export function notaDoBoleto(o: { semInss: boolean; ano?: number | null; atividadeIncerta: boolean }): string | undefined {
  var ano = o.ano ? " de " + o.ano : "";
  if (o.semInss && o.atividadeIncerta) return "O INSS" + ano + " depende do novo salário mínimo, e o ICMS ou ISS, da atividade da loja. Confira o valor no portal do MEI antes de pagar.";
  if (o.semInss) return "O INSS" + ano + " depende do novo salário mínimo. Confira o valor no portal do MEI antes de pagar.";
  if (o.atividadeIncerta) return AVISO_ATIVIDADE;
  return undefined;
}

/** Linha do INSS ainda sem valor, com o ano. */
export function avisoInssAConfirmar(m: MeiResumo): string {
  const ano = m.ano ? " de " + m.ano : "";
  return "O INSS" + ano + " depende do novo salário mínimo. Confira o valor no portal do MEI antes de pagar.";
}
